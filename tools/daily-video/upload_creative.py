"""Uploads one daytime creative video (out/<SLOT>.mp4 + out/<SLOT>.json, made by clips.js) into today's review list
   at daily/<today>/creative-<slot>.mp4 and adds it to that day's videos.json without touching the nightly three.
   Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SLOT (am | noon | pm | eve | reply)"""
import json, os, subprocess, datetime, urllib.request
from zoneinfo import ZoneInfo
URL, KEY, SLOT = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY'], os.environ['SLOT']
def put(path, data, ctype):
    req = urllib.request.Request(f'{URL}/storage/v1/object/daily/{path}', data=data, method='POST',
        headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': ctype, 'x-upsert': 'true', 'cache-control': '60'})
    with urllib.request.urlopen(req, timeout=300) as r: r.read()
def get(path, default):
    try:
        with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/{path}?t={datetime.datetime.now().timestamp()}', timeout=30) as r: return json.loads(r.read())
    except Exception: return default

def color_cup(meta, day, mode):
    """Color Cup: one win for the winning colour of every pick-a-colour race (each race counted once)."""
    res = (meta or {}).get('result')
    if not res or not res.get('color'): return
    cup = get('color-cup.json', {'races': 0, 'wins': {}, 'seen': []})
    key = f'{day}/{mode}'
    ids = sorted(res.get('ids') or [])
    rkey = 'race:' + str(res.get('track')) + ':' + '/'.join(ids) if ids else None   # the same six runs re-posted are one race
    if key in cup.get('seen', []) or (rkey and rkey in cup.get('seen', [])): return
    cup['races'] = cup.get('races', 0) + 1
    cup.setdefault('wins', {})[res['color']] = cup['wins'].get(res['color'], 0) + 1
    cup['seen'] = (cup.get('seen', []) + [key] + ([rkey] if rkey else []))[-400:]
    if ids: cup['picks'] = (cup.get('picks', []) + [{'track': res.get('track'), 'ids': ids}])[-40:]   # read by viral.js so a track's six are never raced twice
    cup['last'] = {'day': day, 'mode': mode, 'color': res['color'], 'by': res.get('by')}
    cup['hist'] = (cup.get('hist', []) + [{'day': day, 'color': res['color'], 'by': res.get('by')}])[-60:]   # the season so far, for streaks and droughts
    if res.get('story'): cup['lastStory'] = res['story']
    put('color-cup.json', json.dumps(cup, indent=1).encode(), 'application/json')
    print('color cup', res['color'], cup['wins'])
def country_cup(meta, day, mode):
    """Country Cup: one win for the last country standing in every country knockout (each race counted once)."""
    res = (meta or {}).get('result')
    if not res or not res.get('country'): return
    cup = get('country-cup.json', {'races': 0, 'wins': {}, 'hist': []})
    if any(h.get('key') == f'{day}/{mode}' for h in cup.get('hist', [])): return
    cup['races'] = cup.get('races', 0) + 1
    cup.setdefault('wins', {})[res['country']] = cup['wins'].get(res['country'], 0) + 1
    cup['hist'] = (cup.get('hist', []) + [{'key': f'{day}/{mode}', 'day': day, 'country': res['country'], 'by': res.get('by'), 'ids': res.get('ids') or []}])[-60:]
    put('country-cup.json', json.dumps(cup, indent=1).encode(), 'application/json')
    print('country cup', res['country'], cup['wins'])
mode, out = 'creative-' + SLOT, 'out/original'
try: meta = json.load(open(out + '.json'))
except Exception: meta = None
if not meta or meta.get('skip') or not os.path.exists(out + '.mp4'): print('nothing to upload', meta and meta.get('skip')); raise SystemExit(0)
p = out + '.mp4'
if os.path.getsize(p) > 47_000_000:
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-c:v', 'libx264', '-crf', '27', '-maxrate', '4M', '-bufsize', '8M', '-preset', 'veryfast',
                    '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', p + '.small.mp4'], check=True); os.replace(p + '.small.mp4', p)
today = os.environ.get('DAY') or datetime.datetime.now(ZoneInfo('America/New_York')).date().isoformat()   # the day it was made for, even when the render ends after midnight
put(f'{today}/{mode}.mp4', open(p, 'rb').read(), 'video/mp4')
nm = out + '-nomusic.mp4'; nomusic = None
if os.path.exists(nm) and os.path.getsize(nm) < 47_000_000: put(f'{today}/{mode}-nomusic.mp4', open(nm, 'rb').read(), 'video/mp4'); nomusic = f'{URL}/storage/v1/object/public/daily/{today}/{mode}-nomusic.mp4'
man = get(f'{today}/videos.json', {'date': today, 'videos': []})
rs = meta.get('result') or {}   # what kind of video it was, for the stats that decide future slots (ytstats.py)
man['videos'] = [v for v in man.get('videos', []) if v.get('mode') != mode] + [{'mode': mode, 'title': meta.get('title', ''), 'caption': meta.get('caption', ''), 'pin': meta.get('pin', ''), 'format': meta.get('format'), 'race': bool(rs.get('color')), **({'story': rs['story']} if rs.get('story') else {}),
    'url': f'{URL}/storage/v1/object/public/daily/{today}/{mode}.mp4', **({'nomusic': nomusic} if nomusic else {})}]
man.setdefault('date', today)
put(f'{today}/videos.json', json.dumps(man, indent=2).encode(), 'application/json')
idx = get('index.json', [])
if today not in idx: put('index.json', json.dumps(([today] + idx)[:60]).encode(), 'application/json')
color_cup(meta, today, mode)
country_cup(meta, today, mode)
print('uploaded', mode, 'for', today)
