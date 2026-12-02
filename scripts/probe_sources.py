"""One-off check of backup data sources from GitHub's servers. Writes probe.json."""
import json, re, requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept-Language": "en-US,en;q=0.9"}
out = {}
def get(u, **k):
    try:
        r = requests.get(u, headers=H, timeout=20, **k); return r.status_code, r.text
    except Exception as e:
        return -1, str(e)
for q in ["OV8:SGX", "9868:HKG"]:
    c, t = get(f"https://www.google.com/finance/quote/{q}")
    rows = dict(re.findall(r'<div class="mfs7Fc">([^<]+)</div>.*?<div class="P6K39c">([^<]+)</div>', t, re.S)) if c == 200 else {}
    price = re.search(r'data-last-price="([^"]+)"', t)
    ctx = {}
    for lab in ["P/E ratio", "Market cap", "Dividend yield", "Previous close", "Primary exchange", "Sector", "Revenue", "Net profit margin"]:
        i = t.find(">" + lab + "<")
        ctx[lab] = re.sub(r"\s+", " ", t[i - 150:i + 600]) if i > 0 else None
    out["gf_" + q] = {"code": c, "len": len(t), "price": price.group(1) if price else None, "ctx": ctx}
for i, u in enumerate(["https://api.sgx.com/securities/v1.1?excludetypes=bonds", "https://api.sgx.com/securities/v1.1?excludetypes=bonds&params=nc,adjusted-vwap,b,bv,p,c,change_vs_pc,change_vs_pc_percentage,cx,cn,dp,dpc,du,ed,fn,h,iiv,iopv,lt,l,o,p_,pv,ptd,s,sv,trading_time,v_,v,vl,vwap,vwap-currency",
        "https://api.sgx.com/marketmetadata/v2?code=OV8", "https://api.sgx.com/securities/v1.1/stocks/code/OV8"]):
    c, t = get(u)
    out[f"sgx{i}"] = {"code": c, "len": len(t), "snip": t[:1500]}
c, t = get("https://news.google.com/rss/search?q=%22Sheng+Siong%22+when:30d&hl=en-SG&gl=SG&ceid=SG:en")
out["gnews"] = {"code": c, "items": len(re.findall("<item>", t)), "titles": re.findall(r"<title>([^<]+)</title>", t)[:6]}
c, t = get("https://stooq.com/q/l/?s=aapl.us&f=sd2t2ohlcv&h&e=csv")
out["stooq"] = {"code": c, "snip": t[:200]}
json.dump(out, open("probe.json", "w"), indent=1)
print(json.dumps(out, indent=1)[:3000])
