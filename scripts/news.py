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
                        "ts": ts.isoformat() if ts else None, "summary": _clean(e.get("summary"))[:300]})
        return out
    except Exception as e:
        print("WARN feed", src, e)
        return []


def name_keys(universe):
    """Company short names to detect mentions in headlines."""
    keys = {}
    drop = r"\b(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|holdings?|group|the|class [a-c]|n\.?v\.?|s\.?a\.?|ag|sa|trust|reit|bhd)\b\.?"
    for t, d in universe.items():
        n = (d.get("name") or "").lower()
        n = re.sub(r"[,.()&']", " ", n)
        n = re.sub(drop, " ", n)
        n = re.sub(r"\s+", " ", n).strip()
        if len(n) >= 4:
            first = " ".join(n.split()[:2]) if len(n.split()[0]) < 4 else n.split()[0]
            if first not in ("american", "general", "united", "first", "national", "international", "china", "japan",
                             "singapore", "bank", "global", "public", "new", "south", "west", "east", "north", "hong kong"):
                keys.setdefault(first, t)
    return keys


def tag(item, keys, tickers_set):
    text = (item["title"] + " " + item.get("summary", "")).lower()
    item["topics"] = [k for k, ws in TOPICS.items() if any(w in " " + text + " " for w in ws)]
    found = []
    for k, t in keys.items():
        if re.search(r"\b" + re.escape(k) + r"\b", text):
            found.append(t)
    for m in re.findall(r"\(([A-Z]{1,5})\)|\$([A-Z]{1,5})\b", item["title"]):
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
                          "region": "US" if "." not in t else "Asia", "ts": n.get("ts"), "summary": n.get("summary", ""),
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
    return out[:400]
