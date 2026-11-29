import { useEffect, useState } from 'preact/hooks';
import type { Catalog } from '../catalog';
import { LessonView, STATE_TEXT } from './Lesson';
import { computeStates } from '../progress';
import { progress } from '../progressStore';
import { useStore } from '../store';
import { getThemePref, setThemePref, type ThemePref } from '../theme';

export function Today({ cat }: { cat: Catalog }) {
  const first = cat.lessons[0];
  return (
    <div class="page">
      <h1>Today</h1>
      <div class="card">
        <h2>Start here</h2>
        <p><a href={`#/lesson/${first.id}`}>{first.id} {first.title}</a></p>
        <p class="muted">The daily practice queue and reviews arrive in M5. For now, browse the {cat.lessons.length} lessons on the Path.</p>
      </div>
    </div>
  );
}

export function Path({ cat, selected }: { cat: Catalog; selected?: string }) {
  const lesson = cat.lessons.find(l => l.id === selected);
  const states = computeStates(cat.lessons, useStore(progress).lp);
  return (
    <div class={'page path' + (lesson ? ' has-sel' : '')}>
      <div class="pathlist">
        <h1>Path</h1>
        {[...cat.tracks].sort((a, b) => a.order - b.order).map(t => (
          <section class="card">
            <h2>{t.name}</h2>
            <ul class="list">
              {cat.lessons.filter(l => l.track === t.id).map(l => (
                <li class={`st-${states[l.id]}` + (l.id === selected ? ' sel' : '')}><a href={`#/lesson/${l.id}`} data-lesson={l.id}><i class="sticon" aria-label={STATE_TEXT[states[l.id]]}>{{ locked: '🔒', available: '○', in_progress: '◐', passed: '✓' }[states[l.id]]}</i><span class="lid">{l.id}</span> {l.title}</a></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div class="pathdetail">
        {lesson ? <><a class="back-narrow" href="#/path">← All lessons</a><LessonView key={lesson.id} cat={cat} lesson={lesson} /></>
          : <p class="muted hint">{selected ? `No lesson called ${selected}.` : 'Pick a lesson.'}</p>}
      </div>
    </div>
  );
}

export function Songs({ cat }: { cat: Catalog }) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const songs = cat.songs
    .filter(s => `${s.title} ${s.artist} ${s.ccli ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => a.title.localeCompare(b.title));
  return (
    <div class="page">
      <h1>Songs</h1>
      <input type="search" placeholder="Title, artist or CCLI" aria-label="Search songs" value={q} onInput={e => setQ(e.currentTarget.value)} />
      <div class="card">
        <ul class="list">
          {songs.map(s => <li><span><b>{s.title}</b><small>{s.artist} · {s.bpm ? `${s.bpm} BPM` : 'tempo unknown'}{s.meter ? ` · ${s.meter}` : ''}</small></span></li>)}
        </ul>
        {songs.length ? null : <p class="muted">No songs match.</p>}
      </div>
      <p class="muted">Song views with sections and a click arrive in M8.</p>
    </div>
  );
}

export function Progress() {
  return <div class="page"><h1>Progress</h1><div class="card"><p>Nothing to show yet. Progress tracking starts in M3.</p></div></div>;
}

export function Settings() {
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setKept).catch(() => {}); }, []);
  const choose = (p: ThemePref) => { setThemePref(p); setTheme(p); };
  return (
    <div class="page">
      <h1>Settings</h1>
      <div class="card">
        <h2>Appearance</h2>
        <div class="row">
          {([['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match phone']] as const).map(([v, label]) =>
            <button class={theme === v ? 'sel' : ''} aria-pressed={theme === v} onClick={() => choose(v)}>{label}</button>)}
        </div>
      </div>
      <div class="card">
        <h2>Saving</h2>
        <p>{kept === null ? 'Storage status unavailable.' : kept ? 'Chrome will keep this app’s data on this phone.' : 'Chrome hasn’t marked this app’s data as permanent yet. Installing to the home screen usually helps.'}</p>
      </div>
      <div class="card"><h2>About</h2><p><a href="./licenses.txt">Open-source licences</a></p></div>
    </div>
  );
}
