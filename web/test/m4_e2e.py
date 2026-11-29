"""M4, M6, M7: graded attempts on the simulated kit and pad, ladder, assisted pad grading, cancel and disconnect."""
from e2e_lib import *
server, URL = serve()
with sync_playwright() as p:
    b = launch(p); page = b.new_page(viewport={'width': 380, 'height': 820}); errors = watch(page)
    page.goto(URL + '?sim#/lesson/T.01'); page.wait_for_selector('.md')
    seed(page, ['F.01', 'F.02', 'F.03', 'F.04'], calibrate=[]); page.reload()
    page.click('text=Start at 52 BPM'); page.wait_for_selector('text=Calibrate this input first')
    seed(page); 
    # stop leaves nothing saved
    page.click('text=Start at 52 BPM'); page.wait_for_selector('text=Count in'); page.click('.runner button:has-text("Stop")'); page.wait_for_selector('text=Stopped. Nothing was saved.')
    page.click('text=Target 80'); page.evaluate('window.__dtRun = null'); page.click('text=Start at 80 BPM'); page.wait_for_function('() => window.__dtRun')
    page.evaluate(PLAY, [0.008, None]); page.set_viewport_size({'width': 760, 'height': 820})
    page.wait_for_selector('text=Target met', timeout=45000); page.wait_for_selector('text=Tested out')
    # pad: assisted, player confirms
    page.goto(URL + '?sim#/lesson/T.03'); page.click('text=Practice pad'); page.click('text=Target 60'); page.evaluate('window.__dtRun = null'); page.click('text=Start at 60 BPM'); page.wait_for_function('() => window.__dtRun')
    page.evaluate(PLAY, [0.006, 'pad']); page.wait_for_selector('text=Sounds right, count it', timeout=60000)
    page.click('text=Sounds right'); page.wait_for_selector('text=First pass!')
    # groove and dynamics are kit-only and gradable
    for lid, bpm in (('G.01', 90), ('R.08', 80)):
        seed(page, ['T.01', 'R.01']); page.goto(URL + f'?sim#/lesson/{lid}'); page.reload(); page.wait_for_selector('text=Graded on the e-kit only')
        page.click(f'text=Target {bpm}'); page.evaluate('window.__dtRun = null'); page.click(f'text=Start at {bpm} BPM'); page.wait_for_function('() => window.__dtRun')
        page.evaluate(PLAY, [0.005, None]); page.wait_for_selector('text=Target met', timeout=45000)
    page.screenshot(path='/tmp/dt-m4.png', full_page=True)
    # leaving the lesson ends a run
    page.click('text=Start at 80 BPM'); page.wait_for_selector('text=Count in'); page.goto(URL + '?sim#/tools'); page.goto(URL + '?sim#/lesson/R.08'); page.wait_for_selector('text=Start at')
    page.goto(URL + '?sim#/tools'); page.click('text=Loop it'); page.wait_for_selector('button:has-text("Stop")')
    assert not errors, errors
    b.close()
server.shutdown(); print('M4-M7 e2e OK')
