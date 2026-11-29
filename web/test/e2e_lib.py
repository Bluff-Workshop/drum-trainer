"""Shared by the end-to-end suites: serve web/dist under /drum-trainer/ and open pages."""
import functools, http.server, pathlib, shutil, tempfile, threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    root = pathlib.Path(tempfile.mkdtemp())
    shutil.copytree(pathlib.Path(__file__).resolve().parent.parent / 'dist', root / 'drum-trainer')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}/drum-trainer/'

def launch(p):
    args = ['--autoplay-policy=no-user-gesture-required']
    try: return p.chromium.launch(channel='chrome', args=args)
    except Exception: return p.chromium.launch(args=args)

def watch(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    return errors

def seed(page, passed=(), calibrate=('midi', 'mic')):
    """Mark lessons passed once and save zero-offset calibrations, straight into the app's database."""
    page.evaluate('''([passed, cals]) => new Promise((res, rej) => {
      const open = indexedDB.open('drum-trainer'); open.onerror = () => rej(open.error);
      open.onsuccess = () => { const db = open.result, t = db.transaction(['lesson_progress', 'calibration'], 'readwrite');
        for (const id of passed) t.objectStore('lesson_progress').put({ lesson_id: id, state: 'passed', first_pass_day: '2026-01-01', passed_day: '2026-01-02', review_index: 4, mastered: true, updated_at: 0 });
        for (const s of cals) for (const p of ['folded', 'unfolded']) t.objectStore('calibration').put({ key: s + '|' + p, offset_ms: 0, spread_ms: 0, hits: 16, measured_at: 0 });
        t.oncomplete = () => { db.close(); res(); }; };
    })''', [list(passed), list(calibrate)])

# Plays the current run's notes on the simulated input, `late` seconds late.
PLAY = '''([late, voice]) => { const r = window.__dtRun, vel = {ghost: 20, normal: 75, accent: 120};
  for (const n of window.__dtNotes) window.__dtHit({source: r.source, voice: voice || n.voice, velocity: vel[n.level], t: r.t0 + n.beat * r.beat + r.offset + late}); }'''
