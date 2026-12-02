// ===== Priprava podatkov za nadzorno ploščo (Node-RED Dashboard) =====
// Vhod: hems/stanje/A in hems/stanje/B. Izhodi: 1 graf omrežja, 2 graf SOC, 3 graf stroška, 4 merilnik SOC A, 5 merilnik SOC B, 6 primerjava stroškov, 7 krmilnik hiše B.
// Stanji A in B istega koraka ne prideta nujno zaporedoma (brez dvojčka hiša B korak zaključi šele ob naslednji meritvi),
// zato ju hranimo po ključu »dan:korak« in točko na grafe pošljemo, ko sta za ta korak na voljo obe.
const s = msg.payload, h = msg.topic.endsWith('/A') ? 'A' : 'B';
const eur = (x) => x.toFixed(2).replace('.', ',') + ' €';
const cak = context.get('cak') || {};
const kljuc = s.dan + ':' + s.t;
cak[kljuc] = cak[kljuc] || {};
cak[kljuc][h] = s;
let par = null;
if (cak[kljuc].A && cak[kljuc].B) { par = cak[kljuc]; delete cak[kljuc]; }
const kljuci = Object.keys(cak); if (kljuci.length > 8) kljuci.slice(0, kljuci.length - 8).forEach((k) => delete cak[k]); // pospravi osirotele
context.set('cak', cak);
const kr = h === 'B' ? { payload: s.krmilnik } : null;
const out = [null, null, null, h === 'A' ? { payload: s.soc } : null, h === 'B' ? { payload: s.soc } : null, null, kr];
if (!par) return out;
const A = par.A, B = par.B;
out[5] = { payload: 'A ' + eur(A.strosek) + ' · B ' + eur(B.strosek) + ' · prihranek ' + eur(A.strosek - B.strosek) };
// Časovna os = simulirani čas: msg.timestamp »danes ob simulirani uri« (korak × 15 min).
// Ob novem simuliranem dnevu (in po zagonu) grafe počistimo; A pošljemo pred B, da sta barvi vedno enaki (A modra, B oranžna).
const nov = context.get('danGraf') !== A.dan;
if (nov) context.set('danGraf', A.dan);
const polnoc = new Date(); polnoc.setHours(0, 0, 0, 0);
const ts = polnoc.getTime() + Math.round(A.t * ((flow.get('dan') || {}).dt || 0.25) * 3600e3);
const dvojno = (f) => (nov ? [{ payload: [] }] : []).concat([{ topic: 'A – pravila', payload: f(A), timestamp: ts }, { topic: 'B – dvojček', payload: f(B), timestamp: ts }]);
out[0] = dvojno((x) => Math.round((x.imp - x.exp) * 100) / 100);
out[1] = dvojno((x) => x.soc);
out[2] = dvojno((x) => x.strosek);
return out;
