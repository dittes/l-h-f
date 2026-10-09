# Bodenatlas v2 — Datenquellen

Ergänzt die Recherche der ersten Version (`../DATENQUELLEN.md`). Alle hier als
„eingebunden" geführten Dienste wurden am 29.09.2026 geprüft:
`GetCapabilities`, ein `GetMap`-Kachelabruf in EPSG:3857 für **jede Ebene und
jede Variante** (über 200 Abrufe, alle HTTP 200 mit Bild; drei Kacheln waren
an der Testposition leer, weil dort gerade kein Regen bzw. keine Warnung vorlag
oder keine Dürregefahr kartiert ist), CORS-Header und — wo die Punktabfrage
genutzt wird — `GetFeatureInfo` mit Auswertung des Formats.

Stand: **100 Ebenen** (v1: 45), davon 37 global/europäisch und 63 für
Deutschland bzw. einzelne Länder.

---

## 1. Neu eingebunden — Deutschland

### 1.1 Länder mit offenen Bodenkarten und Bodenschätzung

Der größte Gewinn dieser Runde: Zwei Länder stellen ihre **1:50.000-Bodenkarte
und die Bodenschätzung** als offenen WMS mit CORS bereit. Das ist 20-mal
feiner als die bundesweiten BGR-Karten (1:1 Mio.) und liefert die amtlichen
Boden- und Ackerzahlen.

**Nordrhein-Westfalen — Geologischer Dienst, IS BK50**
`https://www.wms.nrw.de/gd/bk050` · dl-de/by-2-0 · sichtbar Zoom 11–15

| Layer | Inhalt |
|---|---|
| `Wertzahlen_der_Bodenschaetzung` | Bodenwertzahlen; `GetFeatureInfo` (text/plain) liefert zusätzlich Bodentyp, Bodenart, nFK, KAK, Erodierbarkeit, Ziel-pH u. v. m. |
| `Verdichtungsempfindlichkeit` | Verdichtungsempfindlichkeit |
| `Erodierbarkeit_des_Oberbodens` | Erodierbarkeit |
| `Ziel_pH_Wert_bei_Acker` / `…_Gruenland` | Ziel-pH für die Kalkung |
| `nutzbare_Feldkapazitaet_im_We`, `Wasserversorgung_fuer_Acker`, `kapillare_Aufstiegsrate_…`, `Grundwassereinfluss_auf_Acker`, `Oekologische_Feuchtestufe` | Wasserhaushalt |
| `Bodentyp`, `Bodenart_nach_KA5_…`, `Bodenart_und_Gruppe_nach_LUFA_NRW`, `Kationenaustauschkapazitaet_im_We`, `Staunaesse` | Bodeneigenschaften |
| `Landwirtschaftliche_Nutzungseignung`, `Denitrifikation_0_5_dm` | Eignung, Nitratabbau |

Insgesamt 43 Layer im Dienst. Achtung: Die Textantwort von ArcGIS hat keinen
Zeilenumbruch zwischen Kopf und Werten — Kopf und Werte werden nach Anzahl
geteilt, leere Werte sind ein Leerzeichen.

**Niedersachsen — LBEG, NIBIS-Kartenserver**
`https://nibis.lbeg.de/net3/public/ogc.ashx?PkgId=24` (Boden) und `PkgId=65`
(Landwirtschaft) · dl-de/by-2-0 · meist sichtbar ab Zoom 12

| Layer | Inhalt |
|---|---|
| `L849` | **Bodenzahl der Bodenschätzung 1:5.000** — `GetFeatureInfo` liefert `BODENZ`, `ACKERZ`, Klassenzeichen im Klartext (Test Hildesheimer Börde: 93/97, L1Lo) |
| `L466` | **Feldblöcke (InVeKoS)** — ideal als Vorlage zum Zeichnen eigener Schläge |
| `L1937` | Potenzielle **Nitratkonzentration im Sickerwasser** |
| `L1936` | **Stickstoff-Flächenbilanzsaldo** je Gemeinde |
| `L1840`, `L465` | Erosionsgefährdung Wasser/Wind nach GAP-Konditionalität (amtliche Klassen, lösen Auflagen aus) |
| `L837`, `L829` | Ertragsfähigkeit, Böden hoher Fruchtbarkeit |
| `L822` | Gefährdung der Bodenfunktionen durch Verdichtung |
| `L821`, `L839`, `L842`, `L1440`, `L838` | Wasserhaushalt BK50 (Klima 1991–2020) |
| `L1424`, `L1422`, `L1428`, `L1427` | **Zusatzwasserbedarf im Klimawandel** (RCP2.6/8.5, 2021–2050/2071–2100) |
| `L846` | Kohlenstoffreiche Böden (Moorschutz, GLÖZ 2) |
| `L816`, `L1845` | Bodenkarte BK50, Denitrifikationspotenzial |

Die Legenden-URLs in den Capabilities enthalten eine Sitzungs-ID; v2 baut
`GetLegendGraphic` deshalb selbst. Maßstabsgrenzen stehen je Layer in
`MaxScaleDenominator` (meist 1:167.411 → ab Zoom 12).

**Bayern — StMELF, INSPIRE LPIS**
`https://gdiserv.bayern.de/srv66381/services/invekos_lpis-wms` · ab Zoom 14
Referenzparzellen, landwirtschaftliche Fläche, Landschaftselemente.

### 1.2 Deutscher Wetterdienst (GeoServer)

`https://maps.dwd.de/geoserver/ows` — 193 Layer, CORS, `GetFeatureInfo` als JSON.

| Layer | Inhalt |
|---|---|
| `dwd:RADOLAN-RW` | Radar-Niederschlag, stündlich, live |
| `dwd:Warnungen_Gemeinden` | Amtliche Warnungen (Starkregen, Frost, Hitze), live |
| `dwd:RSMS_17_1961_30`, `dwd:Frostdays_…`, `dwd:Summerdays_…`, `dwd:SISMM_…`, `dwd:TAMM_…` | Klimareferenzkarten |
| `dwd:Gewaessernetz_Deutschland_fein`, `dwd:Einzugsgebiete_DE`, `dwd:depth_to_rock` | Gewässernetz, Einzugsgebiete, Tiefe bis Festgestein |

Live-Ebenen werden vom Service Worker **nicht** gecacht.

### 1.3 Thünen-Institut — weitere Ebenen

| Layer / Stil | Inhalt |
|---|---|
| `geonode:emissionen_lawi_1990_2024_THG` | THG der Landwirtschaft je Kreis (Inventar 2026) |
| `geonode:emissionen_lawi_1990_2024_luftschadstoffe` + 5 Stile | NH₃ gesamt, NH₃ aus Düngung, PM10, PM2.5, NOx je Kreis |
| `geonode:emissions_co2_eq_THG_lulucf_2026` + 5 Stile | Emissionen organischer Böden (LULUCF) je Kreis |
| `geonode:waldatlas_oeko_v_oeko_wasser_kliwa` + 4 Stile | **Klimatische Wasserbilanz** 1961–1990 bis Projektion 2071–2100 |
| `geonode:levl_<jahr>_lau2_v2022` / `geonode:lw_<jahr>` | Landwirtschaftliche Fläche je Gemeinde, 1999–2020 |

### 1.4 BGR — weitere Kennwerte

`bodenwasserhaushalt` Layer 0 (Austauschrate des Bodenwassers — Nitrat-
Auswaschungsrisiko), 2 (kapillarer Aufstieg), 7 (Feldkapazität bis 1 m).

**Befund zur Punktabfrage:** An manchen Orten (getestet: Hildesheimer Börde)
liefern `GetFeatureInfo` **und** der ArcGIS-`identify`-Endpunkt der BGR für
SQR, nFK und Wassererosion `NoData`, obwohl `GetMap` dort Farbe zeichnet. Die
Magdeburger Börde liefert Werte (SQR 82,5). Das liegt beim Dienst; der
Feldbericht zeigt fehlende Werte als „—".

---

## 2. Neu eingebunden — global und Europa

### 2.1 NASA GIBS — 17 statt 4 Produkte

Alle `…/wmts/epsg3857/best/<Layer>/default/<Datum>/GoogleMapsCompatible_Level<N>/{z}/{y}/{x}.png`.
GIBS rastet Datumswerte auf den nächsten verfügbaren Zeitpunkt ein.

| Layer | Takt | Zweck |
|---|---|---|
| `SMAP_L4_Analyzed_Root_Zone_Soil_Moisture` | täglich | Bodenfeuchte 0–100 cm |
| `SMAP_L4_Analyzed_Surface_Soil_Moisture` | täglich | Bodenfeuchte 0–5 cm |
| `SMAP_L4_Soil_Temperature_Layer_1` | täglich | Bodentemperatur |
| `SMAP_L4_Mean_Gross_Primary_Productivity` | täglich | CO₂-Aufnahme |
| `IMERG_Precipitation_Rate` | täglich | Niederschlag |
| `MODIS_Combined_L4_LAI_4Day` | 4-täglich | Blattflächenindex |
| `GLDAS_Underground_Soil_Moisture_Monthly` | monatlich | tiefe Bodenfeuchte |
| `MERRA2_Soil_Water_Root_Zone_Monthly`, `…_Precipitation_Bias_Corrected_Monthly`, `…_Evaporation_Land_Monthly` | monatlich | Reanalyse Wasserbilanz |
| `GRACE_Tellus_Liquid_Water_Equivalent_Thickness_Mascon_CRI` | monatlich bis 2022 | Gesamtwasserspeicher |
| `MODIS_Terra_L3_NDVI/EVI_Monthly`, `VIIRS_SNPP_L3_NDVI_Monthly` | monatlich | Vegetation |
| `MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day/Night` | monatlich | Oberflächentemperatur |
| `Agricultural_Lands_Croplands_2000`, `GPW_Population_Density_2020`, `NDH_Drought_Hazard_…` | statisch | Ackerland, Bevölkerung, Dürregefahr |

### 2.2 Weitere globale Kacheldienste (XYZ, ohne Schlüssel, CORS)

| Dienst | URL-Muster | Inhalt |
|---|---|---|
| Global Forest Watch | `tiles.globalforestwatch.org/umd_tree_cover_loss/v1.11/tcd_30/{z}/{x}/{y}.png` | Waldverlust 2001–2023, 30 m |
| JRC Global Surface Water | `storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png` | Oberflächenwasser-Häufigkeit 1984–2021 |
| AWS Terrain Tiles | `s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | Höhenmodell → Schummerung und 3D-Gelände |

### 2.3 ISRIC SoilGrids — mehr Eigenschaften, alle Tiefen

Neu: `silt`, `cfvo` (Grobboden), `soc_*_uncertainty`. Jede Eigenschaft ist
jetzt in allen sechs Tiefenstufen wählbar (0–5 bis 100–200 cm).

`GetFeatureInfo` braucht bei MapServer 8 zwingend `styles=` und kennt kein
JSON; `text/html` liefert den Wert in `<span id="value">`.

**REST-API** `rest.isric.org/soilgrids/v2.0/properties/query` antwortete im
Test einmal in 0,7 s und mehrfach gar nicht (Zeitüberschreitung > 9 s). Der
Feldbericht nutzt deshalb nur den WMS (25 Abfragen, 10 parallel, 5–15 s).

### 2.4 Copernicus Land Monitoring (EEA)

`image.discomap.eea.europa.eu/arcgis/services/GioLandPublic/<Dienst>/ImageServer/WMSServer`:
Versiegelung 2018, Dauergrünland 2018, Baumbedeckung 2018, Hecken und
Feldgehölze 2021. Ältere Versiegelungsjahre (2006–2015) und der
Pflügeindikator haben **keinen** WMS (Capabilities leer bzw. HTTP 400).
`GetFeatureInfo` dieser ImageServer liefert Kachel-Metadaten statt Werten —
Punktabfrage dort abgeschaltet.

---

## 3. Basiskarten und Hilfsdienste

| Dienst | Schlüssel | Ergebnis |
|---|---|---|
| **OpenFreeMap** `tiles.openfreemap.org/styles/{dark,liberty,positron}` | nein | Standard in v2 |
| basemap.de Vektor `sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_col.json` | nein | eingebunden |
| EOX Sentinel-2 cloudless 2023 | nein | eingebunden, **nur nichtkommerziell** |
| Esri World Imagery | nein | eingebunden |
| OSM-Standardkacheln | nein | eingebunden (geringe Last) |
| **CARTO** `basemaps.cartocdn.com` | **jetzt ja** | liefert ohne Schlüssel Wasserzeichen „API KEY REQUIRED" — entfernt (betrifft v1!) |
| Open-Meteo `api.open-meteo.com/v1/forecast` | nein | Feldbericht: Bodenfeuchte, -temperatur, Niederschlag, ET₀, `past_days=30` |
| Nominatim | nein | Ortssuche (max. 1 Anfrage/s, entprellt) |

---

## 4. Geprüft, nicht eingebunden

| Quelle | Grund |
|---|---|
| ESA WorldCover (`services.terrascope.be/wms/v2`) | Zeitüberschreitung bei jedem Versuch |
| OpenLandMap / LandGIS (`geoserver.opengeohub.org`) | nicht erreichbar |
| ESDAC WMS (`esdac.jrc.ec.europa.eu/wms`) | HTTP 404 — weiterhin nur Downloads |
| BfN Schutzgebiete (`geodienste.bfn.de/ogc/wms/schutzgebiet`) | HTTP 403 für externe Clients |
| NRW InVeKoS (`wms.nrw.de/geobasis/wms_nw_invekos`) | HTTP 404 unter dieser Adresse |
| Bayern Übersichtsbodenkarte (`lfu.bayern.de/gdi/wms/boden/…`) | HTTP 400 |
| DWD Bodenfeuchte / Dürreindizes | nicht als WMS-Layer im öffentlichen GeoServer |

**Nächste sinnvolle Schritte:** Feldblöcke weiterer Länder (Thüringen bietet
einen WFS, Brandenburg und Sachsen-Anhalt prüfen), BK50 weiterer Länder
(Bayern: UEBK25 unter neuer Adresse suchen, Sachsen, Brandenburg LBGR),
Trends.Earth SDG 15.3.1 als selbst gehostete Kacheln.

---

## 5. Technische Hinweise

- **Eine Kartenmaschine:** MapLibre GL 5.24 für 2D, Globus (`setProjection`)
  und 3D-Gelände (`setTerrain` auf Terrarium-Kacheln). WMS als Rasterquelle
  mit `{bbox-epsg-3857}`, 256-px-Kacheln.
- **Zoomstufen:** 256er-Rasterquellen werden bei MapLibre-Zoom *z* mit
  Kachelzoom *z*+1 geladen. `minzoom`/`maxNative` im Katalog sind
  Kachelzoomstufen (wie in Leaflet), angezeigt wird Kartenzoom = Kachelzoom − 1.
- **Punktabfrage auch auf dem Globus:** v2 baut für `GetFeatureInfo` ein
  eigenes 101×101-Pixel-Fenster um den Klickpunkt, dessen Auflösung dem
  gerade dargestellten Kachelzoom entspricht (innerhalb der Maßstabsgrenzen
  des Dienstes). Damit funktioniert die Abfrage unabhängig von Projektion und
  Neigung.
- **Stilwechsel:** `setStyle` verwirft eigene Quellen; nach `style.load` baut
  v2 Gelände, Fachebenen (unter der Beschriftung) und Felder (ganz oben) neu auf.
- **Marker-Deckkraft:** MapLibre setzt `opacity` von Markern inline — zum
  Ausblenden der Feldnamen daher `visibility`.

---

## 6. Liegenschaftskataster (ALKIS) — geprüft am 30.09.2026

Alle Dienste mit `GetCapabilities`, `GetMap` in EPSG:3857, CORS und — wo
genutzt — `GetFeatureInfo` getestet. Beschriftung (Flurstücksnummern,
Klassenzeichen, Boden-/Ackerzahl) zeichnen die Dienste erst ab etwa 1:1.500
(Kartenzoom 18); Grenzen ab 1:5.000 bzw. 1:10.000.

| Land | Dienst | Inhalt | Sachdaten (Punktabfrage) | Lizenz laut Dienst |
|---|---|---|---|---|
| NRW | `wms.nrw.de/geobasis/wms_nw_alkis` | Flurstücke, Bodenschätzung | NAS-XML: Flurstück (Gemarkungsnr., Flur, Zähler/Nenner, amtl. Fläche, Lage) + Bodenschätzung (Kulturart, Boden-/Ackerzahl) | dl-de/zero-2-0 |
| Niedersachsen | `opendata.lgln.niedersachsen.de/doorman/noauth/alkis_wms` | Liegenschaftskarte, Bodenschätzung | NAS-XML: Bodenschätzung (braucht zusätzlich `format=`) | CC BY 4.0 |
| Brandenburg | `isk.geobasis-bb.de/ows/alkis_wms` | Flurstücke, Bodenschätzung | NAS-XML wie NRW | dl-de/by-2-0, „© GeoBasis-DE/LGB" |
| Thüringen | `geoproxy.geoportal-th.de/…/adv_alkis_wms_th` | Flurstücke, Bodenschätzung | Text `$#$schlüssel=wert` | CC BY 4.0, „© GDI-Th" |
| Bayern | `geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte` | Parzellarkarte (ohne Bodenschätzung) | — | CC BY 4.0 |
| Hessen | `gds-srv.hessen.de/…/ogc-free-maps.ows` (`he_alk_t`) | Liegenschaftskarte | nur Kachel-Metadaten | frei, ausdrücklich auch kommerziell |
| Baden-Württemberg | `owsproxy.lgl-bw.de/…/WMS_LGL-BW_ALKIS_Basis_transparent` | Flurstücke mit Beschriftung | — | dl-de/by-2-0 |
| Sachsen-Anhalt | `…/ST_LVermGeo_ALKIS_WMS_AdV_konform_App/guest` | Flurstücke, Bodenschätzung | — | **nicht eingebunden**: Kostenverordnung |
| Schleswig-Holstein | `service.gdi-sh.de/WMS_SH_ALKIS_OpenGBD` | Flurstücke, Bodenschätzung | — | **nicht eingebunden**: Veröffentlichung nur mit schriftlicher Einwilligung |
| Sachsen | `geodienste.sachsen.de/wms_geosn_alkis-adv/guest` | Flurstücke (ab 1:2.000) | über WFS (6.1) | kostenfrei mit Quellenangabe „GeoSN" |
| MV, Saarland, Bremen, Berlin, Hamburg, RLP | — | — | — | kein passender offener ALKIS-WMS gefunden bzw. nicht landwirtschaftlich relevant |

**Sachsen** ist inzwischen eingebunden: Der WFS nennt „kostenfrei unter
Angabe der Quelle GeoSN"; der WMS zeichnet Flurstücke erst ab 1:2.000.

### 6.1 Flurstücke als Geometrie (WFS, vereinfachtes ALKIS-Schema)

| Land | WFS | Typ | Koordinaten | Ergebnis |
|---|---|---|---|---|
| NRW | `wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht` | `ave:Flurstueck` | EPSG:4326 (Breite, Länge) | ✓ 0,2 s |
| Brandenburg | `isk.geobasis-bb.de/ows/alkis_vereinf_wfs` | `ave:Flurstueck` | EPSG:4326 | ✓ 0,2 s |
| Hessen | `gds.hessen.de/wfs2/aaa-suite/cgi-bin/alkis/vereinf/wfs` | `ave:Flurstueck` | EPSG:4326 | ✓ 0,7 s |
| Sachsen | `geodienste.sachsen.de/aaa/public_alkis/vereinf/wfs` | `ave:Flurstueck` | **nur EPSG:25833** (Abfrage und Antwort in UTM 33) | ✓ 0,3 s |
| Baden-Württemberg | `owsproxy.lgl-bw.de/owsproxy/wfs/WFS_LGL-BW_ALKIS` | `nora:v_al_flurstueck` | GeoJSON | ✓ 0,2 s |
| Niedersachsen | `inspire.niedersachsen.de/…/alkis-dls-cp` | INSPIRE | — | ✗ keine CORS-Freigabe |
| Thüringen, Bayern | — | — | — | kein passender offener WFS gefunden |

Die Antworten enthalten Gemarkungsname, Flur, Zähler/Nenner, amtliche Fläche,
Lagebezeichnung und tatsächliche Nutzung — ohne Eigentümerangaben.

Feldbericht: 12–25 Stichprobenpunkte im Schlag, je Punkt eine Abfrage; daraus
beteiligte Flurstücke, Klassenabschnitte mit angenähertem Flächenanteil und
flächengewichtete Boden-/Ackerzahl. Codes Kulturart: 1000 A, 2000 AGr,
3000 Gr, 4000 GrA. Die Gemarkung liefern die Dienste nur als Nummer.

---

## 7. Lizenzen und was vor der Veröffentlichung zu tun ist

Stand der Prüfung: Angaben aus den Capabilities und Anbieterseiten, keine
Rechtsberatung. **Rot** = so nicht öffentlich/kommerziell nutzbar,
**Gelb** = nutzbar mit Auflagen, **Grün** = frei mit Quellenangabe.

| Quelle | Lizenz / Bedingung | Status |
|---|---|---|
| OpenFreeMap (Basiskarte) | kostenlos, auch kommerziell; Attribution OpenFreeMap · OpenMapTiles · © OpenStreetMap (ODbL) | Grün |
| basemap.de (BKG) | dl-de/by-2-0 | Grün |
| ISRIC SoilGrids | CC BY 4.0 | Grün |
| BGR-Bodendienste | frei mit Quellenangabe (Nutzungsbedingungen der BGR, je Dienst in den Metadaten bestätigen) | Grün/Gelb |
| Thünen-Atlas | i. d. R. CC BY 4.0, je Datensatz prüfen | Grün/Gelb |
| DWD | GeoNutzV / CC BY 4.0 (Quellenvermerk) | Grün |
| GD NRW, LBEG (NIBIS) | dl-de/by-2-0 (LBEG: Nutzungsbedingungen des NIBIS bestätigen) | Grün/Gelb |
| ALKIS NRW, NI, BB, TH, BY, HE, BW, SN (Karten und WFS) | siehe Abschnitt 6, jeweils mit Quellenvermerk; Brandenburg verlangt zusätzlich das Abrufdatum im Vermerk | Grün |
| NASA GIBS, SMAP, MODIS, ORNL DAAC | keine Nutzungsbeschränkung, Zitation erbeten | Grün |
| NASA SEDAC (Bevölkerung, Ackerland, Dürre) | CC BY 4.0 / 3.0 | Grün |
| EEA / Copernicus Land | frei, Quellenvermerk | Grün |
| Global Forest Watch (Hansen) | CC BY 4.0 | Grün |
| JRC Global Surface Water | frei mit Zitation (Pekel et al. 2016) | Grün |
| AWS Terrain Tiles | frei; Quellenliste (SRTM, EU-DEM u. a.) muss genannt werden | Gelb |
| **Open-Meteo** (Wetter, Klimaarchiv) | Daten CC BY 4.0, **freie API nur nichtkommerziell**; kommerziell: kostenpflichtiges API-Abo oder eigene Instanz | **Rot bei kommerzieller Nutzung** |
| **EOX Sentinel-2 cloudless 2023** | CC BY-NC-SA 4.0 | **Rot bei kommerzieller Nutzung** (entfernen oder EOX-Lizenz) |
| **Esri World Imagery** | Esri-Nutzungsbedingungen; für den Produktivbetrieb Esri-Konto/Lizenz nötig | **Rot/Gelb** — Alternative: Orthofotos der Länder (DOP, meist dl-de) |
| OpenStreetMap-Kacheln (tile.openstreetmap.org) | Tile Usage Policy: keine starke Nutzung | Gelb — für eine öffentliche Seite entfernen |
| Nominatim (Ortssuche, Lage im Bericht) | max. 1 Anfrage/s für die gesamte Anwendung, App-Kennung, kein Massenabruf | Gelb — bei Last eigener Geocoder/Anbieter |
| NIBIS, ISRIC, BGR u. a. als Live-Dienste | Fair-Use, keine vertraglich zugesicherte Verfügbarkeit | Gelb — Ausfälle einplanen, ggf. Cache/Proxy |
| Bibliotheken (MapLibre BSD-3, togeojson BSD-2, shpjs MIT, html2pdf MIT, Turf MIT) | Lizenzhinweise beilegen | Grün |
| CARTO | inzwischen schlüsselpflichtig — **betrifft Version 1** | Rot für v1 |

**Vor dem Onlinestellen:**

1. **Kommerziell oder nicht entscheiden.** Bei kommerzieller Nutzung
   (auch Werbung, Abo, Beratungskunden): Open-Meteo-Abo abschließen,
   Sentinel-2 (EOX) entfernen, Esri-Satellit lizenzieren oder durch
   Landes-Orthofotos ersetzen.
2. **OpenStreetMap-Kachelserver aus der Basiskartenauswahl nehmen**, Nominatim
   nur mit sparsamer Nutzung oder durch einen Dienst mit Vertrag ersetzen.
3. **Quellenvermerke vollständig machen:** eine Seite „Quellen & Lizenzen" in
   der App (Lizenzname und Link je Quelle), dieselben Angaben im PDF; für
   Brandenburg das Abrufdatum ergänzen.
4. **Datenschutzerklärung aktualisieren:** alle aufgerufenen Drittanbieter
   (die Liste im Impressum-Dialog ist ergänzt), Übermittlung von IP-Adressen
   in die USA (NASA, AWS, Esri, Google, Cloudflare), Weitergabe der
   Feldmitte an Fachdienste beim Feldbericht. Bibliotheken besser selbst
   hosten statt über unpkg/cdnjs laden.
5. **Lokale Speicherung** (IndexedDB für Felder, Service-Worker-Cache) ist
   vom Nutzer ausgelöst bzw. technisch erforderlich; kein Tracking, daher
   kein Cookie-Banner — trotzdem in der Datenschutzerklärung nennen
   (erledigt).
6. **Haftungshinweis** zu Modell- und Katasterdaten beibehalten (Feldbericht
   ersetzt keine Bodenprobe, Katasterauszug ist kein amtlicher Nachweis).
7. **HTTPS-Hosting** (Service Worker und Standortfunktion brauchen es).
8. **Version 1** auf eine schlüsselfreie Basiskarte umstellen.
