import { useState } from 'preact/hooks';
import type { Catalog, Lesson } from '../catalog';
import { makeQuiz, type Question } from '../quiz';
import { recordAttempt } from '../progressStore';
import { EVENT_TEXT } from '../progress';
import { Grid } from './Grid';

/** `counts`: whether finishing records an attempt (the lesson must be open). */
export function Quiz({ cat, id, lesson, counts }: { cat: Catalog; id: string; lesson: Lesson; counts: boolean }) {
  const [qs, setQs] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const start = () => { setQs(makeQuiz(cat, id)); setI(0); setRight(0); setChosen(null); setMessage(''); };
  const need = lesson.pass_criteria.type === 'quiz' ? lesson.pass_criteria.score : 0.9;
  if (!qs) return <div class="card inset"><button class="primary" onClick={start}>Start quiz</button>{counts ? null : <p class="muted">Practice only until this lesson is open.</p>}</div>;
  if (i >= qs.length) {
    const score = right / qs.length;
    return <div class="card inset quiz"><p class="qprompt">{right} of {qs.length} right</p><p>{score >= need ? 'That meets the target.' : `The target is ${Math.round(need * 100)}%.`}</p>{message ? <p class="okText">{message}</p> : null}<button onClick={start}>Again</button></div>;
  }
  const q = qs[i];
  const answer = (c: string) => { if (chosen !== null) return; setChosen(c); if (c === q.answer) setRight(right + 1); };
  const next = () => {
    setChosen(null); setI(i + 1);
    if (i + 1 === qs.length && counts) {
      const score = right / qs.length;
      void recordAttempt(lesson, { met: score >= need, atTarget: true, great: score === 1, score, mode: 'auto' }, { correct: right, total: qs.length }).then(e => setMessage(EVENT_TEXT[e]));
    }
  };
  return (
    <div class="card inset quiz">
      <small>Question {i + 1} of {qs.length}</small>
      <p class="qprompt">{q.prompt}</p>
      {q.grid ? <Grid p={q.grid.pattern} highlight={q.grid.highlight} /> : null}
      <div class="choices">{q.choices.map(c => <button data-right={c === q.answer ? '1' : undefined} class={chosen === null ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : ''} onClick={() => answer(c)}>{c}</button>)}</div>
      {chosen !== null ? <button class="primary" onClick={next}>{i + 1 === qs.length ? 'Finish' : 'Next'}</button> : null}
    </div>
  );
}
