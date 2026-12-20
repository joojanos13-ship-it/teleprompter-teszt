// Mindig a hálózatról kéri a friss változatot, és csak internet nélkül adja a készüléken tárolt másolatot.
// Így új változat feltöltése után nem ragad be a régi.
const TAR = 'teleprompter-app';
const gyoker = new URL('./', self.location.href).href;
const sajat = (cim) => cim.startsWith(gyoker);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Az első betöltés még a háttérmunkás nélkül fut, ezért az oldal elküldi, mit töltött be.
self.addEventListener('message', (e) => {
  const cimek = [...new Set(e.data)].filter(sajat);
  e.waitUntil(caches.open(TAR).then((t) => Promise.allSettled(cimek.map((c) => t.add(new Request(c, { cache: 'no-cache' }))))));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !sajat(e.request.url)) return;
  e.respondWith(
    (async () => {
      const tar = await caches.open(TAR);
      try {
        const valasz = await fetch(e.request.url, { cache: 'no-cache' });
        if (valasz.ok) await tar.put(e.request.url, valasz.clone());
        return valasz;
      } catch (h) {
        const mentett = await tar.match(e.request.url, { ignoreSearch: true });
        if (mentett) return mentett;
        throw h;
      }
    })(),
  );
});
