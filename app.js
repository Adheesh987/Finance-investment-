/* Invest Desk: verdict-first research app + paper trading. Reads ./data/*.json built daily by GitHub Actions. */
(() => {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const main = $('#main');
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch { document.documentElement.innerHTML = ''; } }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const url = u => /^https?:\/\//.test(u || '') ? esc(u) : '#';
const hue = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = s => String(s || '?').replace(/\b(inc|corp|ltd|plc|co|group|holdings?|the|limited|company)\b\.?/gi, '').trim().split(/[\s.&-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
// news picture, or a tidy coloured tile with the source's initials when the story has none
// real pictures: a ticker logo service first, then other logo services, then the site's own icon; initials only if every source fails
const LOGO = t => t ? [`https://financialmodelingprep.com/image-stock/${encodeURIComponent(t)}.png`, `https://assets.parqet.com/logos/symbol/${encodeURIComponent(t)}?format=png`] : [];
const FAV = dom => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(dom || '') ? [`https://www.google.com/s2/favicons?domain=${dom}&sz=256`, `https://icons.duckduckgo.com/ip3/${dom}.ico`] : [];
const domOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// the publisher's own site, so a Reuters story reposted on Yahoo shows the Reuters logo, not Yahoo's
const PUB = {'mt newswires': 'mtnewswires.com', 'gurufocus.com': 'gurufocus.com', 'investing.com': 'investing.com', 'trefis': 'trefis.com', 'zacks': 'zacks.com', 'associated press': 'apnews.com', 'ap': 'apnews.com',
  'reuters': 'reuters.com', 'bloomberg': 'bloomberg.com', "barron's": 'barrons.com', 'the wall street journal': 'wsj.com', 'financial times': 'ft.com', 'marketwatch': 'marketwatch.com', 'motley fool': 'fool.com', 'the motley fool': 'fool.com',
  'benzinga': 'benzinga.com', 'seeking alpha': 'seekingalpha.com', 'morningstar': 'morningstar.com', "investor's business daily": 'investors.com', 'business times': 'businesstimes.com.sg', 'the business times': 'businesstimes.com.sg',
  'the straits times': 'straitstimes.com', 'straits times': 'straitstimes.com', 'cna business': 'channelnewsasia.com', 'the edge singapore': 'theedgesingapore.com', 'nikkei asia': 'asia.nikkei.com', 'scmp business': 'scmp.com',
  'japan times': 'japantimes.co.jp', 'coindesk': 'coindesk.com', 'insider monkey': 'insidermonkey.com', 'simply wall st.': 'simplywall.st', 'tipranks': 'tipranks.com', 'intellinews': 'intellinews.com', 'sec press': 'sec.gov', 'federal reserve': 'federalreserve.gov', 'yahoo finance': 'finance.yahoo.com'};
const pubDom = n => { const s = String(n.src || '').toLowerCase().trim(), d = PUB[s] || PUB[s.replace(/^cnbc.*/, 'x')] || (/^cnbc/.test(s) ? 'cnbc.com' : /^[a-z0-9-]+\.[a-z.]{2,}$/.test(s) ? s : ''); const u = domOf(n.url); return d || (/news\.google\.com/.test(u) ? '' : u); };
const imgChain = (srcs, fb, h, cls) => { const [first, ...rest] = srcs; return `<img${cls ? ` class="${cls}"` : ''} src="${esc(first)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-srcs="${esc(rest.join('|'))}" data-fb="${esc(fb)}" data-h="${h}">`; };
function thumb(n, big) {
  const fb = `<div class="nimg nfb${big ? ' big' : ''}" style="--h:${hue(n.src)}"><span>${esc(initials(n.src))}</span></div>`;
  if (/^https:\/\//.test(n.img || '')) return `<div class="nimg${big ? ' big' : ''}">${imgChain([n.img, ...LOGO((n.tickers || [])[0]), ...FAV(pubDom(n))], initials(n.src), hue(n.src))}</div>`;
  // no photo with the story: show the company it is about, else the publisher's own logo
  const srcs = [...LOGO((n.tickers || [])[0]), ...FAV(pubDom(n))];
  return srcs.length ? `<div class="nimg nlogo${big ? ' big' : ''}">${imgChain(srcs, initials(n.src), hue(n.src))}</div>` : fb;
}
// company logo: by ticker, then from its website, or an initials badge as the very last resort
function logo(name, site, size = 40, t) {
  const dom = site ? String(site).replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] : '';
  const srcs = [...LOGO(t), ...FAV(dom)];
  const fb = `<span class="clogo lfb" style="--h:${hue(name)};width:${size}px;height:${size}px;font-size:${Math.round(size * .38)}px">${esc(initials(name))}</span>`;
  return srcs.length ? `<span class="clogo" style="width:${size}px;height:${size}px">${imgChain(srcs, initials(name), hue(name))}</span>` : fb;
}
document.addEventListener('error', e => { const im = e.target; if (im.tagName !== 'IMG' || !im.dataset.fb) return;
  const rest = (im.dataset.srcs || '').split('|').filter(Boolean);
  if (rest.length) { im.dataset.srcs = rest.slice(1).join('|'); im.src = rest[0]; return; }
  const box = im.parentElement; box.classList.add(box.classList.contains('clogo') ? 'lfb' : 'nfb'); box.style.setProperty('--h', im.dataset.h); box.innerHTML = `<span>${esc(im.dataset.fb)}</span>`; }, true);
// tiny images are "no logo" placeholders (e.g. a 16px default globe): treat them as failures and try the next source
document.addEventListener('load', e => { const im = e.target; if (im.tagName !== 'IMG' || !im.dataset.fb) return; if (im.naturalWidth && im.naturalWidth < 24) return im.dispatchEvent(new Event('error')); im.classList.add('ok'); im.parentElement?.classList.add('lok'); }, true);
const store = {get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const D = {}; let BY = {};
const REG = {US: 'United States', SG: 'Singapore', JP: 'Japan', HK: 'Hong Kong', CN: 'China'};
const REG_IDX = {US: '^GSPC', SG: '^STI', JP: '^N225', HK: '^HSI', CN: '000001.SS'};
const IDX_SYM = {'S&P 500': '^GSPC', 'Nasdaq 100': '^NDX', 'Dow 30': '^DJI', 'STI 30': '^STI', 'Nikkei 225': '^N225', 'Hang Seng': '^HSI', 'SSE 50': '000001.SS'};
const SYM_IDX = Object.fromEntries(Object.entries(IDX_SYM).map(([k, v]) => [v, k]));
const CCY = {USD: 'US$', SGD: 'S$', JPY: '¥', HKD: 'HK$', CNY: '¥', EUR: '€', GBP: '£'};
const VK = {'Strong Buy': 'SB', 'Buy': 'B', 'Hold': 'H', 'Sell': 'S', 'Strong Sell': 'SS'};
const VC = {'Strong Buy': 'var(--sb)', 'Buy': 'var(--b)', 'Hold': 'var(--h)', 'Sell': 'var(--s)', 'Strong Sell': 'var(--ss)'};
const pill = (r, big) => `<span class="v v-${VK[r] || 'H'}${big ? ' big' : ''}">${esc(r || 'Hold')}</span>`;
const pc = (v, d = 1) => { if (v == null || isNaN(v)) return '–'; const r = +(+v).toFixed(d); return `${r > 0 ? '+' : ''}${(r === 0 ? 0 : r).toFixed(d)}%`; };
const cls = v => v == null || isNaN(v) ? 'mut' : v > 0.005 ? 'up' : v < -0.005 ? 'dn' : 'mut';
const num = (v, d = 2) => v == null || isNaN(v) ? '–' : (+v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
const px = (v, ccy) => v == null ? '–' : (CCY[ccy] ?? '') + (Math.abs(v) >= 1000 ? num(v, 0) : num(v, Math.abs(v) < 10 ? 3 : 2));
const big = (v, ccy = '') => { if (v == null) return '–'; const a = Math.abs(v); const p = CCY[ccy] ?? ''; for (const [d, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (a >= d) return p + (v / d).toFixed(a / d >= 100 ? 0 : 1) + s; return p + v.toFixed(0); };
const usd = v => v == null ? '–' : (v < 0 ? '-' : '') + 'US$' + Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 0});
const ago = ts => { if (!ts) return ''; const m = (Date.now() - new Date(ts)) / 6e4; return m < 60 ? `${Math.max(1, Math.round(m))}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => el.hidden = true, 2600); };
const fname = t => t.replace('^', '_');
const riskOf = v => v == null ? ['Unknown', 'mut'] : v < 20 ? ['Low', 'up'] : v < 30 ? ['Medium', 'mut'] : v < 45 ? ['High', 'dn'] : ['Very high', 'dn'];

async function j(p) { const r = await fetch(p, {cache: 'no-cache'}); if (!r.ok) throw new Error(p); const t = await r.text(); try { return JSON.parse(t); } catch { return JSON.parse(t.replace(/\bNaN\b|-?\bInfinity\b/g, 'null')); } }  // tolerate stray NaN from older data files
const detailCache = {};
const bucket = t => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 8, 0);
async function detail(t) {
  if (!detailCache[t]) detailCache[t] = j(`data/s/${encodeURIComponent(fname(t))}.json`).catch(() => j(`data/sb/${bucket(t)}.json`).then(b => { if (!b[t]) throw new Error('missing ' + t); return b[t]; }));
  return detailCache[t];
}

// ------------------------------------------------------------ profile
const QUIZ = [
  {k: 'goal', q: 'What is your main goal?', o: [['grow', 'Grow my money fast', 3], ['steady', 'Steady long-term growth', 2], ['income', 'Regular income (dividends)', 1], ['protect', 'Protect what I have', 0]]},
  {k: 'hz', q: 'When will you need this money?', o: [['1', 'Within 1 year', 0], ['3', '1 to 3 years', 1], ['10', '3 to 10 years', 2], ['10p', 'More than 10 years', 3]]},
  {k: 'dd', q: 'If your portfolio fell 25% in a month, you would…', o: [['sell', 'Sell everything', 0], ['some', 'Sell some to feel safer', 1], ['hold', 'Hold and wait', 2], ['buy', 'Buy more at lower prices', 3]]},
  {k: 'exp', q: 'How experienced are you?', o: [['new', 'New to investing', 0], ['some', 'A couple of years', 1], ['exp', 'Experienced', 2]]},
];
const PTYPES = [
  {n: 'Conservative', max: 4, vol: 25, cap: 5, safe: 50, desc: 'Capital first. Low-volatility blue chips and dividend payers, with half the money in bonds or cash.'},
  {n: 'Moderate', max: 6, vol: 35, cap: 7, safe: 30, desc: 'Balanced. Quality stocks across markets plus a solid safety buffer.'},
  {n: 'Growth', max: 8, vol: 50, cap: 10, safe: 15, desc: 'Long horizon. Mostly stocks, including faster-growing names, accepting bigger swings.'},
  {n: 'Aggressive', max: 99, vol: 999, cap: 15, safe: 5, desc: 'Maximum growth. Concentrated bets on the highest scores, high volatility accepted.'},
];
let PROF = store.get('id_profile', null);
// things the user never wants recommended: themes, sectors, markets, single stocks (saved with their preferences)
const THEMES = [['tobacco', 'Tobacco', r => /tobacco/i.test(r.ind || '')], ['gambling', 'Gambling and casinos', r => /gambl|casino/i.test(r.ind || '')],
  ['alcohol', 'Alcohol', r => /brewer|winer|distill/i.test(r.ind || '')], ['defence', 'Weapons and defence', r => /defen[cs]e/i.test(r.ind || '')],
  ['fossil', 'Oil, gas and coal', r => /oil & gas|oil and gas|coal/i.test(r.ind || '')], ['penny', 'Penny stocks (under US$1)', r => r.px != null && r.px / fx(r.ccy) < 1],
  ['wild', 'Very volatile (over 60% a year)', r => (r.vol || 0) > 60], ['funds', 'ETFs and funds', r => isFund(r)]];
const AV = () => ({t: [], sec: [], mk: [], th: [], ...(PROF?.avoid || {})});

// ---- the beginner's guide: shown on Help and used by the chatbot, so both say the same thing
const GUIDE = {
  what: 'Invest Desk analyses about 12,000 stocks, ETFs and REITs in the US, Singapore, Japan, Hong Kong and China every day. Each one gets a verdict (Strong Buy to Strong Sell) and a score out of 100, built from its business quality, valuation, price trend, analysts, news and forecasting models, all compared with similar companies in the same market. You can research any stock, get ideas that fit you, practise with paper money, track your real portfolio and get alerts. It never places real trades: you decide, and you buy through your own broker.',
  begin: [
    ['Tell the site about you', 'Open My preferences and answer the four quick questions (your goal, time frame and how you would handle a loss). Add anything you never want suggested, like oil companies or a market. Every list, pick and chatbot answer then follows it.', '#me'],
    ['Switch on Learn mode', 'Tap Learn mode at the top. Financial terms get underlined; tap one for a plain-English meaning and a worked example. Switch it off once you are comfortable.', '#help@j-g0'],
    ['Start with Today', 'Today shows the market in one paragraph, picks for you, the day\'s biggest movers and what to watch out for. Best ideas lists the strongest picks with the reason for each.', '#home'],
    ['Open one stock and read it top to bottom', 'Search any name, like DBS or Apple. Read the verdict and score, then "The call" (what to do and why), then "Business vs investment" (is it a good company, and is it a good price). The guide below walks through a stock page in order.', '#s-D05.SI'],
    ['Compare before you choose', 'Put two to ten stocks side by side on Compare. The verdict, scores, valuation and returns line up so the better option is easy to see.', '#compare'],
    ['Practise first with paper money', 'The Simulator gives you US$1 million that isn\'t real. Buy what you would buy, watch it for a few weeks, and read the advice on each holding. Mistakes here cost nothing.', '#sim'],
    ['Track what you own and set alerts', 'Add your real holdings under My desk. The bell at the top then flags big price moves, verdict changes, important news and earnings dates on everything you own or watch.', '#desk'],
    ['Ask the chatbot anything', 'Tap the orange round button. Ask "Is DBS a buy?", "What is a P/E ratio?", "Best dividend stocks in Singapore" or "Should I change anything in my portfolio?".', null]],
  analyse: [
    ['Verdict and score', 'The quick answer: how this stock ranks against similar ones in its market. Top 10% are Strong Buy, bottom 10% Strong Sell.', 'v'],
    ['The call', 'What to do now (buy, wait, hold, trim) with a suggested entry price, stop-loss and target.', 'call'],
    ['Business vs investment', 'Two separate scores: is it a good business (profits, growth, debt), and is it a good investment at today\'s price. A great company can still be too expensive.', 'sc'],
    ['Chart', 'The box under the chart says in plain words what the trend is doing. Price above its 200-day average usually means a healthy long-term trend.', 'c'],
    ['What others think', 'Analysts\' buy, hold and sell counts, their price targets, and whether trading volume is unusually high.', 'op'],
    ['Why, and the risks', 'The reasons behind the score, and what could go wrong. Read the risks before you buy, not after.', 'w'],
    ['Valuation models', 'Fair-value estimates from several methods. If most say the price is above fair value, there is less room for mistakes.', 'vm'],
    ['Financial health and earnings', 'Debt, cash flow and the last results. Rising earnings with manageable debt is what you want to see.', 'fh'],
    ['Trade plan', 'How much to buy so that a loss at the stop-loss stays small, and where to take profit.', 't']],
  routine: ['Check the bell and Today (2 minutes)', 'Read "Watch out" for anything you own (1 minute)', 'Open one idea and read The call and the risks (5 minutes)', 'If you would buy it, try it in the Simulator first, or compare it with what you already own'],
  mistakes: ['Buying on one headline or one big green day: check the full page first.', 'Putting most of your money in one stock: many investors cap a single holding at 10 to 20%.', 'No exit plan: decide your stop-loss before you buy.', 'Chasing what already jumped 50%: the Movers tab is for awareness, not a shopping list.', 'Skipping the Simulator: a few weeks of paper trading shows how you react to losses.']
};
const guideHTML = () => `<section class="card" id="j-begin"><h2>Beginner's guide: start here</h2><p class="sm">${esc(GUIDE.what)}</p>
  <h3>Your first session, step by step</h3><ol class="sm" style="padding-left:18px;margin:0;line-height:1.7">${GUIDE.begin.map(([t, d, h]) => `<li><b>${h ? `<a href="${h}">${esc(t)}</a>` : esc(t)}</b>: ${esc(d)}</li>`).join('')}</ol>
  <h3>A 10-minute routine once you're set up</h3><ol class="sm" style="padding-left:18px;margin:0;line-height:1.7">${GUIDE.routine.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
  <h3>Common beginner mistakes</h3><ul class="sm" style="padding-left:18px;margin:0;line-height:1.7">${GUIDE.mistakes.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>
 <section class="card" id="j-how" style="margin-top:12px"><h2>How to analyse a stock with this site</h2><p class="sm mut" style="margin-top:-4px">Open any stock and read these parts in this order. Example: <a href="#s-D05.SI">DBS</a>. The side bar on a stock page jumps straight to each one.</p>
  <ol class="sm" style="padding-left:18px;margin:0;line-height:1.7">${GUIDE.analyse.map(([t, d]) => `<li><b>${esc(t)}</b>: ${esc(d)}</li>`).join('')}</ol>
  <p class="sm" style="margin-top:8px"><b>Rule of thumb:</b> a good candidate has a Buy verdict, a strong business score, a price near or below fair value, an uptrend on the chart, and risks you understand. If two of those are missing, wait or look elsewhere.</p></section>`;
function avoidWhy(r) {
  if (!r) return null; const a = AV();
  if (a.t.includes(r.t)) return 'you avoid this stock';
  if (a.mk.includes(r.r)) return `you avoid ${REG[r.r]}`;
  if (r.sec && a.sec.includes(r.sec)) return `you avoid ${r.sec}`;
  for (const k of a.th) { const T = THEMES.find(x => x[0] === k); if (T && T[2](r)) return `you avoid ${T[1].toLowerCase()}`; }
  return null;
}
const avoided = r => !!avoidWhy(r);
// My preferences reach every list: avoided stocks are hidden (or shown dimmed when you choose 'show them')
const anyAvoid = () => { const a = AV(); return !!(a.t.length || a.sec.length || a.mk.length || a.th.length); };
const hideAv = () => anyAvoid() && store.get('id_hideav', true) !== false;
const prefOK = r => !hideAv() || !avoided(r);
const prefNote = rows => { if (!anyAvoid()) return ''; const n = rows.filter(avoided).length; if (!n) return '';
  return `<p class="xs mut prefnote">${hideAv() ? `${n} hidden because of <a href="#me@avoid">My preferences</a>. <a href="javascript:void 0" data-hideav="0">Show them</a>` : `${n} you avoid are shown dimmed. <a href="javascript:void 0" data-hideav="1">Hide them</a>`}</p>`; };
document.addEventListener('click', e => { const b = e.target.closest('[data-hideav]'); if (!b) return; e.preventDefault(); store.set('id_hideav', b.dataset.hideav === '1'); route(); });
function setAvoid(f) { PROF = {...(PROF || {}), avoid: f(AV())}; store.set('id_profile', PROF); }
function ptype() {
  if (!PROF || !PROF.goal) return {...PTYPES[2], markets: ['US', 'SG', 'JP', 'HK', 'CN'], income: false, set: false};
  const s = QUIZ.reduce((a, q) => a + (q.o.find(o => o[0] === PROF[q.k])?.[2] ?? 1), 0);
  const t = PTYPES.find(p => s <= p.max);
  return {...t, markets: PROF.markets?.length ? PROF.markets : ['US', 'SG'], income: PROF.goal === 'income', monthly: PROF.monthly, set: true};
}
function myPicks(regions, n = 10, exclude = []) {
  const P = ptype();
  return D.scr.filter(r => regions.includes(r.r) && (r.rt === 'Strong Buy' || r.rt === 'Buy') && (r.vol == null || r.vol <= P.vol) && !exclude.includes(r.t) && !avoided(r))
    .map(r => ({...r, adj: r.sc + (P.income && r.tags.includes('Dividend') ? 8 : 0) + (P.n === 'Conservative' && r.tags.includes('Blue chip') ? 6 : 0)}))
    .sort((a, b) => b.adj - a.adj).filter((r, i, arr) => arr.slice(0, i).filter(x => x.sec === r.sec && x.r === r.r).length < 2).slice(0, n);
}

// what each user's autopilot buys: their own rules (style, markets, filters, avoid list), best scores first
const STYLES = {balanced: ['Balanced: best overall score', null], value: ['Value: cheap vs peers', 'Value'], growth: ['Growth: fastest growers', 'Growth'],
  income: ['Income: dividend payers', 'Dividend'], momentum: ['Momentum: strongest trends', 'Momentum'], quality: ['Quality: strongest businesses', 'Quality'],
  calm: ['Low volatility: smoothest ride', 'Low volatility'], blue: ['Blue chips: biggest names', 'Blue chip']};
const AUTO0 = {markets: ['US', 'SG', 'JP'], n: 12, freq: 7, style: 'balanced', minSc: 60, perSec: 2, funds: false, cash: 3, cap: 15, weight: 'equal', stop: 0, take: 0, liq: 2e6, buyOnly: true};
const autoCfg = A => ({...AUTO0, ...(A || {})});
function enginePicks(A0) {
  const A = autoCfg(A0), tag = STYLES[A.style]?.[1];
  return D.scr.filter(r => A.markets.includes(r.r) && (A.funds || !isFund(r)) && (A.buyOnly ? ['Strong Buy', 'Buy'].includes(r.rt) : !r.rt.includes('Sell'))
      && (r.sc || 0) >= A.minSc && (r.dv || 0) >= A.liq && !avoided(r))
    .map(r => ({...r, adj: r.sc + (tag && (r.tags || []).includes(tag) ? 15 : 0)}))
    .sort((a, b) => b.adj - a.adj).filter((r, i, arr) => arr.slice(0, i).filter(x => x.sec === r.sec).length < A.perSec).slice(0, A.n);
}
// ------------------------------------------------------------ simulator state
// Two separate US$1M accounts: "me" (only you trade) and "auto" (the engine trades on autopilot)
const SIM0 = auto => ({cash: 1e6, pos: {}, orders: [], hist: [], start: null, opts: {}, auto: {...AUTO0, on: !!auto}, lastAuto: null, v: 3});
const SIMS = {auto: store.get('id_sim', null) || SIM0(true), me: store.get('id_sim_me', null) || SIM0(false)};
if (SIMS.auto.v !== 3) { SIMS.auto.auto.on = true; SIMS.auto.v = 3; store.set('id_sim', SIMS.auto); }   // the old single account was autopilot-driven: it becomes the engine's
SIMS.me.auto.on = false;
let SIM = SIMS.me, SIMK = 'me';
const useSim = k => { SIM = SIMS[k]; SIMK = k; };
const saveSim = () => store.set(SIMK === 'auto' ? 'id_sim' : 'id_sim_me', SIM);
const fx = c => (D.mk?.fx || {})[c] || 1;
const usdPx = t => { const r = BY[t]; return r ? r.px / fx(r.ccy) : null; };
function simValue() { let v = SIM.cash; for (const [t, p] of Object.entries(SIM.pos)) v += p.sh * (usdPx(t) || 0); for (const o of Object.values(SIM.opts || {})) v += optMark(o) * 100 * o.qty; return v; }
function trade(t, side, amtUsd, note = '') {
  const p = usdPx(t); if (!p) return toast('No price available');
  const fee = Math.max(1, amtUsd * 0.0005);
  if (side === 'BUY') {
    if (amtUsd + fee > SIM.cash + 0.01) return toast('Not enough cash');
    const sh = amtUsd / p, cur = SIM.pos[t] || {sh: 0, cost: 0};
    SIM.pos[t] = {sh: cur.sh + sh, cost: cur.cost + amtUsd}; SIM.cash -= amtUsd + fee;
  } else {
    const cur = SIM.pos[t]; if (!cur) return toast('You do not hold this');
    const sh = Math.min(cur.sh, amtUsd / p), val = sh * p, frac = sh / cur.sh;
    const basis = cur.cost * frac; SIM.realised = (SIM.realised || 0) + (val - fee - basis);   // locked-in gain or loss on what was sold
    cur.sh -= sh; cur.cost -= basis; SIM.cash += val - fee; if (cur.sh < 1e-6) delete SIM.pos[t];
    amtUsd = val;
  }
  SIM.orders.unshift({d: D.meta.asof, ts: Date.now(), t, side, usd: Math.round(amtUsd), px: BY[t].px, ccy: BY[t].ccy, rt: BY[t].rt, note});
  SIM.orders = SIM.orders.slice(0, 400); saveSim(); return true;
}
function snapshot() { const k0 = SIMK; ['me', 'auto'].forEach(k => { useSim(k); snap1(); }); useSim(k0); }
function snap1() {
  if (!D.meta) return; settleOpts(); const v = simValue();
  if (!SIM.start) SIM.start = {d: D.meta.asof, v, spx: D.mk.board.find(b => b.t === '^GSPC')?.px};
  const h = SIM.hist; if (!h.length || h[h.length - 1].d !== D.meta.asof) h.push({d: D.meta.asof, v: Math.round(v)}); else h[h.length - 1].v = Math.round(v);
  saveSim();
}
function autopilot(force) { const k0 = SIMK; useSim('auto'); try { return autopilot1(force); } finally { useSim(k0); } }
function autopilot1(force) {
  const A = autoCfg(SIM.auto); SIM.auto = A; if (!A.on && !force) return null;
  const log = [], skip = new Set();
  // safety rules run every time prices update: stop-loss and take-profit
  for (const [t, p] of Object.entries(SIM.pos)) {
    const v = p.sh * (usdPx(t) || 0), g = p.cost ? (v / p.cost - 1) * 100 : 0;
    if (A.stop > 0 && g <= -A.stop) { if (trade(t, 'SELL', v + 1, `Autopilot: stop-loss at ${pc(g, 1)}`)) { log.push(`Stop-loss ${t}`); skip.add(t); } }
    else if (A.take > 0 && g >= A.take) { if (trade(t, 'SELL', v + 1, `Autopilot: took profit at ${pc(g, 1)}`)) { log.push(`Took profit ${t}`); skip.add(t); } }
  }
  const last = SIM.lastAuto ? new Date(SIM.lastAuto) : null, now = new Date(D.meta.asof);
  if (!force && last && (now - last) / 864e5 < A.freq) { if (log.length) saveSim(); return log; }
  const P = enginePicks(A).filter(r => !skip.has(r.t)), picks = P.map(r => r.t);
  for (const t of Object.keys(SIM.pos)) {
    const r = BY[t];
    if (!r || r.rt.includes('Sell') || avoided(r) || (!picks.includes(t) && !['Strong Buy', 'Buy'].includes(r.rt))) { const v = SIM.pos[t].sh * (usdPx(t) || 0); if (trade(t, 'SELL', v + 1, avoided(r) ? 'Autopilot: on your avoid list' : 'Autopilot: rating dropped')) log.push(`Sold ${t}`); }
  }
  const total = simValue(), budget = total * (1 - A.cash / 100), capV = total * A.cap / 100;
  const wsum = P.reduce((s, r) => s + (A.weight === 'score' ? Math.max(r.sc - 40, 5) : 1), 0) || 1;
  for (const r of P) {
    const t = r.t, target = Math.min(capV, budget * (A.weight === 'score' ? Math.max(r.sc - 40, 5) : 1) / wsum);
    const cur = (SIM.pos[t]?.sh || 0) * (usdPx(t) || 0), diff = target - cur;
    if (diff > target * 0.15 && SIM.cash > diff) { if (trade(t, 'BUY', diff, 'Autopilot: top pick')) log.push(`Bought ${t}`); }
    else if (diff < -target * 0.25) { if (trade(t, 'SELL', -diff, 'Autopilot: trim to target')) log.push(`Trimmed ${t}`); }
  }
  SIM.lastAuto = D.meta.asof; saveSim(); return log;
}

function welcome() {
  $('#sheet').innerHTML = `<h2 style="font-size:22px">Welcome to Invest Desk</h2>
   <p class="sm mut" style="margin-top:-4px">Your analyst does the research every day. Here is how to use it:</p>
   ${[['Today', 'Your daily briefing: what happened, what it means, and your moves.'], ['Any stock', 'Search or tap a stock for its verdict first, then the reasons, risk, peers, earnings and news.'], ['Sectors', 'See which industries are leading or lagging in each market.'], ['Simulator', 'Practise with US$1M of paper money. Autopilot can trade it for you.']].map(([h, x], i) => `<div class="li"><span><div class="nm">${i + 1}. ${h}</div><div class="sub">${x}</div></span></div>`).join('')}
   <div class="row" style="margin-top:12px"><button class="pri" id="wskip">Start exploring</button></div>
   <p class="xs mut">Prices update live while markets are open. Educational tool, not financial advice.</p>`;
  $('#modal').hidden = false;
  const done = h => { store.set('id_welcomed', true); $('#modal').hidden = true; if (h) location.hash = h; };
  $('#wskip').onclick = () => done();
}

// ------------------------------------------------------------ boot
const setHH = () => { const th = $('.top').offsetHeight, h = th + ($('#tape')?.offsetHeight || 0); document.documentElement.style.setProperty('--th', th + 'px'); document.documentElement.style.setProperty('--hh', h + 'px'); document.documentElement.style.scrollPaddingTop = (h + 56) + 'px'; };
window.addEventListener('resize', setHH);
function errBox(title, text) { return `<section class="card" style="max-width:520px;margin:30px auto;text-align:center"><h2 style="border:0">${title}</h2><p class="sm">${text}</p><div class="row" style="justify-content:center;gap:8px"><button class="pri" data-reload>Try again</button><a href="#home"><button class="ghost">Go to Today</button></a></div></section>`; }
document.addEventListener('click', e => { if (e.target.closest('[data-reload]')) location.reload(); });
async function boot() {
  setHH();
  try {
    const [meta, scr, mk, news, brief, model, track] = await Promise.all(['meta', 'screener', 'markets', 'news', 'brief', 'model', 'track'].map(n => j(`data/${n}.json`).catch(() => null)));
    Object.assign(D, {meta, scr: scr?.rows || [], mk: mk || {board: [], sectors: [], fx: {}}, news: news?.items || [], newsTop: Object.assign({all: news?.top || []}, news?.top_by_region || {}), brief: brief || {}, model: model || {}, track});
    D.ai = await j('data/ai_brief.json').catch(() => null);
    D.ev = await j('data/evidence.json').catch(() => null);
    BY = Object.fromEntries(D.scr.map(r => [r.t, r]));
  } catch (e) { main.innerHTML = errBox('Market data didn\u2019t load', 'Check your connection and try again. If it keeps happening, the site may be mid-update; give it a minute.'); return; }
  if (!D.scr.length) { main.innerHTML = errBox('Market data is updating', 'The site is refreshing its prices right now. Try again in a minute.'); return; }
  $('#stamp').onclick = e => { if (!e.target.closest('a')) e.currentTarget.classList.toggle('open'); };
  $('#stamp').innerHTML = `<span class="live"><i class="dot"></i> Live prices</span> · analysis as of the ${esc(D.meta?.asof)} close, refreshed ${esc(ago(D.meta?.updated))} · ${D.scr.length.toLocaleString('en-US')} stocks across US, Singapore, Japan, Hong Kong and China${D.meta?.preview ? ' · <b>Preview build: US prices and models only. Fundamentals, Asian markets and live news switch on when it runs on GitHub.</b>' : ''}`;
  const age = (Date.now() - new Date(D.meta?.updated)) / 864e5;
  if (age > 4 && !D.meta?.preview) $('#stamp').innerHTML += ` · <b class="dn">Data is ${Math.floor(age)} days old: check the Actions tab on GitHub</b>`;
  if (!store.get('id_welcomed', false)) welcome();
  snapshot(); megaMenu();
  route();
}
window.addEventListener('hashchange', route);
// delegated clicks (no inline handlers, so a strict Content-Security-Policy can apply)
document.addEventListener('click', e => {
  const el = e.target.closest('[data-back],[data-go],[data-rewelcome]'); if (!el) return;
  if (el.hasAttribute('data-back')) history.back();
  else if (el.hasAttribute('data-rewelcome')) { localStorage.removeItem('id_welcomed'); location.reload(); }
  else location.hash = el.dataset.go;
});
const ROUTES = {};
function route() {
  if (!D.meta) return;
  const [h, anc] = (decodeURIComponent(location.hash.slice(1)) || 'home').split('@');   // "#page=arg@section" opens a page at a section
  let [v, arg] = h.includes('=') ? h.split('=') : [h, null];
  if (v.startsWith('s-')) { arg = v.slice(2); v = 's'; }
  if (v.startsWith('i-')) { arg = v.slice(2); v = 'i'; }
  const fn = ROUTES[v] || ROUTES.home;
  { const dec = x => { try { return decodeURIComponent(x); } catch { return x; } }, h = dec(location.hash), base = h.split('@')[0];   // highlight the current page inside the drop-down menus too
    $$('.mmp a').forEach(a => { const x = dec(a.getAttribute('href')); a.classList.toggle('here', x === h || (x === base && !$$('.mmp a').some(y => dec(y.getAttribute('href')) === h))); }); }
  $$('.tabs > a, .tabs > .mm > a, .btab a').forEach(a => { const m = a.getAttribute('href').slice(1); m === v || (v === 's' && m === 'markets') || (['explore', 'mk', 'list', 'scan', 'bt', 'radar', 'i', 'calendar'].includes(v) && m === 'markets') || (['journal', 'alerts', 'me', 'pf'].includes(v) && m === 'desk') || (v === 'lab' && m === 'help') || (v === 'calendar' && m === 'markets') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const TITLES = {home: 'Today', ideas: 'Best ideas', explore: 'Explore', markets: 'Markets', news: 'News', sim: 'Simulator', compare: 'Compare', me: 'Preferences', evidence: 'Evidence', help: 'Help', more: 'More', account: 'My account', admin: 'Admin inbox', terms: 'Terms of use', privacy: 'Privacy', mk: 'Market', list: 'List', sectors: 'Sectors', i: 'Index'};
  document.title = `${v === 's' ? (BY[arg]?.n || arg) : (TITLES[v] || 'Today')} · Invest Desk`;
  useSim('me'); window.scrollTo(0, 0); if (window.IDK) window.IDK.cur = null;
  Promise.resolve(fn(arg)).then(() => { hideEmpty(main); autoFold(v, arg); balanceCols(); setTimeout(balanceCols, 900); learnMark(); setTimeout(learnMark, 1500);
    if (anc) { const go = () => { const t = document.getElementById(anc); if (!t) return; document.querySelectorAll('.tabnav').forEach(n => n._reveal && n._reveal(t)); t.classList.remove('shut');
      window.scrollTo({top: t.getBoundingClientRect().top + scrollY - topGap()}); }; setTimeout(go, 120); setTimeout(go, 700); } main.focus({preventScroll: true}); }).catch(err => { console.error(err); main.innerHTML = errBox('Something went wrong on this page', 'Try again. If it keeps happening, go back to Today.'); });
}

// ------------------------------------------------------------ legal
ROUTES.terms = () => { main.innerHTML = `<h1>Terms of use</h1><section class="card legal">
  <p><b>For education and research only.</b> Invest Desk is a personal analysis tool. Nothing on it is financial, investment, tax or legal advice, or a recommendation to buy or sell any security. Ratings, scores, forecasts and trade plans are produced by models and can be wrong.</p>
  <p><b>No guarantee.</b> Past performance, including backtests and the simulator, does not predict future results. Prices are end-of-day or delayed snapshots and may be incomplete or inaccurate. Check figures with your broker before acting.</p>
  <p><b>Your decisions are yours.</b> You are responsible for any investment you make. Consider your circumstances and, where appropriate, speak to a licensed financial adviser.</p>
  <p><b>Practice money only.</b> The simulator uses imaginary money. No real orders are ever placed.</p>
  <p><b>Accounts.</b> Anyone can browse. Accounts are optional, need two-step sign-in, and are approved by the site owner, who may remove one at any time.</p>
  <p><b>Data sources.</b> Market data from Yahoo Finance, SGX, Google Finance, exchange listings and public news feeds, used for personal, non-commercial analysis.</p></section>`; };
ROUTES.privacy = () => { main.innerHTML = `<h1>Privacy</h1><section class="card legal">
  <p><b>Without an account</b>, nothing about you leaves your device. Favourites, your profile and both simulator portfolios are stored in your browser only.</p>
  <p><b>With an account</b>, your email, username, favourites, profile and simulator portfolios are stored in a private database (Supabase, Tokyo region). Database rules allow only you to read or change your own data, and only after your two-step code. Passwords are stored as one-way hashes by Supabase; Invest Desk never sees them.</p>
  <p><b>No tracking.</b> No analytics, ads, cookies for tracking, or third-party trackers. Links to news sites don't tell them which page you came from.</p>
  <p><b>Delete anytime.</b> In My account, "Delete my saved data" removes your saved data from the server. The owner can remove an account on request.</p></section>`; };


// ------------------------------------------------------------ search
const qi = $('#q'), qs = $('#qs');
qi.addEventListener('input', () => {
  const s = qi.value.trim().toLowerCase(); if (!s) { qs.hidden = true; return; }
  const res = D.scr.filter(r => r.t.toLowerCase().startsWith(s) || r.n.toLowerCase().includes(s)).sort((a, b) => (b.t.toLowerCase() === s) - (a.t.toLowerCase() === s) || (b.mc || 0) - (a.mc || 0)).slice(0, 12);
  qs.innerHTML = res.map(r => `<a href="#s-${esc(r.t)}"><span><b>${esc(r.n)}</b><div class="xs mut">${esc(r.t)} · ${esc(REG[r.r])}</div></span><span>${pill(r.rt)}</span></a>`).join('') || '<div class="empty">No match</div>';
  qs.hidden = false;
});
qs.addEventListener('click', () => { qs.hidden = true; qi.value = ''; });
document.addEventListener('click', e => { if (!e.target.closest('.search')) qs.hidden = true; });

// shared row renderers
const quoteRow = r => `<a class="quote${avoided(r) ? ' avd' : ''}" href="#s-${esc(r.t)}" ${avoided(r) ? `title="Avoided: ${esc(avoidWhy(r))}"` : ''}><span style="display:flex;gap:10px;align-items:center;min-width:0">${logo(r.n, r.web, 30, r.t)}<span style="min-width:0"><div class="nm">${esc(r.n)}</div><div class="sub">${avoided(r) ? '<span class="avtag">avoided</span> ' : ''}${esc(r.t)} · ${esc(r.sec || '')}${r.tags?.length ? ' · ' + esc(r.tags.slice(0, 2).join(', ')) : ''}</div></span></span><span class="spk">${Charts.spark(r.sp)}</span><span class="px">${px(r.px, r.ccy)}<div class="${cls(r.d1)} xs">${pc(r.d1, 2)}</div></span><span style="text-align:right">${pill(r.rt)}<div class="xs mut m">${r.sc ?? '–'}</div></span></a>`;
const tileOf = b => `<a class="tile" href="#i-${esc(b.t)}"><div class="n">${esc(b.n)}</div><div class="p">${b.u === '%' ? num(b.px, 2) + '%' : num(b.px, b.px < 10 ? 3 : 2)}</div><div class="xs m ${cls(b.d1)}">${pc(b.d1, 2)} today · ${pc(b.m1)} 1M</div>${Charts.spark(b.sp.slice(-60), 150, 30)}</a>`;


// ------------------------------------------------------------ INSIGHT HELPERS
function expOut(r) { const cal = D.model?.calibration || []; if (r?.ml == null || !cal.length) return null; const d = Math.min(10, Math.floor(r.ml / 10) + 1); const c = cal.find(x => x.decile === d); return c ? c.avg_excess * 100 : null; }
function why1(r) {
  const p = [];
  if (r.fv >= 70) p.push('cheap vs peers'); else if (r.fv != null && r.fv <= 30) p.push('expensive');
  if (r.fq >= 70) p.push('high quality'); else if (r.fq != null && r.fq <= 30) p.push('weak finances');
  if (r.fg >= 70) p.push('fast growth'); else if (r.fg != null && r.fg <= 30) p.push('slowing growth');
  if (r.ml >= 70) p.push('strong price trend'); else if (r.ml != null && r.ml <= 30) p.push('weak trend');
  if (r.up != null && r.up > 20) p.push(`analysts see ${pc(r.up, 0)}`);
  if (r.vr > 1.3) p.push('volume surging');
  if (r.rsi > 72) p.push('overbought'); else if (r.rsi && r.rsi < 30) p.push('oversold');
  if (r.ed) p.push('earnings ' + r.ed);
  return p.slice(0, 3).join(' · ') || (r.tags || []).slice(0, 2).join(' · ');
}
function moveCall(r) {
  // will today's mover keep going?
  const buy = r.rt.includes('Buy'), sell = r.rt.includes('Sell');
  if ((r.d1 || 0) < 0) return buy ? ['Bounce candidate', 'up', 'Fell today but the engine rates it ' + r.rt + ': a dip to consider buying.'] : sell ? ['Likely to keep falling', 'dn', 'Weak across the board: avoid catching the falling knife.'] : ['Wait and see', 'mut', 'No strong edge either way.'];
  return buy ? ['Can keep running', 'up', 'Strength backed by a ' + r.rt + ' rating; buy pullbacks rather than chasing.'] : sell ? ['Likely to fade', 'dn', 'Rally in a ' + r.rt + '-rated name: a chance to sell into strength.'] : ['Wait and see', 'mut', 'Move not confirmed by the scores.'];
}
function optPlay(r) {
  const p = plan(r); if (!p) return null;
  return {r, side: p.side, text: p.opt};
}

// ------------------------------------------------------------ TODAY
ROUTES.home = arg => {
  const B = D.brief || {}, P = ptype();
  const pulse = ['^GSPC', '^IXIC', '^DJI', '^STI', '^N225', '^HSI', '000001.SS', '^VIX', '^TNX', 'SGD=X', 'GC=F', 'BZ=F', 'BTC-USD'].map(t => D.mk.board.find(b => b.t === t)).filter(Boolean);
  // three personal moves
  const moves = [];
  const held = Object.keys(SIM.pos);
  const bad = held.map(t => BY[t]).filter(r => r && ['Sell', 'Strong Sell'].includes(r.rt));
  if (bad.length) moves.push({h: `Sell ${bad[0].n}`, t: bad[0].t, x: `It is now rated ${bad[0].rt} (score ${bad[0].sc}). In your simulator you still hold it.`, act: 'sell'});
  const best = myPicks(P.markets, 3, held);
  best.slice(0, 3 - moves.length).forEach(r => moves.push({h: `Buy ${r.n}`, t: r.t, x: `${r.rt}, score ${r.sc}/100 in ${REG[r.r]}. ${r.tags.length ? 'Fits: ' + r.tags.slice(0, 3).join(', ') + '.' : ''} 1M ${pc(r.m1)}.`, act: 'buy'}));
  const picksTabs = Object.keys(REG).filter(k => (B.picks?.[k] || []).length);
  const TABS = [['you', 'For you'], ['ideas', 'Best ideas'], ['move', 'Movers'], ['watch', 'Watch out']];
  if (arg === 'news') { location.replace('#news'); return; }
  if (arg === 'picks') arg = 'ideas';
  const tab0 = TABS.some(t => t[0] === arg) ? arg : sessionStorage.getItem('id_htab') || 'you';
  main.innerHTML = `
  <section class="card note">
   <div class="row between"><span class="regime">${esc(B.regime || '')} market</span><span class="xs" style="opacity:.85">Analyst note · ${esc(D.meta.asof)}</span></div>
   <h1 style="margin-top:8px">${esc(B.headline || 'Market update')}</h1>
   ${(B.lead || []).slice(0, 2).map(l => `<p class="lead">${esc(l)}</p>`).join('')}
   <div class="stance"><b>What I'd do:</b> ${esc(B.stance || '')}</div>
  </section>
  <div id="regbox"></div>
  <div class="seg htabs" id="htabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-k="${k}" aria-pressed="${k === tab0}">${l}</button>`).join('')}</div>
  <div class="hpanel" data-p="you">
   <div class="grid g2"><div class="col">
    <section class="card"><h2>Your moves today <span class="xs mut" style="font-weight:400">${P.set ? `${esc(P.n.toLowerCase())} investor · ${esc(P.markets.join(', '))}` : `<a href="#me">set your preferences</a> to personalise`}</span></h2>
     ${moves.map((m, i) => `<div class="li"><span><div class="nm">${i + 1}. <a href="#s-${esc(m.t)}">${esc(m.h)}</a></div><div class="sub">${esc(m.x)}</div></span><span class="r"><button class="${m.act === 'sell' ? 'sell' : 'buy'}" data-ticket="${esc(m.t)}" data-side="${m.act === 'sell' ? 'SELL' : 'BUY'}">${m.act === 'sell' ? 'Sell' : 'Buy'}</button></span></div>`).join('') || '<div class="empty">No clear moves today. Hold your plan.</div>'}
    </section>
    ${watchCard()}
   </div><div class="col">
    <section class="card"><div class="row between"><h2 style="margin:0">Decision board</h2><span class="xs mut">${esc(P.markets.map(k => REG[k]).join(', '))}</span></div>
     <div class="seg" id="dtabs" style="margin:10px 0 6px">${[['buy', 'Buy now'], ['sell', 'Sell / avoid'], ['opt', 'Options plays'], ['win', 'Winners'], ['lose', 'Losers']].map(([k, l], i) => `<button data-k="${k}" aria-pressed="${i === 0}">${l}</button>`).join('')}</div>
     <p class="xs mut" id="dnote" style="margin:0 0 4px"></p><div id="dlist"></div></section>
   </div></div>
  </div>
  <div class="hpanel" data-p="ideas" hidden><div id="ideasbox"></div><div style="margin-top:12px">${trackCard()}</div></div>
  <div class="hpanel" data-p="move" hidden>
   <div class="grid g2"><div class="col">
    <section class="card"><h2>What's moving and what to do</h2>
     ${(B.highlights || []).map((h, i) => `<div class="li${i >= 6 ? ' more' : ''}" style="align-items:start"><span><div class="row"><a class="nm" href="#s-${esc(h.t)}">${esc(h.n)}</a><span class="m ${cls(h.d1)}">${pc(h.d1)}</span><span class="xs mut">${esc(REG[h.r])}</span></div>
       ${h.news ? `<div class="sm">${esc(h.news.title)} <span class="xs mut">${esc(h.news.src)}</span></div>` : ''}
       <div class="sm callout" style="margin-top:6px"><b>What you can do:</b> ${esc(h.do)}</div></span><span class="r">${pill(h.rt)}<div class="xs mut m">score ${h.sc ?? '–'}</div></span></div>`).join('') || '<div class="empty">No highlights yet.</div>'}
     ${(B.highlights || []).length > 6 ? `<button class="ghost showmore" style="width:100%;margin-top:8px">Show ${(B.highlights || []).length - 6} more</button>` : ''}
    </section>
   </div><div class="col">
    <section class="card"><h2>Most traded and biggest movers</h2>
     <div class="seg" id="atabs">${Object.keys(REG).filter(k => (B.active?.[k] || B.gainers?.[k] || []).length).map((k, i) => `<button data-k="${k}" aria-pressed="${i === 0}">${esc(REG[k])}</button>`).join('')}</div>
     <div class="seg" id="akind" style="margin-top:6px"><button data-k="active" aria-pressed="true">Most traded</button><button data-k="gainers">Gainers</button><button data-k="losers">Losers</button></div>
     <div id="alist" style="margin-top:8px"></div></section>
   </div></div>
  </div>
  <div class="hpanel" data-p="watch" hidden>
   <div class="grid g2"><div class="col">
    <section class="card"><h2>Take note</h2>${(B.watch || []).map(w => `<div class="li"><span><div class="nm">${w.t ? `<a href="#s-${esc(w.t)}">${esc(w.h)}</a>` : esc(w.h)}</div><div class="sub" style="white-space:normal;display:block">${esc(w.x)}</div></span></div>`).join('') || '<div class="empty">Nothing unusual flagged.</div>'}</section>
   </div><div class="col">
    <section class="card"><h2>Avoid for now</h2><p class="sm mut" style="margin-top:-4px">The weakest names the engine sees in each market, and why.</p>${Object.entries(B.avoid || {}).flatMap(([k, a]) => a.slice(0, 2).map(r => ({...(BY[r.t] || r), k}))).slice(0, 10).map(r => `<a class="li" href="#s-${esc(r.t)}" style="align-items:start"><span><div class="nm">${esc(r.n)} <span class="xs mut">${esc(r.t)} · ${esc(REG[r.k])}</span></div><div class="sm" style="margin-top:3px">${esc(avoidSummary(r))}</div><div class="sub">1M ${pc(r.m1)} · 1Y ${pc(r.y1)}${r.pe ? ` · P/E ${num(r.pe, 1)}` : ''}${r.vol != null ? ` · swings ${r.vol}% a year` : ''}</div></span><span class="r">${pill(r.rt)}<div class="xs mut m">score ${r.sc ?? '–'}</div></span></a>`).join('') || '<div class="empty">Nothing to flag.</div>'}</section>
   </div></div>
  </div>`;
  let ideasDone = false;
  const showTab = k => { sessionStorage.setItem('id_htab', k); $$('#htabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); $$('.hpanel').forEach(p => p.hidden = p.dataset.p !== k);
    if (k === 'ideas' && !ideasDone) { ideasDone = true; ideasRender($('#ideasbox')); } if (k === 'ideas') drawTrack(); balanceCols();
    if (location.hash.split('@')[0] !== '#home=' + k) history.replaceState(null, '', '#home=' + k); };
  $('#htabs').onclick = e => { const b = e.target.closest('[data-k]'); if (b) showTab(b.dataset.k); };
  const inMk = D.scr.filter(r => P.markets.includes(r.r) && r.cls !== 'Fund');
  const bigM = r => (r.mc || 0) > 0 ? r.mc / fx(r.ccy) > 5e9 : true;
  const drow = (r, extra) => { const e = expOut(r); return `<a class="li" href="#s-${esc(r.t)}"><span><div class="nm">${esc(r.n)} <span class="xs mut">${esc(r.t)}</span></div><div class="sub">${extra || esc(why1(r))}</div></span><span class="r">${pill(r.rt)}<div class="xs m ${cls(e)}">${e != null ? '3M ' + pc(e) + ' vs mkt' : pc(r.d1, 2)}</div></span></a>`; };
  const DB = {
    buy: ['Highest scores in your markets, diversified by sector. 3M figure = how stocks with similar signals did vs the market in testing.', () => myPicks(P.markets, 8).map(r => drow(r)).join('')],
    sell: ['Weakest large companies. If you own these, consider selling; if not, avoid.', () => inMk.filter(r => r.rt.includes('Sell') && bigM(r)).sort((a, b) => a.sc - b.sc).slice(0, 8).map(r => drow(r, `<span class="dn"><b>Why avoid:</b></span> ${esc(avoidSummary(r))}`)).join('')],
    opt: ['Directional ideas from the trade plans. Check live premiums in Moomoo; options can lose 100% of what you pay.', () => [...inMk.filter(r => r.rt === 'Strong Buy' && bigM(r)).sort((a, b) => b.sc - a.sc).slice(0, 4), ...inMk.filter(r => r.rt === 'Strong Sell' && bigM(r)).sort((a, b) => a.sc - b.sc).slice(0, 4)].map(optPlay).filter(Boolean).map(o => drow(o.r, `<b class="${o.side === 'Long' ? 'up' : 'dn'}">${o.side === 'Long' ? 'Calls / sell puts' : 'Puts / bear spreads'}:</b> ${esc(o.text.split(': ')[1] || o.text)}`)).join('')],
    win: ["Today's biggest gainers among large companies, and whether the move is likely to last.", () => inMk.filter(r => bigM(r) && r.d1 != null).sort((a, b) => b.d1 - a.d1).slice(0, 8).map(r => { const [l, c, x] = moveCall(r); return drow(r, `<b class="${c}">${pc(r.d1, 2)} · ${l}</b> ${esc(x)}`); }).join('')],
    lose: ["Today's biggest losers among large companies: bounce or more pain?", () => inMk.filter(r => bigM(r) && r.d1 != null).sort((a, b) => a.d1 - b.d1).slice(0, 8).map(r => { const [l, c, x] = moveCall(r); return drow(r, `<b class="${c}">${pc(r.d1, 2)} · ${l}</b> ${esc(x)}`); }).join('')],
  };
  const showD = k => { $('#dnote').textContent = DB[k][0]; $('#dlist').innerHTML = DB[k][1]() || '<div class="empty">Nothing qualifies today.</div>'; };
  $('#dtabs').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; $$('#dtabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); showD(b.dataset.k); };
  showD('buy');
  const showP = k => { if (!$('#plist')) return; $('#plist').innerHTML = (B.picks?.[k] || []).map(r => BY[r.t] || r).filter(r => !avoided(r)).map(quoteRow).join('') || '<div class="empty">Everything here is on your avoid list.</div>'; };
  $('#ptabs')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; $$('#ptabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); showP(b.dataset.k); });
  if (picksTabs[0]) showP(picksTabs.find(k => P.markets.includes(k)) || picksTabs[0]);
  const SD = {'Value': 'Cheap versus sector peers on earnings, cash flow and book value (Fama-French value).', 'Momentum': 'Top 20% 12-month momentum and above the 200-day average.', 'Quality': 'High profitability, strong margins, low debt (quality-minus-junk style).', 'Growth': 'Revenue and earnings growing faster than peers.', 'Blue chip': 'Largest companies with solid quality and below-average volatility.', 'Dividend': 'Top-quartile dividend yield with acceptable quality.', 'Magic formula': "Greenblatt's formula: high earnings yield + high return on capital.", 'Piotroski 7+': 'F-score of 7-9: financial health improving on most of 9 accounting tests.', 'Low volatility': 'The calmest 20% of stocks.', 'Oversold': 'RSI below 32 but the engine still scores it well: possible bounce.'};
  const showS = k => { if (!$('#slist')) return; $('#sdesc').textContent = SD[k] || ''; $('#slist').innerHTML = (B.strategies?.[k] || []).map(r => BY[r.t] || r).filter(r => !avoided(r)).map(quoteRow).join('') || '<div class="empty">No stocks pass this screen today.</div>'; };
  $('#stabs')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; $$('#stabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); showS(b.dataset.k); });
  const fk = Object.keys(B.strategies || {})[0]; if (fk) showS(fk);
  let aReg = $('#atabs button')?.dataset.k, aKind = 'active';
  const showA = () => { const L = (B[aKind]?.[aReg] || []).map(r => BY[r.t] || r); $('#alist').innerHTML = L.map(r => quoteRow(r).replace('</span></a>', `${aKind === 'active' && r.dv ? `<div class="xs mut">${big(r.dv, 'USD')} traded</div>` : ''}</span></a>`)).join('') || '<div class="empty">No data for this market yet.</div>'; };
  $('#atabs')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; aReg = b.dataset.k; $$('#atabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); showA(); });
  $('#akind')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; aKind = b.dataset.k; $$('#akind button').forEach(x => x.setAttribute('aria-pressed', x === b)); showA(); });
  if (aReg) showA();
  showTab(tab0); fillRegime();
};
function trackCard() {
  const T = D.track; if (!T || !T.hist?.length) return '';
  const h = T.hist, v0 = T.start?.v || 1e6, r = (h[h.length - 1].v / v0 - 1) * 100;
  const b0 = T.start?.bench?.['^GSPC'], b1 = h[h.length - 1].b?.['^GSPC'], br = b0 && b1 ? (b1 / b0 - 1) * 100 : null;
  return `<section class="card"><h2>Engine's own US$1M portfolio</h2><p class="sm mut" style="margin-top:-4px">Live since ${esc(T.start?.d)}: holds the top 20 large-cap Buy ratings, rebalanced weekly. This is the honest scoreboard.</p>
   <div class="row" style="gap:18px"><div><div class="xs mut">Engine</div><div class="big ${cls(r)}" style="font-size:24px">${pc(r, 2)}</div></div><div><div class="xs mut">S&amp;P 500</div><div class="big ${cls(br)}" style="font-size:24px">${pc(br, 2)}</div></div></div>
   <div class="fig sm" id="trk" style="height:150px;margin-top:8px"></div></section>`;
}
function drawTrack() {
  const el = $('#trk'), T = D.track; if (!el || !T) return;
  const s = [{name: 'Engine', color: 'var(--br)', bold: true, pts: T.hist.map(x => [x.d, x.v])}, {name: 'S&P 500', color: 'var(--mut)', dash: true, pts: T.hist.map(x => [x.d, x.b?.['^GSPC']])}];
  Charts.compare(el, s, {label: 'Engine portfolio vs S&P 500'});
}
function watchCard() {
  const W = store.get('id_watch', []); if (!W.length) return '';
  return `<section class="card"><h2>Your watchlist</h2>${W.map(t => BY[t]).filter(Boolean).map(quoteRow).join('')}</section>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ticket]'); if (b) { e.preventDefault(); ticket(b.dataset.ticket, b.dataset.side || 'BUY'); } });

// ------------------------------------------------------------ MARKETS
let MS = {view: 'stocks', reg: 'All', idx: 'All', strat: 'All', rt: 'All', sort: 'sc', q: '', lim: 60};
ROUTES.markets = arg => {
  if (!arg || arg === 'home') return ROUTES.explore();
  MS.view = arg;
  main.innerHTML = `<h1>Markets</h1>
  <div class="seg" id="mview"><a href="#markets"><button>Overview</button></a><button data-v="stocks">All stocks</button><button data-v="macro">Indices, rates, FX, commodities</button><button data-v="sectors">Sectors &amp; industries</button><button data-v="econ">Economy</button></div>
  <div id="mbody" style="margin-top:12px"></div>`;
  const setV = v => { MS.view = v; $$('#mview button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); ({stocks: mStocks, macro: mMacro, sectors: mSectors, econ: mEcon})[v](); };
  $('#mview').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setV(b.dataset.v); };
  setV(MS.view);
};
function mStocks() {
  const idxs = ['All', ...Object.keys(IDX_SYM), 'Popular', 'China A leaders'];
  const strats = ['All', 'Value', 'Momentum', 'Quality', 'Growth', 'Blue chip', 'Dividend', 'Magic formula', 'Piotroski 7+', 'Low volatility', 'Oversold'];
  $('#mbody').innerHTML = `<div class="card">
   <div class="chips" id="mreg">${['All', ...Object.keys(REG)].map(k => `<button data-k="${k}" aria-pressed="${MS.reg === k}">${k === 'All' ? 'All markets' : esc(REG[k])}</button>`).join('')}</div>
   <div class="row" style="margin:8px 0">
    <select id="midx" aria-label="Index">${idxs.map(k => `<option ${MS.idx === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <select id="mstr" aria-label="Strategy">${strats.map(k => `<option ${MS.strat === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <select id="mrt" aria-label="Verdict">${['All', 'Strong Buy', 'Buy', 'Hold', 'Sell', 'Strong Sell'].map(k => `<option ${MS.rt === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
    <select id="msort" aria-label="Sort">${[['sc', 'Best score'], ['dv', 'Most traded today'], ['d1', 'Top gainers today'], ['d1a', 'Top losers today'], ['m1', '1-month return'], ['ytd', 'Year to date'], ['mc', 'Largest'], ['dy', 'Highest dividend'], ['pe', 'Lowest P/E'], ['vr', 'Volume surge']].map(([k, l]) => `<option value="${k}" ${MS.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input id="mq" type="search" placeholder="Filter by name or sector" value="${esc(MS.q)}" style="flex:1 1 200px">
   </div>
   <div class="xs mut" id="mcount"></div><p class="xs mut" style="margin:2px 0 6px">Need exact rules (P/E under 15, yield over 4% and so on)? Use the <a href="#scan">opportunity scanner</a>.</p><div id="mlist"></div><div style="text-align:center;margin-top:10px"><button id="mmore" class="ghost">Show more</button></div></div>`;
  const run = () => {
    let r0 = D.scr.filter(x => (MS.reg === 'All' || x.r === MS.reg) && (MS.idx === 'All' || x.idx.includes(MS.idx)) && (MS.strat === 'All' || x.tags.includes(MS.strat)) && (MS.rt === 'All' || x.rt === MS.rt)), r = r0.filter(prefOK);
    if (MS.q) { const q = MS.q.toLowerCase(); r = r.filter(x => x.n.toLowerCase().includes(q) || x.t.toLowerCase().includes(q) || (x.sec || '').toLowerCase().includes(q) || (x.ind || '').toLowerCase().includes(q)); }
    const k = MS.sort, key = {d1a: x => -(x.d1 ?? 0), pe: x => -(x.pe > 0 ? x.pe : 1e9)}[k] || (x => x[k] ?? -1e18);
    r.sort((a, b) => key(b) - key(a));
    $('#mcount').innerHTML = `${r.length} stocks` + (r0.length > r.length ? ` <span class="xs mut">(${r0.length - r.length} hidden by <a href="#me@avoid">My preferences</a>, <a href="javascript:void 0" data-hideav="0">show</a>)</span>` : '');
    $('#mlist').innerHTML = r.slice(0, MS.lim).map(quoteRow).join('') || '<div class="empty">No stocks match.</div>';
    $('#mmore').hidden = r.length <= MS.lim;
  };
  $('#mreg').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; MS.reg = b.dataset.k; MS.lim = 60; $$('#mreg button').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); };
  $('#midx').onchange = e => { MS.idx = e.target.value; run(); }; $('#mstr').onchange = e => { MS.strat = e.target.value; run(); };
  $('#mrt').onchange = e => { MS.rt = e.target.value; run(); }; $('#msort').onchange = e => { MS.sort = e.target.value; run(); };
  $('#mq').oninput = e => { MS.q = e.target.value; run(); }; $('#mmore').onclick = () => { MS.lim += 80; run(); };
  run();
}
// ---- Economy: official data (FRED) with source, date and staleness, the yield curve, and how sectors react to macro moves
function lineSVG(series, {w = 260, h = 70, zero = false} = {}) {
  const S = series.filter(s => s.pts.length > 1); if (!S.length) return '';
  const xs = S.flatMap(s => s.pts.map(p => p[0])), ys = S.flatMap(s => s.pts.map(p => p[1])).concat(zero ? [0] : []);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), dy = (y1 - y0) || 1;
  const X = x => 4 + (x - x0) / ((x1 - x0) || 1) * (w - 8), Y = y => h - 4 - (y - y0) / dy * (h - 8);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="chart">${zero && y0 < 0 && y1 > 0 ? `<line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--ln)" stroke-dasharray="3 3"/>` : ''}${S.map(s => `<polyline fill="none" stroke="${s.c}" stroke-width="${s.sw || 1.6}" points="${s.pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}"/>`).join('')}</svg>`;
}
let MACRO = null;
async function mEcon() {
  const el = $('#mbody'); el.innerHTML = '<div class="card"><p class="mut">Loading economic data…</p></div>';
  try { MACRO = MACRO || await j('data/macro.json'); } catch { el.innerHTML = '<div class="card"><p class="mut">Economic data has not been published yet. It arrives with the next twice-daily update.</p></div>'; return; }
  const M = MACRO, reg = {};
  (M.series || []).forEach(s => (reg[s.region] = reg[s.region] || []).push(s));
  const row = s => {
    const pts = s.hist.map(([d, v]) => [Date.parse(d), v]);
    const ch = s.prev != null ? s.last - s.prev : null;
    return `<div class="econ"><div class="row between"><span><b>${esc(s.name)}</b> <a class="xs mut" href="${url(s.url)}" target="_blank" rel="noopener">${esc(s.source)}</a></span><span class="n" style="font-size:1.15rem"><b>${s.last}${s.unit === '%' || s.unit === '% a year' ? '%' : ''}</b> <span class="xs mut">${s.unit === 'k' ? 'thousand' : s.unit === 'index' ? 'index' : ''}</span></span></div>
     ${lineSVG([{pts, c: 'var(--br)'}], {zero: true})}
     <div class="row between xs"><span class="mut">${esc(s.why)}</span></div>
     <div class="row xs" style="gap:12px"><span>Latest: <b>${esc(s.date)}</b>${s.stale ? ' <span class="dn">(old: the source has not updated)</span>' : ''}</span>${ch != null ? `<span>vs previous: <b>${ch > 0 ? '+' : ''}${ch.toFixed(2)}</b></span>` : ''}${s.year_ago != null ? `<span>a year earlier: <b>${s.year_ago}</b></span>` : ''}</div></div>`;
  };
  const C = M.curve;
  const cpts = k => (C?.[k] || []).map(([lab, v], i) => [i, v]).filter(p => p[1] != null);
  const S = M.sector_sensitivity || [];
  const sig = (v, t) => `<td class="n ${Math.abs(t) >= 2 ? cls(v) : 'mut'}">${v > 0 ? '+' : ''}${v.toFixed(1)}%${Math.abs(t) >= 2 ? '' : '<span class="xs"> ~</span>'}</td>`;
  el.innerHTML = `${C ? `<section class="card" style="margin-bottom:12px"><h2>US Treasury yield curve</h2><p class="sm mut" style="margin-top:-4px">Yields by maturity on ${esc(C.date)} (<b style="color:var(--br)">now</b>), 6 months ago (<b style="color:var(--mut)">grey</b>) and a year ago (<b style="color:#7aa2f7">blue</b>). When short rates sit above long rates the curve is inverted. Source: <a href="${url(C.url)}" target="_blank" rel="noopener">US Treasury</a>.</p>
    ${lineSVG([{pts: cpts('1y_ago'), c: '#7aa2f7', sw: 1.2}, {pts: cpts('6m_ago'), c: 'var(--mut)', sw: 1.2}, {pts: cpts('now'), c: 'var(--br)', sw: 2.4}], {w: 600, h: 150})}
    <div class="row between xs mut">${(C.now || []).map(([l, v]) => `<span>${l}<br><b style="color:var(--ink)">${v ?? '–'}</b></span>`).join('')}</div></section>` : ''}
   ${Object.entries(reg).map(([r, a]) => `<section class="card" style="margin-bottom:12px"><h2>${esc(r)} economy</h2><div class="grid g2e">${a.map(row).join('')}</div></section>`).join('')}
   ${(M.missing || []).length ? `<p class="xs mut">Not available this time: ${M.missing.map(m => esc(m.region + ' ' + m.name)).join(', ')}. Shown as missing rather than guessed.</p>` : ''}
   ${S.length ? `<section class="card" style="margin-bottom:12px"><h2>How US sectors react to the economy</h2><p class="sm mut" style="margin-top:-4px">Over the last ${S[0].months} months, each sector's monthly return beyond the S&amp;P 500 when the 10-year yield rose 1 point, oil rose 10% or the dollar rose 5%. Faded values marked ~ are not statistically reliable (|t| under 2). Past relationships can change.</p>
    <div class="scroll"><table><thead><tr><th>Sector</th><th class="n">10-year yield +1 pt</th><th class="n">Oil +10%</th><th class="n">Dollar +5%</th></tr></thead><tbody>${S.map(s => `<tr><td><a href="#s=${encodeURIComponent(s.sym)}">${esc(s.name)}</a> <span class="xs mut">${esc(s.sym)}</span></td>${sig(s.rate, s.rate_t)}${sig(s.oil, s.oil_t)}${sig(s.usd, s.usd_t)}</tr>`).join('')}</tbody></table></div></section>` : ''}
   <p class="xs mut">Data fetched ${esc((M.fetched || '').replace('T', ' '))} UTC from ${esc(M.source)}. Official figures come out monthly or quarterly and are revised later.</p>`;
}

// ---- market regime and economy snapshot on Today (data/macro.json)
async function fillRegime() {
  const el = $('#regbox'); if (!el) return;
  try { MACRO = MACRO || await j('data/macro.json'); } catch { return; }
  const R = MACRO.regimes || [], S = Object.fromEntries((MACRO.series || []).map(s => [s.key, s]));
  const eco = [];   // economy figures live on Markets > Economy
  if (!R.length && !eco.length) return;
  const tone = r => /Strong uptrend|^Uptrend/.test(r.trend) ? 'up' : /Downtrend/.test(r.trend) ? 'dn' : '';
  el.innerHTML = `<section class="card" style="margin-top:10px"><div class="grid g2e">
   ${R.map(r => { const H = (r.history || []).find(x => x.state === r.state); return `<div><h3>Market regime: ${esc(r.name)}</h3><p class="sm"><b class="${tone(r)}">${esc(r.trend)}</b>, volatility in the <b>${Math.round(r.vol_pctile * 100)}th</b> percentile of ${r.years} years (${(r.vol * 100).toFixed(0)}% a year). Statistical state: <b>${esc(r.state)}</b> (${Math.round((r.prob[r.state] || 0) * 100)}% likely) since ${esc(r.since)}.</p>
     ${H ? `<p class="xs mut">In past "${esc(r.state)}" periods the index rose over the next 3 months ${Math.round(H.pos_3m * 100)}% of the time (average ${pc(H.avg_3m * 100)}). A description of conditions, not a forecast.</p>` : ''}</div>`; }).join('')}
   ${eco.length ? `<div><h3>Economy</h3><div class="scroll"><table class="sm"><tbody>${eco.map(s => `<tr><td>${esc(s.region === 'US' ? 'US' : 'SG')} ${esc(s.name)}</td><td class="n"><b>${s.last}${s.unit.startsWith('%') ? '%' : ''}</b></td><td class="xs mut">${esc(s.date.slice(0, 7))}${s.stale ? ' (old)' : ''}</td></tr>`).join('')}</tbody></table></div><a class="xs" href="#markets=econ">All economic data →</a></div>` : ''}
  </div><p class="xs mut">The note above sums conditions up in one word (${esc(D.brief?.regime || '')}): risk-on needs a rising trend and a calm fear gauge (VIX under 18), defensive a falling trend and VIX over 25, anything in between is balanced. This card gives the detail: trend vs the 200-day average, and a 3-state statistical model of returns and volatility over 20 years. Economy: official sources, latest release.</p></section>`;
}

function mMacro() {
  const groups = {}; D.mk.board.forEach(b => (groups[b.g] = groups[b.g] || []).push(b));
  $('#mbody').innerHTML = Object.entries(groups).map(([g, a]) => `<section class="card" style="margin-bottom:12px"><h2>${esc(g)}</h2>
    <div class="scroll"><table><thead><tr><th>Name</th><th class="hs">Trend</th><th class="n">Last</th><th class="n">1D</th><th class="n">1W</th><th class="n">1M</th><th class="n hs">YTD</th><th class="n hs">1Y</th><th class="hs">Trend</th></tr></thead><tbody>
    ${a.map(b => `<tr style="cursor:pointer" data-go="i-${esc(b.t)}"><td><b>${esc(b.n)}</b><div class="xs mut">${esc(b.t)}</div></td><td class="hs" style="width:100px">${Charts.spark(b.sp.slice(-60))}</td><td class="n">${b.u === '%' ? num(b.px, 2) + '%' : num(b.px, b.px < 10 ? 4 : 2)}</td><td class="n ${cls(b.d1)}">${pc(b.d1, 2)}</td><td class="n ${cls(b.w1)}">${pc(b.w1)}</td><td class="n ${cls(b.m1)}">${pc(b.m1)}</td><td class="n hs ${cls(b.ytd)}">${pc(b.ytd)}</td><td class="n hs ${cls(b.y1)}">${pc(b.y1)}</td><td class="hs"><span class="${b.trend === 'Uptrend' ? 'up' : b.trend === 'Downtrend' ? 'dn' : 'mut'}">${esc(b.trend || '–')}</span></td></tr>`).join('')}
    </tbody></table></div></section>`).join('');
}
let SS = {reg: 'US', per: 'd1', sec: null, ind: null};
const PER = [['d1', '1D'], ['w1', '1W'], ['m1', '1M'], ['m3', '3M'], ['ytd', 'YTD'], ['y1', '1Y']];
const PALETTE = ['#ff9f1c', '#2f9b5f', '#f59e0b', '#8b7cf6', '#ef4444', '#38bdf8', '#d946ef', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#a3a3a3', '#eab308', '#0ea5e9'];
function groupStats(rows, key) {
  const G = {};
  rows.forEach(r => { const k = r[key] || 'Other'; (G[k] = G[k] || []).push(r); });
  return Object.entries(G).map(([k, a]) => {
    const mcu = r => r.mc ? r.mc / fx(r.ccy) : 0, cap = a.reduce((x, r) => x + mcu(r), 0);
    const w = f => { let s = 0, ww = 0; a.forEach(r => { if (r[f] != null && mcu(r)) { s += r[f] * mcu(r); ww += mcu(r); } }); return ww ? s / ww : med(a.map(r => r[f])); };
    const best = [...a].sort((x, y) => y.sc - x.sc)[0];
    return {k, n: a.length, cap, d1: w('d1'), w1: w('w1'), m1: w('m1'), m3: w('m3'), ytd: w('ytd'), y1: w('y1'),
      up: a.filter(r => (r.d1 || 0) > 0).length / a.length * 100, pe: med(a.map(r => r.pe > 0 ? r.pe : null)), dy: med(a.map(r => r.dy)),
      sc: Math.round(a.reduce((x, r) => x + (r.sc || 0), 0) / a.length), buys: a.filter(r => r.rt.includes('Buy')).length, sells: a.filter(r => r.rt.includes('Sell')).length,
      vol: med(a.map(r => r.vol)), best, rows: a};
  }).sort((x, y) => y.cap - x.cap);
}
function mSectors() {
  const rowsAll = D.scr.filter(r => SS.reg === 'All' || r.r === SS.reg);
  const lvl = SS.sec ? 'ind' : 'sec', rows = SS.sec ? rowsAll.filter(r => r.sec === SS.sec) : rowsAll;
  const G = groupStats(rows, lvl), hasCap = G.some(g => g.cap > 0); G.forEach(g => g.size = hasCap ? g.cap : g.n); const tot = G.reduce((a, g) => a + g.size, 0);
  const perL = PER.find(p => p[0] === SS.per)[1];
  const sorted = [...G].sort((a, b) => (b[SS.per] ?? -999) - (a[SS.per] ?? -999));
  const lead = sorted[0], lag = sorted[sorted.length - 1];
  const S = D.mk.sectors || [];
  $('#mbody').innerHTML = `
  <section class="card">
   <div class="chips" id="sreg">${['All', ...Object.keys(REG)].map(k => `<button data-k="${k}" aria-pressed="${SS.reg === k}">${k === 'All' ? 'All markets' : esc(REG[k])}</button>`).join('')}</div>
   <div class="row between" style="margin-top:8px"><div class="seg" id="sper">${PER.map(([k, l]) => `<button data-k="${k}" aria-pressed="${SS.per === k}">${l}</button>`).join('')}</div>
    ${SS.sec ? `<button class="ghost" id="sback">← All sectors</button>` : ''}</div>
   <h2 style="margin-top:12px"><span class="crumbs">${SS.sec ? `<a href="javascript:void 0" data-crumb="all">All sectors</a> › ${SS.ind ? `<a href="javascript:void 0" data-crumb="sec">${esc(SS.sec)}</a> › ${esc(SS.ind)}` : esc(SS.sec) + ': industries'}` : 'Sector map'}</span> <span class="xs mut" style="font-weight:400">${SS.reg === 'All' ? 'all markets' : esc(REG[SS.reg])} · box size = market value · colour = ${perL} return · ${SS.sec ? 'tap a box to see its stocks below the map' : 'tap a box to see its industries'}</span></h2>
   ${lead && lag && G.length > 1 ? `<p class="sm" style="margin-top:-4px"><b>${esc(lead.k)}</b> leads (${pc(lead[SS.per])}, ${lead.buys} Buy-rated) while <b>${esc(lag.k)}</b> lags (${pc(lag[SS.per])}). ${(() => { const bs = [...G].filter(g => g.n >= 3).sort((a, b) => b.sc - a.sc)[0]; return bs ? `The engine likes <b>${esc(bs.k)}</b> most (average score ${bs.sc}).` : ''; })()}</p>` : ''}
   <div class="tmap" id="tmap"></div>
   ${SS.ind ? (() => { const g = G.find(x => x.k === SS.ind), M = rows.filter(r => r.ind === SS.ind); if (!g) return ''; const L = M.filter(prefOK).sort((a, b) => b.sc - a.sc);
     return `<div class="selpanel" id="selpanel"><div class="row between" style="align-items:flex-start;gap:8px"><div><h3 style="margin:0">${esc(SS.ind)}</h3>
       <div class="xs mut">${g.n} stock${g.n > 1 ? 's' : ''}${g.cap ? ' · ' + big(g.cap, 'USD') + ' market value (' + (g.size / tot * 100).toFixed(1) + '% of ' + esc(SS.sec) + ')' : ''}</div></div><button class="ghost" id="selx">✕ Close</button></div>
       <div class="selstats"><span><b class="${cls(g[SS.per])}">${pc(g[SS.per], 2)}</b><i>${perL}</i></span><span><b class="${cls(g.ytd)}">${pc(g.ytd)}</b><i>YTD</i></span><span><b>${g.pe ? g.pe.toFixed(1) : '–'}</b><i>P/E</i></span><span><b>${g.dy ? g.dy.toFixed(1) + '%' : '–'}</b><i>Div yield</i></span><span><b>${g.sc}</b><i>Avg score</i></span><span><b><span class="up">${g.buys}</span> / <span class="dn">${g.sells}</span></b><i>Buy / Sell</i></span></div>
       ${prefNote(M)}<p class="xs mut" style="margin:6px 0 2px">Its stocks, best scores first. Tap one to open it.</p>${L.slice(0, 40).map(quoteRow).join('')}</div>`; })() : ''}
  </section>
  <div class="grid g2" style="margin-top:12px">
   <section class="card scroll"><h2>${SS.sec ? 'Industries' : 'Sectors'} ranked by ${perL} return</h2><table><thead><tr><th>${SS.sec ? 'Industry' : 'Sector'}</th><th class="n">${perL}</th><th class="n hs">1M</th><th class="n hs">YTD</th><th class="n">Rising today</th><th class="n hs">P/E</th><th class="n hs">Div yld</th><th class="n">Score</th><th class="n">Buy / Sell</th></tr></thead><tbody>
    ${sorted.map(g => `<tr style="cursor:pointer" data-g="${esc(g.k)}"><td><b>${esc(g.k)}</b><div class="xs mut">${g.n} stocks${g.cap ? ' · ' + big(g.cap, 'USD') : ''} · top: ${esc(g.best?.n || '')}</div></td><td class="n ${cls(g[SS.per])}">${pc(g[SS.per], 2)}</td><td class="n hs ${cls(g.m1)}">${pc(g.m1)}</td><td class="n hs ${cls(g.ytd)}">${pc(g.ytd)}</td><td class="n">${g.up.toFixed(0)}%</td><td class="n hs">${num(g.pe, 1)}</td><td class="n hs">${g.dy != null ? num(g.dy, 1) + '%' : '–'}</td><td class="n">${g.sc}</td><td class="n"><span class="up">${g.buys}</span> / <span class="dn">${g.sells}</span></td></tr>`).join('')}</tbody></table>
    <p class="xs mut">Returns are market-cap weighted. P/E, dividend yield and volatility are medians.</p></section>
   <div class="col">
    <section class="card"><h2>Share of market value</h2><div id="donut"></div><div class="legend" style="margin-top:8px">${G.slice(0, 14).map((g, i) => `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(g.k)} ${(g.size / tot * 100).toFixed(1)}%</span>`).join('')}</div></section>
    <section class="card"><h2>Where the engine sees value</h2><div class="bars">${[...G].filter(g => g.n >= 2).sort((a, b) => b.sc - a.sc).slice(0, 10).map(g => `<div class="b"><span class="xs">${esc(g.k)}</span><span class="t"><i style="width:${g.sc}%;background:${g.sc >= 60 ? 'var(--up)' : g.sc >= 45 ? 'var(--h)' : 'var(--dn)'}"></i></span><span class="m xs" style="text-align:right">${g.sc}</span></div>`).join('')}</div><p class="xs mut">Average stock score in each group.</p></section>
   </div>
  </div>
  ${!SS.sec && (SS.reg === 'US' || SS.reg === 'All') && S.length ? `<section class="card" style="margin-top:12px"><h2>US sector ETFs</h2><div class="scroll"><table><thead><tr><th>ETF</th><th class="n">1D</th><th class="n">1W</th><th class="n">1M</th><th class="n">YTD</th></tr></thead><tbody>${S.map(x => `<tr><td>${esc(x.n)} <span class="xs mut">${esc(x.t)}</span></td><td class="n ${cls(x.d1)}">${pc(x.d1, 2)}</td><td class="n ${cls(x.w1)}">${pc(x.w1)}</td><td class="n ${cls(x.m1)}">${pc(x.m1)}</td><td class="n ${cls(x.ytd)}">${pc(x.ytd)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  const pick = k => { if (!SS.sec) { SS.sec = k; SS.ind = null; mSectors(); goTo($('#tmap').closest('section')); } else { SS.ind = SS.ind === k ? null : k; mSectors(); if (SS.ind) goTo($('#selpanel')); } };
  Charts.treemap($('#tmap'), G.map(g => ({name: g.k, v: g.size, c: g[SS.per]})), {scale: {d1: 2, w1: 4, m1: 8, m3: 15, ytd: 25, y1: 30}[SS.per], click: pick, sel: SS.ind});
  $('#selx') && ($('#selx').onclick = () => { SS.ind = null; mSectors(); });
  $$('[data-crumb]').forEach(c => c.onclick = () => { if (c.dataset.crumb === 'all') SS.sec = null; SS.ind = null; mSectors(); });
  Charts.donut($('#donut'), G.slice(0, 14).map((g, i) => ({name: g.k, v: g.size, color: PALETTE[i % PALETTE.length]})), {center1: SS.sec ? 'Industries' : 'Sectors', center2: hasCap ? big(tot, 'USD') : tot + ' stocks', click: pick});
  $('#sreg').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; SS.reg = b.dataset.k; SS.sec = SS.ind = null; mSectors(); };
  $('#sper').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; SS.per = b.dataset.k; mSectors(); };
  $('#sback') && ($('#sback').onclick = () => { SS.sec = SS.ind = null; mSectors(); });
  // tap a sector or industry row: its stocks drop down right underneath (no scrolling to find them)
  $$('#mbody tr[data-g]').forEach(tr => tr.onclick = () => {
    const nx = tr.nextElementSibling; $$('#mbody tr.gx').forEach(x => x.remove()); $$('#mbody tr.open').forEach(x => x.classList.remove('open'));
    if (nx?.classList.contains('gx')) return;
    const g = tr.dataset.g, M = rows.filter(r => (lvl === 'sec' ? r.sec : r.ind) === g).sort((x, y) => (y.sc || 0) - (x.sc || 0));
    let shown = 12;
    const x = document.createElement('tr'); x.className = 'gx';
    const draw = () => { x.innerHTML = `<td colspan="99"><div class="gxin"><div class="row between" style="margin-bottom:4px"><b class="sm">${esc(g)}: ${M.length} stocks, best scores first</b>${lvl === 'sec' ? `<button class="ghost" data-ind style="min-height:30px">See its industries →</button>` : ''}</div>${M.slice(0, shown).map(quoteRow).join('')}${M.length > shown ? `<button class="ghost" data-more style="width:100%;margin-top:6px">Show ${Math.min(24, M.length - shown)} more of ${M.length - shown}</button>` : ''}</div></td>`; };
    draw(); tr.after(x); tr.classList.add('open');
    x.onclick = e => { if (e.target.closest('[data-more]')) { shown += 24; draw(); } else if (e.target.closest('[data-ind]')) pick(g); };
  });
}
// ------------------------------------------------------------ INDEX / MACRO DETAIL
ROUTES.i = sym => {
  const b = D.mk.board.find(x => x.t === sym); if (!b) { location.hash = 'markets'; return; }
  const proxy = sym === '^IXIC' && !SYM_IDX[sym] ? 'Nasdaq 100' : null, idxName = SYM_IDX[sym] || proxy, members = idxName ? D.scr.filter(r => r.idx.includes(idxName)) : [];
  const sorted = [...members].sort((a, c) => c.sc - a.sc);
  const buys = members.filter(r => r.rt.includes('Buy')).length, sells = members.filter(r => r.rt.includes('Sell')).length;
  const breadth = members.length ? members.filter(r => (r.d1 || 0) > 0).length / members.length * 100 : null;
  main.innerHTML = `<button class="ghost" data-back>← Back</button>
  <h1>${esc(b.n)}</h1>
  <div class="grid g2"><div class="col">
   <section class="card"><div class="row between"><div><span class="big">${b.u === '%' ? num(b.px, 2) + '%' : num(b.px, 2)}</span> <span class="m ${cls(b.d1)}">${pc(b.d1, 2)} today</span></div><div class="xs mut">${esc(b.g)}</div></div>
    <div class="fig" id="ichart" style="height:280px;margin-top:8px"></div></section>
   ${members.length ? `<section class="card"><h2>Best-scoring members</h2>${proxy ? '<p class="xs mut" style="margin-top:-4px">The Composite holds every Nasdaq stock; shown here are its 100 largest (the Nasdaq 100).</p>' : ''}${sorted.slice(0, 15).map(quoteRow).join('')}</section>` : ''}
  </div><div class="col">
   <section class="card"><h2>Performance</h2><div class="kv">${[['1 day', b.d1], ['1 week', b.w1], ['1 month', b.m1], ['Year to date', b.ytd], ['1 year', b.y1]].map(([k, v]) => `<div><div class="k">${k}</div><div class="val ${cls(v)}">${pc(v)}</div></div>`).join('')}</div></section>
   ${members.length ? `<section class="card"><h2>Inside the index</h2><div class="kv"><div><div class="k">Members tracked</div><div class="val">${members.length}</div></div><div><div class="k">Rising today</div><div class="val">${breadth?.toFixed(0)}%</div></div><div><div class="k">Buy-rated</div><div class="val up">${buys}</div></div><div><div class="k">Sell-rated</div><div class="val dn">${sells}</div></div></div>
     <p class="sm">${breadth > 60 ? 'Broad strength: most members are rising.' : breadth < 40 ? 'Broad weakness: most members are falling.' : 'Mixed day inside the index.'} The engine sees ${buys > sells ? 'more opportunities than risks' : 'more risks than opportunities'} among its members right now.</p></section>
   <section class="card"><h2>Weakest scores</h2>${sorted.slice(-8).reverse().map(quoteRow).join('')}</section>` : ''}
  </div></div>`;
  const rows = b.sp.map((v, i) => [b.dt[i], null, null, null, v, 0]);
  Charts.candles($('#ichart'), rows, {type: 'line'});
};

// ------------------------------------------------------------ STOCK PAGE
function maxDD(rows) { let pk = -Infinity, dd = 0; rows.forEach(r => { pk = Math.max(pk, r[4]); dd = Math.min(dd, r[4] / pk - 1); }); return dd * 100; }
function peersOf(r, n = 6) {
  return D.scr.filter(x => x.t !== r.t && x.r === r.r && x.sec === r.sec).sort((a, b) => (b.mc || 0) - (a.mc || 0)).slice(0, n);
}
function med(a) { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; }
function whyNot(a, b) {
  // plain-English head-to-head between two screener rows
  const pts = [], dims = [['fv', 'value (cheaper)'], ['fq', 'quality (profitability, balance sheet)'], ['fg', 'growth'], ['ml', 'price trend model'], ['an', 'analyst support'], ['st', 'stability (lower risk)']];
  dims.forEach(([k, l]) => { if (a[k] != null && b[k] != null && Math.abs(a[k] - b[k]) >= 12) pts.push(a[k] > b[k] ? `stronger on ${l} (${a[k]} vs ${b[k]})` : `weaker on ${l} (${a[k]} vs ${b[k]})`); });
  return pts;
}
function summaryLine(d) {
  const up = [...(d.f_reasons || []).filter(x => x.effect === 'up').map(x => x.text), ...(d.ml_reasons || []).filter(x => x.effect === 'up').map(x => x.factor + (x.value ? ' ' + x.value : ''))];
  const dn = [...(d.f_reasons || []).filter(x => x.effect === 'down').map(x => x.text), ...(d.ml_reasons || []).filter(x => x.effect === 'down').map(x => x.factor + (x.value ? ' ' + x.value : ''))];
  const verb = {'Strong Buy': 'One of the best opportunities in its market right now', 'Buy': 'Worth buying', 'Hold': 'Fine to hold, not a priority to buy', 'Sell': 'Better opportunities elsewhere; consider selling', 'Strong Sell': 'Among the weakest in its market; avoid'}[d.rt];
  return `${verb}. ${up.length ? 'Working for it: ' + up.slice(0, 2).join('; ') + '.' : ''} ${dn.length ? 'Against it: ' + dn.slice(0, 2).join('; ') + '.' : ''}`.trim();
}
// ------------------------------------------------------------ never show a blank: drop tiles with no value, fill what can be derived
const ibm3 = ib => { if (ib?.m3 != null) return ib.m3; const s = ib?.sp || []; return s.length > 63 ? (s[s.length - 1] / s[s.length - 64] - 1) * 100 : null; };
function hideEmpty(root) {
  const blank = v => !v || /^[\s–\-%x/]*$/.test(v) || /^[A-Z]{0,3}\$?–$/.test(v) || v === 'n/a' || /^– vs –%?$/.test(v);
  root.querySelectorAll('.kv>div, .qstrip>div, .facts>div').forEach(dv => { const el = dv.querySelector('.val, .v') || dv.lastElementChild; if (el && blank(el.textContent.trim())) dv.remove(); });
  root.querySelectorAll('.kv, .qstrip, .facts').forEach(g => { if (!g.children.length) g.remove(); });
  root.querySelectorAll('section.card').forEach(s => { if (!s.querySelector('.fig, canvas, svg, input, select, button') && !s.textContent.replace(s.querySelector('h2')?.textContent || '', '').trim()) s.remove(); });
}
// ------------------------------------------------------------ stock page: quote strip, about, score breakdown
const isFund = d => d.cls === 'ETF' || d.cls === 'Fund';
function quoteStrip(d, info, rows) {
  const L = rows[rows.length - 1] || [], P = rows[rows.length - 2] || [];
  const avgV = rows.length > 60 ? rows.slice(-60).reduce((s, x) => s + (x[5] || 0), 0) / 60 : null;
  const rng = (lo, hi) => lo != null && hi != null ? `${num(lo, 2)}–${num(hi, 2)}` : '–';
  const F = [['Open', num(L[1], 2)], ['Day range', rng(L[3], L[2])], ['Prev close', num(P[4], 2)], ['52-week range', rng(info.fiftyTwoWeekLow, info.fiftyTwoWeekHigh)]];
  if (isFund(d)) F.push(['Fund size', big(info.totalAssets, d.ccy)], ['Yearly fee', info.netExpenseRatio != null ? num(info.netExpenseRatio, 2) + '%' : '–'], ['Yield', d.dy != null ? num(d.dy, 2) + '%' : '–'], ['Category', info.category || d.cat || '–']);
  else F.push(['Market cap', big(d.mc, d.ccy)], ['P/E', num(d.pe, 1)], ['Forward P/E', num(d.fpe, 1)], ['Dividend yield', d.dy != null ? num(d.dy, 2) + '%' : 'None'], ['Beta', num(d.beta, 2)], ['Next earnings', d.ed || '–']);
  F.push(['Volume', big(L[5])], ['Avg volume (3M)', big(avgV)], ['1-year return', `<span class="${cls(d.y1)}">${pc(d.y1)}</span>`], ['YTD', `<span class="${cls(d.ytd)}">${pc(d.ytd)}</span>`]);
  return `<div class="qstrip">${F.map(([k, v]) => `<div><div class="k">${k}</div><div class="v${/range/.test(k) ? ' rg' : ''}">${v}</div></div>`).join('')}</div>`;
}
function aboutHTML(d, info) {
  const F = isFund(d);
  let s = d.summary || info.longBusinessSummary || '';
  if (!s && !F) s = `${d.n} is a ${REG[d.r]}-listed company${d.sec ? ` in the ${d.sec.toLowerCase()} sector` : ''}${d.ind ? ` (${d.ind.toLowerCase()})` : ''}${d.mc ? `, worth about ${big(d.mc, d.ccy)} on the stock market` : ''}. ${(d.earns || [])[0] || ''}`.trim();
  if (!s && F) s = `${d.n} is ${d.cls === 'Fund' ? 'a mutual fund' : 'an exchange-traded fund (ETF)'}${info.fundFamily ? ` run by ${info.fundFamily}` : ''}. ${info.category || d.cat ? `It belongs to the ${info.category || d.cat} category. ` : ''}One unit gives you a slice of everything it holds, so it rises and falls with the market or theme it follows rather than with a single company.`;
  const cut = s.length > 480 ? s.slice(0, Math.max(s.lastIndexOf('. ', 480) + 1, 200)) : s;
  const site = info.website ? String(info.website).replace(/^https?:\/\//, '').replace(/\/$/, '') : null;
  const facts = F ? [['Provider', info.fundFamily], ['Category', info.category || d.cat], ['Fund size', info.totalAssets ? big(info.totalAssets, d.ccy) : null], ['Yearly fee', info.netExpenseRatio != null ? num(info.netExpenseRatio, 2) + '%' : null], ['Listed in', REG[d.r]]]
    : [['Sector', d.sec], ['Industry', d.ind], ['Headquarters', info._hq || [info.city, info.country].filter(Boolean).join(', ') || null], ['Founded', info._founded], ['CEO', info._ceo], ['Employees', info.fullTimeEmployees ? Number(info.fullTimeEmployees).toLocaleString('en-US') : null], ['Website', site ? `<a href="https://${esc(site)}" target="_blank" rel="noopener">${esc(site)}</a>` : null]];
  return `<h2>About ${esc(d.n)}</h2>
   ${s ? `<p style="margin:0">${esc(cut)}${cut.length < s.length ? ` <details style="display:inline"><summary class="xs" style="display:inline;cursor:pointer;color:var(--br)">more</summary><span>${esc(s.slice(cut.length))}</span></details>` : ''}</p>` : '<p class="mut sm" style="margin:0">No company description available yet.</p>'}
   <div class="facts">${facts.filter(f => f[1]).map(([k, v]) => `<div><div class="k">${k}</div><div>${k === 'Website' ? v : esc(v)}</div></div>`).join('')}</div>
   ${info._src?.longBusinessSummary ? '<p class="xs mut" style="margin:8px 0 0">Profile from Google Finance / Wikipedia.</p>' : ''}`;
}
function scoreHTML(d) {
  const E = d.evidence || {}, W = d.weights || {}, F = isFund(d);
  const grp = F ? 'ETFs and funds we track' : `similar stocks in ${REG[d.r]}`;
  const has = Object.keys(W).filter(k => E[k] != null), wsum = has.reduce((s, k) => s + W[k], 0) || 1;
  const nNews = (d.news || []).length;
  const INFO = {
    'Fundamentals': ['Is the business cheap, profitable and growing?', 'Value, profitability and growth compared with companies in the same sector.', 'Fama & French value premium, Novy-Marx profitability, Asness quality-minus-junk, Piotroski F-score.'],
    'Price models': ['What do our forecasting models expect for the next 3 months?', 'Eleven models (regressions, decision trees, neural networks) trained on price, volume and risk patterns.', 'Tested on 12 years of history they called the direction vs the market right about 60% of the time. That hit rate is the only accuracy number here.'],
    'Analysts': ['What do professional analysts say?', 'Average rating, price-target upside and recent upgrades or downgrades.', 'Womack (1996) and Stickel (1995): rating changes move prices for weeks.'],
    'Earnings momentum': ['Did the last results beat expectations?', d.surprise ? `Last report ${d.surprise[1]}: ${d.surprise[0] > 0 ? 'beat' : 'missed'} forecasts by ${Math.abs(d.surprise[0]).toFixed(1)}%.` : 'Size of the latest earnings surprise.', 'Bernard & Thomas (1989): beats keep drifting up for about 2 months.'],
    'Stability': ['How calm is the price?', `Yearly price swings of about ${d.vol ?? '–'}%. Calmer scores higher.`, 'Low-volatility effect: calmer stocks have given better returns for the risk taken.'],
    'News': ['What is the news saying?', d.sent != null ? `Recent headlines read ${d.sent > .2 ? 'positive' : d.sent < -.2 ? 'negative' : 'neutral'}, judged by FinBERT, an AI model trained on financial text.` : 'Tone of the past 5 days of headlines.', 'Small weight while we test it live.'],
    'Trend': ['Is it in an uptrend?', '12-month momentum, and whether it trades above its 200-day average.', 'Jegadeesh & Titman (1993): trends tend to persist for months.'],
    'Timing': ['Is now a sensible entry?', `RSI is ${d.rsi ?? '–'}. Less overbought scores higher.`, 'Short-term reversal: sharp run-ups often cool off.'],
    'Income': ['How much does it pay out?', (d.dy != null ? `Distribution yield ${num(d.dy, 2)}% vs other funds.` : 'It pays no distribution, so it ranks low here.'), ''],
    'Cost': ['How cheap is it to hold?', `Yearly fee ${(d.info || {}).netExpenseRatio != null ? num(d.info.netExpenseRatio, 2) + '%' : 'not published'}. Lower scores higher.`, 'Morningstar: fees are the most reliable predictor of fund returns.']};
  const why = k => ({'Analysts': F ? "Analysts don't rate ETFs, so this part is skipped." : 'No analysts cover this stock, so this part is skipped.',
    'Earnings momentum': F ? "ETFs don't report earnings, so this part is skipped." : 'No recent earnings surprise on record, so this part is skipped.',
    'News': nNews ? `${nNews} headlines found, but none from the past 5 days, so news isn't counted.` : 'No headlines found, so news isn’t counted.',
    'Fundamentals': 'Not enough financial data, so this part is skipped.', 'Cost': 'Fee not published, so this part is skipped.', 'Income': 'No payout data, so this part is skipped.'}[k] || 'No data, so this part is skipped.');
  const lab = v => v >= 80 ? ['Strong', 'up'] : v >= 60 ? ['Good', 'up'] : v >= 40 ? ['Average', 'mut'] : v >= 20 ? ['Weak', 'dn'] : ['Very weak', 'dn'];
  const rows = Object.keys(W).map(k => { const v = E[k], I = INFO[k] || [k, '', ''];
    if (v == null) return '';
    if (false) return `<div class="ev na"><div><div class="nm">${esc(k)}</div><div class="xs mut">${esc(I[0])}</div></div><div class="sc">n/a</div><div class="ex mut">${esc(why(k))}</div></div>`;
    const [l, c] = lab(v);
    return `<div class="ev"><div><div class="nm">${esc(k)} <span class="xs mut">· counts for ${Math.round(W[k] / wsum * 100)}%</span></div><div class="xs mut">${esc(I[0])}</div></div><div class="sc ${c}">${Math.round(v)}<span class="xs mut">/100</span></div>
      <div class="tr"><i style="width:${v}%;background:var(--${c === 'mut' ? 'h' : c})"></i></div>
      <div class="ex"><b class="${c}">${l}:</b> better than ${Math.round(v)}% of ${esc(grp)}. ${esc(I[1])}</div>${I[2] ? `<div class="rs">Why it counts: ${esc(I[2])}</div>` : ''}</div>`; }).join('');
  const skipped = Object.keys(W).length - has.length;
  return `<h2>How the score of ${d.sc} is built</h2>
   <p class="sm" style="margin:0 0 4px">Each part is a <b>rank from 0 to 100</b>, not an accuracy figure. 50 is average. 91 means better than 91% of ${esc(grp)}. The overall score is a weighted average of the parts${skipped ? `; ${skipped} part${skipped > 1 ? 's have' : ' has'} no data, so ${skipped > 1 ? 'they are' : 'it is'} left out and the rest count for more` : ''}.</p>
   ${rows}
   ${skipped ? `<p class="sm" style="margin:10px 0 0"><b>Not counted:</b> ${Object.keys(W).filter(k => E[k] == null).map(k => `${esc(k)} (${esc(why(k).replace(/, so this part is skipped\.|, so news isn.t counted\./, '').replace(/\.$/, ''))})`).join('; ')}.</p>` : ''}
   <p class="xs mut" style="margin:10px 0 0">Ratings go by rank within the market: top 10% Strong Buy, next 15% Buy, middle 50% Hold, next 15% Sell, bottom 10% Strong Sell. <a href="#help=j-ev">See how each part is performing live →</a></p>`;
}
function marketNews(d) {
  const T = (D.newsTop[d.r] || D.newsTop.all || []).slice(0, 6);
  if (!T.length) return '<div class="empty">No recent headlines.</div>';
  return `<p class="sm mut" style="margin:0 0 6px">${isFund(d) ? 'Funds rarely make headlines of their own, so here is the market news that moves it:' : 'No company-specific headlines this week. Market news that affects it:'}</p>` +
    T.map(n => `<div class="li nli">${thumb(n)}<span style="flex:1;min-width:0"><a href="${url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>${n.summary ? `<p class="nsum" tabindex="0">${esc(n.summary)}</p>` : ''}<div class="sub">${esc(n.src || '')} · ${esc(ago(n.ts))}</div></span></div>`).join('');
}
// ------------------------------------------------------------ where the numbers come from, and whether a second source agrees
function dataCheck(d) {
  const C = d.check || {}, g = C.vs_google || {}, s = C.vs_sgx, L = [];
  const nice = {trailingPE: 'P/E', marketCap: 'market cap', trailingEps: 'EPS', sharesOutstanding: 'shares', sector: 'sector', industry: 'industry', dividendYield: 'dividend yield', fiftyTwoWeekHigh: '52-week high', fiftyTwoWeekLow: '52-week low', fullTimeEmployees: 'employees'};
  Object.entries(g).forEach(([k, v]) => L.push(v.ok ? `<span class="up">✓</span> ${k} matches Google Finance (${k === 'P/E' ? num(v.google, 1) : big(v.google, d.ccy)})`
    : `<span class="dn">!</span> ${k} differs: Yahoo ${k === 'P/E' ? num(v.yahoo, 1) : big(v.yahoo, d.ccy)} vs Google ${k === 'P/E' ? num(v.google, 1) : big(v.google, d.ccy)}. Treat with care.`));
  if (s && !C.price) L.push(s.ok ? `<span class="up">✓</span> Price matches SGX's official feed (${px(s.sgx, d.ccy)})` : `<span class="dn">!</span> Price differs from SGX's feed: ${px(s.sgx, d.ccy)} on SGX vs ${px(s.yahoo, d.ccy)} here.`);
  const f = (C.filled || []).map(k => nice[k] || k);
  if (f.length) L.push(`Filled from Google Finance because Yahoo had no figure: ${esc(f.join(', '))}.`);
  const P = C.price; if (P) { const src = P.ok || P.filled || P.used || Object.keys(P).find(k => !['yahoo', 'ok', 'used', 'px'].includes(k));
    L.push(P.ok ? `<span class="up">✓</span> Latest close matches ${esc(P.ok)}` : P.filled ? `Latest close filled from ${esc(P.filled)} (${px(P.px, d.ccy)}) because Yahoo had none.` : P.used ? `<span class="dn">!</span> Yahoo's latest close (${px(P.yahoo, d.ccy)}) didn't match ${esc(P.used)}, so ${esc(P.used)}'s ${px(P[P.used], d.ccy)} is used.` : `<span class="dn">!</span> Latest close differs slightly from ${esc(src)}: ${px(P[src], d.ccy)} there vs ${px(P.yahoo, d.ccy)} here.`); }
  Object.entries(C.vs_sec || {}).forEach(([k, v]) => L.push(v.ok ? `<span class="up">✓</span> ${k} matches the company's SEC filing (${big(v.sec, d.ccy)})` : `<span class="dn">!</span> ${k} differs from the SEC filing: ${big(v.sec, d.ccy)} filed vs ${big(v.yahoo, d.ccy)} here.`));
  const secA = (d.annual || [])[0]?._src === 'SEC EDGAR';
  return `<p class="xs mut" style="margin:10px 0 0"><b>Data sources:</b> prices from Yahoo Finance, checked every day against ${d.t.endsWith('.SI') ? "SGX's own feed" : /\.(HK|SS|SZ|T)$/.test(d.t) || !d.t.includes('.') ? 'Tencent Finance' : 'a second source'}; live prices come from ${d.t.endsWith('.SI') ? 'SGX' : 'Tencent Finance or Nasdaq'} first. ${secA ? 'Financial statements from the company\'s SEC filings.' : 'Financials from Yahoo Finance' + (!d.t.includes('.') ? ', spot-checked against SEC filings' : '') + '.'}${Object.keys(g).length || f.length ? ' Ratios cross-checked with Google Finance.' : ''}</p>${L.length ? `<div class="xs" style="margin-top:4px;line-height:1.6">${L.join('<br>')}</div>` : ''}`;
}
// ------------------------------------------------------------ fold detail sections into tidy drop-downs (tap the heading to open)
// even out two-column layouts: move the last card of the taller column across while that narrows the gap
function balanceCols() {
  if (innerWidth < 861) return;
  main.querySelectorAll('.grid.g2').forEach(g => { const C = [...g.children].filter(c => c.classList.contains('col')); if (C.length !== 2) return;
    const h = c => [...c.children].reduce((s, e) => s + e.offsetHeight, 0);
    for (let i = 0; i < 6; i++) { const [a, b] = h(C[0]) >= h(C[1]) ? C : [C[1], C[0]], last = a.lastElementChild; if (!last) break;
      const d = h(a) - h(b), m = last.offsetHeight; if (m === 0 || Math.abs(d - 2 * m) >= d) break; b.appendChild(last); } });
}
function fold(ids) {
  ids.forEach(id => { const s = document.getElementById(id); if (!s || s.classList.contains('fold') || !s.querySelector(':scope>h2')) return; s.classList.add('fold', 'shut'); });
}
// secondary sections on long pages start closed, so each page opens with the essentials
const FOLD = {ideas: ['why trust', 'best in', 'income:', 'value:', 'momentum:', 'safest:', 'etfs to build', 'avoid or take'],
  mk: ['etfs ranked', 'reits', 'overpriced', 'sectors this month'], sim: ['how the engine trades', 'orders', 'my orders']};
function autoFold(v, arg) {
  return;   // sections stay open: the top menus and the left section menu do the navigating
  const L = FOLD[v]; if (!L) return;
  main.querySelectorAll('section.card').forEach(s => { const h = s.querySelector(':scope>h2'); if (!h || s.classList.contains('fold')) return;
    const t = h.textContent.trim().toLowerCase(); if (L.some(k => t.includes(k))) s.classList.add('fold', 'shut'); });
}
document.addEventListener('click', e => { const b = e.target.closest('.showmore'); if (!b) return; const s = b.closest('section'); s.classList.add('showall'); b.remove(); });
// tap anywhere on a card or row to open the stock it's about (not just the name)
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button) return;
  if (e.target.closest('a,button,input,select,textarea,label,summary,[data-ticket],.chips,.seg,.fold>h2,svg.chart,canvas')) return;
  const box = e.target.closest('.idea,.hcard,.li,.tile,tr,.mv,.call,.pick,.jcard'); if (!box || !main.contains(box) || box.matches('tr[data-g]') || box.querySelector('a[target="_blank"]')) return;
  const L = [...new Set([...box.querySelectorAll('a[href^="#s-"],a[href^="#i-"],a[href^="#s="],a[href^="#i="]')].map(x => x.getAttribute('href')))];
  if (L.length === 1) location.hash = L[0].slice(1);
});
const foldTog = h => { const s = h.parentElement; if (s?.classList.contains('fold')) s.classList.toggle('shut'); };
document.addEventListener('click', e => { const h = e.target.closest('.fold>h2'); if (h && !e.target.closest('a,button,input,label')) foldTog(h); });
// ------------------------------------------------------------ left-column section nav
// grouped section menu: a heading per group that opens and closes, with its sections underneath
// ---- a stock's own history (up to 20 years): track record, falls, set-ups, seasons, valuation vs its past
function histHTML(d) {
  const H = d.hist;
  if (!H) return '';
  const P = v => v == null ? '–' : pc(v * 100, 1);
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const Y = H.years || [], mx = Math.max(.05, ...Y.map(y => Math.max(Math.abs(y.r), Math.abs(y.m || 0))));
  const bar = (v, c) => v == null ? '' : `<i style="display:block;height:6px;border-radius:3px;margin:2px 0;width:${Math.min(100, Math.abs(v) / mx * 100).toFixed(0)}%;background:${c}"></i>`;
  const N = H.normal_3m || {};
  const S = H.setups || [], act = S.filter(s => s.active);
  const ov = H.own_val || {};
  const nowTxt = act.length ? act.map(s => {
    if (!s.n) return `<b>${esc(s.name)}</b> (no past cases to learn from)`;
    const good = s.vs_normal > 0.01, bad = s.vs_normal < -0.01;
    return `<b>${esc(s.name)}</b>: the last ${s.n} times, 3 months later it was ${P(s.avg3)} on average and up ${(s.pos3 * 100).toFixed(0)}% of the time, ${good ? '<span class="up">better than</span>' : bad ? '<span class="dn">worse than</span>' : 'about the same as'} a normal 3 months for this stock (${P(N.avg)})${s.reliable ? '' : ' <span class="xs mut">(few cases, treat lightly)</span>'}`;
  }).join('</li><li>') : '';
  const pe = ov.pe, dy = ov.dy;
  return `<section class="card" id="j-h" style="margin-top:12px"><h2>Its own history <span class="tag">${H.years_of_data} years of prices</span></h2>
   <p class="sm mut" style="margin-top:-4px">How this stock has behaved on its own terms since ${esc(H.from)}. Past patterns can repeat, but they are not a promise.</p>
   ${act.length ? `<div class="callout" style="margin:8px 0"><b>Active now</b><ul style="margin:6px 0 0;padding-left:18px"><li>${nowTxt}</li></ul></div>` : ''}
   <div class="kv">${Object.entries(H.cagr || {}).map(([k, v]) => `<div><div class="k">Growth a year, ${k}</div><div class="val ${cls(v)}">${P(v)}</div></div>`).join('')}
    <div><div class="k">Typical yearly swing</div><div class="val">${(H.vol * 100).toFixed(0)}%</div></div>
    <div><div class="k">Below its all-time high</div><div class="val ${cls(H.from_ath)}">${P(H.from_ath)}</div></div>
    ${H.pos_years ? `<div><div class="k">Up years</div><div class="val">${H.pos_years[0]} of ${H.pos_years[1]}</div></div>` : ''}
    ${H.beat_mkt_years ? `<div><div class="k">Beat its market</div><div class="val">${H.beat_mkt_years[0]} of ${H.beat_mkt_years[1]} years</div></div>` : ''}</div>
   <div class="grid g2e" style="margin-top:12px">
    <div><h3>Year by year <span class="xs mut">stock <b style="color:var(--br)">■</b> vs market <b style="color:var(--mut)">■</b></span></h3>
     <div class="scroll"><table class="sm"><tbody>${Y.slice().reverse().map(y => `<tr><td>${y.y}${y.part ? ' <span class="xs mut">so far</span>' : ''}</td><td class="n ${cls(y.r)}">${P(y.r)}</td><td style="width:45%">${bar(y.r, y.r >= 0 ? 'var(--up)' : 'var(--dn)')}${bar(y.m, 'var(--mut)')}</td><td class="n xs mut">${y.m != null ? P(y.m) : ''}</td></tr>`).join('')}</tbody></table></div>
     ${H.best_year ? `<p class="xs mut">Best year ${H.best_year.y} (${P(H.best_year.r)}), worst ${H.worst_year.y} (${P(H.worst_year.r)}).</p>` : ''}</div>
    <div><h3>Its worst falls and recoveries</h3>
     ${(H.worst_falls || []).length ? `<div class="scroll"><table class="sm"><thead><tr><th>Peak</th><th class="n">Fall</th><th class="n">Took</th><th class="n">Recovered in</th></tr></thead><tbody>${H.worst_falls.map(f => `<tr><td>${esc(f.start)}</td><td class="n dn">${P(f.depth)}</td><td class="n">${Math.round(f.fall_days / 21)} mo</td><td class="n">${f.recovered ? Math.round(f.recover_days / 21) + ' mo' : '<span class="dn">not yet</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sm mut">No fall of more than 15% in the data.</p>'}
     <p class="xs mut">Months counted in trading time. A fall that has not recovered means the price is still below that old peak.</p></div>
   </div>
   <h3 id="j-hs" style="margin-top:14px">What happened next, in this stock's own past</h3>
   <p class="xs mut" style="margin-top:-4px">Each row is a set-up this stock has had before. A normal 3 months for it: ${P(N.avg)} on average, up ${N.pos != null ? (N.pos * 100).toFixed(0) : '–'}% of the time.</p>
   ${S.length ? `<div class="scroll"><table class="sm"><thead><tr><th>Set-up</th><th class="n">Times</th><th class="n">1 month later</th><th class="n">3 months later</th><th class="n">Up after 3M</th><th class="n hs">Worst 3M</th><th class="n">vs normal</th></tr></thead><tbody>${S.map(s => `<tr${s.active ? ' style="font-weight:700"' : ''}><td>${esc(s.name)}${s.active ? ' <span class="tag">now</span>' : ''}${s.reliable ? '' : ' <span class="xs mut">few cases</span>'}</td><td class="n">${s.n}</td><td class="n ${cls(s.avg1)}">${P(s.avg1)}</td><td class="n ${cls(s.avg3)}">${P(s.avg3)}</td><td class="n">${s.pos3 != null ? (s.pos3 * 100).toFixed(0) + '%' : '–'}</td><td class="n hs dn">${P(s.worst3)}</td><td class="n ${cls(s.vs_normal)}">${P(s.vs_normal)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sm mut">Not enough history.</p>'}
   ${H.months ? `<h3 id="j-hm" style="margin-top:14px">Seasons: how each calendar month has gone</h3>
   <div class="mgrid">${H.months.map(m => `<div class="mcell" style="background:${m.avg >= 0 ? `rgba(22,163,74,${Math.min(.55, Math.abs(m.avg) * 8).toFixed(2)})` : `rgba(220,38,38,${Math.min(.55, Math.abs(m.avg) * 8).toFixed(2)})`}"><b>${MN[m.m - 1]}</b><span>${P(m.avg)}</span><span class="xs">up ${(m.pos * 100).toFixed(0)}%</span></div>`).join('')}</div>
   <p class="xs mut">Average move in each month over ${H.months[0]?.n || ''} years, and how often it was positive. Research finds some month effects persist, but most are noise.</p>` : ''}
   ${pe || dy ? `<h3 id="j-hv" style="margin-top:14px">Valuation vs its own past</h3><div class="grid g2e">
    ${pe ? `<div><p class="sm">P/E now <b>${pe.now}</b> vs its own average of <b>${pe.avg}</b> (range ${pe.lo} to ${pe.hi}). ${pe.cheaper_than >= .75 ? '<span class="up">Cheaper than usual for this company.</span>' : pe.cheaper_than <= .25 ? '<span class="dn">Pricier than usual for this company.</span>' : 'About its usual valuation.'}</p><p class="xs mut">${pe.hist.map(h => `${h.y}: ${h.pe}`).join(' · ')}</p></div>` : ''}
    ${dy ? `<div><p class="sm">Dividend yield now <b>${(dy.now * 100).toFixed(2)}%</b> vs its own average of <b>${(dy.avg * 100).toFixed(2)}%</b>. ${dy.higher_than >= .75 ? '<span class="up">Higher than usual: cheaper, or the market doubts the payout.</span>' : dy.higher_than <= .25 ? 'Lower than usual: pricier, or the dividend was cut.' : 'About its usual yield.'}</p><p class="xs mut">${dy.hist.map(h => `${h.y}: ${(h.dy * 100).toFixed(1)}%`).join(' · ')}</p></div>` : ''}
   </div>` : ''}
  </section>`;
}

// ---- chart indicators (computed in the browser by ta.js from the daily bars)
const INDS = [['sma100', 'SMA 100', '#e879f9'], ['ema20', 'EMA 20', '#a78bfa'], ['ema50', 'EMA 50', '#fbbf24'], ['ema100', 'EMA 100', '#f472b6'], ['ema200', 'EMA 200', '#22d3ee'],
  ['bb', 'Bollinger', '#94a3b8'], ['vwap', 'VWAP 20d', '#34d399'], ['ichi', 'Ichimoku', '#60a5fa'], ['fib', 'Fibonacci', '#f59e0b'], ['sr', 'Support / resistance', '#ef4444'], ['vp', 'Volume profile', '#a3a3a3']];
const INDT = {sma100: 'The average closing price of the last 100 days (about 5 months). Price above the line = the stock has been rising over that time.',
  ema20: 'A 20-day average that gives more weight to the latest days, so it turns sooner. Good for spotting short-term turns.',
  ema50: 'A 50-day average weighted to recent days. Price above it = the medium-term trend is up.',
  ema100: 'A 100-day average weighted to recent days. A slower, steadier trend line.',
  ema200: 'A 200-day average weighted to recent days: the long-term trend. Many investors only buy when price is above it.',
  bb: 'Bollinger Bands: a channel around the 20-day average that widens when the price swings a lot. Touching the top band = stretched up; the bottom = stretched down; a narrow channel often comes before a big move.',
  vwap: 'VWAP: the average price people actually paid over the last 20 days, counting busy days more. Price above it = most recent buyers are in profit.',
  ichi: 'Ichimoku cloud: a Japanese trend system. Price above the shaded cloud = uptrend, below = downtrend, inside = no clear direction.',
  fib: 'Fibonacci levels: lines at 23.6%, 38.2%, 50% and 61.8% of the past year\'s big move. When a stock pulls back, traders watch these as places it may pause. A habit, not a law.',
  sr: 'Support (green) and resistance (red): prices where the stock has turned around several times. Support is where buyers stepped in before; resistance is where sellers did. The number shows how many times.',
  vp: 'Volume profile: the grey bars on the right show how many shares changed hands at each price over the last year. The longest bar is the price most people paid, which often acts like a magnet or a floor.'};
const SUBS = [['none', 'Lower panel: none'], ['rsi', 'RSI (14)'], ['macd', 'MACD'], ['stoch', 'Stochastic'], ['adx', 'ADX'], ['cci', 'CCI'], ['obv', 'On-balance volume'], ['roc', 'Rate of change (12)']];
const SUBT = {rsi: 'RSI measures how fast the price has moved over 2 weeks, from 0 to 100. Over 70 = it rose fast and may be stretched (overbought). Under 30 = it fell fast and may bounce (oversold). Around 50 = calm.',
  macd: 'MACD compares a fast and a slow average. When the orange line is above the blue line, momentum is improving; below, it is fading. Bars above zero = buyers stronger.',
  stoch: 'Stochastic shows where today\'s price sits within the last 2 weeks\' range, from 0 (bottom) to 100 (top). Over 80 = near the top of its recent range; under 20 = near the bottom.',
  adx: 'ADX measures how strong the trend is, not its direction. Under 20 = no real trend; over 25 = a clear trend; over 40 = a very strong one. Green above red = the trend is up.',
  cci: 'CCI shows how far the price is from its usual level. Above +100 = unusually strong; below −100 = unusually weak.',
  obv: 'On-balance volume adds up volume on up days and subtracts it on down days. A rising line = more trading on up days, a sign buyers are accumulating.',
  roc: 'Rate of change is simply the % change over the last 12 trading days. Above zero = higher than 12 days ago.'};
const SMAT = {20: 'The average closing price of the last 20 days (about a month): the short-term trend. Price above it = rising lately.', 50: 'The average of the last 50 days (about 2½ months): the medium-term trend.', 200: 'The average of the last 200 days (about 10 months): the long-term trend. Price above it usually means a long-term uptrend; many investors watch this line most.'};
// plain-English reading of the price chart, for people new to charts
function chartRead(d, rows) {
  if (!rows || rows.length < 60 || !window.TA) return '';
  const c = rows.map(r => r[4]), p = c[c.length - 1], sma = n => { const v = TA.sma(c, n); return v[v.length - 1]; }, s50 = sma(50), s200 = rows.length >= 200 ? sma(200) : null;
  const ch = n => c.length > n ? (p / c[c.length - 1 - n] - 1) * 100 : null, m1 = ch(21), m3 = ch(63), y1 = ch(252);
  const yr = c.slice(-252), lo = Math.min(...yr), hi = Math.max(...yr), pos = hi > lo ? (p - lo) / (hi - lo) : .5;
  const rsiA = TA.rsi(rows), rsi = rsiA[rsiA.length - 1], vol = rows.slice(-1)[0][5], av = rows.slice(-64, -1).reduce((s, r) => s + (r[5] || 0), 0) / 63, vr = av ? vol / av : null;
  const L = TA.levels(rows), sup = L.support[0]?.px, res = L.resistance[0]?.px, P = v => px(v, d.ccy);
  const up = s200 ? p > s50 && p > s200 : p > s50, dn = s200 ? p < s50 && p < s200 : p < s50;
  const trend = up ? `<b class="up">Uptrend.</b> The price (${P(p)}) is above its 50-day average (${P(s50)})${s200 ? ` and its 200-day average (${P(s200)})` : ''}: buyers have been in control for months.`
    : dn ? `<b class="dn">Downtrend.</b> The price (${P(p)}) is below its 50-day average (${P(s50)})${s200 ? ` and its 200-day average (${P(s200)})` : ''}: sellers have been in control.`
    : `<b>No clear trend.</b> The price (${P(p)}) is between its 50-day (${P(s50)}) and 200-day (${s200 ? P(s200) : '–'}) averages: the short and long-term pictures disagree.`;
  const L2 = [trend,
    `<b>Recent moves:</b> ${[m1 != null ? `${pc(m1, 1)} in a month` : '', m3 != null ? `${pc(m3, 1)} in 3 months` : '', y1 != null ? `${pc(y1, 1)} in a year` : ''].filter(Boolean).join(', ')}.`,
    `<b>Where it sits:</b> ${Math.round(pos * 100)}% of the way between its 1-year low (${P(lo)}) and high (${P(hi)})${pos > .9 ? ', close to its high' : pos < .1 ? ', close to its low' : ''}.`,
    rsi != null ? `<b>Momentum:</b> RSI ${Math.round(rsi)}: ${rsi > 70 ? 'it has risen fast and looks stretched; pauses or pullbacks are common from here' : rsi < 30 ? 'it has fallen fast and looks stretched downwards; bounces are common from here' : rsi >= 55 ? 'buyers slightly stronger, nothing extreme' : rsi <= 45 ? 'sellers slightly stronger, nothing extreme' : 'calm, neither side pushing hard'}.` : '',
    vr ? `<b>Trading activity:</b> ${big(vol)} shares traded in the latest session, ${vr >= 1.8 ? `${vr.toFixed(1)}× the usual amount: heavy trading, often a sign of news` : vr <= .6 ? 'well below usual: a quiet day' : 'about the usual amount'}.` : '',
    sup || res ? `<b>Prices to watch:</b> ${sup ? `support near ${P(sup)} (where buyers stepped in before)` : ''}${sup && res ? '; ' : ''}${res ? `resistance near ${P(res)} (where sellers stepped in before)` : ''}.` : ''].filter(Boolean);
  const bottom = up && rsi < 70 ? 'A healthy uptrend: the chart supports holding, and pullbacks toward the 50-day average have been buying chances.' : up ? 'Strong uptrend, but stretched for now: chasing it here carries more short-term risk.' : dn && rsi < 30 ? 'A downtrend that looks oversold: a bounce is possible, but the trend is still down.' : dn ? 'Downtrend: the chart argues for patience until the price climbs back above its averages.' : 'Mixed picture: the chart alone doesn\'t give a clear signal, so lean on the fundamentals.';
  return `<div class="readbox"><div class="mh">What this chart is telling you</div><ul>${L2.map(x => `<li>${x}</li>`).join('')}</ul><p class="sm" style="margin:6px 0 0"><b>In short:</b> ${bottom}</p>
   <details class="xs" style="margin-top:6px"><summary>New to charts? How to read this one</summary><p class="sm">Each <b>candle</b> is one day. Green = it closed higher than it opened; red = lower. The thin lines (wicks) show the day's high and low. The <b>coloured lines</b> are averages that smooth out the noise so you can see the trend. <b>Bars at the bottom</b> are volume: how many shares traded. Hover over or tap the chart to see the numbers for any day. The switches below add extra tools; each is explained in the list under them.</p></details></div>`;
}
function indNote(off) {
  const el = $('#indnote'); if (!el) return;
  if (off) { el.innerHTML = '<span class="mut">Indicators show on the 3M to 2Y daily charts.</span>'; return; }
  const on = [...Object.entries(smaOn).filter(([, v]) => v).map(([k]) => [`SMA ${k}`, {20: '#8b7cf6', 50: '#f59e0b', 200: '#38bdf8'}[k], SMAT[k]]),
    ...INDS.filter(([k]) => IND[k]).map(([k, l, c]) => [l, c, INDT[k]])];
  el.innerHTML = on.length ? `<div class="mut" style="margin-bottom:2px">On the chart now (hover or tap the chart to see each value):</div>${on.map(([l, c, t]) => `<div><b style="color:${c}">━ ${esc(l)}</b> <span class="mut">${esc(t)}</span></div>`).join('')}` : '<span class="mut">Switch on any indicator to draw it; its meaning appears here.</span>';
}

function overlays(rows) {
  if (!window.TA || rows.length < 30) return {over: [], hlines: []};
  const c = rows.map(r => r[4]), over = [], hlines = [];
  if (IND.sma100) over.push({vals: TA.sma(c, 100), c: '#e879f9', name: 'SMA 100'});
  [20, 50, 100, 200].forEach(n => { if (IND['ema' + n]) over.push({vals: TA.ema(c, n), c: INDS.find(x => x[0] === 'ema' + n)[2], dash: [5, 3], name: 'EMA ' + n}); });
  if (IND.bb) { const B = TA.boll(rows); over.push({vals: B.up, c: '#94a3b8', name: 'Bollinger top'}, {vals: B.mid, c: '#94a3b8', dash: [2, 3]}, {vals: B.lo, c: '#94a3b8', name: 'Bollinger bottom'}); }
  if (IND.vwap) over.push({vals: TA.vwap(rows), c: '#34d399', w: 1.6, name: 'VWAP'});
  if (IND.ichi) { const I = TA.ichimoku(rows); over.push({vals: I.tenkan, c: '#60a5fa', name: 'Ichimoku fast'}, {vals: I.kijun, c: '#f43f5e', name: 'Ichimoku slow'}, {vals: I.spanA, c: '#22c55e', dash: [3, 3]}, {vals: I.spanB, c: '#ef4444', dash: [3, 3]}); }
  if (IND.fib) { const F = TA.fib(rows); F.levels.forEach(l => hlines.push({px: l.px, c: '#f59e0b', label: `${(l.f * 100).toFixed(1)}%`, dash: [2, 4]})); }
  if (IND.sr) { const S = TA.levels(rows); S.support.forEach(s => hlines.push({px: s.px, c: '#22c55e', label: `support ×${s.n}`, dash: [6, 3]})); S.resistance.forEach(s => hlines.push({px: s.px, c: '#ef4444', label: `resistance ×${s.n}`, dash: [6, 3]})); }
  return {over, hlines, vprof: IND.vp ? TA.vprofile(rows) : null};
}
function drawSub(rows, range) {
  const el = $('#subpane'); if (!el) return;
  if (!rows || SUBP === 'none' || !window.TA) { el.innerHTML = ''; return; }
  const n = typeof range === 'number' ? Math.min(range, rows.length) : rows.length, sl = a => a.slice(rows.length - n);
  let S = [], lines = [], note = '';
  if (SUBP === 'rsi') { S = [{v: TA.rsi(rows), c: 'var(--br)'}]; lines = [30, 70]; note = 'Over 70 overbought, under 30 oversold'; }
  if (SUBP === 'macd') { const M = TA.macd(rows); S = [{v: M.macd, c: 'var(--br)'}, {v: M.signal, c: '#60a5fa'}, {v: M.hist, c: 'var(--mut)', bars: true}]; lines = [0]; note = 'MACD (orange) above its signal (blue) = improving momentum'; }
  if (SUBP === 'stoch') { const K = TA.stoch(rows); S = [{v: K.k, c: 'var(--br)'}, {v: K.d, c: '#60a5fa'}]; lines = [20, 80]; note = '%K and %D; over 80 near the top of the 2-week range'; }
  if (SUBP === 'adx') { const A = TA.adx(rows); S = [{v: A.adx, c: 'var(--br)'}, {v: A.pdi, c: '#22c55e'}, {v: A.ndi, c: '#ef4444'}]; lines = [20, 40]; note = 'ADX over 20 = trending; +DI (green) over −DI (red) = up'; }
  if (SUBP === 'cci') { S = [{v: TA.cci(rows), c: 'var(--br)'}]; lines = [-100, 100]; note = 'Beyond ±100 = unusually strong or weak'; }
  if (SUBP === 'obv') { S = [{v: TA.obv(rows), c: 'var(--br)'}]; note = 'Rising = volume on up days outweighs down days'; }
  if (SUBP === 'roc') { S = [{v: TA.roc(rows), c: 'var(--br)'}]; lines = [0]; note = '% change over 12 days'; }
  const all = S.flatMap(s => sl(s.v)).filter(v => v != null).concat(lines); if (!all.length) { el.innerHTML = ''; return; }
  const w = 600, h = 90, lo = Math.min(...all), hi = Math.max(...all), Y = v => h - 4 - (v - lo) / ((hi - lo) || 1) * (h - 8), X = i => i / (n - 1 || 1) * w;
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" style="border-top:1px solid var(--ln)">${lines.map(l => `<line x1="0" x2="${w}" y1="${Y(l)}" y2="${Y(l)}" stroke="var(--ln)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`).join('')}
    ${S.map(s => s.bars ? sl(s.v).map((v, i) => v == null ? '' : `<rect x="${X(i) - .8}" width="1.6" y="${Math.min(Y(0), Y(v))}" height="${Math.abs(Y(v) - Y(0))}" fill="${v >= 0 ? 'var(--up)' : 'var(--dn)'}" opacity=".5"/>`).join('')
      : `<polyline fill="none" stroke="${s.c}" stroke-width="1.4" vector-effect="non-scaling-stroke" points="${sl(s.v).map((v, i) => v == null ? '' : X(i).toFixed(1) + ',' + Y(v).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('')}</svg>
    <div class="xs mut">${esc(SUBS.find(x => x[0] === SUBP)[1])}: ${esc(SUBT[SUBP] || note)}${(() => { const v = sl(S[0].v).filter(x => x != null).slice(-1)[0]; return v != null ? ` <b style="color:var(--ink)">Now: ${(+v).toFixed(Math.abs(v) < 10 ? 1 : 0)}${SUBP === 'roc' ? '%' : ''}</b>` : ''; })()}</div>`;
}
function techHTML(d) {
  const rows = (d.ohlc || []).filter(r => r[4] != null);
  if (!window.TA || rows.length < 60) return '';
  const T = TA.reading(rows), G = {}; T.signals.forEach(s => (G[s.group] = G[s.group] || []).push(s));
  const lv = TA.levels(rows), fb = TA.fib(rows), vp = TA.vprofile(rows);
  const ic = v => v > 0 ? '<span class="up">▲ bullish</span>' : v < 0 ? '<span class="dn">▼ bearish</span>' : '<span class="mut">● neutral</span>';
  const P = v => px(v, d.ccy);
  return `<section class="card" id="j-ta" style="margin-top:12px"><h2>Technical reading <span class="tag">${esc(T.label)} · ${T.up} bullish, ${T.dn} bearish of ${T.signals.length}</span></h2>
   <p class="sm mut" style="margin-top:-4px">Each indicator read the textbook way, from ${rows.length} daily bars up to ${esc(rows[rows.length - 1][0])}. This is a description of the chart, not a forecast: in our tests, chart signals alone had little power to predict the next 3 months (see Help). Turn any of them on in the chart above.</p>
   ${T.conflicts.length ? `<div class="callout" style="margin:8px 0"><b>Signals that disagree</b><ul style="margin:6px 0 0;padding-left:18px">${T.conflicts.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
   <div class="grid g2e">${Object.entries(G).map(([g, a]) => `<div><h3>${esc(g)}</h3><div class="scroll"><table class="sm"><tbody>${a.map(s => `<tr><td>${esc(s.name)}<div class="xs mut">${esc(s.why)}</div></td><td class="n">${esc(s.value)}</td><td class="n" style="white-space:nowrap">${ic(s.dir)}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}
    <div><h3>Key price levels</h3><div class="scroll"><table class="sm"><tbody>
     ${lv.resistance.slice().reverse().map(s => `<tr><td>Resistance <span class="xs mut">turned here ${s.n}×</span></td><td class="n dn">${P(s.px)}</td></tr>`).join('')}
     <tr><td><b>Price now</b></td><td class="n"><b>${P(rows[rows.length - 1][4])}</b></td></tr>
     ${lv.support.map(s => `<tr><td>Support <span class="xs mut">turned here ${s.n}×</span></td><td class="n up">${P(s.px)}</td></tr>`).join('')}
     <tr><td>Most traded price (1 year)</td><td class="n">${P(vp.poc)}</td></tr>
     <tr><td>Fibonacci 38.2% / 50% / 61.8% <span class="xs mut">of the 1-year ${fb.upTrend ? 'rise' : 'fall'}</span></td><td class="n">${fb.levels.filter(l => [.382, .5, .618].includes(l.f)).map(l => P(l.px)).join(' / ')}</td></tr>
    </tbody></table></div></div></div></section>`;
}

// ---- valuation models (valuation.js): ranges per method, a football-field chart, DCF sliders and a sensitivity grid
function valHTML(d) {
  if (!window.VAL || d.cls && !['Stock', 'REIT'].includes(d.cls)) return '';
  const V = VAL.inputs(d, D);
  if (!V.ok) return `<section class="card" id="j-vm" style="margin-top:12px"><h2>Valuation models</h2><p class="sm mut">Not available for this stock: ${esc(V.why)}</p></section>`;
  return `<section class="card" id="j-vm" style="margin-top:12px"><h2>Valuation models <span class="tag">estimates, not facts</span></h2>
   <p class="sm mut" style="margin-top:-4px">Six ways to estimate what a share is worth, each as a range. They often disagree, and small changes in assumptions move them a lot, so read them as a sense check against the price, not a target. Change the assumptions below; your changes are not saved.</p>
   <div id="vmbox"></div></section>`;
}
function wireVal(d) {
  const box = $('#vmbox'); if (!box) return;
  const V = VAL.inputs(d, D), m = V.meta, p = {...V.inp}; let mos = 20, basis = 'mid';
  const P = v => v == null ? '–' : px(v, d.ccy), pct = v => v == null ? '–' : v.toFixed(1) + '%';
  const SL = [['g', 'Revenue growth, years 1-5', -10, 30, .5, m.cagr != null ? `history: ${m.cagr.toFixed(1)}% a year over ${m.years - 1} years` : 'no history: Yahoo growth'],
    ['opm', 'Operating margin', -10, 70, .5, 'default: median of the last 3 years'], ['reinv', 'Net reinvestment (capex etc.) % of revenue', -10, 40, .5, 'default: set so year 0 matches its actual free cash flow'],
    ['tax', 'Tax rate', 0, 40, .5, `default: headline ${m.reg} corporate rate`], ['wacc', 'Discount rate (WACC)', 4, 18, .1, `risk-free ${m.rf.toFixed(2)}% (${m.rfSrc}) + beta ${m.beta.toFixed(2)} × ${m.ERP}% equity premium, blended with debt`],
    ['tg', 'Growth after year 10', 0, 4, .1, 'long-run growth; kept below the risk-free rate'], ['ke', 'Cost of equity (for dividends)', 4, 18, .1, 'risk-free + beta × equity premium']];
  const draw = () => {
    const R = VAL.ranges(d, D, p, m), L = R.list, price = d.px;
    const base = L.filter(x => x.name !== 'Analyst targets').map(x => x.base), mid = VAL.med(base);
    const sm = innerWidth < 600, VW = Math.max(360, Math.min(900, ($('#vmbox')?.clientWidth || 600))), LW = sm ? 118 : 200, lo = Math.min(price, ...L.map(x => x.lo)) * .9, hi = Math.max(price, ...L.map(x => x.hi)) * 1.05, X = v => LW + (v - lo) / ((hi - lo) || 1) * (VW - LW - 10);
    const ff = L.length ? `<svg viewBox="0 0 ${VW} ${L.length * 34 + 30}" width="100%" role="img" aria-label="valuation ranges">
      ${L.map((x, i) => `<text x="0" y="${i * 34 + 23}" font-size="${sm ? 12 : 13}" fill="var(--ink)">${esc(sm ? x.name.replace('Discounted cash flow', 'DCF').replace('Dividend discount', 'Dividends').replace('Its own past P/E', 'Own past P/E') : x.name)}</text><rect x="${X(x.lo)}" y="${i * 34 + 10}" width="${Math.max(2, X(x.hi) - X(x.lo))}" height="16" rx="3" fill="${x.name === 'Analyst targets' ? 'var(--mut)' : 'var(--br)'}" opacity=".45"/><line x1="${X(x.base)}" x2="${X(x.base)}" y1="${i * 34 + 8}" y2="${i * 34 + 28}" stroke="var(--ink)" stroke-width="2"/>`).join('')}
      <line x1="${X(price)}" x2="${X(price)}" y1="2" y2="${L.length * 34 + 8}" stroke="var(--dn)" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${X(price) > VW * .7 ? X(price) - 4 : X(price) + 4}" text-anchor="${X(price) > VW * .7 ? 'end' : 'start'}" y="${L.length * 34 + 22}" font-size="12" fill="var(--dn)">price ${esc(P(price))}</text></svg>` : '<p class="mut">Not enough data for any method.</p>';
    const S = !m.fin ? VAL.scen(m, p) : null, G = !m.fin && S?.base ? VAL.grid(m, p) : null;
    const mos0 = mid ? (mid / price - 1) * 100 : null, Q = VAL.quality(d, m, L, R.peers);
    const fair = basis === 'mid' ? mid : basis === 'dcf' ? L.find(x => x.name === 'Discounted cash flow')?.base : basis === 'an' ? L.find(x => x.name === 'Analyst targets')?.base : mid;
    const lows = L.filter(x => x.name !== 'Analyst targets').map(x => x.lo), bear = lows.length ? VAL.med(lows) : null;
    const entry = fair ? fair * (1 - mos / 100) : null, upside = fair ? fair / price - 1 : null, down = bear ? Math.min(0, bear / price - 1) : null, rr = upside > 0 && down ? upside / -down : null;
    const planner = fair ? `<div class="card" style="margin:10px 0" id="vplan"><h3 style="margin-top:0">Entry planner</h3>
      <div class="row" style="gap:10px;flex-wrap:wrap"><label class="sm">Fair value from <select id="vbasis"><option value="mid" ${basis === 'mid' ? 'selected' : ''}>middle of the models</option>${L.some(x => x.name === 'Discounted cash flow') ? `<option value="dcf" ${basis === 'dcf' ? 'selected' : ''}>DCF only</option>` : ''}${L.some(x => x.name === 'Analyst targets') ? `<option value="an" ${basis === 'an' ? 'selected' : ''}>analyst targets</option>` : ''}</select></label>
       <label class="sm" style="flex:1;min-width:200px">Margin of safety you want: <b>${mos}%</b><input type="range" id="vmos" min="0" max="50" step="5" value="${mos}" style="width:100%"></label></div>
      <div class="kv"><div><div class="k">Estimated fair value</div><div class="val">${P(fair)}</div></div><div><div class="k">Attractive entry price</div><div class="val ${price <= entry ? 'up' : ''}">${P(entry)}</div><div class="xs ${price <= entry ? 'up' : 'mut'}">${price <= entry ? 'price is at or below it now' : `price would need to fall ${pc((entry / price - 1) * 100, 0)}`}</div></div>
       <div><div class="k">Potential upside</div><div class="val ${cls(upside)}">${pc(upside * 100, 0)}</div></div><div><div class="k">Downside scenario</div><div class="val dn">${down != null ? pc(down * 100, 0) : '–'}</div><div class="xs mut">median of the models' low cases</div></div>
       <div><div class="k">Reward / risk</div><div class="val ${rr >= 2 ? 'up' : rr != null && rr < 1 ? 'dn' : ''}">${rr != null ? rr.toFixed(1) + ' : 1' : upside > 0 ? 'no modelled downside' : 'n/a'}</div><div class="xs mut">${rr >= 2 ? 'upside at least twice the downside' : rr != null && rr < 1 ? 'more to lose than to gain' : upside <= 0 ? 'price is above fair value: no upside to weigh' : ''}</div></div></div>
      <p class="xs mut">Entry price = fair value × (1 − margin of safety). A margin of safety leaves room for the valuation to be wrong; 20-30% is common for single stocks.</p></div>` : '';
    const conf = `<p class="sm" style="margin:6px 0">Valuation confidence: <b class="${Q.level === 'High' ? 'up' : Q.level === 'Low' ? 'dn' : ''}">${Q.level}</b> <span class="xs mut">(${L.filter(x => x.name !== 'Analyst targets').length} methods${Q.spread ? `, highest ${Q.spread.toFixed(1)}× the lowest` : ''})</span></p>${Q.warnings.length ? `<ul class="xs" style="margin:0 0 6px;padding-left:18px">${Q.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`;

    box.innerHTML = `${m.convNote ? `<p class="xs mut">${esc(m.convNote)}</p>` : ''}
     <div class="kv"><div><div class="k">Middle of the model values</div><div class="val">${P(mid)}</div></div><div><div class="k">Price now</div><div class="val">${P(price)}</div></div>
      <div><div class="k">Model middle vs price</div><div class="val ${cls(mos0)}">${mos0 == null ? '–' : (mos0 > 0 ? '+' : '') + mos0.toFixed(0) + '%'}</div></div>
      ${m.fcfLast != null ? `<div><div class="k">Free cash flow yield</div><div class="val">${(m.fcfLast / m.mcap * 100).toFixed(1)}%</div></div>` : ''}</div>
     <p class="xs mut">How much the median model value (excluding analyst targets) sits above (+) or below (−) today's price; a positive gap is the margin of safety. ${mos0 != null ? mos0 > 25 ? 'The models point well above the price; check why the market disagrees before trusting that.' : mos0 < -25 ? 'The price is well above most models; the market expects more than these assumptions.' : 'The price is within the range the models give.' : ''}</p>
     ${conf}${planner}
     ${ff}
     <div class="scroll"><table class="sm"><thead><tr><th>Method</th><th class="n">Low</th><th class="n">Middle</th><th class="n">High</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.name)}<div class="xs mut vhow" style="max-width:420px">${esc(x.how)}</div></td><td class="n">${P(x.lo)}</td><td class="n"><b>${P(x.base)}</b></td><td class="n">${P(x.hi)}</td></tr>`).join('')}</tbody></table></div>
     ${m.fin ? '<p class="xs mut">Banks and insurers are valued on book value, earnings and dividends: free cash flow and EV/EBITDA do not mean the same thing for lenders, so those models are left out.</p>' : ''}
     <h3 style="margin-top:12px">Assumptions</h3>
     <div class="grid g2e">${SL.filter(([k]) => !(m.fin && ['g', 'opm', 'reinv', 'wacc'].includes(k))).map(([k, l, a, b, st, note]) => `<label class="sm" style="display:block">${esc(l)}: <b id="vv-${k}">${pct(p[k])}</b>
       <input type="range" min="${a}" max="${b}" step="${st}" value="${p[k] ?? 0}" data-k="${k}" style="width:100%"><span class="xs mut">${esc(note)} · default ${pct(V.def[k])}</span></label>`).join('')}</div>
     <button class="ghost" id="vreset" style="margin-top:6px">Reset to defaults</button>
     ${S?.base ? `<h3 style="margin-top:12px">Discounted cash flow</h3>
      <div class="kv"><div><div class="k">Bear</div><div class="val">${P(S.bear?.per)}</div></div><div><div class="k">Base</div><div class="val">${P(S.base.per)}</div></div><div><div class="k">Bull</div><div class="val">${P(S.bull?.per)}</div></div>
       <div><div class="k">Value from beyond year 10</div><div class="val">${(S.base.tvShare * 100).toFixed(0)}%</div></div></div>
      <p class="xs mut">Starts from revenue of ${esc(P(m.rev0))} (year to ${esc(m.periodEnd || '')}), net debt ${esc(P(m.debt - m.cash))} and ${(m.shares / 1e6).toFixed(0)}m shares. Free cash flow each year = revenue × (margin × (1 − tax) − reinvestment).</p>
      <h3>Sensitivity: value per share by discount rate and long-run growth</h3>
      <div class="scroll"><table class="sm"><thead><tr><th>WACC \\ growth</th>${G.T.map(t => `<th class="n">${t}%</th>`).join('')}</tr></thead><tbody>${G.W.map((w, i) => `<tr><td>${w}%</td>${G.v[i].map((v, j) => `<td class="n ${v == null ? 'mut' : v > price ? 'up' : 'dn'}"${i === 2 && j === 2 ? ' style="font-weight:700;outline:1px solid var(--br)"' : ''}>${v == null ? '–' : P(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="xs mut">Green = above today's price. The middle cell is your current assumptions.</p>` : ''}
     <p class="xs mut">Sources: company annual reports and Yahoo Finance (figures as of the last data update); peer multiples from ${R.peers.n} stocks (${esc(R.peers.basis)}); risk-free rate from ${esc(m.rfSrc)}; the ${m.ERP}% equity premium and tax rates are assumptions. Not investment advice.</p>`;
    box.querySelectorAll('input[type=range]').forEach(el => el.oninput = e => { p[e.target.dataset.k] = +e.target.value; draw(); });
    $('#vreset').onclick = () => { Object.assign(p, V.inp); draw(); };
    if ($('#vmos')) $('#vmos').oninput = e => { mos = +e.target.value; draw(); };
    if ($('#vbasis')) $('#vbasis').onchange = e => { basis = e.target.value; draw(); };
  };
  draw();
}

// ---- ML forecasts by horizon (from the ML lab) and a GARCH price band
function labHTML(d) {
  const Z0 = d.lab, Gb = d.hist?.garch;
  if (!Z0 && !Gb) return '';
  // the 3-month row uses the main engine (the same view as the verdict above), so the page never shows two different 3-month forecasts
  const Z = Z0 ? {...Z0} : null;
  if (Z && d.calib) Z['60'] = {p_cal: d.calib.beat_median, e: d.calib.avg_excess, lo: Z0['60']?.lo, hi: Z0['60']?.hi, main: true}; else if (Z) delete Z['60'];
  const HN = {1: '1 day', 5: '5 days', 20: '1 month', 60: '3 months', 90: '90 days', 180: '9 months'};
  const P = v => v == null ? '–' : (v * 100).toFixed(1) + '%';
  return `<section class="card" id="j-lab" style="margin-top:12px"><h2>Model forecasts by horizon <span class="tag">estimates</span></h2>
   <p class="sm mut" style="margin-top:-4px">Separate models for each horizon, each tested on history before use. "Chance to beat" is the share of stocks with similar forecasts that really beat the median stock in testing, not the model's raw output. Ranges show where 80% of those stocks ended up. All relative to the median stock in its market, not absolute returns.</p>
   ${Z ? `<div class="scroll"><table class="sm"><thead><tr><th style="min-width:84px">Horizon</th><th class="n">Chance to beat</th><th class="n">vs median<span class="rngm xs mut" style="display:none"> (80% range)</span></th><th class="n rngc">80% range</th><th class="hs">How good this horizon's model is</th></tr></thead><tbody>
    ${Object.keys(Z).sort((x, y) => x - y).map(h => { const z = Z[h]; return `<tr><td style="min-width:84px">${HN[h] || h + ' days'}${z.main ? '<div class="xs mut">main engine</div>' : ''}</td><td class="n ${z.p_cal >= .53 ? 'up' : z.p_cal <= .47 ? 'dn' : ''}">${P(z.p_cal)}</td><td class="n ${cls(z.e)}">${z.e > 0 ? '+' : ''}${P(z.e)}<div class="xs mut rngm">${P(z.lo)} to ${P(z.hi)}</div></td><td class="n rngc">${P(z.lo)} to ${P(z.hi)}</td><td class="lgrade hs" data-h="${z.main ? 'main' : h}"><span class="xs mut">…</span></td></tr>`; }).join('')}</tbody></table></div>
    <p class="xs mut">Chance to beat = chance of beating the median stock; "vs median" = expected return relative to it. A near-50% chance means the models see nothing unusual. Never treat a forecast alone as a reason to buy. <a href="#lab">See every model's test results</a>.</p>` : ''}
   ${Gb ? `<h3 style="margin-top:10px">Volatility band (GARCH)</h3><p class="sm">Over the next ${Gb.days} trading days, a GARCH(1,1) model expects swings of about <b>±${(Gb.sigma * 100).toFixed(1)}%</b> (${Gb.ann}% a year; the last 3 months ran at ±${(Gb.hist_sigma * 100).toFixed(1)}%). On that basis the price would stay between <b>${px(d.px * (1 + Gb.lo), d.ccy)}</b> and <b>${px(d.px * (1 + Gb.hi), d.ccy)}</b> about 80% of the time.</p>
    <p class="xs mut">GARCH forecasts the size of moves, not their direction. Real markets have more surprises than the model assumes, especially around earnings.</p>` : ''}
  </section>`;
}
async function fillLabGrades() {
  const cells = $$('.lgrade'); if (!cells.length || !window.IDK.loadLab) return;
  const L = await window.IDK.loadLab();
  const E = D.model?.metrics?.Ensemble;
  cells.forEach(c => { if (c.dataset.h === 'main') { c.innerHTML = E ? `<span class="${E.ic_t >= 2 ? 'up' : ''}">${E.ic_t >= 2 ? 'Real but small edge' : 'Weak edge'}</span> <span class="xs mut">IC ${(E.ic || 0).toFixed(3)}, t ${(E.ic_t || 0).toFixed(1)}</span>` : ''; return; }
    const m = L?.horizons?.[c.dataset.h], g = window.IDK.labGrade(m); c.innerHTML = m ? `<span class="${g[1]}">${g[0]}</span> <span class="xs mut">IC ${m.ic.toFixed(3)}, t ${m.ic_t ?? '–'}</span>` : '<span class="xs mut">not tested</span>'; });
}

// ---- extra risk measures from the daily bars: VaR, CVaR, Sortino, gaps, earnings-day moves, liquidity
// "What others think": analysts, the news, big investors, short sellers and how busy trading is
function opinionHTML(d) {
  const I = d.info || {}, R = d.recs || [], r0 = R[0], r3 = R[3] || R[R.length - 1], P = v => px(v, d.ccy);
  const tot = r0 ? r0.strongBuy + r0.buy + r0.hold + r0.sell + r0.strongSell : 0, pos = r0 ? r0.strongBuy + r0.buy : 0, neg = r0 ? r0.sell + r0.strongSell : 0;
  const cons = !tot ? null : pos / tot >= .6 ? 'Buy' : neg / tot >= .4 ? 'Sell' : pos / tot >= .4 ? 'Lean buy' : 'Hold';
  const pos3 = r3 ? (r3.strongBuy + r3.buy) / Math.max(1, r3.strongBuy + r3.buy + r3.hold + r3.sell + r3.strongSell) : null;
  const seg = (n, c, l) => n ? `<span title="${l}: ${n}" style="flex:${n};background:${c};height:100%"></span>` : '';
  const tgt = I.targetMeanPrice, up = tgt && d.px ? (tgt / d.px - 1) * 100 : null;
  const news = (d.news || []).filter(n => n.sent != null), np = news.filter(n => n.sent > .2).length, nn = news.filter(n => n.sent < -.2).length;
  const inst = I.heldPercentInstitutions, ins = I.heldPercentInsiders, sh = d.short ?? (I.shortPercentOfFloat != null ? I.shortPercentOfFloat * 100 : null);
  const lastVol = (d.ohlc || []).slice(-1)[0]?.[5], av = I.averageVolume || (() => { const v = (d.ohlc || []).slice(-64, -1).map(x => x[5]).filter(Boolean); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; })(), vr = lastVol && av ? lastVol / av : d.vr;
  const box = (t, body) => `<div class="opbox"><div class="mh">${t}</div>${body}</div>`;
  return `<h2>What others think</h2><p class="sm mut" style="margin-top:-4px">The site's own verdict is above. Here is what professional analysts, the news, big investors and traders are saying with their money.</p>
  <div class="grid g2">
   ${box('Professional analysts', tot ? `<p class="sm" style="margin:0 0 6px"><b style="font-size:18px">${cons}</b> <span class="mut">consensus of ${tot} analyst${tot > 1 ? 's' : ''}</span></p>
     <div style="display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--ln)">${seg(r0.strongBuy, '#16a34a', 'Strong buy')}${seg(r0.buy, '#4ade80', 'Buy')}${seg(r0.hold, '#a3a3a3', 'Hold')}${seg(r0.sell, '#f87171', 'Sell')}${seg(r0.strongSell, '#dc2626', 'Strong sell')}</div>
     <p class="xs" style="margin:4px 0 6px"><span class="up">${pos} buy</span> · <span class="mut">${r0.hold} hold</span> · <span class="dn">${neg} sell</span>${pos3 != null && Math.abs(pos / tot - pos3) >= .05 ? ` · <b>${pos / tot > pos3 ? 'more positive' : 'less positive'} than 3 months ago</b> (${Math.round(pos3 * 100)}% → ${Math.round(pos / tot * 100)}% buy)` : ''}</p>
     ${tgt ? `<p class="sm" style="margin:0">Average 12-month price target <b>${P(tgt)}</b>, <b class="${cls(up)}">${pc(up, 0)}</b> from today${I.targetLowPrice ? ` (lowest ${P(I.targetLowPrice)}, highest ${P(I.targetHighPrice)})` : ''}.</p>` : ''}
     <p class="xs mut" style="margin:6px 0 0">Analysts work for banks and brokers. They are often too optimistic and change their minds slowly, so use this as one opinion, not the answer.</p>` : '<p class="sm mut">No analysts cover this one in our data.</p>')}
   ${box('In the news', news.length ? `<p class="sm" style="margin:0 0 4px"><b style="font-size:18px">${d.sent > .2 ? 'Positive' : d.sent < -.2 ? 'Negative' : 'Mixed'}</b> <span class="mut">tone across ${news.length} recent headlines</span></p>
     <p class="xs" style="margin:0 0 6px"><span class="up">${np} positive</span> · <span class="mut">${news.length - np - nn} neutral</span> · <span class="dn">${nn} negative</span></p>
     ${d.news[0] ? `<p class="sm" style="margin:0">Latest: ${d.news[0].url ? `<a href="${url(d.news[0].url)}" target="_blank" rel="noopener">${esc(d.news[0].title)}</a>` : esc(d.news[0].title)} <span class="xs mut">(${esc(d.news[0].src || '')})</span></p>` : ''}
     <p class="xs mut" style="margin:6px 0 0">Tone is read by a language model from the headlines. <a href="#s-${esc(d.t)}@j-n">All news</a></p>` : '<p class="sm mut">No recent news found.</p>')}
   ${box('Big investors and short sellers', `<ul class="sm" style="margin:0;padding-left:16px">${inst != null ? `<li><b>${pct0(inst)}</b> of shares are owned by funds and institutions${inst > .6 ? ': big money is heavily invested' : inst < .2 ? ': mostly owned by individuals or founders' : ''}.</li>` : ''}${ins != null ? `<li><b>${pct0(ins)}</b> owned by insiders (management and founders)${ins > .1 ? ': they have plenty of their own money at stake' : ''}.</li>` : ''}${sh != null ? `<li><b>${(+sh).toFixed(1)}%</b> of shares are sold short (bets the price will fall): ${sh > 10 ? 'high, many traders expect a drop' : sh > 5 ? 'moderate' : 'low, few traders are betting against it'}.</li>` : ''}</ul>${inst == null && ins == null && sh == null ? '<p class="sm mut">Ownership data not available for this market.</p>' : ''}`)}
   ${box('How busy trading is', `<ul class="sm" style="margin:0;padding-left:16px">${lastVol ? `<li><b>${big(lastVol)}</b> shares traded in the latest session${av ? `, vs <b>${big(av)}</b> on an average day` : ''}.</li>` : ''}${vr ? `<li>That's <b>${vr.toFixed(1)}×</b> normal: ${vr >= 2 ? 'unusually heavy, usually because of news' : vr >= 1.3 ? 'busier than usual' : vr <= .7 ? 'quieter than usual' : 'a normal day'}.</li>` : ''}${lastVol && d.px ? `<li>Roughly <b>${big(lastVol * d.px, d.ccy)}</b> changed hands.</li>` : ''}</ul><p class="xs mut" style="margin:6px 0 0">Heavy trading on a rising day suggests buyers are keen; on a falling day, sellers. <a href="#s-${esc(d.t)}@j-f">Money flow</a></p>`)}
  </div><p class="xs mut" style="margin:8px 0 0">Sources: analyst ratings and ownership from Yahoo Finance; headlines from the outlets named. Opinions of individual investors on forums and social media aren't tracked.</p>`;
}
const pct0 = x => (x * 100).toFixed(0) + '%';
function riskExtra(d) {
  const R = (d.ohlc || []).filter(r => r[4] != null).slice(-253); if (R.length < 120) return '';
  const ret = R.slice(1).map((r, i) => r[4] / R[i][4] - 1), s = [...ret].sort((x, y) => x - y), k = Math.floor(s.length * .05);
  const var95 = -s[k], cvar = -s.slice(0, k + 1).reduce((x, y) => x + y, 0) / (k + 1);
  const m = ret.reduce((x, y) => x + y, 0) / ret.length, dn = Math.sqrt(ret.reduce((x, y) => x + Math.min(0, y) ** 2, 0) / ret.length), sortino = dn ? m / dn * Math.sqrt(252) : null;
  const gaps = R.slice(1).map((r, i) => r[1] != null && R[i][4] ? r[1] / R[i][4] - 1 : null).filter(x => x != null), big = gaps.filter(g => Math.abs(g) > .03);
  const ed = new Set((d.earnings || []).map(e => e.date)), byDate = Object.fromEntries(R.map((r, i) => [r[0], i]));
  const emoves = [...ed].map(dt => { const i = byDate[dt]; if (i == null || i < 1) return null; const i2 = Math.min(i + 1, R.length - 1); return Math.max(Math.abs(R[i][4] / R[i - 1][4] - 1), Math.abs(R[i2][4] / R[i - 1][4] - 1)); }).filter(x => x != null);
  const emove = emoves.length ? emoves.reduce((x, y) => x + y, 0) / emoves.length : null;
  const dv = d.dv, liq = dv == null ? null : dv < 1e6 ? 'Thin: under US$1m traded a day; large orders can move the price' : dv < 1e7 ? 'Moderate: US$1-10m traded a day' : 'Deep: over US$10m traded a day';
  const flags = [];
  if ((d.sc ?? 0) >= 70 && ((d.vol ?? 0) > 45 || var95 > .045)) flags.push('High score, but also high risk: size any position smaller than usual.');
  if (d.ed) flags.push(`Earnings due ${d.ed}: in the past year its earnings days moved it ${emove != null ? (emove * 100).toFixed(1) + '% on average' : 'more than usual'}.`);
  if (big.length >= 5) flags.push(`${big.length} overnight gaps of more than 3% in the past year: stop-loss orders may fill well below their level.`);
  return `<h3 style="margin-top:10px">More risk measures (1 year, daily)</h3><div class="kv">
    <div><div class="k">1-day VaR 95%</div><div class="val">${(var95 * 100).toFixed(1)}%</div></div><div><div class="k">1-day CVaR 95%</div><div class="val">${(cvar * 100).toFixed(1)}%</div></div>
    <div><div class="k">Sortino</div><div class="val">${sortino == null ? '–' : sortino.toFixed(2)}</div></div><div><div class="k">Gaps over 3%</div><div class="val">${big.length}</div></div>
    ${emove != null ? `<div><div class="k">Average earnings-day move</div><div class="val">${(emove * 100).toFixed(1)}%</div></div>` : ''}</div>
    ${liq ? `<p class="sm">Liquidity: ${esc(liq)}.</p>` : ''}
    ${flags.length ? `<ul style="margin:6px 0 0;padding-left:18px" class="sm">${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    <p class="xs mut">VaR: on 95% of days the loss was smaller. CVaR: the average loss on the worst 5% of days. Sortino: return per unit of downside swings (rf = 0).</p>`;
}

// ---- automated research report: every part of the page condensed, with contradictions and missing data called out
function reportHTML(d) {
  if (d.cls && !['Stock', 'REIT'].includes(d.cls)) return '';
  const rows = (d.ohlc || []).filter(r => r[4] != null), T = window.TA && rows.length >= 60 ? TA.reading(rows) : null;
  let V = null, vmid = null; try { const I = window.VAL ? VAL.inputs(d, D) : null; if (I?.ok) { V = {I, R: VAL.ranges(d, D, I.inp, I.meta)}; vmid = VAL.med(V.R.list.filter(x => x.name !== 'Analyst targets').map(x => x.base)); } } catch {}
  const L60 = d.calib ? {p_cal: d.calib.beat_median, lo: d.lab?.['60']?.lo, hi: d.lab?.['60']?.hi} : null, L180 = d.lab?.['180'], fr = d.f_reasons || [], I = d.info || {}, gb = d.hist?.garch;
  const good = fr.filter(x => x.effect === 'up').map(x => x.text), bad = fr.filter(x => x.effect === 'down').map(x => x.text);
  const bull = /Buy/.test(d.rt || ''), bear = /Sell/.test(d.rt || '');
  const contra = [];
  if (T && bull && T.score < 40) contra.push(`The overall verdict is ${d.rt}, but the chart reads ${T.label.toLowerCase()}.`);
  if (T && bear && T.score > 60) contra.push(`The verdict is ${d.rt}, yet the chart reads ${T.label.toLowerCase()}.`);
  if (vmid && bull && vmid < d.px * .8) contra.push(`Rated ${d.rt}, but the valuation models put its middle value ${pc((vmid / d.px - 1) * 100, 0)} from the price.`);
  if (vmid && bear && vmid > d.px * 1.25) contra.push(`Rated ${d.rt}, although the valuation models sit ${pc((vmid / d.px - 1) * 100, 0)} above the price.`);
  if (L60 && bull && L60.p_cal < .48) contra.push(`The 3-month forecast model gives only a ${(L60.p_cal * 100).toFixed(0)}% chance of beating the median stock.`);
  if (L60 && bear && L60.p_cal > .53) contra.push(`The 3-month forecast model gives a ${(L60.p_cal * 100).toFixed(0)}% chance of beating the median stock.`);
  if (d.up != null && d.up > 20 && bear) contra.push(`Analysts see ${pc(d.up, 0)} upside, against the site's ${d.rt}.`);
  if (d.up != null && d.up < -5 && bull) contra.push(`Analysts' average target is below the price (${pc(d.up, 0)}).`);
  const miss = [];
  if (!(d.annual || []).length) miss.push('annual financial statements');
  if (!I.numberOfAnalystOpinions) miss.push('analyst coverage');
  if (!d.lab) miss.push('horizon forecasts (not in the modelled set)');
  if (!d.hist) miss.push('long price history');
  if (!(d.news || []).length) miss.push('recent company news');
  if (!d.earnings?.length) miss.push('earnings history');
  if (d.r !== 'US') miss.push('point-in-time tests of fundamentals outside the US (models were tested on US stocks)');
  const cat = [];
  if (d.ed) cat.push(`Earnings due ${d.ed}.`);
  if (d.up != null) cat.push(`Analysts' average target implies ${pc(d.up, 0)}${I.numberOfAnalystOpinions ? ` (${I.numberOfAnalystOpinions} analysts)` : ''}.`);
  (d.news || []).slice(0, 2).forEach(n => cat.push(`News: ${n.title}${n.src ? ` (${n.src})` : ''}.`));
  const risks = [];
  if (d.vol != null) risks.push(`Volatility ${d.vol}% a year${d.beta != null ? `, beta ${num(d.beta, 2)}` : ''}.`);
  if (d.hist?.max_dd != null) risks.push(`Worst fall in its history ${pc(d.hist.max_dd * 100, 0)}.`);
  if (I.debtToEquity > 150) risks.push(`High debt: debt/equity ${num(I.debtToEquity, 0)}.`);
  if (d.short > 8) risks.push(`High short interest (${d.short}% of shares).`);
  bad.slice(0, 3).forEach(x => risks.push(x));
  const S = V && !V.I.meta.fin ? VAL.scen(V.I.meta, V.I.inp) : null, A = V?.R.list.find(x => x.name === 'Analyst targets');
  const sc = S?.base ? [['Bear', S.bear?.per], ['Base', S.base.per], ['Bull', S.bull?.per]] : A ? [['Bear (analyst low)', A.lo], ['Base (analyst mean)', A.base], ['Bull (analyst high)', A.hi]] : null;
  const li = a => a.length ? `<ul style="margin:4px 0 0;padding-left:18px">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="xs mut">Nothing stands out.</p>';
  return `<section class="card" id="j-rep" style="margin-top:12px"><div class="row between"><h2>Research report</h2><button class="ghost xs" onclick="window.print()">Print or save as PDF</button></div>
   <p class="xs mut" style="margin-top:-4px">Assembled by fixed rules from the data on this page as of ${esc(D.meta?.asof || '')}. Facts come from company reports, Yahoo Finance and official sources; scores, forecasts and valuations are the site's estimates. No AI writing is involved.</p>
   <h3>Thesis</h3><p class="sm"><b>${esc(d.rt || 'No verdict')}</b> with a score of ${d.sc ?? '–'}/100 in ${esc(REG[d.r] || d.r)}. ${bull ? 'The evidence on balance favours it' : bear ? 'The evidence on balance weighs against it' : 'The evidence is mixed'}${vmid ? `; the valuation models' middle is ${px(vmid, d.ccy)} vs a price of ${px(d.px, d.ccy)}` : ''}${L60 ? `; the 3-month model's chance to beat the median stock is ${(L60.p_cal * 100).toFixed(0)}%` : ''}.</p>
   <div class="grid g2e"><div><h3>Fundamental strengths</h3>${li(good.slice(0, 4))}</div><div><h3>Fundamental weaknesses</h3>${li(bad.slice(0, 4))}</div></div>
   <div class="grid g2e"><div><h3>Technical position</h3><p class="sm">${T ? `${esc(T.label)}: ${T.up} bullish and ${T.dn} bearish readings. ${esc(T.conflicts[0] || '')}` : 'Not enough price history.'}</p></div>
    <div><h3>Sentiment</h3><p class="sm">${d.ns != null ? `News tone ${d.ns}/100 from ${d.nc || 0} recent stories.` : 'No recent news scored.'} ${d.an != null ? `Analyst view ${d.an}/100.` : ''} ${d.short != null ? `Short interest ${d.short}%.` : ''}</p></div></div>
   <div class="grid g2e"><div><h3>Valuation</h3><p class="sm">${V ? V.R.list.map(x => `${x.name}: ${px(x.base, d.ccy)}`).join(' · ') : 'Not enough data to value.'}</p></div>
    <div><h3>Model forecasts</h3><p class="sm">${L60 ? `3 months (main engine): ${(L60.p_cal * 100).toFixed(0)}% chance to beat the median stock${L60.lo != null ? `, typical range ${pc(L60.lo * 100, 0)} to ${pc(L60.hi * 100, 0)}` : ''}.` : 'Not available.'} ${L180 ? `9 months: ${(L180.p_cal * 100).toFixed(0)}% chance.` : ''} ${gb ? `Next ${gb.days} days, 80% band ${px(d.px * (1 + gb.lo), d.ccy)} to ${px(d.px * (1 + gb.hi), d.ccy)}.` : ''}</p></div></div>
   <div class="grid g2e"><div><h3>Potential catalysts</h3>${li(cat)}</div><div><h3>Key risks</h3>${li(risks)}</div></div>
   ${sc ? `<h3>Scenarios (value per share)</h3><div class="kv">${sc.map(([k, v]) => `<div><div class="k">${esc(k)}</div><div class="val">${px(v, d.ccy)}</div><div class="xs ${cls(v / d.px - 1)}">${v ? pc((v / d.px - 1) * 100, 0) : ''}</div></div>`).join('')}</div>` : ''}
   <div class="grid g2e"><div><h3>Contradictory evidence</h3>${li(contra)}</div><div><h3>Missing information</h3>${li(miss.map(m => m[0].toUpperCase() + m.slice(1)))}</div></div>
   <h3>Conclusion</h3><p class="sm">${contra.length >= 2 ? 'The signals conflict; this needs your own judgement more than most.' : bull ? 'Most signals point the same way and favour it, with the risks above.' : bear ? 'Most signals point the same way and weigh against it.' : 'No strong case either way on this evidence.'} This summary is decision support, not advice; check the sections below before acting.</p></section>`;
}

// ---- what type of stock is it? the site's style tags, plus a few derived labels, each with a one-line reason
function typeOf(r) {
  r = r || {};
  const T = [...(r.tags || [])].filter(t => t !== 'Piotroski 7+' && t !== 'Magic formula');
  if ((r.fs ?? 0) >= 7 && !T.includes('Quality')) T.push('Quality');
  if ((r.y1 ?? 0) <= -20 && (r.fq ?? 0) >= 50 && !T.includes('Momentum')) T.push('Contrarian');
  if ((r.vol ?? 0) >= 55) T.push('Speculative');
  if ((r.vol ?? 99) <= 18 && (r.beta ?? 9) <= .8 && !T.includes('Low volatility')) T.push('Defensive');
  return [...new Set(T)];
}
const TYPED = {...{'Value': 'Cheap versus sector peers on earnings, cash flow and book value.', 'Momentum': 'Strong 12-month trend and above its 200-day average.', 'Quality': 'High profitability, strong margins, low debt.', 'Growth': 'Sales and earnings growing faster than peers.', 'Blue chip': 'Among the largest, steadiest companies.', 'Dividend': 'High dividend yield with acceptable quality.', 'Low volatility': 'Among the calmest 20% of stocks.', 'Oversold': 'RSI under 32 while the engine still rates it well.'},
  'Contrarian': 'A decent business that has fallen hard over the past year.', 'Speculative': 'Very volatile: big swings either way.', 'Defensive': 'Calm and moves less than the market.'};
const typeHTML = r => { const T = typeOf(r); return T.length ? T.map(t => `<span class="tag" title="${esc(TYPED[t] || '')}">${esc(t)}</span>`).join(' ') : '<span class="xs mut">No clear style</span>'; };

// ---- two separate scores: is it a good business? is it a good investment at today's price?
// Built from the site's existing, sector-relative component scores. Weights differ by sector because ratios mean different things
// for banks, REITs or software companies. Initial weights, documented on Help; the tested overall score still drives the verdict.
const SW = {
  def: {bq: {q: .40, g: .25, f: .20, st: .15}, ia: {fv: .25, ml: .15, em: .15, mom: .10, risk: .10, an: .10, up: .10, ns: .05}},
  'Financial Services': {bq: {q: .45, f: .15, st: .25, g: .15}, ia: {fv: .30, ml: .15, em: .15, mom: .05, risk: .10, an: .10, up: .10, ns: .05}},
  'Real Estate': {bq: {q: .30, st: .35, f: .20, g: .15}, ia: {fv: .25, dy: .15, ml: .10, em: .10, risk: .15, an: .10, up: .10, ns: .05}},
  'Technology': {bq: {g: .35, q: .35, f: .15, st: .15}, ia: {fv: .20, ml: .15, em: .15, mom: .15, risk: .10, an: .10, up: .10, ns: .05}},
  'Healthcare': {bq: {g: .30, q: .40, f: .15, st: .15}, ia: {fv: .20, ml: .15, em: .15, mom: .10, risk: .15, an: .10, up: .10, ns: .05}},
  'Energy': {bq: {q: .35, f: .30, st: .20, g: .15}, ia: {fv: .30, ml: .15, em: .15, mom: .10, risk: .10, an: .10, up: .05, ns: .05}},
  'Basic Materials': {bq: {q: .35, f: .30, st: .20, g: .15}, ia: {fv: .30, ml: .15, em: .15, mom: .10, risk: .10, an: .10, up: .05, ns: .05}},
  'Utilities': {bq: {st: .30, q: .35, f: .20, g: .15}, ia: {fv: .25, dy: .15, ml: .10, em: .10, risk: .15, an: .10, up: .10, ns: .05}},
  'Consumer Defensive': {bq: {st: .25, q: .40, f: .20, g: .15}, ia: {fv: .25, ml: .15, em: .15, mom: .10, risk: .15, an: .10, up: .05, ns: .05}},
};
const SWN = {q: 'Profitability and quality', g: 'Growth', f: 'Financial health (Piotroski)', st: 'Steadiness', fv: 'Valuation', ml: 'Price models', em: 'Earnings momentum', mom: '12-month momentum',
  risk: 'Downside risk (lower is better)', an: 'Analyst view', up: 'Analyst upside', ns: 'News tone', dy: 'Dividend yield'};
let PCT = null;
function pctMaps() {   // percentile of a few raw fields within each market
  if (PCT) return PCT; PCT = {};
  const by = {}; (D.scr || []).forEach(r => { if (r.cls === 'Stock') (by[r.r] = by[r.r] || []).push(r); });
  Object.values(by).forEach(L => ['y1', 'up', 'dy'].forEach(k => { const v = L.filter(r => r[k] != null).sort((a, b) => a[k] - b[k]); v.forEach((r, i) => { (PCT[r.t] = PCT[r.t] || {})[k] = Math.round(i / Math.max(1, v.length - 1) * 100); }); }));
  return PCT;
}
function twoScores(r) {
  if (!r || (r.cls && !['Stock', 'REIT'].includes(r.cls))) return null;
  const W = SW[r.sec] || SW.def, P = pctMaps()[r.t] || {};
  const comp = {q: r.fq, g: r.fg, f: r.fs != null ? r.fs / 9 * 100 : null, st: r.st, fv: r.fv, ml: r.ml, em: r.em, mom: P.y1, risk: r.st, an: r.an, up: P.up, ns: r.ns, dy: P.dy};
  const one = w => { let s = 0, t = 0; const parts = []; Object.entries(w).forEach(([k, x]) => { if (comp[k] != null) { s += comp[k] * x; t += x; parts.push([k, Math.round(comp[k]), x]); } }); return t >= .5 ? {v: Math.round(s / t), parts, cover: t} : null; };
  return {bq: one(W.bq), ia: one(W.ia), sector: SW[r.sec] ? r.sec : 'general'};
}
const scoreWord = v => v == null ? '–' : v >= 70 ? 'Strong' : v >= 55 ? 'Good' : v >= 45 ? 'Average' : v >= 30 ? 'Weak' : 'Poor';
function scoresHTML(d) {
  const S = twoScores(BY[d.t] || d); if (!S || (!S.bq && !S.ia)) return '';
  const box = (title, x, q) => x ? `<div class="card" style="margin:0"><div class="row between"><h3 style="margin:0">${title}</h3><span class="tag">${scoreWord(x.v)}</span></div>
    <div style="font-size:2rem;font-weight:700" class="${x.v >= 55 ? 'up' : x.v < 45 ? 'dn' : ''}">${x.v}<span class="xs mut">/100</span></div><p class="xs mut" style="margin:0 0 6px">${q}</p>
    <div class="bars">${x.parts.map(([k, v, w]) => `<div class="b"><span class="xs">${SWN[k]} <span class="mut">${Math.round(w * 100)}%</span></span><span class="t"><i style="width:${v}%;background:${v >= 60 ? 'var(--up)' : v >= 40 ? 'var(--h)' : 'var(--dn)'}"></i></span><span class="m xs" style="text-align:right">${v}</span></div>`).join('')}</div></div>` : '';
  const g = S.bq && S.ia ? (S.bq.v >= 55 && S.ia.v >= 55 ? 'A good business at an attractive price.' : S.bq.v >= 55 && S.ia.v < 45 ? 'A good business, but the price looks unattractive right now: one to watch for a better entry.' : S.bq.v < 45 && S.ia.v >= 55 ? 'Attractively priced, but the business itself is weaker: cheap for a reason?' : S.bq.v < 45 && S.ia.v < 45 ? 'Weak on both counts.' : 'Mixed: neither clearly strong nor weak.') : '';
  return `<section class="card" id="j-sc" style="margin-top:12px"><h2>Business vs investment <span class="tag">${S.sector === 'general' ? 'general weights' : esc(S.sector) + ' weights'}</span></h2>
   <p class="sm" style="margin-top:-4px"><b>${esc(g)}</b></p><div class="grid g2e">${box('Business Quality', S.bq, 'Is it a good business? Profitability, growth, financial health and steadiness, ranked against its sector.')}${box('Investment Attractiveness', S.ia, 'Is it a good buy at today\'s price? Valuation, momentum, risk, analysts and news.')}</div>
   <p class="xs mut">Each bar is 0-100 versus comparable stocks; the % is its weight, which differs by sector (banks lean on profitability and valuation, REITs on steadiness and yield, tech on growth). Back-test on US stocks 2005-2026 (rebuilt from point-in-time filings): Business Quality did not predict the next 3 months' returns on its own (IC 0.01, t 0.6), which is normal: it describes how good the business is, not whether the price is right. Investment Attractiveness had a weak positive link (IC 0.02, t 1.1, beat in 14 of 22 years), not strong enough to rely on alone. So the verdict at the top still comes from the tested overall score; use these two to understand why.</p></section>`;
}

// ---- Learn mode: every metric name the glossary knows gets a dotted underline; hover or tap it for the plain-English meaning
let LEARN = store.get('id_learn', true), GLM = null;
function glMap() {
  if (GLM) return GLM; GLM = new Map();
  GL.forEach(([, terms]) => terms.forEach(([t, def]) => {
    const keys = [t, t.split(' (')[0], ...(t.match(/\(([^)]+)\)/) || []).slice(1), ...t.split(' / ')];
    keys.forEach(k => { k = k.trim().toLowerCase(); if (k.length >= 2 && !GLM.has(k)) GLM.set(k, [t, def]); });
  }));
  return GLM;
}
function learnMark() {
  document.body.classList.toggle('learn', LEARN);
  const b = $('#learnbtn'); if (b) { b.textContent = LEARN ? 'Learn mode' : 'Pro mode'; b.setAttribute('aria-pressed', LEARN); b.title = LEARN ? 'Learn mode: tap any underlined term for its meaning. Click for Pro mode.' : 'Pro mode: no explanations. Click for Learn mode.'; }
  if (!LEARN) return;
  const M = glMap();
  main.querySelectorAll('.kv .k, th, .bars .b > span:first-child, td:first-child, h3').forEach(el => {
    if (el.dataset.lrn || el.closest('a') || el.children.length > 2) return;
    const txt = (el.firstChild?.nodeType === 3 ? el.firstChild.textContent : el.textContent).trim().toLowerCase().replace(/[:*]$/, '');
    if (!txt || txt.length > 60) return;
    let hit = M.get(txt);
    if (!hit) for (const [k, v] of M) { if (k.length >= 3 && (txt.startsWith(k + ' ') || txt.startsWith(k + ',') || txt === k + 's')) { hit = v; break; } }
    el.dataset.lrn = 1;
    if (hit) { el.classList.add('lrn'); el.title = `${hit[0]}: ${hit[1]}`; el.dataset.def = el.title; const ex = (window.GLX || {})[hit[0]]; if (ex) el.dataset.ex = ex; }
  });
}
document.addEventListener('click', e => {
  const el = e.target.closest('.learn .lrn'); if (!el || e.target.closest('a,button')) return;
  let pop = $('#lrnpop'); if (!pop) { pop = document.createElement('div'); pop.id = 'lrnpop'; document.body.appendChild(pop); }
  pop.innerHTML = `${esc(el.dataset.def)}${el.dataset.ex ? `<div class="glex" style="margin-top:6px"><b>Example:</b> ${esc(el.dataset.ex)}</div>` : ''} <a href="#help" class="xs">Glossary ›</a>`; clearTimeout(pop._t); const r = el.getBoundingClientRect();
  pop.style.left = Math.min(innerWidth - 300, Math.max(8, r.left)) + 'px'; pop.style.top = (r.bottom + scrollY + 6) + 'px'; pop.hidden = false;
  pop._t = setTimeout(() => pop.hidden = true, 12000);
});
document.addEventListener('scroll', () => { const p = $('#lrnpop'); if (p) p.hidden = true; }, {passive: true});

// scroll a section to just below the sticky header (scrollIntoView lands too low on phones)
function topGap() { const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 120, t = [...document.querySelectorAll('.tabnav')].find(n => n.offsetParent && getComputedStyle(n).position === 'sticky'); return hh + (t ? t.offsetHeight : 0) + 10; }
function goTo(el) { if (!el) return; document.querySelectorAll('.tabnav').forEach(n => n._reveal && n._reveal(el)); el.classList.remove('shut'); window.scrollTo({top: el.getBoundingClientRect().top + scrollY - topGap(), behavior: 'smooth'}); }
function navGroups(G, pre = '') {
  return G.map(([g, L]) => `<div class="sg"><button type="button" class="sgh" aria-expanded="true">${esc(g)}</button><div class="sgl">${L.map(([k, l]) => `<a role="button" tabindex="0" data-j="${pre}${k}">${esc(l)}</a>`).join('')}</div></div>`).join('');
}
// Side bar: the page scrolls continuously; the sticky bar beside it jumps to any section and tracks where you are.
function sideNav(nav) {
  if (!nav || nav.closest('.withside')) return;
  const wrap = document.createElement('div'), body = document.createElement('div');
  wrap.className = 'withside'; body.className = 'sidebody';
  nav.parentNode.insertBefore(wrap, nav);
  let n = nav.nextSibling; while (n) { const nx = n.nextSibling; body.appendChild(n); n = nx; }
  nav.classList.add('side'); wrap.append(nav, body);
  const links = [...nav.querySelectorAll('[data-j]')];
  const small = innerWidth < 600;
  // every group starts open: the whole page scrolls continuously and the bar is for quick jumps
  nav.addEventListener('click', e => { const h = e.target.closest('.sgh'); if (!h) return; const g = h.parentElement, s = g.classList.toggle('shut'); h.setAttribute('aria-expanded', !s); });
  const showGroup = l => { const g = l.closest('.sg'); if (g && g.classList.contains('shut')) { g.classList.remove('shut'); g.querySelector('.sgh').setAttribute('aria-expanded', 'true'); } };
  let hold = 0;
  links.forEach(l => l.addEventListener('click', () => { hold = Date.now() + 1200; links.forEach(x => x.classList.toggle('on', x === l)); }));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && Date.now() > hold) links.forEach(l => { const on = l.dataset.j === e.target.id; l.classList.toggle('on', on); if (on && !small) showGroup(l); }); }), {rootMargin: '-25% 0px -65% 0px'});
    links.forEach(l => { const t = document.getElementById(l.dataset.j); if (t) io.observe(t); });
  }
  links[0]?.classList.add('on');
  // phones: the side column would squeeze the page, so it becomes a slim sticky 'Sections' bar that opens the list
  const bar = document.createElement('button'); bar.type = 'button'; bar.className = 'sidebar-m'; wrap.parentNode.insertBefore(bar, wrap);
  const label = () => { const on = nav.querySelector('[data-j].on'); bar.innerHTML = `<span class="xs mut">Sections</span> <b>${esc(on ? on.textContent.trim() : 'Jump to')}</b> <span class="chev">▾</span>`; };
  label(); new MutationObserver(label).observe(nav, {subtree: true, attributes: true, attributeFilter: ['class']});
  const close = () => document.body.classList.remove('side-open');
  bar.onclick = () => document.body.classList.toggle('side-open');
  nav.addEventListener('click', e => { if (e.target.closest('[data-j]')) close(); });
  addEventListener('hashchange', close, {once: true});
}
// ------------------------------------------------------------ THE CALL: "based on this, this is likely to happen, so do this"
function callOf(d, r, x) {
  const {pm, ib, info, bestPeer, dd} = x, c = d.ccy, F = [];   // F: [direction +1/-1, what we see, what it usually leads to]
  const idxN = ib?.n || 'the market';
  const ppe = pm('pe');
  if (d.pe && ppe) { const gap = (d.pe / ppe - 1) * 100;
    if (gap < -15) F.push([1, `It trades at ${num(d.pe, 1)}x earnings vs ${num(ppe, 1)}x for its peers (${Math.abs(gap).toFixed(0)}% cheaper).`, 'Cheap stocks with healthy profits tend to close that gap over time, which is extra upside.']);
    else if (gap > 25) F.push([-1, `It trades at ${num(d.pe, 1)}x earnings vs ${num(ppe, 1)}x for its peers (${gap.toFixed(0)}% pricier).`, 'A premium price only holds if growth stays strong. Any disappointment hits harder.']); }
  else if (d.fv != null) { if (d.fv >= 70) F.push([1, `Valuation is cheaper than ${d.fv}% of its sector.`, 'Cheap stocks tend to catch up with peers over time.']); else if (d.fv <= 25) F.push([-1, `Valuation is more expensive than ${100 - d.fv}% of its sector.`, 'Expensive stocks have less room for error.']); }
  if (d.fq != null) { if (d.fq >= 70) F.push([1, `Profits and balance sheet are stronger than ${d.fq}% of its sector${info.profitMargins != null ? ` (keeps ${(info.profitMargins * 100).toFixed(0)}% of sales as profit)` : ''}.`, 'High-quality companies usually fall less in sell-offs and keep compounding.']);
    else if (d.fq <= 30) F.push([-1, `Profits and balance sheet are weaker than most of its sector${info.profitMargins != null ? ` (profit margin ${(info.profitMargins * 100).toFixed(0)}%)` : ''}.`, 'Weak finances make it vulnerable if business or rates turn worse.']); }
  const g = info.revenueGrowth;
  if (g != null) { if (g >= 0.12) F.push([1, `Sales are growing ${(g * 100).toFixed(0)}% a year.`, 'Fast growth usually pushes earnings forecasts up, and the price tends to follow.']);
    else if (g < 0) F.push([-1, `Sales are shrinking (${(g * 100).toFixed(0)}% a year).`, 'Falling sales usually lead to profit cuts and a lower price.']); }
  if (d.m3 != null && ib?.m3 != null) { const rel = d.m3 - ib.m3, above = d.s200 ? d.px > d.s200 : null;
    if (rel > 5 && above !== false) F.push([1, `It is up ${pc(d.m3, 0)} in 3 months vs ${pc(ib.m3, 0)} for ${idxN}, and trading above its 200-day average.`, 'Winners tend to keep winning for the next few months (the momentum effect).']);
    else if (rel < -5 && above !== true) F.push([-1, `It is ${pc(d.m3, 0)} in 3 months vs ${pc(ib.m3, 0)} for ${idxN}, and below its 200-day average.`, 'Downtrends tend to continue until buyers clearly come back.']); }
  if (d.surprise && d.surprise[0] != null) { const s = d.surprise[0];
    if (s > 2) F.push([1, `Last earnings (${d.surprise[1]}) beat forecasts by ${s.toFixed(1)}%.`, 'Stocks that beat tend to keep drifting up for about 2 months after (earnings drift).']);
    else if (s < -2) F.push([-1, `Last earnings (${d.surprise[1]}) missed forecasts by ${Math.abs(s).toFixed(1)}%.`, 'Stocks that miss tend to keep lagging for weeks after.']); }
  if (d.up != null) { if (d.up >= 15) F.push([1, `Analysts' average target is ${d.up.toFixed(0)}% above today's price.`, 'Supportive analysts keep big buyers interested.']);
    else if (d.up < -3) F.push([-1, `The price is already ${(-d.up).toFixed(0)}% above analysts' average target.`, 'Upside looks limited unless forecasts get raised.']); }
  if (d.rev_change != null) { if (d.rev_change >= 0.15) F.push([1, 'Analysts have upgraded it recently.', 'Upgrades usually lift the price for several weeks.']); else if (d.rev_change <= -0.15) F.push([-1, 'Analysts have downgraded it recently.', 'Downgrades usually weigh on the price for several weeks.']); }
  const nw = (d.news || []).filter(n => n.sent != null);
  if (d.sent != null && nw.length >= 2) { const top = [...nw].sort((a, b) => Math.abs(b.sent) - Math.abs(a.sent))[0];
    if (d.sent > 0.2) F.push([1, `Recent news is mostly positive, e.g. "${top.title}".`, 'Good news keeps attention and buying flowing in.']);
    else if (d.sent < -0.2) F.push([-1, `Recent news is mostly negative, e.g. "${top.title}".`, 'Bad headlines can keep sellers in charge for a while.']); }
  if (d.vr != null && d.vr > 1.3 && d.m1 != null) F.push(d.m1 >= 0 ? [1, `Trading volume is ${num(d.vr, 1)}x normal while the price rises.`, 'Big money is buying. Moves backed by volume tend to last.'] : [-1, `Trading volume is ${num(d.vr, 1)}x normal while the price falls.`, 'Big holders are selling. Heavy-volume drops often continue.']);
  if (d.rsi > 72) F.push([-1, `RSI is ${d.rsi}, meaning it has risen too fast recently.`, 'A short pullback is likely, so a better entry may come.']);
  else if (d.rsi && d.rsi < 30) F.push([1, `RSI is ${d.rsi}, meaning it has been sold too hard recently.`, 'A short-term bounce is likely.']);
  if (d.ml != null) { if (d.ml >= 75) F.push([1, `Our price models rank its setup in the top ${100 - d.ml}% of its market.`, 'Similar setups have beaten the market more often than not.']); else if (d.ml <= 25) F.push([-1, `Our price models rank its setup in the bottom ${d.ml}% of its market.`, 'Similar setups have lagged the market more often than not.']); }
  if (d.vol != null && d.vol >= 45) F.push([0, `It swings a lot (about ${d.vol}% a year${dd != null ? `, fell ${pc(dd, 0)} at its worst in the past year` : ''}).`, 'Even if the call is right, expect big ups and downs along the way.']);

  const buy = d.rt.includes('Buy'), sell = d.rt.includes('Sell'), dir = buy ? 1 : sell ? -1 : 0;
  const pros = dir ? F.filter(f => f[0] === dir) : F.filter(f => f[0] > 0), cons = dir ? F.filter(f => f[0] !== dir) : F.filter(f => f[0] <= 0);
  let exp = (d.sc - 50) * 0.12; if (d.calib) exp = 0.5 * exp + 0.5 * d.calib.avg_excess * 100;   // blend overall score with the price models' track record
  if (d.rt.includes('Buy')) exp = Math.max(exp, 0.5); else if (d.rt.includes('Sell')) exp = Math.min(exp, -0.5);
  const sw = d.vol ? d.vol / 2 : null;              // ~1 typical 3-month swing, in %
  const mid = d.px * (1 + exp / 100), lo = sw ? d.px * (1 + (exp - sw) / 100) : null, hi = sw ? d.px * (1 + (exp + sw) / 100) : null;
  const action = {'Strong Buy': 'Buy', 'Buy': 'Buy', 'Hold': 'Hold', 'Sell': 'Sell', 'Strong Sell': 'Sell / avoid'}[d.rt];
  const why = pros.slice(0, 2).map(f => esc(f[1]).replace(/\.$/, '').replace(/^It (is|trades|swings)/, m => m.toLowerCase())).map(s => s.charAt(0).toLowerCase() + s.slice(1));
  const outlook = Math.abs(exp) < 0.5 ? `move roughly in line with ${idxN}` : `${exp > 0 ? 'beat' : 'lag'} ${idxN} by about ${Math.abs(exp).toFixed(1)}%`;
  const low = f => esc(f[1]).replace(/\.$/, '').replace(/^\w/, m => m.toLowerCase());
  const head = dir || !cons.length || !pros.length ? `<b>${action}.</b> ${why.length ? `Because ${why.join(', and ')}, ` : ''}I expect it to ${outlook} over the next 3 months.`
    : `<b>Hold.</b> The good: ${low(pros[0])}. The bad: ${low(cons.find(f => f[0] < 0) || cons[0])}. These cancel out, so I expect it to ${outlook} over the next 3 months.`;
  const p = plan(r), todo = [];
  if (buy && p?.entry) { todo.push(`Buy between ${px(p.entry[0], c)} and ${px(p.entry[1], c)}.${d.rsi > 70 ? ' It has run hot, so wait for a dip toward the lower end.' : ''}`);
    todo.push(`If it closes below ${px(p.stop, c)}, sell. That would mean I was wrong.`); todo.push(`Take profit around ${px(p.target, c)}.`); }
  else if (sell) { todo.push('If you own it, sell or cut the position.'); if (d.s200) todo.push(`Don't buy back until it climbs above its 200-day average (${px(d.s200, c)}) and the rating improves.`); if (p?.entry) todo.push(`Advanced: short or buy puts near ${px(d.px, c)}, stop at ${px(p.stop, c)}.`); }
  else { todo.push('If you own it, keep it. If you don’t, there are better buys right now.'); if (p) todo.push(`It would turn interesting near support ${px(p.stop, c)}; a break above ${px(p.target, c)} would be bullish.`); }
  if (bestPeer && bestPeer.sc > d.sc + 5) todo.push(`Better alternative in the same sector: <a href="#s-${esc(bestPeer.t)}">${esc(bestPeer.n)}</a> (score ${bestPeer.sc} vs ${d.sc}).`);
  if (d.ed) todo.push(`Check back after earnings on ${esc(d.ed)}. Results can change this call.`);
  return {head, exp, mid, lo, hi, pros, cons, todo, action, idxN};
}
function callHTML(C, d) {
  const li = (f, ok) => f[0] === 0 ? `<li><span class="ic mut">⚠</span><span><b>${esc(f[1])}</b><div class="sm">→ ${esc(f[2])}</div></span></li>` :  `<li><span class="ic ${ok ? 'up' : 'dn'}">${ok ? '✓' : '!'}</span><span><b>${esc(f[1])}</b><div class="sm">→ ${esc(f[2])}</div></span></li>`;
  const buy = d.rt.includes('Buy'), sell = d.rt.includes('Sell');
  return `<h2>The call: ${esc(C.action)}</h2>
   <p style="margin:0 0 10px;font-size:16px">${C.head}</p>
   <div class="pl" style="margin-bottom:10px"><div><span class="k">Expected vs ${esc(C.idxN)} (3 months)</span><span class="m ${cls(C.exp)}">${pc(C.exp, 1)}</span></div>
    ${C.lo ? `<div><span class="k">Likely price in 3 months*</span><span class="m">${px(C.lo, d.ccy)} – ${px(C.hi, d.ccy)}</span></div>` : ''}
    ${d.up != null ? `<div><span class="k">Analysts' target</span><span class="m ${cls(d.up)}">${pc(d.up, 0)}</span></div>` : ''}</div>
   <h3>${sell ? 'Based on this, it is likely to lag' : buy ? 'Based on this, it is likely to rise' : 'What is going for it'}</h3>
   <ul class="reasons">${C.pros.map(f => li(f, !sell)).join('') || '<li class="mut">No strong signal in this direction.</li>'}</ul>
   <h3>${buy || sell ? 'What could prove me wrong' : 'What is holding it back'}</h3>
   <ul class="reasons">${C.cons.map(f => li(f, sell)).join('') || '<li class="mut">No major warning signs.</li>'}</ul>
   <h3>What I'd do</h3><ol class="todo">${C.todo.map(t => `<li>${t}</li>`).join('')}</ol>
   <p class="xs mut" style="margin:8px 0 0">*Range assumes the market is flat and the stock makes a typical move for its volatility. Past patterns, not guarantees.</p>`;
}
let chartRange = 252, chartType = 'candle', smaOn = {20: false, 50: true, 200: true}, IND = store.get('id_ind', {}), SUBP = store.get('id_subp', 'none');
ROUTES.s = async t => {
  const r = BY[t]; if (!r) { main.innerHTML = `<div class="empty">Unknown ticker ${esc(t)}</div>`; return; }
  main.innerHTML = `<div class="loading">Loading ${esc(r.n)}…</div>`;
  let d; try { d = await detail(t); } catch (e) { main.innerHTML = errBox(`${esc(BY[t]?.n || t)} didn\u2019t load`, BY[t] ? 'Check your connection and try again.' : 'This stock isn\u2019t in the coverage list. Try searching for it by name.'); return; }
  const P = ptype(), info = d.info || {}, rows = d.ohlc || [];
  const [risk, rc] = riskOf(d.vol);
  const idxSym = REG_IDX[d.r], ib = D.mk.board.find(b => b.t === idxSym);
  const peers = peersOf(r), pm = f => med(peers.map(p => p[f]));
  const bestPeer = [...peers].sort((a, b) => b.sc - a.sc)[0];
  const fit = (d.vol == null || d.vol <= P.vol) && P.markets.includes(d.r);
  const W = store.get('id_watch', []), inW = W.includes(t);
  const y1rows = rows.slice(-252), dd = y1rows.length ? maxDD(y1rows) : null;
  const daily = rows.slice(-252).map((x, i, a) => i ? x[4] / a[i - 1][4] - 1 : null).filter(x => x != null);
  const worst = daily.length ? Math.min(...daily) * 100 : null;
  const lastV = rows.length ? rows[rows.length - 1][5] : null, avgV = rows.length > 60 ? rows.slice(-60).reduce((a, x) => a + (x[5] || 0), 0) / 60 : null;
  const dollarV = avgV ? avgV * d.px : null;
  const vr = d.vr, flow = vr == null ? 'Normal' : vr > 1.4 ? 'Rising sharply' : vr > 1.1 ? 'Rising' : vr < 0.8 ? 'Fading' : 'Normal';
  const calib = d.calib, votes = Object.entries(d.votes || {}).sort((a, b) => b[1] - a[1]);
  const bullish = votes.filter(v => v[1] >= 50).length;
  const mT = D.model?.pattern_info || {}, modelW = D.model?.weights || {};
  const C = callOf(d, r, {peers, pm, ib, info, bestPeer, flow, dd});
  main.innerHTML = `
  <div class="row between"><button class="ghost" data-back style="padding-left:0">← Back</button><span class="xs mut">${esc(d.t)} · ${esc(REG[d.r])} · ${esc(isFund(d) ? (d.cat || d.cls) : (d.sec || ''))}${d.ind && !isFund(d) ? ' · ' + esc(d.ind) : ''}</span></div>
  <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center;margin-bottom:4px">${logo(d.n, info.website, 44, d.t)}<h1 style="margin:0;min-width:0">${esc(d.n)}</h1></div>${avoidWhy(d) ? `<div class="callout sm" style="margin:6px 0"><span class="avtag">avoided</span> Not in your picks or autopilot because ${esc(avoidWhy(d))}. <a href="#me">Change</a></div>` : ''}
  <div class="row" style="margin-bottom:10px"><span class="big" id="lpx">${px(d.px, d.ccy)}</span><span class="m ${cls(d.d1)}" id="ld1" style="font-size:17px">${pc(d.d1, 2)}</span><span class="xs mut" id="lstat">close ${esc(D.meta.asof)}</span>${[...new Set(d.idx)].map(i => `<span class="tag">${esc(i)}</span>`).join('')}</div>
  ${(() => { const T = typeOf(BY[d.t] || d); return `<div class="stype"><span class="xs mut">Stock type</span> ${T.length ? T.map(t => `<span class="tag tt">${esc(t)}</span>`).join(' ') : '<span class="xs mut">No clear style yet</span>'}${T.length ? `<div class="xs mut" style="margin-top:4px">${T.map(t => `<b>${esc(t)}</b>: ${esc(TYPED[t] || '')}`).join(' · ')}</div>` : ''}${(() => { const S = (window.IDK.scansOf || (() => []))(BY[d.t] || d); return `<div style="margin-top:6px"><span class="xs mut">Opportunity scans it passes</span> ${S.length ? S.map(x => `<a href="#scan=${x.k}" class="tag tt" title="${esc(x.d)}">✓ ${esc(x.n)}</a>`).join(' ') : `<span class="xs mut">none of the 9 strategy scans right now (<a href="#scan">see the scans</a>)</span>`}</div>`; })()}</div>`; })()}
  <nav class="jump" aria-label="Sections">${navGroups([['Overview', [['c', 'Chart'], ['a', 'About']]], ['Verdict', [['v', 'Verdict'], ['call', 'The call'], ['op', 'What others think'], ['b', 'Score'], ['w', 'Why'], ['sc', 'Business vs investment'], ['rep', 'Research report']]], ['Trading', [['t', 'Trade plan'], ['o', 'Options']]], ['Company', [['k', 'Key stats and ratios'], ['vm', 'Valuation models'], ['m', 'How it earns'], ['e', 'Earnings'], ['f', 'Money flow'], ['fh', 'Financial health']]], ['Forecasts', [['lab', 'By horizon']]], ['Technicals', [['ta', 'Technical reading'], ['cp', 'Candlestick patterns']]], ['History', [['h', 'Track record'], ['hs', 'After set-ups'], ['hm', 'Seasons'], ['hv', 'vs its own past']]], ['Risk & peers', [['r', 'Risk'], ['p', 'vs peers']]], ['News', [['n', 'News']]]], 'j-')}</nav>
  ${quoteStrip(d, info, rows)}
   <section class="card" id="j-c" style="margin-top:0">
    <div class="row between"><div class="seg" id="rng">${[['i1d', '1D'], ['i5d', '5D'], ['i1m', '1M'], [63, '3M'], [126, '6M'], [252, '1Y'], [520, '2Y'], ['y5', '5Y'], ['max', 'Max']].map(([n, l]) => `<button data-n="${n}" aria-pressed="${chartRange == n}">${l}</button>`).join('')}</div>
     <div class="seg" id="ctype"><button data-c="candle" aria-pressed="${chartType === 'candle'}">Candles</button><button data-c="line" aria-pressed="${chartType === 'line'}">Line</button></div></div>
    <div class="fig" id="chart" style="margin-top:8px"></div>
    <div id="subpane" style="margin-top:4px"></div>
    <div class="xs mut" id="intranote" style="margin-top:4px"></div>
    ${chartRead(d, rows)}
    <div class="row xs" style="margin-top:6px;flex-wrap:wrap;gap:6px 10px" id="smas">${[[20, '#8b7cf6'], [50, '#f59e0b'], [200, '#38bdf8']].map(([n, c]) => `<label class="switch"><input type="checkbox" data-s="${n}" ${smaOn[n] ? 'checked' : ''}><span style="color:${c};font-weight:600">SMA ${n}</span></label>`).join('')}${INDS.map(([k, l, c]) => `<label class="switch" title="${esc(INDT[k] || '')}"><input type="checkbox" data-i="${k}" ${IND[k] ? 'checked' : ''}><span style="color:${c};font-weight:600">${l}</span></label>`).join('')}
     <select id="subp" aria-label="Lower panel" style="font-size:.8rem;padding:2px 6px">${SUBS.map(([k, l]) => `<option value="${k}" ${SUBP === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="mut">▲▼ on the chart = candlestick patterns (see Technicals)</span></div>
    <details class="xs" style="margin-top:6px"><summary><b>What do these switches do?</b> &nbsp;A plain-English guide to every line and panel</summary><div class="indguide">${[[20, 'SMA 20', SMAT[20]], [50, 'SMA 50', SMAT[50]], [200, 'SMA 200', SMAT[200]], ...INDS.map(([k, l]) => [k, l, INDT[k]])].map(([, l, t]) => `<p><b>${esc(l)}:</b> ${esc(t)}</p>`).join('')}<p class="mut" style="margin-top:8px">Lower panel (pick one from the drop-down):</p>${SUBS.slice(1).map(([k, l]) => `<p><b>${esc(l)}:</b> ${esc(SUBT[k])}</p>`).join('')}<p class="mut">Tip: you don't need all of these. Most investors only look at the 50 and 200-day averages, volume, and RSI.</p></div></details></div>
    <div id="indnote" class="xs" style="margin-top:4px"></div>
   </section>
  <section class="card" id="j-a" style="margin-top:12px">${aboutHTML(d, info)}</section>
  <section class="card" id="j-v" style="margin-top:12px;border-color:${VC[d.rt]};border-width:2px">
   <div class="verdict">
    <div>${Charts.gauge(d.sc, VC[d.rt])}</div>
    <div><div class="row">${pill(d.rt, true)}<span class="tag" style="font-size:13px">Risk: <b class="${rc}">${risk}</b></span><span class="tag" style="font-size:13px">${fit ? 'Fits your preferences' : 'Outside your preferences'}</span></div>
     <p style="margin:8px 0 0;font-size:15px">${C.head}</p></div>
    <div class="act row" style="justify-content:flex-end"><button class="buy" data-ticket="${esc(t)}" data-side="BUY">Buy</button>${SIM.pos[t] ? `<button class="sell" data-ticket="${esc(t)}" data-side="SELL">Sell</button>` : ''}<a href="#compare=${encodeURIComponent([t, bestPeer?.t].filter(Boolean).join(','))}"><button class="ghost">Compare</button></a><button class="ghost" id="watch">${inW ? '★ Watching' : '☆ Watch'}</button><button class="ghost" id="avoidb">${AV().t.includes(t) ? 'Avoided' : 'Avoid'}</button><a href="#bt=${encodeURIComponent(t)}"><button class="ghost">Backtest</button></a></div>
   </div>
   ${(() => { const agree = d.rt.includes('Sell') ? votes.length - bullish : bullish; const conf = agree >= 9 ? 'High' : agree >= 6 ? 'Medium' : 'Low';
     const exp = C.exp;
     return `<div class="row" style="margin-top:12px;gap:14px"><span class="tag" style="font-size:14px">Confidence: <b>${conf}</b></span>${exp != null ? `<span class="tag" style="font-size:14px">Expected vs market, 3 months: <b class="${cls(exp)}">${pc(exp)}</b></span>` : ''}${d.up != null ? `<span class="tag" style="font-size:14px">Analyst target: <b class="${cls(d.up)}">${pc(d.up, 0)}</b></span>` : ''}</div>`; })()}
  </section>
  <section class="card call" style="margin-top:12px" id="j-call">${callHTML(C, d)}</section>
  <section class="card" style="margin-top:12px" id="j-op">${opinionHTML(d)}</section>
  <section class="card" style="margin-top:12px" id="j-b">${scoreHTML(d)}</section>
  <section class="card" style="margin-top:12px" id="j-t"><h2>Trade plan</h2>${planHTML(r) || '<p class="mut">Trade plan not available.</p>'}<p class="xs mut" style="margin:6px 0 0">Levels come from recent support, resistance and daily volatility (ATR). Check live option prices in Moomoo before trading.</p></section>
  <section class="card" style="margin-top:12px" id="j-o">${optionsHTML(d, r)}</section>
  <div class="grid g2" style="margin-top:12px"><div class="col">
   <section class="card" id="j-w"><h2>Why ${esc(d.rt)}</h2>
    <div class="grid g2e"><div><h3 class="up">Working for it</h3><ul class="reasons">${[...(d.f_reasons || []).filter(x => x.effect === 'up').map(x => `<li><span class="ic up">↑</span><span>${esc(x.text)}</span></li>`), ...(d.ml_reasons || []).filter(x => x.effect === 'up').map(x => `<li><span class="ic up">↑</span><span><b>${esc(x.factor)}</b> ${esc(x.value || '')}<div class="xs mut">${esc(x.why)}</div></span></li>`)].join('') || '<li class="mut">Nothing stands out.</li>'}</ul></div>
     <div><h3 class="dn">Working against it</h3><ul class="reasons">${[...(d.f_reasons || []).filter(x => x.effect === 'down').map(x => `<li><span class="ic dn">↓</span><span>${esc(x.text)}</span></li>`), ...(d.ml_reasons || []).filter(x => x.effect === 'down').map(x => `<li><span class="ic dn">↓</span><span><b>${esc(x.factor)}</b> ${esc(x.value || '')}<div class="xs mut">${esc(x.why)}</div></span></li>`)].join('') || '<li class="mut">No major red flags.</li>'}</ul></div></div>
    ${d.tags?.length ? `<div>${d.tags.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : ''}
   </section>
   <section class="card" id="j-p"><h2>vs ${esc(ib?.n || 'index')} and peers</h2>
    <div class="fig sm" id="cmp"></div>
    <div class="row xs" style="margin:6px 0 10px"><span style="color:var(--br);font-weight:700">━ ${esc(d.t)}</span><span class="mut">┅ ${esc(ib?.n || 'Index')}</span>${bestPeer ? `<span style="color:#f59e0b;font-weight:700">━ ${esc(bestPeer.n)}</span>` : ''}</div>
    <div class="scroll"><table><thead><tr><th></th><th class="n">1M</th><th class="n">3M</th><th class="n">1Y</th><th class="n">YTD</th></tr></thead><tbody>
     <tr class="hl"><td><b>${esc(d.t)}</b></td>${['m1', 'm3', 'y1', 'ytd'].map(k => `<td class="n ${cls(d[k])}">${pc(d[k])}</td>`).join('')}</tr>
     ${ib ? `<tr><td>${esc(ib.n)}</td><td class="n ${cls(ib.m1)}">${pc(ib.m1)}</td><td class="n ${cls(ibm3(ib))}">${pc(ibm3(ib))}</td><td class="n ${cls(ib.y1)}">${pc(ib.y1)}</td><td class="n ${cls(ib.ytd)}">${pc(ib.ytd)}</td></tr>` : ''}
     ${peers.length ? `<tr><td>Sector peers (median)</td>${['m1', 'm3', 'y1', 'ytd'].map(k => `<td class="n ${cls(pm(k))}">${pc(pm(k))}</td>`).join('')}</tr>` : ''}
    </tbody></table></div>
    ${peers.length ? `<h3 style="margin-top:12px">Peers in ${esc(d.sec)}, ${esc(REG[d.r])}</h3><div class="scroll"><table><thead><tr><th>Company</th><th>Verdict</th><th class="n">Score</th><th class="n hs">P/E</th><th class="n">1Y</th><th class="n hs">Risk</th></tr></thead><tbody>
     <tr class="hl"><td><b>${esc(d.n)}</b></td><td>${pill(d.rt)}</td><td class="n">${d.sc}</td><td class="n hs">${d.pe != null ? num(d.pe, 1) : '<span class="mut" title="Loss-making or no earnings">n/m</span>'}</td><td class="n ${cls(d.y1)}">${pc(d.y1)}</td><td class="n hs">${d.vol ?? '–'}%</td></tr>
     ${peers.map(p => `<tr style="cursor:pointer" data-go="s-${esc(p.t)}"><td>${esc(p.n)}</td><td>${pill(p.rt)}</td><td class="n">${p.sc}</td><td class="n hs">${p.pe != null ? num(p.pe, 1) : '<span class="mut" title="Loss-making or no earnings">n/m</span>'}</td><td class="n ${cls(p.y1)}">${pc(p.y1)}</td><td class="n hs">${p.vol ?? '–'}%</td></tr>`).join('')}</tbody></table></div>
     ${bestPeer ? `<p class="callout sm" style="margin-top:10px"><b>Why ${esc(d.n)} and not ${esc(bestPeer.n)}?</b> ${(() => { const w = whyNot(r, bestPeer); return d.sc >= bestPeer.sc ? `${esc(d.n)} scores higher (${d.sc} vs ${bestPeer.sc})${w.length ? ': ' + esc(w.join('; ')) : ''}.` : `${esc(bestPeer.n)} actually scores higher (${bestPeer.sc} vs ${d.sc}). ${esc(d.n)} is ${esc(w.join('; ') || 'similar on most measures')}. <a href="#s-${esc(bestPeer.t)}">See ${esc(bestPeer.n)}</a>.`; })()}</p>` : ''}` : ''}
   </section>
   ${isFund(d) || (!(d.earns || []).length && !(d.annual || []).length) ? '' : `<section class="card" id="j-m"><h2>How ${esc(d.n)} makes money</h2>
    ${(d.earns || []).map(x => `<p style="margin:0 0 8px">${esc(x)}</p>`).join('') || ''}
    ${(d.annual || []).length ? `<div class="fig sm" id="fin"></div><div class="row xs"><span style="color:var(--br);font-weight:700">■ Revenue</span><span style="color:#f59e0b;font-weight:700">■ Net income</span><span class="mut">${esc(d.ccy)}, by fiscal year</span></div>` : ''}
   </section>`}
   <section class="card" id="j-e"><h2>Earnings reports</h2>${(() => {
     const E = (d.earnings || []).filter(e => e.act != null && e.est != null).slice(0, 8), next = (d.earnings || []).filter(e => e.act == null && e.date >= D.meta.asof).slice(-1)[0];
     const beats = E.filter(e => e.surprise != null && e.surprise > 0).length;
     const Q = (d.quarterly || []).filter(q => q.revenue != null && q.net != null).slice(-5);
     return `${next || d.ed ? `<p class="callout sm" style="margin-top:0"><b>Next report:</b> ${esc(next?.date || d.ed)}${next?.est != null ? ` · analysts expect EPS of ${num(next.est, 2)}` : ''}. Prices often move sharply on the day.</p>` : ''}
     ${E.length ? `<p class="sm">Beat analyst estimates in <b>${beats} of the last ${E.length}</b> reports.</p><div class="scroll"><table><thead><tr><th>Reported</th><th class="n">EPS estimate</th><th class="n">Actual</th><th class="n">Surprise</th><th></th></tr></thead><tbody>${E.map(e => `<tr><td>${esc(e.date)}</td><td class="n">${num(e.est, 2)}</td><td class="n">${num(e.act, 2)}</td><td class="n ${cls(e.surprise ?? (e.act - e.est))}">${pc(e.surprise ?? ((e.act - e.est) / Math.abs(e.est || 1) * 100), 1)}</td><td>${e.surprise == null ? '' : e.surprise > 0 ? '<span class="tag" style="color:var(--up)">Beat</span>' : '<span class="tag" style="color:var(--dn)">Miss</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
     ${Q.length ? `<h3 style="margin-top:12px">Last ${Q.length} quarters</h3><div class="scroll"><table><thead><tr><th>Quarter end</th><th class="n">Revenue</th><th class="n">Net income</th><th class="n hs">Margin</th><th class="n">EPS</th></tr></thead><tbody>${Q.map(q => `<tr><td>${esc(q.period)}</td><td class="n">${big(q.revenue)}</td><td class="n ${cls(q.net)}">${big(q.net)}</td><td class="n hs">${(q.net / q.revenue * 100).toFixed(1)}%</td><td class="n">${q.eps != null ? num(q.eps, 2) : num(q.net / ((d.info || {}).sharesOutstanding || NaN), 2)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    })()}</section>
   <section class="card" id="j-cp"><h2>Candlestick patterns</h2>${(d.patterns || []).length ? d.patterns.map(p => { const T = p.test || {}; return `<div class="li" style="align-items:start"><span><div class="nm">${p.dir === 'bull' ? '▲' : p.dir === 'bear' ? '▼' : '•'} ${esc(p.pattern)} <span class="xs mut">${esc(p.date)}</span></div><div class="sub">${esc(mT[p.pattern]?.[2] || '')}</div>${T.n ? `<div class="xs" style="margin-top:4px">Tested on ${T.n.toLocaleString()} past S&amp;P 500 cases: next 10 days ${pc((T.ex10 || 0) * 100, 2)} vs market, right ${((T.win10 || 0) * 100).toFixed(0)}% of the time. <b>${esc(T.verdict)}</b>.</div>` : ''}</span></div>`; }).join('') : '<p class="sm mut">No textbook pattern in the last 5 sessions.</p>'}<p class="xs mut">Patterns are shown for learning. Most have little proven edge, so they carry no weight in the verdict. <a href="#lab">See the test</a>.</p></section>
  </div><div class="col">
   <section class="card" id="j-r"><h2>Risk</h2>
    <div class="row between"><span>Risk level</span><b class="${rc}">${risk}</b></div>
    <div class="kv" style="margin-top:8px">
     <div><div class="k">Volatility (yearly)</div><div class="val">${d.vol ?? '–'}%</div></div>
     <div><div class="k">Beta vs index</div><div class="val">${num(d.beta, 2)}</div></div>
     <div><div class="k">Worst fall in 1Y</div><div class="val dn">${pc(dd)}</div></div>
     <div><div class="k">Worst single day</div><div class="val dn">${pc(worst)}</div></div>
     <div><div class="k">Short interest</div><div class="val">${d.short != null ? d.short + '%' : '–'}</div></div>
     <div><div class="k">Debt / equity</div><div class="val">${num(info.debtToEquity, 0)}</div></div></div>
    <p class="sm" style="margin-bottom:0">${d.beta != null ? `When the market moves 1%, ${esc(d.n)} has typically moved ${num(Math.abs(d.beta), 1)}%. ` : ''}${dd != null ? `Holding it over the past year meant sitting through a ${Math.abs(dd).toFixed(0)}% drop at worst. ` : ''}${D.model?.risk_ic ? `Risk is the most predictable thing in markets: past volatility ranked future volatility with ${(D.model.risk_ic * 100).toFixed(0)}% rank correlation in testing.` : ''}</p>
    ${riskExtra(d)}
   </section>
   <section class="card" id="j-f"><h2>Is money flowing in?</h2>
    <div class="row between"><span>Trading interest</span><b class="${flow.startsWith('Ris') ? 'up' : flow === 'Fading' ? 'dn' : 'mut'}">${flow}</b></div>
    <div class="kv" style="margin-top:8px">
     <div><div class="k">Volume vs 6M avg</div><div class="val">${vr != null ? num(vr, 2) + 'x' : '–'}</div></div>
     <div><div class="k">Last session volume</div><div class="val">${big(lastV)}</div></div>
     <div><div class="k">Avg daily traded</div><div class="val">${big(dollarV, d.ccy)}</div></div>
     <div><div class="k">Held by institutions</div><div class="val">${d.inst != null ? d.inst + '%' : '–'}</div></div>
     <div><div class="k">Analysts covering</div><div class="val">${d.na ?? '–'}</div></div>
     <div><div class="k">Analyst target upside</div><div class="val ${cls(d.up)}">${d.up != null ? pc(d.up, 0) : '–'}</div></div></div>
    <p class="sm" style="margin-bottom:0">${vr > 1.1 && (d.m1 || 0) > 0 ? 'Rising volume with a rising price: buyers are stepping in.' : vr > 1.1 && (d.m1 || 0) < 0 ? 'Heavy volume on a falling price: investors are selling.' : vr < 0.85 ? 'Interest is fading; moves on low volume are less reliable.' : 'Normal trading activity.'} ${info.recommendationKey ? `Analyst consensus: <b>${esc(String(info.recommendationKey).replace('_', ' '))}</b>.` : ''}</p>
   </section>
   <section class="card" id="j-k"><h2>Key stats and ratios</h2><div class="kv">
    ${[['Market cap', big(d.mc, d.ccy)], ['P/E', num(d.pe, 1)], ['Forward P/E', num(d.fpe, 1)], ['Price / book', num(info.priceToBook, 2)], ['EV / EBITDA', num(info.enterpriseToEbitda, 1)], ['Dividend yield', d.dy != null ? num(d.dy, 2) + '%' : '–'],
       ['Return on equity', info.returnOnEquity != null ? pc(info.returnOnEquity * 100, 0).replace('+', '') : '–'], ['Profit margin', info.profitMargins != null ? (info.profitMargins * 100).toFixed(1) + '%' : '–'], ['Revenue growth', info.revenueGrowth != null ? pc(info.revenueGrowth * 100, 0) : '–'],
       ['EPS growth', info.earningsGrowth != null ? pc(info.earningsGrowth * 100, 0) : '–'], ['52W high', px(info.fiftyTwoWeekHigh, d.ccy)], ['52W low', px(info.fiftyTwoWeekLow, d.ccy)], ['Next earnings', d.ed || '–'], ['Employees', info.fullTimeEmployees ? info.fullTimeEmployees.toLocaleString() : '–']]
      .map(([k, v]) => `<div><div class="k">${k}</div><div class="val">${esc(v)}</div></div>`).join('')}</div>
    ${peers.length && d.pe ? `<p class="sm">P/E of ${num(d.pe, 1)} vs peer median ${num(pm('pe'), 1)}: ${d.pe < pm('pe') * 0.85 ? 'cheaper than peers' : d.pe > pm('pe') * 1.15 ? 'more expensive than peers' : 'in line with peers'}.</p>` : ''}
    ${dataCheck(d)}
   </section>
   ${d.fdet?.length ? `<section class="card" id="j-fh"><h2>Financial health check <span class="tag">Piotroski ${d.fs}/9</span></h2><ul class="reasons">${d.fdet.map(x => `<li><span class="ic ${x.pass ? 'up' : 'dn'}">${x.pass ? '✓' : '✗'}</span><span><b>${esc(x.test)}</b><div class="xs mut">${esc(x.why)}</div></span></li>`).join('')}</ul></section>` : ''}
  </div></div>
   ${scoresHTML(d)}
   ${reportHTML(d)}
   ${labHTML(d)}
   ${valHTML(d)}
   ${techHTML(d)}
   ${histHTML(d)}
   <section class="card" id="j-n" style="margin-top:12px"><h2>News</h2><h3 class="sm" style="margin:0 0 6px">Latest <span class="live xs"><i class="dot"></i> live</span></h3><div class="newsgrid" id="slive"><p class="xs mut">Checking for fresh headlines…</p></div><h3 class="sm" style="margin:14px 0 6px">Earlier coverage</h3><div class="newsgrid">${(d.news || []).map(n => `<div class="li nli">${thumb(n.tickers ? n : {...n, tickers: [d.t]})}<span style="flex:1;min-width:0"><a href="${url(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>${n.summary ? `<p class="nsum" tabindex="0">${esc(n.summary)}</p>` : ''}<div class="sub">${esc(n.src || '')} · ${esc(ago(n.ts))}${n.sent != null ? ` · <span class="${n.sent > .2 ? 'up' : n.sent < -.2 ? 'dn' : 'mut'}">${n.sent > .2 ? 'positive' : n.sent < -.2 ? 'negative' : 'neutral'}</span>` : ''}</div></span></div>`).join('') || marketNews(d)}</div>${d.sent != null ? `<p class="xs mut">Headline tone: ${d.sent > .2 ? 'positive' : d.sent < -.2 ? 'negative' : 'mixed'} (${d.sent})</p>` : ''}</section>`;
  liveNewsInto($('#slive'), 6, t, d.n);
  balanceCols();
  $$('.jump a').forEach(a => a.onclick = () => goTo(document.getElementById(a.dataset.j)));
  hideEmpty(main);
  $$('.jump a').forEach(l => { if (!document.getElementById(l.dataset.j)) l.remove(); });
  sideNav($('.jump'));
  // daily candles, or intraday bars (5-minute for 1D, 15-minute for 5D, hourly for 1M) captured at the last update
  const I = d.intra || {};
  const agg = (R, k) => { const out = []; R.forEach(x => { const L = out[out.length - 1], day = x[0].slice(0, 5);
    if (L && L._n < k && L[0].slice(0, 5) === day) { L[2] = Math.max(L[2], x[2]); L[3] = Math.min(L[3], x[3]); L[4] = x[4]; L[5] += x[5]; L._n++; } else { const y = [...x]; y._n = 1; out.push(y); } }); return out; };
  let liveBars = null;
  const intraRows = k => { const m = I.m5 || [];
    if (k === 'i1d' && liveBars && liveBars.length > 1) return liveBars;
    if (k === 'i1d') { if (!m.length) return null; const day = m[m.length - 1][0].slice(0, 5); return m.filter(x => x[0].startsWith(day)); }
    if (k === 'i5d') return m.length ? agg(m, 3) : null;
    if (k === 'i1m') return (I.h1 || []).length ? I.h1 : null; return null; };
  let chart;
  const drawChart = () => {
    const ir = typeof chartRange === 'string' ? intraRows(chartRange) : null;
    if (typeof chartRange === 'string' && !ir) { chartRange = 252; $$('#rng button').forEach(x => x.setAttribute('aria-pressed', x.dataset.n == 252)); toast('Intraday bars for this stock arrive with the next update'); }
    const longR = chartRange === 'y5' || chartRange === 'max';
    const lr = longR ? (d.hist?.weekly || []).map(([dt, c]) => [dt, c, c, c, c, 0]) : null;
    if (longR && !lr.length) { chartRange = 520; toast('Longer history for this stock arrives with the next update'); }
    const R0 = lr && lr.length ? lr : (ir || rows), nR = lr && lr.length ? (chartRange === 'y5' ? Math.min(lr.length, 261) : lr.length) : ir ? ir.length : chartRange;
    const ov = !ir && !lr ? overlays(rows) : {over: [], hlines: []};
    chart = Charts.candles($('#chart'), R0, {range: nR, type: lr && lr.length ? 'line' : chartType, intra: !!ir, lines: ir ? {} : {...smaOn}, over: ov.over, hlines: ov.hlines, vprof: ov.vprof, marks: ir || lr ? [] : (d.patterns || []).map(p => ({date: p.date, dir: p.dir}))});
    drawSub(ir || lr ? null : rows, ir || lr ? 0 : chartRange); indNote(!!(ir || lr));
    $('#smas').style.display = ir ? 'none' : '';
    $('#intranote').textContent = ir ? (chartRange === 'i1d' && ir === liveBars ? 'Live 5-minute candles, exchange local time. Updates every 15 seconds while the market is open.' : `${chartRange === 'i1d' ? '5-minute' : chartRange === 'i5d' ? '15-minute' : '1-hour'} candles, exchange local time, as of the last update (${ago(D.meta.updated)}).`) : '';
  };
  drawChart();
  window.IDK.cur = {t, ccy: d.ccy,
    bars(b) { liveBars = b; if (chartRange === 'i1d') drawChart(); },
    quote(q, day) {   // live tick: move the price, today's change and the latest daily candle
      d.px = q.p; d.d1 = q.pc ? (q.p / q.pc - 1) * 100 : d.d1;
      const L = rows[rows.length - 1];
      if (L && day && q.open !== undefined) {
        if (L[0] === day) { L[4] = q.p; L[2] = Math.max(L[2] ?? q.p, q.hi ?? q.p); L[3] = Math.min(L[3] ?? q.p, q.lo ?? q.p); if (q.vol) L[5] = q.vol; }
        else if (day > L[0]) rows.push([day, q.p, q.hi ?? q.p, q.lo ?? q.p, q.p, q.vol || 0]);
      }
      if (typeof chartRange === 'number') drawChart();
    }};
  const wireOpt = () => { const ox = $('#oexp'); if (ox) ox.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; optExp = +b.dataset.i; $('#j-o').innerHTML = optionsHTML(d, r); wireOpt(); }; };
  optExp = 0; wireOpt();
  $('#rng').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; chartRange = /^(i|y5|max)/.test(b.dataset.n) ? b.dataset.n : +b.dataset.n; $$('#rng button').forEach(x => x.setAttribute('aria-pressed', x === b)); drawChart(); };
  $('#ctype').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; chartType = b.dataset.c; $$('#ctype button').forEach(x => x.setAttribute('aria-pressed', x === b)); chart.redraw({type: chartType}); };
  $('#smas').onchange = e => { const n = e.target.dataset.s, k = e.target.dataset.i;
    if (n) smaOn[n] = e.target.checked; if (k) { IND[k] = e.target.checked; store.set('id_ind', IND); }
    if (e.target.id === 'subp') { SUBP = e.target.value; store.set('id_subp', SUBP); }
    drawChart(); };
  // one tap back to a clean chart (price, 50- and 200-day averages, volume), handy on a phone
  const n0 = Object.values(IND).filter(Boolean).length; if ($('#smas') && !$('#chreset')) $('#smas').insertAdjacentHTML('afterend', `<p class="xs" style="margin:4px 0 0"><a href="javascript:void 0" id="chreset">Simple chart</a> <span class="mut">${n0 ? `(${n0} extra line${n0 > 1 ? 's' : ''} on: tap to clear them)` : 'clears extra lines'}</span></p>`);
  $('#chreset')?.addEventListener('click', e => { e.preventDefault(); IND = {}; store.set('id_ind', IND); smaOn = {20: false, 50: true, 200: true}; SUBP = 'none'; store.set('id_subp', SUBP);
    $$('#smas input[type=checkbox]').forEach(x => x.checked = x.dataset.s ? !!smaOn[x.dataset.s] : false); if ($('#subp')) $('#subp').value = 'none'; drawChart(); });
  try { wireVal(d); } catch (e) { console.warn('valuation', e); }
  fillLabGrades();
  $('#avoidb').onclick = () => { const on = AV().t.includes(t); setAvoid(v => ({...v, t: on ? v.t.filter(x => x !== t) : [...v.t, t]})); $('#avoidb').textContent = on ? 'Avoid' : 'Avoided';
    toast(on ? `${t} removed from your avoid list` : `${t} won't appear in your picks or autopilot. Undo here or in My preferences.`); };
  $('#watch').onclick = () => { let W = store.get('id_watch', []); W = W.includes(t) ? W.filter(x => x !== t) : [...W, t]; store.set('id_watch', W); $('#watch').textContent = W.includes(t) ? '★ Watching' : '☆ Watch'; };
  // compare chart vs index + best peer (1Y)
  const ser = [{name: d.t, color: 'var(--br)', bold: true, pts: rows.slice(-252).map(x => [x[0], x[4]])}];
  if (ib) { const n = Math.min(ib.sp.length, 120); ser.push({name: ib.n, color: 'var(--mut)', dash: true, pts: ib.dt.slice(-n).map((dt, i) => [dt, ib.sp.slice(-n)[i]])}); ser[0].pts = rows.slice(-n).map(x => [x[0], x[4]]); }
  const draw2 = pd => { if (pd) ser.push({name: pd.n, color: '#f59e0b', pts: pd.ohlc.slice(-ser[0].pts.length).map(x => [x[0], x[4]])}); Charts.compare($('#cmp'), ser, {label: 'Performance vs index and best peer'}); };
  if (bestPeer) detail(bestPeer.t).then(draw2).catch(() => draw2()); else draw2();
  if ((d.annual || []).length) Charts.bars($('#fin'), d.annual.map(a => ({label: a.period.slice(0, 4), vals: [{v: a.revenue, color: 'var(--br)', name: 'Revenue'}, {v: a.net, color: '#f59e0b', name: 'Net income'}]})), {fmt: v => big(v), label: 'Revenue and net income'});
};


// ------------------------------------------------------------ OPTIONS: pricing, chain view, practice trading (long calls and puts)
const ncdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
function bs(S, K, T, iv, type, r = 0.04) {      // Black-Scholes price per share
  if (!(S > 0 && K > 0)) return 0; if (T <= 0 || !(iv > 0)) return Math.max(0, type === 'C' ? S - K : K - S);
  const d1 = (Math.log(S / K) + (r + iv * iv / 2) * T) / (iv * Math.sqrt(T)), d2 = d1 - iv * Math.sqrt(T);
  return type === 'C' ? S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2) : K * Math.exp(-r * T) * ncdf(-d2) - S * ncdf(-d1);
}
const impVol = (S, K, T, p, ty) => { let lo = 0.01, hi = 4; if (p <= Math.max(0, ty === 'C' ? S - K : K - S)) return null; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; bs(S, K, T, m, ty) > p ? hi = m : lo = m; } return (lo + hi) / 2; };
const yrs = exp => Math.max(0, (new Date(exp + 'T21:00:00Z') - new Date(D.meta.asof + 'T21:00:00Z')) / 3.156e10);
const optMark = o => bs(usdPx(o.t) || 0, o.K, yrs(o.exp), o.iv, o.type);   // marked to model each day with the implied volatility paid
function settleOpts() {
  for (const [id, o] of Object.entries(SIM.opts || {})) if (D.meta.asof >= o.exp) {
    const S = usdPx(o.t) || 0, val = Math.max(0, o.type === 'C' ? S - o.K : o.K - S) * 100 * o.qty;
    SIM.cash += val; delete SIM.opts[id];
    SIM.orders.unshift({d: D.meta.asof, ts: Date.now(), t: o.t, side: 'EXPIRED', usd: Math.round(val), px: BY[o.t]?.px, ccy: BY[o.t]?.ccy, rt: BY[o.t]?.rt, note: `${o.qty}× ${o.K} ${o.type === 'C' ? 'call' : 'put'} ${o.exp} ${val > 0 ? 'expired in the money' : 'expired worthless'}`});
  }
}
function thirdFridays(n) { const out = []; let d = new Date(D.meta.asof + 'T00:00:00Z'); d.setUTCDate(1);
  while (out.length < n) { const f = new Date(d); const off = (5 - f.getUTCDay() + 7) % 7; f.setUTCDate(1 + off + 14); const s = f.toISOString().slice(0, 10); if (s > D.meta.asof) out.push(s); d.setUTCMonth(d.getUTCMonth() + 1); } return out; }
function estChain(d) {             // no listed chain in our data: theoretical prices from the stock's own volatility
  const S = d.px, iv = Math.max(0.12, (d.vol || 30) / 100), step = S > 500 ? 10 : S > 200 ? 5 : S > 50 ? 2.5 : S > 20 ? 1 : 0.5;
  return {est: true, exp: thirdFridays(3).map(e => { const T = yrs(e), Ks = []; for (let k = -6; k <= 6; k++) Ks.push(+(Math.round(S / step) * step + k * step).toFixed(2));
    const row = (K, ty) => { const p = bs(S, K, T, iv, ty); return [K, null, +p.toFixed(2), +p.toFixed(2), iv, null, null]; };
    return {d: e, calls: Ks.map(K => row(K, 'C')), puts: Ks.map(K => row(K, 'P'))}; })};
}
let optExp = 0;
function optionsHTML(d, r) {
  if (d.r !== 'US') return `<h2>Options</h2><p class="sm" style="margin:0">Listed options for ${esc(REG[d.r])} stocks are thin and there is no free data feed for them, so I only cover options on US stocks and ETFs. Most Asian names trade options rarely; HK has some on Moomoo but spreads are wide.</p>`;
  const C = d.opts || estChain(d), E0 = C.exp[Math.min(optExp, C.exp.length - 1)]; if (!E0) return '';
  // Outside US trading hours Yahoo leaves bid/ask/IV at zero: fall back to the last trade and back out its implied volatility
  const fix = (L, ty) => { const T = yrs(E0.d), noOI = L.every(x => !x[5]);
    return L.map(x => { const y = [...x]; if (!(y[1] > 0)) y[1] = null; if (!(y[2] > 0)) y[2] = null; if (noOI) y[5] = null;
      if (!(y[4] > 0.03) && y[3] > 0 && T > 0) y[4] = impVol(d.px, y[0], T, y[3], ty); if (!(y[4] > 0.03)) y[4] = null; return y; }).filter(y => y[2] || y[3]); };
  let E = C.est ? E0 : {d: E0.d, calls: fix(E0.calls, 'C'), puts: fix(E0.puts, 'P')};
  const closed = !C.est && [...E.calls, ...E.puts].every(x => x[1] == null);   // no live bids: market was shut when we grabbed the chain
  if (!C.est) { const ivs = [...E.calls, ...E.puts].map(x => x[4]).filter(Boolean).sort((p, q) => p - q), mi = ivs[ivs.length >> 1];   // drop IVs from stale trades
    if (mi) E = {...E, calls: E.calls.map(x => x[4] && (x[4] < mi * .5 || x[4] > mi * 2.2) ? [...x.slice(0, 4), null, ...x.slice(5)] : x), puts: E.puts.map(x => x[4] && (x[4] < mi * .5 || x[4] > mi * 2.2) ? [...x.slice(0, 4), null, ...x.slice(5)] : x)}; }
  const hasOI = [...E.calls, ...E.puts].some(x => x[5]);
  const S = d.px, Ks = [...new Set([...E.calls.map(x => x[0]), ...E.puts.map(x => x[0])])].sort((a, b) => a - b);
  const atm = Ks.reduce((b, k) => Math.abs(k - S) < Math.abs(b - S) ? k : b, Ks[0]);
  const by = (L, K) => L.find(x => x[0] === K);
  const mid = x => x ? (x[1] && x[2] ? (x[1] + x[2]) / 2 : x[3] || x[2]) : null;
  const cA = by(E.calls, atm), pA = by(E.puts, atm), straddle = (mid(cA) || 0) + (mid(pA) || 0);
  const move = straddle && S ? straddle / S * 100 : null;
  const oiC = E.calls.reduce((s, x) => s + (x[5] || 0), 0), oiP = E.puts.reduce((s, x) => s + (x[5] || 0), 0), pcr = oiC ? oiP / oiC : null;
  const ivA = cA?.[4] ? cA[4] * 100 : null, hv = d.vol;
  const pl = plan(r), bull = r.rt.includes('Buy'), bear = r.rt.includes('Sell');
  const want = bull ? 'C' : bear ? 'P' : null, wantK = want === 'C' ? Ks.find(k => k >= S * 1.03) ?? Ks[Ks.length - 1] : want === 'P' ? [...Ks].reverse().find(k => k <= S * 0.97) ?? Ks[0] : null;
  const wantRow = want ? by(want === 'C' ? E.calls : E.puts, wantK) : null;
  if (C.est) {
    const pcell = (x, ty) => x ? `<td class="n"><button class="optbtn" data-opt="${esc(d.t)}|${ty}|${x[0]}|${E.d}|${x[2]}|${x[4]}">${num(x[2], 2)}</button></td>` : '<td></td>';
    var table = `<table class="chain"><thead><tr><th class="n up">Call price</th><th class="n">Strike</th><th class="n dn">Put price</th></tr></thead><tbody>${Ks.map(K => `<tr class="${K === atm ? 'hl' : ''}">${pcell(by(E.calls, K), 'C').replace('<td class="n', `<td class="n${K < S ? ' itm' : ''}`)}<td class="n strike"><b>${num(K, 2)}</b></td>${pcell(by(E.puts, K), 'P').replace('<td class="n', `<td class="n${K > S ? ' itm' : ''}`)}</tr>`).join('')}</tbody></table>`;
  }
  if (closed || !hasOI) {
    const lc = (x, ty) => x ? `<td class="n"><button class="optbtn" data-opt="${esc(d.t)}|${ty}|${x[0]}|${E.d}|${x[2] || x[3]}|${x[4] || (d.vol || 30) / 100}">${num(x[2] || x[3], 2)}</button></td><td class="n hs">${x[4] ? (x[4] * 100).toFixed(0) + '%' : '<span class="mut xs" title="Last trade is old, so its implied volatility is not reliable">stale</span>'}</td>` : '<td></td><td class="hs"></td>';
    var table = `<table class="chain"><thead><tr><th class="n up">Call ${closed ? 'last' : 'ask'}</th><th class="n hs">IV</th><th class="n">Strike</th><th class="n dn">Put ${closed ? 'last' : 'ask'}</th><th class="n hs">IV</th></tr></thead><tbody>${Ks.filter(K => by(E.calls, K) || by(E.puts, K)).map(K => `<tr class="${K === atm ? 'hl' : ''}">${lc(by(E.calls, K), 'C').replace(/<td class="n/g, `<td class="n${K < S ? ' itm' : ''}`)}<td class="n strike"><b>${num(K, 2)}</b></td>${lc(by(E.puts, K), 'P').replace(/<td class="n/g, `<td class="n${K > S ? ' itm' : ''}`)}</tr>`).join('')}</tbody></table>`;
  }
  const cell = (x, ty) => { if (!x) return '<td></td><td></td><td class="hs"></td><td class="hs"></td>';
    const ask = x[2] || x[3]; return `<td class="n">${x[1] != null ? num(x[1], 2) : ''}</td><td class="n"><button class="optbtn" data-opt="${esc(d.t)}|${ty}|${x[0]}|${E.d}|${ask}|${x[4] || (d.vol || 30) / 100}" ${ask ? '' : 'disabled'}>${num(ask, 2)}</button></td><td class="n hs">${x[4] ? (x[4] * 100).toFixed(0) + '%' : ''}</td><td class="n hs">${x[5] != null ? big(x[5]) : ''}</td>`; };
  return `<h2>Options ${C.est ? '<span class="tag">estimated prices</span>' : `<span class="tag">listed chain · ${esc(ago(C.asof))}</span>`}</h2>
   <div class="kv" style="margin-bottom:10px">
    ${move ? `<div><div class="k">Expected move by ${esc(E.d)}</div><div class="val">±${move.toFixed(1)}%</div></div>` : ''}
    ${ivA && hv ? `<div><div class="k">Implied vs actual volatility</div><div class="val">${ivA.toFixed(0)}% vs ${hv}%</div></div>` : ''}
    ${!C.est && pcr ? `<div><div class="k">Put / call ratio (open interest)</div><div class="val ${pcr > 1.2 ? 'dn' : pcr < 0.7 ? 'up' : ''}">${num(pcr, 2)}</div></div>` : ''}</div>
   <p class="sm" style="margin:0 0 8px">${move ? `Option prices imply ${esc(d.n)} will move about ±${move.toFixed(1)}% (to roughly ${px(S * (1 - move / 100), d.ccy)}–${px(S * (1 + move / 100), d.ccy)}) by ${esc(E.d)}. ` : ''}${ivA && hv ? (ivA > hv * 1.2 ? 'Options are pricey vs how much the stock really moves, which favours selling premium (e.g. covered calls) over buying it. ' : ivA < hv * 0.85 ? 'Options are cheap vs how much the stock really moves, which favours buying calls or puts. ' : 'Options are fairly priced vs the stock’s real swings. ') : ''}${!C.est && pcr ? (pcr > 1.2 ? 'More puts than calls are open: traders are hedging or betting on a fall.' : pcr < 0.7 ? 'Far more calls than puts are open: traders lean bullish.' : '') : ''}</p>
   ${wantRow ? `<p class="callout sm"><b>My play:</b> ${esc(pl?.opt || '')} Closest contract here: <b>${E.d} ${wantK} ${want === 'C' ? 'call' : 'put'}</b> at about ${num(wantRow[2] || wantRow[3], 2)} per share (${usd((wantRow[2] || wantRow[3]) * 100)} per contract). Max loss is what you pay. <button class="buy optbtn" data-opt="${esc(d.t)}|${want}|${wantK}|${E.d}|${wantRow[2] || wantRow[3]}|${wantRow[4] || (d.vol || 30) / 100}" style="min-height:36px">Practice this trade</button></p>` : '<p class="callout sm">Rated Hold: no strong directional options play. If you own it, selling a covered call above resistance earns income.</p>'}
   <div class="seg" id="oexp" style="margin:6px 0">${C.exp.map((e, i) => `<button data-i="${i}" aria-pressed="${e.d === E.d}">${esc(e.d.slice(5))}</button>`).join('')}</div>
   <div class="scroll">${C.est || closed || !hasOI ? table : `<table class="chain"><thead><tr><th colspan="4" class="up" style="text-align:center">Calls</th><th></th><th colspan="4" class="dn" style="text-align:center">Puts</th></tr>
    <tr><th class="n">Bid</th><th class="n">Ask</th><th class="n hs">IV</th><th class="n hs">Open int.</th><th class="n">Strike</th><th class="n">Bid</th><th class="n">Ask</th><th class="n hs">IV</th><th class="n hs">Open int.</th></tr></thead>
    <tbody>${Ks.map(K => `<tr class="${K === atm ? 'hl' : ''}">${cell(by(E.calls, K), 'C').replace(/<td class="n/g, `<td class="n${K < S ? ' itm' : ''}`)}<td class="n strike"><b>${num(K, 2)}</b></td>${cell(by(E.puts, K), 'P').replace(/<td class="n/g, `<td class="n${K > S ? ' itm' : ''}`)}</tr>`).join('')}</tbody></table>`}</div>
   <p class="xs mut" style="margin:6px 0 0">${C.est ? 'This stock isn’t in our live options feed, so prices are Black-Scholes estimates from its own volatility. Real quotes will differ. ' : (closed ? 'US market was closed when quotes were taken, so prices are the last trades and some may be stale. ' : 'Quotes from Yahoo Finance at the last update, not live. ')}Tap an ask price to practice buying that contract with your simulator cash. One contract = 100 shares. Shaded cells are in the money.</p>`;
}
function optTicket(t, type, K, exp, ask, iv) {
  const r = BY[t]; if (!r) return; ask = +ask; K = +K; iv = +iv;
  const sheet = $('#sheet'), S = usdPx(t), be = type === 'C' ? K + ask : K - ask;
  const render = () => { const q = Math.max(1, +$('#oq').value || 1), cost = ask * 100 * q;
    $('#oinfo').innerHTML = `Cost ${usd(cost)} + fee ${usd(0.65 * q)} · <b>max loss ${usd(cost)}</b> · breakeven at expiry ${px(be, r.ccy)} (${pc((be / S - 1) * 100, 1)} from today)`; };
  sheet.innerHTML = `<div class="row between"><h2 style="margin:0">Buy ${esc(r.n)} ${K} ${type === 'C' ? 'call' : 'put'}</h2><button class="ghost" id="tclose" aria-label="Close">✕</button></div>
   <p class="sm">Expires ${esc(exp)} · stock at ${px(r.px, r.ccy)} · premium ${num(ask, 2)} per share. A ${type === 'C' ? 'call gains if the price rises above' : 'put gains if the price falls below'} ${px(be, r.ccy)} by expiry.</p>
   <label class="xs mut" for="oq">Contracts (cash available ${usd(SIM.cash)})</label><input id="oq" class="m" type="number" min="1" step="1" value="1" style="width:100%">
   <p class="xs mut" id="oinfo"></p>
   <button id="ogo" class="buy" style="width:100%">Place order</button>`;
  $('#modal').hidden = false; render(); $('#oq').oninput = render; $('#tclose').onclick = () => $('#modal').hidden = true;
  $('#ogo').onclick = () => { const q = Math.max(1, Math.floor(+$('#oq').value || 1)), cost = ask * 100 * q + 0.65 * q;
    if (cost > SIM.cash) return toast('Not enough cash');
    SIM.opts = SIM.opts || {}; const id = `${t}|${type}|${K}|${exp}`, cur = SIM.opts[id];
    SIM.opts[id] = cur ? {...cur, qty: cur.qty + q, cost: cur.cost + cost, iv} : {t, type, K, exp, qty: q, cost, iv, d: D.meta.asof};
    SIM.cash -= cost; SIM.orders.unshift({d: D.meta.asof, ts: Date.now(), t, side: 'BUY', usd: Math.round(cost), px: r.px, ccy: r.ccy, rt: r.rt, note: `${q}× ${K} ${type === 'C' ? 'call' : 'put'} exp ${exp} @ ${ask}`});
    saveSim(); snapshot(); $('#modal').hidden = true; toast(`Bought ${q} ${t} ${K} ${type === 'C' ? 'call' : 'put'}${q > 1 ? 's' : ''}`); };
}
function closeOpt(id) { const o = SIM.opts?.[id]; if (!o) return; const v = optMark(o) * 100 * o.qty - 0.65 * o.qty;
  SIM.cash += v; delete SIM.opts[id]; SIM.orders.unshift({d: D.meta.asof, ts: Date.now(), t: o.t, side: 'SELL', usd: Math.round(v), px: BY[o.t]?.px, ccy: BY[o.t]?.ccy, rt: BY[o.t]?.rt, note: `Closed ${o.qty}× ${o.K} ${o.type === 'C' ? 'call' : 'put'} ${o.exp}`}); saveSim(); snapshot(); toast(`Closed for ${usd(v)}`); }
document.addEventListener('click', e => { const b = e.target.closest('[data-opt]'); if (b) { e.preventDefault(); optTicket(...b.dataset.opt.split('|')); } const c = e.target.closest('[data-closeopt]'); if (c) { closeOpt(c.dataset.closeopt); ROUTES.sim(); } });
// ------------------------------------------------------------ TRADE PLAN (trading + options style)
function plan(r) {
  if (!r || !r.px || !r.atr) return null;
  const P = r.px, A = r.atr, bull = (r.rt || '').includes('Buy'), bear = (r.rt || '').includes('Sell');
  const mv3 = r.vol ? P * r.vol / 100 * 0.5 : A * 8;   // ~1 standard deviation over 3 months
  const rnd = v => +v.toPrecision(4);
  if (bull) {
    const entryLo = r.s20 && r.s20 < P - 0.3 * A ? Math.max(r.s20, P - 1.5 * A) : P - A, stop = Math.min(entryLo - A, P - 2 * A);
    const tgtA = r.up != null ? P * (1 + r.up / 100) : null, tgt = Math.max(P + 2 * (P - stop), Math.min(tgtA || Infinity, P + mv3 * 1.5));
    return {side: 'Long', entry: [rnd(entryLo), rnd(P)], stop: rnd(stop), target: rnd(tgt), rr: (tgt - P) / (P - stop), hz: '1-3 months',
      opt: `Bullish: buy a ~3-month call near ${rnd(P * 1.05)} (about 5% above), or sell a cash-secured put near support ${rnd(r.lo20 || P * 0.93)} to get paid while you wait to buy lower.`,
      note: r.rsi > 70 ? 'Overbought right now (RSI ' + r.rsi + '): better to wait for a dip toward the entry zone.' : r.rsi < 35 ? 'Oversold (RSI ' + r.rsi + '): a bounce entry near current price is reasonable.' : ''};
  }
  if (bear) {
    const stop = Math.max(r.hi20 || P + A, P + 2 * A), tgt = P - 2 * (stop - P);
    return {side: 'Short / avoid', entry: [rnd(P), rnd(Math.min(stop - A, P + A))], stop: rnd(stop), target: rnd(Math.max(tgt, P - mv3 * 1.5)), rr: (P - Math.max(tgt, P - mv3 * 1.5)) / (stop - P), hz: '2-8 weeks',
      opt: `Bearish: buy a ~2-month put near ${rnd(P * 0.95)} (about 5% below), or a bear call spread above resistance ${rnd(r.hi20 || P * 1.05)}. If you own it, sell or buy a protective put.`,
      note: 'Shorting has unlimited risk: always use the stop. Many brokers (and SGX for retail) restrict short selling, so puts are the simpler route.'};
  }
  return {side: 'Neutral', entry: null, stop: rnd(Math.min(r.lo20 || P - 2 * A, P - 2 * A)), target: rnd(r.hi20 || P + 2 * A), rr: null, hz: 'Range',
    opt: `Range-bound: if you own it, sell a covered call near resistance ${rnd(r.hi20 || P * 1.05)} for extra income. Expected 3-month swing about ±${(mv3 / P * 100).toFixed(0)}%.`, note: ''};
}
function planHTML(r, compact) {
  const p = plan(r); if (!p) return '';
  const c = r.ccy;
  return `<div class="plan${compact ? ' compact' : ''}"><div class="row between"><b>${p.side === 'Long' ? '▲ Trade plan: buy' : p.side === 'Neutral' ? '◆ Trade plan: hold / range' : '▼ Trade plan: short or avoid'}</b><span class="xs mut">${p.hz}</span></div>
   <div class="pl">${p.entry ? `<div><span class="k">Entry zone</span><span class="m">${px(p.entry[0], c)} – ${px(p.entry[1], c)}</span></div>` : `<div><span class="k">Support</span><span class="m">${px(p.stop, c)}</span></div>`}
    ${p.entry ? `<div><span class="k">Stop-loss</span><span class="m dn">${px(p.stop, c)}</span></div>` : ''}<div><span class="k">${p.entry ? 'Target' : 'Resistance'}</span><span class="m up">${px(p.target, c)}</span></div>
    ${p.rr ? `<div><span class="k">Reward : risk</span><span class="m">${p.rr.toFixed(1)} : 1</span></div>` : ''}</div>
   ${compact ? '' : `<p class="sm" style="margin:8px 0 0"><b>Options idea:</b> ${esc(p.opt)}</p>${p.note ? `<p class="xs mut" style="margin:4px 0 0">${esc(p.note)}</p>` : ''}`}</div>`;
}

// ------------------------------------------------------------ EXPLORE (broker-style breakdown)
const CLASS_INFO = {Stock: 'Individual companies', ETF: 'Exchange-traded funds', REIT: 'Real estate investment trusts', Fund: 'Mutual funds (US-listed)'};
function moodOf(reg) {
  const rows = D.scr.filter(r => r.r === reg && r.cls !== 'ETF' && r.cls !== 'Fund'), ib = D.mk.board.find(b => b.t === REG_IDX[reg]);
  if (!rows.length) return null;
  const buys = rows.filter(r => r.rt.includes('Buy')).length, sells = rows.filter(r => r.rt.includes('Sell')).length;
  const up = rows.filter(r => (r.d1 || 0) > 0).length / rows.length * 100, above = rows.filter(r => r.s200 && r.px > r.s200).length / rows.length * 100;
  const mood = above > 60 && (ib?.m1 || 0) > 0 ? 'Bullish' : above < 40 && (ib?.m1 || 0) < 0 ? 'Bearish' : 'Neutral';
  return {rows, buys, sells, up, above, ib, mood};
}
ROUTES.explore = () => {
  const cnt = f => D.scr.filter(f).length;
  const cats = {}; D.scr.filter(r => r.cls === 'ETF').forEach(r => cats[r.cat || 'Other'] = (cats[r.cat || 'Other'] || 0) + 1);
  const reits = {}; D.scr.filter(r => r.cls === 'REIT').forEach(r => reits[r.cat || 'REIT'] = (reits[r.cat || 'REIT'] || 0) + 1);
  const fcat = {}; D.scr.filter(r => r.cls === 'Fund').forEach(r => fcat[r.cat || 'Other'] = (fcat[r.cat || 'Other'] || 0) + 1);
  const th = {}; D.scr.forEach(r => (r.th || []).forEach(x => th[x] = (th[x] || 0) + 1));
  const card = (href, title, sub, extra = '') => `<a class="xcard" href="${href}"><b>${esc(title)}</b><span class="xs mut">${esc(sub)}</span>${extra}</a>`;
  const grp = D.mk.board.reduce((a, b) => (a[b.g] = (a[b.g] || 0) + 1, a), {});
  main.innerHTML = `<h1>Markets</h1><div class="seg" id="mview" style="margin-bottom:10px"><a href="#markets"><button aria-pressed="true">Overview</button></a><a href="#markets=stocks"><button>All stocks</button></a><a href="#markets=macro"><button>Indices, rates, FX, commodities</button></a><a href="#markets=sectors"><button>Sectors &amp; industries</button></a><a href="#markets=econ"><button>Economy</button></a></div><p class="mut" style="margin-top:-4px">Browse the way broker apps do: by market, asset type, sector, theme or strategy. Every list is ranked best-first with a verdict.</p>
  <h2>By market</h2><div class="xgrid">${Object.keys(REG).map(k => { const m = moodOf(k); if (!m) return ''; return `<a class="xcard mk" href="#mk=${k}"><div class="row between"><b>${esc(REG[k])}</b><span class="tag ${m.mood === 'Bullish' ? 'up' : m.mood === 'Bearish' ? 'dn' : ''}">${m.mood}</span></div>
     <span class="m ${cls(m.ib?.d1)}">${esc(m.ib?.n || '')} ${pc(m.ib?.d1, 2)}</span><span class="xs mut">${m.rows.length} stocks · <span class="up">${m.buys} Buy</span> · <span class="dn">${m.sells} Sell</span></span></a>`; }).join('')}</div>
  <h2 style="margin-top:18px">Asset types</h2><div class="xgrid">
   ${card('#list=cls:Stock', 'Stocks', `${cnt(r => r.cls === 'Stock')} companies`)}${card('#list=cls:ETF', 'ETFs', `${cnt(r => r.cls === 'ETF')} funds across 5 markets`)}
   ${card('#list=cls:REIT', 'REITs', `${cnt(r => r.cls === 'REIT')} property trusts`)}${card('#list=cat:Bonds', 'Bonds', 'Bond ETFs + yields on Markets')}
   ${card('#list=cls:Fund', 'Mutual funds', `${cnt(r => r.cls === 'Fund')} funds`)}${card('#markets=macro', 'Commodities & crypto', `${(grp['Commodities'] || 0) + (grp['Crypto'] || 0)} live prices`)}</div>
  <h2 style="margin-top:18px" id="h-etf">ETFs by category</h2><div class="xgrid">${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, n]) => card(`#list=cat:${encodeURIComponent(k)}`, k, `${n} ETFs`)).join('')}</div>
  <h2 style="margin-top:18px" id="h-reit">REITs by property type</h2><div class="xgrid">${Object.entries(reits).sort((a, b) => b[1] - a[1]).map(([k, n]) => card(`#list=cat:${encodeURIComponent(k)}`, k.replace('REIT - ', ''), `${n} REITs`)).join('')}</div>
  ${Object.keys(fcat).length ? `<h2 style="margin-top:18px">Funds by type</h2><div class="xgrid">${Object.entries(fcat).map(([k, n]) => card(`#list=cat:${encodeURIComponent(k)}`, k, `${n} funds`)).join('')}</div>` : ''}
  <h2 style="margin-top:18px">Themes</h2><div class="xgrid">${Object.entries(th).sort((a, b) => b[1] - a[1]).map(([k, n]) => card(`#list=th:${encodeURIComponent(k)}`, k, `${n} stocks`)).join('')}</div>
  <h2 style="margin-top:18px">Sectors</h2><div class="xgrid">${[...new Set(D.scr.filter(r => r.cls === 'Stock').map(r => r.sec))].filter(Boolean).sort().map(k => card(`#list=sec:${encodeURIComponent(k)}`, k, `${cnt(r => r.sec === k)} stocks`)).join('')}${card('#sectors', 'Sector heatmap', 'Performance map & pie chart')}</div>
  <p class="sm mut" style="margin-top:18px">Looking for picks by strategy (income, value, momentum)? They're on <a href="#home=ideas">Today › Best ideas</a>.</p>`;
};

// ------------------------------------------------------------ GENERIC RANKED LIST (buy now vs stretched)
let LR = 'All';
ROUTES.list = arg => {
  const [k, ...rest] = (arg || '').split(':'), v = decodeURIComponent(rest.join(':'));
  const f = {cls: r => r.cls === v, cat: r => r.cat === v, th: r => (r.th || []).includes(v), sec: r => r.sec === v && r.cls !== 'ETF' && r.cls !== 'Fund', tag: r => r.tags.includes(v)}[k] || (() => true);
  const all0 = D.scr.filter(f), all = all0.filter(prefOK), regs = [...new Set(all.map(r => r.r))];
  const title = {cls: {Stock: 'Stocks', ETF: 'ETFs', REIT: 'REITs', Fund: 'Mutual funds'}[v] || v}[k] || (k === 'cat' ? v.replace('REIT - ', '') + (all[0]?.cls === 'REIT' ? ' REITs' : '') : v);
  const render = () => {
    const rows = all.filter(r => LR === 'All' || r.r === LR).sort((a, b) => b.sc - a.sc);
    const best = rows.filter(r => r.rt.includes('Buy')), stretched = rows.filter(r => r.rt.includes('Sell') || (r.rsi > 72 && r.s50 && r.px > r.s50 * 1.08));
    const m1 = med(rows.map(r => r.m1)), ytd = med(rows.map(r => r.ytd)), dy = med(rows.map(r => r.dy));
    main.innerHTML = `<button class="ghost" data-back style="padding-left:0">← Back</button><h1>${esc(title)}</h1>${prefNote(all0)}
     ${regs.length > 1 ? `<div class="chips" id="lreg">${['All', ...regs].map(x => `<button data-k="${x}" aria-pressed="${LR === x}">${x === 'All' ? 'All markets' : esc(REG[x])}</button>`).join('')}</div>` : ''}
     <div class="kv" style="margin:10px 0"><div><div class="k">In this group</div><div class="val">${rows.length}</div></div><div><div class="k">Median 1M</div><div class="val ${cls(m1)}">${pc(m1)}</div></div><div><div class="k">Median YTD</div><div class="val ${cls(ytd)}">${pc(ytd)}</div></div><div><div class="k">Median yield</div><div class="val">${dy != null ? num(dy, 1) + '%' : '–'}</div></div><div><div class="k">Buy-rated</div><div class="val up">${best.length}</div></div><div><div class="k">Stretched / Sell</div><div class="val dn">${stretched.length}</div></div></div>
     <div class="grid g2"><section class="card"><h2>Best value to buy now</h2>${best.slice(0, 15).map(r => `<div class="pd">${quoteRow(r)}<details class="pdx"><summary>Trade plan &amp; options idea</summary>${planHTML(r)}</details></div>`).join('') || '<div class="empty">Nothing rated Buy here today.</div>'}</section>
      <section class="card"><h2>Overpriced or weak: avoid / short</h2>${stretched.slice(0, 12).map(r => `<div class="pd">${quoteRow(r)}<details class="pdx"><summary>Trade plan &amp; options idea</summary><p class="xs mut" style="margin:4px 0">${r.rt.includes('Sell') ? 'Weak scores across the board.' : `Stretched: RSI ${r.rsi}, ${pc((r.px / r.s50 - 1) * 100)} above its 50-day average.`}</p>${planHTML({...r, rt: r.rt.includes('Sell') ? r.rt : 'Sell'})}</details></div>`).join('') || '<div class="empty">Nothing looks stretched.</div>'}</section></div>
     <section class="card" style="margin-top:12px"><h2>Everything in ${esc(title)}, ranked</h2>${rows.map(quoteRow).join('')}</section>`;
    $('#lreg') && ($('#lreg').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { LR = b.dataset.k; render(); } });
  };
  render();
};

// ------------------------------------------------------------ MARKET HUB (e.g. Singapore)
ROUTES.mk = reg => {
  const m = moodOf(reg); if (!m) { location.hash = 'explore'; return; }
  const inReg = D.scr.filter(r => r.r === reg), stocks = inReg.filter(r => r.cls === 'Stock' || r.cls === 'REIT');
  const buys = myPicks([reg], 8), etfs = inReg.filter(r => r.cls === 'ETF' && prefOK(r)).sort((a, b) => b.sc - a.sc);
  const reitsL = inReg.filter(r => r.cls === 'REIT' && prefOK(r)).sort((a, b) => b.sc - a.sc);
  const shorts = stocks.filter(r => r.rt.includes('Sell') || (r.rsi > 72 && r.s50 && r.px > r.s50 * 1.08)).sort((a, b) => a.sc - b.sc).slice(0, 8);
  const G = groupStats(stocks, 'sec').filter(g => g.n >= 2).sort((a, b) => (b.m1 ?? -99) - (a.m1 ?? -99));
  const nkey = {US: 'US', SG: 'SG', JP: 'Asia', HK: 'Asia', CN: 'Asia'}[reg];
  const topN = (D.newsTop?.[nkey] || []).slice(0, 6);
  const rowPlan = r => `<div class="pd">${quoteRow(r)}<details class="pdx"><summary>Trade plan &amp; options idea</summary>${planHTML(r)}</details></div>`;
  main.innerHTML = `<button class="ghost" data-back style="padding-left:0">← Back</button>
  <section class="card note"><div class="row between"><span class="regime">${m.mood}</span><span class="xs" style="opacity:.85">${esc(REG[reg])} · ${esc(D.meta.asof)}</span></div>
   <h1 style="margin-top:8px">${esc(REG[reg])}: ${m.mood === 'Bullish' ? 'trend is up, buy quality on dips' : m.mood === 'Bearish' ? 'trend is down, be selective and defensive' : 'mixed market, pick your spots'}</h1>
   <p class="lead">${esc(m.ib?.n || 'Index')} ${pc(m.ib?.d1, 2)} today, ${pc(m.ib?.m1)} this month, ${pc(m.ib?.ytd)} this year. ${m.above.toFixed(0)}% of stocks are above their 200-day average; ${m.up.toFixed(0)}% rose today.</p>
   <div class="stance"><b>The engine's count:</b> ${m.buys} Buy vs ${m.sells} Sell ratings. ${G[0] ? `Strongest sector this month: <b>${esc(G[0].k)}</b> (${pc(G[0].m1)}); weakest: <b>${esc(G[G.length - 1].k)}</b> (${pc(G[G.length - 1].m1)}).` : ''}</div></section>
  <div class="chips" id="xnav" style="margin:12px 0"><a href="#list=cls:Stock"><button>All stocks</button></a>${etfs.length ? '<button data-j="h-etf">ETFs</button>' : ''}${reitsL.length ? '<button data-j="h-reit">REITs</button>' : ''}<button data-j="h-short">Avoid / short</button><button data-j="h-sec">Sectors</button><button data-j="h-news">News</button></div>
  <div class="grid g2"><div class="col">
   <section class="card"><h2>What to buy in ${esc(REG[reg])} now</h2><p class="sm mut" style="margin-top:-4px">Tap a name for the full analysis, or open its trade plan below it.</p>${buys.map(rowPlan).join('') || '<div class="empty">No Buy-rated stocks fit your profile here today.</div>'}</section>
   ${etfs.length ? `<section class="card" id="h-etf"><h2>${esc(REG[reg])} ETFs ranked</h2><p class="sm mut" style="margin-top:-4px">Best value to buy first; stretched ones flagged.</p>${etfs.map(r => rowPlan(r).replace('</summary>', `${r.rsi > 70 ? '<span class="tag dn">Stretched</span>' : r.rsi < 35 ? '<span class="tag up">Oversold</span>' : ''}</summary>`)).join('')}</section>` : ''}
   ${reitsL.length ? `<section class="card" id="h-reit"><h2>${esc(REG[reg])} REITs</h2>${reitsL.slice(0, 12).map(r => rowPlan(r).replace('</summary>', `<span class="xs mut">${esc((r.cat || '').replace('REIT - ', ''))}${r.dy ? ' · yield ' + num(r.dy, 1) + '%' : ''}</span></summary>`)).join('')}</section>` : ''}
  </div><div class="col">
   <section class="card" id="h-short"><h2>Overpriced or weak: avoid / short</h2>${shorts.map(r => rowPlan({...r, rt: r.rt.includes('Sell') ? r.rt : 'Sell'}).replace('<details class="pdx">', `<p class="sm" style="margin:2px 4px 6px"><b class="dn">Why avoid:</b> ${esc(avoidSummary(r))}</p><details class="pdx">`)).join('') || '<div class="empty">Nothing stretched right now.</div>'}</section>
   <section class="card" id="h-sec"><h2>Sectors this month</h2><div class="bars">${G.map(g => { const w = Math.min(50, Math.abs(g.m1 || 0) * 3); return `<div class="b"><a class="xs" href="#list=sec:${encodeURIComponent(g.k)}">${esc(g.k)}</a><span class="t"><i style="left:${(g.m1 || 0) < 0 ? 50 - w : 50}%;width:${w}%;background:${(g.m1 || 0) < 0 ? 'var(--dn)' : 'var(--up)'}"></i></span><span class="m xs ${cls(g.m1)}" style="text-align:right">${pc(g.m1)}</span></div>`; }).join('')}</div></section>
   <section class="card" id="h-news"><h2>Key news</h2>${topN.map(newsCard).join('') || '<div class="empty">No market-specific headlines yet.</div>'}</section>
  </div></div>`;
  $$('.chips [data-j]').forEach(b => b.onclick = () => goTo(document.getElementById(b.dataset.j)));
  sideNav($('#xnav'));
};
// what the story says, then what it means for the stocks it names
// who else a story can move: same-industry rivals of the named companies, plus groups sensitive to the story's topic
const TOPIC_HIT = {'Fed & rates': ['rate-sensitive', r => /bank|reit|real estate|insurance|mortgage|utilities/i.test((r.ind || '') + ' ' + (r.sec || ''))],
  'Energy & commodities': ['commodity producer', r => /oil|gas|coal|gold|silver|copper|steel|aluminum|mining|metals/i.test(r.ind || '')],
  'Tech & AI': ['AI or chip stock', r => /semiconductor|software|computer hardware|electronic components|information technology/i.test(r.ind || '')],
  'Crypto': ['crypto-linked', r => ['COIN', 'MSTR', 'HOOD', 'MARA', 'RIOT', 'CLSK', 'IBIT'].includes(r.t)],
  'Singapore': ['Singapore heavyweight', r => r.r === 'SG' && (r.mc || 0) > 5e9]};
const shortName = n => { const w = String(n || '').replace(/,?\s+(inc|corp|corporation|co|ltd|limited|plc|holdings?|group|company|n\.?v|s\.?a|ag|se|lp|llc)\b\.?/gi, '').replace(/[,.]$/, '').trim().split(/\s+/);
  let k = w.length <= 2 || w[0].length <= 4 || /^(bank|first|united|general|american|national|china|japan|singapore|hong|new|great|global)$/i.test(w[0]) ? 2 : 1; if (/^(of|&|and|de)$/i.test(w[1] || '')) k = 3; return w.slice(0, k).join(' '); };
function alsoHit(T, topics, n = 4) {
  const seen = new Set(T.map(r => r.t)), out = [];
  for (const r of T) {
    D.scr.filter(x => !seen.has(x.t) && x.ind && x.ind === r.ind && !isFund(x)).sort((a, b) => (b.mc || 0) - (a.mc || 0)).slice(0, 2)
      .forEach(x => { seen.add(x.t); out.push([x, `rival of ${shortName(r.n)}`]); });
  }
  for (const tp of topics || []) { const H = TOPIC_HIT[tp]; if (!H) continue;
    D.scr.filter(x => !seen.has(x.t) && !isFund(x) && H[1](x)).sort((a, b) => (b.mc || 0) - (a.mc || 0)).slice(0, 2).forEach(x => { seen.add(x.t); out.push([x, H[0]]); }); }
  return out.slice(0, n);
}
function newsBody(n) {
  const S = String(n.summary || '').replace(/\s+/g, ' ').trim(), T = (n.tickers || []).map(t => BY[t]).filter(Boolean).slice(0, 3);
  const mean = T.map(r => `${r.n} is rated ${r.rt} (score ${r.sc}${r.d1 != null ? `, ${pc(r.d1, 1)} today` : ''})`).join('; ');
  const tone = n.sent > .2 ? 'good' : n.sent < -.2 ? 'bad' : null, A = alsoHit(T, n.topics);
  return `${n.why ? `<div class="sm" style="margin-top:2px">${esc(n.why)}</div>` : ''}${S && S.toLowerCase() !== String(n.title).toLowerCase() ? `<p class="nsum" tabindex="0" title="Tap to read more">${esc(S)}</p>` : ''}${mean ? `<div class="xs" style="margin-top:3px"><b>What it means:</b> ${esc(mean)}.${tone ? ` The tone is ${tone} for them; watch whether today's move holds.` : ''}</div>` : ''}${A.length ? `<div class="xs alsohit" style="margin-top:3px"><b>Could also move:</b> ${A.map(([r, why]) => `<a href="#s-${esc(r.t)}">${esc(r.n)}</a> <span class="mut">(${esc(why)}, ${esc(r.rt)}${r.d1 != null ? `, ${pc(r.d1, 1)} today` : ''})</span>`).join(' · ')}</div>` : ''}`;
}
document.addEventListener('click', e => { const s = e.target.closest('.nsum'); if (s) s.classList.toggle('open'); });
// live headlines from the news service (refreshed every few minutes), tagged with the companies they mention
let LN = {at: 0, items: [], busy: null}; const LNT = {};
const NEWS_URL = () => (window.ID_CONFIG?.supabaseUrl || '') + '/functions/v1/news';
let NAMEIDX = null;
function tagTickers(title) {
  if (!NAMEIDX) NAMEIDX = D.scr.filter(r => !isFund(r) && (r.mc || 0) / fx(r.ccy) > 1e10).map(r => [r.t, shortName(r.n)]).filter(([, k]) => k.length >= 4 && !/^(the|first|new|china|japan|bank|united|general|american|national|global)$/i.test(k)).map(([t, k]) => [t, new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b')]);
  return NAMEIDX.filter(([, re]) => re.test(title)).map(([t]) => t).slice(0, 3);
}
const decodeEnt = s => String(s || '').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (m, c) => String.fromCharCode(+c));
async function liveNews(t, name) {
  if (!window.ID_CONFIG?.supabaseUrl) return [];
  const key = t || '_';
  const C = t ? LNT[key] : LN; if (C && Date.now() - C.at < 4 * 60e3) return C.items;
  try { const j = await (await fetch(NEWS_URL() + (t ? `?t=${encodeURIComponent(t)}&n=${encodeURIComponent(shortName(name || ''))}` : ''), {cache: 'no-store'})).json();
    const items = (j.items || []).map(x => ({...x, title: decodeEnt(x.title), summary: decodeEnt(x.summary), tickers: t ? [t] : tagTickers(decodeEnt(x.title)), live: true}));
    if (t) LNT[key] = {at: Date.now(), items}; else LN = {at: Date.now(), items}; return items; } catch { return C?.items || []; }
}
async function liveNewsInto(el, n, t, name) {
  if (!el) return; const L = await liveNews(t, name); if (!document.body.contains(el)) return;
  el.innerHTML = L.slice(0, n).map((x, i) => newsCard(x, t ? 9 : i)).join('') || '<p class="xs mut">No fresh headlines right now.</p>';
  el.insertAdjacentHTML('beforeend', `<p class="xs mut" style="margin:6px 0 0">Updated ${new Date().toLocaleTimeString('en-SG', {hour: '2-digit', minute: '2-digit'})} · refreshes every 5 minutes</p>`);
  clearTimeout(el._t); el._t = setTimeout(() => { if (document.body.contains(el)) { if (t) delete LNT[t]; else LN.at = 0; liveNewsInto(el, n, t, name); } }, 5 * 60e3);
}
function newsCard(n, i) {
  const big = i === 0 && /^https:/.test(n.img || '');   // lead story gets a full-width picture
  return `<div class="li nli${big ? ' lead' : ''}" style="align-items:start">${thumb(n, big)}<span style="flex:1;min-width:0"><a href="${url(n.url)}" target="_blank" rel="noopener" style="color:var(--ink);font-weight:600">${n.impact === 'up' ? '▲ ' : n.impact === 'down' ? '▼ ' : ''}${esc(n.title)}</a>
    ${newsBody(n)}<div class="sub">${esc(n.src)} · ${esc(ago(n.ts))}${n.sent != null ? ` · <span class="${n.sent > .2 ? 'up' : n.sent < -.2 ? 'dn' : 'mut'}">${n.sent > .2 ? 'positive' : n.sent < -.2 ? 'negative' : 'neutral'} tone</span>` : ''}</div>
    ${(n.tickers || []).filter(t => BY[t]).length ? `<div class="row" style="margin-top:4px">${n.tickers.filter(t => BY[t]).slice(0, 3).map(t => `<a href="#s-${esc(t)}" class="tag" style="color:var(--ink)">${esc(BY[t].n)} ${pill(BY[t].rt)}</a>`).join('')}</div>` : ''}</span></div>`;
}

// ------------------------------------------------------------ COMPARE
ROUTES.compare = async arg => {
  let T = (arg ? arg.split(',') : store.get('id_cmp', ['AAPL', 'MSFT'])).filter(t => BY[t]).slice(0, 10);
  store.set('id_cmp', T);
  main.innerHTML = `<h1>Compare</h1><p class="mut" style="margin-top:-4px">Put up to 10 stocks side by side${T.length >= 10 ? ' (full: adding another drops the first)' : ''}. The verdict comes first, then the chart and every number behind it.</p>
   <section class="card"><div class="row">${T.map(t => `<span class="tag" style="font-size:14px">${esc(BY[t].n)} <a href="#compare=${encodeURIComponent(T.filter(x => x !== t).join(','))}" aria-label="Remove">✕</a></span>`).join('')}
    <div class="search" style="max-width:300px"><input id="cadd" placeholder="Add a stock…" autocomplete="off"><div class="sugg" id="caddl" hidden></div></div></div>
    </section>
   <section class="card" style="margin-top:12px;border-color:var(--br)" id="cverdict"><p class="mut sm">Working out the verdict…</p></section>
   <section class="card" style="margin-top:12px"><h2>Price over the last year</h2><div class="fig sm" id="cchart"></div><div class="row xs" id="clegend"></div></section>
   <section class="card" style="margin-top:12px"><h2>Side by side</h2><div class="scroll" id="ctab"></div></section>`;
  const ci = $('#cadd'), cl = $('#caddl');
  ci.oninput = () => { const s = ci.value.trim().toLowerCase(); if (!s) { cl.hidden = true; return; } cl.innerHTML = D.scr.filter(r => r.t.toLowerCase().startsWith(s) || r.n.toLowerCase().includes(s)).slice(0, 8).map(r => `<a href="#compare=${encodeURIComponent([...T, r.t].slice(-10).join(','))}"><span><b>${esc(r.n)}</b><div class="xs mut">${esc(r.t)}</div></span><span>${pill(r.rt)}</span></a>`).join(''); cl.hidden = false; };
  if (!T.length) return;
  const ds = await Promise.all(T.map(t => detail(t).catch(() => null)));
  const colors = ['var(--br)', '#f59e0b', '#8b7cf6', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#a3e635', '#e879f9', '#94a3b8'];
  const n = Math.min(...ds.filter(Boolean).map(d => d.ohlc.length), 252);
  Charts.compare($('#cchart'), ds.filter(Boolean).map((d, i) => ({name: d.t, color: colors[i], bold: i === 0, pts: d.ohlc.slice(-n).map(x => [x[0], x[4]])})));
  $('#clegend').innerHTML = ds.filter(Boolean).map((d, i) => `<span style="color:${colors[i]};font-weight:700">━ ${esc(d.n)}</span>`).join('') + '<span class="mut">1-year return, rebased to 0%</span>';
  const rowsDef = [
    ['Type of stock', d => typeHTML(BY[d.t])], ['Opportunity scans', d => { const S = (window.IDK.scansOf || (() => []))(BY[d.t]); return S.length ? S.map(x => `<a href="#scan=${x.k}" class="tag">${esc(x.n)}</a>`).join(' ') : '<span class="xs mut">none</span>'; }], ['Business Quality', d => { const s = twoScores(BY[d.t])?.bq; return s ? `<b>${s.v}</b> <span class="xs mut">${scoreWord(s.v)}</span>` : '–'; }], ['Investment Attractiveness', d => { const s = twoScores(BY[d.t])?.ia; return s ? `<b>${s.v}</b> <span class="xs mut">${scoreWord(s.v)}</span>` : '–'; }], ['Verdict', d => pill(d.rt)], ['Overall score', d => `<b>${d.sc}</b>`], ['Risk level', d => { const [k, c] = riskOf(d.vol); return `<span class="${c}">${k}</span>`; }],
    ['Value score', d => d.fv ?? '–', 'fv'], ['Quality score', d => d.fq ?? '–', 'fq'], ['Growth score', d => d.fg ?? '–', 'fg'], ['Price-model score', d => d.ml ?? '–', 'ml'], ['Analyst score', d => d.an ?? '–', 'an'],
    ['Price', d => px(d.px, d.ccy)], ['1 month', d => `<span class="${cls(d.m1)}">${pc(d.m1)}</span>`, 'm1'], ['1 year', d => `<span class="${cls(d.y1)}">${pc(d.y1)}</span>`, 'y1'], ['Year to date', d => `<span class="${cls(d.ytd)}">${pc(d.ytd)}</span>`, 'ytd'],
    ['Market cap', d => big(d.mc, d.ccy)], ['P/E', d => num(d.pe, 1)], ['Forward P/E', d => num(d.fpe, 1)], ['Dividend yield', d => d.dy != null ? num(d.dy, 2) + '%' : '–', 'dy'],
    ['Return on equity', d => d.info?.returnOnEquity != null ? (d.info.returnOnEquity * 100).toFixed(0) + '%' : '–'], ['Profit margin', d => d.info?.profitMargins != null ? (d.info.profitMargins * 100).toFixed(1) + '%' : '–'],
    ['Revenue growth', d => d.info?.revenueGrowth != null ? pc(d.info.revenueGrowth * 100, 0) : '–'], ['Volatility', d => d.vol != null ? d.vol + '%' : '–'], ['Beta', d => num(d.beta, 2)],
    ['Volume vs normal', d => d.vr != null ? num(d.vr, 2) + 'x' : '–'], ['Analyst upside', d => d.up != null ? pc(d.up, 0) : '–', 'up'], ['Piotroski F-score', d => d.fs != null ? d.fs + '/9' : '–', 'fs'],
    ['Price/book', d => num(d.pb, 2)], ['Price/sales', d => num(d.ps, 2)], ['EV/EBITDA', d => num(d.evx, 1)],
    ['Model: chance to beat, 3M', d => d.calib ? (d.calib.beat_median * 100).toFixed(0) + '%' : '–'], ['Model: expected vs median, 3M', d => d.calib ? pc(d.calib.avg_excess * 100) : '–'],
    ['Model: chance to beat, 9M', d => d.lab?.['180'] ? (d.lab['180'].p_cal * 100).toFixed(0) + '%' : '–'],
    ['Middle of valuation models', d => { try { if (!window.VAL) return '–'; const I = VAL.inputs(d, D); if (!I.ok) return '–'; const L = VAL.ranges(d, D, I.inp, I.meta).list.filter(x => x.name !== 'Analyst targets'); const m = VAL.med(L.map(x => x.base)); return m ? `${px(m, d.ccy)} <span class="xs ${cls(m / d.px - 1)}">${pc((m / d.px - 1) * 100, 0)}</span>` : '–'; } catch { return '–'; } }],
    ['News tone', d => d.ns ?? '–', 'ns'], ['1-day VaR 95%', d => { const R = (d.ohlc || []).slice(-253).map(r => r[4]).filter(Boolean); if (R.length < 120) return '–'; const s = R.slice(1).map((c, i) => c / R[i] - 1).sort((x, y) => x - y); return (-s[Math.floor(s.length * .05)] * 100).toFixed(1) + '%'; }]];
  const V = ds.filter(Boolean);
  $('#ctab').innerHTML = `<table><thead><tr><th></th>${V.map((d, i) => `<th class="n" style="color:${colors[i]}"><a href="#s-${esc(d.t)}" style="color:inherit">${esc(d.n)}</a></th>`).join('')}</tr></thead><tbody>${rowsDef.map(([k, f, key]) => {
    const best = key ? Math.max(...V.map(d => d[key] ?? -1e9)) : null;
    return `<tr><td>${k}</td>${V.map(d => `<td class="n" style="${key && d[key] === best && V.length > 1 ? 'background:var(--brs);font-weight:700' : ''}">${f(d)}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
  const win = [...V].sort((a, b) => b.sc - a.sc)[0];
  const types = V.map(d => [d, typeOf(BY[d.t])]), allT = [...new Set(types.flatMap(x => x[1]))];
  const typeNote = `<div class="card" style="margin-bottom:10px"><h3>What type each one is</h3><ul style="margin:6px 0 0;padding-left:18px" class="sm">${types.map(([d, T]) => `<li><b>${esc(d.n)}</b>: ${T.length ? T.map(t => `${esc(t)} <span class="xs mut">(${esc(TYPED[t] || '')})</span>`).join(', ') : 'no clear style'}</li>`).join('')}</ul>${types.length > 1 && types.every(([, T]) => T.length) && !allT.some(t => types.every(([, T]) => T.includes(t))) ? '<p class="xs mut">These are different kinds of stock, so the comparison is partly about which style you want, not only which scores higher.</p>' : ''}</div>`;
  $('#cverdict').innerHTML = V.length < 2 ? '<p class="mut">Add another stock to get a head-to-head verdict.</p>' : typeNote + `<h2>Verdict: ${esc(win.n)} ${pill(win.rt)}</h2>
   ${V.filter(d => d !== win).map(d => { const w = whyNot(BY[win.t], BY[d.t]); return `<p><b>${esc(win.n)} over ${esc(d.n)}</b> (score ${win.sc} vs ${d.sc}): ${esc(w.join('; ') || 'slightly better across the board')}. ${(win.vol || 0) > (d.vol || 0) + 8 ? `But note ${esc(win.n)} is riskier (volatility ${win.vol}% vs ${d.vol}%).` : ''}</p>`; }).join('')}
   <div class="row"><button class="buy" data-ticket="${esc(win.t)}" data-side="BUY">Buy ${esc(win.n)}</button></div>`;
};

// ------------------------------------------------------------ NEWS
let NS = {topic: 'All', region: 'All'};
ROUTES.news = arg => {
  if (arg) NS.topic = arg;
  const B = D.brief || {};
  const topics = ['All', 'Fed & rates', 'Earnings', 'Tech & AI', 'Energy & commodities', 'Crypto', 'Singapore', 'Deals'];
  main.innerHTML = `<h1>News that moves your money</h1>
  <section class="card"><h2>Latest headlines <span class="live xs"><i class="dot"></i> live</span></h2><p class="sm mut" style="margin-top:-4px">Straight from CNBC, CNA, Yahoo Finance and Google News as they're published, with the companies they mention.</p><div class="grid g2e" id="livenews"><p class="xs mut">Loading the latest…</p></div></section>
  <div style="height:12px"></div>
  <section class="card"><h2>Top stories right now</h2><p class="sm mut" style="margin-top:-4px">Ranked by importance: market-moving topics, big companies, trusted sources. Duplicates removed.</p>
   <div class="grid g2e">${(D.newsTop.all || []).slice(0, 12).map(newsCard).join('') || '<div class="empty">Top stories appear after the next update.</div>'}</div></section>
  <div class="grid g2" style="margin-top:12px"><div class="col">
   <section class="card" id="n-feed"><div class="chips" id="ntop">${topics.map(k => `<button data-k="${esc(k)}" aria-pressed="${NS.topic === k}">${esc(k)}</button>`).join('')}</div>
    <div class="chips" id="nreg" style="margin-top:6px">${['All', 'US', 'Singapore', 'Global', 'Crypto', 'Asia'].map(k => `<button data-k="${k}" aria-pressed="${NS.region === k}">${k}</button>`).join('')}</div>
    <div id="nlist" style="margin-top:8px"></div></section>
  </div><div class="col">
   <section class="card"><h2>Today's highlights and what to do</h2>${(B.highlights || []).slice(0, 6).map(h => `<div class="li" style="align-items:start"><span><a class="nm" href="#s-${esc(h.t)}">${esc(h.n)}</a> <span class="m ${cls(h.d1)}">${pc(h.d1)}</span><div class="sub">${esc(h.do)}</div></span><span>${pill(h.rt)}</span></div>`).join('')}</section>
   <section class="card"><h2>Most mentioned companies</h2>${(B.buzz || []).map(b => `<a class="li" href="#s-${esc(b.t)}"><span><div class="nm">${esc(b.n)}</div><div class="sub">${b.count} stories · ${esc(b.do)}</div></span><span>${pill(b.rt)}</span></a>`).join('')}</section>
  </div></div>`;
  const run = () => {
    const it = D.news.filter(n => (NS.topic === 'All' || (n.topics || []).includes(NS.topic)) && (NS.region === 'All' || n.region === NS.region));
    $('#nlist').innerHTML = it.slice(0, 120).map(n => `<div class="li nli" style="align-items:start">${thumb(n)}<span style="flex:1;min-width:0"><a href="${url(n.url)}" target="_blank" rel="noopener" style="color:var(--ink);font-weight:600">${esc(n.title)}</a>
      <div class="sub">${esc(n.src)} · ${esc(ago(n.ts))}${(n.topics || []).length ? ' · ' + esc(n.topics.join(', ')) : ''}</div>
      ${(n.tickers || []).filter(t => BY[t]).length ? `<div class="row" style="margin-top:4px">${n.tickers.filter(t => BY[t]).map(t => `<a href="#s-${esc(t)}" class="tag" style="color:var(--ink)">${esc(BY[t].n)} ${pill(BY[t].rt)}</a>`).join('')}</div>` : ''}</span>
      <span class="xs ${n.sent > .2 ? 'up' : n.sent < -.2 ? 'dn' : 'mut'}">${n.sent > .2 ? 'positive' : n.sent < -.2 ? 'negative' : ''}</span></div>`).join('') || '<div class="empty">No stories for this filter.</div>';
  };
  $('#ntop').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; NS.topic = b.dataset.k; $$('#ntop button').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); };
  $('#nreg').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; NS.region = b.dataset.k; $$('#nreg button').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); };
  run();
  liveNewsInto($('#livenews'), 12);
};

// ------------------------------------------------------------ TRADE TICKET
function ticket(t, side = 'BUY', amt) {
  const r = BY[t]; if (!r) return;
  const P = ptype(), V = simValue(), held = SIM.pos[t], heldUsd = held ? held.sh * usdPx(t) : 0;
  amt = amt || (side === 'BUY' ? Math.round(V * P.cap / 100 / 1000) * 1000 : Math.round(heldUsd));
  const sheet = $('#sheet');
  const render = () => {
    const a = +$('#tamt')?.value || amt, sh = a / usdPx(t), w = (heldUsd + (side === 'BUY' ? a : -a)) / V * 100;
    const warn = [];
    if (side === 'BUY' && ['Sell', 'Strong Sell'].includes(r.rt)) warn.push(`The engine rates this ${r.rt}. Consider a higher-scoring stock.`);
    if (side === 'BUY' && w > P.cap) warn.push(`This would make it ${w.toFixed(0)}% of your portfolio, above the ${P.cap}% limit for a ${P.n.toLowerCase()} investor.`);
    if (side === 'BUY' && r.vol > P.vol) warn.push(`Volatility ${r.vol}% is above your comfort level (${P.vol}%).`);
    if (side === 'SELL' && ['Strong Buy', 'Buy'].includes(r.rt)) warn.push(`It is still rated ${r.rt}. Selling locks in today's price.`);
    $('#tinfo').innerHTML = `≈ ${num(sh * fx(r.ccy) * usdPx(t) / r.px, 2)} shares at ${px(r.px, r.ccy)} · fee ≈ ${usd(Math.max(1, a * .0005))} · position after: ${Math.max(0, w).toFixed(1)}% of portfolio`;
    $('#twarn').innerHTML = warn.map(x => `<p class="callout sm" style="border-color:var(--h)">${esc(x)}</p>`).join('');
  };
  sheet.innerHTML = `<div class="row between"><h2 style="margin:0">${side === 'BUY' ? 'Buy' : 'Sell'} ${esc(r.n)}</h2><button class="ghost" id="tclose" aria-label="Close">✕</button></div>
   <div class="row" style="margin:8px 0">${pill(r.rt)}<span class="m">${px(r.px, r.ccy)}</span><span class="${cls(r.d1)} m">${pc(r.d1, 2)}</span><span class="xs mut">score ${r.sc}</span></div>
   <div class="seg" id="tside"><button data-s="BUY" aria-pressed="${side === 'BUY'}">Buy</button><button data-s="SELL" aria-pressed="${side === 'SELL'}" ${held ? '' : 'disabled'}>Sell</button></div>
   <label class="xs mut" for="tamt" style="display:block;margin-top:10px">Amount in US$ (cash available ${usd(SIM.cash)}${held ? `, you hold ${usd(heldUsd)}` : ''})</label>
   <input id="tamt" class="m" type="number" min="0" step="1000" value="${amt}" style="width:100%">
   <div class="row" style="margin-top:6px">${(side === 'BUY' ? [10000, 25000, 50000, 100000] : [.25, .5, 1]).map(v => `<button class="ghost" data-q="${v}">${side === 'BUY' ? usd(v) : v === 1 ? 'All' : v * 100 + '%'}</button>`).join('')}</div>
   <p class="xs mut" id="tinfo"></p><div id="twarn"></div>
   <button id="tgo" class="${side === 'BUY' ? 'buy' : 'sell'}" style="width:100%;margin-top:8px">${side === 'BUY' ? 'Place buy order' : 'Place sell order'}</button>`;
  $('#modal').hidden = false; render();
  $('#tamt').oninput = render;
  sheet.onclick = e => { const q = e.target.closest('[data-q]'); if (q) { $('#tamt').value = side === 'BUY' ? q.dataset.q : Math.round(heldUsd * q.dataset.q); render(); } const s = e.target.closest('[data-s]'); if (s && !s.disabled) ticket(t, s.dataset.s); };
  $('#tclose').onclick = () => $('#modal').hidden = true;
  $('#tgo').onclick = () => { const a = +$('#tamt').value; if (!(a > 0)) return; if (trade(t, side, side === 'SELL' && a >= heldUsd - 1 ? heldUsd + 1 : a, 'Manual')) { $('#modal').hidden = true; snapshot(); toast(`${side === 'BUY' ? 'Bought' : 'Sold'} ${usd(a)} of ${r.n}`); if (location.hash.startsWith('#sim')) ROUTES.sim(); } };
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').hidden = true; });

// ------------------------------------------------------------ BEST IDEAS: where I'd put money now, with the evidence
function rowWhy(r) {
  const L = [], add = (d, w, t) => L.push({d, w, t});
  if (r.fv != null) { if (r.fv >= 70) add(1, r.fv, `Cheaper than ${r.fv}% of its sector${r.pe ? ` (P/E ${num(r.pe, 1)})` : ''}`); else if (r.fv <= 20) add(-1, 100 - r.fv, `Pricier than ${100 - r.fv}% of its sector${r.pe ? ` (P/E ${num(r.pe, 1)})` : ''}`); }
  if (r.fq != null && r.fq >= 70) add(1, r.fq, `More profitable and solid than ${r.fq}% of its sector`);
  if (r.fg != null && r.fg >= 70) add(1, r.fg, `Growing faster than ${r.fg}% of its sector`);
  if (r.ml != null) { if (r.ml >= 80) add(1, r.ml, `Price models rank its setup in the top ${Math.max(1, 100 - r.ml)}%`); else if (r.ml <= 20) add(-1, 100 - r.ml, 'Price models rank its setup near the bottom'); }
  if (r.up != null) { if (r.up >= 15 && (r.na || 0) >= 3) add(1, 60 + Math.min(r.up, 40), `${r.na} analysts see ${r.up.toFixed(0)}% upside`); else if (r.up < -5) add(-1, 60, `Already ${(-r.up).toFixed(0)}% above analysts' target`); }
  if (r.em != null && r.em >= 75) add(1, r.em, 'Last earnings beat forecasts');
  if (r.m3 != null && r.s200 && r.px > r.s200 && r.m3 > 8) add(1, 55 + Math.min(r.m3, 40), `Up ${r.m3.toFixed(0)}% in 3 months, above its 200-day average`);
  if (r.m3 != null && r.s200 && r.px < r.s200 && r.m3 < -10) add(-1, 70, `Down ${(-r.m3).toFixed(0)}% in 3 months, below its 200-day average`);
  if (r.dy != null && r.dy >= 3.5 && r.dy < 15) add(1, 50 + r.dy * 4, `Pays ${num(r.dy, 1)}% a year in dividends`);
  if (r.vol != null && r.vol <= 20) add(1, 60, `Calm stock: swings about ${r.vol}% a year`);
  if (r.rsi > 72) add(-1, 65, `RSI ${r.rsi}: has run hot, a pullback is likely`);
  if (r.vol != null && r.vol >= 50) add(-1, 60, `Very volatile: swings about ${r.vol}% a year`);
  if (r.fq != null && r.fq <= 25) add(-1, 100 - r.fq, `Weaker profits and balance sheet than ${100 - r.fq}% of its sector`);
  if (r.fg != null && r.fg <= 25) add(-1, 95 - r.fg, `Growing slower than ${100 - r.fg}% of its sector`);
  if (r.fs != null && r.fs <= 3) add(-1, 72, `Piotroski F-score ${r.fs}/9: financial health deteriorating`);
  if (r.em != null && r.em <= 25) add(-1, 68, 'Last earnings missed forecasts');
  if (r.an != null && r.an <= 25) add(-1, 62, 'Analysts are cutting ratings or targets');
  if (r.short != null && r.short >= 10) add(-1, 58 + Math.min(r.short, 30), `${num(r.short, 1)}% of shares sold short: many investors bet against it`);
  if (r.ns != null && r.ns <= -0.3) add(-1, 55, 'Recent news tone is negative');
  if (r.y1 != null && r.y1 <= -30) add(-1, 64, `Down ${(-r.y1).toFixed(0)}% over the past year`);
  return {pros: L.filter(x => x.d > 0).sort((a, b) => b.w - a.w), cons: L.filter(x => x.d < 0).sort((a, b) => b.w - a.w)};
}
// a plain-English case against a stock: what's wrong, how weak it ranks, and what to do
function avoidSummary(r) {
  const W = rowWhy(r), cons = W.cons.slice(0, 3).map(x => x.t), e = expEx(r), pct = r.sc != null ? Math.max(1, Math.round(100 - r.sc)) : null;
  const what = cons.length ? cons.join('; ') : 'weak scores across value, quality, growth and trend';
  const good = W.pros[0] ? ` On the plus side: ${W.pros[0].t.charAt(0).toLowerCase() + W.pros[0].t.slice(1)}.` : '';
  return `${what}. Score ${r.sc ?? '–'}/100${pct ? `, in the weaker part of ${REG[r.r] || 'its market'}` : ''}; similar setups lagged the market by about ${pc(Math.abs(Math.min(e ?? 0, -0.1)), 1).replace('+', '')} over 3 months in testing.${good} If you own it, consider trimming; if not, wait until the rating improves.`;
}
const expEx = r => { let e = (r.sc - 50) * 0.12; const cal = (D.model?.calibration || [])[Math.min(9, Math.floor((r.ml ?? 50) / 10))]; if (cal) e = e * 0.5 + cal.avg_excess * 100 * 0.5; return r.rt.includes('Buy') ? Math.max(e, 0.5) : r.rt.includes('Sell') ? Math.min(e, -0.5) : e; };
function avoidCard(r) {
  return `<div class="idea"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><a href="#s-${esc(r.t)}" style="min-width:0;display:flex;gap:10px;align-items:center">${logo(r.n, r.web, 36, r.t)}<span style="min-width:0"><div class="nm">${esc(r.n)}</div><div class="xs mut">${esc(r.t)} · ${esc(REG[r.r])} · ${esc(r.sec || '')}</div></span></a><div class="r">${pill(r.rt)}<div class="xs mut">score ${r.sc}</div></div></div>
   <div class="row" style="gap:14px;margin:6px 0"><span class="m">${px(r.px, r.ccy)}</span><span class="xs">1Y <b class="${cls(r.y1)}">${pc(r.y1)}</b></span><span class="xs">3M <b class="${cls(r.m3)}">${pc(r.m3)}</b></span></div>
   <p class="sm" style="margin:0"><b class="dn">Why avoid:</b> ${esc(avoidSummary(r))}</p>
   <div class="row" style="gap:6px;margin-top:6px"><a href="#s-${esc(r.t)}"><button class="ghost" style="min-height:32px">Full analysis</button></a>${SIM.pos[r.t] ? `<button class="sell" data-ticket="${esc(r.t)}" data-side="SELL" style="min-height:32px">Sell</button>` : ''}</div></div>`;
}
function ideaCard(r, why) {
  const W = rowWhy(r), e = expEx(r);
  return `<div class="idea"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><a href="#s-${esc(r.t)}" style="min-width:0;display:flex;gap:10px;align-items:center">${logo(r.n, r.web, 36, r.t)}<span style="min-width:0"><div class="nm">${esc(r.n)}</div><div class="xs mut">${esc(r.t)} · ${esc(REG[r.r])} · ${esc(isFund(r) ? (r.cat || r.cls) : r.sec || '')}</div></span></a><div class="r">${pill(r.rt)}<div class="xs mut">score ${r.sc}</div></div></div>
   <div class="row" style="gap:14px;margin:6px 0"><span class="m">${px(r.px, r.ccy)}</span><span class="xs">Expected vs market, 3M: <b class="${cls(e)}">${pc(e, 1)}</b></span>${r.dy && r.dy < 15 ? `<span class="xs">Yield <b>${num(r.dy, 1)}%</b></span>` : ''}</div>
   ${why ? `<p class="sm" style="margin:0 0 4px"><b>${esc(why)}</b></p>` : ''}
   <ul class="ilist">${W.pros.slice(0, 3).map(x => `<li><span class="up">✓</span> ${esc(x.t)}</li>`).join('')}${W.cons.slice(0, 1).map(x => `<li><span class="dn">!</span> ${esc(x.t)}</li>`).join('')}</ul>
   <div class="row" style="gap:6px"><a href="#s-${esc(r.t)}"><button class="ghost" style="min-height:32px">Full analysis</button></a><button class="buy" data-ticket="${esc(r.t)}" data-side="BUY" style="min-height:32px">Buy</button></div></div>`;
}
ROUTES.ideas = () => { location.replace('#home=ideas' + (location.hash.split('@')[1] ? '@' + location.hash.split('@')[1] : '')); };
function ideasRender(main) {
  const S = D.scr.filter(r => r.px && (r.dv || 0) > 1e6 && !avoided(r)), buy = r => ['Strong Buy', 'Buy'].includes(r.rt), nAv = D.scr.filter(avoided).length;
  const div = (L, n, perSec = 2, perMk = 99) => L.filter((r, i, arr) => arr.slice(0, i).filter(x => x.sec === r.sec).length < perSec && arr.slice(0, i).filter(x => x.r === r.r).length < perMk).slice(0, n);
  const top = div(S.filter(r => buy(r) && r.cls !== 'Fund').sort((a, b) => b.sc - a.sc || (b.ml || 0) - (a.ml || 0)), 10, 2, 4);
  const Y = D.model?.yearly || [], beat = Y.filter(y => y.top > y.all).length, cal = D.model?.calibration || [], c10 = cal[cal.length - 1], c1 = cal[0];
  const groups = [
    ['Income: dependable dividends', 'Yield of 3.5%+ from businesses with solid finances, rated Buy.', div(S.filter(r => buy(r) && r.dy >= 3.5 && r.dy < 15 && (r.fq ?? 50) >= 55).sort((a, b) => b.sc + b.dy * 2 - a.sc - a.dy * 2), 6), 'Dividend payers with strong balance sheets have historically fallen less in downturns.'],
    ['Value: cheap and solid', 'Cheaper than most of their sector, yet more profitable than most.', div(S.filter(r => buy(r) && (r.fv ?? 0) >= 70 && (r.fq ?? 0) >= 60).sort((a, b) => b.fv + b.fq - a.fv - a.fq), 6), 'The value + quality combination (Fama-French, Asness) has outperformed over long periods.'],
    ['Momentum: winners still rated Buy', 'Strong 3-month trend, above the 200-day average, not overheated.', div(S.filter(r => buy(r) && r.m3 > 10 && r.px > (r.s200 || Infinity) * 0 && r.px > (r.s200 || 0) && (r.rsi || 50) < 72).sort((a, b) => b.m3 - a.m3), 6), 'Momentum (Jegadeesh & Titman) is one of the most persistent effects in markets, over 3-12 months.'],
    ['Safest: calm quality', 'Lowest swings among Buy-rated stocks with solid finances.', div(S.filter(r => buy(r) && r.vol != null && r.vol <= 22 && (r.fq ?? 50) >= 55).sort((a, b) => a.vol - b.vol), 6), 'Low-volatility stocks have delivered better returns for the risk taken (the low-vol anomaly).'],
    ['ETFs to build around', 'Highest-scoring ETFs: trend, timing, income and low fees.', S.filter(r => r.cls === 'ETF' && buy(r)).sort((a, b) => b.sc - a.sc).slice(0, 6), 'Low-cost index funds are the most reliable core holding for most investors.']];
  const avoid = S.filter(r => r.rt === 'Strong Sell' && r.cls === 'Stock' && (r.dv || 0) > 2e7).sort((a, b) => a.sc - b.sc).slice(0, 6);
  main.innerHTML = `<h2 class="ptitle">Best ideas right now</h2>
  <p class="mut" style="margin-top:-4px">Where I'd put money today across every market I cover, each with the evidence behind it. Practice them in your simulator before using real money.${nAv ? ` <span class="avtag">filtered</span> Leaving out ${nAv.toLocaleString('en-US')} stocks on <a href="#me">your avoid list</a>.` : ''}</p>
  <section class="card"><h2>Why trust these picks</h2>
   <div class="kv"><div><div class="k">Top-ranked stocks beat the market</div><div class="val">${Y.length ? `${beat} of ${Y.length} years` : '–'}</div></div>
    ${c10 && c1 ? `<div><div class="k">Best 10% vs worst 10%: beat the median</div><div class="val">${(c10.beat_median * 100).toFixed(0)}% vs ${(c1.beat_median * 100).toFixed(0)}%</div></div>` : ''}
    <div><div class="k">History tested</div><div class="val">${esc((D.model?.period || []).map(x => x.slice(0, 4)).join('–'))}</div></div>
    <div><div class="k">Methods combined</div><div class="val">6 families</div></div></div>
   <p class="sm" style="margin:8px 0 0">Each score blends company fundamentals (value, profitability, growth, Piotroski F-score), 13 forecasting models (now reading company fundamentals as well as prices) tested walk-forward on 20 years of survivorship-free data, analyst revisions, earnings surprises, price stability and FinBERT news tone. No method is right every time: in testing the top-ranked group beat the market in most years, not all. Spread your money across several ideas. <a href="#help=j-ev">See all the evidence →</a></p></section>
  <section class="card" style="margin-top:12px" id="i-top"><h2>Top 10 across all markets</h2><p class="sm mut" style="margin-top:-6px">Highest overall scores, max 2 per sector and 4 per market, liquid names only.</p><div class="ideas">${top.map((r, i) => ideaCard(r, `#${i + 1} overall`)).join('')}</div></section>
  ${Object.keys(REG).map(k => { const L = div(S.filter(r => r.r === k && buy(r) && r.cls !== 'Fund').sort((a, b) => b.sc - a.sc), 3); return L.length ? `<section class="card" style="margin-top:12px" id="i-${k}"><h2>Best in ${esc(REG[k])}</h2><div class="ideas">${L.map(r => ideaCard(r)).join('')}</div><p class="xs" style="margin:6px 0 0"><a href="#mk=${k}">Everything in ${esc(REG[k])} →</a></p></section>` : ''; }).join('')}
  ${groups.map((g, i) => [...g, i]).filter(g => g[2].length).map(([h, sub, L, ev, gi]) => `<section class="card" style="margin-top:12px" id="i-g${gi}"><h2>${esc(h)}</h2><p class="sm mut" style="margin-top:-6px">${esc(sub)} <i>${esc(ev)}</i></p><div class="ideas">${L.map(r => ideaCard(r)).join('')}</div></section>`).join('')}
  `;
};
// ------------------------------------------------------------ SIMULATOR: two accounts
function posRows(S) {
  return Object.entries(S.pos).map(([t, p]) => { const r = BY[t], up = usdPx(t) || 0, val = p.sh * up, f = r ? fx(r.ccy) : 1;
    const since = (S.orders.slice().reverse().find(o => o.t === t && o.side === 'BUY') || {}).d, pnl = val - p.cost;
    let day = r ? val - val / (1 + (r.d1 || 0) / 100) : 0;            // today's move on what you hold
    if (since && since >= D.meta.asof) day = pnl;                      // bought since the last close: today's gain is everything since you bought
    return {t, r, sh: p.sh, avg: p.cost / p.sh * f, val, cost: p.cost, pnl, pnlp: (val / p.cost - 1) * 100, day, since}; })
    .sort((a, b) => b.val - a.val);
}
function holdingsHTML(S, V, manual) {
  const pos = posRows(S), P = ptype();
  if (!pos.length) return `<div class="empty">${manual ? 'No holdings yet. Open any stock and tap <b>Buy</b>, or use <b>Get ideas</b> below.' : 'The engine hasn’t bought anything yet. It invests on its next rebalance.'}</div>`;
  const cashW = S.cash / V * 100;
  const cards = `<div class="hcards">${pos.map(p => { const w = p.val / V * 100, r = p.r || {}, act = !p.r ? 'Sell' : ['Sell', 'Strong Sell'].includes(r.rt) ? 'Sell' : w > P.cap * 1.5 ? 'Trim' : (r.rt || '').includes('Buy') ? 'Hold / add' : 'Hold';
    return `<div class="hcard"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><a href="#s-${esc(p.t)}" style="min-width:0;display:flex;gap:10px;align-items:center">${logo(r.n || p.t, r.web, 34, p.t)}<span style="min-width:0"><div class="nm">${esc(r.n || p.t)}</div><div class="xs mut">${esc(p.t)} · ${esc(REG[r.r] || '')}</div></span></a><div class="r"><b class="m">${usd(p.val)}</b><div class="xs m ${cls(p.pnl)}">${p.pnl >= 0 ? '+' : ''}${usd(p.pnl)} (${pc(p.pnlp)})</div></div></div>
     <div class="xs mut" style="margin:4px 0">${num(p.sh, p.sh < 10 ? 3 : 0)} shares · bought at ${px(p.avg, r.ccy)} · now ${px(r.px, r.ccy)} · today <span class="${cls(r.d1)}">${pc(r.d1, 2)}</span></div>
     <div class="row between" style="flex-wrap:nowrap;gap:8px"><div style="flex:1"><div class="wbar"><i style="width:${Math.min(100, w * 3)}%"></i></div><div class="xs">${w.toFixed(1)}% of account</div></div>${pill(r.rt)}<span class="xs ${act === 'Sell' || act === 'Trim' ? 'dn' : 'mut'}">${act}</span>${manual ? `<button class="ghost" data-ticket="${esc(p.t)}" data-side="SELL" style="min-height:32px">Sell</button>` : ''}</div></div>`; }).join('')}
    <div class="hcard"><div class="row between"><b>Cash</b><b class="m">${usd(S.cash)}</b></div><div class="xs mut">${cashW.toFixed(1)}% of account, ready to invest</div></div></div>`;
  return cards + `<div class="scroll htable"><table class="hold"><thead><tr><th>Holding</th><th class="n">Shares</th><th class="n hs">Avg cost</th><th class="n">Price</th><th class="n">Value</th><th>Weight</th><th class="n">Gain / loss</th><th class="n hs">Today</th><th>Verdict now</th>${manual ? '<th></th>' : ''}</tr></thead><tbody>
   ${pos.map(p => { const w = p.val / V * 100, r = p.r || {}, act = !p.r ? 'Sell' : ['Sell', 'Strong Sell'].includes(r.rt) ? 'Sell' : w > P.cap * 1.5 ? 'Trim' : (r.rt || '').includes('Buy') ? 'Hold / add' : 'Hold';
     return `<tr><td><div style="display:flex;gap:10px;align-items:center">${logo(r.n || p.t, r.web, 32, p.t)}<div style="min-width:0"><a href="#s-${esc(p.t)}"><b>${esc(r.n || p.t)}</b></a><div class="xs mut">${esc(p.t)} · ${esc(REG[r.r] || '')} · ${esc(isFund(r) ? (r.cat || r.cls) : (r.sec || ''))}${p.since ? ` · since ${esc(p.since)}` : ''}</div></div>${r.sp ? `<span class="hs" style="margin-left:auto">${Charts.spark(r.sp.slice(-60), 80, 26)}</span>` : ''}</div></td>
      <td class="n">${num(p.sh, p.sh < 10 ? 3 : 0)}</td><td class="n hs">${px(p.avg, r.ccy)}</td><td class="n">${px(r.px, r.ccy)}</td><td class="n"><b>${usd(p.val)}</b></td>
      <td><div class="wbar"><i style="width:${Math.min(100, w * 3)}%"></i></div><div class="xs">${w.toFixed(1)}%</div></td>
      <td class="n ${cls(p.pnl)}"><b>${p.pnl >= 0 ? '+' : ''}${usd(p.pnl)}</b><div class="xs">${pc(p.pnlp)}</div></td><td class="n hs ${cls(r.d1)}">${pc(r.d1, 2)}</td>
      <td>${pill(r.rt)}<div class="xs ${act === 'Sell' || act === 'Trim' ? 'dn' : 'mut'}">${act}</div></td>${manual ? `<td><button class="ghost" data-ticket="${esc(p.t)}" data-side="SELL" style="min-height:34px">Sell</button></td>` : ''}</tr>`; }).join('')}
   <tr class="cashrow"><td><b>Cash</b><div class="xs mut">Ready to invest</div></td><td></td><td class="hs"></td><td></td><td class="n"><b>${usd(S.cash)}</b></td><td><div class="wbar"><i style="width:${Math.min(100, cashW * 3)}%;background:var(--mut)"></i></div><div class="xs">${cashW.toFixed(1)}%</div></td><td></td><td class="hs"></td><td></td>${manual ? '<td></td>' : ''}</tr>
   </tbody></table></div>`;
}
function mixHTML(S, V) {
  const pos = posRows(S); if (!pos.length) return '';
  const by = f => { const m = {}; pos.forEach(p => { const k = f(p) || 'Other'; m[k] = (m[k] || 0) + p.val; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const bars = L => L.map(([k, v]) => `<div class="mixrow"><span>${esc(k)}</span><div class="wbar"><i style="width:${v / V * 100}%"></i></div><span class="m xs">${(v / V * 100).toFixed(1)}%</span></div>`).join('');
  return `<div class="grid g2" style="gap:14px"><div><h3>By market</h3>${bars(by(p => REG[p.r?.r]))}</div><div><h3>By sector</h3>${bars(by(p => isFund(p.r || {}) ? 'Funds & ETFs' : p.r?.sec).slice(0, 8))}</div></div>`;
}
ROUTES.sim = arg => {
  const signed = window.ACCT?.stage === 'in';
  if (arg === 'auto' && !signed) {
    main.innerHTML = `<h1>Simulator</h1><div class="seg" style="margin:0 0 12px"><a href="#sim"><button aria-pressed="false">My portfolio</button></a><a href="#sim=auto"><button aria-pressed="true">My autopilot</button></a></div>
     <section class="card" id="a-rules" style="max-width:640px"><h2>Your own autopilot</h2><p>Sign in to get a second US$1,000,000 practice account that trades itself by <b>your</b> rules: investing style, markets, how many holdings, minimum score, cash buffer, max per stock, stop-loss, take-profit, how often it rebalances, and everything on your avoid list.</p>
     <p class="sm mut">Each person's autopilot is separate and saved to their account. You can still trade "My portfolio" as a guest.</p><a href="#account"><button class="pri">Sign in or create an account</button></a></section>`;
    return;
  }
  const k = arg === 'auto' ? 'auto' : 'me'; snapshot(); useSim(k);
  const S = SIM, V = simValue(), st = S.start || {v: 1e6}, ret = (V / st.v - 1) * 100, A = S.auto, P = ptype();
  const spx = D.mk.board.find(b => b.t === '^GSPC'), sret = st.spx && spx ? (spx.px / st.spx - 1) * 100 : null;
  const pos = posRows(S), day = pos.reduce((s, x) => s + x.day, 0), inv = pos.reduce((s, x) => s + x.val, 0), upl = pos.reduce((s, x) => s + x.pnl, 0);
  const other = SIMS[k === 'me' ? 'auto' : 'me'], oV = (() => { const k0 = SIMK; useSim(k === 'me' ? 'auto' : 'me'); const v = simValue(); useSim(k0); return v; })();
  const lastRun = S.orders.filter(o => o.d === S.lastAuto);
  main.innerHTML = `<h1>Simulator</h1>
  <div class="seg" style="margin:0 0 12px"><a href="#sim"><button aria-pressed="${k === 'me'}">My portfolio · ${usd(k === 'me' ? V : oV)}</button></a><a href="#sim=auto"><button aria-pressed="${k === 'auto'}">My autopilot${signed ? ' · ' + usd(k === 'auto' ? V : oV) : ''}</button></a></div>
  <p class="sm mut" style="margin-top:-4px">${k === 'me' ? 'Your own US$1,000,000 practice account. Nothing happens here unless you place the trade.' : 'A separate US$1,000,000 account that trades itself by the rules you set below, so you can compare it with your own trading.'} Prices are live while markets are open (last price when closed); orders fill at that price with a 0.05% fee.</p>
  <section class="card"><div class="row between" style="align-items:flex-start"><div><div class="xs mut">Account value</div><div class="big">${usd(V)}</div><div class="m ${cls(ret)}">${pc(ret, 2)} since ${esc(st.d || 'start')} · today ${day >= 0 ? '+' : ''}${usd(day)}</div></div>
    <div class="kv" style="min-width:min(100%,420px);grid-template-columns:repeat(4,minmax(0,1fr))"><div><div class="k">Unrealised gain</div><div class="val ${cls(upl)}">${Math.abs(upl) < 0.5 ? (pos.length ? '<span class="mut" style="font-size:13px">Flat so far</span>' : '<span class="mut" style="font-size:13px">No holdings</span>') : (upl > 0 ? '+' : '-') + usd(Math.abs(upl))}</div></div><div><div class="k">Realised gain</div><div class="val ${cls(S.realised || 0)}">${Math.abs(S.realised || 0) < 0.5 ? '<span class="mut" style="font-size:13px">Nothing sold yet</span>' : ((S.realised > 0 ? '+' : '-') + usd(Math.abs(S.realised)))}</div></div><div><div class="k">Invested</div><div class="val">${usd(inv)}</div></div><div><div class="k">Cash</div><div class="val">${usd(S.cash)}</div></div><div><div class="k">Holdings</div><div class="val">${pos.length}</div></div>${sret != null && st.d !== D.meta.asof ? `<div><div class="k">S&amp;P 500 same period</div><div class="val ${cls(sret)}">${pc(sret, 2)}</div></div>` : ''}</div></div>
   <p class="xs mut" style="margin:8px 0 0"><b>Unrealised</b> is the paper gain on what's still held. <b>Realised</b> is profit or loss locked in by selling. Trading fees so far: ${usd(S.orders.reduce((s, o) => s + Math.max(1, (o.usd || 0) * 0.0005), 0))}.${S.start && S.start.d >= D.meta.asof ? ' This account is new: gains and losses move with live prices while markets are open.' : ''}</p>
   <div class="fig sm" id="eq" style="height:170px;margin-top:10px"></div></section>
  <section class="card" style="margin-top:12px"><h2>${k === 'me' ? 'What I hold' : 'What my autopilot holds'} (${pos.length})</h2>${holdingsHTML(S, V, k === 'me')}${mixHTML(S, V)}</section>
  ${pos.length ? `<section class="card" style="margin-top:12px"><h2>What to do with each holding</h2><div id="simrev"></div></section>` : ''}
  ${Object.keys(S.opts || {}).length ? `<section class="card" style="margin-top:12px"><h2>Options positions</h2><div class="scroll"><table><thead><tr><th>Contract</th><th class="n">Qty</th><th class="n">Value</th><th class="n">Gain / loss</th><th class="n hs">Days left</th><th></th></tr></thead><tbody>${Object.entries(S.opts).map(([id, o]) => { const v = optMark(o) * 100 * o.qty, pl = v - o.cost, dl = Math.round(yrs(o.exp) * 365);
    return `<tr><td><a href="#s-${esc(o.t)}"><b>${esc(o.t)} ${o.K} ${o.type === 'C' ? 'call' : 'put'}</b></a><div class="xs mut">exp ${esc(o.exp)} · stock ${px(BY[o.t]?.px, BY[o.t]?.ccy)}</div></td><td class="n">${o.qty}</td><td class="n">${usd(v)}</td><td class="n ${cls(pl)}">${usd(pl)}<div class="xs">${pc((v / o.cost - 1) * 100)}</div></td><td class="n hs">${dl}</td><td><button class="ghost" data-closeopt="${esc(id)}" style="min-height:36px">Close</button></td></tr>`; }).join('')}</tbody></table></div><p class="xs mut">Valued daily with Black-Scholes at the implied volatility you paid. Contracts settle automatically at expiry.</p></section>` : ''}
  <div class="grid g2" style="margin-top:12px"><div class="col">
  ${k === 'me' ? `<section class="card"><h2>Get ideas</h2><p class="sm mut" style="margin-top:-4px">Pick markets and an amount; tick what you want and place the orders yourself.</p>
    <div class="chips" id="imk">${Object.keys(REG).map(m => `<button data-k="${m}" aria-pressed="${P.markets.includes(m)}">${esc(REG[m])}</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><label class="xs mut">Ideas <select id="icount">${[3, 5, 8, 10, 15].map(n => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
     <label class="xs mut">US$ each <input id="ieach" class="m" type="number" step="5000" value="${Math.round(V * P.cap / 100 / 5000) * 5000}" style="width:9em"></label></div>
    <div id="ilist" style="margin-top:8px"></div><button class="buy" id="iplace" style="width:100%;margin-top:8px">Place ticked orders</button></section>`
  : (() => { const C = autoCfg(A), sel = (id, opts, v) => `<select id="${id}">${opts.map(([x, l]) => `<option value="${x}" ${String(v) === String(x) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<section class="card" id="a-rules"><h2>My autopilot rules</h2>
    <p class="sm" style="margin-top:-4px">${C.on ? '<span class="up">● On</span>' : '<span class="dn">● Paused</span>'} · Every ${C.freq === 1 ? 'day' : C.freq === 7 ? 'week' : 'month'} it sells anything rated Sell or on your avoid list, then buys the ${C.n} best ${esc(STYLES[C.style][0].split(':')[0].toLowerCase())} picks${C.minSc ? ` scoring ${C.minSc}+` : ''} in ${esc(C.markets.map(m => REG[m]).join(', ') || 'no markets')}, max ${C.perSec} per sector${C.stop ? `, with a ${C.stop}% stop-loss` : ''}${C.take ? ` and ${C.take}% take-profit` : ''}.</p>
    <div class="aform autoform">
     <label>Investing style${sel('a_style', Object.entries(STYLES).map(([x, v]) => [x, v[0]]), C.style)}</label>
     <label>Markets<div class="chips" id="amk">${Object.keys(REG).map(m => `<button type="button" data-k="${m}" aria-pressed="${C.markets.includes(m)}">${esc(REG[m])}</button>`).join('')}</div></label>
     <div class="grid g2e" style="gap:10px">
      <label>Number of holdings${sel('a_n', [5, 8, 10, 12, 15, 20, 25, 30].map(x => [x, x]), C.n)}</label>
      <label>Rebalance${sel('a_freq', [[1, 'Daily'], [7, 'Weekly'], [14, 'Every 2 weeks'], [30, 'Monthly']], C.freq)}</label>
      <label>Minimum score${sel('a_min', [0, 50, 55, 60, 65, 70, 75, 80].map(x => [x, x ? x + '+' : 'Any']), C.minSc)}</label>
      <label>Max per sector${sel('a_sec', [1, 2, 3, 4, 99].map(x => [x, x === 99 ? 'No limit' : x]), C.perSec)}</label>
      <label>Max per stock${sel('a_cap', [5, 8, 10, 15, 20, 30].map(x => [x, x + '% of account']), C.cap)}</label>
      <label>Keep in cash${sel('a_cash', [0, 3, 5, 10, 20, 30, 50].map(x => [x, x + '%']), C.cash)}</label>
      <label>Stop-loss${sel('a_stop', [0, 5, 8, 10, 15, 20, 25].map(x => [x, x ? 'Sell at -' + x + '%' : 'Off']), C.stop)}</label>
      <label>Take profit${sel('a_take', [0, 10, 15, 20, 30, 50, 100].map(x => [x, x ? 'Sell at +' + x + '%' : 'Off']), C.take)}</label>
      <label>Position sizes${sel('a_w', [['equal', 'Equal amounts'], ['score', 'More in higher scores']], C.weight)}</label>
      <label>Only liquid stocks${sel('a_liq', [[0, 'Any'], [5e5, 'US$0.5M+ a day'], [2e6, 'US$2M+ a day'], [1e7, 'US$10M+ a day'], [5e7, 'US$50M+ a day']], C.liq)}</label>
     </div>
     <label class="row" style="gap:8px;font-weight:400"><input type="checkbox" id="a_funds" ${C.funds ? 'checked' : ''} style="width:auto">Include ETFs and funds</label>
     <label class="row" style="gap:8px;font-weight:400"><input type="checkbox" id="a_buy" ${C.buyOnly ? 'checked' : ''} style="width:auto">Only buy stocks rated Buy or Strong Buy</label>
     <p class="xs mut" style="margin:0">Your avoid list (${(() => { const v = AV(); const n = v.t.length + v.sec.length + v.mk.length + v.th.length; return n ? n + ' rules' : 'empty'; })()}) always applies. <a href="#me">Edit it</a>.</p>
    </div>
    <div class="row" style="gap:6px;margin-top:10px"><button class="pri" id="asave">Save rules</button><button class="ghost" id="arun">Save and rebalance now</button><button class="ghost" id="aonoff">${C.on ? 'Pause autopilot' : 'Turn autopilot on'}</button></div>
    <p class="xs mut">Last rebalance: ${esc(S.lastAuto || 'not yet')}${lastRun.length ? ` · ${lastRun.length} orders` : ''}. Preview with these rules: ${enginePicks(C).slice(0, 6).map(r => esc(r.t)).join(', ') || 'nothing qualifies, loosen a rule'}${enginePicks(C).length > 6 ? '…' : ''}</p></section>`; })()}
  </div><div class="col">
   <section class="card"><h2>${k === 'me' ? 'My orders' : 'Engine’s orders'}</h2>${S.orders.slice(0, 40).map(o => `<div class="li"><span><div class="nm"><span class="${o.side === 'BUY' ? 'sbuy' : 'ssell'}">${o.side}</span> ${esc(BY[o.t]?.n || o.t)}</div><div class="sub">${esc(o.d)} · ${px(o.px, o.ccy)} · rated ${esc(o.rt)}${o.note ? ' · ' + esc(o.note) : ''}</div></span><span class="m r">${usd(o.usd)}</span></div>`).join('') || '<div class="empty">No orders yet.</div>'}
    <button class="ghost" id="reset" style="margin-top:8px">Reset this account to US$1M</button></section>
  </div></div>`;
  const series = [{name: k === 'me' ? 'My portfolio' : 'Autopilot', color: 'var(--br)', bold: true, pts: S.hist.map(h => [h.d, h.v])}, {name: k === 'me' ? 'Autopilot' : 'My portfolio', color: '#61a8ff', pts: other.hist.map(h => [h.d, h.v])}];
  if (pos.length && window.IDK.reviewHoldings) window.IDK.reviewHoldings(pos.map(p => ({t: p.t, w: p.val / V, pnlp: p.pnlp})), $('#simrev'), ptype().cap || 15);
  if (S.hist.length > 1 || other.hist.length > 1) Charts.compare($('#eq'), series, {label: 'Account value'}); else $('#eq').outerHTML = '<p class="xs mut">The value chart starts after the next daily update.</p>';
  if (k === 'me') {
    const ideaMk = () => $$('#imk button').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.k);
    const ideas = () => { const L = myPicks(ideaMk(), +$('#icount').value, Object.keys(SIM.pos)), each = +$('#ieach').value;
      $('#ilist').innerHTML = L.map(r => `<label class="li" style="cursor:pointer"><span class="row" style="flex-wrap:nowrap"><input type="checkbox" checked data-t="${esc(r.t)}" style="min-height:0;width:20px;height:20px"><span><div class="nm">${esc(r.n)}</div><div class="sub">${esc(REG[r.r])} · score ${r.sc} · ${esc(r.tags.slice(0, 2).join(', '))}</div></span></span><span class="r">${pill(r.rt)}<div class="xs m">${usd(each)}</div></span></label>`).join('') || '<div class="empty">No Buy-rated stocks match your profile in these markets.</div>'; };
    ideas();
    $('#imk').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); ideas(); };
    $('#icount').onchange = ideas; $('#ieach').oninput = () => $$('#ilist .xs.m').forEach(x => x.textContent = usd(+$('#ieach').value));
    $('#iplace').onclick = () => { useSim('me'); const each = +$('#ieach').value, ts = $$('#ilist input:checked').map(x => x.dataset.t); let n = 0; ts.forEach(t => { if (trade(t, 'BUY', each, 'From ideas')) n++; }); snapshot(); toast(`Placed ${n} buy orders`); ROUTES.sim(); };
  } else {
    $('#amk').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
    const read = () => { useSim('auto'); const v = id => $('#' + id).value;
      SIM.auto = {...autoCfg(SIM.auto), markets: $$('#amk button').filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.k), style: v('a_style'), n: +v('a_n'), freq: +v('a_freq'), minSc: +v('a_min'),
        perSec: +v('a_sec'), cap: +v('a_cap'), cash: +v('a_cash'), stop: +v('a_stop'), take: +v('a_take'), weight: v('a_w'), liq: +v('a_liq'), funds: $('#a_funds').checked, buyOnly: $('#a_buy').checked};
      saveSim(); useSim('me'); };
    $('#asave').onclick = () => { read(); toast('Autopilot rules saved. They apply at the next rebalance.'); ROUTES.sim('auto'); };
    $('#arun').onclick = () => { read(); const log = autopilot(true); snapshot(); toast(log?.length ? `Rebalanced: ${log.length} orders` : 'Already on target'); ROUTES.sim('auto'); };
    $('#aonoff').onclick = () => { useSim('auto'); SIM.auto = {...autoCfg(SIM.auto), on: !autoCfg(SIM.auto).on}; saveSim(); useSim('me'); toast(SIMS.auto.auto.on ? 'Autopilot on' : 'Autopilot paused'); ROUTES.sim('auto'); };
  }
  $('#reset').onclick = () => { if ($('#reset').dataset.c) { SIMS[k] = SIM0(k === 'auto'); useSim(k); saveSim(); snapshot(); if (k === 'auto') autopilot(true); useSim('me'); ROUTES.sim(k); } else { $('#reset').dataset.c = 1; $('#reset').textContent = 'Tap again to confirm reset'; } };
  useSim('me');
};

// ------------------------------------------------------------ ENGINE LAB
ROUTES.lab = () => {
  const M = D.model || {}, mt = M.metrics || {}, ens = mt.Ensemble || {};
  const names = Object.keys(mt).filter(k => k !== 'Ensemble');
  const rowsM = [...names, 'Ensemble'].map(k => ({k, ...mt[k], ...(M.models?.[k] || {family: 'Blend', desc: 'Weighted blend of the models that proved useful out of sample.'})}));
  const pat = Object.entries(M.patterns || {}).sort((a, b) => (b[1].t10 || 0) - (a[1].t10 || 0));
  main.innerHTML = `<h1>How the engine works, and how good it is</h1>
  <section class="card"><p style="margin-top:0">Every stock gets a 0-100 score and a verdict, from Strong Buy to Strong Sell, relative to other stocks in its own market. The score blends:</p>
   <ul><li><b>Fundamentals (45%)</b>: value (P/E, cash-flow yield, book value, EBIT/EV), quality (return on equity, gross profitability, margins, debt, Piotroski F-score) and growth, each ranked within its sector. These are the factors with the longest academic track record: Fama-French value, Novy-Marx gross profitability, Asness quality-minus-junk, Greenblatt's magic formula.</li>
   <li><b>Price models (25%)</b>: 11 machine-learning models trained on ${esc(String(M.n_rows?.toLocaleString?.() || ''))} stock-weeks of survivorship-bias-free S&amp;P 500 history (${esc((M.period || []).join(' to '))}), predicting which stocks beat the median over the next ${esc(M.horizon || '3 months')}.</li>
   <li><b>Analysts (15%)</b>: consensus rating and target-price upside.</li><li><b>Stability (15%)</b>: lower volatility scores higher.</li></ul>
   <div class="kv"><div><div class="k">Ensemble rank IC</div><div class="val">${num(ens.ic, 3)}</div></div><div><div class="k">Right direction (months)</div><div class="val">${ens.ic_hit != null ? (ens.ic_hit * 100).toFixed(0) + '%' : '–'}</div></div><div><div class="k">Top-minus-bottom 20% per year</div><div class="val ${cls(ens.spread_ann)}">${ens.spread_ann != null ? pc(ens.spread_ann * 100) : '–'}</div></div><div><div class="k">Risk forecast accuracy</div><div class="val">${M.risk_ic != null ? (M.risk_ic * 100).toFixed(0) + '%' : '–'}</div></div></div>
   <p class="callout sm"><b>Honest read:</b> big-company share prices are hard to predict. Price-only models have a small edge at best (a rank IC around 0.01-0.02, in line with the weaker end of published results), which is why they get only 25% of the weight. Risk (volatility) is far more predictable. Use the verdicts to shortlist and compare, not as certainties.</p></section>
  <section class="card" style="margin-top:12px" id="j-ab"><h2>Engine upgrade test (December 2026)</h2><p class="sm mut" style="margin-top:-4px">Before changing the engine, every idea from the research was tested head to head on the same S&amp;P 500 history (including companies that later dropped out), with 12 years never seen in training and a 0.1% trading cost per trade. Blends are "honest": each year's weights come only from earlier years.</p>
   <div class="scroll"><table><thead><tr><th>Engine version</th><th class="n">Rank IC</th><th class="n">t-stat</th><th class="n">Right direction</th><th class="n">Top-bottom /yr</th><th class="n">After costs /yr</th><th class="n">Sharpe after costs</th><th class="n hs">Turnover</th><th class="n hs">Years positive</th></tr></thead><tbody><tr><td>Current price signals only (before)</td><td class="n">0.026</td><td class="n">1.30</td><td class="n">59%</td><td class="n">2.9%</td><td class="n">5.1%</td><td class="n">0.45</td><td class="n hs">68%</td><td class="n hs">8 of 13</td></tr><tr style="font-weight:700"><td>+ company fundamentals (now live)</td><td class="n">0.037</td><td class="n">2.15</td><td class="n">65%</td><td class="n">4.8%</td><td class="n">7.3%</td><td class="n">0.64</td><td class="n hs">50%</td><td class="n hs">11 of 13</td></tr><tr><td>+ fundamentals + extra price signals</td><td class="n">0.036</td><td class="n">2.13</td><td class="n">64%</td><td class="n">4.9%</td><td class="n">6.0%</td><td class="n">0.49</td><td class="n hs">51%</td><td class="n hs">11 of 13</td></tr><tr><td>+ fundamentals + industry momentum</td><td class="n">0.033</td><td class="n">1.93</td><td class="n">62%</td><td class="n">4.8%</td><td class="n">5.5%</td><td class="n">0.47</td><td class="n hs">50%</td><td class="n hs">10 of 13</td></tr><tr><td>+ 9 more metrics (dividends, payout, ROE, debt, liquidity, buybacks, EV/EBITDA)</td><td class="n">0.039</td><td class="n">2.28</td><td class="n">66%</td><td class="n">5.0%</td><td class="n">5.5%</td><td class="n">0.47</td><td class="n hs">46%</td><td class="n hs">12 of 13</td></tr></tbody></table></div>
   <p class="sm" style="margin-top:8px"><b>What changed:</b> the price models now also read 11 company fundamentals: gross profitability, return on assets, cash flow, accruals, asset growth, sales growth, margins and value ratios. Each filing is only used 120 days after the year ended, so the test never peeks at numbers the market didn't have yet. History comes from SEC filings; live scores use each company's latest annual report.</p>
   <p class="sm mut"><b>What didn't help:</b> seasonality, illiquidity, residual momentum, drawdown and industry momentum added nothing once fundamentals were in, so they were left out. Strongest single signals: earnings yield (t 2.2) and sales-to-price (t 1.8). Edges like these are small and come and go, so treat the score as one input, not a promise.</p>
   <p class="sm mut"><b>Second round:</b> 9 more metrics nudged accuracy up but lowered returns after costs, so the live engine keeps the 11 fundamentals above. On their own, buyback yield (t 2.6) and share issuance (t -1.9, companies issuing shares tend to lag) were the strongest; dividend yield, payout, interest cover and current ratio showed no edge on their own.</p>
   <p class="sm mut"><b>Singapore:</b> the engine trained on US history and applied to today's 236 most-traded SGX stocks (2011-2026) had a rank IC of 0.027 (t 1.9), but it was negative in each of the last 4 years and its returns after costs were close to zero. So the price-model part of Singapore scores is weak right now; the company fundamentals and analyst parts matter more there. A model trained on Singapore's own history looked far better, but only today's survivors have price history, so that result is flattered and is not used.</p></section>
  <section class="card" style="margin-top:12px"><h2>The ${names.length} models, tested out of sample</h2><p class="sm mut" style="margin-top:-4px">Walk-forward: each year the models are trained only on earlier data (with a 13-week gap to prevent leakage), then tested on the following year. Bold rows are used in the ensemble.</p>
   <div class="scroll"><table><thead><tr><th>Model</th><th>Family</th><th class="n">Rank IC</th><th class="n">t-stat</th><th class="n">Hit rate</th><th class="n">Top-bottom /yr</th><th class="n hs">AUC</th></tr></thead><tbody>
   ${rowsM.map(r => `<tr ${M.weights?.[r.k] || r.k === 'Ensemble' ? 'style="font-weight:700"' : ''}><td>${esc(r.k)}<div class="xs mut" style="font-weight:400">${esc(r.desc)}</div></td><td>${esc(r.family)}</td><td class="n ${cls(r.ic)}">${num(r.ic, 4)}</td><td class="n">${num(r.ic_t, 2)}</td><td class="n">${r.ic_hit != null ? (r.ic_hit * 100).toFixed(0) + '%' : '–'}</td><td class="n ${cls(r.spread_ann)}">${r.spread_ann != null ? pc(r.spread_ann * 100, 1) : '–'}</td><td class="n hs">${num(r.auc, 3)}</td></tr>`).join('')}</tbody></table></div></section>
  <div class="grid g2e" style="margin-top:12px">
   <section class="card"><h2>Calibration</h2><p class="sm mut" style="margin-top:-4px">How often stocks in each price-model decile beat the median over the next 3 months, out of sample.</p><div class="fig sm" id="cal"></div></section>
   <section class="card"><h2>Year by year</h2><p class="sm mut" style="margin-top:-4px">Top 20% by ensemble vs all stocks, 3-month holds chained.</p><div class="fig sm" id="yr"></div><div class="row xs"><span style="color:var(--br);font-weight:700">■ Engine top 20%</span><span class="mut">■ All stocks</span></div></section>
  </div>
  <section class="card" style="margin-top:12px"><h2>Which signals matter most</h2><div class="bars">${Object.entries(M.importance || {}).slice(0, 14).map(([k, v]) => `<div class="b"><span class="xs">${esc(M.labels?.[k]?.[0] || k)}</span><span class="t"><i style="width:${Math.min(100, v * 100 / Math.max(...Object.values(M.importance || {a: 1})))}%;background:var(--br)"></i></span><span class="m xs" style="text-align:right">${num(v * 100, 1)}</span></div>`).join('')}</div><p class="xs mut">Random-forest feature importance from the latest fit.</p></section>
  <section class="card" style="margin-top:12px"><h2>Candlestick patterns: do they work?</h2><p class="sm mut" style="margin-top:-4px">Every textbook pattern detected on S&amp;P 500 stocks since 2009, with the return over the next 10 trading days versus the average stock. Academic studies (e.g. Marshall, Young and Rose on Dow stocks) found little or no edge; here is our own test.</p>
   <div class="scroll"><table><thead><tr><th>Pattern</th><th class="n">Cases</th><th class="n">Next 10d vs market</th><th class="n hs">t-stat</th><th class="n">Right</th><th>Verdict</th></tr></thead><tbody>${pat.map(([k, v]) => `<tr><td>${esc(k)}<div class="xs mut">${esc(M.pattern_info?.[k]?.[2] || '')}</div></td><td class="n">${(v.n || 0).toLocaleString()}</td><td class="n ${cls(v.ex10)}">${pc((v.ex10 || 0) * 100, 2)}</td><td class="n hs">${num(v.t10, 1)}</td><td class="n">${((v.win10 || 0) * 100).toFixed(0)}%</td><td>${esc(v.verdict)}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="card" style="margin-top:12px"><h2>Limits you should know</h2><ul class="sm"><li>Models are trained on US large caps; Asian markets are scored with the same models plus local fundamentals, which is a reasonable but untested transfer.</li><li>Historic fundamentals are not freely available point-in-time, so the fundamental scores follow published research rather than our own back-test.</li><li>Prices are daily closes, refreshed after each market closes. This is not an intraday or day-trading tool.</li><li>Past patterns can stop working. Nothing here is financial advice.</li></ul></section>`;
  const cal = M.calibration || [];
  if (cal.length) Charts.bars($('#cal'), cal.map(c => ({label: String(c.decile), vals: [{v: +(c.beat_median * 100).toFixed(1), color: c.beat_median >= .5 ? 'var(--up)' : 'var(--dn)', name: 'Beat median %'}]})), {fmt: v => v.toFixed(0) + '%'});
  const yr = M.yearly || [];
  if (yr.length) Charts.bars($('#yr'), yr.map(y => ({label: String(y.year).slice(2), vals: [{v: +(y.top * 100).toFixed(1), color: 'var(--br)', name: 'Top 20%'}, {v: +(y.all * 100).toFixed(1), color: 'var(--soft2)', name: 'All'}]})), {fmt: v => v.toFixed(0) + '%'});
};

// ------------------------------------------------------------ PROFILE
ROUTES.me = arg => {
  const p = PROF || {markets: ['US', 'SG']}, T = ptype(), fresh = arg === 'new', V = AV();
  const quiz = `<form id="pf">
   ${QUIZ.map(q => `<h3 style="margin-top:14px">${esc(q.q)}</h3>${q.o.map(o => `<label><input type="radio" name="${q.k}" value="${o[0]}" ${p[q.k] === o[0] ? 'checked' : ''}>${esc(o[1])}</label>`).join('')}`).join('')}
   <h3 style="margin-top:14px">Which markets do you invest in?</h3>${Object.entries(REG).map(([k, n]) => `<label><input type="checkbox" name="mk" value="${k}" ${(p.markets || []).includes(k) ? 'checked' : ''}>${esc(n)}</label>`).join('')}
   <h3 style="margin-top:14px">How much do you invest each month? (S$)</h3><input name="monthly" type="number" step="50" value="${esc(p.monthly || 500)}" class="m">
   <button class="pri" style="width:100%;margin-top:14px">${fresh ? 'Save and continue' : 'Save answers'}</button>${fresh ? '<button type="button" class="ghost" id="pskip" style="width:100%;margin-top:6px">Skip for now</button>' : ''}</form>`;
  const secs = [...new Set(D.scr.map(r => r.sec).filter(Boolean))].sort();
  const chip = (grp, k, l, on) => `<button type="button" data-g="${grp}" data-k="${esc(k)}" aria-pressed="${on}">${esc(l)}</button>`;
  main.innerHTML = `<h1>${fresh ? 'Welcome! Set your investing preferences' : 'My preferences'}</h1>
  ${fresh ? '<p class="mut" style="margin-top:-4px">Four quick questions, asked once. Your picks, warnings and position sizes follow these. You can change them any time here.</p>' : ''}
  <div class="grid g2"><div class="col">
   ${fresh || !T.set ? `<section class="card quiz">${quiz}</section>` : `<section class="card" style="border-color:var(--br)"><div class="row between"><div><div class="xs mut">Investor type</div><h2 style="margin:2px 0;border:0">${esc(T.n)}</h2></div><button class="ghost" id="pedit">Change answers</button></div>
     <p class="sm">${esc(T.desc)}</p><div class="kv"><div><div class="k">Max per stock</div><div class="val">${T.cap}%</div></div><div><div class="k">Volatility limit</div><div class="val">${T.vol > 200 ? 'None' : T.vol + '%'}</div></div><div><div class="k">Bonds / cash</div><div class="val">${T.safe}%</div></div><div><div class="k">Markets</div><div class="val">${esc(T.markets.join(', '))}</div></div></div>
     <div id="pquiz" class="quiz" hidden>${quiz}</div></section>`}
  </div><div class="col">
   <section class="card" id="avoid"><h2>Things I want to avoid</h2><p class="sm mut" style="margin-top:-4px">Anything here is left out of your picks, Best ideas, Today, the decision board and your autopilot, and gets an "avoided" tag everywhere else.</p>
    <h3>Themes</h3><div class="chips">${THEMES.map(([k, l]) => chip('th', k, l, V.th.includes(k))).join('')}</div>
    <h3 style="margin-top:12px">Sectors</h3><div class="chips">${secs.map(s => chip('sec', s, s, V.sec.includes(s))).join('')}</div>
    <h3 style="margin-top:12px">Markets</h3><div class="chips">${Object.entries(REG).map(([k, n]) => chip('mk', k, n, V.mk.includes(k))).join('')}</div>
    <h3 style="margin-top:12px">Single stocks</h3>
    <div class="search" style="max-width:none;margin-bottom:6px"><input id="avq" placeholder="Add a stock to avoid, e.g. TSLA" autocomplete="off"><div class="sugg" id="avs" hidden></div></div>
    <div id="avlist">${V.t.map(t => `<div class="li"><span><div class="nm">${esc(BY[t]?.n || t)}</div><div class="sub">${esc(t)}</div></span><button class="ghost" data-unav="${esc(t)}" style="min-height:32px">Remove</button></div>`).join('') || '<p class="xs mut">None yet. You can also tap "Avoid" on any stock page.</p>'}</div>
   </section>
  </div></div>`;
  const save = e => { e.preventDefault(); const f = new FormData(e.target); PROF = {...(PROF || {}), markets: f.getAll('mk')}; QUIZ.forEach(q => PROF[q.k] = f.get(q.k)); PROF.monthly = +f.get('monthly') || null;
    if (QUIZ.some(q => !PROF[q.k])) return toast('Please answer all four questions');
    store.set('id_profile', PROF); toast('Preferences saved'); if (fresh) location.hash = 'home'; else ROUTES.me(); };
  $$('#pf').forEach(f => f.onsubmit = save);
  $('#pskip')?.addEventListener('click', () => { location.hash = 'home'; });
  $('#pedit')?.addEventListener('click', () => { $('#pquiz').hidden = !$('#pquiz').hidden; });
  $('#avoid').addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (b) { const g = b.dataset.g, k = b.dataset.k; setAvoid(v => ({...v, [g]: v[g].includes(k) ? v[g].filter(x => x !== k) : [...v[g], k]})); b.setAttribute('aria-pressed', AV()[g].includes(k)); toast('Avoid list updated'); return; }
    const u = e.target.closest('[data-unav]'); if (u) { setAvoid(v => ({...v, t: v.t.filter(x => x !== u.dataset.unav)})); ROUTES.me(); }
  });
  $('#avq').oninput = () => { const q = $('#avq').value.trim().toLowerCase(); if (!q) { $('#avs').hidden = true; return; }
    const L = D.scr.filter(r => r.t.toLowerCase().startsWith(q) || r.n.toLowerCase().includes(q)).slice(0, 8);
    $('#avs').innerHTML = L.map(r => `<a href="#" data-av="${esc(r.t)}"><b>${esc(r.t)}</b> ${esc(r.n)}</a>`).join(''); $('#avs').hidden = !L.length; };
  $('#avs').onclick = e => { const x = e.target.closest('[data-av]'); if (!x) return; e.preventDefault(); const t = x.dataset.av; setAvoid(v => ({...v, t: [...new Set([...v.t, t])]})); toast(`${t} added to your avoid list`); ROUTES.me(); };
};
ROUTES.sectors = () => { MS.view = 'sectors'; location.hash = 'markets'; };

ROUTES.evidence = () => { location.hash = 'help=j-ev'; };
function evidenceHTML() {
  const E = D.ev || {}, M = D.model || {}, ens = M.metrics?.Ensemble || {};
  const h = k => E.h?.[k] || {};
  const rtRow = (H) => ['Strong Buy', 'Buy', 'Hold', 'Sell', 'Strong Sell'].map(k => { const x = h(H).rating?.[k]; return `<tr><td>${pill(k)}</td><td class="n">${x ? x.n.toLocaleString() : '–'}</td><td class="n ${cls(x?.avg)}">${x ? pc(x.avg * 100, 2) : '–'}</td><td class="n">${x ? (x.hit * 100).toFixed(0) + '%' : '–'}</td></tr>`; }).join('');
  const sig = (H, a, b, la, lb) => { const x = h(H)[a], y = h(H)[b]; return `<tr><td>${la}</td><td class="n">${x ? x.n : '–'}</td><td class="n ${cls(x?.avg)}">${x ? pc(x.avg * 100, 2) : '–'}</td><td class="n">${x ? (x.hit * 100).toFixed(0) + '%' : '–'}</td></tr><tr><td>${lb}</td><td class="n">${y ? y.n : '–'}</td><td class="n ${cls(y?.avg)}">${y ? pc(y.avg * 100, 2) : '–'}</td><td class="n">${y ? (y.hit * 100).toFixed(0) + '%' : '–'}</td></tr>`; };
  const HZ = [['5', '1 week'], ['21', '1 month'], ['63', '3 months']].filter(([k]) => h(k).periods);
  return `<section class="card" id="j-ev"><h2>Live scoreboard: how the verdicts really did</h2><p class="sm mut" style="margin-top:-4px">Every day the app saves its verdicts. Later it checks what really happened to each stock versus the average stock in its market. No hindsight, no back-test assumptions.</p>
   ${HZ.length ? HZ.map(([k, l]) => `<h3 style="margin-top:12px">After ${l} <span class="xs mut">(${h(k).periods} test days)</span></h3><div class="scroll"><table><thead><tr><th>Verdict</th><th class="n">Calls</th><th class="n">Avg vs market</th><th class="n">Called right</th></tr></thead><tbody>${rtRow(k)}</tbody></table></div>
     <div class="scroll" style="margin-top:8px"><table><thead><tr><th>Signal</th><th class="n">Calls</th><th class="n">Avg vs market</th><th class="n">Called right</th></tr></thead><tbody>${sig(k, 'news_pos', 'news_neg', 'Positive news', 'Negative news')}${sig(k, 'earn_hi', 'earn_lo', 'Big earnings beat', 'Big earnings miss')}</tbody></table></div>`).join('')
     : `<p class="callout sm">Tracking started ${esc(E.since || D.meta.asof)}. The first 1-week results appear after about 5 trading days, 1-month after about 21 and 3-month after about 63. Until then, rely on the back-tested evidence below.</p>`}
   <p class="xs mut">"Called right" means Buy-rated stocks beat their market and Sell-rated ones lagged it.</p></section>
  <section class="card" style="margin-top:12px" id="j-bt"><h2>Back-tested evidence</h2><div class="kv">
   <div><div class="k">Price models: right direction</div><div class="val">${ens.ic_hit != null ? (ens.ic_hit * 100).toFixed(0) + '%' : '–'}</div></div>
   <div><div class="k">Top 20% vs average, per year</div><div class="val ${cls(ens.spread_ann)}">${ens.spread_ann != null ? pc(ens.spread_ann * 100) : '–'}</div></div>
   <div><div class="k">Years top 20% won</div><div class="val">${(M.yearly || []).filter(y => y.top > y.all).length} of ${(M.yearly || []).length}</div></div>
   <div><div class="k">Risk forecast accuracy</div><div class="val">${M.risk_ic != null ? (M.risk_ic * 100).toFixed(0) + '%' : '–'}</div></div></div>
   <p class="xs mut">Tested on survivorship-bias-free S&amp;P 500 history ${esc((M.period || []).join(' to '))}, trained only on past data each year.</p></section>
  <section class="card" style="margin-top:12px" id="j-me"><h2>The methods and their research</h2><ul class="reasons">${[
    ['Fundamentals (40%)', 'Value: cheap stocks have beaten expensive ones over long periods (Fama & French, 1992). Quality: profitable companies with strong balance sheets outperform (Novy-Marx, 2013; Asness, Frazzini & Pedersen, 2019). Health: the Piotroski F-score separates improving from deteriorating companies (Piotroski, 2000). Greenblatt’s magic formula combines cheapness and return on capital.'],
    ['Price models (20%)', 'Machine learning (trees and neural networks) captures interactions between signals that simple models miss (Gu, Kelly & Xiu, 2020). Ours are retrained weekly and only the models that proved useful out of sample are used.'],
    ['Analysts (15%)', 'Consensus ratings, target-price upside and recent rating changes. Upgrades and downgrades tend to be followed by moves in the same direction (Womack, 1996).'],
    ['Earnings momentum (10%)', 'Stocks tend to keep drifting in the direction of an earnings surprise for weeks to months (Bernard & Thomas, 1989).'],
    ['Stability (10%)', 'Lower-volatility stocks have delivered better risk-adjusted returns (the low-volatility anomaly), and risk is the most predictable thing in markets.'],
    ['News (5%)', 'Headline tone from FinBERT, a language model trained on financial text (Araci, 2019). Media tone has been linked to future returns (Tetlock, 2007), but there is no free history to back-test it, so it starts with a small weight and is tracked live above.']]
    .map(([k, v]) => `<li><span class="ic up">✓</span><span><b>${k}</b><div class="sm">${v}</div></span></li>`).join('')}</ul>
   <p class="xs mut">Candlestick patterns are shown on charts for learning only. Studies and our own test found little reliable edge, so they carry no weight.</p></section>`;
}
const GL = [
   ['Investing basics', [["Stock (share)", "A small piece of ownership in a company. If the company grows its profits, each share usually becomes worth more, and many pay part of the profit to you as dividends."], ["Ticker", "A stock's short code on its exchange, like AAPL for Apple or D05.SI for DBS. The ending shows the market: .SI Singapore, .HK Hong Kong, .T Tokyo, .SS/.SZ China, no ending for the US."], ["Broker", "The app or company you buy and sell through, such as Moomoo, Tiger, IBKR or a bank. This site analyses; your broker places the trade."], ["Brokerage fee", "What the broker charges per trade. Small trades with a fixed minimum fee lose a bigger share to costs."], ["Portfolio", "Everything you own as investments, taken together. Judge it as a whole: one bad stock matters less if the rest are spread out."], ["Bond", "A loan you make to a government or company. It pays fixed interest and returns your money at the end. Usually steadier than stocks, with lower long-run returns."], ["Mutual fund (unit trust)", "A pooled fund run by a manager who picks the investments. Usually higher fees than an ETF that just follows an index."], ["Bull market", "A long stretch of rising prices, often defined as 20% up from a low."], ["Bear market", "A fall of 20% or more from a high. They happen every few years and have always ended, but they can last months."], ["Capital gain", "Profit from selling something for more than you paid. Singapore does not tax capital gains for most individual investors."], ["Compounding", "Earning returns on your past returns, so growth speeds up over time. It is why starting early matters more than starting big."], ["Limit order", "An order to buy or sell only at your price or better. It may not fill, but you never pay more than you set."]]],
   ['Verdicts and scores', [['Verdict', 'Strong Buy to Strong Sell, based on the overall score versus other stocks in the same market. Top 10% = Strong Buy, next 15% = Buy, middle 50% = Hold, next 15% = Sell, bottom 10% = Strong Sell.'],
    ['Score (0-100)', '40% fundamentals + 20% price models + 15% analysts + 10% earnings momentum + 10% stability + 5% news. "How the verdicts work" below has the research behind each part.'],
    ['Confidence', 'How many of the price models agree with the verdict. High confidence means most models point the same way.'],
    ['Expected vs market, 3M', 'How stocks with a similar score did against their market over the next 3 months in testing. A guide, not a promise.'],
    ['The call', 'The plain-English conclusion: what the evidence says, what is likely to happen, and what to do about it.'],
    ['Fits your preferences', 'The stock suits the investor type and markets you chose, and is not on your avoid list.'],
    ['Avoided', 'On your avoid list (a theme, sector, market or the stock itself). It is left out of your picks and autopilot.']]],
   ['Valuation', [['P/E (price / earnings)', 'How many dollars you pay for $1 of yearly profit. Lower can mean cheaper, but compare within the same industry.'], ['Forward P/E', 'P/E using next year\'s expected profit.'],
    ['P/B (price / book)', 'Share price versus the company\'s net assets per share. Below 1 means you pay less than the accounting value.'], ['P/S (price / sales)', 'Market value divided by yearly revenue. Useful for companies with no profit yet.'],
    ['EV/EBITDA', 'Whole-business value (debt included) divided by operating cash earnings. Lower is cheaper; good for comparing companies with different debt.'], ['Earnings yield', 'Profit divided by price (the inverse of P/E). Compare it with bond yields.'],
    ['PEG ratio', 'P/E divided by the growth rate. Around 1 is fair; below 1 can mean growth is cheap.'], ['Market cap', 'Share price times number of shares: what the whole company is worth on the stock market.'],
    ['Analyst target', 'The average price analysts expect in 12 months. Treat as a mood gauge; targets are often wrong.']]],
   ['Profitability and growth', [['Revenue', 'Total sales in a period.'], ['Revenue growth', 'How fast sales grew versus a year ago.'], ['EPS (earnings per share)', 'Profit divided by the number of shares.'],
    ['Gross margin', 'What is left of each $100 of sales after the direct cost of making the product.'], ['Operating margin', 'Profit from the core business per $100 of sales, before interest and tax.'],
    ['Profit margin', 'How much of each $100 of sales is left as final profit.'], ['Return on equity (ROE)', 'Profit made per dollar of shareholders\' money. Above 15% is strong.'],
    ['Return on assets (ROA)', 'Profit per dollar of everything the company owns.'], ['Free cash flow', 'Cash left after running the business and investing in it. It pays dividends, buybacks and debt.'],
    ['Earnings surprise', 'Reported profit versus what analysts expected. Beats tend to be followed by further gains for weeks (earnings drift).']]],
   ['Financial health', [['Piotroski F-score', 'A 9-point checklist of financial health (profit, cash flow, debt, margins). 7+ is strong; 3 or less is weak.'], ['Debt to equity', 'Borrowings compared with shareholders\' money. Above 2 is high for most industries (banks differ).'],
    ['Current ratio', 'Short-term assets divided by short-term bills. Above 1 means it can pay what is due this year.'], ['Interest cover', 'How many times profit covers interest payments. Below 2 is a warning sign.'],
    ['Dilution', 'New shares being issued, which shrinks each existing holder\'s slice.'], ['Buyback', 'The company buying its own shares, which raises each remaining holder\'s slice.']]],
   ['Price, trend and trading', [['Candlestick', 'Each bar shows open, high, low and close for one period. Green = closed higher than it opened.'], ['Moving average', 'The average price over the last 20, 50 or 200 days; shows the trend. Above the 200-day line is usually an uptrend.'],
    ['Momentum', 'Stocks that have risen over the past year tend to keep outperforming for a while.'], ['RSI', 'Relative Strength Index (0-100). Above 70 is "overbought", below 30 "oversold".'],
    ['52-week high / low', 'The highest and lowest price in the past year.'], ['Volume', 'How many shares changed hands. Volume vs normal above 1.2x means unusual interest.'],
    ['Liquidity', 'How easily you can buy or sell without moving the price. Measured here as money traded per day.'], ['Bid / ask / spread', 'Best price buyers offer, best price sellers ask, and the gap between them.'],
    ['Market order / limit order', 'A market order fills now at the best price; a limit order only fills at your price or better.'], ['Short interest', 'Share of stock borrowed and sold by investors betting it will fall.'],
    ['Gap', 'When a stock opens well above or below the previous close, often after news.'], ['Support / resistance', 'Price levels where buying (support) or selling (resistance) has stopped moves before.']]],
   ['Risk', [['Volatility', 'How much the price swings in a typical year. Under 20% is calm; above 45% is very risky.'], ['Beta', 'How much the stock moves when the market moves 1%. Above 1 = swings more than the market.'],
    ['Max drawdown', 'The biggest fall from a peak to a low. Shows the worst pain you would have sat through.'], ['Stop-loss', 'An automatic sell if a holding falls a set % below what you paid, to cap losses.'],
    ['Take profit', 'An automatic sell once a holding is up a set %, to lock in gains.'], ['Diversification', 'Spreading money across stocks, sectors and markets so one bad pick hurts less.'],
    ['Concentration', 'Too much money in one stock or sector. The simulator warns above your max per stock.'], ['Currency risk', 'Foreign stocks rise or fall in Singapore dollars when exchange rates move, even if the price doesn\'t.']]],
   ['Dividends and income', [['Dividend yield', 'Yearly dividends as a % of the share price.'], ['Payout ratio', 'Share of profit paid out as dividends. Above 80% may be hard to sustain.'],
    ['Ex-dividend date', 'Buy before this date to receive the next dividend.'], ['REIT', 'Real Estate Investment Trust: owns property and must pay out most of its income. Popular in Singapore.'],
    ['Dividend growers', 'Companies that have raised their dividend for 5+ years in a row.'], ['DRIP', 'Reinvesting dividends automatically into more shares.']]],
   ['Funds and ETFs', [['ETF', 'Exchange-traded fund: a basket of stocks or bonds you buy like one share.'], ['Expense ratio', 'The yearly fee a fund charges, as a % of your money. Lower is better.'],
    ['Index fund', 'A fund that copies an index like the S&P 500 or STI instead of picking stocks.'], ['Tracking error', 'How far a fund\'s return drifts from the index it copies.'],
    ['NAV', 'Net asset value: what a fund\'s holdings are worth per unit.'], ['Covered-call fund', 'A fund that sells options on its holdings for extra income, giving up some upside.']]],
   ['Options', [['Call option', 'The right to buy 100 shares at a set price (strike) before a date. Gains if the stock rises.'], ['Put option', 'The right to sell 100 shares at the strike. Gains if the stock falls; also used as insurance.'],
    ['Strike', 'The price at which the option lets you buy or sell.'], ['Expiry', 'The last day the option exists. After that it is worth only what it pays out.'],
    ['Premium', 'What you pay for an option. The most a buyer can lose.'], ['Implied volatility (IV)', 'How big a move the option price assumes. High IV makes options expensive.'],
    ['In / out of the money', 'A call is in the money when the stock is above the strike (puts: below). Out of the money options expire worthless.'],
    ['Delta', 'How much the option price moves for a $1 move in the stock.'], ['Time decay (theta)', 'Options lose value every day as expiry approaches, all else equal.'],
    ['Black-Scholes', 'The standard formula the simulator uses to value options from price, strike, time, volatility and interest rates.']]],
   ['Simulator and autopilot', [['Unrealised gain', 'Paper profit or loss on what you still hold.'], ['Realised gain', 'Profit or loss locked in when you sell.'],
    ['Autopilot', 'Your second practice account that trades itself by the rules you set: style, markets, holdings, minimum score, cash buffer, stop-loss, take-profit and rebalance timing.'],
    ['Rebalance', 'Selling what no longer fits and topping up the best picks back to their target sizes.'], ['Trading fee', 'The simulator charges 0.05% per trade (minimum US$1) to stay realistic.'],
    ['Dollar-cost averaging', 'Investing a fixed amount regularly instead of all at once, which reduces timing risk.']]],
   ['Markets and the economy', [['Index', 'A basket that tracks a market: S&P 500 (US large caps), STI (Singapore), Nikkei 225 (Japan), Hang Seng (Hong Kong), Shanghai Composite (China).'],
    ['Bull / bear market', 'A rising market / a fall of 20% or more from the peak.'], ['Market regime', 'The overall mood the engine detects (e.g. risk-on, defensive, balanced), used to set the Today stance.'],
    ['VIX', 'The "fear index": expected US stock swings over the next month. Above 25 is nervous.'], ['10-year yield', 'The interest rate on 10-year US government bonds. Rising yields usually pressure stock valuations.'],
    ['Sector / industry', 'Sectors are broad groups (e.g. Technology); industries are narrower (e.g. Semiconductors).'], ['Blue chip', 'A large, established, financially strong company.'],
    ['Value / growth / quality', 'Classic investing styles: cheap stocks, fast growers, and strong, profitable businesses.'], ['Magic formula', 'Joel Greenblatt\'s screen: good businesses (high return on capital) at cheap prices (high earnings yield).']]],
   ['Charts and indicators', [['SMA (simple moving average)', 'The average closing price of the last N days, e.g. SMA 50. Smooths out daily noise to show the trend.'],
    ['EMA (exponential moving average)', 'Like an SMA but recent days count more, so it turns sooner when the trend changes.'],
    ['Golden cross / death cross', 'The 50-day average crossing above (golden) or below (death) the 200-day average. A slow trend signal.'],
    ['MACD', 'The gap between a 12-day and a 26-day EMA, compared with its own 9-day average (the signal line). Above the signal line = momentum improving.'],
    ['Overbought / oversold', 'RSI over 70 (overbought) or under 30 (oversold): the price has moved unusually far, unusually fast. Not a sell or buy signal on its own.'],
    ['Stochastic', 'Where today\'s close sits within the last 14 days\' high-low range, 0 to 100. Over 80 = near the top of the range.'],
    ['ADX', 'Average Directional Index: how strong a trend is, whatever its direction. Under 20 = no real trend; over 40 = very strong.'],
    ['CCI', 'Commodity Channel Index: how far the price is from its 20-day average, scaled. Beyond ±100 is unusually strong or weak.'],
    ['Rate of change (ROC)', 'Percentage change in price over a set number of days.'],
    ['On-balance volume (OBV)', 'A running total that adds volume on up days and subtracts it on down days. Rising OBV = volume backs the rise.'],
    ['ATR (average true range)', 'The typical daily price range over 14 days, including gaps. Used to set stop distances.'],
    ['Bollinger Bands', 'A band 2 standard deviations either side of the 20-day average. A very narrow band (squeeze) often comes before a big move.'],
    ['VWAP', 'Volume-weighted average price: the average price paid, giving more weight to busy days. Here over 20 days.'],
    ['Ichimoku cloud', 'A Japanese trend system of several averages; the shaded "cloud" between two of them. Price above the cloud suggests an uptrend.'],
    ['Fibonacci retracement', 'Levels at 23.6%, 38.2%, 50% and 61.8% of a past rise or fall, where traders often expect a pullback to pause.'],
    ['Volume profile', 'How much was traded at each price over a period. The most traded price often acts as support or resistance.'],
    ['Breakout / breakdown', 'Price moving above a past high (breakout) or below a past low (breakdown).']]],
   ['Valuation models', [['Intrinsic value', 'An estimate of what a share is worth from the company\'s own cash flows or dividends, independent of today\'s price. Always a range, never exact.'],
    ['DCF (discounted cash flow)', 'Projects the company\'s future free cash flow and converts it into today\'s money at a discount rate. Very sensitive to its assumptions.'],
    ['WACC', 'Weighted average cost of capital: the return investors demand, blending the cost of shares and of debt. The DCF\'s discount rate.'],
    ['Cost of equity', 'The return shareholders demand: risk-free rate + beta × equity risk premium.'],
    ['Risk-free rate', 'The return on government bonds, taken as risk-free. The site uses the US 10-year Treasury yield.'],
    ['Equity risk premium', 'The extra yearly return investors expect from stocks over government bonds. The site assumes 5%.'],
    ['Terminal growth / terminal value', 'The growth rate assumed forever after year 10, and the value of all cash flows from then on. Often most of a DCF\'s value.'],
    ['Dividend discount model', 'Values a share as all its future dividends in today\'s money. Only shown for companies that pay out a large share of profit.'],
    ['Peer multiples', 'Valuing a company at the median P/E, P/B or EV/EBITDA of similar companies in the same market.'],
    ['Margin of safety', 'How far a stock\'s estimated value sits above its price. A bigger margin leaves room for the estimate to be wrong.'],
    ['Free cash flow yield', 'Free cash flow divided by market value. Like an earnings yield, but based on cash.'],
    ['Sensitivity table', 'Shows how the DCF value changes as the discount rate and long-run growth change.'],
    ['Bear / base / bull case', 'A pessimistic, middle and optimistic set of assumptions, giving a range of values.'],
    ['Net reinvestment', 'Money a company puts back into the business (capital spending and working capital, net of depreciation) as a share of revenue.']]],
   ['Risk measures', [['VaR (value at risk)', 'The daily loss that was not exceeded on 95% of days in the past year.'],
    ['CVaR (conditional VaR)', 'The average loss on the worst 5% of days. Shows how bad the bad days were.'],
    ['Sharpe ratio', 'Return per unit of total volatility. Higher is better; above 1 is good over long periods.'],
    ['Sortino ratio', 'Like Sharpe, but only counts downside swings as risk.'],
    ['Treynor ratio', 'Return above the risk-free rate per unit of market risk (beta), instead of total volatility. Useful for comparing holdings inside a diversified portfolio.'],
    ["Jensen's alpha", 'The return a fund or stock made above what CAPM says it should have made for its beta. Positive means it beat the market on a risk-adjusted basis.'],
    ['Information ratio', 'How much a fund beats its benchmark per unit of tracking error. Shows whether outperformance was consistent or a few lucky bets.'],
    ['Calmar ratio', 'Yearly return divided by the worst drawdown. Shows how much return you got for the worst pain you sat through.'],
    ['Alpha', 'Return above what the market exposure alone would explain: the part credited to skill (or luck).'],
    ['Standard deviation', 'How spread out returns are around their average. Volatility is the yearly standard deviation of returns.'],
    ['R-squared', 'How much of a fund\'s moves are explained by its benchmark, from 0 to 1. Close to 1 means it behaves like the index.'],
    ['GARCH', 'A statistical model that forecasts how big price swings will be soon, based on how volatile the stock has been recently. Forecasts size, not direction.'],
    ['Correlation', 'How closely two prices move together, from −1 (opposite) to +1 (in step). High correlation means less diversification.'],
    ['Concentration (HHI)', 'A measure of how concentrated a portfolio is. "Effective number of stocks" turns it into how many equal holdings it behaves like.'],
    ['Gap risk', 'The chance the price opens far from the last close, jumping past a stop-loss.'],
    ['Earnings-day move', 'How much the stock usually moves on the days its results come out.'],
    ['Market regime', 'The current state of the market: trend (up, down or sideways) and how volatile it is.']]],
   ['Forecasts and testing', [['Forecast horizon', 'How far ahead a forecast looks: 1 day, 5 days, 1 month, 3 months, 90 days or 9 months.'],
    ['Chance to beat the median', 'Of stocks with similar forecasts in testing, the share that did better than the median stock over the horizon.'],
    ['80% range', 'Where 80% of stocks with similar forecasts ended up, relative to the median stock.'],
    ['Rank IC', 'Correlation between the forecast order of stocks and the order of their real returns. 0 = no skill; 0.03 to 0.05 is typical of real signals.'],
    ['t-stat', 'How unlikely a result is to be luck. Above 2 is the usual bar.'],
    ['Direction right (hit rate)', 'How often a forecast got the direction right.'],
    ['AUC', 'How well a model separates winners from losers: 0.5 = coin flip, 1 = perfect.'],
    ['Brier score', 'Accuracy of probability forecasts; lower is better. A model must beat always guessing the average.'],
    ['Calibration', 'Whether a "60% chance" really happens about 60% of the time.'],
    ['MAE / RMSE', 'Average size of forecast errors (RMSE punishes big misses more).'],
    ['Walk-forward test', 'Training a model only on the past, testing it on the next period, then rolling forward. Mimics real use.'],
    ['In-sample / out-of-sample', 'Data a model or rule was built on (in) versus data it never saw (out). Only out-of-sample results count.'],
    ['Overfitting', 'Tuning a model or rule so closely to past data that it fails on new data.'],
    ['Survivorship bias', 'Testing only on companies that still exist today, which flatters results because the failures are missing.'],
    ['Look-ahead bias', 'Accidentally using information that was not yet known at the time, such as a report before it was published.'],
    ['Model drift', 'A model that worked in testing getting worse in live use. The site flags it when recent live checks turn negative.'],
    ['Ensemble', 'Several models combined, weighted by how well each tested. Usually steadier than any single model.'],
    ['LightGBM', 'A fast, widely used machine-learning method that builds many small decision trees.']]],
   ['Economy', [['CPI (inflation)', 'Consumer price index: how much a basket of everyday prices rose versus a year ago.'],
    ['Core inflation', 'Inflation excluding food and energy, which swing a lot. Central banks watch it closely.'],
    ['PPI', 'Producer prices: what businesses receive for their goods. Often leads consumer inflation.'],
    ['Non-farm payrolls', 'Jobs added in the US each month, excluding farms. A key health check of the economy.'],
    ['Unemployment rate', 'Share of people looking for work who have no job.'],
    ['GDP growth', 'How fast the economy grew. US figures are quarter on quarter, annualised; Singapore\'s are versus the same quarter a year ago.'],
    ['Fed funds rate', 'The Federal Reserve\'s policy interest rate, which steers borrowing costs.'],
    ['Yield curve', 'Bond yields by maturity, from 1 month to 30 years. Normally longer bonds pay more.'],
    ['Inverted yield curve', 'When short-term rates are above long-term ones. It has come before most US recessions, with long and variable lags.'],
    ['Consumer sentiment', 'A survey of how confident households feel about their finances and the economy.'],
    ['Basis point (bp)', 'One hundredth of a percentage point: 25 bp = 0.25%.']]],
   ['Backtesting and portfolio tracking', [['Backtest', 'Testing a trading rule on past prices to see how it would have done.'],
    ['CAGR', 'Compound annual growth rate: the steady yearly return that gives the same end result.'],
    ['Win rate', 'Share of trades that made money.'],
    ['Profit factor', 'Total gains from winning trades divided by total losses from losing trades. Above 1 = profitable overall.'],
    ['Time invested', 'Share of the period a strategy held the stock rather than cash.'],
    ['Next-bar execution', 'Trading at the price after a signal, not the price that created it, so the test does not peek ahead.'],
    ['Benchmark', 'What results are compared with, e.g. buy and hold, the STI or the S&P 500.'],
    ['FIFO', 'First in, first out: when you sell, the shares bought earliest count as sold first. Used to work out realised profit.'],
    ['Investment thesis', 'Your reason for owning a stock, and what would prove it right or wrong.'],
    ['Gross profitability', 'Gross profit divided by total assets (Novy-Marx). One of the more reliable quality signals in research.'],
    ['Accruals', 'Profit not backed by cash. High accruals have tended to come before weaker returns.'],
    ['Share issuance', 'Growth in the number of shares. Companies issuing many new shares have tended to lag.'],
    ['Buyback yield', 'Money spent buying back shares as a share of market value.']]]];
ROUTES.help = arg => {
  const nTerms = GL.reduce((s, g) => s + g[1].length, 0);
  main.innerHTML = `<h1>Help</h1>
  <nav class="jump" id="hnav" aria-label="Help sections">${navGroups([['Start here', [['j-begin', "Beginner's guide"], ['j-how', 'How to analyse a stock'], ['j-start', 'Where everything is'], ...(STANDALONE() ? [] : [['j-install', 'Install as an app']])]], ['Glossary', GL.map(([g], i) => ['j-g' + i, g])], ['How verdicts work', [['j-ev', 'Live scoreboard'], ['j-bt', 'Back-tested evidence'], ['j-me', 'Methods and research']]], ['Contact', [['j-chat', 'Message the admin']]]])}</nav>
  ${guideHTML()}
  ${(h => h ? `<div style="margin-top:12px">${h}</div>` : '')(installHTML())}
  <section class="card" id="j-start" style="margin-top:12px"><h2>Where everything is</h2><ol class="sm" style="padding-left:18px;margin:0;line-height:1.7">
   <li><b>Today</b>: the day's story, your moves, and what's moving, in tabs.</li><li><b>Best ideas</b>: the strongest picks with the evidence for each.</li>
   <li><b>Any stock</b>: search it. The page opens with the chart, then what the company does, then the verdict and the call.</li>
   <li><b>Markets</b>: every market, ETF, REIT, sector, index, rate and the economy, plus the research tools (Radar, scanner, backtester). On a phone or tablet, tap a bottom tab to see its sections.</li>
   <li><b>Simulator</b>: practise with US$1M. Signed-in users also get their own autopilot with adjustable rules.</li>
   <li><b>News</b>: top stories ranked by importance, by topic, with the companies each story affects.</li>
   <li><b>My desk</b>: your real portfolio, watchlist, journal and alerts. The <b>bell</b> at the top shows new alerts.</li>
   <li><b>Compare</b>: up to 10 stocks side by side.</li>
   <li><b>My preferences</b> (in More or My account): your investor type and your avoid list.</li>
   <li><b>Chatbot</b>: the orange round button at the bottom right. Ask about any stock, term, your portfolio or how to use the site.</li></ol></section>
  <section class="card" style="margin-top:12px"><h2>Glossary <span class="xs mut" style="font-weight:400">${nTerms} terms</span></h2><input id="gq" type="search" placeholder="Search terms, e.g. yield, RSI, stop-loss" style="width:100%"></section>
  ${GL.map(([g, L], i) => `<section class="card gl" id="j-g${i}" style="margin-top:12px"><h2>${esc(g)}</h2>${L.map(([k, v]) => `<div class="li gt"><span><div class="nm">${esc(k)}</div><div class="sub" style="white-space:normal;-webkit-line-clamp:unset;display:block">${esc(v)}</div>${(window.GLX || {})[k] ? `<div class="glex"><b>Example:</b> ${esc(window.GLX[k])}</div>` : ''}</span></div>`).join('')}</section>`).join('')}
  <h2 style="margin:20px 0 8px">How the verdicts work, and how far to trust them</h2>
  ${evidenceHTML()}
  <section class="card" id="j-chat" style="margin-top:12px"><h2>Message the admin</h2><p class="sm mut" style="margin-top:-4px">Questions, a stock you want covered, something not working: write here and the reply appears below.</p><div id="chatbox"><p class="mut sm">Loading…</p></div></section>`;
  sideNav($('#hnav'));
  $$('#hnav [data-j]').forEach(l => l.onclick = () => goTo(document.getElementById(l.dataset.j)));
  $('#gq').oninput = () => { const q = $('#gq').value.trim().toLowerCase();
    $$('.gt').forEach(x => x.hidden = !!q && !x.textContent.toLowerCase().includes(q));
    $$('.gl').forEach(s => s.hidden = !!q && !s.querySelector('.gt:not([hidden])')); };
  const go = () => { if (window.ACCT?.chatBox) window.ACCT.chatBox($('#chatbox')); else $('#chatbox').innerHTML = '<p class="sm mut">Messaging is not available right now.</p>'; };
  go();
  if (arg) setTimeout(() => document.getElementById(arg)?.scrollIntoView({block: 'start'}), 50);
};
// ---- install as an app (no app store needed)
let INSTALL = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); INSTALL = e; });
addEventListener('appinstalled', () => { INSTALL = null; store.set('id_installed', true); toast('Installed. Open Invest Desk from your home screen.'); });
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
const STANDALONE = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// a 'Get the app' button in the header, on every page, whenever you're in a browser (not inside the installed app)
function appBtn() {
  const host = document.querySelector('.hright'); if (!host || STANDALONE() || document.getElementById('getapp')) return;
  const b = document.createElement('a'); b.id = 'getapp'; b.className = 'acct'; b.href = '#help@j-install'; b.dataset.install = ''; b.textContent = 'Install app'; b.title = 'Install Invest Desk on this device';
  host.prepend(b);
}
addEventListener('load', () => setTimeout(appBtn, 300));
function installHTML() {
  // once it's installed (or you're inside the app), the install guide is no longer shown anywhere
  // hidden only inside the installed app itself; in any browser tab, on any device, the steps are always reachable
  if (STANDALONE()) return '';
  const folded = store.get('id_installed', false);
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || ((navigator.platform === 'MacIntel' || /Macintosh/.test(ua)) && navigator.maxTouchPoints > 1), android = /android/i.test(ua);
  const apple = `<div class="instbox${ios ? ' mine' : ''}"><h3>iPhone or iPad${ios ? ' <span class="tag">your device</span>' : ''}</h3><ol>
      <li>Open the site in <b>Safari</b>, <b>Chrome</b>, <b>Edge</b> or <b>Firefox</b>: <b>adheesh987.github.io/Finance-investment-</b>. (Older iPhones before iOS 16.4: Safari only.)</li>
      <li>Tap the <b>Share</b> button: the square with an arrow pointing up. In Safari it's at the bottom (top right on iPad); in Chrome it's at the top right of the address bar.</li>
      <li>Scroll down the list and tap <b>Add to Home Screen</b>. If you don't see it, tap <b>Edit Actions</b> and add it.</li>
      <li>Keep the name <b>Invest Desk</b>, leave <b>Open as Web App</b> switched on if you see it, and tap <b>Add</b>.</li>
      <li><b>To open it:</b> tap the orange Invest Desk icon on your home screen. It opens full screen with no Safari bars.</li></ol></div>`;
  const droid = `<div class="instbox${android ? ' mine' : ''}"><h3>Android phone or tablet${android ? ' <span class="tag">your device</span>' : ''}</h3><ol>
      <li>Open the site in <b>Chrome</b>, <b>Edge</b> or <b>Samsung Internet</b>: <b>adheesh987.github.io/Finance-investment-</b>. (Firefox can only add a shortcut.)</li>
      <li>${INSTALL ? 'Tap the orange <b>Install the app</b> button above, then <b>Install</b>.' : 'Tap the browser menu (<b>⋮</b> in Chrome, <b>≡</b> in Samsung Internet), then <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.'}</li>
      <li>Wait a few seconds: Android adds the icon to your home screen and app drawer.</li>
      <li><b>To open it:</b> tap the orange Invest Desk icon. Long-press the icon for shortcuts to Today, My desk, Simulator and Alerts.</li></ol></div>`;
  const pc = `<div class="instbox${!ios && !android ? ' mine' : ''}"><h3>Laptop or desktop (Chrome, Edge, or Safari on Mac)${!ios && !android ? ' <span class="tag">your device</span>' : ''}</h3><ol>
      <li>${INSTALL ? 'Click the <b>Install the app</b> button above.' : 'Click the install icon at the right end of the address bar (a screen with a down arrow), or open the ⋮ menu and choose <b>Install Invest Desk</b> (Edge: <b>Apps › Install this site as an app</b>).'}</li>
      <li>Click <b>Install</b>. It opens in its own window and appears in your Start menu, Dock or Launchpad. On a Mac with Safari: <b>File › Add to Dock</b>.</li></ol></div>`;
  const order = ios ? [apple, droid, pc] : android ? [droid, apple, pc] : [pc, droid, apple];
  if (folded) return `<section class="card" style="margin-bottom:10px" id="j-install"><details><summary><b>Install Invest Desk as an app</b> <span class="xs mut">(on this or another phone, tablet or computer)</span></summary>
    <p><button class="pri" data-install>Install the app</button></p>${order.join('')}</details></section>`;
  return `<section class="card" style="margin-bottom:10px" id="j-install"><h2>Install Invest Desk as an app</h2>
    <p class="sm">Free, no app store and nothing to download. You get an orange icon on your home screen, it opens full screen like a normal app, updates itself, and you stay signed in. Pop-up alerts on iPhone only work from the installed app. No website can install itself: your browser always asks you to confirm with one tap.</p>
    <p><button class="pri" data-install>Install the app</button></p>
    ${order[0]}<details style="margin-top:8px"><summary class="sm">Steps for other devices</summary>${order.slice(1).join('')}</details>
    <p class="xs mut" style="margin-top:8px">To remove it later: long-press the icon and choose <b>Remove</b> or <b>Uninstall</b>, like any app. <a href="javascript:void 0" data-installed>Done installing? Fold this up</a></p></section>`;
}
document.addEventListener('click', e => { if (!e.target.closest('[data-installed]')) return; e.preventDefault(); store.set('id_installed', true); route(); });
// the Install button works everywhere: one tap where the browser allows it (Android, Chrome/Edge on computers);
// on iPhone and iPad Apple allows no install button for websites, so it opens a guide pointing at the Share button
const DEV = () => { const ua = navigator.userAgent, ipad = /ipad/i.test(ua) || ((navigator.platform === 'MacIntel' || /Macintosh/.test(ua)) && navigator.maxTouchPoints > 1);
  return {ios: ipad || /iphone|ipod/i.test(ua), ipad, android: /android/i.test(ua), crios: /CriOS|EdgiOS|FxiOS/.test(ua)}; };
function installGuide() {
  const d = DEV(); document.getElementById('instov')?.remove();
  const where = d.ios ? (d.crios ? 'at the right end of the address bar (top)' : d.ipad ? 'at the top right of the screen' : 'in the middle of the bar at the bottom of the screen') : 'in the browser menu (⋮ or ≡ at the top right)';
  const inapp = /FBAN|FBAV|Instagram|Line\/|Telegram|WhatsApp|MicroMessenger|GSA\//i.test(navigator.userAgent) || !!window.TelegramWebview || !!window.TelegramWebviewProxy;
  const steps = d.ios ? [`${inapp ? '<b>You opened this inside another app.</b> Tap its menu or Share and choose <b>Open in Safari</b> (or Chrome) first, then: ' : '<b>Opened the link from Telegram, WhatsApp or Instagram?</b> First tap <b>Open in Safari</b> from that app\'s menu. Then: '}Tap the <b>Share</b> button <span class="shic">⬆︎</span> ${where}.`, 'In the Share menu, scroll down past the contacts and apps to the list of actions and tap <b>Add to Home Screen</b>. Not there? Tap <b>Edit Actions</b> at the bottom and add it. (If you only see contacts with Copy / Open in Safari / Open in Chrome, you\'re still inside another app: tap <b>Open in Safari</b>.)', 'Leave <b>Open as Web App</b> on and tap <b>Add</b>.', 'Open Invest Desk from the orange icon on your home screen.']
    : [`Open the browser menu ${where}.`, 'Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.', 'Open Invest Desk from the orange icon on your home screen or app list.'];
  const ov = document.createElement('div'); ov.id = 'instov'; ov.className = 'instov' + (d.ios && !d.ipad && !d.crios ? ' bottom' : ' top');
  ov.innerHTML = `<div class="instcard" role="dialog" aria-label="Install Invest Desk"><button class="ghost instx" aria-label="Close">✕</button>
    <div class="row" style="gap:10px;align-items:center"><img src="icons/icon-192.png" alt="" width="44" height="44" style="border-radius:10px"><div><b>Install Invest Desk</b><div class="xs mut">${d.ios ? 'Apple only allows this through the Share button. 3 taps:' : 'Your browser installs it from its menu:'}</div></div></div>
    <ol class="sm" style="padding-left:18px;margin:10px 0 0;line-height:1.8">${steps.map(s => `<li>${s}</li>`).join('')}</ol></div><div class="instarrow" aria-hidden="true">${d.ios && !d.ipad && !d.crios ? '⬇︎' : '⬆︎'}</div>`;
  ov.onclick = e => { if (e.target === ov || e.target.closest('.instx')) ov.remove(); };
  document.body.appendChild(ov);
}
document.addEventListener('click', async e => { if (!e.target.closest('[data-install]')) return; e.preventDefault();
  if (INSTALL) { INSTALL.prompt(); const r = await INSTALL.userChoice.catch(() => null); if (r?.outcome === 'accepted') INSTALL = null; return; }
  installGuide(); });
ROUTES.more = () => {
  const signed = window.ACCT?.stage === 'in';
  const G = [['My desk', [['#pf', 'My real portfolio', 'Holdings, profit and loss, risk'], ['#journal', 'Research journal', 'Your theses and reviews'], ['#alerts', 'Alerts', 'Price and verdict alerts'], ['#me', 'My preferences', 'Investor type and the things you want to avoid']]],
    ['Research tools', [['#radar', 'Opportunity Radar', 'The ten best opportunities in 7 categories, with fair value, upside, risks and catalysts'], ['#scan', 'Opportunity scanner', 'Value, growth, dividend, momentum, quality, contrarian and your own rules'], ['#compare', 'Compare stocks', 'Up to 10 side by side'], ['#bt', 'Strategy backtester', 'Test trading rules on any stock']]],
    ['Markets', [['#markets', 'Markets and screener', 'All stocks, indices, rates, FX, commodities, crypto'], ['#markets=econ', 'Economy', 'Inflation, jobs, rates, yield curve, US and Singapore'], ['#calendar', 'Calendar', 'Earnings and economic releases'], ['#sectors', 'Sectors and industries', 'Which industries are leading in each market']]],
    ['Account and help', [['#account', signed ? 'My account' : 'Sign in (optional)', signed ? 'Favourites, portfolios, password, two-step sign-in' : 'Save your favourites and portfolios to an account'], ...(signed ? [['#signout', 'Sign out', 'Sign out of your account on this device']] : []), ...(window.ACCT?.owner ? [['#admin', 'Admin inbox', 'Approve new accounts, answer messages, manage people']] : []), ['#help', 'Help, glossary and messages', 'Every term explained, how verdicts work, message the admin'], ['#lab', 'Forecast model tests', 'How every forecast model scored on history it never saw']]]];
  main.innerHTML = `<h1>More</h1>${installHTML()}${G.map(([g, L]) => `<section class="card" style="margin-bottom:10px"><h2>${g}</h2>${L.map(([h, t, s]) => `<a class="li" href="${h}"><span><div class="nm">${t}</div><div class="sub">${esc(s)}</div></span><span>›</span></a>`).join('')}</section>`).join('')}${watchCard()}`;
};
(async () => { try { const v = document.documentElement.dataset.v; if (!v) return;
  const now = (await (await fetch('version.txt', {cache: 'no-store'})).text()).trim();
  if (now && now !== v && sessionStorage.getItem('id_reloaded') !== now) { sessionStorage.setItem('id_reloaded', now); location.reload(); } } catch {} })();
// ------------------------------------------------------------ MEGA MENU (desktop): hover or focus a top tab for a panel of grouped links
function megaMenu() {
  const nav = $('nav.tabs'); if (!nav || nav.dataset.mega) return; nav.dataset.mega = 1;
  const mk = Object.entries(REG);
  const M = {
    '#home': [['Today', [['#home=you', 'For you: your moves'], ['#home=ideas', 'Best ideas'], ['#home=move', "Movers: what's moving and why"], ['#home=watch', 'Watch out: what to avoid']]],
      ['Best ideas', [['#home=ideas@i-top', 'Top 10 across all markets'], ...mk.map(([k, n]) => ['#home=ideas@i-' + k, 'Best in ' + n])]],
      ['By strategy', [['#home=ideas@i-g0', 'Income: dependable dividends'], ['#home=ideas@i-g1', 'Value: cheap and solid'], ['#home=ideas@i-g2', 'Momentum: winners still rated Buy'], ['#home=ideas@i-g3', 'Safest: calm quality'], ['#home=ideas@i-g4', 'ETFs to build around']]]],
    '#markets': [['Browse', [['#markets', 'Markets overview'], ['#markets=stocks', 'All stocks and screener'], ['#explore@h-etf', 'ETFs by category'], ['#explore@h-reit', 'REITs by property type']]],
      ['By market', mk.map(([k, n]) => ['#mk=' + k, n])],
      ['Big picture', [['#markets=macro', 'Rates, FX, commodities'], ['#markets=sectors', 'Sectors and industries'], ['#markets=econ', 'Economy: US & Singapore'], ['#calendar', 'Earnings calendar']]],
      ['Key indices', [['#i-^GSPC', 'S&P 500'], ['#i-^IXIC', 'Nasdaq'], ['#i-^STI', 'Straits Times Index'], ['#i-^N225', 'Nikkei 225'], ['#i-^HSI', 'Hang Seng'], ['#i-000001.SS', 'Shanghai Composite']]],
      ['Research tools', [['#radar', 'Opportunity Radar'], ['#scan', 'Opportunity scanner'], ['#bt', 'Strategy backtester']]]],
    '#news': [['News', [['#news', 'Top stories']]],
      ['By topic', ['Fed & rates', 'Earnings', 'Tech & AI', 'Energy & commodities', 'Crypto', 'Singapore', 'Deals'].map(t => ['#news=' + t + '@n-feed', t])]],
    '#sim': [['Practice with paper money', [['#sim', 'Practice portfolio (US$1M)'], ['#sim=auto', 'My autopilot'], ['#sim=auto@a-rules', 'Autopilot rules']]]],
    '#desk': [['My money', [['#desk', 'My desk overview'], ['#pf', 'My real portfolio'], ['#pf@pfrisk', 'Portfolio risk analysis']]],
      ['My research', [['#journal', 'Research journal'], ['#alerts', 'Price and verdict alerts']]],
      ['My settings', [['#me', 'Investor preferences'], ['#me@avoid', 'Avoid list'], ['#account', 'Account and security']]]],
    '#help': [['Start here', [['#help@j-begin', "Beginner's guide"], ['#help@j-how', 'How to analyse a stock'], ['#help@j-start', 'Where everything is'], ['#help@j-install', 'Install as an app'], ['#help@j-chat', 'Message the admin']]],
      ['Glossary: the basics', [['#help@j-g0', 'Investing basics'], ['#help@j-g1', 'Verdicts and scores'], ['#help@j-g2', 'Valuation'], ['#help@j-g3', 'Profitability and growth'], ['#help@j-g4', 'Financial health'], ['#help@j-g5', 'Price, trend and trading'], ['#help@j-g6', 'Risk']]],
      ['Glossary: income, funds, markets', [['#help@j-g7', 'Dividends and income'], ['#help@j-g8', 'Funds and ETFs'], ['#help@j-g9', 'Options'], ['#help@j-g10', 'Simulator and autopilot'], ['#help@j-g11', 'Markets and the economy']]],
      ['How verdicts work', [['#help@j-ev', 'Live scoreboard'], ['#help@j-bt', 'Back-tested evidence'], ['#help=j-ab', 'Engine upgrade tests'], ['#lab', 'Forecast model tests'], ['#help@j-me', 'Methods and research']]],
      ['Glossary: advanced', [['#help@j-g12', 'Charts and indicators'], ['#help@j-g13', 'Valuation models'], ['#help@j-g14', 'Risk measures'], ['#help@j-g15', 'Forecasts and testing'], ['#help@j-g16', 'Economy'], ['#help@j-g17', 'Backtesting and portfolio']]]]};
  const CTA = {'#home': ['Practise any idea with US$1M of paper money', '#sim', 'Open simulator'], '#sim': ['Your autopilot trades by your rules', '#sim=auto@a-rules', 'Set my rules'], '#desk': ['Everything you track, on one page', '#desk', 'Open my desk'],
    '#help': ['Stuck? Ask the admin directly', '#help@j-chat', 'Send a message'], '#explore': ['Filter out what you never want to see', '#me@avoid', 'Edit avoid list'], '#markets': ['Tap any sector row to see its stocks', '#markets=sectors', 'Open sector map'],
    '#news': ['Every story says what it means for the stocks it names', '#news', 'Read top stories']};
  [...nav.querySelectorAll(':scope > a')].forEach(x => {
    const cols = M[x.getAttribute('href')]; if (!cols) return;
    const w = document.createElement('div'); w.className = 'mm'; x.replaceWith(w); w.appendChild(x);
    x.setAttribute('aria-haspopup', 'true'); x.setAttribute('aria-expanded', 'false');
    const c = null;   // menu footer promos removed: the menus list pages only
    w.insertAdjacentHTML('beforeend', `<div class="mmp" role="menu"><div class="mmc">${cols.map(([h, L]) => `<div class="mcol"><div class="mh">${esc(h)}</div>${L.map(([href, l]) => `<a role="menuitem" href="${esc(href)}">${esc(l)}</a>`).join('')}</div>`).join('')}</div>${c ? `<div class="mcta"><span>${esc(c[0])}</span><a href="${esc(c[1])}" class="mbtn">${esc(c[2])}</a></div>` : ''}</div>`);
    const open = v => { if (v) $$('.mm.open').forEach(m => { if (m !== w) { m.classList.remove('open'); m.firstChild.setAttribute('aria-expanded', 'false'); } }); w.classList.toggle('open', v); x.setAttribute('aria-expanded', v); };
    let t; w.addEventListener('mouseenter', () => { if (TOUCH()) return; clearTimeout(t); t = setTimeout(() => open(true), 90); }); w.addEventListener('mouseleave', () => { if (TOUCH()) return; clearTimeout(t); t = setTimeout(() => open(false), 160); });
    w.addEventListener('focusin', () => { if (!TOUCH()) open(true); }); w.addEventListener('focusout', e => { if (!TOUCH() && !w.contains(e.relatedTarget)) open(false); });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); x.focus(); } });
    w.querySelector('.mmp').addEventListener('click', e => { if (e.target.closest('a')) open(false); });
    // touch screens (iPad, phones in landscape): the first tap opens the menu, a second tap on the same tab goes to its page
    x.addEventListener('pointerdown', () => { x._was = w.classList.contains('open'); });
    x.addEventListener('click', e => { if (TOUCH() && !x._was) { e.preventDefault(); open(true); x._was = true; } });
  });
  document.addEventListener('click', e => { if (TOUCH() && !e.target.closest('.mm')) $$('.mm.open').forEach(m => { m.classList.remove('open'); m.firstChild.setAttribute('aria-expanded', 'false'); }); });
  // phones and narrow tablets: bottom tabs open a sheet with the same sections as the desktop menus
  const NAMES = {'#home': 'Today', '#markets': 'Markets', '#news': 'News', '#sim': 'Simulator', '#desk': 'My desk', '#help': 'Help'};
  let sheet = $('#msheet'); if (!sheet) { sheet = document.createElement('div'); sheet.id = 'msheet'; sheet.hidden = true; document.body.appendChild(sheet); }
  const closeSheet = () => { sheet.hidden = true; sheet.dataset.k = ''; document.body.classList.remove('sheet-open'); };
  sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('a') || e.target.closest('.shx')) closeSheet(); });
  $$('.btab a').forEach(b => b.addEventListener('click', e => {
    const h = b.getAttribute('href'), cols = M[h]; if (!cols) { closeSheet(); return; }
    if (!sheet.hidden && sheet.dataset.k === h) { closeSheet(); return; }   // second tap: go to the page itself
    e.preventDefault(); sheet.dataset.k = h;
    sheet.innerHTML = `<div class="shp" role="dialog" aria-label="${esc(NAMES[h] || '')} sections"><div class="row between" style="margin-bottom:8px"><b style="font-size:17px">${esc(NAMES[h] || '')}</b><button type="button" class="ghost shx" aria-label="Close">✕</button></div>
      <a class="pri shgo" href="${esc(h)}">Open ${esc(NAMES[h] || 'page')} ›</a>${cols.map(([hd, L]) => `<div class="shh">${esc(hd)}</div><div class="shl">${L.map(([href, l]) => `<a href="${esc(href)}">${esc(l)}</a>`).join('')}</div>`).join('')}</div>`;
    sheet.hidden = false; document.body.classList.add('sheet-open');
  }));
  window.addEventListener('hashchange', closeSheet);
  window.addEventListener('hashchange', () => $$('.mm.open').forEach(m => m.classList.remove('open')));
}
const TOUCH = () => matchMedia('(hover: none), (pointer: coarse)').matches;
function autoRun() { if (!D.meta) return; const log = autopilot(); if (log && log.length) setTimeout(() => toast(`Autopilot: ${log.slice(0, 4).join(', ')}${log.length > 4 ? '…' : ''}`), 800); }
window.IDK = {installHTML, liveNews, GUIDE, typeOf, avoided, avoidWhy, prefOK, prefNote, $, $$, goTo, topGap, GL, INDT, SMAT, TYPED, get LEARN() { return LEARN; }, toggleLearn: () => { LEARN = !LEARN; store.set('id_learn', LEARN); main.querySelectorAll('[data-lrn]').forEach(e => { delete e.dataset.lrn; e.classList.remove('lrn'); e.removeAttribute('title'); }); learnMark(); toast(LEARN ? 'Learn mode: tap any underlined term to see what it means' : 'Pro mode: explanations hidden'); }, twoScores, scoreWord, SWN, url, logo, pill, quoteRow, D, get BY() { return BY; }, detail, fx, main, autoRun, setHH, ptype, store, ROUTES, esc, pill, toast, px, pc, cls, num, REG, cur: null, route: () => route(), view: () => location.hash, get BY() { return BY; }, get D() { return D; }, get SIMK() { return SIMK; }};
boot();
})();
