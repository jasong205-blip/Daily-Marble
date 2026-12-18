"""Contact sheets of the posted videos, so they can be reviewed without downloading them:
   for each video in daily/<date>/videos.json: <mode>-start.jpg (first 3 s), <mode>-all.jpg (12 frames across it),
   and info.json (length of each). Usage: python3 sheets.py OUTDIR DATE [DATE...]   (public bucket, no keys)"""
import json, os, subprocess, sys, urllib.request
BASE = 'https://bqfsordkbbfsdnuyqwtd.supabase.co/storage/v1/object/public/daily'
out = sys.argv[1]
for day in sys.argv[2:]:
    try:
        with urllib.request.urlopen(f'{BASE}/{day}/videos.json', timeout=30) as r: man = json.loads(r.read())
    except Exception as e: print('no videos for', day, e); continue
    d = os.path.join(out, day); os.makedirs(d, exist_ok=True); info = {}
    for v in man.get('videos', []):
        mode, url = v.get('mode'), v.get('url')
        if not url: continue
        mp4 = f'/tmp/{day}-{mode}.mp4'
        try: urllib.request.urlretrieve(url, mp4)
        except Exception as e: print('download failed', mode, e); continue
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], capture_output=True, text=True).stdout.strip() or 0)
        info[mode] = {'seconds': round(dur, 1), 'title': v.get('title'), 'caption': v.get('caption')}
        def sheet(times, name, cols):
            frames = []
            for i, t in enumerate(times):
                f = f'/tmp/{day}-{mode}-{i}.jpg'
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{t:.2f}', '-i', mp4, '-frames:v', '1', '-vf', 'scale=270:480', f], check=False)
                if os.path.exists(f): frames.append(f)
            if not frames: return
            ins = sum([['-i', f] for f in frames], [])
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', ''.join(f'[{i}:v]' for i in range(len(frames))) + f'hstack=inputs={len(frames)}' if len(frames) > 1 else 'null',
                            '-q:v', '4', os.path.join(d, f'{mode}-{name}.jpg')], check=False)
        sheet([0, 0.4, 0.8, 1.3, 2.0, 3.0], 'start', 6)
        sheet([dur * k / 12 for k in range(12)], 'all', 12)
        print('sheets', day, mode, dur)
    json.dump(info, open(os.path.join(d, 'info.json'), 'w'), indent=2)
