"""The sound mix: voice on top, music that makes room for it, and effects made here from scratch (no samples, so nothing to license).
   python3 mix.py mix.json OUT.wav    mix.json: {secs, music, voice:[{file, at}], fx:[{k, at, g}], mus:[[t, gain, muffle 0..1]]}
   Follows the house rules: no clicking, no rolling hum."""
import json, subprocess, sys, wave, numpy as np
M = json.load(open(sys.argv[1])); sr = 48000; N = int(M['secs'] * sr); rng = np.random.default_rng(11)
def load(f, ch):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(r, np.float32); return a.reshape(-1, ch).astype(np.float64)
def band(x, lo, hi, soft=.35):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / sr) + 1e-9
    g = 1 / (1 + (lo / f) ** (2 / soft)) if lo else np.ones_like(f); g = g * (1 / (1 + (f / hi) ** (2 / soft)) if hi else 1)
    return np.fft.irfft(F * (g[:, None] if x.ndim > 1 else g), n=len(x), axis=0)
def noise(n, w=1): return rng.standard_normal((n, 2) if w > 1 else n)
def norm(x, p=1.0): return x * (p / (np.max(np.abs(x)) + 1e-9))
T = lambda d: np.arange(int(d * sr)) / sr
def st(x, w=.0): return np.stack([x * (1 - w), x * (1 + w)], 1) if x.ndim == 1 else x
def whoosh(d=.55, lo=300, hi=5200):
    n = int(d * sr); t = np.linspace(0, 1, n); a = band(noise(n), lo, hi * .35); b = band(noise(n), lo * 3, hi); e = np.sin(np.pi * t ** 1.5) ** 2; x = (a * (1 - t) + b * t) * e; pan = np.linspace(-.7, .7, n)
    return norm(np.stack([x * (1 - pan) / 2, x * (1 + pan) / 2], 1), .8)
def boom(d=1.6):
    t = T(d); f = 34 + 62 * np.exp(-t * 9); x = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 2.6); x += band(noise(len(t)), 60, 900) * np.exp(-t * 26) * .5
    return st(norm(np.tanh(x * 1.6), .95))
def riser(d=1.6):
    t = T(d); u = t / d; x = band(noise(len(t)), 900, 7500) * u ** 2.4 * .8 + sum(np.sin(2 * np.pi * np.cumsum(f0 * 2 ** (u * 1.0)) / sr) for f0 in (110, 165.2, 220.7)) * u ** 2 * .22; x[-int(.02 * sr):] *= np.linspace(1, 0, int(.02 * sr)); return st(norm(x, .7))
def heart(d=.9):
    t = T(d); th = lambda a: np.where(t > a, np.sin(2 * np.pi * (52 - 14 * np.clip(t - a, 0, .3)) * (t - a)) * np.exp(-np.clip(t - a, 0, 9) * 15), 0); return st(norm(th(0) + .75 * th(.24), .9))
def crowd(d=2.6):
    """a stand full of people: many short voice-like swells, not one long hiss"""
    n = int(d * sr); o = np.zeros((n, 2))
    for _ in range(int(60 * d)):
        L = int((.25 + rng.random() * .7) * sr); i = int(rng.random() ** 1.3 * max(1, n - L)); f = 180 * 2 ** (rng.random() * 1.5); tt = np.arange(L) / sr; v = f * (1 + .10 * np.sin(np.pi * tt / tt[-1]) + .012 * np.sin(2 * np.pi * (4 + 3 * rng.random()) * tt)); ph = 2 * np.pi * np.cumsum(v) / sr
        s = sum(np.sin(ph * h + h) / h ** .8 * np.exp(-((f * h - 760) / 650) ** 2) for h in range(1, 9)) * np.abs(np.sin(np.pi * tt / tt[-1])) ** 1.2; p = rng.random(); o[i:i + L, 0] += s * p; o[i:i + L, 1] += s * (1 - p)
    e = np.minimum(1, np.arange(n) / (.22 * sr)) * np.exp(-np.maximum(0, np.arange(n) / sr - d * .45) * 1.6); o = o / np.max(np.abs(o)) + norm(band(noise(n, 2), 500, 3800), .22); return norm(o * e[:, None], .8)
def land():
    t = T(.5); x = np.sin(2 * np.pi * (88 - 60 * t) * t) * np.exp(-t * 13) + band(noise(len(t)), 150, 1800) * np.exp(-t * 34) * .7; return st(norm(x, .85))
def beep(f=880, d=.22): t = T(d); return st(norm((np.sin(2 * np.pi * f * t) + .25 * np.sin(4 * np.pi * f * t)) * np.minimum(1, t / .006) * np.exp(-t * 9), .5))
def sting():
    o = np.zeros(int(2.2 * sr))
    for k, m in enumerate([62, 69, 74, 78, 81]):
        t = T(1.7); f = 440 * 2 ** ((m - 69) / 12); s = sum(np.sin(2 * np.pi * f * h * t * (1 + .0008 * h)) * np.exp(-t * (1.7 + h * 1.4)) / h for h in range(1, 7)) * np.minimum(1, t / .004); i = int(k * .055 * sr); o[i:i + len(s)] += s
    return st(norm(o, .6))
def boost():
    t = T(.7); f = 180 * 2 ** (np.minimum(1, t / .34) * 2.1); x = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 5) * .6 + band(noise(len(t)), 700, 6000) * np.sin(np.pi * np.minimum(1, t / .7)) ** 2 * .5; return st(norm(x, .75))
def gasp():
    """a whole stand drawing breath: a crowd swell that stops dead"""
    x = crowd(1.5); n = len(x); return x * (np.minimum(1, np.arange(n) / (.5 * sr)) ** 1.5 * np.exp(-np.maximum(0, np.arange(n) / sr - .75) * 9))[:, None]
def bed(n):
    """the stands during the race: a low murmur of many voices, looped without a seam"""
    m = int(9 * sr); o = np.zeros((m, 2))
    for _ in range(260):
        L = int((.5 + rng.random() * 1.3) * sr); i = int(rng.random() * m); f = 120 * 2 ** (rng.random() * 1.3); tt = np.arange(L) / sr; ph = 2 * np.pi * np.cumsum(f * (1 + .07 * np.sin(2 * np.pi * (.6 + rng.random()) * tt + rng.random() * 6))) / sr
        s = sum(np.sin(ph * h + h) / h * np.exp(-((f * h - 520) / 420) ** 2) for h in range(1, 8)) * np.abs(np.sin(np.pi * tt / tt[-1])) ** 1.5; p = rng.random(); k = (i + np.arange(L)) % m; o[k, 0] += s * p; o[k, 1] += s * (1 - p)
    o = o / np.max(np.abs(o)) + norm(band(noise(m, 2), 350, 2600), .30); return np.tile(o, (n // m + 1, 1))[:n]
def tick():
    t = T(.09); return st(norm(np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 70) + .5 * np.sin(2 * np.pi * 950 * t) * np.exp(-t * 55), .5))
def ding():
    t = T(1.3); return st(norm(sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in ((1318.5, 1, 3.2), (1975.5, .6, 4), (2637, .35, 5.5))) * np.minimum(1, t / .003), .6))
def knock(f=420, d=.12, k=34): t = T(d); return st(norm(np.sin(2 * np.pi * f * t * (1 + .4 * np.exp(-t * 90))) * np.exp(-t * k) + band(noise(len(t)), 800, 5000) * np.exp(-t * 140) * .4, .7))
def boing(): t = T(.55); f = 190 * (1 + .55 * np.exp(-t * 5) * np.sin(2 * np.pi * 13 * t)); return st(norm(np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 6) + .3 * np.sin(4 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 9), .6))
def pop(): t = T(.09); return st(norm(np.sin(2 * np.pi * np.cumsum(300 + 900 * t / .09) / sr) * np.sin(np.pi * np.minimum(1, t / .09)), .6))
def squeak(): t = T(.2); f = 1300 + 500 * np.sin(t * 22); return st(norm(np.sin(2 * np.pi * np.cumsum(f) / sr) * np.sin(np.pi * t / .2) ** 2 * (1 + .4 * np.sin(2 * np.pi * 60 * t)), .3))
def poof():
    t = T(.7); return st(norm(band(noise(len(t)), 120, 1500) * np.minimum(1, t / .01) * np.exp(-t * 7) + np.sin(2 * np.pi * 62 * t) * np.exp(-t * 11) * .8, .85))
def crunch(d=.5):
    n = int(d * sr); o = np.zeros(n)
    for _ in range(int(70 * d)): L = int(rng.uniform(.008, .03) * sr); i = int(rng.random() * max(1, n - L)); o[i:i + L] += band(rng.standard_normal(L), 700, 5200) * np.hanning(L) * rng.uniform(.3, 1)
    return st(norm(o, .6))
def clatter(n=9, d=1.2, lo=900, hi=3200):
    o = np.zeros((int((d + .5) * sr), 2))
    for k in range(n): a = d * (1 - (1 - k / n) ** 1.8); f = rng.uniform(lo, hi); t = T(.4); x = sum(np.sin(2 * np.pi * f * r * t) * np.exp(-t * q) / (i + 1) for i, (r, q) in enumerate(((1, 14), (2.76, 22), (5.4, 34)))) * (1 - .75 * k / n); p = rng.uniform(.2, .8); i = int(a * sr); o[i:i + len(x), 0] += x * p; o[i:i + len(x), 1] += x * (1 - p)
    return norm(o, .8)
def wobble(d=1.4): t = T(d); return st(norm(sum(np.sin(2 * np.pi * 740 * r * t) / (i + 1) for i, r in enumerate((1, 2.7))) * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(5 + 9 * t / d) / sr)) ** 3 * np.exp(-t * 1.2), .45))
def rolling(d=1.6): t = T(d); return st(norm(band(noise(len(t)), 180, 900) * (.6 + .4 * np.sin(2 * np.pi * np.cumsum(9 + 6 * t / d) / sr)) * np.sin(np.pi * np.minimum(1, t / d)) ** .6, .45))
def sneeze():
    a = T(.55); h = band(noise(len(a)), 900, 5200) * (a / .55) ** 1.6 * .45 + np.sin(2 * np.pi * np.cumsum(260 + 420 * a / .55) / sr) * (a / .55) ** 2 * .35; b = T(.5); c = band(noise(len(b)), 500, 6500) * np.exp(-b * 9) + np.sin(2 * np.pi * np.cumsum(520 * np.exp(-b * 5)) / sr) * np.exp(-b * 8) * .7; return st(norm(np.concatenate([h, np.zeros(int(.12 * sr)), c * 1.3]), .95))
def snore(): t = T(1.5); return st(norm(band(noise(len(t)), 90, 700) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 31 * t))) * np.sin(np.pi * t / 1.5) ** 2, .35))
def crickets(d=2.4): t = T(d); return st(norm(np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 31 * t) > 0) * (np.sin(2 * np.pi * 2.2 * t) > .2) * np.sin(np.pi * t / d) ** .3, .16))
def alarm(): t = T(1.1); return st(norm(np.sign(np.sin(2 * np.pi * 1960 * t)) * ((t * 8) % 1 < .5) * ((t * 2.2) % 1 < .62), .32))
def skid(d=.8): t = T(d); f = 900 - 350 * t / d; return st(norm(band(noise(len(t)), 700, 4800) * np.exp(-t * 2) + np.sin(2 * np.pi * np.cumsum(f * (1 + .03 * rng.standard_normal(len(t)))) / sr) * .5 * np.exp(-t * 3), .5))
def creak(d=.9): t = T(d); return st(norm(np.sin(2 * np.pi * np.cumsum(170 + 90 * np.sin(t * 7)) / sr) * (np.sin(2 * np.pi * np.cumsum(22 + 30 * t) / sr) > .3) * np.sin(np.pi * t / d), .32))
def bounce(): t = T(.16); return st(norm(np.sin(2 * np.pi * np.cumsum(120 + 260 * np.exp(-t * 50)) / sr) * np.exp(-t * 26), .6))
FX = {'knock': knock, 'boing': boing, 'pop': pop, 'squeak': squeak, 'poof': poof, 'crunch': crunch, 'clatter': clatter, 'wobble': wobble, 'rolling': rolling, 'sneeze': sneeze, 'snore': snore, 'crickets': crickets, 'alarm': alarm, 'skid': skid, 'creak': creak, 'bounce': bounce, 'tick': tick, 'ding': ding, 'boost': boost, 'gasp': gasp, 'pass': lambda: whoosh(.42, 250, 4200), 'swell': lambda: crowd(1.7), 'whoosh': whoosh, 'whip': lambda: whoosh(.32, 500, 7000), 'boom': boom, 'riser': riser, 'riserS': lambda: riser(.9), 'heart': heart, 'crowd': crowd, 'cheer': lambda: crowd(3.4), 'land': land, 'beep': beep, 'go': lambda: beep(1320, .4), 'sting': sting}
bus = np.zeros((N, 2)); vo = np.zeros((N, 2))
def put(b, x, at, g=1.0):
    i = int(at * sr); 
    if i < 0: x = x[-i:]; i = 0
    j = min(N, i + len(x)); 
    if j > i: b[i:j] += x[:j - i] * g
# 'm:NAME' is a sound out of the game itself (tools/sound), so the cartoons and the game live in the same world
_G = {}
def game(k):
    import os
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
    if not _G: _G['x'] = load(d + '/marble.mp3', 1)[:, 0]; _G['j'] = json.load(open(d + '/marble.json'))
    j = _G['j']; 
    if k in j['loops']: a, n, _ = j['loops'][k]; x = _G['x'][int(a * sr):int((a + n) * sr)].copy(); x *= np.minimum(1, np.minimum(np.arange(len(x)), np.arange(len(x))[::-1]) / (.12 * sr)); return st(norm(x, .55))
    a, n = j['shots'][k]; return st(norm(_G['x'][int(a * sr):int((a + n) * sr)], .95))
for f in M['fx']: put(bus, load(f['file'], 2) if f.get('file') else game(f['k'][2:]) if f['k'].startswith('m:') else FX[f['k']](), f['at'], f.get('g', .6))
for v in M['voice']:
    x = load(v['file'], 1)[:, 0]; x = band(x, 85, None); body = band(x, 90, 260) * .22; air = band(x, 3200, 9000) * .5; x = norm(x + body + air)
    e = np.sqrt(band(np.maximum(0, x ** 2), None, 14, .5).clip(0)); x = x / (1 + 2.2 * np.maximum(0, e - .12)); x = np.tanh(norm(x) * 1.35)   # even out loud and quiet words, a little broadcast weight
    ir = noise(int(.16 * sr)) * np.exp(-np.arange(int(.16 * sr)) / (.035 * sr)) * .010; wet = np.fft.irfft(np.fft.rfft(x, len(x) + len(ir)) * np.fft.rfft(ir, len(x) + len(ir)), len(x) + len(ir)); y = np.concatenate([x, np.zeros(len(ir))]) + wet
    put(vo, st(norm(y, .9), v.get('pan', 0)), v['at'])
if M.get('crowd'):
    c = np.array(M['crowd'], float); bus += bed(N) * (np.interp(np.arange(N) / sr, c[:, 0], c[:, 1]) ** 1.5 * .72)[:, None]
mus = np.zeros((N, 2))
if M.get('music'):
    m = load(M['music'], 2)[int(M.get('music_at', 0) * sr):]
    while len(m) < N: m = np.concatenate([m, m])
    m = norm(m[:N]); dull = band(m, None, 420); a = np.array(M.get('mus') or [[0, 1, 0]], float); tt = np.arange(N) / sr; g = np.interp(tt, a[:, 0], a[:, 1]); q = np.interp(tt, a[:, 0], a[:, 2]); mus = (m * (1 - q)[:, None] + dull * 1.5 * q[:, None]) * g[:, None]
env = np.abs(vo).max(1); w = int(.012 * sr); env = np.convolve(env, np.ones(w) / w, 'same'); duck = np.zeros(N); a = b = 0.0; step = 256
for i in range(0, N, step):   # music drops when someone speaks and comes back gently
    tgt = 1.0 if env[i:i + step].max() > .03 else 0.0; b += (tgt - b) * (.30 if tgt > b else .018); duck[i:i + step] = b
duck = np.convolve(duck, np.ones(1024) / 1024, 'same')
out = vo * 1.15 + mus * (.30 * (1 - .66 * duck))[:, None] + bus * (.68 * (1 - .5 * duck))[:, None]
fd = int(.05 * sr); out[-fd:] *= np.linspace(1, 0, fd)[:, None]; out = np.tanh(out * 1.05)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((norm(out, .92) * 32767).astype('<i2').tobytes()); w.close()
