"""Self-review for landed homes: new user from the home URL (onboarding) at 390px, map with landed house pins
(KL view + an outer district), one landed detail page, and the 1440 map. Console errors / failed requests reported.
Usage: REVIEW_LANG=zh|en python3 scripts/review_landed.py <base url> <landed id> <out dir> [lat,lng,zoom]"""
import sys, os, asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright

BASE, PID = sys.argv[1], sys.argv[2]
OUT = Path(sys.argv[3]); OUT.mkdir(parents=True, exist_ok=True)
VIEW = [float(x) for x in (sys.argv[4] if len(sys.argv) > 4 else "3.36,101.33,11").split(",")]
L = os.environ.get('REVIEW_LANG', 'zh')
report = {}


async def ctx_page(b, w, h, mobile):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mobile else 1,
                              is_mobile=mobile, has_touch=mobile, locale='zh-CN' if L == 'zh' else 'en-MY')
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('requestfailed', lambda r: errs.append('reqfail: ' + r.url) if 'tile' not in r.url and 'basemap' not in r.url and 'arcgis' not in r.url else None)
    page.on('response', lambda r: errs.append(f'http {r.status}: {r.url}') if r.status >= 400 and 'tile' not in r.url and 'arcgis' not in r.url else None)
    await page.add_init_script(f"localStorage.setItem('mpi-lang', '{L}');")
    return ctx, page, errs


async def css_ok(page):
    return await page.evaluate("getComputedStyle(document.body).fontFamily + ' | sheets=' + document.styleSheets.length")


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx, page, errs = await ctx_page(b, 390, 844, True)
        await page.goto(BASE + '#/', wait_until='networkidle'); await page.wait_for_timeout(1000)
        report['css'] = await css_ok(page)
        await page.screenshot(path=str(OUT / f'390-{L}-1-home-onboarding.png'))
        if await page.locator('[data-testid=goal-prompt-invest]').count():
            await page.locator('[data-testid=goal-prompt-invest]').click(); await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / f'390-{L}-2-home-after-onboarding.png'))
        nav = page.locator('[data-testid=nav-map]:visible, [data-testid=to-map]:visible')
        if await nav.count():
            await nav.first.click()
        else:
            await page.goto(BASE + '#/map')
        await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / f'390-{L}-3-map.png'))
        report['map_count_text'] = (await page.inner_text('body'))[:300]
        report['house_pins_kl_view'] = await page.locator('.ab-pill i.hm').count()
        await page.evaluate(f"window.__map.setView([{VIEW[0]}, {VIEW[1]}], {VIEW[2]}, {{animate:false}})")
        await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / f'390-{L}-4-map-landed.png'))
        report['house_pins_outer_view'] = await page.locator('.ab-pill i.hm').count()
        report['dot_pins_outer_view'] = await page.locator('.ab-pill > div > i:not(.hm)').count()
        await page.goto(BASE + f'#/property/{PID}', wait_until='networkidle'); await page.wait_for_timeout(1800)
        await page.screenshot(path=str(OUT / f'390-{L}-5-detail-{PID}.png'))
        await page.screenshot(path=str(OUT / f'390-{L}-5-detail-{PID}-full.png'), full_page=True)
        report['detail_text'] = (await page.inner_text('body'))[:500]
        report['errs_390'] = errs
        await ctx.close()
        ctx, page, errs = await ctx_page(b, 1440, 900, False)
        await page.goto(BASE + '#/map', wait_until='networkidle'); await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / f'1440-{L}-map.png'))
        await page.evaluate("window.__map.setView([3.25, 101.45], 10, {animate:false})")
        await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / f'1440-{L}-map-wide.png'))
        report['map_1440_text'] = (await page.inner_text('body'))[:300]
        report['errs_1440'] = errs
        await b.close()
    print(json.dumps(report, ensure_ascii=False, indent=1))

asyncio.run(main())
