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
