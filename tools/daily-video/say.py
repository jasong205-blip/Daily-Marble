"""Narrator for the talking video: Kokoro text-to-speech (Apache 2.0 model, run with kokoro-onnx).
   usage: python3 say.py <out.wav> <voice> <text...>   Env KOKORO_DIR = folder with kokoro-v1.0.onnx and voices-v1.0.bin"""
import os, sys, soundfile as sf
from kokoro_onnx import Kokoro
d = os.environ.get('KOKORO_DIR', 'voice')
k = Kokoro(os.path.join(d, 'kokoro-v1.0.onnx'), os.path.join(d, 'voices-v1.0.bin'))
s, sr = k.create(' '.join(sys.argv[3:]), voice=sys.argv[2], speed=float(os.environ.get('VOICE_SPEED', '1.1')), lang='en-us')
sf.write(sys.argv[1], s, sr)
