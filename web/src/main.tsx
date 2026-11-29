import { render } from 'preact';
import { App } from './app';
import './styles.css';
import { registerServiceWorker } from './update';
import { initTheme } from './theme';
import { SIM } from './env';
import { emitHit } from './hits';
import { setMetroStopHook } from './audio/engine';
import { addActive } from './progressStore';

initTheme();
setMetroStopHook(s => void addActive(s));
// Test-only (`?sim`): lets the end-to-end suites play the simulated kit and pad.
if (SIM) (window as any).__dtHit = emitHit;
render(<App />, document.getElementById('app')!);

// Offline support + update banner (update.ts).
if (import.meta.env.PROD) addEventListener('load', registerServiceWorker);
// Ask Chrome not to evict stored data (progress will live here from M3).
if (navigator.storage?.persist) void navigator.storage.persist();
