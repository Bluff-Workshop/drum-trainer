// Quiz questions generated from the catalog (pure; `rnd` is injectable for tests).
import type { Catalog, Pattern } from './catalog';
import { countNames, slotsPerBar } from './audio/beats';
import { VOICE_NAMES } from './names';

export interface Question { key: string; prompt: string; choices: string[]; answer: string; grid?: { pattern: Pattern; highlight?: number } }
export const QUIZ_LENGTH = 10;
type Rnd = () => number;
const pick = <T,>(xs: T[], r: Rnd) => xs[Math.floor(r() * xs.length)];
function shuffle<T>(xs: T[], r: Rnd): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const options = (answer: string, others: string[], r: Rnd) => shuffle([answer, ...shuffle([...new Set(others)].filter(x => x !== answer), r).slice(0, 3)], r);

/** Bar 1 of a pattern, so a question grid is one bar wide. */
const firstBar = (p: Pattern): Pattern => ({ ...p, bars: 1, lanes: Object.fromEntries(Object.entries(p.lanes).map(([v, s]) => [v, s.slice(0, slotsPerBar(p.meter, p.subdivision))])) });

function reading(cat: Catalog, r: Rnd): Question {
  const p = firstBar(pick([...cat.grooves, ...cat.fills], r)), names = countNames(p.meter, p.subdivision);
  const voices = Object.keys(p.lanes).filter(v => /[xXg]/.test(p.lanes[v]));
  const v = pick(voices, r);
  if (r() < 0.25) {
    const [sym, answer] = pick([['x', 'A normal hit'], ['X', 'An accent'], ['g', 'A ghost note'], ['.', 'A rest']] as const, r);
    return { key: `sym:${sym}`, prompt: `What does “${sym}” mean in a grid?`, answer, choices: options(answer, ['A normal hit', 'An accent', 'A ghost note', 'A rest'], r) };
  }
  const slots = [...p.lanes[v]].map((c, i) => (c === '.' ? '' : names[i])).filter(Boolean);
  const say = (xs: string[]) => xs.join(', ');
  const answer = say(slots);
  const wrong = [1, 2, 3, -1].map(d => say(names.filter((_, i) => p.lanes[v][(i - d + names.length) % names.length] !== '.'))).concat(say(names.filter((_, i) => i % 2 === 0)), say(names.filter((_, i) => i % 4 === 0)));
  return { key: `read:${p.id}:${v}`, prompt: `On which counts does the ${VOICE_NAMES[v].toLowerCase()} play?`, answer, choices: options(answer, wrong, r), grid: { pattern: p } };
}
function counting(r: Rnd): Question {
  const [meter, sub] = pick([['4/4', 8], ['4/4', 16], ['4/4', 12], ['3/4', 8], ['6/8', 8]] as [string, number][], r);
  const names = countNames(meter, sub), i = Math.floor(r() * names.length), answer = names[i];
  const pattern: Pattern = { id: 'q', name: `${meter}, ${sub === 12 ? 'triplets' : `1/${sub} notes`}`, meter, subdivision: sub, bars: 1, bpm: 80, lanes: { snare: names.map((_, k) => (k === i ? 'x' : '.')).join('') } };
  return { key: `count:${meter}:${sub}:${i}`, prompt: `${pattern.name}: which count is highlighted?`, answer, choices: options(answer, names, r), grid: { pattern, highlight: i } };
}
export const DYNAMICS: [string, string, number][] = [
  ['Intro', 'Nothing, swells or light hats', 2], ['Verse 1', 'Kick and rim or floor tom pulse, very light', 2], ['Pre-chorus', 'Building: add snare or open the hats', 5],
  ['Chorus', 'Full backbeat on ride or open hats, crash on one', 8], ['Verse 2', 'Closed hats with a simpler kick', 4], ['Bridge', 'Start sparse, build by volume and then density', 6], ['Tag', 'Drop out in layers, cymbal swell', 3],
];
function dynamics(r: Rnd): Question {
  const [section, answer] = pick(DYNAMICS, r);
  return { key: `dyn:${section}`, prompt: `Typical arrangement: what should the kit do in the ${section.toLowerCase()}?`, answer, choices: options(answer, DYNAMICS.map(d => d[1]), r) };
}
export function makeQuiz(cat: Catalog, quizId: string, r: Rnd = Math.random): Question[] {
  const make = quizId === 'Q_voices' ? () => reading(cat, r) : quizId === 'Q_counting' ? () => counting(r) : () => dynamics(r);
  const out: Question[] = [];
  for (let tries = 0; out.length < QUIZ_LENGTH && tries < 500; tries++) {
    const q = make();
    // avoid repeats while there are enough distinct questions
    if (q.choices.length > 1 && (tries > 200 || !out.some(o => o.key === q.key))) out.push(q);
  }
  return out;
}
