/* FF Battle roster, built into the Dashboard's Final Fantasy Battle! section (Andrew 2026-12-01).
   Data: fighters/fighters.json (roster, looks, stats by level, jobs, sprite boxes + shadow anchors), sprites fighters/s/<dir>/<move>.webp,
   battlefields fighters/bg/bg1-60.webp. Deep link: #ff-<fighter id> opens that fighter. */
(function () {
  'use strict';
  var root = document.getElementById('ffroster'); if (!root) return;
  pinHash();
  var BASE = 'fighters/';

  /* A link to a spot on the Dashboard (#ffroster, #qbtop, …) must land there on phones too. The phone jumps to it as soon as the page
     arrives, then images, the Queen's Blood board and other sections above finish loading and push it down; iPhone Safari doesn't keep
     its place when that happens (Andrew 2026-12-01: "brings me all the way down to the updates area"). So for the first 10 s, while the
     page is still settling, the target is put back in view whenever it moves; any touch, wheel, key or click hands control back.
     It pins the same spot the browser itself jumps to, so the two never fight. */
  function pinHash() {
    var h = location.hash; if (!h || h.length < 2 || /^#ff-/.test(h)) return;
    var t = document.getElementById(decodeURIComponent(h.slice(1))); if (!t) return;
    var done = false, end = Date.now() + 10000, top0 = null, ro = null;
    function stop() { done = true; if (ro) ro.disconnect(); }
    ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, stop, { once: true, passive: true }); });
    function go() {
      if (done) return; if (Date.now() > end) { stop(); return; }
      var r = t.getBoundingClientRect().top;
      if (top0 === null || Math.abs(r - top0) > 3) { t.scrollIntoView({ block: 'start' }); top0 = t.getBoundingClientRect().top; }
    }
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    go();
    if (window.ResizeObserver) { ro = new ResizeObserver(go); ro.observe(document.body); }
    window.addEventListener('load', go); setTimeout(go, 400); setTimeout(go, 1500); setTimeout(go, 4000); setTimeout(stop, 10000);
  }
  var D = null, F = [], BY = {}, MAXS = {}, ORDER = [], cur = null, curLook = 0, curMove = 'idle', bg = 0, dlg = null;
  var MOVES = [['idle', 'Idle'], ['attack', 'Attack'], ['magic', 'Magic'], ['limit', 'Limit Break'], ['win', 'Victory']];
  var JOBS = { 'Knight': 'Knights take a beating: the most HP, strong attacks, little magic.', 'Warrior': 'Warriors, samurai and dragoons hit the hardest with their weapons.',
    'Monk': 'Monks fight with their fists: big HP and strong attacks.', 'Thief / Gunner': 'Thieves and gunners are quick hitters with a little magic on the side.',
    'Spellblade': 'Spellblades mix sword and sorcery about evenly.', 'Blue Mage / Hybrid': 'Hybrids lean on magic but can still swing a weapon.',
    'White Mage': 'White mages have strong magic and gentle attacks.', 'Black Mage': 'Black mages have the strongest magic and the least HP.' };
  var PARTY = ['cloud', 'terra', 'squall', 'zidane', 'tidus'];
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); };
  var h = function (t, c, txt) { var e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  var q = function (sel) { return root.querySelector(sel); };
  function src(dir, what) { return BASE + 's/' + dir + '/' + what + '.webp?v=s3'; }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  root.className = 'ffr webonly';
  root.innerHTML = '<details class="ffx" id="ffrx"><summary><span class="ffparty" aria-hidden="true"></span><span class="ffst">' +
    '<h3>Fighter Roster</h3><p>Every fighter, game by game. Open it, then pick a fighter to watch their moves and check their stats.</p></span>' +
    '<span class="ffchev" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></span></summary>' +
    '<div class="ffbody"><div class="fftools"><label class="ffsearch"><span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Search fighters</span>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
    '<input type="search" class="ffq" placeholder="Search a fighter, a look, a game or a job" autocomplete="off" spellcheck="false" aria-label="Search fighters"></label>' +
    '<select class="ffjob" aria-label="Job"><option value="">All jobs</option></select>' +
    '<select class="ffsort" aria-label="Sort"><option value="game">By game</option><option value="az">A to Z</option><option value="hp">Most HP</option><option value="str">Most Strength</option><option value="mag">Most Magic</option><option value="looks">Most looks</option></select>' +
    '<span class="ffcount" aria-live="polite"></span></div><div class="ffchips" role="group" aria-label="Jump to a game"></div><div class="fflist"><div class="ffempty">Loading the roster&hellip;</div></div>' +
    '<p class="ffempty ffnone" hidden>No fighter matches that. Try a game (like &ldquo;ff9&rdquo;) or a job (like &ldquo;black mage&rdquo;).</p></div></details>';

  fetch(BASE + 'fighters.json?v=s4', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { D = d; init(); })
    .catch(function () { q('.fflist').textContent = 'The roster could not be loaded. Refresh the page to try again.'; });

  function init() {
    F = D.fighters; var gname = {}; D.games.forEach(function (g) { gname[g.code] = g.name; });
    F.forEach(function (f, i) {
      f.i = i; f.gname = gname[f.game]; BY[f.id] = f;
      f.hay = norm([f.name, f.key, f.gname, f.role].concat(f.looks.map(function (l) { return l.name; })).join(' '));
      f.gal = (D.games.filter(function (g) { return g.code === f.game; })[0] || { alias: [] }).alias.map(norm);
    });
    ['hp', 'str', 'mag', 'lim'].forEach(function (k) { MAXS[k] = []; for (var L = 0; L < 14; L++) MAXS[k][L] = Math.max.apply(null, F.map(function (f) { return f.s[k][L]; })); });
    var jobs = {}; F.forEach(function (f) { jobs[f.role] = 1; });
    Object.keys(JOBS).filter(function (j) { return jobs[j]; }).forEach(function (j) { var o = h('option', null, j); o.value = j; q('.ffjob').appendChild(o); });
    var party = q('.ffparty');
    PARTY.forEach(function (id) { var f = BY[id], t = f && (D.spr[f.dir] || {}).thumb; if (!t) return; var im = new Image(); im.alt = ''; im.src = src(f.dir, 'thumb'); im.style.setProperty('--w', t.w); im.style.setProperty('--h', t.h); party.appendChild(im); });
    q('.ffst p').textContent = F.length + ' fighters from ' + D.games.length + ' games. Open it, then pick a fighter to watch their moves, flip through their looks and check their stats.';
    bg = Math.floor(Math.random() * 60) + 1;
    buildDialog(); render(); bind();
    fromHash();
  }

  function tile(f) {
    var li = h('li'); li.dataset.id = f.id;
    var b = h('button', 'fftile'); b.type = 'button'; b.setAttribute('aria-label', f.name + ', ' + f.gname + ', ' + f.role + (f.looks.length ? ', ' + (f.looks.length + 1) + ' looks' : ''));
    var pic = h('span', 'pic'), im = new Image(), t = (D.spr[f.dir] || {}).thumb;
    im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = src(f.dir, 'thumb');
    if (t) { im.style.setProperty('--w', t.w); im.style.setProperty('--h', t.h); }   /* every fighter at the same pixel scale */
    pic.appendChild(im); b.appendChild(pic);
    b.appendChild(h('span', 'nm', f.name));
    var jb = h('span', 'jb', f.role); if (f.looks.length) jb.appendChild(h('span', 'lk', '+' + f.looks.length));
    b.appendChild(jb);
    b.addEventListener('click', function () { open(f); });
    li.appendChild(b); return li;
  }

  function render() {
    var sort = q('.ffsort').value, main = q('.fflist'); main.textContent = ''; var gc = q('.ffchips'); gc.textContent = '';
    if (sort === 'game') {
      D.games.forEach(function (g) {
        var sec = h('section', 'ffgame'); sec.id = 'ffg-' + g.code;
        var gh = h('div', 'ffgh'); gh.appendChild(h('h4', null, g.name)); gh.appendChild(h('span')); sec.appendChild(gh);
        var ul = h('ul', 'ffgrid'); F.filter(function (f) { return f.game === g.code; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (f) { ul.appendChild(tile(f)); });
        sec.appendChild(ul); main.appendChild(sec);
        var c = h('button', 'ffchip', g.name.replace(/^Final Fantasy /, 'FF ').replace(/^Final Fantasy$/, 'FF I')); c.type = 'button'; c.dataset.game = g.code;
        c.addEventListener('click', function () { var t = document.getElementById('ffg-' + g.code); if (t && !t.hidden) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); });
        gc.appendChild(c);
      });
      gc.hidden = false;
    } else {
      var key = { hp: 'hp', str: 'str', mag: 'mag' }[sort];
      var list = F.slice().sort(function (a, b) {
        if (key) return b.s[key][13] - a.s[key][13] || a.name.localeCompare(b.name);
        if (sort === 'looks') return b.looks.length - a.looks.length || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name);
      });
      var sec = h('section', 'ffgame'), ul = h('ul', 'ffgrid'); list.forEach(function (f) { ul.appendChild(tile(f)); }); sec.appendChild(ul); main.appendChild(sec);
      gc.hidden = true;
    }
    filter();
  }

  function filter() {
    var qq = norm(q('.ffq').value), job = q('.ffjob').value, n = 0; ORDER = [];
    root.querySelectorAll('.fflist section').forEach(function (sec) {
      var shown = 0;
      sec.querySelectorAll('li').forEach(function (li) {
        var f = BY[li.dataset.id], ok = (!job || f.role === job) && (!qq || f.hay.indexOf(qq) >= 0 || f.gal.indexOf(qq) >= 0);
        li.hidden = !ok; if (ok) { shown++; n++; ORDER.push(f); }
      });
      sec.hidden = !shown; var c = sec.querySelector('.ffgh span'); if (c) c.textContent = shown + (shown === 1 ? ' fighter' : ' fighters');
    });
    root.querySelectorAll('.ffchip').forEach(function (c) { var s = document.getElementById('ffg-' + c.dataset.game); c.hidden = !s || s.hidden; });
    q('.ffcount').textContent = n === F.length ? F.length + ' fighters · ' + D.games.length + ' games' : n + ' of ' + F.length + ' fighters';
    q('.ffnone').hidden = n > 0;
  }

  function buildDialog() {
    dlg = h('dialog', 'ffd'); dlg.setAttribute('aria-labelledby', 'ffdname');
    dlg.innerHTML = '<div class="ffwin" tabindex="-1" autofocus><div class="ffstagecol"><div class="ffstage"><button class="ffbf" type="button">New battlefield</button></div>' +
      '<div class="ffmoves" role="group" aria-label="Moves"></div><div class="fflooks" role="group" aria-label="Looks"></div></div>' +
      '<div class="ffinfo"><div class="fftop"><div><h3 id="ffdname"></h3><div class="ffsub"></div></div><button class="ffclose" type="button" aria-label="Close">&times;</button></div>' +
      '<div class="fflvl"><label for="fflv">Level</label><input id="fflv" type="range" min="7" max="20" value="20"><output for="fflv">Lv 20</output></div>' +
      '<dl class="ffstats"></dl><p class="ffnote"></p><div class="ffnav"><button type="button" class="ffprev">&larr; Previous</button><button type="button" class="ffnext">Next &rarr;</button></div></div></div>';
    document.body.appendChild(dlg);
  }
  var dq = function (sel) { return dlg.querySelector(sel); };

  function bind() {
    var t; q('.ffq').addEventListener('input', function () { clearTimeout(t); t = setTimeout(filter, 90); });
    q('.ffjob').addEventListener('change', filter); q('.ffsort').addEventListener('change', render);
    dq('.ffclose').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { cur = null; if (/^#ff-/.test(location.hash)) try { history.replaceState(null, '', location.pathname + location.search + '#ffbattle'); } catch (e) {} });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dq('.ffprev').addEventListener('click', function () { step(-1); }); dq('.ffnext').addEventListener('click', function () { step(1); });
    dq('#fflv').addEventListener('input', stats);
    dq('.ffbf').addEventListener('click', function () { var o = bg; while (bg === o) bg = Math.floor(Math.random() * 60) + 1; setBg(); });
    dlg.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') { step(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    });
    window.addEventListener('resize', function () { if (cur) place(); });
    window.addEventListener('hashchange', fromHash);
  }
  function fromHash() {
    var m = /^#ff-(.+)$/.exec(location.hash), f = m && BY[decodeURIComponent(m[1])];
    if (location.hash === '#ffroster' || f) document.getElementById('ffrx').open = true;
    if (f && (!cur || cur.id !== f.id)) open(f);
  }

  function step(d) { if (!cur) return; var L = ORDER.length ? ORDER : F, i = L.indexOf(cur); if (i < 0) i = 0; open(L[(i + d + L.length) % L.length]); }
  function setBg() { dq('.ffstage').style.backgroundImage = 'url(' + BASE + 'bg/bg' + bg + '.webp)'; }

  function open(f) {
    cur = f; curLook = 0; curMove = 'idle';
    dq('#ffdname').textContent = f.name;
    var sub = dq('.ffsub'); sub.textContent = ''; sub.appendChild(document.createTextNode(f.gname + ' · ')); sub.appendChild(h('b', null, f.role));
    if (f.looks.length) sub.appendChild(document.createTextNode(' · ' + (f.looks.length + 1) + ' looks'));
    var mv = dq('.ffmoves'); mv.textContent = '';
    MOVES.forEach(function (m) { var b = h('button', 'ffmv', m[1]); b.type = 'button'; b.dataset.m = m[0]; b.setAttribute('aria-pressed', m[0] === curMove); b.addEventListener('click', function () { curMove = m[0]; show(); }); mv.appendChild(b); });
    var lk = dq('.fflooks'); lk.textContent = '';
    var all = [{ name: 'Original', dir: f.dir }].concat(f.looks); lk.hidden = all.length < 2;
    all.forEach(function (l, i) {
      var b = h('button', 'fflkb'); b.type = 'button'; b.setAttribute('aria-pressed', i === 0);
      var tw = h('span', 't'), im = new Image(), t = (D.spr[l.dir] || {}).thumb; im.alt = ''; im.src = src(l.dir, 'thumb');
      if (t) { im.style.setProperty('--w', t.w); im.style.setProperty('--h', t.h); }
      tw.appendChild(im); b.appendChild(tw);
      var lab = i === 0 ? 'Original' : (l.name.replace(new RegExp('\\s*' + f.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), ' ').trim() || l.name);
      b.appendChild(h('span', null, lab)); b.title = l.name; b.addEventListener('click', function () { curLook = i; show(); });
      lk.appendChild(b);
    });
    var note = dq('.ffnote'); note.textContent = '';
    note.appendChild(document.createTextNode((JOBS[f.role] || '') + ' In chat: ')); note.appendChild(h('span', 'cmd', '!fighters ' + f.name.toLowerCase()));
    setBg(); stats(); show();
    if (!dlg.open) dlg.showModal();
    requestAnimationFrame(place);
    if (location.hash !== '#ff-' + f.id) try { history.replaceState(null, '', '#ff-' + f.id); } catch (e) {}
  }

  function lookDir() { var all = [cur.dir].concat(cur.looks.map(function (l) { return l.dir; })); return all[curLook] || cur.dir; }

  function show() {
    dlg.querySelectorAll('.ffmv').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === curMove); });
    dlg.querySelectorAll('.fflkb').forEach(function (b, i) { b.setAttribute('aria-pressed', i === curLook); });
    var st = dq('.ffstage'), old = st.querySelector('.ffspr'); if (old) old.remove();
    var dir = lookDir(), A = (D.spr[dir] || {}).anims || {}, mv = A[curMove] ? curMove : 'idle';
    var im = new Image(); im.className = 'ffspr'; im.alt = (curLook ? cur.looks[curLook - 1].name : cur.name) + ', ' + MOVES.filter(function (m) { return m[0] === mv; })[0][1];
    im.src = src(dir, mv); im.dataset.dir = dir; im.dataset.m = mv; im.onload = place; st.appendChild(im); place();
  }

  /* every fighter at the same pixel scale. The idle pose sits centred vertically with the middle of its feet 62% across (they face left,
     like Cloud's spot). Each move's anchor is that same point found in the move by matching the fighter's body to the idle pose, so every
     move starts exactly where the idle stands; big moves may run past the edge. */
  function place() {
    var st = dq('.ffstage'), im = st.querySelector('.ffspr'); if (!im) return;
    var A = (D.spr[im.dataset.dir] || {}).anims || {}, ai = A.idle, a = A[im.dataset.m] || ai; if (!ai || !a) return;
    var W = st.clientWidth, H = st.clientHeight; if (!W || !H) return;
    var s = Math.max(0.75, Math.round(H / 155 * 8) / 8);
    var ax = W * 0.62, ay = H * 0.5 + (ai.ay - ai.h / 2) * s;
    im.style.width = Math.round(a.w * s) + 'px'; im.style.height = Math.round(a.h * s) + 'px';
    im.style.left = Math.round(ax - a.ax * s) + 'px'; im.style.top = Math.round(ay - a.ay * s) + 'px';
  }

  function stats() {
    if (!cur) return; var L = +dq('#fflv').value, k = L - 7; dq('.fflvl output').textContent = 'Lv ' + L;
    var dl = dq('.ffstats'); dl.textContent = '';
    [['hp', 'HP', 'HP'], ['str', 'Str', 'Strength'], ['mag', 'Mag', 'Magic'], ['lim', 'Limit', 'Limit']].forEach(function (p) {
      var v = cur.s[p[0]][k], mx = MAXS[p[0]][k], rank = 1 + F.filter(function (f) { return f.s[p[0]][k] > v; }).length;
      var dt = h('dt', null, p[1]); dt.title = p[2];
      var dd = h('dd', p[0]), bar = h('div', 'ffbar'), i = h('i'); i.style.width = Math.max(3, Math.round(100 * v / mx)) + '%'; bar.appendChild(i); dd.appendChild(bar);
      bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', p[2] + ' ' + v + ' of the roster best ' + mx);
      dl.appendChild(dt); dl.appendChild(dd); dl.appendChild(h('dd', 'v', String(v)));
      dl.appendChild(h('dd', 'rk', '#' + rank + ' of ' + F.length + ' at Lv ' + L));
    });
  }
})();
