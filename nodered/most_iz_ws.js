// ===== Most WebSocket → MQTT: ukazi dvojčka =====
// Izhod 1: hems/ukaz v MQTT. Izhod 2: odgovor dvojčku (zadnja napoved) prek WebSocket.
let m; try { m = typeof msg.payload === 'string' ? JSON.parse(msg.payload) : msg.payload; } catch (e) { node.warn('Neveljaven JSON od dvojčka'); return null; }
if (m && m.zahteva === 'napoved') {
  const z = flow.get('zadnjaNapoved');
  return [null, z ? { payload: JSON.stringify({ topic: 'hems/napoved', payload: z }), _session: msg._session } : null];
}
if (m && m.topic === 'hems/ukaz') return [{ topic: global.get('NR').T('hems/ukaz'), payload: m.payload }, null];
return null;
