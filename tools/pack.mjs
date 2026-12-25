// node tools/pack.mjs <明文資料夾> <keys.json> <輸出資料夾>
// 只需要公鑰就能加密；解密要使用者的密碼。
import { readFileSync as rf, writeFileSync as wf, existsSync as ex, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createPublicKey, publicEncrypt, randomBytes, createCipheriv, constants } from 'node:crypto';
const [, , src, keys, out] = process.argv;
const pub = createPublicKey({ key: Buffer.from(JSON.parse(rf(keys, 'utf8')).pub, 'base64'), format: 'der', type: 'spki' });
const J = (n) => JSON.parse(rf(`${src}/${n}.json`, 'utf8'));
const sets = (a) => Object.fromEntries(a.map(n => [n, J(n)]));
const opt = (n) => ex(`${src}/${n}.json`) ? J(n) : null;
mkdirSync(out, { recursive: true });
function put(name, obj) {
  const k = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })), c.final(), c.getAuthTag()]);
  const w = publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, k);
  wf(`${out}/${name}.enc`, Buffer.concat([Buffer.from([w.length >> 8, w.length & 255]), w, iv, body]));
  console.log(name, Math.round((body.length) / 1024) + ' KB');
}
put('core', { watch: opt('watch'), positions: opt('positions'), sets: sets(['market', 'inst', 'margin', 'valuation', 'taiex', 'monthly_rev', 'calendar', 'brief', 'thesis', 'catalysts', 'sectors', 'themes']) });
put('history', { sets: sets(['history']) });
put('long', { sets: sets(['long_history']) });
wf(`${out}/index.json`, JSON.stringify({ v: new Date().toISOString() }));
