import requests, json
U = "https://api.db.nomics.world/v22/series/{}?observations=1&format=json"
C = ["BLS/cu/CUSR0000SA0", "BLS/cu/CUSR0000SA0L1E", "BLS/wp/WPSFD4", "BLS/wp/WPUFD4", "BLS/ln/LNS14000000", "BLS/ce/CES0000000001",
     "BEA/NIPA-T10101/A191RL-Q", "BEA/NIPA-T10101/T10101-A191RL-Q", "FED/H15/RIFSPFF_N.B", "FED/H15/RIFSPFF_N.M",
     "IMF/IFS/M.SG.PCPI_PC_CP_A_PT", "IMF/IFS/Q.SG.NGDP_R_PC_CP_A_PT", "IMF/IFS/Q.SG.LUR_PT", "IMF/IFS/M.SG.FIMM_PA", "IMF/IFS/M.SG.FIGB_PA",
     "IMF/IFS/M.SG.FIDR_PA", "ECB/EXR/D.USD.EUR.SP00.A"]
for c in C:
    try:
        r = requests.get(U.format(c), timeout=30); j = r.json()
        d = j.get("series", {}).get("docs", [{}])[0]
        p, v = d.get("period", []), d.get("value", [])
        print("OK " if p else "NO ", c, r.status_code, p[-1:] , v[-1:], (d.get("series_name") or "")[:70])
    except Exception as e:
        print("ERR", c, repr(e)[:80])
for q in ("singapore consumer price index", "singapore unemployment rate", "singapore gross domestic product growth", "university of michigan consumer sentiment"):
    try:
        r = requests.get("https://api.db.nomics.world/v22/search", params={"q": q, "limit": 6}, timeout=30).json()
        for x in r.get("results", {}).get("docs", [])[:6]:
            print("SEARCH", q[:25], "|", x.get("provider_code"), x.get("code"), "|", (x.get("name") or "")[:60], x.get("nb_series"))
    except Exception as e:
        print("search err", q, e)
for kw in ("consumer price index", "unemployment rate", "gross domestic product at 2015 market prices"):
    try:
        r = requests.get("https://tablebuilder.singstat.gov.sg/api/table/resourceid", params={"keyword": kw, "searchoption": "all"}, timeout=30, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        j = r.json(); recs = (j.get("Data") or {}).get("records", [])
        for x in recs[:5]: print("SINGSTAT", kw[:20], "|", x.get("id"), "|", (x.get("title") or "")[:80], x.get("frequency"))
    except Exception as e:
        print("singstat err", kw, repr(e)[:100])
