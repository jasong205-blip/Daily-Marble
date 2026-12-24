"""Learns which videos work. Every few hours this reads each posted Short's public numbers (views, likes, length; no login
   needed, they're on the public watch page), joins them with what the video was (day, slot, format, story, title) and keeps
   the history in an analytics folder (pushed to the "analytics" branch). It also writes summary.json, which the video maker
   reads to give more of the day's slots to formats that get watched, while always trying something new.
     python3 ytstats.py <analytics dir>"""
import json, os, re, sys, math, time, datetime, urllib.request, urllib.error
from zoneinfo import ZoneInfo
NY = ZoneInfo('America/New_York')
URL = os.environ['SUPABASE_URL'].rstrip('/')
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
NOW = datetime.datetime.now(datetime.timezone.utc)

def get(path, default):
    try:
        with urllib.request.urlopen(f'{URL}/storage/v1/object/public/daily/{path}?t={time.time()}', timeout=30) as r: return json.loads(r.read())
    except Exception: return default

KEY = os.environ.get('YT_API_KEY', '').strip()
def api(ids):
    """Exact numbers from the YouTube Data API (needs only a free API key, secret YT_API_KEY): 1 quota unit per 50 videos."""
    out = {}
    for i in range(0, len(ids), 50):
        u = 'https://www.googleapis.com/youtube/v3/videos?part=statistics,contentDetails,snippet&id=' + ','.join(ids[i:i + 50]) + '&key=' + KEY
        with urllib.request.urlopen(u, timeout=30) as r: js = json.loads(r.read())
        for it in js.get('items', []):
            st, cd = it.get('statistics', {}), it.get('contentDetails', {})
            m = re.match(r'PT(?:(\d+)M)?(?:(\d+)S)?', cd.get('duration', '') or '')
            out[it['id']] = {'views': int(st.get('viewCount', 0)), 'likes': int(st['likeCount']) if 'likeCount' in st else None,
                             'comments': int(st['commentCount']) if 'commentCount' in st else None, 'published': it.get('snippet', {}).get('publishedAt'),
                             'secs': (int(m[1] or 0) * 60 + int(m[2] or 0)) if m else 0}
    return out

STRIKES = [0]
def page(vid):
    for u in (f'https://www.youtube.com/watch?v={vid}&hl=en&gl=US', f'https://www.youtube.com/shorts/{vid}?hl=en&gl=US'):
        try:
            req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
                                                     'Accept-Language': 'en-US,en;q=0.9', 'Cookie': 'CONSENT=YES+1; SOCS=CAI'})
            with urllib.request.urlopen(req, timeout=30) as r: h = r.read().decode('utf-8', 'replace')
            pick = lambda rx: (re.search(rx, h) or [None, None])[1]
            v = pick(r'"viewCount":"(\d+)"')
            if v is None: continue
            likes = pick(r'"likeCount":"?(\d+)') or pick(r'along with ([\d,]+) other people')
            return {'views': int(v), 'likes': int(str(likes).replace(',', '')) if likes else None,
                    'published': pick(r'"publishDate":"([^"]+)"'), 'secs': int(pick(r'"lengthSeconds":"(\d+)"') or 0)}
        except urllib.error.HTTPError as e:
            print('page failed', vid, e.code)
            if e.code == 429: STRIKES[0] += 1; time.sleep(20); break   # YouTube is rate-limiting this machine: back off
        except Exception as e:
            print('page failed', vid, repr(e)[:120])
    return None

def kind(mode, meta):
    """What sort of video it was. The manifest says so for new videos; older ones are recognised by their title."""
    f, t = (meta.get('format') or '').lower(), meta.get('title') or ''
    if mode == 'recap': return 'recap'
    if mode == 'chase': return 'chase'
    if f in ('call', 'glowup', 'crown'): return f   # the talking story formats are judged on their own, not as colour races
    if meta.get('race') or f in ('pick', 'live'): return 'color'   # any colour race, whichever slot made it
    if f: return f
    if re.search(r'Marble Race|Which color', t): return 'color'
    if re.search(r'Every attempt at once', t): return 'recap'
    if re.search(r'Day \d+ of building', t): return 'devlog'
    if re.search(r'seconds for first place', t): return 'finish'
    if re.search(r'^Top \d+', t): return 'chase'
    if re.search(r'New track just dropped', t): return 'drop'
    return 'other'

hist_p = os.path.join(OUT, 'yt.json')
try: hist = json.load(open(hist_p))
except Exception: hist = {'videos': {}}
V = hist.setdefault('videos', {})

days = sorted(set(get('index.json', [])), reverse=True)[:45]
for day in days:
    ids, man = get(f'{day}/yt.json', {}), get(f'{day}/videos.json', {})
    metas = {v.get('mode'): v for v in man.get('videos', [])}
    for mode, vid in ids.items():
        m = metas.get(mode, {})
        e = V.setdefault(vid, {'snaps': []})
        e.update({'day': day, 'mode': mode, 'kind': kind(mode, m), 'title': m.get('title') or e.get('title') or '',
                  **({'story': m['story']} if m.get('story') else {}), **({'format': m['format']} if m.get('format') else {})})

# the scheduled ones (publisher.py) keep their own list, next to this history
try: P = json.load(open(os.path.join(OUT, 'published.json')))
except Exception: P = {}
for k, q in P.items():
    if not q.get('id') or datetime.datetime.fromisoformat(q['at']) > NOW: continue
    f = q['format']; V.setdefault(q['id'], {'snaps': []}).update({'day': k.split('/')[0], 'mode': 'schedule-' + k.split('/')[1], 'kind': 'color' if f in ('pick', 'studio-pick') else 'cartoon' if f not in ('couch', 'finish', 'pov', 'swarm', 'duel', 'hunt') else f, 'format': f, 'title': q.get('title', ''), **({'traits': q['traits']} if q.get('traits') else {})})

got = {}
if KEY:
    try: got = api(list(V))
    except Exception as e: print('API failed, reading pages instead', repr(e)[:200])
for vid, e in V.items():
    age_days = (NOW - datetime.datetime.fromisoformat(e['published'])).days if e.get('published') else 0
    if not got and age_days > 30 and e['snaps'] and len(e['snaps']) % 4: continue   # old videos: about once a day is enough
    if not got and STRIKES[0] >= 3: break   # politely stop for this run
    p = got.get(vid) if got else page(vid)
    if not p: continue
    if p.get('comments') is not None: e['comments'] = p['comments']
    if p.get('published'): e['published'] = p['published']
    if p.get('secs'): e['secs'] = p['secs']
    e['snaps'].append([NOW.strftime('%Y-%m-%dT%H:%MZ'), p['views'], p['likes']])
    e['snaps'] = e['snaps'][-400:]
    if not got: time.sleep(4)

def at(e, hours):
    """Views about `hours` after the video went public (from the nearest snapshot at or after that age)."""
    if not e.get('published') or not e['snaps']: return None
    pub = datetime.datetime.fromisoformat(e['published']).astimezone(datetime.timezone.utc)
    for t, v, _ in e['snaps']:
        age = (datetime.datetime.strptime(t, '%Y-%m-%dT%H:%MZ').replace(tzinfo=datetime.timezone.utc) - pub).total_seconds() / 3600
        if age >= hours: return v
    return None

def med(xs):
    xs = sorted(x for x in xs if x is not None)
    return None if not xs else (xs[len(xs) // 2] if len(xs) % 2 else (xs[len(xs) // 2 - 1] + xs[len(xs) // 2]) / 2)

groups = {}
for vid, e in V.items():
    if not e['snaps']: continue
    g = groups.setdefault(e['kind'], [])
    g.append({'id': vid, 'v24': at(e, 24), 'v72': at(e, 72), 'now': e['snaps'][-1][1], 'title': e['title'], 'day': e['day'], 'story': e.get('story')})

summary = {'updated': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'kinds': {}, 'stories': {}, 'top': []}
for k, g in groups.items():
    base = [x['v24'] if x['v24'] is not None else x['now'] for x in g]
    summary['kinds'][k] = {'n': len(g), 'median_24h': med([x['v24'] for x in g]), 'median_72h': med([x['v72'] for x in g]),
                           'median_now': med([x['now'] for x in g]), 'score': round(sum(math.log1p(b) for b in base) / len(base), 3)}
for k in {x.get('story') for g in groups.values() for x in g if x.get('story')}:
    xs = [x for g in groups.values() for x in g if x.get('story') == k]
    summary['stories'][k] = {'n': len(xs), 'median_now': med([x['now'] for x in xs])}
allv = sorted((x for g in groups.values() for x in g), key=lambda x: -x['now'])
summary['top'] = [{'title': x['title'], 'views': x['now'], 'day': x['day'], 'id': x['id']} for x in allv[:10]]

# weights for the video maker: more slots for what gets watched, never zero, so every format keeps getting a fair try
sc = {k: v['score'] for k, v in summary['kinds'].items()}
if sc:
    hi = max(sc.values()) or 1
    summary['weights'] = {k: round(max(0.15, (v / hi) ** 2), 3) for k, v in sc.items()}

json.dump(hist, open(hist_p, 'w'), indent=1)
json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w'), indent=1)
lines = [f"# What's working on YouTube ({summary['updated']})", '', '| Kind | Videos | Median views at 24 h | at 72 h | now |', '|---|---|---|---|---|']
for k, v in sorted(summary['kinds'].items(), key=lambda kv: -(kv[1]['score'])):
    lines.append(f"| {k} | {v['n']} | {v['median_24h'] if v['median_24h'] is not None else '-'} | {v['median_72h'] if v['median_72h'] is not None else '-'} | {v['median_now']} |")
lines += ['', '## Top videos', ''] + [f"- {x['views']} views · {x['title']} ({x['day']})" for x in summary['top']]
open(os.path.join(OUT, 'summary.md'), 'w').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
