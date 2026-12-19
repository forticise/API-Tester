import { create } from 'zustand';
import type {
  ApiCollection,
  ApiRequest,
  AppRoute,
  AppSettings,
  Environment,
  HistoryEntry,
  HttpMethod,
  RequestTab,
  ToastMessage,
} from '@/src/types';
import { executeHttpRequest } from '@/src/services/requestEngine';
import { dbStorage } from '@/src/services/storage/indexedDb';
import {
  clearLocalPreferences,
  hasSeededWorkspace,
  loadActiveEnvironmentId,
  loadSettings,
  markWorkspaceSeeded,
  saveActiveEnvironmentId,
  saveSettings,
} from '@/src/services/storage/preferences';
import {
  createBlankRequest,
  createStarterCollection,
  createStarterEnvironment,
  createTabFromRequest,
  DEFAULT_SETTINGS,
  structuredCloneRequest,
} from '@/src/utils/defaults';
import { isSensitiveHeader, redactHeaderValue } from '@/src/utils/headers';
import { createId } from '@/src/utils/id';

const activeControllers = new Map<string, AbortController>();

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/collections',
  '/history',
  '/environments',
  '/settings',
  '/help',
];

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return '/';
  const path = window.location.pathname as AppRoute;
  return VALID_ROUTES.includes(path) ? path : '/';
}

function applyThemeClass(theme: 'dark' | 'light'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export type SaveState = 'saved' | 'saving' | 'unsaved';

interface AppState {
  hydrated: boolean;
  route: AppRoute;
  sidebarOpen: boolean;
  sidebarSection: 'collections' | 'history' | 'environments' | 'saved' | 'help';
  settings: AppSettings;
  saveState: SaveState;
  lastSavedAt: number | null;

  collections: ApiCollection[];
  environments: Environment[];
  activeEnvironmentId: string | null;
  history: HistoryEntry[];

  tabs: RequestTab[];
  activeTabId: string;

  toasts: ToastMessage[];
  importModalOpen: boolean;
  exportModalOpen: boolean;
  codeModalOpen: boolean;
  saveRequestModalTabId: string | null;

  // Navigation & layout
  initialize: () => Promise<void>;
  navigate: (route: AppRoute) => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarSection: (section: AppState['sidebarSection']) => void;
  setImportModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setCodeModalOpen: (open: boolean) => void;
  setSaveRequestModalTabId: (tabId: string | null) => void;

  // Settings & theme
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleTheme: () => void;

  // Toasts
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Tabs & request editing
  openNewTab: (initial?: Partial<ApiRequest>) => void;
  openRequestInTab: (request: ApiRequest, forceNew?: boolean) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  duplicateTab: (tabId: string) => void;
  updateActiveRequest: (updater: (req: ApiRequest) => ApiRequest) => void;
  updateTabRequest: (tabId: string, updater: (req: ApiRequest) => ApiRequest) => void;
  setTabConfigTab: (tabId: string, tab: RequestTab['activeConfigTab']) => void;
  setTabResponseTab: (tabId: string, tab: RequestTab['activeResponseTab']) => void;

  // Request execution
  sendTabRequest: (tabId: string) => Promise<void>;
  cancelTabRequest: (tabId: string) => void;

  // Collections CRUD
  createCollection: (name: string, description?: string) => Promise<ApiCollection>;
  renameCollection: (collectionId: string, name: string, description?: string) => Promise<void>;
  deleteCollection: (collectionId: string) => Promise<void>;
  createFolder: (collectionId: string, name: string, parentFolderId?: string | null) => Promise<void>;
  renameFolder: (collectionId: string, folderId: string, name: string) => Promise<void>;
  deleteFolder: (collectionId: string, folderId: string) => Promise<void>;
  saveTabToCollection: (
    tabId: string,
    collectionId: string,
    folderId: string | null,
    name?: string
  ) => Promise<void>;
  saveTabInPlace: (tabId: string) => Promise<boolean>;
  duplicateCollectionRequest: (collectionId: string, requestId: string) => Promise<void>;
  renameCollectionRequest: (collectionId: string, requestId: string, name: string) => Promise<void>;
  deleteCollectionRequest: (collectionId: string, requestId: string) => Promise<void>;
  moveCollectionRequest: (
    sourceCollectionId: string,
    requestId: string,
    targetCollectionId: string,
    targetFolderId: string | null
  ) => Promise<void>;
  reorderCollectionRequest: (
    collectionId: string,
    requestId: string,
    direction: 'up' | 'down'
  ) => Promise<void>;
  importCollections: (collections: ApiCollection[]) => Promise<void>;
  loadExampleCollection: () => Promise<void>;

  // Environments CRUD
  setActiveEnvironment: (envId: string | null) => void;
  createEnvironment: (name: string) => Promise<Environment>;
  updateEnvironment: (environment: Environment) => Promise<void>;
  deleteEnvironment: (envId: string) => Promise<void>;

  // History CRUD
  openHistoryEntry: (entry: HistoryEntry, autoSend?: boolean) => Promise<void>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;

  // Data reset
  clearAllLocalData: () => Promise<void>;
}

const initialSettings = loadSettings();
applyThemeClass(initialSettings.theme);

const initialTab = createTabFromRequest(
  createBlankRequest({
    name: 'Get Single Post',
    method: initialSettings.defaultMethod || 'GET',
    url: 'https://jsonplaceholder.typicode.com/posts/1',
  }),
  false
);

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  route: getInitialRoute(),
  sidebarOpen: true,
  sidebarSection: 'collections',
  settings: initialSettings,
  saveState: 'saved',
  lastSavedAt: null,

  collections: [],
  environments: [],
  activeEnvironmentId: loadActiveEnvironmentId(),
  history: [],

  tabs: [initialTab],
  activeTabId: initialTab.id,

  toasts: [],
  importModalOpen: false,
  exportModalOpen: false,
  codeModalOpen: false,
  saveRequestModalTabId: null,

  initialize: async () => {
    try {
      let [collections, environments, history] = await Promise.all([
        dbStorage.loadCollections(),
        dbStorage.loadEnvironments(),
        dbStorage.loadHistory(),
      ]);

      // Seed starter collection & environment once on first launch
      if (!hasSeededWorkspace() && collections.length === 0 && environments.length === 0) {
        const starterCol = createStarterCollection();
        const starterEnv = createStarterEnvironment();
        await Promise.all([
          dbStorage.saveCollection(starterCol),
          dbStorage.saveEnvironment(starterEnv),
        ]);
        collections = [starterCol];
        environments = [starterEnv];
        markWorkspaceSeeded();
        saveActiveEnvironmentId(starterEnv.id);
      }

      // Prune expired history entries
      const { historyRetentionDays, maxHistoryEntries } = get().settings;
      const cutoff = Date.now() - historyRetentionDays * 24 * 60 * 60 * 1000;
      const validHistory = history
        .filter((h) => h.timestamp >= cutoff)
        .slice(0, maxHistoryEntries);

      const storedActiveEnvId = loadActiveEnvironmentId();
      const activeEnvExists =
        storedActiveEnvId && environments.some((env) => env.id === storedActiveEnvId);

      // Sync initial tab to first request in starter collection if available
      const firstReq = collections[0]?.requests[0];
      const nextTabs = firstReq ? [createTabFromRequest(firstReq, false)] : get().tabs;

      set({
        hydrated: true,
        collections,
        environments,
        activeEnvironmentId: activeEnvExists ? storedActiveEnvId : null,
        history: validHistory,
        tabs: nextTabs,
        activeTabId: nextTabs[0].id,
      });
    } catch (err) {
      set({ hydrated: true });
      get().addToast({
        type: 'warning',
        title: 'Local storage unavailable',
        description:
          err instanceof Error
            ? err.message
            : 'IndexedDB could not be initialized. Changes will stay in memory for this session.',
      });
    }
  },

  navigate: (route) => {
    if (typeof window !== 'undefined' && window.location.pathname !== route) {
      window.history.pushState({}, '', route);
    }
    set({ route });
  },

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarSection: (sidebarSection) => set({ sidebarSection }),
  setImportModalOpen: (importModalOpen) => set({ importModalOpen }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setCodeModalOpen: (codeModalOpen) => set({ codeModalOpen }),
  setSaveRequestModalTabId: (saveRequestModalTabId) => set({ saveRequestModalTabId }),

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    applyThemeClass(next.theme);
    saveSettings(next);
    set({ settings: next, saveState: 'saved', lastSavedAt: Date.now() });
  },

  toggleTheme: () => {
    const nextTheme = get().settings.theme === 'dark' ? 'light' : 'dark';
    get().updateSettings({ theme: nextTheme });
  },

  addToast: (toast) => {
    const id = createId('toast');
    const full: ToastMessage = { id, durationMs: 4000, ...toast };
    set((state) => ({ toasts: [...state.toasts.slice(-4), full] }));
    if (full.durationMs && full.durationMs > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, full.durationMs);
    }
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },

  openNewTab: (initial) => {
    const defaultMethod: HttpMethod = get().settings.defaultMethod || 'GET';
    const tab = createTabFromRequest(
      createBlankRequest({ method: defaultMethod, ...initial }),
      false
    );
    set((state) => ({
      tabs: [...state.tabs, tab],
      activeTabId: tab.id,
    }));
    get().navigate('/');
  },

  openRequestInTab: (request, forceNew = false) => {
    const { tabs } = get();
    if (!forceNew) {
      const existing = tabs.find((t) => t.request.id === request.id);
      if (existing) {
        set({ activeTabId: existing.id });
        get().navigate('/');
        return;
      }
    }
    const clone = structuredCloneRequest(request);
    if (forceNew) {
      clone.id = createId('req');
      clone.name = `${request.name} (Copy)`;
      clone.collectionId = null;
      clone.folderId = null;
    }
    const tab = createTabFromRequest(clone, forceNew);
    set((state) => ({
      tabs: [...state.tabs, tab],
      activeTabId: tab.id,
    }));
    get().navigate('/');
  },

  closeTab: (tabId) => {
    activeControllers.get(tabId)?.abort();
    activeControllers.delete(tabId);
    const { tabs, activeTabId } = get();
    if (tabs.length === 1) {
      const replacement = createTabFromRequest(
        createBlankRequest({ method: get().settings.defaultMethod }),
        false
      );
      set({ tabs: [replacement], activeTabId: replacement.id });
      return;
    }
    const idx = tabs.findIndex((t) => t.id === tabId);
    const nextTabs = tabs.filter((t) => t.id !== tabId);
    const nextActive =
      activeTabId === tabId
        ? nextTabs[Math.min(idx, nextTabs.length - 1)].id
        : activeTabId;
    set({ tabs: nextTabs, activeTabId: nextActive });
  },

  setActiveTab: (activeTabId) => set({ activeTabId }),

  duplicateTab: (tabId) => {
    const source = get().tabs.find((t) => t.id === tabId);
    if (!source) return;
    const copy = structuredCloneRequest(source.request);
    copy.id = createId('req');
    copy.name = `${source.request.name} (Copy)`;
    copy.collectionId = null;
    copy.folderId = null;
    const tab = createTabFromRequest(copy, true);
    set((state) => ({ tabs: [...state.tabs, tab], activeTabId: tab.id }));
    get().addToast({ type: 'info', title: 'Request duplicated in new tab' });
  },

  updateActiveRequest: (updater) => {
    get().updateTabRequest(get().activeTabId, updater);
  },

  updateTabRequest: (tabId, updater) => {
    set((state) => ({
      saveState: 'unsaved',
      tabs: state.tabs.map((tab) => {
        if (tab.id !== tabId) return tab;
        const nextReq = updater(tab.request);
        return {
          ...tab,
          request: { ...nextReq, updatedAt: Date.now() },
          isDirty: true,
        };
      }),
    }));
  },

  setTabConfigTab: (tabId, activeConfigTab) => {
    set((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, activeConfigTab } : t)),
    }));
  },

  setTabResponseTab: (tabId, activeResponseTab) => {
    set((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, activeResponseTab } : t)),
    }));
  },

  sendTabRequest: async (tabId) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    // Abort any existing request on this tab
    activeControllers.get(tabId)?.abort();
    const controller = new AbortController();
    activeControllers.set(tabId, controller);

    const activeEnv =
      state.environments.find((e) => e.id === state.activeEnvironmentId) ?? null;

    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tabId
          ? { ...t, isLoading: true, response: null }
          : t
      ),
    }));

    const response = await executeHttpRequest({
      request: tab.request,
      environment: activeEnv,
      timeoutMs: state.settings.defaultTimeoutMs,
      signal: controller.signal,
    });

    if (activeControllers.get(tabId) === controller) {
      activeControllers.delete(tabId);
    }

    // Revoke previous blob URL if replaced
    const prevBlobUrl = tab.response?.bodyBlobUrl;
    if (prevBlobUrl && prevBlobUrl !== response.bodyBlobUrl) {
      URL.revokeObjectURL(prevBlobUrl);
    }

    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isLoading: false,
              response,
              activeResponseTab: 'body',
            }
          : t
      ),
    }));

    // Record in history (redact secrets unless user explicitly enabled storeSecretsInHistory)
    const keepSecrets = get().settings.storeSecretsInHistory;
    const historyEntry: HistoryEntry = {
      id: createId('hist'),
      method: tab.request.method,
      url: response.requestSnapshot.url || tab.request.url,
      name: tab.request.name,
      timestamp: response.startedAt,
      status: response.status > 0 ? response.status : undefined,
      statusText: response.statusText || undefined,
      durationMs: response.durationMs,
      sizeBytes: response.sizeBytes,
      errorKind: response.error?.kind,
      requestSnapshot: {
        method: tab.request.method,
        url: tab.request.url,
        params: tab.request.params.map((p) => ({ ...p })),
        headers: tab.request.headers.map((h) => ({
          ...h,
          value:
            !keepSecrets && isSensitiveHeader(h.key)
              ? redactHeaderValue(h.key, h.value)
              : h.value,
        })),
        body: {
          mode: tab.request.body.mode,
          json: tab.request.body.json,
          raw: tab.request.body.raw,
          rawContentType: tab.request.body.rawContentType,
          urlEncoded: tab.request.body.urlEncoded.map((r) => ({ ...r })),
          formData: tab.request.body.formData.map(({ file: _file, ...rest }) => ({ ...rest })),
        },
        authType: tab.request.auth.type,
      },
    };

    try {
      await dbStorage.saveHistoryEntry(historyEntry);
    } catch {
      // Ignore storage error
    }

    set((s) => ({
      history: [historyEntry, ...s.history].slice(0, s.settings.maxHistoryEntries),
    }));

    if (response.error) {
      if (response.error.kind === 'aborted') {
        get().addToast({ type: 'info', title: 'Request cancelled' });
      } else {
        get().addToast({
          type: 'error',
          title: response.error.title,
          description: response.error.message,
        });
      }
    } else {
      get().addToast({
        type: response.ok ? 'success' : 'warning',
        title: `${response.status} ${response.statusText || ''}`.trim(),
        description: `Completed in ${response.durationMs} ms`,
        durationMs: 2500,
      });
    }
  },

  cancelTabRequest: (tabId) => {
    const controller = activeControllers.get(tabId);
    if (controller) {
      controller.abort();
      activeControllers.delete(tabId);
    }
  },

  createCollection: async (name, description = '') => {
    const now = Date.now();
    const collection: ApiCollection = {
      id: createId('col'),
      name: name.trim() || 'New Collection',
      description: description.trim(),
      folders: [],
      requests: [],
      createdAt: now,
      updatedAt: now,
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(collection);
    set((s) => ({
      collections: [collection, ...s.collections],
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: `Collection "${collection.name}" created` });
    return collection;
  },

  renameCollection: async (collectionId, name, description) => {
    const target = get().collections.find((c) => c.id === collectionId);
    if (!target) return;
    const updated: ApiCollection = {
      ...target,
      name: name.trim() || target.name,
      description: description !== undefined ? description : target.description,
      updatedAt: Date.now(),
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updated);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updated : c)),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Collection updated' });
  },

  deleteCollection: async (collectionId) => {
    set({ saveState: 'saving' });
    await dbStorage.deleteCollection(collectionId);
    set((s) => ({
      collections: s.collections.filter((c) => c.id !== collectionId),
      tabs: s.tabs.map((t) =>
        t.request.collectionId === collectionId
          ? { ...t, request: { ...t.request, collectionId: null, folderId: null }, isDirty: true }
          : t
      ),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Collection deleted' });
  },

  createFolder: async (collectionId, name, parentFolderId = null) => {
    const target = get().collections.find((c) => c.id === collectionId);
    if (!target) return;
    const now = Date.now();
    const updated: ApiCollection = {
      ...target,
      updatedAt: now,
      folders: [
        ...target.folders,
        {
          id: createId('fld'),
          name: name.trim() || 'New Folder',
          parentFolderId,
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updated);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updated : c)),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: `Folder "${name.trim() || 'New Folder'}" created` });
  },

  renameFolder: async (collectionId, folderId, name) => {
    const target = get().collections.find((c) => c.id === collectionId);
    if (!target) return;
    const now = Date.now();
    const updated: ApiCollection = {
      ...target,
      updatedAt: now,
      folders: target.folders.map((f) =>
        f.id === folderId ? { ...f, name: name.trim() || f.name, updatedAt: now } : f
      ),
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updated);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updated : c)),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
  },

  deleteFolder: async (collectionId, folderId) => {
    const target = get().collections.find((c) => c.id === collectionId);
    if (!target) return;

    // Collect nested folder IDs
    const idsToDelete = new Set<string>([folderId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of target.folders) {
        if (f.parentFolderId && idsToDelete.has(f.parentFolderId) && !idsToDelete.has(f.id)) {
          idsToDelete.add(f.id);
          changed = true;
        }
      }
    }

    const updated: ApiCollection = {
      ...target,
      updatedAt: Date.now(),
      folders: target.folders.filter((f) => !idsToDelete.has(f.id)),
      requests: target.requests.filter((r) => !(r.folderId && idsToDelete.has(r.folderId))),
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updated);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updated : c)),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Folder deleted' });
  },

  saveTabToCollection: async (tabId, collectionId, folderId, name) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    const col = get().collections.find((c) => c.id === collectionId);
    if (!tab || !col) return;

    const now = Date.now();
    const requestToSave: ApiRequest = {
      ...structuredCloneRequest(tab.request),
      name: (name ?? tab.request.name).trim() || 'Untitled Request',
      collectionId,
      folderId,
      updatedAt: now,
    };

    const existingIdx = col.requests.findIndex((r) => r.id === requestToSave.id);
    const nextRequests =
      existingIdx >= 0
        ? col.requests.map((r, i) => (i === existingIdx ? requestToSave : r))
        : [...col.requests, requestToSave];

    const updatedCol: ApiCollection = {
      ...col,
      requests: nextRequests,
      updatedAt: now,
    };

    // If request moved from another collection, remove it there
    const prevColId = tab.request.collectionId;
    if (prevColId && prevColId !== collectionId) {
      const prevCol = get().collections.find((c) => c.id === prevColId);
      if (prevCol) {
        const cleanedPrev: ApiCollection = {
          ...prevCol,
          requests: prevCol.requests.filter((r) => r.id !== requestToSave.id),
          updatedAt: now,
        };
        await dbStorage.saveCollection(cleanedPrev);
        set((s) => ({
          collections: s.collections.map((c) => (c.id === prevColId ? cleanedPrev : c)),
        }));
      }
    }

    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updatedCol);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updatedCol : c)),
      tabs: s.tabs.map((t) =>
        t.id === tabId
          ? { ...t, request: requestToSave, isDirty: false }
          : t
      ),
      saveState: 'saved',
      lastSavedAt: now,
      saveRequestModalTabId: null,
    }));
    get().addToast({
      type: 'success',
      title: `Saved "${requestToSave.name}"`,
      description: `Added to ${col.name}`,
    });
  },

  saveTabInPlace: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab) return false;
    const colId = tab.request.collectionId;
    if (!colId || !get().collections.some((c) => c.id === colId)) {
      set({ saveRequestModalTabId: tabId });
      return false;
    }
    await get().saveTabToCollection(tabId, colId, tab.request.folderId ?? null);
    return true;
  },

  duplicateCollectionRequest: async (collectionId, requestId) => {
    const col = get().collections.find((c) => c.id === collectionId);
    const req = col?.requests.find((r) => r.id === requestId);
    if (!col || !req) return;
    const now = Date.now();
    const copy: ApiRequest = {
      ...structuredCloneRequest(req),
      id: createId('req'),
      name: `${req.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    const updatedCol: ApiCollection = {
      ...col,
      requests: [...col.requests, copy],
      updatedAt: now,
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updatedCol);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updatedCol : c)),
      saveState: 'saved',
      lastSavedAt: now,
    }));
    get().addToast({ type: 'success', title: `Duplicated "${req.name}"` });
  },

  renameCollectionRequest: async (collectionId, requestId, name) => {
    const col = get().collections.find((c) => c.id === collectionId);
    if (!col) return;
    const clean = name.trim();
    if (!clean) return;
    const now = Date.now();
    const updatedCol: ApiCollection = {
      ...col,
      updatedAt: now,
      requests: col.requests.map((r) =>
        r.id === requestId ? { ...r, name: clean, updatedAt: now } : r
      ),
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updatedCol);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updatedCol : c)),
      tabs: s.tabs.map((t) =>
        t.request.id === requestId ? { ...t, request: { ...t.request, name: clean } } : t
      ),
      saveState: 'saved',
      lastSavedAt: now,
    }));
  },

  deleteCollectionRequest: async (collectionId, requestId) => {
    const col = get().collections.find((c) => c.id === collectionId);
    if (!col) return;
    const updatedCol: ApiCollection = {
      ...col,
      updatedAt: Date.now(),
      requests: col.requests.filter((r) => r.id !== requestId),
    };
    set({ saveState: 'saving' });
    await dbStorage.saveCollection(updatedCol);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updatedCol : c)),
      tabs: s.tabs.map((t) =>
        t.request.id === requestId
          ? { ...t, request: { ...t.request, collectionId: null, folderId: null }, isDirty: true }
          : t
      ),
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Request removed from collection' });
  },

  moveCollectionRequest: async (
    sourceCollectionId,
    requestId,
    targetCollectionId,
    targetFolderId
  ) => {
    const sourceCol = get().collections.find((c) => c.id === sourceCollectionId);
    const targetCol = get().collections.find((c) => c.id === targetCollectionId);
    const req = sourceCol?.requests.find((r) => r.id === requestId);
    if (!sourceCol || !targetCol || !req) return;

    const now = Date.now();
    const movedReq: ApiRequest = {
      ...req,
      collectionId: targetCollectionId,
      folderId: targetFolderId,
      updatedAt: now,
    };

    set({ saveState: 'saving' });
    if (sourceCollectionId === targetCollectionId) {
      const updated: ApiCollection = {
        ...sourceCol,
        updatedAt: now,
        requests: sourceCol.requests.map((r) => (r.id === requestId ? movedReq : r)),
      };
      await dbStorage.saveCollection(updated);
      set((s) => ({
        collections: s.collections.map((c) => (c.id === sourceCollectionId ? updated : c)),
        tabs: s.tabs.map((t) => (t.request.id === requestId ? { ...t, request: movedReq } : t)),
        saveState: 'saved',
        lastSavedAt: now,
      }));
    } else {
      const nextSource: ApiCollection = {
        ...sourceCol,
        updatedAt: now,
        requests: sourceCol.requests.filter((r) => r.id !== requestId),
      };
      const nextTarget: ApiCollection = {
        ...targetCol,
        updatedAt: now,
        requests: [...targetCol.requests, movedReq],
      };
      await Promise.all([
        dbStorage.saveCollection(nextSource),
        dbStorage.saveCollection(nextTarget),
      ]);
      set((s) => ({
        collections: s.collections.map((c) =>
          c.id === sourceCollectionId ? nextSource : c.id === targetCollectionId ? nextTarget : c
        ),
        tabs: s.tabs.map((t) => (t.request.id === requestId ? { ...t, request: movedReq } : t)),
        saveState: 'saved',
        lastSavedAt: now,
      }));
    }
    get().addToast({ type: 'success', title: `Moved "${req.name}"` });
  },

  reorderCollectionRequest: async (collectionId, requestId, direction) => {
    const col = get().collections.find((c) => c.id === collectionId);
    if (!col) return;
    const target = col.requests.find((r) => r.id === requestId);
    if (!target) return;

    const siblings = col.requests.filter((r) => (r.folderId ?? null) === (target.folderId ?? null));
    const idxInSiblings = siblings.findIndex((r) => r.id === requestId);
    const swapIdx = direction === 'up' ? idxInSiblings - 1 : idxInSiblings + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;

    const other = siblings[swapIdx];
    const nextRequests = [...col.requests];
    const a = nextRequests.findIndex((r) => r.id === target.id);
    const b = nextRequests.findIndex((r) => r.id === other.id);
    [nextRequests[a], nextRequests[b]] = [nextRequests[b], nextRequests[a]];

    const updated: ApiCollection = {
      ...col,
      requests: nextRequests,
      updatedAt: Date.now(),
    };
    await dbStorage.saveCollection(updated);
    set((s) => ({
      collections: s.collections.map((c) => (c.id === collectionId ? updated : c)),
    }));
  },

  importCollections: async (imported) => {
    set({ saveState: 'saving' });
    for (const col of imported) {
      await dbStorage.saveCollection(col);
    }
    set((s) => ({
      collections: [...imported, ...s.collections],
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
  },

  loadExampleCollection: async () => {
    const col = createStarterCollection();
    await dbStorage.saveCollection(col);
    set((s) => ({
      collections: [col, ...s.collections],
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Example collection loaded' });
  },

  setActiveEnvironment: (envId) => {
    saveActiveEnvironmentId(envId);
    set({ activeEnvironmentId: envId });
  },

  createEnvironment: async (name) => {
    const now = Date.now();
    const env: Environment = {
      id: createId('env'),
      name: name.trim() || 'New Environment',
      variables: [],
      createdAt: now,
      updatedAt: now,
    };
    set({ saveState: 'saving' });
    await dbStorage.saveEnvironment(env);
    set((s) => ({
      environments: [...s.environments, env].sort((a, b) => a.name.localeCompare(b.name)),
      activeEnvironmentId: s.activeEnvironmentId ?? env.id,
      saveState: 'saved',
      lastSavedAt: now,
    }));
    saveActiveEnvironmentId(get().activeEnvironmentId);
    get().addToast({ type: 'success', title: `Environment "${env.name}" created` });
    return env;
  },

  updateEnvironment: async (environment) => {
    const updated: Environment = { ...environment, updatedAt: Date.now() };
    set({ saveState: 'saving' });
    await dbStorage.saveEnvironment(updated);
    set((s) => ({
      environments: s.environments
        .map((e) => (e.id === updated.id ? updated : e))
        .sort((a, b) => a.name.localeCompare(b.name)),
      saveState: 'saved',
      lastSavedAt: updated.updatedAt,
    }));
  },

  deleteEnvironment: async (envId) => {
    set({ saveState: 'saving' });
    await dbStorage.deleteEnvironment(envId);
    const nextActive = get().activeEnvironmentId === envId ? null : get().activeEnvironmentId;
    saveActiveEnvironmentId(nextActive);
    set((s) => ({
      environments: s.environments.filter((e) => e.id !== envId),
      activeEnvironmentId: nextActive,
      saveState: 'saved',
      lastSavedAt: Date.now(),
    }));
    get().addToast({ type: 'success', title: 'Environment deleted' });
  },

  openHistoryEntry: async (entry, autoSend = false) => {
    const req = createBlankRequest({
      name: entry.name || `${entry.method} Request`,
      method: entry.requestSnapshot.method,
      url: entry.requestSnapshot.url,
      params: entry.requestSnapshot.params.map((p) => ({ ...p })),
      headers: entry.requestSnapshot.headers.map((h) => ({ ...h })),
      body: {
        ...entry.requestSnapshot.body,
        urlEncoded: entry.requestSnapshot.body.urlEncoded.map((r) => ({ ...r })),
        formData: entry.requestSnapshot.body.formData.map((r) => ({ ...r, file: null })),
      },
    });
    const tab = createTabFromRequest(req, true);
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
    }));
    get().navigate('/');
    if (autoSend) {
      await get().sendTabRequest(tab.id);
    }
  },

  deleteHistoryEntry: async (id) => {
    await dbStorage.deleteHistoryEntry(id);
    set((s) => ({ history: s.history.filter((h) => h.id !== id) }));
  },

  clearHistory: async () => {
    await dbStorage.clearHistory();
    set({ history: [] });
    get().addToast({ type: 'success', title: 'Request history cleared' });
  },

  clearAllLocalData: async () => {
    for (const ctrl of activeControllers.values()) {
      ctrl.abort();
    }
    activeControllers.clear();
    await dbStorage.clearAllData();
    clearLocalPreferences();
    markWorkspaceSeeded();
    applyThemeClass(DEFAULT_SETTINGS.theme);
    const blankTab = createTabFromRequest(createBlankRequest({ url: '' }), false);
    set({
      collections: [],
      environments: [],
      activeEnvironmentId: null,
      history: [],
      settings: { ...DEFAULT_SETTINGS },
      tabs: [blankTab],
      activeTabId: blankTab.id,
      saveState: 'saved',
      lastSavedAt: Date.now(),
    });
    get().addToast({
      type: 'success',
      title: 'All local data cleared',
      description: 'Collections, environments, history, and preferences have been deleted.',
    });
  },
}));
