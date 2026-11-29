// App-level progress: loaded from IndexedDB, kept in memory for the UI.
import { Store, saveFailed, saveStatus, persisted } from './store';
import * as db from './db';
import { applyAttempt, dayOf, ladderStep, startLadder, type AttemptResult, type LessonProgress, type Event, type Ladder } from './progress';
import type { Lesson } from './catalog';

export interface AttemptRow { id?: number; lesson_id: string; criterion_type: string; grader_mode: string; score: number; met_target: boolean; at_target_tempo: boolean; metrics_json: string; event: Event; day: string; at: number }
export const progress = new Store<{ ready: boolean; lp: Record<string, LessonProgress>; ladders: Record<string, Ladder>; attempted: Record<string, true>; days: Record<string, number> }>({ ready: false, lp: {}, ladders: {}, attempted: {}, days: {} });
db.onBlocked(() => saveStatus.set({ error: 'Another copy of Drum Trainer is open. Close it so progress can be saved.' }));

export async function loadProgress() {
  try {
    const [rows, kv, attempts, days] = await Promise.all([db.getAll<LessonProgress>('lesson_progress'), db.getAll<{ key: string; v: Ladder }>('kv'), db.getAll<AttemptRow>('attempt'), db.getAll<{ day: string; active_s: number }>('practice_day')]);
    progress.set({
      ready: true, lp: Object.fromEntries(rows.map(r => [r.lesson_id, r])),
      ladders: Object.fromEntries(kv.filter(r => r.key.startsWith('ladder:')).map(r => [r.key.slice(7), r.v])),
      attempted: Object.fromEntries(attempts.map(a => [a.lesson_id, true as const])),
      days: Object.fromEntries(days.map(d => [d.day, d.active_s])),
    });
  } catch (e) { progress.set({ ready: true }); saveFailed(e); }
}
export function ladderFor(lesson: Lesson): Ladder | null {
  const c = lesson.pass_criteria;
  return 'bpm' in c ? progress.get().ladders[lesson.id] ?? startLadder(c.bpm) : null;
}
const noted = persisted<{ day: string; ids: string[] }>('dt_done_today', { day: '', ids: [] });
export const doneToday = () => (noted.get().day === dayOf() ? noted.get().ids : []);

/** Save one attempt: the lesson row is read and written in the same transaction as the attempt, so a slow load
 *  can't overwrite saved progress. */
export async function recordAttempt(lesson: Lesson, r: AttemptResult, metrics: Record<string, unknown> = {}, ladder?: { great: boolean; sloppy: boolean }): Promise<Event> {
  const day = dayOf();
  let out: { lp: LessonProgress; event: Event };
  let next: Ladder | undefined;
  try {
    out = await db.transact(['lesson_progress', 'attempt', 'kv'], async t => {
      const rows = t.objectStore('lesson_progress'), attempts = t.objectStore('attempt');
      const prev = await db.request<LessonProgress | undefined>(rows.get(lesson.id));
      const seen = await db.request<AttemptRow[]>(attempts.getAll());
      const o = applyAttempt(prev, lesson, r, day, !prev && !seen.some(a => a.lesson_id === lesson.id));
      rows.put(o.lp);
      attempts.add({ lesson_id: lesson.id, criterion_type: lesson.pass_criteria.type, grader_mode: r.mode, score: r.score, met_target: r.met, at_target_tempo: r.atTarget, metrics_json: JSON.stringify(metrics), event: o.event, day, at: Date.now() });
      const current = ladderFor(lesson);
      // The ladder moves only on graded attempts made at the ladder tempo, before the lesson is passed.
      if (ladder && current && prev?.state !== 'passed') {
        next = ladderStep(current, (lesson.pass_criteria as { bpm: number }).bpm, { met: r.met, ...ladder });
        t.objectStore('kv').put({ key: `ladder:${lesson.id}`, v: next });
      }
      return o;
    });
    saveStatus.set({ error: '' });
  } catch (e) {
    saveFailed(e);
    out = applyAttempt(progress.get().lp[lesson.id], lesson, r, day, !progress.get().attempted[lesson.id]);
  }
  const p = progress.get();
  progress.set({ lp: { ...p.lp, [lesson.id]: out.lp }, attempted: { ...p.attempted, [lesson.id]: true }, ...(next ? { ladders: { ...p.ladders, [lesson.id]: next } } : {}) });
  if (r.met && r.atTarget) noted.set({ day, ids: [...new Set([...doneToday(), lesson.id])] });
  void addActive(0);
  return out.event;
}

/** Count practice time for today (zero still marks the day as practiced). */
export async function addActive(seconds: number): Promise<void> {
  const day = dayOf();
  try {
    const total = await db.transact(['practice_day'], async t => {
      const s = t.objectStore('practice_day'), prev = await db.request<{ active_s: number } | undefined>(s.get(day));
      const active_s = (prev?.active_s ?? 0) + Math.round(seconds);
      s.put({ day, active_s }); return active_s;
    });
    progress.set({ days: { ...progress.get().days, [day]: total } });
  } catch (e) { saveFailed(e); }
}
