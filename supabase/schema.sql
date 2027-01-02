-- Daily Marble backend: run this whole file once in Supabase (SQL Editor → New query → Run),
-- then run seed.sql. Everything players can change goes through the functions below, so coin
-- balances, purchases and the leaderboard can't be edited from the browser.

-- ---------- helpers ----------
create or replace function public.today_ny() returns date language sql stable as $$
  select (now() at time zone 'America/New_York')::date $$;

-- ---------- tables ----------
create table if not exists public.profiles(
  id uuid primary key references auth.users on delete cascade,
  name text check (char_length(name) <= 16),
  coins integer not null default 0 check (coins >= 0),
  owned text[] not null default array['silver','t-none'],
  stats jsonb not null default '{}'::jsonb,
  pixels text,
  created_at timestamptz not null default now());

create table if not exists public.seasons(id text primary key, label text, from_md text not null, to_md text not null);
create table if not exists public.items(id text primary key, kind text not null, cost integer, myst text, season text references public.seasons);

create table if not exists public.runs(
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  best_t real, pending_t real,
  attempts integer not null default 0,
  skin text, trail text, ghost jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, day));
create index if not exists runs_day_t on public.runs(day, best_t);

create table if not exists public.coin_pickups(user_id uuid not null references public.profiles on delete cascade, day date not null, idx integer not null check (idx between 0 and 9), primary key (user_id, day, idx));
create table if not exists public.purchases(id bigserial primary key, user_id uuid not null references public.profiles on delete cascade, stripe_session text unique not null, pack text not null, coins integer not null, amount_cents integer not null, created_at timestamptz not null default now());
create table if not exists public.box_opens(id bigserial primary key, user_id uuid not null references public.profiles on delete cascade, kind text, item text, dup boolean, created_at timestamptz not null default now());

alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.items enable row level security;
alter table public.runs enable row level security;
alter table public.coin_pickups enable row level security;
alter table public.purchases enable row level security;
alter table public.box_opens enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "read items" on public.items;
create policy "read items" on public.items for select to anon, authenticated using (true);
drop policy if exists "read seasons" on public.seasons;
create policy "read seasons" on public.seasons for select to anon, authenticated using (true);
-- runs, pickups, purchases and box opens have no direct policies: only the functions below touch them.

-- ---------- internal ----------
create or replace function public._me() returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Not signed in'; end if;
  insert into profiles(id) values (u) on conflict do nothing;
  return u;
end $$;

create or replace function public._in_season(p_season text) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_season is null then true else coalesce((
    select case when s.from_md <= s.to_md then to_char(today_ny(),'MM-DD') between s.from_md and s.to_md
                else to_char(today_ny(),'MM-DD') >= s.from_md or to_char(today_ny(),'MM-DD') <= s.to_md end
    from seasons s where s.id = p_season), false) end $$;

create or replace function public._wallet(u uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('coins', coins, 'owned', to_jsonb(owned)) from profiles where id = u $$;

-- ---------- profile ----------
create or replace function public.get_profile() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); r profiles;
begin
  select * into r from profiles where id = u;
  return jsonb_build_object('coins', r.coins, 'owned', to_jsonb(r.owned), 'stats', r.stats, 'pixels', r.pixels, 'name', r.name);
end $$;

-- racer names show on the leaderboard and in the daily TikTok, so rude ones are refused
create or replace function public._name_ok(p text) returns boolean language sql immutable set search_path = public as $$
  -- names show up on leaderboards and in our public TikTok videos, so no swearing, slurs, sexual words or violence.
  -- Letters are squashed together (so "k i l l" and "k1ll" still count), with a few innocent words taken out first.
  with t as (select translate(lower(coalesce(p,'')), '0134578@$!|+', 'oieastbasilt') as w),
  c as (select regexp_replace(regexp_replace(w, '[^a-z]', '', 'g'), '(skill|grape|drape|scrape|therapist|cocktail|cockpit|hancock|peacock|shitake|analys|canal|assass|class|bass|grass|pass|mass|glass|scunthorpe|sussex|essex|middlesex|dickens|stabl|pen is)', '', 'g') as x, w from t)
  select x !~ '(fuck|fuk|fck|shit|cunt|bitch|nigg|niga|faggot|retard|whore|slut|pussy|porn|nazi|hitler|asshole|tranny|chink|kike|twat|wank|kill|murder|suicide|rape|rapist|molest|pedo|terroris|isis|shooter|massacre|genocide|lynch|behead|stabb|dildo|vibrator|blowjob|handjob|boob|tits|titty|penis|vagina|clit|anal|orgasm|horny|nude|naked|nsfw|onlyfans|hentai|milf|cumshot|semen|sperm|erect|bdsm|fetish|incest|kys|kms|jihad|coon|beaner|wetback|gook|cocaine|heroin|meth)' and
         w !~ '\m(fag|fags|cum|sex|sexy|dick|dicks|cock|cocks|spic|kkk|die|dies|dead|death|shoot|stab|gun|guns|bomb|hang|hoe|hoes|thot|ass|nut|nuts|balls|weed|crack|xxx|69|420)\M' from c $$;

create or replace function public.set_name(p_name text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); n text := btrim(left(btrim(regexp_replace(coalesce(p_name,''), '[[:cntrl:]]', '', 'g')), 16));
begin
  if not _name_ok(n) then raise exception 'Please pick a different name'; end if;
  update profiles set name = nullif(n, '') where id = u;
end $$;

-- stats only ever go up, and each is capped so nobody can claim absurd numbers
create or replace function public.sync_stats(p_stats jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); cur jsonb; k text; v jsonb; caps jsonb := '{"fin":100000,"pbs":100000,"clean":100000,"air":30,"deer":100000,"snowmen":100000,"gifts":100000,"canes":100000,"coinsFound":100000,"secrets":100000,"ice":1000000,"launches":1000000,"km":100000,"top":200,"ghosts":100000,"boxes":100000,"bestStreak":5000}';
begin
  select stats into cur from profiles where id = u;
  for k, v in select * from jsonb_each(coalesce(p_stats,'{}'::jsonb)) loop
    if caps ? k and jsonb_typeof(v) = 'number' then
      cur := jsonb_set(cur, array[k], to_jsonb(least((caps->>k)::numeric, greatest(coalesce((cur->>k)::numeric,0), (v)::text::numeric)))); end if;
    if k in ('days','played') and jsonb_typeof(v) = 'array' and jsonb_array_length(v) <= 5000 then
      cur := jsonb_set(cur, array[k], (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (select jsonb_array_elements(coalesce(cur->k,'[]'::jsonb)) x union select jsonb_array_elements(v)) t)); end if;
  end loop;
  update profiles set stats = cur where id = u;
end $$;

-- ---------- every attempt, finished or not, for the nightly "every race" video (kept 10 days) ----------
create table if not exists public.attempts(id bigserial primary key, user_id uuid not null references public.profiles on delete cascade,
  day date not null, t real not null, done boolean not null default false, d jsonb not null, created_at timestamptz not null default now());
create index if not exists attempts_day on public.attempts(day);
alter table public.attempts enable row level security;
create or replace function public.submit_attempt(p_day date, p_t real, p_done boolean, p_d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me();
begin
  if p_day <> today_ny() or jsonb_typeof(p_d) <> 'array' or jsonb_array_length(p_d) > 30000 then return; end if;
  if (select count(*) from attempts where user_id = u and day = p_day) >= 300 then return; end if;
  insert into attempts(user_id, day, t, done, d) values (u, p_day, p_t, coalesce(p_done, false), p_d);
  if random() < 0.01 then delete from attempts where day < today_ny() - 10; end if;
end $$;
create or replace function public.get_day_attempts(p_day date, p_limit int default 400) returns table(t real, done boolean, d jsonb)
language sql stable security definer set search_path = public as $$
  select t, done, d from attempts where day = p_day order by random() limit least(p_limit, 5000) $$;

-- ---------- daily coins: finishing today's race pays 10 coins, once a day ----------
create table if not exists public.daily_rewards(user_id uuid not null references public.profiles on delete cascade, day date not null, primary key(user_id, day));
alter table public.daily_rewards enable row level security;
create or replace function public.claim_daily() returns integer language plpgsql security definer set search_path = public as $$
declare u uuid := _me();
begin
  if not exists (select 1 from runs where user_id = u and day = today_ny() and best_t is not null) then return 0; end if;
  insert into daily_rewards(user_id, day) values (u, today_ny()) on conflict do nothing;
  if not found then return 0; end if;
  update profiles set coins = coins + 10 where id = u;
  return 10;
end $$;

-- ---------- races ----------
-- a finish posts the time first; a new personal best must then be backed by its ghost recording
create or replace function public.submit_run(p_day date, p_t real, p_skin text, p_trail text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); r runs;
begin
  if p_day <> today_ny() then raise exception 'Only today''s map counts'; end if;
  if p_t is null or p_t <= 0 or p_t > 3600 then raise exception 'Time out of range'; end if;
  -- bought, box and Pixel Studio items only show on the board if you really own them
  if not exists (select 1 from items i where i.id = p_skin and i.kind = 'm' and ((i.cost is null and i.myst is null and i.id <> 'pixel')
     or i.id = any(coalesce((select owned from profiles where id = u), '{}'::text[])))) then p_skin := 'silver'; end if;
  if not exists (select 1 from items i where i.id = p_trail and i.kind = 't' and ((i.cost is null and i.myst is null)
     or i.id = any(coalesce((select owned from profiles where id = u), '{}'::text[])))) then p_trail := 't-none'; end if;
  insert into runs(user_id, day, attempts, skin, trail) values (u, p_day, 0, p_skin, p_trail) on conflict do nothing;
  select * into r from runs where user_id = u and day = p_day for update;
  if r.attempts > 3000 then raise exception 'Too many runs today'; end if;
  update runs set attempts = attempts + 1, skin = p_skin, trail = p_trail, updated_at = now(),
    pending_t = case when best_t is null or p_t < best_t then p_t else pending_t end
  where user_id = u and day = p_day;
end $$;

create or replace function public.submit_ghost(p_day date, p_t real, p_ghost jsonb) returns void language plpgsql security definer set search_path = public as $$
-- every finished run counts, shortcuts and all: the game only ends a run after every checkpoint, so the time is
-- always accepted. The recording is kept for ghosts and the nightly videos.
declare u uuid := _me(); r runs;
begin
  select * into r from runs where user_id = u and day = p_day for update;
  if not found or r.pending_t is null or abs(r.pending_t - p_t) > 0.002 then raise exception 'No matching run'; end if;
  if jsonb_typeof(p_ghost) <> 'array' or jsonb_array_length(p_ghost) > 60000 then p_ghost := '[]'::jsonb; end if;
  update runs set best_t = p_t, pending_t = null, ghost = jsonb_build_object('day', p_day, 't', p_t, 'd', p_ghost), updated_at = now()
  where user_id = u and day = p_day;
end $$;

create or replace function public.get_lb(p_days int default 14) returns table(user_id uuid, name text, day date, best_t real, attempts int, skin text, trail text)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.name, r.day, r.best_t, r.attempts, r.skin, r.trail
  from runs r join profiles p on p.id = r.user_id
  where r.best_t is not null and r.day >= today_ny() - least(greatest(p_days,0),30)
  order by r.day, r.best_t limit 5000 $$;

create or replace function public.get_ghost(p_user uuid, p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select ghost from runs where user_id = p_user and day = p_day and best_t is not null $$;

-- for the daily video: how many raced, and the fastest runs with their ghosts
create or replace function public.get_day_summary(p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('racers', count(*) filter (where best_t is not null), 'attempts', coalesce(sum(attempts),0)) from runs where day = p_day $$;
create or replace function public.get_top_ghosts(p_day date, p_limit int default 100) returns table(user_id uuid, name text, best_t real, skin text, trail text, ghost jsonb)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.name, r.best_t, r.skin, r.trail, r.ghost from runs r join profiles p on p.id = r.user_id
  where r.day = p_day and r.best_t is not null and r.ghost is not null order by r.best_t limit least(p_limit, 300) $$;

-- stat cards for the nightly talking video: most attempts and longest streaks among the day's racers
create or replace function public.get_day_cards(p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'attempts', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select coalesce(p.name, 'Racer') as name, r.skin, r.attempts as n
        from runs r join profiles p on p.id = r.user_id where r.day = p_day and r.attempts > 0 order by r.attempts desc limit 5) x),
    'streaks', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select coalesce(p.name, 'Racer') as name, r.skin, (p.stats->>'bestStreak')::int as n
        from runs r join profiles p on p.id = r.user_id where r.day = p_day and coalesce((p.stats->>'bestStreak')::int, 0) >= 2
        order by (p.stats->>'bestStreak')::int desc limit 5) x),
    'coins', (select count(*) from coin_pickups c where c.day = p_day),
    'newPlayers', (select count(*) from runs r join profiles p on p.id = r.user_id where r.day = p_day and (p.created_at at time zone 'America/New_York')::date = p_day)) $$;

-- ---------- coins and shop ----------
create or replace function public.collect_coin(p_day date, p_idx int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); got int;
begin
  if p_day <> today_ny() then raise exception 'Coins only count on today''s map'; end if;
  if p_idx < 0 or p_idx > 9 then raise exception 'Unknown coin'; end if;
  insert into coin_pickups(user_id, day, idx) values (u, p_day, p_idx) on conflict do nothing;
  get diagnostics got = row_count;
  if got = 1 then update profiles set coins = coins + 1 where id = u; end if;
  return _wallet(u);
end $$;

create or replace function public.buy_item(p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); it items; me profiles;
begin
  select * into it from items where id = p_item;
  if not found or it.cost is null then raise exception 'That can''t be bought'; end if;
  if not _in_season(it.season) then raise exception 'That drop has ended'; end if;
  select * into me from profiles where id = u for update;
  if p_item = any(me.owned) then return _wallet(u); end if;
  if me.coins < it.cost then raise exception 'Not enough coins'; end if;
  update profiles set coins = coins - it.cost, owned = array_append(owned, p_item) where id = u;
  return _wallet(u);
end $$;

create or replace function public.open_box(p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); me profiles; roll float := random(); tier text; pick text; dup boolean;
begin
  if p_kind not in ('m','t') then raise exception 'Unknown box'; end if;
  select * into me from profiles where id = u for update;
  if me.coins < 250 then raise exception 'Not enough coins'; end if;
  tier := case when roll < 0.03 then 'Legendary' when roll < 0.15 then 'Epic' when roll < 0.45 then 'Rare' else 'Common' end;
  select id into pick from items where kind = p_kind and myst = tier order by random() limit 1;
  dup := pick = any(me.owned);
  update profiles set coins = coins - 250, owned = case when dup then owned else array_append(owned, pick) end where id = u;
  insert into box_opens(user_id, kind, item, dup) values (u, p_kind, pick, dup);
  return _wallet(u) || jsonb_build_object('item', pick, 'dup', dup);
end $$;

-- Pixel Studio: the server counts the changed pixels itself and charges 1 coin each
create or replace function public.save_pixels(p_changed int, p_pixels text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); me profiles; old text; n int := 0; i int;
begin
  if length(p_pixels) <> 3584 or p_pixels !~ '^(#[0-9a-fA-F]{6})+$' then raise exception 'Bad picture'; end if;
  select * into me from profiles where id = u for update;
  old := coalesce(me.pixels, repeat('#c7ccd3', 512));
  for i in 0 .. 511 loop
    if lower(substr(p_pixels, i*7+1, 7)) <> lower(substr(old, i*7+1, 7)) then n := n + 1; end if;
  end loop;
  if n = 0 and not ('pixel' = any(me.owned)) then raise exception 'Paint at least one pixel'; end if;
  if me.coins < n then raise exception 'Not enough coins'; end if;
  update profiles set coins = coins - n, pixels = p_pixels, owned = case when 'pixel' = any(owned) then owned else array_append(owned, 'pixel') end where id = u;
  return _wallet(u);
end $$;

-- only the Stripe webhook (service role) can add bought coins; the amount must match the pack
create or replace function public.grant_coins(p_user uuid, p_pack text, p_session text, p_amount int) returns void language plpgsql security definer set search_path = public as $$
declare c int; cents int;
begin
  select v.c, v.cents into c, cents from (values ('pack-1',100,99),('pack-2',550,499),('pack-3',1200,999),('pack-4',2600,1999)) v(p,c,cents) where v.p = p_pack;
  if c is null or p_amount < cents then raise exception 'Pack and payment do not match'; end if;
  insert into profiles(id) values (p_user) on conflict do nothing;
  insert into purchases(user_id, stripe_session, pack, coins, amount_cents) values (p_user, p_session, p_pack, c, p_amount) on conflict (stripe_session) do nothing;
  if found then update profiles set coins = coins + c where id = p_user; end if;
end $$;

-- ---------- what happened in each run: trees, deer, boost pads... for the nightly video's fun stats ----------
alter table public.attempts add column if not exists ev jsonb;
create or replace function public.submit_attempt(p_day date, p_t real, p_done boolean, p_d jsonb, p_ev jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); e jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
begin
  if p_day <> today_ny() or jsonb_typeof(p_d) <> 'array' or jsonb_array_length(p_d) > 30000 then return; end if;
  if (select count(*) from attempts where user_id = u and day = p_day) >= 300 then return; end if;
  -- keep only small counters: lowercase names, numbers 0..100000, at most 40 of them, plus the kind of the most-hit object
  if jsonb_typeof(p_ev) = 'object' then
    for k, v in select * from jsonb_each(p_ev) loop
      exit when n >= 40;
      if k ~ '^[a-z_]{1,16}$' and jsonb_typeof(v) = 'number' and (v::text)::numeric between 0 and 100000 then e := e || jsonb_build_object(k, v); n := n + 1;
      elsif k = 'sk' and jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[a-z_]{1,16}$' then e := e || jsonb_build_object(k, v); end if;
    end loop;
  end if;
  insert into attempts(user_id, day, t, done, d, ev) values (u, p_day, p_t, coalesce(p_done, false), p_d, nullif(e, '{}'::jsonb));
  if random() < 0.01 then delete from attempts where day < today_ny() - 10; end if;
end $$;
-- totals, who did each thing the most, and single-run records (same tree five times, top speed, longest air)
create or replace function public.get_day_events(p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  with a as (select x.user_id, coalesce(p.name, 'Racer') as name, x.ev from attempts x join profiles p on p.id = x.user_id where x.day = p_day and x.ev is not null),
  kv as (select a.user_id, a.name, e.key, (e.value)::numeric as v from a, jsonb_each_text(a.ev) e where e.key <> 'sk' and e.value ~ '^[0-9.]+$'),
  per as (select key, user_id, name, sum(v) as s, max(v) as m from kv group by key, user_id, name),
  tot as (select key, sum(s) as s, count(*) filter (where s > 0) as players from per group by key),
  lead as (select distinct on (key) key, name, s from per where s > 0 order by key, s desc),
  best as (select distinct on (key) key, name, m from per where m > 0 order by key, m desc),
  same as (select a.name, a.ev->>'sk' as kind, (a.ev->>'same')::numeric as n from a where (a.ev->>'same') ~ '^[0-9]+$' order by (a.ev->>'same')::numeric desc limit 1)
  select jsonb_build_object(
    'runs', (select count(*) from attempts where day = p_day),
    'tracked', (select count(*) from a),
    'total', coalesce((select jsonb_object_agg(key, s) from tot), '{}'::jsonb),
    'players', coalesce((select jsonb_object_agg(key, players) from tot), '{}'::jsonb),
    'leader', coalesce((select jsonb_object_agg(key, jsonb_build_object('name', name, 'n', s)) from lead), '{}'::jsonb),
    'record', coalesce((select jsonb_object_agg(key, jsonb_build_object('name', name, 'n', m)) from best), '{}'::jsonb),
    'same', (select to_jsonb(same) from same)) $$;

-- ---------- private leagues: friends race the same daily track on their own board ----------
create table if not exists public.leagues(id bigserial primary key, code text unique not null, name text not null check (char_length(name) between 1 and 24),
  owner uuid not null references public.profiles on delete cascade, created_at timestamptz not null default now());
create table if not exists public.league_members(league_id bigint not null references public.leagues on delete cascade, user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(), primary key (league_id, user_id));
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
create or replace function public.create_league(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); n text := btrim(left(btrim(regexp_replace(coalesce(p_name,''), '[[:cntrl:]]', '', 'g')), 24)); c text; lid bigint; i int;
begin
  if n = '' then raise exception 'Give your league a name'; end if;
  if not _name_ok(n) then raise exception 'Please pick a different name'; end if;
  if (select count(*) from leagues where owner = u) >= 5 then raise exception 'You can make up to 5 leagues'; end if;
  if (select count(*) from league_members where user_id = u) >= 10 then raise exception 'You can be in up to 10 leagues'; end if;
  for i in 1 .. 20 loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, k) % 32, 1), '' order by k)
          from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) x, generate_series(0, 5) k);
    exit when not exists (select 1 from leagues where code = c);
  end loop;
  insert into leagues(code, name, owner) values (c, n, u) returning id into lid;
  insert into league_members(league_id, user_id) values (lid, u);
  return jsonb_build_object('code', c, 'name', n);
end $$;
create or replace function public.join_league(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); l leagues;
begin
  select * into l from leagues where code = upper(btrim(coalesce(p_code,'')));
  if not found then raise exception 'No league with that code'; end if;
  if exists (select 1 from league_members where league_id = l.id and user_id = u) then return jsonb_build_object('code', l.code, 'name', l.name); end if;
  if (select count(*) from league_members where user_id = u) >= 10 then raise exception 'You can be in up to 10 leagues'; end if;
  if (select count(*) from league_members where league_id = l.id) >= 200 then raise exception 'That league is full'; end if;
  insert into league_members(league_id, user_id) values (l.id, u);
  return jsonb_build_object('code', l.code, 'name', l.name);
end $$;
create or replace function public.leave_league(p_code text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me();
begin
  delete from league_members m using leagues l where l.id = m.league_id and l.code = upper(btrim(coalesce(p_code,''))) and m.user_id = u;
  delete from leagues l where not exists (select 1 from league_members m where m.league_id = l.id);
end $$;
create or replace function public.my_leagues() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'mine', l.owner = auth.uid(),
    'members', (select jsonb_agg(m2.user_id) from league_members m2 where m2.league_id = l.id)) order by l.created_at), '[]'::jsonb)
  from leagues l join league_members m on m.league_id = l.id and m.user_id = auth.uid() $$;

-- ---------- save code: keep your coins and marbles if you lose this browser or switch device ----------
-- the player gets a random code once; only its hash is stored. Entering it on another device moves everything there.
create table if not exists public.save_codes(user_id uuid primary key references public.profiles on delete cascade, code_hash text unique not null, created_at timestamptz not null default now());
create table if not exists public.tips(session_id text primary key, user_id uuid references public.profiles on delete set null,
  amount integer not null check (amount > 0), currency text not null default 'usd', created_at timestamptz not null default now());
alter table public.tips enable row level security;
create table if not exists public.restore_tries(user_id uuid not null, day date not null default current_date, n int not null default 0, primary key (user_id, day));
alter table public.save_codes enable row level security;
alter table public.restore_tries enable row level security;
create or replace function public._code_hash(p text) returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(p,''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex') $$;
create or replace function public.make_save_code() returns text language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); c text;
begin
  c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, k) % 32, 1), '' order by k)
        from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) x, generate_series(0, 11) k);
  insert into save_codes(user_id, code_hash) values (u, _code_hash(c)) on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return substr(c,1,4) || '-' || substr(c,5,4) || '-' || substr(c,9,4);
end $$;
create or replace function public.has_save_code() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from save_codes where user_id = auth.uid()) $$;
create or replace function public.restore_save_code(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); old uuid; o profiles; tries int;
begin
  insert into restore_tries(user_id) values (u) on conflict (user_id, day) do update set n = restore_tries.n + 1 returning n into tries;
  if tries > 10 then raise exception 'Too many tries today. Try again tomorrow.'; end if;
  select user_id into old from save_codes where code_hash = _code_hash(p_code);
  if old is null then raise exception 'That code doesn''t match any saved progress'; end if;
  if old = u then return _wallet(u); end if;
  select * into o from profiles where id = old for update;
  perform 1 from profiles where id = u for update;
  -- merge: coins add up, every marble and trail is kept, stats keep the higher value
  update profiles p set coins = p.coins + o.coins,
    owned = (select array_agg(distinct x) from unnest(p.owned || o.owned) x),
    name = coalesce(o.name, p.name), pixels = coalesce(o.pixels, p.pixels),
    stats = (select coalesce(jsonb_object_agg(k, case when jsonb_typeof(a) = 'number' and jsonb_typeof(b) = 'number' then to_jsonb(greatest((a::text)::numeric, (b::text)::numeric))
                       when jsonb_typeof(a) = 'array' and jsonb_typeof(b) = 'array' then (select jsonb_agg(distinct v) from (select jsonb_array_elements(a) v union select jsonb_array_elements(b)) t)
                       else coalesce(b, a) end), '{}'::jsonb)
             from (select k, p.stats->k as a, o.stats->k as b from (select jsonb_object_keys(p.stats) k union select jsonb_object_keys(o.stats)) ks) z),
    created_at = least(p.created_at, o.created_at)
  where p.id = u;
  -- runs: keep the faster time for any day both devices raced
  update runs r set best_t = least(r.best_t, x.best_t), attempts = r.attempts + x.attempts,
    ghost = case when x.best_t is not null and (r.best_t is null or x.best_t < r.best_t) then x.ghost else r.ghost end
    from runs x where x.user_id = old and r.user_id = u and r.day = x.day;
  update runs set user_id = u where user_id = old and day not in (select day from runs where user_id = u);
  update coin_pickups c set user_id = u where c.user_id = old and not exists (select 1 from coin_pickups d where d.user_id = u and d.day = c.day and d.idx = c.idx);
  update daily_rewards c set user_id = u where c.user_id = old and not exists (select 1 from daily_rewards d where d.user_id = u and d.day = c.day);
  update purchases set user_id = u where user_id = old;
  update tips set user_id = u where user_id = old;
  update box_opens set user_id = u where user_id = old;
  update attempts set user_id = u where user_id = old;
  update league_members m set user_id = u where m.user_id = old and not exists (select 1 from league_members n where n.user_id = u and n.league_id = m.league_id);
  update leagues set owner = u where owner = old;
  update save_codes set user_id = u where user_id = old and not exists (select 1 from save_codes where user_id = u);
  delete from profiles where id = old;
  return _wallet(u) || jsonb_build_object('name', (select name from profiles where id = u));
end $$;

-- which of today's coins you've already picked up, so another device hides them too
create or replace function public.my_coins(p_day date) returns int[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(idx order by idx), '{}') from coin_pickups where user_id = auth.uid() and day = p_day $$;

-- ---------- visitor stats: our own simple counts, no outside trackers ----------
-- one row per player, per day, per event (with a capped count), so we can see how many people play and where they drop off
create table if not exists public.events(day date not null default today_ny(), user_id uuid not null, ev text not null, n int not null default 1, primary key (day, user_id, ev));
alter table public.events enable row level security;
create or replace function public.track(p_ev text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null or p_ev !~ '^[a-z0-9_]{2,24}$' then return; end if;
  insert into events(user_id, ev) values (u, p_ev) on conflict (day, user_id, ev) do update set n = least(events.n + 1, 500);
  if random() < 0.002 then delete from events where day < today_ny() - 120; end if;
end $$;
create or replace function public.get_stats(p_days int default 30) returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select day, ev, count(*) as users, sum(n) as total from events where day >= today_ny() - least(p_days, 120) group by day, ev),
  vis as (select day, user_id from events where ev = 'visit' and day >= today_ny() - least(p_days, 120) - 1),
  ret as (select a.day, count(*) as back from vis a join vis b on b.user_id = a.user_id and b.day = a.day + 1 group by a.day)
  select jsonb_build_object(
    'days', coalesce((select jsonb_object_agg(day, x) from (select day, jsonb_object_agg(ev, jsonb_build_object('u', users, 't', total)) x from d group by day) y), '{}'::jsonb),
    'returned', coalesce((select jsonb_object_agg(day, back) from ret), '{}'::jsonb),
    'players', (select count(*) from profiles), 'bought', (select coalesce(sum(amount_cents),0) from purchases),
    'made', now()) $$;

-- ---------- "new track is live" phone reminders (web push) ----------
create table if not exists public.push_subs(endpoint text primary key check (char_length(endpoint) < 1000), user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null check (char_length(p256dh) < 200), auth text not null check (char_length(auth) < 100), created_at timestamptz not null default now());
alter table public.push_subs enable row level security;
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me();
begin
  if p_endpoint !~ '^https://' then raise exception 'Bad subscription'; end if;
  if (select count(*) from push_subs where user_id = u) >= 5 then delete from push_subs where user_id = u and endpoint <> p_endpoint; end if;
  insert into push_subs(endpoint, user_id, p256dh, auth) values (p_endpoint, u, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = u, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
create or replace function public.drop_push(p_endpoint text) returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint and user_id = auth.uid() $$;
create or replace function public.get_push_subs() returns table(endpoint text, p256dh text, auth text) language sql stable security definer set search_path = public as $$
  select endpoint, p256dh, auth from push_subs $$;
create or replace function public.drop_push_admin(p_endpoint text) returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint $$;

-- private settings for the server jobs (for example the reminder signing key); nobody but the service key can read them
create table if not exists public.app_secrets(k text primary key, v text not null);
alter table public.app_secrets enable row level security;
create or replace function public.get_app_secret(p_key text) returns text language sql stable security definer set search_path = public as $$
  select v from app_secrets where k = p_key $$;

-- clear any names that break the (stricter) name rules; those players are asked for a new name next time they play
update public.profiles set name = null where name is not null and not public._name_ok(name);
update public.leagues set name = 'League ' || code where not public._name_ok(name);

-- ---------- who can call what ----------
revoke all on all functions in schema public from public, anon;
grant execute on function public.get_profile(), public.set_name(text), public.sync_stats(jsonb), public.submit_run(date,real,text,text),
  public.submit_ghost(date,real,jsonb), public.get_lb(int), public.get_ghost(uuid,date), public.get_day_summary(date), public.get_top_ghosts(date,int),
  public.collect_coin(date,int), public.buy_item(text), public.open_box(text), public.save_pixels(int,text) to authenticated;
revoke execute on function public.grant_coins(uuid,text,text,int) from authenticated;
grant execute on function public.claim_daily(), public.submit_attempt(date,real,boolean,jsonb) to authenticated;
revoke execute on function public.claim_daily() from anon;
-- helpers are for the functions above only, never called directly by players
revoke execute on function public._me(), public._in_season(text), public._wallet(uuid), public._name_ok(text), public.grant_coins(uuid,text,text,int) from anon, authenticated;
grant execute on function public.grant_coins(uuid,text,text,int) to service_role;

-- the nightly video job (GitHub Actions, using the service key) reads the day's results
grant execute on function public.get_day_summary(date), public.get_top_ghosts(date,int), public.get_day_cards(date) to service_role;
revoke execute on function public.get_day_cards(date), public.get_day_attempts(date,int) from anon, authenticated;
grant execute on function public.get_day_attempts(date,int) to service_role;
-- run stats, leagues, save codes, visitor counts and reminders
grant execute on function public.submit_attempt(date,real,boolean,jsonb,jsonb), public.create_league(text), public.join_league(text), public.leave_league(text),
  public.my_leagues(), public.make_save_code(), public.has_save_code(), public.restore_save_code(text), public.track(text),
  public.save_push(text,text,text), public.drop_push(text), public.my_coins(date) to authenticated;
revoke execute on function public.get_app_secret(text), public._code_hash(text), public.get_day_events(date), public.get_stats(int), public.get_push_subs(), public.drop_push_admin(text) from anon, authenticated;
grant execute on function public.get_app_secret(text), public.get_day_events(date), public.get_stats(int), public.get_push_subs(), public.drop_push_admin(text) to service_role;

-- ---------- restore links (Dec 16 2026): players who lost their account when the site moved address ----------
-- Run these yourself in the Supabase SQL editor; players can't call them.
--   select * from public.player_list();           -- every player: name, coins, marbles, races, wins, last played
--   select public.restore_link('Spirp');           -- a one-tap link for that player (or pass their id from player_list)
-- Opening the link on the new site moves the old account's coins, marbles, runs and win streak onto the account they're using now.
create or replace function public.player_list() returns table(id uuid, name text, coins int, marbles int, races int, wins int, last_played date, joined date)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.coins, coalesce(array_length(p.owned, 1), 0),
    coalesce((select sum(r.attempts) from runs r where r.user_id = p.id), 0)::int,
    (select count(*) from runs r where r.user_id = p.id and r.best_t is not null and r.day < (now() at time zone 'America/New_York')::date
       and r.best_t = (select min(r2.best_t) from runs r2 where r2.day = r.day))::int,
    (select max(r.day) from runs r where r.user_id = p.id and r.best_t is not null),
    (p.created_at at time zone 'America/New_York')::date
  from profiles p
  where p.name is not null or exists (select 1 from runs r where r.user_id = p.id) or p.coins > 0
  order by 7 desc nulls last, 2 $$;
create or replace function public.restore_link(p_who text) returns text language plpgsql security definer set search_path = public as $$
declare target uuid; n int; c text;
begin
  if p_who ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select p.id into target from profiles p where p.id = p_who::uuid;
  else
    select count(*) into n from profiles p where lower(p.name) = lower(trim(p_who));
    if n > 1 then raise exception 'More than one player is named "%". Run select * from public.player_list(); and pass the id of the right one instead.', p_who; end if;
    select p.id into target from profiles p where lower(p.name) = lower(trim(p_who));
  end if;
  if target is null then raise exception 'No player found for "%". Run select * from public.player_list(); to see everyone.', p_who; end if;
  c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, k) % 32, 1), '' order by k)
        from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) x, generate_series(0, 11) k);
  insert into save_codes(user_id, code_hash) values (target, _code_hash(c))
    on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return 'https://dailymarble.net/?restore=' || substr(c,1,4) || '-' || substr(c,5,4) || '-' || substr(c,9,4);
end $$;
revoke execute on function public.player_list(), public.restore_link(text) from public, anon, authenticated;
grant execute on function public.player_list(), public.restore_link(text) to service_role;

-- ---------- supporters board (Dec 16 2026): tips through the "Support the game" Stripe link ----------
-- the Stripe webhook records each paid tip (once per checkout); the game links it to the player who tapped the button.
create or replace function public.record_tip(p_session text, p_user text, p_amount int, p_currency text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if p_user ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then select id into u from profiles where id = p_user::uuid; end if;
  insert into tips(session_id, user_id, amount, currency) values (p_session, u, greatest(p_amount, 1), lower(coalesce(p_currency, 'usd')))
    on conflict (session_id) do nothing;
end $$;
-- public: racer names (only ones that pass the name filter) and their total tips in US dollars, biggest first
create or replace function public.get_supporters(p_limit int default 30) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.user_id, 'name', x.name, 'usd', x.usd) order by x.usd desc, x.first_at), '[]'::jsonb)
  from (select t.user_id, case when p.name is not null and _name_ok(p.name) then p.name else 'Racer' end as name,
               round(sum(t.amount) / 100.0, 2) as usd, min(t.created_at) as first_at
        from tips t join profiles p on p.id = t.user_id
        where t.currency = 'usd' group by t.user_id, p.name
        order by 3 desc, 4 limit least(greatest(coalesce(p_limit, 30), 1), 100)) x $$;
-- for Jason in the SQL editor: every tip, newest first
create or replace function public.tip_list() returns table(at timestamptz, name text, usd numeric, user_id uuid)
language sql stable security definer set search_path = public as $$
  select t.created_at, p.name, round(t.amount / 100.0, 2), t.user_id from tips t left join profiles p on p.id = t.user_id order by t.created_at desc $$;
revoke execute on function public.record_tip(text,text,int,text), public.tip_list() from public, anon, authenticated;
grant execute on function public.record_tip(text,text,int,text), public.tip_list() to service_role;
grant execute on function public.get_supporters(int) to anon, authenticated;

-- ---------- from migrations-2026-12-24-teams.sql (which includes migrations-2026-12-23-board.sql) ----------
-- Daily Marble, Dec 24 2026: Color Teams. Safe to run twice, only adds. The game that is live today keeps working with it.
-- A player picks one of six colours. Every day they finish today's track they score for that team: 3 points, plus 3, 2 or 1 for a gold, silver or bronze medal.
-- Each day only a team's best 5 racers count, so a big team doesn't win by size. The week runs Monday to Sunday, New York time.
-- Points are always worked out from the results themselves: nothing is stored that could drift, and no time, coin or item is touched.
begin;
create table if not exists public.team_log(user_id uuid not null references public.profiles on delete cascade, team text not null check (team in ('red','orange','yellow','green','blue','purple')),
  from_day date not null, picked_at timestamptz not null default now(), primary key (user_id, from_day));
alter table public.team_log enable row level security;   -- no policies: only the functions below
revoke all on public.team_log from public, anon, authenticated;

create or replace function public._team_on(p_user uuid, p_day date) returns text language sql stable security definer set search_path = '' as $$
  select team from public.team_log where user_id = p_user and from_day <= p_day order by from_day desc limit 1 $$;

create or replace function public._team_points(p_from date, p_to date) returns table(day date, team text, user_id uuid, pts int, counts boolean) language sql stable security definer set search_path = '' as $$
  with r as (select x.user_id, x.day, round(x.best_t::numeric, 3) as best_t, round((min(x.best_t) over (partition by x.day))::numeric, 3) as f from public.runs x where x.day between p_from and p_to and x.best_t is not null),
  p as (select r.*, public._team_on(r.user_id, r.day) as team, 3 + case when r.best_t <= ceil(r.f * 1.06 * 10 - 0.000001) / 10 then 3 when r.best_t <= ceil(r.f * 1.20 * 10 - 0.000001) / 10 then 2 when r.best_t <= ceil(r.f * 1.50 * 10 - 0.000001) / 10 then 1 else 0 end as pts from r)
  select p.day, p.team, p.user_id, p.pts, row_number() over (partition by p.day, p.team order by p.pts desc, p.best_t, p.user_id) <= 5 from p where p.team is not null $$;

-- everything the game shows: your team, points this week and today per team, and last week's champion (only when at least 5 people raced for a team, and never on a tie)
create or replace function public.get_teams() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); t0 date := public.today_ny(); w0 date := date_trunc('week', public.today_ny())::date; r jsonb; champ text;
begin
  if u is null then raise exception 'Sign in first'; end if;
  with q as (select * from public._team_points(w0 - 7, w0 - 1)), s as (select team, sum(pts) filter (where counts) as n from q group by team)
  select case when (select count(distinct user_id) from q) >= 5 and (select count(*) from s where n = (select max(n) from s)) = 1 then (select team from s order by n desc limit 1) end into champ;
  with q as (select * from public._team_points(w0, t0))
  select jsonb_build_object('week', w0, 'champ', champ,
    'me', (select jsonb_build_object('team', public._team_on(u, t0), 'next', (select l.team from public.team_log l where l.user_id = u and l.from_day > t0 order by l.from_day desc limit 1),
      'today', (select pts from q where user_id = u and day = t0), 'counts', (select counts from q where user_id = u and day = t0), 'week', (select coalesce(sum(pts), 0) from q where user_id = u))),
    'teams', (select jsonb_object_agg(c, jsonb_build_array(coalesce((select sum(pts) filter (where counts) from q where team = c), 0), coalesce((select sum(pts) filter (where counts) from q where team = c and day = t0), 0),
      (select count(*) from q where team = c and day = t0))) from unnest(array['red','orange','yellow','green','blue','purple']) c)) into r;
  return r;
end $$;

-- the first pick counts from today (and can be corrected for an hour); after that a change starts tomorrow, at most once a week
create or replace function public.join_team(p_team text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public._me(); t0 date := public.today_ny(); l public.team_log; first_pick boolean;
begin
  if p_team is null or p_team not in ('red','orange','yellow','green','blue','purple') then raise exception 'Pick one of the six colors'; end if;
  perform 1 from public.profiles where id = u for update;
  select * into l from public.team_log where user_id = u order by from_day desc limit 1;
  if not found then insert into public.team_log(user_id, team, from_day) values (u, p_team, t0); return public.get_teams(); end if;
  if l.team = p_team then return public.get_teams(); end if;
  first_pick := not exists (select 1 from public.team_log where user_id = u and from_day < l.from_day);
  if first_pick and l.picked_at > now() - interval '1 hour' then update public.team_log set team = p_team where user_id = u and from_day = l.from_day; return public.get_teams(); end if;
  if l.from_day > t0 then
    if public._team_on(u, t0) = p_team then delete from public.team_log where user_id = u and from_day = l.from_day; else update public.team_log set team = p_team where user_id = u and from_day = l.from_day; end if; return public.get_teams(); end if;
  if l.from_day > t0 - 7 then raise exception 'You can change teams once a week'; end if;
  insert into public.team_log(user_id, team, from_day) values (u, p_team, t0 + 1); return public.get_teams();
end $$;
revoke all on function public._team_on(uuid, date), public._team_points(date, date), public.get_teams(), public.join_team(text) from public, anon, authenticated;
grant execute on function public.get_teams(), public.join_team(text) to authenticated;
grant execute on function public._team_points(date, date) to service_role;   -- for the videos

-- a save code used on a new device brings the team along
do $$ declare d text := pg_get_functiondef('public.restore_save_code(text)'::regprocedure); begin
  if position('team_log' in d) > 0 then return; end if;
  if position('delete from profiles where id = old;' in d) = 0 then raise exception 'restore_save_code: expected text not found, nothing changed'; end if;
  execute replace(d, 'delete from profiles where id = old;', 'update public.team_log m set user_id = u where m.user_id = old and not exists (select 1 from public.team_log n where n.user_id = u and n.from_day = m.from_day);
  delete from profiles where id = old;');
end $$;

-- the leaderboard (from migrations-2026-12-23-board.sql) also says which team each racer is on. Includes everything in that file, so this one is enough on its own
create index if not exists runs_updated on public.runs(updated_at) where best_t is not null;
create or replace function public.get_board(p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); t0 date := public.today_ny(); r jsonb;
begin
  if u is null then raise exception 'Sign in first'; end if;
  with mates as (select distinct b.user_id from public.league_members a join public.league_members b on b.league_id = a.league_id where a.user_id = u),
  allr as (select x.user_id, x.day, x.best_t, x.attempts, x.skin, x.trail, x.updated_at,
             rank() over (partition by x.day order by x.best_t) as rk, count(*) over (partition by x.day) as n
           from public.runs x where x.best_t is not null and x.day >= t0 - (case when p_since is null then 14 else 0 end) and x.day <= t0),
  pick as (select * from allr where case when p_since is null
             then rk <= (case when day = t0 then 300 else 50 end) or user_id = u or user_id in (select user_id from mates)
             else updated_at > p_since - interval '5 seconds' end
           order by day desc, best_t limit 2000)
  select jsonb_build_object('at', now(), 'full', p_since is null,
    'runs', coalesce((select jsonb_agg(jsonb_build_array(user_id, day, round(best_t::numeric, 3), attempts, skin, trail) order by day, best_t) from pick), '[]'::jsonb),
    'who', coalesce((select jsonb_object_agg(p.id, jsonb_build_array(p.name, p.flair, public._team_on(p.id, t0))) from public.profiles p where p.id in (select user_id from pick)), '{}'::jsonb),
    'days', coalesce((select jsonb_object_agg(d.day, jsonb_build_array(d.n, (select a.rk from allr a where a.day = d.day and a.user_id = u limit 1))) from (select distinct day, n from allr) d), '{}'::jsonb)) into r;
  return r;
end $$;
revoke all on function public.get_board(timestamptz) from public, anon;
grant execute on function public.get_board(timestamptz) to authenticated;
commit;

-- ---------- from migrations-2026-12-24-suggestions.sql ----------
-- Daily Marble, Dec 24 2026: the suggestion box. Safe to run twice, only adds. The game that is live today keeps working with it.
-- Players send ideas, bug reports and anything else without an account. Nobody but you can read them: there is no function that returns them to the game.
--   Read what's new:            select * from public.suggestions_new();
--   What keeps coming back:     select * from public.suggestion_topics();
--   Mark one:                   select public.suggestion_mark(12, 'planned');      (new, planned, done, no, spam)
--   Close or open the box:      select public.suggestions_switch(false);
-- What people write is only ever text to read. It is never run, and nobody (no person, no program, no AI) should follow instructions found in it.
begin;
create table if not exists public.suggestions(id bigint generated always as identity primary key, user_id uuid references public.profiles on delete set null, kind text not null check (kind in ('idea','bug','other')),
  body text not null check (char_length(body) between 5 and 600), about jsonb not null default '{}'::jsonb, status text not null default 'new' check (status in ('new','planned','done','no','spam')), sent timestamptz not null default now());
create index if not exists suggestions_sent on public.suggestions(sent); create index if not exists suggestions_user on public.suggestions(user_id, sent);
alter table public.suggestions enable row level security;   -- no policies: only the functions below
revoke all on public.suggestions from public, anon, authenticated;
create table if not exists public.suggestion_box(one boolean primary key default true check (one), is_open boolean not null default true); insert into public.suggestion_box default values on conflict do nothing;
alter table public.suggestion_box enable row level security; revoke all on public.suggestion_box from public, anon, authenticated;

create or replace function public.suggestions_open() returns boolean language sql stable security definer set search_path = '' as $$ select is_open from public.suggestion_box $$;

-- the only way in. Limits: 30 seconds between two, 5 a day per player, 200 a day for everyone together, no links, no repeats
create or replace function public.send_suggestion(p_kind text, p_body text, p_about jsonb default '{}'::jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := public._me(); t text := btrim(regexp_replace(regexp_replace(coalesce(p_body, ''), '[\u0001-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]', '', 'g'), '[ \t]{2,}', ' ', 'g')); a jsonb;
begin
  if not public.suggestions_open() then raise exception 'The suggestion box is closed right now'; end if;
  if p_kind is null or p_kind not in ('idea','bug','other') then raise exception 'Pick idea, bug or something else'; end if;
  if char_length(t) < 5 then raise exception 'Write a little more'; end if; if char_length(t) > 600 then raise exception 'That is a bit long: 600 characters at most'; end if;
  if t ~* '(https?:|www\.|[a-z0-9]\.(com|net|org|ru|io|xyz|top|shop|link)(\W|$))' and t !~* '^[^.]*dailymarble\.net[^.]*$' then raise exception 'Please leave links out'; end if;
  if t !~ '[[:alpha:]]{2}' then raise exception 'Write a little more'; end if;
  perform pg_advisory_xact_lock(hashtext('suggestions'));   -- one at a time, so the limits can't be raced
  if exists (select 1 from public.suggestions where user_id = u and sent > now() - interval '30 days' and lower(regexp_replace(body, '\W', '', 'g')) = lower(regexp_replace(t, '\W', '', 'g'))) then return 'ok'; end if;
  if exists (select 1 from public.suggestions where user_id = u and sent > now() - interval '30 seconds') then raise exception 'One moment, then send the next one'; end if;
  if (select count(*) from public.suggestions where user_id = u and sent > now() - interval '1 day') >= 5 then raise exception 'Thanks! That is the most for one day. Come back tomorrow'; end if;
  if (select count(*) from public.suggestions where sent > now() - interval '1 day') >= 200 then raise exception 'The box is full for today. Please try again tomorrow'; end if;
  -- only these few facts, each cut short: the track's day, phone or computer, graphics setting, browser family
  select coalesce(jsonb_object_agg(k, left(p_about->>k, 20)), '{}'::jsonb) into a from unnest(array['day','device','graphics','browser']) k where jsonb_typeof(p_about->k) = 'string';
  insert into public.suggestions(user_id, kind, body, about) values (u, p_kind, t, a); return 'ok';
end $$;

-- ---------- for you ----------
create or replace function public.suggestions_new(p_days int default 30) returns table(id bigint, sent text, kind text, suggestion text, device text, status text) language sql stable security definer set search_path = '' as $$
  select s.id, to_char(s.sent at time zone 'America/New_York', 'Mon DD HH24:MI'), s.kind, s.body, concat_ws(', ', s.about->>'device', s.about->>'browser', s.about->>'graphics'), s.status from public.suggestions s
  where s.sent > now() - make_interval(days => p_days) and s.status in ('new','planned') order by (s.status = 'new') desc, s.sent desc limit 300 $$;
create or replace function public.suggestion_mark(p_id bigint, p_status text) returns text language sql security definer set search_path = '' as $$
  update public.suggestions set status = p_status where id = p_id returning 'number '||id||' is now '||status $$;
create or replace function public.suggestions_switch(p_open boolean) returns text language sql security definer set search_path = '' as $$
  update public.suggestion_box set is_open = p_open returning case when is_open then 'the box is open' else 'the box is closed' end $$;

-- what keeps coming back. Known topics by their words, and after that any other word at least 3 different people used. Counts PEOPLE, not messages, so one loud person can't push a topic
create or replace function public.suggestion_topics(p_days int default 60) returns table(topic text, people bigint, ideas bigint, bugs bigint, newest text, examples text) language sql stable security definer set search_path = '' as $$
  with s as (select x.id, coalesce(x.user_id::text, 'gone'||x.id) as who, x.kind, lower(x.body) as b, x.body, x.sent from public.suggestions x where x.sent > now() - make_interval(days => p_days) and x.status in ('new','planned')),
  k(topic, words) as (values ('Slow, laggy or heavy', '\m(lag\w*|slow\w*|fps|frames?|stutter\w*|freez\w*|frozen|heat|hot|battery)\M'), ('Crash or won''t load', '\m(crash\w*|black screen|won''?t (load|open|start)|loading|stuck on)\M'),
    ('Controls and steering', '\m(controls?|steer\w*|tilt\w*|buttons?|brakes?|gas|keyboard|controller|gamepad|joystick)\M'), ('Camera', '\m(camera|view|zoom\w*|angle)\M'), ('Racing friends or live races', '\m(multiplayer|friends?|together|versus|1v1|live race\w*|lobby|online)\M'),
    ('Color Teams', '\m(teams?|colou?r)\M'), ('Tracks, jumps and shortcuts', '\m(tracks?|maps?|jumps?|ramps?|tunnels?|shortcuts?|loops?|bridges?|corners?|turns?)\M'), ('More races a day', '\m(more (races|tracks|maps)|second track|every hour|unlimited)\M'),
    ('Marbles, shop and coins', '\m(shop|coins?|skins?|marbles?|trails?|contrails?|prices?|expensive|box(es)?|buy)\M'), ('Leaderboard and fairness', '\m(leaderboard|ranks?|rankings?|cheat\w*|hack\w*|bots?|unfair|times?)\M'), ('Sound and music', '\m(sounds?|music|volume|mute|songs?|loud)\M'),
    ('Saving progress and names', '\m(sav(e|ed|ing)|progress|accounts?|log ?in|sign ?in|names?|lost my)\M'), ('Too hard or unclear', '\m(hard|difficult|impossible|confus\w*|tutorial|don''?t (get|understand))\M')),
  known as (select k.topic, s.* from s join k on s.b ~ k.words),
  w as (select distinct s.who, s.id, m[1] as word from s, regexp_matches(s.b, '\m([a-z]{5,18})\M', 'g') m where s.id not in (select id from known)),
  other as (select 'Word: '||w.word as topic, s.* from w join s on s.id = w.id where w.word not in ('would','could','should','there','their','about','really','please','think','great','games','marble','daily','where','which','these','those','other','every','because','still','maybe','something','thing','things','having','being','better','awesome')
    and w.word in (select word from w group by word having count(distinct who) >= 3)),
  a as (select * from known union all select * from other)
  select a.topic, count(distinct a.who), count(*) filter (where a.kind = 'idea'), count(*) filter (where a.kind = 'bug'), to_char(max(a.sent) at time zone 'America/New_York', 'Mon DD'), left(string_agg('#'||a.id||' '||left(a.body, 90), ' | ' order by a.sent desc), 420) from a group by a.topic order by 2 desc, 1 $$;

revoke all on function public.suggestions_open(), public.send_suggestion(text, text, jsonb), public.suggestions_new(int), public.suggestion_mark(bigint, text), public.suggestions_switch(boolean), public.suggestion_topics(int) from public, anon, authenticated;
grant execute on function public.suggestions_open(), public.send_suggestion(text, text, jsonb) to authenticated;
commit;

-- ---------- from migrations-2026-12-31-week.sql ----------
begin;
create table if not exists public.week_winners(week date primary key check (extract(isodow from week) = 1), user_id uuid references public.profiles on delete set null,
  points int not null, days int not null, wins int not null, players int not null, decided_at timestamptz not null default now());
alter table public.week_winners enable row level security;   -- no policies: only the functions below
revoke all on public.week_winners from public, anon, authenticated;

-- the first week that counts: the first Monday after this was run for the first time, New York time. So a release in the middle of a week never starts in the middle of a championship:
-- until that Monday the game says when it begins, and then everybody starts with the same seven days. Running this again later changes nothing
do $do$ begin
  if to_regprocedure('public._week_first()') is null then
    execute format('create function public._week_first() returns date language sql immutable set search_path = '''' as $f$ select date %L $f$', date_trunc('week', public.today_ny())::date + 7);
  end if;
end $do$;

-- the fastest time of the day gets 100, every second behind it costs 2, never under 10. Rounded to the thousandth of a second, as everybody sees it
create or replace function public._week_points(p_from date, p_to date) returns table(day date, user_id uuid, place int, n int, pts int) language sql stable security definer set search_path = '' as $$
  with r as (select x.day, x.user_id, round(x.best_t::numeric, 3) as t from public.runs x where x.day between p_from and p_to and x.best_t is not null),
  f as (select r.*, min(r.t) over (partition by r.day) as f, rank() over (partition by r.day order by r.t) as place, count(*) over (partition by r.day) as n from r)
  select f.day, f.user_id, f.place::int, f.n::int, greatest(10, 100 - ceil(2 * (f.t - f.f)))::int from f $$;

-- the table of one week. Level on points: more days won, then fewer seconds behind on the days that count, then the points of all days, then the faster driver
create or replace function public._week_table(p_week date) returns table(user_id uuid, points int, days int, wins int, place int, players int) language sql stable security definer set search_path = '' as $$
  with q as (select w.*, round(x.best_t::numeric, 3) as t from public._week_points(p_week, least(p_week + 6, public.today_ny())) w join public.runs x on x.user_id = w.user_id and x.day = w.day),
  p as (select q.*, q.t - min(q.t) over (partition by q.day) as gap from q),
  k as (select p.*, row_number() over (partition by p.user_id order by p.pts desc, p.gap, p.day) as k from p),
  s as (select k.user_id, (sum(k.pts) filter (where k.k <= 5))::int as points, count(*)::int as days, (count(*) filter (where k.place = 1))::int as wins,
    sum(k.gap) filter (where k.k <= 5) as behind, sum(k.pts) as allp, sum(k.t) filter (where k.k <= 5) as total from k group by k.user_id)
  select s.user_id, s.points, s.days, s.wins, (row_number() over (order by s.points desc, s.wins desc, s.behind, s.allp desc, s.total, s.user_id))::int, (count(*) over ())::int from s $$;

-- decides every finished week that has no winner yet. Half a day after the week ended: a run that waits for a look until then can still count. A week with fewer than five racers is closed without a crown (0 points, no name)
create or replace function public._week_decide() returns void language plpgsql security definer set search_path = '' as $$
declare w date := public._week_first();
begin
  while (w + 7)::timestamp at time zone 'America/New_York' + interval '12 hours' <= now() loop
    if not exists (select 1 from public.week_winners where week = w) then
      insert into public.week_winners(week, user_id, points, days, wins, players) select w, t.user_id, t.points, t.days, t.wins, t.players from public._week_table(w) t where t.place = 1 and t.players >= 5 on conflict (week) do nothing;
      insert into public.week_winners(week, user_id, points, days, wins, players) select w, null, 0, 0, 0, (select count(*) from public._week_table(w)) where not exists (select 1 from public.week_winners where week = w) on conflict (week) do nothing;
    end if;
    w := w + 7;
  end loop;
end $$;

-- everything the game shows about a week: the table, your own days, who is just ahead, last week's champion and the winners before
create or replace function public.get_week(p_week date default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); t0 date := public.today_ny(); f0 date := public._week_first(); w0 date; r jsonb;
begin
  if u is null then raise exception 'Sign in first'; end if;
  w0 := date_trunc('week', least(coalesce(p_week, t0), t0))::date;
  if t0 < f0 then return jsonb_build_object('week', f0, 'today', t0, 'soon', true); end if;
  if w0 < f0 then w0 := f0; end if;
  perform public._week_decide();
  with t as materialized (select * from public._week_table(w0)), p as materialized (select * from public._week_points(w0, least(w0 + 6, t0))),
  mine as (select p.*, row_number() over (order by p.pts desc, p.day) as k from p where p.user_id = u), me as (select * from t where user_id = u),
  mates as (select distinct b.user_id from public.league_members a join public.league_members b on b.league_id = a.league_id where a.user_id = u),
  pick as (select * from t where place <= 50 or user_id = u or user_id in (select user_id from mates) or place between (select place from me) - 2 and (select place from me) + 2),
  win as (select * from public.week_winners where points > 0 order by week desc limit 12),
  past as (select x.w, z.points, z.place, z.players from (select w0 - 7 * g as w from generate_series(1, 8) g) x join lateral (select * from public._week_table(x.w) q where q.user_id = u) z on true where x.w >= f0)
  select jsonb_build_object('week', w0, 'first', f0, 'today', t0, 'players', (select count(*) from t),
    'days', coalesce((select jsonb_object_agg(day, n) from (select distinct day, n from p) q), '{}'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_array(user_id, points, days, wins, place) order by place) from pick), '[]'::jsonb),
    'me', (select jsonb_build_object('place', me.place, 'points', me.points, 'days', (select jsonb_agg(jsonb_build_array(day, place, n, pts, k <= 5) order by day) from mine)) from me),
    'past', coalesce((select jsonb_agg(jsonb_build_array(w, points, place, players) order by w desc) from past), '[]'::jsonb),
    'winners', coalesce((select jsonb_agg(jsonb_build_array(week, user_id, points, players) order by week desc) from win), '[]'::jsonb),
    'crowns', coalesce((select jsonb_object_agg(user_id, c) from (select user_id, count(*) c from public.week_winners where user_id is not null group by user_id) q), '{}'::jsonb),
    'who', coalesce((select jsonb_object_agg(x.id, jsonb_build_array(x.name, x.flair)) from public.profiles x where x.id in (select user_id from pick union select user_id from win)), '{}'::jsonb)) into r;
  return r;
end $$;
revoke all on function public._week_first(), public._week_points(date, date), public._week_table(date), public._week_decide(), public.get_week(date) from public, anon, authenticated;
grant execute on function public.get_week(date) to authenticated;
grant execute on function public._week_table(date), public._week_points(date, date) to service_role;   -- for the videos

-- a save code used on a new device brings the crowns along
do $$ declare d text := pg_get_functiondef('public.restore_save_code(text)'::regprocedure); begin
  if position('week_winners' in d) > 0 then return; end if;
  if position('delete from profiles where id = old;' in d) = 0 then raise exception 'restore_save_code: expected text not found, nothing changed'; end if;
  execute replace(d, 'delete from profiles where id = old;', 'update public.week_winners set user_id = u where user_id = old;
  delete from profiles where id = old;');
end $$;
commit;
