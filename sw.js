/* Invest Desk app helper. Always tries the network first, so you see the newest prices and code;
   keeps a copy of the pages and the latest data so the app still opens when you're offline.
   It never stores anything from your account: sign-in, portfolios and live quotes (Supabase) are not touched. */
const CACHE = 'invest-desk-v2', MAX = 160;
const SHELL = ['./', './index.html', './app.css', './manifest.webmanifest', './icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim(c) { const k = await c.keys(); for (let i = 0; i < k.length - MAX; i++) await c.delete(k[i]); }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // other sites (Supabase, news, logos) go straight to the network
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res.ok && res.type === 'basic') { const c = await caches.open(CACHE); c.put(r, res.clone()).then(() => trim(c)).catch(() => {}); }
      return res;
    } catch {
      const hit = await caches.match(r, {ignoreSearch: true}) || (r.mode === 'navigate' ? await caches.match('./index.html') : null);
      return hit || new Response('Offline', {status: 503, headers: {'Content-Type': 'text/plain'}});
    }
  })());
});
// phone notifications sent by the server (big moves, verdict changes, news), shown even when the app is closed
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = {title: 'Invest Desk', body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'Invest Desk', {body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: {url: d.url || './#alerts'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './#alerts', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(L => { const w = L[0]; if (w) { w.navigate ? w.navigate(url).catch(() => {}) : 0; return w.focus(); } return self.clients.openWindow(url); }));
});
