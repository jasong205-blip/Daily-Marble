/* The recap and the stories also read single attempts, not only the board. Only attempts on the day's own track belong in a film: they start where the board's runs start.
   rows: the board's runs of that day (each with its recording). Attempts carry their recording (d) or only its first point (x, z). */
const near = (x, z, s) => Math.hypot(x - s[0], z - s[1]) <= 25;
function startOf(rows) { const P = (rows || []).map(r => r.ghost && r.ghost.d).filter(d => Array.isArray(d) && d.length >= 30).map(d => [+d[0], +d[2]]); if (!P.length) return null;
  /* where most of them start */
  let best = null, n = 0; for (const p of P) { const c = P.filter(q => near(q[0], q[1], p)).length; if (c > n) { n = c; best = p } } return n * 2 > P.length ? best : null }
function onTrack(list, rows) { const s = startOf(rows); if (!s) return []; return (list || []).filter(a => { const x = Array.isArray(a.d) ? a.d[0] : a.x, z = Array.isArray(a.d) ? a.d[2] : a.z; return x != null && z != null && near(+x, +z, s) }) }
/* most tries and the number of races, counted over the players who are on the board */
function boardCards(rows, runs, cards, sum) { const nm = new Map((rows || []).map(r => [r.user_id, r])), R = (runs || []).filter(r => nm.has(r.user_id)); if (!R.length) return { cards, sum };
  const names = new Set((rows || []).map(r => r.name || 'Racer'));
  return { cards: Object.assign({}, cards, { attempts: R.slice().sort((a, b) => b.attempts - a.attempts).slice(0, 5).map(r => ({ name: nm.get(r.user_id).name || 'Racer', skin: nm.get(r.user_id).skin, n: r.attempts })), streaks: (cards.streaks || []).filter(c => names.has(c.name)) }),
    sum: Object.assign({}, sum, { attempts: R.reduce((a, r) => a + r.attempts, 0) }) } }
module.exports = { startOf, onTrack, boardCards };
