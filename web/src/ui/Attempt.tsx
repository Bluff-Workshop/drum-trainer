import { useEffect, useState } from 'preact/hooks';
import type { Catalog, Lesson } from '../catalog';
import { useStore, persisted } from '../store';
import { run, startRun, cancelRun, busy } from '../grading/run';
import { lessonRun } from '../grading/material';
import { grade, judge, type Expected, type Grade, type GradeKind, type Verdict } from '../grading/grade';
import { bands } from '../grading/calrun';
import { progress, ladderFor, recordAttempt } from '../progressStore';
import { EVENT_TEXT, type Event } from '../progress';
import { VOICE_NAMES } from '../names';
import { SIM } from '../env';
import { Grid } from './Grid';

const inputPref = persisted<'midi' | 'mic'>('dt_input', 'midi');
interface Outcome { grade: Grade; verdict: Verdict; bpm: number; target: number; source: 'midi' | 'mic'; ladder: boolean; hits: number }
export const offsetWords = (ms: number) => (Math.abs(ms) < 8 ? 'on it' : `${Math.round(Math.abs(ms))} ms ${ms < 0 ? 'early' : 'late'}`);

export function Result({ g, voices }: { g: Grade; voices: boolean }) {
  return (
    <>
      <p>{g.matched} of {g.expected} notes{g.extras ? `, ${g.extras} extra` : ''}. Average error {Math.round(g.meanAbsMs)} ms. {Math.abs(g.meanMs) < 8 ? 'Centred on the click.' : `You leaned ${offsetWords(g.meanMs)}.`}</p>
      {voices ? <table><thead><tr><th>Voice</th><th>Notes</th><th>Extra</th><th>Timing</th></tr></thead><tbody>{Object.entries(g.voices).map(([v, s]) => <tr><td>{VOICE_NAMES[v] ?? v}</td><td>{s.matched}/{s.expected}</td><td>{s.extras}</td><td>{s.matched ? offsetWords(s.meanMs) : '–'}</td></tr>)}</tbody></table> : null}
    </>
  );
}

export function Attempt({ cat, lesson }: { cat: Catalog; lesson: Lesson }) {
  const r = useStore(run);
  const c = lesson.pass_criteria as Extract<Lesson['pass_criteria'], { bpm: number }>;
  const m = lessonRun(cat, lesson)!;
  const padOk = c.type === 'timing' || c.type === 'gap_click';
  const [source, setSource] = useState<'midi' | 'mic'>(padOk ? inputPref.get() : 'midi');
  useStore(progress);
  const ladder = ladderFor(lesson)!.bpm;
  const passed = progress.get().lp[lesson.id]?.state === 'passed';
  const [choice, setChoice] = useState<number | null>(null);
  const bpm = choice ?? (passed ? c.bpm : ladder);
  const [out, setOut] = useState<Outcome | null>(null);
  const [note, setNote] = useState('');
  const mine = r.owner === lesson.id, running = mine && busy();
  useEffect(() => () => { if (run.get().owner === lesson.id && !location.hash.includes(lesson.id)) cancelRun(); }, []);

  const save = (o: Outcome) => {
    const assisted = o.source === 'mic';
    setNote('Saving…'); // also hides the confirm buttons, so one result can't be counted twice
    void recordAttempt(lesson, { met: o.verdict.met, atTarget: o.bpm >= o.target, great: !assisted && o.verdict.great, score: o.verdict.score, mode: assisted ? 'assisted' : 'auto' },
      { bpm: o.bpm, source: o.source, matched: o.grade.matched, expected: o.grade.expected, extras: o.grade.extras, mean_ms: Math.round(o.grade.meanMs), mean_abs_ms: Math.round(o.grade.meanAbsMs) },
      o.ladder ? o.verdict : undefined).then((e: Event) => { setNote(EVENT_TEXT[e] || 'Saved.'); setChoice(null); });
  };
  const start = () => {
    setOut(null); setNote('');
    const src = source, kind = c.type as GradeKind;
    const hand = new Set(src === 'mic' ? ['pad'] : Object.entries(cat.voices).filter(([, v]) => v.limb === 'hand').map(([k]) => k));
    const opts = (beat: number) => ({ window: (m.slot * beat) / 2, bands: bands.get(), handVoices: hand });
    const expected = (t0: number, beat: number): Expected[] => m.notes.map(n => ({ t: t0 + n.beat * beat, voice: n.voice, level: n.level, alt: n.alt }));
    const atLadder = bpm === ladder;
    void startRun({
      owner: lesson.id, source: src, bpm, meter: m.meter, bars: m.bars, gap: m.gap, slot: m.slot,
      live: (hits, _now, t0, beat) => {
        const g = grade(kind, expected(t0, beat), hits, opts(beat)), i = hits.length - 1, hit = g.matches.find(x => x.hit === i);
        if (!hit) return g.extraHits.includes(i) ? `Extra: ${VOICE_NAMES[hits[i].voice]}` : '';
        const level = kind === 'dynamics' ? (hit.levelOk ? ', right level' : ', wrong level') : '';
        return `${kind === 'timing' || kind === 'gap_click' ? '' : VOICE_NAMES[hits[i].voice] + ' '}${offsetWords(hit.ms)}${level}`;
      },
      done: (hits, t0, beat) => {
        const g = grade(kind, expected(t0, beat), hits, opts(beat));
        const o: Outcome = { grade: g, verdict: judge(c, g), bpm, target: c.bpm, source: src, ladder: atLadder, hits: g.matched + g.extras };
        setOut(o);
        if (!o.hits) setNote('No hits came in, so nothing was saved.');
        else if (src === 'midi') save(o);
      },
    });
    if (SIM) (window as any).__dtNotes = m.notes;
  };
  const per = m.grid.bars, slotNow = r.slot + (r.bar % per) * Math.round(m.grid.lanes[Object.keys(m.grid.lanes)[0]].length / per);
  return (
    <div class="runner">
      <p>{m.says}</p>
      {running ? <>
        <div class="runtop">
          <p class="qprompt" aria-live="polite">{r.phase === 'starting' ? 'Getting ready…' : r.phase === 'countin' ? `Count in: ${r.count}` : `Bar ${r.bar + 1} of ${m.bars}${m.gap && r.bar % (m.gap.on + m.gap.off) >= m.gap.on ? ' · silent' : ''}`}</p>
          <Grid p={m.grid} playhead={r.phase === 'playing' ? slotNow : undefined} />
        </div>
        <div class="runbottom"><p class="live" aria-live="off">{r.live || ' '}</p><button class="wide" onClick={() => cancelRun('Stopped. Nothing was saved.')}>Stop</button></div>
      </> : <>
        {padOk ? <div class="row"><button class={'small' + (source === 'midi' ? ' sel' : '')} onClick={() => { setSource('midi'); inputPref.set('midi'); }}>E-kit</button><button class={'small' + (source === 'mic' ? ' sel' : '')} onClick={() => { setSource('mic'); inputPref.set('mic'); }}>Practice pad</button></div> : <p class="muted">Graded on the e-kit only: the pad mic can't tell drums or levels apart.</p>}
        {source === 'mic' ? <p class="muted">Pad grading hasn't been proven on your phone yet, so you decide whether each result counts. Wear headphones.</p> : null}
        <div class="row">
          <button class="primary" onClick={start}>Start at {bpm} BPM</button>
          {bpm !== c.bpm ? <button onClick={() => setChoice(c.bpm)}>Target {c.bpm}</button> : null}
          {bpm !== ladder && !passed ? <button onClick={() => setChoice(null)}>Ladder {ladder}</button> : null}
        </div>
        {bpm < c.bpm ? <p class="muted">Building up: a pass counts at {c.bpm} BPM.</p> : null}
        {mine && r.error ? <p class="error">{r.error} <a href="#/tools">Tools</a></p> : null}
        {out ? <div class="card inset result">
          <p class="qprompt">{out.verdict.met ? (out.bpm >= out.target ? 'Target met' : `Clean at ${out.bpm} BPM`) : 'Not yet'}</p>
          <Result g={out.grade} voices={c.type !== 'timing' && c.type !== 'gap_click'} />
          {c.type === 'dynamics' ? <p>{Math.floor(out.grade.levelRatio * 100)}% of graded hits at the right level.</p> : null}
          {out.verdict.reasons.map(x => <p class="muted">{x}</p>)}
          {out.source === 'mic' && out.hits && !note ? <div class="row"><button class="primary" onClick={() => save(out)}>Sounds right, count it</button><button onClick={() => { setOut(null); }}>Discard</button></div> : null}
          {note ? <p class="okText">{note}</p> : null}
        </div> : null}
      </>}
    </div>
  );
}
