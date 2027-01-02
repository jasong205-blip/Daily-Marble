-- Daily Marble, Dec 31 2026: the weekly championship. Safe to run twice, only adds. The game that is live today keeps working with it.
-- Monday to Sunday, New York time. The fastest time of a day gets 100 points, every second behind it costs 2, and every finish is worth at least 10. The best five days of the week count, so nobody has to play every day.
-- Points come from your own time and the fastest time of the day, from nothing else: how many people race, and who finishes around you, changes nothing. So more accounts never bring more points.
-- Everything is worked out from the results themselves (public.runs: only runs that passed the checks are in there, however fast and whatever way they took).
-- Stored is one thing only: who won a week, half a day after it ended, so that a crown never changes hands later. No time, coin or item is touched, and nothing here makes anybody faster.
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

-- the check: two times true, and the Monday on which the first championship week starts
select (select count(*) from pg_catalog.pg_proc where pronamespace = 'public'::regnamespace and proname in ('_week_first', '_week_points', '_week_table', '_week_decide', 'get_week') and proconfig = array['search_path=""']) = 5
    and not has_function_privilege('anon', 'public.get_week(date)', 'execute') and not has_function_privilege('authenticated', 'public._week_decide()', 'execute') as championship_ready,
  position('week_winners' in pg_get_functiondef('public.restore_save_code(text)'::regprocedure)) > 0 as save_codes_ready, public._week_first() as first_week_starts;
