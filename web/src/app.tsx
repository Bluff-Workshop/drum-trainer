import { useEffect, useState } from 'preact/hooks';
import { loadCatalog, type Catalog } from './catalog';
import { Path, Songs } from './ui/Screens';
import { Today } from './ui/Today';
import { SongView } from './ui/Song';
import { Arcade, GameView } from './ui/Arcade';
import { Progress } from './ui/Progress';
import { Settings } from './ui/Settings';
import { Tools } from './ui/Tools';
import { setVoices } from './midi/midi';
import { saveStatus } from './store';
import { loadProgress } from './progressStore';
import { stopPlayback } from './playback';
import { run, cancelRun } from './grading/run';
import { useStore } from './store';
import { update, applyUpdate } from './update';

const NAV = [
  { route: 'today', label: 'Today', icon: '☀' },
  { route: 'path', label: 'Path', icon: '🧭' },
  { route: 'songs', label: 'Songs', icon: '♪' },
  { route: 'arcade', label: 'Arcade', icon: '🎮' },
  { route: 'tools', label: 'Tools', icon: '🎚' },
  { route: 'progress', label: 'Progress', icon: '📈', railOnly: true },
  { route: 'settings', label: 'Settings', icon: '⚙', railOnly: true },
];
/* Progress and Settings leave the cover-screen bottom bar and sit as header buttons; the rail keeps all. */
const HEAD = NAV.filter(n => n.railOnly);

function useHash() {
  const [h, setH] = useState(location.hash || '#/today');
  useEffect(() => {
    let last = location.hash;
    const f = () => {
      const next = location.hash || '#/today';
      // Picking another lesson keeps the list where it is on the two-pane layout.
      if (!(next.startsWith('#/lesson/') && last.startsWith('#/lesson/'))) window.scrollTo(0, 0);
      last = next; setH(next);
    };
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, []);
  return h;
}

export function App() {
  const [cat, setCat] = useState<Catalog | null>(null);
  const [err, setErr] = useState('');
  const hash = useHash();
  const upd = useStore(update);
  const save = useStore(saveStatus);
  useEffect(() => stopPlayback, [location.hash]);
  // Leaving the screen that owns a run ends it; folding doesn't change the screen.
  useEffect(() => { const f = () => { const o = run.get().owner; if (o && !location.hash.includes(o)) cancelRun(); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { void loadProgress(); loadCatalog().then(c => { setVoices(c.voices); setCat(c); }).catch(e => setErr(String(e))); }, []);
  const [, route = 'today', arg] = hash.split('/');
  const active = route === 'lesson' ? 'path' : route === 'song' ? 'songs' : NAV.some(n => n.route === route) ? route : 'today';
  let body;
  if (err) body = <div class="page"><p class="error">Couldn't load the catalog: {err}</p></div>;
  else if (!cat) body = <div class="page"><p class="muted">Loading…</p></div>;
  else if (active === 'path') body = <Path cat={cat} selected={route === 'lesson' ? decodeURIComponent(arg || '') : undefined} />;
  else if (active === 'songs') {
    const song = route === 'song' ? cat.songs.find(s => s.id === decodeURIComponent(arg || '')) : undefined;
    body = song ? <SongView key={song.id} cat={cat} song={song} /> : <Songs cat={cat} />;
  }
  else if (active === 'tools') body = <Tools cat={cat} />;
  else if (active === 'arcade') {
    const game = cat.games.find(g => g.id === decodeURIComponent(arg || ''));
    body = game ? <GameView key={game.id} cat={cat} game={game} /> : <Arcade cat={cat} />;
  }
  else if (active === 'progress') body = <Progress cat={cat} />;
  else if (active === 'settings') body = <Settings />;
  else body = <Today cat={cat} />;
  const link = (n: typeof NAV[number]) => ({ href: `#/${n.route}`, 'aria-current': active === n.route ? 'page' as const : undefined });
  return (
    <div class="shell">
      <nav class="nav">
        <div class="brand">Drum<span>Trainer</span></div>
        {NAV.map(n => <a {...link(n)} class={(active === n.route ? 'on' : '') + (n.railOnly ? ' railonly' : '')}><i>{n.icon}</i><span>{n.label}</span></a>)}
      </nav>
      <main class="main">
        <header class="topbar"><span class="brand">Drum<span>Trainer</span></span>
          {HEAD.map(n => <a {...link(n)} class={'headbtn' + (active === n.route ? ' on' : '')} aria-label={n.label} title={n.label}>{n.icon}</a>)}
        </header>
        {upd.ready ? <div class="updatebanner">✨ Update ready <button class="primary" onClick={applyUpdate}>Reload now</button></div> : null}
        {save.error ? <div class="updatebanner error">⚠ {save.error}</div> : null}
        {body}
      </main>
    </div>
  );
}
