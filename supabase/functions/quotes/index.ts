// Live quotes for Invest Desk. Only answers the site itself, and only for people holding a valid share link or a signed-in session.
const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ORIGINS = ["https://adheesh987.github.io", "http://localhost:8765"];
const SYM = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;
const UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"};
const okKeys = new Map<string, number>(), cache = new Map<string, {at: number, v: unknown}>();

function cors(origin: string) {
  return {"Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, x-k, content-type",
          "Access-Control-Allow-Methods": "GET, OPTIONS", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store"};
}
async function allowed(req: Request) {
  const k = req.headers.get("x-k") || "", auth = req.headers.get("authorization") || "";
  const id = k ? "k:" + k : auth.startsWith("Bearer ey") ? "u:" + auth.slice(-24) : "";
  if (!id) return false;
  if ((okKeys.get(id) || 0) > Date.now()) return true;
  let ok = false;
  if (k && /^[a-f0-9]{16,64}$/i.test(k)) {
    const r = await fetch(`${URL_}/rest/v1/rpc/check_share`, {method: "POST", headers: {apikey: ANON, "Content-Type": "application/json"}, body: JSON.stringify({k})});
    ok = r.ok && (await r.json()) === true;
  } else if (auth.startsWith("Bearer ey")) {
    const r = await fetch(`${URL_}/auth/v1/user`, {headers: {apikey: ANON, Authorization: auth}});
    ok = r.ok;
  }
  if (ok) okKeys.set(id, Date.now() + 10 * 60e3);
  return ok;
}
async function one(s: string, bars: boolean) {
  const key = s + (bars ? ":b" : ""), c = cache.get(key);
  if (c && Date.now() - c.at < 8000) return c.v;
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=${bars ? "1m" : "5m"}&includePrePost=false`, {headers: UA});
  if (!r.ok) return null;
  const j = await r.json(), res = j?.chart?.result?.[0]; if (!res) return null;
  const m = res.meta || {}, q = res.indicators?.quote?.[0] || {}, ts: number[] = res.timestamp || [];
  const now = Date.now() / 1000, tp = m.currentTradingPeriod?.regular || {};
  const v: Record<string, unknown> = {p: m.regularMarketPrice, pc: m.chartPreviousClose ?? m.previousClose, t: m.regularMarketTime, hi: m.regularMarketDayHigh, lo: m.regularMarketDayLow,
    vol: m.regularMarketVolume, open: now >= (tp.start || 0) && now < (tp.end || 0), tz: m.exchangeTimezoneName, cur: m.currency};
  if (bars) v.bars = ts.map((t, i) => [t, q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i], q.volume?.[i]]).filter(b => b[4] != null);
  cache.set(key, {at: Date.now(), v});
  return v;
}
Deno.serve(async req => {
  const h = cors(req.headers.get("origin") || "");
  if (req.method === "OPTIONS") return new Response(null, {headers: h});
  if (!ORIGINS.includes(req.headers.get("origin") || "")) return new Response('{"error":"origin"}', {status: 403, headers: h});
  if (!(await allowed(req))) return new Response('{"error":"access"}', {status: 401, headers: h});
  const u = new URL(req.url), bars = u.searchParams.get("bars") === "1";
  const syms = [...new Set((u.searchParams.get("s") || "").toUpperCase().split(",").map(x => x.trim()).filter(x => SYM.test(x)))].slice(0, bars ? 1 : 40);
  if (!syms.length) return new Response('{"error":"symbols"}', {status: 400, headers: h});
  const out: Record<string, unknown> = {};
  await Promise.all(syms.map(async s => { try { const v = await one(s, bars); if (v) out[s] = v; } catch { /* skip */ } }));
  return new Response(JSON.stringify({at: Date.now(), q: out}), {headers: h});
});
