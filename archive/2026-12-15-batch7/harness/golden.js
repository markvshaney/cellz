// Golden trace: a seeded 300-simulated-second replay of the real init() founders, reduced to a
// state hash. harness/golden.json holds the hashes captured BEFORE the batch-2 refactor; a
// behaviour-preserving change must reproduce them bit for bit.
//
//   node harness/golden.js            compare against golden.json (exit 1 on any mismatch)
//   node harness/golden.js --capture  (re)write golden.json -- only for a deliberate behaviour change
//
// Uses only setSeed / init / step plus read access to cells, food, lins and a toast counter, so
// it survives internal renames of everything else.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const SEEDS = [1, 7, 42], DT = 1 / 20, SECONDS = 300, CHECK_EVERY = 60;
const GOLDEN = path.join(__dirname, 'golden.json');
const raw = fs.readFileSync(path.join(__dirname, 'cellz.js'), 'utf8');
const noop = () => {};
const fakeCtx = () => new Proxy({}, { get: (t, p) => p in t ? t[p] : noop, set: (t, p, v) => { t[p] = v; return true } });
const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, addEventListener: noop, getContext: fakeCtx,
  getBoundingClientRect: () => ({ width: 390, height: 620, left: 0, top: 0 }), set innerHTML(v) {}, get innerHTML() { return '' }, dataset: {}, textContent: '' });

function load() {   // a fresh world per seed: nothing leaks between runs
  const src = raw.replace('init();requestAnimationFrame(loop);',
    `init(); globalThis.__api = { setSeed, init, step: (dt) => step(dt), countToasts: (f) => { toast = f },
       get cells() { return cells }, get food() { return food }, get lins() { return lins },
       get tox() { return tox }, get pars() { return pars }, mkPar, spawnCell, setDrought: (v) => { drought = v }, setSeedRate: (v) => { PRM.seed = v } };`);
  if (src === raw) throw new Error('boot line not found');
  const sb = { document: { getElementById: el, querySelectorAll: () => [] }, addEventListener: noop, requestAnimationFrame: noop,
    devicePixelRatio: 2, performance: { now: () => 0 }, Math, Object, Set, Map, Proxy, Float32Array, console, setTimeout: noop, clearTimeout: noop };
  sb.globalThis = sb; vm.createContext(sb); vm.runInContext(src, sb);
  return sb.__api;
}

const r2 = v => Math.round(v * 100) / 100;
function snapshot(A, events) {
  const cells = A.cells.map(c => [c.lin, r2(c.x), r2(c.y), r2(c.e), c.sk]);
  const food = A.food.map(f => [r2(f.x), r2(f.y), f.v === undefined ? 'p' : 'c']);
  return JSON.stringify({ cells, food, events, lins: A.lins.length });
}
const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

// "poke": the player intervenes at fixed times, so the paths a bare colony never reaches (toxin,
// parasites, spawned predators, carrion, drought, cooperation via trades) are in the hash too.
function poke(A, t) {
  if (t === 20) { A.tox.push({ x: 195, y: 310, r: 45, life: 30 }); for (let i = 0; i < 3; i++) A.pars.push(A.mkPar(150 + i * 30, 280)) }
  if (t === 40) { A.spawnCell('herbivore', 100, 300); A.spawnCell('omnivore', 300, 300); A.spawnCell('secondary', 200, 200); A.spawnCell('apex', 200, 400) }
  if (t === 100) A.setDrought(true);
  if (t === 140) A.setDrought(false);
  if (t === 160) { A.setSeedRate(150); A.pars.push(A.mkPar(100, 100)) }
}
function run(seed, A = load(), poked = false) {
  let events = 0; A.countToasts(() => { events++ });
  A.setSeed(seed); A.init();
  const checks = [];
  const steps = Math.round(SECONDS / DT), every = Math.round(CHECK_EVERY / DT);
  for (let i = 1; i <= steps; i++) {
    if (poked && i % Math.round(1 / DT) === 0) poke(A, i * DT);
    A.step(DT);
    if (i % every === 0 && i !== steps) checks.push(sha(snapshot(A, events)));
  }
  return { hash: sha(snapshot(A, events)), events, cells: A.cells.length, food: A.food.length, lineages: A.lins.length, checks };
}

const results = {};
for (const s of SEEDS) results[s] = run(s);
const POKED = [1, 7];
for (const s of POKED) results['poked-' + s] = run(s, load(), true);

let fail = 0;
const note = (ok, msg) => { if (!ok) fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + msg) };

if (process.argv.includes('--capture')) {
  fs.writeFileSync(GOLDEN, JSON.stringify({ dt: DT, seconds: SECONDS, seeds: results }, null, 2) + '\n');
  for (const s of Object.keys(results)) console.log(`captured ${s}: ${results[s].hash}  (${results[s].cells} cells, ${results[s].events} events)`);
  process.exit(0);
}

const gold = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
for (const s of [...SEEDS, ...POKED.map(x => 'poked-' + x)]) {
  const g = gold.seeds[s], r = results[s];
  const match = g && g.hash === r.hash;
  note(match, `${typeof s === 'number' ? 'seed ' : ''}${s}: ${match ? 'MATCH' : 'MISMATCH'}  ${r.hash} vs golden ${g && g.hash}  (${r.cells} cells, ${r.events} events)`);
  if (!match && g) {
    const i = r.checks.findIndex((h, k) => h !== g.checks[k]);
    console.log(i < 0 ? '      diverges in the final 60 s' : `      first divergent checkpoint: t=${(i + 1) * CHECK_EVERY} s`);
  }
}
// Restart reproducibility: re-seeding and calling init() on a world that already ran must replay it.
{
  const A = load(); run(7, A); const again = run(7, A);
  note(again.hash === results[7].hash, 'Restart under a fixed seed replays the same world (seed 7 run twice in one page)');
}
console.log(fail ? `\n${fail} golden check(s) FAILED` : '\ngolden: all seeds match');
process.exit(fail ? 1 : 0);
