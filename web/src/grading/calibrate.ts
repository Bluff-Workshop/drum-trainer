// Latency and velocity calibration math (pure).
import { median } from '../audio/beats';
export interface Calibration { key: string; offset_ms: number; spread_ms: number; hits: number; measured_at: number }
export const CAL_HITS = 16;
/** Match each click to the nearest hit within half a beat. Offset = median (hit - click). */
export function measureOffset(clicks: number[], hits: number[], beat: number): { ok: boolean; offsetMs: number; spreadMs: number; matched: number; why: string } {
  const offs: number[] = [];
  for (const c of clicks) {
    const near = hits.map(h => h - c).filter(d => Math.abs(d) < beat / 2).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (near !== undefined) offs.push(near * 1000);
  }
  const offsetMs = median(offs), spreadMs = offs.length ? offs.reduce((s, o) => s + Math.abs(o - offsetMs), 0) / offs.length : 0;
  const why = offs.length < clicks.length * 0.75 ? `Only ${offs.length} of ${clicks.length} clicks had a hit.` : spreadMs > 35 ? 'The hits were too uneven to trust. Try again, one hit per click.' : '';
  return { ok: !why, offsetMs: Math.round(offsetMs), spreadMs: Math.round(spreadMs), matched: offs.length, why };
}
export interface Bands { ghostMax: number; accentMin: number }
export const DEFAULT_BANDS: Bands = { ghostMax: 45, accentMin: 101 };
/** Bands from the player's own soft, medium and hard hits: the midpoints between the medians. */
export function bandsFrom(soft: number[], mid: number[], hard: number[]): Bands | null {
  const s = median(soft), m = median(mid), h = median(hard);
  if (!soft.length || !mid.length || !hard.length || !(m - s >= 10 && h - m >= 10)) return null;
  return { ghostMax: Math.floor((s + m) / 2), accentMin: Math.ceil((m + h) / 2) };
}
export const posture = (width: number) => (width < 600 ? 'folded' : 'unfolded');
export const calKey = (source: string, width: number) => `${source}|${posture(width)}`;
