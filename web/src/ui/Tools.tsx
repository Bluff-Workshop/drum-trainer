import { useEffect, useState } from 'preact/hooks';
import type { Catalog } from '../catalog';
import { useStore } from '../store';
import { metro, setMetro, startMetronome, stopMetronome, tapTempo, volume, mic, openMic, closeMic, micThreshold, setMicThreshold, drum, audioContext } from '../audio/engine';
import { METERS, beatsPerBar, type Meter } from '../audio/beats';
import { midi, connectMidi, setLearning, resetMap } from '../midi/midi';
import { onHit } from '../hits';
import { VOICE_NAMES } from '../names';
import { Grid } from './Grid';
import { playing, playNotes, stopPlayback } from '../playback';
import { patternNotes } from '../grading/pattern';
import { calibrate, calState, cancelCalibration, loadCalibration, bands } from '../grading/calrun';
import { bandsFrom, DEFAULT_BANDS, posture, type Calibration } from '../grading/calibrate';

export function Stepper({ label, value, step = 2, min = 30, max = 250, onChange }: { label: string; value: number; step?: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return <div class="row center stepper"><button class="round" aria-label={`${label} down`} onClick={() => onChange(clamp(value - step))}>−</button><div class="big"><b>{value}</b><span>{label}</span></div><button class="round" aria-label={`${label} up`} onClick={() => onChange(clamp(value + step))}>+</button></div>;
}
function Pick<T extends string | number>({ options, value, onPick }: { options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return <div class="row center">{options.map(([v, l]) => <button class={'small' + (v === value ? ' sel' : '')} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>;
}
export function Metronome() {
  const m = useStore(metro);
  const [vol, setVol] = useState(volume.get());
  const gapKey = m.gap ? `${m.gap.on}-${m.gap.off}` : 'off';
  return (
    <div class="card metro">
      <h2>Metronome</h2>
      <div class="beats">{Array.from({ length: beatsPerBar(m.meter) }, (_, i) => <button class={'light' + (m.running && m.beat === i ? ' on' : '') + (m.accents.includes(i) ? ' acc' : '')} aria-label={`Accent beat ${i + 1}`} aria-pressed={m.accents.includes(i)} onClick={() => setMetro({ accents: m.accents.includes(i) ? m.accents.filter(x => x !== i) : [...m.accents, i] })} />)}</div>
      <p class="center muted">Tap a light to accent that beat.</p>
      {m.running && m.gap ? <p class="center">{m.muted ? 'Silent bar: keep counting' : 'Click on'}</p> : null}
      <Stepper label="BPM" value={m.bpm} onChange={bpm => setMetro({ bpm })} />
      <div class="row center">
        <button class="primary" onClick={() => (m.running ? stopMetronome() : startMetronome())}>{m.running ? 'Stop' : 'Start'}</button>
        <button onClick={() => { const b = tapTempo(); if (b) setMetro({ bpm: b }); }}>Tap tempo</button>
      </div>
      <Pick<Meter> options={METERS.map(x => [x, x])} value={m.meter} onPick={meter => setMetro({ meter })} />
      {m.meter === '6/8' ? <p class="center muted">BPM counts the dotted quarter.</p> : <Pick options={[[1, '♩'], [2, '8ths'], [3, 'Triplets'], [4, '16ths']]} value={m.sub} onPick={sub => setMetro({ sub })} />}
      <h3>Gap click (bars on / off)</h3>
      <Pick options={[['off', 'Off'], ['2-2', '2 / 2'], ['1-1', '1 / 1'], ['1-3', '1 / 3']]} value={gapKey} onPick={k => { const [on, off] = k.split('-').map(Number); setMetro({ gap: k === 'off' ? null : { on, off } }); }} />
      <label class="field">Click volume<input type="range" min="0" max="1" step="0.05" value={vol} onInput={e => { const v = +e.currentTarget.value; volume.set(v); setVol(v); }} /></label>
    </div>
  );
}

export function KitCard({ cat }: { cat: Catalog }) {
  const s = useStore(midi);
  useEffect(() => () => setLearning(null), []);
  const learnedFor = (v: string) => Object.entries(s.learned).filter(([, x]) => x === v).map(([n]) => n);
  return (
    <div class="card">
      <h2>E-kit and pad map</h2>
      {s.status === 'on' ? <p class="okText">Connected: {s.device}</p> : <button class="primary" onClick={() => void connectMidi()}>Connect kit</button>}
      {s.error ? <p class="error">{s.error}</p> : null}
      {s.status === 'on' ? <>
        <p aria-live="polite">{s.learning ? <b>Hit the {VOICE_NAMES[s.learning].toLowerCase()} now…</b> : s.last ? `Last hit: ${VOICE_NAMES[s.last.voice]} (note ${s.last.note}, velocity ${s.last.velocity})` : 'Hit a pad.'}</p>
        <p class="muted">Standard notes work already. If a pad shows the wrong name, tap its correct name, then hit it.</p>
        <div class="choices">{Object.keys(cat.voices).map(v => <button class={s.learning === v ? 'sel' : ''} onClick={() => setLearning(s.learning === v ? null : v)}>{VOICE_NAMES[v]}{learnedFor(v).length ? ` · ${learnedFor(v).join(', ')}` : ''}</button>)}</div>
        <button class="small" onClick={() => void resetMap()}>Reset to standard notes</button>
      </> : null}
    </div>
  );
}

function CalRow({ source, label }: { source: 'midi' | 'mic'; label: string }) {
  const cs = useStore(calState);
  const [cal, setCal] = useState<Calibration | undefined>();
  useEffect(() => { void loadCalibration(source).then(setCal); }, [source, cs.running]);
  return <div class="row between"><span>{label}<br /><small>{cal ? `Offset ${cal.offset_ms} ms, spread ${cal.spread_ms} ms` : 'Not calibrated'}</small></span><button disabled={cs.running} onClick={() => void calibrate(source)}>Calibrate</button></div>;
}
export function CalibrationCard() {
  const cs = useStore(calState);
  const [, resize] = useState(0);
  useEffect(() => { const f = () => resize(x => x + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return (
    <div class="card">
      <h2>Latency calibration</h2>
      <p class="muted">Wear headphones. Saved separately for each input, folded and unfolded (now: {posture(innerWidth)}).</p>
      <CalRow source="midi" label="E-kit" />
      <CalRow source="mic" label="Practice pad" />
      {cs.message ? <p aria-live="polite">{cs.message}</p> : null}
      {cs.running ? <button onClick={cancelCalibration}>Cancel</button> : null}
    </div>
  );
}

function VelocityCard() {
  const [step, setStep] = useState(-1);
  const [got, setGot] = useState<number[][]>([[], [], []]);
  const [msg, setMsg] = useState('');
  const NAMES = ['soft (ghost)', 'medium', 'hard (accent)'];
  useEffect(() => {
    if (step < 0) return;
    const hits: number[][] = [[], [], []]; let i = step;
    return onHit(h => {
      if (h.source !== 'midi' || h.voice !== 'snare' || i > 2) return;
      hits[i].push(h.velocity); setGot(hits.map(x => [...x]));
      if (hits[i].length >= 6) {
        i++; if (i < 3) { setMsg(`Now 6 ${NAMES[i]} snare hits.`); return; }
        const b = bandsFrom(hits[0], hits[1], hits[2]);
        if (b) { bands.set(b); setMsg(`Saved: ghost up to ${b.ghostMax}, accent from ${b.accentMin}.`); } else setMsg('The three levels were too close together. Try again.');
        setStep(-1);
      }
    });
  }, [step >= 0]);
  const b = bands.get();
  return (
    <div class="card">
      <h2>Soft and loud</h2>
      <p class="muted">Sets what counts as a ghost note or an accent on your kit. Now: ghost up to {b.ghostMax}, accent from {b.accentMin}.</p>
      <div class="row">
        <button onClick={() => { void connectMidi().then(ok => { if (ok) { setGot([[], [], []]); setMsg(`Play 6 ${NAMES[0]} snare hits.`); setStep(0); } else setMsg('Connect the kit first.'); }); }}>Measure</button>
        <button class="small" onClick={() => { bands.set(DEFAULT_BANDS); setStep(-1); setMsg('Back to the standard levels.'); }}>Reset</button>
      </div>
      {msg ? <p aria-live="polite">{msg}{step >= 0 ? ` (${got.reduce((n, x) => n + x.length, 0)}/18)` : ''}</p> : null}
    </div>
  );
}

function MicCard() {
  const s = useStore(mic);
  const [th, setTh] = useState(micThreshold.get());
  const [n, setN] = useState(0);
  useEffect(() => { const off = onHit(h => { if (h.source === 'mic') setN(x => x + 1); }); return () => { off(); closeMic(); }; }, []);
  return (
    <div class="card">
      <h2>Practice pad mic</h2>
      <p class="muted">Raise the slider if one hit counts twice; lower it if hits are missed.</p>
      <div class="row"><button onClick={() => { if (s.on) closeMic(); else { setN(0); void openMic(); } }}>{s.on ? 'Stop listening' : 'Listen'}</button>{s.on ? <b aria-live="polite">{n} hits</b> : null}</div>
      {s.error ? <p class="error">{s.error}</p> : null}
      <label class="field">Hit threshold<input type="range" min="0.02" max="0.6" step="0.01" value={th} onInput={e => { const v = +e.currentTarget.value; setTh(v); setMicThreshold(v); }} /></label>
    </div>
  );
}

function GroovePlayer({ cat }: { cat: Catalog }) {
  const all = [...cat.grooves, ...cat.fills];
  const [id, setId] = useState(all[0].id);
  const p = all.find(x => x.id === id)!;
  const [bpm, setBpm] = useState(p.bpm);
  const on = useStore(playing).id === 'player';
  const change = (next: string, tempo: number) => { stopPlayback(); setId(next); setBpm(tempo); };
  return (
    <div class="card">
      <h2>Groove player</h2>
      <label class="field">Pattern<select value={id} onChange={e => { const v = e.currentTarget.value; change(v, all.find(x => x.id === v)!.bpm); }}>{all.map(x => <option value={x.id}>{x.name}</option>)}</select></label>
      <Grid p={p} />
      <Stepper label="BPM" value={bpm} onChange={v => change(id, v)} />
      <div class="row center"><button class="primary" onClick={() => playNotes('player', patternNotes(p, p.bars * 32), bpm)}>{on ? 'Stop' : 'Loop it'}</button></div>
    </div>
  );
}

export function Tools({ cat }: { cat: Catalog }) {
  return (
    <div class="page">
      <h1>Tools</h1>
      <div class="two"><div><Metronome /><GroovePlayer cat={cat} /><CalibrationCard /><MicCard /></div><div><KitCard cat={cat} /><VelocityCard />
        <div class="card"><h2>Sounds</h2><div class="row">{Object.keys(cat.voices).map(v => <button class="small" onClick={() => drum(v, audioContext().currentTime + 0.01)}>{VOICE_NAMES[v]}</button>)}</div></div>
        <div class="card"><h2>Raw test page</h2><p><a href="./m0/">Open the kit and pad test</a> <span class="muted">(needs a connection)</span></p></div>
      </div></div>
    </div>
  );
}
