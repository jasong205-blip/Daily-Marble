"""The old review videos already in Supabase (public bucket "daily"): what is there, how big it is, and what could go.
   A PREVIEW BY DEFAULT: it only reads and prints. Every video that was posted is on YouTube for good; these are spare copies.
     python3 retention.py                          the list, with a total and a confirm code
     python3 retention.py --delete --confirm CODE  removes exactly that list. The code changes if the list changes, so what you
                                                   approved is what goes. Never run this without the owner's clear yes.
     python3 retention.py --auto                   every night (the owner approved this on Dec 25 2026): keeps the last two days always, and up to
                                                   seven while they fit in ROOM. The free plan has 1 GB for everything
   Kept, always: every .json (stats, captions, YouTube ids, the cups), pictures, anything newer than KEEP_DAYS (default 7), and
   anything whose name isn't a dated video. Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, KEEP_DAYS"""
import datetime, hashlib, json, os, re, sys, urllib.request
URL, KEY = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY']
KEEP = int(os.environ.get('KEEP_DAYS', '7'))
H = {'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'}
def call(method, path, body):
    with urllib.request.urlopen(urllib.request.Request(URL + path, data=json.dumps(body).encode(), method=method, headers=H), timeout=60) as r: return json.loads(r.read() or 'null')
def ls(prefix):
    out, off = [], 0
    while True:
        a = call('POST', '/storage/v1/object/list/daily', {'prefix': prefix, 'limit': 1000, 'offset': off, 'sortBy': {'column': 'name', 'order': 'asc'}})
        out += a; off += len(a)
        if len(a) < 1000: return out
def public(path):
    try:
        with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/{path}', timeout=30) as r: return json.loads(r.read())
    except Exception: return {}
MODE = re.compile(r'^(recap|chase|original|creative-[a-z]+|yt-[a-z]+)(-nomusic)?\.mp4$')

def plan(today=None):
    today = today or datetime.datetime.now(datetime.timezone.utc).date(); cut = (today - datetime.timedelta(days=KEEP)).isoformat()
    go, keep, rows = [], 0, []
    for top in ls(''):
        n = top['name']
        if top.get('id'): keep += (top.get('metadata') or {}).get('size', 0); continue   # a file at the top level (index.json, stats.json, cups)
        dated = bool(re.fullmatch(r'\d{4}-\d\d-\d\d', n)); yt = public(f'{n}/yt.json') if dated and n < cut else {}
        g = k = 0; only = []
        for f in ls(n + '/'):
            size = (f.get('metadata') or {}).get('size', 0); m = MODE.match(f['name'])
            if dated and n < cut and m:
                go.append((f'{n}/{f["name"]}', size)); g += size
                if not m[2] and m[1] not in yt: only.append(m[1])
            else: keep += size; k += size
        rows.append((n, g, k, only))
    return go, keep, rows, cut
def code(go): return hashlib.sha256('\n'.join(sorted(p for p, _ in go)).encode()).hexdigest()[:8]

ROOM = 650_000_000
def auto(today=None):
    """newest days first: two always stay, more while there is room, never more than seven"""
    global KEEP
    today = today or datetime.datetime.now(datetime.timezone.utc).date(); days, total, stay = {}, 0, []
    for top in ls(''):
        if re.fullmatch(r'\d{4}-\d\d-\d\d', top['name']): days[top['name']] = sum((f.get('metadata') or {}).get('size', 0) for f in ls(top['name'] + '/') if MODE.match(f['name']))
    for i, d in enumerate(sorted((d for d in days if days[d]), reverse=True)):
        total += days[d]
        if i >= 2 and (total > ROOM or i >= 7): break
        stay.append(d)
    if not stay: return []
    KEEP = (today - datetime.date.fromisoformat(stay[-1])).days; go = plan(today)[0]
    assert all(p[:10] < stay[-1] and MODE.match(p[11:]) for p, _ in go) and len(go) <= 200, 'this list does not look right: nothing removed'
    for i in range(0, len(go), 100): call('DELETE', '/storage/v1/object/daily', {'prefixes': [p for p, _ in go[i:i + 100]]})
    urllib.request.urlopen(urllib.request.Request(URL + '/storage/v1/object/daily/kept.json', data=json.dumps(stay).encode(), method='POST', headers={**H, 'x-upsert': 'true', 'cache-control': '60'}), timeout=60).read()      # the download page shows only these
    print(f'review videos: {len(stay)} days kept ({sum(days[d] for d in stay) / 1e6:.0f} MB), {len(go)} old files removed'); return go

if __name__ == '__main__':
    if '--auto' in sys.argv: auto(); raise SystemExit(0)
    go, keep, rows, cut = plan(); mb = lambda b: f'{b / 1e6:8.1f} MB'
    print(f'Videos from before {cut} (older than {KEEP} days)\n\n  day              could go        kept   never posted to YouTube, so this is the only copy')
    for n, g, k, only in sorted(rows): print(f'  {n:<12}{mb(g)}{mb(k)}   {", ".join(only)}')
    total = sum(s for _, s in go); print(f'\n  {len(go)} files, {mb(total).strip()} could go. {mb(keep).strip()} would stay. Confirm code: {code(go)}')
    if '--delete' not in sys.argv: print('  Preview only: nothing was removed.'); raise SystemExit(0)
    if sys.argv[-2:-1] != ['--confirm'] or sys.argv[-1] != code(go): print('  NOT removed: the confirm code is missing or the list has changed. Look at the preview again.'); raise SystemExit(1)
    for i in range(0, len(go), 100): call('DELETE', '/storage/v1/object/daily', {'prefixes': [p for p, _ in go[i:i + 100]]})
    left = plan()[0]; print(f'  removed {len(go) - len(left)} files' + (f', {len(left)} still there' if left else '')); raise SystemExit(1 if left else 0)
