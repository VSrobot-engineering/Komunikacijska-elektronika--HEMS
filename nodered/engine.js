/* ==========================================================================
   HEMS – simulacijski model (čisti JavaScript, brez odvisnosti)
   Vse privzete vrednosti so SIMULACIJSKE PREDPOSTAVKE za demonstracijo,
   ne podatki iz magistrskih nalog.
   ========================================================================== */
(function (root) {
  'use strict';

  const DEFAULTS = {
    dt: 0.25, // časovni korak [h]
    pv: { on: true, Pp: 6.0, factor: 1.0, season: 'pomlad', sunrise: 6.5, sunset: 19.5, peak: 0.75 },
    bat: { on: true, cap: 10, Pch: 5, Pdis: 5, soc0: 50, socMin: 10, socMax: 95, etaCh: 95, etaDis: 95 },
    grid: {
      tariff: 'dvotarifna', vt: 0.20, mt: 0.12, vtStart: 6, vtEnd: 22, sell: 0.06,
      dynAdd: 0.08, dynSellFactor: 1.0, Pimp: 11, Pexp: 11
    },
    loads: {
      base: { on: true, E: 7.0, shape: 'standard' },
      hp: { on: true, E: 9.0, Pmax: 3.0, flex: true },
      boiler: { on: true, E: 4.0, P: 2.0, s: 10, e: 20, start: 17 },
      wash: { on: true, P: 1.2, D: 2.0, s: 8, e: 22, start: 19 },
      dish: { on: true, P: 1.0, D: 2.0, s: 8, e: 23, start: 21 },
      ev: { on: true, E: 14.0, P: 7.4, s: 18, e: 7, start: 18 }
    },
    hems: { gridCharge: true, terminal: true, forecast: true, fcErr: 0 },
    profile: 'standard',
    hhCount: 3,
    community: { mode: 'none', Ptp: 12 },
    households: [
      { profile: 'par', pv: true, bat: true },
      { profile: 'druzina', pv: true, bat: false },
      { profile: 'upokojenca', pv: false, bat: false },
      { profile: 'domaDelo', pv: true, bat: true }
    ]
  };

  /* ---------- profili porabe uporabnikov (simulacijske predpostavke) ---------- */
  const PROFILES = {
    standard: { label: 'Privzeto gospodinjstvo', short: 'Privzeto', base: { E: 7.0, shape: 'standard' }, hp: { E: 9 },
      boiler: { E: 4, start: 17 }, wash: { on: true, start: 19 }, dish: { on: true, start: 21 }, ev: { on: true, E: 14, s: 18, e: 7 },
      opis: 'Referenčni profil prototipa: jutranja in večerna konica, EV zvečer.' },
    par: { label: 'Zaposlen par (odsoten 8–17)', short: 'Zaposlen par', base: { E: 6.0, shape: 'par' }, hp: { E: 8 },
      boiler: { E: 3.5, start: 18 }, wash: { on: true, start: 19 }, dish: { on: true, start: 21 }, ev: { on: true, E: 12, s: 18, e: 7 },
      opis: 'Podnevi skoraj ni porabe; konici zjutraj in zvečer; vozilo doma od 18.00 do 7.00.' },
    druzina: { label: 'Družina z otroki', short: 'Družina', base: { E: 10.0, shape: 'druzina' }, hp: { E: 11 },
      boiler: { E: 6, start: 17 }, wash: { on: true, start: 17 }, dish: { on: true, start: 20 }, ev: { on: true, E: 16, s: 17, e: 7 },
      opis: 'Največja poraba: več tople vode, popoldanska in večerna konica, večje vozilo.' },
    upokojenca: { label: 'Upokojenca (doma ves dan)', short: 'Upokojenca', base: { E: 6.5, shape: 'doma' }, hp: { E: 9 },
      boiler: { E: 3, start: 10 }, wash: { on: true, start: 10 }, dish: { on: true, start: 13 }, ev: { on: false, E: 0, s: 18, e: 7 },
      opis: 'Poraba razporejena čez dan s konico ob kosilu; brez električnega vozila.' },
    domaDelo: { label: 'Delo od doma', short: 'Delo od doma', base: { E: 8.0, shape: 'pisarna' }, hp: { E: 9 },
      boiler: { E: 4, start: 18 }, wash: { on: true, start: 12 }, dish: { on: true, start: 14 }, ev: { on: true, E: 6, s: 18, e: 8 },
      opis: 'Enakomerna dnevna poraba (računalniki, pisarna doma), manjše vozilo.' }
  };
  /** Uveljavi profil uporabnika na parametrih; porabniki izven seznama allowed ostanejo izključeni. */
  function applyProfile(p, key, allowed) {
    const pr = PROFILES[key] || PROFILES.standard, L = p.loads;
    const ok = (k) => !allowed || allowed.includes(k);
    p.profile = key;
    L.base.E = pr.base.E; L.base.shape = pr.base.shape; L.base.on = ok('base');
    L.hp.E = pr.hp.E; L.hp.on = ok('hp');
    L.boiler.E = pr.boiler.E; L.boiler.start = pr.boiler.start; L.boiler.on = ok('boiler');
    L.wash.start = pr.wash.start; L.wash.on = pr.wash.on && ok('wash');
    L.dish.start = pr.dish.start; L.dish.on = pr.dish.on && ok('dish');
    L.ev.E = pr.ev.E; L.ev.s = pr.ev.s; L.ev.e = pr.ev.e; L.ev.start = pr.ev.s; L.ev.on = pr.ev.on && ok('ev');
    return p;
  }

  const LOAD_KEYS = ['base', 'hp', 'boiler', 'wash', 'dish', 'ev'];
  const LOAD_NAMES = {
    base: 'Osnovna poraba', hp: 'Toplotna črpalka', boiler: 'Električni bojler',
    wash: 'Pralni stroj', dish: 'Pomivalni stroj', ev: 'Polnjenje EV'
  };
  const SEASONS = {
    poletje: { sunrise: 5.5, sunset: 20.5, peak: 0.78, label: 'Poletje (jasno)' },
    pomlad: { sunrise: 6.5, sunset: 19.5, peak: 0.75, label: 'Pomlad / jesen' },
    zima: { sunrise: 7.5, sunset: 16.5, peak: 0.55, label: 'Zima' }
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const SUB = 12; // podkoraki za povprečenje profilov znotraj koraka
  const EPS = 1e-7;

  /* ---------- pomožne funkcije ---------- */
  function avgOverStep(fn, k, dt) {
    let s = 0;
    for (let j = 0; j < SUB; j++) s += fn(k * dt + (j + 0.5) * dt / SUB);
    return s / SUB;
  }
  const gauss = (t, m, s) => Math.exp(-0.5 * ((t - m) / s) ** 2);

  /** Ali je korak k (interval [k·dt, (k+1)·dt)) v celoti znotraj okna [s, e)? Okno lahko prečka polnoč. */
  function inWindow(k, dt, s, e) {
    const a = k * dt + EPS, b = (k + 1) * dt - EPS;
    if (Math.abs(s - e) < EPS) return true; // celodnevno okno
    if (s < e) return a >= s && b <= e;
    return a >= s || b <= e;
  }

  /* ---------- profili ---------- */
  function pvShape(t, pv) {
    if (t <= pv.sunrise || t >= pv.sunset) return 0;
    return Math.sin(Math.PI * (t - pv.sunrise) / (pv.sunset - pv.sunrise)) ** 2;
  }
  function pvProfile(p, N) {
    const pv = p.pv, out = new Array(N).fill(0);
    if (!pv.on) return out;
    for (let k = 0; k < N; k++) out[k] = pv.Pp * pv.factor * pv.peak * avgOverStep((t) => pvShape(t, pv), k, p.dt);
    return out;
  }
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const BASE_SHAPES = {
    standard: (t) => 0.25 + 0.9 * gauss(t, 7.5, 1.0) + 0.35 * gauss(t, 12.5, 1.2) + 1.3 * gauss(t, 19.5, 1.8),
    par: (t) => 0.2 + 1.0 * gauss(t, 6.8, 0.8) + 1.6 * gauss(t, 19.5, 1.6) + 0.3 * gauss(t, 22, 1),
    druzina: (t) => 0.3 + 1.0 * gauss(t, 7, 1.0) + 0.55 * gauss(t, 13.5, 1.5) + 1.5 * gauss(t, 19, 2.0),
    doma: (t) => 0.25 + 0.6 * gauss(t, 8, 1.2) + 1.0 * gauss(t, 12, 1.3) + 0.4 * gauss(t, 15.5, 2.0) + 0.9 * gauss(t, 19, 1.8),
    pisarna: (t) => 0.25 + 0.7 * gauss(t, 7.5, 1.0) + 0.45 * sig((t - 8.5) * 3) * sig((17.5 - t) * 3) + 1.0 * gauss(t, 19.5, 1.8)
  };
  function baseShape(t, shape) { return (BASE_SHAPES[shape] || BASE_SHAPES.standard)(t); }
  function hpShape(t) { return 1 + 0.35 * Math.cos(2 * Math.PI * (t - 5) / 24); } // več ponoči/zjutraj (hladneje)

  function normalizedProfile(shapeFn, E, N, dt) {
    const raw = []; let sum = 0;
    for (let k = 0; k < N; k++) { const v = avgOverStep(shapeFn, k, dt); raw.push(v); sum += v * dt; }
    return raw.map((v) => (sum > 0 ? v * E / sum : 0));
  }

  function dynPrice(t) { // demonstracijska krivulja borzne cene [€/kWh] (\"račja krivulja\")
    return 0.10 + 0.06 * gauss(t, 8, 1.5) - 0.06 * gauss(t, 13.5, 2.5) + 0.12 * gauss(t, 19.5, 1.8) - 0.02 * gauss(t, 3.5, 2.5);
  }
  function priceProfile(p, N) {
    const g = p.grid, buy = [], sell = [];
    for (let k = 0; k < N; k++) {
      if (g.tariff === 'dvotarifna') {
        const vt = midIn(k, p.dt, g.vtStart, g.vtEnd); // tarifni blok po sredini koraka
        buy.push(vt ? g.vt : g.mt); sell.push(g.sell);
      } else {
        const b = avgOverStep(dynPrice, k, p.dt);
        buy.push(+(b + g.dynAdd).toFixed(5)); sell.push(+Math.max(0, b * g.dynSellFactor).toFixed(5));
      }
    }
    return { buy, sell };
  }
  function midIn(k, dt, s, e) {
    const m = (k + 0.5) * dt;
    return s < e ? m >= s && m < e : m >= s || m < e;
  }

  /* ---------- porabniki ---------- */
  function machineSteps(m, dt) {
    const n = Math.max(1, Math.round(m.D / dt));
    return { n, Peff: m.P * m.D / (n * dt) }; // energija cikla ostane P·D
  }
  function machineStarts(m, N, dt, n) {
    const starts = [];
    for (let k = 0; k + n <= N; k++) {
      let ok = true;
      for (let j = 0; j < n; j++) if (!inWindow(k + j, dt, m.s, m.e)) { ok = false; break; }
      if (ok) starts.push(k);
    }
    return starts;
  }
  function allowedSteps(l, N, dt) {
    const a = [];
    for (let k = 0; k < N; k++) if (inWindow(k, dt, l.s, l.e)) a.push(k);
    return a;
  }

  /** Pripravi vse vhodne podatke za izbrani korak (skupno za oba načina in za MILP-preverjanje). */
  function prepare(params) {
    const p = params, dt = p.dt, N = Math.round(24 / dt);
    const L = p.loads;
    const pv = pvProfile(p, N);
    const pr = priceProfile(p, N);
    const base = L.base.on ? normalizedProfile((t) => baseShape(t, L.base.shape), L.base.E, N, dt) : new Array(N).fill(0);
    let hpRef = L.hp.on ? normalizedProfile(hpShape, L.hp.E, N, dt) : new Array(N).fill(0);
    // HP referenčni profil omejimo z Pmax (preostanek bi bil nepokrit)
    hpRef = hpRef.map((v) => Math.min(v, L.hp.Pmax));
    const hpBlocks = [];
    const bl = Math.max(1, Math.round(6 / dt)); // 6-urni bloki toplotne vztrajnosti
    for (let b = 0; b < N; b += bl) {
      const idx = []; let E = 0;
      for (let k = b; k < Math.min(N, b + bl); k++) { idx.push(k); E += hpRef[k] * dt; }
      hpBlocks.push({ idx, E });
    }
    const machines = {};
    ['wash', 'dish'].forEach((key) => {
      const m = L[key]; const { n, Peff } = machineSteps(m, dt);
      machines[key] = { n, Peff, starts: m.on ? machineStarts(m, N, dt, n) : [], pref: Math.round(m.start / dt) % N };
    });
    const cont = {};
    ['boiler', 'ev'].forEach((key) => {
      const l = L[key];
      cont[key] = { allowed: l.on ? allowedSteps(l, N, dt) : [], pref: Math.round(l.start / dt) % N };
    });
    const D = { N, dt, pv, buy: pr.buy, sell: pr.sell, base, hpRef, hpBlocks, machines, cont };
    // zunanji vhodni podatki (npr. napoved iz Node-RED za digitalnega dvojčka)
    if (p.ext) ['pv', 'base', 'buy', 'sell'].forEach((k) => { if (Array.isArray(p.ext[k]) && p.ext[k].length === N) D[k] = p.ext[k].slice(); });
    return D;
  }

  /* ---------- razvrščanje porabnikov ---------- */
  // Način A: po nastavitvah uporabnika
  function scheduleA(p, D) {
    const { N, dt } = D, L = p.loads, sched = {}, unmet = {};
    sched.base = D.base.slice();
    sched.hp = D.hpRef.slice();
    ['boiler', 'ev'].forEach((key) => {
      const l = L[key], arr = new Array(N).fill(0);
      let rem = l.on ? l.E : 0;
      const allowedSet = new Set(D.cont[key].allowed);
      for (let i = 0; i < N && rem > EPS; i++) {
        const k = (D.cont[key].pref + i) % N;
        if (!allowedSet.has(k)) continue;
        const e = Math.min(l.P * dt, rem); arr[k] = e / dt; rem -= e;
      }
      sched[key] = arr; unmet[key] = Math.max(0, rem);
    });
    ['wash', 'dish'].forEach((key) => {
      const m = D.machines[key], arr = new Array(N).fill(0);
      if (L[key].on) {
        if (m.starts.length) {
          let best = m.starts[0];
          m.starts.forEach((k) => { if (Math.abs(k - m.pref) < Math.abs(best - m.pref)) best = k; });
          for (let j = 0; j < m.n; j++) arr[best + j] = m.Peff;
          unmet[key] = 0; sched[key + 'Start'] = best;
        } else unmet[key] = L[key].P * L[key].D;
      } else unmet[key] = 0;
      sched[key] = arr;
    });
    return { sched, unmet };
  }

  // Način B: hevristika – razvrščanje po efektivni mejni ceni (PV-prebitek = odkupna cena, sicer nakupna)
  function scheduleB(p, D) {
    const { N, dt } = D, L = p.loads, sched = {}, unmet = {};
    sched.base = D.base.slice();
    const resid = D.pv.map((v, k) => v - D.base[k]); // prebitek PV [kW]
    const hpFlex = L.hp.on && L.hp.flex;
    if (!hpFlex) { sched.hp = D.hpRef.slice(); for (let k = 0; k < N; k++) resid[k] -= sched.hp[k]; }

    // usklajevanje v skupnosti (zaporedno odločanje): agg = neto uvoz že razporejenih gospodinjstev [kW]
    const C = p.coord || null, agg = C ? C.agg : null, kap = C ? C.kappa : 0;
    const Ptp = C && C.Ptp > 0 ? C.Ptp : Infinity;
    const marg = (k) => (resid[k] * dt > EPS ? D.sell[k] : D.buy[k]) + (agg ? kap * (agg[k] + Math.max(0, -resid[k])) : 0);
    function greedy(steps, E, Pmax, arr) {
      let rem = greedyPass(steps, E, Pmax, arr, true);
      if (rem > EPS && isFinite(Ptp)) rem = greedyPass(steps, rem, Pmax, arr, false);
      return rem;
    }
    function greedyPass(steps, E, Pmax, arr, useLim) {
      let rem = E;
      const delta = Math.max(0.005, Math.min(0.05, E / 60));
      let guard = 0;
      while (rem > EPS && guard++ < 100000) {
        let best = -1, bp = Infinity, bs = -Infinity;
        for (const k of steps) {
          if (arr[k] >= Pmax - EPS) continue;
          if (useLim && agg && Ptp - agg[k] + resid[k] <= EPS) continue; // skupna omejitev moči (TP)
          const pr = marg(k);
          if (pr < bp - 1e-12 || (Math.abs(pr - bp) <= 1e-12 && resid[k] > bs)) { best = k; bp = pr; bs = resid[k]; }
        }
        if (best < 0) break;
        let e = Math.min(delta, rem, (Pmax - arr[best]) * dt);
        if (resid[best] * dt > EPS) e = Math.min(e, resid[best] * dt); // ne prečkaj meje prebitka
        if (useLim && agg && isFinite(Ptp)) e = Math.min(e, (Ptp - agg[best] + resid[best]) * dt);
        arr[best] += e / dt; resid[best] -= e / dt; rem -= e;
      }
      return Math.max(0, rem);
    }

    // zvezni prilagodljivi porabniki – večji najprej
    const items = [];
    if (L.ev.on) items.push({ key: 'ev', E: L.ev.E });
    if (hpFlex) items.push({ key: 'hp', E: L.hp.E });
    if (L.boiler.on) items.push({ key: 'boiler', E: L.boiler.E });
    items.sort((a, b) => b.E - a.E);
    ['ev', 'boiler', 'hp'].forEach((k) => { sched[k] = sched[k] || new Array(N).fill(0); unmet[k] = 0; });
    for (const it of items) {
      if (it.key === 'hp') {
        let u = 0;
        for (const b of D.hpBlocks) u += greedy(b.idx, b.E, L.hp.Pmax, sched.hp);
        unmet.hp = u;
      } else {
        unmet[it.key] = greedy(D.cont[it.key].allowed, L[it.key].E, L[it.key].P, sched[it.key]);
      }
    }
    // nepretrgani cikli strojev – izbira začetka z najnižjim mejnim stroškom
    ['wash', 'dish'].forEach((key) => {
      const m = D.machines[key], arr = new Array(N).fill(0);
      unmet[key] = 0;
      if (L[key].on) {
        if (!m.starts.length) unmet[key] = L[key].P * L[key].D;
        else {
          let best = -1, bc = Infinity;
          for (const k of m.starts) {
            let c = 0;
            for (let j = 0; j < m.n; j++) {
              const t = k + j, sur = Math.max(0, resid[t]);
              c += (D.sell[t] * Math.min(m.Peff, sur) + D.buy[t] * Math.max(0, m.Peff - sur)) * dt;
              if (agg) {
                const impAfter = Math.max(0, m.Peff - resid[t]);
                c += kap * dt * m.Peff * (agg[t] + impAfter);
                if (agg[t] + impAfter > Ptp + 1e-9) c += 10;
              }
            }
            const better = c < bc - 1e-9 || (Math.abs(c - bc) <= 1e-9 && Math.abs(k - m.pref) < Math.abs(best - m.pref));
            if (better) { bc = c; best = k; }
          }
          for (let j = 0; j < m.n; j++) { arr[best + j] = m.Peff; resid[best + j] -= m.Peff; }
          sched[key + 'Start'] = best;
        }
      }
      sched[key] = arr;
    });
    return { sched, unmet };
  }

  // Način B BREZ NAPOVEDI: HEMS pozna le preteklost in trenutno stanje (prebitek PV, trenutna cena, rok naprave)
  function scheduleOnline(p, D) {
    const { N, dt } = D, L = p.loads, sched = {}, unmet = {};
    sched.base = D.base.slice();
    const resid = D.pv.map((v, k) => v - D.base[k]);
    const hpFlex = L.hp.on && L.hp.flex;
    if (!hpFlex) { sched.hp = D.hpRef.slice(); for (let k = 0; k < N; k++) resid[k] -= sched.hp[k]; }
    else sched.hp = new Array(N).fill(0);
    const items = [];
    if (L.ev.on) items.push({ key: 'ev', steps: D.cont.ev.allowed, E: L.ev.E, P: L.ev.P });
    if (hpFlex) D.hpBlocks.forEach((b) => items.push({ key: 'hp', steps: b.idx, E: b.E, P: L.hp.Pmax }));
    if (L.boiler.on) items.push({ key: 'boiler', steps: D.cont.boiler.allowed, E: L.boiler.E, P: L.boiler.P });
    items.forEach((it) => { it.rem = it.E; it.set = new Set(it.steps); sched[it.key] = sched[it.key] || new Array(N).fill(0); });
    ['ev', 'boiler'].forEach((k) => { sched[k] = sched[k] || new Array(N).fill(0); });
    const mach = ['wash', 'dish'].filter((k) => L[k].on).map((k) => ({ key: k, m: D.machines[k], started: false }));
    ['wash', 'dish'].forEach((k) => { sched[k] = new Array(N).fill(0); unmet[k] = 0; });
    let seenMin = Infinity;
    for (let t = 0; t < N; t++) {
      seenMin = Math.min(seenMin, D.buy[t]);
      const cheapNow = D.buy[t] <= seenMin + 1e-9; // najnižja cena, kar jih je HEMS do zdaj videl
      for (const it of items) {
        if (!it.set.has(t) || it.rem <= EPS) continue;
        const after = it.steps.filter((s) => s > t).length;
        const must = Math.max(0, it.rem - after * it.P * dt) / dt; // rok: kar se ne bo več dalo dovesti
        let want = 0;
        if (resid[t] > EPS) want = Math.min(it.P, resid[t]);
        if (cheapNow) want = it.P;
        let head = Math.max(0, p.grid.Pimp + resid[t]); // prosta priključna moč (uvoz = −resid)
        if (p.coord && p.coord.Ptp > 0) head = Math.min(head, Math.max(0, p.coord.Ptp - p.coord.agg[t] + resid[t])); // skupna omejitev
        want = Math.min(want, head);
        const P = Math.min(it.P - sched[it.key][t], it.rem / dt, Math.max(must, want));
        if (P > EPS) { sched[it.key][t] += P; resid[t] -= P; it.rem -= P * dt; }
      }
      for (const mc of mach) {
        if (mc.started || !mc.m.starts.includes(t)) continue;
        const last = mc.m.starts[mc.m.starts.length - 1];
        let fits = true;
        for (let j = 0; j < mc.m.n; j++) {
          if (p.grid.Pimp + resid[t + j] < mc.m.Peff) fits = false;
          if (p.coord && p.coord.Ptp > 0 && p.coord.Ptp - p.coord.agg[t + j] + resid[t + j] < mc.m.Peff) fits = false;
        }
        if (((resid[t] >= 0.5 * mc.m.Peff || cheapNow) && fits) || t === last) {
          for (let j = 0; j < mc.m.n; j++) { sched[mc.key][t + j] = mc.m.Peff; resid[t + j] -= mc.m.Peff; }
          sched[mc.key + 'Start'] = t; mc.started = true;
        }
      }
    }
    unmet.ev = 0; unmet.boiler = 0; unmet.hp = 0;
    items.forEach((it) => { unmet[it.key] = (unmet[it.key] || 0) + Math.max(0, it.rem); });
    mach.forEach((mc) => { if (!mc.started) unmet[mc.key] = L[mc.key].P * L[mc.key].D; });
    return { sched, unmet };
  }

  // izvedba načrta baterije (narejenega na napovedi) ob dejanski proizvodnji; odstopanja pokrije omrežje
  function executePlan(plan, d, B, dt, gridCharge) {
    const N = d.length, ch = new Array(N).fill(0), dis = new Array(N).fill(0);
    if (!B.on) return { ch, dis };
    let E = B.E0;
    for (let t = 0; t < N; t++) {
      if (plan.ch[t] > 0) {
        let c = Math.max(0, Math.min(plan.ch[t], B.Pch, (B.Emax - E) / (B.ec * dt)));
        if (!gridCharge) c = Math.min(c, Math.max(-d[t], 0));
        ch[t] = c; E += B.ec * c * dt;
      } else if (plan.dis[t] > 0) {
        const x = Math.max(0, Math.min(plan.dis[t], B.Pdis, (E - B.Emin) * B.ed / dt, Math.max(d[t], 0)));
        dis[t] = x; E -= x / B.ed * dt;
      }
      E = Math.min(B.Emax, Math.max(B.Emin, E));
    }
    return { ch, dis };
  }

  /* ---------- baterija ---------- */
  function batParams(p) {
    const b = p.bat;
    const cap = b.on ? b.cap : 0;
    const Emin = cap * b.socMin / 100, Emax = cap * b.socMax / 100;
    const E0 = Math.min(Emax, Math.max(Emin, cap * b.soc0 / 100));
    return { on: b.on && cap > 0, cap, Emin, Emax, E0, Pch: b.Pch, Pdis: b.Pdis, ec: b.etaCh / 100, ed: b.etaDis / 100 };
  }

  // Način A: pravila (PV → poraba → baterija → omrežje; primanjkljaj: baterija → omrežje)
  function batteryRules(d, B, dt) {
    const N = d.length, ch = new Array(N).fill(0), dis = new Array(N).fill(0);
    let E = B.E0;
    for (let k = 0; k < N; k++) {
      if (!B.on) continue;
      if (d[k] < 0) {
        const c = Math.max(0, Math.min(-d[k], B.Pch, (B.Emax - E) / (B.ec * dt)));
        ch[k] = c; E += B.ec * c * dt;
      } else if (d[k] > 0) {
        const x = Math.max(0, Math.min(d[k], B.Pdis, (E - B.Emin) * B.ed / dt));
        dis[k] = x; E -= x / B.ed * dt;
      }
      E = Math.min(B.Emax, Math.max(B.Emin, E));
    }
    return { ch, dis };
  }

  // Način B: dinamično programiranje po diskretiziranem SOC (optimalno za podproblem baterije pri danem odjemu)
  function batteryDP(d, buy, sell, B, g, dt, opt) {
    const N = d.length, ch = new Array(N).fill(0), dis = new Array(N).fill(0);
    if (!B.on) return { ch, dis };
    const Lv = 600;
    const h = Math.max(1e-4, (B.Emax - B.Emin) / Lv);
    const kmin = Math.ceil((B.Emin - B.E0) / h - 1e-9), kmax = Math.floor((B.Emax - B.E0) / h + 1e-9);
    const S = kmax - kmin + 1, i0 = -kmin;
    const up = Math.floor(B.Pch * B.ec * dt / h + 1e-9), dn = Math.floor(B.Pdis / B.ed * dt / h + 1e-9);
    const W = up + dn + 1;
    const stepCost = new Float64Array(N * W);
    for (let t = 0; t < N; t++) {
      for (let q = -dn; q <= up; q++) {
        const dE = q * h; let pch = 0, pdis = 0, c = 0;
        if (q > 0) { pch = dE / (B.ec * dt); if (!opt.gridCharge && pch > Math.max(-d[t], 0) + 1e-9) c = Infinity; }
        else if (q < 0) { pdis = -dE * B.ed / dt; if (pdis > Math.max(d[t], 0) + 1e-9) c = Infinity; }
        if (c === 0) {
          const gr = d[t] + pch - pdis;
          const imp = Math.max(gr, 0); let ex = Math.max(-gr, 0); ex = Math.min(ex, g.Pexp);
          let pen = imp > g.Pimp + 1e-9 ? 1e3 * (imp - g.Pimp) : 0;
          if (opt.agg) {
            pen += opt.kappa * dt * imp * (opt.agg[t] + imp);
            if (opt.Ptp > 0 && opt.agg[t] + imp > opt.Ptp + 1e-9) pen += 1e3 * (opt.agg[t] + imp - opt.Ptp);
          }
          // majhen konveksen člen samo za razreševanje enakovrednih rešitev (gladkejši potek); vpliv < 0,01 €/dan
          c = (buy[t] * imp - sell[t] * ex) * dt + pen + 1e-6 * Math.abs(dE) + 2e-5 * (imp * imp + ex * ex) * dt;
        }
        stepCost[t * W + q + dn] = c;
      }
    }
    let V = new Float64Array(S);
    for (let i = 0; i < S; i++) V[i] = opt.terminal && i < i0 ? Infinity : 0;
    const choice = new Int32Array(N * S);
    for (let t = N - 1; t >= 0; t--) {
      const Vn = new Float64Array(S);
      for (let i = 0; i < S; i++) {
        let best = Infinity, bj = i;
        const jlo = Math.max(0, i - dn), jhi = Math.min(S - 1, i + up);
        for (let j = jlo; j <= jhi; j++) {
          const v = stepCost[t * W + (j - i) + dn] + V[j];
          if (v < best) { best = v; bj = j; }
        }
        Vn[i] = best; choice[t * S + i] = bj;
      }
      V = Vn;
    }
    let i = i0;
    if (!isFinite(V[i0])) return batteryRules(d, B, dt); // ni izvedljivo – varovalka
    for (let t = 0; t < N; t++) {
      const j = choice[t * S + i], q = j - i;
      if (q > 0) ch[t] = q * h / (B.ec * dt); else if (q < 0) dis[t] = -q * h * B.ed / dt;
      i = j;
    }
    return { ch, dis };
  }

  /* ---------- simulacija ---------- */
  function simulate(params, mode) {
    const p = params, D = prepare(p), { N, dt } = D;
    const B = batParams(p);
    const forecast = p.hems.forecast !== false;
    const err = (p.hems.fcErr || 0) / 100;
    let sched, unmet, bat, pvFc = null;
    if (mode === 'A') ({ sched, unmet } = scheduleA(p, D));
    else if (forecast) {
      pvFc = D.pv.map((v) => Math.max(0, v * (1 + err)));
      ({ sched, unmet } = scheduleB(p, Object.assign({}, D, { pv: pvFc })));
    } else ({ sched, unmet } = scheduleOnline(p, D));
    const load = new Array(N).fill(0);
    LOAD_KEYS.forEach((k) => { if (sched[k]) for (let t = 0; t < N; t++) load[t] += sched[k][t]; });
    const d = load.map((v, t) => v - D.pv[t]);
    if (mode === 'A' || !forecast) bat = batteryRules(d, B, dt);
    else {
      const dFc = load.map((v, t) => v - pvFc[t]);
      const plan = batteryDP(dFc, D.buy, D.sell, B, p.grid, dt, { gridCharge: p.hems.gridCharge, terminal: p.hems.terminal, agg: p.coord ? p.coord.agg : null, kappa: p.coord ? p.coord.kappa : 0, Ptp: p.coord ? p.coord.Ptp : 0 });
      bat = Math.abs(err) < 1e-9 ? plan : executePlan(plan, d, B, dt, p.hems.gridCharge);
    }

    const R = {
      mode, forecast: mode === 'B' && forecast, fcErr: mode === 'B' && forecast ? err : 0, pvFc, N, dt, pv: D.pv, buy: D.buy, sell: D.sell, sched, unmet, load,
      ch: bat.ch, dis: bat.dis, imp: [], exp: [], curt: [], pvUsed: [], E: [], soc: [],
      flows: [], B
    };
    let E = B.E0;
    for (let t = 0; t < N; t++) {
      const gr = load[t] + bat.ch[t] - bat.dis[t] - D.pv[t];
      let imp = Math.max(gr, 0), ex = Math.max(-gr, 0), curt = 0;
      if (ex > p.grid.Pexp) { curt = ex - p.grid.Pexp; ex = p.grid.Pexp; }
      if (imp < 1e-9) imp = 0; if (ex < 1e-9) ex = 0;
      const pvUsed = D.pv[t] - curt;
      E += (B.ec * bat.ch[t] - bat.dis[t] / B.ed) * dt;
      R.imp.push(imp); R.exp.push(ex); R.curt.push(curt); R.pvUsed.push(pvUsed);
      R.E.push(E); R.soc.push(B.cap > 0 ? 100 * E / B.cap : 0);
      // razčlenitev tokov
      const pv2load = Math.min(pvUsed, load[t]);
      const pv2bat = Math.min(pvUsed - pv2load, bat.ch[t]);
      const bat2load = Math.min(bat.dis[t], load[t] - pv2load);
      const grid2load = Math.max(0, load[t] - pv2load - bat2load);
      const grid2bat = Math.max(0, bat.ch[t] - pv2bat);
      R.flows.push({ pv2load, pv2bat, pv2grid: ex, bat2load, grid2load, grid2bat });
    }
    R.socStart = B.cap > 0 ? 100 * B.E0 / B.cap : 0;
    R.kpi = kpis(R, p);
    R.checks = checks(R, p, D);
    return R;
  }

  function sum(a, dt) { let s = 0; for (const v of a) s += v; return s * dt; }

  function kpis(R, p) {
    const dt = R.dt;
    const Epv = sum(R.pv, dt), Ecurt = sum(R.curt, dt), Eload = sum(R.load, dt);
    const Eimp = sum(R.imp, dt), Eexp = sum(R.exp, dt), Ech = sum(R.ch, dt), Edis = sum(R.dis, dt);
    let cost = 0, costImp = 0, revExp = 0;
    for (let t = 0; t < R.N; t++) { costImp += R.buy[t] * R.imp[t] * dt; revExp += R.sell[t] * R.exp[t] * dt; }
    cost = costImp - revExp;
    const Eself = Epv - Eexp - Ecurt; // lokalno porabljena PV energija (neposredno + prek baterije)
    const dE = (R.E[R.N - 1] ?? R.B.E0) - R.B.E0;
    const pRef = R.buy.reduce((a, b) => a + b, 0) / R.N;
    const unmetTot = Object.values(R.unmet).reduce((a, b) => a + b, 0);
    let socMinV = Infinity, socMaxV = -Infinity;
    R.soc.forEach((s) => { socMinV = Math.min(socMinV, s); socMaxV = Math.max(socMaxV, s); });
    socMinV = Math.min(socMinV, R.socStart); socMaxV = Math.max(socMaxV, R.socStart);
    return {
      Epv, Ecurt, Eload, Eimp, Eexp, Ech, Edis, cost, costImp, revExp,
      selfCons: Epv > EPS ? Eself / Epv : 0,
      selfSuff: Eload > EPS ? Math.max(0, 1 - Eimp / Eload) : 0,
      dEbat: dE, costAdj: cost - dE * pRef, pRef,
      losses: Ech - Edis - dE,
      socMin: R.B.cap > 0 ? socMinV : NaN, socMax: R.B.cap > 0 ? socMaxV : NaN,
      socEnd: R.B.cap > 0 ? R.soc[R.N - 1] : NaN,
      unmet: unmetTot, peakImp: Math.max(...R.imp)
    };
  }

  function checks(R, p, D) {
    const out = [], dt = R.dt, B = R.B, tol = 1e-6;
    let maxRes = 0;
    for (let t = 0; t < R.N; t++) {
      const res = R.pvUsed[t] + R.imp[t] + R.dis[t] - R.load[t] - R.ch[t] - R.exp[t];
      maxRes = Math.max(maxRes, Math.abs(res));
    }
    out.push({ ok: maxRes < tol, label: 'Energijska bilanca v vsakem koraku', detail: `največje odstopanje ${maxRes.toExponential(1)} kW` });
    const pvSplit = R.flows.reduce((a, f, t) => a + f.pv2load + f.pv2bat + f.pv2grid + R.curt[t], 0) * dt;
    out.push({ ok: Math.abs(pvSplit - R.kpi.Epv) < 1e-5, label: 'Energija ne nastaja brez vira (PV = poraba + baterija + izvoz + omejitev)', detail: `${pvSplit.toFixed(3)} kWh = ${R.kpi.Epv.toFixed(3)} kWh` });
    if (B.on) {
      const okSoc = R.E.every((e) => e >= B.Emin - tol && e <= B.Emax + tol);
      out.push({ ok: okSoc, label: 'SOC ostaja med SOC_min in SOC_max', detail: `${R.kpi.socMin.toFixed(1)} – ${R.kpi.socMax.toFixed(1)} % (meje ${p.bat.socMin}–${p.bat.socMax} %)` });
      const okP = R.ch.every((c) => c <= B.Pch + tol) && R.dis.every((x) => x <= B.Pdis + tol);
      out.push({ ok: okP, label: 'Moči polnjenja in praznjenja niso presežene', detail: `maks. ${Math.max(...R.ch).toFixed(2)} / ${Math.max(...R.dis).toFixed(2)} kW` });
      const simul = R.ch.some((c, t) => c > tol && R.dis[t] > tol);
      out.push({ ok: !simul, label: 'Ni hkratnega polnjenja in praznjenja', detail: simul ? 'zaznano' : 'v nobenem koraku' });
      const lhs = R.kpi.dEbat, rhs = (B.ec * R.kpi.Ech - R.kpi.Edis / B.ed);
      out.push({ ok: Math.abs(lhs - rhs) < 1e-5, label: 'Izkoristki upoštevani: ΔE = η_c·E_pol − E_praz/η_p', detail: `${lhs.toFixed(3)} = ${rhs.toFixed(3)} kWh; izgube ${R.kpi.losses.toFixed(2)} kWh` });
    }
    const both = R.imp.some((v, t) => v > tol && R.exp[t] > tol);
    out.push({ ok: !both, label: 'Ni hkratnega uvoza in izvoza', detail: both ? 'zaznano' : 'v nobenem koraku' });
    const over = Math.max(...R.imp) > p.grid.Pimp + tol;
    out.push({ ok: !over, label: 'Priključna moč (uvoz) ni presežena', detail: `maks. uvoz ${Math.max(...R.imp).toFixed(2)} kW ≤ ${p.grid.Pimp} kW` });
    // zahteve prilagodljivih porabnikov
    const L = p.loads; const parts = []; let okLoads = true;
    ['boiler', 'ev'].forEach((k) => {
      if (!L[k].on) return;
      const e = sum(R.sched[k], dt), allowed = new Set(D.cont[k].allowed);
      const outside = R.sched[k].some((v, t) => v > tol && !allowed.has(t));
      const pOver = R.sched[k].some((v) => v > L[k].P + tol);
      const ok = Math.abs(e - L[k].E) < 1e-4 && !outside && !pOver;
      okLoads = okLoads && ok;
      parts.push(`${LOAD_NAMES[k]} ${e.toFixed(2)}/${L[k].E} kWh${outside ? ' (izven okna!)' : ''}`);
    });
    ['wash', 'dish'].forEach((k) => {
      if (!L[k].on) return;
      const e = sum(R.sched[k], dt), st = R.sched[k + 'Start'];
      const ok = st !== undefined && Math.abs(e - L[k].P * L[k].D) < 1e-4;
      okLoads = okLoads && ok;
      parts.push(`${LOAD_NAMES[k]} ${ok ? 'start ' + fmtT(st * dt) : 'ni izvedljivo'}`);
    });
    if (L.hp.on) {
      const e = sum(R.sched.hp, dt), target = D.hpRef.reduce((a, b) => a + b, 0) * dt;
      const ok = Math.abs(e - target) < 1e-4 && R.sched.hp.every((v) => v <= L.hp.Pmax + tol);
      okLoads = okLoads && ok;
      parts.push(`TČ ${e.toFixed(2)}/${target.toFixed(2)} kWh`);
    }
    out.push({ ok: okLoads, label: 'Prilagodljivi porabniki izpolnijo energijo v dovoljenem oknu', detail: parts.join('; ') || 'ni vključenih porabnikov' });
    out.push({ ok: true, label: 'Dnevni kazalniki izračunani iz časovnih profilov (Σ P·Δt)', detail: `${R.N} korakov × ${dt * 60} min` });
    return out;
  }

  function fmtT(h) {
    const m = Math.round(h * 60) % (24 * 60 + 1);
    const hh = Math.floor(m / 60), mm = m % 60;
    return String(hh).padStart(2, '0') + '.' + String(mm).padStart(2, '0');
  }

  function runBoth(params) { return { A: simulate(params, 'A'), B: simulate(params, 'B') }; }
  /** A, B z napovedjo (Bf), B brez napovedi (Bn); B = tisti, ki ga izbira stikalo. */
  function runAll(params) {
    const pf = clone(params); pf.hems.forecast = true;
    const pn = clone(params); pn.hems.forecast = false;
    const A = simulate(params, 'A'), Bf = simulate(pf, 'B'), Bn = simulate(pn, 'B');
    return { A, Bf, Bn, B: params.hems.forecast !== false ? Bf : Bn };
  }
  /**
   * Skupnost gospodinjstev v načinu B.
   * coord: 'none' = vsak HEMS zase (sočasno, vsi vidijo isti cenovni signal);
   *        'fixed' = zaporedno v vrstnem redu 1, 2, 3 …; 'adaptive' = zaporedno po prioriteti
   *        P_r = α·log(gen_r+ε)/log(gen_EC+ε) + β·log(cons_r+ε)/log(cons_EC+ε) (Gomes in sod., 2026, en. 8).
   * Pri zaporednem odločanju vsako naslednje gospodinjstvo vidi neto uvoz že razporejenih (agg).
   */
  function runCommunity(params, hhs, opts) {
    const qs = hhs.map((hh) => householdParams(params, hh));
    const A = qs.map((q) => simulate(q, 'A'));
    const N = A[0].N;
    let order = qs.map((_, i) => i);
    let prio = null;
    if (opts.coord === 'adaptive') {
      const eps = 1, al = opts.alpha ?? 1, be = opts.beta ?? 1;
      const gen = A.map((r) => r.kpi.Epv), cons = A.map((r) => r.kpi.Eload);
      const gEC = gen.reduce((a, b) => a + b, 0), cEC = cons.reduce((a, b) => a + b, 0);
      prio = qs.map((_, i) => al * Math.log(gen[i] + eps) / Math.log(gEC + eps) + be * Math.log(cons[i] + eps) / Math.log(cEC + eps));
      order.sort((a, b) => prio[b] - prio[a]);
    }
    const B = new Array(qs.length);
    const agg = new Array(N).fill(0);
    for (const i of order) {
      const q = qs[i];
      if (opts.coord !== 'none') q.coord = { agg: agg.slice(), kappa: opts.kappa ?? 0.004, Ptp: opts.Ptp || 0 };
      B[i] = simulate(q, 'B');
      if (opts.coord !== 'none') for (let t = 0; t < N; t++) agg[t] += B[i].imp[t] - B[i].exp[t];
    }
    return { qs, A, B, order, prio };
  }
  /** Parametri posameznega gospodinjstva v soseski (skupne nastavitve PV, baterije, omrežja + profil). */
  function householdParams(params, hh) {
    const q = clone(params);
    applyProfile(q, hh.profile);
    q.pv.on = !!hh.pv; q.bat.on = !!hh.bat;
    return q;
  }

  const API = { batteryRules, executePlan, DEFAULTS, LOAD_KEYS, LOAD_NAMES, SEASONS, PROFILES, applyProfile, householdParams, runCommunity, clone, prepare, simulate, runBoth, runAll, fmtT, inWindow, batParams };
  root.HEMS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
