import { useEffect, useState } from 'preact/hooks';
import type { Catalog } from '../catalog';
import { computeStates, dayOf, isReviewDue } from '../progress';
import { progress, doneToday } from '../progressStore';
import { useStore, persisted } from '../store';
import { buildQueue, songOfWeek, songPool, streak, type Routine } from '../practice';
import { metro, setMetro, startMetronome, stopMetronome } from '../audio/engine';

const routinePref = persisted<Routine>('dt_routine', '10');
/** The current time, refreshed so the queue and song roll over while the app stays open. */
export function useNow(): Date {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const f = () => setNow(new Date()); const t = setInterval(f, 30000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); }; }, []);
  return now;
}
export function Today({ cat }: { cat: Catalog }) {
  const p = useStore(progress), m = useStore(metro), now = useNow(), day = dayOf(now);
  const [routine, setRoutine] = useState<Routine>(routinePref.get());
  const states = computeStates(cat.lessons, p.lp);
  const song = cat.songs.find(s => s.id === songOfWeek(songPool(cat.songs), now)) ?? null;
  if (!p.ready) return <div class="page"><h1>Today</h1><p class="muted">Loading your progress…</p></div>;
  const items = buildQueue(cat, p.lp, states, day, routine, song), done = doneToday();
  const due = cat.lessons.filter(l => isReviewDue(p.lp[l.id], day)).length, days = streak(p.days, day);
  const open = (lessonId: string) => { if (routine === 'pad') { try { localStorage.setItem('dt_input', '"mic"'); } catch { /* preference only */ } } location.hash = `#/lesson/${lessonId}`; };
  return (
    <div class="page">
      <h1>Today</h1>
      <p class="muted">{days ? `${days}-day streak` : 'No streak yet'}{due ? ` · ${due} review${due > 1 ? 's' : ''} due` : ''}</p>
      <div class="two">
        <div class="card">
          <div class="row">{([['10', '10 min'], ['20', '20 min'], ['pad', 'Pad only']] as const).map(([v, label]) => <button class={'small' + (routine === v ? ' sel' : '')} aria-pressed={routine === v} onClick={() => { setRoutine(v); routinePref.set(v); }}>{label}</button>)}</div>
          <ol class="queue">
            {items.map(it => (
              <li data-kind={it.kind}>
                <span><b>{it.title}</b><small>{it.why} · {it.minutes} min</small></span>
                {it.kind === 'warmup' ? <button class="small" onClick={() => { if (m.running) stopMetronome(); else { setMetro({ bpm: 70, meter: '4/4', gap: null }); startMetronome(); } }}>{m.running ? 'Stop click' : 'Start click'}</button>
                  : it.kind === 'song' ? <a class="btn small" href={`#/song/${it.songId}`}>Open</a>
                  : <button class="small" onClick={() => open(it.lessonId!)}>Open</button>}
              </li>
            ))}
          </ol>
          {done.length ? <p class="okText">Done today: {done.map((id, i) => <>{i ? ', ' : ''}<a href={`#/lesson/${id}`}>{id}</a></>)}</p> : null}
          {items.length === 1 ? <p class="muted">{routine === 'pad' ? 'No pad lessons are open right now. They start after F.02.' : 'Nothing new is due. Play a song or an Arcade round.'}</p> : null}
        </div>
        {song ? <div class="card"><h2>Song of the week</h2><p><a href={`#/song/${song.id}`}><b>{song.title}</b></a><br /><small>{song.artist} · {song.bpm ? `${song.bpm} BPM` : 'tempo unknown'}{song.meter ? ` · ${song.meter}` : ''}</small></p><p class="muted">Changes every Monday.</p></div> : null}
      </div>
    </div>
  );
}
