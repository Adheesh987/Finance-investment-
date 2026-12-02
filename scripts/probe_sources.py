"""One-off check of backup data sources from GitHub's servers. Writes probe.json."""
import json, re, requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept-Language": "en-US,en;q=0.9"}
out = {}
def get(u, **k):
    try:
        r = requests.get(u, headers=H, timeout=20, **k); return r.status_code, r.text
    except Exception as e:
        return -1, str(e)
for q in ["OV8:SGX", "D05:SGX", "J85:SGX", "9868:HKG", "0981:HKG", "AAPL:NASDAQ", "7203:TYO", "601669:SHA"]:
    c, t = get(f"https://www.google.com/finance/quote/{q}")
    rows = dict(re.findall(r'<div class="mfs7Fc">([^<]+)</div>.*?<div class="P6K39c">([^<]+)</div>', t, re.S)) if c == 200 else {}
    price = re.search(r'data-last-price="([^"]+)"', t)
    out["gf_" + q] = {"code": c, "len": len(t), "fields": rows, "price": price.group(1) if price else None, "snip": t[:200] if not rows else ""}
c, t = get("https://api.sgx.com/securities/v1.1?excludetypes=bonds&params=nc,n,lt,mc,pe,dy,sc,v")
out["sgx"] = {"code": c, "len": len(t), "snip": t[:800]}
c, t = get("https://news.google.com/rss/search?q=%22Sheng+Siong%22+when:30d&hl=en-SG&gl=SG&ceid=SG:en")
out["gnews"] = {"code": c, "items": len(re.findall("<item>", t)), "titles": re.findall(r"<title>([^<]+)</title>", t)[:6]}
c, t = get("https://stooq.com/q/l/?s=aapl.us&f=sd2t2ohlcv&h&e=csv")
out["stooq"] = {"code": c, "snip": t[:200]}
json.dump(out, open("probe.json", "w"), indent=1)
print(json.dumps(out, indent=1)[:3000])
