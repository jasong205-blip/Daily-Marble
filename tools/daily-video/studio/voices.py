"""Records every line of a script in one go (Kokoro text-to-speech, Apache 2.0, free for commercial use).
   python3 voices.py lines.json OUTDIR     lines.json: [{"id","text","voice","speed"}]  ->  OUTDIR/<id>.wav (silence trimmed) and OUTDIR/voices.json {id: seconds}
   Env: KOKORO_DIR"""
import json, os, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
d = os.environ['KOKORO_DIR']; k = Kokoro(os.path.join(d, 'kokoro-v1.0.onnx'), os.path.join(d, 'voices-v1.0.bin')); out = {}
for l in json.load(open(sys.argv[1])):
    s, sr = k.create(l['text'], voice=l.get('voice', 'am_fenrir'), speed=l.get('speed', 1.1) / l.get('lift', 1.0), lang='en-gb' if l.get('voice', '')[:1] == 'b' else 'en-us')
    # excitement: the voice goes up a little, the way people do when it gets close (faster playback of a slower take, so the pace stays right)
    q = l.get('lift', 1.0)
    if q > 1.005: s = np.interp(np.arange(0, len(s) - 1, q), np.arange(len(s)), s)
    a = np.abs(s); on = np.where(a > a.max() * .02)[0]; s = s[max(0, on[0] - int(.02 * sr)):on[-1] + int(.06 * sr)]
    sf.write(os.path.join(sys.argv[2], l['id'] + '.wav'), s, sr); out[l['id']] = len(s) / sr
json.dump(out, open(os.path.join(sys.argv[2], 'voices.json'), 'w'))
