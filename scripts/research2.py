"""Head-to-head test of engine upgrades on survivorship-free S&P 500 history (runs on GitHub Actions).

Variants (same walk-forward, same models, same dates):
  A  baseline      : today's 26 price features
  B  +price        : drop raw market-regime inputs, add seasonality, illiquidity, residual momentum,
                     max drawdown, industry momentum and industry-relative return
  C  +fundamentals : B plus point-in-time SEC fundamentals (profitability, accruals, asset growth, value)
Also reports every single signal's own rank IC with a t-stat, and returns after trading costs.
Writes research_report.json to OUT (default ./research_out).
"""
import json, os, sys, time
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
import history, model
from features import build_raw, panel, FEATURES, NEW_PRICE, NEW_GROUP, FUND_FEATS, MARKET_FEATS, LABELS
import fundfeat

OUT = os.environ.get("OUT", "research_out")
CACHE = os.environ.get("CACHE", ".cache")
TEST_YEARS = float(os.environ.get("TEST_YEARS", 12))
MODELS = os.environ.get("MODELS", "Ridge,Gradient boosting,LightGBM,LightGBM ranker").split(",")
COST_BP = 10   # one-way trading cost per trade, basis points
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.0f}s]", *a, flush=True)


def turnover_net(O, col, q=0.2, every=13):
    """Top-minus-bottom quintile held a quarter; turnover-based cost, annualised."""
    ds = sorted(O["date"].unique())[::every]
    prev_t = prev_b = None
    gross, net, turns = [], [], []
    for d in ds:
        g = O[O["date"] == d]
        r = g[col].rank(pct=True)
        top, bot = set(g.loc[r > 1 - q, "ticker"]), set(g.loc[r <= q, "ticker"])
        if not top or not bot:
            continue
        sp = g.loc[g["ticker"].isin(top), "fwd"].mean() - g.loc[g["ticker"].isin(bot), "fwd"].mean()
        if prev_t is None:
            to = 1.0
        else:
            to = (1 - len(top & prev_t) / len(top) + 1 - len(bot & prev_b) / len(bot)) / 2
        cost = to * 2 * 2 * COST_BP / 1e4   # both legs, buy and sell
        gross.append(sp); net.append(sp - cost); turns.append(to)
        prev_t, prev_b = top, bot
    g, n = np.array(gross), np.array(net)
    ann = lambda x: float(np.mean(x) * 4) if len(x) else None
    sh = lambda x: float(np.mean(x) / np.std(x) * 2) if len(x) > 4 and np.std(x) > 0 else None
    return {"gross_ann": ann(g), "net_ann": ann(n), "net_sharpe": sh(n), "turnover": float(np.mean(turns[1:])) if len(turns) > 1 else None}


def signal_ic(P, feats):
    out = {}
    for k in feats:
        if k in MARKET_FEATS:
            continue
        ic = P.groupby("date").apply(lambda g: g[k].corr(g["y_rank"], method="spearman") if g[k].std() > 0 else np.nan).dropna()
        if len(ic) < 20:
            continue
        t = ic.mean() / ic.std() * np.sqrt(len(ic) / 13) if ic.std() > 0 else 0
        out[k] = {"name": LABELS.get(k, (k,))[0], "ic": round(float(ic.mean()), 4), "t": round(float(t), 2),
                  "hit": round(float((ic > 0).mean()), 3), "n": int(len(ic))}
    return dict(sorted(out.items(), key=lambda kv: -abs(kv[1]["t"])))


def main():
    os.makedirs(OUT, exist_ok=True)
    hc = history.download(os.path.join(CACHE, "hist"))
    close, vol, hi, lo, spy, member, raw = history.load(hc, with_raw=True)
    log("history", close.shape, "last", close.index[-1].date())
    F = build_raw(close.astype("float32"), vol.astype("float32"), spy, hi.astype("float32"), lo.astype("float32"))
    dates = close.index[260::5]
    dates = dates[dates >= "2005-01-01"]

    sc = os.path.join(CACHE, "sec")
    os.makedirs(sc, exist_ok=True)
    groups, have_fund = {}, False
    try:
        if os.environ.get("NO_SEC"):
            raise RuntimeError("skipped (NO_SEC)")
        t2c = fundfeat.ticker_cik(sc)
        sec = fundfeat.sec_history(sc, log=log)
        ff = fundfeat.fund_frames(sec, t2c, raw.reindex(columns=close.columns), dates)
        F.update(ff)
        cov = np.mean([ff["gpa"].notna().mean(axis=1).mean()])
        log(f"fundamental coverage (avg share of stocks with data): {cov:.2f}")
        have_fund = bool(cov > 0.2)
        ciks = sorted({t2c[c] for c in (str(t).replace(".", "").replace("-", "").upper() for t in close.columns) if c in t2c})
        sic = fundfeat.sic_groups(sc, ciks, log=log)
        for t in close.columns:
            c = t2c.get(str(t).replace(".", "").replace("-", "").upper())
            if c and sic.get(str(c)):
                groups[t] = sic[str(c)]
        log("industry groups for", len(groups), "of", close.shape[1], "tickers")
    except Exception as e:
        log("SEC data unavailable:", repr(e))

    base = list(FEATURES)
    plus = [k for k in FEATURES if k not in MARKET_FEATS] + NEW_PRICE + (NEW_GROUP if groups else [])
    full = plus + (FUND_FEATS if have_fund else [])
    allf = list(dict.fromkeys(base + full))
    P = panel(F, close, dates, horizon=63, member=member, groups=groups, feats=allf)
    log("panel", P.shape)

    report = {"ts": time.time(), "rows": int(len(P)), "dates": int(P["date"].nunique()), "test_years": TEST_YEARS,
              "models": MODELS, "cost_bp": COST_BP, "fund_coverage": have_fund, "groups": len(groups),
              "signals": signal_ic(P, allf), "variants": {}}
    json.dump(report, open(os.path.join(OUT, "research_report.json"), "w"), indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
    for k, v in report["signals"].items():
        log(f"SIGNAL {k:10s} {v['name'][:30]:30s} ic={v['ic']:+.4f} t={v['t']:+.2f} hit={v['hit']:.2f}")
    fund = FUND_FEATS if have_fund else []
    grp = NEW_GROUP if groups else []
    variants = {"A baseline": base, "B +price": plus, "C +fundamentals": full,
                "D baseline+fund": base + fund, "E baseline+fund+price": base + NEW_PRICE + grp + fund,
                "F baseline+fund+industry": base + grp + fund}
    want = os.environ.get("VARIANTS")
    if want:
        variants = {k: v for k, v in variants.items() if k[0] in want}
    for name, feats in variants.items():
        log("=== variant", name, len(feats), "features")
        O, M = model.walk_forward(P, test_years=TEST_YEARS, step=52, embargo=13, max_train=80000, log=log, feats=feats, models=MODELS)
        res = {}
        for k, m in M.items():
            col = "r_Nested ensemble" if k == "Nested ensemble" else "p_" + k
            res[k] = {kk: (round(v, 4) if isinstance(v, float) else v) for kk, v in m.items() if kk != "ic_series"}
            res[k].update(turnover_net(O, col))
        res["_features"] = feats
        # yearly IC of the nested ensemble, to see if it holds up over time
        ic = model._daily_ic(O, "r_Nested ensemble")
        res["_yearly_ic"] = {str(y): round(float(v), 4) for y, v in ic.groupby(pd.to_datetime(ic.index).year).mean().items()}
        report["variants"][name] = res
        json.dump(report, open(os.path.join(OUT, "research_report.json"), "w"), indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
        log(name, "nested:", res["Nested ensemble"])
        log("RESULT", name, json.dumps({k: {kk: x.get(kk) for kk in ("ic", "ic_t", "ic_hit", "spread_ann", "ls_sharpe", "net_ann", "net_sharpe", "turnover")}
                                        for k, x in res.items() if not k.startswith("_")}, default=str))
        log("YEARLY", name, res["_yearly_ic"])
    log("done")


if __name__ == "__main__":
    main()
