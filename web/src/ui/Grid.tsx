import type { Pattern, Rudiment } from '../catalog';
import { slotsPerBar, countNames, beatsPerBar } from '../audio/beats';
import { VOICE_NAMES, VOICE_ORDER } from '../names';
import { patternNotes, rudimentNotes, strokes } from '../grading/pattern';
import { playNotes, playing } from '../playback';
import { useStore } from '../store';

/** A drum grid, one table per bar so it stays readable on the cover screen. */
export function Grid({ p, highlight, playhead }: { p: Pattern; highlight?: number; playhead?: number }) {
  const per = slotsPerBar(p.meter, p.subdivision), perBeat = per / beatsPerBar(p.meter), names = countNames(p.meter, p.subdivision);
  const rows = Object.keys(p.lanes).sort((a, b) => VOICE_ORDER.indexOf(a) - VOICE_ORDER.indexOf(b));
  return (
    <div class="grids">
      {Array.from({ length: p.bars }, (_, bar) => (
        <table class="grid">
          <tbody>
            {rows.map(v => <tr><th scope="row">{VOICE_NAMES[v]}</th>{[...p.lanes[v].slice(bar * per, (bar + 1) * per)].map((c, i) =>
              <td class={(i % perBeat === 0 ? 'beat ' : '') + (i === highlight || bar * per + i === playhead ? 'hi ' : '') + (c === '.' ? '' : 'hit ' + (c === 'g' ? 'ghost' : c === 'X' ? 'accent' : ''))}>{c === '.' ? '' : c}</td>)}</tr>)}
            <tr class="counts"><th />{names.map((n, i) => <td class={i % perBeat === 0 ? 'beat' : ''}>{highlight === undefined ? n : i === highlight ? '?' : ''}</td>)}</tr>
          </tbody>
        </table>
      ))}
    </div>
  );
}
function Hear({ id, onPlay }: { id: string; onPlay: () => void }) {
  const on = useStore(playing).id === id;
  return <button class="small" onClick={onPlay}>{on ? '■ Stop' : '▶ Hear it'}</button>;
}
export function PatternBlock({ p }: { p: Pattern }) {
  return <figure class="embed"><figcaption>{p.name} <small>{p.bpm} BPM · {p.meter}</small></figcaption><Grid p={p} />{p.notes ? <small>{p.notes}</small> : null}<div><Hear id={p.id} onPlay={() => playNotes(p.id, patternNotes(p, Math.max(2, p.bars)), p.bpm)} /></div></figure>;
}
export function RudimentBlock({ r }: { r: Rudiment }) {
  return (
    <figure class="embed"><figcaption>{r.name}</figcaption>
      <div class="sticking">{r.sticking.split(' ').map(g => <span>{[...g.matchAll(/>?[RLrl]/g)].map(([t]) => <b class={(t.startsWith('>') ? 'accent ' : '') + (/[rl]/.test(t) ? 'grace' : '')}>{t.startsWith('>') ? '>' : ''}{t.replace('>', '')}</b>)}</span>)}</div>
      <small>Small letters are grace notes, &gt; marks an accent. {strokes(r.sticking).length} strokes per cycle.</small>
      <div><Hear id={r.id} onPlay={() => playNotes(r.id, rudimentNotes(r, 2), 70)} /></div>
    </figure>
  );
}
