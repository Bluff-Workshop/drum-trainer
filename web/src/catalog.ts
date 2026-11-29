// Read-only content catalog (format: drum-kb/catalog/SCHEMA.md).
export type Criteria =
  | { type: 'timing'; bpm: number; subdivision: number; max_err_ms: number; bars: number }
  | { type: 'groove'; bpm: number; max_err_ms: number; note_accuracy: number; bars: number }
  | { type: 'dynamics'; bpm: number; level_accuracy: number; bars: number }
  | { type: 'gap_click'; bpm: number; max_err_ms: number; bars_on: number; bars_off: number; bars: number }
  | { type: 'quiz'; score: number }
  | { type: 'self_check' };
export interface Track { id: string; name: string; order: number }
export interface Lesson {
  id: string; track: string; title: string; prereqs: string[]; pass_criteria: Criteria;
  assets: { rudiments?: string[]; grooves?: string[]; fills?: string[]; quizzes?: string[] };
  content: string; review_days: number[];
}
export interface Pattern { id: string; name: string; meter: string; subdivision: number; bars: number; bpm: number; lanes: Record<string, string>; notes?: string }
export interface Rudiment { id: string; name: string; sticking: string; subdivision: number; notes?: string }
export interface Song {
  id: string; title: string; artist: string; ccli: number | null; bpm: number | null; meter: string | null;
  sections: { name: string; groove?: string; energy?: number }[]; songselect: string | null; meta_source: string | null;
  weekly_pool: boolean; practice_for: string[]; reviewed: boolean;
}
export interface Level {
  n: number; name: string; bpm: number | null; window_ms: number; target_bonus: number; bars?: number; window_end_ms?: number;
  pattern?: { meter: string; subdivision: number; bars: number; lanes: Record<string, string> };
  pattern_id?: string; fill_id?: string; rhythms?: string[]; subdivision?: number; audible?: string; voices?: string[] | null;
}
export interface Game { id: string; name: string; blurb: string; unlock_lesson: string; input: string[]; levels: Level[] }
export interface Catalog {
  tracks: Track[]; lessons: Lesson[]; rudiments: Rudiment[]; grooves: Pattern[]; fills: Pattern[];
  songs: Song[]; voices: Record<string, { limb: 'hand' | 'foot'; notes: number[] }>;
  quizzes: { id: string; lesson: string }[]; games: Game[];
}
export const FILES: Record<keyof Catalog, string> = {
  tracks: 'tracks', lessons: 'lessons', rudiments: 'rudiments', grooves: 'grooves', fills: 'fills',
  songs: 'song_outlines', voices: 'voices', quizzes: 'quizzes', games: 'games',
};

async function fetchJson(name: string): Promise<unknown> {
  const r = await fetch(`./catalog/${name}.json`);
  if (!r.ok) throw new Error(`${name}.json: HTTP ${r.status}`);
  return r.json();
}

export async function loadCatalog(get: (name: string) => Promise<unknown> = fetchJson): Promise<Catalog> {
  const entries = await Promise.all(Object.entries(FILES).map(async ([key, name]) => [key, await get(name)]));
  return Object.fromEntries(entries) as Catalog;
}

/** Names of the practice material a lesson uses, in catalog order of its asset groups. */
export function lessonMaterial(cat: Catalog, l: Lesson): string[] {
  const name = (list: { id: string; name: string }[], ids: string[] = []) =>
    ids.map(id => list.find(x => x.id === id)?.name ?? id);
  return [...name(cat.rudiments, l.assets.rudiments), ...name(cat.grooves, l.assets.grooves), ...name(cat.fills, l.assets.fills)];
}

/** The pass target in words. */
export function passText(c: Criteria): string {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  switch (c.type) {
    case 'timing': return `${c.bars} bars of ${c.subdivision === 12 ? 'triplets' : `1/${c.subdivision} notes`} at ${c.bpm} BPM, average within ${c.max_err_ms} ms`;
    case 'groove': return `${c.bars} bars at ${c.bpm} BPM, ${pct(c.note_accuracy)} of notes, average within ${c.max_err_ms} ms`;
    case 'dynamics': return `${c.bars} bars at ${c.bpm} BPM, ${pct(c.level_accuracy)} of hits at the right level`;
    case 'gap_click': return `${c.bars} bars at ${c.bpm} BPM, click ${c.bars_on} on / ${c.bars_off} off, average within ${c.max_err_ms} ms`;
    case 'quiz': return `Quiz score of ${pct(c.score)}`;
    case 'self_check': return 'Self-check';
  }
}
