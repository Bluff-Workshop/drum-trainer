import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { grade, judge, type Expected, type Played, type GradeOptions } from '../src/grading/grade';
import { lessonRun } from '../src/grading/material';
import { loadCatalog, type Criteria } from '../src/catalog';

const read = async (n: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../public/catalog/${n}.json`), 'utf8'));
const o: GradeOptions = { window: 0.18, bands: { ghostMax: 45, accentMin: 101 }, handVoices: new Set(['snare', 'tom_high', 'pad']) };
const notes: Expected[] = Array.from({ length: 32 }, (_, i) => ({ t: 1 + i * 0.375, voice: 'snare', level: 'normal' }));
const play = (ns: Expected[], d = 0.01, vel: (n: Expected) => number = () => 80): Played[] => ns.map(n => ({ t: n.t + d, voice: n.voice, velocity: vel(n) }));
const timing = { type: 'timing', bpm: 80, subdivision: 8, max_err_ms: 30, bars: 8 } as const;

describe('timing', () => {
  it('passes steady playing and calls tight playing great', () => {
    const g = grade('timing', notes, play(notes), o);
    expect([g.matched, g.extras, Math.round(g.meanAbsMs)]).toEqual([32, 0, 10]);
    expect(judge(timing, g)).toMatchObject({ met: true, great: true, sloppy: false });
  });
  it('fails late playing and reports direction', () => {
    const g = grade('timing', notes, play(notes, 0.05), o);
    expect(Math.round(g.meanMs)).toBe(50);
    expect(judge(timing, g)).toMatchObject({ met: false, sloppy: true });
  });
  it('counts misses and extras', () => {
    const hits = [...play(notes.slice(0, 24)), { t: 1.19, voice: 'snare', velocity: 80 }];
    const g = grade('timing', notes, hits, o);
    expect([g.matched, g.extras]).toEqual([24, 1]);
    expect(judge(timing, g).met).toBe(false);
  });
  it('ignores feet, count-in hits and hits after the end; accepts any hand voice', () => {
    const hits = [...play(notes).map(h => ({ ...h, voice: 'tom_high' })), { t: 0.2, voice: 'snare', velocity: 80 }, { t: 40, voice: 'snare', velocity: 80 }, { t: 2, voice: 'kick', velocity: 80 }];
    const g = grade('timing', notes, hits, o);
    expect([g.matched, g.extras]).toEqual([32, 0]);
  });
  it('gives nothing for silence', () => expect(judge(timing, grade('timing', notes, [], o))).toMatchObject({ met: false, sloppy: true, score: 0 }));
});
describe('groove and dynamics', () => {
  const groove = { type: 'groove', bpm: 80, max_err_ms: 30, note_accuracy: 0.9, bars: 8 } as const;
  const mixed: Expected[] = notes.flatMap((n, i) => [{ ...n, voice: 'hh_closed' }, ...(i % 4 === 2 ? [{ ...n, voice: 'snare', level: 'accent' as const }] : i % 4 === 0 ? [{ ...n, voice: 'kick' }] : [])]);
  it('needs every voice', () => {
    expect(judge(groove, grade('groove', mixed, play(mixed), o)).met).toBe(true);
    const noKick = play(mixed.filter(n => n.voice !== 'kick'));
    const v = judge(groove, grade('groove', mixed, noKick, o));
    expect(v.met).toBe(false); expect(v.reasons.join()).toContain('kick');
  });
  it('rejects the wrong drum and ignores a time-keeping hat foot', () => {
    const wrong = play(mixed).map(h => (h.voice === 'snare' ? { ...h, voice: 'tom_high' } : h));
    expect(grade('groove', mixed, wrong, o).voices.snare.matched).toBe(0);
    expect(grade('groove', mixed, [...play(mixed), { t: 1.2, voice: 'hh_pedal', velocity: 60 }], o).extras).toBe(0);
  });
  it('accepts an alternative landing voice', () => {
    const n: Expected[] = [{ t: 1, voice: 'hh_closed', level: 'normal', alt: ['crash'] }];
    expect(grade('groove', n, [{ t: 1, voice: 'crash', velocity: 90 }], o).matched).toBe(1);
  });
  it('grades levels only where the pattern varies them', () => {
    const dyn = { type: 'dynamics', bpm: 80, level_accuracy: 0.85, bars: 8 } as const;
    const good = grade('dynamics', mixed, play(mixed, 0.01, n => (n.level === 'accent' ? 115 : 70)), o);
    expect([good.expected, good.levelRatio]).toEqual([8, 1]);
    expect(judge(dyn, good).great).toBe(true);
    expect(judge(dyn, grade('dynamics', mixed, play(mixed), o)).met).toBe(false);
  });
});
describe('lesson material', () => {
  it('builds notes for every graded lesson', async () => {
    const cat = await loadCatalog(read);
    for (const l of cat.lessons) {
      const c = l.pass_criteria as Criteria;
      const m = lessonRun(cat, l);
      if (!('bpm' in c)) { expect(m).toBeNull(); continue; }
      expect(m, l.id).not.toBeNull();
      expect(Math.max(...m!.notes.map(n => n.bar)), l.id).toBe(c.bars - 1);
      // a perfect performance passes every graded lesson
      const beat = 60 / c.bpm;
      const exp: Expected[] = m!.notes.map(n => ({ t: n.beat * beat, voice: n.voice, level: n.level, alt: n.alt }));
      const vel = { ghost: 20, normal: 70, accent: 120 };
      const g = grade(c.type, exp, play(exp, 0, n => vel[n.level]), { ...o, window: (m!.slot * beat) / 2, handVoices: new Set(['snare']) });
      expect(judge(c, g).met, l.id).toBe(true);
      expect(g.expected, l.id).toBeGreaterThan(0);
    }
  });
});
