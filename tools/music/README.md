# The soundtrack

**The songs in the game now come from an open music model: see `SONGS-FROM-MODEL.md`.** What follows made the first soundtrack.
`tracks.py` has the songs, `engine.py` the synths, the drum kit, the mix and the master, `pack.py` puts base and hook into one mp3 for the game (`site/music`).

    pip install pedalboard numba mido pyloudnorm soundfile scipy    apt install fluidsynth fluid-soundfont-gm hydrogen-drumkits
    mkdir -p out mp3; python3 tracks.py redline out; python3 pack.py

Recorded sounds: FluidR3 GM by Frank Wen (MIT licence), and the Colombo Acoustic Drumkit by Marcos Guglielmetti (GPL, with an exception that leaves music made with it free). Nothing else from that drum kit package is used. The tunes and all synths are ours.
