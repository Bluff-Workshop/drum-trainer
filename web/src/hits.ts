// One stream of hits from every input. `t` is always AudioContext seconds.
export interface Hit { source: 'midi' | 'mic' | 'tap'; voice: string; velocity: number; t: number; note?: number }
const subs = new Set<(h: Hit) => void>();
export function onHit(f: (h: Hit) => void) { subs.add(f); return () => { subs.delete(f); }; }
export function emitHit(h: Hit) { subs.forEach(f => f(h)); }
