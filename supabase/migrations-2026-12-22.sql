-- Daily Marble, Dec 22: everything to run before the next release. Safe to run twice.
-- Dec 21 cosmetics wave (swarm2 "trails"): 12 animated contrails and 4 gem marbles, previewed in the game with ?cos=1.
-- Additive and safe to run more than once: it only adds rows to the price list and never changes an existing one.
-- Run it before COS is switched on for everyone, so the shop can sell these and the leaderboard can show them.
--   cost = coins for items you buy; cost null (and myst null) = earned in the game, which submit_run accepts as anyone's skin/trail.
insert into public.items(id,kind,cost,myst,season) values
-- gem marbles: two to buy
('blackopal','m',500,null,null),
('borealis','m',300,null,null),
-- gem marbles: two to earn (Moonstone: 28-day streak; Black Pearl: 100 races without touching grass)
('moonstone','m',null,null,null),
('blackpearl','m',null,null,null),
-- animated contrails: six to buy
('t-rosegold','t',500,null,null),
('t-holo','t',300,null,null),
('t-koi','t',300,null,null),
('t-lantern','t',300,null,null),
('t-sparkler','t',200,null,null),
('t-ink','t',200,null,null),
-- animated contrails: six to earn (60 days raced, 50 ghosts beaten, 300 launches, 750 km, 150 personal bests, 450 coins found)
('t-sakura','t',null,null,null),
('t-hoarfrost','t',null,null,null),
('t-mach','t',null,null,null),
('t-warp','t',null,null,null),
('t-peacock','t',null,null,null),
('t-fireflies','t',null,null,null)
on conflict (id) do nothing;

-- Keep a player's name style and winner mark when they restore their account with a save code (safe to run twice).
do $$ declare d text := pg_get_functiondef('public.restore_save_code(text)'::regprocedure); begin
  if position('flair = coalesce' in d) > 0 then return; end if;
  if position('pixels = coalesce(o.pixels, p.pixels),' in d) = 0 then raise exception 'restore_save_code: expected text not found, nothing changed'; end if;
  execute replace(d, 'pixels = coalesce(o.pixels, p.pixels),', 'pixels = coalesce(o.pixels, p.pixels), flair = coalesce(o.flair, p.flair),');
end $$;
select (select count(*) from public.items where id in ('blackopal','borealis','moonstone','blackpearl','t-rosegold','t-holo','t-koi','t-lantern','t-sparkler','t-ink','t-sakura','t-hoarfrost','t-mach','t-warp','t-peacock','t-fireflies')) as new_items_should_be_16,
       position('flair = coalesce' in pg_get_functiondef('public.restore_save_code(text)'::regprocedure)) > 0 as restore_fixed_should_be_true;
