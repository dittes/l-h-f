/* ==================================================================
   BODENATLAS — Mehrsprachigkeit (de · fr · es)
   Deutsch ist die Basissprache und steht im Katalog; hier stehen die
   Übersetzungen der Oberfläche, der Ebenennamen und der Kennzahlen.
   Quellenangaben, Lizenzen und Institutionsnamen bleiben bewusst in
   der Originalsprache — sie sind Eigennamen.
   ================================================================== */

const I18N = {

  /* =============================================================== DEUTSCH */
  de: {
    label: 'Deutsch',
    ui: {
      tagline: 'Soil Intelligence Console',
      scopeWelt: 'Welt', scopeDe: 'Deutschland',
      view2d: 'Karte', viewGlobe: 'Globus',
      placeSearch: 'Ort suchen · Stadt, Region, Land',
      layerSearch: 'Layer suchen · z. B. Erosion, Humus, Moor',
      btnLayers: 'Layer', btnData: 'Daten', btnBase: 'Basis',
      btnLabels: 'Namen', btnInspect: 'Abfrage', btnCache: 'Cache', btnReset: 'Reset',
      titleLabels: 'Ortsnamen auf der Karte ein- und ausblenden',
      titleInspect: 'Klick auf die Karte fragt die aktiven Ebenen ab',
      titleCache: 'Zwischengespeicherte Kacheln — klicken zum Leeren',
      titleReset: 'Alle Ebenen ausschalten',
      headLayers: 'Datenebenen', headHint: 'Hinweis',
      headKpiDe: 'Kennzahlen Deutschland', headKpiWelt: 'Kennzahlen weltweit',
      headLegend: 'Legende', headInspect: 'Punktabfrage', headSources: 'Datenquellen',
      active: 'aktiv',
      hint: 'Alle Kartenebenen werden live als OGC-Dienste (WMS/WMTS) von den Originalquellen geladen — es liegen keine Kopien im Tool. Einmal geladene Kacheln landen im lokalen Cache und erscheinen beim nächsten Mal sofort. Details, Auflösung und Lizenz je Ebene stehen im aufgeklappten Eintrag.',
      ctlStyle: 'Darstellung', ctlOpacity: 'Deckkraft',
      ctlTime: 'Zeitachse steuern', ctlZoom: 'Zum Datengebiet zoomen',
      metaSource: 'Quelle', metaRes: 'Auflösung', metaDate: 'Stand',
      metaModel: 'Modell', metaLicence: 'Lizenz', metaService: 'Dienst', metaInfo: 'Info',
      metaEndpoint: 'OGC-Endpunkt', metaLink: 'Quellseite ↗',
      noLayer: 'Keine Ebene aktiv', noHits: 'Keine Treffer',
      noLegend: 'Keine Legendengrafik verfügbar', seeSource: 'Klassifikation siehe Quelle',
      inspectIdle: 'Klick in die Karte<br>fragt die aktiven Ebenen ab',
      inspectNone: 'Keine abfragbare Ebene aktiv',
      inspectBusy: 'Frage {n} Dienst(e) ab …',
      inspectRaw: 'Rohabfrage im Dienst öffnen ↗',
      position: 'Position', lat: 'Breite', lon: 'Länge',
      status: 'Status', noValue: 'kein Wert an diesem Punkt',
      searching: 'Suche …', noPlace: 'Kein Ort gefunden',
      geoDown: 'Suchdienst nicht erreichbar',
      layerCount: '{n} Ebene(n)',
      stLive: 'Live-Dienste', stPos: 'Pos', stZoom: 'Zoom', stActive: 'Aktiv',
      loading: 'Lade {name} …',
      tileError: 'Dienst antwortet nicht für alle Kacheln: {name}',
      globeHint: 'Globus-Ansicht — die Punktabfrage gibt es nur in der Kartenansicht',
      globeBuilding: 'Globus wird aufgebaut …',
      cacheCleared: 'Kachel-Cache geleert',
      placeFound: 'Ort: {name}',
      outOfView: 'Datengebiet liegt außerhalb des Ausschnitts — nichts sichtbar.',
      outOfViewMsg: '{name}: Datengebiet außerhalb des Ausschnitts — „Zum Datengebiet zoomen" im Eintrag',
      upscaled: 'Dienst endet bei Zoom {z}; die Darstellung ist ab hier hochskaliert.',
      boot1: 'Bodenatlas wird initialisiert', boot2: 'Dienste werden verbunden',
      boot3: 'Katalog wird geladen', boot4: 'Karte wird aufgebaut',
      legal: 'Impressum & Datenschutz', close: 'Schließen',
      coverageGlobal: 'global', coverageDe: 'Deutschland',
      timePoint: 'Zeitpunkt',
      months: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
    },
    legal: {
      title: 'Impressum & Datenschutz',
      imprintHead: 'Impressum',
      imprintIntro: 'Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG)',
      responsibleHead: 'Verantwortlich für den Inhalt',
      responsibleNote: 'nach § 18 Abs. 2 Medienstaatsvertrag (MStV)',
      contactHead: 'Kontakt',
      disputeHead: 'Verbraucherstreitbeilegung',
      dispute: 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
      liabilityHead: 'Haftung für Inhalte und Links',
      liability: 'Die dargestellten Karten- und Fachdaten stammen von den jeweils genannten Stellen und werden unverändert von deren Diensten geladen. Für ihre Richtigkeit, Vollständigkeit und Aktualität wird keine Gewähr übernommen. Für die Inhalte verlinkter externer Seiten sind deren Betreiber verantwortlich.',
      privacyHead: 'Datenschutzerklärung',
      privacyIntro: 'Diese Anwendung ist eine reine Kartendarstellung. Sie setzt keine Cookies, bindet keine Analyse- oder Werbedienste ein und legt keine Nutzerkonten an. Es findet kein Tracking und kein Profiling statt.',
      dataHead: 'Welche Daten verarbeitet werden',
      dataBody: 'Beim Aufruf werden Kartenkacheln, Programmbibliotheken und Suchanfragen direkt von den unten genannten Anbietern geladen. Dabei übermittelt Ihr Browser technisch notwendig Ihre IP-Adresse, den Zeitpunkt der Anfrage und die angeforderte Adresse an diese Anbieter. Auf deren Verarbeitung haben wir keinen Einfluss; sie erfolgt in deren eigener Verantwortung. Wir selbst erheben und speichern keine personenbezogenen Daten.',
      thirdHead: 'Eingebundene Dienste Dritter',
      legalBasisHead: 'Rechtsgrundlage',
      legalBasis: 'Die Einbindung erfolgt auf Grundlage unseres berechtigten Interesses an einer funktionsfähigen, ressourcenschonenden Kartendarstellung, Art. 6 Abs. 1 lit. f DSGVO. Für die Ortssuche werden Ihre Eingaben an Nominatim (OpenStreetMap Foundation) übermittelt; das geschieht nur, wenn Sie die Suche aktiv benutzen.',
      storageHead: 'Lokale Speicherung',
      storage: 'Die Anwendung speichert im Browser Ihre Sprachwahl sowie einen Zwischenspeicher für Kartenkacheln (Service Worker). Beides verbleibt auf Ihrem Gerät, wird nicht übertragen und lässt sich jederzeit über den Cache-Knopf beziehungsweise die Browsereinstellungen löschen.',
      rightsHead: 'Ihre Rechte',
      rights: 'Sie haben nach Art. 15 bis 21 DSGVO das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit sowie Widerspruch. Wenden Sie sich dafür an die oben genannte Adresse.',
      authorityHead: 'Aufsichtsbehörde',
      authority: 'Berliner Beauftragte für Datenschutz und Informationsfreiheit, Alt-Moabit 59–61, 10555 Berlin.',
      updated: 'Stand: August 2026'
    },
    kpis: null,   // aus dem Katalog
    charts: null
  }
};

/* ------------------------------------------------------------------
   Sprachregister. Deutsch ist die Basissprache und steckt oben fest im
   Kern; alle übrigen liegen als eigene Datei unter assets/i18n/ und
   werden erst geladen, wenn sie gewählt werden. Fehlt ein Schlüssel,
   greift Englisch, dann Deutsch.
   ------------------------------------------------------------------ */
const LANGS = [
  { code: 'de', label: 'Deutsch',    flag: '🇩🇪', dir: 'ltr' },
  { code: 'en', label: 'English',    flag: '🇬🇧', dir: 'ltr' },
  { code: 'zh', label: '中文',        flag: '🇨🇳', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी',       flag: '🇮🇳', dir: 'ltr' },
  { code: 'es', label: 'Español',    flag: '🇪🇸', dir: 'ltr' },
  { code: 'fr', label: 'Français',   flag: '🇫🇷', dir: 'ltr' },
  { code: 'ar', label: 'العربية',     flag: '🇸🇦', dir: 'rtl' },
  { code: 'bn', label: 'বাংলা',       flag: '🇧🇩', dir: 'ltr' },
  { code: 'ru', label: 'Русский',    flag: '🇷🇺', dir: 'ltr' },
  { code: 'pt', label: 'Português',  flag: '🇵🇹', dir: 'ltr' },
  { code: 'ur', label: 'اردو',        flag: '🇵🇰', dir: 'rtl' },
  { code: 'id', label: 'Indonesia',  flag: '🇮🇩', dir: 'ltr' },
  { code: 'ja', label: '日本語',      flag: '🇯🇵', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe',     flag: '🇹🇷', dir: 'ltr' }
];

/* Sprachen, für die bereits eine vollständige Übersetzungsdatei vorliegt.
   Alles andere ist auswählbar, fällt aber auf Englisch zurück und wird im
   Menü entsprechend gekennzeichnet. */
const LANGS_READY = ['de', 'en', 'es', 'fr', 'pt', 'ru', 'tr', 'zh'];

const LANG_CODES = LANGS.map(l => l.code);
const langMeta = code => LANGS.find(l => l.code === code) || LANGS[0];

/* Lädt eine Sprachdatei genau einmal nach. */
const _langLoads = {};
function loadLanguage(code) {
  if (code === 'de' || I18N[code]) return Promise.resolve();
  // Noch nicht übersetzt: Englisch nachladen, damit die Oberfläche
  // vollständig bleibt statt auf Platzhalter zu fallen
  if (!LANGS_READY.includes(code)) return loadLanguage('en');
  if (_langLoads[code]) return _langLoads[code];
  _langLoads[code] = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'assets/i18n/' + code + '.js?v=6';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Sprachdatei fehlt: ' + code));
    document.head.appendChild(s);
  }).catch(err => { delete _langLoads[code]; throw err; });
  return _langLoads[code];
}

/* Anbieter, deren Dienste im Browser aufgerufen werden — für die
   Datenschutzerklärung. Wird in allen Sprachen gleich angezeigt. */
const THIRD_PARTIES = [
  ['ISRIC – World Soil Information', 'maps.isric.org', 'Niederlande'],
  ['Bundesanstalt für Geowissenschaften und Rohstoffe (BGR)', 'services.bgr.de', 'Deutschland'],
  ['Thünen-Institut', 'atlas.thuenen.de', 'Deutschland'],
  ['NASA EOSDIS GIBS', 'gibs.earthdata.nasa.gov', 'USA'],
  ['European Environment Agency', 'image.discomap.eea.europa.eu', 'EU/Dänemark'],
  ['Bundesamt für Kartographie und Geodäsie (BKG)', 'sgx.geodatenzentrum.de', 'Deutschland'],
  ['CARTO', 'basemaps.cartocdn.com', 'USA/Spanien'],
  ['OpenStreetMap Foundation', 'tile.openstreetmap.org · nominatim.openstreetmap.org', 'Großbritannien'],
  ['Esri', 'server.arcgisonline.com', 'USA'],
  ['unpkg (Cloudflare)', 'unpkg.com', 'USA']
];
