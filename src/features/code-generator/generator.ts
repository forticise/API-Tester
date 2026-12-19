import type { ApiRequest, CodeLanguage, Environment } from '@/src/types';
import { buildAuthArtifacts } from '@/src/utils/auth';
import { METHODS_WITHOUT_BODY } from '@/src/utils/defaults';
import { buildVariableMap, resolveVariables } from '@/src/utils/env';
import { hasHeader } from '@/src/utils/headers';
import { appendQueryParams, buildUrlFromParts } from '@/src/utils/url';

export interface GeneratedSnippetContext {
  method: string;
  url: string;
  headers: Record<string, string>;
  bodyMode: ApiRequest['body']['mode'];
  jsonBody: string;
  rawBody: string;
  urlEncoded: Array<{ key: string; value: string }>;
  formData: Array<{ key: string; value: string; type: 'text' | 'file'; fileName?: string }>;
}

export function buildSnippetContext(
  request: ApiRequest,
  environment?: Environment | null,
  resolveEnv = true
): GeneratedSnippetContext {
  const vars = buildVariableMap(environment);
  const sub = (val: string) => (resolveEnv ? resolveVariables(val, vars).resolved : val);

  const rawUrl = sub(request.url.trim());
  const params = request.params
    .filter((p) => p.enabled && p.key.trim() !== '')
    .map((p) => ({
      ...p,
      key: sub(p.key),
      value: sub(p.value),
    }));

  let url = buildUrlFromParts(rawUrl, params);

  const authArtifacts = buildAuthArtifacts({
    type: request.auth.type,
    apiKey: request.auth.apiKey
      ? {
          key: sub(request.auth.apiKey.key),
          value: sub(request.auth.apiKey.value),
          in: request.auth.apiKey.in,
        }
      : undefined,
    bearer: request.auth.bearer ? { token: sub(request.auth.bearer.token) } : undefined,
    basic: request.auth.basic
      ? {
          username: sub(request.auth.basic.username),
          password: sub(request.auth.basic.password),
        }
      : undefined,
    oauth2: request.auth.oauth2
      ? {
          ...request.auth.oauth2,
          token: sub(request.auth.oauth2.token),
          headerPrefix: sub(request.auth.oauth2.headerPrefix || 'Bearer'),
        }
      : undefined,
  });

  if (authArtifacts.queryParams.length > 0) {
    try {
      url = appendQueryParams(url, authArtifacts.queryParams);
    } catch {
      const qs = authArtifacts.queryParams
        .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
        .join('&');
      url = url.includes('?') ? `${url}&${qs}` : `${url}?${qs}`;
    }
  }

  const headers: Record<string, string> = {};
  for (const h of request.headers) {
    if (!h.enabled || !h.key.trim()) continue;
    headers[sub(h.key).trim()] = sub(h.value);
  }

  for (const [key, value] of Object.entries(authArtifacts.headers)) {
    if (!hasHeader(headers, key)) {
      headers[key] = value;
    }
  }

  const canSendBody = !METHODS_WITHOUT_BODY.has(request.method);
  const bodyMode = canSendBody ? request.body.mode : 'none';

  if (bodyMode === 'json' && request.body.json.trim() && !hasHeader(headers, 'Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }
  if (bodyMode === 'raw' && request.body.raw && !hasHeader(headers, 'Content-Type')) {
    headers['Content-Type'] = request.body.rawContentType || 'text/plain';
  }
  if (bodyMode === 'urlencoded' && !hasHeader(headers, 'Content-Type')) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  return {
    method: request.method,
    url: url || 'https://api.example.com',
    headers,
    bodyMode,
    jsonBody: sub(request.body.json),
    rawBody: sub(request.body.raw),
    urlEncoded: request.body.urlEncoded
      .filter((r) => r.enabled && r.key.trim() !== '')
      .map((r) => ({ key: sub(r.key), value: sub(r.value) })),
    formData: request.body.formData
      .filter((r) => r.enabled && r.key.trim() !== '')
      .map((r) => ({
        key: sub(r.key),
        value: sub(r.value),
        type: r.type,
        fileName: r.fileName || r.file?.name,
      })),
  };
}

function escapeShellSingle(str: string): string {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

function escapePythonString(str: string): string {
  return JSON.stringify(str);
}

export function generateCodeSnippet(
  request: ApiRequest,
  language: CodeLanguage,
  environment?: Environment | null,
  resolveEnv = true
): string {
  const ctx = buildSnippetContext(request, environment, resolveEnv);

  switch (language) {
    case 'curl':
      return generateCurl(ctx);
    case 'javascript-fetch':
      return generateJsFetch(ctx, false);
    case 'nodejs-fetch':
      return generateJsFetch(ctx, true);
    case 'python-requests':
      return generatePythonRequests(ctx);
    default:
      return generateCurl(ctx);
  }
}

function generateCurl(ctx: GeneratedSnippetContext): string {
  const lines: string[] = [`curl -X ${ctx.method} ${escapeShellSingle(ctx.url)}`];

  for (const [k, v] of Object.entries(ctx.headers)) {
    lines.push(`  -H ${escapeShellSingle(`${k}: ${v}`)}`);
  }

  if (ctx.bodyMode === 'json' && ctx.jsonBody.trim()) {
    lines.push(`  --data-raw ${escapeShellSingle(ctx.jsonBody)}`);
  } else if (ctx.bodyMode === 'raw' && ctx.rawBody) {
    lines.push(`  --data-raw ${escapeShellSingle(ctx.rawBody)}`);
  } else if (ctx.bodyMode === 'urlencoded' && ctx.urlEncoded.length > 0) {
    for (const pair of ctx.urlEncoded) {
      lines.push(`  --data-urlencode ${escapeShellSingle(`${pair.key}=${pair.value}`)}`);
    }
  } else if (ctx.bodyMode === 'form-data' && ctx.formData.length > 0) {
    for (const pair of ctx.formData) {
      if (pair.type === 'file') {
        lines.push(`  -F ${escapeShellSingle(`${pair.key}=@${pair.fileName || 'path/to/file'}`)}`);
      } else {
        lines.push(`  -F ${escapeShellSingle(`${pair.key}=${pair.value}`)}`);
      }
    }
  }

  return lines.join(' \\\n');
}

function generateJsFetch(ctx: GeneratedSnippetContext, isNode: boolean): string {
  const lines: string[] = [];
  if (isNode) {
    lines.push('// Requires Node.js 18+ (built-in global fetch)');
    lines.push('');
  }

  if (ctx.bodyMode === 'form-data' && ctx.formData.length > 0) {
    lines.push('const formData = new FormData();');
    for (const pair of ctx.formData) {
      if (pair.type === 'file') {
        lines.push(
          `// Attach file for ${JSON.stringify(pair.key)}: ${pair.fileName || 'path/to/file'}`
        );
        lines.push(`formData.append(${JSON.stringify(pair.key)}, fileInput);`);
      } else {
        lines.push(`formData.append(${JSON.stringify(pair.key)}, ${JSON.stringify(pair.value)});`);
      }
    }
    lines.push('');
  }

  if (ctx.bodyMode === 'urlencoded' && ctx.urlEncoded.length > 0) {
    lines.push('const params = new URLSearchParams();');
    for (const pair of ctx.urlEncoded) {
      lines.push(`params.append(${JSON.stringify(pair.key)}, ${JSON.stringify(pair.value)});`);
    }
    lines.push('');
  }

  const headerEntries = Object.entries(ctx.headers);
  const optionsLines: string[] = [`  method: ${JSON.stringify(ctx.method)},`];

  if (headerEntries.length > 0) {
    optionsLines.push('  headers: {');
    for (const [k, v] of headerEntries) {
      optionsLines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    optionsLines.push('  },');
  }

  if (ctx.bodyMode === 'json' && ctx.jsonBody.trim()) {
    try {
      const parsed = JSON.parse(ctx.jsonBody);
      const formatted = JSON.stringify(parsed, null, 2)
        .split('\n')
        .map((line, i) => (i === 0 ? line : `  ${line}`))
        .join('\n');
      optionsLines.push(`  body: JSON.stringify(${formatted}),`);
    } catch {
      optionsLines.push(`  body: ${JSON.stringify(ctx.jsonBody)},`);
    }
  } else if (ctx.bodyMode === 'raw' && ctx.rawBody) {
    optionsLines.push(`  body: ${JSON.stringify(ctx.rawBody)},`);
  } else if (ctx.bodyMode === 'urlencoded' && ctx.urlEncoded.length > 0) {
    optionsLines.push('  body: params,');
  } else if (ctx.bodyMode === 'form-data' && ctx.formData.length > 0) {
    optionsLines.push('  body: formData,');
  }

  lines.push(`const response = await fetch(${JSON.stringify(ctx.url)}, {`);
  lines.push(...optionsLines);
  lines.push('});');
  lines.push('');
  lines.push('const data = await response.text();');
  lines.push('console.log(response.status, data);');

  return lines.join('\n');
}

function generatePythonRequests(ctx: GeneratedSnippetContext): string {
  const lines: string[] = ['import requests', ''];
  lines.push(`url = ${escapePythonString(ctx.url)}`);

  const headerEntries = Object.entries(ctx.headers);
  if (headerEntries.length > 0) {
    lines.push('headers = {');
    for (const [k, v] of headerEntries) {
      lines.push(`    ${escapePythonString(k)}: ${escapePythonString(v)},`);
    }
    lines.push('}');
  }

  const args: string[] = [`${escapePythonString(ctx.method)}`, 'url'];
  if (headerEntries.length > 0) args.push('headers=headers');

  if (ctx.bodyMode === 'json' && ctx.jsonBody.trim()) {
    try {
      const parsed = JSON.parse(ctx.jsonBody);
      lines.push(`payload = ${JSON.stringify(parsed, null, 4).replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None')}`);
      args.push('json=payload');
    } catch {
      lines.push(`payload = ${escapePythonString(ctx.jsonBody)}`);
      args.push('data=payload');
    }
  } else if (ctx.bodyMode === 'raw' && ctx.rawBody) {
    lines.push(`payload = ${escapePythonString(ctx.rawBody)}`);
    args.push('data=payload');
  } else if (ctx.bodyMode === 'urlencoded' && ctx.urlEncoded.length > 0) {
    lines.push('payload = {');
    for (const pair of ctx.urlEncoded) {
      lines.push(`    ${escapePythonString(pair.key)}: ${escapePythonString(pair.value)},`);
    }
    lines.push('}');
    args.push('data=payload');
  } else if (ctx.bodyMode === 'form-data' && ctx.formData.length > 0) {
    const textFields = ctx.formData.filter((f) => f.type !== 'file');
    const fileFields = ctx.formData.filter((f) => f.type === 'file');
    if (textFields.length > 0) {
      lines.push('data = {');
      for (const f of textFields) {
        lines.push(`    ${escapePythonString(f.key)}: ${escapePythonString(f.value)},`);
      }
      lines.push('}');
      args.push('data=data');
    }
    if (fileFields.length > 0) {
      lines.push('files = {');
      for (const f of fileFields) {
        lines.push(
          `    ${escapePythonString(f.key)}: open(${escapePythonString(f.fileName || 'path/to/file')}, "rb"),`
        );
      }
      lines.push('}');
      args.push('files=files');
    }
  }

  lines.push('');
  lines.push(`response = requests.request(${args.join(', ')})`);
  lines.push('print(response.status_code)');
  lines.push('print(response.text)');

  return lines.join('\n');
}
