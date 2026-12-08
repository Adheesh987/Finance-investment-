"""Deep history of each stock on its own terms: up to 20 years of daily prices.

For every fully analysed stock it works out:
  - calendar-year returns vs its home market, long-run growth, volatility
  - its worst falls, how long each took to recover, and where it stands now
  - month-of-year seasonality (average return and how often the month was positive)
  - what happened next, in THIS stock's own past, after common set-ups (oversold, breakouts, big drops ...),
    compared with an ordinary 3 months for the same stock, and which set-ups are active today
  - valuation vs its own past (P/E, dividend yield) from its annual reports
"""
import os, time
import numpy as np
import pandas as pd

H1, H3 = 21, 63


def long_history(tickers, cache, recent=None, log=print, max_age_days=6):
    """Up to 20 years of daily prices: returns (adj, close). adj is dividend-adjusted (for returns), close is
    split-adjusted only (for valuation vs the stock's own past). Full download weekly to pick up splits and
    dividends; otherwise the cache is topped up from the recent 2-year panel."""
    import fetch
    path = os.path.join(cache, "long.pkl")
    old = pd.read_pickle(path) if os.path.exists(path) else {"adj": pd.DataFrame(), "close": pd.DataFrame()}
    fresh = os.path.exists(path) and time.time() - os.path.getmtime(path) < max_age_days * 86400
    need = [t for t in tickers if t not in old["adj"].columns] if fresh else list(tickers)
    if need:
        log(f"long history: downloading {len(need)} tickers (20y)")
        got = fetch._dl(need, "20y", adjust=False)
        for k in ("adj", "close"):
            g = got.get(k, pd.DataFrame())
            o = old[k]
            m_ = (g if o.empty else pd.concat([o.drop(columns=[c for c in g.columns if c in o.columns]), g], axis=1)).sort_index()
            old[k] = m_[~m_.index.duplicated(keep="last")].astype("float32")
        if old["adj"].shape[1] > 10:
            pd.to_pickle(old, path)
    cols = [t for t in tickers if t in old["adj"].columns]
    A, C = old["adj"].reindex(columns=cols), old["close"].reindex(columns=cols)
    if recent is not None and not A.empty:
        A = A[~A.index.duplicated(keep="last")].astype("float64")
        r = recent.reindex(columns=cols)
        r = r[~r.index.duplicated(keep="last")]
        A = A.reindex(A.index.union(r.index))
        for t in cols:
            a, b = A[t].dropna(), r[t].dropna()
            if a.empty or b.empty:
                continue
            ov = a.index.intersection(b.index)
            k = float(a.loc[ov[-1]]) / float(b.loc[ov[-1]]) if len(ov) and float(b.loc[ov[-1]]) else 1.0
            newer = b.index[b.index > a.index.max()]
            if len(newer):
                A.loc[newer, t] = (b.loc[newer].astype("float64") * k).values
    return A, C


def _rsi(s, n=14):
    d = s.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return 100 - 100 / (1 + up / dn.replace(0, np.nan))


def _events(mask, gap=H1):
    """First day of each episode; a new event only after `gap` trading days without one."""
    idx, last = [], -10 ** 9
    m = mask.values
    for i in range(len(m)):
        if m[i] and i - last > gap:
            idx.append(i)
            last = i
        elif m[i]:
            last = i
    return idx


def setups(s):
    """Boolean series of each set-up for one stock."""
    r1 = s.pct_change(fill_method=None)
    hi252 = s.rolling(252, min_periods=200).max()
    lo252 = s.rolling(252, min_periods=200).min()
    sma50, sma200 = s.rolling(50).mean(), s.rolling(200).mean()
    rsi = _rsi(s)
    vol = r1.rolling(63, min_periods=40).std()
    return {
        "Oversold (RSI under 30)": rsi < 30,
        "Overbought (RSI over 70)": rsi > 70,
        "New 52-week high": s >= hi252,
        "New 52-week low": s <= lo252,
        "Down 20% or more from its 1-year high": s / hi252 - 1 <= -0.20,
        "Crossed above its 200-day average": (s > sma200) & (s.shift(1) <= sma200.shift(1)),
        "Fell below its 200-day average": (s < sma200) & (s.shift(1) >= sma200.shift(1)),
        "Golden cross (50-day over 200-day)": (sma50 > sma200) & (sma50.shift(1) <= sma200.shift(1)),
        "Big one-day drop (3x its usual move)": r1 < -3 * vol.shift(1),
        "Big one-day jump (3x its usual move)": r1 > 3 * vol.shift(1),
    }


def profile(s, mkt=None, rec=None, raw=None):
    s = s.dropna()
    s = s[s > 0]
    if len(s) < 300:
        return None
    out = {"from": str(s.index[0].date()), "years_of_data": round(len(s) / 252, 1)}
    r1 = s.pct_change(fill_method=None)
    # ---- growth and risk
    def cagr(n):
        if len(s) <= n * 252:
            return None
        return float((s.iloc[-1] / s.iloc[-n * 252 - 1]) ** (1 / n) - 1)
    out["cagr"] = {f"{n}y": cagr(n) for n in (1, 3, 5, 10, 15) if cagr(n) is not None}
    out["vol"] = float(r1.iloc[-756:].std() * np.sqrt(252))
    out["up_days"] = float((r1.iloc[-756:] > 0).mean())
    # ---- calendar years vs market
    ye = s.groupby(s.index.year).last()
    yr = ye.pct_change().dropna()
    first_year = s.index[0].year
    yrs = []
    m_ye = mkt.dropna().groupby(mkt.dropna().index.year).last().pct_change() if mkt is not None and mkt.dropna().size > 300 else None
    for y, v in yr.items():
        if y <= first_year:
            continue
        yrs.append({"y": int(y), "r": round(float(v), 4), "m": round(float(m_ye[y]), 4) if m_ye is not None and y in m_ye.index and pd.notna(m_ye[y]) else None,
                    "part": bool(y == s.index[-1].year)})
    out["years"] = yrs[-20:]
    full = [x for x in yrs if not x["part"]]
    if full:
        out["best_year"] = max(full, key=lambda x: x["r"])
        out["worst_year"] = min(full, key=lambda x: x["r"])
        out["pos_years"] = [sum(x["r"] > 0 for x in full), len(full)]
        beat = [x for x in full if x["m"] is not None]
        if beat:
            out["beat_mkt_years"] = [sum(x["r"] > x["m"] for x in beat), len(beat)]
    # ---- drawdowns and recoveries
    peak = s.cummax()
    dd = s / peak - 1
    out["dd_now"] = float(dd.iloc[-1])
    out["from_ath"] = float(dd.iloc[-1])
    falls, i, n = [], 0, len(s)
    v = dd.values
    while i < n:
        if v[i] < -0.15:
            j = i
            while j < n and v[j] < 0:
                j += 1
            seg = dd.iloc[i:j]
            k = int(np.argmin(seg.values)) + i
            start = int(np.where(v[:i] == 0)[0][-1]) if (v[:i] == 0).any() else 0
            falls.append({"start": str(s.index[start].date()), "bottom": str(s.index[k].date()), "depth": round(float(v[k]), 4),
                          "fall_days": int(k - start), "recover_days": int(j - k) if j < n else None,
                          "recovered": j < n, "end": str(s.index[j].date()) if j < n else None})
            i = j
        else:
            i += 1
    falls.sort(key=lambda x: x["depth"])
    out["worst_falls"] = falls[:5]
    out["max_dd"] = falls[0]["depth"] if falls else float(dd.min())
    # ---- seasonality by calendar month
    mr = s.resample("ME").last().pct_change().dropna()
    if len(mr) >= 36:
        g = mr.groupby(mr.index.month)
        out["months"] = [{"m": int(m), "avg": round(float(x.mean()), 4), "pos": round(float((x > 0).mean()), 3), "n": int(len(x))} for m, x in g]
    # ---- set-ups: what happened next in this stock's own history
    fwd1 = s.shift(-H1) / s - 1
    fwd3 = s.shift(-H3) / s - 1
    base3 = fwd3.dropna()
    out["normal_3m"] = {"avg": float(base3.mean()), "pos": float((base3 > 0).mean())}
    rows = []
    for name, mask in setups(s).items():
        mask = mask.fillna(False)
        ev = _events(mask)
        ev3 = [i for i in ev if i + H3 < len(s)]
        active = bool(mask.iloc[-5:].any())
        if len(ev3) < 4 and not active:
            continue
        f1 = fwd1.iloc[[i for i in ev if i + H1 < len(s)]].dropna()
        f3 = fwd3.iloc[ev3].dropna()
        rows.append({"name": name, "n": int(len(f3)), "active": active,
                     "last": str(s.index[ev[-1]].date()) if ev else None,
                     "avg1": round(float(f1.mean()), 4) if len(f1) else None,
                     "avg3": round(float(f3.mean()), 4) if len(f3) else None,
                     "med3": round(float(f3.median()), 4) if len(f3) else None,
                     "pos3": round(float((f3 > 0).mean()), 3) if len(f3) else None,
                     "worst3": round(float(f3.min()), 4) if len(f3) else None,
                     "vs_normal": round(float(f3.mean() - base3.mean()), 4) if len(f3) else None,
                     "reliable": len(f3) >= 8})
    rows.sort(key=lambda r: (not r["active"], -(r["n"] or 0)))
    out["setups"] = rows
    # ---- valuation vs its own past (annual reports + year-end prices)
    out["own_val"] = own_valuation(raw.dropna() if raw is not None and raw.dropna().size > 250 else s, rec)
    return out


def own_valuation(s, rec):
    """Current P/E and dividend yield compared with the stock's own record over the years we have reports for."""
    rec = rec or {}
    info = rec.get("info") or {}
    res = {}
    pes = []
    for a in rec.get("annual") or []:
        try:
            d = pd.Timestamp(a.get("period"))
        except Exception:
            continue
        eps = a.get("eps")
        px = s.loc[:d].iloc[-1] if len(s.loc[:d]) else None
        if eps and eps > 0 and px:
            pes.append({"y": d.year, "pe": round(float(px / eps), 1)})
    pe_now = info.get("trailingPE")
    if pes and isinstance(pe_now, (int, float)) and pe_now > 0:
        vals = [p["pe"] for p in pes]
        res["pe"] = {"now": round(float(pe_now), 1), "hist": pes, "avg": round(float(np.mean(vals)), 1),
                     "lo": min(vals), "hi": max(vals), "cheaper_than": round(float(np.mean([pe_now < v for v in vals])), 2)}
    dys = []
    ye = s.groupby(s.index.year).last()
    for d in rec.get("divs") or []:
        y, amt = d.get("year"), d.get("amt")
        if y in ye.index and amt and y < s.index[-1].year:
            dys.append({"y": int(y), "dy": round(float(amt / ye[y]), 4)})
    dy_now = info.get("trailingAnnualDividendYield")
    if dys and isinstance(dy_now, (int, float)):
        vals = [x["dy"] for x in dys]
        res["dy"] = {"now": round(float(dy_now), 4), "hist": dys, "avg": round(float(np.mean(vals)), 4),
                     "higher_than": round(float(np.mean([dy_now > v for v in vals])), 2)}
    return res
