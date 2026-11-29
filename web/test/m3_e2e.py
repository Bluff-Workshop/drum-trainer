"""M3: foundation lessons work end to end (self-check and quiz), progress survives a reload."""
from e2e_lib import *
server, URL = serve()
with sync_playwright() as p:
    b = launch(p); page = b.new_page(viewport={'width': 380, 'height': 820}); errors = watch(page)
    page.goto(URL + '#/lesson/F.02'); page.wait_for_selector('text=Locked. First pass')
    for i in ('F.01', 'F.02'):
        page.goto(URL + f'#/lesson/{i}'); page.click('button:has-text("Mark done")'); page.wait_for_selector('text=First pass!')
    for i in ('F.03', 'F.04'):
        page.goto(URL + f'#/lesson/{i}'); page.click('text=Start quiz')
        for _ in range(10):
            page.click('.choices button[data-right]'); page.click('.quiz button.primary')
        page.wait_for_selector('text=10 of 10 right'); page.wait_for_selector('text=Tested out')
    page.reload(); page.wait_for_selector('h2 >> text=Passed')
    page.goto(URL + '#/lesson/T.01'); page.wait_for_selector('text=Click at 80 BPM')
    page.goto(URL + '#/lesson/G.07'); page.wait_for_selector('table.grid'); page.click('text=Hear it'); page.wait_for_selector('text=Stop')
    for i in ('G.07', 'R.07', 'D.05', 'F.03'):
        for w in (380, 760):
            page.set_viewport_size({'width': w, 'height': 820}); page.goto(URL + f'#/lesson/{i}'); page.wait_for_selector('.md')
            assert page.evaluate('document.documentElement.scrollWidth') <= w, (i, w)
    page.screenshot(path='/tmp/dt-m3.png')
    assert not errors, errors
    b.close()
server.shutdown(); print('M3 e2e OK')
