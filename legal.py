import html
EMAIL='jasongentile205@gmail.com'
CSS="""<link rel="icon" href="icon-192.png"><meta name="theme-color" content="#1c5fcf">
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@400;600;700;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="site.css">"""
def page(fn,title,body):
  nav=''.join(f'<a href="{f}"{" aria-current=page" if f==fn else ""}>{n}</a>' for f,n in [('terms.html','Terms'),('privacy.html','Privacy'),('refunds.html','Refunds')])
  open('site/'+fn,'w').write(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{title} · Daily Marble</title>{CSS}</head>
<body><header class="band" style="--w:720px"><nav><a class="home" href="./"><img src="icon-192.png" alt="" width="30" height="30">Play<span>&nbsp;the game</span></a>{nav}</nav>
<h1>{title}</h1><p>Last updated December 16, 2026</p></header>
<div class="snow"><main class="doc">{body}</main></div></body></html>""")
page('terms.html','Terms of Use',f"""
<p>These terms cover your use of Daily Marble ("the game"), a free-to-play browser racing game. By playing, you agree to them. If you don't agree, please don't use the game.</p>
<h2>Who can play</h2><p>You must be at least 13 years old to play. If you are under 18, you need a parent or guardian's permission to make any purchase.</p>
<h2>Your account</h2><p>The game creates a guest account for you automatically. You can get a save code (in Settings) to move your progress to another device or get it back. Anyone who has your save code can take over your progress, so keep it private. If you play without a save code and clear your browser data, your progress, including coins, may be lost and can't be recovered.</p>
<h2>Coins and items</h2><ul>
<li>Coins are a virtual currency used only inside the game. You can find a few on each day's map or buy coin packs.</li>
<li>Coins and items (marbles, contrails and others) have no cash value, can't be exchanged for real money, and can't be sold or transferred to another player.</li>
<li>When you buy coins or items you receive a limited license to use them in the game, not ownership of them.</li>
<li>Tips (the "Support the game" button) are voluntary payments to help run and develop Daily Marble. They're processed by Stripe, aren't a charitable donation or tax-deductible, and don't come with coins, items or any other reward.</li>
<li>Mystery boxes give a random item. The chances of each rarity are shown in the shop before you open one. You may receive an item you already own.</li>
<li>Seasonal items are only for sale during their season. Prices and items can change.</li>
<li>Everything you can buy is cosmetic: it does not make your marble faster.</li></ul>
<h2>Fair play</h2><p>Don't cheat, use bots or scripts, exploit bugs, tamper with the game or its servers, or use offensive racer names. We may remove times from the leaderboard, reset balances that came from cheating or errors, or suspend accounts that break these rules.</p>
<h2>Leaderboards and videos</h2><p>Your racer name, times, marble and race recordings ("ghosts") are public. We may show them in the game and in videos we post on social media, such as daily highlight videos.</p>
<h2>Changes and availability</h2><p>The game is provided "as is". We may change, pause or end the game or any feature at any time. We'll try to give notice of big changes in the game.</p>
<h2>Accessibility</h2><p>We want everyone to be able to play. If something in the game is hard to use, email us and we'll try to fix it.</p><h2>Governing law</h2><p>These terms are governed by the laws of the State of Maine, USA, except where the law where you live says otherwise.</p><h2>Limits on liability</h2><p>To the extent the law allows, Daily Marble is not liable for indirect or incidental damages, or for any amount above what you paid us in the last 12 months.</p>
<h2>Contact</h2><p>Questions about these terms: <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>""")
page('privacy.html','Privacy Policy',f"""
<p>This explains what Daily Marble collects and how it is used. We keep it to what the game needs.</p>
<h2>What we collect</h2><ul>
<li><b>Guest account:</b> a random player ID created when you first play.</li>
<li><b>Save code:</b> if you ask for one, we keep only a scrambled (hashed) copy of it, never the code itself.</li>
<li><b>Gameplay events:</b> simple counts of what you do in the game, such as starting or finishing a race, opening the shop, hitting a tree or using a boost pad, which kind of site or which of our videos sent you here, and roughly how smoothly the game runs on your kind of device. We use them to improve the game and for fun facts in our daily videos. We don't use outside analytics or ad trackers.</li>
<li><b>Suggestions:</b> what you write in the suggestion box, with the day's track, phone or computer, graphics setting and browser type. Only we can read it. Please don't include personal details.</li>
<li><b>Color team:</b> the color you pick to race for. Other players can see it next to your racer name.</li>
<li><b>Leagues:</b> the leagues you make or join. Other members of a league can see your racer name and times there.</li>
<li><b>Reminders:</b> if you turn on new-track reminders, your browser gives us a notification address. You can turn reminders off in Settings at any time.</li>
<li><b>Gameplay data:</b> your racer name, race times, number of attempts, race recordings (ghosts), coins, items you own and game stats.</li>
<li><b>Purchases and tips:</b> when you buy coins or leave a tip, payment is handled by Stripe. We receive a record of the purchase (amount and pack) but never your card number.</li>
<li><b>Basic technical data</b> your browser sends, such as IP address and device type, which our hosting providers may log for security.</li></ul>
<h2>How we use it</h2><p>To run the game and its daily leaderboards, keep your progress, process purchases, prevent cheating and fraud, and make highlight videos of the day's races. We don't sell your personal information and we don't show third-party ads.</p>
<h2>What's public</h2><p>Your racer name, times, marble and ghost recordings appear on the leaderboard and may appear in videos. Pick a racer name that doesn't reveal personal information.</p>
<h2>Services we use</h2><p>Supabase (database and accounts), GitHub Pages (website hosting), GitHub (making the daily videos and sending reminders), Google Fonts, cdnjs and jsDelivr (fonts and game code loaded by your browser, which see your IP address like any website), Stripe (payments), TikTok (posting highlight videos) and your browser's push service (Google, Apple or Mozilla) for reminders. Each handles data under its own privacy policy.</p>
<h2>Cookies and your device</h2><p>We don't use cookies for ads or tracking. The game stores your settings, progress, sign-in session and privacy choice in your browser's local storage, which it needs to work. You can clear it in your browser's settings, but without a save code your progress will be lost.</p><h2>Gameplay stats choice</h2><p>On your first visit you can pick <b>OK</b> or <b>Essential only</b>. Essential only turns off gameplay event counts. Those counts include your answer if you choose to tell us how you found the game. You can change this any time in Settings under "Gameplay stats". Your times, coins and the leaderboard work either way.</p><h2>How long we keep it</h2><p>We keep your account, times and purchases while your account exists. Gameplay event counts are kept in summary form. Payment records are kept as long as tax and accounting rules require. Email for reminders or save codes is deleted when you ask us to or delete your account.</p>
<h2>Children</h2><p>The game is not directed to children under 13, and we don't knowingly collect their personal information. If you believe a child under 13 has given us an email, contact us and we'll delete it.</p>
<h2>Your choices</h2><p>You can ask us to see, correct or delete your data, including your account, by emailing us. Deleting your account removes your times, coins and items and can't be undone.</p>
<h2>Contact</h2><p><a href="mailto:{EMAIL}">{EMAIL}</a></p>""")
page('refunds.html','Refund Policy',f"""
<p>Coin packs are digital goods delivered to your account immediately after payment. Tips are voluntary payments with no reward attached.</p>
<h2>Our policy</h2><ul>
<li>If you were charged but didn't receive your coins, email us within 30 days with the email on your receipt and we'll add the coins or refund you.</li>
<li>If you were charged by mistake (for example, a duplicate charge), we'll refund the extra charge.</li>
<li>Unused coins from a pack bought in the last 14 days can be refunded on request. Coins that have already been spent, and items or mystery boxes already opened, can't be refunded.</li>
<li>If a payment is refunded or disputed, the coins from that pack (or items bought with them) may be removed from your account.</li>
<li>If you left a tip by mistake or for the wrong amount, email us within 14 days and we'll refund it.</li>
<li>Where the law where you live gives you more rights, those rights apply.</li></ul>
<h2>How to ask</h2><p>Email <a href="mailto:{EMAIL}">{EMAIL}</a> with your racer name, the date of the purchase and the email on your Stripe receipt. We reply within 5 business days.</p>""")
print('ok')
