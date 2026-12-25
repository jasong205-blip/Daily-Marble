# Design rules

What has been settled about how the game looks and plays. If a new instruction from the owner conflicts with something here, the new one wins: update this file.

## The game
- A daily marble racer. Add new things slowly, one at a time, so new players aren't overwhelmed.
- Phone first, and just as good on a computer.
- **Any run that passes every checkpoint counts**, however fast. Shortcuts are allowed.
- **Race first, name after** (Dec 2026): a newcomer races with one tap. A time only goes on the board once they pick a name on the finish screen. `GUEST_ON=false` brings the old way back.
- **A win only counts on a day with at least 5 players.**
- **Sharing** (Dec 2026): Challenge a friend opens a sheet. The link goes alone, because some apps drop the words when a picture comes along, and without the link there is no ghost. The results card is a picture of the real track at a checkpoint with the player's marble. **Neither the card nor the text ever shows a route or shortcut.**
- **One reason to come back, in one card**: the results show the next streak reward, when the next track is there and the reminder. The menu tells once if somebody passed you, or how yesterday ended. One ask at a time.
- **Color Teams**: six colours, the same as in the Color Cup videos. Shown only after a first finish and a name. Points come from finishing the day's track (3) and medals (+3, +2, +1); a team's best 5 count each day; a week is Monday to Sunday; a change starts the next day, once a week. Teams never affect speed, times, coins or items.
- Phone controls: hold GAS on the right, arrows on the left, JUMP above them. GAS can be turned off in Settings and is on by default.
- Every control can be moved, resized or hidden.

## Tracks
- Creative layouts with secret tunnels, jumps onto another part of the track and bridges. No plain zigzags or C shapes.
- Hills are smooth, rounded and solid. Nothing may stop the marble like a wall.
- Never change a track on its day.
- The hand-picked layouts in `DAY_EDITS` stay as they are.

- **The graphics setting never changes the race** (from Dec 26): solid things and coins come from the same random numbers on every setting.
- Tracks without snow (from Jan 7) take turns through nine places, a different one every day.

## Look
- Professional, colourful, clear air, very detailed, everything blended together. Never blocky.
- The marble is shiny. Shadows look natural.
- The **big checkpoint circle** shows the whole zone that counts, so players know clipping its edge is enough.
- Start lights follow the 3-2-1 countdown.
- **Arrow signs never break. Distance boards, fences, banners and lamps do**, realistically.
- Menus: snowy blue header, white card, red button on every screen.

## Boosts, jumps and snow
| Style | Use it? |
|---|---|
| Lit blue pad with arrows, side lights and snow on its edges | **Yes. This is the boost** |
| **Big jump**: groomed ramp across the whole road between snowbanks, red lines, no boost | **Yes** |
| **Side jump**: carved out of the roadside bank, blue lines and arrows, gives the boost | **Yes** |
| Marble tracks in the snow, wiped on a restart | **Yes, in winter only** |
| Orange and black ramps or pads | No |
| Ice strips or painted snow strips on the road | No |
| Flat white block across the road | No |
| Marble tracks on the road itself | No |

## Items
- Players start with **only the silver marble**. Everything else is earned or bought.
- Unlocks are hard, never low-effort. Winner marks can't be bought.
- Mystery box odds are always shown before buying.
- Common marbles are plain. Legendaries are creative and animated.
- Character marbles use only the **original public-domain versions**, never a later film's design.
- Every existing player keeps every item, always.

## Videos
- Every video has its own story with a beginning, middle and end.
- Keep the AI narrator on the recap.
- No clicking, and no rolling sound of any kind.
- Music is calm, like "Snow Glide".

## Music and sound in the game
- Modern, professionally produced music people would play outside the game: electro, synthwave, melodic house, drum and bass, hip-hop and their neighbours. Never "game music", nothing that sounds synthetic, childish or like a casino.
- Songs come from an open music model (`tools/music/SONGS-FROM-MODEL.md`). The owner listens before any song goes live.
- **One song plays without a break**: menu, countdown, race, finish, retry and back. Nothing a race does starts, stops or changes it (Dec 25). It is **Skyline** until the player picks another. Only the short victory sound goes over it.
- Every song has its own sound. Shuffle and In order are choices: they change songs only when one has ended, and shuffle never brings back one of the last five.
- No racing song comes on by itself.
- Quiet by default (15%), with separate sliders for music and effects. A volume somebody chose is never changed.
- **Nothing sounds just because time passes.** No rolling, scratching, wind or air: the owner ruled it out for good. You hear the marble when it does something: jumps, lands, hits, boosts, checkpoints, the finish.
- A landing sounds like what it lands on (road, snow, grass, wood).
- **The Daily Marble signature** is four notes: low sol, do, re, sol. It is the countdown, the checkpoints and the finish. It has no third, so it fits every song; the game tunes it to the song that is playing.

## Videos and honesty
- Every race shown as a race is made of real runs. Scripted races (`drop`, `secret`, `country` in viral.js) are never published and never count in the Color Cup. The list is `SCRIPTED` in `tools/daily-video/cup.py`; the upload step refuses them whoever made them.
- Cartoons say "Animated".

## How to work
- Everything shown as a preview must be exactly what goes live.
