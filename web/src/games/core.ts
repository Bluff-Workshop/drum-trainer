// Arcade rules (07-games.md): what a level plays, scoring, stars. Pure.
import type { Catalog, Game, Level } from '../catalog';
import { patternNotes, type Note } from '../grading/pattern';
import { fillPhrase } from '../grading/material';
import { grade, type Expected, type Played, type GradeKind, type GradeOptions, type Grade } from '../grading/grade';
import { slotBeats, beatsPerBar } from '../audio/beats';
import type { Form } from '../songform';

export type GameNote = Note & { alt?: string[]; window: number };
export interface GameRun {
  kind: GradeKind; notes: GameNote[]; bpm: number; meter: string; bars: number; slot: number;
  audible?: (bar: number) => boolean;
  /** Pad Echo: notes the app plays for the player to copy, and the bars in which it does. */
  demo?: Note[]; listen?: (bar: number) => boolean;
  needsLevel: boolean;
}
/** Screen taps are less exact than a stick, so their windows are wider. */
export const TAP_WINDOW = 1.5;
const ms = (x: number) => x / 1000;

export function buildGame(cat: Catalog, game: Game, level: Level, source: string, form?: Form): GameRun {
  const wide = source === 'tap' ? TAP_WINDOW : 1;
  const flat = (notes: (Note & { alt?: string[] })[]) => notes.map(n => ({ ...n, window: ms(level.window_ms) * wide }));
  const base = { bpm: level.bpm ?? 72, meter: '4/4', needsLevel: false };
  switch (game.id) {
    case 'G_pad_echo': {
      const sub = level.subdivision!, step = slotBeats('4/4', sub), notes: Note[] = [], demo: Note[] = [];
      level.rhythms!.forEach((r, i) => [...r].forEach((c, k) => {
        if (c !== 'x') return;
        const at = (bar: number): Note => ({ beat: bar * 4 + k * step, voice: 'snare', level: 'normal', bar });
        demo.push(at(i * 2)); notes.push(at(i * 2 + 1));
      }));
      return { ...base, kind: 'timing', notes: flat(notes), demo, listen: b => b % 2 === 0, bars: level.rhythms!.length * 2, slot: step };
    }
    case 'G_groove_lock': {
      const p = cat.grooves.find(g => g.id === level.pattern_id)!, bars = level.bars!, from = level.window_ms, to = level.window_end_ms ?? from;
      const notes = patternNotes(p, bars).map(n => ({ ...n, window: ms(from + (to - from) * (bars > 1 ? n.bar / (bars - 1) : 0)) }));
      return { ...base, kind: 'groove', notes, meter: p.meter, bars, slot: slotBeats(p.meter, p.subdivision) };
    }
    case 'G_fill_and_land': {
      const f = cat.fills.find(x => x.id === level.fill_id)!, bars = level.bars!, bpb = beatsPerBar(f.meter);
      // After each fill, beat one asks for the crash; a last bar holds the final landing.
      const phrase = fillPhrase(cat, f, bars).map(n => (n.alt ? { ...n, voice: 'crash', alt: undefined } : n));
      const end: Note[] = ['crash', 'kick'].map(voice => ({ beat: bars * bpb, voice, level: 'normal' as const, bar: bars }));
      return { ...base, kind: 'groove', notes: flat([...phrase, ...end]), meter: f.meter, bars: bars + 1, slot: slotBeats(f.meter, f.subdivision) };
    }
    case 'G_song_run': {
      const song = form!, bpb = beatsPerBar(song.meter), notes: Note[] = [];
      let bar = 0, slot = 0.5;
      for (const part of song.parts) {
        const p = cat.grooves.find(g => g.id === part.groove && g.meter === song.meter);
        if (p) {
          slot = Math.min(slot, slotBeats(p.meter, p.subdivision));
          for (const n of patternNotes(p, part.bars)) if (!level.voices || level.voices.includes(n.voice)) notes.push({ ...n, beat: n.beat + bar * bpb, bar: n.bar + bar });
        }
        bar += part.bars;
      }
      return { ...base, kind: 'groove', notes: flat(notes), bpm: song.bpm, meter: song.meter, bars: bar, slot };
    }
    default: {
      const p = { id: game.id, name: level.name, bpm: base.bpm, ...level.pattern! };
      const bars = level.audible?.length ?? level.bars!;
      const velocity = game.id === 'G_velocity';
      return { ...base, kind: velocity ? 'groove' : 'timing', needsLevel: velocity, notes: flat(patternNotes(p, bars)), meter: p.meter, bars, slot: slotBeats(p.meter, p.subdivision), audible: level.audible ? b => level.audible![b] === '1' : undefined };
    }
  }
}

export interface Score { score: number; correct: number; total: number; extras: number; accuracy: number; combo: number; maxCombo: number; target: number; grade: Grade }
export const multiplier = (combo: number) => Math.min(4, 1 + Math.floor(Math.max(0, combo - 1) / 8));
/** Each beat is worth 100, shared by the notes on it. */
function bases(notes: GameNote[]): number[] {
  const per: Record<number, number> = {};
  for (const n of notes) per[Math.floor(n.beat + 1e-6)] = (per[Math.floor(n.beat + 1e-6)] ?? 0) + 1;
  return notes.map(n => 100 / per[Math.floor(n.beat + 1e-6)]);
}
export function targetScore(notes: GameNote[], bonus: number): number {
  const b = bases(notes); return Math.round(b.reduce((s, x, i) => s + x * bonus * multiplier(i + 1), 0));
}
export function expectedOf(run: GameRun, t0: number, beat: number): Expected[] {
  return run.notes.map(n => ({ t: t0 + n.beat * beat, voice: n.voice, level: n.level, alt: n.alt }));
}
/** Score the hits so far (`until`) or the whole run. */
export function score(run: GameRun, level: Level, t0: number, beat: number, hits: Played[], o: Omit<GradeOptions, 'window'>, until = Infinity): Score {
  const expected = expectedOf(run, t0, beat);
  // Pad Echo: whatever sounds during a listening bar isn't the player's answer.
  const bpb = beatsPerBar(run.meter), margin = Math.min(0.12, beat / 4);
  const heard = run.listen ? hits.filter(h => { const bar = Math.floor((h.t - t0 + margin) / (bpb * beat)); return bar >= 0 && !run.listen!(bar); }) : hits;
  const g = grade(run.kind, expected, heard, { ...o, window: (run.slot * beat) / 2 }, until);
  const base = bases(run.notes), byNote = new Map(g.matches.map(m => [m.note, m]));
  const events: { t: number; note?: number }[] = [...expected.map((e, i) => ({ t: e.t, note: i })).filter(e => byNote.has(e.note) || e.t <= until - run.notes[e.note].window), ...g.extraHits.map(i => ({ t: heard[i].t }))].sort((a, b) => a.t - b.t);
  let total = 0, combo = 0, maxCombo = 0, correct = 0;
  for (const e of events) {
    const m = e.note === undefined ? undefined : byNote.get(e.note), window = e.note === undefined ? 0 : run.notes[e.note].window * 1000;
    if (m && Math.abs(m.ms) <= window + 1e-6 && (!run.needsLevel || m.levelOk)) {
      combo++; correct++; maxCombo = Math.max(maxCombo, combo);
      total += base[e.note!] * (2 - Math.abs(m.ms) / window) * multiplier(combo);
    } else combo = 0;
  }
  const denom = run.notes.length + g.extraHits.length;
  return { score: Math.round(total), correct, total: run.notes.length, extras: g.extraHits.length, accuracy: denom ? correct / denom : 0, combo, maxCombo, target: targetScore(run.notes, level.target_bonus), grade: g };
}
/** ★ finish, ★★ 85%, ★★★ 95% and the target score. A run with nothing right earns nothing. */
export function stars(s: Pick<Score, 'correct' | 'accuracy' | 'score' | 'target'>): number {
  if (!s.correct) return 0;
  return s.accuracy >= 0.95 && s.score >= s.target ? 3 : s.accuracy >= 0.85 ? 2 : 1;
}
export interface Best { key: string; game: string; level: number; source: string; song?: string; score: number; stars: number; accuracy: number; day: string }
export const bestKey = (game: string, level: number, source: string, song?: string) => [game, level, source, song].filter(x => x !== undefined).join('|');
export function betterBest(prev: Best | undefined, next: Best): Best {
  if (!prev) return next;
  const top = next.score > prev.score ? next : prev;
  return { ...top, stars: Math.max(prev.stars, next.stars) };
}
/** Level 1 is open; each next one opens at two stars on the one before (any input). */
export function levelOpen(bests: Best[], game: string, n: number): boolean {
  return n === 1 || bests.some(b => b.game === game && b.level === n - 1 && b.stars >= 2);
}
