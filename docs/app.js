// 讓原本儀表板的程式能在一般網站上執行：資料、計算、名單儲存
window.dash = (function () {
  const D = {}, C = {}, memo = new Map(), subs = [];
  let ver = 0, queued = false;
  const params = {}; try { Object.assign(params, JSON.parse(sessionStorage.getItem('hs-params') || '{}')); } catch (e) {}
  const wait = (v) => ({ status: 'loading', data: v });
  function data(id) {
    if (C[id]) {
      const m = memo.get(id); if (m && m.ver === ver) return m.out;
      const ins = C[id].inputs.map(data); let out;
      if (ins.some(x => x.status === 'error')) out = { status: 'error', data: [] };
      else if (ins.some(x => x.status !== 'ok')) out = wait([]);
      else { try { out = { status: 'ok', data: C[id].fn(...ins.map(x => x.data)) }; } catch (e) { console.error(id, e); out = { status: 'error', data: [] }; } }
      memo.set(id, { ver, out }); return out;
    }
    return D[id] || wait([]);
  }
  const run = () => { queued = false; subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; later(); } });
  return {
    data, calc: (id, c) => { C[id] = c; }, onData: (f) => { subs.push(f); f(); },
    colors: ['#3b7dd8', '#e08a1e', '#8a63d2', '#1a9e96', '#c2528b'],
    params: () => ({ ...params }), setParams: (p) => { Object.assign(params, p); try { sessionStorage.setItem('hs-params', JSON.stringify(params)); } catch (e) {} },
    setLink: (n) => { const u = '#' + n; if (location.hash === u) return; n === 'detail' ? history.pushState(null, '', u) : history.replaceState(null, '', u); scrollTo(0, 0); },
    _put: (o) => { Object.entries(o).forEach(([k, v]) => { D[k] = v === null ? { status: 'error', data: [] } : { status: 'ok', data: v }; }); ver++; later(); }
  };
})();
// 手機的返回鍵：從個股頁回到清單
addEventListener('popstate', () => { const d = document.getElementById('detail'), b = document.getElementById('d-back'); if (d && !d.hidden && b && location.hash !== '#detail') b.click(); });

window.claude = (function () {
  const docs = {}, subs = {};
  const KEY = 'hs-watch-edit';   // 在這台裝置改過的名單；資料檔裡的名單有更新時以較新的為準
  const snap = (v) => ({ exists: v != null, data: () => v });
  const emit = (n) => (subs[n] || []).forEach(f => f(snap(docs[n])));
  const doc = (n) => ({
    onSnapshot: (f) => { (subs[n] = subs[n] || []).push(f); f(snap(docs[n])); return () => {}; },
    set: async (v) => { docs[n] = v; if (n === 'watch') localStorage.setItem(KEY, JSON.stringify(v)); emit(n); }
  });
  return {
    use: async (n) => n === 'user' ? { id: async () => 'me' } : { collection: () => ({ doc }) },
    _put: (n, v) => {
      if (n === 'watch') { try { const e = JSON.parse(localStorage.getItem(KEY)); if (e && (!v || String(e.updated) > String(v.updated))) v = e; } catch (e) {} }
      docs[n] = v; emit(n);
    }
  };
})();

document.addEventListener('hs-start', () => {
window.hsIntel = (function () {
  const wired = {}, opened = new Map();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const arr = (x) => Array.isArray(x) ? x : (typeof x === 'string' ? (() => { try { const v = JSON.parse(x); return Array.isArray(v) ? v : []; } catch (e) { return []; } })() : []);
  const fmtD = (s) => { const p = String(s || '').split('-'); return p.length === 3 ? `${+p[1]}/${+p[2]}` : String(s || ''); };
  const failBox = (box) => { box.replaceChildren(); const f = el('div', 'hs-fail', '載入失敗'); box.appendChild(f); };

  const sec = (host, id, title, note, bodyId, cls) => {
    const s = el('section', 'hs-card'); s.id = id; s.appendChild(el('h2', null, title));
    if (note) { const n = el('p', 'hs-note', note); n.id = id + '-note'; s.appendChild(n); }
    const b = el('div', cls || ''); b.id = bodyId; s.appendChild(b); host.appendChild(s);
  };
  const clicks = (host, od) => host.addEventListener('click', (ev) => { const a = ev.target.closest('[data-code]'); if (a) od(a.dataset.code); });
  function wireHome(main, side, od) {
    const b = el('div'); b.id = 'in-brief-list'; const n = el('p', 'hs-note'); n.id = 'in-brief-note'; main.append(b, n);
    sec(side, 'in-cal', '接下來的重要事件', '', 'in-cal-box'); clicks(main, od); wired.home = true;
  }
  function wireSec(host, od) {
    sec(host, 'in-themes', '概念股亮點', '「短線動能」看最近的盤面和法人買賣，「明年看法」看各家投顧的 2027 年展望。有亮點不代表適合現在買，請一併看風險。', 'in-themes-list');
    sec(host, 'in-sec', '產業觀察', '你的持股和自選股相關的產業。', 'in-sec-list');
    clicks(host, od); wired.sec = true;
  }
  // 可展開的一列；重畫時記得哪些是開著的
  function fold(key, title, def) {
    const d = el('details', 'hs-fold'), s = el('summary'), body = el('div', 'bd');
    if (title instanceof Node) s.appendChild(title); else s.textContent = title;
    d.open = opened.has(key) ? opened.get(key) : !!def; d.append(s, body);
    s.addEventListener('click', () => opened.set(key, !d.open));   // 點下去的當下就記住，不等 toggle
    return { el: d, body };
  }
  const mood = (t) => el('span', 'hs-mood ' + (t === '偏多' ? 'hs-up' : t === '偏空' ? 'hs-dn' : 'hs-muted'), t);

  function drawBrief() {
    const box = document.getElementById('in-brief-list'), note = document.getElementById('in-brief-note');
    const d = dash.data('brief');
    if (d.status !== 'ok') { if (d.status === 'error') failBox(box); else box.replaceChildren(el('div', 'hs-empty', '載入中…')); return; }
    const rows = [...d.data].sort((a, b) => a.order - b.order);
    note.textContent = rows.length ? '紅字是對台股偏多，綠字是偏空。由 Claude 整理公開新聞與官方資料，是分析，不是買賣建議。' : '目前沒有內容。';
    box.replaceChildren();
    rows.forEach((r, i) => {
      const h = el('div', 'hs-news'), m = el('div', 'meta'); m.append(mood(r.impact), el('span', 'hs-muted', `${r.cat}・${fmtD(r.date)}`));
      h.append(m, el('h2', null, r.title));
      const f = fold('b-' + r.title, h, i === 0); f.body.appendChild(el('p', 'hs-in-text', r.text)); box.appendChild(f.el);
    });
  }

  function thesisBody(c, t) {
    c.appendChild(el('h3', 'hs-in-h', '追蹤指標'));
    const S = { ok: '成立', bad: '轉弱' };
    arr(t.kpis).forEach(k => {
      const row = el('div', 'hs-in-kpi'); row.appendChild(el('span', 'hs-in-st ' + (S[k.status] ? k.status : 'watch'), S[k.status] || '留意'));
      const tx = el('div'); tx.append(el('b', null, k.name), el('div', 'hs-muted', k.note)); row.appendChild(tx); c.appendChild(row);
    });
    [['買進理由', t.points], ['風險', t.risks]].forEach(([h, v]) => { c.appendChild(el('h3', 'hs-in-h', h)); const ul = el('ul', 'hs-in-ul'); arr(v).forEach(s => ul.appendChild(el('li', null, s))); c.appendChild(ul); });
    c.appendChild(el('p', 'hs-muted', `目標：${t.goal}・重新檢視：${t.review}・更新於 ${String(t.updated).replace(/-/g, '/')}`));
  }

  // （三）21:30 → 週三 21:30；前 → 1/10 前
  const whenText = (r) => { const w = String(r.when || '').trim().replace(/^（([一二三四五六日])）\s*/, '週$1 ').trim(); return w.startsWith('前') ? `${fmtD(r.date)} ${w}` : w; };
  function drawCal() {
    const box = document.getElementById('in-cal-box');
    const d = dash.data('catalysts');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const now = new Date(Date.now() + (new Date().getTimezoneOffset() + 480) * 60000);
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const rows = d.data.filter(r => String(r.date) >= today).sort((a, b) => a.date < b.date ? -1 : 1);
    box.replaceChildren();
    if (!rows.length) { box.appendChild(el('div', 'hs-empty', '目前沒有登錄的未來事件。')); return; }
    const row = (r) => {
      const h = el('div', 'hs-ev'), t = el('div'); t.append(el('b', null, r.event), el('div', 'hs-muted', [r.region, whenText(r), r.level === '高' ? '影響大' : ''].filter(Boolean).join('・')));
      h.append(el('span', 'd', fmtD(r.date)), t); const f = fold('e-' + r.id, h); f.body.appendChild(el('p', 'hs-in-text', r.why)); return f.el;
    };
    rows.slice(0, 5).forEach(r => box.appendChild(row(r)));
    if (rows.length > 5) { const f = fold('e-more', `之後還有 ${rows.length - 5} 件`); f.el.classList.add('more'); rows.slice(5).forEach(r => f.body.appendChild(row(r))); box.appendChild(f.el); }
  }

  function drawSec() {
    const box = document.getElementById('in-sec-list');
    const d = dash.data('sectors'), m = dash.data('market');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const M = m.status === 'ok' ? new Map(m.data.map(r => [r.code, r])) : new Map();
    box.replaceChildren();
    d.data.forEach(s => {
      const head = el('div', 'hs-row'); head.append(el('b', null, s.sector), mood(s.stance));
      const f = fold('s-' + s.sector, head), c = f.body;
      const p = el('p', 'hs-in-text', s.summary); p.dataset.field = 'summary'; c.appendChild(p);
      c.appendChild(el('h3', 'hs-in-h', '推動因素'));
      const a = el('ul', 'hs-in-ul'); arr(s.drivers).forEach(x => a.appendChild(el('li', null, x))); c.appendChild(a);
      c.appendChild(el('h3', 'hs-in-h', '風險'));
      const b = el('ul', 'hs-in-ul'); arr(s.risks).forEach(x => b.appendChild(el('li', null, x))); c.appendChild(b);
      const cs = el('div', 'hs-in-codes');
      arr(s.codes).forEach(code => { const r = M.get(code); const bt = el('button', 'hs-chip', r ? `${code} ${r.name}` : code); bt.dataset.code = code; cs.appendChild(bt); });
      c.appendChild(cs);
      box.appendChild(f.el);
    });
  }

  function drawThemes() {
    const box = document.getElementById('in-themes-list');
    const d = dash.data('themes'), m = dash.data('market');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const M = m.status === 'ok' ? new Map(m.data.map(r => [r.code, r])) : new Map();
    const stars = (n) => n > 0 ? '★'.repeat(n) + '☆'.repeat(3 - n) : '轉弱';
    box.replaceChildren();
    [...d.data].sort((a, b) => a.order - b.order).forEach(t => {
      const head = el('div', 'hs-row'); head.append(el('b', null, t.theme), el('span', 'hs-muted', `短線 ${stars(t.momentum)}　明年 ${stars(t.consensus)}`));
      const f = fold('t-' + t.theme, head), c = f.body;
      c.appendChild(el('h3', 'hs-in-h', '訊號'));
      const s = el('p', 'hs-in-text', t.signal); s.dataset.field = 'signal'; c.appendChild(s);
      c.appendChild(el('h3', 'hs-in-h', '原因'));
      c.appendChild(el('p', 'hs-in-text', t.why));
      c.appendChild(el('h3', 'hs-in-h', '風險'));
      c.appendChild(el('p', 'hs-in-text', t.risk));
      const cs = el('div', 'hs-in-codes');
      arr(t.codes).forEach(code => {
        const r = M.get(code);
        const bt = el('button', 'hs-chip', r ? `${code} ${r.name}` : code); bt.dataset.code = code;
        if (r && r.pct != null) { const sp = el('span', r.pct > 0 ? 'hs-up' : r.pct < 0 ? 'hs-dn' : '', ` ${r.pct > 0 ? '+' : ''}${d3.format('.1%')(r.pct)}`); bt.appendChild(sp); }
        cs.appendChild(bt);
      });
      c.appendChild(cs);
      box.appendChild(f.el);
    });
  }

  function draw(p) {
    if (!wired[p]) return;
    if (p === 'home') { drawBrief(); drawCal(); } else { drawThemes(); drawSec(); }
  }
  return { wireHome, wireSec, draw, fold, thesisBody };
})();

const HS_THEMES = [["晶圓代工", ["2330", "2303"]], ["IC設計/ASIC", ["2454", "3661"]], ["記憶體", ["2344", "2408", "2337"]], ["AI伺服器組裝", ["2317", "2382"]], ["散熱", ["3017", "3324"]], ["電源", ["2308", "2301"]], ["CCL銅箔基板", ["2383", "6274"]], ["玻纖布", ["1802", "1815"]], ["PCB/載板", ["3037", "2368"]], ["矽光子/光通訊", ["4979", "3081"]], ["被動元件", ["2327", "2492"]], ["功率半導體", ["2481", "5425"]], ["半導體設備", ["3131", "6187"]], ["貨櫃航運", ["2603", "2609"]], ["航空", ["2618", "2610"]], ["金控", ["2891", "2881"]], ["電信", ["2412", "3045"]], ["生技", ["6446", "6472"]], ["紡織成衣", ["1476", "1477"]], ["鋼鐵", ["2002", "2027"]], ["重電", ["1519", "1503"]], ["軍工/無人機", ["2634", "8033"]], ["機器人/自動化", ["2049", "1590"]]];
const HS_THEME_OF = new Map(HS_THEMES.flatMap(([t, cs]) => cs.map(c => [c, t])));
const HS_THEME_ORDER = new Map(HS_THEMES.map(([t], i) => [t, i]));
const HS_DEFAULT = [];
const hsArr = (x) => {
  if (Array.isArray(x)) return x;
  if (x == null) return [];
  if (typeof x === 'string') { try { const v = JSON.parse(x); if (Array.isArray(v)) return v; } catch (e) {} return x.split(',').map(t => t === '' || t === 'null' ? null : +t); }
  if (typeof x === 'object') { const k = Object.keys(x).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b); return k.map(i => x[i]); }
  return [];
};
const hsPref = (code) => /^\d{4}[A-Z]/.test(code);

dash.calc('breadth', {
  title: '漲跌家數',
  description: '全部上市櫃股票（不含特別股）的上漲、下跌、平盤家數與總成交值',
  inputs: ['market'],
  fn: (market) => {
    const s = market.filter(r => !/^\d{4}[A-Z]/.test(r.code));
    return [{ n: market.length, up: s.filter(r => r.chg > 0).length, down: s.filter(r => r.chg < 0).length,
      flat: s.filter(r => !(r.chg > 0) && !(r.chg < 0)).length, value: market.reduce((a, r) => a + r.value, 0) }];
  }
});

dash.calc('by_industry', {
  title: '產業表現',
  description: '各產業股票（不含特別股）的平均漲跌幅、上漲與下跌家數、成交值合計',
  inputs: ['market'],
  fn: (market) => {
    const g = new Map();
    market.filter(r => !/^\d{4}[A-Z]/.test(r.code)).forEach(r => {
      if (!g.has(r.industry)) g.set(r.industry, []);
      g.get(r.industry).push(r);
    });
    return [...g].map(([industry, rs]) => {
      const p = rs.filter(r => r.pct != null);
      return { industry, n: rs.length, up: rs.filter(r => r.chg > 0).length, down: rs.filter(r => r.chg < 0).length,
        avg: p.length ? p.reduce((a, r) => a + r.pct, 0) / p.length : 0, value: rs.reduce((a, r) => a + r.value, 0) };
    }).sort((a, b) => b.avg - a.avg);
  }
});

dash.calc('indicators', {
  title: '個股技術指標',
  description: '每檔股票由近 60 日收盤價算出 5／20／60 日漲跌、5／20 日均線、14 日 RSI（簡單平均），由三大法人資料算出外資與投信近 5 日買賣超（張），以及當日成交量相對 20 日均量的倍數。沒成交的日子沿用前一日收盤。',
  inputs: ['market', 'history', 'inst'],
  fn: (market, history, inst) => {
    const H = new Map(history.map(r => [r.code, r]));
    const I = new Map(inst.map(r => [r.code, r]));
    const sum = (a) => a.reduce((s, x) => s + (x || 0), 0);
    return market.map(m => {
      const h = H.get(m.code), i = I.get(m.code);
      const out = { code: m.code, name: m.name, close: m.close, pct: m.pct, vol: m.vol,
        d5: null, d20: null, d60: null, ma5: null, ma20: null, rsi: null, vratio: null, f5: null, t5: null, hi60: null, lo60: null };
      if (h) {
        const c = []; let last = null;
        hsArr(h.c).forEach(v => { if (v != null) last = v; c.push(last); });
        const n = c.length, now = c[n - 1];
        const ago = (k) => (n > k && c[n - 1 - k] != null && now != null) ? now / c[n - 1 - k] - 1 : null;
        out.d5 = ago(5); out.d20 = ago(20); out.d60 = c[0] != null && now != null && n >= 60 ? now / c[0] - 1 : null;
        const ma = (k) => { const s = c.slice(-k); return s.length === k && s.every(x => x != null) ? s.reduce((a, b) => a + b, 0) / k : null; };
        out.ma5 = ma(5); out.ma20 = ma(20);
        const valid = c.filter(x => x != null);
        if (valid.length) { out.hi60 = Math.max(...valid); out.lo60 = Math.min(...valid); }
        if (n >= 15 && c[n - 15] != null) {
          let g = 0, l = 0;
          for (let k = n - 14; k < n; k++) { const d = c[k] - c[k - 1]; if (d > 0) g += d; else l -= d; }
          out.rsi = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
        }
        const v20 = hsArr(h.v).slice(-20).filter(x => x != null);
        const avg = v20.length ? sum(v20) / v20.length : 0;
        out.vratio = avg > 0 && m.vol != null ? m.vol / avg : null;
      }
      if (i) { out.f5 = sum(hsArr(i.f).slice(-5)); out.t5 = sum(hsArr(i.t).slice(-5)); }
      return out;
    });
  }
});

dash.calc('flow', {
  title: '個股資金動向',
  description: '每檔股票（不含特別股）外資、投信近 5 日買賣超張數與估算金額（張數×當日收盤價，億元）、到最新一日為止的連續買超天數與期間金額、5 日漲跌，以及當日成交量相對 20 日均量的倍數。',
  inputs: ['market', 'inst', 'history'],
  fn: (market, inst, history) => hsFlowRows(market, inst, history)
});
function hsFlowRows(market, inst, history) {
    const I = new Map(inst.map(r => [r.code, r])), H = new Map(history.map(r => [r.code, r]));
    return market.filter(m => !/^\d{4}[A-Z]/.test(m.code)).map(m => {
      const i = I.get(m.code), h = H.get(m.code);
      const hc = h ? hsArr(h.c) : [], hv = h ? hsArr(h.v) : [];
      const cl = []; let last = null; hc.forEach(v => { if (v != null) last = v; cl.push(last); });
      const px = (k) => cl[cl.length - 1 - k] ?? m.close;   // close k days ago
      const f = i ? hsArr(i.f) : [], t = i ? hsArr(i.t) : [];
      const amt = (arr, n) => { let s = 0; for (let k = 0; k < n && k < arr.length; k++) { const p = px(k); if (p != null) s += (arr[arr.length - 1 - k] || 0) * p / 1e5; } return s; };
      const streak = (arr) => { let n = 0; for (let k = arr.length - 1; k >= 0 && (arr[k] || 0) > 0; k--) n++; return n; };
      const fs = streak(f), ts = streak(t);
      const v20 = hv.slice(-20).filter(x => x != null);
      const avg = v20.length ? v20.reduce((a, b) => a + b, 0) / v20.length : 0;
      const c5 = cl.length > 5 ? cl[cl.length - 6] : null;
      return { code: m.code, name: m.name, industry: m.industry, close: m.close, pct: m.pct, vol: m.vol,
        f5: f.slice(-5).reduce((a, b) => a + (b || 0), 0), t5: t.slice(-5).reduce((a, b) => a + (b || 0), 0),
        f5amt: amt(f, 5), t5amt: amt(t, 5), fstreak: fs, tstreak: ts, fsamt: amt(f, fs), tsamt: amt(t, ts),
        d5: c5 && m.close != null ? m.close / c5 - 1 : null, vratio: avg > 0 && m.vol != null ? m.vol / avg : null };
    });
}

dash.calc('flow_by_industry', {
  title: '產業法人資金流向',
  description: '各產業（不含特別股）外資＋投信近 5 日買賣超估算金額（億元，張數×當日收盤價）加總。',
  inputs: ['market', 'inst', 'history'],
  fn: (market, inst, history) => {
    const flow = hsFlowRows(market, inst, history);
    const g = new Map();
    flow.forEach(r => { const o = g.get(r.industry) || { industry: r.industry, f: 0, t: 0, n: 0 }; o.f += r.f5amt; o.t += r.t5amt; o.n++; g.set(r.industry, o); });
    return [...g.values()].map(o => ({ ...o, total: o.f + o.t })).sort((a, b) => b.total - a.total);
  }
});

dash.calc('market_val', {
  title: '收盤行情與估值',
  description: '全部台股收盤行情，加上最新一日的本益比、殖利率（%）、股價淨值比；本益比空白代表虧損或沒有資料。',
  inputs: ['market', 'valuation'],
  fn: (market, valuation) => {
    const V = new Map(valuation.map(r => [r.code, r]));
    return market.map(m => { const v = V.get(m.code) || {}; return { ...m, pe: v.pe ?? null, dy: v.dy ?? null, pb: v.pb ?? null }; });
  }
});

(function () {
  const $ = (id) => document.getElementById(id);
  const int = d3.format(','), f1 = d3.format(',.1f'), f2 = d3.format(',.2f');
  const pct = (x) => x == null ? '—' : (x > 0 ? '+' : '') + d3.format('.2%')(x);
  const pct1 = (x) => x == null ? '—' : (x > 0 ? '+' : '') + d3.format('.1%')(x);
  const sint = (x) => x == null ? '—' : (x > 0 ? '+' : '') + int(x);
  const price = (v) => v == null ? '—' : v >= 1000 ? int(Math.round(v)) : f2(v);
  const sign = (x) => x > 0 ? 'hs-up' : x < 0 ? 'hs-dn' : '';
  document.querySelector('.hs').style.setProperty('--hs-c0', dash.colors[0]);
  document.querySelector('.hs').style.setProperty('--hs-c1', dash.colors[1]);
  document.querySelector('.hs').style.setProperty('--hs-c2', dash.colors[2]);

  // ---------- watchlist store ----------
  let pos = null, posAsOf = null;
  let watch = HS_DEFAULT.slice(), watchRef = null, canSave = false, storeNote = '';
  const LS = 'hs-watch';
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (Array.isArray(s)) watch = s; } catch (e) {}
  (async () => {
    try {
      const db = await claude.use('db'); const user = await claude.use('user');
      if (!db || !user) { storeNote = '這個檢視無法存到帳號，名單只存在這個瀏覽器。'; canSave = true; redraw(); return; }
      const id = await user.id();
      watchRef = db.collection('data/users/' + id).doc('watch');
      db.collection('data/users/' + id).doc('positions').onSnapshot((snap) => {
        const d = snap.exists ? snap.data() : null;
        pos = d && Array.isArray(d.items) ? d.items : []; posAsOf = d && d.updated || null; redraw();
      }, () => {});
      canSave = true;
      watchRef.onSnapshot((snap) => {
        const d = snap.exists ? snap.data() : null;
        if (d && Array.isArray(d.codes)) watch = d.codes.filter(c => typeof c === 'string');
        redraw();
      }, () => { storeNote = '暫時無法讀取已存的名單。'; redraw(); });
    } catch (e) { storeNote = '這個檢視無法存到帳號，名單只存在這個瀏覽器。'; canSave = true; redraw(); }
  })();
  async function saveWatch(next) {
    const prev = watch; watch = next; redraw();
    try { localStorage.setItem(LS, JSON.stringify(next)); } catch (e) {}
    if (!watchRef) return true;
    try { await watchRef.set({ codes: next, updated: new Date().toISOString() }); return true; }
    catch (e) { watch = prev; redraw(); msg('沒有存成功，請稍後再試。'); return false; }
  }
  const inWatch = (c) => watch.includes(c);
  const toggleWatch = (c) => saveWatch(inWatch(c) ? watch.filter(x => x !== c) : watch.concat(c));

  // ---------- pages ----------
  let page = 'home', lastTab = 'home', cur = null, lastY = 0, dsub = 'px';
  const TITLE = { home: '市場重點', hold: '我的持股', watch: '自選股', mkt: '市場', flow: '市場', sec: '市場', all: '搜尋股票' }, MK = ['mkt', 'flow', 'sec'];
  const built = {};
  function ensure(p) {
    if (built[p]) return;
    const host = p === 'detail' ? $('detail') : $('tab-' + p);
    const tp = $('tpl-' + p); if (tp) host.appendChild(tp.content.cloneNode(true));
    built[p] = true;
    ({ home: wireHome, hold: wireHold, watch: wireWatch, mkt: wireMkt, all: wireAll, flow: wireFlow, sec: wireSec, detail: wireDetail })[p]();
  }
  function show(p) {
    page = p;
    if (p !== 'detail') lastTab = p;
    $('top').hidden = p === 'detail'; $('ttl').textContent = TITLE[p] || ''; $('mk-sub').hidden = !MK.includes(p);
    $('mk-sub').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === p)));
    Object.keys(TITLE).forEach(t => { $('tab-' + t).hidden = p !== t; }); $('detail').hidden = p !== 'detail';
    document.querySelectorAll('.hs-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === (MK.includes(lastTab) ? 'mkt' : lastTab))));
    ensure(p);
    dash.setLink(p === 'detail' ? 'detail' : 'tab-' + p);
    redraw();
  }
  function openDetail(code) {
    if (cur !== code) { pr.range = '3m'; pr.iv = 'd'; dsub = 'px'; }
    if (page !== 'detail') lastY = window.scrollY;
    cur = code; dash.setParams({ stock: code });
    show('detail');
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll('.hs-tab').forEach(b => b.addEventListener('click', () => show(b.dataset.t)));
  $('mk-sub').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-v]'); if (b) show(b.dataset.v); });

  function redraw() {
    drawAsof();
    if (page === 'watch' && built.watch) drawWatch();
    if (page === 'all' && built.all) drawAll();
    if (page === 'flow' && built.flow) drawFlow();
    if (page === 'mkt' && built.mkt) drawMkt();
    if (page === 'home' && built.home) { drawStrip(); window.hsIntel.draw('home'); }
    if (page === 'hold' && built.hold) drawHold();
    if (page === 'sec' && built.sec) { drawSummary(); drawIndustry(); window.hsIntel.draw('sec'); }
    if (page === 'detail' && built.detail) drawDetail();
  }
  dash.onData(redraw);

  function drawAsof() {
    const c = dash.data('calendar'), fr = $('fresh');
    if (c.status !== 'ok') { $('asof').textContent = c.status === 'error' ? '' : '—'; fr.hidden = true; return; }
    const p = c.data.find(r => r.kind === 'price'), u = c.data.find(r => r.kind === 'updated');
    const pl = p ? hsArr(p.list) : [], d = pl[pl.length - 1];
    $('asof').textContent = d ? `${+d.slice(5, 7)}/${+d.slice(8)}（${'日一二三四五六'[new Date(d + 'T00:00:00Z').getUTCDay()]}）收盤` : '';
    const ul = u ? hsArr(u.list) : [], ut = ul[0] ? new Date(ul[0]) : null;
    // most recent weekday whose 19:00 (Taipei) has passed
    const now = new Date(), tpe = new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
    const exp = new Date(tpe); if (tpe.getHours() < 19) exp.setDate(exp.getDate() - 1);
    while (exp.getDay() === 0 || exp.getDay() === 6) exp.setDate(exp.getDate() - 1);
    const expS = `${exp.getFullYear()}-${String(exp.getMonth() + 1).padStart(2, '0')}-${String(exp.getDate()).padStart(2, '0')}`;
    const stale = d && d < expS;
    let txt = '';
    if (ut && !isNaN(ut)) {
      const h = Math.max(0, (now - ut) / 3600000);
      const ago = h < 1 ? '不到 1 小時前' : h < 24 ? `${Math.floor(h)} 小時前` : `${Math.floor(h / 24)} 天前`;
      const ut8 = new Date(ut.getTime() + (ut.getTimezoneOffset() + 480) * 60000);
      txt = `更新於 ${ut8.getMonth() + 1}/${ut8.getDate()} ${String(ut8.getHours()).padStart(2, '0')}:${String(ut8.getMinutes()).padStart(2, '0')}（${ago}）`;
    }
    if (stale) txt += (txt ? '・' : '') + `還沒有 ${+expS.slice(5, 7)}/${+expS.slice(8)} 的資料（休市，或還沒更新）`;
    fr.textContent = txt; fr.hidden = !txt; fr.classList.toggle('stale', !!stale);
  }

  const fail = (el) => { el.replaceChildren(); const f = document.createElement('div'); f.className = 'hs-fail'; f.textContent = '載入失敗'; el.appendChild(f); };
  const msg = (t) => { const el = $('w-msg'); if (el) el.textContent = t; };

  // ---------- watch tab ----------
  let wKey = null, wDir = 1, wGrp = 'theme';
  try { const g = localStorage.getItem('hs-wgrp'); if (['theme', 'ind', 'none'].includes(g)) wGrp = g; } catch (e) {}
  function wireWatch() {
    const gs = $('w-grp');
    gs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === wGrp)));
    gs.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-v]'); if (!b) return;
      wGrp = b.dataset.v; try { localStorage.setItem('hs-wgrp', wGrp); } catch (e) {}
      gs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      drawWatch();
    });
    const add = () => {
      const m = dash.data('market'); if (m.status !== 'ok') return;
      const raw = $('w-in').value.trim(); if (!raw) return;
      const first = raw.split(/\s+/)[0];
      const hit = m.data.find(r => r.code === first.toUpperCase()) || m.data.find(r => r.name === raw || r.name === first) || m.data.find(r => r.name.includes(raw));
      if (!hit) { msg(`找不到「${raw}」，請輸入股票代號或完整名稱。`); return; }
      if (inWatch(hit.code)) { msg(`${hit.code} ${hit.name} 已經在名單裡。`); return; }
      saveWatch(watch.concat(hit.code)).then(ok => { if (ok) { msg(`已加入 ${hit.code} ${hit.name}。`); $('w-in').value = ''; } });
    };
    $('w-add').addEventListener('click', add);
    $('w-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    $('w-edit').addEventListener('click', () => { const on = $('watch').classList.toggle('editing'); $('w-addrow').hidden = !on; $('w-edit').textContent = on ? '完成' : '編輯名單'; $('w-edit').setAttribute('aria-pressed', String(on)); $('w-edit').setAttribute('aria-expanded', String(on)); if (!on) msg(''); });
    $('w-table').querySelector('thead').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-k]'); if (!b) return;
      if (wKey === b.dataset.k) wDir = -wDir; else { wKey = b.dataset.k; wDir = ['code', 'name'].includes(wKey) ? 1 : -1; }
      drawWatch();
    });
    $('w-table').querySelector('tbody').addEventListener('click', (ev) => {
      const x = ev.target.closest('.hs-x');
      if (x) { ev.stopPropagation(); const c = x.dataset.code; const r = (dash.data('market').data || []).find(r => r.code === c); saveWatch(watch.filter(v => v !== c)).then(ok => ok && msg(`已移除 ${c} ${r ? r.name : ''}。`)); return; }
      const tr = ev.target.closest('tr[data-key]'); if (tr) openDetail(tr.dataset.key);
    });
  }
  let listFilled = false;
  // ---------- home ----------
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function wireHome() { window.hsIntel.wireHome($('hm-main'), $('hm-side'), openDetail); }
  function drawStrip() {
    const d = dash.data('taiex'), box = $('hm-strip'); if (d.status !== 'ok') return;
    const L = [...d.data].sort((a, b) => a.date < b.date ? -1 : 1).pop(); box.replaceChildren(); if (!L) return;
    const it = (l, v, sub, x) => { const w = E('div'); w.append(E('div', 'hs-label', l), E('div', 'v', v), E('div', 'hs-sub ' + sign(x), sub)); box.appendChild(w); };
    const r = (c, chg) => c != null && chg != null ? pct(chg / (c - chg)) : '—';
    it('加權指數', L.c == null ? '—' : f2(L.c), r(L.c, L.chg), L.chg);
    it('櫃買指數', L.otc == null ? '—' : f2(L.otc), r(L.otc, L.otc_chg), L.otc_chg);
    it('外資（億）', L.f == null ? '—' : sint(Math.round(L.f)), L.f == null ? '' : L.f > 0 ? '買超' : L.f < 0 ? '賣超' : '持平', L.f);
  }

  // ---------- holdings ----------
  function wireHold() { $('h-list').addEventListener('click', (ev) => { const a = ev.target.closest('[data-code]'); if (a) openDetail(a.dataset.code); }); }
  function drawHold() {
    const ind = dash.data('indicators'), th = dash.data('thesis'), box = $('h-list'), tot = $('p-tot');
    if (ind.status === 'error') { tot.replaceChildren(); fail(box); return; }
    if (ind.status !== 'ok') { box.replaceChildren(E('div', 'hs-empty', '載入中…')); return; }
    const I = new Map(ind.data.map(r => [r.code, r])), T = th.status === 'ok' ? th.data : [], list = pos || [];
    let tc = 0, tv = 0, tpl = 0, all = true;
    box.replaceChildren(); tot.replaceChildren();
    const card = (code, name, p, t) => {
      const r = I.get(code), c = r ? r.close : null, a = E('article', 'hs-hold');
      let pl = null, rr = null;
      if (p) { if (c != null) { const v = c * p.shares, net = v - Math.max(1, Math.floor(v * 0.001425)) - Math.floor(v * 0.003); pl = Math.round(net - p.cost); rr = pl / p.cost; tc += p.cost; tv += net; tpl += pl; } else all = false; }
      const hd = E('div', 'hd'), nm = E('button', 'hs-link', name); nm.dataset.code = code; hd.append(nm, E('span', 'hs-muted', code));
      if (p) {
        const ds = c != null && p.stop != null ? (c - p.stop) / c : null;
        let lbl = '持有中', k = '';
        if (c != null && p.stop != null && c < p.stop) { lbl = '已跌破停損價'; k = 'warn'; }
        else if (p.maxLoss != null && pl != null && -pl > p.maxLoss) { lbl = '超過虧損上限'; k = 'warn'; }
        else if (c != null && p.tp1 != null && c >= p.tp1) { lbl = '到達停利一'; k = 'warn'; }
        else if (ds != null && ds < 0.03) { lbl = '接近停損'; k = 'warn'; }
        const f = E('span', 'hs-state ' + k, lbl); if (p.maxLoss != null) f.title = '最大可承受虧損 ' + int(p.maxLoss) + ' 元'; hd.append(f);
      }
      a.append(hd);
      const nums = (cls, arr) => { const w = E('div', cls); arr.forEach(([l, v, k]) => { const d = E('div'); d.append(E('div', 'hs-label', l), E('div', 'v ' + (k || ''), v)); w.append(d); }); return w; };
      const be = t && t.breakeven, gap = be && c != null ? be / c - 1 : null;
      const top = [['收盤', price(c)], ['今天', pct(r ? r.pct : null), sign(r ? r.pct : 0)]];
      if (p) top.push(['損益', sint(pl), sign(pl)], ['報酬率', pct(rr), sign(rr)]);
      a.append(nums('nums', top));
      if (be) a.append(E('p', 'hs-gap', gap == null ? `打平價 ${price(be)}` : gap > 0 ? `打平價 ${price(be)}，還要漲 ${d3.format('.1%')(gap)}` : `打平價 ${price(be)}，已經超過 ${d3.format('.1%')(-gap)}`));
      if (t) a.append(E('p', 'hs-verdict', t.verdict));
      const more = window.hsIntel.fold('h-' + code, '持有明細與投資論點');
      if (p) more.body.append(nums('nums', [['股數', int(p.shares)], ['買進價', price(p.price)], ['停損', p.stop != null ? '收盤 < ' + price(p.stop) : '—'], ['距停損', c != null && p.stop != null ? pct1((c - p.stop) / c) : '—'], ['停利一', p.tp1 != null ? price(p.tp1) : '—']]));
      if (t) window.hsIntel.thesisBody(more.body, t);
      if (p || t) a.append(more.el);
      box.append(a);
    };
    list.forEach(p => { const r = I.get(p.code), t = T.find(x => x.code === p.code); card(p.code, r ? r.name : (p.name || p.code), p, t); });
    T.filter(t => !list.some(p => p.code === t.code)).forEach(t => card(t.code, t.name, null, t));
    if (!box.children.length) box.append(E('div', 'hs-empty', '目前沒有持股。'));
    if (all && tc) {
      const m = E('div'); m.append(E('div', 'hs-label', '合計損益'), E('div', 'xl ' + sign(tpl), sint(tpl)), E('div', 'hs-sub ' + sign(tpl), pct(tpl / tc))); tot.append(m);
      [['總成本', tc], ['目前市值（已扣賣出費用）', tv]].forEach(([l, v]) => { const d = E('div'); d.append(E('div', 'hs-label', l), E('div', 'v', int(Math.round(v)))); tot.append(d); });
    }
  }
  function drawWatch() {
    const m = dash.data('market'), ind = dash.data('indicators'), h = dash.data('history');
    if (m.status === 'ok' && !listFilled) {
      $('w-list').replaceChildren(...m.data.filter(r => !hsPref(r.code)).map(r => { const o = document.createElement('option'); o.value = `${r.code} ${r.name}`; return o; }));
      listFilled = true;
    }
    $('w-note').textContent = '點股票看細項，點欄位名稱可以排序。5日、20日是和 5、20 個交易日前收盤相比的漲跌幅。' + (storeNote ? ' ' + storeNote : '');
    const tb = $('w-table').querySelector('tbody');
    $('w-table').querySelectorAll('th').forEach(th => { th.removeAttribute('aria-sort'); const b = th.querySelector('button'); if (b && b.dataset.k === wKey) th.setAttribute('aria-sort', wDir > 0 ? 'ascending' : 'descending'); });
    if (ind.status !== 'ok') { if (ind.status === 'error') { tb.replaceChildren(); const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; fail(td); tr.appendChild(td); tb.appendChild(tr); } return; }
    const I = new Map(ind.data.map(r => [r.code, r]));
    const H = h.status === 'ok' ? new Map(h.data.map(r => [r.code, r])) : new Map();
    let rows = watch.map(c => I.get(c)).filter(Boolean);
    if (wKey) rows.sort((a, b) => { const x = a[wKey], y = b[wKey]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y, 'zh-Hant') : x - y) * wDir; });
    tb.replaceChildren();
    if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.className = 'hs-empty'; td.textContent = '名單是空的，按「編輯名單」加入股票。'; tr.appendChild(td); tb.appendChild(tr); return; }
    const drawRow = (r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.code;
      const cell = (t, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; td.textContent = t; tr.appendChild(td); return td; };
      cell(r.code, 'hs-muted'); cell(r.name, 'hs-name').dataset.code = r.code;
      cell(price(r.close), 'n'); cell(pct(r.pct), 'n ' + sign(r.pct));
      cell(pct1(r.d5), 'n hs-hide-narrow ' + sign(r.d5)); cell(pct1(r.d20), 'n ' + sign(r.d20));
      cell(r.rsi == null ? '—' : f1(r.rsi), 'n hs-hide-narrow'); cell(sint(r.f5), 'n hs-hide-narrow ' + sign(r.f5));
      const sp = cell('', 'hs-hide-narrow'); const hh = H.get(r.code); if (hh) spark(sp, hsArr(hh.c).filter(v => v != null));
      const xt = cell(''); const x = document.createElement('button'); x.className = 'hs-x'; x.dataset.code = r.code; x.textContent = '×'; x.setAttribute('aria-label', '移除 ' + r.name); xt.appendChild(x);
      tb.appendChild(tr);
    };
    if (wGrp === 'none') { rows.forEach(drawRow); return; }
    const keyOf = (r) => wGrp === 'theme' ? (HS_THEME_OF.get(r.code) || '其他') : (r.industry || '其他');
    const groups = new Map();
    rows.forEach(r => { const k = keyOf(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    const order = [...groups.keys()].sort((a, b) => {
      if (a === '其他') return 1; if (b === '其他') return -1;
      if (wGrp === 'theme') return (HS_THEME_ORDER.get(a) ?? 999) - (HS_THEME_ORDER.get(b) ?? 999);
      return a.localeCompare(b, 'zh-Hant');
    });
    order.forEach(k => {
      const rs = groups.get(k);
      const ps = rs.map(r => r.pct).filter(v => v != null);
      const avg = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null;
      const gtr = document.createElement('tr'); gtr.className = 'hs-grp';
      const td = document.createElement('td'); td.colSpan = 10; td.textContent = k;
      const sub = document.createElement('span'); sub.className = 'hs-gsub';
      sub.textContent = `${rs.length} 檔`;
      if (avg != null) { const a = document.createElement('span'); a.className = sign(avg); a.textContent = ` · 平均 ${pct(avg)}`; sub.appendChild(a); }
      td.appendChild(sub); gtr.appendChild(td); tb.appendChild(gtr);
      rs.forEach(drawRow);
    });
  }
  function spark(td, vals) {
    if (vals.length < 2) return;
    const W = 84, H = 22;
    const x = d3.scaleLinear([0, vals.length - 1], [1, W - 1]);
    const y = d3.scaleLinear(d3.extent(vals), [H - 2, 2]);
    const svg = d3.select(td).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).style('display', 'block');
    const up = vals[vals.length - 1] >= vals[0];
    svg.append('path').datum(vals).attr('fill', 'none').attr('stroke', up ? 'var(--hs-up)' : 'var(--hs-dn)').attr('stroke-width', 1.5).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('d', d3.line().x((_, i) => x(i)).y(v => y(v)));
  }

  // ---------- all tab ----------
  const PAGE = 100;
  let st = { q: '', mk: '', ind: '', pref: false, key: 'value', dir: -1, limit: PAGE };
  function wireSec() {
    window.hsIntel.wireSec($('sec-more'), openDetail);
    $('ind-list').addEventListener('click', (ev) => {
      const r = ev.target.closest('[data-key]'); if (!r) return;
      st.ind = r.dataset.key; st.q = ''; st.mk = ''; st.limit = PAGE; if (built.all) { $('a-q').value = ''; $('a-mk').value = ''; }
      show('all');
    });
  }
  function wireAll() {
    $('a-q').addEventListener('input', () => { st.q = $('a-q').value.trim(); st.limit = PAGE; drawTable(); });
    $('a-mk').addEventListener('change', () => { st.mk = $('a-mk').value; st.limit = PAGE; drawTable(); });
    $('a-ind').addEventListener('change', () => { st.ind = $('a-ind').value; st.limit = PAGE; drawAll(); });
    $('a-pref').addEventListener('change', () => { st.pref = $('a-pref').checked; st.limit = PAGE; drawTable(); });
    $('a-more').addEventListener('click', () => { st.limit += PAGE; drawTable(); });
    $('a-table').querySelector('thead').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-k]'); if (!b) return;
      if (st.key === b.dataset.k) st.dir = -st.dir; else { st.key = b.dataset.k; st.dir = ['code', 'name', 'industry'].includes(st.key) ? 1 : -1; }
      drawTable();
    });
    $('a-table').querySelector('tbody').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-key]'); if (tr) openDetail(tr.dataset.key); });
  }
  function setText(id, s, v, cls) {
    const el = $(id); if (!el) return;
    el.classList.remove('hs-up', 'hs-dn');
    if (s === 'ok' && v != null) { el.textContent = v; el.classList.remove('dash-skeleton'); if (cls) el.classList.add(cls); }
    else { el.textContent = '—'; if (s !== 'loading') el.classList.remove('dash-skeleton'); }
  }
  function drawAll() {
    const d = dash.data('by_industry'), sel = $('a-ind');
    if (d.status === 'ok') sel.replaceChildren(new Option('全部產業', ''), ...[...d.data].sort((a, b) => a.industry.localeCompare(b.industry, 'zh-Hant')).map(r => new Option(`${r.industry}（${r.n}）`, r.industry)));
    sel.value = st.ind || ''; drawTable();
  }
  function drawSummary() {
    const b = dash.data('breadth'); const r = b.status === 'ok' ? b.data[0] : null;
    setText('a-n', b.status, r && int(r.n)); setText('a-up', b.status, r && int(r.up), 'hs-up'); setText('a-dn', b.status, r && int(r.down), 'hs-dn');
    setText('a-flat', b.status, r && int(r.flat)); setText('a-val', b.status, r && int(Math.round(r.value)));
  }
  function drawIndustry() {
    const d = dash.data('by_industry'), box = $('ind-list');
    box.replaceChildren();
    if (d.status !== 'ok') { if (d.status === 'error') fail(box); return; }
    const max = d3.max(d.data, r => Math.abs(r.avg)) || 1;
    d.data.filter(r => r.industry && r.industry !== '—').forEach(r => {
      const row = document.createElement('button'); row.className = 'hs-ind-row'; row.dataset.key = r.industry;
      const name = document.createElement('span'); name.className = 'hs-ind-name'; name.textContent = r.industry;
      const bar = document.createElement('span'); bar.className = 'hs-ind-bar';
      const fill = document.createElement('i'); const w = Math.abs(r.avg) / max * 50;
      fill.style.width = w + '%'; fill.style.left = r.avg >= 0 ? '50%' : (50 - w) + '%';
      fill.style.background = r.avg >= 0 ? 'var(--hs-up)' : 'var(--hs-dn)';
      bar.appendChild(fill);
      const v = document.createElement('span'); v.className = 'hs-ind-v ' + sign(r.avg); v.textContent = pct(r.avg);
      const c = document.createElement('span'); c.className = 'hs-ind-c hs-hide-narrow'; c.textContent = `${r.up}漲 ${r.down}跌・${r.n}檔`;
      row.append(name, bar, v, c); box.appendChild(row);
    });
  }
  function drawTable() {
    const d = dash.data('market_val'), tb = $('a-table').querySelector('tbody');
    tb.replaceChildren();
    $('a-table').querySelectorAll('th').forEach(th => { th.removeAttribute('aria-sort'); const b = th.querySelector('button'); if (b && b.dataset.k === st.key) th.setAttribute('aria-sort', st.dir > 0 ? 'ascending' : 'descending'); });
    if (d.status !== 'ok') { $('a-count').textContent = d.status === 'error' ? '載入失敗' : '—'; $('a-more').hidden = true; return; }
    const q = st.q.toLowerCase();
    const rows = d.data.filter(r => (st.pref || !hsPref(r.code)) && (!st.mk || r.market === st.mk) && (!st.ind || r.industry === st.ind)
      && (!q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)))
      .sort((a, b) => { const x = a[st.key], y = b[st.key];
        if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y, 'zh-Hant') : x - y) * st.dir; });
    const shown = rows.slice(0, st.limit);
    $('a-count').textContent = `符合 ${int(rows.length)} 檔，顯示 ${int(shown.length)} 檔` + (st.ind ? `・產業：${st.ind}` : '');
    shown.forEach(r => {
      const tr = document.createElement('tr'); tr.dataset.key = r.code;
      const cell = (t, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; td.textContent = t; tr.appendChild(td); };
      cell(r.code, 'hs-muted'); cell((inWatch(r.code) ? '★ ' : '') + r.name, 'hs-name'); tr.lastChild.dataset.code = r.code; cell(r.industry, 'hs-hide-narrow hs-muted');
      cell(price(r.close), 'n'); cell(pct(r.pct), 'n ' + sign(r.pct));
      cell(int(r.vol), 'n hs-hide-narrow'); cell(f2(r.value), 'n'); cell(r.pe == null ? '—' : f1(r.pe), 'n hs-hide-narrow'); cell(r.dy == null ? '—' : f2(r.dy) + '%', 'n hs-hide-narrow'); cell(r.pb == null ? '—' : f2(r.pb), 'n hs-hide-narrow');
      tb.appendChild(tr);
    });
    $('a-more').hidden = shown.length >= rows.length;
  }


  // ---------- flow tab ----------
  const seg = { foreign: 'buy', trust: 'buy', streak: 'f' };
  const TOP = 15;
  function wireFlow() {
    document.querySelectorAll('#tab-flow .hs-seg').forEach(g => g.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-v]'); if (!b) return;
      seg[g.dataset.for] = b.dataset.v;
      g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      drawFlow();
    }));
    $('flow-ranks').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-key]'); if (tr) openDetail(tr.dataset.key); });
  }
  function rankTable(id, status, rows, cols) {
    const tb = $(id).querySelector('tbody'); tb.replaceChildren();
    if (status !== 'ok') { if (status === 'error') { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; fail(td); tr.appendChild(td); tb.appendChild(tr); } return; }
    if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; td.className = 'hs-empty'; td.textContent = '目前沒有符合的股票。'; tr.appendChild(td); tb.appendChild(tr); return; }
    rows.forEach((r, i) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.code;
      const cell = (t, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; td.textContent = t; tr.appendChild(td); };
      cell(String(i + 1)); cell((inWatch(r.code) ? '★ ' : '') + r.name, 'hs-name'); tr.lastChild.dataset.code = r.code;
      cols(r).forEach(([t, cls]) => cell(t, cls));
      tb.appendChild(tr);
    });
  }
  function drawFlow() {
    const c = cal('inst');
    $('fl-range').textContent = c && c.length >= 5 ? `統計期間：${c[c.length - 5].slice(5).replace('-', '/')}～${c[c.length - 1].slice(5).replace('-', '/')}（近 5 個交易日）。資料來自證交所與櫃買中心的三大法人買賣資訊。` : '—';
    const d = dash.data('flow'), s = d.status, rows = s === 'ok' ? d.data : [];
    const amt = (x) => (x > 0 ? '+' : '') + f1(x);
    const top = (key, dir) => rows.filter(r => dir > 0 ? r[key] > 0 : r[key] < 0).sort((a, b) => (b[key] - a[key]) * dir).slice(0, TOP);
    const fDir = seg.foreign === 'buy' ? 1 : -1, tDir = seg.trust === 'buy' ? 1 : -1;
    rankTable('rk-foreign-t', s, top('f5amt', fDir), r => [[amt(r.f5amt), 'n ' + sign(r.f5amt)], [sint(r.f5), 'n hs-hide-narrow'], [pct1(r.d5), 'n ' + sign(r.d5)]]);
    rankTable('rk-trust-t', s, top('t5amt', tDir), r => [[amt(r.t5amt), 'n ' + sign(r.t5amt)], [sint(r.t5), 'n hs-hide-narrow'], [pct1(r.d5), 'n ' + sign(r.d5)]]);
    const k = seg.streak, sk = k + 'streak', sa = k + 'samt';
    const th = $('rk-streak-t').querySelectorAll('th'); th[2].dataset.field = sk; th[3].dataset.field = sa;
    const st = rows.filter(r => r[sk] >= 2 && r[sa] >= 1).sort((a, b) => b[sk] - a[sk] || b[sa] - a[sa]).slice(0, TOP);
    rankTable('rk-streak-t', s, st, r => [[r[sk] >= 20 ? '20 天以上' : r[sk] + ' 天', 'n'], [amt(r[sa]), 'n ' + sign(r[sa])], [pct1(r.d5), 'n hs-hide-narrow ' + sign(r.d5)]]);
    const bu = rows.filter(r => r.vratio >= 2 && r.vol >= 1000).sort((a, b) => b.vratio - a.vratio).slice(0, TOP);
    rankTable('rk-burst-t', s, bu, r => [[f1(r.vratio) + ' 倍', 'n'], [int(r.vol), 'n hs-hide-narrow'], [pct(r.pct), 'n ' + sign(r.pct)]]);
    // industries
    const g = dash.data('flow_by_industry'), box = $('fi-list'); box.replaceChildren();
    if (g.status !== 'ok') { if (g.status === 'error') fail(box); return; }
    const max = d3.max(g.data, r => Math.abs(r.total)) || 1;
    g.data.filter(r => r.industry && r.industry !== '—').forEach(r => {
      const row = document.createElement('div'); row.className = 'hs-ind-row'; row.style.cursor = 'default'; row.dataset.key = r.industry;
      const name = document.createElement('span'); name.className = 'hs-ind-name'; name.textContent = r.industry;
      const bar = document.createElement('span'); bar.className = 'hs-ind-bar';
      const fill = document.createElement('i'); const w = Math.abs(r.total) / max * 50;
      fill.style.width = w + '%'; fill.style.left = r.total >= 0 ? '50%' : (50 - w) + '%';
      fill.style.background = r.total >= 0 ? 'var(--hs-up)' : 'var(--hs-dn)';
      bar.appendChild(fill);
      const v = document.createElement('span'); v.className = 'hs-ind-v ' + sign(r.total); v.textContent = amt(r.total);
      const c2 = document.createElement('span'); c2.className = 'hs-ind-c hs-hide-narrow'; c2.textContent = `外資 ${amt(r.f)}・投信 ${amt(r.t)}`;
      row.append(name, bar, v, c2); box.appendChild(row);
    });
  }

  // ---------- shared chart helpers ----------
  const ffill = (a) => { const o = []; let l = null; a.forEach(v => { if (v != null) l = v; o.push(l); }); return o; };
  const emptyMsg = (el, t) => { const e = document.createElement('div'); e.className = 'hs-empty'; e.textContent = t; el.appendChild(e); };
  const ma = (arr, i, k) => i >= k - 1 && arr.slice(i - k + 1, i + 1).every(x => x != null) ? d3.mean(arr.slice(i - k + 1, i + 1)) : null;
  // Build OHLC points; missing o/h/l fall back to close (no trade or no data)
  function ohlcPoints(dates, o, h, l, c, v) {
    const cc = ffill(c);
    return dates.map((d, i) => {
      const cl = cc[i]; if (cl == null) return null;
      const oo = o[i] ?? cl, hh = h[i] ?? Math.max(oo, cl), ll = l[i] ?? Math.min(oo, cl);
      return { date: d, o: oo, h: Math.max(hh, oo, cl), l: Math.min(ll, oo, cl), c: cl, raw: c[i], vol: v ? v[i] : null, ma5: ma(cc, i, 5), ma20: ma(cc, i, 20), up: cl >= oo };
    }).filter(Boolean);
  }
  // Candles + MA5/MA20 + volume bars
  function candleChart(el, pts, opt) {
    el.replaceChildren();
    const W = el.clientWidth || 600, H = opt.H || 300, m = { t: 8, r: 8, b: 26, l: 56 }, vh = 56;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleBand(pts.map(p => p.date), [m.l, W - m.r]).padding(0.25);
    const LN = opt.lines || [['ma20', dash.colors[2], '20 日均線'], ['ma5', dash.colors[1], '5 日均線']];
    const lo = d3.min(pts, p => Math.min(p.l, ...LN.map(([k]) => p[k] ?? Infinity))), hi = d3.max(pts, p => Math.max(p.h, ...LN.map(([k]) => p[k] ?? -Infinity)));
    const y = d3.scaleLinear([lo, hi], [H - m.b - vh - 10, m.t]).nice(5);
    const yv = d3.scaleLinear([0, d3.max(pts, p => p.vol) || 1], [H - m.b, H - m.b - vh]);
    const ticks = y.ticks(5);
    grid(svg, y, m.l, W - m.r, ticks);
    const cx = (p) => x(p.date) + x.bandwidth() / 2;
    const col = (p) => p.up ? 'var(--hs-up)' : 'var(--hs-dn)';
    svg.append('g').selectAll('rect').data(pts.filter(p => p.vol != null)).join('rect').attr('x', p => x(p.date)).attr('width', x.bandwidth()).attr('y', p => yv(p.vol)).attr('height', p => H - m.b - yv(p.vol)).attr('fill', col).attr('opacity', .3);
    const g = svg.append('g');
    g.selectAll('line').data(pts).join('line').attr('x1', cx).attr('x2', cx).attr('y1', p => y(p.h)).attr('y2', p => y(p.l)).attr('stroke', col).attr('stroke-width', 1);
    g.selectAll('rect').data(pts).join('rect').attr('x', p => x(p.date)).attr('width', x.bandwidth()).attr('y', p => y(Math.max(p.o, p.c))).attr('height', p => Math.max(1, Math.abs(y(p.o) - y(p.c)))).attr('fill', col);
    const line = (k) => d3.line().defined(p => p[k] != null).x(cx).y(p => y(p[k]));
    LN.forEach(([k, c]) => svg.append('path').datum(pts).attr('fill', 'none').attr('stroke', c).attr('stroke-width', 1.5).attr('stroke-linejoin', 'round').attr('d', line(k)));
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickValues(pickTicks(pts.map(p => p.date), W - m.l - m.r, 56)).tickFormat(opt.tickDate || md)).call(fixAxis);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(6).tickFormat(v => v >= 1000 ? int(v) : d3.format(',~f')(v))).call(fixAxis);
    const tip = tipFor(el);
    const band = svg.append('rect').attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'var(--cds-chart-grid)').attr('opacity', 0).lower();
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev); const i = Math.max(0, Math.min(pts.length - 1, Math.floor((mx - m.l) / x.step())));
        const p = pts[i]; band.attr('x', x(p.date) - x.step() * 0.125).attr('width', x.step()).attr('opacity', 1);
        const lines = [`開 ${price(p.o)}　高 ${price(p.h)}`, `低 ${price(p.l)}　收 ${price(p.c)}${p.raw === null ? '（未成交）' : ''}`, ...LN.map(([k, , lab]) => `${lab} ${p[k] == null ? '—' : price(p[k])}`)];
        if (p.vol != null) lines.push(opt.volLabel(p.vol));
        showTip(el, tip, ev, opt.tipDate ? opt.tipDate(p) : p.date.replace(/-/g, '/'), lines);
      })
      .on('mouseleave', () => { tip.style.opacity = 0; band.attr('opacity', 0); });
  }
  // KD(9,3,3) and MACD(12,26,9)
  function kdMacd(pts) {
    let K = 50, Dd = 50, e12 = null, e26 = null, sig = null;
    const a12 = 2 / 13, a26 = 2 / 27, a9 = 2 / 10;
    return pts.map((p, i) => {
      const win = pts.slice(Math.max(0, i - 8), i + 1);
      const hh = d3.max(win, q => q.h), ll = d3.min(win, q => q.l);
      const rsv = hh === ll ? 50 : (p.c - ll) / (hh - ll) * 100;
      K = K * 2 / 3 + rsv / 3; Dd = Dd * 2 / 3 + K / 3;
      e12 = e12 == null ? p.c : e12 + a12 * (p.c - e12); e26 = e26 == null ? p.c : e26 + a26 * (p.c - e26);
      const dif = e12 - e26; sig = sig == null ? dif : sig + a9 * (dif - sig);
      return { date: p.date, k: K, d: Dd, dif, macd: sig, osc: dif - sig, warm: i >= 25 };
    });
  }
  function kdChart(el, rows) {
    el.replaceChildren();
    const W = el.clientWidth || 300, H = 140, m = { t: 6, r: 18, b: 22, l: 30 };
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scalePoint(rows.map(r => r.date), [m.l, W - m.r]);
    const y = d3.scaleLinear([0, 100], [H - m.b, m.t]);
    [20, 50, 80].forEach(v => svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(v)).attr('y2', y(v)).attr('stroke', v === 50 ? 'var(--cds-chart-grid)' : 'var(--cds-chart-axis)').attr('stroke-dasharray', v === 50 ? null : '3 3'));
    [['k', dash.colors[0]], ['d', dash.colors[1]]].forEach(([k, c]) => svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', c).attr('stroke-width', 1.5).attr('d', d3.line().x(r => x(r.date)).y(r => y(r[k]))));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([20, 80]).tickSize(0).tickPadding(4)).call(fixAxis);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6).tickValues(pickTicks(rows.map(r => r.date), W - m.l, 56)).tickFormat(md)).call(fixAxis);
    hoverRows(el, svg, x, rows, m, H, r => [`K ${f1(r.k)}`, `D ${f1(r.d)}`]);
  }
  function macdChart(el, rows) {
    el.replaceChildren();
    const W = el.clientWidth || 300, H = 140, m = { t: 6, r: 8, b: 22, l: 44 };
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleBand(rows.map(r => r.date), [m.l, W - m.r]).padding(0.25);
    const ext = d3.max(rows, r => Math.max(Math.abs(r.dif), Math.abs(r.macd), Math.abs(r.osc))) || 1;
    const y = d3.scaleLinear([-ext, ext], [H - m.b, m.t]).nice(3);
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', r => x(r.date)).attr('width', x.bandwidth()).attr('y', r => y(Math.max(0, r.osc))).attr('height', r => Math.abs(y(r.osc) - y(0))).attr('fill', r => r.osc >= 0 ? 'var(--hs-up)' : 'var(--hs-dn)').attr('opacity', .5);
    const cx = (r) => x(r.date) + x.bandwidth() / 2;
    [['dif', dash.colors[0]], ['macd', dash.colors[1]]].forEach(([k, c]) => svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', c).attr('stroke-width', 1.5).attr('d', d3.line().x(cx).y(r => y(r[k]))));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(3).tickSize(0).tickPadding(4).tickFormat(d3.format('~s'))).call(fixAxis);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6).tickValues(pickTicks(rows.map(r => r.date), W - m.l, 56)).tickFormat(md)).call(fixAxis);
    hoverRows(el, svg, (d) => cx({ date: d }), rows, m, H, r => [`DIF ${f2(r.dif)}`, `MACD ${f2(r.macd)}`, `柱狀 ${f2(r.osc)}`]);
  }
  function hoverRows(el, svg, xf, rows, m, H, lines) {
    const tip = tipFor(el), W = el.clientWidth || 300;
    const pos = rows.map(r => xf(r.date));
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', 'var(--cds-chart-axis)').style('opacity', 0);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('mousemove', (ev) => { const [mx] = d3.pointer(ev); const i = d3.minIndex(pos, p => Math.abs(p - mx)); rule.attr('x1', pos[i]).attr('x2', pos[i]).style('opacity', 1); showTip(el, tip, ev, rows[i].date.replace(/-/g, '/'), lines(rows[i])); })
      .on('mouseleave', () => { tip.style.opacity = 0; rule.style('opacity', 0); });
  }
  // Simple line (one series) with optional zero line
  function lineChart(el, rows, key, fmtV, opt = {}) {
    el.replaceChildren();
    const pts = rows.filter(r => r[key] != null);
    if (pts.length < 2) { emptyMsg(el, '資料不足。'); return; }
    const W = el.clientWidth || 300, H = opt.H || 160, m = { t: 8, r: 18, b: 22, l: opt.l || 56 };
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scalePoint(pts.map(r => r.date), [m.l, W - m.r]);
    const ext = d3.extent(pts, r => r[key]); if (opt.zero) { ext[0] = Math.min(0, ext[0]); ext[1] = Math.max(0, ext[1]); }
    const y = d3.scaleLinear(ext, [H - m.b, m.t]).nice(4);
    grid(svg, y, m.l, W - m.r, y.ticks(4));
    if (opt.zero) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
    svg.append('path').datum(pts).attr('fill', 'none').attr('stroke', opt.color || dash.colors[0]).attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('d', d3.line().x(r => x(r.date)).y(r => y(r[key])));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(6).tickFormat(opt.tick || d3.format(',~f'))).call(fixAxis);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6).tickValues(pickTicks(pts.map(r => r.date), W - m.l, 56)).tickFormat(md)).call(fixAxis);
    hoverRows(el, svg, d => x(d), pts, m, H, r => [fmtV(r[key])]);
  }
  // Small-multiple diverging bars: series = [[label, values[], fmt, sumLabel]]
  function miniBars(box, dates, series) {
    box.replaceChildren();
    const max = d3.max(series.flatMap(s => s[1].map(v => Math.abs(v || 0)))) || 1;
    series.forEach(([name, vals, fmt, sumText]) => {
      const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.textContent = name;
      if (sumText) { const tot = document.createElement('b'); tot.textContent = sumText[0]; tot.className = sign(sumText[1]); const sub = document.createElement('span'); sub.textContent = sumText[2]; lbl.append(tot, sub); }
      const el = document.createElement('div'); el.className = 'box';
      box.append(lbl, el);
      const W = el.clientWidth || 300, H = 64;
      const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
      const x = d3.scaleBand(dates, [0, W]).padding(0.2);
      const y = d3.scaleLinear([-max, max], [H - 2, 2]);
      svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
      const tip = tipFor(el);
      svg.append('g').selectAll('rect').data(dates.map((dt, i) => ({ dt, v: vals[i] || 0 }))).join('rect')
        .attr('x', p => x(p.dt)).attr('width', x.bandwidth()).attr('y', p => y(Math.max(0, p.v))).attr('height', p => Math.max(p.v ? 1 : 0, Math.abs(y(p.v) - y(0))))
        .attr('fill', p => p.v >= 0 ? 'var(--hs-up)' : 'var(--hs-dn)')
        .on('mousemove', (ev, p) => showTip(el, tip, ev, p.dt.replace(/-/g, '/'), [`${name} ${fmt(p.v)}`]))
        .on('mouseleave', () => { tip.style.opacity = 0; });
    });
  }

  // ---------- market tab ----------
  function wireMkt() {}
  function drawMkt() {
    const d = dash.data('taiex'), s = d.status;
    const rows = s === 'ok' ? [...d.data].sort((a, b) => a.date < b.date ? -1 : 1) : [];
    const L = rows[rows.length - 1], P = rows[rows.length - 2];
    ['mk-c', 'mk-chg', 'mk-otc', 'mk-otcchg', 'mk-val', 'mk-f', 'mk-fut', 'mk-m', 'mk-sum'].forEach(id => { if (L) $(id).dataset.where = 'date=' + L.date; });
    const pc = (v, base) => base ? (v > 0 ? '+' : '') + d3.format('.2%')(v / base) : '';
    setText('mk-c', s, L && L.c != null ? d3.format(',.2f')(L.c) : (L ? '—' : null));
    setText('mk-chg', s, L && L.chg != null ? `${L.chg > 0 ? '+' : ''}${f2(L.chg)} 點（${pc(L.chg, L.c - L.chg)}）` : (L ? '—' : null), L && sign(L.chg));
    setText('mk-otc', s, L && L.otc != null ? f2(L.otc) : (L ? '—' : null));
    setText('mk-otcchg', s, L && L.otc_chg != null ? `${L.otc_chg > 0 ? '+' : ''}${f2(L.otc_chg)} 點（${pc(L.otc_chg, L.otc - L.otc_chg)}）` : (L ? '—' : null), L && sign(L.otc_chg));
    const v20 = d3.mean(rows.slice(-20), r => r.value);
    setText('mk-val', s, L && L.value != null ? int(Math.round(L.value)) + ' 億' : (L ? '—' : null));
    $('mk-valr').textContent = L && v20 ? `是 20 日平均的 ${f2(L.value / v20)} 倍` : '';
    const f5 = d3.sum(rows.slice(-5), r => r.f || 0);
    setText('mk-f', s, L && L.f != null ? sint(Math.round(L.f)) + ' 億' : (L ? '—' : null), L && sign(L.f));
    $('mk-f5').textContent = L ? `近 5 日合計 ${sint(Math.round(f5))} 億` : '';
    $('mk-f5').className = 'hs-sub ' + sign(f5);
    setText('mk-fut', s, L && L.fut_f != null ? sint(L.fut_f) + ' 口' : (L ? '—' : null), L && sign(L.fut_f));
    $('mk-futd').textContent = L && P && L.fut_f != null && P.fut_f != null ? `比前一日 ${sint(L.fut_f - P.fut_f)} 口${L.fut_f - P.fut_f > 0 ? '（空單減少）' : L.fut_f - P.fut_f < 0 ? '（空單增加）' : ''}` : '';
    const mrows = rows.filter(r => r.mamt != null), M = mrows[mrows.length - 1], M5 = mrows[mrows.length - 6];
    setText('mk-m', s, M ? int(Math.round(M.mamt)) + ' 億' : (L ? '—' : null));
    $('mk-md').textContent = M && M5 ? `5 日 ${sint(Math.round(M.mamt - M5.mamt))} 億` : '';
    // summary
    if (L && L.c != null) {
      const cc = rows.map(r => r.c), ma20 = cc.length >= 20 ? d3.mean(cc.slice(-20)) : null;
      const parts = [`加權指數 ${d3.format(',.0f')(L.c)} 點` + (ma20 ? `，在 20 日均線（${d3.format(',.0f')(ma20)}）${L.c >= ma20 ? '之上' : '之下'}` : '')];
      if (L.f != null) parts.push(`外資今天現貨${L.f >= 0 ? '買超' : '賣超'} ${f1(Math.abs(L.f))} 億、近 5 日${f5 >= 0 ? '買超' : '賣超'} ${int(Math.round(Math.abs(f5)))} 億`);
      if (L.fut_f != null) parts.push(`期貨淨${L.fut_f < 0 ? '空' : '多'}單 ${int(Math.abs(L.fut_f))} 口` + (P && P.fut_f != null ? `（比前一日${L.fut_f - P.fut_f >= 0 ? (L.fut_f < 0 ? '減少' : '增加') : (L.fut_f < 0 ? '增加' : '減少')} ${int(Math.abs(L.fut_f - P.fut_f))} 口）` : ''));
      if (M && M5) parts.push(`融資餘額 5 日${M.mamt >= M5.mamt ? '增加' : '減少'} ${f1(Math.abs(M.mamt - M5.mamt))} 億`);
      $('mk-sum').textContent = parts.join('；') + '。';
    } else $('mk-sum').textContent = s === 'error' ? '載入失敗' : '—';
    // charts
    const el = $('mk-candle');
    if (s !== 'ok') { el.replaceChildren(); if (s === 'error') fail(el); }
    else {
      const pts = ohlcPoints(rows.map(r => r.date), rows.map(r => r.o), rows.map(r => r.h), rows.map(r => r.l), rows.map(r => r.c), rows.map(r => r.value));
      if (pts.length < 2) { el.replaceChildren(); emptyMsg(el, '資料不足。'); } else candleChart(el, pts, { volLabel: v => `成交金額 ${int(Math.round(v))} 億` });
    }
    const r20 = rows.slice(-20);
    if (s === 'ok') miniBars($('mk-ibox'), r20.map(r => r.date), [['外資', r20.map(r => r.f), v => sint(Math.round(v)) + ' 億', [sint(Math.round(d3.sum(r20.slice(-5), r => r.f || 0))), d3.sum(r20.slice(-5), r => r.f || 0), '近 5 日']],
      ['投信', r20.map(r => r.t), v => sint(Math.round(v)) + ' 億', [sint(Math.round(d3.sum(r20.slice(-5), r => r.t || 0))), d3.sum(r20.slice(-5), r => r.t || 0), '近 5 日']],
      ['自營商', r20.map(r => r.d), v => sint(Math.round(v)) + ' 億', [sint(Math.round(d3.sum(r20.slice(-5), r => r.d || 0))), d3.sum(r20.slice(-5), r => r.d || 0), '近 5 日']]]);
    else { $('mk-ibox').replaceChildren(); if (s === 'error') fail($('mk-ibox')); }
    if (s === 'ok') lineChart($('mk-futchart'), rows, 'fut_f', v => `外資淨部位 ${sint(v)} 口`, { zero: false, l: 64, tick: v => int(v) });
    else { $('mk-futchart').replaceChildren(); if (s === 'error') fail($('mk-futchart')); }
    if (s === 'ok') lineChart($('mk-mchart'), rows, 'mamt', v => `融資餘額 ${int(Math.round(v))} 億`, { color: dash.colors[1], tick: d3.format(',~f') });
    else { $('mk-mchart').replaceChildren(); if (s === 'error') fail($('mk-mchart')); }
  }

  // ---------- detail ----------
  function wireDetail() {
    $('d-back').addEventListener('click', () => { show(lastTab); const y = lastY; requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y))); });
    $('d-sub').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-v]'); if (b) { dsub = b.dataset.v; drawDetail(); } });
    $('d-star').addEventListener('click', () => { if (cur) toggleWatch(cur); });
    [['p-range', 'range'], ['p-iv', 'iv']].forEach(([id, k]) => $(id).addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-v]'); if (!b || b.disabled) return;
      pr[k] = b.dataset.v; if (k === 'range' && pr.range === '3m') pr.iv = 'd';
      drawPrice(cur);
    }));
  }
  const tipFor = (box) => { let t = box.querySelector('.hs-tip'); if (!t) { t = document.createElement('div'); t.className = 'hs-tip'; box.appendChild(t); } return t; };
  const showTip = (box, tip, ev, head, lines) => {
    tip.replaceChildren();
    const d = document.createElement('div'); d.className = 'd'; d.textContent = head; tip.appendChild(d);
    lines.forEach(s => { const b = document.createElement('div'); b.textContent = s; tip.appendChild(b); });
    const r = box.getBoundingClientRect();
    tip.style.opacity = 1;
    let x = ev.clientX - r.left + 12;
    if (x + tip.offsetWidth > box.clientWidth) x = ev.clientX - r.left - tip.offsetWidth - 12;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = Math.max(0, ev.clientY - r.top - 10) + 'px';
  };
  const fixAxis = (g) => g.attr('font-size', null).attr('font-family', null).call(a => a.selectAll('text').attr('fill', 'var(--color-fg-muted)').style('font-size', 'var(--cds-font-size-caption)')).call(a => a.select('.domain').remove());
  const grid = (svg, y, x0, x1, ticks) => svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', x0).attr('x2', x1).attr('y1', d => y(d)).attr('y2', d => y(d)).attr('stroke', 'var(--cds-chart-grid)');
  const pickTicks = (vals, W, gap) => { const step = Math.ceil(vals.length / Math.max(2, Math.floor(W / gap))); return vals.filter((_, i) => (vals.length - 1 - i) % step === 0); };
  const md = (s) => { const p = s.split('-'); return +p[1] + '/' + +p[2]; };

  function drawDetail() {
    const code = cur || dash.params().stock;
    if (!code) { show('home'); return; }
    cur = code;
    $('d-sub').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === dsub)));
    [['d-price', 'px'], ['d-tech', 'px'], ['d-inst', 'chip'], ['d-margin', 'chip'], ['d-rev', 'rev']].forEach(([id, v]) => { $(id).hidden = v !== dsub; });
    const m = dash.data('market'), ind = dash.data('indicators');
    const row = m.status === 'ok' ? m.data.find(r => r.code === code) : null;
    $('d-title').textContent = row ? `${row.code} ${row.name}` : code;
    $('d-title').dataset.where = 'code=' + code;
    $('d-mk').textContent = row ? row.market : ''; $('d-ind').textContent = row ? row.industry : '';
    $('d-mk').hidden = !row; $('d-ind').hidden = !row;
    const on = inWatch(code);
    $('d-star').textContent = on ? '★ 已自選' : '☆ 加入自選';
    $('d-star').title = on ? '點一下移除' : '';
    $('d-star').setAttribute('aria-pressed', String(on));
    $('d-star').classList.toggle('on', on);
    ['k-close', 'k-pct', 'k-d20', 'k-d60', 'k-rsi', 'k-f5', 'k-t5', 'k-vol', 'k-vr', 'k-pe', 'd-sum'].forEach(id => $(id).dataset.where = 'code=' + code);
    const r = ind.status === 'ok' ? ind.data.find(x => x.code === code) : null;
    const s = ind.status;
    setText('k-close', s, r && price(r.close));
    setText('k-pct', s, r && (r.pct == null ? '當日未成交' : '當日 ' + pct(r.pct)), r && sign(r.pct));
    setText('k-d20', s, r && pct1(r.d20), r && sign(r.d20));
    setText('k-d60', s, r && ('60 日 ' + pct1(r.d60)), r && sign(r.d60));
    setText('k-rsi', s, r && (r.rsi == null ? '—' : f1(r.rsi)));
    setText('k-f5', s, r && (r.f5 == null ? '—' : sint(r.f5) + ' 張'), r && sign(r.f5));
    setText('k-t5', s, r && ('投信 ' + (r.t5 == null ? '—' : sint(r.t5) + ' 張')));
    setText('k-vol', s, r && (r.vol == null ? '—' : int(r.vol) + ' 張'));
    setText('k-vr', s, r && (r.vratio == null ? '—' : `是 20 日均量的 ${f1(r.vratio)} 倍`));
    const vd = dash.data('valuation'), vr = vd.status === 'ok' ? vd.data.find(x => x.code === code) : null;
    $('k-pe').dataset.where = 'code=' + code; $('k-dy').dataset.where = 'code=' + code;
    setText('k-pe', vd.status, vd.status === 'ok' ? (vr && vr.pe != null ? f1(vr.pe) : '—') : null);
    setText('k-dy', vd.status, vd.status === 'ok' ? (vr ? `殖利率 ${vr.dy == null ? '—' : f2(vr.dy) + '%'}・淨值比 ${vr.pb == null ? '—' : f2(vr.pb)}` : '虧損或無資料') : null);
    // summary
    const sum = $('d-sum');
    if (r) {
      const parts = [];
      if (r.close != null && r.ma20 != null) parts.push(`收盤 ${price(r.close)} 元，${r.close >= r.ma20 ? '在' : '在'} 20 日均線（${price(r.ma20)}）${r.close >= r.ma20 ? '之上' : '之下'}`);
      if (r.d20 != null) parts.push(`近 20 個交易日${r.d20 >= 0 ? '上漲' : '下跌'} ${d3.format('.1%')(Math.abs(r.d20))}`);
      if (r.rsi != null) parts.push(`RSI ${f1(r.rsi)}（${r.rsi >= 70 ? '偏熱' : r.rsi <= 30 ? '偏冷' : '中性'}）`);
      if (r.f5 != null) parts.push(`外資近 5 日${r.f5 >= 0 ? '買超' : '賣超'} ${int(Math.abs(r.f5))} 張`);
      const rv = revFor(code);
      if (rv && rv.yoy != null) parts.push(`最新 ${rv.month} 營收年增 ${rv.yoy > 0 ? '+' : ''}${f1(rv.yoy)}%`);
      sum.textContent = parts.length ? parts.join('；') + '。' : '這檔股票的資料不足，無法整理摘要。';
    } else sum.textContent = s === 'error' ? '載入失敗' : '—';
    drawPrice(code); drawInst(code); drawRev(code); drawMargin(code);
  }
  function cal(kind) { const c = dash.data('calendar'); if (c.status !== 'ok') return null; const r = c.data.find(x => x.kind === kind); return r ? hsArr(r.list) : null; }
  function revFor(code) {
    const d = dash.data('monthly_rev'), months = cal('revenue'); if (d.status !== 'ok' || !months) return null;
    const r = d.data.find(x => x.code === code); if (!r) return null;
    const rr = hsArr(r.r), yy = hsArr(r.y); let i = rr.length - 1; while (i >= 0 && rr[i] == null) i--; if (i < 0) return null;
    const [y, mo] = months[i].split('-'); return { month: `${y}/${+mo}`, yoy: yy[i], rev: rr[i] };
  }

  const pr = { range: '3m', iv: 'd' };
  const legend = (lines) => {
    const lg = $('p-legend'); lg.replaceChildren();
    const add = (html, bg, kind) => { const sp = document.createElement('span'); const mk = document.createElement(kind); mk.style.background = bg; sp.appendChild(mk); sp.appendChild(document.createTextNode(html)); lg.appendChild(sp); };
    add('收紅（收盤高於開盤）', 'var(--hs-up)', 'b'); add('收黑', 'var(--hs-dn)', 'b');
    lines.forEach(([, c, lab]) => add(lab, c, 'i'));
    const v = document.createElement('span'); v.textContent = '下方長條：成交量（張）'; lg.appendChild(v);
  };
  const isoWeek = (s) => { const d = new Date(s + 'T00:00:00Z'); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };
  function aggregate(bars, iv) {
    if (iv === 'd') return bars;
    const g = new Map();
    bars.forEach(b => { const k = iv === 'w' ? isoWeek(b.date) : b.date.slice(0, 7); const o = g.get(k); if (!o) g.set(k, { date: k, first: b.date, last: b.date, o: b.o, h: b.h, l: b.l, c: b.c, vol: b.vol || 0 }); else { o.h = Math.max(o.h, b.h); o.l = Math.min(o.l, b.l); o.c = b.c; o.last = b.date; o.vol += b.vol || 0; } });
    return [...g.values()].map(o => ({ ...o, up: o.c >= o.o }));
  }
  function drawLong(code, el) {
    const lh = dash.data('long_history'), note = $('p-note');
    const r = lh.status === 'ok' ? lh.data.find(x => x.code === code) : null;
    if (!r) return false;
    const d = hsArr(r.d), bars0 = ohlcPoints(d, hsArr(r.o), hsArr(r.h), hsArr(r.l), hsArr(r.c), hsArr(r.v));
    let bars = aggregate(bars0, pr.iv);
    const cc = bars.map(b => b.c);
    const spec = pr.iv === 'd' ? [[20, 'ma20', '20 日均線'], [60, 'ma60', '季線（60 日）'], [120, 'ma120', '半年線（120 日）'], [240, 'ma240', '年線（240 日）']]
      : pr.iv === 'w' ? [[10, 'ma10', '10 週均線'], [26, 'ma26', '26 週（約半年）'], [52, 'ma52', '52 週（約一年）']]
      : [[6, 'ma6', '6 個月均線'], [12, 'ma12', '12 個月均線']];
    bars = bars.map((b, i) => { const o = { ...b }; spec.forEach(([k, key]) => { o[key] = ma(cc, i, k); }); return o; });
    const keep = pr.range === '2y' ? bars.length : (pr.iv === 'd' ? 250 : pr.iv === 'w' ? 52 : 12);
    const shown = bars.slice(-keep);
    const cols = [dash.colors[1], dash.colors[2], dash.colors[3] || '#888', dash.colors[4] || '#555'];
    const lines = spec.map(([, key, lab], i) => [key, cols[i], lab]);
    legend(lines);
    const tipDate = (p) => pr.iv === 'd' ? p.date.replace(/-/g, '/') : pr.iv === 'w' ? `${p.first.replace(/-/g, '/')} 那週` : p.date.replace('-', '/');
    const tickDate = pr.iv === 'm' ? (s) => s.slice(2).replace('-', '/') : md;
    candleChart(el, shown, { lines, volLabel: v => `成交量 ${int(v)} 張`, tipDate, tickDate });
    // long-term note
    const L = bars0[bars0.length - 1], dl = bars0.map(b => b.c), ma240 = ma(dl, dl.length - 1, 240), ma120 = ma(dl, dl.length - 1, 120);
    const hi = d3.max(bars0, b => b.h), lo = d3.min(bars0, b => b.l), hiB = bars0.find(b => b.h === hi), loB = bars0.find(b => b.l === lo);
    const parts = [];
    if (ma240) parts.push(`收盤 ${price(L.c)} ${L.c >= ma240 ? '在' : '跌破'}年線（${price(ma240)}）${L.c >= ma240 ? '之上，長期仍屬多頭' : '，長期轉弱'}`);
    if (ma120) parts.push(`${L.c >= ma120 ? '在' : '低於'}半年線（${price(ma120)}）${L.c >= ma120 ? '之上' : ''}`);
    parts.push(`近 2 年最高 ${price(hi)}（${hiB.date.slice(0, 7).replace('-', '/')}）、最低 ${price(lo)}（${loB.date.slice(0, 7).replace('-', '/')}），現在離高點 ${d3.format('.1%')(L.c / hi - 1)}、比低點 ${d3.format('+.0%')(L.c / lo - 1)}`);
    note.textContent = parts.join('；') + '。';
    return true;
  }
  function drawPrice(code) {
    const el = $('p-chart'), kd = $('t-kd'), mc = $('t-macd'), ts = $('t-sum');
    const h = dash.data('history'), dates = cal('price');
    if (h.status !== 'ok' || !dates) { [el, kd, mc].forEach(e => e.replaceChildren()); if (h.status === 'error') { [el, kd, mc].forEach(fail); ts.textContent = ''; } return; }
    const r = h.data.find(x => x.code === code);
    if (!r) { [el, kd, mc].forEach(e => e.replaceChildren()); emptyMsg(el, '這檔股票沒有近期成交紀錄。'); ts.textContent = ''; return; }
    const pts = ohlcPoints(dates, hsArr(r.o), hsArr(r.h), hsArr(r.l), hsArr(r.c), hsArr(r.v));
    if (pts.length < 2) { el.replaceChildren(); emptyMsg(el, '資料不足。'); ts.textContent = ''; return; }
    const long = pr.range !== '3m';
    $('p-title').textContent = pr.range === '3m' ? '近 3 個月 K 線與成交量' : (pr.range === '1y' ? '近 1 年' : '近 2 年') + ({ d: '日K', w: '週K', m: '月K' })[pr.iv] + '與成交量';
    $('p-range').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === pr.range)));
    $('p-iv').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v === pr.iv)); b.disabled = pr.range === '3m' && b.dataset.v !== 'd'; });
    const hasLong = (() => { const lh = dash.data('long_history'); return lh.status === 'ok' && lh.data.some(x => x.code === code); })();
    if (!(long && hasLong && drawLong(code, el))) {
      legend([['ma5', dash.colors[1], '5 日均線'], ['ma20', dash.colors[2], '20 日均線']]);
      candleChart(el, pts, { volLabel: v => `成交量 ${int(v)} 張` });
      const lh = dash.data('long_history');
      $('p-note').textContent = lh.status === 'loading' ? '—' : hasLong ? (pr.range === '3m' ? '切換「1 年」或「2 年」可看半年線、年線和週K、月K。' : '') : (inWatch(code) ? '這檔剛加入觀察名單，下次每日更新時會補上近 2 年的歷史資料。' : '只有觀察名單裡的股票有 2 年歷史；加入觀察名單後，下次更新會補上。');
      if (long && !hasLong) { pr.range = '3m'; pr.iv = 'd'; $('p-range').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === '3m'))); $('p-title').textContent = '近 3 個月 K 線與成交量'; }
    }

    const t = kdMacd(pts), show = t.filter(x => x.warm);
    if (show.length < 5) { kd.replaceChildren(); mc.replaceChildren(); emptyMsg(kd, '資料不足。'); ts.textContent = '上市櫃不到 30 個交易日，指標還不準。'; return; }
    kdChart(kd, show); macdChart(mc, show);
    const L = t[t.length - 1], parts = [];
    let cross = null;
    for (let i = t.length - 1; i >= Math.max(1, t.length - 3); i--) { if (t[i].k > t[i].d && t[i - 1].k <= t[i - 1].d) { cross = '黃金交叉'; break; } if (t[i].k < t[i].d && t[i - 1].k >= t[i - 1].d) { cross = '死亡交叉'; break; } }
    parts.push(`K ${f1(L.k)}、D ${f1(L.d)}` + (L.k >= 80 ? '（過熱區）' : L.k <= 20 ? '（超賣區）' : '') + (cross ? `，近 3 日出現${cross}` : ''));
    const prev = t[t.length - 2];
    parts.push(`MACD 柱狀 ${L.osc >= 0 ? '為正' : '為負'}` + (prev && (prev.osc < 0) !== (L.osc < 0) ? `，今天${L.osc >= 0 ? '由負翻正' : '由正翻負'}` : (prev ? `，${Math.abs(L.osc) > Math.abs(prev.osc) ? '持續擴大' : '正在收斂'}` : '')));
    ts.textContent = parts.join('；') + '。';
  }

  function drawMargin(code) {
    const gm = $('g-m'), gs = $('g-s'), sum = $('g-sum');
    const d = dash.data('margin'), dates = cal('margin');
    if (d.status !== 'ok' || !dates) { gm.replaceChildren(); gs.replaceChildren(); if (d.status === 'error') { fail(gm); fail(gs); sum.textContent = ''; } return; }
    const r = d.data.find(x => x.code === code);
    if (!r) { gm.replaceChildren(); gs.replaceChildren(); sum.textContent = '這檔股票不能信用交易，或近期沒有融資融券紀錄。'; return; }
    const m = hsArr(r.m), sh = hsArr(r.s);
    const rows = dates.map((dt, i) => ({ date: dt, m: m[i], s: sh[i] }));
    lineChart(gm, rows, 'm', v => `融資餘額 ${int(v)} 張`, { H: 140, color: dash.colors[0], l: 48, tick: d3.format(',~s') });
    lineChart(gs, rows, 's', v => `融券餘額 ${int(v)} 張`, { H: 140, color: dash.colors[1], l: 48, tick: d3.format(',~s') });
    const n = rows.length, L = rows[n - 1], P5 = rows[n - 6];
    const parts = [];
    if (L.m != null) parts.push(`融資餘額 ${int(L.m)} 張` + (P5 && P5.m != null ? `（5 日${L.m >= P5.m ? '增加' : '減少'} ${int(Math.abs(L.m - P5.m))} 張）` : ''));
    if (L.s != null) parts.push(`融券餘額 ${int(L.s)} 張` + (P5 && P5.s != null ? `（5 日${L.s >= P5.s ? '增加' : '減少'} ${int(Math.abs(L.s - P5.s))} 張）` : ''));
    if (L.m) parts.push(`券資比 ${f1(L.s / L.m * 100)}%` + (L.s / L.m >= 0.3 ? '，偏高，有軋空的可能' : ''));
    sum.textContent = parts.length ? parts.join('；') + '。' : '—';
  }

  function drawInst(code) {
    const box = $('i-box'); box.replaceChildren();
    const d = dash.data('inst'), dates = cal('inst');
    if (d.status !== 'ok' || !dates) { if (d.status === 'error') fail(box); return; }
    const r = d.data.find(x => x.code === code);
    if (!r) { const e = document.createElement('div'); e.className = 'hs-empty'; e.style.gridColumn = '1 / -1'; e.textContent = '這檔股票近期沒有三大法人買賣紀錄。'; box.appendChild(e); return; }
    const series = [['外資', hsArr(r.f)], ['投信', hsArr(r.t)], ['自營商', hsArr(r.d)]];
    const max = d3.max(series.flatMap(s => s[1].map(v => Math.abs(v || 0)))) || 1;
    series.forEach(([name, vals]) => {
      const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.textContent = name;
      const tot = document.createElement('b'); tot.textContent = sint(d3.sum(vals.slice(-5))); tot.className = sign(d3.sum(vals.slice(-5)));
      const sub = document.createElement('span'); sub.textContent = '近 5 日';
      lbl.append(tot, sub);
      const el = document.createElement('div'); el.className = 'box';
      box.append(lbl, el);
      const W = el.clientWidth || 300, H = 64;
      const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
      const x = d3.scaleBand(dates, [0, W]).padding(0.2);
      const y = d3.scaleLinear([-max, max], [H - 2, 2]);
      svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
      const tip = tipFor(el);
      svg.append('g').selectAll('rect').data(dates.map((dt, i) => ({ dt, v: vals[i] || 0 }))).join('rect')
        .attr('x', p => x(p.dt)).attr('width', x.bandwidth()).attr('y', p => y(Math.max(0, p.v))).attr('height', p => Math.max(p.v ? 1 : 0, Math.abs(y(p.v) - y(0))))
        .attr('fill', p => p.v >= 0 ? 'var(--hs-up)' : 'var(--hs-dn)')
        .on('mousemove', (ev, p) => showTip(el, tip, ev, p.dt.replace(/-/g, '/'), [`${name} ${sint(p.v)} 張`]))
        .on('mouseleave', () => { tip.style.opacity = 0; });
    });
  }

  function drawRev(code) {
    const el = $('r-chart'), note = $('r-note'); el.replaceChildren();
    const d = dash.data('monthly_rev'), months = cal('revenue');
    if (d.status !== 'ok' || !months) { if (d.status === 'error') { fail(el); note.textContent = ''; } return; }
    const r = d.data.find(x => x.code === code);
    if (!r) { note.textContent = '公開資訊觀測站沒有這檔股票的月營收（特別股、ETF 或新上市公司可能沒有）。'; return; }
    const rr = hsArr(r.r), yy = hsArr(r.y); const pts = months.map((mo, i) => ({ mo, rev: rr[i] == null ? null : rr[i] / 100, yoy: yy[i] })).filter(p => p.rev != null);
    const lastp = pts[pts.length - 1];
    note.textContent = lastp ? `最新 ${lastp.mo.replace('-', '/')} 營收 ${f1(lastp.rev)} 億元，比去年同月 ${lastp.yoy == null ? '—' : (lastp.yoy > 0 ? '+' : '') + f1(lastp.yoy) + '%'}。滑過長條看每月年增率。` : '';
    if (!pts.length) return;
    const W = el.clientWidth || 400, H = 240, m = { t: 8, r: 8, b: 26, l: 48 };
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleBand(pts.map(p => p.mo), [m.l, W - m.r]).padding(0.25);
    const y = d3.scaleLinear([0, d3.max(pts, p => p.rev) || 1], [H - m.b, m.t]).nice(4);
    const ticks = y.ticks(4);
    grid(svg, y, m.l, W - m.r, ticks);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickValues(pickTicks(pts.map(p => p.mo), W - m.l, 44)).tickFormat(s => s.slice(2).replace('-', '/'))).call(fixAxis);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(6).tickFormat(v => d3.format(',~f')(v))).call(fixAxis);
    const tip = tipFor(el);
    svg.append('g').selectAll('rect').data(pts).join('rect').attr('x', p => x(p.mo)).attr('width', x.bandwidth()).attr('y', p => y(p.rev)).attr('height', p => y(0) - y(p.rev)).attr('rx', 2)
      .attr('fill', (p, i) => i === pts.length - 1 ? dash.colors[0] : 'var(--cds-chart-muted)')
      .on('mousemove', (ev, p) => showTip(el, tip, ev, p.mo.replace('-', '/'), [`營收 ${f1(p.rev)} 億`, `年增 ${p.yoy == null ? '—' : (p.yoy > 0 ? '+' : '') + f1(p.yoy) + '%'}`]))
      .on('mouseleave', () => { tip.style.opacity = 0; });
  }

  // ---------- start ----------
  const h = location.hash.slice(1);
  if (h === 'detail' && dash.params().stock) { cur = dash.params().stock; show('detail'); }
  else show(h.startsWith('tab-') && TITLE[h.slice(4)] ? h.slice(4) : 'home');
})();

}, { once: true });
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
