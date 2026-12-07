"""Load survivorship-bias-free S&P 500 history (github.com/Johnbrick123/sp500-data)."""
import os, time
import numpy as np
import pandas as pd
import requests

REL = "https://github.com/Johnbrick123/sp500-data/releases/latest/download/"


def download(cache=".cache/hist", max_age_h=20):
    os.makedirs(cache, exist_ok=True)
    for f in ("prices.parquet", "membership_intervals.parquet"):
        p = os.path.join(cache, f)
        if os.path.exists(p) and time.time() - os.path.getmtime(p) < max_age_h * 3600:
            continue
        try:
            with requests.get(REL + f, stream=True, timeout=600) as r:
                r.raise_for_status()
                with open(p + ".tmp", "wb") as fh:
                    for chunk in r.iter_content(1 << 20):
                        fh.write(chunk)
            os.replace(p + ".tmp", p)
        except Exception as e:
            print("WARN history download failed", f, e)
    return cache


def load(cache, start="2003-01-01", with_raw=False):
    p = pd.read_parquet(os.path.join(cache, "prices.parquet"),
                        columns=["date", "ticker", "close", "high", "low", "volume", "adj_close"])
    p = p[p["date"] >= start]
    m = pd.read_parquet(os.path.join(cache, "membership_intervals.parquet"))
    m["end"] = m["end"].fillna(pd.Timestamp("2100-01-01"))
    members = set(m.loc[m["end"] >= pd.Timestamp(start), "ticker"])
    etf = p[p["ticker"] == "SPY"]
    p = p[p["ticker"].isin(members)]
    close = p.pivot(index="date", columns="ticker", values="adj_close").sort_index()
    raw = p.pivot(index="date", columns="ticker", values="close").sort_index()
    hi = p.pivot(index="date", columns="ticker", values="high").sort_index() / raw * close
    lo = p.pivot(index="date", columns="ticker", values="low").sort_index() / raw * close
    vol = p.pivot(index="date", columns="ticker", values="volume").sort_index()
    spy = etf[etf["ticker"] == "SPY"].set_index("date")["adj_close"].sort_index()
    by_t = {t: list(zip(g["start"], g["end"])) for t, g in m.groupby("ticker")}

    def member(d, tickers):
        return pd.Series([any(s <= d < e for s, e in by_t.get(t, [])) for t in tickers], index=tickers)

    if with_raw:
        return close, vol, hi, lo, spy, member, raw
    return close, vol, hi, lo, spy, member
