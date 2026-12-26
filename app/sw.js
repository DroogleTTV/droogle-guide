/* The Droogle phone app: offline copy and notifications (2026-12-25). Always asks the site first, so a published change shows up on the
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
        return Promise.all([c.put('./', copy), c.add('./live/').catch(function () {})].concat(urls.map(function (u) { return c.add(u).catch(function () {}); })));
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
  if (q.mode === 'navigate' && u.pathname === new URL('./live/', self.registration.scope).pathname) {      // the hand-over to Twitch: at once from the saved copy, refreshed for next time
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match('./live/').then(function (r) { var net = fetch('./live/').then(function (n) { if (n.ok) c.put('./live/', n.clone()); return n; }); if (r) { e.waitUntil(net.catch(function () {})); return r; } return net; }); }));
    return;
  }
  var page = q.mode === 'navigate', key = page ? './' : u.search.indexOf('?t=') === 0 ? u.origin + u.pathname : q.url;   // live data files carry a changing ?t=
  e.respondWith(caches.open(CACHE).then(function (c) {
    var net = fetch(q).then(function (r) { if (r.ok && r.type === 'basic' && (!page || u.pathname === new URL('./', self.registration.scope).pathname)) c.put(key, r.clone()); return r; });
    var slow = new Promise(function (ok) { setTimeout(function () { c.match(key).then(function (r) { if (r) ok(r); }); }, 6000); });   // a very slow connection: use the saved copy
    return Promise.race([net, slow]).catch(function () { return c.match(key).then(function (r) { return r || Response.error(); }); });
  }));
});

/* ---------- notifications ----------
   The server sends { web_push: 8030, notification: { title, body, navigate, tag, lang }, k: 'live' | 'quests' | 'test' }.
   Newer iPhones show that by themselves and open "navigate" on a tap; everyone else gets it from here. */
self.addEventListener('push', function (e) {
  if (e.notification) return;                                   // the phone is showing it itself
  var d = {}; try { d = e.data.json() || {}; } catch (x) {}
  var n = d.notification || {}, base = self.registration.scope;
  e.waitUntil(self.registration.showNotification(n.title || 'Droogle', { body: n.body || '', tag: n.tag || 'droogle', renotify: true, lang: 'en', icon: base + 'icons/icon-192.png', badge: base + 'icons/badge-96.png', data: { k: String(d.k || ''), to: String(n.navigate || '') } }));
});
self.addEventListener('notificationclick', function (e) {
  var d = e.notification.data || {}, base = self.registration.scope, to = String(d.to || '').indexOf(base) === 0 ? d.to : base; e.notification.close();
  e.waitUntil((d.k === 'live' ? Promise.resolve([]) : self.clients.matchAll({ type: 'window' })).then(function (cs) {
    var c = cs.filter(function (x) { return new URL(x.url).pathname === new URL(base).pathname; })[0];      // the app is already open: use it
    if (c) return c.focus().then(function (w) { if (d.k === 'quests') (w || c).postMessage({ go: 'quests' }); }, function () { return self.clients.openWindow(to); });
    return self.clients.openWindow(to);
  }));
});
