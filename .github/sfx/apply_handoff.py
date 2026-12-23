# Cloud side of the daily SFX website update (2026-12-23). Used by the scheduled task "Droogle SFX list -> website (cloud)".
#   python3 -I apply_handoff.py <repo> <handoff_dir> <YYYY-MM-DD>
# <handoff_dir> holds handoff.json and payload_<k>.json, as written by guide_sfx/handoff.py on Andrew's PC and copied
# from the private "SFX publish handoff" artifact. Writes each changed file into the repo (md5-checked), removes the
# audio files the handoff lists as removed (only under sfx/a/), and prints one JSON line. Commit/push is done by the task.
import json, os, sys, hashlib, base64
repo, hd, day = sys.argv[1], sys.argv[2], sys.argv[3]
info = json.load(open(os.path.join(hd, 'handoff.json'), encoding='utf-8'))
if info.get('day') != day:
    print(json.dumps({'status': 'stale', 'handoff_day': info.get('day')})); sys.exit(0)
data = {}
for i in range(1, info.get('parts', 0) + 1):
    data.update(json.load(open(os.path.join(hd, 'payload_%d.json' % i))))
wrote, removed = [], []
for k in info['changed']:
    assert k.startswith('sfx/') and '..' not in k, 'bad path ' + k
    b = base64.b64decode(data[k])
    assert hashlib.md5(b).hexdigest() == info['md5'][k], 'md5 mismatch ' + k
    p = os.path.join(repo, k); os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p) or open(p, 'rb').read() != b:
        open(p, 'wb').write(b); wrote.append(k)
for k in info['removed']:
    assert k.startswith('sfx/a/') and '..' not in k, 'bad path ' + k
    p = os.path.join(repo, k)
    if os.path.exists(p): os.remove(p); removed.append(k)
print(json.dumps({'status': 'ok', 'wrote': wrote, 'removed': removed, 'new': info.get('new', []), 'log': info.get('log', [])}))
