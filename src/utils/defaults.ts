import type {
  ApiCollection,
  ApiRequest,
  AppSettings,
  AuthConfig,
  Environment,
  FormDataRow,
  HttpMethod,
  KeyValueRow,
  RequestTab,
} from '@/src/types';
import { createId } from './id';

export const HTTP_METHODS: HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

export const METHODS_WITHOUT_BODY = new Set<HttpMethod>(['GET', 'HEAD']);

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultMethod: 'GET',
  defaultTimeoutMs: 30000,
  historyRetentionDays: 30,
  maxHistoryEntries: 250,
  editorFontSize: 13,
  prettyPrintJsonByDefault: true,
  wordWrapResponse: true,
  workspaceName: 'Personal Workspace',
  storeSecretsInHistory: false,
};

export function createEmptyKeyValueRow(overrides: Partial<KeyValueRow> = {}): KeyValueRow {
  return {
    id: createId('kv'),
    key: '',
    value: '',
    description: '',
    enabled: true,
    ...overrides,
  };
}

export function createEmptyFormDataRow(overrides: Partial<FormDataRow> = {}): FormDataRow {
  return {
    id: createId('fd'),
    key: '',
    value: '',
    type: 'text',
    description: '',
    enabled: true,
    file: null,
    ...overrides,
  };
}

export function createDefaultAuth(): AuthConfig {
  return {
    type: 'none',
    apiKey: { key: 'X-API-Key', value: '', in: 'header' },
    bearer: { token: '' },
    basic: { username: '', password: '' },
    oauth2: {
      token: '',
      headerPrefix: 'Bearer',
      authUrl: '',
      tokenUrl: '',
      clientId: '',
      scope: '',
      redirectUri: typeof window !== 'undefined' ? `${window.location.origin}/oauth/callback` : '',
      grantType: 'manual',
    },
  };
}

export function createBlankRequest(overrides: Partial<ApiRequest> = {}): ApiRequest {
  const now = Date.now();
  return {
    id: createId('req'),
    name: 'Untitled Request',
    method: 'GET',
    url: '',
    params: [],
    headers: [
      createEmptyKeyValueRow({ key: 'Accept', value: 'application/json', description: 'Expected response format' }),
    ],
    auth: createDefaultAuth(),
    body: {
      mode: 'none',
      json: '{\n  \n}',
      raw: '',
      rawContentType: 'text/plain',
      formData: [],
      urlEncoded: [],
    },
    collectionId: null,
    folderId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function createTabFromRequest(request: ApiRequest, isDirty = false): RequestTab {
  return {
    id: createId('tab'),
    request: structuredCloneRequest(request),
    isDirty,
    response: null,
    isLoading: false,
    activeConfigTab: 'params',
    activeResponseTab: 'body',
  };
}

export function structuredCloneRequest(req: ApiRequest): ApiRequest {
  return {
    ...req,
    params: req.params.map((p) => ({ ...p })),
    headers: req.headers.map((h) => ({ ...h })),
    auth: {
      type: req.auth.type,
      apiKey: req.auth.apiKey ? { ...req.auth.apiKey } : undefined,
      bearer: req.auth.bearer ? { ...req.auth.bearer } : undefined,
      basic: req.auth.basic ? { ...req.auth.basic } : undefined,
      oauth2: req.auth.oauth2 ? { ...req.auth.oauth2 } : undefined,
    },
    body: {
      ...req.body,
      formData: req.body.formData.map((r) => ({ ...r })),
      urlEncoded: req.body.urlEncoded.map((r) => ({ ...r })),
    },
  };
}

/**
 * Creates a real, working starter collection referencing live public test endpoints (JSONPlaceholder).
 * No fake responses are ever generated; every request executes over the network.
 */
export function createStarterCollection(): ApiCollection {
  const now = Date.now();
  const collectionId = createId('col');
  const postsFolderId = createId('fld');
  const usersFolderId = createId('fld');

  return {
    id: collectionId,
    name: 'REST Starter Collection',
    description: 'Sample REST requests targeting the public JSONPlaceholder API. Execute them live or duplicate as templates.',
    createdAt: now,
    updatedAt: now,
    folders: [
      { id: postsFolderId, name: 'Posts', description: 'CRUD operations for posts', createdAt: now, updatedAt: now },
      { id: usersFolderId, name: 'Users', description: 'User directory queries', createdAt: now, updatedAt: now },
    ],
    requests: [
      createBlankRequest({
        name: 'Get Single Post',
        method: 'GET',
        url: 'https://jsonplaceholder.typicode.com/posts/1',
        collectionId,
        folderId: postsFolderId,
        description: 'Fetch a single post resource by ID.',
      }),
      createBlankRequest({
        name: 'List Posts by User',
        method: 'GET',
        url: 'https://jsonplaceholder.typicode.com/posts?userId=1',
        params: [
          createEmptyKeyValueRow({ key: 'userId', value: '1', description: 'Filter posts by author ID' }),
        ],
        collectionId,
        folderId: postsFolderId,
      }),
      createBlankRequest({
        name: 'Create Post',
        method: 'POST',
        url: 'https://jsonplaceholder.typicode.com/posts',
        collectionId,
        folderId: postsFolderId,
        headers: [
          createEmptyKeyValueRow({ key: 'Accept', value: 'application/json' }),
          createEmptyKeyValueRow({ key: 'Content-Type', value: 'application/json' }),
        ],
        body: {
          mode: 'json',
          json: JSON.stringify(
            {
              title: 'Forticise API Tester',
              body: 'Testing a real POST request with JSON payload.',
              userId: 1,
            },
            null,
            2
          ),
          raw: '',
          rawContentType: 'text/plain',
          formData: [],
          urlEncoded: [],
        },
      }),
      createBlankRequest({
        name: 'List Users',
        method: 'GET',
        url: 'https://jsonplaceholder.typicode.com/users',
        collectionId,
        folderId: usersFolderId,
      }),
    ],
  };
}

export function createStarterEnvironment(): Environment {
  const now = Date.now();
  return {
    id: createId('env'),
    name: 'Development',
    createdAt: now,
    updatedAt: now,
    variables: [
      {
        id: createId('var'),
        key: 'BASE_URL',
        value: 'https://jsonplaceholder.typicode.com',
        secret: false,
        enabled: true,
        description: 'Public read/write REST API for testing',
      },
      {
        id: createId('var'),
        key: 'USER_ID',
        value: '1',
        secret: false,
        enabled: true,
        description: 'Sample user identifier',
      },
    ],
  };
}

export function getMethodColorClasses(method: HttpMethod): string {
  switch (method) {
    case 'GET':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'POST':
      return 'text-amber-600 dark:text-amber-400';
    case 'PUT':
      return 'text-blue-600 dark:text-blue-400';
    case 'PATCH':
      return 'text-cyan-600 dark:text-cyan-400';
    case 'DELETE':
      return 'text-rose-600 dark:text-rose-400';
    case 'HEAD':
      return 'text-violet-600 dark:text-violet-400';
    case 'OPTIONS':
      return 'text-slate-600 dark:text-slate-300';
    default:
      return 'text-slate-600 dark:text-slate-300';
  }
}
