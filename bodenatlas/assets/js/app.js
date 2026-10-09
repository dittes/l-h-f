/* ==================================================================
   BODENATLAS v2 — Anwendung
   Eine Kartenmaschine (MapLibre GL) für flache Karte, Globus und
   3D-Gelände. Basiskarten ohne API-Schlüssel (OpenFreeMap, BKG,
   Sentinel-2, Esri, OSM). Fachebenen als WMS/XYZ-Rasterquellen.
   ================================================================== */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
  const INITIAL_QS = location.search;   // vor dem ersten writeUrl() festhalten
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* privat */ } }
  };

  /* ================================================== Zustand */
  function initialLang() {
    const u = new URLSearchParams(location.search).get('lang');
    if (u === 'de' || u === 'en') return u;
    const s = store.get('bodenatlas.lang');
    if (s === 'de' || s === 'en') return s;
    return (navigator.language || 'de').slice(0, 2) === 'de' ? 'de' : 'en';
  }

  const state = {
    lang: initialLang(),
    scope: 'de',
    basemapId: 'ofm-dark',
    projection: 'mercator',
    terrain: false,
    labels: true,
    inspect: true,
    active: new Map(),          // id → { def, opacity, variant, time }
    expanded: new Set(),
    filter: '',
    onlyActive: false,
    timeLayerId: null,
    tab: 'layers',
    panel: 'map',
    fieldsReady: false,
    firstSymbol: null,
    baseSymbols: []
  };

  /* ================================================== Sprache */
  function t(key, vars) {
    let s = (I18N[state.lang] && I18N[state.lang][key]);
    if (s == null) s = I18N.de[key];
    if (s == null) return key;
    if (vars) Object.keys(vars).forEach(k => { s = String(s).split('{' + k + '}').join(vars[k]); });
    return s;
  }
  const L = obj => obj == null ? '' : typeof obj === 'string' ? obj : (obj[state.lang] || obj.de || obj.en || '');
  const nf = (v, d) => new Intl.NumberFormat(state.lang, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v);
  const LAYER_BY_ID = new Map(LAYERS.map(l => [l.id, l]));

  /* ================================================== Karte */
  const map = new maplibregl.Map({
    container: 'map',
    style: styleFor(BASEMAPS[0]),
    center: VIEWS.de.center,
    zoom: VIEWS.de.zoom,
    maxPitch: 80,
    attributionControl: { compact: true },
    fadeDuration: reduceMotion ? 0 : 200,
    locale: {}
  });
  window.__bodenMap = map;   // für Fehlersuche in der Konsole

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'bottom-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

  /* Beschriftung über Rasterbasiskarten (Satellit, OSM): Ortsnamen, Straßen
     und Gewässer aus dem OpenFreeMap-Vektorstil — ohne Schlüssel. CARTO-
     Beschriftungskacheln sind inzwischen schlüsselpflichtig (Wasserzeichen). */
  let labelKit = null;
  const LABEL_IDS = /^(label_|water_name|waterway_line_label|highway-name-(minor|major))/;
  const labelKitReady = fetch(LABEL_STYLE).then(r => r.json()).then(st => {
    labelKit = {
      glyphs: st.glyphs, sprite: st.sprite, source: st.sources.openmaptiles,
      layers: st.layers.filter(l => l.type === 'symbol' && LABEL_IDS.test(l.id)).map(l => Object.assign({}, l, {
        paint: Object.assign({}, l.paint, { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.85)', 'text-halo-width': 1.4 })
      }))
    };
  }).catch(() => { labelKit = null; });

  /** Stil für eine Basiskarte: Vektorstile als URL, Raster zusammengesetzt */
  function styleFor(bm) {
    if (bm.kind === 'vector') return bm.style;
    const style = {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: { base: { type: 'raster', tiles: bm.tiles, tileSize: 256, maxzoom: bm.maxzoom || 19, attribution: bm.attribution } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#05080c' } },
        { id: 'base', type: 'raster', source: 'base' }
      ]
    };
    if (labelKit && bm.labels !== false) {
      style.glyphs = labelKit.glyphs;
      style.sprite = labelKit.sprite;
      style.sources.openmaptiles = labelKit.source;
      style.layers.push(...labelKit.layers);
    }
    return style;
  }
  const currentBase = () => BASEMAPS.find(b => b.id === state.basemapId) || BASEMAPS[0];

  async function setBasemap(id) {
    const bm = BASEMAPS.find(b => b.id === id) || BASEMAPS[0];
    state.basemapId = bm.id;
    $('#basemapSelect').value = bm.id;
    document.body.dataset.base = bm.dark ? 'dark' : 'light';
    writeUrl();
    if (bm.kind === 'raster') await labelKitReady;
    if (state.basemapId !== bm.id) return;      // inzwischen erneut umgeschaltet
    map.setStyle(styleFor(bm), { diff: false });
  }

  /* Nach jedem Stilwechsel: Projektion, Gelände, Fachebenen, Felder neu aufbauen */
  map.on('style.load', () => {
    const bm = currentBase();
    const layers = map.getStyle().layers || [];
    state.baseSymbols = layers.filter(l => l.type === 'symbol').map(l => l.id);
    state.firstSymbol = state.baseSymbols[0] || null;

    try { map.setProjection({ type: state.projection }); } catch (e) { /* ältere Version */ }
    try {
      map.setSky({
        'sky-color': '#0a1826', 'horizon-color': '#12384f', 'fog-color': '#04070b',
        'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.2,
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0]
      });
    } catch (e) { /* ohne Himmel */ }

    ['dem', 'dem-hs'].forEach(s => {
      if (!map.getSource(s)) map.addSource(s, { type: 'raster-dem', tiles: DEM.tiles, tileSize: DEM.tileSize, maxzoom: DEM.maxzoom, encoding: DEM.encoding, attribution: DEM.attribution });
    });
    applyTerrain(false);

    applyLabels();
    addAllOverlays();

    if (state.fieldsReady) BodenFields.addLayers();
    else initFields();
  });

  function applyLabels() {
    state.baseSymbols.forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', state.labels ? 'visible' : 'none'); });
    $('#btnLabels').setAttribute('aria-pressed', String(state.labels));
  }

  function applyTerrain(animate) {
    try { map.setTerrain(state.terrain ? { source: 'dem', exaggeration: 1.5 } : null); } catch (e) { /* ohne Gelände */ }
    $('#btnTerrain').setAttribute('aria-pressed', String(state.terrain));
    if (animate) {
      if (state.terrain && map.getPitch() < 30) map.easeTo({ pitch: 60, duration: reduceMotion ? 0 : 900 });
      if (!state.terrain && map.getPitch() > 0) map.easeTo({ pitch: 0, duration: reduceMotion ? 0 : 700 });
    }
  }

  function setProjection(p) {
    state.projection = p;
    $$('#projSwitch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.proj === p)));
    try { map.setProjection({ type: p }); } catch (e) { /* ignorieren */ }
    if (p === 'globe' && map.getZoom() > 4) map.easeTo({ zoom: 2.2, duration: reduceMotion ? 0 : 1200 });
    writeUrl();
  }

  /* ================================================== Fachebenen */
  const srcId = id => 'ov-' + id;
  const variantOf = rec => (rec.def.variants && rec.def.variants.find(v => v.v === rec.variant)) || (rec.def.variants && rec.def.variants[0]) || {};

  function wmsParams(rec) {
    const def = rec.def, v = variantOf(rec);
    return {
      url: v.url || def.url,
      layers: v.layers || def.layers,
      styles: v.styles != null ? v.styles : (def.styles || '')
    };
  }

  function sourceSpec(rec) {
    const def = rec.def;
    const spec = { type: 'raster', tileSize: 256, attribution: def.attribution || '' };
    if (def.type === 'wms') {
      const p = wmsParams(rec);
      const q = new URLSearchParams({
        service: 'WMS', request: 'GetMap', version: '1.1.1', layers: p.layers, styles: p.styles,
        format: 'image/png', transparent: 'true', srs: 'EPSG:3857', width: '256', height: '256'
      });
      spec.tiles = [p.url + (p.url.includes('?') ? '&' : '?') + q + '&bbox={bbox-epsg-3857}'];
    } else {
      const v = variantOf(rec);
      spec.tiles = [(v.url || def.url).replace('{time}', rec.time || '')];
    }
    if (def.minzoom) spec.minzoom = def.minzoom;
    spec.maxzoom = def.maxNative || 18;
    if (def.bounds) spec.bounds = [def.bounds[0][1], def.bounds[0][0], def.bounds[1][1], def.bounds[1][0]];
    return spec;
  }

  function beforeId() {
    if (state.firstSymbol && map.getLayer(state.firstSymbol)) return state.firstSymbol;
    if (map.getLayer('fields-fill')) return 'fields-fill';
    return undefined;
  }

  /* Ebenen aus mehreren Diensten (z. B. Flurstücke aller Länder): je Teil
     eine Rasterquelle, begrenzt auf das Datengebiet des Landes */
  const partIds = def => def.parts ? def.parts.map((_, i) => srcId(def.id) + '-' + i) : [];
  function addParts(rec) {
    rec.def.parts.forEach((pt, i) => {
      const id = srcId(rec.def.id) + '-' + i;
      const q = new URLSearchParams({ service: 'WMS', request: 'GetMap', version: '1.1.1', layers: pt.layers, styles: '',
        format: 'image/png', transparent: 'true', srs: 'EPSG:3857', width: '256', height: '256' });
      map.addSource(id, {
        type: 'raster', tileSize: 256, attribution: pt.attribution || '',
        tiles: [pt.url + (pt.url.includes('?') ? '&' : '?') + q + '&bbox={bbox-epsg-3857}'],
        minzoom: pt.minzoom || 0, maxzoom: rec.def.maxNative || 20,
        bounds: [pt.bounds[0][1], pt.bounds[0][0], pt.bounds[1][1], pt.bounds[1][0]]
      });
      map.addLayer({ id, type: 'raster', source: id, minzoom: pt.minzoom ? pt.minzoom - 1 : 0,
        paint: { 'raster-opacity': rec.opacity, 'raster-fade-duration': reduceMotion ? 0 : 180 } }, beforeId());
    });
  }

  function addOverlay(rec) {
    const id = srcId(rec.def.id);
    partIds(rec.def).forEach(pid => { if (map.getLayer(pid)) map.removeLayer(pid); if (map.getSource(pid)) map.removeSource(pid); });
    if (rec.def.parts) { addParts(rec); return; }
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
    if (rec.def.type === 'hillshade') {
      map.addLayer({
        id, type: 'hillshade', source: 'dem-hs',
        paint: { 'hillshade-exaggeration': 0.25 + 0.6 * rec.opacity, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#000000' }
      }, beforeId());
      return;
    }
    map.addSource(id, sourceSpec(rec));
    map.addLayer({
      id, type: 'raster', source: id,
      minzoom: rec.def.minzoom ? rec.def.minzoom - 1 : 0,
      paint: { 'raster-opacity': rec.opacity, 'raster-fade-duration': reduceMotion ? 0 : 180 }
    }, beforeId());
  }
  function removeOverlay(id) {
    const def = LAYER_BY_ID.get(id);
    if (def) partIds(def).forEach(pid => { if (map.getLayer(pid)) map.removeLayer(pid); if (map.getSource(pid)) map.removeSource(pid); });
    const sid = srcId(id);
    if (map.getLayer(sid)) map.removeLayer(sid);
    if (map.getSource(sid)) map.removeSource(sid);
  }
  function addAllOverlays() {
    state.active.forEach(rec => { try { addOverlay(rec); } catch (e) { console.warn(e); } });
  }
  function setOpacity(rec) {
    partIds(rec.def).forEach(pid => { if (map.getLayer(pid)) map.setPaintProperty(pid, 'raster-opacity', rec.opacity); });
    const id = srcId(rec.def.id);
    if (!map.getLayer(id)) return;
    if (rec.def.type === 'hillshade') map.setPaintProperty(id, 'hillshade-exaggeration', 0.25 + 0.6 * rec.opacity);
    else map.setPaintProperty(id, 'raster-opacity', rec.opacity);
  }

  function defaultTime(def) {
    if (!def.time) return null;
    if (def.time.format === 'day') return daysAgo(def.time.lag || 3);
    return def.time.def;
  }

  function activate(def, opts) {
    if (state.active.has(def.id)) return state.active.get(def.id);
    opts = opts || {};
    const rec = {
      def,
      opacity: opts.opacity != null ? opts.opacity : (def.defaultOpacity != null ? def.defaultOpacity : (def.type === 'hillshade' ? 0.6 : 0.8)),
      variant: opts.variant || (def.variants ? def.variants[0].v : null),
      time: opts.time || defaultTime(def)
    };
    state.active.set(def.id, rec);
    // Während eines Stilwechsels schlägt das fehl — style.load baut dann alle Ebenen neu auf
    try { addOverlay(rec); } catch (e) { /* folgt mit style.load */ }
    if (def.time) state.timeLayerId = def.id;
    if (!opts.silent) {
      render();
      const note = coverageNote(def);
      if (note && note.kind !== 'up') setMsg(L(def.n) + ': ' + note.text);
    }
    return rec;
  }
  function deactivate(id, silent) {
    if (!state.active.has(id)) return;
    removeOverlay(id);
    state.active.delete(id);
    if (state.timeLayerId === id) state.timeLayerId = null;
    if (!silent) render();
  }
  function refreshLayer(id) {
    const rec = state.active.get(id);
    if (!rec) return;
    addOverlay(rec);
    renderLegend();
    writeUrl();
  }

  /* ================================================== Abdeckungshinweise */
  const tileZoom = () => map.getZoom() + 1;   // 256er-Kacheln bei MapLibre-Zoom z → Kachelzoom z+1

  function coverageNote(def) {
    if (def.bounds) {
      const b = map.getBounds();
      const [[s, w], [n, e]] = def.bounds;
      if (b.getWest() > e || b.getEast() < w || b.getSouth() > n || b.getNorth() < s) return { kind: 'out', text: t('outOfView') };
    }
    if (def.minzoom && tileZoom() < def.minzoom) return { kind: 'zoom', text: t('zoomIn', { z: def.minzoom - 1 }) };
    if (def.maxNative && tileZoom() > def.maxNative + 0.5) return { kind: 'up', text: t('upscaled', { z: def.maxNative - 1 }) };
    return null;
  }
  function updateCoverageNotes() {
    $$('.layer-note').forEach(n => {
      const def = LAYER_BY_ID.get(n.dataset.for);
      const note = def && state.active.has(def.id) ? coverageNote(def) : null;
      n.textContent = note ? note.text : '';
      n.dataset.kind = note ? note.kind : '';
    });
    const dot = $('#mobLayerDot');
    if (dot) dot.dataset.on = String(state.active.size > 0);
  }

  function zoomToData(def) {
    const [[s, w], [n, e]] = def.bounds || [[47.2, 5.8], [55.1, 15.1]];
    const cam = map.cameraForBounds([[w, s], [e, n]], { padding: 40 }) || { center: [(w + e) / 2, (s + n) / 2], zoom: 6 };
    const z = Math.max(cam.zoom, def.minzoom ? def.minzoom - 0.5 : 0);
    map.flyTo({ center: cam.center, zoom: z, duration: reduceMotion ? 0 : 1400 });
  }

  /* ================================================== Ebenenliste */
  function sourceShort(def) {
    const s = (def.meta && def.meta.src) || '';
    if (s.includes('ISRIC')) return 'ISRIC SoilGrids';
    if (s.includes('BGR')) return 'BGR';
    if (s.includes('Thünen')) return 'Thünen-Institut';
    if (s.includes('Deutscher Wetterdienst') || s.includes('DWD')) return 'DWD';
    if (s.includes('Geologischer Dienst NRW')) return 'GD NRW';
    if (s.includes('LBEG')) return 'LBEG NIBIS';
    if (s.includes('Bayer')) return 'StMELF Bayern';
    if (s.includes('EEA') || s.includes('Environment Agency')) return 'EEA Copernicus';
    if (s.includes('SEDAC')) return 'NASA SEDAC';
    if (s.includes('NASA')) return 'NASA';
    if (s.includes('Maryland')) return 'Global Forest Watch';
    if (s.includes('Joint Research')) return 'EC JRC';
    if (s.includes('BKG')) return 'BKG';
    if (s.includes('Terrain')) return 'AWS Terrain Tiles';
    return 'OGC';
  }

  function inScope(def) { return def.scope === state.scope || def.scope === 'both'; }

  function visibleLayers() {
    const f = state.filter.trim().toLowerCase();
    return LAYERS.filter(l => {
      if (state.onlyActive) return state.active.has(l.id);
      if (!f) return inScope(l) || state.active.has(l.id);
      const hay = [l.n.de, l.n.en, l.d && l.d.de, l.d && l.d.en, l.meta && l.meta.src, l.region && l.region.de].join(' ').toLowerCase();
      return f.split(/\s+/).every(w => hay.includes(w));
    });
  }

  function renderLayerList() {
    const host = $('#layerList');
    const scroll = $('#railLeft').scrollTop;
    host.innerHTML = '';
    const list = visibleLayers();
    let seq = 0;
    GROUPS.forEach(g => {
      const items = list.filter(l => l.group === g.id);
      if (!items.length) return;
      const activeCount = items.filter(i => state.active.has(i.id)).length;
      const grp = el('div', 'group');
      const open = g._open != null ? g._open : (!!state.filter || state.onlyActive || activeCount > 0 || ['carbon', 'degrad', 'fert'].includes(g.id));
      grp.dataset.open = String(open);
      const head = el('button', 'group-head',
        `<span class="glyph">${g.icon}</span><span class="title">${L(g.n)}</span>` +
        `<span class="tally">${activeCount ? '<b>' + activeCount + '</b>/' : ''}${items.length}</span><span class="chev">▶</span>`);
      head.onclick = () => { g._open = grp.dataset.open !== 'true'; grp.dataset.open = String(g._open); };
      grp.appendChild(head);
      const body = el('div', 'group-body');
      items.forEach(def => {
        const node = layerItem(def);
        if (!reduceMotion && seq < 20) node.style.animationDelay = (seq * 18) + 'ms';
        seq++;
        body.appendChild(node);
      });
      grp.appendChild(body);
      host.appendChild(grp);
    });
    if (!list.length) host.appendChild(el('div', 'empty', t('noHits')));
    const n = state.active.size;
    $('#layerCount').textContent = n + ' ' + t('active') + ' · ' + t('layersTotal', { n: LAYERS.length });
    $('#layerBadge').textContent = n;
    $('#stLayers').textContent = n;
    $('#railLeft').scrollTop = scroll;
  }

  function layerItem(def) {
    const rec = state.active.get(def.id);
    const node = el('div', 'layer enter');
    node.dataset.active = String(!!rec);
    node.dataset.expanded = String(state.expanded.has(def.id));
    const row = el('div', 'layer-row');

    const tgl = el('button', 'toggle');
    tgl.setAttribute('aria-pressed', String(!!rec));
    tgl.setAttribute('aria-label', L(def.n));
    tgl.onclick = () => rec ? deactivate(def.id) : activate(def);
    row.appendChild(tgl);

    const main = el('div', 'layer-main');
    const name = el('button', 'layer-name',
      (def.highlight ? '<span class="star">◆</span>' : '') + esc(L(def.n)) + (def.unit ? ` <span class="unit">${esc(def.unit)}</span>` : ''));
    name.onclick = () => { state.expanded.has(def.id) ? state.expanded.delete(def.id) : state.expanded.add(def.id); renderLayerList(); updateCoverageNotes(); };
    main.appendChild(name);

    const cov = def.region ? L(def.region) : def.scope === 'welt' ? t('coverageGlobal') : def.scope === 'both' ? t('coverageBoth') : t('coverageDe');
    const src = el('div', 'layer-src' + (def.region ? ' is-local' : ''), esc(sourceShort(def)) + ' · ' + esc(cov) + (def.time ? ' · ⏱' : ''));
    main.appendChild(src);

    if (state.expanded.has(def.id)) main.appendChild(el('p', 'layer-desc', esc(L(def.d))));

    if (rec) {
      const ctl = el('div', 'layer-controls');
      if (def.variants) {
        const r = el('div', 'ctl-row');
        r.appendChild(el('span', null, esc(L(def.variantLabel) || t('ctlVariant'))));
        const sel = el('select');
        def.variants.forEach(v => {
          const o = el('option', null, esc(L(v.label)));
          o.value = v.v; if (rec.variant === v.v) o.selected = true;
          sel.appendChild(o);
        });
        sel.onchange = () => { rec.variant = sel.value; refreshLayer(def.id); };
        r.appendChild(sel);
        ctl.appendChild(r);
      }
      const or = el('div', 'ctl-row');
      or.appendChild(el('span', null, t('ctlOpacity')));
      const rng = el('input');
      rng.type = 'range'; rng.min = '10'; rng.max = '100';
      rng.value = String(Math.round(rec.opacity * 100));
      rng.style.setProperty('--pct', rng.value + '%');
      const out = el('span', 'val', rng.value + '%');
      rng.oninput = () => {
        rng.style.setProperty('--pct', rng.value + '%');
        out.textContent = rng.value + '%';
        rec.opacity = rng.value / 100; setOpacity(rec); writeUrl();
      };
      or.appendChild(rng); or.appendChild(out);
      ctl.appendChild(or);

      const btns = el('div', 'ctl-row');
      if (def.time) {
        const b = el('button', 'btn small', '⏱ ' + t('ctlTime'));
        b.onclick = () => { state.timeLayerId = def.id; syncTimebar(); };
        btns.appendChild(b);
      }
      if (def.bounds || def.minzoom) {
        const b = el('button', 'btn small', '⌖ ' + t('ctlZoom'));
        b.onclick = () => { zoomToData(def); if (isMobile()) setPanel('map'); };
        btns.appendChild(b);
      }
      if (btns.children.length) ctl.appendChild(btns);

      const note = el('div', 'layer-note');
      note.dataset.for = def.id;
      ctl.appendChild(note);
      main.appendChild(ctl);
    }

    if (state.expanded.has(def.id) && def.meta) {
      const tbl = el('table', 'meta-table');
      const endpoint = def.type === 'wms' ? `${(rec ? wmsParams(rec).url : def.url)}${def.url.includes('?') ? '&' : '?'}service=WMS&request=GetCapabilities` : null;
      [
        [t('metaSource'), esc(def.meta.src)],
        [t('metaRes'), esc(def.meta.res)],
        [t('metaDate'), esc(def.meta.date)],
        [t('metaModel'), esc(def.meta.model)],
        [t('metaLicence'), esc(def.meta.lic)],
        [t('metaService'), endpoint ? `<a href="${esc(endpoint)}" target="_blank" rel="noopener">${t('metaEndpoint')} ↗</a>` : null],
        [t('metaInfo'), def.meta.link ? `<a href="${esc(def.meta.link)}" target="_blank" rel="noopener">${t('metaLink')}</a>` : null]
      ].filter(r => r[1]).forEach(([k, v]) => {
        const tr = el('tr'); tr.appendChild(el('th', null, k)); tr.appendChild(el('td', null, v)); tbl.appendChild(tr);
      });
      main.appendChild(tbl);
    }

    row.appendChild(main);
    node.appendChild(row);
    return node;
  }

  /* ================================================== Legende */
  function legendUrl(rec) {
    const def = rec.def;
    if (typeof def.legend === 'function') { const p = wmsParams(rec); return def.legend(p.layers, p.styles); }
    if (typeof def.legend === 'string') {
      const v = variantOf(rec);
      let u = def.legend;
      if (v.layers && def.type === 'wms') u = u.replace(/layer=[^&]*/, 'layer=' + encodeURIComponent(v.layers));
      if (v.url && v.layers && def.type === 'wms' && def.url !== v.url) u = u.replace(def.url, v.url);
      if (v.styles) u += '&style=' + encodeURIComponent(v.styles);
      return u;
    }
    return null;
  }
  function renderLegend() {
    const host = $('#legendBox');
    host.innerHTML = '';
    if (!state.active.size) { host.appendChild(el('div', 'empty', t('noLayer'))); return; }
    Array.from(state.active.values()).reverse().forEach(rec => {
      const def = rec.def;
      const box = el('div', 'legend-item');
      const v = variantOf(rec);
      box.appendChild(el('div', 'legend-title', '<span class="dot"></span>' + esc(L(def.n)) +
        (v.label ? ` <span class="lv">${esc(L(v.label))}</span>` : '') + (def.time ? ` <span class="lv">${esc(fmtTime(def, rec.time))}</span>` : '')));
      const url = legendUrl(rec);
      if (url) {
        const fig = el('div', 'legend-figure loading');
        const img = el('img');
        img.alt = L(def.n); img.loading = 'lazy'; img.src = url;
        img.onload = () => { fig.classList.remove('loading'); if (img.naturalWidth < 4) fig.replaceWith(el('div', 'empty small', t('noLegend'))); };
        img.onerror = () => fig.replaceWith(el('div', 'empty small', t('noLegend')));
        fig.appendChild(img);
        box.appendChild(fig);
      } else if (def.legend && def.legend.ramp) {
        const ramp = el('div', 'legend-ramp');
        ramp.style.background = 'linear-gradient(90deg,' + def.legend.ramp.join(',') + ')';
        box.appendChild(ramp);
        const sc = el('div', 'legend-scale');
        def.legend.labels.forEach(l => sc.appendChild(el('span', null, esc(l))));
        box.appendChild(sc);
      } else {
        box.appendChild(el('div', 'empty small', t('seeSource') + (def.meta && def.meta.link ? ` · <a href="${esc(def.meta.link)}" target="_blank" rel="noopener">↗</a>` : '')));
      }
      host.appendChild(box);
    });
  }

  /* ================================================== Kennzahlen, Diagramm, Quellen */
  const STATUS = { good: 'var(--st-good)', warning: 'var(--st-warning)', serious: 'var(--st-serious)', critical: 'var(--st-critical)' };
  const localNum = s => state.lang === 'en' ? String(s).replace(/(\d),(\d)/g, '$1.$2') : String(s);

  function countUp(node, text) {
    const m = /^(\d+(?:,\d+)?)$/.exec(String(text).trim());
    if (!m || reduceMotion) { node.textContent = localNum(text); return; }
    const target = parseFloat(m[1].replace(',', '.'));
    const dec = (m[1].split(',')[1] || '').length;
    const t0 = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - t0) / 900);
      node.textContent = nf(target * (1 - Math.pow(1 - p, 3)), dec);
      if (p < 1) requestAnimationFrame(step); else node.textContent = localNum(text);
    })(t0);
  }
  function renderKPIs() {
    const host = $('#kpiGrid');
    host.innerHTML = '';
    $('#kpiScope').textContent = state.scope === 'de' ? t('headKpiDe') : t('headKpiWelt');
    KPIS[state.scope].forEach((k, i) => {
      const n = el('div', 'kpi enter');
      if (!reduceMotion) n.style.animationDelay = (i * 50) + 'ms';
      n.style.setProperty('--kpi-color', STATUS[k.status] || 'var(--accent)');
      n.innerHTML = `<div class="v"><span class="num"></span><span class="u">${esc(k.unit)}</span></div>` +
        `<div class="l">${esc(L(k.l))}</div><div class="n">${esc(L(k.n))}</div><div class="s">${esc(k.source)}</div>`;
      host.appendChild(n);
      setTimeout(() => countUp($('.num', n), k.value), reduceMotion ? 0 : 100 + i * 50);
    });
  }
  function renderChart() {
    const c = CHARTS[state.scope];
    const host = $('#chartBox');
    host.innerHTML = `<h3>${esc(L(c.title))}</h3><div class="axis-note">${esc(c.unit)}</div>` +
      c.data.map(d => `<div class="bar-row"><div class="bar-label"><span>${esc(L(d.l))}</span><span class="num">${nf(d.value)}</span></div>
        <div class="bar-track"><div class="bar-fill" data-w="${(d.value / c.max) * 100}"></div></div></div>`).join('') +
      `<div class="src">${esc(c.source)}</div>`;
    requestAnimationFrame(() => $$('.bar-fill', host).forEach((b, i) => {
      b.style.transitionDelay = (reduceMotion ? 0 : i * 70) + 'ms';
      b.style.width = b.dataset.w + '%';
    }));
  }
  function renderSources() {
    const seen = new Map();
    LAYERS.filter(inScope).forEach(l => {
      const k = sourceShort(l);
      if (!seen.has(k)) seen.set(k, { q: (l.meta && l.meta.src) || '', link: l.meta && l.meta.link, n: 0 });
      seen.get(k).n++;
    });
    $('#sourceBox').innerHTML = `<p class="basenote">${t('basemapNote')}</p>` + Array.from(seen.entries()).map(([k, v]) =>
      `<div class="source-item"><div class="sname">${esc(k)} <span class="scount">· ${t('layerCount', { n: v.n })}</span></div>
       <div class="sdesc">${esc(v.q)}</div>${v.link ? `<a href="${esc(v.link)}" target="_blank" rel="noopener">${t('metaLink')}</a>` : ''}</div>`).join('');
  }

  /* ================================================== Zeitachse */
  function fmtTime(def, time) {
    if (!time) return '';
    const [y, m, d] = time.split('-');
    if (def.time.format === 'year') return y;
    if (def.time.format === 'month') return `${t('months')[+m - 1]} ${y}`;
    return new Date(time + 'T12:00:00').toLocaleDateString(state.lang, { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function monthSteps(tm) { return (tm.to - tm.from + 1) * 12; }
  function idxFromDate(d, tm) { const [y, m] = d.split('-').map(Number); return tm.format === 'year' ? y - tm.from : (y - tm.from) * 12 + (m - 1); }
  function dateFromIdx(i, tm) {
    if (tm.format === 'year') return (tm.from + i) + '-01-01';
    return `${tm.from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
  }
  function maxMonthIdx(tm) {
    const now = new Date();
    const lim = tm.format === 'year' ? tm.to - tm.from : Math.min(monthSteps(tm) - 1, (now.getFullYear() - tm.from) * 12 + now.getMonth() - 1);
    return Math.max(0, lim);
  }

  function syncTimebar() {
    const bar = $('#timebar');
    let rec = state.timeLayerId && state.active.get(state.timeLayerId);
    if (!rec) {
      rec = Array.from(state.active.values()).reverse().find(r => r.def.time);
      state.timeLayerId = rec ? rec.def.id : null;
    }
    if (!rec) { bar.dataset.visible = 'false'; return; }
    const def = rec.def, tm = def.time;
    bar.dataset.visible = 'true';
    bar.dataset.format = tm.format;
    $('#timeName').textContent = L(def.n);
    const slider = $('#timeSlider'), date = $('#timeDate');
    const apply = time => {
      rec.time = time;
      $('#timeValue').textContent = fmtTime(def, time);
      clearTimeout(apply._t);
      apply._t = setTimeout(() => refreshLayer(def.id), 250);
    };
    if (tm.format === 'day') {
      date.min = tm.from; date.max = daysAgo(tm.lag || 3);
      date.value = rec.time;
      date.onchange = () => { if (date.value) apply(date.value); };
      const step = n => {
        const d = new Date(rec.time + 'T12:00:00'); d.setDate(d.getDate() + n);
        const iso = d.toISOString().slice(0, 10);
        if (iso < date.min || iso > date.max) return;
        date.value = iso; apply(iso);
      };
      $('#timePrev').onclick = () => step(-1);
      $('#timeNext').onclick = () => step(1);
    } else {
      const max = maxMonthIdx(tm);
      slider.min = '0'; slider.max = String(max);
      slider.value = String(Math.min(max, idxFromDate(rec.time, tm)));
      const pct = () => slider.style.setProperty('--pct', (100 * slider.value / Math.max(1, max)) + '%');
      pct();
      slider.oninput = () => { pct(); apply(dateFromIdx(+slider.value, tm)); };
      const step = n => { const v = Math.max(0, Math.min(max, +slider.value + n)); slider.value = String(v); pct(); apply(dateFromIdx(v, tm)); };
      $('#timePrev').onclick = () => step(-1);
      $('#timeNext').onclick = () => step(1);
    }
    $('#timeValue').textContent = fmtTime(def, rec.time);
  }

  /* ================================================== Punktabfrage */
  let inspectMarker = null;
  const DROP = /^(shape|shape[ _.]?area|shape[ _.]?length|objectid|fid|ogr_fid|sde_id|geometry|the_geom|gml_id|id|identifier|xmin|xmax|ymin|ymax|rechts|hoch|ost|nord|area|up_date|fl_pronum|fl_nr|klassenzeichen_sep)$/i;

  function inspectAt(lngLat) {
    const host = $('#inspect');
    const recs = Array.from(state.active.values()).filter(r => r.def.type === 'wms' && r.def.info !== 'none');
    if (inspectMarker) inspectMarker.remove();
    const mk = el('div', 'inspect-pin', '<span></span>');
    inspectMarker = new maplibregl.Marker({ element: mk }).setLngLat(lngLat).addTo(map);
    if (!recs.length) { host.innerHTML = `<div class="empty">${t('inspectNone')}</div>`; return; }
    host.innerHTML = `<div class="empty"><span class="spin"></span> ${t('inspectBusy', { n: recs.length })}</div>`;
    const [mx, my] = Geo.lonLatToMerc(lngLat.lng, lngLat.lat);

    const ask = rec => {
      const def = rec.def, p = wmsParams(rec);
      // Auflösung passend zu dem, was der Dienst gerade tatsächlich zeichnet
      let z = tileZoom();
      if (def.minzoom) z = Math.max(z, def.minzoom);
      if (def.maxNative) z = Math.min(z, def.maxNative);
      const res = 2 * Math.PI * 6378137 / (256 * Math.pow(2, z));
      const h = 50.5 * res;
      const url = fmt => p.url + (p.url.includes('?') ? '&' : '?') + new URLSearchParams({
        service: 'WMS', version: '1.1.1', request: 'GetFeatureInfo', layers: p.layers, query_layers: p.layers, styles: p.styles,
        srs: 'EPSG:3857', bbox: [mx - h, my - h, mx + h, my + h].join(','), width: 101, height: 101, x: 50, y: 50,
        info_format: fmt, feature_count: 3, format: 'image/png'
      });
      const fmts = def.info === 'geojson' ? ['application/geo+json', 'application/json', 'text/plain'] : def.info === 'html' ? ['text/html']
        : def.info === 'nas' ? ['text/xml'] : ['text/plain'];
      return fmts.reduce((ch, f) => ch.then(res => res || fetch(url(f)).then(r => r.ok ? r.text() : null).then(txt => parseInfo(txt, def)).catch(() => null)), Promise.resolve(null))
        .then(props => ({ rec, props, link: url(fmts[0]) }));
    };
    Promise.all(recs.map(ask)).then(all => paintInspect(all, lngLat));
  }

  /* Katasterantworten (ALKIS) in lesbare Zeilen übersetzen */
  function cadastreRows(r) {
    const de = state.lang === 'de';
    const out = {};
    r.parcels.slice(0, 1).forEach(p => {
      out[de ? 'Gemarkung' : 'District'] = p.gemarkung || '—';
      out['Flur'] = p.flur || '—';
      out[de ? 'Flurstück' : 'Parcel'] = (p.zaehler || '—') + (p.nenner ? '/' + p.nenner : '');
      if (p.flaeche) out[de ? 'Amtliche Fläche' : 'Official area'] = nf(p.flaeche, 0) + ' m²';
      if (p.kz) out[de ? 'Kennzeichen' : 'Parcel ID'] = p.kz.replace(/_+$/, '');
    });
    if (r.lage.length) out[de ? 'Lage' : 'Location'] = r.lage[0];
    const sl = r.soil.find(x => x.bz != null || x.az != null);
    if (sl) {
      out[de ? 'Bodenzahl / GrGZ' : 'Soil score / GrGZ'] = sl.bz != null ? sl.bz : '—';
      out[de ? 'Ackerzahl / GrZ' : 'Arable score / GrZ'] = sl.az != null ? sl.az : '—';
    }
    return Object.keys(out).length ? out : null;
  }

  function parseInfo(txt, def) {
    if (!txt) return null;
    if (/ServiceException/i.test(txt)) return null;
    if (def.info === 'nas') return cadastreRows(BodenReport.parseNas(txt));
    if (def.info === 'th') return cadastreRows(BodenReport.parseTh(txt));
    let props = null;
    if (def.info === 'html') {
      const v = /id="value">\s*(-?[\d.]+)/.exec(txt);
      const u = /Unit:\s*<\/b>\s*([^<]+)/.exec(txt);
      return v ? { [state.lang === 'de' ? 'Wert' : 'Value']: v[1] + (u ? ' ' + u[1].trim() : '') } : null;
    }
    try {
      const j = JSON.parse(txt);
      if (j.features) {
        props = {};
        j.features.forEach(f => Object.assign(props, f.properties || {}));
      }
    } catch (e) {
      props = BodenReport.parseText(txt);
      if (!Object.keys(props).length) {
        const m = txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!m || /^GetFeatureInfo results:?\s*(Layer '[^']+'\s*)?(Feature \d+:?)?\s*$/i.test(m) || /no features|keine/i.test(m)) return null;
        props = { info: m.slice(0, 240) };
      }
    }
    if (!props) return null;
    const out = {};
    Object.entries(props).forEach(([k, v]) => {
      if (v == null || v === '' || /^(null|nodata|none)$/i.test(String(v).trim())) return;
      if (DROP.test(k.trim()) || String(v).length > 180) return;
      let key = k.replace(/^Classify\.|^UniqueValue\./, '');
      if (/Pixel Value/i.test(key)) key = state.lang === 'de' ? 'Wert' : 'Value';
      if (/Class value/i.test(key)) key = state.lang === 'de' ? 'Klasse' : 'Class';
      let val = String(v).trim();
      if (/^-?\d+,\d+$/.test(val)) val = nf(parseFloat(val.replace(',', '.')), 2).replace(/[,.]00$/, '');
      if (/^-?\d+\.\d{4,}$/.test(val)) val = nf(parseFloat(val), 2);
      out[key] = val;
    });
    return Object.keys(out).length ? out : null;
  }

  function paintInspect(results, lngLat) {
    const host = $('#inspect');
    host.innerHTML = '';
    host.appendChild(el('div', 'inspect-block', `<h4>${t('position')}</h4><dl>
      <dt>${t('lat')}</dt><dd>${lngLat.lat.toFixed(5)}°</dd><dt>${t('lon')}</dt><dd>${lngLat.lng.toFixed(5)}°</dd></dl>`));
    results.forEach((r, i) => {
      const b = el('div', 'inspect-block enter');
      if (!reduceMotion) b.style.animationDelay = ((i + 1) * 45) + 'ms';
      const rows = r.props
        ? Object.entries(r.props).slice(0, 16).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')
        : `<dt>—</dt><dd>${t('noValue')}</dd>`;
      b.innerHTML = `<h4>${esc(L(r.rec.def.n))}</h4><dl>${rows}</dl><a class="raw" href="${esc(r.link)}" target="_blank" rel="noopener">${t('inspectRaw')}</a>`;
      host.appendChild(b);
    });
  }

  /* ================================================== Ortssuche */
  let geoTimer, geoSeq = 0, placeMarker = null;
  function searchPlaces(q) {
    const box = $('#placeResults');
    if (q.trim().length < 3) { box.dataset.open = 'false'; box.innerHTML = ''; return; }
    // Koordinaten direkt anspringen: „51.05, 13.74"
    const c = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(q);
    if (c) {
      box.dataset.open = 'true';
      box.innerHTML = '';
      const b = el('button', 'place-item', `<span class="pname">${c[1]}, ${c[2]}</span><span class="pmeta">${t('lat')}, ${t('lon')}</span>`);
      b.onclick = () => gotoPlace({ lat: c[1], lon: c[2], display_name: `${c[1]}, ${c[2]}` });
      box.appendChild(b);
      return;
    }
    const seq = ++geoSeq;
    box.dataset.open = 'true';
    box.innerHTML = `<div class="empty">${t('searching')}</div>`;
    fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ format: 'jsonv2', q: q.trim(), limit: 6, 'accept-language': state.lang }))
      .then(r => r.json())
      .then(list => {
        if (seq !== geoSeq) return;
        if (!list.length) { box.innerHTML = `<div class="empty">${t('noPlace')}</div>`; return; }
        box.innerHTML = '';
        list.forEach(p => {
          const parts = p.display_name.split(',');
          const b = el('button', 'place-item', `<span class="pname">${esc(parts[0])}</span><span class="pmeta">${esc(parts.slice(1, 4).join(',').trim() || p.type)}</span>`);
          b.onclick = () => gotoPlace(p);
          box.appendChild(b);
        });
      })
      .catch(() => { if (seq === geoSeq) box.innerHTML = `<div class="empty">${t('geoDown')}</div>`; });
  }
  function gotoPlace(p) {
    const lat = parseFloat(p.lat), lon = parseFloat(p.lon);
    const name = p.display_name.split(',')[0];
    let zoom = 12;
    if (p.boundingbox) {
      const [s, n, w, e] = p.boundingbox.map(Number);
      const span = Math.max(n - s, e - w);
      zoom = span > 8 ? 4 : span > 2 ? 6 : span > 0.5 ? 8 : span > 0.1 ? 10.5 : 13;
    }
    if (placeMarker) placeMarker.remove();
    const mk = el('div', 'place-pin', `<span></span><em>${esc(name)}</em>`);
    placeMarker = new maplibregl.Marker({ element: mk, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
    map.flyTo({ center: [lon, lat], zoom, duration: reduceMotion ? 0 : 1500 });
    $('#placeResults').dataset.open = 'false';
    $('#placeSearch').value = name;
    $('#placeSearch').blur();
    setMsg(t('placeFound', { name }));
  }

  /* ================================================== Felder & Bericht */
  const reportApi = {
    t, lang: () => state.lang, toast: m => toast(m),
    save: (id, rep) => BodenFields.saveReport(id, rep),
    current: () => BodenFields.selected()
  };
  function showReport(field, open) {
    const panel = $('#reportPanel');
    panel.hidden = !field;
    if (!field) return;
    BodenReport.show(field, $('#reportBox'), reportApi, false);
    if (open) {
      if (isMobile()) setPanel('data');
      $('#railRight').scrollTop = 0;
    }
  }

  /* Beim Zeichnen und Auswählen die Flurstücksgrenzen einblenden */
  function showParcels() {
    const def = LAYER_BY_ID.get('alkis-all');
    const c = map.getCenter();
    const inDe = c.lng > 5.8 && c.lng < 15.1 && c.lat > 47.2 && c.lat < 55.1;
    if (!def || !inDe) return;
    if (!state.active.has('alkis-all')) activate(def, { silent: true });
    render();
    if (map.getZoom() < 15) toast(t('parcelZoom'));
  }

  function initFields() {
    state.fieldsReady = true;
    BodenFields.init({
      map, t, lang: () => state.lang, toast,
      onSelect: (f, opt) => showReport(f, opt && opt.report),
      onReport: (f) => { showReport(f, true); BodenReport.show(f, $('#reportBox'), reportApi, false); },
      onExportReport: (f, fmt) => BodenReport.exportReport(f, reportApi, fmt),
      onChange: list => { $('#fieldBadge').textContent = list.length; $('#stFields').textContent = list.length; const s = BodenFields.selected(); if (!s) $('#reportPanel').hidden = true; },
      onMode: m => { document.body.dataset.mode = m || ''; if (m && isMobile()) setPanel('map'); },
      onDrawStart: () => { if (isMobile()) setPanel('map'); showParcels(); },
      onParcelMode: () => showParcels()
    }).then(() => { restoreSelectionFromUrl(); });
  }

  /* ================================================== Meldungen */
  let msgTimer, toastTimer;
  function setMsg(m) {
    clearTimeout(msgTimer);
    const n = $('#stMsg');
    n.textContent = m || '';
    if (m) msgTimer = setTimeout(() => setMsg(null), 5000);
    if (m && isMobile()) toast(m);
  }
  function toast(m) {
    const n = $('#toast');
    n.textContent = m;
    n.dataset.open = 'true';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { n.dataset.open = 'false'; }, 3800);
  }

  /* Kachelfehler je Dienst höchstens alle 20 s melden */
  const errSeen = new Map();
  map.on('error', e => {
    const sid = e.sourceId || (e.source && e.source.id);
    if (!sid || !String(sid).startsWith('ov-')) return;
    const def = LAYER_BY_ID.get(String(sid).slice(3).replace(/-\d+$/, '')) || LAYER_BY_ID.get(String(sid).slice(3));
    const now = Date.now();
    if (!def || now - (errSeen.get(def.id) || 0) < 20000) return;
    errSeen.set(def.id, now);
    setMsg(t('tileError', { name: L(def.n) }));
  });
  map.on('dataloading', () => document.body.classList.add('busy'));
  map.on('idle', () => document.body.classList.remove('busy'));

  /* ================================================== URL-Zustand
     ?lang=de&scope=de&base=esri-sat&proj=globe&terrain=1&labels=0
     &layers=bgr-wasser:0.6,ti-moor!torf,gibs-ndvi@2025-06-01&at=51.05,13.74,11,0,45&field=<id> */
  let urlTimer, urlSilent = false;
  function writeUrl() {
    if (urlSilent) return;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const p = new URLSearchParams();
      p.set('lang', state.lang);
      p.set('scope', state.scope);
      if (state.basemapId !== 'ofm-dark') p.set('base', state.basemapId);
      if (state.projection !== 'mercator') p.set('proj', state.projection);
      if (state.terrain) p.set('terrain', '1');
      if (!state.labels) p.set('labels', '0');
      const layers = Array.from(state.active.values()).map(r => {
        let s = r.def.id;
        if (Math.abs(r.opacity - 0.8) > 0.01) s += ':' + (+r.opacity.toFixed(2));
        if (r.def.variants && r.variant && r.variant !== r.def.variants[0].v) s += '!' + r.variant;
        if (r.def.time && r.time !== defaultTime(r.def)) s += '@' + r.time;
        return s;
      });
      p.set('layers', layers.join(','));
      const c = map.getCenter();
      const cam = [c.lat.toFixed(4), c.lng.toFixed(4), map.getZoom().toFixed(2)];
      if (map.getBearing() || map.getPitch()) cam.push(Math.round(map.getBearing()), Math.round(map.getPitch()));
      p.set('at', cam.join(','));
      history.replaceState(null, '', location.pathname + '?' + p.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%21/g, '!').replace(/%40/g, '@'));
    }, 400);
  }

  function readUrl() {
    const p = new URLSearchParams(INITIAL_QS);
    if (!p.toString()) return false;
    urlSilent = true;
    const scope = p.get('scope');
    if (scope === 'welt' || scope === 'de') setScope(scope, true);
    const base = p.get('base');
    if (base && BASEMAPS.some(b => b.id === base) && base !== state.basemapId) setBasemap(base);
    if (p.get('proj') === 'globe') setProjection('globe');
    if (p.get('terrain') === '1') { state.terrain = true; applyTerrain(false); }
    if (p.get('labels') === '0') { state.labels = false; applyLabels(); }
    const spec = p.get('layers');
    if (spec !== null) {
      Array.from(state.active.keys()).forEach(id => deactivate(id, true));
      spec.split(',').filter(Boolean).forEach(part => {
        const [a, time] = part.split('@');
        const [b, variant] = a.split('!');
        const [id, op] = b.split(':');
        const def = LAYER_BY_ID.get(id);
        if (!def) return;
        activate(def, { silent: true, opacity: op ? Math.max(0.1, Math.min(1, parseFloat(op))) : undefined, variant: variant || undefined, time: time || undefined });
      });
    } else {
      // Nur Sprache o. Ä. in der URL: Startebenen des Maßstabs wie ohne Parameter
      LAYERS.filter(l => l.scope === state.scope && l.defaultOn).forEach(l => activate(l, { silent: true }));
    }
    const at = (p.get('at') || '').split(',').map(Number);
    if (at.length >= 3 && at.slice(0, 3).every(n => !isNaN(n))) {
      map.jumpTo({ center: [at[1], at[0]], zoom: at[2], bearing: at[3] || 0, pitch: at[4] || 0 });
    }
    urlSilent = false;
    return true;
  }
  function restoreSelectionFromUrl() {
    const id = new URLSearchParams(INITIAL_QS).get('field');
    if (id && BodenFields.get(id)) BodenFields.select(id, { report: true });
  }

  /* ================================================== Steuerung */
  function render() {
    renderLayerList();
    updateCoverageNotes();
    renderLegend();
    syncTimebar();
    writeUrl();
  }

  function setScope(scope, fromUrl) {
    state.scope = scope;
    $$('#scopeSwitch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === scope)));
    if (!fromUrl) {
      const v = VIEWS[scope];
      map.flyTo({ center: v.center, zoom: v.zoom, duration: reduceMotion ? 0 : 1300 });
      const hasScoped = Array.from(state.active.values()).some(r => r.def.scope === scope);
      if (!hasScoped) LAYERS.filter(l => l.scope === scope && l.defaultOn).forEach(l => activate(l, { silent: true }));
    }
    renderKPIs(); renderChart(); renderSources(); render();
  }

  function fillBasemaps() {
    const sel = $('#basemapSelect');
    sel.innerHTML = '';
    BASEMAPS.forEach(b => { const o = el('option', null, esc(L(b.label))); o.value = b.id; sel.appendChild(o); });
    sel.value = state.basemapId;
  }

  function setTab(tab) {
    state.tab = tab;
    $$('#railLeft .tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $('#paneLayers').hidden = tab !== 'layers';
    $('#paneFields').hidden = tab !== 'fields';
  }

  /* Mobile: eine Leiste als Bodenblatt, die Karte bleibt darüber sichtbar */
  function setPanel(panel) {
    state.panel = panel;
    $('#app').dataset.mobilePanel = panel;
    $$('#mobnav button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.panel === panel)));
    if (panel === 'layers') setTab('layers');
    if (panel === 'fields') setTab('fields');
    $$('.rail').forEach(r => { r.dataset.expanded = 'false'; });
    setTimeout(() => map.resize(), 320);
  }

  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.title = t('brand') + ' v2 — Soil Intelligence Console';
    $$('#langSwitch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
    $$('[data-i18n]').forEach(n => { n.innerHTML = t(n.dataset.i18n); });
    $$('[data-i18n-ph]').forEach(n => { n.placeholder = t(n.dataset.i18nPh); });
    $$('[data-i18n-title]').forEach(n => { n.title = t(n.dataset.i18nTitle); });
    $('#inspect').innerHTML = `<div class="empty">${t('inspectIdle')}</div>`;
    $('#legalModal .modal-close').setAttribute('aria-label', t('close'));
    fillBasemaps();
    renderKPIs(); renderChart(); renderSources(); render();
    if (state.fieldsReady) {
      BodenFields.relabel();
      const f = BodenFields.selected();
      if (f && f.report) BodenReport.render(f, f.report, $('#reportBox'), reportApi);
    }
    if ($('#legalModal').dataset.open === 'true') buildLegal();
  }
  function setLanguage(lang) {
    if (lang !== 'de' && lang !== 'en') return;
    state.lang = lang;
    store.set('bodenatlas.lang', lang);
    applyLanguage();
    writeUrl();
  }

  /* ================================================== Impressum */
  function buildLegal() {
    const g = k => LEGAL[state.lang][k];
    $('#legalTitle').textContent = g('title');
    $('#legalBody').innerHTML = `
      <section><h3>${g('imprintHead')}</h3><p class="muted">${g('imprintIntro')}</p>
        <address>Andreas Dittes<br>Bautzener Str. 35<br>10829 Berlin<br>${state.lang === 'de' ? 'Deutschland' : 'Germany'}</address>
        <h4>${g('contactHead')}</h4><p><a href="mailto:soil@dittes.info">soil@dittes.info</a></p>
        <h4>${g('responsibleHead')}</h4><p>Andreas Dittes, Bautzener Str. 35, 10829 Berlin<br><span class="muted">${g('responsibleNote')}</span></p>
        <h4>${g('disputeHead')}</h4><p>${g('dispute')}</p>
        <h4>${g('liabilityHead')}</h4><p>${g('liability')}</p></section>
      <section><h3>${g('privacyHead')}</h3><p>${g('privacyIntro')}</p>
        <h4>${g('dataHead')}</h4><p>${g('dataBody')}</p>
        <h4>${g('fieldsHead')}</h4><p>${g('fieldsBody')}</p>
        <h4>${g('thirdHead')}</h4><div class="table-scroll"><table class="legal-table"><tbody>${THIRD_PARTIES.map(([n, h, c]) =>
          `<tr><td>${esc(n)}</td><td class="mono">${esc(h)}</td><td>${esc(c)}</td></tr>`).join('')}</tbody></table></div>
        <h4>${g('legalBasisHead')}</h4><p>${g('legalBasis')}</p>
        <h4>${g('storageHead')}</h4><p>${g('storage')}</p>
        <h4>${g('rightsHead')}</h4><p>${g('rights')}</p>
        <h4>${g('authorityHead')}</h4><p>${g('authority')}</p>
        <p class="muted">${g('updated')}</p></section>`;
  }
  function openLegal(open) {
    if (open) buildLegal();
    $('#legalModal').dataset.open = String(open);
    if (open) $('#legalModal .modal-close').focus();
  }

  /* ================================================== Kachel-Cache */
  function initCache() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ================================================== Ereignisse */
  $$('#scopeSwitch button').forEach(b => { b.onclick = () => setScope(b.dataset.scope); });
  $$('#projSwitch button').forEach(b => { b.onclick = () => setProjection(b.dataset.proj); });
  $$('#langSwitch button').forEach(b => { b.onclick = () => setLanguage(b.dataset.lang); });
  $$('#railLeft .tabs button').forEach(b => { b.onclick = () => setTab(b.dataset.tab); });
  $$('#mobnav button').forEach(b => { b.onclick = () => setPanel(state.panel === b.dataset.panel && b.dataset.panel !== 'map' ? 'map' : b.dataset.panel); });
  $$('.sheet-handle').forEach(h => { h.onclick = () => { const r = h.closest('.rail'); r.dataset.expanded = String(r.dataset.expanded !== 'true'); }; });

  $('#basemapSelect').onchange = e => setBasemap(e.target.value);
  $('#btnTerrain').onclick = () => { state.terrain = !state.terrain; applyTerrain(true); writeUrl(); };
  $('#btnLabels').onclick = () => { state.labels = !state.labels; applyLabels(); writeUrl(); };
  $('#btnInspect').onclick = e => {
    state.inspect = !state.inspect;
    e.currentTarget.setAttribute('aria-pressed', String(state.inspect));
  };
  $('#btnReset').onclick = () => {
    Array.from(state.active.keys()).forEach(id => deactivate(id, true));
    render();
    if (inspectMarker) { inspectMarker.remove(); inspectMarker = null; }
    $('#inspect').innerHTML = `<div class="empty">${t('inspectIdle')}</div>`;
  };
  $('#layerSearch').oninput = e => { state.filter = e.target.value; renderLayerList(); updateCoverageNotes(); };
  $('#onlyActive').onchange = e => { state.onlyActive = e.target.checked; renderLayerList(); updateCoverageNotes(); };

  $('#placeSearch').oninput = e => {
    clearTimeout(geoTimer);
    const q = e.target.value;
    geoTimer = setTimeout(() => searchPlaces(q), 900);    // Nominatim: max. 1 Anfrage/s
  };
  $('#placeSearch').onkeydown = e => {
    if (e.key === 'Enter') { clearTimeout(geoTimer); const f = $('#placeResults .place-item'); if (f) f.click(); else searchPlaces(e.target.value); }
    if (e.key === 'Escape') $('#placeResults').dataset.open = 'false';
  };
  document.addEventListener('click', e => { if (!e.target.closest('.place-search')) $('#placeResults').dataset.open = 'false'; });

  $('#btnLegal').onclick = () => openLegal(true);
  $$('#legalModal [data-close]').forEach(n => { n.onclick = () => openLegal(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#legalModal').dataset.open === 'true') openLegal(false); });

  map.on('click', e => {
    if (state.fieldsReady && BodenFields.onMapClick(e)) return;
    if (state.inspect) {
      inspectAt(e.lngLat);
      if (isMobile() && state.active.size && !BodenFields.selected()) setPanel('data');
    }
  });
  map.on('zoom', () => { $('#stZoom').textContent = map.getZoom().toFixed(1); });
  map.on('moveend', () => { updateCoverageNotes(); writeUrl(); });
  window.addEventListener('resize', () => map.resize());

  /* Dateien auf die Karte ziehen */
  let dragDepth = 0;
  const stage = $('#stage');
  const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  stage.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; $('#dropzone').dataset.visible = 'true'; });
  stage.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  stage.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropzone').dataset.visible = 'false'; } });
  stage.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; $('#dropzone').dataset.visible = 'false';
    setTab('fields');
    BodenFields.handleFiles(e.dataTransfer.files);
  });

  /* ================================================== Start */
  fillBasemaps();
  document.body.dataset.base = 'dark';
  applyLanguage();
  $('#stZoom').textContent = map.getZoom().toFixed(1);
  initCache();

  map.once('load', () => {
    if (!readUrl()) setScope('de', false);
    else { renderKPIs(); renderChart(); renderSources(); render(); }
    $('#boot').classList.add('done');
    document.body.classList.add('ready');
  });
  // Falls die Basiskarte hängt, trotzdem bedienbar werden
  setTimeout(() => { $('#boot').classList.add('done'); document.body.classList.add('ready'); }, 4000);
  let bi = 0;
  const bootTimer = setInterval(() => { bi++; if (bi > 3) return clearInterval(bootTimer); $('#bootText').textContent = t('boot' + bi); }, 300);
})();
