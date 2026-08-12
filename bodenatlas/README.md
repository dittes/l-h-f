# BODENATLAS

Ein Dashboard für Bodenzustand, Bodendegradation und landwirtschaftliche
Bodenkennwerte — **weltweit und deutschlandweit**, mit umschaltbaren Kartenebenen
aus offiziellen Fachdiensten.

Alle Kartendaten werden live als OGC-Dienste (WMS/WMTS) von den Originalquellen
geladen. Es liegen keine Datenkopien im Projekt.

## Starten

Wegen der Browser-Abfragen (`GetFeatureInfo`) über einen lokalen Server öffnen,
nicht per Doppelklick:

```bash
cd /Users/dittes/Documents/Bodenatlas && python3 -m http.server 8899
```

Dann `http://localhost:8899` aufrufen.

## Was das Tool kann

- **Zwei Ansichten** — *Karte* (2D, Leaflet) und *Globus* (3D-Kugel mit echter
  Globusprojektion, MapLibre GL). Beide zeigen dieselben Fachebenen; die Kugel
  dreht sich langsam von selbst und stoppt, sobald man sie anfasst.
- **Zwei Maßstäbe** — Umschalter *Welt* / *Deutschland*; Layerkatalog, Kennzahlen
  und Diagramm wechseln mit.
- **45 Kartenebenen** (14 global, 31 Deutschland) in sechs Gruppen:
  Bodenkohlenstoff & Humus, Degradation & Erosion, Bodeneigenschaften,
  Wasserhaushalt & Klima, Landwirtschaft & Nutzung, Kontext.
- **14 Sprachen** über das Flaggen-Menü in der Kopfzeile. Übersetzt sind
  Oberfläche, alle Ebenennamen und -beschreibungen, Kennzahlen, Diagramme
  sowie Impressum und Datenschutzerklärung. Quellen-, Lizenz- und
  Institutionsangaben bleiben in der Originalsprache. Die Wahl merkt sich der
  Browser; ohne gespeicherte Wahl entscheidet die Browsersprache.

  **Fertig:** Deutsch, English, Español, Français, Português, Русский,
  Türkçe, 中文.
  **Auswählbar, Übersetzung folgt** (im Menü mit „EN" markiert, Oberfläche
  erscheint solange auf Englisch): हिन्दी, العربية, বাংলা, اردو, Indonesia, 日本語.
  Arabisch und Urdu schalten die Leisten zusätzlich auf Rechts-nach-links um.
- **Ortssuche** über OpenStreetMap/Nominatim — Stadt, Region oder Land eingeben,
  das Tool fliegt hin (Zoomstufe aus der Ausdehnung des Treffers abgeleitet) und
  setzt eine pulsierende Markierung. Funktioniert in Karte und Globus.
- **Ortsnamen auf der Karte** — zuschaltbare Beschriftungsebene über allen
  Fachdaten, Schalter *Namen* in der Kopfzeile.
- **Kachel-Cache** — ein Service Worker legt geladene Kacheln lokal ab
  (max. 2.500, ältere fallen heraus). Gemessen: 12 BGR-Kacheln kalt 514 ms,
  aus dem Cache 8 ms. Der Zähler in der Kopfzeile zeigt den Füllstand,
  ein Klick darauf leert ihn.
- **Impressum & Datenschutz** — Dialog unten rechts, mit Auflistung aller
  Drittanbieter, deren Dienste der Browser aufruft.

## Zustand in der URL

Jeder Zustand lässt sich verlinken; die Adresszeile wird laufend
mitgeschrieben und beim Aufruf wieder eingelesen.

```
?lang=fr&scope=de&view=globe&base=esri-sat&labels=0
&layers=bgr-wasser:0.6,ti-moor!geonode:ti_kulisse_final_torfmaechigkeit,gibs-ndvi@2019-06-01
&at=51.0504,13.7373,11
```

| Parameter | Bedeutung |
|---|---|
| `lang` | Sprachcode, z. B. `de`, `en`, `tr`, `zh` |
| `scope` | `welt` oder `de` |
| `view` | `2d` (Vorgabe) oder `globe` |
| `base` | Basiskarte: `carto-dark`, `carto-void`, `esri-sat`, `bkg-de`, `osm` |
| `labels` | `0` blendet die Ortsnamen aus |
| `layers` | Ebenen-IDs mit Komma; `:` Deckkraft, `!` Stil, `@` Zeitpunkt |
| `at` | `breite,länge,zoom` |

Ist `layers` gesetzt, ersetzt die Liste die Startauswahl vollständig — auch
eine leere Liste (`layers=`) ist damit ausdrückbar.
- **Layersteuerung** — Ein/Aus, Deckkraft, bei mehreren Datensätzen zusätzlich
  eine Darstellungsauswahl (z. B. Anbaujahr 2011–2021, Torfmächtigkeit statt
  Moorkulisse).
- **Zeitachse** für Zeitreihen-Layer (MODIS NDVI monatlich seit 2000,
  Landbedeckung jährlich).
- **Punktabfrage** — Klick in die Karte fragt alle aktiven Layer per
  `GetFeatureInfo` ab und zeigt die Sachwerte; bei Diensten ohne
  Browser-Freigabe gibt es einen Direktlink. Nur in der 2D-Ansicht.
- **Legenden** live aus den Diensten (`GetLegendGraphic`).
- **Abdeckungshinweise** — zeigt eine aktive Ebene gerade nichts, steht der Grund
  im Layereintrag: Datengebiet außerhalb des Ausschnitts (mit Zoom-Knopf) oder
  Maßstabsgrenze des Dienstes überschritten.
- **Kennzahlen und Diagramm** mit Quellenangabe je Wert.
- **Volltextsuche** über alle Layer, Beschreibungen und Quellen.
- **Metadaten je Layer** — Quelle, Auflösung, Stand, Modell, Lizenz, Endpunkt
  (Layernamen aufklappen).

## Datenquellen

ISRIC SoilGrids 2.0 · BGR · Thünen-Institut (Thünen-Atlas, BZE-LW,
Moorbodenkulisse) · NASA EOSDIS GIBS · EEA/Copernicus · BKG · Destatis · FAO ·
UNCCD

Die vollständige Recherche mit getesteten Endpunkten, Layernamen, Lizenzen,
Kennzahlen-Belegen und einer Bewertung dessen, was noch fehlt, steht in
[DATENQUELLEN.md](DATENQUELLEN.md).

## Aufbau

```
index.html                  Layout und Panels
assets/css/atlas.css        Design und Animationen
assets/js/i18n.js           Sprachregister, deutsche Basissprache, Drittanbieterliste
assets/i18n/<code>.js       je eine Sprachdatei, wird erst bei Auswahl nachgeladen
assets/js/catalog.js        Datenkatalog: Layer, Endpunkte, Metadaten, Kennzahlen (deutsch)
assets/js/app.js            Karte, Layerverwaltung, Abfrage, Zeitachse, Ortssuche, Sprache
assets/js/globe.js          3D-Globus (MapLibre), Umsetzung WMS/WMTS → Rasterquellen
sw.js                       Service Worker für den Kachel-Cache
DATENQUELLEN.md             Recherchebericht
```

Eine neue Ebene braucht einen Eintrag in `catalog.js` (deutsch) und je einen
Eintrag unter `layers` in den Sprachdateien. Fehlt ein Text, greift die Kette
gewählte Sprache → Englisch → Deutsch, ohne Fehler.

**Eine fehlende Sprache ergänzen:** `assets/i18n/en.js` kopieren, Werte
übersetzen, `label`/`flag`/`dir` setzen und den Code in `LANGS_READY`
(`assets/js/i18n.js`) eintragen. Vollständigkeit prüfen:

```bash
node -e "global.I18N={};const fs=require('fs');for(const f of fs.readdirSync('assets/i18n'))eval(fs.readFileSync('assets/i18n/'+f,'utf8'));for(const c of Object.keys(I18N))console.log(c,Object.keys(I18N[c].ui).length,Object.keys(I18N[c].layers).length)"
```

Erwartet werden 80 Oberflächenschlüssel und 45 Ebenen je Sprache.

Der Kachel-Cache braucht einen HTTP-Server — per `file://` geöffnet registriert
sich kein Service Worker, alles andere funktioniert dort trotzdem.
Animationen respektieren `prefers-reduced-motion`.

## Geschwindigkeit

- **MapLibre wird erst geladen, wenn der Globus zum ersten Mal geöffnet wird.**
  Das nimmt rund 1,0 MB (940 kB Skript + 69 kB CSS) aus dem Startpfad; der
  Anwendungscode selbst wiegt zusammen 150 kB.
- **`preconnect` auf die vier wichtigsten Kachel-Hosts** — DNS-Auflösung,
  TCP- und TLS-Handshake laufen schon während des Parsens.
- **`updateWhenZooming: false`** — beim Zoomen wird kein Zwischensatz Kacheln
  nachgeladen; das spart pro Zoomschritt einen kompletten Kachelsatz je
  aktiver Ebene.
- **Kachel-Cache im Service Worker** (siehe oben) — wiederholte Ansichten
  kommen ohne Netzzugriff aus.
- Gemessen im laufenden Betrieb: `DOMContentLoaded` nach 265 ms,
  Globus einsatzbereit 125 ms nach dem Umschalten.

Neue Ebenen kommen ausschließlich in `catalog.js` dazu — für WMS genügen
`url`, `params.layers` und optional `styles`; die Hilfsfunktionen `soilgrids()`,
`bgr()` und `thuenen()` setzen Legende, Attribution und Lizenz automatisch.

## Attribution

Bei Weitergabe von Karten oder Abbildungen die Quellenangaben aus der
Karten-Attribution übernehmen — BGR und BKG (dl-de/by-2-0) verlangen das
ausdrücklich, ISRIC und Thünen-Institut stehen unter CC BY 4.0.
