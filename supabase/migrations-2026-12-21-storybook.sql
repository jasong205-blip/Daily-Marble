-- Storybook Legends: 12 character marbles (public-domain characters, drawn from the original books).
-- Additive and safe to run more than once. Run it when the cosmetics drop (COS) is approved.
-- Before it runs: the game still works, but the server can't sell these six, and a run on one of them shows as Silver on the board.
-- Bought ones have a coin cost. Earned ones have cost null and myst null, like the other achievement marbles.
-- The goals themselves are checked in the game (SBACH in game/index.html).
insert into public.items(id,kind,cost,myst,season) values
('cheshire','m',500,null,null),
('frankenstein','m',500,null,null),
('queenhearts','m',300,null,null),
('drinkme','m',300,null,null),
('briarrose','m',300,null,null),
('glassslipper','m',300,null,null),
('bakerst','m',null,null,null),
('whiterabbit','m',null,null,null),
('madhatter','m',null,null,null),
('dracula','m',null,null,null),
('tinwoodman','m',null,null,null),
('raven','m',null,null,null)
on conflict (id) do nothing;
