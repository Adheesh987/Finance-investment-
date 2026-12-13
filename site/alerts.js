/* Automatic alerts. Watches everything you own or follow (real portfolio, practice portfolio, autopilot, watchlist)
   and flags what matters: big price moves, verdict changes, important news, unusual volume, earnings coming up,
   a bad day for the whole portfolio, one holding grown too big, and holdings that clash with My preferences.
   Runs in the browser whenever the site is open (every minute, and on every live price update). */
(() => {
  const G = window.IDK; if (!G) return;
  const {store, esc, pc, px} = G;
  const BY = () => G.BY, D = () => G.D;
  const KEY = 'id_notes', SEEN = 'id_seen_rt', SET = 'id_alert_set';
  const RULES = [['move', 'Big price moves'], ['rating', 'Verdict changes'], ['news', 'Important news'], ['volume', 'Unusual trading volume'],
    ['earn', 'Earnings in the next 3 days'], ['port', 'Bad day for a whole portfolio'], ['conc', 'One holding too big'], ['pref', "Holdings that clash with My preferences"]];
  const settings = () => ({move: true, rating: true, news: true, volume: true, earn: true, port: true, conc: true, pref: true, watch: true, pop: false, ...(store.get(SET, {}) || {})});
  const today = () => new Date().toISOString().slice(0, 10);
  const IMPORTANT = /\b(bankrupt\w*|chapter 11|fraud|probe|investigat\w*|lawsuit|sued|recall\w*|halt\w*|suspend\w*|downgrad\w*|upgrad\w*|guidance|profit warning|warns?|resign\w*|steps down|ceo|default\w*|delist\w*|merger|acquir\w*|takeover|buyout|bid for|earnings|results|beats?|miss(es|ed)?|dividend (cut|hike|raise|suspend)|layoffs?|job cuts|restat\w*|short seller|hack\w*|breach|sanction\w*|tariff\w*|fine[ds]?|antitrust|plunge\w*|soar\w*|surge\w*|tumble\w*)\b/i;
  const SEVERE = /\b(bankrupt\w*|chapter 11|fraud|probe|investigat\w*|halt\w*|suspend\w*|profit warning|default\w*|delist\w*|restat\w*|short seller|downgrad\w*|takeover|buyout|acquir\w*|delayed? (filing|10-?[qk])|late filing|10-?q delay|accounting)\b/i;

  // ---- what do you own or follow?
  function holdings() {
    const H = {};
    const add = (t, where, q = 0, v = 0) => { if (!t) return; const h = H[t] = H[t] || {t, where: new Set(), q: {}, v: {}}; h.where.add(where); h.q[where] = q; h.v[where] = v; };
    const Hh = store.get('id_hold', null) || {tx: []}, net = {};
    (Hh.tx || []).forEach(x => net[x.t] = (net[x.t] || 0) + (x.side === 'buy' ? +x.qty : -x.qty));
    Object.entries(net).forEach(([t, q]) => { if (q > 1e-9) { const r = BY()[t]; add(t, 'real', q, r ? q * r.px / (G.fx(r.ccy) || 1) : 0); } });
    [['id_sim_me', 'practice'], ['id_sim', 'autopilot']].forEach(([k, w]) => Object.entries((store.get(k, null) || {}).pos || {}).forEach(([t, p]) => {
      if (p.sh > 0) { const r = BY()[t]; add(t, w, p.sh, r ? p.sh * r.px / (G.fx(r.ccy) || 1) : 0); } }));
    if (settings().watch) (store.get('id_watch', []) || []).forEach(t => add(t, 'watchlist'));
    return H;
  }
  const WN = {real: 'your portfolio', practice: 'your practice portfolio', autopilot: 'your autopilot', watchlist: 'your watchlist'};
  const whereTxt = h => [...h.where].map(w => WN[w]).join(', ');

  // ---- live headlines (fetched every 5 minutes): the market feed, plus a company search for your biggest holdings
  let LIVE = [], liveAt = 0;
  async function refreshLive() {
    if (!G.liveNews || Date.now() - liveAt < 5 * 60e3) return; liveAt = Date.now();
    const H = holdings(), own = Object.values(H).filter(h => !(h.where.size === 1 && h.where.has('watchlist')))
      .sort((a, b) => Math.max(...Object.values(b.v)) - Math.max(...Object.values(a.v))).slice(0, 8);
    const got = [...await G.liveNews().catch(() => [])];
    for (const h of own) { got.push(...await G.liveNews(h.t, BY()[h.t]?.n || h.t).catch(() => [])); await new Promise(r => setTimeout(r, 400)); }
    const seen = new Set(); LIVE = got.filter(n => n.ts && n.title && !seen.has(n.title) && seen.add(n.title));
  }
  G.liveHeadlines = () => LIVE;

  // ---- the checks
  function scan() {
    const S = settings(), B = BY(), Dd = D(); if (!B || !Dd?.scr?.length) return [];
    const H = holdings(), out = [], day = today(), seen = store.get(SEEN, {}) || {}, now = Date.now();
    const add = (k, sev, t, title, body, href) => out.push({k: day + '|' + k, sev, t, title, body, href: href || (t ? '#s-' + t : '#alerts'), ts: now});
    for (const h of Object.values(H)) {
      const r = B[h.t]; if (!r) continue;
      const dvol = (r.vol || 30) / Math.sqrt(252), mv = r.d1;
      const k = S.sens || 2.5;
      if (S.move && mv != null && Math.abs(mv) >= Math.max(k * 1.6, k * dvol)) {
        const x = Math.abs(mv) / dvol;
        add(`${h.t}|move|${mv > 0 ? 'up' : 'dn'}`, Math.abs(mv) >= Math.max(8, 4 * dvol) ? 'high' : 'med', h.t, `${r.t} ${mv > 0 ? 'jumped' : 'fell'} ${pc(Math.abs(mv), 1).replace('+', '')} today`,
          `That's about ${x.toFixed(1)}× its normal daily move. In ${whereTxt(h)}. Now ${px(r.px, r.ccy)}, verdict ${r.rt}.`);
      }
      if (S.rating && r.rt) {
        if (seen[h.t] && seen[h.t] !== r.rt) {
          const down = /Sell/.test(r.rt) || (/Buy/.test(seen[h.t]) && r.rt === 'Hold');
          add(`${h.t}|rt|${r.rt}`, down && h.where.has('watchlist') && h.where.size === 1 ? 'med' : down ? 'high' : 'med', h.t, `${r.t} verdict changed: ${seen[h.t]} → ${r.rt}`,
            `${down ? 'A downgrade. Re-read the analysis before adding more.' : 'An upgrade: the evidence has improved.'} In ${whereTxt(h)}.`);
        }
        seen[h.t] = r.rt;
      }
      if (S.volume && (r.vr || 0) >= 2.5) add(`${h.t}|vol`, 'med', h.t, `${r.t} is trading at ${r.vr.toFixed(1)}× its usual volume`, `Heavy trading often comes before or with news. In ${whereTxt(h)}.`);
      if (S.earn && r.ed) { const dd = Math.round((new Date(r.ed + 'T00:00') - new Date(day + 'T00:00')) / 864e5);
        if (dd >= 0 && dd <= 3) add(`${h.t}|earn|${r.ed}`, 'low', h.t, `${r.t} reports earnings ${dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : 'in ' + dd + ' days'}`, `Results can move the price sharply either way. In ${whereTxt(h)}.`); }
      if (S.pref && G.avoidWhy && !h.where.has('watchlist') && G.avoidWhy(r)) add(`${h.t}|pref`, 'med', h.t, `You hold ${r.t}, but ${G.avoidWhy(r)}`, `It's in ${whereTxt(h)}. Change it in My preferences, or consider selling.`, '#me@avoid');
    }
    // news about what you own or follow (last 36 hours)
    if (S.news) {
      const since = now - 36 * 36e5;
      const per = {}, C = [];
      const seenT = new Set();
      [...LIVE, ...(Dd.news || [])].filter(n => Date.parse(n.ts) > since && n.tickers?.length && !seenT.has(n.title) && seenT.add(n.title)).forEach(n => {
        // the story must be about the stock (named in the headline), not just mention it in passing
        const t = n.tickers.slice(0, 2).find(x => H[x]); if (!t) return;
        const txt = n.title + ' ' + (n.summary || ''), big = IMPORTANT.test(txt) || Math.abs(n.sent || 0) >= .35; if (!big) return;
        C.push({t, n, sev: SEVERE.test(n.title) && !(H[t].where.has('watchlist') && H[t].where.size === 1) ? 'high' : 'med', w: (SEVERE.test(n.title) ? 2 : 0) + Math.abs(n.sent || 0) + (n.tickers[0] === t ? 1 : 0) - (/market today|live (updates|coverage)|futures|pre-bell|stocks (fall|rise|slip|rally)|wall street|exchange-traded funds/i.test(n.title) ? 2 : 0) + Date.parse(n.ts) / 1e13});
      });
      C.sort((a, b) => b.w - a.w).forEach(({t, n, sev}) => { if ((per[t] = (per[t] || 0) + 1) > 2) return;   // at most two stories per stock a day
        add(`${t}|news|${(n.title || '').slice(0, 60)}`, sev, t, `News on ${t}: ${n.title}`,
          `${n.src || ''}${n.sent != null ? ` · tone ${n.sent > .1 ? 'positive' : n.sent < -.1 ? 'negative' : 'neutral'}` : ''}. In ${whereTxt(H[t])}.`, n.url || '#s-' + t); });
    }
    // whole-portfolio checks
    for (const w of ['real', 'practice', 'autopilot']) {
      const L = Object.values(H).filter(h => h.where.has(w) && h.v[w] > 0); if (!L.length) continue;
      const tot = L.reduce((a, h) => a + h.v[w], 0), chg = L.reduce((a, h) => { const d = BY()[h.t]?.d1 || 0; return a + h.v[w] * d / (100 + d); }, 0) / tot * 100;
      if (S.port && chg <= -3) add(`${w}|port`, chg <= -5 ? 'high' : 'med', null, `${WN[w][0].toUpperCase() + WN[w].slice(1)} is down ${pc(Math.abs(chg), 1).replace('+', '')} today`,
        `Biggest drags: ${L.map(h => [h, h.v[w] * (BY()[h.t]?.d1 || 0)]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([h]) => `${h.t} ${pc(BY()[h.t]?.d1, 1)}`).join(', ')}.`, w === 'real' ? '#pf' : '#sim');
      if (S.conc && L.length >= 3) { const top = L.sort((a, b) => b.v[w] - a.v[w])[0], sh = top.v[w] / tot;
        if (sh > .35) add(`${w}|conc|${top.t}|${day.slice(0, 8)}`, 'low', top.t, `${top.t} is ${Math.round(sh * 100)}% of ${WN[w]}`, 'One stock that size means its bad days are your bad days. Many investors cap a single holding at 10 to 20%.'); }
    }
    store.set(SEEN, seen);
    return out;
  }

  // ---- store, badge, pop-ups
  const notes = () => store.get(KEY, []) || [];
  function run() {
    let N = notes(); const have = new Set(N.map(n => n.k)), fresh = scan().filter(n => !have.has(n.k));
    if (!fresh.length) return paint();
    N = [...fresh, ...N].slice(0, 150); store.set(KEY, N); paint();
    const S = settings(), loud = fresh.filter(n => n.sev !== 'low');
    loud.slice(0, 3).forEach((n, i) => setTimeout(() => popup(n), i * 600));
    if (loud.length > 3) setTimeout(() => popup({sev: 'med', title: `${loud.length - 3} more new alerts`, body: 'Open the bell to see them all.', href: '#alerts'}), 1900);
    syncPush();
  }
  // ---- in-app pop-ups at the top right, under the bell (tap to open, swipe or ✕ to dismiss, fade after 9 seconds)
  function popup(n) {
    let box = document.getElementById('apops'); if (!box) { box = document.createElement('div'); box.id = 'apops'; document.body.appendChild(box); }
    const el = document.createElement('a'); el.className = 'apop ' + (n.sev || 'med'); el.href = n.href || '#alerts'; if (/^https?:/.test(el.href) && !String(n.href).startsWith('#')) { el.target = '_blank'; el.rel = 'noopener'; }
    el.innerHTML = `<span class="apic">${n.sev === 'high' ? '!' : '🔔'}</span><span class="aptx"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span></span><button class="apx" aria-label="Dismiss">✕</button>`;
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
    el.querySelector('.apx').onclick = e => { e.preventDefault(); e.stopPropagation(); kill(); };
    el.addEventListener('click', () => setTimeout(kill, 50));
    let x0 = null; el.addEventListener('touchstart', e => x0 = e.touches[0].clientX, {passive: true}); el.addEventListener('touchend', e => { if (x0 != null && Math.abs(e.changedTouches[0].clientX - x0) > 60) kill(); x0 = null; });
    box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
    setTimeout(kill, 9000);
  }
  G.alertPopup = popup;

  // ---- phone notifications (Web Push): alerts arrive on the lock screen even when the app is closed
  const PUSH_URL = () => (window.ID_CONFIG?.supabaseUrl || '') + '/functions/v1/push';
  const VAPID = 'BEyseW0R0l9Cl99tZbKIeHVhdzgdKydUjXldSs12LOIuleygCiph2vfUTnb7auoHvZeAShKdMj2VLLDVbP9mbxg';
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iosNeedsInstall = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || ((navigator.platform === 'MacIntel' || /Macintosh/.test(navigator.userAgent)) && navigator.maxTouchPoints > 1) ? !(matchMedia('(display-mode: standalone)').matches || navigator.standalone) : false;
  function pushList() {
    const H = holdings(), B = BY() || {};
    return Object.values(H).map(h => { const r = B[h.t] || {}, dv = (r.vol || 30) / Math.sqrt(252), k = settings().sens || 2.5;
      return {t: h.t, n: r.n || h.t, thr: +Math.max(k * 1.6, k * dv).toFixed(2), own: !(h.where.size === 1 && h.where.has('watchlist')), rt: r.rt || ''}; })
      .sort((a, b) => b.own - a.own).slice(0, 60);
  }
  async function postPush(action, sub) {
    const S = settings(), r = await fetch(PUSH_URL(), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action, sub: sub.toJSON ? sub.toJSON() : sub, tickers: pushList(), settings: {move: S.move, rating: S.rating, news: S.news, port: S.port}})});
    return r.json().catch(() => ({}));
  }
  async function currentSub() { if (!pushOK()) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; }
  async function pushOn() {
    if (!pushOK()) { G.toast?.('This browser can\'t do phone notifications'); return false; }
    if (iosNeedsInstall()) { G.toast?.('On iPhone and iPad, install the app first (Install app, top right)'); return false; }
    const perm = await Notification.requestPermission(); if (perm !== 'granted') { G.toast?.('Notifications are blocked. Allow them in your phone\'s settings for this app.'); return false; }
    const reg = await navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready);
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64(VAPID)});
    const res = await postPush('subscribe', sub);
    if (res.error) { G.toast?.('Couldn\'t turn on notifications: ' + res.error); return false; }
    const S = settings(); S.push = true; store.set(SET, S); store.set('id_push_sig', JSON.stringify(pushList()));
    G.toast?.('Phone notifications are on. A test notification is on its way.'); return true;
  }
  async function pushOff() {
    const sub = await currentSub(); if (sub) { await postPush('unsubscribe', sub).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    const S = settings(); S.push = false; store.set(SET, S); G.toast?.('Phone notifications are off');
  }
  // keep the server's list in step with what you own or watch (only sends when it changed)
  async function syncPush() {
    if (!settings().push) return; const sig = JSON.stringify(pushList()); if (sig === store.get('id_push_sig', '')) return;
    const sub = await currentSub().catch(() => null); if (!sub) return;
    const r = await postPush('update', sub).catch(() => null); if (r && !r.error) store.set('id_push_sig', sig);
  }
  G.pushOn = pushOn; G.pushOff = pushOff;

  function paint() {
    let b = document.getElementById('bell');
    if (!b) { const host = document.querySelector('.hright'); if (!host) return; b = document.createElement('a'); b.id = 'bell'; b.href = '#alerts'; b.className = 'acct bell'; b.setAttribute('aria-label', 'Alerts');
      host.prepend(b); }
    const n = notes().filter(x => !x.read).length;
    b.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>${n ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : ''}`;
    b.title = n ? `${n} new alert${n > 1 ? 's' : ''}` : 'Alerts';
  }
  const SEVL = {high: ['dn', 'Important'], med: ['', 'Worth a look'], low: ['mut', 'FYI']};
  function feedHTML(limit = 60) {
    const N = notes().slice(0, limit);
    if (!N.length) return '<div class="empty">Nothing flagged yet. Add stocks to your portfolio, the simulator or your watchlist and I\'ll watch them for you.</div>';
    return N.map(n => `<div class="li anote${n.read ? '' : ' unread'}"><span style="flex:1;min-width:0"><span class="xs ${SEVL[n.sev][0]}"><b>${SEVL[n.sev][1]}</b></span> <span class="xs mut">${new Date(n.ts).toLocaleString([], {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}</span><br>
      <a href="${esc(n.href)}"${/^https?:/.test(n.href) ? ' target="_blank" rel="noopener"' : ''}><b>${esc(n.title)}</b></a><div class="sm mut">${esc(n.body)}</div></span></div>`).join('');
  }
  function settingsHTML() {
    const S = settings();
    const L = [...RULES, ['watch', 'Include my watchlist']], n = L.filter(([k]) => S[k]).length;
    return `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
      <details class="adrop" id="aset"><summary><span>Alert me about</span> <b>${n === L.length ? 'Everything' : n + ' of ' + L.length + ' selected'}</b> <span class="chev">▾</span></summary>
        <div class="adrop-list">${L.map(([k, l]) => `<label><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
        <div class="row" style="gap:6px;margin-top:6px"><button type="button" data-all="1">Select all</button><button type="button" data-all="0">Clear all</button></div></div></details>
      <label class="sm">Price moves: <select id="asens"><option value="2"${S.sens == 2 ? ' selected' : ''}>Sensitive (smaller moves too)</option><option value="2.5"${!S.sens || S.sens == 2.5 ? ' selected' : ''}>Normal</option><option value="4"${S.sens == 4 ? ' selected' : ''}>Only big moves</option></select></label></div>
      <div class="pushbox"><b>Phone notifications</b> <span class="xs mut">${S.push ? 'On for this device' : 'Off'}</span>
       <p class="sm" style="margin:4px 0 8px">Get big price moves, verdict changes and important news on your stocks as normal phone notifications, <b>even when the app is closed</b>. While the app is open they also pop up at the top right.</p>
       ${pushOK() ? (iosNeedsInstall() ? `<p class="sm"><b>On iPhone and iPad:</b> install the app first (the <b>Install app</b> button at the top), open it from your home screen, then come back here.</p>` : `<button class="pri" id="apush">${S.push ? 'Turn off phone notifications' : 'Turn on phone notifications'}</button>${S.push ? ' <button class="ghost" id="aptest">Send a test</button>' : ''}`)
         : '<p class="xs mut">This browser can\'t do phone notifications. Alerts still pop up at the top right while the app is open.</p>'}
       <p class="xs mut" style="margin-top:6px">To send these, the server keeps this device's notification address and the tickers you own or watch (no amounts, nothing from your account). Turning them off deletes it.</p></div>`;
  }
  // the Alerts page: automatic alerts first, then the price/verdict alerts you set yourself
  const manual = G.ROUTES.alerts;
  G.ROUTES.alerts = (...a) => {
    manual(...a);
    const main = G.main, N = notes();
    const sec = document.createElement('section'); sec.className = 'card'; sec.id = 'autoal'; sec.style.marginTop = '10px';
    sec.innerHTML = `<h2>Automatic alerts <span class="xs mut">${N.filter(n => !n.read).length} new</span></h2>
      <p class="sm mut" style="margin-top:-4px">I watch everything in your real portfolio, practice portfolio, autopilot${settings().watch ? ' and watchlist' : ''} and flag big price moves, verdict changes, important news, unusual volume, earnings dates, bad portfolio days, oversized holdings and anything that clashes with My preferences. Checked every minute while the site is open.</p>
      ${settingsHTML()}<div class="row" style="gap:6px;margin:8px 0"><button id="aread">Mark all read</button><button id="aclear">Clear all</button></div><div id="afeed">${feedHTML()}</div>
      <h2 style="margin-top:16px">Your own price and verdict alerts</h2>`;
    const h1 = main.querySelector('h1'), p = h1?.nextElementSibling; (p || h1).after(sec);
    const sum = () => { store.set('id_push_sig', ''); syncPush(); const L = [...RULES.map(r => r[0]), 'watch'], S = settings(), n = L.filter(k => S[k]).length; sec.querySelector('#aset summary b').textContent = n === L.length ? 'Everything' : n + ' of ' + L.length + ' selected'; };
    sec.querySelectorAll('#aset input[data-k]').forEach(b => b.onchange = () => { const S = settings(); S[b.dataset.k] = b.checked; store.set(SET, S); sum(); });
    sec.querySelectorAll('#aset [data-all]').forEach(b => b.onclick = () => { const S = settings(), on = b.dataset.all === '1'; sec.querySelectorAll('#aset input[data-k]').forEach(x => { x.checked = on; S[x.dataset.k] = on; }); store.set(SET, S); sum(); });
    sec.querySelector('#asens').onchange = e => { const S = settings(); S.sens = +e.target.value; store.set(SET, S); syncPush(); };
    document.addEventListener('click', e => { const d = sec.querySelector('#aset'); if (d?.open && !d.contains(e.target)) d.open = false; });
    const pb = sec.querySelector('#apush'); if (pb) pb.onclick = async () => { pb.disabled = true; pb.textContent = 'Working…'; try { settings().push ? await pushOff() : await pushOn(); } catch (e) { G.toast?.('Couldn\'t change notifications: ' + (e.message || e)); } G.ROUTES.alerts(); };
    const pt = sec.querySelector('#aptest'); if (pt) pt.onclick = async () => { const sub = await currentSub(); if (!sub) return G.toast?.('Turn notifications on first'); const r = await postPush('test', sub); G.toast?.(r.warn ? 'Test failed: ' + r.warn : 'Test sent: check your notifications'); };
    sec.querySelector('#aread').onclick = () => { store.set(KEY, notes().map(n => ({...n, read: true}))); paint(); G.ROUTES.alerts(); };
    sec.querySelector('#aclear').onclick = () => { if (confirm('Clear all automatic alerts?')) { store.set(KEY, []); paint(); G.ROUTES.alerts(); } };
    // opening the page counts as seeing them
    setTimeout(() => { store.set(KEY, notes().map(n => ({...n, read: true}))); paint(); }, 4000);
  };
  G.alertsRun = run; G.alertNotes = notes; G.alertFeed = feedHTML;
  // if the Alerts page was drawn before this file loaded (opening the app straight on #alerts), draw it again with the automatic section
  const fix = () => { if (/^#alerts/.test(location.hash) && document.querySelector('main h1') && !document.getElementById('autoal')) G.ROUTES.alerts(); };
  [300, 1500, 4000].forEach(t => setTimeout(fix, t));
  const boot = () => { if (G.D?.scr?.length) { run(); setInterval(run, 60000); const L = () => refreshLive().then(run).catch(() => {}); setTimeout(L, 4000); setInterval(L, 5 * 60e3); } else setTimeout(boot, 1500); };
  setTimeout(paint, 300); setTimeout(boot, 2500);
  addEventListener('hashchange', paint);
})();
