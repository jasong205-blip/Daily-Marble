"""one mp3 per song: base (with a little of its own end and start around it), then the hook the same way, so both loop without a seam"""
import soundfile as sf, numpy as np, json, subprocess
NAMES = [('redline', 'Redline', 'Drum and bass', .62), ('chrome', 'Chrome Sunset', 'Synthwave', .62), ('grip', 'Grip', 'Bass house', .60), ('credit', 'Extra Credit', 'Funk', .62), ('summit', 'Summit', 'Cinematic', .62), ('throttle', 'Full Throttle', 'Electro rock', .60), ('paddock', 'Paddock Lights', 'Menu, chill', .62)]; L = []
for f, n, feel, g in NAMES:
    j = json.load(open(f'out/{f}.json')); sr = 44100; pad = int(.1 * sr); wrap = lambda x: np.concatenate([x[-pad:], x, x[:pad]]); slug = n.lower().replace(' ', '-')
    if f == 'paddock': y = wrap(sf.read('out/paddock.wav')[0]); cues = None
    else: b, t = (sf.read(f'out/{f}-{q}.wav')[0] for q in ('base', 'top')); y = np.concatenate([wrap(b), np.zeros((int(.3 * sr), 2)), wrap(t)]); cues = [round(c, 4) for c in j['cues']]
    k = min(1, .97 / np.abs(y).max()); sf.write('mp3/t.wav', y * k, sr, subtype='PCM_16'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', 'mp3/t.wav', '-c:a', 'libmp3lame', '-b:a', '112k', '-metadata', 'title=' + n, '-metadata', 'artist=Daily Marble', f'mp3/{slug}.mp3'], check=True); L.append([slug, n, feel, round(g / k, 3), round(j['len'], 5), cues] + ([.1] if cues is None else []))
L.append(['snow-glide', 'Snow Glide', 'Menu, calm', .6, 40, None, 40]); json.dump(L, open('songs.json', 'w')); print(json.dumps(L))
