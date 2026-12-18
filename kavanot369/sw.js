/* שומר את קבצי המחברת במכשיר כדי שתיפתח גם בלי אינטרנט. מה שנכתב במחברת לא עובר כאן. */
var CACHE = 'kavanot369-35faa96782';
var FILES = ["./", "app.js", "book.enc.js", "fonts/rubik-hebrew-400-normal.woff2", "fonts/rubik-hebrew-500-normal.woff2", "fonts/rubik-hebrew-700-normal.woff2", "fonts/rubik-latin-400-normal.woff2", "fonts/rubik-latin-500-normal.woff2", "fonts/rubik-latin-700-normal.woff2", "fonts/secular-one-hebrew-400-normal.woff2", "fonts/secular-one-latin-400-normal.woff2", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "lock.js", "manifest.webmanifest", "product.js", "revoked.js", "style.css", "vendor/argon2.min.js", "vendor/hash-wasm-LICENSE.txt"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
/* קודם מנסה מהאינטרנט (כדי לקבל עדכונים), ואם אין חיבור - מהעותק השמור. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (res) {
    if (res && res.ok && new URL(e.request.url).origin === location.origin) {
      var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); });
  }));
});
