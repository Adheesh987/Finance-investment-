"""Dev check: which logo sources answer for a sample of tickers."""
import requests, hashlib
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
T = ["AAPL", "BRK-B", "D05.SI", "Z74.SI", "C38U.SI", "5E2.SI", "0700.HK", "9988.HK", "600519.SS", "000001.SZ", "7203.T", "6758.T", "278A.T", "ZZZZQ"]
S = {"fmp": "https://financialmodelingprep.com/image-stock/{t}.png", "parqet": "https://assets.parqet.com/logos/symbol/{t}?format=png",
     "eodhd": "https://eodhd.com/img/logos/{x}/{b}.png"}
EX = {".SI": "SG", ".HK": "HK", ".SS": "SHG", ".SZ": "SHE", ".T": "TSE"}
for t in T:
    suf = next((s for s in EX if t.endswith(s)), ""); b = t[: -len(suf)] if suf else t; x = EX.get(suf, "US")
    row = []
    for k, u in S.items():
        try:
            r = requests.get(u.format(t=t, b=b, x=x), headers=UA, timeout=15)
            row.append(f"{k}:{r.status_code}/{len(r.content)}/{r.headers.get('content-type','')[:10]}/{hashlib.md5(r.content).hexdigest()[:6]}")
        except Exception as e:
            row.append(f"{k}:ERR")
    print(t, " ".join(row))
