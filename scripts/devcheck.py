"""Probe free, keyless market data sources from a CI runner (dev only)."""
import requests, json
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
r = requests.get("https://qt.gtimg.cn/q=hk00700,usAAPL,usBRK.B,sh000001,hkHSI,usINX,usIXIC,usDJI,jp7203,jpN225,hkHSCEI,usTSLA,sz399001", headers=UA, timeout=20)
for line in r.content.decode("gbk", "replace").split(";"):
    f = line.strip().split("~")
    if len(f) > 35:
        print(f[0][:14], {i: f[i] for i in (2, 3, 4, 5, 6, 30, 33, 34, 35, 36, 37, 45, 46)})
    elif line.strip():
        print("short", line.strip()[:120])
r = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=UA, timeout=30)
P = r.json()["data"]["prices"]
for p in P:
    if p.get("nc") in ("D05", "Z74", "C38U", "ES3"):
        print("SGX", json.dumps(p)[:900])
print("SGX fields", sorted(P[0].keys()))
for u in ["https://api.sgx.com/indices/v1.0?params=nc,lt,pv", "https://api.sgx.com/securities/v1.1/indices", "https://api.sgx.com/indices/v1.0/STI"]:
    try:
        x = requests.get(u, headers=UA, timeout=20); print("== ", u, x.status_code, x.text[:300])
    except Exception as e: print(u, e)
for u in ["https://www.google.com/finance/quote/7203:TYO", "https://www.google.com/finance/quote/NI225:INDEXNIKKEI", "https://www.google.com/finance/quote/STI:INDEXFTSE"]:
    x = requests.get(u, headers=UA, timeout=20)
    import re
    m = re.search(r'data-last-price="([\d.]+)"', x.text); t = re.search(r'data-last-normal-market-timestamp="(\d+)"', x.text)
    pc = re.search(r'Previous close</div>.{0,200}?>([^<]*\d[^<]*)<', x.text, re.S)
    print("GF", u, x.status_code, m and m.group(1), t and t.group(1), pc and pc.group(1))
for u in ["https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=sh600519,day,,,3,qfq", "https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=hk00700",
          "https://api.nasdaq.com/api/quote/SPY/info?assetclass=etf", "https://api.nasdaq.com/api/quote/AAPL/chart?assetclass=stocks"]:
    x = requests.get(u, headers={**UA, "Accept": "application/json"}, timeout=20); print("== ", u, x.status_code, x.text[:500])
