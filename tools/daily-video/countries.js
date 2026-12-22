/* Country knockout (FORMAT=country in viral.js): ten flag marbles race today's track in one tight pack and, every few
   seconds, whoever is last is OUT, until two are left to race for the line. It's an animation made for the video (the
   marbles really bump each other and nobody is picked to win), not players' runs, and the caption says so.
   CODES:  [code, name, flag emoji letters, how the voice says it]
   DRAW:   source of a function (ctx, w, h, code) that paints a flag; it runs inside the page
   knockout(road, ids, rnd): the race: paths, who goes out when, and a path for the camera to follow */
const CODES = [
  ['USA', 'USA', 'US', 'the USA'], ['IND', 'India', 'IN'], ['BRA', 'Brazil', 'BR'], ['IDN', 'Indonesia', 'ID'], ['PHL', 'Philippines', 'PH', 'the Philippines'],
  ['GBR', 'UK', 'GB', 'the UK'], ['CAN', 'Canada', 'CA'], ['DEU', 'Germany', 'DE'], ['FRA', 'France', 'FR'], ['ITA', 'Italy', 'IT'], ['ESP', 'Spain', 'ES'], ['NLD', 'Netherlands', 'NL', 'the Netherlands'],
  ['JPN', 'Japan', 'JP'], ['KOR', 'South Korea', 'KR'], ['VNM', 'Vietnam', 'VN'], ['THA', 'Thailand', 'TH'], ['PAK', 'Pakistan', 'PK'], ['TUR', 'Turkey', 'TR'], ['AUS', 'Australia', 'AU'],
  ['ARG', 'Argentina', 'AR'], ['COL', 'Colombia', 'CO'], ['CHL', 'Chile', 'CL'], ['PER', 'Peru', 'PE'], ['NGA', 'Nigeria', 'NG'], ['ZAF', 'South Africa', 'ZA'], ['MAR', 'Morocco', 'MA'], ['JAM', 'Jamaica', 'JM'],
  ['POL', 'Poland', 'PL'], ['UKR', 'Ukraine', 'UA'], ['ROU', 'Romania', 'RO'], ['SWE', 'Sweden', 'SE'], ['NOR', 'Norway', 'NO'], ['DNK', 'Denmark', 'DK'], ['FIN', 'Finland', 'FI'],
  ['IRL', 'Ireland', 'IE'], ['BEL', 'Belgium', 'BE'], ['CHE', 'Switzerland', 'CH'], ['AUT', 'Austria', 'AT'], ['GRC', 'Greece', 'GR']];
const emoji = (code) => { const c = CODES.find(x => x[0] === code)[2]; return String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) };

const DRAW = `(function(g,w,h,code){
  const R=(c,x,y,a,b)=>{g.fillStyle=c;g.fillRect(x*w,y*h,a*w,b*h)};
  const V=(...c)=>c.forEach((k,i)=>R(k,i/c.length,0,1/c.length+.004,1)),H=(...c)=>c.forEach((k,i)=>R(k,0,i/c.length,1,1/c.length+.004));
  const m=Math.min(w,h),C=(c,x,y,r)=>{g.fillStyle=c;g.beginPath();g.arc(x*w,y*h,r*m,0,7);g.fill()};
  const star=(c,x,y,r,n=5,k=.382,a0=-Math.PI/2)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<n*2;i++){const a=a0+i*Math.PI/n,q=(i%2?r*k:r)*m;g.lineTo(x*w+Math.cos(a)*q,y*h+Math.sin(a)*q)}g.closePath();g.fill()};
  const poly=(c,p)=>{g.fillStyle=c;g.beginPath();p.forEach(q=>g.lineTo(q[0]*w,q[1]*h));g.closePath();g.fill()};
  const nordic=(a,b,c)=>{R(a,0,0,1,1);R(b,.27,0,.2,1);R(b,0,.4,1,.2);if(c){R(c,.32,0,.1,1);R(c,0,.45,1,.1)}};
  const jack=(x,y,a,b)=>{g.save();g.beginPath();g.rect(x*w,y*h,a*w,b*h);g.clip();const X=q=>x*w+q*a*w,Y=q=>y*h+q*b*h,u=Math.min(a*w,b*h);g.fillStyle='#012169';g.fillRect(x*w,y*h,a*w,b*h);
    const L=(c,t,p,q,r,s)=>{g.strokeStyle=c;g.lineWidth=t*u;g.beginPath();g.moveTo(X(p),Y(q));g.lineTo(X(r),Y(s));g.stroke()};
    L('#fff',.2,0,0,1,1);L('#fff',.2,1,0,0,1);L('#C8102E',.07,0,0,1,1);L('#C8102E',.07,1,0,0,1);L('#fff',.33,.5,0,.5,1);L('#fff',.33,0,.5,1,.5);L('#C8102E',.2,.5,0,.5,1);L('#C8102E',.2,0,.5,1,.5);g.restore()};
  switch(code){
  case'FRA':V('#0055A4','#fff','#EF4135');break;case'ITA':V('#009246','#fff','#CE2B37');break;case'IRL':V('#169B62','#fff','#FF883E');break;
  case'BEL':V('#111','#FDDA24','#EF3340');break;case'ROU':V('#002B7F','#FCD116','#CE1126');break;case'NGA':V('#008751','#fff','#008751');break;case'PER':V('#D91023','#fff','#D91023');break;
  case'DEU':H('#111','#DD0000','#FFCE00');break;case'NLD':H('#AE1C28','#fff','#21468B');break;case'AUT':H('#ED2939','#fff','#ED2939');break;
  case'UKR':H('#0057B7','#FFD700');break;case'POL':H('#fff','#DC143C');break;case'IDN':H('#CE1126','#fff');break;
  case'COL':R('#FCD116',0,0,1,.5);R('#003893',0,.5,1,.25);R('#CE1126',0,.75,1,.25);break;
  case'ESP':R('#AA151B',0,0,1,1);R('#F1BF00',0,.25,1,.5);break;
  case'THA':R('#A51931',0,0,1,1);R('#F4F5F8',0,1/6,1,4/6);R('#2D2A4A',0,2/6,1,2/6);break;
  case'SWE':nordic('#006AA7','#FECC02');R('#FECC02',.3,0,.14,1);break;case'DNK':nordic('#C8102E','#fff');break;case'FIN':nordic('#fff','#003580');break;case'NOR':nordic('#BA0C2F','#fff','#00205B');break;
  case'JPN':R('#fff',0,0,1,1);C('#BC002D',.5,.5,.3);break;
  case'CHE':R('#DA291C',0,0,1,1);R('#fff',.4,.2,.2,.6);R('#fff',.2,.4,.6,.2);break;
  case'GBR':jack(0,0,1,1);break;
  case'AUS':R('#012169',0,0,1,1);jack(0,0,.5,.5);star('#fff',.25,.76,.13,7,.45);star('#fff',.75,.18,.06,7,.45);star('#fff',.62,.42,.06,7,.45);star('#fff',.88,.36,.06,7,.45);star('#fff',.75,.83,.06,7,.45);star('#fff',.8,.54,.035);break;
  case'USA':for(let i=0;i<13;i++)R(i%2?'#fff':'#B22234',0,i/13,1,1/13+.003);R('#3C3B6E',0,0,.5,7/13);for(let r=0;r<9;r++)for(let c=0;c<(r%2?5:6);c++)star('#fff',(c+(r%2?1:.5))*.5/6,(r+.75)*(7/13)/9.6,.019);break;
  case'CAN':R('#D80621',0,0,1,1);R('#fff',.25,0,.5,1);{const L=[[0,-.36],[.05,-.26],[.11,-.29],[.085,-.12],[.17,-.2],[.19,-.15],[.27,-.165],[.245,-.08],[.28,-.055],[.155,.055],[.17,.105],[.015,.085],[.015,.25]];const p=L.concat(L.slice().reverse().map(q=>[-q[0],q[1]]));g.fillStyle='#D80621';g.beginPath();p.forEach(q=>g.lineTo(w*.5+q[0]*m*.85,h*.52+q[1]*m*.95));g.closePath();g.fill()}break;
  case'BRA':R('#009739',0,0,1,1);poly('#FEDD00',[[.5,.1],[.94,.5],[.5,.9],[.06,.5]]);C('#012169',.5,.5,.21);g.save();g.beginPath();g.arc(.5*w,.5*h,.21*m,0,7);g.clip();g.strokeStyle='#fff';g.lineWidth=.04*m;g.beginPath();g.arc(.42*w,.86*h,.4*m,0,7);g.stroke();[[.42,.56],[.5,.6],[.57,.56],[.5,.66],[.44,.63],[.6,.62]].forEach(q=>star('#fff',q[0],q[1],.014));g.restore();break;
  case'IND':H('#FF9933','#fff','#138808');g.strokeStyle='#000080';g.lineWidth=.014*m;g.beginPath();g.arc(.5*w,.5*h,.135*m,0,7);g.stroke();g.lineWidth=.006*m;for(let i=0;i<24;i++){const a=i*Math.PI/12;g.beginPath();g.moveTo(.5*w,.5*h);g.lineTo(.5*w+Math.cos(a)*.135*m,.5*h+Math.sin(a)*.135*m);g.stroke()}C('#000080',.5,.5,.025);break;
  case'TUR':R('#E30A17',0,0,1,1);C('#fff',.4,.5,.25);C('#E30A17',.46,.5,.2);star('#fff',.67,.5,.12,5,.382,-Math.PI);break;
  case'PAK':R('#01411C',0,0,1,1);R('#fff',0,0,.25,1);C('#fff',.61,.52,.23);C('#01411C',.67,.46,.21);star('#fff',.74,.38,.08,5,.382,-.9);break;
  case'VNM':R('#DA251D',0,0,1,1);star('#FFFF00',.5,.52,.3);break;
  case'MAR':R('#C1272D',0,0,1,1);g.strokeStyle='#006233';g.lineWidth=.035*m;g.lineJoin='miter';g.beginPath();for(let i=0;i<5;i++){const a=-Math.PI/2+i*4*Math.PI/5;g.lineTo(.5*w+Math.cos(a)*.27*m,.52*h+Math.sin(a)*.27*m)}g.closePath();g.stroke();break;
  case'ARG':H('#74ACDF','#fff','#74ACDF');star('#F6B40E',.5,.5,.14,16,.55);C('#F6B40E',.5,.5,.075);break;
  case'CHL':R('#fff',0,0,1,1);R('#D52B1E',0,.5,1,.5);R('#0039A6',0,0,.4,.5);star('#fff',.2,.25,.12);break;
  case'JAM':poly('#111',[[0,0],[.5,.5],[0,1]]);poly('#111',[[1,0],[.5,.5],[1,1]]);poly('#007749',[[0,0],[1,0],[.5,.5]]);poly('#007749',[[0,1],[1,1],[.5,.5]]);g.strokeStyle='#FFB81C';g.lineWidth=.15*m;g.beginPath();g.moveTo(0,0);g.lineTo(w,h);g.moveTo(w,0);g.lineTo(0,h);g.stroke();break;
  case'GRC':for(let i=0;i<9;i++)R(i%2?'#fff':'#0D5EAF',0,i/9,1,1/9+.003);R('#0D5EAF',0,0,5/12,5/9);R('#fff',5/30,0,5/60,5/9);R('#fff',0,2/9,5/12,1/9);break;
  case'ZAF':R('#E03C31',0,0,1,.5);R('#001489',0,.5,1,.5);{const Y=(c,t)=>{g.strokeStyle=c;g.lineWidth=t*m;g.lineJoin='miter';g.beginPath();g.moveTo(-.1*w,-.12*h);g.lineTo(.42*w,.5*h);g.lineTo(1.1*w,.5*h);g.moveTo(-.1*w,1.12*h);g.lineTo(.42*w,.5*h);g.stroke()};Y('#fff',.33);Y('#007749',.2)}poly('#FFB81C',[[0,.13],[.33,.5],[0,.87]]);poly('#111',[[0,.2],[.26,.5],[0,.8]]);break;
  case'PHL':R('#0038A8',0,0,1,.5);R('#CE1126',0,.5,1,.5);poly('#fff',[[0,0],[.62,.5],[0,1]]);star('#FCD116',.21,.5,.13,8,.5);C('#FCD116',.21,.5,.07);star('#FCD116',.06,.13,.045);star('#FCD116',.06,.87,.045);star('#FCD116',.52,.5,.045);break;
  case'KOR':R('#fff',0,0,1,1);g.save();g.translate(.5*w,.5*h);g.rotate(.588);{const r=.22*m;g.fillStyle='#CD2E3A';g.beginPath();g.arc(0,0,r,Math.PI,0);g.fill();g.fillStyle='#0047A0';g.beginPath();g.arc(0,0,r,0,Math.PI);g.fill();g.fillStyle='#CD2E3A';g.beginPath();g.arc(-r/2,0,r/2,0,7);g.fill();g.fillStyle='#0047A0';g.beginPath();g.arc(r/2,0,r/2,0,7);g.fill()}g.restore();
    [[.2,.22,-.98,[1,1,1]],[.8,.78,-.98,[0,0,0]],[.8,.22,.98,[0,1,0]],[.2,.78,.98,[1,0,1]]].forEach(q=>{g.save();g.translate(q[0]*w,q[1]*h);g.rotate(q[2]);g.fillStyle='#111';q[3].forEach((full,i)=>{const y=(i-1)*.05*m-.017*m;if(full)g.fillRect(-.09*m,y,.18*m,.034*m);else{g.fillRect(-.09*m,y,.082*m,.034*m);g.fillRect(.008*m,y,.082*m,.034*m)}});g.restore()});break;
  default:R('#888',0,0,1,1)}
})`;

const HW = 4.3;   /* how far from the middle of the road the pack may spread (the road is 7 each side) */
function knockout(road, ids, rnd) {
  const cum = [0]; for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
  const total = cum[cum.length - 1], n = ids.length;
  const at = (s) => { s = Math.max(0, Math.min(total - 1e-3, s)); let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m }
    const u = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]), a = road[lo], c = road[hi], tl = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return { x: a[0] + (c[0] - a[0]) * u, z: a[1] + (c[1] - a[1]) * u, y: (a[2] || 0) + ((c[2] || 0) - (a[2] || 0)) * u, tx: (c[0] - a[0]) / tl, tz: (c[1] - a[1]) / tl } };
  const gauss = () => { let s = 0; for (let k = 0; k < 6; k++) s += rnd(); return (s - 3) * 1.41 };
  const V = 44, T = total / V + 0.7, dt = 1 / 120, RAD = 1.04;
  /* starting grid: two rows, in a shuffled order */
  const slot = [...Array(n).keys()].sort(() => rnd() - 0.5), half = Math.ceil(n / 2);
  const M = ids.map((id, k) => { const row = slot[k] < half ? 0 : 1, c = row ? slot[k] - half : slot[k], m = row ? n - half : half; return { id, k, s: 5 - row * 2.6, u: (c - (m - 1) / 2) * 2.12, vs: 0, vu: 0, a: gauss() * 0.6, l: 0, out: null, fin: null, d: [] } });
  const outs = n - 2, first = 4.2, lastT = T * 0.84, when = [...Array(outs).keys()].map(i => first + (lastT - first) * i / (outs - 1));
  const camd = []; let cs = 2, cu = 0, next = 0, ref = 4, no = 0; const log = [], order = [];
  for (let t = 0; t < T + 8; t += dt) {
    const alive = M.filter(m => !m.out), sorted = alive.slice().sort((a, b) => b.s - a.s);
    if (t >= next - 1e-9) {
      for (const m of M) if (!m.out && m.fin == null || !m.out && m.s < total) { const w = at(m.s), nx = -w.tz, nz = w.tx; m.d.push(w.x + nx * m.u, w.y + 1, w.z + nz * m.u) }
      const w = at(cs); camd.push(w.x - w.tz * cu, w.y - 0.3, w.z + w.tx * cu); order.push(sorted.map(m => m.k)); next += 1 / 30 }
    if (no < outs && t >= when[no]) {   /* whoever is last right now is out: thrown off the track */
      const m = sorted[sorted.length - 1], w = at(m.s), nx = -w.tz, nz = w.tx, sd = m.u >= 0 ? 1 : -1; m.out = t; log.push({ t, k: m.k, left: alive.length - 1 }); no++;
      let x = w.x + nx * m.u, y = w.y + 1, z = w.z + nz * m.u, vx = w.tx * V * 0.62 + nx * sd * 15, vz = w.tz * V * 0.62 + nz * sd * 15, vy = 17;
      for (let q = 0; q < 75; q++) { x += vx / 30; y += vy / 30; z += vz / 30; vy -= 34 / 30; m.d.push(x, y, z) } continue }
    const go = Math.min(1, t / 1.2), late = no >= outs; ref += V * go * dt;
    for (const m of alive) { m.a += (-m.a / 1.0) * dt + gauss() * 1.35 * Math.sqrt(dt); m.l += (-m.l / 1.6) * dt + gauss() * 3.6 * Math.sqrt(dt);
      const want = V * go * (1 + 0.052 * m.a) + (late ? 0.22 : 0.42) * (ref - m.s) * go; m.vs += (want - m.vs) * Math.min(1, dt * 3.2);
      const lane = Math.max(-HW, Math.min(HW, m.l * 1.7)); m.vu += ((lane - m.u) * 5 - m.vu * 3.2) * dt * go }
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) { const a = alive[i], b = alive[j], dx = b.s - a.s, dy = b.u - a.u, q = Math.hypot(dx, dy); if (q >= RAD * 2 || q < 1e-6) continue;
      const ex = dx / q, ey = dy / q, p = (RAD * 2 - q) / 2; a.s -= ex * p; a.u -= ey * p; b.s += ex * p; b.u += ey * p; const rv = (b.vs - a.vs) * ex + (b.vu - a.vu) * ey; if (rv < 0) { const J = -rv * 0.85; a.vs -= ex * J; a.vu -= ey * J; b.vs += ex * J; b.vu += ey * J } }
    for (const m of alive) { const s0 = m.s; m.s += m.vs * dt; m.u = Math.max(-HW - 0.7, Math.min(HW + 0.7, m.u + m.vu * dt)); if (m.fin == null && m.s >= total) m.fin = t + (total - s0) / Math.max(1, m.vs) }
    /* the camera rides just behind the middle of the pack, a little toward the back, where the next one goes out */
    const ss = alive.map(m => m.s), mean = ss.reduce((a, c) => a + c, 0) / ss.length, mv = alive.reduce((a, m) => a + m.vs, 0) / alive.length, LEAD = 3.4 * Math.min(1, mv / V), tgt = mean * 0.65 + Math.min(...ss) * 0.35 + LEAD;
    /* LEAD answers the game camera's own easing, which trails a rolling marble by about five metres at this speed */
    cs += Math.max(0, mv) * dt + (tgt - cs) * Math.min(1, dt * 3); cs = Math.min(cs, total - 0.4); cu += (alive.reduce((a, m) => a + m.u, 0) / alive.length * 0.92 - cu) * Math.min(1, dt * 3);
    if (alive.every(m => m.fin != null)) break }
  const fin = M.filter(m => m.fin != null).sort((a, b) => a.fin - b.fin);
  /* the winner rolls on to rest in the middle of the picture, just past the line; the other one stops beside it, just short of it */
  const fw = at(total), uw = Math.max(-3, Math.min(3, fin[0].u)), sd = fin[1] && fin[1].u < fin[0].u ? -1 : 1;
  fin.forEach((m, i) => { const [ea, eu] = i ? [-0.9, uw + sd * 2.7] : [1.6, uw], n = m.d.length / 3, x0 = m.d[n * 3 - 3], z0 = m.d[n * 3 - 1], x1 = fw.x - fw.tz * eu + fw.tx * ea, z1 = fw.z + fw.tx * eu + fw.tz * ea;
    for (let q = 1; q <= 10; q++) { const w = Math.sin(q / 10 * Math.PI / 2); m.d.push(x0 + (x1 - x0) * w, fw.y + 1, z0 + (z1 - z0) * w) } });
  /* the camera's path eases over to the winner and creeps on, so it keeps looking down the road while the winner is shown */
  { const L = camd.slice(-3), x1 = fw.x - fw.tz * (uw + sd * 0.6), z1 = fw.z + fw.tx * (uw + sd * 0.6); for (let q = 1; q <= 300; q++) { const w = Math.min(1, q / 20), c = w * w * (3 - 2 * w); camd.push(L[0] + (x1 - L[0]) * c + fw.tx * q * 0.004, L[1], L[2] + (z1 - L[2]) * c + fw.tz * q * 0.004) } }
  return { M, log, when, order, cam: camd, win: fin[0].k, second: fin[1].k, by: fin[1].fin - fin[0].fin, t: fin[0].fin, t2: fin[1].fin, total };
}
module.exports = { CODES, DRAW, emoji, knockout };
