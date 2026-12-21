-- Daily Marble: economy update, part 1 of 2 (Dec 21 2026). Approved by the owner on Dec 20.
-- Additive and safe to run more than once. Paste all of it into the Supabase SQL editor and press Run.
--
-- RUN ORDER (also in supabase/RUN-ORDER.md):
--   1. this file (any time; the game that is live today keeps working exactly as before)
--   2. deploy the two edge functions: supabase functions deploy checkout   and   supabase functions deploy stripe-webhook --no-verify-jwt
--   3. put the new game live (the cosmetics flag COS switched on for everyone)
--   4. then, and only then, part 2: migrations-2026-12-21-economy2-switch.sql (harder achievements; the 44 restored ones)
-- This file also contains the Daily Deal functions get_deal() and buy_deal() from the storefront's
-- migrations-2026-12-21-deals.sql, so that file isn't needed. If it was already run, this one replaces both.
--
-- What this part does:
--   A. econ_settings: one small table of switches and numbers you can change later without new code
--   B. coin packs: one price list (coin_packs). The $0.99 pack becomes $1.99 for 200 coins. Old game pages still sell
--      the $0.99 pack until they reload, and a $0.99 payment still gets its 100 coins.
--   C. first pack doubled: a player's first coin pack, any size, gets a matching bonus (capped at 1,200 coins), once per
--      player. The new webhook also stops the same card or email from collecting it on a second account.
--   D. mystery boxes: no duplicates until you own a whole tier, a Legendary guaranteed by the 40th open since your last
--      one, and 5 boxes for 1,000 coins (open_box5)
--   E. Daily Deal (one item 30% off, changes at midnight New York) and Box Spotlight (one box Legendary for 1,000 coins,
--      changes every 2 days): get_shop_today() says what's on offer; buy_deal() and buy_spotlight() charge exactly that
--   F. sync_stats keeps more stats on the server (all-coin tracks, boosts, double boosts, presents in one race, reindeer
--      dodges, streak freezes, finishes per season), so that progress isn't lost on a new phone
-- Nothing here changes an item's price, takes anything away from anyone, or changes an achievement.
-- Doesn't touch get_profile, get_lb, get_top_ghosts or my_podium (the name styles update owns those).

-- ---------- A. settings ----------
create table if not exists public.econ_settings(k text primary key, v jsonb not null, updated_at timestamptz not null default now());
alter table public.econ_settings enable row level security;
insert into public.econ_settings(k, v) values
  ('first_pack', '{"on": true, "cap": 1200}'),                                   -- bonus = the pack's coins, at most cap
  ('box', '{"nodup": true, "pity": 40, "epic_pity": 0, "five_n": 5, "five_price": 1000}'),   -- epic_pity 10 = Epic or better at least every 10th (off)
  ('deal', '{"on": true, "off": 0.3}'),                                          -- 30% off, rounded to 10 coins
  ('spotlight', '{"on": true, "price": 1000}'),                                  -- every 2 days, box Legendaries only
  ('ladder', '{"v": 1}')                                                         -- part 2 sets {"v": 2, "since": "<date>"}
on conflict (k) do nothing;
-- to change one later, e.g. turn the deal off:  update public.econ_settings set v = v || '{"on": false}' where k = 'deal';
create or replace function public._econ(p_k text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select v from econ_settings where k = p_k), '{}'::jsonb) $$;

-- the same small hash the game uses (FNV-1a, 32 bit), so the game in test mode picks the same deal and spotlight
create or replace function public._fnv(p text) returns bigint language plpgsql immutable set search_path = public as $$
declare h bigint := 2166136261; i int;
begin
  for i in 1 .. coalesce(length(p), 0) loop h := ((h # ascii(substr(p, i, 1))) * 16777619) & 4294967295; end loop;
  return h;
end $$;

-- ---------- B. coin packs ----------
create table if not exists public.coin_packs(id text primary key, coins int not null check (coins > 0), cents int not null check (cents >= 50),
  tag text, ord int not null default 0, active boolean not null default true,
  legacy_of text);   -- an old price for that pack: still honoured for checkouts opened before the change
alter table public.coin_packs enable row level security;
insert into public.coin_packs(id, coins, cents, tag, ord, active, legacy_of) values
  ('pack-1', 200, 199, null, 1, true, null),
  ('pack-2', 550, 499, '+10% bonus', 2, true, null),
  ('pack-3', 1200, 999, '+20% bonus', 3, true, null),
  ('pack-4', 2600, 1999, 'Best value', 4, true, null),
  ('pack-1-99', 100, 99, null, 0, false, 'pack-1')    -- the old $0.99 pack (old game pages, open checkouts)
on conflict (id) do nothing;

alter table public.purchases add column if not exists bonus integer not null default 0;   -- first-pack bonus coins (on top of coins)
alter table public.purchases add column if not exists keys text[];                       -- hashed card and email, to give the bonus once
create index if not exists purchases_user on public.purchases(user_id);
create index if not exists purchases_keys on public.purchases using gin(keys);

-- checkout asks this (as the player) for the price; the bonus here is only what the shop shows, grant_coins decides it
create or replace function public.pack_price(p_pack text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'coins', c.coins, 'cents', c.cents,
    'bonus', case when auth.uid() is not null and coalesce((_econ('first_pack')->>'on')::boolean, false)
                   and not exists (select 1 from purchases where user_id = auth.uid())
                  then least(c.coins, coalesce((_econ('first_pack')->>'cap')::int, 1200)) else 0 end)
  from coin_packs c where c.id = p_pack and c.active $$;

-- the one place coins are paid out for a pack (Stripe webhook only). The pack must match what was paid; a checkout opened
-- at an older price gets that price's coins. The first-pack bonus goes to a player with no earlier pack, once, and (when
-- the webhook sends them) never to a card or email that already paid on another account.
create or replace function public._grant_pack(p_user uuid, p_pack text, p_session text, p_amount int, p_keys text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pk coin_packs; fp jsonb := _econ('first_pack'); bonus int := 0; ks text[];
begin
  select * into pk from coin_packs where id = p_pack and cents <= p_amount;
  if not found then select * into pk from coin_packs where legacy_of = p_pack and cents <= p_amount order by cents desc limit 1; end if;
  if not found then raise exception 'Pack and payment do not match'; end if;
  ks := array(select k from unnest(coalesce(p_keys, '{}'::text[])) k where k ~ '^[a-z]:[0-9a-f]{64}$');
  insert into profiles(id) values (p_user) on conflict do nothing;
  perform 1 from profiles where id = p_user for update;                -- one payout at a time per player
  if exists (select 1 from purchases where stripe_session = p_session) then return jsonb_build_object('paid', false, 'repeat', true); end if;
  if coalesce((fp->>'on')::boolean, false)
     and not exists (select 1 from purchases where user_id = p_user)
     and not (cardinality(ks) > 0 and exists (select 1 from purchases where keys && ks)) then
    bonus := least(pk.coins, coalesce((fp->>'cap')::int, 1200));
  end if;
  insert into purchases(user_id, stripe_session, pack, coins, amount_cents, bonus, keys)
    values (p_user, p_session, p_pack, pk.coins, p_amount, bonus, nullif(ks, '{}'::text[]))
    on conflict (stripe_session) do nothing;
  if not found then return jsonb_build_object('paid', false, 'repeat', true); end if;
  update profiles set coins = coins + pk.coins + bonus where id = p_user;
  return jsonb_build_object('paid', true, 'coins', pk.coins, 'bonus', bonus);
end $$;

-- same name and arguments as before, so the webhook that is live today keeps working (now with the new prices and the bonus)
create or replace function public.grant_coins(p_user uuid, p_pack text, p_session text, p_amount int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _grant_pack(p_user, p_pack, p_session, p_amount, null);
end $$;
-- the new webhook calls this one: it adds the hashed card and email
create or replace function public.grant_coins2(p_user uuid, p_pack text, p_session text, p_amount int, p_keys text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return _grant_pack(p_user, p_pack, p_session, p_amount, p_keys);
end $$;

-- ---------- D. mystery boxes ----------
create index if not exists box_opens_user on public.box_opens(user_id, kind, id);
-- a log of deal, spotlight and 5-box buys, so you can see what sells:  select what, count(*), sum(price) from econ_log group by 1;
create table if not exists public.econ_log(id bigserial primary key, user_id uuid references public.profiles on delete set null,
  what text not null, item text, price int not null, day date not null default today_ny(), created_at timestamptz not null default now());
alter table public.econ_log enable row level security;

-- opens of this box since the player's last result in one of these tiers (all their opens if they never had one)
create or replace function public._box_since(u uuid, p_kind text, p_tiers text[]) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from box_opens b
  where b.user_id = u and b.kind = p_kind
    and b.id > coalesce((select max(b2.id) from box_opens b2 join items i on i.id = b2.item
                         where b2.user_id = u and b2.kind = p_kind and i.myst = any(p_tiers)), 0) $$;

-- one roll: the shown odds (Common 55%, Rare 30%, Epic 12%, Legendary 3%), then the guarantee, then inside the tier the
-- things you don't own yet come first (so a duplicate only happens once you own that whole tier)
create or replace function public._box_pick(u uuid, p_kind text, p_owned text[]) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare cfg jsonb := _econ('box'); pity int := coalesce((cfg->>'pity')::int, 0); epity int := coalesce((cfg->>'epic_pity')::int, 0);
  nodup boolean := coalesce((cfg->>'nodup')::boolean, false); roll float := random(); tier text; pick text; forced boolean := false;
begin
  tier := case when roll < 0.03 then 'Legendary' when roll < 0.15 then 'Epic' when roll < 0.45 then 'Rare' else 'Common' end;
  if pity > 0 and tier <> 'Legendary' and _box_since(u, p_kind, array['Legendary']) >= pity - 1 then tier := 'Legendary'; forced := true;
  elsif epity > 0 and tier not in ('Epic', 'Legendary') and _box_since(u, p_kind, array['Epic', 'Legendary']) >= epity - 1 then
    tier := case when random() < 0.2 then 'Legendary' else 'Epic' end; forced := true;
  end if;
  select id into pick from items where kind = p_kind and myst = tier
    order by case when nodup and id = any(coalesce(p_owned, '{}'::text[])) then 1 else 0 end, random() limit 1;
  if pick is null then raise exception 'That box is empty'; end if;
  return jsonb_build_object('item', pick, 'tier', tier, 'forced', forced, 'dup', pick = any(coalesce(p_owned, '{}'::text[])));
end $$;

-- same name, arguments and answer as before (old game pages keep working); now with no duplicates and the guarantee
create or replace function public.open_box(p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); me profiles; r jsonb; pick text; dup boolean;
begin
  if p_kind not in ('m', 't') then raise exception 'Unknown box'; end if;
  select * into me from profiles where id = u for update;
  if me.coins < 250 then raise exception 'Not enough coins'; end if;
  r := _box_pick(u, p_kind, me.owned); pick := r->>'item'; dup := (r->>'dup')::boolean;
  update profiles set coins = coins - 250, owned = case when dup then owned else array_append(owned, pick) end where id = u;
  insert into box_opens(user_id, kind, item, dup) values (u, p_kind, pick, dup);
  return _wallet(u) || jsonb_build_object('item', pick, 'dup', dup, 'since', _box_since(u, p_kind, array['Legendary']));
end $$;

-- five boxes for 1,000 coins (one free): each roll knows about the ones before it, so no duplicates inside the five either
create or replace function public.open_box5(p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); me profiles; cfg jsonb := _econ('box'); n int := coalesce((cfg->>'five_n')::int, 5); price int := coalesce((cfg->>'five_price')::int, 0);
  cur text[]; picks text[] := '{}'; dups boolean[] := '{}'; r jsonb; pick text; dup boolean; i int;
begin
  if p_kind not in ('m', 't') then raise exception 'Unknown box'; end if;
  if n < 2 or n > 10 or price < 1 then raise exception 'That bundle isn''t on sale right now'; end if;
  select * into me from profiles where id = u for update;
  if me.coins < price then raise exception 'Not enough coins'; end if;
  cur := me.owned;
  for i in 1 .. n loop
    r := _box_pick(u, p_kind, cur); pick := r->>'item'; dup := (r->>'dup')::boolean;
    if not dup then cur := array_append(cur, pick); end if;
    insert into box_opens(user_id, kind, item, dup) values (u, p_kind, pick, dup);
    picks := picks || pick; dups := dups || dup;
  end loop;
  update profiles set coins = coins - price, owned = cur where id = u;
  insert into econ_log(user_id, what, item, price) values (u, 'box5-' || p_kind, null, price);
  return _wallet(u) || jsonb_build_object('items', to_jsonb(picks), 'dups', to_jsonb(dups), 'item', picks[1], 'dup', dups[1],
                                          'since', _box_since(u, p_kind, array['Legendary']));
end $$;

-- ---------- E. Daily Deal and Box Spotlight ----------
-- the 44 items that were sold since Dec 14 and are earned again from part 2 on: never a deal, even before the switch
create or replace function public._econ_restored() returns text[] language sql immutable set search_path = public as $$
  select array['podium','runnerup','bronze75','silver150','gold300','veteran','days100','marathon','t-days30','pb25','t-pb25','pb50','t-clean25','t-50','pristine','clean50','air4','t-air4','air6','streak14','t-streak14','t-hoof','deer50','plow','snow50','t-gifts','t-canes','t-coins','t-coins100','coins250','rune','skate','ice60','t-launch','t-km','km250','t-ghosts','boxes10','t-boxes','owned40','t-snowfall','snowball','reindeer','pumpkinp']::text[] $$;
-- day number since Jan 1 2026 (New York): the deal takes turns through the list once a day, the spotlight every 2 days
create or replace function public._shop_dn() returns int language sql stable set search_path = public as $$
  select (today_ny() - date '2026-01-01')::int $$;

-- today's deal: one item you can buy (never seasonal, box-only, earn-only, premium 800+, Custom Paint or Pixel Studio), 30% off
-- rounded to 10 coins (100 -> 70, 200 -> 140, 300 -> 210, 500 -> 350). Every item has its day before any repeats.
create or replace function public._deal_today() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := _econ('deal'); off numeric := coalesce((cfg->>'off')::numeric, 0.3); n int; it record;
begin
  if not coalesce((cfg->>'on')::boolean, false) or off <= 0 or off >= 1 then return null; end if;
  select count(*) into n from items where (kind in ('m', 't') or (kind = 'f' and id like 'nf-%')) and cost is not null and cost > 0 and cost < 800 and myst is null and season is null and id not in ('paint', 'pixel') and id <> all(_econ_restored());
  if n = 0 then return null; end if;
  select id, cost into it from items where (kind in ('m', 't') or (kind = 'f' and id like 'nf-%')) and cost is not null and cost > 0 and cost < 800 and myst is null and season is null and id not in ('paint', 'pixel') and id <> all(_econ_restored())
    order by _fnv('deal|' || id), id offset (((_shop_dn() % n) + n) % n) limit 1;
  return jsonb_build_object('item', it.id, 'cost', it.cost, 'price', greatest(10, (round(it.cost * (1 - off) / 10.0) * 10)::int));
end $$;

-- the spotlight: one box-only Legendary (marble or contrail) you can buy outright, for 2 days, everyone the same.
-- until = the day it changes (at midnight New York).
create or replace function public._spot_today() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := _econ('spotlight'); price int := coalesce((cfg->>'price')::int, 1000); n int; w int := _shop_dn() / 2; pick text;
begin
  if not coalesce((cfg->>'on')::boolean, false) or price < 1 then return null; end if;
  select count(*) into n from items where myst = 'Legendary' and kind in ('m', 't');
  if n = 0 then return null; end if;
  select id into pick from items where myst = 'Legendary' and kind in ('m', 't') order by _fnv('spot|' || id), id offset (((w % n) + n) % n) limit 1;
  return jsonb_build_object('item', pick, 'price', price, 'until', (date '2026-01-01' + 2 * (w + 1))::text);
end $$;

-- one read for the shop: what's on offer today and what this player qualifies for. A null offer is switched off.
create or replace function public.get_shop_today() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); box jsonb := _econ('box'); fp jsonb := _econ('first_pack'); res jsonb;
begin
  res := jsonb_build_object(
    'day', today_ny()::text,
    'deal', _deal_today(),
    'spotlight', _spot_today(),
    'box5', case when coalesce((box->>'five_price')::int, 0) > 0 then jsonb_build_object('n', coalesce((box->>'five_n')::int, 5), 'price', (box->>'five_price')::int) end,
    'box', jsonb_build_object('nodup', coalesce((box->>'nodup')::boolean, false), 'pity', coalesce((box->>'pity')::int, 0),
             'since', case when u is null then '{}'::jsonb else jsonb_build_object('m', _box_since(u, 'm', array['Legendary']), 't', _box_since(u, 't', array['Legendary'])) end),
    'packs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'coins', coins, 'cents', cents, 'tag', tag) order by ord), '[]'::jsonb) from coin_packs where active),
    'ladder', _econ('ladder'));
  if u is not null and coalesce((fp->>'on')::boolean, false) and not exists (select 1 from purchases where user_id = u) then
    res := res || jsonb_build_object('first_pack', jsonb_build_object('cap', coalesce((fp->>'cap')::int, 1200)));
  end if;
  return res;
end $$;

-- the storefront's first version of the deal read (it falls back to this when get_shop_today is missing): same pick
create or replace function public.get_deal() returns jsonb language sql stable security definer set search_path = public as $$
  select case when d is null then 'null'::jsonb else jsonb_build_object('day', today_ny()::text, 'item', d->>'item', 'cost', (d->>'cost')::int, 'deal', (d->>'price')::int) end
  from (select _deal_today() as d) x $$;

-- buy today's deal at the deal price. If the deal has just changed (midnight), nothing is charged and the game says so.
create or replace function public.buy_deal(p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); d jsonb := _deal_today(); me profiles; price int;
begin
  if d is null or (d->>'item') is distinct from p_item then raise exception 'That deal has ended. Have a look at today''s deal.'; end if;
  price := (d->>'price')::int;
  select * into me from profiles where id = u for update;
  if p_item = any(me.owned) then return _wallet(u); end if;
  if me.coins < price then raise exception 'Not enough coins'; end if;
  update profiles set coins = coins - price, owned = array_append(owned, p_item) where id = u;
  insert into econ_log(user_id, what, item, price) values (u, 'deal', p_item, price);
  return _wallet(u) || jsonb_build_object('price', price);
end $$;

-- buy the spotlight item outright (only while it's in the spotlight)
create or replace function public.buy_spotlight(p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); s jsonb := _spot_today(); me profiles; price int;
begin
  if s is null or (s->>'item') is distinct from p_item then raise exception 'The spotlight has moved on. Have a look at today''s.'; end if;
  price := (s->>'price')::int;
  select * into me from profiles where id = u for update;
  if p_item = any(me.owned) then return _wallet(u); end if;
  if me.coins < price then raise exception 'Not enough coins'; end if;
  update profiles set coins = coins - price, owned = array_append(owned, p_item) where id = u;
  insert into econ_log(user_id, what, item, price) values (u, 'spotlight', p_item, price);
  return _wallet(u) || jsonb_build_object('price', price);
end $$;

-- ---------- F. more stats kept on the server ----------
-- same rules as before (stats only go up, each capped), plus the device-only ones, finishes per season (sfin_xmas, ...)
-- and the streak freeze days
create or replace function public.sync_stats(p_stats jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _me(); cur jsonb; k text; v jsonb; cap numeric;
  caps jsonb := '{"fin":100000,"pbs":100000,"clean":100000,"air":30,"deer":100000,"snowmen":100000,"gifts":100000,"canes":100000,"coinsFound":100000,"secrets":100000,"ice":1000000,"launches":1000000,"km":100000,"top":200,"ghosts":100000,"boxes":100000,"bestStreak":5000,
                  "allcoins":10000,"boosts":1000000,"dbl":100000,"giftsRun":1000,"dodge":100000,"frzEarned":1000}';
begin
  select stats into cur from profiles where id = u;
  cur := coalesce(cur, '{}'::jsonb);
  for k, v in select * from jsonb_each(coalesce(p_stats, '{}'::jsonb)) loop
    cap := case when caps ? k then (caps->>k)::numeric when k ~ '^sfin_[a-z]{1,12}$' then 10000 end;
    if cap is not null and jsonb_typeof(v) = 'number' then
      cur := jsonb_set(cur, array[k], to_jsonb(least(cap, greatest(case when jsonb_typeof(cur->k) = 'number' then (cur->>k)::numeric else 0 end, (v)::text::numeric)))); end if;
    if k in ('days', 'played', 'frozen') and jsonb_typeof(v) = 'array' and jsonb_array_length(v) <= 5000 then
      cur := jsonb_set(cur, array[k], (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (select jsonb_array_elements(case when jsonb_typeof(cur->k) = 'array' then cur->k else '[]'::jsonb end) x union select jsonb_array_elements(v)) t)); end if;
  end loop;
  update profiles set stats = cur where id = u;
end $$;

-- ---------- who can call what ----------
-- Supabase lets everyone call a new function unless told otherwise, so: players get only the shop functions, the
-- webhook (service key) gets the payouts, and the helpers are for the functions above only.
revoke all on function public._econ(text), public._fnv(text), public._econ_restored(), public.get_deal(), public._grant_pack(uuid,text,text,int,text[]), public.grant_coins2(uuid,text,text,int,text[]),
  public._box_since(uuid,text,text[]), public._box_pick(uuid,text,text[]), public._shop_dn(), public._deal_today(), public._spot_today(),
  public.pack_price(text), public.get_shop_today(), public.buy_deal(text), public.buy_spotlight(text), public.open_box5(text) from public, anon, authenticated;
grant execute on function public.get_shop_today(), public.get_deal(), public.pack_price(text), public.buy_deal(text), public.buy_spotlight(text), public.open_box5(text),
  public.open_box(text), public.sync_stats(jsonb) to authenticated;
revoke execute on function public.grant_coins(uuid,text,text,int) from public, anon, authenticated;
grant execute on function public.grant_coins(uuid,text,text,int), public.grant_coins2(uuid,text,text,int,text[]) to service_role;
