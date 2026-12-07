"""ML laboratory: separate models for each forecast horizon, each tested walk-forward before use.

For horizons of 1, 5, 20, 60, 90 and 180 trading days it trains, on survivorship-free S&P 500 history:
  - a LightGBM classifier: probability that a stock beats the median stock over the horizon
  - a LightGBM regressor: expected return relative to the median stock
and reports, out of sample: rank IC, hit rate, AUC, Brier score (vs the 0.25 of always saying 50%), calibration,
MAE / RMSE of the return forecast vs a 'predict zero' baseline, and a simple momentum baseline.
Prediction intervals come from the spread of real outcomes for stocks with similar forecasts in testing.
"""
import hashlib, json, os, time
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.metrics import roc_auc_score

HORIZONS = [1, 5, 20, 60, 90, 180]
SEED = 7


def _lgb(kind):
    import lightgbm as lgb
    kw = dict(n_estimators=300, learning_rate=0.03, num_leaves=31, min_child_samples=300, subsample=0.8, subsample_freq=1,
              colsample_bytree=0.7, reg_lambda=5.0, random_state=SEED, verbose=-1)
    return lgb.LGBMClassifier(**kw) if kind == "cls" else lgb.LGBMRegressor(**kw)


def add_horizons(P, close, horizons=HORIZONS):
    """Forward return vs the same-date median, for every horizon, on the existing panel rows."""
    P = P.copy()
    for h in horizons:
        fwd = (close.shift(-h) / close - 1).stack()
        fwd.index.names = ["date", "ticker"]
        v = pd.Series(fwd.reindex(pd.MultiIndex.from_arrays([P["date"], P["ticker"]])).values, index=P.index)
        P[f"f{h}"] = v - v.groupby(P["date"]).transform("median")
        P[f"f{h}"] = P[f"f{h}"].clip(-1.5, 3)
    return P


def _fit(Xtr, ytr, kind):
    m = _lgb(kind)
    m.fit(Xtr, ytr)
    return m


def walk(P, feats, h, test_years=8, step=52, max_train=80000, log=print):
    """Expanding walk-forward for one horizon; the gap between train and test is at least the horizon."""
    col = f"f{h}"
    lab = P.dropna(subset=[col])
    dates = np.array(sorted(lab["date"].unique()))
    emb = max(2, int(np.ceil(h / 5)) + 1)                       # panel dates are 5 trading days apart
    start = max(52, len(dates) - int(test_years * 52))
    out, rng = [], np.random.default_rng(SEED)
    for i in range(start, len(dates), step):
        tr = lab[lab["date"].isin(dates[: max(0, i - emb)])]
        te = lab[lab["date"].isin(dates[i: i + step])].copy()
        if len(tr) < 5000 or te.empty:
            continue
        if len(tr) > max_train:
            idx = rng.choice(len(tr), max_train, replace=False, p=np.linspace(.5, 1.5, len(tr)) / np.linspace(.5, 1.5, len(tr)).sum())
            tr = tr.iloc[np.sort(idx)]
        X = tr[feats].values
        te["p"] = _fit(X, (tr[col] > 0).astype(int).values, "cls").predict_proba(te[feats].values)[:, 1]
        te["e"] = _fit(X, tr[col].values, "reg").predict(te[feats].values)
        out.append(te)
    if not out:
        return None, None
    O = pd.concat(out, ignore_index=True)
    y = O[col]
    ic = O.groupby("date").apply(lambda g: spearmanr(g["p"], g[col]).correlation if len(g) > 20 else np.nan).dropna()
    icm = O.groupby("date").apply(lambda g: spearmanr(g["r252"], g[col]).correlation if len(g) > 20 and g["r252"].std() > 0 else np.nan).dropna() if "r252" in O else pd.Series(dtype=float)
    ov = max(1, int(np.ceil(h / 5)))                            # overlapping samples shrink the effective count
    win = (y > 0).astype(int)
    # calibration: predicted probability decile -> how often it really beat the median, and the outcome spread
    O["bin"] = pd.qcut(O["p"].rank(method="first"), 10, labels=False)
    cal = [{"bin": int(b) + 1, "p_pred": round(float(g["p"].mean()), 4), "p_real": round(float((g[col] > 0).mean()), 4),
            "lo": round(float(g[col].quantile(.1)), 4), "mid": round(float(g[col].median()), 4), "hi": round(float(g[col].quantile(.9)), 4),
            "p_lo": round(float(g["p"].min()), 4), "p_hi": round(float(g["p"].max()), 4), "n": int(len(g))} for b, g in O.groupby("bin")]
    top, bot = O[O["bin"] >= 8], O[O["bin"] <= 1]
    m = {
        "h": h, "n_test": int(len(O)), "test_from": str(pd.Timestamp(O["date"].min()).date()), "test_to": str(pd.Timestamp(O["date"].max()).date()),
        "ic": round(float(ic.mean()), 4), "ic_t": round(float(ic.mean() / ic.std() * np.sqrt(len(ic) / ov)), 2) if ic.std() > 0 else None,
        "ic_hit": round(float((ic > 0).mean()), 3),
        "hit": round(float(((O["p"] > .5) == (y > 0)).mean()), 4),
        "precision": round(float((y[O["p"] > .5] > 0).mean()), 4) if (O["p"] > .5).any() else None,
        "recall": round(float((O.loc[y > 0, "p"] > .5).mean()), 4),
        "auc": round(float(roc_auc_score(win, O["p"])), 4),
        "brier": round(float(((O["p"] - win) ** 2).mean()), 4), "brier_base": round(float(((win.mean() - win) ** 2).mean()), 4),
        "mae": round(float((O["e"] - y).abs().mean()), 4), "mae_zero": round(float(y.abs().mean()), 4),
        "rmse": round(float(np.sqrt(((O["e"] - y) ** 2).mean())), 4), "rmse_zero": round(float(np.sqrt((y ** 2).mean())), 4),
        "spread": round(float(top[col].mean() - bot[col].mean()), 4),
        "mom_ic": round(float(icm.mean()), 4) if len(icm) else None,
        "cal": cal,
    }
    log(f"  h={h:>3}: IC {m['ic']:+.4f} (t {m['ic_t']}), hit {m['hit']:.3f}, AUC {m['auc']:.3f}, Brier {m['brier']:.4f} vs {m['brier_base']:.4f}, "
        f"MAE {m['mae']:.4f} vs zero {m['mae_zero']:.4f}, momentum IC {m['mom_ic']}")
    return m, cal


def evaluate(P, close, feats, log=print, test_years=8):
    P = add_horizons(P, close)
    res = {}
    for h in HORIZONS:
        try:
            m, _ = walk(P, feats, h, test_years=test_years, log=log)
            if m:
                res[str(h)] = m
        except Exception as e:
            log("lab horizon failed", h, repr(e)[:120])
    lab = P.dropna(subset=["f60"])
    return {"ts": time.time(), "date": time.strftime("%Y-%m-%d"), "horizons": res, "features": feats,
            "version": time.strftime("%Y.%m.%d") + "-" + hashlib.sha1(",".join(feats).encode()).hexdigest()[:6],
            "train_from": str(pd.Timestamp(lab["date"].min()).date()), "train_to": str(pd.Timestamp(lab["date"].max()).date()),
            "rows": int(len(lab)), "universe": "S&P 500 members at each date (survivorship-free), 2005 onward",
            "models": {"classifier": "LightGBM, probability of beating the median stock", "regressor": "LightGBM, return vs the median stock"}}


def predict(P, close, feats, X, report, log=print, max_train=120000):
    """Fit each horizon on all labelled history and score today's stocks. Returns {ticker: {h: {...}}} + importances."""
    P = add_horizons(P, close)
    out, imp = {}, {}
    for h in HORIZONS:
        col, R = f"f{h}", (report.get("horizons") or {}).get(str(h))
        if not R:
            continue
        lab = P.dropna(subset=[col]).iloc[-max_train:]
        try:
            c = _fit(lab[feats].values, (lab[col] > 0).astype(int).values, "cls")
            r = _fit(lab[feats].values, lab[col].values, "reg")
        except Exception as e:
            log("lab final fit failed", h, repr(e)[:100])
            continue
        imp[str(h)] = {k: round(float(v), 4) for k, v in sorted(zip(feats, c.feature_importances_ / max(1, c.feature_importances_.sum())), key=lambda kv: -kv[1])[:12]}
        p, e = c.predict_proba(X[feats].values)[:, 1], r.predict(X[feats].values)
        cal = R["cal"]
        edges = [b["p_hi"] for b in cal]
        for t, pp, ee in zip(X.index, p, e):
            k = min(int(np.searchsorted(edges, pp)), len(cal) - 1)
            b = cal[k]
            out.setdefault(t, {})[str(h)] = {"p": round(float(pp), 3), "p_cal": b["p_real"], "e": round(float(ee), 4),
                                             "lo": b["lo"], "hi": b["hi"], "bin": b["bin"]}
    log("lab predictions for", len(out), "stocks across", len(imp), "horizons")
    return out, imp


def garch_band(ret, days=20):
    """GARCH(1,1) volatility forecast for the next `days` trading days, as an annualised % and a ±1.28 sigma (80%) band."""
    from arch import arch_model
    r = ret.dropna().iloc[-750:] * 100
    if len(r) < 250:
        return None
    res = arch_model(r, mean="Constant", vol="GARCH", p=1, q=1, dist="t", rescale=False).fit(disp="off", show_warning=False)
    f = res.forecast(horizon=days, reindex=False)
    var = float(f.variance.values[-1].sum())
    sig = np.sqrt(var) / 100
    hist = float(r.iloc[-63:].std() / 100 * np.sqrt(days))
    sig = float(sig)
    return {"days": days, "sigma": round(sig, 4), "hist_sigma": round(hist, 4), "ann": round(float(np.sqrt(var / days * 252)), 2),
            "lo": round(float(np.exp(-1.2816 * sig) - 1), 4), "hi": round(float(np.exp(1.2816 * sig) - 1), 4),
            "persist": round(float(res.params.get("alpha[1]", 0) + res.params.get("beta[1]", 0)), 3)}


def snapshot(preds, path, keep=200):
    """Save this run's forecasts so they can be scored against what really happened."""
    os.makedirs(path, exist_ok=True)
    day = time.strftime("%Y-%m-%d")
    fn = os.path.join(path, day + ".json.gz")
    if not os.path.exists(fn):
        import gzip
        with gzip.open(fn, "wt") as fh:
            json.dump({t: {h: v["p"] for h, v in hz.items()} for t, hz in preds.items()}, fh)
    files = sorted(f for f in os.listdir(path) if f.endswith(".json.gz"))
    for f in files[:-keep]:
        os.remove(os.path.join(path, f))


def track(path, close, log=print):
    """Live record: for each saved forecast old enough, rank IC and hit rate vs what really happened."""
    if not os.path.isdir(path):
        return {}
    idx = close.index
    res = {}
    import gzip
    for f in sorted(x for x in os.listdir(path) if x.endswith(".json.gz")):
        d = pd.Timestamp(f[:10])
        with gzip.open(os.path.join(path, f), "rt") as fh:
            S = json.load(fh)
        i0 = idx.searchsorted(d)
        for h in HORIZONS:
            i1 = i0 + h
            if i1 >= len(idx) or i0 >= len(idx):
                continue
            p = pd.Series({t: v.get(str(h)) for t, v in S.items() if v.get(str(h)) is not None and t in close.columns})
            if len(p) < 30:
                continue
            fwd = close.iloc[i1][p.index] / close.iloc[i0][p.index] - 1
            ok = fwd.notna()
            if ok.sum() < 30:
                continue
            ex = fwd[ok] - fwd[ok].median()
            r = res.setdefault(str(h), [])
            r.append({"date": f[:10], "ic": round(float(spearmanr(p[ok], ex).correlation), 4), "hit": round(float(((p[ok] > .5) == (ex > 0)).mean()), 4), "n": int(ok.sum())})
    out = {}
    for h, L in res.items():
        L = L[-60:]
        out[h] = {"n_forecasts": len(L), "ic": round(float(np.mean([x["ic"] for x in L])), 4), "hit": round(float(np.mean([x["hit"] for x in L])), 4),
                  "recent": L[-12:], "drift": bool(len(L) >= 8 and np.mean([x["ic"] for x in L[-8:]]) < 0)}
    log("live forecast tracking:", {h: v["n_forecasts"] for h, v in out.items()})
    return out
