"""Search pages for dailymarble.net, written by build.py.

Everything a search engine reads lives here: the home page's head tags and structured data, the About
panel inside the game (the home page's one H1 and its crawlable text), the landing pages, robots.txt,
sitemap.xml and 404.html. Facts on these pages must match the game: if a rule in the game changes
(reset time, coins per track, controls), change it here too.
"""
import html, json, os, datetime

SITE = 'https://dailymarble.net'
NAME = 'Daily Marble'
TODAY = datetime.date.today().isoformat()
OG_IMG = SITE + '/og.jpg'
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@500;700;800;900&display=swap" rel="stylesheet">')
FAVICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3CradialGradient id='g' cx='.35' cy='.3' r='.8'%3E"
           "%3Cstop offset='0' stop-color='%23fff'/%3E%3Cstop offset='.35' stop-color='%23c9d1da'/%3E%3Cstop offset='1' stop-color='%23363c45'/%3E"
           "%3C/radialGradient%3E%3Ccircle cx='32' cy='32' r='30' fill='url(%23g)'/%3E%3C/svg%3E")

HOME_TITLE = 'Daily Marble – Free Daily 3D Marble Racing Game'
HOME_DESC = ('Race a new 3D marble track every day. Same course for everyone, a daily leaderboard, ghost races '
             'and hidden shortcuts. Free in your browser, no download.')

# ---------------------------------------------------------------- home page FAQ (About panel + FAQPage data)
HOME_FAQ = [
  ('What is Daily Marble?',
   'A free 3D marble racing game you play in your browser. Every day there is one new track, the same for everyone, and the fastest time of the day wins.'),
  ('Is Daily Marble like Wordle?',
   'In the way that counts: one shared challenge a day, everyone plays the same one, and you can share your result with friends. The difference is that you race it, and you can retry as often as you like. Only your best time counts.'),
  ('When does the new track come out?',
   'Every day at midnight Eastern Time (New York). The menu shows a countdown to the next map.'),
  ('Is it free? Do I need an account?',
   'It is free to play, with no download and no sign-up. A guest account is made for you automatically, and you can get a save code in Settings to move your progress to another device.'),
  ('Does it work on phones and tablets?',
   'Yes. Phones and tablets get on-screen gas, brake, steering and jump buttons, and you can add the game to your home screen. On a computer you play with the keyboard.'),
  ('How does the leaderboard work?',
   'Only today\'s track counts. Your best time goes on the board, and you can retry as many times as you want. The day\'s top three get gold, silver and bronze.'),
  ('What are ghosts?',
   'A ghost is a replay of another player\'s run. Tap any name on the leaderboard to race their ghost on the same track and see exactly where you gain or lose time.'),
  ('What are the coins and shortcuts for?',
   'Each track has 10 coins: 5 on the road and 5 hidden off it, plus hidden shortcuts such as faint dirt trails and rock slabs. Coins buy marbles and trails in the shop. Everything in the shop is cosmetic: no marble rolls faster than another.'),
  ('Can I play old tracks?',
   'Yes. Past races lets you replay the last two weeks of tracks for practice. Only today\'s times go on the leaderboard.'),
  ('Are there ads?',
   'No. Daily Marble has no ads and no tracking cookies. Coin packs and tips are optional.'),
]

def esc(t): return html.escape(t, quote=True)

def jsonld(obj):
  return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>'

def faq_ld(faq):
  return {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]}

PUBLISHER = {'@type': 'Organization', '@id': SITE + '/#org', 'name': NAME, 'url': SITE + '/', 'logo': SITE + '/icon-512.png'}
GAME = {
  '@type': ['VideoGame', 'WebApplication'], '@id': SITE + '/#game', 'name': NAME, 'url': SITE + '/',
  'description': HOME_DESC, 'image': [OG_IMG, SITE + '/img/race.jpg'], 'screenshot': [SITE + '/img/race.jpg', SITE + '/img/phone.jpg'],
  'applicationCategory': 'GameApplication', 'operatingSystem': 'Any (web browser)', 'browserRequirements': 'Requires a browser with WebGL',
  'genre': ['Racing', 'Arcade', 'Casual'], 'gamePlatform': ['Web browser', 'Android', 'iOS', 'Windows', 'macOS', 'ChromeOS'],
  'playMode': 'SinglePlayer', 'numberOfPlayers': {'@type': 'QuantitativeValue', 'minValue': 1},
  'inLanguage': 'en', 'isAccessibleForFree': True, 'publisher': {'@id': SITE + '/#org'}, 'author': {'@id': SITE + '/#org'},
  'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD', 'availability': 'https://schema.org/InStock'},
}

def home_head():
  """Head tags for the game page (title is set here, so the game file's own <title> is replaced)."""
  graph = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'WebSite', '@id': SITE + '/#site', 'name': NAME, 'url': SITE + '/', 'inLanguage': 'en', 'publisher': {'@id': SITE + '/#org'}},
    PUBLISHER, GAME, dict(faq_ld(HOME_FAQ), **{'@id': SITE + '/#faq'})]}
  return f'''<title>{esc(HOME_TITLE)}</title>
<meta name="description" content="{esc(HOME_DESC)}">
<link rel="canonical" href="{SITE}/">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:site_name" content="{NAME}"><meta property="og:type" content="website"><meta property="og:url" content="{SITE}/">
<meta property="og:title" content="{esc(HOME_TITLE)}"><meta property="og:description" content="A new marble racing track every day. Same track for everyone, fastest time wins. Free in your browser.">
<meta property="og:image" content="{OG_IMG}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="A silver marble racing down a snowy Daily Marble track">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(HOME_TITLE)}"><meta name="twitter:description" content="A new marble racing track every day. How fast can you roll?"><meta name="twitter:image" content="{OG_IMG}">
{jsonld(graph)}'''

def about_html():
  """The About panel inside the game: the home page's H1 and its text for search engines and curious players."""
  faq = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in HOME_FAQ)
  links = ''.join(f'<li><a href="/{p["slug"]}/">{esc(p["nav"])}</a></li>' for p in PAGES)
  return f'''<h1 class="hd">Daily Marble: a free daily marble racing game</h1>
  <p>Daily Marble is a 3D marble race you play in your browser. Every day at midnight Eastern Time a new track appears, and everyone in the world races the same one. Roll through the checkpoints, find the hidden shortcuts and coins, and try to post the fastest time of the day.</p>
  <div class="facts"><div><span>New track</span><b>Every day, midnight ET</b></div><div><span>Price</span><b>Free, no ads</b></div><div><span>Plays on</span><b>Phone, tablet, computer</b></div><div><span>Download</span><b>None, it runs in your browser</b></div></div>
  <h2>How a day works</h2>
  <p>Race today's track as many times as you like; only your best time goes on the leaderboard. Tap any name on the board to race that player's ghost. When the day ends, gold, silver and bronze go to the top three and a brand new track replaces it.</p>
  <h2>Questions</h2>{faq}
  <h2>More about the game</h2><ul>{links}</ul>'''

# ---------------------------------------------------------------- landing pages
# Each page: slug, nav label, title (<=60 chars), description (<=160), h1, eyebrow, lead, image, body sections, faq.
PAGES = [
dict(slug='how-to-play', nav='How to play and tips',
  title='How to Play Daily Marble: Controls, Tips & Shortcuts',
  desc='Controls for keyboard and phone, plus tips for faster Daily Marble times: racing lines, hidden shortcuts and coins, ghosts, and when the daily track resets.',
  h1='How to play Daily Marble', eyebrow='Guide', img='phone.jpg', img_alt='Daily Marble on a phone: on-screen jump, steer, brake and gas buttons under the track',
  lead='Roll your marble through every checkpoint to the finish, as fast as you can. Here are the controls and the habits that take seconds off your time.',
  body=[
   ('Controls on a computer', '<ul><li><b>W</b> or <b>Up arrow</b>: roll forward</li><li><b>A</b> and <b>D</b>: steer</li><li><b>S</b>: brake</li><li><b>Space</b>: jump</li><li><b>R</b>: back to your last checkpoint</li><li><b>F</b>: restart the run</li><li><b>G</b>: show or hide the ghost</li><li><b>Esc</b>: menu</li></ul>'),
   ('Controls on a phone or tablet', '<p>Hold <b>GAS</b> with your right thumb to roll and slide onto <b>BRAKE</b> to slow down. Steer with the left and right buttons under your left thumb, and tap <b>JUMP</b> to hop, or swipe up on GAS. In Settings you can move the buttons and make them bigger or smaller.</p>'),
   ('The rules of a run', '<p>Roll through every cyan checkpoint in order and cross the yellow finish. Pavement is fastest and grass is a little slower. Water sends you back to your last checkpoint. You can retry as often as you like, and only your best time counts.</p>'),
   ('Tips for faster times', '<ul><li><b>Brake before the corner, not in it.</b> Take a tight bend too fast and the marble slides wide.</li><li><b>Cut the grass when it is shorter.</b> Grass costs a little speed, so a short cut across it often beats the long way round.</li><li><b>Look for faint dirt trails and rock slabs.</b> Those are the hidden shortcuts, and some jump you across a whole bend.</li><li><b>Hit the smooth pale rocks fast.</b> They launch you. Dark jagged boulders and trees stop you dead.</li><li><b>Race the leader\'s ghost.</b> Tap a name on the leaderboard and follow their line to see where your run loses time.</li></ul>'),
   ('Coins', '<p>Every track has 10 coins: 5 on the road and 5 hidden off it. Finishing today\'s race also earns 10 coins once a day. Spend them in the shop on marbles and trails, or paint your own marble in Pixel Studio. Everything you can buy is cosmetic, so it never changes your speed.</p>'),
  ],
  faq=[('When does the Daily Marble track reset?', 'Every day at midnight Eastern Time (New York). The menu counts down to the next map.'),
       ('How do I find the shortcuts?', 'Watch for faint dirt trails leaving the road and flat rock slabs near tight bends. Each track\'s card in the menu tells you how many hidden shortcuts it has.'),
       ('How do I race someone\'s ghost?', 'Open the leaderboard and tap a player\'s name. Their run plays as a see-through marble next to yours.'),
       ('Can I change the phone controls?', 'Yes. In Settings, open the controls editor to drag the buttons where you want them and resize them.')]),
dict(slug='daily-racing-game', nav='A daily racing game',
  title='Daily Racing Game – New Track Every Day | Daily Marble',
  desc='One track a day and everyone races it. Daily Marble is a free daily racing game with a shared leaderboard and ghost replays. Play on your phone or computer.',
  h1='A daily racing game with a new track every day', eyebrow='Daily racing', img='race.jpg', img_alt='A marble racing past candy canes on a snowy Daily Marble track, with the lap timer and track map',
  lead='Daily Marble gives everyone the same race track for one day. Set your best time, see where you rank, and come back tomorrow for a new one.',
  body=[
   ('What makes it a daily game', '<p>Every day at midnight Eastern Time the game builds a new track from that day\'s date. It is the same track on every phone and computer, so the leaderboard is a fair race between everyone who played that day. When the day ends, the track moves to Past races for practice and a new one takes its place.</p>'),
   ('Retry as much as you like', '<p>A day is not one attempt. Race the track as many times as you want and only your best time counts. Most players learn the corners on the first few runs, find a shortcut or two, then spend the rest of the day shaving tenths off.</p>'),
   ('Leaderboard and ghosts', '<p>The live leaderboard shows how many runs the track has had today and the top times. Tap any player to race their ghost: a replay of their run on the same track. It is the quickest way to learn a better line. The day\'s top three get gold, silver and bronze, and win a shoutout in the daily race video.</p>'),
   ('Streaks', '<p>Race on consecutive days to build a streak. The menu shows yours, and your share text includes it when you challenge a friend.</p>'),
   ('Free, in the browser', '<p>There is nothing to install. Daily Marble runs in any modern browser on phones, tablets and computers, has no ads, and saves your progress automatically.</p>'),
  ],
  faq=[('What is a daily racing game?', 'A racing game with one new track per day that everyone shares, so your time is compared with everyone else who raced it that day.'),
       ('Which time counts on the leaderboard?', 'Your best time on today\'s track. Retries never hurt you.'),
       ('Can I play yesterday\'s track?', 'Yes. Past races keeps the last two weeks of tracks for practice, but only today\'s track counts for the leaderboard.'),
       ('Is it free?', 'Yes, free in your browser with no ads and no download.')]),
dict(slug='marble-racing-game', nav='A free marble racing game',
  title='Free Marble Racing Game Online – Daily Marble',
  desc='Play a free 3D marble racing game in your browser. Roll, jump and find shortcuts on a new track every day, then race other players\' ghosts. No download.',
  h1='A free 3D marble racing game in your browser', eyebrow='Marble racing', img='race.jpg', img_alt='A silver marble at 88 km/h on a winding Daily Marble track',
  lead='Most marble races are something you watch. In Daily Marble you drive the marble yourself: steer it, brake for the bends, jump the gaps, and race the clock.',
  body=[
   ('You are the marble', '<p>Your marble rolls with real momentum. It builds speed on straights, slides wide if you take a corner too fast, and gets launched by smooth rocks. The racing line matters, and so does knowing when to leave the road.</p>'),
   ('Tracks that change every day', '<p>Each day brings a new compact, twisty track: a tight circuit, switchbacks or a flowing loop, with checkpoint gates, launch rocks, boulders and hidden shortcuts. Some days add something extra, like boost pads or a big jump ramp. Through the holidays every map is a snowy winter wonderland with reindeer crossings and snowmen to bowl over.</p>'),
   ('Marbles and trails', '<p>Pick your marble from sports balls, planets and other designs, add a trail, or paint your own in Pixel Studio. Some are earned by racing, some come from mystery boxes, and some are limited seasonal drops. Every marble rolls exactly the same, so the fastest time is down to the driver.</p>'),
   ('Race other players', '<p>The daily leaderboard ranks everyone on the same track. Tap a name to race that player\'s ghost alongside you.</p>'),
  ],
  faq=[('Can I play a marble racing game online for free?', 'Yes. Daily Marble is free in your browser, with no download, sign-up or ads.'),
       ('Is this like Jelle\'s Marble Runs?', 'The spirit is similar, marbles racing down a course, but in Daily Marble you control the marble and race for the best time.'),
       ('Does it work on a Chromebook?', 'Yes. It runs in Chrome and other modern browsers with WebGL, on Chromebooks, Windows, Mac, Android and iPhone.'),
       ('Do better marbles go faster?', 'No. Every marble and trail is cosmetic.')]),
dict(slug='marble-run-game', nav='A marble run you steer',
  title='Marble Run Game – Race a 3D Marble Online | Daily Marble',
  desc='A marble run you steer yourself: guide a 3D marble down twisting tracks, grab coins and find hidden shortcuts. Free in your browser, with a new run every day.',
  h1='A marble run game you steer yourself', eyebrow='Marble run', img='menu.jpg', img_alt='The Daily Marble menu showing today\'s track, map number and countdown to the next track',
  lead='Daily Marble is not a track builder. It is a marble run you race: a new course every day, a stopwatch, and everyone in the world on the same run.',
  body=[
   ('How it is different from a marble run builder', '<p>In builder games you place the pieces and watch the marble go. In Daily Marble the course is already built, a new one every day, and you control the marble down it: throttle, steering, brakes and jumps. Your time goes on a leaderboard.</p>'),
   ('What is on a run', '<p>Checkpoint gates, banked bends, launch rocks, boulders, coins and hidden shortcuts. If you fall in the water you are put back at your last checkpoint. Some days the run has boost pads or a big jump ramp.</p>'),
   ('For fans of Marble Blast and Marble It Up', '<p>If you like rolling-ball games such as Marble Blast or Marble It Up, Daily Marble keeps the same feel of speed and momentum, adds a daily course, and runs in the browser with nothing to install.</p>'),
  ],
  faq=[('Is this a marble run builder?', 'No. You race a ready-made marble run, and it is a new one every day.'),
       ('Is it like Marble Blast or Marble It Up?', 'It shares the rolling-marble feel, with a new course each day and a daily leaderboard. Daily Marble is an independent game and is not affiliated with either.'),
       ('Can I play on a school or work computer?', 'If the network allows the website, it runs in the browser with nothing to install.'),
       ('How many tracks are there?', 'A new one every day, and the last two weeks stay playable in Past races.')]),
dict(slug='games-like-wordle', nav='Like Wordle, but you race',
  title='Like Wordle, But a Racing Game | Daily Marble',
  desc='Love daily games like Wordle? Daily Marble gives everyone the same marble race track each day. Set your best time, share it, and beat your friends.',
  h1='Like Wordle, but you race', eyebrow='Daily games', img='race.jpg', img_alt='A Daily Marble race in progress on today\'s shared track',
  lead='Same idea as your favorite daily puzzle: one new challenge a day, the same for everyone. Except this one is a race, and you can keep trying until midnight.',
  body=[
   ('One track a day, the same for everyone', '<p>Wordle works because everyone gets the same word, so you can compare. Daily Marble does that with a race track. Every day at midnight Eastern Time there is a new one, and your time sits on a leaderboard with everyone else\'s.</p>'),
   ('Share your time', '<p>After a run, tap <b>Challenge a friend</b> to copy your time with a link to today\'s track. When your friend opens it, the game shows them the time they need to beat.</p>'),
   ('Keep your streak', '<p>Race on consecutive days to build a streak, shown on the menu and in your share text.</p>'),
   ('Other daily games we like', '<ul><li><b>Wordle</b>: the daily five-letter word.</li><li><b>Connections</b>: sort sixteen words into four groups.</li><li><b>putt.day</b>: one minigolf hole a day.</li><li><b>Worldle</b>: guess the country from its outline.</li></ul>'),
  ],
  faq=[('Is there a Wordle for racing games?', 'Daily Marble works that way: one new race track a day, shared by everyone, with a daily leaderboard.'),
       ('How do I share my result?', 'Finish a run and tap Challenge a friend. It copies your time and a link to the same track.'),
       ('Is there a streak?', 'Yes. Race on consecutive days to keep it going.'),
       ('How long does a day take?', 'A run takes about a minute. Play once, or keep retrying for a better time.')]),
dict(slug='games-like-swervle', nav='Games like Swervle',
  title='Games Like Swervle: Try Daily Marble | Daily Marble',
  desc='Looking for a game like Swervle? Daily Marble is a free daily racing game with marbles instead of cars: one shared track a day, ghosts and a leaderboard.',
  h1='Like Swervle? Try Daily Marble', eyebrow='Daily racing', img='race.jpg', img_alt='A marble taking a bend on a Daily Marble track',
  lead='If you enjoy daily racing games where everyone gets the same track, Daily Marble is another one to add to your routine, with a marble in place of a car.',
  body=[
   ('Same daily idea, different vehicle', '<p>Daily Marble shares the format: a new track every day, the same for every player, and a leaderboard for the day. You steer a marble instead of a car, so it rolls with momentum, slides through fast corners and can jump.</p>'),
   ('What Daily Marble adds', '<ul><li>Ghosts of any player on the leaderboard, not only the leader</li><li>10 coins per track, half of them hidden off the road</li><li>Hidden shortcuts on every map</li><li>Marbles, trails and Pixel Studio for painting your own marble</li><li>Full touch controls on phones and tablets, with buttons you can move</li><li>The last two weeks of tracks playable for practice</li></ul>'),
   ('An independent game', '<p>Daily Marble is made independently and is not affiliated with Swervle or its makers. Play both: they are different races every day.</p>'),
  ],
  faq=[('Is Daily Marble related to Swervle?', 'No. It is an independent game with the same daily-track idea.'),
       ('Does Daily Marble work on mobile?', 'Yes, with on-screen gas, brake, steering and jump buttons.'),
       ('Is Daily Marble free?', 'Yes, free in the browser with no ads.'),
       ('When does the Daily Marble track change?', 'Every day at midnight Eastern Time.')]),
]

PAGE_CSS = '''<style>
:root{--paper:#fbf6ee;--paper2:#f1e9dc;--ink:#13232b;--soft:#6a604f;--line:#ddd1bc;--navy:#1b2350;--orange:#e8461f;--orangeD:#a8300f}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.6 Archivo,system-ui,-apple-system,sans-serif}
a{color:var(--orange)}img{max-width:100%;height:auto;display:block}
.strip{height:10px;background:repeating-conic-gradient(var(--navy) 0 25%,var(--paper) 0 50%) 0 0/10px 10px}
.wrap{max-width:1080px;margin:0 auto;padding:0 max(20px,4vw)}
header.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--navy);font:400 24px/1 Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em}
.brand i{width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0,#c9d1da 35%,#363c45 100%);flex:none}
.top nav{display:flex;align-items:center;gap:18px;font-weight:800;font-size:14px}.top nav a{color:var(--ink);text-decoration:none}.top nav a:hover{color:var(--orange)}
.play{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 26px;border-radius:6px;background:var(--orange);color:#fff!important;text-decoration:none;font-weight:900;font-size:15px;letter-spacing:.1em;text-transform:uppercase;box-shadow:0 4px 0 var(--orangeD)}
.play:hover{background:#f2552d}.play:active{transform:translateY(3px);box-shadow:0 1px 0 var(--orangeD)}
.top .play{min-height:40px;padding:0 16px;font-size:12px}
.ghost{display:inline-flex;align-items:center;min-height:50px;padding:0 20px;border-radius:6px;border:2px solid var(--navy);color:var(--navy);text-decoration:none;font-weight:900;font-size:14px;letter-spacing:.08em;text-transform:uppercase}
.hero{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:48px;align-items:center;padding:36px 0 48px;border-bottom:2px solid var(--navy)}
.eyebrow{font-size:12px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--orange);margin:0 0 10px}
h1{font:400 clamp(44px,6vw,72px)/.95 Anton,Impact,sans-serif;text-transform:uppercase;color:var(--navy);margin:0 0 18px}
.lead{font-size:20px;line-height:1.45;margin:0 0 24px;max-width:34em}
.ctas{display:flex;flex-wrap:wrap;gap:12px}
.shot{border:2px solid var(--navy);border-radius:6px;box-shadow:8px 8px 0 var(--navy);overflow:hidden;background:#dfe6ea}
.shot.tall{max-width:300px;justify-self:center}
.facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-bottom:1px solid var(--line);margin:0 0 8px}
.facts div{padding:14px 16px 14px 0;border-right:1px solid var(--line);margin-right:16px}.facts div:last-child{border-right:0}
.facts span{display:block;font-size:11px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:var(--soft)}.facts b{font-size:16px;color:var(--navy)}
main article{max-width:740px;padding:24px 0 8px}
h2{font:400 32px/1.05 Anton,Impact,sans-serif;text-transform:uppercase;color:var(--navy);margin:36px 0 10px}
h3{font-size:18px;margin:22px 0 4px}
article ul{padding-left:20px}article li{margin:6px 0}
.faq{border-top:2px solid var(--navy);margin-top:44px}.faq h2{margin-top:22px}.faq h3{border-top:1px solid var(--line);padding-top:16px}.faq p{margin:4px 0 8px;color:#3a3a35}
.band{margin:48px 0 0;padding:28px;border-radius:6px;background:var(--navy);color:#fff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.band p{margin:0;font:400 30px/1.05 Anton,Impact,sans-serif;text-transform:uppercase}
.more{margin:40px 0 0}.more ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.more a{display:block;padding:12px 14px;border:1px solid var(--line);border-radius:6px;color:var(--ink);text-decoration:none;font-weight:800;background:#fff}.more a:hover{border-color:var(--navy)}
footer{margin-top:56px;padding:22px 0 36px;border-top:1px solid var(--line);font-size:14px;color:var(--soft)}
footer nav{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:10px}footer a{color:var(--ink);text-decoration:none;font-weight:700}footer a:hover{color:var(--orange)}
@media(max-width:820px){.hero{grid-template-columns:1fr;gap:28px;padding-top:20px}.facts{grid-template-columns:repeat(2,minmax(0,1fr))}.facts div:nth-child(2){border-right:0}.top nav a:not(.play){display:none}.lead{font-size:18px}}
@media(prefers-reduced-motion:no-preference){.play,.ghost,.more a{transition:background .15s,border-color .15s}}
</style>'''

def footer():
  links = ''.join(f'<a href="/{p["slug"]}/">{esc(p["nav"])}</a>' for p in PAGES)
  return f'''<footer><div class="wrap"><nav aria-label="Guides"><a href="/">Play Daily Marble</a>{links}</nav>
<nav aria-label="Legal"><a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="/refunds.html">Refunds</a></nav>
<p>Daily Marble is a free browser game. A new track every day at midnight Eastern Time.</p></div></footer>'''

def header():
  return f'''<div class="strip"></div><div class="wrap"><header class="top"><a class="brand" href="/"><i aria-hidden="true"></i>Daily Marble</a>
<nav aria-label="Main"><a href="/how-to-play/">How to play</a><a href="/daily-racing-game/">Daily racing</a><a class="play" href="/">Play free</a></nav></header></div>'''

def landing(p):
  url = f'{SITE}/{p["slug"]}/'
  tall = p['img'] == 'phone.jpg'
  w, h = (390, 780) if tall else (1280, 720)
  body = ''.join(f'<h2>{esc(t)}</h2>{b}' for t, b in p['body'])
  faq = ''.join(f'<h3>{esc(q)}</h3><p>{esc(a)}</p>' for q, a in p['faq'])
  others = ''.join(f'<li><a href="/{o["slug"]}/">{esc(o["nav"])}</a></li>' for o in PAGES if o is not p)
  ld = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'WebPage', '@id': url, 'url': url, 'name': p['title'], 'description': p['desc'], 'inLanguage': 'en',
     'isPartOf': {'@type': 'WebSite', '@id': SITE + '/#site', 'name': NAME, 'url': SITE + '/'},
     'about': {'@id': SITE + '/#game'}, 'primaryImageOfPage': SITE + '/img/' + p['img'], 'dateModified': TODAY},
    {'@type': 'BreadcrumbList', 'itemListElement': [
      {'@type': 'ListItem', 'position': 1, 'name': NAME, 'item': SITE + '/'},
      {'@type': 'ListItem', 'position': 2, 'name': p['nav'], 'item': url}]},
    dict(GAME, **{'publisher': PUBLISHER, 'author': PUBLISHER}),
    faq_ld(p['faq'])]}
  return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(p["title"])}</title>
<meta name="description" content="{esc(p["desc"])}">
<link rel="canonical" href="{url}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#1b2350"><link rel="icon" href="{FAVICON}"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<meta property="og:site_name" content="{NAME}"><meta property="og:type" content="article"><meta property="og:url" content="{url}">
<meta property="og:title" content="{esc(p["title"])}"><meta property="og:description" content="{esc(p["desc"])}">
<meta property="og:image" content="{OG_IMG}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="A silver marble racing down a snowy Daily Marble track">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(p["title"])}"><meta name="twitter:description" content="{esc(p["desc"])}"><meta name="twitter:image" content="{OG_IMG}">
<link rel="preload" as="image" href="/img/{p["img"]}">
{FONTS}
{PAGE_CSS}
{jsonld(ld)}
</head><body>
{header()}
<main class="wrap">
<section class="hero"><div><p class="eyebrow">{esc(p["eyebrow"])}</p><h1>{esc(p["h1"])}</h1><p class="lead">{esc(p["lead"])}</p>
<div class="ctas"><a class="play" href="/">Play today's track</a>{'' if p['slug']=='how-to-play' else '<a class="ghost" href="/how-to-play/">How to play</a>'}</div></div>
<div class="shot{' tall' if tall else ''}"><img src="/img/{p["img"]}" width="{w}" height="{h}" alt="{esc(p["img_alt"])}" fetchpriority="high"></div></section>
<div class="facts"><div><span>New track</span><b>Daily, midnight ET</b></div><div><span>Price</span><b>Free, no ads</b></div><div><span>Plays on</span><b>Phone and computer</b></div><div><span>Download</span><b>None</b></div></div>
<article>{body}
<section class="faq"><h2>Questions</h2>{faq}</section>
</article>
<div class="band"><p>Today's track is live</p><a class="play" href="/">Race now</a></div>
<nav class="more" aria-label="More about Daily Marble"><h2>More about Daily Marble</h2><ul>{others}</ul></nav>
</main>
{footer()}
</body></html>
'''

def not_found():
  links = ''.join(f'<li><a href="/{o["slug"]}/">{esc(o["nav"])}</a></li>' for o in PAGES)
  return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found · Daily Marble</title><meta name="robots" content="noindex"><link rel="icon" href="{FAVICON}">
{FONTS}{PAGE_CSS}</head><body>{header()}
<main class="wrap"><section class="hero" style="grid-template-columns:1fr"><div><p class="eyebrow">404</p><h1>Off the track</h1>
<p class="lead">This page doesn't exist. Today's race does.</p><div class="ctas"><a class="play" href="/">Play today's track</a></div></div></section>
<nav class="more" aria-label="More about Daily Marble"><ul>{links}</ul></nav></main>{footer()}</body></html>
'''

def write_all(site='site'):
  for p in PAGES:
    assert len(p['title']) <= 60, p['title']
    assert len(p['desc']) <= 160, (len(p['desc']), p['desc'])
    os.makedirs(os.path.join(site, p['slug']), exist_ok=True)
    open(os.path.join(site, p['slug'], 'index.html'), 'w').write(landing(p))
  open(os.path.join(site, '404.html'), 'w').write(not_found())
  open(os.path.join(site, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
  urls = [(SITE + '/', 'daily', '1.0')] + [(f'{SITE}/{p["slug"]}/', 'monthly', '0.8') for p in PAGES] + \
         [(f'{SITE}/{f}', 'yearly', '0.2') for f in ('terms.html', 'privacy.html', 'refunds.html')]
  sm = ''.join(f'<url><loc>{u}</loc><lastmod>{TODAY}</lastmod><changefreq>{c}</changefreq><priority>{pr}</priority></url>\n' for u, c, pr in urls)
  open(os.path.join(site, 'sitemap.xml'), 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + sm + '</urlset>\n')

assert len(HOME_TITLE) <= 60 and len(HOME_DESC) <= 160, (len(HOME_TITLE), len(HOME_DESC))
