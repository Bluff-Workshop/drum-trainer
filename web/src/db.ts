// Minimal promise wrapper over IndexedDB (ported from guitar-trainer). Tables: drum-kb/catalog/SCHEMA.md.
// The origin is shared with other apps: only the `drum-trainer` database is ever opened.
const NAME = 'drum-trainer', VERSION = 1;
const STORES: Record<string, IDBObjectStoreParameters> = {
  lesson_progress: { keyPath: 'lesson_id' }, attempt: { keyPath: 'id', autoIncrement: true }, practice_day: { keyPath: 'day' },
  quiz_item_stats: { keyPath: ['quiz_id', 'item_key'] }, kv: { keyPath: 'key' }, calibration: { keyPath: 'key' },
  pad_map: { keyPath: 'device' }, game_run: { keyPath: 'id', autoIncrement: true }, game_best: { keyPath: 'key' },
};
let dbp: Promise<IDBDatabase> | null = null;
let blockedHook: (() => void) | null = null;
export function onBlocked(f: () => void) { blockedHook = f; }
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NAME, VERSION);
    // Upgrades only create missing stores, so existing rows are kept.
    r.onupgradeneeded = () => { for (const [s, o] of Object.entries(STORES)) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, o); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; location.reload(); }; res(r.result); };
    r.onerror = () => { dbp = null; rej(r.error); };
    r.onblocked = () => blockedHook?.();
  });
  return dbp;
}
export const request = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export async function getAll<T>(store: string): Promise<T[]> { const d = await open(); return request(d.transaction(store).objectStore(store).getAll()) as Promise<T[]>; }
export async function get<T>(store: string, key: IDBValidKey): Promise<T | undefined> { const d = await open(); return request(d.transaction(store).objectStore(store).get(key)) as Promise<T | undefined>; }
/** One readwrite transaction: everything `run` writes is saved together or not at all. `run` may only await
 *  request() on this transaction's own requests. */
export async function transact<T>(stores: string[], run: (t: IDBTransaction) => Promise<T>): Promise<T> {
  const d = await open(), t = d.transaction(stores, 'readwrite');
  const committed = new Promise<void>((res, rej) => { t.oncomplete = () => res(); t.onabort = () => rej(t.error || new Error('Save was cancelled')); });
  committed.catch(() => { /* reported below */ });
  try { const out = await run(t); await committed; return out; }
  catch (e) { try { t.abort(); } catch { /* already finished */ } throw e; }
}
export async function put(store: string, value: unknown): Promise<void> { await transact([store], async t => { t.objectStore(store).put(value); }); }
