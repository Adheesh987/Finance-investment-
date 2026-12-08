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


def sgx_quotes():
    """{code: {"date": trading day of the last trade, "last": x, "prev": previous close}} from SGX's own feed."""
    try:
        P = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=UA, timeout=30).json()["data"]["prices"]
    except Exception as e:
        log("sgx feed failed", e)
        return {}
    out = {}
    for p in P:
        code, lt, pv = p.get("nc"), p.get("lt") or 0, p.get("pv") or 0
        if code and lt:
            out[code] = {"date": _tdate(str(p.get("trading_time") or "")), "last": float(lt), "prev": float(pv) if pv else None}
    return out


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


# ================================================================ second price source: Tencent Finance
# Covers US, Hong Kong, China A-shares and Japan. Singapore is checked against SGX's own feed instead.
def tcode(t):
    if t.endswith(".SS"):
        return "sh" + t[:-3]
    if t.endswith(".SZ"):
        return "sz" + t[:-3]
    if t.endswith(".HK"):
        return "hk" + t[:-3].zfill(5)
    if t.endswith(".T"):
        return "jp" + t[:-2]
    if "." in t or "=" in t or "^" in t:   # Singapore (.SI) and anything else with a suffix: not covered here
        return None
    return "us" + t.replace("-", ".")


def _tdate(s):
    m = re.match(r"(\d{4})\D?(\d{2})\D?(\d{2})", s or "")
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else None


def tencent_quotes(tickers):
    """{ticker: {"date": 'YYYY-MM-DD' (exchange day of the last trade), "last": x, "prev": previous close}}, ~60 symbols per request."""
    codes = {}
    for t in tickers:
        c = tcode(t)
        if c:
            codes[c] = t
    out, keys = {}, list(codes)
    for i in range(0, len(keys), 60):
        try:
            r = requests.get("https://qt.gtimg.cn/q=" + ",".join(keys[i:i + 60]), headers=UA, timeout=20)
            txt = r.content.decode("gbk", "replace")
        except Exception as e:
            log("tencent quotes failed", e)
            continue
        for m in re.finditer(r'v_([A-Za-z0-9.]+)="([^"]*)"', txt):
            f = m.group(2).split("~")
            t = codes.get(m.group(1))
            if not t or len(f) < 35:
                continue
            last, prev = _num(f[3]), _num(f[4])
            if last:
                # Japanese quotes are stamped in Beijing time; the date is the same trading day either way
                out[t] = {"date": _tdate(f[30]), "last": last, "prev": prev}
        time.sleep(0.15)
    return out


def tencent_history(t, days=520):
    """Daily OHLCV (dividend and split adjusted, like Yahoo's adjusted series) as a DataFrame indexed by date, or None."""
    import pandas as pd
    c = tcode(t)
    if not c:
        return None
    try:
        if c.startswith("us"):   # the kline API wants the exchange suffix Tencent uses (e.g. AAPL.OQ)
            f = requests.get("https://qt.gtimg.cn/q=" + c, headers=UA, timeout=15).content.decode("gbk", "replace").split("~")
            if len(f) > 2 and f[2]:
                c = "us" + f[2]
        j = requests.get(f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={c},day,,,{days},qfq", headers=UA, timeout=20).json()
        d = (j.get("data") or {}).get(c) or {}
        rows = d.get("qfqday") or d.get("day") or []
        if len(rows) < 5:
            return None
        df = pd.DataFrame([r[:6] for r in rows], columns=["date", "open", "close", "high", "low", "volume"])
        df.index = pd.to_datetime(df.pop("date"))
        df = df.astype(float)
        if c.startswith(("sh", "sz")):
            df["volume"] *= 100   # China volumes are in lots of 100 shares
        return df
    except Exception as e:
        log("tencent history failed", t, e)
        return None


def tencent_histories(tickers, days=520, workers=12):
    from concurrent.futures import ThreadPoolExecutor
    out = {}
    with ThreadPoolExecutor(workers) as ex:
        for t, df in zip(tickers, ex.map(lambda x: tencent_history(x, days), tickers)):
            if df is not None:
                out[t] = df
    return out


def verify_prices(px, tickers):
    """Check every stock's latest close against a second source (SGX for Singapore, Tencent Finance for the rest).
    Fills closes the first source missed and corrects clear mismatches. Edits px in place; returns a summary and per-ticker notes."""
    import pandas as pd
    close = px["close"]
    idx = set(close.index.strftime("%Y-%m-%d"))
    sg = [t for t in tickers if t.endswith(".SI")]
    other = [t for t in tickers if not t.endswith(".SI")]
    second = {}
    S = sgx_quotes() if sg else {}
    for t in sg:
        if t[:-3] in S:
            second[t] = {**S[t[:-3]], "src": "SGX"}
    for t, v in tencent_quotes(other).items():
        v["src"] = "Tencent Finance"
        second[t] = v
    # Yahoo missed whole histories: rebuild those from Tencent (capped so one run can't stall)
    missing = [t for t in other if t not in close.columns or close[t].dropna().size < 5][:600]
    if missing:
        H = tencent_histories(missing)
        for t, df in H.items():
            for k in ("close", "open", "high", "low", "volume"):
                if k in px:
                    s = df[k].reindex(px[k].index)
                    if s.notna().sum() >= 5:
                        px[k][t] = s
        log(f"prices: rebuilt {len(H)}/{len(missing)} missing histories from Tencent Finance")
        close = px["close"]
    agree = differ = filled = fixed = 0
    notes = {}
    last_day = close.index.max()
    for t, v in second.items():
        if t not in close.columns:
            continue
        col = close[t]
        d = v.get("date")
        if not d or d not in idx:
            # second source is a newer session than our panel: compare our last close with its previous close
            if v.get("prev") and col.dropna().size and col.dropna().index[-1] == last_day:
                d, ref = last_day.strftime("%Y-%m-%d"), v["prev"]
            else:
                continue
        else:
            ref = v["last"]
        ts = pd.Timestamp(d)
        y = col.get(ts)
        if y is None or pd.isna(y):
            if col.dropna().size and col.dropna().index[-1] < ts:
                close.at[ts, t] = ref
                filled += 1
                notes[t] = {"filled": v["src"], "px": ref}
            continue
        gap = abs(y / ref - 1)
        if gap <= 0.02:
            agree += 1
            notes[t] = {"ok": v["src"]}
        else:
            differ += 1
            n = {"yahoo": round(float(y), 4), v["src"]: ref, "ok": False}
            if 0.05 < gap < 0.4:   # clear mismatch on the latest close: trust the exchange / second source (a huge gap more likely means a different listing)
                close.at[ts, t] = ref
                n["used"] = v["src"]
                fixed += 1
            notes[t] = n
    summary = {"price_agree": agree, "price_differ": differ, "price_filled": filled, "price_fixed": fixed,
               "price_checked": agree + differ, "price_sources": "SGX (Singapore), Tencent Finance (US, HK, China, Japan)"}
    log("price cross-check:", summary)
    return summary, notes


# ================================================================ US company filings: SEC EDGAR (official, free)
SEC_UA = {"User-Agent": "Invest Desk research madugulaadheesh@gmail.com", "Accept-Encoding": "gzip, deflate"}
SEC_TAGS = {
    "revenue": ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax"],
    "cogs": ["CostOfRevenue", "CostOfGoodsAndServicesSold"],
    "gross": ["GrossProfit"],
    "opinc": ["OperatingIncomeLoss"],
    "net": ["NetIncomeLoss", "ProfitLoss"],
    "eps": ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
    "rnd": ["ResearchAndDevelopmentExpense"],
    "sga": ["SellingGeneralAndAdministrativeExpense"],
    "interest": ["InterestExpense"],
    "assets": ["Assets"],
    "cur_assets": ["AssetsCurrent"],
    "cur_liab": ["LiabilitiesCurrent"],
    "ltd": ["LongTermDebtNoncurrent", "LongTermDebt"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "ppe": ["PropertyPlantAndEquipmentNet"],
    "equity": ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
    "cfo": ["NetCashProvidedByUsedInOperatingActivities"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment"],
    "buyback": ["PaymentsForRepurchaseOfCommonStock"],
}
_cik = {}


def sec_cik(t):
    if not _cik:
        path = os.path.join(CACHE, "sec_tickers.json")
        m = jload(path, {})
        if not m or time.time() - os.path.getmtime(path) > 7 * 86400:
            try:
                j = requests.get("https://www.sec.gov/files/company_tickers.json", headers=SEC_UA, timeout=30).json()
                m = {v["ticker"].upper(): int(v["cik_str"]) for v in j.values()}
                jsave(path, m)
            except Exception as e:
                log("sec tickers failed", e)
        _cik.update(m or {})
    return _cik.get(t.upper().replace("-", "."), _cik.get(t.upper()))


def sec_annual(t, ttl_days=20):
    """Last five fiscal years from 10-K filings, in the same shape as the site's statements: [{period, revenue, net, ...}]."""
    cik = sec_cik(t)
    if not cik:
        return None
    path = os.path.join(CACHE, "sec", t + ".json")
    old = jload(path, None)
    if old is not None and time.time() - os.path.getmtime(path) < ttl_days * 86400:
        return old
    try:
        time.sleep(0.12)   # SEC asks for at most 10 requests a second
        f = requests.get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json", headers=SEC_UA, timeout=40).json().get("facts", {})
    except Exception as e:
        log("sec facts failed", t, e)
        return old
    g = f.get("us-gaap", {})
    years = {}
    for k, tags in SEC_TAGS.items():
        for tag in tags:
            units = (g.get(tag) or {}).get("units") or {}
            rows = units.get("USD") or units.get("USD/shares") or []
            got = False
            for r in rows:
                if r.get("form") not in ("10-K", "10-K/A") or r.get("fp") != "FY" or not r.get("end"):
                    continue
                if r.get("start"):   # flows must cover about a year
                    try:
                        days = (datetime.fromisoformat(r["end"]) - datetime.fromisoformat(r["start"])).days
                    except Exception:
                        continue
                    if not 350 <= days <= 380:
                        continue
                y = years.setdefault(r["end"], {"period": r["end"]})
                if k not in y:
                    y[k] = float(r["val"]) * (-1 if k in ("capex", "buyback") else 1)
                    got = True
    out = sorted((y for y in years.values() if y.get("revenue") is not None or y.get("assets") is not None), key=lambda y: y["period"])[-5:]
    for y in out:
        if y.get("cfo") is not None and y.get("capex") is not None:
            y["fcf"] = y["cfo"] + y["capex"]
        if y.get("revenue") is not None and y.get("cogs") is not None and y.get("gross") is None:
            y["gross"] = y["revenue"] - y["cogs"]
        y["_src"] = "SEC EDGAR"
    jsave(path, out)
    return out
