// Phone notifications sign-up for Invest Desk. A device sends its push subscription plus the tickers it owns or watches;
// the notify job then sends alerts to it even when the app is closed. Only the site may call this (checked by Origin).
// Stored: the device's push address, tickers (no amounts), alert settings. Nothing from your account.
import webpush from "npm:web-push@3.6.7";
const ORIGINS = ["https://adheesh987.github.io", "http://localhost:8765"];
const URL_ = Deno.env.get("SUPABASE_URL")!, SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SYM = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;
const hits = new Map<string, {t: number, n: number}>();
const H = (o: string) => ({"Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, x-k, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json"});
const db = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, {...init, headers: {apikey: SK, Authorization: `Bearer ${SK}`, "Content-Type": "application/json", ...(init.headers || {})}});
async function secret(n: string) { const r = await db("rpc/push_secret", {method: "POST", body: JSON.stringify({n})}); return r.ok ? await r.json() : null; }
export async function send(sub: unknown, msg: Record<string, unknown>) {
  const [pub, priv] = await Promise.all([secret("vapid_public"), secret("vapid_private")]);
  webpush.setVapidDetails("mailto:madugulaadheesh@gmail.com", pub, priv);
  return webpush.sendNotification(sub as webpush.PushSubscription, JSON.stringify(msg), {TTL: 6 * 3600, urgency: "high"});
}
Deno.serve(async req => {
  const o = req.headers.get("origin") || "", h = H(o);
  if (req.method === "OPTIONS") return new Response(null, {headers: h});
  if (!ORIGINS.includes(o) || req.method !== "POST") return new Response('{"error":"origin"}', {status: 403, headers: h});
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?", now = Date.now(), b = hits.get(ip) || {t: now, n: 0};
  if (now - b.t > 60e3) { b.t = now; b.n = 0; } b.n++; hits.set(ip, b); if (hits.size > 5000) hits.clear();
  if (b.n > 20) return new Response('{"error":"slow down"}', {status: 429, headers: h});
  let body: any; try { body = await req.json(); } catch { return new Response('{"error":"json"}', {status: 400, headers: h}); }
  if (JSON.stringify(body).length > 20000) return new Response('{"error":"too big"}', {status: 413, headers: h});
  if (body.action === "key") return new Response(JSON.stringify({key: await secret("vapid_public")}), {headers: h});
  const sub = body.sub, ep = sub?.endpoint;
  if (typeof ep !== "string" || !/^https:\/\/[^\s]{10,800}$/.test(ep) || typeof sub?.keys?.p256dh !== "string" || typeof sub?.keys?.auth !== "string")
    return new Response('{"error":"subscription"}', {status: 400, headers: h});
  if (body.action === "unsubscribe") { await db(`push_subs?endpoint=eq.${encodeURIComponent(ep)}`, {method: "DELETE"}); return new Response('{"ok":true}', {headers: h}); }
  const tickers = (Array.isArray(body.tickers) ? body.tickers : []).filter((x: any) => x && SYM.test(String(x.t || ""))).slice(0, 60)
    .map((x: any) => ({t: String(x.t), n: String(x.n || x.t).slice(0, 60), thr: Math.min(20, Math.max(1.5, +x.thr || 4)), own: !!x.own, rt: String(x.rt || "").slice(0, 12)}));
  const s = body.settings || {}, settings = {move: s.move !== false, rating: s.rating !== false, news: s.news !== false, port: s.port !== false};
  const row = {endpoint: ep, sub: {endpoint: ep, keys: {p256dh: sub.keys.p256dh, auth: sub.keys.auth}}, tickers, settings, updated_at: new Date().toISOString(), fails: 0,
    ...(body.action === "subscribe" ? {ratings: Object.fromEntries(tickers.map((x: any) => [x.t, x.rt]))} : {})};
  const r = await db("push_subs?on_conflict=endpoint", {method: "POST", headers: {Prefer: "resolution=merge-duplicates,return=minimal"}, body: JSON.stringify(row)});
  if (!r.ok) return new Response(JSON.stringify({error: "save", detail: (await r.text()).slice(0, 200)}), {status: 500, headers: h});
  if (body.action === "subscribe" || body.action === "test") {
    try { await send(row.sub, {title: "Invest Desk notifications are on", body: tickers.length ? `I'll tell you about big moves, verdict changes and important news on your ${tickers.length} stock${tickers.length > 1 ? "s" : ""}, even when the app is closed.` : "Add stocks to your portfolio, practice portfolio or watchlist and I'll alert you about them.", url: "./#alerts", tag: "welcome"}); }
    catch (e) { return new Response(JSON.stringify({ok: true, warn: "test push failed: " + String((e as Error).message || e).slice(0, 160)}), {headers: h}); }
  }
  return new Response(JSON.stringify({ok: true, n: tickers.length}), {headers: h});
});
