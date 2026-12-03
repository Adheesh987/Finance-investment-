"""Fetch listed option chains in a fresh process (Yahoo's session token tends to expire during the long build).
Picks the most traded US names from the cached price panel and writes .cache/options.json for build.py."""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import pandas as pd
import fetch
from config import POPULAR

path = os.path.join(fetch.CACHE, "ohlcv.pkl")
tickers, px = [], {}
if os.path.exists(path):
    P = pd.read_pickle(path)
    c, v = P["close"], P["volume"]
    us = [t for t in c.columns if "." not in t and not t.startswith("^") and "=" not in t and "-USD" not in t and c[t].dropna().size > 60]
    dv = {t: float((c[t] * v[t]).dropna().iloc[-60:].mean()) for t in us if t in v}
    tickers = sorted(dv, key=lambda t: -dv[t])[:160]
    px = {t: float(c[t].dropna().iloc[-1]) for t in tickers}
if not tickers:
    tickers = [t for t in POPULAR.get("US", [])][:60]
    import yfinance as yf
    px = {t: float(yf.Ticker(t).fast_info["last_price"]) for t in tickers}
out = fetch.option_chains(tickers, px)
fetch.jsave(os.path.join(fetch.CACHE, "options.json"), out)
print("saved", len(out))
