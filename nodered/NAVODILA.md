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
| MQTT posrednik | privzeto `rlab.lucami.org:1883` (posrednik z vaj); za lokalni Mosquitto spremenite naslov v vozlišču »HEMS MQTT posrednik« na `localhost` |
| Paleta `node-red-dashboard` | Node-RED → meni ☰ → *Manage palette* → *Install* → `node-red-dashboard` |
| Brskalnik Chrome, Edge ali Firefox | za digitalnega dvojčka (`hems_v3.html`) |

## 2. Uvoz toka

> **Teme imajo predpono `ke-hems-vid/`** (npr. `ke-hems-vid/hems/meritve`), da se na skupnem posredniku ne mešamo z drugimi. Predpono spremenite v `build_flow.py` (`PREFIX`) in znova zaženite `python3 build_flow.py`. Dvojček v brskalniku vidi teme brez predpone, zato ga ni treba spreminjati.

> **Tok ne vsebuje vozlišča `ui_base`** (teme nadzorne plošče), da ne povozi nastavitev vaših obstoječih nadzornih plošč.

1. Zaženite posrednik MQTT, na primer `mosquitto -v`.
2. Zaženite Node-RED (`node-red`) in odprite http://localhost:1880.
3. V meniju ☰ izberite **Import**, nato **select a file to import** in izberite `flows.json`. Kliknite **Import**.
4. Kliknite **Deploy**.

Po nekaj sekundah naj bo stanje vozlišč na zavihku *HEMS – digitalni dvojček* takšno:

- *Knjižnica HEMS*: zelena pika, »model naložen«;
- *Hiša A*: modra pika z uro, SOC in stroškom;
- *Hiša B*: rumena pika, »pravila (ni ukaza)«, dokler dvojček ni povezan;
- vozlišča MQTT: »connected«.

Nadzorna plošča je na **http://localhost:1880/ui** in ima dva zavihka:

- **HEMS**: ura, merilnika SOC, strošek danes, krmilnik hiše B, grafi moči, SOC in stroška ter nastavitve simulacije;
- **HEMS – urnik in povzetek**: časovni trak tarife (VT/MT) in porabnikov hiš A in B skozi dan (kdaj teče pralni stroj, polnjenje EV, baterija …) ter dnevni povzetek s stolpčnim grafom stroškov po dnevih in skupnim prihrankom. Nova vrstica povzetka se pojavi ob koncu vsakega dneva. Brez povezanega dvojčka je prihranek 0 €, ker hiša B takrat deluje po pravilih kot hiša A.

## 3. Povezava digitalnega dvojčka

**Priporočeno:** odprite **http://localhost:1880/hems**. Node-RED stran z dvojčkom prenese z GitHub Pages in jo postreže sam, zato se dvojček samodejno nastavi na Node-RED (WebSocket na istem strežniku). Izberite **modul 7** in kliknite **▶ Poveži**. Stanje *Hiše B* v Node-RED se obarva zeleno: »dvojček«.

Odpiranje `hems_v3.html` z GitHub Pages (`https://…`) in povezava na `ws://localhost` brskalniki pogosto blokirajo (mešana vsebina, dostop do lokalnega omrežja). Lokalno shranjena datoteka `hems_v3.html` običajno deluje.

Če Node-RED ni nameščen, izberite **Demo**: isti funkcijski vozli tečejo kar v brskalniku.

## 4. Teme MQTT

| Tema | Kdo objavi | Vsebina (JSON) |
|---|---|---|
| `hems/napoved` (ohranjeno) | Ura in vreme, na začetku dneva | `dan, N, dt, p` (parametri hiše), `pvFc[]`, `baseFc[]`, `buy[]`, `sell[]` |
| `hems/meritve` | Ura in vreme, vsak korak | `dan, t, ura, dt, pv, base, buy, sell` |
| `hems/ukaz` | digitalni dvojček | `dan, t, P{hp, boiler, wash, dish, ev}, ch, dis, plan{imp, exp, soc}` |
| `hems/stanje/A`, `hems/stanje/B` | hiša A, hiša B | `pv, base, load, P{…}, ch, dis, imp, exp, soc, cena, strosek, krmilnik` |

Vsa sporočila lahko spremljate v terminalu:

```
mosquitto_sub -h rlab.lucami.org -t 'ke-hems-vid/hems/#' -v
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
| `[ui_base] / [ui_gauge] TypeError: Cannot read properties of undefined (reading 'value')` | Prva različica toka je vsebovala vozlišče `ui_base` z nepopolno temo, ki je pokvarila vse merilnike. Glejte točko 8. |
| `Connection failed to broker: mqtt://localhost:1883` | Lokalni posrednik ne teče. Uporabite posrednik z vaj (`rlab.lucami.org`) ali zaženite Mosquitto. Posrednik `rlab` zahteva uporabniško ime in geslo, ki se ne izvozita: v vseh vozliščih MQTT na zavihku HEMS izberite obstoječo konfiguracijo »rlab« (z uporabnikom), nato izbrišite »HEMS MQTT posrednik«. |
| Hiša B občasno kaže »pravila (ni ukaza)« | Ukaz dvojčka gre prek posrednika MQTT in včasih ne pride pred naslednjim korakom. Trajanje koraka nastavite na vsaj 2 (0,5 s), na oddaljenem posredniku raje 4 (1 s). |
| Dvojček: »ni povezave – ali Node-RED teče?« | Preverite, da je tok nameščen (Deploy) in da je naslov `ws://localhost:1880/ws/hems`. |
| Stran z GitHub Pages se ne poveže | Brskalnik s strani `https` ne dovoli povezave `ws://localhost`. Odprite http://localhost:1880/hems (točka 3). |
| Knjižnica javi napako pri `global.set` | V `settings.js` mora biti privzeti kontekst v pomnilniku (`memory`), ker se shranjujejo funkcije. |

## 7. Datoteke

- `flows.json` – tok za uvoz v Node-RED; zgradi ga `build_flow.py`.
- `knjiznica.js`, `ura.js`, `hisaA.js`, `hisaB.js`, `most_v_ws.js`, `most_iz_ws.js`, `nadzorna.js`, `nastavitve.js` – koda funkcijskih vozlišč (berljiva kopija).
- Model HEMS (`engine.js`) je v vozlišču *Knjižnica* (zavihek *On Start*) in je enak kot v prototipu.

Vse vrednosti (gospodinjstvo, PV 6 kWp, baterija 10 kWh, dvotarifni sistem, model oblačnosti) so simulacijske predpostavke.

## 8. Posodobitev s prve različice toka

Če ste uvozili prvo različico (z `ui_base` in posrednikom `localhost`):

1. **Odstranite staro temo:** meni ☰ → *Configuration nodes* → poiščite `ui_base` »HEMS – nadzorna plošča« (id `c280e281e5a65991`) → *Delete*.
2. **Obnovite temo nadzorne plošče:** v desni stranski vrstici odprite zavihek *dashboard* → *Theme*, izberite *Light (default)* (ali svojo prejšnjo temo) in kliknite **Deploy**. Node-RED ustvari nov, popoln `ui_base` in merilniki znova delujejo.
3. **Izbrišite stari zavihek** *HEMS – digitalni dvojček* (dvoklik na zavihek → *Delete*) in konfiguracijo »Lokalni MQTT posrednik«.
4. **Uvozite nov `flows.json`** in kliknite **Deploy**. Če Node-RED javi, da vozlišča že obstajajo, izberite *Replace*.
