// ===== Most MQTT → WebSocket (za digitalnega dvojčka v brskalniku) =====
// Shrani zadnjo napoved, da jo lahko dvojček zahteva ob (ponovni) povezavi.
const tp = global.get('NR').odT(msg.topic); // dvojček v brskalniku vidi teme brez predpone
if (tp === 'hems/napoved') flow.set('zadnjaNapoved', msg.payload);
return { payload: JSON.stringify({ topic: tp, payload: msg.payload }) };
