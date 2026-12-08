"""Dev check: SEC filings parse."""
import sys, json
sys.path.insert(0, "scripts")
import backup
for t in ("AAPL", "MSFT", "KO", "BRK-B", "JPM"):
    A = backup.sec_annual(t) or []
    print("sec", t, len(A), [(a["period"], round((a.get("revenue") or 0) / 1e9, 1), round((a.get("net") or 0) / 1e9, 1), round((a.get("fcf") or 0) / 1e9, 1)) for a in A])
