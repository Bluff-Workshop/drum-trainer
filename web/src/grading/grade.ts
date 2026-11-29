// Graders (06-app-spec.md §6). Pure: expected notes and hits in the same clock, in seconds.
import type { Level } from './pattern';
import type { Bands } from './calibrate';
import type { Criteria } from '../catalog';

export type GradeKind = 'timing' | 'gap_click' | 'groove' | 'dynamics';
export interface Expected { t: number; voice: string; level: Level; alt?: string[] }
export interface Played { t: number; voice: string; velocity: number }
export interface Match { note: number; hit: number; ms: number; levelOk: boolean }
export interface VoiceStats { expected: number; matched: number; extras: number; meanMs: number; meanAbsMs: number }
export interface Grade {
  expected: number; matched: number; extras: number; meanMs: number; meanAbsMs: number;
  /** matched / (expected + extras) */
  ratio: number; levelRatio: number; voices: Record<string, VoiceStats>; matches: Match[]; extraHits: number[];
}
export const levelOf = (velocity: number, b: Bands): Level => (velocity <= b.ghostMax ? 'ghost' : velocity >= b.accentMin ? 'accent' : 'normal');
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Voices whose dynamics are graded: those the pattern asks to vary, or to accent or ghost. */
export function dynamicVoices(expected: Expected[]): Set<string> {
  return new Set(expected.filter(n => n.level !== 'normal').map(n => n.voice));
}

export interface GradeOptions { window: number; bands: Bands; /** Voices that count in a timing grade (ignored otherwise). */ handVoices: Set<string> }
/** Match each hit to at most one note, closest pairs first, within `window` seconds (half a slot).
 *  `until` limits notes and extras to what should have happened by then (live feedback). */
export function grade(kind: GradeKind, expected: Expected[], hits: Played[], o: GradeOptions, until = Infinity): Grade {
  const timing = kind === 'timing' || kind === 'gap_click';
  const levelled = kind === 'dynamics' ? dynamicVoices(expected) : null;
  const notes = expected.map((n, i) => ({ n, i })).filter(x => x.n.t <= until && (!levelled || levelled.has(x.n.voice)));
  const lanes = new Set(expected.flatMap(n => [n.voice, ...(n.alt ?? [])]));
  const first = Math.min(...expected.map(n => n.t)) - o.window, last = Math.max(...expected.map(n => n.t)) + o.window;
  const used = hits.map((h, i) => ({ h, i })).filter(({ h }) => {
    if (h.t < first || h.t > Math.min(last, until + o.window)) return false;
    if (timing) return o.handVoices.has(h.voice);
    if (levelled) return levelled.has(h.voice);
    // A foot keeping time on the hat is welcome when the pattern has no hat-pedal part.
    return h.voice !== 'hh_pedal' || lanes.has('hh_pedal');
  });
  const pairs: { note: number; hit: number; d: number }[] = [];
  for (const { n, i } of notes) for (const { h, i: j } of used) {
    const d = h.t - n.t;
    if (Math.abs(d) <= o.window && (timing || h.voice === n.voice || n.alt?.includes(h.voice))) pairs.push({ note: i, hit: j, d });
  }
  pairs.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  const doneN = new Set<number>(), doneH = new Set<number>(), matches: Match[] = [];
  for (const p of pairs) {
    if (doneN.has(p.note) || doneH.has(p.hit)) continue;
    doneN.add(p.note); doneH.add(p.hit);
    matches.push({ note: p.note, hit: p.hit, ms: p.d * 1000, levelOk: levelOf(hits[p.hit].velocity, o.bands) === expected[p.note].level });
  }
  const extraHits = used.map(u => u.i).filter(i => !doneH.has(i));
  const stats = (ms: Match[], n: number, extras: number): VoiceStats => ({ expected: n, matched: ms.length, extras, meanMs: mean(ms.map(m => m.ms)), meanAbsMs: mean(ms.map(m => Math.abs(m.ms))) });
  const voices: Record<string, VoiceStats> = {};
  const names = timing ? [] : [...new Set([...notes.map(x => x.n.voice), ...extraHits.map(i => hits[i].voice)])];
  for (const v of names) voices[v] = stats(matches.filter(m => expected[m.note].voice === v), notes.filter(x => x.n.voice === v).length, extraHits.filter(i => hits[i].voice === v).length);
  const total = stats(matches, notes.length, extraHits.length), denom = notes.length + extraHits.length;
  return { ...total, ratio: denom ? matches.length / denom : 0, levelRatio: denom ? matches.filter(m => m.levelOk).length / denom : 0, voices, matches, extraHits };
}

/** Share of expected notes that timing-only lessons need (the spec sets no figure; provisional). */
export const TIMING_NOTE_RATIO = 0.9;
export interface Verdict { met: boolean; great: boolean; sloppy: boolean; score: number; reasons: string[] }
const pct = (x: number) => `${Math.floor(x * 100)}%`;
export function judge(c: Extract<Criteria, { bpm: number }>, g: Grade): Verdict {
  const reasons: string[] = [];
  const played = g.expected ? g.matched / g.expected : 0;
  if (c.type === 'dynamics') {
    if (g.levelRatio < c.level_accuracy) reasons.push(`${pct(g.levelRatio)} of hits at the right level (need ${pct(c.level_accuracy)}).`);
    const met = !reasons.length;
    return { met, great: met && g.levelRatio >= 0.97, sloppy: played < 0.8, score: g.levelRatio, reasons };
  }
  const need = c.type === 'groove' ? c.note_accuracy : TIMING_NOTE_RATIO;
  if (g.ratio < need) reasons.push(`${pct(g.ratio)} of notes, counting extra hits (need ${pct(need)}).`);
  if (c.type === 'groove') for (const [v, s] of Object.entries(g.voices)) {
    const r = s.matched / (s.expected + s.extras || 1);
    if (r < need) reasons.push(`${v}: ${s.matched} of ${s.expected}${s.extras ? `, ${s.extras} extra` : ''}.`);
  }
  if (!g.matched || g.meanAbsMs > c.max_err_ms) reasons.push(g.matched ? `Average ${Math.round(g.meanAbsMs)} ms from the click (limit ${c.max_err_ms}).` : 'No hits matched.');
  const met = !reasons.length;
  return { met, great: met && g.meanAbsMs <= c.max_err_ms / 2 && g.ratio >= 0.97, sloppy: g.meanAbsMs > c.max_err_ms * 1.5 || played < 0.8, score: g.ratio, reasons };
}
