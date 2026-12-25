dash.calc('thesis_gap', {
  title: '離打平還差多少',
  description: '投資論點裡每檔持股的打平價，和最新收盤價相比還要漲多少才回本。',
  inputs: ['thesis', 'market'],
  fn: (thesis, market) => {
    const M = new Map(market.map(r => [r.code, r]));
    return thesis.map(t => {
      const m = M.get(t.code);
      const close = m ? m.close : null;
      return { code: t.code, name: t.name, close, breakeven: t.breakeven,
        gap: close != null && t.breakeven ? t.breakeven / close - 1 : null };
    });
  }
});

window.hsIntel = (function () {
  let host = null, openDetail = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const arr = (x) => Array.isArray(x) ? x : (typeof x === 'string' ? (() => { try { const v = JSON.parse(x); return Array.isArray(v) ? v : []; } catch (e) { return []; } })() : []);
  const fmtD = (s) => { const p = String(s || '').split('-'); return p.length === 3 ? `${+p[1]}/${+p[2]}` : String(s || ''); };
  const failBox = (box) => { box.replaceChildren(); const f = el('div', 'hs-fail', 'Failed to load'); box.appendChild(f); };

  function wire(h, od) {
    host = h; openDetail = od;
    const sec = (id, title, note, bodyId, bodySrc, extraCls) => {
      const s = el('section', 'hs-card'); s.id = id; s.setAttribute('data-embeddable', '');
      s.appendChild(el('h2', null, title));
      const n = el('p', 'hs-note', note); n.id = id + '-note'; s.appendChild(n);
      const b = el('div', extraCls || ''); b.id = bodyId; b.setAttribute('data-source', bodySrc); s.appendChild(b);
      host.appendChild(s);
    };
    sec('in-brief', '市場重點', '—', 'in-brief-list', 'brief', 'hs-in-brief');
    sec('in-themes', '概念股亮點', '「短線動能」看最近的盤面和法人買賣，「明年看法」看各家投顧的 2027 年展望。有亮點不代表適合現在買，請一併看風險。點股票可以看細項。', 'in-themes-list', 'themes', 'hs-grid');
    sec('in-thesis', '我的持股：投資論點追蹤', '你的目標是等打平。這裡記錄當初買進的理由和要追蹤的指標，綠燈代表理由還成立、黃燈要留意、紅燈代表轉弱。', 'in-thesis-list', 'thesis thesis_gap', 'hs-grid');
    sec('in-cal', '接下來的重要事件', '依日期排序，「高」代表對你的持股或大盤影響較大。日期標「待公告」的是預估，以官方公告為準。', 'in-cal-box', 'catalysts', 'hs-scroll');
    sec('in-sec', '產業觀察', '你的持股和觀察名單相關的產業。點股票代號可以看細項。', 'in-sec-list', 'sectors', 'hs-grid');
    host.appendChild(el('p', 'hs-note', '市場重點、投資論點和產業觀察由 Claude 整理公開新聞與官方資料後寫成，每次你說「更新」時一起更新。這是分析，不是買賣建議。'));
    host.addEventListener('click', (ev) => { const a = ev.target.closest('[data-code]'); if (a && openDetail) openDetail(a.dataset.code); });
  }

  function drawBrief() {
    const box = document.getElementById('in-brief-list'), note = document.getElementById('in-brief-note');
    const d = dash.data('brief');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') { failBox(box); note.textContent = ''; } return; }
    const rows = [...d.data].sort((a, b) => a.order - b.order);
    note.textContent = rows[0] ? `整理時間 ${String(rows[0].date).replace(/-/g, '/')}。紅色標籤是對台股偏多，綠色是偏空。` : '目前沒有內容。';
    box.replaceChildren();
    rows.forEach(r => {
      const it = el('div', 'hs-in-item'); it.dataset.source = 'brief'; it.dataset.where = 'order=' + r.order;
      const top = el('div', 'hs-in-top');
      top.appendChild(el('span', 'hs-pill hs-muted', r.cat));
      const im = el('span', 'hs-flag ' + (r.impact === '偏多' ? 'good' : r.impact === '偏空' ? 'bad' : 'ok'), r.impact);
      im.dataset.field = 'impact'; top.appendChild(im);
      const t = el('b', 'hs-in-title', r.title); t.dataset.field = 'title'; top.appendChild(t);
      it.appendChild(top);
      const p = el('p', 'hs-in-text', r.text); p.dataset.field = 'text'; it.appendChild(p);
      box.appendChild(it);
    });
  }

  function drawThesis() {
    const box = document.getElementById('in-thesis-list');
    const d = dash.data('thesis'), g = dash.data('thesis_gap');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const G = g.status === 'ok' ? new Map(g.data.map(r => [r.code, r])) : new Map();
    box.replaceChildren();
    d.data.forEach(t => {
      const c = el('div', 'hs-card hs-in-th'); c.dataset.source = 'thesis'; c.dataset.where = 'code=' + t.code;
      const head = el('div', 'hs-in-top');
      const nm = el('button', 'hs-in-link', `${t.code} ${t.name}`); nm.dataset.code = t.code; head.appendChild(nm);
      head.appendChild(el('span', 'hs-pill hs-muted', t.goal));
      c.appendChild(head);
      const gr = G.get(t.code);
      const nums = el('div', 'hs-in-nums');
      const num = (lbl, val, src, field) => { const w = el('div', 'hs-label', lbl); const b = el('b', null, val); if (src) { b.dataset.source = src; b.dataset.field = field; b.dataset.where = 'code=' + t.code; } w.appendChild(b); nums.appendChild(w); };
      num('打平價', String(t.breakeven), 'thesis', 'breakeven');
      num('最新收盤', gr && gr.close != null ? String(gr.close) : '—', 'thesis_gap', 'close');
      num('還要漲', gr && gr.gap != null ? (gr.gap > 0 ? '+' : '') + d3.format('.1%')(gr.gap) : '—', 'thesis_gap', 'gap');
      c.appendChild(nums);
      c.appendChild(el('h3', 'hs-in-h', '買進理由'));
      const ul = el('ul', 'hs-in-ul'); arr(t.points).forEach(s => ul.appendChild(el('li', null, s))); c.appendChild(ul);
      c.appendChild(el('h3', 'hs-in-h', '追蹤指標'));
      const kl = el('div', 'hs-in-kpis');
      arr(t.kpis).forEach(k => {
        const row = el('div', 'hs-in-kpi');
        row.appendChild(el('span', 'hs-in-dot ' + (k.status || 'watch')));
        const tx = el('div'); tx.appendChild(el('b', null, k.name)); tx.appendChild(el('div', 'hs-muted', k.note));
        row.appendChild(tx); kl.appendChild(row);
      });
      c.appendChild(kl);
      c.appendChild(el('h3', 'hs-in-h', '風險'));
      const rl = el('ul', 'hs-in-ul'); arr(t.risks).forEach(s => rl.appendChild(el('li', null, s))); c.appendChild(rl);
      const v = el('p', 'hs-in-verdict', t.verdict); v.dataset.field = 'verdict'; c.appendChild(v);
      c.appendChild(el('p', 'hs-muted', `重新檢視時間：${t.review}・更新於 ${String(t.updated).replace(/-/g, '/')}`));
      box.appendChild(c);
    });
  }

  function drawCal() {
    const box = document.getElementById('in-cal-box');
    const d = dash.data('catalysts');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const now = new Date(Date.now() + (new Date().getTimezoneOffset() + 480) * 60000);
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const rows = d.data.filter(r => String(r.date) >= today).sort((a, b) => a.date < b.date ? -1 : 1);
    box.replaceChildren();
    if (!rows.length) { box.appendChild(el('div', 'hs-empty', '目前沒有登錄的未來事件。')); return; }
    const tbl = el('table'); tbl.dataset.source = 'catalysts'; tbl.dataset.rowKey = 'id';
    const th = el('thead'), tr0 = el('tr');
    [['日期', 'date'], ['事件', 'event'], ['地區', 'region', 'hs-hide-narrow'], ['影響', 'level'], ['為什麼重要', 'why', 'hs-hide-narrow']].forEach(([t, f, cls]) => { const h = el('th', cls || null, t); h.dataset.field = f; tr0.appendChild(h); });
    th.appendChild(tr0); tbl.appendChild(th);
    const tb = el('tbody');
    rows.forEach(r => {
      const tr = el('tr'); tr.dataset.key = r.id;
      tr.appendChild(el('td', null, fmtD(r.date) + ' ' + (r.when || '')));
      const ev = el('td', 'wrap'); ev.appendChild(el('span', 'hs-name', r.event)); const sub = el('div', 'hs-muted hs-in-narrow', r.why); ev.appendChild(sub); tr.appendChild(ev);
      tr.appendChild(el('td', 'hs-hide-narrow hs-muted', r.region));
      const lv = el('td'); lv.appendChild(el('span', 'hs-flag ' + (r.level === '高' ? 'warn' : 'ok'), r.level)); tr.appendChild(lv);
      tr.appendChild(el('td', 'wrap hs-hide-narrow hs-muted', r.why));
      tb.appendChild(tr);
    });
    tbl.appendChild(tb); box.appendChild(tbl);
  }

  function drawSec() {
    const box = document.getElementById('in-sec-list');
    const d = dash.data('sectors'), m = dash.data('market');
    if (d.status !== 'ok') { box.replaceChildren(); if (d.status === 'error') failBox(box); return; }
    const M = m.status === 'ok' ? new Map(m.data.map(r => [r.code, r])) : new Map();
    box.replaceChildren();
    d.data.forEach(s => {
      const c = el('div', 'hs-card'); c.dataset.source = 'sectors'; c.dataset.where = 'sector=' + s.sector;
      const head = el('div', 'hs-in-top');
      head.appendChild(el('b', 'hs-in-title', s.sector));
      head.appendChild(el('span', 'hs-flag ' + (s.stance === '偏多' ? 'good' : s.stance === '偏空' ? 'bad' : 'ok'), s.stance));
      c.appendChild(head);
      const p = el('p', 'hs-in-text', s.summary); p.dataset.field = 'summary'; c.appendChild(p);
      c.appendChild(el('h3', 'hs-in-h', '推動因素'));
      const a = el('ul', 'hs-in-ul'); arr(s.drivers).forEach(x => a.appendChild(el('li', null, x))); c.appendChild(a);
      c.appendChild(el('h3', 'hs-in-h', '風險'));
      const b = el('ul', 'hs-in-ul'); arr(s.risks).forEach(x => b.appendChild(el('li', null, x))); c.appendChild(b);
      const cs = el('div', 'hs-in-codes');
      arr(s.codes).forEach(code => { const r = M.get(code); const bt = el('button', 'hs-chip', r ? `${code} ${r.name}` : code); bt.dataset.code = code; cs.appendChild(bt); });
      c.appendChild(cs);
      box.appendChild(c);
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
      const c = el('div', 'hs-card hs-in-th'); c.dataset.source = 'themes'; c.dataset.where = 'theme=' + t.theme;
      c.appendChild(el('b', 'hs-in-title', t.theme));
      const nums = el('div', 'hs-in-nums');
      const box2 = (lbl, n, f) => { const w = el('div', 'hs-label', lbl); const b = el('b', null, stars(n)); b.dataset.field = f; if (n === 0) b.className = 'hs-dn'; w.appendChild(b); nums.appendChild(w); };
      box2('短線動能', t.momentum, 'momentum'); box2('明年看法', t.consensus, 'consensus');
      c.appendChild(nums);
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
      box.appendChild(c);
    });
  }

  function draw() {
    if (!host) return;
    drawBrief(); drawThemes(); drawThesis(); drawCal(); drawSec();
  }
  return { wire, draw };
})();
