import json, sys
sys.path.insert(0, "scripts")
import fetch
I = fetch.download_intraday(["AAPL", "D05.SI", "7203.T", "0700.HK", "600519.SS"])
O = fetch.option_chains(["AAPL", "SPY"], {"AAPL": 280.0, "SPY": 680.0})
json.dump({"intra": {t: {k: (len(v), v[:2], v[-2:]) for k, v in d.items()} for t, d in I.items()},
           "opts": {t: {"asof": d["asof"], "exp": [(e["d"], len(e["calls"]), len(e["puts"]), e["calls"][:2]) for e in d["exp"]]} for t, d in O.items()}},
          open("probe.json", "w"), indent=1)
