/* ==================================================================
   BODENATLAS v2 — Service Worker (Kachel-Cache)
   Cache-first nur für Kartenkacheln bekannter Dienste. Nicht gecacht:
   Punktabfragen, Live-Ebenen (Radar, Warnungen), Stil- und
   Metadateien, Wetter- und Suchanfragen.
   ================================================================== */
const CACHE = 'bodenatlas-v2-tiles-2';
const MAX_ENTRIES = 4000;

const TILE_HOSTS = [
  'tiles.openfreemap.org', 'maps.isric.org', 'services.bgr.de', 'atlas.thuenen.de',
  'gibs.earthdata.nasa.gov', 'image.discomap.eea.europa.eu', 'sgx.geodatenzentrum.de',
  'maps.dwd.de', 'www.wms.nrw.de', 'nibis.lbeg.de', 'gdiserv.bayern.de',
  'tiles.globalforestwatch.org', 'storage.googleapis.com', 's3.amazonaws.com',
  'tiles.maps.eox.at', 'server.arcgisonline.com', 'tile.openstreetmap.org',
  'www.wms.nrw.de', 'opendata.lgln.niedersachsen.de', 'isk.geobasis-bb.de', 'www.geoproxy.geoportal-th.de',
  'geoservices.bayern.de', 'www.gds-srv.hessen.de', 'owsproxy.lgl-bw.de', 'geodienste.sachsen.de'
];
const IS_TILE = /(\.(png|jpe?g|webp|pbf|mvt)(\?|$))|request=GetMap/i;
const LIVE = /RADOLAN|Warnungen|GetFeatureInfo|GetCapabilities|GetLegendGraphic/i;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith('bodenatlas-v2-') && k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

let puts = 0;
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (!TILE_HOSTS.includes(url.hostname)) return;
  if (!IS_TILE.test(url.pathname + url.search) || LIVE.test(url.search + url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    let res;
    try { res = await fetch(req); } catch (e) { return new Response('', { status: 504 }); }
    if (res && res.status === 200) {
      try {
        await cache.put(req, res.clone());
        if (++puts >= 150) { puts = 0; trim(cache); }
      } catch (e) { /* Kontingent erschöpft */ }
    }
    return res;
  })());
});
