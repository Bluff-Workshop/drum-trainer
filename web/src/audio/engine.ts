// App-wide audio engine. Lives outside UI components so folding the phone or changing screens never stops
// the click or an attempt. Everything is scheduled on the AudioContext clock; timers only top up the queue.
import { Store, persisted } from '../store';
import { beatsPerBar, barAudible, type Gap, type Meter } from './beats';
import { SIM } from '../env';
import { emitHit } from '../hits';

let ctx: AudioContext | null = null;
/** Create or resume the one AudioContext. Call from a tap. */
export function audioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export const volume = persisted<number>('dt_volume', 0.8);

// ---------- wake lock ----------
let wake: { release(): Promise<void> } | null = null, wakeQueue: Promise<void> = Promise.resolve();
const holders = new Set<string>();
/** Keep the screen on while any holder wants it. Requests run one at a time. */
export function keepAwake(who: string, on: boolean) {
  if (on) holders.add(who); else holders.delete(who);
  wakeQueue = wakeQueue.then(async () => {
    try {
      if (holders.size && !wake && 'wakeLock' in navigator) wake = await (navigator as any).wakeLock.request('screen');
      if (!holders.size && wake) { const w = wake; wake = null; await w.release(); }
    } catch { /* not fatal */ }
  });
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake = null; for (const h of holders) keepAwake(h, true); } });

// ---------- sounds (all synthesized) ----------
const live = new Set<AudioScheduledSourceNode>();
function track(n: AudioScheduledSourceNode) { live.add(n); n.onended = () => live.delete(n); }
/** Stop everything scheduled but not yet finished. */
export function silence() { for (const n of live) try { n.stop(); } catch { /* already stopped */ } live.clear(); }
function tone(t: number, f0: number, f1: number, dur: number, gain: number) {
  const c = audioContext(), o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02); track(o);
}
let noiseBuf: AudioBuffer | null = null;
function noise(t: number, type: BiquadFilterType, freq: number, dur: number, gain: number) {
  const c = audioContext();
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * 0.2, dur + 0.02); track(s);
}
/** kind 0 = bar accent, 1 = beat, 2 = subdivision. */
export function click(t: number, kind: 0 | 1 | 2) {
  const v = volume.get() * (kind === 2 ? 0.35 : 0.7);
  tone(t, kind === 0 ? 2600 : kind === 1 ? 2000 : 1500, kind === 0 ? 2600 : kind === 1 ? 2000 : 1500, 0.025, v);
}
export function drum(voice: string, t: number, level = 1) {
  const v = volume.get() * level;
  if (voice === 'kick') tone(t, 150, 45, 0.18, v);
  else if (voice === 'snare') { noise(t, 'highpass', 1500, 0.14, 0.6 * v); tone(t, 220, 160, 0.08, 0.4 * v); }
  else if (voice === 'rim') tone(t, 900, 700, 0.04, 0.6 * v);
  else if (voice === 'hh_closed' || voice === 'hh_pedal') noise(t, 'highpass', 7000, 0.04, 0.4 * v);
  else if (voice === 'hh_open') noise(t, 'highpass', 6500, 0.28, 0.35 * v);
  else if (voice === 'crash') noise(t, 'highpass', 3500, 0.9, 0.45 * v);
  else if (voice === 'ride') { noise(t, 'bandpass', 5000, 0.25, 0.35 * v); tone(t, 3100, 3000, 0.15, 0.08 * v); }
  else if (voice === 'ride_bell') tone(t, 1700, 1650, 0.3, 0.35 * v);
  else { const f = voice === 'tom_high' ? 230 : voice === 'tom_mid' ? 170 : 110; tone(t, f * 1.3, f, 0.22, 0.8 * v); }
}

// ---------- look-ahead scheduler for a fixed list of events ----------
export interface Ev { t: number; play: () => void }
/** Play events (sorted by t) as their time approaches. Returns a stop function. */
export function schedule(events: Ev[]): () => void {
  const c = audioContext(); let i = 0;
  const pump = () => { while (i < events.length && events[i].t < c.currentTime + 0.2) { const ev = events[i++]; if (ev.t > c.currentTime - 0.1) ev.play(); } if (i >= events.length) clearInterval(timer); };
  const timer = setInterval(pump, 40); pump();
  return () => { clearInterval(timer); i = events.length; };
}

// ---------- metronome ----------
export interface MetroState { running: boolean; bpm: number; meter: Meter; sub: number; accents: number[]; gap: Gap | null; beat: number; bar: number; muted: boolean }
const saved = persisted<{ bpm: number; meter: Meter; sub: number; accents?: number[] }>('dt_metro', { bpm: 80, meter: '4/4', sub: 1 });
export const metro = new Store<MetroState>({ running: false, accents: [0], ...saved.get(), gap: null, beat: -1, bar: 0, muted: false });
let timer: number | null = null, raf = 0, nextT = 0, tick = 0;
const seen: { t: number; beat: number; bar: number; muted: boolean }[] = [];
function pumpMetro() {
  const c = audioContext(), s = metro.get(), sub = s.meter === '6/8' ? 3 : s.sub, beats = beatsPerBar(s.meter), step = 60 / s.bpm / sub;
  if (nextT < c.currentTime) { const missed = Math.ceil((c.currentTime - nextT) / step); tick += missed; nextT += missed * step; }
  while (nextT < c.currentTime + 0.15) {
    const inBar = tick % (beats * sub), bar = Math.floor(tick / (beats * sub)), muted = !barAudible(bar, s.gap);
    if (!muted) click(nextT, inBar % sub !== 0 ? 2 : s.accents.includes(inBar / sub) ? 0 : 1);
    if (inBar % sub === 0) seen.push({ t: nextT, beat: inBar / sub, bar, muted });
    tick++; nextT += step;
  }
}
function draw() {
  if (!metro.get().running || !ctx) return;
  const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  let cur: typeof seen[number] | undefined;
  while (seen.length && seen[0].t <= now) cur = seen.shift();
  if (cur) metro.set({ beat: cur.beat, bar: cur.bar, muted: cur.muted });
  raf = requestAnimationFrame(draw);
}
export function startMetronome() {
  stopMetronome(); const c = audioContext();
  nextT = c.currentTime + 0.08; metroSince = c.currentTime; tick = 0; seen.length = 0;
  metro.set({ running: true }); pumpMetro(); timer = window.setInterval(pumpMetro, 25); raf = requestAnimationFrame(draw);
  keepAwake('metro', true);
}
let metroSince = 0;
/** Called with the length of each metronome session, so practice time can be counted. */
export let onMetroStop: (seconds: number) => void = () => {};
export function setMetroStopHook(f: (seconds: number) => void) { onMetroStop = f; }
export function stopMetronome() {
  if (metro.get().running && ctx) { const s = ctx.currentTime - metroSince; if (s >= 30) onMetroStop(s); }
  if (timer !== null) clearInterval(timer); timer = null; cancelAnimationFrame(raf); seen.length = 0;
  if (metro.get().running) metro.set({ running: false, beat: -1, bar: 0, muted: false });
  keepAwake('metro', false);
}
export function setMetro(p: Partial<Pick<MetroState, 'bpm' | 'meter' | 'sub' | 'accents' | 'gap'>>) {
  if (p.bpm !== undefined) p = { ...p, bpm: Math.max(30, Math.min(250, Math.round(p.bpm))) };
  const restart = metro.get().running && ('meter' in p || 'sub' in p || 'gap' in p);
  const since = metroSince;
  metro.set(p); const s = metro.get(); saved.set({ bpm: s.bpm, meter: s.meter, sub: s.sub, accents: s.accents });
  if (restart) { metro.set({ running: false }); startMetronome(); metroSince = since; }
}
let taps: number[] = [];
export function tapTempo(): number | null {
  const now = performance.now(); taps = [...taps.filter(t => now - t < 2500), now];
  if (taps.length < 3) return null;
  return Math.round(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
}

// ---------- practice pad mic ----------
// Onsets only: a sample well above the recent background, with a 50 ms hold-off. Level = peak in the next 8 ms.
const WORKLET = `registerProcessor('dt-onset', class extends AudioWorkletProcessor {
  constructor(){super();this.th=0.12;this.env=0;this.hold=0;this.pend=null;this.port.onmessage=e=>this.th=e.data}
  process(inputs){const x=inputs[0]&&inputs[0][0];if(!x)return true;
    for(let i=0;i<x.length;i++){const f=currentFrame+i,a=Math.abs(x[i]);
      if(this.pend){if(a>this.pend.p)this.pend.p=a;if(f>=this.pend.end){this.port.postMessage({t:this.pend.f/sampleRate,p:this.pend.p});this.pend=null}}
      else if(a>this.th&&a>this.env*3&&f>this.hold){this.pend={f,p:a,end:f+sampleRate*0.008};this.hold=f+sampleRate*0.05}
      this.env+=(a-this.env)*0.002}
    return true}})`;
export const micThreshold = persisted<number>('dt_mic_threshold', 0.12);
export const mic = new Store<{ on: boolean; label: string; error: string }>({ on: false, label: '', error: '' });
let stream: MediaStream | null = null, node: AudioWorkletNode | null = null, moduleReady: Promise<void> | null = null, micWanted = 0;
export async function openMic(): Promise<boolean> {
  const c = audioContext(), mine = ++micWanted;
  if (mic.get().on) return true;
  if (SIM) { mic.set({ on: true, label: 'Simulated pad', error: '' }); return true; }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    moduleReady ||= c.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))).catch(e => { moduleReady = null; throw e; });
    await moduleReady;
    if (mine !== micWanted) { s.getTracks().forEach(t => t.stop()); return false; }
    stream = s; node = new AudioWorkletNode(c, 'dt-onset');
    node.port.onmessage = e => emitHit({ source: 'mic', voice: 'pad', velocity: Math.min(127, Math.round(e.data.p * 127)), t: e.data.t });
    node.port.postMessage(micThreshold.get());
    c.createMediaStreamSource(s).connect(node);
    const mute = c.createGain(); mute.gain.value = 0; node.connect(mute).connect(c.destination);
    mic.set({ on: true, label: s.getAudioTracks()[0]?.label || 'microphone', error: '' });
    return true;
  } catch (e) { mic.set({ on: false, error: `Couldn't open the microphone (${(e as Error).message}).` }); return false; }
}
export function setMicThreshold(v: number) { micThreshold.set(v); node?.port.postMessage(v); }
export function closeMic() {
  micWanted++; stream?.getTracks().forEach(t => t.stop()); node?.disconnect(); stream = null; node = null;
  if (mic.get().on) mic.set({ on: false });
}
/** Bluetooth output adds far too much delay to grade timing. Labels may be hidden; then this returns false. */
export async function bluetoothOutput(): Promise<boolean> {
  try { return (await navigator.mediaDevices.enumerateDevices()).some(d => d.kind === 'audiooutput' && /bluetooth|airpods|buds/i.test(d.label) && d.deviceId === 'default'); }
  catch { return false; }
}
