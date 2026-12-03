"""Backup and cross-check sources, used when Yahoo refuses data and to verify what Yahoo gives us.

- Google Finance quote pages: P/E, market cap, dividend yield, EPS, shares, sector, industry.
- SGX's own price feed: official last prices for every Singapore listing (price check).
- Google News RSS: recent headlines per company (Business Times, Straits Times, Edge, CNA, Reuters...).
All free, no keys. Every result is cached so each run only asks for what it needs.
"""
import html as _html
import os
import re
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote_plus

import requests

from fetch import CACHE, jload, jsave, log

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9"}
GF_EX = {".SI": "SGX", ".HK": "HKG", ".T": "TYO", ".SS": "SHA", ".SZ": "SHE"}
# Google uses GICS sector names; map them to the names Yahoo (and the rest of the site) uses
SECTOR_MAP = {"Information Technology": "Technology", "Consumer Staples": "Consumer Defensive",
              "Consumer Discretionary": "Consumer Cyclical", "Materials": "Basic Materials", "Health Care": "Healthcare",
              "Financials": "Financial Services", "Communication Services": "Communication Services",
              "Industrials": "Industrials", "Energy": "Energy", "Utilities": "Utilities", "Real Estate": "Real Estate"}
MULT = {"K": 1e3, "M": 1e6, "B": 1e9, "T": 1e12}


def _num(s):
    """'SGD 3.46' -> 3.46, '3.31B' -> 3.31e9, '3.43%' -> 0.0343, '-SGD 0.02' -> -0.02, '-' -> None"""
    if s is None:
        return None
    s = _html.unescape(s).replace("\xa0", " ").strip()
    if s in ("", "-", "—"):
        return None
    neg = s.startswith("-")
    pct = s.endswith("%")
    m = re.search(r"([\d,]*\.?\d+)\s*([KMBT])?", s)
    if not m:
        return None
    v = float(m.group(1).replace(",", "")) * MULT.get(m.group(2) or "", 1)
    if pct:
        v /= 100
    return -v if neg else v


def gf_codes(t):
    for suf, ex in GF_EX.items():
        if t.endswith(suf):
            base = t[: -len(suf)]
            if suf == ".HK":
                base = base.zfill(4)
            return [f"{base}:{ex}"]
    base = t.replace("-", ".")
    return [f"{base}:NASDAQ", f"{base}:NYSE", f"{base}:NYSEARCA"]


def parse_gf(page):
    pairs = re.findall(r'<div class="(?:SwQK7|mfs7Fc)">(.*?)</div>.{0,400}?<div class="(?:dO6ijd|P6K39c)">([^<]*)</div>', page, re.S)
    kv = {}
    for a, b in pairs:
        k = re.sub("<[^>]+>", "", a).strip()
        kv.setdefault(k, b)
    about = dict(re.findall(r'<span class="OspXqd">([^<]+)</span><span class="oJCxTc">([^<]*)', page))
    if not kv and not about:
        return None
    sec = about.get("Sector")
    out = {"pe": _num(kv.get("P/E ratio")), "mcap": _num(kv.get("Mkt. cap") or kv.get("Market cap")),
           "dy": _num(kv.get("Dividend") or kv.get("Dividend yield")), "eps": _num(kv.get("EPS")),
           "shares": _num(kv.get("Shares outstanding")), "hi52": _num(kv.get("52-wk high")), "lo52": _num(kv.get("52-wk low")),
           "sector": SECTOR_MAP.get(sec, sec) if sec and sec != "-" else None,
           "industry": _html.unescape(about.get("Industry") or "") or None,
           "employees": _num(about.get("Employees"))}
    if out["industry"] == "-":
        out["industry"] = None
    desc = re.search(r'class="RaUwRb"><div[^>]*><span>(.*?)</span>', page, re.S)
    out["desc"] = _html.unescape(re.sub("<[^>]+>", "", desc.group(1))).strip() if desc else None
    for lab, key in (("Headquarters", "hq"), ("Website", "website"), ("Founded", "founded"), ("CEO", "ceo")):
        m = re.search(r'<span class="OspXqd">' + lab + r'</span>.{0,300}?class="oJCxTc"[^>]*>(.{0,400}?)</span>', page, re.S)
        v = _html.unescape(re.sub("<[^>]+>", " ", m.group(1))).strip() if m else ""
        v = re.sub(r"\s+", " ", v)
        out[key] = v if v and v != "-" else None
    return out


def google_finance(tickers, ttl_days=5, max_new=320):
    """Returns {ticker: parsed fields}. Cached per ticker; at most max_new fresh page loads per run."""
    res, fresh = {}, 0
    os.makedirs(os.path.join(CACHE, "gf"), exist_ok=True)
    for t in tickers:
        path = os.path.join(CACHE, "gf", t.replace("^", "_") + ".json")
        c = jload(path, None)
        if c and c.get("v") == 2 and time.time() - c.get("ts", 0) < ttl_days * 86400:
            if c.get("data"):
                res[t] = c["data"]
            continue
        if fresh >= max_new:
            continue
        data = None
        for code in gf_codes(t):
            try:
                r = requests.get(f"https://www.google.com/finance/quote/{code}", headers=UA, timeout=20)
                fresh += 1
                if r.status_code == 200:
                    data = parse_gf(r.text)
                    if data:
                        data["code"] = code
                        break
                elif r.status_code == 429:
                    time.sleep(30)
            except Exception as e:
                log("gf", t, e)
            time.sleep(0.4)
        jsave(path, {"ts": time.time(), "v": 2, "data": data})
        if data:
            res[t] = data
    log(f"google finance: {len(res)}/{len(tickers)} found, {fresh} pages loaded")
    return res


def sgx_prices():
    """Official SGX last prices: {code: price}. Falls back to the previous close when no trade yet today."""
    try:
        r = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=UA, timeout=30)
        P = r.json()["data"]["prices"]
    except Exception as e:
        log("sgx feed failed", e)
        return {}
    out = {}
    for p in P:
        code, lt, pv = p.get("nc"), p.get("lt") or 0, p.get("pv") or 0
        if code and (lt or pv):
            out[code] = float(lt or pv)
    log(f"sgx: {len(out)} prices")
    return out


STOP = {"ltd", "limited", "inc", "inc.", "corp", "corp.", "corporation", "co", "co.", "plc", "holdings", "holding", "group",
        "company", "the", "sa", "ag", "nv", "class", "a", "h", "shares", "co.,", "ltd.", "berhad", "tbk"}


def short_name(name):
    words = [w for w in re.split(r"[\s,()]+", name or "") if w and w.lower() not in STOP]
    return " ".join(words[:3])


def google_news(t, name, region, ttl_h=12, n=8):
    """Recent headlines for one company from Google News, keeping only ones that name it."""
    path = os.path.join(CACHE, "gnews", t.replace("^", "_") + ".json")
    c = jload(path, None)
    if c and time.time() - c.get("ts", 0) < ttl_h * 3600:
        return c.get("items", []), False
    nm = short_name(name)
    if len(nm) < 3:
        return [], False
    loc = {"SG": ("en-SG", "SG", "SG:en"), "HK": ("en-HK", "HK", "HK:en"), "JP": ("en-US", "US", "US:en"),
           "CN": ("en-US", "US", "US:en")}.get(region, ("en-US", "US", "US:en"))
    q = quote_plus(f'"{nm}" when:30d')
    url = f"https://news.google.com/rss/search?q={q}&hl={loc[0]}&gl={loc[1]}&ceid={loc[2]}"
    items = []
    try:
        r = requests.get(url, headers=UA, timeout=20)
        key = nm.split()[0].lower()
        for raw in re.findall(r"<item>(.*?)</item>", r.text, re.S):
            title = _html.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", (re.search(r"<title>(.*?)</title>", raw, re.S) or [None, ""])[1]))
            src_m = re.search(r"<source[^>]*>(.*?)</source>", raw, re.S)
            src = _html.unescape(src_m.group(1)) if src_m else (title.rsplit(" - ", 1)[1] if " - " in title else "Google News")
            if title.endswith(" - " + src):
                title = title[: -len(src) - 3]
            if key not in title.lower():
                continue
            link = (re.search(r"<link>(.*?)</link>", raw, re.S) or [None, ""])[1].strip()
            pd_ = re.search(r"<pubDate>(.*?)</pubDate>", raw)
            try:
                ts = parsedate_to_datetime(pd_.group(1)).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if pd_ else None
            except Exception:
                ts = None
            items.append({"title": title.strip(), "src": src.strip(), "url": link, "ts": ts})
            if len(items) >= n:
                break
    except Exception as e:
        log("gnews", t, e)
    jsave(path, {"ts": time.time(), "items": items})
    return items, True


def agree(a, b, tol=0.15):
    if a is None or b is None or a <= 0 or b <= 0:
        return None
    return abs(a / b - 1) <= tol
