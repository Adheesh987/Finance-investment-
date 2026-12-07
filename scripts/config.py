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
NIKKEI_FALLBACK = {'9202.T': 'ANA Holdings', '9201.T': 'Japan Airlines', '543A.T': 'Archion', '7267.T': 'Honda Motor', '7202.T': 'Isuzu Motors', '7261.T': 'Mazda Motor', '7211.T': 'Mitsubishi Motors', '7201.T': 'Nissan Motor', '7270.T': 'Subaru', '7269.T': 'Suzuki Motor', '7203.T': 'Toyota Motor', '7272.T': 'Yamaha Motor', '8304.T': 'Aozora Bank', '8331.T': 'Chiba Bank', '8354.T': 'Fukuoka Financial Group', '8306.T': 'Mitsubishi UFJ Financial Group', '8411.T': 'Mizuho Financial Group', '8308.T': 'Resona Holdings', '5831.T': 'Shizuoka Financial Group', '8316.T': 'Sumitomo Mitsui Financial Group', '8309.T': 'Sumitomo Mitsui Trust Holdings', '7186.T': 'Yokohama Financial Group', '3407.T': 'Asahi Kasei', '4061.T': 'Denka', '4901.T': 'Fujifilm Holdings', '4452.T': 'Kao', '3405.T': 'Kuraray', '4188.T': 'Mitsubishi Chemical Holdings', '4183.T': 'Mitsui Chemicals', '4021.T': 'Nissan Chemical Industries', '6988.T': 'Nitto Denko', '4004.T': 'Resonac', '4063.T': 'Shin-Etsu Chemical', '4911.T': 'Shiseido', '4005.T': 'Sumitomo Chemical', '4043.T': 'Tokuyama Corporation', '4042.T': 'Tosoh', '4208.T': 'Ube Industries', '1721.T': 'Comsys Holdings', '1925.T': 'Daiwa House Industry', '1808.T': 'Haseko', '1963.T': 'JGC Corporation', '1812.T': 'Kajima', '1802.T': 'Obayashi', '1928.T': 'Sekisui House', '1803.T': 'Shimizu', '1801.T': 'Taisei', '6857.T': 'Advantest', '6770.T': 'Alps Alpine', '7751.T': 'Canon', '6902.T': 'Denso', '6954.T': 'FANUC', '6504.T': 'Fuji Electric', '6702.T': 'Fujitsu', '6501.T': 'Hitachi', '6861.T': 'Keyence', '285A.T': 'Kioxia Holdings', '6971.T': 'Kyocera', '6920.T': 'Lasertec', '6479.T': 'MinebeaMitsumi', '6503.T': 'Mitsubishi Electric', '6981.T': 'Murata Manufacturing', '6701.T': 'NEC', '6594.T': 'Nidec', '6645.T': 'Omron', '6752.T': 'Panasonic', '6723.T': 'Renesas Electronics', '7752.T': 'Ricoh', '6963.T': 'Rohm', '7735.T': 'SCREEN Holdings', '6724.T': 'Seiko Epson', '6753.T': 'Sharp', '6758.T': 'Sony', '6526.T': 'Socionext', '6976.T': 'Taiyo Yuden', '6762.T': 'TDK', '8035.T': 'Tokyo Electron', '6506.T': 'Yaskawa Electric', '6841.T': 'Yokogawa Electric', '9502.T': 'Chubu Electric Power', '9503.T': 'Kansai Electric Power', '9501.T': 'Tokyo Electric Power Holdings', '2802.T': 'Ajinomoto', '2502.T': 'Asahi Group Holdings', '2914.T': 'Japan Tobacco', '2801.T': 'Kikkoman', '2503.T': 'Kirin Holdings', '2269.T': 'Meiji Holdings', '2282.T': 'NH Foods', '2871.T': 'Nichirei', '2002.T': 'Nisshin Seifun Group', '2501.T': 'Sapporo Holdings', '5201.T': 'AGC', '5333.T': 'NGK Insulators', '5214.T': 'Nippon Electric Glass', '5233.T': 'Taiheiyo Cement', '5301.T': 'Tokai Carbon', '5332.T': 'Toto', '8750.T': 'Dai-ichi Life Insurance', '8725.T': 'MS&AD Insurance Group', '8630.T': 'Sompo Holdings', '8795.T': 'T&D Holdings', '8766.T': 'Tokio Marine Holdings', '9147.T': 'Nippon Express Holdings', '9064.T': 'Yamato Holdings', '6113.T': 'Amada', '6367.T': 'Daikin Industries', '6361.T': 'Ebara', '6305.T': 'Hitachi Construction Machinery', '7004.T': 'Kanadevia', '7013.T': 'IHI', '5631.T': 'Japan Steel Works', '6473.T': 'JTEKT', '6301.T': 'Komatsu', '6326.T': 'Kubota', '7011.T': 'Mitsubishi Heavy Industries', '6471.T': 'NSK', '6472.T': 'NTN', '6103.T': 'Okuma Holdings', '6302.T': 'Sumitomo Heavy Industries', '6273.T': 'SMC', '9107.T': 'Kawasaki Kisen Kaisha', '9104.T': 'Mitsui O.S.K. Lines', '9101.T': 'Nippon Yusen', '5714.T': 'Dowa Holdings', '5803.T': 'Fujikura', '5801.T': 'Furukawa Electric', '5711.T': 'Mitsubishi Materials', '5706.T': 'Mitsui Mining & Smelting', '3436.T': 'SUMCO', '5802.T': 'Sumitomo Electric Industries', '5713.T': 'Sumitomo Metal Mining', '8253.T': 'Credit Saison', '8697.T': 'Japan Exchange Group', '8591.T': 'Orix', '7832.T': 'Bandai Namco Holdings', '7912.T': 'Dai Nippon Printing', '7911.T': 'Toppan Printing', '7951.T': 'Yamaha Corporation', '5020.T': 'Eneos Holdings', '5019.T': 'Idemitsu Kosan', '4503.T': 'Astellas Pharma', '4519.T': 'Chugai Pharmaceutical', '4568.T': 'Daiichi Sankyo', '4523.T': 'Eisai', '4151.T': 'Kyowa Hakko Kirin', '4578.T': 'Otsuka Holdings', '4506.T': 'Sumitomo Dainippon Pharma', '4507.T': 'Shionogi', '4502.T': 'Takeda Pharmaceutical', '9022.T': 'Central Japan Railway', '9020.T': 'East Japan Railway', '9008.T': 'Keio', '9009.T': 'Keisei Electric Railway', '9007.T': 'Odakyu Electric Railway', '9001.T': 'Tobu Railway', '9005.T': 'Tokyu', '9021.T': 'West Japan Railway', '8802.T': 'Mitsubishi Estate', '8801.T': 'Mitsui Fudosan', '8830.T': 'Sumitomo Realty & Development', '8804.T': 'Tokyo Tatemono', '3289.T': 'Tokyu Land', '8267.T': 'Aeon', '9983.T': 'Fast Retailing', '3099.T': 'Isetan Mitsukoshi Holdings', '3086.T': 'J. Front Retailing', '8252.T': 'Marui Group', '7453.T': 'Muji', '9843.T': 'Nitori Holdings', '7532.T': 'Pan Pacific International Holdings', '3382.T': 'Seven & I Holdings', '8233.T': 'Takashimaya', '3092.T': 'ZOZO', '5108.T': 'Bridgestone', '5101.T': 'Yokohama Rubber', '8601.T': 'Daiwa Securities Group', '8604.T': 'Nomura Holdings', '6532.T': 'Baycurrent', '4751.T': 'CyberAgent', '2432.T': 'Dena', '4324.T': 'Dentsu', '6178.T': 'Japan Post Holdings', '9766.T': 'Konami', '4689.T': 'LY Corporation', '4385.T': 'Mercari', '2413.T': 'M3', '3659.T': 'Nexon', '7974.T': 'Nintendo', '4307.T': 'Nomura Research Institute', '4661.T': 'Oriental Land', '4755.T': 'Rakuten', '6098.T': 'Recruit Holdings', '9735.T': 'Secom', '3697.T': 'SHIFT', '9602.T': 'Toho', '4704.T': 'Trend Micro', '7012.T': 'Kawasaki Heavy Industries', '5411.T': 'JFE Holdings', '5406.T': 'Kobe Steel', '5401.T': 'Nippon Steel', '9984.T': 'SoftBank Group', '9432.T': 'NTT', '9433.T': 'KDDI', '9434.T': 'SoftBank Corp', '8058.T': 'Mitsubishi Corp', '8001.T': 'Itochu', '8031.T': 'Mitsui & Co', '8053.T': 'Sumitomo Corp', '8002.T': 'Marubeni', '2768.T': 'Sojitz', '8015.T': 'Toyota Tsusho', '7741.T': 'Hoya', '4543.T': 'Terumo', '7733.T': 'Olympus', '6146.T': 'Disco'}
HSI_FALLBACK = {"0700.HK": "Tencent", "9988.HK": "Alibaba", "0005.HK": "HSBC", "1299.HK": "AIA Group", "0939.HK": "China Construction Bank",
    "1398.HK": "ICBC", "3690.HK": "Meituan", "0941.HK": "China Mobile", "1810.HK": "Xiaomi", "0388.HK": "HKEX", "2318.HK": "Ping An",
    "9618.HK": "JD.com", "1211.HK": "BYD", "0883.HK": "CNOOC", "3988.HK": "Bank of China", "0016.HK": "Sun Hung Kai Properties",
    "1024.HK": "Kuaishou", "9999.HK": "NetEase", "0002.HK": "CLP Holdings", "0011.HK": "Hang Seng Bank", "2020.HK": "Anta Sports",
    "0027.HK": "Galaxy Entertainment", "1109.HK": "China Resources Land", "0001.HK": "CK Hutchison", "2388.HK": "BOC Hong Kong"}
CN_FALLBACK = {'600028.SS': 'China Petroleum & Chemical', '600030.SS': 'CITIC Securities', '600031.SS': 'Sany Heavy Industries', '600036.SS': 'China Merchants Bank', '600048.SS': 'Poly Real Estate', '600050.SS': 'China Unicom', '600089.SS': 'TBEA', '600104.SS': 'SAIC Motor', '600111.SS': 'China Northern Rare Earth', '600150.SS': 'China CSSC Holdings', '600276.SS': 'Jiangsu Hengrui Pharmaceuticals', '600309.SS': 'Wanhua Chemical', '600406.SS': 'NARI Technology', '600436.SS': 'Zhangzhou Pientzehuang', '600438.SS': 'Tongwei', '600519.SS': 'Kweichow Moutai', '600690.SS': 'Haier Smart Home', '600809.SS': 'Shanxi Fen Wine', '600887.SS': 'Yili Group', '600893.SS': 'AECC Aviation Power', '600900.SS': 'China Yangtze Power', '600905.SS': 'China Three Gorges Renewables', '601012.SS': 'LONGi Green Energy', '601088.SS': 'China Shenhua Energy', '601166.SS': 'Industrial Bank', '601225.SS': 'Shaanxi Coal Industry', '601288.SS': 'Agricultural Bank of China', '601318.SS': 'Ping An Insurance', '601390.SS': 'China Railway Group', '601398.SS': 'ICBC (A)', '601601.SS': 'China Pacific Insurance', '601628.SS': 'China Life Insurance', '601633.SS': 'Great Wall Motor', '601668.SS': 'China State Construction', '601669.SS': 'PowerChina', '601728.SS': 'China Telecom', '601857.SS': 'PetroChina', '601888.SS': 'China Tourism Group Duty Free', '601899.SS': 'Zijin Mining', '601919.SS': 'COSCO Shipping', '601988.SS': 'Bank of China (A)', '603259.SS': 'WuXi AppTec', '603288.SS': 'Foshan Haitian Flavouring', '603501.SS': 'Will Semiconductor', '603799.SS': 'Zhejiang Huayou Cobalt', '603986.SS': 'GigaDevice', '688041.SS': 'Hygon Information Technology', '688111.SS': 'Kingsoft Office', '688599.SS': 'Trina Solar', '688981.SS': 'SMIC (A)', '300750.SZ': 'CATL', '000858.SZ': 'Wuliangye', '000333.SZ': 'Midea Group', '002594.SZ': 'BYD (A)', '000651.SZ': 'Gree Electric'}
NDX_FALLBACK = ['ADBE', 'AMD', 'ABNB', 'ALNY', 'GOOGL', 'GOOG', 'AMZN', 'AEP', 'AMGN', 'ADI', 'AAPL', 'AMAT', 'APP', 'ARM', 'ASML', 'ALAB', 'ADSK', 'ADP', 'AXON', 'BKR', 'BKNG', 'AVGO', 'CDNS', 'CTAS', 'CSCO', 'CCEP', 'CMCSA', 'CEG', 'CPRT', 'CRWV', 'COST', 'CRWD', 'CSX', 'DDOG', 'DXCM', 'FANG', 'DASH', 'EA', 'EXC', 'FAST', 'FER', 'FTNT', 'GEHC', 'GILD', 'HON', 'IDXX', 'INTC', 'INTU', 'ISRG', 'KDP', 'KLAC', 'KHC', 'LRCX', 'LIN', 'LITE', 'MAR', 'MRVL', 'MELI', 'META', 'MCHP', 'MU', 'MSFT', 'MSTR', 'MDLZ', 'MPWR', 'MNST', 'NBIS', 'NFLX', 'NVDA', 'NXPI', 'ORLY', 'ODFL', 'PCAR', 'PLTR', 'PANW', 'PAYX', 'PYPL', 'PDD', 'PEP', 'QCOM', 'REGN', 'RKLB', 'ROP', 'ROST', 'SNDK', 'STX', 'SHOP', 'SBUX', 'SNPS', 'TMUS', 'TTWO', 'TER', 'TSLA', 'TXN', 'TRI', 'VRTX', 'WMT', 'WBD', 'WDC', 'WDAY', 'XEL']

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
           "Q0F.SI": "IHH Healthcare", "BSL.SI": "Raffles Medical", "P8Z.SI": "Bumitama Agri",
           "5DD.SI": "Micro-Mechanics", "BN2.SI": "Valuetronics", "F99.SI": "Fraser & Neave", "OV8.SI": "Sheng Siong"},
    "JP": {"7011.T": "Mitsubishi Heavy Industries", "6146.T": "Disco", "285A.T": "Kioxia", "5803.T": "Fujikura",
           "6526.T": "Socionext", "4385.T": "Mercari", "9434.T": "SoftBank Corp", "7203.T": "Toyota Motor", "8058.T": "Mitsubishi Corp"},
    "HK": {"9888.HK": "Baidu", "2015.HK": "Li Auto", "9868.HK": "XPeng", "9866.HK": "NIO (HK)", "6618.HK": "JD Health",
           "1801.HK": "Innovent Biologics", "0981.HK": "SMIC", "2331.HK": "Li Ning", "6690.HK": "Haier Smart Home (H)"},
    "CN": {"688981.SS": "SMIC (A)", "601127.SS": "Seres", "300059.SZ": "East Money", "002475.SZ": "Luxshare", "300308.SZ": "Zhongji Innolight"},
}

# Exchange-traded funds scored separately (trend, price models, yield, cost, distance from high)
ETFS = {
    "US": {"SPY": "SPDR S&P 500", "VOO": "Vanguard S&P 500", "QQQ": "Invesco QQQ (Nasdaq 100)", "VTI": "Vanguard Total US Market",
           "VT": "Vanguard Total World", "DIA": "SPDR Dow Jones", "IWM": "iShares Russell 2000", "VUG": "Vanguard Growth",
           "VTV": "Vanguard Value", "SCHD": "Schwab US Dividend Equity", "VYM": "Vanguard High Dividend", "VIG": "Vanguard Dividend Appreciation",
           "JEPI": "JPMorgan Equity Premium Income", "SMH": "VanEck Semiconductor", "XLK": "Technology Select", "XLV": "Health Care Select",
           "XLF": "Financial Select", "XLE": "Energy Select", "XLU": "Utilities Select", "XLI": "Industrial Select", "XLP": "Consumer Staples Select",
           "XLY": "Consumer Discretionary Select", "XLRE": "Real Estate Select", "XLB": "Materials Select", "XLC": "Communication Select",
           "ARKK": "ARK Innovation", "EEM": "iShares Emerging Markets", "VEA": "Vanguard Developed Markets", "VWO": "Vanguard Emerging Markets",
           "EWJ": "iShares MSCI Japan", "EWS": "iShares MSCI Singapore", "FXI": "iShares China Large-Cap", "INDA": "iShares MSCI India",
           "TLT": "iShares 20+Y Treasury", "IEF": "iShares 7-10Y Treasury", "SHY": "iShares 1-3Y Treasury", "SGOV": "iShares 0-3M Treasury",
           "BND": "Vanguard Total Bond", "LQD": "iShares IG Corporate", "HYG": "iShares High Yield", "TIP": "iShares TIPS",
           "GLD": "SPDR Gold", "SLV": "iShares Silver", "USO": "US Oil Fund", "DBC": "Invesco Commodities", "IBIT": "iShares Bitcoin Trust",
           "VNQ": "Vanguard Real Estate", "ICLN": "iShares Clean Energy", "URA": "Global X Uranium", "ITA": "iShares Aerospace & Defense"},
    "SG": {"ES3.SI": "SPDR STI ETF", "G3B.SI": "Nikko AM STI ETF", "A35.SI": "ABF Singapore Bond", "MBH.SI": "Nikko AM SGD IG Bond",
           "CLR.SI": "Lion-Phillip S-REIT", "SRT.SI": "CSOP iEdge S-REIT Leaders", "CFA.SI": "NikkoAM-StraitsTrading Asia ex-Japan REIT",
           "O87.SI": "SPDR Gold Shares (SGX)", "S27.SI": "SPDR S&P 500 (SGX)", "HST.SI": "Lion-OCBC Hang Seng TECH", "QL3.SI": "iShares Barclays Asia High Yield"},
    "JP": {"1321.T": "Nikkei 225 ETF (Nomura)", "1306.T": "TOPIX ETF (Nomura)", "1343.T": "J-REIT ETF", "1489.T": "Nikkei High Dividend 50",
           "2558.T": "MAXIS S&P 500 (JPY)", "1545.T": "Nasdaq 100 ETF (JPY)", "1615.T": "TOPIX Banks ETF"},
    "HK": {"2800.HK": "Tracker Fund of Hong Kong", "2828.HK": "Hang Seng China Enterprises", "3067.HK": "iShares Hang Seng TECH",
           "3033.HK": "CSOP Hang Seng TECH", "2840.HK": "SPDR Gold (HK)", "3188.HK": "ChinaAMC CSI 300"},
    "CN": {"510300.SS": "Huatai-PB CSI 300", "510050.SS": "ChinaAMC SSE 50", "588000.SS": "ChinaAMC STAR 50", "159915.SZ": "E Fund ChiNext",
           "512880.SS": "Securities Sector ETF", "518880.SS": "Huaan Gold ETF"},
}

# ETF category (moomoo / Tiger style) for every ETF above
ETF_CAT = {
    **{t: "Broad market" for t in ["SPY", "VOO", "VTI", "VT", "DIA", "IWM", "VUG", "VTV", "ES3.SI", "G3B.SI", "S27.SI", "1321.T", "1306.T",
                                    "2558.T", "1545.T", "2800.HK", "2828.HK", "510300.SS", "510050.SS", "3188.HK", "QQQ"]},
    **{t: "Sector" for t in ["XLK", "XLV", "XLF", "XLE", "XLU", "XLI", "XLP", "XLY", "XLRE", "XLB", "XLC", "1615.T", "512880.SS"]},
    **{t: "Dividend & income" for t in ["SCHD", "VYM", "VIG", "JEPI", "1489.T"]},
    **{t: "Bonds" for t in ["TLT", "IEF", "SHY", "SGOV", "BND", "LQD", "HYG", "TIP", "A35.SI", "MBH.SI", "QL3.SI"]},
    **{t: "Gold & commodities" for t in ["GLD", "SLV", "USO", "DBC", "O87.SI", "2840.HK", "518880.SS"]},
    **{t: "REITs & property" for t in ["VNQ", "CLR.SI", "SRT.SI", "CFA.SI", "1343.T"]},
    **{t: "Thematic" for t in ["SMH", "ARKK", "ICLN", "URA", "ITA", "HST.SI", "3067.HK", "3033.HK", "588000.SS", "159915.SZ"]},
    **{t: "Country & region" for t in ["EEM", "VEA", "VWO", "EWJ", "EWS", "FXI", "INDA"]},
    **{t: "Crypto" for t in ["IBIT"]},
}

# US-listed mutual funds (index and active) as the fund universe; Singapore unit trusts have no free price feed
FUNDS = {
    "VFIAX": ("Vanguard 500 Index Admiral", "Equity: US large cap"), "FXAIX": ("Fidelity 500 Index", "Equity: US large cap"),
    "VTSAX": ("Vanguard Total Stock Market Admiral", "Equity: US all cap"), "VTIAX": ("Vanguard Total International Stock", "Equity: Global ex-US"),
    "VIGAX": ("Vanguard Growth Index Admiral", "Equity: US growth"), "FCNTX": ("Fidelity Contrafund", "Equity: US growth (active)"),
    "AGTHX": ("American Funds Growth Fund of America", "Equity: US growth (active)"), "PRGFX": ("T. Rowe Price Growth Stock", "Equity: US growth (active)"),
    "VEMAX": ("Vanguard Emerging Markets Admiral", "Equity: Emerging markets"), "FSPTX": ("Fidelity Select Technology", "Equity: Technology sector"),
    "VGHAX": ("Vanguard Health Care Fund", "Equity: Health care sector"), "VGSLX": ("Vanguard Real Estate Index Admiral", "Property"),
    "VWELX": ("Vanguard Wellington", "Balanced"), "VBIAX": ("Vanguard Balanced Index Admiral", "Balanced"),
    "VBTLX": ("Vanguard Total Bond Market Admiral", "Bond: US aggregate"), "VWEHX": ("Vanguard High-Yield Corporate", "Bond: High yield"),
    "VTABX": ("Vanguard Total International Bond", "Bond: Global"), "VMFXX": ("Vanguard Federal Money Market", "Money market"),
}

# Extra Singapore REITs (S-REITs are a core part of the SGX market)
SG_REITS = {"HMN.SI": "CapitaLand Ascott Trust", "T82U.SI": "Suntec REIT", "C2PU.SI": "Parkway Life REIT", "JYEU.SI": "Lendlease Global Commercial REIT",
            "J91U.SI": "ESR REIT", "O5RU.SI": "AIMS APAC REIT", "DCRU.SI": "Digital Core REIT", "TS0U.SI": "OUE REIT", "P40U.SI": "Starhill Global REIT",
            "J85.SI": "CDL Hospitality Trusts", "Q5T.SI": "Far East Hospitality Trust", "CRPU.SI": "Sasseur REIT", "SK6U.SI": "Paragon REIT",
            "BMGU.SI": "BHG Retail REIT", "ODBU.SI": "United Hampshire US REIT", "CY6U.SI": "CapitaLand India Trust", "M1GU.SI": "Sabana Industrial REIT",
            "ACV.SI": "Frasers Hospitality Trust", "AW9U.SI": "First REIT", "UD1U.SI": "IREIT Global"}

# Investment themes ("concept stocks"): matched on Yahoo industry names and company keywords
THEMES = {
    "AI & semiconductors": {"ind": ["Semiconductor"], "kw": ["nvidia", "broadcom", "tsmc", "advantest", "tokyo electron", "kioxia", "disco", "socionext", "ums ", "frencken", "micro-mechanics", "smic"]},
    "Cloud & software": {"ind": ["Software", "Information Technology Services"], "kw": ["snowflake", "salesforce", "oracle"]},
    "Cybersecurity": {"ind": [], "kw": ["crowdstrike", "palo alto", "fortinet", "zscaler", "okta", "trend micro", "check point", "cloudflare"]},
    "Internet & e-commerce": {"ind": ["Internet Content", "Internet Retail"], "kw": ["sea limited", "grab", "shopify", "mercari", "rakuten", "zozo"]},
    "Electric vehicles & batteries": {"ind": ["Auto Manufacturers"], "kw": ["tesla", "byd", "nio", "li auto", "xpeng", "rivian", "lucid", "catl", "contemporary amperex"]},
    "Clean energy & utilities": {"ind": ["Solar", "Utilities - Renewable"], "kw": ["sembcorp", "longi", "trina", "first solar", "enphase", "nextera"]},
    "Nuclear & uranium": {"ind": ["Uranium"], "kw": ["oklo", "cameco", "constellation energy", "vistra"]},
    "Defence & aerospace": {"ind": ["Aerospace & Defense"], "kw": ["st engineering", "mitsubishi heavy", "kawasaki heavy", "ihi"]},
    "Banks": {"ind": ["Banks"], "kw": []},
    "Insurance": {"ind": ["Insurance"], "kw": []},
    "Fintech & payments": {"ind": ["Credit Services", "Capital Markets", "Financial Data"], "kw": ["paypal", "visa", "mastercard", "coinbase", "robinhood", "sofi", "affirm", "futu", "ifast", "up fintech", "nu holdings"]},
    "Crypto-linked": {"ind": [], "kw": ["coinbase", "strategy", "microstrategy", "mara", "riot", "bitcoin"]},
    "Biotech & pharma": {"ind": ["Biotechnology", "Drug Manufacturers"], "kw": []},
    "Medical devices & healthcare": {"ind": ["Medical Devices", "Medical Instruments", "Healthcare Plans", "Medical Care", "Diagnostics"], "kw": []},
    "Oil & gas": {"ind": ["Oil & Gas"], "kw": []},
    "Mining & metals": {"ind": ["Gold", "Copper", "Steel", "Other Industrial Metals", "Aluminum", "Coking Coal"], "kw": []},
    "Consumer brands": {"ind": ["Beverages", "Packaged Foods", "Household & Personal Products", "Apparel", "Footwear", "Restaurants", "Luxury"], "kw": []},
    "Travel & leisure": {"ind": ["Airlines", "Lodging", "Resorts & Casinos", "Travel Services", "Leisure"], "kw": []},
    "Shipping & logistics": {"ind": ["Marine Shipping", "Integrated Freight", "Trucking", "Railroads", "Airports"], "kw": ["yangzijiang", "seatrium"]},
    "Telecoms": {"ind": ["Telecom Services"], "kw": []},
    "Data centres": {"ind": [], "kw": ["equinix", "digital realty", "keppel dc", "digital core"]},
    "Dividend growers (5+ yrs)": {"ind": [], "kw": []},  # filled by rule: dividend payers with long records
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
    ("^FCHI", "CAC 40", "Asia & Europe", "pts"),
    ("^STOXX50E", "Euro Stoxx 50", "Asia & Europe", "pts"),
    ("^KS11", "Kospi", "Asia & Europe", "pts"),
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


# Widely traded US names outside the S&P 500 / Nasdaq-100 (ADRs, growth and retail favourites)
US_EXTRA = {"JD": "JD.com ADR", "BIDU": "Baidu ADR", "NTES": "NetEase ADR", "LI": "Li Auto ADR", "XPEV": "XPeng ADR", "BILI": "Bilibili",
    "TME": "Tencent Music", "FUTU": "Futu Holdings", "TIGR": "UP Fintech (Tiger Brokers)", "NVO": "Novo Nordisk ADR", "SAP": "SAP ADR",
    "TM": "Toyota ADR", "SONY": "Sony ADR", "HSBC": "HSBC ADR", "BP": "BP ADR", "SHEL": "Shell ADR", "AZN": "AstraZeneca ADR",
    "NET": "Cloudflare", "ZS": "Zscaler", "MDB": "MongoDB", "TTD": "The Trade Desk", "DKNG": "DraftKings", "CELH": "Celsius",
    "ENPH": "Enphase Energy", "RIOT": "Riot Platforms", "CLSK": "CleanSpark", "HUT": "Hut 8", "PATH": "UiPath", "S": "SentinelOne",
    "OKTA": "Okta", "TWLO": "Twilio", "DOCU": "DocuSign", "ROKU": "Roku", "PINS": "Pinterest", "SNAP": "Snap", "LYFT": "Lyft",
    "ETSY": "Etsy", "CHWY": "Chewy", "HIMS": "Hims & Hers", "UPST": "Upstart", "NU": "Nu Holdings", "MELI": "MercadoLibre",
    "SE": "Sea Ltd", "GRAB": "Grab", "CPNG": "Coupang", "TOST": "Toast", "ASTS": "AST SpaceMobile", "LUNR": "Intuitive Machines",
    "ACHR": "Archer Aviation", "JOBY": "Joby Aviation", "OKLO": "Oklo", "SMR": "NuScale Power", "RGTI": "Rigetti Computing",
    "QBTS": "D-Wave Quantum", "SOUN": "SoundHound AI", "BBAI": "BigBear.ai", "CRWV": "CoreWeave", "NBIS": "Nebius", "ALAB": "Astera Labs",
    "CRDO": "Credo Technology", "VRT": "Vertiv", "CAVA": "CAVA Group", "ELF": "e.l.f. Beauty", "ONON": "On Holding", "BIRK": "Birkenstock",
    "RDDT": "Reddit", "DUOL": "Duolingo", "AI": "C3.ai", "GME": "GameStop", "AMC": "AMC Entertainment", "PLUG": "Plug Power",
    "CCJ": "Cameco", "MU": "Micron", "WOLF": "Wolfspeed", "TSM": "TSMC ADR", "BABA": "Alibaba ADR", "PDD": "PDD Holdings",
    "NIO": "NIO ADR", "ARM": "Arm Holdings", "SHOP": "Shopify", "SPOT": "Spotify", "ASML": "ASML ADR", "MSTR": "Strategy",
    "IREN": "IREN", "CIFR": "Cipher Mining", "SBUX": "Starbucks", "PYPL": "PayPal", "AFRM": "Affirm", "SOFI": "SoFi", "HOOD": "Robinhood"}
