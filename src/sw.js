/* Pumpity: lets the app open with no signal.
   Online: always fetches the newest index.html. Offline or slow: uses the saved copy. */
const CACHE = 'pumpity-v1';

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './icon.png'])).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function save(req, res) {
  if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
  return res;
}

function networkFirst(req) {
  return new Promise(resolve => {
    let done = false;
    const fromCache = () => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./'));
    const slow = setTimeout(() => { fromCache().then(r => { if (r && !done) { done = true; resolve(r); } }); }, 2500);
    fetch(req).then(res => {
      clearTimeout(slow); save(req, res);
      if (!done) { done = true; resolve(res); }
    }).catch(() => {
      clearTimeout(slow);
      fromCache().then(r => { if (!done) { done = true; resolve(r || new Response('Offline', { status: 503 })); } });
    });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req));
  } else if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => save(req, res))));
  }
});
