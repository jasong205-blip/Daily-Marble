/* Reads a race the way a timing crew would. Everything the videos say about a race comes from here, worked out from the players' own recordings:
   where each marble was on the road at every moment, who led where, by how much, and where time was won or lost. */
const fmt = t => t < 60 ? t.toFixed(2) : Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60).toFixed(2);
/* road: [x, z, height][] every 2 m; cps: road index of each checkpoint, the last one is the finish */
function timing(road, cps, early = 12) {   /* early: the game stops the clock when a marble is this close to the middle of the finish line (HW + 5 in the game) */
  const cum = [0]; for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
  const L = cum[cps[cps.length - 1]] - early;
  /* one run -> S[k]: metres along the road at sample k (never backwards), off[k]: metres from the middle of the road */
  const read = r => { /* a recording holds a point every tenth of a second, so its last one is up to a tenth before the finish: roll on at the same speed to the moment the clock stopped. Without this a close finish can be drawn in the wrong order */
    r.d = r.d.slice(0, Math.min(Math.floor(r.d.length / 3), Math.floor(r.t * 10 + 1e-6) + 1) * 3); { const e = r.d.length, v = [0, 1, 2].map(k => (r.d[e - 3 + k] - r.d[e - 9 + k]) / 2); r.vf = Math.hypot(v[0], v[2]) * 10; while ((r.d.length / 3 - 1) / 10 < r.t) for (let k = 0; k < 3; k++) r.d.push(r.d[r.d.length - 3] + v[k]) }
    const n = r.d.length / 3, S = [], off = []; let at = 0, best = 0;
    for (let k = 0; k < n; k++) { const x = r.d[k * 3], z = r.d[k * 3 + 2]; let bi = at, bd = 1e18;
      for (let i = Math.max(0, at - 12); i < Math.min(road.length, at + 160); i++) { const d = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; if (d < bd - 1e-6 && (i - at < 40 || d < 500)) { bd = d; bi = i } }
      at = bi; const a = road[Math.max(0, bi - 1)], c = road[Math.min(road.length - 1, bi + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, s = cum[bi] + ((x - road[bi][0]) * (c[0] - a[0]) + (z - road[bi][1]) * (c[1] - a[1])) / l;
      best = Math.max(best, s); S.push(best); off.push(Math.sqrt(bd)) }
    /* everyone's clock stopped at the same place, so the last second is nudged (a metre or so) to end exactly there */
    const f = r.t * 10, i = Math.min(n - 2, Math.floor(f)), err = L - (S[i] + (S[i + 1] - S[i]) * (f - i)); r.err = err; for (let k = Math.max(0, n - 12); k < n; k++) S[k] += err * Math.min(1, (k - (n - 12)) / 10); for (let k = 1; k < n; k++) S[k] = Math.max(S[k], S[k - 1]);
    r.wild = off.slice(8, n - 3).filter(o => o > 9).length / Math.max(1, n - 11);   /* how much of the run was driven off the road: allowed in the game, hard to follow in a film */
    r.n = n; r.rate = 10; r.S = S; r.off = off; return r };
  /* when run r reached s metres (seconds, between samples) */
  const timeAt = (r, s) => { if (s <= 0) return 0; if (s >= L) return r.t; let a = 0, b = r.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (r.S[m] >= s) b = m; else a = m } const d = r.S[b] - r.S[a]; return (a + (d > 1e-6 ? (s - r.S[a]) / d : 1)) / r.rate };
  const distAt = (r, t) => { if (t >= r.t) return L; const f = Math.max(0, Math.min(r.n - 1, t * r.rate)), i = Math.min(r.n - 2, Math.floor(f)); return r.S[i] + (r.S[i + 1] - r.S[i]) * (f - i) };
  /* seconds b is behind a at s metres (negative: ahead) */
  /* metres between two marbles as you would see them, not along the road */
  const apart = (a, b, t) => { const q = r => { const i = Math.max(0, Math.min(r.n - 1, Math.round(t * r.rate))); return [r.d[i * 3], r.d[i * 3 + 2]] }, x = q(a), y = q(b); return Math.hypot(x[0] - y[0], x[1] - y[1]) };
  const gap = (a, b, s) => timeAt(b, s) - timeAt(a, s);
  const cpS = cps.map(c => cum[c]);
  const curve = (a, b, step = 10) => { const o = []; for (let s = 40; s < L; s += step) o.push([s, gap(a, b, s)]); o.push([L, b.t - a.t]); return o };
  /* how often the lead really changed: it only counts once the new leader is 0.04 s clear */
  const swaps = (a, b) => { let lead = 0; const o = []; for (const [s, g] of curve(a, b)) { const w = g > .04 ? 1 : g < -.04 ? -1 : 0; if (w && w !== lead) { if (lead) o.push({ s, to: w > 0 ? a : b }); lead = w } } return o };
  const order = (runs, s) => runs.slice().sort((x, y) => timeAt(x, s) - timeAt(y, s) || x.t - y.t);
  /* places where a run left the road for good and came out ahead: a real shortcut, found by comparing with everybody else */
  const cuts = (r, others) => { const o = []; let a = -1; for (let k = 0; k <= r.n; k++) { const out = k < r.n && r.off[k] > 13; if (out && a < 0) a = k; if (!out && a >= 0) { if ((k - a) / r.rate > .8) { const s0 = Math.max(0, r.S[a] - 15), s1 = Math.min(L, r.S[Math.min(k, r.n - 1)] + 15); if (s1 - s0 > 50) { const mine = timeAt(r, s1) - timeAt(r, s0), rest = others.map(q => timeAt(q, s1) - timeAt(q, s0)).sort((x, y) => x - y), med = rest[rest.length >> 1]; if (rest.length >= 2 && med - mine > .35) o.push({ s0, s1, t0: timeAt(r, s0), t1: timeAt(r, s1), saved: med - mine }) } } a = -1 } } return o.sort((x, y) => y.saved - x.saved) };
  return { L, cum, cpS, read, timeAt, distAt, apart, gap, curve, swaps, order, cuts } }
module.exports = { timing, fmt };
/* A long shortcut that many take: they leave the road for so long that nothing can be measured along it. But they all take the same line, so for a film about them that line is the road.
   Out of the runs that don't fit the road, the biggest group that drove one line together, timed along the line of its middle runner. Nobody's time, place or path is changed. */
module.exports.sameLine = (runs, road, cps, early, pads) => { const copy = r => Object.assign({}, r, { d: r.d.slice() }), S = runs.slice().sort((a, b) => a.t - b.t); let best = null; if (S.length < 4) return null;
  const fin = cps[cps.length - 1], step = Math.max(1, Math.floor(S.length / 14)), near = (R, x, z) => { let bi = 0, bd = 1e18; R.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d < bd) { bd = d; bi = i } }); return [bi, Math.sqrt(bd)] };
  for (let c = 0; c < S.length; c += step) { const d = S[c].d, n = Math.min(Math.floor(d.length / 3), Math.floor(S[c].t * 10) + 1), P = []; for (let k = 0; k < n; k++) { const q = [0, 0, 0]; let w = 0; for (let j = Math.max(0, k - 3); j <= Math.min(n - 1, k + 3); j++) { q[0] += d[j * 3]; q[1] += d[j * 3 + 2]; q[2] += d[j * 3 + 1]; w++ } P.push(q.map((v, a) => v / w - (a === 2 ? 1 : 0))) }
    P.unshift(road[0].slice(0, 3)); P.push(...road.slice(fin).map(q => q.slice(0, 3))); const R = [P[0]]; let last = P[0]; for (const q of P.slice(1)) { let l = Math.hypot(q[0] - last[0], q[1] - last[1]); while (l >= 2) { last = last.map((v, k) => v + (q[k] - v) * 2 / l); R.push(last); l = Math.hypot(q[0] - last[0], q[1] - last[1]) } }
    const end = near(R, road[fin][0], road[fin][1])[0], on = i => { const [k, m] = near(R, road[i][0], road[i][1]); return m < 9 ? k : -1 }, C = cps.slice(0, -1).map(on).filter(k => k > 0 && k < end).sort((x, y) => x - y); if (!C.length) C.push(Math.floor(end * .3)); const X = module.exports.timing(R, [...C, end], early), F = S.map(copy); F.forEach(X.read);
    const G = F.filter(r => Math.abs(r.err) <= 3 && r.wild < .16), v = G.filter(r => r.wild < .06).length + G.length * .01; if (G.length >= 4 && (!best || v > best.v)) best = { v, X, road: R, runs: G, pads: pads.map(on).filter(k => k >= 0), line: 1 } }
  return best };
/* moments worth a sound: hitting a boost pad, taking off and landing. Found in the recording itself (sudden speed, height above the road), so the sound is always on the moment */
module.exports.moments = (r, road, cum, pads) => { const o = [], sp = k => Math.hypot(r.d[k * 3 + 3] - r.d[k * 3], r.d[k * 3 + 5] - r.d[k * 3 + 2]) * r.rate; let air = -1;
  for (let k = 2; k < r.n - 4; k++) { const near = pads.some(p => Math.abs(cum[p] - r.S[k]) < 9); if (near && sp(k + 2) - sp(k - 2) > 4 && (!o.length || o[o.length - 1].k !== 'boost' || k / r.rate - o[o.length - 1].T > 1)) o.push({ k: 'boost', T: k / r.rate });
    let i = 0; while (i < cum.length - 1 && cum[i] < r.S[k]) i++; const up = r.d[k * 3 + 1] - road[i][2] - 1; if (up > 1.1 && r.off[k] < 8) { if (air < 0) air = k } else if (air >= 0) { if (k - air >= 3) o.push({ k: 'land', T: k / r.rate }); air = -1 } }
  return o };
/* Timing for drives that don't follow the road. Players cut across the hills all the time, and a run is legal as long as it rolls through every checkpoint in order. So the clock is read there, and in between
   progress is the share of that run's own way from one checkpoint to the next. Works for every run on the board; off[] is still the distance from the road */
module.exports.freeTiming = (road, cps, early, hw = 7) => { const X = timing(road, cps, early), { L, cpS } = X, near = (x, z, a, b) => { let bd = 1e18, bi = 0; for (let i = Math.max(0, a); i < Math.min(road.length, b); i++) { const d = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; if (d < bd) { bd = d; bi = i } } return [Math.sqrt(bd), bi] };
  X.read = r => { const n0 = Math.min(Math.floor(r.d.length / 3), Math.floor(r.t * 10 + 1e-6) + 1); r.d = r.d.slice(0, n0 * 3); { const e = r.d.length, v = [0, 1, 2].map(k => (r.d[e - 3 + k] - r.d[e - 9 + k]) / 2); r.vf = Math.hypot(v[0], v[2]) * 10; while ((r.d.length / 3 - 1) / 10 < r.t) for (let k = 0; k < 3; k++) r.d.push(r.d[r.d.length - 3] + v[k]) }
    const n = r.d.length / 3, way = [0]; r.on = new Array(n).fill(0); for (let k = 1; k < n; k++) way.push(way[k - 1] + Math.hypot(r.d[k * 3] - r.d[k * 3 - 3], r.d[k * 3 + 2] - r.d[k * 3 - 1]));
    /* where it rolled through each checkpoint: the nearest moment of the first visit */
    const at = [0]; let k = 0, ok = true; for (const c of cps.slice(0, -1)) { const D = q => Math.hypot(r.d[q * 3] - road[c][0], r.d[q * 3 + 2] - road[c][1]); while (k < n && D(k) > hw + 7) k++; if (k >= n) { ok = false; break } while (k < n - 1 && D(k + 1) < D(k)) k++; at.push(k) } at.push(n - 1);
    r.err = ok ? 0 : 99; r.cpT = at.map(q => q / 10); const G = [0, ...cpS.slice(0, -1), L], S = new Array(n).fill(0), off = new Array(n).fill(0);
    if (ok) for (let g = 0; g < at.length - 1; g++) { const a = at[g], b = at[g + 1], w = Math.max(1e-6, way[b] - way[a]), i0 = g ? cps[g - 1] : 0, i1 = cps[g]; for (let q = a; q <= b; q++) { S[q] = G[g] + (G[g + 1] - G[g]) * (way[q] - way[a]) / w; const u = near(r.d[q * 3], r.d[q * 3 + 2], i0 - 25, i1 + 25); off[q] = u[0]; r.on[q] = X.cum[u[1]] } }
    r.wild = off.slice(8, n - 3).filter(o => o > 9).length / Math.max(1, n - 11); r.n = n; r.rate = 10; r.S = S; r.off = off; r.gS = G; return r };
  /* the stretches between two checkpoints that a drove off the road and b on it, with what that was worth */
  /* metres a is ahead of b on the road at that moment (only true while both are on it) */
  X.ahead = (a, b, T) => { const f = r => r.on[Math.max(0, Math.min(r.n - 1, Math.round(T * 10)))]; return f(a) - f(b) };
  X.legs = (a, b) => { const o = []; for (let g = 0; g < a.cpT.length - 1; g++) { const seg = (r, f) => { const q = []; for (let k = Math.round(r.cpT[g] * 10); k <= Math.round(r.cpT[g + 1] * 10); k++) q.push(f(k)); return q }, oa = seg(a, k => a.off[k]), ob = seg(b, k => b.off[k]), k0 = oa.findIndex(v => v > 12); if (oa.filter(v => v > 14).length < 10 || ob.filter(v => v > 11).length > 3) continue; const ta = a.cpT[g + 1] - a.cpT[g], tb = b.cpT[g + 1] - b.cpT[g]; let k1 = oa.length - 1; while (k1 > k0 && oa[k1] < 12) k1--; o.push({ g, saved: tb - ta, tOut: a.cpT[g] + k0 / 10, tIn: a.cpT[g] + k1 / 10, s0: a.gS[g], s1: a.gS[g + 1], g0: a.cpT[g] - b.cpT[g], g1: b.cpT[g + 1] - a.cpT[g + 1] }) } return o };
  return X };
