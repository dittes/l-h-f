/* ==================================================================
   BODENATLAS — Service Worker
   Kachel-Cache für die Fachdienste. Cache-first: einmal geladene
   Kacheln kommen beim nächsten Mal aus dem lokalen Speicher, auch
   nach einem Neuladen der Seite.
   ================================================================== */

const CACHE = 'bodenatlas-tiles-v1';
const MAX_ENTRIES = 2500;

/* Nur Kartendienste cachen — nichts anderes wird angefasst. */
const TILE_HOSTS = [
  'maps.isric.org',
  'services.bgr.de',
  'atlas.thuenen.de',
  'gibs.earthdata.nasa.gov',
  'image.discomap.eea.europa.eu',
  'sgx.geodatenzentrum.de',
  'basemaps.cartocdn.com',
  'server.arcgisonline.com',
  'tile.openstreetmap.org'
];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

let putsSinceTrim = 0;

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  // Ältestes zuerst — Cache-Keys behalten ihre Einfügereihenfolge.
  const excess = keys.length - MAX_ENTRIES;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (!TILE_HOSTS.some(h => url.hostname === h || url.hostname.endsWith('.' + h))) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;

    let res;
    try {
      res = await fetch(req);
    } catch (e) {
      // Offline und nicht im Cache — Fehler durchreichen
      return new Response('', { status: 504, statusText: 'Dienst nicht erreichbar' });
    }

    if (res && (res.status === 200 || res.type === 'opaque')) {
      try {
        await cache.put(req, res.clone());
        if (++putsSinceTrim >= 100) { putsSinceTrim = 0; trim(cache); }
      } catch (e) { /* Speicherkontingent erschöpft — ohne Cache weiterliefern */ }
    }
    return res;
  })());
});

/* Statusabfrage und Leeren aus der Anwendung heraus */
self.addEventListener('message', event => {
  const { type } = event.data || {};
  const reply = payload => event.ports[0] && event.ports[0].postMessage(payload);

  if (type === 'stats') {
    caches.open(CACHE)
      .then(c => c.keys())
      .then(k => reply({ count: k.length, max: MAX_ENTRIES }))
      .catch(() => reply({ count: 0, max: MAX_ENTRIES }));
  }

  if (type === 'clear') {
    caches.delete(CACHE).then(ok => reply({ cleared: ok }));
  }
});
