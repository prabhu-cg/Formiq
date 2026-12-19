/** Minimal promise wrapper over IndexedDB. No dependencies; all data stays in the user's browser. */

export const DB_NAME = "formiq";
export const DB_VERSION = 2;
export const STORES = {
  projects: "projects",
  templates: "templates",
  settings: "settings",
  // V1.1
  blueprintTemplates: "blueprintTemplates",
  contexts: "contexts",
  collections: "collections",
  libraryMeta: "libraryMeta",
  libraryItems: "libraryItems",
  usage: "usage",
} as const;
export type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

export function isStorageAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export function openDb(): Promise<IDBDatabase> {
  if (!isStorageAvailable()) return Promise.reject(new Error("IndexedDB is not available in this browser."));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.projects)) {
        const s = db.createObjectStore(STORES.projects, { keyPath: "id" });
        s.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains(STORES.templates)) db.createObjectStore(STORES.templates, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.settings)) db.createObjectStore(STORES.settings, { keyPath: "key" });
      // v2 stores are purely additive: upgrading never touches existing V1.0 records.
      for (const name of [STORES.blueprintTemplates, STORES.contexts, STORES.collections, STORES.libraryItems]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.libraryMeta)) db.createObjectStore(STORES.libraryMeta, { keyPath: "key" });
      if (!db.objectStoreNames.contains(STORES.usage)) {
        const u = db.createObjectStore(STORES.usage, { keyPath: "id" });
        u.createIndex("at", "at");
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Could not open the local database."));
    };
    req.onblocked = () => reject(new Error("The local database is blocked by another tab. Close other Formiq tabs and retry."));
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error ?? new Error("Database request failed."));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error ?? new Error("Database transaction failed."));
    tx.onabort = () => rej(tx.error ?? new Error("Database transaction was aborted."));
  });
}

export async function getAll(store: StoreName): Promise<unknown[]> {
  const db = await openDb();
  return wrap(db.transaction(store, "readonly").objectStore(store).getAll());
}

export async function getOne(store: StoreName, key: string): Promise<unknown | undefined> {
  const db = await openDb();
  return wrap(db.transaction(store, "readonly").objectStore(store).get(key));
}

export async function putMany(store: StoreName, values: unknown[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  await done(tx);
}

export const putOne = (store: StoreName, value: unknown) => putMany(store, [value]);

export async function deleteOne(store: StoreName, key: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).delete(key);
  await done(tx);
}

export async function clearStores(stores: StoreName[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(stores, "readwrite");
  for (const s of stores) tx.objectStore(s).clear();
  await done(tx);
}

/** Test helper: close and drop the database. */
export async function resetDatabase(): Promise<void> {
  if (dbPromise) {
    try {
      (await dbPromise).close();
    } catch {
      /* ignore */
    }
    dbPromise = null;
  }
  if (!isStorageAvailable()) return;
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
}
