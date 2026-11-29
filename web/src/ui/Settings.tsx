import { useEffect, useState } from 'preact/hooks';
import { getThemePref, setThemePref, type ThemePref } from '../theme';
import { makeBackup, parseBackup, restore, type Backup } from '../backup';
import { dayOf } from '../progress';
import { loadProgress } from '../progressStore';

function BackupCard() {
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<Backup | null>(null);
  const save = async () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await makeBackup())], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `drum-trainer-backup-${dayOf()}.json` });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); setMsg('Backup saved to your downloads.');
    } catch (e) { setMsg(`Couldn't make a backup (${(e as Error).message}).`); }
  };
  return (
    <div class="card">
      <h2>Backup</h2>
      <p class="muted">Progress lives only on this phone. Save a copy now and then.</p>
      <button onClick={() => void save()}>Save backup</button>
      <label class="field">Restore from a file<input type="file" accept="application/json,.json" onChange={async e => { const input = e.currentTarget, f = input.files?.[0]; setPending(null); if (!f) return; try { setPending(parseBackup(await f.text())); setMsg(''); } catch (err) { setMsg((err as Error).message); } input.value = ''; }} /></label>
      {pending ? <div class="row"><button class="primary" onClick={() => void restore(pending).then(() => { setPending(null); setMsg('Restored.'); return loadProgress(); }).catch(e => setMsg(`Restore failed (${e.message}). Nothing changed.`))}>Replace my progress with {pending.made.slice(0, 10)}</button><button onClick={() => setPending(null)}>Cancel</button></div> : null}
      {msg ? <p aria-live="polite">{msg}</p> : null}
    </div>
  );
}
export function Settings() {
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persist?.().then(setKept).catch(() => {}); }, []);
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
      <BackupCard />
      <div class="card">
        <h2>Saving</h2>
        <p>{kept === null ? 'Storage status unavailable.' : kept ? 'Chrome will keep this app’s data on this phone.' : 'Chrome hasn’t marked this app’s data as permanent yet. Installing to the home screen usually helps.'}</p>
      </div>
      <div class="card"><h2>About</h2><p><a href="./licenses.txt">Open-source licences</a></p></div>
    </div>
  );
}
