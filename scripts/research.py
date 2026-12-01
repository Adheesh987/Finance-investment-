"""Full walk-forward research run on point-in-time S&P 500 history."""
import json, sys, time
import numpy as np, pandas as pd
sys.path.insert(0, ".")
from history import load
from features import build_raw, panel, FEATURES
import model

t0 = time.time()
close, vol, hi, lo, spy, member = load(sys.argv[1] if len(sys.argv) > 1 else "/home/claude/data_raw")
print("loaded", close.shape, round(time.time() - t0), "s", flush=True)
F = build_raw(close.astype("float32"), vol.astype("float32"), spy, hi.astype("float32"), lo.astype("float32"))
print("features", round(time.time() - t0), "s", flush=True)
idx = close.index
dates = idx[260::5]
dates = dates[dates >= "2005-01-01"]
P = panel(F, close, dates, member=member)
print("panel", P.shape, round(time.time() - t0), "s", flush=True)
P.to_pickle("/home/claude/data_raw/panel.pkl")
test_years = float(sys.argv[2]) if len(sys.argv) > 2 else 12
O, metrics = model.walk_forward(P, test_years=test_years, step=52, embargo=5, max_train=80000)
w = model.ensemble_weights(metrics)
O["ens"] = model.blend(O, w)
metrics["Ensemble"] = model.evaluate(O, "ens")
cal = model.calibration(O)
O.to_pickle("/home/claude/data_raw/oos.pkl")
json.dump({"metrics": metrics, "weights": w, "calibration": cal}, open("/home/claude/data_raw/report.json", "w"), default=float)
print("ENSEMBLE", {k: metrics["Ensemble"][k] for k in ["ic", "ic_t", "ic_hit", "spread_ann", "ls_sharpe", "auc"]})
print("weights", w)
print("done", round(time.time() - t0), "s")
