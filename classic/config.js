/* Account and live-price settings are NOT stored in this repository.
   They are added when the site is published, from the ID_CFG repository secret (or carried by a ?c= link).
   What anyone can read or write is enforced by the database's own rules, not by hiding these. */
(() => {
  const BUILT = 'aXJvY2pkd2xmZG93cWFhZW14a3h8c2JfcHVibGlzaGFibGVfWEVXQnZacUpqa2VRNzAyeXUtaWJqQV9Qb3NQNVc2Tg';   // filled in at publish time from the ID_CFG repository secret
  const qs = new URLSearchParams(location.search);
  let c = null, code = null;
  const dec = s => { try { const [u, a] = atob(s.replace(/-/g, '+').replace(/_/g, '/')).split('|');
    return /^[a-z0-9]{20}$/.test(u) && /^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(a) ? {u, a} : null; } catch { return null; } };
  if (qs.get('c')) { c = dec(qs.get('c')); if (c) { code = qs.get('c'); try { localStorage.setItem('id_cfg', code); } catch {} } }
  if (!c && BUILT) { c = dec(BUILT); code = BUILT; }
  if (!c) { try { code = localStorage.getItem('id_cfg'); c = code ? dec(code) : null; } catch {} }
  window.ID_CONFIG = c ? {supabaseUrl: `https://${c.u}.supabase.co`, supabaseAnonKey: c.a, code} : {};
})();
