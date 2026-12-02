"""Region-trial screenshots at 390x844: whole KL+Selangor in zh and en, then zoomed into one district (pins return).
Usage: python3 scripts/review_region.py <base url> <out dir>"""
import sys, asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright
BASE, OUT = sys.argv[1], Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
rep = {}

async def run(pw, L):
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
    await page.wait_for_timeout(4000)
    rep[L] = {'zoom': await page.evaluate("window.__map.getZoom()"),
              'polys': await page.locator('path.leaflet-interactive').count(),
              'labels': await page.locator('.district-label').count(),
              'markerPaneVisible': await page.evaluate("getComputedStyle(document.querySelector('.leaflet-marker-pane')).display")}
    await page.screenshot(path=str(OUT / f'390-{L}-1-region-all.png'))
    if L == 'zh':
        # tap Petaling polygon at its label point
        pt = await page.evaluate("(()=>{const m=window.__map;const p=m.latLngToContainerPoint([3.10,101.60]);return [p.x,p.y]})()")
        await page.mouse.click(pt[0], pt[1]); await page.wait_for_timeout(3500)
        rep[L]['zoom_after_tap'] = await page.evaluate("window.__map.getZoom()")
        rep[L]['center_after_tap'] = await page.evaluate("(()=>{const c=window.__map.getCenter();return [c.lat,c.lng]})()")
        rep[L]['pills_after_tap'] = await page.locator('.ab-pill, .yield-cluster').count()
        rep[L]['markerPaneVisible_after'] = await page.evaluate("getComputedStyle(document.querySelector('.leaflet-marker-pane')).display")
        await page.screenshot(path=str(OUT / f'390-{L}-2-petaling-zoomed.png'))
    if L == 'zh': rep['districts'] = await page.evaluate("window.__districts.map(d=>({name:d.name,projects:d.projects,withYield:d.withYield,gross:d.gross==null?null:Math.round(d.gross*100)/100}))")
    rep[L]['errors'] = errs[:10]
    await b.close()

async def main():
    async with async_playwright() as pw:
        for L in ('zh', 'en'): await run(pw, L)
    print(json.dumps(rep, ensure_ascii=False, indent=1))
asyncio.run(main())
