import type { Catalog, Lesson } from '../catalog';
import { passText } from '../catalog';
import { computeStates, dayOf, isReviewDue, EVENT_TEXT, type State } from '../progress';
import { progress, recordAttempt, doneToday } from '../progressStore';
import { useStore } from '../store';
import { useState } from 'preact/hooks';
import { Content } from './Content';
import { Attempt } from './Attempt';

export const STATE_TEXT: Record<State, string> = { locked: 'Locked', available: 'Open', in_progress: 'In progress', passed: 'Passed' };

function SelfCheck({ lesson }: { lesson: Lesson }) {
  const [msg, setMsg] = useState('');
  const done = doneToday().includes(lesson.id);
  return <><button class="primary" disabled={done} onClick={() => void recordAttempt(lesson, { met: true, atTarget: true, score: 1, mode: 'self' }).then(e => setMsg(EVENT_TEXT[e] || 'Saved.'))}>{done ? 'Marked today' : 'Mark done'}</button>{msg ? <p class="okText" aria-live="polite">{msg}</p> : null}</>;
}
export function LessonView({ cat, lesson }: { cat: Catalog; lesson: Lesson }) {
  const p = useStore(progress);
  const states = computeStates(cat.lessons, p.lp), state = states[lesson.id], lp = p.lp[lesson.id], open = p.ready && state !== 'locked';
  const waiting = cat.lessons.filter(l => lesson.prereqs.includes(l.id) && !p.lp[l.id]?.first_pass_day);
  return (
    <article class="card">
      <h2><span class="lid">{lesson.id}</span> {lesson.title} <span class={`badge b-${state}`}>{isReviewDue(lp, dayOf()) ? 'Review due' : STATE_TEXT[state]}</span></h2>
      <div class="card inset">
        <h3>Pass target</h3><p>{passText(lesson.pass_criteria)}</p>
        {lp?.first_pass_day && lp.state !== 'passed' ? <p class="muted">Passed once. Pass again on another day.</p> : null}
        {lp?.next_review_day ? <p class="muted">Next review: {lp.next_review_day}</p> : null}
        {!open ? <p>Locked. First pass: {waiting.map((l, i) => <>{i ? ', ' : ''}<a href={`#/lesson/${l.id}`}>{l.id} {l.title}</a></>)}</p>
          : lesson.pass_criteria.type === 'self_check' ? <SelfCheck key={lesson.id} lesson={lesson} />
          : lesson.pass_criteria.type === 'quiz' ? <p class="muted">Take the quiz below.</p>
          : <Attempt key={lesson.id} cat={cat} lesson={lesson} />}
      </div>
      <Content cat={cat} lesson={lesson} open={open} />
    </article>
  );
}
