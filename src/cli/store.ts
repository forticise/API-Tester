import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  ApiCollection,
  ApiRequest,
  Environment,
  HistoryEntry,
  HttpMethod,
} from '@/src/types';
import { isSensitiveHeader, redactHeaderValue } from '@/src/utils/headers';
import { createId } from '@/src/utils/id';

export interface CliConfig {
  defaultMethod: HttpMethod;
  defaultTimeoutMs: number;
  maxHistoryEntries: number;
  storeSecretsInHistory: boolean;
  prettyPrintJson: boolean;
  activeEnvironmentId: string | null;
}

export const DEFAULT_CLI_CONFIG: CliConfig = {
  defaultMethod: 'GET',
  defaultTimeoutMs: 30000,
  maxHistoryEntries: 500,
  storeSecretsInHistory: false,
  prettyPrintJson: true,
  activeEnvironmentId: null,
};

export function getForticiseHome(): string {
  if (process.env.FORTICISE_HOME && process.env.FORTICISE_HOME.trim()) {
    return path.resolve(process.env.FORTICISE_HOME.trim());
  }
  return path.join(os.homedir(), '.forticise');
}

function ensureHomeDir(): string {
  const dir = getForticiseHome();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

function filePath(name: string): string {
  return path.join(ensureHomeDir(), name);
}

function readJsonFile<T>(name: string, fallback: T): T {
  const target = filePath(name);
  if (!fs.existsSync(target)) return fallback;
  try {
    const raw = fs.readFileSync(target, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile<T>(name: string, data: T): void {
  const target = filePath(name);
  fs.writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
}

export const cliStore = {
  getHome(): string {
    return getForticiseHome();
  },

  loadConfig(): CliConfig {
    const loaded = readJsonFile<Partial<CliConfig>>('config.json', {});
    return { ...DEFAULT_CLI_CONFIG, ...loaded };
  },

  saveConfig(config: CliConfig): void {
    writeJsonFile('config.json', config);
  },

  resetConfig(): CliConfig {
    const fresh = { ...DEFAULT_CLI_CONFIG };
    writeJsonFile('config.json', fresh);
    return fresh;
  },

  loadCollections(): ApiCollection[] {
    return readJsonFile<ApiCollection[]>('collections.json', []);
  },

  saveCollections(collections: ApiCollection[]): void {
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
    writeJsonFile('collections.json', sanitized);
  },

  findCollection(nameOrId: string): ApiCollection | undefined {
    const all = this.loadCollections();
    const lower = nameOrId.toLowerCase();
    return (
      all.find((c) => c.id === nameOrId) ??
      all.find((c) => c.name.toLowerCase() === lower) ??
      all.find((c) => c.name.toLowerCase().includes(lower))
    );
  },

  loadEnvironments(): Environment[] {
    return readJsonFile<Environment[]>('environments.json', []);
  },

  saveEnvironments(environments: Environment[]): void {
    writeJsonFile('environments.json', environments);
  },

  findEnvironment(nameOrId: string): Environment | undefined {
    const all = this.loadEnvironments();
    const lower = nameOrId.toLowerCase();
    return (
      all.find((e) => e.id === nameOrId) ??
      all.find((e) => e.name.toLowerCase() === lower) ??
      all.find((e) => e.name.toLowerCase().includes(lower))
    );
  },

  getActiveEnvironment(): Environment | null {
    const config = this.loadConfig();
    if (!config.activeEnvironmentId) return null;
    return this.loadEnvironments().find((e) => e.id === config.activeEnvironmentId) ?? null;
  },

  loadHistory(): HistoryEntry[] {
    return readJsonFile<HistoryEntry[]>('history.json', []);
  },

  saveHistory(entries: HistoryEntry[]): void {
    writeJsonFile('history.json', entries);
  },

  recordHistory(
    request: ApiRequest,
    resolvedUrl: string,
    status: number,
    statusText: string,
    durationMs: number,
    sizeBytes: number,
    errorKind?: HistoryEntry['errorKind']
  ): HistoryEntry {
    const config = this.loadConfig();
    const entry: HistoryEntry = {
      id: createId('hist'),
      method: request.method,
      url: resolvedUrl || request.url,
      name: request.name,
      timestamp: Date.now(),
      status: status > 0 ? status : undefined,
      statusText: statusText || undefined,
      durationMs,
      sizeBytes,
      errorKind,
      requestSnapshot: {
        method: request.method,
        url: request.url,
        params: request.params.map((p) => ({ ...p })),
        headers: request.headers.map((h) => ({
          ...h,
          value:
            !config.storeSecretsInHistory && isSensitiveHeader(h.key)
              ? redactHeaderValue(h.key, h.value)
              : h.value,
        })),
        body: {
          mode: request.body.mode,
          json: request.body.json,
          raw: request.body.raw,
          rawContentType: request.body.rawContentType,
          urlEncoded: request.body.urlEncoded.map((r) => ({ ...r })),
          formData: request.body.formData.map(({ file: _file, ...rest }) => ({ ...rest })),
        },
        authType: request.auth.type,
      },
    };
    const next = [entry, ...this.loadHistory()].slice(0, config.maxHistoryEntries);
    this.saveHistory(next);
    return entry;
  },

  clearHistory(): void {
    this.saveHistory([]);
  },

  wipeAll(): void {
    const dir = getForticiseHome();
    if (fs.existsSync(dir)) {
      for (const name of ['collections.json', 'environments.json', 'history.json', 'config.json']) {
        const target = path.join(dir, name);
        if (fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
    }
  },
};
