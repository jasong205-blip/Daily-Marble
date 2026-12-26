"""How much of each Short people watch (YouTube Analytics API, free). It has its own sign-in, which can only READ statistics: YT_STATS_CLIENT_ID, YT_STATS_CLIENT_SECRET,
   YT_STATS_REFRESH_TOKEN. The uploader's sign-in (YT_CLIENT_ID and so on) is never used or changed here, so nothing in this file can stop an upload.
   Without the three secrets this says so, and the reports go on without watch time.
     python3 ytretention.py HISTORY.json OUT.json
     python3 ytretention.py check                    does the sign-in work, and is it only for reading? Prints no numbers (the log is public)"""
import datetime, json, os, sys, urllib.error, urllib.parse, urllib.request
TOKEN, REPORTS = os.environ.get('YT_TOKEN_URL', 'https://oauth2.googleapis.com/token'), os.environ.get('YT_REPORTS_URL', 'https://youtubeanalytics.googleapis.com/v2/reports')
CHECK = sys.argv[1:] == ['check']; out = {}; K = [os.environ.get('YT_STATS_' + k, '').strip() for k in ('CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN')]
def ask(tok, **q):
    with urllib.request.urlopen(urllib.request.Request(REPORTS + '?' + urllib.parse.urlencode({'ids': 'channel==MINE', 'startDate': '2026-12-01', 'endDate': datetime.date.today().isoformat(), **q}), headers={'Authorization': 'Bearer ' + tok}), timeout=60) as r: J = json.loads(r.read())
    n = [c['name'] for c in J.get('columnHeaders', [])]; return [dict(zip(n, row)) for row in J.get('rows') or []]
def why(e):
    """only Google's short reason, never the request"""
    try: j = json.loads(e.read()).get('error'); return j if isinstance(j, str) else (j.get('errors') or [{}])[0].get('reason') or j.get('status')
    except Exception: return ''
def main():
    if not all(K): print('YouTube statistics: not connected yet (YT_STATS_* are missing)'); return 0
    try:
        with urllib.request.urlopen(TOKEN, data=urllib.parse.urlencode(dict(client_id=K[0], client_secret=K[1], refresh_token=K[2], grant_type='refresh_token')).encode(), timeout=30) as r: tok = json.loads(r.read())
        sc = tok.get('scope', '').split(); more = [s for s in sc if not s.endswith('.readonly')]
        if not any(s.endswith('/yt-analytics.readonly') for s in sc): print('YouTube statistics: the sign-in works, but the statistics permission is missing'); return 1
        if CHECK:
            ask(tok['access_token'], metrics='views'); there = ask(tok['access_token'], metrics='views', dimensions='video', maxResults=1, sort='-views')
            print('YouTube statistics: connected,', 'and it can only read' if not more else 'but it can do more than read', '|', 'videos found' if there else 'NO VIDEOS: is it the right channel?'); return 0 if there else 1
        ids = list(json.load(open(sys.argv[1])).get('videos', {}))
        for i in range(0, len(ids), 100):
            for m in ('views,engagedViews,averageViewDuration,averageViewPercentage,subscribersGained,shares,comments,likes', 'views,averageViewDuration,averageViewPercentage,subscribersGained,shares,comments,likes', 'views,averageViewDuration,averageViewPercentage,subscribersGained,shares'):      # the most Google will give in one question
                try: R = ask(tok['access_token'], metrics=m, dimensions='video', filters='video==' + ','.join(ids[i:i + 100])); break
                except urllib.error.HTTPError as e:
                    if e.code != 400 or m.count(',') < 5: raise
            for x in R: out[x.pop('video')] = x
        print('watch data for', len(out), 'videos'); return 0
    except urllib.error.HTTPError as e: print('YouTube statistics: Google said no:', e.code, why(e)); return 1
    except Exception as e: print('YouTube statistics: could not be read:', type(e).__name__); return 1
r = main()
if CHECK: sys.exit(r)
json.dump(out, open(sys.argv[2], 'w'))
