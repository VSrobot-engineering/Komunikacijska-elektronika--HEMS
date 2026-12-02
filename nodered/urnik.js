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
// Vsako vrstico pretvorimo v en CSS-gradient (namesto 96 celic) – stran ostane odzivna.
const trak = (v, barva) => {
  const st = []; let i = 0;
  while (i < N) {
    let j = i; const c = barva(v[i], i);
    while (j + 1 < N && barva(v[j + 1], j + 1) === c) j++;
    st.push(c + ' ' + (100 * i / N).toFixed(3) + '%', c + ' ' + (100 * (j + 1) / N).toFixed(3) + '%');
    i = j + 1;
  }
  return 'linear-gradient(to right, ' + st.join(', ') + ')';
};
const pr = (i) => i <= U.t; // korak je že minil
const rows = [{ ime: 'Tarifa', b: true, g: trak(U.tar, (v, i) => (v ? (pr(i) ? '#8a8781' : '#c4c2bc') : (pr(i) ? '#d9d7d1' : '#ecebe7'))) }];
LOADS.forEach(([k, ime]) => {
  ['A', 'B'].forEach((x) => rows.push({ ime: ime + ' · ' + x, sep: x === 'A', g: trak(U[x][k], (v) => (v ? (x === 'A' ? '#2a78d6' : '#eb6834') : '#f4f4f2')) }));
});
['A', 'B'].forEach((x) => rows.push({ ime: 'Baterija · ' + x, sep: x === 'A', g: trak(U[x].bat, (v) => (v > 0 ? '#1baf7a' : v < 0 ? '#eda100' : '#f4f4f2')) }));
let tarTxt = null;
if (h === 'B' && dan && dan.dan === s.dan) {
  const b = dan.buy[s.t], vt = U.tar[s.t] === 1;
  tarTxt = { payload: (vt ? 'VT – višja tarifa' : 'MT – nižja tarifa') + ' · ' + b.toFixed(3).replace('.', ',') + ' €/kWh' };
}
if (h !== 'B') return null; // osveži enkrat na korak
return [{ payload: { rows, kazalec: (100 * (U.t + 1) / N).toFixed(2) + '%' } }, tarTxt];
