#!/usr/bin/env python3
"""src → docs。原本的儀表板頁面照用，只換掉外殼。"""
import hashlib, os, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda p: open(os.path.join(R, p), encoding='utf-8').read()
def wr(p, s): open(os.path.join(R, p), 'w', encoding='utf-8').write(s)
P = rd('src/page.html')
css = re.search(r'<style>(.*?)</style>', P, re.S).group(1)
js = re.search(r'<script>\n(.*?)</script>', P, re.S).group(1)
body = P[P.index('</style>') + 8:P.index('<script')]
def rep(s, a, b):
    assert s.count(a) >= 1, a
    return s.replace(a, b)
body = re.sub(r'每個交易日晚間自動更新，需要你的電腦開著 Claude 桌面版。', '每個交易日晚間自動更新。', body)
for l, s in (('我的觀察名單', '觀察'), ('市場情報', '情報'), ('大盤', '大盤'), ('全部台股', '全部'), ('資金動向', '資金')):
    body = rep(body, f'>{l}</button>', f'><span class="l">{l}</span><span class="s">{s}</span></button>')
js = rep(js, '（當天休市，或電腦沒開所以沒更新）', '（當天休市，或還沒更新）')
js = rep(js, 'if (tpe.getHours() < 20)', 'if (tpe.getHours() < 23)')
js = rep(js, "'Failed to load'", "'載入失敗'")
js = rep(js, "cell(r.code, 'hs-muted'); cell(r.name, 'hs-name');\n      cell(price(r.close), 'n'); cell(pct(r.pct), 'n ' + sign(r.pct));\n      cell(pct1(r.d5)", "cell(r.code, 'hs-muted'); cell(r.name, 'hs-name').dataset.code = r.code;\n      cell(price(r.close), 'n'); cell(pct(r.pct), 'n ' + sign(r.pct));\n      cell(pct1(r.d5)")
js = rep(js, "if (p.maxLoss != null) st.title", "const L = ['', '', '股數', '買進價', '收盤', '漲跌幅', '損益', '報酬率', '停損', '距停損', '停利一', '']; [...tr.children].forEach((td, i) => { td.dataset.l = L[i]; });\n      if (p.maxLoss != null) st.title")
intel = rep(rd('src/intel.js'), "'Failed to load'", "'載入失敗'")
app = rd('src/runtime.js') + "\ndocument.addEventListener('hs-start', () => {\n" + intel + '\n' + js + '\n}, { once: true });\n' + rd('src/boot.js')
wr('docs/app.js', app)
wr('docs/app.css', css + rd('src/shell.css'))
ver = hashlib.sha256((app + css + rd('src/shell.css') + body).encode()).hexdigest()[:10]
wr('docs/index.html', f'''<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>台股儀表板</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f3f5f8"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0e141c">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="台股">
<link rel="stylesheet" href="app.css?v={ver}"></head><body>
<main id="lock" class="gate" hidden><h1>台股儀表板</h1><p>輸入密碼解鎖。</p><form id="lock-f"><label>密碼<input id="lock-p" type="password" autocomplete="current-password" required></label><label class="ck"><input id="lock-r" type="checkbox" checked>在這台裝置保持解鎖</label><button id="lock-b">解鎖</button><p class="m" id="lock-m" role="status"></p></form></main>
<main id="setup" class="gate" hidden><h1>設定密碼</h1><p>資料會用這個密碼加密。密碼只留在你的裝置，忘記就無法找回，請先記到安全的地方。</p>
<form id="setup-f"><label>密碼（至少 12 個字）<input id="set-1" type="password" autocomplete="new-password" required></label><label>再輸入一次<input id="set-2" type="password" autocomplete="new-password" required></label><button>產生設定碼</button><p class="m" id="set-m" role="status"></p></form>
<div id="set-done" hidden><p>把下面的設定碼貼給 Claude，就會完成設定。設定碼裡沒有你的密碼。</p><textarea id="set-out" rows="6" readonly aria-label="設定碼"></textarea><p></p><button id="set-copy" type="button">複製設定碼</button></div></main>
<div id="app" hidden><p id="net" role="status" hidden></p>{body}<button id="logout" type="button">鎖定並清除這台裝置的登入</button></div>
<script src="d3.min.js"></script><script src="app.js?v={ver}"></script></body></html>
''')
wr('docs/sw.js', '''const V = 'hs-%s', SHELL = ['./', 'app.js?v=%s', 'app.css?v=%s', 'd3.min.js', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== 'hs-data').map(x => caches.delete(x)))).then(() => self.clients.claim())));
// 先用網路，沒網路才用上次的（資料檔本身是加密的）
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const data = u.pathname.includes('/data/') || u.pathname.endsWith('/keys.json');
  e.respondWith(fetch(e.request).then(async r => { if (r.ok) { const c = await caches.open(data ? 'hs-data' : V); if (data) await c.delete(e.request, { ignoreSearch: true }); await c.put(e.request, r.clone()); } return r; })
    .catch(async () => (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
''' % (ver, ver, ver))
wr('docs/manifest.webmanifest', '{"name":"台股儀表板","short_name":"台股","lang":"zh-Hant","start_url":"./","scope":"./","display":"standalone","background_color":"#0e141c","theme_color":"#0e141c","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]}')
wr('docs/robots.txt', 'User-agent: *\nDisallow: /\n'); wr('docs/.nojekyll', '')
print('built', ver)
