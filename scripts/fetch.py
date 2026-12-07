"""Download universe, prices, fundamentals, financial statements and per-stock news.

Everything is cached in .cache/ so a partial failure never wipes the site:
the last good value is reused and marked stale.
"""
import json
import math, os, re, time
from io import StringIO
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import requests

from config import STI, DOW_FALLBACK, MACRO, SECTORS, NIKKEI_FALLBACK, HSI_FALLBACK, CN_FALLBACK, POPULAR, NDX_FALLBACK, ETFS, FUNDS, SG_REITS, US_EXTRA

CACHE = os.environ.get("CACHE_DIR", ".cache")
os.makedirs(CACHE, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (invest-desk; github actions) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
# Wikipedia asks bots to identify themselves with a contact URL
WIKI_UA = {"User-Agent": "InvestDeskBot/1.0 (https://github.com/Adheesh987/Finance-investment-; educational research tool)"}


def log(*a):
    print(datetime.now().strftime("%H:%M:%S"), *a, flush=True)


def jload(path, default=None):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return default


def _finite(o):
    """Browsers reject NaN/Infinity in JSON, which silently breaks a whole page; write them as null."""
    if isinstance(o, float):
        return o if math.isfinite(o) else None
    if isinstance(o, dict):
        return {k: _finite(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_finite(v) for v in o]
    return o


def jsave(path, obj):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = path + ".tmp"
    obj = _finite(json.loads(json.dumps(obj, default=_default)))
    with open(tmp, "w") as f:
        json.dump(obj, f, separators=(",", ":"), allow_nan=False)
    os.replace(tmp, path)


def _default(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return None if not np.isfinite(o) else float(o)
    if isinstance(o, (pd.Timestamp, datetime)):
        return o.isoformat()
    return str(o)


def clean(v):
    """Make a value JSON safe (NaN/inf -> None, numpy -> python)."""
    if v is None:
        return None
    try:
        if pd.isna(v):
            return None
    except (TypeError, ValueError):
        pass
    if isinstance(v, (np.floating, float)):
        return None if not math.isfinite(float(v)) else float(v)
    if isinstance(v, (np.integer,)):
        return int(v)
    return v


# ---------------------------------------------------------------- universe
def _wiki_tables(url):
    r = requests.get(url, headers=WIKI_UA, timeout=30)
    r.raise_for_status()
    return pd.read_html(StringIO(r.text))


def region_of(t):
    if t.endswith(".SI"):
        return "SG"
    if t.endswith(".T"):
        return "JP"
    if t.endswith(".HK"):
        return "HK"
    if t.endswith(".SS") or t.endswith(".SZ"):
        return "CN"
    return "US"


def yahoo_symbol(s):
    return s.strip().replace(".", "-")


def get_universe():
    """Return dict ticker -> {name, sector, industry, idx:[...]}"""
    cache = os.path.join(CACHE, "universe.json")
    uni = {}

    def add(t, name, idx, sector=None, industry=None):
        d = uni.setdefault(t, {"name": name, "idx": [], "sector": sector, "industry": industry})
        if idx not in d["idx"]:
            d["idx"].append(idx)
        d["sector"] = d["sector"] or sector
        d["industry"] = d["industry"] or industry
        if not d["name"]:
            d["name"] = name

    ok = True
    try:  # primary: datasets/s-and-p-500-companies (GitHub, refreshed by its own Action)
        cons = pd.read_csv(StringIO(requests.get(
            "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv", headers=UA, timeout=30).text))
        for _, r in cons.iterrows():
            add(yahoo_symbol(r["Symbol"]), r["Security"], "S&P 500", r.get("GICS Sector"), r.get("GICS Sub-Industry"))
        if sum("S&P 500" in v["idx"] for v in uni.values()) < 450:
            raise ValueError("short list")
        t = None
    except Exception as e:
        log("WARN S&P 500 csv failed, trying Wikipedia", e)
        try:
            t = _wiki_tables("https://en.wikipedia.org/wiki/List_of_S%26P_500_companies")[0]
        except Exception as e2:
            log("WARN S&P 500 Wikipedia failed", e2)
            t, ok = None, False
    try:
        if t is None:
            raise StopIteration
        for _, r in t.iterrows():
            add(yahoo_symbol(r["Symbol"]), r["Security"], "S&P 500", r.get("GICS Sector"), r.get("GICS Sub-Industry"))
        log("S&P 500:", sum("S&P 500" in v["idx"] for v in uni.values()))
    except StopIteration:
        pass
    except Exception as e:
        ok = False
        log("WARN S&P 500 list failed", e)
    try:
        for t in _wiki_tables("https://en.wikipedia.org/wiki/Nasdaq-100"):
            cols = [str(c) for c in t.columns]
            if "Ticker" in cols and ("Company" in cols or "Security" in cols):
                nc = "Company" if "Company" in cols else "Security"
                sc = next((c for c in cols if "Sector" in c), None)
                for _, r in t.iterrows():
                    add(yahoo_symbol(r["Ticker"]), r[nc], "Nasdaq 100", r[sc] if sc else None)
                break
        log("Nasdaq 100:", sum("Nasdaq 100" in v["idx"] for v in uni.values()))
    except Exception as e:
        log("WARN Nasdaq 100 list failed", e)
    if sum("Nasdaq 100" in v["idx"] for v in uni.values()) < 90:
        log("Nasdaq 100 using fallback list")
        for s in NDX_FALLBACK:
            add(s, None, "Nasdaq 100")
    try:
        dow = []
        for t in _wiki_tables("https://en.wikipedia.org/wiki/Dow_Jones_Industrial_Average"):
            cols = [str(c) for c in t.columns]
            if "Symbol" in cols and "Company" in cols and len(t) >= 25:
                dow = [(yahoo_symbol(str(r["Symbol"]).split(":")[-1]), r["Company"]) for _, r in t.iterrows()]
                break
        if len(dow) < 25:
            raise ValueError("dow table not found")
        for s, n in dow:
            add(s, n, "Dow 30")
    except Exception as e:
        log("WARN Dow list failed, using fallback", e)
        for s in DOW_FALLBACK:
            add(s, None, "Dow 30")
    for s, n in STI.items():
        add(s, n, "STI 30")

    def scrape_codes(url, idx, suffix, pad, fallback, mincount):
        got = []
        try:
            for t in _wiki_tables(url):
                cols = [str(c) for c in t.columns]
                code_col = next((c for c in cols if re.search(r"code|ticker|symbol|stock", c, re.I)), None)
                name_col = next((c for c in cols if re.search(r"company|name|constituent", c, re.I)), None)
                if not code_col or not name_col or len(t) < mincount:
                    continue
                for _, r in t.iterrows():
                    m = re.search(r"(?<![\d.])(\d{1,6})(?![\d.])", str(r[code_col]))   # HK codes like "700" need zero-padding
                    if m:
                        code = m.group(1).zfill(pad)
                        sfx = suffix(code) if callable(suffix) else suffix
                        got.append((code + sfx, str(r[name_col])))
                if len(got) >= mincount:
                    break
                got = []
        except Exception as e:
            log("WARN", idx, "scrape failed", e)
        if len(got) < mincount:
            log("WARN", idx, "using fallback list")
            got = list(fallback.items())
        for s, n in fallback.items():          # never lose a known constituent because a table row didn't parse
            if s not in dict(got):
                got.append((s, n))
        for s, n in got:
            add(s, n, idx)
        log(idx, len(got))

    scrape_codes("https://en.wikipedia.org/wiki/Nikkei_225", "Nikkei 225", ".T", 4, NIKKEI_FALLBACK, 150)
    scrape_codes("https://en.wikipedia.org/wiki/Hang_Seng_Index", "Hang Seng", ".HK", 4, HSI_FALLBACK, 40)
    scrape_codes("https://en.wikipedia.org/wiki/SSE_50_Index", "SSE 50", ".SS", 6, CN_FALLBACK, 30)
    for reg, d in ETFS.items():
        for s, n in d.items():
            add(s, n, "ETF")
            uni[s]["etf"] = True
    for s, (n, cat) in FUNDS.items():
        add(s, n, "Funds")
        uni[s]["fund"] = True
        uni[s]["fcat"] = cat
    for s, n in SG_REITS.items():
        add(s, n, "S-REITs")
    # Every actively traded SGX stock, REIT and business trust (SGX's own listing feed), not just the STI 30.
    # A name stays in once added, so day-to-day swings in turnover don't make stocks appear and disappear.
    try:
        prev_sg = {t for t in (jload(cache, {}) or {}) if t.endswith(".SI")}
        P = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", timeout=30,
                         headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}).json()["data"]["prices"]
        n_sg = 0
        for p in P:
            code, typ = p.get("nc"), p.get("type")
            if not code or typ not in ("stocks", "reits", "businesstrusts"):
                continue
            t = code + ".SI"
            if (p.get("v") or 0) >= 150_000 or t in prev_sg or t in uni:
                add(t, p.get("n"), "SGX" if typ == "stocks" else "S-REITs")
                n_sg += 1
        log("SGX listings in universe:", n_sg)
    except Exception as e:
        log("WARN SGX listing feed failed", e)
    for s, n in US_EXTRA.items():
        add(s, n, "Popular")
    for reg, d in POPULAR.items():
        for s, n in d.items():
            add(s, n, "Popular")
    for s, n in CN_FALLBACK.items():  # add Shenzhen leaders too
        if s.endswith(".SZ"):
            add(s, n, "China A leaders")

    lst = full_listings()
    if len(lst) > 3000:
        for t, n in lst.items():
            add(t, n, "Listed")
    else:
        for t, d in (jload(cache, {}) or {}).items():      # listing sources down: keep the previous full list
            if "Listed" in d.get("idx", []) and t not in uni:
                uni[t] = d

    prev = jload(cache, {})
    if not ok and prev:
        # keep previous memberships for indices we failed to refresh
        for t, d in prev.items():
            if t not in uni:
                uni[t] = d
    jsave(cache, uni)
    return uni


# ---------------------------------------------------------------- every listed stock, from the exchanges' own lists
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
JUNK = re.compile(r"warrant|\bunits?\b|\bright(s)?\b|preferred|\bnotes?\b|debenture|subordinated|%|depositary shares? represent.*preferred|"
                  r"trust preferred|\bbonds?\b|\betn\b|exchange.traded|acquisition corp|capital trust", re.I)


def cn_probe():
    """China's list sites block overseas servers, so test every valid A-share code on Yahoo and keep the ones that trade."""
    import yfinance as yf
    f = os.path.join(CACHE, "cn_probe.json")
    prev = jload(f, {}) or {}
    if prev.get("codes") and time.time() - prev.get("at", 0) < 7 * 86400:
        log("CN listed (probe cache):", len(prev["codes"])); return {c: c.split(".")[0] for c in prev["codes"]}
    cand = [f"{i:06d}.SS" for i in list(range(600000, 606000)) + list(range(688000, 689100))] + \
           [f"{i:06d}.SZ" for i in list(range(1, 3100)) + list(range(300000, 302000))]
    live = []
    for i in range(0, len(cand), 250):
        chunk = cand[i:i + 250]
        try:
            df = yf.download(chunk, period="5d", interval="1d", group_by="ticker", progress=False, threads=True, auto_adjust=False)
            for t in chunk:
                try:
                    v = df[t]["Volume"].dropna()
                    if len(v) and v.sum() > 0:
                        live.append(t)
                except Exception:
                    pass
        except Exception as e:
            log("WARN CN probe chunk failed", e)
        time.sleep(0.5)
    if len(live) > 2000:
        jsave(f, {"at": time.time(), "codes": live})
    elif prev.get("codes"):
        live = prev["codes"]
    log("CN listed (probe):", len(live))
    return {c: c.split(".")[0] for c in live}


def full_listings():
    """Every common stock / REIT on NYSE+Nasdaq, SGX, HKEX main board, Tokyo (Prime/Standard/Growth) and Shanghai+Shenzhen."""
    out = {}
    try:   # US: Nasdaq Trader symbol directory covers Nasdaq, NYSE, NYSE American, Arca, Cboe
        for url, sym_col in (("https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt", "Symbol"),
                             ("https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt", "ACT Symbol")):
            df = pd.read_csv(StringIO(requests.get(url, headers=UA, timeout=40).text), sep="|")
            df = df[df[sym_col].notna() & ~df[sym_col].astype(str).str.contains("File Creation")]
            df = df[(df.get("ETF", "N") == "N") & (df.get("Test Issue", "N") == "N")]
            for _, r in df.iterrows():
                sym, name = str(r[sym_col]).strip(), str(r["Security Name"])
                if not re.fullmatch(r"[A-Z]{1,5}(\.[A-Z])?", sym) or JUNK.search(name):
                    continue
                out[sym.replace(".", "-")] = re.sub(r"\s*-\s*(Common Stock|Class [A-C] Common Stock|Ordinary Shares?|American Depositary Shares?).*$", "", name).strip()
        log("US listed:", sum(1 for t in out if "." not in t))
    except Exception as e:
        log("WARN US listing failed", e)
    if sum(1 for t in out if "." not in t) < 3000:   # backup: Nasdaq's stock screener files (mirrored daily on GitHub)
        try:
            for ex in ("nasdaq", "nyse", "amex"):
                for r in requests.get(f"https://raw.githubusercontent.com/rreichel3/US-Stock-Symbols/main/{ex}/{ex}_full_tickers.json", headers=UA, timeout=40).json():
                    sym, name = str(r.get("symbol", "")).strip(), str(r.get("name", ""))
                    if not re.fullmatch(r"[A-Z]{1,5}", sym) or JUNK.search(name):
                        continue
                    out.setdefault(sym, re.sub(r"\s+(Common Stock|Class [A-C] Common Stock|Ordinary Shares?|American Depositary Shares?).*$", "", name).strip())
            log("US listed (backup):", sum(1 for t in out if "." not in t))
        except Exception as e:
            log("WARN US backup listing failed", e)
    try:   # Hong Kong: HKEX list of securities
        import io
        x = requests.get("https://www.hkex.com.hk/eng/services/trading/securities/securitieslists/ListOfSecurities.xlsx", headers=UA, timeout=60).content
        df = pd.read_excel(io.BytesIO(x), skiprows=2)
        df = df[((df["Category"] == "Equity") & df["Sub-Category"].astype(str).str.contains("Main Board")) | (df["Category"] == "Real Estate Investment Trusts")]
        for _, r in df.iterrows():
            out[str(int(r["Stock Code"])).zfill(4) + ".HK"] = str(r["Name of Securities"]).title()
        log("HK listed:", sum(1 for t in out if t.endswith(".HK")))
    except Exception as e:
        log("WARN HK listing failed", e)
    try:   # Japan: JPX listed companies (English)
        import io
        x = requests.get("https://www.jpx.co.jp/english/markets/statistics-equities/misc/tvdivq0000001vg2-att/data_e.xlsx", headers=UA, timeout=60).content
        df = pd.read_excel(io.BytesIO(x))
        sec = df["Section/Products"].astype(str)
        df = df[sec.str.contains("Prime|Standard|Growth|REIT") & ~sec.str.contains("Foreign|PRO")]
        for _, r in df.iterrows():
            out[str(r["Local Code"]).strip() + ".T"] = str(r["Name (English)"]).title()
        log("JP listed:", sum(1 for t in out if t.endswith(".T")))
    except Exception as e:
        log("WARN JP listing failed", e)
    try:   # China A-shares (Shanghai + Shenzhen), ranked by today's turnover
        n0 = len(out)
        host = None
        for h in ("https://push2.eastmoney.com", "https://82.push2.eastmoney.com", "http://push2.eastmoney.com", "http://80.push2.eastmoney.com"):
            try:
                requests.get(h + "/api/qt/clist/get", headers=UA, timeout=20, params={"pn": 1, "pz": 1, "fs": "m:1+t:2", "fields": "f12"}).json(); host = h; break
            except Exception:
                continue
        for page in range(1, 70 if host else 1):
            j = requests.get(host + "/api/qt/clist/get", headers=UA, timeout=30, params={
                "pn": page, "pz": 100, "po": 1, "np": 1, "fltt": 2, "invt": 2, "fid": "f6",
                "fs": "m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23", "fields": "f12,f14,f6"}).json()
            rows = ((j or {}).get("data") or {}).get("diff") or []
            if not rows:
                break
            for r in rows:
                c = str(r.get("f12", ""))
                sfx = ".SS" if c.startswith(("60", "68")) else ".SZ" if c.startswith(("00", "30")) else None
                if sfx and (r.get("f6") or 0) not in ("-",):
                    out[c + sfx] = r.get("f14") or c
            time.sleep(0.2)
        log("CN listed:", len(out) - n0)
    except Exception as e:
        log("WARN CN listing failed", e)
    if sum(1 for t in out if t.endswith((".SS", ".SZ"))) < 1000:   # backup: Sina's A-share list, by turnover
        try:
            n0 = len(out)
            for page in range(1, 60):
                rows = requests.get("https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData",
                                    headers={**UA, "Referer": "https://finance.sina.com.cn"}, timeout=30,
                                    params={"page": page, "num": 100, "sort": "amount", "asc": 0, "node": "hs_a"}).json()
                if not rows:
                    break
                for r in rows:
                    c = str(r.get("code", ""))
                    sfx = ".SS" if c.startswith(("60", "68")) else ".SZ" if c.startswith(("00", "30")) else None
                    if sfx:
                        out.setdefault(c + sfx, r.get("name") or c)
                time.sleep(0.3)
            log("CN listed (backup):", len(out) - n0)
        except Exception as e:
            log("WARN CN backup listing failed", e)
    if sum(1 for t in out if t.endswith((".SS", ".SZ"))) < 1000:   # last resort: probe every A-share code range on Yahoo (cached a week)
        out.update(cn_probe())
    try:   # Singapore: SGX securities feed
        P = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=UA, timeout=30).json()["data"]["prices"]
        for p in P:
            if p.get("nc") and p.get("type") in ("stocks", "reits", "businesstrusts"):
                out[p["nc"] + ".SI"] = p.get("n")
        log("SG listed:", sum(1 for t in out if t.endswith(".SI")))
    except Exception as e:
        log("WARN SG listing failed", e)
    return out


# ---------------------------------------------------------------- prices
def download_prices(tickers, period="5y"):
    """Adjusted close and volume panels (dates x tickers). Tickers already cached only fetch the last month and are
    merged in; new tickers get the full period. A full refresh happens weekly to pick up split/dividend adjustments."""
    import yfinance as yf
    path = os.path.join(CACHE, "ohlcv.pkl")
    tickers = list(dict.fromkeys(tickers))
    old = pd.read_pickle(path) if os.path.exists(path) else None
    fresh_week = old is not None and time.time() - os.path.getmtime(path + ".full") < 6 * 86400 if os.path.exists(path + ".full") else False
    if old is not None and fresh_week:
        have = set(old["close"].columns[old["close"].iloc[-40:].notna().any()])
        recent = [t for t in tickers if t in have]
        new = [t for t in tickers if t not in have]
        log(f"prices: {len(recent)} incremental, {len(new)} new")
        a = _dl(recent, "1mo") if recent else {}
        b = _dl(new, period) if new else {}
        out = {}
        for k in ("close", "volume", "open", "high", "low"):
            parts = [x[k] for x in (a, b) if x and k in x and not x[k].empty]
            upd = pd.concat(parts, axis=1) if parts else pd.DataFrame()
            upd = upd.loc[:, ~upd.columns.duplicated()]
            base = old[k].reindex(columns=sorted(set(old[k].columns) | set(upd.columns)))
            base = base.reindex(base.index.union(upd.index))
            base.update(upd)
            out[k] = base.loc[:, [c for c in base.columns if c in set(tickers)]].sort_index()
            cutoff = out[k].index.max() - pd.Timedelta(days=760)
            out[k] = out[k].loc[out[k].index >= cutoff]
        if len(out["close"].columns) > 10:
            pd.to_pickle(out, path)
        return out
    out = _dl(tickers, period)
    if len(out["close"].columns) > 10:
        pd.to_pickle(out, path)
        open(path + ".full", "w").write(str(time.time()))
    elif os.path.exists(path):
        log("WARN price download failed, using cached panel")
        out = pd.read_pickle(path)
    return out


def _dl(tickers, period, adjust=True):
    """adjust=False also returns 'adj' (dividend-adjusted) beside 'close' (split-adjusted only)."""
    import yfinance as yf
    closes, vols, opens, highs, lows, adjs = [], [], [], [], [], []
    for i in range(0, len(tickers), 80):
        chunk = tickers[i:i + 80]
        for attempt in range(3):
            try:
                df = yf.download(chunk, period=period, interval="1d", auto_adjust=adjust, group_by="ticker",
                                 threads=True, progress=False)
                break
            except Exception as e:
                log("retry chunk", i, e)
                time.sleep(5 * (attempt + 1))
        else:
            continue
        if not isinstance(df.columns, pd.MultiIndex):  # single ticker
            df.columns = pd.MultiIndex.from_product([[chunk[0]], df.columns])
        for lst, fld in ((closes, "Close"), (vols, "Volume"), (opens, "Open"), (highs, "High"), (lows, "Low")) + (() if adjust else ((adjs, "Adj Close"),)):
            if fld in df.columns.get_level_values(1):
                lst.append(df.xs(fld, axis=1, level=1, drop_level=True))
        if (i // 80) % 10 == 0:
            log(f"prices {i + len(chunk)}/{len(tickers)} ({period})")
    def cat(lst):
        if not lst:
            return pd.DataFrame()
        x = pd.concat(lst, axis=1)
        x.index = pd.to_datetime(x.index).tz_localize(None)
        return x.loc[:, ~x.columns.duplicated()].sort_index()
    return {k: cat(v) for k, v in (("close", closes), ("volume", vols), ("open", opens), ("high", highs), ("low", lows), ("adj", adjs))}


# ---------------------------------------------------------------- fundamentals
INFO_KEYS = [
    "longName", "shortName", "sector", "industry", "longBusinessSummary", "country", "website", "fullTimeEmployees",
    "currency", "financialCurrency", "dividendRate", "trailingAnnualDividendRate", "ebitda", "marketCap", "enterpriseValue", "trailingPE", "forwardPE", "pegRatio", "priceToBook",
    "priceToSalesTrailing12Months", "enterpriseToEbitda", "enterpriseToRevenue", "profitMargins", "grossMargins",
    "operatingMargins", "ebitdaMargins", "returnOnEquity", "returnOnAssets", "revenueGrowth", "earningsGrowth",
    "earningsQuarterlyGrowth", "debtToEquity", "currentRatio", "quickRatio", "totalCash", "totalDebt",
    "freeCashflow", "operatingCashflow", "totalRevenue", "netIncomeToCommon", "trailingEps", "forwardEps",
    "dividendYield", "trailingAnnualDividendYield", "payoutRatio", "beta", "targetMeanPrice", "targetHighPrice",
    "targetLowPrice", "recommendationMean", "recommendationKey", "numberOfAnalystOpinions", "fiftyTwoWeekHigh",
    "fiftyTwoWeekLow", "shortPercentOfFloat", "heldPercentInstitutions", "earningsTimestamp",
    "earningsTimestampStart", "exDividendDate", "bookValue", "sharesOutstanding", "averageVolume",
    "quoteType", "netExpenseRatio", "totalAssets", "yield", "category", "fundFamily", "navPrice", "ytdReturn",
    "threeYearAverageReturn", "fiveYearAverageReturn", "trailingThreeMonthReturns",
]

ROWS = {
    "revenue": ["Total Revenue", "Operating Revenue"],
    "cogs": ["Cost Of Revenue", "Reconciled Cost Of Revenue"],
    "gross": ["Gross Profit"],
    "opinc": ["Operating Income", "Total Operating Income As Reported"],
    "ebit": ["EBIT", "Operating Income"],
    "net": ["Net Income", "Net Income Common Stockholders"],
    "eps": ["Diluted EPS", "Basic EPS"],
    "rnd": ["Research And Development"],
    "sga": ["Selling General And Administration"],
    "interest": ["Interest Expense"],
    # balance sheet
    "assets": ["Total Assets"],
    "cur_assets": ["Current Assets"],
    "cur_liab": ["Current Liabilities"],
    "ltd": ["Long Term Debt", "Long Term Debt And Capital Lease Obligation"],
    "debt": ["Total Debt"],
    "cash": ["Cash And Cash Equivalents", "Cash Cash Equivalents And Short Term Investments"],
    "ppe": ["Net PPE"],
    "equity": ["Stockholders Equity", "Common Stock Equity"],
    "shares": ["Ordinary Shares Number", "Share Issued"],
    # cash flow
    "cfo": ["Operating Cash Flow", "Cash Flow From Continuing Operating Activities"],
    "capex": ["Capital Expenditure"],
    "fcf": ["Free Cash Flow"],
    "buyback": ["Repurchase Of Capital Stock"],
    "divpaid": ["Cash Dividends Paid", "Common Stock Dividend Paid"],
}


def _stmt(*dfs):
    """Merge income, balance and cash-flow statements into one record per period."""
    dfs = [d for d in dfs if d is not None and not getattr(d, "empty", True)]
    if not dfs:
        return []
    cols = sorted({pd.Timestamp(c) for d in dfs for c in d.columns}, reverse=True)[:5]
    out = []
    for col in cols:
        rec = {"period": str(col.date())}
        for k, names in ROWS.items():
            val = None
            for d in dfs:
                cmatch = [c for c in d.columns if pd.Timestamp(c) == col]
                if not cmatch:
                    continue
                for n in names:
                    if n in d.index:
                        v = d.loc[n, cmatch[0]]
                        if pd.notna(v):
                            val = float(v)
                            break
                if val is not None:
                    break
            rec[k] = val
        if rec.get("revenue") is not None or rec.get("assets") is not None:
            out.append(rec)
    return out[::-1]


def _news(tk):
    out = []
    try:
        for it in (tk.news or [])[:8]:
            c = it.get("content", it)
            title = c.get("title")
            if not title:
                continue
            prov = (c.get("provider") or {}).get("displayName") if isinstance(c.get("provider"), dict) else it.get("publisher")
            url = ((c.get("canonicalUrl") or {}).get("url") if isinstance(c.get("canonicalUrl"), dict) else None) or it.get("link")
            ts = c.get("pubDate") or c.get("displayTime")
            if not ts and it.get("providerPublishTime"):
                ts = datetime.fromtimestamp(it["providerPublishTime"], tz=timezone.utc).isoformat()
            img = None
            th = c.get("thumbnail") or {}
            if isinstance(th, dict):
                res = [r for r in (th.get("resolutions") or []) if isinstance(r, dict) and r.get("url")]
                res.sort(key=lambda r: abs((r.get("width") or 0) - 320))   # the size closest to a phone thumbnail
                img = (res[0]["url"] if res else None) or th.get("originalUrl")
            out.append({"title": title, "src": prov or "Yahoo Finance", "url": url, "ts": ts,
                        "summary": (c.get("summary") or "")[:700], "img": img if img and str(img).startswith("https://") else None})
    except Exception:
        pass
    return out


def fetch_one(t, need_fin, light=False):
    import yfinance as yf
    tk = yf.Ticker(t)
    rec = {"t": t}
    for attempt in range(4):
        try:
            info = tk.info or {}
            rec["info"] = {k: clean(info.get(k)) for k in INFO_KEYS if info.get(k) is not None}
            break
        except Exception as e:
            # Yahoo rate limits shared CI runners now and then: back off and retry
            time.sleep((30 if "rate" in str(e).lower() or "429" in str(e) else 3) * (attempt + 1))
    if need_fin:
        try:
            rec["annual"] = _stmt(tk.income_stmt, tk.balance_sheet, tk.cashflow)
        except Exception:
            pass
        try:
            rec["quarterly"] = _stmt(tk.quarterly_income_stmt, tk.quarterly_balance_sheet, tk.quarterly_cashflow)
        except Exception:
            pass
        try:
            d = tk.dividends
            if d is not None and len(d):
                d.index = pd.to_datetime(d.index).tz_localize(None)
                yr = d.groupby(d.index.year).sum().tail(6)
                rec["divs"] = [{"year": int(y), "amt": float(v)} for y, v in yr.items()]
        except Exception:
            pass
    if light:
        return rec
    try:
        ed = tk.get_earnings_dates(limit=12)
        if ed is not None and len(ed):
            ed = ed.reset_index()
            dcol = ed.columns[0]
            out = []
            for _, r in ed.iterrows():
                est, act = r.get("EPS Estimate"), r.get("Reported EPS")
                sur = r.get("Surprise(%)")
                out.append({"date": str(pd.Timestamp(r[dcol]).date()), "est": clean(est), "act": clean(act),
                            "surprise": clean(sur)})
            rec["earnings"] = out
    except Exception:
        pass
    try:
        rt = tk.recommendations
        if rt is not None and len(rt):
            rec["recs"] = [{k: (str(v) if k == "period" else int(v)) for k, v in r.items() if k in ("period", "strongBuy", "buy", "hold", "sell", "strongSell")}
                           for r in rt.to_dict("records")][:4]
    except Exception:
        pass
    rec["news"] = _news(tk)
    return rec


def fetch_fundamentals(tickers, workers=5, etfs=(), light=False, ttl_days=0, cap=None, fin_cap=None):
    """Deep tier (light=False): summary, news, earnings and analyst data every run, statements every few days.
    Long tail (light=True): summary only, refreshed when older than ttl_days, at most `cap` per run (stalest first);
    everything else is served from cache."""
    now = time.time()
    etfs = set(etfs)
    out = {}
    jobs = {}
    olds = {t: jload(os.path.join(CACHE, "fund", t + ".json"), {}) for t in tickers}
    todo = [t for t in tickers if not ttl_days or now - olds[t].get("info_ts", 0) > ttl_days * 86400]
    if cap is not None:
        todo = sorted(todo, key=lambda t: olds[t].get("info_ts", 0))[:cap]
    for t in tickers:
        if t not in todo:
            out[t] = olds[t]
    fin_left = [fin_cap if fin_cap is not None else 10 ** 9]
    with ThreadPoolExecutor(workers) as ex:
        for t in todo:
            path = os.path.join(CACHE, "fund", t + ".json")
            old = olds[t]
            need_fin = not light and t not in etfs and (now - old.get("fin_ts", 0) > 3 * 86400 or not old.get("annual"))
            if need_fin and not old.get("annual"):
                need_fin = fin_left[0] > 0
                fin_left[0] -= 1
            jobs[ex.submit(fetch_one, t, need_fin, light)] = (t, old, need_fin, path)
        done = 0
        for f in as_completed(jobs):
            t, old, need_fin, path = jobs[f]
            try:
                rec = f.result()
            except Exception as e:
                rec = {"t": t}
            merged = dict(old)
            if rec.get("info"):
                merged["info"] = rec["info"]
                merged["info_ts"] = now
            for k in ("annual", "quarterly", "divs", "earnings", "recs"):
                if rec.get(k):
                    merged[k] = rec[k]
            if need_fin and rec.get("annual"):
                merged["fin_ts"] = now
            if rec.get("news"):
                merged["news"] = rec["news"]
            jsave(path, merged)
            out[t] = merged
            done += 1
            if done % 50 == 0:
                log(f"fundamentals {done}/{len(tickers)}")
    # second, slower pass for tickers Yahoo refused (rate limits / "Invalid Crumb")
    missing = [t for t in todo if not (out.get(t) or {}).get("info", {}).get("marketCap") and t not in etfs][:400]
    stale = [t for t in missing if time.time() - (out.get(t) or {}).get("info_ts", 0) > 3600]
    log(f"retrying {len(missing)} tickers with missing summary data")
    import yfinance as yf
    for i, t in enumerate(missing):
        try:
            time.sleep(0.6)
            info = yf.Ticker(t).info or {}
            if info.get("marketCap") or info.get("trailingPE"):
                rec = out.setdefault(t, {})
                rec["info"] = {k: clean(info.get(k)) for k in INFO_KEYS if info.get(k) is not None}
                rec["info_ts"] = time.time()
                jsave(os.path.join(CACHE, "fund", t + ".json"), rec)
        except Exception as e:
            if "rate" in str(e).lower() or "429" in str(e) or "crumb" in str(e).lower():
                time.sleep(20)
    log("retry done; still missing:", sum(1 for t in missing if not (out.get(t) or {}).get("info", {}).get("marketCap")))
    return out


# ---------------------------------------------------------------- intraday bars and option chains
TZ = {".SI": "Asia/Singapore", ".T": "Asia/Tokyo", ".HK": "Asia/Hong_Kong", ".SS": "Asia/Shanghai", ".SZ": "Asia/Shanghai"}


def download_intraday(tickers):
    """5-minute bars for the last 5 sessions and hourly bars for the last month.
    Returns {ticker: {"m5": [[label, o, h, l, c, v]...], "h1": [...]}} with labels in the exchange's local time."""
    import yfinance as yf
    out = {}
    tickers = list(dict.fromkeys(tickers))
    for key, period, interval in (("m5", "5d", "5m"), ("h1", "1mo", "60m")):
        for i in range(0, len(tickers), 80):
            chunk = tickers[i:i + 80]
            df = None
            for attempt in range(3):
                try:
                    df = yf.download(chunk, period=period, interval=interval, auto_adjust=True, group_by="ticker",
                                     threads=True, progress=False, prepost=False)
                    break
                except Exception as e:
                    log("intraday retry", key, i, e)
                    time.sleep(5 * (attempt + 1))
            if df is None or df.empty:
                continue
            if not isinstance(df.columns, pd.MultiIndex):
                df.columns = pd.MultiIndex.from_product([[chunk[0]], df.columns])
            for t in chunk:
                if t not in df.columns.get_level_values(0):
                    continue
                x = df[t].dropna(subset=["Close"])
                if x.empty:
                    continue
                tz = next((z for suf, z in TZ.items() if t.endswith(suf)), "America/New_York")
                ix = x.index.tz_localize("UTC") if x.index.tz is None else x.index
                x = x.set_axis(ix.tz_convert(tz))     # batch downloads share one clock; show each market's own time
                rows = []
                for ts, r in x.iterrows():
                    rows.append([ts.strftime("%m-%d %H:%M"), *(round(float(r[c]), 4) for c in ("Open", "High", "Low", "Close")),
                                 int(r["Volume"]) if pd.notna(r["Volume"]) else 0])
                out.setdefault(t, {})[key] = rows
            log(f"intraday {key} {i + len(chunk)}/{len(tickers)}")
    return out


def option_chains(tickers, px, max_exp=4, width=0.25):
    """Listed option chains (Yahoo) for the nearest expiries, strikes within +/-25% of the price.
    Returns {ticker: {"asof": iso, "exp": [{"d": date, "calls": [[K, bid, ask, last, iv, oi, vol]...], "puts": [...]}]}}"""
    import yfinance as yf
    out = {}
    for n, t in enumerate(tickers):
        p = px.get(t)
        if not p:
            continue
        try:
            tk = yf.Ticker(t)
            exps = list(tk.options or [])
            if not exps:
                continue
            today = datetime.now(timezone.utc).date()
            gaps = [(e, (datetime.strptime(e, "%Y-%m-%d").date() - today).days) for e in exps]
            chosen = []
            for target in (2, 25, 55, 110):              # this week, ~1 month, ~2 months, ~4 months
                e = next((e for e, g in gaps if g >= target and e not in chosen), None)
                if e:
                    chosen.append(e)
            chosen = chosen[:max_exp]
            E = []
            for e in chosen:
                ch = tk.option_chain(e)
                def rows(df):
                    df = df[(df["strike"] >= p * (1 - width)) & (df["strike"] <= p * (1 + width))]
                    df = df.assign(_d=(df["strike"] - p).abs()).nsmallest(24, "_d").sort_values("strike")
                    return [[float(r.strike), _f(r.bid), _f(r.ask), _f(r.lastPrice), _f(r.impliedVolatility, 4),
                             int(r.openInterest) if pd.notna(r.openInterest) else 0, int(r.volume) if pd.notna(r.volume) else 0]
                            for r in df.itertuples()]
                E.append({"d": e, "calls": rows(ch.calls), "puts": rows(ch.puts)})
                time.sleep(0.15)
            if E:
                out[t] = {"asof": datetime.now(timezone.utc).isoformat(timespec="minutes"), "exp": E}
        except Exception as ex:
            errs = getattr(option_chains, "_errs", 0)
            if errs < 3:
                log("options error", t, str(ex)[:160])
            option_chains._errs = errs + 1
            if any(k in str(ex).lower() for k in ("rate", "429", "too many")):
                time.sleep(20)
        if (n + 1) % 25 == 0:
            log(f"options {n + 1}/{len(tickers)}")
    log(f"option chains: {len(out)}/{len(tickers)}")
    return out


def _f(v, nd=2):
    try:
        v = float(v)
        return round(v, nd) if math.isfinite(v) else None
    except Exception:
        return None
