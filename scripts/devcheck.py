"""Dev check: call the live quotes function the way the site does and show which source answered."""
import requests, json, time
F = "https://irocjdwlfdowqaaemxkx.supabase.co/functions/v1/quotes"
H = {"Origin": "https://adheesh987.github.io"}
S = "AAPL,NVDA,BRK-B,SPY,D05.SI,Z74.SI,C38U.SI,ES3.SI,0700.HK,9988.HK,600519.SS,000001.SZ,7203.T,6758.T,^GSPC,^IXIC,^DJI,^STI,^HSI,^N225,000001.SS,^TNX,GC=F,SGD=X"
r = requests.get(F, params={"s": S}, headers=H, timeout=60)
print(r.status_code)
q = r.json().get("q", {})
for s in S.split(","):
    v = q.get(s)
    print(f"{s:10}", "MISSING" if not v else f"{v.get('src'):16} p={v.get('p')} pc={v.get('pc')} open={v.get('open')} t={time.strftime('%Y-%m-%d %H:%M', time.gmtime(v.get('t') or 0))}Z tz={v.get('tz')}")
for s in ("0700.HK", "AAPL", "D05.SI", "600519.SS"):
    r = requests.get(F, params={"s": s, "bars": "1"}, headers=H, timeout=60).json()["q"].get(s, {})
    b = r.get("bars") or []
    print("bars", s, r.get("barsrc"), len(b), b[:1], b[-1:])
