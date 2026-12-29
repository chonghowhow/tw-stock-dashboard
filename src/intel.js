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
