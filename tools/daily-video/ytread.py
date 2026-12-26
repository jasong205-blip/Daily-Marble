"""Looks at the channel's own videos with the sign-in that can only read (YT_STATS_*), or with a plain API key if there is one. Used for view counts and to see that what should be public is public.
   Never prints a secret or an answer. available() is False when there is no way to look: say so, never call that 'all good'."""
import json, os, urllib.parse, urllib.request
API, TOKEN = os.environ.get('YT_API', 'https://www.googleapis.com'), os.environ.get('YT_TOKEN_URL', 'https://oauth2.googleapis.com/token')
_t = {}
def _keys(): return [os.environ.get('YT_STATS_' + k, '').strip() for k in ('CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN')], os.environ.get('YT_API_KEY', '').strip()
def available(): s, k = _keys(); return all(s) or bool(k)
def videos(ids, part='status,snippet,statistics'):
    """{id: what YouTube knows about it}. With the sign-in this includes videos that are still waiting for their minute (status.publishAt)"""
    s, k = _keys(); out = {}
    if all(s) and 't' not in _t:
        with urllib.request.urlopen(TOKEN, data=urllib.parse.urlencode(dict(client_id=s[0], client_secret=s[1], refresh_token=s[2], grant_type='refresh_token')).encode(), timeout=30) as r: _t['t'] = json.loads(r.read())['access_token']
    for i in range(0, len(ids), 50):
        q = {'part': part, 'id': ','.join(ids[i:i + 50]), 'maxResults': 50}; h = {'Authorization': 'Bearer ' + _t['t']} if 't' in _t else {}
        if not h: q['key'] = k
        with urllib.request.urlopen(urllib.request.Request(f'{API}/youtube/v3/videos?' + urllib.parse.urlencode(q), headers=h), timeout=60) as r: out.update({v['id']: v for v in json.loads(r.read()).get('items', [])})
    return out
def uploads(n=50):
    """the newest uploads of the channel the sign-in belongs to, whatever their state: {id: video}"""
    videos([]);  h = {'Authorization': 'Bearer ' + _t['t']} if 't' in _t else {}
    def get(p, **q):
        with urllib.request.urlopen(urllib.request.Request(f'{API}/youtube/v3/{p}?' + urllib.parse.urlencode(q), headers=h), timeout=60) as r: return json.loads(r.read())
    pl = get('channels', part='contentDetails', mine='true')['items'][0]['contentDetails']['relatedPlaylists']['uploads']; ids, tok = [], None
    while len(ids) < n:
        j = get('playlistItems', part='contentDetails', playlistId=pl, maxResults=50, **({'pageToken': tok} if tok else {})); ids += [i['contentDetails']['videoId'] for i in j.get('items', [])]; tok = j.get('nextPageToken')
        if not tok: break
    return videos(ids[:n], 'status,snippet')
