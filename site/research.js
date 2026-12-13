/* Analyst workspace modules: real portfolio tracker with risk analysis (#pf) and a strategy backtester (#bt).
   Everything is computed in the browser from the site's own data. Uses helpers from app.js ($, esc, px, pc, cls, D, BY, store, detail, fx). */
(() => {
  const G = window.IDK, {$, $$, esc, px, pc, cls, num, D, store, detail, fx, ROUTES, main, toast, REG} = G;
  const QS = (a, p) => { const v = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; return v[Math.min(v.length - 1, Math.max(0, Math.floor(p * (v.length - 1))))]; };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const sd = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : null; };
  const conv = (v, from, to) => v == null ? null : v / fx(from) * fx(to);
  const today = () => new Date().toISOString().slice(0, 10);
  const svgLine = (series, h = 160) => {
    const all = series.flatMap(s => s.v.filter(x => x != null)); if (!all.length) return '';
    const n = Math.max(...series.map(s => s.v.length)), lo = Math.min(...all), hi = Math.max(...all), w = 600;
    const X = i => i / (n - 1 || 1) * w, Y = v => h - 6 - (v - lo) / ((hi - lo) || 1) * (h - 12);
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none">${series.map(s => `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 1.6}" vector-effect="non-scaling-stroke" points="${s.v.map((v, i) => v == null ? '' : X(i).toFixed(1) + ',' + Y(v).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('')}</svg>`;
  };
  const stats = (r, perYear = 252) => {   // r: periodic returns
    const v = r.filter(x => x != null && isFinite(x)); if (v.length < 5) return {};
    let eq = 1, pk = 1, dd = 0; v.forEach(x => { eq *= 1 + x; pk = Math.max(pk, eq); dd = Math.min(dd, eq / pk - 1); });
    const m = mean(v), s = sd(v), dn = Math.sqrt(mean(v.map(x => Math.min(0, x) ** 2)));
    return {total: eq - 1, cagr: Math.pow(eq, perYear / v.length) - 1, vol: s * Math.sqrt(perYear), sharpe: s ? m / s * Math.sqrt(perYear) : null,
      sortino: dn ? m / dn * Math.sqrt(perYear) : null, mdd: dd, var95: -QS(v, .05), cvar95: -mean(v.filter(x => x <= QS(v, .05)))};
  };

  // ================================================================ PORTFOLIO TRACKER
  const H0 = {tx: [], cash: [], base: 'SGD', bench: 'ES3.SI'};
  const getH = () => ({...H0, ...(store.get('id_hold', null) || {})});
  const setH = h => store.set('id_hold', h);

  function positions(H) {
    const P = {};
    [...H.tx].sort((a, b) => a.date.localeCompare(b.date)).forEach(x => {
      const p = P[x.t] = P[x.t] || {t: x.t, ccy: x.ccy, lots: [], realised: 0, fees: 0, first: x.date};
      p.fees += +x.fee || 0;
      if (x.side === 'buy') p.lots.push({q: +x.qty, px: +x.px});
      else {   // sell: first in, first out
        let q = +x.qty;
        while (q > 1e-9 && p.lots.length) { const L = p.lots[0], k = Math.min(q, L.q); p.realised += k * (+x.px - L.px); L.q -= k; q -= k; if (L.q <= 1e-9) p.lots.shift(); }
      }
    });
    return Object.values(P).map(p => { const q = p.lots.reduce((a, l) => a + l.q, 0), cost = p.lots.reduce((a, l) => a + l.q * l.px, 0);
      const r = G.BY[p.t] || {}, last = r.px; return {...p, qty: q, cost, avg: q ? cost / q : null, last, value: last != null ? q * last : null, unreal: last != null ? q * last - cost : null, r}; });
  }

  ROUTES.pf = async () => {
    const H = getH(), base = H.base;
    const P = positions(H), open = P.filter(p => p.qty > 1e-9);
    const cashBy = {}; H.cash.forEach(c => cashBy[c.ccy] = (cashBy[c.ccy] || 0) + (+c.amt));
    const B = v => px(v, base);
    const tot = open.reduce((a, p) => a + (conv(p.value, p.ccy, base) || 0), 0), cashT = Object.entries(cashBy).reduce((a, [c, v]) => a + conv(v, c, base), 0);
    const costT = open.reduce((a, p) => a + conv(p.cost, p.ccy, base), 0), realT = P.reduce((a, p) => a + conv(p.realised, p.ccy, base), 0), feesT = P.reduce((a, p) => a + conv(p.fees, p.ccy, base), 0);
    const W = open.map(p => ({...p, vb: conv(p.value, p.ccy, base) || 0})).map(p => ({...p, w: tot ? p.vb / tot : 0})).sort((a, b) => b.vb - a.vb);
    const grp = k => { const o = {}; W.forEach(p => o[k(p)] = (o[k(p)] || 0) + p.w); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const bars = a => a.map(([k, v]) => `<div class="row between sm"><span>${esc(k || 'Other')}</span><span class="n">${(v * 100).toFixed(1)}%</span></div><div style="height:6px;background:var(--soft2);border-radius:3px;margin:2px 0 6px"><i style="display:block;height:6px;border-radius:3px;background:var(--br);width:${(v * 100).toFixed(1)}%"></i></div>`).join('');
    const signedIn = window.ACCT?.stage === 'in';
    main.innerHTML = `<h1>My portfolio</h1>
     <p class="sm mut">Your real holdings, typed in by you. ${signedIn ? 'Saved to your account.' : 'Saved on this device only; <a href="#account">sign in</a> to keep it in your account.'} Prices are the latest the site has (may be delayed). This tracks; it never trades.</p>
     <div class="kv"><div><div class="k">Total value</div><div class="val">${B(tot + cashT)}</div></div><div><div class="k">Invested (cost of open positions)</div><div class="val">${B(costT)}</div></div>
      <div><div class="k">Unrealised P&amp;L</div><div class="val ${cls(tot - costT)}">${B(tot - costT)} <span class="xs">${costT ? pc((tot / costT - 1) * 100) : ''}</span></div></div>
      <div><div class="k">Realised P&amp;L</div><div class="val ${cls(realT)}">${B(realT)}</div></div><div><div class="k">Cash</div><div class="val">${B(cashT)}</div></div><div><div class="k">Fees paid</div><div class="val">${B(feesT)}</div></div></div>
     <div class="row xs" style="margin:6px 0">Show in <select id="pfbase">${['SGD', 'USD', 'JPY', 'HKD', 'CNY'].map(c => `<option ${c === base ? 'selected' : ''}>${c}</option>`).join('')}</select> · benchmark <select id="pfbench">${[['ES3.SI', 'STI (ES3 ETF)'], ['SPY', 'S&P 500 (SPY)']].map(([k, l]) => `<option value="${k}" ${k === H.bench ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="ghost" id="pfcsv">Export CSV</button></div>
     <section class="card"><h2>Add a transaction</h2><div class="row" style="flex-wrap:wrap;gap:8px">
      <input id="pft" list="pflist" placeholder="Ticker, e.g. D05.SI or AAPL" style="flex:1 1 160px"><datalist id="pflist">${D.scr.slice(0, 3000).map(r => `<option value="${esc(r.t)}">${esc(r.n)}</option>`).join('')}</datalist>
      <select id="pfside"><option value="buy">Bought</option><option value="sell">Sold</option></select>
      <input id="pfq" type="number" min="0" step="any" placeholder="Quantity" style="width:110px"><input id="pfp" type="number" min="0" step="any" placeholder="Price each" style="width:120px">
      <input id="pfd" type="date" value="${today()}"><input id="pff" type="number" min="0" step="any" placeholder="Fees" style="width:90px"><button class="pri" id="pfadd">Add</button></div>
      <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px"><span class="sm">Cash:</span><select id="pfcc">${['SGD', 'USD', 'JPY', 'HKD', 'CNY'].map(c => `<option>${c}</option>`).join('')}</select><input id="pfca" type="number" step="any" placeholder="+ deposit / − withdrawal" style="width:180px"><button class="ghost" id="pfcadd">Add cash</button></div></section>
     ${W.length ? `<section class="card" style="margin-top:12px"><h2>Holdings</h2><div class="scroll"><table><thead><tr><th>Stock</th><th class="n">Qty</th><th class="n">Avg cost</th><th class="n">Price</th><th class="n">Value (${base})</th><th class="n">Weight</th><th class="n">Unrealised</th><th class="n hs">Realised</th><th class="hs">Verdict</th></tr></thead><tbody>
       ${W.map(p => `<tr><td><a href="#s=${encodeURIComponent(p.t)}">${esc(p.t)}</a><div class="xs mut">${esc(p.r.n || '')}</div></td><td class="n">${num(p.qty, p.qty % 1 ? 2 : 0)}</td><td class="n">${px(p.avg, p.ccy)}</td><td class="n">${px(p.last, p.ccy)}</td><td class="n">${B(p.vb)}</td><td class="n">${(p.w * 100).toFixed(1)}%</td><td class="n ${cls(p.unreal)}">${px(p.unreal, p.ccy)}<div class="xs">${p.cost ? pc((p.value / p.cost - 1) * 100) : ''}</div></td><td class="n hs ${cls(p.realised)}">${px(p.realised, p.ccy)}</td><td class="hs">${esc(p.r.rt || '–')}</td></tr>`).join('')}</tbody></table></div></section>
      <div class="grid g2e" style="margin-top:12px"><section class="card"><h2>By sector</h2>${bars(grp(p => p.r.sec))}</section><section class="card"><h2>By market and currency</h2>${bars(grp(p => REG[p.r.r] || p.r.r))}<hr style="border-color:var(--ln)">${bars(grp(p => p.ccy))}</section></div>
      <section class="card" style="margin-top:12px"><h2>What to do with each holding</h2><div id="pfrev"></div></section>
      <section class="card" id="pfrisk" style="margin-top:12px"><h2>Risk analysis</h2><p class="mut sm">Loading 1 year of prices for your holdings…</p></section>` : '<section class="card" style="margin-top:12px"><p class="mut">No holdings yet. Add your first transaction above.</p></section>'}
     ${H.tx.length || H.cash.length ? `<section class="card" style="margin-top:12px"><h2>Transactions</h2><div class="scroll"><table class="sm"><thead><tr><th>Date</th><th>Stock</th><th>Side</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Fees</th><th></th></tr></thead><tbody>
       ${[...H.tx].sort((a, b) => b.date.localeCompare(a.date)).map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.t)}</td><td>${x.side === 'buy' ? 'Bought' : 'Sold'}</td><td class="n">${num(+x.qty, 2)}</td><td class="n">${px(+x.px, x.ccy)}</td><td class="n">${num(+x.fee || 0, 2)}</td><td><button class="ghost xs" data-del="${esc(x.id)}">Delete</button></td></tr>`).join('')}
       ${H.cash.map(c => `<tr><td>${esc(c.date)}</td><td>Cash ${esc(c.ccy)}</td><td>${+c.amt >= 0 ? 'Deposit' : 'Withdrawal'}</td><td class="n">${num(+c.amt, 2)}</td><td></td><td></td><td><button class="ghost xs" data-delc="${esc(c.id)}">Delete</button></td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
    const save = h => { setH(h); ROUTES.pf(); };
    $('#pft').onchange = e => { const r = G.BY[e.target.value.trim().toUpperCase()]; if (r && !$('#pfp').value) $('#pfp').value = r.px; };
    $('#pfadd').onclick = () => {
      const t = $('#pft').value.trim().toUpperCase(), r = G.BY[t], q = +$('#pfq').value, p = +$('#pfp').value, side = $('#pfside').value;
      if (!r) return toast('Pick a ticker from the list'); if (!(q > 0) || !(p > 0)) return toast('Enter a quantity and a price');
      if (side === 'sell') { const held = positions(H).find(x => x.t === t)?.qty || 0; if (q > held + 1e-9) return toast(`You only hold ${held} of ${t}`); }
      save({...H, tx: [...H.tx, {id: Math.random().toString(36).slice(2), t, side, qty: q, px: p, date: $('#pfd').value || today(), fee: +$('#pff').value || 0, ccy: r.ccy}]});
      toast(`${side === 'buy' ? 'Added' : 'Sold'} ${q} ${t}`);
    };
    $('#pfcadd').onclick = () => { const a = +$('#pfca').value; if (!a) return toast('Enter an amount'); save({...H, cash: [...H.cash, {id: Math.random().toString(36).slice(2), ccy: $('#pfcc').value, amt: a, date: today()}]}); };
    $('#pfbase').onchange = e => save({...H, base: e.target.value}); $('#pfbench').onchange = e => save({...H, bench: e.target.value});
    main.querySelectorAll('[data-del],[data-delc]').forEach(b => b.onclick = () => { if (!confirm('Delete this entry?')) return;
      save(b.dataset.del ? {...H, tx: H.tx.filter(x => x.id !== b.dataset.del)} : {...H, cash: H.cash.filter(x => x.id !== b.dataset.delc)}); });
    $('#pfcsv').onclick = () => { const rows = [['date', 'ticker', 'side', 'qty', 'price', 'fee', 'currency'], ...H.tx.map(x => [x.date, x.t, x.side, x.qty, x.px, x.fee, x.ccy]), ...H.cash.map(c => [c.date, 'CASH', c.amt >= 0 ? 'deposit' : 'withdrawal', c.amt, '', '', c.ccy])];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], {type: 'text/csv'})); a.download = 'invest-desk-portfolio.csv'; a.click(); };
    if (W.length && G.reviewHoldings) G.reviewHoldings(W.map(p => ({t: p.t, w: p.w, pnlp: p.cost ? (p.value / p.cost - 1) * 100 : null})), $('#pfrev'), 20);
    if (W.length) riskPanel(W, H, base).catch(e => { $('#pfrisk').innerHTML = `<h2>Risk analysis</h2><p class="mut">Couldn't load price history: ${esc(e.message)}</p>`; });
  };

  async function riskPanel(W, H, base) {
    const ts = W.slice(0, 25).map(p => p.t), dets = await Promise.all([...ts, H.bench].map(t => detail(t).catch(() => null)));
    const ser = {}; dets.forEach((d, i) => { if (d?.ohlc) ser[i < ts.length ? ts[i] : '_b'] = Object.fromEntries(d.ohlc.slice(-260).map(r => [r[0], r[4]])); });
    const dates = Object.keys(ser._b || ser[ts[0]] || {}).sort();
    const ret = t => dates.map((d, i) => i && ser[t]?.[d] && ser[t]?.[dates[i - 1]] ? ser[t][d] / ser[t][dates[i - 1]] - 1 : null);
    const R = Object.fromEntries(ts.filter(t => ser[t]).map(t => [t, ret(t)])), Rb = ser._b ? ret('_b') : null;
    const wsum = W.filter(p => R[p.t]).reduce((a, p) => a + p.w, 0) || 1;
    const port = dates.map((_, i) => { if (!i) return null; let s = 0, k = 0; W.forEach(p => { const x = R[p.t]?.[i]; if (x != null) { s += p.w / wsum * x; k++; } }); return k ? s : null; });
    const S = stats(port.slice(1)), Sb = Rb ? stats(Rb.slice(1)) : {};
    let beta = null; if (Rb) { const pr = port.map((x, i) => [x, Rb[i]]).filter(([a, b]) => a != null && b != null), mb = mean(pr.map(x => x[1])), mp = mean(pr.map(x => x[0]));
      beta = pr.reduce((a, [p, b]) => a + (p - mp) * (b - mb), 0) / pr.reduce((a, [, b]) => a + (b - mb) ** 2, 0); }
    const tot = W.reduce((a, p) => a + p.vb, 0);
    const eqv = []; let e = 1; port.forEach(x => { if (x != null) e *= 1 + x; eqv.push(e); }); const eqb = []; let f = 1; (Rb || []).forEach(x => { if (x != null) f *= 1 + x; eqb.push(f); });
    // correlation of the 10 largest holdings
    const top = W.filter(p => R[p.t]).slice(0, 10).map(p => p.t);
    const corr = (a, b) => { const pr = R[a].map((x, i) => [x, R[b][i]]).filter(([x, y]) => x != null && y != null); const ma = mean(pr.map(x => x[0])), mb = mean(pr.map(x => x[1]));
      const c = pr.reduce((s, [x, y]) => s + (x - ma) * (y - mb), 0), va = pr.reduce((s, [x]) => s + (x - ma) ** 2, 0), vb = pr.reduce((s, [, y]) => s + (y - mb) ** 2, 0); return va && vb ? c / Math.sqrt(va * vb) : null; };
    const C = top.map(a => top.map(b => corr(a, b)));
    const hhi = W.reduce((a, p) => a + p.w ** 2, 0), sec = {}; W.forEach(p => sec[p.r.sec || 'Other'] = (sec[p.r.sec || 'Other'] || 0) + p.w);
    const warn = [];
    if (W[0].w > .2) warn.push(`${W[0].t} is ${(W[0].w * 100).toFixed(0)}% of the portfolio. A 30% fall in it alone would cost ${(W[0].w * 30).toFixed(1)}% of the total.`);
    Object.entries(sec).forEach(([s, w]) => { if (w > .4) warn.push(`${s} is ${(w * 100).toFixed(0)}% of the portfolio: one sector's bad news hits most of it.`); });
    if (W.length < 8) warn.push(`Only ${W.length} holdings. Studies find most stock-specific risk is diversified away with 15-20 stocks across sectors.`);
    const highC = []; top.forEach((a, i) => top.forEach((b, k) => { if (k > i && C[i][k] > .7) highC.push(`${a}/${b}`); })); if (highC.length) warn.push(`Pairs that move almost together (correlation over 0.7): ${highC.slice(0, 5).join(', ')}. They diversify less than they look.`);
    if (beta != null && beta > 1.3) warn.push(`Beta ${beta.toFixed(2)}: the portfolio has swung about ${beta.toFixed(1)}× as much as the benchmark.`);
    W.forEach(p => { if (/Sell/.test(p.r.rt || '') && p.w > .05) warn.push(`${p.t} (${(p.w * 100).toFixed(0)}%) is rated ${p.r.rt} by the site's engine.`); });
    const m = v => v == null ? '–' : v.toFixed(2), P = v => v == null ? '–' : (v * 100).toFixed(1) + '%';
    $('#pfrisk').innerHTML = `<h2>Risk analysis</h2><p class="sm mut" style="margin-top:-4px">Your current holdings and weights applied to the last ${dates.length - 1} trading days (as if held all year), vs ${esc(H.bench === 'SPY' ? 'S&P 500 (SPY)' : 'STI (ES3 ETF)')}. Past swings, not a forecast. Risk-free rate taken as 0 in Sharpe and Sortino.</p>
     <div class="kv"><div><div class="k">Return (1 year)</div><div class="val ${cls(S.total)}">${P(S.total)}</div><div class="xs mut">benchmark ${P(Sb.total)}</div></div><div><div class="k">Volatility</div><div class="val">${P(S.vol)}</div><div class="xs mut">benchmark ${P(Sb.vol)}</div></div>
      <div><div class="k">Beta</div><div class="val">${m(beta)}</div></div><div><div class="k">Sharpe</div><div class="val">${m(S.sharpe)}</div></div><div><div class="k">Sortino</div><div class="val">${m(S.sortino)}</div></div>
      <div><div class="k">Max drawdown</div><div class="val dn">${P(S.mdd)}</div></div><div><div class="k">1-day VaR 95%</div><div class="val">${P(S.var95)}<div class="xs mut">${px(S.var95 * tot, base)}</div></div></div>
      <div><div class="k">1-day CVaR 95%</div><div class="val">${P(S.cvar95)}<div class="xs mut">${px(S.cvar95 * tot, base)}</div></div></div><div><div class="k">Concentration (HHI)</div><div class="val">${(hhi * 10000).toFixed(0)}</div><div class="xs mut">effective ${(1 / hhi).toFixed(1)} stocks</div></div></div>
     <p class="xs mut">VaR: on 95% of days the loss was smaller than this; CVaR: the average loss on the worst 5% of days.</p>
     ${svgLine([{v: eqb, c: 'var(--mut)', w: 1.2}, {v: eqv, c: 'var(--br)', w: 2}])}<p class="xs mut">Growth of 1 over the year: <b style="color:var(--br)">your holdings</b> vs <b>benchmark</b>.</p>
     ${warn.length ? `<div class="callout" style="margin:10px 0"><b>Automated risk checks</b> <span class="xs mut">(fixed rules, not advice)</span><ul style="margin:6px 0 0;padding-left:18px">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '<p class="sm up">No concentration, correlation or beta warnings.</p>'}
     ${top.length > 1 ? `<h3>Correlation between your largest holdings (1 year, daily)</h3><div class="scroll"><table class="sm"><thead><tr><th></th>${top.map(t => `<th class="n">${esc(t)}</th>`).join('')}</tr></thead><tbody>${top.map((a, i) => `<tr><td>${esc(a)}</td>${C[i].map(v => `<td class="n" style="background:${v == null ? 'none' : `rgba(${v > 0 ? '239,68,68' : '34,197,94'},${Math.min(.6, Math.abs(v) * .6).toFixed(2)})`}">${v == null ? '–' : v.toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="xs mut">Red = move together (less diversification), green = move apart.</p>` : ''}`;
  }

  // ================================================================ BACKTESTER
  const STRATS = {
    bh: {n: 'Buy and hold', p: {}},
    sma: {n: 'Moving-average crossover', p: {fast: [50, 5, 100, 5], slow: [200, 20, 300, 10]}, d: 'Hold when the fast average is above the slow one.'},
    rsi: {n: 'RSI reversal', p: {buy: [30, 10, 45, 5], sell: [70, 55, 90, 5]}, d: 'Buy when RSI(14) falls below the buy level; sell when it rises above the sell level.'},
    macd: {n: 'MACD crossover', p: {}, d: 'Hold while MACD is above its signal line.'},
    brk: {n: 'Breakout (Donchian)', p: {enter: [50, 10, 120, 10], exit: [20, 5, 60, 5]}, d: 'Buy on a new N-day high; sell on a new M-day low.'},
    mom: {n: 'Time-series momentum', p: {look: [126, 21, 252, 21]}, d: 'Hold when the stock is up over the look-back period.'},
    mr: {n: 'Mean reversion (Bollinger)', p: {k: [2, 1, 3, .5]}, d: 'Buy below the lower band; sell at the middle band.'},
  };
  function signals(rows, s, p) {   // 1 = hold, 0 = flat, decided at each bar's close
    const c = rows.map(r => r[4]), n = c.length, pos = Array(n).fill(0);
    if (s === 'bh') return pos.fill(1);
    if (s === 'sma') { const f = TA.sma(c, p.fast), l = TA.sma(c, p.slow); for (let i = 0; i < n; i++) pos[i] = f[i] != null && l[i] != null && f[i] > l[i] ? 1 : 0; }
    if (s === 'macd') { const M = TA.macd(rows); for (let i = 0; i < n; i++) pos[i] = M.hist[i] != null && M.hist[i] > 0 ? 1 : 0; }
    if (s === 'mom') for (let i = p.look; i < n; i++) pos[i] = c[i] > c[i - p.look] ? 1 : 0;
    if (s === 'rsi') { const R = TA.rsi(rows); let h = 0; for (let i = 0; i < n; i++) { if (R[i] != null) { if (!h && R[i] < p.buy) h = 1; else if (h && R[i] > p.sell) h = 0; } pos[i] = h; } }
    if (s === 'brk') { let h = 0; for (let i = Math.max(p.enter, p.exit); i < n; i++) { const hi = Math.max(...c.slice(i - p.enter, i)), lo = Math.min(...c.slice(i - p.exit, i)); if (!h && c[i] > hi) h = 1; else if (h && c[i] < lo) h = 0; pos[i] = h; } }
    if (s === 'mr') { const B = TA.boll(rows, 20, p.k); let h = 0; for (let i = 0; i < n; i++) { if (B.lo[i] != null) { if (!h && c[i] < B.lo[i]) h = 1; else if (h && c[i] >= B.mid[i]) h = 0; } pos[i] = h; } }
    return pos;
  }
  /* Signal at bar i's close is traded at bar i+1 (no look-ahead). Costs per side in basis points. */
  function run(rows, pos, costBp, perYear) {
    const c = rows.map(r => r[4]), n = c.length, r = [0], trades = []; let open = null;
    for (let i = 1; i < n; i++) {
      const held = pos[i - 1], prev = i > 1 ? pos[i - 2] : 0;
      let x = held ? c[i] / c[i - 1] - 1 : 0;
      if (held !== prev) { x -= costBp / 1e4; if (held) open = {in: rows[i - 1][0], px: c[i - 1]}; else if (open) { trades.push({...open, out: rows[i - 1][0], pxo: c[i - 1], ret: c[i - 1] / open.px - 1 - 2 * costBp / 1e4}); open = null; } }
      r.push(x);
    }
    if (open) trades.push({...open, out: rows[n - 1][0] + ' (open)', pxo: c[n - 1], ret: c[n - 1] / open.px - 1 - costBp / 1e4});
    const S = stats(r.slice(1), perYear), wins = trades.filter(t => t.ret > 0), gw = wins.reduce((a, t) => a + t.ret, 0), gl = -trades.filter(t => t.ret <= 0).reduce((a, t) => a + t.ret, 0);
    return {...S, r, trades, win: trades.length ? wins.length / trades.length : null, pf: gl ? gw / gl : null, exposure: mean(pos.slice(0, -1))};
  }
  function grid(s) { const P = STRATS[s].p, keys = Object.keys(P); let G = [{}];
    keys.forEach(k => { const [, a, b, st] = P[k], next = []; G.forEach(g => { for (let v = a; v <= b + 1e-9; v += st) next.push({...g, [k]: +v.toFixed(2)}); }); G = next; });
    return G.filter(g => !(s === 'sma' && g.fast >= g.slow) && !(s === 'rsi' && g.buy >= g.sell)); }

  ROUTES.bt = async arg => {
    const st = store.get('id_bt', {t: 'SPY', s: 'sma', data: 'long', cost: 10, p: {}});
    if (arg) st.t = decodeURIComponent(arg);
    main.innerHTML = `<h1>Strategy backtester</h1><p class="sm mut">Test a trading rule on one stock's own history. Trades happen at the next bar after a signal (no peeking), with costs on every trade. The first 70% of the history is "in-sample", the last 30% is held back as "out-of-sample": if a rule only works in the first part, it was probably luck. Past results do not predict future returns.</p>
     <section class="card"><div class="row" style="flex-wrap:wrap;gap:8px">
      <input id="btt" list="btlist" value="${esc(st.t)}" style="width:160px" aria-label="Ticker"><datalist id="btlist">${D.scr.slice(0, 3000).map(r => `<option value="${esc(r.t)}">${esc(r.n)}</option>`).join('')}</datalist>
      <select id="bts">${Object.entries(STRATS).filter(([k]) => k !== 'bh').map(([k, v]) => `<option value="${k}" ${k === st.s ? 'selected' : ''}>${v.n}</option>`).join('')}</select>
      <select id="btd"><option value="long" ${st.data === 'long' ? 'selected' : ''}>Up to 20 years, weekly bars</option><option value="daily" ${st.data === 'daily' ? 'selected' : ''}>2 years, daily bars</option></select>
      <label class="sm">Cost per trade <input id="btc" type="number" min="0" step="1" value="${st.cost}" style="width:60px"> bp</label></div>
      <div id="btp" class="row" style="flex-wrap:wrap;gap:12px;margin-top:8px"></div>
      <div class="row" style="gap:8px;margin-top:8px"><button class="pri" id="btrun">Run</button><button class="ghost" id="btopt">Optimise on in-sample, then test</button></div></section>
     <div id="btout" style="margin-top:12px"></div>
     <p class="xs mut">Rules based on fundamentals or the site's own score need point-in-time company data across many stocks; those are tested on the Help page (walk-forward, 2014-2026), not here.</p>`;
    const params = () => { const s = $('#bts').value, P = STRATS[s].p; $('#btp').innerHTML = `<span class="xs mut">${esc(STRATS[s].d || '')} Periods are in bars: weeks on weekly data, days on daily data.</span>` + Object.entries(P).map(([k, [def, a, b, stp]]) => `<label class="sm">${k} <input type="number" data-k="${k}" min="${a}" max="${b}" step="${stp}" value="${st.s === s && st.p[k] != null ? st.p[k] : def}" style="width:70px"></label>`).join(''); };
    params(); $('#bts').onchange = params;
    const go = async opt => {
      const t = $('#btt').value.trim().toUpperCase(), s = $('#bts').value, data = $('#btd').value, cost = +$('#btc').value || 0;
      let p = Object.fromEntries([...$$('#btp input')].map(i => [i.dataset.k, +i.value]));
      store.set('id_bt', {t, s, data, cost, p});
      $('#btout').innerHTML = '<div class="card"><p class="mut">Running…</p></div>';
      let d; try { d = await detail(t); } catch { $('#btout').innerHTML = '<div class="card"><p class="mut">No price history for that ticker.</p></div>'; return; }
      let rows = data === 'long' && d.hist?.weekly?.length > 150 ? d.hist.weekly.map(([dt, c]) => [dt, c, c, c, c, 0]) : (d.ohlc || []).filter(r => r[4] != null);
      const weekly = data === 'long' && d.hist?.weekly?.length > 150, perYear = weekly ? 52 : 252;
      if (data === 'long' && !weekly) toast('Long history not available for this stock yet; using 2 years of daily bars');
      if (rows.length < 120) { $('#btout').innerHTML = '<div class="card"><p class="mut">Not enough history to test.</p></div>'; return; }
      const cut = Math.floor(rows.length * .7), rin = rows.slice(0, cut);
      let note = '';
      if (opt && Object.keys(STRATS[s].p).length) {
        const G = grid(s); let best = null;
        G.forEach(g => { const R = run(rin, signals(rin, s, g), cost, perYear); if (R.sharpe != null && (!best || R.sharpe > best.sh)) best = {g, sh: R.sharpe}; });
        if (best) { p = best.g; $$('#btp input').forEach(i => i.value = p[i.dataset.k]); note = `Tried ${G.length} settings on the in-sample part only; the best (Sharpe ${best.sh.toFixed(2)}) is used below. Watch how much it drops out-of-sample: that drop is the overfitting.`; }
      }
      const pos = signals(rows, s, p), R = run(rows, pos, cost, perYear), BH = run(rows, signals(rows, 'bh', {}), cost, perYear);
      const split = (r, a, b) => stats(r.slice(a, b), perYear), RI = split(R.r, 1, cut), RO = split(R.r, cut, R.r.length), BI = split(BH.r, 1, cut), BO = split(BH.r, cut, BH.r.length);
      const eq = r => { let e = 1; return r.map(x => e *= 1 + x); };
      const Pp = v => v == null || !isFinite(v) ? '–' : (v * 100).toFixed(1) + '%', M = v => v == null || !isFinite(v) ? '–' : v.toFixed(2);
      const row = (l, a, f) => `<tr><td>${l}</td>${a.map(x => `<td class="n">${f(x)}</td>`).join('')}</tr>`;
      $('#btout').innerHTML = `<section class="card"><h2>${esc(STRATS[s].n)} on ${esc(t)} <span class="tag">${weekly ? 'weekly' : 'daily'} bars, ${esc(rows[0][0])} to ${esc(rows[rows.length - 1][0])}</span></h2>
        ${note ? `<p class="sm">${esc(note)}</p>` : ''}
        ${svgLine([{v: eq(BH.r), c: 'var(--mut)', w: 1.2}, {v: eq(R.r), c: 'var(--br)', w: 2}], 180)}
        <div class="row between xs mut"><span>Growth of 1: <b style="color:var(--br)">strategy</b> vs <b>buy and hold</b></span><span>out-of-sample starts ${esc(rows[cut][0])}</span></div>
        <div class="scroll"><table class="sm"><thead><tr><th></th><th class="n">Strategy, all</th><th class="n">Buy &amp; hold, all</th><th class="n">Strategy, in-sample</th><th class="n">Strategy, out-of-sample</th><th class="n">Buy &amp; hold, out-of-sample</th></tr></thead><tbody>
         ${row('Total return', [R.total, BH.total, RI.total, RO.total, BO.total], Pp)}${row('CAGR', [R.cagr, BH.cagr, RI.cagr, RO.cagr, BO.cagr], Pp)}
         ${row('Max drawdown', [R.mdd, BH.mdd, RI.mdd, RO.mdd, BO.mdd], Pp)}${row('Volatility', [R.vol, BH.vol, RI.vol, RO.vol, BO.vol], Pp)}
         ${row('Sharpe (rf = 0)', [R.sharpe, BH.sharpe, RI.sharpe, RO.sharpe, BO.sharpe], M)}${row('Sortino', [R.sortino, BH.sortino, RI.sortino, RO.sortino, BO.sortino], M)}</tbody></table></div>
        <div class="kv" style="margin-top:8px"><div><div class="k">Trades</div><div class="val">${R.trades.length}</div></div><div><div class="k">Win rate</div><div class="val">${Pp(R.win)}</div></div><div><div class="k">Profit factor</div><div class="val">${M(R.pf)}</div></div><div><div class="k">Time invested</div><div class="val">${Pp(R.exposure)}</div></div><div><div class="k">Costs</div><div class="val">${cost} bp a side</div></div></div>
        <p class="sm">${RO.sharpe != null && BO.sharpe != null ? RO.sharpe > BO.sharpe + .2 ? 'Out-of-sample the rule beat buying and holding on a risk-adjusted basis. One stock and one period is thin evidence: try others before trusting it.' : RO.sharpe < BO.sharpe - .2 ? 'Out-of-sample the rule did worse than simply holding the stock.' : 'Out-of-sample the rule did about as well as simply holding the stock.' : ''}</p>
        ${R.trades.length ? `<h3>Trades</h3><div class="scroll" style="max-height:320px"><table class="sm"><thead><tr><th>Bought</th><th class="n">at</th><th>Sold</th><th class="n">at</th><th class="n">Return after costs</th></tr></thead><tbody>${R.trades.slice().reverse().map(x => `<tr><td>${esc(x.in)}</td><td class="n">${px(x.px, d.ccy)}</td><td>${esc(x.out)}</td><td class="n">${px(x.pxo, d.ccy)}</td><td class="n ${cls(x.ret)}">${Pp(x.ret)}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
    };
    $('#btrun').onclick = () => go(false); $('#btopt').onclick = () => go(true);
  };
})();

// ================================================================ ML LABORATORY
(() => {
  const G = window.IDK, {$, $$, esc, px, pc, cls, D, ROUTES, main} = G;
  let LABD = null;
  const loadLab = async () => LABD = LABD || await fetch('data/lab.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null);
  const HN = {1: '1 day', 5: '5 days', 20: '20 days (1 month)', 60: '60 days (3 months)', 90: '90 days', 180: '180 days (9 months)'};
  const grade = m => !m ? ['–', 'mut'] : m.ic_t >= 2 && m.ic > 0 ? ['Real but small edge', 'up'] : m.ic > 0 && m.ic_t >= 1 ? ['Weak edge', ''] : ['No reliable edge', 'dn'];
  G.loadLab = loadLab; G.labGrade = grade;
  const P = v => v == null ? '–' : (v * 100).toFixed(1) + '%', N = (v, d = 3) => v == null ? '–' : (+v).toFixed(d);
  ROUTES.lab = async arg => {
    main.innerHTML = '<h1>Forecast model tests</h1><p class="mut">Loading model results…</p>';
    const L = await loadLab();
    if (!L || !L.horizons) { main.innerHTML = '<h1>Forecast model tests</h1><section class="card"><p class="mut">The first multi-horizon test runs with the next weekly retrain. Until then, see the 3-month engine\'s results under <a href="#help=j-bt">Help → Back-tested evidence</a>.</p></section>'; return; }
    const H = Object.keys(L.horizons).sort((a, b) => a - b), sel = arg && L.horizons[arg] ? arg : '60';
    const labels = D.model?.labels || {};
    const m = L.horizons[sel], cal = m.cal || [], imp = (L.importance || {})[sel] || {};
    main.innerHTML = `<p class="xs"><a href="#help@j-bt">← Help: how verdicts work</a></p><h1>Forecast model tests</h1>
     <p class="sm mut">The evidence behind the forecasts on each stock page. You don't need this page to use the site; it is here so anyone can check how well each model really did. One classifier and one return model per forecast horizon, each trained only on data before its test period and scored on ${esc(L.universe)}. Version <b>${esc(L.version)}</b>, last trained ${esc(L.date)}, training data ${esc(L.train_from)} to ${esc(L.train_to)} (${(L.rows || 0).toLocaleString()} stock-weeks), ${L.features.length} inputs. Results are out-of-sample tests, not live trading, and past accuracy does not guarantee future accuracy.</p>
     <section class="card"><h2>Every horizon, tested</h2><div class="scroll"><table class="sm"><thead><tr><th>Horizon</th><th>Verdict</th><th class="n">Rank IC (t)</th><th class="n">Direction right</th><th class="n">AUC</th><th class="n">Brier (base)</th><th class="n">MAE (predict 0)</th><th class="n hs">RMSE (predict 0)</th><th class="n">Top−bottom 20%</th><th class="n hs">Momentum IC</th><th class="n">Live IC (n)</th></tr></thead><tbody>
      ${H.map(h => { const x = L.horizons[h], g = grade(x), lv = (L.live || {})[h]; return `<tr${h === sel ? ' style="font-weight:700"' : ''}><td><a href="#lab=${h}">${esc(HN[h] || h + ' days')}</a></td><td class="${g[1]}">${g[0]}</td><td class="n">${N(x.ic)} (${N(x.ic_t, 1)})</td><td class="n">${P(x.hit)}</td><td class="n">${N(x.auc)}</td><td class="n">${N(x.brier, 4)} (${N(x.brier_base, 4)})</td><td class="n">${P(x.mae)} (${P(x.mae_zero)})</td><td class="n hs">${P(x.rmse)} (${P(x.rmse_zero)})</td><td class="n ${cls(x.spread)}">${P(x.spread)}</td><td class="n hs">${N(x.mom_ic)}</td><td class="n">${lv ? `${N(lv.ic)} (${lv.n_forecasts})${lv.drift ? ' <span class="dn">drift</span>' : ''}` : '<span class="xs mut">collecting</span>'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="xs mut">Rank IC: correlation between the forecast order and the real order of returns (0 = none; 0.03-0.05 is typical of real-world signals). t over 2 = unlikely to be luck. Brier score: lower is better; the number in brackets is always guessing the average, so a model must beat it. MAE/RMSE in brackets: forecasting zero excess return for everyone. Momentum IC: a simple 12-month-return baseline. Live IC: forecasts saved by the site and checked once the horizon has passed; "drift" flags a model whose last 8 live checks averaged below zero.</p></section>
     <div class="grid g2e" style="margin-top:12px">
      <section class="card"><h2>Calibration, ${esc(HN[sel] || sel)}</h2><p class="sm mut" style="margin-top:-4px">Stocks grouped by forecast probability, from least to most likely to beat the median. A well-calibrated model's bars climb from left to right.</p>
       <svg viewBox="0 0 400 170" width="100%">${cal.map((c, i) => { const x = 10 + i * 38, y = v => 150 - (v - .35) / .3 * 140; return `<rect x="${x}" y="${Math.min(y(c.p_real), y(.5))}" width="28" height="${Math.abs(y(c.p_real) - y(.5))}" fill="${c.p_real >= .5 ? 'var(--up)' : 'var(--dn)'}" opacity=".7"/><circle cx="${x + 14}" cy="${y(c.p_pred)}" r="3" fill="var(--br)"/><text x="${x + 14}" y="166" font-size="9" text-anchor="middle" fill="var(--mut)">${c.bin}</text>`; }).join('')}<line x1="0" x2="400" y1="${150 - (.5 - .35) / .3 * 140}" y2="${150 - (.5 - .35) / .3 * 140}" stroke="var(--ln)" stroke-dasharray="3 3"/></svg>
       <p class="xs mut">Bars: share that really beat the median (dashed line = 50%). Dots: the model's own average probability.</p>
       <div class="scroll"><table class="sm"><thead><tr><th>Group</th><th class="n">Forecast</th><th class="n">Really beat</th><th class="n">80% of outcomes between</th></tr></thead><tbody>${cal.map(c => `<tr><td>${c.bin}</td><td class="n">${P(c.p_pred)}</td><td class="n ${c.p_real >= .5 ? 'up' : 'dn'}">${P(c.p_real)}</td><td class="n">${P(c.lo)} to ${P(c.hi)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><h2>What the ${esc(HN[sel] || sel)} model relies on</h2><div class="bars">${Object.entries(imp).map(([k, v]) => `<div class="b"><span class="xs">${esc(labels[k]?.[0] || k)}</span><span class="t"><i style="width:${Math.min(100, v / Math.max(...Object.values(imp)) * 100).toFixed(0)}%;background:var(--br)"></i></span><span class="m xs" style="text-align:right">${(v * 100).toFixed(1)}%</span></div>`).join('') || '<p class="mut sm">Appears after the next update.</p>'}</div>
       <p class="xs mut">Share of the classifier's tree splits per input. Importance is not direction: it says the model uses an input, not whether high values are good.</p></section></div>
     ${(L.versions || []).length ? `<section class="card" style="margin-top:12px"><h2>Model versions</h2><div class="scroll"><table class="sm"><thead><tr><th>Version</th><th>Trained</th>${H.map(h => `<th class="n">IC ${h}d</th>`).join('')}</tr></thead><tbody>${L.versions.slice().reverse().map(v => `<tr><td>${esc(v.version)}</td><td>${esc(v.date)}</td>${H.map(h => `<td class="n">${N(v.ic?.[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}
     <p class="xs mut">The 3-month view on stock pages, in the verdict and in the scanner comes from the main engine (13 models and an honest nested blend), not from the 60-day model above, which is tested here for comparison; see <a href="#help=j-ab">the engine tests</a>. ARIMA-style models were not added for returns: daily stock returns have almost no linear autocorrelation, so they forecast close to zero. GARCH is used where it does work, for volatility: see the price bands on each stock page.</p>`;
  };
})();

// ================================================================ OPPORTUNITY SCANNER, JOURNAL, ALERTS, CALENDAR
(() => {
  const G = window.IDK, {$, $$, esc, px, pc, cls, D, store, ROUTES, main, toast, REG} = G;
  const F = {   // field: [label, unit, how to show]
    sc: ['Overall score', '/100'], fv: ['Value score', '/100'], fq: ['Quality score', '/100'], fg: ['Growth score', '/100'], fs: ['Piotroski F-score', '/9'],
    pe: ['P/E', '×'], fpe: ['Forward P/E', '×'], pb: ['Price/book', '×'], ps: ['Price/sales', '×'], evx: ['EV/EBITDA', '×'], dy: ['Dividend yield', '%'],
    m1: ['1-month return', '%'], m3: ['3-month return', '%'], y1: ['1-year return', '%'], rsi: ['RSI (14)', ''], vr: ['Volume vs normal', '×'],
    vol: ['Volatility', '%'], beta: ['Beta', ''], em: ['Earnings momentum', '/100'], an: ['Analyst view', '/100'], ns: ['News tone', '/100'],
    p60: ['Engine chance to beat (3M)', ''], up: ['Analyst upside', '%'], short: ['Short interest', '%'], mcb: ['Market cap (US$ bn)', 'bn'],
  };
  const val = (r, k) => k === 'mcb' ? (r.mc != null ? r.mc / 1e9 / (G.fx(r.ccy) || 1) : null) : k === 'p60' ? (r.p60 != null ? r.p60 * 100 : null) : r[k];
  const PRE = {
    value: {n: 'Value investing', d: 'Cheap on earnings and book value, still paying out.', c: [['pe', '>=', 0.1], ['pe', '<=', 15], ['pb', '<=', 2], ['fq', '>=', 40]], sort: 'fv'},
    growth: {n: 'Growth investing', d: 'Fast-growing sales and earnings, with the price confirming.', c: [['fg', '>=', 70], ['y1', '>=', 0]], sort: 'fg'},
    dividend: {n: 'Dividend investing', d: 'High yield from financially healthy companies with calmer prices.', c: [['dy', '>=', 4], ['dy', '<=', 12], ['fs', '>=', 5], ['vol', '<=', 35]], sort: 'dy'},
    momentum: {n: 'Momentum investing', d: 'Strong 1-year and 3-month returns, above the 200-day average, not yet overheated.', c: [['y1', '>=', 20], ['m3', '>=', 0], ['rsi', '<=', 78]], sort: 'y1', above200: true},
    quality: {n: 'Quality investing', d: 'Profitable, financially strong companies with steadier prices.', c: [['fq', '>=', 75], ['fs', '>=', 7], ['beta', '<=', 1.3]], sort: 'fq'},
    contrarian: {n: 'Contrarian investing', d: 'Decent companies that have been sold hard and look oversold.', c: [['y1', '<=', -20], ['rsi', '<=', 40], ['fq', '>=', 50]], sort: 'fq'},
    volume: {n: 'Unusual trading volume', d: 'Trading at least twice its normal volume today.', c: [['vr', '>=', 2], ['mcb', '>=', 0.3]], sort: 'vr'},
    reversal: {n: 'Possible trend reversals', d: 'Back above the 50-day average while still below the 200-day one, with improving momentum.', c: [['m1', '>=', 0], ['rsi', '>=', 45], ['rsi', '<=', 65]], sort: 'm1', rev: true},
    lowdebt: {n: 'Strong and cheap', d: 'High quality and value scores together.', c: [['fq', '>=', 65], ['fv', '>=', 65]], sort: 'sc'},
  };
  const okRow = (r, s) => r.cls === 'Stock' && (s.reg === 'All' || r.r === s.reg) && (!s.above200 || (r.px > r.s200)) && (!s.rev || (r.px > r.s50 && r.s50 < r.s200)) &&
    s.c.every(([k, op, v]) => { const x = val(r, k); return x != null && (op === '>=' ? x >= v : x <= v); });
  // which of the strategy scans a stock passes right now (shown on stock pages, Compare and in the chatbot)
  G.scansOf = r => r && r.cls === 'Stock' ? Object.entries(PRE).filter(([, p]) => okRow(r, {...p, reg: 'All'})).map(([k, p]) => ({k, n: p.n.replace(' investing', ''), d: p.d})) : [];
  G.SCANS = PRE;
  const show = (k, x) => x == null ? '–' : F[k][1] === '%' ? x.toFixed(1) + '%' : F[k][1] === 'bn' ? x.toFixed(1) + 'bn' : (+x).toFixed(F[k][1] === '×' || k === 'beta' ? 1 : 0);
  ROUTES.scan = arg => {
    const saved = store.get('id_scans', []) || [];
    let s = JSON.parse(JSON.stringify(arg && PRE[arg] ? {...PRE[arg], key: arg} : arg && saved.find(x => x.id === arg) || {...PRE.value, key: 'value'}));
    s.reg = s.reg || 'All';
    let shown = 50;
    const render = () => {
      const sg = ['pe', 'fpe', 'pb', 'ps', 'evx', 'vol', 'beta', 'short', 'rsi'].includes(s.sort) ? -1 : 1, R = D.scr.filter(r => okRow(r, s) && G.prefOK(r)).sort((a, b) => { const x = val(a, s.sort), y = val(b, s.sort); return x == null ? 1 : y == null ? -1 : sg * (y - x); });
      main.innerHTML = `<h1>Opportunity scanner</h1><p class="sm mut">Pick a strategy or build your own rules. Every result lists exactly which rules it meets. A match is a starting point for research, not a buy signal.</p>
       <div class="chips wrap">${!s.key && !s.id ? '<button aria-pressed="true">Your own rules</button>' : ''}${Object.entries(PRE).map(([k, p]) => `<a href="#scan=${k}"><button aria-pressed="${s.key === k}">${esc(p.n)}</button></a>`).join('')}${saved.map(x => `<a href="#scan=${esc(x.id)}"><button aria-pressed="${s.id === x.id}">★ ${esc(x.n)}</button></a>`).join('')}</div>
       <section class="card" style="margin-top:10px"><p class="sm"><b>${esc(!s.key && !s.id ? 'Your own rules' : s.n)}</b>: ${esc(!s.key && !s.id ? 'Edited from ' + s.n + '. Save it to keep it.' : s.d || 'Your own rules.')}</p>
        <div id="crit">${s.c.map(([k, op, v], i) => `<div class="row" style="gap:6px;margin:4px 0"><select data-i="${i}" data-f="k">${Object.entries(F).map(([f, [l]]) => `<option value="${f}" ${f === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><select data-i="${i}" data-f="op"><option ${op === '>=' ? 'selected' : ''}>&gt;=</option><option ${op === '<=' ? 'selected' : ''}>&lt;=</option></select><input data-i="${i}" data-f="v" type="number" step="any" value="${v}" style="width:90px"><button class="ghost xs" data-rm="${i}">✕</button></div>`).join('')}</div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><button class="ghost" id="sadd">+ Rule</button>
         <select id="sreg"><option value="All">All markets</option>${Object.entries(REG).map(([k, n]) => `<option value="${k}" ${s.reg === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
         <label class="sm">Sort by <select id="ssort">${Object.entries(F).map(([f, [l]]) => `<option value="${f}" ${f === s.sort ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
         <button class="ghost" id="ssave">Save as…</button>${s.id ? '<button class="ghost" id="sdel">Delete saved</button>' : ''}<button class="ghost" id="scsv">Export CSV</button></div></section>
       <section class="card" style="margin-top:10px"><h2>${R.length} match${R.length === 1 ? '' : 'es'}</h2>${R.length ? `<p class="xs mut" style="margin:-4px 0 6px">Tap any stock to open it. Under each name: the values that meet your rules.</p><div class="scanlist">${R.slice(0, shown).map(r => `<a class="quote scanq" href="#s-${esc(r.t)}"><span style="display:flex;gap:10px;align-items:center;min-width:0">${G.logo(r.n, r.web, 34, r.t)}<span style="min-width:0"><div class="nm">${esc(r.n)}</div><div class="sub">${esc(r.t)} · ${esc(REG[r.r] || r.r)} · ${esc(r.sec || '')}</div><div class="why">${[...new Set(s.c.map(([k]) => k))].map(k => `<span>${esc(F[k][0])} <b>${show(k, val(r, k))}</b></span>`).join('')}${s.above200 ? '<span>above 200-day avg</span>' : ''}${s.rev ? '<span>above 50-day, below 200-day</span>' : ''}</div></span></span><span class="spk">${window.Charts ? Charts.spark(r.sp) : ''}</span><span class="px">${px(r.px, r.ccy)}<div class="${cls(r.d1)} xs">${pc(r.d1, 2)}</div></span><span style="text-align:right">${G.pill(r.rt)}<div class="xs mut m">${r.sc ?? '–'}</div></span></a>`).join('')}</div>
        ${R.length > shown ? `<button class="ghost" id="smore" style="margin-top:8px;width:100%">Show 50 more (${R.length - shown} left)</button>` : ''}` : '<p class="mut">No stock meets every rule right now. That is a valid answer: loosen a rule or try another market.</p>'}</section>`;
      if ($('#smore')) $('#smore').onclick = () => { shown += 50; render(); };
      $('#crit').onchange = e => { const i = +e.target.dataset.i, f = e.target.dataset.f; if (isNaN(i)) return; const c = s.c[i]; if (f === 'k') c[0] = e.target.value; if (f === 'op') c[1] = e.target.value; if (f === 'v') c[2] = +e.target.value; s.key = null; render(); };
      $('#crit').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { s.c.splice(+b.dataset.rm, 1); s.key = null; render(); } };
      $('#sadd').onclick = () => { s.c.push(['sc', '>=', 60]); s.key = null; render(); };
      $('#sreg').onchange = e => { s.reg = e.target.value; render(); }; $('#ssort').onchange = e => { s.sort = e.target.value; render(); };
      $('#ssave').onclick = () => { const n = prompt('Name this scan', s.id ? s.n : 'My scan'); if (!n) return; const L = (store.get('id_scans', []) || []).filter(x => x.id !== s.id);
        s.id = s.id || Math.random().toString(36).slice(2, 9); s.n = n.slice(0, 40); L.push({id: s.id, n: s.n, d: s.d, c: s.c, sort: s.sort, reg: s.reg, above200: s.above200, rev: s.rev}); store.set('id_scans', L.slice(-20)); toast('Scan saved'); location.hash = 'scan=' + s.id; };
      if ($('#sdel')) $('#sdel').onclick = () => { store.set('id_scans', (store.get('id_scans', []) || []).filter(x => x.id !== s.id)); location.hash = 'scan'; };
      $('#scsv').onclick = () => { const cols = ['t', 'n', 'r', 'sc', 'rt', ...new Set(s.c.map(c => c[0]))]; const rows = [cols, ...R.map(r => cols.map(k => k in F ? val(r, k) ?? '' : `"${String(r[k] ?? '').replace(/"/g, "'")}"`))];
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(x => x.join(',')).join('\n')], {type: 'text/csv'})); a.download = 'scan.csv'; a.click(); };
    };
    render();
  };

  // ---- research journal and thesis tracker
  ROUTES.journal = () => {
    const J = store.get('id_journal', []) || [];
    const today = new Date().toISOString().slice(0, 10);
    main.innerHTML = `<h1>Research journal</h1><p class="sm mut">Write down why you are interested in a stock, what would prove you right or wrong, and when to check again. The site tracks the price since your entry. ${window.ACCT?.stage === 'in' ? 'Saved to your account.' : 'Saved on this device; sign in to keep it in your account.'}</p>
     <section class="card"><h2>New entry</h2><div class="grid g2e"><input id="jt" list="jlist" placeholder="Ticker"><datalist id="jlist">${D.scr.slice(0, 3000).map(r => `<option value="${esc(r.t)}">${esc(r.n)}</option>`).join('')}</datalist>
      <label class="sm">Review on <input id="jr" type="date"></label></div>
      <textarea id="jth" rows="3" placeholder="My thesis: why this could do well (or badly)" style="width:100%;margin-top:6px"></textarea>
      <div class="grid g2e"><input id="jok" placeholder="I'm right if… (e.g. margins recover above 20%)"><input id="jno" placeholder="I'm wrong if… (e.g. price closes below 50)"></div>
      <button class="pri" id="jadd" style="margin-top:6px">Save entry</button></section>
     ${J.length ? J.slice().reverse().map(x => { const r = G.BY[x.t] || {}, ch = r.px && x.px ? (r.px / x.px - 1) * 100 : null, due = x.review && x.review <= today && x.status === 'Open';
      return `<section class="card jcard" style="margin-top:10px"><div class="row between"><span><a href="#s=${encodeURIComponent(x.t)}"><b>${esc(x.t)}</b></a> <span class="xs mut">${esc(r.n || '')} · written ${esc(x.date)} at ${px(x.px, r.ccy)}</span></span>
        <span>${ch != null ? `<b class="${cls(ch)}">${pc(ch)}</b> since` : ''} ${due ? '<span class="tag" style="background:var(--dn);color:#fff">review due</span>' : x.review ? `<span class="xs mut">review ${esc(x.review)}</span>` : ''}</span></div>
        <p class="sm">${esc(x.thesis)}</p>${x.ok ? `<p class="xs"><b class="up">Right if:</b> ${esc(x.ok)}</p>` : ''}${x.no ? `<p class="xs"><b class="dn">Wrong if:</b> ${esc(x.no)}</p>` : ''}
        <p class="xs mut">Site verdict then: ${esc(x.rt || '–')} (${x.sc ?? '–'}) · now: ${esc(r.rt || '–')} (${r.sc ?? '–'})</p>
        <div class="row" style="gap:6px"><select data-st="${esc(x.id)}">${['Open', 'Right', 'Wrong', 'Closed'].map(o => `<option ${o === x.status ? 'selected' : ''}>${o}</option>`).join('')}</select><button class="ghost xs" data-jdel="${esc(x.id)}">Delete</button></div></section>`; }).join('') : '<section class="card" style="margin-top:10px"><p class="mut">No entries yet.</p></section>'}`;
    $('#jadd').onclick = () => { const t = $('#jt').value.trim().toUpperCase(), r = G.BY[t]; if (!r) return toast('Pick a ticker from the list'); const th = $('#jth').value.trim(); if (!th) return toast('Write your thesis');
      store.set('id_journal', [...J, {id: Math.random().toString(36).slice(2, 9), t, date: today, px: r.px, rt: r.rt, sc: r.sc, thesis: th.slice(0, 2000), ok: $('#jok').value.slice(0, 300), no: $('#jno').value.slice(0, 300), review: $('#jr').value, status: 'Open'}].slice(-300)); ROUTES.journal(); };
    $$('[data-st]').forEach(s => s.onchange = () => { store.set('id_journal', J.map(x => x.id === s.dataset.st ? {...x, status: s.value} : x)); });
    $$('[data-jdel]').forEach(b => b.onclick = () => { if (confirm('Delete this entry?')) { store.set('id_journal', J.filter(x => x.id !== b.dataset.jdel)); ROUTES.journal(); } });
  };

  // ---- price and verdict alerts (checked whenever the site has fresh prices)
  const checkAlerts = () => {
    const A = store.get('id_alerts', []) || []; let changed = false;
    A.forEach(a => { if (a.fired) return; const r = G.BY[a.t]; if (!r) return;
      const hit = a.type === 'above' ? r.px >= a.v : a.type === 'below' ? r.px <= a.v : a.type === 'rating' ? r.rt !== a.v : false;
      if (hit) { a.fired = new Date().toISOString().slice(0, 16).replace('T', ' '); a.seen = a.type === 'rating' ? r.rt : r.px; changed = true;
        toast(a.type === 'rating' ? `${a.t} verdict changed: ${a.v} → ${r.rt}` : `${a.t} is ${a.type} ${a.v} (now ${r.px})`); } });
    if (changed) store.set('id_alerts', A);
  };
  G.checkAlerts = checkAlerts; setInterval(checkAlerts, 60000); setTimeout(checkAlerts, 5000);
  ROUTES.alerts = () => {
    const A = store.get('id_alerts', []) || [];
    main.innerHTML = `<h1>Alerts</h1><p class="sm mut">Checked while the site is open: prices refresh every 15 seconds in market hours, verdicts twice a day. Turn on phone notifications below to get them even when the app is closed. Email alerts are not set up yet.</p>
     <section class="card"><div class="row" style="gap:6px;flex-wrap:wrap"><input id="at" list="alist" placeholder="Ticker" style="width:140px"><datalist id="alist">${D.scr.slice(0, 3000).map(r => `<option value="${esc(r.t)}">${esc(r.n)}</option>`).join('')}</datalist>
      <select id="aty"><option value="above">Price rises to</option><option value="below">Price falls to</option><option value="rating">Verdict changes</option></select><input id="av" type="number" step="any" placeholder="Price" style="width:110px"><button class="pri" id="aadd">Add alert</button></div></section>
     <section class="card" style="margin-top:10px">${A.length ? `<table class="sm"><thead><tr><th>Stock</th><th>Alert</th><th class="n">Now</th><th>Status</th><th></th></tr></thead><tbody>${A.map((a, i) => { const r = G.BY[a.t] || {}; return `<tr><td><a href="#s=${encodeURIComponent(a.t)}">${esc(a.t)}</a></td><td>${a.type === 'rating' ? `verdict changes from ${esc(a.v)}` : `price ${a.type} ${px(a.v, r.ccy)}`}</td><td class="n">${a.type === 'rating' ? esc(r.rt || '–') : px(r.px, r.ccy)}</td><td>${a.fired ? `<b class="up">Triggered</b> <span class="xs mut">${esc(a.fired)}</span>` : 'Waiting'}</td><td><button class="ghost xs" data-adel="${i}">Delete</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="mut">No alerts yet.</p>'}</section>`;
    $('#aty').onchange = e => $('#av').hidden = e.target.value === 'rating';
    $('#aadd').onclick = () => { const t = $('#at').value.trim().toUpperCase(), r = G.BY[t], ty = $('#aty').value, v = ty === 'rating' ? r?.rt : +$('#av').value;
      if (!r) return toast('Pick a ticker from the list'); if (ty !== 'rating' && !(v > 0)) return toast('Enter a price');
      store.set('id_alerts', [...A, {t, type: ty, v, created: new Date().toISOString().slice(0, 10)}].slice(-100)); ROUTES.alerts(); };
    $$('[data-adel]').forEach(b => b.onclick = () => { A.splice(+b.dataset.adel, 1); store.set('id_alerts', A); ROUTES.alerts(); });
  };

  // ---- earnings calendar (next 3 weeks) and the latest economic releases
  ROUTES.calendar = async () => {
    const mine = new Set([...(store.get('id_watch', []) || []), ...((store.get('id_hold', {}) || {}).tx || []).map(x => x.t)]);
    const E = D.scr.filter(r => r.ed).sort((a, b) => a.ed.localeCompare(b.ed) || (b.mc || 0) - (a.mc || 0));
    const by = {}; E.forEach(r => (by[r.ed] = by[r.ed] || []).push(r));
    let M = null; try { M = await fetch('data/macro.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null); } catch {}
    main.innerHTML = `<h1>Calendar</h1>
     <section class="card"><h2>Earnings in the next 3 weeks</h2><p class="sm mut" style="margin-top:-4px">Dates from Yahoo Finance; companies sometimes move them. ★ = on your watchlist or in your portfolio. ${E.length} companies.</p>
      ${Object.entries(by).map(([dte, L]) => `<h3>${esc(new Date(dte + 'T00:00').toDateString())}</h3><div class="chips wrap">${L.slice(0, 40).map(r => `<a href="#s=${encodeURIComponent(r.t)}"><button${mine.has(r.t) ? ' aria-pressed="true"' : ''}>${mine.has(r.t) ? '★ ' : ''}${esc(r.t)} <span class="xs mut">${esc((r.n || '').slice(0, 22))}</span></button></a>`).join('')}${L.length > 40 ? `<span class="xs mut">+${L.length - 40} more</span>` : ''}</div>`).join('') || '<p class="mut">No dates in the next 3 weeks.</p>'}</section>
     ${M ? `<section class="card" style="margin-top:12px"><h2>Latest economic releases</h2><div class="scroll"><table class="sm"><thead><tr><th>Indicator</th><th class="n">Latest</th><th>Period</th><th>Source</th></tr></thead><tbody>${(M.series || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(s => `<tr><td>${esc(s.region)} ${esc(s.name)}</td><td class="n">${s.last}${s.unit.startsWith('%') ? '%' : ''}</td><td>${esc(s.date.slice(0, 7))}</td><td><a href="${G.url ? G.url(s.url) : '#'}" target="_blank" rel="noopener">${esc(s.source)}</a></td></tr>`).join('')}</tbody></table></div>
      <p class="xs mut">Upcoming release dates are not included yet: the free official sources publish their schedules in formats the site cannot read reliably, so none are guessed.</p></section>` : ''}`;
  };
})();


// ================================================================ MY DESK: one page for everything you track
(() => {
  const G = window.IDK, {$, esc, px, pc, cls, store, ROUTES, main, D} = G;
  ROUTES.desk = () => {
    const H = store.get('id_hold', null) || {tx: [], cash: []}, J = store.get('id_journal', []) || [], A = store.get('id_alerts', []) || [], S = store.get('id_scans', []) || [], W = store.get('id_watch', []) || [];
    const held = {}; (H.tx || []).forEach(x => held[x.t] = (held[x.t] || 0) + (x.side === 'buy' ? +x.qty : -x.qty));
    const open = Object.entries(held).filter(([, q]) => q > 1e-9), today = new Date().toISOString().slice(0, 10);
    const due = J.filter(x => x.status === 'Open' && x.review && x.review <= today), fired = A.filter(a => a.fired);
    const card = (h, title, body, cta) => `<a class="hcard" href="${h}" style="display:block;text-decoration:none;color:inherit"><section class="card"><h2>${title}</h2>${body}<p class="xs" style="margin-top:8px;color:var(--br)">${cta} ›</p></section></a>`;
    main.innerHTML = `<h1>My desk</h1><p class="sm mut">Everything you track, in one place. ${window.ACCT?.stage === 'in' ? 'Saved to your account.' : 'Saved on this device; sign in to keep it in your account.'}</p>
     <div class="grid g2e">
      ${card('#pf', 'My real portfolio', open.length ? `<p class="sm">${open.length} holding${open.length > 1 ? 's' : ''}: ${open.slice(0, 6).map(([t]) => esc(t)).join(', ')}${open.length > 6 ? '…' : ''}</p>` : '<p class="sm mut">Add what you really own to see profit and loss and risk.</p>', 'Open portfolio and risk')}
      ${card('#journal', 'Research journal', J.length ? `<p class="sm">${J.filter(x => x.status === 'Open').length} open theses${due.length ? `, <b class="dn">${due.length} due for review</b>` : ''}.</p>` : '<p class="sm mut">Write down why you like a stock and when to check again.</p>', 'Open journal')}
      ${card('#alerts', 'Alerts', A.length ? `<p class="sm">${A.length - fired.length} waiting${fired.length ? `, <b class="up">${fired.length} triggered</b>` : ''}.</p>` : '<p class="sm mut">Get told when a price is hit or a verdict changes.</p>', 'Open alerts')}
      ${card('#scan', 'Saved scans', S.length ? `<p class="sm">${S.map(s => esc(s.n)).join(', ')}</p>` : '<p class="sm mut">Save your own screening rules in the opportunity scanner.</p>', 'Open scanner')}
      ${card('#me', 'Preferences and avoid list', '<p class="sm mut">Your investor type, markets and the things you never want to see.</p>', 'Open preferences')}
      ${card('#sim', 'Practice portfolio', '<p class="sm mut">US$1M of paper money and your autopilot.</p>', 'Open simulator')}</div>
     ${W.length ? `<section class="card" style="margin-top:12px"><h2>Watchlist</h2><div class="scroll"><table class="sm"><tbody>${W.map(t => G.BY[t]).filter(Boolean).map(r => `<tr><td><a href="#s=${encodeURIComponent(r.t)}">${esc(r.t)}</a> <span class="xs mut">${esc(r.n)}</span></td><td class="n">${px(r.px, r.ccy)}</td><td class="n ${cls(r.d1)}">${pc(r.d1, 2)}</td><td>${esc(r.rt || '')}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  };
})();

// ================================================================ HOLDING REVIEW: buy more / hold / trim / sell, with the evidence
(() => {
  const G = window.IDK, {$, esc, px, pc, cls, D} = G;
  const RV = {'Strong Buy': 2, 'Buy': 1, 'Hold': 0, 'Sell': -1, 'Strong Sell': -2};
  function decide(h, d, capPct) {
    const r = G.BY[h.t] || {}, rows = (d.ohlc || []).filter(x => x[4] != null), T = window.TA && rows.length >= 60 ? TA.reading(rows) : null;
    let vmid = null; try { const I = window.VAL ? VAL.inputs(d, D) : null; if (I?.ok) vmid = VAL.med(VAL.ranges(d, D, I.inp, I.meta).list.filter(x => x.name !== 'Analyst targets').map(x => x.base)); } catch {}
    const ev = [], add = (v, txt) => ev.push({v, txt});
    const rt = d.rt || r.rt; if (rt in RV) add(RV[rt], `The site's verdict is ${rt} (score ${d.sc ?? r.sc}/100, versus other stocks in its market).`);
    const c3 = d.calib?.beat_median; if (c3 != null) add(c3 >= .55 ? 1 : c3 <= .45 ? -1 : 0, `3-month engine: ${(c3 * 100).toFixed(0)}% chance to beat the median stock${c3 >= .55 ? ', better than most' : c3 <= .45 ? ', worse than most' : ', close to a coin flip'}.`);
    const c9 = d.lab?.['180']?.p_cal; if (c9 != null && Math.abs(c9 - .5) >= .03) add(c9 > .5 ? .5 : -.5, `9-month model: ${(c9 * 100).toFixed(0)}% chance to beat the median stock.`);
    if (vmid && d.px) { const g = vmid / d.px - 1; add(g >= .2 ? 1 : g <= -.3 ? -1 : 0, `Valuation models' middle is ${px(vmid, d.ccy)}, ${pc(g * 100, 0)} vs the price${g >= .2 ? ': looks undervalued' : g <= -.3 ? ': looks expensive' : ''}.`); }
    if (T) add(T.score >= 65 ? .5 : T.score <= 35 ? -.5 : 0, `Chart reads ${T.label.toLowerCase()} (${T.up} bullish, ${T.dn} bearish signals).`);
    if (d.up != null) add(d.up >= 15 ? .5 : d.up <= -5 ? -.5 : 0, `Analysts' average target is ${pc(d.up, 0)} from here${d.na ? ` (${d.na} analysts)` : ''}.`);
    if (d.ns != null && d.nc) add(d.ns >= 65 ? .5 : d.ns <= 35 ? -.5 : 0, `Recent news tone ${d.ns}/100 from ${d.nc} stories${d.ns >= 65 ? ', mostly positive' : d.ns <= 35 ? ', mostly negative' : ''}.`);
    const S = ev.reduce((s, x) => s + x.v, 0), w = h.w * 100, vol = d.vol ?? r.vol ?? 0;
    let act = S >= 2 ? 'Buy more' : S >= .5 ? 'Hold' : S > -1.5 ? 'Hold, watch closely' : 'Sell';
    if (rt && RV[rt] <= -1 && S < 0) act = 'Sell';
    const notes = [];
    if (w > capPct) { if (act === 'Buy more' || act === 'Hold') act = 'Hold, don\'t add'; else if (act !== 'Sell') act = 'Trim'; notes.push(`It is ${w.toFixed(0)}% of your portfolio, above the ${capPct}% you'd normally want in one stock. Adding raises your risk; trimming spreads it.`); }
    if (vol > 45 && w > 10 && act !== 'Sell') { act = act === 'Buy more' ? 'Hold, don\'t add' : act === 'Hold' ? 'Trim' : act; notes.push(`Very volatile (${vol}% a year) and ${w.toFixed(0)}% of the portfolio: a bad month could hurt a lot.`); }
    if (h.pnlp != null) {
      if (h.pnlp >= 50 && S < 1) notes.push(`You're up ${pc(h.pnlp, 0)} and the evidence has cooled: taking some profit locks part of it in.`);
      if (h.pnlp <= -25 && S < 0) notes.push(`You're down ${pc(h.pnlp, 0)} and the evidence is negative: the price you paid doesn't change the outlook, so waiting to "get back to even" is not a reason to hold.`);
      if (h.pnlp <= -25 && S >= 1) notes.push(`You're down ${pc(h.pnlp, 0)}, but the evidence is still positive. Adding would lower your average cost; only do it within your position limit.`);
    }
    const lv = T && window.TA ? TA.levels(rows) : null, up = [], dd = x => Math.round((Date.parse(x) - Date.now()) / 864e5);
    if (d.ed) { const n = dd(d.ed); if (n >= 0) { up.push(`Earnings on ${d.ed} (${n} day${n === 1 ? '' : 's'} away). Results often move the price sharply${act === 'Buy more' && n <= 14 ? '; consider waiting for them before adding' : ''}.`); } }
    const exd = d.info?.exDividendDate; if (exd) { const t = new Date(exd * 1000).toISOString().slice(0, 10), n = dd(t); if (n >= 0 && n <= 60) up.push(`Ex-dividend date ${t}: own it before then to get the next dividend.`); }
    (d.news || []).slice(0, 2).forEach(n => up.push(`Recent news (${(n.ts || '').slice(0, 10)}, ${n.src || ''}): ${n.title}${n.sent != null ? ` · tone ${n.sent > .1 ? 'positive' : n.sent < -.1 ? 'negative' : 'neutral'}` : ''}`));
    const gb = d.hist?.garch; if (gb) up.push(`Expected swing over the next 20 trading days: about ±${(gb.sigma * 100).toFixed(1)}% (80% range ${px(d.px * (1 + gb.lo), d.ccy)} to ${px(d.px * (1 + gb.hi), d.ccy)}).`);
    const plan = [];
    if (lv?.support?.[0]) plan.push(`Review the position if it closes below ${px(lv.support[0].px, d.ccy)} (nearest support, where buyers stepped in before).`);
    if (lv?.resistance?.[0]) plan.push(`First resistance at ${px(lv.resistance[0].px, d.ccy)}: rallies have stalled there before.`);
    if (act === 'Trim' && w > capPct) plan.push(`Trimming to about ${capPct}% would mean selling roughly ${((w - capPct) / w * 100).toFixed(0)}% of the position.`);
    const pos = ev.filter(x => x.v > 0).length, neg = ev.filter(x => x.v < 0).length;
    const conf = pos + neg ? Math.round(Math.max(pos, neg) / (pos + neg) * 100) : 0;
    return {act, S, ev, notes, up, plan, conf, agree: `${pos} of ${ev.length} signals favour it, ${neg} against`};
  }
  const tone = a => /Buy more/.test(a) ? 'up' : /Sell|Trim/.test(a) ? 'dn' : '';
  G.decideHolding = decide;
  G.reviewHoldings = async (list, el, capPct = 20) => {
    if (!el || !list.length) return;
    el.innerHTML = '<p class="mut sm">Reviewing each holding…</p>';
    const ds = await Promise.all(list.map(h => G.detail(h.t).catch(() => null)));
    const R = list.map((h, i) => ds[i] ? {h, d: ds[i], x: decide(h, ds[i], capPct)} : null).filter(Boolean);
    el.innerHTML = `<p class="xs mut" style="margin:-4px 0 8px">For each holding: buy more, hold, trim or sell, with the evidence for and against. Fixed rules applied to the site's latest data (${esc(D.meta?.asof || '')}); not financial advice. News can't be predicted, so "coming up" lists scheduled events and the latest stories.</p>
     ${R.map(({h, d, x}) => `<details class="rv"${R.length <= 3 ? ' open' : ''}><summary><span class="row between" style="flex-wrap:nowrap;gap:8px;width:100%"><span style="display:flex;gap:10px;align-items:center;min-width:0">${G.logo(d.n, d.web, 30, d.t)}<span style="min-width:0"><b>${esc(d.n)}</b><div class="xs mut">${esc(h.t)} · ${(h.w * 100).toFixed(1)}% of portfolio${h.pnlp != null ? ` · <span class="${cls(h.pnlp)}">${pc(h.pnlp, 1)}</span>` : ''}</div></span></span>
       <span style="text-align:right;white-space:nowrap"><b class="${tone(x.act)}" style="font-size:1.05rem">${esc(x.act)}</b><div class="xs mut">${esc(x.agree)}</div></span></span></summary>
       <div class="grid g2e" style="margin-top:8px"><div><h3>Why</h3><ul class="sm" style="padding-left:18px;margin:4px 0">${x.ev.map(e => `<li><span class="${e.v > 0 ? 'up' : e.v < 0 ? 'dn' : 'mut'}">${e.v > 0 ? '▲' : e.v < 0 ? '▼' : '●'}</span> ${esc(e.txt)}</li>`).join('')}${x.notes.map(n => `<li><b>!</b> ${esc(n)}</li>`).join('')}</ul></div>
        <div><h3>Coming up</h3><ul class="sm" style="padding-left:18px;margin:4px 0">${x.up.map(u => `<li>${esc(u)}</li>`).join('') || '<li class="mut">No scheduled events found.</li>'}</ul>
         ${x.plan.length ? `<h3>Levels to watch</h3><ul class="sm" style="padding-left:18px;margin:4px 0">${x.plan.map(u => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}<a class="xs" href="#s-${esc(h.t)}">Full analysis of ${esc(d.n)} ›</a></div></div></details>`).join('')}`;
  };
})();

// ================================================================ OPPORTUNITY RADAR
(() => {
  const G = window.IDK, {$, $$, esc, px, pc, cls, D, store, ROUTES, main, REG} = G;
  const CATS = [
    ['best', 'Best overall', 'Good business and attractive price together, adjusted for risk.', '6-12 months'],
    ['value', 'Undervalued', 'Cheapest against peers on earnings, cash flow and book value, with decent quality.', '6-24 months'],
    ['quality', 'Quality companies', 'The strongest businesses: profitable, growing, financially healthy.', '1-3 years'],
    ['growth', 'Growth', 'Sales and earnings growing fastest, with earnings estimates rising.', '1-3 years'],
    ['dividend', 'Dividends', 'High, well-covered income from healthy companies.', 'income, 1+ years'],
    ['momentum', 'Momentum', 'Strong 12-month trend above the 200-day average, models still positive.', '1-6 months'],
    ['lowrisk', 'Lower risk', 'Calm, steady quality companies that fall less in bad markets.', '1+ years']];
  const riskOf = v => v == null ? '–' : v < 20 ? 'Low' : v < 35 ? 'Medium' : v < 55 ? 'High' : 'Very high';
  function pool(reg) {
    return (D.scr || []).filter(r => ['Stock', 'REIT'].includes(r.cls) && !/\b(fund|etf|etn|portfolio)\b/i.test(r.n || '') && (reg === 'All' || r.r === reg) && r.px && r.mc >= 3e8 * (G.fx(r.ccy) || 1) && (r.dv ?? 0) >= 1e6 && r.fq != null && r.fv != null && r.ml != null && !/Sell/.test(r.rt || ''))
      .map(r => ({r, s: G.twoScores(r)})).filter(x => x.s?.bq && x.s?.ia);
  }
  const RANK = {
    best: x => (x.s.bq.v + x.s.ia.v) / 2 - Math.max(0, (x.r.vol || 0) - 45) * .5,
    value: x => x.r.fv >= 65 && x.s.bq.v >= 45 ? x.r.fv * .6 + x.s.ia.v * .4 : null,
    quality: x => x.s.bq.v >= 60 ? x.s.bq.v * .7 + x.s.ia.v * .3 : null,
    growth: x => x.r.fg >= 65 ? x.r.fg * .5 + (x.r.em ?? 50) * .3 + x.s.ia.v * .2 : null,
    dividend: x => x.r.dy >= 3 && x.r.dy <= 12 && (x.r.fs ?? 0) >= 5 ? x.r.dy * 4 + x.s.bq.v * .5 + (x.r.st ?? 50) * .2 : null,
    momentum: x => (x.r.y1 ?? 0) >= 15 && x.r.px > x.r.s200 && (x.r.rsi ?? 50) < 78 ? (x.r.y1 > 150 ? 150 : x.r.y1) * .2 + x.r.ml * .5 + x.s.ia.v * .3 : null,
    lowrisk: x => (x.r.vol ?? 99) < 25 && x.s.bq.v >= 55 ? (x.r.st ?? 50) * .5 + x.s.bq.v * .3 + x.s.ia.v * .2 : null,
  };
  ROUTES.radar = async arg => {
    const [cat0, reg0] = (arg || 'best').split(':'), cat = RANK[cat0] ? cat0 : 'best', reg = reg0 || store.get('id_radar_reg', 'All');
    const C = CATS.find(c => c[0] === cat);
    const L = pool(reg).map(x => ({...x, k: RANK[cat](x)})).filter(x => x.k != null).sort((a, b) => b.k - a.k).slice(0, 10);
    const prevKey = 'id_radar_' + cat + '_' + reg, prev = store.get(prevKey, null), now = L.map(x => x.r.t);
    const added = prev ? now.filter(t => !prev.t.includes(t)) : [], gone = prev ? prev.t.filter(t => !now.includes(t)) : [];
    store.set(prevKey, {t: now, asof: D.meta?.asof});
    main.innerHTML = `<h1>Opportunity Radar</h1>
     <p class="sm mut">The site scans every stock and REIT it covers in ${Object.keys(REG).length} markets and ranks the ten strongest in each category, using both scores, valuation, risk, liquidity (at least US$1m traded a day) and data completeness. Sell-rated stocks and funds are left out. Scores compare each stock with its own market, so "All markets" mixes each market's leaders; pick a market to focus. Data as of the ${esc(D.meta?.asof || '')} close. A starting point for your own research, not advice.</p>
     <div class="seg" style="flex-wrap:wrap;margin:8px 0">${CATS.map(([k, n]) => `<a href="#radar=${k}:${reg}"><button aria-pressed="${k === cat}">${esc(n)}</button></a>`).join('')}</div>
     <div class="chips wrap">${['All', ...Object.keys(REG)].map(k => `<a href="#radar=${cat}:${k}"><button aria-pressed="${k === reg}">${esc(k === 'All' ? 'All markets' : REG[k])}</button></a>`).join('')}</div>
     <section class="card" style="margin-top:10px"><h2>${esc(C[1])}</h2><p class="sm mut" style="margin-top:-4px">${esc(C[2])} Typical horizon: ${esc(C[3])}.</p>
      ${prev && prev.asof !== D.meta?.asof && (added.length || gone.length) ? `<p class="sm">Since your last look (${esc(prev.asof || '')}): ${added.length ? `new on the list: <b>${added.map(esc).join(', ')}</b>` : ''}${added.length && gone.length ? '; ' : ''}${gone.length ? `dropped off: ${gone.map(esc).join(', ')}` : ''}.</p>` : ''}
      ${L.length ? `<div id="radlist">${L.map((x, i) => card(x, i, C)).join('')}</div>` : '<p class="mut">Nothing meets this category\'s bar in this market right now. That can be the right answer.</p>'}</section>
     <p class="xs mut">Scores: Business Quality and Investment Attractiveness are 0-100 against comparable stocks, with sector-specific weights. In a 2005-2026 US back-test neither score on its own reliably predicted 3-month returns (Investment Attractiveness: IC 0.02, t 1.1), so treat the radar as a shortlist to research, not a forecast. Fair value is the middle of the valuation models on each stock page. Sources: company reports and prices via Yahoo Finance, US filings via SEC, the site's own models.</p>`;
    store.set('id_radar_reg', reg);
    // fill fair value, upside, downside, catalysts and risks from each stock's full data
    L.forEach(async x => {
      const el = document.getElementById('rad-' + CSS.escape(x.r.t)); if (!el) return;
      try {
        const d = await G.detail(x.r.t); let fv = null, lo = null, Q = null;
        const I = window.VAL ? VAL.inputs(d, D) : null;
        if (I?.ok) { const R = VAL.ranges(d, D, I.inp, I.meta), M = R.list.filter(z => z.name !== 'Analyst targets'); fv = VAL.med(M.map(z => z.base)); lo = VAL.med(M.map(z => z.lo)); Q = VAL.quality(d, I.meta, R.list, R.peers); }
        const up = fv ? fv / d.px - 1 : null, dn = lo ? Math.min(0, lo / d.px - 1) : null;
        const cat_ = [d.ed ? `Earnings ${d.ed}` : null, d.up != null && d.na ? `Analysts see ${pc(d.up, 0)} (${d.na})` : null, (d.news || [])[0] ? `News: ${(d.news[0].title || '').slice(0, 90)}` : null].filter(Boolean);
        const risks = [...(d.f_reasons || []).filter(f => f.effect === 'down').map(f => f.text).slice(0, 2), (d.vol || 0) > 40 ? `Volatile: ${d.vol}% a year` : null, up != null && up < -.2 ? 'Valuation models put it below the price' : null].filter(Boolean);
        const comp = ['fq', 'fv', 'ml', 'em', 'an', 'ns', 'up'].filter(k => x.r[k] != null).length / 7, conf = Q ? Q.level : 'Low';
        el.innerHTML = `<div class="kv" style="margin:6px 0"><div><div class="k">Fair value</div><div class="val">${fv ? px(fv, d.ccy) : '–'}</div></div><div><div class="k">Upside</div><div class="val ${cls(up)}">${up != null ? pc(up * 100, 0) : '–'}</div></div><div><div class="k">Downside case</div><div class="val dn">${dn != null ? pc(dn * 100, 0) : '–'}</div></div><div><div class="k">Confidence</div><div class="val">${conf}</div><div class="xs mut">data ${Math.round(comp * 100)}% complete</div></div></div>
          <div class="grid g2e"><div><b class="xs">Catalysts</b><ul class="xs" style="margin:2px 0;padding-left:16px">${cat_.map(c => `<li>${esc(c)}</li>`).join('') || '<li class="mut">none scheduled</li>'}</ul></div><div><b class="xs">Risks</b><ul class="xs" style="margin:2px 0;padding-left:16px">${risks.map(c => `<li>${esc(c)}</li>`).join('') || '<li class="mut">nothing flagged</li>'}</ul></div></div>`;
      } catch { el.innerHTML = '<p class="xs mut">Full data unavailable for this stock.</p>'; }
    });
  };
  function card(x, i, C) {
    const r = x.r, s = x.s, why = [...s.bq.parts, ...s.ia.parts].filter(([, v]) => v >= 70).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${G.SWN?.[k] || k} ${v}`);
    return `<div class="hcard rad" style="margin:8px 0"><div class="row between" style="flex-wrap:nowrap;gap:10px;align-items:flex-start"><a href="#s-${esc(r.t)}" style="display:flex;gap:10px;align-items:center;min-width:0;color:inherit;text-decoration:none"><b class="mut" style="width:1.4em">${i + 1}</b>${G.logo(r.n, r.web, 34, r.t)}<span style="min-width:0"><div class="nm"><b>${esc(r.n)}</b></div><div class="xs mut">${esc(r.t)} · ${esc(REG[r.r] || r.r)} · ${esc(r.sec || '')} · risk ${riskOf(r.vol)}</div></span></a>
      <span style="text-align:right;white-space:nowrap">${px(r.px, r.ccy)}<div class="${cls(r.d1)} xs">${pc(r.d1, 2)}</div></span></div>
      <div class="row" style="gap:14px;margin-top:6px;flex-wrap:wrap"><span class="sm">Business Quality <b class="${s.bq.v >= 55 ? 'up' : ''}">${s.bq.v}</b></span><span class="sm">Investment Attractiveness <b class="${s.ia.v >= 55 ? 'up' : ''}">${s.ia.v}</b></span><span class="sm">${G.pill(r.rt)} <span class="xs mut">score ${r.sc}</span></span><span class="xs mut">horizon ${esc(C[3])}</span></div>
      ${why.length ? `<p class="xs" style="margin:4px 0"><b>Why it ranks:</b> ${why.map(esc).join(' · ')}</p>` : ''}<div id="rad-${esc(r.t)}"><p class="xs mut">Loading fair value…</p></div></div>`;
  }
})();
