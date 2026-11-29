// What a graded lesson asks the player to play.
import type { Catalog, Lesson, Pattern } from '../catalog';
import { patternNotes, rudimentNotes, gridNotes, type Note } from './pattern';
import { slotBeats, slotsPerBar, beatsPerBar } from '../audio/beats';
import type { Gap } from '../audio/beats';

export interface Material { notes: (Note & { alt?: string[] })[]; meter: string; bars: number; slot: number; gap: Gap | null; grid: Pattern; says: string }
const LEVEL_CHAR = { ghost: 'g', normal: 'x', accent: 'X' };
/** A pattern showing notes, so the runner can draw a grid with a playhead. */
function gridOf(name: string, meter: string, subdivision: number, bars: number, notes: Note[]): Pattern {
  const n = slotsPerBar(meter, subdivision) * bars, step = slotBeats(meter, subdivision), lanes: Record<string, string[]> = {};
  for (const x of notes) { const i = Math.round(x.beat / step); if (i < n) (lanes[x.voice] ||= Array(n).fill('.'))[i] = LEVEL_CHAR[x.level]; }
  return { id: 'run', name, meter, subdivision, bars, bpm: 0, lanes: Object.fromEntries(Object.entries(lanes).map(([v, a]) => [v, a.join('')])) };
}
/** Several grooves: the last one sharing the first's meter is graded (the fullest version). */
export function gradedPattern(cat: Catalog, ids: string[]): Pattern {
  const all = ids.map(id => cat.grooves.find(g => g.id === id)!);
  return [...all].reverse().find(p => p.meter === all[0].meter)!;
}
/** Groove bars leading into a fill, in a repeating four-bar phrase. Beat 1 after a fill may land on the crash. */
export function fillPhrase(cat: Catalog, fill: Pattern, bars: number): Material['notes'] {
  const groove = cat.grooves.find(g => g.id === (fill.meter === '6/8' ? 'GR_six_eight' : 'GR_eighth_rock'))!;
  const bpb = beatsPerBar(fill.meter), lead = Math.max(0, 4 - fill.bars), out: Material['notes'] = [];
  for (let at = 0; at < bars; at += 4) {
    for (const n of patternNotes(groove, lead)) out.push({ ...n, beat: n.beat + at * bpb, bar: n.bar + at, alt: at && n.beat === 0 && n.voice.startsWith('hh') ? ['crash'] : undefined });
    for (const n of patternNotes(fill, fill.bars)) out.push({ ...n, beat: n.beat + (at + lead) * bpb, bar: n.bar + at + lead });
  }
  return out.filter(n => n.bar < bars).sort((a, b) => a.beat - b.beat);
}
export function lessonRun(cat: Catalog, lesson: Lesson): Material | null {
  const c = lesson.pass_criteria, a = lesson.assets;
  if (!('bpm' in c)) return null;
  if (c.type === 'timing' || c.type === 'gap_click') {
    const sub = c.type === 'timing' ? c.subdivision : 4, notes = gridNotes(sub, c.bars);
    const what = sub === 4 ? 'quarter notes' : sub === 12 ? 'triplets' : `${sub === 8 ? 'eighth' : 'sixteenth'} notes`;
    return { notes, meter: '4/4', bars: c.bars, slot: slotBeats('4/4', sub), gap: c.type === 'gap_click' ? { on: c.bars_on, off: c.bars_off } : null, grid: gridOf(what, '4/4', sub, 1, notes), says: `Play ${what} on any drum or the pad${a.rudiments ? ', using the sticking above (the app grades timing, not which hand)' : ''}.` };
  }
  if (a.grooves?.length) {
    const p = gradedPattern(cat, a.grooves);
    return { notes: patternNotes(p, c.bars), meter: p.meter, bars: c.bars, slot: slotBeats(p.meter, p.subdivision), gap: null, grid: p, says: `Graded on: ${p.name}.${c.type === 'dynamics' ? ' Ghosts and accents are graded; keep the rest steady.' : ''}` };
  }
  if (a.fills?.length) {
    const f = cat.fills.find(x => x.id === a.fills![0])!, slot = slotBeats(f.meter, f.subdivision);
    if (c.type === 'dynamics') return { notes: patternNotes(f, c.bars), meter: f.meter, bars: c.bars, slot, gap: null, grid: f, says: `Repeat the ${f.name.toLowerCase()}. Start normal and reach the accents together with the grid.` };
    const notes = fillPhrase(cat, f, c.bars);
    return { notes, meter: f.meter, bars: c.bars, slot, gap: null, grid: gridOf(f.name, f.meter, f.subdivision, 4, notes), says: `${4 - f.bars > 0 ? `${4 - f.bars} bars of groove, then ` : ''}the fill. Land on one with a crash or the hat.` };
  }
  if (a.rudiments?.length) {
    const r = cat.rudiments.find(x => x.id === a.rudiments![0])!, notes = rudimentNotes(r, c.bars);
    return { notes, meter: '4/4', bars: c.bars, slot: slotBeats('4/4', r.subdivision), gap: null, grid: gridOf(r.name, '4/4', r.subdivision, 1, notes), says: `${r.name} on the snare: accents loud, taps normal${notes.some(n => n.level === 'ghost') ? ', ghosts soft' : ''}.` };
  }
  return null;
}
