/* ==================================================================
   BODENATLAS v2 — Geometrie und Dateiimport
   Flächen- und Längenberechnung auf der Kugel, Schwerpunkt,
   Umrechnung aus UTM/Web-Mercator, Einlesen von GeoJSON, KML, GPX
   und Shapefile (.zip). Keine Abhängigkeit von der Karte.
   ================================================================== */
window.Geo = (function () {
  'use strict';

  const R = 6378137;
  const rad = d => d * Math.PI / 180;
  const deg = r => r * 180 / Math.PI;

  /* ------------------------------------------------ Bibliotheken bei Bedarf */
  const _scripts = {};
  function loadScript(src) {
    if (_scripts[src]) return _scripts[src];
    _scripts[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve;
      s.onerror = () => { delete _scripts[src]; reject(new Error('Script failed: ' + src)); };
      document.head.appendChild(s);
    });
    return _scripts[src];
  }
  const LIB = {
    togeojson: 'https://unpkg.com/@tmcw/togeojson@7.1.2/dist/togeojson.umd.js',
    shp: 'https://unpkg.com/shpjs@6.2.0/dist/shp.min.js'
  };

  /* ------------------------------------------------ Messen */
  /** Fläche eines Rings in m² (sphärisch, nach Chamberlain & Duquette) */
  function ringArea(ring) {
    let a = 0;
    for (let i = 0, n = ring.length; i < n - 1; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
      a += rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
    }
    return Math.abs(a * R * R / 2);
  }
  function polygons(geom) {
    if (!geom) return [];
    if (geom.type === 'Polygon') return [geom.coordinates];
    if (geom.type === 'MultiPolygon') return geom.coordinates;
    return [];
  }
  /** Fläche in m², Löcher abgezogen */
  function area(geom) {
    return polygons(geom).reduce((s, p) =>
      s + ringArea(p[0]) - p.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
  }
  function dist(a, b) {
    const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  /** Umfang der Außenringe in m */
  function perimeter(geom) {
    return polygons(geom).reduce((s, p) => {
      const r = p[0]; let l = 0;
      for (let i = 0; i < r.length - 1; i++) l += dist(r[i], r[i + 1]);
      return s + l;
    }, 0);
  }
  function bbox(geom) {
    let w = 180, s = 90, e = -180, n = -90;
    polygons(geom).forEach(p => p[0].forEach(([x, y]) => {
      if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
    }));
    return [w, s, e, n];
  }
  /** Flächenschwerpunkt (lokal eben gerechnet — für Feldgrößen genau genug).
      Liegt er außerhalb (L-förmige Schläge), wird ein Innenpunkt gesucht. */
  function centroid(geom) {
    let ax = 0, ay = 0, at = 0;
    polygons(geom).forEach(p => {
      const r = p[0];
      for (let i = 0; i < r.length - 1; i++) {
        const [x1, y1] = r[i], [x2, y2] = r[i + 1];
        const f = x1 * y2 - x2 * y1;
        ax += (x1 + x2) * f; ay += (y1 + y2) * f; at += f;
      }
    });
    let c = at ? [ax / (3 * at), ay / (3 * at)] : [(bbox(geom)[0] + bbox(geom)[2]) / 2, (bbox(geom)[1] + bbox(geom)[3]) / 2];
    if (!contains(geom, c)) c = interiorPoint(geom) || c;
    return c;
  }
  function inRing(pt, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function contains(geom, pt) {
    return polygons(geom).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));
  }
  /* Innenpunkt: Mitte der längsten Schnittstrecke einer waagerechten Linie */
  function interiorPoint(geom) {
    const [, s, , n] = bbox(geom);
    let best = null, bestLen = 0;
    for (let k = 1; k < 10; k++) {
      const y = s + (n - s) * k / 10, xs = [];
      polygons(geom).forEach(p => p.forEach(r => {
        for (let i = 0; i < r.length - 1; i++) {
          const [x1, y1] = r[i], [x2, y2] = r[i + 1];
          if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
        }
      }));
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] > bestLen) { bestLen = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
      }
    }
    return best;
  }

  /* ------------------------------------------------ Koordinaten umrechnen */
  /** UTM (ETRS89 ≈ WGS84) → [lon, lat] */
  function utmToLonLat(E, N, zone) {
    const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996;
    const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
    const x = E - 500000, y = N;
    const M = y / k0;
    const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const phi1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
      + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const C1 = ep2 * Math.cos(phi1) ** 2, T1 = Math.tan(phi1) ** 2;
    const N1 = a / Math.sqrt(1 - e2 * Math.sin(phi1) ** 2);
    const R1 = a * (1 - e2) / Math.pow(1 - e2 * Math.sin(phi1) ** 2, 1.5);
    const D = x / (N1 * k0);
    const lat = phi1 - (N1 * Math.tan(phi1) / R1) * (D * D / 2
      - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6
      + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(phi1);
    return [(zone - 1) * 6 - 180 + 3 + deg(lon), deg(lat)];
  }
  /** [lon, lat] → UTM (ETRS89 ≈ WGS84) [Ost, Nord] */
  function lonLatToUtm(lon, lat, zone) {
    const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
    const phi = rad(lat), lam = rad(lon), lam0 = rad((zone - 1) * 6 - 180 + 3);
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lam0);
    const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
      + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
    return [k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000,
      k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))];
  }
  function mercToLonLat(x, y) {
    return [deg(x / R), deg(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2)];
  }
  function lonLatToMerc(lon, lat) {
    return [rad(lon) * R, Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) * R];
  }

  function mapCoords(geom, fn) {
    const walk = c => typeof c[0] === 'number' ? fn(c) : c.map(walk);
    return Object.assign({}, geom, { coordinates: walk(geom.coordinates) });
  }
  function firstCoord(geom) {
    let c = geom.coordinates;
    while (c && typeof c[0] !== 'number') c = c[0];
    return c;
  }

  /** Erkennt projizierte Koordinaten und rechnet sie nach WGS84 um.
      Liefert den verwendeten Code, damit die Oberfläche ihn nennen kann. */
  function detectCrs(fc) {
    const named = fc.crs && fc.crs.properties && String(fc.crs.properties.name || '');
    const m = named && /EPSG:{1,2}(\d+)/.exec(named);
    if (m) return +m[1];
    const f = (fc.features || []).find(x => x.geometry);
    if (!f) return 4326;
    const [x, y] = firstCoord(f.geometry);
    if (Math.abs(x) <= 180 && Math.abs(y) <= 90) return 4326;
    if (x > 3.1e7 && x < 3.4e7) return 'utmzone';            // Ostwert mit Zonenvorsatz, z. B. 32560921
    if (y > 5.0e6 && y < 6.2e6 && x > 1e5 && x < 9e5) return 25832;
    return 3857;
  }
  function toWgs84(fc) {
    const code = detectCrs(fc);
    let fn = null;
    if (code === 3857 || code === 900913) fn = c => mercToLonLat(c[0], c[1]);
    else if (code === 'utmzone') fn = c => utmToLonLat(c[0] % 1e6, c[1], Math.floor(c[0] / 1e6));
    else if ([25832, 32632, 4647].includes(code)) fn = c => utmToLonLat(code === 4647 ? c[0] - 32e6 : c[0], c[1], 32);
    else if ([25833, 32633, 5650].includes(code)) fn = c => utmToLonLat(code === 5650 ? c[0] - 33e6 : c[0], c[1], 33);
    else if (code >= 32601 && code <= 32660) fn = c => utmToLonLat(c[0], c[1], code - 32600);
    else if (code >= 25828 && code <= 25838) fn = c => utmToLonLat(c[0], c[1], code - 25800);
    if (!fn) return { fc, crs: null };
    fc.features.forEach(f => { if (f.geometry) f.geometry = mapCoords(f.geometry, fn); });
    return { fc, crs: code === 'utmzone' ? 'UTM (Zone im Ostwert)' : 'EPSG:' + code };
  }

  /* ------------------------------------------------ Normalisieren */
  const round6 = c => [Math.round(c[0] * 1e7) / 1e7, Math.round(c[1] * 1e7) / 1e7];

  function closeRing(r) {
    const ring = r.map(c => round6(c));
    const a = ring[0], b = ring[ring.length - 1];
    if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
    return ring;
  }
  /** Geometrie → Polygon/MultiPolygon (2D, geschlossene Ringe) oder null.
      Geschlossene Linien (z. B. abgelaufene GPS-Spur) werden zu Flächen. */
  function asArea(geom) {
    if (!geom) return null;
    const t = geom.type;
    if (t === 'Polygon') return { type: 'Polygon', coordinates: geom.coordinates.map(closeRing) };
    if (t === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: geom.coordinates.map(p => p.map(closeRing)) };
    if (t === 'LineString') {
      const c = geom.coordinates;
      if (c.length >= 4 && dist(c[0], c[c.length - 1]) < 25) return { type: 'Polygon', coordinates: [closeRing(c)] };
      return null;
    }
    if (t === 'MultiLineString') {
      const polys = geom.coordinates.map(c => asArea({ type: 'LineString', coordinates: c })).filter(Boolean);
      if (!polys.length) return null;
      return polys.length === 1 ? polys[0] : { type: 'MultiPolygon', coordinates: polys.map(p => p.coordinates) };
    }
    if (t === 'GeometryCollection') {
      const polys = geom.geometries.map(asArea).filter(Boolean);
      if (!polys.length) return null;
      const coords = [];
      polys.forEach(p => p.type === 'Polygon' ? coords.push(p.coordinates) : coords.push(...p.coordinates));
      return coords.length === 1 ? { type: 'Polygon', coordinates: coords[0] } : { type: 'MultiPolygon', coordinates: coords };
    }
    return null;
  }

  /* Namen aus üblichen Attributen deutscher und internationaler Exporte */
  const NAME_KEYS = ['name', 'Name', 'NAME', 'title', 'bezeichnung', 'Bezeichnung', 'BEZEICHNUNG', 'schlagname',
    'Schlagname', 'SCHLAGNAME', 'SCHLAG_NAME', 'schlag', 'Schlag', 'SCHLAG', 'SL_NAME', 'field', 'Field', 'FIELD_NAME',
    'flurstueck', 'FLIK', 'flik', 'FB_FLIK', 'FLIK_SCHL', 'label', 'id'];
  const CROP_KEYS = ['crop', 'Crop', 'kultur', 'Kultur', 'KULTUR', 'NUTZUNG', 'nutzung', 'Nutzung', 'NU_BEZ', 'KC_BEZ', 'CODE_BEZ', 'fruchtart', 'Fruchtart'];
  function pick(props, keys) {
    for (const k of keys) if (props && props[k] != null && String(props[k]).trim()) return String(props[k]).trim();
    return '';
  }

  /* ------------------------------------------------ Dateien lesen */
  const readText = f => new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = err; r.readAsText(f); });
  const readBuf = f => new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = err; r.readAsArrayBuffer(f); });

  async function parseFile(file) {
    const name = file.name.toLowerCase();
    let fc;
    if (name.endsWith('.zip')) {
      await loadScript(LIB.shp);
      const res = await window.shp(await readBuf(file));
      const list = Array.isArray(res) ? res : [res];
      fc = { type: 'FeatureCollection', features: list.flatMap(c => c.features || []) };
    } else if (name.endsWith('.kml') || name.endsWith('.gpx')) {
      await loadScript(LIB.togeojson);
      const dom = new DOMParser().parseFromString(await readText(file), 'text/xml');
      fc = name.endsWith('.kml') ? toGeoJSON.kml(dom) : toGeoJSON.gpx(dom);
    } else if (name.endsWith('.shp')) {
      throw new Error('Shapefile bitte als .zip mit .shp, .dbf und .prj / please zip .shp, .dbf and .prj');
    } else {
      const j = JSON.parse(await readText(file));
      fc = j.type === 'FeatureCollection' ? j
        : j.type === 'Feature' ? { type: 'FeatureCollection', features: [j] }
        : { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: j }] };
    }
    const { crs } = toWgs84(fc);
    let skipped = 0;
    const items = [];
    (fc.features || []).forEach((f, i) => {
      const g = asArea(f.geometry);
      if (!g) { skipped++; return; }
      const [x, y] = firstCoord(g);
      if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) { skipped++; return; }
      items.push({
        geometry: g,
        name: pick(f.properties, NAME_KEYS),
        crop: pick(f.properties, CROP_KEYS),
        props: f.properties || {},
        index: i
      });
    });
    return { items, skipped, crs, file: file.name };
  }

  return {
    area, perimeter, bbox, centroid, contains, dist, polygons,
    utmToLonLat, lonLatToUtm, mercToLonLat, lonLatToMerc,
    parseFile, asArea, loadScript
  };
})();
