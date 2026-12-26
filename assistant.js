/* Invest Desk assistant: a built-in, rule-based research helper. No AI model and nothing sent anywhere: it recognises the kind of
   question, then answers from the site's own live data (prices, scores, valuations, technicals, forecasts, news, economy, your
   portfolios), its knowledge base (kb.js) and glossary. Calculations are done by fixed formulas and shown step by step.
   Every market answer says where its numbers come from and when. */
(() => {
  const G = window.IDK, KB = window.KB || {CONCEPTS: [], FEATURES: [], CATALOG: []};
  if (!G) return;
  const {$, esc, px, pc, cls, store, REG} = G, D = G.D;
  const PRO = () => !G.LEARN;
  const ctx = {stock: null, list: [], intent: null, last: null};

  // ================================================================ helpers
  const link = (h, t) => `<a href="${esc(h)}">${esc(t)}</a>`, sl = r => link('#s-' + r.t, r.n + ' (' + r.t + ')') + (G.avoidWhy?.(r) ? ` <span class="xs dn">(${esc(G.avoidWhy(r))})</span>` : '');
  const n2 = (v, d = 2) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('en-US', {maximumFractionDigits: d, minimumFractionDigits: Math.abs(v) < 100 ? d : 0});
  const pct = (x, d = 1) => x == null || !isFinite(x) ? '–' : (x * 100).toFixed(d) + '%';
  const money = v => v == null || !isFinite(v) ? '–' : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 2, minimumFractionDigits: Math.abs(v) < 1000 ? 2 : 0});
  const big = v => v == null || !isFinite(v) ? '–' : Math.abs(v) >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : Math.abs(v) >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : n2(v, 0);
  const med = a => { const v = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const ul = L => L.filter(Boolean).length ? `<ul class="sm" style="padding-left:16px;margin:4px 0">${L.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>` : '';
  const P = t => `<p class="sm">${t}</p>`, H = t => `<p class="sm" style="margin:8px 0 2px"><b>${t}</b></p>`;
  const asof = (extra = '') => `<div class="xs mut" style="margin-top:6px">Source: Invest Desk analysis of the ${esc(D.meta?.asof || '')} close${extra}. Prices may be delayed. Reported figures come from company filings via Yahoo Finance and the SEC; scores, forecasts and fair values are the site's estimates. Not financial advice.</div>`;
  const R = (h, f = []) => ({h, f});
  const fxTo = (v, from, to) => v / (G.fx(from) || 1) * (G.fx(to) || 1);
  let FW = null; const REV = {};
  const nm = r => { if (!r) return ''; if (!FW) { FW = {}; (D.scr || []).forEach(x => { const w = (x.n || '').split(/[\s,.]/)[0].toLowerCase(); FW[w] = (FW[w] || 0) + 1; }); Object.entries(AL).forEach(([k, t]) => { if (!REV[t] || k.length < REV[t].length) REV[t] = k; }); }
    if (REV[r.t]) return REV[r.t].length <= 4 ? REV[r.t].toUpperCase() : REV[r.t].replace(/\b\w/g, c => c.toUpperCase());
    const w = (r.n || '').split(/[\s,.]/)[0]; return w.length > 2 && FW[w.toLowerCase()] === 1 ? w : r.t; };
  const first = n => n;
  const fx1 = r => G.fx(r.ccy) || 1, mcu = r => (r.mc || 0) / (G.fx(r.ccy) || 1);
  const reEsc = k => k.replace(/[.*+?^${}()|[\]\\/&]/g, '\\$&');

  // ================================================================ recognising things in a question
  const AL = {ocbc: 'O39.SI', uob: 'U11.SI', dbs: 'D05.SI', sgx: 'S68.SI', sia: 'C6L.SI', 'singapore airlines': 'C6L.SI', singtel: 'Z74.SI', keppel: 'BN4.SI', capitaland: '9CI.SI',
    'capitaland integrated': 'C38U.SI', cict: 'C38U.SI', 'capitaland ascendas': 'A17U.SI', clar: 'A17U.SI', 'mapletree logistics': 'M44U.SI', 'mapletree industrial': 'ME8U.SI', 'mapletree pan asia': 'N2IU.SI',
    'frasers centrepoint': 'J69U.SI', 'frasers logistics': 'BUOU.SI', comfortdelgro: 'C52.SI', genting: 'G13.SI', wilmar: 'F34.SI', 'st engineering': 'S63.SI', 'st engg': 'S63.SI', sembcorp: 'U96.SI',
    'jardine matheson': 'J36.SI', jardine: 'J36.SI', venture: 'V03.SI', yangzijiang: 'BS6.SI', 'great eastern': 'G07.SI', 'hongkong land': 'H78.SI', 'city developments': 'C09.SI', citydev: 'C09.SI', uol: 'U14.SI',
    google: 'GOOGL', alphabet: 'GOOGL', facebook: 'META', meta: 'META', nvidia: 'NVDA', apple: 'AAPL', microsoft: 'MSFT', amazon: 'AMZN', tesla: 'TSLA', netflix: 'NFLX', broadcom: 'AVGO',
    berkshire: 'BRK-B', jpmorgan: 'JPM', 'jp morgan': 'JPM', 'coca cola': 'KO', 'coca-cola': 'KO', walmart: 'WMT', costco: 'COST', mastercard: 'MA', intel: 'INTC', amd: 'AMD', palantir: 'PLTR',
    tencent: '0700.HK', alibaba: '9988.HK', meituan: '3690.HK', hsbc: '0005.HK', 'aia': '1299.HK', toyota: '7203.T', sony: '6758.T', nintendo: '7974.T', softbank: '9984.T', moutai: '600519.SS', byd: '1211.HK', tsmc: 'TSM'};
  const ETF_AL = {'s&p 500 etf': 'VOO', 'sp500 etf': 'VOO', 'sti etf': 'ES3.SI', 'nasdaq etf': 'QQQ', 'world etf': 'VT', 'global etf': 'VT'};
  const STOP = new Set(('the and for buy sell hold stock stocks share shares what why how with about best top good bad should does did today is are of in my me a an to it its this that vs versus compare group holdings limited inc corp ltd company bank banks value growth dividend dividends market markets risk risks news price down up fall rise drop explain mean means show find which any all more less high low strong weak cheap expensive income safe quality momentum sector sectors earnings week singapore japan china hong kong us america portfolio can you tell give list look like think right now next month year free cash flow pe ratio yield volume unusual model models forecast accurate accuracy analyse analyze analysis fair debt chart trend support resistance target worth fundamentally fundamentals health healthy undervalued overvalued valuation dcf rsi macd technical technicals catalysts thesis bull bear base case scenario scenarios rank ranked score rated rating calculate calculation calculations entry exit stop loss profit return returns history past revenue margin margins management moat reward new old big small large etf etfs reit reits fund funds bond bonds gold oil bitcoin crypto do i we they them their your our was were be been has have had will would could may might on at by from as or if than then so not no yes ok okay please thanks thank hi hello hey also just only really very much many most some other another one two three per daily weekly monthly yearly annual quarterly last first latest current currently recent recently into over under above below between since until within without against out off again further once here there when where who whom whose each few both such own same too s t don set sets go goes get gets got make makes made see seen use used using way ways day days time times invest investing investment investments money term long short trading trader quiz test help peers peer competitors rivals similar safest cheapest biggest largest smallest strongest weakest highest lowest').split(' '));
  const MK = {singapore: 'SG', singaporean: 'SG', sgx: 'SG', japan: 'JP', japanese: 'JP', 'hong kong': 'HK', china: 'CN', chinese: 'CN', usa: 'US', american: 'US', 'united states': 'US', 'u.s.': 'US', 'us': 'US'};
  const marketIn = q => { const s = q.toLowerCase(); for (const [k, v] of Object.entries(MK)) if (new RegExp('(^|[^a-z.])' + reEsc(k) + '([^a-z]|$)').test(s)) return v; return null; };
  const curStock = () => { const m = location.hash.match(/^#s[-=]([^@]+)/); return m ? G.BY[decodeURIComponent(m[1])] : null; };
  const KNOWN_ABBR = /^(ETF|ETFS|REIT|REITS|CEO|USD|SGD|GDP|CPI|FED|MAS|VIX|EPS|ROE|ROA|PEG|DCF|RSI|MACD|ATR|EMA|SMA|IPO|AI|IRR|NPV|CAGR|WACC|CAPM|FX|OTC|ESG|PB|PE|EV|FCF|YTM|SSB|STI|ATH|TWR|VAR|CVAR|DDM|OBV|ADX|CCI|ROC|VWAP|ROIC|IC|IV|BQ|IA|OK|US|UK|EU|SG|HK|JP|CN|PL|PNL|NAV|DPU|QE|QT|PMI|DCA|DRIP|TER|AUM|ITM|OTM|ATM|BTC|ETH|SRS|CPF|FOMO|ELI5|XIRR|MWR|LTV|EBITDA|DXY|PEG|BETA|RISK|BEST|TOP|BUY|SELL|HOLD|NEWS|WHY|HOW|WHAT|FIVE|NOW|ALL|ONE|CASH|GOLD|OIL|BOND|FUND|REAL|PE|ROI|EBIT|EV|FV|PV)$/;
  const COMMON = new Set('semiconductor semiconductors software mining energy oil gas petroleum steel airline airlines insurance pharma pharmaceutical health healthcare auto power electric chemical chemicals industrial financial technology tech bank banks utilities utility solar gold silver copper shipping logistics media telecom retail food international general united american first global national public southern eastern western royal energy digital advanced applied home target great new old capital city china singapore japan hong best top well now all key cost net box gap low spot pay fun main path work land hood big run car cars hot cold fast slow yes sky jet shop ship fix act art bill cat dog fly hope life love open play real safe save star sun team true win wish blk cash bond tech dash zip fit form kind next nice note post pick rock roll tap ten two bros crm'.split(' '));
  const unknownTickers = [];
  function stocksIn(q) {
    const s = ' ' + q.toLowerCase().replace(/[?!,;:()]/g, ' ').replace(/'s\b/g, ' ') + ' ', found = [];
    unknownTickers.length = 0;
    Object.entries({...AL, ...ETF_AL}).sort((a, b) => b[0].length - a[0].length).forEach(([k, t]) => { if (s.includes(' ' + k + ' ') && G.BY[t]) found.push(G.BY[t]); });
    q.replace(/'s\b/g, '').replace(/\b[a-z]{1,3}\/[a-z]{1,6}\b/gi, ' ').split(/[\s,?!;:()]+/).forEach(w0 => {
      const dollar = w0.startsWith('$'), w = w0.replace(/^\$/, '').replace(/[.?!]+$/, ''), W = w.toUpperCase().replace(/[^A-Z0-9.\-^=]/g, '');
      if (!W) return;
      const lw = w.toLowerCase(), r = G.BY[W], special = /[\d.]/.test(W);
      // plain words only count as tickers when typed in capitals, or (lower case) for large, well-known companies
      const ok = r && (dollar || special || (w === W && W.length >= 2 && !KNOWN_ABBR.test(W)) || (w !== W && W.length >= 3 && !STOP.has(lw) && !COMMON.has(lw) && !KNOWN_ABBR.test(W) && (lw.match(/[aeiou]/g) || []).length <= 1 && ((r.mc || 0) / fx1(r) > 3e10)));
      if (ok) found.push(r);
      else if (/^[A-Z]{2,5}$/.test(w) && !KNOWN_ABBR.test(w) && !AL[lw] && !r) unknownTickers.push(w);
    });
    if (!found.length) {
      s.split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)).forEach(w => {
        const hit = (D.scr || []).filter(r => r.n && r.n.toLowerCase().split(/[\s,.-]+/)[0] === w && r.cls !== 'Fund' && (r.mc || 0) / fx1(r) > 1e10 && !COMMON.has(w)).sort((a, b) => (b.mc || b.dv || 0) - (a.mc || a.dv || 0))[0];
        if (hit) found.push(hit);
      });
    }
    return [...new Map(found.map(r => [r.t, r])).values()];
  }
  const BOARD = {gold: 'GC=F', silver: 'SI=F', brent: 'BZ=F', oil: 'BZ=F', 'crude oil': 'BZ=F', crude: 'BZ=F', wti: 'CL=F', 'natural gas': 'NG=F', copper: 'HG=F', platinum: 'PL=F', palladium: 'PA=F', corn: 'ZC=F', wheat: 'ZW=F',
    soybeans: 'ZS=F', coffee: 'KC=F', cocoa: 'CC=F', sugar: 'SB=F', bitcoin: 'BTC-USD', btc: 'BTC-USD', ethereum: 'ETH-USD', eth: 'ETH-USD', solana: 'SOL-USD', xrp: 'XRP-USD', bnb: 'BNB-USD',
    'usd/sgd': 'SGD=X', usdsgd: 'SGD=X', 'singapore dollar': 'SGD=X', sgd: 'SGD=X', 'eur/usd': 'EURUSD=X', euro: 'EURUSD=X', 'usd/jpy': 'JPY=X', yen: 'JPY=X', 'usd/hkd': 'HKD=X', 'usd/cny': 'CNY=X', yuan: 'CNY=X', renminbi: 'CNY=X',
    'dollar index': 'DX-Y.NYB', 'us dollar': 'DX-Y.NYB', dxy: 'DX-Y.NYB', vix: '^VIX', 'fear gauge': '^VIX', 's&p 500': '^GSPC', 's&p': '^GSPC', sp500: '^GSPC', 'nasdaq 100': '^NDX', nasdaq: '^IXIC', dow: '^DJI', 'dow jones': '^DJI',
    russell: '^RUT', sti: '^STI', 'straits times': '^STI', 'hang seng': '^HSI', nikkei: '^N225', shanghai: '000001.SS', sensex: '^BSESN', ftse: '^FTSE', dax: '^GDAXI', kospi: '^KS11', 'euro stoxx': '^STOXX50E',
    '10-year yield': '^TNX', '10 year yield': '^TNX', '10-year treasury': '^TNX', 'treasury yield': '^TNX', 'bond yield': '^TNX', 'bond yields': '^TNX', '30-year yield': '^TYX', '5-year yield': '^FVX', '3-month yield': '^IRX'};
  const boardIn = q => { const s = ' ' + q.toLowerCase().replace(/[?!,]/g, ' ') + ' '; let best = null; Object.entries(BOARD).forEach(([k, t]) => { if (new RegExp('[^a-z0-9]' + reEsc(k) + '[^a-z0-9]').test(s) && (!best || k.length > best[0].length)) best = [k, t]; }); return best ? (D.mk?.board || []).find(b => b.t === best[1]) : null; };

  // ================================================================ knowledge: concepts, glossary, features
  let IDX = null;
  function index() {
    if (IDX) return IDX;
    IDX = [];
    (KB.CONCEPTS || []).forEach(c => c.k.forEach(k => IDX.push({k, kind: 'kb', c})));
    (G.GL || []).forEach(([grp, terms]) => terms.forEach(([t, d]) => { const ks = [t, t.split(' (')[0], ...((t.match(/\(([^)]+)\)/) || []).slice(1))].map(x => x.toLowerCase().trim()); [...new Set(ks)].forEach(k => IDX.push({k, kind: 'gl', c: {t, simple: d, cat: grp, ex: (window.GLX || {})[t]}})); }));
    Object.entries(G.INDT || {}).forEach(([, d]) => IDX.push({k: d.split(':')[0].toLowerCase(), kind: 'gl', c: {t: d.split(':')[0], simple: d}}));
    Object.entries(G.SMAT || {}).forEach(([k, d]) => IDX.push({k: 'sma ' + k, kind: 'gl', c: {t: 'SMA ' + k, simple: d}}));
    Object.entries(G.TYPED || {}).forEach(([k, d]) => IDX.push({k: k.toLowerCase() + ' stock', kind: 'gl', c: {t: k + ' (stock type)', simple: d}}));
    return IDX;
  }
  const bound = (s, k) => s.includes(k) && new RegExp('(^|[^a-z0-9])' + reEsc(k) + '([^a-z0-9]|$)').test(s);
  function concept(q) {
    const s = q.toLowerCase().replace(/[?!]/g, ' ').replace(/\s+/g, ' ').trim();
    let best = null;
    index().forEach(e => { if (e.k.length >= 2 && bound(s, e.k)) { const sc = e.k.length + (e.kind === 'kb' ? 0.5 : 0); if (!best || sc > best.sc) best = {...e, sc}; } });
    return best;
  }
  const FEAT_CUE = /\b(page|tab|section|chart|graph|panel|button|tool|feature|menu|grid|band|shaded|card|heatmap|planner|board|tape|ticker|show(s|ing)?|display(s|ing)?|where (is|are|can i|do i)|how do i (use|read|find)|how to (use|read)|what does (the|this|that))\b/;
  function feature(q, loose) {
    const s = q.toLowerCase();
    if (/\bthis (page|screen)\b/.test(s)) {
      if (/^#s[-=]/.test(location.hash)) return {t: 'Stock page', what: 'Everything about one stock: chart, verdict and score, the call, why, valuation models, earnings, forecasts, technical reading, history, risk, peers and news. Use the section bar to jump around.', read: 'Start with the Verdict and The call, then check Valuation models and Risk before deciding.'};
      const h = location.hash.split('@')[0] || '#home', f = (KB.FEATURES || []).find(x => x.go && (x.go === h || x.go.split('@')[0] === h)) || (KB.FEATURES || []).find(x => x.go && x.go.split(/[=@]/)[0] === h.split('=')[0]); if (f) return f;
    }
    if (/\bthis (chart|graph)\b/.test(s) && /^#s[-=]/.test(location.hash)) return (KB.FEATURES || []).find(x => x.t === 'Stock price chart');
    let best = null;
    (KB.FEATURES || []).forEach(f => f.k.forEach(k => { if (bound(s, k) && (!loose || k.length >= 8) && (!best || k.length > best[1])) best = [f, k.length]; }));
    return best && best[0];
  }
  const featHTML = f => P(`<b>${esc(f.t)}:</b> ${esc(f.what)}`) + (f.read ? P(`<b>How to read it:</b> ${esc(f.read)}`) : '') + (f.go ? `<p class="xs">${link(f.go, 'Open it')}</p>` : '');
  function conceptHTML(c) {
    const pro = PRO(), out = [P(`<b>${esc(c.t)}:</b> ${esc(c.simple || '')}`)];
    if (pro && c.pro) out.push(P(esc(c.pro)));
    if (c.f) out.push(pro ? P(`<b>Formula:</b> <code>${esc(c.f)}</code>`) : P(`<span class="xs"><b>Formula:</b> <code>${esc(c.f)}</code></span>`));
    if (c.ex) out.push(P(`<b>Example:</b> ${esc(c.ex)}`));
    if (c.use) out.push(P(pro ? `<b>How analysts use it:</b> ${esc(c.use)}` : esc(c.use)));
    if (c.mis) out.push(P(`<b>Common mistake:</b> ${esc(c.mis)}`));
    return out.join('') + (c.go ? `<p class="xs">${link(c.go[0], c.go[1])}</p>` : `<p class="xs">${link('#help', 'Full glossary')}</p>`);
  }

  // per-stock values for a concept: "explain P/E" on a stock page also shows that stock's P/E
  function peerMed(r, k) { const L = (D.scr || []).filter(x => x.t !== r.t && x.ind && x.ind === r.ind && x.r === r.r && x.cls === r.cls && x[k] > 0 && x[k] < 100); return L.length >= 3 ? med(L.map(x => x[k])) : null; }
  const MV = [
    [/^p\/e ratio|^p\/e$/i, r => r.pe != null && `${r.n}'s P/E is ${r.pe.toFixed(1)}${peerMed(r, 'pe') ? ` (similar companies: ${peerMed(r, 'pe').toFixed(1)})` : ''}`],
    [/forward p\/e/i, r => r.fpe != null && `${r.n}'s forward P/E is ${r.fpe.toFixed(1)}${r.pe ? ` vs ${r.pe.toFixed(1)} trailing, so profits are expected to ${r.fpe < r.pe ? 'grow' : 'fall'}` : ''}`],
    [/peg/i, (r, d) => { const g = d?.metrics?.eps_g; return r.pe > 0 && g > 0 && `${r.n}'s PEG is about ${(r.pe / (g * 100)).toFixed(2)} (P/E ${r.pe.toFixed(1)} ÷ EPS growth ${(g * 100).toFixed(0)}%)`; }],
    [/p\/b/i, r => r.pb != null && `${r.n}'s P/B is ${r.pb.toFixed(2)}${peerMed(r, 'pb') ? ` (similar companies: ${peerMed(r, 'pb').toFixed(2)})` : ''}`],
    [/dividend yield/i, r => r.dy != null && `${r.n}'s dividend yield is ${r.dy.toFixed(2)}%`],
    [/payout/i, (r, d) => d?.info?.payoutRatio != null && `${r.n}'s payout ratio is ${(d.info.payoutRatio * 100).toFixed(0)}%`],
    [/^beta/i, r => r.beta != null && `${r.n}'s beta is ${r.beta.toFixed(2)}`],
    [/^volatility/i, r => r.vol != null && `${r.n} swings about ${r.vol}% a year`],
    [/^rsi/i, r => r.rsi != null && `${r.n}'s RSI is ${Math.round(r.rsi)} (${r.rsi > 70 ? 'overbought' : r.rsi < 30 ? 'oversold' : 'neutral range'})`],
    [/piotroski|f-score/i, r => r.fs != null && `${r.n}'s Piotroski F-score is ${r.fs}/9`],
    [/ev\/ebitda/i, r => r.evx != null && `${r.n}'s EV/EBITDA is ${r.evx}`],
    [/return on equity/i, (r, d) => d?.metrics?.roe != null && `${r.n}'s ROE is ${pct(d.metrics.roe)}`],
    [/return on assets/i, (r, d) => d?.metrics?.roa != null && `${r.n}'s ROA is ${pct(d.metrics.roa)}`],
    [/gross margin/i, (r, d) => d?.metrics?.gm != null && `${r.n}'s gross margin is ${pct(d.metrics.gm)}`],
    [/operating margin/i, (r, d) => d?.metrics?.om != null && `${r.n}'s operating margin is ${pct(d.metrics.om)}`],
    [/net profit margin/i, (r, d) => d?.metrics?.pm != null && `${r.n}'s net margin is ${pct(d.metrics.pm)}`],
    [/current ratio/i, (r, d) => d?.metrics?.cur != null && `${r.n}'s current ratio is ${d.metrics.cur.toFixed(2)}`],
    [/free cash flow yield/i, (r, d) => d?.metrics?.fcfy != null && `${r.n}'s free cash flow yield is ${pct(d.metrics.fcfy)}`],
    [/earnings yield/i, (r, d) => d?.metrics?.ey != null && `${r.n}'s earnings yield is ${pct(d.metrics.ey)}`],
    [/debt-to-equity/i, (r, d) => d?.info?.debtToEquity != null && `${r.n}'s debt-to-equity is ${(d.info.debtToEquity / 100).toFixed(2)}×`],
    [/^revenue/i, (r, d) => d?.metrics?.rev_g != null && `${r.n}'s revenue grew ${pct(d.metrics.rev_g, 0)} over the last year`],
    [/earnings per share/i, (r, d) => { const a = (d?.annual || []).slice(-1)[0]; return a?.eps != null && `${r.n}'s latest annual EPS is ${n2(a.eps)}`; }],
    [/market cap/i, r => r.mc && `${r.n} is worth ${px(r.mc, r.ccy)}`],
    [/short interest/i, r => r.short != null && `${r.n}: ${r.short}% of shares are sold short`],
    [/expense ratio/i, r => r.er != null && `${r.n}'s expense ratio is ${r.er}% a year`],
    [/maximum drawdown/i, (r, d) => d?.hist?.max_dd != null && `${r.n}'s worst fall from a peak was ${pct(d.hist.max_dd, 0)}`]];
  const metricLine = (c, r, d) => { const m = MV.find(([re]) => re.test(c.t)); try { return m ? m[1](r, d) : null; } catch { return null; } };
  const needsDetail = c => /PEG|payout|return on|margin|current ratio|cash flow yield|earnings yield|debt-to-equity|Revenue|earnings per share|drawdown/i.test(c.t);

  // ================================================================ calculators (fixed formulas, shown step by step)
  function nums(s) { const out = []; s.replace(/(^|[^a-z0-9.])(-?)\$?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s*(%|k\b|m\b|mil\b|million|thousand|bn\b|b\b))?/gi, (m, pre, neg, v, u) => { let x = parseFloat(v.replace(/,/g, '')); if (!isFinite(x)) return m; const U = (u || '').toLowerCase(); if (U === 'k' || U === 'thousand') x *= 1e3; if (U === 'm' || U === 'mil' || U === 'million') x *= 1e6; if (U === 'bn' || U === 'b') x *= 1e9; out.push({v: neg ? -x : x, pct: U === '%'}); return m; }); return out; }
  const labB = (s, re) => { const m = s.match(new RegExp('(\\d[\\d,]*\\.?\\d*)\\s*(k\\b|m\\b)?\\s*(?:' + re + ')', 'i')); if (!m) return null; let x = parseFloat(m[1].replace(/,/g, '')); if (/k/i.test(m[2] || '')) x *= 1e3; if (/^m$/i.test(m[2] || '')) x *= 1e6; return x; };
  const lab = (s, re) => { const m = s.match(new RegExp('(?:' + re + ')[^\\d\\-]{0,14}(-?\\d[\\d,]*\\.?\\d*)\\s*(%|k\\b|m\\b)?', 'i')); if (!m) return null; let x = parseFloat(m[1].replace(/,/g, '')); if (/k/i.test(m[2] || '')) x *= 1e3; if (/^m$/i.test(m[2] || '')) x *= 1e6; return x; };
  const yrs = s => { const m = s.match(/(\d+\.?\d*)\s*(years?|yrs?)\b/i); return m ? +m[1] : null; };
  const rate = s => { const m = s.match(/(-?\d+\.?\d*)\s*%/); return m ? +m[1] / 100 : null; };
  const amounts = (s, y) => { let skipped = false; return nums(s).filter(x => { if (x.pct) return false; if (y != null && x.v === y && !skipped) { skipped = true; return false; } return true; }); };
  const steps = L => `<ol class="sm" style="padding-left:18px;margin:4px 0">${L.map(x => `<li>${x}</li>`).join('')}</ol>`;
  const npv = (r, cf) => cf.reduce((a, c, i) => a + c / Math.pow(1 + r, i), 0);
  function irr(cf) { let lo = -0.99, hi = 10; if (npv(lo, cf) * npv(hi, cf) > 0) return null; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (npv(lo, cf) * npv(m, cf) <= 0) hi = m; else lo = m; } return (lo + hi) / 2; }
  const CALCS = [
    [/\bcagr\b|compound annual growth|annual growth rate|growth rate from/, s => { const y = yrs(s), N = amounts(s, y); if (N.length < 2 || !y) return 'Give a start value, end value and years, e.g. "CAGR from 10000 to 16000 over 5 years".'; const [a, b] = [N[0].v, N[1].v], g = Math.pow(b / a, 1 / y) - 1;
      return R(H('CAGR') + steps([`Ratio: end ÷ start = ${money(b)} ÷ ${money(a)} = ${(b / a).toFixed(4)}`, `Take the ${y}th root: ${(b / a).toFixed(4)}^(1/${y}) = ${(1 + g).toFixed(4)}`, `Subtract 1: <b>CAGR = ${pct(g, 2)} a year</b>`]), ['Future value of 5000 at 6% for 10 years', 'What is CAGR?']); }],
    [/how long .*double|years to double|rule of 72|doubling/, s => { const r = rate(s); if (!r) return 'Give a return, e.g. "how long to double at 8%".'; const ex = Math.log(2) / Math.log(1 + r);
      return R(H('Doubling time') + steps([`Rule of 72 estimate: 72 ÷ ${(r * 100).toFixed(1)} = ${(72 / (r * 100)).toFixed(1)} years`, `Exact: ln 2 ÷ ln(1 + ${r}) = <b>${ex.toFixed(1)} years</b>`])); }],
    [/\b(a|per|each|every) month\b|monthly/, s => { if (!/invest|save|saving|put|contribut|grow|worth|end up|have/.test(s)) return null; const r = rate(s), y = yrs(s), N = amounts(s, y); if (!r || !y || !N.length) return 'Give a monthly amount, return and years, e.g. "invest 500 a month at 7% for 20 years".';
      const p = N[0].v, i = r / 12, n = Math.round(y * 12), fv = p * (Math.pow(1 + i, n) - 1) / i, paid = p * n;
      return R(H('Future value of regular monthly investing') + steps([`Monthly rate i = ${(r * 100).toFixed(2)}% ÷ 12 = ${(i * 100).toFixed(4)}%`, `Number of months n = ${y} × 12 = ${n}`, `FV = P × ((1 + i)ⁿ − 1) ÷ i = ${money(p)} × ((1 + ${i.toFixed(5)})^${n} − 1) ÷ ${i.toFixed(5)}`, `<b>FV = ${money(fv)}</b>`, `You put in ${money(paid)}; growth adds ${money(fv - paid)}.`]) + P('<span class="xs mut">Assumes the same return every year and contributions at the end of each month. Real returns vary year to year.</span>'), ['How long to double at 7%?', 'What is compounding?']); }],
    [/future value|\bfv\b|grow to|will .* grow|be worth in|worth after|how much will/, s => { const r = rate(s), y = yrs(s), N = amounts(s, y); if (!r || !y || !N.length) return 'Give an amount, return and years, e.g. "future value of 5000 at 6% for 10 years".'; const a = N[0].v, fv = a * Math.pow(1 + r, y);
      return R(H('Future value') + steps([`FV = PV × (1 + r)ⁿ`, `= ${money(a)} × (1 + ${r})^${y} = ${money(a)} × ${Math.pow(1 + r, y).toFixed(4)}`, `<b>FV = ${money(fv)}</b> (growth of ${money(fv - a)})`]), ['Present value of 10000 in 5 years at 5%', 'Invest 500 a month at 7% for 20 years']); }],
    [/present value|\bpv\b|worth today|discount .* back/, s => { if (/net present/.test(s)) return null; const r = rate(s), y = yrs(s), N = amounts(s, y); if (!r || !y || !N.length) return 'Give a future amount, rate and years, e.g. "present value of 10000 in 5 years at 5%".'; const a = N[0].v, pv = a / Math.pow(1 + r, y);
      return R(H('Present value') + steps([`PV = FV ÷ (1 + r)ⁿ`, `= ${money(a)} ÷ (1 + ${r})^${y} = ${money(a)} ÷ ${Math.pow(1 + r, y).toFixed(4)}`, `<b>PV = ${money(pv)}</b>`])); }],
    [/\bnpv\b|net present value/, s => { const r = rate(s), N = nums(s).filter(x => !x.pct).map(x => x.v); if (r == null || N.length < 2) return 'Give a rate and cash flows starting with the cost, e.g. "NPV of -1000, 400, 400, 400 at 8%".';
      const cf = N[0] > 0 ? [-N[0], ...N.slice(1)] : N, terms = cf.map((c, i) => c / Math.pow(1 + r, i)), v = terms.reduce((a, b) => a + b, 0);
      return R(H('Net present value') + steps([...cf.map((c, i) => `Year ${i}: ${money(c)} ÷ (1 + ${r})^${i} = ${money(terms[i])}`), `<b>NPV = ${money(v)}</b>: ${v > 0 ? 'positive, so it beats the ' + (r * 100).toFixed(1) + '% required return' : 'negative, so it falls short of the ' + (r * 100).toFixed(1) + '% required return'}.`]), ['IRR of ' + cf.join(', ')]); }],
    [/\birr\b|internal rate of return/, s => { const N = nums(s).filter(x => !x.pct).map(x => x.v); if (N.length < 2) return 'Give cash flows starting with the cost, e.g. "IRR of -1000, 400, 400, 400".'; const cf = N[0] > 0 ? [-N[0], ...N.slice(1)] : N, v = irr(cf);
      if (v == null) return 'Those cash flows never cross zero NPV, so there is no IRR.';
      return R(H('Internal rate of return') + steps([`Find r where Σ CFₜ ÷ (1 + r)ᵗ = 0 for ${cf.map(money).join(', ')}`, `Solved numerically (bisection): <b>IRR = ${pct(v, 2)}</b>`, `Check: NPV at ${pct(v, 2)} = ${money(npv(v, cf))}`])); }],
    [/\bcapm\b|expected return .*beta|beta .*expected return/, s => { const rf = lab(s, 'risk[- ]?free(?: rate)?|\\brf\\b'), b = lab(s, 'beta'), m = lab(s, 'market(?: return)?|\\brm\\b'); if (rf == null || b == null || m == null) return 'Give the risk-free rate, beta and market return, e.g. "CAPM with risk free 4% beta 1.2 market 9%".';
      const e = rf + b * (m - rf); return R(H('CAPM expected return') + steps([`Expected return = rf + β × (market − rf)`, `= ${rf}% + ${b} × (${m}% − ${rf}%) = ${rf}% + ${b} × ${(m - rf).toFixed(2)}%`, `<b>= ${e.toFixed(2)}% a year</b>`])); }],
    [/\bwacc\b/, s => { const E = lab(s, 'equity(?! cost)(?: weight)?'), Dd = lab(s, 'debt(?! cost)(?: weight)?'), ke = lab(s, 'cost of equity|\\bke\\b'), kd = lab(s, 'cost of debt|\\bkd\\b'), t = lab(s, 'tax(?: rate)?') ?? 0; if ([E, Dd, ke, kd].some(x => x == null)) return 'Give equity and debt (amounts or %), cost of equity, cost of debt and tax, e.g. "WACC equity 80 debt 20 cost of equity 10% cost of debt 5% tax 20%".';
      const we = E / (E + Dd), wd = Dd / (E + Dd), w = we * ke + wd * kd * (1 - t / 100);
      return R(H('WACC') + steps([`Weights: equity ${pct(we)}, debt ${pct(wd)}`, `WACC = ${pct(we)} × ${ke}% + ${pct(wd)} × ${kd}% × (1 − ${t}%)`, `= ${(we * ke).toFixed(2)}% + ${(wd * kd * (1 - t / 100)).toFixed(2)}%`, `<b>WACC = ${w.toFixed(2)}%</b>`])); }],
    [/position size|how many shares|size (my|a|the) position/, s => { const pf = labB(s, 'portfolio|account|capital') ?? lab(s, 'portfolio|account|capital'), rk = labB(s, '%\\s*risk') ?? lab(s, 'risk'), en = lab(s, 'entry|buy(?: at)?'), st = lab(s, 'stop(?:-loss| loss)?'); if ([pf, rk, en, st].some(x => x == null) || en <= st) return 'Give portfolio size, % risk, entry and stop, e.g. "position size for 50000 portfolio 1% risk entry 20 stop 18".';
      const amt = pf * rk / 100, sh = Math.floor(amt / (en - st)); return R(H('Position size') + steps([`Money at risk = ${money(pf)} × ${rk}% = ${money(amt)}`, `Risk per share = entry ${en} − stop ${st} = ${(en - st).toFixed(2)}`, `Shares = ${money(amt)} ÷ ${(en - st).toFixed(2)} = <b>${sh.toLocaleString()} shares</b>`, `Position value = ${money(sh * en)} (${(sh * en / pf * 100).toFixed(1)}% of the portfolio)`])); }],
    [/futures/, s => { if (!/\b(long|short)\b/.test(s)) return null; const c = lab(s, '\\b(?:long|short)\\b') ?? 1, en = lab(s, '\\bat\\b|entry|opened'), ex = lab(s, 'close[ds]?|exit|\\bto\\b'), m = lab(s, 'multiplier|contract size|size') ?? 1;
      if (en == null || ex == null) return 'Give direction, contracts, entry, exit and contract size, e.g. "long 2 gold futures at 2000 close 2050 multiplier 100".'; const sh = /\bshort\b/.test(s) ? -1 : 1, pl = (ex - en) * m * c * sh;
      return R(H('Futures profit and loss') + steps([`${sh > 0 ? 'Long' : 'Short'} P/L = ${sh > 0 ? '(exit − entry)' : '(entry − exit)'} × contract size × contracts`, `= ${sh > 0 ? `(${ex} − ${en})` : `(${en} − ${ex})`} × ${m} × ${c}`, `<b>= ${money(pl)}</b>`]) + P('<span class="xs mut">Futures are marked to market daily, so this gain or loss lands in your margin account day by day, not only at the end.</span>'), ['What is mark-to-market?', 'What is contango?']); }],
    [/\b(call|put)\b.*\bstrike\b|\bstrike\b.*\b(call|put)\b/, s => { const k = lab(s, 'strike'), pr = lab(s, 'premium|cost'), S = lab(s, 'stock(?: price)?(?: at)?|price(?: at expiry)?|at expiry|ends? at'); if (k == null || pr == null || S == null) return 'Give type, strike, premium and stock price at expiry, e.g. "call strike 100 premium 4 stock at 110".';
      const call = /\bcall\b/.test(s), iv = call ? Math.max(0, S - k) : Math.max(0, k - S), pl = iv - pr, be = call ? k + pr : k - pr;
      return R(H(`Long ${call ? 'call' : 'put'} at expiry`) + steps([`Intrinsic value = ${call ? 'max(0, stock − strike)' : 'max(0, strike − stock)'} = ${call ? `max(0, ${S} − ${k})` : `max(0, ${k} − ${S})`} = ${iv}`, `Profit per share = ${iv} − premium ${pr} = <b>${money(pl)}</b> (× 100 = ${money(pl * 100)} per contract)`, `Break-even = ${be}`]), ['What are the Greeks?', 'Explain covered calls']); }],
    [/(bought|buy|purchased) .*(sold|sell|now|current)|profit if i|p\/l on|p&l on/, s => { const N = nums(s).filter(x => !x.pct).map(x => x.v); if (N.length < 3) return null; const fee = lab(s, 'fees?|commission') || 0, [q, b, se] = N, pl = (se - b) * q - fee;
      return R(H('Profit and loss') + steps([`Gain per share = ${se} − ${b} = ${(se - b).toFixed(2)}`, `× ${q} shares = ${money((se - b) * q)}${fee ? `, minus fees ${money(fee)}` : ''}`, `<b>P/L = ${money(pl)}</b>, a ${((pl / (b * q)) * 100).toFixed(1)}% return on ${money(b * q)} invested`])); }],
    [/dividend yield/, s => { const dv = lab(s, 'dividend(?: of)?|dps'), p = lab(s, 'price|share price|trading at'); if (dv == null || p == null) return null; return R(H('Dividend yield') + steps([`Yield = annual dividend ÷ price = ${dv} ÷ ${p}`, `<b>= ${(dv / p * 100).toFixed(2)}%</b>`])); }],
    [/earnings yield/, s => { const pe = lab(s, 'p\\/?e(?: of)?'); if (pe == null) return null; return R(H('Earnings yield') + steps([`Earnings yield = 1 ÷ P/E = 1 ÷ ${pe}`, `<b>= ${(100 / pe).toFixed(2)}%</b>`])); }],
    [/margin of safety/, s => { const fv = lab(s, 'fair value|intrinsic value|worth'), p = lab(s, 'price|trading at'); if (fv == null || p == null) return null; return R(H('Margin of safety') + steps([`= (fair value − price) ÷ fair value = (${fv} − ${p}) ÷ ${fv}`, `<b>= ${((fv - p) / fv * 100).toFixed(1)}%</b>`, `Buy prices: 20% margin = ${(fv * .8).toFixed(2)}, 30% margin = ${(fv * .7).toFixed(2)}`])); }],
    [/sharpe/, s => { const r = lab(s, 'return'), rf = lab(s, 'risk[- ]?free|\\brf\\b') ?? 0, v = lab(s, 'volatility|\\bvol\\b|std|standard deviation'); if (r == null || v == null) return null; return R(H('Sharpe ratio') + steps([`Sharpe = (return − risk-free) ÷ volatility = (${r} − ${rf}) ÷ ${v}`, `<b>= ${((r - rf) / v).toFixed(2)}</b>`])); }],
    [/real return/, s => { const r = lab(s, 'nominal|return'), i = lab(s, 'inflation'); if (r == null || i == null) return null; const rr = ((1 + r / 100) / (1 + i / 100) - 1) * 100; return R(H('Real return') + steps([`(1 + ${r}%) ÷ (1 + ${i}%) − 1`, `<b>= ${rr.toFixed(2)}%</b> (roughly ${r} − ${i} = ${(r - i).toFixed(1)}%)`])); }]];
  function calc(q) {
    const s = q.toLowerCase();
    if (!/\d/.test(s)) return null;
    for (const [re, fn] of CALCS) { if (re.test(s)) { const out = fn(s); if (out == null) continue; return typeof out === 'string' ? R(P(out)) : out; } }
    return null;
  }

  // ================================================================ stock answers
  const det = r => G.detail(r.t).catch(() => null);
  function valuation(d) {
    try { if (!d || !window.VAL) return null; const I = VAL.inputs(d, D); if (!I.ok) return {why: I.why}; const Rg = VAL.ranges(d, D, I.inp, I.meta), M = Rg.list.filter(x => x.name !== 'Analyst targets'), fv = VAL.med(M.map(x => x.base)), Q = VAL.quality(d, I.meta, Rg.list, Rg.peers);
      const S = !I.meta.fin ? VAL.scen(I.meta, I.inp) : null; return {fv, M, all: Rg.list, Q, S, inp: I.inp, meta: I.meta, peers: Rg.peers}; } catch (e) { return null; }
  }
  const verdictLine = r => `${G.pill(r.rt)} score ${r.sc}/100 vs other ${esc(REG[r.r] || '')} ${r.cls === 'ETF' ? 'funds' : 'stocks'}`;
  const LQ = {};
  async function liveFetch(ts) { if (!window.LIVEQ || !ts.length) return; try { const q = await Promise.race([window.LIVEQ(ts), new Promise((_, j) => setTimeout(() => j('slow'), 3500))]); Object.entries(q || {}).forEach(([t, v]) => { if (v && v.p != null) LQ[t] = {...v, at: Date.now()}; }); } catch {} }
  const liveTag = t => { const q = LQ[t]; if (!q) return `<span class="xs mut">last close ${esc(D.meta?.asof || '')}</span>`; const tm = new Date(q.at).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); return `<span class="xs ${q.open ? 'up' : 'mut'}">${q.open ? '● live' : 'market closed, latest price'} · checked ${tm}</span>`; };
  const head = r => P(`<b>${sl(r)}</b> · ${esc(REG[r.r] || r.r)} · ${esc(r.sec || r.cat || '')}${r.ind ? ' · ' + esc(r.ind) : ''}<br>${px(r.px, r.ccy)} <span class="${cls(r.d1)}">${pc(r.d1, 2)} today</span>, ${pc(r.y1, 0)} over a year. ${liveTag(r.t)}`);
  function stockFollow(r, skip) { const n = nm(r); const L = [['val', `What is ${n}'s fair value?`], ['tech', `Is ${n} in an uptrend?`], ['risk', `What could go wrong with ${n}?`], ['fund', `Is ${n} financially healthy?`], ['div', `Is ${n}'s dividend sustainable?`], ['cmp', `Compare ${r.t} with peers`], ['score', `Why is ${n} rated ${r.rt}?`], ['fc', `Where could ${n} be in 12 months?`]]; return L.filter(x => x[0] !== skip && !(x[0] === 'div' && !r.dy)).slice(0, 4).map(x => x[1]); }

  async function summary(r, q) {
    if (r.cls === 'ETF' || r.cls === 'Fund') return etf(r);
    const d = await det(r), S = G.twoScores(r), V = valuation(d), pro = PRO();
    const good = (d?.f_reasons || []).filter(x => x.effect === 'up').slice(0, pro ? 3 : 2).map(x => esc(x.text)), bad = (d?.f_reasons || []).filter(x => x.effect === 'down').slice(0, pro ? 3 : 2).map(x => esc(x.text));
    const c3 = d?.calib?.beat_median, buyQ = /\b(buy|invest|worth|good|should|sell|hold|keep)\b/i.test(q);
    const tr = r.s200 ? (r.px > r.s200 ? 'above' : 'below') : null;
    const out = [head(r)];
    if (pro && d?.summary) out.push(P(`<span class="xs">${esc(d.summary.slice(0, 240))}${d.summary.length > 240 ? '…' : ''}</span>`));
    out.push(ul([`<b>Verdict:</b> ${verdictLine(r)}.`,
      S?.bq && S?.ia ? `<b>Business Quality</b> ${S.bq.v}/100 (${G.scoreWord(S.bq.v)}), <b>Investment Attractiveness</b> ${S.ia.v}/100 (${G.scoreWord(S.ia.v)}).` : null,
      V?.fv ? `<b>Valuation (estimate):</b> fair value about ${px(V.fv, r.ccy)}, ${pc((V.fv / r.px - 1) * 100, 0)} vs the price, from ${V.M.length} methods; confidence ${V.Q.level}.` : null,
      c3 != null ? `<b>3-month model:</b> ${(c3 * 100).toFixed(0)}% chance to beat the median stock (${c3 >= .55 ? 'better than most' : c3 <= .45 ? 'worse than most' : 'close to a coin flip'}).` : null,
      tr ? `<b>Trend:</b> price is ${tr} its 200-day average${r.rsi != null ? `, RSI ${Math.round(r.rsi)}` : ''}.` : null,
      good.length ? `<b>For:</b> ${good.join('; ')}` : null, bad.length ? `<b>Against:</b> ${bad.join('; ')}` : null,
      r.ed ? `<b>Coming up:</b> earnings on ${esc(r.ed)}.` : null, d?.news?.[0] ? `<b>Latest news:</b> ${esc(d.news[0].title)} (${esc(d.news[0].src || '')}, ${esc((d.news[0].ts || '').slice(0, 10))})` : null]));
    if (pro && d) out.push(H('Key numbers'), P(`P/E ${n2(r.pe, 1)} · fwd P/E ${n2(r.fpe, 1)} · P/B ${n2(r.pb)} · EV/EBITDA ${n2(r.evx, 1)} · yield ${n2(r.dy)}% · ROE ${pct(d.metrics?.roe)} · op. margin ${pct(d.metrics?.om)} · revenue growth ${pct(d.metrics?.rev_g, 0)} · F-score ${r.fs ?? '–'}/9 · beta ${n2(r.beta)} · volatility ${r.vol ?? '–'}%`));
    if (buyQ) out.push(P(`<b>On balance:</b> ${/Buy/.test(r.rt) ? 'the evidence leans positive' : /Sell/.test(r.rt) ? 'the evidence leans negative' : 'the evidence is mixed'}${V?.fv ? (V.fv > r.px * 1.15 ? ', and the price sits below most fair-value estimates' : V.fv < r.px * .85 ? ', though the price is above most fair-value estimates' : '') : ''}. Whether it suits you depends on your horizon and how much you already hold. A common approach: buy in stages, keep any one stock under about 10% of your portfolio, and decide in advance what would make you sell.`));
    out.push(`<p class="xs">${link('#s-' + r.t, 'Full analysis')} · ${link('#s-' + r.t + '@j-rep', 'research report')} · ${link('#compare=' + r.t, 'compare it')}</p>`, asof());
    return R(out.join(''), stockFollow(r));
  }
  async function etf(r) {
    const d = await det(r);
    return R(head(r) + ul([`<b>Type:</b> ${esc(r.cls)}${r.cat ? ', ' + esc(r.cat) : ''}.`, `<b>Verdict:</b> ${verdictLine(r)}.`, r.er != null ? `<b>Expense ratio:</b> ${r.er}% a year (${r.er <= .2 ? 'cheap' : r.er <= .5 ? 'moderate' : 'expensive'}).` : '<b>Expense ratio:</b> not available.',
      r.dy != null ? `<b>Yield:</b> ${r.dy.toFixed(2)}%.` : null, `<b>Risk:</b> volatility ${r.vol ?? '–'}% a year${r.beta != null ? `, beta ${r.beta}` : ''}.`, r.pe ? `<b>Holdings valuation:</b> P/E ${r.pe}${r.pb ? `, P/B ${r.pb}` : ''}.` : null,
      d?.summary ? `<b>What it holds:</b> ${esc(d.summary.slice(0, 260))}${d.summary.length > 260 ? '…' : ''}` : null])
      + P('<span class="xs mut">The site doesn\'t have each ETF\'s full holdings list or tracking difference; check the issuer\'s factsheet for those.</span>') + `<p class="xs">${link('#s-' + r.t, 'Full page')} · ${link('#explore@h-etf', 'all ETFs')}</p>` + asof(), ['Best ETFs for long-term investing', 'Accumulating vs distributing ETFs', 'What is tracking error?']);
  }
  async function valAnswer(r, q) {
    if (r.cls === 'ETF') return etf(r);
    const d = await det(r), V = valuation(d), pro = PRO(), s = q.toLowerCase();
    if (!V || !V.fv) return R(head(r) + P(`I can't value ${esc(r.n)} reliably: ${esc(V?.why || 'the data the models need is missing')}.`) + ul([r.pe ? `P/E ${r.pe.toFixed(1)}${peerMed(r, 'pe') ? ` vs similar companies ${peerMed(r, 'pe').toFixed(1)}` : ''}` : null, r.pb ? `P/B ${r.pb.toFixed(2)}` : null]) + asof(), stockFollow(r, 'val'));
    const up = V.fv / r.px - 1, g = d?.metrics?.eps_g, peg = r.pe > 0 && g > 0 ? r.pe / (g * 100) : null;
    const out = [head(r), P(`<b>Fair value estimate: ${px(V.fv, r.ccy)}</b>, ${up >= 0 ? 'about ' + pct(up, 0) + ' above' : 'about ' + pct(-up, 0) + ' below'} today's price, so it looks <b>${up > .2 ? 'undervalued' : up < -.2 ? 'overvalued' : 'roughly fairly valued'}</b> on the models. Confidence: ${V.Q.level}${V.Q.spread ? ` (highest method is ${V.Q.spread.toFixed(1)}× the lowest)` : ''}.`)];
    out.push(H('Each method (low · base · high, per share)'), ul(V.all.map(x => `${esc(x.name)}: ${n2(x.lo)} · <b>${n2(x.base)}</b> · ${n2(x.hi)}${pro ? `<br><span class="xs mut">${esc(x.how || '')}</span>` : ''}`)));
    if (V.S?.base) out.push(H('Bull, base and bear (DCF)'), ul([`Bear: ${px(V.S.bear?.per, r.ccy)} (${pc(((V.S.bear?.per || 0) / r.px - 1) * 100, 0)}) · growth ${(V.inp.g - 4).toFixed(1)}%, margin ${(V.inp.opm - 2).toFixed(1)}%, WACC ${(V.inp.wacc + 1).toFixed(1)}%`, `Base: ${px(V.S.base.per, r.ccy)} (${pc((V.S.base.per / r.px - 1) * 100, 0)}) · growth ${V.inp.g.toFixed(1)}%, margin ${V.inp.opm?.toFixed(1)}%, WACC ${V.inp.wacc.toFixed(1)}%, terminal growth ${V.inp.tg}%`, `Bull: ${px(V.S.bull?.per, r.ccy)} (${pc(((V.S.bull?.per || 0) / r.px - 1) * 100, 0)})`, `Terminal value is ${pct(V.S.base.tvShare, 0)} of the base value${V.S.base.tvShare > .7 ? ', so the answer leans heavily on the far future' : ''}.`]));
    else if (V.meta.fin) out.push(P(`<span class="xs">${esc(r.n)} is a ${r.cls === 'REIT' ? 'REIT' : 'financial company'}, so the site skips DCF and uses ${r.cls === 'REIT' ? 'yield versus other REITs and book value' : 'ROE-justified P/B, dividends and peer multiples'}.</span>`));
    out.push(H('Multiples'), ul([r.pe ? `P/E ${r.pe.toFixed(1)}${peerMed(r, 'pe') ? ` vs peers ${peerMed(r, 'pe').toFixed(1)}` : ''}${r.fpe ? `, forward P/E ${r.fpe.toFixed(1)}` : ''}` : 'P/E: not meaningful (no profit or missing).', peg ? `PEG ${peg.toFixed(2)} (${peg < 1 ? 'attractive for its growth' : peg < 2 ? 'reasonable' : 'expensive for its growth'})` : null,
      r.pb ? `P/B ${r.pb.toFixed(2)}${peerMed(r, 'pb') ? ` vs peers ${peerMed(r, 'pb').toFixed(2)}` : ''}` : null, r.evx ? `EV/EBITDA ${r.evx}${peerMed(r, 'evx') ? ` vs peers ${peerMed(r, 'evx').toFixed(1)}` : ''}` : null, d?.metrics?.fcfy != null ? `FCF yield ${pct(d.metrics.fcfy)}` : null]));
    out.push(H('Entry prices (margin of safety)'), P(`20% below fair value: ${px(V.fv * .8, r.ccy)} · 30% below: ${px(V.fv * .7, r.ccy)}. ${r.px <= V.fv * .8 ? 'The price is already inside the 20% margin.' : 'The price is above the 20% margin-of-safety level.'} Riskier companies deserve a bigger margin.`));
    if (pro || /sensitiv|interest rate|assumption|rates/.test(s)) out.push(H('Assumptions and sensitivity'), ul([`Risk-free rate ${V.meta.rf?.toFixed(2)}% (${esc(V.meta.rfSrc)}), beta ${V.meta.beta.toFixed(2)}, equity risk premium ${V.meta.ERP}%: cost of equity ${V.inp.ke.toFixed(1)}%.`, V.S?.base ? `A 1-point higher WACC moves the DCF to about ${px(VAL.dcf(V.meta, {...V.inp, wacc: V.inp.wacc + 1})?.per, r.ccy)}; 1 point lower to ${px(VAL.dcf(V.meta, {...V.inp, wacc: Math.max(V.inp.tg + 1, V.inp.wacc - 1)})?.per, r.ccy)}. Rising interest rates push WACC up and value down.` : null, ...V.Q.warnings.map(esc)]));
    out.push(`<p class="xs">${link('#s-' + r.t + '@j-vm', 'Adjust the assumptions yourself')}</p>`, asof());
    return R(out.join(''), [`How sensitive is ${nm(r)}'s value to interest rates?`, ...stockFollow(r, 'val').slice(0, 3)]);
  }
  async function techAnswer(r, q) {
    const d = await det(r), rows = d?.ohlc || [];
    if (!window.TA || rows.length < 60) return R(head(r) + P('Not enough daily price history for a technical reading.'), stockFollow(r, 'tech'));
    const T = TA.reading(rows), Lv = TA.levels(rows), atr = r.atr || 0, sup = Lv.support.map(x => x.px), res = Lv.resistance.map(x => x.px), pro = PRO(), s = q.toLowerCase();
    const stop = Math.max(sup[0] ? sup[0] * .99 : 0, r.px - 2 * atr), tgt = res[0] || r.px + 3 * atr, rr = (tgt - r.px) / (r.px - stop);
    const sig = g => T.signals.filter(x => x.group === g);
    const out = [head(r), P(`<b>Overall: ${esc(T.label)}</b> (${T.up} signals up, ${T.dn} down).`), ul([
      `<b>Trend:</b> ${r.s200 ? `price ${r.px > r.s200 ? 'above' : 'below'} the 200-day average (${n2(r.s200)})` : ''}${r.s50 ? `, ${r.px > r.s50 ? 'above' : 'below'} the 50-day (${n2(r.s50)})` : ''}: ${r.px > (r.s200 || 0) && r.px > (r.s50 || 0) ? 'uptrend' : r.px < (r.s200 || Infinity) && r.px < (r.s50 || Infinity) ? 'downtrend' : 'mixed'}.`,
      r.rsi != null ? `<b>RSI:</b> ${Math.round(r.rsi)}, ${r.rsi > 70 ? 'overbought: stretched after strong gains' : r.rsi < 30 ? 'oversold: stretched after heavy selling' : r.rsi >= 50 ? 'buyers slightly in control' : 'sellers slightly in control'}.` : null,
      ...sig('Momentum').filter(x => /MACD/.test(x.name)).map(x => `<b>MACD:</b> ${esc(x.why)}`),
      r.vr ? `<b>Volume:</b> ${r.vr}× normal${r.vr >= 2 ? ', unusually heavy' : r.vr < .7 ? ', quiet' : ''}.` : null,
      ...sig('Breakout').map(x => `<b>${esc(x.name)}:</b> ${esc(x.why)}`),
      `<b>Support:</b> ${sup.length ? sup.map(x => n2(x)).join(', ') : 'none nearby'} · <b>Resistance:</b> ${res.length ? res.map(x => n2(x)).join(', ') : 'none nearby (near highs)'}.`])];
    if (pro) out.push(H('All signals'), ul(T.signals.map(x => `${x.dir > 0 ? '▲' : x.dir < 0 ? '▼' : '•'} ${esc(x.name)}: ${esc(x.value)}. ${esc(x.why)}`)));
    if (T.conflicts.length) out.push(H('Conflicts'), ul(T.conflicts.map(esc)));
    if (/entry|exit|stop|target|risk.?reward|trade|when to buy|levels/.test(s) || pro) out.push(H('Possible levels (rule-based, not advice)'), ul([`Entry: around ${n2(r.px)}${sup[0] ? `, or on a pullback toward support at ${n2(sup[0])}` : ''}.`, `Stop: ${n2(stop)} (below support or 2 ATRs; ATR is ${n2(atr)}).`, `Target: ${n2(tgt)} (${res[0] ? 'nearest resistance' : '3 ATRs'}).`, `Risk/reward ≈ ${isFinite(rr) && rr > 0 ? rr.toFixed(1) + ':1' : 'n/a'}${rr < 2 ? ': under 2:1, so the set-up is not compelling on its own' : ''}.`]));
    out.push(P('<span class="xs mut">Technical signals are textbook interpretations. The site\'s tests find no reliable edge in timing over days or weeks.</span>'), `<p class="xs">${link('#s-' + r.t + '@j-ta', 'Technical reading')} · ${link('#s-' + r.t + '@j-t', 'trade plan')} · ${link('#s-' + r.t, 'chart')}</p>`, asof());
    return R(out.join(''), [`Entry and stop for ${r.t}`, 'What is RSI?', ...stockFollow(r, 'tech').slice(0, 2)]);
  }
  async function fundAnswer(r) {
    if (r.cls === 'ETF') return etf(r);
    const d = await det(r), M = d?.metrics || {}, A = (d?.annual || []).filter(a => a.revenue), pro = PRO();
    if (!d || !A.length) return R(head(r) + P('Detailed financial statements are not available for this one.') + asof(), stockFollow(r, 'fund'));
    const a0 = A[0], a1 = A[A.length - 1], yrsN = A.length - 1, rg = yrsN ? Math.pow(a1.revenue / a0.revenue, 1 / yrsN) - 1 : null, ng = yrsN && a0.net > 0 && a1.net > 0 ? Math.pow(a1.net / a0.net, 1 / yrsN) - 1 : null;
    const de = d.info?.debtToEquity != null ? d.info.debtToEquity / 100 : (a1.debt != null && a1.equity ? a1.debt / a1.equity : null), fin = /Financial/.test(r.sec || '') || r.cls === 'REIT';
    const fails = (d.fdet || []).filter(x => !x.pass).map(x => esc(x.test));
    const strong = [M.roe > .15, M.om > .15 || fin, (r.fs ?? 0) >= 6, rg > .05, fin || (de != null && de < 1) || M.cur > 1.5].filter(Boolean).length;
    const out = [head(r), P(`<b>${strong >= 4 ? 'Fundamentally strong' : strong >= 3 ? 'Fundamentally solid, with some weak spots' : 'Fundamentals are mixed to weak'}</b> on the numbers below (${strong} of 5 checks pass).`),
      H(`Growth over ${yrsN} years (${esc((a0.period || '').slice(0, 4))} → ${esc((a1.period || '').slice(0, 4))})`), ul([`Revenue ${big(a0.revenue)} → ${big(a1.revenue)}${rg != null ? `, ${pct(rg)} a year` : ''}.`, `Net profit ${big(a0.net)} → ${big(a1.net)}${ng != null ? `, ${pct(ng)} a year` : ''}.`, M.rev_g != null ? `Last year: revenue ${pc(M.rev_g * 100, 0)}${M.eps_g != null ? `, EPS ${pc(M.eps_g * 100, 0)}` : ''}.` : null]),
      H('Profitability'), ul([M.roe != null ? `ROE ${pct(M.roe)} (${M.roe > .15 ? 'strong' : M.roe > .08 ? 'average' : 'weak'})` : null, M.roa != null ? `ROA ${pct(M.roa)}` : null, !fin && M.gm != null ? `Gross margin ${pct(M.gm)}, operating margin ${pct(M.om)}, net margin ${pct(M.pm)}` : M.pm != null ? `Net margin ${pct(M.pm)}` : null]),
      H('Financial health'), ul([fin ? `As a ${r.cls === 'REIT' ? 'REIT' : 'financial company'}, debt is part of the business model; judge it on ${r.cls === 'REIT' ? 'gearing (capped at 50%) and interest cover' : 'capital ratios and asset quality'}, which the site doesn't hold.` : de != null ? `Debt-to-equity ${de.toFixed(2)}× (${de < .5 ? 'low' : de < 1.5 ? 'moderate' : 'high'})` : null, !fin && M.cur ? `Current ratio ${M.cur.toFixed(2)} (${M.cur > 1.5 ? 'comfortable' : M.cur >= 1 ? 'adequate' : 'tight'})` : null, a1.cfo != null ? `Operating cash flow ${big(a1.cfo)}${a1.net ? ` vs net profit ${big(a1.net)} (${a1.cfo >= a1.net ? 'profits are backed by cash' : 'cash flow trails profit, worth checking'})` : ''}` : null, a1.fcf != null && !fin ? `Free cash flow ${big(a1.fcf)}` : null, r.fs != null ? `Piotroski F-score ${r.fs}/9${fails.length ? `; failed: ${fails.join(', ')}` : ''}` : null])];
    if (pro) out.push(H('Year by year'), `<div class="scroll"><table class="sm"><thead><tr><th>Year</th><th class="n">Revenue</th><th class="n">Net</th><th class="n">EPS</th><th class="n">FCF</th></tr></thead><tbody>${A.map(a => `<tr><td>${esc((a.period || '').slice(0, 4))}</td><td class="n">${big(a.revenue)}</td><td class="n">${big(a.net)}</td><td class="n">${n2(a.eps)}</td><td class="n">${big(a.fcf)}</td></tr>`).join('')}</tbody></table></div>`);
    out.push(P('<span class="xs mut">Management quality and competitive advantage can\'t be measured directly here; lasting high ROE and margins are the best evidence in the numbers.</span>'), `<p class="xs">${link('#s-' + r.t + '@j-k', 'Key stats')} · ${link('#s-' + r.t + '@j-e', 'earnings')} · ${link('#s-' + r.t + '@j-m', 'how it earns')}</p>`, asof(' · latest annual report: ' + esc(a1.period || '')));
    return R(out.join(''), stockFollow(r, 'fund'));
  }
  async function bizAnswer(r) {
    const d = await det(r);
    return R(head(r) + (d?.summary ? P(esc(d.summary.length > 700 ? d.summary.slice(0, 700) + '…' : d.summary)) : P('No company description available.')) + (d?.earns?.length ? H('How it earns') + ul(d.earns.map(esc)) : '') + `<p class="xs">${link('#s-' + r.t + '@j-a', 'About')} · ${link('#s-' + r.t + '@j-m', 'how it earns')}</p>` + asof(), stockFollow(r));
  }
  async function divAnswer(r) {
    const d = await det(r), dv = (d?.divs || []).filter(x => x.amt > 0), a1 = (d?.annual || []).slice(-1)[0] || {}, po = d?.info?.payoutRatio ?? (a1.divpaid && a1.net > 0 ? -a1.divpaid / a1.net : null), cover = a1.fcf && a1.divpaid ? a1.fcf / -a1.divpaid : null;
    if (!r.dy && !dv.length) return R(head(r) + P(`${esc(r.n)} doesn't pay a dividend (or none is recorded).`), stockFollow(r, 'div'));
    const yr = new Date().getFullYear(), full = dv.filter(x => x.year < yr), dg = full.length >= 3 ? Math.pow(full[full.length - 1].amt / full[0].amt, 1 / (full.length - 1)) - 1 : null;
    let cuts = 0; for (let i = 1; i < full.length; i++) if (full[i].amt < full[i - 1].amt * .97) cuts++;
    const reit = r.cls === 'REIT', fin = /Financial/.test(r.sec || ''), ok = reit ? (cover == null || cover > .9) : ((po == null || po < .75) && (fin || cover == null || cover > 1.1));
    return R(head(r) + P(`<b>Dividend yield ${n2(r.dy)}%</b>${dg != null ? `, growing about ${pct(dg)} a year over ${full.length - 1} years` : ''}${cuts ? `, with ${cuts} cut${cuts > 1 ? 's' : ''} in that time` : full.length > 2 ? ', with no cuts in that time' : ''}.`) + ul([
      po != null ? `Payout ratio ${pct(po, 0)}${reit ? ' (REITs pay out about 90% by design)' : po > 1 ? ': paying more than it earns, not sustainable unless profit recovers' : po > .75 ? ': high, leaves little room' : ': leaves room to keep paying'}.` : null,
      cover != null && !fin ? `Free cash flow covers the dividend ${cover.toFixed(1)}×.` : null, dv.length ? `Per share by year: ${dv.slice(-6).map(x => `${x.year} ${n2(x.amt, 3)}`).join(' · ')}${dv.slice(-1)[0].year >= yr ? ' (this year so far)' : ''}.` : null,
      `<b>Sustainability:</b> ${ok ? 'looks sustainable on current numbers' : 'at some risk; watch earnings and cash flow'}.`]) + P('<span class="xs mut">US dividends are taxed 30% at source for Singapore residents; Singapore dividends are tax-free.</span>') + asof(), ['Best dividend stocks in Singapore', 'What is a yield trap?', ...stockFollow(r, 'div').slice(0, 2)]);
  }
  async function riskAnswer(r, q) {
    const d = await det(r), V = valuation(d), s = q.toLowerCase(), bad = (d?.f_reasons || []).filter(x => x.effect === 'down').map(x => esc(x.text)), ml = (d?.ml_reasons || []).filter(x => x.effect === 'down').slice(0, 2);
    const L = [...bad.slice(0, 4), r.vol > 35 ? `Very volatile: swings about ${r.vol}% a year${r.beta ? `, beta ${n2(r.beta)}` : ''}.` : r.beta > 1.3 ? `High market sensitivity: beta ${n2(r.beta)}, so it tends to fall more than the market.` : null,
      d?.hist?.max_dd != null ? `Its worst fall from a peak was ${pct(d.hist.max_dd, 0)}${d.hist.dd_now ? `; it is ${pct(Math.abs(d.hist.dd_now), 0)} below its high now` : ''}.` : null,
      V?.S?.bear?.per ? `Bear-case DCF value ${px(V.S.bear.per, r.ccy)} (${pc((V.S.bear.per / r.px - 1) * 100, 0)}).` : null, r.pe > 40 ? `Rich valuation (P/E ${r.pe.toFixed(0)}): disappointments get punished hard.` : null,
      r.short > 8 ? `${r.short}% of shares are sold short: many investors expect a fall.` : null, r.ed ? `Earnings on ${esc(r.ed)} could move the price sharply.` : null,
      /Financial/.test(r.sec || '') ? 'Banks: falling interest rates squeeze lending margins; a recession raises bad loans.' : null, r.cls === 'REIT' ? 'REITs: higher interest rates raise borrowing costs and make the yield less attractive.' : null,
      r.r !== 'SG' ? `Currency: for a Singapore investor, a weaker ${esc(r.ccy)} reduces your return.` : null, ...ml.map(x => `Model input: ${esc(x.factor)} ${esc(x.value)}.`)].filter(Boolean);
    const thesis = /challenge|against|thesis|invalid|wrong|bear argument|strongest argument|what am i missing/.test(s);
    const out = [head(r), H(thesis ? `The strongest case against ${esc(r.n)}` : `Main risks for ${esc(r.n)}`), ul(L.length ? L : ['No major red flags in the data; the main risk is the market itself.'])];
    if (thesis) out.push(H('What would invalidate a bullish thesis'), ul([`The verdict dropping to Hold or below, or the score falling below about 50.`, r.s200 ? `Price closing well below the 200-day average (${n2(r.s200)}).` : null, `Revenue growth or margins turning down in the next earnings report.`, V?.fv ? `Fair value estimates falling below today's price (now ${px(V.fv, r.ccy)}).` : null]));
    out.push(P('<span class="xs mut">Write your thesis and kill criteria in the Research journal so you can check them later.</span>'), `<p class="xs">${link('#s-' + r.t + '@j-r', 'Risk section')} · ${link('#journal', 'journal')}</p>`, asof());
    return R(out.join(''), [`Challenge my thesis on ${r.t}`, ...stockFollow(r, 'risk').slice(0, 3)]);
  }
  async function scoreAnswer(r) {
    const d = await det(r), E = d?.evidence || {}, W = d?.weights || {}, peers = (D.scr || []).filter(x => x.r === r.r && x.cls === r.cls && x.sc != null), rank = peers.filter(x => x.sc > r.sc).length + 1;
    const parts = Object.keys(W).map(k => ({k, v: E[k], w: W[k], c: (E[k] ?? 50) * W[k]})).sort((a, b) => b.c - a.c), lo = [...parts].sort((a, b) => (a.v ?? 50) - (b.v ?? 50))[0];
    const S = G.twoScores(r);
    return R(head(r) + P(`<b>${esc(r.rt)}, score ${r.sc}/100</b>: ranked ${rank.toLocaleString()} of ${peers.length.toLocaleString()} ${esc(REG[r.r])} ${r.cls === 'ETF' ? 'ETFs' : r.cls === 'REIT' ? 'REITs' : 'stocks'} (top ${Math.max(1, Math.round(rank / peers.length * 100))}%). Top 10% are Strong Buy, next 15% Buy, middle 50% Hold.`)
      + H('How the score is built') + (parts.length ? `<div class="scroll"><table class="sm"><thead><tr><th>Part</th><th class="n">Its score</th><th class="n">Weight</th><th class="n">Adds</th></tr></thead><tbody>${parts.map(p => `<tr><td>${esc(p.k)}</td><td class="n">${p.v ?? '–'}</td><td class="n">${(p.w * 100).toFixed(0)}%</td><td class="n">${p.c.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>` + P(`Strongest part: ${esc(parts[0].k)} (${parts[0].v}). Weakest: ${esc(lo.k)} (${lo.v}).`) : P('Breakdown not available.'))
      + (S?.bq ? P(`Separately, Business Quality ${S.bq.v}/100 and Investment Attractiveness ${S.ia.v}/100.`) : '')
      + ul((d?.f_reasons || []).slice(0, 4).map(x => `${x.effect === 'up' ? '▲' : '▼'} ${esc(x.text)}`)) + `<p class="xs">${link('#s-' + r.t + '@j-b', 'Score section')} · ${link('#help@j-ev', 'how verdicts have done')}</p>` + asof(), ['How does the score work?', ...stockFollow(r, 'score').slice(0, 3)]);
  }
  async function newsAnswer(r) {
    const d = await det(r), N = (d?.news || []).slice(0, 6);
    return R(head(r) + (N.length ? ul(N.map(n => `${esc((n.ts || '').slice(0, 10))} · ${n.url ? `<a href="${G.url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)} <span class="xs mut">(${esc(n.src || '')}${n.sent != null ? `, ${n.sent > .2 ? 'positive' : n.sent < -.2 ? 'negative' : 'neutral'}` : ''})</span>`)) + (d?.sent != null ? P(`Overall news tone: <b>${d.sent > .2 ? 'positive' : d.sent < -.2 ? 'negative' : 'mixed'}</b> (${esc(d.sent_engine || 'model')} score ${d.sent.toFixed(2)}). News is 5% of the score.`) : '') : P('No recent news found for this company.'))
      + P('<span class="xs mut">Headlines are reported news from the outlets named; tone is a model reading, and the site cannot verify claims inside articles.</span>') + asof(), stockFollow(r));
  }
  async function analystAnswer(r) {
    const d = await det(r), I = d?.info || {}, rc = (d?.recs || [])[0], tot = rc ? rc.strongBuy + rc.buy + rc.hold + rc.sell + rc.strongSell : 0;
    return R(head(r) + ul([I.targetMeanPrice ? `Average 12-month target ${px(I.targetMeanPrice, r.ccy)} (${pc((I.targetMeanPrice / r.px - 1) * 100, 0)}), range ${n2(I.targetLowPrice)} to ${n2(I.targetHighPrice)}, from ${I.numberOfAnalystOpinions || 'several'} analysts.` : 'No analyst targets available.',
      tot ? `Ratings: ${rc.strongBuy + rc.buy} buy, ${rc.hold} hold, ${rc.sell + rc.strongSell} sell (${Math.round((rc.strongBuy + rc.buy) / tot * 100)}% positive).` : null, r.an != null ? `The site's analyst component scores ${r.an}/100 (15% of the total).` : null,
      d?.rev_change != null ? `Recent estimate revisions: ${d.rev_change > 0 ? 'upward' : d.rev_change < 0 ? 'downward' : 'flat'}.` : null]) + P('<span class="xs mut">Analyst views from Yahoo Finance. They tend to be optimistic and change slowly.</span>') + asof(), stockFollow(r));
  }
  async function earnAnswer(r) {
    const d = await det(r), E = (d?.earnings || []).filter(e => e.act != null).slice(0, 4), nx = (d?.earnings || []).filter(e => e.act == null).slice(-1)[0], Qs = d?.quarterly || [];
    const q0 = Qs[0], q4 = Qs.find(x => x.period && q0?.period && +x.period.slice(0, 4) === +q0.period.slice(0, 4) - 1 && x.period.slice(5, 7) === q0.period.slice(5, 7));
    return R(head(r) + ul([E[0] ? `<b>Latest report (${esc(E[0].date)}):</b> EPS ${n2(E[0].act)} vs estimate ${n2(E[0].est)}${E[0].surprise != null ? `, a ${E[0].surprise > 0 ? 'beat' : 'miss'} of ${n2(Math.abs(E[0].surprise), 1)}%` : ''}.` : 'No recent reported earnings.',
      q0 && q4 ? `Quarter to ${esc(q0.period)}: revenue ${big(q0.revenue)} (${pc((q0.revenue / q4.revenue - 1) * 100, 0)} vs a year earlier), net profit ${big(q0.net)} (${q4.net ? pc((q0.net / q4.net - 1) * 100, 0) : '–'}).` : q0 ? `Latest quarter to ${esc(q0.period)}: revenue ${big(q0.revenue)}, net profit ${big(q0.net)}.` : null,
      E.length > 1 ? `Track record: ${E.filter(e => e.surprise > 0).length} beats in the last ${E.length} reports.` : null, nx || r.ed ? `<b>Next report:</b> ${esc(nx?.date || r.ed)}${nx?.est != null ? `, EPS estimate ${n2(nx.est)}` : ''}.` : null])
      + P('<span class="xs mut">The site has reported numbers and estimates, not the text of earnings releases, so it can\'t summarise management\'s guidance or commentary.</span>') + `<p class="xs">${link('#s-' + r.t + '@j-e', 'Earnings section')} · ${link('#calendar', 'calendar')}</p>` + asof(), stockFollow(r));
  }
  async function histAnswer(r) {
    const d = await det(r), h = d?.hist;
    if (!h) return R(head(r) + P('Long-term history isn\'t available for this one yet.'), stockFollow(r));
    const full = (h.years || []).filter(y => !y.part);
    return R(head(r) + P(`${h.years_of_data} years of data since ${esc(h.from)}.`) + ul([h.cagr ? `Compound growth a year: ${Object.entries(h.cagr).filter(([, v]) => v != null).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}.` : null,
      h.best_year ? `Best year ${h.best_year.y} (${pct(h.best_year.r, 0)}), worst ${h.worst_year?.y} (${pct(h.worst_year?.r, 0)}).` : null, full.length ? `Up in ${full.filter(y => y.r > 0).length} of ${full.length} full years; beat its market in ${full.filter(y => y.m != null && y.r > y.m).length}.` : null,
      h.max_dd != null ? `Worst fall from a peak: ${pct(h.max_dd, 0)}.${h.dd_now != null ? ` Now ${pct(Math.abs(h.dd_now), 0)} below its high.` : ''}` : null])
      + P('<span class="xs mut">Past returns do not predict future returns.</span>') + `<p class="xs">${link('#s-' + r.t + '@j-h', 'Track record')}</p>` + asof(), stockFollow(r));
  }
  function erf(x) { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
  async function fcAnswer(r) {
    const d = await det(r), L = d?.lab || {}, c3 = d?.calib, V = valuation(d), pro = PRO();
    const vol = (r.vol || 30) / 100, rf = (V?.meta?.rf ?? 4) / 100, mu = rf + (r.beta ?? 1) * .05, drift = (mu - vol * vol / 2), z = [-1.2816, 0, 1.2816];
    const qs = z.map(k => r.px * Math.exp(drift + k * vol)), pLoss = 0.5 * (1 + erf((-drift / vol) / Math.SQRT2));
    const HN = {1: '1 day', 5: '1 week', 20: '1 month', 60: '3 months', 90: '4½ months', 180: '9 months'};
    return R(head(r) + H('What the models say') + ul([c3?.beat_median != null ? `3-month engine: ${(c3.beat_median * 100).toFixed(0)}% chance to beat the median stock; stocks in the same score band averaged ${pc((c3.avg_excess || 0) * 100, 1)} vs the market in testing.` : null,
      ...Object.entries(L).map(([h, v]) => `${HN[h] || h + ' days'}: ${(v.p_cal * 100).toFixed(0)}% chance to beat the median${v.lo != null ? `, typical range ${pc(v.lo * 100, 0)} to ${pc(v.hi * 100, 0)}` : ''}.`).slice(pro ? 0 : 3)])
      + H('12-month statistical range') + ul([`Assumes ${pct(vol, 0)} yearly volatility and an expected return of ${pct(mu, 1)} (CAPM: risk-free ${pct(rf, 1)} + beta ${n2(r.beta ?? 1)} × 5%).`, `10th percentile ${px(qs[0], r.ccy)} · median ${px(qs[1], r.ccy)} · 90th percentile ${px(qs[2], r.ccy)}.`, `Chance of being lower in a year on these assumptions: about ${pct(pLoss, 0)}.`, V?.fv ? `For comparison, the fair value estimate is ${px(V.fv, r.ccy)}.` : null])
      + P('<span class="xs mut">How reliable: in out-of-sample tests the engine has a small edge at 3-9 months (rank IC about 0.04) and none under 1 month. The 12-month range comes from a lognormal model (the same maths a Monte Carlo simulation converges to), not a prediction of direction.</span>') + `<p class="xs">${link('#s-' + r.t + '@j-lab', 'Forecasts by horizon')} · ${link('#lab', 'model tests')}</p>` + asof(), ['How accurate are the forecasts?', ...stockFollow(r, 'fc').slice(0, 3)]);
  }
  async function priceAnswer(r) {
    const d = await det(r), q = LQ[r.t], I = d?.info || {}, rows = d?.ohlc || [], last = rows.slice(-1)[0];
    const y = rows.slice(-252).map(x => x[4]), lo = y.length ? Math.min(...y) : null, hi = y.length ? Math.max(...y) : null;
    return R(head(r) + ul([q?.pc ? `Previous close ${px(q.pc, r.ccy)}.` : null, last ? `Latest daily candle: open ${n2(last[1])}, high ${n2(last[2])}, low ${n2(last[3])}, ${big(last[5])} shares traded.` : null,
      lo != null ? `1-year range ${px(lo, r.ccy)} to ${px(hi, r.ccy)}; it is ${Math.round((r.px - lo) / ((hi - lo) || 1) * 100)}% of the way up.` : null, r.mc ? `Market value ${px(r.mc, r.ccy)}.` : null, `Site verdict: ${verdictLine(r)}.`])
      + P(`<span class="xs mut">${q ? 'Live prices come from SGX (Singapore), Tencent Finance and Nasdaq, with Yahoo Finance only as a backup. Some exchanges delay free quotes by up to 15 minutes.' : 'Live price unavailable right now, so this is the latest close.'}</span>`), stockFollow(r));
  }
  async function whyMove(r) {
    const d = await det(r), sec = (D.scr || []).filter(x => x.sec === r.sec && x.r === r.r && x.d1 != null && x.cls === 'Stock'), sm = sec.length ? med(sec.map(x => x.d1)) : null;
    const idx = {US: '^GSPC', SG: '^STI', JP: '^N225', HK: '^HSI', CN: '000001.SS'}[r.r], ib = (D.mk?.board || []).find(b => b.t === idx), news = (d?.news || []).slice(0, 3);
    return R(P(`<b>${sl(r)}</b> moved <b class="${cls(r.d1)}">${pc(r.d1, 2)}</b> in the latest session (${pc(r.w1, 1)} this week, ${pc(r.m1, 1)} this month).`) + ul([
      ib ? `Its market (${esc(ib.n)}) moved ${pc(ib.d1, 2)}.` : null, sm != null ? `The typical ${esc(r.sec)} stock in ${esc(REG[r.r])} moved ${pc(sm, 2)}${Math.abs(r.d1 - sm) > 2 ? ', so most of the move was specific to this company' : ', so much of it was the sector'}.` : null,
      r.vr ? `Volume was ${r.vr}× normal${r.vr >= 2 ? ': unusually heavy, often a sign of news' : ''}.` : null, r.ed && Math.abs(new Date(r.ed) - new Date()) < 3 * 864e5 ? `Earnings are due around ${esc(r.ed)}.` : null,
      ...(news.length ? news.map(n => `News ${esc((n.ts || '').slice(0, 10))}: ${n.url ? `<a href="${G.url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)} <span class="xs mut">(${esc(n.src || '')})</span>`) : ['No company-specific news found; the move may be market or sector driven.'])])
      + P('<span class="xs mut">The site can\'t know the true cause; these are the likely contributors from the data.</span>') + asof(), stockFollow(r));
  }
  const DIM = [[/worst|weakest|lowest rated|least attractive/, 'sc', 'overall score, weakest first', -1, r => r.sc], [/dividend|yield|income|payout/, 'dy', 'dividend yield', 1, r => `${n2(r.dy)}%`], [/valuation|cheap|value|undervalued|p\/e/, 'fv', 'valuation score', 1, r => r.fv], [/growth|grow/, 'fg', 'growth score', 1, r => r.fg],
    [/fundamental|quality|profitab|strong(est)? business/, 'fq', 'quality score', 1, r => r.fq], [/balance sheet|health|debt/, 'fs', 'Piotroski F-score', 1, r => `${r.fs}/9`], [/risk(?!.?reward)|safe|stable|volatil/, 'vol', 'volatility (lower is calmer)', -1, r => `${r.vol}%`],
    [/momentum|perform|return|best performer/, 'y1', '1-year return', 1, r => pc(r.y1, 0)], [/attractive|overall|best|rank|risk.?reward|suitable|balanced/, 'sc', 'overall score', 1, r => r.sc]];
  function compare(L, q) {
    const s = q.toLowerCase().replace(/compare/, ''), dim = DIM.find(([re]) => re.test(s));
    const rows = L.slice(0, 8).map(r => { const S = G.twoScores(r); return `<tr><td>${sl(r)}</td><td>${G.pill(r.rt)}</td><td class="n">${r.sc}</td><td class="n">${S?.bq?.v ?? '–'}</td><td class="n">${S?.ia?.v ?? '–'}</td><td class="n">${r.pe != null ? r.pe.toFixed(1) : '–'}</td><td class="n">${r.pb != null ? r.pb.toFixed(2) : '–'}</td><td class="n">${r.dy != null ? r.dy.toFixed(1) + '%' : '–'}</td><td class="n">${r.fg ?? '–'}</td><td class="n ${cls(r.y1)}">${pc(r.y1, 0)}</td><td class="n">${r.vol ?? '–'}%</td></tr>`; }).join('');
    const lead = (k, dir = 1) => { const v = L.filter(r => r[k] != null); return v.length ? [...v].sort((a, b) => (b[k] - a[k]) * dir)[0] : null; };
    const leaders = [['Overall score', lead('sc')], ['Quality', lead('fq')], ['Valuation', lead('fv')], ['Growth', lead('fg')], ['Dividend yield', lead('dy')], ['Financial health', lead('fs')], ['Lowest risk', lead('vol', -1)], ['1-year return', lead('y1')]].filter(x => x[1]);
    const out = [];
    if (dim) { const [, k, lb, dir, fmt] = dim, rk = L.filter(r => r[k] != null).sort((a, b) => (b[k] - a[k]) * dir); if (rk.length) out.push(P(`<b>On ${lb}:</b> ${rk.map((r, i) => `${i + 1}. ${esc(r.n)} (${fmt(r)})`).join(' · ')}`)); }
    out.push(`<div class="scroll"><table class="sm"><thead><tr><th></th><th>Verdict</th><th class="n">Score</th><th class="n">Quality</th><th class="n">Attract.</th><th class="n">P/E</th><th class="n">P/B</th><th class="n">Yield</th><th class="n">Growth</th><th class="n">1 yr</th><th class="n">Vol</th></tr></thead><tbody>${rows}</tbody></table></div>`,
      H('Who leads where'), ul(leaders.map(([k, r]) => `${k}: <b>${esc(r.n)}</b>`)), P('Different goals favour different leaders: yield for income, quality and low volatility for a balanced investor, attractiveness for value hunters.'),
      `<p class="xs">${link('#compare=' + L.map(r => r.t).join(','), 'Open the full comparison')}</p>`, asof());
    ctx.list = L;
    return R(out.join(''), ['Which has the best dividend?', 'Which is cheapest?', 'Which has the strongest balance sheet?', `Is ${nm(L[0])} a buy?`]);
  }
  const peersOf = r => { const big = x => (x.mc || 0) > (r.mc || 0) / 50, f = [x => x.ind && x.ind === r.ind && x.r === r.r, x => x.ind && x.ind === r.ind, x => x.sec === r.sec && x.r === r.r]; for (const g of f) { const L = (D.scr || []).filter(x => x.t !== r.t && x.cls === r.cls && g(x) && big(x)).sort((a, b) => mcu(b) - mcu(a)).slice(0, 3); if (L.length >= 2) return L; } return []; };

  // ================================================================ screens and lists
  const SCREEN = [
    [/dividend|income|yield/, 'dividend', r => r.dy >= 3 && r.dy <= 12 && (r.fs ?? 0) >= 5, r => r.dy, r => `yield ${r.dy.toFixed(1)}%`],
    [/undervalu|cheap|bargain|below (estimated )?fair value|attractive valuation|value stock|value investing|low p\/e|attractive p\/e/, 'value', r => r.fv >= 65 && (r.fq ?? 0) >= 45, r => r.fv, r => `value ${r.fv}`],
    [/revenue growth|growth|growing|fast/, 'growth', r => r.fg >= 65, r => r.fg, r => `growth ${r.fg}`],
    [/momentum|uptrend|winners|rising|trending/, 'momentum', r => r.y1 >= 15 && r.y1 <= 300 && r.px > r.s200 && (r.sc ?? 0) >= 50, r => r.y1, r => `${pc(r.y1, 0)} in a year`],
    [/quality|strong(est)? (fundamentals|business)|fundamentally strong|profitab|cash flow|free cash/, 'quality', r => r.fq >= 70, r => r.fq + (r.fs ?? 0) * 2, r => `quality ${r.fq}`],
    [/low debt|strong(est)? balance sheet|healthy|financial health/, 'quality', r => (r.fs ?? 0) >= 7, r => (r.fs ?? 0) * 10 + (r.fq ?? 0), r => `F-score ${r.fs}/9`],
    [/low(er)? risk|safe|defensive|calm|stable|low volatility/, 'lowrisk', r => (r.vol ?? 99) < 22 && r.vol >= 10 && (r.fq ?? 0) >= 55, r => -(r.vol ?? 99), r => `volatility ${r.vol}%`],
    [/earnings (momentum|revisions)|positive (earnings )?revisions|upgrades/, null, r => (r.em ?? 0) >= 70, r => r.em, r => `earnings momentum ${r.em}`],
    [/unusual volume|volume spike|heavy volume|most traded/, null, r => (r.vr ?? 0) >= 2 && (r.mc || 0) > 3e8 * fx1(r), r => r.vr, r => `${r.vr}× normal volume`],
    [/oversold/, null, r => (r.rsi ?? 50) < 32 && (r.sc ?? 0) >= 55, r => -(r.rsi ?? 50), r => `RSI ${Math.round(r.rsi)}`],
    [/risk.?adjusted|sharpe/, null, r => (r.sc ?? 0) >= 60, r => (r.sc - 50) / Math.max(10, r.vol || 30), r => `score ${r.sc}, vol ${r.vol}%`],
    [/\bbest\b|\btop\b|recommend|opportunit|what (should|to) buy|ideas|strongest|biggest/, 'best', r => /Buy/.test(r.rt || '') && mcu(r) >= 2e9, r => r.sc, r => `score ${r.sc}`]];
  function screen(q) {
    const s = q.toLowerCase(), mk = marketIn(q); let hits = SCREEN.filter(([re]) => re.test(s)); if (hits.length > 1) hits = hits.filter(h => h[1] !== 'best');
    if (!hits.length) return null;
    const reit = /\breits?\b/.test(s), wantEtf = /\betfs?\b/.test(s);
    let L = (D.scr || []).filter(r => G.prefOK(r) && (wantEtf ? r.cls === 'ETF' : reit ? r.cls === 'REIT' : ['Stock', 'REIT'].includes(r.cls)) && (!mk || r.r === mk) && (r.dv ?? 0) >= 1e6 && !/Sell/.test(r.rt || '') && (wantEtf || (!/\b(fund|income trust|closed.end)\b/i.test(r.n || '') && (r.mc || 0) / fx1(r) >= 5e8)));
    hits.forEach(([, , f]) => { L = L.filter(r => { try { return f(r); } catch { return false; } }); });
    const [, cat, , key] = hits[0];
    L.sort((a, b) => key(b) - key(a)); const top = L.slice(0, 8); ctx.list = top;
    return R(P(top.length ? `Top matches${mk ? ' in ' + esc(REG[mk]) : ''} (${esc(hits.map(h => h[1] || 'screen').join(' + '))}${reit ? ', REITs only' : ''}), from ${L.length} that qualify:` : 'Nothing meets all of that right now. That can be the right answer; try fewer conditions or another market.')
      + (top.length ? `<ol class="sm" style="padding-left:18px;margin:4px 0">${top.map(r => `<li>${sl(r)} ${G.pill(r.rt)} <span class="xs mut">${esc(hits.map(h => { try { return h[4](r); } catch { return ''; } }).join(', '))} · score ${r.sc}</span></li>`).join('')}</ol>` : '')
      + `<p class="xs">${cat ? link('#radar=' + cat + ':' + (mk || 'All'), 'Opportunity Radar: fair values, risks and catalysts') + ' · ' : ''}${link('#scan', 'build your own rules')}</p>` + asof(), top[0] ? [`Is ${nm(top[0])} a buy?`, `Compare ${top.slice(0, 3).map(r => r.t).join(', ')}`, `What are the risks for ${nm(top[0])}?`] : []);
  }
  function avoid(q) {
    const mk = marketIn(q), L = (D.scr || []).filter(r => r.cls === 'Stock' && /Sell/.test(r.rt || '') && (!mk || r.r === mk) && (r.mc || 0) > 2e9 * fx1(r)).sort((a, b) => a.sc - b.sc).slice(0, 8);
    return R(P(`Lowest-rated sizeable stocks${mk ? ' in ' + esc(REG[mk]) : ''}: weak fundamentals, weak models or both.`) + `<ol class="sm" style="padding-left:18px;margin:4px 0">${L.map(r => `<li>${sl(r)} ${G.pill(r.rt)} <span class="xs mut">score ${r.sc} · 1 yr ${pc(r.y1, 0)}</span></li>`).join('')}</ol>` + P('Also avoid: putting more than about 10% in one stock, money you need within 3 years in shares, and very high yields with weak quality (yield traps).') + `<p class="xs">${link('#home=watch', 'Watch out')} · ${link('#home=watch', 'avoid / short ideas')}</p>` + asof(), L[0] ? [`Why is ${nm(L[0])} rated ${L[0].rt}?`] : []);
  }
  function etfList(q) {
    const s = q.toLowerCase(), k = [[/japan/, /japan|nikkei|topix/i], [/china|hong kong/, /china|hong kong|hang seng|csi/i], [/singapore|\bsti\b/, /singapore|\bsti\b|straits/i], [/india/, /india/i], [/europe/, /europe|stoxx/i], [/emerging/, /emerging/i], [/global|world/, /world|global|acwi/i], [/bond|fixed income|treasur/, /bond|treasur|fixed/i], [/gold/, /gold/i], [/reit|property/, /reit|real estate|property/i], [/dividend|income/, /dividend|income|yield/i], [/tech|nasdaq/, /tech|nasdaq|qqq/i], [/s&p|sp500/, /s&p 500/i]].find(([re]) => re.test(s));
    let L = (D.scr || []).filter(r => G.prefOK(r) && r.cls === 'ETF' && (r.dv ?? 0) >= 2e6 && (!k || k[1].test((r.n || '') + ' ' + (r.cat || ''))));
    L.sort((a, b) => ((b.sc ?? 0) + ((b.dv ?? 0) > 5e7 ? 5 : 0)) - ((a.sc ?? 0) + ((a.dv ?? 0) > 5e7 ? 5 : 0))); L = L.slice(0, 8);
    return R(P(`${k ? 'ETFs matching that' : 'Large, liquid ETFs'}, ranked by the site's score:`) + `<ol class="sm" style="padding-left:18px;margin:4px 0">${L.map(r => `<li>${sl(r)} ${G.pill(r.rt)} <span class="xs mut">${esc(r.cat || '')} · fee ${r.er != null ? r.er + '%' : '–'} · yield ${n2(r.dy)}% · 1 yr ${pc(r.y1, 0)}</span></li>`).join('')}</ol>`
      + P('For long-term investing, most people start with a cheap, broad index fund (global or S&P 500) plus the STI ETF for Singapore. Singapore investors often prefer Ireland-domiciled versions for lower dividend tax.') + `<p class="xs">${link('#explore@h-etf', 'ETFs by category')}</p>` + asof(), ['What is an expense ratio?', 'Accumulating vs distributing ETFs', 'Compare SPY and QQQ']);
  }
  function earningsWeek(q) {
    const mk = marketIn(q), now = new Date(), t0 = new Date(now.toDateString()), end = new Date(now.getTime() + 8 * 864e5), mine = new Set([...(store.get('id_watch', []) || []), ...((store.get('id_hold', {}) || {}).tx || []).map(x => x.t)]);
    const L = (D.scr || []).filter(r => r.ed && new Date(r.ed) >= t0 && new Date(r.ed) <= end && (!mk || r.r === mk) && r.cls !== 'ETF').sort((a, b) => (mine.has(b.t) - mine.has(a.t)) || mcu(b) - mcu(a)).slice(0, 10);
    return R(L.length ? P(`Reporting in the next week${mk ? ' in ' + esc(REG[mk]) : ''} (largest first${mine.size ? ', yours on top' : ''}):`) + ul(L.map(r => `${esc(r.ed)} · ${sl(r)} ${G.pill(r.rt)}${mine.has(r.t) ? ' <b>(yours)</b>' : ''}`)) + `<p class="xs">${link('#calendar', 'Full calendar')}</p>` + asof() : P('No earnings dates found for the next week.'), L[0] ? [`${nm(L[0])} earnings history`] : []);
  }

  // ================================================================ best / worst / middle within a group ("worst oil company", "best Singapore bank")
  const GROUPS = [
    [/\boil( and gas| & gas)?\b|petroleum|\bcrude\b|\brefin/, 'oil & gas companies', r => /^Oil & Gas/.test(r.ind || '')],
    [/\benergy\b/, 'energy companies', r => r.sec === 'Energy'], [/\bcoal\b/, 'coal companies', r => /Coal/.test(r.ind || '')], [/uranium|nuclear/, 'uranium companies', r => /Uranium/.test(r.ind || '')],
    [/\bbanks?\b|banking/, 'banks', r => /^Banks/.test(r.ind || '')], [/insur/, 'insurers', r => /^Insurance/.test(r.ind || '')], [/asset manag|fund manag/, 'asset managers', r => /Asset Management/.test(r.ind || '')],
    [/payment|fintech/, 'payment companies', r => /Payment|Credit Services/.test(r.ind || '')], [/exchange operator|stock exchange/, 'exchanges', r => /Stock Exchanges/.test(r.ind || '')],
    [/\breits?\b|property trust/, 'REITs', r => r.cls === 'REIT'], [/property|real estate|developer/, 'property companies', r => r.sec === 'Real Estate' && r.cls !== 'REIT'],
    [/semiconductor|chip/, 'chip makers', r => /Semiconductor/.test(r.ind || '')], [/software|saas/, 'software companies', r => /^Software/.test(r.ind || '')],
    [/\btech(nology)?\b/, 'tech companies', r => r.sec === 'Technology'], [/internet|e-?commerce|online retail/, 'internet companies', r => /Internet/.test(r.ind || '')],
    [/telecom|telco/, 'telecom companies', r => /Telecom/.test(r.ind || '')], [/media|entertainment|streaming/, 'media companies', r => /Entertainment|Broadcasting|Publishing/.test(r.ind || '')],
    [/biotech/, 'biotech companies', r => /Biotechnology/.test(r.ind || '')], [/pharma|drug ?maker/, 'drug makers', r => /Drug Manufacturers/.test(r.ind || '')], [/health ?care|healthcare|medical|hospital/, 'healthcare companies', r => r.sec === 'Healthcare'],
    [/airline/, 'airlines', r => /Airlines/.test(r.ind || '')], [/shipping|shipbuild/, 'shipping companies', r => /Marine Shipping/.test(r.ind || '')], [/logistic|freight/, 'logistics companies', r => /Logistics|Trucking|Railroads/.test(r.ind || '')],
    [/car ?maker|auto(mobile|maker)?s?\b|\bev makers?|electric vehicle/, 'carmakers', r => /Auto Manufacturers/.test(r.ind || '')], [/defen[cs]e|aerospace/, 'defence and aerospace companies', r => /Aerospace/.test(r.ind || '')],
    [/gold miner|gold compan|\bgold stocks?/, 'gold miners', r => /^Gold$/.test(r.ind || '')], [/\bmin(ing|ers?)\b|metals/, 'mining companies', r => /Mining|Gold|Copper|Silver|Steel|Aluminum/.test(r.ind || '')],
    [/\bsteel/, 'steel makers', r => /Steel/.test(r.ind || '')], [/chemical/, 'chemical companies', r => /Chemicals/.test(r.ind || '')],
    [/utilit|power compan|electricity/, 'utilities', r => r.sec === 'Utilities'], [/solar|renewable|clean energy/, 'renewable energy companies', r => /Solar|Renewable/.test(r.ind || '')],
    [/food|beverage|drinks?\b/, 'food and drink companies', r => /Food|Beverages|Confectioners|Farm Products/.test(r.ind || '')], [/supermarket|grocer/, 'grocers', r => /Grocery|Discount Stores/.test(r.ind || '')],
    [/retail|shop/, 'retailers', r => /Retail|Stores/.test(r.ind || '')], [/restaurant|fast food/, 'restaurant chains', r => /Restaurants/.test(r.ind || '')],
    [/casino|gaming|gambling/, 'casino and gaming companies', r => /Casinos|Gambling|Electronic Gaming/.test(r.ind || '')], [/hotel|travel|tourism/, 'travel companies', r => /Lodging|Travel|Resorts/.test(r.ind || '')],
    [/construction|engineering/, 'construction and engineering firms', r => /Engineering & Construction|Residential Construction|Building/.test(r.ind || '')], [/industrial/, 'industrial companies', r => r.sec === 'Industrials'],
    [/consumer/, 'consumer companies', r => /^Consumer/.test(r.sec || '')], [/financial|finance/, 'financial companies', r => r.sec === 'Financial Services'],
    [/\betfs?\b|index funds?/, 'ETFs', r => r.cls === 'ETF']];
  const SUPER = [
    [/\b(best|top) perform|\b(biggest|top) (gainers?|winners?)|\bup the most\b|rose the most|risen most/, 'gainer', 'best return', null, -1],
    [/\b(worst perform|biggest (losers?|fallers?)|down the most|fell the most|dropped the most)/, 'loser', 'worst return', null, 1],
    [/\b(worst|weakest|lowest[- ]rated|bottom|poorest|least attractive)\b/, 'worst', 'lowest site score', r => r.sc, 1],
    [/\b(average|middle|medium|mid|typical|median|middling|in between|mediocre)\b/, 'middle', 'scores in the middle', r => r.sc, 0],
    [/\b(cheapest|lowest (p\/?e|valuation)|best value)\b/, 'cheapest', 'lowest P/E (profitable companies)', r => r.pe > 0 ? r.pe : null, 1],
    [/\b(most expensive|priciest|highest (p\/?e|valuation))\b/, 'priciest', 'highest P/E', r => r.pe > 0 && r.pe < 300 ? r.pe : null, -1],
    [/\b(highest (dividend|yield)|best (dividend|yield|income)|most (dividend|income))\b/, 'yield', 'highest dividend yield', r => r.dy > 0 && r.dy < 20 ? r.dy : null, -1],
    [/\b(biggest|largest)\b/, 'biggest', 'largest by market value', r => mcu(r) || null, -1], [/\b(smallest)\b/, 'smallest', 'smallest by market value', r => mcu(r) || null, 1],
    [/\b(riskiest|most volatile|most risky)\b/, 'riskiest', 'most volatile', r => r.vol, -1], [/\b(safest|least volatile|least risky|most stable|lowest risk)\b/, 'safest', 'least volatile', r => r.vol >= 8 ? r.vol : null, 1],
    [/\b(fastest[- ]growing|most growth|highest growth)\b/, 'growth', 'highest growth score', r => r.fg, -1], [/\b(most profitable|highest quality|best quality)\b/, 'quality', 'highest quality score', r => r.fq, -1],
    [/\b(best|top|strongest|highest[- ]rated|leading|number one|no\.? ?1|most attractive|recommended)\b/, 'best', 'highest site score', r => r.sc, -1]];
  function superlative(q) {
    const s = q.toLowerCase(), sp = SUPER.find(([re]) => re.test(s)); if (!sp) return null;
    const g = GROUPS.find(([re]) => re.test(s)), mk = marketIn(q);
    if (!g && !mk && !['gainer', 'loser'].includes(sp[1]) && !/\b(stocks?|compan(y|ies)|shares?|firms?|businesses|names)\b/.test(s)) return null;
    if (!g && ['best', 'yield', 'growth', 'quality', 'safest'].includes(sp[1])) return null;   // "best stocks" keeps the ready-made screen with quality filters
    const per = /today|this session/.test(s) ? 'd1' : /this week|past week/.test(s) ? 'w1' : /this month|past month/.test(s) ? 'm1' : 'y1', perL = {d1: 'today', w1: 'this week', m1: 'this month', y1: 'over a year'}[per];
    const key = sp[3] || (r => r[per]), dir = sp[4];
    let L = (D.scr || []).filter(r => (g ? g[2](r) : ['Stock', 'REIT'].includes(r.cls)) && (!mk || r.r === mk) && r.sc != null && (r.dv ?? 0) >= 2e5 && (sp[1] === 'smallest' || mcu(r) >= (['gainer', 'loser'].includes(sp[1]) ? 1e9 : 3e8) || r.cls === 'ETF') && !/\bfund\b/i.test(r.n || '') && (!['gainer', 'loser'].includes(sp[1]) || Math.abs(r[per] ?? 0) < 80));
    L = L.filter(r => { const v = key(r); return v != null && isFinite(v); });
    if (!L.length) return R(P(`I couldn't find ${g ? esc(g[1]) : 'stocks'}${mk ? ' in ' + esc(REG[mk]) : ''} with enough data for that.`), ['Best stocks in Singapore']);
    L.sort((a, b) => (key(a) - key(b)) * (dir || 1));
    let top = L.slice(0, 8);
    if (sp[1] === 'middle') { const m = L.length >> 1; top = L.slice(Math.max(0, m - 3), m + 4); }
    ctx.list = top;
    const what = `${g ? g[1] : 'stocks'}${mk ? ' in ' + REG[mk] : ''}`, show = r => sp[1] === 'gainer' || sp[1] === 'loser' ? `${pc(r[per], 1)} ${perL}` : sp[1] === 'cheapest' || sp[1] === 'priciest' ? `P/E ${r.pe.toFixed(1)}` : sp[1] === 'yield' ? `yield ${r.dy.toFixed(1)}%` : sp[1] === 'biggest' || sp[1] === 'smallest' ? `${r.ccy} ${big(r.mc)}` : sp[1] === 'riskiest' || sp[1] === 'safest' ? `volatility ${r.vol}%` : sp[1] === 'growth' ? `growth ${r.fg}` : sp[1] === 'quality' ? `quality ${r.fq}` : `score ${r.sc}`;
    const title = {worst: `Weakest ${what}`, middle: `${what[0].toUpperCase() + what.slice(1)} in the middle of the pack`, best: `Strongest ${what}`}[sp[1]] || `${what[0].toUpperCase() + what.slice(1)}: ${sp[2]}${sp[1] === 'gainer' || sp[1] === 'loser' ? ' ' + perL : ''}`;
    const how = sp[1] === 'worst' || sp[1] === 'best' || sp[1] === 'middle' ? `Ranked by the site's overall score (fundamentals, price models, analysts, earnings, stability and news), out of ${L.length} ${esc(g ? g[1] : 'stocks')} with enough data.` : `Ranked by ${sp[2]}, out of ${L.length} with enough data.`;
    const other = sp[1] === 'worst' ? `Best ${g ? g[1] : 'stocks'}${mk ? ' in ' + REG[mk] : ''}` : `Worst ${g ? g[1] : 'stocks'}${mk ? ' in ' + REG[mk] : ''}`;
    return R(P(`<b>${esc(title)}</b>`) + `<ol class="sm" style="padding-left:18px;margin:4px 0">${top.map(r => `<li>${sl(r)} ${G.pill(r.rt)} <span class="xs mut">${esc(show(r))} · ${esc(REG[r.r])}${sp[1] !== 'best' && sp[1] !== 'worst' && sp[1] !== 'middle' ? ` · score ${r.sc}` : ''}</span></li>`).join('')}</ol>`
      + P(`<span class="xs mut">${how} Small and thinly traded companies are left out.${sp[1] === 'worst' ? ' "Weakest" means the evidence is poorest today, not that the company will fail.' : ''}</span>`) + asof(), [other, top[0] ? `Why is ${nm(top[0])} rated ${top[0].rt}?` : null, top.length > 2 ? `Compare ${top.slice(0, 3).map(r => r.t).join(', ')}` : null, `Cheapest ${g ? g[1] : 'stocks'}`].filter(Boolean));
  }

  // ================================================================ markets, assets, economy
  let MACRO = null; const macro = async () => MACRO || (MACRO = await fetch('data/macro.json').then(r => r.json()).catch(() => null));
  function boardAnswer(b, q) {
    const c = concept(b.n.toLowerCase()) || concept(q), pos = b.hi52 && b.lo52 ? (b.px - b.lo52) / (b.hi52 - b.lo52) : null, yld = /yield/.test(b.n);
    return R(P(`<b>${esc(b.n)}</b>: ${yld ? n2(b.px, 2) + '%' : n2(b.px, b.px < 10 ? 4 : 2)}${b.u && !['pts', '%'].includes(b.u) && !yld ? ' ' + esc(b.u) : ''} <span class="${cls(b.d1)}">${pc(b.d1, 2)} today</span>`) + ul([`1 week ${pc(b.w1, 1)} · 1 month ${pc(b.m1, 1)} · this year ${pc(b.ytd, 1)} · 1 year ${pc(b.y1, 1)}.`, b.trend ? `Trend: ${esc(b.trend)}.` : null, pos != null ? `52-week range ${n2(b.lo52)} to ${n2(b.hi52)}; it sits ${Math.round(pos * 100)}% of the way up.` : null,
      b.t === '^VIX' ? (b.px < 15 ? 'Calm markets.' : b.px <= 25 ? 'Normal range, a little nervous above 20.' : b.px < 40 ? 'Stressed: elevated fear.' : 'Panic levels.') : null])
      + (c && c.kind === 'kb' && c.c.cat !== 'Site' ? H('What drives it') + P(esc(c.c.simple)) : '') + `<p class="xs">${link('#markets=macro', 'Markets board')}${/^\^/.test(b.t) ? ' · ' + link('#i-' + b.t, 'index page') : ''}</p>` + P(`<span class="xs mut">${LQ[b.t] ? liveTag(b.t) + ' · ' : ''}Source: Yahoo Finance; may be delayed.</span>`), ['How is the market today?', 'Is market sentiment bullish?']);
  }
  async function market(q) {
    const mk = marketIn(q), B = D.brief || {}, board = D.mk?.board || [], pick = t => board.find(b => b.t === t);
    if (mk) {
      const idx = {US: ['^GSPC', '^IXIC'], SG: ['^STI'], JP: ['^N225'], HK: ['^HSI'], CN: ['000001.SS']}[mk].map(pick).filter(Boolean), L = (D.scr || []).filter(r => r.r === mk && r.cls === 'Stock' && r.d1 != null), up = L.filter(r => r.d1 > 0).length;
      const big1 = L.filter(r => (r.mc || 0) > 5e9 * fx1(r)).sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1)).slice(0, 4), best = L.filter(r => /Buy/.test(r.rt || '') && (r.mc || 0) > 2e9 * fx1(r)).sort((a, b) => b.sc - a.sc).slice(0, 4);
      const pe = med(L.filter(r => r.pe > 0 && r.pe < 100 && (r.mc || 0) > 1e9 * fx1(r)).map(r => r.pe));
      return R(P(`<b>${esc(REG[mk])} market</b>`) + ul([...idx.map(b => `${esc(b.n)} ${n2(b.px)} <span class="${cls(b.d1)}">${pc(b.d1, 2)}</span> today, ${pc(b.m1, 1)} over a month, trend ${esc(b.trend || '–')}.`), L.length ? `Breadth: ${Math.round(up / L.length * 100)}% of ${L.length.toLocaleString()} stocks rose in the latest session.` : null, pe ? `Median P/E of larger companies: ${pe.toFixed(1)}.` : null,
        big1.length ? `Big movers: ${big1.map(r => `${sl(r)} <span class="${cls(r.d1)}">${pc(r.d1, 1)}</span>`).join(', ')}.` : null, best.length ? `Top-rated: ${best.map(sl).join(', ')}.` : null]) + `<p class="xs">${link('#mk=' + mk, REG[mk] + ' market page')}</p>` + asof(), [`Best stocks in ${REG[mk]}`, `Best dividend stocks in ${REG[mk]}`, 'Is market sentiment bullish?']);
    }
    const idx = [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^STI', 'STI'], ['^N225', 'Nikkei'], ['^HSI', 'Hang Seng']].map(([t, n]) => { const b = pick(t); return b ? `${n} <span class="${cls(b.d1)}">${pc(b.d1, 2)}</span>` : null; }).filter(Boolean);
    const M = await macro(), reg = (M?.regimes || []).map(r => `${esc(r.name)}: ${esc(r.label)}`).join('; ');
    const mv = (D.scr || []).filter(r => r.cls === 'Stock' && (r.mc || 0) > 2e10 * fx1(r) && r.d1 != null).sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1)).slice(0, 4);
    return R(P(`<b>${esc(B.headline || 'Markets')}</b>`) + P(idx.join(' · ')) + (B.lead ? P(esc(B.lead)) : '') + (reg ? P(`<b>Conditions:</b> ${reg}.`) : '') + (mv.length ? P(`<b>Big movers among large companies:</b> ${mv.map(r => `${sl(r)} <span class="${cls(r.d1)}">${pc(r.d1, 1)}</span>`).join(', ')}`) : '') + `<p class="xs">${link('#home', 'Today page')} · ${link('#news', 'news')}</p>` + asof(), ['Is market sentiment bullish?', 'Which sectors are strongest?', 'What is happening in Singapore?']);
  }
  async function sentiment() {
    const b = t => (D.mk?.board || []).find(x => x.t === t), vix = b('^VIX'), sp = b('^GSPC'), L = (D.scr || []).filter(r => r.cls === 'Stock' && r.d1 != null), up = L.filter(r => r.d1 > 0).length / (L.length || 1);
    const ns = (D.news || []).filter(n => n.sent != null), nm = ns.length ? ns.reduce((a, n) => a + n.sent, 0) / ns.length : null, M = await macro();
    let pts = 0; if (vix) pts += vix.px < 18 ? 1 : vix.px > 25 ? -1 : 0; if (sp?.trend) pts += /up/i.test(sp.trend) ? 1 : /down/i.test(sp.trend) ? -1 : 0; pts += up > .6 ? 1 : up < .4 ? -1 : 0; if (nm != null) pts += nm > .1 ? 1 : nm < -.1 ? -1 : 0;
    return R(P(`<b>Sentiment reads ${pts >= 2 ? 'bullish' : pts <= -2 ? 'bearish' : 'mixed'}</b> on four gauges:`) + ul([vix ? `VIX ${vix.px.toFixed(1)}: ${vix.px < 15 ? 'calm' : vix.px > 25 ? 'fearful' : 'normal range'}.` : null, sp ? `S&P 500 trend: ${esc(sp.trend || '–')}, ${pc(sp.m1, 1)} this month.` : null, `Breadth: ${Math.round(up * 100)}% of all stocks rose in the latest session.`, nm != null ? `News tone across ${ns.length} recent stories: ${nm > .1 ? 'positive' : nm < -.1 ? 'negative' : 'neutral'} (${nm.toFixed(2)}).` : null, ...(M?.regimes || []).map(r => `${esc(r.name)} regime: ${esc(r.label)}.`), D.brief?.regime ? `The site's one-word read: ${esc(D.brief.regime)}.` : null])
      + P('<span class="xs mut">Sentiment describes the mood now. Extreme fear has often been a better time to buy than extreme greed, but timing is unreliable.</span>') + asof(), ['What is the VIX?', 'How is the market today?']);
  }
  function sectors(q) {
    const mk = marketIn(q);
    if ((mk && mk !== 'US') || /industr/.test(q)) {
      const L = (D.scr || []).filter(r => r.cls === 'Stock' && (!mk || r.r === mk) && r.m1 != null && r.sec), by = {}; L.forEach(r => (by[r.sec] = by[r.sec] || []).push(r));
      const S = Object.entries(by).filter(([, v]) => v.length >= 5).map(([k, v]) => ({k, m1: med(v.map(r => r.m1)), m3: med(v.map(r => r.m3)), n: v.length})).sort((a, b) => b.m3 - a.m3);
      return R(P(`Sectors in ${esc(REG[mk] || 'all markets')}, median stock return, strongest first over 3 months:`) + `<ol class="sm" style="padding-left:18px;margin:4px 0">${S.map(s => `<li>${esc(s.k)} <span class="${cls(s.m3)}">3M ${pc(s.m3, 1)}</span> <span class="xs mut">1M ${pc(s.m1, 1)} · ${s.n} stocks</span></li>`).join('')}</ol><p class="xs">${link('#markets=sectors', 'Sector map')}</p>` + asof(), ['Which sectors are strongest?', mk ? `Best stocks in ${REG[mk]}` : 'Best stocks in Singapore']);
    }
    const S = (D.mk?.sectors || []).filter(s => s.m1 != null).sort((a, b) => b.m1 - a.m1);
    return R(P('US sector ETFs, strongest to weakest over the past month:') + `<ol class="sm" style="padding-left:18px;margin:4px 0">${S.map(s => `<li>${esc(s.n || s.t)} <span class="${cls(s.m1)}">1M ${pc(s.m1, 1)}</span> <span class="xs mut">this year ${pc(s.ytd, 1)} · today ${pc(s.d1, 1)}</span></li>`).join('')}</ol><p class="xs">${link('#markets=sectors', 'Sectors and industries in every market')}</p>` + asof(), ['Which sectors are strongest in Singapore?', 'How do interest rates affect stocks?']);
  }
  function intlValuation() {
    const rows = ['US', 'SG', 'JP', 'HK', 'CN'].map(mk => { const L = (D.scr || []).filter(r => r.r === mk && r.cls === 'Stock' && (r.mc || 0) > 1e9 * fx1(r)); return {mk, pe: med(L.filter(r => r.pe > 0 && r.pe < 100).map(r => r.pe)), pb: med(L.filter(r => r.pb > 0 && r.pb < 30).map(r => r.pb)), dy: med(L.filter(r => r.dy > 0).map(r => r.dy)), y1: med(L.map(r => r.y1)), n: L.length}; });
    return R(P('Median valuation of companies worth over about US$1B:') + `<div class="scroll"><table class="sm"><thead><tr><th>Market</th><th class="n">P/E</th><th class="n">P/B</th><th class="n">Yield</th><th class="n">1 yr</th><th class="n">Stocks</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(REG[x.mk])}</td><td class="n">${n2(x.pe, 1)}</td><td class="n">${n2(x.pb)}</td><td class="n">${n2(x.dy)}%</td><td class="n ${cls(x.y1)}">${pc(x.y1, 0)}</td><td class="n">${x.n}</td></tr>`).join('')}</tbody></table></div>`
      + P('Lower P/E and P/B mean cheaper on today\'s profits and assets, but differences partly reflect sector mix (the US is tech-heavy, Singapore bank-heavy) and growth. Overseas investing also adds currency risk.') + asof(), ['What is currency risk?', 'Best stocks in Japan']);
  }
  async function economy(q) {
    const M = await macro(); if (!M) return null;
    const s = q.toLowerCase(), mk = marketIn(q), rg = mk === 'SG' ? 'Singapore' : mk === 'US' ? 'US' : null;
    const want = (M.series || []).filter(x => (/inflation|cpi|price/.test(s) && /cpi|core|ppi/.test(x.key)) || (/rate|fed|interest/.test(s) && /ffr|2s10s|3m10y/.test(x.key)) || (/job|unemploy|employ|payroll/.test(s) && /unemp|payroll/.test(x.key)) || (/gdp|growth|economy|recession/.test(s) && /gdp|2s10s/.test(x.key)) || (/yield curve|invert/.test(s) && /2s10s|3m10y/.test(x.key)) || (/sentiment|confidence/.test(s) && /sent/.test(x.key)));
    const W2 = rg ? want.filter(x => x.region === rg) : want, L = W2.length ? W2 : want.length ? want : (M.series || []).slice(0, 8), inv = (M.series || []).find(x => x.key === '2s10s');
    return R(ul(L.map(x => `<b>${esc(x.region)} ${esc(x.name)}:</b> ${x.last}${String(x.unit).startsWith('%') ? '%' : ''} (${esc(String(x.date).slice(0, 7))}${x.year_ago != null ? `, a year earlier ${x.year_ago}` : ''})${x.stale ? ' <span class="dn">old</span>' : ''}. <span class="xs mut">${esc(x.why || '')} Source: ${esc(x.source || '')}.</span>`))
      + (/yield curve|invert/.test(s) && inv ? P(`The 10-year minus 2-year spread is ${inv.last} points: the curve is <b>${inv.last < 0 ? 'inverted' : 'not inverted'}</b>.`) : '') + `<p class="xs">${link('#markets=econ', 'All economic data and the yield curve')}</p>`, ['How do interest rates affect stocks?', 'What is the yield curve?']);
  }
  async function accuracy() {
    const L = await fetch('data/lab.json').then(r => r.json()).catch(() => null), E = D.model?.metrics?.Ensemble;
    return R(P('Tested on 12 years of history the models never saw:') + ul([E ? `<b>3-month engine:</b> rank IC ${(E.ic || 0).toFixed(3)}, t ${(E.ic_t || 0).toFixed(1)}, right direction ${((E.ic_hit || 0) * 100).toFixed(0)}% of weeks. A small but real edge.` : null,
      ...(L?.horizons ? Object.entries(L.horizons).map(([h, m]) => `${h} days: IC ${m.ic.toFixed(3)} (t ${m.ic_t})${m.ic_t >= 2 ? '' : m.ic > .02 ? ', weak' : ', no reliable edge'}`) : [])])
      + P('Short horizons (1 day to 1 month) are close to a coin flip; 3 to 9 months show a small edge. Past accuracy is no guarantee.') + `<p class="xs">${link('#lab', 'Forecast model tests')} · ${link('#help@j-ev', 'live scoreboard')}</p>`, ['What is the information coefficient?', 'What is overfitting?']);
  }

  // ================================================================ portfolios
  function realPositions() {
    const Hh = store.get('id_hold', null) || {tx: []}, Pm = {};
    [...(Hh.tx || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(x => {
      const p = Pm[x.t] = Pm[x.t] || {t: x.t, lots: [], realised: 0};
      if (x.side === 'buy') p.lots.push({q: +x.qty, px: +x.px}); else { let q = +x.qty; while (q > 1e-9 && p.lots.length) { const L = p.lots[0], k = Math.min(q, L.q); p.realised += k * (+x.px - L.px); L.q -= k; q -= k; if (L.q <= 1e-9) p.lots.shift(); } }
    });
    return {base: Hh.base || 'SGD', list: Object.values(Pm).map(p => { const r = G.BY[p.t]; if (!r) return null; const q = p.lots.reduce((a, l) => a + l.q, 0), cost = p.lots.reduce((a, l) => a + l.q * l.px, 0); return {r, q, ccy: r.ccy, value: q * r.px, unreal: q * r.px - cost, realised: p.realised}; }).filter(Boolean)};
  }
  function simPositions(which) {
    const S = store.get(which === 'auto' ? 'id_sim' : 'id_sim_me', null); if (!S) return null;
    return {base: 'USD', sim: true, cash: S.cash, list: Object.entries(S.pos || {}).map(([t, p]) => { const r = G.BY[t]; if (!r || !(p.sh > 0)) return null; const v = p.sh * r.px / fx1(r); return {r, q: p.sh, ccy: 'USD', value: v, unreal: v - p.cost, realised: 0}; }).filter(Boolean)};
  }
  function portfolio(q) {
    const s = q.toLowerCase(), sim = /practi[cs]e|simulat|paper|autopilot/.test(s), auto = /autopilot/.test(s), Pf = sim ? simPositions(auto ? 'auto' : 'me') : realPositions();
    const name = sim ? (auto ? 'autopilot' : 'practice') + ' portfolio' : 'portfolio';
    if (!Pf || !Pf.list.some(x => x.q > 1e-9)) return R(P(sim ? `Your ${name} has no holdings yet. Open the ${link('#sim', 'Simulator')} to buy with paper money.` : `Your real portfolio is empty. Add holdings in ${link('#pf', 'My real portfolio')} and I can analyse exposure, profit and loss, risk and each holding.`), sim ? ['Analyse my portfolio'] : ['How is my practice portfolio doing?']);
    const base = Pf.base, L = Pf.list.filter(x => x.q > 1e-9), conv = (v, c) => sim ? v : fxTo(v, c, base);
    L.forEach(x => { x.vb = conv(x.value, x.ccy); x.ub = conv(x.unreal, x.ccy); });
    const tot = L.reduce((a, x) => a + x.vb, 0); L.forEach(x => x.w = x.vb / tot); L.sort((a, b) => b.w - a.w);
    const grp = f => { const o = {}; L.forEach(x => { const k = f(x) || 'Other'; o[k] = (o[k] || 0) + x.w; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const sec = grp(x => x.r.sec !== 'Other' ? x.r.sec : x.r.cat), geo = grp(x => REG[x.r.r] || x.r.r), cur = grp(x => x.r.ccy), wv = k => L.reduce((a, x) => a + (x.r[k] ?? (k === 'beta' ? 1 : 0)) * x.w, 0);
    const beta = wv('beta'), vol = wv('vol'), fall = +((s.match(/(\d+)\s*%/) || [])[1] || 10), unreal = L.reduce((a, x) => a + x.ub, 0), realised = sim ? 0 : Pf.list.reduce((a, x) => a + conv(x.realised, x.ccy), 0);
    const divInc = L.reduce((a, x) => a + x.vb * (x.r.dy || 0) / 100, 0), y1 = wv('y1'), bm = t => (D.mk?.board || []).find(b => b.t === t);
    const W = []; if (L[0].w > .2) W.push(`${esc(L[0].r.n)} is ${pct(L[0].w, 0)} of the portfolio: one stock's bad news would hurt a lot.`);
    sec.forEach(([k, w]) => { if (w > .4) W.push(`${esc(k)} is ${pct(w, 0)} of the portfolio.`); }); geo.forEach(([k, w]) => { if (w > .7 && L.length > 3) W.push(`${pct(w, 0)} is in ${esc(k)}: little geographic diversification.`); });
    if (L.length < 8) W.push(`Only ${L.length} holdings; most single-stock risk diversifies away with 15-20 across sectors.`);
    L.forEach(x => { if (/Sell/.test(x.r.rt || '')) W.push(`${esc(x.r.n)} is now rated ${esc(x.r.rt)}.`); if ((x.r.vol || 0) > 45 && x.w > .1) W.push(`${esc(x.r.n)} is very volatile (${x.r.vol}% a year) and ${pct(x.w, 0)} of the portfolio.`); });
    const fm = v => `${base} ${money(v)}`;
    const table = `<div class="scroll"><table class="sm"><thead><tr><th>Holding</th><th class="n">Weight</th><th class="n">Value</th><th class="n">Gain</th><th>Verdict</th></tr></thead><tbody>${L.slice(0, 12).map(x => `<tr><td>${link('#s-' + x.r.t, x.r.t)}</td><td class="n">${pct(x.w, 0)}</td><td class="n">${money(x.vb)}</td><td class="n ${cls(x.ub)}">${money(x.ub)}</td><td>${G.pill(x.r.rt)}</td></tr>`).join('')}</tbody></table></div>`;
    const nonBase = cur.filter(([k]) => k !== base).reduce((a, [, w]) => a + w, 0);
    const B = {
      sector: H('Sector allocation') + ul(sec.map(([k, w]) => `${esc(k)} ${pct(w, 0)}`)), geo: H('Geographic exposure') + ul(geo.map(([k, w]) => `${esc(k)} ${pct(w, 0)}`)),
      cur: H('Currency exposure') + ul(cur.map(([k, w]) => `${esc(k)} ${pct(w, 0)}`)) + P(`<span class="xs">${pct(nonBase, 0)} is outside ${esc(base)}: a 5% fall in those currencies would cost about ${fm(tot * nonBase * .05)}.</span>`),
      pl: H('Profit and loss') + ul([`Value ${fm(tot)}; unrealised gain ${fm(unreal)}${sim ? '' : `; realised gain from past sales ${fm(realised)}`}.`, sim && Pf.cash != null ? `Cash US$${money(Pf.cash)}.` : null]),
      risk: H('Risk') + ul([`Weighted beta ${beta.toFixed(2)}, weighted volatility about ${Math.round(vol)}% a year (before diversification, so the true figure is a bit lower).`, `If the market fell ${fall}%, expect roughly −${(beta * fall).toFixed(1)}% (about ${fm(-tot * beta * fall / 100)}).`, `Hit hardest: ${L.slice().sort((a, b) => (b.r.beta || 1) - (a.r.beta || 1)).slice(0, 3).map(x => `${esc(x.r.t)} (β ${n2(x.r.beta)})`).join(', ')}.`]),
      div: H('Dividend income') + P(`About ${fm(divInc)} a year at current yields (${pct(divInc / tot)} of value), before withholding tax.`),
      bench: H('Versus benchmarks') + ul([`Today's holdings, at today's weights, returned about ${pc(y1, 1)} over the past year.`, bm('^STI') ? `STI ${pc(bm('^STI').y1, 1)} · S&P 500 ${pc(bm('^GSPC')?.y1, 1)} over the same year.` : null, '<span class="xs mut">This uses today\'s weights, not your actual trade dates; the portfolio page has time-weighted returns.</span>'])};
    const pick = /sector/.test(s) ? 'sector' : /geograph|countr|region|where am i invested/.test(s) ? 'geo' : /currenc|\bfx\b/.test(s) ? 'cur' : /benchmark|\bvs\b|against|compare|\bsti\b|s&p/.test(s) ? 'bench' : /profit|loss|p\/l|p&l|gain|realis|realiz|return/.test(s) ? 'pl' : /beta|volatil|risk|fall|crash|drop|bear market|stress|lose|downside/.test(s) ? 'risk' : /dividend|income/.test(s) ? 'div' : null;
    const title = `<b>Your ${name}:</b> ${L.length} holdings worth ${fm(tot)}.`;
    const imp = [W.some(w => /holdings;/.test(w)) ? 'Add holdings in sectors you don\'t own yet, or a broad ETF, to spread single-stock risk.' : null, L[0].w > .2 ? `Trim ${esc(L[0].r.t)} toward 10-15% if you want less single-stock risk.` : null, geo[0][1] > .7 && L.length > 3 ? 'Consider some exposure outside ' + esc(geo[0][0]) + '.' : null, L.some(x => /Sell/.test(x.r.rt || '')) ? 'Review the holdings rated Sell: check whether your original reason still holds.' : null].filter(Boolean);
    const out = pick ? [P(title), B[pick]] : [P(title), table, B.pl, B.sector, B.geo, B.risk, H(W.length ? 'Risks and weaknesses' : 'No concentration or rating warnings'), ul(W), H('Possible improvements'), ul(imp.length ? imp : ['No obvious structural changes needed; keep reviewing against your plan.'])];
    out.push(`<p class="xs">${sim ? link('#sim', 'Open the simulator') : link('#pf', 'Open the portfolio') + ' · ' + link('#pf@pfrisk', 'VaR, drawdown and correlation')}</p>`, P('<span class="xs mut">Your portfolio data stays in this browser (and your account if signed in); nothing is sent elsewhere.</span>'), asof());
    const F = [['sector', 'What is my sector allocation?'], ['cur', 'What is my currency exposure?'], ['risk', 'What if the market falls 20%?'], ['div', 'What is my dividend income?'], ['bench', 'Compare my portfolio with the STI']].filter(x => x[0] !== pick).slice(0, 4).map(x => sim ? (/market falls/.test(x[1]) ? `What if the market falls 20% for my ${auto ? 'autopilot' : 'practice'} portfolio?` : x[1].replace('my ', `my ${auto ? 'autopilot' : 'practice'} `)) : x[1]);
    return R(out.join(''), F);
  }
  // ---- "should I change anything in my portfolio?": the same buy more / hold / trim / sell rules as the portfolio page, plus recent news
  async function portfolioAdvice(q) {
    const s = q.toLowerCase(), sim = /practi[cs]e|simulat|paper|autopilot/.test(s), auto = /autopilot/.test(s), Pf = sim ? simPositions(auto ? 'auto' : 'me') : realPositions();
    const name = sim ? (auto ? 'autopilot' : 'practice') + ' portfolio' : 'portfolio';
    if (!Pf || !Pf.list.some(x => x.q > 1e-9)) return R(P(sim ? `Your ${name} is empty. Open the ${link('#sim', 'Simulator')}, buy a few stocks with paper money, and I can review them.` : `Your real portfolio is empty. Add your holdings in ${link('#pf', 'My real portfolio')} and I can review each one: buy more, hold, trim or sell, and what the latest news means for it.`), sim ? ['Analyse my portfolio'] : ['Review my practice portfolio']);
    const L = Pf.list.filter(x => x.q > 1e-9), conv = (v, c) => sim ? v : fxTo(v, c, Pf.base);
    L.forEach(x => x.vb = conv(x.value, x.ccy)); const tot = L.reduce((a, x) => a + x.vb, 0); L.forEach(x => x.w = x.vb / tot); L.sort((a, b) => b.w - a.w);
    await liveFetch(L.slice(0, 15).map(x => x.r.t));
    const top = L.slice(0, 12), ds = await Promise.all(top.map(x => det(x.r)));
    const rows = top.map((x, i) => { const d = ds[i]; if (!d || !G.decideHolding) return null; const cost = x.value - x.unreal; return {x, d, v: G.decideHolding({t: x.r.t, w: x.w, pnlp: cost > 0 ? x.unreal / cost * 100 : null}, d, 20)}; }).filter(Boolean);
    const order = {'Sell': 0, 'Trim': 1, 'Hold, watch closely': 2, 'Hold, don\'t add': 3, 'Buy more': 4, 'Hold': 5}, tone = a => /Buy more/.test(a) ? 'up' : /Sell|Trim/.test(a) ? 'dn' : '';
    rows.sort((a, b) => (order[a.v.act] ?? 9) - (order[b.v.act] ?? 9));
    const cnt = k => rows.filter(r => r.v.act === k).length, acts = rows.filter(r => /Sell|Trim|Buy more/.test(r.v.act));
    const wk = Date.now() - 7 * 864e5, news = rows.flatMap(({x, d}) => (d.news || []).filter(n => Date.parse(n.ts) > wk).slice(0, 2).map(n => ({x, n}))).sort((a, b) => Math.abs(b.n.sent ?? 0) - Math.abs(a.n.sent ?? 0)).slice(0, 6);
    const earn = rows.filter(({d}) => d.ed && (Date.parse(d.ed) - Date.now()) / 864e5 <= 14 && Date.parse(d.ed) >= Date.now() - 864e5);
    const held = new Set(L.map(x => x.r.sec)), ideas = (D.scr || []).filter(r => G.prefOK(r) && r.cls === 'Stock' && /Strong Buy/.test(r.rt || '') && mcu(r) > 2e10 && !held.has(r.sec) && !L.some(x => x.r.t === r.t)).sort((a, b) => b.sc - a.sc).slice(0, 3);
    const out = [P(`<b>Your ${name}: ${acts.length ? `${acts.length} holding${acts.length > 1 ? 's' : ''} may need action` : 'no urgent changes'}.</b> ${['Sell', 'Trim', 'Buy more', 'Hold', 'Hold, watch closely', 'Hold, don\'t add'].filter(cnt).map(k => `${cnt(k)} ${k.toLowerCase()}`).join(' · ')}.`),
      `<div class="scroll"><table class="sm"><thead><tr><th>Holding</th><th class="n">Weight</th><th>Suggestion</th><th>Main reason</th></tr></thead><tbody>${rows.map(({x, v}) => `<tr><td>${link('#s-' + x.r.t, x.r.t)}</td><td class="n">${pct(x.w, 0)}</td><td><b class="${tone(v.act)}">${esc(v.act)}</b></td><td class="xs">${esc((v.notes[0] || [...v.ev].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0]?.txt || '').slice(0, 140))}</td></tr>`).join('')}</tbody></table></div>`];
    if (news.length) out.push(H('Latest news on your holdings (past week)'), ul(news.map(({x, n}) => `<b>${esc(x.r.t)}</b> ${n.sent != null ? `<span class="${n.sent > .2 ? 'up' : n.sent < -.2 ? 'dn' : 'mut'}">${n.sent > .2 ? '▲ positive' : n.sent < -.2 ? '▼ negative' : '● neutral'}</span>` : ''}: ${n.url ? `<a href="${G.url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)} <span class="xs mut">(${esc(n.src || '')}, ${esc((n.ts || '').slice(0, 10))})</span>`)));
    else out.push(P('<span class="xs mut">No news on your holdings in the past week.</span>'));
    if (earn.length) out.push(H('Coming up'), ul(earn.map(({x, d}) => `${esc(x.r.t)} reports earnings on ${esc(d.ed)}: prices often move sharply on results, so consider waiting before adding.`)));
    if (ideas.length && (L.length < 10 || held.size < 4)) out.push(H('To spread your risk, top-rated names in sectors you don\'t own'), ul(ideas.map(r => `${sl(r)} ${G.pill(r.rt)} <span class="xs mut">${esc(r.sec)} · score ${r.sc}</span>`)));
    out.push(P(`<span class="xs mut">These are the same fixed rules as the ${sim ? 'simulator' : 'portfolio'} page (verdict, models, valuation, chart, analysts and news), not personal advice. I can't place trades: ${sim ? 'make changes in the Simulator' : 'make any change through your broker, then record it in My real portfolio'}.</span>`), `<p class="xs">${sim ? link('#sim', 'Open the simulator') : link('#pf', 'Full review with reasons for each holding')}</p>`, asof());
    return R(out.join(''), [acts[0] ? `Why ${acts[0].v.act.toLowerCase()} ${nm(acts[0].x.r)}?` : null, 'What if the market falls 20%?', 'Which stocks are in the news?', sim ? 'Review my real portfolio' : 'Review my practice portfolio'].filter(Boolean).map(x => x.replace(/^Why (\S+) (.+)\?$/, 'What could go wrong with $2?')));
  }
  // ---- "which stocks should I take note of based on the news?"
  function newsWatch(q) {
    const s = q.toLowerCase(), mk = marketIn(q), since = Date.now() - 4 * 864e5, mine = new Set([...realPositions().list.filter(x => x.q > 1e-9).map(x => x.r.t), ...Object.keys((store.get('id_sim_me', {}) || {}).pos || {}), ...(store.get('id_watch', []) || [])]);
    const by = {}; [...(G.liveHeadlines?.() || []), ...(D.news || [])].filter(n => Date.parse(n.ts) > since && n.tickers?.length).forEach(n => n.tickers.forEach(t => { const r = G.BY[t]; if (!r || (mk && r.r !== mk)) return; const txt = ' ' + (n.title + ' ' + (n.summary || '')).toLowerCase().replace(/[^a-z0-9& ]/g, ' ') + ' ', SUF = /^(inc|corp|corporation|ltd|limited|plc|co|company|group|holdings?|the|sa|ag|nv|se|class|reit|trust)$/, ws = (r.n || '').toLowerCase().replace(/[^a-z0-9& ]/g, ' ').split(/\s+/).filter(w => w && !SUF.test(w)), key = ws.length >= 2 ? ws.slice(0, 2).join(' ') : ws[0]; if (!((t.length > 2 && !t.includes('.') && txt.includes(' ' + t.toLowerCase() + ' ')) || (key && key.length >= 3 && txt.includes(' ' + key + ' ')))) return; (by[t] = by[t] || {r, n: [], s: 0}).n.push(n); by[t].s += n.sent || 0; }));
    const L = Object.values(by).map(x => ({...x, avg: x.s / x.n.length, w: Math.abs(x.s) + x.n.length * .3 + (mine.has(x.r.t) ? 5 : 0) + (mcu(x.r) > 5e10 ? 1 : 0)})).sort((a, b) => b.w - a.w).slice(0, 10);
    if (!L.length) return R(P('No stocks have been named in the news over the last few days.'), ['What are the latest market developments?']);
    const take = x => { const buy = /Buy/.test(x.r.rt || ''), sell = /Sell/.test(x.r.rt || ''); return x.avg > .2 && buy ? ['up', 'Good news and rated well: worth a closer look'] : x.avg < -.2 && sell ? ['dn', 'Bad news and rated poorly: be careful'] : x.avg < -.2 && buy ? ['', 'Bad news, but the evidence is still positive: a dip could be a chance, check why first'] : x.avg > .2 && sell ? ['', 'Good news, but the evidence is weak: one headline rarely changes the story'] : ['mut', 'Mixed news: watch']; };
    return R(P(`<b>Stocks in the news${mk ? ' in ' + esc(REG[mk]) : ''} over the last few days</b>${mine.size ? ' (yours and your watchlist first)' : ''}:`) + ul(L.map(x => { const [c, t] = take(x), n0 = [...x.n].sort((a, b) => Math.abs(b.sent || 0) - Math.abs(a.sent || 0))[0];
      return `${sl(x.r)} ${G.pill(x.r.rt)} <span class="${cls(x.r.d1)}">${pc(x.r.d1, 1)}</span>${mine.has(x.r.t) ? ' <b>(yours)</b>' : ''}<br><span class="${c}"><b>${esc(t)}.</b></span> <span class="xs">${n0.url ? `<a href="${G.url(n0.url)}" target="_blank" rel="noopener">${esc(n0.title)}</a>` : esc(n0.title)} <span class="mut">(${esc(n0.src || '')}${x.n.length > 1 ? `, +${x.n.length - 1} more` : ''})</span></span>`; }))
      + P('<span class="xs mut">A headline is one input. The verdict already weighs news at 5%, alongside fundamentals, valuation, models and analysts; check the full analysis before buying or selling on news alone.</span>') + asof(), [`Is ${nm(L[0].r)} a buy?`, 'Should I change anything in my portfolio?', 'What are the latest market developments?']);
  }
  function watchlist() { const W = (store.get('id_watch', []) || []).map(t => G.BY[t]).filter(Boolean); return R(W.length ? P('Your watchlist:') + ul(W.slice(0, 15).map(r => `${sl(r)} ${G.pill(r.rt)} <span class="${cls(r.d1)}">${pc(r.d1, 1)}</span> <span class="xs mut">score ${r.sc}</span>`)) + asof() : P('Your watchlist is empty. Tap the ☆ on any stock page to add it.'), W[0] ? [`Is ${nm(W[0])} a buy?`] : []); }

  // ================================================================ quiz
  function quiz(cat) {
    let pool = (KB.CONCEPTS || []).filter(c => c.cat !== 'Site' && c.simple && c.simple.length < 280);
    if (cat) { const p2 = pool.filter(c => c.cat.toLowerCase().startsWith(cat.slice(0, 4))); if (p2.length >= 3) pool = p2; }
    const c = pool[Math.floor(Math.random() * pool.length)], same = pool.filter(x => x.t !== c.t && x.cat === c.cat).sort(() => Math.random() - .5);
    const opts = [c, ...(same.length >= 2 ? same : pool.filter(x => x.t !== c.t).sort(() => Math.random() - .5)).slice(0, 2)].sort(() => Math.random() - .5);
    let clue = c.simple; [c.t, ...c.t.split(/[\s()/,]+/)].filter(w => w.length > 2).sort((a, b) => b.length - a.length).forEach(w => { clue = clue.replace(new RegExp('\\b' + reEsc(w) + '\\b', 'gi'), '____'); });
    return R(P(`<b>Quiz (${esc(c.cat)}):</b> which term is this?`) + P(`<i>${esc(clue)}</i>`) + `<div class="chips wrap" style="margin-top:4px">${opts.map(o => `<button type="button" class="aquiz" data-ok="${o === c ? 1 : 0}" data-ans="${esc(c.t)}">${esc(o.t)}</button>`).join('')}</div>`, ['Quiz me again', `Quiz me on ${c.cat.toLowerCase()}`]);
  }

  function typeAnswer(d) {
    const r = d, T = (G.typeOf ? G.typeOf(r) : r.tags || []), TD = G.TYPED || {};
    const ask = ((ctx.last || '').match(/\b(value|momentum|growth|quality|dividend|income|blue.?chip|defensive|speculative|contrarian)\b/) || [])[1];
    const want = ask && {income: 'Dividend', bluechip: 'Blue chip', 'blue chip': 'Blue chip', 'blue-chip': 'Blue chip'}[ask] || (ask && ask[0].toUpperCase() + ask.slice(1));
    const yn = want ? P(T.includes(want) ? `<b>Yes.</b> ${esc(d.n)} counts as a ${esc(want)} stock.` : `<b>No</b>, ${esc(d.n)} isn't labelled ${esc(want)} right now. ${esc(want)} means: ${esc(TD[want] || '')}`) : '';
    if (!T.length) return R(head(r) + yn + P(`<b>${esc(d.n)}</b> doesn't fit a clear style right now: it isn't cheap enough to be Value, trending enough to be Momentum, or strong enough on profits to be Quality.`) + P('Styles are worked out against other stocks in the same market and are refreshed every day.'), stockFollow(r, 'type'));
    return R(head(r) + yn + P(`<b>${esc(d.n)}</b> is labelled: ${T.map(t => `<b>${esc(t)}</b>`).join(', ')}.`) + ul(T.map(t => `<b>${esc(t)}</b>: ${esc(TD[t] || '')}`)) + ((G.scansOf?.(r) || []).length ? P(`<b>Opportunity scans it passes:</b> ${G.scansOf(r).map(x => link('#scan=' + x.k, x.n)).join(', ')}.`) : P('It doesn\'t pass any of the 9 opportunity scans right now.')) + P('A stock can have more than one label. Momentum is about the price trend, Value is about the price versus what the business earns, so they can disagree. Labels are rechecked against same-market peers every day.'), stockFollow(r, 'type'));
  }
  // ================================================================ the router
  const DEF = /^(what('s| is| are| was)|whats|define|definition|explain|meaning of|what do(es)? .* mean|how does .* work|tell me (what|about)|teach me|describe|eli5|in simple terms)\b/;
  const PRONOUN = /\b(it|its|it's|they|them|their|the company|the stock|this stock|this company|this share|this one|that stock|that company|the bank|the reit|the etf)\b|\bis this (a|an|good|worth|cheap|expensive|over|under)|\bthis (a|an) (buy|sell|good)/;
  const LISTY = /\b(stocks|companies|shares|sectors|etfs|reits|markets|which|find|screen|best|top|list|ideas|opportunities)\b/;
  const SUB = [
    ['type', /\b(what|which) (type|kind|style|sort) of (stock|share|company|investment)|stock (type|style)|investing style|\bis (it|this|that|[a-z0-9.\- ]{1,30}) an? (value|momentum|growth|quality|dividend|income|blue.?chip|defensive|speculative|contrarian) (stock|share|play|name|company)|label(led)? as|categor(y|ise|ize)/],
    ['price', /\b(price of|share price|stock price|current price|how much is|trading at|quote for|price now|live price|latest price|what('s| is) .* (at|price))\b|^price\b/],
    ['move', /why .*(fall|fell|drop|down|rise|rose|jump|up|move|moving|decline|rally|surge|plunge|crash|soar|tank)|what happened to/],
    ['score', /rank(ed)?|rated|rating|\bscore\b|why .* (a )?(strong )?(buy|sell|hold)\b|calculations? behind|how did you (get|decide)/],
    ['fc', /forecast|predict|12 months|next year|6.?12 months|future|in a year|monte carlo|probability|chance|will it (go|rise|fall)|where could .* be/],
    ['val', /fair value|valu(e|ation)|undervalued|overvalued|intrinsic|\bdcf\b|worth|upside|downside|bull|bear case|base case|scenario|margin of safety|forward p\/?e|\bpeg\b|p\/b|ev\/ebitda|fcf yield|free cash flow yield|\bcheap|expensive|sensitiv|assumption/],
    ['tech', /technical|chart|trend|support|resistance|\brsi\b|macd|moving average|50.?day|200.?day|overbought|oversold|breakout|volume|entry|exit|stop.?loss|\bstop\b|risk.?reward|momentum/],
    ['div', /dividend|payout|\byield\b|distribution|income/],
    ['risk', /risk|go wrong|against|challenge|thesis|invalid|bear argument|worry|concern|red flag|danger|missing/],
    ['fund', /fundamental|financial(ly)? (health|strong|statement)|healthy|debt|profitab|revenue|sales|earnings growth|margin|\broe\b|\broa\b|roic|cash flow|balance sheet|income statement|improved|five years|5 years|management|competitive|moat|accounting|quality of earnings/],
    ['biz', /what does .* do|business|make money|how does .* (earn|generate)|products|segments/],
    ['news', /news|headline|sentiment|announcement|talking about|discussing/],
    ['analyst', /analyst|consensus|target price|price target|recommendation|brokers?/],
    ['earn', /earnings|\beps\b|guidance|beat|miss|quarter|results|report/],
    ['hist', /history|track record|\bpast\b|historical|cagr|best year|worst year|drawdown|all.?time/]];
  const SUBF = {type: typeAnswer, price: priceAnswer, move: whyMove, score: scoreAnswer, val: valAnswer, tech: techAnswer, div: divAnswer, fund: fundAnswer, biz: bizAnswer, risk: riskAnswer, news: newsAnswer, analyst: analystAnswer, earn: earnAnswer, hist: histAnswer, fc: fcAnswer};
  const newsList = (L, title) => P(title) + ul(L.map(n => `${n.url ? `<a href="${G.url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)} <span class="xs mut">(${esc(n.src || '')}, ${esc((n.ts || '').slice(0, 10))})</span>`));

  async function answer(q) {
    const raw = q.trim().slice(0, 300), s = raw.toLowerCase().replace(/\s+/g, ' ');
    if (!s) return R('');
    ctx.last = s;
    if (/^(hi|hello|hey|yo|good (morning|afternoon|evening))\b/.test(s) && s.length < 25) return R(P('Hi! Ask me about a stock, a term, the market, the economy or your portfolio, or tap Topics for ideas.'), starters());
    if (/^(thanks|thank you|ty|cheers|ok|okay|great|nice|cool)\b/.test(s) && s.length < 20) return R(P('Happy to help. Anything else?'), starters());
    if (/\bquiz\b|test my (understanding|knowledge)|practice questions/.test(s)) return quiz((s.match(/\bon ([a-z]+)/) || [])[1]);
    // ---- using the site: what it is, how to start, how to analyse a stock here
    const GU = G.GUIDE, SITE = /\b(site|website|web ?site|app|platform|invest desk|this tool|here)\b/;
    if (GU) {
      const stepL = L => ul(L.map(([t, d, h]) => `<b>${h && h.startsWith('#') ? link(h, t) : esc(t)}</b>: ${esc(d)}`));
      if (/\b(stock page|what should i (look at|read|check) first|read(ing)? (a|the) stock page|where do i look|which (part|section)s? (matter|should i read))\b/.test(s) || (/analy[sz]|research|evaluate|assess/.test(s) && SITE.test(s)))
        return R(P('<b>How to analyse a stock with this site.</b> Open any stock and read these parts in order:') + ul(GU.analyse.map(([t, d]) => `<b>${esc(t)}</b>: ${esc(d)}`))
          + P('<b>Rule of thumb:</b> Buy verdict, strong business score, price near or below fair value, an uptrend, and risks you understand. If two are missing, wait.') + P(`Try it on ${link('#s-D05.SI', 'DBS')}, or read the full guide in ${link('#help@j-how', 'Help')}.`), ['Analyse DBS', 'What is fair value?', 'What does the score mean?']);
      if (/\b(beginner|newbie|new to (investing|stocks|this)|first time|never invested|just started|getting started|get started|where (do|should) i (start|begin)|how (do|should|can) i (start|begin)|how to (start|begin)|where to (start|begin)|guide me|walk me through|onboard)\b/.test(s))
        return R(P('<b>Welcome! Your first session, step by step:</b>') + stepL(GU.begin) + P(`<b>Then a 10-minute routine:</b> ${GU.routine.map(esc).join('; ')}.`) + P(`Full guide with common mistakes: ${link('#help@j-begin', "Beginner's guide")}.`), ['How do I analyse a stock here?', 'Explain P/E', 'Best stocks for beginners']);
      if (SITE.test(s) && /\b(what (does|is|can)|what's|whats|purpose|about|explain|tell me about|how (do|does|to|can) (i )?use|how .* works?|navigate|features?|what can i do)\b/.test(s))
        return R(P(`<b>What Invest Desk does.</b> ${esc(GU.what)}`) + P('<b>Where things are:</b>') + ul([`${link('#home', 'Today')}: the market story, picks for you, movers, warnings.`, `${link('#markets', 'Markets')}: every market, ETF, REIT, sector, index, rate and the economy, plus the scanner and backtester.`, `${link('#news', 'News')}: top stories and which companies they affect.`, `${link('#sim', 'Simulator')}: practise with US$1M of paper money.`, `${link('#desk', 'My desk')}: your real portfolio, watchlist, journal and alerts (the bell at the top).`, `${link('#compare', 'Compare')}: up to 10 stocks side by side.`, `${link('#help', 'Help')}: beginner's guide and 179 terms with examples.`]) + P(`New to this? Say "I'm a beginner" and I'll walk you through it.`), ["I'm a beginner, where do I start?", 'How do I analyse a stock here?', 'How do alerts work?']);
      if (/how (do|does) (the )?(alerts?|notifications?|bell) work|what (are|is) (the )?(alerts?|bell)|set up alerts?|turn on (alerts?|notifications?)/.test(s))
        return R(P('<b>Alerts.</b> The bell at the top watches everything in your real portfolio, practice portfolio, autopilot and watchlist, and flags big price moves (compared with how much that stock normally moves), verdict changes, important company news, unusual volume, earnings in the next 3 days, a bad day for a whole portfolio, one holding grown too big, and holdings that clash with My preferences.') + P(`Checks run every minute while the site is open. On the ${link('#alerts', 'Alerts page')} you can choose which types you want, turn on <b>phone notifications</b> (they arrive even when the app is closed; on iPhone install the app first), and set your own price alerts. While the app is open, new alerts also pop up at the top right. Email alerts aren't set up yet.`), ['Any alerts on my portfolio?', 'How do I add my holdings?']);
      if (/how (do|can) i (add|enter|record|track) (my )?(holdings?|stocks?|portfolio|positions?|trades?)/.test(s))
        return R(P(`Open ${link('#pf', 'My real portfolio')} (under My desk), type the ticker, quantity, price and date of each buy or sell. The site then shows your value, profit and loss, risk, and advice on each holding, and the alerts bell starts watching them. Your data stays in this browser, and syncs across devices if you sign in.`), ['Should I change anything in my portfolio?', 'How do alerts work?']);
    }
    if (/what (can|should) i ask|what can you (do|answer)|^help\b|what do you know|what are you/.test(s)) return R(P('I answer from the site\'s live data and its glossary. I can analyse, value and compare stocks, read their charts, screen for ideas, review your portfolios, explain any term or page on the site, run financial calculations step by step, and sum up markets and the economy. Tap <b>Topics</b> for examples.'), starters());

    const c0 = calc(raw); if (c0) return c0;

    const pfWord = /\b(my (real |practice |paper |autopilot )?(portfolio|holdings|positions|investments|stocks|shares)|simulator|practice portfolio|paper portfolio|autopilot|what i (own|hold)|(that |which )?i (own|hold|have bought))\b/.test(s);
    if (/\b(alerts?|notifications?|flag(ged|s)?)\b|anything (weird|unusual|strange|important|wrong|i should know)|what did i miss|warn me/.test(s) && G.alertNotes) {
      G.alertsRun?.(); const N = G.alertNotes().slice(0, 8);
      return R((N.length ? P(`<b>Latest alerts on what you own or follow</b> (${N.filter(n => !n.read).length} new):`) + ul(N.map(n => `<b>${n.sev === 'high' ? '<span class="dn">Important:</span> ' : ''}${/^#/.test(n.href) ? link(n.href, n.title) : esc(n.title)}</b><br><span class="xs mut">${esc(n.body)}</span>`))
        : P('Nothing flagged right now. I watch your real portfolio, practice portfolio, autopilot and watchlist for big moves, verdict changes, important news, unusual volume, earnings dates and holdings that clash with your preferences.'))
        + P(`<span class="xs mut">Settings and pop-up notifications are on the ${link('#alerts', 'Alerts page')}. Checks run every minute while the site is open.</span>`), ['Should I change anything in my portfolio?', 'Any news on my stocks?']);
    }
    if (pfWord && /should i|what (to|should i|do i) do|make (any )?changes?|change anything|any changes|rebalance|\b(buy|sell|trim|add|cut|dump|keep)\b|recommend|suggest|advice|review|news|happened|affect|action|what now|anything to do/.test(s)) return portfolioAdvice(raw);
    if (/(stocks?|shares|anything|companies|names) (to|should i|i should) (take note|note|watch|look at|keep an eye)|based on (the )?(latest |recent |today'?s )?news|stocks? in the news|in the news today|news.*\b(buy|sell)\b|\b(buy|sell)\b.*news|which stocks .*news|news .*which stocks/.test(s)) return newsWatch(raw);
    if (/\bmy (real |practice |paper |autopilot |simulat\w* )?(portfolio|holdings|positions|investments)|what i (own|hold)|\bmy (sector|currency|geographic|dividend income|exposure|allocation|beta|p\/l|profit|loss|drawdown|sharpe|returns?)\b|am i (sufficiently |well )?diversified|practice portfolio|autopilot portfolio|paper portfolio|if (the )?market (falls|drops|crashes|fell)|in a bear market|how much could i lose/.test(s) && !(/^how (should|do|can|to)\b/.test(s) && !/portfolio|holdings/.test(s))) return portfolio(raw);
    if (/my watch ?list/.test(s)) return watchlist();

    let L = /sgx (corporate )?(announcement|filing)/.test(s) ? [] : stocksIn(raw);
    if (!L.length && !/\b(it|its|they|them|these|those)\b/.test(s)) { const sup = superlative(s); if (sup) return sup; }
    const isDef = DEF.test(s) && !/\b(its|it's|this stock|this company|their)\b/.test(s) && !L.length && !/\b(best|top|biggest|which|find|ideas|opportunities|cheapest|strongest|happening|latest|upcoming)\b/.test(s);
    // market-wide questions come before follow-up context, unless the question points back at a stock
    if (/announcement/.test(s)) return R(newsList((L[0] ? ((await det(L[0]))?.news || []) : (D.news || []).filter(n => n.region === 'SG' || /singapore|sgx/i.test(n.title))).slice(0, 5), `The site doesn't carry SGX or SEC filings directly. Here are the latest ${L[0] ? esc(L[0].n) + ' ' : 'Singapore '}headlines instead:`) + P('For official filings, use SGXNet on sgx.com or SEC EDGAR.'));
    if (/inflation|\bcpi\b|interest rates?\b|fed funds|unemploy|payroll|jobs report|\bgdp\b|yield curve|inverted|consumer (sentiment|confidence)/.test(s) && /\b(us|u\.s\.|america|american|singapore|sg|current|latest|now|today|level|how high|is the|rate in)\b/.test(s) && !/how (do|does|would)|affect|why|impact|explain|mean/.test(s)) { const e = await economy(s); if (e) return e; }
    if (!L.length && !PRONOUN.test(s)) {
      if (/accura|reliab|how good .*(model|forecast|prediction)|forecast errors|historical forecast/.test(s)) return accuracy();
      const mk0 = marketIn(s);
      if (mk0 && /\b(equities|stock market|market|stocks|shares)\b/.test(s) && /analy[sz]e|happening|outlook|doing|how is|how are|overview/.test(s) && !/best|top|dividend|cheap|value|growth|momentum/.test(s)) return market(s);
      if (/(international|which markets?|countries|us and asian|compare markets|global markets).*(valuation|cheap|attractive|expensive)|attractive valuations?.*markets/.test(s)) return intlValuation();
      if (/earnings (this|next) week|upcoming earnings|who reports|earnings calendar|earnings dates|upcoming .*earnings/.test(s)) return earningsWeek(s);
      if (/\bavoid\b|stay away|worst stocks|what not to buy|weakest stocks/.test(s) && !isDef && !/^how (can|do|to|should)|emotion|bias|mistake/.test(s)) return avoid(s);
      if (/sentiment|bullish or bearish|fear and greed|\bmood\b|risk.?on|risk.?off/.test(s) && !isDef) return sentiment();
      if (/latest (market )?(news|developments|headlines)|market news|in the news|catalysts this week|biggest (market )?catalysts/.test(s)) return R(newsList((D.newsTop?.all?.length ? D.newsTop.all : D.news || []).slice(0, 6), 'Top stories now:') + `<p class="xs">${link('#news', 'All news')}</p>`, ['Upcoming earnings this week', 'Is market sentiment bullish?']);
    }
    const sub = SUB.find(([, re]) => re.test(s));

    // follow-ups: "it", "this stock", or a bare stock question after a stock was discussed
    if (!L.length && ctx.stock && !isDef && PRONOUN.test(s)) L = [ctx.stock];
    else if (L.length && ctx.stock && !L.includes(ctx.stock) && /\b(it|this|that)\b/.test(s) && /compare|\bvs\b|versus|against|than|with/.test(s)) L = [ctx.stock, ...L];
    if (!L.length && !isDef && sub && curStock() && (PRONOUN.test(s) || s.split(' ').length <= 6) && !LISTY.test(s) && !boardIn(s) && !marketIn(s)) L = [curStock()];

    // pages, charts and features of the site
    if (FEAT_CUE.test(s) && !(L.length && sub)) { const f = feature(s); if (f) return R(featHTML(f), ['What else can the site do?', 'How does the score work?']); }

    // assets on the markets board (gold, bitcoin, USD/SGD, indices, yields)
    const b = boardIn(s);
    if (b && !L.length && (!isDef || /\b(price|doing|today|now|level|outlook|analy[sz]e|trading at|current|latest|us)\b/.test(s) || /^(what('s| is)|whats) the [a-z0-9/&. -]+\??$/.test(s) && b.g !== 'Commodities') && !/\b(stocks|etfs?|companies|affects?|drives?|work|diversif\w*|why|hedge|explain|mean)\b/.test(s)) { await liveFetch([b.t]); return boardAnswer(b, s); }
    // definitions, with the stock's own figure when one is in view
    if (isDef || /\b(mean|meaning|definition|stand for|in simple terms|formula for|how do i calculate|how to calculate|explain)\b/.test(s)) {
      const c = concept(s);
      if (c && !(L.length && sub && !/explain|mean/.test(s))) {
        const r = L[0] || curStock(); let ex = null;
        if (r && c.c) { const d = needsDetail(c.c) ? await det(r) : null; ex = metricLine(c.c, r, d); }
        return R(conceptHTML(c.c) + (ex ? P(`<b>For ${esc(r.n)}:</b> ${esc(ex)}.`) : ''), conceptFollow(c.c, r));
      }
      if (!c) { const f = feature(s, true); if (f) return R(featHTML(f)); }
    }

    // a single metric for one stock: "DBS P/E", "what is its RSI", "NVDA beta"
    if (L.length === 1) {
      const c = concept(s);
      if (c && MV.some(([re]) => re.test(c.c.t)) && (!sub || /^(what('s| is)|whats|how high is) /.test(s) || s.split(' ').length <= 3)) { const d = needsDetail(c.c) ? await det(L[0]) : null, ex = metricLine(c.c, L[0], d); if (ex) { ctx.stock = L[0]; return R(P(`${esc(ex)}.`) + P(`<span class="xs">${esc(c.c.simple)}</span>`) + asof(), stockFollow(L[0])); } }
    }


    if (L.length) await liveFetch(L.slice(0, 8).map(r => r.t));
    if (L.length === 1 && /peers?|competitors|rivals|similar companies/.test(s) && /compare|vs|against|with|versus/.test(s)) { ctx.stock = L[0]; return compare([L[0], ...peersOf(L[0])], s); }
    if (L.length >= 2) { ctx.stock = L[0]; ctx.intent = 'cmp'; return compare(L, s); }
    if (!L.length && /^(which|who|rank)|rank (these|them)/.test(s) && ctx.list.length >= 2 && !/\b(stocks|sectors|markets|etfs|reits)\b/.test(s)) return compare(ctx.list, s);

    if (L.length === 1) {
      const r = L[0]; ctx.stock = r;
      if (/^(and|what about|how about) /.test(s) && ctx.intent && SUBF[ctx.intent] && !sub) return SUBF[ctx.intent](r, s);
      if (sub) { ctx.intent = sub[0]; return SUBF[sub[0]](r, s); }
      ctx.intent = 'sum'; return summary(r, s);
    }

    // ask which stock when the question clearly needs one
    if (sub && !isDef && /\b(it|this|its|the stock|the company|should i (buy|sell)|buy or sell|good buy|is it)\b/.test(s)) return R(P('Which stock do you mean? Type a name or ticker, for example:'), ['DBS', 'NVDA', 'Apple', 'OCBC']);
    if (unknownTickers.length && !concept(s) && !LISTY.test(s)) return R(P(`I couldn't find <b>${esc(unknownTickers.join(', '))}</b>. The site covers listed stocks, ETFs and REITs in the US, Singapore, Japan, Hong Kong and China that trade at least about US$1M a day. Try the company name, or the exchange code (for example D05.SI for DBS, 0700.HK for Tencent).`), ['Why is a stock missing?']);

    if (/\bavoid\b|stay away|worst stocks|what not to buy|weakest stocks/.test(s) && !isDef && !/^how (can|do|to|should)|emotion|bias|mistake/.test(s)) return avoid(s);
    if (/\betfs?\b/.test(s) && /best|top|which|recommend|good|long.?term|exposure|\bfor\b/.test(s) && !isDef) return etfList(s);
    if (/earnings (this|next) week|upcoming earnings|who reports|earnings calendar|earnings dates|upcoming .*earnings/.test(s)) return earningsWeek(s);
    if (/accura|reliab|how good .*(model|forecast|prediction)|forecast errors|historical forecast/.test(s)) return accuracy();
    if (/sentiment|bullish or bearish|fear and greed|\bmood\b|risk.?on|risk.?off/.test(s) && !isDef) return sentiment();
    if (/sector/.test(s) && /(strong|best|lead|momentum|perform|weak|worst|growth prospects|doing|rank)/.test(s)) return sectors(s);
    if (/(international|which markets?|countries|us and asian|compare markets|global markets).*(valuation|cheap|attractive|expensive)|attractive valuations?.*markets/.test(s)) return intlValuation();
    if (/announcement/.test(s)) return R(newsList((D.news || []).filter(n => n.region === 'SG' || /singapore|sgx/i.test(n.title)).slice(0, 5), 'The site doesn\'t carry SGX or SEC corporate announcements directly. It does carry news by region; here are the latest Singapore headlines:') + P('For official filings, use SGXNet on sgx.com or SEC EDGAR.'));
    if (/latest (market )?(news|developments|headlines)|market news|in the news|catalysts this week|biggest (market )?catalysts/.test(s)) return R(newsList((D.newsTop?.all?.length ? D.newsTop.all : D.news || []).slice(0, 6), 'Top stories now:') + `<p class="xs">${link('#news', 'All news')}</p>`, ['Upcoming earnings this week', 'Is market sentiment bullish?']);

    if (/inflation|\bcpi\b|interest rates?\b|fed funds|unemploy|payroll|jobs report|\bgdp\b|yield curve|inverted|consumer (sentiment|confidence)/.test(s) && /\b(us|u\.s\.|america|american|singapore|sg|current|latest|now|today|level|how high|is the|what('s| is) the)\b/.test(s) && !/how (do|does|would)|affect|why|impact/.test(s)) { const e = await economy(s); if (e) return e; }

    { const cS = concept(s); if (cS && cS.c.cat === 'Site') return R(conceptHTML(cS.c), conceptFollow(cS.c, curStock())); }
    const sc = isDef || !/\b(stocks|companies|shares|reits|etfs|ideas|find|screen|list|show me|which|best|top|opportunit\w*|picks?)\b/.test(s) ? null : screen(s); if (sc) return sc;
    if (/\bmarkets?\b|today|stocks doing|how('s| is) (it|everything)|what('s| is) happening|outlook for/.test(s) && !isDef && !/how do|affect|what is a/.test(s)) return market(s);

    const c = concept(s);
    if (c) {
      let extra = '';
      if (/where (should|to|do) i invest|what should i invest|invest \$?\d|best (investment )?opportunit|how (do|to) (i )?start/.test(s)) { const T = (D.scr || []).filter(r => r.cls === 'Stock' && /Buy/.test(r.rt || '') && (r.mc || 0) > 2e10 * fx1(r)).sort((a, b) => b.sc - a.sc).slice(0, 4), E = ['ES3.SI', 'VOO', 'VT'].map(t => G.BY[t]).filter(Boolean); extra = H('Starting points on the site') + ul([E.length ? `Core funds: ${E.map(sl).join(', ')}.` : null, T.length ? `Top-rated large companies now: ${T.map(sl).join(', ')}.` : null]) + P('<span class="xs mut">General information, not personal advice: the right mix depends on your goals, horizon and other savings.</span>'); }
      return R(conceptHTML(c.c) + extra, conceptFollow(c.c, curStock()));
    }
    const f = feature(s, true); if (f) return R(featHTML(f));
    return R(P('I\'m a built-in helper that answers from the site\'s data, and I didn\'t catch that one. Try naming a stock or a term, rephrasing more simply, or one of these:'), starters());
  }
  const ask1 = x => { const k = x.k[0], K = k.charAt(0).toUpperCase() + k.slice(1); return /^(what|how|why|is|are|where|when|which|can|do|does)\b/.test(k) ? K + '?' : /\bvs\b|versus| and /.test(k) ? `Explain ${k}` : `What is ${/^[a-z]{2,6}$/.test(k) && x.t.includes(k.toUpperCase()) ? k.toUpperCase() : k}?`; };
  function conceptFollow(c, r) {
    const rel = (KB.CONCEPTS || []).filter(x => x.cat === c.cat && x.t !== c.t).sort(() => Math.random() - .5).slice(0, 2).map(ask1);
    return [...(r ? [`Is ${nm(r)} a buy?`] : []), ...rel, 'Quiz me'].slice(0, 4);
  }
  function starters() { const r = curStock(); return r ? [`Is ${nm(r)} a buy?`, `What is ${nm(r)}'s fair value?`, `Is ${r.t} in an uptrend?`, `What could go wrong with ${nm(r)}?`] : ['Analyse DBS', 'Should I change anything in my portfolio?', 'Which stocks are in the news today?', 'Worst oil company', 'Best dividend stocks in Singapore', 'Explain P/E']; }

  // ================================================================ chat panel
  const css = document.createElement('style');
  css.textContent = `#abtn{position:fixed;right:18px;bottom:18px;z-index:60;width:58px;height:58px;border-radius:50%;padding:0;display:grid;place-items:center;background:var(--br);color:#111;border:0;box-shadow:0 6px 20px rgba(0,0,0,.4);cursor:pointer;transition:transform .15s}#abtn:hover{transform:scale(1.06)}#abtn svg{width:28px;height:28px}
   #apanel[hidden],#alog[hidden],#atopics[hidden]{display:none!important}
   #apanel{position:fixed;right:18px;bottom:88px;z-index:61;width:min(460px,calc(100vw - 24px));height:min(660px,calc(100vh - 140px));background:var(--card);border:1px solid var(--ln);border-radius:14px;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.45)}
   #apanel header{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 10px 8px 14px;border-bottom:1px solid var(--ln)}#apanel header .hb{display:flex;gap:4px;align-items:center}
   #apanel header button{padding:4px 9px;font-size:12px;border-radius:999px;border:1px solid var(--ln);background:transparent;color:var(--ink);cursor:pointer}#apanel header button.on{border-color:var(--br);color:var(--br)}
   #alog{flex:1;overflow:auto;padding:10px 14px}#alog .me{background:var(--soft2);border-radius:10px;padding:6px 10px;margin:10px 0 8px 40px}
   #alog .bot{margin:8px 0}#alog .bot table{font-size:12.5px}#alog .bot code{font-size:12px;white-space:normal}
   #alog .acts{display:flex;gap:12px;margin-top:4px}#alog .acts button{background:none;border:0;color:var(--mut);font-size:11.5px;cursor:pointer;padding:0}#alog .acts button:hover{color:var(--ink)}
   #alog .asug,#alog .aquiz,#atopics .asug{font-size:12.5px}#alog .aquiz.ok{border-color:var(--up);color:var(--up)}#alog .aquiz.no{border-color:var(--dn);color:var(--dn)}
   #atopics{flex:1;overflow:auto;padding:10px 14px}#atopics input{width:100%;margin-bottom:6px}#atopics h4{margin:12px 0 5px;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--mut)}
   #aform{display:flex;gap:6px;padding:10px;border-top:1px solid var(--ln)}#aform input{flex:1;min-width:0}
   @media (max-width:820px){#abtn{bottom:76px;right:14px;width:54px;height:54px}#apanel{right:12px;bottom:140px;height:min(600px,calc(100vh - 220px))}}@media print{#abtn,#apanel{display:none}}`;
  document.head.appendChild(css);
  const CH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>', XI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const btn = document.createElement('button'); btn.id = 'abtn'; btn.type = 'button'; btn.innerHTML = CH; btn.title = 'Ask the assistant'; btn.setAttribute('aria-label', 'Ask the assistant');
  const pan = document.createElement('div'); pan.id = 'apanel'; pan.hidden = true; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Assistant');
  pan.innerHTML = `<header><span><b>Assistant</b> <span class="xs mut">live site data</span></span><span class="hb"><button type="button" id="amode" title="Learn: plain English. Pro: formulas and more detail."></button><button type="button" id="atop">Topics</button><button type="button" id="anew" title="Start a new conversation">New</button><button type="button" id="aclose" aria-label="Close">✕</button></span></header>
    <div id="alog" aria-live="polite"></div><div id="atopics" hidden></div><form id="aform"><input id="aq" placeholder="Ask about a stock, a term, the market…" autocomplete="off" maxlength="300"><button class="pri">Ask</button></form>`;
  document.body.append(btn, pan);
  const log = $('#alog'), tops = $('#atopics'), topBtn = $('#atop');
  const paintMode = () => { const m = $('#amode'); m.textContent = G.LEARN ? 'Learn' : 'Pro'; m.classList.toggle('on', !G.LEARN); };
  const chips = f => f && f.length ? `<div class="chips wrap" style="margin-top:6px">${f.map(t => `<button type="button" class="asug">${esc(t)}</button>`).join('')}</div>` : '';
  const save = () => { try { store.set('id_chat', {items: [...log.children].slice(-30).map(e => ({me: e.classList.contains('me'), h: e.innerHTML, q: e.dataset.q || null})), stock: ctx.stock?.t || null}); } catch {} };
  const say = (html, me) => { const d = document.createElement('div'); d.className = me ? 'me sm' : 'bot'; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const acts = '<div class="acts"><button type="button" class="acopy">Copy</button><button type="button" class="aregen">Ask again</button></div>';
  const showLog = () => { tops.hidden = true; log.hidden = false; topBtn.classList.remove('on'); };
  async function ask(q) {
    showLog();
    say(esc(q), true); const w = say('<span class="xs mut">Looking it up…</span>'); w.dataset.q = q;
    try { const a = await answer(q); w.innerHTML = (a.h || '') + acts + chips(a.f); } catch (e) { console.warn('assistant', e); w.innerHTML = P('Something went wrong reading the data for that. Try rephrasing, or try again in a moment.') + acts; }
    log.scrollTop = Math.max(0, w.offsetTop - 60); save();
  }
  function topics(filter = '') {
    const f = filter.toLowerCase().trim(), C = (KB.CATALOG || []).map(([h, L]) => [h, L.filter(x => !f || (h + ' ' + x).toLowerCase().includes(f))]).filter(([, L]) => L.length);
    const T = f ? (KB.CONCEPTS || []).filter(c => (c.t + ' ' + c.k.join(' ')).toLowerCase().includes(f)).slice(0, 12) : [];
    const Fs = f ? (KB.FEATURES || []).filter(x => (x.t + ' ' + x.k.join(' ')).toLowerCase().includes(f)).slice(0, 8) : [];
    tops.innerHTML = `<input id="atq" type="search" placeholder="Search questions, terms and pages…" value="${esc(filter)}">${C.map(([h, L]) => `<h4>${esc(h)}</h4><div class="chips wrap">${L.map(x => `<button type="button" class="asug">${esc(x)}</button>`).join('')}</div>`).join('')}${T.length ? `<h4>Terms</h4><div class="chips wrap">${T.map(c => `<button type="button" class="asug">${esc(ask1(c))}</button>`).join('')}</div>` : ''}${Fs.length ? `<h4>Site pages and charts</h4><div class="chips wrap">${Fs.map(x => `<button type="button" class="asug">What does the ${esc(x.t)} show?</button>`).join('')}</div>` : ''}${!C.length && !T.length && !Fs.length ? '<p class="sm mut">Nothing matches; just type your question below.</p>' : ''}`;
    const i = $('#atq'); i.oninput = () => { const v = i.value; topics(v); const j = $('#atq'); j.focus(); j.setSelectionRange(v.length, v.length); };
  }
  const welcome = () => say(P('<b>Welcome to the Invest Desk assistant.</b> I can analyse and compare stocks, explain any term or page on this site, review your portfolio, run calculations step by step and sum up markets and the economy, all from the site\'s own live data. I\'m rule-based, not an AI model, so I never make numbers up; unusual phrasing may confuse me. Switch <b>Learn / Pro</b> for simpler or more technical answers.') + chips(starters()));
  function restore() { const S = store.get('id_chat', null); if (S?.items?.length) { S.items.forEach(x => { const d = say(x.h, x.me); if (x.q) d.dataset.q = x.q; }); if (S.stock && G.BY[S.stock]) ctx.stock = G.BY[S.stock]; } else welcome(); }
  const sync = () => { btn.innerHTML = pan.hidden ? CH : XI; btn.setAttribute('aria-expanded', String(!pan.hidden)); };
  btn.onclick = () => { pan.hidden = !pan.hidden; sync(); if (!pan.hidden) { paintMode(); if (!log.children.length) restore(); log.scrollTop = log.scrollHeight; if (innerWidth > 820) $('#aq').focus(); } };
  $('#aclose').onclick = () => { pan.hidden = true; sync(); };
  $('#amode').onclick = () => { G.toggleLearn(); paintMode(); };
  topBtn.onclick = () => { if (tops.hidden) { tops.hidden = false; log.hidden = true; topBtn.classList.add('on'); topics(); } else showLog(); };
  $('#anew').onclick = () => { log.innerHTML = ''; Object.assign(ctx, {stock: null, list: [], intent: null}); store.set('id_chat', null); showLog(); welcome(); };
  $('#aform').onsubmit = e => { e.preventDefault(); const q = $('#aq').value.trim(); if (!q) return; $('#aq').value = ''; ask(q); };
  pan.addEventListener('click', e => {
    const b = e.target.closest('.asug'); if (b) { ask(b.textContent); return; }
    const z = e.target.closest('.aquiz'); if (z) { const box = z.parentElement; if (box.dataset.done) return; box.dataset.done = 1; box.querySelectorAll('.aquiz').forEach(x => { if (x.dataset.ok === '1') x.classList.add('ok'); }); if (z.dataset.ok !== '1') z.classList.add('no'); box.insertAdjacentHTML('afterend', P(z.dataset.ok === '1' ? '✓ Correct!' : `Not quite: it's <b>${esc(z.dataset.ans)}</b>.`)); save(); return; }
    const c = e.target.closest('.acopy'); if (c) { const t = c.closest('.bot').cloneNode(true); t.querySelectorAll('.acts,.chips').forEach(x => x.remove()); navigator.clipboard?.writeText(t.innerText.trim()).then(() => { c.textContent = 'Copied'; setTimeout(() => { c.textContent = 'Copy'; }, 1500); }).catch(() => {}); return; }
    const g = e.target.closest('.aregen'); if (g) { const bot = g.closest('.bot'), q = bot.dataset.q || bot.previousElementSibling?.textContent; if (q) ask(q); return; }
    const a = e.target.closest('a[href^="#"]'); if (a && innerWidth < 820) { pan.hidden = true; sync(); }
  });
  window.addEventListener('hashchange', () => { const r = curStock(); if (r) ctx.stock = r; });
  G.ask = ask; G.assistantAnswer = answer;
})();
