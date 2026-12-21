-- Daily Marble: economy update, part 2 of 2 (Dec 21 2026): the switch to the harder achievements.
-- Run it ONLY AFTER part 1 (migrations-2026-12-21-economy.sql) and AFTER the new game is live for everyone (COS on).
-- The game that is live today would still try to sell the 44 restored items, and the server would refuse.
-- Safe to run more than once: the hand-out and the switch happen only the first time; the price-list line runs every time.
--
-- What it does, all in one go (if anything fails, nothing changes):
--   1. Hands out, for every player, every achievement marble and trail they have ALREADY reached under today's goals
--      (from the stats the server keeps, and every past day's leaderboard), so nothing anyone has unlocked is lost.
--      The game also keeps its own one-time copy on each phone for the few stats the server never saw (dm-kept2).
--   2. Takes the 44 "achievements" that have been sold since Dec 14 back off sale: they are earned again, with hard goals.
--      Anyone who bought one keeps it.
--   3. Turns the new goals on: get_shop_today() now says ladder v2, and the game switches the next time it loads.
--      For 14 days locked cards say what changed, e.g. "Goal raised to 75 (was 10)".
--
-- If you ever run seed.sql again after this, run this file again too (seed.sql would put the 44 prices back).
-- To undo the switch (the goals go back to today's, nothing anyone owns is touched):
--   update public.econ_settings set v = '{"v": 1}' where k = 'ladder';
--   and put the prices back by running seed.sql (it has the old prices).

do $$
begin
  if to_regclass('public.econ_settings') is null then
    raise exception 'Run migrations-2026-12-21-economy.sql (part 1) first';
  end if;
  if coalesce((select (v->>'v')::int from public.econ_settings where k = 'ladder'), 1) < 2 then
    -- 1. everything already earned under today's goals becomes yours for good
    -- Red: Finish 3 races
    update public.profiles p set owned = array_append(p.owned, 'red') where not ('red' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 3;
    -- Soccer Ball: Race on 3 different days
    update public.profiles p set owned = array_append(p.owned, 'soccer') where not ('soccer' = any(p.owned)) and case when jsonb_typeof(p.stats->'days') = 'array' then jsonb_array_length(p.stats->'days') else 0 end >= 3;
    -- Blue: Finish 10 races
    update public.profiles p set owned = array_append(p.owned, 'blue') where not ('blue' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 10;
    -- Basketball: Keep a 5-day streak
    update public.profiles p set owned = array_append(p.owned, 'basket') where not ('basket' = any(p.owned)) and case when jsonb_typeof(p.stats->'bestStreak') = 'number' then (p.stats->>'bestStreak')::numeric else 0 end >= 5;
    -- Green: Finish 25 races
    update public.profiles p set owned = array_append(p.owned, 'green') where not ('green' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 25;
    -- Tennis Ball: Finish 50 races
    update public.profiles p set owned = array_append(p.owned, 'tennis') where not ('tennis' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 50;
    -- Golf Ball: Race on 14 different days
    update public.profiles p set owned = array_append(p.owned, 'golf') where not ('golf' = any(p.owned)) and case when jsonb_typeof(p.stats->'days') = 'array' then jsonb_array_length(p.stats->'days') else 0 end >= 14;
    -- Champion: Finish 1st on a day
    update public.profiles p set owned = array_append(p.owned, 'champion') where not ('champion' = any(p.owned)) and exists (select 1 from (select x.user_id, rank() over (partition by x.day order by x.best_t) rk from public.runs x where x.best_t is not null and x.day < public.today_ny()) r where r.user_id = p.id and r.rk <= 1);
    -- Black: Finish 100 races
    update public.profiles p set owned = array_append(p.owned, 'black') where not ('black' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 100;
    -- Oh Deer: Bump into 25 reindeer
    update public.profiles p set owned = array_append(p.owned, 'ohdeer') where not ('ohdeer' = any(p.owned)) and case when jsonb_typeof(p.stats->'deer') = 'number' then (p.stats->>'deer')::numeric else 0 end >= 25;
    -- Treasure Hunter: Find 100 hidden coins
    update public.profiles p set owned = array_append(p.owned, 'coins100') where not ('coins100' = any(p.owned)) and case when jsonb_typeof(p.stats->'coinsFound') = 'number' then (p.stats->>'coinsFound')::numeric else 0 end >= 100;
    -- Regular: Race on 30 different days
    update public.profiles p set owned = array_append(p.owned, 'days60') where not ('days60' = any(p.owned)) and case when jsonb_typeof(p.stats->'days') = 'array' then jsonb_array_length(p.stats->'days') else 0 end >= 30;
    -- Platinum: Finish 500 races
    update public.profiles p set owned = array_append(p.owned, 'plat500') where not ('plat500' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 500;
    -- Jet Contrail: Finish 15 races
    update public.profiles p set owned = array_append(p.owned, 't-jet') where not ('t-jet' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 15;
    -- Spark Trail: Keep a 3-day streak
    update public.profiles p set owned = array_append(p.owned, 't-spark') where not ('t-spark' = any(p.owned)) and case when jsonb_typeof(p.stats->'bestStreak') = 'number' then (p.stats->>'bestStreak')::numeric else 0 end >= 3;
    -- Sunset: Race on 10 different days
    update public.profiles p set owned = array_append(p.owned, 't-sunset') where not ('t-sunset' = any(p.owned)) and case when jsonb_typeof(p.stats->'days') = 'array' then jsonb_array_length(p.stats->'days') else 0 end >= 10;
    -- Winner’s Gold: Finish in the top 3 on a day
    update public.profiles p set owned = array_append(p.owned, 't-winner') where not ('t-winner' = any(p.owned)) and exists (select 1 from (select x.user_id, rank() over (partition by x.day order by x.best_t) rk from public.runs x where x.best_t is not null and x.day < public.today_ny()) r where r.user_id = p.id and r.rk <= 3);
    -- Century: Finish 100 races
    update public.profiles p set owned = array_append(p.owned, 't-100') where not ('t-100' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 100;
    -- Sleigh Ride: Bump into 50 reindeer
    update public.profiles p set owned = array_append(p.owned, 't-deer50') where not ('t-deer50' = any(p.owned)) and case when jsonb_typeof(p.stats->'deer') = 'number' then (p.stats->>'deer')::numeric else 0 end >= 50;
    -- Blaze: Keep a 10-day streak
    update public.profiles p set owned = array_append(p.owned, 'blaze') where not ('blaze' = any(p.owned)) and case when jsonb_typeof(p.stats->'bestStreak') = 'number' then (p.stats->>'bestStreak')::numeric else 0 end >= 10;
    -- Mirror Chrome: Beat your own best 25 times
    update public.profiles p set owned = array_append(p.owned, 'chrome') where not ('chrome' = any(p.owned)) and case when jsonb_typeof(p.stats->'pbs') = 'number' then (p.stats->>'pbs')::numeric else 0 end >= 25;
    -- Clean Line: Finish 20 races without touching grass
    update public.profiles p set owned = array_append(p.owned, 'cleanline') where not ('cleanline' = any(p.owned)) and case when jsonb_typeof(p.stats->'clean') = 'number' then (p.stats->>'clean')::numeric else 0 end >= 20;
    -- Skyline: Spend 6 seconds in the air in one race
    update public.profiles p set owned = array_append(p.owned, 'skyline') where not ('skyline' = any(p.owned)) and case when jsonb_typeof(p.stats->'air') = 'number' then (p.stats->>'air')::numeric else 0 end >= 6;
    -- Laurel: Finish top 10 on a day
    update public.profiles p set owned = array_append(p.owned, 'laurel') where not ('laurel' = any(p.owned)) and exists (select 1 from (select x.user_id, rank() over (partition by x.day order by x.best_t) rk from public.runs x where x.best_t is not null and x.day < public.today_ny()) r where r.user_id = p.id and r.rk <= 10);
    -- Coin Collector: Find 250 coins on the tracks
    update public.profiles p set owned = array_append(p.owned, 'purse') where not ('purse' = any(p.owned)) and case when jsonb_typeof(p.stats->'coinsFound') = 'number' then (p.stats->>'coinsFound')::numeric else 0 end >= 250;
    -- Titanium: Finish 250 races
    update public.profiles p set owned = array_append(p.owned, 'titan') where not ('titan' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 250;
    -- Pearl: Race on 60 different days
    update public.profiles p set owned = array_append(p.owned, 'pearl') where not ('pearl' = any(p.owned)) and case when jsonb_typeof(p.stats->'days') = 'array' then jsonb_array_length(p.stats->'days') else 0 end >= 60;
    -- Wildfire: Keep a 14-day streak
    update public.profiles p set owned = array_append(p.owned, 't-wildfire') where not ('t-wildfire' = any(p.owned)) and case when jsonb_typeof(p.stats->'bestStreak') = 'number' then (p.stats->>'bestStreak')::numeric else 0 end >= 14;
    -- Clean Air: Finish 50 races without touching grass
    update public.profiles p set owned = array_append(p.owned, 't-clean') where not ('t-clean' = any(p.owned)) and case when jsonb_typeof(p.stats->'clean') = 'number' then (p.stats->>'clean')::numeric else 0 end >= 50;
    -- Hall of Fame: Finish 300 races
    update public.profiles p set owned = array_append(p.owned, 't-300') where not ('t-300' = any(p.owned)) and case when jsonb_typeof(p.stats->'fin') = 'number' then (p.stats->>'fin')::numeric else 0 end >= 300;
    -- Treasure Map: Find all 10 coins on one track
    update public.profiles p set owned = array_append(p.owned, 'tmap') where not ('tmap' = any(p.owned)) and case when jsonb_typeof(p.stats->'allcoins') = 'number' then (p.stats->>'allcoins')::numeric else 0 end >= 1;
    -- Midas Touch: Find all 10 coins on 7 different tracks
    update public.profiles p set owned = array_append(p.owned, 'midas') where not ('midas' = any(p.owned)) and case when jsonb_typeof(p.stats->'allcoins') = 'number' then (p.stats->>'allcoins')::numeric else 0 end >= 7;
    -- Turbo: Hit 100 boost pads
    update public.profiles p set owned = array_append(p.owned, 'turbo') where not ('turbo' = any(p.owned)) and case when jsonb_typeof(p.stats->'boosts') = 'number' then (p.stats->>'boosts')::numeric else 0 end >= 100;
    -- Double Trouble: Chain 15 double boosts
    update public.profiles p set owned = array_append(p.owned, 'dbl') where not ('dbl' = any(p.owned)) and case when jsonb_typeof(p.stats->'dbl') = 'number' then (p.stats->>'dbl')::numeric else 0 end >= 15;
    -- Gift Goblin: Smash 8 presents in one race
    update public.profiles p set owned = array_append(p.owned, 'goblin') where not ('goblin' = any(p.owned)) and case when jsonb_typeof(p.stats->'giftsRun') = 'number' then (p.stats->>'giftsRun')::numeric else 0 end >= 8;
    -- Matador: Finish 5 reindeer-day races without touching a reindeer
    update public.profiles p set owned = array_append(p.owned, 'matador') where not ('matador' = any(p.owned)) and case when jsonb_typeof(p.stats->'dodge') = 'number' then (p.stats->>'dodge')::numeric else 0 end >= 5;
    -- Gift Grabber: Smash 50 presents
    update public.profiles p set owned = array_append(p.owned, 'gifts20') where not ('gifts20' = any(p.owned)) and case when jsonb_typeof(p.stats->'gifts') = 'number' then (p.stats->>'gifts')::numeric else 0 end >= 50;
    -- Sweet Tooth: Snap 40 candy cane posts
    update public.profiles p set owned = array_append(p.owned, 'canes15') where not ('canes15' = any(p.owned)) and case when jsonb_typeof(p.stats->'canes') = 'number' then (p.stats->>'canes')::numeric else 0 end >= 40;
    -- Antler King: Bump into 100 reindeer
    update public.profiles p set owned = array_append(p.owned, 'deer100') where not ('deer100' = any(p.owned)) and case when jsonb_typeof(p.stats->'deer') = 'number' then (p.stats->>'deer')::numeric else 0 end >= 100;
    -- Rocket: Get launched 100 times
    update public.profiles p set owned = array_append(p.owned, 'launch100') where not ('launch100' = any(p.owned)) and case when jsonb_typeof(p.stats->'launches') = 'number' then (p.stats->>'launches')::numeric else 0 end >= 100;
    -- Top Speed: Hit 150 km/h
    update public.profiles p set owned = array_append(p.owned, 'top140') where not ('top140' = any(p.owned)) and case when jsonb_typeof(p.stats->'top') = 'number' then (p.stats->>'top')::numeric else 0 end >= 150;
    -- Pathfinder: Use secret launch pads 10 times
    update public.profiles p set owned = array_append(p.owned, 'secret10') where not ('secret10' = any(p.owned)) and case when jsonb_typeof(p.stats->'secrets') = 'number' then (p.stats->>'secrets')::numeric else 0 end >= 10;
    -- Phantom: Beat a ghost you were chasing 25 times
    update public.profiles p set owned = array_append(p.owned, 'ghost25') where not ('ghost25' = any(p.owned)) and case when jsonb_typeof(p.stats->'ghosts') = 'number' then (p.stats->>'ghosts')::numeric else 0 end >= 25;
    -- Unstoppable: Keep a 30-day streak
    update public.profiles p set owned = array_append(p.owned, 'streak60') where not ('streak60' = any(p.owned)) and case when jsonb_typeof(p.stats->'bestStreak') = 'number' then (p.stats->>'bestStreak')::numeric else 0 end >= 30;
    -- Nitro: Hit 25 boost pads
    update public.profiles p set owned = array_append(p.owned, 't-nitro') where not ('t-nitro' = any(p.owned)) and case when jsonb_typeof(p.stats->'boosts') = 'number' then (p.stats->>'boosts')::numeric else 0 end >= 25;
    -- Treasure Trail: Find all 10 coins on 3 different tracks
    update public.profiles p set owned = array_append(p.owned, 't-treasure') where not ('t-treasure' = any(p.owned)) and case when jsonb_typeof(p.stats->'allcoins') = 'number' then (p.stats->>'allcoins')::numeric else 0 end >= 3;
    -- Wrapping Paper: Smash 5 presents in one race
    update public.profiles p set owned = array_append(p.owned, 't-wrap') where not ('t-wrap' = any(p.owned)) and case when jsonb_typeof(p.stats->'giftsRun') = 'number' then (p.stats->>'giftsRun')::numeric else 0 end >= 5;
    -- Red Cape: Finish 2 reindeer-day races without touching a reindeer
    update public.profiles p set owned = array_append(p.owned, 't-cape') where not ('t-cape' = any(p.owned)) and case when jsonb_typeof(p.stats->'dodge') = 'number' then (p.stats->>'dodge')::numeric else 0 end >= 2;
    -- Sonic Boom: Hit 140 km/h
    update public.profiles p set owned = array_append(p.owned, 't-top') where not ('t-top' = any(p.owned)) and case when jsonb_typeof(p.stats->'top') = 'number' then (p.stats->>'top')::numeric else 0 end >= 140;
    -- Secret Mist: Find and use a secret launch pad
    update public.profiles p set owned = array_append(p.owned, 't-mist') where not ('t-mist' = any(p.owned)) and case when jsonb_typeof(p.stats->'secrets') = 'number' then (p.stats->>'secrets')::numeric else 0 end >= 1;

    -- 3. switch on, dated today (the game shows "Goal raised" notes for 14 days from this date)
    update public.econ_settings set v = jsonb_build_object('v', 2, 'since', public.today_ny()::text), updated_at = now() where k = 'ladder';
  end if;
  -- 2. the 44 restored achievements can't be bought any more (they're earned in the game, like the others)
  update public.items set cost = null where id = any(public._econ_restored()) and cost is not null;
end $$;

-- check: should say {"v": 2, "since": "<today>"}
select v as ladder from public.econ_settings where k = 'ladder';
