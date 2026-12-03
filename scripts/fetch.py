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

    prev = jload(cache, {})
    if not ok and prev:
        # keep previous memberships for indices we failed to refresh
        for t, d in prev.items():
            if t not in uni:
                uni[t] = d
    jsave(cache, uni)
    return uni


# ---------------------------------------------------------------- prices
def download_prices(tickers, period="5y"):
    """Adjusted close and volume panels (dates x tickers)."""
    import yfinance as yf
    closes, vols, opens, highs, lows = [], [], [], [], []
    tickers = list(dict.fromkeys(tickers))
    for i in range(0, len(tickers), 80):
        chunk = tickers[i:i + 80]
        for attempt in range(3):
            try:
                df = yf.download(chunk, period=period, interval="1d", auto_adjust=True, group_by="ticker",
                                 threads=True, progress=False)
                break
            except Exception as e:
                log("retry chunk", i, e)
                time.sleep(5 * (attempt + 1))
        else:
            continue
        if not isinstance(df.columns, pd.MultiIndex):  # single ticker
            df.columns = pd.MultiIndex.from_product([[chunk[0]], df.columns])
        for lst, fld in ((closes, "Close"), (vols, "Volume"), (opens, "Open"), (highs, "High"), (lows, "Low")):
            lst.append(df.xs(fld, axis=1, level=1, drop_level=True))
        log(f"prices {i + len(chunk)}/{len(tickers)}")
    def cat(lst):
        if not lst:
            return pd.DataFrame()
        x = pd.concat(lst, axis=1)
        x.index = pd.to_datetime(x.index).tz_localize(None)
        return x.loc[:, ~x.columns.duplicated()].sort_index()
    out = {k: cat(v) for k, v in (("close", closes), ("volume", vols), ("open", opens), ("high", highs), ("low", lows))}
    path = os.path.join(CACHE, "ohlcv.pkl")
    if len(out["close"].columns) > 10:
        pd.to_pickle(out, path)
    elif os.path.exists(path):
        log("WARN price download failed, using cached panel")
        out = pd.read_pickle(path)
    return out


# ---------------------------------------------------------------- fundamentals
INFO_KEYS = [
    "longName", "shortName", "sector", "industry", "longBusinessSummary", "country", "website", "fullTimeEmployees",
    "currency", "marketCap", "enterpriseValue", "trailingPE", "forwardPE", "pegRatio", "priceToBook",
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
            out.append({"title": title, "src": prov or "Yahoo Finance", "url": url, "ts": ts,
                        "summary": (c.get("summary") or "")[:280]})
    except Exception:
        pass
    return out


def fetch_one(t, need_fin):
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


def fetch_fundamentals(tickers, workers=5, etfs=()):
    """info every run, financial statements every few days (cached). ETFs have no statements."""
    now = time.time()
    etfs = set(etfs)
    out = {}
    jobs = {}
    with ThreadPoolExecutor(workers) as ex:
        for t in tickers:
            path = os.path.join(CACHE, "fund", t + ".json")
            old = jload(path, {})
            need_fin = t not in etfs and (now - old.get("fin_ts", 0) > 3 * 86400 or not old.get("annual"))
            jobs[ex.submit(fetch_one, t, need_fin)] = (t, old, need_fin, path)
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
    missing = [t for t in tickers if not (out.get(t) or {}).get("info", {}).get("marketCap") and t not in etfs]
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
