import { useEffect, useState } from 'preact/hooks';
import type { Catalog, Game, Level, Song } from '../catalog';
import { useStore, persisted } from '../store';
import { run, startRun, cancelRun, busy, type Source } from '../grading/run';
import { bands } from '../grading/calrun';
import { buildGame, expectedOf, score, stars, bestKey, levelOpen, type Score, type GameRun } from '../games/core';
import { bests, loadBests, saveRun } from '../games/store';
import { drum, audioContext } from '../audio/engine';
import { emitHit } from '../hits';
import { dayOf } from '../progress';
import { songOfWeek, songPool } from '../practice';
import { totalBars } from '../songform';
import { slotsPerBar } from '../audio/beats';
import { VOICE_NAMES } from '../names';
import { SIM } from '../env';
import { useForm, cueClicks } from './Song';
import { offsetWords } from './Attempt';
import { useNow } from './Today';
import type { Pattern } from '../catalog';
import { Grid } from './Grid';

const SOURCE: Record<string, string> = { midi: 'E-kit', mic: 'Practice pad', tap: 'Screen tap' };
const Stars = ({ n }: { n: number }) => <span class="stars" aria-label={`${n} of 3 stars`}>{'★'.repeat(n)}<span>{'★'.repeat(3 - n)}</span></span>;

export function Arcade({ cat }: { cat: Catalog }) {
  const list = useStore(bests).list;
  useEffect(() => { void loadBests(); }, []);
  return (
    <div class="page">
      <h1>Arcade</h1>
      <div class="cards">
        {cat.games.map(g => {
          const got = g.levels.reduce((s, l) => s + Math.max(0, ...list.filter(b => b.game === g.id && b.level === l.n).map(b => b.stars)), 0);
          return <a class="card gamecard" href={`#/arcade/${g.id}`} data-game={g.id}><h2>{g.name}</h2><p>{g.blurb}</p><small>{got} of {g.levels.length * 3} stars · {g.input.map(i => SOURCE[i]).join(', ')}</small></a>;
        })}
      </div>
    </div>
  );
}

/** Early on the left, late on the right. */
function Meter({ ms, window }: { ms: number | null; window: number }) {
  const at = ms === null ? 50 : 50 + Math.max(-50, Math.min(50, (ms / (window * 2)) * 50));
  return <div class="meter" aria-hidden="true"><b /><i style={{ left: `${at}%`, opacity: ms === null ? 0.3 : 1 }} /><small>early</small><small>late</small></div>;
}
function gridFor(g: GameRun): Pattern {
  const n = slotsPerBar(g.meter, Math.round((g.meter === '6/8' ? 8 / 3 : 4) / g.slot)), lanes: Record<string, string[]> = {};
  const bar = g.notes[0]?.bar ?? 0;
  for (const x of g.notes.filter(y => y.bar === bar)) { const i = Math.round(x.beat / g.slot) - bar * n; (lanes[x.voice] ||= Array(n).fill('.'))[i] = x.level === 'accent' ? 'X' : x.level === 'ghost' ? 'g' : 'x'; }
  return { id: 'g', name: '', meter: g.meter, subdivision: Math.round((g.meter === '6/8' ? 8 / 3 : 4) / g.slot), bars: 1, bpm: 0, lanes: Object.fromEntries(Object.entries(lanes).map(([v, a]) => [v, a.join('')])) };
}
/** The bar being played, so changing patterns stay readable. */
const barView = (g: GameRun, bar: number): GameRun => ({ ...g, notes: g.notes.filter(n => n.bar === bar) });

function TapPad() {
  const tap = (e: PointerEvent) => {
    e.preventDefault();
    const c = audioContext(), age = Math.max(0, (performance.now() - e.timeStamp) / 1000);
    emitHit({ source: 'tap', voice: 'tap', velocity: 80, t: c.currentTime - age - (c.outputLatency || c.baseLatency || 0) });
  };
  return <button class="tappad" onPointerDown={tap}>Tap</button>;
}

export function GameView({ cat, game }: { cat: Catalog; game: Game }) {
  const r = useStore(run), list = useStore(bests).list, now = useNow();
  const pref = persisted<string>(`dt_game_input_${game.id}`, game.input[0]);
  const [source, setSource] = useState<Source>(() => (game.input.includes(pref.get()) ? pref.get() : game.input[0]) as Source);
  const [songId, setSongId] = useState(() => songOfWeek(songPool(cat.songs), now) ?? cat.songs[0].id);
  const isSong = game.id === 'G_song_run';
  const song: Song = cat.songs.find(s => s.id === songId) ?? cat.songs[0];
  const [form] = useForm(song);
  const [playing, setPlaying] = useState<{ level: Level; g: GameRun } | null>(null);
  const [live, setLive] = useState<{ s: Score; ms: number | null } | null>(null);
  const [result, setResult] = useState<{ level: Level; s: Score; stars: number; record: boolean } | null>(null);
  const [note, setNote] = useState('');
  const owner = `arcade/${game.id}`, mine = r.owner === owner, running = mine && busy() && playing;
  useEffect(() => { void loadBests(); }, []);

  const start = (level: Level) => {
    if (isSong && !form) return;
    const g = buildGame(cat, game, level, source, isSong ? form! : undefined), s = isSong ? song.id : undefined;
    setResult(null); setLive(null); setNote('');
    if (!g.notes.length) { setNote('This song has no suggested grooves to play. Pick another.'); return; }
    setPlaying({ level, g });
    const hand = new Set(source === 'mic' ? ['pad'] : source === 'tap' ? ['tap'] : Object.entries(cat.voices).filter(([, v]) => v.limb === 'hand').map(([k]) => k));
    const opts = { bands: bands.get(), handVoices: hand };
    void startRun({
      owner, source, bpm: g.bpm, meter: g.meter, bars: g.bars, slot: g.slot, audible: g.audible,
      extra: (t0, beat) => [
        ...(g.demo ?? []).map(n => { const t = t0 + n.beat * beat; return { t, play: () => drum(n.voice, t, 0.9) }; }),
        ...(isSong ? cueClicks(form!)(t0, beat) : []),
      ],
      live: (hits, at, t0, beat) => {
        const sc = score(g, level, t0, beat, hits, opts, at), i = hits.length - 1;
        // Listening-bar hits are filtered out of the grade, so report the newest match by time.
        const last = [...sc.grade.matches].sort((a, b) => b.hit - a.hit)[0];
        setLive({ s: sc, ms: last && (g.listen || last.hit === i) ? last.ms : null });
        return '';
      },
      done: (hits, t0, beat) => {
        const sc = score(g, level, t0, beat, hits, opts), n = stars(sc);
        setPlaying(null);
        if (!sc.grade.matches.length) { setNote('No hits matched, so nothing was saved.'); return; }
        void saveRun({ key: bestKey(game.id, level.n, source, s), game: game.id, level: level.n, source, song: s, score: sc.score, stars: n, accuracy: sc.accuracy, day: dayOf() })
          .then(record => setResult({ level, s: sc, stars: n, record }));
      },
    });
    if (SIM) { (window as any).__dtNotes = g.notes; (window as any).__dtExpected = expectedOf(g, 0, 60 / g.bpm); }
  };

  if (running) {
    const { level, g } = playing, listening = g.listen?.(r.bar) && r.phase === 'playing';
    const view = barView(g, r.phase === 'playing' ? r.bar : g.notes[0].bar);
    return (
      <div class="page game">
        <h1>{game.name} · {level.n}</h1>
        <div class="runner">
          <div class="runtop">
            <p class="qprompt" aria-live="polite">{r.phase === 'starting' ? 'Getting ready…' : r.phase === 'countin' ? `Count in: ${r.count}` : g.listen ? (listening ? 'Listen' : 'Your turn') : `Bar ${r.bar + 1} of ${g.bars}${g.audible && !g.audible(r.bar) ? ' · silent' : ''}`}</p>
            {g.listen || !view.notes.length ? <p class="muted center">{g.listen ? 'Play it back in the next bar.' : 'Rest'}</p> : <Grid p={gridFor(view)} playhead={r.phase === 'playing' ? r.slot : undefined} />}
          </div>
          <div class="runbottom">
            <div class="row between"><b class="scorenum">{live?.s.score ?? 0}</b><span>combo {live?.s.combo ?? 0}</span></div>
            <Meter ms={live?.ms ?? null} window={level.window_ms} />
            <p class="live">{live?.ms !== null && live?.ms !== undefined ? offsetWords(live.ms) : ' '}</p>
            {source === 'tap' ? <TapPad /> : null}
            <button class="wide" onClick={() => { cancelRun('Stopped. Nothing was saved.'); setPlaying(null); }}>Stop</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div class="page game">
      <a class="back" href="#/arcade">← Arcade</a>
      <h1>{game.name}</h1>
      <p>{game.blurb} <a href={`#/lesson/${game.unlock_lesson}`}>Taught in {game.unlock_lesson}</a></p>
      {game.input.length > 1 ? <div class="row">{game.input.map(i => <button class={'small' + (source === i ? ' sel' : '')} aria-pressed={source === i} onClick={() => { setSource(i as Source); pref.set(i); setResult(null); }}>{SOURCE[i]}</button>)}</div> : <p class="muted">E-kit only.</p>}
      {source === 'mic' ? <p class="muted">Pad scores are kept apart and rest on mic timing that hasn't been proven on your phone.</p> : null}
      {source === 'tap' ? <p class="muted">Tap timing isn't calibrated, so the windows are wider.</p> : null}
      {isSong ? <div class="card"><label class="field">Song<select value={songId} onChange={e => { setSongId(e.currentTarget.value); setResult(null); }}>{[...cat.songs].sort((a, b) => a.title.localeCompare(b.title)).map(s => <option value={s.id}>{s.title}</option>)}</select></label>{form ? <p class="muted">{form.bpm} BPM · {form.meter} · {totalBars(form)} bars. Set the form on the <a href={`#/song/${song.id}`}>song page</a>. Grooves are generic suggestions.</p> : null}</div> : null}
      {mine && r.error ? <p class="error">{r.error} <a href="#/tools">Tools</a></p> : null}
      {note ? <p class="error">{note}</p> : null}
      {result ? <div class="card result">
        <p class="qprompt"><Stars n={result.stars} /> {result.s.score}{result.record ? ' · new best' : ''}</p>
        <p>Level {result.level.n}: {result.s.correct} of {result.s.total} right{result.s.extras ? `, ${result.s.extras} extra` : ''} ({Math.floor(result.s.accuracy * 100)}%). Longest combo {result.s.maxCombo}. Three stars need 95% and {result.s.target}.</p>
        {Object.keys(result.s.grade.voices).length ? <p class="muted">{Object.entries(result.s.grade.voices).map(([v, x]) => `${VOICE_NAMES[v] ?? v}: ${x.matched ? offsetWords(x.meanMs) : 'missed'}`).join(' · ')}</p> : null}
      </div> : null}
      <ul class="levels">
        {game.levels.map(l => {
          const open = levelOpen(list, game.id, l.n), b = list.find(x => x.key === bestKey(game.id, l.n, source, isSong ? song.id : undefined));
          return <li class="card"><span><b>{l.n}. {l.name}</b><small>{l.bpm ? `${l.bpm} BPM · ` : ''}±{Math.round(l.window_ms * (source === 'tap' ? 1.5 : 1))} ms{l.window_end_ms ? ` tightening to ±${l.window_end_ms}` : ''}</small><small>{b ? <><Stars n={b.stars} /> best {b.score}</> : open ? 'Not played yet' : 'Two stars on the level before opens this'}</small></span><button class="primary" disabled={!open || (mine && busy()) || (isSong && !form)} onClick={() => start(l)}>Play</button></li>;
        })}
      </ul>
    </div>
  );
}
