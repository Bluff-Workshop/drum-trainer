import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalog } from '../src/catalog';
import { buildGame, expectedOf, score, stars, multiplier, levelOpen, betterBest, type Best } from '../src/games/core';
import { defaultForm } from '../src/songform';
import type { Played } from '../src/grading/grade';

const read = async (n: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../public/catalog/${n}.json`), 'utf8'));
const opts = { bands: { ghostMax: 45, accentMin: 101 }, handVoices: new Set(['snare', 'tap']) };
const vel = { ghost: 20, normal: 70, accent: 120 };

describe('arcade', () => {
  it('gives every level notes, and a perfect run three stars', async () => {
    const cat = await loadCatalog(read), form = defaultForm(cat.songs.find(s => s.sections.some(x => x.name === 'Chorus'))!);
    for (const game of cat.games) for (const level of game.levels) {
      const g = buildGame(cat, game, level, 'midi', form), beat = 60 / g.bpm, tag = `${game.id} ${level.n}`;
      expect(g.notes.length, tag).toBeGreaterThan(0);
      expect(Math.max(...g.notes.map(n => n.bar)), tag).toBeLessThan(g.bars);
      const hits: Played[] = expectedOf(g, 1, beat).map(e => ({ t: e.t, voice: e.voice, velocity: vel[e.level] }));
      const s = score(g, level, 1, beat, hits, opts);
      expect([s.correct, s.extras, stars(s)], tag).toEqual([g.notes.length, 0, 3]);
      expect(stars(score(g, level, 1, beat, [], opts))).toBe(0);
    }
  });
  it('rewards closeness, resets the combo and counts extras', async () => {
    const cat = await loadCatalog(read), game = cat.games[0], level = game.levels[0], g = buildGame(cat, game, level, 'midi'), beat = 60 / g.bpm;
    const at = (late: number) => expectedOf(g, 1, beat).map(e => ({ t: e.t + late, voice: 'snare', velocity: 70 }));
    const exact = score(g, level, 1, beat, at(0), opts), late = score(g, level, 1, beat, at(0.04), opts), out = score(g, level, 1, beat, at(0.07), opts);
    expect(exact.score).toBeGreaterThan(late.score); expect([out.correct, out.score]).toEqual([0, 0]);
    const extra = score(g, level, 1, beat, [...at(0), { t: 1 + beat * 4.5, voice: 'snare', velocity: 70 }], opts);
    expect([extra.extras, extra.maxCombo < exact.maxCombo]).toEqual([1, true]);
    expect([multiplier(1), multiplier(8), multiplier(9), multiplier(99)]).toEqual([1, 1, 2, 4]);
  });
  it('shows a running score that never counts notes still to come', async () => {
    const cat = await loadCatalog(read), game = cat.games[0], level = game.levels[0], g = buildGame(cat, game, level, 'midi'), beat = 60 / g.bpm;
    const hits = expectedOf(g, 1, beat).slice(0, 4).map(e => ({ t: e.t, voice: 'snare', velocity: 70 }));
    expect(score(g, level, 1, beat, hits, opts, hits[3].t).combo).toBe(4);
  });
  it('ignores hits during a listening bar and widens tap windows', async () => {
    const cat = await loadCatalog(read), game = cat.games.find(x => x.id === 'G_pad_echo')!, level = game.levels[0], g = buildGame(cat, game, level, 'tap'), beat = 60 / g.bpm;
    const own = expectedOf(g, 1, beat).map(e => ({ t: e.t + 0.1, voice: 'tap', velocity: 80 }));
    const echoed = g.demo!.map(n => ({ t: 1 + n.beat * beat, voice: 'tap', velocity: 80 }));
    const s = score(g, level, 1, beat, [...own, ...echoed], opts);
    expect([s.correct, s.extras]).toEqual([g.notes.length, 0]);
  });
  it('asks for levels in the velocity game', async () => {
    const cat = await loadCatalog(read), game = cat.games.find(x => x.id === 'G_velocity')!, level = game.levels[0], g = buildGame(cat, game, level, 'midi'), beat = 60 / g.bpm;
    const flat = expectedOf(g, 1, beat).map(e => ({ t: e.t, voice: e.voice, velocity: 70 }));
    expect(score(g, level, 1, beat, flat, opts).correct).toBe(g.notes.filter(n => n.level === 'normal').length);
  });
  it('opens the next level at two stars and keeps the best', () => {
    const b: Best = { key: 'k', game: 'g', level: 1, source: 'mic', score: 500, stars: 2, accuracy: 0.9, day: 'd' };
    expect([levelOpen([], 'g', 1), levelOpen([{ ...b, stars: 1 }], 'g', 2), levelOpen([b], 'g', 2)]).toEqual([true, false, true]);
    expect(betterBest(b, { ...b, score: 400, stars: 3 })).toMatchObject({ score: 500, stars: 3 });
  });
});
