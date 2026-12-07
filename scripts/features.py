"""Point-in-time price features for every stock and date.

All features use only data up to the date they describe, so the model can be
tested honestly with walk-forward validation (no look-ahead).
"""
import numpy as np
import pandas as pd

FEATURES = [
    "r5", "r21", "r63", "r126", "mom12_1", "vol21", "vol63", "dvol63", "hi52", "lo52",
    "sma50", "sma200", "cross", "rsi14", "macd", "beta", "ivol", "skew63", "maxret21",
    "volu", "ldv", "range21", "corr63", "r252", "m_r21", "m_vol21",
]
# candidates from the Dec 2026 research review; production switches to them only if the walk-forward test says so
NEW_PRICE = ["seas", "amihud", "resmom", "mdd252"]
NEW_GROUP = ["imom", "srel126"]
# the feature set the live engine trains on (chosen by the A/B test in research2.py)
FUND_FEATS = ["gpa", "roa", "cfoa", "acc", "ag", "sg", "ep", "bm", "sp", "opm", "dgm"]
# second round (Dec 2026): dividends, payout, ROE, leverage, liquidity, interest cover, share issuance, buybacks, EBITDA/EV
FUND_EXTRA = ["dy", "payout", "roe", "lev", "cr", "icov", "shchg", "byy", "eev"]
FUND_ALL = FUND_FEATS + FUND_EXTRA
ENGINE = list(FEATURES) + FUND_FEATS   # A/B test Dec 2026: IC 0.026 -> 0.037, t 1.3 -> 2.2, net Sharpe 0.45 -> 0.64

LABELS = {
    "r5": ("1-week return", "Short-term reversal: last week's big movers often give some back"),
    "r21": ("1-month return", "Recent 1-month performance"),
    "r63": ("3-month return", "Medium-term trend"),
    "r126": ("6-month return", "6-month momentum"),
    "mom12_1": ("12-month momentum", "Return over the past year excluding the last month, a classic momentum factor"),
    "vol21": ("1-month volatility", "How much the price swings day to day"),
    "vol63": ("3-month volatility", "Price swings over 3 months"),
    "dvol63": ("Downside volatility", "Size of the down days"),
    "hi52": ("Distance from 52-week high", "Stocks near their highs tend to keep leading"),
    "lo52": ("Distance from 52-week low", "How far it has bounced off the low"),
    "sma50": ("vs 50-day average", "Price relative to its 50-day trend line"),
    "sma200": ("vs 200-day average", "Price relative to its long-term trend line"),
    "cross": ("50/200-day trend", "Golden cross (positive) or death cross (negative)"),
    "rsi14": ("RSI (14)", "Overbought above 70, oversold below 30"),
    "macd": ("MACD", "Trend acceleration"),
    "beta": ("Beta", "Sensitivity to the market"),
    "ivol": ("Stock-specific risk", "Volatility not explained by the market"),
    "skew63": ("Return skew", "Lottery-like return pattern"),
    "maxret21": ("Biggest daily gain (1M)", "Lottery effect: big spikes often fade"),
    "volu": ("Volume surge", "Recent trading volume vs normal"),
    "ldv": ("Liquidity", "Average dollar volume traded"),
    "m_r21": ("Market 1-month return", "Market regime"),
    "m_vol21": ("Market volatility", "Market regime"),
    "range21": ("Daily trading range", "Average high-low range: how jumpy intraday trading is"),
    "corr63": ("Correlation with market", "How closely it moves with the S&P 500"),
    "r252": ("12-month return", "Total return over the past year"),
    "seas": ("Seasonality", "How the stock did in the same months of past years (Heston-Sadka)"),
    "amihud": ("Illiquidity", "Price impact per dollar traded (Amihud): thinly traded stocks"),
    "resmom": ("Residual momentum", "12-month momentum after removing the market's effect (Blitz et al.)"),
    "mdd252": ("1-year max drawdown", "Worst peak-to-trough fall over the past year"),
    "imom": ("Industry momentum", "How the stock's industry has done over 6 months (Moskowitz-Grinblatt)"),
    "srel126": ("vs its industry, 6 months", "Stock's 6-month return minus its industry's"),
    "gpa": ("Gross profitability", "Gross profit / total assets (Novy-Marx)"),
    "roa": ("Return on assets", "Net income / total assets"),
    "cfoa": ("Cash flow on assets", "Operating cash flow / total assets"),
    "acc": ("Accruals", "Profit not backed by cash, / assets (Sloan): high is a warning"),
    "ag": ("Asset growth", "Yearly growth in total assets (Cooper-Gulen-Schill): fast growers tend to lag"),
    "sg": ("Sales growth", "Yearly revenue growth"),
    "ep": ("Earnings yield", "Earnings per share / price"),
    "bm": ("Book-to-market", "Book value per share / price (value)"),
    "sp": ("Sales-to-price", "Revenue per share / price"),
    "opm": ("Operating margin", "Operating income / revenue"),
    "dgm": ("Gross margin change", "Change in gross margin vs the year before"),
    "dy": ("Dividend yield", "Dividends per share / price"),
    "payout": ("Payout ratio", "Share of profit paid out as dividends"),
    "roe": ("Return on equity", "Net income / shareholders' equity"),
    "lev": ("Leverage", "Liabilities as a share of total assets"),
    "cr": ("Current ratio", "Current assets / current liabilities: can it pay its bills?"),
    "icov": ("Interest cover", "Operating profit / interest expense"),
    "shchg": ("Share issuance", "Yearly change in share count: issuing shares tends to precede weak returns"),
    "byy": ("Buyback yield", "Money spent buying back shares / market value"),
    "eev": ("EBITDA / EV", "Cash earnings / enterprise value (the inverse of EV/EBITDA)"),
}


def rsi(close, n=14):
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    rs = up / dn.replace(0, np.nan)
    return 100 - 100 / (1 + rs)


def build_raw(close, volume, market, high=None, low=None):
    """Return dict feature -> DataFrame (dates x tickers) of raw values."""
    close = close.astype(float)
    ret = close.pct_change(fill_method=None)
    mret = market.pct_change(fill_method=None).reindex(close.index)
    F = {}
    F["r5"] = close / close.shift(5) - 1
    F["r21"] = close / close.shift(21) - 1
    F["r63"] = close / close.shift(63) - 1
    F["r126"] = close / close.shift(126) - 1
    F["mom12_1"] = close.shift(21) / close.shift(252) - 1
    F["vol21"] = ret.rolling(21, min_periods=15).std() * np.sqrt(252)
    F["vol63"] = ret.rolling(63, min_periods=40).std() * np.sqrt(252)
    F["dvol63"] = ret.where(ret < 0, 0).rolling(63, min_periods=40).std() * np.sqrt(252)
    F["hi52"] = close / close.rolling(252, min_periods=120).max() - 1
    F["lo52"] = close / close.rolling(252, min_periods=120).min() - 1
    s50 = close.rolling(50, min_periods=40).mean()
    s200 = close.rolling(200, min_periods=150).mean()
    F["sma50"] = close / s50 - 1
    F["sma200"] = close / s200 - 1
    F["cross"] = s50 / s200 - 1
    F["rsi14"] = rsi(close)
    e12 = close.ewm(span=12, adjust=False).mean()
    e26 = close.ewm(span=26, adjust=False).mean()
    m = e12 - e26
    F["macd"] = (m - m.ewm(span=9, adjust=False).mean()) / close
    mxy = ret.mul(mret, axis=0).rolling(252, min_periods=120).mean()
    mx = ret.rolling(252, min_periods=120).mean()
    my = mret.rolling(252, min_periods=120).mean()
    var = mret.rolling(252, min_periods=120).var(ddof=0)
    F["beta"] = (mxy - mx.mul(my, axis=0)).div(var, axis=0)
    mv63 = mret.rolling(63, min_periods=40).std() * np.sqrt(252)
    F["ivol"] = np.sqrt((F["vol63"] ** 2 - (F["beta"] ** 2).mul(mv63 ** 2, axis=0)).clip(lower=0))
    F["skew63"] = ret.rolling(63, min_periods=40).skew()
    F["maxret21"] = ret.rolling(21, min_periods=15).max()
    if volume is not None and not volume.empty:
        volume = volume.reindex(index=close.index, columns=close.columns).astype(float)
        F["volu"] = volume.rolling(20, min_periods=10).mean() / volume.rolling(120, min_periods=60).mean()
        F["ldv"] = np.log1p((close * volume).rolling(21, min_periods=10).mean())
    else:
        F["volu"] = close * np.nan
        F["ldv"] = close * np.nan
    # market regime features (same value for all stocks on a date)
    def bcast(s):
        s = s.reindex(close.index)
        return pd.DataFrame(np.repeat(s.values[:, None], close.shape[1], axis=1), index=close.index, columns=close.columns)
    F["m_r21"] = bcast(market / market.shift(21) - 1)
    F["m_vol21"] = bcast(mret.rolling(21).std() * np.sqrt(252))
    F["r252"] = close / close.shift(252) - 1
    if high is not None and low is not None:
        hl = (high.reindex_like(close) - low.reindex_like(close)) / close
        F["range21"] = hl.rolling(21, min_periods=15).mean()
    else:
        F["range21"] = close * np.nan
    # seasonality (Heston-Sadka): returns over the same coming 3-month window in each of the past 3 years
    seas = [close.shift(252 * k - 63) / close.shift(252 * k) - 1 for k in (1, 2, 3)]
    num = sum(s.fillna(0) for s in seas); cnt = sum(s.notna().astype("float32") for s in seas)
    F["seas"] = (num / cnt.replace(0, np.nan)).astype("float32")
    # Amihud illiquidity: average |return| per dollar traded
    if volume is not None and not volume.empty:
        dv = (close * volume).replace(0, np.nan)
        F["amihud"] = np.log1p((ret.abs() / dv).rolling(63, min_periods=40).mean() * 1e9)
    else:
        F["amihud"] = close * np.nan
    # residual momentum: last year's (ex last month) return net of beta x market, scaled by residual volatility
    res = ret - F["beta"].shift(1).mul(mret, axis=0)
    F["resmom"] = res.rolling(231, min_periods=150).sum().shift(21) / (res.rolling(252, min_periods=150).std() * np.sqrt(231))
    # 1-year maximum drawdown
    F["mdd252"] = (close / close.rolling(252, min_periods=120).max() - 1).rolling(252, min_periods=120).min()
    sx = ret.rolling(63, min_periods=40).std()
    sm = mret.rolling(63, min_periods=40).std()
    cxy = ret.mul(mret, axis=0).rolling(63, min_periods=40).mean() - ret.rolling(63, min_periods=40).mean().mul(mret.rolling(63, min_periods=40).mean(), axis=0)
    F["corr63"] = cxy.div(sx.mul(sm, axis=0))
    return F


MARKET_FEATS = {"m_r21", "m_vol21"}
GROUP_FEATS = {"imom", "srel126"}   # need an industry map; filled in panel()/live scoring


def panel(F, close, dates, horizon=21, member=None, groups=None, feats=None):
    """Long panel at sample dates with rank-normalised features and forward labels.
    groups: ticker -> industry code, for industry momentum. feats: list of features to include (default FEATURES)."""
    feats = feats or FEATURES
    fwd = close.shift(-horizon) / close - 1
    rows = []
    for d in dates:
        if d not in close.index:
            continue
        x = {}
        for k in feats:
            if k in GROUP_FEATS:
                continue
            fr = F.get(k)
            x[k] = fr.loc[d] if fr is not None and d in fr.index else pd.Series(np.nan, index=close.columns)
        df = pd.DataFrame(x)
        df["date"] = d
        df["ticker"] = df.index
        df["fwd"] = fwd.loc[d]
        ok = close.loc[d].notna() & F["vol63"].loc[d].notna() & F["r126"].loc[d].notna()
        if member is not None:
            ok &= member(d, df.index)
        rows.append(df[ok.values])
    P = pd.concat(rows, ignore_index=True)
    add_group_feats(P, groups, feats)
    # rank-normalise within each date among eligible stocks only
    for k in feats:
        if k not in MARKET_FEATS:
            P[k] = P.groupby("date")[k].rank(pct=True) - 0.5
    for k in feats:
        if k in MARKET_FEATS:
            P[k] = P[k].astype(float)
        P[k] = P[k].fillna(0.0)
    # excess return vs same-date median and rank target
    g = P.groupby("date")["fwd"]
    P["excess"] = P["fwd"] - g.transform("median")
    P["y_rank"] = g.rank(pct=True) - 0.5
    P["y_cls"] = (P["excess"] > 0).astype(int)
    return P


def add_group_feats(P, groups, feats, date_col="date"):
    """Industry momentum and industry-relative 6-month return, from raw (not yet ranked) r126."""
    if not any(k in feats for k in GROUP_FEATS):
        return
    g = P["ticker"].map(groups or {})
    key = [P[date_col], g]
    med = P.groupby(key)["r126"].transform("median")
    cnt = P.groupby(key)["r126"].transform("count")
    ok = g.notna() & (cnt >= 3)
    P["imom"] = med.where(ok)
    P["srel126"] = (P["r126"] - med).where(ok)
