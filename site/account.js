/* Invest Desk accounts: sign up / sign in with email + password (Supabase Auth),
   and sync each person's favourites, simulator portfolio and profile to their own private row. */
(() => {
  const {store, ROUTES, esc, pill, toast} = window.IDK, route = window.IDK.route;
  const CFG = window.ID_CONFIG || {}, ON = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
  const KEYS = {id_watch: 'watch', id_profile: 'profile', id_cmp: 'compare'};
  const SIMK = ['id_sim', 'id_sim_me'];   // both simulator accounts travel together in the 'sim' column
  const btn = document.getElementById('acct');
  const sb = ON ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce'}}) : null;
  const A = window.ACCT = {on: ON, user: null, username: null, needName: false};
  const site = location.origin + location.pathname;
  const USER_RE = /^[A-Za-z0-9_]{3,20}$/;
  const pwOk = p => p.length >= 10 && /[A-Za-z]/.test(p) && /\d/.test(p);

  function setBtn() {
    if (!btn) return;
    btn.hidden = !ON;
    btn.textContent = A.user ? (A.username || 'Account') : 'Sign in';
    btn.classList.toggle('in', !!A.user);
  }

  // ---- sync: every change to a synced key is pushed (debounced) to the person's own row
  const _set = store.set.bind(store); let timer = null;
  store.set = (k, v) => { _set(k, v); if (A.user && (KEYS[k] || SIMK.includes(k)) && A.username) { clearTimeout(timer); timer = setTimeout(push, 1500); } };
  function localRow() { const o = {}; for (const [k, c] of Object.entries(KEYS)) o[c] = store.get(k, c === 'watch' ? [] : null); o.sim = {v: 2, auto: store.get('id_sim', null), me: store.get('id_sim_me', null)}; return o; }
  async function push() {
    if (!A.user || !A.username) return;
    const {error} = await sb.from('portfolios').upsert({user_id: A.user.id, username: A.username, ...localRow(), updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    A.sync = error ? {ok: false, msg: error.message, at: new Date()} : {ok: true, at: new Date()};
    if (error) { console.warn('sync failed', error.message); toast('Couldn\u2019t save to your account: ' + error.message); }
  }
  async function pull() {
    const {data, error} = await sb.from('portfolios').select('*').eq('user_id', A.user.id).maybeSingle();
    if (error) { A.sync = {ok: false, msg: error.message, at: new Date()}; toast('Couldn\u2019t load your saved data: ' + error.message); return; }
    A.sync = {ok: true, at: new Date()};
    if (!data) {                                  // first sign-in: create the row from what's on this device
      const name = A.user.user_metadata?.username;
      if (!name || !USER_RE.test(name)) { A.needName = true; return; }
      const {error: e2} = await sb.from('portfolios').insert({user_id: A.user.id, username: name, ...localRow()});
      if (e2) { if (e2.code === '23505') A.needName = true; else { A.sync = {ok: false, msg: e2.message, at: new Date()}; toast('Couldn\u2019t create your saved space: ' + e2.message); } return; }
      A.username = name; return;
    }
    A.username = data.username;
    const mine = localRow(); let changed = false;
    for (const [k, c] of Object.entries(KEYS)) if (data[c] != null && JSON.stringify(data[c]) !== JSON.stringify(mine[c])) { _set(k, data[c]); changed = true; }
    if (data.sim) { const srv = data.sim.v === 2 ? data.sim : {auto: data.sim, me: null};
      if (srv.auto && JSON.stringify(srv.auto) !== JSON.stringify(mine.sim.auto)) { _set('id_sim', srv.auto); changed = true; }
      if (srv.me && JSON.stringify(srv.me) !== JSON.stringify(mine.sim.me)) { _set('id_sim_me', srv.me); changed = true; } }
    const flag = 'id_pulled_' + A.user.id;
    if (changed && !sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, '1'); location.reload(); }
    sessionStorage.setItem(flag, '1');
  }

  if (ON) sb.auth.onAuthStateChange((ev, session) => {
    const before = A.user?.id; A.user = session?.user || null;
    if (ev === 'PASSWORD_RECOVERY') { location.hash = 'account=reset'; }
    if (A.user && A.user.id !== before) setTimeout(async () => { await pull(); setBtn(); if (location.hash.startsWith('#account')) ROUTES.account(); }, 0);
    if (!A.user) { A.username = null; }
    setBtn();
  });
  setBtn();

  const val = id => (document.getElementById(id)?.value || '').trim();
  const msg = (t, bad) => { const m = document.getElementById('amsg'); if (m) { m.textContent = t; m.className = 'sm ' + (bad ? 'dn' : 'up'); } };
  const busy = (f, on) => f.querySelectorAll('button,input').forEach(x => x.disabled = on);

  ROUTES.account = arg => {
    const main = document.getElementById('main');
    if (!ON) { main.innerHTML = `<h1>Account</h1><section class="card"><p>Logins aren't switched on for this site yet. Your favourites, simulator and profile are saved on this device for now.</p></section>`; return; }
    if (arg === 'reset' && A.user) {
      main.innerHTML = `<h1>Set a new password</h1><section class="card" style="max-width:440px"><form id="fr" class="aform">
        <label>New password<input id="p1" type="password" autocomplete="new-password" required></label>
        <label>Confirm<input id="p2" type="password" autocomplete="new-password" required></label>
        <p class="xs mut">At least 10 characters with a letter and a number.</p><button class="buy">Save password</button><p id="amsg"></p></form></section>`;
      document.getElementById('fr').onsubmit = async e => { e.preventDefault(); const p = val('p1');
        if (!pwOk(p)) return msg('Use at least 10 characters with a letter and a number.', 1); if (p !== val('p2')) return msg("Passwords don't match.", 1);
        busy(e.target, 1); const {error} = await sb.auth.updateUser({password: p}); busy(e.target, 0);
        if (error) return msg(error.message, 1); msg('Password updated.'); setTimeout(() => location.hash = 'account', 900); };
      return;
    }
    if (A.user && A.needName) {
      main.innerHTML = `<h1>Pick a username</h1><section class="card" style="max-width:440px"><form id="fn" class="aform"><label>Username<input id="un" autocomplete="username" maxlength="20" required></label><p class="xs mut">3-20 letters, numbers or _.</p><button class="buy">Continue</button><p id="amsg"></p></form></section>`;
      document.getElementById('fn').onsubmit = async e => { e.preventDefault(); const u = val('un'); if (!USER_RE.test(u)) return msg('3-20 letters, numbers or _ only.', 1);
        busy(e.target, 1); const {error} = await sb.from('portfolios').insert({user_id: A.user.id, username: u, ...localRow()}); busy(e.target, 0);
        if (error) return msg(error.code === '23505' ? 'That username is taken.' : error.message, 1); A.username = u; A.needName = false; setBtn(); ROUTES.account(); };
      return;
    }
    if (A.user) {
      const W = store.get('id_watch', []), S = store.get('id_sim_me', null);
      const pos = S && S.pos ? Object.keys(S.pos).length : 0;
      main.innerHTML = `<h1>Hi ${esc(A.username || '')}</h1><p class="mut" style="margin-top:-4px">${esc(A.user.email)} · your favourites, portfolio and profile sync to any device you sign in on.</p>
       <p class="sm" style="margin:-4px 0 10px">${A.sync ? (A.sync.ok ? `<span class="up">✓ Saved to your account</span> <span class="xs mut">${esc(A.sync.at.toLocaleTimeString())}</span>` : `<span class="dn">! Not saved: ${esc(A.sync.msg)}</span>`) : '<span class="mut">Connecting…</span>'} <button class="ghost" id="syncnow" style="min-height:30px;margin-left:6px">Save now</button></p>
       <section class="card"><h2>My favourites (${W.length})</h2>${W.length ? W.map(t => { const r = window.IDK.BY[t]; return `<div class="li"><a href="#s-${esc(t)}" style="flex:1"><div class="nm">${esc(r ? r.n : t)}</div><div class="sub">${esc(t)}${r ? ` · score ${r.sc}` : ''}</div></a>${r ? pill(r.rt) : ''}<button class="ghost" data-unwatch="${esc(t)}" aria-label="Remove ${esc(t)}">✕</button></div>`; }).join('') : '<p class="mut sm">No favourites yet. Open any stock and tap ☆ Watch to add it.</p>'}</section>
       <section class="card" style="margin-top:12px"><h2>My portfolio</h2><p class="sm">${pos} holding${pos === 1 ? '' : 's'} in My portfolio (US$1M practice account). The engine's autopilot account is separate.</p><a href="#sim"><button class="buy">Open my portfolio</button></a> <a href="#me"><button class="ghost">My investor profile</button></a></section>
       <section class="card" style="margin-top:12px"><h2>Security</h2>
        <form id="fc" class="aform" style="max-width:440px"><label>New password<input id="p1" type="password" autocomplete="new-password"></label><label>Confirm<input id="p2" type="password" autocomplete="new-password"></label><button class="ghost">Change password</button><p id="amsg"></p></form>
        <div class="row" style="margin-top:10px"><button class="sell" id="so">Sign out</button><button class="ghost" id="del">Delete my saved data</button></div></section>`;
      main.querySelectorAll('[data-unwatch]').forEach(b => b.onclick = () => { store.set('id_watch', store.get('id_watch', []).filter(x => x !== b.dataset.unwatch)); ROUTES.account(); });
      document.getElementById('fc').onsubmit = async e => { e.preventDefault(); const p = val('p1');
        if (!pwOk(p)) return msg('Use at least 10 characters with a letter and a number.', 1); if (p !== val('p2')) return msg("Passwords don't match.", 1);
        busy(e.target, 1); const {error} = await sb.auth.updateUser({password: p}); busy(e.target, 0); error ? msg(error.message, 1) : (msg('Password changed.'), e.target.reset()); };
      document.getElementById('so').onclick = signOut;
      document.getElementById('syncnow').onclick = async () => { await push(); ROUTES.account(); };
      document.getElementById('del').onclick = async () => { if (!confirm('Delete your saved favourites, portfolio and profile from the server? This cannot be undone.')) return;
        await sb.from('portfolios').delete().eq('user_id', A.user.id); await signOut(); };
      return;
    }
    const tab = ['signin', 'signup', 'forgot'].includes(arg) ? arg : 'signin';
    main.innerHTML = `<h1>${tab === 'signup' ? 'Create your account' : tab === 'forgot' ? 'Reset your password' : 'Sign in'}</h1>
     <p class="mut" style="margin-top:-4px">Keep your own favourites and portfolio, synced across your devices.</p>
     <section class="card" style="max-width:440px">
      <div class="seg" style="margin-bottom:12px"><a href="#account=signin"><button aria-pressed="${tab === 'signin'}">Sign in</button></a><a href="#account=signup"><button aria-pressed="${tab === 'signup'}">Create account</button></a></div>
      <form id="fa" class="aform" novalidate>
       ${tab === 'signup' ? '<label>Username<input id="un" autocomplete="username" maxlength="20" required><span class="xs mut">3-20 letters, numbers or _</span></label>' : ''}
       <label>Email<input id="em" type="email" autocomplete="email" required></label>
       ${tab !== 'forgot' ? `<label>Password<input id="pw" type="password" autocomplete="${tab === 'signup' ? 'new-password' : 'current-password'}" required></label>` : ''}
       ${tab === 'signup' ? '<label>Confirm password<input id="pw2" type="password" autocomplete="new-password" required><span class="xs mut">At least 10 characters with a letter and a number.</span></label>' : ''}
       <button class="buy">${tab === 'signup' ? 'Create account' : tab === 'forgot' ? 'Send reset link' : 'Sign in'}</button>
       <p id="amsg"></p>
      </form>
      ${tab === 'signin' ? '<p class="sm"><a href="#account=forgot">Forgot password?</a></p>' : ''}
      <p class="xs mut">Passwords are encrypted and handled by Supabase Auth. Invest Desk never sees or stores them, and no one else can read your portfolio.</p>
     </section>`;
    document.getElementById('fa').onsubmit = async e => {
      e.preventDefault(); const em = val('em');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg('Enter a valid email.', 1);
      if (tab === 'forgot') { busy(e.target, 1); await sb.auth.resetPasswordForEmail(em, {redirectTo: site}); busy(e.target, 0); return msg('If that email has an account, a reset link is on its way.'); }
      const pw = document.getElementById('pw').value;
      if (tab === 'signin') {
        busy(e.target, 1); const {error} = await sb.auth.signInWithPassword({email: em, password: pw}); busy(e.target, 0);
        if (error) return msg(/confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox.' : /rate|many/i.test(error.message) ? 'Too many attempts. Wait a few minutes.' : 'Email or password is wrong.', 1);
        toast('Signed in'); location.hash = 'account'; return;
      }
      const u = val('un');
      if (!USER_RE.test(u)) return msg('Username: 3-20 letters, numbers or _ only.', 1);
      if (!pwOk(pw)) return msg('Password: at least 10 characters with a letter and a number.', 1);
      if (pw !== document.getElementById('pw2').value) return msg("Passwords don't match.", 1);
      busy(e.target, 1);
      const {data: free} = await sb.rpc('username_available', {name: u});
      if (free === false) { busy(e.target, 0); return msg('That username is taken.', 1); }
      const {error} = await sb.auth.signUp({email: em, password: pw, options: {data: {username: u}, emailRedirectTo: site}});
      busy(e.target, 0);
      if (error) return msg(/rate|many/i.test(error.message) ? 'Too many attempts. Wait a few minutes.' : error.message, 1);
      msg('Almost done: check your email and tap the link to confirm, then sign in.');
    };
  };
  async function signOut() {
    clearTimeout(timer); await push().catch(() => {});
    await sb.auth.signOut();
    [...Object.keys(KEYS), ...SIMK].forEach(k => localStorage.removeItem(k));
    Object.keys(sessionStorage).filter(k => k.startsWith('id_pulled_')).forEach(k => sessionStorage.removeItem(k));
    location.hash = 'home'; location.reload();
  }
  if (location.hash.startsWith('#account') && window.IDK.D?.meta) route();
})();
