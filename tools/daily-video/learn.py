"""What works, judged fairly. Reads the history of posted videos, compares them at the same age, and decides what to try next.
     python3 learn.py HISTORY.json [--stats stats.json] [--retention retention.json] [--out learned.json] [--report report.md] [--today YYYY-MM-DD]
   Fair means:  - views are compared 72 h after posting (or 24 h, never a day-old video against a week-old one)
                - big and small days are compared on a log scale, and a handful of videos is pulled toward the channel's average until there is evidence
                - "better" is only ever said with at least 8 videos on each side and better than 97 in 100 odds, stricter the more pairs are compared; otherwise the report says it isn't known yet
                - every format keeps at least 1 video in 8, so nothing is written off early
   learned.json is read by the studio: weights per story, and which hook, length and voice to try today.
   The report holds player numbers, so it is never committed: weekly_report.py puts it in the private table the owner reads."""
import argparse, datetime, json, math, random, statistics as st
A = argparse.ArgumentParser(); A.add_argument('hist'); A.add_argument('--stats'); A.add_argument('--retention'); A.add_argument('--out'); A.add_argument('--report'); A.add_argument('--today')
a = A.parse_args(); load = lambda p: json.load(open(p)) if p else {}
H, SITE, RET = load(a.hist).get('videos', {}), load(a.stats), load(a.retention)
today = datetime.date.fromisoformat(a.today) if a.today else datetime.datetime.now(datetime.timezone.utc).date(); rnd = random.Random(today.isoformat())
NEED, SURE, PULL, FLOOR = 8, .975, 4, .125
def ts(s): 
    d = datetime.datetime.fromisoformat(s.replace('Z', '+00:00')); return d if d.tzinfo else d.replace(tzinfo=datetime.timezone.utc)
def at(e, h):
    """views at h hours: read between the two nearest snapshots, never guessed from one far away"""
    if not e.get('published'): return None
    p = ts(e['published']); S = [((ts(s[0]) - p).total_seconds() / 3600, s[1]) for s in e.get('snaps', [])]; S = [(t, v) for t, v in S if t >= 0]
    for (t0, v0), (t1, v1) in zip([(0, 0)] + S, S):
        if t0 <= h <= t1: return None if t1 - h > 18 and h - t0 > 18 else v0 + (v1 - v0) * (h - t0) / max(1e-6, t1 - t0)
    return None
V, waiting, undated = [], 0, 0
for i, e in H.items():
    if not e.get('published'): undated += 1; continue
    v72, v24 = at(e, 72), at(e, 24)
    if v24 is None: waiting += 1; continue
    V.append({'id': i, 'kind': e.get('format') if str(e.get('mode', '')).startswith('studio') and e.get('format') in ('duel', 'hunt', 'pick', 'quiz', 'liar', 'cam') else 'old ' + (e.get('kind') or 'other'), 'v24': v24, 'v72': v72, 'likes': (e.get('snaps') or [[0, 0, 0]])[-1][2] or 0, 'views': (e.get('snaps') or [[0, 0]])[-1][1],
              'secs': e.get('secs') or 0, 'exp': e.get('exp') or {}, 'title': e.get('title', ''), 'day': e.get('day', ''), 'ret': (RET.get(i) or {}).get('averageViewPercentage'), 'subs': (RET.get(i) or {}).get('subscribersGained')})
use72 = sum(v['v72'] is not None for v in V) >= max(6, len(V) * .6); base = [v for v in V if not use72 or v['v72'] is not None]
for v in base: v['y'] = math.log1p(v['v72'] if use72 else v['v24'])
def z(xs): m = st.mean(xs); s = st.pstdev(xs) or 1; return [(x - m) / s for x in xs]
if base:   # one score: how many watched, how much of it they watched (once YouTube Analytics is connected), and whether they liked it
    R = [v for v in base if v['ret'] is not None]; zy = z([v['y'] for v in base]); zl = z([v['likes'] / max(30, v['views']) for v in base]); zr = dict(zip([v['id'] for v in R], z([v['ret'] for v in R]))) if len(R) >= 6 else {}
    for v, y, l in zip(base, zy, zl): v['s'] = .45 * y + .4 * zr[v['id']] + .15 * l if v['id'] in zr else .85 * y + .15 * l
def arms(key):
    G = {}
    for v in base:
        k = key(v)
        if k not in (None, ''): G.setdefault(str(k), []).append(v['s'])
    sd = (st.pstdev([v['s'] for v in base]) or 1) if base else 1
    return {k: {'n': len(x), 'mean': sum(x) / (len(x) + PULL), 'sd': sd / math.sqrt(len(x) + PULL)} for k, x in G.items()}
def odds(G, extra=()):
    """chance that each arm is the best one, by drawing from what is known about each (Thompson sampling); arms never tried start at average, unsure"""
    G = dict(G); [G.setdefault(k, {'n': 0, 'mean': 0, 'sd': .5}) for k in extra]; W = {k: 0 for k in G}
    for _ in range(4000): W[max(G, key=lambda k: rnd.gauss(G[k]['mean'], G[k]['sd']))] += 1
    return {k: w / 4000 for k, w in W.items()}, G
def verdict(G):
    L = sorted(G, key=lambda k: -G[k]['mean']); out = []; pairs = max(1, sum(1 for i, k in enumerate(L) for q in L[i + 1:] if min(G[k]['n'], G[q]['n']) >= NEED)); sure = 1 - (1 - SURE) / pairs   # comparing many pairs finds flukes: ask for more certainty
    for i, k in enumerate(L):
        for q in L[i + 1:]:
            p = .5 * (1 + math.erf((G[k]['mean'] - G[q]['mean']) / math.sqrt(2 * (G[k]['sd'] ** 2 + G[q]['sd'] ** 2) + 1e-9)))
            if min(G[k]['n'], G[q]['n']) >= NEED and p >= sure: out.append((k, q, p))
    return out
STORIES = ['duel', 'hunt', 'pick', 'quiz', 'liar', 'cam']; TRY = {'hook': ['number', 'question']}   # one thing at a time, or nothing can be learned
K = arms(lambda v: v['kind']); pk, K2 = odds({k: v for k, v in K.items() if k in STORIES}, STORIES); w = {k: max(FLOOR, p) for k, p in pk.items()}; t = sum(w.values())
learned = {'made': today.isoformat(), 'videos': len(base), 'weights': {k: round(x / t, 3) for k, x in w.items()}, 'try': {}}
for dim, opts in TRY.items():
    p, _ = odds({k: v for k, v in arms(lambda v: v['exp'].get(dim)).items() if k in opts}, opts); q = {k: max(.15, x) for k, x in p.items()}; learned['try'][dim] = rnd.choices(list(q), weights=list(q.values()))[0]
if a.out: json.dump(learned, open(a.out, 'w'), indent=1)
# ---------- the weekly report and the to-do list that carries over ----------
J = SITE.get('journey') or {}; D = SITE.get('days') or {}
def week(off): 
    ks = [(today - datetime.timedelta(days=i + 1 + off * 7)).isoformat() for i in range(7)]; s = lambda k: sum((J.get(d) or {}).get(k, 0) for d in ks); u = lambda k: sum(((D.get(d) or {}).get(k) or {}).get('u', 0) for d in ks)
    return {**{k: s(k) for k in ('opened', 'raced', 'finished', 'saved', 'next_day', 'youtube')}, 'visits': u('visit'), 'racers': u('race_finish'), 'days': sum(d in D for d in ks), 'videos': [v for v in V if v['day'] in ks]}
W0, W1 = week(0), week(1); pc = lambda x, y: f'{x / y * 100:.0f}%' if y else '-'
def move(x, y): 
    if x + y < 20: return ' (too few to compare)'
    s = (x - y) / math.sqrt(max(1, x + y)); return f' ({"up" if x > y else "down"} from {y})' if abs(s) > 2 else f' (about the same as {y})'
O = [f'# Daily Marble, week to {today.isoformat()}', '', '## Players', '']
if W0['days']: O += [f'- Player-days: {W0["visits"]}{move(W0["visits"], W1["visits"])}. Finished a race: {W0["racers"]}{move(W0["racers"], W1["racers"])}.']
if W0['opened']: O += [f'- New people: {W0["opened"]}{move(W0["opened"], W1["opened"])}. Raced {pc(W0["raced"], W0["opened"])}, finished {pc(W0["finished"], W0["opened"])}, saved a name {pc(W0["saved"], W0["opened"])}, back the next day {pc(W0["next_day"], W0["opened"])}. Known to come from YouTube: {W0["youtube"]} (most type the address, so the real number is higher).']
if not W0['days']: O += ['- No visitor numbers were available.']
O += ['', '## Videos', '', f'- {len(W0["videos"])} new ones old enough to count; {waiting} are too young, {undated} have no posting time on record (YT_API_KEY fixes that).', f'- Compared at {72 if use72 else 24} hours. ' + ('Includes how much people watched.' if any(v["ret"] is not None for v in base) else 'How long people watch is not connected yet, so this is views and likes only.'), '', '| Story | Videos | Typical views | Chance it is the best |', '|---|---|---|---|']
pall, _ = odds(K) if K else ({}, 0)
for k in sorted(K, key=lambda k: -K[k]['mean']): x = sorted(v['v72'] if use72 else v['v24'] for v in base if v['kind'] == k); O.append(f'| {k} | {K[k]["n"]} | {x[len(x) // 2]:.0f} | {pall[k] * 100:.0f}% |')
ver = verdict(K); O += ['', '**What can be said:** ' + ('; '.join(f'{k} does better than {q} ({p * 100:.0f}% sure)' for k, q, p in ver) + '.' if ver else f'nothing for certain yet. A verdict needs {NEED} videos of each kind.')]
if base: b = max(W0['videos'] or V, key=lambda v: v['v72'] or v['v24']); O += [f'- Best of the week: "{b["title"]}", {b["views"]} views.']
T = []
if undated: T.append(('Set the YT_API_KEY secret', f'{undated} videos have no posting time, so they cannot be compared'))
if not any(v['ret'] is not None for v in base): T.append(('Connect YouTube Analytics (one sign-in)', 'shows where people stop watching, the best guide to better hooks'))
if W0['opened'] >= 30:
    for k, base_k, floor, why in (('raced', 'opened', .6, 'the first screen loses people'), ('finished', 'raced', .55, 'the first race is too hard or too slow to load'), ('saved', 'finished', .35, 'finishers leave without a name'), ('next_day', 'finished', .15, 'too few come back')):
        if W0[base_k] and W0[k] / W0[base_k] < floor: T.append((f'Improve "{k.replace("_", " ")}": {pc(W0[k], W0[base_k])} of those who {"opened" if base_k == "opened" else base_k}', why))
O += ['', '## Next', ''] + ([f'{i + 1}. **{x}**: {y}.' for i, (x, y) in enumerate(T)] or ['Nothing stands out. Keep going.']) + ['', f'Trying next: opening with a {learned["try"]["hook"]}.', '']
if a.report: open(a.report, 'w').write('\n'.join(O))
else: print('\n'.join(O))
