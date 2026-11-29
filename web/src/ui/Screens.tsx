import { useEffect, useState } from 'preact/hooks';
import { lessonMaterial, passText, type Catalog, type Lesson } from '../catalog';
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

function LessonDetail({ cat, lesson }: { cat: Catalog; lesson: Lesson }) {
  const material = lessonMaterial(cat, lesson);
  return (
    <article class="card">
      <h2><span class="lid">{lesson.id}</span> {lesson.title}</h2>
      <h3>Pass target</h3>
      <p>{passText(lesson.pass_criteria)}</p>
      {material.length ? <><h3>Material</h3><ul>{material.map(m => <li>{m}</li>)}</ul></> : null}
      {lesson.prereqs.length ? <><h3>Comes after</h3><p>{lesson.prereqs.map((p, i) => <>{i ? ', ' : ''}<a href={`#/lesson/${p}`}>{p}</a></>)}</p></> : null}
      <p class="muted">Lesson text and attempts aren't built yet (M3 onward).</p>
    </article>
  );
}

export function Path({ cat, selected }: { cat: Catalog; selected?: string }) {
  const lesson = cat.lessons.find(l => l.id === selected);
  return (
    <div class={'page path' + (lesson ? ' has-sel' : '')}>
      <div class="pathlist">
        <h1>Path</h1>
        {[...cat.tracks].sort((a, b) => a.order - b.order).map(t => (
          <section class="card">
            <h2>{t.name}</h2>
            <ul class="list">
              {cat.lessons.filter(l => l.track === t.id).map(l => (
                <li class={l.id === selected ? 'sel' : ''}><a href={`#/lesson/${l.id}`} data-lesson={l.id}><span class="lid">{l.id}</span> {l.title}</a></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div class="pathdetail">
        {lesson ? <><a class="back-narrow" href="#/path">← All lessons</a><LessonDetail cat={cat} lesson={lesson} /></>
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

export function Tools() {
  return (
    <div class="page">
      <h1>Tools</h1>
      <div class="card"><p>The metronome, pad mapping and calibration arrive in M2.</p></div>
      <div class="card"><h2>Kit and pad test</h2><p><a href="./m0/">Open the test page</a> <span class="muted">(needs a connection)</span></p></div>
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
