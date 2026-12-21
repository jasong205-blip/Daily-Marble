-- Daily Marble: Deal of the day (storefront update). Additive: two new functions, nothing else changes. Safe to run twice.
--
-- One bought item a day is 30% off (rounded to 10 coins: 100 -> 70, 200 -> 140, 300 -> 210, 500 -> 350), the same item for
-- everyone, changing at midnight New York time. Items take turns in a fixed shuffled order, so an item only comes back after
-- every other one has had its day. Never seasonal, mystery-box, earn-only or premium (800+) items.
--
-- buy_item() keeps charging the full price from the items table, so the discount lives in its own function, buy_deal(),
-- which only sells today's deal item at today's deal price. The game shows a deal only after get_deal() answers, so before
-- this file is run there is simply no deal, and nothing breaks.

create or replace function public.get_deal() returns jsonb language sql stable security definer set search_path = public as $$
  with pool as (
    select id, cost,
           row_number() over (order by md5('deal|' || id)) - 1 as k,
           count(*) over () as n
    from items
    where cost is not null and cost < 800 and myst is null and season is null
      and kind in ('m', 't') and id not in ('paint', 'pixel'))
  select coalesce(
    (select jsonb_build_object('day', today_ny(), 'item', id, 'cost', cost, 'deal', (round(cost * 0.7 / 10.0) * 10)::int)
     from pool where k = mod(today_ny() - date '2026-01-01', n)),
    'null'::jsonb) $$;

create or replace function public.buy_deal(p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); d jsonb := public.get_deal(); me profiles; c int;
begin
  if (d ->> 'item') is distinct from p_item then raise exception 'That deal has ended'; end if;
  c := (d ->> 'deal')::int;
  select * into me from profiles where id = u for update;
  if p_item = any(me.owned) then return _wallet(u); end if;
  if me.coins < c then raise exception 'Not enough coins'; end if;
  update profiles set coins = coins - c, owned = array_append(owned, p_item) where id = u;
  return _wallet(u);
end $$;

revoke all on function public.get_deal(), public.buy_deal(text) from public, anon;
grant execute on function public.get_deal(), public.buy_deal(text) to authenticated;

-- Check it (in the SQL editor): today's deal, and the next 10 days' turns
--   select public.get_deal();
--   with pool as (select id, cost, row_number() over (order by md5('deal|' || id)) - 1 as k, count(*) over () as n from items
--     where cost is not null and cost < 800 and myst is null and season is null and kind in ('m','t') and id not in ('paint','pixel'))
--   select d::date as day, id, cost, (round(cost * 0.7 / 10.0) * 10)::int as deal
--   from generate_series(today_ny(), today_ny() + 9, interval '1 day') d join pool on k = mod(d::date - date '2026-01-01', n) order by d;
