// ===== Knjižnica HEMS za Node-RED (pomožne funkcije fizične hiše) =====
// Pričakuje, da je v globalnem kontekstu že model HEMS (engine.js).
const H = global.get('HEMS');
const PRE = global.get('HEMS_PREFIX') || ''; // predpona tem MQTT (npr. 'ke-vid/'), da se na skupnem posredniku ne mešamo z drugimi
const T = (t) => PRE + t;                  // 'hems/meritve' → 'ke-vid/hems/meritve'
const odT = (t) => (t && t.startsWith(PRE) ? t.slice(PRE.length) : t); // obratno
const LOADS = ['hp', 'boiler', 'wash', 'dish', 'ev']; // vodljivi porabniki (osnovna poraba ni vodljiva)

function rng(seed) { // mulberry32 – ponovljivo naključje (isto vreme za hišo A in B)
  let a = seed >>> 0;
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function glajenSum(r, N, alfa) { // AR(1) šum, glajen (počasni oblaki)
  const out = []; let x = 0;
  for (let k = 0; k < N; k++) { x = alfa * x + (1 - alfa) * (2 * r() - 1) * 2.2; out.push(Math.max(-1, Math.min(1, x))); }
  return out;
}

/** Ustvari dan: napoved (za HEMS) in dejanske vrednosti (»fizični svet«). */
function novDan(dan, nast) {
  const p = H.clone(H.DEFAULTS);
  const D = H.prepare(p), N = D.N, dt = D.dt;
  const k = (nast.oblacnost || 0) / 100; // 0 … 0,8
  const r = rng(1000 + dan * 7919 + (nast.seme || 0));
  const oblak = glajenSum(r, N, 0.85).map((v) => 0.5 + 0.5 * v); // 0 … 1
  const sumPor = glajenSum(r, N, 0.6);
  const pvFc = D.pv.map((v) => v * (1 - 0.5 * k)); // napoved = pričakovana vrednost
  const pvAct = D.pv.map((v, i) => Math.max(0, v * (1 - k * oblak[i])));
  const baseAct = D.base.map((v, i) => Math.max(0.05, v * (1 + 0.15 * sumPor[i])));
  return { dan, N, dt, p, pvFc, baseFc: D.base, buy: D.buy, sell: D.sell, pvAct, baseAct };
}

/** Pravilo za baterijo (način A): presežek PV v baterijo, primanjkljaj iz baterije. */
function pravilaBaterija(E, d, B, dt) {
  if (!B.on) return { ch: 0, dis: 0 };
  if (d < 0) return { ch: Math.max(0, Math.min(-d, B.Pch, (B.Emax - E) / (B.ec * dt))), dis: 0 };
  if (d > 0) return { ch: 0, dis: Math.max(0, Math.min(d, B.Pdis, (E - B.Emin) * B.ed / dt)) };
  return { ch: 0, dis: 0 };
}

/** En korak fizične hiše: izvede zahtevane moči, upošteva fizikalne meje, izračuna omrežje in strošek. */
function korak(hs, m, P, zah, p) {
  const B = H.batParams(p), dt = m.dt;
  const Lv = LOADS.reduce((s, key) => s + (P[key] || 0), 0);
  const load = m.base + Lv;
  let ch = 0, dis = 0;
  if (B.on) {
    if (zah.ch > 0) ch = Math.max(0, Math.min(zah.ch, B.Pch, (B.Emax - hs.E) / (B.ec * dt)));
    else if (zah.dis > 0) dis = Math.max(0, Math.min(zah.dis, B.Pdis, (hs.E - B.Emin) * B.ed / dt));
  }
  const gr = load + ch - dis - m.pv;
  let imp = Math.max(0, gr), exp = Math.max(0, -gr), curt = 0;
  if (exp > p.grid.Pexp) { curt = exp - p.grid.Pexp; exp = p.grid.Pexp; }
  hs.E = Math.min(B.Emax, Math.max(B.Emin, hs.E + (B.ec * ch - dis / B.ed) * dt));
  const cena = (m.buy * imp - m.sell * exp) * dt;
  hs.cost += cena; hs.Eimp += imp * dt; hs.Eexp += exp * dt;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const Pout = {}; LOADS.forEach((key) => { Pout[key] = r3(P[key] || 0); });
  return { dan: m.dan, t: m.t, ura: m.ura, pv: r3(m.pv), base: r3(m.base), load: r3(load), P: Pout, ch: r3(ch), dis: r3(dis), imp: r3(imp), exp: r3(exp), curt: r3(curt),
    soc: B.cap > 0 ? r3(100 * hs.E / B.cap) : 0, cena: r3(cena), strosek: r3(hs.cost), Eimp: r3(hs.Eimp), Eexp: r3(hs.Eexp) };
}

/** Novo stanje hiše na začetku dneva. */
function zacetnoStanje(p) { return { E: H.batParams(p).E0, cost: 0, Eimp: 0, Eexp: 0 }; }

/** Urnik porabnikov po pravilih (način A, po nastavitvah uporabnika). */
function urnikA(napoved) {
  const q = H.clone(napoved.p);
  q.ext = { pv: napoved.pvFc, base: napoved.baseFc, buy: napoved.buy, sell: napoved.sell };
  return H.simulate(q, 'A').sched;
}

global.set('NR', { PRE, T, odT, LOADS, rng, novDan, pravilaBaterija, korak, zacetnoStanje, urnikA });
