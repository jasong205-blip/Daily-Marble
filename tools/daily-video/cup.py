"""The Color Cup counts real races only. Until late December 2026 the scripted "New track!" mornings were counted too.
     python3 cup.py fix     takes them out, once. The old count stays beside the new one as color-cup-before-dec24.json
   upload.py and upload_creative.py count through add()."""
import datetime, json, os, sys, urllib.error, urllib.request
FILE, OLD = 'color-cup.json', 'color-cup-before-dec24.json'
SCRIPTED = {'drop', 'secret', 'country'}   # made-up races. They are never uploaded (youtube.py, publisher) and never counted

def real(meta):
    """is there a real race, made of players' runs, behind this video?"""
    r = (meta or {}).get('result') or {}
    return bool(r.get('color') and r.get('ids')) and (meta or {}).get('format') not in SCRIPTED

def clean(c):
    if c.get('real'): return c
    places = [s for s in c.get('seen', []) if not s.startswith('race:')]; h = c.get('hist', []); tail = places[-len(h):] if h else []
    keep = [dict(q, mode=s.split('/')[1]) for q, s in zip(h, tail) if not s.endswith('/creative-am')]; w = {}
    for q in keep: w[q['color']] = w.get(q['color'], 0) + 1
    return dict(c, real=True, races=len(keep), wins=w, hist=keep, last=keep[-1] if keep else None)

def counted(cup, meta, day, mode):
    """the cup with this race in it, or None if it doesn't count (scripted, or counted already)"""
    if not real(meta): return None
    r = meta['result']; key, ids = f'{day}/{mode}', sorted(r['ids']); race = 'race:' + str(r.get('track')) + ':' + '/'.join(ids)   # the same runs re-posted are one race
    if key in cup.get('seen', []) or race in cup.get('seen', []): return None
    cup = json.loads(json.dumps(cup)); cup['races'] = cup.get('races', 0) + 1; cup.setdefault('wins', {})[r['color']] = cup['wins'].get(r['color'], 0) + 1
    cup['seen'] = (cup.get('seen', []) + [key, race])[-400:]
    cup['picks'] = (cup.get('picks', []) + [{'track': r.get('track'), 'ids': ids}])[-40:]   # read by viral.js so a track's six are never raced twice
    e = {'day': day, 'mode': mode, 'color': r['color'], 'by': r.get('by')}; cup['last'] = e; cup['hist'] = (cup.get('hist', []) + [e])[-60:]   # the season so far, for streaks and droughts
    if r.get('story'): cup['lastStory'] = r['story']
    return cup

def read(url, name):
    """the file, or None when it doesn't exist. Any other trouble stops here: a cup that can't be read must never be written over"""
    try:
        with urllib.request.urlopen(f'{url}/storage/v1/object/public/daily/{name}?t={datetime.datetime.now().timestamp()}', timeout=30) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code in (400, 404) and 'not' in (b := e.read().decode('utf-8', 'replace').lower()) and 'found' in b: return None
        raise
def write(url, key, name, data):
    req = urllib.request.Request(f'{url}/storage/v1/object/daily/{name}', data=json.dumps(data, indent=1).encode(), method='POST', headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'x-upsert': 'true', 'cache-control': '60'})
    with urllib.request.urlopen(req, timeout=60) as r: r.read()

def fix(url, key):
    c = read(url, FILE)
    if c is None or c.get('real'): print('color cup: only real races in it already'); return c or {'real': True, 'races': 0, 'wins': {}, 'seen': []}
    if read(url, OLD) is None: write(url, key, OLD, c)
    n = clean(c); write(url, key, FILE, n); print('color cup corrected:', c.get('races'), 'counted before,', n['races'], 'real:', n['wins']); return n
def add(url, key, meta, day, mode):
    c = counted(fix(url, key), meta, day, mode)
    if c: write(url, key, FILE, c); print('color cup', meta['result']['color'], c['wins'])
    else: print('color cup: nothing to count')

if __name__ == '__main__' and sys.argv[1:] == ['fix']: fix(os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY'])
