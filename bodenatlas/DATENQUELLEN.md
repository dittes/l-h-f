# Bodenatlas — Datenrecherche

Vollständige Bestandsaufnahme der Datenquellen für ein Boden-Dashboard mit
weltweiter und deutschlandweiter Abdeckung zu **Bodendegradation** und
**landwirtschaftlichen Bodenkennwerten**.

Alle unter „Integriert" gelisteten Dienste wurden gegen die Live-Endpunkte
getestet (`GetCapabilities` + `GetMap`, teils `GetFeatureInfo`) — Layernamen,
Stilnamen und CRS-Unterstützung sind verifiziert, nicht geraten.

---

## 1. Integrierte Dienste (live im Tool)

### 1.1 Global — ISRIC SoilGrids 2.0

Der De-facto-Standard für globale Bodeneigenschaften: Machine-Learning-Vorhersagen
aus ~240.000 Bodenprofilen (WoSIS) plus 400 Kovariaten.

| Merkmal | Wert |
|---|---|
| Endpunkt | `https://maps.isric.org/mapserv?map=/map/<eigenschaft>.map` |
| Protokoll | WMS 1.1.1/1.3.0, WCS (für Subsets/Modellierung) |
| Auflösung | 250 m, 6 Tiefenstufen (0–5, 5–15, 15–30, 30–60, 60–100, 100–200 cm) |
| CORS | ja (`Access-Control-Allow-Origin: *`) — Browser-Abfrage möglich |
| Lizenz | CC BY 4.0 |

Integrierte Eigenschaften: `ocs` (C-Vorrat 0–30 cm), `soc` (C-Gehalt), `phh2o`,
`clay`, `sand`, `nitrogen`, `bdod` (Lagerungsdichte), `cec`, `wrb`
(Bodentypen, Layer `MostProbable`).

Jede Eigenschaft liegt zusätzlich als `_Q0.05`, `_Q0.5`, `_Q0.95` und
`_uncertainty` vor — für eine Unsicherheitsdarstellung direkt nutzbar.

**Warum zentral:** einzige global lückenlose, quantitative Bodendatenbasis mit
offenem Kartendienst. Alles andere Globale ist entweder Download-only oder grob.

### 1.2 Global — NASA EOSDIS GIBS

| Layer | Zweck |
|---|---|
| `MODIS_Terra_L3_NDVI_Monthly` | Landproduktivität, monatlich seit 2000 (~1 km) |
| `MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual` | Landbedeckungsklassen, jährlich 2001–2024 (500 m) |
| `MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day` | Landoberflächentemperatur, Monatsmittel seit 2000 (~5 km) |
| `SMAP_L4_Analyzed_Root_Zone_Soil_Moisture` | **Bodenfeuchte im Wurzelraum 0–100 cm**, 9 km, täglich seit 2015 |

Die SMAP-Ebene ist die einzige weltweit tagesaktuelle Bodenfeuchtegröße mit
offenem Kacheldienst — der Frühindikator, der dem Atlas bis dahin fehlte.
Geprüft und verworfen: `MODIS_Combined_Thermal_Anomalies_All` (Feuer) liegt nur
als Vektorkachel vor, `MODIS_Terra_L3_EVI_Monthly` ist gegenüber NDVI redundant.

WMTS in EPSG:3857, `GoogleMapsCompatible_Level7/8`, keine Registrierung, gemeinfrei.
Diese beiden Ebenen bilden zusammen **zwei der drei Teilindikatoren von
SDG 15.3.1** ab (Landproduktivität, Landbedeckungswandel); der dritte
(SOC-Änderung) kommt über SoilGrids/GSOCmap.

### 1.3 Deutschland — BGR (Bundesanstalt für Geowissenschaften und Rohstoffe)

Basis: `https://services.bgr.de/wms/boden/<dienst>/`

| Dienst | Layer | Inhalt |
|---|---|---|
| `bodengefaehrdungen` | 5 | Potenzieller Ackerbodenabtrag durch Wasser, t/(ha·a), **ABAG** |
| `bodengefaehrdungen` | 3 / 4 / 2 | R-Faktor (Niederschlagserosivität), K-Faktor (Erodierbarkeit), S-Faktor (Hangneigung) |
| `bodengefaehrdungen` | 0 / 1 | Erodierbarkeit durch Wind, potenzielle Winderosionsgefährdung |
| `pegwind1000` | 1 / 3 | Winderosion nach DIN 19706 (eigenständiger Dienst) |
| `sqr1000` | 32 | **Ackerbauliches Ertragspotenzial (Soil Quality Rating)** |
| `nfkwe1000` | 0 | Nutzbare Feldkapazität im effektiven Wurzelraum (mm) |
| `boart1000ob` | 0 | Bodenarten der Oberböden |
| `buek1000de` | 0 | Bodenübersichtskarte 1:1.000.000 |
| `bgl5000` | 0 | Bodengroßlandschaften |
| `bodeneigenschaften` | 1 / 0 | **Gehalt an organischer Substanz im Oberboden**, physiologische Gründigkeit |
| `bodenwasserhaushalt` | 1 / 5 / 4 / 3 / 6 / 8 | Pflanzenverfügbares Wasser im Sommer, **Sickerwasserrate**, **Oberflächenabfluss auf Ackerflächen**, Grundwassertiefstand, Luftkapazität, effektive Durchwurzelungstiefe |

Die beiden letzten Dienste stammen aus der Recherche im
[BGR-Geoportal](https://geoportal.bgr.de/mapapps/resources/apps/geoportal/index.html?lang=de#/geoviewer)
und sind die inhaltlich ergiebigsten des ganzen BGR-Angebots: `bodeneigenschaften`
verbindet die BÜK1000N mit über 9.000 Bodenprofilen und der Landnutzung,
`bodenwasserhaushalt` ergänzt Reliefdaten aus dem DGM und Klimadaten. Sie
liefern mit dem Humusgehalt und der Sickerwasserrate genau die beiden Größen,
die bundesweit sonst nur als Punktdaten vorliegen.

Weiter geprüft, aber nicht eingebunden: `buek3000` (gröber als BÜK1000, kein
Mehrwert) und die BÜK200-Blätter (55 Einzel-Layer, siehe unten).

EPSG:3857 wird unterstützt; `GetFeatureInfo` liefert `application/geo+json`
(nicht `application/json`) mit Pixelwert — CORS wird korrekt gespiegelt.

**Nicht integriert, bewusst:** `buek200` (BÜK200, 1:200.000) — der Dienst
publiziert 55 einzelne Blatt-Layer statt einer nahtlosen Ebene. Für eine
Detailstufe müsste blattweise nachgeladen werden; lohnt erst bei
Regionalanalysen.

### 1.4 Deutschland — Thünen-Institut (Thünen-Atlas)

GeoServer: `https://atlas.thuenen.de/geoserver/wms` — CORS erlaubt.
**Achtung:** Viele thematische Darstellungen sind *Stile*, nicht eigene Layer.
Die im Katalog sichtbaren Namen wie `geonode:Moorbodenkulisse` sind
`<Style>`-Namen; der zugehörige Layer heißt anders.

| Layer | Stil | Inhalt |
|---|---|---|
| `geonode:bze_lw_standorte_verschleiert` | `geonode:bze_lw_grundwasser` | **BZE-LW**: C-Vorrat je Standort, Mg/ha |
| `geonode:ti_kulisse_kat_final_v10` | `geonode:Moorbodenkulisse` u. a. | **Moorbodenkulisse** (+ Torfmächtigkeit, Genese, Abmoorigkeit, Tiefumbruch, Substrat) |
| `geonode:pH_map_0_30`, `geonode:pH_map_30_100` | — | Boden-pH Ober-/Unterboden |
| `geonode:levl_2016_lau2` | `geonode:tierkonzentration…` | Tierkonzentration je Gemeinde |
| `geonode:levl_2020_lau2_v2022` | `geonode:lw_2020` | Anteil landwirtschaftlicher Nutzfläche |
| `geonode:waldatlas_bze_v_bze_c_vorrat1` | — | Waldboden-Kohlenstoff (BZE Wald) |

**Nur lokal — geprüft und im Tool gekennzeichnet:** Die Anbauflächen-Ebenen
(`geonode:Anbauflaechen_2011_20210` mit Jahresstilen und dem Stil
`Anzahl_der_Fruchtwechsel_2011-2021`), `geonode:Anbauflaechen_Mit_Faktor_C0`
und `geonode:ABAG_Landnutzung` decken **nicht Deutschland** ab, sondern nur den
Thünen-Demonstrationsbetrieb **Mustergut Tellow** in Mecklenburg-Vorpommern
(12,41–12,57 °O / 53,75–53,89 °N, rund 6 × 7 km). Das steht nur in der
`EX_GeographicBoundingBox` der Capabilities, nicht in Titel oder Beschreibung —
wer sie bundesweit einbindet, bekommt leere Kacheln. Im Tool sind sie orange als
regional markiert und haben einen „Zum Datengebiet zoomen"-Knopf.

Eine **bundesweite schlagscharfe Anbaukarte gibt es im Thünen-Atlas nicht als
WMS.** Die deutschlandweiten Agrardaten liegen dort als Gemeinde-/Kreisaggregate
der `levl_*`-Serie (Agrarstrukturerhebung 1999–2020) vor — genau die zwei oben
gelisteten Ebenen. Für schlagscharfe Nutzung führt der Weg über die
InVeKoS-Daten der Länder (siehe Abschnitt 2).

**Die BZE-LW ist der Kerndatensatz** für deutsche Ackerböden: 3.104 Standorte
im 8×8-km-Raster, beprobt 2011–2018 bis 1 m Tiefe, Wiederholung im
10-Jahres-Abstand. Der Kerndatensatz liegt zusätzlich als Download auf OpenAgrar
(CC BY 4.0) — für Auswertungen jenseits der Karte der richtige Weg.

Weitere im Atlas verfügbare, hier nicht eingebundene Ebenen: Treibhausgas- und
Luftschadstoffemissionen der Landwirtschaft je Kreis
(`geonode:nh3_emissions_3D_2026`, `geonode:n2o_emisssions_3BJ_2026_default`,
`geonode:emissions_co2_eq_THG_lulucf_2026`), Biotopkartierung, Waldatlas-Ökologie.

### 1.5 Ortsnamen und Ortssuche

- **Beschriftung:** CARTO `dark_only_labels` als eigene Kachelebene über allen
  Fachdaten (Leaflet-Pane `labels`, z-Index 650). Auf dem Globus erst ab
  mittlerem Maßstab eingeblendet — in der Weltansicht wäre die Kugel sonst von
  wiederholten Länderlabels zugepflastert.
- **Geokodierung:** OpenStreetMap **Nominatim**
  (`nominatim.openstreetmap.org/search`, CORS erlaubt, `accept-language=de`).
  Die Zoomstufe wird aus der `boundingbox` des Treffers abgeleitet, damit ein
  Land grob und eine Adresse nah angeflogen wird. Nominatim erlaubt maximal
  eine Anfrage pro Sekunde — die Eingabe ist deshalb um 450 ms entprellt und
  veraltete Antworten werden verworfen.

### 1.6 Kontext

- **EEA / Copernicus CORINE Land Cover 2018** —
  `https://image.discomap.eea.europa.eu/arcgis/services/Corine/CLC2018_WM/MapServer/WMSServer`,
  100 m, 44 Klassen, EU-weit. **Zwei Layer gemeinsam anfordern: `12,13`.**
  Layer 12 ist die Rasterfassung und rendert nur bei Maßstäben kleiner als
  1:236.235, Layer 13 die Vektorfassung nur darunter — einzeln ist also immer
  eine Hälfte des Zoombereichs leer. Die Layer 1–11 sind französische
  Überseegebiete (Guadeloupe, Guyane, Martinique, Mayotte, Réunion), nicht Europa.
- **BKG** — `wms_vg250` (Verwaltungsgrenzen) und
  `wmts_basemapde` (basemap.de Rasterkacheln, dl-de/by-2-0) als deutsche Basiskarte.

---

## 2. Geprüft, aber nicht als Kartendienst nutzbar

Diese Quellen sind fachlich erstklassig, liefern aber keinen offenen WMS/WMTS.
Sie sind der natürliche nächste Ausbauschritt — jeweils per Download und
lokaler Kachelvorbereitung (COG/Vector Tiles).

| Quelle | Inhalt | Warum nicht direkt |
|---|---|---|
| **JRC/ESDAC GloSEM** (Borrelli et al.) | Globale Wassererosion 2001/2012/2070, 250 m → 25 km, RUSLE-Faktoren einzeln | GeoTIFF-Download nach Registrierung, kein OGC-Dienst |
| **JRC/ESDAC RUSLE2015** | Bodenerosion Europa, 100 m, Referenzjahr 2010 | dito |
| **JRC/ESDAC LUCAS Topsoil** | ~27.000 Bodenproben EU (2009/2015/2018): C, N, P, K, pH, Textur, Biodiversität | Punktdaten als Download; ideal für Validierung |
| **FAO GSOCmap / GLOSIS** | Globaler SOC-Vorrat 0–30 cm, 1 km, aus nationalen Datensätzen | `data.apps.fao.org` liefert 403 für externe Clients; GeoTIFF-Download über FAO-Katalog |
| **Trends.Earth / UNCCD SDG 15.3.1** | Anteil degradierter Landfläche 2015–2023 gegen Baseline 2000–2015, One-out-all-out | Zenodo-Download (DOI 10.5281/zenodo.17079487), QGIS-Plugin |
| **HWSD 2.0 / WoSIS** | Harmonisierte Weltbodendatenbank, Rohprofile | Datenbank-Downloads, kein Renderdienst |
| **Copernicus HRL Imperviousness** | Bodenversiegelung Europa, 10/100 m, 2006–2018 | Registrierung bei land.copernicus.eu erforderlich |
| **InVeKoS / IACS-Feldblöcke** | Schlaggenaue Nutzungsdaten der Länder, jährlich | Je Bundesland eigenes Portal, uneinheitliche Lizenz; teils offen (z. B. NRW, NI, BB) |
| **Bodenschätzung / Ackerzahl** | Amtliche Ertragsmesszahlen, parzellenscharf | Ländersache, überwiegend gebührenpflichtig oder eingeschränkt |
| **Landesbodendienste** | LfU Bayern, LUIS Sachsen, LBGR Brandenburg, NIBIS Niedersachsen: BK50, Erosionsgefährdung, Humus | Sehr gute WMS, aber je Land eigene Layernamen — 16 Integrationen statt einer |
| **UBA / Nitratbericht** | Nitrat im Grundwasser, EUA-Messnetz | Berichte und Tabellen, Karten nur als Abbildung |
| **UFZ-Dürremonitor** | Bodenfeuchte täglich, Deutschland | Kein offener OGC-Endpunkt (403) |
| **Destatis / BMEL-Statistik** | Flächenerhebung, Agrarstrukturerhebung, Düngemitteleinsatz | Tabellen (GENESIS-API) — als Kennzahlen integriert, nicht als Karte |
| **Natural Earth** | Physische Vektordaten, Schummerung, weltweit | reiner Download |
| **USGS Earth Explorer** | Landsat, ASTER- und SRTM-Höhenmodelle, Landbedeckung | Download nach Anmeldung |
| **NASA SEDAC** | Bevölkerungsraster, Landnutzung | Viewer und Download, kein offener Kacheldienst |
| **UNEP Environmental Data Explorer** | über 500 Umweltvariablen | eigenes Portal, keine OGC-Schnittstelle |
| **NASA Earth Observations (NEO)** | 50+ Klimadatensätze als Bilder | JPEG/GeoTIFF-Download; die gleichen Größen liegen über GIBS als Kacheldienst vor und sind von dort eingebunden |
| **FAO GeoNetwork** | Landwirtschaft, Ernährungssicherheit, Fischerei | Katalog mit uneinheitlichen Diensten, FAO-Endpunkte antworten externen Clients mit 403 |

Die Durchsicht der bei
[gisgeography](https://gisgeography.com/best-free-gis-data-sources-raster-vector/)
gelisteten Portale ergab: für ein Live-Dashboard bringen sie nichts Neues.
Fast alle sind Download-Archive; wo sie Kacheldienste haben (NEO), liefert
NASA GIBS dieselben Daten in besserer Form. Der Gewinn dieser Runde kam
vollständig aus dem BGR-Geoportal.

---

## 3. Verwendete Kennzahlen und ihre Quellen

**Weltweit**

| Kennzahl | Wert | Quelle |
|---|---|---|
| Anteil degradierter Böden | 33 % | FAO, *Status of the World's Soil Resources* |
| Neu degradierte Fläche | 100 Mio. ha/Jahr | UNCCD, *Global Land Outlook 2* (2022) |
| Globaler Bodenabtrag durch Wasser | 35,9 Pg/Jahr (2012), +2,5 % ggü. 2001 | Borrelli et al., GloSEM (JRC/ESDAC) |
| Anteil degradierter Landfläche | 20–40 % | UNCCD, *Global Land Outlook 2* |

**Deutschland**

| Kennzahl | Wert | Quelle |
|---|---|---|
| C-Vorrat Ackerböden 0–30 cm | 61 t/ha (Grünland: 88 t/ha) | Thünen-Institut, BZE-LW |
| C-Vorrat Gesamtprofil | Acker 96 t/ha, Grünland 136 t/ha | Thünen-Institut, BZE-LW |
| Organische Böden | 1,93 Mio. ha, ~92 % entwässert | Thünen-Institut, Moorbodenkulisse |
| Emissionen entwässerter Moore | 53 Mt CO₂e ≈ 7 % der deutschen Gesamtemissionen | Thünen-Institut, Moorbodenmonitoring |
| Zuwachs Siedlungs- und Verkehrsfläche | 50 ha/Tag (Mittel 2021–2024) | Destatis, Flächenerhebung |
| Ziel Nachhaltigkeitsstrategie | < 30 ha/Tag bis 2030 | Bundesregierung |

---

## 4. Bewertung: was fehlt einem vollständigen Bodenatlas

Nach Wirkung sortiert:

1. **SDG-15.3.1-Statuskarte** (Trends.Earth). Die einzige international
   abgestimmte Aussage darüber, *ob* eine Fläche degradiert ist — alles im Tool
   Vorhandene zeigt Zustände und Gefährdungen, nicht den offiziellen Indikator.
2. **GloSEM** als globales Pendant zur deutschen ABAG-Karte. Ohne sie ist
   Wassererosion nur für Deutschland quantifiziert.
3. **Zeitreihe der Humusveränderung.** Die BZE-LW-Wiederholung (ab ~2021)
   liefert erstmals Änderungsraten statt Zustände; bis zur Veröffentlichung
   bleibt es bei einer Momentaufnahme.
4. **Schlaggenaue InVeKoS-Daten** für die Länder, die sie offen stellen. Das
   ist der Sprung von 250-m-Rastern auf Bewirtschaftungseinheiten.
5. **Bodenversiegelung** (Copernicus HRL) — Flächenverbrauch ist im Dashboard
   bisher nur Kennzahl, nicht Karte.
6. **Nährstoffbilanzen und Nitrat im Grundwasser** — der Bogen von
   Tierkonzentration zu Gewässerbelastung fehlt kartografisch.

---

## 5. Technische Hinweise

- **Achsenreihenfolge:** WMS 1.3.0 kehrt bei geografischen CRS die Achsen um.
  Das Tool spricht durchgängig **WMS 1.1.1 mit `srs=EPSG:3857`** — damit
  entfällt die Fallstrick-Klasse komplett.
- **CORS:** ISRIC, Thünen und BGR liefern die nötigen Header für
  `GetFeatureInfo` im Browser. Für Dienste ohne CORS bietet das Tool einen
  Link „Rohabfrage im Dienst öffnen".
- **Info-Formate:** BGR unterstützt `application/geo+json`, nicht
  `application/json`. Das Tool probiert `geo+json` → `json` → `text/plain`
  nacheinander durch.
- **Maßstabsgrenzen sind der häufigste Grund für leere Ebenen.** Zwei Fälle
  traten hier auf und sind beide abgefangen:
  - **Alle BGR-Bodendienste** tragen `MinScaleDenominator 94494` — ab **Zoom 13**
    liefern sie nur noch vollständig transparente Kacheln (888 Byte). Gemessen
    über der Magdeburger Börde: Zoom 10 → 9.734 Byte, Zoom 12 → 1.775 Byte,
    Zoom 13 → 888 Byte. Das Tool setzt deshalb `maxNativeZoom: 12`; darüber wird
    die letzte echte Zoomstufe hochskaliert statt ins Leere zu laufen. Genau
    dieser Effekt lässt eine Ebene nach einer Ortssuche (die auf Zoom 11–13
    zoomt) scheinbar verschwinden.
  - **CORINE** verteilt Raster- und Vektorfassung auf zwei Layer mit
    komplementären Maßstabsbereichen — siehe Abschnitt 1.6.
  - ISRIC SoilGrids und die Thünen-Ebenen haben **keine** Maßstabsgrenzen und
    liefern bis Zoom 16 durchgehend Inhalte.
- **Abdeckung immer aus den Capabilities prüfen.** Ein Layer im Katalog eines
  bundesweiten Portals ist nicht automatisch bundesweit — die
  `EX_GeographicBoundingBox` ist die einzige verlässliche Angabe (siehe
  Tellow-Fall oben). Alle 23 Deutschland-Ebenen des Tools wurden einzeln auf
  Ausdehnung und Renderergebnis getestet.

### 5.1 Globus-Ansicht

Der 3D-Globus läuft auf **MapLibre GL JS 5.6** mit
`setProjection({type:'globe'})`. Da alle Fachebenen Rasterdienste sind, genügt
eine Umsetzung auf MapLibre-Rasterquellen:

- **WMS** → `tiles: [<endpunkt>?…&bbox={bbox-epsg-3857}]` mit `tileSize: 256`.
  MapLibre füllt den Platzhalter je Kachel, der Dienst muss nichts können, was
  er nicht ohnehin kann.
- **WMTS** → dieselbe Kachelvorlage wie in Leaflet; `{z}/{x}/{y}` versteht
  MapLibre unverändert.
- **Zoomumrechnung:** MapLibre rechnet mit 512-px-Kacheln, Leaflet mit 256 px.
  Derselbe Maßstab entspricht `maplibreZoom = leafletZoom − 1`.
- **Leaflet-Platzhalter entfernen:** `{s}` (Subdomain) muss zu mehreren
  Kachel-URLs aufgelöst und `{r}` (Retina) gestrichen werden — sonst fordert
  MapLibre Adressen wie `…/22{r}.png` an und die Basiskarte bleibt schwarz.
- **Eigendrehung:** kleine Schritte pro Frame per `jumpTo`, nicht `easeTo` —
  eine Kameraanimation würde jede laufende `flyTo`-Fahrt abbrechen und
  mittendrin einfrieren.
- Die Punktabfrage bleibt der 2D-Karte vorbehalten: `GetFeatureInfo` braucht
  eine ebene BBOX plus Pixelkoordinate, die es auf der Kugel nicht gibt.

### 5.2 Kachel-Cache

Ein Service Worker (`sw.js`) fängt ausschließlich Anfragen an die neun bekannten
Kachel-Hosts ab und beantwortet sie cache-first; alles andere läuft unberührt
durch. Maximal 2.500 Einträge, ältere werden verworfen. Der Cache überlebt das
Neuladen der Seite. Gemessen an zwölf BGR-SQR1000-Kacheln: **514 ms kalt,
8 ms aus dem Cache**. Voraussetzung ist ein HTTP-Server — unter `file://`
registriert sich kein Service Worker.
- **Attribution ist Pflicht:** BGR verlangt Quellenangabe, BKG die
  dl-de/by-2-0-Nennung, ISRIC/Thünen CC BY 4.0. Alle Angaben stehen in der
  Karten-Attribution und im Layer-Metadatenblock.

---

## 6. Quellen

- [ISRIC SoilGrids](https://soilgrids.org) · [Dokumentation](https://docs.isric.org/globaldata/soilgrids/)
- [BGR — Boden](https://www.bgr.bund.de/DE/Themen/Boden/boden_node.html)
- [Thünen-Atlas](https://atlas.thuenen.de/) · [BZE-LW](https://www.thuenen.de/de/fachinstitute/agrarklimaschutz/projekte/bodenzustandserhebung-landwirtschaft-bze-lw) · [Moorbodenmonitoring](https://www.thuenen.de/de/fachinstitute/waldoekosysteme/arbeitsbereiche-neu/bodenschutz-und-waldzustand/moorbodenmonitoring)
- [FAO Global Soil Partnership / GSOCmap](https://www.fao.org/global-soil-partnership/pillars-action/4-information-and-data-new/global-soil-organic-carbon-gsoc-map/en/)
- [JRC ESDAC — Global Soil Erosion](https://esdac.jrc.ec.europa.eu/themes/global-soil-erosion) · [RUSLE2015](https://esdac.jrc.ec.europa.eu/content/soil-erosion-water-rusle2015) · [LUCAS Topsoil](https://esdac.jrc.ec.europa.eu/content/lucas-topsoil-survey-methodology-data-and-results)
- [UNCCD — SDG 15.3.1](https://knowledge.unccd.int/ldn/ldn-monitoring/sdg-indicator-1531/sdg1531-data) · [Trends.Earth-Datensätze (Zenodo)](https://zenodo.org/records/17079487)
- [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/)
- [EEA CORINE Land Cover](https://land.copernicus.eu/pan-european/corine-land-cover)
- [Destatis — Flächennutzung](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Landwirtschaft-Forstwirtschaft-Fischerei/Flaechennutzung/_inhalt.html)
- [BKG Geodatenzentrum](https://gdz.bkg.bund.de/)
