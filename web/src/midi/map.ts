// Pad mapping (pure). Defaults come from voices.json; a learned note always wins and belongs to one voice.
export type Voices = Record<string, { limb: 'hand' | 'foot'; notes: number[] }>;
export type PadMap = Record<number, string>;
export function buildMap(voices: Voices, learned: PadMap = {}): PadMap {
  const out: PadMap = {};
  for (const [v, d] of Object.entries(voices)) for (const n of d.notes) out[n] = v;
  return { ...out, ...learned };
}
export const DOUBLE_TRIGGER_S = 0.03;
/** Drop a repeat of the same voice within 30 ms. Never across voices, so flams between pads survive. */
export function debouncer() {
  const last: Record<string, number> = {};
  return (voice: string, t: number) => { const dup = voice in last && t >= last[voice] && t - last[voice] < DOUBLE_TRIGGER_S; if (!dup) last[voice] = t; return !dup; };
}
/** Performance-clock milliseconds to AudioContext seconds, using one output timestamp pair. */
export function perfToContext(perfMs: number, ts: { contextTime?: number; performanceTime?: number }, nowCtx: number, nowPerf: number): number {
  const usable = ts.performanceTime && ts.contextTime !== undefined;
  const c = usable ? ts.contextTime! : nowCtx, p = usable ? ts.performanceTime! : nowPerf;
  return c + (perfMs - p) / 1000;
}
