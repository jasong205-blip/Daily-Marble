# The sounds of the marble
`make.py` models every sound the marble makes (landings, knocks, boosts) and plays the fanfares, and puts them all in one small file.

    pip install pedalboard numba mido soundfile    apt install fluidsynth musescore-general-soundfont
    python3 make.py out        about two minutes. Then copy out/marble.mp3 to site/sound/, and the numbers in out/marble.json to MSND in game/index.html

In the game: `ms('land')` plays one, `surf()` says what the marble is on. There are no sounds that go on by themselves; `--loops` adds rolling, for the cartoons only. Until the file has arrived, simple built-in sounds play instead.
Instruments in the fanfares: MuseScore General by S. Christian Collins (MIT licence).
