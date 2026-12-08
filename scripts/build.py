"""Daily build: download data, train/score the engine, write the website's JSON.

Usage: python scripts/build.py [--offline]   (--offline uses cached history only, for testing)
"""
import json, os, re, sys, time, math
from datetime import datetime, timezone
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
from config import MACRO, SECTORS, REGIONS, FX, ETF_CAT, THEMES
import fetch, history, model, patterns, fscore, news, brief, sentiment, evidence
from features import build_raw, panel, FEATURES, LABELS, MARKET_FEATS, ENGINE, FUND_FEATS, GROUP_FEATS
import fundfeat, stockhist, macro, mlab
LAB = {}
from fetch import log, jload, jsave, clean, CACHE, region_of

OUT = os.environ.get("OUT_DIR", "site/data")
STATE = os.environ.get("STATE_DIR", "state")
OFFLINE = "--offline" in sys.argv
t_start = time.time()


def r2(x, n=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


# ------------------------------------------------------------------ 1. engine training on point-in-time history
def train_engine():
    hcache = history.download(os.path.join(CACHE, "hist")) if not OFFLINE else os.environ.get("HIST_DIR", os.path.join(CACHE, "hist"))
    close, vol, hi, lo, spy, member, rawc = history.load(hcache, with_raw=True)
    log("history", close.shape, "last", close.index[-1].date())
    F = build_raw(close.astype("float32"), vol.astype("float32"), spy, hi.astype("float32"), lo.astype("float32"))
    dates = close.index[260::5]
    dates = dates[dates >= "2005-01-01"]
    groups = {}
    if any(k in FUND_FEATS or k in GROUP_FEATS for k in ENGINE) and not OFFLINE:
        # point-in-time company fundamentals from SEC filings (cached; each filing used 120 days after year end)
        try:
            sc = os.path.join(CACHE, "sec")
            os.makedirs(sc, exist_ok=True)
            t2c = fundfeat.ticker_cik(sc)
            if any(k in FUND_FEATS for k in ENGINE):
                F.update(fundfeat.fund_frames(fundfeat.sec_history(sc, log=log), t2c, rawc.reindex(columns=close.columns), dates))
            if any(k in GROUP_FEATS for k in ENGINE):
                key = lambda t: re.sub(r"[^A-Z0-9]", "", str(t).upper())
                sic = fundfeat.sic_groups(sc, sorted({t2c[key(t)] for t in close.columns if key(t) in t2c}), log=log)
                groups = {t: sic.get(str(t2c.get(key(t)))) for t in close.columns if sic.get(str(t2c.get(key(t))))}
        except Exception as e:
            log("SEC fundamentals unavailable, those inputs count as neutral:", repr(e))
    P = panel(F, close, dates, horizon=63, member=member, groups=groups, feats=ENGINE)
    LAB["close"] = close
    lab_path = os.path.join(STATE, "mlab.json")
    lab = jload(lab_path, {})
    if time.time() - lab.get("ts", 0) > 6 * 86400 or lab.get("features") != ENGINE or os.environ.get("FULL_RETRAIN"):
        log("ML lab: walk-forward for every horizon")
        try:
            lab = mlab.evaluate(P, close, ENGINE, log=log)
            vers = jload(os.path.join(STATE, "lab_versions.json"), [])
            vers.append({"version": lab["version"], "date": lab["date"], "ic": {h: v["ic"] for h, v in lab["horizons"].items()}})
            jsave(os.path.join(STATE, "lab_versions.json"), vers[-52:])
            jsave(lab_path, lab)
        except Exception as e:
            log("ML lab evaluation failed", repr(e))
    LAB["report"] = lab
    rep_path = os.path.join(STATE, "model_report.json")
    rep = jload(rep_path, {})
    age = time.time() - rep.get("ts", 0)
    if age > 6 * 86400 or os.environ.get("FULL_RETRAIN") or rep.get("features", FEATURES) != ENGINE:
        log("running full walk-forward evaluation")
        O, metrics = model.walk_forward(P, test_years=float(os.environ.get("TEST_YEARS", 12)), step=52, embargo=13,
                                        max_train=80000, log=log, feats=ENGINE)
        w = model.ensemble_weights(metrics)
        O["ens"] = model.blend(O, w)
        metrics["Ensemble"] = model.evaluate(O, "ens")
        cal = model.calibration(O)
        # yearly performance of the ensemble top-quintile vs universe
        O["yr"] = pd.to_datetime(O["date"]).dt.year
        yearly = []
        for y, g in O.groupby("yr"):
            q = g.groupby("date")["ens"].rank(pct=True)
            top = g.loc[q > 0.8].groupby("date")["fwd"].mean().iloc[::13]
            allm = g.groupby("date")["fwd"].mean().iloc[::13]
            yearly.append({"year": int(y), "top": float((1 + top).prod() - 1), "all": float((1 + allm).prod() - 1)})
        # candlestick pattern back-test on the same history (raw OHLC rescaled to adjusted)
        try:
            raw = pd.read_parquet(os.path.join(hcache, "prices.parquet"), columns=["date", "ticker", "open", "close"])
            raw = raw[raw["date"] >= "2009-01-01"]
            ro = raw.pivot(index="date", columns="ticker", values="open").reindex_like(close)
            rc = raw.pivot(index="date", columns="ticker", values="close").reindex_like(close)
            adjf = close / rc
            pat = patterns.backtest(ro * adjf, hi, lo, close, close)
        except Exception as e:
            log("pattern backtest failed", e)
            pat = rep.get("patterns", {})
        # how well does the engine predict RISK? rank of trailing 3M vol vs realised next-3M vol
        try:
            fut = close.pct_change(fill_method=None).rolling(63).std().shift(-63)
            rk = []
            for d in sorted(P["date"].unique())[-300::4]:
                a = F["vol63"].loc[d]; b_ = fut.loc[d]
                ok = a.notna() & b_.notna()
                if ok.sum() > 50:
                    rk.append(a[ok].rank().corr(b_[ok].rank()))
            risk_ic = float(np.nanmean(rk))
        except Exception:
            risk_ic = None
        zoo = model.model_zoo()
        rep = {"risk_ic": risk_ic, "horizon": "3 months (63 trading days)","ts": time.time(), "date": str(datetime.now(timezone.utc).date()), "weights": w,
               "metrics": {k: {kk: vv for kk, vv in v.items()} for k, v in metrics.items()},
               "calibration": cal, "yearly": yearly, "patterns": pat,
               "models": {**{k: {"family": v[2], "desc": v[3], "kind": v[0]} for k, v in zoo.items()},
                          "Nested ensemble": {"family": "Blend (honest test)", "desc": "Each year's blend weights chosen only from earlier years, so its score is not flattered by hindsight.", "kind": "blend"}},
               "features": ENGINE, "n_rows": int(len(P)), "n_dates": int(P["date"].nunique()),
               "period": [str(pd.Timestamp(P["date"].min()).date()), str(pd.Timestamp(P["date"].max()).date())]}
        jsave(rep_path, rep)
    else:
        log("using model report from", rep.get("date"))
    return P, rep


# ------------------------------------------------------------------ 2. live features per region
def live_features(px, uni, funds=None):
    close, volu, hi, lo = px["close"], px["volume"], px["high"], px["low"]
    rows = []
    raw_latest = {}
    LR = pd.DataFrame()
    if funds and any(k in FUND_FEATS for k in ENGINE):
        LR = fundfeat.live_ratios(funds, close.ffill().iloc[-1].to_dict())
        log("live fundamentals for", len(LR), "stocks")
    ind = {t: (uni.get(t) or {}).get("industry") or ((funds or {}).get(t) or {}).get("info", {}).get("industry") for t in uni}
    for reg, (idx_sym, _) in REGIONS.items():
        ts = [t for t in uni if region_of(t) == reg and t in close.columns and close[t].notna().sum() > 260]
        if not ts or idx_sym not in close.columns:
            continue
        live = close[idx_sym].notna()
        mkt = close.loc[live, idx_sym]
        c = close.loc[live, ts].ffill(limit=3)
        F = build_raw(c, volu.loc[live, ts], mkt, hi.loc[live, ts], lo.loc[live, ts])
        d = c.index[-1]
        X = pd.DataFrame({k: (F[k].loc[d] if k in F else LR[k].reindex(ts) if k in LR.columns else pd.Series(np.nan, index=ts))
                          for k in ENGINE if k not in GROUP_FEATS})
        if any(k in GROUP_FEATS for k in ENGINE):
            from features import add_group_feats
            X["ticker"] = X.index; X["date"] = d
            add_group_feats(X, ind, ENGINE)
            X = X.drop(columns=["ticker", "date"])
        raw_latest.update({t: X.loc[t].to_dict() for t in X.index})
        for k in ENGINE:
            if k not in MARKET_FEATS:
                X[k] = X[k].rank(pct=True) - 0.5
        X = X.fillna(0.0)
        X["region"] = reg
        rows.append(X)
    X = pd.concat(rows)
    return X, raw_latest


def explain_ml(t, x, raw, coef):
    """Top drivers from the ridge model (coefficient x standardised rank) with plain-English values."""
    if not coef:
        return []
    contrib = {k: coef[k] * x[k] for k in ENGINE if k not in MARKET_FEATS and k in coef}
    items = sorted(contrib.items(), key=lambda kv: abs(kv[1]), reverse=True)[:5]
    out = []
    for k, v in items:
        rv = raw.get(k)
        if rv is None or (isinstance(rv, float) and not math.isfinite(rv)):
            continue
        name = LABELS[k][0]
        if k in ("r5", "r21", "r63", "r126", "r252", "mom12_1", "hi52", "lo52", "sma50", "sma200", "cross"):
            val = f"{rv * 100:+.1f}%"
        elif k in ("vol21", "vol63", "dvol63", "ivol"):
            val = f"{rv * 100:.0f}% a year"
        elif k == "rsi14":
            val = f"{rv:.0f}"
        elif k in ("beta", "corr63", "volu"):
            val = f"{rv:.2f}"
        elif k == "maxret21":
            val = f"{rv * 100:+.1f}%"
        elif k in ("gpa", "roa", "cfoa", "acc", "ag", "sg", "opm", "dgm", "ep"):
            val = f"{rv * 100:+.1f}%"
        elif k in ("bm", "sp"):
            val = f"{rv:.2f}"
        else:
            val = None
        out.append({"factor": name, "value": val, "effect": "up" if v > 0 else "down", "why": LABELS[k][1]})
    return out


def fund_reasons(m, s, sector_med):
    R = []
    pe = (1 / m["ey"]) if m.get("ey") and m["ey"] > 0 else None
    med = sector_med.get("pe")
    if s.get("value") is not None:
        if s["value"] >= 70:
            R.append(("up", f"Cheap vs its sector" + (f": P/E {pe:.1f} vs sector median {med:.1f}" if pe and med else "")))
        elif s["value"] <= 30:
            R.append(("down", f"Expensive vs its sector" + (f": P/E {pe:.1f} vs sector median {med:.1f}" if pe and med else "")))
    if s.get("quality") is not None:
        roe = m.get("roe")
        if s["quality"] >= 70:
            R.append(("up", "High-quality business" + (f": return on equity {roe * 100:.0f}%" if roe else "")))
        elif s["quality"] <= 30:
            R.append(("down", "Weak profitability or balance sheet" + (f": return on equity {roe * 100:.0f}%" if roe is not None else "")))
    if s.get("growth") is not None:
        g = m.get("rev_g")
        if s["growth"] >= 70:
            R.append(("up", "Growing faster than peers" + (f": revenue {g * 100:+.0f}% y/y" if g is not None else "")))
        elif s["growth"] <= 30:
            R.append(("down", "Growth lagging peers" + (f": revenue {g * 100:+.0f}% y/y" if g is not None else "")))
    if m.get("fscore") is not None:
        if m["fscore"] >= 7:
            R.append(("up", f"Piotroski F-score {m['fscore']}/9: financial health improving"))
        elif m["fscore"] <= 3:
            R.append(("down", f"Piotroski F-score {m['fscore']}/9: financial health deteriorating"))
    if m.get("upside") is not None:
        if m["upside"] > 0.2:
            R.append(("up", f"Analysts' average target is {m['upside'] * 100:.0f}% above the price"))
        elif m["upside"] < -0.03:
            R.append(("down", f"Price is already {abs(m['upside']) * 100:.0f}% above analysts' average target"))
    return R


def how_it_earns(name, info, ann):
    L = []
    rev = info.get("totalRevenue") or (ann[-1].get("revenue") if ann else None)
    cur = info.get("currency") or ""
    def money(x):
        if x is None:
            return None
        a = abs(x)
        for d, s in ((1e12, "T"), (1e9, "B"), (1e6, "M")):
            if a >= d:
                return f"{cur} {x / d:.1f}{s}".strip()
        return f"{cur} {x:,.0f}".strip()
    if rev:
        L.append(f"{name} brought in {money(rev)} of revenue over the last 12 months.")
    gm, om, pm = info.get("grossMargins"), info.get("operatingMargins"), info.get("profitMargins")
    if gm is not None and pm is not None:
        L.append(f"For every $100 of sales it keeps ${gm * 100:.0f} after the direct cost of its products"
                 + (f", ${om * 100:.0f} after running the business (staff, R&D, marketing)" if om is not None else "")
                 + f", and ${pm * 100:.0f} as final profit.")
    if len(ann) >= 2 and ann[0].get("revenue") and ann[-1].get("revenue"):
        g = (ann[-1]["revenue"] / ann[0]["revenue"]) ** (1 / (len(ann) - 1)) - 1
        L.append(f"Revenue has grown about {g * 100:.0f}% a year over the last {len(ann) - 1} years.")
    fcf = info.get("freeCashflow")
    if fcf:
        L.append(f"It generates {money(fcf)} of free cash flow, the cash left after investing in the business, "
                 "which funds dividends, buybacks or growth.")
    pe = info.get("trailingPE")
    if pe and pe > 0:
        L.append(f"At a P/E of {pe:.1f}, investors pay about ${pe:.0f} for every $1 of yearly profit.")
    dy = info.get("trailingAnnualDividendYield")
    if dy is None and info.get("dividendYield") is not None:
        dy = info["dividendYield"] / 100  # yfinance reports this one in percent
    if dy:
        L.append(f"It pays a dividend yielding {dy * 100:.1f}% a year.")
    return L


# ------------------------------------------------------------------ 2b. which listed stocks to cover, and how deeply
LIQ_MIN = {"US": 250_000, "JP": 150_000, "HK": 100_000, "CN": 400_000, "SG": 5_000}          # US$ traded per day (60-day average)
CAP = {"US": 4000, "JP": 2600, "HK": 1500, "CN": 3200, "SG": 700}                              # most-traded names kept per market
DEEP = {"US": 1300, "JP": 700, "HK": 450, "CN": 700, "SG": 300}                                # full analysis tier per market


def tier_universe(uni, px):
    """Keep every listed stock that actually trades (by 60-day average traded value in US$), up to a cap per market.
    Index members, popular names, ETFs, funds and REIT lists are always kept and always get the full analysis.
    Returns (universe, deep_set)."""
    close, vol = px["close"], px["volume"]
    fx = {"USD": 1.0}
    for ccy, sym in FX.items():
        if sym in close.columns and close[sym].dropna().size:
            fx[ccy] = float(close[sym].dropna().iloc[-1])
    dv = {}
    for t in uni:
        if t in close.columns and t in vol.columns:
            v = (close[t] * vol[t]).iloc[-60:].mean()
            if pd.notna(v):
                dv[t] = float(v) / fx.get(REGIONS[region_of(t)][1], 1.0)
    core = {t for t, u in uni.items() if set(u.get("idx", [])) - {"Listed"} or u.get("etf") or u.get("fund")}
    keep, deep = set(), set()
    for reg in REGIONS:
        cands = [t for t in uni if region_of(t) == reg and t not in core and dv.get(t, 0) >= LIQ_MIN[reg]
                 and t in close.columns and close[t].notna().sum() >= 60]
        cands.sort(key=lambda t: -dv[t])
        keep |= set(cands[:CAP[reg]])
        deep |= set(cands[:max(0, DEEP[reg] - sum(1 for c in core if region_of(c) == reg))])
    core = {t for t in core if t in close.columns and close[t].notna().sum() >= 20}
    out = {t: uni[t] for t in uni if t in core or t in keep}
    EXCH = {"US": "NYSE / Nasdaq", "SG": "SGX", "JP": "Tokyo SE", "HK": "HKEX", "CN": "Shanghai / Shenzhen"}
    for t, u in out.items():
        if "Listed" in u.get("idx", []):
            u["idx"] = [EXCH[region_of(t)] if i == "Listed" else i for i in u["idx"]]
    deep |= core
    for reg in REGIONS:
        log(f"universe {reg}: {sum(1 for t in out if region_of(t) == reg)} covered, {sum(1 for t in deep if region_of(t) == reg)} with full analysis")
    jsave(os.path.join(CACHE, "deep.json"), sorted(deep))
    return out, deep


# ------------------------------------------------------------------ 3. main
def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "s"), exist_ok=True)
    os.makedirs(STATE, exist_ok=True)

    P, rep = train_engine()
    uni = fetch.get_universe() if not OFFLINE else jload(os.path.join(CACHE, "universe.json"), {})
    macro_syms = [m[0] for m in MACRO] + [s for s, _ in SECTORS] + [v[0] for v in REGIONS.values()] + list(FX.values())
    px = fetch.download_prices(list(uni) + macro_syms, period="2y") if not OFFLINE else pd.read_pickle(os.path.join(CACHE, "ohlcv.pkl"))
    close = px["close"]
    log("prices", close.shape)
    uni, deep = tier_universe(uni, px)
    close = px["close"] = px["close"].loc[:, [c for c in px["close"].columns if c in uni or c in macro_syms]]
    # second price source: every latest close is checked against SGX (Singapore) or Tencent Finance (US, HK, China, Japan);
    # gaps are filled and clear mismatches corrected, so the site doesn't rest on Yahoo alone
    price_sum, price_notes = {}, {}
    if not OFFLINE:
        try:
            import backup
            price_sum, price_notes = backup.verify_prices(px, [t for t in uni if t not in macro_syms])
            close = px["close"]
        except Exception as e:
            log("WARN price cross-check failed", e)

    # fundamentals
    if not OFFLINE:
        etf_l = [t for t, u in uni.items() if u.get("etf") or u.get("fund")]
        funds = fetch.fetch_fundamentals(sorted(deep), etfs=etf_l, fin_cap=900)
        tail = [t for t in uni if t not in deep]
        funds.update(fetch.fetch_fundamentals(tail, etfs=etf_l, light=True, ttl_days=7, cap=1600, workers=6))
    else:
        funds = {t: jload(os.path.join(CACHE, "fund", t + ".json"), {}) for t in uni}
    for t, rec in funds.items():
        if rec and rec.get("earnings"):
            rec["earnings"] = [{"date": e.get("date"), "est": fscore._num(e.get("est")), "act": fscore._num(e.get("act")),
                                "surprise": fscore._num(e.get("surprise"))} for e in rec["earnings"] if e.get("date") not in (None, "NaT")]
        if rec and rec.get("info"):
            rec["info"] = {k: (v if k in fscore.TEXT_KEYS else fscore._num(v)) for k, v in rec["info"].items()}
    # final model fit on history, score today's cross-section in every region
    X, raw = live_features(px, uni, funds)
    ens, preds, importance, coef = model.train_final(P, rep["weights"], X, log=log, feats=ENGINE)
    lab_pred, lab_imp, lab_live = {}, {}, {}
    if LAB.get("report", {}).get("horizons"):
        try:
            lab_pred, lab_imp = mlab.predict(P, LAB["close"], ENGINE, X, LAB["report"], log=log)
            mlab.snapshot(lab_pred, os.path.join(CACHE, "preds"))
            lab_live = mlab.track(os.path.join(CACHE, "preds"), px["close"], log=log)
        except Exception as e:
            log("ML lab prediction failed", repr(e))
    ml = pd.Series(index=X.index, dtype=float)
    votes = {}
    for reg in X["region"].unique():
        ix = X.index[X["region"] == reg]
        ml.loc[ix] = ens.loc[ix].rank(pct=True) * 100
        for k, p in preds.items():
            pr = p.loc[ix].rank(pct=True)
            for t in ix:
                votes.setdefault(t, {})[k] = round(float(pr[t]) * 100)
    cal = rep.get("calibration", [])

    # deep per-stock history (up to 20 years): own track record, falls, seasonality, set-ups, valuation vs its past
    hist, sens, regimes = {}, [], []
    if not OFFLINE and not os.environ.get("NO_LONG_HIST"):
        try:
            idx_syms = [v[0] for v in REGIONS.values()]
            hl = sorted(t for t in deep if t in close.columns and not (uni.get(t, {}).get("etf") or uni.get(t, {}).get("fund")))
            mac = ["^TNX", "CL=F", "DX-Y.NYB", "^GSPC"] + [s for s, _ in SECTORS]
            LA, LC = stockhist.long_history(hl + list(dict.fromkeys(idx_syms + mac)), CACHE, recent=close, log=log)
            try:
                regimes = [x for x in (macro.regime(LA, s_, n_, log=log) for s_, n_ in (("^GSPC", "S&P 500"), ("^STI", "Straits Times Index"))) if x]
            except Exception as e:
                log("regime failed", repr(e))
            try:
                sens = macro.sector_sensitivity(LA, SECTORS, log=log)
            except Exception as e:
                log("sector sensitivity failed", repr(e))
            for t in hl:
                if t in LA.columns:
                    try:
                        ix = REGIONS[region_of(t)][0]
                        hp = stockhist.profile(LA[t], LA[ix] if ix in LA.columns else None, funds.get(t), LC[t] if t in LC.columns else None)
                        if hp:
                            wk = LA[t].dropna().resample("W-FRI").last().dropna()
                            hp["weekly"] = [[str(d_.date()), round(float(v_), 4)] for d_, v_ in wk.items()]
                            try:
                                hp["garch"] = mlab.garch_band(LA[t].pct_change(fill_method=None))
                            except Exception:
                                pass
                            hist[t] = hp
                    except Exception as e:
                        log("history profile failed", t, repr(e)[:120])
            log("deep history profiles:", len(hist))
        except Exception as e:
            log("long history unavailable:", repr(e))
    last_px = close.ffill().iloc[-1]
    # fill gaps in Yahoo's summary from the financial statements, so P/E, size, margins and growth are rarely blank
    for t, rec in funds.items():
        if not rec:
            continue
        info = rec.setdefault("info", {}) or {}
        ann = rec.get("annual") or []
        p = last_px.get(t)
        if not ann or p is None or pd.isna(p):
            continue
        a = ann[-1]
        b_ = ann[-2] if len(ann) >= 2 else {}
        sh = a.get("shares")
        derived = []
        if info.get("marketCap") is None and sh:
            info["marketCap"] = float(p) * sh; derived.append("marketCap")
        if info.get("trailingPE") is None and a.get("eps") and a["eps"] > 0:
            info["trailingPE"] = float(p) / a["eps"]; derived.append("trailingPE")
        if info.get("profitMargins") is None and a.get("net") is not None and a.get("revenue"):
            info["profitMargins"] = a["net"] / a["revenue"]; derived.append("profitMargins")
        if info.get("grossMargins") is None and a.get("gross") is not None and a.get("revenue"):
            info["grossMargins"] = a["gross"] / a["revenue"]
        if info.get("operatingMargins") is None and a.get("opinc") is not None and a.get("revenue"):
            info["operatingMargins"] = a["opinc"] / a["revenue"]
        if info.get("returnOnEquity") is None and a.get("net") is not None and a.get("equity"):
            info["returnOnEquity"] = a["net"] / a["equity"]
        if info.get("revenueGrowth") is None and a.get("revenue") and b_.get("revenue"):
            info["revenueGrowth"] = a["revenue"] / b_["revenue"] - 1
        if info.get("totalRevenue") is None and a.get("revenue"):
            info["totalRevenue"] = a["revenue"]
        if info.get("freeCashflow") is None and a.get("fcf") is not None:
            info["freeCashflow"] = a["fcf"]
        if info.get("priceToBook") is None and a.get("equity") and sh:
            info["priceToBook"] = float(p) * sh / a["equity"]
        if info.get("debtToEquity") is None and a.get("debt") is not None and a.get("equity"):
            info["debtToEquity"] = a["debt"] / a["equity"] * 100
        divs = rec.get("divs") or []
        if info.get("trailingAnnualDividendYield") is None and info.get("dividendYield") is None and len(divs) >= 2:
            info["trailingAnnualDividendYield"] = divs[-2]["amt"] / float(p)
        if derived:
            info["_derived"] = derived
    # ---- backup sources: fill what Yahoo refused, and cross-check a rotating sample of what it gave us
    checks = {}
    if not OFFLINE:
        try:
            import backup
            is_fund = {t for t, u in uni.items() if u.get("etf") or u.get("fund")}
            def _info(t): return ((funds.get(t) or {}).get("info") or {})
            gaps = [t for t in uni if t not in is_fund and t in deep and (not _info(t).get("marketCap") or not _info(t).get("sector")
                                                            or not _info(t).get("longBusinessSummary")
                                                            or (_info(t).get("trailingPE") is None and _info(t).get("trailingEps", 1) > 0))]
            have = sorted(t for t in uni if t not in is_fund and t not in gaps)
            day = int(time.time() // 86400)
            sample = [t for i, t in enumerate(have) if i % 15 == day % 15]   # every stock re-verified about every 3 weeks
            G = backup.google_finance(gaps + sample)
            filled = 0
            for t, g in G.items():
                rec = funds.setdefault(t, {}) or {}
                info = rec.setdefault("info", {})
                src = info.setdefault("_src", {})
                for k_y, k_g in (("trailingPE", "pe"), ("marketCap", "mcap"), ("trailingEps", "eps"), ("sharesOutstanding", "shares"),
                                 ("sector", "sector"), ("industry", "industry"), ("fiftyTwoWeekHigh", "hi52"), ("fiftyTwoWeekLow", "lo52"),
                                 ("fullTimeEmployees", "employees")):
                    if info.get(k_y) in (None, "", 0) and g.get(k_g) not in (None, ""):
                        info[k_y] = g[k_g]; src[k_y] = "Google Finance"; filled += 1
                if not info.get("longBusinessSummary") and g.get("desc"):
                    info["longBusinessSummary"] = g["desc"]; src["longBusinessSummary"] = "Google Finance / Wikipedia"
                if not info.get("website") and g.get("website"):
                    info["website"] = g["website"]
                for k_ in ("hq", "founded", "ceo"):
                    if g.get(k_):
                        info["_" + k_] = g[k_]
                if info.get("trailingAnnualDividendYield") is None and info.get("dividendYield") is None and g.get("dy") is not None:
                    info["trailingAnnualDividendYield"] = g["dy"]; src["dividendYield"] = "Google Finance"; filled += 1
                c = {}
                for lab, y, gv in (("P/E", info.get("trailingPE") if src.get("trailingPE") is None else None, g.get("pe")),
                                   ("Market cap", info.get("marketCap") if src.get("marketCap") is None else None, g.get("mcap"))):
                    ok = backup.agree(y, gv, 0.15 if lab == "P/E" else 0.10)
                    if ok is not None:
                        c[lab] = {"yahoo": round(y, 2), "google": round(gv, 2), "ok": ok}
                if c or src:
                    checks[t] = {"vs_google": c, "filled": sorted(src)}
            ok_n = sum(1 for v in checks.values() for x in v["vs_google"].values() if x["ok"])
            all_n = sum(len(v["vs_google"]) for v in checks.values())
            log(f"backup: filled {filled} fields from Google Finance; cross-check agreed on {ok_n}/{all_n}")
            SG = backup.sgx_prices()
            for t in uni:
                if t.endswith(".SI") and t[:-3] in SG and t in close and close[t].dropna().size:
                    y, s_ = float(close[t].dropna().iloc[-1]), SG[t[:-3]]
                    checks.setdefault(t, {"vs_google": {}, "filled": []})["vs_sgx"] = {"yahoo": round(y, 4), "sgx": s_, "ok": abs(y / s_ - 1) <= 0.03}
            meta_checks = {"google_agree": ok_n, "google_total": all_n,
                           "sgx_agree": sum(1 for v in checks.values() if v.get("vs_sgx", {}).get("ok")),
                           "sgx_total": sum(1 for v in checks.values() if "vs_sgx" in v)}
            log("sgx price check:", meta_checks)
            meta_checks.update(price_sum)
            for t, n in price_notes.items():
                checks.setdefault(t, {"vs_google": {}, "filled": []})["price"] = n
            # US company filings straight from the SEC: fill missing annual statements, and cross-check a rotating sample
            us = [t for t in deep if "." not in t and t not in is_fund]
            need = [t for t in us if not (funds.get(t) or {}).get("annual")][:250]
            samp = [t for i, t in enumerate(sorted(set(us) - set(need))) if i % 20 == day % 20][:150]
            sec_fill = sec_ok = sec_all = 0
            for t in need + samp:
                A = backup.sec_annual(t)
                if not A:
                    continue
                rec = funds.setdefault(t, {}) or {}
                if t in need:
                    rec["annual"] = A
                    rec.setdefault("info", {}).setdefault("_src", {})["annual"] = "SEC EDGAR"
                    sec_fill += 1
                    continue
                y = (rec.get("annual") or [])[-1:]
                s_ = [a for a in A if y and abs((datetime.fromisoformat(a["period"]) - datetime.fromisoformat(y[0]["period"])).days) <= 10]
                if y and s_:
                    c = {}
                    for k, lab in (("revenue", "Revenue"), ("net", "Net income")):
                        ok = backup.agree(y[0].get(k), s_[0].get(k), 0.02)
                        if ok is not None:
                            c[lab] = {"yahoo": y[0][k], "sec": s_[0][k], "ok": ok}
                            sec_all += 1; sec_ok += ok
                    if c:
                        checks.setdefault(t, {"vs_google": {}, "filled": []})["vs_sec"] = c
            meta_checks.update({"sec_filled": sec_fill, "sec_agree": sec_ok, "sec_total": sec_all})
            log(f"sec: filled {sec_fill} statements; filings cross-check agreed on {sec_ok}/{sec_all}")
            # headlines for companies Yahoo has little news on
            fresh = 0
            for t, u in uni.items():
                rec = funds.get(t) or {}
                def _recent(n):
                    try:
                        return (time.time() - datetime.fromisoformat(str(n.get("ts")).replace("Z", "+00:00")).timestamp()) < 4 * 86400
                    except Exception:
                        return False
                lst = rec.get("news") or []
                if (len(lst) >= 3 and any(_recent(n) for n in lst)) or fresh >= 260 or t in is_fund or t not in deep:
                    continue
                nm = (rec.get("info") or {}).get("longName") or u.get("name") or ""
                items, new = backup.google_news(t, nm, region_of(t))
                fresh += new
                if items:
                    seen = {n.get("title") for n in rec.get("news") or []}
                    rec["news"] = (rec.get("news") or []) + [i for i in items if i["title"] not in seen]
                    funds[t] = rec
            log(f"google news: {fresh} companies refreshed")
        except Exception as e:
            import traceback; traceback.print_exc()
            meta_checks = {}
    else:
        meta_checks = {}
    metrics, sectors = {}, {}
    for t in uni:
        rec = funds.get(t, {}) or {}
        info = rec.get("info", {}) or {}
        sectors[t] = info.get("sector") or uni[t].get("sector") or "Other"
        metrics[t] = fscore.raw_metrics(t, rec, last_px.get(t))
    S, M = fscore.score_all(metrics, sectors)
    pe_med = {}
    for sec, g in M.groupby("sector"):
        e = g["ey"][g["ey"] > 0]
        pe_med[sec] = {"pe": float(np.median(1 / e)) if len(e) >= 5 else None}

    # stability and composite
    rows = {}
    regions = {t: region_of(t) for t in uni}
    vol63 = {t: raw.get(t, {}).get("vol63") for t in uni}
    vs = pd.Series(vol63, dtype=float)
    stab = pd.Series(index=vs.index, dtype=float)
    for reg in set(regions.values()):
        ix = [t for t in vs.index if regions[t] == reg]
        stab.loc[ix] = 100 - vs.loc[ix].rank(pct=True) * 100
    # recent price stats
    c_ff = close.ffill()
    def chg(t, n):
        s = close[t].dropna() if t in close else pd.Series(dtype=float)
        return r2((s.iloc[-1] / s.iloc[-1 - n] - 1) * 100) if len(s) > n else None
    def ytd(t):
        s = close[t].dropna() if t in close else pd.Series(dtype=float)
        if s.empty:
            return None
        prev = s[s.index.year < s.index[-1].year]
        return r2((s.iloc[-1] / prev.iloc[-1] - 1) * 100) if len(prev) else None

    # candlestick patterns firing now
    try:
        o, h, l = px["open"], px["high"], px["low"]
        pat_now = patterns.latest(o[list(set(uni) & set(o.columns))], h[list(set(uni) & set(h.columns))],
                                  l[list(set(uni) & set(l.columns))], close[list(set(uni) & set(close.columns))])
    except Exception as e:
        log("patterns latest failed", e)
        pat_now = {}
    pat_stats = rep.get("patterns", {})

    # news
    stock_news = {t: (funds.get(t, {}) or {}).get("news", []) for t in uni}
    try:
        feed = news.collect(uni, {t: v for t, v in stock_news.items() if v})
    except Exception as e:
        log("news failed", e)
        feed = []
    # ---- FinBERT headline sentiment (feed + per-stock headlines), per-stock news score with recency decay
    now_ts = time.time()
    texts = [it["title"] for it in feed]
    stock_items = [(t, n) for t, lst in stock_news.items() for n in (lst or [])[:5]]
    texts += [n.get("title", "") for _, n in stock_items]
    scores, sent_engine = sentiment.score(texts)
    for it, s_ in zip(feed, scores[:len(feed)]):
        it["sent"] = s_
    for (t, n), s_ in zip(stock_items, scores[len(feed):]):
        n["sent"] = s_
    sent, news_cnt = {}, {}
    def _age_days(ts):
        try:
            return max(0.0, (now_ts - datetime.fromisoformat(str(ts).replace("Z", "+00:00")).timestamp()) / 86400)
        except Exception:
            return 3.0
    seen_titles = {}
    for it in feed:
        for t in it["tickers"]:
            seen_titles.setdefault(t, {})[it["title"]] = (it["sent"], _age_days(it.get("ts")))
    for t, n in stock_items:
        seen_titles.setdefault(t, {})[n.get("title", "")] = (n.get("sent", 0), _age_days(n.get("ts")))
    for t, d in seen_titles.items():
        recent = [(s_, a) for s_, a in d.values() if a <= 5]
        if recent:
            w_ = [np.exp(-a / 2) for _, a in recent]
            sent[t] = float(np.average([s_ for s_, _ in recent], weights=w_))
            news_cnt[t] = len(recent)
    # ---- earnings momentum (post-earnings drift) and analyst revision momentum
    earn_mom, rev_mom, last_surprise, rev_change = {}, {}, {}, {}
    for t in uni:
        rec = funds.get(t, {}) or {}
        ev = [e for e in rec.get("earnings", []) if fscore._num(e.get("act")) is not None and fscore._num(e.get("surprise")) is not None]
        if ev:
            e0 = ev[0]
            try:
                age = (pd.Timestamp.utcnow().tz_localize(None) - pd.Timestamp(e0["date"])).days
            except Exception:
                age = 999
            if age <= 100:
                last_surprise[t] = (fscore._num(e0["surprise"]), e0["date"])
        recs = rec.get("recs") or []
        def net(r):
            tot_ = sum(r.get(k, 0) for k in ("strongBuy", "buy", "hold", "sell", "strongSell")) or 1
            return (2 * r.get("strongBuy", 0) + r.get("buy", 0) - r.get("sell", 0) - 2 * r.get("strongSell", 0)) / tot_
        if len(recs) >= 2:
            rev_change[t] = net(recs[0]) - net(recs[min(2, len(recs) - 1)])
    regions_ = {t: region_of(t) for t in uni}
    for reg in set(regions_.values()):
        ix = [t for t in uni if regions_[t] == reg]
        su = pd.Series({t: last_surprise[t][0] for t in ix if t in last_surprise}, dtype=float).clip(-50, 50)
        for t, v in (su.rank(pct=True) * 100).items():
            earn_mom[t] = float(v)
        rv = pd.Series({t: rev_change[t] for t in ix if t in rev_change}, dtype=float)
        for t, v in (rv.rank(pct=True) * 100).items():
            rev_mom[t] = float(v)
    news_score = {t: 50 + 50 * max(-1, min(1, s_ * min(1, news_cnt.get(t, 0) / 3))) for t, s_ in sent.items()}

    WEIGHTS = {"Fundamentals": 0.40, "Price models": 0.20, "Analysts": 0.15, "Earnings momentum": 0.10, "Stability": 0.10, "News": 0.05}
    total, comp = {}, {}
    ETF_WEIGHTS = {"Price models": 0.40, "Trend": 0.25, "Timing": 0.15, "Income": 0.10, "Cost": 0.10}
    for t in uni:
        an = S.at[t, "analyst"] if t in S.index and not pd.isna(S.at[t, "analyst"]) else None
        if rev_mom.get(t) is not None:
            an = rev_mom[t] if an is None else 0.6 * an + 0.4 * rev_mom[t]
        vals = {"Fundamentals": S.at[t, "fundamental"] if t in S.index and not pd.isna(S.at[t, "value"]) else None,
                "Price models": ml.get(t), "Analysts": an, "Earnings momentum": earn_mom.get(t), "Stability": stab.get(t),
                "News": news_score.get(t)}
        vals = {k: (None if v is None or pd.isna(v) else float(v)) for k, v in vals.items()}
        wsum = sum(WEIGHTS[k] for k, v in vals.items() if v is not None)
        total[t] = sum(WEIGHTS[k] * v for k, v in vals.items() if v is not None) / wsum if wsum else None
        comp[t] = vals
    # ---- asset class, category, themes
    def cls_of(t, info):
        u = uni[t]
        if u.get("etf"):
            return "ETF"
        if u.get("fund") or info.get("quoteType") == "MUTUALFUND":
            return "Fund"
        ind = (info.get("industry") or u.get("industry") or "")
        nm = (info.get("longName") or u.get("name") or "").lower()
        if ind.startswith("REIT") or " reit" in nm or "real estate investment trust" in nm or ("trust" in nm and sectors.get(t) == "Real Estate"):
            return "REIT"
        return "Stock"
    acls, acat, athemes = {}, {}, {}
    for t in uni:
        info = (funds.get(t, {}) or {}).get("info", {}) or {}
        k = cls_of(t, info)
        acls[t] = k
        ind = info.get("industry") or uni[t].get("industry") or ""
        acat[t] = ETF_CAT.get(t) if k == "ETF" else uni[t].get("fcat") if k == "Fund" else (ind if k == "REIT" else None)
        nm = " " + (info.get("longName") or uni[t].get("name") or "").lower() + " "
        th = [name for name, rule in THEMES.items()
              if any(x.lower() in ind.lower() for x in rule["ind"]) or any(x in nm for x in rule["kw"])]
        divs = (funds.get(t, {}) or {}).get("divs", [])
        full = divs[:-1]  # last year is usually partial
        if (len(full) >= 5 and all(full[i]["amt"] > full[i - 1]["amt"] * 1.001 for i in range(1, len(full)))
                and (metrics.get(t, {}).get("dy") or 0) >= 0.015):
            th.append("Dividend growers (5+ yrs)")
        if k == "REIT" and "Data centres" not in th and "Data Center" in ind:
            th.append("Data centres")
        athemes[t] = th
    # ---- ETFs and funds: no company fundamentals, so score on price models, trend, timing, income and cost
    pool = [t for t in uni if acls[t] in ("ETF", "Fund")]
    if pool:
        P_ = pd.DataFrame({t: {"ml": ml.get(t), "mom": raw.get(t, {}).get("mom12_1"), "s200": raw.get(t, {}).get("sma200"),
                               "rsi": raw.get(t, {}).get("rsi14"), "dy": metrics[t].get("dy"),
                               "er": ((funds.get(t, {}) or {}).get("info", {}) or {}).get("netExpenseRatio")} for t in pool}).T.astype(float)
        trend = P_["mom"].rank(pct=True) * 70 + (P_["s200"] > 0) * 30
        timing = 100 - P_["rsi"].rank(pct=True) * 100
        income = P_["dy"].rank(pct=True) * 100
        cost = 100 - P_["er"].rank(pct=True) * 100
        sc_ = (0.40 * P_["ml"].fillna(50) + 0.25 * trend.fillna(50) + 0.15 * timing.fillna(50) + 0.10 * income.fillna(30) + 0.10 * cost.fillna(50))
        for t in pool:
            total[t] = float(sc_[t]) if pd.notna(sc_[t]) else total.get(t)
            comp[t] = {"Price models": P_["ml"].get(t), "Trend": trend.get(t), "Timing": timing.get(t),
                       "Income": income.get(t), "Cost": cost.get(t)}
            comp[t] = {k: (None if v is None or pd.isna(v) else float(v)) for k, v in comp[t].items()}
    tot = pd.Series(total, dtype=float)
    rating = {}
    groups = [[t for t in tot.index if regions[t] == reg and acls.get(t) not in ("ETF", "Fund") and not pd.isna(tot[t])] for reg in set(regions.values())]
    groups.append([t for t in tot.index if acls.get(t) in ("ETF", "Fund") and not pd.isna(tot[t])])
    for ix in groups:
        if not ix:
            continue
        q = tot.loc[ix].rank(pct=True)
        for t in ix:
            v = q[t]
            rating[t] = "Strong Buy" if v > 0.9 else "Buy" if v > 0.75 else "Hold" if v > 0.25 else "Sell" if v > 0.1 else "Strong Sell"

    # strategy screens
    mom = pd.Series({t: raw.get(t, {}).get("mom12_1") for t in uni}, dtype=float)
    s200 = pd.Series({t: raw.get(t, {}).get("sma200") for t in uni}, dtype=float)
    rsi = pd.Series({t: raw.get(t, {}).get("rsi14") for t in uni}, dtype=float)
    strat = {t: [] for t in uni}
    for reg in set(regions.values()):
        ix = [t for t in uni if regions[t] == reg]
        sub = S.reindex(ix)
        momq = mom.reindex(ix).rank(pct=True)
        mcq = sub["mcap"].rank(pct=True)
        dyq = sub["dy"].rank(pct=True)
        volq = vs.reindex(ix).rank(pct=True)
        mf = sub["magic_rank"].rank()
        for t in ix:
            g = lambda k: sub.at[t, k] if t in sub.index and not pd.isna(sub.at[t, k]) else None
            if (g("value") or 0) >= 70: strat[t].append("Value")
            if (momq.get(t) or 0) >= 0.8 and (s200.get(t) or -1) > 0: strat[t].append("Momentum")
            if (g("quality") or 0) >= 70: strat[t].append("Quality")
            if (g("growth") or 0) >= 70: strat[t].append("Growth")
            if (mcq.get(t) or 0) >= 0.8 and (g("quality") or 0) >= 55 and (volq.get(t) or 1) <= 0.6: strat[t].append("Blue chip")
            if (dyq.get(t) or 0) >= 0.75 and (g("quality") or 0) >= 40 and (g("dy") or 0) > 0.02: strat[t].append("Dividend")
            if not pd.isna(mf.get(t, np.nan)) and mf.get(t) <= 25: strat[t].append("Magic formula")
            if (g("fscore") or 0) >= 7: strat[t].append("Piotroski 7+")
            if (volq.get(t) or 1) <= 0.2: strat[t].append("Low volatility")
            if (rsi.get(t) or 50) < 32 and (ml.get(t) or 0) >= 55: strat[t].append("Oversold")

    # calibration bucket for each stock
    def cal_for(p):
        if p is None or pd.isna(p) or not cal:
            return None
        d = min(10, int(p / 10) + 1)
        return next((c for c in cal if c["decile"] == d), None)

    # ---------------------------------------------- write per-stock files and screener
    fx_now = {"USD": 1.0}
    for ccy, sym in FX.items():
        if sym in close.columns and close[sym].dropna().size:
            fx_now[ccy] = float(close[sym].dropna().iloc[-1])
    if fx_now.get("HKD"):
        pass
    def levels(t):
        """Support/resistance, moving averages and ATR for trade plans."""
        try:
            c_ = close[t].dropna()
            h_ = px["high"][t].reindex(c_.index).ffill() if t in px["high"] else c_
            l_ = px["low"][t].reindex(c_.index).ffill() if t in px["low"] else c_
            tr = pd.concat([h_ - l_, (h_ - c_.shift()).abs(), (l_ - c_.shift()).abs()], axis=1).max(axis=1)
            return {"atr": r2(tr.tail(14).mean(), 4), "s20": r2(c_.tail(20).mean(), 4), "s50": r2(c_.tail(50).mean(), 4),
                    "s200": r2(c_.tail(200).mean(), 4) if len(c_) >= 200 else None, "hi20": r2(h_.tail(20).max(), 4),
                    "lo20": r2(l_.tail(20).min(), 4), "rsi": r2(raw.get(t, {}).get("rsi14"), 0),
                    "er": ((funds.get(t, {}) or {}).get("info", {}) or {}).get("netExpenseRatio")}
        except Exception:
            return {}
    # ---- intraday bars (for 1-day / 5-day / 1-month charts) and listed option chains for the most traded US names
    intra, chains = {}, {}
    if not OFFLINE:
        try:
            intra = fetch.download_intraday(sorted(deep))
        except Exception as e:
            log("intraday failed", e)
        oc = fetch.jload(os.path.join(fetch.CACHE, "options.json"), {}) or {}
        chains = {t: v for t, v in oc.items() if t in uni}
        log(f"option chains loaded: {len(chains)}")
    scr = []
    for t, u in uni.items():
        rec = funds.get(t, {}) or {}
        info = rec.get("info", {}) or {}
        if t not in close.columns or close[t].dropna().empty:
            continue
        s = close[t].dropna()
        name = info.get("longName") or info.get("shortName") or u.get("name") or t
        reg = regions[t]
        m = metrics[t]
        sc = S.loc[t].to_dict() if t in S.index else {}
        _web = re.sub(r"^https?://(www\.)?", "", str(info.get("website") or "")).split("/")[0] or None
        item = {"t": t, "n": name, "r": reg, "web": _web, "idx": list(dict.fromkeys(u.get("idx", []))), "sec": sectors[t], "ind": info.get("industry") or u.get("industry"),
                "ccy": info.get("currency") or REGIONS[reg][1], "px": r2(s.iloc[-1], 4), "d1": chg(t, 1), "w1": chg(t, 5), "m1": chg(t, 21),
                "m3": chg(t, 63), "y1": chg(t, 252), "ytd": ytd(t), "mc": info.get("marketCap"), "pe": r2(info.get("trailingPE"), 1),
                "fpe": r2(info.get("forwardPE"), 1), "pb": r2(info.get("priceToBook"), 2), "ps": r2(info.get("priceToSalesTrailing12Months"), 2), "evx": r2(info.get("enterpriseToEbitda"), 1), "p60": (cal_for(ml.get(t)) or {}).get("beat_median"), "e60": (cal_for(ml.get(t)) or {}).get("avg_excess"), "dy": r2(m.get("dy") * 100, 2) if m.get("dy") and m.get("dy") < 0.15 else None,   # >15% is almost always a one-off special payout
                "sc": r2(total.get(t), 0), "rt": rating.get(t, "Hold"), "ml": r2(ml.get(t), 0),
                "fv": r2(sc.get("value"), 0), "fq": r2(sc.get("quality"), 0), "fg": r2(sc.get("growth"), 0),
                "an": r2(sc.get("analyst"), 0), "st": r2(stab.get(t), 0), "fs": m.get("fscore"),
                "vol": r2((vol63.get(t) or 0) * 100, 0) if vol63.get(t) else None, "beta": r2(raw.get(t, {}).get("beta"), 2),
                "ed": (datetime.fromtimestamp(info["earningsTimestamp"], tz=timezone.utc).date().isoformat()
                       if info.get("earningsTimestamp") and 0 < info["earningsTimestamp"] - time.time() < 21 * 86400 else None),
                "vr": r2(raw.get(t, {}).get("volu"), 2),
                "dv": (lambda v: r2(float(v) * float(s.iloc[-1]) / fx_now.get(info.get("currency") or REGIONS[reg][1], 1.0), 0) if v is not None and pd.notna(v) else None)(
                    px["volume"][t].dropna().iloc[-1] if t in px["volume"] and px["volume"][t].dropna().size else None), "inst": r2((info.get("heldPercentInstitutions") or 0) * 100, 0) if info.get("heldPercentInstitutions") else None,
                "short": r2((info.get("shortPercentOfFloat") or 0) * 100, 1) if info.get("shortPercentOfFloat") else None,
                "na": info.get("numberOfAnalystOpinions"), "up": r2(m.get("upside") * 100, 0) if m.get("upside") is not None else None,
                "cls": acls.get(t, "Stock"), "cat": acat.get(t), "th": athemes.get(t, []),
                **levels(t),
                "em": r2(earn_mom.get(t), 0), "ns": r2(news_score.get(t), 0), "nc": news_cnt.get(t, 0),
                "tags": strat[t], "pat": [p["pattern"] for p in pat_now.get(t, [])][:2],
                "sp": [r2(v, 4) for v in s.iloc[-30:].values]}
        scr.append(item)
        # full detail
        o_, h_, l_, v_ = (px[k][t].reindex(s.index) if t in px[k] else None for k in ("open", "high", "low", "volume"))
        ohlc = []
        nbar = 520 if t in deep else 260          # long-tail pages keep one year of daily bars to stay light
        for i, d in enumerate(s.index[-nbar:]):
            j = len(s) - min(nbar, len(s)) + i
            ohlc.append([str(d.date()), r2(o_.iloc[j], 4) if o_ is not None else None, r2(h_.iloc[j], 4) if h_ is not None else None,
                         r2(l_.iloc[j], 4) if l_ is not None else None, r2(s.iloc[j], 4),
                         int(v_.iloc[j]) if v_ is not None and pd.notna(v_.iloc[j]) else 0])
        reasons_f = fund_reasons(m, sc, pe_med.get(sectors[t], {}))
        x = X.loc[t].to_dict() if t in X.index else None
        detail = dict(item)
        detail.update({
            "ohlc": ohlc, "intra": intra.get(t), "opts": chains.get(t),
            "info": {k: clean(v) for k, v in info.items()}, "annual": rec.get("annual", []),
            "quarterly": rec.get("quarterly", []), "divs": rec.get("divs", []), "earnings": rec.get("earnings", []),
            "metrics": {k: (r2(v, 4) if isinstance(v, float) else v) for k, v in m.items() if k != "fdet"},
            "fdet": m.get("fdet", []), "magic_rank": r2(sc.get("magic_rank"), 0),
            "ml_reasons": explain_ml(t, x, raw.get(t, {}), coef) if x else [],
            "f_reasons": [{"effect": e, "text": tx} for e, tx in reasons_f],
            "votes": votes.get(t, {}), "calib": cal_for(ml.get(t)),
            "patterns": [dict(p, **{"test": pat_stats.get(p["pattern"], {})}) for p in pat_now.get(t, [])],
            "news": ([{"title": n["title"], "src": n.get("src"), "url": n.get("url"), "ts": n.get("ts"), "sent": n.get("sent"), "img": n.get("img"), "summary": (n.get("summary") or "")[:700]} for n in stock_news.get(t, [])][:8]
                     + [{"title": n["title"], "src": n["src"], "url": n["url"], "ts": n["ts"]} for n in feed if t in n["tickers"]][:6]),
            "sent": r2(sent.get(t), 2) if sent.get(t) is not None else None,
            "evidence": {k: r2(v, 0) for k, v in comp.get(t, {}).items()},
            "weights": ETF_WEIGHTS if acls.get(t) in ("ETF", "Fund") else WEIGHTS,
            "surprise": last_surprise.get(t), "rev_change": r2(rev_change.get(t), 2), "sent_engine": sent_engine,
            "recs": (funds.get(t, {}) or {}).get("recs", []),
            "earns": how_it_earns(name, info, rec.get("annual", [])),
            "summary": info.get("longBusinessSummary"),
            "raw": {k: r2(v, 4) for k, v in raw.get(t, {}).items() if k in ENGINE},
            "check": checks.get(t),
            "hist": hist.get(t),
            "lab": lab_pred.get(t),
        })
        jsave(os.path.join(OUT, "s", t.replace("^", "_") + ".json"), detail)

    # ---------------------------------------------- markets board
    board = []
    for sym, nm, grp, unit in MACRO:
        if sym not in c_ff:
            continue
        s = c_ff[sym].dropna()
        if s.empty:
            continue
        trend = None
        if len(s) >= 200:
            a50, a200 = s.tail(50).mean(), s.tail(200).mean()
            trend = "Uptrend" if s.iloc[-1] > a50 > a200 else "Downtrend" if s.iloc[-1] < a50 < a200 else "Mixed"
        board.append({"t": sym, "n": nm, "g": grp, "u": unit, "px": r2(s.iloc[-1], 4), "d1": chg(sym, 1), "w1": chg(sym, 5), "trend": trend,
                      "hi52": r2(s.tail(252).max(), 4), "lo52": r2(s.tail(252).min(), 4),
                      "m1": chg(sym, 21), "ytd": ytd(sym), "y1": chg(sym, 252),
                      "sp": [r2(v, 4) for v in s.iloc[-120:].values], "dt": [str(d.date()) for d in s.index[-120:]]})
    sectors_out = []
    for sym, nm in SECTORS:
        if sym in c_ff:
            sectors_out.append({"t": sym, "n": nm, "d1": chg(sym, 1), "w1": chg(sym, 5), "m1": chg(sym, 21), "ytd": ytd(sym)})
    fx = {}
    for ccy, sym in FX.items():
        if sym in c_ff and c_ff[sym].dropna().size:
            fx[ccy] = r2(c_ff[sym].dropna().iloc[-1], 6)
    fx["USD"] = 1.0

    if len(scr) < 100:
        log("FATAL: only", len(scr), "stocks scored; refusing to publish a broken site")
        sys.exit(1)
    scr_df = pd.DataFrame(scr)
    try:
        b = brief.make(scr_df, board, sectors_out, feed, rep)
    except Exception as e:
        import traceback; traceback.print_exc()
        b = jload(os.path.join(OUT, "brief.json"), {}) or {"headline": "Market update", "lead": [], "stance": ""}
    try:
        track = brief.update_track(os.path.join(STATE, "track.json"), scr_df, c_ff, fx)
    except Exception as e:
        log("track failed", e)
        track = jload(os.path.join(STATE, "track.json"), {})

    now = datetime.now(timezone.utc)
    jsave(os.path.join(OUT, "screener.json"), {"asof": str(close.index[-1].date()), "rows": scr})
    jsave(os.path.join(OUT, "markets.json"), {"board": board, "sectors": sectors_out, "fx": fx})
    try:
        L = dict(LAB.get("report") or {})
        L["importance"] = lab_imp
        L["live"] = lab_live
        L["versions"] = jload(os.path.join(STATE, "lab_versions.json"), [])
        jsave(os.path.join(OUT, "lab.json"), L)
    except Exception as e:
        log("lab.json failed", repr(e))
    if not OFFLINE:
        try:
            M = macro.fetch(log=log)
            M["sector_sensitivity"] = sens
            M["regimes"] = regimes
            jsave(os.path.join(OUT, "macro.json"), M)
        except Exception as e:
            log("macro failed", repr(e))
    try:
        rated = {r["t"]: (r["n"], r["rt"]) for r in scr}
        bigs = set(scr_df.sort_values("mc", ascending=False).groupby("r").head(60)["t"]) if "mc" in scr_df else set()
        top = news.top_stories(feed, rated, bigs)
        top_reg = {}
        for reg, keyw in (("US", ["US"]), ("SG", ["Singapore"]), ("Asia", ["Asia"]), ("Global", ["Global"]), ("Crypto", ["Crypto"])):
            top_reg[reg] = news.top_stories([x for x in feed if x.get("region") in keyw], rated, bigs, n=8)
    except Exception as e:
        log("top stories failed", e)
        top, top_reg = [], {}
    jsave(os.path.join(OUT, "news.json"), {"top": top, "top_by_region": top_reg, "items": feed[:300]})
    jsave(os.path.join(OUT, "brief.json"), b)
    jsave(os.path.join(OUT, "track.json"), track)
    try:
        lpath = os.path.join(CACHE, "ledger.json")
        ledger = evidence.record(evidence.load(lpath), str(close.index[-1].date()), scr)
        jsave(lpath, ledger)
        jsave(os.path.join(OUT, "ledger.json"), ledger)
        ev = evidence.evaluate(ledger)
        ev["sent_engine"] = sent_engine
        jsave(os.path.join(OUT, "evidence.json"), ev)
    except Exception as e:
        log("evidence failed", e)
    rep_out = {k: v for k, v in rep.items() if k != "ts"}
    rep_out["importance"] = {k: r2(v, 4) for k, v in sorted(importance.items(), key=lambda kv: -kv[1])} if importance else {}
    rep_out["ridge"] = {k: r2(v, 4) for k, v in (coef or {}).items()}
    rep_out["labels"] = {k: list(v) for k, v in LABELS.items()}
    rep_out["pattern_info"] = {k: list(v) for k, v in patterns.PATTERNS.items()}
    jsave(os.path.join(OUT, "model.json"), rep_out)
    ai = jload(os.path.join(STATE, "ai_brief.json"))
    if ai:
        jsave(os.path.join(OUT, "ai_brief.json"), ai)
    jsave(os.path.join(OUT, "meta.json"), {"updated": now.isoformat(), "asof": str(close.index[-1].date()),
                                           "n_stocks": len(scr), "secs": round(time.time() - t_start), "checks": meta_checks})
    log("done", len(scr), "stocks in", round(time.time() - t_start), "s")


if __name__ == "__main__":
    main()
