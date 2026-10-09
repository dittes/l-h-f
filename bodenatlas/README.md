# BODENATLAS v2 — Soil Intelligence Console

Auf Englisch heißt die Anwendung **Soil Atlas**.

Boden-, Wasser-, Klima- und Agrardaten weltweit und für Deutschland auf einer
Karte — mit eigenen Feldern, die man zeichnet oder importiert, und einem
Feldbericht je Schlag. Deutsch und Englisch, am Telefon genauso bedienbar wie
am Desktop, **ohne einen einzigen API-Schlüssel**.

Die erste Version liegt unverändert eine Ebene höher (`../index.html`).

## Starten

```bash
cd bodenatlas && python3 -m http.server 8899
```

Dann `http://localhost:8899/v2/` öffnen. Ein HTTP-Server ist nötig für
Punktabfragen und den Kachel-Cache; unter `file://` läuft der Rest trotzdem.

## Was neu ist gegenüber v1

| | v1 | v2 |
|---|---|---|
| Kartenmaschine | Leaflet + MapLibre (nur Globus) | **eine** MapLibre-Karte: 2D, Globus, 3D-Gelände |
| Basiskarte | CARTO Dark Matter | OpenFreeMap (Vektor), basemap.de, Sentinel-2, Esri, OSM |
| Ebenen | 45 | **109** (+ Varianten: Tiefenstufen, Jahre, Szenarien), davon 9 Kataster-Ebenen |
| Sprachen | 14 (8 fertig) | Deutsch und Englisch, vollständig |
| Mobil | Leisten klappen seitlich ein | Bodenblätter, Navigation unten, 16-px-Eingaben |
| Felder | — | zeichnen, bearbeiten, importieren, exportieren, lokal speichern |
| Feldbericht | — | Bodenfeuchte, Wasserbilanz, SoilGrids-Profil, BGR, Bodenschätzung |
| Zeitachse | Monat/Jahr | zusätzlich Tagesdaten mit Datumsauswahl |

## Basiskarte ohne API-Schlüssel

**Befund:** CARTO (Basiskarte von v1) liefert ohne Schlüssel inzwischen
Kacheln mit dem Wasserzeichen „API KEY REQUIRED" — auch `dark_all`, die
Standardkarte von v1. Das betrifft die erste Version schon heute.

v2 nutzt deshalb als Standard **[OpenFreeMap](https://openfreemap.org/)**:
Vektorkacheln aus OpenStreetMap, kein Schlüssel, keine Registrierung, keine
Abrufgrenzen, kommerzielle Nutzung erlaubt (Attribution genügt). Drei Stile
sind eingebunden (Dunkel, Hell, Grau). Vorteil der Vektorkarte: Ortsnamen
liegen **über** den Fachebenen statt darunter.

Weitere Basiskarten, alle schlüsselfrei:

| Karte | Anbieter | Hinweis |
|---|---|---|
| basemap.de (Vektor) | BKG | amtlich, nur Deutschland, dl-de/by-2-0 |
| Sentinel-2 wolkenfrei 2023 | EOX | **CC BY-NC-SA 4.0 — nur nichtkommerziell** |
| Satellit | Esri World Imagery | Nutzungsbedingungen von Esri beachten |
| OpenStreetMap | OSMF | Tile Usage Policy: nur geringe Last |

Über Satellit und OSM legt v2 Ortsnamen, Straßen und Gewässer aus dem
OpenFreeMap-Vektorstil — ebenfalls schlüsselfrei.

Falls später ein Anbieter mit kostenlosem Schlüssel gewünscht ist (z. B.
**MapTiler** oder **Stadia Maps**, beide mit Free-Plan — Kontingent und
kommerzielle Nutzung vorher auf der Anbieterseite prüfen), genügt ein weiterer
Eintrag in `BASEMAPS` (`assets/js/catalog.js`) mit `style` auf deren
Stil-URL samt `?key=…`.

## Felder

**Zeichnen:** *Felder → Feld zeichnen*, dann Punkte auf die Karte setzen.
Schließen durch Antippen des ersten Punkts, Doppelklick, *Fertig* oder Enter.
*Rückgängig* (bzw. Backspace, ⌘Z) entfernt den letzten Punkt, Esc bricht ab.

**Form bearbeiten:** Eckpunkte ziehen; die kleinen Mittelpunkte ziehen fügt
eine Ecke ein; Doppelklick auf eine Ecke löscht sie. Funktioniert mit Maus und
Finger.

**Aus Flurstücken erstellen:** *Felder → Flurstücke wählen*, dann auf der
Karte ein oder mehrere Flurstücke anklicken (erneutes Klicken hebt die Auswahl
auf) und *Feld erstellen*. Benachbarte Flurstücke werden zu einer Fläche
verschmolzen (Turf.js, nur bei Bedarf geladen); Name, Flurstücksliste und
amtliche Fläche werden übernommen. Geometrien kommen aus den offenen
ALKIS-WFS von **NRW, Brandenburg, Hessen, Sachsen und Baden-Württemberg**
(getestet: Flächen < 1 % Abweichung zur amtlichen Fläche). Niedersachsens WFS
erlaubt keinen Browserzugriff (CORS), Thüringen und Bayern bieten keinen
passenden offenen WFS — dort helfen die eingeblendeten Grenzen beim Zeichnen.

**Flurstücksgrenzen beim Zeichnen:** Beim Zeichnen und Auswählen blendet v2
automatisch die Ebene *Flurstücke (alle offenen Länder)* ein. Sie nutzt je
nach Ort den passenden Landesdienst (NRW, NI, BB, TH, BY, HE, BW, SN);
Grenzen erscheinen je nach Land ab Zoom 15–18.

**Importieren:** *Datei laden* oder Datei auf die Karte ziehen.

| Format | Hinweise |
|---|---|
| GeoJSON (`.geojson`, `.json`) | WGS84; **ETRS89/UTM 32 und 33** (EPSG:25832/25833, auch mit Zonenvorsatz 32…) und Web-Mercator werden erkannt und umgerechnet |
| KML (`.kml`) | Google Earth, viele Farm-Apps |
| GPX (`.gpx`) | eine **abgelaufene, geschlossene Spur** (Anfang ≈ Ende) wird zur Fläche |
| Shapefile (`.zip`) | `.shp` + `.dbf` + `.prj` gezippt; Projektion aus der `.prj` — so exportieren FIONA, ELAN, profil und die meisten Ackerschlagkarteien |

Punkte und offene Linien werden übersprungen und gezählt. Name und Kultur
werden aus üblichen Attributen übernommen (`name`, `SCHLAG_NAME`, `FLIK`,
`KULTUR`, `NUTZUNG` …).

**Exportieren:** alle Felder oder ein einzelnes als GeoJSON mit Fläche, Umfang,
Kultur, Notizen, Farbe und den Originalattributen.

**Speicherung:** ausschließlich im Browser, in **IndexedDB** (Datenbank
`bodenatlas-v2`). Ist IndexedDB gesperrt (manche private Fenster), fällt v2 auf
`localStorage` zurück und sagt das in der Feldliste. Nichts wird an einen
Server übertragen — der Feldbericht sendet nur den **Mittelpunkt** an die
Fachdienste, nie die Grenze.

## Feldbericht

Wird beim Auswählen eines Feldes erzeugt, 3 Stunden am Feld zwischengespeichert
und baut sich Stück für Stück auf (Wetter nach ~0,3 s, Klimaarchiv nach ~4 s,
SoilGrids und NDVI nach 10–40 s). Kapitelleiste oben zum Springen.

| Kapitel | Quelle | Inhalt |
|---|---|---|
| Steckbrief & Kurzbewertung | alle | Kennkarten (Fläche, Höhe, Hangneigung, Bodenart, Acker-/Bodenzahl bzw. SQR, Niederschlag und Bodenfeuchte ggü. Mittel, NDVI) und automatisch formulierte Sätze nur aus vorhandenen Daten |
| Schlagkarte & Geometrie | Esri World Imagery, eigene Berechnung | Satellitenbild mit Grenze, **Seitenlängen in m**, Nordpfeil, Maßstab; Länge × Breite, Ausrichtung der Längsachse, längste Seite, Kompaktheit, Lage (Gemeinde, Kreis, Land über OSM Nominatim) |
| Aktuell | Open-Meteo | Bodenfeuchte und -temperatur in 4 Tiefen, 30 Tage zurück und 7 voraus, Diagramm |
| Witterung im Vergleich zu den Vorjahren | Open-Meteo Archiv (ERA5/ERA5-Land, ab 2015) | Kennwerttabelle bis zum selben Kalendertag (Niederschlag, Wasserbilanz, Temperatur, Wärmesumme, Regen-, Frost-, Hitzetage, letzter Frost) und **Verlaufskurven**: laufendes Jahr, Vorjahr, Mittel und Spanne 2015–Vorjahr für Niederschlagssumme, klimatische Wasserbilanz, Temperatur (7-Tage-Mittel), Wärmesumme und Bodenfeuchte 28–100 cm; Monatsniederschlag gegen Mittel |
| Vegetation | NASA ORNL DAAC, MODIS MOD13Q1 | NDVI-Verlauf (250 m, 16 Tage) laufendes Jahr und zwei Vorjahre |
| Relief & Hangneigung | AWS Terrain Tiles | Höhe min/Ø/max, **Höhenprofil** entlang Längs- und Querachse, Flächenanteile nach Hangneigung, Expositionsrose — im Browser aus dem Höhenmodell gerechnet |
| Kataster & Bodenschätzung | ALKIS der Länder (NRW, NI, BB, TH) | Flurstücke im Schlag (Gemarkungsnr., Flur, Flurstück, amtl. Fläche, Anteil), Klassenabschnitte mit Boden-/Ackerzahl, flächengewichtete Ackerzahl; in der Schlagkarte Katastergrenzen (auch BY, HE, BW) sowie Flurstücksnummern und Wertzahlen an den Abfragepunkten |
| Boden | GD NRW, LBEG, BGR, ISRIC SoilGrids | Bodenschätzung, BGR-Kennwerte, Texturdreieck, Körnung nach Tiefe, Profiltabelle |

Getestet: Hildesheimer Börde → Ackerzahl 97, 2,2 % mittlere Hangneigung,
Niederschlag 2026 bis Ende September 6 % unter dem Mittel 2015–2025.

Hinweis: Der ISRIC-Server lässt zeitweise einzelne Anfragen hängen; der Bericht
wiederholt Fehlgeschlagenes bis zu dreimal mit neuer URL.

### Feldbericht exportieren

Hervorgehobener Kasten *Feldbericht exportieren* oben im Bericht (rechte
Leiste) und im aufgeklappten Feldeintrag (linke Leiste). Sprache, Spaltenköpfe
und Zahlenformat folgen der eingestellten Oberflächensprache. Ist der Bericht
noch unvollständig, wartet der Export, bis alle Dienste geantwortet haben.

| Format | Inhalt |
|---|---|
| **CSV für Excel** | Kopfblock (Name, Fläche, Umfang, Kultur, Feldmitte, Abfragezeitpunkt), dann eine Zeile je Wert mit Abschnitt, Kenngröße, Tiefe, Wert, Einheit, Quelle, danach die Tageswerte Niederschlag/ET₀ (30 Tage zurück, 7 voraus). Deutsch: `;` und Dezimalkomma, Englisch: `,` und Dezimalpunkt; UTF-8 mit BOM, damit Excel Umlaute und Einheiten korrekt öffnet. |
| **PDF** | wird direkt im Browser erzeugt und heruntergeladen (A4, ohne Druckdialog): alle Kapitel, Grafiken und die große Schlagkarte, ohne Datenanhang. Braucht beim ersten Mal die Bibliothek html2pdf (cdnjs) und rund 10–20 s; alle eingebundenen Bilder (Esri, Kataster) liefern die dafür nötigen CORS-Freigaben. |

Dateiname: `bodenatlas-feldbericht-<feld>-<datum>.pdf|csv` bzw.
`soil-atlas-field-report-<field>-<date>.pdf|csv`. Die CSV enthält zusätzlich alle
Seitenlängen, Relief- und Klimakennwerte, Monatswerte, die NDVI-Reihe und die
Tageswerte des laufenden Jahres. Die Feldgrenze selbst
exportiert weiterhin *Grenze (GeoJSON)*.

## Zustand in der URL

```
?lang=de&scope=de&base=esri-sat&proj=globe&terrain=1&labels=0
&layers=bgr-wasser:0.6,ti-moor!torf,gibs-ndvi!evi@2025-06-01
&at=51.05,13.74,11,0,45&field=<feld-id>
```

`:` Deckkraft · `!` Variante · `@` Datum · `at` = Breite, Länge, Zoom, Drehung, Neigung.
`field` wählt ein lokal gespeichertes Feld aus (nur im selben Browser sinnvoll).

## Aufbau

```
index.html              Gerüst: Kopfzeile, Leisten, Karte, mobile Navigation
assets/css/app.css      Oberfläche; ab 900 px Breite abwärts mobiles Layout
assets/js/i18n.js       Oberflächentexte DE/EN, Impressum/Datenschutz, Drittanbieter
assets/js/catalog.js    Basiskarten, 100 Ebenen (zweisprachig), Kennzahlen, Diagramme
assets/js/geo.js        Fläche/Umfang/Schwerpunkt, UTM→WGS84, Dateiimport
assets/js/fields.js     Felder: IndexedDB, Zeichnen, Bearbeiten, Liste, Import/Export
assets/js/report.js     Feldbericht: Abfragen, Klimaauswertung, Darstellung, Export
assets/js/charts.js     SVG-Diagramme und Schlagkarte (App und Druckfassung)
assets/js/terrain.js    Schlaggeometrie, Höhenmodell, Hangneigung, Profile
assets/js/parcels.js    Flurstücke per WFS abrufen und zu Feldern verschmelzen
assets/js/app.js        Karte, Ebenen, Legende, Zeitachse, Punktabfrage, Suche, URL
sw.js                   Kachel-Cache (nicht für Live-Ebenen und Abfragen)
DATENQUELLEN.md         Recherche und Testergebnisse zu allen Quellen
```

Eine neue Ebene ist ein Eintrag in `LAYERS`; für die üblichen Dienste gibt es
Helfer (`sg`, `bgr`, `th`, `gibs`, `dwd`, `nrw`, `nibis`, `eea`), die
Legende, Attribution, Lizenz und Maßstabsgrenzen setzen. Nach Änderungen die
Versionsnummer `?v=` in `index.html` erhöhen, sonst liefert der Browser alte
Dateien aus dem Cache.

## Attribution

Die Kartenattribution unten rechts sammelt sich automatisch aus den aktiven
Quellen. BGR, BKG, GD NRW und LBEG verlangen Quellenangabe (dl-de/by-2-0),
ISRIC, Thünen, Global Forest Watch und JRC CC BY 4.0, EOX CC BY-NC-SA 4.0.

## Lizenzen

Welche Quellen frei nutzbar sind und was vor dem Onlinestellen zu tun ist,
steht in [DATENQUELLEN.md](DATENQUELLEN.md), Abschnitt 7.
