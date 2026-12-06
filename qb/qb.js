/* Queen's Blood: Top 10 collectors + collection viewer for the Droogle guide site (2026-11-12).
   Cards and odds: qb/cards.json (from SAMMI's QB Numbers.ini and QB Random TXT.txt: each redemption picks one line of the pool).
   Collections: the Quest Engine pushes qb_top.json to the repo's quest-data branch when QBdeck.ini changes (5 min bundling);
   qb/top.json is the copy made when the site was built. Whichever is newer is shown. */
(function () {
  'use strict';
  var root = document.getElementById('qbtop'); if (!root) return;
  var LIVE = 'https://drooglettv.github.io/droogle-guide/data/qb_top.json';
  var PROFILES = 'https://drooglettv.github.io/droogle-guide/data/profiles/';   /* every collector's cards (the viewer profiles), for the search */
  var CARDS = null, BYKEY = {}, DATA = null, POOL = 3030;
  /* Andrew 2026-11-29: a test redemption with no viewer lands in SAMMI as "undefined". Names that aren't viewers never own anything here. */
  var NOBODY = { 'undefined': 1, 'null': 1, 'nan': 1, '': 1 };
  function real(n) { return !NOBODY[String(n == null ? '' : n).trim().toLowerCase()]; }
  function clean(d) {
    if (!d || typeof d !== 'object') return d; var gone = 0, k;
    if (Array.isArray(d.top)) { var t = d.top.filter(function (u) { return u && real(u.n); }); gone = d.top.length - t.length; d.top = t; }
    [d.own, d.le].forEach(function (m) { if (m && typeof m === 'object') for (k in m) if (Array.isArray(m[k])) { var l = m[k].filter(function (x) { return Array.isArray(x) && real(x[0]); }); if (l.length < m[k].length) gone = Math.max(gone, 1); m[k] = l; if (!l.length) delete m[k]; } });
    if (gone && +d.players > 0) d.players = Math.max(d.top ? d.top.length : 0, +d.players - 1);
    return d;
  }
  var TIERS = [['urare', 'Ultra rare', 6], ['vrare', 'Very rare', 11], ['rare', 'Rare', 19], ['uncommon', 'Uncommon', 31], ['common', 'Common', 1e9]];   /* by odds, not the in-game Standard/Legendary label */
  function tier(w) { for (var i = 0; i < TIERS.length; i++) if (w <= TIERS[i][2]) return TIERS[i]; return TIERS[TIERS.length - 1]; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pct(w) { var p = w / POOL * 100; return (p >= 1 ? p.toFixed(2) : p >= 0.1 ? p.toFixed(2) : p.toFixed(3)).replace(/0+$/, '').replace(/\.$/, '') + '%'; }
  function oneIn(w) { return '1 in ' + Math.round(POOL / w).toLocaleString('en-US'); }
  function img(id, big) { return 'qb/' + (big ? 'l' : 's') + '/' + encodeURIComponent(id) + '.webp'; }
  function rankParts(r) { var m = /^LVL\s+(\d+)\s+(.*)$/i.exec(r || ''); return m ? ['Lv. ' + m[1], m[2]] : ['', r || 'Blood Peasant']; }
  function when(t) { var d = new Date(t); if (isNaN(d)) return ''; return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
  function get(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  /* Limited Edition cards (Andrew 2026-11-28): never in the redemption pool and no Queen's Blood points or rank. Owners come from the
     Quest Engine: qb_top.json "le" (card -> [[login, copies], ...]) and each viewer profile's q.le (card -> copies). Owned cards play
     their animated foil. */
  /* no names here: Limited Edition cards stay secret until someone owns one, and then the card art says who it is (Andrew 2026-11-28 18:33) */
  var LIMITED = [{ id: '146', vid: 'qb/le/146.mp4', s: 'qb/le/146_s.webp', l: 'qb/le/146_l.webp' },
                 { id: '147', vid: 'qb/le/147.mp4', s: 'qb/le/147_s.webp', l: 'qb/le/147_l.webp' },
                 { id: '148', vid: 'qb/le/148.mp4', s: 'qb/le/148_s.webp', l: 'qb/le/148_l.webp' },
                 { id: '149', vid: 'qb/le/149.mp4', s: 'qb/le/149_s.webp', l: 'qb/le/149_l.webp' },
                 { id: '150', vid: 'qb/le/150.mp4', s: 'qb/le/150_s.webp', l: 'qb/le/150_l.webp' }];
  var LEBY = {}; LIMITED.forEach(function (c) { LEBY[c.id] = c; });
  var CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function leOf(u) {                             /* card # -> copies for a collector */
    var o = {}, k;
    if (u && u.le) { for (k in u.le) if (LEBY[k] && +u.le[k] > 0) o[k] = Math.floor(+u.le[k]); return o; }
    var me = u ? String(u.n).toLowerCase() : '';
    if (DATA && DATA.le) for (k in DATA.le) if (LEBY[k] && Array.isArray(DATA.le[k])) DATA.le[k].forEach(function (x) { if (Array.isArray(x) && String(x[0]).toLowerCase() === me && +x[1] > 0) o[k] = Math.floor(+x[1]); });
    return o;
  }
  function foil(c, big) {                        /* the animated foil (the still foil art while motion is reduced) */
    return CALM ? '<img src="' + (big ? c.l : c.s) + '" alt="">' :
      '<video src="' + c.vid + '" poster="' + (big ? c.l : c.s) + '" autoplay loop muted playsinline disablepictureinpicture preload="' + (big ? 'auto' : 'metadata') + '" aria-hidden="true"></video>';
  }
  function owned(u) { var out = []; for (var k in u.c) if (BYKEY[k] && u.c[k] > 0) out.push({ card: BYKEY[k], n: u.c[k] }); return out; }

  root.className = 'qbw';
  root.innerHTML = '<details class="qbx" id="qbtopx"><summary><span class="qbcrest"><b>10</b></span><span class="qbst"><span class="k">Queen&rsquo;s Blood Leaderboard</span>' +
    '<h3>Top Ten Collectors</h3><p>Open the board, then pick a name to look through that player&rsquo;s whole collection.</p></span>' +
    '<span class="qbfindgap" aria-hidden="true"></span>' +
    '<span class="qbchev" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></span></summary>' +
    '<div class="qbboard"><div class="qbempty">Shuffling the deck&hellip;</div></div></details>' +
    /* the search sits over the header bar's right side; it is outside <summary> so typing never opens or closes the board */
    '<form class="qbfind" role="search" autocomplete="off"><input class="qbfi" type="search" name="q" maxlength="26" placeholder="Find a collector" aria-label="Find a collector by Twitch name" spellcheck="false" autocapitalize="off">' +
    '<button type="submit" class="qbfb" aria-label="Search"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>' +
    '<span class="qbfm" role="status" aria-live="polite"></span></form>';
  var board = root.querySelector('.qbboard');
  var form = root.querySelector('.qbfind'), fin = form.querySelector('.qbfi'), fmsg = form.querySelector('.qbfm'), sumEl = root.querySelector('summary');
  function say(t) { fmsg.textContent = t || ''; }
  function place() {                            /* centre the search on the header bar (below it on phones) */
    if (window.matchMedia && window.matchMedia('(max-width:760px)').matches) { form.style.top = ''; return; }
    form.style.top = Math.max(0, sumEl.offsetTop + (sumEl.offsetHeight - form.offsetHeight) / 2) + 'px';
  }
  place(); window.addEventListener('resize', place);
  function hex16(s) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return [].map.call(new Uint8Array(b).slice(0, 8), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  /* find any collector by Twitch name: the top ten from the board, everyone else from their viewer profile */
  function find(raw, from) {
    var name = String(raw || '').trim().replace(/^@/, ''), login = name.toLowerCase();
    if (!/^[a-z0-9_]{2,25}$/.test(login) || !real(login)) { say(name ? 'That doesn\u2019t look like a Twitch name.' : 'Type a Twitch name.'); return Promise.resolve(false); }
    if (!CARDS) { say('Still loading. Try again in a moment.'); return Promise.resolve(false); }
    if (DATA && DATA.top) for (var i = 0; i < DATA.top.length; i++) if (String(DATA.top[i].n).toLowerCase() === login) { say(''); document.getElementById('qbtopx').open = true; openDeck(i, from); return Promise.resolve(true); }
    say('Looking for ' + name + '\u2026');
    return hex16(login).then(function (k) {
      return get(PROFILES + k.charAt(0) + '.json?t=' + Math.floor(Date.now() / 6e4)).then(function (sh) {
        var p = sh && sh.u && sh.u[k], q = p && p.q, c = {}, n = 0, le = {};
        if (q && q.c && typeof q.c === 'object') for (var key in q.c) if (BYKEY[key] && +q.c[key] > 0) { c[key] = Math.floor(+q.c[key]); n++; }
        if (q && q.le && typeof q.le === 'object') for (var lk in q.le) if (LEBY[lk] && +q.le[lk] > 0) { le[lk] = Math.floor(+q.le[lk]); n++; }
        if (!n) { say('No Queen\u2019s Blood cards on file for ' + name + '. Check the spelling of the Twitch name.'); return false; }
        say(''); openUser({ n: name, s: +q.s || 0, r: typeof q.r === 'string' ? q.r.slice(0, 60) : '', qr: +q.qr || 0, c: c, le: le }, from); return true;
      });
    }).catch(function () { say('Couldn\u2019t look that up right now. Try again in a minute.'); return false; });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); find(fin.value, fin); });
  fin.addEventListener('input', function () { say(''); });

  Promise.all([get('qb/cards.json'), get('qb/top.json').catch(function () { return null; })]).then(function (r) {
    CARDS = r[0].cards; POOL = r[0].pool || POOL; CARDS.forEach(function (c) { BYKEY[c.k] = c; });
    DATA = clean(r[1]); render(); place();
    var m = Math.floor(Date.now() / 60000);
    get(LIVE + '?t=' + m).then(function (live) { if (live && live.top && live.top.length && (!DATA || new Date(live.t) > new Date(DATA.t))) { DATA = clean(live); render(); if (M && cur && M.classList.contains('on')) paint(); } }).catch(function () {});
    openFromHash();
  }).catch(function () { board.innerHTML = '<div class="qbempty">The leaderboard couldn&rsquo;t load right now. Try <span class="cmd">!topqb</span> in chat.</div>'; });

  function render() {
    if (!DATA || !DATA.top || !DATA.top.length) { board.innerHTML = '<div class="qbempty">No collectors yet.</div>'; return; }
    var total = CARDS.length, h = '<div class="qbmeta"><span>' + DATA.top.length + ' of ' + (DATA.players || DATA.top.length) + ' collectors</span><span>Updated ' + esc(when(DATA.t)) + '</span></div>';
    DATA.top.forEach(function (u, i) {
      var own = owned(u), uniq = own.length, copies = own.reduce(function (a, o) { return a + o.n; }, 0), rp = rankParts(u.r);
      var best = own.slice().sort(function (a, b) { return a.card.w - b.card.w || b.n - a.n; }).slice(0, 3);
      var fan = best.map(function (o, j) { return '<img src="' + img(o.card.id) + '" alt="' + esc(o.card.name) + '" loading="lazy" style="--r:' + ((j - (best.length - 1) / 2) * 7) + 'deg">'; }).join('');
      h += '<div class="qblane' + (i < 3 ? ' p' + (i + 1) : '') + '" style="animation-delay:' + (i * 55) + 'ms">' +
        '<span class="qbcoin t">' + (i + 1) + '</span>' +
        '<div class="qbwho"><button class="qbname" type="button" data-i="' + i + '" title="Open ' + esc(u.n) + '&rsquo;s collection">' + esc(u.n) + '</button>' +
        '<span class="qbrank">' + (rp[0] ? '<i>' + esc(rp[0]) + '</i>' : '') + esc(rp[1]) + '</span>' +
        '<div class="qbbar"><i style="width:' + (uniq / total * 100).toFixed(1) + '%"></i></div>' +
        '<div class="qbcount"><b>' + uniq + '</b> of ' + total + ' cards &middot; ' + copies + ' copies</div></div>' +
        '<div class="qbfan" aria-hidden="true">' + fan + '</div>' +
        '<span class="qbcoin c">' + Number(u.s).toLocaleString('en-US') + '<small>PTS</small></span></div>';
    });
    board.innerHTML = h;
  }
  board.addEventListener('click', function (e) { var b = e.target.closest('.qbname'); if (b) openDeck(+b.getAttribute('data-i'), b); });

  /* ---------- collection viewer ---------- */
  var M = null, Z = null, cur = null, view = { show: 'owned', sort: 'num' }, opener = null;
  function shell() {
    if (M) return;
    M = document.createElement('div'); M.className = 'qbw qbm'; M.setAttribute('role', 'dialog'); M.setAttribute('aria-modal', 'true');
    M.innerHTML = '<div class="qbpanel"><button class="qbx2" type="button" aria-label="Close">&#10005;</button><div class="qbbody"></div></div>';
    document.body.appendChild(M);
    Z = document.createElement('div'); Z.className = 'qbw qbz'; Z.setAttribute('role', 'dialog'); Z.setAttribute('aria-modal', 'true');
    document.body.appendChild(Z);
    M.addEventListener('click', function (e) {
      if (e.target === M || e.target.closest('.qbx2')) return closeDeck();
      var p = e.target.closest('.qbpill'); if (p) { view[p.getAttribute('data-g')] = p.getAttribute('data-v'); paint(); return; }
      var c = e.target.closest('.qbc'); if (c) { if (c.hasAttribute('data-le')) zoomLe(c.getAttribute('data-le')); else zoom(c.getAttribute('data-k')); }
    });
    Z.addEventListener('click', function (e) {
      if (e.target === Z || e.target.closest('.qbx2')) return closeZoom();
      var o = e.target.closest('.qbo'); if (o) return openOwner(o.getAttribute('data-n'), o);
      var mb = e.target.closest('.qbomore'); if (mb) {
        var box = mb.closest('.qbown'), k = box.getAttribute('data-k'), all = mb.getAttribute('aria-expanded') !== 'true', w = document.createElement('div');
        w.innerHTML = owners(k, all); box.parentNode.replaceChild(w.firstChild, box);
        var nb = Z.querySelector('.qbomore'); if (nb) nb.focus();
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (Z.classList.contains('on')) closeZoom(); else if (M.classList.contains('on')) closeDeck(); });
  }
  function openDeck(i, from) { var u = DATA && DATA.top[i]; if (!u) return; if (!u.qr) u.qr = i + 1; openUser(u, from); }
  function openUser(u, from) {
    if (!u || !CARDS) return; shell(); cur = u; opener = from || null; view = { show: 'owned', sort: 'num' };
    paint(); M.classList.add('on'); M.scrollTop = 0; document.documentElement.style.overflow = 'hidden';
    try { history.replaceState(null, '', '#qb-' + encodeURIComponent(u.n)); } catch (e) {}
    M.querySelector('.qbx2').focus();
  }
  function closeDeck() {
    M.classList.remove('on'); M.querySelector('.qbbody').innerHTML = ''; document.documentElement.style.overflow = '';
    try { history.replaceState(null, '', '#qbtop'); } catch (e) {}
    if (opener) opener.focus();
  }
  function paint() {
    var u = cur, own = {}, list = [], rp = rankParts(u.r), uniq = 0, copies = 0;
    CARDS.forEach(function (c) { var n = u.c[c.k] || 0; if (n > 0) { own[c.k] = n; uniq++; copies += n; } });
    CARDS.forEach(function (c) { if (view.show === 'all' || own[c.k]) list.push(c); });
    var num = function (c) { var m = /^(\d+)([AB]?)$/.exec(c.id); return m ? +m[1] + (m[2] ? m[2].charCodeAt(0) / 1000 : 0) : 999; };
    if (view.sort === 'rare') list.sort(function (a, b) { return a.w - b.w || num(a) - num(b); });
    else if (view.sort === 'copies') list.sort(function (a, b) { return (own[b.k] || 0) - (own[a.k] || 0) || a.w - b.w || num(a) - num(b); });
    else list.sort(function (a, b) { return num(a) - num(b); });
    var tc = {}; CARDS.forEach(function (c) { if (own[c.k]) { var t = tier(c.w)[0]; tc[t] = (tc[t] || 0) + 1; } });
    var pill = function (g, v, t) { return '<button type="button" class="qbpill' + (view[g] === v ? ' on' : '') + '" data-g="' + g + '" data-v="' + v + '">' + t + '</button>'; };
    var h = '<div class="qbhead"><div class="who"><div class="k">Queen&rsquo;s Blood Collection</div><h2>' + esc(u.n) + '</h2><div class="rk">' + esc((rp[0] ? rp[0] + ' ' : '') + rp[1]) + (u.qr ? ' &middot; #' + esc(u.qr) + (DATA && DATA.players ? ' of ' + esc(DATA.players) + ' collectors' : '') : '') + '</div></div>' +
      '<div class="qbstats"><div class="qbstat"><b>' + uniq + '/' + CARDS.length + '</b><span>Cards</span></div><div class="qbstat"><b>' + copies + '</b><span>Copies</span></div>' +
      '<div class="qbstat"><b>' + Number(u.s).toLocaleString('en-US') + '</b><span>Points</span></div><div class="qbstat"><b>' + (tc.urare || 0) + '</b><span>Ultra rare</span></div></div></div>' +
      '<div class="qbtools"><span class="lbl">Show</span>' + pill('show', 'owned', 'Owned') + pill('show', 'all', 'All 152') + '<span class="qbsep"></span><span class="lbl">Sort</span>' +
      pill('sort', 'num', 'Card #') + pill('sort', 'rare', 'Rarest first') + pill('sort', 'copies', 'Most copies') + '</div><div class="qbgrid">';
    if (!list.length) h += '<div class="qbnone">No cards yet.</div>';
    list.forEach(function (c) {
      var n = own[c.k] || 0, t = tier(c.w);
      h += '<button type="button" class="qbc r-' + t[0] + (n ? '' : ' miss') + '" data-k="' + esc(c.k) + '" aria-label="' + esc('#' + c.id + ' ' + c.name + ', ' + t[1] + ', ' + (n ? n + ' owned' : 'not owned')) + '">' +
        (n > 1 ? '<span class="qbq">&times;' + n + '</span>' : '') +
        '<span class="im" data-n="#' + esc(c.id) + '"><img src="' + (n ? img(c.id) : 'qb/s/Card_Back.webp') + '" alt="" loading="lazy"></span>' +
        '<span class="nm">' + esc(c.name) + '</span><span class="qbtier"><i></i>' + t[1] + ' <em>' + pct(c.w) + '</em></span></button>';
    });
    h += '</div>';
    /* the Limited Edition category: below the 152, apart from the points and the rank */
    var le = leOf(u), leList = LIMITED.filter(function (c) { return view.show === 'all' || le[c.id]; }), leN = LIMITED.filter(function (c) { return le[c.id]; }).length;
    h += '<section class="qble" aria-label="Limited Edition cards"><div class="qbleh"><h3>Limited Edition</h3><span class="qblec">' + leN + ' of ' + LIMITED.length + '</span>' +
      '<p>Never drawn from redemptions. They don&rsquo;t count toward Queen&rsquo;s Blood points or rank.</p></div><div class="qbgrid qblegrid">';
    if (!leList.length) h += '<div class="qbnone">None yet. Limited Edition cards are only given out as special rewards.</div>';
    leList.forEach(function (c) {
      var n = le[c.id] || 0;
      h += '<button type="button" class="qbc r-le' + (n ? '' : ' miss') + '" data-le="' + esc(c.id) + '" aria-label="' + esc('Limited Edition #' + c.id + ', ' + (n ? n + ' owned' : 'not found yet')) + '">' +
        (n > 1 ? '<span class="qbq">&times;' + n + '</span>' : '') +
        '<span class="im' + (n ? ' foil' : '') + '" data-n="#' + esc(c.id) + '">' + (n ? foil(c) : '<img src="qb/s/Card_Back.webp" alt="" loading="lazy">') + '</span>' +
        '<span class="nm">' + (n ? '#' + esc(c.id) : '???') + '</span><span class="qbtier"><i></i>Limited Edition</span></button>';
    });
    M.querySelector('.qbbody').innerHTML = h + '</div></section>';
  }
  function zoomLe(id) {
    var c = LEBY[id]; if (!c) return; var n = leOf(cur)[id] || 0; Z.dataset.k = 'le:' + id;
    Z.innerHTML = '<div class="qbzin r-le"><button class="qbx2" type="button" aria-label="Close">&#10005;</button><span class="qbzim' + (n ? ' foil' : '') + '">' + (n ? foil(c, true) : '<img src="qb/l/Card_Back.webp" alt="A Limited Edition card nobody has found" class="dim">') + '</span>' +
      '<div class="qbzt"><span class="pl"><span>Card #' + esc(c.id) + '</span><span class="qbtier"><i></i>Limited Edition</span></span><h3>' + (n ? 'Limited Edition #' + esc(c.id) : '???') + '</h3><dl>' +
      '<dt>How to get it</dt><dd>Never drawn from Queen&rsquo;s Blood redemptions. Only given out as a special reward.</dd>' +
      '<dt>In ' + esc(cur ? cur.n : '') + '&rsquo;s collection</dt><dd>' + (n ? '&times;' + n : 'Not yet') + '</dd></dl>' +
      owners('le:' + id) +
      '<p class="hint">Limited Edition cards don&rsquo;t count toward Queen&rsquo;s Blood points or rank.</p></div></div>';
    Z.classList.add('on'); Z.querySelector('.qbx2').focus();
  }
  function zoom(k) {
    var c = BYKEY[k]; if (!c) return; var n = (cur && cur.c[k]) || 0, t = tier(c.w); Z.dataset.k = k;
    Z.innerHTML = '<div class="qbzin r-' + t[0] + '"><button class="qbx2" type="button" aria-label="Close">&#10005;</button><img src="' + img(c.id, true) + '" alt="' + esc(c.name) + '">' +
      '<div class="qbzt"><span class="pl"><span>Card #' + esc(c.id) + '</span><span class="qbtier"><i></i>' + t[1] + '</span></span><h3>' + esc(c.name) + '</h3><dl>' +
      '<dt>Chance per redemption</dt><dd>' + pct(c.w) + ' &nbsp;(' + oneIn(c.w) + ')</dd>' +
      '<dt>In ' + esc(cur ? cur.n : '') + '&rsquo;s collection</dt><dd>' + (n ? '&times;' + n : 'Not yet') + '</dd></dl>' +
      owners(k) +
      '<p class="hint">Every Queen&rsquo;s Blood redemption draws one card from the same pool, so these odds are the same for everyone.</p></div></div>';
    Z.classList.add('on'); Z.querySelector('.qbx2').focus();
  }
  /* who else has this card (Andrew 2026-11-17): DATA.own = card -> [[name, copies], ...] from the Quest Engine, most copies first.
     A short list first, "Show all" for the rest; each name opens that collector's page. Hidden until the data carries "own". */
  var OWN_FIRST = 8;
  function others(k) {
    var l = k.indexOf('le:') === 0 ? (DATA && DATA.le ? DATA.le[k.slice(3)] || [] : null) : DATA && DATA.own && DATA.own[k]; if (!Array.isArray(l)) return null;
    var me = cur ? String(cur.n).toLowerCase() : '';
    return l.filter(function (o) { return Array.isArray(o) && typeof o[0] === 'string' && String(o[0]).toLowerCase() !== me; });
  }
  function owners(k, all) {
    var l = others(k); if (!l) return '';
    var h = '<div class="qbown" data-k="' + esc(k) + '"><div class="qbownh">' + (l.length ? 'Also collected by <b>' + l.length + '</b> other' + (l.length === 1 ? '' : 's') : 'Nobody else has this card yet') + '</div>';
    if (l.length) {
      h += '<div class="qbol' + (all ? ' all' : '') + '">';
      (all ? l : l.slice(0, OWN_FIRST)).forEach(function (o) {
        h += '<button type="button" class="qbo" data-n="' + esc(o[0]) + '" title="Open ' + esc(o[0]) + '&rsquo;s collection">' + esc(o[0]) + (+o[1] > 1 ? '<span>&times;' + (+o[1]) + '</span>' : '') + '</button>';
      });
      h += '</div>';
      if (l.length > OWN_FIRST) h += '<button type="button" class="qbomore" aria-expanded="' + (all ? 'true' : 'false') + '">' + (all ? 'Show fewer' : 'Show all ' + l.length) + '</button>';
      h += '<span class="qbonote" role="status" aria-live="polite"></span>';
    }
    return h + '</div>';
  }
  function openOwner(name, btn) {
    var note = Z.querySelector('.qbonote');
    if (DATA && DATA.top) for (var i = 0; i < DATA.top.length; i++) if (String(DATA.top[i].n).toLowerCase() === name.toLowerCase()) { Z.classList.remove('on'); openDeck(i, btn); return; }
    if (note) note.textContent = 'Opening ' + name + '\u2019s collection\u2026';
    find(name, null).then(function (ok) {
      if (ok) Z.classList.remove('on');
      else if (note) note.textContent = 'Couldn\u2019t open ' + name + '\u2019s collection right now.';
    });
  }
  function closeZoom() {
    Z.classList.remove('on'); Z.innerHTML = '';           /* stops the big foil video */
    var k = Z.dataset.k || '', sel = k.indexOf('le:') === 0 ? '.qbc[data-le="' + k.slice(3) + '"]' : '.qbc[data-k="' + (window.CSS && CSS.escape ? CSS.escape(k) : '') + '"]';
    var b = M && M.querySelector(sel); if (b) b.focus();
  }
  function openFromHash() {
    var h = decodeURIComponent(location.hash.slice(1));
    if (h === 'qbtop') { document.getElementById('qbtopx').open = true; return; }
    if (h.indexOf('qb-') === 0 && DATA) {
      var name = h.slice(3).toLowerCase(); for (var i = 0; i < DATA.top.length; i++) if (DATA.top[i].n.toLowerCase() === name) { document.getElementById('qbtopx').open = true; openDeck(i); return; }
      if (/^[a-z0-9_]{2,25}$/.test(name)) { root.scrollIntoView(); find(h.slice(3)); }   /* a collector outside the top ten (linked from their profile) */
    }
  }
  /* for the profile card: open any viewer's collection page from data it already has */
  window.DroogleQB = { find: find, open: function (u, from) {
    if (!u || !CARDS) return false; var c = {}, n = 0, le = null;
    for (var key in (u.c || {})) if (BYKEY[key] && +u.c[key] > 0) { c[key] = Math.floor(+u.c[key]); n++; }
    if (u.le && typeof u.le === 'object') { le = {}; for (var lk in u.le) if (LEBY[lk] && +u.le[lk] > 0) { le[lk] = Math.floor(+u.le[lk]); n++; } }
    if (!n) return false;
    var o = { n: String(u.n || '').slice(0, 40), s: +u.s || 0, r: String(u.r || '').slice(0, 60), qr: +u.qr || 0, c: c }; if (le) o.le = le;
    openUser(o, from); return true;
  } };
})();
