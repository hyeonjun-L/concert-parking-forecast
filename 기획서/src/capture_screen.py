# 그림 5용 화면 캡처: web을 빌드해 띄운 주소(PF_URL, 기본 http://localhost:4173/)를 PC(1280×900)·모바일(375×812)로 찍어요.
# 쓰는 법: cd web && npm run build && npx vite preview --port 4173 (다른 창) → PF_SHOTS=/tmp/shots python3 기획서/src/capture_screen.py
# 캡처 시각의 화면(오늘 날짜·묶음)이 그대로 찍혀요. 공연이 끝난 날을 찍으려면 그날 밤 이후에 실행하세요.
import asyncio, sys
from playwright.async_api import async_playwright
import os
URL=os.environ.get('PF_URL', 'http://localhost:4173/')
OUT=os.environ.get('PF_SHOTS', '/tmp/shots')
os.makedirs(OUT, exist_ok=True)
async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp, mobile in [('desk', {'width':1280,'height':900}, False), ('mob', {'width':375,'height':812}, True)]:
            ctx = await b.new_context(viewport=vp, device_scale_factor=2, is_mobile=mobile, has_touch=mobile, locale='ko-KR', timezone_id='Asia/Seoul')
            pg = await ctx.new_page()
            await pg.goto(URL, wait_until='networkidle')
            await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'{OUT}/{name}_top.png')
            # 검증 기록
            sec = pg.locator('section', has=pg.get_by_role('heading', name='검증 기록'))
            await sec.scroll_into_view_if_needed()
            await pg.wait_for_timeout(500)
            await sec.screenshot(path=f'{OUT}/{name}_verify.png')
            # 12/4~6 묶음 → 12/5
            await pg.get_by_text('12/4~6', exact=True).first.click()
            await pg.wait_for_timeout(800)
            await pg.get_by_text('12/5 (토)', exact=False).first.click()
            await pg.wait_for_timeout(800)
            await pg.evaluate('window.scrollTo(0,0)')
            await pg.screenshot(path=f'{OUT}/{name}_dec5.png')
            await ctx.close()
        await b.close()
asyncio.run(run())
print('done')
