// Fresh headlines for Invest Desk, straight from public RSS feeds (cached 5 minutes).
//   GET ?                     -> latest market headlines from several trusted sources
//   GET ?t=AAPL&n=Apple Inc   -> latest headlines about one company
const ORIGINS = ["https://adheesh987.github.io", "http://localhost:8765"];
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept": "application/rss+xml, application/xml, text/xml" };
const MARKET = [
  ["Yahoo Finance", "https://finance.yahoo.com/news/rssindex"],
  ["CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"],
  ["CNBC Markets", "https://www.cnbc.com/id/20910258/device/rss/rss.html"],
  ["CNA", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936"],
  ["Google News", "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-SG&gl=SG&ceid=SG:en"],
];
const cache = new Map<string, { at: number; v: unknown }>(), hits = new Map<string, { t: number; n: number }>();
const dec = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_m, c) => String.fromCharCode(+c)).replace(/&amp;/g, "&");
const strip = (s: string) => dec(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x: string, t: string) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? m[1] : ""; };

function parse(xml: string, src: string) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([it]) => {
    const title = strip(tag(it, "title")), link = strip(tag(it, "link")) || (it.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    const ts = Date.parse(strip(tag(it, "pubDate")) || strip(tag(it, "dc:date")) || "");
    const img = it.match(/<media:(?:content|thumbnail)[^>]*url="(https:[^"]+)"/i)?.[1] || it.match(/<enclosure[^>]*url="(https:[^"]+)"[^>]*type="image/i)?.[1] || dec(tag(it, "description")).match(/<img[^>]+src="(https:[^"]+)"/i)?.[1] || null;
    let s = src; const gs = tag(it, "source"); if (gs) s = strip(gs);
    let t = title; if (src === "Google News" && / - [^-]+$/.test(t)) t = t.replace(/ - [^-]+$/, "");
    return { title: t.slice(0, 300), url: link.startsWith("http") ? link : null, src: s.slice(0, 60), ts: isNaN(ts) ? null : new Date(ts).toISOString(), summary: strip(tag(it, "description")).slice(0, 600), img };
  }).filter(x => x.title && x.url);
}
async function feed(src: string, url: string) {
  const c = cache.get(url); if (c && Date.now() - c.at < 5 * 60e3) return c.v as ReturnType<typeof parse>;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(4000) }); if (!r.ok) return [];
    const v = parse(await r.text(), src); cache.set(url, { at: Date.now(), v }); return v;
  } catch { return []; }
}
function tidy(L: ReturnType<typeof parse>, n: number) {
  const seen = new Set<string>(), out = [];
  for (const x of L.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""))) {
    const k = x.title.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").slice(0, 8).join(" ");
    if (seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= n) break;
  }
  return out;
}
Deno.serve(async req => {
  const o = req.headers.get("origin") || "", h = { "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (!ORIGINS.includes(o)) return new Response('{"error":"origin"}', { status: 403, headers: h });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?", now = Date.now(), b = hits.get(ip) || { t: now, n: 0 };
  if (now - b.t > 60e3) { b.t = now; b.n = 0; } b.n++; hits.set(ip, b); if (hits.size > 5000) hits.clear();
  if (b.n > 30) return new Response('{"error":"slow down"}', { status: 429, headers: h });
  const u = new URL(req.url), t = (u.searchParams.get("t") || "").toUpperCase(), name = (u.searchParams.get("n") || "").slice(0, 80);
  let items: ReturnType<typeof parse> = [];
  if (t && /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/.test(t)) {
    const q = encodeURIComponent(`"${name.replace(/["]/g, "") || t}" stock`);
    const L = await Promise.all([
      feed("Yahoo Finance", `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(t)}&region=US&lang=en-US`),
      name ? feed("Google News", `https://news.google.com/rss/search?q=${q}+when:7d&hl=en-SG&gl=SG&ceid=SG:en`) : Promise.resolve([])]);
    items = tidy(L.flat(), 12);
  } else {
    items = tidy((await Promise.all(MARKET.map(([s, url]) => feed(s, url)))).flat(), 40);
  }
  return new Response(JSON.stringify({ at: new Date().toISOString(), items }), { headers: h });
});
