#!/usr/bin/env python3
"""Games Completed: box art for any listed title that has none yet.
  python3 gc_art.py REPO          (uses REPO/.github/games/data/{gamescompleted.txt,twitch.json,streams.json,art.json})
For each title missing from art.json, or whose REPO/img/gc/<slug>.jpg is missing: take its Twitch category's box art
from the SullyGnome stream cache (the -136x190 URL with -300x400), cover-crop to 150x200, JPEG q84, save it as
img/gc/<slug>.jpg (slug = title lowercased, non-alphanumerics to '-') and add {"img": slug, "k": ""} to art.json.
Titles it can't find art for are listed and left alone (the page shows a letter).
Prints one line per new image ("art <slug>") and a final "art: N new, M without art: [...]"."""
import sys, os, re, json, html, io, urllib.request
from PIL import Image
REPO = sys.argv[1]; D = os.path.join(REPO, '.github/games/data')
games = [m.group(1) for m in (re.match(r'^\s*(.+?)\s+-\s+\d+(?:\.\d+)?\s*$', l)
         for l in open(os.path.join(D, 'gamescompleted.txt'), encoding='utf-8-sig').read().splitlines()) if m]
art = json.load(open(os.path.join(D, 'art.json'), encoding='utf-8'))
T = json.load(open(os.path.join(D, 'twitch.json'), encoding='utf-8'))
S = json.load(open(os.path.join(D, 'streams.json')))
byname, byslug = {}, {}
for s in sorted(S, key=lambda s: s['startDateTime']):          # newest stream wins
    p = s['gamesplayed'].split('|')
    for i in range(0, len(p) - 2, 3):
        byname[html.unescape(p[i]).strip()] = p[i + 2]; byslug[p[i + 1]] = p[i + 2]
norm = lambda x: re.sub(r'[^a-z0-9]+', '', x.lower()); NB = {norm(k): v for k, v in byname.items()}
slugify = lambda t: re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
new, none = [], []
for g in games:
    a = art.get(g, {}).get('img')
    if a and os.path.exists(os.path.join(REPO, 'img/gc/%s.jpg' % a)): continue
    v = T.get(g, {})
    url = byslug.get(v['slug']) if 'slug' in v else byname.get(v.get('cat', '').strip()) or NB.get(norm(g))
    if not url or v.get('cat') == 'Retro': none.append(g); continue
    url = url.replace('-136x190', '-300x400')
    try:
        im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read())).convert('RGB')
    except Exception as e:
        none.append(g); print('art failed', g, e); continue
    W, H = im.size; r = 150 / 200
    if W / H > r: nw = int(H * r); im = im.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
    else: nh = int(W / r); im = im.crop((0, (H - nh) // 2, W, (H - nh) // 2 + nh))
    slug = a or slugify(g)
    im.resize((150, 200), Image.LANCZOS).save(os.path.join(REPO, 'img/gc/%s.jpg' % slug), 'JPEG', quality=84)
    art.setdefault(g, {'img': slug, 'k': ''})['img'] = slug; new.append(slug); print('art', slug)
if new: json.dump(art, open(os.path.join(D, 'art.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('art: %d new, %d without art: %s' % (len(new), len(none), none))
