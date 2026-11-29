"""G1 and G2: every Arcade game plays level 1 on a simulated input, saves a best and opens level 2."""
from e2e_lib import *
server, URL = serve()
GAMES = [('G_pocket', 'midi', None), ('G_vanishing_click', 'mic', 'pad'), ('G_pad_echo', 'tap', 'tap'), ('G_groove_lock', 'midi', None),
         ('G_fill_and_land', 'midi', None), ('G_velocity', 'midi', None), ('G_song_run', 'midi', None)]
LABEL = {'midi': 'E-kit', 'mic': 'Practice pad', 'tap': 'Screen tap'}
with sync_playwright() as p:
    b = launch(p); page = b.new_page(viewport={'width': 380, 'height': 820}); errors = watch(page)
    page.goto(URL + '?sim#/arcade'); page.wait_for_selector('[data-game=G_song_run]'); assert page.locator('.gamecard').count() == 7
    seed(page)
    # a one-bar-per-section song keeps Song Run short
    page.evaluate('() => new Promise(res => { const o = indexedDB.open("drum-trainer"); o.onsuccess = () => { const t = o.result.transaction("kv", "readwrite"); t.objectStore("kv").put({key: "form:MS_goodness_of_god", v: {bpm: 120, meter: "4/4", parts: [{name: "Verse", bars: 2, groove: "GR_floor_build"}, {name: "Chorus", bars: 2, groove: "GR_ride_chorus"}]}}); t.oncomplete = () => { o.result.close(); res(); }; }; })')
    for gid, source, voice in GAMES:
        page.goto(URL + f'?sim#/arcade/{gid}'); page.wait_for_selector('ul.levels')
        if page.locator(f'button:text-is("{LABEL[source]}")').count(): page.click(f'button:text-is("{LABEL[source]}")')
        if gid == 'G_song_run': page.select_option('select', 'MS_goodness_of_god'); page.wait_for_selector('text=120 BPM')
        assert page.locator('ul.levels button:disabled').count() >= 2
        page.evaluate('window.__dtRun = null'); page.locator('ul.levels button:text-is("Play")').first.click(); page.wait_for_function('() => window.__dtRun')
        if source == 'tap':
            page.wait_for_selector('.tappad'); page.click('.tappad')
        page.evaluate(PLAY, [0.004, voice]); 
        if gid == 'G_groove_lock': page.set_viewport_size({'width': 760, 'height': 820}); page.screenshot(path='/tmp/dt-game.png')
        page.wait_for_selector('.result', timeout=60000)
        text = page.inner_text('.result'); print(gid, text.split('\n')[1][:70])
        page.wait_for_selector('ul.levels li:nth-child(2) button:not([disabled])')
        page.set_viewport_size({'width': 380, 'height': 820}); assert page.evaluate('document.documentElement.scrollWidth') <= 380, gid
    page.screenshot(path='/tmp/dt-arcade.png', full_page=True)
    page.goto(URL + '?sim#/arcade'); page.wait_for_selector('text=3 of 12 stars')
    # leaving a game ends it without a score
    page.goto(URL + '?sim#/arcade/G_pocket'); page.locator('ul.levels button:text-is("Play")').first.click(); page.wait_for_selector('text=Count in'); page.goto(URL + '?sim#/today'); page.goto(URL + '?sim#/arcade/G_pocket'); page.wait_for_selector('ul.levels')
    assert not errors, errors
    b.close()
server.shutdown(); print('G1, G2 e2e OK')
