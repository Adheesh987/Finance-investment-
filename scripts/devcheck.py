"""Probe free, keyless market data sources from a CI runner (dev only)."""
import requests
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
SEC = {"User-Agent": "Invest Desk research madugulaadheesh@gmail.com"}
U = [
    ("tencent CN/HK/US", "https://qt.gtimg.cn/q=sh600519,sz000001,hk00700,usAAPL,usNVDA,sh000001,hkHSI,usINX,usIXIC,usDJI", UA),
    ("tencent kline", "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=usAAPL.OQ,day,,,5,qfq", UA),
    ("tencent kline hk", "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=hk00700,day,,,5,qfq", UA),
    ("tencent minute", "https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=usAAPL.OQ", UA),
    ("sgx", "https://api.sgx.com/securities/v1.1?excludetypes=bonds", UA),
    ("sgx index", "https://api.sgx.com/indices/v1.0?params=nc,lt,pv,h,l,c,p", UA),
    ("stooq quote", "https://stooq.com/q/l/?s=7203.jp+^nkx+^spx+aapl.us+d05.sg&f=sd2t2ohlcvp&h&e=csv", UA),
    ("stooq hist", "https://stooq.com/q/d/l/?s=7203.jp&i=d", UA),
    ("sec companyfacts", "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json", SEC),
    ("sec tickers", "https://www.sec.gov/files/company_tickers.json", SEC),
    ("nasdaq quote", "https://api.nasdaq.com/api/quote/AAPL/info?assetclass=stocks", {**UA, "Accept": "application/json"}),
    ("nasdaq hist", "https://api.nasdaq.com/api/quote/AAPL/historical?assetclass=stocks&fromdate=2026-11-01&limit=5", {**UA, "Accept": "application/json"}),
    ("google fin", "https://www.google.com/finance/quote/7203:TYO", UA),
    ("jpx/kabutan", "https://kabutan.jp/stock/kabuka?code=7203", UA),
    ("cboe delayed", "https://cdn.cboe.com/api/global/delayed_quotes/quotes/AAPL.json", UA),
    ("treasury", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv", UA),
    ("ecb fx", "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", UA),
    ("yahoo (reference)", "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?range=1d&interval=5m", UA),
]
for name, u, h in U:
    try:
        r = requests.get(u, headers=h, timeout=25)
        b = r.content[:900]
        try:
            b = b.decode("utf-8")
        except Exception:
            b = r.content[:900].decode("gbk", "replace")
        print(f"== {name} {r.status_code} {len(r.content)}B\n{b}\n")
    except Exception as e:
        print(f"== {name} FAIL {e}\n")
