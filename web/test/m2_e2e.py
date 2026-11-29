"""M2: metronome keeps running across screens and folding; kit connects; calibration saves (simulated hits)."""
from e2e_lib import *
server, URL = serve()
with sync_playwright() as p:
    b = launch(p); page = b.new_page(viewport={'width': 380, 'height': 820}); errors = watch(page)
    page.goto(URL + '?sim#/tools'); page.wait_for_selector('.metro')
    page.click('.metro button:has-text("Start")'); page.wait_for_selector('.light.on')
    page.goto(URL + '?sim#/path'); page.set_viewport_size({'width': 760, 'height': 820}); page.goto(URL + '?sim#/tools')
    page.wait_for_selector('.metro button:has-text("Stop")'); page.click('.metro button:has-text("Stop")')
    page.click('text=Connect kit'); page.wait_for_selector('text=Connected: Sim Kit')
    for width in (760, 380):
        page.set_viewport_size({'width': width, 'height': 820})
        assert page.evaluate('document.documentElement.scrollWidth') <= width
    page.evaluate('window.__dtCal = null')
    page.locator('div.row:has-text("E-kit") >> button:has-text("Calibrate")').click()
    page.wait_for_function('() => window.__dtCal')
    page.evaluate('window.__dtCal.forEach(t => window.__dtHit({source: "midi", voice: "snare", velocity: 90, t: t + 0.025}))')
    page.wait_for_selector('text=Saved: offset 25 ms', timeout=30000)
    page.reload(); page.wait_for_selector('text=Offset 25 ms')
    assert not errors, errors
    b.close()
server.shutdown(); print('M2 e2e OK')
