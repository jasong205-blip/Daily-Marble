"""Uploads tonight's videos to Supabase Storage (public bucket "daily") for review on /videos.html.
   daily/<post-date>/<mode>.mp4, daily/<post-date>/videos.json, and daily/index.json (newest first).
   Also writes data/daily-video.json for the Buffer drafting task.  Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY"""
import json, os, subprocess, datetime, urllib.request, urllib.error
URL, KEY = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY']
OUT = 'out'
def put(path, data, ctype):
    req = urllib.request.Request(f'{URL}/storage/v1/object/daily/{path}', data=data, method='POST',
        headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': ctype, 'x-upsert': 'true', 'cache-control': '60'})
    with urllib.request.urlopen(req, timeout=300) as r: r.read()
def load(name):
    try: return json.load(open(os.path.join(OUT, name)))
    except Exception: return None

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
recap, chase, original = load('daily.json'), load('chase.json'), load('original.json')
day = next((j['date'] for j in (recap, chase) if j and j.get('date')), None)
if not day and original and original.get('date'):
    d = datetime.date.fromisoformat(original['date'])
    day = (d - datetime.timedelta(days=1)).isoformat() if original.get('format') == 'teaser' else d.isoformat()
if not day: print('nothing rendered'); raise SystemExit(0)
post = (datetime.date.fromisoformat(day) + datetime.timedelta(days=1)).isoformat()
vids = []
for mode, meta, f in (('recap', recap, 'daily.mp4'), ('chase', chase, 'chase.mp4'), ('original', original, 'original.mp4')):
    p = os.path.join(OUT, f)
    if not meta or meta.get('skip') or not os.path.exists(p): print('no', mode); continue
    if os.path.getsize(p) > 47_000_000:   # free plan limit is 50 MB
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-c:v', 'libx264', '-crf', '27', '-maxrate', '4M', '-bufsize', '8M', '-preset', 'veryfast',
                        '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', p + '.small.mp4'], check=True); os.replace(p + '.small.mp4', p)
    put(f'{post}/{mode}.mp4', open(p, 'rb').read(), 'video/mp4')
    nm = p[:-4] + '-nomusic.mp4'; nomusic = None
    if os.path.exists(nm) and os.path.getsize(nm) < 47_000_000: put(f'{post}/{mode}-nomusic.mp4', open(nm, 'rb').read(), 'video/mp4'); nomusic = f'{URL}/storage/v1/object/public/daily/{post}/{mode}-nomusic.mp4'
    vids.append({'mode': mode, 'title': meta.get('title') or 'Every race from yesterday', 'caption': meta.get('caption', ''), 'pin': meta.get('pin', ''), 'format': meta.get('format') or mode, 'race': bool((meta.get('result') or {}).get('color')),
                 'url': f'{URL}/storage/v1/object/public/daily/{post}/{mode}.mp4', **({'nomusic': nomusic} if nomusic else {})})
    print('uploaded', mode)
try:  # keep any daytime creative videos already listed for that day
    with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/{post}/videos.json?t={datetime.datetime.now().timestamp()}', timeout=30) as r:
        keep = [v for v in json.loads(r.read()).get('videos', []) if str(v.get('mode', '')).startswith('creative-')]
except Exception: keep = []
put(f'{post}/videos.json', json.dumps({'date': post, 'race_day': day, 'videos': vids + keep}, indent=2).encode(), 'application/json')
try:
    with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/index.json', timeout=30) as r: idx = json.loads(r.read())
except Exception: idx = []
idx = [post] + [d for d in idx if d != post]
put('index.json', json.dumps(idx[:60]).encode(), 'application/json')
os.makedirs('data', exist_ok=True)
json.dump({'date': post, 'race_day': day, 'posted': False, 'videos': vids}, open('data/daily-video.json', 'w'), indent=2)
try: color_cup(chase, post, 'chase')
except Exception as e: print('color cup not updated', e)
print('post date', post, len(vids), 'videos')

# Optional: send each video to your TikTok drafts through Upload-Post (https://upload-post.com, paid plan needed for TikTok).
# Repo secrets: UPLOAD_POST_API_KEY and UPLOAD_POST_USER (the profile name you connected TikTok to). Drafts land in the TikTok
# app's inbox; you pick a sound, check the caption and post. Nothing is published without you.
UPK, UPU = os.environ.get('UPLOAD_POST_API_KEY'), os.environ.get('UPLOAD_POST_USER')
if UPK and UPU:
    files = {'recap': 'daily.mp4', 'chase': 'chase.mp4', 'original': 'original.mp4'}
    for v in vids:
        r = subprocess.run(['curl', '-sS', '--max-time', '600', '-H', 'Authorization: Apikey ' + UPK,
                            '-F', 'video=@' + os.path.join(OUT, files[v['mode']]), '--form-string', 'title=' + (v['caption'] or v['title'])[:2000],
                            '--form-string', 'user=' + UPU, '-F', 'platform[]=tiktok', '-F', 'post_mode=MEDIA_UPLOAD',
                            'https://api.upload-post.com/api/upload'], capture_output=True, text=True)
        print('tiktok draft', v['mode'], r.returncode, r.stdout[:300], r.stderr[:200])
