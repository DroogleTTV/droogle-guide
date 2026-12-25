/* The Droogle phone app: offline copy (2026-12-25). Always asks the site first, so a published change shows up on the
   next open; the saved copy is only used when the phone has no connection. Sounds are never saved. */
var CACHE = 'droogle-app-1';
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {      // save the app page and every file it links to
    return fetch('./', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      var copy = r.clone();
      return r.text().then(function (t) {
        var urls = [], m, re = /(?:href|src)="([^"#]+\.(?:css|js|png|webmanifest)(?:\?[^"]*)?)"/g;
        while ((m = re.exec(t))) urls.push(new URL(m[1], self.registration.scope).href);
        return Promise.all([c.put('./', copy)].concat(urls.map(function (u) { return c.add(u).catch(function () {}); })));
      });
    });
  }).catch(function () {}));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return k.indexOf('droogle-app-') === 0 && k !== CACHE ? caches.delete(k) : null; })); })
    .then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf('/sfx/a/') !== -1 || q.headers.has('range')) return;
  var page = q.mode === 'navigate', key = page ? './' : u.search.indexOf('?t=') === 0 ? u.origin + u.pathname : q.url;   // live data files carry a changing ?t=
  e.respondWith(caches.open(CACHE).then(function (c) {
    var net = fetch(q).then(function (r) { if (r.ok && r.type === 'basic' && (!page || u.pathname === new URL('./', self.registration.scope).pathname)) c.put(key, r.clone()); return r; });
    var slow = new Promise(function (ok) { setTimeout(function () { c.match(key).then(function (r) { if (r) ok(r); }); }, 6000); });   // a very slow connection: use the saved copy
    return Promise.race([net, slow]).catch(function () { return c.match(key).then(function (r) { return r || Response.error(); }); });
  }));
});
