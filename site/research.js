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
    main.innerHTML = '<h1>ML laboratory</h1><p class="mut">Loading model results…</p>';
    const L = await loadLab();
    if (!L || !L.horizons) { main.innerHTML = '<h1>ML laboratory</h1><section class="card"><p class="mut">The first multi-horizon test runs with the next weekly retrain. Until then, see the 3-month engine\'s results under <a href="#help=j-bt">Help → Back-tested evidence</a>.</p></section>'; return; }
    const H = Object.keys(L.horizons).sort((a, b) => a - b), sel = arg && L.horizons[arg] ? arg : '60';
    const labels = D.model?.labels || {};
    const m = L.horizons[sel], cal = m.cal || [], imp = (L.importance || {})[sel] || {};
    main.innerHTML = `<h1>ML laboratory</h1>
     <p class="sm mut">One classifier and one return model per forecast horizon, each trained only on data before its test period and scored on ${esc(L.universe)}. Version <b>${esc(L.version)}</b>, last trained ${esc(L.date)}, training data ${esc(L.train_from)} to ${esc(L.train_to)} (${(L.rows || 0).toLocaleString()} stock-weeks), ${L.features.length} inputs. Results are out-of-sample tests, not live trading, and past accuracy does not guarantee future accuracy.</p>
     <section class="card"><h2>Every horizon, tested</h2><div class="scroll"><table class="sm"><thead><tr><th>Horizon</th><th>Verdict</th><th class="n">Rank IC (t)</th><th class="n">Direction right</th><th class="n">AUC</th><th class="n">Brier (base)</th><th class="n">MAE (predict 0)</th><th class="n hs">RMSE (predict 0)</th><th class="n">Top−bottom 20%</th><th class="n hs">Momentum IC</th><th class="n">Live IC (n)</th></tr></thead><tbody>
      ${H.map(h => { const x = L.horizons[h], g = grade(x), lv = (L.live || {})[h]; return `<tr${h === sel ? ' style="font-weight:700"' : ''}><td><a href="#lab=${h}">${esc(HN[h] || h + ' days')}</a></td><td class="${g[1]}">${g[0]}</td><td class="n">${N(x.ic)} (${N(x.ic_t, 1)})</td><td class="n">${P(x.hit)}</td><td class="n">${N(x.auc)}</td><td class="n">${N(x.brier, 4)} (${N(x.brier_base, 4)})</td><td class="n">${P(x.mae)} (${P(x.mae_zero)})</td><td class="n hs">${P(x.rmse)} (${P(x.rmse_zero)})</td><td class="n ${cls(x.spread)}">${P(x.spread)}</td><td class="n hs">${N(x.mom_ic)}</td><td class="n">${lv ? `${N(lv.ic)} (${lv.n_forecasts})${lv.drift ? ' <span class="dn">drift</span>' : ''}` : '<span class="xs mut">collecting</span>'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="xs mut">Rank IC: correlation between the forecast order and the real order of returns (0 = none; 0.03-0.05 is typical of real-world signals). t over 2 = unlikely to be luck. Brier score: lower is better; the number in brackets is always guessing the average, so a model must beat it. MAE/RMSE in brackets: forecasting zero excess return for everyone. Momentum IC: a simple 12-month-return baseline. Live IC: forecasts saved by the site and checked once the horizon has passed; "drift" flags a model whose last 8 live checks averaged below zero.</p></section>
     <div class="grid g2e" style="margin-top:12px">
      <section class="card"><h2>Calibration, ${esc(HN[sel] || sel)}</h2><p class="sm mut" style="margin-top:-4px">Stocks grouped by forecast probability, from least to most likely to beat the median. A well-calibrated model's bars climb from left to right.</p>
       <svg viewBox="0 0 400 170" width="100%">${cal.map((c, i) => { const x = 10 + i * 38, y = v => 150 - (v - .35) / .3 * 140; return `<rect x="${x}" y="${Math.min(y(c.p_real), y(.5))}" width="28" height="${Math.abs(y(c.p_real) - y(.5))}" fill="${c.p_real >= .5 ? 'var(--up)' : 'var(--dn)'}" opacity=".7"/><circle cx="${x + 14}" cy="${y(c.p_pred)}" r="3" fill="var(--br)"/><text x="${x + 14}" y="166" font-size="9" text-anchor="middle" fill="var(--mut)">${c.bin}</text>`; }).join('')}<line x1="0" x2="400" y1="${150 - (.5 - .35) / .3 * 140}" y2="${150 - (.5 - .35) / .3 * 140}" stroke="var(--ln)" stroke-dasharray="3 3"/></svg>
       <p class="xs mut">Bars: share that really beat the median (dashed line = 50%). Dots: the model's own average probability.</p>
       <div class="scroll"><table class="sm"><thead><tr><th>Group</th><th class="n">Forecast</th><th class="n">Really beat</th><th class="n">80% of outcomes between</th></tr></thead><tbody>${cal.map(c => `<tr><td>${c.bin}</td><td class="n">${P(c.p_pred)}</td><td class="n ${c.p_real >= .5 ? 'up' : 'dn'}">${P(c.p_real)}</td><td class="n">${P(c.lo)} to ${P(c.hi)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><h2>What the ${esc(HN[sel] || sel)} model relies on</h2><div class="bars">${Object.entries(imp).map(([k, v]) => `<div class="b"><span class="xs">${esc(labels[k]?.[0] || k)}</span><span class="t"><i style="width:${Math.min(100, v / Math.max(...Object.values(imp)) * 100).toFixed(0)}%"></i></span></div>`).join('') || '<p class="mut sm">Appears after the next update.</p>'}</div>
       <p class="xs mut">Share of the classifier's tree splits per input. Importance is not direction: it says the model uses an input, not whether high values are good.</p></section></div>
     ${(L.versions || []).length ? `<section class="card" style="margin-top:12px"><h2>Model versions</h2><div class="scroll"><table class="sm"><thead><tr><th>Version</th><th>Trained</th>${H.map(h => `<th class="n">IC ${h}d</th>`).join('')}</tr></thead><tbody>${L.versions.slice().reverse().map(v => `<tr><td>${esc(v.version)}</td><td>${esc(v.date)}</td>${H.map(h => `<td class="n">${N(v.ic?.[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}
     <p class="xs mut">The 3-month score on each stock page also uses 13 other models and an honest nested blend; see <a href="#help=j-ab">the engine tests</a>. ARIMA-style models were not added for returns: daily stock returns have almost no linear autocorrelation, so they forecast close to zero. GARCH is used where it does work, for volatility: see the price bands on each stock page.</p>`;
  };
})();
