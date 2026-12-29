# What was built, and when

The full detail is in `git log`. Dates are 2026.

| Date | What |
|---|---|
| Dec 11 | First version: game, website, database, checkout and nightly video |
| Dec 14 | New phone controls. Coins on every track. Every finished time counts |
| Dec 15 | Racer names required. Website moved to GitHub Pages |
| Dec 16 | Domain is now **dailymarble.net**. Animated legendary marbles. Boost pads. Snow Glide music |
| Dec 17 | YouTube Shorts post by themselves. Save with Google. Ghost races |
| Dec 18 | More hidden shortcuts. Medals and streak freezes. Challenge links carry your ghost. Steering help and tilt steering. itch.io page |
| Dec 19 | Safer bends: kerb and run-off instead of walls |
| Dec 20 | The race clock steps at a fixed rate, so times are fair on every device |
| Dec 21 | New look: skies, firs, mountains, winter props, shiny marble. New shop, name styles, winner marks and contrails |
| Dec 22 | Signs, fences, banners and lamps break realistically. Hills made smooth and solid. Then larger winter maps with tunnels, bridges and hidden routes, a more detailed snow look, new jumps and boost pads, tracks in the snow, and one style for every menu and page |
| Dec 23 | Same track on every graphics setting (from Dec 26), nine snow-free places (from Jan 7), a leaderboard that only downloads changes, race first and name after and a videos page that downloads nothing until play is pressed |
| Dec 23 | High graphics draw a third to two thirds less for the same picture, and the sharpness follows the device |
| Dec 23 | Seven songs of our own that follow the race: the drop lands on GO, the hook comes in with speed. Quieter by default, volume sliders, song picker, fuller race sounds |
| Dec 24 | A new soundtrack (fourteen songs, Afterburn opens the racing). New single sounds for landings, knocks, boosts, checkpoints and the finish, and nothing that sounds all the time: no rolling, no wind. High graphics a third cheaper again (the ground's noise texture). A suggestion box. Results carry your team. The menu song no longer loads for a player who goes straight to a race |
| Dec 24 | Two more songs: Skyline (the menu's own) and Night Shift (racing). The suggestion button moved up in the menu and is in the results too; it says thank you only when the database has stored the message |
| Dec 24 | Scripted races are never published or counted in the Color Cup again. A publisher that makes, checks, schedules and verifies three Shorts a day |
| Dec 25 | The game stopped stuttering on computers: shaders are ready before the race, no more pictures than needed, Auto, Low, Medium and High graphics, and a streamer mode. One song plays from the menu through the race, at 15% |
| Dec 25 | One official game: only dailymarble.net is connected, an old page asks for a refresh, and the database knows each day's official track. The results screen leads with Race again and Leaderboard. The page keeps answering while the track is built |
| Dec 26 | Challenge a friend makes a results card with the real track and a link with its own page and picture. The results say what coming back tomorrow brings, the menu says what happened while you were away |
| Dec 29 | Sammy Huttt, a gold marble with a handlebar mustache made of hair (`stache` on an item: `stPath`, `stGeo`, `stTick`). It is fixed to the ball and rolls with it; he only faces you while he stands still (menu, start, shop, small pictures). A marble can have the shop's window to itself for its first days (`feat`) |

## Bugs worth remembering

- **A hill popped the marble up like a wall.** The drawn ground and the real ground disagreed, and a steep step could lift the marble. Now anything rising more than half a metre in one step stops it (`SMOOTH_FROM`), and hills are part of testing.
- **iPhone stretched the picture.** The 3D view was sized from the window. It's now sized from the canvas.
- **Two snow tracks joined up with a straight line** after a restart. The new system draws into a texture and never joins separate runs.
- **Videos opened on an empty hillside**, because the camera took its direction from a marble that wasn't moving yet.
- **A false alarm in testing**: racing thousands of frames in one go overloads the test browser's software graphics and logs shader errors. `race.mjs` turns drawing off for that reason.
- **Fewer snowflakes moved the reindeer.** Low graphics drew fewer flakes from the same random numbers, so everything placed afterwards landed somewhere else, even where the herd crossed the road. Anything that depends on the graphics setting must use up the same numbers on every setting.
- **Bushes could vanish but still stop you** on tracks without snow: three.js r128 decides whether to draw a big group from the middle of the map only. They are now split into areas with their own bounds.
- **Past races would have stopped on High**: the new shadow code looked for breakable objects, and tracks from before Dec 22 have none. The fingerprint check opens old days too, and its "page error" line is what caught it.
- **The ground was coloured in first and then covered up.** On High that was more than half of all drawing time. It is now drawn after what stands in front of it.
- **Stutters at the first arch, the first snowman, the first jump.** Each kind of surface needs a small program for the graphics card, and a browser on Windows can take half a second to translate one. 21 of them were only asked for when they first came into view. `warmUp()` now asks for all of them before the race.
- **A fast screen used up the whole graphics card.** On 144 or 240 Hz the game drew 144 or 240 pictures a second, which starved streaming software.
- **A 4K screen at normal scaling started with 8 million dots**, because "one to one" was the lower limit. The limit is now a number of dots.
