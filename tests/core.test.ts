import { describe, expect, it, vi, beforeEach } from 'vitest';
import { validateUrl, parseQueryParamsFromUrl, syncUrlWithParams, buildUrlFromParts } from '@/src/utils/url';
import { buildVariableMap, resolveVariables } from '@/src/utils/env';
import { isForbiddenHeader, redactHeaderValue } from '@/src/utils/headers';
import { formatJson, validateJson } from '@/src/utils/json';
import { buildAuthArtifacts } from '@/src/utils/auth';
import { createBlankRequest, createEmptyKeyValueRow, createStarterCollection } from '@/src/utils/defaults';
import { executeHttpRequest, prepareHttpRequest } from '@/src/services/requestEngine';
import { dbStorage, resetDbConnectionForTests } from '@/src/services/storage/indexedDb';
import { generateCodeSnippet } from '@/src/features/code-generator/generator';
import {
  exportForticiseCollections,
  exportPostmanV21Collection,
  importCollectionsFromJson,
} from '@/src/features/import-export/converter';
import type { Environment } from '@/src/types';

describe('URL validation and query parameter sync', () => {
  it('accepts valid http and https URLs', () => {
    expect(validateUrl('https://api.example.com/v1/users').valid).toBe(true);
    expect(validateUrl('http://localhost:8080/health').valid).toBe(true);
  });

  it('rejects empty, non-http, and malformed URLs', () => {
    expect(validateUrl('').valid).toBe(false);
    expect(validateUrl('ftp://example.com/file').valid).toBe(false);
    expect(validateUrl('example.com/no-scheme').valid).toBe(false);
    expect(validateUrl('https://{{BASE_URL}}/users').valid).toBe(false);
  });

  it('parses and synchronizes query params without dropping disabled rows or templates', () => {
    const existing = [
      createEmptyKeyValueRow({ key: 'page', value: '1', description: 'Page number', enabled: true }),
      createEmptyKeyValueRow({ key: 'debug', value: 'true', enabled: false }),
    ];
    const parsed = parseQueryParamsFromUrl('{{BASE_URL}}/items?page=2&sort=asc', existing);
    expect(parsed.find((p) => p.key === 'page')?.description).toBe('Page number');
    expect(parsed.find((p) => p.key === 'page')?.value).toBe('2');
    expect(parsed.find((p) => p.key === 'sort')?.value).toBe('asc');
    expect(parsed.find((p) => p.key === 'debug')?.enabled).toBe(false);

    const synced = syncUrlWithParams('{{BASE_URL}}/items', parsed);
    expect(synced).toBe('{{BASE_URL}}/items?page=2&sort=asc');
  });

  it('preserves raw query params when params table is empty', () => {
    expect(buildUrlFromParts('https://api.example.com/items?foo=bar', [])).toBe(
      'https://api.example.com/items?foo=bar'
    );
  });
});

describe('Environment variable resolution', () => {
  const env: Environment = {
    id: 'env_1',
    name: 'Dev',
    createdAt: 0,
    updatedAt: 0,
    variables: [
      { id: 'v1', key: 'BASE_URL', value: 'https://api.test.local', secret: false, enabled: true },
      { id: 'v2', key: 'DISABLED', value: 'nope', secret: false, enabled: false },
    ],
  };

  it('resolves enabled variables and flags missing or disabled ones', () => {
    const map = buildVariableMap(env);
    const result = resolveVariables('{{BASE_URL}}/users/{{USER_ID}}/{{DISABLED}}', map);
    expect(result.resolved).toBe('https://api.test.local/users/{{USER_ID}}/{{DISABLED}}');
    expect(result.unresolved).toEqual(['USER_ID', 'DISABLED']);
    expect(result.usedVariables).toEqual(['BASE_URL']);
  });
});

describe('Headers and forbidden header detection', () => {
  it('identifies Fetch-forbidden headers', () => {
    expect(isForbiddenHeader('User-Agent')).toBe(true);
    expect(isForbiddenHeader('cookie')).toBe(true);
    expect(isForbiddenHeader('Sec-Fetch-Mode')).toBe(true);
    expect(isForbiddenHeader('Authorization')).toBe(false);
    expect(isForbiddenHeader('X-Custom-Header')).toBe(false);
  });

  it('redacts sensitive header values', () => {
    expect(redactHeaderValue('Authorization', 'Bearer secret123')).toBe('Bearer ••••••••');
    expect(redactHeaderValue('X-API-Key', 'abc')).toBe('••••••••');
    expect(redactHeaderValue('Accept', 'application/json')).toBe('application/json');
  });
});

describe('JSON validation and formatting', () => {
  it('validates and pretty-prints valid JSON', () => {
    const check = validateJson('{"a":1,"b":[2,3]}');
    expect(check.valid).toBe(true);
    const formatted = formatJson('{"a":1}');
    expect(formatted.ok).toBe(true);
    expect(formatted.value).toContain('\n  "a": 1\n');
  });

  it('reports syntax errors cleanly', () => {
    const check = validateJson('{"a": 1,}');
    expect(check.valid).toBe(false);
    expect(check.error).toBeTruthy();
  });
});

describe('Authentication builder', () => {
  it('generates API Key header and query artifacts', () => {
    const h = buildAuthArtifacts({
      type: 'api-key',
      apiKey: { key: 'X-Key', value: '123', in: 'header' },
    });
    expect(h.headers).toEqual({ 'X-Key': '123' });

    const q = buildAuthArtifacts({
      type: 'api-key',
      apiKey: { key: 'api_key', value: 'xyz', in: 'query' },
    });
    expect(q.queryParams).toEqual([{ key: 'api_key', value: 'xyz' }]);
  });

  it('generates Bearer, UTF-8 Basic, and OAuth2 manual tokens', () => {
    expect(buildAuthArtifacts({ type: 'bearer', bearer: { token: 'tok' } }).headers).toEqual({
      Authorization: 'Bearer tok',
    });

    const basic = buildAuthArtifacts({
      type: 'basic',
      basic: { username: 'dev', password: 'pässword' },
    });
    expect(basic.headers.Authorization?.startsWith('Basic ')).toBe(true);

    const oauth = buildAuthArtifacts({
      type: 'oauth2',
      oauth2: { token: 'otok', headerPrefix: 'Bearer' },
    });
    expect(oauth.headers).toEqual({ Authorization: 'Bearer otok' });
  });
});

describe('Request execution engine', () => {
  it('omits bodies for GET and HEAD requests and skips forbidden headers', () => {
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://api.example.com/data',
      headers: [
        createEmptyKeyValueRow({ key: 'User-Agent', value: 'FakeAgent' }),
        createEmptyKeyValueRow({ key: 'X-Trace', value: '123' }),
      ],
      body: {
        mode: 'json',
        json: '{"shouldNotSend":true}',
        raw: '',
        rawContentType: 'text/plain',
        formData: [],
        urlEncoded: [],
      },
    });
    const prepared = prepareHttpRequest(req);
    expect(prepared.body).toBeUndefined();
    expect(prepared.skippedForbiddenHeaders).toContain('User-Agent');
    expect(prepared.headers['User-Agent']).toBeUndefined();
    expect(prepared.headers['X-Trace']).toBe('123');
  });

  it('rejects invalid JSON before sending', async () => {
    const req = createBlankRequest({
      method: 'POST',
      url: 'https://api.example.com/data',
      body: {
        mode: 'json',
        json: '{bad json',
        raw: '',
        rawContentType: 'text/plain',
        formData: [],
        urlEncoded: [],
      },
    });
    const res = await executeHttpRequest({ request: req });
    expect(res.ok).toBe(false);
    expect(res.error?.kind).toBe('invalid-json');
  });

  it('parses successful JSON responses accurately', async () => {
    const transport = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1, title: 'Hello' }), {
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    );
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://api.example.com/posts/1',
    });
    const res = await executeHttpRequest({ request: req, transport });
    expect(res.ok).toBe(true);
    expect(res.status).toBe(200);
    expect(res.responseKind).toBe('json');
    expect(res.parsedJson).toEqual({ id: 1, title: 'Hello' });
  });

  it('explains CORS / network errors without fabricating HTTP status', async () => {
    const transport = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://blocked.example.com/api',
    });
    const res = await executeHttpRequest({ request: req, transport });
    expect(res.status).toBe(0);
    expect(res.error?.kind).toBe('cors-or-network');
    expect(res.error?.message).toMatch(/CORS/i);
  });

  it('handles request timeouts cleanly', async () => {
    const transport = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://slow.example.com/api',
    });
    const res = await executeHttpRequest({ request: req, transport, timeoutMs: 120 });
    expect(res.error?.kind).toBe('timeout');
  });

  it('handles explicit cancellation via AbortController', async () => {
    const controller = new AbortController();
    const transport = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );
    const req = createBlankRequest({
      method: 'GET',
      url: 'https://cancel.example.com/api',
    });
    const promise = executeHttpRequest({
      request: req,
      transport,
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 30);
    const res = await promise;
    expect(res.error?.kind).toBe('aborted');
  });
});

describe('Code generator', () => {
  it('generates cURL, JS Fetch, Node.js, and Python snippets omitting disabled rows', () => {
    const req = createBlankRequest({
      method: 'POST',
      url: 'https://api.example.com/orders',
      headers: [
        createEmptyKeyValueRow({ key: 'X-Enabled', value: 'yes', enabled: true }),
        createEmptyKeyValueRow({ key: 'X-Disabled', value: 'no', enabled: false }),
      ],
      auth: { type: 'bearer', bearer: { token: 'abc123' } },
      body: {
        mode: 'json',
        json: '{"item":"book"}',
        raw: '',
        rawContentType: 'text/plain',
        formData: [],
        urlEncoded: [],
      },
    });

    const curl = generateCodeSnippet(req, 'curl');
    expect(curl).toContain('curl -X POST');
    expect(curl).toContain('X-Enabled: yes');
    expect(curl).not.toContain('X-Disabled');
    expect(curl).toContain('Authorization: Bearer abc123');

    const js = generateCodeSnippet(req, 'javascript-fetch');
    expect(js).toContain('await fetch(');
    expect(js).toContain('"X-Enabled": "yes"');

    const node = generateCodeSnippet(req, 'nodejs-fetch');
    expect(node).toContain('Node.js 18+');

    const py = generateCodeSnippet(req, 'python-requests');
    expect(py).toContain('import requests');
    expect(py).toContain('requests.request("POST"');
  });
});

describe('Import and export conversion', () => {
  it('round-trips Forticise native format', () => {
    const col = createStarterCollection();
    const json = exportForticiseCollections([col]);
    const imported = importCollectionsFromJson(json);
    expect(imported.format).toBe('forticise-v1');
    expect(imported.collections[0].name).toBe(col.name);
    expect(imported.collections[0].requests.length).toBe(col.requests.length);
    expect(imported.collections[0].folders.length).toBe(col.folders.length);
  });

  it('round-trips Postman v2.1 format and emits warnings for scripts', () => {
    const col = createStarterCollection();
    const pmJson = exportPostmanV21Collection(col);
    const parsed = JSON.parse(pmJson);
    parsed.event = [{ listen: 'prerequest', script: { exec: ['console.log(1)'] } }];

    const imported = importCollectionsFromJson(JSON.stringify(parsed));
    expect(imported.format).toBe('postman-v2.1');
    expect(imported.collections[0].requests.length).toBe(col.requests.length);
    expect(imported.warnings.length).toBeGreaterThan(0);
  });

  it('rejects invalid JSON and unknown formats', () => {
    expect(() => importCollectionsFromJson('{not json')).toThrow();
    expect(() => importCollectionsFromJson('{"hello":"world"}')).toThrow();
  });
});

describe('IndexedDB persistence', () => {
  beforeEach(async () => {
    resetDbConnectionForTests();
    await dbStorage.clearAllData();
  });

  it('saves, loads, and deletes collections persistently', async () => {
    const col = createStarterCollection();
    await dbStorage.saveCollection(col);

    const loaded = await dbStorage.loadCollections();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(col.id);
    expect(loaded[0].requests).toHaveLength(col.requests.length);

    await dbStorage.deleteCollection(col.id);
    expect(await dbStorage.loadCollections()).toHaveLength(0);
  });
});
