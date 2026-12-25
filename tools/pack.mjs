// node tools/pack.mjs <明文資料夾> <keys.json> <輸出資料夾>
// 只需要公鑰就能加密；解密要使用者的密碼。
// <明文資料夾>/ids.json（可省略）：{"core":"...","history":"...","long":"..."}，編號沒變的檔案不重做。
import { readFileSync as rf, writeFileSync as wf, existsSync as ex, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createPublicKey, publicEncrypt, randomBytes, createCipheriv, constants } from 'node:crypto';
const [, , src, keys, out] = process.argv;
const pub = createPublicKey({ key: Buffer.from(JSON.parse(rf(keys, 'utf8')).pub, 'base64'), format: 'der', type: 'spki' });
const J = (n) => JSON.parse(rf(`${src}/${n}.json`, 'utf8'));
const sets = (a) => Object.fromEntries(a.map(n => [n, J(n)]));
const opt = (n) => ex(`${src}/${n}.json`) ? J(n) : null;
mkdirSync(out, { recursive: true });
const ids = opt('ids') || {}, now = new Date().toISOString();
const old = ex(`${out}/index.json`) ? JSON.parse(rf(`${out}/index.json`, 'utf8')) : {}, f = {};
let n = 0;
function put(name, make) {
  const p = (old.f || {})[name];
  if (p && ids[name] && p.id === ids[name] && ex(`${out}/${name}.enc`)) { f[name] = p; console.log(name, '沒變'); return; }
  const obj = make(); f[name] = { id: ids[name] || null, v: now }; n++;
  const k = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })), c.final(), c.getAuthTag()]);
  const w = publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, k);
  wf(`${out}/${name}.enc`, Buffer.concat([Buffer.from([w.length >> 8, w.length & 255]), w, iv, body]));
  console.log(name, Math.round((body.length) / 1024) + ' KB');
}
put('core', () => ({ watch: opt('watch'), positions: opt('positions'), sets: sets(['market', 'inst', 'margin', 'valuation', 'taiex', 'monthly_rev', 'calendar', 'brief', 'thesis', 'catalysts', 'sectors', 'themes']) }));
put('history', () => ({ sets: sets(['history']) }));
put('long', () => ({ sets: sets(['long_history']) }));
if (n) wf(`${out}/index.json`, JSON.stringify({ v: now, f }));
console.log('changed', n);
