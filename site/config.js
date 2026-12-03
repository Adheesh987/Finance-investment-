/* Account and live-price settings are NOT stored in this repository.
   Each private share link carries them (?c=...); the first visit through a link saves them on that device.
   Without a link, the site stays locked. What anyone can read or write is still enforced by the database's own rules. */
(() => {
  const qs = new URLSearchParams(location.search);
  let c = null, code = null;
  const dec = s => { try { const [u, a] = atob(s.replace(/-/g, '+').replace(/_/g, '/')).split('|');
    return /^[a-z0-9]{20}$/.test(u) && /^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(a) ? {u, a} : null; } catch { return null; } };
  if (qs.get('c')) { c = dec(qs.get('c')); if (c) { code = qs.get('c'); try { localStorage.setItem('id_cfg', code); } catch {} } }
  if (!c) { try { code = localStorage.getItem('id_cfg'); c = code ? dec(code) : null; } catch {} }
  window.ID_CONFIG = c ? {supabaseUrl: `https://${c.u}.supabase.co`, supabaseAnonKey: c.a, code} : {};
})();
