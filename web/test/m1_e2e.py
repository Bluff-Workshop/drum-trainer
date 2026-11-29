"""M1 end to end: serve web/dist under /drum-trainer/, check both screen widths, folding and offline.
Needs Python Playwright and a Chromium/Chrome. Run after `npm run build`: npm run test:e2e"""
import functools, http.server, pathlib, shutil, tempfile, threading
from playwright.sync_api import sync_playwright

root = pathlib.Path(tempfile.mkdtemp())
shutil.copytree(pathlib.Path(__file__).resolve().parent.parent / 'dist', root / 'drum-trainer')

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/drum-trainer/'

with sync_playwright() as p:
    try: browser = p.chromium.launch(channel='chrome')
    except Exception: browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 380, 'height': 820})
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(URL + '#/path'); page.wait_for_selector('[data-lesson]')
    # another app on the same origin keeps its cache
    page.evaluate("caches.open('gt-other').then(c => c.put('/x', new Response('keep')))")
    for width in (380, 760):
        page.set_viewport_size({'width': width, 'height': 820})
        page.goto(URL + '#/path'); page.wait_for_selector('[data-lesson]')
        assert page.locator('[data-lesson]').count() == 39, width
        page.click('[data-lesson="T.04"]'); page.wait_for_selector('h3:has-text("Pass target")')
        assert page.is_visible('.pathlist') == (width >= 600), width
        for route in ('today', 'path', 'lesson/G.07', 'songs', 'tools', 'progress', 'settings'):
            page.goto(URL + '#/' + route); page.wait_for_selector('.page')
            assert page.evaluate('document.documentElement.scrollWidth') <= width, (route, width)
            page.screenshot(path=f'/tmp/dt-{width}-{route.replace("/", "-")}.png')
    # folding is a resize: the open lesson stays
    page.goto(URL + '#/lesson/D.04'); page.set_viewport_size({'width': 380, 'height': 820})
    page.wait_for_selector('h2:has-text("Full-bar fills")')
    assert page.is_visible('h2:has-text("Full-bar fills")') and not page.is_visible('.pathlist')
    # theme survives reload
    page.goto(URL + '#/settings'); page.click('text=Dark'); page.reload(); page.wait_for_selector('.page')
    assert page.get_attribute('html', 'data-theme') == 'dark'
    # offline, installable
    page.evaluate('navigator.serviceWorker.ready.then(() => true)'); page.reload(); page.wait_for_selector('.page')
    cdp = ctx.new_cdp_session(page)
    manifest = cdp.send('Page.getAppManifest')
    assert manifest['url'].endswith('manifest.webmanifest') and not manifest['errors'], manifest['errors']
    ctx.set_offline(True); server.shutdown()
    page.goto(URL + '#/path'); page.reload(); page.wait_for_selector('[data-lesson]')
    assert page.locator('[data-lesson]').count() == 39
    page.goto(URL + '#/songs'); page.wait_for_selector('ul.list li')
    assert page.locator('ul.list li').count() == 59
    keys = page.evaluate('caches.keys()')
    assert 'gt-other' in keys and any(k.startswith('dt-') for k in keys), keys
    assert not errors, errors
    browser.close()
print('M1 e2e OK')
