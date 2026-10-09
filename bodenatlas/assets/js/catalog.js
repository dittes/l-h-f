/* ------------------------------------------------------------------
   BODENATLAS v2 · Datenkatalog
   Jeder Eintrag wurde gegen den Live-Dienst geprüft (GetCapabilities,
   GetMap in EPSG:3857, CORS-Header). Texte zweisprachig: n = Name,
   d = Kurzbeschreibung, jeweils { de, en }.

   Felder eines Layers
     type       wms | xyz | hillshade
     url        WMS-Endpunkt bzw. Kachelvorlage ({z}/{x}/{y}, optional {time})
     layers     WMS-Layername(n)          styles  WMS-Stil
     variants   Auswahl, die layers/styles/tiles austauscht (z. B. Tiefenstufe)
     time       { format: day|month|year, from, to, def, lag }  Zeitachse
     minzoom    darunter liefert der Dienst nichts → Ebene ausgeblendet + Hinweis
     maxNative  darüber liefert der Dienst nichts → letzte Stufe hochskaliert
     bounds     [[süd, west], [nord, ost]]  Datengebiet (regionale Dienste)
     region     { de, en }  Anzeige der Abdeckung, wenn nicht global/bundesweit
     info       Format der Punktabfrage: geojson | text | html | none
   ------------------------------------------------------------------ */

const EP = {
  isric: 'https://maps.isric.org/mapserv',
  bgr: 'https://services.bgr.de/wms/boden/',
  thuenen: 'https://atlas.thuenen.de/geoserver/wms',
  gibs: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/',
  eea: 'https://image.discomap.eea.europa.eu/arcgis/services/',
  dwd: 'https://maps.dwd.de/geoserver/ows',
  nrw: 'https://www.wms.nrw.de/gd/bk050',
  nibis: 'https://nibis.lbeg.de/net3/public/ogc.ashx',
  bylpis: 'https://gdiserv.bayern.de/srv66381/services/invekos_lpis-wms',
  bkg: 'https://sgx.geodatenzentrum.de/'
};

/* Datengebiete der Länderdienste */
const AREA = {
  nrw: [[50.32, 5.86], [52.53, 9.46]],
  ni: [[51.29, 6.65], [53.9, 11.6]],
  by: [[47.27, 8.97], [50.56, 13.84]],
  bb: [[51.35, 11.26], [53.56, 14.77]],
  th: [[50.2, 9.87], [51.65, 12.66]],
  he: [[49.39, 7.77], [51.66, 10.24]],
  bw: [[47.53, 7.5], [49.8, 10.5]],
  sn: [[50.17, 11.87], [51.69, 15.04]],
  tellow: [[53.75, 12.41], [53.89, 12.57]],
  eu: [[34, -25], [72, 45]]
};

/* ---------------------------------- Basiskarten ----------------------------------
   Alle ohne API-Schlüssel nutzbar.
   vector: fertiger MapLibre-Stil (Beschriftung liegt dann ÜBER den Fachebenen)
   raster: Kachelvorlage, wird zu einem Stil zusammengesetzt                        */
const BASEMAPS = [
  {
    id: 'ofm-dark', kind: 'vector', dark: true,
    label: { de: 'Dunkel (OpenFreeMap)', en: 'Dark (OpenFreeMap)' },
    style: 'https://tiles.openfreemap.org/styles/dark',
    note: 'OpenFreeMap · OpenMapTiles · © OpenStreetMap — kein Schlüssel, keine Limits'
  },
  {
    id: 'ofm-liberty', kind: 'vector',
    label: { de: 'Hell (OpenFreeMap)', en: 'Light (OpenFreeMap)' },
    style: 'https://tiles.openfreemap.org/styles/liberty',
    note: 'OpenFreeMap · © OpenStreetMap'
  },
  {
    id: 'ofm-positron', kind: 'vector',
    label: { de: 'Grau (OpenFreeMap)', en: 'Grey (OpenFreeMap)' },
    style: 'https://tiles.openfreemap.org/styles/positron',
    note: 'OpenFreeMap · © OpenStreetMap'
  },
  {
    id: 'basemapde', kind: 'vector', scope: 'de',
    label: { de: 'basemap.de (BKG)', en: 'basemap.de (BKG)' },
    style: 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_col.json',
    note: '© GeoBasis-DE / BKG (dl-de/by-2-0)'
  },
  {
    id: 'esri-sat', kind: 'raster', dark: true,
    label: { de: 'Satellit (Esri)', en: 'Satellite (Esri)' },
    tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    maxzoom: 19,
    attribution: 'Esri, Maxar, Earthstar Geographics'
  },
  {
    id: 's2-2023', kind: 'raster', dark: true,
    label: { de: 'Sentinel-2 wolkenfrei 2023', en: 'Sentinel-2 cloudless 2023' },
    tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg'],
    maxzoom: 15,
    attribution: 'Sentinel-2 cloudless 2023 by EOX IT Services GmbH (CC BY-NC-SA 4.0), Copernicus Sentinel data 2023'
  },
  {
    id: 'osm', kind: 'raster',
    label: { de: 'OpenStreetMap', en: 'OpenStreetMap' },
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    maxzoom: 19,
    attribution: '© OpenStreetMap-Mitwirkende'
  }
];

/* Vektorstil, aus dem die Beschriftung für Rasterbasiskarten stammt */
const LABEL_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

/* Höhenmodell für Schummerung und 3D-Gelände (AWS Open Data, Terrarium-Kodierung) */
const DEM = {
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium', tileSize: 256, maxzoom: 14,
  attribution: 'Terrain Tiles: Mapzen/AWS Open Data (SRTM, GMTED, ETOPO1, EU-DEM u. a.)'
};

/* ---------------------------------- Gruppen ---------------------------------- */
const GROUPS = [
  { id: 'carbon',  icon: 'C',   n: { de: 'Bodenkohlenstoff & Humus', en: 'Soil carbon & humus' } },
  { id: 'degrad',  icon: '!',   n: { de: 'Degradation & Erosion', en: 'Degradation & erosion' } },
  { id: 'props',   icon: 'pH',  n: { de: 'Bodeneigenschaften', en: 'Soil properties' } },
  { id: 'fert',    icon: 'Ø',   n: { de: 'Bodengüte & Ertrag', en: 'Soil quality & yield' } },
  { id: 'water',   icon: 'H₂O', n: { de: 'Wasserhaushalt & Bodenfeuchte', en: 'Water balance & soil moisture' } },
  { id: 'climate', icon: '°',   n: { de: 'Klima & Wetter', en: 'Climate & weather' } },
  { id: 'veg',     icon: 'V',   n: { de: 'Vegetation & Landbedeckung', en: 'Vegetation & land cover' } },
  { id: 'agri',    icon: 'A',   n: { de: 'Landwirtschaft, Parzellen & Emissionen', en: 'Agriculture, parcels & emissions' } },
  { id: 'cadastre', icon: '§',  n: { de: 'Kataster: Flurstücke & Bodenschätzung', en: 'Cadastre: parcels & soil valuation' } },
  { id: 'context', icon: '#',   n: { de: 'Kontext & Relief', en: 'Context & relief' } }
];

/* ---------------------------------- Hilfsfunktionen ---------------------------------- */
const SG_DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];

/* ISRIC SoilGrids 2.0, 250 m, global — Tiefenstufe als Auswahl */
function sg(prop, opts) {
  const url = `${EP.isric}?map=/map/${prop}.map`;
  const def = Object.assign({
    type: 'wms', scope: 'welt', url,
    layers: `${prop}_0-5cm_mean`,
    variantLabel: { de: 'Tiefe', en: 'Depth' },
    variants: SG_DEPTHS.map(d => ({ v: d, label: d.replace('-', '–').replace('cm', ' cm'), layers: `${prop}_${d}_mean` })),
    info: 'html',
    attribution: 'ISRIC — World Soil Information, SoilGrids 2.0 (CC BY 4.0)',
    meta: { src: 'ISRIC – World Soil Information · SoilGrids 2.0', res: '250 m', date: '2020 (v2.0)', lic: 'CC BY 4.0', link: 'https://soilgrids.org' }
  }, opts);
  def.legend = def.legend || (layer => `${url}&service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${layer}&format=image/png&styles=`);
  return def;
}

/* BGR, 1:1 Mio., Deutschland. Alle Dienste enden bei 1:94.494 → ab Zoom 13 hochskalieren */
function bgr(service, id, opts) {
  const url = `${EP.bgr}${service}/`;
  return Object.assign({
    type: 'wms', scope: 'de', url, layers: String(id), maxNative: 12, info: 'geojson',
    legend: `${url}?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${id}&format=image/png`,
    attribution: '© BGR, Hannover',
    meta: { src: 'Bundesanstalt für Geowissenschaften und Rohstoffe (BGR)', res: '1:1.000.000 (250 m)', lic: 'Nutzung mit Quellenangabe (BGR)', link: 'https://www.bgr.bund.de/DE/Themen/Boden/boden_node.html' }
  }, opts);
}

/* Thünen-Atlas (GeoServer) — thematische Darstellungen sind Stile */
function th(layer, style, opts) {
  return Object.assign({
    type: 'wms', scope: 'de', url: EP.thuenen, layers: layer, styles: style || '', info: 'geojson',
    legend: (l, s) => `https://atlas.thuenen.de/geoserver/ows?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image/png&layer=${encodeURIComponent(l)}${s ? '&style=' + encodeURIComponent(s) : ''}`,
    attribution: '© Thünen-Institut · Thünen-Atlas',
    meta: { src: 'Thünen-Institut · Thünen-Atlas', lic: 'CC BY 4.0 (je Datensatz prüfen)', link: 'https://atlas.thuenen.de/' }
  }, opts);
}

/* NASA GIBS (WMTS, EPSG:3857). tms = GoogleMapsCompatible_LevelN */
function gibs(id, level, opts) {
  const timed = !!(opts && opts.time);
  return Object.assign({
    type: 'xyz', scope: 'welt',
    url: `${EP.gibs}${id}/default/${timed ? '{time}/' : ''}GoogleMapsCompatible_Level${level}/{z}/{y}/{x}.png`,
    maxNative: level, info: 'none',
    attribution: 'NASA EOSDIS GIBS',
    meta: { src: 'NASA EOSDIS GIBS · ' + id, lic: 'gemeinfrei / public domain (NASA)', link: 'https://nasa-gibs.github.io/gibs-api-docs/' }
  }, opts);
}

/* Deutscher Wetterdienst (GeoServer) */
function dwd(layer, opts) {
  return Object.assign({
    type: 'wms', scope: 'de', url: EP.dwd, layers: layer, info: 'geojson',
    legend: `${EP.dwd}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${layer}`,
    attribution: '© Deutscher Wetterdienst',
    meta: { src: 'Deutscher Wetterdienst (DWD) · GeoServer', lic: 'GeoNutzV / CC BY 4.0', link: 'https://maps.dwd.de/' }
  }, opts);
}

/* Geologischer Dienst NRW · IS BK50 — sichtbar zwischen Zoom 11 und 15 */
function nrw(layer, opts) {
  return Object.assign({
    type: 'wms', scope: 'de', url: EP.nrw, layers: layer, info: 'text',
    minzoom: 11, maxNative: 15, bounds: AREA.nrw, region: { de: 'Nordrhein-Westfalen', en: 'North Rhine-Westphalia' },
    legend: `${EP.nrw}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${layer}`,
    attribution: '© Geologischer Dienst NRW (dl-de/by-2-0)',
    meta: { src: 'Geologischer Dienst NRW · Informationssystem Bodenkarte 1:50.000 (IS BK50)', res: '1:50.000', lic: 'dl-de/by-2-0', link: 'https://www.gd.nrw.de/pr_kd_bodenkarten.htm' }
  }, opts);
}

/* LBEG Niedersachsen · NIBIS-Kartenserver. pkg 24 = Boden, 65 = Landwirtschaft */
function nibis(pkg, id, opts) {
  const url = `${EP.nibis}?PkgId=${pkg}`;
  return Object.assign({
    type: 'wms', scope: 'de', url, layers: id, info: 'text',
    minzoom: 12, bounds: AREA.ni, region: { de: 'Niedersachsen', en: 'Lower Saxony' },
    legend: `${url}&service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${id}`,
    attribution: '© LBEG Niedersachsen, NIBIS-Kartenserver',
    meta: { src: 'Landesamt für Bergbau, Energie und Geologie (LBEG) · NIBIS-Kartenserver', lic: 'dl-de/by-2-0', link: 'https://nibis.lbeg.de/cardomap3/' }
  }, opts);
}

/* EEA / Copernicus Land Monitoring (ArcGIS ImageServer als WMS) */
function eea(service, opts) {
  const url = `${EP.eea}GioLandPublic/${service}/ImageServer/WMSServer`;
  return Object.assign({
    type: 'wms', scope: 'welt', url, layers: service, info: 'none', bounds: AREA.eu,
    region: { de: 'Europa', en: 'Europe' },
    legend: `${url}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${service}`,
    attribution: '© European Environment Agency, Copernicus Land Monitoring Service',
    meta: { src: 'EEA · Copernicus Land Monitoring Service · High Resolution Layers', lic: 'Copernicus, frei nutzbar', link: 'https://land.copernicus.eu/en/products/high-resolution-layer' }
  }, opts);
}

/* Amtliches Liegenschaftskataster (ALKIS) der Länder — nur Dienste, die laut
   Capabilities frei und ohne Veröffentlichungsvorbehalt nutzbar sind.
   Beschriftung (Flurstücksnummern, Klassenzeichen, Wertzahlen) erst ab ca. 1:2.500.
   info 'nas' = GML/NAS-Antwort mit AX_Flurstueck / AX_Bodenschaetzung. */
function alkis(key, opts) {
  return Object.assign({
    type: 'wms', scope: 'de', group: 'cadastre', minzoom: 17, maxNative: 20,
    bounds: AREA[key], info: 'none', highlight: false
  }, opts, {
    meta: Object.assign({ res: '1:1.000 (Liegenschaftskarte)', link: 'https://www.adv-online.de/AdV-Produkte/Liegenschaftskataster/' }, opts.meta)
  });
}
/* Kataster je Land: Karten-URL und Layer für Flurstücke + Bodenschätzung,
   auch für die Schlagkarte im Feldbericht */
const CADASTRE = {
  nrw: { url: 'https://www.wms.nrw.de/geobasis/wms_nw_alkis', both: 'adv_alkis_flurstuecke,adv_alkis_bodensch', query: 'adv_alkis_flurstuecke,adv_alkis_bodensch', info: 'nas', attr: '© Geobasis NRW (dl-de/zero-2-0)' },
  ni: { url: 'https://opendata.lgln.niedersachsen.de/doorman/noauth/alkis_wms', both: 'ALKIS,Bodenschaetzung', query: 'Bodenschaetzung', info: 'nas', attr: '© LGLN (CC BY 4.0)' },
  bb: { url: 'https://isk.geobasis-bb.de/ows/alkis_wms', both: 'adv_alkis_flurstuecke,adv_alkis_bodensch', query: 'adv_alkis_flurstuecke,adv_alkis_bodensch', info: 'nas', attr: '© GeoBasis-DE/LGB (dl-de/by-2-0)' },
  th: { url: 'https://www.geoproxy.geoportal-th.de/geoproxy/services/adv_alkis_wms_th', both: 'adv_alkis_flurstuecke,adv_alkis_bodensch', query: 'adv_alkis_flurstuecke,adv_alkis_bodensch', info: 'th', attr: '© GDI-Th (CC BY 4.0)' },
  by: { url: 'https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte', both: 'by_alkis_parzellarkarte_umr_gelb', attr: '© Bayerische Vermessungsverwaltung (CC BY 4.0)' },
  he: { url: 'https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-maps.ows', both: 'he_alk_t', attr: '© HVBG Hessen (frei nutzbar)' },
  bw: { url: 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ALKIS_Basis_transparent', both: 'nora:ALKIS_Basis_transparent,nora:ALKIS_Basis_Beschriftung_transparent', attr: '© LGL-BW (dl-de/by-2-0)' },
  sn: { url: 'https://geodienste.sachsen.de/wms_geosn_alkis-adv/guest', both: 'adv_alkis_flurstuecke', attr: '© GeoSN (dl-de/by-2-0)' }
};

/* Flurstücke als Geometrie (WFS, vereinfachtes ALKIS-Schema) — für das
   Erstellen von Feldern per Klick. crs: Koordinatenausgabe des Dienstes. */
const CADASTRE_WFS = {
  nrw: { url: 'https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht', type: 'ave:Flurstueck', crs: '4326' },
  bb: { url: 'https://isk.geobasis-bb.de/ows/alkis_vereinf_wfs', type: 'ave:Flurstueck', crs: '4326' },
  he: { url: 'https://www.gds.hessen.de/wfs2/aaa-suite/cgi-bin/alkis/vereinf/wfs', type: 'ave:Flurstueck', crs: '4326' },
  sn: { url: 'https://geodienste.sachsen.de/aaa/public_alkis/vereinf/wfs', type: 'ave:Flurstueck', crs: '25833' },
  bw: { url: 'https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_LGL-BW_ALKIS', type: 'nora:v_al_flurstueck', crs: 'json' }
};

/* Teile der gemeinsamen Flurstücksebene: je Land Dienst, Layer und ab welcher
   Kachelzoomstufe er zeichnet */
const CADASTRE_PARTS = [
  { key: 'nrw', layers: 'adv_alkis_flurstuecke', minzoom: 17 },
  { key: 'ni', layers: 'ALKIS', minzoom: 17 },
  { key: 'bb', layers: 'adv_alkis_flurstuecke', minzoom: 16 },
  { key: 'th', layers: 'adv_alkis_flurstuecke', minzoom: 16 },
  { key: 'by', layers: 'by_alkis_parzellarkarte_umr_gelb', minzoom: 17 },
  { key: 'he', layers: 'he_alk_t', minzoom: 16 },
  { key: 'bw', layers: 'nora:ALKIS_Basis_transparent,nora:ALKIS_Basis_Beschriftung_transparent', minzoom: 15 },
  { key: 'sn', layers: 'adv_alkis_flurstuecke', minzoom: 19 }
];

/* Heute minus n Tage als ISO-Datum — für Tageszeitreihen mit Verzug */
function daysAgo(n) {
  const d = new Date(Date.now() - n * 864e5);
  return d.toISOString().slice(0, 10);
}

/* ================================== Der Katalog ================================== */
const LAYERS = [

  /* ============================ BODENKOHLENSTOFF ============================ */
  sg('ocs', {
    id: 'sg-ocs', group: 'carbon', unit: 't C/ha', highlight: true, defaultOn: true,
    layers: 'ocs_0-30cm_mean', variants: null,
    n: { de: 'Kohlenstoffvorrat 0–30 cm', en: 'Soil organic carbon stock 0–30 cm' },
    d: { de: 'Weltweiter Vorrat an organischem Bodenkohlenstoff im Oberboden — die zentrale Kennzahl für Fruchtbarkeit und Klimawirkung.',
         en: 'Global stock of soil organic carbon in the topsoil — the key metric for fertility and climate impact.' }
  }),
  sg('soc', {
    id: 'sg-soc', group: 'carbon', unit: 'dg/kg',
    n: { de: 'Organischer Kohlenstoff (Gehalt)', en: 'Soil organic carbon content' },
    d: { de: 'Gehalt an organischem Kohlenstoff je Tiefenstufe — reagiert im Oberboden am schnellsten auf Bewirtschaftung.',
         en: 'Organic carbon content per depth — the topsoil reacts fastest to management.' }
  }),
  sg('soc', {
    id: 'sg-soc-unc', group: 'carbon', unit: '%',
    layers: 'soc_0-5cm_uncertainty',
    variants: SG_DEPTHS.map(d => ({ v: d, label: d.replace('-', '–').replace('cm', ' cm'), layers: `soc_${d}_uncertainty` })),
    n: { de: 'Unsicherheit der C-Vorhersage', en: 'Uncertainty of SOC prediction' },
    d: { de: 'Relative Breite des 90-%-Vorhersageintervalls. Zeigt, wo SoilGrids auf wenigen Profilen beruht und Felddaten besonders viel wert sind.',
         en: 'Relative width of the 90 % prediction interval. Shows where SoilGrids rests on few profiles and field data are most valuable.' }
  }),
  th('geonode:bze_lw_standorte_verschleiert', 'geonode:bze_lw_grundwasser', {
    id: 'ti-bze-soc', group: 'carbon', unit: 'Mg C/ha', highlight: true,
    n: { de: 'BZE-LW: C-Vorrat je Standort', en: 'German Agricultural Soil Inventory: C stock' },
    d: { de: '3.104 Bodenprofile der Bodenzustandserhebung Landwirtschaft (8×8-km-Raster, 2011–2018). Referenzdatensatz für deutsche Agrarböden.',
         en: '3,104 soil profiles of the German Agricultural Soil Inventory (8×8 km grid, 2011–2018). Reference dataset for German farmland soils.' },
    meta: { src: 'Thünen-Institut für Agrarklimaschutz · BZE-LW', res: '8 × 8 km, 3.104 Standorte', date: '2011–2018', lic: 'CC BY 4.0', link: 'https://www.thuenen.de/de/fachinstitute/agrarklimaschutz/projekte/bodenzustandserhebung-landwirtschaft-bze-lw' }
  }),
  th('geonode:waldatlas_bze_v_bze_c_vorrat1', '', {
    id: 'ti-wald-c', group: 'carbon', unit: 't C/ha',
    n: { de: 'Waldboden: Kohlenstoffvorrat', en: 'Forest soil carbon stock' },
    d: { de: 'Kohlenstoff in Humusauflage und Mineralboden deutscher Wälder (BZE Wald II).', en: 'Carbon in the humus layer and mineral soil of German forests (National Forest Soil Inventory II).' },
    meta: { src: 'Thünen-Institut für Waldökosysteme · BZE Wald', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/atlanten/waldatlas' }
  }),
  bgr('bodeneigenschaften', 1, {
    id: 'bgr-humus', group: 'carbon', highlight: true,
    n: { de: 'Organische Substanz im Oberboden', en: 'Topsoil organic matter' },
    d: { de: 'Humusgehalt der Oberböden aus über 9.000 Bodenprofilen, nach Landnutzung differenziert.', en: 'Topsoil humus content from over 9,000 soil profiles, differentiated by land use.' }
  }),
  th('geonode:ti_kulisse_kat_final_v10', 'geonode:Moorbodenkulisse', {
    id: 'ti-moor', group: 'carbon', highlight: true,
    n: { de: 'Moorbodenkulisse Deutschland', en: 'Organic soils (peatlands) Germany' },
    d: { de: '1,93 Mio. ha organische Böden, rund 92 % entwässert — größter Kohlenstoffspeicher und Emissionshotspot zugleich.', en: '1.93 M ha of organic soils, about 92 % drained — the largest carbon store and an emissions hotspot at once.' },
    variantLabel: { de: 'Darstellung', en: 'Display' },
    variants: [
      { v: 'kulisse', label: { de: 'Moorbodenkulisse', en: 'Organic soil extent' }, styles: 'geonode:Moorbodenkulisse' },
      { v: 'torf', label: { de: 'Torfmächtigkeit', en: 'Peat thickness' }, styles: 'geonode:ti_kulisse_final_torfmaechigkeit' },
      { v: 'genese', label: { de: 'Genese', en: 'Genesis' }, styles: 'geonode:ti_kulisse_final_genese' },
      { v: 'abmoor', label: { de: 'Abmoorigkeit', en: 'Peat degradation' }, styles: 'geonode:ti_kulisse_final_abmoorigkeit' },
      { v: 'tiefumbruch', label: { de: 'Tiefumbruch', en: 'Deep ploughing' }, styles: 'geonode:ti_kulisse_final_tiefumbruch' },
      { v: 'substrat', label: { de: 'Unterlagerndes Substrat', en: 'Underlying substrate' }, styles: 'geonode:ti_kulisse_final_unterlagerndes_substrat' }
    ],
    meta: { src: 'Thünen-Institut · Kulisse organischer Böden in Deutschland', res: 'Vektor', lic: 'CC BY 4.0', link: 'https://www.thuenen.de/de/newsroom/detail/neue-uebersicht-zu-moorboeden-verfuegbar' }
  }),
  nibis(24, 'L846', {
    id: 'ni-crich', group: 'carbon', minzoom: 9,
    n: { de: 'Kohlenstoffreiche Böden (NI)', en: 'Carbon-rich soils (Lower Saxony)' },
    d: { de: 'Hoch- und Niedermoore, Anmoore und kohlenstoffreiche Böden im Maßstab 1:50.000 — Grundlage für Moorschutz und GLÖZ 2.', en: 'Raised and fen peat, peaty and other carbon-rich soils at 1:50,000 — basis for peatland protection and GAEC 2.' }
  }),

  /* ============================ DEGRADATION & EROSION ============================ */
  bgr('bodengefaehrdungen', 5, {
    id: 'bgr-wasser', group: 'degrad', unit: 't/(ha·a)', highlight: true, defaultOn: true,
    n: { de: 'Bodenabtrag durch Wasser (ABAG)', en: 'Soil loss by water (USLE)' },
    d: { de: 'Potenzieller Ackerbodenabtrag nach ABAG aus Boden-, Relief- und Klimafaktoren.', en: 'Potential soil loss from cropland by the German USLE (ABAG), from soil, relief and climate factors.' },
    meta: { src: 'BGR · Potentielle Erosionsgefährdung der Ackerböden durch Wasser', res: '250 m', model: 'ABAG / RUSLE', lic: 'Nutzung mit Quellenangabe (BGR)', link: 'https://www.bgr.bund.de/DE/Themen/Boden/Ressourcenbewertung/Bodenerosion/Wasser/wasser_node.html' }
  }),
  bgr('pegwind1000', 3, {
    id: 'bgr-wind', group: 'degrad',
    n: { de: 'Winderosionsgefährdung', en: 'Wind erosion risk' },
    d: { de: 'Potenzielle Winderosionsgefährdung der Ackerflächen nach DIN 19706.', en: 'Potential wind erosion risk of cropland according to DIN 19706.' }
  }),
  bgr('pegwind1000', 1, {
    id: 'bgr-wind-erod', group: 'degrad',
    n: { de: 'Erodierbarkeit durch Wind', en: 'Wind erodibility' },
    d: { de: 'Reine Bodendisposition gegenüber Winderosion — zeigt die sandigen Risikoräume.', en: 'Pure soil disposition to wind erosion — reveals the sandy risk areas.' }
  }),
  bgr('bodengefaehrdungen', 3, {
    id: 'bgr-r', group: 'degrad', unit: 'kJ/m² · mm/h',
    n: { de: 'R-Faktor: Regenerosivität', en: 'R factor: rainfall erosivity' },
    d: { de: 'Erosive Kraft der Niederschläge — steigt mit Starkregen, der Klimawandel-Treiber der Erosion.', en: 'Erosive force of rainfall — rises with heavy rain, the climate-change driver of erosion.' }
  }),
  bgr('bodengefaehrdungen', 4, {
    id: 'bgr-k', group: 'degrad',
    n: { de: 'K-Faktor: Erodierbarkeit', en: 'K factor: soil erodibility' },
    d: { de: 'Erodierbarkeit der Ackerböden aus Textur, Humus und Gefüge.', en: 'Erodibility of arable soils from texture, humus and structure.' }
  }),
  bgr('bodengefaehrdungen', 2, {
    id: 'bgr-s', group: 'degrad',
    n: { de: 'S-Faktor: Hangneigung', en: 'S factor: slope' },
    d: { de: 'Hangneigungsfaktor der ABAG.', en: 'Slope steepness factor of the USLE.' }
  }),
  bgr('bodenwasserhaushalt', 4, {
    id: 'bgr-abfluss', group: 'degrad', unit: 'mm/a',
    n: { de: 'Oberflächenabfluss auf Acker', en: 'Surface runoff on cropland' },
    d: { de: 'Mittlerer jährlicher Oberflächenabfluss — Mechanismus hinter Erosion und Nährstoffaustrag nach Starkregen.', en: 'Mean annual surface runoff — the mechanism behind erosion and nutrient loss after heavy rain.' }
  }),
  nibis(65, 'L1840', {
    id: 'ni-gap-wasser', group: 'degrad', minzoom: 8,
    n: { de: 'Erosionsgefährdung Wasser – GAP-Konditionalität (NI)', en: 'Water erosion class – CAP conditionality (NI)' },
    d: { de: 'Amtliche Einstufung der Wassererosionsgefährdung nach GAPKondV, die Bewirtschaftungsauflagen auslöst.', en: 'Official water erosion class under the German CAP conditionality ordinance, which triggers management obligations.' }
  }),
  nibis(65, 'L465', {
    id: 'ni-gap-wind', group: 'degrad', minzoom: 8,
    n: { de: 'Erosionsgefährdung Wind – GAP-Konditionalität (NI)', en: 'Wind erosion class – CAP conditionality (NI)' },
    d: { de: 'Amtliche Einstufung der Winderosionsgefährdung nach GAPKondV.', en: 'Official wind erosion class under the German CAP conditionality ordinance.' }
  }),
  nrw('Erodierbarkeit_des_Oberbodens', {
    id: 'nrw-erod', group: 'degrad',
    n: { de: 'Erodierbarkeit des Oberbodens (NRW)', en: 'Topsoil erodibility (NRW)' },
    d: { de: 'Erodierbarkeit aus der Bodenkarte 1:50.000 — deutlich feiner als die bundesweite K-Faktor-Karte.', en: 'Erodibility from the 1:50,000 soil map — far finer than the national K factor map.' }
  }),
  nrw('Verdichtungsempfindlichkeit', {
    id: 'nrw-verd', group: 'degrad', highlight: true,
    n: { de: 'Verdichtungsempfindlichkeit (NRW)', en: 'Compaction sensitivity (NRW)' },
    d: { de: 'Wie leicht der Boden unter schweren Maschinen verdichtet — eine der am schwersten reversiblen Schäden.', en: 'How easily the soil compacts under heavy machinery — one of the least reversible forms of damage.' }
  }),
  nibis(24, 'L822', {
    id: 'ni-verd', group: 'degrad',
    n: { de: 'Gefährdung durch Bodenverdichtung (NI)', en: 'Compaction threat to soil functions (NI)' },
    d: { de: 'Gefährdung der Bodenfunktionen durch Verdichtung, BK50-Auswertung.', en: 'Threat to soil functions from compaction, BK50 evaluation.' }
  }),
  {
    id: 'gfw-loss', group: 'degrad', scope: 'welt', type: 'xyz',
    url: 'https://tiles.globalforestwatch.org/umd_tree_cover_loss/v1.11/tcd_30/{z}/{x}/{y}.png',
    maxNative: 12, info: 'none', highlight: true,
    n: { de: 'Waldverlust 2001–2023', en: 'Tree cover loss 2001–2023' },
    d: { de: 'Jährlicher Verlust an Baumbedeckung (Landsat, 30 m). Entwaldung ist der größte Einzeltreiber von Bodenkohlenstoffverlust in den Tropen.', en: 'Annual tree cover loss (Landsat, 30 m). Deforestation is the single largest driver of soil carbon loss in the tropics.' },
    legend: { ramp: ['#ffe28a', '#ff9d3a', '#e8412c', '#9e1b32'], labels: ['2001', '→', '2023'] },
    attribution: 'Hansen/UMD/Google/USGS/NASA · Global Forest Watch',
    meta: { src: 'University of Maryland · Hansen Global Forest Change v1.11 via Global Forest Watch', res: '30 m', date: '2001–2023', lic: 'CC BY 4.0', link: 'https://www.globalforestwatch.org/' }
  },
  gibs('NDH_Drought_Hazard_Frequency_Distribution_1980-2000', 7, {
    id: 'gibs-drought', group: 'degrad', maxNative: 6,
    n: { de: 'Dürregefahr (Häufigkeit 1980–2000)', en: 'Drought hazard frequency 1980–2000' },
    d: { de: 'Häufigkeit meteorologischer Dürren — Trockenheit ist Hauptauslöser von Wüstenbildung.', en: 'Frequency of meteorological drought — the main trigger of desertification.' },
    meta: { src: 'NASA SEDAC · Natural Disaster Hotspots via GIBS', res: '2,5′', date: '1980–2000', lic: 'CC BY 3.0', link: 'https://sedac.ciesin.columbia.edu/data/set/ndh-drought-hazard-frequency-distribution' }
  }),

  /* ============================ BODENEIGENSCHAFTEN ============================ */
  sg('phh2o', {
    id: 'sg-ph', group: 'props', unit: 'pH ×10',
    n: { de: 'Boden-pH (H₂O)', en: 'Soil pH (H₂O)' },
    d: { de: 'Bodenreaktion weltweit. Versauerung ist eine der fünf von der FAO gezählten Degradationsformen.', en: 'Soil reaction worldwide. Acidification is one of the five degradation types counted by FAO.' }
  }),
  th('geonode:pH_map_0_30', '', {
    id: 'ti-ph', group: 'props',
    n: { de: 'Boden-pH Deutschland (BZE-LW)', en: 'Soil pH Germany (BZE-LW)' },
    d: { de: 'Flächendeckende pH-Karte aus BZE-LW-Daten.', en: 'Nationwide pH map from BZE-LW data.' },
    variantLabel: { de: 'Tiefe', en: 'Depth' },
    variants: [
      { v: '0-30', label: '0–30 cm', layers: 'geonode:pH_map_0_30' },
      { v: '30-100', label: '30–100 cm', layers: 'geonode:pH_map_30_100' }
    ],
    meta: { src: 'Thünen-Institut · pH-Karte aus BZE-LW', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/' }
  }),
  nrw('Ziel_pH_Wert_bei_Acker', {
    id: 'nrw-zielph', group: 'props',
    n: { de: 'Ziel-pH für Acker/Grünland (NRW)', en: 'Target pH for arable/grassland (NRW)' },
    d: { de: 'Anzustrebender pH-Wert je Bodenart — direkte Grundlage für die Kalkbedarfsplanung.', en: 'Recommended target pH by soil texture — the direct basis for lime planning.' },
    variantLabel: { de: 'Nutzung', en: 'Land use' },
    variants: [
      { v: 'acker', label: { de: 'Acker', en: 'Arable' }, layers: 'Ziel_pH_Wert_bei_Acker' },
      { v: 'gruen', label: { de: 'Grünland', en: 'Grassland' }, layers: 'Ziel_pH_Wert_bei_Gruenland' }
    ]
  }),
  sg('clay', { id: 'sg-clay', group: 'props', unit: 'g/kg', n: { de: 'Tongehalt', en: 'Clay content' }, d: { de: 'Tonanteil steuert Wasserspeicherung, Nährstoffbindung und Verdichtungsempfindlichkeit.', en: 'Clay controls water storage, nutrient retention and compaction sensitivity.' } }),
  sg('silt', { id: 'sg-silt', group: 'props', unit: 'g/kg', n: { de: 'Schluffgehalt', en: 'Silt content' }, d: { de: 'Hoher Schluffanteil = fruchtbar, aber verschlämmungs- und erosionsanfällig.', en: 'High silt = fertile, but prone to crusting and erosion.' } }),
  sg('sand', { id: 'sg-sand', group: 'props', unit: 'g/kg', n: { de: 'Sandgehalt', en: 'Sand content' }, d: { de: 'Hoher Sandanteil = geringe Wasserhaltekapazität, hohe Winderosionsanfälligkeit.', en: 'High sand = low water holding capacity, high wind erosion risk.' } }),
  sg('nitrogen', { id: 'sg-n', group: 'props', unit: 'cg/kg', n: { de: 'Gesamtstickstoff', en: 'Total nitrogen' }, d: { de: 'Stickstoffvorrat — eng an den Humusgehalt gekoppelt (C/N-Verhältnis).', en: 'Nitrogen stock — closely tied to humus (C/N ratio).' } }),
  sg('bdod', { id: 'sg-bd', group: 'props', unit: 'cg/cm³', n: { de: 'Lagerungsdichte', en: 'Bulk density' }, d: { de: 'Indikator für Bodenverdichtung.', en: 'Indicator of soil compaction.' } }),
  sg('cec', { id: 'sg-cec', group: 'props', unit: 'mmol(c)/kg', n: { de: 'Kationenaustauschkapazität', en: 'Cation exchange capacity' }, d: { de: 'Nährstoffhaltevermögen — direkter Fruchtbarkeitsindikator.', en: 'Nutrient holding capacity — a direct fertility indicator.' } }),
  sg('cfvo', { id: 'sg-cfvo', group: 'props', unit: 'cm³/dm³', n: { de: 'Grobbodenanteil (Steine)', en: 'Coarse fragments' }, d: { de: 'Volumenanteil > 2 mm. Mindert nutzbaren Wurzelraum und Wasserspeicher, erschwert Bodenbearbeitung.', en: 'Volume share > 2 mm. Reduces rooting space and water storage, hinders tillage.' } }),
  sg('wrb', {
    id: 'sg-wrb', group: 'props', layers: 'MostProbable', variants: null,
    n: { de: 'Bodentypen (WRB)', en: 'Soil groups (WRB)' },
    d: { de: 'Wahrscheinlichste Bodengruppe nach World Reference Base.', en: 'Most probable reference soil group (World Reference Base).' }
  }),
  bgr('bodeneigenschaften', 0, {
    id: 'bgr-gruendigkeit', group: 'props', unit: 'dm',
    n: { de: 'Physiologische Gründigkeit', en: 'Physiological soil depth' },
    d: { de: 'Tiefe, die Wurzeln tatsächlich erschließen können.', en: 'Depth that roots can actually exploit.' }
  }),
  bgr('bodenwasserhaushalt', 6, {
    id: 'bgr-lk', group: 'props', unit: 'Vol.-%',
    n: { de: 'Luftkapazität des Wurzelraums', en: 'Air capacity of the root zone' },
    d: { de: 'Anteil grober Poren — geringe Werte zeigen verdichtungsgefährdete, schlecht durchlüftete Standorte.', en: 'Share of coarse pores — low values indicate poorly aerated, compaction-prone sites.' }
  }),
  bgr('bodenwasserhaushalt', 8, {
    id: 'bgr-we', group: 'props', unit: 'dm',
    n: { de: 'Effektive Durchwurzelungstiefe', en: 'Effective rooting depth' },
    d: { de: 'Bodentiefe, aus der die Vegetation Wasser aufnimmt.', en: 'Soil depth from which vegetation takes up water.' }
  }),
  bgr('boart1000ob', 0, { id: 'bgr-boart', group: 'props', n: { de: 'Bodenarten der Oberböden', en: 'Topsoil textures' }, d: { de: 'Bodenartengruppen des Oberbodens (1:1 Mio.).', en: 'Topsoil texture groups (1:1 M).' } }),
  bgr('buek1000de', 0, { id: 'bgr-buek', group: 'props', n: { de: 'Bodenübersichtskarte BÜK1000', en: 'Soil map of Germany BÜK1000' }, d: { de: 'Leitbodengesellschaften Deutschlands 1:1 Mio.', en: 'Dominant soil associations of Germany, 1:1 M.' } }),
  bgr('bgl5000', 0, { id: 'bgr-bgl', group: 'props', n: { de: 'Bodengroßlandschaften', en: 'Soil regions' }, d: { de: 'Naturräumliche Gliederung der Böden Deutschlands.', en: 'Physiographic division of German soils.' } }),
  nrw('Bodentyp', {
    id: 'nrw-typ', group: 'props',
    n: { de: 'Bodentyp 1:50.000 (NRW)', en: 'Soil type 1:50,000 (NRW)' },
    d: { de: 'Detaillierte Bodentypen und Bodenarten aus der amtlichen Bodenkarte.', en: 'Detailed soil types and textures from the official soil map.' },
    variantLabel: { de: 'Merkmal', en: 'Attribute' },
    variants: [
      { v: 'typ', label: { de: 'Bodentyp', en: 'Soil type' }, layers: 'Bodentyp' },
      { v: 'art', label: { de: 'Bodenart (KA5)', en: 'Texture (KA5)' }, layers: 'Bodenart_nach_KA5_und_Gruppe_nach_GD_NRW' },
      { v: 'lufa', label: { de: 'Bodenart (LUFA)', en: 'Texture (LUFA)' }, layers: 'Bodenart_und_Gruppe_nach_LUFA_NRW' },
      { v: 'kak', label: { de: 'KAK im Wurzelraum', en: 'CEC in root zone' }, layers: 'Kationenaustauschkapazitaet_im_We' },
      { v: 'staunaesse', label: { de: 'Staunässe', en: 'Waterlogging' }, layers: 'Staunaesse' }
    ]
  }),
  nibis(24, 'L816', {
    id: 'ni-bk50', group: 'props',
    n: { de: 'Bodenkarte BK50 (NI)', en: 'Soil map BK50 (NI)' },
    d: { de: 'Amtliche Bodenkarte 1:50.000 für ganz Niedersachsen.', en: 'Official 1:50,000 soil map covering all of Lower Saxony.' }
  }),

  /* ============================ BODENGÜTE & ERTRAG ============================ */
  bgr('sqr1000', 32, {
    id: 'bgr-sqr', group: 'fert', highlight: true,
    n: { de: 'Ertragspotenzial (Soil Quality Rating)', en: 'Yield potential (Soil Quality Rating)' },
    d: { de: 'Standortbezogenes ackerbauliches Ertragspotenzial aus Boden und Klima — die bundesweite Karte „guter Böden".', en: 'Site-specific arable yield potential from soil and climate — the national map of good soils.' },
    meta: { src: 'BGR · SQR1000', res: '250 m', lic: 'Nutzung mit Quellenangabe (BGR)', link: 'https://www.bgr.bund.de/DE/Themen/Boden/Ressourcenbewertung/Ertragspotential/ertragspotential_node.html' }
  }),
  nrw('Wertzahlen_der_Bodenschaetzung', {
    id: 'nrw-bwz', group: 'fert', highlight: true,
    n: { de: 'Bodenschätzung: Wertzahlen (NRW)', en: 'Official soil valuation scores (NRW)' },
    d: { de: 'Boden- und Ackerzahlen der amtlichen Bodenschätzung, für ganz NRW offen als Kartendienst. Die Punktabfrage liefert Bodenwertzahl, nFK, Bodenart und mehr.', en: 'Soil and arable scores of the official soil valuation, openly available for all of NRW. Point query returns score, available water, texture and more.' }
  }),
  nibis(24, 'L849', {
    id: 'ni-bodenzahl', group: 'fert', minzoom: 13, highlight: true,
    n: { de: 'Bodenzahl der Bodenschätzung (NI)', en: 'Soil valuation score (NI)' },
    d: { de: 'Bodenzahl aus der Bodenschätzung 1:5.000 — parzellenscharf, ab Zoom 13.', en: 'Soil score from the 1:5,000 official soil valuation — parcel-level, from zoom 13.' }
  }),
  nibis(24, 'L837', {
    id: 'ni-ertrag', group: 'fert',
    n: { de: 'Ertragsfähigkeit (NI)', en: 'Yield capacity (NI)' },
    d: { de: 'Natürliche Ertragsfähigkeit der Böden, BK50-Auswertung.', en: 'Natural yield capacity of soils, BK50 evaluation.' }
  }),
  nibis(24, 'L829', {
    id: 'ni-fruchtbar', group: 'fert', minzoom: 9,
    n: { de: 'Böden hoher Fruchtbarkeit (NI)', en: 'Highly fertile soils (NI)' },
    d: { de: 'Schutzwürdige Böden mit hoher natürlicher Bodenfruchtbarkeit.', en: 'Soils worth protecting because of high natural fertility.' }
  }),
  nrw('Landwirtschaftliche_Nutzungseignung', {
    id: 'nrw-eignung', group: 'fert',
    n: { de: 'Landwirtschaftliche Nutzungseignung (NRW)', en: 'Agricultural suitability (NRW)' },
    d: { de: 'Eignung für Acker bzw. Grünland aus der Bodenkarte.', en: 'Suitability for arable or grassland use from the soil map.' }
  }),

  /* ============================ WASSERHAUSHALT & BODENFEUCHTE ============================ */
  bgr('nfkwe1000', 0, {
    id: 'bgr-nfk', group: 'water', unit: 'mm', highlight: true,
    n: { de: 'Nutzbare Feldkapazität (nFKWe)', en: 'Plant-available water capacity' },
    d: { de: 'Pflanzenverfügbares Wasser im effektiven Wurzelraum — wie lange ein Standort Trockenphasen puffert.', en: 'Plant-available water in the effective root zone — how long a site buffers dry spells.' }
  }),
  bgr('bodenwasserhaushalt', 1, {
    id: 'bgr-sommer', group: 'water', unit: 'mm', highlight: true,
    n: { de: 'Pflanzenverfügbares Wasser im Sommer', en: 'Plant-available water in summer' },
    d: { de: 'Wasservorrat im Sommerhalbjahr — direkteste Karte der Trockenheitsanfälligkeit.', en: 'Water supply in the summer half-year — the most direct map of drought susceptibility.' }
  }),
  bgr('bodenwasserhaushalt', 5, {
    id: 'bgr-sicker', group: 'water', unit: 'mm/a',
    n: { de: 'Sickerwasserrate', en: 'Groundwater recharge rate' },
    d: { de: 'Jährliche Versickerung unter den Wurzelraum — Transportweg für Nitrat ins Grundwasser.', en: 'Annual percolation below the root zone — the pathway of nitrate into groundwater.' }
  }),
  bgr('bodenwasserhaushalt', 0, {
    id: 'bgr-austausch', group: 'water', unit: '%/a',
    n: { de: 'Austauschrate des Bodenwassers', en: 'Soil water exchange rate' },
    d: { de: 'Wie oft das Bodenwasser pro Jahr ausgetauscht wird — hohe Werte = hohes Nitratauswaschungsrisiko.', en: 'How often soil water is replaced per year — high values mean high nitrate leaching risk.' }
  }),
  bgr('bodenwasserhaushalt', 2, {
    id: 'bgr-kap', group: 'water', unit: 'mm/a',
    n: { de: 'Kapillarer Aufstieg aus dem Grundwasser', en: 'Capillary rise from groundwater' },
    d: { de: 'Wasser, das aus dem Grundwasser in den Wurzelraum nachsteigt — Trockenheitspuffer grundwassernaher Standorte.', en: 'Water rising from groundwater into the root zone — drought buffer of shallow-groundwater sites.' }
  }),
  bgr('bodenwasserhaushalt', 7, {
    id: 'bgr-fk', group: 'water', unit: 'mm',
    n: { de: 'Feldkapazität bis 1 m', en: 'Field capacity to 1 m' },
    d: { de: 'Gesamtes Wasserhaltevermögen des ersten Meters.', en: 'Total water holding capacity of the first metre.' }
  }),
  bgr('bodenwasserhaushalt', 3, {
    id: 'bgr-gw', group: 'water',
    n: { de: 'Mittlerer Grundwassertiefstand', en: 'Mean low groundwater level' },
    d: { de: 'Tiefe des Grundwassers unter Gelände.', en: 'Depth of groundwater below ground.' }
  }),
  nrw('nutzbare_Feldkapazitaet_im_We', {
    id: 'nrw-nfk', group: 'water',
    n: { de: 'Wasserhaushalt 1:50.000 (NRW)', en: 'Soil water 1:50,000 (NRW)' },
    d: { de: 'Wasserkennwerte der Bodenkarte NRW, deutlich feiner als die Bundeskarten.', en: 'Water parameters from the NRW soil map, far finer than the national maps.' },
    variantLabel: { de: 'Kennwert', en: 'Parameter' },
    variants: [
      { v: 'nfk', label: { de: 'Nutzbare Feldkapazität', en: 'Available water capacity' }, layers: 'nutzbare_Feldkapazitaet_im_We' },
      { v: 'wv', label: { de: 'Wasserversorgung Acker', en: 'Water supply arable' }, layers: 'Wasserversorgung_fuer_Acker' },
      { v: 'kap', label: { de: 'Kapillarer Aufstieg', en: 'Capillary rise' }, layers: 'kapillare_Aufstiegsrate_von_Grundwasser_in_den_We' },
      { v: 'gw', label: { de: 'Grundwassereinfluss Acker', en: 'Groundwater influence arable' }, layers: 'Grundwassereinfluss_auf_Acker' },
      { v: 'feucht', label: { de: 'Ökologische Feuchtestufe', en: 'Ecological moisture level' }, layers: 'Oekologische_Feuchtestufe' }
    ]
  }),
  nibis(24, 'L821', {
    id: 'ni-pfw', group: 'water',
    n: { de: 'Wasserhaushalt BK50 (NI)', en: 'Soil water BK50 (NI)' },
    d: { de: 'Wasserkennwerte der niedersächsischen Bodenkarte, Klimabezug 1991–2020.', en: 'Water parameters from the Lower Saxony soil map, climate reference 1991–2020.' },
    variantLabel: { de: 'Kennwert', en: 'Parameter' },
    variants: [
      { v: 'pfw', label: { de: 'Pflanzenverfügbares Bodenwasser', en: 'Plant-available soil water' }, layers: 'L821' },
      { v: 'nfk', label: { de: 'nFK im eff. Wurzelraum', en: 'Available water capacity' }, layers: 'L839' },
      { v: 'sicker', label: { de: 'Sickerwasserrate', en: 'Percolation rate' }, layers: 'L842' },
      { v: 'feucht', label: { de: 'Feuchtestufe Sommer', en: 'Moisture level summer' }, layers: 'L1440' },
      { v: 'gw', label: { de: 'Grundwasserstufe', en: 'Groundwater level class' }, layers: 'L838' }
    ]
  }),
  nibis(24, 'L1424', {
    id: 'ni-zusatzwasser', group: 'water', minzoom: 12, maxNative: 14,
    n: { de: 'Zusatzwasserbedarf im Klimawandel (NI)', en: 'Irrigation need under climate change (NI)' },
    d: { de: 'Potenzieller Beregnungsbedarf in Klimaszenarien — wo Landwirtschaft künftig Wasser zukaufen muss.', en: 'Potential irrigation demand under climate scenarios — where farming will need extra water.' },
    variantLabel: { de: 'Szenario', en: 'Scenario' },
    variants: [
      { v: '85-2100', label: 'RCP8.5 · 2071–2100', layers: 'L1424' },
      { v: '26-2100', label: 'RCP2.6 · 2071–2100', layers: 'L1422' },
      { v: 'd85-2100', label: { de: 'Änderung RCP8.5 · 2071–2100', en: 'Change RCP8.5 · 2071–2100' }, layers: 'L1428' },
      { v: 'd85-2050', label: { de: 'Änderung RCP8.5 · 2021–2050', en: 'Change RCP8.5 · 2021–2050' }, layers: 'L1427' }
    ]
  }),
  gibs('SMAP_L4_Analyzed_Root_Zone_Soil_Moisture', 6, {
    id: 'gibs-smap-rz', group: 'water', highlight: true,
    time: { format: 'day', from: '2015-04-01', lag: 5 },
    n: { de: 'Bodenfeuchte Wurzelraum (täglich)', en: 'Root-zone soil moisture (daily)' },
    d: { de: 'SMAP L4, 0–100 cm, 9 km, täglich seit 2015 — Frühindikator für Dürre.', en: 'SMAP L4, 0–100 cm, 9 km, daily since 2015 — early indicator of drought.' },
    legend: { ramp: ['#8c510a', '#d8b365', '#f6e8c3', '#c7eae5', '#5ab4ac', '#01665e'], labels: ['0', 'm³/m³', '0,6'] },
    meta: { src: 'NASA · SMAP L4 Analyzed Root Zone Soil Moisture', res: '9 km', date: 'täglich / daily', lic: 'public domain', link: 'https://smap.jpl.nasa.gov/' }
  }),
  gibs('SMAP_L4_Analyzed_Surface_Soil_Moisture', 6, {
    id: 'gibs-smap-sf', group: 'water',
    time: { format: 'day', from: '2015-04-01', lag: 5 },
    n: { de: 'Bodenfeuchte Oberfläche (täglich)', en: 'Surface soil moisture (daily)' },
    d: { de: 'SMAP L4, 0–5 cm — reagiert binnen Stunden auf Regen, zeigt Befahrbarkeit und Keimbedingungen.', en: 'SMAP L4, 0–5 cm — reacts to rain within hours, shows trafficability and germination conditions.' },
    legend: { ramp: ['#8c510a', '#d8b365', '#f6e8c3', '#c7eae5', '#5ab4ac', '#01665e'], labels: ['0', 'm³/m³', '0,6'] },
    meta: { src: 'NASA · SMAP L4 Analyzed Surface Soil Moisture', res: '9 km', lic: 'public domain', link: 'https://smap.jpl.nasa.gov/' }
  }),
  gibs('GLDAS_Underground_Soil_Moisture_Monthly', 6, {
    id: 'gibs-gldas', group: 'water', maxNative: 5,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-04-01' },
    n: { de: 'Bodenwasser im Untergrund (GLDAS, monatlich)', en: 'Underground soil moisture (GLDAS, monthly)' },
    d: { de: 'Modellierte Bodenfeuchte des tieferen Profils — langfristige Wasserspeicher-Trends.', en: 'Modelled moisture of the deeper profile — long-term water storage trends.' },
    meta: { src: 'NASA · GLDAS Noah Land Surface Model', res: '0,25°', lic: 'public domain', link: 'https://ldas.gsfc.nasa.gov/gldas' }
  }),
  gibs('MERRA2_Soil_Water_Root_Zone_Monthly', 6, {
    id: 'gibs-merra-sw', group: 'water', maxNative: 5,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-05-01' },
    n: { de: 'Bodenwasser Wurzelraum (MERRA-2, monatlich)', en: 'Root-zone soil water (MERRA-2, monthly)' },
    d: { de: 'Reanalyse-Bodenwasser seit 1980 — erlaubt den Vergleich eines Monats mit Jahrzehnten.', en: 'Reanalysis soil water since 1980 — lets you compare a month against decades.' },
    meta: { src: 'NASA GMAO · MERRA-2', res: '0,5° × 0,625°', lic: 'public domain', link: 'https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/' }
  }),
  gibs('GRACE_Tellus_Liquid_Water_Equivalent_Thickness_Mascon_CRI', 6, {
    id: 'gibs-grace', group: 'water', maxNative: 5,
    time: { format: 'month', from: 2003, to: 2022, def: '2022-07-01' },
    n: { de: 'Gesamtwasserspeicher (GRACE)', en: 'Total water storage anomaly (GRACE)' },
    d: { de: 'Schwerefeld-Satelliten messen, wie viel Wasser in Boden und Grundwasser fehlt oder hinzukommt.', en: 'Gravity satellites measure how much water is lost or gained in soil and groundwater.' },
    legend: { ramp: ['#b2182b', '#ef8a62', '#fddbc7', '#d1e5f0', '#67a9cf', '#2166ac'], labels: ['−', 'cm LWE', '+'] },
    meta: { src: 'NASA JPL · GRACE/GRACE-FO Mascon CRI', res: '0,5°', date: '2002–2022', lic: 'public domain', link: 'https://grace.jpl.nasa.gov/' }
  }),
  {
    id: 'jrc-water', group: 'water', scope: 'welt', type: 'xyz',
    url: 'https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png',
    maxNative: 13, info: 'none',
    n: { de: 'Oberflächenwasser-Häufigkeit', en: 'Surface water occurrence' },
    d: { de: 'Wie oft zwischen 1984 und 2021 Wasser an der Oberfläche stand (Landsat, 30 m). Zeigt Überflutungs- und Vernässungsflächen.', en: 'How often surface water was present between 1984 and 2021 (Landsat, 30 m). Reveals flood and waterlogging areas.' },
    legend: { ramp: ['#ffcccc', '#9999ff', '#0000ff'], labels: ['1 %', '', '100 %'] },
    attribution: 'EC JRC / Google · Global Surface Water',
    meta: { src: 'EC Joint Research Centre · Global Surface Water Explorer', res: '30 m', date: '1984–2021', lic: 'CC BY 4.0', link: 'https://global-surface-water.appspot.com/' }
  },

  /* ============================ KLIMA & WETTER ============================ */
  gibs('IMERG_Precipitation_Rate', 6, {
    id: 'gibs-imerg', group: 'climate', maxNative: 5,
    time: { format: 'day', from: '2000-06-01', lag: 2 },
    n: { de: 'Niederschlag (GPM IMERG, täglich)', en: 'Precipitation (GPM IMERG, daily)' },
    d: { de: 'Satellitenbasierte Niederschlagsrate weltweit.', en: 'Satellite-based precipitation rate worldwide.' },
    meta: { src: 'NASA · GPM IMERG', res: '0,1°', lic: 'public domain', link: 'https://gpm.nasa.gov/data/imerg' }
  }),
  gibs('MERRA2_Precipitation_Bias_Corrected_Monthly', 6, {
    id: 'gibs-merra-p', group: 'climate', maxNative: 5,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-05-01' },
    n: { de: 'Niederschlag (MERRA-2, monatlich)', en: 'Precipitation (MERRA-2, monthly)' },
    d: { de: 'Bias-korrigierter Monatsniederschlag der Reanalyse.', en: 'Bias-corrected monthly precipitation from reanalysis.' },
    meta: { src: 'NASA GMAO · MERRA-2', res: '0,5°', lic: 'public domain', link: 'https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/' }
  }),
  gibs('MERRA2_Evaporation_Land_Monthly', 6, {
    id: 'gibs-merra-et', group: 'climate', maxNative: 5,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-05-01' },
    n: { de: 'Verdunstung über Land (monatlich)', en: 'Evaporation over land (monthly)' },
    d: { de: 'Tatsächliche Verdunstung — zusammen mit Niederschlag die klimatische Wasserbilanz.', en: 'Actual evaporation — with precipitation, the climatic water balance.' },
    meta: { src: 'NASA GMAO · MERRA-2', res: '0,5°', lic: 'public domain', link: 'https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/' }
  }),
  gibs('MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day', 6, {
    id: 'gibs-lst', group: 'climate', unit: '°C', maxNative: 5,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-07-01' },
    n: { de: 'Landoberflächentemperatur (monatlich)', en: 'Land surface temperature (monthly)' },
    d: { de: 'MODIS-Tages- bzw. Nachttemperatur der Landoberfläche.', en: 'MODIS day or night land surface temperature.' },
    variantLabel: { de: 'Tageszeit', en: 'Time of day' },
    variants: [
      { v: 'day', label: { de: 'Tag', en: 'Day' }, url: `${EP.gibs}MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png` },
      { v: 'night', label: { de: 'Nacht', en: 'Night' }, url: `${EP.gibs}MODIS_Terra_L3_Land_Surface_Temp_Monthly_Night/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png` }
    ],
    meta: { src: 'NASA · MODIS Terra L3 LST Monthly', res: '~5 km', lic: 'public domain', link: 'https://nasa-gibs.github.io/gibs-api-docs/' }
  }),
  gibs('SMAP_L4_Soil_Temperature_Layer_1', 6, {
    id: 'gibs-soiltemp', group: 'climate', maxNative: 5,
    time: { format: 'day', from: '2015-04-01', lag: 5 },
    n: { de: 'Bodentemperatur 0–10 cm (täglich)', en: 'Soil temperature 0–10 cm (daily)' },
    d: { de: 'Entscheidet über Keimung, Mineralisierung und den Start der Düngung im Frühjahr.', en: 'Governs germination, mineralisation and the start of spring fertilisation.' },
    meta: { src: 'NASA · SMAP L4 Soil Temperature Layer 1', res: '9 km', lic: 'public domain', link: 'https://smap.jpl.nasa.gov/' }
  }),
  dwd('dwd:RADOLAN-RW', {
    id: 'dwd-radar', group: 'climate', info: 'none',
    n: { de: 'Niederschlagsradar (stündlich, live)', en: 'Precipitation radar (hourly, live)' },
    d: { de: 'Angeeichtes Radarkomposit RADOLAN RW, 1 km — der aktuelle Regen über Deutschland.', en: 'Gauge-adjusted RADOLAN RW radar composite, 1 km — current rain over Germany.' },
    meta: { src: 'DWD · RADOLAN RW', res: '1 km, stündlich', lic: 'GeoNutzV', link: 'https://www.dwd.de/DE/leistungen/radolan/radolan.html' }
  }),
  dwd('dwd:Warnungen_Gemeinden', {
    id: 'dwd-warn', group: 'climate',
    n: { de: 'Unwetterwarnungen (live)', en: 'Severe weather warnings (live)' },
    d: { de: 'Amtliche Warnungen auf Gemeindeebene: Starkregen, Frost, Hitze, Sturm.', en: 'Official warnings per municipality: heavy rain, frost, heat, storm.' }
  }),
  dwd('dwd:RSMS_17_1961_30', {
    id: 'dwd-klima', group: 'climate',
    n: { de: 'Klimareferenzkarten (DWD)', en: 'Climate normals (DWD)' },
    d: { de: 'Langjährige Mittel: Niederschlag, Frosttage, Sommertage, Globalstrahlung.', en: 'Long-term means: precipitation, frost days, summer days, global radiation.' },
    variantLabel: { de: 'Größe', en: 'Variable' },
    variants: [
      { v: 'rr', label: { de: 'Niederschlag 1961–1990', en: 'Precipitation 1961–1990' }, layers: 'dwd:RSMS_17_1961_30' },
      { v: 'frost', label: { de: 'Frosttage 1971–2000', en: 'Frost days 1971–2000' }, layers: 'dwd:Frostdays_annual_map_normals_1971_30' },
      { v: 'sommer', label: { de: 'Sommertage 1971–2000', en: 'Summer days 1971–2000' }, layers: 'dwd:Summerdays_annual_map_normals_1971_30' },
      { v: 'strahlung', label: { de: 'Globalstrahlung 1981–2010', en: 'Global radiation 1981–2010' }, layers: 'dwd:SISMM_annual_map_normals_1981_30' },
      { v: 'temp', label: { de: 'Mitteltemperatur 1961–1990', en: 'Mean temperature 1961–1990' }, layers: 'dwd:TAMM_17_1961_30' }
    ]
  }),
  th('geonode:waldatlas_oeko_v_oeko_wasser_kliwa', 'geonode:OEKO_kliwa_v_81', {
    id: 'ti-kwb', group: 'climate', unit: 'mm', highlight: true,
    n: { de: 'Klimatische Wasserbilanz – heute und 2100', en: 'Climatic water balance – today and 2100' },
    d: { de: 'Niederschlag minus Verdunstung in der Vegetationsperiode, von 1961 bis zur Projektion 2071–2100. Macht den Klimawandel für die Wasserversorgung sichtbar.', en: 'Precipitation minus evaporation in the growing season, from 1961 to the 2071–2100 projection. Makes climate change visible for water supply.' },
    variantLabel: { de: 'Zeitraum', en: 'Period' },
    variants: [
      { v: '61', label: '1961–1990', styles: 'geonode:OEKO_kliwa_v_61' },
      { v: '81', label: '1981–2010', styles: 'geonode:OEKO_kliwa_v_81' },
      { v: '21', label: '2021–2050', styles: 'geonode:OEKO_kliwa_v_21' },
      { v: '71', label: '2071–2100', styles: 'geonode:OEKO_kliwa_v_71' }
    ],
    meta: { src: 'Thünen-Institut · Waldatlas, Ökologie', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/atlanten/waldatlas' }
  }),

  /* ============================ VEGETATION & LANDBEDECKUNG ============================ */
  gibs('MODIS_Terra_L3_NDVI_Monthly', 7, {
    id: 'gibs-ndvi', group: 'veg', maxNative: 6,
    time: { format: 'month', from: 2001, to: 2026, def: '2026-07-01' },
    n: { de: 'Vegetationsindex NDVI (monatlich)', en: 'Vegetation index NDVI (monthly)' },
    d: { de: 'Proxy für Landproduktivität — Basis von SDG 15.3.1.', en: 'Proxy for land productivity — basis of SDG 15.3.1.' },
    legend: { ramp: ['#a50026', '#d73027', '#fdae61', '#ffffbf', '#a6d96a', '#1a9850', '#006837'], labels: ['−0,2', 'NDVI', '1,0'] },
    variantLabel: { de: 'Index', en: 'Index' },
    variants: [
      { v: 'ndvi', label: 'MODIS NDVI', url: `${EP.gibs}MODIS_Terra_L3_NDVI_Monthly/default/{time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png` },
      { v: 'evi', label: 'MODIS EVI', url: `${EP.gibs}MODIS_Terra_L3_EVI_Monthly/default/{time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png` },
      { v: 'viirs', label: 'VIIRS NDVI', url: `${EP.gibs}VIIRS_SNPP_L3_NDVI_Monthly/default/{time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png` }
    ],
    meta: { src: 'NASA · MODIS/VIIRS L3 Vegetation Indices', res: '~1 km', lic: 'public domain', link: 'https://nasa-gibs.github.io/gibs-api-docs/' }
  }),
  gibs('MODIS_Combined_L4_LAI_4Day', 8, {
    id: 'gibs-lai', group: 'veg', maxNative: 7,
    time: { format: 'day', from: '2002-07-04', lag: 10 },
    n: { de: 'Blattflächenindex LAI (4-täglich)', en: 'Leaf area index LAI (4-day)' },
    d: { de: 'Blattfläche je Bodenfläche — zeigt Bestandsentwicklung und Bodenbedeckung im Jahreslauf.', en: 'Leaf area per ground area — shows crop development and soil cover over the season.' },
    meta: { src: 'NASA · MODIS Combined L4 LAI', res: '500 m', lic: 'public domain', link: 'https://nasa-gibs.github.io/gibs-api-docs/' }
  }),
  gibs('SMAP_L4_Mean_Gross_Primary_Productivity', 6, {
    id: 'gibs-gpp', group: 'veg', maxNative: 5,
    time: { format: 'day', from: '2015-04-01', lag: 10 },
    n: { de: 'Bruttoprimärproduktion (täglich)', en: 'Gross primary productivity (daily)' },
    d: { de: 'CO₂-Aufnahme der Vegetation — die Einnahmeseite der Kohlenstoffbilanz.', en: 'CO₂ uptake by vegetation — the income side of the carbon balance.' },
    meta: { src: 'NASA · SMAP L4 Carbon', res: '9 km', lic: 'public domain', link: 'https://smap.jpl.nasa.gov/' }
  }),
  gibs('MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual', 8, {
    id: 'gibs-landcover', group: 'veg', maxNative: 7,
    time: { format: 'year', from: 2001, to: 2024, def: '2024-01-01' },
    n: { de: 'Landbedeckung IGBP (jährlich)', en: 'Land cover IGBP (annual)' },
    d: { de: 'Landbedeckungsklassen — Wechsel ist Teilindikator von SDG 15.3.1.', en: 'Land cover classes — change is a sub-indicator of SDG 15.3.1.' },
    meta: { src: 'NASA · MODIS Combined IGBP Land Cover', res: '500 m', lic: 'public domain', link: 'https://nasa-gibs.github.io/gibs-api-docs/' }
  }),
  gibs('Agricultural_Lands_Croplands_2000', 7, {
    id: 'gibs-cropland', group: 'veg', maxNative: 6,
    n: { de: 'Ackerland-Anteil (weltweit)', en: 'Cropland share (global)' },
    d: { de: 'Anteil der Ackerfläche je Rasterzelle, Stand 2000.', en: 'Share of cropland per grid cell, year 2000.' },
    meta: { src: 'NASA SEDAC · Global Agricultural Lands 2000', res: '10 km', date: '2000', lic: 'CC BY 3.0', link: 'https://sedac.ciesin.columbia.edu/data/set/aglands-croplands-2000' }
  }),
  {
    id: 'eea-clc', group: 'veg', scope: 'welt', type: 'wms',
    url: 'https://image.discomap.eea.europa.eu/arcgis/services/Corine/CLC2018_WM/MapServer/WMSServer',
    layers: '12,13', info: 'text', bounds: AREA.eu, region: { de: 'Europa', en: 'Europe' },
    legend: 'https://image.discomap.eea.europa.eu/arcgis/services/Corine/CLC2018_WM/MapServer/WMSServer?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=12&format=image/png',
    attribution: '© European Environment Agency, Copernicus',
    n: { de: 'CORINE Landbedeckung 2018', en: 'CORINE Land Cover 2018' },
    d: { de: 'Europäische Landbedeckung in 44 Klassen.', en: 'European land cover in 44 classes.' },
    meta: { src: 'EEA · CORINE Land Cover 2018', res: '100 m', lic: 'Copernicus, frei nutzbar', link: 'https://land.copernicus.eu/pan-european/corine-land-cover' }
  },
  eea('HRL_ImperviousnessDensity_2018', {
    id: 'eea-imd', group: 'veg', unit: '%', highlight: true,
    n: { de: 'Bodenversiegelung 2018', en: 'Soil sealing 2018' },
    d: { de: 'Versiegelungsgrad in 10 m — versiegelter Boden ist für Landwirtschaft und Wasserhaushalt dauerhaft verloren.', en: 'Imperviousness at 10 m — sealed soil is permanently lost to farming and the water cycle.' },
    meta: { src: 'EEA · Copernicus HRL Imperviousness', res: '10 m', date: '2018', lic: 'Copernicus, frei nutzbar', link: 'https://land.copernicus.eu/en/products/high-resolution-layer-imperviousness' }
  }),
  eea('HRL_Grassland_2018', {
    id: 'eea-grass', group: 'veg',
    n: { de: 'Dauergrünland 2018', en: 'Permanent grassland 2018' },
    d: { de: 'Grünlandflächen in 10 m. Umbruch von Grünland setzt große Mengen Bodenkohlenstoff frei.', en: 'Grassland at 10 m. Ploughing up grassland releases large amounts of soil carbon.' }
  }),
  eea('HRL_TreeCoverDensity_2018', {
    id: 'eea-tcd', group: 'veg', unit: '%',
    n: { de: 'Baumbedeckungsgrad 2018', en: 'Tree cover density 2018' },
    d: { de: 'Kronendeckung in 10 m, europaweit.', en: 'Tree canopy cover at 10 m across Europe.' }
  }),
  eea('HRL_SmallWoodyFeaturesDensity_2021_100m', {
    id: 'eea-swf', group: 'veg', unit: '%',
    n: { de: 'Hecken & Feldgehölze 2021', en: 'Hedgerows & small woody features 2021' },
    d: { de: 'Dichte linearer Gehölze in der Agrarlandschaft — Windschutz, Erosionsbremse, Biodiversität.', en: 'Density of linear woody features in farmland — windbreaks, erosion barriers, biodiversity.' }
  }),

  /* ============================ LANDWIRTSCHAFT, PARZELLEN & EMISSIONEN ============================ */
  {
    id: 'by-lpis', group: 'agri', scope: 'de', type: 'wms', url: EP.bylpis, layers: 'ReferenceParcel',
    minzoom: 14, info: 'text', bounds: AREA.by, region: { de: 'Bayern', en: 'Bavaria' }, highlight: true,
    legend: `${EP.bylpis}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=ReferenceParcel`,
    attribution: '© StMELF Bayern · InVeKoS',
    n: { de: 'Feldstücke / Referenzparzellen (Bayern)', en: 'Reference parcels (Bavaria)' },
    d: { de: 'Amtliche InVeKoS-Referenzparzellen (LPIS) — die Flächengrenzen, auf die sich Agraranträge beziehen. Ab Zoom 14.', en: 'Official IACS reference parcels (LPIS) — the boundaries farm subsidy claims refer to. From zoom 14.' },
    variantLabel: { de: 'Ebene', en: 'Layer' },
    variants: [
      { v: 'rp', label: { de: 'Referenzparzellen', en: 'Reference parcels' }, layers: 'ReferenceParcel' },
      { v: 'aa', label: { de: 'Landwirtschaftliche Fläche', en: 'Agricultural area' }, layers: 'AgriculturalArea' },
      { v: 'lf', label: { de: 'Landschaftselemente', en: 'Landscape features' }, layers: 'LandscapeFeature' }
    ],
    meta: { src: 'Bayerisches Staatsministerium für Ernährung, Landwirtschaft, Forsten und Tourismus · INSPIRE LPIS', lic: 'CC BY 4.0', link: 'https://www.stmelf.bayern.de/' }
  },
  nibis(65, 'L466', {
    id: 'ni-feldblock', group: 'agri', highlight: true,
    n: { de: 'Feldblöcke InVeKoS (Niedersachsen)', en: 'IACS field blocks (Lower Saxony)' },
    d: { de: 'Amtliche Feldblöcke als Referenz für Agraranträge. Ideal als Vorlage, um eigene Schläge zu zeichnen.', en: 'Official field blocks referenced by subsidy claims. Ideal as a template for drawing your own fields.' }
  }),
  nibis(65, 'L1937', {
    id: 'ni-nitrat', group: 'agri', minzoom: 13, highlight: true,
    n: { de: 'Nitratkonzentration im Sickerwasser (NI)', en: 'Nitrate concentration in seepage water (NI)' },
    d: { de: 'Potenzielle Nitratkonzentration unter dem Wurzelraum — der Bogen von Düngung zu Grundwasserbelastung.', en: 'Potential nitrate concentration below the root zone — the link from fertilisation to groundwater pollution.' }
  }),
  nibis(65, 'L1936', {
    id: 'ni-nbilanz', group: 'agri', minzoom: 0, maxNative: 13,
    n: { de: 'Stickstoff-Flächenbilanz je Gemeinde (NI)', en: 'Nitrogen surface balance per municipality (NI)' },
    d: { de: 'N-Überschuss je Hektar landwirtschaftlicher Fläche und Gemeinde.', en: 'N surplus per hectare of farmland and municipality.' }
  }),
  nibis(65, 'L1845', {
    id: 'ni-denitr', group: 'agri',
    n: { de: 'Denitrifikationspotenzial (NI)', en: 'Denitrification potential (NI)' },
    d: { de: 'Wie viel Nitrat der Boden selbst abbauen kann.', en: 'How much nitrate the soil can break down itself.' }
  }),
  nrw('Denitrifikation_0_5_dm', {
    id: 'nrw-denitr', group: 'agri',
    n: { de: 'Denitrifikation 0–5 dm (NRW)', en: 'Denitrification 0–5 dm (NRW)' },
    d: { de: 'Nitratabbauvermögen des Oberbodens.', en: 'Nitrate degradation capacity of the topsoil.' }
  }),
  th('geonode:emissionen_lawi_1990_2024_THG', 'geonode:n2o_emisssions_3BJ_2026_default', {
    id: 'ti-thg', group: 'agri', unit: 't CO₂e',
    n: { de: 'Treibhausgase der Landwirtschaft je Kreis', en: 'Agricultural greenhouse gases per district' },
    d: { de: 'N₂O, CH₄ und CO₂ aus der Landwirtschaft in CO₂-Äquivalenten (Emissionsinventar, Berichtsjahr 2026).', en: 'N₂O, CH₄ and CO₂ from agriculture in CO₂ equivalents (emission inventory, submission 2026).' },
    meta: { src: 'Thünen-Institut · Emissionsinventar Landwirtschaft 1990–2024', res: 'Landkreis', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/' }
  }),
  th('geonode:emissionen_lawi_1990_2024_luftschadstoffe', 'geonode:Sum_agricultural_nh3_emissions_2026', {
    id: 'ti-nh3', group: 'agri', unit: 't',
    n: { de: 'Luftschadstoffe der Landwirtschaft je Kreis', en: 'Agricultural air pollutants per district' },
    d: { de: 'Ammoniak, Feinstaub, Stickoxide — Ammoniak stammt zu über 90 % aus der Landwirtschaft.', en: 'Ammonia, particulates, nitrogen oxides — over 90 % of ammonia comes from agriculture.' },
    variantLabel: { de: 'Stoff', en: 'Pollutant' },
    variants: [
      { v: 'nh3', label: { de: 'Ammoniak gesamt', en: 'Ammonia total' }, styles: 'geonode:Sum_agricultural_nh3_emissions_2026' },
      { v: 'nh3d', label: { de: 'Ammoniak aus Düngung', en: 'Ammonia from fertilisation' }, styles: 'geonode:nh3_emissions_3D_2026' },
      { v: 'pm10', label: 'PM10', styles: 'geonode:Sum_agricultural_pm10_emissions_2026' },
      { v: 'pm25', label: 'PM2.5', styles: 'geonode:Sum_agricultural_pm2_5_emissions_2026' },
      { v: 'nox', label: { de: 'Stickoxide', en: 'Nitrogen oxides' }, styles: 'geonode:Sum_agricultural_no_emissions_2026' }
    ],
    meta: { src: 'Thünen-Institut · Emissionsinventar Landwirtschaft 1990–2024', res: 'Landkreis', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/' }
  }),
  th('geonode:emissions_co2_eq_THG_lulucf_2026', 'geonode:sum_co2e_layer', {
    id: 'ti-lulucf', group: 'agri', unit: 't CO₂e', highlight: true,
    n: { de: 'Emissionen organischer Böden je Kreis', en: 'Emissions from organic soils per district' },
    d: { de: 'Treibhausgase aus entwässerten Mooren (LULUCF) — wo Wiedervernässung am meisten bringt.', en: 'Greenhouse gases from drained peatlands (LULUCF) — where rewetting pays off most.' },
    variantLabel: { de: 'Größe', en: 'Variable' },
    variants: [
      { v: 'sum', label: { de: 'Summe CO₂e', en: 'Total CO₂e' }, styles: 'geonode:sum_co2e_layer' },
      { v: 'wet', label: { de: 'Feuchtgebiete CO₂e', en: 'Wetlands CO₂e' }, styles: 'geonode:wet_co2e_layer' },
      { v: 'set', label: { de: 'Siedlungen CO₂e', en: 'Settlements CO₂e' }, styles: 'geonode:set_co2e_layer' },
      { v: 'ch4', label: 'CH₄', styles: 'geonode:wet_ch4_layer' },
      { v: 'n2o', label: 'N₂O', styles: 'geonode:set_n2o_layer' }
    ],
    meta: { src: 'Thünen-Institut · THG-Inventar LULUCF', res: 'Landkreis', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/' }
  }),
  th('geonode:levl_2016_lau2', 'geonode:tierkonzentration___9514b570-8ff3-11ec-ba10-1f525c74f53d', {
    id: 'ti-tiere', group: 'agri', unit: 'GV/ha',
    n: { de: 'Tierkonzentration je Gemeinde', en: 'Livestock density per municipality' },
    d: { de: 'Viehbesatz je Gemeinde — Wirtschaftsdünger, Nährstoffüberschüsse, Ammoniak.', en: 'Livestock per municipality — manure, nutrient surpluses, ammonia.' },
    meta: { src: 'Thünen-Institut · Agraratlas', date: '2016', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/atlanten/agraratlas' }
  }),
  th('geonode:levl_2020_lau2_v2022', 'geonode:lw_2020', {
    id: 'ti-lf', group: 'agri', unit: '%',
    n: { de: 'Landwirtschaftliche Fläche je Gemeinde', en: 'Agricultural area per municipality' },
    d: { de: 'Anteil landwirtschaftlich genutzter Fläche, Zeitreihe 1999–2020.', en: 'Share of agricultural land, time series 1999–2020.' },
    variantLabel: { de: 'Jahr', en: 'Year' },
    variants: ['2020', '2016', '2010', '2007', '2003', '1999'].map(y =>
      ({ v: y, label: y, layers: `geonode:levl_${y}_lau2_v2022`, styles: `geonode:lw_${y}` })),
    meta: { src: 'Thünen-Institut · Agraratlas (Agrarstrukturerhebung)', lic: 'CC BY 4.0', link: 'https://atlas.thuenen.de/atlanten/agraratlas' }
  }),
  th('geonode:Anbauflaechen_2011_20210', 'geonode:Anbauflaechen_2021', {
    id: 'ti-anbau', group: 'agri', bounds: AREA.tellow, region: { de: 'Mustergut Tellow (MV)', en: 'Tellow model farm (MV)' },
    n: { de: 'Anbauflächen nach Kultur (Tellow)', en: 'Crops per field (Tellow)' },
    d: { de: 'Schlagscharfe Anbaukarte 2011–2021 — nur für den Thünen-Demonstrationsbetrieb.', en: 'Field-level crop map 2011–2021 — only for the Thünen demonstration farm.' },
    variantLabel: { de: 'Jahr', en: 'Year' },
    variants: Array.from({ length: 11 }, (_, i) => ({ v: String(2021 - i), label: String(2021 - i), styles: `geonode:Anbauflaechen_${2021 - i}` }))
  }),
  gibs('GPW_Population_Density_2020', 7, {
    id: 'gibs-pop', group: 'agri', maxNative: 6,
    n: { de: 'Bevölkerungsdichte 2020', en: 'Population density 2020' },
    d: { de: 'Bevölkerung je km² — Druck auf Böden durch Siedlung und Nahrungsbedarf.', en: 'People per km² — pressure on soils from settlement and food demand.' },
    meta: { src: 'NASA SEDAC · Gridded Population of the World v4', res: '~1 km', date: '2020', lic: 'CC BY 4.0', link: 'https://sedac.ciesin.columbia.edu/data/collection/gpw-v4' }
  }),

  /* ============================ KATASTER (ALKIS) ============================ */
  {
    id: 'alkis-all', group: 'cadastre', scope: 'de', type: 'wms', highlight: true,
    parts: CADASTRE_PARTS.map(p => ({ url: CADASTRE[p.key].url, layers: p.layers, minzoom: p.minzoom, bounds: AREA[p.key], attribution: CADASTRE[p.key].attr })),
    url: CADASTRE.nrw.url, layers: 'adv_alkis_flurstuecke', minzoom: 16, maxNative: 20, info: 'none', defaultOpacity: 0.9,
    region: { de: 'NRW, NI, BB, TH, BY, HE, BW, SN', en: 'NRW, NI, BB, TH, BY, HE, BW, SN' },
    n: { de: 'Flurstücke (alle offenen Länder)', en: 'Cadastral parcels (all open states)' },
    d: { de: 'Flurstücksgrenzen und -nummern aus den offenen ALKIS-Diensten von acht Ländern in einer Ebene — jeweils der passende Landesdienst. Grenzen je nach Land ab Zoom 15–18. Hilft beim Zeichnen; mit „Flurstücke wählen" in den Feldern entstehen Felder direkt aus Flurstücken.', en: 'Parcel boundaries and numbers from the open ALKIS services of eight states in one layer — the matching state service is used automatically. Boundaries from zoom 15–18 depending on the state. Helps when drawing; “Select parcels” in Fields turns parcels directly into fields.' },
    meta: { src: 'Vermessungsverwaltungen der Länder · ALKIS-WMS (NRW, NI, BB, TH, BY, HE, BW, SN)', res: '1:1.000', lic: 'dl-de/zero-2-0, dl-de/by-2-0, CC BY 4.0 je Land', link: 'https://www.adv-online.de/AdV-Produkte/Liegenschaftskataster/' }
  },
  alkis('sn', {
    id: 'alkis-sn', url: CADASTRE.sn.url, layers: CADASTRE.sn.both, minzoom: 19,
    region: { de: 'Sachsen', en: 'Saxony' }, attribution: CADASTRE.sn.attr,
    n: { de: 'Flurstücke (Sachsen)', en: 'Parcels (Saxony)' },
    d: { de: 'ALKIS-Flurstücke des GeoSN. Der Dienst zeichnet erst ab 1:2.000 (Zoom 18).', en: 'ALKIS parcels from GeoSN. The service only draws from 1:2,000 (zoom 18).' },
    meta: { src: 'Landesamt für Geobasisinformation Sachsen (GeoSN) · ALKIS-WMS', lic: 'kostenfrei mit Quellenangabe „GeoSN"' }
  }),
  alkis('nrw', {
    id: 'alkis-nrw', url: CADASTRE.nrw.url, layers: CADASTRE.nrw.both, info: 'nas', highlight: true,
    region: { de: 'Nordrhein-Westfalen', en: 'North Rhine-Westphalia' }, attribution: CADASTRE.nrw.attr,
    n: { de: 'Flurstücke & Bodenschätzung (NRW)', en: 'Parcels & soil valuation (NRW)' },
    d: { de: 'Amtliche Liegenschaftskarte mit Flurstücksnummern und den Klassenabschnitten der Bodenschätzung (Klassenzeichen, Boden-/Ackerzahl). Grenzen ab Zoom 16, Nummern und Wertzahlen ab Zoom 18; die Punktabfrage liefert Gemarkung, Flur, Flurstück, amtliche Fläche und Wertzahlen.', en: 'Official cadastral map with parcel numbers and soil valuation sections (class code, soil/arable score). Boundaries from zoom 16, numbers and scores from zoom 18; point query returns district, parcel, official area and scores.' },
    variantLabel: { de: 'Inhalt', en: 'Content' },
    variants: [
      { v: 'both', label: { de: 'Flurstücke + Bodenschätzung', en: 'Parcels + soil valuation' }, layers: 'adv_alkis_flurstuecke,adv_alkis_bodensch' },
      { v: 'fl', label: { de: 'Flurstücke', en: 'Parcels' }, layers: 'adv_alkis_flurstuecke' },
      { v: 'bs', label: { de: 'Bodenschätzung', en: 'Soil valuation' }, layers: 'adv_alkis_bodensch' }
    ],
    meta: { src: 'Bezirksregierung Köln, Geobasis NRW · ALKIS-WMS', lic: 'dl-de/zero-2-0' }
  }),
  alkis('ni', {
    id: 'alkis-ni', url: CADASTRE.ni.url, layers: CADASTRE.ni.both, info: 'nas', highlight: true,
    region: { de: 'Niedersachsen', en: 'Lower Saxony' }, attribution: CADASTRE.ni.attr,
    n: { de: 'Flurstücke & Bodenschätzung (NI)', en: 'Parcels & soil valuation (NI)' },
    d: { de: 'Liegenschaftskarte des LGLN mit Flurstücken und Bodenschätzung (Klassenzeichen, Boden-/Ackerzahl). Grenzen ab Zoom 16, Beschriftung ab Zoom 18.', en: 'LGLN cadastral map with parcels and soil valuation (class code, soil/arable score). Boundaries from zoom 16, labels from zoom 18.' },
    variantLabel: { de: 'Inhalt', en: 'Content' },
    variants: [
      { v: 'both', label: { de: 'Flurstücke + Bodenschätzung', en: 'Parcels + soil valuation' }, layers: 'ALKIS,Bodenschaetzung' },
      { v: 'fl', label: { de: 'Liegenschaftskarte', en: 'Cadastral map' }, layers: 'ALKIS' },
      { v: 'bs', label: { de: 'Bodenschätzung', en: 'Soil valuation' }, layers: 'Bodenschaetzung' }
    ],
    meta: { src: 'Landesamt für Geoinformation und Landesvermessung Niedersachsen (LGLN) · ALKIS-WMS', lic: 'CC BY 4.0' }
  }),
  alkis('bb', {
    id: 'alkis-bb', url: CADASTRE.bb.url, layers: CADASTRE.bb.both, info: 'nas',
    region: { de: 'Brandenburg', en: 'Brandenburg' }, attribution: CADASTRE.bb.attr,
    n: { de: 'Flurstücke & Bodenschätzung (BB)', en: 'Parcels & soil valuation (BB)' },
    d: { de: 'ALKIS Brandenburg: Flurstücke und Bodenschätzung. Ab Zoom 16.', en: 'ALKIS Brandenburg: parcels and soil valuation. From zoom 16.' },
    variantLabel: { de: 'Inhalt', en: 'Content' },
    variants: [
      { v: 'both', label: { de: 'Flurstücke + Bodenschätzung', en: 'Parcels + soil valuation' }, layers: 'adv_alkis_flurstuecke,adv_alkis_bodensch' },
      { v: 'fl', label: { de: 'Flurstücke', en: 'Parcels' }, layers: 'adv_alkis_flurstuecke' },
      { v: 'bs', label: { de: 'Bodenschätzung', en: 'Soil valuation' }, layers: 'adv_alkis_bodensch' }
    ],
    meta: { src: 'Landesvermessung und Geobasisinformation Brandenburg (LGB) · ALKIS-WMS', lic: 'dl-de/by-2-0' }
  }),
  alkis('th', {
    id: 'alkis-th', url: CADASTRE.th.url, layers: CADASTRE.th.both, info: 'th', minzoom: 16,
    region: { de: 'Thüringen', en: 'Thuringia' }, attribution: CADASTRE.th.attr,
    n: { de: 'Flurstücke & Bodenschätzung (TH)', en: 'Parcels & soil valuation (TH)' },
    d: { de: 'ALKIS Thüringen: Flurstücke und Bodenschätzung. Ab Zoom 15.', en: 'ALKIS Thuringia: parcels and soil valuation. From zoom 15.' },
    variantLabel: { de: 'Inhalt', en: 'Content' },
    variants: [
      { v: 'both', label: { de: 'Flurstücke + Bodenschätzung', en: 'Parcels + soil valuation' }, layers: 'adv_alkis_flurstuecke,adv_alkis_bodensch' },
      { v: 'fl', label: { de: 'Flurstücke', en: 'Parcels' }, layers: 'adv_alkis_flurstuecke' },
      { v: 'bs', label: { de: 'Bodenschätzung', en: 'Soil valuation' }, layers: 'adv_alkis_bodensch' }
    ],
    meta: { src: 'Thüringer Landesamt für Bodenmanagement und Geoinformation · ALKIS-WMS', lic: 'CC BY 4.0' }
  }),
  alkis('by', {
    id: 'alkis-by', url: CADASTRE.by.url, layers: CADASTRE.by.both,
    region: { de: 'Bayern', en: 'Bavaria' }, attribution: CADASTRE.by.attr,
    n: { de: 'Flurstücke (Bayern)', en: 'Parcels (Bavaria)' },
    d: { de: 'ALKIS-Parzellarkarte mit Flurstücksgrenzen und -nummern. Bayern stellt die Bodenschätzung nicht offen als Kartendienst bereit.', en: 'ALKIS parcel map with boundaries and numbers. Bavaria does not publish soil valuation as an open map service.' },
    variantLabel: { de: 'Darstellung', en: 'Style' },
    variants: [
      { v: 'gelb', label: { de: 'Umringe gelb', en: 'Outlines yellow' }, layers: 'by_alkis_parzellarkarte_umr_gelb' },
      { v: 'farbe', label: { de: 'Farbe', en: 'Colour' }, layers: 'by_alkis_parzellarkarte_farbe' }
    ],
    meta: { src: 'Landesamt für Digitalisierung, Breitband und Vermessung Bayern · ALKIS-Parzellarkarte', lic: 'CC BY 4.0' }
  }),
  alkis('he', {
    id: 'alkis-he', url: CADASTRE.he.url, layers: CADASTRE.he.both, minzoom: 16,
    region: { de: 'Hessen', en: 'Hesse' }, attribution: CADASTRE.he.attr,
    n: { de: 'Liegenschaftskarte (Hessen)', en: 'Cadastral map (Hesse)' },
    d: { de: 'Transparente Liegenschaftskarte mit Flurstücken. Ab Zoom 15.', en: 'Transparent cadastral map with parcels. From zoom 15.' },
    meta: { src: 'Hessische Verwaltung für Bodenmanagement und Geoinformation (HVBG)', lic: 'frei, auch kommerziell (ohne Bedingungen)' }
  }),
  alkis('bw', {
    id: 'alkis-bw', url: CADASTRE.bw.url, layers: CADASTRE.bw.both, minzoom: 15,
    region: { de: 'Baden-Württemberg', en: 'Baden-Württemberg' }, attribution: CADASTRE.bw.attr,
    n: { de: 'Flurstücke (Baden-Württemberg)', en: 'Parcels (Baden-Württemberg)' },
    d: { de: 'ALKIS-Flurstücke mit Beschriftung. Ab Zoom 14.', en: 'ALKIS parcels with labels. From zoom 14.' },
    meta: { src: 'Landesamt für Geoinformation und Landentwicklung Baden-Württemberg (LGL)', lic: 'dl-de/by-2-0' }
  }),

  /* ============================ KONTEXT & RELIEF ============================ */
  {
    id: 'hillshade', group: 'context', scope: 'both', type: 'hillshade', info: 'none',
    n: { de: 'Relief-Schummerung', en: 'Hillshade' },
    d: { de: 'Aus einem globalen Höhenmodell berechnet. Macht Hangneigung und Abflussbahnen sichtbar — zusammen mit dem 3D-Gelände-Schalter ideal zur Erosionsbeurteilung.', en: 'Computed from a global elevation model. Reveals slope and flow paths — with the 3D terrain switch ideal for judging erosion.' },
    attribution: DEM.attribution,
    meta: { src: 'Terrain Tiles (AWS Open Data): SRTM, GMTED2010, EU-DEM, ETOPO1', res: '~30 m (Europa/USA), gröber global', lic: 'frei / open', link: 'https://registry.opendata.aws/terrain-tiles/' }
  },
  {
    id: 'bkg-vg250', group: 'context', scope: 'de', type: 'wms', info: 'none',
    url: 'https://sgx.geodatenzentrum.de/wms_vg250', layers: 'vg250_krs',
    attribution: '© GeoBasis-DE / BKG (dl-de/by-2-0)',
    n: { de: 'Verwaltungsgrenzen', en: 'Administrative boundaries' },
    d: { de: 'Länder-, Kreis- und Gemeindegrenzen.', en: 'State, district and municipal boundaries.' },
    variantLabel: { de: 'Ebene', en: 'Level' },
    variants: [
      { v: 'krs', label: { de: 'Kreise', en: 'Districts' }, layers: 'vg250_krs' },
      { v: 'lan', label: { de: 'Länder', en: 'States' }, layers: 'vg250_lan' },
      { v: 'gem', label: { de: 'Gemeinden', en: 'Municipalities' }, layers: 'vg250_gem' }
    ],
    meta: { src: 'Bundesamt für Kartographie und Geodäsie (BKG)', res: '1:250.000', lic: 'dl-de/by-2-0', link: 'https://gdz.bkg.bund.de/' }
  },
  dwd('dwd:Gewaessernetz_Deutschland_fein', {
    id: 'dwd-gewaesser', group: 'context', info: 'none', styles: 'gewaessernetz_deutschland_fein_blau',
    n: { de: 'Gewässernetz', en: 'River network' },
    d: { de: 'Hierarchisches Fließgewässernetz aus dem 25-m-Höhenmodell — Abstandsauflagen zu Gewässern im Blick.', en: 'Hierarchical river network from the 25 m DEM — keep buffer rules to water bodies in view.' }
  }),
  dwd('dwd:Einzugsgebiete_DE', {
    id: 'dwd-ezg', group: 'context', info: 'none', styles: 'einzugsgebiete_de_ocker_rosa',
    n: { de: 'Flusseinzugsgebiete', en: 'River catchments' },
    d: { de: 'Wohin das Wasser eines Feldes abfließt.', en: 'Where water from a field drains to.' }
  }),
  dwd('dwd:depth_to_rock', {
    id: 'dwd-rock', group: 'context', info: 'none',
    n: { de: 'Tiefe bis Festgestein', en: 'Depth to bedrock' },
    d: { de: 'Beginn des Festgesteins je Hauptlandnutzung.', en: 'Depth to bedrock per main land use.' }
  })
];

/* ---------------------------------- Kennzahlen ---------------------------------- */
const KPIS = {
  welt: [
    { value: '33', unit: '%', status: 'critical', source: 'FAO · Status of the World’s Soil Resources',
      l: { de: 'der Böden weltweit degradiert', en: 'of the world’s soils degraded' },
      n: { de: 'Erosion, Versalzung, Verdichtung, Versauerung, Kontamination', en: 'erosion, salinisation, compaction, acidification, contamination' } },
    { value: '100', unit: 'Mio ha/a', status: 'serious', source: 'UNCCD · Global Land Outlook 2 (2022)',
      l: { de: 'neu degradierte Fläche pro Jahr', en: 'newly degraded land per year' },
      n: { de: 'rund vier Fußballfelder pro Sekunde', en: 'about four football pitches per second' } },
    { value: '35,9', unit: 'Pg/a', status: 'serious', source: 'Borrelli et al. · GloSEM (JRC/ESDAC)',
      l: { de: 'Bodenabtrag durch Wasser', en: 'soil loss by water' },
      n: { de: '+2,5 % gegenüber 2001', en: '+2.5 % compared with 2001' } },
    { value: '95', unit: '%', status: 'warning', source: 'FAO · Global Soil Partnership',
      l: { de: 'unserer Nahrung stammt aus Böden', en: 'of our food comes from soils' },
      n: { de: 'direkt oder indirekt', en: 'directly or indirectly' } },
    { value: '680', unit: 'Pg C', status: 'good', source: 'FAO · GSOCmap',
      l: { de: 'Kohlenstoff in 0–30 cm Boden', en: 'carbon in 0–30 cm of soil' },
      n: { de: 'mehr als in der gesamten Vegetation', en: 'more than in all vegetation' } },
    { value: '20–40', unit: '%', status: 'warning', source: 'UNCCD · Global Land Outlook 2',
      l: { de: 'der Landfläche degradiert', en: 'of land area degraded' },
      n: { de: 'betrifft rund die Hälfte der Menschheit', en: 'affects about half of humanity' } }
  ],
  de: [
    { value: '61', unit: 't C/ha', status: 'warning', source: 'Thünen-Institut · BZE-LW',
      l: { de: 'C-Vorrat Ackerböden 0–30 cm', en: 'C stock arable soils 0–30 cm' },
      n: { de: '31 % weniger als unter Grünland (88 t C/ha)', en: '31 % less than under grassland (88 t C/ha)' } },
    { value: '1,93', unit: 'Mio ha', status: 'serious', source: 'Thünen-Institut · Moorbodenkulisse',
      l: { de: 'organische Böden (Moore)', en: 'organic soils (peatlands)' },
      n: { de: 'rund 92 % davon entwässert', en: 'about 92 % of them drained' } },
    { value: '53', unit: 'Mt CO₂e', status: 'critical', source: 'Thünen-Institut · Moorbodenmonitoring',
      l: { de: 'Emissionen entwässerter Moore', en: 'emissions from drained peat' },
      n: { de: '≈ 7 % der deutschen Emissionen auf ~5 % der Fläche', en: '≈ 7 % of German emissions from ~5 % of the land' } },
    { value: '50', unit: 'ha/Tag', status: 'warning', source: 'Destatis · Flächenerhebung 2021–2024',
      l: { de: 'neue Siedlungs- & Verkehrsfläche', en: 'new settlement & transport land' },
      n: { de: 'Ziel: < 30 ha/Tag bis 2030', en: 'target: < 30 ha/day by 2030' } },
    { value: '16,6', unit: 'Mio ha', status: 'good', source: 'Destatis · Bodennutzungshaupterhebung',
      l: { de: 'landwirtschaftlich genutzte Fläche', en: 'utilised agricultural area' },
      n: { de: 'knapp die Hälfte der Landesfläche', en: 'almost half of the country' } },
    { value: '96', unit: 't C/ha', status: 'warning', source: 'Thünen-Institut · BZE-LW',
      l: { de: 'C-Vorrat Acker bis 1 m', en: 'C stock arable to 1 m' },
      n: { de: 'Grünland: 136 t C/ha', en: 'grassland: 136 t C/ha' } }
  ]
};

const CHARTS = {
  de: {
    title: { de: 'Organischer Kohlenstoff nach Nutzung, Mineralböden', en: 'Soil organic carbon by land use, mineral soils' },
    unit: 't C/ha', max: 140,
    source: 'Thünen-Institut, Bodenzustandserhebung Landwirtschaft (3.104 Standorte)',
    data: [
      { l: { de: 'Grünland 0–100 cm', en: 'Grassland 0–100 cm' }, value: 136 },
      { l: { de: 'Acker 0–100 cm', en: 'Arable 0–100 cm' }, value: 96 },
      { l: { de: 'Grünland 0–30 cm', en: 'Grassland 0–30 cm' }, value: 88 },
      { l: { de: 'Acker 0–30 cm', en: 'Arable 0–30 cm' }, value: 61 }
    ]
  },
  welt: {
    title: { de: 'Anteil degradierter Böden nach Schätzquelle', en: 'Share of degraded soils by estimate' },
    unit: '%', max: 100,
    source: 'FAO SWSR · UNCCD Global Land Outlook 2',
    data: [
      { l: { de: 'FAO (Böden)', en: 'FAO (soils)' }, value: 33 },
      { l: { de: 'UNCCD (unten)', en: 'UNCCD (low)' }, value: 20 },
      { l: { de: 'UNCCD (oben)', en: 'UNCCD (high)' }, value: 40 }
    ]
  }
};

const VIEWS = {
  welt: { center: [10, 20], zoom: 1.6 },
  de: { center: [10.4, 51.1], zoom: 5.2 }
};
