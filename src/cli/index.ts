import fs from 'fs';
import path from 'path';
import type { ApiCollection, ApiRequest, Environment, HttpMethod } from '@/src/types';
import {
  buildEnvironment,
  buildRequestFromCli,
  CLI_HELP_TEXT,
  CLI_VERSION,
  parseCliArgs,
  parseEnvFileContent,
  type RequestOptions,
} from './args';
import { cliStore, DEFAULT_CLI_CONFIG, type CliConfig } from './store';
import { startRepl } from './repl';
import { executeHttpRequest } from '@/src/services/requestEngine';
import {
  exportForticiseCollections,
  exportPostmanV21Collection,
  importCollectionsFromJson,
} from '@/src/features/import-export/converter';
import { generateCodeSnippet } from '@/src/features/code-generator/generator';
import { HTTP_METHODS } from '@/src/utils/defaults';
import { createId, formatBytes, formatDuration } from '@/src/utils/id';

const useColor =
  Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== 'dumb';

const c = {
  green: (s: string) => (useColor ? `\x1b[32m${s}\x1b[0m` : s),
  red: (s: string) => (useColor ? `\x1b[31m${s}\x1b[0m` : s),
  yellow: (s: string) => (useColor ? `\x1b[33m${s}\x1b[0m` : s),
  cyan: (s: string) => (useColor ? `\x1b[36m${s}\x1b[0m` : s),
  dim: (s: string) => (useColor ? `\x1b[2m${s}\x1b[0m` : s),
  bold: (s: string) => (useColor ? `\x1b[1m${s}\x1b[0m` : s),
};

function readTextFile(filePath: string): string {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

function resolveEnv(
  envName: string | undefined,
  envFile: string | undefined,
  envVars: Array<{ key: string; value: string }>
): Environment | null {
  let baseVars: Array<{ key: string; value: string }> = [];

  if (envName) {
    const found = cliStore.findEnvironment(envName);
    if (!found) throw new Error(`Environment not found: "${envName}". Run "forticise env list".`);
    baseVars = found.variables.filter((v) => v.enabled).map((v) => ({ key: v.key, value: v.value }));
  } else {
    const active = cliStore.getActiveEnvironment();
    if (active) {
      baseVars = active.variables
        .filter((v) => v.enabled)
        .map((v) => ({ key: v.key, value: v.value }));
    }
  }

  if (envFile) {
    const fileVars = parseEnvFileContent(readTextFile(envFile));
    baseVars = [...baseVars, ...fileVars];
  }

  return buildEnvironment(baseVars, envVars);
}

function loadTargetCollections(target: string): {
  collections: ApiCollection[];
  warnings: string[];
} {
  const resolvedPath = path.resolve(process.cwd(), target);
  if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
    const res = importCollectionsFromJson(fs.readFileSync(resolvedPath, 'utf8'));
    return { collections: res.collections, warnings: res.warnings };
  }
  const saved = cliStore.findCollection(target);
  if (saved) {
    return { collections: [saved], warnings: [] };
  }
  throw new Error(
    `Could not find collection file or saved collection "${target}".`
  );
}

function buildFormEntries(formFields: Array<{ key: string; value: string }>) {
  return formFields.map((field) => {
    if (field.value.startsWith('@')) {
      const filePath = path.resolve(process.cwd(), field.value.slice(1));
      if (!fs.existsSync(filePath)) {
        throw new Error(`Form file not found: ${field.value.slice(1)}`);
      }
      const buffer = fs.readFileSync(filePath);
      const name = path.basename(filePath);
      const file = new File([buffer], name);
      return { key: field.key, value: '', type: 'file' as const, file, fileName: name };
    }
    return { key: field.key, value: field.value, type: 'text' as const };
  });
}

function saveRequestIntoStore(
  collectionNameOrId: string,
  folderName: string | undefined,
  request: ApiRequest
): ApiCollection {
  const all = cliStore.loadCollections();
  const now = Date.now();
  const lower = collectionNameOrId.toLowerCase();
  let col =
    all.find((x) => x.id === collectionNameOrId) ??
    all.find((x) => x.name.toLowerCase() === lower);

  if (!col) {
    col = {
      id: createId('col'),
      name: collectionNameOrId.trim(),
      description: '',
      folders: [],
      requests: [],
      createdAt: now,
      updatedAt: now,
    };
    all.push(col);
  }

  let folderId: string | null = null;
  if (folderName && folderName.trim()) {
    const fLower = folderName.trim().toLowerCase();
    let folder = col.folders.find((f) => f.name.toLowerCase() === fLower);
    if (!folder) {
      folder = {
        id: createId('fld'),
        name: folderName.trim(),
        parentFolderId: null,
        createdAt: now,
        updatedAt: now,
      };
      col.folders.push(folder);
    }
    folderId = folder.id;
  }

  const savedReq: ApiRequest = {
    ...request,
    collectionId: col.id,
    folderId,
    updatedAt: now,
  };
  const existingIdx = col.requests.findIndex(
    (r) => r.name.toLowerCase() === savedReq.name.toLowerCase() && r.folderId === folderId
  );
  if (existingIdx >= 0) {
    savedReq.id = col.requests[existingIdx].id;
    col.requests[existingIdx] = savedReq;
  } else {
    col.requests.push(savedReq);
  }
  col.updatedAt = now;
  cliStore.saveCollections(all);
  return col;
}

function findSavedRequest(
  target: string,
  collectionFilter?: string
): { collection: ApiCollection; request: ApiRequest } {
  const all = collectionFilter
    ? (() => {
        const col = cliStore.findCollection(collectionFilter);
        if (!col) throw new Error(`Collection not found: "${collectionFilter}".`);
        return [col];
      })()
    : cliStore.loadCollections();

  const lower = target.toLowerCase();
  for (const col of all) {
    const exact =
      col.requests.find((r) => r.id === target) ??
      col.requests.find((r) => r.name.toLowerCase() === lower);
    if (exact) return { collection: col, request: exact };
  }
  for (const col of all) {
    const partial = col.requests.find((r) => r.name.toLowerCase().includes(lower));
    if (partial) return { collection: col, request: partial };
  }
  throw new Error(`Saved request not found: "${target}".`);
}

function colorStatus(status: number): string {
  const text = String(status);
  if (status >= 200 && status < 300) return c.green(text);
  if (status >= 300 && status < 400) return c.cyan(text);
  if (status >= 400 && status < 500) return c.yellow(text);
  return c.red(text);
}

async function runSingleRequest(
  request: ApiRequest,
  env: Environment | null,
  opts: {
    timeoutMs?: number;
    jsonOutput: boolean;
    verbose: boolean;
    failOnHttpError: boolean;
    outputFile?: string;
    recordHistory?: boolean;
  }
): Promise<number> {
  const config = cliStore.loadConfig();
  const timeoutMs = opts.timeoutMs ?? config.defaultTimeoutMs;

  const res = await executeHttpRequest({
    request,
    environment: env,
    timeoutMs,
    allowRestrictedHeaders: true,
  });

  if (opts.recordHistory !== false) {
    cliStore.recordHistory(
      request,
      res.requestSnapshot.url || request.url,
      res.status,
      res.statusText,
      res.durationMs,
      res.sizeBytes,
      res.error?.kind
    );
  }

  if (opts.outputFile && !res.error) {
    const targetPath = path.resolve(process.cwd(), opts.outputFile);
    if (res.responseKind === 'binary' && res.bodyBlob) {
      const buf = Buffer.from(await res.bodyBlob.arrayBuffer());
      fs.writeFileSync(targetPath, buf);
    } else {
      fs.writeFileSync(targetPath, res.bodyText, 'utf8');
    }
    if (!opts.jsonOutput) {
      process.stderr.write(`Saved response (${formatBytes(res.sizeBytes)}) to ${opts.outputFile}\n`);
    }
  }

  if (opts.jsonOutput) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: res.ok,
          status: res.status,
          statusText: res.statusText,
          durationMs: res.durationMs,
          sizeBytes: res.sizeBytes,
          contentType: res.contentType,
          headers: res.headers,
          body: res.parsedJson !== undefined ? res.parsedJson : res.bodyText,
          error: res.error,
        },
        null,
        2
      )}\n`
    );
  } else if (res.error) {
    process.stderr.write(`${c.red(`Error: ${res.error.title}`)}\n${res.error.message}\n`);
    if (res.error.details?.length) {
      for (const d of res.error.details) {
        process.stderr.write(`  - ${d}\n`);
      }
    }
    return 1;
  } else {
    if (opts.verbose) {
      process.stderr.write(c.dim(`> ${res.requestSnapshot.method} ${res.requestSnapshot.url}\n`));
      for (const h of res.requestSnapshot.headers) {
        process.stderr.write(c.dim(`> ${h.key}: ${h.value}\n`));
      }
      process.stderr.write(
        `< ${colorStatus(res.status)} ${res.statusText} (${formatDuration(res.durationMs)}, ${formatBytes(res.sizeBytes)})\n`
      );
      for (const h of res.headers) {
        process.stderr.write(c.dim(`< ${h.key}: ${h.value}\n`));
      }
      process.stderr.write('\n');
    } else {
      process.stderr.write(
        `${colorStatus(res.status)} ${res.statusText} · ${formatDuration(res.durationMs)} · ${formatBytes(res.sizeBytes)}\n`
      );
    }

    if (!opts.outputFile) {
      if (res.responseKind === 'json' && res.parsedJson !== undefined) {
        const out = config.prettyPrintJson
          ? JSON.stringify(res.parsedJson, null, 2)
          : JSON.stringify(res.parsedJson);
        process.stdout.write(`${out}\n`);
      } else if (res.bodyText) {
        process.stdout.write(`${res.bodyText}\n`);
      }
    }
  }

  if (res.error) return 1;
  if (opts.failOnHttpError && !res.ok) return 1;
  return 0;
}

async function runCollection(
  target: string,
  opts: {
    requestFilter?: string;
    folderFilter?: string;
    envName?: string;
    envFile?: string;
    envVars: Array<{ key: string; value: string }>;
    timeoutMs?: number;
    bail: boolean;
    jsonOutput: boolean;
    verbose: boolean;
    failOnHttpError: boolean;
  }
): Promise<number> {
  const config = cliStore.loadConfig();
  const timeoutMs = opts.timeoutMs ?? config.defaultTimeoutMs;
  const { collections } = loadTargetCollections(target);
  const env = resolveEnv(opts.envName, opts.envFile, opts.envVars);
  const reqNeedle = opts.requestFilter?.toLowerCase();
  const folderNeedle = opts.folderFilter?.toLowerCase();

  const targets = collections.flatMap((col) =>
    col.requests
      .filter((r) => {
        if (reqNeedle && !r.name.toLowerCase().includes(reqNeedle)) return false;
        if (folderNeedle) {
          const folderName = col.folders.find((f) => f.id === r.folderId)?.name ?? '';
          if (!folderName.toLowerCase().includes(folderNeedle)) return false;
        }
        return true;
      })
      .map((req) => ({
        collectionName: col.name,
        folderName: col.folders.find((f) => f.id === req.folderId)?.name ?? null,
        request: req,
      }))
  );

  if (targets.length === 0) {
    process.stderr.write('No matching requests found.\n');
    return 1;
  }

  const results = [];
  let passed = 0;
  let failed = 0;

  for (const item of targets) {
    const res = await executeHttpRequest({
      request: item.request,
      environment: env,
      timeoutMs,
      allowRestrictedHeaders: true,
    });
    cliStore.recordHistory(
      item.request,
      res.requestSnapshot.url || item.request.url,
      res.status,
      res.statusText,
      res.durationMs,
      res.sizeBytes,
      res.error?.kind
    );

    const ok = !res.error && (!opts.failOnHttpError || res.ok);
    if (ok) passed += 1;
    else failed += 1;

    results.push({
      collection: item.collectionName,
      folder: item.folderName,
      name: item.request.name,
      method: item.request.method,
      url: res.requestSnapshot.url,
      status: res.status,
      statusText: res.statusText,
      ok,
      durationMs: res.durationMs,
      sizeBytes: res.sizeBytes,
      error: res.error?.message,
    });

    if (!opts.jsonOutput) {
      const badge = ok ? c.green('[PASS]') : c.red('[FAIL]');
      const st = res.error ? c.red('ERR ') : colorStatus(res.status).padEnd(useColor ? 13 : 4);
      process.stdout.write(
        `${badge} ${item.request.method.padEnd(7)} ${st} ${item.request.name} ${c.dim(
          `(${formatDuration(res.durationMs)})`
        )}\n`
      );
      if (res.error) {
        process.stderr.write(`       ${res.error.title}: ${res.error.message}\n`);
      } else if (opts.verbose && res.bodyText) {
        const preview = res.bodyText.slice(0, 240).replace(/\s+/g, ' ');
        process.stdout.write(c.dim(`       ${preview}${res.bodyText.length > 240 ? '...' : ''}\n`));
      }
    }

    if (!ok && opts.bail) break;
  }

  if (opts.jsonOutput) {
    process.stdout.write(`${JSON.stringify({ total: results.length, passed, failed, results }, null, 2)}\n`);
  } else {
    process.stdout.write(
      `\nSummary: ${c.green(`${passed} passed`)}, ${failed > 0 ? c.red(`${failed} failed`) : `${failed} failed`} (${results.length} total)\n`
    );
  }
  return failed > 0 ? 1 : 0;
}

function makeRequestFromOpts(opts: RequestOptions): ApiRequest {
  let bodyText: string | undefined;
  if (opts.data !== undefined) {
    bodyText = opts.data.startsWith('@') ? readTextFile(opts.data.slice(1)) : opts.data;
  }
  const formFiles = opts.formFields.length > 0 ? buildFormEntries(opts.formFields) : undefined;
  return buildRequestFromCli(opts, bodyText, formFiles);
}

export async function executeCliArgv(argv: string[]): Promise<number> {
  const cmd = parseCliArgs(argv);

  if (cmd.type === 'help') {
    process.stdout.write(CLI_HELP_TEXT);
    return 0;
  }

  if (cmd.type === 'version') {
    process.stdout.write(`forticise-api-tester ${CLI_VERSION}\n`);
    return 0;
  }

  if (cmd.type === 'shell') {
    return startRepl(executeCliArgv);
  }

  if (cmd.type === 'request') {
    const request = makeRequestFromOpts(cmd);
    if (cmd.saveToCollection) {
      const col = saveRequestIntoStore(cmd.saveToCollection, cmd.saveFolder, request);
      if (!cmd.jsonOutput) {
        process.stderr.write(`Saved "${request.name}" to collection "${col.name}"\n`);
      }
    }
    const env = resolveEnv(cmd.envName, cmd.envFile, cmd.envVars);
    if (cmd.printCode) {
      process.stdout.write(`${generateCodeSnippet(request, cmd.printCode, env, true)}\n`);
      return 0;
    }
    return runSingleRequest(request, env, cmd);
  }

  if (cmd.type === 'list') {
    const { collections, warnings } = loadTargetCollections(cmd.target);
    if (cmd.jsonOutput) {
      process.stdout.write(
        `${JSON.stringify(
          collections.map((col) => ({
            id: col.id,
            name: col.name,
            folders: col.folders.map((f) => f.name),
            requests: col.requests.map((r) => ({
              id: r.id,
              name: r.name,
              method: r.method,
              url: r.url,
              folder: col.folders.find((f) => f.id === r.folderId)?.name ?? null,
            })),
          })),
          null,
          2
        )}\n`
      );
      return 0;
    }
    for (const col of collections) {
      process.stdout.write(`${c.bold(col.name)} (${col.requests.length} requests)\n`);
      for (const req of col.requests) {
        const folderName = col.folders.find((f) => f.id === req.folderId)?.name;
        const prefix = folderName ? `[${folderName}] ` : '';
        process.stdout.write(`  ${c.cyan(req.method.padEnd(7))} ${prefix}${req.name}  ${c.dim(req.url)}\n`);
      }
    }
    for (const w of warnings) process.stderr.write(c.yellow(`Warning: ${w}\n`));
    return 0;
  }

  if (cmd.type === 'snippet') {
    const { collections } = loadTargetCollections(cmd.target);
    const env = resolveEnv(cmd.envName, cmd.envFile, cmd.envVars);
    const needle = cmd.requestFilter?.toLowerCase();
    const matches = collections.flatMap((col) =>
      col.requests.filter((r) => !needle || r.name.toLowerCase().includes(needle))
    );
    if (matches.length === 0) {
      process.stderr.write('No matching requests found.\n');
      return 1;
    }
    matches.forEach((req, idx) => {
      if (matches.length > 1) process.stdout.write(`# ${req.name}\n`);
      process.stdout.write(`${generateCodeSnippet(req, cmd.language, env, true)}\n`);
      if (idx < matches.length - 1) process.stdout.write('\n');
    });
    return 0;
  }

  if (cmd.type === 'run') {
    return runCollection(cmd.target, cmd);
  }

  if (cmd.type === 'col') {
    const { sub } = cmd;
    if (sub.action === 'list') {
      const cols = cliStore.loadCollections();
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(cols, null, 2)}\n`);
      } else if (cols.length === 0) {
        process.stdout.write(`No saved collections in ${cliStore.getHome()}.\n`);
      } else {
        for (const col of cols) {
          process.stdout.write(
            `${c.bold(col.name)}  ${c.dim(`${col.folders.length} folders · ${col.requests.length} requests · ${col.id}`)}\n`
          );
        }
      }
      return 0;
    }
    if (sub.action === 'create') {
      const all = cliStore.loadCollections();
      const now = Date.now();
      const col: ApiCollection = {
        id: createId('col'),
        name: sub.name,
        description: sub.description ?? '',
        folders: [],
        requests: [],
        createdAt: now,
        updatedAt: now,
      };
      all.push(col);
      cliStore.saveCollections(all);
      process.stdout.write(`Created collection "${col.name}" (${col.id})\n`);
      return 0;
    }
    if (sub.action === 'delete') {
      const found = cliStore.findCollection(sub.target);
      if (!found) throw new Error(`Collection not found: "${sub.target}".`);
      cliStore.saveCollections(cliStore.loadCollections().filter((x) => x.id !== found.id));
      process.stdout.write(`Deleted collection "${found.name}"\n`);
      return 0;
    }
    if (sub.action === 'show') {
      const col = cliStore.findCollection(sub.target);
      if (!col) throw new Error(`Collection not found: "${sub.target}".`);
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(col, null, 2)}\n`);
      } else {
        process.stdout.write(`${c.bold(col.name)} (${col.requests.length} requests)\n`);
        for (const r of col.requests) {
          const fname = col.folders.find((f) => f.id === r.folderId)?.name;
          process.stdout.write(
            `  ${c.cyan(r.method.padEnd(7))} ${fname ? `[${fname}] ` : ''}${r.name}  ${c.dim(r.url)}\n`
          );
        }
      }
      return 0;
    }
    if (sub.action === 'folder') {
      const all = cliStore.loadCollections();
      const found = cliStore.findCollection(sub.collection);
      if (!found) throw new Error(`Collection not found: "${sub.collection}".`);
      const target = all.find((x) => x.id === found.id)!;
      const now = Date.now();
      target.folders.push({
        id: createId('fld'),
        name: sub.folderName,
        parentFolderId: null,
        createdAt: now,
        updatedAt: now,
      });
      target.updatedAt = now;
      cliStore.saveCollections(all);
      process.stdout.write(`Added folder "${sub.folderName}" to "${target.name}"\n`);
      return 0;
    }
    if (sub.action === 'run') {
      return runCollection(sub.target, sub);
    }
  }

  if (cmd.type === 'req') {
    const { sub } = cmd;
    if (sub.action === 'list') {
      const cols = sub.collection
        ? (() => {
            const f = cliStore.findCollection(sub.collection);
            if (!f) throw new Error(`Collection not found: "${sub.collection}".`);
            return [f];
          })()
        : cliStore.loadCollections();

      if (sub.jsonOutput) {
        const list = cols.flatMap((col) =>
          col.requests.map((r) => ({ collection: col.name, ...r }))
        );
        process.stdout.write(`${JSON.stringify(list, null, 2)}\n`);
        return 0;
      }
      let total = 0;
      for (const col of cols) {
        for (const r of col.requests) {
          total += 1;
          process.stdout.write(
            `${c.cyan(r.method.padEnd(7))} [${col.name}] ${r.name}  ${c.dim(r.url)}\n`
          );
        }
      }
      if (total === 0) process.stdout.write('No saved requests.\n');
      return 0;
    }
    if (sub.action === 'save') {
      const req = makeRequestFromOpts(sub);
      req.name = sub.name;
      const col = saveRequestIntoStore(sub.collection, sub.folder, req);
      process.stdout.write(`Saved request "${req.name}" in "${col.name}"\n`);
      return 0;
    }
    if (sub.action === 'run') {
      const { request } = findSavedRequest(sub.target, sub.collection);
      const env = resolveEnv(sub.envName, sub.envFile, sub.envVars);
      return runSingleRequest(request, env, sub);
    }
    if (sub.action === 'delete') {
      const { collection, request } = findSavedRequest(sub.target, sub.collection);
      const all = cliStore.loadCollections();
      const targetCol = all.find((x) => x.id === collection.id)!;
      targetCol.requests = targetCol.requests.filter((r) => r.id !== request.id);
      targetCol.updatedAt = Date.now();
      cliStore.saveCollections(all);
      process.stdout.write(`Deleted request "${request.name}" from "${collection.name}"\n`);
      return 0;
    }
    if (sub.action === 'snippet') {
      const { request } = findSavedRequest(sub.target, sub.collection);
      const env = resolveEnv(sub.envName, sub.envFile, sub.envVars);
      process.stdout.write(`${generateCodeSnippet(request, sub.language, env, true)}\n`);
      return 0;
    }
  }

  if (cmd.type === 'env') {
    const { sub } = cmd;
    const config = cliStore.loadConfig();

    if (sub.action === 'list') {
      const envs = cliStore.loadEnvironments();
      if (sub.jsonOutput) {
        process.stdout.write(
          `${JSON.stringify({ activeEnvironmentId: config.activeEnvironmentId, environments: envs }, null, 2)}\n`
        );
      } else if (envs.length === 0) {
        process.stdout.write('No saved environments. Create one with "forticise env create Dev".\n');
      } else {
        for (const e of envs) {
          const activeMark = e.id === config.activeEnvironmentId ? c.green('* ') : '  ';
          process.stdout.write(
            `${activeMark}${c.bold(e.name)}  ${c.dim(`${e.variables.length} vars · ${e.id}`)}\n`
          );
        }
      }
      return 0;
    }
    if (sub.action === 'create') {
      const envs = cliStore.loadEnvironments();
      const now = Date.now();
      const env: Environment = {
        id: createId('env'),
        name: sub.name,
        variables: [],
        createdAt: now,
        updatedAt: now,
      };
      envs.push(env);
      cliStore.saveEnvironments(envs);
      if (!config.activeEnvironmentId) {
        cliStore.saveConfig({ ...config, activeEnvironmentId: env.id });
      }
      process.stdout.write(`Created environment "${env.name}" (${env.id})\n`);
      return 0;
    }
    if (sub.action === 'delete') {
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      cliStore.saveEnvironments(cliStore.loadEnvironments().filter((e) => e.id !== found.id));
      if (config.activeEnvironmentId === found.id) {
        cliStore.saveConfig({ ...config, activeEnvironmentId: null });
      }
      process.stdout.write(`Deleted environment "${found.name}"\n`);
      return 0;
    }
    if (sub.action === 'use') {
      if (sub.target.toLowerCase() === 'none') {
        cliStore.saveConfig({ ...config, activeEnvironmentId: null });
        process.stdout.write('Cleared active environment.\n');
        return 0;
      }
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      cliStore.saveConfig({ ...config, activeEnvironmentId: found.id });
      process.stdout.write(`Active environment set to "${found.name}"\n`);
      return 0;
    }
    if (sub.action === 'set') {
      const envs = cliStore.loadEnvironments();
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const target = envs.find((e) => e.id === found.id)!;
      const existing = target.variables.find((v) => v.key === sub.key);
      if (existing) {
        existing.value = sub.value;
        existing.enabled = true;
        if (sub.secret) existing.secret = true;
      } else {
        target.variables.push({
          id: createId('var'),
          key: sub.key,
          value: sub.value,
          secret: sub.secret,
          enabled: true,
        });
      }
      target.updatedAt = Date.now();
      cliStore.saveEnvironments(envs);
      process.stdout.write(`Set ${sub.key} in "${target.name}"${sub.secret ? ' (secret)' : ''}\n`);
      return 0;
    }
    if (sub.action === 'unset') {
      const envs = cliStore.loadEnvironments();
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const target = envs.find((e) => e.id === found.id)!;
      target.variables = target.variables.filter((v) => v.key !== sub.key);
      target.updatedAt = Date.now();
      cliStore.saveEnvironments(envs);
      process.stdout.write(`Removed ${sub.key} from "${target.name}"\n`);
      return 0;
    }
    if (sub.action === 'show') {
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const vars = found.variables.map((v) => ({
        key: v.key,
        value: v.secret && !sub.reveal ? '••••••••' : v.value,
        secret: v.secret,
        enabled: v.enabled,
      }));
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify({ ...found, variables: vars }, null, 2)}\n`);
      } else {
        process.stdout.write(`${c.bold(found.name)}\n`);
        for (const v of vars) {
          process.stdout.write(`  ${v.key}=${v.value}${v.secret ? c.dim(' (secret)') : ''}\n`);
        }
      }
      return 0;
    }
  }

  if (cmd.type === 'history') {
    const { sub } = cmd;
    if (sub.action === 'list') {
      let entries = cliStore.loadHistory();
      if (sub.search) {
        const q = sub.search.toLowerCase();
        entries = entries.filter(
          (h) =>
            h.url.toLowerCase().includes(q) ||
            h.method.toLowerCase().includes(q) ||
            (h.name || '').toLowerCase().includes(q)
        );
      }
      const slice = entries.slice(0, sub.limit);
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(slice, null, 2)}\n`);
      } else if (slice.length === 0) {
        process.stdout.write('No history entries.\n');
      } else {
        slice.forEach((h, i) => {
          const st = h.status ? colorStatus(h.status) : c.red('ERR');
          process.stdout.write(
            `${String(i + 1).padStart(3)}. ${c.cyan(h.method.padEnd(7))} ${st} ${h.url} ${c.dim(
              `(${h.durationMs !== undefined ? formatDuration(h.durationMs) : '—'})`
            )}\n`
          );
        });
      }
      return 0;
    }
    if (sub.action === 'rerun') {
      const entries = cliStore.loadHistory();
      const idx = /^\d+$/.test(sub.target) ? Number(sub.target) - 1 : -1;
      const entry = idx >= 0 ? entries[idx] : entries.find((h) => h.id === sub.target);
      if (!entry) throw new Error(`History entry not found: "${sub.target}".`);
      const req: ApiRequest = {
        id: createId('req'),
        name: entry.name || `${entry.method} ${entry.url}`,
        method: entry.requestSnapshot.method,
        url: entry.requestSnapshot.url,
        params: entry.requestSnapshot.params,
        headers: entry.requestSnapshot.headers,
        auth: { type: 'none' },
        body: {
          ...entry.requestSnapshot.body,
          formData: entry.requestSnapshot.body.formData.map((r) => ({ ...r, file: null })),
        },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      return runSingleRequest(req, cliStore.getActiveEnvironment(), sub);
    }
    if (sub.action === 'clear') {
      cliStore.clearHistory();
      process.stdout.write('History cleared.\n');
      return 0;
    }
  }

  if (cmd.type === 'import') {
    const raw = readTextFile(cmd.file);
    const res = importCollectionsFromJson(raw);
    const existing = cliStore.loadCollections();
    cliStore.saveCollections([...res.collections, ...existing]);
    const totalReqs = res.collections.reduce((s, col) => s + col.requests.length, 0);
    process.stdout.write(
      `Imported ${res.collections.length} collection(s) (${totalReqs} requests) as ${res.format}.\n`
    );
    for (const w of res.warnings) process.stderr.write(c.yellow(`Warning: ${w}\n`));
    return 0;
  }

  if (cmd.type === 'export') {
    const cols = cliStore.loadCollections();
    if (cols.length === 0) throw new Error('No saved collections to export.');
    let output: string;
    if (cmd.format === 'postman') {
      const target = cmd.collection ? cliStore.findCollection(cmd.collection) : cols[0];
      if (!target) throw new Error(`Collection not found: "${cmd.collection}".`);
      output = exportPostmanV21Collection(target);
    } else {
      const targets = cmd.collection
        ? (() => {
            const found = cliStore.findCollection(cmd.collection);
            if (!found) throw new Error(`Collection not found: "${cmd.collection}".`);
            return [found];
          })()
        : cols;
      output = exportForticiseCollections(targets);
    }
    if (cmd.outputFile) {
      fs.writeFileSync(path.resolve(process.cwd(), cmd.outputFile), output, 'utf8');
      process.stderr.write(`Exported to ${cmd.outputFile}\n`);
    } else {
      process.stdout.write(`${output}\n`);
    }
    return 0;
  }

  if (cmd.type === 'config') {
    const { sub } = cmd;
    const cfg = cliStore.loadConfig();
    if (sub.action === 'list') {
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify({ home: cliStore.getHome(), ...cfg }, null, 2)}\n`);
      } else {
        process.stdout.write(`home=${cliStore.getHome()}\n`);
        for (const [k, v] of Object.entries(cfg)) {
          process.stdout.write(`${k}=${String(v)}\n`);
        }
      }
      return 0;
    }
    if (sub.action === 'get') {
      if (!(sub.key in cfg)) throw new Error(`Unknown config key "${sub.key}".`);
      process.stdout.write(`${String(cfg[sub.key as keyof CliConfig])}\n`);
      return 0;
    }
    if (sub.action === 'set') {
      const key = sub.key as keyof CliConfig;
      if (!(key in DEFAULT_CLI_CONFIG)) throw new Error(`Unknown config key "${sub.key}".`);
      const next = { ...cfg };
      if (key === 'defaultMethod') {
        const m = sub.value.toUpperCase() as HttpMethod;
        if (!(HTTP_METHODS as string[]).includes(m)) throw new Error(`Invalid method "${sub.value}".`);
        next.defaultMethod = m;
      } else if (key === 'defaultTimeoutMs' || key === 'maxHistoryEntries') {
        const n = Number(sub.value);
        if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid numeric value "${sub.value}".`);
        next[key] = Math.round(n);
      } else if (key === 'storeSecretsInHistory' || key === 'prettyPrintJson') {
        next[key] = sub.value === 'true' || sub.value === '1';
      } else if (key === 'activeEnvironmentId') {
        next.activeEnvironmentId = sub.value === 'null' || sub.value === 'none' ? null : sub.value;
      }
      cliStore.saveConfig(next);
      process.stdout.write(`Updated ${key}=${String(next[key])}\n`);
      return 0;
    }
    if (sub.action === 'reset') {
      cliStore.resetConfig();
      process.stdout.write('CLI config reset to defaults.\n');
      return 0;
    }
    if (sub.action === 'wipe') {
      cliStore.wipeAll();
      process.stdout.write(`Cleared all local Forticise CLI data in ${cliStore.getHome()}\n`);
      return 0;
    }
  }

  return 0;
}

executeCliArgv(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
