"""The commentary. Every line is recorded several times by an expressive open voice model (Chatterbox Turbo, MIT licence, free), listened to by a speech recogniser, and the best take is kept:
   first of all the right words and numbers, then the liveliest one. The recogniser also says when each word is spoken, so the subtitles are on the voice.
     python3 voices2.py lines.json OUTDIR      lines.json: [{id, text, voice, mood, takes}]  ->  OUTDIR/<id>.wav, OUTDIR/voices.json {id: {secs, words: [[start, end], ...], heard, ok}}
   Env: CB_DIR (models: onnx/, tokenizer.json, fw/ = faster-whisper base.en), KOKORO_DIR (the plain voice that steps in)
   The hosts are leo, max and mia. Each has four short acting samples (hosts/<name>-<mood>.ogg): hype, fun, tense, dry. A line is spoken in the mood of the sample it is given.
   The samples were made here with the model's own open demo voice (MIT), acting, pitched up or down into three people. Nobody else's voice is imitated
   A line that never comes out right is said by Kokoro instead, so a film never waits for a voice."""
import json, os, re, subprocess, sys, difflib, numpy as np, soundfile as sf, onnxruntime as ort
from tokenizers import Tokenizer
D, O = os.environ['CB_DIR'], sys.argv[2]; os.makedirs(O, exist_ok=True); so = ort.SessionOptions(); so.intra_op_num_threads = int(os.environ.get('TH', os.cpu_count() or 4))
S = lambda n: ort.InferenceSession(f'{D}/onnx/{n}_q4.onnx', so, providers=['CPUExecutionProvider'])
enc, emb, lm, dec = S('speech_encoder'), S('embed_tokens'), S('language_model'), S('conditional_decoder'); tok = Tokenizer.from_file(D + '/tokenizer.json'); REF = {}
WAKE = "Oh no way! No way! Did you see that? It just went straight through the middle, and nobody saw it coming! Come on, come on, it's right there! What a finish! I can't believe that actually worked!"
def kok(text, voice, speed=1.1, lift=1.0):
    global K
    if 'K' not in globals():
        from kokoro_onnx import Kokoro
        v = os.environ['KOKORO_DIR']; K = Kokoro(v + '/kokoro-v1.0.onnx', v + '/voices-v1.0.bin')
    s, sr = K.create(text, voice=voice, speed=speed / lift, lang='en-gb' if voice[0] == 'b' else 'en-us'); return (np.interp(np.arange(0, len(s) - 1, lift), np.arange(len(s)), s) if lift > 1.005 else s).astype(np.float32), sr
def ref(v):
    if v not in REF:
        f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hosts', v + '.ogg')
        if os.path.exists(f): a, sr = sf.read(f, dtype='float32')
        else: a, sr = kok(WAKE, v.split('-')[0] if '_' in v else 'am_fenrir', 1.12, 1.07)
        assert sr == 24000; REF[v] = enc.run(None, {'audio_values': a[None, :int(9.5 * sr)]})
    return REF[v]
def say(text, v, seed, temp=.8, top=.95, pen=1.2):
    rng = np.random.default_rng(seed); cond, pt, se, sfe = ref(v); e = np.concatenate((cond, emb.run(None, {'input_ids': np.array([tok.encode(text).ids], np.int64)})[0]), 1); P = {i.name: np.zeros([1, 16, 0, 64], np.float16 if 'float16' in i.type else np.float32) for i in lm.get_inputs() if 'past' in i.name}
    n = e.shape[1]; m = np.ones((1, n), np.int64); pos = np.arange(n)[None].astype(np.int64); G = [6561]
    for _ in range(420):
        o = lm.run(None, dict(inputs_embeds=e, attention_mask=m, position_ids=pos, **P)); l = o[0][0, -1].astype(np.float64); u = np.unique(G); l[u] = np.where(l[u] < 0, l[u] * pen, l[u] / pen); l /= temp; q = np.argsort(-l)[:1000]; p = np.exp(l[q] - l[q[0]]); p /= p.sum(); j = int(np.searchsorted(np.cumsum(p), top)) + 1; p = p[:j] / p[:j].sum(); t = int(q[rng.choice(len(p), p=p)]); G.append(t)
        if t == 6562: break
        e = emb.run(None, {'input_ids': np.array([[t]], np.int64)})[0]; m = np.ones((1, m.shape[1] + 1), np.int64); pos = pos[:, -1:] + 1
        for i, k in enumerate(P): P[k] = o[1 + i]
    g = np.array([[x for x in G[1:] if x < 6561]], np.int64); return dec.run(None, dict(speech_tokens=np.concatenate([pt, g, np.full((1, 3), 4299, np.int64)], 1), speaker_embeddings=se, speaker_features=sfe))[0].squeeze()
from faster_whisper import WhisperModel
W = WhisperModel(D + '/fw', device='cpu', compute_type='int8', cpu_threads=so.intra_op_num_threads)
ONE = dict(zip('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(), range(20))); TEN = dict(zip('twenty thirty forty fifty sixty seventy eighty ninety'.split(), range(20, 100, 10)))
bare = lambda w: re.sub(r"[^a-z0-9.]", '', w.lower().replace('’', "'")).strip('.')
def norm(ws):
    """words -> the same words with every number as digits, so 'thirty five point three' and '35.3' are equal"""
    ws = re.sub(r'(^| )\.(?=\d)', r'\g<1>0.', re.sub(r'(?<=\d) +(?=\.\d)', '', ' '.join(ws))).split()   # '19 .67' is one number
    o, i = [], 0; ws = [re.sub(r"(?<=\w)[’']s\b", ' is', re.sub(r"(?<=\w)[’']re\b", ' are', w)) for w in ws]; ws = [x for w in ws for x in re.sub(r'(?<=\w)-(?=\w)', ' ', w).split()]; ws = [bare(w) for w in ws]; ws = [w for w in ws if w]
    while i < len(ws):
        w = ws[i]
        if w == 'point' and i + 1 < len(ws) and ws[i + 1] in ONE:   # 'point one three' is 0.13
            s = '0.'; i += 1
            while i < len(ws) and ws[i] in ONE and ONE[ws[i]] < 10: s += str(ONE[ws[i]]); i += 1
            o.append(s)
        elif w in ONE or w in TEN:
            v = 0
            if w in TEN: v = TEN[w]; i += 1; (v := v + ONE[ws[i]]) and (i := i + 1) if i < len(ws) and ws[i] in ONE and 0 < ONE[ws[i]] < 10 else None
            else: v = ONE[w]; i += 1
            if i < len(ws) and ws[i] == 'hundred':
                v *= 100; i += 1
                if i < len(ws) and ws[i] == 'and': i += 1
                if i < len(ws) and ws[i] in TEN: v += TEN[ws[i]]; i += 1
                if i < len(ws) and ws[i] in ONE: v += ONE[ws[i]]; i += 1
            s = str(v)
            if i < len(ws) and ws[i] == 'point' and i + 1 < len(ws) and ws[i + 1] in ONE:
                s += '.'; i += 1
                while i < len(ws) and ws[i] in ONE and ONE[ws[i]] < 10: s += str(ONE[ws[i]]); i += 1
            o.append(s)
        else: o.append({'kilometers': 'kilometres', 'meters': 'metres', 'meter': 'metre', 'okay': 'ok', 'gonna': 'going', 'colour': 'color', 'around': 'round', 'see': 'c', 'sea': 'c', 'be': 'b', 'bee': 'b', 'alright': 'right', 'hey': 'a', 'eh': 'a', 'math': 'maths', 'their': 'there', 'til': 'until', 'sec': 'second', 'secs': 'seconds'}.get(w, w)); i += 1
    o = [w for w in o if w not in ('uh', 'um', 'oh', 'ooh', 'ah', 'hmm', 'mm', 'huh', 'whoa', 'ha', 'haha')]      # sounds, not words: the recogniser writes them or leaves them out
    o = [w for i, w in enumerate(o) if not i or w != o[i - 1] or w[0].isdigit()]      # 'no no no' may be heard as two or four
    j = 0
    while j + 1 < len(o):   # "one seventy three" is heard as 173
        if o[j].isdigit() and 0 < int(o[j]) < 10 and o[j + 1].split('.')[0].isdigit() and 10 <= float(o[j + 1]) < 100 and '.' not in o[j]: o[j:j + 2] = [o[j] + o[j + 1]]
        else: j += 1
    return o
def same(want, got):
    """'four' and 'for', 'two' and 'to', 'one' and 'won' sound the same: where a number is missing and its twin was heard, that is the number"""
    got = list(got)
    for d, tw in (('4', ('for', 'fore')), ('2', ('to', 'too')), ('1', ('won',)), ('8', ('ate',))):
        for _ in range(want.count(d) - got.count(d)):
            k = next((i for i, w in enumerate(got) if w in tw and want.count(w) < got.count(w)), None)
            if k is None: break
            got[k] = d
    return got
def hear(a, sr):
    import librosa
    x = librosa.resample(np.asarray(a, np.float32), orig_sr=sr, target_sr=16000); L = [w for s in W.transcribe(x, language='en', beam_size=3, word_timestamps=True, condition_on_previous_text=False)[0] for w in (s.words or [])]; return [(w.word.strip(), w.start, w.end) for w in L]
def lively(a, sr):
    import librosa
    x = librosa.resample(np.asarray(a, np.float32), orig_sr=sr, target_sr=16000); f = librosa.yin(x, fmin=65, fmax=520, sr=16000, frame_length=1024, hop_length=320); r = librosa.feature.rms(y=x, frame_length=1024, hop_length=320)[0]; n = min(len(f), len(r)); f = f[:n][(r[:n] > r.max() * .12) & (f[:n] < 500)]
    return float(np.percentile(12 * np.log2(f / np.median(f)), 92) - np.percentile(12 * np.log2(f / np.median(f)), 8)) if len(f) > 12 else 0.0
def trim(s, sr): a = np.abs(s); on = np.where(a > a.max() * .025)[0]; return s[max(0, on[0] - int(.02 * sr)):on[-1] + int(.07 * sr)]
def tight(s, sr, chars, mood):
    """the breath between two words is cut to a sixth of a second, and a slow delivery is lifted a little (the pitch stays): friends at a race don't leave gaps"""
    w = int(.01 * sr); n = len(s) // w; e = np.sqrt((s[:n * w].reshape(n, w) ** 2).mean(1)); q = e < e.max() * .035; o, i = [], 0; keep = 22 if mood == 'dry' else 15
    while i < n:
        j = i
        while j < n and q[j] == q[i]: j += 1
        a, b = i * w, j * w
        if q[i] and j - i > keep: h = keep * w // 2; f = np.linspace(1, 0, w); x = s[a:a + h].copy(); y = s[b - h:b].copy(); x[-w:] *= f; y[:w] *= f[::-1]; o += [x, y]
        else: o.append(s[a:b])
        i = j
    s = np.concatenate(o + [s[n * w:]]); k = min(1.18 if mood in ('hype', 'fun') else 1.12, 17 / max(1, chars / (len(s) / sr)))
    if k > 1.03: s = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', f'atempo={k:.3f}', '-f', 'f32le', '-'], input=s.astype(np.float32).tobytes(), capture_output=True, check=True).stdout, np.float32).copy()
    return s
def times(words, H, secs):
    """when every written word is said: matched to what was heard; in between (numbers, mostly) shared out by length"""
    e = [bare(w) for w in words]; h = [bare(w[0]) for w in H]; T = [None] * len(e)
    for b in difflib.SequenceMatcher(None, e, h, autojunk=False).get_matching_blocks():
        for k in range(b.size): T[b.a + k] = [H[b.b + k][1], H[b.b + k][2]]
    i = 0
    while i < len(T):
        if T[i]: i += 1; continue
        j = i
        while j < len(T) and not T[j]: j += 1
        a = T[i - 1][1] if i else (H[0][1] if H else 0); b = T[j][0] if j < len(T) else (max(a + .1, H[-1][2]) if H else secs); L = [len(x) + 1.5 for x in e[i:j]]; c = a
        for k in range(i, j): d = (b - a) * L[k - i] / sum(L); T[k] = [c, c + d]; c += d
        i = j
    return [[round(max(0, x), 3), round(max(0, y), 3)] for x, y in T]
out = {}
plain = lambda t: re.sub(r'\b[A-Z]{2,}\b', lambda m: m[0].capitalize() if not re.search(r'\w\W*$', t[:m.start()]) else m[0].lower(), t)      # words in capitals are spelled out or bent by the voice
for l in json.load(open(sys.argv[1])):
    l['text'] = plain(l['text'])
    want = norm(re.sub(r'\[[a-z ]+\]', '', l['text']).split()); best = None; who = l.get('voice', 'leo') + '-' + (l.get('mood') or 'fun'); warm = {'hype': .9, 'fun': .85, 'tense': .8, 'dry': .7}.get(l.get('mood'), .8)
    for k in range(l.get('takes', 3) + 5):      # three takes, five more if none of them is right
        if k >= l.get('takes', 3) and best and best[0] > (.985 if k < l.get('takes', 3) + 2 else .93): break
        try: a = trim(say(l['text'], who, 11 + k * 7 + sum(map(ord, l['id'] + l['text'])) % 997, warm), 24000); a = tight(a, 24000, len(' '.join(want)), l.get('mood'))
        except Exception as e: print('take failed', l['id'], e); continue
        secs = len(a) / 24000; H = hear(a, 24000); got = norm([w[0] for w in H]); got = same(want, got); r = difflib.SequenceMatcher(None, want, got, autojunk=False).ratio(); nums = lambda q: [x for x in q if any(c.isdigit() for c in x)]; c = difflib.SequenceMatcher(None, ''.join(want), ''.join(got), autojunk=False).ratio(); r = 1.0 if c > .97 else max(r, c - .06)      # 'good night' is 'goodnight'
        r -= .5 * (nums(want) != nums(got))
        pace = len(' '.join(want)) / max(.3, secs); fun = lively(a, 24000); score = r * 100 + (min(24, fun) * .5 if l.get('mood') != 'dry' else -abs(fun - 13) * .3) - max(0, 11 - pace) * 1.5 - max(0, pace - 24) * 2; print(f"  {l['id']} take {k + 1}: right {r:.2f} pitch {fun:.0f} pace {pace:.0f} {secs:.1f}s | {' '.join(w[0] for w in H)}")
        if not best or (r > .985, score) > (best[0] > .985, best[1]): best = (r, score, a, H, secs)
    if not best or best[0] < .9: a, sr = kok(re.sub(r'\[[a-z ]+\]', '', l['text']), {'mia': 'af_heart', 'max': 'am_onyx'}.get(l.get('voice'), 'am_fenrir'), 1.12, 1.05); a = trim(a, sr); H = hear(a, sr); best = (1, 0, a, H, len(a) / sr); print('  ', l['id'], 'said by the plain voice')
    r, _, a, H, secs = best; sf.write(f"{O}/{l['id']}.wav", a, 24000); out[l['id']] = dict(secs=round(secs, 3), words=times([w for w in re.sub(r'\[[a-z ]+\]', '', l['text']).split() if bare(w)], H, secs), heard=' '.join(w[0] for w in H), ok=round(r, 3))
json.dump(out, open(O + '/voices.json', 'w'), indent=1); bad = [k for k, v in out.items() if v['ok'] < .985]; print(len(out), 'lines,', len(bad), 'to look at:', bad)
