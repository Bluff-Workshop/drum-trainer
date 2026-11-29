import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalog } from '../src/catalog';
import { computeStates, applyAttempt, type LessonProgress } from '../src/progress';
import { buildQueue, songOfWeek, songPool, songWeekStart, streak, weeklyMinutes, padGradable } from '../src/practice';
import { defaultForm, cueAt, totalBars } from '../src/songform';
import { parseBackup } from '../src/backup';

const read = async (n: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../public/catalog/${n}.json`), 'utf8'));
const done = (id: string, over: Partial<LessonProgress> = {}): LessonProgress => ({ lesson_id: id, state: 'passed', first_pass_day: '2026-01-01', review_index: 0, mastered: false, updated_at: 0, ...over });

describe('today queue', () => {
  it('starts a new player on the foundation lessons', async () => {
    const cat = await loadCatalog(read), states = computeStates(cat.lessons, {});
    const q = buildQueue(cat, {}, states, '2026-03-01', '20', cat.songs[0]);
    expect(q.map(i => i.kind)).toEqual(['warmup', 'lesson', 'lesson', 'song']);
    expect(q[1].lessonId).toBe('F.01');
    expect(q.reduce((s, i) => s + i.minutes, 0)).toBe(20);
    expect(buildQueue(cat, {}, states, '2026-03-01', 'pad', null).length).toBe(1);
  });
  it('puts the oldest due review first and respects routine limits', async () => {
    const cat = await loadCatalog(read);
    const lp = Object.fromEntries(['F.01', 'F.02'].map(i => [i, done(i)]));
    Object.assign(lp, { 'T.01': done('T.01', { next_review_day: '2026-02-20' }), 'R.01': done('R.01', { next_review_day: '2026-02-10' }), 'T.02': done('T.02', { next_review_day: '2026-09-01' }) });
    const states = computeStates(cat.lessons, lp);
    const ten = buildQueue(cat, lp, states, '2026-03-01', '10', null);
    expect(ten.filter(i => i.kind === 'review').map(i => i.lessonId)).toEqual(['R.01']);
    expect(ten.filter(i => i.kind === 'lesson').length).toBe(1);
    for (const i of buildQueue(cat, lp, states, '2026-03-01', 'pad', null)) if (i.lessonId) expect(padGradable(cat.lessons.find(l => l.id === i.lessonId)!)).toBe(true);
  });
  it('leaves out a lesson already passed once today', async () => {
    const cat = await loadCatalog(read), lp = { 'F.01': done('F.01', { state: 'in_progress', first_pass_day: '2026-03-01' }) };
    expect(buildQueue(cat, lp, computeStates(cat.lessons, lp), '2026-03-01', '20', null).map(i => i.lessonId)).not.toContain('F.01');
  });
  it('ignores slow practice during a review', () => {
    const l = { id: 'L', review_days: [1, 3] } as any, lp = done('L', { next_review_day: '2026-03-01' });
    const r = applyAttempt(lp, l, { met: false, atTarget: false, score: 0, mode: 'auto' }, '2026-03-01', false);
    expect([r.event, r.lp.next_review_day]).toEqual(['none', '2026-03-01']);
  });
});
describe('song of the week', () => {
  it('rolls Monday 12:01 am Central', () => {
    expect(songWeekStart(new Date('2026-03-02T06:00:30Z'))).toBe('2026-02-23');
    expect(songWeekStart(new Date('2026-03-02T06:02:00Z'))).toBe('2026-03-02');
  });
  it('gives every song a turn without back-to-back repeats', async () => {
    const pool = songPool((await loadCatalog(read)).songs);
    expect(pool.length).toBeGreaterThan(5);
    const picks = Array.from({ length: pool.length * 3 }, (_, i) => songOfWeek(pool, new Date(Date.UTC(2024, 0, 3 + 7 * i, 12))));
    expect(new Set(picks.slice(0, pool.length)).size).toBe(pool.length);
    picks.slice(1).forEach((p, i) => expect(p).not.toBe(picks[i]));
  });
});
describe('statistics, songs and backup', () => {
  it('counts a streak and weekly minutes', () => {
    const days = { '2026-02-27': 600, '2026-02-28': 0, '2026-02-20': 60 };
    expect([streak(days, '2026-03-01'), streak(days, '2026-03-02')]).toEqual([2, 0]);
    expect(weeklyMinutes(days, '2026-02-28', 2).map(w => w.minutes)).toEqual([1, 10]);
  });
  it('builds a playable form for every song and cues the next section', async () => {
    const cat = await loadCatalog(read);
    for (const s of cat.songs) { const f = defaultForm(s); expect(totalBars(f), s.id).toBeGreaterThan(0); expect(['4/4', '3/4', '6/8']).toContain(f.meter); for (const p of f.parts) if (p.groove) expect(cat.grooves.find(g => g.id === p.groove)?.meter, `${s.id} ${p.name}`).toBe(f.meter); }
    const f = { bpm: 70, meter: '4/4', parts: [{ name: 'A', bars: 2 }, { name: 'B', bars: 4 }] };
    expect(cueAt(f, 1)).toMatchObject({ index: 0, left: 1 }); expect(cueAt(f, 2)?.part.name).toBe('B'); expect(cueAt(f, 6)).toBeNull();
  });
  it('accepts only its own backups', () => {
    expect(() => parseBackup('{"app":"other"}')).toThrow();
    expect(() => parseBackup('{"app":"drum-trainer","version":1,"stores":{"lesson_progress":[{}]}}')).toThrow(/damaged/);
    expect(parseBackup('{"app":"drum-trainer","version":1,"stores":{}}').version).toBe(1);
  });
});
