/* Live prices. Every 15 seconds while a market is open (2 minutes when everything is shut), fetch fresh quotes for what's on screen:
   the ticker tape, the stock you're looking at, your holdings and your watchlist. Trades and portfolio values use these prices too. */
(() => {
  const C = window.ID_CONFIG, X = () => window.IDK;
  if (!C || !C.supabaseUrl) return;
  const U = C.supabaseUrl + '/functions/v1/quotes';
  const TAPE = [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^DJI', 'Dow'], ['^STI', 'STI'], ['^HSI', 'Hang Seng'], ['^N225', 'Nikkei'], ['000001.SS', 'Shanghai'], ['^TNX', 'US 10Y'], ['GC=F', 'Gold'], ['CL=F', 'Oil'], ['BTC-USD', 'Bitcoin'], ['SGD=X', 'USD/SGD']];
  const Q = {}; let anyOpen = true, fails = 0, timer = null, lastBars = 0;
  const dayIn = (t, tz) => { try { return new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(t * 1000)); } catch { return null; } };
  const hm = (t, tz) => { try { return new Intl.DateTimeFormat('en-GB', {timeZone: tz, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false}).formatToParts(new Date(t * 1000)).reduce((o, p) => (o[p.type] = p.value, o), {}); } catch { return null; } };
  async function headers() {
    const h = {}, k = localStorage.getItem('id_key'); if (k) h['x-k'] = k;
    const tok = window.ACCT?.token ? await window.ACCT.token() : null; if (tok) h.Authorization = 'Bearer ' + tok;
    return h;
  }
  async function get(qs) {
    const r = await fetch(U + '?' + qs, {headers: await headers(), cache: 'no-store'});
    if (!r.ok) throw new Error(r.status); return r.json();
  }
  function want() {
    const S = [], I = X(), st = I.store;
    if (I.cur) S.push(I.cur.t);
    for (const k of ['id_sim_me', 'id_sim']) Object.keys(st.get(k, {})?.pos || {}).forEach(t => S.push(t));
    st.get('id_watch', []).forEach(t => S.push(t));
    TAPE.forEach(([t]) => S.push(t));
    return [...new Set(S)].slice(0, 40);
  }
  // ---- ticker tape
  function tape() {
    let el = document.getElementById('tape');
    if (!el) { const top = document.querySelector('.top'); if (!top) return; el = document.createElement('div'); el.id = 'tape'; el.setAttribute('aria-label', 'Market prices'); top.after(el); setTimeout(() => X().setHH && X().setHH(), 0); }
    const I = X(), B = Object.fromEntries((I.D.mk?.board || []).map(b => [b.t, b]));
    const rows = TAPE.map(([t, n]) => { const q = Q[t], b = B[t] || {}; const p = q?.p ?? b.px, d = q?.pc ? (q.p / q.pc - 1) * 100 : b.d1;
      return p == null ? null : {t, n, p: I.num(p, p >= 1000 ? 0 : 2), d: (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + I.pc(d, 2), c: I.cls(d), open: !!q?.open}; }).filter(Boolean);
    const key = rows.map(r => r.t).join('|');
    const tt = el.querySelector('.tt');
    if (tt && el.dataset.key === key) {
      // update numbers in place: rebuilding the strip would restart the scroll animation and make it jump
      rows.forEach(r => el.querySelectorAll(`.ti[data-t="${CSS.escape(r.t)}"]`).forEach(a => {
        const [tp, ch, dot] = [a.querySelector('.tp'), a.querySelector('.tc'), a.querySelector('.dot')];
        if (tp.textContent !== r.p) tp.textContent = r.p;
        if (ch.textContent !== r.d) { ch.textContent = r.d; ch.className = 'tc ' + r.c; }
        dot.classList.toggle('off', !r.open); dot.title = r.open ? 'Market open: live price' : '';
      }));
      return;
    }
    const items = rows.map(r => `<a href="#markets" class="ti" data-t="${I.esc(r.t)}"><i class="dot${r.open ? '' : ' off'}" title="${r.open ? 'Market open: live price' : ''}"></i><span class="tn">${r.n}</span><span class="tp" data-tp="${I.esc(r.t)}">${r.p}</span><span class="tc ${r.c}">${r.d}</span></a>`).join('');
    el.dataset.key = key;
    el.innerHTML = `<div class="tt">${items}${items}</div>`;
  }
  function flash(el, up) { if (!el) return; el.classList.remove('fup', 'fdn'); void el.offsetWidth; el.classList.add(up ? 'fup' : 'fdn'); }
  // ---- apply a batch of quotes
  function apply(q) {
    const I = X(), BY = I.BY, B = Object.fromEntries((I.D.mk?.board || []).map(b => [b.t, b]));
    for (const [t, v] of Object.entries(q)) {
      if (v.p == null) continue;
      const old = Q[t]?.p; Q[t] = v;
      const d1 = v.pc ? (v.p / v.pc - 1) * 100 : null;
      if (BY[t]) { BY[t].px = v.p; if (d1 != null) BY[t].d1 = +d1.toFixed(2); }
      if (B[t]) { B[t].px = v.p; if (d1 != null) B[t].d1 = +d1.toFixed(2); }
      Q[t]._chg = old != null && old !== v.p ? (v.p > old ? 1 : -1) : 0;
    }
    anyOpen = Object.values(q).some(v => v.open);
    tape();
    if (window.ACCT?.stage === 'in') I.autoRun?.();   // stop-loss / take-profit react to live prices
    const c = I.cur, v = c && Q[c.t];
    if (v) {
      c.quote(v, dayIn(v.t, v.tz));
      const pe = document.getElementById('lpx'), de = document.getElementById('ld1'), se = document.getElementById('lstat');
      if (pe) { pe.textContent = I.px(v.p, c.ccy); if (v._chg) flash(pe, v._chg > 0); }
      const d1 = v.pc ? (v.p / v.pc - 1) * 100 : null;
      if (de && d1 != null) { de.textContent = I.pc(d1, 2); de.className = 'm ' + I.cls(d1); }
      if (se) { const t = hm(v.t, v.tz); se.innerHTML = v.open ? `<span class="live"><i class="dot"></i>LIVE</span> ${t ? t.hour + ':' + t.minute : ''} exchange time` : `Market closed · last price ${t ? t.day + '/' + t.month + ' ' + t.hour + ':' + t.minute : ''}`; if (v.src) se.innerHTML += ` <span class="xs mut">· via ${I.esc(v.src)}</span>`; }
    }
    // pages that show portfolio value: refresh in place when nothing is being typed
    const h = location.hash;
    if (/^#sim/.test(h) && !document.querySelector('#main input:focus, #main select:focus') && document.getElementById('modal')?.hidden !== false) {
      const y = window.scrollY; I.ROUTES.sim(h.includes('=auto') ? 'auto' : null); window.scrollTo(0, y);
    }
  }
  async function bars() {
    const c = X()?.cur; if (!c) return;
    const j = await get('bars=1&s=' + encodeURIComponent(c.t)); const v = j.q?.[c.t]; if (!v || !v.bars?.length || X().cur !== c) return;
    const out = []; for (const b of v.bars) {   // 1-minute bars → 5-minute candles in exchange time
      const k = Math.floor(b[0] / 300), L = out[out.length - 1];
      if (L && L._k === k) { L[2] = Math.max(L[2], b[2] ?? b[4]); L[3] = Math.min(L[3], b[3] ?? b[4]); L[4] = b[4]; L[5] += b[5] || 0; }
      else { const t = hm(k * 300, v.tz); if (!t) continue; const r = [`${t.month}-${t.day} ${t.hour}:${t.minute}`, b[1] ?? b[4], b[2] ?? b[4], b[3] ?? b[4], b[4], b[5] || 0]; r._k = k; out.push(r); }
    }
    c.bars(out);
  }
  async function tick() {
    clearTimeout(timer);
    if (document.hidden || !X()?.D?.meta || document.body.classList.contains('locked')) { timer = setTimeout(tick, 5000); return; }
    try {
      const j = await get('s=' + want().map(encodeURIComponent).join(','));
      apply(j.q || {}); fails = 0;
      if (X().cur && (Date.now() - lastBars > 14000)) { lastBars = Date.now(); await bars().catch(() => {}); }
    } catch (e) { fails++; }
    timer = setTimeout(tick, fails > 3 ? 120000 : anyOpen ? 15000 : 120000);
  }
  // on-demand quotes (used by the assistant): updates the shared prices and returns them
  window.LIVEQ = async syms => { const j = await get('s=' + syms.slice(0, 20).map(encodeURIComponent).join(',')); apply(j.q || {}); return j.q || {}; };
  // first tick soon after each page change, so a newly opened stock goes live straight away
  let seen = null;   // a newly opened stock page goes live straight away
  setInterval(() => { const c = X()?.cur || null; if (c !== seen) { seen = c; lastBars = 0; if (c) tick(); } }, 700);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  const boot = () => { if (X()?.D?.meta) { tape(); tick(); } else setTimeout(boot, 500); };
  boot();
})();
