/* Chocobo Ranch (Andrew 2026-12-13): every viewer's stable, the ranch leaderboards, a stable finder and the ranch news,
   at the top of the Chocobos tab. Data: data/ranch.json, published by the Quest Engine from SAMMI's Chocobos.ini and the
   chocobo lines in chat (catches, births, race wins, duels, gifts). Breeding stays a mystery: results only, never recipes.
   ranch.json: { t, owners:[{n, b:[[slot,color,sex,class,wins,name,speed,primary]], s:[caught,bred,raceWins,duelWins,duelLosses,giftsGiven,giftsGot]}],
                 tot:[catches,births,raceWins,duels,gifts], news:[[time,type,...]] } */
(function () {
  'use strict';
  var DATA = 'data/ranch.json';   /* copied from the quest-data branch by the publish workflow */
  var IMG = 'me/img/choco_';
  var COLORS = ['Yellow', 'Blue', 'Green', 'Black', 'Gold'];
  var COL = { Yellow: '#ffd23f', Blue: '#5ec8ff', Green: '#7ee05a', Black: '#a39bd6', Gold: '#ffb52e' };
  var CLASSES = ['Weak', 'Good', 'Great', 'Wonderful'];
  var CAP = { Weak: 150, Good: 190, Great: 230, Wonderful: 255 };
  var TABS = [['mine', 'My Stable'], ['board', 'Ranch Board'], ['find', 'Find a Stable'], ['news', 'Ranch News']];
  var root, D = null, state = { tab: 'board', who: null, open: null, q: '', sort: 'wins' };

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function fmt(n) { return (+n || 0).toLocaleString('en-US'); }
  function key(n) { return String(n || '').toLowerCase(); }
  function birdName(b) { return b.name && b.name !== 'Unnamed' ? b.name : 'Unnamed'; }
  function sprite(color, cls) { var im = h('img', cls || 'rsp'); im.src = IMG + (COL[color] ? color : 'Yellow').toLowerCase() + '.png'; im.alt = color + ' chocobo'; im.loading = 'lazy'; return im; }
  // card chocobos use the 4-frame walk sheet; frame 1 shows at rest and they walk on hover
  function walker(color) {
    var c = (COL[color] ? color : 'Yellow').toLowerCase(), w = h('span', 'rwalk'), im = h('img');
    im.src = IMG + c + '_walk.png'; im.alt = color + ' chocobo'; im.loading = 'lazy'; w.appendChild(im); return w;
  }
  function whoNow() {
    try { if (!localStorage.getItem('dgTwTok')) return null; var w = JSON.parse(localStorage.getItem('dgTwWho') || 'null'); return w && w.login ? w : null; } catch (e) { return null; }
  }

  /* ---------- data ---------- */
  function prep(d) {
    var owners = (d.owners || []).map(function (o) {
      var birds = (o.b || []).map(function (x) {
        return { slot: +x[0], color: COL[x[1]] ? x[1] : 'Yellow', sex: x[2] || '', cls: CAP[x[3]] ? x[3] : 'Weak', wins: +x[4] || 0, name: String(x[5] || ''), speed: Math.min(255, +x[6] || 0), primary: !!x[7] };
      }).sort(function (a, b) { return a.slot - b.slot; });
      var s = o.s || [];
      var top = birds.reduce(function (m, b) { return b.speed > m ? b.speed : m; }, 0);
      return { n: String(o.n || ''), k: key(o.n), birds: birds, top: top, wins: birds.reduce(function (t, b) { return t + b.wins; }, 0),
        caught: +s[0] || 0, bred: +s[1] || 0, races: +s[2] || 0, dw: +s[3] || 0, dl: +s[4] || 0, gave: +s[5] || 0, got: +s[6] || 0 };
    });
    var all = []; owners.forEach(function (o) { o.birds.forEach(function (b) { b.owner = o; all.push(b); }); });
    var byKey = {}; owners.forEach(function (o) { byKey[o.k] = o; });
    return { t: d.t, owners: owners, birds: all, byKey: byKey, tot: d.tot || [0, 0, 0, 0, 0], news: (d.news || []).slice().reverse() };
  }

  /* ---------- shared pieces ---------- */
  function ownerLink(name) {
    var o = D.byKey[key(name)], a = h('button', 'rlink', name); a.type = 'button';
    if (o) a.addEventListener('click', function () { openOwner(o); }); else a.disabled = true;
    return a;
  }
  function openOwner(o) { state.tab = 'find'; state.open = o.k; state.q = ''; render(); var c = root.querySelector('.rown.open'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function clsChip(c) { return h('span', 'rcls rc-' + c.toLowerCase(), c); }
  function card(b) {
    var c = h('article', 'rcard' + (b.primary ? ' prim' : '') + ' rcol-' + b.color.toLowerCase()); c.style.setProperty('--bc', COL[b.color]);
    var art = add(h('div', 'rart'), walker(b.color));
    if (b.primary) art.appendChild(h('span', 'rprim', 'Primary'));
    var top = add(h('div', 'rct'), h('b', 'rname', birdName(b)), (function () { var x = h('span', 'rsex ' + (b.sex === 'Female' ? 'f' : 'm'), b.sex === 'Female' ? '♀' : b.sex === 'Male' ? '♂' : ''); if (b.sex) { x.title = b.sex; x.setAttribute('aria-label', b.sex); } return x; })());
    var meta = add(h('div', 'rmeta'), h('span', 'rcolor', b.color), clsChip(b.cls), h('span', 'rstall', 'Stall ' + b.slot));
    var cap = CAP[b.cls], pc = Math.min(100, b.speed / 255 * 100), cp = cap / 255 * 100;
    var bar = h('div', 'rspd'); bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'Speed ' + b.speed + ' of 255' + (b.speed >= cap ? ', at or above its class max of ' + cap : ', class max ' + cap));
    var fill = h('i'); fill.style.width = pc.toFixed(1) + '%';
    add(bar, fill);
    if (cap < 255) {   // past the class max is out of reach: hatched, with a bright line at the max
      var zone = h('em'); zone.style.left = cp.toFixed(1) + '%'; var tick = h('s'); tick.style.left = cp.toFixed(1) + '%'; tick.title = b.cls + ' max ' + cap;
      add(bar, zone, tick);
    }
    var sp = add(h('div', 'rspl'), h('span', null, 'Speed'), h('b', null, String(b.speed)),
      h('small', null, b.speed > cap ? 'over its ' + cap + ' max' : b.speed === cap ? 'maxed' : 'max ' + cap));
    var st = add(h('div', 'rstat'), h('span', null, b.wins + (b.wins === 1 ? ' race win' : ' race wins')));
    add(c, art, add(h('div', 'rbody'), top, meta, sp, bar, st));
    return c;
  }
  function emptyStall(n) { var c = h('div', 'rcard empty'); add(c, h('span', 'reslot', 'Stall ' + n), h('span', 'remp', 'Empty stall')); return c; }
  function stable(o) {
    var g = h('div', 'rstable'), have = {};
    o.birds.forEach(function (b) { have[b.slot] = 1; g.appendChild(card(b)); });
    for (var i = 1; i <= 5; i++) if (!have[i]) g.appendChild(emptyStall(i));
    return g;
  }
  function facts(o) {
    var f = h('dl', 'rfacts');
    var rows = [['Chocobos', o.birds.length + ' / 5'], ['Fastest', o.top], ['Race wins', o.wins], ['Duels', o.dw + ' won · ' + o.dl + ' lost']];
    // catch/hatch/gift history only goes back to Oct 17, so only show it when there is some
    if (o.caught) rows.push(['Caught', o.caught]);
    if (o.bred) rows.push(['Hatched', o.bred]);
    if (o.gave || o.got) rows.push(['Gifts', o.gave + ' given · ' + o.got + ' got']);
    rows.forEach(function (x) {
      add(f, add(h('div'), h('dt', null, x[0]), h('dd', null, typeof x[1] === 'number' ? fmt(x[1]) : x[1])));
    });
    return f;
  }

  /* ---------- views ---------- */
  function viewMine(box) {
    var w = whoNow();
    if (!w) {
      var p = h('div', 'rnote');
      add(p, h('p', null, 'Log in with Twitch to see your stable here. Anyone’s stable is also under Find a Stable.'));
      var b = h('button', 'rbtn', 'Log in with Twitch'); b.type = 'button';
      b.addEventListener('click', function () { var c = document.querySelector('.twchip'); if (c) c.click(); else { state.tab = 'find'; render(); } });
      return add(box, add(p, b));
    }
    var o = D.byKey[key(w.login)] || D.byKey[key(w.name)];
    if (!o) {
      var e = h('div', 'rnote');
      add(e, h('p', null, w.name + ', you don’t have a chocobo yet.'),
        h('p', 'rsub', 'Buy a Gysahl Green in the Item Shop (100 Gil), then redeem Use Healing Item and type Gysahl Green to catch one. Catching a chocobo, below, has every detail.'));
      return add(box, e);
    }
    add(box, add(h('div', 'rohead'), h('h4', null, o.n + '’s stable'), facts(o)), stable(o));
  }
  function board(title, rows, render1) {
    var w = h('section', 'rbd'); w.appendChild(h('h4', null, title));
    var ol = h('ol', 'rlist');
    rows.forEach(function (r, i) { var li = h('li'); add(li, h('span', 'rn', String(i + 1))); render1(li, r); ol.appendChild(li); });
    if (!rows.length) ol.appendChild(h('li', 'rnone', 'Nobody yet.'));
    return add(w, ol);
  }
  function birdRow(li, b, val, unit) {
    add(li, sprite(b.color, 'rmini'), add(h('span', 'rwho'), h('b', null, birdName(b)), ownerLink(b.owner.n)), h('span', 'rval', fmt(val) + (unit ? ' ' + unit : '')));
  }
  function ownerRow(li, o, val, unit) {
    var minis = h('span', 'rminis'); o.birds.slice(0, 5).forEach(function (b) { minis.appendChild(sprite(b.color, 'rmini sm')); });
    add(li, minis, add(h('span', 'rwho'), ownerLink(o.n)), h('span', 'rval', fmt(val) + (unit ? ' ' + unit : '')));
  }
  function viewBoard(box) {
    var birds = D.birds.slice(), owners = D.owners.slice();
    // colour and class census
    var cen = h('section', 'rcensus'); cen.appendChild(h('h4', null, 'The ranch by colour'));
    var cg = h('div', 'rcgrid');
    COLORS.forEach(function (c) {
      var n = birds.filter(function (b) { return b.color === c; });
      var t = h('div', 'rctile' + (n.length ? '' : ' none')); t.style.setProperty('--bc', COL[c]);
      add(t, sprite(c, 'rmid'), h('b', null, fmt(n.length)), h('span', null, c));
      if (n.length && n.length <= 4) {
        var who = h('div', 'rcwho'); var seen = {};
        n.forEach(function (b) { if (!seen[b.owner.k]) { seen[b.owner.k] = 1; who.appendChild(ownerLink(b.owner.n)); } });
        t.appendChild(who);
      }
      cg.appendChild(t);
    });
    cen.appendChild(cg);
    var cl = h('div', 'rclass');
    CLASSES.forEach(function (c) {
      var n = birds.filter(function (b) { return b.cls === c; }).length, pc = birds.length ? n / birds.length * 100 : 0;
      var row = add(h('div', 'rclrow'), clsChip(c), add(h('span', 'rclbar'), (function () { var i = h('i'); i.style.width = pc.toFixed(1) + '%'; return i; })()), h('b', null, fmt(n)));
      cl.appendChild(row);
    });
    cen.appendChild(cl);
    var grid = h('div', 'rboards');
    // Droogle's own stable stays out of the leaderboards (Andrew, Dec 13); it still counts in the census and shows under Find a Stable
    var lb = function (o) { return o.k !== 'droogle'; };
    birds = birds.filter(function (b) { return lb(b.owner); }); owners = owners.filter(lb);
    var winners = birds.filter(function (b) { return b.wins > 0; }).sort(function (a, b) { return b.wins - a.wins || b.speed - a.speed; }).slice(0, 10);
    var duel = owners.filter(function (o) { return o.dw > 0; }).sort(function (a, b) { return b.dw - a.dw || a.dl - b.dl; }).slice(0, 10);
    var big = owners.slice().sort(function (a, b) { return b.birds.length - a.birds.length || b.top - a.top; }).slice(0, 10);
    add(grid,
      board('Most race wins', winners, function (li, b) { birdRow(li, b, b.wins, b.wins === 1 ? 'win' : 'wins'); }),
      board('Duel champions', duel, function (li, o) { ownerRow(li, o, o.dw, o.dw === 1 ? 'win' : 'wins'); }),
      board('Biggest stables', big, function (li, o) { ownerRow(li, o, o.birds.length, 'of 5'); }));
    add(box, cen, grid);
  }
  function viewFind(box) {
    var tools = h('div', 'rtools');
    var s = h('label', 'rsearch'); var inp = h('input'); inp.type = 'search'; inp.placeholder = 'Search a viewer or a chocobo'; inp.value = state.q;
    inp.setAttribute('aria-label', 'Search a viewer or a chocobo');
    s.appendChild(inp);
    var sort = h('div', 'rsort'); sort.setAttribute('role', 'group'); sort.setAttribute('aria-label', 'Sort');
    [['wins', 'Race wins'], ['size', 'Most chocobos'], ['name', 'Name']].forEach(function (x) {
      var b = h('button', 'rchip', x[1]); b.type = 'button'; b.setAttribute('aria-pressed', state.sort === x[0] ? 'true' : 'false');
      b.addEventListener('click', function () { state.sort = x[0]; render(); }); sort.appendChild(b);
    });
    add(tools, s, sort); box.appendChild(tools);
    var list = h('div', 'rowners'); box.appendChild(list);
    function fill() {
      list.textContent = '';
      var q = key(state.q).trim();
      var os = D.owners.filter(function (o) { return !q || o.k.indexOf(q) >= 0 || o.birds.some(function (b) { return key(b.name).indexOf(q) >= 0; }); });
      var by = { wins: function (a, b) { return b.wins - a.wins || b.top - a.top; },
        size: function (a, b) { return b.birds.length - a.birds.length || b.top - a.top; }, name: function (a, b) { return a.k < b.k ? -1 : 1; } }[state.sort];
      os.sort(by);
      if (!os.length) list.appendChild(h('p', 'rnone', 'No stable matches “' + state.q + '”.'));
      var LIMIT = 15, all = os.length, shown = (q || state.all) ? os : os.filter(function (o, i) { return i < LIMIT || o.k === state.open; });
      shown.forEach(function (o) {
        var open = state.open === o.k, row = h('div', 'rown' + (open ? ' open' : ''));
        var head = h('button', 'rohd'); head.type = 'button'; head.setAttribute('aria-expanded', open ? 'true' : 'false');
        var minis = h('span', 'rminis'); o.birds.forEach(function (b) { minis.appendChild(sprite(b.color, 'rmini')); });
        add(head, add(h('span', 'rwho'), h('b', null, o.n), h('small', null, o.birds.length + (o.birds.length === 1 ? ' chocobo' : ' chocobos') + ' · fastest ' + o.top + ' · ' + o.wins + (o.wins === 1 ? ' race win' : ' race wins'))), minis, h('span', 'rchev', open ? '−' : '+'));
        head.addEventListener('click', function () { state.open = open ? null : o.k; fill(); });
        row.appendChild(head);
        if (open) row.appendChild(add(h('div', 'robody'), facts(o), stable(o)));
        list.appendChild(row);
      });
      if (shown.length < all) {
        var more = h('button', 'rbtn rmore', 'Show all ' + all + ' stables'); more.type = 'button';
        more.addEventListener('click', function () { state.all = true; fill(); });
        list.appendChild(more);
      }
    }
    inp.addEventListener('input', function () { state.q = inp.value; fill(); });
    fill();
  }
  var NEWS = {
    catch: function (f) { return [f[2], ' caught a ', f[3], ' ', f[4], ' chocobo (', f[5], ')']; },
    born: function (f) { return [f[2], '’s new ', f[4], ' ', f[3], ' chocobo hatched (', f[5], ')']; },
    race: function (f) { return [f[2], '’s ', f[3], ' won a race on stream (', f[4], f[4] === '1' ? ' win' : ' wins', ' now)']; },
    duel: function (f) { return [f[2], '’s ', f[3], ' beat ', f[4], ' in a duel for ', fmt(f[5]), ' nuts']; },
    gift: function (f) { return [f[6], ' gave ', f[3] === 'Unnamed' ? 'a ' + f[4] + ' ' + f[5] + ' chocobo' : f[3] + ' (a ' + f[4] + ' ' + f[5] + ' chocobo)', ' to ', f[2]]; }
  };
  var NICON = { catch: 'Caught', born: 'Hatched', race: 'Race win', duel: 'Duel', gift: 'Gift' };
  var RARE = ['Blue', 'Green', 'Black', 'Gold'];   // rare hatch tag (2026-12-14)
  function when(t) {
    var d = new Date(String(t).replace(' ', 'T')); if (isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function viewNews(box) {
    var ul = h('ol', 'rnews'), names = {};
    D.owners.forEach(function (o) { names[o.k] = 1; });
    var items = D.news.filter(function (f) { return NEWS[f[1]]; }), lim = state.newsN || 10;
    items.slice(0, lim).forEach(function (f) {
      var parts = NEWS[f[1]](f), li = h('li', 'rni rn-' + f[1]);
      var color = f[1] === 'catch' ? f[4] : f[1] === 'born' ? f[3] : f[1] === 'gift' ? f[5] : null;
      if (!color) { var o = D.byKey[key(f[2])], b = o && o.birds.filter(function (x) { return x.name === f[3]; })[0]; color = b ? b.color : 'Yellow'; }
      var tx = h('p', 'rntx');
      parts.forEach(function (p, i) {
        // the viewer names: index 0 of every line, plus the loser (duel) and the receiver (gift)
        var isName = (i === 0) || (f[1] === 'duel' && i === 4) || (f[1] === 'gift' && i === 4);
        tx.appendChild(isName ? ownerLink(p) : document.createTextNode(p));
      });
      var hd = add(h('div', 'rnhd'), h('span', 'rntag', NICON[f[1]]));
      if (f[1] === 'born' && RARE.indexOf(f[3]) >= 0) { li.className += ' rn-rare'; hd.appendChild(h('span', 'rntag rntag-rare', 'Rare hatch')); }
      add(li, sprite(color, 'rmini'), add(h('div', 'rnb'), add(hd, h('time', null, when(f[0]))), tx));
      ul.appendChild(li);
    });
    if (!ul.children.length) ul.appendChild(h('li', 'rnone', 'No ranch news yet.'));
    add(box, h('p', 'rsub', 'Catches, hatchings, race wins, duels and gifts, newest first. History goes back to Oct 17, 2026.'), ul);
    var left = items.length - lim;
    if (left > 0) {
      var more = h('button', 'rbtn rmore', 'Show ' + Math.min(10, left) + ' more (' + left + ' older)'); more.type = 'button';
      more.addEventListener('click', function () { state.newsN = lim + 10; render(); var nb = root.querySelector('.rmore'); if (nb) nb.focus(); });
      box.appendChild(more);
    }
  }

  /* ---------- frame ---------- */
  function render() {
    if (!root) return;
    var body = root.querySelector('.rbody0'); body.textContent = '';
    [].forEach.call(root.querySelectorAll('.rtab'), function (b) { var on = b.getAttribute('data-t') === state.tab; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    var box = h('div', 'rview'); box.setAttribute('role', 'tabpanel'); body.appendChild(box);
    ({ mine: viewMine, board: viewBoard, find: viewFind, news: viewNews })[state.tab](box);
  }
  function frame() {
    root.textContent = '';
    var win = h('div', 'rwin');
    var birds = D.birds, gold = birds.filter(function (b) { return b.color === 'Gold'; }).length;
    var head = add(h('div', 'rhead'),
      add(h('div', 'rfan'), sprite('Yellow', 'rfa'), sprite('Blue', 'rfa'), sprite('Gold', 'rfa'), sprite('Black', 'rfa'), sprite('Green', 'rfa')),
      add(h('div', 'rtitle'), h('h3', null, 'Chocobo Ranch'),
        h('p', null, fmt(D.owners.length) + ' ranchers · ' + fmt(birds.length) + ' chocobos · ' + fmt(birds.filter(function (b) { return b.speed >= 255; }).length) + ' at max speed' + (gold ? ' · ' + gold + ' Gold' : ''))));
    var tabs = h('div', 'rtabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Chocobo Ranch');
    TABS.forEach(function (t) {
      var b = h('button', 'rtab', t[1]); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('data-t', t[0]);
      b.addEventListener('click', function () { state.tab = t[0]; render(); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var i = TABS.map(function (x) { return x[0]; }).indexOf(state.tab); i = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
        state.tab = TABS[i][0]; render(); root.querySelector('.rtab[data-t="' + state.tab + '"]').focus();
      });
      tabs.appendChild(b);
    });
    var upd = h('p', 'rupd', D.t ? 'Updated ' + when(String(D.t).slice(0, 19).replace('T', ' ')) + ' · refreshes a few minutes after anything changes on stream' : '');
    add(win, head, tabs, h('div', 'rbody0'), upd);
    root.appendChild(win);
    render();
  }
  function start() {
    root = document.getElementById('ranch'); if (!root) return;
    if (whoNow()) state.tab = 'mine';
    fetch(DATA + '?v=' + Math.floor(Date.now() / 60000), { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        D = prep(d); if (!D.owners.length) throw new Error('empty');
        if (state.tab === 'mine') { var w = whoNow(); if (w && !D.byKey[key(w.login)] && !D.byKey[key(w.name)]) state.tab = 'mine'; }
        frame();
      })
      .catch(function () { root.textContent = ''; root.appendChild(h('p', 'rnote', 'The Chocobo Ranch couldn’t load right now. The guide below has everything about chocobos.')); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
