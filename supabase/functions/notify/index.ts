// Sends phone notifications for Invest Desk. Run every 10 minutes by a database schedule (pg_cron), protected by a secret key.
// For every device that turned notifications on: big price moves (against that stock's normal daily swing), verdict changes,
// and important company news on stocks it owns. Each alert is sent once; at most 4 per run and 15 a day per device.
import webpush from "npm:web-push@3.6.7";
const URL_ = Deno.env.get("SUPABASE_URL")!, SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FN = `${URL_}/functions/v1`, SITE = "https://adheesh987.github.io/Finance-investment-/", ORIGIN = {Origin: "https://adheesh987.github.io"};
const db = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, {...init, headers: {apikey: SK, Authorization: `Bearer ${SK}`, "Content-Type": "application/json", ...(init.headers || {})}});
async function secret(n: string) { const r = await db("rpc/push_secret", {method: "POST", body: JSON.stringify({n})}); return r.ok ? await r.json() : null; }
const IMPORTANT = /\b(bankrupt\w*|chapter 11|fraud|probe|investigat\w*|lawsuit|sued|recall\w*|halt\w*|suspend\w*|downgrad\w*|upgrad\w*|guidance|profit warning|warns?|resign\w*|steps down|ceo|default\w*|delist\w*|merger|acquir\w*|takeover|buyout|earnings|results|dividend (cut|hike|raise|suspend)|layoffs?|restat\w*|short seller|breach|sanction\w*|antitrust|plunge\w*|soar\w*|surge\w*|tumble\w*|delayed? filing|late filing)\b/i;
const pct = (x: number) => (x > 0 ? "+" : "") + x.toFixed(1) + "%";
const day = () => new Date().toISOString().slice(0, 10);

Deno.serve(async req => {
  if (req.headers.get("x-notify-key") !== await secret("notify_key")) return new Response("no", {status: 403});
  const sr = await db("push_subs?select=*&limit=5000"); const subs: any[] = sr.ok ? await sr.json() : [];
  if (!sr.ok) return new Response(JSON.stringify({error: "db", status: sr.status}), {status: 500});
  if (!subs.length) return new Response('{"subs":0}');
  const [pub, priv] = await Promise.all([secret("vapid_public"), secret("vapid_private")]);
  webpush.setVapidDetails("mailto:madugulaadheesh@gmail.com", pub, priv);
  const all = [...new Set(subs.flatMap(s => (s.tickers || []).map((x: any) => x.t)))];
  // live quotes, 40 symbols per request, through the site's own quotes service
  const Q: Record<string, any> = {};
  for (let i = 0; i < all.length; i += 40) {
    try { const r = await fetch(`${FN}/quotes?s=${encodeURIComponent(all.slice(i, i + 40).join(","))}`, {headers: ORIGIN}); if (r.ok) Object.assign(Q, (await r.json()).q || {}); } catch { /* skip */ }
  }
  // verdicts: once an hour, from the published daily analysis
  const min = new Date().getUTCMinutes(); let RT: Record<string, string> | null = null;
  if (min < 10) { try { const j = await (await fetch(SITE + "data/screener.json")).json(); RT = Object.fromEntries((j.rows || []).map((r: any) => [r.t, r.rt])); } catch { /* skip */ } }
  // company news for owned stocks: a rotating batch of 20 per run
  const owned = [...new Set(subs.flatMap(s => (s.tickers || []).filter((x: any) => x.own).map((x: any) => x.t)))];
  const names: Record<string, string> = {}; subs.forEach(s => (s.tickers || []).forEach((x: any) => names[x.t] = x.n));
  const slot = Math.floor(Date.now() / 6e5) % Math.max(1, Math.ceil(owned.length / 20)), batch = owned.slice(slot * 20, slot * 20 + 20);
  const NEWS: Record<string, any[]> = {};
  for (const t of batch) {
    try { const r = await fetch(`${FN}/news?t=${encodeURIComponent(t)}&n=${encodeURIComponent(names[t] || t)}`, {headers: ORIGIN}); if (!r.ok) continue;
      const items = ((await r.json()).items || []).filter((n: any) => Date.now() - Date.parse(n.ts) < 3 * 3600e3 && IMPORTANT.test(n.title || ""));
      if (items.length) NEWS[t] = items.slice(0, 2); } catch { /* skip */ }
    await new Promise(r => setTimeout(r, 250));
  }
  let sent = 0, gone = 0;
  for (const s of subs) {
    const msgs: any[] = [], st = s.settings || {}, sentMap: Record<string, number> = s.sent || {}, today = day();
    const already = (k: string) => !!sentMap[k];
    const todayCount = Object.entries(sentMap).filter(([k]) => k.startsWith(today)).length;
    const ratings = {...(s.ratings || {})};
    for (const x of s.tickers || []) {
      const q = Q[x.t];
      if (st.move !== false && q?.p && q?.pc) {
        const d = (q.p / q.pc - 1) * 100, k = `${today}|${x.t}|mv|${d > 0 ? "u" : "d"}`;
        if (Math.abs(d) >= x.thr && Date.now() / 1000 - (q.t || 0) < 20 * 3600 && !already(k))
          msgs.push({k, w: Math.abs(d) / x.thr + (x.own ? 1 : 0), title: `${x.t} ${d > 0 ? "jumped" : "fell"} ${pct(d).replace("+", "")}${q.open ? " today" : ""}`,
            body: `${x.n} is at ${q.p} (${pct(d)}). That's a bigger move than usual for it.${x.own ? " You own this stock." : " On your watchlist."}`, url: `./#s-${x.t}`, tag: `${x.t}-mv`});
      }
      if (RT && st.rating !== false && RT[x.t]) {
        const was = ratings[x.t], now = RT[x.t];
        if (was && was !== now) { const k = `${today}|${x.t}|rt|${now}`; if (!already(k)) msgs.push({k, w: 2 + (x.own ? 1 : 0), title: `${x.t} verdict: ${was} → ${now}`, body: `${x.n}: ${/Sell/.test(now) ? "a downgrade. Re-read the analysis before adding more." : "the evidence has changed. See why."}`, url: `./#s-${x.t}`, tag: `${x.t}-rt`}); }
        ratings[x.t] = now;
      }
      if (st.news !== false && x.own) for (const n of NEWS[x.t] || []) {
        const k = `${today}|${x.t}|nw|${(n.title || "").slice(0, 50)}`;
        if (!already(k)) msgs.push({k, w: 1.5, title: `News on ${x.t}`, body: String(n.title).slice(0, 160) + (n.src ? ` (${n.src})` : ""), url: `./#s-${x.t}`, tag: `${x.t}-nw`});
      }
    }
    const pick = msgs.sort((a, b) => b.w - a.w).slice(0, Math.max(0, Math.min(4, 15 - todayCount)));
    let failed = false;
    for (const m of pick) {
      try { await webpush.sendNotification(s.sub, JSON.stringify({title: m.title, body: m.body, url: m.url, tag: m.tag}), {TTL: 6 * 3600, urgency: "high"}); sentMap[m.k] = Date.now(); sent++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { failed = true; break; } s.fails = (s.fails || 0) + 1; }
    }
    if (failed || (s.fails || 0) > 20) { await db(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, {method: "DELETE"}); gone++; continue; }
    const cut = Date.now() - 4 * 864e5; for (const k in sentMap) if (sentMap[k] < cut) delete sentMap[k];
    if (pick.length || RT) await db(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, {method: "PATCH", body: JSON.stringify({sent: sentMap, ratings, fails: s.fails || 0})});
  }
  return new Response(JSON.stringify({subs: subs.length, tickers: all.length, quotes: Object.keys(Q).length, news: Object.keys(NEWS).length, sent, removed: gone}));
});
