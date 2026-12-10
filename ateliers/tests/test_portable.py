"""ATELIER-P01 acceptance checks. Requires Python and Playwright Chromium.
Default: real file:// and actual browser storage. --memory: document loaded in
memory with an explicit storage double; not a substitute for file:// validation.
"""
import argparse
import json
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--html', type=Path, default=Path(__file__).resolve().parents[1] / 'StatSEGPA_Ateliers_P01.html')
parser.add_argument('--memory', action='store_true')
parser.add_argument('--chromium', help='Optional path to an installed Chromium executable')
args = parser.parse_args()
html = args.html.resolve()
key = 'statsegpa_ateliers_p01_real'

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium)
    ctx = browser.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 1000})
    errors, requests, dialogs = [], [], []

    def new_page():
        page = ctx.new_page()
        page.clock.install(time=datetime(2026, 12, 10, 12))
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: requests.append(r.url))
        def dialog(d):
            dialogs.append(d.message)
            d.accept()
        page.on('dialog', dialog)
        return page

    def load_doc(page, storage=None):
        if args.memory:
            data = json.dumps(storage or {}).replace('<', '\\u003c')
            mock = '<script>globalThis.testStorage=' + data + ';Object.defineProperty(window,"localStorage",{configurable:true,value:{getItem:k=>testStorage[k]??null,setItem:(k,v)=>{testStorage[k]=v},clear:()=>{testStorage={}}}});</script>'
            page.set_content(html.read_text(encoding='utf-8').replace('<script>', mock + '<script>', 1))
        else:
            page.goto(html.as_uri())

    page = new_page()
    load_doc(page)

    def nav(text):
        page.get_by_role('button', name=text, exact=True).click()

    def value(key, v):
        el = page.locator('[data-value="' + key + '"]')
        el.fill(str(v)); el.press('Tab')

    def model():
        return page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))', key)

    # 1. Blank, explicit zero, overlap and crossed denominator.
    expect(page.locator('[data-value="total"]')).to_have_value('')
    for k, v in [('total',20),('orientationKnown',20),('has.n',18),('ere.n',18),('has.oriented',10),('has.known',8),('has.obtained',7),('capKnown',18),('orientation.psr',0)]:
        value(k,v)
    assert model()['records'][0]['total'] == 20
    nav('Bilan & historique')
    expect(page.get_by_text('Orientation correspondante confirmée : 10 / 18 (55,6 %)')).to_be_visible()
    expect(page.get_by_text('CAP associé obtenu : 7 / 8 résultats connus (87,5 %)')).to_be_visible()
    expect(page.locator('#print')).to_be_enabled()
    print('PASS 1 - blank, explicit zero, overlap, cross ratios')

    # 2. Real mode reload; memory mode rehydration from the captured double.
    if args.memory:
        data = page.evaluate('testStorage')
        page.close(); page = new_page(); load_doc(page, data)
    else:
        page.reload()
    expect(page.locator('[data-value="total"]')).to_have_value('20')
    print('PASS 2 - reload' if not args.memory else 'PASS 2 - simulated reload/rehydration')

    # 3. Stable identifiers on rename.
    nav('Configuration')
    el = page.locator('[data-config="school:aniche:name"]')
    el.fill('Aniche test'); el.press('Tab')
    nav('Saisie des données')
    expect(page.locator('#school')).to_contain_text('Aniche test')
    expect(page.locator('[data-value="total"]')).to_have_value('20')
    print('PASS 3 - rename and history')

    # 4. Invalid draft retained but excluded from publication.
    value('has.n',21)
    expect(page.locator('#validation')).to_contain_text('participants > effectif')
    nav('Bilan & historique')
    expect(page.locator('#print')).to_be_disabled()
    expect(page.get_by_text('Brouillon incohérent - statistiques exclues')).to_be_visible()
    nav('Saisie des données'); value('has.n',18)
    value('orientation.psr',21)
    expect(page.locator('#validation')).to_contain_text('orientations > effectif')
    value('orientation.psr',0)
    print('PASS 4 - inconsistent draft excluded; category bounds')

    # 5. Future CAP unavailable, not zero.
    page.locator('#year').select_option('2025')
    expect(page.locator('[data-value="cap.psr"]')).to_be_disabled()
    expect(page.get_by_text('Échéance à venir',exact=True)).to_be_visible()
    page.locator('#year').select_option('2023')
    print('PASS 5 - future dates')

    # 6. Demo isolated and coherent.
    page.locator('#demo').click()
    expect(page.locator('#status')).to_contain_text('EXEMPLE FICTIF')
    expect(page.locator('[data-value="total"]')).to_have_value('22')
    nav('Bilan & historique'); expect(page.locator('#print')).to_be_enabled()
    nav('Saisie des données'); page.locator('#real').click()
    expect(page.locator('[data-value="total"]')).to_have_value('20')
    print('PASS 6 - demo isolation')

    # 7. Exact backup/restore.
    with page.expect_download() as dl:
        page.locator('#save').click()
    backup = Path(dl.value.path())
    saved = json.loads(backup.read_text())
    value('total',30)
    page.locator('#file').set_input_files(str(backup))
    expect(page.locator('#status')).to_contain_text('Sauvegarde restaurée')
    assert model() == saved
    print('PASS 7 - exact JSON restore')

    # 8. Malformed backup cannot replace existing data.
    bad = Path(tmp) / 'bad.json'
    bad.write_text(json.dumps({'version':1,'records':[None]}))
    page.locator('#file').set_input_files(str(bad))
    for _ in range(50):
        if dialogs and 'Restauration refusée' in dialogs[-1]: break
        page.wait_for_timeout(20)
    assert 'Restauration refusée' in dialogs[-1]
    assert model() == saved
    print('PASS 8 - malformed restore rejected')

    # 9. Historical references protected.
    nav('Configuration')
    page.locator('[data-action="remove-workshop:has"]').click()
    assert any(w['id']=='has' for w in model()['workshops'])
    assert 'suppression refusée' in dialogs[-1]
    print('PASS 9 - historical deletion guard')

    # 10. Simulated storage failure and external-request audit.
    nav('Saisie des données')
    if args.memory:
        page.evaluate("() => {localStorage.setItem=function(){throw new Error('test quota')}}")
    else:
        page.evaluate("() => {Storage.prototype.setItem=function(){throw new Error('test quota')}}")
    value('total',25)
    expect(page.locator('#status')).to_contain_text('Sauvegarde locale impossible')
    assert not errors, errors
    assert not [r for r in requests if r.startswith(('http:', 'https:'))], requests
    print('PASS 10 - storage failure visible, no HTTP(S) requests, no JS errors')
    browser.close()
