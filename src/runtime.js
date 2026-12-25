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
