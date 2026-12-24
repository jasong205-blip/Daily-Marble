"""How much of each Short people watch (YouTube Analytics API, free). Needs the channel's sign-in to include the "yt-analytics.readonly" permission;
   the current one can only upload. Until the owner signs in again with it, this says so and the learning goes on without it.
     python3 ytretention.py HISTORY.json OUT.json     Env: YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN"""
import datetime, json, os, sys, urllib.error, urllib.parse, urllib.request
V = json.load(open(sys.argv[1])).get('videos', {}); out = {}
try:
    b = urllib.parse.urlencode({'client_id': os.environ['YT_CLIENT_ID'], 'client_secret': os.environ['YT_CLIENT_SECRET'], 'refresh_token': os.environ['YT_REFRESH_TOKEN'], 'grant_type': 'refresh_token'}).encode()
    with urllib.request.urlopen('https://oauth2.googleapis.com/token', data=b, timeout=30) as r: tok = json.loads(r.read())
    if 'yt-analytics' not in tok.get('scope', ''): print('YouTube Analytics is not connected yet: the sign-in only allows', tok.get('scope')); raise SystemExit(0)
    ids = list(V); today = datetime.date.today().isoformat()
    for i in range(0, len(ids), 100):
        q = urllib.parse.urlencode({'ids': 'channel==MINE', 'startDate': '2026-12-01', 'endDate': today, 'metrics': 'views,averageViewDuration,averageViewPercentage,subscribersGained,shares', 'dimensions': 'video', 'filters': 'video==' + ','.join(ids[i:i + 100])})
        with urllib.request.urlopen(urllib.request.Request('https://youtubeanalytics.googleapis.com/v2/reports?' + q, headers={'Authorization': 'Bearer ' + tok['access_token']}), timeout=60) as r: J = json.loads(r.read())
        n = [c['name'] for c in J.get('columnHeaders', [])]
        for row in J.get('rows', []): x = dict(zip(n, row)); out[x.pop('video')] = x
    print('watch data for', len(out), 'videos')
except KeyError as e: print('YouTube is not set up:', e)
except urllib.error.HTTPError as e: print('YouTube Analytics said no:', e.code, e.read()[:300].decode('utf-8', 'replace'))
finally: json.dump(out, open(sys.argv[2], 'w'))
