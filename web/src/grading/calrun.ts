// Calibration runs: a click to hit along with, saved per input and posture.
import { Store, persisted, saveFailed } from '../store';
import { audioContext, schedule, click, silence, openMic, closeMic, keepAwake, stopMetronome } from '../audio/engine';
import { connectMidi } from '../midi/midi';
import { onHit } from '../hits';
import { measureOffset, calKey, CAL_HITS, type Calibration, DEFAULT_BANDS, type Bands } from './calibrate';
import { SIM } from '../env';
import * as db from '../db';

export const bands = persisted<Bands>('dt_bands', DEFAULT_BANDS);
export const calState = new Store<{ running: boolean; message: string }>({ running: false, message: '' });
export const loadCalibration = (source: string) => db.get<Calibration>('calibration', calKey(source, innerWidth)).catch(() => undefined);
let cancel: (() => void) | null = null;
export function cancelCalibration() { cancel?.(); }
export async function calibrate(source: 'midi' | 'mic') {
  if (calState.get().running) return;
  calState.set({ running: true, message: 'Starting…' });
  stopMetronome();
  const ok = source === 'midi' ? await connectMidi() : await openMic();
  if (!ok) { calState.set({ running: false, message: 'The input isn’t available.' }); return; }
  const c = audioContext(), beat = 60 / 80, t0 = c.currentTime + 0.4;
  const all = Array.from({ length: 4 + CAL_HITS }, (_, i) => t0 + i * beat), graded = all.slice(4), hits: number[] = [];
  const off = onHit(h => { if (h.source === source) hits.push(h.t); });
  const stop = schedule(all.map((t, i) => ({ t, play: () => click(t, i % 4 === 0 ? 0 : 1) })));
  if (SIM) (window as any).__dtCal = graded;
  keepAwake('cal', true);
  calState.set({ message: `Four clicks to count in, then hit once on each of the next ${CAL_HITS}.` });
  const end = (message: string) => { clearTimeout(timer); off(); stop(); cancel = null; keepAwake('cal', false); if (source === 'mic') closeMic(); calState.set({ running: false, message }); };
  const timer = window.setTimeout(async () => {
    const r = measureOffset(graded, hits, beat);
    if (!r.ok) return end(r.why);
    try {
      await db.put('calibration', { key: calKey(source, innerWidth), offset_ms: r.offsetMs, spread_ms: r.spreadMs, hits: r.matched, measured_at: Date.now() });
      end(`Saved: offset ${r.offsetMs} ms, spread ${r.spreadMs} ms.`);
    } catch (e) { saveFailed(e); end('Measured, but it couldn’t be saved.'); }
  }, (graded[graded.length - 1] - c.currentTime + 0.6) * 1000);
  cancel = () => { silence(); end('Calibration cancelled.'); };
}
