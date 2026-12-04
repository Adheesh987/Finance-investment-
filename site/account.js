/* Invest Desk accounts: private, invite-only access with two-step sign-in.
   - The site stays locked until someone signs in with an account created from a personal invite link.
   - Every account must use an authenticator app (TOTP) code at sign-in; the database refuses data without it.
   - Each person's favourites, simulator portfolios and profile sync to their own private row. */
(() => {
  const {store, ROUTES, esc, pill, toast} = window.IDK, route = window.IDK.route;
  const CFG = window.ID_CONFIG || {}, ON = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
  const KEYS = {id_watch: 'watch', id_profile: 'profile', id_cmp: 'compare'};
  const SIMK = ['id_sim', 'id_sim_me'];   // both simulator accounts travel together in the 'sim' column
  const btn = document.getElementById('acct'), gateEl = document.getElementById('gate');
  const sb = ON ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce'}}) : null;
  const A = window.ACCT = {on: ON, user: null, username: null, owner: false, stage: 'loading'};
  A.token = async () => { if (!sb) return null; try { const {data} = await sb.auth.getSession(); return data.session?.access_token || null; } catch { return null; } };
  const site = location.origin + location.pathname;
  const USER_RE = /^[A-Za-z0-9_]{3,20}$/;
  const pwOk = p => p.length >= 10 && /[A-Za-z]/.test(p) && /\d/.test(p);
  const val = id => (document.getElementById(id)?.value || '').trim();
  const msg = (t, bad) => { const m = document.getElementById('amsg'); if (m) { m.textContent = t; m.className = 'sm ' + (bad ? 'dn' : 'up'); } };
  const busy = (f, on) => f.querySelectorAll('button,input').forEach(x => x.disabled = on);

  // a share link arrives as ?k=KEY (remembered on this device); a personal account invite as ?invite=CODE
  const qs = new URLSearchParams(location.search);
  if (qs.get('k')) { try { localStorage.setItem('id_key', qs.get('k')); } catch {} }
  if (qs.get('invite')) sessionStorage.setItem('id_invite', qs.get('invite'));
  if (qs.get('k') || qs.get('invite') || qs.get('c')) history.replaceState(null, '', site + location.hash);
  let keyState = null;
  async function keyOk() { if (keyState !== null) return keyState; const k = localStorage.getItem('id_key'); if (!k) return keyState = false;
    const {data} = await sb.rpc('check_share', {k}); keyState = !!data; if (!keyState) localStorage.removeItem('id_key'); return keyState; }
  let wantAuth = false;   // set when a guest chooses to sign in

  function lock(on) { document.body.classList.toggle('locked', on); if (gateEl) gateEl.hidden = !on; }
  function setBtn() { if (!btn) return; btn.hidden = !ON || !['in', 'guest', 'pending', 'rejected'].includes(A.stage); btn.textContent = A.stage === 'in' ? (A.username || 'Account') : A.stage === 'pending' ? 'Awaiting approval' : A.stage === 'rejected' ? 'Account' : 'Sign in'; btn.classList.toggle('in', A.stage === 'in'); const so = document.getElementById('hso'); if (so) { so.hidden = !['in', 'pending', 'rejected'].includes(A.stage); so.onclick = () => { if (confirm('Sign out of Invest Desk on this device?')) signOut(); }; } }
  if (!ON) setTimeout(() => gate('nolink'), 0);   // no link on this device: stay locked

  // ---- sync: every change to a synced key is pushed (debounced) to the person's own row
  const _set = store.set.bind(store); let timer = null;
  store.set = (k, v) => { _set(k, v); if (A.stage === 'in' && (KEYS[k] || SIMK.includes(k)) && A.username) { clearTimeout(timer); timer = setTimeout(push, 1500); } };
  function localRow() { const o = {}; for (const [k, c] of Object.entries(KEYS)) o[c] = store.get(k, c === 'watch' ? [] : null); o.sim = {v: 2, auto: store.get('id_sim', null), me: store.get('id_sim_me', null)}; return o; }
  async function push() {
    if (A.stage !== 'in' || !A.username) return;
    const {error} = await sb.from('portfolios').upsert({user_id: A.user.id, username: A.username, ...localRow(), updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    A.sync = error ? {ok: false, msg: error.message, at: new Date()} : {ok: true, at: new Date()};
    if (error) toast('Couldn’t save to your account: ' + error.message);
  }
  async function pull() {
    const {data, error} = await sb.from('portfolios').select('*').eq('user_id', A.user.id).maybeSingle();
    if (error) { A.sync = {ok: false, msg: error.message, at: new Date()}; toast('Couldn’t load your saved data: ' + error.message); return; }
    A.sync = {ok: true, at: new Date()};
    if (!data) {                                  // first sign-in: create the row from what's on this device
      let name = A.user.user_metadata?.username;
      if (!name || !USER_RE.test(name)) name = 'user_' + A.user.id.slice(0, 8);
      const {error: e2} = await sb.from('portfolios').insert({user_id: A.user.id, username: name, ...localRow()});
      if (e2 && e2.code === '23505') { name = name.slice(0, 12) + '_' + A.user.id.slice(0, 6); await sb.from('portfolios').insert({user_id: A.user.id, username: name, ...localRow()}); }
      else if (e2) { A.sync = {ok: false, msg: e2.message, at: new Date()}; toast('Couldn’t create your saved space: ' + e2.message); return; }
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

  // ---- new accounts: once two-step sign-in is on, email the owner a review link (the server sends at most one a day)
  async function notifyOwner() {
    try { const tok = await A.token(); if (!tok) return;
      const r = await fetch(CFG.supabaseUrl + '/functions/v1/signup-review', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + tok}, body: JSON.stringify({action: 'notify'})});
      A.notified = r.ok ? await r.json() : null; } catch { /* the owner can still approve from the admin page */ }
  }

  // ---- who is this and what do they need to do next
  let evalBusy = null;
  function evaluate() { evalBusy = evalBusy || evaluate1().finally(() => { evalBusy = null; }); return evalBusy; }
  async function evaluate1() {
    const {data: {session}} = await sb.auth.getSession();
    A.user = session?.user || null;
    if (!A.user) {
      const code = sessionStorage.getItem('id_invite');
      if (code) { const {data: label} = await sb.rpc('check_invite', {c: code}); if (label) return gate('invite', {label, code}); sessionStorage.removeItem('id_invite'); A.badInvite = true; }
      if (wantAuth) return gate('signin', {bad: A.badInvite});
      if (location.hash.startsWith('#account')) { wantAuth = true; return gate('signin'); }   // opened the account page directly
      A.stage = 'guest'; lock(false); setBtn(); return;      // the site is public; an account only adds saving across devices
    }
    const {data: aal} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel !== 'aal2') return gate('mfa_setup');          // no authenticator app yet
    if (aal.currentLevel !== 'aal2') return gate('mfa_code');         // has one, needs today's code
    const {data: member} = await sb.rpc('is_member');
    if (!member) {
      const {data: st} = await sb.rpc('my_status');
      if (st === 'pending' || st === 'rejected') {
        A.stage = st; lock(false); setBtn();
        if (st === 'pending') notifyOwner();
        if (location.hash.startsWith('#account')) route();
        else if (!sessionStorage.getItem('id_pend_seen')) { sessionStorage.setItem('id_pend_seen', '1'); location.hash = 'account'; }   // show the status once, then let them browse
        return;
      }
      return gate('revoked');
    }
    A.owner = !!(await sb.rpc('is_owner')).data;
    A.stage = 'in'; lock(false);
    await pull(); setBtn();
    if (!localStorage.getItem('id_profile')) { location.hash = 'me=new'; return; }   // new account: ask the investing questions once
    if (sessionStorage.getItem('id_recovery')) { sessionStorage.removeItem('id_recovery'); location.hash = 'account=reset'; }
    else if (location.hash.startsWith('#account') || location.hash.startsWith('#admin')) route();
  }
  if (ON) {
    lock(true); gate('loading');
    sb.auth.onAuthStateChange(ev => {
      if (ev === 'PASSWORD_RECOVERY') sessionStorage.setItem('id_recovery', '1');
      if (['SIGNED_IN', 'SIGNED_OUT', 'MFA_CHALLENGE_VERIFIED', 'PASSWORD_RECOVERY', 'INITIAL_SESSION'].includes(ev)) setTimeout(evaluate, 0);
    });
  }

  // ---- the lock screen
  function gate(stage, o = {}) {
    A.stage = stage; lock(true); setBtn();
    const shell = (title, body) => { gateEl.innerHTML = `<div class="gatebox"><div class="logo" style="margin-bottom:14px">Invest Desk</div><h1>${title}</h1>${body}</div>`; };
    if (stage === 'loading') return shell('Loading…', '<p class="mut">Checking your access.</p>');
    if (stage === 'nolink') return shell('Private site', '<p>This site only opens through the private link you were sent. Please open that link on this device.</p>');
    if (stage === 'nokey') { shell('Private site', '<p>This site only opens through the private link you were sent. Please use that link.</p><p class="sm" style="margin-top:18px"><a href="#" id="gown">Owner sign in</a></p>');
      gateEl.querySelector('#gown').onclick = e => { e.preventDefault(); wantAuth = true; gate('signin'); }; return; }
    if (stage === 'revoked') { shell('Access removed', '<p>Your access to this private site has been turned off by the owner.</p><button class="ghost" id="gso">Sign out</button>'); gateEl.querySelector('#gso').onclick = signOut; return; }
    if (stage === 'signin' || stage === 'forgot') {
      const f = stage === 'forgot';
      shell(f ? 'Reset your password' : 'Sign in', `<p class="mut">${o.bad ? '<span class="dn">That invite link is used, expired or revoked.</span> ' : ''}Signing in is optional: it saves your favourites and portfolios to your account.</p>
        <form id="gf" class="aform" novalidate><label>Email<input id="em" type="email" autocomplete="email" required></label>
        ${f ? '' : '<label>Password<input id="pw" type="password" autocomplete="current-password" required></label>'}
        <button class="pri">${f ? 'Send reset link' : 'Sign in'}</button><p id="amsg"></p></form>
        <p class="sm"><a href="#" id="gsw">${f ? 'Back to sign in' : 'Forgot password?'}</a>${f ? '' : ' · <a href="#" id="gnew">Create an account</a>'} · <a href="#" id="gback">Back</a></p>`);
      gateEl.querySelector('#gnew')?.addEventListener('click', e => { e.preventDefault(); gate('signup'); });
      gateEl.querySelector('#gback').onclick = e => { e.preventDefault(); wantAuth = false; if (location.hash.startsWith('#account')) location.hash = 'home'; evaluate(); };
      gateEl.querySelector('#gsw').onclick = e => { e.preventDefault(); gate(f ? 'signin' : 'forgot'); };
      gateEl.querySelector('#gf').onsubmit = async e => {
        e.preventDefault(); const em = val('em'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg('Enter a valid email.', 1);
        busy(e.target, 1);
        if (f) { await sb.auth.resetPasswordForEmail(em.toLowerCase(), {redirectTo: site}); busy(e.target, 0); return msg('If that email has an account, a reset link is on its way. Open it on this same device and browser.'); }
        const {error} = await sb.auth.signInWithPassword({email: em.toLowerCase(), password: document.getElementById('pw').value}); busy(e.target, 0);
        if (error) return msg(/confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox.' : /rate|many/i.test(error.message) ? 'Too many attempts. Wait a few minutes.' : 'Email or password is wrong.', 1);
        evaluate();
      };
      return;
    }
    if (stage === 'signup') {
      shell('Create an account', `<p class="mut">Free. Saves your favourites, preferences and portfolios across devices. New accounts are checked by the site owner before they can save.</p>
        <form id="gf" class="aform" novalidate>
         <label>Username<input id="un" autocomplete="username" maxlength="20" required><span class="xs mut">3-20 letters, numbers or _</span></label>
         <label>Email<input id="em" type="email" autocomplete="email" required></label>
         <label>Password<input id="pw" type="password" autocomplete="new-password" required></label>
         <label>Confirm password<input id="pw2" type="password" autocomplete="new-password" required><span class="xs mut">At least 10 characters with a letter and a number.</span></label>
         <label class="row" style="gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" id="agree" style="width:auto;margin-top:3px"><span class="sm">I agree to the <a href="#terms" target="_blank">Terms</a> and <a href="#privacy" target="_blank">Privacy</a> notes. This is a study tool, not financial advice.</span></label>
         <button class="pri">Create my account</button><p id="amsg"></p></form>
        <p class="xs mut">Next you'll link an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password...) for two-step sign-in.</p>
        <p class="sm"><a href="#" id="gsw">I already have an account</a> · <a href="#" id="gback">Back</a></p>`);
      gateEl.querySelector('#gsw').onclick = e => { e.preventDefault(); gate('signin'); };
      gateEl.querySelector('#gback').onclick = e => { e.preventDefault(); wantAuth = false; if (location.hash.startsWith('#account')) location.hash = 'home'; evaluate(); };
      gateEl.querySelector('#gf').onsubmit = async e => {
        e.preventDefault(); const u = val('un'), em = val('em').toLowerCase(), pw = document.getElementById('pw').value;
        if (!USER_RE.test(u)) return msg('Username: 3-20 letters, numbers or _ only.', 1);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg('Enter a valid email.', 1);
        if (!pwOk(pw)) return msg('Password: at least 10 characters with a letter and a number.', 1);
        if (pw !== document.getElementById('pw2').value) return msg("Passwords don't match.", 1);
        if (!document.getElementById('agree').checked) return msg('Please tick the box to agree to the terms.', 1);
        busy(e.target, 1);
        const {data: free} = await sb.rpc('username_available', {name: u});
        if (free === false) { busy(e.target, 0); return msg('That username is taken.', 1); }
        const {data, error} = await sb.auth.signUp({email: em, password: pw, options: {data: {username: u}, emailRedirectTo: site}});
        busy(e.target, 0);
        if (error) return msg(/rate|many/i.test(error.message) ? 'Too many attempts. Wait a few minutes.' : /registered|exists/i.test(error.message) ? 'That email already has an account. Sign in instead.' : 'Could not create the account. Try again in a moment.', 1);
        if (data.session) evaluate(); else msg('Account created. Check your email and tap the link to confirm, then sign in.');
      };
      return;
    }
    if (stage === 'invite') {
      shell(`Welcome, ${esc(o.label)}`, `<p class="mut">You've been given a personal invite to Invest Desk. It works once, for one account.</p>
        <form id="gf" class="aform" novalidate>
         <label>Username<input id="un" autocomplete="username" maxlength="20" required><span class="xs mut">3-20 letters, numbers or _</span></label>
         <label>Email<input id="em" type="email" autocomplete="email" required></label>
         <label>Password<input id="pw" type="password" autocomplete="new-password" required></label>
         <label>Confirm password<input id="pw2" type="password" autocomplete="new-password" required><span class="xs mut">At least 10 characters with a letter and a number.</span></label>
         <button class="pri">Create my account</button><p id="amsg"></p></form>
        <p class="xs mut">Next you'll link an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password...) for two-step sign-in.</p>`);
      gateEl.querySelector('#gf').onsubmit = async e => {
        e.preventDefault(); const u = val('un'), em = val('em'), pw = document.getElementById('pw').value;
        if (!USER_RE.test(u)) return msg('Username: 3-20 letters, numbers or _ only.', 1);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg('Enter a valid email.', 1);
        if (!pwOk(pw)) return msg('Password: at least 10 characters with a letter and a number.', 1);
        if (pw !== document.getElementById('pw2').value) return msg("Passwords don't match.", 1);
        busy(e.target, 1);
        const {data: free} = await sb.rpc('username_available', {name: u});
        if (free === false) { busy(e.target, 0); return msg('That username is taken.', 1); }
        const {data, error} = await sb.auth.signUp({email: em, password: pw, options: {data: {username: u, invite: o.code}, emailRedirectTo: site}});
        busy(e.target, 0);
        if (error) return msg(/invite/i.test(error.message) || /database error/i.test(error.message) ? 'This invite link is no longer valid. Ask for a new one.' : /rate|many/i.test(error.message) ? 'Too many attempts. Wait a few minutes.' : error.message, 1);
        sessionStorage.removeItem('id_invite');
        if (data.session) evaluate(); else msg('Account created. Check your email and tap the link to confirm, then sign in.');
      };
      return;
    }
    if (stage === 'mfa_setup') {
      shell('Turn on two-step sign-in', `<p class="mut">Every account needs it. Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy), then type the 6-digit code it shows.</p>
        <div id="qr" style="background:#fff;border-radius:6px;padding:10px;width:200px;height:200px;margin:8px 0"></div><p class="xs mut">Can't scan? Enter this key by hand: <code id="sec" style="user-select:all;word-break:break-all"></code></p>
        <form id="gf" class="aform"><label>6-digit code<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label><button class="pri">Turn on and continue</button><p id="amsg"></p></form>
        <p class="sm"><a href="#" id="gso">Sign out</a></p>`);
      gateEl.querySelector('#gso').onclick = e => { e.preventDefault(); signOut(); };
      (async () => {
        const {data: L} = await sb.auth.mfa.listFactors();
        for (const f of (L?.all || []).filter(f => f.status !== 'verified')) await sb.auth.mfa.unenroll({factorId: f.id});   // clear half-finished set-ups
        const {data, error} = await sb.auth.mfa.enroll({factorType: 'totp', friendlyName: 'Invest Desk ' + new Date().toISOString().slice(0, 10)});
        if (error) return msg(error.message, 1);
        const img = new Image(); img.src = data.totp.qr_code; img.alt = 'QR code for your authenticator app'; img.style.width = '100%';
        gateEl.querySelector('#qr').appendChild(img); gateEl.querySelector('#sec').textContent = data.totp.secret;
        gateEl.querySelector('#gf').onsubmit = async e => { e.preventDefault(); busy(e.target, 1);
          const {error: e2} = await sb.auth.mfa.challengeAndVerify({factorId: data.id, code: val('code')}); busy(e.target, 0);
          if (e2) return msg('That code didn’t match. Codes change every 30 seconds; try the current one.', 1);
          toast('Two-step sign-in is on'); evaluate(); };
      })();
      return;
    }
    if (stage === 'mfa_code') {
      shell('Enter your code', `<p class="mut">Open your authenticator app and type the 6-digit code for Invest Desk.</p>
        <form id="gf" class="aform"><label>6-digit code<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required autofocus></label><button class="pri">Verify</button><p id="amsg"></p></form>
        <details class="sm" style="margin-top:10px"><summary style="cursor:pointer;color:var(--br)">Lost your phone or authenticator?</summary><p class="mut">Use a backup authenticator if you added one. Otherwise the site owner can reset your two-step sign-in (owner: Supabase dashboard → Authentication → Users → your account → remove the MFA factor), and you'll set it up again on your next sign-in.</p></details>
        <p class="sm"><a href="#" id="gso">Sign out</a></p>`);
      gateEl.querySelector('#gso').onclick = e => { e.preventDefault(); signOut(); };
      gateEl.querySelector('#gf').onsubmit = async e => { e.preventDefault(); busy(e.target, 1);
        const {data: L} = await sb.auth.mfa.listFactors(); const code = val('code');
        let error = {message: 'no factor'};
        for (const f of (L?.totp || []).filter(f => f.status === 'verified')) { ({error} = await sb.auth.mfa.challengeAndVerify({factorId: f.id, code})); if (!error) break; }   // any of your authenticators works
        busy(e.target, 0);
        if (error) return msg(/rate|many/i.test(error.message) ? 'Too many attempts. Wait a minute.' : 'That code didn\u2019t match. Try the current one.', 1);
        evaluate(); };
    }
  }

  ROUTES.signout = () => { signOut(); };

  // ---- my account
  ROUTES.account = arg => {
    const main = document.getElementById('main');
    if (!ON) { main.innerHTML = `<h1>Account</h1><section class="card"><p>Logins aren't switched on for this site yet.</p></section>`; return; }
    if (A.stage === 'guest') { wantAuth = true; gate('signin'); return; }
    if (A.stage === 'pending' || A.stage === 'rejected') {
      const pend = A.stage === 'pending';
      main.innerHTML = `<h1>My account</h1><section class="card" style="max-width:560px">
        <h2>${pend ? 'Waiting for approval' : 'Account not approved'}</h2>
        <p>${pend ? 'Thanks for registering. Your account and two-step sign-in are set up. The site owner has been asked to approve it, which usually happens within a day.' : 'The site owner did not approve this account.'}</p>
        <p class="sm mut">${pend ? 'Meanwhile you can use the whole site as a guest. Favourites and practice trades save on this device and move to your account once approved.' : 'You can still use the site as a guest. Anything you save stays on this device.'}</p>
        <div class="row" style="gap:6px;margin-top:10px">${pend ? '<button class="pri" id="chk">Check again</button>' : ''}<button class="ghost" id="so">Sign out</button><a href="#home"><button class="ghost">Go to Today</button></a></div></section>`;
      document.getElementById('so').onclick = signOut;
      document.getElementById('chk')?.addEventListener('click', () => { toast('Checking…'); evaluate(); });
      return;
    }
    if (A.stage !== 'in') return;
    if (arg === 'reset') {
      main.innerHTML = `<h1>Set a new password</h1><section class="card" style="max-width:440px"><form id="fr" class="aform">
        <label>New password<input id="p1" type="password" autocomplete="new-password" required></label>
        <label>Confirm<input id="p2" type="password" autocomplete="new-password" required></label>
        <p class="xs mut">At least 10 characters with a letter and a number.</p><button class="pri">Save password</button><p id="amsg"></p></form></section>`;
      document.getElementById('fr').onsubmit = async e => { e.preventDefault(); const p = val('p1');
        if (!pwOk(p)) return msg('Use at least 10 characters with a letter and a number.', 1); if (p !== val('p2')) return msg("Passwords don't match.", 1);
        busy(e.target, 1); const {error} = await sb.auth.updateUser({password: p}); busy(e.target, 0);
        if (error) return msg(error.message, 1); msg('Password updated.'); setTimeout(() => location.hash = 'account', 900); };
      return;
    }
    const W = store.get('id_watch', []), S = store.get('id_sim_me', null);
    const pos = S && S.pos ? Object.keys(S.pos).length : 0;
    main.innerHTML = `<h1>Hi ${esc(A.username || '')}</h1><p class="mut" style="margin-top:-4px">${esc(A.user.email)} · your favourites, portfolios and profile sync to any device you sign in on.</p>
     <p class="sm" style="margin:-4px 0 10px">${A.sync ? (A.sync.ok ? `<span class="up">✓ Saved to your account</span> <span class="xs mut">${esc(A.sync.at.toLocaleTimeString())}</span>` : `<span class="dn">! Not saved: ${esc(A.sync.msg)}</span>`) : '<span class="mut">Connecting…</span>'} <button class="ghost" id="syncnow" style="min-height:30px;margin-left:6px">Save now</button></p>
     ${A.owner ? '<section class="card" style="margin-bottom:12px"><h2>Owner</h2><p class="sm">Approve or reject new accounts, send instant-access invites and manage people.</p><a href="#admin"><button class="pri">People and approvals</button></a></section>' : ''}
     <section class="card"><h2>My favourites (${W.length})</h2>${W.length ? W.map(t => { const r = window.IDK.BY[t]; return `<div class="li"><a href="#s-${esc(t)}" style="flex:1"><div class="nm">${esc(r ? r.n : t)}</div><div class="sub">${esc(t)}${r ? ` · score ${r.sc}` : ''}</div></a>${r ? pill(r.rt) : ''}<button class="ghost" data-unwatch="${esc(t)}" aria-label="Remove ${esc(t)}">✕</button></div>`; }).join('') : '<p class="mut sm">No favourites yet. Open any stock and tap ☆ Watch to add it.</p>'}</section>
     <section class="card" style="margin-top:12px"><h2>My portfolio</h2><p class="sm">${pos} holding${pos === 1 ? '' : 's'} in My portfolio (US$1M practice account). The engine's autopilot account is separate.</p><a href="#sim"><button class="pri">Open my portfolio</button></a></section>
     <section class="card" style="margin-top:12px"><h2>Preferences</h2>${(() => { const P = JSON.parse(localStorage.getItem('id_profile') || 'null'); const T = window.IDK.ptype ? window.IDK.ptype() : null;
       return P && T ? `<p class="sm">${esc(T.n)} investor · max ${T.cap}% per stock · ${esc(T.markets.join(', '))}${T.monthly ? ` · S$${esc(T.monthly)} a month` : ''}</p>` : '<p class="sm mut">Not set yet.</p>'; })()}<a href="#me"><button class="ghost">Edit preferences</button></a></section>
     <section class="card" style="margin-top:12px"><h2>Security</h2>
      <p class="sm"><span class="up">✓</span> Two-step sign-in is on. Every sign-in needs your password and a 6-digit code.</p>
      <details style="margin:4px 0 12px"><summary class="sm" style="cursor:pointer;color:var(--br)">Optional: backup authenticator (in case you lose your phone)</summary>
        <div id="factors" class="sm mut" style="margin-top:8px">Loading your authenticators…</div>
        <div class="row" style="gap:6px;margin:8px 0 0"><button class="ghost" id="addf">Add a backup authenticator</button></div></details>
      <form id="fc" class="aform" style="max-width:440px"><label>New password<input id="p1" type="password" autocomplete="new-password"></label><label>Confirm<input id="p2" type="password" autocomplete="new-password"></label><button class="ghost">Change password</button><p id="amsg"></p></form>
      <div class="row" style="margin-top:10px;gap:6px"><button class="ghost" id="so">Sign out</button><button class="ghost" id="soall">Sign out on all devices</button><button class="ghost" id="del">Delete my saved data</button></div></section>`;
    main.querySelectorAll('[data-unwatch]').forEach(b => b.onclick = () => { store.set('id_watch', store.get('id_watch', []).filter(x => x !== b.dataset.unwatch)); ROUTES.account(); });
    document.getElementById('fc').onsubmit = async e => { e.preventDefault(); const p = val('p1');
      if (!pwOk(p)) return msg('Use at least 10 characters with a letter and a number.', 1); if (p !== val('p2')) return msg("Passwords don't match.", 1);
      busy(e.target, 1); const {error} = await sb.auth.updateUser({password: p}); busy(e.target, 0); error ? msg(error.message, 1) : (msg('Password changed.'), e.target.reset()); };
    document.getElementById('so').onclick = signOut;
    document.getElementById('soall').onclick = async () => { if (!confirm('Sign out on every phone and computer, including this one?')) return; await sb.auth.signOut({scope: 'global'}); signOut(); };
    (async () => { const {data} = await sb.auth.mfa.listFactors(); const F = (data?.totp || []).filter(f => f.status === 'verified'), el = document.getElementById('factors'); if (!el) return;
      el.innerHTML = F.map(f => `<div class="li"><span><div class="nm">${esc(f.friendly_name || 'Authenticator')}</div><div class="sub">added ${esc((f.created_at || '').slice(0, 10))}</div></span>${F.length > 1 ? `<button class="ghost" data-rmf="${esc(f.id)}" style="min-height:30px">Remove</button>` : '<span class="xs mut">your only one: add a backup before removing</span>'}</div>`).join('') + (F.length < 2 ? '<p class="xs dn" style="margin:6px 0 0">Tip: add a backup authenticator on a second phone or a password manager, so losing your phone doesn\u2019t lock you out.</p>' : '');
      el.querySelectorAll('[data-rmf]').forEach(b => b.onclick = async () => { if (!confirm('Remove this authenticator?')) return; const {error} = await sb.auth.mfa.unenroll({factorId: b.dataset.rmf}); error ? toast(error.message) : ROUTES.account(); }); })();
    document.getElementById('addf').onclick = async () => {
      const {data, error} = await sb.auth.mfa.enroll({factorType: 'totp', friendlyName: 'Backup ' + new Date().toISOString().slice(0, 16).replace('T', ' ')});
      if (error) return toast(error.message);
      const box = document.getElementById('factors'); const img = new Image(); img.src = data.totp.qr_code; img.alt = 'QR code'; img.style.cssText = 'width:180px;background:#fff;border-radius:6px;padding:8px';
      box.innerHTML = `<p class="sm">Scan with your backup device, then enter its code.</p>`; box.appendChild(img);
      box.insertAdjacentHTML('beforeend', `<p class="xs mut">Key: <code style="user-select:all;word-break:break-all">${esc(data.totp.secret)}</code></p><form id="bf" class="row" style="gap:6px"><input id="bcode" inputmode="numeric" maxlength="6" placeholder="6-digit code" style="width:9em"><button class="pri">Add</button></form>`);
      document.getElementById('bf').onsubmit = async e => { e.preventDefault(); const {error: e2} = await sb.auth.mfa.challengeAndVerify({factorId: data.id, code: (document.getElementById('bcode').value || '').trim()});
        if (e2) return toast('That code didn\u2019t match. Try the current one.'); toast('Backup authenticator added'); ROUTES.account(); }; };
    document.getElementById('syncnow').onclick = async () => { await push(); ROUTES.account(); };
    document.getElementById('del').onclick = async () => { if (!confirm('Delete your saved favourites, portfolios and profile from the server? This cannot be undone.')) return;
      await sb.from('portfolios').delete().eq('user_id', A.user.id); await signOut(); };
  };

  // ---- owner: personal invite links and who has access
  ROUTES.review = async token => {
    const main = document.getElementById('main');
    const call = async body => { const r = await fetch(CFG.supabaseUrl + '/functions/v1/signup-review', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); return [r.ok, await r.json().catch(() => ({}))]; };
    if (!ON) { main.innerHTML = '<h1>Not available</h1>'; return; }
    main.innerHTML = '<h1>Review new account</h1><p class="mut">Loading…</p>';
    const [ok, d] = await call({action: 'get', token});
    if (!ok) { main.innerHTML = `<h1>Review new account</h1><section class="card" style="max-width:520px"><p>${esc(d.error || 'This link is not valid.')}</p><a href="#home"><button class="ghost">Go to Today</button></a></section>`; return; }
    main.innerHTML = `<h1>Review new account</h1><section class="card" style="max-width:520px">
      <div class="kv"><div><div class="k">Username</div><div class="val">${esc(d.label)}</div></div><div><div class="k">Email</div><div class="val" style="word-break:break-all">${esc(d.email || '')}</div></div><div><div class="k">Registered</div><div class="val">${esc(String(d.joined || '').slice(0, 16).replace('T', ' '))} UTC</div></div></div>
      <p class="sm mut">Approving lets them save favourites, preferences and portfolios to their account. Rejecting keeps them as a guest only. This link works once.</p>
      <div class="row" style="gap:8px;margin-top:10px"><button class="pri" id="ap">Approve</button><button class="ghost" id="rj">Reject</button></div><p id="rmsg" class="sm"></p></section>`;
    const decide = async approve => { if (!approve && !confirm(`Reject ${d.label}?`)) return;
      document.getElementById('ap').disabled = document.getElementById('rj').disabled = true;
      const [ok2, r] = await call({action: 'decide', token, approve});
      document.getElementById('rmsg').innerHTML = ok2 ? `<span class="${approve ? 'up' : 'dn'}">${esc(r.label)} was ${approve ? 'approved' : 'rejected'}.</span>` : `<span class="dn">${esc(r.error || 'Something went wrong.')}</span>`; };
    document.getElementById('ap').onclick = () => decide(true); document.getElementById('rj').onclick = () => decide(false);
  };

  ROUTES.admin = async () => {
    const main = document.getElementById('main');
    if (A.stage !== 'in' || !A.owner) { main.innerHTML = '<h1>Not available</h1>'; return; }
    main.innerHTML = '<h1>People and approvals</h1><p class="mut">Loading…</p>';
    const [{data: inv, error: e1}, {data: mem}, {data: shares}] = await Promise.all([
      sb.from('invites').select('*').order('created_at', {ascending: false}), sb.from('members').select('*').order('joined_at', {ascending: false}),
      sb.from('share_links').select('*').order('created_at', {ascending: false})]);
    if (e1) { main.innerHTML = `<h1>Invites and people</h1><p class="dn">${esc(e1.message)}</p>`; return; }
    const who = id => (mem || []).find(m => m.user_id === id)?.label || 'someone';
    const status = i => i.revoked ? ['Revoked', 'dn'] : i.used_by ? [`Used by ${who(i.used_by)}`, 'up'] : new Date(i.expires_at) < new Date() ? ['Expired', 'mut'] : ['Waiting to be used', 'am'];
    const link = c => `${site}?invite=${c}&c=${encodeURIComponent(CFG.code || '')}`;
    const slink = k => `${site}?k=${k}&c=${encodeURIComponent(CFG.code || '')}`;
    main.innerHTML = `<h1>People and approvals</h1>
     ${(() => { const P = (mem || []).filter(m => m.status === 'pending'); return `<section class="card"><h2>Waiting for approval (${P.length})</h2>${P.map(m => `<div class="li"><span><div class="nm">${esc(m.label || 'Unnamed')}</div><div class="sub">${esc(m.email || '')} · registered ${esc(m.joined_at.slice(0, 10))}</div></span><span class="r row" style="gap:6px"><button class="pri" data-decide="${esc(m.user_id)}" data-ok="1" style="min-height:32px">Approve</button><button class="ghost" data-decide="${esc(m.user_id)}" data-ok="0" style="min-height:32px">Reject</button></span></div>`).join('') || '<p class="mut sm">Nobody waiting. New sign-ups appear here and in your email.</p>'}</section>`; })()}
     <h2 style="margin-top:18px">Instant-access invites</h2><p class="mut" style="margin-top:-4px">Anyone can register from the sign-in page and you approve them. An invite link skips the approval: it works once and creates one approved account.</p>
     <section class="card"><h2>New invite link</h2><form id="ni" class="aform" style="max-width:440px">
      <label>Who is it for?<input id="nl" maxlength="60" placeholder="e.g. Brother, Kanav, Prof Tan" required></label>
      <label>Link expires after<select id="nd"><option value="1">1 day</option><option value="7" selected>7 days</option><option value="30">30 days</option></select></label>
      <button class="pri">Create link</button><p id="amsg"></p></form><div id="newlink"></div></section>
     <section class="card" style="margin-top:12px"><h2>Invite links (${(inv || []).length})</h2>${(inv || []).map(i => { const [s, c] = status(i), open = !i.used_by && !i.revoked && new Date(i.expires_at) > new Date();
       return `<div class="li"><span><div class="nm">${esc(i.label)}</div><div class="sub"><span class="${c}">${esc(s)}</span> · made ${esc(i.created_at.slice(0, 10))}${open ? ` · expires ${esc(i.expires_at.slice(0, 10))}` : ''}</div></span><span class="r row" style="gap:6px">${open ? `<button class="ghost" data-copy="${esc(link(i.code))}" style="min-height:32px">Copy link</button>` : ''}${!i.revoked ? `<button class="ghost" data-revoke="${esc(i.code)}" data-user="${esc(i.used_by || '')}" style="min-height:32px">${i.used_by ? 'Remove access' : 'Revoke'}</button>` : ''}</span></div>`; }).join('') || '<p class="mut sm">No invites yet.</p>'}</section>
     <section class="card" style="margin-top:12px"><h2>People</h2>${(mem || []).filter(m => m.status !== 'pending').map(m => `<div class="li"><span><div class="nm">${esc(m.label || 'Unnamed')} ${m.role === 'owner' ? '<span class="tag">owner</span>' : ''}</div><div class="sub">joined ${esc(m.joined_at.slice(0, 10))} · <span class="${m.active ? 'up' : 'dn'}">${m.active ? 'approved' : m.status === 'rejected' ? 'rejected' : 'access removed'}</span></div></span>${m.role !== 'owner' ? `<button class="ghost" data-active="${esc(m.user_id)}" data-on="${m.active ? 0 : 1}" style="min-height:32px">${m.active ? 'Remove access' : 'Restore access'}</button>` : ''}</div>`).join('')}</section>`;
    document.getElementById('ni').onsubmit = async e => { e.preventDefault(); const label = val('nl'); if (!label) return;
      busy(e.target, 1); const days = +document.getElementById('nd').value;
      const {data, error} = await sb.from('invites').insert({label, expires_at: new Date(Date.now() + days * 864e5).toISOString()}).select().single(); busy(e.target, 0);
      if (error) return msg(error.message, 1);
      const L = link(data.code); document.getElementById('newlink').innerHTML = `<p class="sm" style="margin-top:8px">Send this to <b>${esc(label)}</b> privately. It works once.</p><div class="row" style="gap:6px"><input class="m" value="${esc(L)}" readonly style="flex:1;min-width:0" id="nlv"><button class="pri" data-copy="${esc(L)}">Copy</button></div>`;
      e.target.reset(); };
    main.onclick = async e => {
      const c = e.target.closest('[data-copy]'); if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('Link copied'); } catch { const i = document.getElementById('nlv'); if (i) { i.select(); } toast('Select the link and copy it'); } return; }
      const r = e.target.closest('[data-revoke]'); if (r) { if (!confirm(r.dataset.user ? 'Remove this person’s access?' : 'Revoke this invite link?')) return;
        await sb.from('invites').update({revoked: true}).eq('code', r.dataset.revoke); if (r.dataset.user) await sb.from('members').update({active: false}).eq('user_id', r.dataset.user); ROUTES.admin(); return; }
      const st = e.target.closest('[data-sharetoggle]'); if (st) { if (st.dataset.on === '0' && !confirm('Switch this link off? Anyone using it will lose access.')) return; await sb.from('share_links').update({revoked: st.dataset.on === '0'}).eq('key', st.dataset.sharetoggle); ROUTES.admin(); return; }
      const dc = e.target.closest('[data-decide]'); if (dc) { const ok = dc.dataset.ok === '1'; if (!ok && !confirm('Reject this account?')) return;
        const {error} = await sb.from('members').update({status: ok ? 'approved' : 'rejected', active: ok, decided_at: new Date().toISOString()}).eq('user_id', dc.dataset.decide);
        if (error) return toast(error.message); toast(ok ? 'Approved' : 'Rejected'); ROUTES.admin(); return; }
      const m = e.target.closest('[data-active]'); if (m) { await sb.from('members').update({active: m.dataset.on === '1', status: m.dataset.on === '1' ? 'approved' : 'rejected'}).eq('user_id', m.dataset.active); ROUTES.admin(); }

    };
  };

  async function signOut() {
    clearTimeout(timer); await push().catch(() => {});
    await sb.auth.signOut();
    [...Object.keys(KEYS), ...SIMK].forEach(k => localStorage.removeItem(k));
    Object.keys(sessionStorage).filter(k => k.startsWith('id_pulled_')).forEach(k => sessionStorage.removeItem(k));
    location.hash = 'home'; location.reload();
  }
  if (ON) evaluate();
  // if the page already rendered before these routes existed (fast cached load), show the right one now
  if (/^#(review|admin)/.test(location.hash) && window.IDK?.D?.meta) window.IDK.route();
})();
