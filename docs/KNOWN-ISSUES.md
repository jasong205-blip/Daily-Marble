# Known issues

Last updated Dec 22, 2026. Remove things when they're done. This file is public: report anything about security, cheating or business to the owner privately instead.

## To watch

1. **Speed on real phones hasn't been measured.** From the Dec 26 track, Smooth mode (Low) draws about a quarter less than before: 99 draw calls instead of 130 on a winter track, 125 instead of 178 on Jan 7 (`npm run cost`). High on Jan 7 has half the triangles of the first version but more draw calls (268, was 199).
2. **Up to and including Dec 25, Low and High aren't the same track**: some coins, far boulders, snowmen and the place where the herd crosses differ. From Dec 26 (`FAIR_FROM`) they are identical on every setting, and `npm run fair` proves it.
3. **The nine places without snow start Jan 7** (`SUMMER_FROM`, `ST`, `ST_ORDER`). No player has raced one yet: look at each day's photos the day before.

## Smaller things

- **Past tracks look slightly different later.** Tracks from before Dec 22 pick up the newer hills, trees and breakable signs when opened from "Past races". Those are practice only and don't count.
- **`supabase/schema.sql` doesn't match the live database in one place.** Ask the owner for the detail, then bring the file up to date.
- `ROLLOUT` in the game file turns extras on by date. Look at each one on a preview before its date.
- A few sharp snow points at tunnel feet, a blocky edge on the ice stream under the Dec 30 bridge, and fir branches that look a bit cut out very close up.
- There's no real iPhone in testing. Ask the owner to try big visual changes on a phone.
