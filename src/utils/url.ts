import type { KeyValueRow } from '@/src/types';
import { createId } from './id';

export interface UrlValidationResult {
  valid: boolean;
  error?: string;
  normalizedUrl?: string;
}

/**
 * Validates HTTP/HTTPS URLs. Checks after environment variable resolution.
 */
export function validateUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please enter a request URL (for example, https://api.example.com/v1/users).',
    };
  }

  if (/\{\{[^}]+\}\}/.test(trimmed)) {
    return {
      valid: false,
      error: 'URL contains unresolved environment variables.',
    };
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    const scheme = trimmed.split(':')[0];
    return {
      valid: false,
      error: `Unsupported protocol "${scheme}:". Only http:// and https:// URLs are supported.`,
    };
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      error: 'URL must start with https:// or http://.',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return {
        valid: false,
        error: 'URL is missing a valid hostname.',
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      error: 'Invalid URL format. Check hostname, port, and path syntax.',
    };
  }
}

/**
 * Extracts query string from URL without corrupting template variables like {{BASE_URL}}.
 */
export function splitUrlAndQuery(url: string): { base: string; query: string; hash: string } {
  const hashIdx = url.indexOf('#');
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const withoutHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const qIdx = withoutHash.indexOf('?');
  if (qIdx < 0) {
    return { base: withoutHash, query: '', hash };
  }
  return {
    base: withoutHash.slice(0, qIdx),
    query: withoutHash.slice(qIdx + 1),
    hash,
  };
}

/**
 * Parses a raw query string into KeyValueRow entries while preserving existing rows' descriptions & disabled entries.
 */
export function parseQueryParamsFromUrl(url: string, existing: KeyValueRow[] = []): KeyValueRow[] {
  const { query } = splitUrlAndQuery(url);
  const disabledExisting = existing.filter((row) => !row.enabled && row.key.trim() !== '');

  if (!query) {
    return disabledExisting;
  }

  const pairs = query.split('&').filter((part) => part.length > 0);
  const usedIds = new Set<string>();

  const parsed: KeyValueRow[] = pairs.map((pair) => {
    const eqIdx = pair.indexOf('=');
    const rawKey = eqIdx >= 0 ? pair.slice(0, eqIdx) : pair;
    const rawVal = eqIdx >= 0 ? pair.slice(eqIdx + 1) : '';
    const key = safeDecodeURIComponent(rawKey);
    const value = safeDecodeURIComponent(rawVal);

    const match = existing.find(
      (row) => row.enabled && row.key === key && !usedIds.has(row.id)
    );
    if (match) {
      usedIds.add(match.id);
      return {
        ...match,
        key,
        value,
      };
    }
    return {
      id: createId('param'),
      key,
      value,
      description: '',
      enabled: true,
    };
  });

  return [...parsed, ...disabledExisting];
}

/**
 * Builds the synchronized URL string from a base URL and query parameter rows.
 * Preserves {{VAR}} tokens unencoded so users can read them clearly.
 */
export function syncUrlWithParams(currentUrl: string, params: KeyValueRow[]): string {
  const { base, hash } = splitUrlAndQuery(currentUrl);
  const enabledParams = params.filter((p) => p.enabled && p.key.trim() !== '');
  if (enabledParams.length === 0) {
    return `${base}${hash}`;
  }

  const queryString = enabledParams
    .map((p) => `${encodePreservingTemplates(p.key)}=${encodePreservingTemplates(p.value)}`)
    .join('&');

  return `${base}?${queryString}${hash}`;
}

/**
 * Appends extra query params (e.g., API Key in query) to an already resolved URL.
 */
export function appendQueryParams(
  url: string,
  extraParams: Array<{ key: string; value: string }>
): string {
  if (extraParams.length === 0) return url;
  const parsed = new URL(url);
  for (const param of extraParams) {
    if (param.key.trim()) {
      parsed.searchParams.append(param.key, param.value);
    }
  }
  return parsed.toString();
}

export function buildUrlFromParts(baseUrl: string, params: KeyValueRow[]): string {
  const { base, query, hash } = splitUrlAndQuery(baseUrl);
  const enabledParams = params.filter((p) => p.enabled && p.key.trim() !== '');

  // If user has explicit enabled params table entries, they represent the active query parameters
  if (enabledParams.length > 0) {
    const encoded = enabledParams
      .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
      .join('&');
    return `${base}?${encoded}${hash}`;
  }

  // Otherwise preserve any existing raw query on the URL if params table was empty
  if (params.length === 0 && query) {
    return `${base}?${query}${hash}`;
  }

  return `${base}${hash}`;
}

export function encodePreservingTemplates(value: string): string {
  return value
    .split(/(\{\{[^}]+\}\})/g)
    .map((segment) => {
      if (/^\{\{[^}]+\}\}$/.test(segment)) {
        return segment;
      }
      return encodeURIComponent(segment);
    })
    .join('');
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}
