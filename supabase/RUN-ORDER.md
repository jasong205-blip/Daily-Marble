# Economy update (Dec 21): what to run, in order

Four steps. Do them in this order. Steps 1 and 2 can happen days before the release. Steps 3 and 4 happen on the same day.

## 1. Run part 1 of the SQL (any time)

Supabase → SQL Editor → New query. Paste all of `migrations-2026-12-21-economy.sql` and press **Run**.

- The game that is live today keeps working. Nobody loses anything, and no item changes price.
- From now on:
  - a player's first coin pack is doubled (up to +1,200 coins)
  - mystery boxes stop giving duplicates until you own a whole rarity, and a Legendary is guaranteed by the 40th open
- Safe to run twice.
- You don't need `migrations-2026-12-21-deals.sql` (storefront). Part 1 already contains its two functions. If you ran it already, that's fine: part 1 replaces them. Never run it *after* part 1.
- Then, in the same session, run these three as well (each adds the new items so the server can sell and record them; all safe to run twice):
  - `migrations-2026-12-21-flair.sql` (name styles and winner marks)
  - `migrations-2026-12-21-storybook.sql` (12 Storybook marbles)
  - `migrations-2026-12-21-pinks.sql` (16 pink, purple and dark marbles)

**Check:** `select public.get_shop_today();` shows today's deal, the spotlight and the coin packs.

## 2. Deploy the two payment functions

```
supabase functions deploy checkout
supabase functions deploy stripe-webhook --no-verify-jwt
```

- Nothing to change in Stripe. No new secrets: the webhook reuses `STRIPE_SECRET_KEY`, which checkout already has.
- Old game pages still sell the $0.99 pack at $0.99. Only the new shop shows $1.99 for 200 coins.

**Check:** buy the smallest pack once in the new shop (`?cos=1`) with a real card.
- Stripe should charge **$1.99**.
- If it's that account's first pack, you get **400 coins**.

## 3. Put the new game live

Turn COS on for everyone and deploy the site. Until step 4, the achievements stay as they are today.

## 4. Run part 2 of the SQL, right after the release

Paste all of `migrations-2026-12-21-economy2-switch.sql` and press **Run**. In one go, it:

1. gives every player, for good, every achievement they have already reached under today's goals
2. takes the 44 sold "achievements" off sale. They become hard goals again. Anyone who bought one keeps it.
3. switches the game to the harder goals. For 14 days, locked cards say what changed, e.g. "Goal raised to 75 (was 10)".

Running it twice does nothing new. The last line should show `{"v": 2, "since": "<today>"}`.

> Don't run step 4 before step 3. The game that is live today would still try to sell those 44 items, and the server would refuse.

## If something needs undoing

| To undo | Run |
|---|---|
| The harder goals (owned items are never touched) | `update public.econ_settings set v = '{"v": 1}' where k = 'ladder';` then run `seed.sql` to put the 44 prices back |
| The first-pack bonus | `update public.econ_settings set v = v \|\| '{"on": false}' where k = 'first_pack';` |
| The Daily Deal | `update public.econ_settings set v = v \|\| '{"on": false}' where k = 'deal';` |
| The Spotlight | `update public.econ_settings set v = v \|\| '{"on": false}' where k = 'spotlight';` |
| The 5-box bundle | `update public.econ_settings set v = v \|\| '{"five_price": 0}' where k = 'box';` |

- If you ever run `seed.sql` again after step 4, run step 4's file again too. `seed.sql` puts the 44 prices back.

## Seeing what sells

```sql
select what, count(*), sum(price) from public.econ_log group by 1;    -- deals, spotlight buys, 5-box bundles
select pack, count(*), sum(amount_cents)/100.0 as usd, sum(bonus) as bonus_coins from public.purchases group by 1;
```

## Dec 22 release

Run `migrations-2026-12-22.sql` (12 contrails, 4 gem marbles, save-code restore keeps name styles) BEFORE releasing the game. Re-run it if `schema.sql` is ever run again.

## Dec 23 release

Run `migrations-2026-12-23-board.sql` (the new leaderboard) BEFORE releasing the game. The last line shows four times `true`. The game that is live today keeps working with it. Safe to run twice, only adds. Without it the new game still uses the old leaderboard.

## Color Teams

Run `migrations-2026-12-24-teams.sql` BEFORE releasing Color Teams. The last line shows `true` and `true`. It includes the leaderboard above, so it is enough on its own. Safe to run twice, only adds.

## The suggestion box

Run `migrations-2026-12-24-suggestions.sql` BEFORE releasing it. The last line shows `ALL GOOD`. The first lines of the file say how to read, sort and close the box.

## The weekly championship

Run `migrations-2026-12-31-week.sql` BEFORE releasing it. The last line shows `true`, `true` and the Monday on which the first week starts: always the first Monday after the day it is run, so a release in the middle of a week is fair to everybody. Safe to run twice, only adds. Without it the new game simply shows no championship.
