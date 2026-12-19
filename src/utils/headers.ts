import type { KeyValueRow } from '@/src/types';

/**
 * Headers forbidden by the Fetch specification (browsers silently drop or block modification).
 * https://developer.mozilla.org/en-US/docs/Glossary/Forbidden_request_header
 */
const EXACT_FORBIDDEN_HEADERS = new Set([
  'accept-charset',
  'accept-encoding',
  'access-control-request-headers',
  'access-control-request-method',
  'connection',
  'content-length',
  'cookie',
  'cookie2',
  'date',
  'dnt',
  'expect',
  'host',
  'keep-alive',
  'origin',
  'referer',
  'set-cookie',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'user-agent',
  'via',
]);

const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'api-key',
  'x-auth-token',
]);

export function isForbiddenHeader(headerName: string): boolean {
  const lower = headerName.trim().toLowerCase();
  if (!lower) return false;
  if (EXACT_FORBIDDEN_HEADERS.has(lower)) return true;
  if (lower.startsWith('proxy-') || lower.startsWith('sec-')) return true;
  return false;
}

export function getForbiddenHeaderReason(headerName: string): string {
  const lower = headerName.trim().toLowerCase();
  if (lower === 'user-agent') {
    return 'Modern browsers control the User-Agent header and prevent JavaScript fetch() from overriding it.';
  }
  if (lower === 'cookie' || lower === 'cookie2') {
    return 'Browsers restrict direct Cookie header access via fetch() for security. Cookies are managed automatically by the browser.';
  }
  if (lower === 'origin' || lower === 'referer' || lower === 'host') {
    return 'Browsers enforce this header automatically to protect cross-origin security.';
  }
  return 'This is a browser-controlled forbidden header under the Fetch specification and will be ignored or blocked by the browser.';
}

export function isSensitiveHeader(headerName: string): boolean {
  const lower = headerName.trim().toLowerCase();
  return SENSITIVE_HEADER_NAMES.has(lower) || lower.includes('token') || lower.includes('secret') || lower.includes('api-key');
}

export function getHeaderValue(headers: KeyValueRow[], name: string): string | undefined {
  const lower = name.trim().toLowerCase();
  const match = headers.find((h) => h.enabled && h.key.trim().toLowerCase() === lower);
  return match?.value;
}

export function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.trim().toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

export function redactHeaderValue(key: string, value: string): string {
  if (!isSensitiveHeader(key)) return value;
  if (!value) return '';
  const parts = value.split(' ');
  if (parts.length === 2 && /^(bearer|basic|token)$/i.test(parts[0])) {
    return `${parts[0]} ••••••••`;
  }
  return '••••••••';
}

export const COMMON_HEADER_SUGGESTIONS = [
  'Accept',
  'Authorization',
  'Cache-Control',
  'Content-Type',
  'If-None-Match',
  'X-API-Key',
  'X-Request-ID',
  'X-Correlation-ID',
  'Accept-Language',
];

export const COMMON_CONTENT_TYPES = [
  'application/json',
  'text/plain',
  'application/xml',
  'text/html',
  'application/javascript',
  'application/x-www-form-urlencoded',
];
