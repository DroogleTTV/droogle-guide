/* Item & Summon Codex (mockup 2026-12-01): every spell, item, status, summon and big event of the Droogle RPG in one FF-style item menu.
   Data: codex/codex.json (built by make_codex.py from the Dashboard's tables + SAMMI's attack-item formula). Deep link: #cx-<id>. */
(function () {
  'use strict';
  var root = document.getElementById('codex'); if (!root) return;
  var D = [], BY = {}, cat = 'all', els = {}, q = '', cur = null, dlg = null;
  var CATS = [['all', 'All'], ['spell', 'Spells'], ['heal', 'Healing'], ['cure', 'Status Cures'], ['ward', 'Wards & Buffs'], ['attack', 'Attack Items'],
              ['status', 'Status Ailments'], ['summon', 'Summons'], ['event', 'Big Events'], ['choco', 'Chocobo']];
  var CATN = {}; CATS.forEach(function (c) { CATN[c[0]] = c[1]; });
  var ELS = [['fire', 'Fire'], ['water', 'Water'], ['thunder', 'Lightning'], ['ice', 'Ice'], ['wind', 'Wind']];
  var ELN = {}; ELS.forEach(function (e) { ELN[e[0]] = e[1]; });
  var OVERKILL = 2.5;   // Andrew 2026-12-01: an Overkill is damage >= 2.5x the HP he had left (summons too)
  function h(t, a, c) { var e = document.createElement(t); if (a) for (var k in a) { if (k === 'class') e.className = a[k]; else if (k === 'text') e.textContent = a[k]; else e.setAttribute(k, a[k]); } (c || []).forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); }); return e; }
  function n(x) { return Number(x).toLocaleString('en-US'); }
  function ico(e, cls) { return e.icon ? h('img', { class: cls || 'i', src: e.icon, alt: '', loading: 'lazy' }) : h('span', { class: 'cxmono', text: e.name.charAt(0) }); }
  function costShort(e) {
    var c = e.cost; if (!c) return h('span', { class: 'c' }, [h('small', { text: 'status' })]);
    if (c.k === 'pp') return h('span', { class: 'c' }, [n(c.n), h('small', { text: 'PP' })]);
    if (c.k === 'gil') return h('span', { class: 'c' }, [n(c.n), h('small', { text: 'Gil' })]);
    if (c.k === 'tip') return h('span', { class: 'c' }, ['$' + c.usd]);
    return h('span', { class: 'c' }, [h('small', { text: c.k === 'stagger' ? '$33.33+' : c.k === 'limit' ? 'Limit' : '—' })]);
  }

  root.className = 'cxr webonly';
  var fan = h('span', { class: 'cxfan' });
  [['img/it_potion.png', -8, 4], ['img/it_phoenix_down.png', -3, 0], ['img/it_elixir.png', 2, -3], ['img/it_bomb_core.png', 6, 0], ['img/it_remedy.png', 10, 4]]
    .forEach(function (f) { var i = h('img', { src: f[0], alt: '' }); i.style.setProperty('--r', f[1] + 'deg'); i.style.setProperty('--y', f[2] + 'px'); fan.appendChild(i); });
  var sub = h('p', { text: 'Every spell, item, status, summon and big event: what it costs, what it does and what counters it.' });
  var chev = h('span', { class: 'cxchev' }); chev.innerHTML = '<svg viewBox="0 0 12 8"><path d="M1 1l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
  var sum = h('summary', null, [fan, h('span', { class: 'cxst' }, [h('h3', { text: 'Item & Summon Codex' }), sub]), chev]);
  var search = h('input', { type: 'search', placeholder: 'Search: Poison, Shiva…', 'aria-label': 'Search the Codex' });
  var sIco = h('span'); sIco.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg>';
  var elbar = h('div', { class: 'cxels', role: 'group', 'aria-label': 'Element' });
  ELS.forEach(function (e) { var b = h('button', { class: 'cxel', type: 'button', 'aria-pressed': 'false', title: e[1], 'aria-label': e[1] }, [h('img', { src: 'img/el_' + e[0] + '.png', alt: '' })]);
    b.onclick = function () { els[e[0]] = !els[e[0]]; b.setAttribute('aria-pressed', els[e[0]] ? 'true' : 'false'); render(); }; elbar.appendChild(b); });
  var chips = h('div', { class: 'cxchips' });
  var list = h('div', { class: 'cxlist', role: 'listbox', 'aria-label': 'Codex entries' });
  var desc = h('div', { class: 'cxdesc', 'aria-live': 'polite' });
  var body = h('div', { class: 'cxbody' }, [h('div', { class: 'cxtools' }, [h('label', { class: 'cxsearch' }, [sIco.firstChild, search]), elbar]), chips, h('div', { class: 'cxpane' }, [list, desc])]);
  var det = h('details', { class: 'cxx', id: 'cxx' }, [sum, body]);
  root.appendChild(det);
  search.addEventListener('input', function () { q = search.value.trim().toLowerCase(); render(); });

  fetch('codex/codex.json?v=m3').then(function (r) { return r.json(); }).then(function (j) {
    D = j.entries; D.forEach(function (e) { BY[e.id] = e; });
    sub.textContent = D.length + ' spells, items, statuses and summons: what each one costs, what it does and what counters it.';
    render(); show(BY.bomb_core, true); fromHash();
    window.addEventListener('hashchange', fromHash);
  });
  function fromHash() { var m = /^#cx-(.+)$/.exec(location.hash); if (location.hash === '#codex' || m) det.open = true; if (m && BY[m[1]]) show(BY[m[1]]); }

  function match(e) {
    if (cat !== 'all' && e.cat !== cat) return false;
    var on = Object.keys(els).filter(function (k) { return els[k]; });
    if (on.length && !(e.els || []).some(function (x) { return on.indexOf(x) >= 0; })) return false;
    if (q) { var s = (e.name + ' ' + e.short + ' ' + (e.note || '') + ' ' + CATN[e.cat] + ' ' + (e.els || []).map(function (x) { return ELN[x]; }).join(' ')).toLowerCase(); if (s.indexOf(q) < 0) return false; }
    return true;
  }
  function render() {
    chips.innerHTML = '';
    CATS.forEach(function (c) {
      var cnt = D.filter(function (e) { return c[0] === 'all' || e.cat === c[0]; }).length;
      var b = h('button', { class: 'cxchip', type: 'button', 'aria-pressed': cat === c[0] ? 'true' : 'false' }, [c[1], h('b', { text: String(cnt) })]);
      b.onclick = function () { cat = c[0]; render(); }; chips.appendChild(b);
    });
    list.innerHTML = ''; var shown = D.filter(match), last = null;
    if (!shown.length) list.appendChild(h('div', { class: 'cxempty', text: 'Nothing matches. Try another word or clear the element filter.' }));
    shown.forEach(function (e) {
      if (cat === 'all' && e.cat !== last) { list.appendChild(h('div', { class: 'cxgrp', text: CATN[e.cat] })); last = e.cat; }
      var r = h('button', { class: 'cxrow', type: 'button', role: 'option', 'aria-current': cur === e ? 'true' : 'false', 'data-id': e.id }, [ico(e), h('span', { class: 'n', text: e.name }), costShort(e)]);
      r.onclick = function () { show(e); if (matchMedia('(max-width:860px)').matches) openSheet(); };
      list.appendChild(r);
    });
  }
  function link(id) { var e = BY[id]; if (!e) return null; var b = h('button', { class: 'cxlink', type: 'button' }, [ico(e, ''), e.name]); b.onclick = function () { show(e); }; return b; }
  function rel(title, ids) { if (!ids || !ids.length) return null; return h('div', { class: 'cxrel' }, [h('h5', { text: title }), h('div', { class: 'cxlinks' }, ids.map(link))]); }
  function costLine(e) {
    var c = e.cost; if (!c) return h('p', { class: 'cxcost', text: 'A status ailment. See what causes it and what cures it below.' });
    if (c.k === 'pp') return h('p', { class: 'cxcost' }, [h('b', { text: n(c.n) }), ' Pom Poms · redeem ', h('span', { class: 'cp', text: e.name }), e.mp ? ' · uses ' + e.mp + ' MP' : '']);
    if (c.k === 'gil') return h('p', { class: 'cxcost' }, [h('b', { text: n(c.n) }), ' Gil · buy it in the Item Shop, then redeem ', h('span', { class: 'cp', text: e.cat === 'attack' ? 'Use Attack Item' : 'Use Healing Item' })]);
    if (c.k === 'tip') return h('p', { class: 'cxcost' }, ['Tip ', h('b', { text: '$' + c.usd }), ' or cheer ', h('b', { text: n(c.bits) }), ' bits']);
    if (c.k === 'limit') return h('p', { class: 'cxcost', text: 'Fills from damage: 15,000 fills the Limit gauge.' });
    if (c.k === 'free') return h('p', { class: 'cxcost', text: 'Happens on its own when a hit is big enough.' });
    return null;
  }
  function stats(e) {
    var s = [];
    if (e.dmg) s.push(['Damage', n(e.dmg[0]) + '–' + n(e.dmg[1])]);
    if (e.dur) s.push(['Lasts', e.dur]);
    if (e.mp) s.push(['MP', e.mp]);
    if (e.calc && e.calc.boost) s.push(['Each !boost', '+' + e.calc.boost[0] + (e.calc.boost[1] !== e.calc.boost[0] ? ' (+' + e.calc.boost[1] + ' weak)' : '')], ['Max boosts', e.calc.boost[2]]);
    else if (e.boost) s.push(['Boost', '!boost']);
    if (!s.length) return null;
    return h('div', { class: 'cxstats' }, s.map(function (x) { return h('div', { class: 'cxstat' }, [h('span', { text: x[0] }), h('b', { text: String(x[1]) })]); }));
  }
  function calc(e) {
    var C = e.calc; if (!C) return null;
    var el = C.el, mode = 'normal', shield = false, hp = 9999, boosts = C.boost ? C.boost[2] : 0;
    var box = h('div', { class: 'cxcalc' }, [h('h5', { text: 'Damage calculator' })]);
    if (el) {
      box.appendChild(h('div', null, [h('span', { style: 'font-size:13.5px;color:#c7d2e8;margin-right:8px',
        text: el === 'random' ? 'Droogle’s defense against the element it rolls' : 'Droogle’s ' + ELN[el] + ' defense' })]));
      var seg = h('div', { class: 'cxseg', role: 'group', 'aria-label': 'Elemental defense' });
      var lab = C.boost ? [['weak', 'Weak'], ['normal', 'Normal'], ['ward', 'Ward Potion']] : [['weak', 'Weak ×1.5'], ['normal', 'Normal'], ['ward', 'Ward Potion ×½']];
      lab.forEach(function (m) {
        var b = h('button', { type: 'button', 'aria-pressed': m[0] === mode ? 'true' : 'false', text: m[1] });
        b.onclick = function () { mode = m[0]; [].forEach.call(seg.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); upd(); };
        seg.appendChild(b);
      });
      box.appendChild(seg);
    }
    if (C.shield) { var cb = h('input', { type: 'checkbox' }); cb.onchange = function () { shield = cb.checked; upd(); }; box.appendChild(h('label', { class: 'cxtog' }, [cb, 'Carbuncle’s shield is up'])); }
    if (C.boost) {
      var br = h('input', { type: 'range', min: '0', max: String(C.boost[2]), value: String(boosts), 'aria-label': 'Boosts' }), bo = h('output', { text: String(boosts) });
      br.oninput = function () { boosts = +br.value; bo.textContent = boosts; upd(); };
      box.appendChild(h('div', { class: 'cxhp' }, ['!boost', br, bo]));
    }
    var rng = h('input', { type: 'range', min: '1', max: '9999', value: '9999', 'aria-label': 'Droogle’s HP' }), out = h('output', { text: '9,999' });
    rng.oninput = function () { hp = +rng.value; out.textContent = n(hp); upd(); };
    box.appendChild(h('div', { class: 'cxhp' }, ['HP left', rng, out]));
    var r1 = h('b'), r2 = h('b'), r3 = h('b'), d2 = h('div'), d3 = h('div'), hint = h('p', { class: 'cxhint' });
    d2.appendChild(h('span', { text: 'KO chance' })); d2.appendChild(r2); d3.appendChild(h('span', { text: 'Overkill' })); d3.appendChild(r3);
    box.appendChild(h('div', { class: 'cxres' }, [h('div', null, [h('span', { text: 'Hits for' }), r1]), d2, d3]));
    box.appendChild(hint);
    /* SAMMI's math. Attack / Meteor / attack items: /4 under the shield, then /2 through a Ward or x1.5 into a weakness.
       Summons: base roll + boosts (the element only changes the boost part), then the shield cuts the whole hit /4. Graviball: half (a quarter) of his HP. */
    function f(x) {
      if (C.grav) return Math.ceil(hp / (shield ? 4 : 2));
      if (C.boost) {
        var per = mode === 'weak' ? C.boost[1] : C.boost[0], div = mode === 'ward' ? 2 : 1;
        return Math.ceil((x + boosts * per / div) / (shield ? 4 : 1));
      }
      var a = shield ? Math.ceil(x / 4) : x;
      return mode === 'ward' ? Math.ceil(a / 2) : mode === 'weak' ? Math.ceil(a * 1.5) : a;
    }
    function upd() {
      var lo = f(e.dmg ? e.dmg[0] : 0), hi = f(e.dmg ? e.dmg[1] : 0);
      r1.textContent = lo === hi ? n(lo) : n(lo) + '–' + n(hi);
      var ko = hi < hp ? 0 : lo >= hp ? 100 : Math.round((hi - hp + 1) / (hi - lo + 1) * 100);
      r2.textContent = ko + '%'; d2.className = ko ? 'ko' : '';
      var gateOk = !C.gate || hp < C.gate, ok = gateOk && hi >= OVERKILL * hp;
      r3.textContent = ok ? 'Yes!' : 'No'; d3.className = ok ? 'ok' : '';
      var okHp = Math.floor(hi / OVERKILL); if (C.gate) okHp = Math.min(okHp, C.gate - 1);
      hint.textContent = C.grav ? 'Graviball only ever takes part of what’s left, so it can’t KO or Overkill.'
        : ok ? 'A big enough roll here is an OVERKILL: bonus nuts for the attacker.'
        : 'Overkill needs ' + OVERKILL + '× his HP in one hit: Droogle at ' + n(okHp) + ' HP or less with this setup' + (C.gate ? ' (summons only below 1,000 HP).' : '.');
    }
    upd(); return box;
  }
  function fill(box, e) {
    box.innerHTML = '';
    var tags = h('div', { class: 'cxtags' }, [h('span', { class: 'cxtag ' + e.tag, text: e.tag }), h('span', { style: 'font-size:12.5px;color:#9fb3e6', text: CATN[e.cat] })]);
    (e.els || []).forEach(function (x) { tags.appendChild(h('img', { src: 'img/el_' + x + '.png', alt: ELN[x], title: ELN[x] })); });
    box.appendChild(h('div', { class: 'cxhd' }, [ico(e, 'big'), h('div', null, [h('h4', { text: e.name }), tags])]));
    box.appendChild(costLine(e) || h('span'));
    box.appendChild(h('p', { class: 'cxtxt', text: e.short }));
    if (e.dmgNote) box.appendChild(h('p', { class: 'cxnote', text: 'Damage ' + n(e.dmg[0]) + '–' + n(e.dmg[1]) + ', ' + e.dmgNote + '.' }));
    if (e.note) box.appendChild(h('p', { class: 'cxnote', text: e.note }));
    [stats(e), rel('Cured by', e.curedBy), rel('Cures', e.cures), rel('Caused by', e.causedBy), rel('Causes', e.causes), rel('See also', e.related), calc(e)]
      .forEach(function (x) { if (x) box.appendChild(x); });
  }
  function show(e, quiet) {
    cur = e; fill(desc, e); if (dlg && dlg.open) fill(dlg.firstChild, e), dlg.firstChild.insertBefore(closeBtn(), dlg.firstChild.firstChild);
    [].forEach.call(list.querySelectorAll('.cxrow'), function (r) { r.setAttribute('aria-current', r.getAttribute('data-id') === e.id ? 'true' : 'false'); });
    if (!quiet && location.hash !== '#cx-' + e.id) try { history.replaceState(null, '', '#cx-' + e.id); } catch (x) {}
  }
  function closeBtn() { var b = h('button', { class: 'cxclose', type: 'button', 'aria-label': 'Close', text: '×' }); b.onclick = function () { dlg.close(); }; return b; }
  function openSheet() {
    if (!dlg) { dlg = h('dialog', { class: 'cxd cxr' }, [h('div', { class: 'cxdesc' })]); document.body.appendChild(dlg);
      dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); }); }
    fill(dlg.firstChild, cur); dlg.firstChild.insertBefore(closeBtn(), dlg.firstChild.firstChild); dlg.showModal();
  }
})();
