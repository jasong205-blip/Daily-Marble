"""The publisher: the day's Shorts (the places are in data/schedule.json: five a day), made hours ahead, checked, uploaded once, and released by YouTube itself on the minute. It works without anybody watching, and says so loudly when it can't.
     python3 publisher.py active [DAY]          is the schedule running that day? prints yes or no
     python3 publisher.py todo [NOW]            what belongs in the coming places and is not uploaded yet, as JSON
     python3 publisher.py make [NOW]            the part of that which has to be filmed now, for the workflow
     python3 publisher.py shelf                 is the private shelf there, and what is on it?
     python3 publisher.py publish FOLDER [NOW]  checks and uploads what was made: FOLDER/<key>/video.mp4 + meta.json
     python3 publisher.py verify [NOW]          is everything that should be public really public? Writes alert.md if not
     python3 publisher.py plan                  the whole schedule, in words
     python3 publisher.py report yt.json [watch.json]     what it has taught so far. Private: goes on the shelf, never in this repository or a log
   data/schedule.json is the owner's: status "on" and a start date are their one approval for the whole period. The published list (STATE, kept on the "analytics" branch) is the memory: a key that is in it is never uploaded again.
   Films made ahead (film1, film2...) wait on the owner's PRIVATE shelf: the storage bucket "shelf", with their titles in films.json. Nothing about them is in this public repository before they are out.
   What may never happen: a scripted race shown as a real one, the same video or the same race twice, a broken or silent file, a video outside the approved schedule."""
import datetime, hashlib, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from zoneinfo import ZoneInfo
NY, UTC = ZoneInfo('America/New_York'), datetime.timezone.utc; HERE = os.path.dirname(os.path.abspath(__file__)); D = datetime.date.fromisoformat
PLAN = json.load(open(os.environ.get('SCHEDULE') or os.path.join(HERE, '../../data/schedule.json'))); STATE = os.environ.get('STATE', 'published.json')
CARTOONS = type('Films', (), {'__contains__': lambda _, k: bool(re.fullmatch(r'film\d+', str(k or '')))})(); sys.path.insert(0, HERE); from cup import SCRIPTED     # races written by code: never published
OAUTH, API = os.environ.get('YT_OAUTH', 'https://oauth2.googleapis.com/token'), os.environ.get('YT_API', 'https://www.googleapis.com')
def now(a=None): return datetime.datetime.fromisoformat(a.replace('Z', '+00:00')) if a else datetime.datetime.now(UTC)
def state():
    try: return json.load(open(STATE))
    except FileNotFoundError: return {}
def save(s): json.dump(s, open(STATE + '.tmp', 'w'), indent=1, ensure_ascii=False); os.replace(STATE + '.tmp', STATE)
def keep():
    """the list is safe outside this machine before and after every upload: a crash in the middle can never lead to a second upload"""
    c = os.environ.get('KEEP'); return not c or subprocess.run(c, shell=True).returncode == 0
# ---- the owner's private shelf
def shelf(path, data=None, ctype=None, method=None):
    u, k = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY'].strip(); h = {'apikey': k, 'Authorization': 'Bearer ' + k}
    if data is not None: h.update({'Content-Type': ctype, 'x-upsert': 'true'})
    with urllib.request.urlopen(urllib.request.Request(f'{u}/storage/v1/{path}', data=data, headers=h, method=method or ('POST' if data is not None else 'GET')), timeout=300) as r: return r.read()
def films():
    """what is known about the films on the shelf, or why there are none"""
    if not os.environ.get('SUPABASE_URL'): return {}, 'no storage here'
    try:
        if json.loads(shelf('bucket/shelf')).get('public'): return {}, 'the shelf is PUBLIC: nothing is taken from it until it is private'
    except Exception: return {}, 'there is no shelf yet'
    try: return json.loads(shelf('object/shelf/films.json')), 'the shelf is private and ready'
    except Exception: return {}, 'films.json is not on the shelf'
_B = {}
def better(k):
    """an improved version of a cartoon: film3b.mp4 beside film3.mp4. It goes before the first one; the first one stays on the shelf and steps in without it"""
    if not os.environ.get('SUPABASE_URL') or not os.environ.get('SUPABASE_SERVICE_ROLE_KEY'): return None
    if 'l' not in _B:
        try: _B['l'] = {o['name'] for o in json.loads(shelf('object/list/shelf', json.dumps(dict(prefix='', limit=200)).encode(), 'application/json')) if (o.get('metadata') or {}).get('size', 0) > 300_000}
        except Exception: _B['l'] = set()
    return k + 'b' if k + 'b.mp4' in _B['l'] else None
def look_for_films():
    """where are the films? Every bucket of this project, every folder, anything with 'film' in its name. Only such names are printed: the log is public"""
    u = os.environ.get('SUPABASE_URL', '').rstrip('/'); game = re.search(r'https://(\w+)\.supabase\.co', open(os.path.join(HERE, '../../site/config.js')).read()); mine = re.search(r'https://(\w+)\.supabase\.co', u)
    print('the project is', 'the one the game uses' if game and mine and game[1] == mine[1] else 'NOT the one the game uses'); n = 0
    try: B = json.loads(shelf('bucket'))
    except Exception as e: print('the buckets could not be listed:', type(e).__name__, getattr(e, 'code', '')); return
    def walk(b, prefix, deep=0):
        o, off = [], 0
        while True:
            L = json.loads(shelf(f'object/list/{b}', json.dumps(dict(prefix=prefix, limit=1000, offset=off, sortBy=dict(column='name', order='asc'))).encode(), 'application/json'))
            for q in L:
                p = prefix + q['name']
                if q.get('id') is None:      # a folder
                    if deep < 4: o += walk(b, p + '/', deep + 1)
                else: o.append((p, (q.get('metadata') or {}).get('size', 0), q.get('created_at', '')[:16]))
            if len(L) < 1000: return o
            off += 1000
    for b in B:
        F = walk(b['name'], ''); hit = [f for f in F if re.search(r'film', f[0], re.I)]; n += len(hit)
        print(f"bucket {b['name']} ({'public' if b.get('public') else 'private'}, limit {round((b.get('file_size_limit') or 0) / 1e6) or 'none'} MB): {len(F)} files, {len(hit)} with 'film' in the name, {sum(f[1] for f in F) / 1e6:.0f} MB in all"); [print(f'     {p}  {z / 1e6:.1f} MB  {c}') for p, z, c in hit]
    print(n, 'in all. The automation takes them only from: shelf/film<number>b.mp4')
def channel(days=3):
    """the channel as YouTube itself sees it: every upload of the last days, public or waiting, and whether anything is there twice or unknown to our lists"""
    import ytread
    if not ytread.available(): print('CANNOT LOOK: no sign-in that may read the channel'); return 1
    V = ytread.uploads(60); t = now(); S = {s['id']: k for k, s in state().items() if s.get('id')}
    for d in range(days + 1):
        day = (t.astimezone(NY).date() - datetime.timedelta(days=d)).isoformat()
        try: S.update({i: f'{day}/{m} (older system)' for m, i in json.loads(http(f"{os.environ['SUPABASE_URL'].rstrip('/')}/storage/v1/object/public/daily/{day}/yt.json?t={time.time()}")[1]).items()})
        except Exception: pass
    seen, twice = {}, 0; new = [v for v in V.values() if now(v['snippet']['publishedAt']) > t - datetime.timedelta(days=days)]
    for v in sorted(new, key=lambda v: v['status'].get('publishAt') or v['snippet']['publishedAt']):
        st = v['status']; at = now(st.get('publishAt') or v['snippet']['publishedAt']).astimezone(NY); dup = v['snippet']['title'] in seen; twice += dup; seen[v['snippet']['title']] = 1
        print(f"{at:%b %d %I:%M %p} | {'PUBLIC' if st['privacyStatus'] == 'public' else 'waiting' if st.get('publishAt') else st['privacyStatus'].upper()} | {S.get(v['id'], 'NOT IN OUR LISTS')} | {st.get('uploadStatus')}{' ' + st['rejectionReason'] if st.get('rejectionReason') else ''} | {v['snippet']['title'][:60]}{'  <- SAME TITLE TWICE' if dup else ''}")
    lost = [k for i, k in S.items() if i not in V and (k.split('/')[0] > (t - datetime.timedelta(days=days)).date().isoformat())]; print(len(new), 'uploads in', days, 'days |', twice, 'titles twice | in our lists but not on the channel:', ', '.join(lost) or 'none'); return 0
def nth(day): return (D(day) - D(PLAN['start'])).days if PLAN.get('start') else -1
def active(day): return PLAN.get('status') == 'on' and 0 <= nth(day) < (PLAN.get('days') or 10 ** 6)      # no 'days': it goes on until the owner says stop
def begun(day, slot): return not PLAN.get('from') or at(day, slot) >= datetime.datetime.fromisoformat(PLAN['from']).replace(tzinfo=NY)      # 'from': the first place of the first day (New York time). Earlier places of that day belong to whatever ran before
FIXED, TRY = 14, '21:00'      # the first two weeks are exactly what the owner approved. After that the evenings learn: 7 PM against 9 PM, and films against the sofa
def learned():
    """what the evenings have taught: views after a day, by hour and by kind. A side needs six videos before it counts"""
    try: H = json.load(open(os.path.join(os.path.dirname(os.path.abspath(STATE)), 'yt.json'))).get('videos', {})
    except Exception: return None, None
    A, B = {}, {}
    for k, s in state().items():
        v = H.get(s.get('id') or '') or {}; sn = v.get('snaps') or []
        if not k.endswith('/evening') or not sn or not s.get('at'): continue
        a = now(s['at']); d = min((abs((U(x[0]) - a).total_seconds() / 3600 - 24), x[1]) for x in sn)
        if d[0] < 7: A.setdefault(a.astimezone(NY).strftime('%H:00'), []).append(d[1]); B.setdefault('film' if s['format'] in CARTOONS else 'couch', []).append(d[1])
    def best(X, a, b, f): m = {q: sorted(X[q])[len(X[q]) // 2] for q in (a, b) if len(X.get(q, [])) >= 6}; return None if len(m) < 2 else a if m[a] >= f * max(1, m[b]) else b if m[b] >= f * max(1, m[a]) else 'same'
    return best(A, PLAN['slots']['evening'], TRY, 1.15), best(B, 'film', 'couch', 1.3)
def U(x): x = now(x); return x if x.tzinfo else x.replace(tzinfo=UTC)
FIXEDHOURS = len(PLAN['slots']) > 3      # five a day at the owner's own times: no trying of other hours
OLDER = {'creative-am': '07:00', 'recap': '09:00', 'creative-noon': '12:00', 'chase': '13:00', 'creative-pm': '16:00', 'original': '18:00', 'creative-eve': '20:00'}; _T = {}
def taken(day):
    """the first day only: what the older system has already put on YouTube for that day (public or scheduled) counts towards the day's number. Each of them takes the place nearest to it, so a day never has more than the plan allows"""
    if day != PLAN.get('start') or not FIXEDHOURS: return {}
    if day not in _T:
        old = os.environ.get('OLDER_LIST')
        try:
            if old is not None: L = json.loads(old)
            else:
                with urllib.request.urlopen(f"{os.environ['SUPABASE_URL'].rstrip('/')}/storage/v1/object/public/daily/{day}/yt.json?t={time.time()}", timeout=30) as r: L = json.loads(r.read())
        except urllib.error.HTTPError as e: L = {} if e.code in (400, 404) else None
        except Exception: L = None
        if L is None: print('what the older system posted today could not be read: nothing is added today until it can be'); _T[day] = {s: '?' for s in PLAN['slots']}
        else:
            hm = lambda t: int(t[:2]) * 60 + int(t[3:]); free = dict(PLAN['slots']); o = {}
            for m in sorted(L, key=lambda m: OLDER.get(m, '12:00')):
                if free: s = min(free, key=lambda q: abs(hm(free[q]) - hm(OLDER.get(m, '12:00')))); o[s] = m; del free[s]
            _T[day] = o
    return _T[day]
def evening(day):
    """(film or sofa, which film, what time)"""
    n, S, std = nth(day), state(), PLAN['slots']['evening']; e = S.get(f'{day}/evening') or {}
    if e.get('at') and e.get('format') and not e.get('skipped'): f = e['format'] in CARTOONS; return ('film' if f else 'couch', int(e['format'][4:]) if f else 0, now(e['at']).astimezone(NY).strftime('%H:%M'))
    H, K = learned() if n >= FIXED else (None, None); s0 = PLAN['start']; off = int(FIXEDHOURS and (not begun(s0, 'evening') or 'evening' in taken(s0)))      # the first evening that is ours is a film
    kind = lambda i: ('film' if i % 3 != 2 else 'couch') if K == 'film' else ('couch' if i % 3 != 2 else 'film') if K == 'couch' else ('film', 'couch')[(i - off) % 2]
    used = {int(s['format'][4:]) for s in S.values() if s.get('format') in CARTOONS}; free = (i for i in range(1, 10 ** 4) if i not in used); today = now(os.environ.get('NOW')).astimezone(NY).date()
    for i in range(max(off, (today - D(s0)).days), n):      # film evenings still to come before this one each take one as well: always the lowest number not shown yet
        if kind(i) == 'film' and f"{(D(s0) + datetime.timedelta(days=i)).isoformat()}/evening" not in S: next(free)
    return (kind(n), next(free) if kind(n) == 'film' else 0, std if FIXEDHOURS or n < FIXED or H in ('same', std) else TRY if H == TRY else (std, TRY)[n // 2 % 2])
def at(day, slot): h, m = map(int, (evening(day)[2] if slot == 'evening' and not FIXEDHOURS else PLAN['slots'][slot]).split(':')); return datetime.datetime.combine(D(day), datetime.time(h, m), NY)
def what(day, slot):
    """what belongs in a place: the first is the plan, the rest is what steps in if it can't be made"""
    n = nth(day)
    if slot in POOL: return ranked(slot, day)
    if slot == 'morning': return ['studio-pick', 'finish']      # the older 'pick' follows the wrong marble over the line when players cut across the snow
    if slot == 'afternoon': return ['studio-story', 'finish', 'pov']
    if FIXEDHOURS: kind, k, _ = evening(day); spare = [ranked(q, day)[-1] for q in ('late', 'night')]; return (([f'film{k}'] if kind == 'film' else []) + ['couch'] if PLAN.get('cartoons') else []) + (spare if n % 2 else spare[::-1])      # nothing animated any more: a story the day has not had yet
    kind, k, _ = evening(day); return [f'film{k}', 'couch', 'finish'] if kind == 'film' else ['couch', 'finish', 'pov']      # not 'swarm': it opens on empty snow when players cut across it
# The stories (studio/tales.js) and where they belong. A story is only filmed when that day's races really tell it, so each place has several, in another order every day. No two places share one: a kind is never seen twice a day.
# '@today' is filmed from the races of the day itself; everything else from the day before, which is finished. A place without a good story stays empty on purpose: nothing is made just to fill it
# The owner's favourites, and what makes people take part, stand in the list twice: they get two days out of three
POOL = {'morning': ['corner', 'soclose', 'corner', 'comeback'], 'late': ['twoways', 'guess', 'twoways'], 'afternoon': ['perfect@today', 'perfect'], 'night': ['pickone', 'duel', 'pickone']} if FIXEDHOURS else {}
def known(p):
    """numbers from a file, or none: a missing or broken file never stops a video"""
    try: q = json.load(open(p)); return q if isinstance(q, dict) else {}
    except Exception: return {}
def visits():
    """how many people each video's own address brought to the game. Our own anonymous counts; never printed"""
    u, k = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '').strip()
    if not u or not k: return {}
    try: return json.loads(http(f'{u}/rest/v1/rpc/get_video_visits', json.dumps({'p_days': 40}).encode(), {'apikey': k, 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json'}, 'POST')[1]) or {}
    except Exception: return {}
_L = {}
def taught():
    """what viewers think of each kind, against the typical film of ours (1 is average). Counted: how many stayed past the first seconds, how much of it they watched, likes, comments and shares, how many came to play, and views after a day.
    A kind needs three videos before it counts, and few videos move it only a little"""
    if 'x' in _L: return _L['x']
    d = os.path.dirname(os.path.abspath(STATE)); H, W, G = known(os.path.join(d, 'yt.json')).get('videos') or {}, known(os.path.join(d, 'watch.json')), {}; X = None
    for k, s in state().items():
        sn = (H.get(s.get('id') or '') or {}).get('snaps') or []
        if not s.get('at') or not sn: continue
        a = now(s['at']); e = min((abs((U(x[0]) - a).total_seconds() / 3600 - 24), x[1]) for x in sn)
        if e[0] >= 7: continue
        X = visits() if X is None else X; w = W.get(s['id']) or {}; v = w.get('views') or 0; c = (X.get('vid_' + k[5:7] + k[8:10] + k[11]) or {}).get('visitors')
        G.setdefault(s['format'], []).append(dict(day1=e[1], watched=w.get('averageViewPercentage'), stayed=w['engagedViews'] / v if v >= 20 and w.get('engagedViews') is not None else None, talk=(3 * (w.get('comments') or 0) + 3 * (w.get('shares') or 0) + (w.get('likes') or 0)) / v if v >= 20 else None, came=(c or 0) / max(v, e[1]) if X and max(v, e[1]) >= 20 else None))
    G = {f: q for f, q in G.items() if len(q) >= 3}; mid = lambda x: sorted(x)[len(x) // 2]; ave = lambda x: sum(x) / len(x); o = {}
    if len(G) > 1:
        A = [q for x in G.values() for q in x]
        for f, q in G.items():
            z = 1.0
            for c, power, m in (('stayed', 1, mid), ('watched', 1, mid), ('talk', .4, ave), ('came', .6, ave), ('day1', .4, mid)):
                a, b = [x[c] for x in A if x[c] is not None], [x[c] for x in q if x[c] is not None]
                if len(b) >= 2 and a and m(a) > 0: z *= max(.4, min(2.5, m(b) / m(a))) ** power
            o[f] = round(z ** (len(q) / (len(q) + 3)), 3)
    _L['x'] = o; return o
def ranked(slot, day):
    """the order in which the stories of a place are tried: what viewers like first, but never the same kind two days running if there is another, and every third day a turn for the others"""
    p, n, S = POOL[slot], nth(day), state(); new = [f for f in p if '@' not in f]; first = [f for f in p if '@' in f]; L = taught(); r = new[n % len(new):] + new[:n % len(new)] if new else []
    if L and n % 3 != 2: r.sort(key=lambda f: -L.get(f, 1))
    y = S.get(f'{(D(day) - datetime.timedelta(days=1)).isoformat()}/{slot}', {}).get('format')
    if len(r) > 1 and r[0] == y: r = r[1:] + r[:1]
    return list(dict.fromkeys(first + r))
ONLY = ('late', 'evening')      # at most two Shorts a day: 11 AM and 7 PM (the owner, December 28 2026)
def todo(t):
    S, today, o = state(), t.astimezone(NY).date(), []
    for ahead in (0, 1, 2):
        day = (today + datetime.timedelta(days=ahead)).isoformat()
        if not active(day): continue
        for slot in PLAN['slots']:
            if slot not in ONLY: continue
            k = f'{day}/{slot}'; w = what(day, slot)
            if k in S or not begun(day, slot) or slot in taken(day) or at(day, slot) < t - datetime.timedelta(hours=3): continue                       # done, not ours yet, or too late to matter
            if w[0].endswith('@today') and t.astimezone(NY) < datetime.datetime.combine(D(day), datetime.time(9, 45), NY): continue      # filmed late in the morning, when somebody has set a time on today's track
            if ahead and w[0] not in CARTOONS: continue                                                   # a real race can only be filmed after it was raced
            if ahead and not better(w[0]): continue      # the improved version of a cartoon isn't there yet: there is time until the day itself
            if ahead: w = w[:1]                                                                           # cartoons are made up to two days early; nothing steps in for them until the day itself
            o.append(dict(key=k, dir=k.replace('/', '-'), slot=slot, formats=','.join(w), race_day=day if FIXEDHOURS else (D(day) - datetime.timedelta(days=1)).isoformat()))      # the new places count from the day of the video (make.sh takes the day before, or @today)
    return o
# ---- checks: what a careful person would look at before pressing upload
def probe(f, *a): return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, *a, '-f', 'null', '-'], capture_output=True, text=True).stderr
def look(f):
    """a small fingerprint of the pictures: eight moments, 8x8 greys, brighter or darker than their own average"""
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0); raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vf', f'fps=8/{max(d, .5):.3f},scale=8:8,format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout; o = ''
    for i in range(0, min(len(raw), 512), 64): p = raw[i:i + 64]; m = sum(p) / max(1, len(p)); o += '%016x' % sum((v > m) << j for j, v in enumerate(p))
    return o
def make(t):
    """the places that need filming. A film made ahead comes from the shelf; on its own day something else is filmed as well, in case it isn't there"""
    o, S = [], state()
    for q in todo(t):
        f = q['formats'].split(',')
        if f[0] in CARTOONS: f = f[1:]
        used = {s.get('format') for k, s in S.items() if k.split('/')[0] == q['key'].split('/')[0]}; f = [x for x in f if x not in used] or f      # a stand-in that was already shown today is not made again: the next one takes its place
        if f: o.append(dict(q, formats=','.join(f)))
    return o
def address(f, off=0):
    """dailymarble.net on a small sign at the top, from the first moment to second five, on every film whatever made it. The original stays if that fails: a film without the sign is better than none"""
    if os.path.exists(f + '.plain'): return True
    try:
        if json.load(open(os.path.join(os.path.dirname(f), 'meta.json'))).get('address'): return True      # the new films have it in the picture already
    except Exception: pass
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0) - off; end = ['-t', f'{d:.3f}', '-af', f'afade=out:st={max(0, d - .12):.3f}:d=0.12', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] if off else ['-c:a', 'copy']      # an end card that stands too long is cut to under two seconds
    p, o = os.path.join(HERE, 'address.png'), f + '.sign.mp4'; g = "[1]format=rgba,fade=in:st=0.3:d=0.25:alpha=1,fade=out:st=4.7:d=0.35:alpha=1[p];[0][p]overlay=x=0:y='4-80*pow(max(0,1-(t-0.3)/0.35),2)':enable='between(t,0.25,5.1)':eof_action=pass[v]"
    r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f, '-loop', '1', '-framerate', '30', '-t', '5.2', '-i', p, '-filter_complex', g, '-map', '[v]', '-map', '0:a', '-c:v', 'libx264', '-crf', '18', '-maxrate', '14M', '-bufsize', '28M', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', *end, '-movflags', '+faststart', o], capture_output=True, text=True)
    if r.returncode or not os.path.exists(o) or os.path.getsize(o) < 300_000: print('the address could not be added:', r.stderr[-200:]); WARN.append('a film went out without the address at the start'); return False
    os.replace(f, f + '.plain'); os.replace(o, f); return True
def differ(a, b): return bin(int(a, 16) ^ int(b, 16)).count('1') / (4 * max(len(a), 1)) if a and b and len(a) == len(b) else 1
WARN = []      # things the owner should hear about, though the video goes out
def times(day, t):
    """which of these times stand in the game's own records of that day? Asked through the same two functions the films are made from, and only these times come back. None: could not be read"""
    u, k = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '').strip(); o = []
    if not u or not k: return None
    try:
        for f, c, n in (('get_day_attempts', 't', 5000), ('get_top_ghosts', 'best_t', 500)):
            near = ','.join(f'and({c}.gte.{x - .0025:.4f},{c}.lte.{x + .0025:.4f})' for x in t); q = urllib.parse.urlencode({'select': c, 'or': f'({near})', **({'done': 'is.true'} if c == 't' else {})})
            o += [float(x[c]) for x in json.loads(http(f'{u}/rest/v1/rpc/{f}?{q}', json.dumps(dict(p_day=day, p_limit=n)).encode(), {'apikey': k, 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json'}, 'POST')[1])]
    except Exception as e: print('the recorded times could not be read:', type(e).__name__, str(e)[:160]); WARN.append(f"the winner of {day} was checked against the film's own times, but the game's records could not be read"); return None
    return o
def winner(m):
    """is the winner in the film the one with the fastest time, by the margin it says, and are all of these times really in the game's records?"""
    bad, R = [], m.get('result') or {}; o = sorted((float(t), str(c or '').upper()) for c, t in m.get('order') or []); ids = [re.fullmatch(r'(\d{4}-\d\d-\d\d):([\d.]+)', str(i)) for i in R.get('ids') or []]; t = sorted(float(i[2]) for i in ids if i)
    if o:
        said = re.findall(r'\b(\w+) wins it', ' '.join(str(l) for b in m.get('script') or [] for l in b[1:]), re.I); said = said[-1].upper() if said else None
        for who, w in (('the voice', said), ('the result', R.get('color'))):
            if w and w.upper() in [c for _, c in o] and w.upper() != o[0][1]: bad.append(f'wrong winner: {who} says {w}, but {o[0][1]} was fastest')
        if t and [round(x, 3) for x in t] != [round(x, 3) for x, _ in o]: bad.append('wrong winner: the runs in the result are not the ones in the film')
    if R.get('won') and o and str(R['won']).upper() != o[0][1]: bad.append(f"wrong winner: the film says {R['won']}, but {o[0][1]} was fastest")
    if m.get('engine') == 2:      # every line was listened to: the right words, the right numbers
        off = [k for k, v in (m.get('voices') or {}).items() if v < .9]
        if off or not m.get('voices'): bad.append('the voice did not say what it should: ' + ', '.join(off or ['no voice']))
        hid = [q['shot'] for q in m.get('cameras') or [] if q.get('hidden', 0) > .4]
        if len(hid) > 1: bad.append('marbles are hidden in: ' + ', '.join(hid))
    t = [x for x, _ in o] or t
    if len(t) > 1 and R.get('by') is not None and R.get('color') and abs(t[1] - t[0] - float(R['by'])) > .012: bad.append(f"the margin is wrong: {R['by']}, but the times say {t[1] - t[0]:.3f}")
    day = R.get('track') or m.get('track'); T = times(day, t) if t and day else None
    if T is not None:
        lost = [x for x in t if not any(abs(x - y) < .0025 for y in T)]
        if lost: bad.append(f'{len(lost)} of the times in the film are not in the records of {day}')
        else: print(f'winner checked: {len(t)} times, all in the records of {day}')
    return bad
def check(f, m, S):
    bad = []; fm = m.get('format')
    if not os.path.exists(f) or os.path.getsize(f) < 300_000: return ['the file is missing or tiny'], None
    j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', f], capture_output=True, text=True).stdout or '{}'); v = next((s for s in j.get('streams', []) if s['codec_type'] == 'video'), {}); a = next((s for s in j.get('streams', []) if s['codec_type'] == 'audio'), None); d = float(j.get('format', {}).get('duration', 0))
    if not (v.get('width') == 1080 and v.get('height') == 1920): bad.append(f"size {v.get('width')}x{v.get('height')}, not 1080x1920")
    if not 10 <= d <= 59.5: bad.append(f'{d:.0f} seconds long')
    if not a: bad.append('no sound')
    else:
        l = re.findall(r'I:\s+(-?[\d.]+) LUFS', probe(f, '-af', 'ebur128')); l = float(l[-1]) if l else -99
        if not -23 <= l <= -8: bad.append(f'loudness {l}')
    e = probe(f, '-vf', 'blackdetect=d=1.2:pix_th=0.06,freezedetect=n=-55dB:d=4', '-an'); bad += ['black for over a second'] * ('black_start' in e) + ['the picture stands still for 4 seconds'] * ('freeze_start' in e)
    if m.get('sample'): bad.append('robot test footage')
    if not PLAN.get('cartoons') and (fm in CARTOONS or fm == 'couch'): bad.append('animated: the owner dropped these')
    if fm in SCRIPTED or m.get('sim'): bad.append('a scripted race may not be published')
    if fm not in CARTOONS and not m.get('flight'): bad += winner(m)
    if not m.get('title') or len(m['title']) > 100: bad.append('title')
    if fm not in CARTOONS and re.search(r'\banimated\b', m.get('title', ''), re.I): bad.append('title')
    ids = sorted((m.get('result') or {}).get('ids') or []); race = f"{(m.get('result') or {}).get('track') or m.get('track')}:{'/'.join(ids)}" if ids else None; h = look(f)
    for k, s in S.items():
        if s.get('hash') and differ(h, s['hash']) < .06 and not fm == s.get('format') == 'couch': bad.append(f'looks the same as {k}')      # the sofa is always the sofa: there the race decides
        if race and race == s.get('race') and (fm == 'couch') == (s.get('format') == 'couch'): bad.append(f'the same six runs as {k}')
        if fm in CARTOONS and s.get('format') == fm: bad.append(f'{fm} was already shown on {k}')
    return bad, dict(hash=h, race=race, secs=round(d, 1))
# ---- YouTube
def http(url, data=None, headers={}, method=None, timeout=60):
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers, method=method), timeout=timeout) as r: return r.headers, r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429 or n == 3: raise RuntimeError(f'YouTube said {e.code}: ' + e.read()[:300].decode('utf-8', 'replace'))
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if n == 3: raise RuntimeError(f'no connection: {e}')
        time.sleep(float(os.environ.get('WAIT', 15)) * 2 ** n)
def token():
    q = {k: os.environ[v].strip() for k, v in (('client_id', 'YT_CLIENT_ID'), ('client_secret', 'YT_CLIENT_SECRET'), ('refresh_token', 'YT_REFRESH_TOKEN'))}; return json.loads(http(OAUTH, urllib.parse.urlencode(dict(q, grant_type='refresh_token')).encode())[1])['access_token']
def words(m, k=''):
    """the text under a video. Its address carries the day and the place (?v=1228m), so the game can count who came from it, raced and came back"""
    c = str(m.get('caption') or ''); tags = list(dict.fromkeys(re.findall(r'#\w+', c)))[:3]; body = re.sub(r'\s*#\w+', '', c).strip(); link = 'Play free in your browser: https://dailymarble.net' + (f'/?v={k[5:7]}{k[8:10]}{k[11]}&utm_source=youtube' if k else ''); note = 'Animated.' if m['format'] in CARTOONS else ''; return '\n\n'.join(x for x in (link, body, note if note not in body else '', m.get('pin') or '', ' '.join(tags)) if x).replace('<', '').replace('>', '')
class Unsure(Exception): pass
def upload(f, m, when, tok, k=''):
    st = dict(privacyStatus='private', publishAt=when.astimezone(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')) if when else dict(privacyStatus='public'); st.update(selfDeclaredMadeForKids=False, embeddable=True, containsSyntheticMedia=False)
    b = json.dumps(dict(snippet=dict(title=m['title'], description=words(m, k), categoryId='20', defaultLanguage='en', defaultAudioLanguage='en', tags=['daily marble', 'marble race', 'browser game', 'racing game'] + (['animation'] if m['format'] in CARTOONS or m['format'] == 'couch' else [])), status=st)).encode()
    h, _ = http(API + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', b, {'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(os.path.getsize(f))}, 'POST')
    try: r = json.loads(http(h['Location'], open(f, 'rb').read(), {'Authorization': 'Bearer ' + tok, 'Content-Type': 'video/mp4'}, 'PUT', 900)[1])
    except RuntimeError as e:
        if re.search('YouTube said 4', str(e)): raise
        raise Unsure(str(e))
    except ValueError as e: raise Unsure(str(e))
    if not r.get('id') or (r.get('status') or {}).get('uploadStatus') in ('failed', 'rejected', 'deleted'): raise RuntimeError('YouTube took the file but not the video: ' + json.dumps(r.get('status'))[:200])
    return r['id']
def publish(folder, t):
    S, bad, tok = state(), [], None; want = {q['key']: q for q in todo(t)}; F, why = films() if any(q['formats'].split(',')[0] in CARTOONS for q in want.values()) else ({}, ''); print(why)
    for k, q in want.items():
        d = f"{folder}/{q['dir']}"; day, slot = k.split('/'); early = day > t.astimezone(NY).date().isoformat(); first = q['formats'].split(',')[0]; tries = []
        if first in CARTOONS:
            if first in F:
                try: os.makedirs(d + '-film', exist_ok=True); file = better(first) or first; open(d + '-film/video.mp4', 'wb').write(shelf(f'object/shelf/{file}.mp4')); tries.append((d + '-film', dict(format=first, address=file != first, title=F[first]['title'], caption=F[first]['text'] + ' #animation #marbles #dailymarble', pin=F[first]['pin'])))
                except Exception as e: print(first, 'could not be taken from the shelf', type(e).__name__)
            else: print(first, 'is not on the shelf')
        try:
            m = json.load(open(d + '/meta.json'))
            if m['format'] == 'couch': c = PLAN['couch']; m.update(title=c['titles'][nth(day) // 2 % len(c['titles'])], caption=c['text'] + ' #marblerace #animation #dailymarble', pin=c['pin'])
            json.dump(m, open(d + '/meta.json', 'w'), indent=1, ensure_ascii=False); tries.append((d, m))      # with its real title, for the review page
        except Exception: pass
        if not tries and os.path.exists(d + '/none.txt') and not early and at(day, slot) - t < datetime.timedelta(hours=2.5):      # looked for, and there was no good story: empty on purpose, and not an alarm
            S[k] = dict(skipped=True, format='none', at=at(day, slot).astimezone(UTC).isoformat(timespec='minutes')); save(S); keep(); print(k, 'left empty: no story good enough'); continue
        if not tries:
            if not early and not os.path.exists(d + '/none.txt'): bad.append(f'{k}: nothing could be made ({q["formats"]})')
            print(k, 'not there'); continue
        good = None
        for f, m in tries:
            if os.path.exists(f + '/video.mp4'): address(f + '/video.mp4', 0 if m.get('address') else PLAN.get('trim', {}).get(m.get('format'), 0))
            p, extra = check(f + '/video.mp4', m, S)
            if not p: good = (f, m, extra); break
            bad.append(f"{k}: {m.get('format')} was held back: " + '; '.join(p)); print(k, 'HELD BACK', p)
        if not good: continue
        if len(taken(day)) + sum(1 for q, s in S.items() if q.startswith(day) and (s.get('id') or 'uploading' in s)) >= len(PLAN['slots']): print(k, 'not needed: the day is full'); continue
        f, m, extra = good; when = at(day, slot); when = when if when > t + datetime.timedelta(minutes=12) else None
        json.dump({q: m.get(q) for q in ('title', 'caption', 'pin', 'format')}, open(f + '/words.json', 'w'), ensure_ascii=False)      # for TikTok and Instagram (social.py)
        S[k] = dict(uploading=t.isoformat(timespec='minutes'), format=m['format']); save(S)
        if not keep(): del S[k]; save(S); bad.append(f'{k}: not uploaded, because the list of uploads could not be saved first'); continue
        try: tok = tok or token(); i = upload(f + '/video.mp4', m, when, tok, k)
        except Unsure as e: bad.append(f'{k}: the connection broke during the upload. It may or may not be on YouTube, so it is not sent again: {e}'); print(k, 'UNSURE'); keep(); continue
        except Exception as e: del S[k]; save(S); keep(); bad.append(f'{k}: the upload failed: {e}'); print(k, 'FAILED', e); continue
        S[k] = dict(id=i, at=(when or t).astimezone(UTC).isoformat(timespec='minutes'), format=m['format'], traits=(F.get(m['format']) or PLAN.get(m['format']) or {}).get('tags'), planned=first, made=t.isoformat(timespec='minutes'), folder=f, **extra); save(S); print(k, m['format'], 'uploaded, goes public', S[k]['at'])
        if not keep(): bad.append(f'{k}: uploaded, but the list could not be saved')
    return bad + list(dict.fromkeys(WARN))
def verify(t):
    """is what should be public public, and does what is scheduled still have its minute? Looked up at YouTube itself"""
    import ytread; S, bad = state(), []; mine = {k: s for k, s in S.items() if s.get('id') and not s.get('seen')}
    if mine and not ytread.available(): print('CANNOT LOOK: there is no sign-in that may read the channel, so nobody has checked whether the videos are public')
    elif mine:
        try: r = ytread.videos([s['id'] for s in mine.values()], 'status,snippet')
        except Exception as e: r = None; print('YouTube could not be asked:', type(e).__name__, getattr(e, 'code', ''))
        for k, s in mine.items() if r is not None else ():
            i, due = r.get(s['id']), now(s['at']) < t - datetime.timedelta(minutes=20); st = (i or {}).get('status', {})
            if st.get('privacyStatus') == 'public': s['seen'] = t.isoformat(timespec='minutes'); s['public'] = i['snippet']['publishedAt']; s['title'] = i['snippet']['title']; print(k, 'is public since', s['public'])
            elif due: bad.append(f"{k}: {s['format']} should be public but isn't. Look for it in YouTube Studio")
            elif st.get('publishAt') and abs(now(st['publishAt']) - now(s['at'])) < datetime.timedelta(minutes=2): print(k, 'is waiting at YouTube for', st['publishAt'])
            elif all(ytread._keys()[0]): bad.append(f'{k}: {s["format"]} has no time at YouTube any more. Look for it in YouTube Studio')
        save(S)
    for back in range(2):                                                                                # places that were left empty
        day = (t.astimezone(NY).date() - datetime.timedelta(days=back)).isoformat()
        for slot in PLAN['slots']:
            if active(day) and begun(day, slot) and slot not in taken(day) and f'{day}/{slot}' not in S and at(day, slot) < t: bad.append(f'{day}/{slot}: no video went out')
            if 'uploading' in S.get(f'{day}/{slot}', {}): bad.append(f'{day}/{slot}: an upload was cut off. Look in YouTube Studio whether it is there. It is not sent twice')
    return bad
def rows(H, W, since=None):
    """every video with what is known about it: the schedule's own list knows format, opening, lead and ending, the history knows the views"""
    S = {s['id']: (k, s) for k, s in state().items() if s.get('id')}; R = []
    for i, v in H.get('videos', {}).items():
        k, s = S.get(i, ('', {})); at = v.get('published') or s.get('at'); at = now(at) if at else None
        if not at or since and at < since: continue
        at = at if at.tzinfo else at.replace(tzinfo=UTC); sn = v.get('snaps') or []; d = min([(abs((now(t).replace(tzinfo=now(t).tzinfo or UTC) - at).total_seconds() / 3600 - 24), n) for t, n, *_ in sn] or [(99, None)]); w = W.get(i, {}); T = (s.get('traits') or ',,,').split(',')
        R.append(dict(id=i, title=v.get('title') or s.get('title') or '', place=k.split('/')[1] if k else v.get('mode'), hour=f"{at.astimezone(NY).hour:02d}:00", format=s.get('format') or v.get('format') or v.get('kind'), opening=T[0], lead=T[1], ending=T[3], views=sn[-1][1] if sn else 0, day1=d[1] if d[0] < 7 else None, watched=w.get('averageViewPercentage'), shares=1000 * w['shares'] / w['views'] if w.get('views') and w.get('shares') is not None else None, stayed=100 * w['engagedViews'] / w['views'] if w.get('views') and w.get('engagedViews') is not None else None, talk=1000 * w['comments'] / w['views'] if w.get('views') and w.get('comments') is not None else None, gained=1000 * w['subscribersGained'] / w['views'] if w.get('views') and w.get('subscribersGained') is not None else None, subs=w.get('subscribersGained'), key='vid_' + k[5:7] + k[8:10] + k[11] if k else ''))
    return R
med = lambda x: sorted(x)[len(x) // 2] if x else None
def table(R):
    o = []; md = lambda x: '-' if med(x) is None else f'{med(x):.0f}'
    for g in ('format', 'place', 'hour', 'opening', 'lead', 'ending'):
        X = sorted({r[g] for r in R if r[g]})
        if len(X) < 2: continue
        o += [f'| {g} | videos | views after a day | stayed % | watched % | shares | comments | subscribers |', '|---|---|---|---|---|---|---|---|'] + [f"| {x} | {len(q)} | " + ' | '.join(md([r[c] for r in q if r[c] is not None]) for c in ('day1', 'stayed', 'watched', 'shares', 'talk', 'gained')) + ' |' for x in X for q in [[r for r in R if r[g] == x]]] + ['']
    return o
def advice(R, came):
    """what the numbers say, only where at least three videos stand behind each side"""
    o = []
    for g, w in (('format', 'format'), ('hour', 'posting time'), ('opening', 'opening'), ('lead', 'lead character')):
        for c, u in (('watched', '% watched'), ('day1', ' views after a day')):
            m = {x: med([r[c] for r in R if r[g] == x and r[c] is not None]) for x in {r[g] for r in R if r[g]} if sum(r[g] == x and r[c] is not None for r in R) >= 3}
            if len(m) > 1:
                b, z = max(m, key=m.get), min(m, key=m.get)
                if m[b] > 1.25 * max(1, m[z]): o.append(f'- The strongest {w} is **{b}** ({m[b]:.0f}{u}), the weakest is **{z}** ({m[z]:.0f}). More of the first, fewer of the second.'); break
    if not came: o.append('- Nobody was counted as coming from YouTube. Check that the channel page has the link https://dailymarble.net/?utm_source=youtube: links under Shorts cannot be tapped, that one can.')
    return o or ['- Not enough videos yet for an honest recommendation (at least three on each side).']
def website(days, R):
    """how many people the videos really brought to the game (our own anonymous counts), as tables"""
    u, k = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY'].strip()
    def ask(f):
        try: return json.loads(http(f'{u}/rest/v1/rpc/{f}', json.dumps({'p_days': 40}).encode(), {'apikey': k, 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json'}, 'POST')[1])
        except Exception: return {}
    st, jo, vi = ask('get_stats').get('days') or {}, ask('get_journey'), ask('get_video_visits'); n = lambda d, e: ((st.get(d) or {}).get(e) or {}).get('u', 0); c = lambda d, e: (jo.get(d) or {}).get(e, 0)
    o = ['| day | visitors | from YouTube | said "YouTube" | new players | first race | first finish | new from YouTube: raced | finished | back next day |', '|' + '---|' * 10]
    for d in days: o.append(f"| {d} | {n(d, 'visit')} | {n(d, 'src_youtube')} | {n(d, 'hear_youtube')} | {n(d, 'new_open')} | {n(d, 'first_race')} | {n(d, 'first_finish')} | " + (' | '.join(str(c(d, e)) for e in ('youtube_raced', 'youtube_finished', 'youtube_next_day')) if jo else '- | - | -') + ' |')
    V = [r for r in R if r['key'] in vi]; o += ['', '| video | visits | finished a race | came back |', '|---|---|---|---|'] + [f"| {r['title'][:60]} | {vi[r['key']]['visitors']} | {vi[r['key']]['finished']} | {vi[r['key']]['returned']} |" for r in sorted(V, key=lambda r: -vi[r['key']]['visitors'])] if V else ['', "No visit has come through a video's own address yet."]
    return o, sum(n(d, 'src_youtube') + n(d, 'hear_youtube') for d in days)
def places(R):
    """does a fifth and fourth Short a day bring more, or only spread the same views thinner? Compared with the three places of the first plan, and with the days before"""
    if not FIXEDHOURS: return []
    old, new = ('morning', 'afternoon', 'evening'), ('late', 'night'); d1 = lambda w: [r['day1'] for r in R if r['place'] in w and r['day1'] is not None]; A, B = d1(old), d1(new); S = state(); days = {}
    for r in R:
        k = next((k for k, s in S.items() if s.get('id') == r['id']), None)
        if k and r['day1'] is not None: days.setdefault(k.split('/')[0], []).append((k.split('/')[1], r['day1']))
    whole = [q for q in days.values() if len(q) >= len(PLAN['slots'])]; o = ['## Five a day or three?', '']
    if len(A) < 12 or len(B) < 8: return o + ['Too early to say: at least four full days are needed.', '']
    five, three = sum(sum(v for _, v in q) for q in whole) / max(1, len(whole)), sum(sum(v for p, v in q if p in old) for q in whole) / max(1, len(whole)); m = lambda x: sorted(x)[len(x) // 2]
    return o + [f'- A day with all five: {five:.0f} views after 24 hours. The three first places alone: {three:.0f}. The two added ones bring {five - three:.0f} a day ({100 * (five - three) / max(1, five):.0f}%).', f'- A typical film: {m(A)} views at the first three places, {m(B)} at the two added ones.', '- ' + ('The added ones do as well as the others: five a day is worth keeping.' if m(B) >= .75 * m(A) else 'The added ones do clearly worse: better three good ones, or other ideas for those two places.' if m(B) < .4 * m(A) else 'The added ones do somewhat worse. They cost nothing, but watch whether the others lose views.'), '- What this cannot show: whether the first three would have done better alone. For that, compare with two weeks of three a day.', '']
def full(H, W, t):
    n = (t.astimezone(NY).date() - D(PLAN['start'])).days; wk = rows(H, W, t - datetime.timedelta(days=7)); al = rows(H, W); days = [(t.astimezone(NY).date() - datetime.timedelta(days=i)).isoformat() for i in range(14, 0, -1)]; site, came = website(days, al); B = sorted(wk, key=lambda r: -r['views']); sub = [r['subs'] for r in wk if r['subs'] is not None]
    o = [f'# Daily Marble: report after {n} days', '', f"This week: {len(wk)} videos, {sum(r['views'] for r in wk)} views so far" + (f", {sum(sub)} new subscribers (YouTube counts those two days late)." if sub else '. Watch time, shares and subscribers are missing: the YouTube sign-in does not allow reading them yet.'), '', '## What this suggests', ''] + advice(al, came)
    o += ['', '## Best and weakest this week', ''] + [f"- {r['views']} views: {r['title']} ({r['format']}, {r['hour']})" for r in (B if len(B) < 7 else B[:3] + B[-3:])] + ['', '## From YouTube to the game, the last 14 days', ''] + site + ['', '## This week', ''] + table(wk) + places(al) + ['## All videos so far', ''] + table(al)
    return '\n'.join(o + ['"Stayed" is the share of plays that went past the first seconds (YouTube calls them engaged views): the rest swiped away. "Watched" above 100% means people let it run again. Shares, comments and subscribers are per 1,000 plays.', '', 'Fewer than five videos in a row of a table is a hint, not a result.'])
def knock(t):
    """rehearsal: would an upload be let in? Only the sign-in is tried. An upload is never begun: YouTube makes an empty video out of every upload that is begun, even when no file follows"""
    q = {k: os.environ[v].strip() for k, v in (('client_id', 'YT_CLIENT_ID'), ('client_secret', 'YT_CLIENT_SECRET'), ('refresh_token', 'YT_REFRESH_TOKEN'))}; r = json.loads(http(OAUTH, urllib.parse.urlencode(dict(q, grant_type='refresh_token')).encode())[1]); ok = bool(r.get('access_token')) and 'youtube' in r.get('scope', 'youtube'); print('the upload sign-in works' if ok else 'the upload sign-in does NOT work'); return 0 if ok else 1
def alert(bad):
    open('alert.md', 'w').write('\n'.join(['Something needs a look:', ''] + ['- ' + b for b in bad] + ['', 'The next run tries again by itself. If this stays open for a day, tell Claude.']) if bad else ''); print('\n'.join(bad) or 'all good')
if __name__ == '__main__':
    a = sys.argv[1:] or ['help']
    if a[0] == 'active': print('yes' if active(a[1] if len(a) > 1 else now().astimezone(NY).date().isoformat()) else 'no')
    elif a[0] == 'older': d = a[1] if len(a) > 1 else now().astimezone(NY).date().isoformat(); PLAN['start'] = d; T = taken(d); print(f'{d}: {len(T)} from the older system |', ', '.join(f"{m} takes {PLAN['slots'][s]}" for s, m in T.items()) or '-', '| free:', ', '.join(v for s, v in PLAN['slots'].items() if s not in T) or 'none')
    elif a[0] in ('todo', 'make'): print(json.dumps((todo if a[0] == 'todo' else make)(now(a[1] if len(a) > 1 else None))))
    elif a[0] == 'shelf':
        F, why = films(); print(why, '|', len(F), 'titles')      # numbers only: this is printed in a public log
        try: L = {o['name']: (o.get('metadata') or {}).get('size', 0) for o in json.loads(shelf('object/list/shelf', json.dumps(dict(prefix='', limit=200)).encode(), 'application/json'))}
        except Exception as e: L = {}
        there = [k for k in F if L.get(k + '.mp4', 0) > 300_000]; print('films there:', len(there), '| improved versions:', sum(L.get(k + 'b.mp4', 0) > 300_000 for k in F), '| still missing:', ', '.join(k for k in F if k not in there) or 'none'); sys.exit(0 if there else 1)
    elif a[0] == 'films': look_for_films()
    elif a[0] == 'channel': sys.exit(channel())
    elif a[0] in ('publish', 'verify'): b = publish(a[1], now(a[2] if len(a) > 2 else None)) if a[0] == 'publish' else verify(now(a[1] if len(a) > 1 else None)); alert(b); sys.exit(1 if b else 0)
    elif a[0] == 'report': rd = known; print(full(rd(a[1]), rd(a[2]) if len(a) > 2 else {}, now(a[3] if len(a) > 3 else None)))
    elif a[0] == 'reportday': n = nth(a[1]); print(n if n >= 14 and n % 14 == 0 and PLAN.get('status') == 'on' else '')
    elif a[0] == 'knock': sys.exit(knock(now()))
    elif a[0] == 'fetch':      # a private note from the shelf (what viewers watched), for the choice of tomorrow's stories. Its numbers are never printed
        try: b = shelf('object/shelf/' + a[1]); open(a[2], 'wb').write(b); print('fetched')      # read first: a miss leaves no empty file behind
        except Exception: print('nothing there yet')
    elif a[0] == 'store': shelf('object/shelf/' + a[2], open(a[1], 'rb').read(), 'text/markdown; charset=utf-8'); print('stored on the private shelf')
    elif a[0] == 'rehearse': address(a[1] + '/video.mp4'); b, e = check(a[1] + '/video.mp4', json.load(open(a[1] + '/meta.json')), {}); b += WARN; print(b or 'passes every check', '|', e and e['secs'], 'seconds | runs in the race:', e and (e['race'] or '-').count('/') + 1); sys.exit(1 if b else 0)
    elif a[0] == 'plan':
        for n in range(PLAN.get('days') or 28): d = (D(PLAN['start'] or '2026-01-05') + datetime.timedelta(days=n)).isoformat(); PLAN['start'] = PLAN['start'] or '2026-01-05'; print(d, D(d).strftime('%a'), *[f"{PLAN['slots'][s]} {what(d, s)[0]}" for s in PLAN['slots']], sep=' | ')
    else: print(__doc__)
