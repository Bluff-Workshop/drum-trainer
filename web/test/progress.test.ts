import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { applyAttempt, computeStates, ladderStep, startLadder, addDays } from '../src/progress';
import { loadCatalog, passText, type Lesson } from '../src/catalog';
import { parse } from '../src/tokens';
import { makeQuiz, QUIZ_LENGTH } from '../src/quiz';
import { patternNotes, rudimentNotes, strokes } from '../src/grading/pattern';

const read = async (n: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../public/catalog/${n}.json`), 'utf8'));
const lesson = { id: 'L', prereqs: [], review_days: [1, 3, 7, 14, 30] } as unknown as Lesson;
const ok = { met: true, atTarget: true, score: 1, mode: 'auto' as const };

describe('progress rules', () => {
  it('needs two different days', () => {
    const a = applyAttempt(undefined, lesson, ok, '2026-03-07', false);
    expect(a.event).toBe('first_pass');
    expect(applyAttempt(a.lp, lesson, ok, '2026-03-07', false).event).toBe('none');
    const b = applyAttempt(a.lp, lesson, ok, '2026-03-08', false);
    expect([b.event, b.lp.next_review_day]).toEqual(['passed', '2026-03-09']);
  });
  it('tests out only on a great first-ever graded attempt', () => {
    const r = applyAttempt(undefined, lesson, { ...ok, great: true }, '2026-03-01', true);
    expect([r.event, r.lp.next_review_day, r.lp.review_index]).toEqual(['tested_out', '2026-03-08', 2]);
    expect(applyAttempt(undefined, lesson, { ...ok, great: true }, '2026-03-01', false).event).toBe('first_pass');
    expect(applyAttempt(undefined, lesson, { ...ok, great: true, mode: 'self' }, '2026-03-01', true).event).toBe('first_pass');
    expect(applyAttempt(r.lp, lesson, ok, '2026-03-08', false).lp.next_review_day).toBe('2026-03-15');
  });
  it('never counts a slow attempt', () => expect(applyAttempt(undefined, lesson, { ...ok, atTarget: false }, '2026-03-01', true).event).toBe('none'));
  it('restarts a failed review and masters after the last', () => {
    let lp = { lesson_id: 'L', state: 'passed' as const, review_index: 4, next_review_day: '2026-03-01', mastered: false, updated_at: 0 };
    expect(applyAttempt(lp, lesson, ok, '2026-03-02', false).event).toBe('mastered');
    const f = applyAttempt(lp, lesson, { ...ok, met: false }, '2026-03-02', false);
    expect([f.lp.review_index, f.lp.next_review_day]).toEqual([0, '2026-03-03']);
  });
  it('adds days across DST and year ends', () => expect([addDays('2026-03-07', 2), addDays('2026-12-31', 1)]).toEqual(['2026-03-09', '2027-01-01']));
  it('moves the ladder', () => {
    let l = startLadder(80); expect(l.bpm).toBe(52);
    for (let i = 0; i < 3; i++) l = ladderStep(l, 80, { met: true, great: false, sloppy: false });
    expect(l.bpm).toBe(56);
    expect(ladderStep(l, 80, { met: true, great: true, sloppy: false }).bpm).toBe(64);
    l = { bpm: 44, clean: 0, sloppy: 1 }; expect(ladderStep(l, 80, { met: false, great: false, sloppy: true }).bpm).toBe(40);
    expect(ladderStep({ bpm: 78, clean: 2, sloppy: 0 }, 80, { met: true, great: false, sloppy: false }).bpm).toBe(80);
  });
});
describe('content', () => {
  it('has a lesson file for every lesson whose tokens resolve and whose target matches', async () => {
    const cat = await loadCatalog(read);
    const ids: Record<string, Set<string>> = { rudiment: new Set(cat.rudiments.map(x => x.id)), groove: new Set(cat.grooves.map(x => x.id)), fill: new Set(cat.fills.map(x => x.id)), quiz: new Set(cat.quizzes.map(x => x.id)) };
    for (const l of cat.lessons) {
      const md = fs.readFileSync(path.resolve(__dirname, `../../drum-kb/content/${l.id}.md`), 'utf8');
      for (const b of parse(md)) if (b.type === 'token' && b.kind !== 'tool') expect(ids[b.kind]?.has(b.arg), `${l.id} ${b.arg}`).toBe(true);
      for (const a of l.assets.quizzes ?? []) expect(md).toContain(`{{quiz:${a}}}`);
      const c = l.pass_criteria; if ('bpm' in c) expect(md, l.id).toContain(`${c.bpm} BPM`);
      expect(passText(c)).toBeTruthy();
    }
    expect(computeStates(cat.lessons, {})['T.01']).toBe('locked');
  });
  it('builds quizzes with exactly one right choice', async () => {
    const cat = await loadCatalog(read);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 40; n++) for (const q of cat.quizzes) {
      const qs = makeQuiz(cat, q.id, rnd); expect(qs.length).toBe(QUIZ_LENGTH);
      for (const x of qs) { expect(x.choices.filter(c => c === x.answer).length).toBe(1); expect(new Set(x.choices).size).toBe(x.choices.length); }
    }
  });
  it('expands patterns and rudiments', async () => {
    const cat = await loadCatalog(read);
    const g = cat.grooves.find(x => x.id === 'GR_eighth_rock')!;
    expect(patternNotes(g, 2).length).toBe(24);
    expect(patternNotes(g, 2).filter(n => n.voice === 'kick').map(n => n.beat)).toEqual([0, 2, 4, 6]);
    expect(strokes('lR >L').map(s => s.hand + s.accent)).toEqual(['Rfalse', 'Ltrue']);
    expect(rudimentNotes(cat.rudiments[0], 1).length).toBe(16);
  });
});
