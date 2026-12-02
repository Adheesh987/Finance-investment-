"""Live forward test: record every day's verdicts, then measure what actually happened afterwards.

This is the honest scoreboard: no back-test assumptions, just the app's own past calls vs real prices.
"""
import json, os
import numpy as np
import requests

RT = {"Strong Buy": 2, "Buy": 1, "Hold": 0, "Sell": -1, "Strong Sell": -2}
RT_NAME = {v: k for k, v in RT.items()}
LIVE = "https://adheesh987.github.io/Finance-investment-/data/ledger.json"


def load(path):
    try:
        return json.load(open(path))
    except Exception:
        pass
    try:  # cache lost: recover from the published site
        r = requests.get(LIVE, timeout=30)
        if r.ok:
            return r.json()
    except Exception:
        pass
    return {}


def record(ledger, asof, rows, keep=260):
    snap = {}
    for r in rows:
        if r.get("px") and r.get("sc") is not None:
            snap[r["t"]] = [round(r["sc"]), RT.get(r["rt"], 0), r.get("ns"), r.get("em"), r["px"], r["r"]]
    ledger[asof] = snap
    for d in sorted(ledger)[:-keep]:
        del ledger[d]
    return ledger


def evaluate(ledger, horizons=(5, 21, 63)):
    dates = sorted(ledger)
    out = {"since": dates[0] if dates else None, "days": len(dates), "h": {}}
    for h in horizons:
        by_rt = {k: [] for k in RT}
        news_pos, news_neg, em_hi, em_lo = [], [], [], []
        pairs = 0
        for i in range(len(dates) - h):
            a, b = ledger[dates[i]], ledger[dates[i + h]]
            rets = {}
            for t, v in a.items():
                if t in b and v[4] and b[t][4]:
                    rets[t] = (b[t][4] / v[4] - 1, v[5])
            if len(rets) < 50:
                continue
            pairs += 1
            med = {}
            for reg in set(x[1] for x in rets.values()):
                med[reg] = float(np.median([x[0] for x in rets.values() if x[1] == reg]))
            for t, (ret, reg) in rets.items():
                ex = ret - med[reg]
                v = a[t]
                by_rt[RT_NAME[v[1]]].append(ex)
                if v[2] is not None:
                    (news_pos if v[2] >= 70 else news_neg if v[2] <= 30 else []).append(ex)
                if v[3] is not None:
                    (em_hi if v[3] >= 80 else em_lo if v[3] <= 20 else []).append(ex)

        def summ(x, good_up=True):
            if not x:
                return None
            x = np.array(x)
            return {"n": int(len(x)), "avg": float(x.mean()), "hit": float(((x > 0) if good_up else (x < 0)).mean())}
        out["h"][str(h)] = {"periods": pairs,
                            "rating": {k: summ(v, RT[k] >= 0) for k, v in by_rt.items()},
                            "news_pos": summ(news_pos), "news_neg": summ(news_neg, False),
                            "earn_hi": summ(em_hi), "earn_lo": summ(em_lo, False)}
    return out
