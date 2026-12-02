"""Sestavi flows.json za Node-RED iz funkcij v mapi nr/ in modela src/engine.js."""
import json, pathlib, hashlib, sys
# Nastavitve (spremeni po potrebi in ponovno zaženi):
BROKER_HOST = "rlab.lucami.org"   # MQTT posrednik iz vaj; za lokalni Mosquitto: "localhost"
BROKER_PORT = "1883"
PREFIX = "ke-hems-vid/"           # predpona tem, da se na skupnem posredniku ne mešamo z drugimi
here = pathlib.Path(__file__).parent
rd = lambda n: (here / n).read_text()
engine = (here / 'engine.js').read_text()
TAB = 'hems_tab'
def nid(name): return hashlib.md5(name.encode()).hexdigest()[:16]
nodes = []
def add(n): nodes.append(n); return n['id']
def fn(name, label, body, x, y, outputs=1, wires=None, init=''):
    return add({'id': nid(name), 'type': 'function', 'z': TAB, 'name': label, 'func': body, 'outputs': outputs, 'timeout': 0, 'noerr': 0,
                'initialize': init, 'finalize': '', 'libs': [], 'x': x, 'y': y, 'wires': wires or [[] for _ in range(outputs)]})
def comment(name, text, info, x, y):
    add({'id': nid(name), 'type': 'comment', 'z': TAB, 'name': text, 'info': info, 'x': x, 'y': y, 'wires': []})

BROKER, WSL = nid('broker'), nid('wslistener')
UIBASE, UITAB = nid('uibase'), nid('uitab')
G = {k: nid('grp_' + k) for k in ['stanje', 'omrezje', 'nastavitve', 'urnik', 'povzetek']}
nodes.append({'id': TAB, 'type': 'tab', 'label': 'HEMS – digitalni dvojček', 'disabled': False,
              'info': 'Fizična hiša (simulirana) + hiša A s pravili + hiša B, ki jo vodi digitalni dvojček v brskalniku (prototip v3).\nMQTT teme: hems/napoved, hems/meritve, hems/ukaz, hems/stanje/A, hems/stanje/B.'})
nodes.append({'id': BROKER, 'type': 'mqtt-broker', 'name': 'HEMS MQTT posrednik', 'broker': BROKER_HOST, 'port': BROKER_PORT, 'clientid': '', 'autoConnect': True,
              'usetls': False, 'protocolVersion': '4', 'keepalive': '60', 'cleansession': True, 'autoUnsubscribe': True,
              'birthTopic': '', 'birthQos': '0', 'birthPayload': '', 'birthMsg': {}, 'closeTopic': '', 'closeQos': '0', 'closePayload': '', 'closeMsg': {},
              'willTopic': '', 'willQos': '0', 'willPayload': '', 'willMsg': {}, 'userProps': '', 'sessionExpiry': ''})
nodes.append({'id': WSL, 'type': 'websocket-listener', 'path': '/ws/hems', 'wholemsg': 'false'})
nodes.append({'id': UITAB, 'type': 'ui_tab', 'name': 'HEMS', 'icon': 'dashboard', 'order': 1, 'disabled': False, 'hidden': False})
UITAB2 = nid('uitab2')
nodes.append({'id': UITAB2, 'type': 'ui_tab', 'name': 'HEMS – urnik in povzetek', 'icon': 'event_note', 'order': 2, 'disabled': False, 'hidden': False})
for i, (k, name, w) in enumerate([('stanje', 'Stanje hiš A in B', 6), ('omrezje', 'Omrežje, baterija in strošek', 12), ('nastavitve', 'Nastavitve simulacije', 6), ('urnik', 'Urnik porabnikov in tarifa (današnji dan)', 16), ('povzetek', 'Dnevni povzetek', 8)]):
    nodes.append({'id': G[k], 'type': 'ui_group', 'name': name, 'tab': UITAB2 if k in ('urnik', 'povzetek') else UITAB, 'order': i + 1, 'disp': True, 'width': str(w), 'collapse': False, 'className': ''})

def mqtt_out(name, x, y):
    return add({'id': nid(name), 'type': 'mqtt out', 'z': TAB, 'name': 'MQTT objava', 'topic': '', 'qos': '0', 'retain': '', 'respTopic': '', 'contentType': '', 'userProps': '', 'correl': '', 'expiry': '', 'broker': BROKER, 'x': x, 'y': y, 'wires': []})
def mqtt_in(name, topic, wires, x, y):
    topic = PREFIX + topic
    return add({'id': nid(name), 'type': 'mqtt in', 'z': TAB, 'name': topic, 'topic': topic, 'qos': '0', 'datatype': 'json', 'broker': BROKER, 'nl': False, 'rap': True, 'rh': 0, 'inputs': 0, 'x': x, 'y': y, 'wires': [wires]})
# Os x je simulirani čas (msg.timestamp); graf hrani en dan. Omejitev števila točk (96) je grafe praznila.
def chart(name, label, ymin, ymax, order, x, y, colors):
    return add({'id': nid(name), 'type': 'ui_chart', 'z': TAB, 'name': label, 'group': G['omrezje'], 'order': order, 'width': '12', 'height': '4', 'label': label, 'chartType': 'line',
                'legend': 'true', 'xformat': 'HH:mm', 'interpolate': 'step', 'nodata': 'čakam na podatke …', 'dot': False, 'ymin': ymin, 'ymax': ymax, 'removeOlder': '1', 'removeOlderPoints': '',
                'removeOlderUnit': '86400', 'cutout': 0, 'useOneColor': False, 'useUTC': False, 'colors': colors + ['#ff7f0e', '#2ca02c', '#98df8a', '#d62728', '#ff9896', '#9467bd', '#c5b0d5'][: 9 - len(colors)],
                'outputs': 1, 'useDifferentColor': False, 'className': '', 'x': x, 'y': y, 'wires': [[]]})
def gauge(name, label, order, x, y):
    return add({'id': nid(name), 'type': 'ui_gauge', 'z': TAB, 'name': label, 'group': G['stanje'], 'order': order, 'width': '3', 'height': '3', 'gtype': 'gage', 'title': label, 'label': '%',
                'format': '{{value | number:0}}', 'min': 0, 'max': '100', 'colors': ['#e34948', '#eda100', '#1baf7a'], 'seg1': '20', 'seg2': '50', 'diff': False, 'className': '', 'x': x, 'y': y, 'wires': []})
def text(name, label, group, order, x, y, width='6'):
    return add({'id': nid(name), 'type': 'ui_text', 'z': TAB, 'group': G[group], 'order': order, 'width': width, 'height': '1', 'name': label, 'label': label, 'format': '{{msg.payload}}',
                'layout': 'col-center', 'className': '', 'style': False, 'font': '', 'fontSize': 16, 'color': '#000000', 'x': x, 'y': y, 'wires': []})

COLA, COLB = '#2a78d6', '#eb6834'
# --- vrstica 1: knjižnica ---
comment('c1', '1 · Knjižnica: model HEMS + fizika hiše', 'Ob zagonu (zavihek »On Start«) naloži model HEMS (engine.js iz prototipa) in pomožne funkcije v globalni kontekst (HEMS, NR).', 200, 40)
fn('knjiznica', 'Knjižnica HEMS (On Start)', '// Vsa koda je v zavihku »On Start«.\nreturn null;', 200, 80,
   init=engine + "\n\n// --- model je zdaj v globalThis.HEMS ---\nglobal.set('HEMS', globalThis.HEMS);\nglobal.set('HEMS_PREFIX', '" + PREFIX + "');\n\n" + rd('knjiznica.js') + "\nnode.status({ fill: 'green', shape: 'dot', text: 'model naložen' });\n")
# --- vrstica 2: fizični svet ---
comment('c2', '2 · Fizični svet: ura, vreme, meritve → MQTT', 'Vsak korak (15 min simuliranega časa) objavi hems/meritve; na začetku dneva še hems/napoved (ohranjeno sporočilo).', 220, 140)
UTXT = text('t_ura', 'Simulirani čas', 'stanje', 1, 720, 220)
MQO1 = mqtt_out('mqo1', 720, 180)
URA = fn('ura', 'Ura in vreme', rd('ura.js'), 470, 200, 2, [[MQO1], [UTXT]])
add({'id': nid('tik'), 'type': 'inject', 'z': TAB, 'name': 'tik 0,25 s', 'props': [{'p': 'payload'}, {'p': 'topic', 'vt': 'str'}], 'repeat': '0.25', 'crontab': '', 'once': True, 'onceDelay': '1',
     'topic': 'tik', 'payload': '', 'payloadType': 'date', 'x': 220, 'y': 200, 'wires': [[URA]]})
# --- vrstica 3: hiši A in B ---
comment('c3', '3 · Hiša A (pravila) in hiša B (izvršni del dvojčka)', 'Obe hiši dobita iste meritve. Hiša A se odloča po pravilih, hiša B izvaja ukaze dvojčka (hems/ukaz); če ukaza ni, preklopi na pravila.', 260, 280)
MQO2 = mqtt_out('mqo2', 760, 340)
HA = fn('hisaA', 'Hiša A – krmilnik s pravili', rd('hisaA.js'), 480, 320, 1, [[MQO2]])
HB = fn('hisaB', 'Hiša B – izvaja ukaze dvojčka', rd('hisaB.js'), 490, 370, 1, [[MQO2]])
mqtt_in('mqi1', 'hems/+', [HA, HB], 210, 340)
# --- vrstica 4: nadzorna plošča ---
comment('c4', '4 · Nadzorna plošča (Node-RED Dashboard)', 'Grafi omrežja, SOC in stroška za obe hiši. Odpri http://localhost:1880/ui', 240, 440)
CH1 = chart('ch1', 'Moč na priključku (uvoz + / izvoz −) [kW]', '', '', 1, 760, 480, [COLA, COLB])
CH2 = chart('ch2', 'Napolnjenost baterije SOC [%]', '0', '100', 2, 760, 520, [COLA, COLB])
CH3 = chart('ch3', 'Strošek od začetka dneva [€]', '', '', 3, 760, 560, [COLA, COLB])
GA, GB = gauge('ga', 'SOC hiša A', 2, 740, 600), gauge('gb', 'SOC hiša B', 3, 740, 640)
TX = text('t_prim', 'Strošek danes', 'stanje', 4, 740, 680)
TK = text('t_krm', 'Krmilnik hiše B', 'stanje', 5, 740, 720)
NAD = fn('nadzorna', 'Priprava za nadzorno ploščo', rd('nadzorna.js'), 480, 560, 7, [[CH1], [CH2], [CH3], [GA], [GB], [TX], [TK]])
URT = add({'id': nid('urnik_tpl'), 'type': 'ui_template', 'z': TAB, 'group': G['urnik'], 'name': 'Časovni trak', 'order': 2, 'width': '16', 'height': '9', 'format': rd('urnik_tpl.html'),
     'storeOutMessages': True, 'fwdInMessages': False, 'resendOnRefresh': True, 'templateScope': 'local', 'className': '', 'x': 760, 'y': 1320, 'wires': [[]]})
UTT = text('t_tar', 'Trenutna tarifa', 'urnik', 1, 760, 1360, width='16')
URN = fn('urnik', 'Urnik porabnikov in tarifa', rd('urnik.js'), 480, 1340, 2, [[URT], [UTT]])
POT = add({'id': nid('pov_tpl'), 'type': 'ui_template', 'z': TAB, 'group': G['povzetek'], 'name': 'Tabela dni', 'order': 3, 'width': '8', 'height': '5', 'format': rd('povzetek_tpl.html'),
     'storeOutMessages': True, 'fwdInMessages': False, 'resendOnRefresh': True, 'templateScope': 'local', 'className': '', 'x': 760, 'y': 1420, 'wires': [[]]})
POC = add({'id': nid('pov_ch'), 'type': 'ui_chart', 'z': TAB, 'name': 'Strošek po dnevih', 'group': G['povzetek'], 'order': 2, 'width': '8', 'height': '4', 'label': 'Strošek po dnevih [€]', 'chartType': 'bar',
     'legend': 'true', 'xformat': 'HH:mm:ss', 'interpolate': 'linear', 'nodata': 'prvi dan še teče …', 'dot': False, 'ymin': '', 'ymax': '', 'removeOlder': 1, 'removeOlderPoints': '', 'removeOlderUnit': '3600',
     'cutout': 0, 'useOneColor': False, 'useUTC': False, 'colors': [COLA, COLB, '#ff7f0e', '#2ca02c', '#98df8a', '#d62728', '#ff9896', '#9467bd', '#c5b0d5'], 'outputs': 1, 'useDifferentColor': False, 'className': '', 'x': 760, 'y': 1460, 'wires': [[]]})
POS = text('t_skupaj', 'Skupni prihranek B', 'povzetek', 1, 760, 1500, width='8')
POV = fn('povzetek', 'Dnevni povzetek', rd('povzetek.js'), 480, 1460, 3, [[POT], [POC], [POS]])
mqtt_in('mqi2', 'hems/stanje/+', [NAD, URN, POV], 230, 560)
comment('c8', '8 · Urnik porabnikov, tarifa in dnevni povzetek', 'Časovni trak pokaže, kdaj v hiši A in B delujejo porabniki in baterija glede na tarifo; povzetek zbira strošek obeh hiš po dnevih.', 260, 1290)
# --- vrstica 5: most do digitalnega dvojčka ---
comment('c5', '5 · Most do digitalnega dvojčka (WebSocket ws://localhost:1880/ws/hems)', 'Brskalnik ne govori neposredno MQTT prek TCP, zato Node-RED sporočila posreduje prek WebSocketa v obe smeri.', 330, 740)
WSO = add({'id': nid('wsout'), 'type': 'websocket out', 'z': TAB, 'name': 'k dvojčku', 'server': WSL, 'client': '', 'x': 760, 'y': 780, 'wires': []})
MV = fn('most_v_ws', 'MQTT → WebSocket', rd('most_v_ws.js'), 480, 780, 1, [[WSO]])
mqtt_in('mqi3', 'hems/#', [MV], 220, 780)
MQO3 = mqtt_out('mqo3', 760, 840)
MI = fn('most_iz_ws', 'WebSocket → MQTT (ukazi)', rd('most_iz_ws.js'), 490, 840, 2, [[MQO3], [WSO]])
add({'id': nid('wsin'), 'type': 'websocket in', 'z': TAB, 'name': 'od dvojčka', 'server': WSL, 'client': '', 'x': 230, 'y': 840, 'wires': [[MI]]})
# --- vrstica 6: nastavitve ---
comment('c6', '6 · Nastavitve z nadzorne plošče', '', 200, 920)
NST = fn('nastavitve', 'Nastavitve', rd('nastavitve.js'), 500, 1000, 3, [[nid('sl_oblacnost')], [nid('sl_hitrost')], [nid('sw_pavza')]])
add({'id': nid('zacetek'), 'type': 'inject', 'z': TAB, 'name': 'ob zagonu', 'props': [{'p': 'payload'}, {'p': 'topic', 'vt': 'str'}], 'repeat': '', 'crontab': '', 'once': True, 'onceDelay': '2', 'topic': 'zacetek', 'payload': '', 'payloadType': 'date', 'x': 230, 'y': 920, 'wires': [[NST]]})
for i, (k, lab, mn, mx, st) in enumerate([('oblacnost', 'Oblačnost (odstopanje od napovedi) [%]', 0, 80, 10), ('hitrost', 'Trajanje koraka [× 0,25 s]', 1, 8, 1)]):
    add({'id': nid('sl_' + k), 'type': 'ui_slider', 'z': TAB, 'name': lab, 'label': lab, 'tooltip': '', 'group': G['nastavitve'], 'order': i + 1, 'width': '6', 'height': '1', 'passthru': False,
         'outs': 'end', 'topic': k, 'topicType': 'str', 'min': mn, 'max': mx, 'step': st, 'className': '', 'x': 230, 'y': 960 + 40 * i, 'wires': [[NST]]})
add({'id': nid('sw_pavza'), 'type': 'ui_switch', 'z': TAB, 'name': 'Pavza', 'label': 'Pavza', 'tooltip': '', 'group': G['nastavitve'], 'order': 3, 'width': '3', 'height': '1', 'passthru': False,
     'decouple': 'false', 'topic': 'pavza', 'topicType': 'str', 'style': '', 'onvalue': 'true', 'onvalueType': 'bool', 'onicon': '', 'oncolor': '', 'offvalue': 'false', 'offvalueType': 'bool',
     'officon': '', 'offcolor': '', 'animate': False, 'className': '', 'x': 200, 'y': 1040, 'wires': [[NST]]})
add({'id': nid('bt_reset'), 'type': 'ui_button', 'z': TAB, 'name': 'Nov dan', 'group': G['nastavitve'], 'order': 4, 'width': '3', 'height': '1', 'passthru': False, 'label': 'Nov dan',
     'tooltip': 'Ponastavi uro in začne nov dan', 'color': '', 'bgcolor': '', 'className': '', 'icon': '', 'payload': '', 'payloadType': 'str', 'topic': 'ponastavi', 'topicType': 'str', 'x': 200, 'y': 1080, 'wires': [[URA]]})
# --- vrstica 7: Node-RED streže digitalnega dvojčka (ista izvornost → WebSocket ni blokiran) ---
comment('c7', '7 · Digitalni dvojček na http://localhost:1880/hems', 'Prenese hems_v3.html z GitHub Pages in ga postreže z istega strežnika kot WebSocket. Brskalniki namreč pogosto blokirajo povezavo s strani https na ws://localhost.', 290, 1200)
DVO = add({'id': nid('dv_out'), 'type': 'http response', 'z': TAB, 'name': '', 'statusCode': '', 'headers': {}, 'x': 820, 'y': 1240, 'wires': []})
DVF = fn('dv_fn', 'glava HTML', "msg.headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' };\nif (msg.statusCode !== 200) msg.payload = 'Ne morem prenesti prototipa (status ' + msg.statusCode + '). Odprite hems_v3.html lokalno.';\nmsg.statusCode = 200;\nreturn msg;", 640, 1240, 1, [[DVO]])
DVG = add({'id': nid('dv_get'), 'type': 'http request', 'z': TAB, 'name': 'prenesi hems_v3.html', 'method': 'GET', 'ret': 'txt', 'paytoqs': 'ignore', 'url': 'https://vsrobot-engineering.github.io/Komunikacijska-elektronika--HEMS/hems_v3.html', 'tls': '', 'persist': False, 'proxy': '', 'insecureHTTPParser': False, 'authType': '', 'senderr': False, 'headers': [], 'x': 430, 'y': 1240, 'wires': [[DVF]]})
add({'id': nid('dv_in'), 'type': 'http in', 'z': TAB, 'name': 'GET /hems (dvojček)', 'url': '/hems', 'method': 'get', 'upload': False, 'swaggerDoc': '', 'x': 200, 'y': 1240, 'wires': [[DVG]]})
add({'id': nid('dbg'), 'type': 'debug', 'z': TAB, 'name': 'vsa sporočila hems/#', 'active': False, 'tosidebar': True, 'console': False, 'tostatus': False, 'complete': 'true', 'targetType': 'full',
     'statusVal': '', 'statusType': 'auto', 'x': 480, 'y': 1140, 'wires': []})
mqtt_in('mqi4', 'hems/#', [nid('dbg')], 220, 1140)
(here / 'flows.json').write_text(json.dumps(nodes, ensure_ascii=False, indent=1))
print(len(nodes), 'nodes')
