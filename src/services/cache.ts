// 财报类数据缓存：统一异步接口，按运行环境选择后端。
// - Tauri 客户端：Rust 端 SQLite（appDataDir/cache.db），无 5MB 配额、不阻塞主线程
// - 浏览器 Web：IndexedDB，异步且容量远大于 localStorage
// - 兜底（旧浏览器 / Node 校验脚本）：localStorage，保持原有 vc.* 格式
import { isTauriRuntime } from './http.ts';

export interface CacheEntry<T> {
  t: number;
  d: T;
}

export interface CacheConfig {
  key: string;
  ttl: number;
  limit: number;
  enabled?: boolean;
}

export interface LocalCache<T> {
  get(id: string): Promise<T | null>;
  set(id: string, data: T): Promise<void>;
}

interface CacheBackend<T> {
  get(id: string): Promise<T | null>;
  set(id: string, data: T): Promise<void>;
}

// ===== Tauri：SQLite =====
async function tauriGet<T>(namespace: string, id: string, ttl: number): Promise<T | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  const raw = await invoke<string | null>('cache_get', { namespace, id, ttlMs: ttl });
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function tauriSet<T>(
  namespace: string,
  id: string,
  data: T,
  ttl: number,
  limit: number
): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('cache_set', {
    namespace,
    id,
    payload: JSON.stringify(data),
    ttlMs: ttl,
    limit,
  });
}

// ===== Web：IndexedDB =====
const IDB_NAME = 'valuecompass-cache';
const IDB_VERSION = 1;
const IDB_STORE = 'entries';

interface IdbEntry<T> {
  namespace: string;
  id: string;
  updatedAt: number;
  payload: T;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: ['namespace', 'id'] });
        store.createIndex('namespace', 'namespace');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function idbGet<T>(namespace: string, id: string, ttl: number): Promise<T | null> {
  const db = await openDb();
  const tx = db.transaction(IDB_STORE, 'readwrite');
  const store = tx.objectStore(IDB_STORE);
  const entry = (await requestResult(store.get([namespace, id]))) as IdbEntry<T> | undefined;
  if (!entry) {
    await transactionDone(tx);
    return null;
  }
  if (ttl > 0 && Date.now() - entry.updatedAt >= ttl) {
    store.delete([namespace, id]);
    await transactionDone(tx);
    return null;
  }
  await transactionDone(tx);
  return entry.payload;
}

async function idbSet<T>(
  namespace: string,
  id: string,
  data: T,
  ttl: number,
  limit: number
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(IDB_STORE, 'readwrite');
  const store = tx.objectStore(IDB_STORE);
  const now = Date.now();
  store.put({ namespace, id, updatedAt: now, payload: data } satisfies IdbEntry<T>);
  if (ttl > 0 || limit > 0) {
    const entries = (await requestResult(
      store.index('namespace').getAll(namespace)
    )) as Array<IdbEntry<T>>;
    entries.sort((a, b) => b.updatedAt - a.updatedAt);
    const keep = new Set((limit > 0 ? entries.slice(0, limit) : entries).map((entry) => entry.id));
    for (const entry of entries) {
      const expired = ttl > 0 && now - entry.updatedAt > ttl;
      if (expired || !keep.has(entry.id)) {
        store.delete([entry.namespace, entry.id]);
      }
    }
  }
  await transactionDone(tx);
}

// ===== 兜底：localStorage =====
function createLocalStorageBackend<T>(key: string, ttl: number, limit: number): CacheBackend<T> {
  function readAll(): Record<string, CacheEntry<T>> {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      return {}; // 数据损坏直接丢弃
    }
  }

  function writeAll(all: Record<string, CacheEntry<T>>): void {
    const now = Date.now();
    for (const id of Object.keys(all)) {
      if (now - all[id].t > ttl) delete all[id];
    }
    const ids = Object.keys(all);
    if (ids.length > limit) {
      ids
        .sort((a, b) => all[a].t - all[b].t)
        .slice(0, ids.length - limit)
        .forEach((id) => delete all[id]);
    }
    try {
      localStorage.setItem(key, JSON.stringify(all));
    } catch {
      localStorage.removeItem(key); // 超限就清空重来，不做精细淘汰
    }
  }

  return {
    async get(id) {
      const hit = readAll()[id];
      if (!hit || Date.now() - hit.t >= ttl) return null;
      return hit.d;
    },
    async set(id, data) {
      const all = readAll();
      all[id] = { t: Date.now(), d: data };
      writeAll(all);
    },
  };
}

function createBackend<T>({ key, ttl, limit }: CacheConfig): CacheBackend<T> {
  if (isTauriRuntime()) {
    return {
      get: (id) => tauriGet<T>(key, id, ttl),
      set: (id, data) => tauriSet<T>(key, id, data, ttl, limit),
    };
  }
  if (typeof indexedDB !== 'undefined') {
    return {
      get: (id) => idbGet<T>(key, id, ttl),
      set: (id, data) => idbSet<T>(key, id, data, ttl, limit),
    };
  }
  return createLocalStorageBackend<T>(key, ttl, limit);
}

export function createCache<T>({ key, ttl, limit, enabled = true }: CacheConfig): LocalCache<T> {
  const backend = createBackend<T>({ key, ttl, limit, enabled });
  const usesPersistentBackend = isTauriRuntime() || typeof indexedDB !== 'undefined';
  if (enabled && usesPersistentBackend && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(key); // 迁移到 IndexedDB / SQLite 后清理旧的 localStorage 缓存
    } catch {
      // ignore
    }
  }
  return {
    async get(id) {
      if (!enabled) return null;
      try {
        return await backend.get(id);
      } catch {
        return null; // 缓存故障不影响主流程
      }
    },
    async set(id, data) {
      if (!enabled) return;
      try {
        await backend.set(id, data);
      } catch {
        // 写入失败忽略，下次重新拉取
      }
    },
  };
}
