#!/usr/bin/env python3
"""Games Completed: update the live Dashboard IN PLACE (Andrew 2026-12-02: never wipe or regenerate the site for this).
Reads Andrew's list and the build data, then rewrites only:
  index.html  - the rows of the Games Completed section (#played), its three stat cards, and one patch note
  games.json  - {title: {d, est}} last-streamed dates (also read by the OBS overlay)
  ext/games.json - the Twitch panel list [{i, n, s, a, d, e}]
Box art must already be in REPO/img/gc/<slug>.jpg (a title without art gets a lettered placeholder).
  python3 gc_update.py REPO TXT LAST_JSON ART_JSON "Dec 7"     (the last argument = today's patch-note date, "Mon D")
Prints what changed; prints "no changes" and writes nothing when the list, scores and dates are all the same."""
import sys, os, re, json, html, colorsys
REPO, TXT, LAST, ART, DAY = sys.argv[1:6]
lines = open(TXT, encoding='utf-8-sig').read().splitlines()
GC = []
for l in lines:
    m = re.match(r'^\s*(.+?)\s+-\s+(\d+(?:\.\d+)?)\s*$', l)
    if m: GC.append((m.group(1), float(m.group(2))))
last = json.load(open(LAST, encoding='utf-8')); art = json.load(open(ART, encoding='utf-8'))
def col(s, a=1):
    t = max(0.0, min(1.0, (s - 4) / 6)) ** 1.4
    r, g, b = colorsys.hls_to_rgb(t * 130 / 360, 0.53, 0.82)
    return 'rgba(%d,%d,%d,%s)' % (r * 255, g * 255, b * 255, a)
def has_art(n):
    a = art.get(n, {}).get('img'); return a if a and os.path.exists(os.path.join(REPO, 'img/gc/%s.jpg' % a)) else None
MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
def row(i, n, s):
    a = art.get(n, {}); img = has_art(n)
    im = ('<img loading="lazy" src="img/gc/%s.jpg" alt="">' % img) if img else '<span class="gcph">%s</span>' % html.escape(n[:1])
    k = (n + ' ' + a.get('k', '')).lower().replace('tloz', 'the legend of zelda').replace(' pr', ' pixel remaster').replace('ffvii', 'final fantasy vii')
    v = last.get(n); dk = v['d'] if v else ''
    dt = (('~' if v.get('est') else '') + MON[int(v['d'][5:7]) - 1] + ' ' + v['d'][:4]) if v else ''
    return ('<div class="gc" data-i="%d" data-s="%g" data-d="%s" data-k="%s" style="--c:%s;--c2:%s"><span class="gcn">%d</span>%s<span class="gct">%s%s</span>'
            '<span class="gcr"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="18" class="t"/><circle cx="21" cy="21" r="18" class="v" stroke-dasharray="%.1f 200"/></svg><b>%g</b></span></div>') % (
        i, s, dk, html.escape(k, quote=True), col(s), col(s, 0.16), i, im, html.escape(n), ('<small>Last streamed %s</small>' % dt) if dt else '', 113.1 * s / 10, s)
# what changed, against the published Twitch panel list
old = json.load(open(os.path.join(REPO, 'ext/games.json'), encoding='utf-8'))
olds = {o['n']: o['s'] for o in old}; oldd = {o['n']: (o.get('d'), bool(o.get('e'))) for o in old}
new_t = [(n, s) for n, s in GC if n not in olds]
resc = [(n, s) for n, s in GC if n in olds and float(olds[n]) != s]
dates = [n for n, _ in GC if n in oldd and last.get(n) and oldd[n] != (last[n]['d'], bool(last[n].get('est')))]
if not new_t and not resc and not dates and len(GC) == len(old): print('no changes'); sys.exit(0)
# index.html: rows (22 on the first list, then 28 per list), stats, patch note
P = os.path.join(REPO, 'index.html'); doc = open(P, encoding='utf-8').read()
i0 = doc.find('<section class="sec" id="played"'); j0 = doc.find('</section>', i0); assert i0 > 0 and j0 > i0
sec = doc[i0:j0]
BL = re.compile(r'<div class="gcl" style="grid-template-rows:repeat\(\d+,auto\)">(?:<div class="gc" [^>]*>.*?</div>)*</div>', re.S)
blocks = list(BL.finditer(sec)); assert blocks, 'no game lists found'
items = [(i + 1, n, s) for i, (n, s) in enumerate(GC)]
chunks = [items[:22]] + [items[j:j + 28] for j in range(22, len(items), 28)]
def gcl(ch): return '<div class="gcl" style="grid-template-rows:repeat(%d,auto)">%s</div>' % (-(-len(ch) // 2), ''.join(row(*x) for x in ch))
out, prev = [], 0
for bi, b in enumerate(blocks):
    out.append(sec[prev:b.start()]); out.append(gcl(chunks[bi]) if bi < len(chunks) else ''); prev = b.end()
for ci in range(len(blocks), len(chunks)): out.append('<a id="played%d"></a>' % (ci + 1) + gcl(chunks[ci]))
out.append(sec[prev:]); sec = ''.join(out)
avg = sum(s for _, s in GC) / len(GC); tens = sum(1 for _, s in GC if s >= 10)
sec, n1 = re.subn(r'<div class="card"><b>\d+</b><span>games completed</span>', '<div class="card"><b>%d</b><span>games completed</span>' % len(GC), sec)
sec, n2 = re.subn(r'<b>[\d.]+</b><span>average score</span>', '<b>%.1f</b><span>average score</span>' % avg, sec)
sec, n3 = re.subn(r'<b>\d+</b><span>perfect 10s</span>', '<b>%d</b><span>perfect 10s</span>' % tens, sec)
assert n1 == n2 == n3 == 1, (n1, n2, n3)
doc = doc[:i0] + sec + doc[j0:]
parts = ['<b>%s</b> (%g/10)' % (html.escape(n), s) for n, s in new_t] + ['<b>%s</b> re-rated to %g/10' % (html.escape(n), s) for n, s in resc]
if parts:
    lead = 'Added to <b>Games Completed</b>: ' if new_t else '<b>Games Completed</b>: '
    note = lead + ', '.join(parts) + '. <a class="back" href="#played">List &#9656;</a>'
    m = re.search(r'<table class="upd tight"><tr><td class="d">', doc); assert m, 'no patch notes table'
    doc = doc[:m.end() - len('<tr><td class="d">')] + '<tr><td class="d">%s</td><td>%s</td></tr>' % (DAY, note) + doc[m.end() - len('<tr><td class="d">'):]
open(P + '.new', 'w', encoding='utf-8').write(doc); os.replace(P + '.new', P)
# games.json and ext/games.json
gj = {n: {'d': last[n]['d'], 'est': bool(last[n].get('est'))} for n, _ in GC if n in last}
open(os.path.join(REPO, 'games.json'), 'w', encoding='utf-8').write(json.dumps(gj, ensure_ascii=False, indent=1))
ext = []
for i, (n, s) in enumerate(GC):
    r = dict(i=i + 1, n=n, s=int(s) if s == int(s) else s); a = has_art(n)
    if a: r['a'] = a
    v = last.get(n)
    if v:
        r['d'] = v['d']
        if v.get('est'): r['e'] = 1
    ext.append(r)
open(os.path.join(REPO, 'ext/games.json'), 'w', encoding='utf-8').write(json.dumps(ext, ensure_ascii=False, separators=(',', ':')))
print('games', len(GC), '| new', [n for n, _ in new_t], '| re-rated', resc, '| dates changed', dates, '| patch note', bool(parts))
