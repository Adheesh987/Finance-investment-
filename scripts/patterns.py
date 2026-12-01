"""Japanese candlestick pattern detection (TA-Lib style rules) and an honest back-test.

Each detector works on aligned DataFrames (dates x tickers) of open/high/low/close
and returns a boolean frame. Reversal patterns require the prior trend they reverse.
"""
import numpy as np
import pandas as pd

PATTERNS = {
    # name: (direction, kind, plain explanation)
    "Hammer": ("bull", "reversal", "Small body at the top, long lower wick after a fall: sellers pushed it down but buyers fought back."),
    "Inverted hammer": ("bull", "reversal", "Small body at the bottom, long upper wick after a fall: early sign buyers are testing higher."),
    "Bullish engulfing": ("bull", "reversal", "A green candle whose body swallows the prior red one after a decline."),
    "Piercing line": ("bull", "reversal", "After a red day, it opens lower but closes above the middle of that red body."),
    "Morning star": ("bull", "reversal", "Red candle, small indecisive candle, then a strong green candle: a 3-day bottoming pattern."),
    "Bullish harami": ("bull", "reversal", "A small green body inside the prior big red body: selling is losing steam."),
    "Three white soldiers": ("bull", "continuation", "Three strong green candles in a row, each closing higher."),
    "Shooting star": ("bear", "reversal", "Small body at the bottom, long upper wick after a rise: buyers were rejected."),
    "Hanging man": ("bear", "reversal", "Hammer shape after a rise: a warning that selling is appearing."),
    "Bearish engulfing": ("bear", "reversal", "A red candle whose body swallows the prior green one after a rally."),
    "Dark cloud cover": ("bear", "reversal", "After a green day, it opens higher but closes below the middle of that green body."),
    "Evening star": ("bear", "reversal", "Green candle, small indecisive candle, then a strong red candle: a 3-day topping pattern."),
    "Bearish harami": ("bear", "reversal", "A small red body inside the prior big green body: buying is losing steam."),
    "Three black crows": ("bear", "continuation", "Three strong red candles in a row, each closing lower."),
    "Doji": ("neutral", "indecision", "Open and close almost equal: buyers and sellers in balance, often before a turn."),
}


def detect(o, h, l, c):
    body = (c - o).abs()
    rng = (h - l).replace(0, np.nan)
    upper = h - np.maximum(o, c)
    lower = np.minimum(o, c) - l
    green, red = c > o, c < o
    avg_body = body.rolling(10, min_periods=5).mean()
    prior = c.shift(1) / c.shift(11) - 1  # 10-day trend before today
    down, up = prior < -0.03, prior > 0.03
    o1, c1, h1, l1 = o.shift(1), c.shift(1), h.shift(1), l.shift(1)
    o2, c2 = o.shift(2), c.shift(2)
    b1, b2 = body.shift(1), body.shift(2)
    small = body <= 0.35 * rng
    big = body >= avg_body * 1.1
    hammer_shape = small & (lower >= 2 * body) & (upper <= 0.25 * rng)
    inv_shape = small & (upper >= 2 * body) & (lower <= 0.25 * rng)
    P = {}
    P["Hammer"] = hammer_shape & down
    P["Hanging man"] = hammer_shape & up
    P["Inverted hammer"] = inv_shape & down
    P["Shooting star"] = inv_shape & up
    P["Bullish engulfing"] = down & green & (c1 < o1) & (o <= c1) & (c >= o1) & (body > b1)
    P["Bearish engulfing"] = up & red & (c1 > o1) & (o >= c1) & (c <= o1) & (body > b1)
    P["Piercing line"] = down & (c1 < o1) & green & (o < l1) & (c > (o1 + c1) / 2) & (c < o1)
    P["Dark cloud cover"] = up & (c1 > o1) & red & (o > h1) & (c < (o1 + c1) / 2) & (c > o1)
    star = b1 <= 0.3 * b2
    P["Morning star"] = down & (c2 < o2) & (b2 >= avg_body) & star & green & (c > (o2 + c2) / 2)
    P["Evening star"] = up & (c2 > o2) & (b2 >= avg_body) & star & red & (c < (o2 + c2) / 2)
    P["Bullish harami"] = down & (c1 < o1) & (b1 >= avg_body) & green & (o > c1) & (c < o1)
    P["Bearish harami"] = up & (c1 > o1) & (b1 >= avg_body) & red & (o < c1) & (c > o1)
    g3 = green & green.shift(1, fill_value=False) & green.shift(2, fill_value=False)
    r3 = red & red.shift(1, fill_value=False) & red.shift(2, fill_value=False)
    P["Three white soldiers"] = g3 & (c > c1) & (c1 > c2) & big & (body.shift(1) >= avg_body) & (upper <= 0.25 * rng)
    P["Three black crows"] = r3 & (c < c1) & (c1 < c2) & big & (body.shift(1) >= avg_body) & (lower <= 0.25 * rng)
    P["Doji"] = body <= 0.06 * rng
    return {k: v.fillna(False) for k, v in P.items()}


def backtest(o, h, l, c, adj, horizons=(5, 10, 21), start="2010-01-01"):
    """Average forward excess return (vs same-day cross-sectional mean) after each pattern."""
    P = detect(o, h, l, c)
    out = {}
    for hz in horizons:
        fwd = adj.shift(-hz) / adj - 1
        exc = fwd.sub(fwd.mean(axis=1), axis=0)
        exc = exc[exc.index >= start]
        for name, m in P.items():
            m = m.reindex_like(exc).fillna(False)
            v = exc.where(m).stack().dropna()
            if len(v) < 30:
                continue
            r = out.setdefault(name, {"n": int(len(v))})
            mean, sd = float(v.mean()), float(v.std())
            r[f"ex{hz}"] = mean
            r[f"t{hz}"] = mean / (sd / np.sqrt(len(v))) if sd > 0 else 0.0
            r[f"win{hz}"] = float((v > 0).mean())
    for k, r in out.items():
        d = PATTERNS[k][0]
        t = r.get("t10", 0)
        works = (d == "bull" and r.get("ex10", 0) > 0.002 and t > 2) or (d == "bear" and r.get("ex10", 0) < -0.002 and t < -2)
        r["verdict"] = "Works (small edge)" if works else ("Opposite of textbook" if (d == "bull" and t < -2) or (d == "bear" and t > 2) else "No reliable edge")
    return out


def latest(o, h, l, c, lookback=5):
    """Patterns that fired in the last `lookback` sessions per ticker."""
    P = detect(o.tail(30), h.tail(30), l.tail(30), c.tail(30))
    res = {}
    for name, m in P.items():
        tail = m.tail(lookback)
        for t in tail.columns[tail.any()]:
            d = tail.index[tail[t].values][-1]
            res.setdefault(t, []).append({"pattern": name, "date": str(pd.Timestamp(d).date()), "dir": PATTERNS[name][0]})
    return res
