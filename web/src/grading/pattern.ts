// Turn catalog patterns and rudiments into expected notes, timed in beats (pure).
import type { Pattern, Rudiment } from '../catalog';
import { slotBeats, beatsPerBar } from '../audio/beats';

export type Level = 'ghost' | 'normal' | 'accent';
export interface Note { beat: number; voice: string; level: Level; bar: number; hand?: 'R' | 'L' }
const LEVEL: Record<string, Level> = { g: 'ghost', x: 'normal', X: 'accent' };

/** `bars` bars of a pattern, looping it. */
export function patternNotes(p: Pattern, bars = p.bars): Note[] {
  const step = slotBeats(p.meter, p.subdivision), bpb = beatsPerBar(p.meter), perBar = Math.round(bpb / step), out: Note[] = [];
  for (let bar = 0; bar < bars; bar++) for (let i = 0; i < perBar; i++) for (const [voice, lane] of Object.entries(p.lanes)) {
    const c = lane[(bar % p.bars) * perBar + i];
    if (c && c !== '.') out.push({ beat: bar * bpb + i * step, voice, level: LEVEL[c], bar });
  }
  return out;
}
/** Main strokes of a sticking in order; grace notes (lowercase) are dropped. */
export function strokes(sticking: string): { hand: 'R' | 'L'; accent: boolean }[] {
  const out: { hand: 'R' | 'L'; accent: boolean }[] = []; let accent = false;
  for (const c of sticking) { if (c === '>') accent = true; else if (c === 'R' || c === 'L') { out.push({ hand: c, accent }); accent = false; } }
  return out;
}
/** A rudiment looped over `bars` bars of 4/4 on one voice. */
export function rudimentNotes(r: Rudiment, bars: number, voice = 'snare'): Note[] {
  const s = strokes(r.sticking), step = slotBeats('4/4', r.subdivision), n = Math.round(bars * 4 / step);
  return Array.from({ length: n }, (_, i) => ({ beat: i * step, voice, level: s[i % s.length].accent ? 'accent' as const : 'normal' as const, bar: Math.floor(i * step / 4), hand: s[i % s.length].hand }));
}
/** Every slot of a subdivision: the target of a plain timing lesson. */
export function gridNotes(subdivision: number, bars: number): Note[] {
  const step = slotBeats('4/4', subdivision), n = Math.round(bars * 4 / step);
  return Array.from({ length: n }, (_, i) => ({ beat: i * step, voice: 'snare', level: 'normal' as const, bar: Math.floor(i * step / 4) }));
}
