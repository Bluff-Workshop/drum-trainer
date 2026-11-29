// One timed run (lesson attempt, game or song): count-in, click, collected hits. A module singleton so a
// fold or a redraw never restarts it. Everything is on the AudioContext clock.
import { Store } from '../store';
import { audioContext, schedule, click, silence, openMic, closeMic, keepAwake, stopMetronome, bluetoothOutput, type Ev } from '../audio/engine';
import { beatsPerBar, barAudible, type Gap } from '../audio/beats';
import { connectMidi, midi } from '../midi/midi';
import { onHit, type Hit } from '../hits';
import { loadCalibration, cancelCalibration } from './calrun';
import { stopPlayback } from '../playback';
import { SIM } from '../env';
import { addActive } from '../progressStore';

export type Source = 'midi' | 'mic' | 'tap';
export interface RunSpec {
  /** What is running, e.g. a lesson id; the screen showing it owns it. */
  owner: string; source: Source; bpm: number; meter: string; bars: number;
  gap?: Gap | null; /** Which bars click, when a gap pattern isn't enough. */ audible?: (bar: number) => boolean;
  /** Grid slot in beats, for the playhead. */ slot: number;
  countInBars?: number; extra?: (t0: number, beat: number) => Ev[];
  /** Called on every hit with the hits so far (times already corrected for latency). */
  live?: (hits: Hit[], now: number, t0: number, beat: number) => string;
  done: (hits: Hit[], t0: number, beat: number) => void;
}
export interface RunState { owner: string; phase: 'idle' | 'starting' | 'countin' | 'playing' | 'done'; bar: number; slot: number; count: number; live: string; error: string; hits: number }
const idle: RunState = { owner: '', phase: 'idle', bar: 0, slot: 0, count: 0, live: '', error: '', hits: 0 };
export const run = new Store<RunState>(idle);
let stopAll: (() => void) | null = null, generation = 0;
export const busy = () => ['starting', 'countin', 'playing'].includes(run.get().phase);

/** Stop without a result. */
export function cancelRun(why = '') {
  generation++; const owner = run.get().owner; const was = busy();
  stopAll?.(); stopAll = null; if (was) silence();
  run.set({ ...idle, owner: why ? owner : '', error: why });
}
export async function startRun(spec: RunSpec): Promise<void> {
  cancelRun(); cancelCalibration(); stopMetronome(); stopPlayback();
  const mine = ++generation, fail = (error: string) => { if (mine === generation) run.set({ ...idle, owner: spec.owner, error }); };
  run.set({ ...idle, owner: spec.owner, phase: 'starting' });
  const c = audioContext();
  let offset = 0;
  if (spec.source !== 'tap') {
    if (await bluetoothOutput()) return fail('Bluetooth audio adds too much delay to grade. Use wired headphones.');
    const ok = spec.source === 'midi' ? await connectMidi() : await openMic();
    if (mine !== generation) return;
    if (!ok) return fail(spec.source === 'midi' ? midi.get().error || 'The kit isn’t connected.' : 'The microphone isn’t available.');
    const cal = await loadCalibration(spec.source);
    if (mine !== generation) return;
    if (!cal) { if (spec.source === 'mic') closeMic(); return fail('Calibrate this input first (Tools). Folded and unfolded are calibrated separately.'); }
    offset = cal.offset_ms / 1000;
  }
  const bpb = beatsPerBar(spec.meter), beat = 60 / spec.bpm, lead = (spec.countInBars ?? 1) * bpb;
  const start = c.currentTime + 0.25, t0 = start + lead * beat, end = t0 + spec.bars * bpb * beat;
  const events: Ev[] = [];
  for (let i = -lead; i < spec.bars * bpb; i++) {
    const t = t0 + i * beat, bar = Math.floor(i / bpb), inBar = i - bar * bpb;
    if (i >= 0 && !(spec.audible ? spec.audible(bar) : barAudible(bar, spec.gap))) continue;
    events.push({ t, play: () => click(t, inBar === 0 ? 0 : 1) });
    if (spec.meter === '6/8') for (const k of [1, 2]) events.push({ t: t + (beat * k) / 3, play: () => click(t + (beat * k) / 3, 2) });
  }
  events.push(...(spec.extra?.(t0, beat) ?? []));
  const stop = schedule(events.sort((a, b) => a.t - b.t));
  const hits: Hit[] = [];
  const off = onHit(h => {
    if (h.source !== spec.source) return;
    hits.push({ ...h, t: h.t - offset });
    const now = c.currentTime - offset;
    run.set({ hits: hits.length, live: spec.live?.(hits, now, t0, beat) ?? '' });
  });
  const tail = Math.max(0.35, beat / 2) + Math.max(0, offset);
  const poll = setInterval(() => {
    if (spec.source === 'midi' && midi.get().status !== 'on') return cancelRun('The kit disconnected. Nothing was saved.');
    const now = c.currentTime - (c.outputLatency || c.baseLatency || 0);
    if (now >= end + tail) { stopAll?.(); stopAll = null; run.set({ phase: 'done' }); if (spec.source !== 'tap' ? hits.length : true) void addActive(end - start); spec.done(hits, t0, beat); return; }
    if (now < t0) run.set({ phase: 'countin', count: Math.max(1, Math.floor((now - start) / beat) + 1) });
    else { const at = Math.min(spec.bars * bpb - 0.001, (now - t0) / beat); run.set({ phase: 'playing', bar: Math.floor(at / bpb), slot: Math.floor((at % bpb) / spec.slot + 1e-6) }); }
  }, 30);
  const hidden = () => { if (document.visibilityState === 'hidden') cancelRun('Stopped because the app left the screen. Nothing was saved.'); };
  document.addEventListener('visibilitychange', hidden);
  keepAwake('run', true);
  stopAll = () => { clearInterval(poll); stop(); off(); document.removeEventListener('visibilitychange', hidden); keepAwake('run', false); if (spec.source === 'mic') closeMic(); };
  run.set({ phase: 'countin', count: 1 });
  if (SIM) (window as any).__dtRun = { t0, beat, offset, source: spec.source, owner: spec.owner };
}
