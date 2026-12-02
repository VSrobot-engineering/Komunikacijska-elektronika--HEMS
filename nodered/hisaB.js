// ===== Hiša B: izvršni del, ki ga vodi digitalni dvojček (način B) =====
// Vhod: hems/napoved, hems/meritve, hems/ukaz. Izhod: hems/stanje/B.
// Če ukaz dvojčka za korak ne pride do naslednjega koraka, hiša B deluje po pravilih (varni način).
const NR = global.get('NR');
const izvedi = (m, ukaz) => {
  const nap = context.get('napoved'), hs = context.get('hs');
  const B = global.get('HEMS').batParams(nap.p);
  let P, zah;
  if (ukaz) { P = ukaz.P || {}; zah = { ch: ukaz.ch || 0, dis: ukaz.dis || 0 }; }
  else {
    const urnik = context.get('urnik'); P = {};
    NR.LOADS.forEach((k) => { P[k] = urnik[k] ? urnik[k][m.t] : 0; });
    const d = m.base + NR.LOADS.reduce((s, k) => s + P[k], 0) - m.pv;
    zah = NR.pravilaBaterija(hs.E, d, B, m.dt);
  }
  const st = NR.korak(hs, m, P, zah, nap.p);
  st.krmilnik = ukaz ? 'dvojček' : 'pravila (ni ukaza)';
  context.set('hs', hs); context.set('caka', null);
  node.status({ fill: ukaz ? 'green' : 'yellow', shape: 'dot', text: m.ura + ' · ' + st.krmilnik + ' · ' + st.strosek.toFixed(2) + ' €' });
  return { topic: NR.T('hems/stanje/B'), payload: st };
};
const out = [];
const tp = NR.odT(msg.topic);
if (tp === 'hems/napoved') {
  const caka = context.get('caka'); if (caka) out.push(izvedi(caka, null)); // zaključi prejšnji dan
  context.set('napoved', msg.payload);
  context.set('urnik', NR.urnikA(msg.payload));
  context.set('hs', NR.zacetnoStanje(msg.payload.p));
  return [out];
}
const nap = context.get('napoved');
if (!nap) return null;
if (tp === 'hems/meritve') {
  if (msg.payload.dan !== nap.dan) return null;
  const caka = context.get('caka');
  if (caka) out.push(izvedi(caka, null)); // dvojček ni odgovoril pravočasno
  context.set('caka', msg.payload);
  return [out];
}
if (tp === 'hems/ukaz') {
  const caka = context.get('caka'), u = msg.payload;
  if (caka && u && u.dan === caka.dan && u.t === caka.t) return izvedi(caka, u);
}
return null;
