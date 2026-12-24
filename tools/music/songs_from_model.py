"""python gen.py MODEL_DIR JOBS.json   JOBS: [{name, prompt, bpm, key, secs, seed, steps, cfg, shift, lyrics}]"""
import sys, json, time, torch, numpy as np, soundfile as sf, os
from diffusers import AceStepPipeline
torch.set_num_threads(4); t = time.time(); p = AceStepPipeline.from_pretrained(sys.argv[1], torch_dtype=torch.bfloat16, low_cpu_mem_usage=True); p.vae.to(torch.float32) if os.environ.get('VF') else None; p.set_progress_bar_config(disable=True); print('loaded', round(time.time() - t), 's', flush=True); os.makedirs('raw', exist_ok=True)
for j in json.load(open(sys.argv[2])):
    f = f"raw/{j['name']}.wav"
    if os.path.exists(f): continue
    t = time.time(); a = p(prompt=j['prompt'], lyrics=j.get('lyrics', '[Instrumental]'), audio_duration=float(j['secs']), num_inference_steps=j.get('steps', 8), guidance_scale=j.get('cfg', 1.0), shift=j.get('shift', 3.0), bpm=j.get('bpm'), keyscale=j.get('key'), timesignature='4', generator=torch.Generator().manual_seed(j['seed'])).audios[0]
    a = a.float().cpu().numpy().T; sf.write(f, a / max(1, np.abs(a).max() / .97), 48000, subtype='FLOAT'); print(j['name'], round(time.time() - t), 's', a.shape, flush=True)
