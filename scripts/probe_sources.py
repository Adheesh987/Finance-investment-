"""One-off: save raw pages from backup sources (run on GitHub's servers) for parser testing."""
import json, requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept-Language": "en-US,en;q=0.9"}
out = {}
for q in ["OV8:SGX", "J85:SGX", "700:HKG", "0700:HKG", "981:HKG", "7203:TYO", "601669:SHA", "AAPL:NASDAQ", "ES3:SGX"]:
    try:
        r = requests.get(f"https://www.google.com/finance/quote/{q}", headers=H, timeout=20)
        open("gf_" + q.replace(":", "_") + ".html", "w").write(r.text); out[q] = [r.status_code, len(r.text), r.url]
    except Exception as e:
        out[q] = str(e)
r = requests.get("https://news.google.com/rss/search?q=%22Sheng+Siong%22+when:30d&hl=en-SG&gl=SG&ceid=SG:en", headers=H, timeout=20)
open("gnews.xml", "w").write(r.text)
r = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=H, timeout=30)
open("sgx.json", "w").write(r.text)
json.dump(out, open("probe.json", "w"), indent=1)
