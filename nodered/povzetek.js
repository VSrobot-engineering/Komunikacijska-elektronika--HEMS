// ===== Dnevni povzetek: strošek A in B po dnevih =====
// Vhod: hems/stanje/A in hems/stanje/B. Ob koncu dneva (zadnji korak obeh hiš) doda vrstico.
// Izhod 1: tabela (ui_template), izhod 2: stolpčni graf (ui_chart), izhod 3: skupni prihranek (ui_text).
const s = msg.payload, h = msg.topic.endsWith('/A') ? 'A' : 'B';
const dan = flow.get('dan');
const N = (dan && dan.N) || 96;
if (s.t === 0) { const o = context.get('obl') || {}; o[s.dan] = (flow.get('nast') || {}).oblacnost; context.set('obl', o); }
if (s.t !== N - 1) return null;
const kon = context.get('konec') || {};
kon[s.dan] = kon[s.dan] || {};
kon[s.dan][h] = s;
context.set('konec', kon);
if (!kon[s.dan].A || !kon[s.dan].B) return null;
const A = kon[s.dan].A, B = kon[s.dan].B;
delete kon[s.dan]; context.set('konec', kon);
const Z = context.get('zgodovina') || [];
const obl = (context.get('obl') || {})[s.dan];
Z.push({ dan: s.dan, A: A.strosek, B: B.strosek, prih: A.strosek - B.strosek, obl: obl === undefined ? '–' : obl + ' %', impA: A.Eimp, impB: B.Eimp, krm: B.krmilnik });
while (Z.length > 14) Z.shift();
context.set('zgodovina', Z);
const skupaj = Z.reduce((x, r) => x + r.prih, 0);
const f2 = (x) => x.toFixed(2).replace('.', ',');
const tabela = Z.slice().reverse().map((r) => ({ dan: r.dan, A: f2(r.A) + ' €', B: f2(r.B) + ' €', prih: f2(r.prih) + ' €', obl: r.obl, imp: f2(r.impA) + ' / ' + f2(r.impB) + ' kWh' }));
const graf = [{ series: ['A – pravila', 'B – dvojček'], data: [Z.map((r) => +r.A.toFixed(2)), Z.map((r) => +r.B.toFixed(2))], labels: Z.map((r) => 'Dan ' + r.dan) }];
node.status({ text: Z.length + ' dni · skupaj ' + f2(skupaj) + ' €' });
return [{ payload: tabela }, { payload: graf }, { payload: f2(skupaj) + ' € v ' + Z.length + (Z.length === 1 ? ' dnevu' : ' dneh') + ' (povprečno ' + f2(skupaj / Z.length) + ' €/dan)' }];
