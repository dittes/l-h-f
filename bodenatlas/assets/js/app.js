/* ==================================================================
   BODENATLAS — Anwendungslogik
   ================================================================== */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------ Sprache */
  function initialLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (LANG_CODES.includes(fromUrl)) return fromUrl;
    const saved = localStorage.getItem('bodenatlas.lang');
    if (LANG_CODES.includes(saved)) return saved;
    const nav = (navigator.language || 'de').slice(0, 2);
    return LANG_CODES.includes(nav) ? nav : 'de';
  }

  const state = {
    lang: initialLang(),
    scope: 'de',
    view: '2d',
    active: new Map(),
    expanded: new Set(),
    inspect: true,
    labels: true,
    basemap: null,
    basemapId: 'carto-dark',
    timeLayerId: null,
    filter: '',
    placeMarker: null,
    globeMarker: null
  };

  /* Reihenfolge, in der nach einem Text gesucht wird: gewählte Sprache,
     dann Englisch, dann Deutsch. So bleibt die Oberfläche auch dann
     vollständig, wenn eine Übersetzung eine Lücke hat. */
  const chain = () => [I18N[state.lang], I18N.en, I18N.de].filter(Boolean);

  /** Oberflächentext in der aktiven Sprache, mit {platzhaltern}. */
  function t(key, vars) {
    let s;
    for (const d of chain()) { if (d.ui && d.ui[key] != null) { s = d.ui[key]; break; } }
    if (s == null) return key;
    if (vars) Object.keys(vars).forEach(k => { s = String(s).split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function tLegal(key) {
    for (const d of chain()) { if (d.legal && d.legal[key]) return d.legal[key]; }
    return key;
  }

  /* Ebenennamen und -beschreibungen: Deutsch steht im Katalog,
     die anderen Sprachen im Übersetzungsbaum. */
  function layerText(def, field) {
    for (const d of chain()) {
      if (d.layers && d.layers[def.id] && d.layers[def.id][field]) return d.layers[def.id][field];
    }
    return def[field === 'name' ? 'name' : 'short'] || '';
  }
  const layerName = def => layerText(def, 'name');
  const layerShort = def => layerText(def, 'short');

  function groupLabel(g) {
    for (const d of chain()) { if (d.groups && d.groups[g.id]) return d.groups[g.id]; }
    return g.label;
  }
  function tList(section, sub) {
    for (const d of chain()) { if (d[section] && d[section][sub]) return d[section][sub]; }
    return null;
  }

  /* ------------------------------------------------------------ Karte */
  const map = L.map('map', {
    center: VIEWS.de.center,
    zoom: VIEWS.de.zoom,
    zoomControl: false,
    worldCopyJump: true,
    minZoom: 2,
    maxZoom: 18,
    fadeAnimation: !reduceMotion,
    zoomAnimation: !reduceMotion,
    // Beim Zoomen keine Zwischenstufen nachladen — spart bei jedem
    // Zoomschritt einen kompletten Kachelsatz je aktiver Ebene
    updateWhenZooming: false,
    preferCanvas: true
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);

  map.createPane('labels');
  map.getPane('labels').style.zIndex = 650;
  map.getPane('labels').style.pointerEvents = 'none';
  map.createPane('search');
  map.getPane('search').style.zIndex = 660;

  const labelLayer = L.tileLayer(
    'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png',
    { pane: 'labels', subdomains: 'abcd', maxZoom: 20, detectRetina: true, attribution: '' }
  );

  function setBasemap(id) {
    const bm = BASEMAPS.find(b => b.id === id) || BASEMAPS[0];
    state.basemapId = bm.id;
    if (state.basemap) map.removeLayer(state.basemap);

    const opts = {
      attribution: bm.attribution,
      maxZoom: bm.maxZoom || 19,
      // Nur Dienste, die @2x-Kacheln führen, dürfen Retina anfordern —
      // sonst laufen die Anfragen bei den übrigen ins Leere
      detectRetina: !!bm.retina,
      keepBuffer: 3
    };
    // subdomains NUR setzen, wenn die Vorlage {s} enthält. Ein explizites
    // undefined überschreibt Leaflets Voreinstellung 'abc', und getTileUrl
    // scheitert dann beim Zugriff darauf — die Ebene bleibt komplett leer.
    if (bm.url.includes('{s}')) opts.subdomains = bm.subdomains || 'abcd';

    state.basemap = L.tileLayer(bm.url, opts).addTo(map);
    state.basemap.setZIndex(0);
    if (state.view === 'globe') syncGlobe();
  }
  const currentBasemap = () => BASEMAPS.find(b => b.id === state.basemapId) || BASEMAPS[0];

  /* ------------------------------------------------- Layer instanziieren */
  function buildLayer(def, opts) {
    if (def.type === 'wms') {
      const p = Object.assign({
        transparent: true, format: 'image/png', version: '1.1.1', styles: ''
      }, def.params, { styles: opts.style != null ? opts.style : (def.params.styles || '') });

      return L.tileLayer.wms(def.url, Object.assign({}, p, {
        opacity: opts.opacity,
        attribution: def.attribution,
        crossOrigin: true,
        // Dienste mit Maßstabsgrenze liefern jenseits davon leere Kacheln —
        // lieber die letzte echte Zoomstufe hochskalieren als nichts zeigen
        maxNativeZoom: def.maxNativeZoom || undefined,
        maxZoom: 18
      }));
    }
    if (def.type === 'wmts') {
      return L.tileLayer(def.url.replace('{time}', opts.time || def.time.default), {
        opacity: opts.opacity,
        attribution: def.attribution,
        maxNativeZoom: def.maxNativeZoom || 8,
        maxZoom: 18
      });
    }
    return null;
  }

  function activate(def) {
    if (state.active.has(def.id)) return;
    const rec = {
      def,
      opacity: def.defaultOpacity != null ? def.defaultOpacity : 0.85,
      style: def.params && def.params.styles ? def.params.styles : (def.styleOptions ? def.styleOptions[0].value : ''),
      time: def.time ? def.time.default : null,
      layer: null
    };
    rec.layer = buildLayer(def, rec);
    rec.layer.setZIndex(100 + state.active.size);
    rec.layer.addTo(map);
    rec.layer.on('loading', () => setMsg(t('loading', { name: layerName(def) })));
    rec.layer.on('load', () => setMsg(null));
    rec.layer.on('tileerror', () => setMsg(t('tileError', { name: layerName(def) })));
    state.active.set(def.id, rec);
    render();

    const note = coverageNote(def);
    if (note && note.kind === 'out') setMsg(t('outOfViewMsg', { name: layerName(def) }));
  }

  function deactivate(id) {
    const rec = state.active.get(id);
    if (!rec) return;
    map.removeLayer(rec.layer);
    state.active.delete(id);
    if (state.timeLayerId === id) state.timeLayerId = null;
    render();
  }

  function refreshLayer(id) {
    const rec = state.active.get(id);
    if (!rec) return;
    map.removeLayer(rec.layer);
    rec.layer = buildLayer(rec.def, rec);
    rec.layer.addTo(map);
    renderLegend();
    if (state.view === 'globe') syncGlobe();
  }

  /* ---------------------------------------------------- Layerliste (UI) */
  function visibleLayers() {
    const f = state.filter.trim().toLowerCase();
    return LAYERS.filter(l => {
      const scopeOk = l.scope === state.scope || l.scope === 'both';
      if (!f) return scopeOk;
      const hay = (layerName(l) + ' ' + layerShort(l) + ' ' + l.name + ' ' +
        (l.meta && l.meta.quelle || '')).toLowerCase();
      return hay.includes(f);   // Suche ignoriert den Maßstab bewusst
    });
  }

  function renderLayerList() {
    const host = $('#layerList');
    host.innerHTML = '';
    const list = visibleLayers();
    let seq = 0;

    GROUPS.forEach(g => {
      const items = list.filter(l => l.group === g.id);
      if (!items.length) return;

      const activeCount = items.filter(i => state.active.has(i.id)).length;
      const grp = el('div', 'group');
      grp.dataset.open = String(g._open != null ? g._open : !!state.filter || g.open !== false);

      const head = el('button', 'group-head');
      head.innerHTML =
        `<span class="glyph">${g.icon}</span>` +
        `<span class="title">${groupLabel(g)}</span>` +
        `<span class="tally">${activeCount ? activeCount + '/' : ''}${items.length}</span>` +
        `<span class="chev">▶</span>`;
      head.onclick = () => {
        g._open = grp.dataset.open !== 'true';
        grp.dataset.open = String(g._open);
      };
      grp.appendChild(head);

      const body = el('div', 'group-body');
      const inner = el('div', 'group-inner');
      items.forEach(def => {
        const node = renderLayerItem(def);
        if (!reduceMotion && seq < 22) node.style.animationDelay = (seq * 20) + 'ms';
        seq++;
        inner.appendChild(node);
      });
      body.appendChild(inner);
      grp.appendChild(body);
      host.appendChild(grp);
    });

    if (!list.length) host.appendChild(el('div', 'empty', t('noHits')));

    $('#layerCount').textContent = state.active.size + ' ' + t('active');
    $('#stLayers').textContent = state.active.size;
  }

  function renderLayerItem(def) {
    const rec = state.active.get(def.id);
    const node = el('div', 'layer enter');
    node.dataset.active = String(!!rec);
    node.dataset.expanded = String(state.expanded.has(def.id));

    const row = el('div', 'layer-row');

    const tgl = el('button', 'toggle');
    tgl.setAttribute('aria-pressed', String(!!rec));
    tgl.setAttribute('aria-label', layerName(def));
    tgl.onclick = () => {
      tgl.classList.remove('pop'); void tgl.offsetWidth; tgl.classList.add('pop');
      rec ? deactivate(def.id) : activate(def);
    };
    row.appendChild(tgl);

    const main = el('div', 'layer-main');
    const name = el('div', 'layer-name');
    name.innerHTML = (def.highlight ? '<span class="star">◆</span>' : '') + layerName(def) +
      (def.unit ? ` <span class="unit">${def.unit}</span>` : '');
    name.onclick = () => {
      state.expanded.has(def.id) ? state.expanded.delete(def.id) : state.expanded.add(def.id);
      renderLayerList();
      updateCoverageNotes();
    };
    main.appendChild(name);

    const coverage = def.local ? def.local
      : (def.scope === 'welt' ? t('coverageGlobal') : t('coverageDe'));
    const src = el('div', 'layer-src', shortSource(def) + ' · ' + coverage);
    if (def.local) src.classList.add('is-local');
    main.appendChild(src);

    const short = layerShort(def);
    if (short) main.appendChild(el('p', 'layer-desc', short));

    const ctl = el('div', 'layer-controls');

    if (def.styleOptions) {
      const r = el('div', 'ctl-row');
      r.appendChild(el('span', null, t('ctlStyle')));
      const sel = el('select');
      def.styleOptions.forEach(o => {
        const opt = el('option', null, o.label);
        opt.value = o.value;
        if (rec && rec.style === o.value) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.onchange = () => { if (rec) { rec.style = sel.value; refreshLayer(def.id); } };
      r.appendChild(sel);
      ctl.appendChild(r);
    }

    if (def.time) {
      const r = el('div', 'ctl-row');
      const btn = el('button', 'btn wide', t('ctlTime'));
      btn.onclick = () => openTimebar(def.id);
      r.appendChild(btn);
      ctl.appendChild(r);
    }

    if (def.bounds) {
      const r = el('div', 'ctl-row');
      const btn = el('button', 'btn wide', t('ctlZoom'));
      btn.onclick = () => flyTo(
        [(def.bounds[0][0] + def.bounds[1][0]) / 2, (def.bounds[0][1] + def.bounds[1][1]) / 2], 12);
      r.appendChild(btn);
      ctl.appendChild(r);
    }

    if (rec) {
      const note = el('div', 'layer-note');
      note.dataset.for = def.id;
      ctl.appendChild(note);
    }

    const or = el('div', 'ctl-row');
    or.appendChild(el('span', null, t('ctlOpacity')));
    const rng = el('input');
    rng.type = 'range'; rng.min = '10'; rng.max = '100';
    rng.value = String(Math.round((rec ? rec.opacity : 0.85) * 100));
    rng.style.setProperty('--pct', rng.value + '%');
    const valOut = el('span', 'val', rng.value + '%');
    rng.oninput = () => {
      rng.style.setProperty('--pct', rng.value + '%');
      valOut.textContent = rng.value + '%';
      if (!rec) return;
      rec.opacity = rng.value / 100;
      rec.layer.setOpacity(rec.opacity);
      if (state.view === 'globe') {
        BodenGlobe.setOpacity(Array.from(state.active.values()).indexOf(rec), rec.opacity);
      }
    };
    or.appendChild(rng); or.appendChild(valOut);
    ctl.appendChild(or);

    if (state.expanded.has(def.id) && def.meta) {
      const tbl = el('table', 'meta-table');
      [
        [t('metaSource'), def.meta.quelle],
        [t('metaRes'), def.meta.aufloesung],
        [t('metaDate'), def.meta.stand],
        [t('metaModel'), def.meta.modell],
        [t('metaLicence'), def.meta.lizenz],
        [t('metaService'), `<a href="${def.url}" target="_blank" rel="noopener">${t('metaEndpoint')}</a>`],
        [t('metaInfo'), def.meta.link ? `<a href="${def.meta.link}" target="_blank" rel="noopener">${t('metaLink')}</a>` : null]
      ].filter(r => r[1]).forEach(([k, v]) => {
        const tr = el('tr');
        tr.appendChild(el('th', null, k));
        tr.appendChild(el('td', null, v));
        tbl.appendChild(tr);
      });
      ctl.appendChild(tbl);
      ctl.style.display = 'block';
    }

    main.appendChild(ctl);
    row.appendChild(main);
    node.appendChild(row);
    return node;
  }

  /**
   * Warum eine aktive Ebene gerade nichts (oder nur Hochskaliertes) zeigt.
   * Wird bei jeder Kartenbewegung aktualisiert, ohne die Liste neu zu bauen.
   */
  function coverageNote(def) {
    if (def.bounds && !L.latLngBounds(def.bounds).intersects(map.getBounds())) {
      return { kind: 'out', text: t('outOfView') };
    }
    if (def.maxNativeZoom && map.getZoom() > def.maxNativeZoom) {
      return { kind: 'up', text: t('upscaled', { z: def.maxNativeZoom }) };
    }
    return null;
  }

  function updateCoverageNotes() {
    $$('.layer-note').forEach(n => {
      const def = LAYERS.find(l => l.id === n.dataset.for);
      const note = def && state.active.has(def.id) ? coverageNote(def) : null;
      n.textContent = note ? note.text : '';
      n.dataset.kind = note ? note.kind : '';
    });
  }

  function shortSource(def) {
    const q = (def.meta && def.meta.quelle) || '';
    if (q.includes('ISRIC')) return 'ISRIC SoilGrids';
    if (q.includes('BGR')) return 'BGR';
    if (q.includes('Thünen')) return 'Thünen-Institut';
    if (q.includes('NASA')) return 'NASA GIBS';
    if (q.includes('Environment Agency')) return 'EEA Copernicus';
    if (q.includes('BKG')) return 'BKG';
    return 'OGC';
  }

  /* ------------------------------------------------------------ Legende */
  function renderLegend() {
    const host = $('#legendBox');
    host.innerHTML = '';
    if (!state.active.size) {
      host.appendChild(el('div', 'empty', t('noLayer')));
      return;
    }
    state.active.forEach(rec => {
      const def = rec.def;
      const box = el('div', 'legend-item enter');
      box.appendChild(el('div', 'legend-title', '<span class="dot"></span>' + layerName(def)));

      if (typeof def.legend === 'string') {
        let url = def.legend;
        if (def.styleOptions && rec.style) {
          url = url.replace(/&style=[^&]*/, '') + '&style=' + encodeURIComponent(rec.style);
        }
        const fig = el('div', 'legend-figure loading');
        const img = el('img');
        img.src = url;
        img.alt = layerName(def);
        img.onload = () => fig.classList.remove('loading');
        img.onerror = () => fig.replaceWith(el('div', 'empty', t('noLegend')));
        fig.appendChild(img);
        box.appendChild(fig);
      } else if (def.legend && def.legend.ramp) {
        const ramp = el('div', 'legend-ramp');
        ramp.style.background = 'linear-gradient(90deg,' + def.legend.ramp.join(',') + ')';
        box.appendChild(ramp);
        const sc = el('div', 'legend-scale');
        def.legend.labels.forEach(l => sc.appendChild(el('span', null, l)));
        box.appendChild(sc);
      } else {
        box.appendChild(el('div', 'empty', t('seeSource')));
      }
      host.appendChild(box);
    });
  }

  /* --------------------------------------------------------- Kennzahlen */
  const STATUS_COLOR = {
    good: 'var(--st-good)', warning: 'var(--st-warning)',
    serious: 'var(--st-serious)', critical: 'var(--st-critical)'
  };

  /* Zahlen zählen sich hoch — Bereichsangaben wie „20–40" bleiben statisch */
  function countUp(node, text) {
    const m = /^(\d+(?:,\d+)?)$/.exec(String(text).trim());
    if (!m || reduceMotion) { node.textContent = text; return; }
    const target = parseFloat(m[1].replace(',', '.'));
    const decimals = (m[1].split(',')[1] || '').length;
    const t0 = performance.now(), dur = 900;
    (function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      node.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(decimals).replace('.', ',');
      if (p < 1) requestAnimationFrame(step); else node.textContent = text;
    })(t0);
  }

  function renderKPIs() {
    const host = $('#kpiGrid');
    host.innerHTML = '';
    $('#kpiScope').textContent = state.scope === 'de' ? t('headKpiDe') : t('headKpiWelt');

    const tr = tList('kpis', state.scope);
    KPIS[state.scope].forEach((k, i) => {
      const label = (tr && tr[i] && tr[i].label) || k.label;
      const note = (tr && tr[i] && tr[i].note) || k.note;
      const n = el('div', 'kpi enter');
      if (!reduceMotion) n.style.animationDelay = (i * 60) + 'ms';
      n.style.setProperty('--kpi-color', STATUS_COLOR[k.status] || 'var(--accent)');
      n.innerHTML =
        `<div class="v"><span class="num"></span><span class="u">${k.unit}</span></div>` +
        `<div class="l">${label}</div><div class="n">${note}</div>` +
        `<div class="s">${k.source}</div>` +
        (reduceMotion ? '' : '<span class="sheen"></span>');
      host.appendChild(n);
      setTimeout(() => countUp($('.num', n), k.value), reduceMotion ? 0 : 110 + i * 60);
    });
  }

  /* Balkendiagramm: eine Datenreihe, Direktbeschriftung, keine Legende */
  function renderChart() {
    const c = CHARTS[state.scope];
    const tr = tList('charts', state.scope);
    const host = $('#chartBox');
    host.innerHTML =
      `<h3>${(tr && tr.title) || c.title}</h3>` +
      `<div class="axis-note">${(tr && tr.unit) || c.unit}</div>` +
      c.data.map((d, i) => `
        <div class="bar-row">
          <div class="bar-label"><span>${(tr && tr.labels && tr.labels[i]) || d.label}</span>
            <span class="num">${String(d.value).replace('.', ',')}</span></div>
          <div class="bar-track"><div class="bar-fill" data-w="${(d.value / c.max) * 100}"></div></div>
        </div>`).join('') +
      `<div class="src">${c.source}</div>`;

    requestAnimationFrame(() => {
      $$('.bar-fill', host).forEach((b, i) => {
        b.style.transitionDelay = (reduceMotion ? 0 : i * 80) + 'ms';
        b.style.width = b.dataset.w + '%';
      });
    });
  }

  /* ------------------------------------------------------- Quellenliste */
  function renderSources() {
    const seen = new Map();
    LAYERS.filter(l => l.scope === state.scope).forEach(l => {
      const key = shortSource(l);
      if (!seen.has(key)) seen.set(key, { q: (l.meta && l.meta.quelle) || '', link: l.meta && l.meta.link, n: 0 });
      seen.get(key).n++;
    });
    $('#sourceBox').innerHTML = Array.from(seen.entries()).map(([k, v]) =>
      `<div class="source-item">
         <div class="sname">${k} <span class="scount">· ${t('layerCount', { n: v.n })}</span></div>
         <div class="sdesc">${v.q}</div>
         ${v.link ? `<a href="${v.link}" target="_blank" rel="noopener">${t('metaLink')}</a>` : ''}
       </div>`).join('');
  }

  /* -------------------------------------------------------- Zeitachse */
  function openTimebar(layerId) {
    const rec = state.active.get(layerId);
    if (!rec || !rec.def.time) return;
    state.timeLayerId = layerId;
    const tm = rec.def.time;
    const steps = tm.format === 'month' ? (tm.to - tm.from + 1) * 12 : (tm.to - tm.from + 1);

    const bar = $('#timebar');
    bar.dataset.visible = 'true';
    $('#timeName').textContent = layerName(rec.def);
    const slider = $('#timeSlider');
    slider.min = '0'; slider.max = String(steps - 1);
    slider.value = String(indexFromDate(rec.time, tm));
    updateTimeLabel(tm, +slider.value);
    slider.style.setProperty('--pct', (100 * slider.value / (steps - 1)) + '%');

    slider.oninput = () => {
      slider.style.setProperty('--pct', (100 * slider.value / (steps - 1)) + '%');
      rec.time = dateFromIndex(+slider.value, tm);
      updateTimeLabel(tm, +slider.value);
      clearTimeout(slider._t);
      slider._t = setTimeout(() => refreshLayer(layerId), 220);
    };
  }

  function dateFromIndex(i, tm) {
    if (tm.format === 'year') return (tm.from + i) + '-01-01';
    return `${tm.from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
  }
  function indexFromDate(d, tm) {
    const [y, m] = d.split('-').map(Number);
    return tm.format === 'year' ? (y - tm.from) : (y - tm.from) * 12 + (m - 1);
  }
  function updateTimeLabel(tm, i) {
    const [y, m] = dateFromIndex(i, tm).split('-');
    $('#timeValue').textContent = tm.format === 'year' ? y : `${t('months')[+m - 1]} ${y}`;
  }

  function syncTimebar() {
    if (state.timeLayerId && state.active.has(state.timeLayerId)) return;
    const first = Array.from(state.active.values()).find(r => r.def.time);
    if (first) { openTimebar(first.def.id); return; }
    $('#timebar').dataset.visible = 'false';
    state.timeLayerId = null;
  }

  /* ------------------------------------------------- GetFeatureInfo */
  function inspectAt(latlng) {
    const host = $('#inspect');
    const queryables = Array.from(state.active.values())
      .filter(r => r.def.type === 'wms' && r.def.queryable !== false);

    if (!queryables.length) {
      host.innerHTML = `<div class="empty">${t('inspectNone')}</div>`;
      return;
    }
    host.innerHTML = `<div class="empty">${t('inspectBusy', { n: queryables.length })}</div>`;

    const size = map.getSize();
    const point = map.latLngToContainerPoint(latlng);
    const b = map.getBounds();
    const sw = map.options.crs.project(b.getSouthWest());
    const ne = map.options.crs.project(b.getNorthEast());
    const FORMATS = ['application/geo+json', 'application/json', 'text/plain'];

    const infoUrl = (rec, fmt) => {
      const p = rec.def.params;
      return rec.def.url + (rec.def.url.includes('?') ? '&' : '?') + new URLSearchParams({
        service: 'WMS', version: '1.1.1', request: 'GetFeatureInfo',
        layers: p.layers, query_layers: p.layers, styles: rec.style || '',
        srs: 'EPSG:3857', bbox: [sw.x, sw.y, ne.x, ne.y].join(','),
        width: size.x, height: size.y,
        x: Math.round(point.x), y: Math.round(point.y),
        info_format: fmt, feature_count: 3
      }).toString();
    };

    const parse = txt => {
      try {
        const j = JSON.parse(txt);
        if (j.features && j.features.length) {
          const props = {};
          j.features.forEach(f => Object.assign(props, f.properties || {}));
          const clean = Object.fromEntries(Object.entries(props).filter(
            ([, v]) => v != null && v !== '' && !/^(nodata|null)$/i.test(String(v))));
          return Object.keys(clean).length ? clean : null;
        }
        return null;
      } catch (e) { /* kein JSON */ }
      const m = txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!m || m.length < 4) return null;
      if (/ServiceException|Exception|error/i.test(m)) return null;
      if (/nodata/i.test(m) && !/\d/.test(m.replace(/\d{4}-\d\d-\d\d/g, ''))) return null;
      if (/^GetFeatureInfo results:?$/i.test(m)) return null;
      return { Wert: m.replace(/^@/, '').slice(0, 240) };
    };

    const ask = rec => FORMATS.reduce(
      (chain, fmt) => chain.then(res => res || fetch(infoUrl(rec, fmt))
        .then(r => (r.ok ? r.text() : Promise.reject(r.status))).then(parse).catch(() => null)),
      Promise.resolve(null)
    ).then(props => ({ name: layerName(rec.def), props, link: infoUrl(rec, 'text/html') }));

    Promise.all(queryables.map(ask)).then(all => paintInspect(all, latlng));
  }

  function paintInspect(results, latlng) {
    const host = $('#inspect');
    host.innerHTML = '';
    const head = el('div', 'inspect-block enter');
    head.innerHTML = `<h4>${t('position')}</h4><dl>
        <dt>${t('lat')}</dt><dd>${latlng.lat.toFixed(5)}°</dd>
        <dt>${t('lon')}</dt><dd>${latlng.lng.toFixed(5)}°</dd></dl>`;
    host.appendChild(head);

    results.forEach((r, i) => {
      const b = el('div', 'inspect-block enter');
      if (!reduceMotion) b.style.animationDelay = ((i + 1) * 55) + 'ms';
      const rows = r.props
        ? Object.entries(r.props).slice(0, 12).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
        : `<dt>${t('status')}</dt><dd>${t('noValue')}</dd>`;
      b.innerHTML = `<h4>${r.name}</h4><dl>${rows}</dl>` +
        `<a class="raw" href="${r.link}" target="_blank" rel="noopener">${t('inspectRaw')}</a>`;
      host.appendChild(b);
    });
  }

  /* ============================================== Ortssuche (Nominatim) */
  let geoTimer, geoSeq = 0;

  function searchPlaces(q) {
    const box = $('#placeResults');
    if (q.trim().length < 3) { box.dataset.open = 'false'; box.innerHTML = ''; return; }

    const seq = ++geoSeq;
    box.dataset.open = 'true';
    box.innerHTML = `<div class="empty">${t('searching')}</div>`;

    fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
      format: 'jsonv2', q: q.trim(), limit: 6, 'accept-language': state.lang, addressdetails: 1
    }), { headers: { Accept: 'application/json' } })
      .then(r => r.json())
      .then(list => {
        if (seq !== geoSeq) return;                   // veraltete Antwort verwerfen
        if (!list.length) { box.innerHTML = `<div class="empty">${t('noPlace')}</div>`; return; }
        box.innerHTML = '';
        list.forEach((p, i) => {
          const parts = p.display_name.split(',');
          const item = el('button', 'place-item enter');
          if (!reduceMotion) item.style.animationDelay = (i * 30) + 'ms';
          item.innerHTML = `<span class="pname">${parts[0]}</span>` +
            `<span class="pmeta">${parts.slice(1, 4).join(',').trim() || p.type}</span>`;
          item.onclick = () => gotoPlace(p);
          box.appendChild(item);
        });
      })
      .catch(() => { if (seq === geoSeq) box.innerHTML = `<div class="empty">${t('geoDown')}</div>`; });
  }

  function gotoPlace(p) {
    const lat = parseFloat(p.lat), lon = parseFloat(p.lon);
    const name = p.display_name.split(',')[0];

    // Zoomstufe aus der Ausdehnung ableiten: Land grob, Adresse nah
    let zoom = 12;
    if (p.boundingbox) {
      const [s, n, w, e] = p.boundingbox.map(Number);
      const span = Math.max(n - s, e - w);
      zoom = span > 8 ? 5 : span > 2 ? 7 : span > 0.5 ? 9 : span > 0.1 ? 11 : 13;
    }

    if (state.placeMarker) map.removeLayer(state.placeMarker);
    if (state.globeMarker) { state.globeMarker.remove(); state.globeMarker = null; }
    if (BodenGlobe.isReady()) state.globeMarker = BodenGlobe.marker([lat, lon], name);

    state.placeMarker = L.marker([lat, lon], {
      pane: 'search',
      icon: L.divIcon({ className: 'place-pin', html: '<span></span>', iconSize: [16, 16] })
    }).addTo(map).bindTooltip(name, { permanent: true, direction: 'top', className: 'place-tip', offset: [0, -10] });

    flyTo([lat, lon], zoom);
    $('#placeResults').dataset.open = 'false';
    $('#placeSearch').value = name;
    setMsg(t('placeFound', { name }));
  }

  /* Fliegt in beiden Ansichten an dieselbe Stelle */
  function flyTo(latlng, zoom) {
    map.flyTo(latlng, zoom, { duration: reduceMotion ? 0 : 1.3 });
    if (state.view === 'globe') BodenGlobe.setView(latlng, zoom, !reduceMotion);
  }

  /* ================================================== 3D-Globus-Ansicht */
  function syncGlobe() {
    if (!BodenGlobe.isReady()) return;
    BodenGlobe.sync(currentBasemap(), Array.from(state.active.values()), state.labels);
  }

  function setView(view) {
    if (view === state.view) return;
    state.view = view;
    $$('#viewSwitch button').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    $('#app').dataset.view = view;

    if (view === 'globe') {
      const c = map.getCenter();
      if (!BodenGlobe.isReady()) {
        setMsg(t('globeBuilding'));
        BodenGlobe.init('globe', {
          center: [c.lng, c.lat],
          zoom: Math.max(0, map.getZoom() - 1),
          onReady: () => { syncGlobe(); BodenGlobe.show(); setMsg(t('globeHint')); },
          onError: () => setMsg('MapLibre konnte nicht geladen werden')
        });
        BodenGlobe.onMove(v => { $('#stZoom').textContent = Math.round(v.zoom); });
      } else {
        BodenGlobe.setView([c.lat, c.lng], map.getZoom(), false);
        syncGlobe();
        BodenGlobe.show();
        setMsg(t('globeHint'));
      }
      $('#timebar').dataset.visible = 'false';
    } else {
      if (BodenGlobe.isReady()) {
        const v = BodenGlobe.getView();
        BodenGlobe.hide();
        map.setView(v.center, Math.round(Math.max(2, Math.min(18, v.zoom))));
      }
      setTimeout(() => map.invalidateSize(), 60);
      syncTimebar();
      setMsg(null);
    }
    writeUrl();
  }

  /* ==================================================== Kachel-Cache */
  function swMessage(type) {
    return new Promise(resolve => {
      if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return resolve(null);
      const ch = new MessageChannel();
      ch.port1.onmessage = e => resolve(e.data);
      navigator.serviceWorker.controller.postMessage({ type }, [ch.port2]);
      setTimeout(() => resolve(null), 2500);
    });
  }

  function updateCacheBadge() {
    swMessage('stats').then(s => {
      const n = $('#cacheCount');
      if (!n || !s) return;
      const next = s.count.toLocaleString(state.lang);
      if (n.textContent !== next) {
        n.textContent = next;
        n.classList.remove('flip'); void n.offsetWidth; n.classList.add('flip');
      }
    });
  }

  function initCache() {
    if (!('serviceWorker' in navigator)) { $('#btnCache').style.display = 'none'; return; }
    navigator.serviceWorker.register('sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => { updateCacheBadge(); setInterval(updateCacheBadge, 8000); })
      .catch(() => { $('#btnCache').style.display = 'none'; });
  }

  /* ================================================ Impressum & Datenschutz */
  function buildLegal() {
    const g = tLegal;
    const rows = THIRD_PARTIES.map(([name, host, country]) =>
      `<tr><td>${name}</td><td class="mono">${host}</td><td>${country}</td></tr>`).join('');

    $('#legalTitle').textContent = g('title');
    $('#legalBody').innerHTML = `
      <section>
        <h3>${g('imprintHead')}</h3>
        <p class="muted">${g('imprintIntro')}</p>
        <address>
          Andreas Dittes<br>
          Bautzener Str. 35<br>
          10829 Berlin<br>
          Deutschland
        </address>
        <h4>${g('contactHead')}</h4>
        <p><a href="mailto:soil@dittes.info">soil@dittes.info</a></p>
        <h4>${g('responsibleHead')}</h4>
        <p>Andreas Dittes, Bautzener Str. 35, 10829 Berlin<br>
           <span class="muted">${g('responsibleNote')}</span></p>
        <h4>${g('disputeHead')}</h4>
        <p>${g('dispute')}</p>
        <h4>${g('liabilityHead')}</h4>
        <p>${g('liability')}</p>
      </section>
      <section>
        <h3>${g('privacyHead')}</h3>
        <p>${g('privacyIntro')}</p>
        <h4>${g('dataHead')}</h4>
        <p>${g('dataBody')}</p>
        <h4>${g('thirdHead')}</h4>
        <div class="table-scroll"><table class="legal-table"><tbody>${rows}</tbody></table></div>
        <h4>${g('legalBasisHead')}</h4>
        <p>${g('legalBasis')}</p>
        <h4>${g('storageHead')}</h4>
        <p>${g('storage')}</p>
        <h4>${g('rightsHead')}</h4>
        <p>${g('rights')}</p>
        <h4>${g('authorityHead')}</h4>
        <p>${g('authority')}</p>
        <p class="muted">${g('updated')}</p>
      </section>`;
  }

  function openLegal(open) {
    const m = $('#legalModal');
    if (open) buildLegal();
    m.dataset.open = String(open);
    if (open) m.querySelector('.modal-close').focus();
  }

  /* ================================================== Zustand in der URL
     Beispiel:
     ?lang=fr&scope=de&view=globe&base=esri-sat&layers=bgr-wasser:0.6,ti-moor
             &at=51.05,13.74,11&labels=1&time=bgr:2024-07-01
     ------------------------------------------------------------------ */
  let urlTimer, urlSilent = false;

  function writeUrl() {
    if (urlSilent) return;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const p = new URLSearchParams();
      p.set('lang', state.lang);
      p.set('scope', state.scope);
      if (state.view !== '2d') p.set('view', state.view);
      if (state.basemapId !== 'carto-dark') p.set('base', state.basemapId);
      if (!state.labels) p.set('labels', '0');

      const layers = Array.from(state.active.values()).map(r => {
        let s = r.def.id;
        if (Math.abs(r.opacity - 0.85) > 0.01) s += ':' + r.opacity.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
        if (r.def.styleOptions && r.style && r.style !== r.def.styleOptions[0].value) s += '!' + r.style;
        if (r.def.time && r.time !== r.def.time.default) s += '@' + r.time;
        return s;
      });
      if (layers.length) p.set('layers', layers.join(','));

      const c = map.getCenter();
      p.set('at', `${c.lat.toFixed(4)},${c.lng.toFixed(4)},${map.getZoom()}`);

      history.replaceState(null, '', location.pathname + '?' + p.toString());
    }, 350);
  }

  /** Liest die URL und stellt den beschriebenen Zustand her. */
  function readUrl() {
    const p = new URLSearchParams(location.search);
    if (!p.toString()) return Promise.resolve(false);
    urlSilent = true;

    const lang = p.get('lang');
    const prep = lang && LANG_CODES.includes(lang) ? setLanguage(lang, true) : Promise.resolve();

    return prep.then(() => {
      const scope = p.get('scope');
      if (scope === 'welt' || scope === 'de') setScope(scope, true);

      const base = p.get('base');
      if (base && BASEMAPS.some(b => b.id === base)) {
        $('#basemapSelect').value = base;
        setBasemap(base);
      }
      if (p.get('labels') === '0') setLabels(false);

      // Startauswahl räumen, dann exakt die Ebenen aus der URL setzen
      const spec = p.get('layers');
      if (spec !== null) {
        Array.from(state.active.keys()).forEach(deactivate);
        spec.split(',').filter(Boolean).forEach(part => {
          const at = part.split('@');
          const bang = at[0].split('!');
          const [id, op] = bang[0].split(':');
          const def = LAYERS.find(l => l.id === id);
          if (!def) return;
          activate(def);
          const rec = state.active.get(id);
          if (!rec) return;
          if (op) { rec.opacity = Math.max(0.1, Math.min(1, parseFloat(op))); rec.layer.setOpacity(rec.opacity); }
          if (bang[1]) rec.style = bang[1];
          if (at[1]) rec.time = at[1];
          if (bang[1] || at[1]) refreshLayer(id);
        });
        render();
      }

      const at = (p.get('at') || '').split(',').map(Number);
      if (at.length === 3 && at.every(n => !isNaN(n))) map.setView([at[0], at[1]], at[2]);

      if (p.get('view') === 'globe') setView('globe');

      urlSilent = false;
      return true;
    });
  }

  /* ----------------------------------------------------------- Rendern */
  function render() {
    renderLayerList();
    updateCoverageNotes();
    renderLegend();
    syncTimebar();
    if (state.view === 'globe') syncGlobe();
    writeUrl();
  }

  let msgTimer;
  function setMsg(m) {
    clearTimeout(msgTimer);
    const n = $('#stMsg');
    n.classList.remove('swap'); void n.offsetWidth; n.classList.add('swap');
    if (m) { n.textContent = m; msgTimer = setTimeout(() => setMsg(null), 4200); }
    else n.textContent = 'ISRIC · BGR · Thünen-Institut · NASA GIBS · EEA · BKG';
  }

  /* -------------------------------------------------------- Steuerung */
  function setScope(scope, fromUrl) {
    state.scope = scope;
    $$('#scopeSwitch button').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.scope === scope)));

    Array.from(state.active.keys()).forEach(id => {
      const def = LAYERS.find(l => l.id === id);
      if (def && def.scope !== scope) deactivate(id);
    });

    fillBasemaps();
    if (!fromUrl) {
      const v = VIEWS[scope];
      map.flyTo(v.center, v.zoom, { duration: reduceMotion ? 0 : 1.1 });
      if (state.view === 'globe') BodenGlobe.setView(v.center, v.zoom, !reduceMotion);
      LAYERS.filter(l => l.scope === scope && l.defaultOn).forEach(activate);
    }
    renderKPIs(); renderChart(); renderSources(); render();
    writeUrl();
  }

  function fillBasemaps() {
    const sel = $('#basemapSelect');
    const current = sel.value;
    sel.innerHTML = '';
    BASEMAPS.filter(b => !b.scope || b.scope === state.scope).forEach(b => {
      const o = el('option', null, b.label);
      o.value = b.id;
      sel.appendChild(o);
    });
    if (Array.from(sel.options).some(o => o.value === current)) sel.value = current;
    else { sel.value = BASEMAPS[0].id; setBasemap(sel.value); }
  }

  function setLabels(on) {
    state.labels = on;
    $('#btnLabels').setAttribute('aria-pressed', String(on));
    on ? labelLayer.addTo(map) : map.removeLayer(labelLayer);
    if (state.view === 'globe') syncGlobe();
    writeUrl();
  }

  /* Sprachmenü mit Flaggen aufbauen */
  function buildLangMenu() {
    const menu = $('#langMenu');
    menu.innerHTML = '';
    LANGS.forEach(l => {
      const b = el('button', 'lang-option');
      b.setAttribute('role', 'option');
      b.dataset.lang = l.code;
      const ready = LANGS_READY.includes(l.code);
      if (!ready) b.classList.add('pending');
      b.innerHTML = `<span class="flag">${l.flag}</span><span class="name">${l.label}</span>` +
        `<span class="code">${ready ? l.code.toUpperCase() : 'EN'}</span>`;
      if (!ready) b.title = 'Übersetzung folgt — Oberfläche erscheint auf Englisch';
      b.onclick = () => { setLanguage(l.code); openLangMenu(false); };
      menu.appendChild(b);
    });
    markLang();
  }

  function markLang() {
    const m = langMeta(state.lang);
    $('#langCurrent .flag').textContent = m.flag;
    $('#langCurrent .code').textContent = m.code.toUpperCase();
    $$('#langMenu .lang-option').forEach(b =>
      b.setAttribute('aria-selected', String(b.dataset.lang === state.lang)));
  }

  function openLangMenu(open) {
    $('#langPicker').dataset.open = String(open);
    $('#langMenu').dataset.open = String(open);
    $('#langCurrent').setAttribute('aria-expanded', String(open));
  }

  function applyLanguage() {
    const m = langMeta(state.lang);
    document.documentElement.lang = state.lang;
    document.documentElement.dir = m.dir;
    markLang();

    $$('[data-i18n]').forEach(n => { n.innerHTML = t(n.dataset.i18n); });
    $$('[data-i18n-ph]').forEach(n => { n.placeholder = t(n.dataset.i18nPh); });
    $$('[data-i18n-title]').forEach(n => { n.title = t(n.dataset.i18nTitle); });

    $('#inspect').innerHTML = `<div class="empty">${t('inspectIdle')}</div>`;
    $('#legalModal .modal-close').setAttribute('aria-label', t('close'));

    renderKPIs(); renderChart(); renderSources(); render();
    if ($('#legalModal').dataset.open === 'true') buildLegal();

    if (!reduceMotion) {
      document.body.classList.remove('lang-flip');
      void document.body.offsetWidth;
      document.body.classList.add('lang-flip');
    }
  }

  /** Sprache setzen; lädt die Sprachdatei bei Bedarf nach. */
  function setLanguage(lang, skipUrl) {
    if (!LANG_CODES.includes(lang)) return Promise.resolve();
    const opt = $(`#langMenu .lang-option[data-lang="${lang}"]`);
    if (opt && !I18N[lang] && lang !== 'de') opt.appendChild(el('span', 'spin'));

    return loadLanguage(lang)
      .then(() => {
        state.lang = lang;
        localStorage.setItem('bodenatlas.lang', lang);
        applyLanguage();
        if (!skipUrl) writeUrl();
      })
      .catch(() => setMsg('Sprachdatei nicht verfügbar: ' + lang))
      .finally(() => { const s = $('#langMenu .spin'); if (s) s.remove(); });
  }

  /* --------------------------------------------------------- Ereignisse */
  $$('#scopeSwitch button').forEach(b => { b.onclick = () => setScope(b.dataset.scope); });
  $$('#viewSwitch button').forEach(b => { b.onclick = () => setView(b.dataset.view); });

  $('#langCurrent').onclick = e => {
    e.stopPropagation();
    openLangMenu($('#langMenu').dataset.open !== 'true');
  };
  document.addEventListener('click', e => {
    if (!e.target.closest('#langPicker')) openLangMenu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') openLangMenu(false);
  });

  $('#basemapSelect').onchange = e => { setBasemap(e.target.value); writeUrl(); };
  $('#layerSearch').oninput = e => { state.filter = e.target.value; renderLayerList(); updateCoverageNotes(); };
  $('#btnLabels').onclick = () => setLabels(!state.labels);

  $('#placeSearch').oninput = e => {
    clearTimeout(geoTimer);
    const q = e.target.value;
    // Nominatim erlaubt höchstens eine Anfrage pro Sekunde. 900 ms Entprellung
    // plus Mindestlänge 3 hält auch schnelles Tippen sicher darunter.
    geoTimer = setTimeout(() => searchPlaces(q), 900);
  };
  $('#placeSearch').onkeydown = e => {
    if (e.key === 'Enter') { const f = $('#placeResults .place-item'); if (f) f.click(); }
    if (e.key === 'Escape') $('#placeResults').dataset.open = 'false';
  };
  document.addEventListener('click', e => {
    if (!e.target.closest('.place-search')) $('#placeResults').dataset.open = 'false';
  });

  $('#btnInspect').onclick = e => {
    state.inspect = !state.inspect;
    e.currentTarget.setAttribute('aria-pressed', String(state.inspect));
    map.getContainer().style.cursor = state.inspect ? 'crosshair' : '';
  };

  $('#btnReset').onclick = () => {
    Array.from(state.active.keys()).forEach(deactivate);
    $('#inspect').innerHTML = `<div class="empty">${t('inspectIdle')}</div>`;
  };

  $('#btnCache').onclick = () => {
    swMessage('clear').then(() => { setMsg(t('cacheCleared')); updateCacheBadge(); });
  };

  $('#btnLegal').onclick = () => openLegal(true);
  $$('#legalModal [data-close]').forEach(n => { n.onclick = () => openLegal(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#legalModal').dataset.open === 'true') openLegal(false);
  });

  $('#tglLeft').onclick = () => {
    const r = $('#railLeft');
    r.dataset.open = r.dataset.open === 'true' ? 'false' : 'true';
    $('#railRight').dataset.open = 'false';
  };
  $('#tglRight').onclick = () => {
    const r = $('#railRight');
    r.dataset.open = r.dataset.open === 'true' ? 'false' : 'true';
    $('#railLeft').dataset.open = 'false';
  };

  map.on('mousemove', e => {
    $('#stCoords').textContent = e.latlng.lat.toFixed(3) + '°, ' + e.latlng.lng.toFixed(3) + '°';
  });
  map.on('zoomend', () => { $('#stZoom').textContent = map.getZoom(); });
  map.on('moveend zoomend', () => { updateCoverageNotes(); writeUrl(); });
  map.on('click', e => { if (state.inspect && state.view === '2d') inspectAt(e.latlng); });
  window.addEventListener('resize', () => { if (state.view === 'globe') BodenGlobe.resize(); });

  /* ------------------------------------------------------------- Start */
  setBasemap('carto-dark');
  fillBasemaps();
  setLabels(true);
  buildLangMenu();
  $('#stZoom').textContent = map.getZoom();
  map.getContainer().style.cursor = 'crosshair';
  initCache();

  // Erst die Grundeinstellung, dann ggf. den Zustand aus der URL darüber
  setLanguage(state.lang, true)
    .then(() => { setScope('de'); return readUrl(); })
    .then(fromUrl => { if (!fromUrl) writeUrl(); });

  const bootKeys = ['boot1', 'boot2', 'boot3', 'boot4'];
  let bi = 0;
  const bootTimer = setInterval(() => {
    if (++bi < bootKeys.length) $('#bootText').textContent = t(bootKeys[bi]);
  }, 240);
  setTimeout(() => {
    clearInterval(bootTimer);
    $('#boot').classList.add('done');
    document.body.classList.add('ready');
  }, reduceMotion ? 0 : 820);
})();
