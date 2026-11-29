"""M5 and M8: Today queue and reviews, progress, backup and restore, song play-along with section cues."""
from e2e_lib import *
server, URL = serve()
with sync_playwright() as p:
    b = launch(p); ctx = b.new_context(viewport={'width': 380, 'height': 820}, accept_downloads=True); page = ctx.new_page(); errors = watch(page)
    page.goto(URL); page.wait_for_selector('ol.queue'); page.wait_for_selector('text=Song of the week')
    page.click('text=20 min'); assert page.locator('ol.queue li[data-kind=lesson]').count() == 2
    page.locator('li[data-kind=lesson] button').first.click(); page.click('button:has-text("Mark done")'); page.wait_for_selector('text=First pass!')
    page.goto(URL + '#/today'); page.wait_for_selector('text=1-day streak')
    # a due review shows up
    page.evaluate('''() => new Promise(res => { const o = indexedDB.open('drum-trainer'); o.onsuccess = () => { const t = o.result.transaction('lesson_progress', 'readwrite'); t.objectStore('lesson_progress').put({lesson_id:'F.04', state:'passed', first_pass_day:'2026-01-01', review_index:0, next_review_day:'2026-01-02', mastered:false, updated_at:0}); t.oncomplete = () => { o.result.close(); res(); }; }; })''')
    page.reload(); page.wait_for_selector('li[data-kind=review]'); page.screenshot(path='/tmp/dt-today.png', full_page=True)
    page.goto(URL + '#/progress'); page.wait_for_selector('text=Coming reviews'); page.wait_for_selector('text=self-check')
    page.goto(URL + '#/settings')
    with page.expect_download() as d: page.click('text=Save backup')
    path = d.value.path()
    page.evaluate('() => new Promise(res => { const o = indexedDB.open("drum-trainer"); o.onsuccess = () => { const t = o.result.transaction("lesson_progress", "readwrite"); t.objectStore("lesson_progress").clear(); t.oncomplete = () => { o.result.close(); res(); }; }; })')
    page.set_input_files('input[type=file]', str(path)); page.click('text=Replace my progress'); page.wait_for_selector('text=Restored.')
    page.goto(URL + '#/progress'); page.wait_for_selector('text=Coming reviews')
    # songs
    page.goto(URL + '#/songs'); page.fill('input[type=search]', 'Goodness of God'); page.click('.list a'); page.wait_for_selector('h1:has-text("Goodness of God")')
    page.click('text=Edit')
    for name in ('Intro', 'Verse', 'Chorus', 'Bridge'):
        for _ in range(7): page.click(f'button[aria-label="{name} fewer bars"]')
    page.click('text=Done'); page.reload(); page.wait_for_selector('text=Play along (4 bars)')
    page.click('text=Play along'); page.wait_for_selector('text=Count in'); page.set_viewport_size({'width': 760, 'height': 820}); page.wait_for_selector('text=Verse in 1 bar', timeout=20000)
    page.wait_for_selector('text=Finished the whole form.', timeout=40000)
    for w in (380, 760):
        page.set_viewport_size({'width': w, 'height': 820})
        for r in ('today', 'songs', 'progress', 'settings', 'song/MS_goodness_of_god'):
            page.goto(URL + '#/' + r); page.wait_for_selector('h1'); assert page.evaluate('document.documentElement.scrollWidth') <= w, (r, w)
    page.screenshot(path='/tmp/dt-song.png', full_page=True)
    assert not errors, errors
    b.close()
server.shutdown(); print('M5, M8 e2e OK')
