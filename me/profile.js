/* Droogle viewer profile + Moogle Medals (2026-11-12). Shared by the Twitch panel's Me tab and the guide website's
   profile card, so both always show the same thing. The page that loads it works out who the viewer is, fetches their
   entry from profiles/<x>.json and calls draw(); everything else (medal list, rarity, Queen's Blood cards) loads here.
     ext/medals.json             - the medal list, rank titles, avatar frames and tier points (guide site)
     data/medal_rarity.json      - how many active members hold each medal, and the stream days (Quest Engine)
     qb/cards.json               - Queen's Blood card art and draw weights (guide site)
   Fetched text is always placed with textContent / setAttribute, never as HTML. */
(function () {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg', TZ = 'America/New_York';
  var TIER = { b: ['bronze', 'Bronze'], s: ['silver', 'Silver'], g: ['gold', 'Gold'], p: ['platinum', 'Platinum'] };
  var TORD = { b: 0, s: 1, g: 2, p: 3 };
  var BIRD_COL = { Yellow: '#ffd23f', Blue: '#5ec8ff', Green: '#7ee05a', Black: '#9aa3c0', Gold: '#ffb52e' };
  var CLASS_CAP = { Weak: 150, Good: 190, Great: 230, Wonderful: 255 };   // the chocobo classes and their feeding speed caps (chocobo guide)
  var DEF_RANKS = [[0, 'Onion Knight'], [5, 'Freelancer'], [15, 'Squire'], [30, 'Knight'], [50, 'Dragoon'], [80, 'Paladin'], [120, 'Sage'],
    [175, 'Dark Knight'], [250, 'Holy Knight'], [350, 'Mystic Knight'], [500, 'Champion of Light'], [700, 'Moogle Monarch']];
  var DEF_FRAMES = [[15, 'b'], [50, 's'], [175, 'g'], [400, 'p']], DEF_PTS = { b: 1, s: 3, g: 10, p: 25 };
  var WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function str(x, max) { return typeof x === 'string' ? x.slice(0, max || 400) : (typeof x === 'number' ? String(x) : ''); }
  function num(x) { var n = +x; return isFinite(n) ? n : 0; }
  function fmt(n) { return Math.round(num(n)).toLocaleString('en-US'); }
  function slug(n) { return n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
  function getJSON(url) { return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function qbTier(w) { return w <= 6 ? 'ur' : w <= 11 ? 'vr' : w <= 19 ? 'r' : w <= 31 ? 'u' : 'c'; }
  function spot(n, of) { return n > 0 ? '#' + fmt(n) + (of ? ' of ' + fmt(of) : '') : ''; }
  // days are counted from 1970-01-01 (the Quest Engine's earned dates and stream days, Droogle's local dates)
  var dparts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function etDay(ms) { var o = {}; dparts.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = +p.value; }); return Math.floor(Date.UTC(o.year, o.month - 1, o.day) / 864e5); }
  function today() { return etDay(Date.now()); }
  function streamDay() { return etDay(Date.now() - 6 * 36e5); }      // a stream that runs past midnight stays on its evening
  function dayText(d, long) { return new Date(d * 864e5).toLocaleDateString('en-US', long ? { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' } : { timeZone: 'UTC', month: 'short', day: 'numeric' }); }
  function isoDay(s) {               // "yyyy-mm-dd", or "mm-dd" for a window that comes back every year (this year's date)
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m && (m = /^(\d{2})-(\d{2})$/.exec(String(s || '')))) m = [0, new Date(today() * 864e5).getUTCFullYear(), m[1], m[2]];
    return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null;
  }

  window.DroogleProfile = function (cfg) {
    var SITE = cfg.site, IMG = cfg.img, CLS = cfg.cls || {};
    var RARITY_URL = SITE + 'data/medal_rarity.json';   /* live data, copied onto the Dashboard site by its publish workflow */
    var BTLB = false, BTLK = 'a';   /* Battle Levels leaderboard: open?, which board */
    var ME = null, MEDALS = null, RAR = null, QBCARDS = null, showAllCards = false, MEVIEW = 'profile', MFILTER = 'all';
    var MTIER = { b: 1, s: 1, g: 1, p: 1 }, MOPEN = '';   /* tier dropdown (Dashboard only, cfg.tierFilter; Andrew 2026-11-14) */
    var MCAT = '';   /* Dashboard: View / Category / Tier dropdowns, left-aligned; MOPEN = the open one (Andrew 2026-11-16) */
    var MQ = '', MSF = false;   /* Dashboard: search box for medal names, left of the dropdowns (Andrew 15:31); MSF = it has focus:
                                   the box then widens over the dropdowns, which come back when you click away (Andrew 15:59) */
    function qOk(m) { return !MQ || m.n.toLowerCase().indexOf(MQ.toLowerCase()) >= 0; }
    function catOk(m) { return (!MCAT || m.c === MCAT) && qOk(m); }
    var MJUMP = null;   /* a medal to scroll to once the Medals view is drawn (cfg.medalJump; Andrew 2026-11-15) */
    /* New view (Andrew 2026-12-20 12:55: "add New as a selection. It will show any medals that have been created in the last 10 days"):
       medals.json "a" = the day a medal was added (YYYY-MM-DD) */
    function addedDay(m) { return m.a == null ? null : m.a; }   // day number (validMedals turns "YYYY-MM-DD" into days)
    function isNewMedal(m) { return m.a != null && today() - m.a <= 10; }
    function tierOk(m) { return !cfg.tierFilter || !!MTIER[m.t]; }
    /* Dashboard: the $ box hides medals that need a sub, bits or a tip (m.paid) and the counts follow; rank and score don't change.
       Remembered in this browser (Andrew 2026-11-17 08:41); $ tag on those medals (08:43) */
    var MPAID = true; try { if (localStorage.getItem('droogleMedalsPaid') === '0') MPAID = false; } catch (e) {}
    function paidOk(m) { return !cfg.tierFilter || MPAID || !m.paid; }
    var FREE = cfg.tierFilter ? 'Most medals are free to earn' : 'Every medal is free to earn';
    function tiersOn() { return ['b', 's', 'g', 'p'].filter(function (t) { return MTIER[t]; }); }
    try { var sv = sessionStorage.getItem('droogleMeView'); if (sv === 'medals' || (sv === 'collect' && cfg.collect)) MEVIEW = sv; } catch (e) {}

    function section(title, extra, cls) { var s = h('section', 'msec' + (cls ? ' ' + cls : '')), hd = h('div', 'mh'); add(hd, h('h3', null, title), extra ? h('span', null, extra) : null); s.appendChild(hd); return s; }
    function medalImg(t, cls) { var im = h('img', cls); im.src = IMG + 'medal_' + TIER[t][0] + '.png'; im.alt = TIER[t][1] + ' medal'; return im; }

    /* ---------- data ---------- */
    function validProfile(r) {
      if (!r || typeof r !== 'object') return null;
      var o = { p: r.p != null ? Math.max(0, num(r.p)) : null, pr: num(r.pr), h: r.h != null ? Math.max(0, num(r.h)) : null, hr: num(r.hr), r: str(r.r, 60),
        g: r.g != null ? Math.max(0, num(r.g)) : null, i: [], c: [], q: null, m: {}, me: {}, ms: r.ms != null ? Math.max(0, num(r.ms)) : null, msr: num(r.msr), a: null, fd: (num(r.fd) > 13000 && num(r.fd) < 40000) ? Math.floor(num(r.fd)) : 0 };
      if (r.ac && typeof r.ac === 'object' && Array.isArray(r.ac.b) && num(r.ac.n) > 0 && num(r.ac.s) > 0) {   /* this season's Activity Score (2026-12-17) */
        o.ac = { n: Math.floor(num(r.ac.n)), s: Math.floor(num(r.ac.s)), r: Math.max(0, Math.floor(num(r.ac.r))), b: r.ac.b.slice(0, 6).map(function (x) { return Math.max(0, num(x)); }) };
        while (o.ac.b.length < 6) o.ac.b.push(0);
      }
      if (Array.isArray(r.sc)) o.sc = r.sc.slice(0, 3).map(String).filter(function (x) { return /^[a-z0-9_]{1,30}$/.test(x); });   /* showcase medals they picked (2026-12-17) */
      if (r.cl && typeof r.cl === 'object') { o.cl = { own: [], fav: [] }; ['own', 'fav'].forEach(function (k) { if (Array.isArray(r.cl[k])) o.cl[k] = r.cl[k].slice(0, 300).filter(function (x) { return /^[a-z0-9_]{1,30}$/.test(String(x)); }); }); if (r.cl.p === 1) o.cl.p = 1; }   /* p: their Display Case is private (2026-12-18) */
      if (r.m && typeof r.m === 'object') Object.keys(r.m).slice(0, 200).forEach(function (k) { if (/^[a-z0-9_]{1,30}$/.test(k) && num(r.m[k]) > 0) o.m[k] = num(r.m[k]); });
      if (r.me && typeof r.me === 'object') Object.keys(r.me).slice(0, 400).forEach(function (k) { var d = num(r.me[k]); if (/^[a-z0-9_]{1,30}$/.test(k) && d > 15000 && d < 40000) o.me[k] = Math.floor(d); });
      if (r.a && typeof r.a === 'object') {
        o.a = { n: Math.max(0, num(r.a.n)), s: Math.max(0, num(r.a.s)), b: Math.max(0, num(r.a.b)), f: num(r.a.f), d: [], o: r.a.o ? 1 : 0, fg: str(r.a.fg, 70), tg: str(r.a.tg, 70), tc: Math.max(0, num(r.a.tc)) };
        if (Array.isArray(r.a.d)) o.a.d = r.a.d.slice(0, 400).map(num).filter(function (d) { return d > 15000 && d < 40000; });
      }
      if (r.b && typeof r.b === 'object') {     /* battle EXP [exp, spot] (Dashboard only, cfg.rpg; Andrew 2026-11-14) */
        o.b = {}; ['a', 'h'].forEach(function (k) { var x = r.b[k]; if (Array.isArray(x) && num(x[0]) > 0) o.b[k] = [Math.floor(num(x[0])), Math.max(0, Math.floor(num(x[1])))]; });
        if (!o.b.a && !o.b.h) o.b = null;
      }
      if (r.i && typeof r.i === 'object') Object.keys(r.i).slice(0, 80).forEach(function (k) { if (/^[A-Za-z0-9' .\-]{1,40}$/.test(k) && num(r.i[k]) > 0) o.i.push([k, num(r.i[k])]); });
      if (Array.isArray(r.c)) r.c.slice(0, 5).forEach(function (b) {
        if (!Array.isArray(b) || b.length < 8) return;
        var col = BIRD_COL[b[1]] ? b[1] : 'Yellow';
        o.c.push({ slot: num(b[0]), color: col, sex: b[2] === 'Female' ? 'Female' : b[2] === 'Male' ? 'Male' : '', cls: CLASS_CAP[b[3]] ? b[3] : '', wins: Math.max(0, num(b[4])),
          name: str(b[5], 30), speed: Math.max(0, Math.min(255, num(b[6]))), primary: b[7] === 1 });
      });
      o.c.sort(function (a, b) { return (b.primary ? 1 : 0) - (a.primary ? 1 : 0) || a.slot - b.slot; });
      if (r.q && typeof r.q === 'object') {
        o.q = { r: str(r.q.r, 60), s: r.q.s != null ? num(r.q.s) : null, qr: num(r.q.qr), c: [], le: [] };
        if (r.q.le && typeof r.q.le === 'object') Object.keys(r.q.le).slice(0, 20).forEach(function (k) { if (/^\d{1,3}$/.test(k) && num(r.q.le[k]) > 0) o.q.le.push([k, num(r.q.le[k])]); });   /* Limited Edition cards (2026-11-28) */
        if (r.q.c && typeof r.q.c === 'object') Object.keys(r.q.c).slice(0, 400).forEach(function (k) { if (k.length <= 60 && num(r.q.c[k]) > 0) o.q.c.push([k, num(r.q.c[k])]); });
      }
      return o;
    }
    /* a puzzle medal's real rule (Andrew 2026-12-03): scrambled in medals.json, shown only once the viewer has earned it */
    function medalHow(m) {
      if (!m.h) return '';
      try {
        var b = atob(m.h), k = unescape(encodeURIComponent(m.id)), o = '';
        for (var i = 0; i < b.length; i++) o += String.fromCharCode(b.charCodeAt(i) ^ k.charCodeAt(i % k.length));
        return decodeURIComponent(escape(o)).slice(0, 300);
      } catch (e) { return ''; }
    }
    function validMedals(d) {
      if (!d || !Array.isArray(d.medals) || !Array.isArray(d.cats)) return null;
      var cats = d.cats.filter(function (c) { return c && typeof c.id === 'string' && typeof c.n === 'string'; }).map(function (c) { return { id: str(c.id, 20), n: str(c.n, 40) }; });
      var ms = d.medals.filter(function (m) { return m && TIER[m.t] && typeof m.id === 'string' && typeof m.n === 'string' && Array.isArray(m.r) && m.r.length; }).slice(0, 400).map(function (m) {
        return { id: str(m.id, 30), c: str(m.c, 20), t: m.t, n: str(m.n, 60), d: str(m.d, 120), h: typeof m.h === 'string' ? m.h.slice(0, 600) : '', from: isoDay(m.from), until: isoDay(m.until), a: isoDay(m.a), s: m.s === 1, paid: m.paid === 1,
          r: m.r.filter(function (x) { return Array.isArray(x) && typeof x[0] === 'string' && /^[a-z0-9_]{1,30}$/.test(x[0]) && num(x[1]) > 0; }).map(function (x) { return [x[0], num(x[1])]; }) };
      }).filter(function (m) { return m.r.length; });
      var pts = {}; ['b', 's', 'g', 'p'].forEach(function (t) { pts[t] = d.pts && num(d.pts[t]) > 0 ? num(d.pts[t]) : DEF_PTS[t]; });
      var ranks = Array.isArray(d.ranks) ? d.ranks.filter(function (x) { return Array.isArray(x) && typeof x[1] === 'string'; }).map(function (x) { return [num(x[0]), str(x[1], 30)]; }) : [];
      var frames = Array.isArray(d.frames) ? d.frames.filter(function (x) { return Array.isArray(x) && TIER[x[1]]; }).map(function (x) { return [num(x[0]), x[1]]; }) : [];
      ranks.sort(function (a, b) { return a[0] - b[0]; }); frames.sort(function (a, b) { return a[0] - b[0]; });
      return { cats: cats, medals: ms, pts: pts, ranks: ranks.length ? ranks : DEF_RANKS, frames: frames.length ? frames : DEF_FRAMES,
        max: ms.reduce(function (s, m) { return s + pts[m.t]; }, 0) };
    }
    function validRarity(d) {
      if (!d || typeof d !== 'object' || !d.m || typeof d.m !== 'object') return null;
      var o = { act: Math.max(0, num(d.act)), all: Math.max(0, num(d.all)), m: {}, streams: [] };
      Object.keys(d.m).slice(0, 400).forEach(function (k) { var v = d.m[k]; if (/^[a-z0-9_]{1,30}$/.test(k) && Array.isArray(v)) o.m[k] = [Math.max(0, num(v[0])), Math.max(0, num(v[1]))]; });
      if (Array.isArray(d.streams)) o.streams = d.streams.slice(-500).map(num).filter(function (x) { return x > 15000 && x < 40000; });
      return o;
    }
    function loadAll() {
      if (!MEDALS && !loadAll.m) { loadAll.m = 1; getJSON(SITE + 'ext/medals.json').then(function (d) { MEDALS = validMedals(d) || { cats: [], medals: [], failed: true }; })
        .catch(function () { MEDALS = { cats: [], medals: [], failed: true }; }).then(function () { loadAll.m = 0; redraw(); }); }
      if (!RAR && !loadAll.r) { loadAll.r = 1; getJSON(RARITY_URL + '?t=' + Math.floor(Date.now() / 6e5)).then(function (d) { RAR = validRarity(d) || { none: 1 }; })
        .catch(function () { RAR = { none: 1 }; }).then(function () { loadAll.r = 0; redraw(); }); }
    }

    /* ---------- medal state ---------- */
    function medalState(m, P) {      // earned?, earned day, progress 0..1, progress text, limited-window text
      var st = P ? P.m : {}, day = P && P.me[m.id] ? P.me[m.id] : null;
      var fr = m.r.map(function (x) { return Math.min(1, (st[x[0]] || 0) / x[1]); });
      var t = streamDay(), open = (m.from == null || t >= m.from) && (m.until == null || t <= m.until);   /* stream day, like the engine (2026-12-12) */
      var earned = day != null || (open && fr.every(function (f) { return f >= 1; }));
      var p = fr.reduce(function (a, b) { return a + b; }, 0) / fr.length, txt = '', lim = '';
      if (!earned && open) {
        if (m.r.length === 1 && m.r[0][1] > 1) txt = fmt(Math.min(st[m.r[0][0]] || 0, m.r[0][1])) + ' / ' + fmt(m.r[0][1]);
        else if (m.r.length > 1) txt = fr.filter(function (f) { return f >= 1; }).length + ' of ' + m.r.length + ' done';
      }
      if (m.s && m.from != null && m.until != null) lim = open ? 'Seasonal, now until ' + dayText(m.until) : 'Seasonal, every year ' + dayText(m.from) + '–' + dayText(m.until);
      else if (m.from != null || m.until != null) {
        if (m.from != null && t < m.from) lim = 'Opens ' + dayText(m.from);
        else if (m.until != null && t > m.until) lim = 'Event ended';
        else lim = m.until != null ? 'Limited time, until ' + dayText(m.until) : 'Limited time';
      }
      return { earned: earned, day: day, p: open ? p : 0, txt: txt, lim: lim, open: open };
    }
    function rarity(m) {             // share of active members holding it
      if (!RAR || RAR.none || !RAR.m[m.id]) return null;
      var c = RAR.m[m.id], base = RAR.act > 0 ? RAR.act : RAR.all, n = RAR.act > 0 ? c[0] : c[1];
      if (!base) return null;
      // 2026-12-12 (EmpyreanRose): a medal held only by members who aren't active right now (e.g. Prodigal, earned by
      // returners) used to read "No active member has this yet". Fall back to the all-time holders.
      if (n === 0 && RAR.act > 0 && c[1] > 0) {
        var pa = c[1] / (RAR.all || 1) * 100;
        return { pc: pa, n: c[1], base: RAR.all, label: 'Legendary', cls: 'leg',
          text: c[1] + (c[1] === 1 ? ' member has' : ' members have') + ' this (none active right now)' };
      }
      var pc = n / base * 100;
      return { pc: pc, n: n, base: base, label: pc <= 2 ? 'Legendary' : pc <= 10 ? 'Rare' : pc <= 30 ? 'Uncommon' : 'Common',
        cls: pc <= 2 ? 'leg' : pc <= 10 ? 'rare' : pc <= 30 ? 'unc' : 'com',
        text: n === 0 ? 'No member has this yet' : (pc < 1 ? '<1' : Math.round(pc)) + '% of active members' };
    }
    function scoreOf(P, states) {
      if (P && P.ms != null) return P.ms;
      var s = 0; MEDALS.medals.forEach(function (m) { if (states[m.id].earned) s += MEDALS.pts[m.t]; }); return s;
    }
    function rankOf(score) {
      var R = MEDALS && MEDALS.ranks ? MEDALS.ranks : DEF_RANKS, cur = R[0], nxt = null;
      for (var i = 0; i < R.length; i++) { if (score >= R[i][0]) { cur = R[i]; nxt = R[i + 1] || null; } }
      return { name: cur[1], at: cur[0], next: nxt, lv: R.indexOf(cur) + 1 };
    }
    function frameOf(score) { var F = MEDALS && MEDALS.frames ? MEDALS.frames : DEF_FRAMES, f = ''; F.forEach(function (x) { if (score >= x[0]) f = x[1]; }); return f; }
    function allStates(P) { var s = {}; if (MEDALS && MEDALS.medals) MEDALS.medals.forEach(function (m) { s[m.id] = medalState(m, P); }); return s; }
    function rarest(P, states, n) {
      return MEDALS.medals.filter(function (m) { return states[m.id].earned; }).sort(function (a, b) {
        var ra = rarity(a), rb = rarity(b);
        return (ra ? ra.pc : 101) - (rb ? rb.pc : 101) || TORD[b.t] - TORD[a.t] || (states[b.id].day || 0) - (states[a.id].day || 0);
      }).slice(0, n);
    }

    /* ---------- shop and picks through the order server (Andrew 2026-12-17) ----------
       cfg.api = { base: 'https://…', auth: function () { return headers or null } }. Only signed-in viewers get one.
       Orders queue on the server; the Quest Engine on Droogle's PC does the purchase (Gil, stock, inventory) and answers. */
    var API = cfg.api || null, SHOP = null, SHOPAT = 0, MINE = null, ORD = {}, QTY = {}, PICK = null, PICKMSG = '';
    var SHOPQ = '', SHOPFOC = null, ITEMD = null;
    var INV = null, INVAT = 0, QBNAME = /^[^<>"\\]{1,40}$/;
    var QBQ = '', QBQTY = {}, QBCONF = null, QBCART = null, QBEXTRA = false;   /* selling Queen's Blood cards (2026-12-17 14:02) */
    var SHOPMODE = 'buy', SQTY = {}, SELLCONF = null, SCART = null;   /* Item Shop: Buy or Sell (sell back at half the regular price; Andrew 2026-12-17 11:34) */   /* live Gil + item counts from Droogle's stream PC (inventory.ini), newer than the 20-minute profile (Andrew 2026-12-17 11:03) */   /* ITEMD: item id → what it does, from ext/items.json (Andrew 2026-12-17 10:02) */   /* Item Shop search text (kept through redraws) and the caret to restore if a redraw lands mid-typing (Andrew 2026-12-17 10:01) */
    function shopKey(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }   /* "Hi-Potion", "hi potion", "Maiden’s" all compare alike */
    function shopHit(name, q) { var k = shopKey(name); return String(q).toLowerCase().split(/\s+/).every(function (w) { w = shopKey(w); return !w || k.indexOf(w) >= 0; }); }
    function apiReq(method, path, body) {
      var hd = API && API.auth ? API.auth() : null; if (!hd) return Promise.reject({ code: 'auth' });
      var o = { method: method, headers: {}, credentials: 'omit', cache: 'no-store' };
      Object.keys(hd).forEach(function (k) { o.headers[k] = hd[k]; });
      if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      return fetch(API.base + path, o).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw { code: (j && j.error) || 'http' + r.status }; return j; });
      }, function () { throw { code: 'net' }; });
    }
    function validShop(d) {
      var o = { sale: !!(d && d.sale === 1), bot: !(d && d.bot === 0), items: [], season: null };   /* bot: Mog_B0T (Streamlabs Chatbot) is running; purchases need it (2026-12-17 10:45) */
      if (d && Array.isArray(d.items)) d.items.slice(0, 80).forEach(function (x) {
        if (x && /^[a-z0-9_]{1,40}$/.test(String(x.id)) && typeof x.n === 'string' && num(x.p) > 0) o.items.push({ id: x.id, n: str(x.n, 40), p: num(x.p), b: num(x.b) || num(x.p), s: num(x.s) || Math.floor((num(x.b) || num(x.p)) / 2) });
      });
      if (d && d.season && Array.isArray(d.season.items)) {
        o.season = { id: str(d.season.id, 20), items: {} };
        d.season.items.slice(0, 40).forEach(function (x) { if (x && /^[a-z0-9_]{1,30}$/.test(String(x.id))) o.season.items[x.id] = { price: num(x.price), stock: x.stock == null ? null : num(x.stock), left: x.left == null ? null : num(x.left) }; });
      }
      o.qb = [];   /* Queen's Blood cards the card shop buys: [number, name, Gil, points] (2026-12-17 14:02) */
      if (d && Array.isArray(d.qb)) d.qb.slice(0, 200).forEach(function (x) {
        if (Array.isArray(x) && /^\d{1,3}[A-Z]?$/.test(String(x[0])) && typeof x[1] === 'string' && QBNAME.test(x[1]) && num(x[2]) > 0) o.qb.push({ id: String(x[0]), n: x[1], v: num(x[2]), pt: num(x[3]) });
      });
      return o;
    }
    function loadShop(force) {
      if (!API || loadShop.busy || (!force && SHOP && Date.now() - SHOPAT < 60000)) return;
      loadShop.busy = 1;
      fetch(API.base + '/v1/shop', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { SHOP = validShop(d); SHOPAT = Date.now(); }, function () { if (!SHOP) SHOP = validShop(null); SHOPAT = Date.now(); })
        .then(function () { loadShop.busy = 0; redraw(); });
    }
    function loadMine() {          // their latest picks, newer than the 20-minute profile data
      if (!API || MINE || loadMine.busy) return; loadMine.busy = 1;
      apiReq('GET', '/v1/me').then(function (j) { MINE = { medals: null, favs: null, priv: null }; if (j && j.picks) { MINE.medals = Array.isArray(j.picks.medals) ? j.picks.medals : null; MINE.favs = Array.isArray(j.picks.favs) ? j.picks.favs : null; MINE.priv = typeof j.picks.priv === 'boolean' ? j.picks.priv : null; } },
        function () { MINE = { medals: null, favs: null }; }).then(function () { loadMine.busy = 0; redraw(); });
    }
    var ERRS = { busy: 'You have 5 orders waiting already. Let those finish first.', slow: 'One moment between orders, then try again.',
      share: 'Share your Twitch identity with this panel first.', auth: 'Couldn’t confirm who you are. Reload and try again.', bad: 'That order didn’t look right. Reload and try again.',
      net: 'Couldn’t reach the shop. Check your connection and try again.' };
    function errText(e) { return ERRS[e && e.code] || 'Something went wrong. Try again in a minute.'; }
    function track(key, id, onOk) { ORD[key] = { st: 'wait', id: id, at: Date.now() }; redraw(); poll(key, onOk); }
    function poll(k, onOk) {
      var o = ORD[k]; if (!o || o.st !== 'wait') return;
      var age = Date.now() - o.at;
      if (age > 17 * 60000) { ORD[k] = { st: 'fail', msg: 'Droogle’s stream PC didn’t pick this up, so it was cancelled. Nothing was charged.' }; redraw(); return; }
      setTimeout(function () {
        if (ORD[k] !== o) return;
        apiReq('GET', '/v1/order/' + o.id).then(function (r) {
          if (ORD[k] !== o) return;
          if (r.state === 'ok' || r.state === 'fail') {
            var g = typeof r.gil === 'number' && isFinite(r.gil) && r.gil >= 0 ? Math.floor(r.gil) : null;   /* Droogle's stream PC sends the Gil left after the order (2026-12-17 10:19) */
            ORD[k] = { st: r.state, msg: str(r.msg, 200) };
            if (r.state === 'ok') { if (onOk) onOk(g != null); }
            loadShop(true);   /* fresh stock, and the 'bot not running' notice if that's why it failed */
            if (g != null && ME && ME.p) setGil(ME.p, g);
            setTimeout(fetchInv, 1200);   /* the result's inventory snapshot (exact counts) */
            redraw(); return;
          }
          if (!o.slow && Date.now() - o.at > 30000) { o.slow = true; redraw(); }
          poll(k, onOk);
        }, function () { poll(k, onOk); });
      }, age < 30000 ? 2500 : 6000);
    }
    function order(key, kind, item, qty, onOk) {
      if (ORD[key] && (ORD[key].st === 'send' || ORD[key].st === 'wait')) return;
      ORD[key] = { st: 'send', at: Date.now() }; redraw();
      apiReq('POST', '/v1/order', { kind: kind, item: item, qty: qty }).then(function (j) { track(key, j.id, onOk); },
        function (e) { ORD[key] = { st: 'fail', msg: errText(e) }; redraw(); });
    }
    function bumpQb(P, name, q) {   /* the same guess for a Queen's Blood card */
      if (!P.q || !P.q.c) return; var x = P.q.c.filter(function (y) { return y[0] === name; })[0];
      if (x) { x[1] = Math.max(0, x[1] + q); if (!x[1]) P.q.c.splice(P.q.c.indexOf(x), 1); }
    }
    function bumpInv(P, name, q) {   /* a guess until the exact counts arrive; never below 0 (Andrew 12:42 saw -2 right after a sale) */
      var x = P.i.filter(function (y) { return y[0].toLowerCase() === name.toLowerCase(); })[0];
      if (x) { x[1] = Math.max(0, x[1] + q); if (!x[1]) P.i.splice(P.i.indexOf(x), 1); }
      else if (q > 0) P.i.push([name, q]);
    }
    /* take a finished order's cost off the Gil shown, so it's right until the next profile update brings the exact figure (Andrew 2026-12-17 10:12) */
    function useInv(P) {   /* put the live counts on the profile if they're newer than it */
      if (!P || !INV || !(INVAT > (ME && ME.t ? Date.parse(ME.t) || 0 : 0))) return false;
      P.i = INV.i.map(function (x) { return [x[0], x[1]]; }); if (INV.g != null) setGil(P, INV.g);   /* copies: a guess must never change the exact counts */
      if (INV.q) { if (!P.q) P.q = { c: [], le: [], r: '', s: null, qr: null }; P.q.c = INV.q.map(function (x) { return [x[0], x[1]]; }); }
      return true;
    }
    function takeInv(r) {
      if (!r || !r.inv || !Array.isArray(r.inv.i) || !(num(r.at) >= INVAT)) return false;   /* the same snapshot again still wins over the guesses made since */
      var i = []; r.inv.i.slice(0, 120).forEach(function (x) { if (Array.isArray(x) && typeof x[0] === 'string' && /^[A-Za-z0-9' .\-]{1,40}$/.test(x[0]) && num(x[1]) > 0) i.push([x[0], num(x[1])]); });
      var qc = null; if (Array.isArray(r.inv.q)) { qc = []; r.inv.q.slice(0, 200).forEach(function (x) { if (Array.isArray(x) && typeof x[0] === 'string' && QBNAME.test(x[0]) && num(x[1]) > 0) qc.push([x[0], num(x[1])]); }); }
      INV = { g: typeof r.inv.g === 'number' && r.inv.g >= 0 ? Math.floor(r.inv.g) : null, i: i, q: qc }; INVAT = num(r.at);
      if (useInv(ME && ME.p)) redraw(); return true;
    }
    function fetchInv() { if (API) apiReq('GET', '/v1/inv').then(takeInv, function () {}); }
    function loadInv() {   /* ask the stream PC for a fresh copy (answered within a few seconds while Streamer.bot runs) */
      if (!API || loadInv.busy) return; loadInv.busy = 1; loadInv.last = Date.now();
      apiReq('POST', '/v1/inv').then(function (j) {
        var want = num(j && j.req_at), n = 0;
        (function tick() { setTimeout(function () { apiReq('GET', '/v1/inv').then(function (r) { if (r && num(r.at) >= want && want) { takeInv(r); loadInv.busy = 0; return; } if (++n < 8) tick(); else loadInv.busy = 0; }, function () { if (++n < 8) tick(); else loadInv.busy = 0; }); }, 2000); })();
      }, function () { loadInv.busy = 0; });
    }
    function setGil(P, g) { if (P.p != null || P.g == null) P.p = g; if (P.g != null) P.g = g; }   /* the exact figure from the stream PC */
    function gainGil(P, amt) { if (!P || !(amt > 0)) return; if (P.p != null) P.p += amt; if (P.g != null) P.g += amt; }   /* a sale, until the exact figure arrives */
    function spendGil(P, amt) {
      if (!P || !(amt > 0)) return;
      if (P.p != null) P.p = Math.max(0, P.p - amt);
      if (P.g != null) P.g = Math.max(0, P.g - amt);   /* nuts and Gil are one purse (GilSync) */
    }
    var CART = null;   /* the "Buy all" request while it's being sent, or its error (Andrew 2026-12-17 02:12) */
    /* − / +: a tap moves 1; pressing and holding moves 10, then 10 more every moment it's held (Andrew 2026-12-17 12:29).
       step(n) reads the current count itself, because each change redraws the row and its buttons. */
    var HOLD = null;
    function holdBtn(b, step) {
      b.addEventListener('pointerdown', function (e) {
        if ((e.pointerType === 'mouse' && e.button !== 0) || b.disabled) return;
        holdEnd(); var H = HOLD = { used: false, at: Date.now() };
        H.t = setTimeout(function tick() {
          if (HOLD !== H || Date.now() - H.at > 15000) return;
          H.used = true; if (step(10) !== false) H.t = setTimeout(tick, 350);
        }, 450);
      });
      b.addEventListener('click', function () { if (holdBtn.skip) { holdBtn.skip = false; return; } step(1); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });   /* a long press on a phone isn't a right-click */
    }
    function holdEnd() {
      if (!HOLD) return; clearTimeout(HOLD.t);
      if (HOLD.used) { holdBtn.skip = true; setTimeout(function () { holdBtn.skip = false; }, 400); }   /* the release after a hold isn't also a tap */
      HOLD = null;
    }
    document.addEventListener('pointerup', holdEnd, true); document.addEventListener('pointercancel', holdEnd, true);
    window.addEventListener('blur', function (e) { if (e.target === window) holdEnd(); });   /* the page losing focus, not a button blurring as the row redraws */
    function cartSend(kind, lines, P) {   /* Buy all / Sell all: one order per item, the stream PC takes them in turn */
      var sell = kind === 'sell', C = sell ? SCART : CART;
      if (C && C.st === 'send') return;
      C = { st: 'send' }; if (sell) SCART = C; else CART = C; redraw();
      apiReq('POST', '/v1/orders', { kind: sell ? 'sell' : 'shop', items: lines.map(function (l) { return { item: l.it.id, qty: l.q }; }) }).then(function (j) {
        if (sell) SCART = null; else CART = null;
        (j.orders || []).forEach(function (o) {
          var l = lines.filter(function (x) { return x.it.id === o.item; })[0]; if (!l) return;
          if (sell) { SQTY[o.item] = 0; track('x:' + o.item, o.id, function (exact) { bumpInv(P, l.it.n, -l.q); if (!exact) gainGil(P, l.q * l.it.s); }); }
          else { QTY[o.item] = 0; track('s:' + o.item, o.id, function (exact) { bumpInv(P, l.it.n, l.q); if (!exact) spendGil(P, l.q * l.it.p); }); }
        });
        redraw();
      }, function (e) { var f = { st: 'fail', msg: errText(e) }; if (sell) SCART = f; else CART = f; redraw(); });
    }
    function ordLine(key) {
      var o = ORD[key]; if (!o) return null;
      var t = o.st === 'send' ? 'Sending your order…' : o.st === 'wait' ? (o.slow ? 'Waiting for Droogle’s stream PC. Orders go through while he’s live; if it isn’t picked up within 15 minutes it’s cancelled and nothing is charged.' : key.charAt(0) === 'x' || key.charAt(0) === 'q' ? 'Selling…' : 'Buying…') : o.msg || (o.st === 'ok' ? 'Done!' : 'That didn’t go through.');
      var p = h('p', 'ordmsg ' + (o.st === 'ok' ? 'ok' : o.st === 'fail' ? 'bad' : 'busy'), t); p.setAttribute('role', 'status'); return p;
    }
    function myShowcase(P) { var x = MINE && MINE.medals ? MINE.medals : (P && P.sc ? P.sc : null); return x || []; }
    function myFavs(P) { var x = MINE && MINE.favs ? MINE.favs : (P && P.cl && P.cl.fav ? P.cl.fav : null); return x || []; }
    function myPriv(P) { return MINE && MINE.priv != null ? MINE.priv : !!(P && P.cl && P.cl.p); }   /* Display Case private (Andrew 2026-12-18) */
    function showcase(P, states) {   // their picks (earned ones only), topped up with their rarest
      var by = {}; MEDALS.medals.forEach(function (m) { by[m.id] = m; });
      var picked = myShowcase(P).map(function (id) { return by[id]; }).filter(function (m) { return m && states[m.id] && states[m.id].earned; });
      var rest = rarest(P, states, 6).filter(function (m) { return picked.indexOf(m) < 0; });
      return { list: picked.concat(rest).slice(0, 3), picked: picked.length > 0 };
    }

    /* ---------- header ---------- */
    function avatar(W, frame) {
      var wrap = h('div', 'avw' + (frame ? ' fr-' + TIER[frame][0] : ''));
      if (W.img) { var av = h('img', 'av'); av.src = W.img; av.alt = ''; wrap.appendChild(av); } else wrap.appendChild(h('span', 'av ph', W.name.charAt(0).toUpperCase()));
      if (frame) wrap.setAttribute('title', TIER[frame][1] + ' frame');
      return wrap;
    }
    function drawHead(box, P, info) {
      var hd = h('div', 'mhead');
      hd.appendChild(avatar(ME.who, info ? info.frame : ''));
      var nm = h('div', 'mname'); nm.appendChild(h('b', null, ME.who.name));
      var tags = h('div', 'mtags');
      /* only the Chatbot rank sits under the name; the Adventurer Rank has its own card just below (Andrew 2026-11-13) */
      if (P && P.r) { var cr = h('span', 'rank', P.r); cr.title = 'Chatbot rank'; tags.appendChild(cr); }
      if (tags.firstChild) nm.appendChild(tags);
      hd.appendChild(nm); box.appendChild(hd);
    }
    function meSwitch(box, nE, nAll) {
      var sw = h('div', 'mswitch'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Show');
      var tabs = [['profile', 'Profile'], ['medals', 'Medals']];
      if (cfg.collect && window.DroogleCollect) tabs.push(['collect', 'Collectibles']);   /* Dashboard only (Andrew 2026-12-14 11:50) */
      var cur = MEVIEW === 'shop' || MEVIEW === 'qbsell' || MEVIEW === 'pickmedals' || MEVIEW === 'ranks' ? 'profile' : MEVIEW;
      tabs.forEach(function (x) {
        var b = h('button', cur === x[0] ? 'on' : '', x[1]); b.type = 'button'; b.setAttribute('aria-pressed', cur === x[0] ? 'true' : 'false');
        /* no earned/total count on the Medals switch: just "Medals" (Andrew 2026-12-18) */
        if (x[0] === 'collect' && (!window.DroogleCollect.soon || window.DroogleCollect.soon(SITE, redraw))) b.appendChild(h('span', 'cnt soon', 'Soon'));
        b.addEventListener('click', function () { setView(x[0]); });
        sw.appendChild(b);
      });
      box.appendChild(sw);
    }
    function jumpToMedal(m) {   /* a Recent Medal: open the Medals view on All (its tier shown) and land on that medal (Andrew 2026-11-15) */
      MFILTER = 'all'; MOPEN = ''; MQ = ''; if (MCAT && MCAT !== m.c) MCAT = ''; if (cfg.tierFilter && !MTIER[m.t]) MTIER[m.t] = 1; if (m.paid) MPAID = true;   /* shown for the jump, not saved */
      MJUMP = m.id; setView('medals');
    }
    function setView(v, filter) {
      if (filter) MFILTER = filter;
      if (v === 'collect' && MEVIEW !== 'collect' && window.DroogleCollect) window.DroogleCollect.home();
      if (v === 'shop' && MEVIEW !== 'shop') { SHOPQ = ''; SHOPMODE = 'buy'; SELLCONF = null; loadInv(); }
      if (v === 'qbsell' && MEVIEW !== 'qbsell') { QBQ = ''; QBCONF = null; QBEXTRA = false; loadInv(); }
      if (MEVIEW !== v) { MEVIEW = v; if (v === 'profile' || v === 'medals' || v === 'collect') try { sessionStorage.setItem('droogleMeView', v); } catch (e) {} }
      redraw(); var sc = cfg.scroll && cfg.scroll(); if (sc) sc.scrollTop = 0;
      if (MJUMP) {
        var el = document.querySelector('.medal[data-mid="' + MJUMP + '"]'); MJUMP = null;
        if (el) {
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          el.classList.add('jump'); setTimeout(function () { el.classList.remove('jump'); }, 2400);
          el.setAttribute('tabindex', '-1'); try { el.focus({ preventScroll: true }); } catch (e) {}
        }
      }
    }

    /* ---------- profile view: Adventurer Rank, showcase, attendance, recent medals ---------- */
    function drawRankCard(box, P, info, states) {
      var c = h('section', 'arcard'), top = h('div', 'arTop');
      var lv = h(cfg.rankList ? 'button' : 'div', 'arLv'); add(lv, h('span', null, 'Rank'), h('b', null, String(info.rank.lv)));
      var tt = h(cfg.rankList ? 'button' : 'div', 'arT'); add(tt, h('span', 'k', 'Adventurer Rank'), h('b', null, info.rank.name));
      if (cfg.rankList) [lv, tt].forEach(function (x) {   /* Dashboard: the badge opens every rank, your progress and when you reached each (Andrew 2026-11-23 14:22) */
        x.type = 'button'; x.classList.add('arGo'); x.setAttribute('aria-label', 'Rank ' + info.rank.lv + ', ' + info.rank.name + '. See every Adventurer Rank');
        x.title = 'See every Adventurer Rank'; x.addEventListener('click', function () { setView('ranks'); });
      });
      var sc = h('div', 'arS'); add(sc, h('b', null, fmt(info.score)), h('span', null, 'medal pts'));
      add(top, lv, tt, sc); c.appendChild(top);
      var R = info.rank, bar = h('div', 'arBar'), f = h('i');
      var frac = R.next ? (info.score - R.at) / (R.next[0] - R.at) : 1; f.style.width = Math.max(2, Math.min(100, frac * 100)).toFixed(1) + '%'; bar.appendChild(f);
      c.appendChild(bar);
      var sub = h('div', 'arSub');
      add(sub, h('span', null, R.next ? fmt(R.next[0] - info.score) + ' pts to ' + R.next[1] : 'Highest rank reached!'),
        P && P.msr ? h('b', null, spot(P.msr, ME.nm)) : null);
      c.appendChild(sub);
      // showcase: the rarest medals they hold
      var SC = showcase(P, states), sh = h('div', 'show'), best = SC.list;
      best.forEach(function (m) {
        var r = rarity(m), t = h('button', 'shm ' + TIER[m.t][0]); t.type = 'button';
        add(t, medalImg(m.t, 'shi'), h('b', null, m.n), h('span', 'rl ' + (r ? r.cls : ''), r ? r.label + (r.n ? ' · ' + (r.pc < 1 ? '<1' : Math.round(r.pc)) + '%' : '') : TIER[m.t][1]));
        t.setAttribute('aria-label', m.n + ', ' + TIER[m.t][1] + (r ? ', ' + r.text : '') + '. Show in Medals');
        t.addEventListener('click', function () { setView('medals', 'earned'); });
        sh.appendChild(t);
      });
      for (var i = best.length; i < 3; i++) { var e = h('div', 'shm empty'); add(e, h('span', 'shq', '?'), h('span', 'rl', 'Earn a medal')); sh.appendChild(e); }
      var shh = h('div', 'shh'); add(shh, h('span', null, 'Showcase'), h('small', null, SC.picked ? 'your picks' : 'your rarest medals'));
      if (API && best.length) { var ch = h('button', 'shpick', 'Choose'); ch.type = 'button'; ch.setAttribute('aria-label', 'Choose the 3 medals in your Showcase'); ch.addEventListener('click', function () { PICK = best.map(function (m) { return m.id; }); PICKMSG = ''; setView('pickmedals'); }); shh.appendChild(ch); }
      add(c, shh, sh);
      // categories finished
      var done = MEDALS.cats.filter(function (ct) { var l = MEDALS.medals.filter(function (m) { return m.c === ct.id && !m.s; }); return l.length && l.every(function (m) { return states[m.id].earned; }); });
      if (done.length) { var cb = h('div', 'cdone'); done.forEach(function (ct) { cb.appendChild(h('span', null, ct.n)); }); c.appendChild(cb); }
      box.appendChild(c);
    }
    function drawAttendance(box, P) {
      var A = P && P.a; if (!A || !A.n) return;
      var s = section('Attendance', !A.f ? '' : A.o ? 'Based on data starting June 2023' : 'Here since ' + dayText(A.f, true));   /* o = already here when the attendance records begin (2023-06-14) */
      var g = h('div', 'atts');
      [['Streams', A.n], ['Streak', A.s], ['Best streak', A.b]].forEach(function (x, i) {
        var d = h('div', 'att' + (i === 1 && x[1] >= 3 ? ' hot' : '')); add(d, h('b', null, fmt(x[1])), h('span', null, x[0])); g.appendChild(d);
      });
      s.appendChild(g);
      if (A.fg || A.tg) {                     /* first game watched, and the game watched on the most stream days */
        var gg = h('div', 'attg');
        if (A.fg) { var g1 = h('div'); add(g1, h('span', null, 'First game'), h('b', null, A.fg)); g1.title = 'The game on your first stream here'; gg.appendChild(g1); }
        if (A.tg) { var g2 = h('div'); add(g2, h('span', null, 'Most watched'), h('b', null, A.tg), A.tc ? h('small', null, fmt(A.tc) + ' streams') : null); g2.title = 'The game you have been here for the most'; gg.appendChild(g2); }
        s.appendChild(gg);
      }
      // calendar: the last 13 weeks, stream days you were at lit up
      var mine = {}; A.d.forEach(function (d) { mine[d] = 1; });
      var live = {}; if (RAR && RAR.streams && RAR.streams.length) RAR.streams.forEach(function (d) { live[d] = 1; }); else A.d.forEach(function (d) { live[d] = 1; });
      var end = streamDay(), wdEnd = new Date(end * 864e5).getUTCDay(), last = end + (6 - wdEnd), first = last - 13 * 7 + 1;
      var cal = h('div', 'cal'), months = h('div', 'calm'), grid = h('div', 'calg');
      for (var w = 0; w < 13; w++) {          // month name above the week that holds the 1st (and the first column)
        var d0 = first + w * 7, lab = '';
        for (var k = 0; k < 7; k++) if (new Date((d0 + k) * 864e5).getUTCDate() === 1) lab = new Date((d0 + k) * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' });
        if (w === 0 && !lab) lab = new Date(d0 * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' });
        months.appendChild(h('span', null, lab));
      }
      var wl = h('div', 'calw'); WD.forEach(function (x, i) { wl.appendChild(h('span', null, i % 2 ? x : '')); });
      for (var dd = first; dd <= last; dd++) {
        var cell = h('i', dd > end ? 'fut' : mine[dd] ? 'on' : live[dd] ? 'miss' : '');
        cell.title = dayText(dd) + (mine[dd] ? ': you were here' : live[dd] ? ': stream (missed)' : '');
        grid.appendChild(cell);
      }
      var body = h('div', 'calb'); add(body, wl, grid);
      add(cal, months, body);
      var leg = h('div', 'cleg'); add(leg, h('i', 'on'), h('span', null, 'You were here'), h('i', 'miss'), h('span', null, 'Missed stream'));
      add(s, cal, leg);
      box.appendChild(s);
    }
    function drawRecent(box, P, states) {
      var got = MEDALS.medals.filter(function (m) { return states[m.id].day != null; }).sort(function (a, b) { return states[b.id].day - states[a.id].day || TORD[b.t] - TORD[a.t]; }).slice(0, 4);
      if (!got.length) return;
      var s = section('Recent Medals'), l = h('div', 'recent');
      got.forEach(function (m) {
        var r = h(cfg.medalJump ? 'button' : 'div', 'rc ' + TIER[m.t][0]); add(r, medalImg(m.t, 'rci'), h('b', null, m.n), h('span', null, dayText(states[m.id].day)));
        if (cfg.medalJump) { r.type = 'button'; r.setAttribute('aria-label', m.n + ', ' + TIER[m.t][1] + ', earned ' + dayText(states[m.id].day, true) + '. Show in Medals'); r.addEventListener('click', function () { jumpToMedal(m); }); }
        l.appendChild(r);
      });
      s.appendChild(l); box.appendChild(s);
    }

    /* ---------- profile view: stats, chocobos, items, Queen's Blood ---------- */
    function followAge(fd) {                  /* "3y 10m" since the day they followed (calendar years and months) */
      var today = etDay(Date.now()), a = new Date(fd * 864e5), b = new Date(today * 864e5);
      var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
      if (m < 0) m = 0;
      var y = Math.floor(m / 12), mo = m % 12, days = Math.max(0, today - fd);
      return y ? y + 'y' + (mo ? ' ' + mo + 'm' : '') : mo ? mo + 'm' : days + 'd';
    }
    function drawStats(box, P) {
      var st = h('div', 'mstats'), nuts = P.p != null ? P.p : P.g;        /* nuts and gil are the same purse: one tile */
      var tiles = [['Nuts / Gil', nuts != null ? fmt(nuts) : null, spot(P.pr, ME.np)], ['Hours Watched', P.h != null ? fmt(P.h) : null, spot(P.hr, ME.nh)]];
      /* the seasonal Activity Score: a tile with an (i) for the details (Andrew 2026-12-17 17:47; "Soon" until Season 01 starts) */
      var A = P.ac, an = A ? A.n : (ME && ME.acs) || 0, started = an > 0 && streamDay() >= actFirst();
      tiles.push(['Activity Rank', !started ? 'Soon' : A && A.r ? '#' + fmt(A.r) : '–', !started ? '' : A && A.r ? (ME.nac ? 'of ' + fmt(ME.nac) + ' · ' : '') + fmt(A.s) + ' pts' : 'no points yet', 'act']);   /* Andrew 19:46: a rank tile; the (i) has the score details */
      if (P.fd) tiles.push(['Following', followAge(P.fd), 'since ' + new Date(P.fd * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' })]);
      tiles.forEach(function (x) {
        if (x[1] == null) return; var d = h('div', 'mstat' + (x[3] ? ' mstat' + x[3] : '')), k = h('span', 'k', x[0]);
        if (x[3] === 'act') {
          var ib = h('button', 'mstati', 'i'); ib.type = 'button'; ib.setAttribute('aria-label', 'Activity Rank details'); ib.setAttribute('aria-expanded', 'false'); ib.title = 'Your score, the top 10 and how points work';
          ib.addEventListener('click', function (e) { e.stopPropagation(); actPop(st, ib, P, started); });
          k.appendChild(ib); if (!started) d.classList.add('soon');
        }
        add(d, k, h('b', null, x[1]), x[2] ? h('span', 's', x[2]) : null); st.appendChild(d);
      });
      if (st.firstChild) { st.classList.add('n' + st.children.length); box.appendChild(st); }
    }
    /* ---------- Activity Score (Andrew 2026-12-17 17:10): the seasonal Score from Season 01 on; no nuts in it ----------
       10 a stream attended, 2 an hour watched, 1 per 10 chat messages (up to 10 a stream), 1 a redemption (up to 10 a stream),
       5 a medal earned and 15 a quest helped this season. Seasons are calendar quarters; Season 01 starts later (Jan 11, 2027; the engine sends the day as acf). */
    var ACT_HOW = [['Streams attended', '10', 'per stream'], ['Hours watched', '2', 'per hour'], ['Chat messages', '1', 'per 10 messages, up to 10 a stream'],
      ['Channel point redemptions', '1', 'each, up to 10 a stream'], ['Moogle Medals earned', '5', 'each'], ['Quests helped', '15', 'each']];
    var ACT_S1 = 20829;   /* 2027-01-11 (days since 1970), until the engine's own date (acf) has loaded */
    function actFirst() { return ME && ME.acf > 15000 ? ME.acf : ACT_S1; }
    function actDay(d, long) { return new Date(d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: long ? 'long' : 'short', day: 'numeric' }); }
    function actName(n) { return 'Season ' + (n < 10 ? '0' : '') + n; }
    function actRange(n) {
      var f = actFirst(), d0 = new Date(f * 864e5), y = d0.getUTCFullYear(), m = Math.floor(d0.getUTCMonth() / 3) * 3 + 3 * (n - 1);
      var a = n === 1 ? d0 : new Date(Date.UTC(y, m, 1)), b = new Date(Date.UTC(y, m + 3, 0)), o = { timeZone: 'UTC', month: 'short', day: 'numeric' };
      return a.toLocaleDateString('en-US', o) + ' – ' + b.toLocaleDateString('en-US', o) + ', ' + b.getUTCFullYear();
    }
    var ACT_SHORT = [['10', 'each stream attended'], ['2', 'each hour watched'], ['1', 'per 10 chat messages (max 10 a stream)'], ['1', 'per redemption (max 10 a stream)'], ['5', 'each Moogle Medal earned'], ['15', 'each quest helped']];
    function actHowSmall(s) {   /* the popup's one-line-per-row version */
      var t = h('div', 'actsm'); ACT_SHORT.forEach(function (x) { var r = h('div'); add(r, h('b', null, x[0]), h('span', null, x[1])); t.appendChild(r); }); s.appendChild(t);
    }
    function actHow(s) {
      var t = h('div', 'acthow');
      ACT_HOW.forEach(function (x) { var r = h('div'); add(r, h('span', null, x[0]), h('b', null, x[1]), h('small', null, x[2])); t.appendChild(r); });
      s.appendChild(t);
    }
    function actTop(pop, started, A) {   /* the season's top 10 (Andrew 18:00: on the profile instead of !topscore) */
      pop.appendChild(h('p', 'actsub', 'Top 10'));
      var T = (ME && ME.act) || [];
      if (!started || !T.length) { pop.appendChild(h('p', 'actnote', started ? 'Nobody has points yet this season.' : 'The season’s top 10 shows here once Season 01 starts.')); return; }
      var g = h('ol', 'acttop');
      T.slice(0, 10).forEach(function (r) {
        var li = h('li', A && A.r && r[2] === A.r ? 'me' : null);
        add(li, h('i', null, String(r[2])), h('span', null, String(r[0])), h('b', null, fmt(r[1]))); g.appendChild(li);
      });
      pop.appendChild(g);
      if (A && A.r > 10) pop.appendChild(h('p', 'actyou', 'You: ' + spot(A.r, ME.nac) + ' with ' + fmt(A.s)));
    }
    function actPop(st, btn, P, started) {
      var old = st.querySelector('.actpop');
      if (old) { old.remove(); btn.setAttribute('aria-expanded', 'false'); if (actPop.off) actPop.off(); return; }
      var A = P.ac, n = A ? A.n : (ME && ME.acs) || 1;
      var pop = h('div', 'actpop'); pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Activity Rank');
      var x = h('button', 'actx', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
      var hd = h('div', 'actph'); add(hd, h('b', null, started ? actName(n) + ' Activity Rank' : 'Activity Rank'), h('span', null, started ? actRange(n) : 'Season 01 starts ' + actDay(actFirst()) + ', 2027'), x);
      pop.appendChild(hd);
      if (!started) pop.appendChild(h('p', 'actnote', 'Your Score will count what you do on stream, not the nuts you hold. It starts over every season.'));
      else if (!A) pop.appendChild(h('p', 'actnote', 'No points yet this season.'));
      else {
        var top = h('div', 'actbig'), sp = spot(A.r, ME.nac);
        add(top, h('b', null, fmt(A.s)), h('span', null, 'points'), sp ? h('em', null, sp) : null); pop.appendChild(top);
        var b = A.b, hp = Math.max(0, A.s - (10 * b[0] + b[2] + b[3] + 5 * b[4] + 15 * b[5]));
        var g = h('div', 'actgrid actgsm');
        [['Streams', fmt(b[0]), 10 * b[0]], ['Hours', (Math.round(b[1] * 10) / 10).toLocaleString('en-US'), hp], ['Chat', '', b[2]], ['Redeems', '', b[3]], ['Medals', fmt(b[4]), 5 * b[4]], ['Quests', fmt(b[5]), 15 * b[5]]]
          .forEach(function (r) { var c = h('div'); add(c, h('span', null, r[0] + (r[1] ? ' ' + r[1] : '')), h('b', null, '+' + fmt(r[2]))); g.appendChild(c); });
        pop.appendChild(g);
      }
      actTop(pop, started, A);
      pop.appendChild(h('p', 'actsub', 'How to earn points'));
      actHowSmall(pop);
      st.appendChild(pop); btn.setAttribute('aria-expanded', 'true'); try { x.focus({ preventScroll: true }); pop.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      function close() { if (pop.parentNode) pop.remove(); btn.setAttribute('aria-expanded', 'false'); off(); }
      function onDoc(e) { if (!pop.contains(e.target) && e.target !== btn) close(); }
      function onKey(e) { if (e.key === 'Escape') { close(); try { btn.focus(); } catch (er) {} } }
      function off() { document.removeEventListener('click', onDoc, true); document.removeEventListener('keydown', onKey, true); actPop.off = null; }
      x.addEventListener('click', function () { close(); try { btn.focus(); } catch (er) {} });
      setTimeout(function () { document.addEventListener('click', onDoc, true); document.addEventListener('keydown', onKey, true); }, 0); actPop.off = off;
    }
    function drawActivity(box, P) {
      var A = P.ac, n = A ? A.n : (ME && ME.acs) || 0;
      if (!n) {   /* before Season 01 starts */
        if (streamDay() >= actFirst()) return;
        var t0 = section('Activity Score', 'Season 01 starts ' + actDay(actFirst()), 'actsec');
        t0.appendChild(h('p', 'actnote', 'From ' + actDay(actFirst(), true) + ', 2027 your Score is all about what you do on stream, not the nuts you hold, so spend away. It starts over every season, and Season 01 runs ' + actRange(1) + '. Here’s how you earn points:'));
        actHow(t0); box.appendChild(t0); return;
      }
      var s = section(actName(n) + ' Activity', actRange(n), 'actsec');
      if (!A) {
        s.appendChild(h('p', 'actnote', 'No Activity points yet this season. Come to a stream, chat, redeem rewards and help with quests to get on the board. Here’s how points work:'));
        actHow(s); box.appendChild(s); return;
      }
      var top = h('div', 'actbig'), sp = A.r ? (ME.nac ? '#' + fmt(A.r) + ' of ' + fmt(ME.nac) : '#' + fmt(A.r)) : '';
      add(top, h('b', null, fmt(A.s)), h('span', null, 'points'), sp ? h('em', null, sp) : null);
      s.appendChild(top);
      var b = A.b, hp = Math.max(0, A.s - (10 * b[0] + b[2] + b[3] + 5 * b[4] + 15 * b[5]));   /* hours: whole points from the exact seconds */
      var rows = [['Streams', fmt(b[0]), 10 * b[0]], ['Hours', (Math.round(b[1] * 10) / 10).toLocaleString('en-US'), hp], ['Chat', '', b[2]], ['Redemptions', '', b[3]], ['Medals', fmt(b[4]), 5 * b[4]], ['Quests', fmt(b[5]), 15 * b[5]]];
      var g = h('div', 'actgrid');
      rows.forEach(function (x) { var c = h('div'); add(c, h('span', null, x[0]), h('b', null, '+' + fmt(x[2])), x[1] ? h('small', null, x[1] + (x[0] === 'Hours' ? ' h' : '')) : null); g.appendChild(c); });
      s.appendChild(g);
      var more = h('details', 'acthd'); add(more, h('summary', null, 'How points work')); actHow(more); s.appendChild(more);
      s.appendChild(h('p', 'actfoot', 'Points start over every season.'));
      box.appendChild(s);
    }
    /* ---------- Attack / Healing levels (SAMMI's RPG: EXP from summons and attacks, !rpglevel in chat) ---------- */
    var BTL_ICON = { a: 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2', h: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11zM12 9v6M9 12h6' };
    function btlLevel(x, lv) { var l = 0; for (var i = 1; i < lv.length; i++) if (x >= lv[i]) l = i; return l; }
    function drawBattle(box, P) {
      if (!cfg.rpg || !P.b) return;
      var lv = Array.isArray(ME.lv) ? ME.lv : [];
      var bs = section('Battle Levels', '');
      /* a Leaderboards button in place of the chat hint: the top 10 for Attack and for Healing (Andrew 2026-12-20) */
      var lbb = h('button', 'shopgo btlgo' + (BTLB ? ' on' : ''), 'Leaderboards'); lbb.type = 'button'; lbb.setAttribute('aria-expanded', BTLB ? 'true' : 'false');
      lbb.addEventListener('click', function () { BTLB = !BTLB; redraw(); var nb = document.querySelector('.btlgo'); if (nb) nb.focus(); });
      bs.querySelector('.mh').appendChild(lbb);
      [['a', 'Attack', '#ff7a59', ME.na, 'Damage you’ve dealt to Droogle.'], ['h', 'Healing', '#5fe08a', ME.nx, 'Healing you’ve given Droogle.']].forEach(function (k) {
        var x = P.b[k[0]], row = h('div', 'bird btl' + (x ? '' : ' none')); row.style.setProperty('--bc', k[2]);
        var ic = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ic.setAttribute('viewBox', '0 0 24 24'); ic.setAttribute('class', 'btli'); ic.setAttribute('aria-hidden', 'true');
        var pa = document.createElementNS('http://www.w3.org/2000/svg', 'path'); pa.setAttribute('d', BTL_ICON[k[0]]); ic.appendChild(pa);
        var bi = h('div', 'bi'), top = h('div', 'bt');
        if (!x) { add(top, h('b', null, k[1]), h('span', 'btlv', 'Lv 0')); add(bi, top, h('div', 'bs', k[4] + ' No EXP yet.')); add(row, ic, bi); bs.appendChild(row); return; }
        var l = lv.length > 1 ? btlLevel(x[0], lv) : null, max = l != null && l >= lv.length - 1;
        add(top, h('b', null, k[1]), l != null ? h('span', 'btlv', 'Lv ' + l) : null, x[1] ? h('span', 'btsp', 'Rank ' + spot(x[1], k[3])) : null);
        add(bi, top);
        if (l != null) {
          var lo = lv[l], hi = max ? lo : lv[l + 1], pc = max ? 100 : Math.max(0, Math.min(100, (x[0] - lo) / Math.max(1, hi - lo) * 100));
          var bar = h('div', 'spd'), fill = h('i'); fill.style.width = pc.toFixed(1) + '%'; bar.appendChild(fill);
          var sp = h('div', 'spl'); add(sp, h('b', null, fmt(x[0]) + ' EXP'), h('span', null, max ? 'Max level' : fmt(hi - x[0]) + ' EXP to Lv ' + (l + 1)));
          bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', Math.round(pc) + '% of the way to the next level');
          add(bi, bar, sp);
        } else add(bi, h('div', 'bs', fmt(x[0]) + ' EXP'));
        add(row, ic, bi); bs.appendChild(row);
      });
      if (BTLB) bs.appendChild(btlBoard(P, lv));
      box.appendChild(bs);
    }
    function btlBoard(P, lv) {
      var wrap = h('div', 'btlb'), mt = h('div', 'shopmode btlmode'); mt.setAttribute('role', 'group'); mt.setAttribute('aria-label', 'Leaderboard');
      [['a', 'Attack'], ['h', 'Healing']].forEach(function (m) {
        var b = h('button', BTLK === m[0] ? 'on' : '', m[1]); b.type = 'button'; b.setAttribute('aria-pressed', BTLK === m[0] ? 'true' : 'false');
        b.addEventListener('click', function () { if (BTLK === m[0]) return; BTLK = m[0]; redraw(); var nb = document.querySelector('.btlmode .on'); if (nb) nb.focus(); });
        mt.appendChild(b);
      });
      wrap.appendChild(mt);
      var T = (BTLK === 'a' ? ME.ta : ME.th) || [], mine = P.b && P.b[BTLK], key = ME.who && ME.who.key, n = BTLK === 'a' ? ME.na : ME.nx;
      wrap.style.setProperty('--bc', BTLK === 'a' ? '#ff7a59' : '#5fe08a');
      if (!T.length) { wrap.appendChild(h('p', 'mempty', 'No one is on this board yet.')); return wrap; }
      var ol = h('ol', 'btltop'); ol.setAttribute('aria-label', (BTLK === 'a' ? 'Attack' : 'Healing') + ' top 10');
      T.slice(0, 10).forEach(function (r) {
        var li = h('li', key && r[3] === key ? 'me' : null), l = lv.length > 1 ? btlLevel(r[1], lv) : null;
        add(li, h('i', null, String(r[2])), h('span', null, r[0]), l != null ? h('em', null, 'Lv ' + l) : null, h('b', null, fmt(r[1])));
        ol.appendChild(li);
      });
      wrap.appendChild(ol);
      if (mine && mine[1] > 10) wrap.appendChild(h('p', 'btlyou', 'You: Rank ' + spot(mine[1], n) + ' with ' + fmt(mine[0]) + ' EXP'));
      wrap.appendChild(h('p', 'btlnote', 'EXP from summons and attacks (Attack) and from healing Droogle (Healing). Type !rpglevel in chat for yours.'));
      return wrap;
    }
    function drawBirds(box, P) {
      /* 2026-12-13 Andrew: more detail, same size. Name, sex and speed on one line; class, colour, stall and race wins on the next;
         the speed bar marks the class max. The chocobo walks on hover (walk sheet, falls back to the still frame). */
      var wins = P.c.reduce(function (t, b) { return t + b.wins; }, 0);
      var cs = section('Chocobo Stable', P.c.length ? P.c.length + ' of 5' + (wins ? ' · ' + fmt(wins) + (wins === 1 ? ' race win' : ' race wins') : '') : '');
      if (!P.c.length) cs.appendChild(h('p', 'mempty', 'No chocobos yet. Type !chocobo in chat to learn how to catch one.'));
      P.c.forEach(function (b) {
        var row = h('div', 'bird bird2' + (b.primary ? ' prim' : '')); row.style.setProperty('--bc', BIRD_COL[b.color]);
        var c = b.color.toLowerCase(), wk = h('span', 'bwalk'), im = h('img'); im.alt = b.color + ' chocobo';
        im.addEventListener('error', function () { if (im.src.indexOf('_walk') < 0) return; wk.className = 'bwalk still'; im.src = IMG + 'choco_' + c + '.png'; });
        im.src = IMG + 'choco_' + c + '_walk.png'; wk.appendChild(im);
        var cap = CLASS_CAP[b.cls] || 255, maxed = b.speed >= cap;
        var bi = h('div', 'bi'), top = h('div', 'bt');
        var sx = null;   /* drawn as an icon, not the text symbol, so it sits level with the name on every phone (Andrew 19:24, iPhone) */
        if (b.sex) {
          var fem = b.sex === 'Female', NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'), sp = document.createElementNS(NS, 'path');
          sx = h('span', 'bsex ' + (fem ? 'f' : 'm')); sx.title = b.sex; sx.setAttribute('role', 'img'); sx.setAttribute('aria-label', b.sex);
          sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('aria-hidden', 'true');
          sp.setAttribute('d', fem ? 'M12 15a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM12 15v7M8.5 18.5h7' : 'M10 20a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM14.3 9.7L20 4M14.5 4H20v5.5');
          sv.appendChild(sp); sx.appendChild(sv);
        }
        var spv = h('span', 'bspv'); add(spv, h('b', null, String(b.speed)), h('small', null, maxed ? (cap === 255 ? 'max' : 'class max') : '/ ' + cap));
        spv.title = 'Speed ' + b.speed + (maxed ? ', at its ' + b.cls + ' max of ' + cap : ' of its ' + b.cls + ' max ' + cap);
        add(top, h('b', null, b.name && b.name !== 'Unnamed' ? b.name : 'Unnamed'), sx, b.primary ? h('span', 'ptag', 'Primary') : null, spv);
        var sub = h('div', 'bs bs2');
        add(sub, b.cls ? h('span', 'bcls c-' + b.cls.toLowerCase(), b.cls) : null, h('span', 'bcol', b.color),
          h('span', null, 'Stall ' + b.slot), h('span', null, b.wins + (b.wins === 1 ? ' race win' : ' race wins')));
        var bar = h('div', 'spd'), fill = h('i'); fill.style.width = (b.speed / 255 * 100).toFixed(1) + '%'; bar.appendChild(fill);
        if (cap < 255) {   // past the class max is out of reach: hatched, with a bright line at the max
          var zl = (cap / 255 * 100).toFixed(1) + '%', zn = h('em'), tk = h('s'); zn.style.left = zl; tk.style.left = zl; tk.title = b.cls + ' max ' + cap; add(bar, zn, tk);
        }
        bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', 'Speed ' + b.speed + ' of 255, class max ' + cap);
        add(bi, top, sub, bar);
        add(row, wk, bi); cs.appendChild(row);
      });
      box.appendChild(cs);
    }
    function drawItems(box, P) {
      var items = P.i.slice().sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
      var is = section('Items', items.length ? items.reduce(function (s, x) { return s + x[1]; }, 0).toLocaleString('en-US') + ' total' : '');
      if (API) { var sb = h('button', 'shopgo', 'Item Shop ›'); sb.type = 'button'; sb.setAttribute('aria-label', 'Open the Item Shop to buy items with Gil'); sb.addEventListener('click', function () { setView('shop'); }); is.querySelector('.mh').appendChild(sb); }
      if (!items.length) is.appendChild(h('p', 'mempty', API ? 'No items yet. Turn nuts into Gil and buy some in the Item Shop.' : 'No items yet. Turn nuts into Gil and shop in the Item Shop.'));
      var grid = h('div', 'igrid');
      items.forEach(function (x) {
        var t = h('div', 'it'), ic = h('img'); ic.src = SITE + 'img/it_' + slug(x[0]) + '.png'; ic.alt = ''; ic.loading = 'lazy';
        ic.addEventListener('error', function () { ic.replaceWith(h('span', 'iph', x[0].charAt(0))); });
        t.title = x[0] + ' ×' + fmt(x[1]); add(t, ic, h('span', 'in', x[0]), h('b', null, '×' + fmt(x[1]))); grid.appendChild(t);
      });
      if (items.length) is.appendChild(grid);
      box.appendChild(is);
    }
    function drawQB(box, P) {
      var Q = P.q;
      var qs = section('Queen’s Blood', Q && Q.qr ? spot(Q.qr, ME.nq) : '');
      var LE = Q && Q.le ? Q.le : [];
      if (!Q || (!Q.c.length && !LE.length)) { qs.appendChild(h('p', 'mempty', 'No Queen’s Blood cards yet. Redeem Queen’s Blood with Pom Poms to draw your first.')); box.appendChild(qs); return; }
      if (API && Q.c.length) { var qsb = h('button', 'shopgo', 'Sell cards ›'); qsb.type = 'button'; qsb.setAttribute('aria-label', 'Sell Queen’s Blood cards for Gil'); qsb.addEventListener('click', function () { setView('qbsell'); }); qs.querySelector('.mh').appendChild(qsb); }
      var copies = Q.c.reduce(function (s, x) { return s + x[1]; }, 0);
      var qh = h('div', 'qbh'); add(qh, Q.r ? h('span', 'rank', Q.r) : null, Q.s != null ? h('span', 'qpts', fmt(Q.s) + ' pts') : null); qs.appendChild(qh);
      var prog = h('div', 'qprog'), pl = h('div', 'spl'), total = QBCARDS ? QBCARDS.cards.length : 152;
      add(pl, h('span', null, Q.c.length + ' of ' + total + ' cards'), h('b', null, fmt(copies) + (copies === 1 ? ' copy' : ' copies')));
      var pb = h('div', 'spd gold'), pf = h('i'); pf.style.width = Math.min(100, Q.c.length / total * 100).toFixed(1) + '%'; pb.appendChild(pf);
      add(prog, pl, pb); qs.appendChild(prog);
      var cg = h('div', 'cgrid'); qs.appendChild(cg);
      var more = h('button', 'more2'); more.type = 'button'; qs.appendChild(more);
      if (!Q.c.length) { qh.hidden = true; prog.hidden = true; cg.hidden = true; }
      /* Limited Edition (Andrew 2026-11-28): its own category, the animated foil card; no Queen's Blood points or rank */
      if (LE.length && cfg.qbUrl) {           /* the Twitch panel: no outside videos there, so a line that points to the page */
        var lt = h('p', 'mempty qlenote', 'Limited Edition: ' + LE.map(function (x) { return '#' + x[0] + (x[1] > 1 ? ' ×' + x[1] : ''); }).join(', ') + '. See the animated foil on your Queen’s Blood page.');
        qs.appendChild(lt);
      } else if (LE.length) {
        var lw = h('div', 'qle'), lh = h('div', 'qleh'); add(lh, h('b', null, 'Limited Edition'), h('span', null, 'not in the redemption pool')); lw.appendChild(lh);
        var lg = h('div', 'cgrid qlegrid');
        LE.forEach(function (x) {
          var t = h('div', (CLS.card || 'card') + ' lefoil'), calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, m;
          if (calm) { m = h('img'); m.src = SITE + 'qb/le/' + x[0] + '_s.webp'; m.alt = 'Limited Edition card #' + x[0]; }
          else { m = h('video'); m.src = SITE + 'qb/le/' + x[0] + '.mp4'; m.poster = SITE + 'qb/le/' + x[0] + '_s.webp'; m.muted = true; m.loop = true; m.autoplay = true; m.playsInline = true;
            m.setAttribute('muted', ''); m.setAttribute('playsinline', ''); m.setAttribute('aria-label', 'Limited Edition card #' + x[0]); }
          t.appendChild(m); if (x[1] > 1) t.appendChild(h('b', 'ck', '×' + x[1])); t.title = 'Limited Edition #' + x[0] + (x[1] > 1 ? ' ×' + x[1] : '');
          lg.appendChild(t);
        });
        lw.appendChild(lg); qs.appendChild(lw);
      }
      var drawCards = function () {
        cg.textContent = '';
        var byName = {}; if (QBCARDS) QBCARDS.cards.forEach(function (c) { byName[c.name] = c; });
        var list = Q.c.map(function (x) { var c = byName[x[0]]; return { n: x[0], k: x[1], id: c ? c.id : '', w: c ? c.w : 999 }; })
          .sort(function (a, b) { return a.w - b.w || (a.n < b.n ? -1 : 1); });
        (showAllCards ? list : list.slice(0, 6)).forEach(function (c) {
          var t = h('div', (CLS.card || 'card') + ' ' + qbTier(c.w));
          if (c.id && /^\d{1,3}[A-Z]?$/.test(String(c.id))) { var im = h('img'); im.src = SITE + 'qb/s/' + c.id + '.webp'; im.alt = c.n; im.loading = 'lazy'; t.appendChild(im); }
          else t.appendChild(h('span', 'cph', c.n));
          if (c.k > 1) t.appendChild(h('b', 'ck', '×' + c.k));
          t.title = c.n + (c.k > 1 ? ' ×' + c.k : '');
          cg.appendChild(t);
        });
        more.hidden = list.length <= 6;
        more.textContent = showAllCards ? 'Show fewer' : 'Show all ' + list.length + ' cards (rarest first)';
      };
      more.addEventListener('click', function () { showAllCards = !showAllCards; drawCards(); });
      if (cfg.qbUrl) {                        /* the panel: a link to their page on the guide */
        var pl2 = h('a', 'more2 qbpage', 'Open my Queen’s Blood page'); pl2.href = cfg.qbUrl(ME); pl2.target = '_blank'; pl2.rel = 'noopener noreferrer';
        pl2.setAttribute('aria-label', 'Open my Queen’s Blood page (opens the Droogle Dashboard website in a new tab)'); qs.appendChild(pl2);
      } else if (cfg.qb) {                    /* the guide: open the collection page right here */
        var pb2 = h('button', 'more2 qbpage', 'Open my Queen’s Blood page'); pb2.type = 'button';
        pb2.addEventListener('click', function () { var c = {}, le = {}; Q.c.forEach(function (x) { c[x[0]] = x[1]; }); LE.forEach(function (x) { le[x[0]] = x[1]; }); cfg.qb({ n: ME.who.name || ME.who.login, r: Q.r, s: Q.s, qr: Q.qr, c: c, le: le }, pb2); });
        qs.appendChild(pb2);
      }
      drawCards();
      if (!QBCARDS && !drawQB.busy) { drawQB.busy = 1; getJSON(SITE + 'qb/cards.json').then(function (d) { if (d && Array.isArray(d.cards)) { QBCARDS = { cards: d.cards.filter(function (c) { return c && typeof c.name === 'string'; }).map(function (c) { return { id: String(c.id), name: c.name, w: num(c.w) }; }) }; redraw(); } }).catch(function () {}); }
      box.appendChild(qs);
    }

    /* ---------- tier dropdown: a chip like the others; its menu has a checkbox per tier (Dashboard only) ---------- */
    function tierNames() { var on = tiersOn(); return on.map(function (t) { return TIER[t][1]; }).join(on.length === 2 ? ' and ' : ', ').replace(/, ([^,]*)$/, ' and $1'); }
    function tierDrop() {
      var open = MOPEN === 'tier', on = tiersOn(), w = h('div', 'mdd mtdd' + (open ? ' open' : '')), b = h('button', on.length < 4 ? 'on' : '');
      b.type = 'button'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.setAttribute('aria-label', 'Medal tiers: ' + (on.length === 4 ? 'all' : tierNames()));
      add(b, h('span', null, on.length === 4 ? 'Tiers' : on.length === 1 ? TIER[on[0]][1] : on.length + ' tiers'), h('i', 'mtcaret'));
      b.addEventListener('click', function (e) { e.stopPropagation(); MOPEN = open ? '' : 'tier'; redraw(); if (MOPEN) focusTier(on[0] || 'b'); });
      w.appendChild(b);
      if (open) {
        var m = h('div', 'mtmenu'); m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Show these medal tiers');
        ['b', 's', 'g', 'p'].forEach(function (t) {
          var l = h('label', 'mtopt ' + TIER[t][0]), c = h('input'); c.type = 'checkbox'; c.checked = !!MTIER[t]; c.setAttribute('data-t', t);
          if (MTIER[t] && on.length === 1) { c.disabled = true; l.title = 'At least one tier stays on'; }
          c.addEventListener('change', function () { MTIER[t] = c.checked ? 1 : 0; if (!tiersOn().length) MTIER[t] = 1; redraw(); focusTier(t); });
          add(l, c, medalImg(t, 'mtimg'), h('span', null, TIER[t][1])); m.appendChild(l);
        });
        var all = h('button', 'mtall', 'Show all tiers'); all.type = 'button'; all.disabled = on.length === 4;
        all.addEventListener('click', function () { MTIER = { b: 1, s: 1, g: 1, p: 1 }; redraw(); focusTier('b'); });
        m.appendChild(all);
        m.addEventListener('click', function (e) { e.stopPropagation(); });
        w.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); MOPEN = ''; redraw(); var bb = document.querySelector('.mtdd > button'); if (bb) bb.focus(); } });   /* Esc closes the menu, not the card */
        w.appendChild(m);
      }
      hookDrops();
      return w;
    }
    function hookDrops() {      /* a click anywhere else closes the open menu */
      if (hookDrops.done) return; hookDrops.done = 1;
      document.addEventListener('click', function (e) { if (MOPEN && !(e.target.closest && e.target.closest('.mdd'))) { MOPEN = ''; redraw(); } });
    }
    /* a single-choice dropdown (View, Category): key = its MOPEN name; opts = [[value, label, extra]] */
    function pickDrop(key, aria, cur, opts, isDefault, onPick) {
      var open = MOPEN === key, w = h('div', 'mdd mdk-' + key + (open ? ' open' : '')), sel = opts.filter(function (o) { return o[0] === cur; })[0] || opts[0];
      var b = h('button', isDefault ? '' : 'on'); b.type = 'button'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.setAttribute('aria-label', aria + ': ' + sel[1]); b.setAttribute('data-dd', key);
      add(b, h('span', null, sel[3] || sel[1]), h('i', 'mtcaret'));   /* sel[3]: a shorter closed label ("Views" for All Views; Andrew 2026-12-20) */
      b.addEventListener('click', function (e) { e.stopPropagation(); MOPEN = open ? '' : key; redraw(); if (MOPEN) focusPick(key); });
      w.appendChild(b);
      if (open) {
        var m = h('div', 'mdmenu'); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', aria);
        opts.forEach(function (o) {
          var it = h('button', 'mdopt' + (o[0] === cur ? ' sel' : '')); it.type = 'button'; it.setAttribute('role', 'menuitemradio'); it.setAttribute('aria-checked', o[0] === cur ? 'true' : 'false');
          add(it, h('i', 'mdchk'), h('span', 'mdn', o[1]), o[2] ? h('span', 'mdx', o[2]) : null);
          it.addEventListener('click', function (e) { e.stopPropagation(); MOPEN = ''; onPick(o[0]); redraw(); var bb = document.querySelector('.mdd > button[data-dd="' + key + '"]'); if (bb) bb.focus(); });
          m.appendChild(it);
        });
        m.addEventListener('keydown', function (e) {    /* arrow keys move through the options */
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
          var its = [].slice.call(m.querySelectorAll('.mdopt')), i = its.indexOf(document.activeElement);
          its[(i + (e.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length].focus();
        });
        w.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); MOPEN = ''; redraw(); var bb = document.querySelector('.mdd > button[data-dd="' + key + '"]'); if (bb) bb.focus(); } });
        w.appendChild(m);
      }
      hookDrops();
      return w;
    }
    function focusPick(key) { var c = document.querySelector('.mdd.open .mdopt.sel') || document.querySelector('.mdd.open .mdopt'); if (c) c.focus(); }
    function focusTier(t) { var c = document.querySelector('.mtmenu input[data-t="' + t + '"]'); if (c && !c.disabled) c.focus(); else { c = document.querySelector('.mtmenu input:not([disabled])'); if (c) c.focus(); } }

    /* ---------- medals view ---------- */
    function drawMedals(box, P, states) {
      if (!MEDALS) { box.appendChild(h('p', 'mnone', 'Loading the Moogle Medals…')); return; }
      if (MEDALS.failed || !MEDALS.medals.length) { box.appendChild(h('p', 'mnone', 'The Moogle Medals couldn’t be loaded. Close and reopen this to try again.')); return; }
      var all = MEDALS.medals.filter(paidOk), per = { b: [0, 0], s: [0, 0], g: [0, 0], p: [0, 0] };
      all.forEach(function (m) { if (m.s) return; per[m.t][1]++; if (states[m.id].earned) per[m.t][0]++; });
      /* a thin bar for all the medals earned so far, over the tier tiles (Andrew 2026-12-20) */
      var tE = per.b[0] + per.s[0] + per.g[0] + per.p[0], tA = per.b[1] + per.s[1] + per.g[1] + per.p[1];
      var tb = h('div', 'mtotal'), tf = h('i'); tf.style.width = (tA ? Math.min(100, tE / tA * 100) : 0).toFixed(1) + '%'; tb.appendChild(tf);
      tb.setAttribute('role', 'img'); tb.setAttribute('aria-label', tE + ' of ' + tA + ' medals earned'); tb.title = fmt(tE) + ' of ' + fmt(tA) + ' medals earned';
      box.appendChild(tb);
      var tiers = h('div', 'mtiers');
      ['b', 's', 'g', 'p'].forEach(function (t) {
        var d = h('div', 'mtier'); add(d, medalImg(t, 'tm'), h('b', null, String(per[t][0])), h('span', null, 'of ' + per[t][1]));
        d.setAttribute('aria-label', TIER[t][1] + ': ' + per[t][0] + ' of ' + per[t][1] + ' earned'); tiers.appendChild(d);
      });
      box.appendChild(tiers);
      var ch = h('div', (CLS.chips || 'chips') + ' mfilter' + (cfg.tierFilter ? ' mdrops' + (MSF ? ' sfocus' : '') : '')); ch.setAttribute('role', 'group'); ch.setAttribute('aria-label', 'Show medals');
      var VIEWS = [['all', 'All'], ['new', 'New'], ['earned', 'Earned'], ['next', 'Closest'], ['rare', 'Rarest'], ['locked', 'Locked']];
      if (cfg.tierFilter) {      /* Dashboard: search on the left, the three dropdowns right-aligned (Andrew 2026-11-16 15:31) */
        /* a magnifying-glass button; clicking it widens it into the search box over the dropdowns (Andrew 16:00) */
        var sl = h('label', 'msearch' + (MQ ? ' has' : '')), si = h('input'); si.type = 'search'; si.placeholder = 'Search medals'; si.value = MQ;
        sl.title = MQ ? 'Searching: ' + MQ : 'Search medals';
        si.setAttribute('aria-label', 'Search medal names'); si.autocomplete = 'off'; si.spellcheck = false;
        si.addEventListener('input', function () {
          var pos = si.selectionStart; MQ = si.value; redraw();
          var ni = document.querySelector('.msearch input'); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (e) {} }
        });
        si.addEventListener('keydown', function (e) { if (e.key === 'Escape' && MQ) { e.stopPropagation(); MQ = ''; redraw(); var ni = document.querySelector('.msearch input'); if (ni) ni.focus(); } });
        si.addEventListener('focus', function () { MSF = true; MOPEN = ''; var r = document.querySelector('.mdrops'); if (r) r.classList.add('sfocus'); [].forEach.call(document.querySelectorAll('.mdd.open'), function (d) { d.classList.remove('open'); }); });
        si.addEventListener('blur', function () {      /* typing redraws the row, so only let go once focus has really left the box */
          setTimeout(function () {
            var a = document.activeElement; if (a && a.closest && a.closest('.msearch')) return;
            MSF = false; var r = document.querySelector('.mdrops'); if (r) r.classList.remove('sfocus');
          }, 0);
        });
        add(sl, h('i', 'msicon'), si); ch.appendChild(sl);
        ch.appendChild(pickDrop('view', 'View', MFILTER, [['all', 'All Views', null, 'Views']].concat(VIEWS.slice(1)), MFILTER === 'all', function (v) { MFILTER = v; }));
        var copts = [['', 'All Categories', null, 'Categories']].concat(MEDALS.cats.filter(function (c) { return all.some(function (m) { return m.c === c.id; }); }).map(function (c) {
          var l = all.filter(function (m) { return m.c === c.id; }); return [c.id, c.n, l.filter(function (m) { return states[m.id].earned; }).length + '/' + l.length];
        }));
        ch.appendChild(pickDrop('cat', 'Category', MCAT, copts, !MCAT, function (v) { MCAT = v; }));
        ch.appendChild(tierDrop());
        /* $ toggle: one button, filled in when $ medals are shown (no checkbox, to leave room for search; Andrew 2026-12-17 02:15) */
        var pw = h('div', 'mdd mpaid'), pb = h('button', 'mpbtn' + (MPAID ? ' on' : ''), '$'); pb.type = 'button';
        pb.setAttribute('aria-pressed', MPAID ? 'true' : 'false'); pb.setAttribute('aria-label', 'Show $ medals, the ones that need a sub, bits or a tip');
        pb.title = MPAID ? 'Showing $ medals (they need a sub, bits or a tip). Tap to hide them.' : 'Hiding $ medals (they need a sub, bits or a tip). Tap to show them.';
        pb.addEventListener('click', function () { MPAID = !MPAID; try { localStorage.setItem('droogleMedalsPaid', MPAID ? '1' : '0'); } catch (e) {} redraw(); var n = document.querySelector('.mpaid button'); if (n) n.focus(); });
        pw.appendChild(pb); ch.appendChild(pw);
      } else {
        VIEWS.forEach(function (x) {
          var b = h('button', MFILTER === x[0] ? 'on' : '', x[1]); b.type = 'button'; b.setAttribute('aria-pressed', MFILTER === x[0] ? 'true' : 'false');
          b.addEventListener('click', function () { MFILTER = x[0]; redraw(); }); ch.appendChild(b);
        });
      }
      box.appendChild(ch);
      var shown = 0;
      var row = function (m) {
        var s = states[m.id], rr = rarity(m), r = h('div', 'medal ' + (s.earned ? 'got ' : 'locked ') + TIER[m.t][0] + (s.lim ? ' lim' : '')); r.setAttribute('data-mid', m.id);
        r.appendChild(medalImg(m.t, 'mimg'));
        var b = h('div', 'mb'), top = h('div', 'mn'); add(top, h('b', null, m.n), h('span', 'mt', TIER[m.t][1]));
        if (m.paid && cfg.tierFilter) { var pt = h('span', 'mpd', '$'); pt.title = 'Needs a sub, bits or a tip'; top.insertBefore(pt, top.children[1]); }
        add(b, top, h('div', 'md', m.d));
        var how = s.earned ? medalHow(m) : ''; if (how) add(b, h('div', 'mhow', how));
        if (!s.earned && s.txt) { var bar = h('div', 'mbar'), f = h('i'); f.style.width = (s.p * 100).toFixed(1) + '%'; bar.appendChild(f); add(b, bar, h('div', 'mpt', s.txt)); }
        var meta = h('div', 'mmeta');
        if (s.earned && s.day != null) meta.appendChild(h('span', 'mdate', 'Earned ' + dayText(s.day, new Date(s.day * 864e5).getUTCFullYear() !== new Date().getUTCFullYear())));
        else if (s.earned) meta.appendChild(h('span', 'mdate', 'Earned'));
        if (rr && rr.n) { var rp = h('span', 'rl ' + rr.cls, rr.label); rp.title = rr.text; meta.appendChild(rp); }
        if (rr) meta.appendChild(h('span', 'rpc', rr.text));
        if (s.lim) meta.appendChild(h('span', 'ltag', s.lim));
        if (MFILTER === 'new' && addedDay(m) != null) meta.appendChild(h('span', 'mdate', 'Added ' + dayText(addedDay(m))));
        if (meta.firstChild) b.appendChild(meta);
        r.appendChild(b);
        r.setAttribute('aria-label', m.n + ', ' + TIER[m.t][1] + (m.paid && cfg.tierFilter ? ', needs a sub, bits or a tip' : '') + (s.earned ? ', earned' + (s.day != null ? ' ' + dayText(s.day, true) : '') : ', not earned yet') + '. ' + (how ? how + ' ' : '') + m.d +
          (s.txt ? '. Progress ' + s.txt : '') + (rr ? '. ' + rr.label + ': ' + rr.text : '') + (s.lim ? '. ' + s.lim : ''));
        return r;
      };
      var flat = function (title, list, empty) {
        var sec = section(title); list.forEach(function (m) { sec.appendChild(row(m)); }); shown = list.length;
        if (!list.length) sec.appendChild(h('p', 'mempty', MQ ? 'No medals match “' + MQ + '”.' : empty)); box.appendChild(sec);
      };
      if (MFILTER === 'new') {
        flat('New medals', all.filter(function (m) { return tierOk(m) && catOk(m) && isNewMedal(m); }).sort(function (a, b) { return addedDay(b) - addedDay(a) || TORD[a.t] - TORD[b.t]; }),
          'No new medals in the last 10 days. Check back soon!');
      } else if (MFILTER === 'next') {
        flat('Closest to earning', all.filter(function (m) { return tierOk(m) && catOk(m) && !states[m.id].earned && states[m.id].p > 0; }).sort(function (a, b) { return states[b.id].p - states[a.id].p; }).slice(0, 12),
          'Nothing in progress yet. Chat, play the mini-games and join in on stream to start earning!');
      } else if (MFILTER === 'rare') {
        if (!RAR || RAR.none) { box.appendChild(h('p', 'mnone', RAR ? 'Medal rarity isn’t available yet. It appears once the community has been tracked for a stream or two.' : 'Loading medal rarity…')); return; }
        flat('Rarest medals in the community', all.filter(function (m) { var r = rarity(m); return tierOk(m) && catOk(m) && r && r.n > 0; }).sort(function (a, b) { return rarity(a).pc - rarity(b).pc || TORD[b.t] - TORD[a.t]; }).slice(0, 20), '');
      } else {
        MEDALS.cats.forEach(function (c) {
          if (MCAT && c.id !== MCAT) return;
          var full = all.filter(function (m) { return m.c === c.id; }), got = full.filter(function (m) { return states[m.id].earned; }).length;
          var list = full.filter(function (m) { return tierOk(m) && qOk(m) && (MFILTER === 'all' || (MFILTER === 'earned') === states[m.id].earned); })
            .sort(function (a, b) { return TORD[a.t] - TORD[b.t]; });
          if (!list.length) return;
          if (c.id === 'season' || full.every(function (m) { return m.s; })) {      // seasonal: extra to the 100, no completion bar
            var ss = section(c.n, 'extra to the ' + all.filter(function (m) { return !m.s; }).length, 'mseason');
            list.forEach(function (m) { ss.appendChild(row(m)); }); shown += list.length; box.appendChild(ss); return;
          }
          var complete = full.length && got === full.length;
          var sec = section(c.n, got + ' of ' + full.length, complete ? 'mdone' : '');
          if (complete) { var rb = h('div', 'ribbon'); add(rb, h('b', null, 'Category complete'), h('span', null, 'Every ' + c.n + ' medal earned')); sec.insertBefore(rb, sec.children[1] || null); }
          else { var cp = h('div', 'cbar'), cf = h('i'); cf.style.width = (got / full.length * 100).toFixed(1) + '%'; cp.appendChild(cf); sec.insertBefore(cp, sec.children[1] || null); }
          list.forEach(function (m) { sec.appendChild(row(m)); }); shown += list.length;
          box.appendChild(sec);
        });
        var cname = MCAT ? (MEDALS.cats.filter(function (c) { return c.id === MCAT; })[0] || { n: '' }).n : '';
        if (!shown && MQ) box.appendChild(h('p', 'mnone', 'No medals match “' + MQ + '”' + (MCAT || MFILTER !== 'all' || tiersOn().length < 4 ? ' with these filters.' : '.')));
        else if (!shown && cname) box.appendChild(h('p', 'mnone', MFILTER === 'earned' ? 'No ' + cname + ' medals earned yet' + (tiersOn().length < 4 ? ' in these tiers.' : '. ' + FREE + '!') : MFILTER === 'locked' ? 'Every ' + cname + ' medal' + (tiersOn().length < 4 ? ' in these tiers' : '') + ' earned!' : 'No ' + cname + ' medals here.'));
        else if (!shown) box.appendChild(h('p', 'mnone', tiersOn().length < 4 ? (MFILTER === 'earned' ? 'No ' + tierNames() + ' medals earned yet.' : MFILTER === 'locked' ? 'Every ' + tierNames() + ' medal earned!' : 'No ' + tierNames() + ' medals here.')
          : MFILTER === 'earned' ? 'No medals yet. ' + FREE + '; check the Locked list for ideas!' : 'You’ve earned every medal. Incredible!'));
      }
      box.appendChild(h('p', CLS.foot || 'foot', (cfg.tierFilter ? 'Most Moogle Medals are free to earn; the ones marked $ need a sub, bits or a tip (untick $ to hide them). Medals never go away once you have them.' : 'Moogle Medals are free to earn and never go away once you have them.') + ' Rarity counts members who were at a stream in each of the last 3 months. Progress updates about every 20 minutes while Droogle is live.'));
    }

    /* ---------- Adventurer Ranks view (Dashboard, cfg.rankList; Andrew 2026-11-23 14:22): every rank, the points it needs, your progress
       and the day you reached each one. Reached days come from your medals' earned dates: the first day they added up to the rank's points
       today (ranks were rebalanced along the way, and Moogle Monarch moves with the medal list). */
    function rankHistory(states) {
      var days = [], at = {};
      MEDALS.medals.forEach(function (m) { var st = states[m.id]; if (st.earned && st.day != null) days.push([st.day, MEDALS.pts[m.t] || 0, 1]); });
      days.sort(function (a, b) { return a[0] - b[0]; });
      var byDay = []; days.forEach(function (d) { var l = byDay[byDay.length - 1]; if (l && l[0] === d[0]) { l[1] += d[1]; l[2]++; } else byDay.push(d.slice()); });
      MEDALS.ranks.forEach(function (r) {
        if (r[0] <= 0) return; var c = 0, n = 0;
        for (var k = 0; k < byDay.length; k++) { c += byDay[k][1]; n += byDay[k][2]; if (c >= r[0]) { at[r[0]] = { day: byDay[k][0], medals: n }; break; } }
      });
      return { at: at, first: byDay.length ? byDay[0][0] : null };
    }
    function daysText(n) { return n <= 0 ? 'the same day' : n === 1 ? '1 day' : fmt(n) + ' days'; }
    function drawRanks(box, P, info, states) {
      var R = MEDALS.ranks, sc = info.score, curI = info.rank.lv - 1, H = rankHistory(states);
      var back = h('button', 'rkBack', '‹ Back to profile'); back.type = 'button';
      back.addEventListener('click', function () { setView('profile'); });
      box.appendChild(back);
      var hd = h('section', 'arcard rkHead');
      var top = h('div', 'arTop'), lv = h('div', 'arLv'); add(lv, h('span', null, 'Rank'), h('b', null, String(info.rank.lv)));
      var tt = h('div', 'arT'); add(tt, h('span', 'k', 'Adventurer Ranks'), h('b', null, info.rank.name));
      var ss = h('div', 'arS'); add(ss, h('b', null, fmt(sc)), h('span', null, 'medal pts'));
      add(top, lv, tt, ss); hd.appendChild(top);
      var reached = R.filter(function (r) { return sc >= r[0]; }).length;
      var facts = h('div', 'rkFacts');
      add(facts, h('span', null, reached + ' of ' + R.length + ' ranks reached'),
        h('span', null, info.rank.next ? fmt(info.rank.next[0] - sc) + ' pts to ' + info.rank.next[1] : 'Highest rank reached!'),
        P && P.msr ? h('span', null, spot(P.msr, ME.nm) + ' in medal points') : null);
      hd.appendChild(facts); box.appendChild(hd);
      var list = h('ol', 'rkList'); list.setAttribute('aria-label', 'Adventurer Ranks');
      var prevDay = null, prevName = '';
      R.forEach(function (r, i) {
        var st = i < curI ? 'done' : i === curI ? 'cur' : 'lock', li = h('li', 'rk ' + st);
        var b = h('div', 'rkLv'); b.appendChild(h('b', null, String(i + 1)));
        var mid = h('div', 'rkMain'); add(mid, h('b', null, r[1]), h('span', null, r[0] > 0 ? fmt(r[0]) + ' pts' : 'Start'));
        var info2 = h('div', 'rkInfo');
        if (st !== 'lock') {
          var hit = H.at[r[0]];
          if (r[0] <= 0) add(info2, h('b', null, 'Where every adventurer starts'));
          else if (hit) {
            add(info2, h('b', null, 'Reached ' + dayText(hit.day, true)),
              h('span', null, 'with ' + fmt(hit.medals) + ' medal' + (hit.medals === 1 ? '' : 's') + (prevDay != null ? ' · ' + (hit.day - prevDay <= 0 ? 'same day as ' + prevName : daysText(hit.day - prevDay) + ' after ' + prevName) : '')));
            prevDay = hit.day; prevName = r[1];
          }
          else add(info2, h('b', null, 'Reached'), h('span', null, 'date not recorded'));
          if (st === 'cur') li.setAttribute('aria-current', 'step');
        } else add(info2, h('b', null, fmt(r[0] - sc) + ' pts to go'), h('span', null, Math.floor(sc / r[0] * 100) + '% of the way'));
        add(li, b, mid, info2);
        if (st === 'cur' && info.rank.next) {
          var bar = h('div', 'arBar rkBar'), f = h('i'), nx = info.rank.next;
          f.style.width = Math.max(2, Math.min(100, (sc - r[0]) / (nx[0] - r[0]) * 100)).toFixed(1) + '%'; bar.appendChild(f);
          var sub = h('div', 'rkNext'); add(sub, h('span', null, 'Next: ' + nx[1]), h('span', null, fmt(sc) + ' / ' + fmt(nx[0])));
          add(li, bar, sub);
        }
        if (i === R.length - 1) li.appendChild(h('p', 'rkNote', 'Always 90% of every medal point there is, so it rises as new medals arrive.'));
        list.appendChild(li);
      });
      box.appendChild(list);
      var F = MEDALS.frames || [], ft = F.map(function (x) { return TIER[x[1]][1] + ' ' + fmt(x[0]); }).join(' · ');
      box.appendChild(h('p', CLS.foot || 'foot', 'Medal points: bronze ' + MEDALS.pts.b + ', silver ' + MEDALS.pts.s + ', gold ' + MEDALS.pts.g + ', platinum ' + MEDALS.pts.p + '. ' +
        (ft ? 'Avatar frames: ' + ft + '. ' : '') + 'Reached dates are the first day your medals added up to each rank’s points.'));
    }

    /* ---------- Item Shop and Showcase picker (cfg.api; Andrew 2026-12-17) ---------- */
    function backBar(box, label, to) {
      var b = h('div', 'clcbar'), bk = h('button', 'clback', '‹ ' + label); bk.type = 'button';
      bk.addEventListener('click', function () { setView(to); }); b.appendChild(bk); box.appendChild(b); return b;
    }
    function loadItemDesc() {
      if (ITEMD || loadItemDesc.busy) return; loadItemDesc.busy = 1;
      getJSON(SITE + 'ext/items.json').then(function (d) { var o = {}; if (d && d.items && typeof d.items === 'object') Object.keys(d.items).slice(0, 200).forEach(function (k) { if (/^[a-z0-9_]{1,40}$/.test(k)) o[k] = str(d.items[k], 200); }); ITEMD = o; },
        function () { ITEMD = {}; }).then(function () { loadItemDesc.busy = 0; if (MEVIEW === 'shop') redraw(); });
    }
    /* what an item does, in a small popup over its icon: hover or keyboard focus shows it; a tap pins it for a few seconds, tapping again closes it */
    function itTip(list, btn, it, pin) {
      var tip = list.querySelector('.pktip');
      clearTimeout(itTip.t);
      if (!btn) { if (tip) tip.remove(); itTip.on = null; return; }
      if (!tip) { tip = h('div', 'pktip ittip'); tip.setAttribute('role', 'tooltip'); tip.id = 'shoptip'; list.appendChild(tip); }
      tip.textContent = ''; add(tip, h('b', null, it.n), h('p', null, ITEMD[it.id]));
      var W = list.clientWidth, tw = Math.min(230, W - 8); tip.style.width = tw + 'px';
      var cx = btn.offsetLeft + btn.offsetWidth / 2, left = Math.max(4, Math.min(W - tw - 4, cx - tw / 2));
      tip.style.left = left + 'px'; tip.style.top = '0px';
      var th = tip.offsetHeight, top = btn.offsetTop - th - 6;
      if (top < 0) { top = btn.offsetTop + btn.offsetHeight + 6; tip.className = 'pktip ittip below'; } else tip.className = 'pktip ittip';
      tip.style.top = top + 'px'; tip.style.setProperty('--ax', Math.round(cx - left) + 'px');
      itTip.on = btn; itTip.pin = !!pin;
      if (pin) itTip.t = setTimeout(function () { itTip(list, null); }, 4000);
    }
    function drawShop(box, P) {
      loadShop(); loadItemDesc();
      clearTimeout(itTip.t); itTip.on = null; itTip.pin = false;   /* a redraw drops any open popup */
      var bar = backBar(box, 'Profile', 'profile');
      var purse = P.p != null ? P.p : P.g;   /* nuts and Gil are the same purse (GilSync) */
      if (purse != null) { var gs = h('span', 'shopgil', fmt(purse) + ' Gil'), gc = h('img', 'shopcoin'); gc.src = SITE + 'img/gil_coin.png'; gc.alt = ''; gs.appendChild(gc); bar.appendChild(gs); }   /* coin right of "Gil" (Andrew 02:09) */
      var selling = SHOPMODE === 'sell';
      bar.classList.add('shopbar');
      var mt = h('div', 'shopmode'); mt.setAttribute('role', 'group'); mt.setAttribute('aria-label', 'Buy or sell');
      [['buy', 'Buy'], ['sell', 'Sell']].forEach(function (m) {
        var b = h('button', SHOPMODE === m[0] ? 'on' : '', m[1]); b.type = 'button'; b.setAttribute('aria-pressed', SHOPMODE === m[0] ? 'true' : 'false');
        b.addEventListener('click', function () { if (SHOPMODE === m[0]) return; SHOPMODE = m[0]; SELLCONF = null; redraw(); var nb = document.querySelector('.shopmode .on'); if (nb) nb.focus(); });
        mt.appendChild(b);
      });
      bar.insertBefore(mt, bar.children[1] || null);   /* centred between "‹ Profile" and the Gil (Andrew 12:19) */
      var sec = section('Item Shop', SHOP && SHOP.sale ? 'Sale on now!' : '', 'shopsec');
      if (!SHOP) { sec.appendChild(h('p', 'mempty', 'Loading the shop…')); box.appendChild(sec); return; }
      if (!SHOP.items.length) { sec.appendChild(h('p', 'mempty', 'The shop isn’t available right now. Try again later.')); box.appendChild(sec); return; }
      sec.appendChild(h('p', 'shopnote', selling ? 'The Item Shop buys items back for half their regular price. Sales go through while Droogle’s stream tools are running.' : 'Items cost Gil, the same as the Item Shop redemption. Orders go through while Droogle is live.'));
      var down = !SHOP.bot;
      if (down) { var dn = h('p', 'shopdown', (selling ? 'Selling is' : 'Purchases are') + ' paused: Mog_B0T, the bot that keeps everyone’s nuts, isn’t running right now. Check back in a bit.'); dn.setAttribute('role', 'status'); sec.appendChild(dn); }
      var have = {}; P.i.forEach(function (x) { var k = x[0].toLowerCase(); have[k] = (have[k] || 0) + x[1]; });   /* inventory can hold "Hi-Potion" and "Hi-potion" */
      var QQ = selling ? SQTY : QTY, CC = selling ? SCART : CART, pfx = selling ? 'x:' : 's:';
      var lines = SHOP.items.filter(function (it) { var o = ORD[pfx + it.id]; return (QQ[it.id] || 0) > 0 && !(o && (o.st === 'send' || o.st === 'wait')) && (!selling || have[it.n.toLowerCase()] > 0); })
        .map(function (it) { return { it: it, q: selling ? Math.min(QQ[it.id], have[it.n.toLowerCase()]) : QQ[it.id] }; });
      var total = lines.reduce(function (t, l) { return t + l.q * (selling ? l.it.s : l.it.p); }, 0), count = lines.reduce(function (t, l) { return t + l.q; }, 0);
      var cart = h('div', 'shopcart'), ct = h('div', 'shopct'), cconf = selling && SELLCONF === '*';
      if (lines.length) add(ct, h('b', null, count + (count === 1 ? ' item' : ' items') + ' · ' + fmt(total) + ' Gil'), !selling && purse != null && total > purse ? h('small', 'bad', 'More than your Gil') : h('small', null, (lines.length === 1 ? '1 kind' : lines.length + ' kinds') + (selling ? ' · half price' : '')));
      else ct.appendChild(h('span', null, selling ? 'Use + on several items, then sell them all at once.' : 'Use + on several items, then buy them all at once.'));
      var sending = CC && CC.st === 'send';
      var all = h('button', 'shopbuy' + (selling ? ' shopsell' + (cconf ? ' conf' : '') : ''), sending ? (selling ? 'Selling…' : 'Buying…') : selling ? (cconf ? 'Tap to confirm' : 'Sell all') : 'Buy all'); all.type = 'button'; all.disabled = down || !lines.length || sending;
      all.setAttribute('aria-label', !lines.length ? (selling ? 'Sell all (nothing chosen yet)' : 'Buy all (nothing chosen yet)') : (selling ? (cconf ? 'Confirm: sell all ' : 'Sell all ') + count + ' items for ' + fmt(total) + ' Gil' : 'Buy all ' + count + ' items for ' + fmt(total) + ' Gil'));
      all.addEventListener('click', function () {
        if (selling && SELLCONF !== '*') { askSell('*'); return; }   /* a second tap sells */
        SELLCONF = null; cartSend(selling ? 'sell' : 'shop', lines, P);
      });
      add(cart, ct, all);
      if (lines.length) { var clr = h('button', 'pickalt shopclr', 'Clear'); clr.type = 'button'; clr.addEventListener('click', function () { lines.forEach(function (l) { QQ[l.it.id] = 0; }); if (selling) { SCART = null; SELLCONF = null; } else CART = null; redraw(); }); cart.insertBefore(clr, all); }
      sec.appendChild(cart);
      requestAnimationFrame(function () { var hd = box.querySelector('.mhead'); cart.style.top = (hd ? hd.offsetHeight : 0) + 'px'; });   /* stays in view under the header while scrolling the list */
      if (CC && CC.st === 'fail') { var cm = h('p', 'ordmsg bad', CC.msg); cm.setAttribute('role', 'status'); sec.appendChild(cm); }
      function askSell(k) { SELLCONF = k; clearTimeout(drawShop.ct); drawShop.ct = setTimeout(function () { if (SELLCONF === k) { SELLCONF = null; redraw(); } }, 4000); redraw(); var nb = document.querySelector('.shopsell.conf'); if (nb) nb.focus(); }
      var list = h('div', 'shoplist');
      SHOP.items.forEach(function (it) {
        if (selling && !(have[it.n.toLowerCase()] > 0) && !ORD['x:' + it.id]) return;   /* only what they have (or just sold) */
        var key = (selling ? 'x:' : 's:') + it.id, q = QTY[it.id] || 0, n = Math.max(1, q), o = ORD[key], busy = !!o && (o.st === 'send' || o.st === 'wait');
        var row = h('div', 'shoprow'), ic = h('img', 'shopic'); row.setAttribute('data-n', it.n); ic.src = SITE + 'img/it_' + slug(it.n) + '.png'; ic.alt = ''; ic.loading = 'lazy';
        ic.addEventListener('error', function () { ic.replaceWith(h('span', 'iph shopic', it.n.charAt(0))); });
        if (ITEMD && ITEMD[it.id]) {
          var ib = h('button', 'shopicb'); ib.type = 'button'; ib.setAttribute('aria-label', 'What ' + it.n + ' does'); ib.setAttribute('aria-describedby', 'shoptip');
          ib.appendChild(ic); ic = ib;
          ib.addEventListener('mouseenter', function () { if (!itTip.pin) itTip(list, ib, it); });
          ib.addEventListener('mouseleave', function () { if (!itTip.pin) itTip(list, null); });
          ib.addEventListener('focus', function () { if (!itTip.pin) itTip(list, ib, it); });
          ib.addEventListener('blur', function () { if (!itTip.pin) itTip(list, null); });
          ib.addEventListener('click', function () { if (itTip.on === ib && itTip.pin) itTip(list, null); else itTip(list, ib, it, true); });
          ib.addEventListener('keydown', function (e) { if (e.key === 'Escape' && itTip.on) { e.stopPropagation(); itTip(list, null); } });
        }
        var nm = h('div', 'shopn'), hv = have[it.n.toLowerCase()];
        add(nm, h('b', null, it.n), hv ? h('span', null, 'You have ' + fmt(hv)) : null);
        if (selling) {
          var mx = Math.min(99, hv || 0), sq = Math.min(SQTY[it.id] || 0, mx), sn = Math.max(1, sq), conf = SELLCONF === it.id;
          var spr = h('div', 'shopp'); add(spr, h('b', null, fmt(it.s)), h('small', null, 'Gil each'));
          var sqt = h('div', 'shopq'), smi = h('button', null, '−'), spl = h('button', null, '+'), sqv = h('span', null, String(sq));
          smi.type = spl.type = 'button'; smi.setAttribute('aria-label', 'Sell one fewer ' + it.n + ' (hold for 10)'); spl.setAttribute('aria-label', 'Sell one more ' + it.n + ' (hold for 10)'); smi.title = spl.title = 'Tap for 1, hold for 10';
          smi.disabled = sq <= 0 || busy; spl.disabled = sq >= mx || busy; sqv.setAttribute('aria-label', sq + ' ' + it.n + ' to sell');
          var sStep = function (d) { return function (n) { var c = Math.min(SQTY[it.id] || 0, mx), v = Math.max(0, Math.min(mx, c + d * n)); if (v === c) return false; SQTY[it.id] = v; SELLCONF = null; redraw(); }; };
          holdBtn(smi, sStep(-1)); holdBtn(spl, sStep(1));
          var smx = h('button', 'shopmax', 'Max'); smx.type = 'button'; smx.disabled = sq >= mx || busy; smx.setAttribute('aria-label', 'Sell all ' + mx + ' ' + it.n);   /* one tap to all of them (Andrew 12:27) */
          smx.addEventListener('click', function () { SQTY[it.id] = mx; SELLCONF = null; redraw(); });
          add(sqt, smi, sqv, spl, smx);
          var sb = h('button', 'shopbuy shopsell' + (conf ? ' conf' : ''), busy ? 'Selling…' : conf ? 'Tap to confirm' : 'Sell for ' + fmt(sn * it.s)); sb.type = 'button'; sb.disabled = busy || down || !hv;
          sb.setAttribute('aria-label', (conf ? 'Confirm: sell ' : 'Sell ') + sn + ' ' + it.n + ' for ' + fmt(sn * it.s) + ' Gil');
          sb.addEventListener('click', function () {
            if (SELLCONF !== it.id) { askSell(it.id); return; }   /* a second tap sells: nothing goes by accident */
            SELLCONF = null; SQTY[it.id] = 0;
            order(key, 'sell', it.id, sn, function (exact) { bumpInv(P, it.n, -sn); if (!exact) gainGil(P, sn * it.s); });
          });
          add(row, ic, nm, spr, sqt, sb, ordLine(key));
          list.appendChild(row);
          return;
        }
        var pr = h('div', 'shopp');
        if (SHOP.sale && it.b > it.p) pr.appendChild(h('s', null, fmt(it.b)));
        add(pr, h('b', null, fmt(it.p)), h('small', null, 'Gil'));
        var qt = h('div', 'shopq'), mi = h('button', null, '−'), pl = h('button', null, '+'), qv = h('span', null, String(q));
        mi.type = pl.type = 'button'; mi.setAttribute('aria-label', 'One fewer ' + it.n + ' (hold for 10)'); pl.setAttribute('aria-label', 'One more ' + it.n + ' (hold for 10)'); mi.title = pl.title = 'Tap for 1, hold for 10';
        mi.disabled = q <= 0 || busy; pl.disabled = q >= 99 || busy; qv.setAttribute('aria-label', q + ' ' + it.n);
        var bStep = function (d) { return function (n) { var c = QTY[it.id] || 0, v = Math.max(0, Math.min(99, c + d * n)); if (v === c) return false; QTY[it.id] = v; redraw(); }; };
        holdBtn(mi, bStep(-1)); holdBtn(pl, bStep(1));
        add(qt, mi, qv, pl);
        var buy = h('button', 'shopbuy', busy ? 'Buying…' : 'Buy for ' + fmt(n * it.p)); buy.type = 'button'; buy.disabled = busy || down;
        buy.setAttribute('aria-label', 'Buy ' + n + ' ' + it.n + ' for ' + fmt(n * it.p) + ' Gil');
        buy.addEventListener('click', function () { QTY[it.id] = 0; order(key, 'shop', it.id, n, function (exact) { bumpInv(P, it.n, n); if (!exact) spendGil(P, n * it.p); }); });
        add(row, ic, nm, pr, qt, buy, ordLine(key));
        list.appendChild(row);
      });
      sec.appendChild(list);
      if (selling && !list.children.length) list.appendChild(h('p', 'mempty', 'You don’t have anything the Item Shop buys back yet.'));
      /* search on the title line, right-aligned; filters the rows in place so typing never rebuilds the page (Andrew 2026-12-17 10:01) */
      var sw = h('label', 'shopsrch'), si = h('input', 'shopsi'), sx = h('button', 'shopsx'), none = h('p', 'mempty shopnone');
      si.type = 'search'; si.placeholder = 'Search items'; si.value = SHOPQ; si.autocomplete = 'off'; si.spellcheck = false;
      si.setAttribute('aria-label', 'Search the Item Shop'); si.setAttribute('enterkeyhint', 'search');
      sx.type = 'button'; sx.setAttribute('aria-label', 'Clear the search'); sx.title = 'Clear';
      none.setAttribute('role', 'status');
      add(sw, h('i', 'msicon'), si, sx);
      sec.querySelector('.mh').appendChild(sw);
      list.parentNode.insertBefore(none, list.nextSibling);
      function applyQ() {
        var q = SHOPQ.trim(), n = 0; itTip(list, null);
        var rows = [].filter.call(list.children, function (r) { return r.hasAttribute('data-n'); });
        rows.forEach(function (r) { var ok = !q || shopHit(r.getAttribute('data-n'), q); r.hidden = !ok; if (ok) n++; });
        if (!rows.length) n = 1;   /* the empty Sell list says so itself */
        sw.classList.toggle('has', !!SHOPQ); none.hidden = !!n; none.textContent = n ? '' : 'No items match “' + q + '”.';
      }
      si.addEventListener('input', function () { SHOPQ = si.value; applyQ(); });
      si.addEventListener('keydown', function (e) { if (e.key === 'Escape' && SHOPQ) { e.stopPropagation(); e.preventDefault(); si.value = SHOPQ = ''; applyQ(); } if (e.key === 'Enter') { e.preventDefault(); si.blur(); } });   /* Enter just closes a phone keyboard */
      sx.addEventListener('click', function () { si.value = SHOPQ = ''; applyQ(); si.focus(); });
      applyQ();
      box.appendChild(sec);
      if (SHOPFOC) { try { si.focus({ preventScroll: true }); si.setSelectionRange(SHOPFOC[0], SHOPFOC[1]); } catch (e) {} SHOPFOC = null; }
      box.appendChild(h('p', CLS.foot || 'foot', INVAT && INVAT > (ME.t ? Date.parse(ME.t) || 0 : 0)
        ? 'Your Gil and item counts are live from Droogle’s stream PC (as of ' + new Date(INVAT).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ').'
        : 'Your Gil and item counts are from your last profile update; they turn live a few seconds after you open the shop while Droogle’s stream tools are running.'));
    }
    /* ---------- selling Queen's Blood cards (Andrew 2026-12-17 14:02): the same Gil as !qbsell in chat; Limited Edition can't be sold;
       the last copy can be, with a warning that its points go (Andrew 14:24). Droogle's stream PC checks the deck again before paying. ---------- */
    function qbCartSend(lines, P) {
      if (QBCART && QBCART.st === 'send') return;
      QBCART = { st: 'send' }; redraw();
      apiReq('POST', '/v1/orders', { kind: 'qbsell', items: lines.map(function (l) { return { item: l.c.id.toLowerCase(), qty: l.q }; }) }).then(function (j) {
        QBCART = null;
        (j.orders || []).forEach(function (o) {
          var l = lines.filter(function (x) { return x.c.id.toLowerCase() === String(o.item).toLowerCase(); })[0]; if (!l) return;
          QBQTY[l.c.id] = 0; track('q:' + l.c.id, o.id, function (exact) { bumpQb(P, l.c.n, -l.q); if (!exact) gainGil(P, l.q * l.c.v); });
        });
        redraw();
      }, function (e) { QBCART = { st: 'fail', msg: errText(e) }; redraw(); });
    }
    function drawQbSell(box, P) {
      loadShop();
      var bar = backBar(box, 'Profile', 'profile');
      var purse = P.p != null ? P.p : P.g;
      if (purse != null) { var gs = h('span', 'shopgil', fmt(purse) + ' Gil'), gc = h('img', 'shopcoin'); gc.src = SITE + 'img/gil_coin.png'; gc.alt = ''; gs.appendChild(gc); bar.appendChild(gs); }
      var sec = section('Sell QB Cards', '', 'shopsec qbsellsec');   /* short so the title and search fit on one line in the panel (Andrew 2026-12-18) */
      if (!SHOP) { sec.appendChild(h('p', 'mempty', 'Loading the card shop…')); box.appendChild(sec); return; }
      if (!SHOP.qb.length) { sec.appendChild(h('p', 'mempty', 'Selling cards isn’t available right now. Try again later.')); box.appendChild(sec); return; }
      sec.appendChild(h('p', 'shopnote', 'Each card sells for its value in Gil, the same as !qbsell in chat. Limited Edition cards can’t be sold. Sales go through while Droogle’s stream tools are running.'));
      var down = !SHOP.bot;
      if (down) { var dn = h('p', 'shopdown', 'Selling is paused: Mog_B0T, the bot that keeps everyone’s nuts, isn’t running right now. Check back in a bit.'); dn.setAttribute('role', 'status'); sec.appendChild(dn); }
      var have = {}; ((P.q && P.q.c) || []).forEach(function (x) { have[x[0]] = (have[x[0]] || 0) + x[1]; });
      var cards = SHOP.qb.filter(function (c) { return have[c.n] > 0 || ORD['q:' + c.id]; })
        .filter(function (c) { return !QBEXTRA || have[c.n] > 1 || ORD['q:' + c.id]; })
        .sort(function (a, b) { return b.v - a.v || (a.n < b.n ? -1 : 1); });   /* the most valuable first */
      /* Sell all: the cards with a count set */
      var lines = cards.filter(function (c) { var o = ORD['q:' + c.id]; return (QBQTY[c.id] || 0) > 0 && have[c.n] > 0 && !(o && (o.st === 'send' || o.st === 'wait')); })
        .map(function (c) { return { c: c, q: Math.min(QBQTY[c.id], have[c.n]) }; });
      var total = lines.reduce(function (t, l) { return t + l.q * l.c.v; }, 0), count = lines.reduce(function (t, l) { return t + l.q; }, 0);
      var lost = lines.reduce(function (t, l) { return t + (l.q >= have[l.c.n] ? l.c.pt : 0); }, 0);
      var cart = h('div', 'shopcart'), ct = h('div', 'shopct'), cconf = QBCONF === '*';
      if (lines.length) add(ct, h('b', null, count + (count === 1 ? ' card' : ' cards') + ' · ' + fmt(total) + ' Gil'), lost ? h('small', 'qbwarn', 'Last copies: −' + lost + (lost === 1 ? ' pt' : ' pts')) : h('small', null, (lines.length === 1 ? '1 kind' : lines.length + ' kinds')));
      else ct.appendChild(h('span', null, 'Use + on several cards, then sell them all at once.'));
      var sending = QBCART && QBCART.st === 'send';
      var all = h('button', 'shopbuy shopsell' + (cconf ? ' conf' : ''), sending ? 'Selling…' : cconf ? 'Tap to confirm' : 'Sell all'); all.type = 'button'; all.disabled = down || !lines.length || sending;
      all.setAttribute('aria-label', !lines.length ? 'Sell all (nothing chosen yet)' : (cconf ? 'Confirm: sell ' : 'Sell ') + count + ' cards for ' + fmt(total) + ' Gil' + (lost ? '; your Queen’s Blood points go down by ' + lost : ''));
      all.addEventListener('click', function () { if (QBCONF !== '*') { askConf('*'); return; } QBCONF = null; qbCartSend(lines, P); });
      add(cart, ct, all);
      if (lines.length) { var clr = h('button', 'pickalt shopclr', 'Clear'); clr.type = 'button'; clr.addEventListener('click', function () { lines.forEach(function (l) { QBQTY[l.c.id] = 0; }); QBCART = null; QBCONF = null; redraw(); }); cart.insertBefore(clr, all); }
      sec.appendChild(cart);
      requestAnimationFrame(function () { var hd = box.querySelector('.mhead'); cart.style.top = (hd ? hd.offsetHeight : 0) + 'px'; });
      if (QBCART && QBCART.st === 'fail') { var cm = h('p', 'ordmsg bad', QBCART.msg); cm.setAttribute('role', 'status'); sec.appendChild(cm); }
      function askConf(k) { QBCONF = k; clearTimeout(drawQbSell.ct); drawQbSell.ct = setTimeout(function () { if (QBCONF === k) { QBCONF = null; redraw(); } }, 4000); redraw(); var nb = document.querySelector('.qbsellsec .shopsell.conf'); if (nb) nb.focus(); }
      /* only extra copies */
      var ex = h('label', 'qbextra'), exc = h('input'); exc.type = 'checkbox'; exc.checked = QBEXTRA;
      exc.addEventListener('change', function () { QBEXTRA = exc.checked; redraw(); var c2 = document.querySelector('.qbextra input'); if (c2) c2.focus(); });
      add(ex, exc, h('span', null, 'Only cards I have extra copies of')); sec.appendChild(ex);
      var list = h('div', 'shoplist');
      cards.forEach(function (c) {
        var key = 'q:' + c.id, o = ORD[key], busy = !!o && (o.st === 'send' || o.st === 'wait'), hv = have[c.n] || 0;
        var mx = Math.min(99, hv), sq = Math.min(QBQTY[c.id] || 0, mx), sn = Math.max(1, sq), conf = QBCONF === c.id, last = hv > 0 && sn >= hv && c.pt > 0;
        var row = h('div', 'shoprow qbrow'); row.setAttribute('data-n', c.n + ' #' + c.id);
        var ic = h('img', 'shopic qbic'); ic.src = SITE + 'qb/s/' + c.id + '.webp'; ic.alt = ''; ic.loading = 'lazy';
        ic.addEventListener('error', function () { ic.replaceWith(h('span', 'iph shopic', '#')); });
        var nm = h('div', 'shopn'); add(nm, h('b', null, c.n), h('span', null, '#' + c.id + (hv ? ' · You have ' + fmt(hv) : '')), last ? h('span', 'qbwarn', 'Your last one: −' + c.pt + (c.pt === 1 ? ' pt' : ' pts')) : null);
        var pr = h('div', 'shopp'); add(pr, h('b', null, fmt(c.v)), h('small', null, 'Gil each'));
        var qt = h('div', 'shopq'), mi = h('button', null, '−'), pl = h('button', null, '+'), qv = h('span', null, String(sq));
        mi.type = pl.type = 'button'; mi.setAttribute('aria-label', 'Sell one fewer ' + c.n + ' (hold for 10)'); pl.setAttribute('aria-label', 'Sell one more ' + c.n + ' (hold for 10)'); mi.title = pl.title = 'Tap for 1, hold for 10';
        mi.disabled = sq <= 0 || busy; pl.disabled = sq >= mx || busy; qv.setAttribute('aria-label', sq + ' ' + c.n + ' to sell');
        var step = function (d) { return function (n) { var cu = Math.min(QBQTY[c.id] || 0, mx), v = Math.max(0, Math.min(mx, cu + d * n)); if (v === cu) return false; QBQTY[c.id] = v; QBCONF = null; redraw(); }; };
        holdBtn(mi, step(-1)); holdBtn(pl, step(1));
        var mxb = h('button', 'shopmax', 'Max'); mxb.type = 'button'; mxb.disabled = sq >= mx || busy; mxb.setAttribute('aria-label', 'Sell all ' + mx + ' ' + c.n);
        mxb.addEventListener('click', function () { QBQTY[c.id] = mx; QBCONF = null; redraw(); });
        add(qt, mi, qv, pl, mxb);
        var sb = h('button', 'shopbuy shopsell' + (conf ? ' conf' : ''), busy ? 'Selling…' : conf ? 'Tap to confirm' : 'Sell for ' + fmt(sn * c.v)); sb.type = 'button'; sb.disabled = busy || down || !hv;
        sb.setAttribute('aria-label', (conf ? 'Confirm: sell ' : 'Sell ') + sn + ' ' + c.n + ' for ' + fmt(sn * c.v) + ' Gil' + (last ? '; it’s your last one, so your Queen’s Blood points go down by ' + c.pt : ''));
        sb.addEventListener('click', function () {
          if (QBCONF !== c.id) { askConf(c.id); return; }   /* a second tap sells */
          QBCONF = null; QBQTY[c.id] = 0;
          order(key, 'qbsell', c.id.toLowerCase(), sn, function (exact) { bumpQb(P, c.n, -sn); if (!exact) gainGil(P, sn * c.v); });
        });
        add(row, ic, nm, pr, qt, sb, ordLine(key));
        list.appendChild(row);
      });
      sec.appendChild(list);
      if (!cards.length) list.appendChild(h('p', 'mempty', QBEXTRA ? 'You don’t have extra copies of any card.' : 'You don’t have any Queen’s Blood cards the card shop buys.'));
      /* search on the title line (like the Item Shop) */
      var sw = h('label', 'shopsrch'), si = h('input', 'shopsi'), sx = h('button', 'shopsx'), none = h('p', 'mempty shopnone');
      si.type = 'search'; si.placeholder = 'Search cards'; si.value = QBQ; si.autocomplete = 'off'; si.spellcheck = false;
      si.setAttribute('aria-label', 'Search your cards by name or number'); si.setAttribute('enterkeyhint', 'search');
      sx.type = 'button'; sx.setAttribute('aria-label', 'Clear the search'); sx.title = 'Clear';
      none.setAttribute('role', 'status');
      add(sw, h('i', 'msicon'), si, sx);
      sec.querySelector('.mh').appendChild(sw);
      list.parentNode.insertBefore(none, list.nextSibling);
      function applyQ() {
        var q = QBQ.trim(), n = 0;
        var rows = [].filter.call(list.children, function (r) { return r.hasAttribute('data-n'); });
        rows.forEach(function (r) { var ok = !q || shopHit(r.getAttribute('data-n'), q); r.hidden = !ok; if (ok) n++; });
        if (!rows.length) n = 1;
        sw.classList.toggle('has', !!QBQ); none.hidden = !!n; none.textContent = n ? '' : 'No cards match “' + q + '”.';
      }
      si.addEventListener('input', function () { QBQ = si.value; applyQ(); });
      si.addEventListener('keydown', function (e) { if (e.key === 'Escape' && QBQ) { e.stopPropagation(); e.preventDefault(); si.value = QBQ = ''; applyQ(); } if (e.key === 'Enter') { e.preventDefault(); si.blur(); } });
      sx.addEventListener('click', function () { si.value = QBQ = ''; applyQ(); si.focus(); });
      applyQ();
      box.appendChild(sec);
      if (SHOPFOC) { try { si.focus({ preventScroll: true }); si.setSelectionRange(SHOPFOC[0], SHOPFOC[1]); } catch (e) {} SHOPFOC = null; }
      box.appendChild(h('p', CLS.foot || 'foot', (INVAT && INVAT > (ME.t ? Date.parse(ME.t) || 0 : 0)
        ? 'Your cards and Gil are live from Droogle’s stream PC (as of ' + new Date(INVAT).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '). '
        : 'Your cards and Gil are from your last profile update; they turn live a few seconds after you open this while Droogle’s stream tools are running. ') + 'Your points and rank update on your profile within about 20 minutes.'));
    }
    /* the medal's description in a small popup over it while it's highlighted (hover, keyboard focus, or just tapped; Andrew 2026-12-17 09:14) */
    var PKTIP = null;
    function pkTip(grid, btn, m) {
      var tip = grid.querySelector('.pktip');
      if (!btn || !m) { if (tip) tip.remove(); return; }
      clearTimeout(pkTip.t);
      if (!tip) { tip = h('div', 'pktip'); tip.setAttribute('role', 'tooltip'); grid.appendChild(tip); }
      tip.textContent = ''; add(tip, h('b', null, m.n), h('span', 'pkrl ' + TIER[m.t][0], TIER[m.t][1]), h('p', null, m.d || 'No description yet.'));
      var W = grid.clientWidth, tw = Math.min(220, W - 8); tip.style.width = tw + 'px';
      var cx = btn.offsetLeft + btn.offsetWidth / 2, left = Math.max(4, Math.min(W - tw - 4, cx - tw / 2));
      tip.style.left = left + 'px'; tip.style.top = '0px';
      var th = tip.offsetHeight, top = btn.offsetTop - th - 6;
      if (top < 0) { top = btn.offsetTop + btn.offsetHeight + 6; tip.className = 'pktip below'; } else tip.className = 'pktip';
      tip.style.top = top + 'px'; tip.style.setProperty('--ax', Math.round(cx - left) + 'px');
    }
    function drawPickMedals(box, P, states) {
      backBar(box, 'Profile', 'profile');
      var by = {}; MEDALS.medals.forEach(function (m) { by[m.id] = m; });
      PICK = (PICK || []).filter(function (id) { return by[id] && states[id] && states[id].earned; });
      var sec = section('Choose your Showcase', PICK.length + ' of 3 picked', 'picksec');
      sec.appendChild(h('p', 'shopnote', 'Pick up to 3 medals you’ve earned. Tap a medal again to take it out.'));
      var sel = h('div', 'show picksel');
      for (var i = 0; i < 3; i++) {
        var m = by[PICK[i]];
        if (m) { var t = h('div', 'shm ' + TIER[m.t][0]); add(t, medalImg(m.t, 'shi'), h('b', null, m.n), h('span', 'rl', TIER[m.t][1])); sel.appendChild(t); }
        else { var e = h('div', 'shm empty'); add(e, h('span', 'shq', String(i + 1)), h('span', 'rl', 'Pick a medal')); sel.appendChild(e); }
      }
      sec.appendChild(sel);
      if (PICKMSG) { var pm = h('p', 'ordmsg bad', PICKMSG); pm.setAttribute('role', 'status'); sec.appendChild(pm); }
      var acts = h('div', 'pickacts'), save = h('button', 'shopbuy', 'Save my Showcase'), rare = h('button', 'pickalt', 'Use my rarest');
      save.type = rare.type = 'button';
      function send(list) {
        save.disabled = rare.disabled = true; PICKMSG = '';
        apiReq('POST', '/v1/picks', { medals: list }).then(function () { if (!MINE) MINE = { medals: null, favs: null }; MINE.medals = list.slice(); setView('profile'); },
          function (e) { PICKMSG = errText(e); redraw(); });
      }
      save.addEventListener('click', function () { send(PICK.slice(0, 3)); });
      rare.addEventListener('click', function () { send([]); });
      add(acts, save, rare); sec.appendChild(acts);
      var earned = MEDALS.medals.filter(function (x) { return states[x.id].earned; }).sort(function (a, b) { return TORD[b.t] - TORD[a.t] || (a.n < b.n ? -1 : 1); });
      var grid = h('div', 'picklist');
      earned.forEach(function (x) {
        var at = PICK.indexOf(x.id), b = h('button', 'pk ' + TIER[x.t][0] + (at >= 0 ? ' on' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', at >= 0 ? 'true' : 'false'); b.setAttribute('aria-label', x.n + ', ' + TIER[x.t][1] + (at >= 0 ? ', pick ' + (at + 1) : ''));
        add(b, medalImg(x.t, 'pki'), h('b', null, x.n), at >= 0 ? h('span', 'pkn', String(at + 1)) : null);
        b.setAttribute('data-pk', x.id); if (x.d) b.setAttribute('aria-description', x.d);
        b.addEventListener('mouseenter', function () { pkTip(grid, b, x); });
        b.addEventListener('focus', function () { pkTip(grid, b, x); });
        b.addEventListener('mouseleave', function () { pkTip(grid, null); });
        b.addEventListener('blur', function () { pkTip(grid, null); });
        b.addEventListener('click', function () {
          PICKMSG = ''; PKTIP = x.id;
          if (at >= 0) PICK.splice(at, 1); else if (PICK.length >= 3) PICKMSG = 'You can show 3 medals. Take one out first.'; else PICK.push(x.id);
          redraw();
        });
        grid.appendChild(b);
      });
      sec.appendChild(grid);
      if (PKTIP) {   // after a tap (phones have no hover): keep the tapped medal's description up for a moment
        var tid = PKTIP; PKTIP = null;
        requestAnimationFrame(function () { var tb = grid.querySelector('[data-pk="' + tid + '"]'), tm = MEDALS.medals.filter(function (m) { return m.id === tid; })[0]; if (tb && tm) { pkTip(grid, tb, tm); clearTimeout(pkTip.t); pkTip.t = setTimeout(function () { pkTip(grid, null); }, 3500); } });
      }
      box.appendChild(sec);
      box.appendChild(h('p', CLS.foot || 'foot', 'Your Showcase changes here right away. Everyone else sees it after the next profile update while Droogle is live.'));
    }

    /* ---------- the whole thing ---------- */
    function redraw() {
      var box = cfg.box(); if (!box || !ME) return;
      var ae = document.activeElement; SHOPFOC = ae && ae.classList && ae.classList.contains('shopsi') && box.contains(ae) ? [ae.selectionStart, ae.selectionEnd] : null;   /* the Item Shop's and the card shop's search */
      box.textContent = '';
      loadAll();
      var P = ME.p, ready = MEDALS && !MEDALS.failed && MEDALS.medals.length, states = ready ? allStates(P) : {};
      var info = null;
      if (ready) { var sc = scoreOf(P, states); info = { score: sc, rank: rankOf(sc), frame: frameOf(sc) }; }
      drawHead(box, P, info);
      var nE = 0, nAll = 0; if (ready) MEDALS.medals.forEach(function (m) { if (m.s || !paidOk(m)) return; nAll++; if (states[m.id].earned) nE++; });   // seasonal medals are extra to the 100
      meSwitch(box, nE, nAll);
      if (MEVIEW === 'medals') { drawMedals(box, P, states); return; }
      if (MEVIEW === 'collect' && cfg.collect && window.DroogleCollect) {
        if (API) { loadShop(); loadMine(); }
        window.DroogleCollect.draw(box, { site: SITE, p: P, api: !!API, live: SHOP && SHOP.season, paused: !!(SHOP && !SHOP.bot), favs: myFavs(P),
          buy: API ? function (id, onOk) { var cp = SHOP && SHOP.season && SHOP.season.items[id] ? SHOP.season.items[id].price : 0; order('c:' + id, 'collect', id, 1, function (exact) { if (!exact) spendGil(P, cp); if (P) { if (!P.cl) P.cl = { own: [], fav: [] }; if (P.cl.own.indexOf(id) < 0) P.cl.own.push(id); } if (onOk) onOk(); }); } : null,
          ord: function (id) { return ordLine('c:' + id); }, busy: function (id) { var o = ORD['c:' + id]; return !!o && (o.st === 'send' || o.st === 'wait'); },
          visit: !!cfg.visit, priv: myPriv(P),   /* visiting other Display Cases, Dashboard only (Andrew 2026-12-18) */
          setPriv: API && cfg.visit ? function (v) { return apiReq('POST', '/v1/picks', { priv: !!v }).then(function () { if (!MINE) MINE = { medals: null, favs: null, priv: null }; MINE.priv = !!v; }); } : null,
          saveFavs: API ? function (ids) { return apiReq('POST', '/v1/picks', { favs: ids }).then(function () { if (!MINE) MINE = { medals: null, favs: null }; MINE.favs = ids.slice(); }); } : null,
          redraw: function () { redraw(); var sc = cfg.scroll && cfg.scroll(); if (sc) sc.scrollTop = 0; } });
        return;
      }
      if (!P) {
        add(box, h('p', 'mnone', 'No profile yet. Chat during one of Droogle’s streams to start earning nuts, then check back after the stream. Profiles update about every 20 minutes while he’s live.'));
        return;
      }
      if (MEVIEW === 'ranks' && info) { drawRanks(box, P, info, states); return; }
      if (MEVIEW === 'shop' && API) { drawShop(box, P); return; }
      if (MEVIEW === 'qbsell' && API) { drawQbSell(box, P); return; }
      if (MEVIEW === 'pickmedals' && API && ready) { drawPickMedals(box, P, states); return; }
      if (API) { loadMine(); if (Date.now() - (loadInv.last || 0) > 60000) loadInv(); }   /* live items + Gil for the profile tab too, at most once a minute (Andrew 2026-12-17 11:26) */
      if (info) drawRankCard(box, P, info, states);
      drawStats(box, P);
      drawAttendance(box, P);
      drawBattle(box, P);
      if (ready) drawRecent(box, P, states);
      drawBirds(box, P); drawItems(box, P); drawQB(box, P);
      if (cfg.share && info) {
        var sb = h('button', 'more2 sharebtn', 'Save my profile card as an image'); sb.type = 'button';
        sb.addEventListener('click', function () { cfg.share(snapshot(P, info, states), sb); });
        box.appendChild(sb);
      }
      var when = ME.t && !isNaN(Date.parse(ME.t)) ? new Date(Date.parse(ME.t)).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
      var liveInv = INVAT && INVAT > (ME.t ? Date.parse(ME.t) || 0 : 0);
      box.appendChild(h('p', CLS.foot || 'foot', (when ? 'Updated ' + when + '. ' : '') + 'Profiles update about every 20 minutes while Droogle is live.' + (liveInv ? ' Your items and Gil are live from Droogle’s stream PC (as of ' + new Date(INVAT).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ').' : ' For your exact nuts right now, type !sack in chat.')));
    }
    function snapshot(P, info, states) {     // what the share card needs
      var per = { b: 0, s: 0, g: 0, p: 0 }, n = 0, tot = 0; MEDALS.medals.forEach(function (m) { if (m.s) return; tot++; if (states[m.id].earned) { per[m.t]++; n++; } });
      return { who: ME.who, rank: info.rank, score: info.score, frame: info.frame, spot: P.msr, of: ME.nm, per: per, earned: n, total: tot,
        show: showcase(P, states).list.map(function (m) { var r = rarity(m); return { n: m.n, t: m.t, r: r ? r.label : '', pc: r ? r.pc : null }; }),
        nuts: P.p, hours: P.h, streams: P.a ? P.a.n : 0, streak: P.a ? P.a.b : 0, chatRank: P.r, img: IMG };
    }
    return { valid: validProfile, draw: function (me) { ME = me; if (me) useInv(me.p); redraw(); }, redraw: redraw, TIER: TIER };
  };
})();
