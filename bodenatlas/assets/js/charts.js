/* ==================================================================
   BODENATLAS v2 — SVG-Diagramme für den Feldbericht
   Reine Funktionen, die SVG-Text liefern. Farben kommen über
   CSS-Klassen (.ch-…) — die App färbt sie dunkel, die Druckfassung hell.
   ================================================================== */
window.Charts = (function () {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);

  /* „schöne" Achsenschritte */
  function niceTicks(lo, hi, n) {
    const span = hi - lo || 1;
    const raw = span / (n || 4);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const fmtTick = (v, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: Math.abs(v) < 1 && v !== 0 ? 2 : 0 }).format(v);

  const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

  /**
   * Liniendiagramm über den Tag des Jahres (0–364).
   * opt: { series: [{ y: [..365], cls, w }], band: { lo, hi }, months, yUnit, W, H, lang, zero, today }
   */
  function doyChart(opt) {
    const W = opt.W || 340, H = opt.H || 160;
    const m = { l: 34, r: 8, t: 8, b: 20 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    let lo = Infinity, hi = -Infinity;
    const scan = arr => arr && arr.forEach(v => { if (v != null && isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } });
    opt.series.forEach(s => scan(s.y));
    if (opt.band) { scan(opt.band.lo); scan(opt.band.hi); }
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (!isFinite(lo)) return '';
    const pad = (hi - lo) * 0.06 || 1;
    if (!opt.zero || lo < 0) lo -= pad;
    hi += pad;
    const ticks = niceTicks(lo, hi, 4);
    lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    const X = d => m.l + (d / 364) * iw;
    const Y = v => m.t + ih - ((v - lo) / (hi - lo)) * ih;
    const path = arr => {
      let d = '', pen = false;
      arr.forEach((v, i) => {
        if (v == null || !isFinite(v)) { if (!opt.connect) pen = false; return; }
        d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1);
        pen = true;
      });
      return d;
    };
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    ticks.forEach(v => { s += `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ch-tick" x="${m.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtTick(v, opt.lang)}</text>`; });
    if (opt.zero && lo < 0) s += `<line class="ch-zero" x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    MONTH_START.forEach((d, i) => { s += `<line class="ch-grid v" x1="${X(d)}" x2="${X(d)}" y1="${m.t}" y2="${m.t + ih}"/><text class="ch-tick" x="${X(d + 15)}" y="${H - 6}" text-anchor="middle">${esc(opt.months[i].slice(0, 1))}</text>`; });
    if (opt.band) {
      const up = [], dn = [];
      opt.band.hi.forEach((v, i) => { if (v != null && opt.band.lo[i] != null) { up.push(X(i).toFixed(1) + ',' + Y(v).toFixed(1)); dn.unshift(X(i).toFixed(1) + ',' + Y(opt.band.lo[i]).toFixed(1)); } });
      if (up.length) s += `<polygon class="ch-band" points="${up.concat(dn).join(' ')}"/>`;
    }
    opt.series.forEach(se => {
      const d = path(se.y); if (d) s += `<path class="ch-line ${se.cls}" d="${d}"/>`;
      if (se.dots) se.y.forEach((v, i) => { if (v != null && isFinite(v)) s += `<circle class="ch-pt ${se.cls}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="1.8"/>`; });
    });
    if (opt.today != null) s += `<line class="ch-today" x1="${X(opt.today)}" x2="${X(opt.today)}" y1="${m.t}" y2="${m.t + ih}"/>`;
    if (opt.yUnit) s += `<text class="ch-tick u" x="${m.l}" y="${m.t + 8}" dx="4">${esc(opt.yUnit)}</text>`;
    return s + '</svg>';
  }

  /** Gruppierte Monatsbalken: aktuelles Jahr gegen Mittel */
  function monthBars(opt) {
    const W = opt.W || 340, H = opt.H || 140;
    const m = { l: 34, r: 8, t: 8, b: 20 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const hi = Math.max(1, ...opt.a.filter(v => v != null), ...opt.b.filter(v => v != null));
    const ticks = niceTicks(0, hi * 1.08, 4);
    const top = ticks[ticks.length - 1];
    const Y = v => m.t + ih - (v / top) * ih;
    const gw = iw / 12, bw = gw * 0.36;
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    ticks.forEach(v => { s += `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ch-tick" x="${m.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtTick(v, opt.lang)}</text>`; });
    for (let i = 0; i < 12; i++) {
      const x = m.l + i * gw + gw * 0.12;
      if (opt.b[i] != null) s += `<rect class="ch-bar mean" x="${x}" y="${Y(opt.b[i])}" width="${bw}" height="${Y(0) - Y(opt.b[i])}"><title>${esc(opt.months[i])}: Ø ${f1(opt.b[i])} mm</title></rect>`;
      if (opt.a[i] != null) s += `<rect class="ch-bar cur" x="${x + bw + 1}" y="${Y(opt.a[i])}" width="${bw}" height="${Y(0) - Y(opt.a[i])}"><title>${esc(opt.months[i])}: ${f1(opt.a[i])} mm</title></rect>`;
      s += `<text class="ch-tick" x="${m.l + i * gw + gw / 2}" y="${H - 6}" text-anchor="middle">${esc(opt.months[i].slice(0, 1))}</text>`;
    }
    return s + '</svg>';
  }

  /** Höhenprofil: Distanz (m) gegen Höhe (m) */
  function profile(opt) {
    const W = opt.W || 340, H = opt.H || 120;
    const m = { l: 38, r: 8, t: 8, b: 20 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const pts = opt.pts.filter(p => p[1] != null);
    if (pts.length < 2) return '';
    const len = pts[pts.length - 1][0];
    let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
    const minSpan = 6;   // flaches Gelände nicht künstlich steil zeichnen
    if (hi - lo < minSpan) { const c = (hi + lo) / 2; lo = c - minSpan / 2; hi = c + minSpan / 2; }
    const yt = niceTicks(lo, hi, 3); lo = Math.min(lo, yt[0]); hi = Math.max(hi, yt[yt.length - 1]);
    const xt = niceTicks(0, len, 4);
    const X = d => m.l + (d / len) * iw;
    const Y = v => m.t + ih - ((v - lo) / (hi - lo)) * ih;
    const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('');
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    yt.forEach(v => { s += `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ch-tick" x="${m.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtTick(v, opt.lang)}</text>`; });
    xt.forEach(v => { s += `<text class="ch-tick" x="${X(v)}" y="${H - 6}" text-anchor="middle">${fmtTick(v, opt.lang)}</text>`; });
    s += `<path class="ch-area" d="${line}L${X(len)},${m.t + ih}L${X(0)},${m.t + ih}Z"/><path class="ch-line cur" d="${line}"/>`;
    s += `<text class="ch-tick u" x="${m.l}" y="${m.t + 8}" dx="4">m</text><text class="ch-tick" x="${W - m.r}" y="${H - 6}" text-anchor="end" dy="0">${esc(opt.xUnit || 'm')}</text>`;
    if (opt.labels) s += `<text class="ch-lab" x="${m.l + 3}" y="${m.t + ih - 4}">${esc(opt.labels[0])}</text><text class="ch-lab" x="${W - m.r - 3}" y="${m.t + ih - 4}" text-anchor="end">${esc(opt.labels[1])}</text>`;
    return s + '</svg>';
  }

  /** Waagerechte Anteilsbalken (z. B. Hangneigungsklassen) */
  function shareBars(opt) {
    const W = opt.W || 340, rowH = 18, H = opt.items.length * rowH + 4;
    const lw = 74, iw = W - lw - 44;
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    opt.items.forEach((it, i) => {
      const y = 2 + i * rowH;
      s += `<text class="ch-tick l" x="0" y="${y + 12}">${esc(it.label)}</text>`;
      s += `<rect class="ch-track" x="${lw}" y="${y + 3}" width="${iw}" height="11" rx="2"/>`;
      s += `<rect class="ch-bar ${it.cls || 'cur'}" x="${lw}" y="${y + 3}" width="${Math.max(0, iw * it.v)}" height="11" rx="2"/>`;
      s += `<text class="ch-tick" x="${W}" y="${y + 12}" text-anchor="end">${Math.round(it.v * 100)} %</text>`;
    });
    return s + '</svg>';
  }

  /** Expositionsrose: 8 Sektoren, Radius ~ Flächenanteil */
  function rose(opt) {
    const S = opt.S || 150, c = S / 2, r0 = c - 16;
    const max = Math.max(0.01, ...opt.v);
    let s = `<svg class="ch" viewBox="0 0 ${S} ${S}" role="img" style="max-width:${S}px">`;
    [0.5, 1].forEach(k => { s += `<circle class="ch-grid" cx="${c}" cy="${c}" r="${r0 * k}" fill="none"/>`; });
    opt.v.forEach((v, i) => {
      const a0 = (i * 45 - 22.5 - 90) * Math.PI / 180, a1 = (i * 45 + 22.5 - 90) * Math.PI / 180;
      const r = r0 * Math.sqrt(v / max);
      s += `<path class="ch-sector" d="M${c},${c}L${c + r * Math.cos(a0)},${c + r * Math.sin(a0)}A${r},${r} 0 0 1 ${c + r * Math.cos(a1)},${c + r * Math.sin(a1)}Z"><title>${esc(opt.dirs[i])}: ${Math.round(v * 100)} %</title></path>`;
      const la = (i * 45 - 90) * Math.PI / 180;
      s += `<text class="ch-tick" x="${c + (r0 + 9) * Math.cos(la)}" y="${c + (r0 + 9) * Math.sin(la) + 3}" text-anchor="middle">${esc(opt.dirs[i])}</text>`;
    });
    return s + '</svg>';
  }

  /** Texturdreieck (Ton oben, Sand links unten, Schluff rechts unten) */
  function textureTriangle(opt) {
    const W = opt.W || 240, h = (W - 40) * Math.sqrt(3) / 2, H = h + 34;
    const A = [20, h + 12], B = [W - 20, h + 12], C = [W / 2, 12];     // Sand, Schluff, Ton
    const P = (sand, silt, clay) => { const t = sand + silt + clay || 1; return [(A[0] * sand + B[0] * silt + C[0] * clay) / t, (A[1] * sand + B[1] * silt + C[1] * clay) / t]; };
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" style="max-width:${W}px">`;
    for (let k = 20; k < 100; k += 20) {
      const l1 = [P(100 - k, 0, k), P(0, 100 - k, k)], l2 = [P(k, 0, 100 - k), P(k, 100 - k, 0)], l3 = [P(0, k, 100 - k), P(100 - k, k, 0)];
      [l1, l2, l3].forEach(l => { s += `<line class="ch-grid" x1="${l[0][0]}" y1="${l[0][1]}" x2="${l[1][0]}" y2="${l[1][1]}"/>`; });
    }
    s += `<polygon class="ch-tri" points="${[A, B, C].map(p => p.join(',')).join(' ')}"/>`;
    s += `<text class="ch-tick" x="${C[0]}" y="${C[1] - 3}" text-anchor="middle">${esc(opt.names[2])} 100 %</text>`;
    s += `<text class="ch-tick" x="${A[0]}" y="${A[1] + 12}" text-anchor="start">${esc(opt.names[0])}</text>`;
    s += `<text class="ch-tick" x="${B[0]}" y="${B[1] + 12}" text-anchor="end">${esc(opt.names[1])}</text>`;
    const pts = opt.points.filter(p => p.clay != null && p.silt != null && p.sand != null);
    if (pts.length > 1) s += `<polyline class="ch-line prev" fill="none" points="${pts.map(p => P(p.sand, p.silt, p.clay).join(',')).join(' ')}"/>`;
    pts.forEach((p, i) => {
      const [x, y] = P(p.sand, p.silt, p.clay);
      s += `<circle class="ch-dot d${i}" cx="${x}" cy="${y}" r="4.5"><title>${esc(p.label)}: ${Math.round(p.clay)} / ${Math.round(p.silt)} / ${Math.round(p.sand)} %</title></circle>`;
    });
    return s + '</svg>';
  }

  /** Körnung je Tiefe als gestapelte Balken */
  function grainBars(opt) {
    const W = opt.W || 340, rowH = 22, H = opt.rows.length * rowH + 4;
    const lw = 62, iw = W - lw - 4;
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    opt.rows.forEach((r, i) => {
      const y = 2 + i * rowH;
      s += `<text class="ch-tick l" x="0" y="${y + 14}">${esc(r.label)}</text>`;
      let x = lw;
      [['sand', r.sand], ['silt', r.silt], ['clay', r.clay]].forEach(([k, v]) => {
        if (v == null) return;
        const w = iw * v / 100;
        s += `<rect class="ch-grain ${k}" x="${x}" y="${y + 3}" width="${w}" height="15"/>`;
        if (w > 26) s += `<text class="ch-in" x="${x + w / 2}" y="${y + 14}" text-anchor="middle">${Math.round(v)}</text>`;
        x += w;
      });
    });
    return s + '</svg>';
  }

  /**
   * Tageswerte Niederschlag (Balken) und ET₀ (Linie), Vergangenheit + Vorhersage.
   * opt: { days: [{ d, p, e, f }], today, W, H, lang, labels: { today, unit } }
   */
  function daily(opt) {
    const W = opt.W || 340, H = opt.H || 160, lang = opt.lang;
    const m = { l: 30, r: 6, t: 14, b: 30 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const n = opt.days.length;
    const hi = Math.max(2, ...opt.days.map(d => Math.max(d.p || 0, d.e || 0)));
    const ticks = niceTicks(0, hi * 1.05, 4);
    const top = ticks[ticks.length - 1];
    const bw = iw / n;
    const X = i => m.l + i * bw;
    const Y = v => m.t + ih - (v / top) * ih;
    const ti = opt.days.findIndex(d => d.d === opt.today);
    const fmtD = d => { const dt = new Date(d + 'T12:00:00'); return lang === 'de' ? dt.getDate() + '.' + (dt.getMonth() + 1) + '.' : dt.toLocaleDateString('en', { month: 'short', day: 'numeric' }); };
    let s = `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img">`;
    // Vorhersagebereich hinterlegen
    const fi = opt.days.findIndex(d => d.f);
    if (fi >= 0) s += `<rect class="ch-todaybg" x="${X(fi)}" y="${m.t}" width="${X(n) - X(fi)}" height="${ih}"/>`;
    ticks.forEach(v => { s += `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ch-tick" x="${m.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtTick(v, lang)}</text>`; });
    s += `<text class="ch-tick u" x="${m.l}" y="${m.t - 4}">${esc(opt.labels.unit)}</text>`;
    opt.days.forEach((d, i) => {
      const h = Y(0) - Y(d.p || 0);
      if (h > 0.2) s += `<rect class="ch-rain${d.f ? ' fc' : ''}" x="${(X(i) + bw * 0.14).toFixed(1)}" y="${Y(d.p).toFixed(1)}" width="${(bw * 0.72).toFixed(1)}" height="${h.toFixed(1)}"><title>${d.d}: ${d.p.toFixed(1)} mm · ET₀ ${(d.e || 0).toFixed(1)} mm</title></rect>`;
      // feine Tagesmarke, kräftiger an Wochenanfängen mit Datum
      const major = (n - 1 - i) % 7 === 0 || i === ti;
      s += `<line class="ch-tickmark${major ? ' major' : ''}" x1="${X(i) + bw / 2}" x2="${X(i) + bw / 2}" y1="${Y(0)}" y2="${Y(0) + (major ? 5 : 2.5)}"/>`;
      if (major && (ti < 0 || Math.abs(i - ti) > 2)) s += `<text class="ch-tick" x="${X(i) + bw / 2}" y="${Y(0) + 14}" text-anchor="middle">${fmtD(d.d)}</text>`;
    });
    const seg = (a, b, cls) => { const pts = opt.days.slice(a, b + 1).map((d, k) => `${(X(a + k) + bw / 2).toFixed(1)},${Y(d.e || 0).toFixed(1)}`); if (pts.length > 1) s += `<polyline class="ch-et ${cls}" points="${pts.join(' ')}"/>`; };
    if (fi > 0) { seg(0, fi, ''); seg(fi, n - 1, 'fc'); } else seg(0, n - 1, fi === 0 ? 'fc' : '');
    s += `<line class="ch-zero" x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    if (ti >= 0) {
      const x = X(ti) + bw / 2;
      s += `<line class="ch-today" x1="${x}" x2="${x}" y1="${m.t}" y2="${Y(0)}"/><text class="ch-lab" x="${x}" y="${Y(0) + 14}" text-anchor="middle">${esc(opt.labels.today)}</text>`;
    }
    s += `<text class="ch-tick" x="${X(fi >= 0 ? fi : n) + 3}" y="${m.t + 8}">${esc(opt.labels.forecast || '')}</text>`;
    return s + '</svg>';
  }

  /* ------------------------------------------------ Schlagkarte
     Satellitenkacheln als <img> (kein CORS nötig, funktioniert auch in der
     Druckfassung) plus SVG mit Grenze, Seitenlängen, Nordpfeil, Maßstab. */
  function fieldMap(field, opt) {
    const W = opt.W || 340, H = opt.H || 240, lang = opt.lang;
    const TS = 256;
    const wx = (lon, z) => (lon + 180) / 360 * TS * Math.pow(2, z);
    const wy = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TS * Math.pow(2, z); };
    const [w, s0, e, n] = field.bbox;
    let z = 18;
    while (z > 3 && (wx(e, z) - wx(w, z) > W - 44 || wy(s0, z) - wy(n, z) > H - 44)) z--;
    const cx = (wx(w, z) + wx(e, z)) / 2, cy = (wy(s0, z) + wy(n, z)) / 2;
    const ox = cx - W / 2, oy = cy - H / 2;
    const px = c => [wx(c[0], z) - ox, wy(c[1], z) - oy];

    let tiles = '';
    for (let tx = Math.floor(ox / TS); tx <= Math.floor((ox + W) / TS); tx++) {
      for (let ty = Math.floor(oy / TS); ty <= Math.floor((oy + H) / TS); ty++) {
        tiles += `<img alt="" crossorigin="anonymous" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}" style="position:absolute;left:${(tx * TS - ox).toFixed(1)}px;top:${(ty * TS - oy).toFixed(1)}px;width:${TS}px;height:${TS}px">`;
      }
    }

    /* Liegenschaftskarte als WMS-Bild für genau diesen Ausschnitt; so fein
       angefordert, dass der Dienst Nummern und Wertzahlen beschriftet */
    let over = '';
    if (opt.overlay) {
      const res = 2 * Math.PI * 6378137 / (TS * Math.pow(2, z));
      const x0 = ox * res - Math.PI * 6378137, y1 = Math.PI * 6378137 - oy * res;
      const ex = W * res, ey = H * res;
      const px = Math.min(2048, Math.max(W, Math.ceil(ex / 0.6)));
      const py = Math.round(px * H / W);
      if (ex / px <= 1.35) {
        const q = new URLSearchParams({ service: 'WMS', version: '1.1.1', request: 'GetMap', layers: opt.overlay.both, styles: '', srs: 'EPSG:3857',
          bbox: [x0, y1 - ey, x0 + ex, y1].join(','), width: px, height: py, format: 'image/png', transparent: 'true' });
        over = `<img alt="" crossorigin="anonymous" class="fm-cad" src="${opt.overlay.url}${opt.overlay.url.includes('?') ? '&' : '?'}${q}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">`;
      }
    }

    let svg = `<svg class="fm-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="position:absolute;left:0;top:0">`;
    Geo.polygons(field.geometry).forEach(poly => poly.forEach((ring, ri) => {
      svg += `<path class="fm-poly${ri ? ' hole' : ''}" d="${ring.map((c, i) => (i ? 'L' : 'M') + px(c).map(v => v.toFixed(1)).join(',')).join('')}Z" fill="${ri ? 'none' : field.color}" fill-opacity="${ri ? 0 : 0.14}" stroke="${field.color}" stroke-width="2.6"/>`;
    }));
    /* Seitenlängen: die längsten Kanten beschriften, kurze Stücke weglassen */
    const edges = opt.edges || [];
    const minPx = 34;
    edges.forEach(ed => {
      const a = px(ed.a), b = px(ed.b);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < minPx || !ed.label) return;
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      svg += `<text class="fm-len" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" dy="-4" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})">${esc(ed.label)}</text>`;
    });
    /* Eckpunkte */
    Geo.polygons(field.geometry).forEach(poly => poly[0].slice(0, -1).forEach(c => {
      if (poly[0].length > 60) return;
      const p = px(c); svg += `<circle class="fm-vtx" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.2"/>`;
    }));
    /* Kataster: Flurstücksnummer (weiß) und Boden-/Ackerzahl (gelb) an den Abfragepunkten */
    (opt.labels || []).forEach(l => {
      const p = px(l.c);
      if (p[0] < 8 || p[1] < 8 || p[0] > W - 8 || p[1] > H - 8) return;
      svg += `<circle class="fm-dot ${l.cls}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.8"/><text class="fm-lab ${l.cls}" x="${p[0].toFixed(1)}" y="${(p[1] - 4).toFixed(1)}" text-anchor="middle">${esc(l.text)}</text>`;
    });
    /* Nordpfeil */
    svg += `<g transform="translate(${W - 22},24)"><path class="fm-north" d="M0,-14L6,6L0,2L-6,6Z"/><text class="fm-n" y="18" text-anchor="middle">N</text></g>`;
    /* Maßstab */
    const mpp = 156543.03392 * Math.cos(field.center[1] * Math.PI / 180) / Math.pow(2, z);
    const target = mpp * W * 0.25;
    const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000].reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a);
    const sw = nice / mpp;
    svg += `<g transform="translate(12,${H - 14})"><rect class="fm-scale" x="0" y="0" width="${sw.toFixed(1)}" height="4"/><text class="fm-n l" x="0" y="-4">${nice >= 1000 ? (nice / 1000).toLocaleString(lang) + ' km' : nice + ' m'}</text></g>`;
    svg += '</svg>';
    return `<div class="fm" style="position:relative;width:${W}px;height:${H}px;overflow:hidden">${tiles}${over}${svg}</div>`;
  }

  return { doyChart, daily, monthBars, profile, shareBars, rose, textureTriangle, grainBars, fieldMap, niceTicks };
})();
