"""Core correctness checks: no look-ahead in features, correct ratios, honest walk-forward gaps."""
import os, sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import fundfeat
from features import build_raw, panel, FEATURES


def _prices(n=700, k=40, seed=1):
    rng = np.random.default_rng(seed)
    idx = pd.bdate_range("2015-01-01", periods=n)
    c = pd.DataFrame(100 * np.exp(np.cumsum(rng.normal(0, .015, (n, k)), 0)), index=idx, columns=[f"T{i}" for i in range(k)])
    m = pd.Series(100 * np.exp(np.cumsum(rng.normal(0, .01, n))), index=idx)
    return c, c * 0 + 1e6, m


def test_features_do_not_look_ahead():
    c, v, m = _prices()
    F1 = build_raw(c, v, m, c * 1.01, c * .99)
    c2 = c.copy(); c2.iloc[500:] *= 3        # change only the future
    m2 = m.copy(); m2.iloc[500:] *= 3
    F2 = build_raw(c2, v, m2, c2 * 1.01, c2 * .99)
    d = c.index[499]
    for k in FEATURES:
        a, b = F1[k].loc[d], F2[k].loc[d]
        assert np.allclose(a.fillna(0).values, b.fillna(0).values), f"{k} uses future prices"


def test_labels_are_forward_returns():
    c, v, m = _prices()
    F = build_raw(c, v, m, c * 1.01, c * .99)
    P = panel(F, c, c.index[300:310:5], horizon=21)
    row = P.iloc[0]
    exp = c.loc[:, row["ticker"]].shift(-21).loc[row["date"]] / c.loc[row["date"], row["ticker"]] - 1
    assert abs(row["fwd"] - exp) < 1e-9


def test_ratios():
    cur = {"rev": 120, "gross": 50, "net": 14, "cfo": 13, "opinc": 18, "eps": 1.4, "shares": 10, "assets": 220, "equity": 90, "div": -5}
    prev = {"rev": 100, "gross": 40, "assets": 200, "shares": 10.5}
    R = fundfeat.ratios(cur, prev, 28)
    assert abs(R["gpa"] - 50 / 220) < 1e-9 and abs(R["sg"] - .2) < 1e-9 and abs(R["ep"] - .05) < 1e-9
    assert abs(R["dy"] - .5 / 28) < 1e-9 and R["shchg"] < 0


def test_walk_forward_gap():
    import mlab
    c, v, m = _prices(n=900, k=60)
    F = build_raw(c, v, m, c * 1.01, c * .99)
    P = panel(F, c, c.index[260::5], horizon=21, feats=FEATURES)
    P = mlab.add_horizons(P, c, [20])
    dates = np.array(sorted(P.dropna(subset=["f20"])["date"].unique()))
    emb = int(np.ceil(20 / 5)) + 1
    i = len(dates) - 30
    assert dates[i - emb] + pd.Timedelta(days=28) <= dates[i], "train window must end at least the horizon before testing"


def test_long_history_top_up_handles_duplicate_dates(tmp_path):
    import stockhist
    idx = pd.bdate_range("2020-01-01", periods=600)
    A = pd.DataFrame({"X": np.linspace(10, 20, 600).astype("float32")}, index=idx)
    pd.to_pickle({"adj": A, "close": A}, tmp_path / "long.pkl")
    r = pd.DataFrame({"X": np.linspace(15, 30, 110)}, index=pd.bdate_range(idx[-100], periods=110))
    r = pd.concat([r, r.iloc[-1:]])
    LA, _ = stockhist.long_history(["X"], str(tmp_path), recent=r, log=lambda *a: None)
    assert LA.index.is_unique and LA["X"].iloc[-1] > 20
