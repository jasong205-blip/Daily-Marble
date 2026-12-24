# The sounds of the marble
`make.py` models every sound the marble makes (rolling on six kinds of ground, landings, knocks, boosts) and plays the fanfares, and puts them all in one small file.

    pip install pedalboard numba mido soundfile    apt install fluidsynth musescore-general-soundfont
    python3 make.py out        about two minutes. Then copy out/marble.mp3 to site/sound/, and the numbers in out/marble.json to MSND in game/index.html

In the game: `ms('land')` plays one, `rollSound` follows the marble, `surf()` says what it is on. Until the file has arrived, simple built-in sounds play instead.
Instruments in the fanfares: MuseScore General by S. Christian Collins (MIT licence).
