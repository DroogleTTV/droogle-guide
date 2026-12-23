# Last-streamed date for every game on Andrew's completed list, from SullyGnome's record of the Droogle channel
# (channel id 5692, tracked since 2015). Writes games/last.json {title: {"d": "YYYY-MM-DD", "est": bool}}.
#   python3 lastplayed.py          refresh this year + last year from SullyGnome, then compute
#   python3 lastplayed.py --cached use games/streams.json as is
# games/twitch.json maps each title to its Twitch category ("cat"). Optional per title:
#   "slug": match the category by its Twitch slug instead of its name (two categories can share a name, e.g. the
#          original Ocarina of Time and its 2026 remake);
#   "run": a fixed date (a shared category, e.g. the Mass Effect Legendary Edition or Witcher 3 DLCs, where the
#          category's latest stream may be a different game); "est": an estimate for games streamed in the generic
#          "Retro" category (SullyGnome has no stream titles), shown with a ~.
import json, sys, os, html, time, re, urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo
D = os.path.dirname(os.path.abspath(__file__)); ET = ZoneInfo('America/New_York')
def fetch_year(y):
    H = {'User-Agent': 'Mozilla/5.0', 'X-Requested-With': 'XMLHttpRequest', 'Referer': 'https://sullygnome.com/channel/droogle/streams'}
    out, start = [], 0
    while True:
        u = 'https://sullygnome.com/api/tables/channeltables/streams/%d/5692/%%20/1/1/desc/%d/100' % (y, start)
        d = json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=30))
        out += d['data']; start += 100
        if start >= d['recordsTotal']: return out
        time.sleep(0.6)
S = json.load(open(os.path.join(D, 'streams.json')))
if '--cached' not in sys.argv:
    now = datetime.now(ET).year
    fresh = []
    for y in (now - 1, now): fresh += fetch_year(y)
    ids = {s['streamId'] for s in fresh}
    S = [s for s in S if s['streamId'] not in ids and s['startDateTime'][:4] not in (str(now - 1), str(now))] + fresh
    json.dump(S, open(os.path.join(D, 'streams.json'), 'w'))
cats, slugs = {}, {}
for s in S:
    p = s['gamesplayed'].split('|'); t = datetime.fromisoformat(s['startDateTime'].replace('Z', '+00:00')).astimezone(ET).date().isoformat()
    for i in range(0, len(p) - 2, 3):
        n = html.unescape(p[i]).strip(); cats[n] = max(cats.get(n, ''), t); slugs[p[i+1]] = max(slugs.get(p[i+1], ''), t)
norm = lambda x: re.sub(r'[^a-z0-9]+', '', x.lower())
NC = {norm(k): k for k in cats}
T = json.load(open(os.path.join(D, 'twitch.json'), encoding='utf-8'))
games = [m.group(1) for m in (re.match(r'^\s*(.+?)\s+-\s+\d+(?:\.\d+)?\s*$', l) for l in open(os.path.join(D, 'gamescompleted.txt'), encoding='utf-8-sig').read().splitlines()) if m]
out, missing = {}, []
for g in games:
    v = T.get(g)
    if v is None and norm(g) in NC: v = T[g] = {'cat': NC[norm(g)]}      # new title that matches a category exactly
    if v is None: missing.append(g); continue
    cl = (slugs.get(v['slug']) if 'slug' in v else cats.get(v['cat'].strip())) if v['cat'] != 'Retro' else None
    if 'run' in v: out[g] = {'d': v['run'], 'est': 'est' in v}
    elif 'est' in v:
        d = max(v['est'], cl or ''); out[g] = {'d': d, 'est': d == v['est']}
    elif cl: out[g] = {'d': cl, 'est': False}
    else: missing.append(g)
json.dump(T, open(os.path.join(D, 'twitch.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(out, open(os.path.join(D, 'last.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('dated', len(out), 'of', len(games), '| no date:', missing)
