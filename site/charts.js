/* Small, dependency-free chart helpers: sparkline, candlesticks, line compare, bars. */
window.Charts = (() => {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
  // light-dark() values resolve through a probe element
  const probe = document.createElement('span'); probe.style.display = 'none'; document.documentElement.appendChild(probe);
  const col = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const fmt = (v, d) => v == null ? '–' : Math.abs(v) >= 1000 ? v.toLocaleString('en-US', {maximumFractionDigits: 0}) : v.toFixed(d ?? (Math.abs(v) < 10 ? 3 : 2));

  function spark(vals, w = 90, h = 28) {
    const v = (vals || []).filter(x => x != null);
    if (v.length < 2) return `<svg viewBox="0 0 ${w} ${h}" class="spk"></svg>`;
    const mn = Math.min(...v), mx = Math.max(...v), c = v[v.length - 1] >= v[0] ? 'var(--up)' : 'var(--dn)';
    const pts = v.map((y, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 2 - (y - mn) / ((mx - mn) || 1) * (h - 4)).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="spk" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function sma(a, n) { const o = []; let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null); } return o; }

  /* Candlestick chart on canvas. rows: [date,o,h,l,c,v]; opts: {lines:{sma20,sma50,sma200}, marks:[{date,dir,label}]} */
  function candles(box, rows, opts = {}) {
    const cv = document.createElement('canvas'); box.innerHTML = ''; box.appendChild(cv);
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.appendChild(tip);
    const all = rows.filter(r => r[4] != null);
    const closesAll = all.map(r => r[4]);
    const S = {20: sma(closesAll, 20), 50: sma(closesAll, 50), 200: sma(closesAll, 200)};
    let hover = -1;
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight, dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
      const n = Math.min(all.length, opts.range || all.length), off = all.length - n, R = all.slice(off);
      if (!R.length) return;
      const line = opts.type === 'line';
      const padR = W < 520 ? 48 : 60, padB = 22, volH = Math.round((H - padB) * 0.18), top = 8;
      const priceH = H - padB - volH - top - 6;
      let lo = Infinity, hi = -Infinity;
      R.forEach(r => { lo = Math.min(lo, line ? r[4] : (r[3] ?? r[4])); hi = Math.max(hi, line ? r[4] : (r[2] ?? r[4])); });
      Object.entries(opts.lines || {}).forEach(([k, on]) => { if (on && S[k]) S[k].slice(off).forEach(v => { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
      (opts.over || []).forEach(o => o.vals.slice(off).forEach(v => { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
      const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
      const cw = (W - padR) / n, X = i => i * cw + cw / 2, Y = v => top + (1 - (v - lo) / (hi - lo)) * priceH;
      const up = col('--up'), dn = col('--dn'), ln = col('--ln'), mut = col('--mut'), ink = col('--ink');
      g.font = '11px "IBM Plex Mono", monospace'; g.fillStyle = mut; g.strokeStyle = ln; g.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Y(v); g.beginPath(); g.moveTo(0, y); g.lineTo(W - padR, y); g.stroke(); g.fillText(fmt(v), W - padR + 4, y + 4); }
      const nl = W < 520 ? 3 : 6; g.textAlign = 'center';
      for (let k = 0; k < nl; k++) { const i = Math.round(k * (n - 1) / (nl - 1 || 1)); g.fillText(opts.intra ? R[i][0] : R[i][0].slice(2), Math.min(Math.max(X(i), 24), W - padR - 24), H - 6); }
      g.textAlign = 'left';
      const vmax = Math.max(...R.map(r => r[5] || 0)) || 1, vy = H - padB;
      R.forEach((r, i) => {
        const isUp = r[4] >= (r[1] ?? r[4]);
        g.fillStyle = (isUp ? up : dn) + ''; g.globalAlpha = .35;
        const vh = (r[5] || 0) / vmax * volH; g.fillRect(X(i) - Math.max(cw * .35, .5), vy - vh, Math.max(cw * .7, 1), vh); g.globalAlpha = 1;
      });
      if (line) {
        g.strokeStyle = R[R.length - 1][4] >= R[0][4] ? up : dn; g.lineWidth = 2; g.beginPath();
        R.forEach((r, i) => { const y = Y(r[4]); i ? g.lineTo(X(i), y) : g.moveTo(X(i), y); }); g.stroke();
      } else R.forEach((r, i) => {
        const o = r[1] ?? r[4], c = r[4], h = r[2] ?? Math.max(o, c), l = r[3] ?? Math.min(o, c), isUp = c >= o;
        g.strokeStyle = g.fillStyle = isUp ? up : dn;
        g.beginPath(); g.moveTo(X(i), Y(h)); g.lineTo(X(i), Y(l)); g.stroke();
        const bw = Math.max(cw * .64, 1), y1 = Y(Math.max(o, c)), y2 = Y(Math.min(o, c));
        g.fillRect(X(i) - bw / 2, y1, bw, Math.max(y2 - y1, 1));
      });
      if (opts.vprof) {   // volume profile: horizontal bars of volume traded at each price band
        const P = opts.vprof, mx = Math.max(...P.b) || 1; g.globalAlpha = .22;
        P.b.forEach((v, i) => { const y1 = Y(P.lo + (i + 1) * P.w), y2 = Y(P.lo + i * P.w); g.fillStyle = i === P.b.indexOf(mx) ? col('--br') : mut; g.fillRect(0, y1, v / mx * (W - padR) * .28, Math.max(y2 - y1 - 1, 1)); });
        g.globalAlpha = 1;
      }
      // level labels: shortened on narrow charts and never drawn on top of each other
      const narrow = W < 520, used = [];
      (opts.hlines || []).forEach(h => { if (h.px < lo || h.px > hi) return; const y = Y(h.px); g.strokeStyle = h.c; g.lineWidth = 1; g.setLineDash(h.dash || [4, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(W - padR, y); g.stroke(); g.setLineDash([]);
        if (!h.label) return;
        const t = narrow ? String(h.label).replace(/^support /, 'S ').replace(/^resistance /, 'R ') : h.label;
        if (used.some(u => Math.abs(u - y) < 12)) return; used.push(y);
        const tw = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(2, y - 13, tw + 6, 12); g.fillStyle = h.c; g.fillText(t, 5, y - 3); });
      (opts.over || []).forEach(o => { g.strokeStyle = o.c; g.lineWidth = o.w || 1.3; g.setLineDash(o.dash || []); g.beginPath(); let st = false;
        o.vals.slice(off).forEach((v, i) => { if (v == null) { st = false; return; } st ? g.lineTo(X(i), Y(v)) : (g.moveTo(X(i), Y(v)), st = true); }); g.stroke(); g.setLineDash([]); });
      const lc = {20: '#8b7cf6', 50: '#f59e0b', 200: '#38bdf8'};
      Object.entries(opts.lines || {}).forEach(([k, on]) => {
        if (!on || !S[k]) return; g.strokeStyle = lc[k]; g.lineWidth = 1.5; g.beginPath(); let st = false;
        S[k].slice(off).forEach((v, i) => { if (v == null) return; st ? g.lineTo(X(i), Y(v)) : (g.moveTo(X(i), Y(v)), st = true); }); g.stroke();
      });
      (opts.marks || []).forEach(mk => {
        const i = R.findIndex(r => r[0] === mk.date); if (i < 0) return;
        const r = R[i], bull = mk.dir === 'bull', y = bull ? Y(r[3] ?? r[4]) + 14 : Y(r[2] ?? r[4]) - 14;
        g.fillStyle = bull ? up : mk.dir === 'bear' ? dn : mut; g.beginPath();
        if (bull) { g.moveTo(X(i), y - 8); g.lineTo(X(i) - 6, y + 2); g.lineTo(X(i) + 6, y + 2); } else { g.moveTo(X(i), y + 8); g.lineTo(X(i) - 6, y - 2); g.lineTo(X(i) + 6, y - 2); }
        g.fill();
      });
      if (hover >= 0 && hover < n) {
        const r = R[hover]; g.strokeStyle = mut; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(hover), top); g.lineTo(X(hover), H - padB); g.stroke(); g.setLineDash([]);
        const prev = hover > 0 ? R[hover - 1][4] : null, ch = prev ? (r[4] / prev - 1) * 100 : null;
        tip.hidden = false;
        const ovl = (opts.over || []).filter(o => o.name && o.vals[off + hover] != null).map(o => `${o.name} ${fmt(o.vals[off + hover])}`);
        const sl = Object.entries(opts.lines || {}).filter(([k, on]) => on && S[k] && S[k][off + hover] != null).map(([k]) => `SMA ${k} ${fmt(S[k][off + hover])}`);
        tip.textContent = `${r[0]}  ${ch == null ? '' : (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%'}\nO ${fmt(r[1])}  H ${fmt(r[2])}\nL ${fmt(r[3])}  C ${fmt(r[4])}\nVol ${(r[5] || 0).toLocaleString()}${[...sl, ...ovl].length ? '\n' + [...sl, ...ovl].join('\n') : ''}`;
        tip.style.left = (X(hover) > W / 2 ? 8 : W - padR - tip.offsetWidth - 8) + 'px';
      } else tip.hidden = true;
      box._n = n; box._cw = cw;
    };
    const pick = e => { const r = cv.getBoundingClientRect(); hover = Math.floor((e.clientX - r.left) / (box._cw || 1)); draw(); };
    cv.onpointermove = pick; cv.onpointerdown = pick; cv.onpointerleave = () => { hover = -1; draw(); };
    if (!(box instanceof Element)) return {redraw() {}, setData() {}, destroy() {}}; const ro = new ResizeObserver(draw); ro.observe(box); draw();
    return {redraw: o => { Object.assign(opts, o); draw(); }};
  }

  /* Multi-line % change chart. series: [{name, color, pts:[[date,val]...]}] rebased to 0% at start */
  function compare(box, series, opts = {}) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return;
      const padR = 52, padB = 22, top = 10;
      const S = series.map(s => { const b = s.pts.find(p => p[1] != null)?.[1]; return {...s, r: s.pts.map(p => [p[0], p[1] == null || !b ? null : (p[1] / b - 1) * 100])}; });
      const all = S.flatMap(s => s.r.map(p => p[1]).filter(v => v != null)); if (!all.length) { box.innerHTML = '<div class="empty">No data</div>'; return; }
      let lo = Math.min(0, ...all), hi = Math.max(0, ...all); const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
      const n = Math.max(...S.map(s => s.r.length));
      const X = i => i / (n - 1 || 1) * (W - padR), Y = v => top + (1 - (v - lo) / (hi - lo)) * (H - top - padB);
      let o = '';
      for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; o += `<line x1="0" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--ln)"/><text x="${W - padR + 4}" y="${Y(v) + 4}" font-size="11" fill="var(--mut)" font-family="IBM Plex Mono">${v.toFixed(0)}%</text>`; }
      o += `<line x1="0" x2="${W - padR}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mut)" stroke-dasharray="3 3"/>`;
      S.forEach(s => {
        const off = n - s.r.length;
        const d = s.r.map((p, i) => p[1] == null ? null : `${X(i + off).toFixed(1)},${Y(p[1]).toFixed(1)}`).filter(Boolean).join(' ');
        o += `<polyline points="${d}" fill="none" stroke="${s.color}" stroke-width="${s.bold ? 2.6 : 1.7}" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
      });
      const ref = S[0].r; const nl = W < 520 ? 3 : 5;
      for (let k = 0; k < nl; k++) { const i = Math.round(k * (ref.length - 1) / (nl - 1)); o += `<text x="${Math.min(Math.max(X(i), 20), W - padR - 20)}" y="${H - 5}" font-size="11" fill="var(--mut)" text-anchor="middle">${(ref[i] || [''])[0].slice(2)}</text>`; }
      box.innerHTML = `<svg xmlns="${svgNS}" role="img" aria-label="${opts.label || 'Performance comparison'}">${o}</svg>`;
    };
    if (!(box instanceof Element)) return {redraw() {}, setData() {}, destroy() {}}; const ro = new ResizeObserver(draw); ro.observe(box); draw();
  }

  /* Vertical grouped bars. groups: [{label, vals:[{v,color,name}]}] */
  function bars(box, groups, opts = {}) {
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return;
      const vals = groups.flatMap(g => g.vals.map(x => x.v)).filter(v => v != null);
      if (!vals.length) { box.innerHTML = '<div class="empty">No data</div>'; return; }
      const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), padB = 22, top = 16;
      const Y = v => top + (1 - (v - lo) / ((hi - lo) || 1)) * (H - top - padB);
      const gw = W / groups.length, k = groups[0].vals.length, bw = Math.min(28, gw * .7 / k);
      let o = `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mut)"/>`;
      groups.forEach((g, gi) => {
        g.vals.forEach((x, i) => {
          if (x.v == null) return; const cx = gi * gw + gw / 2 + (i - (k - 1) / 2) * (bw + 3), y = Y(Math.max(0, x.v)), h = Math.abs(Y(x.v) - Y(0));
          o += `<rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${Math.max(h, 1)}" rx="3" fill="${x.color}"><title>${x.name}: ${opts.fmt ? opts.fmt(x.v) : x.v}</title></rect>`;
          if (W > 420) o += `<text x="${cx}" y="${x.v >= 0 ? y - 4 : y + h + 12}" font-size="10.5" text-anchor="middle" fill="var(--mut)" font-family="IBM Plex Mono">${opts.fmt ? opts.fmt(x.v) : x.v}</text>`;
        });
        o += `<text x="${gi * gw + gw / 2}" y="${H - 5}" font-size="11.5" fill="var(--mut)" text-anchor="middle">${g.label}</text>`;
      });
      box.innerHTML = `<svg role="img" aria-label="${opts.label || 'Bar chart'}">${o}</svg>`;
    };
    if (!(box instanceof Element)) return {redraw() {}, setData() {}, destroy() {}}; const ro = new ResizeObserver(draw); ro.observe(box); draw();
  }

  function gauge(score, color) {
    const s = Math.max(0, Math.min(100, score || 0)), a = Math.PI * (1 - s / 100), r = 34, cx = 42, cy = 46;
    const x = cx + r * Math.cos(a), y = cy - r * Math.sin(a);
    return `<svg viewBox="0 0 84 60" class="gauge" role="img" aria-label="Score ${s} out of 100"><path d="M8 46 A34 34 0 0 1 76 46" fill="none" stroke="var(--soft2)" stroke-width="9" stroke-linecap="round"/><path d="M8 46 A34 34 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"/><text x="42" y="44" text-anchor="middle" font-family="IBM Plex Mono" font-weight="600" font-size="19" fill="var(--ink)">${Math.round(s)}</text><text x="42" y="57" text-anchor="middle" font-size="9" fill="var(--mut)">/100</text></svg>`;
  }
  /* Donut (pie) chart. items: [{name, v, color}] */
  function donut(box, items, opts = {}) {
    const tot = items.reduce((a, x) => a + (x.v > 0 ? x.v : 0), 0) || 1;
    let a0 = -Math.PI / 2, o = '';
    const R = 80, r = 50, cx = 100, cy = 100;
    items.forEach(x => {
      if (!(x.v > 0)) return;
      const a1 = a0 + x.v / tot * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
      o += `<path d="M${p(R, a0)} A${R},${R} 0 ${large} 1 ${p(R, a1 - 0.0001)} L${p(r, a1 - 0.0001)} A${r},${r} 0 ${large} 0 ${p(r, a0)} Z" fill="${x.color}" stroke="var(--card)" stroke-width="1.5" ${opts.click ? `style="cursor:pointer" data-k="${x.name.replace(/"/g, '&quot;')}"` : ''}><title>${x.name}: ${(x.v / tot * 100).toFixed(1)}%</title></path>`;
      a0 = a1;
    });
    o += `<text x="100" y="96" text-anchor="middle" font-size="12" fill="var(--mut)">${opts.center1 || ''}</text><text x="100" y="114" text-anchor="middle" font-size="15" font-weight="600" fill="var(--ink)" font-family="IBM Plex Mono,monospace">${opts.center2 || ''}</text>`;
    box.innerHTML = `<svg viewBox="0 0 200 200" style="width:100%;max-width:240px;height:auto;display:block;margin:auto" role="img" aria-label="${opts.label || 'Share chart'}">${o}</svg>`;
    if (opts.click) box.onclick = e => { const k = e.target.closest('[data-k]'); if (k) opts.click(k.dataset.k); };
  }

  /* Squarified treemap. items: [{name, v (size), c (value for colour, e.g. % change), sub}] */
  function treemap(box, items, opts = {}) {
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return;
      const data = items.filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      const tot = data.reduce((a, x) => a + x.v, 0) || 1;
      const rects = [];
      const worst = (row, w) => { const s = row.reduce((a, x) => a + x.a, 0), mx = Math.max(...row.map(x => x.a)), mn = Math.min(...row.map(x => x.a)); return Math.max(w * w * mx / (s * s), s * s / (w * w * mn)); };
      let x = 0, y = 0, w = W, h = H, rest = data.map(d => ({...d, a: d.v / tot * W * H}));
      while (rest.length) {
        const side = Math.min(w, h); let row = [rest[0]], i = 1;
        while (i < rest.length && worst([...row, rest[i]], side) <= worst(row, side)) { row.push(rest[i]); i++; }
        const s = row.reduce((a, r) => a + r.a, 0), thick = s / side;
        let off = 0;
        row.forEach(r => { const len = r.a / thick; if (w >= h) rects.push({...r, x, y: y + off, w: thick, h: len}); else rects.push({...r, x: x + off, y, w: len, h: thick}); off += len; });
        if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
        rest = rest.slice(i);
      }
      const sc = opts.scale || 3;
      const colr = c => { if (c == null) return 'var(--soft2)'; const t = Math.max(-1, Math.min(1, c / sc)); return t >= 0 ? `color-mix(in srgb, var(--up) ${Math.round(25 + t * 70)}%, var(--soft2))` : `color-mix(in srgb, var(--dn) ${Math.round(25 - t * 70)}%, var(--soft2))`; };
      box.innerHTML = rects.map(r => {
        const big = r.w > 70 && r.h > 38, mid = r.w > 44 && r.h > 22;
        return `<div class="tm${opts.sel ? (r.name === opts.sel ? ' tmsel' : ' tmdim') : ''}" data-k="${String(r.name).replace(/"/g, '&quot;')}" title="${String(r.name).replace(/"/g, '&quot;')}: ${r.c == null ? '–' : (r.c > 0 ? '+' : '') + r.c.toFixed(2) + '%'}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;background:${colr(r.c)}">${mid ? `<b>${r.label || r.name}</b>` : ''}${big ? `<span>${r.c == null ? '–' : (r.c > 0 ? '+' : '') + r.c.toFixed(2) + '%'}</span>` : ''}</div>`;
      }).join('');
    };
    if (opts.click) box.onclick = e => { const k = e.target.closest('[data-k]'); if (k) opts.click(k.dataset.k); };
    if (!(box instanceof Element)) return {redraw() {}, setData() {}, destroy() {}}; const ro = new ResizeObserver(draw); ro.observe(box); draw();
  }
  return {spark, candles, compare, bars, gauge, sma, col, donut, treemap};
})();
