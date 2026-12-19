export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS';

export type BodyMode = 'none' | 'json' | 'raw' | 'form-data' | 'urlencoded';

export type RawLanguage = 'text' | 'json' | 'xml' | 'html' | 'javascript';

export type AuthType = 'none' | 'api-key' | 'bearer' | 'basic' | 'oauth2';

export interface KeyValueRow {
  id: string;
  key: string;
  value: string;
  description?: string;
  enabled: boolean;
}

export interface FormDataRow {
  id: string;
  key: string;
  value: string;
  type: 'text' | 'file';
  description?: string;
  enabled: boolean;
  file?: File | null;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
}

export interface AuthConfig {
  type: AuthType;
  apiKey?: {
    key: string;
    value: string;
    in: 'header' | 'query';
  };
  bearer?: {
    token: string;
  };
  basic?: {
    username: string;
    password: string;
  };
  oauth2?: {
    token: string;
    headerPrefix: string;
    authUrl?: string;
    tokenUrl?: string;
    clientId?: string;
    scope?: string;
    redirectUri?: string;
    grantType?: 'authorization_code_pkce' | 'client_credentials' | 'manual';
  };
}

export interface RequestBodyConfig {
  mode: BodyMode;
  json: string;
  raw: string;
  rawContentType: string;
  formData: FormDataRow[];
  urlEncoded: KeyValueRow[];
}

export interface ApiRequest {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValueRow[];
  headers: KeyValueRow[];
  auth: AuthConfig;
  body: RequestBodyConfig;
  description?: string;
  collectionId?: string | null;
  folderId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CollectionFolder {
  id: string;
  name: string;
  description?: string;
  parentFolderId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ApiCollection {
  id: string;
  name: string;
  description?: string;
  folders: CollectionFolder[];
  requests: ApiRequest[];
  createdAt: number;
  updatedAt: number;
}

export interface EnvironmentVariable {
  id: string;
  key: string;
  value: string;
  secret: boolean;
  enabled: boolean;
  description?: string;
}

export interface Environment {
  id: string;
  name: string;
  variables: EnvironmentVariable[];
  createdAt: number;
  updatedAt: number;
}

export type ResponseErrorKind =
  | 'invalid-url'
  | 'invalid-json'
  | 'unresolved-var'
  | 'cors-or-network'
  | 'timeout'
  | 'aborted'
  | 'unknown';

export interface ExecutedRequestSnapshot {
  method: HttpMethod;
  url: string;
  headers: Array<{ key: string; value: string; redacted?: boolean }>;
  bodyPreview?: string;
  bodyMode: BodyMode;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  timeoutMs: number;
}

export interface ApiResponse {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Array<{ key: string; value: string }>;
  bodyText: string;
  bodyBlobUrl?: string;
  bodyBlob?: Blob;
  contentType: string;
  responseKind: 'json' | 'html' | 'xml' | 'javascript' | 'text' | 'binary' | 'empty';
  sizeBytes: number;
  durationMs: number;
  startedAt: number;
  completedAt: number;
  jsonParseError?: string;
  parsedJson?: unknown;
  cookies: Array<{ name: string; value: string }>;
  cookiesNote: string;
  error?: {
    kind: ResponseErrorKind;
    title: string;
    message: string;
    details?: string[];
  };
  requestSnapshot: ExecutedRequestSnapshot;
}

export interface HistoryEntry {
  id: string;
  method: HttpMethod;
  url: string;
  name?: string;
  timestamp: number;
  status?: number;
  statusText?: string;
  durationMs?: number;
  sizeBytes?: number;
  errorKind?: ResponseErrorKind;
  /** Redacted snapshot so secrets are never persisted in history by default */
  requestSnapshot: {
    method: HttpMethod;
    url: string;
    params: KeyValueRow[];
    headers: KeyValueRow[];
    body: {
      mode: BodyMode;
      json: string;
      raw: string;
      rawContentType: string;
      urlEncoded: KeyValueRow[];
      formData: Array<Omit<FormDataRow, 'file'>>;
    };
    authType: AuthType;
  };
}

export interface RequestTab {
  id: string;
  request: ApiRequest;
  isDirty: boolean;
  response: ApiResponse | null;
  isLoading: boolean;
  activeConfigTab: 'params' | 'auth' | 'headers' | 'body' | 'scripts';
  activeResponseTab: 'body' | 'headers' | 'cookies' | 'details';
}

export type ThemeMode = 'dark' | 'light';

export interface AppSettings {
  theme: ThemeMode;
  defaultMethod: HttpMethod;
  defaultTimeoutMs: number;
  historyRetentionDays: number;
  maxHistoryEntries: number;
  editorFontSize: number;
  prettyPrintJsonByDefault: boolean;
  wordWrapResponse: boolean;
  workspaceName: string;
  storeSecretsInHistory: boolean;
}

export type AppRoute =
  | '/'
  | '/collections'
  | '/history'
  | '/environments'
  | '/settings'
  | '/help';

export type CodeLanguage = 'curl' | 'javascript-fetch' | 'python-requests' | 'nodejs-fetch';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
  durationMs?: number;
}

export interface ImportResult {
  collections: ApiCollection[];
  warnings: string[];
  format: 'forticise-v1' | 'postman-v2.1';
}
