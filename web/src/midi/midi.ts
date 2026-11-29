// Web MIDI input. A module singleton: folding or changing screens never drops the kit.
import { Store, saveFailed } from '../store';
import { audioContext } from '../audio/engine';
import { emitHit } from '../hits';
import { buildMap, debouncer, perfToContext, type PadMap, type Voices } from './map';
import { SIM } from '../env';
import * as db from '../db';

export interface MidiState { status: 'off' | 'connecting' | 'on' | 'error'; device: string; error: string; learning: string | null; learned: PadMap; last: { note: number; voice: string; velocity: number } | null }
export const midi = new Store<MidiState>({ status: 'off', device: '', error: '', learning: null, learned: {}, last: null });
let voices: Voices = {}, map: PadMap = {};
const fresh = debouncer();
export function setVoices(v: Voices) { voices = v; map = buildMap(v, midi.get().learned); }

function onMessage(e: { data: Uint8Array | number[] | null; timeStamp: number }) {
  const [status, note, velocity] = e.data ?? [];
  if ((status & 0xf0) !== 0x90 || !velocity) return; // note-on only; hi-hat pedal position (CC 4) is ignored
  const learning = midi.get().learning;
  if (learning) { void learn(note, learning); midi.set({ last: { note, voice: learning, velocity } }); return; }
  const voice = map[note] ?? 'unmapped';
  midi.set({ last: { note, voice, velocity } });
  const c = audioContext();
  const t = perfToContext(e.timeStamp, c.getOutputTimestamp?.() ?? {}, c.currentTime, performance.now());
  if (fresh(voice, t)) emitHit({ source: 'midi', voice, velocity, t, note });
}
async function learn(note: number, voice: string) {
  const learned = { ...midi.get().learned, [note]: voice };
  midi.set({ learned, learning: null }); map = buildMap(voices, learned);
  try { await db.put('pad_map', { device: midi.get().device || 'default', learned }); } catch (e) { saveFailed(e); }
}
export function setLearning(voice: string | null) { midi.set({ learning: voice }); }
export async function resetMap() {
  midi.set({ learned: {}, learning: null }); map = buildMap(voices);
  try { await db.put('pad_map', { device: midi.get().device || 'default', learned: {} }); } catch (e) { saveFailed(e); }
}
async function useDevice(device: string) {
  midi.set({ status: 'on', device, error: '' });
  const row = await db.get<{ learned: PadMap }>('pad_map', device).catch(() => undefined);
  midi.set({ learned: row?.learned ?? {} }); map = buildMap(voices, row?.learned);
}
let access: any = null;
/** Ask for MIDI (call from a tap). Safe to call again. */
export async function connectMidi(): Promise<boolean> {
  audioContext();
  if (midi.get().status === 'on') return true;
  if (SIM) { await useDevice('Sim Kit'); return true; }
  const ask = (navigator as any).requestMIDIAccess?.bind(navigator);
  if (!ask) { midi.set({ status: 'error', error: 'This browser has no Web MIDI.' }); return false; }
  midi.set({ status: 'connecting', error: '' });
  try {
    access ||= await ask();
    const wire = () => {
      const inputs: any[] = [...access.inputs.values()].filter((i: any) => i.state !== 'disconnected');
      inputs.forEach(i => { i.onmidimessage = onMessage; });
      if (inputs.length) { if (midi.get().device !== inputs[0].name || midi.get().status !== 'on') void useDevice(inputs[0].name || 'MIDI kit'); }
      else midi.set({ status: 'error', error: 'No kit found. Plug in the USB cable and switch the module on.' });
    };
    access.onstatechange = wire; wire();
    return [...access.inputs.values()].length > 0;
  } catch (e) { midi.set({ status: 'error', error: `MIDI was blocked (${(e as Error).message}).` }); return false; }
}
export { onMessage as simMessage };
