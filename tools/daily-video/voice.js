/* Voice lines for viral.js formats that talk (call, glowup, crown). Each format has its own character, so the
   channel doesn't sound like one narrator reading every video:
     caster   British sportscaster calling the colour race live   (Kokoro bm_george, quick)
     nature   nature-documentary narrator, hushed and dry          (Kokoro bm_fable, slow)
     trailer  movie-trailer voice for the day's story of first place (Kokoro am_onyx, slow and low)
     whisper  soft ASMR voice for sneak peeks before an update ships (Kokoro af_nicole, slow)
     santa    for the holidays (Kokoro am_santa): VOICE_CHAR=santa on any talking format
   Lines are made one at a time with say.py (Kokoro text-to-speech, Apache 2.0) when the moment happens in the race,
   so what is said follows what actually happened. Without KOKORO_DIR there is no voice and the video is made without it.
   Env: KOKORO_DIR, VOICE_<CHARACTER> (e.g. VOICE_CASTER=bm_lewis) to try another Kokoro voice for a character. */
const fs = require('fs'), path = require('path'), { spawnSync, execFileSync } = require('child_process');
const CHARACTERS = { caster: ['bm_george', 1.12], nature: ['bm_fable', 0.92], trailer: ['am_onyx', 0.9], whisper: ['af_nicole', 0.9], santa: ['am_santa', 1.0] };

function makeVoice(character, outDir, tag) {
  const [voice0, speed] = CHARACTERS[character] || CHARACTERS.caster;
  const voice = process.env['VOICE_' + character.toUpperCase()] || voice0, KDIR = process.env.KOKORO_DIR;
  const cache = new Map(); let n = 0;
  /* text -> { file, d (seconds), text }, or null when there is no voice */
  const line = (text) => {
    if (!KDIR || !text) return null;
    if (cache.has(text)) return cache.get(text);
    const file = path.join(outDir, `${tag}-vo${n++}.wav`);
    const r = spawnSync('python3', [path.join(__dirname, 'say.py'), file, voice, text], { env: Object.assign({}, process.env, { VOICE_SPEED: String(speed) }) });
    if (r.status !== 0 || !fs.existsSync(file)) { console.log('voice failed:', String(r.stderr).slice(-300)); cache.set(text, null); return null }
    const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim();
    const v = { file, d, text }; cache.set(text, v); return v };
  return { voice, line, on: !!KDIR };
}

/* hundredths spoken the way a commentator says them */
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const num = (n) => n < 20 ? WORDS[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + WORDS[n % 10] : '');
function margin(sec) {
  const s = Math.max(0, +sec);
  if (s < 0.005) return 'less than a hundredth';
  if (s < 0.015) return 'one hundredth of a second';
  if (s < 1) { const h = Math.round(s * 100); return h % 10 === 0 && h >= 10 ? `${num(h / 10)} tenth${h === 10 ? '' : 's'} of a second` : `${num(h)} hundredths` }
  return `${s.toFixed(1)} seconds`;
}
/* "1.37 seconds" style for spoken times */
const secs = (t) => { const x = Math.round(t * 10); return x < 600 ? `${(x / 10).toFixed(1)} seconds` : `${Math.floor(x / 600)} minute${x >= 1200 ? 's' : ''} ${((x % 600) / 10).toFixed(1)} seconds` };

module.exports = { makeVoice, margin, secs, CHARACTERS };
