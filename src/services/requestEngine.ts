import type {
  ApiRequest,
  ApiResponse,
  Environment,
  ExecutedRequestSnapshot,
} from '@/src/types';
import { buildAuthArtifacts } from '@/src/utils/auth';
import { METHODS_WITHOUT_BODY } from '@/src/utils/defaults';
import { buildVariableMap, resolveVariables } from '@/src/utils/env';
import { hasHeader, isForbiddenHeader, isSensitiveHeader, redactHeaderValue } from '@/src/utils/headers';
import { validateJson } from '@/src/utils/json';
import { appendQueryParams, buildUrlFromParts, validateUrl } from '@/src/utils/url';

export interface ExecuteRequestOptions {
  request: ApiRequest;
  environment?: Environment | null;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Optional hook for future authenticated proxy transport without rewriting the engine */
  transport?: (url: string, init: RequestInit) => Promise<Response>;
  /** Set true only in Node.js CLI runtime where browser Fetch forbidden-header restrictions do not apply */
  allowRestrictedHeaders?: boolean;
}

function makeErrorResponse(
  kind: NonNullable<ApiResponse['error']>['kind'],
  title: string,
  message: string,
  details: string[] | undefined,
  snapshot: ExecutedRequestSnapshot
): ApiResponse {
  return {
    ok: false,
    status: 0,
    statusText: '',
    headers: [],
    bodyText: '',
    contentType: '',
    responseKind: 'empty',
    sizeBytes: 0,
    durationMs: Math.max(0, snapshot.completedAt - snapshot.startedAt),
    startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt,
    cookies: [],
    cookiesNote: 'No cookies available because the request did not receive an HTTP response.',
    error: { kind, title, message, details },
    requestSnapshot: snapshot,
  };
}

function detectResponseKind(
  contentType: string,
  bodyText: string,
  sizeBytes: number
): ApiResponse['responseKind'] {
  if (sizeBytes === 0) return 'empty';
  const ct = contentType.toLowerCase();
  if (ct.includes('json') || ct.includes('+json')) return 'json';
  if (ct.includes('html')) return 'html';
  if (ct.includes('xml') || ct.includes('+xml') || ct.includes('svg')) return 'xml';
  if (ct.includes('javascript') || ct.includes('ecmascript')) return 'javascript';
  if (
    ct.startsWith('image/') ||
    ct.startsWith('audio/') ||
    ct.startsWith('video/') ||
    ct.includes('pdf') ||
    ct.includes('octet-stream') ||
    ct.includes('zip') ||
    ct.includes('gzip') ||
    ct.includes('font/') ||
    ct.includes('wasm')
  ) {
    return 'binary';
  }
  const trimmed = bodyText.trim();
  if (!ct && (trimmed.startsWith('{') || trimmed.startsWith('['))) {
    const check = validateJson(trimmed);
    if (check.valid) return 'json';
  }
  if (ct.startsWith('text/') || ct.includes('charset=') || ct === '') {
    return 'text';
  }
  return 'binary';
}

function getReadableCookiesForUrl(url: string): {
  cookies: Array<{ name: string; value: string }>;
  note: string;
} {
  try {
    const target = new URL(url);
    const sameOrigin =
      typeof window !== 'undefined' && target.origin === window.location.origin;

    if (!sameOrigin) {
      return {
        cookies: [],
        note: 'Browsers do not expose cookies or Set-Cookie headers for cross-origin responses via Fetch API. Use your browser DevTools Network tab to inspect cookies for external origins.',
      };
    }

    if (typeof document === 'undefined' || !document.cookie) {
      return {
        cookies: [],
        note: 'No non-HttpOnly cookies are accessible for this origin.',
      };
    }

    const cookies = document.cookie
      .split(';')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const eqIdx = entry.indexOf('=');
        return {
          name: eqIdx >= 0 ? entry.slice(0, eqIdx).trim() : entry,
          value: eqIdx >= 0 ? entry.slice(eqIdx + 1).trim() : '',
        };
      });

    return {
      cookies,
      note: 'Showing JavaScript-accessible (non-HttpOnly) cookies for the current origin only.',
    };
  } catch {
    return {
      cookies: [],
      note: 'Cookies could not be inspected for this URL.',
    };
  }
}

export interface PreparedRequest {
  resolvedUrl: string;
  headers: Record<string, string>;
  snapshotHeaders: Array<{ key: string; value: string; redacted?: boolean }>;
  skippedForbiddenHeaders: string[];
  body: BodyInit | undefined;
  bodyPreview: string | undefined;
  unresolvedVariables: string[];
  validationError?: {
    kind: 'invalid-url' | 'invalid-json' | 'unresolved-var';
    title: string;
    message: string;
    details?: string[];
  };
}

export function prepareHttpRequest(
  request: ApiRequest,
  environment?: Environment | null,
  options?: { allowRestrictedHeaders?: boolean }
): PreparedRequest {
  const allowRestrictedHeaders = options?.allowRestrictedHeaders === true;
  const vars = buildVariableMap(environment);
  const unresolvedSet = new Set<string>();
  const resolveField = (value: string): string => {
    const res = resolveVariables(value, vars);
    res.unresolved.forEach((name) => unresolvedSet.add(name));
    return res.resolved;
  };

  // Resolve URL & query params
  const resolvedBaseUrl = resolveField(request.url.trim());
  const resolvedParams = request.params.map((p) => ({
    ...p,
    key: p.enabled ? resolveField(p.key) : p.key,
    value: p.enabled ? resolveField(p.value) : p.value,
  }));

  let finalUrl = buildUrlFromParts(resolvedBaseUrl, resolvedParams);

  // Resolve Auth
  const authResolved = buildAuthArtifacts({
    type: request.auth.type,
    apiKey: request.auth.apiKey
      ? {
          key: resolveField(request.auth.apiKey.key),
          value: resolveField(request.auth.apiKey.value),
          in: request.auth.apiKey.in,
        }
      : undefined,
    bearer: request.auth.bearer
      ? { token: resolveField(request.auth.bearer.token) }
      : undefined,
    basic: request.auth.basic
      ? {
          username: resolveField(request.auth.basic.username),
          password: resolveField(request.auth.basic.password),
        }
      : undefined,
    oauth2: request.auth.oauth2
      ? {
          ...request.auth.oauth2,
          token: resolveField(request.auth.oauth2.token),
          headerPrefix: resolveField(request.auth.oauth2.headerPrefix || 'Bearer'),
        }
      : undefined,
  });

  // Resolve headers
  const headers: Record<string, string> = {};
  const skippedForbiddenHeaders: string[] = [];

  for (const row of request.headers) {
    if (!row.enabled) continue;
    const key = resolveField(row.key).trim();
    if (!key) continue;
    const value = resolveField(row.value);
    if (!allowRestrictedHeaders && isForbiddenHeader(key)) {
      skippedForbiddenHeaders.push(key);
      continue;
    }
    headers[key] = value;
  }

  // Apply auth headers without overwriting explicit user header if user already set Authorization manually
  for (const [key, value] of Object.entries(authResolved.headers)) {
    if (!allowRestrictedHeaders && isForbiddenHeader(key)) {
      skippedForbiddenHeaders.push(key);
      continue;
    }
    if (!hasHeader(headers, key)) {
      headers[key] = value;
    }
  }

  // Prepare Body (skip for GET / HEAD)
  let body: BodyInit | undefined;
  let bodyPreview: string | undefined;
  const canSendBody = !METHODS_WITHOUT_BODY.has(request.method);

  if (canSendBody) {
    switch (request.body.mode) {
      case 'json': {
        const resolvedJson = resolveField(request.body.json);
        if (resolvedJson.trim()) {
          // Only report JSON syntax error if there aren't unresolved variables causing broken JSON tokens
          if (unresolvedSet.size === 0) {
            const jsonCheck = validateJson(resolvedJson);
            if (!jsonCheck.valid) {
              return {
                resolvedUrl: finalUrl,
                headers,
                snapshotHeaders: Object.entries(headers).map(([key, value]) => ({
                  key,
                  value: isSensitiveHeader(key) ? redactHeaderValue(key, value) : value,
                  redacted: isSensitiveHeader(key),
                })),
                skippedForbiddenHeaders,
                body: undefined,
                bodyPreview: resolvedJson,
                unresolvedVariables: [],
                validationError: {
                  kind: 'invalid-json',
                  title: 'Invalid JSON request body',
                  message: jsonCheck.error || 'The JSON payload could not be parsed.',
                  details: [
                    'Use Format JSON or inspect the highlighted syntax before sending.',
                  ],
                },
              };
            }
          }
          body = resolvedJson;
          bodyPreview = resolvedJson;
          if (!hasHeader(headers, 'Content-Type')) {
            headers['Content-Type'] = 'application/json';
          }
        }
        break;
      }
      case 'raw': {
        const resolvedRaw = resolveField(request.body.raw);
        body = resolvedRaw;
        bodyPreview = resolvedRaw;
        if (resolvedRaw && !hasHeader(headers, 'Content-Type')) {
          headers['Content-Type'] = request.body.rawContentType || 'text/plain';
        }
        break;
      }
      case 'urlencoded': {
        const params = new URLSearchParams();
        const previewPairs: string[] = [];
        for (const row of request.body.urlEncoded) {
          if (!row.enabled) continue;
          const k = resolveField(row.key);
          if (!k) continue;
          const v = resolveField(row.value);
          params.append(k, v);
          previewPairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
        }
        body = params;
        bodyPreview = previewPairs.join('&');
        if (!hasHeader(headers, 'Content-Type')) {
          headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
        }
        break;
      }
      case 'form-data': {
        const formData = new FormData();
        const lines: string[] = [];
        for (const row of request.body.formData) {
          if (!row.enabled) continue;
          const k = resolveField(row.key);
          if (!k) continue;
          if (row.type === 'file' && row.file) {
            formData.append(k, row.file, row.file.name);
            lines.push(`${k}: [File: ${row.file.name}]`);
          } else {
            const v = resolveField(row.value);
            formData.append(k, v);
            lines.push(`${k}: ${v}`);
          }
        }
        body = formData;
        bodyPreview = lines.join('\n');
        // Never set Content-Type manually for FormData; browser must attach multipart boundary.
        for (const existingKey of Object.keys(headers)) {
          if (existingKey.toLowerCase() === 'content-type') {
            delete headers[existingKey];
          }
        }
        break;
      }
      case 'none':
      default:
        break;
    }
  }

  const snapshotHeaders = Object.entries(headers).map(([key, value]) => ({
    key,
    value: isSensitiveHeader(key) ? redactHeaderValue(key, value) : value,
    redacted: isSensitiveHeader(key),
  }));

  const unresolvedVariables = Array.from(unresolvedSet);
  if (unresolvedVariables.length > 0) {
    return {
      resolvedUrl: finalUrl,
      headers,
      snapshotHeaders,
      skippedForbiddenHeaders,
      body: undefined,
      bodyPreview,
      unresolvedVariables,
      validationError: {
        kind: 'unresolved-var',
        title: 'Unresolved environment variables',
        message: `The following variables are not defined in the active environment: ${unresolvedVariables
          .map((v) => `{{${v}}}`)
          .join(', ')}.`,
        details: [
          'Select an environment containing these variables or define them in the Environments view.',
        ],
      },
    };
  }

  const urlCheck = validateUrl(finalUrl);
  if (!urlCheck.valid) {
    return {
      resolvedUrl: finalUrl,
      headers,
      snapshotHeaders,
      skippedForbiddenHeaders,
      body: undefined,
      bodyPreview,
      unresolvedVariables: [],
      validationError: {
        kind: 'invalid-url',
        title: 'Invalid request URL',
        message: urlCheck.error || 'Enter a valid http:// or https:// URL.',
      },
    };
  }

  // Append query-based auth params (e.g., API Key in query) after validation
  finalUrl = appendQueryParams(urlCheck.normalizedUrl || finalUrl, authResolved.queryParams);

  return {
    resolvedUrl: finalUrl,
    headers,
    snapshotHeaders,
    skippedForbiddenHeaders,
    body,
    bodyPreview,
    unresolvedVariables: [],
  };
}

export async function executeHttpRequest(options: ExecuteRequestOptions): Promise<ApiResponse> {
  const {
    request,
    environment = null,
    timeoutMs = 30000,
    signal: externalSignal,
    transport = (url, init) => fetch(url, init),
    allowRestrictedHeaders = false,
  } = options;

  const startedAt = Date.now();
  const prepared = prepareHttpRequest(request, environment, { allowRestrictedHeaders });

  if (prepared.validationError) {
    const completedAt = Date.now();
    return makeErrorResponse(
      prepared.validationError.kind,
      prepared.validationError.title,
      prepared.validationError.message,
      prepared.validationError.details,
      {
        method: request.method,
        url: prepared.resolvedUrl || request.url,
        headers: prepared.snapshotHeaders,
        bodyPreview: prepared.bodyPreview,
        bodyMode: request.body.mode,
        startedAt,
        completedAt,
        durationMs: completedAt - startedAt,
        timeoutMs,
      }
    );
  }

  const controller = new AbortController();
  let timedOut = false;

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(100, timeoutMs));

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutHandle);
      const completedAt = Date.now();
      return makeErrorResponse(
        'aborted',
        'Request cancelled',
        'The request was cancelled before it started.',
        undefined,
        {
          method: request.method,
          url: prepared.resolvedUrl,
          headers: prepared.snapshotHeaders,
          bodyPreview: prepared.bodyPreview,
          bodyMode: request.body.mode,
          startedAt,
          completedAt,
          durationMs: completedAt - startedAt,
          timeoutMs,
        }
      );
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const init: RequestInit = {
      method: request.method,
      headers: prepared.headers,
      body: prepared.body,
      signal: controller.signal,
    };

    const perfStart = typeof performance !== 'undefined' ? performance.now() : startedAt;
    const response = await transport(prepared.resolvedUrl, init);
    const responseHeaders: Array<{ key: string; value: string }> = [];
    response.headers.forEach((value, key) => {
      responseHeaders.push({ key, value });
    });

    const contentType = response.headers.get('content-type') || '';
    const arrayBuffer = request.method === 'HEAD' ? new ArrayBuffer(0) : await response.arrayBuffer();
    const perfEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const completedAt = Date.now();
    const durationMs = Math.max(0, Math.round(perfEnd - perfStart));
    const sizeBytes = arrayBuffer.byteLength;

    let bodyText = '';
    let bodyBlob: Blob | undefined;
    let bodyBlobUrl: string | undefined;

    const preliminaryKind = detectResponseKind(contentType, '', sizeBytes);
    if (sizeBytes > 0) {
      if (preliminaryKind === 'binary') {
        bodyBlob = new Blob([arrayBuffer], { type: contentType || 'application/octet-stream' });
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          bodyBlobUrl = URL.createObjectURL(bodyBlob);
        }
      } else {
        bodyText = new TextDecoder('utf-8', { fatal: false }).decode(arrayBuffer);
      }
    }

    const responseKind = detectResponseKind(contentType, bodyText, sizeBytes);
    let parsedJson: unknown;
    let jsonParseError: string | undefined;

    if (responseKind === 'json' && bodyText.trim()) {
      const jsonResult = validateJson(bodyText);
      if (jsonResult.valid) {
        parsedJson = jsonResult.parsed;
      } else {
        jsonParseError = jsonResult.error;
      }
    }

    const cookieInfo = getReadableCookiesForUrl(prepared.resolvedUrl);

    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      bodyText,
      bodyBlob,
      bodyBlobUrl,
      contentType,
      responseKind,
      sizeBytes,
      durationMs,
      startedAt,
      completedAt,
      parsedJson,
      jsonParseError,
      cookies: cookieInfo.cookies,
      cookiesNote: cookieInfo.note,
      requestSnapshot: {
        method: request.method,
        url: prepared.resolvedUrl,
        headers: prepared.snapshotHeaders,
        bodyPreview: prepared.bodyPreview,
        bodyMode: request.body.mode,
        startedAt,
        completedAt,
        durationMs,
        timeoutMs,
      },
    };
  } catch (err) {
    const completedAt = Date.now();
    const snapshot: ExecutedRequestSnapshot = {
      method: request.method,
      url: prepared.resolvedUrl,
      headers: prepared.snapshotHeaders,
      bodyPreview: prepared.bodyPreview,
      bodyMode: request.body.mode,
      startedAt,
      completedAt,
      durationMs: Math.max(0, completedAt - startedAt),
      timeoutMs,
    };

    if (timedOut) {
      return makeErrorResponse(
        'timeout',
        'Request timed out',
        `The server did not respond within ${(timeoutMs / 1000).toFixed(1)} seconds.`,
        [
          'Increase the default request timeout in Settings if this endpoint is expected to be slow.',
          'Confirm the endpoint URL is reachable from your network.',
        ],
        snapshot
      );
    }

    if (err instanceof DOMException && err.name === 'AbortError') {
      return makeErrorResponse(
        'aborted',
        'Request cancelled',
        'The in-flight HTTP request was aborted before a response arrived.',
        undefined,
        snapshot
      );
    }

    if (err instanceof Error && err.name === 'AbortError') {
      return makeErrorResponse(
        'aborted',
        'Request cancelled',
        'The in-flight HTTP request was aborted before a response arrived.',
        undefined,
        snapshot
      );
    }

    const isNetworkOrCors = err instanceof TypeError;
    if (isNetworkOrCors) {
      return makeErrorResponse(
        'cors-or-network',
        'Request blocked by browser security (CORS) or network error',
        'The browser could not complete this request or read the response. This usually happens when an API server does not allow requests from this web origin via CORS headers, or when the server is unreachable.',
        [
          'CORS (Cross-Origin Resource Sharing) is a browser security policy. The API server must return Access-Control-Allow-Origin allowing this origin.',
          'This does not necessarily mean the API server returned an HTTP error — no HTTP status code is exposed to the browser when CORS blocks the response.',
          'Check DevTools Console/Network for exact CORS details, verify TLS/HTTPS certificates, or copy the generated cURL command to test outside browser restrictions.',
        ],
        snapshot
      );
    }

    return makeErrorResponse(
      'unknown',
      'Request failed',
      err instanceof Error ? err.message : 'An unexpected error occurred while executing the request.',
      undefined,
      snapshot
    );
  } finally {
    clearTimeout(timeoutHandle);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
