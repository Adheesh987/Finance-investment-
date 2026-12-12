/* Technical indicators, computed in the browser from the daily bars on each stock page.
   rows: [date, open, high, low, close, volume]. Every function returns an array aligned to rows (null where not enough data). */
window.TA = (() => {
  const C = r => r.map(x => x[4]), H = r => r.map(x => x[2] ?? x[4]), L = r => r.map(x => x[3] ?? x[4]), V = r => r.map(x => x[5] || 0);
  const sma = (a, n) => { const o = []; let s = 0, k = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v != null) { s += v; k++; } if (i >= n && a[i - n] != null) { s -= a[i - n]; k--; } o.push(i >= n - 1 && k === n ? s / n : null); } return o; };
  const ema = (a, n) => { const o = [], al = 2 / (n + 1); let e = null, cnt = 0, s = 0; for (const v of a) { if (v == null) { o.push(e); continue; } if (e == null) { s += v; cnt++; if (cnt === n) e = s / n; o.push(e); } else { e = v * al + e * (1 - al); o.push(e); } } return o; };
  const wilder = (a, n) => { const o = []; let e = null, s = 0, c = 0; for (const v of a) { if (v == null) { o.push(e); continue; } if (e == null) { s += v; c++; if (c === n) e = s / n; } else e = (e * (n - 1) + v) / n; o.push(e); } return o; };
  const std = (a, n) => a.map((_, i) => { if (i < n - 1) return null; const w = a.slice(i - n + 1, i + 1); if (w.some(v => v == null)) return null; const m = w.reduce((x, y) => x + y, 0) / n; return Math.sqrt(w.reduce((x, y) => x + (y - m) ** 2, 0) / n); });
  const maxN = (a, n) => a.map((_, i) => i < n - 1 ? null : Math.max(...a.slice(i - n + 1, i + 1)));
  const minN = (a, n) => a.map((_, i) => i < n - 1 ? null : Math.min(...a.slice(i - n + 1, i + 1)));

  function rsi(r, n = 14) { const c = C(r), g = [null], l = [null]; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); } const ag = wilder(g.slice(1), n), al = wilder(l.slice(1), n); return [null, ...ag.map((x, i) => x == null || al[i] == null ? null : al[i] === 0 ? 100 : 100 - 100 / (1 + x / al[i]))]; }
  function macd(r, f = 12, s = 26, sig = 9) { const c = C(r), a = ema(c, f), b = ema(c, s), m = a.map((x, i) => x == null || b[i] == null ? null : x - b[i]); const sg = ema(m, sig); return {macd: m, signal: sg, hist: m.map((x, i) => x == null || sg[i] == null ? null : x - sg[i])}; }
  function boll(r, n = 20, k = 2) { const c = C(r), m = sma(c, n), s = std(c, n); return {mid: m, up: m.map((x, i) => x == null ? null : x + k * s[i]), lo: m.map((x, i) => x == null ? null : x - k * s[i]), width: m.map((x, i) => x == null ? null : 2 * k * s[i] / x)}; }
  function tr(r) { const h = H(r), l = L(r), c = C(r); return h.map((x, i) => i === 0 ? x - l[i] : Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1]))); }
  const atr = (r, n = 14) => wilder(tr(r), n);
  function adx(r, n = 14) {
    const h = H(r), l = L(r), pdm = [0], ndm = [0];
    for (let i = 1; i < h.length; i++) { const u = h[i] - h[i - 1], d = l[i - 1] - l[i]; pdm.push(u > d && u > 0 ? u : 0); ndm.push(d > u && d > 0 ? d : 0); }
    const t = wilder(tr(r), n), p = wilder(pdm, n), m = wilder(ndm, n);
    const pdi = p.map((x, i) => x == null || !t[i] ? null : 100 * x / t[i]), ndi = m.map((x, i) => x == null || !t[i] ? null : 100 * x / t[i]);
    const dx = pdi.map((x, i) => x == null || ndi[i] == null || x + ndi[i] === 0 ? null : 100 * Math.abs(x - ndi[i]) / (x + ndi[i]));
    return {adx: wilder(dx, n), pdi, ndi};
  }
  function stoch(r, n = 14, d = 3) { const c = C(r), hh = maxN(H(r), n), ll = minN(L(r), n); const k = c.map((x, i) => hh[i] == null || hh[i] === ll[i] ? null : 100 * (x - ll[i]) / (hh[i] - ll[i])); return {k, d: sma(k, d)}; }
  function obv(r) { const c = C(r), v = V(r), o = [0]; for (let i = 1; i < c.length; i++) o.push(o[i - 1] + (c[i] > c[i - 1] ? v[i] : c[i] < c[i - 1] ? -v[i] : 0)); return o; }
  function vwap(r, n = 20) { const tp = r.map(x => ((x[2] ?? x[4]) + (x[3] ?? x[4]) + x[4]) / 3), v = V(r); return tp.map((_, i) => { if (i < n - 1) return null; let s = 0, q = 0; for (let j = i - n + 1; j <= i; j++) { s += tp[j] * v[j]; q += v[j]; } return q ? s / q : null; }); }
  function cci(r, n = 20) { const tp = r.map(x => ((x[2] ?? x[4]) + (x[3] ?? x[4]) + x[4]) / 3), m = sma(tp, n); return tp.map((x, i) => { if (m[i] == null) return null; const w = tp.slice(i - n + 1, i + 1), md = w.reduce((a, y) => a + Math.abs(y - m[i]), 0) / n; return md ? (x - m[i]) / (0.015 * md) : null; }); }
  const roc = (r, n = 12) => C(r).map((x, i, c) => i < n ? null : (x / c[i - n] - 1) * 100);
  function ichimoku(r) { const h = H(r), l = L(r), mid = n => maxN(h, n).map((x, i) => x == null ? null : (x + minN(l, n)[i]) / 2);
    const ten = mid(9), kij = mid(26), sb = mid(52), shift = (a, k) => [...Array(k).fill(null), ...a.slice(0, a.length - k)];
    return {tenkan: ten, kijun: kij, spanA: shift(ten.map((x, i) => x == null || kij[i] == null ? null : (x + kij[i]) / 2), 26), spanB: shift(sb, 26)}; }
  function fib(r, look = 252) { const R = r.slice(-look), hi = Math.max(...R.map(x => x[2] ?? x[4])), lo = Math.min(...R.map(x => x[3] ?? x[4]));
    const iH = R.findIndex(x => (x[2] ?? x[4]) === hi), iL = R.findIndex(x => (x[3] ?? x[4]) === lo), upTrend = iL < iH;
    return {hi, lo, upTrend, levels: [0, .236, .382, .5, .618, .786, 1].map(f => ({f, px: upTrend ? hi - (hi - lo) * f : lo + (hi - lo) * f}))}; }
  /* support and resistance: swing highs and lows, clustered within half an ATR, ranked by how often price turned there */
  function levels(r, look = 252) {
    const R = r.slice(-look), a = atr(R).filter(x => x != null).pop() || 0, piv = [];
    for (let i = 3; i < R.length - 3; i++) { const h = R[i][2] ?? R[i][4], l = R[i][3] ?? R[i][4];
      if (R.slice(i - 3, i + 4).every(x => (x[2] ?? x[4]) <= h)) piv.push(h);
      if (R.slice(i - 3, i + 4).every(x => (x[3] ?? x[4]) >= l)) piv.push(l); }
    const cl = []; piv.sort((x, y) => x - y).forEach(p => { const c = cl.find(z => Math.abs(z.px - p) <= a); c ? (c.px = (c.px * c.n + p) / (c.n + 1), c.n++) : cl.push({px: p, n: 1}); });
    const last = R[R.length - 1][4];
    const pick = arr => { const strong = arr.filter(c => c.n >= 2); return (strong.length >= 2 ? strong : arr).slice(0, 3); };
    const sup = pick(cl.filter(c => c.px < last).sort((x, y) => y.px - x.px)), res = pick(cl.filter(c => c.px > last).sort((x, y) => x.px - y.px));
    return {support: sup, resistance: res};
  }
  /* volume traded at each price band over the window */
  function vprofile(r, look = 252, bins = 24) { const R = r.slice(-look), hi = Math.max(...R.map(x => x[2] ?? x[4])), lo = Math.min(...R.map(x => x[3] ?? x[4])), w = (hi - lo) / bins || 1, b = Array(bins).fill(0);
    R.forEach(x => { b[Math.min(bins - 1, Math.floor(((x[2] ?? x[4]) + (x[3] ?? x[4]) + x[4]) / 3 - lo) / w | 0)] += x[5] || 0; });
    const poc = b.indexOf(Math.max(...b)); return {lo, hi, w, b, poc: lo + (poc + .5) * w}; }

  /* A rule-based reading of the indicators. Not a forecast: each rule is a common textbook interpretation. */
  function reading(r) {
    const c = C(r), n = c.length - 1, px = c[n], last = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
    const S = {}; [20, 50, 100, 200].forEach(k => S[k] = last(sma(c, k)));
    const E = {}; [20, 50, 100, 200].forEach(k => E[k] = last(ema(c, k)));
    const R = last(rsi(r)), M = macd(r), B = boll(r), A = adx(r), K = stoch(r), O = obv(r), CC = last(cci(r)), RO = last(roc(r, 63)), VW = last(vwap(r)), AT = last(atr(r));
    const sig = [];
    const add = (group, name, value, dir, why) => sig.push({group, name, value, dir, why});
    const f = v => v == null ? '–' : Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(2);
    if (S[200]) add('Trend', 'Price vs 200-day average', `${f(px)} vs ${f(S[200])}`, px > S[200] ? 1 : -1, px > S[200] ? 'Above its long-term average: long-term uptrend.' : 'Below its long-term average: long-term downtrend.');
    if (S[50]) add('Trend', 'Price vs 50-day average', `${f(px)} vs ${f(S[50])}`, px > S[50] ? 1 : -1, px > S[50] ? 'Above its medium-term average.' : 'Below its medium-term average.');
    if (S[50] && S[200]) add('Trend', '50-day vs 200-day', S[50] > S[200] ? 'Golden cross' : 'Death cross', S[50] > S[200] ? 1 : -1, S[50] > S[200] ? 'Medium-term average above long-term.' : 'Medium-term average below long-term.');
    if (E[20] && E[50]) add('Trend', 'EMA 20 vs EMA 50', `${f(E[20])} vs ${f(E[50])}`, E[20] > E[50] ? 1 : -1, 'Faster exponential averages react sooner to turns.');
    const a = last(A.adx), pd = last(A.pdi), nd = last(A.ndi);
    if (a != null) add('Trend', 'ADX (trend strength)', `${f(a)} (+DI ${f(pd)}, −DI ${f(nd)})`, a < 20 ? 0 : pd > nd ? 1 : -1, a < 20 ? 'Under 20: no clear trend, so trend signals are less reliable.' : a > 40 ? 'Over 40: a very strong trend.' : `Trending ${pd > nd ? 'up' : 'down'} with moderate strength.`);
    if (R != null) add('Momentum', 'RSI (14)', f(R), R > 70 ? -1 : R < 30 ? 1 : R >= 50 ? 1 : -1, R > 70 ? 'Overbought: strong recent gains, pullbacks are common.' : R < 30 ? 'Oversold: heavy recent selling, bounces are common.' : R >= 50 ? 'Above 50: buyers have the upper hand.' : 'Below 50: sellers have the upper hand.');
    const mh = last(M.hist), mm = last(M.macd);
    if (mh != null) add('Momentum', 'MACD', `${f(mm)} (histogram ${f(mh)})`, mh > 0 ? 1 : -1, mh > 0 ? 'MACD above its signal line: momentum improving.' : 'MACD below its signal line: momentum fading.');
    const kk = last(K.k); if (kk != null) add('Momentum', 'Stochastic %K', f(kk), kk > 80 ? -1 : kk < 20 ? 1 : 0, kk > 80 ? 'Near the top of its 2-week range.' : kk < 20 ? 'Near the bottom of its 2-week range.' : 'Mid-range.');
    if (CC != null) add('Momentum', 'CCI (20)', f(CC), CC > 100 ? 1 : CC < -100 ? -1 : 0, CC > 100 ? 'Unusually strong vs its recent average.' : CC < -100 ? 'Unusually weak vs its recent average.' : 'Within its normal range.');
    if (RO != null) add('Momentum', '3-month rate of change', `${RO.toFixed(1)}%`, RO > 0 ? 1 : -1, RO > 0 ? 'Up over 3 months.' : 'Down over 3 months.');
    const bu = last(B.up), bl = last(B.lo), bw = last(B.width), bws = B.width.filter(x => x != null).slice(-126);
    if (bu != null) { const sq = bws.length > 60 && bw <= [...bws].sort((x, y) => x - y)[Math.floor(bws.length * .1)];
      add('Volatility', 'Bollinger Bands', `${f(bl)} to ${f(bu)}`, px > bu ? -1 : px < bl ? 1 : 0, px > bu ? 'Above the upper band: stretched to the upside.' : px < bl ? 'Below the lower band: stretched to the downside.' : sq ? 'Bands are unusually narrow (a squeeze): a big move often follows, direction unknown.' : 'Inside the bands.'); }
    if (AT != null) add('Volatility', 'ATR (14)', `${f(AT)} (${(AT / px * 100).toFixed(1)}% of price)`, 0, 'Typical daily range; useful for setting stop distances.');
    if (O.length > 60) { const s = O[O.length - 1] - O[O.length - 21], p = c[n] - c[n - 20]; add('Volume', 'On-balance volume (1 month)', s > 0 ? 'Rising' : 'Falling', s > 0 ? 1 : -1, (s > 0) === (p > 0) ? 'Volume confirms the price move.' : 'Volume disagrees with the price move (a divergence).'); }
    if (VW != null) add('Volume', '20-day VWAP', f(VW), px > VW ? 1 : -1, px > VW ? 'Above the average price paid over 20 days.' : 'Below the average price paid over 20 days.');
    const hi52 = Math.max(...r.slice(-252).map(x => x[2] ?? x[4])), lo52 = Math.min(...r.slice(-252).map(x => x[3] ?? x[4]));
    if (px >= hi52 * .995) add('Breakout', '52-week high', f(hi52), 1, 'At or near a 52-week high: a breakout.');
    if (px <= lo52 * 1.005) add('Breakout', '52-week low', f(lo52), -1, 'At or near a 52-week low: a breakdown.');
    const up = sig.filter(s => s.dir > 0).length, dn = sig.filter(s => s.dir < 0).length, net = (up - dn) / (sig.length || 1);
    const by = g => sig.filter(s => s.group === g).reduce((x, s) => x + s.dir, 0);
    const conflicts = [];
    if (by('Trend') > 0 && by('Momentum') < 0) conflicts.push('The trend is up but momentum is fading: often a pause or pullback inside an uptrend.');
    if (by('Trend') < 0 && by('Momentum') > 0) conflicts.push('The trend is down but momentum is improving: a possible bottoming, or just a bounce in a downtrend.');
    if (R != null && R > 70 && by('Trend') > 0) conflicts.push('Overbought readings are common in strong uptrends and are not a sell signal on their own.');
    if (a != null && a < 20) conflicts.push('ADX under 20: there is no clear trend, so moving-average signals are weaker than usual.');
    const score = Math.round(50 + net * 50);
    return {signals: sig, up, dn, score, label: score >= 65 ? 'Bullish' : score >= 55 ? 'Leaning bullish' : score > 45 ? 'Neutral' : score > 35 ? 'Leaning bearish' : 'Bearish', conflicts, sma: S, ema: E};
  }
  return {sma, ema, rsi, macd, boll, atr, adx, stoch, obv, vwap, cci, roc, ichimoku, fib, levels, vprofile, reading};
})();
