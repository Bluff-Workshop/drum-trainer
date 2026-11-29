// Lesson markdown (headings, paragraphs, lists) plus one-per-line embed tokens.
import { useEffect, useState } from 'preact/hooks';
import type { Catalog, Lesson } from '../catalog';
import { parse, type Block } from '../tokens';
import { PatternBlock, RudimentBlock } from './Grid';
import { Quiz } from './Quiz';
import { setMetro, startMetronome, stopMetronome, metro } from '../audio/engine';
import { useStore } from '../store';
import { run, busy } from '../grading/run';

function MetroToken({ bpm }: { bpm: number }) {
  const m = useStore(metro);
  useStore(run);
  return <div class="row"><button disabled={busy()} onClick={() => { if (m.running) stopMetronome(); else { setMetro({ bpm, meter: '4/4', gap: null }); startMetronome(); } }}>{m.running ? `■ Stop click (${m.bpm})` : `▶ Click at ${bpm} BPM`}</button><a href="#/tools">Metronome settings</a></div>;
}
function render(b: Block, cat: Catalog, lesson: Lesson, open: boolean) {
  switch (b.type) {
    case 'h': return <h3>{b.text}</h3>;
    case 'p': return <p>{b.text}</p>;
    case 'ul': return <ul>{b.items.map(x => <li>{x}</li>)}</ul>;
    case 'ol': return <ol>{b.items.map(x => <li>{x}</li>)}</ol>;
    case 'token': {
      if (b.kind === 'rudiment') { const r = cat.rudiments.find(x => x.id === b.arg); return r ? <RudimentBlock r={r} /> : null; }
      if (b.kind === 'groove' || b.kind === 'fill') { const p = [...cat.grooves, ...cat.fills].find(x => x.id === b.arg); return p ? <PatternBlock p={p} /> : null; }
      if (b.kind === 'quiz') return <Quiz key={lesson.id} cat={cat} id={b.arg} lesson={lesson} counts={open} />;
      if (b.kind === 'tool') return <MetroToken bpm={+(b.arg.match(/bpm=(\d+)/)?.[1] ?? 80)} />;
      return null;
    }
  }
}
export function Content({ cat, lesson, open }: { cat: Catalog; lesson: Lesson; open: boolean }) {
  const [text, setText] = useState<{ id: string; md: string } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    fetch(`./content/${lesson.id}.md`).then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(md => setText({ id: lesson.id, md })).catch(e => setError(String(e)));
  }, [lesson.id]);
  if (error) return <p class="error">Couldn't load the lesson text ({error}).</p>;
  if (!text || text.id !== lesson.id) return <p class="muted">Loading…</p>;
  return <div class="md" key={lesson.id}>{parse(text.md).map(b => render(b, cat, lesson, open))}</div>;
}
