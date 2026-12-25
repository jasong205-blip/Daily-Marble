"""TikTok and Instagram Reels: the day's three checked videos, through Buffer (an official partner of both, free plan). Each platform gets its own words, hashtags and times.
     python3 social.py page               puts the scheduled videos on the owner's download page, with words for TikTok and Instagram (always on)
     python3 social.py check              is the key right, are the two channels Daily Marble's own, and does Buffer still understand us? Posts nothing
     python3 social.py publish FOLDER     schedules what the publisher made and checked (FOLDER/<key>/), once per platform
     python3 social.py verify             did everything that was due really go out? Writes to alert.md if not
   data/schedule.json, "social": status "on" is the owner's approval, and "channels" are the only two accounts this may ever post to: any other account in Buffer is refused.
   Key: the GitHub secret BUFFER_API_KEY. What was posted is in social.json next to published.json. A place is written down there before it is sent, so nothing goes out twice."""
import datetime, json, os, re, subprocess, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import publisher as P
CFG = P.PLAN.get('social') or {}; NET = ('tiktok', 'instagram'); STATE = os.path.join(os.path.dirname(os.path.abspath(P.STATE)), 'social.json'); API = os.environ.get('BUFFER_API', 'https://api.buffer.com'); KEY = os.environ.get('BUFFER_API_KEY', '').strip()
def load():
    try: return json.load(open(STATE))
    except FileNotFoundError: return {}
def save(s): json.dump(s, open(STATE + '.tmp', 'w'), indent=1, ensure_ascii=False); os.replace(STATE + '.tmp', STATE)
def ask(q, **v):
    r = json.loads(P.http(API, json.dumps(dict(query=q, variables=v)).encode(), {'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json', 'User-Agent': 'publisher/1'}, 'POST')[1])
    if r.get('errors'): raise RuntimeError('Buffer said: ' + '; '.join(str(e.get('message')) for e in r['errors'])[:300])
    return r['data']
def channels():
    """the two approved accounts, by platform. Anything else in the same Buffer account is left alone"""
    o = []
    for g in ask('query { account { organizations { id name } } }')['account']['organizations']: o += [dict(c, org=g['id']) for c in ask('query($i: ChannelsInput!) { channels(input: $i) { id name service isDisconnected } }', i=dict(organizationId=g['id']))['channels']]
    r = {}
    for n in NET:
        want = str((CFG.get('channels') or {}).get(n) or '').lstrip('@').lower(); m = [c for c in o if c['service'] == n and want and c['name'].lstrip('@').lower() == want]
        if len(m) == 1: r[n] = m[0]
    return r, o
TAGS = dict(tiktok=dict(race='#marblerace #marblerun #pickacolor #satisfying #browsergame', film='#animation #3danimation #marbles #funny #cartoon'),
            instagram=dict(race='#marblerace #marblerun #marbles #satisfyingvideos #oddlysatisfying #webgame #indiegame', film='#animation #3danimation #characteranimation #marbles #funnyreels #shortfilm #cartoon'))
def words(n, m):
    """the first line is the hook and has to work alone: both apps cut the rest off"""
    film = m['format'] in P.CARTOONS; hook = re.sub(r'\s*(Marble Race|Close Finish!|Photo Finish!)\s*', ' ', m['title']).strip(); body = re.sub(r'\s*#\w+', '', str(m.get('caption') or '')).strip(); body = re.split(r'(?<=[.!?])\s', body)[0]; ask_ = re.split(r'(?<=[.!?])\s', str(m.get('pin') or '').strip())[0]
    ask_ = ask_ if ask_.endswith('?') else ('Which one are you?' if film or m['format'] == 'couch' else 'Did you see that coming?' if m['format'] in ('hunt', 'duel', 'finish') else 'Which color did you pick?'); play = 'Free to play in your browser: dailymarble.net' if n == 'tiktok' else 'New track every day, free in your browser. dailymarble.net, link in bio 🏁'; tags = TAGS[n]['film' if film or m['format'] == 'couch' else 'race']
    if film and 'animated' not in body.lower(): body += ' Animated.'
    return '\n'.join([hook, ask_, play, tags]) if n == 'tiktok' else '\n\n'.join([hook, body, ask_, play, tags])
def when(n, k, t):
    day, slot = k.split('/'); h, m = map(int, CFG['slots'][n][slot].split(':')); d = datetime.datetime.combine(P.D(day), datetime.time(h, m), P.NY)
    return d if d > t + datetime.timedelta(minutes=10) else t + datetime.timedelta(minutes=15) if t - d < datetime.timedelta(hours=3) else None
def link(k):
    """Buffer fetches the film from the private shelf through an address that works for five days and that nobody can guess"""
    u = os.environ['SUPABASE_URL'].rstrip('/'); r = json.loads(P.shelf(f"object/sign/shelf/social/{k.replace('/', '-')}.mp4", json.dumps(dict(expiresIn=432000)).encode(), 'application/json')); return u + '/storage/v1' + r['signedURL']
MAKE = 'mutation($i: CreatePostInput!) { createPost(input: $i) { __typename ... on PostActionSuccess { post { id status dueAt } } ... on MutationError { message } } }'
def small(f, rate='2500k'):
    """a lighter copy: both apps compress it again anyway, and the free plan's traffic is limited"""
    o = f + '/social.mp4'; subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f + '/video.mp4', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-maxrate', rate, '-bufsize', '9000k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', o], check=True); return o
def on(): return CFG.get('status') == 'on' and bool(KEY)
def publish(folder, t):
    """takes the files the publisher just checked (published.json says which), and tries again with the copy on the shelf if a platform failed earlier"""
    S, Y, bad, C = load(), P.state(), [], None
    for k, y in Y.items():
        if not y.get('id') or not P.active(k.split('/')[0]) or P.D(k.split('/')[0]) < t.astimezone(P.NY).date(): continue
        s = S.setdefault(k, {}); todo = [n for n in NET if n not in s]
        if not todo: continue
        f = y.get('folder') or ''; b = f"social/{k.replace('/', '-')}"
        try:
            if os.path.exists(os.path.join(f, 'video.mp4')) and not s.get('stored'):
                m = json.load(open(f + '/words.json')); P.shelf(f'object/shelf/{b}.mp4', open(small(f), 'rb').read(), 'video/mp4'); P.shelf(f'object/shelf/{b}.json', json.dumps(m).encode(), 'application/json'); s['stored'] = 1; save(S)
            m = json.loads(P.shelf(f'object/shelf/{b}.json')); url = link(k)
        except Exception as e: bad.append(f'{k}: the film for TikTok and Instagram is not on the shelf ({type(e).__name__})'); continue
        try: C = C if C is not None else channels()[0]
        except Exception as e: bad.append(f'{k}: Buffer could not be reached: {e}'); break
        for n in todo:
            d = when(n, k, t)
            if n not in C or C[n].get('isDisconnected'): bad.append(f'{k}: {n} is not connected in Buffer'); continue
            if not d: continue
            s[n] = dict(sending=t.isoformat(timespec='minutes')); save(S)
            if not P.keep(): del s[n]; save(S); bad.append(f'{k}: {n} not sent, because the list could not be saved first'); continue
            i = dict(channelId=C[n]['id'], text=words(n, m), schedulingType='automatic', mode='customScheduled', dueAt=d.astimezone(P.UTC).strftime('%Y-%m-%dT%H:%M:%S.000Z'), assets=[dict(video=dict(url=url, metadata=dict(thumbnailOffset=700)))], metadata={n: dict(type='reel', shouldShareToFeed=True) if n == 'instagram' else dict(title=m['title'][:88], isBrandOrganic=True)})
            try: r = ask(MAKE, i=i)['createPost']
            except RuntimeError as e:
                if re.search('no connection|said 5', str(e)): bad.append(f'{k}: {n}: the connection broke. It may or may not be scheduled, so it is not sent again: {e}'); P.keep(); continue
                del s[n]; save(S); P.keep(); bad.append(f'{k}: {n} refused: {e}'); continue
            if not r.get('post'): del s[n]; save(S); P.keep(); bad.append(f"{k}: {n} refused: {r.get('message')}"); continue
            s[n] = dict(post=r['post']['id'], at=d.astimezone(P.UTC).isoformat(timespec='minutes'), format=y['format']); save(S); print(k, n, 'scheduled for', s[n]['at']); P.keep() or bad.append(f'{k}: {n} scheduled, but the list could not be saved')
    return bad
def verify(t):
    S, bad = load(), []
    for k, s in S.items():
        for n in NET:
            q = s.get(n) or {}
            if 'sending' in q and P.now(q['sending']) > t - datetime.timedelta(days=2): bad.append(f'{k}: {n} was cut off while sending. Look in Buffer whether it is there')
            if not q.get('post') or q.get('seen') or P.now(q['at']) > t - datetime.timedelta(minutes=30): continue
            try: r = ask('query($i: PostInput!) { post(input: $i) { id status externalLink error { message } } }', i=dict(id=q['post']))['post']
            except RuntimeError as e: bad.append(f'{k}: {n}: {e}'); continue
            if r['status'] == 'sent': q.update(seen=t.isoformat(timespec='minutes'), url=r.get('externalLink')); print(k, n, 'is out')
            else: bad.append(f"{k}: {n} did not go out: {r['status']} {(r.get('error') or {}).get('message') or ''}")
        if s.get('stored') == 1 and all((s.get(n) or {}).get('seen') for n in NET):      # out on both: the copy is not needed any more
            try: [P.shelf(f"object/shelf/social/{k.replace('/', '-')}.{e}", method='DELETE') for e in ('mp4', 'json')]; s['stored'] = 'removed'
            except Exception: pass
    save(S); return bad
def check():
    if not KEY: print('no BUFFER_API_KEY yet'); return 1
    C, o = channels(); print('accounts in Buffer:', len(o), '| approved and found:', ', '.join(n + (' (DISCONNECTED)' if C[n].get('isDisconnected') else '') for n in C) or 'none'); miss = [n for n in NET if n not in C]
    # does Buffer still have every field we use?
    def fields(t): return {f['name'] for f in ((ask('query($n: String!) { __type(name: $n) { inputFields { name } } }', n=t)['__type'] or {}).get('inputFields') or [])}
    lost = [f'{t}.{f}' for t, w in (('CreatePostInput', ('channelId', 'text', 'schedulingType', 'mode', 'dueAt', 'assets', 'metadata')),) for f in w if f not in fields(t)]
    print('fields missing at Buffer:', lost or 'none'); print('not connected yet:', ', '.join(miss) or 'nothing'); return 1 if miss or lost else 0
def page(t):
    """the owner's download page (videos.html): every scheduled video once, clean and light, with the words for TikTok and Instagram. Real races as soon as they are made, films only once they are public"""
    S, bad, F = P.state(), [], None; u, key = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY'].strip(); import cup
    for k, y in S.items():
        day, slot = k.split('/')
        if not y.get('id') or y.get('page') or P.D(day) < t.astimezone(P.NY).date() - datetime.timedelta(days=2): continue
        film = y['format'] in P.CARTOONS; f = y.get('folder') or ''
        if film and not y.get('seen'): continue
        try:
            if film:
                F = F if F is not None else P.films()[0]; m = dict(F[y['format']], caption=F[y['format']]['text'], format=y['format']); f = '/tmp/page-' + y['format']; os.makedirs(f, exist_ok=True); open(f + '/video.mp4', 'wb').write(P.shelf(f"object/shelf/{y['format']}.mp4"))
            elif os.path.exists(f + '/video.mp4'): m = json.load(open(f + '/meta.json'))
            else: continue
            put = lambda path, data, ctype: P.http(f'{u}/storage/v1/object/daily/{path}', data, {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': ctype, 'x-upsert': 'true', 'cache-control': '60'}, 'POST', 300)
            put(f'{day}/yt-{slot}.mp4', open(small(f, '4500k'), 'rb').read(), 'video/mp4'); l = cup.read(u, f'{day}/videos.json') or {'date': day, 'videos': []}
            e = dict(mode='yt-' + slot, title=m['title'], caption=P.words(m), tiktok=words('tiktok', m), instagram=words('instagram', m), pin=m.get('pin') or '', format=y['format'], url=f'{u}/storage/v1/object/public/daily/{day}/yt-{slot}.mp4'); l['videos'] = [v for v in l['videos'] if v.get('mode') != e['mode']] + [e]
            put(f'{day}/videos.json', json.dumps(l, indent=1, ensure_ascii=False).encode(), 'application/json'); ix = cup.read(u, 'index.json') or []
            if day not in ix: put('index.json', json.dumps(sorted(set(ix + [day]), reverse=True)[:60]).encode(), 'application/json')
            if not film: cup.add(u, key, m, day, 'yt-' + slot)
            y['page'] = 1; P.save(S); print(k, 'is on the download page')
        except Exception as e: bad.append(f'{k}: the download page did not get it ({type(e).__name__}: {str(e)[:120]})')
    return bad
if __name__ == '__main__':
    a = sys.argv[1:] or ['help']; t = P.now(os.environ.get('NOW')) if os.environ.get('NOW') else P.now()
    if a[0] == 'check': sys.exit(check())
    elif a[0] == 'page': b = page(t); open('alert.md', 'a').write(''.join(f'- {x}\n' for x in b)); print('\n'.join(b) or 'download page: up to date'); sys.exit(1 if b else 0)
    elif a[0] in ('publish', 'verify'):
        if not on(): print('TikTok and Instagram: switched off'); sys.exit(0)
        b = publish(a[1], t) if a[0] == 'publish' else verify(t); open('alert.md', 'a').write(''.join(f'- {x}\n' for x in b)); print('\n'.join(b) or 'all good'); sys.exit(1 if b else 0)
    else: print(__doc__)
