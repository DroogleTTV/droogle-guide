/* "Get the Droogle app" (Andrew 2026-12-25). Used by the Dashboard and by the app page.
   - On the Dashboard, on a phone: one small card with Get the app / Not now / Don't show again. It waits until the viewer
     has looked around, "Not now" brings it back after two weeks, "Don't show again" is for good.
   - Any link marked data-getapp starts the same thing, at any time.
   - Android: the browser's own install box. iPhone and iPad: Apple has no install button for websites, so a short guide.
   Never shown inside the installed app. */
(function () {
  'use strict';
  var me = document.currentScript, BASE = new URL('./', me.src).href;                  // …/droogle-guide/app/
  var ONAPP = !!window.DROO_APP, KEY = 'dgApp', WAIT = 14 * 864e5;
  var ua = navigator.userAgent;
  var IPAD = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), IOS = /iPhone|iPod/.test(ua) || IPAD, ANDROID = /Android/.test(ua);
  var PHONE = (/iPhone|iPod/.test(ua) || ANDROID) && Math.min(screen.width, screen.height) < 600;
  var INAPP = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var ask = window.dgAsk || null, card = null, sheet = null;     // dgAsk: the browser offered its install box before this file loaded
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function set(o) { var s = get(); Object.keys(o).forEach(function (k) { s[k] = o[k]; }); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, on) { var b = h('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; }
  function svg(d, stroke) {
    var n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', d); p.setAttribute('fill', stroke ? 'none' : 'currentColor'); if (stroke) { p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); }
    s.appendChild(p); return s;
  }
  var DOTS = 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', VDOTS = 'M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    SHARE = 'M12 15V3M8 6.500l4-3.500 4 3.500M7 10H5.500v11h13V10H17', PLUS = 'M7 3.500h10A3.500 3.500 0 0 1 20.500 7v10a3.500 3.500 0 0 1-3.500 3.500H7A3.500 3.500 0 0 1 3.500 17V7A3.500 3.500 0 0 1 7 3.500zM12 8v8M8 12h8', TICK = 'M5 12.500l4.500 4.500L19 7.500', LINES = 'M4.500 7h15M4.500 12h15M4.500 17h15';

  /* ---------- the app never zooms (Andrew 2026-12-25): the app page, and the Dashboard when it's opened inside the app ---------- */
  if (ONAPP || INAPP) {
    var vp = document.querySelector('meta[name="viewport"]'); if (vp && !/user-scalable/.test(vp.content)) vp.content = vp.content.replace(/,\s*maximum-scale=[\d.]+/, '') + ',maximum-scale=1,user-scalable=no';
    ['gesturestart', 'gesturechange'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });   // iPhones ignore user-scalable for pinches
  }

  /* ---------- the install itself ---------- */
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; if (sheet) drawSheet(); });   // also keeps the browser's own banner away
  window.addEventListener('appinstalled', function () { set({ done: 1 }); ask = null; closeCard(); if (sheet) drawSheet('done'); });
  if (INAPP) set({ done: 1 });
  function install() {                       // Android and other browsers that offer it
    var a = ask; ask = null; a.prompt();
    a.userChoice.then(function (r) { if (r && r.outcome === 'accepted') { set({ done: 1 }); openSheet('done'); } else { set({ later: Date.now() }); closeSheet(); } }, function () {});
  }
  function start() {                         // "Get the app" was tapped somewhere
    closeCard();
    if (ask && ANDROID) { install(); return; }      // on a computer it's the phone they want: the QR code
    if (IOS) set({ done: 1 });               // they've been shown how; Safari never tells the page whether they added it
    if (ONAPP) openSheet(); else location.href = BASE + '?get=1';
  }

  /* ---------- the guide ---------- */
  function step(list, n, icons, parts) {
    var li = h('li'), num = h('span', 'n', String(n)), t = h('p');
    parts.forEach(function (x, i) { t.appendChild(i % 2 ? h('b', null, x) : document.createTextNode(x)); });
    li.appendChild(num); li.appendChild(t); var ic = h('span', 'ics'); icons.forEach(function (d) { ic.appendChild(svg(d[0], d[1])); }); li.appendChild(ic); list.appendChild(li);
  }
  function drawSheet(state) {
    var box = sheet.firstChild; box.textContent = '';
    var hd = h('div', 'daig-h'), im = h('img'); im.src = BASE + 'icons/icon-192.png'; im.alt = '';
    var done = state === 'done', tt = h('div'); tt.appendChild(h('h2', null, done ? 'You’re all set' : 'Get the Droogle app')); tt.appendChild(h('p', null, done ? 'Look for Droo on your home screen.' : 'Free, and there’s no app store involved.')); hd.appendChild(im); hd.appendChild(tt); box.appendChild(hd);
    if (done) { box.appendChild(btn('daig-go', 'Done', closeSheet)); return; }
    if (ask && ANDROID) { box.appendChild(btn('daig-go', 'Install', install)); box.appendChild(btn('daig-no', 'Not now', closeSheet)); return; }
    var ol = h('ol');
    if (IOS) {
      if (/CriOS|FxiOS|EdgiOS/.test(ua)) step(ol, 1, [[SHARE, 1]], ['Tap the ', 'Share', ' button next to the address.']);
      else if (IPAD) step(ol, 1, [[SHARE, 1]], ['Tap the ', 'Share', ' button at the top of Safari.']);
      else {                                 // Apple moved the button: iOS 27 three lines (Page Menu), iOS 26 three dots (More), older ones show Share (checked 2026-12-25)
        var V = +(/Version\/(\d+)/.exec(ua) || [])[1] || 0;
        if (V >= 27) step(ol, 1, [[LINES, 1], [SHARE, 1]], ['Tap the ', 'three lines', ' at the left of the address, then ', 'Share', '.']);
        else if (V === 26) step(ol, 1, [[DOTS], [SHARE, 1]], ['Tap the ', 'three dots', ' at the right of the address, then ', 'Share', '.']);
        else if (V) step(ol, 1, [[SHARE, 1]], ['Tap ', 'Share', ' at the bottom of Safari.']);
        else step(ol, 1, [[SHARE, 1]], ['In Safari, tap ', 'Share', '. It may be behind the three lines or three dots by the address.']);
      }
      step(ol, 2, [[PLUS, 1]], ['Tap ', 'Add to Home Screen', '. Not there? Tap ', 'View More', ' or scroll down.']);
      step(ol, 3, [[TICK, 1]], ['Leave ', 'Open as Web App', ' on if you see it, then tap ', 'Add', '.']);
      box.appendChild(ol); box.appendChild(h('p', 'daig-f', 'No “Add to Home Screen”? You’re probably inside another app. Copy the link and open it in Safari.'));
      copyBtn(box);
    } else if (ANDROID) {
      step(ol, 1, [[VDOTS]], ['Open your browser’s ', 'menu', '.']);
      step(ol, 2, [[PLUS, 1]], ['Tap ', 'Install', ' or ', 'Add to Home screen', ', whichever you see.']);
      step(ol, 3, [[TICK, 1]], ['Tap ', 'Install', '.']);
      box.appendChild(ol); box.appendChild(h('p', 'daig-f', 'Don’t see it? You’re probably inside another app. Copy the link and open it in Chrome.'));
      copyBtn(box);
    } else {
      var q = h('img', 'daig-qr'); q.src = BASE + 'qr.svg'; q.alt = 'QR code for the Droogle app'; box.appendChild(q);
      box.appendChild(h('p', 'daig-f c', 'Scan this with your phone’s camera to get it there.'));
    }
    box.appendChild(btn('daig-no', 'Close', closeSheet));
  }
  function copyBtn(box) {
    var b = btn('daig-c', 'Copy link', function () {
      var u = BASE + '?get=1', ok = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 2500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(ok, function () { b.textContent = u; }); else b.textContent = u;
    });
    box.appendChild(b);
  }
  function openSheet(state) {
    if (!sheet) {
      sheet = h('div', 'daig'); var box = h('div', 'daig-b'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.tabIndex = -1; box.setAttribute('aria-label', 'Get the Droogle app'); sheet.appendChild(box);
      sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); }); document.addEventListener('keydown', esc); document.body.appendChild(sheet);
    }
    drawSheet(state); sheet.firstChild.focus({ preventScroll: true });
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; document.removeEventListener('keydown', esc); } }
  function esc(e) { if (e.key === 'Escape') closeSheet(); }
  window.DROO_INSTALL = { open: start, installed: INAPP };

  /* ---------- the card on the Dashboard ---------- */
  function showCard() {
    card = h('aside', 'daic'); card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Get the Droogle app');
    var top = h('div', 'daic-t'), im = h('img'), t = h('div'); im.src = BASE + 'icons/icon-192.png'; im.alt = ''; im.width = im.height = 58;
    t.appendChild(h('h2', null, 'Get the Droogle app')); t.appendChild(h('p', null, 'Your profile, quests, alerts and SFX, one tap from your home screen.'));
    top.appendChild(im); top.appendChild(t); card.appendChild(top);
    card.appendChild(btn('daic-go', 'Get the app', start));
    var row = h('div', 'daic-r');
    row.appendChild(btn('', 'Not now', function () { set({ later: Date.now() }); closeCard(); }));
    row.appendChild(btn('', 'Don’t show again', function () { set({ never: 1 }); closeCard(); }));
    card.appendChild(row); document.body.appendChild(card); document.documentElement.classList.add('daic-on');
  }
  function closeCard() { if (card) { card.remove(); card = null; document.documentElement.classList.remove('daic-on'); } }
  function busy() {                          // never on top of something they're doing
    var b = document.body.classList, a = document.activeElement;
    return document.hidden || b.contains('twm-open') || b.contains('wr-open') || !!document.querySelector('[aria-modal="true"]:not([hidden])') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  if (ONAPP) {
    var mg = document.getElementById('mget'); if (mg) mg.hidden = INAPP;
    if (/[?&]get=1\b/.test(location.search)) { history.replaceState(null, '', location.pathname + location.hash); if (!INAPP) openSheet(); }
    return;
  }
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-getapp]'); if (a) { e.preventDefault(); start(); } });
  if (INAPP) {                               // the Dashboard opened from inside the app: a way back
    document.documentElement.classList.add('inapp');
    var bk = h('a', 'daic-back', 'Back to the app'); bk.href = BASE; bk.insertBefore(svg('M15 5l-7 7 7 7', 1), bk.firstChild); document.body.appendChild(bk);
    return;
  }
  var S = get();
  try { if (!sessionStorage.getItem('dgAppV')) { sessionStorage.setItem('dgAppV', '1'); set({ v: (S.v || 0) + 1 }); S = get(); } } catch (e) {}
  if (!PHONE || S.never || S.done || (S.later && Date.now() - S.later < WAIT)) return;
  var secs = 0, need = S.v > 1 ? 10 : 25, far = false;
  addEventListener('scroll', function () { if (scrollY > innerHeight) far = true; }, { passive: true });
  var tm = setInterval(function () {
    if (document.hidden) return; secs++;
    if (get().never || get().done) { clearInterval(tm); return; }
    if (((far && secs >= need) || secs >= 60) && !busy()) { clearInterval(tm); showCard(); }
  }, 1000);
})();
