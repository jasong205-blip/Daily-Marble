"""Background music from real tracks, when there are any in tools/daily-video/music/ (mp3, m4a, wav, ogg).
   Only add tracks you're allowed to use on YouTube and TikTok (YouTube Audio Library "no attribution", your own, or bought
   with a licence that covers social video). Picks one by SEED (a filename containing MOOD is preferred), starts at the first
   loud part (skips quiet intros), cuts to SECONDS, fades the ends and evens the loudness.
     python3 track.py OUT.wav SECONDS SEED [MOOD]      exit 3 = no tracks (the caller falls back to its own music)"""
import os, subprocess, sys
import numpy as np

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'music')
out, secs, seed = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
mood = (sys.argv[4] if len(sys.argv) > 4 else '').lower()
files = sorted(f for f in (os.listdir(HERE) if os.path.isdir(HERE) else []) if f.lower().endswith(('.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac')))
if not files: sys.exit(3)
pool = [f for f in files if mood and mood in f.lower()] or files
src = os.path.join(HERE, pool[seed % len(pool)])
# where it gets going: the first half second that's at least 80% as loud as the loudest part of the first minute
raw = subprocess.run(['ffmpeg', '-v', 'error', '-t', '60', '-i', src, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
win = 4000
rms = np.array([np.sqrt(np.mean(x[i:i + win] ** 2)) for i in range(0, max(0, len(x) - win), win)]) if len(x) > win else np.array([1.0])
start = float(np.argmax(rms >= 0.8 * rms.max()) * 0.5) if len(rms) else 0.0
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.strip() or 0)
if dur and start + secs > dur: start = max(0.0, dur - secs)
loop = ['-stream_loop', '-1'] if dur and dur < secs + 0.5 else []   # short loop tracks repeat
subprocess.run(['ffmpeg', '-y', '-v', 'error', *loop, '-ss', f'{start:.2f}', '-t', f'{secs:.2f}', '-i', src,
                '-af', f'afade=t=in:d=0.08,afade=t=out:st={max(0, secs - 0.3):.2f}:d=0.3,loudnorm=I=-16:TP=-1.5:LRA=11',
                '-ar', '44100', '-ac', '2', out], check=True)
print('music', os.path.basename(src), 'from', start)
