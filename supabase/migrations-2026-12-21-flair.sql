-- Daily Marble: name styles and winner marks (Dec 21 2026 cosmetics update).
-- Additive and safe to run more than once. Run it in the Supabase SQL editor (paste all, Run) BEFORE switching
-- the cosmetics flag (COS in game/index.html) on for everyone. Until then the game keeps a player's pick on their device.
--
-- What it does:
--   1. profiles.flair: the name style and winner mark a player picked: {"s":"nf-holo","b":"nb-flower"} for the whole name,
--      or one style per letter: {"s":["nf-rose","","nf-holo","nf-holo"],"b":null} ('' = plain letter)
--   2. adds the name styles and winner marks to the price list (items, kind 'f'), so buy_item sells the
--      coin styles exactly like marbles. Challenge colours and every winner mark have no price: they can't be bought.
--   3. _wins(user): how many days a player finished 1st (days with 5+ finishers, never today), and my_podium()
--   4. set_flair(p_style, p_badge): pick styles (one, or one per letter) and a winner mark. Bought styles must be owned; a winner mark needs
--      enough wins (see _mark_wins). Challenge colours are checked by the game, the same way achievement marbles are.
--   5. get_profile also returns flair, wins, winrow (best run of wins in a row) and podiums
--   6. get_lb and get_top_ghosts also return each player's flair, so everyone sees everyone's style
-- Old game pages keep working: submit_run is unchanged, and the extra column in get_lb/get_top_ghosts is ignored by them.

alter table public.profiles add column if not exists flair jsonb;

-- name styles (nf-) and winner marks (nb-). cost null = can't be bought (earned in the game).
insert into public.items(id,kind,cost,myst,season) values
('nf-rose','f',null,null,null),
('nf-lilac','f',null,null,null),
('nf-sky','f',null,null,null),
('nf-sunshine','f',null,null,null),
('nf-coral','f',null,null,null),
('nf-violet','f',null,null,null),
('nf-gold','f',null,null,null),
('nf-sunset','f',300,null,null),
('nf-candy','f',300,null,null),
('nf-ocean','f',300,null,null),
('nf-ember','f',300,null,null),
('nf-chrome','f',300,null,null),
('nf-holo','f',800,null,null),
('nf-rainbow','f',800,null,null),
('nf-aurora','f',800,null,null),
('nf-starlight','f',800,null,null),
('nb-flower','f',null,null,null),
('nb-heart','f',null,null,null),
('nb-star','f',null,null,null),
('nb-butterfly','f',null,null,null),
('nb-rainbow','f',null,null,null),
('nb-bolt','f',null,null,null),
('nb-snow','f',null,null,null),
('nb-blossom','f',null,null,null),
('nb-gem','f',null,null,null),
('nb-moon','f',null,null,null),
('nb-flag','f',null,null,null),
('nb-royal','f',null,null,null)
on conflict (id) do update set kind=excluded.kind, cost=excluded.cost, myst=excluded.myst, season=excluded.season;

-- days a player won: their best time was the day's fastest, on a day with at least 5 finishers (a quiet morning
-- doesn't hand out crowns). Today never counts until it's over.
create or replace function public._win_min() returns int language sql immutable as $$ select 5 $$;   -- the 5; WIN_MIN in the game
create or replace function public._wins(u uuid) returns int language sql stable security definer set search_path = public as $$
  with d as (select day, min(best_t) as t from runs where best_t is not null and day < today_ny() group by day having count(*) >= _win_min())
  select count(*)::int from runs r join d on d.day = r.day and r.best_t = d.t where r.user_id = u $$;

-- lifetime wins, podium days and best run of wins in a row for the signed-in player (same 5-finisher rule).
-- The economy plan's sketch; the game reads only wins today (podiums and winrow are there for later goals).
create or replace function public.my_podium() returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select day from runs where best_t is not null and day < today_ny() group by day having count(*) >= _win_min()),
  r as (select x.user_id, x.day, rank() over (partition by x.day order by x.best_t) rk from runs x join d using (day) where x.best_t is not null),
  me as (select day, rk from r where user_id = auth.uid()),
  w as (select day, day - (row_number() over (order by day))::int as grp from me where rk = 1)
  select jsonb_build_object('wins', (select count(*) from me where rk = 1),
                            'podiums', (select count(*) from me where rk <= 3),
                            'winrow', coalesce((select max(n) from (select count(*) n from w group by grp) z), 0)) $$;

-- wins needed for each winner mark (null = not a winner mark). Keep in step with NBS in game/index.html.
-- A mark for wins in a row would check my_podium()->'winrow' here, with earn type 'winrow' in the game.
create or replace function public._mark_wins(p text) returns int language sql immutable set search_path = public as $$
  select case p
    when 'nb-flower' then 1 when 'nb-heart' then 1 when 'nb-star' then 1
    when 'nb-butterfly' then 3 when 'nb-rainbow' then 3 when 'nb-bolt' then 3 when 'nb-snow' then 3
    when 'nb-blossom' then 5 when 'nb-gem' then 5 when 'nb-moon' then 5 when 'nb-flag' then 5
    when 'nb-royal' then 10 end $$;

-- p_style: one style id for the whole name, or a list with one id per letter ('' or null = plain, at most 16).
-- Every style used must be one you can use. (An earlier draft took text; it is dropped here so only this one exists.)
drop function if exists public.set_flair(text, text);
create or replace function public.set_flair(p_style jsonb, p_badge text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); me profiles; it items; need int; f jsonb; st jsonb; sid text;
begin
  p_badge := nullif(btrim(coalesce(p_badge, '')), '');
  select * into me from profiles where id = u;
  if p_style is null or jsonb_typeof(p_style) = 'null' then st := null;
  elsif jsonb_typeof(p_style) = 'string' then st := case when btrim(p_style #>> '{}') = '' then null else to_jsonb(btrim(p_style #>> '{}')) end;
  elsif jsonb_typeof(p_style) = 'array' then
    if jsonb_array_length(p_style) > 16 then raise exception 'A name has at most 16 letters'; end if;
    if exists (select 1 from jsonb_array_elements(p_style) e where jsonb_typeof(e) not in ('string', 'null')) then raise exception 'Unknown name style'; end if;
    st := (select jsonb_agg(coalesce(btrim(e #>> '{}'), '') order by k) from jsonb_array_elements(p_style) with ordinality t(e, k));
    if not exists (select 1 from jsonb_array_elements_text(st) x where x <> '') then st := null; end if;
  else raise exception 'Unknown name style';
  end if;
  for sid in select distinct x from (
      select st #>> '{}' as x where jsonb_typeof(st) = 'string'
      union all select jsonb_array_elements_text(st) where jsonb_typeof(st) = 'array') z
    where x is not null and x <> '' loop
    select * into it from items where items.id = sid and kind = 'f' and items.id like 'nf-%';
    if not found then raise exception 'Unknown name style'; end if;
    if it.cost is not null and not (sid = any(me.owned)) then raise exception 'You don''t own that name style yet'; end if;
    -- Winner's Gold: only for players who have won a day
    if sid = 'nf-gold' and _wins(u) < 1 then raise exception 'Win a day to use Winner''s Gold'; end if;
  end loop;
  if p_badge is not null then
    select * into it from items where id = p_badge and kind = 'f' and id like 'nb-%';
    if not found then raise exception 'Unknown winner mark'; end if;
    -- a mark with a price would need buying; today every mark is earned by winning days
    if it.cost is not null then
      if not (p_badge = any(me.owned)) then raise exception 'You don''t own that winner mark yet'; end if;
    else
      need := _mark_wins(p_badge);
      if need is null then raise exception 'Unknown winner mark'; end if;
      if _wins(u) < need then raise exception '%', case when need = 1 then 'Win a day to use that mark' else 'Win ' || need || ' days to use that mark' end; end if;
    end if;
  end if;
  f := case when st is null and p_badge is null then null
            else jsonb_strip_nulls(jsonb_build_object('s', st, 'b', p_badge)) end;
  update profiles set flair = f where id = u;
  return f;
end $$;

-- same as before, plus flair and wins
create or replace function public.get_profile() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); r profiles; pod jsonb;
begin
  select * into r from profiles where id = u;
  pod := my_podium();
  return jsonb_build_object('coins', r.coins, 'owned', to_jsonb(r.owned), 'stats', r.stats, 'pixels', r.pixels, 'name', r.name,
    'flair', r.flair, 'wins', coalesce((pod->>'wins')::int, 0), 'winrow', coalesce((pod->>'winrow')::int, 0), 'podiums', coalesce((pod->>'podiums')::int, 0));
end $$;

-- leaderboard reads gain a flair column (a new return column means drop and create; grants are put back below).
-- get_lb sends each player's flair once, on their latest day, to keep the 20-second refresh small.
drop function if exists public.get_lb(int);
create function public.get_lb(p_days int default 14) returns table(user_id uuid, name text, day date, best_t real, attempts int, skin text, trail text, flair jsonb)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.name, r.day, r.best_t, r.attempts, r.skin, r.trail,
    case when row_number() over (partition by r.user_id order by r.day desc) = 1 then p.flair end
  from runs r join profiles p on p.id = r.user_id
  where r.best_t is not null and r.day >= today_ny() - least(greatest(p_days,0),30)
  order by r.day, r.best_t limit 5000 $$;

drop function if exists public.get_top_ghosts(date, int);
create function public.get_top_ghosts(p_day date, p_limit int default 100) returns table(user_id uuid, name text, best_t real, skin text, trail text, ghost jsonb, flair jsonb)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.name, r.best_t, r.skin, r.trail, r.ghost, p.flair from runs r join profiles p on p.id = r.user_id
  where r.day = p_day and r.best_t is not null and r.ghost is not null order by r.best_t limit least(p_limit, 300) $$;

-- who can call what (same rules as schema.sql)
revoke all on function public.get_lb(int), public.get_top_ghosts(date,int), public.set_flair(jsonb,text), public._wins(uuid), public._mark_wins(text), public._win_min(), public.my_podium() from public, anon;
grant execute on function public.get_lb(int), public.get_top_ghosts(date,int), public.set_flair(jsonb,text), public.my_podium() to authenticated;
grant execute on function public.get_top_ghosts(date,int) to service_role;
revoke execute on function public._wins(uuid), public._mark_wins(text), public._win_min() from authenticated;
