"""The sound of the Daily Marble soundtrack: synths, a real drum kit, recorded instruments, mix and master. tracks.py has the tunes.
   Recorded sounds: FluidR3 GM (Frank Wen, MIT licence) and the Colombo Acoustic Drumkit (Marcos Guglielmetti, GPL with an exception that music made with it is free of it). Everything else is synthesised here."""
import os, subprocess, tempfile, numpy as np, soundfile as sf, mido, pyloudnorm as pyln
from numba import njit
from pedalboard import Pedalboard, Compressor, Reverb, Chorus, Delay, Distortion, Limiter, HighpassFilter, LowpassFilter, PeakFilter, HighShelfFilter, LowShelfFilter, LadderFilter, Phaser, Convolution, Clipping
sr = 44100; TAU = 2 * np.pi; mf = lambda m: 440. * 2 ** ((np.asarray(m, float) - 69) / 12); db = lambda d: 10 ** (d / 20); R = np.random.default_rng(7)
KIT = '/usr/share/hydrogen/data/drumkits/ColomboAcousticDrumkit/'; SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
@njit(cache=True, fastmath=True)
def bank(f, det, ph0, pan, shape, pw):
    """unison oscillators without aliasing (polyBLEP). shape 0 saw, 1 pulse, 2 sine, 3 triangle"""
    n = len(f); o = np.zeros((n, 2)); V = len(det)
    for v in range(V):
        ph = ph0[v]; k = 2 ** (det[v] / 1200) / 44100.; gl = np.sqrt(.5 * (1 - pan[v])); gr = np.sqrt(.5 * (1 + pan[v]))
        for i in range(n):
            dt = f[i] * k; ph += dt; ph -= np.floor(ph); t = ph
            if shape == 0:
                y = 2 * t - 1
                if t < dt: a = t / dt; y -= a + a - a * a - 1
                elif t > 1 - dt: a = (t - 1) / dt; y -= a * a + a + a + 1
            elif shape == 1:
                w = pw[i]; y = 1. if t < w else -1.
                if t < dt: a = t / dt; y += a + a - a * a - 1
                elif t > 1 - dt: a = (t - 1) / dt; y += a * a + a + a + 1
                t2 = t - w; t2 -= np.floor(t2)
                if t2 < dt: a = t2 / dt; y -= a + a - a * a - 1
                elif t2 > 1 - dt: a = (t2 - 1) / dt; y -= a * a + a + a + 1
                y -= 2 * w - 1
            elif shape == 2: y = np.sin(6.283185307 * t)
            else: y = 4 * abs(t - .5) - 1
            o[i, 0] += y * gl; o[i, 1] += y * gr
    return o / np.sqrt(V)
@njit(cache=True, fastmath=True)
def svf(x, fc, q, mode):
    """a filter that can move on every sample (zero-delay state variable). 0 low, 1 high, 2 band, 3 notch, 4 steep low"""
    n, C = x.shape; o = np.empty_like(x)
    for c in range(C):
        a = b = d = e = 0.
        for i in range(n):
            g = np.tan(3.14159265 * min(fc[i], 19000.) / 44100.); k = 1. / q; a1 = 1. / (1 + g * (g + k)); u = x[i, c]; v3 = u - b; v1 = a1 * a + g * a1 * v3; v2 = b + g * a1 * a + g * g * a1 * v3; a = 2 * v1 - a; b = 2 * v2 - b
            if mode == 0: y = v2
            elif mode == 1: y = u - k * v1 - v2
            elif mode == 2: y = k * v1
            elif mode == 3: y = u - k * v1
            else:
                k2 = 1.41; a2 = 1. / (1 + g * (g + k2)); w3 = v2 - e; w1 = a2 * d + g * a2 * w3; w2 = e + g * a2 * d + g * g * a2 * w3; d = 2 * w1 - d; e = 2 * w2 - e; y = w2
            o[i, c] = y
    return o
def adsr(n, a, d, s, r, hold):
    t = np.arange(n) / sr; e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-3) * 3)); h = min(n - 1, int(hold * sr)); e[h:] = e[h] * np.exp(-np.arange(n - h) / sr / max(r, 1e-3) * 4); k = min(n, 200); e[-k:] *= np.linspace(1, 0, k); return e
sat = lambda x, g=1.: np.tanh(x * g) / np.tanh(g)
class Song:
    def __init__(s, bpm, bars, swing=0., seed=1): s.bpm, s.bars, s.sw = bpm, bars, swing; s.b = 60 / bpm; s.L = int(round(bars * 4 * s.b * sr)); s.N = s.L + 5 * sr; s.rng = np.random.default_rng(seed); s.stems = {}; s.kicks = []
    def at(s, beat): q = beat * 4; o = s.sw * .25 if abs(q - round(q)) < 1e-3 and int(round(q)) % 2 else 0; return (beat + o) * s.b
    def new(s): return np.zeros((s.N, 2))
    def put(s, o, x, beat, g=1., pan=0.):
        i = int(s.at(beat) * sr); j = min(s.N, i + len(x)); 
        if x.ndim == 1: x = np.stack([x, x], 1)
        if j > i >= 0: o[i:j] += x[:j - i] * g * np.array([np.sqrt(1 - pan), np.sqrt(1 + pan)])
    def synth(s, notes, shape=0, uni=1, det=0, wide=.8, cut=2000, q=.8, env=0, fa=.002, fd=.2, fs=0, a=.003, d=.3, S=.7, r=.08, mode=4, sub=0, track=.3, pw=.5, pwm=0, noise=0, drive=0, vib=0, second=None, vel=1):
        """polyphonic. notes: (beat, length, midi or list, velocity). cut in Hz, env in octaves on top"""
        o = s.new()
        for e in notes:
            bt, ln, ms = e[0], e[1], e[2] if isinstance(e[2], (list, tuple, np.ndarray)) else [e[2]]; v = e[3] if len(e) > 3 else .85
            for m in ms:
                h = ln * s.b; n = int((h + r * 1.6 + .02) * sr); t = np.arange(n) / sr; f = np.full(n, float(mf(m))) * (1 + vib * .006 * np.sin(TAU * 5.3 * t) * np.clip((t - .2) / .3, 0, 1)); D = np.linspace(-det, det, uni) if uni > 1 else np.zeros(1); D = D * (1 + .12 * s.rng.normal(size=uni)); P = np.linspace(-wide, wide, uni) if uni > 1 else np.zeros(1); P = P[s.rng.permutation(uni)]
                w = np.full(n, pw) + pwm * np.sin(TAU * .37 * t + m); x = bank(f, D, s.rng.random(uni), P, shape, w)
                if second: x = x + second[1] * bank(f * 2 ** (second[2] / 12), D * .7, s.rng.random(uni), P, second[0], w)
                if sub: x = x + sub * np.sin(TAU * np.cumsum(f * .5) / sr)[:, None]
                if noise: x = x + noise * s.rng.normal(size=(n, 2))
                fe = adsr(n, fa, fd, fs, r, h); fc = cut * 2 ** (env * fe * (.55 + .45 * v / .85)) * (mf(m) / 261.6) ** track; x = svf(x, np.clip(fc, 20, 19000), q, mode)
                if drive: x = sat(x, drive)
                s.put(o, x * adsr(n, a, d, S, r, h)[:, None] * v, bt)
        return o
    def line(s, notes, shape=0, uni=1, det=0, wide=.5, cut=800, q=2., env=2., fd=.18, a=.004, r=.06, glide=.05, mode=4, S=.9, d=.4, drive=0, lfo=None, track=.3, vib=0, second=None, accent=1.4):
        """one voice that slides from note to note (basses, leads, acid)"""
        N = s.N; f = np.zeros(N); amp = np.zeros(N); fe = np.zeros(N); ns = sorted(notes, key=lambda e: e[0]); last = None; g = np.full(N, float(mf(ns[0][2])))
        for i, e in enumerate(ns):
            bt, ln, m = e[:3]; v = e[3] if len(e) > 3 else .85; p = int(s.at(bt) * sr); h = ln * s.b; nx = int(s.at(ns[i + 1][0]) * sr) if i + 1 < len(ns) else N; n = min(nx, p + int((h + r * 2) * sr)) - p; leg = last is not None and p - last < .012 * sr
            if n <= 0: continue
            f0 = g[p - 1] if p else mf(m); T = np.arange(N - p) / sr; gl = glide if leg or glide > .1 else .001; g[p:] = mf(m) + (f0 - mf(m)) * np.exp(-T / max(gl, 1e-4) * 3); w = adsr(n, a, d, S, r, h) * v; 
            if leg: k = min(n, int(.004 * sr)); w[:k] = np.linspace(amp[p - 1], w[k - 1], k)
            amp[p:p + n] = w; fe[p:p + n] = adsr(n, .002, fd, 0, r, h) * (accent if v > .95 else 1) * v / .85; last = p + int(h * sr)
        t = np.arange(N) / sr; g *= 1 + vib * .007 * np.sin(TAU * 5.6 * t); D = np.linspace(-det, det, uni) if uni > 1 else np.zeros(1); P = np.linspace(-wide, wide, uni) if uni > 1 else np.zeros(1); x = bank(g, D, s.rng.random(uni), P, shape, np.full(N, .5))
        if second: x += second[1] * bank(g * 2 ** (second[2] / 12), D * .8, s.rng.random(uni), P, second[0], np.full(N, .38))
        fc = cut * 2 ** (env * fe) * (g / 110) ** track; 
        if lfo is not None: fc = fc * 2 ** lfo(t / s.b)
        x = svf(x, np.clip(fc, 25, 18500), q, mode)
        if drive: x = sat(x, drive)
        return x * np.convolve(amp, np.ones(40) / 40, 'same')[:, None]
    def fm(s, notes, ratio=1., idx=3., idec=.25, isus=.2, a=.002, d=.4, S=.5, r=.05, fb=0, drive=0, ratio2=None, idx2=0, wob=None):
        o = s.new()
        for e in notes:
            bt, ln, m = e[:3]; v = e[3] if len(e) > 3 else .85; sp = e[4] if len(e) > 4 else 1.; h = ln * s.b; n = int((h + r * 2 + .01) * sr); t = np.arange(n) / sr; ph = TAU * float(mf(m)) * t; I = idx * sp * (isus + (1 - isus) * np.exp(-t / idec * 3)) * v
            if wob: I = I * (.5 + .5 * np.sin(TAU * wob * t / s.b - 1.5)) + .3
            md = np.sin(ph * ratio + (fb * np.sin(ph * ratio))) * I
            if ratio2: md = md + np.sin(ph * ratio2) * idx2 * sp
            x = np.sin(ph + md); x2 = np.sin(ph * 1.003 + md * .97); y = np.stack([x, x2], 1)
            if drive: y = sat(y, drive)
            s.put(o, y * adsr(n, a, d, S, r, h)[:, None] * v, bt)
        return o
    def talk(s, notes, uni=5, det=11):
        """a singing synth: buzz through a throat whose vowel moves. notes: (beat, len, midi, vel, 'ae') from one vowel to another"""
        F = {'a': (800, 1150, 2900), 'e': (400, 1900, 2600), 'i': (290, 2250, 3000), 'o': (450, 800, 2830), 'u': (325, 700, 2530), 'y': (300, 1700, 2400)}; o = s.new()
        for bt, ln, m, v, vw in notes:
            h = ln * s.b; n = int((h + .1) * sr); t = np.arange(n) / sr; f = mf(m) * (1 + .05 * np.exp(-t * 40)) * (1 + .006 * np.sin(TAU * 5.5 * t) * np.clip((t - .15) / .2, 0, 1)); x = bank(f, np.linspace(-det, det, uni), s.rng.random(uni), np.linspace(-.6, .6, uni), 0, np.full(n, .5)); u = np.clip(t / max(.06, h * .7), 0, 1) ** .7; y = np.zeros_like(x)
            for k, g in enumerate((1., .75, .38)): y += g * svf(x, F[vw[0]][k] + (F[vw[-1]][k] - F[vw[0]][k]) * u, 7. + 2 * k, 2)
            s.put(o, sat(y * 1.8, 1.4) * adsr(n, .012, .4, .85, .05, h)[:, None] * v, bt)
        return o
    def play(s, notes, prog, drums=False, bends=None, human=.006):
        """a recorded instrument"""
        M = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); M.tracks.append(tr); ch = 9 if drums else 0; ev = [(0, mido.Message('program_change', channel=ch, program=prog))] ; T = lambda b: int(round(s.at(b) / s.b * 960))
        for e in notes:
            v = e[3] if len(e) > 3 else .8
            for m in (e[2] if isinstance(e[2], (list, tuple)) else [e[2]]): j = s.rng.normal() * human / s.b; ev += [(max(0, T(e[0] + j)), mido.Message('note_on', channel=ch, note=int(m), velocity=int(np.clip(v * 127 + s.rng.normal() * 3, 1, 127)))), (T(e[0] + e[1] + j), mido.Message('note_off', channel=ch, note=int(m)))]
        for b, p in bends or []: ev.append((T(b), mido.Message('pitchwheel', channel=ch, pitch=int(p * 4096))))
        ev.sort(key=lambda x: (x[0], x[1].type != 'note_off')); tr.append(mido.MetaMessage('set_tempo', tempo=int(60e6 / s.bpm))); l = 0
        for k, m in ev: tr.append(m.copy(time=k - l)); l = k
        d = tempfile.mkdtemp(); M.save(d + '/a.mid'); subprocess.run(['fluidsynth', '-niq', '-R', '0', '-C', '0', '-g', '.7', '-r', str(sr), '-F', d + '/a.wav', SF2, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); x, _ = sf.read(d + '/a.wav', always_2d=True); o = s.new(); n = min(len(x), s.N); o[:n] = x[:n]; return o
    def hits(s, pats, bars, sound, g=1., pan=0., var=.08, start=0):
        """pats: list of 16-step strings, one a bar. X loud, x normal, o soft, . nothing. bars: which bars"""
        o = s.new(); V = {'X': 1., 'x': .78, 'o': .36}
        for k, b in enumerate(bars):
            p = pats[k % len(pats)].replace(' ', '')
            for i, c in enumerate(p):
                if c in V: x = sound(V[c]) if callable(sound) else sound; s.put(o, x, start + b * 4 + i * 4 / len(p), V[c] * g * (1 + s.rng.normal() * var), pan)
        return o
    # ---- the desk: every part is brought to the same loudness first, then set by ear-friendly numbers (dB below the mix)
    def add(s, stem, x, level, chain=None, hp=None, side=0., rev=0., dly=0., width=None, mono=None):
        w = x[:s.L].copy(); w[:s.N - s.L] += x[s.L:]; x = np.concatenate([w, w])   # what rings past the end comes back at the start, so the loop has no seam
        if hp: x = fx(x, HighpassFilter(hp), HighpassFilter(hp))
        if chain: x = fx(x, *chain)
        if width is not None: m = x.mean(1, keepdims=True); x = m + (x - m) * width
        if mono: lo = fx(x, LowpassFilter(mono)); x = x - lo + lo.mean(1, keepdims=True)
        l = loud(x); x = x * db(level - l) if l > -65 else x; d = s.stems.setdefault(stem, dict(dry=np.zeros((2 * s.L, 2)), rev=np.zeros((2 * s.L, 2)), dly=np.zeros((2 * s.L, 2))))
        if side: x = x * (1 - side * s.pump())[:, None]
        d['dry'] += x; d['rev'] += x * rev; d['dly'] += x * dly
    def pump(s):
        if not hasattr(s, '_p'):
            e = np.zeros(2 * s.L); w = int(min(.36, s.b * .92) * sr); c = (1 - np.linspace(0, 1, w)) ** 1.7; c[:60] *= np.linspace(0, 1, 60)
            for k in s.kicks:
                for q in (0, s.L): i = int(s.at(k) * sr) + q; j = min(2 * s.L, i + w); e[i:j] = np.maximum(e[i:j], c[:j - i])
            s._p = e
        return s._p
def fx(x, *p): return Pedalboard(list(p))(x.T.astype(np.float32), sr).T.astype(np.float64)
METER = pyln.Meter(sr)
def loud(x): 
    y = x if len(x) > sr else np.pad(x, ((0, sr), (0, 0))); v = METER.integrated_loudness(y); return v if np.isfinite(v) else -70
def room(size, damp=5200, pre=.018, seed=3):
    """a stereo hall made of dense noise that darkens as it dies"""
    r = np.random.default_rng(seed); n = int(size * 1.5 * sr); t = np.arange(n) / sr; x = r.normal(size=(n, 2)); o = np.zeros((n, 2)); 
    for lo, hi, k in ((180, 600, 1.), (600, 2000, .85), (2000, 5000, .6), (5000, 11000, .32)): b = fx(x, HighpassFilter(lo), LowpassFilter(min(hi, damp * 1.6))); o += b * np.exp(-t * 6.9 / (size * k))[:, None]
    o *= np.minimum(1, t / .012)[:, None]; p = int(pre * sr); o = np.concatenate([np.zeros((p, 2)), o]); return o / np.sqrt((o ** 2).sum(0)).max()
def convolve(x, ir): n = 1 << int(np.ceil(np.log2(len(x) + len(ir)))); return np.stack([np.fft.irfft(np.fft.rfft(x[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:len(x)] for c in (0, 1)], 1)
def echo(x, t, fb=.42, lo=350, hi=4200, n=6):
    o = np.zeros_like(x); y = x
    for k in range(1, n): y = fx(y, HighpassFilter(lo), LowpassFilter(hi))[:, ::-1]; d = int(k * t * sr); o[d:] += y[:-d] * fb ** (k - 1)
    return o
# tonal balance of finished electronic and rock records, in dB per octave band around 1 kHz: strong lows, a slow even fall to the top
BANDS = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 14000]; TARGET = dict(club=[3, 11.5, 9, 4.5, 2, 0, -2.5, -5, -8.5, -15], rock=[-2, 8, 8.5, 5, 2.5, 0, -1.5, -4, -9, -17], film=[2, 8.5, 8, 5.5, 3, 0, -3, -6.5, -11, -19], chill=[2, 10.5, 9.5, 5.5, 2.5, 0, -4, -7.5, -11.5, -19])
def spectrum(x):
    m = x.mean(1); P = np.zeros(8193); w = np.hanning(16384)
    for i in range(0, len(m) - 16384, 8192): P += np.abs(np.fft.rfft(m[i:i + 16384] * w)) ** 2
    f = np.fft.rfftfreq(16384, 1 / sr); v = np.array([10 * np.log10(P[(f >= c / 1.414) & (f < c * 1.414)].sum() + 1e-12) for c in BANDS]); return v - v[4:7].mean()
def balance(x, kind, most=5.):
    """nudges the whole mix towards that balance, never by more than a few dB"""
    for _ in range(4):
        d = np.clip(np.array(TARGET[kind], float) - np.mean(TARGET[kind][4:7]) - spectrum(x), -most, most) * .75; n = len(x); f = np.fft.rfftfreq(n, 1 / sr); g = np.interp(np.log2(np.maximum(f, 20)), np.log2(BANDS), d); G = db(g) * np.clip((f - 22) / 14, 0, 1); x = np.stack([np.fft.irfft(np.fft.rfft(x[:, c]) * G, n) for c in (0, 1)], 1)
    return x
def master(song, kind='club', rs=1.8, rlev=-3., dtime=.75, target=-12.5, glue=2.2, dirt=1.15, hook=0.):
    """adds the rooms, glues the parts, sets the balance and the loudness. Every stem goes through the same moves, so played together they are the finished mix"""
    ir = room(rs); O = {}; 
    for k, d in song.stems.items(): w = convolve(d['rev'], ir) * db(rlev) + (echo(d['dly'], dtime * song.b) if np.abs(d['dly']).max() > 0 else 0); w = w + (convolve(w * .25, ir) if np.abs(d['dly']).max() > 0 else 0); O[k] = d['dry'] + fx(w, HighpassFilter(170))
    tot = sum(O.values()); y = balance(tot, kind); G = np.fft.rfft(y.sum(1)) ; H = []   # the balance as one filter for all stems
    n = len(tot); f = np.fft.rfftfreq(n, 1 / sr); before, after = spectrum(tot), spectrum(y); lv = np.interp(np.log2(np.maximum(f, 20)), np.log2(BANDS), after - before); E = db(lv) * np.clip((f - 22) / 14, 0, 1); O = {k: np.stack([np.fft.irfft(np.fft.rfft(v[:, c]) * E, n) for c in (0, 1)], 1) for k, v in O.items()}; O = {k: wide(v) for k, v in O.items()}
    # the hook has to be heard: where it plays, it is as strong as everything else between 700 and 4500 Hz (never pushed by more than 5 dB)
    mid = {k: fx(v, HighpassFilter(700), LowpassFilter(4500)) for k, v in O.items()}; w = int(.4 * sr); P = {k: (v[:len(v) // w * w] ** 2).mean(1).reshape(-1, w).mean(1) for k, v in mid.items()}; act = P['top'] > np.percentile(P['top'], 90) * .12; lift = float(np.clip(hook - 10 * np.log10(P['top'][act].mean() / P['base'][act].mean()), -2, 5)); O['top'] = O['top'] * db(lift); print('hook lifted', round(lift, 1), 'dB'); tot = sum(O.values())
    g0 = db(-14 - loud(tot)); tot = tot * g0; c = fx(tot, Compressor(-15, glue, 18, 160)); c = sat(c * dirt, .9) / dirt; g1 = db(target - loud(c)); m = c * g1; m = np.where(np.abs(m) > .7, np.sign(m) * (.7 + .28 * np.tanh((np.abs(m) - .7) / .28)), m); m = m * min(1., .93 / np.abs(m).max()); m = m * min(1., db(target - loud(m)));
    gain = np.sqrt(sm(m ** 2) / (sm(tot ** 2) + 1e-9)); out = {k: (v * g0 * gain)[song.L:] for k, v in O.items()}; return m[song.L:], out
def wide(x, k=1.55): m = x.mean(1, keepdims=True); d = x - m; return m + d + fx(d, HighpassFilter(260)) * (k - 1)
def sm(p, w=.004): k = np.exp(-1 / (w * sr)); q = p.mean(1); from scipy.signal import lfilter; a = lfilter([1 - k], [1, -k], q); return (lfilter([1 - k], [1, -k], a[::-1])[::-1])[:, None]
# ---- drums ----
_S = {}
def smp(n, semis=0., cut=None):
    k = (n, semis, cut)
    if k not in _S: x, r = sf.read(KIT + n + '.flac', always_2d=True); on = np.argmax(np.abs(x).max(1) > .02 * np.abs(x).max()); x = x[max(0, on - 20):]; q = 2 ** (semis / 12); i = np.arange(0, len(x) - 1, q); x = np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1); x = x / np.abs(x).max(); x = x if cut is None else x[:int(cut * sr)] * np.minimum(1, np.linspace(1, 0, int(cut * sr))[:len(x)] * 6)[:, None]; _S[k] = x
    return _S[k]
SN = ['snare-opaque-normal-mic-rimshot2', 'snare-opaque-normal-mic-rimshot6', 'snare-opaque-normal-mic-rimshot7', 'snare-opaque-2mics_normal-shot1']; SG = ['snare-opaque-normal-mic-normal_shot2', 'snare-opaque-normal-mic-normal_shot3']; HC = ['hihat-closed-4', 'hihat-closed-6', 'hihat-closed-1']; KD = ['bassdrum-4mics-br-stereo-normal3', 'bassdrum-4mics-br-stereo-soft4']
def pick(L, semis=0., cut=None): return lambda v: smp(L[R.integers(len(L))], semis, cut)
def snare_real(semis=0., cut=None): return lambda v: smp(SN[R.integers(4)] if v > .5 else SG[R.integers(2)], semis, cut)
def kick(f0=48, f1=210, drop=32, dec=.30, click=.35, drive=1.8, L=.5):
    t = np.arange(int(L * sr)) / sr; f = f0 + (f1 - f0) * np.exp(-t * drop) + 900 * np.exp(-t * 260); x = np.sin(TAU * np.cumsum(f) / sr) * np.where(t < dec * .35, 1, np.exp(-(t - dec * .35) / dec * 3)); c = R.normal(size=len(t)) * np.exp(-t * 420) * click; x = sat(x + c, drive); return x * np.minimum(1, (L - t) / .03)
def clap(sn=0, bright=7500, dec=16):
    t = np.arange(int(.42 * sr)) / sr; n = R.normal(size=(len(t), 2)); e = sum(np.where(t >= o, np.exp(-(t - o) * k), 0) * g for o, k, g in ((0, 210, .8), (.0095, 210, .8), (.0195, 190, .9), (.029, dec, 1.))); x = fx(n * e[:, None], HighpassFilter(750), PeakFilter(1300, 7, 1.1), LowpassFilter(bright)); return x / np.abs(x).max()
def snare_syn(f=196, tone=.6, dec=15, bright=9000, snap=1.):
    t = np.arange(int(.4 * sr)) / sr; b = (np.sin(TAU * np.cumsum(f * (1 + .9 * np.exp(-t * 60))) / sr) + .5 * np.sin(TAU * f * 1.83 * t)) * np.exp(-t * 24) * tone; n = fx(R.normal(size=(len(t), 2)), HighpassFilter(1300), LowpassFilter(bright)) * (np.exp(-t * dec) + snap * np.exp(-t * 120))[:, None]; x = b[:, None] + n * .5; return sat(x / np.abs(x).max(), 1.8)
def hat_syn(dec=70, hp=8200):
    t = np.arange(int(min(.5, 5 / dec) * sr)) / sr; m = sum(np.sign(np.sin(TAU * f * t + i)) for i, f in enumerate((3203, 4457, 5219, 6551, 7919, 9341))) / 6; x = fx(np.stack([m + .8 * R.normal(size=len(t)), m + .8 * R.normal(size=len(t))], 1) * np.exp(-t * dec)[:, None], HighpassFilter(hp), HighpassFilter(hp)); return x / np.abs(x).max()
def sweep(secs, up=True, lo=300, hi=9000):
    n = int(secs * sr); u = np.linspace(0, 1, n) if up else np.linspace(1, 0, n); x = svf(R.normal(size=(n, 2)), lo * (hi / lo) ** u, 1.6, 2); return x * (u ** 2.2 if up else u ** 1.5)[:, None]
def impact(secs=3.): t = np.arange(int(secs * sr)) / sr; x = np.sin(TAU * np.cumsum(34 + 60 * np.exp(-t * 7)) / sr) * np.exp(-t * 2.2); n = fx(R.normal(size=(len(t), 2)), LowpassFilter(3500)) * np.exp(-t * 3.4)[:, None] * .35; return sat(x[:, None] + n, 1.6)
def amp(gain=26, mid=3, hi=4300): return [HighpassFilter(95), Distortion(gain), HighpassFilter(80), PeakFilter(420, -3, .9), PeakFilter(1700, mid, .8), PeakFilter(3100, 3, 1.2), LowpassFilter(hi), LowpassFilter(hi * 1.25), Compressor(-18, 3, 4, 90)]
def layer(*xs): n = max(len(x) for x, _ in xs); return sum(np.pad(x, ((0, n - len(x)), (0, 0))) * g for x, g in xs)
def steps(p, base=0): return [(base + i * .25, c) for i, c in enumerate(p.replace(' ', '')) if c != '.']
