# HEMS – digitalni dvojček z Node-RED in MQTT: navodila za zagon

Ta mapa poveže prototip HEMS (različica 3, modul 7) z Node-RED in MQTT, kot ju uporabljamo pri vajah.

- **Node-RED** simulira »fizično« hišo. Objavlja meritve proizvodnje PV, osnovne porabe in cen ter vodi dve enaki hiši:
  - **hiša A** se odloča po pravilih (način A);
  - **hiša B** izvaja ukaze digitalnega dvojčka.
- **Digitalni dvojček** teče v brskalniku (`hems_v3.html`, modul 7). Z modelom HEMS (način B) iz napovedi naredi načrt za cel dan in vsak korak hiši B pošlje ukaz.
- **Nadzorna plošča** (Node-RED Dashboard) sproti prikazuje obe hiši.

```
Ura in vreme ──► MQTT (hems/napoved, hems/meritve) ──► Hiša A (pravila) ──► hems/stanje/A ──► nadzorna plošča
                                                   └─► Hiša B (izvršni del) ──► hems/stanje/B ──┘
                         hems/# ──► most WebSocket ◄──► digitalni dvojček (brskalnik) ──► hems/ukaz ──► Hiša B
```

## 1. Kaj potrebujete

| Del | Opomba |
|---|---|
| Node-RED 3.x ali novejši | `npm install -g --unsafe-perm node-red` (potreben je Node.js 18+) |
| MQTT posrednik na `localhost:1883` | npr. Mosquitto iz vaj. Za drug naslov uredite vozlišče »Lokalni MQTT posrednik«. |
| Paleta `node-red-dashboard` | Node-RED → meni ☰ → *Manage palette* → *Install* → `node-red-dashboard` |
| Brskalnik Chrome, Edge ali Firefox | za digitalnega dvojčka (`hems_v3.html`) |

## 2. Uvoz toka

1. Zaženite posrednik MQTT, na primer `mosquitto -v`.
2. Zaženite Node-RED (`node-red`) in odprite http://localhost:1880.
3. V meniju ☰ izberite **Import**, nato **select a file to import** in izberite `flows.json`. Kliknite **Import**.
4. Kliknite **Deploy**.

Po nekaj sekundah naj bo stanje vozlišč na zavihku *HEMS – digitalni dvojček* takšno:

- *Knjižnica HEMS*: zelena pika, »model naložen«;
- *Hiša A*: modra pika z uro, SOC in stroškom;
- *Hiša B*: rumena pika, »pravila (ni ukaza)«, dokler dvojček ni povezan;
- vozlišča MQTT: »connected«.

Nadzorna plošča je na **http://localhost:1880/ui**.

## 3. Povezava digitalnega dvojčka

1. Odprite `hems_v3.html`, lokalno ali na GitHub Pages, in izberite **modul 7 – Digitalni dvojček**.
2. Pri *Vir podatkov* izberite **Node-RED (WebSocket)**. Naslov je `ws://localhost:1880/ws/hems`.
3. Kliknite **▶ Poveži**. Status se spremeni v »povezano z Node-RED«. Dvojček zahteva zadnjo napoved in začne pošiljati ukaze.
4. V Node-RED se stanje *Hiše B* obarva zeleno: »dvojček«.

Če Node-RED ni nameščen, izberite **Demo**. V tem načinu isti funkcijski vozli tečejo kar v brskalniku.

## 4. Teme MQTT

| Tema | Kdo objavi | Vsebina (JSON) |
|---|---|---|
| `hems/napoved` (ohranjeno) | Ura in vreme, na začetku dneva | `dan, N, dt, p` (parametri hiše), `pvFc[]`, `baseFc[]`, `buy[]`, `sell[]` |
| `hems/meritve` | Ura in vreme, vsak korak | `dan, t, ura, dt, pv, base, buy, sell` |
| `hems/ukaz` | digitalni dvojček | `dan, t, P{hp, boiler, wash, dish, ev}, ch, dis, plan{imp, exp, soc}` |
| `hems/stanje/A`, `hems/stanje/B` | hiša A, hiša B | `pv, base, load, P{…}, ch, dis, imp, exp, soc, cena, strosek, krmilnik` |

Vsa sporočila lahko spremljate v terminalu:

```
mosquitto_sub -h localhost -t 'hems/#' -v
```

Druga možnost je vozlišče *debug* (»vsa sporočila hems/#«): v Node-RED ga vključite z gumbom na desni.

## 5. Predlog predstavitve (5 minut)

1. Odprite nadzorno ploščo in pokažite, da se brez dvojčka hiši A in B obnašata enako (stanje hiše B: »pravila«).
2. V prototipu povežite dvojčka in pokažite, da hiša B preklopi na »dvojček«. Ponoči v MT polni baterijo in vozilo, strošek B je nižji.
3. Na nadzorni plošči nastavite oblačnost na 60 %. Od naslednjega dne vreme bolj odstopa od napovedi: odstopanje modela (RMSE) naraste, prihranek se zmanjša.
4. Zaprite zavihek z dvojčkom. Hiša B se v naslednjem koraku vrne na pravila (varni način).

## 6. Težave

| Težava | Rešitev |
|---|---|
| »Flows stopped due to missing node types« | Namestite `node-red-dashboard` (točka 1). |
| Vozlišča MQTT kažejo »disconnected« | Posrednik ne teče ali ni na `localhost:1883`. Uredite vozlišče »Lokalni MQTT posrednik«. |
| Dvojček: »ni povezave – ali Node-RED teče?« | Preverite, da je tok nameščen (Deploy) in da je naslov `ws://localhost:1880/ws/hems`. |
| Stran z GitHub Pages se ne poveže (npr. Safari) | Nekateri brskalniki s strani `https` ne dovolijo povezave `ws://`. Odprite `hems_v3.html` kot lokalno datoteko. |
| Knjižnica javi napako pri `global.set` | V `settings.js` mora biti privzeti kontekst v pomnilniku (`memory`), ker se shranjujejo funkcije. |

## 7. Datoteke

- `flows.json` – tok za uvoz v Node-RED; zgradi ga `build_flow.py`.
- `knjiznica.js`, `ura.js`, `hisaA.js`, `hisaB.js`, `most_v_ws.js`, `most_iz_ws.js`, `nadzorna.js`, `nastavitve.js` – koda funkcijskih vozlišč (berljiva kopija).
- Model HEMS (`engine.js`) je v vozlišču *Knjižnica* (zavihek *On Start*) in je enak kot v prototipu.

Vse vrednosti (gospodinjstvo, PV 6 kWp, baterija 10 kWh, dvotarifni sistem, model oblačnosti) so simulacijske predpostavke.
