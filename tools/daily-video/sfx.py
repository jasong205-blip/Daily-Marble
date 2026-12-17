"""Game sounds for the satisfying chase video, made from the frame events chase.js records:
   a pop for the first three finishers and a start beep (no checkpoint clicks).
   usage: python3 sfx.py events.json out.wav"""
import json, sys, wave, numpy as np
ev = json.load(open(sys.argv[1])); sr = 44100; fps = 30; N = int(len(ev) / fps * sr) + sr
rng = np.random.default_rng(7); out = np.zeros(N)

def add(sig, at, g=1.0):
    i = int(at * sr)
    if i < 0 or i >= N: return
    j = min(N, i + len(sig)); out[i:j] += sig[:j - i] * g

# rolling: a soft low rumble that follows the marble's speed ('v', m/s, per frame) when the video records it
vs = np.array([float(e.get('v', 0) or 0) for e in ev])
if vs.any():
    env = np.interp(np.arange(N) / sr, np.arange(len(vs)) / fps, np.clip(vs / 55, 0, 1.2)) if len(vs) > 1 else np.zeros(N)
    noise = rng.standard_normal(N); k = int(sr / 180)                    # brown-ish noise, low-passed by a moving average
    rum = np.convolve(np.cumsum(noise) - np.convolve(np.cumsum(noise), np.ones(4000) / 4000, 'same'), np.ones(k) / k, 'same')
    rum = rum / (np.max(np.abs(rum)) + 1e-9)
    t = np.arange(N) / sr; rum += 0.25 * np.sin(2 * np.pi * (38 + 0.9 * np.interp(t, np.arange(len(vs)) / fps, vs)) * t)
    out += rum * env * 0.16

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

CUES = {'beep': lambda: beep(880, 0.16), 'go': lambda: beep(1320, 0.3), 'whoosh': whoosh, 'hit': hit, 'win': win}

FIN, CR = [0, -9.0], [-9.0]
for i, e in enumerate(ev):
    t0 = i / fps
    if e.get('cue') in CUES: add(CUES[e['cue']](), t0, 1.0)
    # no checkpoint ticks (with many marbles they turned into constant clicking); a pop only for the first 3 finishers
    if int(e.get('fin', 0)) > 0 and FIN[0] < 3 and t0 - FIN[1] > 0.25:
        add(pop(), t0, 0.6); FIN[0] += 1; FIN[1] = t0
    if e.get('crash') and t0 - CR[0] > 1.5: add(thud(), t0, min(1.0, 0.45 + e['crash'] / 80)); CR[0] = t0
    if i and ev[i - 1].get('t', 1) <= 0 < e.get('t', 0):
        add(beep(1320, 0.25), t0, 1.0)
    if i and ev[i - 1].get('t', 1) <= -0.6 < e.get('t', 0) <= 0:
        add(beep(880, 0.18), t0, 0.8)

fade = int(0.8 * sr); out[-fade:] *= np.linspace(1, 0, fade)
out = out / (np.max(np.abs(out)) + 1e-9) * 0.89
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
print('sfx ok', round(N / sr, 1), 's')
