/* The Droogle phone app (Andrew 2026-12-25): the Twitch panel's tabs as an installable page with the tab bar at the bottom.
   Started from the panel's panel.js. The Me tab is drawn by ../me/me.js + profile.js, the same files as the Dashboard's
   profile card, so the app and the Dashboard always match. Everything here is public data from the Dashboard site.
   Fetched text is always placed with textContent / setAttribute, never as HTML. */
(function () {
  'use strict';

  var SITE = new URL('../', location.href).href.split('#')[0].split('?')[0];
  var QUEST_URL = SITE + 'data/quest_state.json';
  var SFX_URL = SITE + 'ext/sfx.json';
  var GAMES_URL = SITE + 'ext/games.json';
  var ALERTS_URL = SITE + 'ext/alerts.json', AICON_URL = SITE + 'ext/alert_icons.json';   /* Special Alerts: the same list as the Dashboard's Special Alerts pages */
  var AUDIO_BASE = SITE + 'sfx/a/';
  var ART_BASE = SITE + 'img/gc/';
  var EMOTE_BASE = SITE + 'quests/emotes/';
  var LAUNCH = '2026-11-16', TZ = 'America/New_York';
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- small helpers ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function svgUse(id, cls) {
    var s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    var u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#' + id); s.appendChild(u); return s;
  }
  function svgPath(d, cls, vb) {
    var s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', vb || '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); s.appendChild(p); return s;
  }
  function str(x, max) { return typeof x === 'string' ? x.slice(0, max || 400) : (typeof x === 'number' ? String(x) : ''); }
  function num(x) { var n = +x; return isFinite(n) ? n : 0; }
  function btlTop(x) {   /* Battle Levels top 10: [name, EXP, spot, profile key] */
    return Array.isArray(x) ? x.slice(0, 10).filter(function (r) { return Array.isArray(r) && typeof r[0] === 'string'; }).map(function (r) { return [String(r[0]).slice(0, 40), Math.max(0, +r[1] || 0), Math.max(0, +r[2] || 0), /^[0-9a-f]{16}$/.test(String(r[3])) ? String(r[3]) : '']; }) : [];
  }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function fmt(n) { return Math.round(num(n)).toLocaleString('en-US'); }
  function norm(t) { return String(t).toLowerCase().replace(/[‘’']/g, '').replace(/[^a-z0-9%]+/g, ' ').trim(); }
  function getJSON(url) {
    return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function link(href, text) { var a = h('a', null, text); a.href = href; return a; }
  function lazyMore(sentinel, root, fn) {     // calls fn when the bottom of a list scrolls into view
    if (!('IntersectionObserver' in window)) return function () { fn(true); };
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) fn(); }, { root: root, rootMargin: '0px 0px 300px 0px' });
    io.observe(sentinel);
    return null;
  }

  /* ---------- tabs ---------- */
  var TABS = [].slice.call(document.querySelectorAll('.tabs button'));
  var CUR = 'me', inited = { me: 1 }, NAMES = ['me', 'quests', 'alerts', 'sfx', 'games'];
  function show(v) {
    CUR = v;
    TABS.forEach(function (b) { var on = b.dataset.v === v; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; $('v-' + b.dataset.v).hidden = !on; });
    if (v !== 'sfx') stopSound();
    if (!inited[v]) { inited[v] = 1; (v === 'sfx' ? initSfx : v === 'games' ? initGames : v === 'alerts' ? initAlerts : function () {})(); }
    try { sessionStorage.setItem('droogleTab', v); } catch (e) {}
  }
  TABS.forEach(function (b, i) {
    b.addEventListener('click', function () { show(b.dataset.v); });
    b.addEventListener('keydown', function (e) {     // arrow keys move between tabs (standard tablist behaviour)
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      var n = TABS[(i + d + TABS.length) % TABS.length]; n.focus(); show(n.dataset.v); e.preventDefault();
    });
  });

  /* ======================================================================  QUESTS  */
  var TYPES = {
    main: { label: 'Main quest', c: '#8fe04a', ic: 'i-main', o: 0 },
    side: { label: 'Side quest', c: '#5ec8ff', ic: 'i-side', o: 3 },
    hunt: { label: 'Hunt', c: '#ff5a6e', ic: 'i-hunt', o: 1 },
    hunt_c: { label: 'Hunt', c: '#ff5a6e', ic: 'i-hunt', o: 1 },
    hunt_b: { label: 'Boss hunt', c: '#ff3b54', ic: 'i-boss', o: 2 },
    gold: { label: 'Gold Saucer', c: '#c792ff', ic: 'i-gold', o: 4 },
    chocobo: { label: 'Chocobo', c: '#ffd23f', ic: 'i-choco', o: 5 },
    treasure: { label: 'Treasure', c: '#ff9f5a', ic: 'i-chest', o: 6 }
  };
  var GOLD = { a: 'Treno Auction House', b: 'Gold Saucer', c: 'Deling City Casino' };   // the casino on that week's world map
  function T(q) { return TYPES[q.type] || TYPES.side; }

  // Eastern-time week maths, the same as the quest page on the website
  var dtf = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  function wall(ms) { var o = {}; dtf.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = +p.value; }); return Date.UTC(o.year, o.month - 1, o.day, o.hour % 24, o.minute); }
  function etToUtc(w) { var g = w; for (var i = 0; i < 3; i++) g -= (wall(g) - w); return g; }
  function startOf(week) { return etToUtc(Date.parse(week + 'T00:00:00Z') + 8 * 36e5); }
  function resetAfter(week) { return etToUtc(Date.parse(week + 'T00:00:00Z') + 7 * 864e5 + 8 * 36e5); }
  function nextAt(S) { return S.next ? startOf(S.next) : resetAfter(S.week); }   /* a week off: the engine names the Monday after it (2026-12-27) */
  function dur(ms) { ms = Math.max(0, ms); var m = Math.floor(ms / 6e4), d = Math.floor(m / 1440), hh = Math.floor(m % 1440 / 60), mm = m % 60; return d ? d + 'd ' + hh + 'h' : hh ? hh + 'h ' + mm + 'm' : mm + 'm'; }
  function dayName(week, addDays) { return new Date(Date.parse(week + 'T12:00:00Z') + addDays * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }); }
  function hash(s) { var x = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function mapFor(week) {
    var n = Math.max(0, Math.round((Date.parse(week) - Date.parse(LAUNCH)) / 6048e5)), idx = hash('droogle-map-0') % 3;
    for (var i = 1; i <= n; i++) idx = (idx + 1 + (hash('droogle-map-' + i) & 1)) % 3;
    return 'abc'.charAt(idx);
  }

  function started(q) { return num(q.pct) > 0 || (q.stages || []).some(function (x) { return !!x; }); }
  function stText(q) { return q.status === 'done' ? 'Cleared' : q.status === 'fail' ? 'Failed' : q.status === 'open' && started(q) ? 'In progress' : 'Not started'; }
  function stCls(q) { return q.status === 'done' ? 'done' : q.status === 'fail' ? 'fail' : q.status === 'open' && started(q) ? 'open' : ''; }
  function pct(q) { return q.status === 'done' ? 1 : Math.max(0, Math.min(1, num(q.pct))); }

  // Emote names in quest text become the emote image (only names on the list, only from the guide site)
  var EMOTES = {"drooAdam": "drooAdam.png", "drooBanger": "drooBanger.gif", "drooBatmog": "drooBatmog.png", "drooBlush": "drooBlush.png", "drooCited": "drooCited.gif", "drooCon": "drooCon.png", "drooCozy": "drooCozy.png", "drooCrush": "drooCrush.png", "drooCursed": "drooCursed.png", "drooDance": "drooDance.gif", "drooDead": "drooDead.png", "drooDerp": "drooDerp.png", "drooDrewgasm": "drooDrewgasm.png", "drooDrewriel": "drooDrewriel.png", "drooDroo": "drooDroo.png", "drooFine": "drooFine.png", "drooGeek": "drooGeek.png", "drooGeralt": "drooGeralt.png", "drooGryffindor": "drooGryffindor.png", "drooHello": "drooHello.png", "drooHufflepuff": "drooHufflepuff.png", "drooHuh": "drooHuh.gif", "drooLaraMog": "drooLaraMog.png", "drooLessThan2": "drooLessThan2.png", "drooLurk": "drooLurk.gif", "drooLvlup": "drooLvlup.png", "drooMogPog": "drooMogPog.png", "drooMogRoss": "drooMogRoss.png", "drooMogdalf": "drooMogdalf.png", "drooMoney": "drooMoney.png", "drooNervous": "drooNervous.png", "drooNoted": "drooNoted.png", "drooNut": "drooNut.png", "drooOhmy": "drooOhmy.png", "drooPeaked": "drooPeaked.png", "drooPopcorneo": "drooPopcorneo.png", "drooRage": "drooRage.png", "drooRaid": "drooRaid.png", "drooRave": "drooRave.gif", "drooRavenclaw": "drooRavenclaw.png", "drooShrek": "drooShrek.png", "drooSlytherin": "drooSlytherin.png", "drooSmug": "drooSmug.png", "drooSnake": "drooSnake.png", "drooSnifff": "drooSnifff.gif", "drooSoraWhat": "drooSoraWhat.png", "drooSuffer": "drooSuffer.png", "drooTea": "drooTea.png", "drooTifaheart": "drooTifaheart.png", "drooUglydrew": "drooUglydrew.png", "drooUhoh": "drooUhoh.png", "drooWhoa": "drooWhoa.gif"};
  function textWithEmotes(el, s) {
    String(s).split(/\b(droo[A-Za-z0-9]+)\b/).forEach(function (part, i) {
      if (i % 2 && EMOTES[part]) { var im = h('img', 'emo'); im.src = EMOTE_BASE + EMOTES[part]; im.alt = part; im.title = part; el.appendChild(im); }
      else if (part) el.appendChild(document.createTextNode(part));
    });
    return el;
  }

  var QS = null, OPEN = {}, qTimer = 0, qFails = 0;
  function validQuests(d) {
    if (!d || typeof d !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.week)) || !Array.isArray(d.quests)) return null;
    var qs = d.quests.filter(function (q) { return q && typeof q === 'object' && typeof q.id === 'string' && typeof q.name === 'string'; }).slice(0, 30)
      .map(function (q) {
        return { id: str(q.id, 60), type: str(q.type, 20), name: str(q.name, 80), loc: str(q.loc, 60), lvl: Math.max(1, Math.min(5, Math.round(num(q.lvl) || 1))),
          exp: num(q.exp), paid: !!q.paid, status: str(q.status, 10), desc: str(q.desc, 300), prog: str(q.prog, 120), pct: num(q.pct), emote: str(q.emote, 40),
          stages: Array.isArray(q.stages) ? q.stages.slice(0, 5).map(function (s) { return s === 'done' || s === 'fail' ? s : ''; }) : null };
      });
    if (!qs.length) return null;
    return { week: d.week, next: /^\d{4}-\d{2}-\d{2}$/.test(String(d.next)) && d.next > d.week ? d.next : '', live: !!d.live, stream: Math.max(0, Math.round(num(d.stream))), quests: qs };
  }
  function loadQuests() {
    clearTimeout(qTimer);
    getJSON(QUEST_URL + '?t=' + Math.floor(Date.now() / 6e4)).then(function (d) {
      var v = validQuests(d); if (!v) throw new Error('bad data');
      QS = v; qFails = 0; renderQuests();
    }).catch(function () {
      qFails++;
      if (!QS) { $('qlist').textContent = ''; var m = $('qmsg'); m.hidden = false; m.textContent = 'Quest progress could not be loaded right now. Trying again shortly.'; }
    }).then(function () { qTimer = setTimeout(loadQuests, QS && QS.live ? 30000 : 60000); });
  }

  function questDetail(q, t) {
    var d = h('div', 'qd'); d.id = 'qd-' + q.id;
    add(d, textWithEmotes(h('p'), cap(q.desc) + (q.desc && !/[.!?]$/.test(q.desc) ? '.' : '')));
    if (q.status !== 'done' && q.prog) {
      var prog = q.prog, lab = 'So far';
      if (/^tonight /.test(prog)) { prog = prog.slice(8); lab = 'This stream'; }
      else if (/^best /.test(prog)) { lab = 'Best so far'; prog = prog.slice(5).replace(/^(wave|streak) /, ''); }
      else if (/^stream \d+: /.test(prog)) { lab = cap(prog.split(':')[0]); prog = prog.replace(/^stream \d+: /, ''); }
      var kv = h('div', 'kv'); add(kv, h('span', null, lab), textWithEmotes(h('span'), prog)); d.appendChild(kv);
    }
    if (q.stages && q.stages.length) {
      var st = h('div', 'stages');
      q.stages.forEach(function (s, i) {
        var now = QS.live && (QS.stream || 1) === i + 1 && !s;
        var c = h('span', s || (now ? 'now' : '')); add(c, h('b', null, s === 'done' ? 'Cleared' : s === 'fail' ? 'Missed' : now ? 'Tonight' : 'To do'), document.createTextNode('Stream ' + (i + 1)));
        st.appendChild(c);
      });
      d.appendChild(st);
    }
    if (q.paid) d.appendChild(h('p', null, 'Progress on this one comes from Bits, subs or tips.'));
    var r = h('div', 'reward'); add(r, h('b', null, fmt(q.exp) + ' EXP'), h('span', null, 'When chat clears it, everyone in chat gets ' + fmt(q.exp) + ' nuts.'));
    d.appendChild(r);
    return d;
  }
  function renderQuests() {
    var S = QS, now = Date.now(), list = $('qlist'), head = $('qhead');
    $('qmsg').hidden = true;
    TYPES.gold.label = GOLD[mapFor(S.week)] || 'Gold Saucer';
    // header
    head.textContent = '';
    var done = S.quests.filter(function (x) { return x.status === 'done'; }).length;
    var earned = S.quests.reduce(function (s, x) { return s + (x.status === 'done' ? x.exp : 0); }, 0);
    var h1 = h('div', 'qh1'), lv = h('span', 'live' + (S.live ? ' on' : ''));
    lv.appendChild(h('i'));
    lv.appendChild(document.createTextNode(S.live ? 'Live · stream ' + (S.stream || 1) + ' of the week' : 'Offline'));
    add(h1, h('b', null, 'Week of ' + dayName(S.week, 0)), lv);
    var h2 = h('div', 'qh2'), l = h('span'), r = h('span');
    add(l, h('b', null, done + ' of ' + S.quests.length), document.createTextNode(' cleared' + (earned ? ' · ' + fmt(earned) + ' nuts paid' : '')));
    var before = now < startOf(S.week);
    add(r, document.createTextNode(before ? 'Starts in ' : 'New quests in '), h('b', null, dur((before ? startOf(S.week) : nextAt(S)) - now)));
    add(h2, l, r);
    var m = h('div', 'meter'), mi = h('i'); mi.style.width = (done / S.quests.length * 100).toFixed(1) + '%'; m.appendChild(mi);
    add(head, h1, h2, m);
    if (before) head.appendChild(h('div', 'note', S.week === LAUNCH ? 'Droo’s Weekly Quests begin Monday, Nov 16 at 8 AM ET. Here’s the first week’s board.'
      : 'This week’s quests open ' + dayName(S.week, 0) + ' at 8 AM ET.'));
    // list
    var keep = $('qscroll').scrollTop;
    list.textContent = '';
    S.quests.slice().sort(function (a, b) { return T(a).o - T(b).o; }).forEach(function (q) {
      var t = T(q), li = h('li'), b = h('button', 'qrow ' + (q.status === 'done' ? 'done' : q.status === 'fail' ? 'fail' : ''));
      b.type = 'button'; b.style.setProperty('--c', t.c);
      b.setAttribute('aria-expanded', OPEN[q.id] ? 'true' : 'false'); b.setAttribute('aria-controls', 'qd-' + q.id);
      var top = h('span', 'qtop'), ic = h('span', 'qic'); ic.appendChild(svgUse(t.ic));
      var mn = h('span', 'qmain'), sub = h('span', 'qs');
      add(sub, h('em', null, t.label), document.createTextNode(' · Lv ' + q.lvl + (q.loc && q.type !== 'gold' ? ' · ' + q.loc : '')));
      add(mn, h('span', 'qn', q.name), sub);
      add(top, ic, mn, h('span', 'st ' + stCls(q), stText(q)), svgPath('M6 9l6 6 6-6-1.4-1.4L12 12.2 7.4 7.6z', 'chev'));
      var mini = h('span', 'mini'), mii = h('i'); mii.style.width = (pct(q) * 100).toFixed(1) + '%'; mini.appendChild(mii);
      add(b, top, mini);
      if (OPEN[q.id]) b.appendChild(questDetail(q, t));
      b.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        OPEN[q.id] = !OPEN[q.id]; renderQuests();
      });
      li.appendChild(b); list.appendChild(li);
    });
    $('qscroll').scrollTop = keep;
    var f = $('qfoot'); f.textContent = '';
    add(f, document.createTextNode('Progress updates on its own while the stream is live. '), link('../quests/', 'Open the quest map'));
    livePill(S.live);
  }

  /* ======================================================================  SFX  */
  var SFX = [], SF = 'all', sTimer = 0, sShown = 0, sOrder = [], sNeedle = null, MAT = true;   /* MAT: show the Mature commands (on unless the viewer turned it off) */
  try { MAT = localStorage.getItem('droogleMature') !== '0'; } catch (e) {}
  $('smat').checked = MAT;
  var audio = new Audio(); audio.preload = 'none';
  var cur = null, raf = 0, toastT = 0;

  function cdText(s) { if (!s) return 'no cooldown'; if (s < 60) return s + ' s cooldown'; if (s < 3600) return Math.round(s / 60) + ' min cooldown';
    var hh = Math.floor(s / 3600), mm = Math.round((s % 3600) / 60); return hh + ' hr' + (mm ? ' ' + mm + ' min' : '') + ' cooldown'; }
  function marked(el, text, needle) {      // text with the first match of the (normalized) needle wrapped in <mark>
    var words = String(text).split(/\s+/), nw = words.map(norm), joined = nw.filter(Boolean).join(' '), at = joined.indexOf(needle), pos = 0, a = -1, z = -1;
    if (at < 0 || !needle) { el.textContent = text; return el; }
    for (var k = 0; k < nw.length; k++) { if (!nw[k]) continue; var s0 = pos, e0 = pos + nw[k].length; if (a < 0 && e0 > at) a = k; if (s0 < at + needle.length) z = k; pos = e0 + 1; }
    el.appendChild(document.createTextNode(words.slice(0, a).join(' ') + (a > 0 ? ' ' : '')));
    el.appendChild(h('mark', null, words.slice(a, z + 1).join(' ')));
    el.appendChild(document.createTextNode((z < words.length - 1 ? ' ' : '') + words.slice(z + 1).join(' ')));
    return el;
  }
  function validSfx(d) {
    if (!Array.isArray(d)) return [];
    return d.filter(function (r) { return r && typeof r.c === 'string' && /^![^\s<>]{1,40}$/.test(r.c); }).slice(0, 5000).map(function (r) {
      var okf = function (x) { return typeof x === 'string' && /^(r\/)?[\w.\-]+\.mp3$/i.test(x); };
      var f = Array.isArray(r.f) ? r.f.filter(okf) : (okf(r.f) ? r.f : '');
      var o = { c: r.c, cd: Math.max(0, Math.round(num(r.cd))), p: r.p === 'e' || r.p === 'v' ? r.p : '', f: f, d: num(r.d), q: str(r.q, 500), s: str(r.s, 160),
        t: num(r.t), r: r.r !== undefined ? Math.max(0, Math.round(num(r.r))) : -1, m: r.m ? 1 : 0 };
      o.k = o.c.toLowerCase().slice(1); o.x = o.q ? norm(o.q) : ''; o.y = o.s ? norm(o.s) : '';
      return o;
    });
  }
  function initSfx() {
    $('slede').textContent = 'Loading the SFX list…';
    getJSON(SFX_URL).then(function (d) {
      SFX = validSfx(d); if (!SFX.length) throw new Error('empty');
      var nm = SFX.filter(function (r) { return r.m; }).length; $('smatl').hidden = !nm; $('smatl').title = 'Show the ' + nm.toLocaleString('en-US') + ' Mature SFX';
      applySfx(); })
      .catch(function () { $('slede').textContent = ''; var m = $('smsg'); m.hidden = false; m.textContent = 'The SFX list could not be loaded. Check your connection, then tap Refresh in the menu.'; });
    lazyMore($('smore'), $('sscroll'), function () { if (sShown < sOrder.length) moreSfx(); });
  }
  function sfxRow(r) {
    var li = h('li'); r.el = li;
    var can = r.r < 0 ? !!r.f : r.f && r.f.length;
    var b = h('button', 'play'); b.type = 'button'; b.disabled = !can;
    b.setAttribute('aria-label', can ? 'Play ' + r.c : 'No preview for ' + r.c);
    add(b, svgPath('M7 4.5v15l12-7.5z', 'p'), svgPath('M6 6h12v12H6z', 's'));
    b.addEventListener('click', function () { playSfx(r); });
    var body = h('div', 'sb'), meta = h('div', 'sm');
    if (r.d) meta.appendChild(h('span', null, r.d.toFixed(1) + ' s'));
    meta.appendChild(h('span', null, cdText(r.cd)));
    if (r.r >= 0) meta.appendChild(h('span', 'tag t-r', 'Random' + (r.r ? ' · ' + r.r.toLocaleString('en-US') + ' clips' : '')));
    if (r.p === 'e') meta.appendChild(h('span', 'tag t-e', 'Everyone'));
    if (r.p === 'v') meta.appendChild(h('span', 'tag t-v', 'VIPs too'));
    if (r.m) meta.appendChild(h('span', 'tag t-m', 'Mature'));
    var sc = h('span', 'sc', r.c); sc.setAttribute('role', 'button'); sc.tabIndex = 0; sc.title = 'Copy ' + r.c; sc.setAttribute('aria-label', 'Copy ' + r.c + ' to paste in chat');
    li.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.play')) return; copyCmd(r, sc); });   /* anywhere on the row except the play button */
    sc.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); copyCmd(r, sc); } });
    add(body, sc, meta);
    if (!sNeedle && r.q) body.appendChild(h('div', 'sq one', '“' + r.q + '”'));
    if (sNeedle && sNeedle.n.length > 1) {
      if (!sNeedle.byName(r) && r.x && (' ' + r.x).indexOf(' ' + sNeedle.n) !== -1) { var qd = h('div', 'sq'); qd.appendChild(document.createTextNode('“')); marked(qd, r.q, sNeedle.n); qd.appendChild(document.createTextNode('”')); body.appendChild(qd); }
      if (r.y && (' ' + r.y).indexOf(' ' + sNeedle.n) !== -1) { var fr = h('div', 'sf', 'From '); fr.appendChild(marked(h('i'), r.s, sNeedle.n)); body.appendChild(fr); }
    }
    add(li, b, body, h('div', 'prog'));
    if (cur === r) li.classList.add('playing');
    return li;
  }
  // Tap anywhere on a row (except play) to copy its command. Selecting the name first means that where the host blocks script copying the name is still left selected for the viewer to copy by hand.
  function copyCmd(r, el) {
    var sel = window.getSelection ? window.getSelection() : null, ok = false;
    var done = function () { if (sel) sel.removeAllRanges(); el.classList.add('ok'); setTimeout(function () { el.classList.remove('ok'); }, 1100); toast(r.c + ' copied. Paste it in chat.', true); };
    var fail = function () { toast('Could not copy automatically. ' + r.c + ' is selected so you can copy it.'); };
    if (sel && document.createRange) { var rg = document.createRange(); rg.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(rg); try { ok = document.execCommand('copy'); } catch (e) {} }
    if (ok) { done(); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.c).then(done, fail); else fail();
  }
  function moreSfx() {
    var list = $('slist'), frag = document.createDocumentFragment(), end = Math.min(sOrder.length, sShown + 80);
    for (var i = sShown; i < end; i++) frag.appendChild(sfxRow(sOrder[i]));
    list.appendChild(frag); sShown = end;
  }
  function applySfx() {
    var raw = $('sq').value.trim(), s = raw.toLowerCase().replace(/^!/, ''), n = norm(raw);
    var byName = function (r) { return !s || r.k.indexOf(s) !== -1; };
    sNeedle = raw ? { n: n, byName: byName } : null;
    var src = SF === 'new' ? SFX.slice().sort(function (a, b) { return (b.t || 0) - (a.t || 0) || (a.k < b.k ? -1 : 1); }) : SFX;
    sOrder = src.filter(function (r) {
      if (SF === 'rand' && r.r < 0) return false;
      if (!MAT && r.m) return false;
      return byName(r) || (n.length > 1 && ((r.x && (' ' + r.x).indexOf(' ' + n) !== -1) || (r.y && (' ' + r.y).indexOf(' ' + n) !== -1)));
    });
    $('slist').textContent = ''; sShown = 0; $('sscroll').scrollTop = 0;
    var cnt = sOrder.length.toLocaleString('en-US') + (sOrder.length === 1 ? ' command' : ' commands');
    $('slede').textContent = raw ? cnt + ' match' + (sOrder.length === 1 ? 'es' : '') + ' “' + raw.slice(0, 40) + '”.'
      : cnt + '. Tap a command to copy it. Most need a sub; tags show the ones anyone can use.';
    var m = $('smsg'); m.hidden = sOrder.length > 0; m.textContent = 'No SFX match that search.';
    moreSfx();
  }
  $('sq').addEventListener('input', function () { clearTimeout(sTimer); sTimer = setTimeout(applySfx, 120); });
  $('smat').addEventListener('change', function () {
    MAT = $('smat').checked; try { localStorage.setItem('droogleMature', MAT ? '1' : '0'); } catch (e) {}
    if (!MAT && cur && cur.m) stopSound();
    if (SFX.length) applySfx();
  });
  [].forEach.call($('schips').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      SF = b.dataset.f;
      [].forEach.call($('schips').querySelectorAll('button'), function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (SFX.length) applySfx();
    });
  });

  function toast(t, go) { var e = $('toast'); e.textContent = t; if (go) { var a = link('https://www.twitch.tv/droogle', 'Open Twitch'); a.target = '_blank'; a.rel = 'noopener'; e.appendChild(a); } e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, go ? 5000 : 2600); }
  function stopSound() {
    audio.pause(); cancelAnimationFrame(raf);
    if (cur && cur.el) { cur.el.classList.remove('playing'); var p = cur.el.querySelector('.prog'); if (p) p.style.width = '0'; var b = cur.el.querySelector('.play'); if (b) b.setAttribute('aria-label', 'Play ' + cur.c); }
    cur = null;
  }
  function tick() {
    if (!cur || !cur.el) return;
    var p = cur.el.querySelector('.prog'), d = audio.duration || cur.d || 1;
    if (p) p.style.width = Math.min(100, audio.currentTime / d * 100) + '%';
    raf = requestAnimationFrame(tick);
  }
  function playSfx(r) {
    if (cur === r) { stopSound(); return; }
    stopSound(); cur = r;
    var f = r.f;
    if (Array.isArray(f)) { var j; do { j = Math.floor(Math.random() * f.length); } while (f.length > 1 && j === r.last); r.last = j; f = f[j]; }
    audio.src = AUDIO_BASE + f.split('/').map(encodeURIComponent).join('/'); audio.currentTime = 0;
    r.el.classList.add('playing'); r.el.querySelector('.play').setAttribute('aria-label', 'Stop ' + r.c);
    var pr = audio.play(); if (pr && pr.catch) pr.catch(function () { stopSound(); });
    raf = requestAnimationFrame(tick);
  }
  audio.addEventListener('ended', stopSound);
  audio.addEventListener('error', function () { if (cur) { toast('That sound could not be loaded.'); stopSound(); } });

  /* ======================================================================  GAMES  */
  var GAMES = [], GBAND = [0, 10], gTimer = 0, gShown = 0, gOrder = [];
  var BANDS = [['All', 0, 10], ['10', 10, 10], ['9–9.5', 9, 9.99], ['8–8.5', 8, 8.99], ['7–7.5', 7, 7.99], ['6–6.5', 6, 6.99], ['Under 6', 0, 5.99]];
  function hls(hh, l, s) {        // HLS -> rgb, same as Python's colorsys (the guide's score colours)
    function v(m1, m2, x) { x = (x % 1 + 1) % 1; if (x < 1 / 6) return m1 + (m2 - m1) * x * 6; if (x < .5) return m2; if (x < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - x) * 6; return m1; }
    var m2 = l <= .5 ? l * (1 + s) : l + s - l * s, m1 = 2 * l - m2;
    return [v(m1, m2, hh + 1 / 3), v(m1, m2, hh), v(m1, m2, hh - 1 / 3)];
  }
  function scoreCol(s) { var t = Math.pow(Math.max(0, Math.min(1, (s - 4) / 6)), 1.4), c = hls(t * 130 / 360, .53, .82); return 'rgb(' + c.map(function (x) { return Math.floor(x * 255); }).join(',') + ')'; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function validGames(d) {
    if (!Array.isArray(d)) return [];
    return d.filter(function (g) { return g && typeof g.n === 'string' && isFinite(+g.s); }).slice(0, 2000).map(function (g) {
      var o = { i: Math.round(num(g.i)), n: str(g.n, 120), s: Math.max(0, Math.min(10, num(g.s))), a: typeof g.a === 'string' && /^[a-z0-9-]{1,120}$/.test(g.a) ? g.a : '',
        d: typeof g.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.d) ? g.d : '', e: !!g.e };
      o.k = norm(o.n); return o;
    });
  }
  function initGames() {
    var ch = $('gchips');
    BANDS.forEach(function (b, i) {
      var x = h('button', i ? '' : 'on', b[0]); x.type = 'button'; x.setAttribute('aria-pressed', i ? 'false' : 'true');
      if (i) x.style.setProperty('--c', scoreCol(b[1] || 5));
      x.addEventListener('click', function () {
        GBAND = [b[1], b[2]];
        [].forEach.call(ch.children, function (y) { var on = y === x; y.classList.toggle('on', on); y.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        applyGames();
      });
      ch.appendChild(x);
    });
    $('glede').textContent = 'Loading Droogle’s completed games…';
    getJSON(GAMES_URL).then(function (d) { GAMES = validGames(d); if (!GAMES.length) throw new Error('empty'); statsGames(); applyGames(); })
      .catch(function () { $('glede').textContent = ''; var m = $('gmsg'); m.hidden = false; m.textContent = 'The games list could not be loaded. Check your connection, then tap Refresh in the menu.'; });
    add($('gfoot'), document.createTextNode('Scores are Droogle’s, out of 10.'));
    lazyMore($('gmore'), $('gscroll'), function () { if (gShown < gOrder.length) moreGames(); });
  }
  function statsGames() {
    var avg = GAMES.reduce(function (s, g) { return s + g.s; }, 0) / GAMES.length, tens = GAMES.filter(function (g) { return g.s >= 10; }).length;
    var st = h('div', 'gstats');
    [[GAMES.length, 'games beaten'], [avg.toFixed(1), 'average score'], [tens, 'perfect 10s']].forEach(function (x) { var d = h('div'); add(d, h('b', null, String(x[0])), h('span', null, x[1])); st.appendChild(d); });
    var sc = $('gscroll'); sc.insertBefore(st, sc.firstChild);
  }
  function gameRow(g) {
    var li = h('li'), c = scoreCol(g.s);
    if (g.a) { var im = h('img', 'gart'); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = ART_BASE + g.a + '.jpg'; im.addEventListener('error', function () { im.replaceWith(h('span', 'gph', g.n.charAt(0))); }); li.appendChild(im); }
    else li.appendChild(h('span', 'gph', g.n.charAt(0)));
    var b = h('div', 'gb'), when = '';
    if (g.d) { var p = g.d.split('-'); when = 'Last streamed ' + (g.e ? '~' : '') + MON[+p[1] - 1] + ' ' + p[0]; }
    add(b, h('span', 'gt', g.n), h('span', 'gs', when || 'Beaten #' + g.i));
    var ring = h('div', 'ring'); ring.style.setProperty('--c', c); ring.setAttribute('aria-label', 'Score ' + g.s + ' out of 10');
    var svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', '0 0 40 40'); svg.setAttribute('aria-hidden', 'true');
    [['t', 'none'], ['v', (2 * Math.PI * 16 * g.s / 10).toFixed(1) + ' 200']].forEach(function (x) {
      var ci = document.createElementNS(SVGNS, 'circle'); ci.setAttribute('cx', '20'); ci.setAttribute('cy', '20'); ci.setAttribute('r', '16'); ci.setAttribute('class', x[0]);
      if (x[1] !== 'none') ci.setAttribute('stroke-dasharray', x[1]); svg.appendChild(ci);
    });
    add(ring, svg, h('b', null, String(g.s)));
    add(li, b, ring);
    return li;
  }
  function moreGames() {
    var frag = document.createDocumentFragment(), end = Math.min(gOrder.length, gShown + 50);
    for (var i = gShown; i < end; i++) frag.appendChild(gameRow(gOrder[i]));
    $('glist').appendChild(frag); gShown = end;
  }
  function applyGames() {
    var raw = $('gq').value.trim(), n = norm(raw), so = $('gsort').value;
    gOrder = GAMES.filter(function (g) { return g.s >= GBAND[0] && g.s <= GBAND[1] && (!n || (' ' + g.k).indexOf(' ' + n) !== -1 || g.k.indexOf(n) !== -1); });
    var key = so.replace('-', ''), dir = so.charAt(0) === '-' ? -1 : 1;
    gOrder.sort(function (a, b) {
      var x = key === 'n' ? a.n.toLowerCase() : key === 'd' ? (a.d || '') : a[key], y = key === 'n' ? b.n.toLowerCase() : key === 'd' ? (b.d || '') : b[key];
      return (x < y ? -1 : x > y ? 1 : 0) * dir || (key === 's' ? b.i - a.i : a.i - b.i);
    });
    $('glist').textContent = ''; gShown = 0; $('gscroll').scrollTop = 0;
    $('glede').textContent = raw || GBAND[0] || GBAND[1] < 10 ? gOrder.length + (gOrder.length === 1 ? ' game' : ' games') + ' shown.' : '';
    $('glede').hidden = !$('glede').textContent;
    var m = $('gmsg'); m.hidden = gOrder.length > 0; m.textContent = 'No games match that.';
    moreGames();
  }
  $('gq').addEventListener('input', function () { clearTimeout(gTimer); gTimer = setTimeout(function () { if (GAMES.length) applyGames(); }, 120); });
  $('gsort').addEventListener('change', function () { if (GAMES.length) applyGames(); });

  /* ======================================================================  ALERTS (tip / cheer / gifted-sub amounts)  */
  var ALERTS = [], AICONS = {}, AFILT = 'all', aTimer = 0;
  var AICON_DEF = ['M10.268 21a2 2 0 0 0 3.464 0', 'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'];   /* a bell, if an alert has no icon */
  function validIcons(d) {      /* {name: [svg path data]}: only path commands and numbers are accepted, and the paths are built with DOM calls */
    var o = {}, n = 0; if (!d || typeof d !== 'object' || Array.isArray(d)) return o;
    Object.keys(d).slice(0, 300).forEach(function (k) {
      var v = d[k]; if (!/^[a-z0-9-]{1,40}$/.test(k) || !Array.isArray(v) || !v.length || v.length > 12) return;
      if (v.every(function (p) { return typeof p === 'string' && p.length <= 1200 && /^[MmLlHhVvCcSsQqTtAaZz0-9 .,\-eE]+$/.test(p); })) { o[k] = v; n++; }
    });
    return o;
  }
  function alertIcon(key) {
    var w = h('div', 'ai'), s = h('span'), svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    (AICONS[key] || AICON_DEF).forEach(function (d) { var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); svg.appendChild(p); });
    s.appendChild(svg); w.appendChild(s); return w;
  }
  function validAlerts(d) {
    if (!Array.isArray(d)) return [];
    return d.filter(function (a) { return a && typeof a.n === 'string' && a.n; }).slice(0, 400).map(function (a) {
      var o = { n: str(a.n, 120), b: Math.max(0, Math.round(num(a.b))), g: Math.max(0, Math.round(num(a.g))),
        k: str(a.k, 20), nw: !!a.new, i: typeof a.i === 'string' && /^[a-z0-9-]{1,40}$/.test(a.i) ? a.i : '' };
      o.q = norm(o.n + ' ' + o.k) + ' ' + (o.b || '') + ' ' + (o.g ? o.g + 'gs' : ''); return o;
    });
  }
  function alertRow(a) {
    var li = h('li'), nm = h('div', 'an');
    nm.appendChild(document.createTextNode(a.n));
    if (a.nw) nm.appendChild(h('span', 'tag t-n', 'New'));
    if (a.k) nm.appendChild(h('span', 'tag t-k', a.k));
    var am = h('div', 'aamt');
    function chip(v, label) { var s = h('span'); add(s, h('b', null, v), document.createTextNode(label)); am.appendChild(s); }
    if (a.b) chip(fmt(a.b), 'Bits');
    if (a.g) chip(String(a.g), a.g === 1 ? 'gift sub' : 'gift subs');
    var body = h('div', 'ab'); add(body, nm, am); add(li, alertIcon(a.i), body); return li;
  }
  function applyAlerts() {
    var raw = $('aq').value.trim(), n = norm(raw), amt = raw.replace(/[,\s]/g, '');
    var out = ALERTS.filter(function (a) {
      if (AFILT === 'b' && !a.b) return false; if (AFILT === 'g' && !a.g) return false; if (AFILT === 'new' && !a.nw) return false;
      return !raw || a.q.indexOf(n) !== -1 || (amt && a.q.indexOf(amt) !== -1);
    });
    var frag = document.createDocumentFragment(); out.forEach(function (a) { frag.appendChild(alertRow(a)); });
    var l = $('alist'); l.textContent = ''; l.appendChild(frag); $('ascroll').scrollTop = 0;
    $('alede').textContent = raw || AFILT !== 'all' ? out.length + (out.length === 1 ? ' alert' : ' alerts') + ' shown.'
      : ALERTS.length + ' special alerts. Cheer or gift subs in the exact amount and it plays on stream.';
    var m = $('amsg'); m.hidden = out.length > 0; m.textContent = 'No alerts match that.';
  }
  function initAlerts() {
    $('alede').textContent = 'Loading the special alerts…';
    Promise.all([getJSON(ALERTS_URL), getJSON(AICON_URL).catch(function () { return {}; })]).then(function (r) { AICONS = validIcons(r[1]); ALERTS = validAlerts(r[0]); if (!ALERTS.length) throw new Error('empty'); applyAlerts(); })
      .catch(function () { $('alede').textContent = ''; var m = $('amsg'); m.hidden = false; m.textContent = 'The alerts list could not be loaded. Check your connection, then tap Refresh in the menu.'; });
    add($('afoot'), document.createTextNode('Amounts must match exactly. '), link('../#alerts', 'Tip amounts are on the Dashboard'));
  }
  [].forEach.call($('achips').children, function (x) {
    x.addEventListener('click', function () {
      AFILT = x.dataset.f;
      [].forEach.call($('achips').children, function (y) { var on = y === x; y.classList.toggle('on', on); y.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (ALERTS.length) applyAlerts();
    });
  });
  $('aq').addEventListener('input', function () { clearTimeout(aTimer); aTimer = setTimeout(function () { if (ALERTS.length) applyAlerts(); }, 120); });

  /* ---------- header: live pill + menu ---------- */
  function livePill(on) { var p = $('livep'); p.classList.toggle('on', !!on); p.lastElementChild.textContent = on ? 'Live now' : 'Offline'; p.setAttribute('aria-label', on ? 'Droogle is live. Watch on Twitch' : 'Droogle is offline. Open his Twitch channel'); }
  var menu = $('menu'), mbtn = $('mbtn');
  function setMenu(on) { menu.hidden = !on; mbtn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  mbtn.addEventListener('click', function (e) { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !(e.target.closest && e.target.closest('#menu') && !e.target.closest('a,button'))) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); mbtn.focus(); } });
  $('mref').addEventListener('click', function () { location.reload(); });
  $('mout').addEventListener('click', function () { if (APP.auth) APP.auth.logout(); show('me'); });
  $('mget').addEventListener('click', function () { if (window.DROO_INSTALL) window.DROO_INSTALL.open(); });

  /* ---------- the Me tab (me.js fills it in) ---------- */
  var APP = window.DROO_APP = {
    show: show,
    account: function (who) { $('mout').hidden = !who; },      // me.js calls this whenever the viewer signs in or out
    auth: null                                                 // set by me.js: { login, logout, sync }
  };

  /* ---------- coming back to the app ---------- */
  // Phones keep an app's page alive for days. Back after 10 minutes away: load it fresh, so the profile, lists and the app itself are current.
  var away = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { away = Date.now(); stopSound(); return; }
    if (away && Date.now() - away > 6e5 && navigator.onLine !== false) { location.reload(); return; }
    if (QS) loadQuests();
    if (APP.auth) APP.auth.sync();
  });

  var start = 'me';                 // the Me tab opens first (Andrew 2026-11-12)
  try { var st0 = sessionStorage.getItem('droogleTab'); if (NAMES.indexOf(st0) > 0) start = st0; } catch (e) {}
  function fromHash() { var x = location.hash.slice(1); return NAMES.indexOf(x) >= 0 ? x : ''; }   // the icon's long-press shortcuts, and #me after signing in
  start = fromHash() || start;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  window.addEventListener('hashchange', function () { var x = fromHash(); if (x) show(x); });
  inited.quests = 1; loadQuests();
  show(start);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
