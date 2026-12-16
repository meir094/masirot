// שומר את קבצי המערכת בטלפון, כדי שהיא תיפתח מהר גם עם קליטה חלשה.
// הנתונים עצמם תמיד מגיעים מהענן.
// גרסה 2: שומר גם את ספריית המפה ואת האריחים שכבר נצפו, כדי שהמפה תעבוד בלי קליטה.
const CACHE = 'lazy-app-v20';
const MAPS = 'masirot-maps-v1';
const MAX_TILES = 800;
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'blueprint.js', 'config.js', 'custom.js', 'photos.js', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== MAPS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// מגבילים את כמות האריחים השמורים, כדי לא למלא את הטלפון
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // אריחי מפה וספריית המפה: קודם מהזיכרון, ואם אין אז מהרשת ושומרים לפעם הבאה
  if (url.hostname === 'tile.openstreetmap.org' || url.hostname === 'unpkg.com') {
    e.respondWith(caches.open(MAPS).then(async cache => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      try {
        const res = await fetch(e.request);
        if (res && (res.ok || res.type === 'opaque')) { cache.put(e.request, res.clone()); if (url.hostname !== 'unpkg.com') trim(cache); }
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    }));
    return;
  }

  if (url.origin !== location.origin) return;
  // קודם הרשת, ואם אין קליטה, מהזיכרון
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});
