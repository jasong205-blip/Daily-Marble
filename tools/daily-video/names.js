/* Same rules as the database's _name_ok: names in public videos must be clean.
   Anything that fails is shown as "Racer". */
const ALLOW = /(skill|grape|drape|scrape|therapist|cocktail|cockpit|hancock|peacock|shitake|analys|canal|assass|class|bass|grass|pass|mass|glass|scunthorpe|sussex|essex|middlesex|dickens|stabl)/g;
const BAD = /(fuck|fuk|fck|shit|cunt|bitch|nigg|niga|faggot|retard|whore|slut|pussy|porn|nazi|hitler|asshole|tranny|chink|kike|twat|wank|kill|murder|suicide|rape|rapist|molest|pedo|terroris|isis|shooter|massacre|genocide|lynch|behead|stabb|dildo|vibrator|blowjob|handjob|boob|tits|titty|penis|vagina|clit|anal|orgasm|horny|nude|naked|nsfw|onlyfans|hentai|milf|cumshot|semen|sperm|erect|bdsm|fetish|incest|kys|kms|jihad|coon|beaner|wetback|gook|cocaine|heroin|meth)/;
const WORDS = /\b(fag|fags|cum|sex|sexy|dick|dicks|cock|cocks|spic|kkk|die|dies|dead|death|shoot|stab|gun|guns|bomb|hang|hoe|hoes|thot|ass|nut|nuts|balls|weed|crack|xxx|69|420)\b/;
function nameOk(p) {
  const w = String(p || '').toLowerCase().replace(/[0134578@$!|+]/g, ch => 'oieastbasilt'['0134578@$!|+'.indexOf(ch)]);
  const x = w.replace(/[^a-z]/g, '').replace(ALLOW, '');
  return !BAD.test(x) && !WORDS.test(w);
}
const clean = n => (n && nameOk(n) && /[\p{L}\p{N}]/u.test(n) ? n : 'Racer');   /* a name of only dots or symbols reads as a glitch on screen */
module.exports = { nameOk, clean };
