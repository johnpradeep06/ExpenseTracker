# Browser test of the "Home Screen widget" part of Settings against test/dev.js. Run: python3 test/widget_settings_e2e.py
import json, urllib.request as u
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8790'
H = {'Authorization': 'Bearer dev-admin', 'Content-Type': 'application/json'}
post = lambda path, body: json.loads(u.urlopen(u.Request(BASE + path, data=json.dumps(body).encode(), headers=H, method='POST')).read())
res, errs = [], []


def ok(c, l):
    res.append(bool(c))
    print(('  ok ' if c else '  FAIL ') + l)


src = u.urlopen(BASE + '/widget/my-spending-widget.js').read().decode()
ok('https://my-spending-two.vercel.app/api/widget' in src and 'Keychain' in src, 'the widget script is served by the app')
with sync_playwright() as P:
    b = P.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 900}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    ctx.add_init_script("try{localStorage.setItem('spend.alertsAsk',String(Date.now()))}catch(e){}")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/?invite=' + post('/api/admin/invites', {})['code']); pg.wait_for_timeout(500)
    pg.fill('#auth-email', 'widget-set@example.com'); pg.fill('#auth-password', 'widget-set-pw-123'); pg.click('#auth-submit'); pg.wait_for_timeout(1000)
    pg.click('#tour-skip'); pg.wait_for_timeout(800); pg.click('#onboard-done'); pg.wait_for_timeout(2500)
    pg.click('#settings-open'); pg.wait_for_timeout(1200)
    sec = pg.locator('#copy-widget')
    sec.scroll_into_view_if_needed()
    ok(sec.is_visible() and 'Scriptable' in pg.inner_text('[aria-labelledby="set-widget"]'), 'Settings has a Home Screen widget section with the steps')
    ok(pg.locator('.set-steps li').count() == 4, 'four short steps')
    sec.click(); pg.wait_for_timeout(800)
    clip = pg.evaluate("navigator.clipboard.readText()")
    ok('api/widget' in clip and len(clip) > 2000, 'Copy widget script puts the whole script on the clipboard')
    ok('Copied' in sec.inner_text(), 'and the button says it was copied')
    for cls in ('candy', 'retro'):
        pg.evaluate("c => document.documentElement.classList.add(c)", cls); pg.wait_for_timeout(300)
        ok(sec.is_visible() and pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), cls + ' look: the section shows and nothing sticks out sideways')
        pg.evaluate("c => document.documentElement.classList.remove(c)", cls)
    pg.screenshot(path='/tmp/claude-0/s/767309355059/scratchpad/widgets/settings.png', clip={'x': 0, 'y': max(0, pg.locator('[aria-labelledby="set-widget"]').bounding_box()['y'] - 10), 'width': 390, 'height': 420})
    ok(not errs, 'no page errors' + ('' if not errs else ': ' + '; '.join(errs[:3])))
    b.close()
print('\nALL PASSED: %d' % len(res) if all(res) else '\nFAILED: %d of %d' % (len(res) - sum(res), len(res)))
raise SystemExit(0 if all(res) else 1)
