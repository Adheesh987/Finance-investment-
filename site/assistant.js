/* Invest Desk assistant: a built-in, rule-based helper. No AI model: it recognises what you're asking and answers
   from the site's own live data (prices, scores, valuations, forecasts, news, economy, your portfolio) and its glossary.
   Every answer says where its numbers come from and when they're from. */
(() => {
  const G = window.IDK;
  if (!G) return;
  const {$, esc, px, pc, cls, D, store, REG} = G;
  const AL = {ocbc: 'O39.SI', uob: 'U11.SI', dbs: 'D05.SI', sgx: 'S68.SI', sia: 'C6L.SI', 'singapore airlines': 'C6L.SI', singtel: 'Z74.SI', keppel: 'BN4.SI', capitaland: '9CI.SI',
    comfortdelgro: 'C52.SI', genting: 'G13.SI', wilmar: 'F34.SI', 'st engineering': 'S63.SI', sembcorp: 'U96.SI', jardine: 'J36.SI', venture: 'V03.SI', yangzijiang: 'BS6.SI',
    google: 'GOOGL', alphabet: 'GOOGL', facebook: 'META', meta: 'META', nvidia: 'NVDA', apple: 'AAPL', microsoft: 'MSFT', amazon: 'AMZN', tesla: 'TSLA', netflix: 'NFLX',
    'berkshire': 'BRK-B', jpmorgan: 'JPM', 'jp morgan': 'JPM', tencent: '0700.HK', alibaba: '9988.HK', toyota: '7203.T', sony: '6758.T', 'sp500': 'SPY', 's&p 500': 'SPY'};
  const STOP = new Set(['the', 'and', 'for', 'buy', 'sell', 'hold', 'stock', 'stocks', 'share', 'shares', 'what', 'why', 'how', 'with', 'about', 'best', 'top', 'good', 'bad', 'should', 'does', 'did', 'today', 'is', 'are', 'of', 'in', 'my', 'me', 'a', 'an', 'to', 'it', 'this', 'that', 'vs', 'versus', 'compare', 'group', 'holdings', 'limited', 'inc', 'corp', 'ltd', 'company', 'bank', 'value', 'growth', 'dividend', 'market', 'markets', 'risk', 'risks', 'news', 'price', 'down', 'up', 'fall', 'rise', 'drop', 'explain', 'mean', 'means', 'show', 'find', 'which', 'any', 'all', 'more', 'less', 'high', 'low', 'strong', 'weak', 'cheap', 'expensive', 'income', 'safe', 'quality', 'momentum', 'sector', 'sectors', 'earnings', 'week', 'singapore', 'japan', 'china', 'hong', 'kong', 'us', 'america', 'portfolio', 'can', 'you', 'tell', 'give', 'list', 'look', 'like', 'think', 'right', 'now', 'next', 'month', 'year', 'free', 'cash', 'flow', 'pe', 'p/e', 'ratio', 'yield', 'volume', 'unusual', 'model', 'models', 'forecast', 'accurate', 'accuracy']);
  const MK = {singapore: 'SG', sg: 'SG', sgx: 'SG', japan: 'JP', japanese: 'JP', 'hong kong': 'HK', hk: 'HK', china: 'CN', chinese: 'CN', us: 'US', usa: 'US', american: 'US', 'united states': 'US'};
  const link = (h, t) => `<a href="${h}">${esc(t)}</a>`, sl = r => link('#s-' + r.t, r.n + ' (' + r.t + ')');
  const asof = () => `<div class="xs mut" style="margin-top:6px">Data: site analysis as of the ${esc(D.meta?.asof || '')} close; prices may be delayed. Facts from company reports, Yahoo Finance and official sources; scores, forecasts and fair values are the site's estimates. Not financial advice.</div>`;

  // ---------- find stocks named in a question
  function stocksIn(q) {
    const s = ' ' + q.toLowerCase().replace(/[?!.,]/g, ' ') + ' ', found = [];
    Object.entries(AL).forEach(([k, t]) => { if (s.includes(' ' + k + ' ') && G.BY[t]) found.push(G.BY[t]); });
    q.split(/[\s,?!]+/).forEach(w => { const W = w.toUpperCase().replace(/[^A-Z0-9.\-^]/g, ''); if (W.length >= 2 && G.BY[W] && !STOP.has(w.toLowerCase())) found.push(G.BY[W]); });
    if (!found.length) {
      const words = s.split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
      words.forEach(w => { const hit = (D.scr || []).filter(r => r.n && r.n.toLowerCase().split(/[\s,.-]+/)[0] === w).sort((a, b) => (b.mc || 0) - (a.mc || 0))[0]; if (hit) found.push(hit); });
    }
    return [...new Map(found.map(r => [r.t, r])).values()];
  }
  const marketIn = q => { const s = q.toLowerCase(); for (const [k, v] of Object.entries(MK)) if (new RegExp('\\b' + k + '\\b').test(s)) return v; return null; };
  const curStock = () => { const m = location.hash.match(/^#s[-=]([^@]+)/); return m ? G.BY[decodeURIComponent(m[1])] : null; };

  // ---------- glossary
  let GM = null;
  function gloss(q) {
    if (!GM) { GM = []; (G.GL || []).forEach(([grp, terms]) => terms.forEach(([t, d]) => GM.push([t, d, [t, t.split(' (')[0], ...(t.match(/\(([^)]+)\)/) || []).slice(1)].map(x => x.toLowerCase().trim())]))); }
    const s = q.toLowerCase().replace(/^(what('s| is| are| does)|explain|define|meaning of|tell me about|what do you mean by)\s+/, '').replace(/[?.!]|\s+(mean|means|stand for|tell me)$/g, '').replace(/^(a|an|the)\s+/, '').trim();
    let best = null;
    GM.forEach(g => g[2].forEach(k => { if (k.length >= 2 && (s === k || s.startsWith(k + ' ') || s.endsWith(' ' + k) || s.includes(' ' + k + ' ') || (k.length >= 4 && s.includes(k)))) { if (!best || k.length > best[1]) best = [g, k.length]; } }));
    return best ? best[0] : null;
  }
  const METRIC = {'p/e': r => r.pe != null && `${r.n}'s P/E is ${r.pe.toFixed(1)}`, 'forward p/e': r => r.fpe != null && `${r.n}'s forward P/E is ${r.fpe.toFixed(1)}`, 'p/b': r => r.pb != null && `${r.n}'s P/B is ${r.pb.toFixed(2)}`,
    'dividend yield': r => r.dy != null && `${r.n}'s dividend yield is ${r.dy.toFixed(2)}%`, 'beta': r => r.beta != null && `${r.n}'s beta is ${r.beta.toFixed(2)}`, 'volatility': r => r.vol != null && `${r.n} swings about ${r.vol}% a year`,
    'rsi': r => r.rsi != null && `${r.n}'s RSI is ${Math.round(r.rsi)}`, 'piotroski f-score': r => r.fs != null && `${r.n}'s Piotroski F-score is ${r.fs}/9`, 'ev/ebitda': r => r.evx != null && `${r.n}'s EV/EBITDA is ${r.evx}`,
    'market cap': r => r.mc && `${r.n} is worth ${px(r.mc, r.ccy)}`, 'short interest': r => r.short != null && `${r.short}% of ${r.n}'s shares are sold short`};

  // ---------- answers
  async function aboutStock(r, q) {
    const d = await G.detail(r.t).catch(() => null), S = G.twoScores(r);
    let val = '';
    try { if (d && window.VAL) { const I = VAL.inputs(d, D); if (I.ok) { const R = VAL.ranges(d, D, I.inp, I.meta), M = R.list.filter(x => x.name !== 'Analyst targets'), fv = VAL.med(M.map(x => x.base)), Q = VAL.quality(d, I.meta, R.list, R.peers);
      if (fv) val = `<li><b>Valuation (estimate):</b> fair value about ${px(fv, r.ccy)}, ${pc((fv / r.px - 1) * 100, 0)} vs the price, from ${M.length} methods; confidence ${Q.level}. ${fv > r.px * 1.2 ? 'Models see room to the upside.' : fv < r.px * .8 ? 'The price is above most models.' : 'Price is within the models\' range.'}</li>`; } } } catch {}
    const good = (d?.f_reasons || []).filter(x => x.effect === 'up').slice(0, 2).map(x => x.text), bad = (d?.f_reasons || []).filter(x => x.effect === 'down').slice(0, 2).map(x => x.text);
    const buyQ = /\b(buy|invest|worth|good|should|sell|hold)\b/i.test(q);
    const c3 = d?.calib?.beat_median;
    return `<p><b>${sl(r)}</b> · ${esc(REG[r.r] || r.r)} · ${esc(r.sec || '')}<br>${px(r.px, r.ccy)} <span class="${cls(r.d1)}">${pc(r.d1, 2)} today</span>, ${pc(r.y1, 0)} over a year.</p>
      <ul class="sm" style="padding-left:16px;margin:4px 0"><li><b>Verdict:</b> ${G.pill(r.rt)} score ${r.sc}/100 vs other ${esc(REG[r.r] || '')} stocks.</li>
      ${S?.bq && S?.ia ? `<li><b>Business Quality</b> ${S.bq.v}/100 (${G.scoreWord(S.bq.v)}), <b>Investment Attractiveness</b> ${S.ia.v}/100 (${G.scoreWord(S.ia.v)}).</li>` : ''}
      ${c3 != null ? `<li><b>3-month model:</b> ${(c3 * 100).toFixed(0)}% chance to beat the median stock (${c3 >= .55 ? 'better than most' : c3 <= .45 ? 'worse than most' : 'close to a coin flip'}).</li>` : ''}${val}
      ${good.length ? `<li><b>For:</b> ${good.map(esc).join('; ')}</li>` : ''}${bad.length ? `<li><b>Against:</b> ${bad.map(esc).join('; ')}</li>` : ''}
      ${r.ed ? `<li><b>Coming up:</b> earnings on ${esc(r.ed)}.</li>` : ''}${d?.news?.[0] ? `<li><b>Latest news:</b> ${esc(d.news[0].title)} (${esc(d.news[0].src || '')}, ${esc((d.news[0].ts || '').slice(0, 10))})</li>` : ''}</ul>
      ${buyQ ? `<p class="sm"><b>On balance:</b> ${/Buy/.test(r.rt) ? 'the evidence leans positive' : /Sell/.test(r.rt) ? 'the evidence leans negative' : 'the evidence is mixed'}. Check the ${link('#s-' + r.t + '@j-vm', 'entry planner')} for a price with a margin of safety, and your position size before acting.</p>` : ''}
      <p class="xs">${link('#s-' + r.t, 'Full analysis')} · ${link('#s-' + r.t + '@j-rep', 'research report')} · ${link('#compare=' + r.t, 'compare it')}</p>${asof()}`;
  }
  function compare(L) {
    const rows = L.slice(0, 5).map(r => { const S = G.twoScores(r); return `<tr><td>${sl(r)}</td><td>${G.pill(r.rt)}</td><td class="n">${r.sc}</td><td class="n">${S?.bq?.v ?? '–'}</td><td class="n">${S?.ia?.v ?? '–'}</td><td class="n">${r.pe != null ? r.pe.toFixed(1) : '–'}</td><td class="n">${r.dy != null ? r.dy.toFixed(1) + '%' : '–'}</td><td class="n ${cls(r.y1)}">${pc(r.y1, 0)}</td><td class="n">${r.vol ?? '–'}%</td></tr>`; }).join('');
    const win = [...L].sort((a, b) => b.sc - a.sc)[0];
    return `<div class="scroll"><table class="sm"><thead><tr><th></th><th>Verdict</th><th class="n">Score</th><th class="n">Quality</th><th class="n">Attract.</th><th class="n">P/E</th><th class="n">Yield</th><th class="n">1 yr</th><th class="n">Vol</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="sm">On the overall score, <b>${esc(win.n)}</b> leads. Different strengths matter for different goals: yield for income, quality for steadiness, attractiveness for price.</p><p class="xs">${link('#compare=' + L.map(r => r.t).join(','), 'Open the full comparison')}</p>${asof()}`;
  }
  const SCREEN = [
    [/dividend|income|yield/, 'dividend', r => r.dy >= 3 && r.dy <= 12 && (r.fs ?? 0) >= 5, r => r.dy, r => `yield ${r.dy.toFixed(1)}%`],
    [/undervalu|cheap|bargain|value|attractive valuation/, 'value', r => r.fv >= 65 && (r.fq ?? 0) >= 45, r => r.fv, r => `value score ${r.fv}`],
    [/growth|growing|fast/, 'growth', r => r.fg >= 65, r => r.fg, r => `growth score ${r.fg}`],
    [/momentum|trend|winners|rising/, 'momentum', r => r.y1 >= 15 && r.px > r.s200, r => r.y1, r => `${pc(r.y1, 0)} in a year`],
    [/quality|strong (fundamentals|business)|fundamental|cash flow|profitab/, 'quality', r => r.fq >= 70, r => r.fq + (r.fs ?? 0) * 2, r => `quality ${r.fq}, F-score ${r.fs ?? '–'}`],
    [/low risk|safe|defensive|calm|stable/, 'lowrisk', r => (r.vol ?? 99) < 22 && (r.fq ?? 0) >= 55, r => -(r.vol ?? 99), r => `volatility ${r.vol}%`],
    [/unusual volume|volume spike|heavy volume|most traded/, null, r => (r.vr ?? 0) >= 2 && r.mc > 3e8 * (G.fx(r.ccy) || 1), r => r.vr, r => `${r.vr}× normal volume`],
    [/oversold/, null, r => (r.rsi ?? 50) < 32 && (r.sc ?? 0) >= 55, r => -(r.rsi ?? 50), r => `RSI ${Math.round(r.rsi)}`],
    [/best|top|recommend|opportunit|what (should|to) buy|ideas/, 'best', r => /Buy/.test(r.rt || ''), r => r.sc, r => `score ${r.sc}`]];
  function screen(q) {
    const s = q.toLowerCase(), mk = marketIn(q); let hits = SCREEN.filter(([re]) => re.test(s)); if (hits.length > 1) hits = hits.filter(h => h[1] !== 'best');
    if (!hits.length) return null;
    let L = (D.scr || []).filter(r => ['Stock', 'REIT'].includes(r.cls) && !/\b(fund|etf)\b/i.test(r.n || '') && (!mk || r.r === mk) && (r.dv ?? 0) >= 1e6 && !/Sell/.test(r.rt || ''));
    hits.forEach(([, , f]) => { L = L.filter(r => { try { return f(r); } catch { return false; } }); });
    const [, cat, , key, lab] = hits[0];
    L.sort((a, b) => key(b) - key(a));
    const top = L.slice(0, 6);
    return `<p class="sm">${top.length ? `Top matches${mk ? ' in ' + esc(REG[mk]) : ''} (${hits.map(h => h[1] || 'screen').join(' + ')}), from ${L.length} that qualify:` : 'Nothing meets all of that right now. That can be the right answer; try fewer conditions or another market.'}</p>
      ${top.length ? `<ol class="sm" style="padding-left:18px;margin:4px 0">${top.map(r => `<li>${sl(r)} ${G.pill(r.rt)} <span class="xs mut">${esc(hits.map(h => { try { return h[4](r); } catch { return ''; } }).join(', '))} · score ${r.sc}</span></li>`).join('')}</ol>` : ''}
      <p class="xs">${cat && cat !== 'best' || cat === 'best' ? link('#radar=' + (cat || 'best') + ':' + (mk || 'All'), 'See the Opportunity Radar for fair values, risks and catalysts') : ''} · ${link('#scan', 'build your own rules')}</p>${asof()}`;
  }
  async function portfolio(q) {
    const H = store.get('id_hold', null) || {tx: []}, held = {};
    (H.tx || []).forEach(x => held[x.t] = (held[x.t] || 0) + (x.side === 'buy' ? +x.qty : -x.qty));
    const P = Object.entries(held).filter(([t, qn]) => qn > 1e-9 && G.BY[t]).map(([t, qn]) => { const r = G.BY[t]; return {r, v: qn * r.px / G.fx(r.ccy)}; });
    if (!P.length) return `<p class="sm">Your real portfolio is empty. Add holdings in ${link('#pf', 'My real portfolio')} and I can review concentration, risk and each holding. (Your practice portfolio is in the ${link('#sim', 'Simulator')}.)</p>`;
    const tot = P.reduce((s, x) => s + x.v, 0); P.forEach(x => x.w = x.v / tot); P.sort((a, b) => b.w - a.w);
    const sec = {}, mk = {}; P.forEach(x => { sec[x.r.sec || 'Other'] = (sec[x.r.sec || 'Other'] || 0) + x.w; mk[x.r.r] = (mk[x.r.r] || 0) + x.w; });
    const W = [];
    if (P[0].w > .2) W.push(`${P[0].r.n} is ${(P[0].w * 100).toFixed(0)}% of the portfolio: one stock's bad news would hurt a lot.`);
    Object.entries(sec).forEach(([k, w]) => { if (w > .4) W.push(`${k} is ${(w * 100).toFixed(0)}% of the portfolio.`); });
    if (P.length < 8) W.push(`Only ${P.length} holdings; most single-stock risk diversifies away with 15-20 across sectors.`);
    P.forEach(x => { if (/Sell/.test(x.r.rt || '')) W.push(`${x.r.n} is now rated ${x.r.rt}.`); if ((x.r.vol || 0) > 45 && x.w > .1) W.push(`${x.r.n} is very volatile (${x.r.vol}% a year) and ${(x.w * 100).toFixed(0)}% of the portfolio.`); });
    const wavg = k => P.reduce((s, x) => s + (x.r[k] ?? 0) * x.w, 0);
    return `<p class="sm"><b>Your portfolio:</b> ${P.length} holdings, weighted volatility about ${Math.round(wavg('vol'))}% a year, weighted score ${Math.round(wavg('sc'))}/100. Biggest: ${P.slice(0, 3).map(x => `${esc(x.r.t)} ${(x.w * 100).toFixed(0)}%`).join(', ')}.</p>
      <p class="sm"><b>${W.length ? 'Risks I see:' : 'No concentration or rating warnings.'}</b></p>${W.length ? `<ul class="sm" style="padding-left:16px;margin:4px 0">${W.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      <p class="xs">${link('#pf', 'Open the portfolio for VaR, correlation and buy / hold / trim / sell on each holding')}</p>${asof()}`;
  }
  async function market(q) {
    const B = D.brief || {}, board = D.mk?.board || [], pick = t => board.find(b => b.t === t);
    const idx = [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^STI', 'STI'], ['^N225', 'Nikkei'], ['^HSI', 'Hang Seng']].map(([t, n]) => { const b = pick(t); return b ? `${n} ${pc(b.d1, 2)}` : null; }).filter(Boolean);
    let reg = ''; try { const M = await fetch('data/macro.json').then(r => r.json()); reg = (M.regimes || []).map(r => `${esc(r.name)}: ${esc(r.label)}`).join('; '); } catch {}
    const mv = (D.scr || []).filter(r => r.cls === 'Stock' && r.mc > 2e10 * (G.fx(r.ccy) || 1) && r.d1 != null).sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1)).slice(0, 4);
    return `<p class="sm"><b>${esc(B.headline || 'Markets')}</b></p><p class="sm">${idx.join(' · ')}</p>${B.lead ? `<p class="sm">${esc(B.lead)}</p>` : ''}${reg ? `<p class="sm"><b>Conditions:</b> ${reg}.</p>` : ''}
      ${mv.length ? `<p class="sm"><b>Big movers among large companies:</b> ${mv.map(r => `${sl(r)} <span class="${cls(r.d1)}">${pc(r.d1, 1)}</span>`).join(', ')}</p>` : ''}<p class="xs">${link('#home', 'Today page')} · ${link('#news', 'news')}</p>${asof()}`;
  }
  function sectors(q) {
    const S = (D.mk?.sectors || []).filter(s => s.m1 != null).sort((a, b) => b.m1 - a.m1);
    if (!S.length) return null;
    return `<p class="sm">US sector ETFs, strongest to weakest over the past month:</p><ol class="sm" style="padding-left:18px;margin:4px 0">${S.map(s => `<li>${esc(s.n || s.t)} <span class="${cls(s.m1)}">1M ${pc(s.m1, 1)}</span> <span class="xs mut">this year ${pc(s.ytd, 1)} · today ${pc(s.d1, 1)}</span></li>`).join('')}</ol><p class="xs">${link('#markets=sectors', 'Sectors and industries in every market')}</p>${asof()}`;
  }
  async function economy(q) {
    let M; try { M = await fetch('data/macro.json').then(r => r.json()); } catch { return null; }
    const s = q.toLowerCase(), want = (M.series || []).filter(x => (/inflation|cpi|price/.test(s) && /cpi|core|ppi/.test(x.key)) || (/rate|fed|interest/.test(s) && /ffr|2s10s|3m10y/.test(x.key)) || (/job|unemploy|employ|payroll/.test(s) && /unemp|payroll/.test(x.key)) || (/gdp|growth|economy|recession/.test(s) && /gdp|2s10s/.test(x.key)) || (/yield curve|invert/.test(s) && /2s10s|3m10y/.test(x.key)) || (/sentiment|confidence/.test(s) && /sent/.test(x.key)));
    const mk = marketIn(q), rg = mk === 'SG' ? 'Singapore' : mk === 'US' ? 'US' : null, W2 = rg ? want.filter(x => x.region === rg) : want;
    const L = W2.length ? W2 : want.length ? want : (M.series || []).slice(0, 8);
    return `<ul class="sm" style="padding-left:16px;margin:4px 0">${L.map(x => `<li><b>${esc(x.region)} ${esc(x.name)}:</b> ${x.last}${x.unit.startsWith('%') ? '%' : ''} (${esc(x.date.slice(0, 7))}${x.year_ago != null ? `, a year earlier ${x.year_ago}` : ''})${x.stale ? ' <span class="dn">old</span>' : ''}. <span class="xs mut">${esc(x.why)} Source: ${esc(x.source)}.</span></li>`).join('')}</ul><p class="xs">${link('#markets=econ', 'All economic data and the yield curve')}</p>`;
  }
  async function accuracy() {
    let L = null; try { L = await fetch('data/lab.json').then(r => r.json()); } catch {}
    const E = D.model?.metrics?.Ensemble;
    return `<p class="sm">Tested on 12 years of history the models never saw:</p><ul class="sm" style="padding-left:16px;margin:4px 0">${E ? `<li><b>3-month engine:</b> rank IC ${(E.ic || 0).toFixed(3)}, t ${(E.ic_t || 0).toFixed(1)}, right direction ${((E.ic_hit || 0) * 100).toFixed(0)}% of weeks. A small but real edge.</li>` : ''}
      ${L?.horizons ? Object.entries(L.horizons).map(([h, m]) => `<li>${h} days: IC ${m.ic.toFixed(3)} (t ${m.ic_t})${m.ic_t >= 2 ? '' : m.ic > .02 ? ', weak' : ', no reliable edge'}</li>`).join('') : ''}</ul>
      <p class="sm">Short horizons (1 day to 1 month) are close to a coin flip; 3 to 9 months show a small edge. Past accuracy is no guarantee.</p><p class="xs">${link('#lab', 'Forecast model tests')} · ${link('#help=j-ab', 'engine upgrade tests')}</p>`;
  }
  async function whyMove(r) {
    const d = await G.detail(r.t).catch(() => null), sec = (D.scr || []).filter(x => x.sec === r.sec && x.r === r.r && x.d1 != null), sm = sec.length ? [...sec.map(x => x.d1)].sort((a, b) => a - b)[sec.length >> 1] : null;
    const idx = {US: '^GSPC', SG: '^STI', JP: '^N225', HK: '^HSI', CN: '000001.SS'}[r.r], ib = (D.mk?.board || []).find(b => b.t === idx);
    const news = (d?.news || []).slice(0, 3);
    return `<p class="sm"><b>${sl(r)}</b> moved <b class="${cls(r.d1)}">${pc(r.d1, 2)}</b> in the latest session.</p><ul class="sm" style="padding-left:16px;margin:4px 0">
      ${ib ? `<li>Its market (${esc(ib.n)}) moved ${pc(ib.d1, 2)}.</li>` : ''}${sm != null ? `<li>The typical ${esc(r.sec)} stock in ${esc(REG[r.r])} moved ${pc(sm, 2)}${Math.abs(r.d1 - sm) > 2 ? ', so most of the move was specific to this company' : ', so much of it was the sector'}.</li>` : ''}
      ${r.vr ? `<li>Volume was ${r.vr}× normal${r.vr >= 2 ? ': unusually heavy, often a sign of news' : ''}.</li>` : ''}
      ${news.length ? news.map(n => `<li>News ${esc((n.ts || '').slice(0, 10))}: ${n.url ? `<a href="${G.url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)} <span class="xs mut">(${esc(n.src || '')})</span></li>`).join('') : '<li>No company-specific news found; the move may be market or sector driven.</li>'}</ul>
      <p class="xs mut">The site can't know the true cause; these are the likely contributors from the data.</p>`;
  }
  const NAV = [[/scanner|screen/, '#scan', 'Opportunity scanner'], [/radar|opportunit/, '#radar', 'Opportunity Radar'], [/backtest/, '#bt', 'Strategy backtester'], [/simulat|practice|paper/, '#sim', 'Simulator'],
    [/journal|thesis/, '#journal', 'Research journal'], [/alert/, '#alerts', 'Alerts'], [/calendar|earnings (this|next) week|upcoming earnings/, '#calendar', 'Calendar'], [/glossary|definitions|terms/, '#help', 'Glossary'], [/compare/, '#compare', 'Compare'], [/my desk/, '#desk', 'My desk']];

  async function answer(q) {
    const s = q.toLowerCase().trim();
    if (!s) return '';
    if (/^(hi|hello|hey|yo)\b/.test(s)) return `<p class="sm">Hi! Ask me about a stock, a term, the market, the economy or your portfolio. ${tips()}</p>`;
    if (/(my )?portfolio|my holdings|what i (own|hold)/.test(s)) return portfolio(q);
    const L = stocksIn(q);
    if (/inflation|cpi|interest rate|fed funds|unemploy|payroll|gdp|yield curve|consumer (sentiment|confidence)/.test(s) && /\b(us|u\.s\.|america|singapore|sg|current|latest|now|today|level|rate is|how high|what('s| is) the)\b/.test(s) && !L.length) return economy(q);
    if (/^(what|define|explain|meaning)|what does .* mean|what('s| is) (an? )?[a-z/ -]+\??$/.test(s) && !L.length || /\b(mean|definition|explain)\b/.test(s)) {
      const g = gloss(q);
      if (g) { const r = curStock() || L[0], mk = Object.keys(METRIC).find(k => g[2].includes(k)); const ex = r && mk ? METRIC[mk](r) : null;
        return `<p class="sm"><b>${esc(g[0])}:</b> ${esc(g[1])}</p>${ex ? `<p class="sm">For example, ${esc(ex)}.</p>` : ''}<p class="xs">${link('#help', 'Full glossary')}</p>`; }
    }
    if (/why .*(fall|drop|down|rise|jump|up|move|moving|decline|rally|surge|plunge)/.test(s) && L.length) return whyMove(L[0]);
    if ((/\bvs\b|versus|compare|or\b/.test(s) && L.length >= 2) || L.length >= 3) return compare(L);
    if (/accura|reliab|how good .*(model|forecast|prediction)|track record/.test(s)) return accuracy();
    if (/inflation|cpi|interest rate|fed\b|unemploy|jobs|payroll|gdp|recession|yield curve|economy|consumer (sentiment|confidence)/.test(s) && !L.length) return economy(q);
    if (/sector/.test(s) && /(strong|best|lead|momentum|perform|weak|worst)/.test(s)) return sectors(q);
    if (L.length) return aboutStock(L[0], q);
    const sc = screen(q); if (sc) return sc;
    if (/market|today|stocks doing|how('s| is) (it|everything)|risk.*(market|now)/.test(s)) return market(q);
    const nav = NAV.find(([re]) => re.test(s)); if (nav) return `<p class="sm">That's on the ${link(nav[1], nav[2])} page.</p>`;
    const g = gloss(q); if (g) return `<p class="sm"><b>${esc(g[0])}:</b> ${esc(g[1])}</p>`;
    return `<p class="sm">I'm a built-in helper that answers from the site's data, so I didn't catch that one. ${tips()}</p>`;
  }
  function tips() {
    const r = curStock();
    const T = r ? [`Is ${r.n.split(' ')[0]} a buy?`, `Why did ${r.t} move?`, `What is P/E?`, `Compare ${r.t} and ${r.r === 'SG' ? 'O39.SI' : 'MSFT'}`] :
      ['Best dividend stocks in Singapore', 'Compare DBS and OCBC', 'What are the risks in my portfolio?', 'Which sectors have the strongest momentum?', 'What is a DCF?', 'How accurate are the forecasts?', 'How is the market today?', 'What is US inflation?', 'Undervalued quality stocks in the US', 'Stocks with unusual volume'];
    return `<span class="xs mut">Try:</span><div class="chips wrap" style="margin-top:4px">${T.slice(0, 6).map(t => `<button class="asug">${esc(t)}</button>`).join('')}</div>`;
  }

  // ---------- chat panel
  const css = document.createElement('style');
  css.textContent = `#abtn{position:fixed;right:18px;bottom:18px;z-index:60;width:58px;height:58px;border-radius:50%;padding:0;display:grid;place-items:center;background:var(--br);color:#111;border:0;box-shadow:0 6px 20px rgba(0,0,0,.4);cursor:pointer;transition:transform .15s}#abtn:hover{transform:scale(1.06)}#abtn svg{width:28px;height:28px}
   #apanel[hidden]{display:none!important}
   #apanel{position:fixed;right:18px;bottom:88px;z-index:61;width:min(420px,calc(100vw - 24px));height:min(600px,calc(100vh - 140px));background:var(--card);border:1px solid var(--ln);border-radius:14px;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.45)}
   #apanel header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--ln)}#alog{flex:1;overflow:auto;padding:10px 14px}#alog .me{background:var(--soft2);border-radius:10px;padding:6px 10px;margin:8px 0 8px 30px}
   #alog .bot{margin:8px 0}#aform{display:flex;gap:6px;padding:10px;border-top:1px solid var(--ln)}#aform input{flex:1}
   @media (max-width:820px){#abtn{bottom:76px;right:14px;width:54px;height:54px}#apanel{right:12px;bottom:140px;height:min(560px,calc(100vh - 220px))}}@media print{#abtn,#apanel{display:none}}`;
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'abtn'; btn.type = 'button'; btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>'; btn.title = 'Ask the assistant'; btn.setAttribute('aria-label', 'Ask the assistant');
  const pan = document.createElement('div'); pan.id = 'apanel'; pan.hidden = true; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Assistant');
  pan.innerHTML = `<header><span><b>Assistant</b> <span class="xs mut">answers from the site's live data</span></span><button class="ghost xs" id="aclose" aria-label="Close">✕</button></header><div id="alog"></div><form id="aform"><input id="aq" placeholder="Ask about a stock, a term, the market…" autocomplete="off"><button class="pri">Ask</button></form>`;
  document.body.append(btn, pan);
  const log = $('#alog');
  const say = (html, me) => { const d = document.createElement('div'); d.className = me ? 'me sm' : 'bot'; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const ask = async q => { say(esc(q), true); const w = say('<span class="xs mut">Looking it up…</span>'); try { w.innerHTML = await answer(q); } catch (e) { w.innerHTML = '<p class="sm">Something went wrong reading the data. Try again in a moment.</p>'; } log.scrollTop = log.scrollHeight; };
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const sync = () => { btn.innerHTML = pan.hidden ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>' : X; btn.setAttribute('aria-expanded', !pan.hidden); };
  btn.onclick = () => { pan.hidden = !pan.hidden; sync(); if (!pan.hidden) { if (!log.children.length) say(`<p class="sm">Hi! I answer from the site's own data: stocks, valuations, forecasts, news, the economy and your portfolio. I'm rule-based, not an AI model, so keep questions simple.</p>${tips()}`); $('#aq').focus(); } };
  $('#aclose').onclick = () => { pan.hidden = true; sync(); };
  $('#aform').onsubmit = e => { e.preventDefault(); const q = $('#aq').value.trim(); if (!q) return; $('#aq').value = ''; ask(q); };
  log.addEventListener('click', e => { const b = e.target.closest('.asug'); if (b) ask(b.textContent); const a = e.target.closest('a[href^="#"]'); if (a && innerWidth < 820) { pan.hidden = true; sync(); } });
  window.addEventListener('hashchange', () => { if (!pan.hidden && !log.lastElementChild?.querySelector('.asug') && curStock()) say(tips()); });
  G.ask = ask;
})();
