"""Static configuration: universes, macro tickers, news feeds."""

# Straits Times Index constituents (Yahoo symbols). Used as a fallback if Wikipedia scraping fails.
STI = {
    "D05.SI": "DBS Group", "O39.SI": "OCBC Bank", "U11.SI": "UOB", "Z74.SI": "Singtel",
    "S63.SI": "ST Engineering", "C6L.SI": "Singapore Airlines", "BN4.SI": "Keppel",
    "C38U.SI": "CapitaLand Integrated Commercial Trust", "A17U.SI": "CapitaLand Ascendas REIT",
    "9CI.SI": "CapitaLand Investment", "G13.SI": "Genting Singapore", "Y92.SI": "Thai Beverage",
    "BS6.SI": "Yangzijiang Shipbuilding", "U96.SI": "Sembcorp Industries", "5E2.SI": "Seatrium",
    "S68.SI": "Singapore Exchange", "F34.SI": "Wilmar International", "J36.SI": "Jardine Matheson",
    "H78.SI": "Hongkong Land", "C07.SI": "Jardine Cycle & Carriage", "V03.SI": "Venture Corp",
    "N2IU.SI": "Mapletree Pan Asia Commercial Trust", "M44U.SI": "Mapletree Logistics Trust",
    "ME8U.SI": "Mapletree Industrial Trust", "U14.SI": "UOL Group", "C09.SI": "City Developments",
    "BUOU.SI": "Frasers Logistics & Commercial Trust", "J69U.SI": "Frasers Centrepoint Trust",
    "D01.SI": "DFI Retail Group", "S58.SI": "SATS",
}

# Fallbacks if Wikipedia tables can't be parsed (largest names only)
NIKKEI_FALLBACK = {"7203.T": "Toyota Motor", "6758.T": "Sony Group", "8306.T": "Mitsubishi UFJ Financial", "6861.T": "Keyence",
    "9984.T": "SoftBank Group", "6501.T": "Hitachi", "8035.T": "Tokyo Electron", "9983.T": "Fast Retailing", "4063.T": "Shin-Etsu Chemical",
    "9432.T": "NTT", "8316.T": "Sumitomo Mitsui Financial", "6098.T": "Recruit Holdings", "7974.T": "Nintendo", "8058.T": "Mitsubishi Corp",
    "8001.T": "Itochu", "4568.T": "Daiichi Sankyo", "6367.T": "Daikin", "7267.T": "Honda Motor", "6902.T": "Denso", "4502.T": "Takeda",
    "9433.T": "KDDI", "8766.T": "Tokio Marine", "6981.T": "Murata", "6857.T": "Advantest", "7741.T": "Hoya", "8411.T": "Mizuho Financial",
    "6954.T": "Fanuc", "4519.T": "Chugai Pharmaceutical", "8031.T": "Mitsui & Co", "6273.T": "SMC"}
HSI_FALLBACK = {"0700.HK": "Tencent", "9988.HK": "Alibaba", "0005.HK": "HSBC", "1299.HK": "AIA Group", "0939.HK": "China Construction Bank",
    "1398.HK": "ICBC", "3690.HK": "Meituan", "0941.HK": "China Mobile", "1810.HK": "Xiaomi", "0388.HK": "HKEX", "2318.HK": "Ping An",
    "9618.HK": "JD.com", "1211.HK": "BYD", "0883.HK": "CNOOC", "3988.HK": "Bank of China", "0016.HK": "Sun Hung Kai Properties",
    "1024.HK": "Kuaishou", "9999.HK": "NetEase", "0002.HK": "CLP Holdings", "0011.HK": "Hang Seng Bank", "2020.HK": "Anta Sports",
    "0027.HK": "Galaxy Entertainment", "1109.HK": "China Resources Land", "0001.HK": "CK Hutchison", "2388.HK": "BOC Hong Kong"}
CN_FALLBACK = {"600519.SS": "Kweichow Moutai", "601318.SS": "Ping An Insurance", "600036.SS": "China Merchants Bank", "601398.SS": "ICBC (A)",
    "600900.SS": "China Yangtze Power", "601166.SS": "Industrial Bank", "600276.SS": "Jiangsu Hengrui", "601012.SS": "LONGi Green Energy",
    "600030.SS": "CITIC Securities", "601288.SS": "Agricultural Bank of China", "600887.SS": "Yili", "601857.SS": "PetroChina",
    "600309.SS": "Wanhua Chemical", "601899.SS": "Zijin Mining", "600028.SS": "Sinopec", "601088.SS": "China Shenhua",
    "603259.SS": "WuXi AppTec", "600690.SS": "Haier Smart Home", "601628.SS": "China Life", "600031.SS": "Sany Heavy",
    "300750.SZ": "CATL", "000858.SZ": "Wuliangye", "000333.SZ": "Midea Group", "002594.SZ": "BYD (A)", "000651.SZ": "Gree Electric"}

# Popular, heavily traded names that sit outside the main indices (or that retail investors follow closely)
POPULAR = {
    "US": {"COIN": "Coinbase", "HOOD": "Robinhood", "MSTR": "Strategy (MicroStrategy)", "SOFI": "SoFi Technologies",
           "RIVN": "Rivian", "ARM": "Arm Holdings", "SNOW": "Snowflake", "RBLX": "Roblox", "U": "Unity Software",
           "AFRM": "Affirm", "RDDT": "Reddit", "NU": "Nu Holdings", "SE": "Sea Limited", "GRAB": "Grab Holdings",
           "BABA": "Alibaba (US ADR)", "PDD": "PDD Holdings", "TSM": "TSMC (US ADR)", "ASML": "ASML (US ADR)",
           "NIO": "NIO", "LCID": "Lucid", "SHOP": "Shopify", "SPOT": "Spotify", "CVNA": "Carvana", "IONQ": "IonQ",
           "RKLB": "Rocket Lab", "ASTS": "AST SpaceMobile", "OKLO": "Oklo", "SOUN": "SoundHound AI", "MARA": "MARA Holdings",
           "GME": "GameStop", "AMC": "AMC Entertainment", "FUTU": "Futu (moomoo)", "TIGR": "UP Fintech (Tiger)"},
    "SG": {"AIY.SI": "iFAST Corp", "558.SI": "UMS Integration", "E28.SI": "Frencken Group", "MZH.SI": "Nanofilm",
           "OYY.SI": "PropNex", "S08.SI": "Singpost", "TQ5.SI": "Frasers Property", "AJBU.SI": "Keppel DC REIT",
           "K71U.SI": "Keppel REIT", "AU8U.SI": "CapitaLand China Trust", "CJLU.SI": "NetLink NBN Trust",
           "Q0F.SI": "IHH Healthcare", "S51.SI": "Seatrium (legacy)", "BSL.SI": "Raffles Medical", "P8Z.SI": "Bumitama Agri",
           "5DD.SI": "Micro-Mechanics", "BN2.SI": "Valuetronics", "F99.SI": "Fraser & Neave", "OV8.SI": "Sheng Siong"},
    "JP": {"7011.T": "Mitsubishi Heavy Industries", "6146.T": "Disco", "285A.T": "Kioxia", "5803.T": "Fujikura",
           "6526.T": "Socionext", "4385.T": "Mercari", "9434.T": "SoftBank Corp", "7203.T": "Toyota Motor", "8058.T": "Mitsubishi Corp"},
    "HK": {"9888.HK": "Baidu", "2015.HK": "Li Auto", "9868.HK": "XPeng", "9866.HK": "NIO (HK)", "6618.HK": "JD Health",
           "1801.HK": "Innovent Biologics", "0981.HK": "SMIC", "2331.HK": "Li Ning", "6690.HK": "Haier Smart Home (H)"},
    "CN": {"688981.SS": "SMIC (A)", "601127.SS": "Seres", "300059.SZ": "East Money", "002475.SZ": "Luxshare", "300308.SZ": "Zhongji Innolight"},
}

REGIONS = {  # region -> (local index used as the market factor, currency)
    "US": ("^GSPC", "USD"), "SG": ("^STI", "SGD"), "JP": ("^N225", "JPY"), "HK": ("^HSI", "HKD"), "CN": ("000001.SS", "CNY"),
}
FX = {"SGD": "SGD=X", "JPY": "JPY=X", "HKD": "HKD=X", "CNY": "CNY=X"}  # quoted as units per USD

DOW_FALLBACK = ["AAPL", "AMGN", "AMZN", "AXP", "BA", "CAT", "CRM", "CSCO", "CVX", "DIS", "GS", "HD",
                "HON", "IBM", "JNJ", "JPM", "KO", "MCD", "MMM", "MRK", "MSFT", "NKE", "NVDA", "PG",
                "SHW", "TRV", "UNH", "V", "VZ", "WMT"]

# Markets board: indices, rates, FX, commodities, crypto, key ETFs
MACRO = [
    # (symbol, display name, group, unit)
    ("^GSPC", "S&P 500", "US indices", "pts"),
    ("^IXIC", "Nasdaq Composite", "US indices", "pts"),
    ("^NDX", "Nasdaq 100", "US indices", "pts"),
    ("^DJI", "Dow Jones", "US indices", "pts"),
    ("^RUT", "Russell 2000", "US indices", "pts"),
    ("^VIX", "VIX fear gauge", "US indices", "pts"),
    ("^STI", "Straits Times Index", "Asia & Europe", "pts"),
    ("^HSI", "Hang Seng", "Asia & Europe", "pts"),
    ("^N225", "Nikkei 225", "Asia & Europe", "pts"),
    ("000001.SS", "Shanghai Composite", "Asia & Europe", "pts"),
    ("^BSESN", "India Sensex", "Asia & Europe", "pts"),
    ("^FTSE", "FTSE 100", "Asia & Europe", "pts"),
    ("^GDAXI", "DAX", "Asia & Europe", "pts"),
    ("^IRX", "US 3-month yield", "Rates & FX", "%"),
    ("^FVX", "US 5-year yield", "Rates & FX", "%"),
    ("^TNX", "US 10-year yield", "Rates & FX", "%"),
    ("^TYX", "US 30-year yield", "Rates & FX", "%"),
    ("DX-Y.NYB", "US Dollar Index", "Rates & FX", "pts"),
    ("SGD=X", "USD/SGD", "Rates & FX", "fx"),
    ("EURUSD=X", "EUR/USD", "Rates & FX", "fx"),
    ("JPY=X", "USD/JPY", "Rates & FX", "fx"),
    ("HKD=X", "USD/HKD", "Rates & FX", "fx"),
    ("CNY=X", "USD/CNY", "Rates & FX", "fx"),
    ("GC=F", "Gold", "Commodities", "US$/oz"),
    ("SI=F", "Silver", "Commodities", "US$/oz"),
    ("BZ=F", "Brent crude", "Commodities", "US$/bbl"),
    ("CL=F", "WTI crude", "Commodities", "US$/bbl"),
    ("NG=F", "Natural gas", "Commodities", "US$"),
    ("HG=F", "Copper", "Commodities", "US$/lb"),
    ("PL=F", "Platinum", "Commodities", "US$/oz"),
    ("PA=F", "Palladium", "Commodities", "US$/oz"),
    ("ZC=F", "Corn", "Commodities", "US¢/bu"),
    ("ZW=F", "Wheat", "Commodities", "US¢/bu"),
    ("ZS=F", "Soybeans", "Commodities", "US¢/bu"),
    ("KC=F", "Coffee", "Commodities", "US¢/lb"),
    ("CC=F", "Cocoa", "Commodities", "US$/t"),
    ("SB=F", "Sugar", "Commodities", "US¢/lb"),
    ("HO=F", "Heating oil", "Commodities", "US$/gal"),
    ("RB=F", "Gasoline", "Commodities", "US$/gal"),
    ("BTC-USD", "Bitcoin", "Crypto", "US$"),
    ("ETH-USD", "Ethereum", "Crypto", "US$"),
    ("SOL-USD", "Solana", "Crypto", "US$"),
    ("XRP-USD", "XRP", "Crypto", "US$"),
    ("BNB-USD", "BNB", "Crypto", "US$"),
    ("SPY", "SPDR S&P 500 ETF", "ETFs", "US$"),
    ("QQQ", "Invesco QQQ (Nasdaq 100)", "ETFs", "US$"),
    ("ES3.SI", "SPDR STI ETF", "ETFs", "S$"),
    ("VT", "Vanguard Total World", "ETFs", "US$"),
    ("IWM", "iShares Russell 2000", "ETFs", "US$"),
    ("EEM", "iShares Emerging Markets", "ETFs", "US$"),
    ("SHY", "iShares 1-3Y Treasury", "ETFs", "US$"),
    ("IEF", "iShares 7-10Y Treasury", "ETFs", "US$"),
    ("TLT", "iShares 20+Y Treasury", "ETFs", "US$"),
    ("LQD", "iShares IG Corporate Bond", "ETFs", "US$"),
    ("GLD", "SPDR Gold Shares", "ETFs", "US$"),
    ("VNQ", "Vanguard Real Estate", "ETFs", "US$"),
    ("A35.SI", "ABF Singapore Bond ETF", "ETFs", "S$"),
]

# Sector ETFs for the sector heatmap
SECTORS = [
    ("XLK", "Technology"), ("XLC", "Communication"), ("XLY", "Consumer discretionary"),
    ("XLP", "Consumer staples"), ("XLF", "Financials"), ("XLV", "Health care"),
    ("XLI", "Industrials"), ("XLE", "Energy"), ("XLB", "Materials"), ("XLU", "Utilities"),
    ("XLRE", "Real estate"), ("SMH", "Semiconductors"),
]

# Reliable RSS sources. Each failure is tolerated.
FEEDS = [
    ("CNBC", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114", "US"),
    ("CNBC Markets", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258", "US"),
    ("CNBC Earnings", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135", "US"),
    ("CNBC Tech", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910", "US"),
    ("MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "US"),
    ("MarketWatch Pulse", "https://feeds.content.dowjones.io/public/rss/mw_marketpulse", "US"),
    ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex", "US"),
    ("Investing.com", "https://www.investing.com/rss/news_25.rss", "Global"),
    ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", "US"),
    ("Business Times", "https://www.businesstimes.com.sg/rss/companies-markets", "Singapore"),
    ("Business Times", "https://www.businesstimes.com.sg/rss/top-stories", "Singapore"),
    ("CNA Business", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936", "Singapore"),
    ("The Edge Singapore", "https://www.theedgesingapore.com/rss.xml", "Singapore"),
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "Crypto"),
    ("Nikkei Asia", "https://asia.nikkei.com/rss/feed/nar", "Asia"),
    ("SCMP Business", "https://www.scmp.com/rss/92/feed", "Asia"),
    ("Japan Times", "https://www.japantimes.co.jp/feed/business/", "Asia"),
    ("CNBC World", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362", "Global"),
    ("CNBC Economy", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258", "US"),
    ("Straits Times Business", "https://www.straitstimes.com/news/business/rss.xml", "Singapore"),
    ("SEC press", "https://www.sec.gov/news/pressreleases.rss", "US"),
]

TOPICS = {
    "Fed & rates": ["fed ", "federal reserve", "powell", "rate hike", "rate cut", "treasury", "yield", "inflation", "cpi", "fomc", "interest rate", "jobs report", "payroll", "mas "],
    "Earnings": ["earnings", "quarter", "q1", "q2", "q3", "q4", "results", "profit", "revenue", "guidance", "outlook", "eps"],
    "Tech & AI": ["ai ", "artificial intelligence", "chip", "semiconductor", "nvidia", "cloud", "data center", "openai", "software"],
    "Energy & commodities": ["oil", "crude", "opec", "gold", "copper", "gas", "commodit"],
    "Crypto": ["bitcoin", "crypto", "ether", "btc", "stablecoin", "blockchain"],
    "Singapore": ["singapore", "sgx", "sti ", "straits times", "dbs", "ocbc", "uob", "singtel", "reit", "mas "],
    "Deals": ["acquire", "acquisition", "merger", "buyout", "takeover", "ipo", "deal"],
}

# Small finance sentiment lexicon (Loughran-McDonald style)
POS = ["beat", "beats", "surge", "surges", "soar", "soars", "jump", "jumps", "rally", "rallies", "record high",
       "upgrade", "upgrades", "raises", "raised", "strong", "growth", "gain", "gains", "outperform", "buy rating",
       "tops", "boost", "boosts", "rebound", "rebounds", "profit rises", "approval", "wins", "win", "expands", "higher"]
NEG = ["miss", "misses", "plunge", "plunges", "slump", "slumps", "fall", "falls", "drop", "drops", "tumble",
       "tumbles", "downgrade", "downgrades", "cut", "cuts", "weak", "loss", "losses", "lawsuit", "probe", "fraud",
       "warning", "warns", "decline", "declines", "sell-off", "selloff", "layoffs", "recall", "bankrupt", "slows",
       "lower", "resigns", "investigation", "sinks", "crash", "fine", "fined"]
