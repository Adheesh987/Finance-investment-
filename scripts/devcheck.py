"""Dev check: second-source prices (Tencent, SGX) and SEC filings, on a handful of tickers."""
import sys, os, json
sys.path.insert(0, "scripts")
import pandas as pd
import backup
T = ["AAPL", "BRK-B", "NVDA", "0700.HK", "600519.SS", "000001.SZ", "7203.T", "D05.SI", "Z74.SI"]
H = backup.tencent_histories([t for t in T if not t.endswith(".SI")], days=30)
for t, df in H.items():
    print("hist", t, len(df), df.index[-1].date(), df.iloc[-1].round(2).to_dict())
idx = pd.bdate_range(end=pd.Timestamp.today().normalize(), periods=25)
close = pd.DataFrame({t: H[t]["close"].reindex(idx) for t in H}, index=idx)
close["D05.SI"] = 65.0; close["Z74.SI"] = 4.1
close.loc[close.index[-1], "NVDA"] = None            # missing latest close -> should be filled
close.loc[close.index[-1], "AAPL"] *= 1.10           # wrong latest close -> should be corrected
px = {"close": close, "volume": close * 0 + 1}
print("last rows\n", close.tail(3).round(2).T)
summ, notes = backup.verify_prices(px, T + ["MSFT"])
print(json.dumps(summ)); print(json.dumps(notes, indent=0)[:1500])
for t in ("AAPL", "MSFT", "KO"):
    A = backup.sec_annual(t)
    print("sec", t, len(A or []), json.dumps((A or [])[-1:])[:600])
