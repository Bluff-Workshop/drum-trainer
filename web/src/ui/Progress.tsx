import { useEffect, useState } from 'preact/hooks';
import type { Catalog } from '../catalog';
import { dayOf, computeStates } from '../progress';
import { progress, type AttemptRow } from '../progressStore';
import { useStore } from '../store';
import { streak, weeklyMinutes } from '../practice';
import * as db from '../db';

export function Progress({ cat }: { cat: Catalog }) {
  const p = useStore(progress), today = dayOf();
  const [recent, setRecent] = useState<AttemptRow[]>([]);
  useEffect(() => { db.getAll<AttemptRow>('attempt').then(a => setRecent(a.slice(-12).reverse())).catch(() => {}); }, [p.lp]);
  const states = computeStates(cat.lessons, p.lp), weeks = weeklyMinutes(p.days, today), top = Math.max(1, ...weeks.map(w => w.minutes));
  const title = (id: string) => cat.lessons.find(l => l.id === id)?.title ?? id;
  const upcoming = cat.lessons.filter(l => p.lp[l.id]?.next_review_day).sort((a, b) => p.lp[a.id].next_review_day!.localeCompare(p.lp[b.id].next_review_day!)).slice(0, 6);
  const ladders = Object.entries(p.ladders).filter(([id]) => p.lp[id]?.state !== 'passed');
  return (
    <div class="page">
      <h1>Progress</h1>
      <div class="two">
        <div>
          <div class="card"><h2>{streak(p.days, today) ? `${streak(p.days, today)}-day streak` : 'No streak yet'}</h2><p>{Object.keys(p.days).length} days practiced in all.</p></div>
          <div class="card"><h2>Minutes per week</h2><div class="bars">{weeks.map(w => <div><span>{w.minutes}</span><i style={{ height: `${Math.round((w.minutes / top) * 60) + 2}px` }} /><small>{w.from.slice(5)}</small></div>)}</div></div>
          <div class="card"><h2>Lessons by track</h2><ul class="list">{[...cat.tracks].sort((a, b) => a.order - b.order).map(t => { const ls = cat.lessons.filter(l => l.track === t.id), n = ls.filter(l => states[l.id] === 'passed').length; return <li><span class="row between"><span>{t.name}</span><b>{n}/{ls.length}</b></span></li>; })}</ul></div>
        </div>
        <div>
          {upcoming.length ? <div class="card"><h2>Coming reviews</h2><ul class="list">{upcoming.map(l => <li><a href={`#/lesson/${l.id}`}><span class="lid">{l.id}</span> {l.title}<small>{p.lp[l.id].next_review_day}</small></a></li>)}</ul></div> : null}
          {ladders.length ? <div class="card"><h2>Tempo ladders</h2><ul class="list">{ladders.map(([id, l]) => <li><a href={`#/lesson/${id}`}><span class="lid">{id}</span> {title(id)}<small>{l.bpm} BPM</small></a></li>)}</ul></div> : null}
          <div class="card"><h2>Recent attempts</h2>{recent.length ? <ul class="list">{recent.map(a => <li><a href={`#/lesson/${a.lesson_id}`}><span class="lid">{a.lesson_id}</span> {a.met_target && a.at_target_tempo ? 'met' : a.met_target ? 'clean, below tempo' : 'not yet'}<small>{a.day} · {a.grader_mode === 'self' ? 'self-check' : `${Math.floor(a.score * 100)}%${a.grader_mode === 'assisted' ? ', counted by you' : ''}`}</small></a></li>)}</ul> : <p class="muted">Nothing yet.</p>}</div>
        </div>
      </div>
    </div>
  );
}
