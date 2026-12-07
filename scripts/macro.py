"""Economic data from official sources (FRED, run by the St. Louis Fed; it republishes BLS, BEA, the Fed, OECD and
University of Michigan figures). Every series keeps its source, its last observation date and when we fetched it.
Plus: how each US sector has reacted to changes in rates, oil and the dollar over the past 10 years."""
import io, time
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import requests

FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
# key, FRED id, name, region, how to show it, unit, what it means
SERIES = [
    ("us_cpi", "CPIAUCSL", "Inflation (CPI)", "US", "yoy", "%", "Consumer prices vs a year ago. The Fed aims for about 2%."),
    ("us_core", "CPILFESL", "Core inflation (ex food and energy)", "US", "yoy", "%", "The trend the Fed watches most closely."),
    ("us_ppi", "PPIFIS", "Producer prices (PPI)", "US", "yoy", "%", "Prices companies get for their goods; often leads CPI."),
    ("us_gdp", "A191RL1Q225SBEA", "GDP growth", "US", "level", "% a year", "Real economic growth, quarter on quarter, annualised."),
    ("us_unemp", "UNRATE", "Unemployment rate", "US", "level", "%", "Share of the labour force without a job."),
    ("us_payrolls", "PAYEMS", "Jobs added (non-farm payrolls)", "US", "diff", "k", "New jobs created last month, in thousands."),
    ("us_ffr", "DFF", "Fed funds rate", "US", "level", "%", "The Federal Reserve's policy interest rate."),
    ("us_sent", "UMCSENT", "Consumer sentiment (U. Michigan)", "US", "level", "index", "How confident households feel; long-run average about 85."),
    ("us_2s10s", "T10Y2Y", "Yield curve: 10-year minus 2-year", "US", "level", "%", "Below zero (inverted) has preceded most US recessions, with long and variable lags."),
    ("us_3m10y", "T10Y3M", "Yield curve: 10-year minus 3-month", "US", "level", "%", "The spread the New York Fed's recession model uses."),
    ("us_hy", "BAMLH0A0HYM2", "High-yield credit spread", "US", "level", "%", "Extra yield investors demand on junk bonds; jumps when markets are stressed."),
    ("sg_cpi", "SGPCPIALLMINMEI", "Inflation (CPI)", "Singapore", "yoy", "%", "Consumer prices vs a year ago (OECD series)."),
    ("sg_gdp", "NGDPRSAXDCSGQ", "GDP growth", "Singapore", "yoy", "%", "Real GDP vs the same quarter a year ago."),
    ("sg_unemp", "LRUN64TTSGQ156S", "Unemployment rate", "Singapore", "level", "%", "Share of the labour force without a job (OECD series)."),
    ("sg_3m", "IR3TIB01SGM156N", "3-month interbank rate", "Singapore", "level", "%", "Short-term SGD interest rate (OECD series)."),
    ("sg_10y", "IRLTLT01SGM156N", "10-year government bond yield", "Singapore", "level", "%", "Long-term SGD interest rate (OECD series)."),
]
CURVE = [("1M", "DGS1MO"), ("3M", "DGS3MO"), ("6M", "DGS6MO"), ("1Y", "DGS1"), ("2Y", "DGS2"), ("3Y", "DGS3"), ("5Y", "DGS5"),
         ("7Y", "DGS7"), ("10Y", "DGS10"), ("20Y", "DGS20"), ("30Y", "DGS30")]


def _fred(fid, log=print):
    for i in range(3):
        try:
            r = requests.get(FRED + fid, timeout=60, headers={"User-Agent": "InvestDesk research"})
            if r.status_code == 200 and r.text.startswith(("DATE", "observation_date")):
                df = pd.read_csv(io.StringIO(r.text))
                df.columns = ["date", "v"]
                df["date"] = pd.to_datetime(df["date"])
                df["v"] = pd.to_numeric(df["v"], errors="coerce")
                return df.dropna().set_index("date")["v"]
        except Exception as e:
            log("FRED", fid, repr(e)[:80])
        time.sleep(2 * (i + 1))
    return None


def fetch(log=print):
    now = datetime.now(timezone.utc).isoformat(timespec="minutes")
    out = {"fetched": now, "source": "FRED, Federal Reserve Bank of St. Louis", "series": [], "missing": []}
    for key, fid, name, reg, how, unit, why in SERIES:
        s = _fred(fid, log)
        if s is None or s.empty:
            out["missing"].append({"key": key, "name": name, "region": reg})
            continue
        freq = pd.infer_freq(s.index[-24:]) or ""
        per = 12 if freq.startswith("M") else 4 if freq.startswith("Q") else 252 if freq.startswith(("B", "D")) else 12
        if how == "yoy":
            v = (s / s.shift(per) - 1) * 100
        elif how == "diff":
            v = s.diff()
        else:
            v = s
        if per == 252:   # daily series: keep month-end points for the chart
            v = v.resample("ME").last()
            per = 12
        v = v.dropna()
        if v.empty:
            out["missing"].append({"key": key, "name": name, "region": reg})
            continue
        hist = v[v.index >= v.index[-1] - pd.DateOffset(years=10)]
        last, prev = float(v.iloc[-1]), float(v.iloc[-2]) if len(v) > 1 else None
        yago = v[v.index <= v.index[-1] - pd.DateOffset(months=12)]
        out["series"].append({
            "key": key, "fred": fid, "name": name, "region": reg, "unit": unit, "why": why,
            "last": round(last, 2), "date": str(v.index[-1].date()), "prev": round(prev, 2) if prev is not None else None,
            "year_ago": round(float(yago.iloc[-1]), 2) if len(yago) else None,
            "hist": [[str(d.date()), round(float(x), 2)] for d, x in hist.items()],
            "url": f"https://fred.stlouisfed.org/series/{fid}",
            "stale": (pd.Timestamp.now() - v.index[-1]).days > (120 if per == 12 else 200),
        })
    # yield curve now, 6 months ago and a year ago
    pts = {}
    for lab, fid in CURVE:
        s = _fred(fid, log)
        if s is not None and not s.empty:
            pts[lab] = s
    if pts:
        last = max(s.index[-1] for s in pts.values())
        curve = {}
        for tag, back in (("now", 0), ("6m_ago", 6), ("1y_ago", 12)):
            d = last - pd.DateOffset(months=back)
            curve[tag] = [[lab, round(float(pts[lab][:d].iloc[-1]), 2) if len(pts[lab][:d]) else None] for lab, _ in CURVE if lab in pts]
        out["curve"] = {"date": str(last.date()), **curve, "url": "https://fred.stlouisfed.org/series/DGS10"}
    log(f"macro: {len(out['series'])} series, {len(out['missing'])} missing, curve {'ok' if pts else 'missing'}")
    return out


def sector_sensitivity(close, sectors, log=print):
    """Monthly regressions over 10 years: each sector ETF's return vs the market, on changes in the 10-year yield,
    oil and the dollar. Shown as 'a 1-point rise in the 10-year yield went with X% for this sector, beyond the market'."""
    need = ["^TNX", "CL=F", "DX-Y.NYB", "^GSPC"]
    if any(n not in close.columns for n in need):
        return []
    m = close.resample("ME").last()
    m = m[m.index >= m.index[-1] - pd.DateOffset(years=10)]
    X = pd.DataFrame({"rate": m["^TNX"].diff(), "oil": m["CL=F"].pct_change(fill_method=None), "usd": m["DX-Y.NYB"].pct_change(fill_method=None)})
    mkt = m["^GSPC"].pct_change(fill_method=None)
    out = []
    for sym, name in sectors:
        if sym not in m.columns:
            continue
        y = m[sym].pct_change(fill_method=None) - mkt
        D = pd.concat([y.rename("y"), X], axis=1).dropna()
        if len(D) < 36:
            continue
        A = np.column_stack([np.ones(len(D)), D[["rate", "oil", "usd"]].values])
        b, *_ = np.linalg.lstsq(A, D["y"].values, rcond=None)
        res = D["y"].values - A @ b
        se = np.sqrt(np.diag(np.linalg.inv(A.T @ A)) * res.var(ddof=4))
        t = b / se
        out.append({"sym": sym, "name": name, "months": int(len(D)),
                    "rate": round(float(b[1]) * 100, 2), "rate_t": round(float(t[1]), 1),
                    "oil": round(float(b[2]) * 10, 2), "oil_t": round(float(t[2]), 1),
                    "usd": round(float(b[3]) * 5, 2), "usd_t": round(float(t[3]), 1)})
    log("sector sensitivity for", len(out), "sectors")
    return out
