/* Valuation engine: DCF, dividend discount, peer multiples, own-history P/E, EV/EBITDA and FCF yield.
   Every number is either from the company's reports / Yahoo (shown with its source) or an assumption the user can change.
   Nothing here is a promise of value: each method gives a range, and they often disagree. */
window.VAL = (() => {
  const med = a => { const v = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const TAX = {US: 21, SG: 17, JP: 30.6, HK: 16.5, CN: 25};   // headline statutory corporate rates, %
  const ERP = 5.0;                                              // equity risk premium assumption, %

  /* Inputs and defaults from the stock's data. Returns {ok, why, inp, def, meta} */
  function inputs(d, D) {
    const I = d.info || {}, A = (d.annual || []).filter(a => a.revenue || a.net), last = A[A.length - 1] || {};
    const ccy = d.ccy || I.currency, fcur = I.financialCurrency || ccy;
    const fx = c => (D.mk?.fx || {})[c];
    let conv = 1, convNote = '';
    if (fcur && ccy && fcur !== ccy) {
      if (fx(fcur) && fx(ccy)) { conv = fx(ccy) / fx(fcur); convNote = `Reports are in ${fcur}; converted to ${ccy} at today's rate.`; }
      else return {ok: false, why: `Reports are in ${fcur} but the share trades in ${ccy}, and no exchange rate is available.`};
    }
    const reit = d.cls === 'REIT' || /REIT/i.test(I.industry || d.ind || ''), fin = reit || /financial/i.test(I.sector || '') || /bank|insur|capital markets|credit/i.test(I.industry || '');
    const tnx = D.mk?.board?.find(b => b.t === '^TNX')?.px;
    const reg = d.r || 'US';
    const shares = I.sharesOutstanding || last.shares;
    if (!shares || !d.px) return {ok: false, why: 'Share count or price is missing.'};
    const rev = A.map(a => (a.revenue || 0) * conv), opinc = A.map(a => (a.opinc ?? a.ebit ?? null)), fcf = A.map(a => a.fcf != null ? a.fcf * conv : (a.cfo != null && a.capex != null ? (a.cfo + a.capex) * conv : null));
    const n = A.length, rev0 = rev[n - 1];
    const cagr = n >= 3 && rev[0] > 0 && rev0 > 0 ? (Math.pow(rev0 / rev[0], 1 / (n - 1)) - 1) * 100 : null;
    const opm = med(A.slice(-3).map(a => a.revenue ? (a.opinc ?? a.ebit) / a.revenue * 100 : null)) ?? (I.operatingMargins != null ? I.operatingMargins * 100 : null);
    const tax = TAX[reg] ?? 21;
    const reinv = med(A.slice(-3).map((a, i, arr) => { const f = a.fcf ?? (a.cfo != null && a.capex != null ? a.cfo + a.capex : null), o = a.opinc ?? a.ebit; return a.revenue && f != null && o != null ? ((o * (1 - tax / 100)) - f) / a.revenue * 100 : null; }));
    const beta = clamp(I.beta ?? 1, 0.4, 2.5), rf = tnx ?? 4.0;
    const debt = (I.totalDebt ?? last.debt ?? 0) * conv, cash = (I.totalCash ?? last.cash ?? 0) * conv;   // Yahoo reports these in the reporting currency
    const mcap = d.px * shares, ke = rf + beta * ERP, kd = rf + 1.5;
    const wacc = (mcap * ke + debt * kd * (1 - tax / 100)) / (mcap + debt || 1);
    const dps = I.dividendRate ?? I.trailingAnnualDividendRate ?? (d.dy != null ? d.dy / 100 * d.px : null);
    const divs = (d.divs || []).filter(x => x.amt > 0), dg = divs.length >= 4 ? (Math.pow(divs[divs.length - 2].amt / divs[0].amt, 1 / (divs.length - 2)) - 1) * 100 : null;
    const def = {g: clamp(cagr ?? (I.revenueGrowth != null ? I.revenueGrowth * 100 : 5), -5, 20), opm: opm != null ? clamp(opm, -20, 70) : null, wacc: clamp(wacc, 5, 16), tg: clamp(Math.min(2.5, rf - 0.5), 1, 3), tax, reinv: reinv != null ? clamp(reinv, -10, 40) : 5, ke, dg: dg != null ? clamp(dg, -5, Math.min(8, ke - 2)) : null};
    const meta = {ccy, fcur, conv, convNote, fin, rf, rfSrc: tnx ? 'US 10-year Treasury yield today' : 'assumed 4.0% (live yield unavailable)', beta, ERP, debt, cash, shares, mcap, rev0, cagr, years: n, dps, divs, A, reg,
      eps: I.trailingPE > 0 ? d.px / I.trailingPE : I.trailingEps != null ? I.trailingEps * conv : null, bvps: I.priceToBook > 0 ? d.px / I.priceToBook : I.bookValue != null ? I.bookValue * conv : null,
      ebitda: I.ebitda != null ? I.ebitda * conv : null, fcfLast: fcf[n - 1], periodEnd: last.period, industry: I.industry, sector: I.sector};
    return {ok: rev0 > 0 || meta.eps > 0, why: 'No revenue or earnings figures to value.', inp: {...def}, def, meta};
  }

  /* 10-year DCF on free cash flow to the firm. Growth fades from g to tg over years 6-10. */
  function dcf(m, p) {
    if (!m.rev0 || p.opm == null || p.wacc <= p.tg + 0.5) return null;
    let rev = m.rev0, pv = 0, fcf = 0; const path = [];
    for (let y = 1; y <= 10; y++) {
      const g = y <= 5 ? p.g : p.g + (p.tg - p.g) * (y - 5) / 5;
      rev *= 1 + g / 100; fcf = rev * (p.opm / 100 * (1 - p.tax / 100) - p.reinv / 100);
      pv += fcf / Math.pow(1 + p.wacc / 100, y); path.push({y, rev, fcf});
    }
    const tv = fcf * (1 + p.tg / 100) / ((p.wacc - p.tg) / 100), pvtv = tv / Math.pow(1 + p.wacc / 100, 10);
    const ev = pv + pvtv, eq = ev - m.debt + m.cash;
    return {ev, eq, per: eq / m.shares, tvShare: pvtv / ev, path};
  }
  const scen = (m, p) => ({
    bear: dcf(m, {...p, g: p.g - 4, opm: p.opm - 2, wacc: p.wacc + 1}),
    base: dcf(m, p),
    bull: dcf(m, {...p, g: p.g + 4, opm: p.opm + 2, wacc: Math.max(p.tg + 1, p.wacc - 1)})});
  function grid(m, p) {
    const W = [-2, -1, 0, 1, 2].map(x => +(p.wacc + x).toFixed(1)), T = [-1, -0.5, 0, 0.5, 1].map(x => +(p.tg + x).toFixed(1));
    return {W, T, v: W.map(w => T.map(t => w > t + 0.5 ? dcf(m, {...p, wacc: w, tg: t})?.per ?? null : null))};
  }
  /* Two-stage dividend discount: 5 years at dg, then tg forever, discounted at the cost of equity */
  function ddm(m, p) {
    if (!m.dps || m.dps <= 0 || p.ke <= p.tg + 0.5) return null;
    const g1 = p.dg ?? p.tg; let d = m.dps, pv = 0;
    for (let y = 1; y <= 5; y++) { d *= 1 + g1 / 100; pv += d / Math.pow(1 + p.ke / 100, y); }
    const tv = d * (1 + p.tg / 100) / ((p.ke - p.tg) / 100);
    return {per: pv + tv / Math.pow(1 + p.ke / 100, 5), g1};
  }
  /* Peers: same industry and market (or sector if too few), median multiples */
  function peers(d, D) {
    // similar business AND similar size: tiny firms in the same sector trade on very different multiples
    const mc = d.mc || (D.scr || []).find(x => x.t === d.t)?.mc, size = x => !mc || !x.mc || (x.mc >= mc / 10 && x.mc <= mc * 10);
    const pool = [...(d.cls === 'REIT' ? [[x => x.cls === 'REIT' && x.r === d.r, `REITs in the same market, similar size`]] : []), [x => x.ind && x.ind === d.ind && x.r === d.r, `${d.ind}, same market, similar size`], [x => x.ind && x.ind === d.ind, `${d.ind}, any market, similar size`],
      [x => x.sec === d.sec && x.r === d.r, `${d.sec}, same market, similar size`], [x => x.sec === d.sec, `${d.sec}, any market, similar size`]];
    let P = [], basis = '';
    for (const [i, [f, b]] of pool.entries()) { P = (D.scr || []).filter(x => x.t !== d.t && x.cls === (d.cls === 'REIT' ? 'REIT' : 'Stock') && f(x) && size(x)); basis = b; if (P.length >= (i === 0 ? 3 : 5)) break; }
    const pe = med(P.map(x => x.pe > 0 && x.pe < 100 ? x.pe : null)), pb = med(P.map(x => x.pb > 0 && x.pb < 50 ? x.pb : null)),
      ps = med(P.map(x => x.ps > 0 && x.ps < 50 ? x.ps : null)), evx = med(P.map(x => x.evx > 0 && x.evx < 60 ? x.evx : null));
    return {n: P.length, basis, pe, pb, ps, evx, names: P.sort((a, b) => (b.mc || 0) - (a.mc || 0)).slice(0, 6).map(x => x.t)};
  }

  /* Every method as a low-base-high range per share */
  function ranges(d, D, p, m) {
    const out = [], add = (name, lo, base, hi, how) => { if ([lo, base, hi].every(v => v != null && isFinite(v) && v > 0)) out.push({name, lo, base, hi, how}); };
    if (!m.fin) { const S = scen(m, p); if (S.base) add('Discounted cash flow', S.bear?.per, S.base.per, S.bull?.per, `Bear: growth −4 pts, margin −2 pts, WACC +1 pt. Bull: the reverse. Terminal value is ${(S.base.tvShare * 100).toFixed(0)}% of the base value.`); }
    const payout = (d.info || {}).payoutRatio, dyv = m.dps && d.px ? m.dps / d.px : 0;
    const dd = (payout >= .4 || dyv >= .025) ? ddm(m, p) : null; if (dd) add('Dividend discount', ddm(m, {...p, dg: (p.dg ?? p.tg) - 3, ke: p.ke + 1})?.per, dd.per, ddm(m, {...p, dg: (p.dg ?? p.tg) + 2, ke: Math.max(p.tg + 1, p.ke - 1)})?.per, `Dividend ${m.dps.toFixed(2)} a share growing ${dd.g1.toFixed(1)}% for 5 years, then ${p.tg}%; cost of equity ${p.ke.toFixed(1)}%.`);
    const C = peers(d, D);
    const crossBank = m.fin && /any market/.test(C.basis);   // banks in other countries work under different rates and rules: their multiples don't transfer
    if (m.eps > 0 && C.pe && !crossBank) add('Peer P/E', m.eps * C.pe * .8, m.eps * C.pe, m.eps * C.pe * 1.2, `Trailing EPS ${m.eps.toFixed(2)} × peer median P/E ${C.pe.toFixed(1)} (${C.n} peers: ${C.basis}), ±20%.`);
    if (m.bvps > 0 && C.pb && !crossBank && (m.fin || d.px / m.bvps < 5)) add('Peer P/B', m.bvps * C.pb * .8, m.bvps * C.pb, m.bvps * C.pb * 1.2, `Book value ${m.bvps.toFixed(2)} a share × peer median P/B ${C.pb.toFixed(2)}, ±20%.`);
    const roe = (d.info || {}).returnOnEquity;
    if (m.fin && m.bvps > 0 && roe > 0 && p.ke > p.tg + 0.5) { const jpb = (k, g, r) => (r * 100 - g) / (k - g); const v = (k, g, r) => m.bvps * Math.max(0, jpb(k, g, r));
      add('Justified P/B (ROE-based)', v(p.ke + 1, p.tg, roe * .85), v(p.ke, p.tg, roe), v(Math.max(p.tg + 1, p.ke - 1), p.tg, Math.min(roe * 1.1, .4)), `Book value ${m.bvps.toFixed(2)} × (ROE ${(roe * 100).toFixed(1)}% − growth ${p.tg}%) / (cost of equity ${p.ke.toFixed(1)}% − growth). The standard way to value lenders and REITs: a business earning more than its cost of capital deserves a price above book.`); }
    if (!m.fin && m.ebitda > 0 && C.evx) { const v = x => (m.ebitda * x - m.debt + m.cash) / m.shares; add('Peer EV/EBITDA', v(C.evx * .8), v(C.evx), v(C.evx * 1.2), `EBITDA × peer median EV/EBITDA ${C.evx.toFixed(1)}, minus net debt, ±20%.`); }
    if ((d.cls === 'REIT' || /REIT/i.test(d.ind || '')) && m.dps > 0) {   // REITs: valued on what they pay out versus similar REITs
      const ys = (D.scr || []).filter(x => x.t !== d.t && (x.cls === 'REIT' || /REIT/i.test(x.ind || '')) && x.r === d.r && x.dy > 1 && x.dy < 15).map(x => x.dy / 100), my = med(ys);
      if (my && ys.length >= 3) add('Peer dividend yield (REIT)', m.dps / (my * 1.2), m.dps / my, m.dps / (my * .85), `Distribution ${m.dps.toFixed(3)} a unit ÷ the median yield of ${ys.length} ${d.r} REITs (${(my * 100).toFixed(1)}%). REITs pay out most of their income, so yield is how the market prices them.`);
    }
    const ov = d.hist?.own_val?.pe, cpe = m.eps > 0 ? d.px / m.eps : null; if (ov && m.eps > 0 && cpe && ov.avg < cpe * 3 && ov.avg > cpe / 3) add('Its own past P/E', m.eps * ov.lo, m.eps * ov.avg, m.eps * ov.hi, `Trailing EPS × the P/E range it traded at in ${ov.hist[0].y}-${ov.hist[ov.hist.length - 1].y} (average ${ov.avg}).`);
    const I = d.info || {}; if (I.targetLowPrice && I.targetMeanPrice && I.targetHighPrice) add('Analyst targets', I.targetLowPrice, I.targetMeanPrice, I.targetHighPrice, `${I.numberOfAnalystOpinions || 'Several'} analysts' 12-month targets (Yahoo). Opinions, not a model.`);
    return {list: out, peers: C};
  }
  /* How much to trust the valuation: agreement between methods, how many there are, and data warnings */
  function quality(d, m, L, C) {
    const W = [], base = L.filter(x => x.name !== 'Analyst targets').map(x => x.base);
    if (m.convNote) W.push(m.convNote);
    if ((m.years || 0) < 3) W.push(`Only ${m.years || 0} years of annual reports, so growth and margins are less certain.`);
    if (!(m.eps > 0)) W.push('Earnings are negative or missing, so P/E-based methods are left out.');
    if (C && C.n < 5) W.push(`Only ${C.n} comparable companies for the peer methods.`);
    if (d.r !== 'US') W.push('Valuation inputs for non-US stocks come from Yahoo Finance and are not cross-checked against filings.');
    const spread = base.length >= 2 ? Math.max(...base) / Math.min(...base) : null;
    if (spread && spread > 2.5) W.push(`The methods disagree widely (highest is ${spread.toFixed(1)}× the lowest).`);
    const pts = (base.length >= 4 ? 2 : base.length >= 2 ? 1 : 0) + (spread && spread < 1.6 ? 2 : spread && spread < 2.5 ? 1 : 0) + ((m.years || 0) >= 4 ? 1 : 0) - (W.length >= 3 ? 1 : 0);
    return {level: pts >= 4 ? 'High' : pts >= 2 ? 'Medium' : 'Low', warnings: W, spread};
  }
  return {inputs, dcf, scen, grid, ddm, peers, ranges, med, quality};
})();
