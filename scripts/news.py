"""Market news from reliable RSS feeds + per-stock Yahoo headlines, tagged and scored."""
import re, html
from datetime import datetime, timezone, timedelta
from concurrent.futures import ThreadPoolExecutor
import requests
import feedparser

from config import FEEDS, TOPICS, POS, NEG

UA = {"User-Agent": "Mozilla/5.0 (invest-desk news reader) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
SRC_WEIGHT = {"Federal Reserve": 1.5, "CNBC": 1.2, "CNBC Markets": 1.2, "CNBC Earnings": 1.1, "MarketWatch": 1.1,
              "Business Times": 1.2, "CNA Business": 1.1, "The Edge Singapore": 1.0}


def sentiment(text):
    t = " " + text.lower() + " "
    p = sum(t.count(" " + w) for w in POS)
    n = sum(t.count(" " + w) for w in NEG)
    return 0 if p == n else (p - n) / (p + n)


def _clean(s):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    return re.sub(r"\s+", " ", s).strip()


def _img(e):
    """Picture for a headline: media:content / media:thumbnail / an image enclosure / the first <img> in the summary."""
    cands = []
    for k in ("media_content", "media_thumbnail"):
        for m in e.get(k) or []:
            if m.get("url") and (m.get("medium") in (None, "image") or str(m.get("type", "")).startswith("image")):
                cands.append(m["url"])
    for l in e.get("links") or []:
        if str(l.get("type", "")).startswith("image") and l.get("href"):
            cands.append(l["href"])
    m = re.search(r'<img[^>]+src="(https://[^"]+)"', (e.get("summary") or "") + " ".join(c.get("value", "") for c in e.get("content") or []))
    if m:
        cands.append(m.group(1))
    for u in cands:
        u = html.unescape(u)
        if u.startswith("https://") and not re.search(r"(pixel|spacer|1x1|feedburner|blank)\.", u, re.I):
            return u
    return None


OG = re.compile(r"""<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']""", re.I)


def og_image(url):
    """The article's own share picture (og:image), for headlines whose feed carries no image."""
    try:
        if not url or "news.google.com" in url:
            return None
        r = requests.get(url, headers={**UA, "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"},
                         timeout=10, stream=True)
        head = r.raw.read(250000, decode_content=True).decode("utf-8", "replace")
        r.close()
        m = OG.search(head)
        u = html.unescape((m.group(1) or m.group(2)) if m else "")
        if u.startswith("//"):
            u = "https:" + u
        return u if u.startswith("https://") and not re.search(r"(logo|default|placeholder|sprite)[^/]*\.(png|svg)", u, re.I) else None
    except Exception:
        return None


def fill_images(items, cap=180):
    """Look up a real photo for headlines without one (cached by URL, so each article is fetched once)."""
    import json, os
    path = os.path.join(os.environ.get("CACHE_DIR", ".cache"), "ogimg.json")
    try:
        C = json.load(open(path))
    except Exception:
        C = {}
    todo = [it for it in items if not it.get("img") and it.get("url") and it["url"] not in C][:cap]
    with ThreadPoolExecutor(10) as ex:
        for it, u in zip(todo, ex.map(lambda x: og_image(x["url"]), todo)):
            C[it["url"]] = u
    n = 0
    for it in items:
        if not it.get("img") and C.get(it.get("url")):
            it["img"] = C[it["url"]]
            n += 1
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        json.dump(dict(list(C.items())[-4000:]), open(path, "w"))
    except Exception:
        pass
    print(f"news images: {n} filled from article pages ({len(todo)} looked up)")


def _get(feed):
    src, url, region = feed
    try:
        r = requests.get(url, headers=UA, timeout=20)
        d = feedparser.parse(r.content)
        out = []
        for e in d.entries[:40]:
            ts = None
            for k in ("published_parsed", "updated_parsed"):
                if e.get(k):
                    ts = datetime(*e[k][:6], tzinfo=timezone.utc)
                    break
            out.append({"title": _clean(e.get("title")), "url": e.get("link"), "src": src, "region": region,
                        "ts": ts.isoformat() if ts else None, "summary": _clean(e.get("summary"))[:700], "img": _img(e)})
        return out
    except Exception as e:
        print("WARN feed", src, e)
        return []


# First words of company names that are also everyday words: these need the second word too ("Home Depot", not "home")
COMMON = set("""advanced alpha analog applied arch automatic ball best block bloom boston brown capital cardinal carrier central
charles charter church city comfort consolidated constellation contemporary cooper credit crown delta digital disco dollar
dover electronic essex everest expand extra fair fast federal fifth flex fraser frasers globe great hang henry home host
illinois industrial inner interactive invitation iron jack johnson live lowe marathon marsh martin match meta monster mosaic
news next northern oriental packaging palo parkway philip phillips ping pinnacle poly power principal progressive quest raymond
realty recruit regency regions republic rocket roper ross royal sands screen seven sharp shift simon sino southern southwest spdr
stanley state steel strategy sunny super target texas thai tracker tractor travelers trend trip union unity universal vanguard
venture vertex walt waste waters wells western williams willis zebra visa intel oracle apple amazon meta block snap
taiwan tokyo beijing shanghai jiangsu zhejiang shaanxi shanxi shenzhen guangzhou foshan zhangzhou kansai kobe chiba fukuoka
shizuoka yokohama hongkong ping kweichow""".split())
STOP_KEYS = {"american", "general", "united", "first", "national", "international", "china", "japan", "singapore", "bank",
             "global", "public", "new", "south", "west", "east", "north", "hong kong", "ishares", "spdr", "vanguard", "invesco"}
# brands people know by one word even though it's an everyday word: keep the single word, but only when capitalised
BRANDS = {"apple", "amazon", "meta", "intel", "oracle", "visa", "target", "delta", "block", "ford", "shell"}


def name_keys(universe):
    """Company names to detect in headlines. Returns {key: ticker}."""
    keys = {}
    drop = r"\b(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|holdings?|group|the|class [a-c]|n\.?v\.?|s\.?a\.?|ag|sa|trust|reit|bhd)\b\.?"
    for t, d in universe.items():
        n = (d.get("name") or "").lower()
        n = re.sub(r"[,.()&']", " ", n)
        n = re.sub(drop, " ", n)
        w = re.sub(r"\s+", " ", n).strip().split()
        if not w:
            continue
        if len(w[0]) < 4 or (w[0] in COMMON and w[0] not in BRANDS):
            if len(w) < 2:
                continue
            k = " ".join(w[:2])
        else:
            k = w[0]
        if len(k) >= 4 and k not in STOP_KEYS and w[0] not in STOP_KEYS:
            keys.setdefault(k, t)
    return keys


_PAT = {}


def _pat(k):
    # names must appear capitalised, as proper nouns do in headlines ("Home Depot", not "home sales")
    if k not in _PAT:
        parts = [re.escape(p[0].upper()) + "(?i:" + re.escape(p[1:]) + ")" for p in k.split()]
        _PAT[k] = re.compile(r"(?<![\w-])" + r"[\s-]+".join(parts) + r"(?![\w-])")
    return _PAT[k]


def tag(item, keys, tickers_set):
    text = (item["title"] + " " + item.get("summary", "")).lower()
    item["topics"] = [k for k, ws in TOPICS.items() if any(w in " " + text + " " for w in ws)]
    title = item["title"]
    found = [t for k, t in keys.items() if _pat(k).search(title)]
    for m in re.findall(r"\(([A-Z]{1,5})\)|\$([A-Z]{1,5})\b", title):
        tk = m[0] or m[1]
        if tk in tickers_set:
            found.append(tk)
    item["tickers"] = list(dict.fromkeys(found))[:4]
    item["sent"] = round(sentiment(item["title"] + " " + item.get("summary", "")), 2)
    return item


def collect(universe, stock_news):
    with ThreadPoolExecutor(8) as ex:
        items = [x for lst in ex.map(_get, FEEDS) for x in lst]
    # add per-stock Yahoo headlines for the largest names
    for t, lst in stock_news.items():
        for n in lst[:3]:
            items.append({"title": n["title"], "url": n.get("url"), "src": n.get("src") or "Yahoo Finance",
                          "region": "US" if "." not in t else "Asia", "ts": n.get("ts"), "summary": n.get("summary", ""), "img": n.get("img"),
                          "seed": t})
    keys = name_keys(universe)
    tickers = set(universe)
    seen, out = set(), []
    now = datetime.now(timezone.utc)
    for it in items:
        if not it["title"]:
            continue
        k = re.sub(r"[^a-z0-9]", "", it["title"].lower())[:70]
        if k in seen:
            continue
        seen.add(k)
        try:
            ts = datetime.fromisoformat(str(it["ts"]).replace("Z", "+00:00")) if it.get("ts") else None
        except Exception:
            ts = None
        if ts and ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if ts and now - ts > timedelta(days=4):
            continue
        it["ts"] = ts.isoformat() if ts else None
        tag(it, keys, tickers)
        if it.get("seed") and it["seed"] not in it["tickers"]:
            it["tickers"].insert(0, it["seed"])
        out.append(it)
    out.sort(key=lambda x: x["ts"] or "", reverse=True)
    out = out[:400]
    fill_images(out)
    return out


TRUSTED = {"Reuters": 1.5, "Bloomberg": 1.5, "The Wall Street Journal": 1.4, "Financial Times": 1.4, "Barron's": 1.2, "CNBC": 1.2,
           "MarketWatch": 1.1, "Yahoo Finance": 0.8, "Investor's Business Daily": 0.6, "Associated Press": 1.2, "AP": 1.2,
           "The Business Times": 1.2, "Business Times": 1.2, "The Straits Times": 1.2, "Nikkei Asia": 1.3, "SCMP Business": 1.1,
           "Japan Times": 1.0, "CNA Business": 1.1, "Federal Reserve": 1.5, "CoinDesk": 0.8, "Investing.com": 0.6, "Morningstar": 1.0}
IMPORTANT_TOPICS = {"Fed & rates": 3, "Earnings": 2, "Deals": 2, "Tech & AI": 1, "Energy & commodities": 1, "Singapore": 1, "Crypto": 1}
WHY = {"Fed & rates": "Rates move every asset: watch growth stocks, REITs and bonds.",
       "Earnings": "Results reset expectations; the stock and its peers can move sharply.",
       "Deals": "Takeover or deal news can re-price the companies involved.",
       "Tech & AI": "AI and chip sentiment drives the biggest index weights.",
       "Energy & commodities": "Commodity moves feed into inflation, energy and airline stocks.",
       "Crypto": "Moves crypto and crypto-linked stocks.",
       "Singapore": "Relevant to SGX stocks, banks and S-REITs."}


def _toks(s):
    return set(w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 3)


def top_stories(items, rated, big, n=16):
    """Rank by recency, source quality, topic importance and mentions of large companies; drop near-duplicates."""
    now = datetime.now(timezone.utc)
    scored = []
    for it in items:
        try:
            age_h = (now - datetime.fromisoformat(it["ts"])).total_seconds() / 3600 if it.get("ts") else 36
        except Exception:
            age_h = 36
        s = max(0, 48 - age_h) / 12 + SRC_WEIGHT.get(it["src"], TRUSTED.get(it["src"], -1.0))
        s += sum(IMPORTANT_TOPICS.get(tp, 0) for tp in it.get("topics", []))
        s += sum(1.5 for t in it.get("tickers", []) if t in big) + 0.5 * len(it.get("tickers", []))
        s += abs(it.get("sent", 0))
        scored.append((s, it))
    trusted = lambda it: it["src"] in SRC_WEIGHT or it["src"] in TRUSTED
    # reputable newsrooms first; lesser sites only fill the list if there aren't enough
    scored.sort(key=lambda x: (not trusted(x[1]), -x[0]))
    out, seen = [], []
    for s, it in scored:
        tk = _toks(it["title"])
        if any(len(tk & o) / max(1, len(tk | o)) > 0.45 for o in seen):
            continue
        seen.append(tk)
        why = next((WHY[tp] for tp in it.get("topics", []) if tp in WHY), "")
        if it.get("tickers"):
            names = [f"{rated[t][0]} ({rated[t][1]})" for t in it["tickers"][:2] if t in rated]
            if names:
                why = "Affects " + ", ".join(names) + ". " + why
        out.append(dict(it, why=why.strip(), impact="up" if it.get("sent", 0) > 0.2 else "down" if it.get("sent", 0) < -0.2 else "neutral"))
        if len(out) >= n:
            break
    return out
