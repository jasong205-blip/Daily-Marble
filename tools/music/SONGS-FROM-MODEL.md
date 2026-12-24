# Songs from an open music model
The songs in the game are made with **ACE-Step 1.5 XL turbo** ([model](https://huggingface.co/ACE-Step/acestep-v15-xl-turbo-diffusers), MIT licence; its makers state the music may be used commercially and that it was trained on licensed, royalty-free and public-domain music). Free, on an ordinary computer: about four minutes a song. It needs about 13 GB of memory, so nothing else at the same time.

    pip install torch diffusers transformers accelerate soundfile
    python3 songs_from_model.py MODEL_FOLDER songs.json      makes them (raw/)
    python3 songs_for_game.py                                finds the exact beat, the drops and a loop on bar lines, evens the loudness, writes the mp3s and the SONGS list

`songs.json` has every song in the game with its words, key, pace and number, so each can be made again.

**What works:** say the feeling, the instruments and the production. Not "game music" or "retro": those turn cheesy. Put the arrangement in the lyrics field: `[Intro - sparse]`, `[Build]`, `[Drop - full energy]`, `[Breakdown]`, `[Drop - biggest moment]`, `[Instrumental]`. Make several and choose.

**In the game:** a finished mix is one part (last number of its line in `SONGS` is 1). The older songs had two parts; the player still knows both.

**Check the beat of every new song by the hats** (fold the onsets above 2.5 kHz on eighth notes, every 10 seconds): house songs with a rolling bass fool the kick. Night Shift was 126.48, not 126.56, and starts 0.152 s in. It has one entry, bar 24, where the drums and hats are all there for the next 68 seconds.
