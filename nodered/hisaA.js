// ===== Hiša A: krmilnik po pravilih (način A) + fizika hiše =====
// Vhod: hems/napoved, hems/meritve (MQTT). Izhod: hems/stanje/A.
const NR = global.get('NR');
const tp = NR.odT(msg.topic);
if (tp === 'hems/napoved') {
  context.set('napoved', msg.payload);
  context.set('urnik', NR.urnikA(msg.payload));
  context.set('hs', NR.zacetnoStanje(msg.payload.p));
  return null;
}
if (tp !== 'hems/meritve') return null;
const nap = context.get('napoved'), urnik = context.get('urnik'), hs = context.get('hs');
if (!nap || msg.payload.dan !== nap.dan) return null; // čakamo na napoved tega dne
const m = msg.payload, t = m.t, B = global.get('HEMS').batParams(nap.p);
const P = {}; NR.LOADS.forEach((k) => { P[k] = urnik[k] ? urnik[k][t] : 0; });
const d = m.base + NR.LOADS.reduce((s, k) => s + P[k], 0) - m.pv;
const zah = NR.pravilaBaterija(hs.E, d, B, m.dt);
const st = NR.korak(hs, m, P, zah, nap.p);
st.krmilnik = 'pravila';
context.set('hs', hs);
node.status({ fill: 'blue', shape: 'dot', text: m.ura + ' · SOC ' + Math.round(st.soc) + ' % · ' + st.strosek.toFixed(2) + ' €' });
return { topic: NR.T('hems/stanje/A'), payload: st };
