/* Collectibles tab of the Dashboard profile (Andrew 2026-12-14 11:50): a trophy case for seasonal collectibles plus the
   seasonal shop. First build is the "coming soon" foundation: the Display Case (3 favorite pedestals) opens the full
   Collectible Case (one glass shelf per season), and the shop shows the season, its dates and sealed teaser cards with
   price and stock rows. Everything comes from ext/collectibles.json:
     { currency, season: { id, n, theme, from, to, teasers, items: [ { id, n, img, price, stock, left, tag } ] } }
   and, later, the viewer's own pieces from their profile ("cl": { own: [ids], fav: [ids] }). Text is placed with
   textContent only. */
(function () {
  'use strict';
  var TZ = 'America/New_York', DATA = null, LOADING = false, VIEW = 'home';
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function num(x) { var n = +x; return isFinite(n) ? n : 0; }
  function fmt(n) { return Math.round(num(n)).toLocaleString('en-US'); }
  function str(x, max) { return typeof x === 'string' ? x.slice(0, max || 80) : ''; }
  var dparts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function etDay(ms) { var o = {}; dparts.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = +p.value; }); return Math.floor(Date.UTC(o.year, o.month - 1, o.day) / 864e5); }
  function isoDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; }
  function dayText(d, yr) { return new Date(d * 864e5).toLocaleDateString('en-US', yr ? { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' } : { timeZone: 'UTC', month: 'short', day: 'numeric' }); }

  function clean(r) {
    var o = { currency: str(r && r.currency, 12) || 'Gil', season: null };
    var s = r && r.season;
    if (s && typeof s === 'object') {
      o.season = { id: str(s.id, 20), n: str(s.n, 40) || 'Season', theme: str(s.theme, 60), from: isoDay(s.from), to: isoDay(s.to), teasers: Math.max(3, Math.min(12, num(s.teasers) || 6)), items: [] };
      if (Array.isArray(s.items)) s.items.slice(0, 40).forEach(function (it) {
        if (!it || typeof it !== 'object' || !/^[a-z0-9_]{1,30}$/.test(String(it.id))) return;
        o.season.items.push({ id: it.id, n: str(it.n, 50), g: str(it.g, 50), img: /^[a-z0-9_\-\/]+\.(png|webp|jpg)$/i.test(String(it.img || '')) ? it.img : '', price: it.price == null ? null : num(it.price),
          stock: it.stock == null ? null : Math.max(0, num(it.stock)), left: it.left == null ? null : Math.max(0, num(it.left)), tag: str(it.tag, 24) });
      });
    }
    return o;
  }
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
    var sealed = !S || !S.items.length;

    var intro = h('div', 'clintro');
    add(intro, h('p', null, 'Each season brings a new set of limited collectibles from the shop. Buy them on stream and they stay in your case for good.'));
    box.appendChild(intro);

    /* the Display Case: three favorites under spotlights; the whole cabinet opens the full case */
    var sec = h('section', 'msec clsec');
    var top = h('div', 'mh clcabtop');
    var openBtn = h('button', 'clopen', 'Open case ›'); openBtn.type = 'button';
    add(top, h('h3', null, 'Display Case'), openBtn);
    /* the case is a window cut into the page: a rounded brass bezel, recessed glass, the lit cabinet behind it */
    var cab = h('button', 'clcab'); cab.type = 'button';
    cab.setAttribute('aria-label', 'Display Case, ' + own.length + ' collected. Open your full Collectible Case');
    /* the vitrine is a rendered photo (me/img/display_case_*.jpg); each favorite stands on a pedestal top.
       SPOTS = pedestal top centre (x) and top edge (y), in % of the image, measured from the render. */
    var vit = cab;
    var SPOTS = [[23.3, 79.3], [50, 72.8], [76.6, 79.3]];
    for (var i = 0; i < 3; i++) {
      var spot = h('div', 'clspot' + (i === 1 ? ' mid' : ''));
      spot.style.left = SPOTS[i][0] + '%'; spot.style.bottom = (100 - SPOTS[i][1]) + '%';
      vit.appendChild(spot);
    }
    add(vit, add(h('i', 'clpane'), h('i', 'clglare')), h('i', 'clframe'));
    add(sec, top, cab, h('div', 'clcabfoot', own.length ? own.length + ' collected' : 'Empty for now: your first collectible can be on display in Season 1'));
    box.appendChild(sec);

    /* the seasonal shop */
    var shop = h('section', 'msec clsec');
    var hd = h('div', 'mh'); add(hd, h('h3', null, 'Seasonal Shop'), h('span', null, soon ? 'Coming soon' : 'Open now')); shop.appendChild(hd);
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
          add(c, art, h('div', 'clcn', it.n), it.g ? h('div', 'clcg', it.g) : null, pr, st, it.stock ? bar : null);
          grid.appendChild(c);
        });
      }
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

    var toCase = function () { VIEW = 'case'; ctx.redraw(); };
    cab.addEventListener('click', toCase); openBtn.addEventListener('click', toCase);
  }

  /* ---------- the full Collectible Case: one shelf per season ---------- */
  function drawCase(box, ctx) {
    var S = DATA.season, own = (ctx.p && ctx.p.cl && Array.isArray(ctx.p.cl.own)) ? ctx.p.cl.own : [];
    var bar = h('div', 'clcbar');
    var back = h('button', 'clback', '‹ Collectibles'); back.type = 'button';
    back.addEventListener('click', function () { VIEW = 'home'; ctx.redraw(); });
    add(bar, back, h('span', null, own.length + ' collected'));
    box.appendChild(bar);
    var sec = h('section', 'msec clsec clcwrap');
    var hd = h('div', 'mh'); add(hd, h('h3', null, 'Collectible Case'), h('span', null, 'every piece you own, season by season')); sec.appendChild(hd);

    /* the same kind of window as the Display Case, as tall as it needs: a brass plaque per season,
       then shelves of four lit pedestals (me/img/case_shelf_*.jpg). SHELF = pedestal centres (x %), top (y %). */
    var SHELF = [13.4, 37.5, 62.5, 86.6], TOP = 79.5;
    var win = h('div', 'clwin');
    function plaque(title, sub, cls) {
      var row = h('div', 'clplaq' + (cls ? ' ' + cls : ''));
      add(row, add(h('div', 'clplate'), h('b', null, title), sub ? h('span', null, sub) : null));
      return row;
    }
    function shelf(pieces, off) {
      var row = h('div', 'clshelfimg' + (off ? ' off' : ''));
      for (var k = 0; k < 4; k++) {
        var spot = h('div', 'clspot');
        spot.style.left = SHELF[k] + '%'; spot.style.bottom = (100 - TOP) + '%';
        var it = pieces[k];
        if (it && it.img && own.indexOf(it.id) >= 0) { var im = h('img'); im.src = ctx.site + it.img; im.alt = it.n || ''; im.title = it.n || ''; spot.appendChild(im); }
        row.appendChild(spot);
      }
      return row;
    }
    if (S) {
      win.appendChild(plaque(S.n, S.theme || seasonDates(S), 'first'));
      var n = S.items.length || 12;
      for (var i = 0; i < n; i += 4) win.appendChild(shelf(S.items.slice(i, i + 4), false));
    }
    win.appendChild(plaque('Future seasons', 'a new shelf every season', 'future' + (S ? '' : ' first')));
    win.appendChild(shelf([], true));
    add(win, add(h('i', 'clpane'), h('i', 'clglare')), h('i', 'clframe9'), h('i', 'clacc top'), h('i', 'clacc bot'));
    sec.appendChild(win);
    sec.appendChild(h('p', 'clnote', own.length ? '' : 'Your case is empty for now. The first collectibles go on sale when ' + (S ? S.n + ' opens' + (S.from != null ? ' on ' + dayText(S.from, true) : '') : 'the first season opens') + '.'));
    box.appendChild(sec);
  }

  window.DroogleCollect = {
    draw: function (box, ctx) {
      if (!DATA) { box.appendChild(h('p', 'clnote', 'Loading collectibles…')); load(ctx.site, ctx.redraw); return; }
      if (VIEW === 'case') drawCase(box, ctx); else drawHome(box, ctx);
    },
    home: function () { VIEW = 'home'; }
  };
})();
