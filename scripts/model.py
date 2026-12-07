"""Walk-forward machine learning engine.

Trains 11 models (linear, regularised, logistic, tree ensembles, boosting, neural nets)
to rank stocks by expected 1-month return relative to the median stock, tests them
out of sample with an expanding walk-forward window and an embargo gap, then
blends the models that proved useful into one ensemble score.
"""
import time
import warnings
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression, Ridge, Lasso, ElasticNet, LogisticRegression
from sklearn.ensemble import (RandomForestRegressor, ExtraTreesRegressor, HistGradientBoostingRegressor,
                              HistGradientBoostingClassifier)
from sklearn.neural_network import MLPRegressor, MLPClassifier
from sklearn.metrics import roc_auc_score

from features import FEATURES

warnings.filterwarnings("ignore")
SEED = 7


def model_zoo():
    zoo = {
        # name: (kind, factory, family, plain description)
        "OLS regression": ("reg", lambda: make_pipeline(StandardScaler(), LinearRegression()), "Linear",
                           "Plain linear regression: a weighted sum of the signals."),
        "Ridge": ("reg", lambda: make_pipeline(StandardScaler(), Ridge(alpha=50.0)), "Linear (regularised)",
                  "Linear regression that shrinks weights to avoid over-fitting noisy data."),
        "Lasso": ("reg", lambda: make_pipeline(StandardScaler(), Lasso(alpha=0.0005, max_iter=5000)), "Linear (regularised)",
                  "Linear regression that switches off weak signals entirely."),
        "Elastic net": ("reg", lambda: make_pipeline(StandardScaler(), ElasticNet(alpha=0.0008, l1_ratio=0.5, max_iter=5000)),
                        "Linear (regularised)", "A blend of Ridge and Lasso."),
        "Logistic regression": ("cls", lambda: make_pipeline(StandardScaler(), LogisticRegression(C=0.05, max_iter=500)),
                                "Classification", "Predicts the probability a stock beats the median stock."),
        "Random forest": ("reg", lambda: RandomForestRegressor(n_estimators=120, max_depth=7, min_samples_leaf=300,
                                                               max_features=0.5, n_jobs=-1, random_state=SEED),
                          "Decision trees", "Hundreds of decision trees voting together; captures non-linear patterns."),
        "Extra trees": ("reg", lambda: ExtraTreesRegressor(n_estimators=120, max_depth=7, min_samples_leaf=300,
                                                           max_features=0.6, n_jobs=-1, random_state=SEED),
                        "Decision trees", "Like a random forest with more randomised splits, often more stable."),
        "Gradient boosting": ("reg", lambda: HistGradientBoostingRegressor(max_depth=4, learning_rate=0.04, max_iter=250,
                                                                         min_samples_leaf=400, l2_regularization=1.0,
                                                                         random_state=SEED),
                              "Boosted trees", "Trees built one after another, each fixing the last one's errors (LightGBM-style)."),
        "Gradient boosting classifier": ("cls", lambda: HistGradientBoostingClassifier(max_depth=4, learning_rate=0.04,
                                                                                     max_iter=250, min_samples_leaf=400,
                                                                                     l2_regularization=1.0, random_state=SEED),
                                         "Boosted trees", "Boosted trees predicting the probability of beating the median."),
        "Neural network": ("reg", lambda: make_pipeline(StandardScaler(), MLPRegressor(hidden_layer_sizes=(32, 16), alpha=1e-3,
                                                                                         learning_rate_init=1e-3, max_iter=80,
                                                                                         early_stopping=True, random_state=SEED)),
                           "Neural network", "A 2-layer neural network (32 and 16 neurons) that learns interactions between signals."),
        "Neural network classifier": ("cls", lambda: make_pipeline(StandardScaler(), MLPClassifier(hidden_layer_sizes=(32, 16), alpha=1e-3,
                                                                                                    max_iter=80, early_stopping=True,
                                                                                                    random_state=SEED)),
                                      "Neural network", "Neural network predicting the probability of beating the median."),
    }
    try:   # LightGBM: the boosted-tree library most used in quant research; the ranker learns the ORDER of returns directly
        import lightgbm as lgb
        zoo["LightGBM"] = ("reg", lambda: lgb.LGBMRegressor(n_estimators=400, learning_rate=0.03, num_leaves=31, min_child_samples=300,
                                                             subsample=0.8, subsample_freq=1, colsample_bytree=0.7, reg_lambda=5.0,
                                                             random_state=SEED, verbose=-1),
                           "Boosted trees", "LightGBM gradient boosting on the rank of future returns.")
        zoo["LightGBM ranker"] = ("rank", lambda: lgb.LGBMRanker(objective="lambdarank", n_estimators=300, learning_rate=0.03, num_leaves=31,
                                                                  min_child_samples=300, subsample=0.8, subsample_freq=1, colsample_bytree=0.7,
                                                                  reg_lambda=5.0, label_gain=list(range(10)), random_state=SEED, verbose=-1),
                                  "Learning to rank", "LightGBM LambdaRank: trained to put next quarter's winners above its losers on each date.")
    except Exception:
        pass
    return zoo


def _fit_predict(kind, factory, Xtr, ytr_reg, ytr_cls, Xte, gtr=None):
    m = factory()
    if kind == "rank":
        # relevance 0-4 by quintile of next-quarter return within each date; groups = dates (sorted)
        lab = np.clip(((ytr_reg + 0.5) * 5).astype(int), 0, 4)
        m.fit(Xtr, lab, group=gtr)
        return m, m.predict(Xte)
    if kind == "reg":
        m.fit(Xtr, ytr_reg)
        return m, m.predict(Xte)
    m.fit(Xtr, ytr_cls)
    return m, m.predict_proba(Xte)[:, 1]


def _daily_ic(df, col):
    out = []
    for d, g in df.groupby("date"):
        if g[col].nunique() > 5 and len(g) > 20:
            out.append((d, spearmanr(g[col], g["fwd"]).correlation))
    return pd.Series(dict(out)).dropna()


def _spread(df, col):
    """Mean forward return of top quintile minus bottom quintile, per date."""
    out = {}
    for d, g in df.groupby("date"):
        if len(g) < 50:
            continue
        q = g[col].rank(pct=True)
        out[d] = g.loc[q > 0.8, "fwd"].mean() - g.loc[q <= 0.2, "fwd"].mean()
    return pd.Series(out)


def evaluate(df, col, overlap=13):
    ic = _daily_ic(df, col)
    sp = _spread(df, col)
    nonover = sp.iloc[::overlap]  # forward returns overlap across weekly samples; thin out for Sharpe
    res = {
        "ic": float(ic.mean()) if len(ic) else None,
        "ic_t": float(ic.mean() / ic.std() * np.sqrt(len(ic) / overlap)) if len(ic) > 8 and ic.std() > 0 else None,
        "ic_hit": float((ic > 0).mean()) if len(ic) else None,
        "spread_m": float(sp.mean()) if len(sp) else None,
        "spread_ann": float(sp.mean() * 52 / overlap) if len(sp) else None,
        "ls_sharpe": float(nonover.mean() / nonover.std() * np.sqrt(52 / overlap)) if len(nonover) > 6 and nonover.std() > 0 else None,
        "n_dates": int(len(ic)),
    }
    try:
        res["auc"] = float(roc_auc_score((df["excess"] > 0).astype(int), df[col]))
    except Exception:
        res["auc"] = None
    res["ic_series"] = [[str(d.date()), round(float(v), 4)] for d, v in ic.items()]
    return res


def walk_forward(P, test_years=2.0, step=52, embargo=13, max_train=90000, log=print, feats=None, models=None):
    """Expanding-window walk-forward. Returns OOS predictions and metrics per model.
    Also builds an honest 'nested' ensemble: each year's blend weights come only from earlier years' results."""
    feats = feats or FEATURES
    zoo = {k: v for k, v in model_zoo().items() if not models or k in models}
    lab = P.dropna(subset=["fwd"]).copy()
    dates = np.array(sorted(lab["date"].unique()))
    n_test = int(test_years * 52)
    start = max(52, len(dates) - n_test)
    folds = []
    i = start
    while i < len(dates):
        folds.append((dates[: max(0, i - embargo)], dates[i: i + step]))
        i += step
    log(f"walk-forward: {len(dates)} dates, {len(folds)} folds, test from {pd.Timestamp(dates[start]).date()}")
    oos = []
    rng = np.random.default_rng(SEED)
    timing = {k: 0.0 for k in zoo}
    for fi, (tr_d, te_d) in enumerate(folds):
        tr = lab[lab["date"].isin(tr_d)]
        te = lab[lab["date"].isin(te_d)].copy()
        if len(tr) < 5000 or te.empty:
            continue
        if len(tr) > max_train:
            # favour recent data: sample with weights rising over time
            w = np.linspace(0.5, 1.5, len(tr))
            idx = rng.choice(len(tr), max_train, replace=False, p=w / w.sum())
            tr = tr.iloc[np.sort(idx)]
        Xtr, Xte = tr[feats].values, te[feats].values
        gtr = tr.groupby("date", sort=False).size().values
        for name, (kind, fac, _, _) in zoo.items():
            t0 = time.time()
            try:
                _, p = _fit_predict(kind, fac, Xtr, tr["y_rank"].values, tr["y_cls"].values, Xte, gtr)
            except Exception as e:
                log("model failed", name, e)
                p = np.zeros(len(te))
            te["p_" + name] = p
            timing[name] += time.time() - t0
        # nested ensemble: weights from folds already finished (no peeking at this fold's results)
        for name in zoo:
            te["r_" + name] = te.groupby("date")["p_" + name].rank(pct=True)
        if oos:
            prior = pd.concat(oos, ignore_index=True)
            ics = {k: _daily_ic(prior, "r_" + k).mean() for k in zoo}
            good = {k: v for k, v in ics.items() if v == v and v > 0}
        else:
            good = {}
        if len(good) < 2:
            good = {k: 1.0 for k in zoo if zoo[k][0] in ("rank", "reg", "cls") and any(s in k for s in ("Gradient", "LightGBM", "forest"))} or {k: 1.0 for k in zoo}
        s_ = sum(good.values())
        te["r_Nested ensemble"] = sum(te["r_" + k] * v / s_ for k, v in good.items())
        oos.append(te)
        log(f"  fold {fi + 1}/{len(folds)} train={len(tr)} test={len(te)} nested weights: " + ", ".join(f"{k} {v / s_:.2f}" for k, v in good.items()))
    O = pd.concat(oos, ignore_index=True)
    metrics = {}
    for name in zoo:
        col = "p_" + name
        # rank within date so regression and probability outputs are comparable
        O["r_" + name] = O.groupby("date")[col].rank(pct=True)
        metrics[name] = evaluate(O, "r_" + name)
        metrics[name]["secs"] = round(timing[name], 1)
        log(f"  {name:30s} IC={metrics[name]['ic']:.4f} t={metrics[name]['ic_t'] or 0:.2f} "
            f"hit={metrics[name]['ic_hit']:.2f} spread/yr={metrics[name]['spread_ann'] or 0:.3f}")
    metrics["Nested ensemble"] = evaluate(O, "r_Nested ensemble")
    log(f"  {'Nested ensemble':30s} IC={metrics['Nested ensemble']['ic']:.4f} t={metrics['Nested ensemble']['ic_t'] or 0:.2f}")
    return O, metrics


def ensemble_weights(metrics):
    """Weight models by out-of-sample IC; drop models without positive, significant skill."""
    good = {k: v["ic"] for k, v in metrics.items() if k not in ("Ensemble", "Nested ensemble") and v["ic"] and v["ic"] > 0 and (v["ic_t"] or 0) > 1.0}
    if len(good) < 2:
        top = sorted([kv for kv in metrics.items() if kv[0] not in ("Ensemble", "Nested ensemble")], key=lambda kv: kv[1]["ic"] or -1, reverse=True)[:3]
        good = {k: max(v["ic"] or 0, 1e-4) for k, v in top}
    s = sum(good.values())
    return {k: v / s for k, v in good.items()}


def blend(df, weights, prefix="r_"):
    return sum(df[prefix + k] * w for k, w in weights.items())


def calibration(O, col="ens", bins=10):
    """How the ensemble score translated into real outcomes in testing."""
    O = O.copy()
    O["bin"] = (O.groupby("date")[col].rank(pct=True) * bins).clip(upper=bins - 1e-9).astype(int)
    g = O.groupby("bin")
    return [{"decile": int(b) + 1, "beat_median": float((x["excess"] > 0).mean()),
             "avg_excess": float(x["excess"].mean()), "n": int(len(x))} for b, x in g]


def train_final(P, weights, latest_X, log=print, max_train=120000, feats=None):
    """Fit selected models on all labelled data and score today's cross-section."""
    feats = feats or FEATURES
    zoo = model_zoo()
    lab = P.dropna(subset=["fwd"])
    if len(lab) > max_train:
        lab = lab.iloc[-max_train:]
    X, yr, yc = lab[feats].values, lab["y_rank"].values, lab["y_cls"].values
    gtr = lab.groupby("date", sort=False).size().values
    preds, importance, ridge_coef = {}, {}, None
    for name, (kind, fac, _, _) in zoo.items():
        try:
            m, p = _fit_predict(kind, fac, X, yr, yc, latest_X[feats].values, gtr)
        except Exception as e:
            log("final fit failed", name, e)
            continue
        preds[name] = pd.Series(p, index=latest_X.index).rank(pct=True)
        if name == "Ridge":
            ridge_coef = dict(zip(feats, m[-1].coef_))
        if name == "Random forest":
            importance = dict(zip(feats, m.feature_importances_))
    ens = sum(preds[k] * w for k, w in weights.items() if k in preds)
    ens = ens.rank(pct=True)
    return ens, preds, importance, ridge_coef
