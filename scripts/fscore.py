"""Fundamental scoring: value, quality (QMJ-style), growth, Piotroski F-score,
Greenblatt magic formula, analyst view, income and blue-chip screens.

Scores are sector-relative percentiles (0-100) so a bank is compared with banks.
"""
import numpy as np
import pandas as pd


def _num(v):
    """Coerce Yahoo values (sometimes strings like '1.2%' or 'Infinity') to a finite float or None."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, str):
        v = v.strip().replace(",", "")
        pct = v.endswith("%")
        try:
            v = float(v.rstrip("%")) / (100 if pct else 1)
        except ValueError:
            return None
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return v if np.isfinite(v) else None


def _g(d, k):
    return _num(d.get(k))


TEXT_KEYS = {"longName", "shortName", "sector", "industry", "longBusinessSummary", "country", "website", "currency",
             "recommendationKey", "quoteType", "category", "fundFamily"}


def piotroski(annual):
    """9-point F-score from the two latest annual statements. Returns (score, details) or (None, [])."""
    if not annual or len(annual) < 2:
        return None, []
    a, b = annual[-1], annual[-2]
    det = []

    def ok(name, cond, why):
        if cond is None:
            return 0
        det.append({"test": name, "pass": bool(cond), "why": why})
        return int(bool(cond))

    def div(x, y):
        return None if x is None or y in (None, 0) else x / y
    roa_a, roa_b = div(a.get("net"), a.get("assets")), div(b.get("net"), b.get("assets"))
    s = 0
    s += ok("Profitable", None if roa_a is None else roa_a > 0, "Net income is positive")
    s += ok("Cash generative", None if a.get("cfo") is None else a["cfo"] > 0, "Operating cash flow is positive")
    s += ok("Improving ROA", None if None in (roa_a, roa_b) else roa_a > roa_b, "Return on assets rose vs last year")
    s += ok("Earnings backed by cash", None if None in (a.get("cfo"), a.get("net")) else a["cfo"] > a["net"], "Cash flow exceeds accounting profit")
    lev_a, lev_b = div(a.get("ltd") or 0, a.get("assets")), div(b.get("ltd") or 0, b.get("assets"))
    s += ok("Less debt", None if None in (lev_a, lev_b) else lev_a <= lev_b, "Long-term debt / assets fell or stayed flat")
    cr_a, cr_b = div(a.get("cur_assets"), a.get("cur_liab")), div(b.get("cur_assets"), b.get("cur_liab"))
    s += ok("Better liquidity", None if None in (cr_a, cr_b) else cr_a > cr_b, "Current ratio improved")
    s += ok("No dilution", None if None in (a.get("shares"), b.get("shares")) else a["shares"] <= b["shares"] * 1.005, "Did not issue new shares")
    gm_a, gm_b = div(a.get("gross"), a.get("revenue")), div(b.get("gross"), b.get("revenue"))
    s += ok("Better margins", None if None in (gm_a, gm_b) else gm_a > gm_b, "Gross margin improved")
    at_a, at_b = div(a.get("revenue"), a.get("assets")), div(b.get("revenue"), b.get("assets"))
    s += ok("Using assets better", None if None in (at_a, at_b) else at_a > at_b, "Asset turnover improved")
    if len(det) < 6:
        return None, det
    return int(round(s * 9 / len(det))), det


def raw_metrics(t, rec, last_px):
    info = {k: (_num(v) if not isinstance(v, str) or k not in TEXT_KEYS else v) for k, v in (rec.get("info", {}) or {}).items()}
    ann = rec.get("annual") or []
    a = ann[-1] if ann else {}
    mcap = _g(info, "marketCap")
    ev = _g(info, "enterpriseValue") or mcap
    pe, fpe = _g(info, "trailingPE"), _g(info, "forwardPE")
    m = {
        "ey": 1 / pe if pe and pe > 0 else (-0.05 if _g(info, "trailingEps") and info["trailingEps"] < 0 else None),
        "fey": 1 / fpe if fpe and fpe > 0 else None,
        "fcfy": (_g(info, "freeCashflow") or a.get("fcf")) / mcap if mcap and (_g(info, "freeCashflow") or a.get("fcf")) else None,
        "bm": 1 / info["priceToBook"] if _g(info, "priceToBook") and info["priceToBook"] > 0 else None,
        "sp": 1 / info["priceToSalesTrailing12Months"] if _g(info, "priceToSalesTrailing12Months") else None,
        "ebit_ev": (a.get("ebit") / ev) if a.get("ebit") and ev else None,
        "roe": _g(info, "returnOnEquity"), "roa": _g(info, "returnOnAssets"),
        "gm": _g(info, "grossMargins"), "om": _g(info, "operatingMargins"), "pm": _g(info, "profitMargins"),
        "gpa": (a.get("gross") / a["assets"]) if a.get("gross") and a.get("assets") else None,  # Novy-Marx gross profitability
        "lev": -(info["debtToEquity"]) if _g(info, "debtToEquity") is not None else None,
        "cur": _g(info, "currentRatio"),
        "rev_g": _g(info, "revenueGrowth"), "eps_g": _g(info, "earningsGrowth"),
        "upside": (info["targetMeanPrice"] / last_px - 1) if _g(info, "targetMeanPrice") and last_px else None,
        "rec": -(info["recommendationMean"]) if _g(info, "recommendationMean") else None,
        "dy": (_g(info, "trailingAnnualDividendYield") if _g(info, "trailingAnnualDividendYield")
               else (info["dividendYield"] / 100 if _g(info, "dividendYield") is not None
                     else _g(info, "yield"))),
        "mcap": mcap,
    }
    if m["dy"] is not None and m["dy"] > 0.3:  # guard against unit mix-ups (yields above 30% are not real)
        m["dy"] = m["dy"] / 100
    # Greenblatt return on capital = EBIT / (net fixed assets + working capital)
    if a.get("ebit") and a.get("ppe") is not None and a.get("cur_assets") is not None and a.get("cur_liab") is not None:
        cap = a["ppe"] + a["cur_assets"] - a["cur_liab"] - (a.get("cash") or 0)
        m["roc"] = a["ebit"] / cap if cap and cap > 0 else None
    else:
        m["roc"] = None
    # multi-year revenue growth (CAGR over available annuals)
    revs = [x.get("revenue") for x in ann if x.get("revenue")]
    m["rev_cagr"] = (revs[-1] / revs[0]) ** (1 / (len(revs) - 1)) - 1 if len(revs) >= 3 and revs[0] > 0 else None
    fs, det = piotroski(ann)
    m["fscore"], m["fdet"] = fs, det
    return m


def pct_rank(df, col, by):
    """Percentile within group, falling back to the whole universe for small groups."""
    s = df[col].astype(float)
    glob = s.rank(pct=True)
    grp = df.groupby(by)[col].rank(pct=True)
    n = df.groupby(by)[col].transform("count")
    return (grp.where(n >= 8, glob) * 100)


def score_all(metrics, sectors):
    """metrics: dict ticker -> raw metric dict; sectors: dict ticker -> sector. Returns DataFrame of sub-scores."""
    df = pd.DataFrame({t: {k: v for k, v in m.items() if k != "fdet"} for t, m in metrics.items()}).T
    df["sector"] = pd.Series(sectors).reindex(df.index).fillna("Other")
    for c in df.columns:
        if c != "sector":
            df[c] = pd.to_numeric(df[c], errors="coerce")
    R = pd.DataFrame(index=df.index)
    for c in ["ey", "fey", "fcfy", "bm", "sp", "ebit_ev", "roe", "roa", "gm", "om", "pm", "gpa", "lev", "cur",
              "rev_g", "eps_g", "rev_cagr", "upside", "rec", "dy", "roc"]:
        R[c] = pct_rank(df, c, "sector")

    def avg(cols):
        return R[cols].mean(axis=1, skipna=True)
    out = pd.DataFrame(index=df.index)
    out["value"] = avg(["ey", "fey", "fcfy", "bm", "ebit_ev"])
    out["quality"] = avg(["roe", "gpa", "om", "pm", "lev", "cur"])
    fs = df["fscore"]
    out.loc[fs.notna(), "quality"] = 0.75 * out["quality"] + 0.25 * (fs * 100 / 9)
    out["growth"] = avg(["rev_g", "eps_g", "rev_cagr"])
    out["analyst"] = avg(["upside", "rec"])
    out["income"] = R["dy"].where(df["dy"].fillna(0) > 0, 0)
    # Greenblatt magic formula rank across the whole universe (excludes financials/utilities as in the book)
    mf_ok = ~df["sector"].str.contains("Financ|Utilit|Real Estate", case=False, na=False) & df["ey"].gt(0) & df["roc"].notna()
    mf = (df.loc[mf_ok, "ebit_ev"].rank(ascending=False) + df.loc[mf_ok, "roc"].rank(ascending=False))
    out["magic_rank"] = mf.rank()
    out["fscore"] = fs
    out["dy"] = df["dy"]
    out["mcap"] = df["mcap"]
    out["fundamental"] = (0.35 * out["value"].fillna(50) + 0.40 * out["quality"].fillna(50) + 0.25 * out["growth"].fillna(50))
    return out, df
