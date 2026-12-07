"""Economic data from official sources (BLS, BEA, the Federal Reserve, US Treasury, University of Michigan,
Singapore Department of Statistics). Every series keeps its source, its last observation date and when we fetched it.
Plus: how each US sector has reacted to changes in rates, oil and the dollar over the past 10 years."""
import io, time
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import requests

H = {"User-Agent": "Mozilla/5.0 (InvestDesk research)", "Accept": "application/json"}
# key, source, id, name, region, transform, unit, what it means
SERIES = [
    ("us_cpi", "bls", "CUSR0000SA0", "Inflation (CPI)", "US", "yoy", "%", "Consumer prices vs a year ago. The Fed aims for about 2%."),
    ("us_core", "bls", "CUSR0000SA0L1E", "Core inflation (ex food and energy)", "US", "yoy", "%", "The trend the Fed watches most closely."),
    ("us_ppi", "bls", "WPSFD4", "Producer prices (PPI, final demand)", "US", "yoy", "%", "Prices businesses receive; often leads consumer prices."),
    ("us_unemp", "bls", "LNS14000000", "Unemployment rate", "US", "level", "%", "Share of the labour force without a job."),
    ("us_payrolls", "bls", "CES0000000001", "Jobs added (non-farm payrolls)", "US", "diff", "k", "New jobs created in the month, in thousands."),
    ("us_gdp", "dbn", "BEA/NIPA-T10101/A191RL-Q", "GDP growth", "US", "level", "% a year", "Real growth, quarter on quarter, annualised."),
    ("us_ffr", "dbn", "FED/H15/RIFSPFF_N.M", "Fed funds rate", "US", "level", "%", "The Federal Reserve's policy interest rate (monthly average)."),
    ("us_sent", "dbn", "SCSMICH/MICS/ICS", "Consumer sentiment (U. Michigan)", "US", "level", "index", "How confident households feel; long-run average about 85."),
    ("us_2s10s", "ust", "10y-2y", "Yield curve: 10-year minus 2-year", "US", "level", "%", "Below zero (inverted) has come before most US recessions, with long and variable lags."),
    ("us_3m10y", "ust", "10y-3m", "Yield curve: 10-year minus 3-month", "US", "level", "%", "The spread the New York Fed's recession model uses."),
    ("sg_cpi", "ss", "M213751|All Items", "Inflation (CPI)", "Singapore", "yoy", "%", "Consumer prices vs a year ago."),
    ("sg_gdp", "ss", "M015661|", "GDP growth", "Singapore", "yoy", "%", "Real GDP vs the same quarter a year ago."),
    ("sg_unemp", "ss", "M182342|", "Unemployment rate (seasonally adjusted)", "Singapore", "level", "%", "Share of the labour force without a job."),
]
SRC = {"bls": ("US Bureau of Labor Statistics", "https://data.bls.gov/timeseries/{}"),
       "dbn": ("{} via DBnomics", "https://db.nomics.world/{}"),
       "ust": ("US Treasury", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve"),
       "ss": ("Singapore Department of Statistics", "https://tablebuilder.singstat.gov.sg/table/TS/{}")}
CURVE = ["1 Mo", "3 Mo", "6 Mo", "1 Yr", "2 Yr", "3 Yr", "5 Yr", "7 Yr", "10 Yr", "20 Yr", "30 Yr"]


def _get(url, log, **kw):
    for i in range(3):
        try:
            r = (requests.post if "json" in kw else requests.get)(url, timeout=40, headers=H, **kw)
            if r.status_code == 200:
                return r
        except Exception as e:
            log("macro fetch", url[:60], repr(e)[:80])
        time.sleep(2 * (i + 1))
    return None


def bls(ids, log):
    y = datetime.now().year
    out = {}
    r = _get("https://api.bls.gov/publicAPI/v1/timeseries/data/", log, json={"seriesid": ids, "startyear": str(y - 9), "endyear": str(y)})
    if r is None:
        return out
    for s in r.json().get("Results", {}).get("series", []):
        pts = [(pd.Timestamp(f"{x['year']}-{x['period'][1:]}-01"), float(x["value"])) for x in s["data"] if x["period"].startswith("M") and x["period"] != "M13" and x["value"] not in ("-", "")]
        if pts:
            out[s["seriesID"]] = pd.Series(dict(pts)).sort_index()
    return out


def dbn(code, log):
    r = _get(f"https://api.db.nomics.world/v22/series/{code}?observations=1&format=json", log)
    if r is None:
        return None
    d = (r.json().get("series", {}).get("docs") or [{}])[0]
    idx = pd.PeriodIndex([p.replace("-Q", "Q") for p in d.get("period", [])], freq="Q" if "-Q" in (d.get("period") or [""])[0] else "M").to_timestamp() if d.get("period") else None
    if idx is None:
        return None
    return pd.Series(pd.to_numeric(pd.Series(d.get("value")), errors="coerce").values, index=idx).dropna()


def singstat(table, row, log):
    r = _get(f"https://tablebuilder.singstat.gov.sg/api/table/tabledata/{table}", log, params={"limit": 2000})
    if r is None:
        return None
    rows = (r.json().get("Data") or {}).get("row") or []
    R = next((x for x in rows if not row or (x.get("rowText") or "").strip().lower() == row.lower()), rows[0] if rows else None)
    if not R:
        return None
    pts = {}
    for c in R.get("columns") or []:
        k, v = c.get("key", ""), c.get("value")
        try:
            if "Q" in k:
                y, q = k.split()
                d = pd.Period(f"{y}Q{q[0]}", freq="Q").to_timestamp()
            else:
                d = pd.Timestamp(k + " 1") if len(k.split()) == 2 else pd.Timestamp(k)
            pts[d] = float(v)
        except Exception:
            continue
    return pd.Series(pts).sort_index() if pts else None


def treasury(log, years=10):
    y = datetime.now().year
    frames = []
    for yy in range(y - years, y + 1):
        r = _get(f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{yy}/all?type=daily_treasury_yield_curve&field_tdr_date_value={yy}&page&_format=csv", log)
        if r is not None and r.text.startswith("Date"):
            frames.append(pd.read_csv(io.StringIO(r.text)))
    if not frames:
        return None
    df = pd.concat(frames)
    df["Date"] = pd.to_datetime(df["Date"])
    return df.set_index("Date").sort_index()


def fetch(log=print):
    now = datetime.now(timezone.utc).isoformat(timespec="minutes")
    out = {"fetched": now, "source": "BLS, BEA, Federal Reserve, University of Michigan, US Treasury, Singapore Department of Statistics", "series": [], "missing": []}
    B = bls([s[2] for s in SERIES if s[1] == "bls"], log)
    UST = treasury(log)
    for key, src, sid, name, reg, how, unit, why in SERIES:
        s = None
        try:
            if src == "bls":
                s = B.get(sid)
            elif src == "dbn":
                s = dbn(sid, log)
            elif src == "ss":
                t, row = sid.split("|")
                s = singstat(t, row, log)
            elif src == "ust" and UST is not None:
                a, b = sid.split("-")
                col = {"10y": "10 Yr", "2y": "2 Yr", "3m": "3 Mo"}
                x = (UST[col[a]] - UST[col[b]]).dropna()
                s = x.groupby(x.index.to_period("M")).tail(1)   # last trading day of each month, real dates
        except Exception as e:
            log("macro", key, repr(e)[:100])
        if s is None or s.dropna().empty:
            out["missing"].append({"key": key, "name": name, "region": reg})
            continue
        s = s.dropna()
        q = len(s) > 8 and (s.index[-1] - s.index[-2]).days > 60
        per = 4 if q else 12
        v = ((s / s.shift(per) - 1) * 100) if how == "yoy" else s.diff() if how == "diff" else s
        v = v.dropna()
        if v.empty:
            out["missing"].append({"key": key, "name": name, "region": reg})
            continue
        hist = v[v.index >= v.index[-1] - pd.DateOffset(years=10)]
        yago = v[v.index <= v.index[-1] - pd.DateOffset(months=12)]
        sname, surl = SRC[src]
        if src == "dbn":
            sname, surl = sname.format(sid.split("/")[0]), surl.format(sid)
        elif src in ("bls", "ss"):
            surl = surl.format(sid.split("|")[0])
        out["series"].append({
            "key": key, "id": sid.split("|")[0], "name": name, "region": reg, "unit": unit, "why": why,
            "last": round(float(v.iloc[-1]), 2), "date": str(v.index[-1].date()), "period": ("quarter" if q else "month"),
            "prev": round(float(v.iloc[-2]), 2) if len(v) > 1 else None,
            "year_ago": round(float(yago.iloc[-1]), 2) if len(yago) else None,
            "hist": [[str(d.date()), round(float(x), 2)] for d, x in hist.items()],
            "source": sname, "url": surl,
            "stale": (pd.Timestamp.now() - v.index[-1]).days > (130 if not q else 220),
        })
    if UST is not None:
        last = UST.index[-1]
        curve = {}
        for tag, back in (("now", 0), ("6m_ago", 6), ("1y_ago", 12)):
            row = UST[:last - pd.DateOffset(months=back)].iloc[-1]
            curve[tag] = [[c.replace(" Mo", "M").replace(" Yr", "Y"), round(float(row[c]), 2) if c in row and pd.notna(row[c]) else None] for c in CURVE]
        out["curve"] = {"date": str(last.date()), **curve, "url": SRC["ust"][1]}
    log(f"macro: {len(out['series'])} series, {len(out['missing'])} missing, curve {'ok' if UST is not None else 'missing'}")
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


def regime(close, sym, name, vix=None, log=print):
    """Market regime for one index: a 3-state Gaussian mixture on daily return and 21-day volatility over up to 20 years
    (calm / normal / stressed), combined with trend (price vs 200-day average and its slope) into a plain label."""
    from sklearn.mixture import GaussianMixture
    s = close[sym].dropna() if sym in close.columns else None
    if s is None or len(s) < 1000:
        return None
    r = s.pct_change(fill_method=None)
    v = r.rolling(21).std() * np.sqrt(252)
    X = pd.concat([r.rolling(5).mean() * 252, v], axis=1).dropna()
    gm = GaussianMixture(3, covariance_type="full", random_state=7, n_init=3).fit(X.values)
    lab = gm.predict(X.values)
    order = np.argsort(gm.means_[:, 1])                      # sort states by volatility
    names = {order[0]: "Calm", order[1]: "Normal", order[2]: "Stressed"}
    st = pd.Series([names[k] for k in lab], index=X.index)
    probs = gm.predict_proba(X.values[-1:])[0]
    sma200 = s.rolling(200).mean()
    slope = sma200.iloc[-1] / sma200.iloc[-21] - 1
    above = s.iloc[-1] / sma200.iloc[-1] - 1
    trend = ("Strong uptrend" if above > .05 and slope > .01 else "Uptrend" if above > 0 and slope > 0 else
             "Strong downtrend" if above < -.05 and slope < -.01 else "Downtrend" if above < 0 and slope < 0 else "Sideways")
    vol_now = float(v.iloc[-1])
    vol_pct = float((v.dropna() < vol_now).mean())
    nxt = []   # what followed each regime historically: average 3-month index return and share positive
    fwd = s.shift(-63) / s - 1
    for nm in ("Calm", "Normal", "Stressed"):
        f = fwd[st[st == nm].index].dropna()
        if len(f) > 50:
            nxt.append({"state": nm, "days": int((st == nm).sum()), "avg_3m": round(float(f.mean()), 4), "pos_3m": round(float((f > 0).mean()), 3)})
    hist = st.iloc[-260:]
    runs = []
    for d, x in hist.items():
        if not runs or runs[-1]["s"] != x:
            runs.append({"s": x, "from": str(d.date())})
    out = {"sym": sym, "name": name, "date": str(s.index[-1].date()), "state": st.iloc[-1],
           "prob": {names[i]: round(float(p), 3) for i, p in enumerate(probs)}, "trend": trend,
           "above_200d": round(float(above), 4), "sma200_slope_1m": round(float(slope), 4),
           "vol": round(vol_now, 4), "vol_pctile": round(vol_pct, 3), "vix": vix, "since": runs[-1]["from"], "changes_1y": runs[-6:],
           "history": nxt, "years": round(len(X) / 252, 1),
           "label": f"{trend}, {('high' if vol_pct > .8 else 'low' if vol_pct < .3 else 'normal')} volatility"}
    log("regime", sym, out["label"], out["state"])
    return out
