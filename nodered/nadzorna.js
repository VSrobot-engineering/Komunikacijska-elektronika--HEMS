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
// Časovna os = simulirani čas: točka dobi msg.timestamp »danes ob simulirani uri« (korak t × 15 min).
// Ob začetku vsakega simuliranega dneva (in po zagonu) grafe počistimo, da os teče od 00.00 do 24.00.
const nov = par && h === 'B' && context.get('danGraf') !== s.dan;
if (nov) context.set('danGraf', s.dan);
const polnoc = new Date(); polnoc.setHours(0, 0, 0, 0);
const ts = polnoc.getTime() + Math.round(s.t * ((flow.get('dan') || {}).dt || 0.25) * 3600e3);
const dvojno = (f) => (par && h === 'B' ? (nov ? [{ payload: [] }] : []).concat([{ topic: 'A – pravila', payload: f(last.A), timestamp: ts }, { topic: 'B – dvojček', payload: f(last.B), timestamp: ts }]) : null);
return [
  dvojno((x) => Math.round((x.imp - x.exp) * 100) / 100),
  dvojno((x) => x.soc),
  dvojno((x) => x.strosek),
  h === 'A' ? { payload: s.soc } : null,
  h === 'B' ? { payload: s.soc } : null,
  txt,
  kr
];
