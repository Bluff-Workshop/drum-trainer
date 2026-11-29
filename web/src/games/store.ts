import { Store, saveFailed } from '../store';
import * as db from '../db';
import { betterBest, type Best } from './core';

export const bests = new Store<{ list: Best[] }>({ list: [] });
export async function loadBests() { try { bests.set({ list: await db.getAll<Best>('game_best') }); } catch (e) { saveFailed(e); } }
/** Save one run and update the personal best in the same transaction. Returns whether it beat the old score. */
export async function saveRun(run: Best): Promise<boolean> {
  try {
    const record = await db.transact(['game_run', 'game_best'], async t => {
      const b = t.objectStore('game_best'), prev = await db.request<Best | undefined>(b.get(run.key));
      t.objectStore('game_run').add({ ...run, at: Date.now() });
      b.put(betterBest(prev, run));
      return !prev || run.score > prev.score;
    });
    await loadBests(); return record;
  } catch (e) { saveFailed(e); return false; }
}
