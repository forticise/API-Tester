import type {
  ApiCollection,
  ApiRequest,
  AuthConfig,
  CollectionFolder,
  HttpMethod,
  ImportResult,
  KeyValueRow,
} from '@/src/types';
import { createBlankRequest, createDefaultAuth, createEmptyFormDataRow, createEmptyKeyValueRow, HTTP_METHODS } from '@/src/utils/defaults';
import { createId } from '@/src/utils/id';

export interface ForticiseExportBundle {
  format: 'forticise-api-tester';
  version: '1.0.0';
  exportedAt: string;
  collections: ApiCollection[];
}

export function exportForticiseCollections(collections: ApiCollection[]): string {
  const sanitized = collections.map((col) => ({
    ...col,
    requests: col.requests.map((req) => ({
      ...req,
      body: {
        ...req.body,
        formData: req.body.formData.map(({ file: _file, ...rest }) => ({
          ...rest,
          file: null,
        })),
      },
    })),
  }));

  const bundle: ForticiseExportBundle = {
    format: 'forticise-api-tester',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    collections: sanitized,
  };
  return JSON.stringify(bundle, null, 2);
}

interface PostmanKv {
  key?: string;
  value?: string;
  description?: string;
  disabled?: boolean;
  type?: string;
  src?: string | string[];
}

interface PostmanAuth {
  type?: string;
  bearer?: Array<{ key: string; value: unknown }>;
  basic?: Array<{ key: string; value: unknown }>;
  apikey?: Array<{ key: string; value: unknown }>;
  oauth2?: Array<{ key: string; value: unknown }>;
}

interface PostmanItem {
  name?: string;
  description?: string;
  item?: PostmanItem[];
  event?: unknown[];
  request?: {
    method?: string;
    header?: PostmanKv[];
    auth?: PostmanAuth;
    description?: string;
    url?:
      | string
      | {
          raw?: string;
          query?: PostmanKv[];
        };
    body?: {
      mode?: string;
      raw?: string;
      urlencoded?: PostmanKv[];
      formdata?: PostmanKv[];
      options?: { raw?: { language?: string } };
    };
  };
}

interface PostmanCollection {
  info?: {
    name?: string;
    description?: string;
    schema?: string;
  };
  auth?: PostmanAuth;
  event?: unknown[];
  item?: PostmanItem[];
}

export function exportPostmanV21Collection(collection: ApiCollection): string {
  const mapRequestToPostmanItem = (req: ApiRequest): PostmanItem => {
    const query: PostmanKv[] = req.params
      .filter((p) => p.key.trim() !== '')
      .map((p) => ({
        key: p.key,
        value: p.value,
        description: p.description || '',
        disabled: !p.enabled,
      }));

    const header: PostmanKv[] = req.headers
      .filter((h) => h.key.trim() !== '')
      .map((h) => ({
        key: h.key,
        value: h.value,
        description: h.description || '',
        disabled: !h.enabled,
      }));

    let body: NonNullable<PostmanItem['request']>['body'] = undefined;
    if (req.body.mode === 'json') {
      body = {
        mode: 'raw',
        raw: req.body.json,
        options: { raw: { language: 'json' } },
      };
    } else if (req.body.mode === 'raw') {
      body = {
        mode: 'raw',
        raw: req.body.raw,
        options: { raw: { language: 'text' } },
      };
    } else if (req.body.mode === 'urlencoded') {
      body = {
        mode: 'urlencoded',
        urlencoded: req.body.urlEncoded.map((r) => ({
          key: r.key,
          value: r.value,
          description: r.description || '',
          disabled: !r.enabled,
        })),
      };
    } else if (req.body.mode === 'form-data') {
      body = {
        mode: 'formdata',
        formdata: req.body.formData.map((r) => ({
          key: r.key,
          value: r.type === 'text' ? r.value : undefined,
          src: r.type === 'file' ? r.fileName || '' : undefined,
          type: r.type,
          description: r.description || '',
          disabled: !r.enabled,
        })),
      };
    }

    let auth: PostmanAuth | undefined;
    if (req.auth.type === 'bearer' && req.auth.bearer) {
      auth = {
        type: 'bearer',
        bearer: [{ key: 'token', value: req.auth.bearer.token }],
      };
    } else if (req.auth.type === 'basic' && req.auth.basic) {
      auth = {
        type: 'basic',
        basic: [
          { key: 'username', value: req.auth.basic.username },
          { key: 'password', value: req.auth.basic.password },
        ],
      };
    } else if (req.auth.type === 'api-key' && req.auth.apiKey) {
      auth = {
        type: 'apikey',
        apikey: [
          { key: 'key', value: req.auth.apiKey.key },
          { key: 'value', value: req.auth.apiKey.value },
          { key: 'in', value: req.auth.apiKey.in },
        ],
      };
    } else if (req.auth.type === 'oauth2' && req.auth.oauth2) {
      auth = {
        type: 'oauth2',
        oauth2: [
          { key: 'accessToken', value: req.auth.oauth2.token },
          { key: 'headerPrefix', value: req.auth.oauth2.headerPrefix },
        ],
      };
    }

    return {
      name: req.name,
      request: {
        method: req.method,
        header,
        auth,
        description: req.description || '',
        url: {
          raw: req.url,
          query,
        },
        body,
      },
    };
  };

  const buildFolderItems = (parentFolderId: string | null): PostmanItem[] => {
    const folders = collection.folders
      .filter((f) => (f.parentFolderId ?? null) === parentFolderId)
      .map((folder) => ({
        name: folder.name,
        description: folder.description || '',
        item: buildFolderItems(folder.id),
      }));

    const folderRequests = collection.requests
      .filter((r) => (r.folderId ?? null) === parentFolderId)
      .map(mapRequestToPostmanItem);

    return [...folders, ...folderRequests];
  };

  const output: PostmanCollection = {
    info: {
      name: collection.name,
      description: collection.description || '',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: buildFolderItems(null),
  };

  return JSON.stringify(output, null, 2);
}

export function importCollectionsFromJson(jsonText: string): ImportResult {
  if (!jsonText.trim()) {
    throw new Error('The imported file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON';
    throw new Error(`Invalid JSON file: ${message}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Imported JSON must be an object.');
  }

  const record = parsed as Record<string, unknown>;

  // Case 1: Forticise native format
  if (record.format === 'forticise-api-tester' && Array.isArray(record.collections)) {
    return parseForticiseBundle(record as unknown as ForticiseExportBundle);
  }

  // Case 2: Postman Collection v2.1
  if (
    record.info &&
    typeof record.info === 'object' &&
    Array.isArray(record.item)
  ) {
    return parsePostmanCollection(record as unknown as PostmanCollection);
  }

  throw new Error(
    'Unrecognized collection format. Supported formats are Forticise native JSON and Postman Collection v2.1.'
  );
}

function parseForticiseBundle(bundle: ForticiseExportBundle): ImportResult {
  const warnings: string[] = [];
  const now = Date.now();
  const collections: ApiCollection[] = [];

  for (const rawCol of bundle.collections) {
    if (!rawCol || typeof rawCol !== 'object' || typeof rawCol.name !== 'string') {
      warnings.push('Skipped an invalid collection entry without a name.');
      continue;
    }

    const newColId = createId('col');
    const folderIdMap = new Map<string, string>();
    const folders: CollectionFolder[] = [];

    if (Array.isArray(rawCol.folders)) {
      for (const f of rawCol.folders) {
        if (!f || typeof f.name !== 'string') continue;
        const newId = createId('fld');
        folderIdMap.set(f.id, newId);
        folders.push({
          id: newId,
          name: f.name,
          description: typeof f.description === 'string' ? f.description : '',
          parentFolderId: null,
          createdAt: now,
          updatedAt: now,
        });
      }
      // Remap parentFolderId
      rawCol.folders.forEach((f, idx) => {
        if (f?.parentFolderId && folderIdMap.has(f.parentFolderId) && folders[idx]) {
          folders[idx].parentFolderId = folderIdMap.get(f.parentFolderId) ?? null;
        }
      });
    }

    const requests: ApiRequest[] = [];
    if (Array.isArray(rawCol.requests)) {
      for (const r of rawCol.requests) {
        if (!r || typeof r !== 'object') continue;
        const method = normalizeMethod(r.method, warnings);
        requests.push(
          createBlankRequest({
            name: typeof r.name === 'string' && r.name.trim() ? r.name : 'Imported Request',
            method,
            url: typeof r.url === 'string' ? r.url : '',
            description: typeof r.description === 'string' ? r.description : '',
            params: Array.isArray(r.params)
              ? r.params.map((p) =>
                  createEmptyKeyValueRow({
                    key: String(p.key ?? ''),
                    value: String(p.value ?? ''),
                    description: String(p.description ?? ''),
                    enabled: p.enabled !== false,
                  })
                )
              : [],
            headers: Array.isArray(r.headers)
              ? r.headers.map((h) =>
                  createEmptyKeyValueRow({
                    key: String(h.key ?? ''),
                    value: String(h.value ?? ''),
                    description: String(h.description ?? ''),
                    enabled: h.enabled !== false,
                  })
                )
              : [],
            auth: r.auth ?? createDefaultAuth(),
            body: r.body
              ? {
                  ...r.body,
                  formData: Array.isArray(r.body.formData)
                    ? r.body.formData.map((row) =>
                        createEmptyFormDataRow({
                          key: String(row.key ?? ''),
                          value: String(row.value ?? ''),
                          type: row.type === 'file' ? 'file' : 'text',
                          description: String(row.description ?? ''),
                          enabled: row.enabled !== false,
                          fileName: row.fileName,
                        })
                      )
                    : [],
                  urlEncoded: Array.isArray(r.body.urlEncoded)
                    ? r.body.urlEncoded.map((row) =>
                        createEmptyKeyValueRow({
                          key: String(row.key ?? ''),
                          value: String(row.value ?? ''),
                          description: String(row.description ?? ''),
                          enabled: row.enabled !== false,
                        })
                      )
                    : [],
                }
              : createBlankRequest().body,
            collectionId: newColId,
            folderId: r.folderId ? folderIdMap.get(r.folderId) ?? null : null,
            createdAt: now,
            updatedAt: now,
          })
        );
      }
    }

    collections.push({
      id: newColId,
      name: rawCol.name,
      description: typeof rawCol.description === 'string' ? rawCol.description : '',
      folders,
      requests,
      createdAt: now,
      updatedAt: now,
    });
  }

  return { collections, warnings, format: 'forticise-v1' };
}

function parsePostmanAuth(auth: PostmanAuth | undefined, warnings: string[]): AuthConfig {
  const base = createDefaultAuth();
  if (!auth || !auth.type || auth.type === 'noauth') return base;

  const findVal = (arr: Array<{ key: string; value: unknown }> | undefined, key: string) => {
    const match = arr?.find((item) => item.key === key);
    return match ? String(match.value ?? '') : '';
  };

  if (auth.type === 'bearer') {
    base.type = 'bearer';
    base.bearer = { token: findVal(auth.bearer, 'token') };
  } else if (auth.type === 'basic') {
    base.type = 'basic';
    base.basic = {
      username: findVal(auth.basic, 'username'),
      password: findVal(auth.basic, 'password'),
    };
  } else if (auth.type === 'apikey') {
    const location = findVal(auth.apikey, 'in') === 'query' ? 'query' : 'header';
    base.type = 'api-key';
    base.apiKey = {
      key: findVal(auth.apikey, 'key') || 'X-API-Key',
      value: findVal(auth.apikey, 'value'),
      in: location,
    };
  } else if (auth.type === 'oauth2') {
    base.type = 'oauth2';
    base.oauth2 = {
      ...base.oauth2!,
      token: findVal(auth.oauth2, 'accessToken'),
      headerPrefix: findVal(auth.oauth2, 'headerPrefix') || 'Bearer',
    };
    warnings.push('OAuth 2.0 configuration was imported in manual token mode. Automated OAuth grant flows are not executed.');
  } else {
    warnings.push(`Authentication type "${auth.type}" is not supported and defaulted to No Auth.`);
  }
  return base;
}

function parsePostmanCollection(col: PostmanCollection): ImportResult {
  const warnings: string[] = [];
  const schema = col.info?.schema || '';
  if (schema && !schema.includes('v2.1') && !schema.includes('v2.0')) {
    warnings.push(`Postman schema "${schema}" may have partial compatibility with v2.1 import.`);
  }
  if (Array.isArray(col.event) && col.event.length > 0) {
    warnings.push('Collection-level pre-request/test scripts are not executed and were skipped.');
  }

  const now = Date.now();
  const collectionId = createId('col');
  const folders: CollectionFolder[] = [];
  const requests: ApiRequest[] = [];
  const collectionAuth = parsePostmanAuth(col.auth, warnings);

  const walkItems = (items: PostmanItem[], parentFolderId: string | null) => {
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (Array.isArray(item.event) && item.event.length > 0) {
        warnings.push(`Scripts in "${item.name || 'item'}" were skipped because script execution is disabled.`);
      }

      if (Array.isArray(item.item)) {
        const folderId = createId('fld');
        folders.push({
          id: folderId,
          name: item.name || 'Untitled Folder',
          description: typeof item.description === 'string' ? item.description : '',
          parentFolderId,
          createdAt: now,
          updatedAt: now,
        });
        walkItems(item.item, folderId);
        continue;
      }

      if (item.request) {
        const pmReq = item.request;
        const method = normalizeMethod(pmReq.method, warnings);
        const url =
          typeof pmReq.url === 'string'
            ? pmReq.url
            : typeof pmReq.url?.raw === 'string'
            ? pmReq.url.raw
            : '';

        const params: KeyValueRow[] =
          typeof pmReq.url === 'object' && Array.isArray(pmReq.url?.query)
            ? pmReq.url.query.map((q) =>
                createEmptyKeyValueRow({
                  key: String(q.key ?? ''),
                  value: String(q.value ?? ''),
                  description: String(q.description ?? ''),
                  enabled: !q.disabled,
                })
              )
            : [];

        const headers: KeyValueRow[] = Array.isArray(pmReq.header)
          ? pmReq.header.map((h) =>
              createEmptyKeyValueRow({
                key: String(h.key ?? ''),
                value: String(h.value ?? ''),
                description: String(h.description ?? ''),
                enabled: !h.disabled,
              })
            )
          : [];

        const body = createBlankRequest().body;
        if (pmReq.body) {
          const mode = pmReq.body.mode;
          if (mode === 'raw') {
            const lang = pmReq.body.options?.raw?.language;
            if (lang === 'json' || (!lang && isProbablyJson(pmReq.body.raw || ''))) {
              body.mode = 'json';
              body.json = pmReq.body.raw || '';
            } else {
              body.mode = 'raw';
              body.raw = pmReq.body.raw || '';
              body.rawContentType =
                lang === 'xml'
                  ? 'application/xml'
                  : lang === 'html'
                  ? 'text/html'
                  : lang === 'javascript'
                  ? 'application/javascript'
                  : 'text/plain';
            }
          } else if (mode === 'urlencoded' && Array.isArray(pmReq.body.urlencoded)) {
            body.mode = 'urlencoded';
            body.urlEncoded = pmReq.body.urlencoded.map((u) =>
              createEmptyKeyValueRow({
                key: String(u.key ?? ''),
                value: String(u.value ?? ''),
                description: String(u.description ?? ''),
                enabled: !u.disabled,
              })
            );
          } else if (mode === 'formdata' && Array.isArray(pmReq.body.formdata)) {
            body.mode = 'form-data';
            body.formData = pmReq.body.formdata.map((f) => {
              const isFile = f.type === 'file';
              if (isFile) {
                warnings.push(
                  `File attachment field "${f.key || 'file'}" in "${item.name || 'request'}" must be re-selected locally.`
                );
              }
              return createEmptyFormDataRow({
                key: String(f.key ?? ''),
                value: isFile ? '' : String(f.value ?? ''),
                type: isFile ? 'file' : 'text',
                description: String(f.description ?? ''),
                enabled: !f.disabled,
                fileName: isFile ? (Array.isArray(f.src) ? f.src[0] : f.src) : undefined,
              });
            });
          } else if (mode && mode !== 'none') {
            warnings.push(
              `Body mode "${mode}" in "${item.name || 'request'}" is not supported and defaulted to None.`
            );
          }
        }

        const auth = pmReq.auth
          ? parsePostmanAuth(pmReq.auth, warnings)
          : { ...collectionAuth };

        requests.push(
          createBlankRequest({
            name: item.name || 'Imported Request',
            method,
            url,
            description:
              typeof pmReq.description === 'string'
                ? pmReq.description
                : typeof item.description === 'string'
                ? item.description
                : '',
            params,
            headers,
            auth,
            body,
            collectionId,
            folderId: parentFolderId,
            createdAt: now,
            updatedAt: now,
          })
        );
      }
    }
  };

  walkItems(col.item || [], null);

  return {
    collections: [
      {
        id: collectionId,
        name: col.info?.name || 'Imported Postman Collection',
        description: typeof col.info?.description === 'string' ? col.info.description : '',
        folders,
        requests,
        createdAt: now,
        updatedAt: now,
      },
    ],
    warnings: Array.from(new Set(warnings)),
    format: 'postman-v2.1',
  };
}

function normalizeMethod(raw: string | undefined, warnings: string[]): HttpMethod {
  const upper = (raw || 'GET').toUpperCase();
  if ((HTTP_METHODS as string[]).includes(upper)) {
    return upper as HttpMethod;
  }
  warnings.push(`Unsupported HTTP method "${raw}" defaulted to GET.`);
  return 'GET';
}

function isProbablyJson(str: string): boolean {
  const t = str.trim();
  if (!t) return false;
  if (!(t.startsWith('{') || t.startsWith('['))) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}
