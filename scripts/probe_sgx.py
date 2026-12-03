import json, requests, collections
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
P = requests.get("https://api.sgx.com/securities/v1.1?excludetypes=bonds", headers=H, timeout=30).json()["data"]["prices"]
out = {"n": len(P), "types": collections.Counter(p.get("type") for p in P).most_common(), "keys": sorted(P[0].keys()),
       "sample": [p for p in P if p.get("nc") in ("C52", "D05", "OV8", "A17U", "S68", "5E2")],
       "by_type_examples": {t: [p.get("n") for p in P if p.get("type") == t][:8] for t, _ in collections.Counter(p.get("type") for p in P).most_common()}}
json.dump(out, open("probe.json", "w"), indent=1, default=str)
