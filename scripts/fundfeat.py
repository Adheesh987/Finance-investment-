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
    "div": [("PaymentsOfDividendsCommonStock", "USD"), ("PaymentsOfDividends", "USD")],
    "buyback": [("PaymentsForRepurchaseOfCommonStock", "USD")],
    "intexp": [("InterestExpense", "USD"), ("InterestExpenseNonoperating", "USD"), ("InterestExpenseDebt", "USD")],
    "da": [("DepreciationDepletionAndAmortization", "USD"), ("DepreciationAndAmortization", "USD"), ("DepreciationAmortizationAndAccretionNet", "USD")],
}
INSTANT = {  # instant frames at calendar year end (CY{year}Q4I)
    "assets": [("Assets", "USD")],
    "equity": [("StockholdersEquity", "USD"), ("StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "USD")],
    "cur_assets": [("AssetsCurrent", "USD")],
    "cur_liab": [("LiabilitiesCurrent", "USD")],
    "cash": [("CashAndCashEquivalentsAtCarryingValue", "USD"), ("CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents", "USD")],
    "ltd": [("LongTermDebtNoncurrent", "USD"), ("LongTermDebt", "USD")],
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


PRICE_KEYS = {"ep": "_eps", "bm": "_bps", "sp": "_sps", "dy": "_dps", "byy": "_bbps"}


def base_ratios(cur, prev):
    """Price-free ratios plus per-share amounts (keys starting with _) from the latest and previous annual figures."""
    def g(d, k):
        v = (d or {}).get(k)
        return float(v) if v is not None and np.isfinite(v) else None
    div = lambda x, y: x / y if x is not None and y not in (None, 0) else None
    A, Ap = g(cur, "assets"), g(prev, "assets")
    rev, revp = g(cur, "rev"), g(prev, "rev")
    gross = g(cur, "gross")
    if gross is None and rev is not None and g(cur, "cogs") is not None:
        gross = rev - g(cur, "cogs")
    grossp = g(prev, "gross")
    if grossp is None and revp is not None and g(prev, "cogs") is not None:
        grossp = revp - g(prev, "cogs")
    ni, cfo, op, eps, sh, eq = g(cur, "net"), g(cur, "cfo"), g(cur, "opinc"), g(cur, "eps"), g(cur, "shares"), g(cur, "equity")
    shp = g(prev, "shares")
    dv, bb, ie, da = g(cur, "div"), g(cur, "buyback"), g(cur, "intexp"), g(cur, "da")
    dv = abs(dv) if dv is not None else None
    bb = abs(bb) if bb is not None else None
    gm, gmp = div(gross, rev), div(grossp, revp)
    out = {
        "gpa": div(gross, A), "roa": div(ni, A), "cfoa": div(cfo, A),
        "acc": div(ni - cfo, A) if ni is not None and cfo is not None else None,
        "ag": div(A, Ap) - 1 if div(A, Ap) is not None else None,
        "sg": div(rev, revp) - 1 if div(rev, revp) is not None and revp > 0 else None,
        "opm": div(op, rev) if rev and rev > 0 else None,
        "dgm": gm - gmp if gm is not None and gmp is not None and rev > 0 and revp > 0 else None,
        # added Dec 2026 (second round): income, balance-sheet strength and capital return
        "payout": min(div(dv, ni), 3.0) if dv is not None and ni and ni > 0 else (0.0 if dv == 0 else None),
        "roe": div(ni, eq) if eq and eq > 0 else None,
        "lev": 1 - div(eq, A) if div(eq, A) is not None else None,
        "cr": div(g(cur, "cur_assets"), g(cur, "cur_liab")),
        "icov": float(np.clip(div(op, ie), -50, 100)) if div(op, ie) is not None and ie > 0 else (100.0 if op and op > 0 and ie == 0 else None),
        "shchg": div(sh, shp) - 1 if div(sh, shp) is not None else None,
        "_eps": eps if eps is not None else div(ni, sh), "_bps": div(eq, sh), "_sps": div(rev, sh),
        "_dps": div(dv, sh) if dv is not None else None, "_bbps": div(bb, sh) if bb is not None else None,
        "_ebitda": (op + (da or 0)) if op is not None else None,
        "_netdebt": (g(cur, "ltd") or 0) - (g(cur, "cash") or 0), "_sh": sh,
    }
    for k, v in list(out.items()):   # absurd values come from bad data
        if not k.startswith("_") and v is not None and (not np.isfinite(v) or abs(v) > 50 and k != "icov"):
            out[k] = None
    return out


def price_ratios(B, price):
    """ep, bm, sp, dividend yield, buyback yield and EBITDA / enterprise value at a given price."""
    out = {}
    for k, ps in PRICE_KEYS.items():
        v = B.get(ps)
        out[k] = v / price if v is not None and price and price > 0 and abs(v / price) < 50 else None
    sh, eb = B.get("_sh"), B.get("_ebitda")
    ev = sh * price + (B.get("_netdebt") or 0) if sh and price and price > 0 else None
    out["eev"] = eb / ev if eb is not None and ev and ev > 0 and abs(eb / ev) < 5 else None
    return out


def ratios(cur, prev, price):
    """All features for one company at one price."""
    B = base_ratios(cur, prev)
    R = {k: v for k, v in B.items() if not k.startswith("_")}
    R.update(price_ratios(B, price))
    return R


def fund_frames(sec, tick2cik, raw_close, dates, feats=None):
    """dict feature -> DataFrame(dates x tickers): ratios from the latest filing available on each date."""
    from features import FUND_ALL
    feats = feats or FUND_ALL
    dates = pd.DatetimeIndex(dates)
    res = {k: np.full((len(dates), len(raw_close.columns)), np.nan, dtype="float32") for k in feats}
    if sec is not None and not sec.empty:
        rc = raw_close.reindex(dates).values
        by = {c: g.sort_values("avail").to_dict("records") for c, g in sec.groupby("cik")}
        dn = dates.values.astype("datetime64[ns]")
        for j, t in enumerate(raw_close.columns):
            L = by.get(tick2cik.get(re.sub(r"[^A-Z0-9]", "", str(t).upper())))
            if not L:
                continue
            Bs = []
            for i, cur in enumerate(L):
                prev = next((r for r in L[:i][::-1] if r["fy"] < cur["fy"]), None)
                Bs.append(base_ratios(cur, prev))
            av = np.array([np.datetime64(r["avail"]) for r in L], dtype="datetime64[ns]")
            ix = np.searchsorted(av, dn, side="right") - 1
            ok = ix >= 0
            ok[ok] &= (dn[ok] - av[ix[ok]]) <= np.timedelta64(550, "D")   # stale: company stopped filing
            px = rc[:, j]
            ixc = np.clip(ix, 0, None)
            col = lambda key: np.array([np.nan if b.get(key) is None else b[key] for b in Bs], dtype="float64")[ixc]
            for k in feats:
                if k in PRICE_KEYS:
                    v = np.where(px > 0, col(PRICE_KEYS[k]) / px, np.nan)
                    v = np.where(np.abs(v) < 50, v, np.nan)
                elif k == "eev":
                    ev = col("_sh") * px + np.nan_to_num(col("_netdebt"))
                    v = np.where(ev > 0, col("_ebitda") / ev, np.nan)
                    v = np.where(np.abs(v) < 5, v, np.nan)
                else:
                    v = col(k)
                res[k][:, j] = np.where(ok, v, np.nan)
    return {k: pd.DataFrame(v, index=dates, columns=raw_close.columns) for k, v in res.items()}


def live_ratios(funds, prices):
    """Same ratios for today's universe from Yahoo annual statements (any market). funds: ticker -> record.
    Where Yahoo gives a ratio directly (P/E, P/B, P/S, dividend yield, payout, ROE, EV/EBITDA) it wins, so price and
    accounts are always in the same currency."""
    rows = {}
    m = lambda r: {"rev": r.get("revenue"), "cogs": r.get("cogs"), "gross": r.get("gross"), "net": r.get("net"), "cfo": r.get("cfo"),
                   "opinc": r.get("opinc"), "eps": r.get("eps"), "shares": r.get("shares"), "assets": r.get("assets"),
                   "equity": r.get("equity"), "div": r.get("divpaid"), "buyback": r.get("buyback"), "intexp": r.get("interest"),
                   "cur_assets": r.get("cur_assets"), "cur_liab": r.get("cur_liab"), "cash": r.get("cash"), "ltd": r.get("ltd")}
    for t, f in funds.items():
        A = (f or {}).get("annual") or []
        cur = m(A[-1]) if A else {}
        prev = m(A[-2]) if len(A) > 1 else None
        B = base_ratios(cur, prev)
        R = {k: v for k, v in B.items() if not k.startswith("_")}
        R.update({k: None for k in list(PRICE_KEYS) + ["eev"]})
        info = (f or {}).get("info") or {}
        def num(k):
            v = info.get(k)
            return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and np.isfinite(v) else None
        inv = lambda k: 1 / num(k) if num(k) not in (None, 0) else None
        for k, v in (("ep", inv("trailingPE")), ("bm", inv("priceToBook")), ("sp", inv("priceToSalesTrailing12Months")),
                     ("eev", inv("enterpriseToEbitda")), ("dy", num("trailingAnnualDividendYield")),
                     ("payout", num("payoutRatio")), ("roe", num("returnOnEquity"))):
            if v is not None and abs(v) < 50:
                R[k] = v
        if R.get("dy") is None and num("dividendYield") is not None:   # newer Yahoo gives this in percent
            R["dy"] = num("dividendYield") / 100
        if R.get("dy") is None and info.get("marketCap"):
            R["dy"] = 0.0 if B.get("_dps") in (None, 0) else None
        mc = num("marketCap")
        if B.get("_sh") and B.get("_bbps") is not None and mc:
            R["byy"] = B["_bbps"] * B["_sh"] / mc
        if any(v is not None for v in R.values()):
            rows[t] = R
    return pd.DataFrame.from_dict(rows, orient="index").apply(pd.to_numeric, errors="coerce")
