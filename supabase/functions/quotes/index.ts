// Live quotes for Invest Desk. Only answers the site itself (checked by Origin), with a per-visitor rate limit.
// Sources, in order (Yahoo is only the last resort, for what nobody else covers):
//   Singapore stocks, REITs, ETFs -> SGX's own price feed (the exchange itself)
//   US, Hong Kong, China A-shares, Japan, and the main US/HK/China indices -> Tencent Finance quote feed
//   US stocks Tencent misses -> Nasdaq's quote API
//   anything still missing (STI and Nikkei indices, gold, bond yields, FX) -> Yahoo Finance
// Every quote says which source it came from (src).
const ORIGINS = ["https://adheesh987.github.io", "http://localhost:8765"];
const SYM = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;
const UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"};
const hits = new Map<string, {t: number, n: number}>(), cache = new Map<string, {at: number, v: Q | null}>();
type Q = Record<string, unknown> & {p?: number, pc?: number, t?: number};

function cors(origin: string) {
  return {"Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, x-k, content-type",
          "Access-Control-Allow-Methods": "GET, OPTIONS", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store"};
}
const num = (x: unknown) => { const v = parseFloat(String(x ?? "").replace(/[$,]/g, "")); return isFinite(v) && v !== 0 ? v : undefined; };

// ---- market clocks
const TZ: Record<string, string> = {us: "America/New_York", sg: "Asia/Singapore", hk: "Asia/Hong_Kong", cn: "Asia/Shanghai", jp: "Asia/Tokyo"};
const HOURS: Record<string, number[][]> = {us: [[930, 1600]], sg: [[900, 1200], [1300, 1700]], hk: [[930, 1200], [1300, 1600]], cn: [[930, 1130], [1300, 1500]], jp: [[900, 1130], [1230, 1530]]};
function local(tz: string, ms: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {timeZone: tz, hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"})
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return {wd: p.weekday, hm: (+p.hour % 24) * 100 + +p.minute, utc: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second)};
}
// wall-clock time in a zone -> unix seconds
function unixIn(tz: string, y: number, mo: number, d: number, h: number, mi: number, s: number) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s), off = local(tz, guess).utc - guess;
  return Math.round((guess - off) / 1000);
}
function stamp(str: string, tz: string) {
  const m = String(str || "").match(/(\d{4})\D?(\d{2})\D?(\d{2})\D?\s*(\d{2})\D?(\d{2})\D?(\d{2})/);
  return m ? unixIn(tz, +m[1], +m[2], +m[3], +m[4], +m[5], +m[6]) : Math.round(Date.now() / 1000);
}
function isOpen(mkt: string, t: number) {
  const L = local(TZ[mkt], Date.now());
  if (L.wd === "Sat" || L.wd === "Sun") return false;
  if (!HOURS[mkt].some(([a, b]) => L.hm >= a && L.hm < b)) return false;
  return Date.now() / 1000 - t < 30 * 60;   // no fresh trade in 30 minutes during hours: a holiday
}

// ---- symbol mapping
function market(s: string) {
  if (s.endsWith(".SI")) return "sg"; if (s.endsWith(".HK") || s === "^HSI") return "hk";
  if (s.endsWith(".SS") || s.endsWith(".SZ")) return "cn"; if (s.endsWith(".T")) return "jp";
  if (/[=^]/.test(s)) return null; return "us";
}
const IDX: Record<string, string> = {"^GSPC": "usINX", "^IXIC": "usIXIC", "^DJI": "usDJI", "^HSI": "hkHSI", "^HSCE": "hkHSCEI"};
function tcode(s: string) {
  if (IDX[s]) return IDX[s];
  if (s.endsWith(".SS")) return "sh" + s.slice(0, -3); if (s.endsWith(".SZ")) return "sz" + s.slice(0, -3);
  if (s.endsWith(".HK")) return "hk" + s.slice(0, -3).padStart(5, "0"); if (s.endsWith(".T")) return "jp" + s.slice(0, -2);
  if (/[=^]/.test(s) || s.endsWith(".SI")) return null;
  return "us" + s.replace(/-/g, ".");
}

// ---- Tencent: one request for many symbols. Fields: 3 last, 4 prev close, 5 open, 6 volume, 30 time, 33 high, 34 low
async function tencent(syms: string[]) {
  const map = new Map<string, string>(); syms.forEach(s => { const c = tcode(s); if (c) map.set(c, s); });
  const out: Record<string, Q> = {}; if (!map.size) return out;
  const r = await fetch("https://qt.gtimg.cn/q=" + [...map.keys()].join(","), {headers: UA});
  if (!r.ok) return out;
  const txt = new TextDecoder("gbk").decode(await r.arrayBuffer());
  for (const line of txt.split(";")) {
    const m = line.match(/v_([A-Za-z0-9.]+)="([^"]*)"/); if (!m) continue;
    const s = map.get(m[1]), f = m[2].split("~"); if (!s || f.length < 35) continue;
    const p = num(f[3]); if (!p) continue;
    const mk = market(s) || "us", tz = mk === "jp" || mk === "hk" || mk === "cn" ? "Asia/Shanghai" : TZ[mk];   // Tencent stamps Asian quotes in Beijing time
    const t = stamp(f[30], tz);
    out[s] = {p, pc: num(f[4]), hi: num(f[33]), lo: num(f[34]), vol: num(f[6]), t, open: isOpen(mk, t), tz: TZ[mk], src: "Tencent Finance"};
  }
  return out;
}
// ---- SGX: the exchange's own feed (all listings in one response, cached 15 s)
let sgx: {at: number, m: Map<string, Q>} | null = null;
async function sgxAll() {
  if (sgx && Date.now() - sgx.at < 15000) return sgx.m;
  const r = await fetch("https://api.sgx.com/securities/v1.1?excludetypes=bonds", {headers: UA});
  const m = new Map<string, Q>();
  if (r.ok) for (const x of (await r.json())?.data?.prices || []) {
    if (!x.nc) continue; const p = num(x.lt) ?? num(x.pv); if (!p) continue;
    const t = stamp(x.trading_time, "UTC");
    m.set(x.nc + ".SI", {p, pc: num(x.pv), hi: num(x.h), lo: num(x.l), vol: x.vl ? x.vl * 1000 : undefined, t, open: isOpen("sg", t) && !!num(x.lt), tz: TZ.sg, cur: x.cur, src: "SGX"});
  }
  sgx = {at: Date.now(), m};
  return m;
}
// ---- Nasdaq: US stocks and ETFs, one symbol per request
async function nasdaq(s: string): Promise<Q | null> {
  for (const cls of ["stocks", "etf"]) {
    const r = await fetch(`https://api.nasdaq.com/api/quote/${encodeURIComponent(s.replace(/-/g, "."))}/info?assetclass=${cls}`, {headers: {...UA, Accept: "application/json"}});
    if (!r.ok) continue;
    const d = (await r.json())?.data, pd = d?.primaryData; const p = num(pd?.lastSalePrice); if (!p) continue;
    const ch = parseFloat(String(pd.netChange || "0").replace(/[+,]/g, "")) || 0, t = Math.round(Date.now() / 1000);
    return {p, pc: +(p - ch).toFixed(4), t, open: isOpen("us", t) && d?.marketStatus !== "Closed", tz: TZ.us, src: "Nasdaq"};
  }
  return null;
}
// ---- Yahoo: last resort, and the only source here for 1-minute bars on Singapore stocks
async function yahoo(s: string, bars: boolean): Promise<Q | null> {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=${bars ? "1m" : "5m"}&includePrePost=false`, {headers: UA});
  if (!r.ok) return null;
  const j = await r.json(), res = j?.chart?.result?.[0]; if (!res) return null;
  const m = res.meta || {}, q = res.indicators?.quote?.[0] || {}, ts: number[] = res.timestamp || [];
  const now = Date.now() / 1000, tp = m.currentTradingPeriod?.regular || {};
  const v: Q = {p: m.regularMarketPrice, pc: m.chartPreviousClose ?? m.previousClose, t: m.regularMarketTime, hi: m.regularMarketDayHigh, lo: m.regularMarketDayLow,
    vol: m.regularMarketVolume, open: now >= (tp.start || 0) && now < (tp.end || 0), tz: m.exchangeTimezoneName, cur: m.currency, src: "Yahoo Finance"};
  if (bars) v.bars = ts.map((t, i) => [t, q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i], q.volume?.[i]]).filter(b => b[4] != null);
  return v;
}
// ---- 1-minute bars from Tencent (price and running volume per minute), for US, HK, China and Japan
async function tencentBars(s: string): Promise<unknown[] | null> {
  let c = tcode(s); if (!c) return null;
  if (c.startsWith("us")) { const q = await fetch("https://qt.gtimg.cn/q=" + c, {headers: UA}); const f = new TextDecoder("gbk").decode(await q.arrayBuffer()).split("~"); if (f[2]) c = "us" + f[2]; }
  const r = await fetch("https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=" + c, {headers: UA}); if (!r.ok) return null;
  const d = (await r.json())?.data?.[c]?.data; const rows: string[] = d?.data || [], day = String(d?.date || "");
  if (!/^\d{8}$/.test(day) || rows.length < 2) return null;
  const mk = market(s) || "us", tz = mk === "jp" ? "Asia/Shanghai" : TZ[mk];
  let prev = 0;
  return rows.map(x => { const [hm, px, cv] = x.trim().split(/\s+/); const p = +px, v = Math.max(0, +cv - prev); prev = +cv;
    return [unixIn(tz, +day.slice(0, 4), +day.slice(4, 6), +day.slice(6, 8), +hm.slice(0, 2), +hm.slice(2, 4), 0), p, p, p, p, v]; }).filter(b => b[4] > 0);
}

async function quotes(syms: string[]) {
  const out: Record<string, Q> = {}, now = Date.now();
  const todo = syms.filter(s => { const c = cache.get(s); if (c && now - c.at < 8000) { if (c.v) out[s] = c.v; return false; } return true; });
  const sg = todo.filter(s => s.endsWith(".SI"));
  if (sg.length) { try { const m = await sgxAll(); sg.forEach(s => { const v = m.get(s); if (v) out[s] = v; }); } catch { /* fall through */ } }
  try { Object.assign(out, await tencent(todo.filter(s => !s.endsWith(".SI")))); } catch { /* fall through */ }
  const us = todo.filter(s => !out[s] && market(s) === "us").slice(0, 10);
  await Promise.all(us.map(async s => { try { const v = await nasdaq(s); if (v) out[s] = v; } catch { /* next */ } }));
  await Promise.all(todo.filter(s => !out[s]).map(async s => { try { const v = await yahoo(s, false); if (v) out[s] = v; } catch { /* skip */ } }));
  todo.forEach(s => cache.set(s, {at: now, v: out[s] || null}));
  return out;
}

Deno.serve(async req => {
  const h = cors(req.headers.get("origin") || "");
  if (req.method === "OPTIONS") return new Response(null, {headers: h});
  if (!ORIGINS.includes(req.headers.get("origin") || "")) return new Response('{"error":"origin"}', {status: 403, headers: h});
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?", now = Date.now(), b = hits.get(ip) || {t: now, n: 0};
  if (now - b.t > 60e3) { b.t = now; b.n = 0; } b.n++; hits.set(ip, b);
  if (b.n > 40) return new Response('{"error":"slow down"}', {status: 429, headers: h});   // ~10x what one open tab needs
  if (hits.size > 5000) hits.clear();
  const u = new URL(req.url), bars = u.searchParams.get("bars") === "1";
  const syms = [...new Set((u.searchParams.get("s") || "").toUpperCase().split(",").map(x => x.trim()).filter(x => SYM.test(x)))].slice(0, bars ? 1 : 40);
  if (!syms.length) return new Response('{"error":"symbols"}', {status: 400, headers: h});
  let out: Record<string, Q> = {};
  if (bars) {
    const s = syms[0];
    try { const q = (await quotes([s]))[s]; const B = await tencentBars(s).catch(() => null);
      if (q && B?.length) out[s] = {...q, bars: B, barsrc: "Tencent Finance"};
      else { const y = await yahoo(s, true); if (y) out[s] = q ? {...q, bars: y.bars, barsrc: "Yahoo Finance"} : y; else if (q) out[s] = q; } } catch { /* skip */ }
  } else out = await quotes(syms);
  return new Response(JSON.stringify({at: Date.now(), q: out}), {headers: h});
});
