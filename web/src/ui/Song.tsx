import { useEffect, useState } from 'preact/hooks';
import type { Catalog, Song } from '../catalog';
import { defaultForm, totalBars, cueAt, type Form, type Part } from '../songform';
import { run, startRun, cancelRun, busy } from '../grading/run';
import { click } from '../audio/engine';
import { beatsPerBar, METERS } from '../audio/beats';
import { useStore, saveFailed } from '../store';
import * as db from '../db';
import { PatternBlock } from './Grid';
import { Stepper } from './Tools';

/** The player's saved arrangement for a song, else the default one. */
export function useForm(song: Song): [Form | null, (f: Form) => void, () => void] {
  // Kept with its song id, so a newly picked song never shows (or plays) the previous one's form.
  const [held, setForm] = useState<{ id: string; f: Form } | null>(null);
  useEffect(() => { const id = song.id, got = (f: Form) => setForm({ id, f }); db.get<{ v: Form }>('kv', `form:${id}`).then(r => got(r?.v ?? defaultForm(song))).catch(() => got(defaultForm(song))); }, [song.id]);
  const save = (f: Form) => { setForm({ id: song.id, f }); db.put('kv', { key: `form:${song.id}`, v: f }).catch(saveFailed); };
  return [held?.id === song.id ? held.f : null, save, () => save(defaultForm(song))];
}
/** Extra clicks that warn of a section change: the last bar before it gets an off-beat double. */
export function cueClicks(form: Form) {
  return (t0: number, beat: number) => {
    const out = [], bpb = beatsPerBar(form.meter); let bar = 0;
    for (const p of form.parts.slice(0, -1)) { bar += p.bars; const t = t0 + ((bar - 1) * bpb + bpb - 0.5) * beat; out.push({ t, play: () => click(t, 0) }); }
    return out;
  };
}

export function SongView({ cat, song }: { cat: Catalog; song: Song }) {
  const [form, save, reset] = useForm(song);
  const [editing, setEditing] = useState(false);
  const r = useStore(run), mine = r.owner === `song/${song.id}`, running = mine && busy();
  if (!form) return <p class="muted">Loading…</p>;
  const cue = running && r.phase === 'playing' ? cueAt(form, r.bar) : null;
  const set = (i: number, p: Partial<Part>) => save({ ...form, parts: form.parts.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const move = (i: number, d: number) => { const parts = [...form.parts], [x] = parts.splice(i, 1); parts.splice(i + d, 0, x); save({ ...form, parts }); };
  const grooveIds = [...new Set(form.parts.map(p => p.groove).filter((g): g is string => !!g))];
  return (
    <div class="page song">
      <a class="back" href="#/songs">← All songs</a>
      <h1>{song.title}</h1>
      <p class="muted">{song.artist}{song.ccli ? ` · CCLI ${song.ccli}` : ''} · {song.bpm ? `${song.bpm} BPM` : 'tempo unknown'} · {song.meter ?? 'meter unknown'}{song.songselect ? <> · <a href={song.songselect} target="_blank" rel="noopener">SongSelect</a></> : null}</p>
      <div class="card">
        {running ? <>
          <p class="qprompt">{cue ? cue.part.name : `Count in: ${r.count}`}</p>
          <p class="live">{cue ? (cue.next ? `${cue.next.name} in ${cue.left} bar${cue.left > 1 ? 's' : ''}` : `Ends in ${cue.left} bar${cue.left > 1 ? 's' : ''}`) : `First: ${form.parts[0].name}`}</p>
          <button class="wide" onClick={() => cancelRun()}>Stop</button>
        </> : <>
          <Stepper label="BPM" value={form.bpm} step={1} onChange={bpm => save({ ...form, bpm })} />
          {song.meter ? null : <div class="row center">{METERS.map(x => <button class={'small' + (form.meter === x ? ' sel' : '')} onClick={() => save({ ...form, meter: x })}>{x}</button>)}</div>}
          <button class="primary wide" disabled={!form.parts.length} onClick={() => void startRun({ owner: `song/${song.id}`, source: 'tap', bpm: form.bpm, meter: form.meter, bars: totalBars(form), slot: 1, extra: cueClicks(form), done: () => {} })}>Play along ({totalBars(form)} bars)</button>
          {mine && r.phase === 'done' ? <p class="okText">Finished the whole form.</p> : null}
          {mine && r.error ? <p class="error">{r.error}</p> : null}
        </>}
      </div>
      <div class="card">
        <div class="row between"><h2>Form</h2><button class="small" disabled={running} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></div>
        <p class="muted">Section lengths start at 8 bars: set them to match how your band plays it. Energy and grooves are {song.reviewed ? 'notes for this song' : 'general starting ideas, not the recorded part'}.</p>
        <ol class="form">
          {form.parts.map((p, i) => (
            <li class={cue?.index === i ? 'now' : ''}>
              <span><b>{p.name}</b><small>{p.bars} bar{p.bars > 1 ? 's' : ''}{p.energy ? ` · energy ${p.energy}/10` : ''}{p.groove ? ` · ${cat.grooves.find(g => g.id === p.groove)?.name}` : ''}</small></span>
              {editing && !running ? <span class="row">
                <button class="small" aria-label={`${p.name} fewer bars`} onClick={() => set(i, { bars: Math.max(1, p.bars - 1) })}>−</button>
                <button class="small" aria-label={`${p.name} more bars`} onClick={() => set(i, { bars: Math.min(64, p.bars + 1) })}>+</button>
                <button class="small" aria-label={`Move ${p.name} up`} disabled={!i} onClick={() => move(i, -1)}>↑</button>
                <button class="small" aria-label={`Repeat ${p.name}`} onClick={() => save({ ...form, parts: [...form.parts.slice(0, i + 1), { ...p }, ...form.parts.slice(i + 1)] })}>Copy</button>
                <button class="small" aria-label={`Remove ${p.name}`} disabled={form.parts.length < 2} onClick={() => save({ ...form, parts: form.parts.filter((_, k) => k !== i) })}>✕</button>
              </span> : null}
            </li>
          ))}
        </ol>
        {editing ? <button class="small" onClick={reset}>Reset form</button> : null}
      </div>
      <div class="card"><h2>Practice for this song</h2><ul class="list">{song.practice_for.map(id => <li><a href={`#/lesson/${id}`}><span class="lid">{id}</span> {cat.lessons.find(l => l.id === id)?.title}</a></li>)}</ul></div>
      {grooveIds.length ? <div class="card"><h2>Suggested grooves</h2>{grooveIds.map(id => { const g = cat.grooves.find(x => x.id === id); return g ? <PatternBlock p={g} /> : null; })}</div> : null}
    </div>
  );
}
