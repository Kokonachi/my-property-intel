"""Region-trial B screenshots at 390x844: whole region (zh), Petaling mid zoom (zh + en), KL mid zoom (zh), high zoom (pins).
Usage: python3 scripts/review_region_b.py <base url> <out dir>"""
import sys, asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright
BASE, OUT = sys.argv[1], Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
rep = {}

async def open_map(pw, L):
    b = await pw.chromium.launch()
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='zh-CN' if L == 'zh' else 'en-MY')
    page = await ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    await page.add_init_script(f"localStorage.setItem('mpi-lang', '{L}');")
    await page.goto(BASE + '#/', wait_until='networkidle'); await page.wait_for_timeout(800)
    if await page.locator('[data-testid=goal-prompt-invest]').count():
        await page.locator('[data-testid=goal-prompt-invest]').click(); await page.wait_for_timeout(500)
    nav = page.locator('[data-testid=nav-map]:visible, [data-testid=to-map]:visible')
    if await nav.count(): await nav.first.click()
    else: await page.goto(BASE + '#/map')
    await page.wait_for_function("window.__map && window.__map.getZoom()", timeout=15000)
    await page.wait_for_timeout(3500)
    return b, page, errs

async def tap(page, lat, lng, wait=3500):
    pt = await page.evaluate(f"(()=>{{const p=window.__map.latLngToContainerPoint([{lat},{lng}]);return [p.x,p.y]}})()")
    await page.mouse.click(pt[0], pt[1]); await page.wait_for_timeout(wait)

async def state(page):
    return await page.evaluate("(()=>{const c=__map.getCenter();return {zoom:__map.getZoom(),center:[+c.lat.toFixed(3),+c.lng.toFixed(3)],polys:document.querySelectorAll('path.leaflet-interactive').length,labels:document.querySelectorAll('.district-label').length,pins:document.querySelectorAll('.ab-pill,.yield-cluster').length,markerPane:getComputedStyle(document.querySelector('.leaflet-marker-pane')).display}})()")

async def main():
    async with async_playwright() as pw:
        b, page, errs = await open_map(pw, 'zh')
        rep['1_all'] = await state(page); await page.screenshot(path=str(OUT / '390-zh-1-region-all.png'))
        await tap(page, 3.165, 101.52)                       # Petaling district
        rep['2_petaling_mid'] = await state(page); await page.screenshot(path=str(OUT / '390-zh-2-petaling-mid.png'))
        await page.evaluate("__map.setView([3.1,101.5],8.75,{animate:false})"); await page.wait_for_timeout(1500)
        await tap(page, 3.14, 101.69)                        # KL district
        rep['3_kl_mid'] = await state(page); await page.screenshot(path=str(OUT / '390-zh-3-kl-mid.png'))
        await page.evaluate("__map.setView([3.1,101.5],8.75,{animate:false})"); await page.wait_for_timeout(1500)
        await tap(page, 3.165, 101.52)
        await tap(page, 3.065, 101.60)                       # a sub-area in Petaling -> pins
        rep['5_high'] = await state(page); await page.screenshot(path=str(OUT / '390-zh-5-high-pins.png'))
        rep['sub'] = await page.evaluate("window.__subareas.map(a=>({code:a.code,name:a.name,zh:a.zh,district:a.district,projects:a.projects,withYield:a.withYield,gross:a.gross==null?null:+a.gross.toFixed(2),shown:a.shown!=null}))")
        rep['district'] = await page.evaluate("window.__districts.map(d=>({name:d.name,projects:d.projects,withYield:d.withYield,gross:d.gross==null?null:+d.gross.toFixed(2),shown:d.shown!=null}))")
        rep['errors'] = errs[:10]
        await b.close()
        b, page, errs = await open_map(pw, 'en')
        await tap(page, 3.165, 101.52)
        rep['4_en_mid'] = await state(page); await page.screenshot(path=str(OUT / '390-en-4-petaling-mid.png'))
        rep['errors_en'] = errs[:10]
        await b.close()
    json.dump(rep, open(OUT / 'report.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ('sub', 'district')}, ensure_ascii=False))
asyncio.run(main())
