// ===== Ura in vreme: »fizični svet« (simulacija meritev) =====
// Vhod: tik vsakih 0,25 s. Izhod 1: sporočila MQTT (napoved, meritve). Izhod 2: prikaz ure.
const NR = global.get('NR');
const nast = flow.get('nast') || { oblacnost: 30, hitrost: 4, pavza: false };
if (msg.topic === 'ponastavi') { context.set('s', null); flow.set('dan', null); return [null, { payload: 'ponastavljeno' }]; }
if (nast.pavza) return null;
let s = context.get('s') || { dan: 0, t: -1, tik: 0 };
s.tik++;
if (s.tik < (nast.hitrost || 4)) { context.set('s', s); return null; }
s.tik = 0;
const out = [];
let dan = flow.get('dan');
s.t++;
if (!dan || s.t >= dan.N) {
  s.dan++; s.t = 0;
  dan = NR.novDan(s.dan, nast);
  flow.set('dan', dan);
  out.push({ topic: NR.T('hems/napoved'), retain: true, payload: { dan: dan.dan, N: dan.N, dt: dan.dt, p: dan.p, pvFc: dan.pvFc, baseFc: dan.baseFc, buy: dan.buy, sell: dan.sell } });
}
const t = s.t, ura = t * dan.dt;
const hh = String(Math.floor(ura)).padStart(2, '0') + '.' + String(Math.round((ura % 1) * 60)).padStart(2, '0');
out.push({ topic: NR.T('hems/meritve'), payload: { dan: dan.dan, t, ura: hh, dt: dan.dt, pv: dan.pvAct[t], base: dan.baseAct[t], buy: dan.buy[t], sell: dan.sell[t] } });
context.set('s', s);
return [out, { payload: 'Dan ' + dan.dan + ' · ' + hh }];
