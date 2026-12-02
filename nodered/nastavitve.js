// ===== Nastavitve z nadzorne plošče =====
// Vhod: drsnika in stikalo (topic = ime nastavitve) ali »zacetek« ob zagonu.
// Izhodi 1–3: trenutne vrednosti nazaj na drsnik oblačnosti, drsnik hitrosti in stikalo pavze (prikaz ob zagonu).
const n = flow.get('nast') || { oblacnost: 30, hitrost: 4, pavza: false };
if (msg.topic !== 'zacetek') n[msg.topic] = msg.payload;
flow.set('nast', n);
node.status({ text: 'oblačnost ' + n.oblacnost + ' % · hitrost ' + n.hitrost + ' · ' + (n.pavza ? 'pavza' : 'teče') });
if (msg.topic === 'zacetek') return [{ payload: n.oblacnost }, { payload: n.hitrost }, { payload: n.pavza }];
return null;
