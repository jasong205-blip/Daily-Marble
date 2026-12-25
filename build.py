"""Build the website from the game file: python3 build.py  ->  site/index.html"""
import re,os,hashlib,json
src=open(os.path.join(os.path.dirname(__file__),'..','daily-marble','index.html') if not os.path.exists('game/index.html') else 'game/index.html').read()
cut=src.index('<canvas id="c">')
head,body=src[:cut],src[cut:]
body=body.replace('<button class="lnk" id="fPast">Past races</button></nav>','<button class="lnk" id="fPast">Past races</button><a class="lnk" href="terms.html">Terms</a><a class="lnk" href="privacy.html">Privacy</a><a class="lnk" href="refunds.html">Refunds</a></nav>',1)
i=body.index('<script>\n{')
body=body[:i]+'<script src="config.js"></script>\n<script>window.DM_SB=new Promise(r=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";s.onload=s.onerror=r;document.head.append(s)})</script>\n'+body[i:]
fav="data:image/svg+xml,"+"%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3CradialGradient id='g' cx='.35' cy='.3' r='.8'%3E%3Cstop offset='0' stop-color='%23fff'/%3E%3Cstop offset='.35' stop-color='%23c9d1da'/%3E%3Cstop offset='1' stop-color='%23363c45'/%3E%3C/radialGradient%3E%3Ccircle cx='32' cy='32' r='30' fill='url(%23g)'/%3E%3C/svg%3E"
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
{head}</head>
<body>
{body}
</body></html>
"""
out=out.replace('<title>Daily Marble</title>','<title>Daily Marble: free marble racing game, new track every day</title>',1)
ver=hashlib.sha256(out.encode()).hexdigest()[:12]   # the page knows its version, and version.json says which one is current
assert out.count("VER='dev'")==1;out=out.replace("VER='dev'",f"VER='{ver}'")
os.makedirs('site',exist_ok=True);open('site/version.json','w').write(json.dumps({'v':ver})+'\n');open('site/index.html','w').write(out)
open('site/robots.txt','w').write('User-agent: *\nAllow: /\nSitemap: https://dailymarble.net/sitemap.xml\n')
open('site/sitemap.xml','w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>https://dailymarble.net/{u}</loc><changefreq>{c}</changefreq></url>\n' for u,c in (('','daily'),('terms.html','yearly'),('privacy.html','yearly'),('refunds.html','yearly')))+'</urlset>\n')
if not os.path.exists('site/config.js'):open('site/config.js','w').write("/* Filled in once the Supabase project exists: window.DM_SUPABASE={url:'https://xxxx.supabase.co',key:'sb_publishable_...'} */\nwindow.DM_SUPABASE=null;\n")
print('built',len(out))
