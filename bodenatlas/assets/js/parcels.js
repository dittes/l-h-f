/* ==================================================================
   BODENATLAS v2 — Flurstücke als Geometrie
   Holt das Flurstück an einem Punkt aus den offenen ALKIS-WFS der Länder
   (vereinfachtes Schema) und verschmilzt mehrere Flurstücke zu einem Feld.
   Länder mit Geometriedienst: NRW, Brandenburg, Hessen, Sachsen, BW.
   ================================================================== */
window.Parcels = (function () {
  'use strict';

  const TURF = 'https://cdnjs.cloudflare.com/ajax/libs/Turf.js/6.5.0/turf.min.js';
  const inArea = (c, a) => c[0] >= a[0][1] && c[0] <= a[1][1] && c[1] >= a[0][0] && c[1] <= a[1][0];

  /** Länder, deren Datengebiet den Punkt enthält und die Geometrien liefern */
  const statesAt = c => Object.keys(CADASTRE_WFS).filter(k => inArea(c, AREA[k]));
  const supported = c => statesAt(c).length > 0;

  function fetchT(url, ms) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), ms || 20000);
    return fetch(url, { signal: ctl.signal }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).finally(() => clearTimeout(tm));
  }

  /* ------------------------------------------------ Antworten lesen */
  function fromGml(txt, crs) {
    const doc = new DOMParser().parseFromString(txt, 'text/xml');
    const kids = (el, name) => Array.from(el.getElementsByTagName('*')).filter(x => x.localName === name);
    const val = (el, name) => { const n = kids(el, name)[0]; return n ? n.textContent.trim() : ''; };
    const conv = crs === '25833' ? (a, b) => Geo.utmToLonLat(a, b, 33) : (a, b) => [b, a];   // 4326-URN: Breite, Länge
    const ring = pl => {
      const n = pl.textContent.trim().split(/\s+/).map(Number), out = [];
      for (let i = 0; i + 1 < n.length; i += 2) out.push(conv(n[i], n[i + 1]));
      return out;
    };
    return Array.from(doc.getElementsByTagName('*')).filter(e => e.localName === 'Flurstueck').map(el => {
      const polys = kids(el, 'Polygon').map(pg => {
        const ext = kids(pg, 'exterior')[0], ints = kids(pg, 'interior');
        return [ring(kids(ext, 'posList')[0])].concat(ints.map(i => ring(kids(i, 'posList')[0])));
      }).filter(p => p[0].length >= 4);
      const zae = val(el, 'flstnrzae'), nen = val(el, 'flstnrnen');
      return {
        id: val(el, 'flstkennz') || val(el, 'idflurst'),
        gemarkung: val(el, 'gemarkung'), flur: val(el, 'flur').replace(/^0+(?=\d)/, ''),
        nr: zae + (nen ? '/' + nen : ''), flaeche: parseFloat(val(el, 'flaeche')) || null,
        lage: val(el, 'lagebeztxt'), nutzung: val(el, 'tntxt'),
        geometry: polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys }
      };
    }).filter(p => Geo.polygons(p.geometry).length);
  }

  function fromJson(txt) {
    const j = JSON.parse(txt);
    return (j.features || []).filter(f => f.geometry).map(f => {
      const p = f.properties || {};
      return {
        id: p.flurstueckskennzeichen || f.id, gemarkung: p.gemarkung_name || '', flur: p.flurnummer ? String(p.flurnummer) : '',
        nr: p.zaehler + (p.nenner ? '/' + p.nenner : ''), flaeche: p.amtliche_flaeche || null, lage: '', nutzung: '',
        geometry: f.geometry
      };
    });
  }

  /** Flurstück am Punkt [lon, lat] oder null */
  async function at(c) {
    const d = 0.00025;   // ca. 25 m Suchfenster
    for (const key of statesAt(c)) {
      const cfg = CADASTRE_WFS[key];
      const p = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: cfg.type, COUNT: '12' });
      if (cfg.crs === '25833') {
        const [x, y] = Geo.lonLatToUtm(c[0], c[1], 33);
        p.set('BBOX', `${x - 20},${y - 20},${x + 20},${y + 20},urn:ogc:def:crs:EPSG::25833`);
      } else if (cfg.crs === 'json') {
        p.set('BBOX', `${c[1] - d},${c[0] - d},${c[1] + d},${c[0] + d},urn:ogc:def:crs:EPSG::4326`);
        p.set('SRSNAME', 'urn:ogc:def:crs:EPSG::4326');
        p.set('OUTPUTFORMAT', 'application/json');
      } else {
        p.set('BBOX', `${c[1] - d},${c[0] - d},${c[1] + d},${c[0] + d},urn:ogc:def:crs:EPSG::4326`);
        p.set('SRSNAME', 'urn:ogc:def:crs:EPSG::4326');
      }
      let list;
      try {
        const txt = await fetchT(cfg.url + '?' + p);
        list = cfg.crs === 'json' ? fromJson(txt) : fromGml(txt, cfg.crs);
      } catch (e) { continue; }
      const hit = list.find(x => Geo.contains(x.geometry, c));
      if (hit) return Object.assign(hit, { state: key, attr: CADASTRE[key].attr });
    }
    return null;
  }

  /* ------------------------------------------------ Verschmelzen */
  async function merge(list) {
    if (list.length === 1) return list[0].geometry;
    await Geo.loadScript(TURF);
    let acc = turf.feature(list[0].geometry);
    for (let i = 1; i < list.length; i++) {
      const u = turf.union(acc, turf.feature(list[i].geometry));
      if (u) acc = u;
    }
    const g = acc.geometry;
    // kleine Löcher aus Rundungsfugen zwischen Nachbarflurstücken entfernen
    const clean = poly => [poly[0]].concat(poly.slice(1).filter(r => Geo.area({ type: 'Polygon', coordinates: [r] }) > 5));
    return g.type === 'Polygon' ? { type: 'Polygon', coordinates: clean(g.coordinates) } : { type: 'MultiPolygon', coordinates: g.coordinates.map(clean) };
  }

  /** Vorschlag für den Feldnamen aus den Flurstücken */
  function nameFor(list) {
    const gem = Array.from(new Set(list.map(p => p.gemarkung).filter(Boolean)));
    const flur = Array.from(new Set(list.map(p => p.flur).filter(Boolean)));
    const nrs = list.map(p => p.nr);
    const txt = (gem.length === 1 ? gem[0] + ' ' : '') + (flur.length === 1 ? 'Fl. ' + flur[0] + ' ' : '') + nrs.slice(0, 4).join(', ') + (nrs.length > 4 ? ' …' : '');
    return txt.trim().slice(0, 80);
  }

  return { at, merge, nameFor, supported };
})();
