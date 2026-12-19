import type { ApiCollection, Environment, HistoryEntry } from '@/src/types';

const DB_NAME = 'forticise-api-tester';
const DB_VERSION = 1;

export const STORE_COLLECTIONS = 'collections';
export const STORE_ENVIRONMENTS = 'environments';
export const STORE_HISTORY = 'history';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
        db.createObjectStore(STORE_COLLECTIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ENVIRONMENTS)) {
        db.createObjectStore(STORE_ENVIRONMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        historyStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB database.'));
    };
  });

  return dbPromise;
}

export function resetDbConnectionForTests(): void {
  if (dbPromise) {
    dbPromise.then((db) => db.close()).catch(() => {});
  }
  dbPromise = null;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading ${storeName}`));
  });
}

async function putItem<T>(storeName: string, item: T): Promise<void> {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed saving to ${storeName}`));
  });
}

async function deleteItem(storeName: string, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed deleting from ${storeName}`));
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed clearing ${storeName}`));
  });
}

function stripFileObjectsFromCollection(collection: ApiCollection): ApiCollection {
  return {
    ...collection,
    requests: collection.requests.map((req) => ({
      ...req,
      body: {
        ...req.body,
        formData: req.body.formData.map((row) => ({
          ...row,
          // Browser File instances are intentionally not persisted across sessions
          file: null,
        })),
      },
    })),
  };
}

export const dbStorage = {
  async loadCollections(): Promise<ApiCollection[]> {
    const list = await getAll<ApiCollection>(STORE_COLLECTIONS);
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async saveCollection(collection: ApiCollection): Promise<void> {
    await putItem(STORE_COLLECTIONS, stripFileObjectsFromCollection(collection));
  },

  async deleteCollection(id: string): Promise<void> {
    await deleteItem(STORE_COLLECTIONS, id);
  },

  async loadEnvironments(): Promise<Environment[]> {
    const list = await getAll<Environment>(STORE_ENVIRONMENTS);
    return list.sort((a, b) => a.name.localeCompare(b.name));
  },

  async saveEnvironment(environment: Environment): Promise<void> {
    await putItem(STORE_ENVIRONMENTS, environment);
  },

  async deleteEnvironment(id: string): Promise<void> {
    await deleteItem(STORE_ENVIRONMENTS, id);
  },

  async loadHistory(): Promise<HistoryEntry[]> {
    const list = await getAll<HistoryEntry>(STORE_HISTORY);
    return list.sort((a, b) => b.timestamp - a.timestamp);
  },

  async saveHistoryEntry(entry: HistoryEntry): Promise<void> {
    await putItem(STORE_HISTORY, entry);
  },

  async deleteHistoryEntry(id: string): Promise<void> {
    await deleteItem(STORE_HISTORY, id);
  },

  async clearHistory(): Promise<void> {
    await clearStore(STORE_HISTORY);
  },

  async clearAllData(): Promise<void> {
    await Promise.all([
      clearStore(STORE_COLLECTIONS),
      clearStore(STORE_ENVIRONMENTS),
      clearStore(STORE_HISTORY),
    ]);
  },
};
