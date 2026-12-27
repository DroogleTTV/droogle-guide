#!/usr/bin/env python3
"""Quest Archive data (Andrew 2026-12-01: "4. Quest Archive"). Run by the Publish Dashboard workflow on a full-history
checkout of the quest-data branch. The Quest Engine pushes quest_state.json there all week, so the newest snapshot of
each week is that week's final board. Writes data/quest_archive.json:
  {"built": epoch, "weeks": [{"week": "2026-11-30", "current": true, "quests": [{id,type,name,loc,lvl,exp,status,prog,pct}]}]}
Status in a finished week: "done" or "fail" (anything still open when the week rolled over failed, as in history.tsv).
  python3 quest_archive.py LIVE_DIR OUT_FILE"""
import json, subprocess, sys, time
live, out = sys.argv[1], sys.argv[2]
# weeks that don't count: 2026-12-21 was reset after the Sunday stream was cancelled (Andrew 2026-12-27), its quests start over the week after
VOID = {'2026-12-21'}
git = lambda *a: subprocess.run(['git', '-C', live] + list(a), capture_output=True, text=True, check=True).stdout
weeks = {}                                     # week -> (commit time, state)
for line in git('log', '--format=%H %ct', '--', 'quest_state.json').split('\n'):
    if not line.strip(): continue
    h, t = line.split()
    try: d = json.loads(git('show', h + ':quest_state.json'))
    except Exception: continue
    w = d.get('week') or ''
    if len(w) != 10 or w in VOID or not d.get('quests'): continue
    if w not in weeks or int(t) > weeks[w][0]: weeks[w] = (int(t), d)
order = sorted(weeks, reverse=True)
res = []
for i, w in enumerate(order):
    d = weeks[w][1]; cur = i == 0
    qs = []
    for q in d['quests']:
        st = q.get('status') or 'open'
        if not cur and st != 'done': st = 'fail'
        qs.append({k: q.get(k) for k in ('id', 'type', 'name', 'loc', 'lvl', 'exp', 'prog', 'pct')} | {'status': st})
    res.append({'week': w, 'current': cur, 'quests': qs})
json.dump({'built': int(time.time()), 'weeks': res}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('quest archive:', len(res), 'weeks ->', out)
