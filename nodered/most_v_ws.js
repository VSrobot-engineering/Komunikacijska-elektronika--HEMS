// ===== Most MQTT → WebSocket (za digitalnega dvojčka v brskalniku) =====
// Shrani zadnjo napoved, da jo lahko dvojček zahteva ob (ponovni) povezavi.
if (msg.topic === 'hems/napoved') flow.set('zadnjaNapoved', msg.payload);
return { payload: JSON.stringify({ topic: msg.topic, payload: msg.payload }) };
