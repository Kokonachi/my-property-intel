"""Photo-coverage self-review: new user from the home URL at 390px (zh + en): onboarding, map, list sheet with photos,
then 10 random newly-photographed project pages. Reports console errors, failed requests and broken <img>.
Usage: /workspace/pwenv/bin/python scripts/review_photo_cover.py <base> <out dir> [seed]"""
import sys, json, asyncio, random
from pathlib import Path
from playwright.async_api import async_playwright
BASE, OUT = sys.argv[1], Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 7
PH = json.loads(Path(__file__).resolve().parents[1].joinpath('src/data/photos.json').read_text())
NEW = [k for k, v in PH.items() if v['source'] in ('Wikimedia Commons', 'Developer website', 'Mudah.my listing') and not k.startswith('real-x')]
random.seed(SEED); SAMPLE = random.sample(NEW, 10)
BROKEN_JS = "() => [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:')).map(i => i.src)"
async def run(b, L, rep):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='zh-CN' if L == 'zh' else 'en-US')
    page = await ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('requestfailed', lambda r: errs.append('reqfail: ' + r.url[:140]) if not any(s in r.url for s in ('tile', 'basemap', 'carto', 'arcgis')) else None)
    page.on('response', lambda r: errs.append(f'http {r.status}: ' + r.url[:140]) if r.status >= 400 and r.request.resource_type == 'image' and 'tile' not in r.url else None)
    await page.add_init_script(f"localStorage.setItem('mpi-lang', '{L}');")
    await page.goto(BASE, wait_until='networkidle'); await page.wait_for_timeout(1200)
    await page.screenshot(path=str(OUT / f'390-{L}-1-home.png'))
    rep[L] = {'home_text': (await page.inner_text('body'))[:300]}
    if await page.locator('[data-testid=goal-prompt-invest]').count():
        await page.locator('[data-testid=goal-prompt-invest]').click(); await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / f'390-{L}-2-onboarding-done.png'))
    nav = page.locator('[data-testid=nav-map]:visible, [data-testid=to-map]:visible')
    if await nav.count(): await nav.first.click()
    else: await page.goto(BASE + '#/map')
    await page.wait_for_timeout(2500); await page.screenshot(path=str(OUT / f'390-{L}-3-map.png'))
    if await page.locator('[data-testid=sheet-handle]').count():
        await page.locator('[data-testid=sheet-handle]').click(); await page.wait_for_timeout(500)
        await page.locator('[data-testid=sheet-handle]').click(); await page.wait_for_timeout(2500)
    await page.screenshot(path=str(OUT / f'390-{L}-4-list.png'))
    rep[L]['list_photos_visible'] = await page.locator('[data-testid=sheet] [data-testid=photo]').count()
    rep[L]['broken_list'] = await page.evaluate(BROKEN_JS)
    for i, pid in enumerate(SAMPLE):
        await page.goto(BASE + f'#/property/{pid}', wait_until='networkidle'); await page.wait_for_timeout(1800)
        ok = await page.locator('main [data-testid=photo] img').count()
        nat = await page.evaluate("() => { const i = document.querySelector('main [data-testid=photo] img'); return i ? [i.naturalWidth, i.naturalHeight] : null }")
        credit = await page.locator('main [data-testid=photo-credit]').first.inner_text() if ok else None
        name = await page.locator('[data-testid=prop-name]').inner_text()
        rep[L].setdefault('detail', []).append(dict(pid=pid, name=name, photo=bool(ok), natural=nat, credit=credit))
        await page.screenshot(path=str(OUT / f'390-{L}-5-detail-{i:02d}-{pid}.png'), clip={'x': 0, 'y': 0, 'width': 390, 'height': 520})
    rep[L]['broken_last'] = await page.evaluate(BROKEN_JS)
    rep[L]['errs'] = errs
    await ctx.close()
async def main():
    rep = {'sample': SAMPLE}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        for L in ('zh', 'en'): await run(b, L, rep)
        await b.close()
    (OUT / 'report.json').write_text(json.dumps(rep, ensure_ascii=False, indent=1)); print(json.dumps(rep, ensure_ascii=False, indent=1))
asyncio.run(main())
