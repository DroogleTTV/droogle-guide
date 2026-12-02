/* Quest Archive (Andrew 2026-12-01: "4. Quest Archive"). Every week of Droo's Weekly Quests: the 9 quests, their level and
   EXP, and whether chat cleared them. Data: data/quest_archive.json, rebuilt by the Publish Dashboard workflow from the
   history of quest_state.json on the quest-data branch (.github/archive/quest_archive.py). Deep link: #questarchive.
   Also on the quests page (quests/index.html), under the map and quest log (Andrew 2026-12-01 19:37). */
(function () {
  'use strict';
  var root = document.getElementById('questarchive'); if (!root) return;
  var TYPES = {
    main: ['Main Quest', '#8fe04a', 'M9.6 2.5h4.8l-.9 12.6h-3zM12 17.2a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z'],
    side: ['Side Quest', '#5ec8ff', 'M12 1.8c-3.9 0-6.6 2.3-6.8 5.8h3.9c.2-1.6 1.3-2.6 2.8-2.6 1.6 0 2.7.9 2.7 2.3 0 1.2-.6 1.9-2.1 2.8-1.9 1.1-2.6 2.4-2.5 4.5v.9h3.8v-.7c0-1.3.4-1.9 2-2.8 1.8-1.1 3-2.6 3-4.9 0-3.3-2.8-5.3-6.8-5.3zM12.1 17.4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
    hunt_c: ['Hunt', '#ff5a6e', 'M12 2.2c-5 0-8.6 3.4-8.6 8 0 2.8 1.3 4.8 3.2 6v2.9c0 .8.6 1.4 1.4 1.4h1v-2.1h1.6v2.1h2.8v-2.1H15v2.1h1c.8 0 1.4-.6 1.4-1.4v-2.9c1.9-1.2 3.2-3.2 3.2-6 0-4.6-3.6-8-8.6-8zM8.3 9.2a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zm7.4 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM12 13.4l1.3 2.4h-2.6z'],
    hunt_b: ['Boss Hunt', '#ff3b54', 'M3 2.5l3.6 4.1A8.6 8.6 0 0 1 12 4.8c2 0 3.9.7 5.4 1.8L21 2.5l-.6 6.2c.5 1 .8 2.1.8 3.3 0 2.6-1.2 4.5-3 5.6v2.6c0 .8-.6 1.3-1.3 1.3h-1v-2h-1.5v2h-2.8v-2H9v2H8c-.7 0-1.3-.5-1.3-1.3v-2.6c-1.8-1.1-3-3-3-5.6 0-1.2.3-2.3.8-3.3zM8.6 10.4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6.8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
    gold: ['Gold Saucer', '#c792ff', 'M12 1.6l2.9 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.1l-6.3 3.7 1.6-7.1-5.4-4.8 7.2-.7z'],
    chocobo: ['Chocobo', '#ffd23f', 'M20.6 2.2c-6.9.3-12.2 4.6-13.8 11l-.7 2.9-2.8 4.5 1.3.9 2.9-4.3 2.9-.8c6.2-1.7 10-6.8 10.2-14.2zM9.4 13.6c1.6-3.4 4.2-6.1 7.6-7.9-2.6 2.2-4.6 4.8-6 8z'],
    treasure: ['Treasure', '#ff9f5a', 'M5 4.2h14c1.5 0 2.6 1.1 2.6 2.6v3.4H2.4V6.8C2.4 5.3 3.5 4.2 5 4.2zM2.4 11.6h7.8v1.9c0 .9.8 1.7 1.8 1.7s1.8-.8 1.8-1.7v-1.9h7.8v6.6c0 .9-.7 1.6-1.6 1.6H4c-.9 0-1.6-.7-1.6-1.6z']
  };
  var GRP = { main: 'Main Quests', side: 'Side Quests', hunt_c: 'Hunts', hunt_b: 'Boss Hunts', gold: 'Gold Saucer', chocobo: 'Chocobo', treasure: 'Treasure' };
  var ORDER = ['main', 'side', 'hunt_c', 'hunt_b', 'gold', 'chocobo', 'treasure'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SHOW_WEEKS = 4;
  function h(t, a, c) { var e = document.createElement(t); if (a) for (var k in a) { if (k === 'class') e.className = a[k]; else if (k === 'text') e.textContent = a[k]; else e.setAttribute(k, a[k]); } (c || []).forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); }); return e; }
  function n(x) { return Number(x || 0).toLocaleString('en-US'); }
  function T(q) { return TYPES[q.type] || TYPES.side; }
  function svg(path) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', path); p.setAttribute('fill', 'currentColor'); s.appendChild(p); return s; }
  function ico(q) { var t = T(q), i = h('span', { class: 'qai' }); i.style.setProperty('--c', t[1]); i.appendChild(svg(t[2])); return i; }
  function day(w, plus) { var p = w.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + (plus || 0))); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
  function sorted(qs) { return qs.slice().sort(function (a, b) { return ORDER.indexOf(a.type) - ORDER.indexOf(b.type); }); }
  // hunts are remembered by their monster; everything else by its quest
  function key(q) { return /^hunt/.test(q.type) ? q.type + ':' + q.name : q.id; }

  root.className = 'qar webonly';
  var sub = h('p', { text: 'Every week of Droo’s Weekly Quests: what was on the board and what chat cleared.' });
  var chev = h('span', { class: 'qachev' }); chev.innerHTML = '<svg viewBox="0 0 12 8"><path d="M1 1l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
  var badge = h('span', { class: 'qabadge' }); badge.appendChild(svg(TYPES.main[2]));
  var sum = h('summary', null, [badge, h('span', { class: 'qast' }, [h('h3', { text: 'Quest Archive' }), sub]), chev]);
  var stats = h('div', { class: 'qastats' });
  var tabs = h('div', { class: 'qatabs', role: 'tablist' });
  var pane = h('div', { class: 'qapane' });
  var det = h('details', { class: 'qax', id: 'qax' }, [sum, h('div', { class: 'qabody' }, [stats, tabs, pane])]);
  root.appendChild(det);
  var W = [], view = 'week', all = false;
  // Weeks and quest categories fold open/closed (Andrew 2026-12-01 19:33). This week starts open, everything else closed;
  // what the viewer opens or closes is remembered while they switch tabs.
  var OPEN = {};
  function fold(k, def, cls, head, body) {
    var chev = h('span', { class: 'qafch', 'aria-hidden': 'true' }); chev.innerHTML = '<svg viewBox="0 0 12 8"><path d="M1 1l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
    head.appendChild(chev);
    var d = h('details', { class: cls }, [h('summary', null, [head]), body]);
    d.open = k in OPEN ? OPEN[k] : def; d.addEventListener('toggle', function () { OPEN[k] = d.open; }); return d;
  }
  [['week', 'By Week'], ['quest', 'By Quest']].forEach(function (t) {
    var b = h('button', { class: 'qatab', type: 'button', role: 'tab', 'data-v': t[0] }, [t[1]]);
    b.onclick = function () { view = t[0]; draw(); }; tabs.appendChild(b);
  });
  function fromHash() { if (location.hash === '#questarchive') det.open = true; }
  window.addEventListener('hashchange', fromHash); fromHash();

  // the Dashboard loads data/…, the quests page (quests/) passes data-src="../data/quest_archive.json"
  fetch((root.getAttribute('data-src') || 'data/quest_archive.json') + '?x=' + Math.floor(Date.now() / 300000)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
    W = (j.weeks || []).filter(function (w) { return w.quests && w.quests.length; });
    var past = W.filter(function (w) { return !w.current; }), fin = 0, done = 0, perfect = 0;
    past.forEach(function (w) { var c = 0; w.quests.forEach(function (q) { fin++; if (q.status === 'done') { done++; c++; } }); if (c === w.quests.length) perfect++; });
    var cleared = 0; W.forEach(function (w) { w.quests.forEach(function (q) { if (q.status === 'done') cleared++; }); });
    sub.textContent = W.length + ' week' + (W.length === 1 ? '' : 's') + ' of quests so far: what was on the board and what chat cleared.';
    stats.innerHTML = '';
    [['Weeks', n(W.length)], ['Quests Cleared', n(cleared)], ['Clear Rate', fin ? Math.round(done / fin * 100) + '%' : '—'], ['Perfect Weeks', n(perfect)]]
      .forEach(function (s) { stats.appendChild(h('div', { class: 'qastat' }, [h('span', { text: s[0] }), h('b', { text: s[1] })])); });
    draw();
  }).catch(function () { pane.innerHTML = ''; pane.appendChild(h('p', { class: 'qaempty', text: 'The archive couldn’t load right now. Try again in a minute.' })); });

  function chip(q) {
    var s = q.status, t = s === 'done' ? 'Cleared' : s === 'fail' ? 'Failed' : (q.pct > 0 ? 'In Progress' : 'Not Started');
    return h('span', { class: 'qachip ' + (s === 'done' ? 'ok' : s === 'fail' ? 'no' : 'on') }, [t]);
  }
  function row(q, w) {
    var t = T(q), meta = t[0] + ' · Lv ' + q.lvl + (q.loc ? ' · ' + q.loc : '');
    var mid = h('span', { class: 'qamid' }, [h('b', { text: q.name }), h('small', { text: meta })]);
    if (q.status !== 'done' && q.prog) {                     // how close it got (failed) or where it stands (this week)
      var bar = h('span', { class: 'qabar' }, [h('i')]); bar.firstChild.style.width = Math.round(Math.max(0, Math.min(1, q.pct || 0)) * 100) + '%';
      mid.appendChild(h('span', { class: 'qaprog' }, [bar, h('em', { text: q.prog })]));
    }
    return h('div', { class: 'qarow' + (q.status === 'done' ? ' isdone' : '') }, [ico(q), mid, h('span', { class: 'qaexp' }, [n(q.exp), h('small', { text: ' EXP' })]), chip(q)]);
  }
  function weekCard(w) {
    var c = 0; w.quests.forEach(function (q) { if (q.status === 'done') c++; });
    var pips = h('span', { class: 'qapips', 'aria-hidden': 'true' });
    sorted(w.quests).forEach(function (q) { var p = h('i', { class: q.status === 'done' ? 'ok' : q.status === 'fail' ? 'no' : 'on' }); pips.appendChild(p); });
    var title = w.current ? 'This Week' : 'Week of ' + day(w.week);
    var tag = w.current ? h('span', { class: 'qawtag on', text: c + ' of ' + w.quests.length + ' cleared so far' })
      : h('span', { class: 'qawtag' + (c === w.quests.length ? ' gold' : ''), text: c === w.quests.length ? 'Perfect week! ' + c + '/' + c : c + ' of ' + w.quests.length + ' cleared' });
    var head = h('div', { class: 'qawh' }, [h('div', null, [h('h4', { text: title }), h('small', { text: day(w.week) + ' – ' + day(w.week, 7) })]), pips, tag]);
    var list = h('div', { class: 'qarows' }); sorted(w.quests).forEach(function (q) { list.appendChild(row(q, w)); });
    return fold('w:' + w.week, !!w.current, 'qaweek' + (w.current ? ' cur' : ''), head, list);
  }
  function byQuest() {
    var M = {}, L = [];
    W.slice().reverse().forEach(function (w) { w.quests.forEach(function (q) {
      var k = key(q), r = M[k]; if (!r) { r = M[k] = { q: q, runs: [] }; L.push(r); }
      r.q = q; r.runs.push({ w: w.week, s: q.status, lvl: q.lvl });
    }); });
    L.sort(function (a, b) { return ORDER.indexOf(a.q.type) - ORDER.indexOf(b.q.type) || b.runs.length - a.runs.length || a.q.name.localeCompare(b.q.name); });
    var box = h('div', { class: 'qabooks' }), G = {}, GO = [];
    L.forEach(function (r) {
      var q = r.q, cl = r.runs.filter(function (x) { return x.s === 'done'; }), best = 0;
      cl.forEach(function (x) { if (x.lvl > best) best = x.lvl; });
      var g = G[q.type]; if (!g) { g = G[q.type] = { q: q, rows: h('div', { class: 'qarows' }), n: 0, runs: 0, ok: 0 }; GO.push(g); }
      g.n++; g.ok += cl.length; r.runs.forEach(function (x) { if (x.s === 'done' || x.s === 'fail') g.runs++; });   // finished tries only
      var pips = h('span', { class: 'qapips sm' });
      r.runs.forEach(function (x) { pips.appendChild(h('i', { class: x.s === 'done' ? 'ok' : x.s === 'fail' ? 'no' : 'on', title: 'Week of ' + day(x.w) + ': Lv ' + x.lvl + ', ' + (x.s === 'done' ? 'cleared' : x.s === 'fail' ? 'failed' : 'this week') })); });
      var now = r.runs.some(function (x) { return x.s !== 'done' && x.s !== 'fail'; });
      var line = 'Drawn ' + r.runs.length + '× · Cleared ' + cl.length + '×' + (best ? ' · Best Lv ' + best : '') + (now ? ' · On the board now' : '');
      g.rows.appendChild(h('div', { class: 'qarow' }, [ico(q), h('span', { class: 'qamid' }, [h('b', { text: q.name }), h('small', { text: line })]), pips]));
    });
    GO.forEach(function (g) {
      var lab = GRP[g.q.type] || T(g.q)[0], what = /^hunt/.test(g.q.type) ? (g.n === 1 ? ' monster' : ' monsters') : (g.n === 1 ? ' quest' : ' quests');
      var head = h('div', { class: 'qach' }, [ico(g.q), h('span', { class: 'qamid' }, [h('b', { text: lab }), h('small', { text: g.n + what + (g.runs ? ' · cleared ' + g.ok + ' of ' + g.runs + (g.runs === 1 ? ' try' : ' tries') : ' · first one on the board now') })])]);
      box.appendChild(fold('c:' + g.q.type, false, 'qacat', head, g.rows));
    });
    return box;
  }
  function draw() {
    [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', b.getAttribute('data-v') === view ? 'true' : 'false'); });
    pane.innerHTML = '';
    if (!W.length) { pane.appendChild(h('p', { class: 'qaempty', text: 'No weeks in the archive yet.' })); return; }
    if (view === 'quest') { pane.appendChild(h('p', { class: 'qanote', text: 'Every quest that has made the board, and how chat did each time. Hunts are listed by monster.' })); pane.appendChild(byQuest()); return; }
    W.slice(0, all ? W.length : SHOW_WEEKS).forEach(function (w) { pane.appendChild(weekCard(w)); });
    if (W.length > SHOW_WEEKS) {
      var more = h('button', { class: 'qamore', type: 'button', text: all ? 'Show fewer weeks' : 'Show all ' + W.length + ' weeks' });
      more.onclick = function () { all = !all; draw(); }; pane.appendChild(more);
    }
  }
})();
