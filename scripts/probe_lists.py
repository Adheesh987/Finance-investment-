import json, re, requests, io
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
out = {}
for u in ["https://www.jpx.co.jp/markets/statistics-equities/misc/01.html", "https://www.jpx.co.jp/english/markets/statistics-equities/misc/01.html"]:
    try:
        r = requests.get(u, headers=H, timeout=30); links = re.findall(r'href="([^"]+\.xlsx?)"', r.text); out[u] = [r.status_code, links[:10]]
        for l in links[:1]:
            full = "https://www.jpx.co.jp" + l if l.startswith("/") else l
            x = requests.get(full, headers=H, timeout=60)
            import pandas as pd
            df = pd.read_excel(io.BytesIO(x.content))
            out["jpx_df"] = [full, x.status_code, list(map(str, df.columns)), len(df), df.iloc[:3].astype(str).values.tolist(), df.iloc[:, 3].astype(str).value_counts().to_dict()]
    except Exception as e:
        out[u] = str(e)[:300]
json.dump(out, open("probe.json", "w"), indent=1, ensure_ascii=False)
