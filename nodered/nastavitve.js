// ===== Nastavitve z nadzorne plošče =====
const n = flow.get('nast') || { oblacnost: 30, hitrost: 4, pavza: false };
n[msg.topic] = msg.payload;
flow.set('nast', n);
node.status({ text: 'oblačnost ' + n.oblacnost + ' % · hitrost ' + n.hitrost + ' · ' + (n.pavza ? 'pavza' : 'teče') });
return null;
