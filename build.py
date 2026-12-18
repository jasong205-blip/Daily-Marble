"""Build the website from the game file: python3 build.py  ->  site/ (game page, landing pages, robots.txt, sitemap.xml, 404)"""
import os
import seo

src = open('game/index.html').read()
cut = src.index('<canvas id="c">')
head, body = src[:cut], src[cut:]

# head: the site's own title, description and structured data replace the game file's; the claude:* notes are for Claude only
head = head.replace('<title>Daily Marble</title>', '', 1)
head = '\n'.join(l for l in head.split('\n') if not l.startswith('<meta name="claude:'))
THREE_TAG = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'

body = body.replace('<button class="lnk" id="fAbout">About</button></nav>',
                    '<button class="lnk" id="fAbout">About</button><a class="lnk" href="terms.html">Terms</a><a class="lnk" href="privacy.html">Privacy</a><a class="lnk" href="refunds.html">Refunds</a></nav>', 1)
assert '<!--ABOUT-->' in body
body = body.replace('<!--ABOUT-->', seo.about_html(), 1)
# libraries are self-hosted (no third-party CDN at runtime); the backend settings load before the game script
assert body.count(THREE_TAG) == 1, 'three.js tag moved'
body = body.replace(THREE_TAG, '<script src="vendor/three-r128.min.js"></script>\n<script src="config.js"></script>\n<script src="vendor/supabase-2.45.4.js"></script>', 1)

out = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
{seo.home_head()}
<meta name="theme-color" content="#1b2350">
<link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="manifest" href="manifest.webmanifest"><meta name="apple-mobile-web-app-title" content="Daily Marble"><meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="{seo.FAVICON}">
<link rel="preload" href="vendor/three-r128.min.js" as="script">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<style>html,body{{margin:0;padding:0}}</style>
{head}</head>
<body>
<noscript><main style="max-width:640px;margin:40px auto;padding:0 20px;font:17px/1.6 system-ui,sans-serif;color:#13232b;background:#fffaf3"><p><b>Daily Marble</b> is a free 3D marble racing game with a new track every day. Turn on JavaScript to play. <a href="/how-to-play/">How to play</a></p></main></noscript>
{body}
</body></html>
"""
os.makedirs('site', exist_ok=True)
open('site/index.html', 'w').write(out)
if not os.path.exists('site/config.js'):
    open('site/config.js', 'w').write("/* Filled in once the Supabase project exists: window.DM_SUPABASE={url:'https://xxxx.supabase.co',key:'sb_publishable_...'} */\nwindow.DM_SUPABASE=null;\n")
seo.write_all('site')
print('built', len(out), 'and', len(seo.PAGES), 'landing pages')
