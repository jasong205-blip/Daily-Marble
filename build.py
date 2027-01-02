"""Build the website from the game file: python3 build.py  ->  site/index.html"""
import re,os,hashlib,json
def slim(page):
    """The served page without the notes for programmers: they are a seventh of what a phone has to fetch before it can start. The code itself stays as it is.
    tools/test/slim.mjs proves it: the program with and without notes is the same, piece by piece."""
    def css(m):return m[1]+re.sub(r'/\*.*?\*/','',m[2],flags=re.S)+m[3]
    page=re.sub(r'(<style[^>]*>)(.*?)(</style>)',css,page,flags=re.S)
    return re.sub(r'(<script>)(.*?)(</script>)',lambda m:m[1]+js(m[2])+m[3],page,flags=re.S)
def js(s):
    out=[];i=0;n=len(s);stack=[];last=''          # last: the last thing that was not a space or a note, to tell a division from a pattern
    WORD=re.compile(r'[\w$]+');KEY={'return','typeof','case','in','of','delete','void','throw','new','else','do','await','yield','instanceof'}
    def template(i):                              # from the character after ` or } to the closing ` or the next ${
        while s[i]!='`':
            if s[i]=='\\':i+=2
            elif s.startswith('${',i):return i+2,True
            else:i+=1
        return i+1,False
    while i<n:
        c=s[i];two=s[i:i+2]
        if two=='/*' or two=='//':
            e=s.index('*/',i)+2 if two=='/*' else (s.find('\n',i) if s.find('\n',i)>=0 else n)
            t=s[i:e];prev=out[-1][-1:] if out else '';nxt=s[e:e+1]
            if '\n' in t:out.append('\n')
            elif prev.strip() and nxt.strip():out.append(' ')
            i=e;continue
        if c in '"\'':
            e=i+1
            while s[e]!=c:e+=2 if s[e]=='\\' else 1
            e+=1;last='x'
        elif c=='`':
            e,op=template(i+1);last='x'
            if op:stack.append('$');last='{'
        elif c=='{':stack.append('{');e=i+1;last=c
        elif c=='}':
            if stack.pop()=='$':
                e,op=template(i+1);last='x'
                if op:stack.append('$');last='{'
            else:e=i+1;last=c
        elif c=='/' and (last=='' or last in KEY or last[-1] in '(,=:[!&|?{};+-*%~^<>'):
            e=i+1;box=False
            while box or s[e]!='/':
                if s[e]=='\\':e+=1
                elif s[e]=='[':box=True
                elif s[e]==']':box=False
                elif s[e]=='\n':raise SystemExit('slim: a pattern that does not end: '+s[i:i+80])
                e+=1
            e+=1;last='x'
        elif c.isspace():e=i+1
        else:
            m=WORD.match(s,i);e=m.end() if m else i+1;last=s[i:e]
        out.append(s[i:e]);i=e
    if stack:raise SystemExit('slim: brackets left open')
    return ''.join(out)
src=open(os.path.join(os.path.dirname(__file__),'..','daily-marble','index.html') if not os.path.exists('game/index.html') else 'game/index.html').read()
cut=src.index('<canvas id="c">')
head,body=src[:cut],src[cut:]
body=body.replace('<button class="lnk" id="fPast">Past races</button></nav>','<button class="lnk" id="fPast">Past races</button><a class="lnk" href="terms.html">Terms</a><a class="lnk" href="privacy.html">Privacy</a><a class="lnk" href="refunds.html">Refunds</a></nav>',1)
i=body.index('<script>\n{')
body=body[:i]+'<script src="config.js"></script>\n<script>window.DM_SB=new Promise(r=>addEventListener("DOMContentLoaded",()=>{/* the game itself comes first on a slow connection */const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";s.onload=s.onerror=r;document.head.append(s)}))</script>\n'+body[i:]
fav="data:image/svg+xml,"+"%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3CradialGradient id='g' cx='.35' cy='.3' r='.8'%3E%3Cstop offset='0' stop-color='%23fff'/%3E%3Cstop offset='.35' stop-color='%23c9d1da'/%3E%3Cstop offset='1' stop-color='%23363c45'/%3E%3C/radialGradient%3E%3Ccircle cx='32' cy='32' r='30' fill='url(%23g)'/%3E%3C/svg%3E"
# the names of the coming tracks (written with their pictures by tools/test/startpics.mjs): the first screen shows today's name before the game has arrived
NAMES=json.dumps(json.load(open('site/start/names.json')),ensure_ascii=False,separators=(',',':')) if os.path.exists('site/start/names.json') else '{}'
out=f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="description" content="Daily Marble is a free marble racing game you play in your browser, no download. Race a marble to the finish line on today's track. Everyone gets the same track and the fastest time wins. New track every day.">
<meta property="og:title" content="Daily Marble: race a marble to the finish line"><meta property="og:description" content="Free game in your browser: race a marble to the finish line. Same track for everyone today, fastest time wins. New track every day."><meta name="theme-color" content="#1b2350">
<meta property="og:type" content="website"><meta property="og:url" content="https://dailymarble.net/"><meta property="og:image" content="https://dailymarble.net/og2.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Daily Marble: race a marble to the finish line"><meta name="twitter:description" content="Free game in your browser: race a marble to the finish line. Same track for everyone today, fastest time wins. New track every day."><meta name="twitter:image" content="https://dailymarble.net/og2.jpg">
<link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="manifest" href="manifest.webmanifest"><meta name="apple-mobile-web-app-title" content="Daily Marble"><meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="{fav}">
<link rel="canonical" href="https://dailymarble.net/"><meta property="og:site_name" content="Daily Marble"><meta property="og:image:alt" content="A marble racing down a snowy track, with the words: Race a marble to the finish line. Free game in your browser.">
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"VideoGame","name":"Daily Marble","url":"https://dailymarble.net/","image":"https://dailymarble.net/og2.jpg","description":"A free 3D marble racing game in your browser with a new track every day. Everyone races the same track: daily leaderboard, ghost races, hidden shortcuts, coins and marble skins.","genre":["Racing","Arcade"],"gamePlatform":["Web browser","Desktop","Mobile"],"operatingSystem":"Any (web browser)","applicationCategory":"Game","playMode":"SinglePlayer","inLanguage":"en","isAccessibleForFree":true,"offers":{{"@type":"Offer","price":"0","priceCurrency":"USD"}}}}</script>
<style>html,body{{margin:0;padding:0}}</style>
<script>window.DM_N={NAMES}</script>
{head}</head>
<body>
{body}
</body></html>
"""
out=out.replace('<title>Daily Marble</title>','<title>Daily Marble: free marble racing game, new track every day</title>',1)
open(os.environ.get('DM_FULL') or os.devnull,'w').write(out);out=slim(out)
ver=hashlib.sha256(out.encode()).hexdigest()[:12]   # the page knows its version, and version.json says which one is current
assert out.count("VER='dev'")==1;out=out.replace("VER='dev'",f"VER='{ver}'")
# the page for choosing a pretend player is a private testing tool: the website is never built (and so never goes live) with any of it inside
for word in ('A brand-new player','A regular player','growth preview','__DM_GATES=1','__DM_REAL=1','first-visit preview'):
    if word in out:raise SystemExit('STOP: this is a private test page, not the game ("'+word+'"). Nothing was built.')
os.makedirs('site',exist_ok=True);open('site/version.json','w').write(json.dumps({'v':ver})+'\n');open('site/index.html','w').write(out)
open('site/robots.txt','w').write('User-agent: *\nAllow: /\nSitemap: https://dailymarble.net/sitemap.xml\n')
open('site/sitemap.xml','w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>https://dailymarble.net/{u}</loc><changefreq>{c}</changefreq></url>\n' for u,c in (('','daily'),('terms.html','yearly'),('privacy.html','yearly'),('refunds.html','yearly')))+'</urlset>\n')
if not os.path.exists('site/config.js'):open('site/config.js','w').write("/* Filled in once the Supabase project exists: window.DM_SUPABASE={url:'https://xxxx.supabase.co',key:'sb_publishable_...'} */\nwindow.DM_SUPABASE=null;\n")
print('built',len(out))
