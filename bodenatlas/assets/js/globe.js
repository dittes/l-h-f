/* ==================================================================
   BODENATLAS — 3D-Globus
   Zweite Kartenmaschine (MapLibre GL mit Globus-Projektion), die
   denselben Layerkatalog rendert wie die 2D-Karte. Alle Ebenen sind
   Rasterdienste, deshalb genügt eine Umsetzung von WMS/WMTS auf
   MapLibre-Rasterquellen.
   ================================================================== */
window.BodenGlobe = (function () {
  'use strict';

  let map = null;
  let ready = false;
  let active = false;
  let spin = null;
  let lastInteraction = 0;
  let blockUntil = 0;
  let onMoveCb = null;

  const LABELS_URL = 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png';
  const ML = 'https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl';

  /* MapLibre wiegt rund 940 kB. Es wird erst geladen, wenn die
     Globus-Ansicht zum ersten Mal wirklich geöffnet wird. */
  let libPromise = null;
  function loadLibrary() {
    if (window.maplibregl) return Promise.resolve();
    if (libPromise) return libPromise;
    libPromise = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = ML + '.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = ML + '.js';
      js.onload = resolve;
      js.onerror = () => reject(new Error('MapLibre konnte nicht geladen werden'));
      document.head.appendChild(js);
    });
    return libPromise;
  }

  /* Leaflet-Platzhalter auflösen: MapLibre kennt weder {s} noch {r} */
  function expand(url) {
    const clean = url.replace('{r}', '');
    return clean.includes('{s}')
      ? ['a', 'b', 'c'].map(s => clean.replace('{s}', s))
      : [clean];
  }

  /* Katalogeintrag → MapLibre-Rasterquelle */
  function sourceFor(def, rec) {
    if (def.type === 'wms') {
      const p = def.params;
      const q = new URLSearchParams({
        service: 'WMS', request: 'GetMap', version: '1.1.1',
        layers: p.layers,
        styles: rec && rec.style != null ? rec.style : (p.styles || ''),
        format: 'image/png', transparent: 'true',
        srs: 'EPSG:3857', width: '256', height: '256'
      }).toString();
      const url = def.url + (def.url.includes('?') ? '&' : '?') + q + '&bbox={bbox-epsg-3857}';
      const src = { type: 'raster', tiles: [url], tileSize: 256, attribution: def.attribution };
      // Maßstabsbegrenzte Dienste: über der letzten echten Stufe hochskalieren
      if (def.maxNativeZoom) src.maxzoom = def.maxNativeZoom - 1;
      return src;
    }
    if (def.type === 'wmts') {
      const url = def.url.replace('{time}', (rec && rec.time) || def.time.default);
      return {
        type: 'raster', tiles: [url], tileSize: 256,
        maxzoom: def.maxNativeZoom || 8, attribution: def.attribution
      };
    }
    return null;
  }

  function init(container, opts) {
    if (map) return Promise.resolve(map);
    return loadLibrary().then(() => build(container, opts)).catch(err => {
      if (opts.onError) opts.onError(err);
      throw err;
    });
  }

  function build(container, opts) {
    map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'space', type: 'background', paint: { 'background-color': '#04070b' } }]
      },
      center: opts.center,
      zoom: opts.zoom,
      attributionControl: { compact: true },
      maxZoom: 16
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('style.load', () => {
      map.setProjection({ type: 'globe' });
      try {
        map.setSky({
          'sky-color': '#0a1826',
          'horizon-color': '#12384f',
          'fog-color': '#04070b',
          'sky-horizon-blend': 0.6,
          'horizon-fog-blend': 0.5,
          'fog-ground-blend': 0.15
        });
      } catch (e) { /* ältere MapLibre-Version ohne Sky */ }
      ready = true;
      if (opts.onReady) opts.onReady();
    });

    ['mousedown', 'touchstart', 'wheel', 'dragstart'].forEach(ev =>
      map.on(ev, () => { lastInteraction = performance.now(); stopSpin(); }));

    map.on('moveend', () => { if (onMoveCb) onMoveCb(getView()); });
    return map;
  }

  /* ------------------------------------------------------ Ebenen */
  function clearThematic() {
    if (!ready) return;
    const style = map.getStyle();
    (style.layers || []).forEach(l => {
      if (l.id.startsWith('bg-') || l.id.startsWith('lyr-') || l.id === 'labels') {
        if (map.getLayer(l.id)) map.removeLayer(l.id);
      }
    });
    Object.keys(style.sources || {}).forEach(s => {
      if (s.startsWith('bg-') || s.startsWith('lyr-') || s === 'labels') {
        if (map.getSource(s)) map.removeSource(s);
      }
    });
  }

  /**
   * Baut den Ebenenstapel neu auf: Basiskarte, Fachebenen in Reihenfolge,
   * darüber optional die Beschriftung.
   */
  function sync(basemap, records, showLabels) {
    if (!ready) return;
    clearThematic();

    if (basemap) {
      map.addSource('bg-base', {
        type: 'raster', tiles: expand(basemap.url), tileSize: 256,
        maxzoom: Math.min(basemap.maxZoom || 19, 16), attribution: basemap.attribution
      });
      map.addLayer({ id: 'bg-base', type: 'raster', source: 'bg-base', paint: { 'raster-opacity': 1 } });
    }

    records.forEach((rec, i) => {
      const src = sourceFor(rec.def, rec);
      if (!src) return;
      const id = 'lyr-' + i;
      map.addSource(id, src);
      map.addLayer({
        id, type: 'raster', source: id,
        paint: { 'raster-opacity': rec.opacity, 'raster-opacity-transition': { duration: 350 } }
      });
    });

    if (showLabels) {
      map.addSource('labels', { type: 'raster', tiles: expand(LABELS_URL), tileSize: 256, maxzoom: 16 });
      // Erst ab regionalem Maßstab — in der Weltansicht bliebe die Kugel sonst zugepflastert
      map.addLayer({ id: 'labels', type: 'raster', source: 'labels', minzoom: 3 });
    }
  }

  function setOpacity(index, value) {
    const id = 'lyr-' + index;
    if (ready && map.getLayer(id)) map.setPaintProperty(id, 'raster-opacity', value);
  }

  /* ------------------------------------------- Ansicht & Drehung */
  function getView() {
    const c = map.getCenter();
    return { center: [c.lat, c.lng], zoom: map.getZoom() + 1 };
  }

  function setView(latlng, leafletZoom, animate) {
    const target = { center: [latlng[1], latlng[0]], zoom: Math.max(0, leafletZoom - 1) };
    // Eigendrehung pausieren, damit sie die Kamerafahrt nicht abbricht
    blockUntil = performance.now() + (animate ? 2800 : 500);
    animate ? map.flyTo(Object.assign(target, { duration: 1600, essential: true })) : map.jumpTo(target);
  }

  /* Sanftes Eigendrehen, solange niemand die Kugel anfasst und keine
     programmatische Fahrt läuft. Kleine Schritte je Frame statt easeTo —
     easeTo würde jede laufende Animation abbrechen. */
  function spinFrame() {
    spin = requestAnimationFrame(spinFrame);
    if (!active || !ready) return;
    const now = performance.now();
    if (now < blockUntil) return;
    if (now - lastInteraction < 4000) return;
    if (map.getZoom() > 4) return;            // beim Hineinzoomen nicht drehen
    if (map.isEasing()) return;
    const c = map.getCenter();
    map.jumpTo({ center: [c.lng + 0.03, c.lat] });
  }

  function startSpin() {
    stopSpin();
    lastInteraction = performance.now();
    spin = requestAnimationFrame(spinFrame);
  }
  function stopSpin() { if (spin) { cancelAnimationFrame(spin); spin = null; } }

  function show() { active = true; if (map) { map.resize(); startSpin(); } }
  function hide() { active = false; stopSpin(); }

  return {
    init, sync, setOpacity, setView, getView, show, hide,
    isReady: () => ready,
    isActive: () => active,
    onMove: cb => { onMoveCb = cb; },
    resize: () => map && map.resize(),
    marker: (latlng, label) => {
      if (!ready) return;
      const el = document.createElement('div');
      el.className = 'globe-pin';
      el.title = label || '';
      return new maplibregl.Marker({ element: el }).setLngLat([latlng[1], latlng[0]]).addTo(map);
    }
  };
})();
