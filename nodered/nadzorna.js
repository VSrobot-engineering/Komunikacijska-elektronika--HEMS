// ===== Priprava podatkov za nadzorno ploščo (Node-RED Dashboard) =====
// Vhod: hems/stanje/A in hems/stanje/B. Izhodi: 1 graf omrežja, 2 graf SOC, 3 graf stroška, 4 merilnik SOC A, 5 merilnik SOC B, 6 primerjava stroškov, 7 krmilnik hiše B.
const s = msg.payload, h = msg.topic.endsWith('/A') ? 'A' : 'B';
const ime = h === 'A' ? 'A – pravila' : 'B – dvojček';
const last = flow.get('zadnje') || {}; last[h] = s; flow.set('zadnje', last);
const eur = (x) => x.toFixed(2).replace('.', ',') + ' €';
let txt = null, kr = null;
if (last.A && last.B && last.A.t === last.B.t && last.A.dan === last.B.dan) {
  txt = { payload: 'A ' + eur(last.A.strosek) + ' · B ' + eur(last.B.strosek) + ' · prihranek ' + eur(last.A.strosek - last.B.strosek) };
}
if (h === 'B') kr = { payload: s.krmilnik };
return [
  { topic: ime, payload: Math.round((s.imp - s.exp) * 100) / 100 },
  { topic: ime, payload: s.soc },
  { topic: ime, payload: s.strosek },
  h === 'A' ? { payload: s.soc } : null,
  h === 'B' ? { payload: s.soc } : null,
  txt,
  kr
];
