/* ==================================================================
   BODENATLAS v2 — Feldbericht
   Steckbrief, Schlagkarte mit Seitenlängen, aktuelles Wetter, Witterung
   im Vergleich zu den Vorjahren (Open-Meteo-Archiv ab 2015), NDVI-Verlauf
   (MODIS), Relief aus dem Höhenmodell, Boden (SoilGrids, BGR,
   Bodenschätzung NRW/Niedersachsen). Ergebnis wird am Feld zwischengespeichert.
   Übertragen wird nur der Mittelpunkt, nie die Feldgrenze.
   ================================================================== */
window.BodenReport = (function () {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DE_BOX = [5.8, 47.2, 15.1, 55.1];
  const inBox = (c, b) => c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3];
  const areaBox = a => [a[0][1], a[0][0], a[1][1], a[1][0]];

  /* --------------------------------------------- Netz mit Zeitlimit */
  function fetchT(url, ms, asJson, headers) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms || 15000);
    return fetch(url, { signal: ctl.signal, headers: headers || {} })
      .then(r => { if (!r.ok) throw new Error(r.status); return asJson ? r.json() : r.text(); })
      .finally(() => clearTimeout(timer));
  }

  /** GetFeatureInfo mit synthetischem 101×101-Fenster um den Punkt.
      res = Meter pro Pixel; muss in den Maßstabsbereich des Dienstes passen. */
  function gfi(url, layer, c, res, fmt, styles) {
    const [x, y] = Geo.lonLatToMerc(c[0], c[1]);
    const h = 50.5 * res;
    const q = new URLSearchParams({
      service: 'WMS', version: '1.1.1', request: 'GetFeatureInfo',
      layers: layer, query_layers: layer, styles: styles || '',
      srs: 'EPSG:3857', bbox: [x - h, y - h, x + h, y + h].join(','),
      width: 101, height: 101, x: 50, y: 50, info_format: fmt, feature_count: 1
    });
    return url + (url.includes('?') ? '&' : '?') + q;
  }

  /* --------------------------------------------- SoilGrids */
  const SG = [
    { p: 'soc', k: 'rSoc', d: 10, u: 'g/kg', dec: 1 },
    { p: 'phh2o', k: 'rPh', d: 10, u: '', dec: 1 },
    { p: 'clay', k: 'rClay', d: 10, u: '%', dec: 0 },
    { p: 'silt', k: 'rSilt', d: 10, u: '%', dec: 0 },
    { p: 'sand', k: 'rSand', d: 10, u: '%', dec: 0 },
    { p: 'nitrogen', k: 'rN', d: 100, u: 'g/kg', dec: 2 },
    { p: 'bdod', k: 'rBd', d: 100, u: 'g/cm³', dec: 2 },
    { p: 'cec', k: 'rCec', d: 10, u: 'cmol/kg', dec: 1 }
  ];
  const DEPTHS = ['0-5cm', '15-30cm', '60-100cm'];

  /* Über den WMS-Dienst je Eigenschaft und Tiefe. Die REST-API wäre eine
     einzige Anfrage, lief im Test aber regelmäßig in Zeitüberschreitungen. */
  async function soilgrids(c) {
    const out = {};
    let jobs = [];
    SG.forEach(s => DEPTHS.forEach(d => jobs.push([s.p, d])));
    jobs.unshift(['ocs', '0-30cm']);
    // Der ISRIC-Dienst lässt unter Last einzelne Anfragen auflaufen:
    // Fehlgeschlagenes wird mit weniger Parallelität bis zu zweimal wiederholt.
    // Jede Runde mit neuer URL, damit der Browser keine hängende Anfrage wiederverwendet.
    for (const [round, par, ms] of [[0, 8, 12000], [1, 6, 15000], [2, 4, 20000], [3, 2, 25000]]) {
      const failed = [];
      await pool(jobs.map(([p, d]) => () =>
        fetchT(gfi(`https://maps.isric.org/mapserv?map=/map/${p}.map`, `${p}_${d}_mean`, c, 250, 'text/html') + (round ? '&try=' + round : ''), ms)
          .then(txt => {
            const m = /id="value">\s*(-?[\d.]+)/.exec(txt);
            if (m) (out[p] = out[p] || {})[d] = parseFloat(m[1]);
          }).catch(() => { failed.push([p, d]); })), par);
      if (!failed.length) break;
      jobs = failed;
    }
    return out;
  }

  function pool(tasks, n) {
    let i = 0;
    const run = () => i < tasks.length ? tasks[i++]().then(run) : Promise.resolve();
    return Promise.all(Array.from({ length: Math.min(n, tasks.length) }, run));
  }

  /* USDA-Texturdreieck */
  function textureClass(clay, silt, sand, lang) {
    const T = {
      'clay': ['Ton', 'Clay'], 'silty clay': ['schluffiger Ton', 'Silty clay'], 'sandy clay': ['sandiger Ton', 'Sandy clay'],
      'clay loam': ['toniger Lehm', 'Clay loam'], 'silty clay loam': ['schluffig-toniger Lehm', 'Silty clay loam'],
      'sandy clay loam': ['sandig-toniger Lehm', 'Sandy clay loam'], 'loam': ['Lehm', 'Loam'], 'silt loam': ['schluffiger Lehm', 'Silt loam'],
      'silt': ['Schluff', 'Silt'], 'sandy loam': ['sandiger Lehm', 'Sandy loam'], 'loamy sand': ['lehmiger Sand', 'Loamy sand'], 'sand': ['Sand', 'Sand']
    };
    let k;
    if (clay >= 40) k = silt >= 40 ? 'silty clay' : sand > 45 ? 'sandy clay' : 'clay';
    else if (clay >= 35 && sand > 45) k = 'sandy clay';
    else if (clay >= 27) k = sand <= 20 ? 'silty clay loam' : sand <= 45 ? 'clay loam' : 'sandy clay loam';
    else if (clay >= 20 && sand > 45 && silt < 28) k = 'sandy clay loam';
    else if (silt >= 80 && clay < 12) k = 'silt';
    else if (silt >= 50) k = 'silt loam';
    else if (clay >= 7 && silt >= 28 && sand <= 52) k = 'loam';
    else if (sand >= 85 && silt + 1.5 * clay < 15) k = 'sand';
    else if (sand >= 70 && silt + 2 * clay < 30) k = 'loamy sand';
    else k = 'sandy loam';
    return T[k][lang === 'de' ? 0 : 1];
  }

  /* --------------------------------------------- Deutschland: BGR */
  const BGR = [
    { k: 'rSqr', s: 'sqr1000', l: '32', u: '/ 100', dec: 0 },
    { k: 'rNfk', s: 'nfkwe1000', l: '0', u: 'mm', dec: 0 },
    { k: 'rSummer', s: 'bodenwasserhaushalt', l: '1', u: 'mm', dec: 0 },
    { k: 'rErosion', s: 'bodengefaehrdungen', l: '5', u: 't/(ha·a)', dec: 1 },
    { k: 'rWind', s: 'pegwind1000', l: '3', u: '', cls: true },
    { k: 'rHumus', s: 'bodeneigenschaften', l: '1', u: '', text: 'Humusgehalt' }
  ];
  async function bgr(c) {
    const out = {};
    await Promise.all(BGR.map(b =>
      fetchT(gfi(`https://services.bgr.de/wms/boden/${b.s}/`, b.l, c, 120, 'application/geo+json'), 15000, true)
        .then(j => {
          const p = j.features && j.features[0] && j.features[0].properties;
          if (!p) return;
          if (b.text) { out[b.k] = p[b.text]; return; }
          const raw = p['Classify.Pixel Value'] || p['UniqueValue.Pixel Value'];
          if (raw == null) return;
          const v = parseFloat(String(raw).replace(',', '.'));
          if (!isNaN(v) && v > -9000) out[b.k] = v;
        }).catch(() => {})));
    return out;
  }

  /* --------------------------------------------- Bodenschätzung */
  /* Textantworten: „SCHLÜSSEL<TAB>:Wert" (NIBIS) oder
     Kopfzeile;Kopfzeile + Werte;Werte (ArcGIS, NRW) */
  function parseText(txt) {
    const out = {};
    const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    lines.forEach(l => {
      const m = /^([A-Za-z_ÄÖÜäöü0-9. ]{1,60}?)\s*\t?:\s?(.*)$/.exec(l);
      if (m && !l.includes(';')) out[m[1].trim()] = m[2].trim();
    });
    const semi = lines.filter(l => (l.match(/;/g) || []).length > 3);
    if (semi.length) {
      // ArcGIS: „@Layername" + Kopf;…;Kopf;Wert;…;Wert; ohne Zeilenumbruch.
      // Leere Werte sind ein Leerzeichen, deshalb nach Anzahl teilen: n Köpfe, n Werte.
      const tok = semi.join(';').split(';');
      if (tok[tok.length - 1] === '') tok.pop();
      const n = Math.floor(tok.length / 2);
      tok[0] = tok[0].replace(/^@\S*?(OBJECTID|FID)$/i, '$1');   // Layername klebt am ersten Kopf
      tok.slice(0, n).forEach((h, i) => { out[h.trim()] = (tok[n + i] || '').trim(); });
    }
    return out;
  }

  async function nrw(c) {
    const txt = await fetchT(gfi('https://www.wms.nrw.de/gd/bk050', 'Wertzahlen_der_Bodenschaetzung', c, 20, 'text/plain'), 15000);
    const p = parseText(txt);
    if (!p.BWZ_1 && !p.TYP_TEXT) return null;
    // 0 = keine Bodenschätzung (Wald, Siedlung, Rekultivierung)
    const z = v => v && v !== '0' ? v : null;
    const b1 = z(p.BWZ_1), b2 = z(p.BWZ_2);
    return {
      bwz: b1 && b2 && b1 !== b2 ? `${b1}–${b2}` : (b1 || z(p.BWZ_M)),
      typ: p.TYP_TEXT, art: p.ART_TEXT, nfk: p.NFK, zph: p.ZPH_A, kak: p.KAK
    };
  }
  async function nibis(c) {
    const txt = await fetchT(gfi('https://nibis.lbeg.de/net3/public/ogc.ashx?PkgId=24', 'L849', c, 5, 'text/plain'), 15000);
    const p = parseText(txt);
    if (!p.BODENZ && !p.ACKERZ) return null;
    return { bz: p.BODENZ, az: p.ACKERZ, klasse: p.KLASSENZEICHEN, text: p.KLASSENZEICHEN_KLARTEXT };
  }

  /* --------------------------------------------- Open-Meteo: aktuell */
  async function weather(c) {
    const q = new URLSearchParams({
      latitude: c[1].toFixed(4), longitude: c[0].toFixed(4),
      hourly: ['soil_moisture_0_to_1cm', 'soil_moisture_3_to_9cm', 'soil_moisture_9_to_27cm', 'soil_moisture_27_to_81cm',
        'soil_temperature_0cm', 'soil_temperature_6cm', 'soil_temperature_18cm', 'soil_temperature_54cm'].join(','),
      daily: 'precipitation_sum,et0_fao_evapotranspiration,temperature_2m_mean,temperature_2m_min,temperature_2m_max',
      past_days: 30, forecast_days: 7, timezone: 'auto'
    });
    const j = await fetchT('https://api.open-meteo.com/v1/forecast?' + q, 15000, true);
    const now = Date.now();
    const times = j.hourly.time.map(s => new Date(s).getTime());
    let idx = 0;
    times.forEach((tt, i) => { if (Math.abs(tt - now) < Math.abs(times[idx] - now)) idx = i; });
    const h = k => j.hourly[k] ? j.hourly[k][idx] : null;
    const today = new Date().toISOString().slice(0, 10);
    const D = j.daily;
    const days = D.time.map((d, i) => ({
      d, p: D.precipitation_sum[i] || 0, e: D.et0_fao_evapotranspiration[i] || 0,
      t: D.temperature_2m_mean[i], tn: D.temperature_2m_min[i], tx: D.temperature_2m_max[i], f: d > today
    }));
    const past = days.filter(x => !x.f && x.d !== today);
    const fut = days.filter(x => x.f);
    return {
      elev: j.elevation,
      moist: [['0–1 cm', h('soil_moisture_0_to_1cm')], ['3–9 cm', h('soil_moisture_3_to_9cm')], ['9–27 cm', h('soil_moisture_9_to_27cm')], ['27–81 cm', h('soil_moisture_27_to_81cm')]],
      temp: [['0 cm', h('soil_temperature_0cm')], ['6 cm', h('soil_temperature_6cm')], ['18 cm', h('soil_temperature_18cm')], ['54 cm', h('soil_temperature_54cm')]],
      p30: past.slice(-30).reduce((s, x) => s + x.p, 0),
      e30: past.slice(-30).reduce((s, x) => s + x.e, 0),
      p7: fut.reduce((s, x) => s + x.p, 0),
      t7max: Math.max(...fut.map(x => x.tx).filter(v => v != null)),
      t7min: Math.min(...fut.map(x => x.tn).filter(v => v != null)),
      days, today
    };
  }

  /* --------------------------------------------- Open-Meteo: Klimaarchiv
     Tageswerte seit 2015 (ERA5 / ERA5-Land) für den Vergleich mit Vorjahren. */
  const CLIM_FROM = 2015;
  async function climate(c) {
    const end = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    const q = new URLSearchParams({
      latitude: c[1].toFixed(4), longitude: c[0].toFixed(4),
      start_date: CLIM_FROM + '-01-01', end_date: end,
      daily: 'precipitation_sum,et0_fao_evapotranspiration,temperature_2m_mean,temperature_2m_min,temperature_2m_max,soil_moisture_28_to_100cm_mean',
      timezone: 'auto'
    });
    const j = await fetchT('https://archive-api.open-meteo.com/v1/archive?' + q, 40000, true);
    const D = j.daily;
    return { time: D.time, p: D.precipitation_sum, e: D.et0_fao_evapotranspiration, t: D.temperature_2m_mean,
      tn: D.temperature_2m_min, tx: D.temperature_2m_max, sm: D.soil_moisture_28_to_100cm_mean };
  }

  /* --------------------------------------------- NDVI (MODIS MOD13Q1, NASA ORNL DAAC)
     250 m, 16-Tage-Komposite. Der Dienst liefert höchstens 10 Zeitpunkte je
     Anfrage, daher je Jahr drei Blöcke. Laufendes Jahr und zwei Vorjahre. */
  async function ndvi(c) {
    const now = new Date(), Y = now.getFullYear();
    const doyNow = Math.floor((now - new Date(Y, 0, 1)) / 864e5) + 1;
    const blocks = [[1, 145], [161, 305], [321, 366]];
    const jobs = [];
    const years = {};
    [Y - 2, Y - 1, Y].forEach(y => {
      years[y] = [];
      blocks.forEach(([a, b]) => {
        if (y === Y && a > doyNow) return;
        const url = 'https://modis.ornl.gov/rst/api/v1/MOD13Q1/subset?' + new URLSearchParams({
          latitude: c[1].toFixed(5), longitude: c[0].toFixed(5), band: '250m_16_days_NDVI',
          startDate: 'A' + y + String(a).padStart(3, '0'), endDate: 'A' + y + String(b).padStart(3, '0'),
          kmAboveBelow: 0, kmLeftRight: 0
        });
        jobs.push(() => fetchT(url, 45000, true, { Accept: 'application/json' }).then(j => {
          (j.subset || []).forEach(s => {
            const raw = s.data && s.data[0];
            if (raw == null || raw < -2000) return;
            years[y].push([doyOf(s.calendar_date), raw * 0.0001, s.calendar_date]);
          });
        }).catch(() => {}));
      });
    });
    await pool(jobs, 3);
    Object.values(years).forEach(a => a.sort((x, y) => x[0] - y[0]));
    if (!Object.values(years).some(a => a.length)) throw new Error('no ndvi');
    return { years };
  }

  /* --------------------------------------------- Lage (OSM Nominatim) */
  async function locate(c) {
    const j = await fetchT('https://nominatim.openstreetmap.org/reverse?' + new URLSearchParams({
      format: 'jsonv2', lat: c[1].toFixed(5), lon: c[0].toFixed(5), zoom: 12, addressdetails: 1, 'accept-language': document.documentElement.lang || 'de'
    }), 12000, true);
    const a = j.address || {};
    return {
      place: a.village || a.town || a.city || a.municipality || a.hamlet || a.suburb || '',
      muni: a.municipality || '', county: a.county || a.state_district || '', state: a.state || '', country: a.country || ''
    };
  }

  /* --------------------------------------------- Kataster (ALKIS)
     Stichprobe aus Punkten im Schlag; je Punkt GetFeatureInfo auf Flurstücke
     und Bodenschätzung. Daraus: beteiligte Flurstücke und Klassenabschnitte
     mit angenähertem Flächenanteil, flächengewichtete Boden-/Ackerzahl. */
  const KULTUR = { 1000: ['Ackerland (A)', 'Arable land (A)'], 2000: ['Acker-Grünland (AGr)', 'Arable-grassland (AGr)'], 3000: ['Grünland (Gr)', 'Grassland (Gr)'], 4000: ['Grünland-Acker (GrA)', 'Grassland-arable (GrA)'] };

  function parseNas(txt) {
    const out = { parcels: [], soil: [], lage: [] };
    let doc;
    try { doc = new DOMParser().parseFromString(txt, 'text/xml'); } catch (e) { return out; }
    const val = (el, name) => { const n = Array.from(el.getElementsByTagName('*')).find(x => x.localName === name); return n ? n.textContent.trim() : null; };
    Array.from(doc.getElementsByTagName('*')).forEach(el => {
      if (el.localName === 'AX_Flurstueck') {
        out.parcels.push({
          kz: val(el, 'flurstueckskennzeichen'), gemarkung: val(el, 'gemarkungsnummer'), land: val(el, 'land'),
          flur: val(el, 'flurnummer'), zaehler: val(el, 'zaehler'), nenner: val(el, 'nenner'),
          flaeche: parseFloat(val(el, 'amtlicheFlaeche')) || null
        });
      } else if (el.localName === 'AX_Bodenschaetzung') {
        const bz = parseInt(val(el, 'bodenzahlOderGruenlandgrundzahl'), 10), az = parseInt(val(el, 'ackerzahlOderGruenlandzahl'), 10);
        out.soil.push({ kultur: val(el, 'nutzungsart') || val(el, 'kulturart'), bz: isNaN(bz) ? null : bz, az: isNaN(az) ? null : az });
      } else if (/^AX_Lagebezeichnung/.test(el.localName)) {
        const u = val(el, 'unverschluesselt'); if (u) out.lage.push(u);
      }
    });
    return out;
  }
  /* Thüringen: „_featuremember_$#$schluessel=wert$#$…" */
  function parseTh(txt) {
    const out = { parcels: [], soil: [], lage: [] };
    txt.split('_featuremember_').slice(1).forEach(chunk => {
      const o = {};
      chunk.split('$#$').forEach(kv => { const i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); });
      const key = re => Object.keys(o).find(k => re.test(k));
      if (o.zaehler) out.parcels.push({ kz: o.Flurstueckskennzeichen, gemarkung: o.Gemarkungsnummer, flur: o.Flurnummer, zaehler: o.zaehler, nenner: o.nenner, flaeche: parseFloat(o.Amtliche_Flaeche_qm) || null });
      const kb = key(/bodenzahl|gruenlandgrund/i), ka = key(/ackerzahl|gruenlandzahl/i);
      if (kb || ka) out.soil.push({ kultur: o[key(/nutzungsart|kulturart/i)] || null, bz: kb ? parseInt(o[kb], 10) : null, az: ka ? parseInt(o[ka], 10) : null });
    });
    return out;
  }

  function samplePoints(field, max) {
    const [w, s, e, n] = field.bbox;
    const pts = [field.center];
    for (let k = 3; k <= 9 && pts.length < max; k++) {
      pts.length = 1;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
        const c = [w + (e - w) * (i + 0.5) / k, s + (n - s) * (j + 0.5) / k];
        if (Geo.contains(field.geometry, c)) pts.push(c);
      }
      if (pts.length >= max * 0.6) break;
    }
    return pts.slice(0, max);
  }

  async function cadastre(field) {
    const keys = ['nrw', 'ni', 'bb', 'th'].filter(k => inBox(field.center, areaBox(AREA[k])));
    if (!keys.length) return null;
    const pts = samplePoints(field, 25);
    for (const key of keys) {
      const cfg = CADASTRE[key];
      const res = { state: key, n: pts.length, parcels: new Map(), soil: new Map(), soilHits: 0, lage: new Set(), labels: [] };
      await pool(pts.map(pt => () => fetchT(gfi(cfg.url, cfg.query, pt, 0.5, cfg.info === 'th' ? 'text/plain' : 'text/xml') + '&format=image/png', 20000)
        .then(txt => {
          const r = cfg.info === 'th' ? parseTh(txt) : parseNas(txt);
          r.parcels.slice(0, 1).forEach(p => {
            const k = p.kz || [p.gemarkung, p.flur, p.zaehler, p.nenner].join('-');
            const e = res.parcels.get(k) || Object.assign({ hits: 0 }, p);
            if (!e.hits) res.labels.push({ c: pt, text: (p.zaehler || '?') + (p.nenner ? '/' + p.nenner : ''), cls: 'parcel' });
            e.hits++; res.parcels.set(k, e);
          });
          const sl = r.soil.find(x => x.bz != null || x.az != null);
          if (sl) {
            res.soilHits++;
            const k = [sl.kultur, sl.bz, sl.az].join('|');
            const e = res.soil.get(k) || Object.assign({ hits: 0 }, sl);
            if (!e.hits) res.labels.push({ c: pt, text: (sl.bz != null ? sl.bz : '–') + '/' + (sl.az != null ? sl.az : '–'), cls: 'soil' });
            e.hits++; res.soil.set(k, e);
          }
          r.lage.forEach(l => res.lage.add(l));
        }).catch(() => {})), 5);
      if (res.parcels.size || res.soil.size) {
        const soil = Array.from(res.soil.values()).sort((a, b) => b.hits - a.hits);
        const wmean = f => { const v = soil.filter(x => x[f] != null); const h = v.reduce((a, x) => a + x.hits, 0); return h ? v.reduce((a, x) => a + x[f] * x.hits, 0) / h : null; };
        return {
          state: key, n: pts.length, soilHits: res.soilHits,
          parcels: Array.from(res.parcels.values()).sort((a, b) => b.hits - a.hits),
          soil, bz: wmean('bz'), az: wmean('az'),
          azMin: soil.length ? Math.min(...soil.filter(x => x.az != null).map(x => x.az)) : null,
          azMax: soil.length ? Math.max(...soil.filter(x => x.az != null).map(x => x.az)) : null,
          lage: Array.from(res.lage).slice(0, 4),
          labels: res.labels.slice(0, 24)
        };
      }
    }
    return { state: keys[0], n: pts.length, parcels: [], soil: [], empty: true };
  }

  /** Katasterdienst für die Schlagkarte (Kartenbild), falls das Land einen offenen hat */
  function cadastreFor(c) {
    const k = ['nrw', 'ni', 'bb', 'th', 'by', 'he', 'bw'].find(x => inBox(c, areaBox(AREA[x])));
    return k ? Object.assign({ key: k }, CADASTRE[k]) : null;
  }

  /* --------------------------------------------- Relief */
  async function relief(field) {
    const geo = Terrain.geometry(field);
    return Terrain.relief(field, geo);
  }

  /* ================================================ Abfrage
     Alle Dienste parallel; jedes Teilergebnis ruft onPart auf, damit der
     Bericht schnelle Teile sofort zeigt. */
  const PENDING = { pending: true };
  const SECTIONS = ['sg', 'bg', 'nr', 'ni', 'wx', 'cl', 'dem', 'loc', 'nd', 'ka'];
  const isPending = rep => !rep || SECTIONS.some(k => rep[k] && rep[k].pending);

  function build(field, onPart) {
    const c = field.center;
    const rep = { v: 4, ts: new Date().toISOString(), center: c, sg: PENDING, bg: null, nr: null, ni: null, wx: PENDING, cl: PENDING, dem: PENDING, loc: PENDING, nd: PENDING };
    const run = (key, promise) => promise.then(v => ({ ok: true, v }), () => ({ ok: false }))
      .then(r => { rep[key] = r; onPart && onPart(rep); });
    const jobs = [run('wx', weather(c)), run('loc', locate(c)), run('dem', relief(field)), run('cl', climate(c)), run('sg', soilgrids(c)), run('nd', ndvi(c))];
    if (['nrw', 'ni', 'bb', 'th'].some(k => inBox(c, areaBox(AREA[k])))) { rep.ka = PENDING; jobs.push(run('ka', cadastre(field))); }
    if (inBox(c, DE_BOX)) { rep.bg = PENDING; jobs.push(run('bg', bgr(c))); }
    if (inBox(c, areaBox(AREA.nrw))) { rep.nr = PENDING; jobs.push(run('nr', nrw(c))); }
    if (inBox(c, areaBox(AREA.ni))) { rep.ni = PENDING; jobs.push(run('ni', nibis(c))); }
    onPart && onPart(rep);
    return Promise.all(jobs).then(() => rep);
  }

  /* ================================================ Klimaauswertung */
  const MS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  function doyOf(d) {                          // 0–364, 29.2. fällt auf den 28.2.
    const m = +d.slice(5, 7), day = +d.slice(8, 10);
    return MS[m - 1] + Math.min(day, m === 2 ? 28 : 31) - 1;
  }
  const dateOfDoy = (i, lang) => new Date(Date.UTC(2001, 0, 1 + i)).toLocaleDateString(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' });

  function climo(rep) {
    if (!rep.cl || !rep.cl.ok) return null;
    const cl = rep.cl.v;
    const Y = new Date(rep.ts).getFullYear();
    const years = {};
    const yr = y => years[y] || (years[y] = { p: new Array(365).fill(null), e: new Array(365).fill(null), t: new Array(365).fill(null), tn: new Array(365).fill(null), tx: new Array(365).fill(null), sm: new Array(365).fill(null) });
    let last = null;
    const put = (d, rec) => {
      const y = +d.slice(0, 4), i = doyOf(d), Y_ = yr(y), leap = d.slice(5) === '02-29';
      ['p', 'e'].forEach(k => { if (rec[k] != null) Y_[k][i] = (leap && Y_[k][i] != null ? Y_[k][i] : 0) + rec[k]; });
      if (!leap) ['t', 'tn', 'tx', 'sm'].forEach(k => { if (rec[k] != null) Y_[k][i] = rec[k]; });
    };
    cl.time.forEach((d, i) => {
      if (cl.p[i] == null) return;
      put(d, { p: cl.p[i], e: cl.e[i], t: cl.t[i], tn: cl.tn[i], tx: cl.tx[i], sm: cl.sm[i] });
      last = d;
    });
    // Lücke des Archivs bis gestern mit dem Vorhersagemodell schließen
    if (rep.wx && rep.wx.ok) rep.wx.v.days.forEach(x => { if (!x.f && x.d !== rep.wx.v.today && x.d > last) { put(x.d, x); last = x.d; } });
    if (!years[Y]) return null;
    const lastIdx = doyOf(last);

    const cum = (a, upto) => { let s = 0; return a.map((v, i) => { if (upto != null && i > upto) return null; if (v == null) return null; s += v; return s; }); };
    const run7 = a => a.map((_, i) => { const w = a.slice(Math.max(0, i - 6), i + 1).filter(v => v != null); return w.length >= 4 ? w.reduce((x, y) => x + y, 0) / w.length : null; });
    const derive = (Y_, upto) => ({
      cp: cum(Y_.p, upto),
      ck: cum(Y_.p.map((v, i) => v == null || Y_.e[i] == null ? null : v - Y_.e[i]), upto),
      gdd: cum(Y_.t.map(v => v == null ? null : Math.max(0, v - 5)), upto),
      t7: run7(Y_.t).map((v, i) => upto != null && i > upto ? null : v),
      sm: Y_.sm.map((v, i) => upto != null && i > upto ? null : v)
    });
    const full = Object.keys(years).map(Number).filter(y => y < Y && years[y].p.filter(v => v != null).length >= 360).sort();
    const der = {};
    full.forEach(y => { der[y] = derive(years[y]); });
    der[Y] = derive(years[Y], lastIdx);

    const agg = key => {
      const mean = [], lo = [], hi = [];
      for (let i = 0; i < 365; i++) {
        const v = full.map(y => der[y][key][i]).filter(x => x != null);
        mean.push(v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
        lo.push(v.length ? Math.min(...v) : null); hi.push(v.length ? Math.max(...v) : null);
      }
      return { mean, lo, hi };
    };
    const A = { cp: agg('cp'), ck: agg('ck'), gdd: agg('gdd'), t7: agg('t7'), sm: agg('sm') };

    /* Kennwerte bis heute, jeweils gegen das Mittel bis zum selben Tag */
    const upto = (a, fn) => fn(a.slice(0, lastIdx + 1).filter(v => v != null));
    const sum = a => a.reduce((x, y) => x + y, 0);
    const meanOf = fn => { const v = full.map(fn).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const tMeanY = y => upto(years[y].t, a => a.length ? sum(a) / a.length : null);
    const count = (y, k, test) => upto(years[y][k], a => a.filter(test).length);
    const lastFrost = y => { let d = null; for (let i = 0; i < 181; i++) if (years[y].tn[i] != null && years[y].tn[i] < 0) d = i; return d; };
    const wettest = (() => { let m = -1, i0 = -1; years[Y].p.forEach((v, i) => { if (v != null && v > m) { m = v; i0 = i; } }); return { v: m, i: i0 }; })();
    const monthSum = (y, mi, upToIdx) => { const a = years[y].p.slice(MS[mi], mi === 11 ? 365 : MS[mi + 1]); const lim = upToIdx != null ? upToIdx - MS[mi] + 1 : a.length; const b = a.slice(0, Math.max(0, lim)).filter(v => v != null); return b.length ? sum(b) : null; };
    const stats = {
      p: { cur: der[Y].cp[lastIdx], mean: A.cp.mean[lastIdx] },
      k: { cur: der[Y].ck[lastIdx], mean: A.ck.mean[lastIdx] },
      gdd: { cur: der[Y].gdd[lastIdx], mean: A.gdd.mean[lastIdx] },
      t: { cur: tMeanY(Y), mean: meanOf(tMeanY) },
      frost: { cur: count(Y, 'tn', v => v < 0), mean: meanOf(y => count(y, 'tn', v => v < 0)) },
      hot: { cur: count(Y, 'tx', v => v >= 30), mean: meanOf(y => count(y, 'tx', v => v >= 30)) },
      rain: { cur: count(Y, 'p', v => v >= 1), mean: meanOf(y => count(y, 'p', v => v >= 1)) },
      lastFrost: { cur: lastIdx >= 150 ? lastFrost(Y) : null, mean: meanOf(lastFrost) },
      sm: { cur: der[Y].sm.slice(0, lastIdx + 1).filter(v => v != null).slice(-1)[0], mean: A.sm.mean[Math.min(lastIdx, 364)] },
      wettest
    };
    const curMonth = Math.max(0, MS.findIndex((m, i) => lastIdx < (MS[i + 1] || 365)));
    const monthly = {
      cur: MS.map((_, mi) => mi > curMonth ? null : monthSum(Y, mi, mi === curMonth ? lastIdx : null)),
      mean: MS.map((_, mi) => meanOf(y => monthSum(y, mi) || 0))
    };
    return { Y, prev: Y - 1, from: full[0], to: full[full.length - 1], last, lastIdx, der, A, stats, monthly, hasPrev: full.includes(Y - 1) };
  }

  /* ================================================ Darstellung */
  function fmt(lang) {
    const nf = (v, d) => v == null || (typeof v === 'number' && isNaN(v)) ? '—' : typeof v !== 'number' ? String(v) :
      new Intl.NumberFormat(lang, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v);
    const sign = (v, d) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + nf(Math.abs(v), d);
    return { nf, sign };
  }

  function legend(t, c) {
    return `<div class="lg"><span class="k cur"></span>${c.Y}` +
      (c.hasPrev ? `<span class="k prv"></span>${c.prev}` : '') +
      `<span class="k mean"></span>${t('legMean', { a: c.from, b: c.to })}<span class="k band"></span>${t('legRange', { a: c.from, b: c.to })}</div>`;
  }

  /* Abschnitte als HTML — dieselben Bausteine für App und Druckfassung */
  function sections(field, rep, api, o) {
    const { t } = api;
    const L = api.lang();
    const { nf, sign } = fmt(L);
    const months = t('months');
    const W = o.chartW || 340;
    const wait = `<div class="empty small"><span class="spin"></span> ${t('reportBusy')}</div>`;
    const na = r => r && r.pending ? wait : `<div class="empty small">${r && r.ok ? t('noValue') : t('rUnavailable')}</div>`;
    const row = (k, v, u) => `<dt>${k}</dt><dd>${v}${u ? ' <small>' + u + '</small>' : ''}</dd>`;
    const sec = (id, title, body, sub) => `<section class="rsec" data-sec="${id}"><h4>${title}</h4>${sub ? `<p class="rsub">${sub}</p>` : ''}${body}</section>`;
    const geo = Terrain.geometry(field);
    const C = climo(rep);
    const dem = rep.dem && rep.dem.ok ? rep.dem.v : null;
    const sgv = rep.sg && rep.sg.ok ? rep.sg.v : null;
    const sgVal = (p, d) => { const def = SG.find(x => x.p === p); const r = sgv && sgv[p] && sgv[p][d]; return r == null ? null : r / def.d; };
    const texture = sgVal('clay', '0-5cm') != null && sgVal('silt', '0-5cm') != null && sgVal('sand', '0-5cm') != null
      ? textureClass(sgVal('clay', '0-5cm'), sgVal('silt', '0-5cm'), sgVal('sand', '0-5cm'), L) : null;
    const out = {};

    /* ---- Steckbrief */
    const cards = [];
    const card = (v, u, l, d, cls) => cards.push(`<div class="rcard ${cls || ''}"><span class="v">${v}<small>${u || ''}</small></span><span class="l">${l}</span>${d ? `<span class="d">${d}</span>` : ''}</div>`);
    card(nf(field.area / 1e4, 2), 'ha', t('area'), field.crop ? esc(field.crop) : '');
    if (dem) card(nf(dem.elevMean, 0), 'm', t('kElev'), `${nf(dem.elevMin, 0)}–${nf(dem.elevMax, 0)} m`);
    else if (rep.wx && rep.wx.ok) card(nf(rep.wx.v.elev, 0), 'm', t('kElev'));
    if (dem) card(nf(dem.slopeMean, 1), '%', t('kSlope'), t('kSlopeMax', { v: nf(dem.slopeP90, 1) }), dem.slopeMean >= 5 ? 'warn' : '');
    if (texture) card(esc(texture), '', t('rTexture'), '0–5 cm', 'txt');
    const ka = rep.ka && rep.ka.ok && rep.ka.v && !rep.ka.v.empty ? rep.ka.v : null;
    const score = ka && ka.az != null ? [nf(ka.az, 0), t('kAzMean'), ka.bz != null ? t('rBz') + ' Ø ' + nf(ka.bz, 0) : '']
      : rep.ni && rep.ni.ok && rep.ni.v && rep.ni.v.az ? [rep.ni.v.az, t('rAz'), rep.ni.v.bz ? t('rBz') + ' ' + rep.ni.v.bz : '']
      : rep.nr && rep.nr.ok && rep.nr.v && rep.nr.v.bwz ? [rep.nr.v.bwz, t('rBwz'), '']
      : rep.bg && rep.bg.ok && rep.bg.v && rep.bg.v.rSqr != null ? [nf(rep.bg.v.rSqr, 0), 'SQR', '/ 100'] : null;
    if (score) card(esc(score[0]), '', score[1], esc(score[2]));
    if (C && C.stats.p.mean) {
      const pct = (C.stats.p.cur / C.stats.p.mean - 1) * 100;
      card(nf(C.stats.p.cur, 0), 'mm', t('kPYtd'), t('kVsMean', { v: sign(pct, 0) + ' %' }), pct < -15 ? 'warn' : pct > 15 ? 'good' : '');
    }
    if (C && C.stats.sm.cur != null && C.stats.sm.mean) {
      const pct = (C.stats.sm.cur / C.stats.sm.mean - 1) * 100;
      card(nf(C.stats.sm.cur, 2), 'm³/m³', t('kSm'), t('kVsMean', { v: sign(pct, 0) + ' %' }), pct < -15 ? 'warn' : pct > 15 ? 'good' : '');
    }
    const ndLast = rep.nd && rep.nd.ok ? (rep.nd.v.years[new Date(rep.ts).getFullYear()] || []).slice(-1)[0] : null;
    if (ndLast) card(nf(ndLast[1], 2), '', 'NDVI', new Date(ndLast[2]).toLocaleDateString(L, { day: 'numeric', month: 'short' }));

    /* Kurzbewertung in ganzen Sätzen, nur aus vorhandenen Daten */
    const notes = [];
    if (C) {
      const s = C.stats;
      if (s.p.mean) {
        const pct = (s.p.cur / s.p.mean - 1) * 100;
        notes.push(t('nP', { p: nf(s.p.cur, 0), a: nf(Math.abs(pct), 0), dir: pct < 0 ? t('less') : t('more'), y1: C.from, y2: C.to, m: nf(s.p.mean, 0) }));
      }
      if (s.t.cur != null && s.t.mean != null) notes.push(t('nT', { t: nf(s.t.cur, 1), d: sign(s.t.cur - s.t.mean, 1) }));
      if (s.k.cur != null) notes.push(t('nK', { k: sign(s.k.cur, 0), m: sign(s.k.mean, 0) }));
      if (s.sm.cur != null && s.sm.mean) {
        const pct = (s.sm.cur / s.sm.mean - 1) * 100;
        notes.push(t('nSm', { v: nf(s.sm.cur, 2), a: nf(Math.abs(pct), 0), dir: pct < 0 ? t('lower') : t('higher') }));
      }
    }
    if (dem) {
      const steep = dem.slopeClasses.slice(2).reduce((a, b) => a + b, 0);
      notes.push(t('nSlope', { s: nf(dem.slopeMean, 1), share: nf(steep * 100, 0), d: nf(dem.elevMax - dem.elevMin, 0) }));
    }
    if (ka) {
      const gem = Array.from(new Set(ka.parcels.map(p => p.gemarkung).filter(Boolean)));
      notes.push(t('nKa', { n: ka.parcels.length, g: gem.join(', ') || '—', az: ka.az != null ? nf(ka.az, 0) : '—', a: ka.azMin != null ? nf(ka.azMin, 0) : '—', b: ka.azMax != null ? nf(ka.azMax, 0) : '—' }));
    }
    if (rep.bg && rep.bg.ok && rep.bg.v.rErosion != null) notes.push(t('nEro', { v: nf(rep.bg.v.rErosion, 1) }));
    if (rep.wx && rep.wx.ok) notes.push(t('nFc', { p: nf(rep.wx.v.p7, 0), tn: nf(rep.wx.v.t7min, 0), tx: nf(rep.wx.v.t7max, 0) }));
    out.summary = sec('sum', t('secSummary'), `<div class="rcards">${cards.join('')}</div>` +
      (notes.length ? `<ul class="rnotes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : '') +
      (isPending(rep) && !o.print ? wait : ''));

    /* ---- Schlagkarte */
    const mapW = o.mapW || 340, mapH = Math.round(mapW * 0.68);
    const dir8 = t('dirs');
    const bearingName = b => dir8[Math.round(b / 45) % 8] + '–' + dir8[(Math.round(b / 45) + 4) % 8];
    out.map = sec('map', t('secMap'),
      Charts.fieldMap(field, { W: mapW, H: mapH, lang: L, edges: geo.edges, overlay: cadastreFor(field.center), labels: ka ? ka.labels : null }) +
      (ka && ka.labels.length ? `<div class="lg small"><span class="k lblp"></span>${t('lgParcel')}<span class="k lbls"></span>${t('lgSoil')}</div>` : '') +
      `<dl class="rdl two">${row(t('area'), nf(field.area / 1e4, 2), 'ha')}${row(t('perimeter'), nf(field.perimeter, 0), 'm')}` +
      row(t('lengthWidth'), `${nf(geo.length, 0)} × ${nf(geo.width, 0)}`, 'm') +
      row(t('orientation'), `${nf(geo.bearing, 0)}° <small>(${bearingName(geo.bearing)})</small>`) +
      row(t('longestEdge'), nf(geo.longest, 0), 'm') + row(t('vertices'), nf(geo.vertices, 0)) +
      row(t('compactness'), nf(geo.compactness, 2), t('compactHint')) +
      row(t('centre'), `${field.center[1].toFixed(5)}, ${field.center[0].toFixed(5)}`) +
      (rep.loc && rep.loc.ok ? row(t('rLocation'), esc([rep.loc.v.place, rep.loc.v.county, rep.loc.v.state].filter(Boolean).join(' · '))) : '') +
      `</dl><p class="rsrc">${t('mapNote')}${cadastreFor(field.center) ? ' ' + t('mapNoteCad', { a: esc(cadastreFor(field.center).attr) }) : ''}</p>`);

    /* ---- Kataster & Bodenschätzung */
    if (rep.ka) {
      let cad = '';
      if (rep.ka.pending) cad = wait;
      else if (!rep.ka.ok) cad = na(rep.ka);
      else if (!ka) cad = `<div class="empty small">${t('cadNone')}</div>`;
      else {
        const share = h => nf(h / ka.n * 100, 0) + ' %';
        const kul = k => KULTUR[k] ? KULTUR[k][L === 'de' ? 0 : 1] : (k || '—');
        cad += `<div class="rcards">` +
          (ka.az != null ? `<div class="rcard"><span class="v">${nf(ka.az, 0)}</span><span class="l">${t('kAzMean')}</span><span class="d">${nf(ka.azMin, 0)}–${nf(ka.azMax, 0)}</span></div>` : '') +
          (ka.bz != null ? `<div class="rcard"><span class="v">${nf(ka.bz, 0)}</span><span class="l">${t('kBzMean')}</span></div>` : '') +
          `<div class="rcard"><span class="v">${ka.parcels.length}</span><span class="l">${t('cadParcels')}</span><span class="d">${esc(ka.lage.join(' · '))}</span></div></div>`;
        if (ka.parcels.length) {
          cad += `<h5>${t('cadParcelTitle')}</h5><table class="rstat cad"><thead><tr><th>${t('cadGem')}</th><th>${t('cadFlur')}</th><th>${t('cadNr')}</th><th>${t('cadArea')}</th><th>${t('cadShare')}</th></tr></thead><tbody>` +
            ka.parcels.map(p => `<tr><td class="l">${esc(p.gemarkung || '—')}</td><td>${esc(p.flur || '—')}</td><td>${esc(p.zaehler || '—')}${p.nenner ? '/' + esc(p.nenner) : ''}</td><td>${p.flaeche ? nf(p.flaeche / 1e4, 2) + ' ha' : '—'}</td><td>${share(p.hits)}</td></tr>`).join('') + '</tbody></table>';
        }
        if (ka.soil.length) {
          cad += `<h5>${t('cadSoilTitle')}</h5><table class="rstat cad"><thead><tr><th>${t('cadKultur')}</th><th>${t('cadBz')}</th><th>${t('cadAz')}</th><th>${t('cadShare')}</th></tr></thead><tbody>` +
            ka.soil.map(x => `<tr><td class="l">${esc(kul(x.kultur))}</td><td>${x.bz != null ? x.bz : '—'}</td><td>${x.az != null ? x.az : '—'}</td><td>${share(x.hits)}</td></tr>`).join('') +
            (ka.soilHits < ka.n ? `<tr><td class="l">${t('cadNoBs')}</td><td>—</td><td>—</td><td>${share(ka.n - ka.soilHits)}</td></tr>` : '') + '</tbody></table>';
        }
        cad += `<p class="rsrc">${t('cadNote', { n: ka.n, a: esc(CADASTRE[ka.state].attr) })}</p>`;
      }
      out.cad = sec('cad', t('secCad'), cad);
    } else out.cad = '';

    /* ---- Aktuell */
    let now = '';
    if (rep.wx && rep.wx.ok) {
      const w = rep.wx.v, kwb = w.p30 - w.e30;
      now += `<div class="rkpis">
          <div><span class="v">${nf(w.p30, 0)}</span><span class="u">mm</span><span class="l">${t('rP30')}</span></div>
          <div><span class="v">${nf(w.e30, 0)}</span><span class="u">mm</span><span class="l">${t('rEt30')}</span></div>
          <div class="${kwb < 0 ? 'neg' : 'pos'}"><span class="v">${sign(kwb, 0)}</span><span class="u">mm</span><span class="l">${t('rKwb')}</span></div>
          <div><span class="v">${nf(w.p7, 0)}</span><span class="u">mm</span><span class="l">${t('rP7')}</span></div>
        </div>` + chart(w, t, api.lang, W) +
        `<div class="rtwo"><dl class="rdl"><dt class="h">${t('rMoist')} <small>(${t('rNow')}, m³/m³)</small></dt>${w.moist.map(([d, v]) =>
          `<dt>${d}</dt><dd><span class="mbar"><i style="width:${Math.min(100, (v || 0) / 0.5 * 100)}%"></i></span>${nf(v, 2)}</dd>`).join('')}</dl>
          <dl class="rdl"><dt class="h">${t('rTemp')} <small>(°C)</small></dt>${w.temp.map(([d, v]) => row(d, nf(v, 1))).join('')}</dl></div>`;
    } else now = na(rep.wx);
    out.now = sec('now', t('rWeather'), now);

    /* ---- Witterung im Vergleich zu den Vorjahren */
    let cli = '';
    if (C) {
      const series = key => [{ y: C.A[key].mean, cls: 'mean' }].concat(C.hasPrev ? [{ y: C.der[C.prev][key], cls: 'prv' }] : []).concat([{ y: C.der[C.Y][key], cls: 'cur' }]);
      const band = key => ({ lo: C.A[key].lo, hi: C.A[key].hi });
      const block = (title, key, unit, zero) => `<figure class="rfig"><figcaption>${title}</figcaption>` +
        Charts.doyChart({ series: series(key), band: band(key), months, yUnit: unit, W, H: 150, lang: L, zero, today: C.lastIdx }) + legend(t, C) + '</figure>';
      const s = C.stats;
      const tr = (k, cur, mean, d, u, dev) => `<tr><th>${k}</th><td>${cur}</td><td>${mean}</td><td class="${dev && dev.cls || ''}">${dev ? dev.v : ''}</td></tr>`;
      const pctDev = (a, b) => b ? { v: sign((a / b - 1) * 100, 0) + ' %', cls: a < b ? 'neg' : 'pos' } : null;
      const absDev = (a, b, d, u) => a != null && b != null ? { v: sign(a - b, d) + (u ? ' ' + u : ''), cls: '' } : null;
      cli += `<p class="rsub">${t('climIntro', { a: C.from, b: C.to, d: new Date(C.last).toLocaleDateString(L) })}</p>` +
        `<table class="rstat"><thead><tr><th></th><th>${C.Y}</th><th>Ø ${C.from}–${C.to}</th><th>${t('sAnom')}</th></tr></thead><tbody>` +
        tr(t('sP'), nf(s.p.cur, 0) + ' mm', nf(s.p.mean, 0) + ' mm', 0, '', pctDev(s.p.cur, s.p.mean)) +
        tr(t('sK'), sign(s.k.cur, 0) + ' mm', sign(s.k.mean, 0) + ' mm', 0, '', absDev(s.k.cur, s.k.mean, 0, 'mm')) +
        tr(t('sT'), nf(s.t.cur, 1) + ' °C', nf(s.t.mean, 1) + ' °C', 0, '', absDev(s.t.cur, s.t.mean, 1, 'K')) +
        tr(t('sGdd'), nf(s.gdd.cur, 0), nf(s.gdd.mean, 0), 0, '', pctDev(s.gdd.cur, s.gdd.mean)) +
        tr(t('sRain'), nf(s.rain.cur, 0), nf(s.rain.mean, 0), 0, '', absDev(s.rain.cur, s.rain.mean, 0)) +
        tr(t('sFrost'), nf(s.frost.cur, 0), nf(s.frost.mean, 0), 0, '', absDev(s.frost.cur, s.frost.mean, 0)) +
        tr(t('sHot'), nf(s.hot.cur, 0), nf(s.hot.mean, 1), 0, '', absDev(s.hot.cur, s.hot.mean, 0)) +
        (s.lastFrost.cur != null && s.lastFrost.mean != null ? tr(t('sLastFrost'), dateOfDoy(s.lastFrost.cur, L), dateOfDoy(Math.round(s.lastFrost.mean), L), 0, '', { v: sign(s.lastFrost.cur - s.lastFrost.mean, 0) + ' ' + t('days') }) : '') +
        (s.wettest.i >= 0 ? tr(t('sWettest'), nf(s.wettest.v, 1) + ' mm', dateOfDoy(s.wettest.i, L), 0, '', null) : '') +
        `</tbody></table>` +
        block(t('cPrecipCum'), 'cp', 'mm', true) +
        block(t('cKwbCum'), 'ck', 'mm', true) +
        `<figure class="rfig"><figcaption>${t('cMonthly')}</figcaption>` +
        Charts.monthBars({ a: C.monthly.cur, b: C.monthly.mean, months, W, H: 140, lang: L }) +
        `<div class="lg"><span class="k cur"></span>${C.Y}<span class="k meanbar"></span>${t('legMean', { a: C.from, b: C.to })}</div></figure>` +
        block(t('cTemp'), 't7', '°C', false) +
        block(t('cGdd'), 'gdd', '°C·d', true) +
        block(t('cSoilM'), 'sm', 'm³/m³', false) +
        `<p class="rsrc">${t('climNote')}</p>`;
    } else cli = na(rep.cl);
    out.climate = sec('clim', t('secClimate'), cli);

    /* ---- Vegetation */
    let veg = '';
    if (rep.nd && rep.nd.ok) {
      const ys = Object.keys(rep.nd.v.years).map(Number).sort();
      const arr = y => { const a = new Array(365).fill(null); (rep.nd.v.years[y] || []).forEach(([d, v]) => { a[Math.min(364, d)] = v; }); return a; };
      const Yn = ys[ys.length - 1];
      const ser = ys.map(y => ({ y: arr(y), cls: y === Yn ? 'cur' : y === Yn - 1 ? 'prv' : 'oth', dots: true }));
      veg = Charts.doyChart({ series: ser, months, yUnit: 'NDVI', W, H: 150, lang: L, connect: true, today: doyOf(new Date(rep.ts).toISOString().slice(0, 10)) }) +
        `<div class="lg">${ys.slice().reverse().map(y => `<span class="k ${y === Yn ? 'cur' : y === Yn - 1 ? 'prv' : 'oth'}"></span>${y}`).join('')}</div>` +
        `<p class="rsrc">${t('vegNote')}</p>`;
    } else veg = rep.nd && rep.nd.pending ? `<div class="empty small"><span class="spin"></span> ${t('vegBusy')}</div>` : na(rep.nd);
    out.veg = sec('veg', t('secVeg'), veg);

    /* ---- Relief */
    let rel = '';
    if (dem) {
      const b = dem.slopeBounds;
      const labels = [`< ${b[0]} %`].concat(b.slice(0, -1).map((x, i) => `${x}–${b[i + 1]} %`)).concat([`> ${b[b.length - 1]} %`]);
      rel += `<dl class="rdl two">${row(t('elevRange'), `${nf(dem.elevMin, 0)} / ${nf(dem.elevMean, 0)} / ${nf(dem.elevMax, 0)}`, 'm')}` +
        row(t('relief'), nf(dem.elevMax - dem.elevMin, 0), 'm') + row(t('kSlope'), nf(dem.slopeMean, 1), '%') + row(t('slopeP90'), nf(dem.slopeP90, 1), '%') + '</dl>' +
        `<figure class="rfig"><figcaption>${t('profileLong')}</figcaption>` +
        Charts.profile({ pts: dem.profileLong, W, H: 120, lang: L, labels: ['A', 'B'] }) + '</figure>' +
        (dem.profileCross ? `<figure class="rfig"><figcaption>${t('profileCross')}</figcaption>` + Charts.profile({ pts: dem.profileCross, W, H: 110, lang: L, labels: ['C', 'D'] }) + '</figure>' : '') +
        `<div class="rtwo wide"><figure class="rfig"><figcaption>${t('slopeClasses')}</figcaption>` +
        Charts.shareBars({ items: dem.slopeClasses.map((v, i) => ({ label: labels[i], v, cls: i >= 2 ? 'warn' : 'cur' })), W: 230 }) + '</figure>' +
        `<figure class="rfig"><figcaption>${t('aspect')}</figcaption>` + Charts.rose({ v: dem.aspect, dirs: dir8, S: 140 }) +
        `<div class="lg small">${t('flatShare', { v: nf(dem.flat * 100, 0) })}</div></figure></div>` +
        `<p class="rsrc">${t('demNote', { r: nf(dem.res, 0) })}</p>`;
    } else rel = na(rep.dem);
    out.relief = sec('rel', t('secRelief'), rel);

    /* ---- Boden */
    let soil = '';
    if (rep.nr) {
      soil += `<h5>${t('rNrw')}</h5>`;
      if (rep.nr.ok && rep.nr.v) { const v = rep.nr.v; soil += `<dl class="rdl">${row(t('rBwz'), esc(v.bwz || '—'))}${v.typ ? row(t('rTyp'), esc(v.typ)) : ''}${v.art ? row(t('rArt'), esc(v.art)) : ''}${v.nfk ? row(t('rNfkShort'), esc(v.nfk), 'mm') : ''}${v.zph ? row(t('rZph'), esc(v.zph)) : ''}</dl>`; }
      else soil += na(rep.nr);
    }
    if (rep.ni) {
      soil += `<h5>${t('rNi')}</h5>`;
      if (rep.ni.ok && rep.ni.v) { const v = rep.ni.v; soil += `<dl class="rdl">${row(t('rBz'), esc(v.bz || '—'))}${row(t('rAz'), esc(v.az || '—'))}${v.klasse ? row(t('rKlasse'), esc(v.klasse) + (v.text ? ' <small>' + esc(v.text) + '</small>' : '')) : ''}</dl>`; }
      else soil += na(rep.ni);
    }
    if (rep.bg) {
      soil += `<h5>${t('rDe')}</h5>`;
      if (rep.bg.ok) soil += '<dl class="rdl">' + BGR.map(b => {
        const x = rep.bg.v[b.k];
        if (x == null) return row(t(b.k), '—');
        if (b.text) return row(t(b.k), esc(x));
        if (b.cls) return row(t(b.k), (L === 'de' ? 'Klasse ' : 'class ') + nf(x, 0), '(0–5)');
        return row(t(b.k), nf(x, b.dec), b.u);
      }).join('') + '</dl>';
      else soil += na(rep.bg);
    }
    soil += `<h5>${t('rSoil')}</h5>`;
    if (sgv && Object.keys(sgv).length) {
      if (sgv.ocs && sgv.ocs['0-30cm'] != null) soil += `<dl class="rdl">${row(t('rOcs'), nf(sgv.ocs['0-30cm'], 0), 't C/ha')}${texture ? row(t('rTexture'), esc(texture)) : ''}</dl>`;
      const dl = d => d.replace('-', '–').replace('cm', ' cm');
      const pts = DEPTHS.map(d => ({ label: dl(d), clay: sgVal('clay', d), silt: sgVal('silt', d), sand: sgVal('sand', d) }));
      soil += `<div class="rtwo wide"><figure class="rfig"><figcaption>${t('textureTri')}</figcaption>` +
        Charts.textureTriangle({ points: pts, names: [t('rSand'), t('rSilt'), t('rClay')], W: 210 }) +
        `<div class="lg small">${pts.map((p, i) => `<span class="k dot d${i}"></span>${p.label}`).join('')}</div></figure>` +
        `<figure class="rfig"><figcaption>${t('grainDepth')}</figcaption>` + Charts.grainBars({ rows: pts, W: 230 }) +
        `<div class="lg small"><span class="k sand"></span>${t('rSand')}<span class="k silt"></span>${t('rSilt')}<span class="k clay"></span>${t('rClay')}</div></figure></div>`;
      soil += `<table class="rtable"><thead><tr><th></th>${DEPTHS.map(d => `<th>${d.replace('-', '–').replace('cm', '')}<small>cm</small></th>`).join('')}</tr></thead><tbody>` +
        SG.map(def => `<tr><th>${t(def.k)}${def.u ? ' <small>' + def.u + '</small>' : ''}</th>${DEPTHS.map(d => `<td>${nf(sgVal(def.p, d), def.dec)}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
    } else soil += na(rep.sg);
    out.soil = sec('soil', t('secSoil'), soil);
    return out;
  }

  const ORDER = ['summary', 'map', 'cad', 'now', 'climate', 'veg', 'relief', 'soil'];

  function render(field, rep, host, api) {
    const { t, lang } = api;
    const { nf } = fmt(lang());
    const w = Math.max(280, Math.min(420, (host.clientWidth || 340) - 2));
    const S = sections(field, rep, api, { mapW: w, chartW: 340 });
    const busy = isPending(rep);
    const loc = rep.loc && rep.loc.ok ? [rep.loc.v.place, rep.loc.v.county].filter(Boolean).join(' · ') : '';
    host.innerHTML = `<div class="report-head" style="--fc:${field.color}">
        <span class="swatch"></span><b>${esc(field.name)}</b>
        <span class="rmeta">${nf(field.area / 1e4, 2)} ha${field.crop ? ' · ' + esc(field.crop) : ''}${loc ? ' · ' + esc(loc) : ''}</span>
      </div>
      <div class="rexport">
        <div class="rexport-head"><span>⇩ ${t('exportHead')}</span><small>${busy ? '<span class="spin"></span> ' + t('exportWait') : t('exportHint')}</small></div>
        <div class="rexport-btns">
          <button class="btn primary" data-exp="pdf">⇩ ${t('exportPdf')}</button>
          <button class="btn" data-exp="csv">▦ ${t('exportCsv')}</button>
        </div>
      </div>
      <nav class="rtoc">${ORDER.filter(k => S[k]).map(k => `<button data-go="${k}">${t('toc_' + k)}</button>`).join('')}</nav>` +
      ORDER.map(k => S[k]).join('') +
      `<p class="rnote">${t('rNote')}</p>
      <div class="rfoot"><span>${t('reportFrom', { d: new Date(rep.ts).toLocaleString(lang(), { dateStyle: 'medium', timeStyle: 'short' }) })}</span>
      <button class="btn small" id="reportRefresh">⟳ ${t('reportRefresh')}</button></div>`;
    const btn = host.querySelector('#reportRefresh');
    if (btn) btn.onclick = () => show(field, host, api, true);
    host.querySelectorAll('[data-exp]').forEach(b => { b.onclick = () => exportReport(field, api, b.dataset.exp); });
    const secMap = { summary: 'sum', map: 'map', cad: 'cad', now: 'now', climate: 'clim', veg: 'veg', relief: 'rel', soil: 'soil' };
    host.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { const s = host.querySelector(`[data-sec="${secMap[b.dataset.go]}"]`); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
  }

  /* Niederschlag (Balken) und ET₀ (Linie), 30 Tage zurück + 7 voraus */
  function chart(w, t, lang, W) {
    return `<figure class="rfig"><figcaption>${t('rChart')}</figcaption>` +
      Charts.daily({ days: w.days, today: w.today, W: W || 340, H: 170, lang: lang(), labels: { today: t('rToday'), unit: t('mmDay'), forecast: t('forecast') } }) +
      `<div class="lg"><span class="k rain"></span>${t('rRain')}<span class="k rainfc"></span>${t('rRainFc')}<span class="k et"></span>${t('rEt0')}</div></figure>`;
  }

  /* ================================================ Export
     Eine Zeilenliste speist CSV und den Datenanhang der Druckfassung.
     Sprache, Spaltenköpfe und Zahlenformat folgen der Oberflächensprache. */
  function rows(field, rep, api) {
    const { t, lang } = api;
    const de = lang() === 'de';
    const out = [];
    const add = (sec, param, depth, value, unit, src, dec) => out.push({ sec, param, depth: depth || '', value, unit: unit || '', src, dec });
    const fail = (sec, r, src) => add(sec, '—', '', r && r.ok ? t('noValue') : t('rUnavailable'), '', src);

    /* Schlag */
    const G = t('secMap'), geo = Terrain.geometry(field), SRC_G = t('brand') + ' v2';
    add(G, t('area'), '', field.area / 1e4, 'ha', SRC_G, 2);
    add(G, t('perimeter'), '', field.perimeter, 'm', SRC_G, 0);
    add(G, t('lengthWidth'), '', Math.round(geo.length) + ' × ' + Math.round(geo.width), 'm', SRC_G);
    add(G, t('orientation'), '', geo.bearing, '°', SRC_G, 0);
    add(G, t('compactness'), '', geo.compactness, '', SRC_G, 2);
    add(G, t('vertices'), '', geo.vertices, '', SRC_G, 0);
    if (rep.loc && rep.loc.ok) add(G, t('rLocation'), '', [rep.loc.v.place, rep.loc.v.county, rep.loc.v.state, rep.loc.v.country].filter(Boolean).join(', '), '', 'OpenStreetMap Nominatim');
    geo.edges.forEach((e, i) => add(G, t('edge') + ' ' + (i + 1), '', e.len, 'm', SRC_G, 1));

    /* Kataster */
    if (rep.ka && rep.ka.ok && rep.ka.v && !rep.ka.v.empty) {
      const ka = rep.ka.v, Kt = t('secCad'), SRC_K = CADASTRE[ka.state].attr.replace(/^© /, '');
      if (ka.az != null) add(Kt, t('kAzMean'), '', ka.az, '', SRC_K, 0);
      if (ka.bz != null) add(Kt, t('kBzMean'), '', ka.bz, '', SRC_K, 0);
      ka.parcels.forEach(p => add(Kt, t('cadParcelTitle'), `${t('cadGem')} ${p.gemarkung || '—'} · ${t('cadFlur')} ${p.flur || '—'} · ${t('cadNr')} ${p.zaehler || '—'}${p.nenner ? '/' + p.nenner : ''}`, p.flaeche != null ? p.flaeche / 1e4 : '—', 'ha', SRC_K, 4));
      ka.soil.forEach(x => add(Kt, t('cadSoilTitle'), (KULTUR[x.kultur] ? KULTUR[x.kultur][de ? 0 : 1] : (x.kultur || '')) + ` · ${t('cadBz')} ${x.bz != null ? x.bz : '—'} · ${t('cadAz')} ${x.az != null ? x.az : '—'}`, x.hits / ka.n * 100, '% ≈', SRC_K, 0));
    }

    /* Relief */
    const Rl = t('secRelief'), SRC_R = 'AWS Terrain Tiles (SRTM/EU-DEM)';
    if (rep.dem && rep.dem.ok) {
      const d = rep.dem.v;
      add(Rl, t('elevMin'), '', d.elevMin, 'm', SRC_R, 0); add(Rl, t('elevMean'), '', d.elevMean, 'm', SRC_R, 0); add(Rl, t('elevMax'), '', d.elevMax, 'm', SRC_R, 0);
      add(Rl, t('kSlope'), '', d.slopeMean, '%', SRC_R, 1); add(Rl, t('slopeP90'), '', d.slopeP90, '%', SRC_R, 1);
      const b = d.slopeBounds;
      d.slopeClasses.forEach((v, i) => add(Rl, t('slopeClasses'), i === 0 ? `< ${b[0]} %` : i === b.length ? `> ${b[b.length - 1]} %` : `${b[i - 1]}–${b[i]} %`, v * 100, '%', SRC_R, 0));
      d.aspect.forEach((v, i) => add(Rl, t('aspect'), t('dirs')[i], v * 100, '%', SRC_R, 0));
      add(Rl, t('aspect'), t('flat'), d.flat * 100, '%', SRC_R, 0);
    } else fail(Rl, rep.dem, SRC_R);

    /* Aktuell */
    const W = t('rWeather'), SRC_W = 'Open-Meteo (DWD ICON, ECMWF …)';
    if (rep.wx && rep.wx.ok) {
      const w = rep.wx.v;
      add(W, t('rP30'), '', w.p30, 'mm', SRC_W, 1); add(W, t('rEt30'), '', w.e30, 'mm', SRC_W, 1);
      add(W, t('rKwb'), '', w.p30 - w.e30, 'mm', SRC_W, 1); add(W, t('rP7'), '', w.p7, 'mm', SRC_W, 1);
      w.moist.forEach(([d, v]) => add(W, t('rMoist') + ' (' + t('rNow') + ')', d, v, 'm³/m³', SRC_W, 3));
      w.temp.forEach(([d, v]) => add(W, t('rTemp') + ' (' + t('rNow') + ')', d, v, '°C', SRC_W, 1));
    } else fail(W, rep.wx, SRC_W);

    /* Witterung */
    const C = climo(rep), K = t('secClimate'), SRC_C = 'Open-Meteo Archive (ERA5/ERA5-Land)';
    if (C) {
      const s = C.stats, mean = `Ø ${C.from}–${C.to}`;
      const pair = (label, a, b, unit, dec) => { add(K, label, C.Y + ' ' + t('toDate'), a, unit, SRC_C, dec); add(K, label, mean + ' ' + t('toDate'), b, unit, SRC_C, dec); };
      pair(t('sP'), s.p.cur, s.p.mean, 'mm', 0); pair(t('sK'), s.k.cur, s.k.mean, 'mm', 0); pair(t('sT'), s.t.cur, s.t.mean, '°C', 1);
      pair(t('sGdd'), s.gdd.cur, s.gdd.mean, '°C·d', 0); pair(t('sRain'), s.rain.cur, s.rain.mean, '', 0);
      pair(t('sFrost'), s.frost.cur, s.frost.mean, '', 0); pair(t('sHot'), s.hot.cur, s.hot.mean, '', 1);
      pair(t('kSm'), s.sm.cur, s.sm.mean, 'm³/m³', 3);
      t('months').forEach((m, i) => {
        if (C.monthly.cur[i] != null) add(K, t('cMonthly'), m + ' ' + C.Y, C.monthly.cur[i], 'mm', SRC_C, 1);
        add(K, t('cMonthly'), m + ' ' + mean, C.monthly.mean[i], 'mm', SRC_C, 1);
      });
    } else fail(K, rep.cl, SRC_C);

    /* Vegetation */
    const V = t('secVeg'), SRC_V = 'NASA ORNL DAAC · MODIS MOD13Q1';
    if (rep.nd && rep.nd.ok) Object.keys(rep.nd.v.years).sort().forEach(y => rep.nd.v.years[y].forEach(([, v, d]) => add(V, 'NDVI', d, v, '', SRC_V, 3)));
    else fail(V, rep.nd, SRC_V);

    /* Boden */
    if (rep.nr) {
      const S = t('rNrw'), SRC = 'Geologischer Dienst NRW · IS BK50';
      if (rep.nr.ok && rep.nr.v) {
        const v = rep.nr.v;
        add(S, t('rBwz'), '', v.bwz || '—', '', SRC);
        if (v.typ) add(S, t('rTyp'), '', v.typ, '', SRC);
        if (v.art) add(S, t('rArt'), '', v.art, '', SRC);
        if (v.nfk) add(S, t('rNfkShort'), '', v.nfk, 'mm', SRC);
        if (v.zph) add(S, t('rZph'), '', v.zph, '', SRC);
      } else fail(S, rep.nr, SRC);
    }
    if (rep.ni) {
      const S = t('rNi'), SRC = 'LBEG Niedersachsen · NIBIS, Bodenschätzung 1:5.000';
      if (rep.ni.ok && rep.ni.v) {
        const v = rep.ni.v;
        add(S, t('rBz'), '', v.bz || '—', '', SRC);
        add(S, t('rAz'), '', v.az || '—', '', SRC);
        if (v.klasse) add(S, t('rKlasse'), '', v.klasse + (v.text ? ' — ' + v.text : ''), '', SRC);
      } else fail(S, rep.ni, SRC);
    }
    if (rep.bg) {
      const S = t('rDe'), SRC = 'BGR, 1:1.000.000';
      if (rep.bg.ok) {
        BGR.forEach(b => {
          const x = rep.bg.v[b.k];
          if (x == null) add(S, t(b.k), '', '—', b.u, SRC);
          else if (b.text) add(S, t(b.k), '', x, '', SRC);
          else if (b.cls) add(S, t(b.k), '', x, (de ? 'Klasse' : 'class') + ' 0–5', SRC, 0);
          else add(S, t(b.k), '', x, b.u, SRC, b.dec);
        });
      } else fail(S, rep.bg, SRC);
    }
    const S = t('rSoil'), SRC = 'ISRIC SoilGrids 2.0 (250 m)';
    if (rep.sg && rep.sg.ok && Object.keys(rep.sg.v).length) {
      const sv = rep.sg.v;
      const val = (p, d) => { const def = SG.find(x => x.p === p); const r = sv[p] && sv[p][d]; return r == null ? null : r / def.d; };
      if (sv.ocs && sv.ocs['0-30cm'] != null) add(S, t('rOcs'), '0–30 cm', sv.ocs['0-30cm'], 't C/ha', SRC, 0);
      const c0 = val('clay', '0-5cm'), si0 = val('silt', '0-5cm'), sa0 = val('sand', '0-5cm');
      if (c0 != null && si0 != null && sa0 != null) add(S, t('rTexture'), '0–5 cm', textureClass(c0, si0, sa0, lang()), '', SRC);
      SG.forEach(def => DEPTHS.forEach(d => {
        const v = val(def.p, d);
        add(S, t(def.k), d.replace('-', '–').replace('cm', ' cm'), v == null ? '—' : v, def.u, SRC, def.dec);
      }));
    } else fail(S, rep.sg, SRC);
    return out;
  }

  function meta(field, rep, api) {
    const { t, lang } = api;
    const d = s => new Date(s).toLocaleString(lang(), { dateStyle: 'medium', timeStyle: 'short' });
    return [
      [t('fieldName'), field.name],
      [t('area'), num(field.area / 1e4, 2, lang()) + ' ha'],
      [t('perimeter'), num(field.perimeter, 0, lang()) + ' m'],
      [t('fieldCrop'), field.crop || '—'],
      [t('centre'), field.center[1].toFixed(6) + ', ' + field.center[0].toFixed(6)],
      [t('rValuesFrom'), d(rep.ts)],
      [t('exportedAt'), d(Date.now())],
      [t('generator'), t('brand') + ' v2 · Soil Intelligence Console']
    ];
  }

  /* Zahl ohne Tausendertrennzeichen — Excel liest sie so zuverlässig ein */
  function num(v, dec, lang) {
    if (typeof v !== 'number' || isNaN(v)) return v == null ? '' : String(v);
    const s = v.toFixed(dec == null ? 2 : dec);
    return lang === 'de' ? s.replace('.', ',') : s;
  }

  function slug(s) {
    return String(s || 'feld').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'feld';
  }
  function fileBase(field, api) {
    return `${api.t('fileReport')}-${slug(field.name)}-${new Date().toISOString().slice(0, 10)}`;
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* CSV: Deutsch mit Semikolon und Dezimalkomma, Englisch mit Komma und Punkt;
     UTF-8 mit BOM, damit Excel Umlaute und Einheiten richtig zeigt. */
  function toCsv(field, rep, api) {
    const { t, lang } = api;
    const L = lang(), sep = L === 'de' ? ';' : ',';
    const cell = v => { const s = String(v == null ? '' : v); return (s.includes(sep) || /["\n\r]/.test(s)) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const line = arr => arr.map(cell).join(sep);
    const lines = [line([t('reportTitle') + ' · ' + field.name])];
    meta(field, rep, api).forEach(m => lines.push(line(m)));
    lines.push('', line([t('colSection'), t('colParam'), t('colDepth'), t('colValue'), t('colUnit'), t('colSource')]));
    rows(field, rep, api).forEach(r => lines.push(line([r.sec, r.param, r.depth, num(r.value, r.dec, L), r.unit, r.src])));
    const C = climo(rep);
    if (C) {
      lines.push('', line([t('rDailyYear', { y: C.Y })]));
      lines.push(line([t('colDate'), t('rRain') + ' (mm)', t('rEt0') + ' (mm)', t('tMean') + ' (°C)', t('tMin') + ' (°C)', t('tMax') + ' (°C)', t('kSm') + ' (m³/m³)']));
      const cl = rep.cl.v;
      cl.time.forEach((d, i) => { if (+d.slice(0, 4) === C.Y && cl.p[i] != null) lines.push(line([d, num(cl.p[i], 1, L), num(cl.e[i], 2, L), num(cl.t[i], 1, L), num(cl.tn[i], 1, L), num(cl.tx[i], 1, L), num(cl.sm[i], 3, L)])); });
    }
    if (rep.wx && rep.wx.ok) {
      lines.push('', line([t('rDaily')]));
      lines.push(line([t('colDate'), t('rRain') + ' (mm)', t('rEt0') + ' (mm)', t('colForecast')]));
      rep.wx.v.days.forEach(d => lines.push(line([d.d, num(d.p, 1, L), num(d.e, 2, L), d.f ? t('yes') : t('no')])));
    }
    lines.push('', line([t('rNote')]));
    return '﻿' + lines.join('\r\n');
  }

  /* Druckfassung: helles, eigenständiges Dokument mit allen Grafiken */
  const PRINT_CSS = `
  :root { color-scheme: light; --ink:#1b2733; --ink2:#3d4b57; --ink3:#6b7a86; --line:#e3e8ec; --acc:#0f6f68; --prv:#a3b1bf; }
  * { box-sizing: border-box; }
  body { font: 11.5px/1.5 system-ui, -apple-system, "Segoe UI", Arial, sans-serif; color: var(--ink); background: #fff; margin: 0 auto; max-width: 780px; padding: 0 18px; }
  header.top { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid var(--acc); padding-bottom: 10px; margin-bottom: 14px; }
  header.top .sw { width: 16px; height: 16px; border-radius: 4px; border: 1px solid #0003; }
  h1 { font-size: 20px; margin: 0; } header.top small { color: var(--ink3); display: block; }
  .rsec { break-inside: auto; border-top: 1px solid var(--line); padding: 12px 0 6px; }
  .rsec h4 { font-size: 12.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--acc); margin: 0 0 8px; }
  .rsec h5 { font-size: 11.5px; margin: 12px 0 4px; color: var(--ink2); }
  .rsub, .rsrc { color: var(--ink3); font-size: 10.5px; margin: 4px 0 8px; }
  .rcards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
  .rcard { border: 1px solid var(--line); border-radius: 8px; padding: 7px 9px; display: flex; flex-direction: column; }
  .rcard .v { font-size: 16px; font-weight: 600; } .rcard .v small { font-size: 10px; color: var(--ink3); margin-left: 3px; font-weight: 400; }
  .rcard.txt .v { font-size: 12.5px; } .rcard .l { font-size: 10px; color: var(--ink2); } .rcard .d { font-size: 9.5px; color: var(--ink3); }
  .rcard.warn { border-color: #e7a13c; } .rcard.good { border-color: #4f9fd8; }
  .rnotes { margin: 6px 0; padding-left: 18px; color: var(--ink2); } .rnotes li { margin: 2px 0; }
  .rdl { display: grid; grid-template-columns: auto 1fr; gap: 2px 14px; margin: 4px 0; }
  .rdl.two { grid-template-columns: auto 1fr auto 1fr; }
  .rdl dt { color: var(--ink3); } .rdl dd { margin: 0; font-weight: 600; } .rdl dd small, .rdl dt small { color: var(--ink3); font-weight: 400; }
  .rdl dt.h { grid-column: 1 / -1; color: var(--ink2); }
  .rtwo { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .rkpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
  .rkpis > div { border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; display: flex; flex-direction: column; }
  .rkpis .v { font-size: 15px; font-weight: 600; } .rkpis .u, .rkpis .l { font-size: 9.5px; color: var(--ink3); }
  .mbar { display: none; }
  table { width: 100%; border-collapse: collapse; }
  .rtable th, .rtable td, .rstat th, .rstat td, .data th, .data td { padding: 3px 6px; border-bottom: 1px solid var(--line); text-align: right; }
  .rtable th:first-child, .rstat th:first-child, .data td:nth-child(-n+3), .data th:nth-child(-n+3) { text-align: left; }
  .rstat td.neg { color: #b4471d; } .rstat td.pos { color: #1f6fb0; }
  .rtable thead th, .rstat thead th, .data th { color: var(--ink3); font-weight: 500; font-size: 10px; }
  .rfig { margin: 10px 0; break-inside: avoid; } .rfig figcaption, .rchart figcaption { font-size: 10.5px; color: var(--ink2); margin-bottom: 3px; font-weight: 600; }
  svg { max-width: 100%; }
  .ch { width: 100%; height: auto; display: block; }
  .ch-grid { stroke: #e6ebef; } .ch-grid.v { stroke: #f1f4f6; } .ch-zero { stroke: #9aa7b1; }
  .ch-tick { fill: #6b7a86; font: 8px system-ui, sans-serif; } .ch-lab { fill: #3d4b57; font: bold 8px system-ui; }
  .ch-band { fill: #e3eaf0; } .ch-area { fill: #d7ecea; }
  .ch-line { fill: none; stroke-width: 1.2; stroke-linejoin: round; }
  .ch-line.cur { stroke: var(--acc); stroke-width: 2.4; } .ch-line.prv { stroke: var(--prv); stroke-width: 1.2; } .ch-line.mean { stroke: #5b6b78; stroke-dasharray: 3 3; } .ch-line.oth { stroke: #b8c2ca; }
  .ch-pt.cur { fill: var(--acc); } .ch-pt.prv { fill: var(--prv); } .ch-pt.oth { fill: #b8c2ca; }
  .ch-today { stroke: #9aa7b1; stroke-dasharray: 2 2; }
  .ch-bar.cur { fill: var(--acc); } .ch-bar.prv { fill: var(--prv); } .ch-bar.warn { fill: #d68a00; } .ch-bar.mean { fill: #b8c2ca; } .ch-track { fill: #eef2f5; }
  .ch-sector { fill: #9fd3cd; stroke: var(--acc); stroke-width: .6; } .ch-tri { fill: none; stroke: #6b7a86; }
  .ch-dot { stroke: #fff; stroke-width: 1.2; } .ch-dot.d0 { fill: var(--acc); } .ch-dot.d1 { fill: var(--prv); } .ch-dot.d2 { fill: #b4471d; }
  .ch-grain.sand { fill: #e8cf8f; } .ch-grain.silt { fill: #c49b6c; } .ch-grain.clay { fill: #875a3d; } .ch-in { fill: #1b2733; font: 8px system-ui; }
  .lg { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; font-size: 9.5px; color: var(--ink3); margin-top: 3px; }
  .lg .k { display: inline-block; width: 14px; height: 3px; margin-right: -8px; vertical-align: middle; }
  .lg .k.cur { background: var(--acc); height: 3px; } .lg .k.prv { background: var(--prv); } .lg .k.oth { background: #b8c2ca; }
  .lg .k.mean { border-top: 2px dashed #5b6b78; height: 0; } .lg .k.band { background: #e3eaf0; height: 8px; } .lg .k.meanbar { background: #b8c2ca; height: 8px; }
  .lg .k.dot { width: 8px; height: 8px; border-radius: 50%; } .lg .k.d0 { background: var(--acc); } .lg .k.d1 { background: var(--prv); } .lg .k.d2 { background: #b4471d; }
  .lg .k.sand { background: #e8cf8f; height: 8px; } .lg .k.silt { background: #c49b6c; height: 8px; } .lg .k.clay { background: #875a3d; height: 8px; }
  .ch-rain { fill: #2f7fd1; } .ch-rain.fc { fill: #bcd6f3; stroke: #2f7fd1; stroke-width: .6; stroke-dasharray: 2 1.5; }
  .ch-et { fill: none; stroke: #c2255c; stroke-width: 1.8; } .ch-et.fc { stroke-dasharray: 3 2; }
  .ch-tickmark { stroke: #9aa7b1; } .ch-tickmark.major { stroke: #5b6b78; } .ch-todaybg { fill: #f2f5f7; }
  .lg .k.rain { height: 8px; width: 8px; background: #2f7fd1; } .lg .k.rainfc { height: 8px; width: 8px; background: #bcd6f3; outline: 1px dashed #2f7fd1; } .lg .k.et { background: #c2255c; }
  table.rstat.cad td, table.rstat.cad th { text-align: right; } table.rstat.cad td.l, table.rstat.cad th:first-child { text-align: left; }
  .fm { border-radius: 8px; margin: 4px 0 8px; }
  .fm-poly { stroke-linejoin: round; } .fm-poly.hole { stroke-dasharray: 4 3; }
  .fm-len { fill: #fff; font: 600 10.5px system-ui, sans-serif; paint-order: stroke; stroke: rgba(0,0,0,.85); stroke-width: 3px; }
  .fm-vtx { fill: #fff; stroke: #000; stroke-width: .8; } .fm-north { fill: #fff; stroke: #000; stroke-width: 1; }
  .fm-n { fill: #fff; font: bold 10px system-ui; paint-order: stroke; stroke: #000; stroke-width: 2.5px; } .fm-scale { fill: #fff; stroke: #000; stroke-width: 1; }
  .fm-lab { font: 600 10px system-ui, sans-serif; paint-order: stroke; stroke-width: 3px; } .fm-lab.parcel { fill: #fff; stroke: rgba(0,0,0,.85); } .fm-lab.soil { fill: #ffe08a; stroke: rgba(60,30,0,.9); }
  .lg .k.lblp { width: 10px; height: 10px; background: #fff; border: 1px solid #333; } .lg .k.lbls { width: 10px; height: 10px; background: #ffe08a; border: 1px solid #7a5200; }
  .empty { color: var(--ink3); } .spin { display: none; }
  .note { margin-top: 18px; padding: 10px 12px; background: #f3f6f8; border-radius: 6px; color: var(--ink2); }
  h2.app { font-size: 12.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--acc); margin: 22px 0 6px; break-before: page; }
  .data td { font-size: 10px; } .data td.s { color: var(--ink3); font-size: 9.5px; text-align: left; }
  footer { margin-top: 16px; color: #7a8894; font-size: 10px; }
  @media print { body { margin: 0 auto; } .noprint { display: none; } tr { break-inside: avoid; } @page { margin: 14mm 12mm; } }`;

  function toHtml(field, rep, api) {
    const { t, lang } = api;
    const L = lang();
    const S = sections(field, rep, api, { print: true, mapW: 720, chartW: 700 });
    return `<!doctype html><html lang="${L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t('reportTitle'))} · ${esc(field.name)}</title><style>${PRINT_CSS}</style></head><body>
<header class="top"><span class="sw" style="background:${esc(field.color)}"></span><div><h1>${esc(t('reportTitle'))}: ${esc(field.name)}</h1>
<small>${esc(t('brand'))} v2 · ${esc(new Date(rep.ts).toLocaleString(L, { dateStyle: 'long', timeStyle: 'short' }))}</small></div></header>
${ORDER.map(k => S[k] || '').join('')}
<p class="note">${esc(t('rNote'))}</p>
<footer>ISRIC SoilGrids (CC BY 4.0) · BGR · Geologischer Dienst NRW / LBEG Niedersachsen (dl-de/by-2-0) · ALKIS der Länder (siehe Kataster) · Open-Meteo, ERA5 (CC BY 4.0) · NASA ORNL DAAC MODIS · Esri World Imagery · AWS Terrain Tiles · © OpenStreetMap</footer>
</body></html>`;
  }

  /* html2canvas übernimmt Stylesheet-Regeln nicht in inline-SVG:
     berechnete Farben und Linien als Attribute festschreiben */
  function inlineSvgStyles(doc) {
    const view = doc.defaultView;
    doc.querySelectorAll('svg *').forEach(el => {
      const cs = view.getComputedStyle(el);
      ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'fill-opacity', 'opacity', 'font-size', 'font-family', 'font-weight'].forEach(p => {
        const v = cs.getPropertyValue(p);
        if (v && v !== 'normal') el.setAttribute(p, v);
      });
      if (el.tagName.toLowerCase() === 'text' && cs.getPropertyValue('paint-order').includes('stroke')) el.setAttribute('paint-order', 'stroke');
    });
  }

  const H2P = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.12.1/html2pdf.bundle.min.js';
  async function toPdf(field, rep, api, name) {
    const ifr = document.createElement('iframe');
    ifr.setAttribute('aria-hidden', 'true');
    ifr.style.cssText = 'position:fixed;left:-12000px;top:0;width:820px;height:1400px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(ifr);
    try {
      await new Promise(ok => { ifr.onload = ok; ifr.srcdoc = toHtml(field, rep, api); });
      const doc = ifr.contentDocument;
      await Promise.all(Array.from(doc.images).map(img => img.complete ? null : new Promise(ok => { img.onload = img.onerror = ok; setTimeout(ok, 15000); })));
      inlineSvgStyles(doc);
      await new Promise((ok, err) => { const sc = doc.createElement('script'); sc.src = H2P; sc.onload = ok; sc.onerror = () => err(new Error('html2pdf')); doc.head.appendChild(sc); });
      // Optionen im Realm des Rahmens erzeugen — html2pdf prüft mit instanceof Array
      const W = ifr.contentWindow;
      const opts = W.JSON.parse(JSON.stringify({
        margin: [10, 10, 12, 10],
        image: { type: 'jpeg', quality: 0.9 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.rfig', '.rcards', '.rkpis', 'tr', '.fm', '.rnotes', 'h4', 'h5', '.rdl'] }
      }));
      const blob = await W.html2pdf().set(opts).from(doc.body).outputPdf('blob');
      download(blob, name);
    } finally { ifr.remove(); }
  }

  /** Wartet auf einen vollständigen Bericht und exportiert ihn. fmt: 'csv' | 'pdf' */
  const exporting = new Set();
  async function exportReport(field, api, fmt) {
    if (exporting.has(field.id + fmt)) return;
    exporting.add(field.id + fmt);
    const btns = document.querySelectorAll(`[data-exp="${fmt}"], [data-a="${fmt}"]`);
    btns.forEach(b => { b.disabled = true; b.dataset.label = b.innerHTML; b.innerHTML = '<span class="spin"></span> ' + api.t(fmt === 'pdf' ? 'pdfBusy' : 'exportWait'); });
    try {
      let rep = field.report;
      if (isPending(rep) || !rep || rep.v !== 4) {
        api.toast && api.toast(api.t('exportWait'));
        const job = inflight.get(field.id);
        if (job) rep = await job.promise;
        else { rep = await build(field); api.save(field.id, rep); field.report = rep; }
      }
      const base = fileBase(field, api);
      if (fmt === 'csv') download(new Blob([toCsv(field, rep, api)], { type: 'text/csv;charset=utf-8' }), base + '.csv');
      else await toPdf(field, rep, api, base + '.pdf');
      api.toast && api.toast(api.t('exportDone', { f: base + '.' + fmt }));
    } catch (e) {
      api.toast && api.toast(api.t('exportFail') + ' (' + (e.message || e) + ')');
    } finally {
      exporting.delete(field.id + fmt);
      document.querySelectorAll(`[data-exp="${fmt}"], [data-a="${fmt}"]`).forEach(b => { b.disabled = false; if (b.dataset.label) b.innerHTML = b.dataset.label; });
    }
  }

  /* ================================================ Öffentlich */
  const inflight = new Map();
  async function show(field, host, api, force) {
    if (!field) { host.innerHTML = `<div class="empty">${api.t('reportIdle')}</div>`; return; }
    // Berichte der alten Fassung (ohne Klima, Relief, NDVI) neu erzeugen
    const fresh = field.report && field.report.v === 4 && !isPending(field.report) && (Date.now() - new Date(field.report.ts).getTime() < 3 * 3600e3);
    if (fresh && !force) { render(field, field.report, host, api); return; }
    const paint = rep => { if (api.current() && api.current().id === field.id) render(field, rep, host, api); };
    let job = inflight.get(field.id);
    if (!job || force) {
      job = { listeners: new Set(), last: null };
      job.promise = build(field, rep => { job.last = rep; job.listeners.forEach(fn => fn(rep)); });
      inflight.set(field.id, job);
    }
    job.listeners.clear();
    job.listeners.add(paint);
    if (job.last) paint(job.last);
    const rep = await job.promise;
    if (inflight.get(field.id) === job) inflight.delete(field.id);
    api.save(field.id, rep);
    field.report = rep;
    paint(rep);
  }

  return { show, render, textureClass, parseText, parseNas, parseTh, exportReport, toCsv, toHtml, climo };
})();
