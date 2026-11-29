import { useState } from 'preact/hooks';
import type { Catalog } from '../catalog';
import { LessonView, STATE_TEXT } from './Lesson';
import { computeStates } from '../progress';
import { progress } from '../progressStore';
import { useStore } from '../store';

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
          {songs.map(s => <li><a href={`#/song/${s.id}`}><b>{s.title}</b><small>{s.artist} · {s.bpm ? `${s.bpm} BPM` : 'tempo unknown'}{s.meter ? ` · ${s.meter}` : ''}</small></a></li>)}
        </ul>
        {songs.length ? null : <p class="muted">No songs match.</p>}
      </div>
    </div>
  );
}

