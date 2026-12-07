import json, sys
sys.path.insert(0, "scripts")
import macro
M = macro.fetch()
for s in M["series"]:
    print(f"S {s['region']:10s} {s['name'][:40]:40s} {s['last']:>9} {s['unit']:8s} {s['date']} stale={s['stale']} n={len(s['hist'])} {s['source']}")
print("MISSING", M["missing"])
print("CURVE", json.dumps(M.get("curve"))[:500])
