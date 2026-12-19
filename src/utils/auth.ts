import type { AuthConfig } from '@/src/types';

export interface AppliedAuth {
  headers: Record<string, string>;
  queryParams: Array<{ key: string; value: string }>;
}

/**
 * Browser-safe UTF-8 Base64 encoding for Basic Auth.
 */
export function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Generates request headers or query parameters for the configured authentication scheme.
 * Credentials are never logged or exposed in error messages.
 */
export function buildAuthArtifacts(auth: AuthConfig): AppliedAuth {
  const headers: Record<string, string> = {};
  const queryParams: Array<{ key: string; value: string }> = [];

  switch (auth.type) {
    case 'api-key': {
      const key = auth.apiKey?.key?.trim() ?? '';
      const value = auth.apiKey?.value ?? '';
      if (key) {
        if (auth.apiKey?.in === 'query') {
          queryParams.push({ key, value });
        } else {
          headers[key] = value;
        }
      }
      break;
    }
    case 'bearer': {
      const token = auth.bearer?.token?.trim() ?? '';
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      break;
    }
    case 'basic': {
      const username = auth.basic?.username ?? '';
      const password = auth.basic?.password ?? '';
      if (username || password) {
        headers['Authorization'] = `Basic ${encodeBase64Utf8(`${username}:${password}`)}`;
      }
      break;
    }
    case 'oauth2': {
      const token = auth.oauth2?.token?.trim() ?? '';
      const prefix = auth.oauth2?.headerPrefix?.trim() || 'Bearer';
      if (token) {
        headers['Authorization'] = `${prefix} ${token}`;
      }
      break;
    }
    case 'none':
    default:
      break;
  }

  return { headers, queryParams };
}

/**
 * Returns a copy of AuthConfig with secret values cleared (for history persistence).
 */
export function redactAuthConfig(auth: AuthConfig): AuthConfig {
  return {
    type: auth.type,
    apiKey: auth.apiKey
      ? { key: auth.apiKey.key, value: '', in: auth.apiKey.in }
      : undefined,
    bearer: auth.bearer ? { token: '' } : undefined,
    basic: auth.basic ? { username: auth.basic.username, password: '' } : undefined,
    oauth2: auth.oauth2
      ? { ...auth.oauth2, token: '' }
      : undefined,
  };
}
