"""Every sound the marble makes, modelled from what happens: a glass ball of a known size meets a surface, and both ring for as long as they really would.
     python3 make.py OUT [--loops]     writes OUT/marble.mp3 (all sounds in one small file) and OUT/marble.json (where each one is)
   Rolling: the surface is a rough line, the ball has its own small flaws, and the push between them is what you hear. The ball's flaws come back once per turn, so you hear it turning,
   at the right speed: every loop holds a whole number of turns at a known pace and the game plays it faster or slower as the marble does.
   The musical ones (countdown, checkpoints, finish) all play one figure, low sol, do, re, sol: the Daily Marble signature. It has no third, so it fits every song in every key."""
from multiprocessing import Pool
import sys, os, json, subprocess, tempfile, numpy as np, soundfile as sf, mido
from numba import njit
from pedalboard import Pedalboard, HighpassFilter, LowpassFilter, PeakFilter, Compressor, HighShelfFilter, LowShelfFilter, Reverb, Distortion
sr = 44100; TAU = 2 * np.pi; R = np.random.default_rng(11); db = lambda d: 10 ** (d / 20); mf = lambda m: 440. * 2 ** ((m - 69) / 12)
SF3 = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'; SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
def fx(x, *p): x = np.asarray(x); return Pedalboard(list(p))((x if x.ndim == 1 else x.T).astype(np.float32)[None] if x.ndim == 1 else x.T.astype(np.float32), sr)[0 if x.ndim == 1 else slice(None)].T.astype(np.float64)
T = lambda s: np.arange(int(s * sr)) / sr
@njit(cache=True, fastmath=True)
def ring(x, f, d, g):
    """a body with its own notes (modes): pushes go in, ringing comes out. f in Hz, d seconds to fall by 60 dB"""
    o = np.zeros(len(x))
    for k in range(len(f)):
        r = np.exp(-6.91 / (d[k] * 44100.)); w = 6.283185307 * f[k] / 44100.; a1 = 2 * r * np.cos(w); a2 = -r * r; y1 = y2 = 0.; G = g[k] * np.sin(w) * (1 - r) ** .5 * 6
        for i in range(len(x)): y = a1 * y1 + a2 * y2 + x[i] * G; y2 = y1; y1 = y; o[i] += y
    return o
def ringl(x, *a): y = ring(np.concatenate([x, x]), *map(np.array, a)); return y[len(x):]          # for loops: what rings past the end comes back at the start
def rough(n, beta, lo, hi):
    """a rough line without beginning or end: 1/f^beta between two sizes of bump (in turns per second of sound)"""
    f = np.fft.rfftfreq(n, 1 / sr); A = np.where((f > 0), np.maximum(f, 1) ** (-beta / 2), 0) * 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 4) / (1 + (f / hi) ** 4); y = np.fft.irfft(A * np.exp(1j * TAU * R.random(len(f))), n); return y / y.std()
# what the marble rolls over: how rough, how soft the touch is, and which notes the ground gives back. A soft touch has no edge to it: nothing scratches
GLASS = [(1310, .05, .10), (2150, .035, .05), (3420, .02, .018)]
MAT = dict(
  road=dict(beta=1.5, hi=1100, body=[(96, .10, 1.0), (172, .09, 1.1), (288, .07, 1.0), (421, .05, .95), (640, .035, .6), (905, .025, .32)], glass=.35, peb=(26, .0026, .5), cut=2600),
  wood=dict(beta=1.3, hi=1000, body=[(118, .20, 1.3), (187, .22, 1.5), (263, .17, 1.2), (392, .12, 1.0), (571, .09, .7), (830, .05, .35)], glass=.3, peb=(14, .003, .9), cut=2300),
  snow=dict(beta=1.1, hi=1700, body=[(140, .02, .9), (260, .015, 1.0), (450, .012, .9), (760, .01, .6)], glass=0, peb=(75, .006, .8), cut=1900),
  grass=dict(beta=1.0, hi=1500, body=[(110, .03, 1.0), (205, .025, 1.0), (380, .018, .8), (610, .014, .5)], glass=.15, peb=(48, .0045, .7), cut=1700),
  dirt=dict(beta=1.1, hi=1700, body=[(104, .04, 1.0), (190, .035, 1.0), (340, .025, .9), (560, .018, .7), (980, .012, .35)], glass=.4, peb=(60, .0026, .9), cut=2400),
  ice=dict(beta=1.9, hi=900, body=[(233, .5, .5), (349, .45, .5), (466, .4, .35), (698, .3, .18), (150, .1, .8)], glass=.5, peb=(5, .002, .25), cut=2400))
def roll(mat, v, turns):
    """turns whole turns at v metres a second (the ball is 1 m in radius)"""
    m = MAT[mat]; n = int(round(turns * TAU / v * sr)); per = n / turns; k = (v / 28) ** .5
    prof = rough(n, m['beta'], 45 * k, m['hi'] * k)
    own = np.interp((np.arange(n) % per) / per * 64, np.arange(65), (lambda q: np.append(q, q[0]))(np.convolve(np.tile(R.normal(size=64), 3), np.hanning(9) / 4.5, 'same')[64:128]))    # the ball's own flaws, the same on every turn
    load = 1 + .22 * np.sin(TAU * np.arange(n) / per) + .16 * own + .10 * rough(n, 1.2, .3, 3)                                                                                               # it never presses evenly
    F = prof * np.clip(load, .3, 2)
    p = np.zeros(n); D, w, g = m['peb']; cnt = int(D * (v / 28) * n / sr)                                                                                                                    # single bumps: more of them the faster it goes, never evenly spaced
    for i in R.integers(0, n, cnt): L = int(sr * w * R.uniform(.7, 1.8)); a = min(1.6, R.pareto(3.2) + .25) * R.choice([-1, 1]); idx = (i + np.arange(L)) % n; p[idx] += a * np.hanning(L)
    F = F * .5 + p * g * 2.2; f, d, a = zip(*m['body']); y = ringl(F, f, d, a)
    if m['glass']: f, d, a = zip(*GLASS); y = y + m['glass'] * .5 * ringl(np.diff(F, prepend=F[-1]) * 6, f, d, a)
    y = np.concatenate([y, y, y]); y = fx(y, HighpassFilter(70), LowpassFilter(m['cut'] * (.75 + .25 * k)), LowpassFilter(m['cut'] * 1.3), LowShelfFilter(140, -3)); y = y[n:2 * n]; e = np.sqrt(np.convolve(np.tile(y ** 2, 3), np.ones(2205) / 2205, 'same')[n:2 * n]); y = y / np.maximum(e, e.mean() * .3) ** .45; return shape(y, mat)
# how much of each octave you should hear (centres 90, 180, 360, 720, 1440, 2880 Hz). Weight below, touch in the middle where phones can play it, almost nothing where it would hiss
TONE = dict(road=[14, 22, 32, 23, 8, 1], wood=[14, 28, 35, 17, 5, 1], snow=[8, 14, 24, 32, 19, 3], grass=[14, 24, 30, 22, 9, 1], dirt=[10, 17, 27, 27, 16, 3], ice=[14, 28, 34, 17, 6, 1], slide=[2, 14, 38, 34, 11, 1], carve=[4, 13, 27, 34, 19, 3])
def shape(y, k):
    n = len(y); c = np.array([90, 180, 360, 720, 1440, 2880.]); F = np.fft.rfft(y); f = np.fft.rfftfreq(n, 1 / sr); lf = np.log2(np.maximum(f, 20)); P = lambda: np.array([(np.abs(F[(f >= q / 1.414) & (f < q * 1.414)]) ** 2).sum() for q in c])
    for _ in range(8): p = P(); g = .5 * np.log10(np.array(TONE[k]) / 100 / (p / p.sum()) + 1e-9); F = F * 10 ** (np.interp(lf, np.log2(c), g) * .8)
    F = F * np.where(f > 3400, (3400 / np.maximum(f, 1)) ** 3, 1) * np.where(f < 65, (f / 65) ** 2, 1); y = np.fft.irfft(F, n); return y / np.sqrt((y ** 2).mean())
def slide(kind, secs=4):
    """gliding sideways: a low, breathing carve instead of a hiss"""
    n = int(secs * sr); x = rough(n, .7, 160 if kind == 'road' else 120, 900 if kind == 'road' else 1300); w = 1 + .35 * rough(n, .6, 3, 11); y = x * np.clip(w, .2, 2)
    f = [(330, .03, 1.), (520, .035, .9), (790, .03, .6)] if kind == 'road' else [(210, .02, 1.), (420, .015, 1.), (900, .01, .7)]; y = ringl(y, *zip(*f)); return shape(y, 'slide' if kind == 'road' else 'carve')
# ---- things that happen once
def hit(ms, force=1., soft=1.):
    """a push with a length: the harder two things meet, the shorter it is and the brighter it sounds"""
    L = max(8, int(ms / 1000 * sr * soft / (force ** .2))); x = np.zeros(int(1.6 * sr)); x[:L] = np.sin(np.pi * np.arange(L) / L) ** 1.5; return x * force * 60 / L
def modes(x, ms, spread=.02): f, d, a = zip(*ms); f = np.array(f) * (1 + R.normal(size=len(f)) * spread); return ring(x, f, np.array(d) * R.uniform(.85, 1.15, len(d)), np.array(a) * R.uniform(.75, 1.25, len(a)))
def thump(f0, f1, dec, drop=30, g=1.): t = T(1.6); f = f1 + (f0 - f1) * np.exp(-t * drop); return g * np.sin(TAU * np.cumsum(f) / sr) * np.exp(-t / dec * 3) * np.minimum(1, t / .002)
def debris(n, spread, lo, hi, dec=.01, g=1.): 
    y = np.zeros(int(1.6 * sr))
    for i in range(n): a = int(min(1.4, R.exponential(spread)) * sr); L = int(dec * R.uniform(.5, 2) * sr); t = np.arange(L) / sr; y[a:a + L] += g * R.uniform(.2, 1) * np.sin(TAU * R.uniform(lo, hi) * t + R.random() * 6) * np.hanning(2 * L)[L:] * (1 - a / sr / 1.6)
    return y
def air(secs, f0, f1, shape, q=.8, up=.4):
    n = int(secs * sr); u = np.linspace(0, 1, n); x = R.normal(size=n); f = f0 * (f1 / f0) ** u; y = np.zeros(n); lp = bp = 0.
    return _svf(x, f, q) * shape(u)
@njit(cache=True, fastmath=True)
def _svf(x, fc, q):
    a = b = 0.; o = np.empty_like(x)
    for i in range(len(x)): g = np.tan(3.14159265 * min(fc[i], 19000.) / 44100.); k = 1. / q; a1 = 1. / (1 + g * (g + k)); v3 = x[i] - b; v1 = a1 * a + g * a1 * v3; v2 = b + g * a1 * a + g * g * a1 * v3; a = 2 * v1 - a; b = 2 * v2 - b; o[i] = k * v1
    return o
def mixn(*xs): n = max(len(x) for x in xs); return sum(np.pad(x, (0, n - len(x))) for x in xs)
MARBLE = [(1310, .10, .22), (2150, .16, .20), (3420, .12, .10), (4980, .07, .04)]; ROADB = [(92, .12, 1.4), (168, .10, 1.2), (290, .07, 1.), (430, .05, .8), (700, .03, .5)]
def land(k, on='road'):
    if on == 'snow': return mixn(thump(120, 58, .16, 26, .55 * k), modes(hit(9, k, 1.4), [(130, .05, 1.2), (240, .04, 1.), (430, .03, .6)]) * .5, fx(debris(int(60 * k + 20), .05, 300, 1500, .012, .10 * k), LowpassFilter(1900)))
    return mixn(thump(150, 62, .11 + .08 * k, 34, .5 * k), modes(hit(2.6, k), ROADB) * .8, modes(hit(1.1, k), MARBLE) * .34 * (.5 + k), modes(np.roll(hit(1.4, .35 * k), int(.052 * sr)), MARBLE) * .3, fx(debris(int(10 * k), .06, 500, 1700, .006, .05), LowpassFilter(2600)))
def wood(k): return mixn(thump(170, 74, .14, 30, .5 * k), modes(hit(2.2, k), [(148, .16, 1.3), (233, .14, 1.2), (371, .10, 1.), (548, .07, .8), (842, .05, .5), (1270, .03, .3)]) * .9, modes(hit(1, k), MARBLE) * .2)
def stone(k): return mixn(thump(190, 80, .10, 36, .5 * k), modes(hit(.9, k), [(410, .05, 1.), (690, .045, .9), (1130, .035, .7), (1780, .025, .4)]) * .7, modes(hit(.8, k), MARBLE) * .6, debris(9, .09, 700, 1900, .008, .07))
def metal(k): return mixn(thump(160, 90, .08, 30, .3 * k), modes(hit(1.2, k), [(312, .7, .8), (507, .6, .7), (861, .5, .5), (1274, .4, .35), (1893, .28, .2)], .01) * .55, modes(hit(1, k), MARBLE) * .3)
def jump(): return mixn(thump(105, 210, .10, -0 + 14, .5), modes(hit(4, .5), ROADB) * .35, air(.26, 300, 900, lambda u: np.sin(np.pi * u ** .6) ** 2 * .35))
def passby(): return air(.42, 520, 260, lambda u: np.exp(-((u - .35) / .16) ** 2)) * 1.2
def splash(): return mixn(thump(140, 60, .2, 18, .5), fx(debris(170, .16, 350, 1500, .02, .16), LowpassFilter(2400)), air(.7, 900, 320, lambda u: np.minimum(1, u / .03) * np.exp(-u * 5) * .7))
# ---- the signature, on recorded instruments
def play(notes, prog, font=SF3, secs=3., bpm=120, ch=0):
    M = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); M.tracks.append(tr); ev = [(0, mido.Message('program_change', channel=ch, program=prog))]
    for t, l, m, v in notes: ev += [(int(t * 1920), mido.Message('note_on', channel=ch, note=int(m), velocity=int(v * 127))), (int((t + l) * 1920), mido.Message('note_off', channel=ch, note=int(m)))]
    ev.sort(key=lambda e: (e[0], e[1].type != 'note_off')); l = 0; tr.append(mido.MetaMessage('set_tempo', tempo=500000))
    for k, m in ev: tr.append(m.copy(time=k - l)); l = k
    d = tempfile.mkdtemp(); M.save(d + '/a.mid'); subprocess.run(['fluidsynth', '-niq', '-R', '0', '-C', '0', '-g', '.7', '-r', str(sr), '-F', d + '/a.wav', font, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); x, _ = sf.read(d + '/a.wav', always_2d=True); x = x.mean(1)[:int(secs * sr)]; on = np.argmax(np.abs(x) > .02 * np.abs(x).max()) if notes[0][0] == 0 else 0; x = x[max(0, on - 30):]; return x / (np.abs(x).max() + 1e-9)
SOL, DO, RE, SOL2, DO2 = 55, 60, 62, 67, 72; MARIMBA, VIBES, PIZZ, HARP, BRASS, STR, CELLO, TIMP, HORN = 12, 11, 45, 46, 61, 48, 42, 47, 60
def rv(x, wet=.18, size=.35, tail=.7): return fx(np.pad(x, (0, int(tail * sr))), Reverb(room_size=size, wet_level=wet, dry_level=1, damping=.6))
def stroke(m, k=1.): return mixn(play([(0, .4, m, .95)], MARIMBA, secs=1) * .8, play([(0, .25, m, .9)], PIZZ, secs=1) * .45, play([(0, .3, m - 12, .8)], MARIMBA, secs=1) * .35, thump(118, 60, .12, 30, .42 * k))
def fig(ns, step, last=1.2, warm=.35): N = [(i * step, last if i == len(ns) - 1 else step * 1.5, m, .8 + .15 * (i == len(ns) - 1)) for i, m in enumerate(ns)]; return rv(mixn(play(N, MARIMBA) * .75, play([(a, l, m + 12, v * .8) for a, l, m, v in N], VIBES) * .3, play(N, HARP) * .35, play(N, PIZZ) * .3))
def fanfare(full):
    s = .115; up = [(0, s, SOL, .85), (s, s, DO, .88), (2 * s, s, RE, .92), (3 * s, 2 * s, SOL2, .96), (5 * s, 1.5, DO2, 1.)]; ch = [(5 * s, 1.5, m, .85) for m in ((36, 43, 48, 55, 60, 62, 67) if full else (48, 55, 60, 67))]
    hits_ = np.pad(thump(105, 44, .5, 20, .8), (int(5 * s * sr), 0)); y = mixn(play(up + (ch if full else []), BRASS) * (.75 if full else .3), play(up, MARIMBA) * .55, play([(a, l, m + 12, v) for a, l, m, v in up], VIBES) * .3, play(ch, STR) * .45, hits_ * (1 if full else .5))
    if full: y = mixn(y, play([(0, s, 60, .8), (5 * s, 1.4, 48, 1.)], TIMP) * .5, np.pad(play([(0, 2, 49, .9)], 0, ch=9) * .22, (int(5 * s * sr), 0)), play([(6 * s + i * s * .75, .5, m, .7) for i, m in enumerate((79, 84, 86, 91, 96))], HARP) * .3)
    return rv(y, .22, .55, 1.2)
def crowd(secs=3.6, n=70, wild=1.):
    """a small crowd: seventy voices, each with its own throat, start and pitch, and hands that never quite clap together"""
    N = int(secs * sr); y = np.zeros(N); V = dict(a=(790, 1200, 2700), e=(520, 1750, 2500), o=(480, 860, 2600))
    for i in range(n):
        a = int(abs(R.normal(.14, .16)) * sr); L = min(N - a, int(R.uniform(1.1, 2.7) * sr)); t = np.arange(L) / sr; hi = R.random() < .5; f0 = R.uniform(210, 330) if hi else R.uniform(110, 175); f = f0 * (1 + .30 * np.sin(np.pi * np.clip(t / (L / sr) * 1.1, 0, 1)) * wild + .012 * np.sin(TAU * R.uniform(4, 7) * t)); ph = np.cumsum(f) / sr + R.random(); g = 2 * (ph % 1) - 1; g = np.convolve(g, np.ones(5) / 5, 'same') + .12 * R.normal(size=L)
        F = np.array(V[R.choice(list('aaeo'))]) * (1.12 if hi else .95) * R.uniform(.94, 1.06); z = ring(g * .05, F, np.array([.012, .010, .008]), np.array([1., .7, .28])); far = R.uniform(.35, 1); y[a:a + L] += z / (np.abs(z).max() + 1e-9) * np.minimum(1, t / .09) * np.minimum(1, (L / sr - t) / .5) * far
    for i in range(int(150 * wild)): a = int(min(secs - .06, .2 + abs(R.normal(0, 1.1))) * sr); L = int(.03 * sr); y[a:a + L] += _svf(R.normal(size=L), np.full(L, R.uniform(750, 1700)), 1.6) * np.exp(-np.arange(L) / sr * 160) * R.uniform(1, 3.2)
    y *= np.minimum(1, (secs - np.arange(N) / sr) / 1.3); return fx(y, HighpassFilter(180), LowpassFilter(4200), Reverb(room_size=.5, wet_level=.25, dry_level=.8, damping=.7))
def boost(big):
    a = 1.0 if not big else 1.3; y = mixn(thump(128, 42, .34, 12, 1.), air(a, 240, 1500 if not big else 2100, lambda u: np.minimum(1, u / .05) * np.exp(-u * 3.2) * .8), modes(hit(3, 1.), ROADB) * .5)
    N = [SOL, DO, RE, SOL2] if not big else [DO, RE, SOL2, DO2]; return mixn(y, rv(play([(.03 + i * .05, .5, m + 12, .7) for i, m in enumerate(N)], VIBES) * .24, .25, .4, .5), play([(0, .5, SOL - 12, .9), (0, .5, DO - 12, .9)], BRASS) * .16)
def end(y, floor=-52, fade=.03):
    a = np.abs(y); lim = db(floor) * a.max(); n = min(len(y), len(a) - np.argmax(a[::-1] > lim) + int(.01 * sr)); y = y[:n].copy(); k = min(n, int(fade * sr)); y[-k:] *= np.linspace(1, 0, k); return y
def job(a):
    global R; import zlib; R = np.random.default_rng(zlib.crc32(a[0].encode())); return a[0], eval(a[1])      # every sound has its own dice, so changing one leaves the others alone
def main(out):
    os.makedirs(out, exist_ok=True); JL, JO = {}, {}
    for m, sp in (('road', (13, 27, 46)), ('snow', (12, 30)), ('grass', (12, 28)), ('dirt', (13, 30)), ('wood', (24,)), ('ice', (26,))):
        for i, v in enumerate(sp): JL[f'{m}{i}'] = (f"roll('{m}', {v}, {max(5, round(5.2 * v / TAU))})", v)
    JL['slide'] = ("slide('road')", 0); JL['carve'] = ("slide('snow')", 0)
    for i in range(3): JO[f'land{i}'] = f'land({.45 + .1 * i})'; JO[f'bang{i}'] = 'land(1.)'; JO[f'knock{i}'] = 'wood(1.)'
    for i in range(2): JO[f'plop{i}'] = f"land({.5 + .5 * i}, 'snow')"; JO[f'stone{i}'] = 'stone(1.)'; JO[f'metal{i}'] = 'metal(1.)'; JO[f'jump{i}'] = 'jump()'; JO[f'pass{i}'] = 'passby()'
    JO.update(splash='splash()', c3='rv(stroke(SOL), .1, .25, .3)', c2='rv(stroke(DO), .1, .25, .3)', c1='rv(stroke(RE), .1, .25, .3)', go='rv(mixn(stroke(SOL2, 1.6), stroke(DO2, 1.) * .6, play([(0, .9, m, .95) for m in (48, 55, 60, 67)], BRASS) * .55, thump(120, 42, .4, 16, 1.)), .2, .5, .8)', cp='fig([SOL2, DO2], .085)', ahead='fig([SOL, DO, RE, SOL2], .065)', behind='fig([RE, DO], .13)', first='fanfare(False)', best='fanfare(True)', worse='fig([SOL2, RE, DO], .16)', crowd='crowd()', boost='boost(False)', boost2='boost(True)')
    if '--loops' not in sys.argv: JL = {}      # the game has no sound that goes on by itself (a rule of the house); the films may use the rolling loops
    with Pool(4) as p: D = dict(p.imap_unordered(job, [(k, q[0]) for k, q in JL.items()] + list(JO.items())))
    L = {k: (D[k], q[1]) for k, q in JL.items()}; O = {k: D[k] for k in JO}
    # one file: a tick to line everything up by (mp3 players start a little early or late), then the loops with some of themselves on both sides, then the rest
    P = int(.12 * sr); parts = [np.zeros(int(.3 * sr))]; parts[0][int(.1 * sr)] = .9; at = len(parts[0]); J = {'loops': {}, 'shots': {}, 'mark': .1}
    peaks = dict(land0=-12, land1=-11, land2=-10, bang0=-5, bang1=-5, bang2=-5, crowd=-7, pass0=-9, pass1=-9, jump0=-9, jump1=-9, cp=-9, ahead=-8, behind=-10, worse=-9, c3=-7, c2=-7, c1=-7, first=-6, best=-4, go=-4, boost=-4, boost2=-4)
    for k, (y, v) in L.items(): y = y * db(-20); y = np.sign(y) * np.minimum(np.abs(y), .6); n = len(y); w = np.concatenate([y[-P:], y, y[:P]]); J['loops'][k] = [round((at + P) / sr, 5), round(n / sr, 5), v]; parts.append(w); at += len(w)
    for k, y in O.items(): y = end(fx(y, HighpassFilter(38))); y = y / np.abs(y).max() * db(peaks.get(k, -6)); J['shots'][k] = [round((at + 441) / sr, 5), round(len(y) / sr, 5)]; w = np.concatenate([np.zeros(441), y, np.zeros(1323)]); parts.append(w); at += len(w)
    x = np.concatenate(parts); sf.write(out + '/marble.wav', x, sr, subtype='PCM_16'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', out + '/marble.wav', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '56k', out + '/marble.mp3'], check=True); json.dump(J, open(out + '/marble.json', 'w')); print(round(len(x) / sr, 1), 's', os.path.getsize(out + '/marble.mp3') // 1000, 'KB')
    f_ = lambda y: (lambda s, f: f'centre {int((s * f).sum() / s.sum())} Hz, above 1500 Hz {s[f > 1500].sum() / s.sum():.0%}, 250-1000 Hz {s[(f > 250) & (f < 1000)].sum() / s.sum():.0%}')(np.abs(np.fft.rfft(y)) ** 2, np.fft.rfftfreq(len(y), 1 / sr))
    for k, (y, v) in L.items(): print(k, round(len(y) / sr, 2), 's', f_(y))
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'out')
