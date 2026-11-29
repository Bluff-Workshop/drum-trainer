// A song's play-along form: which sections, in what order, for how many bars.
import type { Song } from './catalog';
export interface Part { name: string; bars: number; energy?: number; groove?: string }
export interface Form { bpm: number; meter: string; parts: Part[] }
export const DEFAULT_BARS = 8;
export function defaultForm(song: Song): Form {
  return { bpm: song.bpm ?? 72, meter: song.meter ?? '4/4', parts: song.sections.map(s => ({ ...s, bars: DEFAULT_BARS })) };
}
export const totalBars = (f: Form) => f.parts.reduce((n, p) => n + p.bars, 0);
/** Which part bar `bar` falls in, how many bars of it remain (including this one), and what follows. */
export function cueAt(f: Form, bar: number): { index: number; part: Part; left: number; next: Part | null } | null {
  let start = 0;
  for (let i = 0; i < f.parts.length; i++) {
    const p = f.parts[i];
    if (bar < start + p.bars) return { index: i, part: p, left: start + p.bars - bar, next: f.parts[i + 1] ?? null };
    start += p.bars;
  }
  return null;
}
