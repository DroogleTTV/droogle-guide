/* Notifications for the Droogle app (Andrew 2026-12-25): "Droogle is live" and "new weekly quests", each with its own switch.
   Off until the viewer turns them on. The order server keeps the address this phone was given and the two switches, no name.
   sw.js shows them; on newer iPhones the phone shows them by itself (Declarative Web Push). */
(function () {
  'use strict';
  var API = 'https://droogle-shop.drooglettv.workers.dev/v1/push/', KEY = 'dgPush';
  var PUB = 'BMzAO0wuomvhipexAiVNXQKjX_jO2eY6lbFeUdWI3vlUbdrZUoIk34ijkqU5kBf1SPmhNJT2637rDN_ASeB77iA';   // the public half of the server's key
  var ua = navigator.userAgent, IOS = /iPhone|iPod|iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), ANDROID = /Android/.test(ua);
  var INAPP = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var CAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var bell = document.getElementById('bell'), sheet = null, busy = false, note = '', bad = false;
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function set(o) { var s = get(); Object.keys(o).forEach(function (k) { s[k] = o[k]; }); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} drawBell(); }
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function drawBell() { var s = get(), on = !!(s.live || s.quests); bell.classList.toggle('on', on); bell.classList.toggle('new', !on && !s.seen); bell.setAttribute('aria-label', on ? 'Notifications, on' : 'Notifications, off'); }

  /* ---------- the phone's address for notifications ---------- */
  function bytes(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function post(what, o) {
    return fetch(API + what, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).then(function (r) { if (!r.ok) throw new Error('server ' + r.status); return r.json(); });
  }
  function ready() { return navigator.serviceWorker.ready; }
  function tell(sub, live, quests, old) { var j = sub.toJSON(); return post('sub', { endpoint: j.endpoint, keys: j.keys, live: !!live, quests: !!quests, old: old && old !== j.endpoint ? old : undefined }); }
  function subscribe(reg) { return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(PUB) }); }); }

  function flip(kind) {
    if (busy) return;
    var s = get(), want = { live: !!s.live, quests: !!s.quests }, first = !s.live && !s.quests; want[kind] = !want[kind];
    var asked = want[kind] && Notification.permission !== 'granted' ? Notification.requestPermission() : Promise.resolve(Notification.permission);   // straight from the tap: iPhones insist
    busy = true; note = ''; bad = false; draw(kind);
    asked.then(function (p) {
      if (want[kind] && p !== 'granted') throw new Error(p === 'denied' ? 'blocked' : 'asked');
      return ready().then(function (reg) {
        if (want.live || want.quests) return subscribe(reg).then(function (sub) {
          return tell(sub, want.live, want.quests, s.ep).then(function () { set({ live: want.live, quests: want.quests, ep: sub.endpoint, at: Date.now() }); if (first) { note = 'Done! Watch for a hello from Droo.'; post('test', { endpoint: sub.endpoint }).catch(function () {}); } });
        });
        return reg.pushManager.getSubscription().then(function (sub) {
          var ep = sub ? sub.endpoint : s.ep; return (ep ? post('sub', { endpoint: ep, live: false, quests: false }) : Promise.resolve()).then(function () { set({ live: false, quests: false, ep: '', at: Date.now() }); return sub && sub.unsubscribe(); });
        });
      });
    }).catch(function (e) {
      var m = String(e && e.message); bad = true;
      note = m === 'blocked' ? '' : m === 'asked' ? 'Your phone needs you to tap Allow first. Flip the switch to try again.' :
        /^server 429/.test(m) ? 'The list is full right now. Try again later.' : e && e.name === 'AbortError' ? 'This browser can’t receive notifications. Chrome on Android can.' : 'That didn’t go through. Check your connection and try again.';
    }).then(function () { busy = false; draw(); });
  }

  /* ---------- the sheet ---------- */
  function row(kind, title, text, wait) {
    var s = get(), on = !!s[kind], b = h('button', 'dpn-r'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.id = 'dpn-' + kind;
    var t = h('span', 'dpn-t'); t.appendChild(h('b', null, title)); t.appendChild(h('span', null, text)); b.appendChild(t); var sw = h('i', 'dpn-s' + (wait === kind ? ' wait' : '')); sw.setAttribute('aria-hidden', 'true'); b.appendChild(sw);
    b.addEventListener('click', function () { flip(kind); }); return b;
  }
  function draw(wait) {
    if (!sheet) return;
    var box = sheet.firstChild, had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : ''; box.textContent = '';
    var hd = h('div', 'daig-h'), im = h('img'), tt = h('div'); im.src = 'icons/icon-192.png'; im.alt = ''; tt.appendChild(h('h2', null, 'Notifications')); tt.appendChild(h('p', null, 'Pick what Droo tells you about.')); hd.appendChild(im); hd.appendChild(tt); box.appendChild(hd);
    if (IOS && !INAPP) {
      box.appendChild(h('p', 'dpn-n', 'On iPhone and iPad, notifications only work once the app is on your home screen.'));
      var g = h('button', 'daig-go', 'Show me how'); g.type = 'button'; g.addEventListener('click', function () { close(); if (window.DROO_INSTALL) window.DROO_INSTALL.open(); }); box.appendChild(g);
    } else if (!CAN) box.appendChild(h('p', 'dpn-n', IOS ? 'Your iPhone needs iOS 16.4 or later for this. Update it in Settings, then come back.' : 'This browser can’t receive notifications. Chrome can.'));
    else if (Notification.permission === 'denied') {
      box.appendChild(h('p', 'dpn-n bad', IOS ? 'Notifications are turned off for Droogle. Open your iPhone’s Settings, tap Notifications, then Droogle, and turn on Allow Notifications.' :
        ANDROID ? 'Notifications are blocked for Droogle. Hold down the app’s icon, tap App info, then Notifications, and turn them on.' : 'Notifications are blocked for this site. Allow them in your browser’s site settings.'));
    } else {
      var l = h('div', 'dpn-l'); l.appendChild(row('live', 'Droogle is live', 'When a stream starts. Tap it to go watch.', wait)); l.appendChild(row('quests', 'New weekly quests', 'Mondays, when the new board is up.', wait)); box.appendChild(l);
      var n = h('p', 'dpn-n' + (bad ? ' bad' : ''), note); n.setAttribute('role', 'status'); if (!note) n.textContent = busy ? 'One moment…' : 'Turn them off here any time.'; box.appendChild(n);
    }
    var c = h('button', 'daig-no', 'Close'); c.type = 'button'; c.addEventListener('click', close); box.appendChild(c);
    var f = had && document.getElementById(had); if (f) f.focus({ preventScroll: true });
  }
  function open() {
    note = ''; bad = false; set({ seen: 1 });
    sheet = h('div', 'daig dpn'); var box = h('div', 'daig-b'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Notifications'); box.tabIndex = -1; sheet.appendChild(box);
    sheet.addEventListener('click', function (e) { if (e.target === sheet) close(); }); document.addEventListener('keydown', esc); document.body.appendChild(sheet); draw(); box.focus({ preventScroll: true });
  }
  function close() { if (sheet) { sheet.remove(); sheet = null; document.removeEventListener('keydown', esc); bell.focus({ preventScroll: true }); } }
  function esc(e) { if (e.key === 'Escape') close(); }
  bell.addEventListener('click', open); bell.hidden = false; drawBell();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (sheet && !busy) draw(); sync(); } });   // back from the phone's settings

  /* ---------- phones change this address now and then, and people switch it off in the phone's settings: keep the server right ---------- */
  function sync() {
    var s = get(); if (!CAN || busy || !(s.live || s.quests)) return;
    if (Notification.permission !== 'granted') { set({ live: false, quests: false, ep: '' }); if (s.ep) post('sub', { endpoint: s.ep, live: false, quests: false }).catch(function () {}); return; }
    ready().then(function (reg) { return reg.pushManager.getSubscription().then(function (sub) {
      if (sub && sub.endpoint === s.ep && Date.now() - (s.at || 0) < 7 * 864e5) return;
      return (sub ? Promise.resolve(sub) : subscribe(reg)).then(function (n) { return tell(n, s.live, s.quests, s.ep).then(function () { set({ ep: n.endpoint, at: Date.now() }); }); });
    }); }).catch(function () {});
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.go === 'quests' && window.DROO_APP) { close(); window.DROO_APP.show('quests'); } });
  sync();
})();
