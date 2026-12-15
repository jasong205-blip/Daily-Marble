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
  select regexp_replace(translate(lower(coalesce(p,'')), '013457@$!|', 'oieastasil'), '[^a-z]', '', 'g') !~
    '(fuck|fuk|shit|cunt|bitch|nigg|faggot|retard|whore|slut|pussy|porn|nazi|hitler|asshole|tranny|chink|kike|twat|wank)' and
    translate(lower(coalesce(p,'')), '013457@$!|', 'oieastasil') !~ '\m(fag|fags|cum|sex|rape|rapist|dick|cock|spic|kys|kkk|penis|vagina)\M' $$;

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
  select t, done, d from attempts where day = p_day order by random() limit least(p_limit, 2000) $$;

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
