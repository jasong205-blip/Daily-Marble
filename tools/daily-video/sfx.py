"""Game sounds for the satisfying chase video, made from the frame events chase.js records:
   a pop for the first three finishers and a start beep (no checkpoint clicks, no rolling hum).
   usage: python3 sfx.py events.json out.wav"""
import json, sys, wave, numpy as np
ev = json.load(open(sys.argv[1])); sr = 44100; fps = 30; N = int(len(ev) / fps * sr) + sr
rng = np.random.default_rng(7); out = np.zeros(N)

def add(sig, at, g=1.0):
    i = int(at * sr)
    if i < 0 or i >= N: return
    j = min(N, i + len(sig)); out[i:j] += sig[:j - i] * g

# no rolling hum. It was a tone that followed the marble's speed, and it warbled into a "gobbling" voice-like sound. Like the game, only real events make sound.

def thud():
    n = int(0.35 * sr); t = np.arange(n) / sr
    return (np.sin(2 * np.pi * (95 - 40 * t / t[-1]) * t) * np.exp(-t / 0.09) + rng.standard_normal(n) * np.exp(-t / 0.02) * 0.5) * 0.9

def click(freq):
    n = int(0.012 * sr); t = np.arange(n) / sr
    s = rng.standard_normal(n) * np.exp(-t / 0.0018) * 0.6 + np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.004)
    return s

def pop():
    n = int(0.09 * sr); t = np.arange(n) / sr; f = 900 + 600 * (t / t[-1])
    s = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t / 0.03) * 0.7
    c = click(3200); s[:len(c)] += c * 0.4
    return s

def beep(f, d):
    n = int(d * sr); t = np.arange(n) / sr
    return np.sin(2 * np.pi * f * t) * np.minimum(1, t / 0.005) * np.exp(-t / (d * 0.6)) * 0.5

def whoosh():
    n = int(0.45 * sr); t = np.arange(n) / sr; x = rng.standard_normal(n)
    env = np.sin(np.pi * np.clip(t / 0.45, 0, 1)) ** 2
    out = np.zeros(n); c = np.concatenate([[0], np.cumsum(x)])
    for k in range(n):   # a band of noise whose smoothing window shrinks: the pitch rises
        w = max(2, int(60 - 55 * t[k] / t[-1])); a = max(0, k - w); out[k] = (c[k + 1] - c[a]) / (k + 1 - a)
    return out / (np.max(np.abs(out)) + 1e-9) * env * 0.8

def hit():
    n = int(0.9 * sr); t = np.arange(n) / sr
    return (np.sin(2 * np.pi * (70 - 35 * t) * t) * np.exp(-t / 0.25) + rng.standard_normal(n) * np.exp(-t / 0.04) * 0.4) * 0.95

def win():
    s = np.zeros(int(0.9 * sr))
    for k, m in enumerate([72, 76, 79, 84]):
        f = 440 * 2 ** ((m - 69) / 12); n = int(0.6 * sr); t = np.arange(n) / sr
        tone = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-t / 0.22) * 0.32
        i = int(k * 0.07 * sr); s[i:i + n] += tone[:len(s) - i]
    return s

def crowd(d=1.6, g=0.5):
    # a stadium swell: pink-ish noise in the voice band, rising then falling (no samples, so no licence questions)
    n = int(d * sr); t = np.arange(n) / sr; x = rng.standard_normal(n)
    b = np.cumsum(x); b -= np.convolve(b, np.ones(400) / 400, mode='same')      # roughly 100 Hz - 3 kHz
    b = b - np.concatenate([b[:1], b[:-1]]) * 0.6
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5 * (1 + 0.25 * np.sin(2 * np.pi * 5.5 * t))
    return b / (np.max(np.abs(b)) + 1e-9) * env * g

def braam():
    # a low brass "trailer hit": stacked sawtooth partials on A1, quick attack, long fall
    n = int(2.2 * sr); t = np.arange(n) / sr; s = np.zeros(n)
    for f0, a in ((55, 1.0), (82.4, 0.55), (110, 0.45), (164.8, 0.2)):
        for h in range(1, 9): s += a / h * np.sin(2 * np.pi * f0 * h * t + h)
    env = np.minimum(1, t / 0.04) * np.exp(-t / 0.9)
    return s / (np.max(np.abs(s)) + 1e-9) * env * 0.8

def tick():
    # a dry clock tick
    n = int(0.03 * sr); t = np.arange(n) / sr
    return (rng.standard_normal(n) * np.exp(-t / 0.002) * 0.5 + np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.004)) * 0.35

CUES = {'beep': lambda: beep(880, 0.16), 'go': lambda: beep(1320, 0.3), 'whoosh': whoosh, 'hit': hit, 'win': win,
        'crowd': lambda: crowd(1.6, 0.45), 'cheer': lambda: crowd(3.2, 0.7), 'braam': braam, 'tick': tick}

FIN, CR = [0, -9.0], [-9.0]
for i, e in enumerate(ev):
    t0 = i / fps
    if e.get('cue') in CUES: add(CUES[e['cue']](), t0, 1.0)
    if e.get('xcue') in CUES: add(CUES[e['xcue']](), t0, 1.0)   # a second sound on the same frame (talking formats)
    # no checkpoint ticks (with many marbles they turned into constant clicking); a pop only for the first 3 finishers
    if int(e.get('fin', 0)) > 0 and FIN[0] < 3 and t0 - FIN[1] > 0.25:
        add(pop(), t0, 0.6); FIN[0] += 1; FIN[1] = t0
    if e.get('crash') and t0 - CR[0] > 1.5: add(thud(), t0, min(1.0, 0.45 + e['crash'] / 80)); CR[0] = t0
    if i and ev[i - 1].get('t', 1) <= 0 < e.get('t', 0):
        add(beep(1320, 0.25), t0, 1.0)
    if i and ev[i - 1].get('t', 1) <= -0.6 < e.get('t', 0) <= 0:
        add(beep(880, 0.18), t0, 0.8)

fade = int(0.8 * sr); out[-fade:] *= np.linspace(1, 0, fade)
pk = np.max(np.abs(out)); out = out * (0.89 / pk if pk > 0.89 else 1.0)   # only ever turned down, never pumped up
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
print('sfx ok', round(N / sr, 1), 's')
