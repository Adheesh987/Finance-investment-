"""Point-in-time fundamental features.

History (for training and testing): US company filings from the SEC's free XBRL "frames" API.
Each annual figure is only used from 120 days after the fiscal year ended, so the model never
sees numbers before the market could have. Live (for scoring today): the same ratios computed
from each company's latest annual statements (any market).
"""
import json, os, re, time
import numpy as np
import pandas as pd
import requests

UA = {"User-Agent": "InvestDesk research madugulaadheesh@gmail.com", "Accept-Encoding": "gzip, deflate"}
LAG_DAYS = 120
FLOW = {  # annual duration frames (CY{year}); first tag that a company reports wins
    "rev": [("Revenues", "USD"), ("RevenueFromContractWithCustomerExcludingAssessedTax", "USD"), ("SalesRevenueNet", "USD"),
            ("RevenueFromContractWithCustomerIncludingAssessedTax", "USD")],
    "cogs": [("CostOfRevenue", "USD"), ("CostOfGoodsAndServicesSold", "USD"), ("CostOfGoodsSold", "USD")],
    "gross": [("GrossProfit", "USD")],
    "net": [("NetIncomeLoss", "USD")],
    "cfo": [("NetCashProvidedByUsedInOperatingActivities", "USD")],
    "opinc": [("OperatingIncomeLoss", "USD")],
    "eps": [("EarningsPerShareDiluted", "USD-per-shares"), ("EarningsPerShareBasic", "USD-per-shares")],
    "shares": [("WeightedAverageNumberOfDilutedSharesOutstanding", "shares"), ("WeightedAverageNumberOfSharesOutstandingBasic", "shares")],
}
INSTANT = {  # instant frames at calendar year end (CY{year}Q4I)
    "assets": [("Assets", "USD")],
    "equity": [("StockholdersEquity", "USD"), ("StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "USD")],
}


def _get(url, tries=4):
    for i in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=60)
            if r.status_code == 404:
                return None
            if r.status_code == 200:
                return r.json()
            time.sleep(2 * (i + 1))
        except Exception:
            time.sleep(2 * (i + 1))
    return None


def sec_history(cache, years=range(2009, 2027), log=print):
    """One row per (cik, fiscal period end) with raw annual figures, built from SEC frames. Cached on disk."""
    os.makedirs(cache, exist_ok=True)
    out = {}
    for fld, tags in {**FLOW, **INSTANT}.items():
        inst = fld in INSTANT
        for y in years:
            per = f"CY{y}Q4I" if inst else f"CY{y}"
            for tag, unit in tags:
                fn = os.path.join(cache, f"{tag}_{unit}_{per}.json")
                if os.path.exists(fn) and (y < time.gmtime().tm_year - 1 or time.time() - os.path.getmtime(fn) < 7 * 86400):
                    j = json.load(open(fn))
                else:
                    j = _get(f"https://data.sec.gov/api/xbrl/frames/us-gaap/{tag}/{unit}/{per}.json")
                    json.dump(j or {"data": []}, open(fn, "w"))
                    time.sleep(0.12)   # SEC asks for at most 10 requests a second
                for r in (j or {}).get("data", []):
                    key = (int(r["cik"]), y)
                    rec = out.setdefault(key, {"cik": int(r["cik"]), "fy": y})
                    if rec.get(fld) is None:
                        rec[fld] = float(r["val"])
                        if not inst:
                            rec["end"] = r.get("end")
                        else:
                            rec.setdefault("end_i", r.get("end"))
    df = pd.DataFrame(out.values())
    if df.empty:
        return df
    df["end"] = pd.to_datetime(df["end"].fillna(df.get("end_i")), errors="coerce")
    df = df.dropna(subset=["end"])
    df["avail"] = df["end"] + pd.Timedelta(days=LAG_DAYS)
    log("SEC fundamentals:", len(df), "company-years,", df["cik"].nunique(), "companies")
    return df.sort_values(["cik", "fy"])


def ticker_cik(cache):
    fn = os.path.join(cache, "company_tickers.json")
    if not os.path.exists(fn) or time.time() - os.path.getmtime(fn) > 7 * 86400:
        j = _get("https://www.sec.gov/files/company_tickers.json")
        if j:
            json.dump(j, open(fn, "w"))
    j = json.load(open(fn)) if os.path.exists(fn) else {}
    return {re.sub(r"[^A-Z0-9]", "", v["ticker"].upper()): int(v["cik_str"]) for v in j.values()}


def sic_groups(cache, ciks, log=print):
    """2-digit SIC industry group per CIK (from SEC submissions), cached."""
    fn = os.path.join(cache, "sic.json")
    got = json.load(open(fn)) if os.path.exists(fn) else {}
    todo = [c for c in ciks if str(c) not in got]
    for i, c in enumerate(todo):
        j = _get(f"https://data.sec.gov/submissions/CIK{c:010d}.json")
        got[str(c)] = (str(j.get("sic") or "")[:2] or None) if j else None
        time.sleep(0.12)
        if i % 200 == 199:
            json.dump(got, open(fn, "w"))
    json.dump(got, open(fn, "w"))
    log("SIC groups for", sum(1 for v in got.values() if v), "companies")
    return got


def ratios(cur, prev, price):
    """Fundamental ratios from the latest and previous annual figures. All inputs plain dicts; None-safe."""
    g = lambda d, k: (d or {}).get(k) if (d or {}).get(k) is not None and np.isfinite((d or {}).get(k)) else None
    A, Ap = g(cur, "assets"), g(prev, "assets")
    rev, revp = g(cur, "rev"), g(prev, "rev")
    gross = g(cur, "gross")
    if gross is None and rev is not None and g(cur, "cogs") is not None:
        gross = rev - g(cur, "cogs")
    grossp = g(prev, "gross")
    if grossp is None and revp is not None and g(prev, "cogs") is not None:
        grossp = revp - g(prev, "cogs")
    ni, cfo, op, eps, sh, eq = g(cur, "net"), g(cur, "cfo"), g(cur, "opinc"), g(cur, "eps"), g(cur, "shares"), g(cur, "equity")
    div = lambda a, b: a / b if a is not None and b not in (None, 0) else None
    out = {
        "gpa": div(gross, A), "roa": div(ni, A), "cfoa": div(cfo, A),
        "acc": div(ni - cfo, A) if ni is not None and cfo is not None else None,
        "ag": div(A, Ap) - 1 if div(A, Ap) is not None else None,
        "sg": div(rev, revp) - 1 if div(rev, revp) is not None and revp > 0 else None,
        "ep": div(eps, price), "bm": div(div(eq, sh), price), "sp": div(div(rev, sh), price),
        "opm": div(op, rev) if rev and rev > 0 else None,
        "dgm": (div(gross, rev) - div(grossp, revp)) if None not in (div(gross, rev), div(grossp, revp)) and rev > 0 and revp > 0 else None,
    }
    for k, v in out.items():   # clip absurd values from bad data
        if price == 1.0 and k in ("ep", "bm", "sp"):
            continue
        if v is not None and (not np.isfinite(v) or abs(v) > 50):
            out[k] = None
    return out


def fund_frames(sec, tick2cik, raw_close, dates):
    """dict feature -> DataFrame(dates x tickers): ratios from the latest filing available on each date.
    Non-price ratios are computed once per filing; price ratios use per-share values / that date's raw price."""
    from features import FUND_FEATS
    dates = pd.DatetimeIndex(dates)
    res = {k: np.full((len(dates), len(raw_close.columns)), np.nan, dtype="float32") for k in FUND_FEATS}
    if sec is None or sec.empty:
        return {k: pd.DataFrame(v, index=dates, columns=raw_close.columns) for k, v in res.items()}
    rc = raw_close.reindex(dates).values
    by = {c: g.sort_values("avail").to_dict("records") for c, g in sec.groupby("cik")}
    dn = dates.values.astype("datetime64[ns]")
    for j, t in enumerate(raw_close.columns):
        L = by.get(tick2cik.get(re.sub(r"[^A-Z0-9]", "", str(t).upper())))
        if not L:
            continue
        recs = []
        for i, cur in enumerate(L):
            prev = next((r for r in L[:i][::-1] if r["fy"] < cur["fy"]), None)
            R = ratios(cur, prev, 1.0)   # price 1 -> ep/bm/sp hold per-share values
            recs.append(R)
        av = np.array([np.datetime64(r["avail"]) for r in L], dtype="datetime64[ns]")
        ix = np.searchsorted(av, dn, side="right") - 1
        stale = np.zeros(len(dn), bool)
        ok = ix >= 0
        stale[ok] = (dn[ok] - av[ix[ok]]) > np.timedelta64(550, "D")
        ok &= ~stale
        px = rc[:, j]
        for k in FUND_FEATS:
            vals = np.array([np.nan if r.get(k) is None else r[k] for r in recs], dtype="float64")
            col = np.where(ok, vals[np.clip(ix, 0, None)], np.nan)
            if k in ("ep", "bm", "sp"):
                col = np.where(px > 0, col / px, np.nan)
                col = np.where(np.abs(col) < 50, col, np.nan)
            res[k][:, j] = col
    return {k: pd.DataFrame(v, index=dates, columns=raw_close.columns) for k, v in res.items()}


def live_ratios(funds, prices):
    """Same ratios for today's universe from yfinance annual statements (any market). funds: ticker -> record.
    Price-based ratios use Yahoo's own P/E, P/B and P/S so the price and the accounts are in the same currency."""
    rows = {}
    for t, f in funds.items():
        A = (f or {}).get("annual") or []
        m = lambda r: {"rev": r.get("revenue"), "cogs": r.get("cogs"), "gross": r.get("gross"), "net": r.get("net"), "cfo": r.get("cfo"),
                       "opinc": r.get("opinc"), "eps": r.get("eps"), "shares": r.get("shares"), "assets": r.get("assets"), "equity": r.get("equity")}
        cur = m(A[-1]) if A else {}
        prev = m(A[-2]) if len(A) > 1 else None
        R = ratios(cur, prev, prices.get(t))
        info = (f or {}).get("info") or {}
        inv = lambda k: (1 / float(info[k])) if isinstance(info.get(k), (int, float)) and info.get(k) not in (0, None) and np.isfinite(info[k]) else None
        for k, ik in (("ep", "trailingPE"), ("bm", "priceToBook"), ("sp", "priceToSalesTrailing12Months")):
            v = inv(ik)
            if v is not None and abs(v) < 50:
                R[k] = v
        if any(v is not None for v in R.values()):
            rows[t] = R
    return pd.DataFrame.from_dict(rows, orient="index")
