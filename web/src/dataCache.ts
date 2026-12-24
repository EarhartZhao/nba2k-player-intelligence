import type { Dataset } from './types';

/**
 * Persistent client-side dataset cache.
 * The full parsed players array + meta are stored in IndexedDB (not surfaced in the URL / localStorage quota),
 * so closing and reopening the browser still has data available even without the network.
 */
const DB_NAME = 'scout27-local-cache';
const DB_VERSION = 1;
const STORE = 'datasets';
const KEY = 'nba2k27';
const LS_FALLBACK_KEY = 'scout27.dataset.fallback.v1';

export interface CachedDataset {
  key: string;
  schema: number;
  savedAt: number;
  snapshot: string;
  count: number;
  data: Dataset;
}

export function isValidDataset(value: unknown): value is Dataset {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<Dataset>;
  return (
    Array.isArray(d.players) &&
    d.players.length > 0 &&
    !!d.meta &&
    typeof d.meta === 'object' &&
    Array.isArray(d.meta.attrOrder) &&
    d.meta.attrOrder.length > 0 &&
    !!d.meta.badges &&
    typeof d.meta.badges === 'object' &&
    Array.isArray(d.meta.pageTypes)
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
}

export async function readCachedDataset(): Promise<CachedDataset | null> {
  // Primary store: IndexedDB (handles multi-MB structured player arrays).
  try {
    const db = await openDb();
    try {
      const record = await new Promise<CachedDataset | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(KEY);
        req.onsuccess = () => resolve(req.result as CachedDataset | undefined);
        req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
      });
      if (record && isValidDataset(record.data)) {
        return { ...record, count: record.data.players.length };
      }
    } finally {
      db.close();
    }
  } catch { /* fall through to localStorage fallback */ }

  // Fallback for browsers where IndexedDB is disabled.
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedDataset;
      if (parsed && isValidDataset(parsed.data)) {
        return { ...parsed, count: parsed.data.players.length };
      }
    }
  } catch { /* quota / privacy mode */ }
  return null;
}

export async function writeCachedDataset(data: Dataset): Promise<boolean> {
  if (!isValidDataset(data)) return false;
  const record: CachedDataset = {
    key: KEY,
    schema: DB_VERSION,
    savedAt: Date.now(),
    snapshot: data.meta.snapshot || '',
    count: data.players.length,
    data,
  };
  let idbSaved = false;
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
        tx.objectStore(STORE).put(record);
      });
      idbSaved = true;
    } finally {
      db.close();
    }
  } catch { /* try lightweight fallback below */ }

  if (!idbSaved) {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(record));
      idbSaved = true;
    } catch { /* storage unavailable; app still works online */ }
  }
  return idbSaved;
}

export async function fetchDatasetFromNetwork(
  onProgress?: (ratio: number, receivedBytes: number) => void,
  bustCache = false,
): Promise<Dataset> {
  const url = new URL(`${import.meta.env.BASE_URL}data/nba2k27.json`, window.location.href);
  if (bustCache) url.searchParams.set('_t', String(Date.now()));
  const res = await fetch(url.toString(), { cache: bustCache ? 'no-store' : 'no-cache' });
  if (!res.ok) throw new Error(`数据请求失败：HTTP ${res.status}`);
  let text = '';
  if (res.body) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    // Built dataset is ~3.1 MB uncompressed; use it as the progress denominator when Content-Length is absent/stale.
    const total = Number(res.headers.get('content-length')) || 3_210_000;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        received += value.byteLength;
        onProgress?.(Math.min(0.99, received / Math.max(total, received)), received);
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
    text = new TextDecoder('utf-8').decode(merged);
  } else {
    text = await res.text();
    onProgress?.(1, text.length);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('球员数据解析失败：文件格式异常');
  }
  if (!isValidDataset(parsed)) throw new Error('球员数据校验失败：缺少必要的数组或元数据');
  onProgress?.(1, text.length);
  return parsed;
}

/** After a cache-first boot, quietly refresh the local cache for the next visit when network has newer data. */
export async function refreshCacheInBackground(): Promise<void> {
  try {
    const fresh = await fetchDatasetFromNetwork();
    const cached = await readCachedDataset();
    const changed = !cached
      || cached.data.meta.generatedAt !== fresh.meta.generatedAt
      || cached.data.meta.snapshot !== fresh.meta.snapshot
      || cached.data.players.length !== fresh.players.length;
    if (changed) await writeCachedDataset(fresh);
  } catch { /* offline is expected: the cached array remains available */ }
}
