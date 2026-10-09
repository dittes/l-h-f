/* ==================================================================
   BODENATLAS v2 — Schlaggeometrie und Relief
   Geometrie: Längsachse, Breite, Ausrichtung, Kompaktheit, Seitenlängen.
   Relief: Terrarium-Höhenkacheln (AWS Open Data) im Browser dekodieren,
   Höhe/Neigung/Exposition für alle Rasterzellen im Schlag, Profile.
   ================================================================== */
window.Terrain = (function () {
  'use strict';

  const R = 6378137;
  const rad = d => d * Math.PI / 180;

  /* Lokale ebene Koordinaten in Metern um einen Bezugspunkt */
  function local(c0) {
    const kx = 111320 * Math.cos(rad(c0[1])), ky = 110540;
    return {
      to: c => [(c[0] - c0[0]) * kx, (c[1] - c0[1]) * ky],
      from: p => [c0[0] + p[0] / kx, c0[1] + p[1] / ky]
    };
  }

  /* ------------------------------------------------ Geometrie */
  function geometry(field) {
    const outer = Geo.polygons(field.geometry).map(p => p[0]);
    const L = local(field.center);
    let verts = outer.flatMap(r => r.slice(0, -1));
    if (verts.length > 400) { const k = Math.ceil(verts.length / 400); verts = verts.filter((_, i) => i % k === 0); }
    const pv = verts.map(L.to);

    // Längsachse = größter Abstand zweier Eckpunkte
    let best = [0, 0], bl = 0;
    for (let i = 0; i < pv.length; i++) for (let j = i + 1; j < pv.length; j++) {
      const d = Math.hypot(pv[i][0] - pv[j][0], pv[i][1] - pv[j][1]);
      if (d > bl) { bl = d; best = [i, j]; }
    }
    const a = pv[best[0]], b = pv[best[1]];
    const ux = (b[0] - a[0]) / (bl || 1), uy = (b[1] - a[1]) / (bl || 1);
    const nx = -uy, ny = ux;
    const proj = pv.map(p => p[0] * nx + p[1] * ny);
    const width = Math.max(...proj) - Math.min(...proj);
    let bearing = (Math.atan2(ux, uy) * 180 / Math.PI + 360) % 180;     // Achse: 0–180°

    // Querachse durch den Schwerpunkt, auf den Schlag beschnitten
    const steps = 240, half = Math.max(width, bl) * 0.75;
    let first = null, last = null;
    for (let k = 0; k <= steps; k++) {
      const t = -half + 2 * half * k / steps;
      const c = L.from([nx * t, ny * t]);
      if (Geo.contains(field.geometry, c)) { if (first == null) first = t; last = t; }
    }
    const cross = first != null && last > first ? [L.from([nx * first, ny * first]), L.from([nx * last, ny * last])] : null;

    // Seitenlängen aller Außenkanten
    const edges = [];
    outer.forEach(r => { for (let i = 0; i < r.length - 1; i++) edges.push({ a: r[i], b: r[i + 1], len: Geo.dist(r[i], r[i + 1]) }); });
    const per = field.perimeter || edges.reduce((s, e) => s + e.len, 0);
    const labelled = edges.slice().sort((x, y) => y.len - x.len).filter(e => e.len >= per * 0.03).slice(0, 14);
    labelled.forEach(e => { e.label = Math.round(e.len) + ' m'; });

    return {
      length: bl, width, bearing,
      axis: [verts[best[0]], verts[best[1]]], cross,
      compactness: per ? 4 * Math.PI * field.area / (per * per) : null,
      vertices: outer.reduce((s, r) => s + r.length - 1, 0),
      edges, longest: edges.reduce((m, e) => Math.max(m, e.len), 0)
    };
  }

  /* ------------------------------------------------ Höhenmodell */
  const TILE = z => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/{x}/{y}.png`;
  const tx = (lon, z) => (lon + 180) / 360 * Math.pow(2, z);
  const ty = (lat, z) => { const s = Math.sin(rad(lat)); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * Math.pow(2, z); };

  function loadImg(url) {
    return new Promise((ok, err) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => ok(im); im.onerror = () => err(new Error('tile ' + url));
      im.src = url;
    });
  }

  async function grid(bbox) {
    const [w, s, e, n] = bbox;
    let z = 14;
    const span = () => [Math.floor(tx(e, z)) - Math.floor(tx(w, z)) + 1, Math.floor(ty(s, z)) - Math.floor(ty(n, z)) + 1];
    while (z > 9 && span()[0] * span()[1] > 9) z--;
    const x0 = Math.floor(tx(w, z)), y0 = Math.floor(ty(n, z));
    const [nx, ny] = span();
    const cv = document.createElement('canvas');
    cv.width = nx * 256; cv.height = ny * 256;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const jobs = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      jobs.push(loadImg(TILE(z).replace('{x}', x0 + i).replace('{y}', y0 + j)).then(im => g.drawImage(im, i * 256, j * 256)));
    }
    await Promise.all(jobs);
    const px = g.getImageData(0, 0, cv.width, cv.height).data;
    const elev = new Float32Array(cv.width * cv.height);
    for (let k = 0; k < elev.length; k++) elev[k] = px[k * 4] * 256 + px[k * 4 + 1] + px[k * 4 + 2] / 256 - 32768;
    const W = cv.width, H = cv.height, N = Math.pow(2, z);
    return {
      z, W, H, elev,
      lonOf: i => (x0 + (i + 0.5) / 256) / N * 360 - 180,
      latOf: j => { const yy = Math.PI * (1 - 2 * (y0 + (j + 0.5) / 256) / N); return Math.atan(Math.sinh(yy)) * 180 / Math.PI; },
      at: (lon, lat) => {   // bilinear
        const fx = (tx(lon, z) - x0) * 256 - 0.5, fy = (ty(lat, z) - y0) * 256 - 0.5;
        const i = Math.floor(fx), j = Math.floor(fy);
        if (i < 0 || j < 0 || i + 1 >= W || j + 1 >= H) return null;
        const dx = fx - i, dy = fy - j, E = (a, b) => elev[b * W + a];
        return E(i, j) * (1 - dx) * (1 - dy) + E(i + 1, j) * dx * (1 - dy) + E(i, j + 1) * (1 - dx) * dy + E(i + 1, j + 1) * dx * dy;
      }
    };
  }

  function sampleLine(G, a, b, n) {
    const len = Geo.dist(a, b), out = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      out.push([len * t, G.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)]);
    }
    return out;
  }

  const SLOPE_CLASSES = [2, 5, 10, 18];     // Grenzen in %

  async function relief(field, geo) {
    const [w, s, e, n] = field.bbox;
    const G = await grid([w - 0.002, s - 0.002, e + 0.002, n + 0.002]);
    const res = 2 * Math.PI * R * Math.cos(rad(field.center[1])) / (256 * Math.pow(2, G.z));

    // Polygon für die Zugehörigkeitsprüfung ausdünnen, wenn es sehr viele Punkte hat
    let geom = field.geometry;
    const nv = Geo.polygons(geom).reduce((c, p) => c + p[0].length, 0);
    if (nv > 300) {
      const k = Math.ceil(nv / 300);
      const thin = r => { const t = r.filter((_, i) => i % k === 0); t.push(r[r.length - 1]); return t; };
      geom = { type: 'MultiPolygon', coordinates: Geo.polygons(geom).map(p => p.map(thin)) };
    }

    const els = [], slopes = [], cls = new Array(SLOPE_CLASSES.length + 1).fill(0), asp = new Array(8).fill(0);
    let flat = 0;
    const lons = Array.from({ length: G.W }, (_, i) => G.lonOf(i)), lats = Array.from({ length: G.H }, (_, j) => G.latOf(j));
    for (let j = 1; j < G.H - 1; j++) {
      if (lats[j] < s || lats[j] > n) continue;
      for (let i = 1; i < G.W - 1; i++) {
        if (lons[i] < w || lons[i] > e) continue;
        if (!Geo.contains(geom, [lons[i], lats[j]])) continue;
        const E = (a, b) => G.elev[b * G.W + a];
        const gx = (E(i + 1, j) - E(i - 1, j)) / (2 * res);        // nach Osten
        const gn = (E(i, j - 1) - E(i, j + 1)) / (2 * res);        // nach Norden
        const sl = Math.hypot(gx, gn) * 100;
        els.push(E(i, j)); slopes.push(sl);
        let c = SLOPE_CLASSES.findIndex(b => sl < b); if (c < 0) c = SLOPE_CLASSES.length; cls[c]++;
        if (sl < 1) flat++;
        else { const az = (Math.atan2(-gx, -gn) * 180 / Math.PI + 360) % 360; asp[Math.round(az / 45) % 8]++; }
      }
    }
    if (!els.length) {       // sehr kleiner Schlag: Mittelpunkt nehmen
      const v = G.at(field.center[0], field.center[1]);
      if (v != null) { els.push(v); slopes.push(0); cls[0]++; flat++; }
    }
    const cnt = els.length || 1;
    const sorted = slopes.slice().sort((a, b) => a - b);
    const q = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null;
    const mean = els.reduce((a, b) => a + b, 0) / cnt;

    return {
      z: G.z, res, cells: els.length,
      elevMin: Math.min(...els), elevMax: Math.max(...els), elevMean: mean,
      slopeMean: slopes.reduce((a, b) => a + b, 0) / cnt, slopeP90: q(0.9), slopeMax: q(0.98),
      slopeClasses: cls.map(c => c / cnt), slopeBounds: SLOPE_CLASSES,
      aspect: asp.map(c => c / cnt), flat: flat / cnt,
      profileLong: sampleLine(G, geo.axis[0], geo.axis[1], 90),
      profileCross: geo.cross ? sampleLine(G, geo.cross[0], geo.cross[1], 60) : null
    };
  }

  return { geometry, relief };
})();
