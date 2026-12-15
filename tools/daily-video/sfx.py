"""Game sounds for the satisfying chase video, made from the frame events chase.js records:
   a crisp click per checkpoint pass, a pop per finish and a start beep.
   usage: python3 sfx.py events.json out.wav"""
import json, sys, wave, numpy as np
ev = json.load(open(sys.argv[1])); sr = 44100; fps = 30; N = int(len(ev) / fps * sr) + sr
rng = np.random.default_rng(7); out = np.zeros(N)

def add(sig, at, g=1.0):
    i = int(at * sr)
    if i < 0 or i >= N: return
    j = min(N, i + len(sig)); out[i:j] += sig[:j - i] * g

# (no rumble: just clean clicks, pops and beeps; chase.js lays quiet lo-fi music underneath)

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

for i, e in enumerate(ev):
    t0 = i / fps
    for c in range(min(int(e.get('ev', 0)), 8)):            # many marbles through a gate = a cascade of ticks
        add(click(2600 + rng.uniform(-500, 700)), t0 + rng.uniform(0, 1 / fps), 0.55)
    for c in range(min(int(e.get('fin', 0)), 6)):
        add(pop(), t0 + rng.uniform(0, 1 / fps), 0.6)
    if i and ev[i - 1].get('t', 1) <= 0 < e.get('t', 0):
        add(beep(1320, 0.25), t0, 1.0)
    if i and ev[i - 1].get('t', 1) <= -0.6 < e.get('t', 0) <= 0:
        add(beep(880, 0.18), t0, 0.8)

fade = int(0.8 * sr); out[-fade:] *= np.linspace(1, 0, fade)
out = out / (np.max(np.abs(out)) + 1e-9) * 0.89
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
print('sfx ok', round(N / sr, 1), 's')
