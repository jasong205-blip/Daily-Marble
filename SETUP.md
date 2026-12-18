# Daily Marble: going live

Everything in this repo is ready. These are the account steps only you can do (they involve your
logins, passwords and payment keys). **Never paste a password or secret key into a chat.** The only
values to send Claude are the two marked "safe to share".

## 1. Supabase (database, accounts, coins), free plan
1. Sign up at supabase.com and create a project called `daily-marble` (region: East US). Save the database password in your password manager.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, press **Run**. Do the same for `supabase/seed.sql`, then `supabase/storage.sql`.
3. **Authentication → Sign In / Providers**: turn on **Allow anonymous sign-ins**. Keep **Email** on.
4. **Authentication → URL Configuration**: set **Site URL** to your website address (e.g. `https://dailymarble.gg`).
5. **Project Settings → API**: send Claude the **Project URL** and the **publishable key** (`sb_publishable_…`). *Safe to share: both are public by design.*

## 2. Payments (Stripe)
1. Sign up at stripe.com. Stay in **Test mode** for now.
2. In Supabase: **Edge Functions → Deploy a new function → Via editor**
   - name `checkout`: paste `supabase/functions/checkout/index.ts`, deploy.
   - name `stripe-webhook`: paste `supabase/functions/stripe-webhook/index.ts`, and turn **Verify JWT** OFF before deploying.
3. In Stripe: **Developers → Webhooks → Add endpoint**
   - URL: `https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook`
   - Events: `checkout.session.completed` and `checkout.session.async_payment_succeeded`
   - Copy the **Signing secret** (`whsec_…`).
4. In Supabase: **Edge Functions → Secrets**, add (type these yourself):
   - `STRIPE_SECRET_KEY` = Stripe **Developers → API keys → Secret key** (`sk_test_…`)
   - `STRIPE_WEBHOOK_SECRET` = the `whsec_…` from step 3
   - `SITE_URL` = your website address
5. Test a coin pack in the game with card `4242 4242 4242 4242`, any future date, any CVC.
6. When you're ready for real money: finish Stripe's account activation, then repeat steps 3–4 with the **live** keys.

## 3. Website (Netlify), free plan
1. Sign up at netlify.com with your GitHub account.
2. **Add new site → Import from Git →** pick `Daily-Marble`. Leave the build command empty; the publish directory comes from `netlify.toml` (`site`).
3. **Domain management → Add a domain** you bought, and follow Netlify's DNS steps (with Cloudflare: add a CNAME to your `*.netlify.app` address, proxy off).

## 4. Nightly TikTok video
1. Make a TikTok account for the game and connect it in Buffer (**Channels → Connect**).
2. In GitHub: **repo Settings → Secrets and variables → Actions**
   - Secrets: `SUPABASE_URL` (Project URL) and `SUPABASE_SERVICE_ROLE_KEY` (Supabase **Project Settings → API → service_role / secret key**; keep this one private).
   - Variable: `SITE_DOMAIN` = your domain.
3. Every night the **Daily video** workflow renders "every race from yesterday", uploads it, and writes the caption to `data/daily-video.json`. A Claude scheduled task then makes a **draft** TikTok post in Buffer for you to approve. Nothing posts without you.

## 5. Save with email (sign-in codes, no links)
Players type their email in **Settings → Save or sign in with email**, get an email whose subject is
"123456 is your Daily Marble code", and tap the code above their keyboard (iPhone, iPad and most Android keyboards offer it automatically).
1. **Email sending.** Supabase's built-in sender only emails your own team, a couple of times an hour, so players would get nothing.
   Make a free account at resend.com, add and verify `dailymarble.net` (it gives you DNS records to add at Namecheap), and create an API key.
   In Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**: host `smtp.resend.com`, port `465`, user `resend`,
   password = the Resend API key (type it there yourself), sender `codes@dailymarble.net`, sender name `Daily Marble`.
   Then **Authentication → Rate Limits**: raise "emails sent per hour" to about 100.
2. **Code emails.** Supabase → your avatar → **Account → Access Tokens → Generate new token**. In GitHub: **Settings → Secrets and variables → Actions → New repository secret** `SUPABASE_ACCESS_TOKEN` = that token.
   Then **Actions → Email templates → Run workflow**. It sets the subject and body (code only, no link), 6-digit codes, 15-minute expiry. Run it again any time the files in `supabase/email-templates/` change.
3. **Turn it on in the game:** in `site/config.js` add `email:true` (next to `google:true`) and push. Then try it on your phone with your own email.

## 6. Google Search (one time)
1. Go to search.google.com/search-console, **Add property → Domain**, type `dailymarble.net`.
2. Google shows a TXT record. At Namecheap: **Domain List → Manage → Advanced DNS → Add New Record → TXT**, host `@`, paste the value, save. Back in Search Console press **Verify** (DNS can take up to an hour).
3. **Sitemaps** → enter `sitemap.xml` → **Submit**.
4. **URL Inspection** → `https://dailymarble.net/` → **Request indexing**. Do the same for each landing page in the sitemap.
5. Optional: Bing Webmaster Tools → **Import from Google Search Console** (covers Bing, DuckDuckGo and Yahoo).
6. For links back to the site, submit the game to CrazyGames, itch.io (tags: marble, racing, daily) and the writers of "games like Wordle" roundups.

## Updating the game
The game source is `game/index.html`. `python3 build.py` turns it into `site/index.html`. Push to `main` and Netlify publishes it.
