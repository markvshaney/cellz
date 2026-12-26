// World-level energy balance sheet (harness): runs the seeded world for N seeds and prints where
// energy comes from and where it goes, using the build's own world ledger (worldWindow()).
//
//   node harness/world.js            default: 24 seeds x 150 s, plain + played
//   node harness/world.js 12 300     12 seeds x 300 s
//
// Two scenarios:
//   plain   the default world, founders only
//   played  the same seeds with player-style interventions at fixed times (toxin, parasites,
//           class spawns) — every injection is booked through worldInject(), the same 'spawn'
//           account a tap uses.
//
// Exits 1 if any run's closure residual (stock Δ - (sun + minted - destroyed)) exceeds 1e-6.
const fs = require('fs'), vm = require('vm'), path = require('path');
const raw = fs.readFileSync(path.join(__dirname, 'cellz.js'), 'utf8');
const noop = () => {};
const fakeCtx = () => new Proxy({}, { get: (t, p) => p in t ? t[p] : noop, set: (t, p, v) => { t[p] = v; return true } });
const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, addEventListener: noop, getContext: fakeCtx,
  getBoundingClientRect: () => ({ width: 390, height: 620, left: 0, top: 0 }), set innerHTML(v) {}, get innerHTML() { return '' }, dataset: {}, textContent: '' });
function load() {
  const src = raw.replace('init();requestAnimationFrame(loop);',
    `init(); globalThis.__api = { setSeed, init, step: (dt) => step(dt), worldWindow: () => worldWindow(),
       worldReset: () => worldReset(), worldInject: (e) => worldInject(e), PAR_E0: CFG.PAR_E0,
       econWindow: () => econWindow(),
       get cells() { return cells }, get food() { return food }, get lins() { return lins },
       get tox() { return tox }, get pars() { return pars }, mkPar, spawnCell, setDrought: (v) => { drought = v }, setSeedRate: (v) => { PRM.seed = v } };`);
  if (src === raw) throw new Error('boot line not found');
  const sb = { document: { getElementById: el, querySelectorAll: () => [] }, addEventListener: noop, requestAnimationFrame: noop,
    devicePixelRatio: 2, performance: { now: () => 0 }, Math, Object, Set, Map, Proxy, Float32Array, console, setTimeout: noop, clearTimeout: noop };
  sb.globalThis = sb; vm.createContext(sb); vm.runInContext(src, sb);
  return sb.__api;
}

const SEEDS = +(process.argv[2] || 24), SECONDS = +(process.argv[3] || 150), DT = 1 / 20;
const STEPS = Math.round(SECONDS / DT);

function poke(A, t) {
  if (t === 20) { A.tox.push({ x: 195, y: 310, r: 45, life: 30 });
    for (let i = 0; i < 3; i++) { A.pars.push(A.mkPar(150 + i * 30, 280)); A.worldInject(A.PAR_E0) } }
  if (t === 40) { A.spawnCell('herbivore', 100, 300); A.spawnCell('omnivore', 300, 300); A.spawnCell('secondary', 200, 200); A.spawnCell('apex', 200, 400) }
  if (t === 100) A.setDrought(true);
  if (t === 140) A.setDrought(false);
  if (t === 160) { A.setSeedRate(150); A.pars.push(A.mkPar(100, 100)); A.worldInject(A.PAR_E0) }
}
function run(seed, played) {
  const A = load();
  A.setSeed(seed); A.init();
  let worst = 0;
  for (let i = 1; i <= STEPS; i++) {
    if (played && i % Math.round(1 / DT) === 0) poke(A, i * DT);
    A.step(DT);
    const r = Math.abs(A.worldWindow().residual); if (r > worst) worst = r;
  }
  const w = A.worldWindow(), e = A.econWindow();
  const tags = {};
  for (const k in e.totals) for (const s in e.totals[k].src) tags[s] = (tags[s] || 0) + e.totals[k].src[s];
  return { w, tags, worst, cells: A.cells.length };
}

const KEYS = { mint: ['learnFloor', 'carrionSpawn', 'preyPayout', 'carrionDigest', 'deathDebt', 'spawn', 'parasiteSplit'],
  sink: ['upkeep', 'strike', 'bite', 'toxin', 'parasiteUpkeep', 'parasiteLoss', 'plantLoss', 'rot', 'parasiteSplit'],
  xfer: ['divide', 'coop', 'parasiteDrain', 'plantEat'] };
const TAGKEYS = ['plant', 'carrion', 'prey', 'learn', 'upkeep', 'strike', 'bite', 'toxin'];

function summarise(label, runs) {
  const mean = f => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  const worst = Math.max(...runs.map(r => r.worst));
  const w = k => mean(r => r.w[k] || 0);
  const m = k => mean(r => (r.w.mint[k] || 0));
  const s = k => mean(r => (r.w.sink[k] || 0));
  const x = k => mean(r => (r.w.xfer[k] || 0));
  console.log(`\n== ${label}: ${runs.length} seeds x ${SECONDS} s  (cells ${mean(r => r.cells).toFixed(1)}/run)`);
  console.log(`closure: max |residual| = ${worst.toExponential(2)}  ${worst > 1e-6 ? 'FAIL' : 'OK'}`);
  console.log(`stock:   start ${mean(r => r.w.start).toFixed(1)}  end ${mean(r => r.w.stock).toFixed(1)}  delta ${w('delta').toFixed(1)}`);
  console.log(`outside: sun ${w('sun').toFixed(1)} E/run`);
  for (const k of KEYS.mint) console.log(`mint  ${k.padEnd(14)} ${m(k).toFixed(1)}`);
  console.log(`mint  ${'(total)'.padEnd(14)} ${mean(r => r.w.minted).toFixed(1)}`);
  for (const k of KEYS.sink) console.log(`sink  ${k.padEnd(14)} ${s(k).toFixed(1)}`);
  console.log(`sink  ${'(total)'.padEnd(14)} ${mean(r => r.w.destroyed).toFixed(1)}`);
  for (const k of KEYS.xfer) console.log(`xfer  ${k.padEnd(14)} ${x(k).toFixed(1)}`);
  const tagMean = k => mean(r => r.tags[k] || 0);
  console.log('cell-tag flows (per-cell ledger): ' + TAGKEYS.map(k => `${k} ${tagMean(k).toFixed(1)}`).join('  '));
  return worst;
}

const plain = [], played = [];
for (let s = 1; s <= SEEDS; s++) { plain.push(run(s, false)); played.push(run(s, true)); }
const worst = Math.max(summarise('plain (default world)', plain), summarise('played (toxin + parasites + class spawns + drought)', played));
process.exit(worst > 1e-6 ? 1 : 0);
