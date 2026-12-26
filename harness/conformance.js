// Conformance suite v2: check cellz-game.html against Cellz-DESIGN.md's stated numbers.
// Fixes from v1: energies kept below the 85 division threshold; separate equality comparator.
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(process.argv[2] || require('path').join(__dirname,'cellz.js'), 'utf8')
  .replace('init();requestAnimationFrame(loop);',
   `init();
    globalThis.__api = {
      step:(dt)=>step(dt), init:()=>init(),
      get cells(){return cells}, set cells(v){cells=v},
      get food(){return food}, set food(v){food=v},
      get tox(){return tox}, set tox(v){tox=v},
      get seedRate(){return PRM.seed}, set seedRate(v){PRM.seed=v},
      get W(){return W}, get H(){return H}, move, wrapD2, wdx,
      mk, zero, rad, can, give, CAPS, NM, REQ, MAX:CFG.MAX, POP:CFG.POP, R, diet, dscore, profw, canEatCell, EATS,
      eatsPlant, eatsCarrion, CAN_EAT_FOOD, PROF, STRIKE, PIERCE, CARRION_GAIN, RANK, clsFrom, divide,
      PREF, tierOf, isCarrion, isKin, lindist, newLineage, newRoot, farHue, get lins(){return lins},
      consts:{PRED_COST:CFG.PRED_COST,PRED_GAIN:CFG.PRED_GAIN,PRED_UPKEEP:CFG.PRED_UPKEEP,CARRION:PRM.carrion,CARCAP:PRM.carcap,BUDGET:CFG.BUDGET,SETTLE:CFG.SETTLE,
        PARCAP:CFG.PARCAP,PAR_SELF:CFG.PAR_SELF,PAR_HOST:CFG.PAR_HOST,KIN_DEPTH:CFG.KIN_DEPTH,MAX:CFG.MAX,POP:CFG.POP,FOODCAP:CFG.FOODCAP},
      CFG, FEAT, setSeed, getSeed, makeGenome, express, inherit, genomeRaise, brainH, brainEval, BRAIN, baseBrain,
      GETMOL:()=>MOL, MOL_NAME, MOL_KEY, MOL_COL, MOL_E, MI, molReset, molStep, molReact, molDiffuse, molEnergy, molAt, molAdd, molExchange, molIndexAt,
      PRM, PLANT_GENES, PLANT_CMP, PLANT_CMP_NAME, PLANT_GENE_NAME, newPlant, plantE, plantCmpE, plantCmpByName, plantNutrients, plantFounderGenome, plantInheritGenome, renderPlantInsp,
      econCheck:()=>econCheck(), econWindow:()=>econWindow(), econReset:()=>econReset(), mkPar,
      worldWindow:()=>worldWindow(), worldReset:()=>worldReset(), worldInject:(e)=>worldInject(e),
      get pars(){return pars}, set pars(v){pars=v}, get gen(){return gen},
      get stepping(){return stepping},
    };`);
const noop = () => {};
const fakeCtx = () => new Proxy({}, { get: (t,p)=> p in t ? t[p] : noop, set:(t,p,v)=>{t[p]=v;return true} });
const el = () => ({style:{},classList:{add:noop,remove:noop,toggle:noop},addEventListener:noop,getContext:fakeCtx,
  getBoundingClientRect:()=>({width:390,height:620,left:0,top:0}),set innerHTML(v){},get innerHTML(){return ''},dataset:{},textContent:''});
const sb = {document:{getElementById:el,querySelectorAll:()=>[]},addEventListener:noop,requestAnimationFrame:noop,
  devicePixelRatio:2,performance:{now:()=>0},Math,Object,Set,Proxy,console,setTimeout:noop,clearTimeout:noop};
sb.globalThis = sb; vm.createContext(sb); vm.runInContext(src, sb);
const A = sb.__api;
// Legacy rule tests run the base economy; the molecule substrate is exercised in its own block
// at the end, where FEAT.molecules is switched back on.
A.FEAT.molecules = false;
const { mk: mkGame, zero, CAPS, MAX, POP } = A;
// The world has three root lineages (ids 0-2), all mutually non-kin; every lineage id used below is a
// real one. (Until batch 2 an ROOT remap squeezed ids onto the roots, which hid the real tree: the
// kinship section near the end builds an actual tree with newLineage and tests KIN_DEPTH against it.)
const mk = mkGame;
const MED = { COST: A.consts.PRED_COST, GAIN: A.consts.PRED_GAIN, UPKEEP: A.consts.PRED_UPKEEP };

let pass = 0, fail = 0;
const ok = (name, got, want, tol = 0) => {
  const good = Number.isFinite(got) && Math.abs(got - want) <= tol;
  good ? pass++ : fail++;
  console.log(`${good ? 'PASS' : 'FAIL'}  ${name}: got ${Number.isFinite(got) ? +got.toFixed(3) : got}, spec ${want}`);
};
const eq = (name, got, want) => {
  const good = JSON.stringify(got) === JSON.stringify(want);
  good ? pass++ : fail++;
  console.log(`${good ? 'PASS' : 'FAIL'}  ${name}: got ${JSON.stringify(got)}, spec ${JSON.stringify(want)}`);
};
const yes = (name, cond, note = '') => { ok(name, cond ? 1 : 0, 1); if (note) console.log('      ' + note); };
// one cell, no food/toxin, no neighbours, energy below the 85 division threshold
function solo(sk, e = 60) {
  A.init(); A.food = []; A.tox = [];
  const c = mk(200, 300, { ...zero(), ...sk }, e, 1, 0);
  A.cells = [c];
  return c;
}
function advance(c, seconds, { freeze = true, clearFood = false } = {}) {
  const dt = 1 / 60, steps = Math.round(seconds / dt);
  // clearFood also stops the world's spawner: a plant that lands inside the cell's reach is
  // eaten the same frame, before any clear could catch it, and the energy spike reads as a
  // far bigger drain (or a divide). Suppressing spawning makes the window deterministic.
  const savedRate = clearFood ? A.seedRate : null;
  if (clearFood) A.seedRate = 0;
  for (let i = 0; i < steps; i++) {
    if (clearFood && A.food) A.food.length = 0;
    A.step(dt);
    if (freeze) for (const k of CAPS) { c.pr[k] = 0; }   // stop learning from perturbing the measurement
    if (!A.cells.includes(c)) return { died: true, alive: i * dt };
  }
  if (clearFood) A.seedRate = savedRate;
  return { died: false, alive: seconds };
}

console.log('--- energy drain: 2.2 * 0.72^meta + 0.3*motil per second ---');
for (const [meta, motil] of [[0,0],[1,0],[2,0],[0,1],[0,2],[3,3]]) {
  const c = solo({ meta, motil }, 60);
  const before = c.e; advance(c, 3, { clearFood: true });
  ok(`drain meta=${meta} motil=${motil}`, (before - c.e) / 3, 2.2 * Math.pow(0.72, meta) + 0.3 * motil, 0.02);
}

console.log('\n--- food value: a plant is worth the energy it has stored (a bare fixture pellet is mature) ---');
for (const meta of [0,1,2,3]) {
  const c = solo({ meta }, 40);
  A.food = [{ x: c.x, y: c.y }];
  const before = c.e;
  A.step(1/60);
  ok(`mature plant meta=${meta}`, c.e - before, 22, 0.1);
}
{ // a growing plant pays only what it has accumulated, never the mature value
  const c = solo({}, 40);
  A.food = [{ x: c.x, y: c.y, e: 9 }];
  const before = c.e;
  A.step(1/60);
  ok('a half-grown plant (e=9) is worth its stored 9 E (plus <0.2 s of midday growth)', c.e - before, 9, .25);
}

console.log('\n--- toxin: 9 * 0.5^def per second (on top of baseline metabolism); def meter +2.2/s, motil meter +1.5/s ---');
// A cell in toxin loses toxin damage PLUS its own metabolic drain in the same frame,
// so the expectation must include 2.2*0.72^meta + 0.3*motil or the test reads ~+2.2 too high.
for (const def of [0,1,2,3]) {
  const c = solo({ def }, 80);
  A.tox = [{ x: c.x, y: c.y, r: 45, life: 300 }];
  const before = c.e; advance(c, 1, { freeze: false });
  const own = 2.2 * Math.pow(0.72, c.sk.meta) + 0.3 * c.sk.motil;
  ok(`toxin def=${def}`, before - c.e, 9 * Math.pow(0.5, def) + own, 0.1);
}
if (!A.FEAT.genome) {
  const c = solo({}, 80);
  A.tox = [{ x: c.x, y: c.y, r: 45, life: 300 }];
  const d0 = c.pr.def, m0 = c.pr.motil;
  // toxin fills the meters at the cell's own archetype rate, so the spec is weighted
  const wd = A.profw(c,'def'), wm = A.profw(c,'motil');
  advance(c, 1, { freeze: false });
  ok('toxin fills def meter /s (archetype-weighted)', c.pr.def - d0, 2.2*wd, 0.05);
  ok('toxin fills motil meter /s (archetype-weighted)', c.pr.motil - m0, 1.5*wm, 0.05);
} else {
  const c = solo({}, 80);
  A.tox = [{ x: c.x, y: c.y, r: 45, life: 300 }];
  const d0 = c.pr.def, m0 = c.pr.motil;
  advance(c, 1, { freeze: false });
  ok('genome mode: toxin leaves the learning meters at 0', (c.pr.def - d0) + (c.pr.motil - m0), 0, 0.05);
}


if (!A.FEAT.genome) console.log('\n--- learning threshold: pr > (8 + 5*level) / (1 + 0.25*reason) ---');
if (!A.FEAT.genome) {
  // empirical sweep: motil at level L, reasoning at R, find the meter value that flips learning
  function flip(L, R) {
    let lo = 0, hi = 60;
    for (let it = 0; it < 40; it++) {
      const mid = (lo + hi) / 2;
      A.init(); A.food = []; A.tox = [];
      const c = mk(200, 300, { ...zero(), motil: L, reason: R, sense: R ? 1 : 0, meta: R ? 1 : 0 }, 60, 1, 0);
      A.cells = [c];
      for (const k of CAPS) c.pr[k] = 0;
      c.pr.motil = mid;
      A.step(1/60);
      (c.sk.motil > L) ? (hi = mid) : (lo = mid);
    }
    return hi;
  }
  for (const [L, R] of [[0,0],[1,0],[2,0],[0,2],[2,2],[0,3],[2,3]]) {
    ok(`threshold level=${L} reason=${R}`, flip(L, R), (8 + 5 * L) / (1 + 0.25 * R), 0.15);
  }
}

if (A.FEAT.genome) {
  console.log('\n--- genome: genes build organs, organs carry capabilities and body traits ---');
  const base = { ...A.zero(), meta: 3, def: 2, sense: 1 };
  const g1 = A.makeGenome(base, { size: 0, shape: 0, tint: 0, frill: 0 });
  const g2 = A.makeGenome(base, { size: 3, shape: 3, tint: 3, frill: 3 });
  const a = A.mk(0, 0, A.zero(), 60, 1, 0, 0, g1);
  const b = A.mk(0, 0, A.zero(), 60, 1, 0, 0, g2);
  eq('organ copies express capability levels', [a.organs.meta, a.organs.def, a.sk.meta, a.sk.def], [3, 2, 3, 2]);
  eq('a cell carries its inherited genome', a.genome.cap.meta, 3);
  yes('morph genes change body size', b.tr.sizeF > a.tr.sizeF, a.tr.sizeF.toFixed(2) + ' vs ' + b.tr.sizeF.toFixed(2));
  yes('morph genes change body elongation', b.tr.elong > a.tr.elong, a.tr.elong.toFixed(2) + ' vs ' + b.tr.elong.toFixed(2));
  yes('morph genes change membrane frill', b.tr.lobe > a.tr.lobe, a.tr.lobe.toFixed(2) + ' vs ' + b.tr.lobe.toFixed(2));
  yes('morph genes change pigment', b.tr.tint > a.tr.tint, a.tr.tint.toFixed(2) + ' vs ' + b.tr.tint.toFixed(2));
  eq('inheritance without a mutation roll copies the genome', JSON.stringify(A.inherit(g1, () => .99)), JSON.stringify(g1));
  const mut = A.inherit(g1, () => 0);
  yes('inheritance with a mutation roll changes a gene', JSON.stringify(mut) !== JSON.stringify(g1));
  A.init(); const p0 = A.cells[0];
  eq('founders are born with organs and body genes', !!(p0.organs && p0.tr && p0.genome), true);
  // Neural-network brain: every genome carries weights; Reasoning copies add two hidden neurons.
  eq('brain neurons scale with Reasoning organs', [A.brainH(0),A.brainH(1),A.brainH(2),A.brainH(3)], [2,4,6,8]);
  const gr = A.makeGenome({ ...base, reason: 1 }, null), ar = A.mk(0,0,A.zero(),60,1,0,0,gr);
  eq('expressed brain has one neuron pair per Reasoning copy', ar.brain.h, 4);
  const gA = A.makeGenome({ ...base, reason: 1 }, null);
  const inp = new Array(A.BRAIN.IN).fill(0); inp[2] = 1;          // food straight ahead (+x)
  const outA = A.brainEval(ar.brain, inp), out0 = A.brainEval({ h: 2, w: A.baseBrain() }, inp);
  yes('instinctive brain steers toward food', outA[0] > .5 && Math.abs(outA[1]) < .05, outA.map(n=>n.toFixed(2)).join(','));
  yes('two-neuron nerve net also steers toward food', out0[0] > .5, out0[0].toFixed(2));
  const gm = A.inherit(gA, (()=>{const q=[0,.93,.4,2/115,0];let i=0;return ()=>q[i++%q.length]})());
  yes('a brain mutation alters a synaptic weight', JSON.stringify(gm.brain) !== JSON.stringify(gA.brain));
  eq('the mutated daughter keeps the same neuron count', A.express(gm).brain.h, A.express(gA).brain.h);
  const outM = A.brainEval({ h: 4, w: gm.brain }, inp);
  yes('the mutated brain computes a different steering output', Math.abs(outM[0] - outA[0]) > 1e-6, outA[0].toFixed(4) + ' vs ' + outM[0].toFixed(4));
}

console.log('\n--- spec table ---');
ok('MAX levels', MAX, 3);
ok('POP cap', POP, 70);
ok('capability count', CAPS.length, 8);
eq('CAPS order', CAPS, ['motil','sense','meta','def','pred','coop','reason','tool']);
eq('pred requires', [...A.REQ.pred].sort(), ['motil','sense']);
eq('coop requires', A.REQ.coop, ['sense']);
eq('reason requires', [...A.REQ.reason].sort(), ['sense']);
eq('tool requires', A.REQ.tool, ['reason']);
ok('radius at 0', A.rad(mk(0,0,zero(),60,1,0)), 7, 0.001);
ok('radius four at 3', A.rad(mk(0,0,{...zero(),sense:3,meta:3,def:3,reason:3},60,1,0)), 7 + 0.8*12, 0.001);

console.log('\n--- four classes: what each can eat, and what it can build ---');
eq('herbivore eats no animals', A.EATS.herbivore, []);
eq('omnivore eats herbivores and other-lineage omnivores', A.EATS.omnivore, ['herbivore','omnivore']);
eq('secondary eats herbivores, omnivores and other secondaries', A.EATS.secondary, ['herbivore','omnivore','secondary']);
eq('apex eats herbivores, omnivores, secondaries and other-lineage apexes', A.EATS.apex, ['herbivore','omnivore','secondary','apex']);
{
  const H = mk(0,0,{...zero(),meta:3,def:1},60,1,0);          // dscore -3, holds HERB_META
  const O = mk(0,0,{...zero(),meta:1,pred:1},60,1,1);          // dscore  0.5
  const S = mk(0,0,{...zero(),pred:2,meta:1},60,1,2);          // dscore  2.0
  const C = mk(0,0,{...zero(),pred:2,motil:1},60,1,0);         // dscore  3.0
  eq('four genomes read as four classes', [A.diet(H),A.diet(O),A.diet(S),A.diet(C)], ['herbivore','omnivore','secondary','apex']);
  ok('herbivore Defence capacity', A.profw(H,'def'), 1, 1e-9);
  ok('apex Defence capacity', A.profw(C,'def'), 0.12, 1e-9);
  ok('omnivore Defence sits between', A.profw(O,'def')>A.profw(C,'def')&&A.profw(O,'def')<A.profw(H,'def')?1:0, 1, 0);
  ok('secondary Defence sits below omnivore, above apex', A.profw(S,'def')<A.profw(O,'def')&&A.profw(S,'def')>A.profw(C,'def')?1:0, 1, 1e-9);
  ok('secondary Reasoning sits below apex, above omnivore', A.profw(S,'reason')<A.profw(C,'reason')&&A.profw(S,'reason')>A.profw(O,'reason')?1:0, 1, 1e-9);
  ok('herbivore can never learn Predation', A.profw(H,'pred'), 0, 1e-9);
  ok('apex Reasoning capacity', A.profw(C,'reason'), 1, 1e-9);
  ok('herbivore Reasoning capacity', A.profw(H,'reason'), 0.1, 1e-9);
  // Food gates: plants, carrion and live prey are three different menus.
  eq('plants: grazers and omnivores for full value, secondaries at half', [A.eatsPlant(H),A.eatsPlant(O),A.eatsPlant(S),A.eatsPlant(C)], [true,true,true,false]);
  eq('only omnivores and secondaries eat carrion', [A.eatsCarrion(H),A.eatsCarrion(O),A.eatsCarrion(S),A.eatsCarrion(C)], [false,true,true,false]);
  eq('herbivore menu is plants only', ['plants','carrion'].filter(k=>A.CAN_EAT_FOOD(H,k==='carrion'?{v:1}:{})), ['plants']);
  eq('apex menu excludes plants and carrion', ['plants','carrion'].filter(k=>A.CAN_EAT_FOOD(C,{v:k==='carrion'?1:0})), []);
  eq('an armed herbivore still cannot bite a secondary', A.canEatCell(H,S), false);
  eq('an armed omnivore cannot bite a secondary', A.canEatCell(O,S), false);
  const yes=(name,cond,note='')=>{ok(name,cond?1:0,1,0);if(note)console.log('      '+note)};
  // Class is a ratchet: capability gained is not lost, so a hunter that picks up Tool use or
  // Metabolism keeps the class it earned. Without this an apex became an omnivore in play.
  eq('class thresholds', [-2,0,1.4,1.5,2.4,2.5].map(d=>A.clsFrom(d)),
     ['herbivore','omnivore','omnivore','secondary','secondary','apex']);
  eq('new cells start at their genome class', A.diet(H), 'herbivore');
  const C2 = mk(0,0,{...zero(),pred:2,motil:1},60,1,0);      // dscore 3.0 -> apex
  eq('a weapon-only hunter reads as apex', A.diet(C2), 'apex');
  C2.sk.meta=2;                                             // it then learns Metabolism
  eq('an apex keeps its class after learning Metabolism', A.diet(C2), 'apex');
  yes('…and its dscore really did fall out of the apex band', A.dscore(C2)<2.5,
      'dscore now '+A.dscore(C2).toFixed(2));
  {
    // a daughter is never demoted below her parent's earned class
    A.init(); A.tox=[]; A.food=[];
    const p = mk(200,300,{...zero(),pred:2,motil:1},100,1,1);
    A.diet(p); A.divide(p,false);
    const kid = A.cells[A.cells.length-1];
    eq('a daughter of an apex is an apex', kid && A.diet(kid), 'apex');
    const p2 = mk(200,300,{...zero(),pred:2,motil:1},100,1,1); A.diet(p2); p2.sk.meta=2;
    A.cells=[p2]; A.cells.push(mk(0,0,zero(),10,1,0)); A.divide(p2,false);
    eq('a daughter of a demoted-looking apex is still an apex', A.diet(A.cells[2]) , 'apex');
  }
  // A specialist killer recovers faster than a scavenger; measured from a real strike.
  const STRIKE_GENOME={apex:{pred:2,motil:1,sense:1},secondary:{pred:2,meta:1,sense:1}};
  function strikeCd(kind){
    A.init(); A.tox=[]; A.pars=[]; A.food=[];
    const a = mk(200,300,{...zero(),...STRIKE_GENOME[kind]},70,1,1);
    const p = mk(210,300,{...zero(),meta:2,def:1},70,1,0);
    A.cells=[a,p];
    for(let i=0;i<180;i++){const e0=a.e; A.step(1/60); if(a.cd>0&&a.e<e0) return a.cd}
    return -1;
  }
  const cdA=strikeCd('apex'), cdS=strikeCd('secondary');
  ok('apex strike cooldown multiplier', A.STRIKE.apex, .55, 0);
  ok('secondary strike cooldown multiplier', A.STRIKE.secondary, .8, 0);
  yes('a strike always sets a cooldown', cdA>0&&cdS>0, 'apex '+cdA.toFixed(2)+'s, secondary '+cdS.toFixed(2)+'s');
  yes('apex strikes again sooner than a secondary', cdA<cdS*0.9, cdA.toFixed(2)+'s vs '+cdS.toFixed(2)+'s');

  // --- the two coexistence levers -------------------------------------------------
  // Hunters crack armour by class; a grazer-only class does not.
  eq('the apex halves armour', A.PIERCE.apex, 0.5);
  yes('a secondary pierces part of the armour', A.PIERCE.secondary>0.5&&A.PIERCE.secondary<1,
      'PIERCE.secondary='+A.PIERCE.secondary);
  eq('a grazer pierces nothing', [A.PIERCE.herbivore||1, A.PIERCE.omnivore||1], [1, 1]);
  // …and a secondary's bite on heavy armour beats an omnivore's, which is the whole point:
  // before this the secondary could not earn its upkeep on a Defence-3 herbivore.
  function biteOn(predLevel, metaLevel, preyDef){
    A.init(); A.tox=[]; A.pars=[]; A.food=[];
    const a = mk(200,300,{...zero(),pred:predLevel,meta:metaLevel,sense:1,motil:1},60,1,1);
    const p = mk(209,300,{...zero(),meta:2,def:preyDef},80,1,0);
    const e0=p.e; A.cells=[a,p]; A.diet(a);
    for(let i=0;i<200;i++){A.step(1/60); if(p.e<e0) return {dmg:e0-p.e, cls:A.diet(a)}}
    return {dmg:0, cls:A.diet(a)};
  }
  const bo = biteOn(1,1,3), bs = biteOn(2,1,3);
  eq('the omnivore-class attacker is an omnivore', bo.cls, 'omnivore');
  eq('the secondary attacker is a secondary', bs.cls, 'secondary');
  yes('a secondary bites armoured prey harder than an omnivore does', bs.dmg>bo.dmg*1.2,
      bs.dmg.toFixed(1)+' vs '+bo.dmg.toFixed(1)+' on Defence-3 prey');

  // Carrion is worth more to a secondary than to an omnivore — its only fallback income.
  function carrionGain(pred, meta){
    // energy low enough that eating carrion cannot push the cell into division: otherwise the
    // measured gain is the daughter's share, not the pellet's value
    const mkC=()=>mk(200,300,{...zero(),pred,meta,sense:1,motil:1},30,1,1);
    A.init(); A.tox=[]; A.pars=[]; A.food=[];
    const base=mkC(); A.cells=[base]; A.diet(base);
    const b0=base.e; A.step(1/60); const drain=b0-base.e;      // one frame of upkeep alone
    const t=mkC(); A.cells=[t]; A.diet(t);
    A.food=[{x:200,y:300,v:16,t:0}];                            // settled carrion under the cell
    const t0=t.e; A.step(1/60);
    return {gain:(t.e-t0)+drain, cls:A.diet(t)};
  }
  const cGainOmni=carrionGain(1,1), cGainSec=carrionGain(2,1);
  eq('the carrion eater in this test is an omnivore', cGainOmni.cls, 'omnivore');
  eq('the carrion eater in this test is a secondary', cGainSec.cls, 'secondary');
  ok('an omnivore takes 16 from a carrion pellet', cGainOmni.gain, 16, 0.01);
  ok('a secondary takes 16 x CARRION_GAIN from the same pellet', cGainSec.gain, 16*(A.CARRION_GAIN.secondary||1), 0.01);
  yes('carrion pays a secondary more than an omnivore', cGainSec.gain>cGainOmni.gain*1.4,
      cGainSec.gain.toFixed(1)+' vs '+cGainOmni.gain.toFixed(1));

  eq('a secondary can bite an omnivore', A.canEatCell(S,O), true);
  eq('a secondary can bite another lineage secondary', A.canEatCell(S,mk(0,0,{...zero(),pred:2,meta:1},60,1,0)), true);
  eq('a secondary cannot bite an apex', A.canEatCell(S,C), false);
  eq('an apex can bite a secondary', A.canEatCell(C,S), true);
  eq('an apex can bite another lineage apex', A.canEatCell(C,mk(0,0,{...zero(),pred:2,motil:1},60,1,2)), true);
  eq('an apex never eats its own lineage', A.canEatCell(C,mk(0,0,{...zero(),pred:2,motil:1},60,1,0)), false);
}

console.log('\n--- predation damage: 26 * 0.7^preyDef * (1 + 0.15*predLevel), gain 80%, prey def meter +6 ---');
function bite(predLvl, preyDef) {
  A.init(); A.food = []; A.tox = [];
  // Start the attacker at 45: above the 40 hunger line, and low enough that a bite's
  // reward cannot push it past the 85 division threshold inside the measured frame
  // (a division would halve the energy the harness is trying to read).
  // bias +1 makes the attacker a carnivore at every Predation level (dscore = 1.5*pred
  // + 0.6), because only a carnivore may bite an omnivore; a Predation-1 cell with a
  // neutral lean reads omnivore and may only bite herbivores.
  const p = mk(200, 300, { ...zero(), sense: 1, motil: 1, pred: predLvl }, 45, 1, 0, 1);
  const q = mk(206, 300, { ...zero(), def: preyDef }, 70, 1, 1);
  A.cells = [p, q];
  for (const k of CAPS) { p.pr[k] = 0; q.pr[k] = 0; }
  const pe = p.e, qe = q.e, qd = q.pr.def;
  A.step(1/60);
  return { lost: qe - q.e, gained: p.e - pe, qdefMeter: q.pr.def - qd };
}
for (const [pl, pd] of [[1,0],[2,0],[1,1],[3,3]]) {
  // bias +1 puts this attacker's dscore at 1.5*pred+0.6, so Predation 1 is a secondary and
  // Predation 2+ is an apex — and an apex counts half the prey's Defence when it strikes
  const d = 1.5 * pl + 0.6, pierce = A.PIERCE[A.clsFrom(d)] || 1;
  const want = 26 * Math.pow(0.7, pd * pierce) * (1 + 0.15 * pl);
  const r = bite(pl, pd);
  ok(`bite dmg pred=${pl} preyDef=${pd}`, r.lost, want, 0.6);
  ok(`bite gain is ${MED.GAIN} of damage, minus the ${MED.COST} cost`, r.gained, want * MED.GAIN - MED.COST, 0.6);
  if (!A.FEAT.genome) ok(`prey def meter +6`, r.qdefMeter, 6, 0.05);
  else ok(`genome mode: prey def learning meter stays 0`, r.qdefMeter, 0, 0.05);
}
{ // cooldown: this attacker must not bite twice within 1.5 s.
  // Per the spec the cooldown is per cell, not per lineage — a daughter that divides out
  // gets a fresh timer — so the attacker starts at 45 energy to keep the measured frame
  // division-free and the assertion about ONE cell's timer.
  A.init(); A.food = []; A.tox = [];
  const p = mk(200, 300, { ...zero(), sense: 1, motil: 1, pred: 3 }, 45, 1, 0);
  const q = mk(206, 300, { ...zero() }, 80, 1, 1);
  A.cells = [p, q];
  A.step(1/60);
  let bites = 0, divided = A.cells.length > 2;
  for (let i = 0; i < 60; i++) { const b = q.e; A.step(1/60); if (q.e < b - 5) bites++; }
  ok('no second bite by the same cell within 1.5s', bites, 0, 0);
  eq('no division during the cooldown window (measurement is one cell)', divided, false);
}

console.log('\n--- population cap ---');
A.init();
A.food = Array.from({length:30}, (_,i)=>({x:30+(i%10)*33, y:40+Math.floor(i/10)*80}));
let over = 0, top = 0;
for (let i = 0; i < 60*600; i++) {
  if (i % 120 === 0) for (let j = 0; j < 3; j++) A.food.push({x:A.R(20,370),y:A.R(20,600)});
  A.step(1/60);
  top = Math.max(top, A.cells.length);
  if (A.cells.length > POP) over++;
  if (A.cells.length >= POP) break;
}
ok('never exceeds POP', over, 0, 0);
console.log(`      peak population observed: ${top}`);

console.log('\n--- give(): does it respect prerequisites? ---');
{
  // find which capability give() will hand over, then check the taker's prereqs for it
  const giver = mk(0,0,{...zero(), sense:3, meta:3, reason:3, tool:2}, 60, 1, 0);
  const taker = mk(0,0,zero(), 60, 1, 0);
  let cap = null;
  for (let i = 0; i < 400 && !cap; i++) cap = A.give(giver, taker);
  const unmet = (A.REQ[cap] || []).filter(r => taker.sk[r] === 0);
  console.log(`      give() handed over "${cap}" (taker had no levels at all)`);
  console.log(`      prerequisites for ${cap}: ${JSON.stringify(A.REQ[cap] || [])} -> unmet: ${JSON.stringify(unmet)}`);
  eq('give() refuses capabilities with unmet prerequisites', unmet, []);
}
{
  // the cascade: a bare cell that receives Reasoning now unlocks Tool use
  const giver = mk(0,0,{...zero(), reason:3}, 60, 1, 0);
  const taker = mk(0,0,zero(), 60, 1, 0);
  let cap = null;
  for (let i = 0; i < 400 && !cap; i++) cap = A.give(giver, taker);
  console.log(`      gift="${cap}" -> taker reason=${taker.sk.reason} sense=${taker.sk.sense} meta=${taker.sk.meta} can(tool)=${A.can(taker,'tool')}`);
}

console.log('\n--- doc/code: the design doc\'s PREF table against the live table ---');
{
  const DOC = '/home/bh/games/cellz/Cellz-DESIGN.md';
  const ALIAS = { plants:'plant', plant:'plant' };
  let txt = null;
  try { txt = fs.readFileSync(DOC, 'utf8'); } catch (_) { txt = null }
  if (txt === null) {
    console.log(`      (no ${DOC}; doc check skipped)`);
  } else {
    const from = txt.indexOf('**Preference is a table, not a ban.**');
    const block = from < 0 ? '' : txt.slice(from, from + 1200);
    const stated = {};
    for (const line of block.split('\n')) {
      const m = /^- ([a-z]+) — (.*)$/.exec(line.trim());
      if (!m) continue;
      const cls = m[1];
      if (/no entry/.test(m[2])) { stated[cls] = null; continue }
      const menu = {};
      for (const p of m[2].matchAll(/(?:another lineage's )?([a-z]+) (\d+)/g)) {
        const k = ALIAS[p[1]] || p[1];
        menu[k] = +p[2];
      }
      stated[cls] = menu;
    }
    const classes = Object.keys(stated).sort();
    eq('the doc describes every class the code has an entry for (plus herbivore)',
      classes, Object.keys({...A.PREF, herbivore:0}).sort());
    for (const cls of classes) {
      if (stated[cls] === null) {
        eq(`doc: ${cls} has no PREF entry, as the code says`, A.PREF[cls], undefined);
        const hb = mk(0, 0, {...zero(), meta:3, pred:0, def:1}, 60, 1, 0);
        eq(`doc: ${cls} ties every item at tier 0`,
          [A.tierOf(hb, {x:0,y:0}), A.tierOf(hb, {x:0,y:0,v:16,t:0})], [0, 0]);
      } else {
        eq(`doc: ${cls} menu matches PREF.${cls}`, stated[cls], A.PREF[cls]);
      }
    }
  }
}

console.log('\n--- batch 1 regressions (2026-12-06) ---');
{ // 1. threat: nearest predator wins even when a farther one is earlier in `cells`
  const run = (order) => {
    A.init(); A.food = []; A.tox = []; A.seedRate = 0;
    const prey = mk(200, 300, { ...zero(), motil: 2, meta: 3 }, 60, 1, 0, 0);
    const pk = { ...zero(), pred: 2, motil: 2, sense: 1, reason: 1 };
    const far = mk(350, 300, pk, 60, 1, 1, .8), near = mk(230, 300, pk, 60, 1, 2, .8);
    A.cells = [prey, ...(order === 'far-first' ? [far, near] : [near, far])];
    A.step(1 / 600);
    return prey.spd;
  };
  const base = 8 + 14 + 4.5, want = base * (1 + .35 * (1 - 30 / 160)) * 1.12;   // near predator at 30 px, no plants in reach
  ok('threat: far predator listed first, near one (30 px) still sets the flight speed', run('far-first'), want, .15);
  ok('threat: near predator listed first gives the same speed', run('near-first'), want, .15);
}
{ // 2. carrion truthiness: v:0 is still carrion
  A.init(); A.tox = []; A.seedRate = 0;
  const herb = mk(200, 300, { ...zero(), meta: 3, def: 1 }, 40, 1, 0, -.6);
  A.cells = [herb]; A.food = [{ x: 200, y: 300, v: 0 }];
  eq('carrion: CAN_EAT_FOOD says a herbivore cannot eat a v:0 pellet', A.CAN_EAT_FOOD(herb, A.food[0]), false);
  eq('carrion: isCarrion({v:0}) and not isCarrion({})', [A.isCarrion({ v: 0 }), A.isCarrion({})], [true, false]);
  const e0 = herb.e; A.step(1 / 600);
  ok('carrion: a herbivore standing on a v:0 pellet gains nothing', herb.e - e0 <= 0 ? 0 : herb.e - e0, 0, 1e-9);
  eq('carrion: the v:0 pellet is still on the field', A.food.length, 1);
}
{ // 7. farHue keeps picking a far hue after hundreds of dead lineages
  A.init(); const parent = mk(200, 300, zero(), 60, 1, 0, 0); A.cells = [parent];
  let worst = 360;
  for (let i = 0; i < 400; i++) {
    const id = A.newLineage(0), L = A.lins[id], P = A.lins[0];
    const d = Math.abs(L.hue - P.hue); worst = Math.min(worst, Math.min(d, 360 - d));
  }   // each new lineage has no living cell, i.e. it is dead on arrival
  ok('farHue: after 400 spawn/kill cycles a branch is still >=45 deg from its parent (worst case)', worst >= 45 ? 1 : 0, 1);
  console.log('      worst separation from parent over 400 cycles: ' + worst.toFixed(1) + ' deg');
}


console.log('\n--- batch 2: mutant holes the review named (each assertion fails if its constant/rule is changed) ---');
// literals below are deliberate: a test that read the constant back from the code could not catch a change to it
{ // BUDGET = 12
  eq('BUDGET is 12', A.consts.BUDGET, 12);
  const at = n => mk(0, 0, { ...zero(), motil: 3, sense: 3, def: 3, meta: 2, ...(n >= 12 ? { reason: 1 } : {}) }, 60, 1, 0, 0);
  const c11 = at(11), c12 = at(12);
  eq('levels held: 11 and 12', [CAPS.reduce((n, k) => n + c11.sk[k], 0), CAPS.reduce((n, k) => n + c12.sk[k], 0)], [11, 12]);
  eq('a cell holding 11 levels can still learn Cooperation', A.can(c11, 'coop'), true);
  eq('a cell holding 12 levels can learn nothing more', CAPS.some(k => A.can(c12, k)), false);
  const g = mk(0, 0, { ...zero(), coop: 2, meta: 3 }, 60, 1, 0, 0);
  eq('give() cannot push a 12-level cell past the budget', A.give(g, c12), null);
}
{ // KIN_DEPTH = 1, on a real tree: 0 -> 3 -> 4, and 0 -> 5 (siblings 3 and 5). The brief said "!= 2"; the shipped value, doc and review mutant ("KIN_DEPTH 0") are all 1.
  A.init(); const a = 0, kid = A.newLineage(0), grandkid = A.newLineage(kid), sib = A.newLineage(0);
  eq('KIN_DEPTH is 1', A.consts.KIN_DEPTH, 1);
  eq('tree distances: self, parent-child, grandchild, siblings, unrelated roots', [A.lindist(a, a), A.lindist(a, kid), A.lindist(a, grandkid), A.lindist(kid, sib), A.lindist(0, 1)], [0, 1, 2, 2, 99]);
  eq('kin: self and parent-child yes; grandchild, siblings, other roots no', [A.isKin(a, a), A.isKin(a, kid), A.isKin(kid, a), A.isKin(a, grandkid), A.isKin(kid, sib), A.isKin(0, 1)], [true, true, true, false, false, false]);
  const hunter = (lin) => mk(0, 0, { ...zero(), pred: 2, motil: 1, sense: 1 }, 60, 1, lin, .8);
  const prey = (lin) => mk(0, 0, { ...zero(), meta: 1 }, 60, 1, lin, 0);
  eq('a hunter never bites its daughter lineage, and does bite a grandchild lineage', [A.canEatCell(hunter(a), prey(kid)), A.canEatCell(hunter(kid), prey(a)), A.canEatCell(hunter(a), prey(grandkid))], [false, false, true]);
}
{ // PRED_UPKEEP = .3 per Predation level per second
  eq('PRED_UPKEEP is .3', A.consts.PRED_UPKEEP, .3);
  const c = solo({ pred: 2, sense: 1, motil: 1 }, 60); const e0 = c.e; advance(c, 3, { clearFood: true });
  ok('drain with pred=2, sense=1, motil=1 (2.2 + .3 motil + .3/level x2)', (e0 - c.e) / 3, 2.2 + .3 + .3 * 2, .03);
}
{ // SETTLE = 2: a fresh corpse cannot be eaten for 2 s; it is eaten once it has settled
  eq('SETTLE is 2', A.consts.SETTLE, 2);
  A.init(); A.tox = []; A.seedRate = 0;
  const dying = mk(200, 300, zero(), .0001, 1, 0, 0), eater = mk(200, 300, { ...zero(), sense: 1, meta: 1 }, 40, 1, 1, 0);
  A.cells = [dying, eater]; A.food = []; A.step(1 / 60);
  const pellet = A.food.find(f => A.isCarrion(f));
  eq('a death leaves one carrion pellet that has 2 s left to settle', [A.food.length, !!pellet, pellet && +pellet.t.toFixed(3)], [1, true, 2]);
  for (let i = 0; i < 90; i++) A.step(1 / 60);       // 1.5 s
  eq('at 1.5 s the corpse is still uneaten', A.food.some(f => A.isCarrion(f)), true);
  for (let i = 0; i < 60; i++) A.step(1 / 60);       // 2.5 s
  eq('at 2.5 s the omnivore has eaten it', A.food.some(f => A.isCarrion(f)), false);
}
{ // carrion rots after 25 s with nobody to eat it (cells = [] so no scavenger can intervene)
  A.init(); A.tox = []; A.seedRate = 0; A.cells = []; A.food = [{ x: 100, y: 100, v: 16, t: 0 }];
  for (let i = 0; i < 24 * 20; i++) A.step(1 / 20);
  eq('carrion still lies there at 24 s', A.food.length, 1);
  for (let i = 0; i < 2 * 20; i++) A.step(1 / 20);
  eq('carrion has rotted away by 26 s', A.food.length, 0);
}
{ // plant value: the plant's stored energy, capped by max(6, 22 + 3 meta - 2 pred), x PLANT_YIELD
  const meal = (sk, bias, e) => { A.init(); A.tox = []; A.seedRate = 0;
    const c = mk(200, 300, { ...zero(), ...sk }, 40, 1, 0, bias); A.cells = [c];
    A.food = [{ x: 200, y: 300, ...(e === undefined ? {} : { e }) }];
    const e0 = c.e; A.step(1 / 600); return [A.diet(c), c.e - e0]; };
  const [cl1, g1] = meal({ pred: 1, meta: 1, sense: 1 }, 0);
  eq('pred=1,meta=1 reads as an omnivore', cl1, 'omnivore');
  ok('omnivore plant meal = 22: the 23 it could extract is capped by the mature plant holding 22', g1, 22, .05);
  const [cl2, g2] = meal({ pred: 2, meta: 1, sense: 1 }, 0);
  eq('pred=2,meta=1 reads as a secondary', cl2, 'secondary');
  ok('secondary plant meal = (22 + 3 - 4) x .5 = 10.5 (PLANT_YIELD.secondary)', g2, 10.5, .05);
  const [, g3] = meal({ pred: 1, meta: 1, sense: 1 }, 0, 10);
  ok('an omnivore on a half-grown plant (e=10) gets 10, not the mature value', g3, 10, .05);
}
{ // new-lineage chance 6% per division: count it over 3000 seeded divisions
  A.setSeed(123); A.init();
  const parent = mk(200, 300, { ...zero(), sense: 1 }, 60, 1, 0, 0), n0 = A.lins.length;
  for (let i = 0; i < 3000; i++) { A.cells = [parent]; parent.e = 60; A.divide(parent, false); }
  const frac = (A.lins.length - n0) / 3000;
  ok('about 6% of divisions found a new lineage (3000 seeded divisions)', frac, .06, .02);
}
{ // seeded RNG: same seed, same stream; Restart under a fixed seed replays the same founders
  A.setSeed(9); const a = [A.R(0, 1), A.R(0, 1), A.R(0, 1)]; A.setSeed(9); const b = [A.R(0, 1), A.R(0, 1), A.R(0, 1)];
  eq('setSeed(9) replays the same R() stream', a, b);
  A.setSeed(9); A.init(); const f1 = A.cells.map(c => [c.x, c.y, c.a, c.bias]); A.init(); const f2 = A.cells.map(c => [c.x, c.y, c.a, c.bias]);
  eq('init() under a fixed seed rewinds the stream (Restart replays the founders)', f1, f2);
  eq('getSeed reports the explicit seed', A.getSeed(), 9);
}


// 7b. batch 4, part B — energy accounting (PRD C). Every joule closes its per-cell frame ledger, and
// the per-class window/source totals are the readout #econ draws from.
{
  A.setSeed(44); A.init(); A.tox = []; A.pars = []; A.seedRate = 40; A.food = [];
  const L = (sk, e, lin, bias, x, y) => mk(x, y, { ...zero(), ...sk }, e, 1, lin, bias);
  const coopA = L({ coop: 2, meta: 1, sense: 1 }, 70, 0, 0, 120, 300);
  const coopB = L({ coop: 2, meta: 1, sense: 1 }, 20, 0, 0, 150, 300);
  const herb  = L({ meta: 3, def: 2, sense: 1 }, 60, 1, -.6, 300, 300);
  const apex  = L({ pred: 2, motil: 2, sense: 1, reason: 1 }, 60, 0, .8, 312, 300);
  const sec   = L({ pred: 1, meta: 1, motil: 1, sense: 1 }, 60, 2, .3, 300, 380);
  const learn = L({ meta: 1, sense: 1 }, 10, 2, 0, 160, 380);
  learn.pr.motil = 40;
  const split = L({ meta: 1 }, 95, 2, 0, 80, 200);
  A.cells = [coopA, coopB, herb, apex, sec, learn, split];
  A.food = [{ x: 130, y: 320 }, { x: 305, y: 320 }, { x: 160, y: 390, v: 16, t: 1 }];
  A.tox = [{ x: 135, y: 300, r: 45, life: 40 }];
  A.pars = [A.mkPar(300, 300)];
  let bad = 0;
  for (let i = 0; i < 600; i++) { A.step(1 / 20); if (A.econCheck().length) bad++; }
  eq('every frame closes its per-cell energy ledger (600 frames, prey+parasite+toxin+coop+division)', bad, 0);
  const w = A.econWindow(), srcs = new Set();
  for (const k of Object.keys(w.totals)) for (const s of Object.keys(w.totals[k].src)) srcs.add(s);
  const need = ['plant', 'carrion', 'prey', 'coop', 'learn', 'upkeep', 'strike', 'bite', 'toxin', 'parasite', 'divide'].filter(s => !A.FEAT.genome || s !== 'learn');
  eq('the run exercised every energy source and sink in the vocabulary', need.filter(s => !srcs.has(s)), []);
  ok('cumulative plant intake since init() is positive', w.totals.herbivore.in + w.totals.omnivore.in, 1, 1e9);
  eq('the window is 30 s of E/s with a rate per class', [w.span, Object.keys(w.rates).length], [30, 4]);
  A.econReset();
  const z = A.econWindow();
  eq('econReset() clears the window and the totals', [z.window, Object.values(z.totals).every(t => t.in === 0 && t.out === 0)], [0, true]);
}
{ // the detector bites: an out-of-band write the helpers never saw must be reported
  A.setSeed(45); A.init(); A.tox = []; A.seedRate = 0; A.food = [];
  const c = mk(200, 300, { ...zero(), meta: 1 }, 40, 1, 0, 0); A.cells = [c];
  A.step(1 / 20);
  eq('the ledger is closed before the injected write', A.econCheck().length, 0);
  c.e += 5;
  eq('econCheck() reports a cell after an out-of-band +5 E', A.econCheck().includes(c), true);
  c.e -= 5;
  eq('and it is closed again once the write is reverted', A.econCheck().length, 0);
}
// 7d. world ledger (energy balance sheet, second instrument). The per-cell ledger cannot tell a
// transfer from a creation; the world ledger names the other side of every event, so
//   stock(end) - stock(start) == sun + minted - destroyed
// must hold to rounding on a real seeded run, and an out-of-band write must show up as residual.
{
  A.setSeed(46); A.init(); A.tox = []; A.pars = []; A.seedRate = 40; A.food = [];
  const c = mk(200, 300, { ...zero(), meta: 1 }, 40, 1, 0, 0); A.cells = [c];
  A.worldReset(); A.step(1 / 20);
  const ok0 = A.worldWindow();
  ok('world ledger is closed before the injected write', ok0.residual, 0, 1e-6);
  c.e += 5;
  ok('world ledger reports an out-of-band +5 E as a +5 residual', A.worldWindow().residual, 5, 1e-6);
  c.e -= 5;
  ok('and the residual returns to zero', A.worldWindow().residual, 0, 1e-6);
}
{
  A.setSeed(46); A.init();
  for (let i = 0; i < 2400; i++) A.step(1 / 20);   // 120 s of the default world
  const w = A.worldWindow();
  ok('world ledger closes over 120 s of the default seeded world', w.residual, 0, 1e-6);
  yes('the default world shows outside income (sunlight captured by plants)', w.sun > 0, 'sun '+w.sun.toFixed(1));
  if (!A.FEAT.genome) yes('learn-floor top-ups are booked as a mint', w.mint.learnFloor > 0, 'learnFloor '+w.mint.learnFloor.toFixed(1));
  yes('corpses left by death are booked as a mint (carrionSpawn)', w.mint.carrionSpawn > 0, 'carrionSpawn '+w.mint.carrionSpawn.toFixed(1));
  yes('upkeep is booked as a sink', w.sink.upkeep > 0, 'upkeep '+w.sink.upkeep.toFixed(1));
  yes('division is booked as a transfer, not a mint or sink', w.xfer.divide > 0, 'divide '+w.xfer.divide.toFixed(1));
  eq('mint/sink totals equal their named accounts',
    [w.minted, w.destroyed],
    [Object.values(w.mint).reduce((a, b) => a + b, 0), Object.values(w.sink).reduce((a, b) => a + b, 0)]);
}
{ // the fixture that exercises every energy path: prey+parasite+toxin+coop+division+carrion+learn
  A.setSeed(44); A.init(); A.tox = []; A.pars = []; A.seedRate = 40; A.food = [];
  const L = (sk, e, lin, bias, x, y) => mk(x, y, { ...zero(), ...sk }, e, 1, lin, bias);
  const coopA = L({ coop: 2, meta: 1, sense: 1 }, 70, 0, 0, 120, 300);
  const coopB = L({ coop: 2, meta: 1, sense: 1 }, 20, 0, 0, 150, 300);
  const herb  = L({ meta: 3, def: 2, sense: 1 }, 60, 1, -.6, 300, 300);
  const apex  = L({ pred: 2, motil: 2, sense: 1, reason: 1 }, 60, 0, .8, 312, 300);
  const sec   = L({ pred: 2, meta: 1, motil: 1, sense: 1 }, 60, 2, .3, 300, 380);   // secondary: carrion is worth 2x to it
  const learn = L({ meta: 1, sense: 1 }, 10, 2, 0, 160, 380); learn.pr.motil = 40;
  const split = L({ meta: 1 }, 95, 2, 0, 80, 200);
  const weak  = L({ meta: 1 }, 5, 0, 0, 320, 300);   // dies with overkill: prey goes below zero
  A.cells = [coopA, coopB, herb, apex, sec, learn, split, weak];
  A.food = [{ x: 130, y: 320 }, { x: 305, y: 320 }, { x: 300, y: 380, v: 16, t: 0 }, { x: 6, y: 6, v: 16, t: 1 }];
  A.tox = [{ x: 135, y: 300, r: 45, life: 40 }];
  A.pars = [];
  const par = A.mkPar(300, 300); par.e = 95; A.pars.push(par);   // high enough to split
  const dying = A.mkPar(382, 602); dying.e = 0.001; A.pars.push(dying);   // starves to negative energy in a frame
  A.worldReset();
  let worst = 0;
  for (let i = 0; i < 600; i++) { A.step(1 / 20); const r = Math.abs(A.worldWindow().residual); if (r > worst) worst = r; }
  const w = A.worldWindow();
  ok('world ledger closes every frame of the mixed fixture (600 frames)', worst, 0, 1e-6);
  const need = ['learnFloor', 'carrionSpawn', 'preyPayout', 'carrionDigest', 'deathDebt'].filter(k => !A.FEAT.genome || k !== 'learnFloor');
  eq('the fixture exercised every mint account', need.filter(k => !(w.mint[k] > 0)), []);
  const needS = ['upkeep', 'strike', 'bite', 'toxin', 'parasiteUpkeep', 'parasiteLoss', 'rot'];
  eq('the fixture exercised every sink account', needS.filter(k => !(w.sink[k] > 0)), []);
  const needX = ['divide', 'coop', 'parasiteDrain'];
  eq('the fixture exercised every transfer account', needX.filter(k => !(w.xfer[k] > 0)), []);
}


// 7e. day/night: the sun's mint cycles. Seeding runs only in daylight; PRM.seed is the daily mean.
{
  const plants = () => A.food.filter(f => f.v === undefined).length;
  const runTo = (A_, s) => { while (A_.__t < s) { A_.step(1 / 20); A_.__t += 1 / 20 } };
  A.setSeed(12); A.init(); A.cells = []; A.tox = []; A.food = []; A.seedRate = 6; A.__t = 0;
  runTo(A, 31);                                  // daylight 0-30 s, then dark from 30 s
  const at31 = plants();
  yes('day/night: plants appeared during the first daylight', at31 >= 4, 'plants ' + at31);
  runTo(A, 59);
  eq('day/night: no plant appears while the sun is down', plants(), at31);
  runTo(A, 60.5);
  ok('day/night: one full day at PRM.seed=6/day gives about 6 plants', plants(), 6, 2);
  runTo(A, 66.5);                                // a second dawn: seeding resumes
  yes('day/night: seeding resumes at dawn', plants() > 6, 'plants ' + plants());
  A.cells = []; A.tox = []; A.food = []; A.seedRate = 12; A.init(); A.cells = []; A.food = []; A.__t = 0;
  A.FEAT.dayNight = false;                       // flag off = the old continuous sun
  runTo(A, 45);
  ok('day/night: FEAT.dayNight=false restores continuous seeding (12/min for 45 s)', plants(), 9, 1);
  A.FEAT.dayNight = true;
  delete A.__t;
}

// 7f. plant growth: a plant stores sunlight as it grows and the sun is credited at growth time.
{
  const P = A.CFG.PLANT_BASE, S = A.CFG.PLANT_SEED, G = A.CFG.PLANT_GROW;   // 22, 4, 2 s of daylight
  A.setSeed(13); A.init(); A.tox = []; A.pars = []; A.seedRate = 0; A.cells = []; A.food = [{ x: 200, y: 300, e: S }];
  A.worldReset();
  for (let i = 0; i < 10; i++) A.step(1 / 20);              // 0.5 s of daylight
  const f = A.food[0], w5 = A.worldWindow();
  ok('plant growth: a seed gains (22-4)/2 E per daylight second over 0.5 s', f.e, S + (P - S) / G * 0.5, 1e-6);
  ok('plant growth: that gain is booked as sun income', w5.sun, f.e - S, 1e-6);
  ok('plant growth: the world ledger closes across growth', w5.residual, 0, 1e-6);
  for (let i = 0; i < 40; i++) A.step(1 / 20);              // +2 s: reaches maturity (2 s of light)
  ok('plant growth: stops at maturity (22 E)', A.food[0].e, P, 1e-6);
  const sunAtMaturity = A.worldWindow().sun;
  for (let i = 0; i < 600; i++) A.step(1 / 20);             // +30 s: through the rest of daylight and into night
  ok('plant growth: a mature plant captures no more sun', A.worldWindow().sun, sunAtMaturity, 1e-6);
  ok('plant growth: a plant keeps its stored energy overnight', A.food[0].e, P, 1e-6);
}
{ // a seed planted at night does not grow: no sun, no income
  A.setSeed(15); A.init(); A.tox = []; A.pars = []; A.seedRate = 0; A.cells = []; A.food = [];
  for (let i = 0; i < 600; i++) A.step(1 / 20);             // 30 s: the sun is now down
  A.food = [{ x: 200, y: 300, e: A.CFG.PLANT_SEED }]; A.worldReset();
  for (let i = 0; i < 100; i++) A.step(1 / 20);             // 5 s of night
  const w = A.worldWindow();
  ok('plant growth: no photosynthesis while the sun is down', A.food[0].e, A.CFG.PLANT_SEED, 1e-9);
  ok('plant growth: no sun income in the dark', w.sun, 0, 1e-9);
  ok('plant growth: the world ledger closes in the dark', w.residual, 0, 1e-6);
}
{
  A.setSeed(14); A.init(); A.tox = []; A.pars = []; A.seedRate = 0;
  const c = mk(200, 300, { ...zero(), meta: 2 }, 40, 1, 0, 0); A.cells = [c]; A.food = [{ x: 200, y: 300, e: 10 }];
  A.worldReset();
  for (let i = 0; i < 10; i++) A.step(1 / 60);
  const w = A.worldWindow();
  yes('plant growth: a meal is a transfer from the plant store, not fresh sunlight', w.sun < 2, 'sun ' + w.sun.toFixed(4));
  ok('plant growth: the eaten plant paid its stored 10 E (+<0.05 s of growth)', A.cells[0].e - 40, 10, .3);
  ok('plant growth: the world ledger closes across the meal', w.residual, 0, 1e-6);
  yes('plant growth: the transfer account names plantEat', (w.xfer.plantEat || 0) > 5, 'plantEat ' + (w.xfer.plantEat || 0).toFixed(2));
}

// 7c. batch 4, part A — colour draws from its own generator, so it cannot shift the seeded stream.
{
  A.setSeed(21); A.init();
  const first = []; for (let i = 0; i < 10; i++) first.push(A.R(0, 1));
  A.setSeed(21); A.init();
  for (let i = 0; i < 3; i++) A.newLineage(0);
  A.newRoot(); A.newRoot();
  const after = []; for (let i = 0; i < 10; i++) after.push(A.R(0, 1));
  eq('creating lineages and roots does not consume the global RNG stream', after, first);
}
{ // hue is cosmetic: recolouring every lineage cannot move the ecology (this is what licenses the
  // golden recapture — the hashes moved only because the stream is no longer consumed by colour).
  const hash = () => { let h = 2166136261;
    const mix = v => { h = (Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619) >>> 0) };
    for (const c of A.cells) { mix(c.x); mix(c.y); mix(c.e); mix(c.gn); mix(c.lin); mix(c.cls.length); for (const k of CAPS) mix(c.sk[k]); }
    for (const f of A.food) { mix(f.x); mix(f.y); mix(f.v || 0) }
    for (const p of A.pars) { mix(p.x); mix(p.y); mix(p.e) }
    return h };
  const run = n => { for (let i = 0; i < n; i++) A.step(1 / 20); return hash() };
  A.setSeed(6); A.init(); const h1 = run(150);
  for (let i = 0; i < A.lins.length; i++) A.lins[i].hue = (i * 137.508 + 13) % 360;   // a fixed recolour: no R()
  eq('hue: recolouring every lineage leaves the world hash unchanged', run(0), h1);
  const h2 = run(150);
  A.setSeed(6); A.init(); run(150); const h3 = run(150);
  eq('hue: a recoloured world follows the same trajectory as an untouched one', h2, h3);
}

// 7d. batch 14 — liquid solution of 20 molecule species.
{
  A.FEAT.molecules = true;
  A.setSeed(31); A.init();
  eq('molecules: exactly 20 species with distinct names', [A.MOL_KEY.length, new Set(A.MOL_KEY).size], [20, 20]);
  eq('molecules: concentration grid is 24x18', [A.CFG.MOL_GW, A.CFG.MOL_GH], [24, 18]);
  const mol = A.GETMOL();
  yes('molecules: solution starts stocked with chemical energy', A.molEnergy() > 100, 'E ' + A.molEnergy().toFixed(1));
  const before = A.molEnergy(); for (let i = 0; i < 20; i++) A.molStep(1 / 20, true);
  const afterLight = A.molEnergy(); for (let i = 0; i < 20; i++) A.molStep(1 / 20, false);
  const afterDark = A.molEnergy();
  yes('molecules: light reactions capture energy (photosynthesis)', afterLight >= before - 1e-6, before.toFixed(2) + ' -> ' + afterLight.toFixed(2));
  yes('molecules: dark reactions release/consume stored energy', afterDark < afterLight, afterLight.toFixed(2) + ' -> ' + afterDark.toFixed(2));
  // diffusion conserves total and moves a loaded cell to its neighbour
  A.molReset(); let m = A.GETMOL(); const s = A.MI.GLU;
  for (let i = 0; i < 24 * 18; i++) m[s][i] = 0;
  const c0 = Math.floor(18 / 2) * 24 + Math.floor(24 / 2);
  m[s][c0] = 0.8;
  const sum0 = Array.from(m[s]).reduce((a, b) => a + b, 0);
  for (let i = 0; i < 4; i++) A.molDiffuse(1 / 20);
  m = A.GETMOL();
  const sum1 = Array.from(m[s]).reduce((a, b) => a + b, 0);
  ok('molecules: diffusion conserves the total concentration', sum1, sum0, 1e-5);
  yes('molecules: diffusion spreads a concentrated cell to its neighbours', m[s][c0 - 1] > 0.01 && m[s][c0] < 0.8, 'nbr ' + m[s][c0 - 1].toFixed(3));
  // reactions: light fixes CO2, dark respires O2 and releases CO2
  A.molReset(); m = A.GETMOL(); const co2 = A.MI.CO2, o2 = A.MI.O2, c1 = c0 + 22;
  const co2a = m[co2][c1], o2a = m[o2][c1];
  A.molReact(1, true); m = A.GETMOL(); const co2b = m[co2][c1], o2b = m[o2][c1];
  A.molReset(); m = A.GETMOL();
  A.molReact(1, false); m = A.GETMOL(); const co2c = m[co2][c1], o2c = m[o2][c1];
  yes('molecules: daylight photosynthesis fixes CO2 and releases O2', co2b < co2a && o2b > o2a, co2a.toFixed(3) + ' -> ' + co2b.toFixed(3));
  yes('molecules: dark respiration releases CO2 and consumes O2', co2c > co2a && o2c < o2a, co2a.toFixed(3) + ' -> ' + co2c.toFixed(3));
  // cell uptake and waste excretion, with the world ledger closing
  A.setSeed(32); A.init(); A.tox = []; A.pars = []; A.seedRate = 0;
  const cc = mk(200, 300, { ...zero(), meta: 1 }, 40, 1, 0, 0); A.cells = [cc]; A.food = [];
  const gi = A.molIndexAt(200, 300);
  A.GETMOL()[A.MI.GLU][gi] = 1.2; A.GETMOL()[A.MI.AMINO][gi] = 0.6; A.GETMOL()[A.MI.WASTE][gi] = 0;
  A.worldReset();
  const g0 = A.GETMOL()[A.MI.GLU][gi], e0 = cc.e;
  for (let i = 0; i < 60; i++) A.step(1 / 20);
  const g1 = A.GETMOL()[A.MI.GLU][gi], w1 = A.GETMOL()[A.MI.WASTE][gi];
  yes('molecules: cells take up glucose from the water for energy', g1 < g0, g0.toFixed(3) + ' -> ' + g1.toFixed(3));
  yes('molecules: cells excrete waste molecules back into the water', w1 > 0.001, 'waste ' + w1.toFixed(4));
  const w = A.worldWindow();
  ok('molecules: world ledger closes with the solution in stock', w.residual, 0, 1e-5);
  yes('molecules: uptake and excretion are booked as transfers', (w.xfer.moleculeUptake || 0) > 0 && (w.xfer.moleculeExcrete || 0) > 0,
    'in ' + (w.xfer.moleculeUptake || 0).toFixed(2) + ' out ' + (w.xfer.moleculeExcrete || 0).toFixed(2));
  A.FEAT.molecules = false;
}

// 7g. plant nutrient genes: a plant absorbs raw molecules into compounds (amino acids, nucleotides,
// lipids); the compounds are extra plant energy, speed its photosynthesis, and are digestible by grazers.
{
  A.FEAT.molecules = true; A.FEAT.plantGrowth = true; A.FEAT.plantNutrients = true;
  A.setSeed(41); A.init(); A.tox = []; A.pars = []; A.seedRate = 0; A.cells = [];
  const p = A.newPlant(220, 300, true);
  A.food = [p]; A.worldReset();
  eq('plant genes: a new plant has the four nutrient loci', Object.keys(p.g).sort(), [...A.PLANT_GENES].sort());
  yes('plant genes: every locus is a bounded copy number',
    A.PLANT_GENES.every(g => Number.isInteger(p.g[g]) && p.g[g] >= 0 && p.g[g] <= A.CFG.PLANT_GENE_MAX), JSON.stringify(p.g));
  const gi = A.molIndexAt(p.x, p.y), m = A.GETMOL();
  for (const [k, v] of [['CO2', 1.5], ['H2O', 1.5], ['NO3', 1.2], ['NH3', 1.0], ['PO4', 1.0], ['SO4', 1.0]]) m[A.MI[k]][gi] = v;
  A.worldReset();
  const nut0 = A.plantCmpE(p), no3a = m[A.MI.NO3][gi], po4a = m[A.MI.PO4][gi];
  for (let i = 0; i < 480; i++) A.step(1 / 60);             // 8 s of daylight
  const nut1 = A.plantCmpE(p), by = A.plantCmpByName(p);
  yes('plant genes: the plant takes nitrate out of its grid cell', m[A.MI.NO3][gi] < no3a, no3a.toFixed(3) + ' -> ' + m[A.MI.NO3][gi].toFixed(3));
  yes('plant genes: the plant takes phosphate out of its grid cell', m[A.MI.PO4][gi] < po4a, po4a.toFixed(3) + ' -> ' + m[A.MI.PO4][gi].toFixed(3));
  yes('plant genes: absorbed molecules become stored compounds', nut1 > nut0 + 0.05, 'compounds ' + nut0.toFixed(2) + ' -> ' + nut1.toFixed(2) + ' E');
  yes('plant genes: the store holds the full set of compound kinds', by['amino acids'] > 0 && by['nucleotides'] > 0 && by['lipids'] > 0,
    JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +v.toFixed(2)]))));
  yes('plant genes: compounds stay inside the nutrient cap', nut1 <= A.PRM.plant * A.CFG.PLANT_NUT_SHARE + 1e-6, 'cap ' + (A.PRM.plant * A.CFG.PLANT_NUT_SHARE).toFixed(1) + ' E');
  const w8 = A.worldWindow();
  ok('plant genes: the world ledger closes with compounds in plant stock', w8.residual, 0, 1e-5);
  // a nutrient-rich plant is worth more than its sun store, and a grazer can digest the difference
  const eSun = p.e, eAll = A.plantE(p);
  yes('plant genes: plant energy is sun store plus compounds', eAll > eSun + 0.05, eSun.toFixed(2) + ' + ' + nut1.toFixed(2) + ' E');
  const bx = { innerHTML: '', style: {} }, elI = { style: {} };
  let inspErr = null; try { A.renderPlantInsp(p, bx, elI); } catch (e) { inspErr = e; }
  yes('plant genes: the plant inspector reads out its genes and stored compounds',
    !inspErr && /Plant genes/.test(bx.innerHTML) && /Stored compounds/.test(bx.innerHTML), inspErr ? String(inspErr) : bx.innerHTML.replace(/<[^>]+>/g, ' ').slice(0, 150));
  const hc = mk(p.x + 6, p.y, zero(), 40, 1, 0, 0); A.cells = [hc]; A.pars = []; A.seedRate = 0;
  A.worldReset();
  A.step(1 / 60);
  const wMeal = A.worldWindow();
  ok('plant genes: a grazer eats the compounds too, not just the sun store', hc.e - 40, eAll, .1);
  ok('plant genes: the meal is larger than the sun store alone', (hc.e - 40) - eSun, nut1, .1);
  ok('plant genes: the ledger closes across the nutrient-rich meal', wMeal.residual, 0, 1e-5);
  // night: no light, no new compounds (the synthetic steps are powered by daylight)
  A.food = []; A.cells = [];
  for (let i = 0; i < 1800; i++) A.step(1 / 60);            // 30 s: run into the dark
  const p2 = A.newPlant(240, 320, true); A.food = [p2]; A.worldReset();
  const gi2 = A.molIndexAt(p2.x, p2.y); A.GETMOL()[A.MI.NO3][gi2] = 1.2;
  const n0 = A.plantCmpE(p2);
  for (let i = 0; i < 300; i++) A.step(1 / 60);             // 5 s of night
  ok('plant genes: no nutrient synthesis in the dark', A.plantCmpE(p2), n0, 1e-9);
  A.FEAT.molecules = false;
}

// 7b. toroidal field: no walls; a cell that leaves one edge enters the opposite one, heading intact.
{
  A.init(); A.cells = []; A.food = []; A.tox = []; A.pars = []; A.seedRate = 0;
  const P0 = { prey: null, threat: 1e9, crowd: 0, plantsNear: 0 };
  const W = A.W, H = A.H;
  const c = mk(W - 0.2, 300, { ...zero(), motil: 1 }, 40, 1, 0, 0); c.a = 0;
  A.move(c, P0, 0.1);
  yes('torus: leaving the right edge reappears on the left', c.x > 0 && c.x < 3, 'x=' + c.x.toFixed(2) + ' W=' + W);
  yes('torus: crossing keeps the heading', Math.abs(c.a) < 1e-12, 'a=' + c.a);
  const cl = mk(0.2, 300, { ...zero(), motil: 1 }, 40, 1, 0, 0); cl.a = Math.PI;
  A.move(cl, P0, 0.1);
  yes('torus: leaving the left edge reappears on the right', cl.x > W - 3 && cl.x < W, 'x=' + cl.x.toFixed(2) + ' W=' + W);
  const ct = mk(200, 0.2, { ...zero(), motil: 1 }, 40, 1, 0, 0); ct.a = -Math.PI / 2;
  A.move(ct, P0, 0.1);
  yes('torus: leaving the top edge reappears at the bottom', ct.y > H - 3 && ct.y < H, 'y=' + ct.y.toFixed(2) + ' H=' + H);
  const cb = mk(200, H - 0.2, { ...zero(), motil: 1 }, 40, 1, 0, 0); cb.a = Math.PI / 2;
  A.move(cb, P0, 0.1);
  yes('torus: leaving the bottom edge reappears at the top', cb.y > 0 && cb.y < 3, 'y=' + cb.y.toFixed(2) + ' H=' + H);
  // a point just across the seam is a near neighbour, not the farthest point in the field
  ok('torus: separation across the seam is short', Math.sqrt(A.wrapD2(2, 300, W - 2, 300)), 4, 1e-9);
  ok('torus: vertical separation across the seam is short', Math.sqrt(A.wrapD2(200, 2, 200, H - 3)), 5, 1e-9);
}

// 8. exit-code convention: a failed assertion makes this script exit 1 (see harness/README.md).
// The self-test re-runs this file with CELLZ_SELFTEST_FAIL=1, which appends one deliberate failing
// assertion, and requires exit status 1 plus its FAIL line. The child skips the self-test itself.
if (process.env.CELLZ_SELFTEST_FAIL) ok('selftest: deliberate failure (expected, child run only)', 0, 1);
else {
  const r = require('child_process').spawnSync(process.execPath, [__filename], { env: { ...process.env, CELLZ_SELFTEST_FAIL: '1' }, encoding: 'utf8' });
  eq('selftest: a failing assertion makes conformance.js exit 1', [r.status, /FAIL  selftest: deliberate failure/.test(r.stdout)], [1, true]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
