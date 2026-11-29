// "Hear it": play notes on the synthesized kit.
import { Store } from './store';
import { audioContext, schedule, drum, silence } from './audio/engine';
import { busy } from './grading/run';
import type { Note } from './grading/pattern';

export const playing = new Store<{ id: string }>({ id: '' });
let stop: (() => void) | null = null, timer = 0;
export function stopPlayback() { stop?.(); stop = null; clearTimeout(timer); if (playing.get().id) { silence(); playing.set({ id: '' }); } }
export function playNotes(id: string, notes: Note[], bpm: number) {
  if (busy()) return; // never play over a graded run
  if (playing.get().id === id) return stopPlayback();
  stopPlayback();
  const c = audioContext(), t0 = c.currentTime + 0.1, beat = 60 / bpm;
  const level = { ghost: 0.2, normal: 0.65, accent: 1 };
  const evs = notes.map(n => ({ t: t0 + n.beat * beat, play: () => drum(n.voice, t0 + n.beat * beat, level[n.level]) })).sort((a, b) => a.t - b.t);
  stop = schedule(evs); playing.set({ id });
  timer = window.setTimeout(() => { playing.set({ id: '' }); stop = null; }, ((evs[evs.length - 1]?.t ?? t0) - c.currentTime + 0.5) * 1000);
}
