// Export and restore this app's data (only the drum-trainer database).
import * as db from './db';
export const BACKUP_STORES = ['lesson_progress', 'attempt', 'practice_day', 'quiz_item_stats', 'kv', 'calibration', 'pad_map', 'game_run', 'game_best'];
const KEYS: Record<string, string[]> = { lesson_progress: ['lesson_id'], attempt: [], practice_day: ['day'], quiz_item_stats: ['quiz_id', 'item_key'], kv: ['key'], calibration: ['key'], pad_map: ['device'], game_run: [], game_best: ['key'] };
export interface Backup { app: 'drum-trainer'; version: 1; made: string; stores: Record<string, Record<string, unknown>[]> }
export function parseBackup(text: string): Backup {
  let b: any;
  try { b = JSON.parse(text); } catch { throw new Error('That file isn’t a backup.'); }
  if (b?.app !== 'drum-trainer' || b.version !== 1 || typeof b.stores !== 'object') throw new Error('That file isn’t a Drum Trainer backup.');
  for (const [s, rows] of Object.entries(b.stores)) {
    if (!BACKUP_STORES.includes(s) || !Array.isArray(rows) || rows.some(r => !r || typeof r !== 'object' || KEYS[s].some(k => !(k in (r as object))))) throw new Error(`The backup is damaged (${s}).`);
  }
  return b;
}
export async function makeBackup(): Promise<Backup> {
  const stores: Backup['stores'] = {};
  for (const s of BACKUP_STORES) stores[s] = await db.getAll(s);
  return { app: 'drum-trainer', version: 1, made: new Date().toISOString(), stores };
}
/** Replace everything with the backup, all or nothing. */
export async function restore(b: Backup): Promise<void> {
  await db.transact(BACKUP_STORES, async t => {
    for (const s of BACKUP_STORES) { const o = t.objectStore(s); o.clear(); for (const r of b.stores[s] ?? []) o.put(r); }
  });
}
