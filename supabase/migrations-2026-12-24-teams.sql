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

-- the check: both should say true
select (select count(*) from pg_catalog.pg_proc where pronamespace = 'public'::regnamespace and proname in ('_team_on', '_team_points', 'get_teams', 'join_team', 'get_board') and proconfig = array['search_path=""']) = 5
    and not has_function_privilege('anon', 'public.join_team(text)', 'execute') and not has_function_privilege('authenticated', 'public._team_points(date, date)', 'execute') as color_teams_ready,
  position('team_log' in pg_get_functiondef('public.restore_save_code(text)'::regprocedure)) > 0 as save_codes_ready;
