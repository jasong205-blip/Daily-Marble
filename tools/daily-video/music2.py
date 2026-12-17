"""Original upbeat music, made from scratch (no samples, nothing copyrighted), for the short videos and the game.
   usage: python3 music2.py <style> <out.wav> [seconds] [seed]
   styles: sleigh (festive, bells, 150 bpm)  arcade (chiptune, 140 bpm)  drive (synthwave, 112 bpm)  glide (calm, 96 bpm)
   Without seconds it renders one seamless 16-bar loop (for the game)."""
import sys, wave, numpy as np
style = sys.argv[1]; outp = sys.argv[2]
secs = float(sys.argv[3]) if len(sys.argv) > 3 and float(sys.argv[3]) > 0 else 0
seed = int(sys.argv[4]) if len(sys.argv) > 4 else 3
rng = np.random.default_rng(seed); sr = 44100
BPM = {'sleigh': 150, 'arcade': 140, 'drive': 112, 'glide': 96, 'drift': 82, 'aurora': 88, 'lantern': 100}[style]
beat = 60 / BPM; bar = beat * 4
bars = 16 if not secs else int(np.ceil(secs / bar))
N = int(bars * bar * sr) + sr * 2
L = np.zeros(N); Rr = np.zeros(N); VERB = np.zeros(N)
mf = lambda m: 440 * 2 ** ((m - 69) / 12)
root = {'sleigh': 60 + int(rng.choice([0, 2, 5, 7])), 'arcade': 57 + int(rng.choice([0, 2, 3, 5])), 'drive': 57 + int(rng.choice([0, 2, -2])), 'glide': 60 + int(rng.choice([0, 2, 5])), 'drift': 57 + int(rng.choice([0, 2, 5])), 'aurora': 55 + int(rng.choice([0, 2, 4])), 'lantern': 64 + int(rng.choice([0, 2, 5]))}[style]
MINOR = style in ('drive',)
scale = [0, 2, 3, 5, 7, 8, 10] if MINOR else [0, 2, 4, 5, 7, 9, 11]
progs = ([[0, 5, 2, 6], [0, 3, 5, 4], [5, 3, 0, 4]] if MINOR else [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 4, 4]])
prog = progs[int(rng.integers(len(progs)))]
def chord(deg):  # triad + 7th on a scale degree, as MIDI notes
    return [root + scale[(deg + k) % 7] + 12 * ((deg + k) // 7) for k in (0, 2, 4, 6)]

def put(sig, t, g=1.0, pan=0.0, verb=0.0):
    i = int(t * sr)
    if i < 0 or i >= N: return
    j = min(N, i + len(sig)); s = sig[:j - i] * g
    L[i:j] += s * np.sqrt(0.5 * (1 - pan)); Rr[i:j] += s * np.sqrt(0.5 * (1 + pan)); VERB[i:j] += s * verb

def env(n, a, d):
    t = np.arange(n) / sr; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def bell(f, d=0.6):          # FM bell / celesta
    n = int(d * sr); t = np.arange(n) / sr; I = 2.2 * np.exp(-t * 6)
    return np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * 3.5 * f * t)) * env(n, .002, d * .35)
def pluck(f, d=0.35):        # bright pluck
    n = int(d * sr); t = np.arange(n) / sr
    s = sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (6 + h * 5)) / h for h in range(1, 7))
    return s * np.minimum(1, t / .002) * .6
def pulse(f, d, duty=0.25):  # chiptune square, softened
    n = int(d * sr); t = np.arange(n) / sr; ph = (f * t) % 1
    s = np.where(ph < duty, 1.0, -1.0); k = 6; s = np.convolve(s, np.ones(k) / k, 'same')
    return s * env(n, .003, d * 2) * np.where(t < d * .9, 1, 0.3) * .35
def tri(f, d):
    n = int(d * sr); t = np.arange(n) / sr; ph = (f * t) % 1
    return (4 * np.abs(ph - .5) - 1) * env(n, .004, d * 1.5) * .6
def saw(f, d, det=(0, .11, -.13), cut=10):
    n = int(d * sr); t = np.arange(n) / sr
    s = sum((2 * ((f * 2 ** (c / 12) * t + k * .3) % 1) - 1) for k, c in enumerate(det)) / len(det)
    s = np.convolve(s, np.ones(cut) / cut, 'same'); return s
def epiano(f, d):           # soft electric piano with a slow tremolo
    n = int(d * sr); t = np.arange(n) / sr
    return (np.sin(2 * np.pi * f * t) + .22 * np.sin(2 * np.pi * 2.003 * f * t) * np.exp(-t * 3)) * env(n, .02, d * .5) * (1 + .1 * np.sin(2 * np.pi * 4.2 * t))
def warmpad(f, d):          # slow-swelling, gently detuned pad
    n = int(d * sr); t = np.arange(n) / sr
    s = sum(np.sin(2 * np.pi * f * (1 + c) * t + k) for k, c in enumerate((0, .004, -.004, 1.0005))) / 4
    return s * np.minimum(1, t / (d * .35)) * np.minimum(1, (d - t) / (d * .3) + 1e-3)
def musicbox(f, d=1.4):     # music box: bright tine, slight inharmonic partial
    n = int(d * sr); t = np.arange(n) / sr
    return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * 3.9 * f * t) * np.exp(-t * 9) + .15 * np.sin(2 * np.pi * 6.1 * f * t) * np.exp(-t * 16)) * env(n, .002, d * .3)
def sub(f, d):
    n = int(d * sr); t = np.arange(n) / sr; return (np.sin(2 * np.pi * f * t) + .25 * np.sin(4 * np.pi * f * t)) * env(n, .005, d * .8)
def noise(n): return rng.standard_normal(n)
def hp(x):   return np.diff(np.concatenate([[0], x]))
def kick(g=1):
    n = int(.32 * sr); t = np.arange(n) / sr; f = 45 + 95 * np.exp(-t * 32)
    return np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 8) * g
def snare():
    n = int(.25 * sr); t = np.arange(n) / sr
    return (hp(noise(n)) * .55 * np.exp(-t * 18) + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .5)
def clap():
    n = int(.2 * sr); t = np.arange(n) / sr; e = np.zeros(n)
    for o in (0, .011, .022): e += np.exp(-np.clip(t - o, 0, None) * 60) * (t >= o)
    return hp(noise(n)) * e * .5
def hat(op=False):
    n = int((.16 if op else .045) * sr); t = np.arange(n) / sr
    return hp(hp(noise(n))) * np.exp(-t * (18 if op else 80)) * .3
def jingle():                # sleigh bells: a cluster of high inharmonic partials, shaken
    n = int(.18 * sr); t = np.arange(n) / sr; s = np.zeros(n)
    for f in rng.uniform(5200, 9800, 7): s += np.sin(2 * np.pi * f * t + rng.uniform(0, 6))
    return s * np.exp(-t * 26) * (1 + .5 * np.sin(2 * np.pi * 38 * t)) * .07

# ---- a melody built from a 2-bar motif, repeated and varied: that repetition is what makes it catchy ----
def motif(seedbar):
    r = np.random.default_rng(seed * 7 + seedbar)
    RH = [[0, 1, 1.5, 2, 3], [0, .5, 1, 2, 2.5, 3], [0, 1, 2, 2.5, 3.5], [0, .75, 1.5, 2, 3]]; rh = RH[int(r.integers(len(RH)))]
    steps = [int(r.integers(0, 4))]
    for _ in rh[1:]: steps.append(int(np.clip(steps[-1] + int(r.choice([-2, -1, -1, 1, 1, 2, 0])), 0, 6)))
    return list(zip(rh, steps))
M1, M2 = motif(1), motif(2)
def mel_notes(b):
    ph = b % 8; m = M1 if ph in (0, 1, 4, 5) else M2
    deg = prog[b % 4]; ch = chord(deg); out = []
    for k, (at, st) in enumerate(m):
        if ph in (3, 7) and k == len(m) - 1: st = 0  # land on the root at phrase ends
        note = ch[[0, 1, 2][st % 3]] + 12 * (st // 3) + 12
        out.append((at, note))
    if ph == 7: out = out[:-1] + [(out[-1][0], chord(prog[b % 4])[0] + 12)]
    return out

for b in range(bars):
    t0 = b * bar; deg = prog[b % 4]; ch = chord(deg); intro = b < 2 and bars > 8; brk = bars >= 16 and b % 16 in (12, 13)
    if style == 'sleigh':
        for k in range(8):   # bouncy octave bass on 8ths
            put(sub(mf(ch[0] - 24 + (12 if k % 2 else 0)), beat * .45), t0 + k * beat / 2, .42)
        if not intro and not brk:
            for k in range(4): put(kick(), t0 + k * beat, .7)
            for k in (1, 3): put(clap(), t0 + k * beat, .45, 0, .25)
        for k in range(16): put(jingle(), t0 + k * beat / 4 + (beat / 8 if k % 2 else 0) * .2, .7 if k % 4 == 0 else .4, .3)
        for k in range(4):   # bell chords on the off-beats
            for i, m in enumerate(ch[:3]): put(bell(mf(m + 12), .3), t0 + k * beat + beat / 2, .09, -.3 + .3 * i, .3)
        if not intro:
            for at, m in mel_notes(b): put(bell(mf(m + 12), .55), t0 + at * beat, .26, .1, .35); put(pluck(mf(m), .3), t0 + at * beat, .12, -.1, .2)
    elif style == 'arcade':
        for k in range(8): put(tri(mf(ch[0] - 24 + (7 if k % 4 == 2 else 0)), beat * .45), t0 + k * beat / 2, .55)
        for k in range(16): put(pulse(mf(ch[k % 3] + 12), beat / 4 * .9, .125), t0 + k * beat / 4, .1, (-.4 if k % 2 else .4))
        if not intro and not brk:
            for k in range(4): put(kick(.9), t0 + k * beat, .65)
            for k in (1, 3): put(snare(), t0 + k * beat, .4, 0, .15)
            for k in range(8): put(hat(), t0 + k * beat / 2 + beat / 4, .32, .2)
        if not intro:
            for at, m in mel_notes(b): put(pulse(mf(m + 12), beat * .5, .5), t0 + at * beat, .3, 0, .2)
    elif style == 'drive':
        pad = sum(saw(mf(m), bar, cut=40) for m in ch) / 3
        g = np.where((np.arange(len(pad)) / sr) % (beat / 2) < beat * .35, 1, .45)   # gated pad
        put(pad * g * np.minimum(1, np.arange(len(pad)) / (sr * .05)), t0, .16, 0, .5)
        for k in range(8): put(saw(mf(ch[0] - 24), beat * .45, (0, .05), 30) * env(int(beat * .45 * sr), .003, .2), t0 + k * beat / 2, .5)
        if not intro and not brk:
            for k in range(4): put(kick(), t0 + k * beat, .75)
            for k in (1, 3): put(snare(), t0 + k * beat, .4, 0, .6)
            for k in range(8): put(hat(k % 2 == 1), t0 + k * beat / 2, .22, .25)
        if not intro and b % 8 >= 2:
            for at, m in mel_notes(b): put(saw(mf(m), beat * .7, (0, .08, -.08), 6) * env(int(beat * .7 * sr), .01, .4), t0 + at * beat, .2, .15, .55)
    elif style == 'drift':   # calm lo-fi piano, brushed beat
        if b % 2 == 0:
            for i, m in enumerate(ch): put(epiano(mf(m), bar * 1.9), t0 + i * .025, .1, -.3 + .2 * i, .35)
        put(sub(mf(ch[0] - 12), bar * .8), t0, .32); put(sub(mf(ch[2] - 12), beat * 1.5), t0 + beat * 2.5, .2)
        if not intro:
            for k in range(4):
                if k in (0, 2): put(kick(.5), t0 + k * beat + (beat * .5 if k == 2 and b % 2 else 0), .4)
                if k in (1, 3): put(hp(noise(int(.18 * sr))) * env(int(.18 * sr), .002, .05) * .35, t0 + k * beat, .5, 0, .3)
            for k in range(8): put(hat(), t0 + k * beat / 2 + (beat * .08 if k % 2 else 0), .2, .3)
            if b % 8 >= 4:
                for at, m in mel_notes(b): put(epiano(mf(m), beat * 1.6), t0 + at * beat, .12, .2, .45)
    elif style == 'aurora':  # warm pads and a slow arpeggio, no drums
        put(sum(warmpad(mf(m), bar * 1.02) for m in ch) / 3, t0, .22, 0, .7)
        put(sub(mf(ch[0] - 12), bar * .95), t0, .28)
        for k in range(8):
            m = ch[[0, 1, 2, 3, 2, 1, 2, 0][k]] + 12
            put(pluck(mf(m), .6), t0 + k * beat / 2, .1, (-.5 if k % 2 else .5), .6)
        if not intro and b % 4 >= 2:
            for at, m in mel_notes(b): put(bell(mf(m), 1.2), t0 + at * beat, .08, 0, .8)
    elif style == 'lantern':  # music box over soft chords
        for i, m in enumerate(ch[:3]): put(warmpad(mf(m - 12), bar * 1.02), t0, .07, -.3 + .3 * i, .5)
        put(sub(mf(ch[0] - 24), bar * .9), t0, .25)
        for k in (0, 1.5, 3): put(musicbox(mf(ch[int(k * 2) % 3] + 12), 1.0), t0 + k * beat, .08, .3, .4)
        if not intro:
            for at, m in mel_notes(b): put(musicbox(mf(m + 12)), t0 + at * beat, .17, -.1, .45)
    else:   # glide: calm, for the menu
        for i, m in enumerate(ch): put(bell(mf(m), 1.6), t0 + i * .03, .1, -.4 + .3 * i, .6)
        put(sub(mf(ch[0] - 12), bar * .9), t0, .35)
        if not intro:
            for k in range(4): put(kick(.6), t0 + k * beat, .35 if k % 2 == 0 else 0)
            for k in range(8): put(hat(), t0 + k * beat / 2, .3, .3)
            for at, m in mel_notes(b): put(pluck(mf(m), .5), t0 + at * beat, .2, .2, .5)

# ---- room: a short reverb from decaying noise (FFT convolution) ----
ir_n = int(1.1 * sr); t = np.arange(ir_n) / sr; ir = rng.standard_normal(ir_n) * np.exp(-t * 4.5); ir /= np.sqrt(np.sum(ir ** 2))
nfft = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(VERB, nfft) * np.fft.rfft(ir, nfft), nfft)[:N] * .5
L += wet; Rr += np.roll(wet, int(.011 * sr))
total = int(bars * bar * sr)
if secs:
    L, Rr = L[:int(secs * sr)], Rr[:int(secs * sr)]
else:   # seamless loop: fold the tail back onto the start
    for X in (L, Rr): X[:N - total] += X[total:N]
    L, Rr = L[:total], Rr[:total]
st = np.stack([L, Rr], 1); st = np.tanh(st / (np.max(np.abs(st)) + 1e-9) * 1.3) * .89
fi = int(.03 * sr); st[:fi] *= np.linspace(0, 1, fi)[:, None]
w = wave.open(outp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((st * 32767).astype(np.int16).tobytes()); w.close()
print('music', style, round(len(st) / sr, 1), 's')
