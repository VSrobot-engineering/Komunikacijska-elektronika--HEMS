// ===== Priprava podatkov za nadzorno ploščo (Node-RED Dashboard) =====
// Vhod: hems/stanje/A in hems/stanje/B. Izhodi: 1 graf omrežja, 2 graf SOC, 3 graf stroška, 4 merilnik SOC A, 5 merilnik SOC B, 6 primerjava stroškov, 7 krmilnik hiše B.
const s = msg.payload, h = msg.topic.endsWith('/A') ? 'A' : 'B';
const last = flow.get('zadnje') || {}; last[h] = s; flow.set('zadnje', last);
const eur = (x) => x.toFixed(2).replace('.', ',') + ' €';
let txt = null, kr = null;
if (last.A && last.B && last.A.t === last.B.t && last.A.dan === last.B.dan) {
  txt = { payload: 'A ' + eur(last.A.strosek) + ' · B ' + eur(last.B.strosek) + ' · prihranek ' + eur(last.A.strosek - last.B.strosek) };
}
if (h === 'B') kr = { payload: s.krmilnik };
// Grafe pošljemo šele, ko sta za korak na voljo obe hiši, vedno najprej A in nato B:
// Dashboard barve dodeli po vrstnem redu serij, tako je A vedno modra in B oranžna.
const par = last.A && last.B && last.A.t === last.B.t && last.A.dan === last.B.dan;
const prvic = par && h === 'B' && !context.get('zacetek'); // po (ponovnem) zagonu najprej počisti grafe, da se serije uredijo A, B
if (prvic) context.set('zacetek', true);
const dvojno = (f) => (par && h === 'B' ? (prvic ? [{ payload: [] }] : []).concat([{ topic: 'A – pravila', payload: f(last.A) }, { topic: 'B – dvojček', payload: f(last.B) }]) : null);
return [
  dvojno((x) => Math.round((x.imp - x.exp) * 100) / 100),
  dvojno((x) => x.soc),
  dvojno((x) => x.strosek),
  h === 'A' ? { payload: s.soc } : null,
  h === 'B' ? { payload: s.soc } : null,
  txt,
  kr
];
