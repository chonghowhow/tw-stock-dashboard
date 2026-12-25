// 解鎖、下載、解密。密碼不會離開這台裝置。
(function () {
  const $ = (id) => document.getElementById(id), S = crypto.subtle, te = new TextEncoder();
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), un = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ITER = 600000, RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  const idb = (mode, fn) => new Promise((ok, no) => { const o = indexedDB.open('hs', 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error);
    o.onsuccess = () => { const t = o.result.transaction('k', mode), r = fn(t.objectStore('k')); t.oncomplete = () => { ok(r && r.result); o.result.close(); }; t.onerror = () => no(t.error); }; });
  const kek = async (pw, salt, iter) => S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await S.importKey('raw', te.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const show = (id) => ['lock', 'setup', 'app'].forEach(x => { $(x).hidden = x !== id; });
  let priv = null, cur = null, busy = false; const have = {};

  async function setup(pw) {
    const kp = await S.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await S.encrypt({ name: 'AES-GCM', iv }, await kek(pw, salt, ITER), await S.exportKey('pkcs8', kp.privateKey));
    return { v: 1, pub: b64(await S.exportKey('spki', kp.publicKey)), iter: ITER, salt: b64(salt), iv: b64(iv), wrapped: b64(wrapped) };
  }
  async function unlock(pw, k) {
    const pk = await S.decrypt({ name: 'AES-GCM', iv: un(k.iv) }, await kek(pw, un(k.salt), k.iter), un(k.wrapped));
    return S.importKey('pkcs8', pk, RSA, false, ['decrypt']);   // 之後無法再匯出
  }
  async function open(name, v) {
    const r = await fetch(`data/${name}.enc?v=${encodeURIComponent(v)}`); if (!r.ok) throw new Error(name + ' ' + r.status);
    const b = new Uint8Array(await r.arrayBuffer()), n = b[0] * 256 + b[1];
    const key = await S.importKey('raw', await S.decrypt(RSA, priv, b.slice(2, 2 + n)), 'AES-GCM', false, ['decrypt']);
    const z = await S.decrypt({ name: 'AES-GCM', iv: b.slice(2 + n, 14 + n) }, key, b.slice(14 + n));
    return JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }
  function use(o) { if ('watch' in o) claude._put('watch', o.watch); if ('positions' in o) claude._put('positions', o.positions); dash._put(o.sets); }
  async function refresh() {
    if (!priv || busy) return; busy = true;
    try {
      const m = await (await fetch('data/index.json', { cache: 'no-store' })).json();
      if (m.v !== cur) {
        const get = async (n) => { const v = m.f[n].v; if (have[n] === v) return; const o = await open(n, v); return () => { use(o); have[n] = v; }; };
        (await Promise.all([get('core'), get('history')])).forEach(f => f && f()); cur = m.v;
        get('long').then(f => f && f(), () => dash._put({ long_history: null }));
      }
      $('net').hidden = true;
    } catch (e) {
      console.error(e); $('net').textContent = cur ? '現在連不上網路，顯示的是上次的資料。' : '資料載入失敗，請檢查網路後重新整理。'; $('net').hidden = false;
      if (!cur) dash._put({ market: null, history: null, calendar: null, taiex: null });
    } finally { busy = false; }
  }
  function start() { show('app'); document.dispatchEvent(new Event('hs-start')); refresh(); }

  $('lock-f').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const m = $('lock-m'), b = $('lock-b'); m.textContent = '解鎖中…'; b.disabled = true;
    try { priv = await unlock($('lock-p').value, window.HS_KEYS); $('lock-p').value = ''; if ($('lock-r').checked) await idb('readwrite', s => s.put({ k: priv, pub: window.HS_KEYS.pub }, 'priv')).catch(() => {}); m.textContent = ''; start(); }
    catch (e) { m.textContent = '密碼不對，請再試一次。'; $('lock-p').select(); }
    b.disabled = false;
  });
  $('setup-f').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const p = $('set-1').value, m = $('set-m');
    if (p.length < 12) { m.textContent = '密碼至少要 12 個字。用幾個不相關的詞組成一句最好記。'; return; }
    if (p !== $('set-2').value) { m.textContent = '兩次輸入的密碼不一樣。'; return; }
    m.textContent = '產生中…'; const k = await setup(p); $('set-out').value = JSON.stringify(k); $('set-done').hidden = false; $('setup-f').hidden = true;
  });
  $('set-copy').addEventListener('click', async () => { const t = $('set-out'); try { await navigator.clipboard.writeText(t.value); } catch (e) { t.select(); document.execCommand('copy'); } $('set-copy').textContent = '已複製'; });
  $('logout').addEventListener('click', async () => { await idb('readwrite', s => s.delete('priv')).catch(() => {}); location.reload(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('online', refresh);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  (async () => {
    try { const r = await fetch('keys.json', { cache: 'no-cache' }); window.HS_KEYS = r.ok ? await r.json() : null; if (!r.ok && r.status !== 404) throw 0; }
    catch (e) { show('lock'); $('lock-m').textContent = '連不上網站，請檢查網路後重新整理。'; return; }
    if (!window.HS_KEYS) { show('setup'); return; }
    const s = await idb('readonly', s => s.get('priv')).catch(() => null);
    if (s && s.pub === window.HS_KEYS.pub) { priv = s.k; start(); } else { show('lock'); }
  })();
})();
