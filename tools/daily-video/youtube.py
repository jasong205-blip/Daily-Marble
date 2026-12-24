"""Posts finished videos to YouTube Shorts (YouTube Data API v3). Free: needs only a Google Cloud project with the
   YouTube Data API turned on, an OAuth client, and a refresh token for the channel, kept as GitHub secrets:
   YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN. With any of them missing this does nothing.
   Each video is scheduled for its slot on the posting plan (New York time) or goes public right away if that time
   has passed. Uploaded ids are kept in daily/<post date>/yt.json so a re-run never posts twice.
     python3 youtube.py nightly          (out/daily|chase|original .mp4 + .json, after upload.py)
     python3 youtube.py creative <SLOT>  (out/original.mp4 + .json, after upload_creative.py)"""
import json, os, re, sys, datetime, urllib.request, urllib.parse, urllib.error
from zoneinfo import ZoneInfo
NY = ZoneInfo('America/New_York')
CID, CSEC, RTOK = (os.environ.get(k, '').strip() for k in ('YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'))
if not (CID and CSEC and RTOK): print('YouTube not set up (no YT_* secrets); skipping'); raise SystemExit(0)
if sys.argv[1:2] == ['check']:
    import urllib.parse as _u, urllib.request as _r, json as _j
    try:
        b = _u.urlencode({'client_id': CID, 'client_secret': CSEC, 'refresh_token': RTOK, 'grant_type': 'refresh_token'}).encode()
        with _r.urlopen(_r.Request('https://oauth2.googleapis.com/token', data=b), timeout=30) as r: t = _j.loads(r.read())
        print('YouTube login OK; scope:', t.get('scope'))
    except urllib.error.HTTPError as e:
        print('YouTube login FAILED', e.code, e.read()[:300].decode('utf-8', 'replace')); raise SystemExit(1)
    raise SystemExit(0)
URL, KEY = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY']
# 5 Shorts a day on YouTube (Jason, Dec 18). Dec 19 stats: the nightly top-runs chase got 2-3 views and the red-vs-blue
# photo finish repeats other slots, so those two stay on the review page for TikTok only; the noon slot (now picked by
# plan.py from what works) goes to YouTube instead. Dec 21: the story slot posts when it is a real story (the crown or the
# glow-up); its photo-finish fallback still doesn't.
YT_SKIP = {'chase', 'original'}
SLOT_TIME = {'creative-am': '07:00', 'recap': '09:00', 'creative-noon': '12:00', 'chase': '13:00', 'creative-pm': '16:00', 'original': '18:00', 'creative-eve': '20:00', 'creative-reply': None}

def put(path, data, ctype):
    req = urllib.request.Request(f'{URL}/storage/v1/object/daily/{path}', data=data, method='POST',
        headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': ctype, 'x-upsert': 'true', 'cache-control': '60'})
    with urllib.request.urlopen(req, timeout=60) as r: r.read()
def get(path, default):
    try:
        with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/{path}?t={datetime.datetime.now().timestamp()}', timeout=30) as r: return json.loads(r.read())
    except Exception: return default

def token():
    body = urllib.parse.urlencode({'client_id': CID, 'client_secret': CSEC, 'refresh_token': RTOK, 'grant_type': 'refresh_token'}).encode()
    with urllib.request.urlopen(urllib.request.Request('https://oauth2.googleapis.com/token', data=body), timeout=30) as r: return json.loads(r.read())['access_token']

def clean(t, n):
    t = re.sub(r'[<>]', '', str(t or '')).strip()
    return t if len(t) <= n else t[:n - 1].rstrip() + '\u2026'

def text_for(meta):
    cap = str(meta.get('caption') or '')
    tags, seen = [], set()
    for h in re.findall(r'#\w+', cap):
        if h.lower() not in seen: seen.add(h.lower()); tags.append(h)
    body = re.sub(r'\s*#\w+', '', cap).strip()
    tags = [h for h in tags if h.lower() not in ('#shorts', '#fyp', '#foryou')][:3]   # 3 at most on YouTube
    pin = str(meta.get('pin') or '').strip()
    desc = '\n\n'.join(x for x in (body, pin if pin and pin not in body else '', '' if 'dailymarble.net' in body + pin else 'Play free in your browser: dailymarble.net', ' '.join(tags)) if x)
    return clean(meta.get('title') or 'Daily Marble', 100), clean(desc, 4900)

def when(post_day, mode):
    hm = SLOT_TIME.get(mode)
    if not hm: return None
    h, m = map(int, hm.split(':'))
    t = datetime.datetime.combine(datetime.date.fromisoformat(post_day), datetime.time(h, m), NY)
    return t if t > datetime.datetime.now(NY) + datetime.timedelta(minutes=10) else None

def upload(path, meta, post_day, mode, tok):
    title, desc = text_for(meta)
    at = when(post_day, mode)
    status = {'privacyStatus': 'private', 'publishAt': at.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')} if at else {'privacyStatus': 'public'}
    status.update({'selfDeclaredMadeForKids': False, 'embeddable': True, 'containsSyntheticMedia': False})
    body = json.dumps({'snippet': {'title': title, 'description': desc, 'categoryId': '20', 'defaultLanguage': 'en', 'defaultAudioLanguage': 'en',
                                   'tags': ['daily marble', 'marble race', 'marble run', 'browser game', 'racing game', 'daily game']},
                       'status': status, 'paidProductPlacementDetails': {'hasPaidProductPlacement': False}}).encode()
    size = os.path.getsize(path)
    def start(parts, b):
        req = urllib.request.Request(f'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part={parts}', data=b, method='POST',
            headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(size)})
        with urllib.request.urlopen(req, timeout=60) as r: return r.headers['Location']
    try: loc = start('snippet,status,paidProductPlacementDetails', body)
    except urllib.error.HTTPError as e:   # older API without that part: upload without it
        if e.code != 400: raise
        b2 = json.loads(body); b2.pop('paidProductPlacementDetails', None); b2['status'].pop('containsSyntheticMedia', None); loc = start('snippet,status', json.dumps(b2).encode())
    with open(path, 'rb') as f:
        req = urllib.request.Request(loc, data=f.read(), method='PUT', headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'video/mp4'})
    with urllib.request.urlopen(req, timeout=600) as r: vid = json.loads(r.read())['id']
    print('YouTube', mode, vid, 'scheduled ' + status['publishAt'] if at else 'public now')
    return vid

def run(items, post_day):
    from cup import SCRIPTED
    for p, m, mode in items:   # the last gate: whatever made it, a scripted race is never published
        if m and m.get('format') in SCRIPTED: print('NOT PUBLISHED: a scripted race', mode, m['format'])
    items = [x for x in items if not (x[1] and x[1].get('format') in SCRIPTED)]
    done = get(f'{post_day}/yt.json', {})
    todo = [(p, m, mode) for p, m, mode in items if m and not m.get('skip') and (mode not in YT_SKIP or mode == 'original' and m.get('format') in ('crown', 'glowup')) and os.path.exists(p) and mode not in done]
    if not todo: print('nothing new for YouTube'); return
    tok, failed = token(), 0
    for p, m, mode in todo:
        try:
            done[mode] = upload(p, m, post_day, mode, tok)
            put(f'{post_day}/yt.json', json.dumps(done, indent=2).encode(), 'application/json')
        except urllib.error.HTTPError as e:
            failed += 1; print('YouTube upload failed for', mode, e.code, e.read()[:600].decode('utf-8', 'replace'))
        except Exception as e:
            failed += 1; print('YouTube upload failed for', mode, repr(e)[:300])
    if failed: raise SystemExit(1)

def load(p):
    try: return json.load(open(p))
    except Exception: return None

if sys.argv[1:2] == ['nightly']:
    recap, chase, original = load('out/daily.json'), load('out/chase.json'), load('out/original.json')
    day = next((j['date'] for j in (recap, chase) if j and j.get('date')), None)
    if not day and original and original.get('date'):
        d = datetime.date.fromisoformat(original['date'])
        day = (d - datetime.timedelta(days=1)).isoformat() if original.get('format') == 'teaser' else d.isoformat()
    if not day: print('nothing rendered'); raise SystemExit(0)
    post = (datetime.date.fromisoformat(day) + datetime.timedelta(days=1)).isoformat()
    run([('out/daily.mp4', recap, 'recap'), ('out/chase.mp4', chase, 'chase'), ('out/original.mp4', original, 'original')], post)
elif sys.argv[1:2] == ['creative'] and len(sys.argv) > 2:
    if sys.argv[2] == 'reply': print('comment replies stay on TikTok'); raise SystemExit(0)
    today = os.environ.get('DAY') or datetime.datetime.now(NY).date().isoformat()   # the day it was made for, even when the render ends after midnight
    run([('out/original.mp4', load('out/original.json'), 'creative-' + sys.argv[2])], today)
elif sys.argv[1:2] == ['repost'] and len(sys.argv) > 3:
    # re-send a video that's already on the review page (e.g. after a failed upload): python3 youtube.py repost DAY MODE
    day, mode = sys.argv[2], sys.argv[3]
    man = get(f'{day}/videos.json', {})
    v = next((x for x in man.get('videos', []) if x.get('mode') == mode), None)
    if not v: print('no such video', day, mode); raise SystemExit(1)
    urllib.request.urlretrieve(v['url'], '/tmp/repost.mp4')
    run([('/tmp/repost.mp4', {'title': v.get('title'), 'caption': v.get('caption'), 'pin': v.get('pin'), 'format': v.get('format') or ('drop' if mode == 'creative-am' and day <= '2026-12-24' else None)}, mode)], day)
else:
    print(__doc__); raise SystemExit(2)
