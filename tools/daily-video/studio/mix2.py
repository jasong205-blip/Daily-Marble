"""The sound of the new films: the voice on top, one of the game's own songs under it, and the sounds the game itself makes.   python3 mix2.py mix.json OUT.wav
   mix.json: {secs, music: {file, from, loop}, voice: [{file, at, sp}], fx: [{k, at, g}], duck, quiet: [[from, to, level]]}
   The song starts where its drop falls on the picture's own turning point, and the cuts are on its beat (reel.js works that out). House rules: no rolling hum, no wind, nothing that goes on and on."""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mix.py')).read(); exec(src[:src.index('bus = np.zeros')])   # the sound effects and the loading are shared with the older films
def put(b, x, at, g=1.0):
    i = int(at * sr)
    if i < 0: x = x[-i:]; i = 0
    j = min(N, i + len(x))
    if j > i: b[i:j] += x[:j - i] * g
exec(src[src.index('_G = {}'):src.index("for f in M['fx']")])
bus = np.zeros((N, 2)); vo = np.zeros((N, 2)); mus = np.zeros((N, 2))
for f in M['fx']: put(bus, game(f['k'][2:]) if f['k'].startswith('m:') else FX[f['k']](), f['at'], f.get('g', .6))
for v in M['voice']:
    x = load(v['file'], 1)[:, 0]; x = band(x, 80, None); x = norm(x + band(x, 100, 240) * .15 + band(x, 3500, 9500) * .35)
    e = np.sqrt(band(np.maximum(0, x ** 2), None, 12, .5).clip(0)); x = x / (1 + 1.7 * np.maximum(0, e - .14)); x = np.tanh(norm(x) * 1.2)   # loud and quiet words closer together, the voice itself left alone
    put(vo, st(norm(x, .9), -.05 if v.get('sp') == 'L' else .07), v['at'])
m = load(M['music']['file'], 2); s0, L = M['music']['from'], M['music']['loop']; i = int(s0 * sr); one = m[:int(L * sr)]; take = m[i:i + N]
while len(take) < N: take = np.concatenate([take, one])
mus = norm(take[:N]); w = int(.01 * sr); env = np.convolve(np.abs(vo).max(1), np.ones(w) / w, 'same'); duck = np.zeros(N); b = 0.0; step = 240
for i in range(0, N, step): t = 1.0 if env[i:i + step].max() > .03 else 0.0; b += (t - b) * (.28 if t > b else .022); duck[i:i + step] = b
duck = np.convolve(duck, np.ones(960) / 960, 'same'); lev = np.ones(N)
for a, z, g in M.get('quiet', []): t = np.arange(N) / sr; lev = np.minimum(lev, 1 - (1 - g) * np.clip((t - a + .12) / .12, 0, 1) * np.clip((z - t) / .06, 0, 1))
out = vo * 1.0 + mus * (.40 * lev * (1 - (1 - M.get('duck', .3) / .4 * .55) * duck))[:, None] + bus * (.62 * (1 - .35 * duck))[:, None]
k = int(.03 * sr); out[:k] *= np.linspace(.3, 1, k)[:, None]; out[-k:] *= np.linspace(1, .3, k)[:, None]; out = np.tanh(out * .95)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((norm(out, .93) * 32767).astype('<i2').tobytes()); w.close()
