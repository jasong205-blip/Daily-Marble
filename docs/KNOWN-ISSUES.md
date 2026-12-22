# Known issues

Last updated Dec 22, 2026. Remove things when they're done. This file is public: report anything about security, cheating or business to the owner privately instead.

## To fix first

1. **The new look is heavier to draw.** Measured Dec 22 with `speed.mjs` on the Dec 23 map, against the version live before that day: about twice as many draw calls (High 96 to 228, Low 93 to 197), about 30% more triangles on High and 55% more on Low, and roughly 1.6 to 1.9 times the drawing time in software. Real phones weren't measured. The game protects itself (`resWatch` lowers the resolution under 45 fps, `perfWatch` switches High to Low when it can't keep up), but very old phones may struggle. First things to try: fewer trees and props on Low, merging small roadside meshes.
2. **Low and High graphics aren't quite the same track.** From the Dec 22 track, about 6 of the 10 coins and some boulders more than 15 m from the road are in different places on Low. The road and everything within 15 m of it are identical. To fix it, make the counts and random numbers in the scatter code independent of `quality`, from a future date only.
3. **Winter ends Jan 7** (`isHoliday`). The jumps and boost pads were only designed in snow: the snow on the pad edges and the jump's packed snow take the ground colour, so they'd come out green. They need a version for tracks without snow, checked on a preview before Jan 7. Snow tracks switch off by themselves.

## Smaller things

- **Past tracks look slightly different later.** Tracks from before Dec 22 pick up the newer hills, trees and breakable signs when opened from "Past races". Those are practice only and don't count.
- **`supabase/schema.sql` doesn't match the live database in one place.** Ask the owner for the detail, then bring the file up to date.
- `ROLLOUT` in the game file turns extras on by date. Look at each one on a preview before its date.
- A few sharp snow points at tunnel feet, a blocky edge on the ice stream under the Dec 30 bridge, and fir branches that look a bit cut out very close up.
- There's no real iPhone in testing. Ask the owner to try big visual changes on a phone.
