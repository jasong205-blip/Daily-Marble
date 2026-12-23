-- Daily Marble, Dec 23 2026: a leaderboard that keeps working with many players. Safe to run twice. Only adds.
-- Before: every open game re-downloaded all 14 days of results every 20 seconds, and past about 1,000 results the newest day would
-- have been cut off. Now the game asks once for the boards, then only for what changed since.
-- The game that is live today keeps using get_lb, so this can run any time before the release that uses it.
create index if not exists runs_updated on public.runs(updated_at) where best_t is not null;

-- p_since null: every day of the last 14: the best 300 of today, the best 50 of earlier days, and always you and your league friends.
-- p_since set:  only results that changed after that moment.
-- Returned as one value, so no row limit can cut it. runs: [player, day, time, tries, marble, contrail]; who: player -> [name, name style];
-- days: day -> [how many finished, your place that day]; at: pass it back as p_since next time.
create or replace function public.get_board(p_since timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); t0 date := today_ny(); r jsonb;
begin
  if u is null then raise exception 'Sign in first'; end if;
  with mates as (select distinct b.user_id from league_members a join league_members b on b.league_id = a.league_id where a.user_id = u),
  allr as (select x.user_id, x.day, x.best_t, x.attempts, x.skin, x.trail, x.updated_at,
             rank() over (partition by x.day order by x.best_t) as rk, count(*) over (partition by x.day) as n
           from runs x where x.best_t is not null and x.day >= t0 - (case when p_since is null then 14 else 0 end) and x.day <= t0),
  pick as (select * from allr where case when p_since is null
             then rk <= (case when day = t0 then 300 else 50 end) or user_id = u or user_id in (select user_id from mates)
             else updated_at > p_since - interval '5 seconds' end
           order by day desc, best_t limit 2000)
  select jsonb_build_object('at', now(), 'full', p_since is null,
    'runs', coalesce((select jsonb_agg(jsonb_build_array(user_id, day, round(best_t::numeric, 3), attempts, skin, trail) order by day, best_t) from pick), '[]'::jsonb),
    'who', coalesce((select jsonb_object_agg(p.id, jsonb_build_array(p.name, p.flair)) from profiles p where p.id in (select user_id from pick)), '{}'::jsonb),
    'days', coalesce((select jsonb_object_agg(d.day, jsonb_build_array(d.n, (select a.rk from allr a where a.day = d.day and a.user_id = u limit 1))) from (select distinct day, n from allr) d), '{}'::jsonb)) into r;
  return r;
end $$;
revoke all on function public.get_board(timestamptz) from public, anon;
grant execute on function public.get_board(timestamptz) to authenticated;
select 'get_board ready' as result, jsonb_typeof(to_jsonb(pg_get_functiondef('public.get_board(timestamptz)'::regprocedure))) = 'string' as should_be_true;
