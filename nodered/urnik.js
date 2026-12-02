// ===== Urnik porabnikov in tarifa (za ui_template) =====
// Vhod: hems/stanje/A in hems/stanje/B. Izhod 1: podatki za časovni trak, izhod 2: besedilo trenutne tarife.
// Vsak stolpec traku je en korak (15 min); obarvan, ko porabnik v tisti hiši deluje.
const s = msg.payload, h = msg.topic.endsWith('/A') ? 'A' : 'B';
const dan = flow.get('dan');
const N = (dan && dan.N) || 96;
const LOADS = [['ev', 'Polnjenje EV'], ['wash', 'Pralni stroj'], ['dish', 'Pomivalni stroj'], ['boiler', 'El. bojler'], ['hp', 'Toplotna črpalka']];
let U = context.get('U');
if (!U || U.dan !== s.dan) { // nov dan → prazni trakovi
  U = { dan: s.dan, t: 0, A: {}, B: {}, tar: new Array(N).fill(0) };
  ['A', 'B'].forEach((x) => { LOADS.forEach(([k]) => { U[x][k] = new Array(N).fill(0); }); U[x].bat = new Array(N).fill(0); });
  if (dan && dan.dan === s.dan) { // tarifa iz napovedi cen: 1 = višja (VT), 0 = nižja (MT)
    const mn = Math.min(...dan.buy), mx = Math.max(...dan.buy);
    U.tar = dan.buy.map((b) => (mx - mn > 1e-6 && b > (mn + mx) / 2 ? 1 : 0));
  }
}
LOADS.forEach(([k]) => { U[h][k][s.t] = s.P && s.P[k] > 1e-3 ? 1 : 0; });
U[h].bat[s.t] = s.ch > 1e-3 ? 1 : s.dis > 1e-3 ? -1 : 0;
U.t = Math.max(U.t, s.t);
context.set('U', U);
const rows = [];
LOADS.forEach(([k, ime]) => { rows.push({ ime: ime + ' · A', h: 'A', v: U.A[k] }); rows.push({ ime: ime + ' · B', h: 'B', v: U.B[k] }); });
rows.push({ ime: 'Baterija · A', h: 'A', bat: true, v: U.A.bat }); rows.push({ ime: 'Baterija · B', h: 'B', bat: true, v: U.B.bat });
let tarTxt = null;
if (h === 'B' && dan && dan.dan === s.dan) {
  const b = dan.buy[s.t], vt = U.tar[s.t] === 1;
  tarTxt = { payload: (vt ? 'VT – višja tarifa' : 'MT – nižja tarifa') + ' · ' + b.toFixed(3).replace('.', ',') + ' €/kWh' };
}
return [{ payload: { rows, tar: U.tar, t: U.t, N } }, tarTxt];
