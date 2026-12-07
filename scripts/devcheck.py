"""Quick checks of external data sources from CI (the dev sandbox cannot reach them)."""
import json, sys
sys.path.insert(0, "scripts")
import macro
M = macro.fetch()
for s in M["series"]:
    print(f"{s['region']:10s} {s['name'][:40]:40s} {s['last']:>9} {s['unit']:8s} {s['date']} stale={s['stale']}")
print("missing:", M["missing"])
print("curve:", json.dumps(M.get("curve"))[:400])
