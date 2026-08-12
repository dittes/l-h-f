/* ------------------------------------------------------------------
   BODENATLAS · Datenkatalog
   Alle Endpunkte wurden gegen die Live-Dienste getestet (GetCapabilities
   + GetMap). Quellenangaben und Lizenzen stehen bei jedem Layer.
   ------------------------------------------------------------------ */

const ENDPOINTS = {
  isric: 'https://maps.isric.org/mapserv',
  bgr: 'https://services.bgr.de/wms/boden/',
  thuenen: 'https://atlas.thuenen.de/geoserver/wms',
  thuenenOws: 'https://atlas.thuenen.de/geoserver/ows',
  bkg: 'https://sgx.geodatenzentrum.de/',
  gibs: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/',
  eea: 'https://image.discomap.eea.europa.eu/arcgis/services/Corine/CLC2018_WM/MapServer/WMSServer'
};

/* ---------------------------------- Basiskarten ---------------------------------- */
/* `retina` nur bei Diensten setzen, die tatsächlich @2x-Kacheln führen.
   `{s}` nur dort, wo der Anbieter Subdomains anbietet. */
const BASEMAPS = [
  {
    id: 'carto-dark',
    label: 'Dark Matter',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap · &copy; CARTO',
    maxZoom: 20,
    retina: true
  },
  {
    id: 'carto-void',
    label: 'Deep Void',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap · &copy; CARTO',
    maxZoom: 20,
    retina: true
  },
  {
    id: 'esri-sat',
    label: 'Satellit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Esri, Maxar, Earthstar Geographics',
    maxZoom: 19
  },
  {
    id: 'bkg-de',
    label: 'basemap.de (grau)',
    /* basemap.de führt vier Kachelschemata. DE_EPSG_3857_ADV beginnt erst bei
       Web-Zoom 5 (Stufe „00"), passt also nicht zu Leaflet-Zoomstufen.
       GLOBAL_WEBMERCATOR ist deckungsgleich mit dem Standardschema. */
    url: 'https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_grau/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png',
    attribution: '&copy; GeoBasis-DE / BKG (dl-de/by-2-0)',
    maxZoom: 18,
    scope: 'de'
  },
  {
    id: 'osm',
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap-Mitwirkende',
    maxZoom: 19
  }
];

/* Untersuchungsgebiet Mustergut Tellow (MV) — Ausdehnung aus den Capabilities */
const TELLOW = [[53.75, 12.41], [53.89, 12.57]];

/* ---------------------------------- Layer-Gruppen ---------------------------------- */
const GROUPS = [
  { id: 'carbon',    label: 'Bodenkohlenstoff & Humus',  icon: 'C' },
  { id: 'degrad',    label: 'Degradation & Erosion',     icon: '!' },
  { id: 'props',     label: 'Bodeneigenschaften',        icon: 'pH' },
  { id: 'water',     label: 'Wasserhaushalt & Klima',    icon: 'H₂O' },
  { id: 'agri',      label: 'Landwirtschaft & Nutzung',  icon: 'A' },
  { id: 'context',   label: 'Kontext & Referenz',        icon: '#' }
];

/* helper: SoilGrids-Layer (ISRIC, global, 250 m) */
function soilgrids(map, layer, opts) {
  return Object.assign({
    type: 'wms',
    scope: 'welt',
    url: `${ENDPOINTS.isric}?map=/map/${map}.map`,
    params: { layers: layer, styles: '', version: '1.1.1', format: 'image/png' },
    legend: `${ENDPOINTS.isric}?map=/map/${map}.map&service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${layer}&format=image/png`,
    attribution: 'ISRIC — World Soil Information, SoilGrids 2.0 (CC-BY 4.0)',
    queryable: true,
    meta: {
      quelle: 'ISRIC – World Soil Information · SoilGrids 2.0',
      aufloesung: '250 m',
      stand: '2020 (v2.0)',
      lizenz: 'CC BY 4.0',
      link: 'https://soilgrids.org'
    }
  }, opts);
}

/* helper: BGR-Layer (Deutschland)
   Alle BGR-Bodendienste haben MinScaleDenominator 94.494 — ab Zoom 13 liefern
   sie leere Kacheln. maxNativeZoom 12 lässt die Karte die Zoom-12-Kachel
   hochskalieren, statt ins Nichts zu laufen. */
function bgr(service, layerId, opts) {
  return Object.assign({
    type: 'wms',
    scope: 'de',
    maxNativeZoom: 12,
    url: `${ENDPOINTS.bgr}${service}/`,
    params: { layers: String(layerId), styles: '', version: '1.1.1', format: 'image/png' },
    legend: `${ENDPOINTS.bgr}${service}/?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${layerId}&format=image/png`,
    attribution: '&copy; BGR, Hannover',
    queryable: true,
    meta: {
      quelle: 'Bundesanstalt für Geowissenschaften und Rohstoffe (BGR)',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/DE/Themen/Boden/boden_node.html'
    }
  }, opts);
}

/* helper: Thünen-Layer */
function thuenen(layer, style, opts) {
  return Object.assign({
    type: 'wms',
    scope: 'de',
    url: ENDPOINTS.thuenen,
    params: { layers: layer, styles: style || '', version: '1.1.1', format: 'image/png' },
    legend: `${ENDPOINTS.thuenenOws}?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image/png&layer=${encodeURIComponent(layer)}${style ? '&style=' + encodeURIComponent(style) : ''}`,
    attribution: '&copy; Thünen-Institut · Thünen-Atlas',
    queryable: true,
    meta: {
      quelle: 'Thünen-Institut · Thünen-Atlas',
      lizenz: 'i. d. R. CC BY 4.0 – Metadaten je Datensatz prüfen',
      link: 'https://atlas.thuenen.de/'
    }
  }, opts);
}

/* ---------------------------------- Der Katalog ---------------------------------- */
const LAYERS = [

  /* ============================ BODENKOHLENSTOFF ============================ */
  soilgrids('ocs', 'ocs_0-30cm_mean', {
    id: 'sg-ocs',
    group: 'carbon',
    name: 'Kohlenstoffvorrat 0–30 cm',
    unit: 't C/ha',
    short: 'Weltweiter Vorrat an organischem Bodenkohlenstoff im Oberboden — die zentrale Kennzahl für Bodenfruchtbarkeit und Klimawirkung.',
    highlight: true,
    defaultOn: true
  }),
  soilgrids('soc', 'soc_0-5cm_mean', {
    id: 'sg-soc',
    group: 'carbon',
    name: 'Humusgehalt (C org.) 0–5 cm',
    unit: 'dg/kg',
    short: 'Gehalt an organischem Kohlenstoff in der obersten Bodenschicht — reagiert am schnellsten auf Bewirtschaftung.'
  }),
  thuenen('geonode:bze_lw_standorte_verschleiert', 'geonode:bze_lw_grundwasser', {
    id: 'ti-bze-soc',
    group: 'carbon',
    name: 'BZE-LW: C-Vorrat je Standort',
    unit: 'Mg C/ha',
    short: '3.104 Bodenprofile der ersten Bodenzustandserhebung Landwirtschaft (2011–2018), 8×8-km-Raster, Vorrat an organischem Kohlenstoff. Referenzdatensatz für deutsche Ackerböden.',
    highlight: true,
    defaultOpacity: 0.9,
    meta: {
      quelle: 'Thünen-Institut für Agrarklimaschutz · BZE-LW (2011–2018)',
      aufloesung: '8 × 8 km Raster, 3.104 Standorte (Koordinaten verschleiert)',
      stand: 'Erhebung 2011–2018, Kerndatensatz veröffentlicht',
      lizenz: 'CC BY 4.0 (OpenAgrar)',
      link: 'https://www.thuenen.de/de/fachinstitute/agrarklimaschutz/projekte/bodenzustandserhebung-landwirtschaft-bze-lw'
    }
  }),
  thuenen('geonode:waldatlas_bze_v_bze_c_vorrat1', '', {
    id: 'ti-wald-c',
    group: 'carbon',
    name: 'Waldboden: Kohlenstoffvorrat',
    unit: 't C/ha',
    short: 'Kohlenstoff in Humusauflage und Mineralboden deutscher Wälder aus der Bodenzustandserhebung Wald (BZE Wald).',
    meta: {
      quelle: 'Thünen-Institut für Waldökosysteme · BZE Wald / Waldatlas',
      stand: 'BZE Wald II',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/atlanten/waldatlas'
    }
  }),
  bgr('bodeneigenschaften', 1, {
    id: 'bgr-humus',
    group: 'carbon',
    name: 'Organische Substanz im Oberboden',
    short: 'Humusgehalt der Oberböden Deutschlands aus über 9.000 qualitätsgeprüften Bodenprofilen, differenziert nach Landnutzung. Die bundesweite Ergänzung zu den BZE-Punktdaten.',
    highlight: true,
    meta: {
      quelle: 'BGR · Bodeneigenschaften (aus BÜK1000N, >9.000 Bodenprofile, Landnutzung)',
      aufloesung: '1:1.000.000 (250 m)',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/DE/Themen/Boden/Bilder/Bod_Themenkarten_uebersicht_g.html'
    }
  }),
  thuenen('geonode:ti_kulisse_kat_final_v10', 'geonode:Moorbodenkulisse', {
    id: 'ti-moor',
    group: 'carbon',
    name: 'Moorbodenkulisse Deutschland',
    short: 'Bundesweite Kulisse organischer Böden. 1,93 Mio. ha, davon ~92 % entwässert — der größte einzelne Kohlenstoffspeicher und zugleich Emissionshotspot.',
    highlight: true,
    meta: {
      quelle: 'Thünen-Institut · Aktualisierte Kulisse organischer Böden in Deutschland',
      aufloesung: 'Vektor, aus Bodenkarten der Länder harmonisiert',
      stand: '2020er Aktualisierung',
      lizenz: 'CC BY 4.0',
      link: 'https://www.thuenen.de/de/newsroom/detail/neue-uebersicht-zu-moorboeden-verfuegbar'
    },
    styleOptions: [
      { value: 'geonode:Moorbodenkulisse', label: 'Moorbodenkulisse' },
      { value: 'geonode:ti_kulisse_final_torfmaechigkeit', label: 'Torfmächtigkeit' },
      { value: 'geonode:ti_kulisse_final_genese', label: 'Genese' },
      { value: 'geonode:ti_kulisse_final_abmoorigkeit', label: 'Abmoorigkeit' },
      { value: 'geonode:ti_kulisse_final_tiefumbruch', label: 'Tiefumbruch' },
      { value: 'geonode:ti_kulisse_final_unterlagerndes_substrat', label: 'Unterlagerndes Substrat' }
    ]
  }),

  /* ============================ DEGRADATION & EROSION ============================ */
  bgr('bodengefaehrdungen', 5, {
    id: 'bgr-wasser',
    group: 'degrad',
    name: 'Bodenabtrag durch Wasser',
    unit: 't/(ha·a)',
    short: 'Potenzieller Ackerbodenabtrag nach ABAG (deutsche Fassung der USLE) aus Boden-, Relief- und Klimafaktoren. Die Kernkarte der Wassererosion in Deutschland.',
    highlight: true,
    defaultOn: true,
    meta: {
      quelle: 'BGR · Potentielle Erosionsgefährdung der Ackerböden durch Wasser 1:1.000.000',
      aufloesung: '1:1.000.000 (250-m-Raster)',
      modell: 'ABAG / RUSLE-Ansatz',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/DE/Themen/Boden/Ressourcenbewertung/Bodenerosion/Wasser/wasser_node.html'
    }
  }),
  bgr('pegwind1000', 3, {
    id: 'bgr-wind',
    group: 'degrad',
    name: 'Winderosionsgefährdung',
    short: 'Potenzielle Winderosionsgefährdung der Ackerflächen nach DIN 19706, aus Bodenart und mittlerer Windgeschwindigkeit.',
    meta: {
      quelle: 'BGR · PEGWIND1000, Verfahren nach DIN 19706',
      aufloesung: '1:1.000.000',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/DE/Themen/Boden/Ressourcenbewertung/Bodenerosion/Wind/wind_node.html'
    }
  }),
  bgr('pegwind1000', 1, {
    id: 'bgr-wind-erod',
    group: 'degrad',
    name: 'Erodierbarkeit durch Wind',
    short: 'Reine Bodendisposition gegenüber Winderosion, ohne Klimafaktor — zeigt die sandigen Risikoräume Nordwestdeutschlands.'
  }),
  bgr('bodengefaehrdungen', 3, {
    id: 'bgr-r',
    group: 'degrad',
    name: 'R-Faktor: Erosivität Niederschlag',
    unit: 'kJ/m² · mm/h',
    short: 'Erosive Kraft der Niederschläge. Steigt mit der Häufigkeit von Starkregen — der Klimawandel-Treiber der Erosionsgleichung.'
  }),
  bgr('bodengefaehrdungen', 4, {
    id: 'bgr-k',
    group: 'degrad',
    name: 'K-Faktor: Erodierbarkeit',
    short: 'Erodierbarkeit der Ackerböden aus Textur, Humus und Gefüge — die bodenseitige Anfälligkeit.'
  }),
  bgr('bodengefaehrdungen', 2, {
    id: 'bgr-s',
    group: 'degrad',
    name: 'S-Faktor: Hangneigung',
    short: 'Hangneigungsfaktor der ABAG. Zusammen mit R und K erklärt er den Großteil der räumlichen Muster.'
  }),
  thuenen('geonode:Anbauflaechen_Mit_Faktor_C0', '', {
    id: 'ti-cfaktor',
    group: 'degrad',
    name: 'C-Faktor der Anbauflächen (Tellow)',
    local: 'Mustergut Tellow, MV',
    bounds: TELLOW,
    short: 'Bedeckungs- und Bearbeitungsfaktor der ABAG aus realen Anbaudaten — der einzige Erosionsfaktor, den Landwirtschaft direkt steuert. Liegt nur für den Thünen-Demonstrationsbetrieb Tellow vor, nicht bundesweit.',
    meta: {
      quelle: 'Thünen-Institut · ABAG-Eingangsdaten, Mustergut Tellow',
      aufloesung: 'schlagscharf, ca. 6 × 7 km Untersuchungsgebiet',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/'
    }
  }),
  {
    id: 'gibs-ndvi',
    group: 'degrad',
    scope: 'welt',
    type: 'wmts',
    name: 'Vegetationsindex NDVI (monatlich)',
    short: 'MODIS-Vegetationsindex als Proxy für Landproduktivität — die Basis von SDG-Indikator 15.3.1 „Anteil degradierter Landfläche".',
    url: `${ENDPOINTS.gibs}MODIS_Terra_L3_NDVI_Monthly/default/{time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    maxNativeZoom: 6,
    time: { values: [], default: '2024-07-01', format: 'month', from: 2001, to: 2025 },
    attribution: 'NASA EOSDIS GIBS / MODIS Terra',
    legend: { ramp: ['#a50026', '#d73027', '#fdae61', '#ffffbf', '#a6d96a', '#1a9850', '#006837'], labels: ['-0,2', 'NDVI', '1,0'] },
    meta: {
      quelle: 'NASA EOSDIS GIBS · MODIS/Terra L3 NDVI Monthly',
      aufloesung: '~1 km, monatlich seit 2000',
      lizenz: 'gemeinfrei (NASA)',
      link: 'https://nasa-gibs.github.io/gibs-api-docs/'
    }
  },
  {
    id: 'gibs-landcover',
    group: 'degrad',
    scope: 'welt',
    type: 'wmts',
    name: 'Landbedeckung IGBP (jährlich)',
    short: 'MODIS-Landbedeckungsklassen. Landbedeckungswechsel ist der zweite Teilindikator von SDG 15.3.1.',
    url: `${ENDPOINTS.gibs}MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual/default/{time}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png`,
    maxNativeZoom: 7,
    time: { default: '2023-01-01', format: 'year', from: 2001, to: 2024 },
    attribution: 'NASA EOSDIS GIBS / MODIS',
    meta: {
      quelle: 'NASA EOSDIS GIBS · MODIS Combined IGBP Land Cover',
      aufloesung: '500 m, jährlich 2001–2024',
      lizenz: 'gemeinfrei (NASA)',
      link: 'https://nasa-gibs.github.io/gibs-api-docs/'
    }
  },

  /* ============================ BODENEIGENSCHAFTEN ============================ */
  soilgrids('phh2o', 'phh2o_0-5cm_mean', {
    id: 'sg-ph',
    group: 'props',
    name: 'Boden-pH (H₂O) 0–5 cm',
    unit: 'pH ×10',
    short: 'Bodenreaktion weltweit. Versauerung ist eine der fünf von der FAO gezählten Degradationsformen.'
  }),
  thuenen('geonode:pH_map_0_30', '', {
    id: 'ti-ph-030',
    group: 'props',
    name: 'Boden-pH 0–30 cm (DE)',
    short: 'Flächendeckende pH-Karte für Deutschland aus BZE-LW-Daten, Oberboden.',
    meta: {
      quelle: 'Thünen-Institut · pH-Karte aus BZE-LW',
      aufloesung: 'Raster, Deutschland',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/maps/212/metadata_detail'
    }
  }),
  thuenen('geonode:pH_map_30_100', '', {
    id: 'ti-ph-30100',
    group: 'props',
    name: 'Boden-pH 30–100 cm (DE)',
    short: 'Unterboden-pH — relevant für Durchwurzelbarkeit und Nährstoffverfügbarkeit.'
  }),
  soilgrids('clay', 'clay_0-5cm_mean', {
    id: 'sg-clay', group: 'props', name: 'Tongehalt 0–5 cm', unit: 'g/kg',
    short: 'Tonanteil steuert Wasserspeicherung, Nährstoffbindung und Verdichtungsempfindlichkeit.'
  }),
  soilgrids('sand', 'sand_0-5cm_mean', {
    id: 'sg-sand', group: 'props', name: 'Sandgehalt 0–5 cm', unit: 'g/kg',
    short: 'Hoher Sandanteil = geringe Wasserhaltekapazität und hohe Winderosionsanfälligkeit.'
  }),
  soilgrids('nitrogen', 'nitrogen_0-5cm_mean', {
    id: 'sg-n', group: 'props', name: 'Gesamtstickstoff 0–5 cm', unit: 'cg/kg',
    short: 'Stickstoffvorrat des Oberbodens — eng an den Humusgehalt gekoppelt (C/N-Verhältnis).'
  }),
  soilgrids('bdod', 'bdod_0-5cm_mean', {
    id: 'sg-bd', group: 'props', name: 'Lagerungsdichte 0–5 cm', unit: 'cg/cm³',
    short: 'Indikator für Bodenverdichtung — eine der am schwersten reversiblen Degradationsformen.'
  }),
  soilgrids('cec', 'cec_0-5cm_mean', {
    id: 'sg-cec', group: 'props', name: 'Kationenaustauschkapazität', unit: 'mmol(c)/kg',
    short: 'Nährstoffhaltevermögen des Bodens — direkter Fruchtbarkeitsindikator.'
  }),
  soilgrids('wrb', 'MostProbable', {
    id: 'sg-wrb', group: 'props', name: 'Bodentypen (WRB, wahrsch. Klasse)',
    short: 'Wahrscheinlichste Bodengruppe nach World Reference Base — die globale Bodensystematik.'
  }),
  bgr('bodeneigenschaften', 0, {
    id: 'bgr-gruendigkeit',
    group: 'props',
    name: 'Physiologische Gründigkeit',
    unit: 'dm',
    short: 'Tiefe, die Pflanzenwurzeln tatsächlich erschließen können. Begrenzt Wasser- und Nährstoffvorrat unabhängig davon, wie gut der Oberboden ist.'
  }),
  bgr('bodenwasserhaushalt', 6, {
    id: 'bgr-luftkapazitaet',
    group: 'props',
    name: 'Luftkapazität des Wurzelraums',
    unit: 'Vol.-%',
    short: 'Anteil grober Poren, die nach Regen wieder mit Luft gefüllt sind. Geringe Werte zeigen verdichtungsgefährdete und schlecht durchlüftete Standorte.'
  }),
  bgr('bodenwasserhaushalt', 8, {
    id: 'bgr-wurzeltiefe',
    group: 'props',
    name: 'Effektive Durchwurzelungstiefe',
    unit: 'dm',
    short: 'Bodentiefe, aus der die Vegetation Wasser aufnimmt — Bezugsgröße für nutzbare Feldkapazität und Trockenheitstoleranz.'
  }),
  bgr('nfkwe1000', 0, {
    id: 'bgr-nfk',
    group: 'water',
    name: 'Nutzbare Feldkapazität (nFKWe)',
    unit: 'mm',
    short: 'Pflanzenverfügbares Wasser im effektiven Wurzelraum — bestimmt, wie lange ein Standort Trockenphasen puffert.',
    highlight: true,
    meta: {
      quelle: 'BGR · NFKWe1000',
      aufloesung: '1:1.000.000 (250 m)',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/'
    }
  }),
  bgr('boart1000ob', 0, {
    id: 'bgr-boart', group: 'props', name: 'Bodenarten der Oberböden',
    short: 'Bodenartengruppen des Oberbodens für ganz Deutschland (1:1 Mio.).'
  }),
  bgr('buek1000de', 0, {
    id: 'bgr-buek1000', group: 'props', name: 'Bodenübersichtskarte BÜK1000',
    short: 'Die bundesweite Bodenübersichtskarte 1:1.000.000 — Leitbodengesellschaften.'
  }),
  bgr('bgl5000', 0, {
    id: 'bgr-bgl', group: 'props', name: 'Bodengroßlandschaften',
    short: 'Naturräumliche Gliederung der Böden Deutschlands — guter Einstieg für Regionalvergleiche.'
  }),

  /* ============================ WASSERHAUSHALT & KLIMA ============================ */
  bgr('bodenwasserhaushalt', 1, {
    id: 'bgr-wasser-sommer',
    group: 'water',
    name: 'Pflanzenverfügbares Wasser im Sommer',
    unit: 'mm',
    short: 'Wasservorrat, den der Boden im Sommerhalbjahr für die Pflanzen bereithält. Die direkteste Karte der Trockenheitsanfälligkeit landwirtschaftlicher Standorte.',
    highlight: true
  }),
  bgr('bodenwasserhaushalt', 5, {
    id: 'bgr-sickerwasser',
    group: 'water',
    name: 'Mittlere Sickerwasserrate',
    unit: 'mm/a',
    short: 'Wassermenge, die jährlich unter den Wurzelraum versickert — der Transportweg, über den Nitrat ins Grundwasser gelangt.',
    highlight: true
  }),
  bgr('bodenwasserhaushalt', 4, {
    id: 'bgr-oberflaechenabfluss',
    group: 'degrad',
    name: 'Oberflächenabfluss auf Ackerflächen',
    unit: 'mm/a',
    short: 'Mittlerer jährlicher Abfluss über die Bodenoberfläche. Der Mechanismus hinter Wassererosion, Nährstoffaustrag und Schlammlawinen nach Starkregen.'
  }),
  bgr('bodenwasserhaushalt', 3, {
    id: 'bgr-grundwasser',
    group: 'water',
    name: 'Mittlerer Grundwassertiefstand',
    short: 'Tiefe des Grundwassers unter Geländeoberfläche — entscheidend für Moorböden, Feuchtgebiete und kapillaren Wassernachschub.'
  }),
  {
    id: 'gibs-lst',
    group: 'water',
    scope: 'welt',
    type: 'wmts',
    name: 'Landoberflächentemperatur (monatlich)',
    unit: '°C',
    short: 'MODIS-Tagestemperatur der Landoberfläche, Monatsmittel seit 2000. Zeigt Hitzebelastung und Verdunstungsdruck — beides treibt Bodendegradation in Trockengebieten.',
    url: `${ENDPOINTS.gibs}MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    maxNativeZoom: 5,
    time: { default: '2024-07-01', format: 'month', from: 2001, to: 2025 },
    attribution: 'NASA EOSDIS GIBS / MODIS Terra',
    meta: {
      quelle: 'NASA EOSDIS GIBS · MODIS/Terra L3 Land Surface Temperature Monthly',
      aufloesung: '~5 km, monatlich seit März 2000',
      lizenz: 'gemeinfrei (NASA)',
      link: 'https://nasa-gibs.github.io/gibs-api-docs/'
    }
  },
  {
    id: 'gibs-smap',
    group: 'water',
    scope: 'welt',
    type: 'wmts',
    name: 'Bodenfeuchte im Wurzelraum',
    short: 'SMAP-Modelldaten zur Wassersättigung des Wurzelraums (0–100 cm). Die einzige global tagesaktuelle Bodenfeuchtegröße — Frühindikator für Dürre.',
    highlight: true,
    url: `${ENDPOINTS.gibs}SMAP_L4_Analyzed_Root_Zone_Soil_Moisture/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    maxNativeZoom: 5,
    time: { default: '2024-07-01', format: 'month', from: 2016, to: 2025 },
    attribution: 'NASA EOSDIS GIBS / SMAP L4',
    meta: {
      quelle: 'NASA EOSDIS GIBS · SMAP L4 Analyzed Root Zone Soil Moisture',
      aufloesung: '9 km, täglich seit 2015',
      lizenz: 'gemeinfrei (NASA)',
      link: 'https://nasa-gibs.github.io/gibs-api-docs/'
    }
  },

  /* ============================ LANDWIRTSCHAFT ============================ */
  bgr('sqr1000', 32, {
    id: 'bgr-sqr',
    group: 'agri',
    name: 'Ackerbauliches Ertragspotenzial (SQR)',
    short: 'Soil Quality Rating der BGR: standortbezogenes Ertragspotenzial aus Bodeneigenschaften und Klima. Die beste bundesweite Karte „guter Böden".',
    highlight: true,
    meta: {
      quelle: 'BGR · SQR1000 – Ackerbauliches Ertragspotential 1:1.000.000',
      aufloesung: '1:1.000.000 (250 m)',
      lizenz: 'Nutzung mit Quellenangabe (BGR)',
      link: 'https://www.bgr.bund.de/DE/Themen/Boden/Ressourcenbewertung/Ertragspotential/ertragspotential_node.html'
    }
  }),
  thuenen('geonode:Anbauflaechen_2011_20210', 'geonode:Anbauflaechen_2021', {
    id: 'ti-anbau',
    group: 'agri',
    name: 'Anbauflächen nach Kultur (Tellow)',
    local: 'Mustergut Tellow, MV',
    bounds: TELLOW,
    short: 'Schlagscharfe Anbaukarte mit Jahreswechsel 2011–2021. Achtung: nur für den Thünen-Demonstrationsbetrieb Tellow verfügbar — bundesweite Anbaudaten liegen im Atlas nicht als Kartendienst vor.',
    styleOptions: Array.from({ length: 11 }, (_, i) => ({
      value: `geonode:Anbauflaechen_${2011 + i}`,
      label: `Anbaujahr ${2011 + i}`
    })),
    meta: {
      quelle: 'Thünen-Institut · Anbauflächenkartierung Mustergut Tellow 2011–2021',
      aufloesung: 'schlagscharf, ca. 6 × 7 km Untersuchungsgebiet',
      stand: '2011–2021',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/atlanten/fernerkundungsatlas'
    }
  }),
  thuenen('geonode:Anbauflaechen_2011_20210', 'geonode:Anzahl_der_Fruchtwechsel_2011-2021', {
    id: 'ti-fruchtwechsel',
    group: 'agri',
    name: 'Anzahl Fruchtwechsel 2011–2021 (Tellow)',
    local: 'Mustergut Tellow, MV',
    bounds: TELLOW,
    short: 'Wie oft die Kultur auf einem Schlag über 11 Jahre wechselte — Indikator für Fruchtfolgevielfalt und damit Humus- und Erosionsschutz. Ebenfalls nur für Tellow.',
    meta: {
      quelle: 'Thünen-Institut · Anbauflächenkartierung Mustergut Tellow',
      aufloesung: 'schlagscharf, Zeitreihe 2011–2021',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/atlanten/fernerkundungsatlas'
    }
  }),
  thuenen('geonode:levl_2016_lau2', 'geonode:tierkonzentration___9514b570-8ff3-11ec-ba10-1f525c74f53d', {
    id: 'ti-tiere',
    group: 'agri',
    name: 'Tierkonzentration (Gemeinde)',
    unit: 'GV/ha LF',
    short: 'Viehbesatz je Gemeinde. Hohe Konzentration = hoher organischer Düngeranfall, aber auch Nährstoffüberschüsse und Ammoniakemissionen.',
    meta: {
      quelle: 'Thünen-Institut · Agraratlas (Agrarstrukturerhebung, Gemeindeebene)',
      stand: '2016',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/atlanten/agraratlas'
    }
  }),
  thuenen('geonode:levl_2020_lau2_v2022', 'geonode:lw_2020', {
    id: 'ti-lf',
    group: 'agri',
    name: 'Landwirtschaftliche Nutzfläche',
    unit: '% der Gemeindefläche',
    short: 'Anteil der landwirtschaftlich genutzten Fläche je Gemeinde, Stand 2020.',
    meta: {
      quelle: 'Thünen-Institut · Agraratlas',
      stand: '2020',
      lizenz: 'CC BY 4.0',
      link: 'https://atlas.thuenen.de/atlanten/agraratlas'
    }
  }),
  thuenen('geonode:ABAG_Landnutzung', '', {
    id: 'ti-abag-nutzung',
    group: 'agri',
    name: 'Landnutzung für die ABAG (Tellow)',
    local: 'Mustergut Tellow, MV',
    bounds: TELLOW,
    short: 'Nutzungsdifferenzierung als Eingangsgröße der Erosionsmodellierung — Untersuchungsgebiet Tellow.'
  }),

  /* ============================ KONTEXT ============================ */
  {
    id: 'eea-clc',
    group: 'context',
    scope: 'welt',
    type: 'wms',
    name: 'CORINE Land Cover 2018 (EU)',
    short: 'Europäische Landbedeckung in 44 Klassen — Referenzrahmen für Flächenverbrauch und Nutzungswandel. Der Dienst liefert die Rasterfassung in kleinen und die Vektorfassung in großen Maßstäben; beide sind gemeinsam eingebunden, damit über alle Zoomstufen etwas zu sehen ist.',
    url: ENDPOINTS.eea,
    // 12 = Raster (ab Maßstab 1:236.235 und kleiner), 13 = Vektor (darunter).
    // Layer 1–11 sind französische Überseegebiete, nicht Europa.
    params: { layers: '12,13', styles: '', version: '1.1.1', format: 'image/png' },
    legend: `${ENDPOINTS.eea}?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=12&format=image/png`,
    attribution: '&copy; European Environment Agency, Copernicus',
    queryable: true,
    meta: {
      quelle: 'European Environment Agency · CORINE Land Cover 2018',
      aufloesung: '100 m / 25 ha Mindestkartiereinheit',
      lizenz: 'Copernicus, frei nutzbar',
      link: 'https://land.copernicus.eu/pan-european/corine-land-cover'
    }
  },
  {
    id: 'bkg-vg250',
    group: 'context',
    scope: 'de',
    type: 'wms',
    name: 'Verwaltungsgrenzen VG250',
    short: 'Bundes-, Landes- und Kreisgrenzen als Orientierungsrahmen.',
    url: 'https://sgx.geodatenzentrum.de/wms_vg250',
    params: { layers: 'vg250_krs', styles: '', version: '1.1.1', format: 'image/png' },
    attribution: '&copy; GeoBasis-DE / BKG (dl-de/by-2-0)',
    queryable: false,
    meta: {
      quelle: 'Bundesamt für Kartographie und Geodäsie (BKG)',
      aufloesung: '1:250.000',
      lizenz: 'dl-de/by-2-0',
      link: 'https://gdz.bkg.bund.de/'
    }
  }
];

/* ---------------------------------- Kennzahlen ---------------------------------- */
const KPIS = {
  welt: [
    {
      value: '33', unit: '%', label: 'der Böden weltweit degradiert',
      note: 'Erosion, Versalzung, Verdichtung, Versauerung, Kontamination',
      source: 'FAO · Status of the World’s Soil Resources',
      status: 'critical'
    },
    {
      value: '100', unit: 'Mio ha/a', label: 'neu degradierte Fläche pro Jahr',
      note: 'entspricht rund vier Fußballfeldern pro Sekunde',
      source: 'UNCCD · Global Land Outlook 2 (2022)',
      status: 'serious'
    },
    {
      value: '35,9', unit: 'Pg/a', label: 'globaler Bodenabtrag durch Wasser',
      note: '+2,5 % gegenüber 2001, überwiegend durch Landnutzungswandel',
      source: 'Borrelli et al. · GloSEM (JRC/ESDAC)',
      status: 'serious'
    },
    {
      value: '20–40', unit: '%', label: 'der Landfläche degradiert',
      note: 'betrifft rund die Hälfte der Menschheit',
      source: 'UNCCD · Global Land Outlook 2',
      status: 'warning'
    }
  ],
  de: [
    {
      value: '61', unit: 't C/ha', label: 'C-Vorrat Ackerböden 0–30 cm',
      note: '31 % weniger als unter Grünland (88 t C/ha)',
      source: 'Thünen-Institut · BZE-LW',
      status: 'warning'
    },
    {
      value: '1,93', unit: 'Mio ha', label: 'organische Böden (Moorböden)',
      note: 'rund 92 % davon entwässert',
      source: 'Thünen-Institut · Moorbodenkulisse',
      status: 'serious'
    },
    {
      value: '53', unit: 'Mt CO₂e', label: 'Emissionen entwässerter Moore',
      note: '≈ 7 % der deutschen Gesamtemissionen auf ~5 % der Fläche',
      source: 'Thünen-Institut · Moorbodenmonitoring',
      status: 'critical'
    },
    {
      value: '50', unit: 'ha/Tag', label: 'Zuwachs Siedlungs- & Verkehrsfläche',
      note: 'Ziel der Nachhaltigkeitsstrategie: < 30 ha/Tag bis 2030',
      source: 'Destatis · Flächenerhebung 2021–2024',
      status: 'warning'
    }
  ]
};

/* Balkendiagramme (jeweils eine Datenreihe → keine Legende, Direktbeschriftung) */
const CHARTS = {
  de: {
    title: 'Organischer Kohlenstoff 0–30 cm, Mineralböden',
    unit: 't C/ha',
    source: 'Thünen-Institut, Bodenzustandserhebung Landwirtschaft (3.104 Standorte)',
    max: 100,
    data: [
      { label: 'Grünland', value: 88 },
      { label: 'Acker', value: 61 }
    ]
  },
  welt: {
    title: 'Anteil degradierter Böden nach Schätzquelle',
    unit: '% der Fläche',
    source: 'FAO SWSR · UNCCD Global Land Outlook 2',
    max: 100,
    data: [
      { label: 'FAO (Böden)', value: 33 },
      { label: 'UNCCD (unten)', value: 20 },
      { label: 'UNCCD (oben)', value: 40 }
    ]
  }
};

const VIEWS = {
  welt: { center: [20, 10], zoom: 3 },
  de: { center: [51.1, 10.4], zoom: 6 }
};
