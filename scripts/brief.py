"""Rule-based analyst note, highlights with actions, and the engine's own paper portfolio."""
import json, os, math
from datetime import datetime, timezone
import numpy as np
import pandas as pd

REG_NAME = {"US": "US", "SG": "Singapore", "JP": "Japan", "HK": "Hong Kong", "CN": "China"}


def _b(board, sym):
    return next((x for x in board if x["t"] == sym), None)


def _pc(v, d=1):
    return "n/a" if v is None else f"{v:+.{d}f}%"


def action_for(row, news_title=None):
    """What an investor can do, given our rating and today's move."""
    rt, d1, m1 = row["rt"], row.get("d1") or 0, row.get("m1") or 0
    name = row["n"]
    if rt in ("Strong Buy", "Buy"):
        if d1 <= -2:
            return f"Pullback on a {rt}-rated stock. If you want exposure, consider starting a small position or adding in 2-3 tranches rather than all at once."
        if d1 >= 3 or m1 >= 15:
            return f"Strong move already. Our engine still likes {name}, but avoid chasing: wait for a pullback toward its 50-day average or buy a smaller first slice."
        return f"Rated {rt}. A reasonable candidate to accumulate gradually, sized to your risk profile."
    if rt == "Hold":
        return "No action needed. If you own it, hold; if you don't, there are higher-scoring alternatives in the same market."
    if d1 >= 2:
        return f"Rated {rt}. If you own it, today's strength is a chance to trim or exit."
    return f"Rated {rt}. Avoid buying the dip: weak scores across trend and fundamentals. If you own it, review your reason for holding."


def make(scr, board, sectors, feed, rep):
    now = datetime.now(timezone.utc)
    sp, ndq, vix, tnx = _b(board, "^GSPC"), _b(board, "^IXIC"), _b(board, "^VIX"), _b(board, "^TNX")
    sti, nk, hsi, ssec = _b(board, "^STI"), _b(board, "^N225"), _b(board, "^HSI"), _b(board, "000001.SS")
    gold, oil, btc, dxy = _b(board, "GC=F"), _b(board, "BZ=F"), _b(board, "BTC-USD"), _b(board, "DX-Y.NYB")
    us = scr[scr["r"] == "US"]
    breadth = float((us["d1"] > 0).mean() * 100) if len(us) else None
    sec = sorted([s for s in sectors if s.get("d1") is not None], key=lambda s: s["d1"])

    # regime: trend + fear gauge
    regime, stance = "Balanced", ""
    if sp and len(sp["sp"]) >= 100:
        s = pd.Series([x for x in sp["sp"] if x is not None])
        above = s.iloc[-1] > s.tail(100).mean()
        v = vix["px"] if vix else 20
        if above and v < 18:
            regime = "Risk-on"
            stance = ("Trend is up and fear is low. Stay fully invested in your plan, favour Buy-rated quality and momentum names, "
                      "and keep adding on dips rather than chasing spikes.")
        elif (not above) and v > 25:
            regime = "Defensive"
            stance = ("Trend is down and fear is high. Keep more in cash and short-term bonds, focus on Blue chip and Dividend names, "
                      "and stagger any new buys over several weeks.")
        else:
            regime = "Balanced"
            stance = ("Mixed signals. Keep your core index exposure, add selectively to the highest-scoring stocks, "
                      "and hold some cash for better entry points.")

    lead = []
    if sp:
        mv = sp["d1"] or 0
        verb = "rallied" if mv > 1 else "rose" if mv > 0.2 else "slipped" if mv < -0.2 and mv > -1 else "fell sharply" if mv <= -1 else "were flat"
        lead.append(f"US stocks {verb}: the S&P 500 {_pc(sp['d1'])} and the Nasdaq {_pc(ndq['d1'] if ndq else None)}"
                    + (f", with {breadth:.0f}% of US stocks in our universe higher." if breadth is not None else "."))
    if sec:
        lead.append(f"Best sector: {sec[-1]['n']} ({_pc(sec[-1]['d1'])}); weakest: {sec[0]['n']} ({_pc(sec[0]['d1'])}).")
    asia = [f"{n} {_pc(x['d1'])}" for n, x in (("STI", sti), ("Nikkei", nk), ("Hang Seng", hsi), ("Shanghai", ssec)) if x]
    if asia:
        lead.append("Asia: " + ", ".join(asia) + ".")
    macro = []
    if tnx:
        macro.append(f"US 10-year yield {tnx['px']:.2f}%")
    if vix:
        macro.append(f"VIX {vix['px']:.1f} ({'calm' if vix['px'] < 15 else 'normal' if vix['px'] < 25 else 'stressed'})")
    if dxy:
        macro.append(f"dollar index {_pc(dxy['d1'])}")
    if gold:
        macro.append(f"gold {_pc(gold['d1'])}")
    if oil:
        macro.append(f"Brent {_pc(oil['d1'])}")
    if btc:
        macro.append(f"bitcoin {_pc(btc['d1'])}")
    if macro:
        lead.append("Macro: " + ", ".join(macro) + ".")

    # headline
    movers = scr.dropna(subset=["d1"]).copy()
    movers["big"] = movers.groupby("r")["mc"].rank(pct=True)
    big = movers[movers["big"] >= 0.7]
    top_mv = big.reindex(big["d1"].abs().sort_values(ascending=False).index).head(1)
    hl = f"{regime} market"
    if sp:
        d_ = sp['d1'] or 0
        hl = "US stocks flat" if abs(d_) < 0.05 else f"{'Stocks up' if d_ > 0 else 'Stocks down'} {abs(d_):.1f}%"
        if len(top_mv):
            r0 = top_mv.iloc[0]
            hl += f"; {r0['n']} {'jumps' if r0['d1'] > 0 else 'drops'} {abs(r0['d1']):.1f}%"
        hl += f". Our read: {regime.lower()}."

    # highlights: biggest large-cap movers with matching news and an action
    news_by_t = {}
    for it in feed:
        for t in it.get("tickers", []):
            news_by_t.setdefault(t, it)
    hi = []
    for _, r in big.reindex(big["d1"].abs().sort_values(ascending=False).index).head(14).iterrows():
        n = news_by_t.get(r["t"])
        hi.append({"t": r["t"], "n": r["n"], "r": r["r"], "d1": r["d1"], "rt": r["rt"], "sc": r["sc"],
                   "news": {"title": n["title"], "src": n["src"], "url": n["url"]} if n else None,
                   "do": action_for(r), "tags": r["tags"]})
    # news-led highlights (most mentioned tickers today)
    cnt = {}
    for it in feed[:150]:
        for t in it.get("tickers", []):
            cnt[t] = cnt.get(t, 0) + 1
    buzz = []
    for t, c in sorted(cnt.items(), key=lambda kv: -kv[1])[:10]:
        row = scr[scr["t"] == t]
        if len(row):
            r = row.iloc[0]
            buzz.append({"t": t, "n": r["n"], "count": c, "rt": r["rt"], "sc": r["sc"], "d1": r["d1"],
                         "news": {"title": news_by_t[t]["title"], "src": news_by_t[t]["src"], "url": news_by_t[t]["url"]},
                         "do": action_for(r)})

    picks, avoid = {}, {}
    for reg, g in scr.groupby("r"):
        g = g[g["mc"].fillna(0) >= g["mc"].median()] if g["mc"].notna().sum() > 5 else g
        p = g[g["rt"].isin(["Strong Buy", "Buy"])].sort_values("sc", ascending=False)
        p = p[p.groupby("sec").cumcount() < 2].head(10)  # diversify: max 2 per sector
        picks[reg] = p[["t", "n", "sc", "rt", "d1", "m1", "tags", "px", "ccy"]].to_dict("records")
        a = g[g["rt"].isin(["Strong Sell", "Sell"])].sort_values("sc").head(6)
        avoid[reg] = a[["t", "n", "sc", "rt", "d1", "m1", "tags"]].to_dict("records")
    active, gainers, losers = {}, {}, {}
    for reg, g in scr.groupby("r"):
        cols = ["t", "n", "sc", "rt", "d1", "m1", "dv", "px", "ccy"]
        if "dv" in g:
            active[reg] = g.dropna(subset=["dv"]).sort_values("dv", ascending=False).head(15)[cols].to_dict("records")
        gg = g.dropna(subset=["d1"])
        gainers[reg] = gg.sort_values("d1", ascending=False).head(8)[cols].to_dict("records")
        losers[reg] = gg.sort_values("d1").head(8)[cols].to_dict("records")
    strategies = {}
    for tag in ["Value", "Momentum", "Quality", "Growth", "Blue chip", "Dividend", "Magic formula", "Piotroski 7+", "Low volatility", "Oversold"]:
        g = scr[scr["tags"].apply(lambda x: tag in x)].sort_values("sc", ascending=False)
        g = g[g.groupby("sec").cumcount() < 3].head(12)
        strategies[tag] = g[["t", "n", "r", "sc", "rt", "m1"]].to_dict("records")

    watch = []
    if vix and vix["px"] > 25:
        watch.append({"h": "Fear is elevated", "x": f"VIX at {vix['px']:.1f}. Expect bigger daily swings; size positions smaller."})
    if tnx and tnx.get("d1") is not None and abs(tnx["d1"]) > 2:
        watch.append({"h": "Bond yields moved sharply", "x": f"10-year yield {_pc(tnx['d1'])} today. Big yield moves hit growth stocks and REITs hardest."})
    if oil and oil.get("d1") is not None and abs(oil["d1"]) > 3:
        watch.append({"h": "Oil swing", "x": f"Brent {_pc(oil['d1'])}. Watch energy stocks, airlines and inflation expectations."})
    if btc and btc.get("d1") is not None and abs(btc["d1"]) > 5:
        watch.append({"h": "Crypto volatility", "x": f"Bitcoin {_pc(btc['d1'])}. Crypto-linked stocks will move with it."})
    up = scr.dropna(subset=["ed"]) if "ed" in scr else pd.DataFrame()
    if len(up):
        up = up[up["mc"].fillna(0) > up["mc"].quantile(0.7)].sort_values("ed").head(12)
        for _, r in up.iterrows():
            watch.append({"h": f"{r['n']} reports earnings", "x": f"{r['ed']}. Rated {r['rt']} (score {r['sc']:.0f}). Expect a big move either way.",
                          "t": r["t"]})
    m = rep.get("metrics", {}).get("Ensemble", {})
    return {"ts": now.isoformat(), "headline": hl, "regime": regime, "stance": stance, "lead": lead,
            "highlights": hi[:10], "buzz": buzz, "picks": picks, "active": active, "gainers": gainers, "losers": losers, "avoid": avoid, "strategies": strategies, "watch": watch[:14],
            "engine": {"ic": m.get("ic"), "hit": m.get("ic_hit"), "spread": m.get("spread_ann")}}


def update_track(path, scr, c_ff, fx, start_cash=1_000_000.0, n=20, cost=0.001):
    """The engine's own US$1M paper portfolio: equal-weight top-20 large caps, rebalanced weekly."""
    try:
        st = json.load(open(path))
    except Exception:
        st = {"cash": start_cash, "pos": {}, "hist": [], "trades": [], "last_rebal": None, "start": None}
    asof = str(c_ff.index[-1].date())

    def usd(t, px):
        row = scr[scr["t"] == t]
        ccy = row.iloc[0]["ccy"] if len(row) else "USD"
        return px / fx.get(ccy, 1.0) if fx.get(ccy) else px

    def price(t):
        if t in c_ff and c_ff[t].dropna().size:
            return usd(t, float(c_ff[t].dropna().iloc[-1]))
        return None
    if st["hist"] and st["hist"][-1]["d"] == asof:
        return st
    value = st["cash"] + sum(sh * (price(t) or 0) for t, sh in st["pos"].items())
    bench = {}
    for b in ("^GSPC", "VT"):
        if b in c_ff and c_ff[b].dropna().size:
            bench[b] = float(c_ff[b].dropna().iloc[-1])
    need = st["last_rebal"] is None or (pd.Timestamp(asof) - pd.Timestamp(st["last_rebal"])).days >= 7
    if need:
        g = scr.copy()
        g["mcq"] = g.groupby("r")["mc"].rank(pct=True)
        g = g[(g["mcq"] >= 0.5) & g["rt"].isin(["Strong Buy", "Buy"])].sort_values("sc", ascending=False).head(n)
        target = {r["t"]: value / max(len(g), 1) for _, r in g.iterrows()}
        new_pos, cash = {}, value
        for t in set(st["pos"]) | set(target):
            p = price(t)
            if not p:
                continue
            cur = st["pos"].get(t, 0) * p
            tgt = target.get(t, 0)
            if abs(tgt - cur) > 1:
                st["trades"].append({"d": asof, "t": t, "side": "BUY" if tgt > cur else "SELL", "usd": round(abs(tgt - cur), 2)})
                cash -= abs(tgt - cur) * cost
            if tgt > 0:
                new_pos[t] = tgt / p
        st["cash"] = cash - sum(target.values())
        st["pos"] = new_pos
        st["last_rebal"] = asof
        value = st["cash"] + sum(sh * (price(t) or 0) for t, sh in st["pos"].items())
    if st["start"] is None:
        st["start"] = {"d": asof, "v": value, "bench": bench}
    st["hist"].append({"d": asof, "v": round(value, 2), "b": {k: round(v, 4) for k, v in bench.items()}})
    st["trades"] = st["trades"][-300:]
    json.dump(st, open(path, "w"))
    return st
