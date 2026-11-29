// Today's queue, the song of the week and practice statistics (pure).
import type { Catalog, Lesson, Song } from './catalog';
import { isReviewDue, addDays, type LessonProgress, type State } from './progress';

export type Routine = '10' | '20' | 'pad';
export interface Item { kind: 'warmup' | 'review' | 'lesson' | 'song'; lessonId?: string; songId?: string; title: string; why: string; minutes: number }
const PLAN = { '10': { total: 10, warmup: 2, reviews: 1, lessons: 1, song: 0 }, '20': { total: 20, warmup: 3, reviews: 2, lessons: 2, song: 5 }, pad: { total: 15, warmup: 3, reviews: 2, lessons: 2, song: 0 } } as const;
const REVIEW_MIN = 2;
export const padGradable = (l: Lesson) => l.pass_criteria.type === 'timing' || l.pass_criteria.type === 'gap_click';

/** Warm-up, then due reviews (oldest first), then current lessons, then the song. */
export function buildQueue(cat: Pick<Catalog, 'lessons' | 'tracks'>, lp: Record<string, LessonProgress>, states: Record<string, State>, day: string, routine: Routine, song: Song | null): Item[] {
  const P = PLAN[routine], pool = routine === 'pad' ? cat.lessons.filter(padGradable) : cat.lessons;
  const items: Item[] = [{ kind: 'warmup', title: 'Pad warm-up', why: 'Single and double strokes with the click, relaxed', minutes: P.warmup }];
  const due = pool.filter(l => isReviewDue(lp[l.id], day)).sort((a, b) => (lp[a.id].next_review_day! < lp[b.id].next_review_day! ? -1 : 1)).slice(0, P.reviews);
  for (const l of due) items.push({ kind: 'review', lessonId: l.id, title: l.title, why: 'Review due', minutes: REVIEW_MIN });
  const order = Object.fromEntries(cat.tracks.map(t => [t.id, t.order]));
  const rank = (l: Lesson) => (lp[l.id]?.first_pass_day ? 0 : states[l.id] === 'in_progress' ? 1 : 2);
  const open = pool.filter(l => (states[l.id] === 'available' || states[l.id] === 'in_progress') && lp[l.id]?.first_pass_day !== day)
    .sort((a, b) => rank(a) - rank(b) || order[a.track] - order[b.track] || a.id.localeCompare(b.id));
  // Spread across tracks before taking a second lesson from the same one.
  const first = open.filter((l, i) => open.findIndex(x => x.track === l.track) === i);
  const cands = [...first, ...open.filter(l => !first.includes(l))].slice(0, P.lessons);
  const songMin = P.song && song ? P.song : 0;
  const left = Math.max(cands.length * 3, P.total - P.warmup - due.length * REVIEW_MIN - songMin);
  cands.forEach((l, i) => items.push({ kind: 'lesson', lessonId: l.id, title: l.title, why: lp[l.id]?.first_pass_day ? 'Passed once: pass it today to complete it' : states[l.id] === 'in_progress' ? 'Keep going' : 'Next up', minutes: Math.floor(left / cands.length) + (i < left % cands.length ? 1 : 0) }));
  if (songMin) items.push({ kind: 'song', songId: song!.id, title: song!.title, why: 'Song of the week', minutes: songMin });
  return items;
}

// ---------- song of the week ----------
export function hash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Date of the Monday that starts the song week containing `now`, in Central time (rolls at 12:01 am). */
export function songWeekStart(now: Date): string {
  const t = new Date(now.getTime() - 60_000);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(t).map(x => [x.type, x.value]));
  const back = ({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 } as Record<string, number>)[p.weekday];
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day - back)).toISOString().slice(0, 10);
}
/** Fixed for the week. The pool is walked in a shuffled order, one song per week; each pass reshuffles and
 *  never starts with the song that ended the previous one. */
export function songOfWeek(pool: string[], now: Date): string | null {
  const ids = [...new Set(pool)].sort(), n = ids.length;
  if (!n) return null;
  const w = Math.round((Date.parse(songWeekStart(now) + 'T12:00:00Z') - Date.parse('2024-01-01T12:00:00Z')) / (7 * 86400000));
  const order = (cycle: number) => {
    const a = [...ids]; let h = hash(`song-cycle|${cycle}|${ids.join(',')}`);
    for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1597334677) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const cycle = Math.floor(w / n), o = order(cycle);
  if (n > 2 && cycle > 0 && o[0] === order(cycle - 1)[n - 1]) [o[0], o[1]] = [o[1], o[0]];
  return o[((w % n) + n) % n];
}
/** Weekly pool, preferring songs whose tempo is known. */
export function songPool(songs: Song[]): string[] {
  const weekly = songs.filter(s => s.weekly_pool), timed = weekly.filter(s => s.bpm);
  return (timed.length ? timed : weekly).map(s => s.id);
}

// ---------- statistics ----------
/** Consecutive practiced days ending today, or yesterday if today isn't practiced yet. */
export function streak(days: Record<string, number>, today: string): number {
  let d = today in days ? today : addDays(today, -1), n = 0;
  while (d in days) { n++; d = addDays(d, -1); }
  return n;
}
/** Minutes in each of the last `n` seven-day blocks, oldest first, the last ending today. */
export function weeklyMinutes(days: Record<string, number>, today: string, n = 8): { from: string; minutes: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(today, -7 * (n - i) + 1);
    let s = 0; for (let k = 0; k < 7; k++) s += days[addDays(from, k)] ?? 0;
    return { from, minutes: Math.round(s / 60) };
  });
}
