import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildEnvironment,
  buildRequestFromCli,
  parseCliArgs,
  parseEnvFileContent,
  tokenizeLine,
} from '@/src/cli/args';
import { cliStore } from '@/src/cli/store';
import { createBlankRequest, createEmptyKeyValueRow, createStarterCollection } from '@/src/utils/defaults';
import { prepareHttpRequest } from '@/src/services/requestEngine';

describe('Forticise full-time CLI parser', () => {
  it('returns help, version, and shell modes', () => {
    expect(parseCliArgs([]).type).toBe('help');
    expect(parseCliArgs(['--help']).type).toBe('help');
    expect(parseCliArgs(['version']).type).toBe('version');
    expect(parseCliArgs(['shell']).type).toBe('shell');
  });

  it('parses HTTP requests with query params, headers, form-data, save, and output flags', () => {
    const cmd = parseCliArgs([
      'post',
      'https://api.example.com/items',
      '-q',
      'dryRun=true',
      '-H',
      'User-Agent: ForticiseCLI/1.0',
      '-H',
      'X-Trace: abc:123',
      '-d',
      '{"name":"demo"}',
      '--bearer',
      'tok_123',
      '--save',
      'Demo',
      '--name',
      'Create Item',
      '--folder',
      'Items',
      '-o',
      'out.json',
      '--timeout',
      '15',
      '--fail',
      '--json',
    ]);
    expect(cmd.type).toBe('request');
    if (cmd.type !== 'request') return;
    expect(cmd.method).toBe('POST');
    expect(cmd.params).toEqual([{ key: 'dryRun', value: 'true' }]);
    expect(cmd.headers).toEqual([
      { key: 'User-Agent', value: 'ForticiseCLI/1.0' },
      { key: 'X-Trace', value: 'abc:123' },
    ]);
    expect(cmd.saveToCollection).toBe('Demo');
    expect(cmd.saveName).toBe('Create Item');
    expect(cmd.saveFolder).toBe('Items');
    expect(cmd.outputFile).toBe('out.json');
    expect(cmd.timeoutMs).toBe(15000);
    expect(cmd.failOnHttpError).toBe(true);
    expect(cmd.jsonOutput).toBe(true);
  });

  it('parses col, req, env, history, import, export, and config commands', () => {
    expect(parseCliArgs(['col', 'create', 'Payments', '--desc', 'Billing API']).type).toBe('col');
    expect(parseCliArgs(['col', 'folder', 'Payments', 'Charges']).type).toBe('col');
    expect(parseCliArgs(['req', 'save', 'Payments', 'List', 'GET', 'https://api.test/charges']).type).toBe('req');
    expect(parseCliArgs(['env', 'set', 'Prod', 'API_TOKEN=secret123', '--secret']).type).toBe('env');
    expect(parseCliArgs(['env', 'use', 'Prod']).type).toBe('env');
    expect(parseCliArgs(['history', 'list', '-n', '10', '-s', 'posts']).type).toBe('history');
    expect(parseCliArgs(['import', './col.json']).type).toBe('import');
    expect(parseCliArgs(['export', 'Payments', '--format', 'postman', '-o', 'pm.json']).type).toBe('export');
    expect(parseCliArgs(['config', 'set', 'defaultTimeoutMs', '10000']).type).toBe('config');
  });

  it('tokenizes REPL lines preserving quotes', () => {
    expect(tokenizeLine(`post https://api.test -d '{"a": "b"}' -H "X-Key: 1 2"`)).toEqual([
      'post',
      'https://api.test',
      '-d',
      '{"a": "b"}',
      '-H',
      'X-Key: 1 2',
    ]);
  });

  it('rejects malformed options and unknown commands', () => {
    expect(() => parseCliArgs(['unknown'])).toThrow();
    expect(() => parseCliArgs(['get'])).toThrow();
    expect(() => parseCliArgs(['get', 'https://example.com', '-H', 'BadHeader'])).toThrow();
    expect(() => parseCliArgs(['get', 'https://example.com', '--timeout', '-5'])).toThrow();
  });
});

describe('CLI restricted header opt-in and request builders', () => {
  it('allows User-Agent and Cookie in CLI mode while browser mode omits them', () => {
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://api.example.com/me',
      headers: [
        createEmptyKeyValueRow({ key: 'User-Agent', value: 'ForticiseCLI/1.0' }),
        createEmptyKeyValueRow({ key: 'Cookie', value: 'sid=abc' }),
      ],
    });
    const browserPrep = prepareHttpRequest(req);
    expect(browserPrep.headers['User-Agent']).toBeUndefined();
    expect(browserPrep.headers['Cookie']).toBeUndefined();

    const cliPrep = prepareHttpRequest(req, null, { allowRestrictedHeaders: true });
    expect(cliPrep.headers['User-Agent']).toBe('ForticiseCLI/1.0');
    expect(cliPrep.headers['Cookie']).toBe('sid=abc');
  });

  it('parses env files and builds JSON/urlencoded requests', () => {
    const dotEnv = parseEnvFileContent('# comment\nBASE_URL="https://api.test"\nTOKEN=abc=123\n');
    expect(dotEnv).toEqual([
      { key: 'BASE_URL', value: 'https://api.test' },
      { key: 'TOKEN', value: 'abc=123' },
    ]);
    const env = buildEnvironment(dotEnv, [{ key: 'TOKEN', value: 'override' }]);
    expect(env?.variables.find((v) => v.key === 'TOKEN')?.value).toBe('override');

    const cmd = parseCliArgs(['post', 'https://api.test', '-d', '{"ok":true}', '--bearer', 'secret']);
    if (cmd.type !== 'request') throw new Error('expected request');
    const req = buildRequestFromCli(cmd, cmd.data);
    expect(req.body.mode).toBe('json');
    expect(req.auth.type).toBe('bearer');
  });
});

describe('CLI persistent disk store', () => {
  let tmpDir: string;
  let origHome: string | undefined;

  beforeEach(() => {
    origHome = process.env.FORTICISE_HOME;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forticise-cli-test-'));
    process.env.FORTICISE_HOME = tmpDir;
  });

  afterEach(() => {
    if (origHome === undefined) delete process.env.FORTICISE_HOME;
    else process.env.FORTICISE_HOME = origHome;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists collections, environments, config, and redacted history on disk', () => {
    const col = createStarterCollection();
    cliStore.saveCollections([col]);
    expect(cliStore.findCollection('REST Starter')?.id).toBe(col.id);

    const req = createBlankRequest({
      method: 'GET',
      url: 'https://api.test/secret',
      headers: [createEmptyKeyValueRow({ key: 'Authorization', value: 'Bearer topsecret' })],
    });
    cliStore.recordHistory(req, req.url, 200, 'OK', 42, 128);
    const hist = cliStore.loadHistory();
    expect(hist).toHaveLength(1);
    expect(hist[0].requestSnapshot.headers[0].value).toBe('Bearer ••••••••');

    cliStore.saveConfig({ ...cliStore.loadConfig(), defaultTimeoutMs: 5000 });
    expect(cliStore.loadConfig().defaultTimeoutMs).toBe(5000);

    cliStore.wipeAll();
    expect(cliStore.loadCollections()).toHaveLength(0);
    expect(cliStore.loadHistory()).toHaveLength(0);
  });
});
