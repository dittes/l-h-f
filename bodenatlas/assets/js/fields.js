/* ==================================================================
   BODENATLAS v2 — Eigene Felder
   Zeichnen, Bearbeiten, Import/Export und lokale Speicherung.
   Felder verlassen den Browser nie: Ablage in IndexedDB, Rückfall
   auf localStorage, falls IndexedDB gesperrt ist (z. B. privater Modus).
   ================================================================== */
window.BodenFields = (function () {
  'use strict';

  const PALETTE = ['#f6c343', '#45e0cd', '#ff7a59', '#a78bfa', '#7bd66a', '#ff5fa2', '#4fb3ff', '#ffffff'];
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let ctx = null;              // { map, t, lang, toast, onSelect, onChange, onReport, onExportReport }
  let fields = [];
  let selectedId = null;
  let mode = null;             // null | 'draw' | 'edit' | 'parcel'
  let selParcels = [], parcelBusy = false;
  let draft = [];              // Zeichenpunkte [lon, lat]
  let hover = null;            // Gummiband-Punkt
  let editId = null, editGeom = null, editHistory = [];
  let drag = null;             // { p, r, i } während eines Ziehvorgangs
  const markers = new Map();

  /* ================================================== Speicher */
  const DB_NAME = 'bodenatlas-v2', STORE = 'fields', LS_KEY = 'bodenatlas.v2.fields';
  let db = null, useLS = false;

  function openDb() {
    return new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
        req.onsuccess = () => { db = req.result; resolve(true); };
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  function tx(modeRW) { return db.transaction(STORE, modeRW).objectStore(STORE); }
  function lsRead() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; } }
  function lsWrite() { try { localStorage.setItem(LS_KEY, JSON.stringify(fields)); } catch (e) { toast('localStorage: ' + e.message); } }

  function loadAll() {
    if (useLS) return Promise.resolve(lsRead());
    return new Promise(resolve => {
      const req = tx('readonly').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }
  function persist(f) {
    if (useLS) { lsWrite(); return Promise.resolve(); }
    return new Promise(resolve => { const r = tx('readwrite').put(f); r.onsuccess = r.onerror = () => resolve(); });
  }
  function unpersist(id) {
    if (useLS) { lsWrite(); return Promise.resolve(); }
    return new Promise(resolve => { const r = tx('readwrite').delete(id); r.onsuccess = r.onerror = () => resolve(); });
  }

  /* ================================================== Hilfen */
  const t = (k, v) => ctx.t(k, v);
  const toast = m => ctx.toast(m);
  const uid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const nf = (v, d) => new Intl.NumberFormat(ctx.lang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const fmtHa = m2 => nf(m2 / 1e4, m2 < 1e5 ? 2 : 1) + ' ha';
  const fmtM = m => m >= 1000 ? nf(m / 1000, 2) + ' km' : nf(m, 0) + ' m';
  const byId = id => fields.find(f => f.id === id);

  function measure(f) {
    f.area = Geo.area(f.geometry);
    f.perimeter = Geo.perimeter(f.geometry);
    f.center = Geo.centroid(f.geometry);
    f.bbox = Geo.bbox(f.geometry);
    return f;
  }
  function nextName() {
    let n = fields.length + 1;
    while (fields.some(f => f.name === t('fieldDefaultName', { n }))) n++;
    return t('fieldDefaultName', { n });
  }

  /* ================================================== Kartenebenen */
  const EMPTY = { type: 'FeatureCollection', features: [] };

  function fieldsFC() {
    return {
      type: 'FeatureCollection',
      features: fields.filter(f => f.id !== editId).map(f => ({
        type: 'Feature', id: undefined,
        properties: { id: f.id, color: f.color, sel: f.id === selectedId ? 1 : 0 },
        geometry: f.geometry
      }))
    };
  }
  function draftFC() {
    if (mode === 'draw') {
      const pts = draft.slice();
      const feats = pts.map((c, i) => ({ type: 'Feature', properties: { kind: i === 0 ? 'first' : 'v' }, geometry: { type: 'Point', coordinates: c } }));
      const line = hover ? pts.concat([hover]) : pts;
      if (line.length >= 2) feats.push({ type: 'Feature', properties: { kind: 'line' }, geometry: { type: 'LineString', coordinates: line } });
      if (line.length >= 3) feats.push({ type: 'Feature', properties: { kind: 'fill' }, geometry: { type: 'Polygon', coordinates: [line.concat([line[0]])] } });
      return { type: 'FeatureCollection', features: feats };
    }
    if (mode === 'edit' && editGeom) {
      const feats = [{ type: 'Feature', properties: { kind: 'fill' }, geometry: editGeom }];
      Geo.polygons(editGeom).forEach((poly, p) => poly.forEach((ring, r) => {
        for (let i = 0; i < ring.length - 1; i++) {
          feats.push({ type: 'Feature', properties: { kind: 'v', p, r, i }, geometry: { type: 'Point', coordinates: ring[i] } });
          const a = ring[i], b = ring[i + 1];
          feats.push({ type: 'Feature', properties: { kind: 'm', p, r, i }, geometry: { type: 'Point', coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } });
        }
      }));
      return { type: 'FeatureCollection', features: feats };
    }
    return EMPTY;
  }

  /** Nach jedem Stilwechsel erneut aufrufen — legt Quellen und Ebenen an */
  function addLayers() {
    const map = ctx.map;
    if (!map.getSource('fields')) map.addSource('fields', { type: 'geojson', data: fieldsFC() });
    if (!map.getSource('fields-draft')) map.addSource('fields-draft', { type: 'geojson', data: draftFC() });
    if (!map.getSource('parcel-sel')) map.addSource('parcel-sel', { type: 'geojson', data: parcelFC() });
    const add = l => { if (!map.getLayer(l.id)) map.addLayer(l); };
    add({ id: 'fields-fill', type: 'fill', source: 'fields',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['==', ['get', 'sel'], 1], 0.32, 0.16] } });
    add({ id: 'fields-casing', type: 'line', source: 'fields',
      paint: { 'line-color': '#000', 'line-opacity': 0.45, 'line-width': ['case', ['==', ['get', 'sel'], 1], 6, 4] } });
    add({ id: 'fields-line', type: 'line', source: 'fields',
      paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['==', ['get', 'sel'], 1], 3.2, 2] } });
    add({ id: 'parcel-sel-fill', type: 'fill', source: 'parcel-sel', paint: { 'fill-color': '#ffd23f', 'fill-opacity': 0.28 } });
    add({ id: 'parcel-sel-line', type: 'line', source: 'parcel-sel', paint: { 'line-color': '#ffd23f', 'line-width': 2.4 } });
    add({ id: 'draft-fill', type: 'fill', source: 'fields-draft', filter: ['==', ['get', 'kind'], 'fill'],
      paint: { 'fill-color': '#45e0cd', 'fill-opacity': 0.18 } });
    add({ id: 'draft-line', type: 'line', source: 'fields-draft', filter: ['any', ['==', ['get', 'kind'], 'line'], ['==', ['get', 'kind'], 'fill']],
      paint: { 'line-color': '#45e0cd', 'line-width': 2.2, 'line-dasharray': [2, 1.5] } });
    add({ id: 'draft-mid', type: 'circle', source: 'fields-draft', filter: ['==', ['get', 'kind'], 'm'],
      paint: { 'circle-radius': 5, 'circle-color': '#45e0cd', 'circle-opacity': 0.55, 'circle-stroke-color': '#04121a', 'circle-stroke-width': 1 } });
    add({ id: 'draft-pts', type: 'circle', source: 'fields-draft', filter: ['any', ['==', ['get', 'kind'], 'v'], ['==', ['get', 'kind'], 'first']],
      paint: {
        'circle-radius': ['case', ['==', ['get', 'kind'], 'first'], 8, 6.5],
        'circle-color': ['case', ['==', ['get', 'kind'], 'first'], '#45e0cd', '#ffffff'],
        'circle-stroke-color': '#04121a', 'circle-stroke-width': 2
      } });
  }
  function parcelFC() {
    return { type: 'FeatureCollection', features: selParcels.map(p => ({ type: 'Feature', properties: { nr: p.nr }, geometry: p.geometry })) };
  }
  function refresh() {
    const map = ctx.map;
    if (map.getSource('parcel-sel')) map.getSource('parcel-sel').setData(parcelFC());
    if (map.getSource('fields')) map.getSource('fields').setData(fieldsFC());
    if (map.getSource('fields-draft')) map.getSource('fields-draft').setData(draftFC());
  }

  /* HTML-Beschriftung: braucht keine Schriftdateien und funktioniert mit jeder Basiskarte */
  function syncMarkers() {
    const seen = new Set();
    fields.forEach(f => {
      seen.add(f.id);
      let m = markers.get(f.id);
      const html = `<b>${esc(f.name)}</b><span>${fmtHa(f.area)}${f.crop ? ' · ' + esc(f.crop) : ''}</span>`;
      if (!m) {
        const el = document.createElement('div');
        el.className = 'field-label';
        el.addEventListener('click', e => { e.stopPropagation(); select(f.id, { fly: false, report: true }); });
        m = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(f.center).addTo(ctx.map);
        markers.set(f.id, m);
      }
      m.setLngLat(f.center);
      const el = m.getElement();
      el.innerHTML = html;
      el.style.setProperty('--fc', f.color);
      el.classList.toggle('sel', f.id === selectedId);
      el.classList.toggle('editing', f.id === editId);
    });
    markers.forEach((m, id) => { if (!seen.has(id)) { m.remove(); markers.delete(id); } });
    zoomLabels();
  }
  function zoomLabels() {
    const hide = ctx.map.getZoom() < 11.5;
    markers.forEach((m, id) => m.getElement().classList.toggle('far', hide && id !== selectedId));
  }

  /* ================================================== Zeichnen */
  function setDrawbar(on, help) {
    const bar = $('#drawbar');
    bar.dataset.visible = String(on);
    bar.dataset.mode = mode || '';
    $('#drawHelp').textContent = help || '';
    $('#drawFinish').textContent = mode === 'edit' ? t('save') : mode === 'parcel' ? t('parcelCreate') : t('finish');
    $('#drawUndo').textContent = mode === 'parcel' ? t('parcelUndo') : t('undo');
    document.body.classList.toggle('drawing', !!on);
  }

  function startDraw() {
    if (mode) cancel();
    mode = 'draw'; draft = []; hover = null;
    ctx.map.doubleClickZoom.disable();
    ctx.map.getCanvas().style.cursor = 'crosshair';
    setDrawbar(true, t('drawHelp'));
    ctx.onMode && ctx.onMode(mode);
    refresh();
  }

  function pxDist(a, b) {
    const p = ctx.map.project(a), q = ctx.map.project(b);
    return Math.hypot(p.x - q.x, p.y - q.y);
  }

  function drawClick(lngLat) {
    const c = [lngLat.lng, lngLat.lat];
    if (draft.length >= 3 && pxDist(c, draft[0]) < 16) return finish();
    if (draft.length && pxDist(c, draft[draft.length - 1]) < 4) return;   // Doppelklick-Duplikat
    draft.push(c);
    refresh();
  }

  /* ================================================== Felder aus Flurstücken */
  function parcelHelp() {
    if (!selParcels.length) return t('parcelHelp');
    const a = selParcels.reduce((x, p) => x + Geo.area(p.geometry), 0);
    return t('parcelHelpSel', { n: selParcels.length, a: fmtHa(a), list: selParcels.map(p => p.nr).join(', ') });
  }
  function startParcels() {
    if (mode) cancel();
    mode = 'parcel'; selParcels = [];
    ctx.map.doubleClickZoom.disable();
    ctx.map.getCanvas().style.cursor = 'pointer';
    setDrawbar(true, parcelHelp());
    ctx.onMode && ctx.onMode(mode);
    ctx.onParcelMode && ctx.onParcelMode();
    refresh();
  }
  async function parcelClick(lngLat) {
    const c = [lngLat.lng, lngLat.lat];
    if (!Parcels.supported(c)) { toast(t('parcelUnsupported')); return; }
    if (parcelBusy) return;
    // bereits gewählt? dann abwählen, ohne neu zu laden
    const i = selParcels.findIndex(p => Geo.contains(p.geometry, c));
    if (i >= 0) { selParcels.splice(i, 1); refresh(); setDrawbar(true, parcelHelp()); return; }
    parcelBusy = true;
    ctx.map.getCanvas().style.cursor = 'progress';
    $('#drawHelp').textContent = t('parcelLoading');
    try {
      const p = await Parcels.at(c);
      if (mode !== 'parcel') return;
      if (!p) toast(t('parcelNone'));
      else if (!selParcels.some(x => x.id === p.id)) selParcels.push(p);
    } finally {
      parcelBusy = false;
      ctx.map.getCanvas().style.cursor = mode === 'parcel' ? 'pointer' : '';
      if (mode === 'parcel') { refresh(); setDrawbar(true, parcelHelp()); }
    }
  }
  async function createFromParcels() {
    if (!selParcels.length) { toast(t('parcelHelp')); return; }
    const list = selParcels.slice();
    $('#drawHelp').textContent = t('parcelMerging');
    let geom;
    try { geom = await Parcels.merge(list); }
    catch (e) { geom = list.length === 1 ? list[0].geometry : { type: 'MultiPolygon', coordinates: list.flatMap(p => Geo.polygons(p.geometry)) }; }
    const round = g => JSON.parse(JSON.stringify(g, (k, v) => typeof v === 'number' ? +v.toFixed(7) : v));
    const f = measure({
      id: uid(), name: Parcels.nameFor(list) || nextName(), crop: '', notes: '',
      color: PALETTE[fields.length % PALETTE.length],
      geometry: round(geom),
      props: {
        flurstuecke: list.map(p => [p.gemarkung, p.flur ? 'Flur ' + p.flur : '', p.nr].filter(Boolean).join(' · ')).join('; '),
        amtliche_flaeche_m2: list.reduce((a, p) => a + (p.flaeche || 0), 0) || null,
        quelle: list[0].attr
      },
      created: new Date().toISOString(), source: 'parcels:' + list[0].attr
    });
    endMode();
    fields.push(f);
    persist(f).then(() => { changed(); select(f.id, { fly: false, report: true, edit: true }); toast(t('parcelCreated', { n: list.length })); });
  }

  function finish() {
    if (mode === 'parcel') return createFromParcels();
    if (mode === 'edit') return saveEdit();
    if (mode !== 'draw') return;
    if (draft.length < 3) { toast(t('tooFew')); return; }
    const ring = draft.concat([draft[0]]);
    const f = measure({
      id: uid(), name: nextName(), crop: '', notes: '',
      color: PALETTE[fields.length % PALETTE.length],
      geometry: { type: 'Polygon', coordinates: [ring.map(c => [+c[0].toFixed(7), +c[1].toFixed(7)])] },
      created: new Date().toISOString(), source: 'drawn'
    });
    endMode();
    fields.push(f);
    persist(f).then(() => { changed(); select(f.id, { fly: false, report: true, edit: true }); });
  }

  function undo() {
    if (mode === 'parcel') { selParcels.pop(); refresh(); setDrawbar(true, parcelHelp()); return; }
    if (mode === 'draw') { draft.pop(); refresh(); }
    if (mode === 'edit' && editHistory.length) { editGeom = editHistory.pop(); refresh(); }
  }

  function cancel() {
    endMode();
    refresh(); syncMarkers();
  }

  function endMode() {
    mode = null; draft = []; hover = null; editId = null; editGeom = null; editHistory = []; drag = null; selParcels = [];
    ctx.map.doubleClickZoom.enable();
    ctx.map.dragPan.enable();
    ctx.map.getCanvas().style.cursor = '';
    setDrawbar(false);
    ctx.onMode && ctx.onMode(null);
  }

  /* ================================================== Form bearbeiten */
  const clone = g => JSON.parse(JSON.stringify(g));

  function startEdit(id) {
    const f = byId(id);
    if (!f) return;
    if (mode) cancel();
    mode = 'edit'; editId = id; editGeom = clone(f.geometry); editHistory = [];
    ctx.map.doubleClickZoom.disable();
    setDrawbar(true, t('drawHelpEdit'));
    ctx.onMode && ctx.onMode(mode);
    fitField(f);
    refresh(); syncMarkers();
  }

  function ringOf(g, p, r) { return g.type === 'Polygon' ? g.coordinates[r] : g.coordinates[p][r]; }

  function moveVertex(p, r, i, c) {
    const ring = ringOf(editGeom, p, r);
    ring[i] = c;
    if (i === 0) ring[ring.length - 1] = c;
  }

  function onHandleDown(e) {
    if (mode !== 'edit') return;
    const feat = e.features && e.features[0];
    if (!feat) return;
    e.preventDefault();
    editHistory.push(clone(editGeom));
    const { kind, p, r, i } = feat.properties;
    if (kind === 'm') {
      ringOf(editGeom, p, r).splice(i + 1, 0, [e.lngLat.lng, e.lngLat.lat]);
      drag = { p, r, i: i + 1 };
    } else drag = { p, r, i };
    ctx.map.dragPan.disable();
    ctx.map.getCanvas().style.cursor = 'grabbing';
  }
  function onMove(e) {
    if (mode === 'draw') { hover = [e.lngLat.lng, e.lngLat.lat]; refresh(); return; }
    if (mode === 'edit' && drag) { moveVertex(drag.p, drag.r, drag.i, [e.lngLat.lng, e.lngLat.lat]); refresh(); }
  }
  function onUp() {
    if (!drag) return;
    drag = null;
    ctx.map.dragPan.enable();
    ctx.map.getCanvas().style.cursor = '';
    refresh();
  }
  function onVertexDbl(e) {
    if (mode !== 'edit') return;
    const feat = e.features && e.features[0];
    if (!feat || feat.properties.kind !== 'v') return;
    e.preventDefault();
    const { p, r, i } = feat.properties;
    const ring = ringOf(editGeom, p, r);
    if (ring.length <= 4) { toast(t('tooFew')); return; }
    editHistory.push(clone(editGeom));
    ring.splice(i, 1);
    if (i === 0) ring[ring.length - 1] = ring[0];
    refresh();
  }

  function saveEdit() {
    const f = byId(editId);
    if (!f) return cancel();
    f.geometry = editGeom;
    measure(f);
    f.report = null;                 // Geometrie geändert → Bericht neu erzeugen
    f.updated = new Date().toISOString();
    endMode();
    persist(f).then(() => { changed(); select(f.id, { fly: false, report: true }); toast(t('saved')); });
  }

  /* ================================================== Kartenereignisse */
  /** Wird von der App bei jedem Kartenklick zuerst gefragt.
      true = Klick gehört dem Zeichenwerkzeug, nicht der Punktabfrage. */
  function onMapClick(e) {
    if (mode === 'draw') { drawClick(e.lngLat); return true; }
    if (mode === 'parcel') { parcelClick(e.lngLat); return true; }
    if (mode === 'edit') return true;
    const hit = ctx.map.queryRenderedFeatures(e.point, { layers: ['fields-fill'] });
    if (hit.length) select(hit[0].properties.id, { fly: false, report: true });
    return false;
  }

  function bindMap() {
    const map = ctx.map;
    map.on('mousemove', onMove);
    map.on('touchmove', e => { if (drag) { e.preventDefault(); onMove(e); } });
    map.on('mouseup', onUp);
    map.on('touchend', onUp);
    map.on('mousedown', 'draft-pts', onHandleDown);
    map.on('mousedown', 'draft-mid', onHandleDown);
    map.on('touchstart', 'draft-pts', onHandleDown);
    map.on('touchstart', 'draft-mid', onHandleDown);
    map.on('dblclick', 'draft-pts', onVertexDbl);
    map.on('dblclick', e => { if (mode === 'draw') { e.preventDefault(); finish(); } });
    map.on('mouseenter', 'draft-pts', () => { if (mode === 'edit') map.getCanvas().style.cursor = 'grab'; });
    map.on('mouseleave', 'draft-pts', () => { if (mode === 'edit' && !drag) map.getCanvas().style.cursor = ''; });
    map.on('mouseenter', 'fields-fill', () => { if (!mode) map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'fields-fill', () => { if (!mode) map.getCanvas().style.cursor = ''; });
    map.on('zoomend', zoomLabels);

    document.addEventListener('keydown', e => {
      if (!mode || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.key === 'Escape') cancel();
      if (e.key === 'Enter') finish();
      if (e.key === 'Backspace' || (e.key === 'z' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); undo(); }
    });

    $('#drawUndo').onclick = undo;
    $('#drawCancel').onclick = cancel;
    $('#drawFinish').onclick = finish;
  }

  /* ================================================== Auswahl */
  function fitField(f) {
    const [w, s, e, n] = f.bbox;
    const mob = window.matchMedia('(max-width: 900px)').matches;
    ctx.map.fitBounds([[w, s], [e, n]], {
      padding: mob ? { top: 80, bottom: Math.round(window.innerHeight * 0.5), left: 30, right: 30 } : 80,
      maxZoom: 16.5, duration: 900
    });
  }

  function select(id, opt) {
    opt = opt || {};
    selectedId = id;
    const f = byId(id);
    refresh(); syncMarkers(); renderList();
    if (f && opt.fly !== false) fitField(f);
    if (opt.edit) setTimeout(() => { const n = $('#fieldList .fname-input'); if (n) { n.focus(); n.select(); } }, 60);
    ctx.onSelect && ctx.onSelect(f || null, opt);
  }

  /* ================================================== Liste */
  function renderList() {
    const host = $('#fieldList');
    if (!host) return;
    $('#fieldBadge').textContent = fields.length;
    $('#stFields').textContent = fields.length;
    $('#storageNote').textContent = useLS ? t('storageFallback') : t('storageNote', { n: fields.length });
    $('#btnDeleteAll').hidden = fields.length < 2;
    $('#btnExport').disabled = !fields.length;

    if (!fields.length) { host.innerHTML = `<div class="empty">${t('noFields')}</div>`; return; }
    const total = fields.reduce((s, f) => s + f.area, 0);
    host.innerHTML = `<div class="field-total">${fields.length} · ${fmtHa(total)}</div>`;

    fields.forEach(f => {
      const sel = f.id === selectedId;
      const card = document.createElement('div');
      card.className = 'field-card' + (sel ? ' sel' : '');
      card.style.setProperty('--fc', f.color);
      card.innerHTML = `
        <button class="field-row">
          <span class="swatch"></span>
          <span class="fmain"><span class="fname">${esc(f.name)}</span>
            <span class="fmeta">${fmtHa(f.area)}${f.crop ? ' · ' + esc(f.crop) : ''}</span></span>
          <span class="chev">▶</span>
        </button>`;
      card.querySelector('.field-row').onclick = () => select(sel ? null : f.id, { report: !sel });
      if (sel) card.appendChild(editor(f));
      host.appendChild(card);
    });
  }

  function editor(f) {
    const box = document.createElement('div');
    box.className = 'field-edit';
    const src = f.source === 'drawn' ? t('srcDrawn') : /^parcels:/.test(f.source) ? t('srcParcels', { a: esc(f.source.replace(/^parcels:/, '')) }) : t('srcImport', { f: esc(f.source.replace(/^import:/, '')) });
    box.innerHTML = `
      <label class="frow"><span>${t('fieldName')}</span><input class="fname-input" value="${esc(f.name)}" maxlength="80"></label>
      <label class="frow"><span>${t('fieldCrop')}</span><input class="fcrop-input" value="${esc(f.crop)}" maxlength="60" list="cropList"></label>
      <div class="frow"><span>${t('fieldColor')}</span><div class="palette">${PALETTE.map(c =>
        `<button class="pc${c === f.color ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div></div>
      <label class="frow col"><span>${t('fieldNotes')}</span><textarea rows="2" class="fnotes-input" maxlength="2000">${esc(f.notes)}</textarea></label>
      <dl class="fstats">
        <dt>${t('area')}</dt><dd>${fmtHa(f.area)}</dd>
        <dt>${t('perimeter')}</dt><dd>${fmtM(f.perimeter)}</dd>
        <dt>${t('lat')}/${t('lon')}</dt><dd>${f.center[1].toFixed(5)}, ${f.center[0].toFixed(5)}</dd>
        <dt>${t('created')}</dt><dd>${new Date(f.created).toLocaleDateString(ctx.lang())}</dd>
        <dt>${t('source')}</dt><dd>${src}</dd>
        ${f.props && f.props.flurstuecke ? `<dt>${t('fParcels')}</dt><dd>${esc(f.props.flurstuecke)}</dd>` : ''}
      </dl>
      <div class="fexport">
        <div class="fexport-head">⇩ ${t('exportHead')}</div>
        <div class="fexport-btns">
          <button class="btn primary" data-a="pdf">⇩ ${t('exportPdf')}</button>
          <button class="btn" data-a="csv">▦ ${t('exportCsv')}</button>
        </div>
      </div>
      <div class="fbtns">
        <button class="btn small primary" data-a="report">◈ ${t('actReport')}</button>
        <button class="btn small" data-a="zoom">⌖ ${t('actZoom')}</button>
        <button class="btn small" data-a="edit">✎ ${t('actEdit')}</button>
        <button class="btn small" data-a="export">⇩ ${t('actExport')}</button>
        <button class="btn small danger" data-a="delete">✕ ${t('actDelete')}</button>
      </div>`;

    let timer;
    const save = () => { clearTimeout(timer); timer = setTimeout(() => { f.updated = new Date().toISOString(); persist(f); syncMarkers(); changed(true); }, 350); };
    box.querySelector('.fname-input').oninput = e => { f.name = e.target.value.trim() || nextName(); card(f).querySelector('.fname').textContent = f.name; save(); };
    box.querySelector('.fcrop-input').oninput = e => { f.crop = e.target.value.trim(); save(); };
    box.querySelector('.fnotes-input').oninput = e => { f.notes = e.target.value; save(); };
    box.querySelectorAll('.pc').forEach(b => b.onclick = () => {
      f.color = b.dataset.c; persist(f); refresh(); syncMarkers(); renderList();
    });
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'report') ctx.onReport && ctx.onReport(f, true);
      if (a === 'csv' || a === 'pdf') ctx.onExportReport && ctx.onExportReport(f, a);
      if (a === 'zoom') fitField(f);
      if (a === 'edit') startEdit(f.id);
      if (a === 'export') download([f], slug(f.name));
      if (a === 'delete' && confirm(t('confirmDelete', { name: f.name }))) remove(f.id);
    });
    return box;
  }
  function card() { return $('#fieldList .field-card.sel') || document.createElement('div'); }

  function remove(id) {
    fields = fields.filter(f => f.id !== id);
    if (selectedId === id) { selectedId = null; ctx.onSelect && ctx.onSelect(null, {}); }
    unpersist(id).then(() => { refresh(); syncMarkers(); changed(); });
  }
  function removeAll() {
    if (!confirm(t('confirmDeleteAll', { n: fields.length }))) return;
    const ids = fields.map(f => f.id);
    fields = []; selectedId = null;
    if (useLS) lsWrite();
    Promise.all(ids.map(unpersist)).then(() => { refresh(); syncMarkers(); changed(); ctx.onSelect && ctx.onSelect(null, {}); });
  }

  function changed(silent) {
    if (!silent) renderList();
    ctx.onChange && ctx.onChange(fields);
  }

  /* ================================================== Import / Export */
  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const added = [];
    for (const file of files) {
      try {
        const res = await Geo.parseFile(file);
        if (res.crs) toast(t('importReproj', { crs: res.crs }));
        if (!res.items.length) { toast(t('importNone') + ' — ' + file.name); continue; }
        res.items.forEach(it => {
          const f = measure({
            id: uid(),
            name: it.name || file.name.replace(/\.[^.]+$/, '') + (res.items.length > 1 ? ' ' + (it.index + 1) : ''),
            crop: it.crop, notes: '',
            color: PALETTE[(fields.length + added.length) % PALETTE.length],
            geometry: it.geometry,
            props: it.props,
            created: new Date().toISOString(),
            source: 'import:' + file.name
          });
          if (f.area > 0) added.push(f);
        });
        if (res.skipped) toast(t('importSkipped', { n: res.skipped }));
      } catch (e) {
        toast(t('importError', { msg: e.message || e }));
      }
    }
    if (!added.length) return;
    fields.push(...added);
    for (const f of added) await persist(f);
    refresh(); syncMarkers(); changed();
    toast(t('imported', { n: added.length }));
    // Auf alle importierten Felder zoomen
    const b = added.reduce((a, f) => [Math.min(a[0], f.bbox[0]), Math.min(a[1], f.bbox[1]), Math.max(a[2], f.bbox[2]), Math.max(a[3], f.bbox[3])], [180, 90, -180, -90]);
    ctx.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 16, duration: 900 });
    if (added.length === 1) select(added[0].id, { fly: false, report: true });
  }

  const slug = s => String(s || 'feld').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'feld';

  function download(list, base) {
    const fc = {
      type: 'FeatureCollection',
      features: list.map(f => ({
        type: 'Feature',
        properties: Object.assign({}, f.props || {}, {
          name: f.name, crop: f.crop, notes: f.notes, color: f.color,
          area_ha: +(f.area / 1e4).toFixed(4), perimeter_m: Math.round(f.perimeter),
          created: f.created, updated: f.updated || f.created, source: f.source
        }),
        geometry: f.geometry
      }))
    };
    const blob = new Blob([JSON.stringify(fc, null, 1)], { type: 'application/geo+json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${base || t('fileFields')}-${new Date().toISOString().slice(0, 10)}.geojson`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ================================================== Start */
  async function init(c) {
    ctx = c;
    const ok = await openDb();
    useLS = !ok;
    fields = (await loadAll()).map(f => (f.area == null || !f.center) ? measure(f) : f);
    fields.sort((a, b) => String(a.created).localeCompare(String(b.created)));
    bindMap();
    $('#btnDraw').onclick = () => { startDraw(); ctx.onDrawStart && ctx.onDrawStart(); };
    $('#btnParcels').onclick = () => { startParcels(); ctx.onDrawStart && ctx.onDrawStart(); };
    $('#fileInput').onchange = e => { handleFiles(e.target.files); e.target.value = ''; };
    $('#btnExport').onclick = () => fields.length && download(fields, t('fileFields'));
    $('#btnDeleteAll').onclick = removeAll;
    if (!$('#cropList')) {
      const dl = document.createElement('datalist');
      dl.id = 'cropList';
      document.body.appendChild(dl);
    }
    fillCrops();
    addLayers(); refresh(); syncMarkers(); renderList();
    ctx.onChange && ctx.onChange(fields);
  }

  function fillCrops() {
    const de = ['Winterweizen', 'Wintergerste', 'Winterroggen', 'Triticale', 'Winterraps', 'Silomais', 'Körnermais', 'Zuckerrüben', 'Kartoffeln', 'Sommergerste', 'Hafer', 'Erbsen', 'Ackerbohnen', 'Sojabohnen', 'Sonnenblumen', 'Dauergrünland', 'Kleegras', 'Brache', 'Zwischenfrucht'];
    const en = ['Winter wheat', 'Winter barley', 'Winter rye', 'Triticale', 'Oilseed rape', 'Silage maize', 'Grain maize', 'Sugar beet', 'Potatoes', 'Spring barley', 'Oats', 'Peas', 'Field beans', 'Soybeans', 'Sunflowers', 'Permanent grassland', 'Clover grass', 'Fallow', 'Cover crop'];
    $('#cropList').innerHTML = (ctx.lang() === 'de' ? de : en).map(c => `<option value="${c}">`).join('');
  }

  return {
    init, addLayers, handleFiles, select, renderList, startDraw, cancel,
    relabel: () => { fillCrops(); renderList(); syncMarkers(); if (mode) setDrawbar(true, mode === 'parcel' ? parcelHelp() : t(mode === 'edit' ? 'drawHelpEdit' : 'drawHelp')); },
    startParcels,
    onMapClick,
    isBusy: () => !!mode,
    get: id => byId(id),
    list: () => fields.slice(),
    selected: () => byId(selectedId) || null,
    saveReport: (id, report) => { const f = byId(id); if (f) { f.report = report; persist(f); } }
  };
})();
