import json, requests, io
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
out = {}
def t(name, url, **kw):
    try:
        r = requests.get(url, headers=H, timeout=40, **kw); out[name] = {"code": r.status_code, "len": len(r.content), "head": r.text[:600] if "xls" not in url else r.content[:8].hex()}
        return r
    except Exception as e:
        out[name] = {"err": str(e)[:200]}
t("nasdaq", "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt")
t("other", "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt")
r = t("hkex", "https://www.hkex.com.hk/eng/services/trading/securities/securitieslists/ListOfSecurities.xlsx")
r2 = t("jpx", "https://www.jpx.co.jp/markets/statistics-equities/misc/tvdivq0000001vg2-att/data_j.xls")
t("em_cn", "https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=5&po=1&np=1&fltt=2&invt=2&fid=f6&fs=m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23&fields=f12,f14,f6,f2")
t("sse", "https://query.sse.com.cn/sseQuery/commonQuery.do?sqlId=COMMON_SSE_CP_GPJCTPZ_GPLB_GP_L&isPagination=false&STOCK_TYPE=1", headers={**H, "Referer": "https://www.sse.com.cn/"})
t("szse", "https://www.szse.cn/api/report/ShowReport?SHOWTYPE=xlsx&CATALOGID=1110&TABKEY=tab1")
try:
    import pandas as pd
    if r is not None and r.status_code == 200:
        df = pd.read_excel(io.BytesIO(r.content), skiprows=2); out["hkex_df"] = [list(map(str, df.columns))[:8], len(df), df.iloc[:3, :5].astype(str).values.tolist(), df.iloc[:, 2].astype(str).value_counts().head(8).to_dict()]
    if r2 is not None and r2.status_code == 200:
        df = pd.read_excel(io.BytesIO(r2.content)); out["jpx_df"] = [list(map(str, df.columns)), len(df), df.iloc[:3].astype(str).values.tolist(), df.iloc[:, 3].astype(str).value_counts().to_dict()]
except Exception as e:
    out["parse_err"] = str(e)[:300]
json.dump(out, open("probe.json", "w"), indent=1, ensure_ascii=False)
