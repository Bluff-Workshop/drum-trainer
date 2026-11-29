// Tempo math shared by the click, graders and games. A "beat" is what the BPM counts:
// a quarter note in 3/4 and 4/4, a dotted quarter in 6/8.
export type Meter = '4/4' | '3/4' | '6/8';
export const METERS: Meter[] = ['4/4', '3/4', '6/8'];
export const beatsPerBar = (m: string) => (m === '6/8' ? 2 : m === '3/4' ? 3 : 4);
/** Length of one grid slot in beats. `subdivision` is the note value of a slot (4, 8, 12 = triplets, 16). */
export function slotBeats(meter: string, subdivision: number): number {
  return meter === '6/8' ? 8 / subdivision / 3 : 4 / subdivision;
}
export const slotsPerBar = (meter: string, subdivision: number) => Math.round(beatsPerBar(meter) / slotBeats(meter, subdivision));
/** Spoken count for each slot of one bar. */
export function countNames(meter: string, subdivision: number): string[] {
  const n = slotsPerBar(meter, subdivision);
  if (meter === '6/8') return Array.from({ length: n }, (_, i) => String(i + 1));
  const per = Math.round(n / beatsPerBar(meter));
  const sub = per === 4 ? ['', 'e', '&', 'a'] : per === 3 ? ['', 'trip', 'let'] : per === 2 ? ['', '&'] : [''];
  return Array.from({ length: n }, (_, i) => sub[i % per] || String(Math.floor(i / per) + 1));
}
export interface Gap { on: number; off: number }
/** Is bar `bar` (0-based) audible under a gap click? */
export const barAudible = (bar: number, gap?: Gap | null) => !gap || bar % (gap.on + gap.off) < gap.on;
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
