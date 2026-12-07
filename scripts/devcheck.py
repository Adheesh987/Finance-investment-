import requests, json
H = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
r = requests.get("https://tablebuilder.singstat.gov.sg/api/table/tabledata/M213751", params={"limit": 3}, headers=H, timeout=30).json()
d = r.get("Data", {}); print("CPI keys", list(d)[:10]); rows = d.get("row", [])
for x in rows[:2]: print("ROW", x.get("rowText"), x.get("uoM"), (x.get("columns") or [])[-2:])
for kw in ("gross domestic product in chained", "unemployment rate", "singapore overnight rate average", "government securities yield"):
    j = requests.get("https://tablebuilder.singstat.gov.sg/api/table/resourceid", params={"keyword": kw, "searchoption": "all"}, headers=H, timeout=30).json()
    for x in ((j.get("Data") or {}).get("records") or [])[:8]: print("SS", kw[:18], "|", x.get("id"), "|", (x.get("title") or "")[:110])
j = requests.get("https://api.db.nomics.world/v22/series/SCSMICH/MICS?observations=1&format=json", timeout=30).json()
for d in j.get("series", {}).get("docs", []): print("UMICH", d.get("series_code"), d.get("period", [])[-1:], d.get("value", [])[-1:], d.get("series_name"))
b = requests.post("https://api.bls.gov/publicAPI/v1/timeseries/data/", json={"seriesid": ["CUSR0000SA0", "CUSR0000SA0L1E", "WPSFD4", "LNS14000000", "CES0000000001"]}, timeout=30).json()
for s in b.get("Results", {}).get("series", []): print("BLS", s["seriesID"], [(x["year"], x["period"], x["value"]) for x in s["data"][:2]])
print("BLS status", b.get("status"), b.get("message"))
