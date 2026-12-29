-- Daily Marble, Dec 29: one new marble, Sammy Huttt (Rare, 200 coins, always in the shop). Safe to run twice.
-- Additive: it adds one row to the price list. No player, purchase, time or existing price is touched.
-- Run it BEFORE the game version that shows him goes live, so nobody sees a marble the shop can't sell.
-- Without the new game version nothing changes for players: a page only shows the marbles it knows.
insert into public.items(id, kind, cost, myst, season) values ('sammy', 'm', 200, null, null) on conflict (id) do nothing;

-- the answer to look for:  sammy | m | 200
select id, kind, cost from public.items where id = 'sammy';
