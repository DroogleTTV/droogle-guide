/* Collectibles tab of the Dashboard profile (Andrew 2026-12-14 11:50): a trophy case for seasonal collectibles plus the
   seasonal shop. First build is the "coming soon" foundation: the Display Case (3 favorite pedestals) opens the full
   Collectible Case (a drop-down picks a season or the Questibles), and the shop shows the season, its dates and sealed teaser cards with
   price and stock rows. Everything comes from ext/collectibles.json:
     { currency, season: { id, n, theme, from, to, teasers, items: [ { id, n, img, price, stock, left, tag } ] }, past: [ older seasons, same shape ], questibles: [ { id, n, g, img } ] }
   and, later, the viewer's own pieces from their profile ("cl": { own: [ids], fav: [ids] }). Text is placed with
   textContent only. */
(function () {
  'use strict';
  var TZ = 'America/New_York', DATA = null, LOADING = false, VIEW = 'home', PICK = [], PMSG = '', SHELF = '';   /* SHELF: what the full case shows: a season id or 'quest'; '' = the newest season */
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function num(x) { var n = +x; return isFinite(n) ? n : 0; }
  function fmt(n) { return Math.round(num(n)).toLocaleString('en-US'); }
  function str(x, max) { return typeof x === 'string' ? x.slice(0, max || 80) : ''; }
  var dparts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function etDay(ms) { var o = {}; dparts.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = +p.value; }); return Math.floor(Date.UTC(o.year, o.month - 1, o.day) / 864e5); }
  function isoDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; }
  function dayText(d, yr) { return new Date(d * 864e5).toLocaleDateString('en-US', yr ? { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' } : { timeZone: 'UTC', month: 'short', day: 'numeric' }); }

  var IDRE = /^[a-z0-9_]{1,30}$/;
  function imgOf(x) { return /^[a-z0-9_\-\/]+\.(png|webp|jpg)$/i.test(String(x || '')) ? x : ''; }
  function cleanSeason(s) {
    if (!s || typeof s !== 'object') return null;
    var S = { id: str(s.id, 20), n: str(s.n, 40) || 'Season', theme: str(s.theme, 60), from: isoDay(s.from), to: isoDay(s.to), teasers: Math.max(3, Math.min(12, num(s.teasers) || 6)), items: [] };
    if (Array.isArray(s.items)) s.items.slice(0, 40).forEach(function (it) {
      if (!it || typeof it !== 'object' || !IDRE.test(String(it.id))) return;
      S.items.push({ id: it.id, n: str(it.n, 50), g: str(it.g, 50), img: imgOf(it.img), price: it.price == null ? null : num(it.price),
        stock: it.stock == null ? null : Math.max(0, num(it.stock)), left: it.left == null ? null : Math.max(0, num(it.left)), tag: str(it.tag, 24), special: it.special ? 1 : 0, note: str(it.note, 40) });
    });
    return S;
  }
  function clean(r) {
    var o = { currency: str(r && r.currency, 12) || 'Gil', season: cleanSeason(r && r.season), past: [], quest: [] };
    /* older seasons: out of the shop, still in the case and the Display Case */
    if (r && Array.isArray(r.past)) o.past = r.past.slice(0, 60).map(cleanSeason).filter(function (s) { return s; }).sort(function (a, b) { return num(b.from) - num(a.from); });
    /* Questibles (Andrew 2026-12-31): earned from quests on stream, tied to no season, never sold. A piece shows only in a case that holds it. */
    if (r && Array.isArray(r.questibles)) r.questibles.slice(0, 200).forEach(function (it) {
      if (it && typeof it === 'object' && IDRE.test(String(it.id))) o.quest.push({ id: it.id, n: str(it.n, 50), g: str(it.g, 50), img: imgOf(it.img) });
    });
    return o;
  }
  function seasons() { return (DATA.season ? [DATA.season] : []).concat(DATA.past); }   /* newest first */
  function load(site, done) {
    if (DATA || LOADING) return; LOADING = true;
    fetch(site + 'ext/collectibles.json', { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { DATA = clean(j); }).catch(function () { DATA = clean(null); }).then(function () { LOADING = false; done(); });
  }

  /* ---------- pieces ---------- */
  function coin(ctx) { var im = h('img', 'clcoin'); im.src = ctx.site + 'img/gil_coin.png'; im.alt = ''; return im; }
  function seasonDates(S) { return S.from != null && S.to != null ? dayText(S.from) + ' – ' + dayText(S.to, true) : ''; }
  function opensLine(S) {
    if (S.from == null) return 'Opening soon';
    var d = S.from - etDay(Date.now());
    return d > 1 ? 'Opens in ' + d + ' days' : d === 1 ? 'Opens tomorrow' : d === 0 ? 'Opens today' : 'Open now';
  }

  /* ---------- home: Display Case + shop ---------- */
  function drawHome(box, ctx) {
    var S = DATA.season, own = [], fav = [];
    var cl = ctx.p && ctx.p.cl; if (cl && Array.isArray(cl.own)) own = cl.own; if (cl && Array.isArray(cl.fav)) fav = cl.fav;
    var soon = !S || !S.items.length || (S.from != null && S.from > etDay(Date.now()));
    var open = !!S && !soon && (S.to == null || S.to >= etDay(Date.now()));
    if (S && ctx.live) S.items.forEach(function (it) { var L = ctx.live.items[it.id]; if (L) { it.price = L.price; it.stock = L.stock; it.left = L.left; } });   /* live price and stock from the order server */
    var sealed = !S || !S.items.length;

    var intro = h('div', 'clintro');
    add(intro, h('p', null, 'Each season brings a new set of limited collectibles from the shop. Buy them with Gil' + (ctx.buy ? ' right here' : '') + ' and they stay in your case for good.'));
    box.appendChild(intro);

    /* the Display Case: three favorites under spotlights; the whole cabinet opens the full case */
    var sec = h('section', 'msec clsec');
    var top = h('div', 'mh clcabtop');
    add(top, h('h3', null, 'Display Case'));   /* the cabinet itself opens the full case; the old "Open case ›" button made way for "Choose" (Andrew 2026-12-17 09:16) */
    /* the case is a window cut into the page: a rounded brass bezel, recessed glass, the lit cabinet behind it */
    var shown = favPieces(ctx, own), cab = vitrine(ctx, shown, 'Display Case, ' + own.length + ' collected. Open your full Collectible Case');
    var foot = h('div', 'clcabfoot', own.length ? own.length + ' collected' : 'Empty for now: your first collectible can be on display in Season 01');
    if (ctx.visit) {   /* top right: visit other viewers' Display Cases, and make yours private (Andrew 2026-12-18 11:18) */
      var vb = h('button', 'clvisit'); vb.type = 'button'; vb.setAttribute('aria-label', 'Visit other Display Cases');
      add(vb, h('i', 'clvsi'), h('span', null, 'Visit'));
      vb.addEventListener('click', function () { VIEW = 'visit'; VQ = ''; ctx.redraw(); }); top.appendChild(vb);
    }
    if (ctx.saveFavs && own.length) {   /* top right, where "Open case ›" was: choose the 3 pieces on display */
      var chs = h('button', 'clopen', 'Choose favorites ›'); chs.type = 'button'; chs.setAttribute('aria-label', 'Choose the 3 collectibles in your Display Case');
      chs.addEventListener('click', function () { PICK = shown.map(function (x) { return x.id; }); PMSG = ''; VIEW = 'pick'; ctx.redraw(); }); top.appendChild(chs);
    }
    add(sec, top, cab, foot);
    box.appendChild(sec);

    /* the seasonal shop */
    var shop = h('section', 'msec clsec');
    var hd = h('div', 'mh'); add(hd, h('h3', null, 'Seasonal Shop'), h('span', null, soon ? 'Coming soon' : open ? 'Open now' : 'Closed')); shop.appendChild(hd);
    if (S) {
      var ban = h('div', 'clban');
      var bl = h('div', 'clbanl');
      add(bl, h('b', null, S.n + (S.theme ? ': ' + S.theme : '')), h('span', null, S.theme ? seasonDates(S) : 'Theme reveal soon · ' + seasonDates(S)));
      var br = h('div', 'clbanr'); add(br, h('b', null, opensLine(S)), h('span', null, 'Prices in ' + DATA.currency));
      add(ban, bl, br); shop.appendChild(ban);
      var grid = h('div', 'clgrid');
      if (sealed) {
        var tags = ['Limited', '', 'Very rare', '', 'Limited', ''];
        for (var k = 0; k < S.teasers; k++) {
          var c = h('div', 'clcard sealed');
          var art = h('div', 'clcart'); art.appendChild(h('span', 'clseal', '?'));
          if (tags[k % tags.length]) art.appendChild(h('span', 'cltag', tags[k % tags.length]));
          var pr = h('div', 'clprice'); add(pr, coin(ctx), h('b', 'blur', '?,???'), h('small', null, DATA.currency));
          var st = h('div', 'clstock'); add(st, h('span', null, 'Stock'), h('b', null, tags[k % tags.length] ? 'Few made' : 'To be revealed'));
          var bar = h('div', 'clbar'); bar.appendChild(h('i'));
          add(c, art, h('div', 'clcn', 'Sealed'), pr, st, bar);
          grid.appendChild(c);
        }
      } else {
        S.items.forEach(function (it) {
          var c = h('div', 'clcard');
          var art = h('div', 'clcart'); if (it.img) { var im = h('img'); im.src = ctx.site + it.img; im.alt = ''; im.loading = 'lazy'; art.appendChild(im); }
          if (it.tag) art.appendChild(h('span', 'cltag', it.tag));
          /* prices and stock stay hidden until they're published (no price in the data yet) */
          /* a special piece (Andrew 2026-12-19): shown in the season but never sold in the shop */
          if (it.special) {
            var sp = h('div', 'clprice'); add(sp, h('b', 'spec', 'Not for sale'));
            var ss = h('div', 'clstock'); add(ss, h('span', null, 'Stock'), h('b', null, it.note || (it.stock != null ? fmt(it.stock) + ' of ' + fmt(it.stock) : 'Special')));
            add(c, art, h('div', 'clcn', it.n), it.g ? h('div', 'clcg', it.g) : null, sp, ss, own.indexOf(it.id) >= 0 ? h('div', 'clown', 'In your case') : null);
            c.className += ' special'; grid.appendChild(c); return;
          }
          if (it.price == null) {
            var hp = h('div', 'clprice'); add(hp, coin(ctx), h('b', 'blur', '?,???'), h('small', null, DATA.currency));
            var hs = h('div', 'clstock'); add(hs, h('span', null, 'Stock'), h('b', null, S.from != null ? 'Revealed ' + dayText(S.from) : 'To be revealed'));
            add(c, art, h('div', 'clcn', it.n), it.g ? h('div', 'clcg', it.g) : null, hp, hs);
            grid.appendChild(c); return;
          }
          var pr = h('div', 'clprice'); add(pr, coin(ctx), h('b', null, fmt(it.price)), h('small', null, DATA.currency));
          var st = h('div', 'clstock'), out = it.left === 0;
          add(st, h('span', null, 'Stock'), h('b', out ? 'out' : '', it.stock == null ? 'Unlimited' : out ? 'Sold out' : fmt(it.left != null ? it.left : it.stock) + ' of ' + fmt(it.stock) + ' left'));
          var bar = h('div', 'clbar'); var fill = h('i'); if (it.stock) fill.style.width = Math.round(100 * (it.left != null ? it.left : it.stock) / it.stock) + '%'; bar.appendChild(fill);
          var mine = own.indexOf(it.id) >= 0, buy = null;
          if (mine) buy = h('div', 'clown', 'In your case');
          else if (ctx.buy && open && !out) {
            var busy = ctx.busy(it.id); buy = h('button', 'shopbuy clbuy', busy ? 'Buying…' : 'Buy'); buy.type = 'button'; buy.disabled = busy || !!ctx.paused;   /* Mog_B0T not running (2026-12-17) */
            buy.setAttribute('aria-label', 'Buy the ' + it.n + ' for ' + fmt(it.price) + ' ' + DATA.currency);
            buy.addEventListener('click', function () { ctx.buy(it.id); });
          }
          add(c, art, h('div', 'clcn', it.n), it.g ? h('div', 'clcg', it.g) : null, pr, st, it.stock ? bar : null, buy, ctx.ord ? ctx.ord(it.id) : null);
          grid.appendChild(c);
        });
      }
      if (ctx.buy && open && ctx.paused) { var pz = h('p', 'shopdown', 'Purchases are paused: Mog_B0T, the bot that keeps everyone’s nuts, isn’t running right now. Check back in a bit.'); pz.setAttribute('role', 'status'); shop.appendChild(pz); }
      shop.appendChild(grid);
    } else shop.appendChild(h('p', 'clnote', 'The shop opens soon. Check back here for the first season.'));
    box.appendChild(shop);

    var how = h('section', 'msec clsec');
    var hh = h('div', 'mh'); add(hh, h('h3', null, 'How it works')); how.appendChild(hh);
    var ul = h('ul', 'clhow');
    [['Shop each season', 'A new themed set arrives every season and leaves when it ends. It never comes back.'],
     ['Some are very limited', 'Pieces with small stock sell out for good. Once they’re gone, they’re gone.'],
     ['Yours to keep', 'Everything you buy lives in your Collectible Case. Pick up to 3 favorites for your Display Case.']]
      .forEach(function (x) { var li = h('li'); add(li, h('b', null, x[0]), h('span', null, x[1])); ul.appendChild(li); });
    how.appendChild(ul); box.appendChild(how);

    var toCase = function () { VIEW = 'case'; SHELF = ''; ctx.redraw(); };
    cab.addEventListener("click", toCase);
  }

  /* ---------- the full Collectible Case ----------
     One season at a time (Andrew 2026-12-31 13:35): the brass plaque is a drop-down. It opens on the newest season; older seasons and the
     Questibles are in the menu. */
  function shelfDrop(sec, cur, opts, onPick) {
    var row = h('div', 'clplaq first'), b = h('button', 'clplate cldd'); b.type = 'button';
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Showing ' + cur.n + '. Pick a season or Questibles');
    add(b, h('b', null, cur.n), cur.sub ? h('span', null, cur.sub) : null, h('i', 'clcaret')); row.appendChild(b);
    var m = null;
    function off(e) { if (m && !(e && (m.contains(e.target) || b.contains(e.target)))) shut(); }
    function shut() { if (!m) return; m.remove(); m = null; b.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', off, true); }
    b.addEventListener('click', function () {
      if (m) { shut(); return; }
      m = h('div', 'mdmenu clddm'); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Seasons and Questibles');
      opts.forEach(function (o) {
        var on = o.id === cur.id, it = h('button', 'mdopt' + (on ? ' sel' : '')); it.type = 'button'; it.setAttribute('role', 'menuitemradio'); it.setAttribute('aria-checked', on ? 'true' : 'false');
        add(it, h('i', 'mdchk'), add(h('span', 'mdn'), h('b', null, o.n), o.sub ? h('small', null, o.sub) : null), o.c ? h('span', 'mdx', o.c + ' collected') : null);
        it.addEventListener('click', function () { shut(); onPick(o.id); var nb = document.querySelector('.cldd'); if (nb) nb.focus({ preventScroll: true }); });
        m.appendChild(it);
      });
      m.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); shut(); b.focus(); return; }   /* closes the menu, not the profile */
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
        var its = [].slice.call(m.querySelectorAll('.mdopt')), i = its.indexOf(document.activeElement); its[(i + (e.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length].focus();
      });
      sec.appendChild(m); b.setAttribute('aria-expanded', 'true');
      var br = b.getBoundingClientRect(), sr = sec.getBoundingClientRect(); m.style.top = ((br.bottom - sr.top) / (sr.width / sec.offsetWidth || 1) + 6) + 'px';   /* the card is zoomed on big screens (me.css) */
      (m.querySelector('.sel') || m.firstChild).focus({ preventScroll: true }); document.addEventListener('click', off, true);
    });
    return row;
  }
  function drawCase(box, ctx, who) {   /* who: another viewer's case entry (visits), else your own */
    var own = who ? who.o : (ctx.p && ctx.p.cl && Array.isArray(ctx.p.cl.own)) ? ctx.p.cl.own : [];
    var bar = h('div', 'clcbar');
    var back = h('button', 'clback', who ? '‹ ' + who.n + '’s Display Case' : '‹ Collectibles'); back.type = 'button';
    back.addEventListener('click', function () { VIEW = who ? 'other' : 'home'; ctx.redraw(); });
    add(bar, back, h('span', null, own.length + ' collected'));
    box.appendChild(bar);
    var sec = h('section', 'msec clsec clcwrap');
    var hd = h('div', 'mh'); add(hd, h('h3', null, who ? who.n + '’s Collectible Case' : 'Collectible Case'), who ? null : h('span', null, 'every piece you own, season by season')); sec.appendChild(hd);

    /* the same kind of window as the Display Case: the brass plaque, then shelves of three lit pedestals
       (me/img/case_shelf3_*.jpg; 3 across and 4 rows, Andrew 2026-12-31 13:38). PED = pedestal centres (x %), TOP = their top (y %). */
    var PED = [17.9, 50, 82.1], TOP = 79.5;
    var win = h('div', 'clwin');
    function shelf(pieces) {
      var row = h('div', 'clshelfimg');
      for (var k = 0; k < 3; k++) {
        var spot = h('div', 'clspot');
        spot.style.left = PED[k] + '%'; spot.style.bottom = (100 - TOP) + '%';
        var it = pieces[k];
        if (it && it.img && own.indexOf(it.id) >= 0) { var im = h('img'); im.src = ctx.site + it.img; im.alt = it.n || ''; im.title = it.n || ''; spot.appendChild(im); }
        row.appendChild(spot);
      }
      return row;
    }
    var has = function (x) { return own.indexOf(x.id) >= 0; }, all = seasons(), qs = DATA.quest.filter(has);
    var opts = all.map(function (s) { return { id: s.id, n: s.n, sub: s.theme || seasonDates(s), c: s.items.filter(has).length, s: s }; });
    opts.push({ id: 'quest', n: 'Questibles', sub: 'earned from quests', c: qs.length });
    var cur = opts.filter(function (o) { return o.id === SHELF; })[0] || opts[0], S = cur.s, i;
    win.appendChild(shelfDrop(sec, cur, opts, function (id) { SHELF = id; ctx.redraw(); }));
    if (S) {
      /* shop pieces fill the season's shelves; special pieces get a shelf only in a case that holds one */
      var reg = S.items.filter(function (x) { return !x.special; }), spc = S.items.filter(function (x) { return x.special && has(x); });
      for (i = 0; i < Math.max(12, reg.length); i += 3) win.appendChild(shelf(reg.slice(i, i + 3)));
      for (i = 0; i < spc.length; i += 3) win.appendChild(shelf(spc.length === 1 ? [null, spc[0]] : spc.slice(i, i + 3)));
    } else for (i = 0; i < Math.max(12, qs.length); i += 3) win.appendChild(shelf(qs.slice(i, i + 3)));   /* the same four shelves, filled from the first spot */
    add(win, add(h('i', 'clpane'), h('i', 'clglare')), h('i', 'clframe9'), h('i', 'clacc top'), h('i', 'clacc bot'));
    sec.appendChild(win);
    var early = S && S === DATA.season && S.from != null && S.from > etDay(Date.now());
    sec.appendChild(h('p', 'clnote', !S ? (qs.length ? '' : who ? who.n + ' hasn’t earned any Questibles yet.' : 'No Questibles yet. You earn them from special quests on stream, and they’re never sold in the shop.')
      : own.length || who ? '' : 'Your case is empty for now. ' + (early ? 'The first collectibles go on sale when ' + S.n + ' opens on ' + dayText(S.from, true) + '.' : 'Collectibles from ' + S.n + ' show up here.')));
    box.appendChild(sec);
  }

  /* ---------- favorites: the 3 pieces on the Display Case (Andrew 2026-12-17) ---------- */
  function pieceById(id) { return !DATA ? null : seasons().reduce(function (l, s) { return l.concat(s.items); }, DATA.quest).filter(function (x) { return x.id === id; })[0] || null; }
  function favPieces(ctx, own, favs) {     // their picks they still own, topped up with their other pieces
    var fav = (favs || ctx.favs || []).filter(function (id) { return own.indexOf(id) >= 0; });
    own.forEach(function (id) { if (fav.length < 3 && fav.indexOf(id) < 0) fav.push(id); });
    return fav.slice(0, 3).map(pieceById).filter(function (x) { return x; });
  }
  /* the vitrine is a rendered photo (me/img/display_case_*.jpg); each favorite stands on a pedestal top.
     SPOTS = pedestal top centre (x) and top edge (y), in % of the image, measured from the render. */
  function vitrine(ctx, shown, label) {
    var cab = h('button', 'clcab'); cab.type = 'button'; cab.setAttribute('aria-label', label);
    var SPOTS = [[23.3, 79.3], [50, 72.8], [76.6, 79.3]], ORDER = [1, 0, 2];   /* first favorite on the tall centre pedestal */
    for (var i = 0; i < 3; i++) {
      var spot = h('div', 'clspot' + (i === 1 ? ' mid' : '')), pc = shown[ORDER.indexOf(i)];
      spot.style.left = SPOTS[i][0] + '%'; spot.style.bottom = (100 - SPOTS[i][1]) + '%';
      if (pc && pc.img) { var pim = h('img'); pim.src = ctx.site + pc.img; pim.alt = pc.n || ''; pim.title = pc.n || ''; spot.appendChild(pim); }
      cab.appendChild(spot);
    }
    add(cab, add(h('i', 'clpane'), h('i', 'clglare')), h('i', 'clframe'));
    return cab;
  }

  /* ---------- visiting other viewers' Display Cases (Andrew 2026-12-18 11:18) ----------
     data/profiles/cases.json, from the Quest Engine with the profiles (about every 20 minutes): every collector who owns a piece and
     hasn't made their case private: { t, c: [ { l: login, n: display name, f: [favorites], o: [pieces] } ] }. Public by default. */
  var CASES = null, CASESAT = 0, CLOAD = false, VQ = '', WHO = null, PRIVMSG = '', PRIVBUSY = false;
  function loadCases(site, done) {
    if (CLOAD || (CASES && Date.now() - CASESAT < 300000)) return; CLOAD = true;
    fetch(site + 'data/profiles/cases.json', { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var l = [];
        if (j && Array.isArray(j.c)) j.c.slice(0, 2000).forEach(function (x) {
          if (!x || !/^[a-z0-9_]{1,25}$/.test(String(x.l))) return;
          var ok = function (a, n) { return Array.isArray(a) ? a.slice(0, n).map(String).filter(function (id) { return /^[a-z0-9_]{1,30}$/.test(id); }) : []; };
          var o = ok(x.o, 300); if (!o.length) return;
          l.push({ l: x.l, n: str(x.n, 40) || x.l, f: ok(x.f, 3), o: o });
        });
        l.sort(function (a, b) { return b.o.length - a.o.length || a.n.toLowerCase().localeCompare(b.n.toLowerCase()); });
        CASES = l;
      }).catch(function () { if (!CASES) CASES = []; }).then(function () { CASESAT = Date.now(); CLOAD = false; done(); });
  }
  function drawVisit(box, ctx) {
    var bar = h('div', 'clcbar'), back = h('button', 'clback', '‹ Collectibles'); back.type = 'button';
    back.addEventListener('click', function () { VIEW = 'home'; ctx.redraw(); });
    add(bar, back); box.appendChild(bar);
    var sec = h('section', 'msec clsec'), hd = h('div', 'mh'); add(hd, h('h3', null, 'Visit a Display Case')); sec.appendChild(hd);
    /* yours: public (default) or private */
    var pv = h('div', 'clpriv' + (ctx.priv ? ' on' : ''));
    add(pv, add(h('div', 'clprivt'), h('b', null, ctx.priv ? 'Your Display Case is private' : 'Your Display Case is public'),
      h('span', null, ctx.priv ? 'No one else can find or visit it.' : 'Anyone on the Dashboard can find and visit it.')));
    if (ctx.setPriv) {
      var sw = h('button', 'clsw' + (ctx.priv ? ' on' : '')); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', ctx.priv ? 'true' : 'false');
      sw.setAttribute('aria-label', 'Make my Display Case private'); add(sw, h('i'), h('span', null, 'Private')); sw.disabled = PRIVBUSY;
      sw.addEventListener('click', function () {
        PRIVBUSY = true; PRIVMSG = ''; ctx.redraw();
        ctx.setPriv(!ctx.priv).then(function () { PRIVBUSY = false; PRIVMSG = 'Saved. It can take up to 20 minutes to show for everyone else.'; ctx.redraw(); },
          function () { PRIVBUSY = false; PRIVMSG = 'Couldn’t save that. Try again in a minute.'; ctx.redraw(); });
      });
      pv.appendChild(sw);
    }
    sec.appendChild(pv);
    if (PRIVMSG) { var pm = h('p', 'ordmsg' + (/Couldn/.test(PRIVMSG) ? ' bad' : ''), PRIVMSG); pm.setAttribute('role', 'status'); sec.appendChild(pm); }
    /* the search */
    var sr = h('label', 'shopsrch clvsrch' + (VQ ? ' has' : '')), si = h('input', 'shopsi'); si.type = 'search'; si.placeholder = 'Search viewers'; si.value = VQ;
    si.setAttribute('aria-label', 'Search for a viewer'); si.setAttribute('enterkeyhint', 'search'); si.autocomplete = 'off'; si.spellcheck = false;
    add(sr, h('i', 'msicon'), si); sec.appendChild(sr);
    var list = h('div', 'clvlist'); list.setAttribute('role', 'list'); sec.appendChild(list);
    function fill() {
      list.textContent = '';
      if (!CASES) { list.appendChild(h('p', 'clnote', 'Loading Display Cases…')); return; }
      var q = VQ.trim().toLowerCase(), hits = CASES.filter(function (x) { return !q || x.n.toLowerCase().indexOf(q) >= 0 || x.l.indexOf(q) >= 0; });
      if (!CASES.length) {
        var S = DATA.season, early = S && S.from != null && S.from > etDay(Date.now());
        list.appendChild(h('p', 'clnote', early ? 'No Display Cases to visit yet. Everyone’s first pieces arrive when ' + S.n + ' opens on ' + dayText(S.from, true) + '.' : 'No public Display Cases yet. Once viewers collect pieces, their cases show up here.'));
        return;
      }
      if (!hits.length) { list.appendChild(h('p', 'clnote', 'No public Display Case for “' + VQ.trim() + '”.')); return; }
      hits.slice(0, 60).forEach(function (x) {
        var r = h('button', 'clvrow'); r.type = 'button'; r.setAttribute('role', 'listitem');
        var th = h('span', 'clvth'); favPieces(ctx, x.o, x.f).forEach(function (pc) { if (pc.img) { var im = h('img'); im.src = ctx.site + pc.img; im.alt = ''; im.loading = 'lazy'; th.appendChild(im); } });
        add(r, h('b', null, x.n), th, h('span', 'clvn', x.o.length + ' collected'), h('i', 'clvgo', '›'));
        r.setAttribute('aria-label', x.n + '’s Display Case, ' + x.o.length + ' collected');
        r.addEventListener('click', function () { WHO = x; VIEW = 'other'; ctx.redraw(); });
        list.appendChild(r);
      });
      if (hits.length > 60) list.appendChild(h('p', 'clnote', 'Showing 60 of ' + hits.length + '. Search to narrow it down.'));
    }
    si.addEventListener('input', function () { VQ = si.value; sr.classList.toggle('has', !!VQ); fill(); });
    fill();
    sec.appendChild(h('p', 'clnote', 'Private cases never show here. The list updates about every 20 minutes.'));
    box.appendChild(sec);
    loadCases(ctx.site, function () { if (VIEW === 'visit') fill(); });
  }
  function drawOther(box, ctx) {
    var x = WHO; if (!x) { VIEW = 'visit'; drawVisit(box, ctx); return; }
    var bar = h('div', 'clcbar'), back = h('button', 'clback', '‹ Visit'); back.type = 'button';
    back.addEventListener('click', function () { VIEW = 'visit'; ctx.redraw(); });
    add(bar, back, h('span', null, x.o.length + ' collected')); box.appendChild(bar);
    var sec = h('section', 'msec clsec'), top = h('div', 'mh clcabtop'); add(top, h('h3', null, x.n + '’s Display Case'));
    var cab = vitrine(ctx, favPieces(ctx, x.o, x.f), x.n + '’s Display Case, ' + x.o.length + ' collected. Open their full Collectible Case');
    cab.addEventListener('click', function () { VIEW = 'othercase'; SHELF = ''; ctx.redraw(); });
    var names = favPieces(ctx, x.o, x.f).map(function (pc) { return pc.n; }).filter(function (n) { return n; });
    add(sec, top, cab, h('div', 'clcabfoot', names.length ? 'On display: ' + names.join(', ') : x.o.length + ' collected'));
    box.appendChild(sec);
  }

  function drawPick(box, ctx) {
    var own = (ctx.p && ctx.p.cl && Array.isArray(ctx.p.cl.own)) ? ctx.p.cl.own : [];
    PICK = PICK.filter(function (id) { return own.indexOf(id) >= 0; });
    var bar = h('div', 'clcbar'), back = h('button', 'clback', '‹ Collectibles'); back.type = 'button';
    back.addEventListener('click', function () { VIEW = 'home'; ctx.redraw(); });
    add(bar, back, h('span', null, PICK.length + ' of 3 picked')); box.appendChild(bar);
    var sec = h('section', 'msec clsec'), hd = h('div', 'mh'); add(hd, h('h3', null, 'Choose favorites')); sec.appendChild(hd);
    sec.appendChild(h('p', 'shopnote', 'Pick up to 3 pieces for your Display Case. The first one stands in the middle. Tap a piece again to take it out.'));
    if (PMSG) { var pm = h('p', 'ordmsg bad', PMSG); pm.setAttribute('role', 'status'); sec.appendChild(pm); }
    var grid = h('div', 'picklist clpicks');
    own.forEach(function (id) {
      var it = pieceById(id); if (!it) return;
      var at = PICK.indexOf(id), b = h('button', 'pk' + (at >= 0 ? ' on' : '')); b.type = 'button';
      b.setAttribute('aria-pressed', at >= 0 ? 'true' : 'false'); b.setAttribute('aria-label', it.n + (at >= 0 ? ', pick ' + (at + 1) : ''));
      if (it.img) { var im = h('img', 'pki'); im.src = ctx.site + it.img; im.alt = ''; b.appendChild(im); }
      add(b, h('b', null, it.n), at >= 0 ? h('span', 'pkn', String(at + 1)) : null);
      b.addEventListener('click', function () {
        PMSG = ''; if (at >= 0) PICK.splice(at, 1); else if (PICK.length >= 3) PMSG = 'The case holds 3. Take one out first.'; else PICK.push(id);
        ctx.redraw();
      });
      grid.appendChild(b);
    });
    var acts = h('div', 'pickacts'), save = h('button', 'shopbuy', 'Save my Display Case'); save.type = 'button';
    save.addEventListener('click', function () {
      save.disabled = true;
      ctx.saveFavs(PICK.slice(0, 3)).then(function () { VIEW = 'home'; ctx.redraw(); }, function () { PMSG = 'Couldn’t save that. Try again in a minute.'; ctx.redraw(); });
    });
    acts.appendChild(save);
    add(sec, acts, grid); box.appendChild(sec);
  }

  window.DroogleCollect = {
    draw: function (box, ctx) {
      if (!DATA) { box.appendChild(h('p', 'clnote', 'Loading collectibles…')); load(ctx.site, ctx.redraw); return; }
      if (VIEW === 'case') drawCase(box, ctx); else if (VIEW === 'pick' && ctx.saveFavs) drawPick(box, ctx);
      else if (VIEW === 'visit' && ctx.visit) drawVisit(box, ctx); else if (VIEW === 'other' && ctx.visit) drawOther(box, ctx);
      else if (VIEW === 'othercase' && ctx.visit && WHO) drawCase(box, ctx, WHO); else drawHome(box, ctx);
    },
    home: function () { VIEW = 'home'; },
    soon: function (site, done) {   /* the tab's "Soon" badge: until the season opens (loads the data once) */
      if (!DATA) { load(site, done); return true; }
      var S = DATA.season, t = etDay(Date.now());
      return !S || !S.items.length || (S.from != null && S.from > t) || (S.to != null && S.to < t);
    }
  };
})();
