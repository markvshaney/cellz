
const cv=document.getElementById('c'),g=cv.getContext('2d');
let W,H,dpr=Math.min(devicePixelRatio||1,2);
function rs(){const r=cv.getBoundingClientRect();W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',rs);
// the field re-measures when its own box changes, not only when the window does: opening the
// inspector shrinks #wrap, and a stale backing store would rescale the whole world on the fly
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>rs()).observe(document.getElementById('wrap'));
rs();
const CAPS=['motil','sense','meta','def','pred','coop','reason','tool'];
const NM={motil:'Motility',sense:'Sensing',meta:'Metabolism',def:'Defense',pred:'Predation',coop:'Cooperation',reason:'Reasoning',tool:'Tool use'};
// Reasoning is the hunter's capability in this design, so it opens from Sensing
// alone; requiring Metabolism would have made it unreachable for the archetype
// that is supposed to specialise in it (and Metabolism pulls a cell toward
// omnivory, against Predation).
const REQ={pred:['sense','motil'],coop:['sense'],reason:['sense'],tool:['reason']};
// ---------------------------------------------------------------------------------------------
// CFG: every tunable number in the simulation, in one place. The sim reads `CFG.X` at the point
// of use, so an experiment can change a field and re-run without touching a rule. The player-facing
// number boxes (Seeding, Carrion, ...) still own their own `let`s below, seeded from the CFG defaults.
// FEAT: one switch per optional rule. All true = the shipped game; turning one off removes exactly
// that rule so its effect can be measured alone. (Units: energy E, seconds s, pixels px.)
// ---------------------------------------------------------------------------------------------
const CFG={
  // capacity and caps
  MAX:3, POP:70, BUDGET:12, PARCAP:12, FOODCAP:60, KIN_DEPTH:1, HERB_META:3,
  // energy economy
  FOUNDER_E:60, SPAWN_E:60, DRAIN_BASE:2.2, DRAIN_META:.72, DRAIN_MOTIL:.3, PRED_UPKEEP:.3,
  TOX_DMG:9, TOX_DEF:.5,
  // food: plants, carrion, seeding, tool reach
  PLANT_BASE:22, PLANT_META:3, PLANT_PRED:2, PLANT_MIN:6, CARRION:16, CARCAP:14, SETTLE:2, ROT:25,
  SEED_PER_MIN:40, SEED_CAP:30, INIT_FOOD:20, FOOD_MARGIN:20, FOOD_CLAMP:4, REACH_BASE:3, REACH_TOOL:5,
  // plants grow: a seed carries PLANT_SEED energy and photosynthesises up to PRM.plant at a rate
  // that reaches maturity in PLANT_GROW seconds of daylight (a 60 s day is half light by default).
  // Chosen by the 150 s world sweep: 15 s to mature starved the field (3/24 extinctions by 300 s);
  // 2 s with a 4 E seed keeps the old population (~12 cells at 150 s, 0/24 extinctions).
  PLANT_SEED:4, PLANT_GROW:2,
  // day/night: DAY_LEN is a full day in simulated seconds, DAY_LIGHT the fraction the sun is up.
  // PRM.seed stays the daily mean; during daylight plants appear 1/DAY_LIGHT faster, at night not
  // at all. 60 s = half a day per 30 s; at the default 0.5x speed one full day is two real minutes.
  DAY_LEN:60, DAY_LIGHT:.5,
  // body
  RAD_BASE:7, RAD_PER:.8, WALL:6, BIAS_RANGE:.35, BIAS_DRIFT:.14,
  // predation
  PRED_COST:8, PRED_GAIN:.9, BITE_DMG:26, ARMOUR:.7, PRED_SKILL:.15, FED_MAX:70, BITE_SLACK:4,
  HUNT_BASE:30, HUNT_SENSE:25, DEF_HIT:6, CD_BASE:1.5, CD_SAT:3, SAT_E:85, ABSORB_P:.25, PREY_DEFAULT:26,
  // senses and interaction ranges (px)
  SENSE_BASE:40, SENSE_PER:35, TOX_AVOID:25, CROWD_R:120, THREAT_R:160, KIN_R:60, TRADE_R:16, COOP_R:45, NEAR_FOOD_R:100,
  // cooperation and trading
  COOP_GAP:15, COOP_RATE:3, COOP_KIN:2, TRADE_P:.075, ACQUIRE_P:.01,
  // steering and speed
  TURN_GAIN:4, WANDER:4, SP_BASE:8, SP_MOTIL:7, SP_META:1.5, SP_MIN:.35, SP_MAX:1.6,
  STARVE_E:25, STARVE_F:.72, FULL_E:70, FULL_F:1.12, FLEE_GAIN:.35, FLEE_MOTIL:2, PURSUIT_F:1.15,
  SEARCH_F:1.12, GRAZE_N:3, GRAZE_F:.92, CROWD_BIG:6, CROWD_BIG_F:.82, CROWD_MID:3, CROWD_MID_F:.92, ALONE_F:1.05,
  // learning pressure
  HUNGRY_E:40, LEARN_BASE:8, LEARN_STEP:5, REASON_CUT:.25, LEARN_FLOOR:30,
  R_MOTIL:1.4, R_SENSE:1.4, R_META:1.4, R_PRED:1.5, R_DEF_THREAT:1.6, R_COOP:1.2, R_REASON:.6, R_TOOL:1.5,
  R_TOX_DEF:2.2, R_TOX_MOTIL:1.5, R_PAR_DEF:2,
  PLANTS_GRAZE:4, PLANTS_THIN:12, STARVING_E:25, REASON_E:45, TOOL_PLANTS:10,
  // division and lineage
  DIV_E:85, MUT_P:.15, BRANCH_P:.06, DIV_OFFSET:6, FLASH_DECAY:1.5,
  FOUNDER_HUE:[160,265,10], FOUNDER_GAP:24,
  // diet score and class bands
  D_PRED:1.5, D_BIAS:.6, CLS_APEX:2.5, CLS_SEC:1.5, CLS_HERB:-1,
  // parasites
  PAR_SELF:.6, PAR_HOST:3.5, PAR_DEF:.5, PAR_RANGE:400, PAR_SPEED:26, PAR_LATCH:9, PAR_EFF:.8,
  PAR_SPLIT_E:90, PAR_E0:14, PAR_OFFSET:6,
  // history chart
  HIST_LEN:160, HIST_DT:1,
  // player taps
  FOOD_TAP:6, FOOD_SCATTER:18, TOX_R:45, TOX_LIFE:30, PICK_R:34, SPAWN_MARGIN:10,
  // tables (shared by reference with the aliases below, so editing either edits both)
  PREY_VALUE:{herbivore:26,omnivore:26,secondary:26,apex:26},
  STRIKE:{apex:.55,secondary:.8},
  PIERCE:{apex:.5,secondary:.85},
  CARRION_GAIN:{secondary:2},
  PLANT_YIELD:{herbivore:1,omnivore:1,secondary:.5,apex:0},
  PROF:{
    herbivore:{def:1,meta:.85,sense:.55,coop:.5,motil:.3,reason:.1,tool:.05,pred:0},
    omnivore:{def:.56,meta:.5,sense:.58,coop:.35,motil:.65,reason:.55,tool:.3,pred:.5},
    secondary:{def:.3,meta:.3,sense:.59,coop:.27,motil:.83,reason:.8,tool:.43,pred:.8},
    apex:{def:.12,meta:.15,sense:.6,coop:.2,motil:1,reason:1,tool:.55,pred:1},
  },
};
const FEAT={
  carrionRot:true,       // an uneaten corpse rots after CFG.ROT seconds
  deathCarrion:true,     // every death leaves one carrion pellet
  plantYield:true,       // plant value is scaled by the class's PLANT_YIELD (the hard gate stays PLANT_YIELD>0)
  carrionGain:true,      // carrion is worth CARRION_GAIN more to a secondary
  pierce:true,           // apex/secondary bites cut through part of the prey's Defence
  satiation:true,        // strike cooldown grows with the hunter's fullness
  fedNoStrike:true,      // a hunter above FED_MAX energy does not strike
  preference:true,       // PREF tiers rank targets and food
  coopShare:true,        // Cooperation moves energy from richer to poorer neighbours
  trade:true,            // two cooperators trade capabilities
  acquire:true,          // a non-cooperator can pick up a capability from a neighbour
  absorb:true,           // a predator can absorb a capability from its prey
  energySpeed:true,      // starving cells crawl, full cells sprint
  threatFlight:true,     // a predator in range buys flight speed (scaled by Motility)
  pursuitBoost:true,     // a hunter with a locked target speeds up
  foodSpeed:true,        // searching / grazing speed factors
  crowdSpeed:true,       // crowding slows, solitude speeds up
  toxAvoid:true,         // Reasoning steers around toxin
  learnFloor:true,       // learning lifts energy to at least LEARN_FLOOR (TODO(PRD D))
  divideMutation:true,   // a division can mutate +1 level in the daughter
  branching:true,        // a daughter can found a new lineage
  parasites:true,        // parasites act at all
  dayNight:true,         // the sun cycles: seeding happens only in daylight (a day is CFG.DAY_LEN s)
  plantGrowth:true,      // a plant stores sun energy and grows; eating transfers what it stored
};
// Base energy a predator draws from one bite on each prey class. 26 is the old flat bite
// base, so the defaults reproduce the pre-box economics exactly; the setter boxes in #prey
// change it live. The prey's Defence and the biter's Predation still scale the payout.
const PREY_VALUE=CFG.PREY_VALUE;
// strike cooldown multiplier by class: a specialist killer arms itself faster than a
// scavenger, who can fall back on carrion
const STRIKE=CFG.STRIKE;
// how much of a target's Defence a hunter's bite has to cut through, by class. 1 = none.
// measured by sweep (cellz_sweep_niche.js, 10 runs × 9 settings at 150 s): .85 kept more
// niches alive at the end than 1 (no piercing) or .75 (shut the substratum off too hard).
const PIERCE=CFG.PIERCE;
// carrion is worth more to a secondary than to an omnivore: scavenging is that class's whole
// fallback income, and a flat 16-energy pellet could not pay for its weapon upkeep.
const CARRION_GAIN=CFG.CARRION_GAIN;
// Lineages form a family tree. `lin` on a cell is an index into `lins`; a branch gets a plain-number
// label ('1', '1.1', '1.2', '1.2.1'). Kinship is tree distance, not id equality, so a mother and the
// lineage her daughter founds still count as family (KIN_DEPTH = 1: parent, child; siblings are not kin).
let lins=[],lcache=new Map();
// Colour a new family with the hue furthest from every lineage already on the field, leaning
// toward `from` so a branch still reads as related. The old rule was a ±40 random walk around
// the parent, which kept every branch inside the founder's green band (measured: ten lineages all
// between hue 123 and 198), so no new colour ever appeared on screen.
function farHue(from,id){let hue=from,best=-1e9;
  // Its own generator, seeded from the parent hue and the new lineage id. Colour used to draw 72
  // R(-2,2) jitters from the global stream, so every Spawn or Restart shifted all later numbers and
  // "same seed, same taps" was not reproducible. The search and the scoring are unchanged.
  const rg=mulberry32((Math.imul((id|0)+1,0x9E3779B1)^Math.imul(Math.round(from*1000)|0,0x85EBCA6B))>>>0);
  // measure against LIVE lineages only: `lins` never shrinks (cells index into it), and against
  // 300+ dead entries every hue is within a degree of one, so a branch landed beside its parent
  const live=new Set(cells.map(c=>c.lin));
  for(let k=0;k<72;k++){
    const h=(from+k*5+(rg()*4-2)+720)%360;
    let near=360;
    for(const id of live){const L=lins[id];if(!L)continue;const d=Math.abs(L.hue-h);near=Math.min(near,Math.min(d,360-d))}
    const score=near-0.02*k;         // separation first, then stay near the parent
    if(score>best){best=score;hue=h}
  }
  return hue}
function newLineage(p){const P=lins[p],id=lins.length;P.kids++;
  lins.push({id,parent:p,hue:farHue(P.hue,id),label:P.label+'.'+P.kids,kids:0});return id}
// A player-added organism founds its own root family: two spawned cells must be able to eat each
// other, and kin never bite kin. The label keeps counting up past the three founders ('4', '5'…).
function newRoot(){const id=lins.length;
  const roots=lins.filter(L=>L.parent===null).length;
  const label=String(roots+1);
  // Base hue from the root count by the golden angle, not R(0,360): a player Spawn must not consume
  // the global stream either.
  lins.push({id,parent:null,hue:farHue((roots*137.508)%360,id),label,kids:0});return id}
function lindist(a,b){if(a===b)return 0;const k=a*100000+b;if(lcache.has(k))return lcache.get(k);
  const A=new Map();for(let i=0,x=a;x!==null;x=lins[x].parent,i++)A.set(x,i);
  let d=99;for(let j=0,y=b;y!==null;y=lins[y].parent,j++)if(A.has(y)){d=A.get(y)+j;break}
  lcache.set(k,d);return d}
const isKin=(a,b)=>lindist(a,b)<=CFG.KIN_DEPTH;
let cells,food,tox,pars=[],tool='food',spawnT=0,dayT=0,toastT=0,gen,drought=false,sel=null,fr=0,treeOpen=false,speed=.5;
// START: how a new world is founded. `n` founders evenly spaced across the lean half-range
// `spread`, and `food` plant pellets laid down by init(). The defaults reproduce the pre-batch-5
// world exactly: three founders leaning -.35, 0, .35 and twenty pellets.
const START_DEF={n:3,spread:CFG.BIAS_RANGE,food:CFG.INIT_FOOD};
const START={...START_DEF};
// PRM: the player-facing parameter state, keyed exactly as a profile's `params`. Every box, the
// profile functions and the simulation read and write these nine numbers here. `ifood` is the same
// field as START.food (the Start-food box is the founding count), and the prey keys are views onto
// the shared PREY_VALUE table, so the old box/table aliasing is preserved.
const PRM={
  seed:CFG.SEED_PER_MIN, carrion:CFG.CARRION, carcap:CFG.CARCAP,
  get ifood(){return START.food}, set ifood(v){START.food=v},
  plant:CFG.PLANT_BASE,
  get preyHerb(){return PREY_VALUE.herbivore}, set preyHerb(v){PREY_VALUE.herbivore=v},
  get preyOmni(){return PREY_VALUE.omnivore}, set preyOmni(v){PREY_VALUE.omnivore=v},
  get preySec(){return PREY_VALUE.secondary}, set preySec(v){PREY_VALUE.secondary=v},
  get preyApex(){return PREY_VALUE.apex}, set preyApex(v){PREY_VALUE.apex=v},
};
// Lineage history for the chart: one sample per simulated second, last ~160 seconds, each
// `{m:{linIdx:count}, total}`. Resets with the world on Restart so old lineage indices
// cannot leak into a new run.
let hist=[],histT=0;
const COL={motil:'#9be564',sense:'#ffffff',meta:'#ffdc78',def:'#cfe8ff',pred:'#ff6b5e',coop:'#ffb4dc',reason:'#c4b0ff',tool:'#ffa94d'};
const POS={motil:[40,40],sense:[120,40],meta:[210,40],def:[295,40],pred:[80,130],coop:[150,130],reason:[230,130],tool:[230,220]};
// Seeded generator (mulberry32). Seed sources, in order: setSeed(n) from a test, `?seed=` on the URL,
// otherwise the clock. With an explicit seed, init() rewinds the stream, so Restart replays the same world.
let rngS=1,seedFixed=false,seedVal=0;
function rnd(){rngS=(rngS+0x6D2B79F5)|0;let t=Math.imul(rngS^(rngS>>>15),1|rngS);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}
function setSeed(n){seedFixed=true;seedVal=n>>>0;rngS=seedVal}
const getSeed=()=>seedFixed?seedVal:null;
{const m=typeof location!=='undefined'&&location.search&&/[?&]seed=(-?\d+)/.exec(location.search);
 if(m)setSeed(+m[1]);else rngS=(typeof Date!=='undefined'?Date.now():1)>>>0}
const R=(a,b)=>a+rnd()*(b-a);
// A local mulberry32 for work that must NOT touch the global stream (batch 4: colour). Same algorithm
// as rnd(), but a private closure, so choosing a hue cannot shift every later random number.
function mulberry32(a){return function(){a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}

// --- Energy accounting (PRD C) ----------------------------------------------------------------
// One ledger for every joule. The simulation never writes `c.e` directly: every gain and every
// spend goes through gain()/spend(), so a balance change reads off one run (per cell and per
// class) instead of being inferred from thirty. Rendering, the inspector and the parameter boxes
// never write energy, and econCheck() is harness-only, so none of this costs anything in play.
// Sources and sinks, fixed vocabulary — in: plant/carrion/prey/coop/learn/parasite;
// out: upkeep/strike/bite/toxin/coop/parasite/divide/death. `bite` is the energy a prey cell
// loses to the bite; `death` is energy still held when a cell is reaped. An event is filed under
// the class the cell has at that moment (diet(c)), never under its eventual class.
const ECON_SPAN=30;              // rolling window, seconds
const ECON_BINS=30;              // one 1 s bucket per second of the window
let econClock=0,econBins=[],econCum={},econBucket=-1;
function econBlank(){const b={};for(const k in CLSN)b[k]={in:0,out:0};return b}
function econReset(){econClock=0;econBins=[];econCum={};econBucket=-1;
  for(let i=0;i<ECON_BINS;i++)econBins.push(econBlank());
  for(const k in CLSN)econCum[k]={in:0,out:0,src:{}}}
// Advance the window clock; a new second starts a fresh bucket, so the sum always covers the
// last 30 s and nothing older.
function econTick(dt){econClock+=dt;const i=Math.floor(econClock);
  if(i!==econBucket){econBucket=i;econBins[i%ECON_BINS]=econBlank()}}
function econAcc(cls,src,amount,dir){
  if(!cls)return;
  const b=econBins[econBucket%ECON_BINS];if(b)b[cls][dir]+=amount;
  const t=econCum[cls];if(t){t[dir]+=amount;t.src[src]=(t.src[src]||0)+amount}}
// The one mutation. Parasites are not cells: they carry energy but no class and no frame ledger,
// so their own body is updated here and nothing is filed against a class.
function econMove(x,amount,src,dir){
  if(!(amount>0))return;
  if(dir==='in')x.e+=amount;else x.e-=amount;
  if(x._in===undefined)return;
  if(dir==='in')x._in+=amount;else x._out+=amount;
  econAcc(diet(x),src,amount,dir);wldCell(src,amount,dir)}
const gain=(x,amount,src)=>econMove(x,amount,src,'in');
const spend=(x,amount,src)=>econMove(x,amount,src,'out');
// Net E/s per class over the rolling window (the number #econ shows).
function econRate(cls){let i=0,o=0;for(const b of econBins){i+=b[cls].in;o+=b[cls].out}
  const w=Math.min(econClock,ECON_SPAN);return w>0?(i-o)/w:0}
// Harness harvest window: the same numbers, plus cumulative totals since init().
function econWindow(){const w=Math.min(econClock,ECON_SPAN),out={span:ECON_SPAN,window:w,rates:{},totals:{}};
  for(const k in CLSN){
    let i=0,o=0;for(const b of econBins){i+=b[k].in;o+=b[k].out}
    out.rates[k]={in:w?i/w:0,out:w?o/w:0,net:w?(i-o)/w:0};
    out.totals[k]={in:econCum[k].in,out:econCum[k].out,src:{...econCum[k].src}}}
  return out}
// Every live cell must close its own frame ledger to within 1e-6. Any energy change that did not
// go through gain()/spend() shows up here as a nonzero residual.
function econCheck(){const bad=[];
  for(const c of cells){const e0=c.e0===undefined?c.e:c.e0,ai=c._in||0,ao=c._out||0;
    if(Math.abs(c.e-e0-(ai-ao))>1e-6)bad.push(c)}
  return bad}
// --- World ledger: the balance sheet (second instrument) --------------------------------------
// The per-cell ledger above proves every change to c.e is booked inside a body. It cannot say
// whether the WORLD gains or loses energy: gain(c,26,'prey') closes a cell and so does
// spend(c,c.e/2,'divide'), yet the first creates 26 E and the second only moves it. This ledger
// names the other side of each event, so that over a run
//     stock(end) - stock(start) == sun + minted - destroyed
// holds to rounding. stock = sum(cells.e) + sum(pars.e) + sum(carrion v) + sum(plant e); a plant's
// e is the sun energy it has accumulated (a plant injected without e is a mature plant, PRM.plant).
// Entries:
//   sun   sunlight captured by plants — the world's outside income: photosynthesis (credited as
//         a plant grows), the seed charge, and a plant placed by the player's Food tool
//   mint  created from nothing — learnFloor (floor top-up), carrionSpawn (a corpse's v),
//         preyPayout (the bite payout), carrionDigest (eater's value less the pellet's v),
//         deathDebt (negative energy cancelled when a dead body — cell or parasite — is removed), spawn
//         (player/fixture-injected body); parasiteSplit (new body less the split half) lands
//         in mint or sink by its sign — normally a sink, since the child is smaller than a half.
//   sink  destroyed — upkeep, strike, bite, toxin, parasiteUpkeep, parasiteLoss (host drain
//         less parasite intake), plantLoss (plant energy not assimilated: the plant held more than
//         the eater can extract, or PLANT_YIELD took a cut), rot (uneaten carrion), parasiteSplit
//         (split half above the new body)
//   xfer  inside-world transfers, shown on the sheet but not part of the closure: divide, coop,
//         parasiteDrain, plantEat (plant store to eater)
const WLD={stock0:0,sun:0,mint:{},sink:{},xfer:{}};
function plantE(f){return f.e===undefined?PRM.plant:f.e} // mature when a fixture supplies a bare pellet
function worldStock(){let s=0;for(const c of cells)s+=c.e;for(const p of pars)s+=p.e;for(const f of food)if(isCarrion(f))s+=f.v;else if(FEAT.plantGrowth)s+=plantE(f);return s}
function wldIn(k,a){if(a>0)WLD.mint[k]=(WLD.mint[k]||0)+a;else if(a<0)WLD.sink[k]=(WLD.sink[k]||0)-a}
function wldOut(k,a){if(a>0)WLD.sink[k]=(WLD.sink[k]||0)+a}
function wldXfer(k,a){if(a>0)WLD.xfer[k]=(WLD.xfer[k]||0)+a}
function worldReset(){WLD.stock0=worldStock();WLD.sun=0;WLD.mint={};WLD.sink={};WLD.xfer={}}
// Classify one cell energy movement by its tag; site-specific entries (carrion digest, coop,
// parasite, spawn, rot, carrion spawn, split) are recorded where their counter-party is known.
function wldCell(src,amount,dir){
  if(dir==='in'){
    if(src==='plant'){if(FEAT.plantGrowth)wldXfer('plantEat',amount);else WLD.sun+=amount}
    else if(src==='learn')wldIn('learnFloor',amount);
    else if(src==='prey')wldIn('preyPayout',amount);
  }else{
    if(src==='upkeep')wldOut('upkeep',amount);
    else if(src==='strike')wldOut('strike',amount);
    else if(src==='bite')wldOut('bite',amount);
    else if(src==='toxin')wldOut('toxin',amount);
    else if(src==='death')wldOut('death',amount);
    else if(src==='divide')wldXfer('divide',amount);
  }
}
// The balance sheet since worldReset()/init(): stocks, named accounts and the closure residual.
function worldWindow(){
  let mi=0,si=0;for(const k in WLD.mint)mi+=WLD.mint[k];for(const k in WLD.sink)si+=WLD.sink[k];
  const stock=worldStock(),delta=stock-WLD.stock0;
  return {stock,start:WLD.stock0,delta,sun:WLD.sun,mint:{...WLD.mint},sink:{...WLD.sink},xfer:{...WLD.xfer},
    minted:mi,destroyed:si,residual:delta-(WLD.sun+mi-si)};
}
// A body created outside gain()/spend() by a fixture (mkPar in a test script) is an outside
// input like a player spawn: announce it here so the sheet stays closed. Player/tap spawns and
// spawnCell() book themselves.
function worldInject(e){wldIn('spawn',e)}
const zero=()=>Object.fromEntries(CAPS.map(k=>[k,0]));
const lv=c=>CAPS.reduce((n,k)=>n+c.sk[k],0);
const can=(c,s)=>c.sk[s]<CFG.MAX&&lv(c)<CFG.BUDGET&&(REQ[s]||[]).every(r=>c.sk[r]>0)&&profw(c,s)>0;
const rad=c=>CFG.RAD_BASE+(c.sk.sense+c.sk.meta+c.sk.def+c.sk.reason)*CFG.RAD_PER;
// progress a capability's pressure meter must reach before it is learned; Reasoning shortens it
const learnNeed=(c,s)=>(CFG.LEARN_BASE+c.sk[s]*CFG.LEARN_STEP)/(1+CFG.REASON_CUT*c.sk.reason);
function mk(x,y,sk,e,gn,lin,bias){const c={x,y,a:R(0,6.28),e,sk:{...sk},pr:zero(),hit:0,cd:0,gn,fl:0,lin,
  e0:e,_in:0,_out:0,   // frame ledger (batch 4): every energy change goes through gain()/spend()
  bias:bias===undefined?R(-CFG.BIAS_RANGE,CFG.BIAS_RANGE):bias};
  c.cls=clsFrom(dscore(c));   // a new cell starts wherever its genome points
  return c}
// Where a cell sits on the diet spectrum, from what it has actually built (and its innate lean).
// positive = predator, negative = herbivore, in between = omnivore.
const dscore=c=>c.sk.pred*CFG.D_PRED-(c.sk.meta+c.sk.tool)+c.bias*CFG.D_BIAS;
// Four classes now: predators come in two tiers. An apex is a hunter that has built real
// weaponry; a secondary is a predator that has paid for it in metabolism or tools and so has
// to scavenge as well.
const RANK={herbivore:0,omnivore:1,secondary:2,apex:3};
const clsFrom=d=>d>=CFG.CLS_APEX?'apex':d>=CFG.CLS_SEC?'secondary':d<=CFG.CLS_HERB?'herbivore':'omnivore';
// A cell's class only ever ratchets up the spectrum, never back down. Without this an apex
// that learned Tool use (one level is enough to drop dscore from 3.0 to 2.0) silently became
// an omnivore within twenty seconds, and the two-tier predator split erased itself in play.
// Capabilities are not lost in this world, so a class once reached stays reached.
// Herbivory is a commitment, not a drift: a cell with no Predation becomes a herbivore only once its
// diet score is at or below -1 AND it holds HERB_META Metabolism levels. Until then it stays an omnivore
// with Predation still learnable. (Free drift turned 85-95% of every colony into herbivores within
// minutes, because the founder learns Metabolism first and that closed Predation for good.)
// (pure read — it never writes c.cls; see ratchet() below for the write)
const clsOf=c=>{let w=clsFrom(dscore(c));
  if(c.sk.pred===0){if(w==='herbivore'&&c.sk.meta<CFG.HERB_META)w='omnivore';return w}   // no weapon to lose: follows its diet
  return RANK[w]>RANK[c.cls]?w:c.cls};   // once armed, a class only ratchets up
// The ratchet is a write. It lives here, called once per cell per step, so a *read* of the class
// cannot change the world: rendering calls diet() every frame, and when the ratchet lived inside
// diet() a rendered run drifted away from a headless one.
const ratchet=c=>{c.cls=clsOf(c);return c.cls};
// Reads ratchet only while the simulation is stepping; a read from rendering or the inspector
// is a pure read. (Rendering calls diet() every frame, and when the ratchet lived in the getter
// a rendered run drifted away from a headless one.)
let stepping=false;
const diet=c=>stepping?ratchet(c):clsOf(c);

// --- Four archetypes --------------------------------------------------------
// A cell's diet class is not a label it can walk away from: it decides which
// capabilities the cell is able to learn, and what it can eat.
//   herbivore: Defence is its strength; it never learns Predation.
//   apex     : Reasoning and Motility are its strength; Defence barely.
//   secondary: a hunter that paid for its weapon — between omnivore and apex.
//   omnivore : a spectrum position between the two ends, not a fixed profile.
// Weights also gate `can()`, so division mutations and gifts between cells
// cannot push a lineage outside its own archetype.
const PROF=CFG.PROF;
// Player-spawned organisms: one starting genome per class, so a button adds a cell that already
// reads as that class instead of a bare founder that has to grow into it. Every genome stays
// inside BUDGET (12 levels) and inside its own archetype's capacity table.
const SPAWN_GENOME={
  herbivore:{sk:{meta:3,def:2,sense:1},bias:-.6},
  omnivore:{sk:{meta:1,motil:1,sense:1},bias:0},
  secondary:{sk:{pred:1,meta:1,motil:1,sense:1},bias:.3},
  apex:{sk:{pred:2,motil:2,sense:1,reason:1},bias:.8},
};
// Button tool -> class. Tapping the field with one armed adds a cell there.
const SPAWN={herb:'herbivore',omni:'omnivore',sec:'secondary',apex:'apex'};
// Knots on the dscore axis: the class bands, kept in one place so the readout and the learning
// weights cannot drift apart.
// Capacity follows the cell's class, not its current dscore: a cell that earned apex keeps
// apex weights even after it learns something that drags its dscore back down. Interpolating
// on dscore instead let a ratcheted apex learn at scavenger speed while the inspector called
// it an apex — the label and the capacity disagreed.
const profw=(c,s)=>PROF[diet(c)][s];
// What each class may take by force. Plants and carrion are separate gates below.
// Cannibalism is allowed between lineages but a cell never eats its own kin.
const EATS={
  herbivore:[],
  omnivore:['herbivore','omnivore'],
  secondary:['herbivore','omnivore','secondary'],
  apex:['herbivore','omnivore','secondary','apex'],
};
// Needs a weapon (Predation), a different lineage, and a class it is allowed to eat.
// canTarget is the menu rule alone (used for the pressure that teaches Predation); canEatCell adds the weapon.
const canTarget=(a,b)=>!isKin(a.lin,b.lin)&&EATS[diet(a)].includes(diet(b));
const canEatCell=(a,b)=>a.sk.pred>0&&canTarget(a,b);
// Plants: grazers and omnivores only. A hunter does not crop plants at all.
// How much of a plant pellet each class can digest. A new secondary (Predation 2) can still scrape a
// living from plants at half value while it builds its hunting; an apex cannot touch them at all.
const PLANT_YIELD=CFG.PLANT_YIELD;
const eatsPlant=c=>PLANT_YIELD[diet(c)]>0;
// Carrion: omnivores and secondary carnivores. An apex passes a corpse by, and a
// herbivore cannot digest meat at any price.
const eatsCarrion=c=>diet(c)==='omnivore'||diet(c)==='secondary';
// Every death in this world leaves meat behind (see the removal loop at the end of step()).
// One carrion test everywhere: a pellet is carrion iff it carries a `v` at all (v:0 is still a corpse,
// not a plant). Plants are the pellets with no `v`.
const isCarrion=f=>f.v!==undefined;
const CAN_EAT_FOOD=(c,f)=>isCarrion(f)?eatsCarrion(c):eatsPlant(c);
// Every class with a menu carries a standing preference; lower tier = preferred.
// Omnivore:  plants, then herbivores, then another lineage's omnivores, then carrion.
// Secondary: herbivores, then omnivores, then another lineage's secondaries, then carrion.
// Apex:      herbivores, then omnivores, then secondaries, then another lineage's apexes.
// A plant is not on the secondary's or apex's list, so it falls to the bottom tier: a
// secondary crops plants only when nothing it ranks above them is in reach. A class with no
// entry at all (herbivore) has no preference: every item ties at tier 0 and distance alone
// decides. A cell is told from a pellet by `sk`.
const PREF={
  omnivore:{plant:0,herbivore:1,omnivore:2,carrion:3},
  secondary:{herbivore:1,omnivore:2,secondary:3,carrion:4},
  apex:{herbivore:1,omnivore:2,secondary:3,apex:4},
};
const tierOf=(c,item)=>{const p=PREF[diet(c)];return FEAT.preference&&p?(p[item.sk?item.cls:(isCarrion(item)?'carrion':'plant')]??9):0};
const CLSN={herbivore:'herbivore',omnivore:'omnivore',secondary:'secondary carnivore',apex:'apex carnivore'};
// One glyph per class for the text readouts; the same silhouettes the field draws.
const CLSG={herbivore:'●',omnivore:'▲',secondary:'◆',apex:'★'};
function mkPar(x,y){return{x,y,a:R(0,6.28),e:CFG.PAR_E0,host:null}}
// Add one organism of a class at the tap point. It founds a new root family (see newRoot), so a
// player can put two different classes down and actually watch one hunt the other.
function spawnCell(cls,x,y){
  if(cells.length>=CFG.POP){toast('population is at its cap');return null}
  const G=SPAWN_GENOME[cls];if(!G)return null;
  const m=CFG.SPAWN_MARGIN,c=mk(Math.max(m,Math.min(W-m,x)),Math.max(m,Math.min(H-m,y)),{...zero(),...G.sk},CFG.SPAWN_E,1,newRoot(),G.bias);
  c.cls=cls;c.fl=1;cells.push(c);wldIn('spawn',CFG.SPAWN_E);
  toast('Added '+CLSG[cls]+' '+CLSN[cls]);
  return c
}
// Three founders spread across the lean range, all one family: a colony whose every cell leans the same
// way never explores the other diets. Positive lean keeps Predation within reach.
// They are three separate root lineages, not one: with a single root and 6% branching the live
// colony stayed 100% kin (measured over 300 s runs: 14 cells, all lineage 1, zero non-kin pairs),
// so canTarget() was false for every pair, Predation was never learned, and nothing was ever
// bitten. Three roots keep the families distinct from the first frame, which is also what lets
// the colour of a lineage mean something and gives the omnivore menu something to hunt.
function init(){sel=null;if(seedFixed)rngS=seedVal;spawnT=0;dayT=0;econReset();
  const n=Math.max(1,START.n|0),sp=START.spread;
  // Founders are evenly spaced across the lean half-range. For the default n=3, spread=.35 that is
  // exactly the old hard-coded [-.35, 0, .35]; the formula keeps the endpoints exact.
  lins=[];cells=[];
  for(let i=0;i<n;i++){
    const hue=CFG.FOUNDER_HUE[i]!==undefined?CFG.FOUNDER_HUE[i]:(160+i*137.508)%360;
    lins.push({id:i,parent:null,hue,label:String(i+1),kids:0});
    cells.push(mk(W/2+(i-(n-1)/2)*CFG.FOUNDER_GAP,H/2,zero(),CFG.FOUNDER_E,1,i,n<2?0:sp*(2*i/(n-1)-1)));
  }
  food=[];tox=[];pars=[];gen=1;lcache=new Map();hist=[];histT=0;
  for(let i=0;i<START.food;i++)food.push(newPlant(R(CFG.FOOD_MARGIN,W-CFG.FOOD_MARGIN),R(CFG.FOOD_MARGIN,H-CFG.FOOD_MARGIN),true));
  worldReset()}
// One history sample per simulated second; called from step() with the accumulated sim time.
function sample(){const m={};let total=0;for(const c of cells){m[c.lin]=(m[c.lin]||0)+1;total++}
  hist.push({m,total});if(hist.length>CFG.HIST_LEN)hist.shift()}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,2000)}
function divide(c,mut){
  if(cells.length>=CFG.POP)return;
  const lin=FEAT.branching&&rnd()<CFG.BRANCH_P?newLineage(c.lin):c.lin;
  const o=CFG.DIV_OFFSET,k=mk(c.x+R(-o,o),c.y+R(-o,o),c.sk,c.e/2,c.gn+1,lin,Math.max(-1,Math.min(1,c.bias+R(-CFG.BIAS_DRIFT,CFG.BIAS_DRIFT))));
  if(c.sk.pred>0&&RANK[c.cls]>RANK[k.cls])k.cls=c.cls;   // a daughter is never less than what its parent earned
  if(FEAT.divideMutation&&mut&&rnd()<CFG.MUT_P){const s=CAPS[Math.floor(R(0,CAPS.length))];if(can(k,s)){k.sk[s]++;k.fl=1}}
  spend(c,c.e/2,'divide');gen=Math.max(gen,k.gn);cells.push(k);
}
// TODO(PRD D): the Math.max(c.e,30) floor below hands a free energy refill on every learn (economy change).
function learn(c,s){c.sk[s]++;c.pr[s]=0;c.fl=1;if(FEAT.learnFloor&&c.e<CFG.LEARN_FLOOR)gain(c,CFG.LEARN_FLOOR-c.e,'learn');toast(NM[s]+' learned (level '+c.sk[s]+')');divide(c,false)}
function give(a,b){const o=CAPS.filter(s=>a.sk[s]>b.sk[s]&&can(b,s));if(!o.length)return null;const s=o[Math.floor(R(0,o.length))];b.sk[s]++;b.fl=1;return s}
// ---- the simulation step, as named phases ------------------------------------------------------
// step(dt) runs: environment (world) -> for each live cell [perceive, strike, steer, move, eat,
// pressure, learnDivide] -> parasites (world) -> reap (world) -> record. The per-cell phases stay
// inside one loop over `cells.slice()` on purpose: a cell's bite, meal or division changes what the
// NEXT cell sees in the same frame, so running each phase over all cells first would change the
// numbers (and the order the seeded RNG is consumed in). `P` is the cell's perception record,
// built once by perceive() and read by the later phases; P.r and P.hungry are deliberately
// frozen at the start of the turn (a capability absorbed mid-turn does not change them until next frame).

// environment: food clamp, seeding, toxin decay, carrion settling/rot. Returns how many plants the
// world is offering this frame (the grazing pressure).
// day: the sun is up for the first DAY_LIGHT of each DAY_LEN-second day. Seeding is the sun's mint,
// so it runs only in daylight; spawnT ticks only then too (no catch-up burst at dawn). DAY_LIGHT
// scales the daylight seeding rate, so PRM.seed stays the daily mean and the box keeps its meaning.
const isDay=()=>!FEAT.dayNight||dayT<CFG.DAY_LEN*CFG.DAY_LIGHT;
// A new plant: a small seed charge in daylight (mature=false), or a full plant (mature=true). The
// charge is sunlight, so it is booked to WLD.sun at creation. In init() the following worldReset()
// zeroes WLD and takes the plants into stock0, so start food is start stock, not income.
function newPlant(x,y,mature){
  const p={x,y};
  if(FEAT.plantGrowth){p.e=mature?PRM.plant:Math.min(PRM.plant,CFG.PLANT_SEED);WLD.sun+=p.e}
  return p;
}
// Photosynthesis: in daylight every plant accumulates energy up to PRM.plant, at a rate that takes
// PLANT_GROW seconds of daylight from the seed charge to full; the deposit is the sun's income.
function growPlants(dt){
  if(!FEAT.plantGrowth)return;
  const cap=PRM.plant,rate=Math.max(0,cap-CFG.PLANT_SEED)/CFG.PLANT_GROW;
  for(const f of food){if(isCarrion(f))continue;const e=plantE(f);if(e<cap){const de=Math.min(cap-e,rate*dt);f.e=e+de;WLD.sun+=de}}
}
function environment(dt){
  const light=isDay();
  dayT=(dayT+dt)%CFG.DAY_LEN;
  if(light)spawnT+=dt;
  if(light)growPlants(dt);
  const m=CFG.FOOD_CLAMP;
  for(const f of food){f.x=Math.max(m,Math.min(W-m,f.x));f.y=Math.max(m,Math.min(H-m,f.y))}   // field may have shrunk (inspector)
  const seedIv=(FEAT.dayNight?60*CFG.DAY_LIGHT:60)/PRM.seed;
  if(light&&!drought&&spawnT>seedIv&&food.filter(f=>!isCarrion(f)).length<CFG.SEED_CAP){spawnT=0;food.push(newPlant(R(CFG.FOOD_MARGIN,W-CFG.FOOD_MARGIN),R(CFG.FOOD_MARGIN,H-CFG.FOOD_MARGIN),false))}
  tox=tox.filter(z=>(z.life-=dt)>0);
  // Carrion settles for SETTLE seconds, then rots if nothing with Predation finds it.
  for(let i=food.length-1;i>=0;i--){const f=food[i];if(f.t>0)f.t-=dt;else if(FEAT.carrionRot&&isCarrion(f)){f.age=(f.age||0)+dt;if(f.age>CFG.ROT){wldOut('rot',f.v);food.splice(i,1)}}}
  return food.filter(f=>!isCarrion(f)).length;
}

// perceive: one pass over the neighbours. It also carries two side effects that live in that pass:
// Cooperation energy sharing and capability trading/acquisition.
function perceive(c,dt){
  const r=rad(c),hungry=c.e<CFG.HUNGRY_E;
  // What this cell can digest is decided by its class, not by its capabilities: a hunter
  // crops nothing, an apex ignores carrion, an omnivore eats both. CAN_EAT_FOOD is the one
  // predicate behind eating, food targeting, and the local food count, so the inspector's
  // "Eats" line and the simulated diet cannot disagree.
  let prey=null,pd=0,preyT=9,kin=0,preyNear=false,threat=1e9,threatD=1e9,crowd=0,plantsNear=0;
  const nearR2=CFG.NEAR_FOOD_R**2,crowdR2=CFG.CROWD_R**2,threatR2=CFG.THREAT_R**2,kinR2=CFG.KIN_R**2,coopR2=CFG.COOP_R**2,tradeR2=CFG.TRADE_R**2;
  for(const f of food)if(CAN_EAT_FOOD(c,f)&&(f.x-c.x)**2+(f.y-c.y)**2<nearR2)plantsNear++;   // food this cell can actually eat, within 100 px
  for(const o of cells){
    if(o===c||o.e<=0)continue;
    const d=(o.x-c.x)**2+(o.y-c.y)**2;
    if(d<crowdR2)crowd++;                                                  // rivals within 120 px
    if(canEatCell(o,c)&&d<threatR2&&d<threatD){threatD=d;threat=Math.sqrt(d)}  // nearest wins: compare squared with squared // something that can eat me, within 160 px
    if(d<kinR2){if(isKin(c.lin,o.lin))kin++;else if(canTarget(c,o))preyNear=true}
    if(FEAT.coopShare&&c.sk.coop&&o.sk.coop&&d<coopR2&&c.e>o.e+CFG.COOP_GAP){const t=CFG.COOP_RATE*c.sk.coop*dt;spend(c,t,'coop');gain(o,t,'coop');wldXfer('coop',t)}
    if(d<tradeR2){
      if(c.sk.coop&&o.sk.coop){if(FEAT.trade&&rnd()<CFG.TRADE_P*dt){const x=give(c,o),y=give(o,c);if(x||y)toast('Two cells traded capabilities')}}
      else if(FEAT.acquire&&rnd()<CFG.ACQUIRE_P*dt){const s=give(o,c);if(s)toast('A cell acquired '+NM[s])}
    }
    if(canEatCell(c,o)&&d<(CFG.HUNT_BASE+c.sk.sense*CFG.HUNT_SENSE)**2){const t=tierOf(c,o);if(t<preyT||(t===preyT&&(!prey||d<pd))){preyT=t;pd=d;prey=o}}
  }
  return{r,hungry,prey,pd,kin,preyNear,threat,crowd,plantsNear};
}

// strike: bite the locked target if the cooldown, energy and range allow; then tick the cooldown.
function strike(c,P,dt){
  const prey=P.prey;
  if(prey&&c.cd<=0&&c.e>CFG.PRED_COST&&(!FEAT.fedNoStrike||c.e<CFG.FED_MAX)&&P.pd<(P.r+rad(prey)+CFG.BITE_SLACK)**2){
    // armour softens a bite at 0.7 per Defence level: at 0.6, a Defence-2 prey made
    // every bite cost more than it returned and no predator niche could persist.
    // Hunters crack armour: an apex counts half the prey's Defence because it has no plants
    // and no carrion to fall back on; a secondary counts three quarters, so it can make a
    // slower living off armoured prey instead of being shut out of the only food it can hunt.
    const armour=prey.sk.def*(FEAT.pierce?PIERCE[diet(c)]||1:1);
    const scale=Math.pow(CFG.ARMOUR,armour)*(1+CFG.PRED_SKILL*c.sk.pred);
    const dm=CFG.BITE_DMG*scale;
    // TODO(PRD D): payout is not limited by the prey's remaining energy (overkill pays in full),
    // and nothing caps c.e above (no energy ceiling anywhere).
    spend(c,CFG.PRED_COST,'strike');spend(prey,dm,'bite');gain(c,(PREY_VALUE[diet(prey)]??CFG.PREY_DEFAULT)*scale*CFG.PRED_GAIN,'prey');prey.pr.def+=CFG.DEF_HIT;
    // satiation: a well-fed hunter waits longer before it strikes again, which leaves
    // prey time to recover and is what keeps both classes alive in one world.
    // A specialised killer recovers faster: an apex pays for its weapons in upkeep and has
    // no plants or carrion at all, so at the shared cooldown its income never covered that
    // upkeep and it starved out of every world but the richest.
    c.cd=(FEAT.satiation?CFG.CD_BASE+CFG.CD_SAT*Math.min(1,c.e/CFG.SAT_E):CFG.CD_BASE)*(STRIKE[diet(c)]||1);
    if(prey.e<=0)toast('A kill leaves carrion');
    if(FEAT.absorb&&rnd()<CFG.ABSORB_P){const s=give(prey,c);if(s)toast('Predator absorbed '+NM[s])}
  }
  c.cd-=dt;
}

// steer: choose a heading. Prey first, else the best food in sensing range; Reasoning turns away from toxin.
function steer(c,P,dt){
  let want=null,tx=null;
  if(P.prey)want=Math.atan2(P.prey.y-c.y,P.prey.x-c.x);
  else if(c.sk.sense){const R2=(CFG.SENSE_BASE+c.sk.sense*CFG.SENSE_PER)**2;let bd=R2,bt=9;for(const f of food){if(!CAN_EAT_FOOD(c,f))continue;const d=(f.x-c.x)**2+(f.y-c.y)**2;if(d>=R2)continue;const t=tierOf(c,f);if(t<bt||(t===bt&&d<bd)){bt=t;bd=d;tx=f}}if(tx)want=Math.atan2(tx.y-c.y,tx.x-c.x)}
  if(FEAT.toxAvoid&&c.sk.reason)for(const z of tox){const d=Math.hypot(z.x-c.x,z.y-c.y);if(d<z.r+CFG.TOX_AVOID){want=Math.atan2(c.y-z.y,c.x-z.x);break}}
  if(want!==null){let d=want-c.a;d=Math.atan2(Math.sin(d),Math.cos(d));c.a+=d*Math.min(1,CFG.TURN_GAIN*dt)}else c.a+=R(-CFG.WANDER,CFG.WANDER)*dt;
}

// move: speed from capability x situation, the step itself, the walls, and the energy upkeep.
function move(c,P,dt){
  // Speed is not a gene alone: innate capability sets the ceiling, reserves set the
  // delivery, and the neighbourhood decides how much of it is actually used.
  //   base   = 8 + 7*Motility + 1.5*Metabolism   (what the body can do)
  //   energy = starving cells crawl, well-fed cells sprint
  //   threat = a predator in range buys flight, scaled by Motility (legs to flee with)
  //   food   = nothing nearby: search harder; plenty nearby: graze without moving
  //   crowd  = rivals jostling for the same pellets slow everyone down
  const {prey,threat,crowd,plantsNear}=P;
  const spBase=CFG.SP_BASE+CFG.SP_MOTIL*c.sk.motil+CFG.SP_META*c.sk.meta;
  let spF=1;const why=[];
  if(FEAT.energySpeed){
    if(c.e<CFG.STARVE_E){spF*=CFG.STARVE_F;why.push('starving')}
    else if(c.e>CFG.FULL_E){spF*=CFG.FULL_F;why.push('full')}
  }
  if(FEAT.threatFlight&&threat<1e9&&c.sk.motil){const f=CFG.FLEE_GAIN*Math.min(1,c.sk.motil/CFG.FLEE_MOTIL)*(1-threat/CFG.THREAT_R);if(f>0){spF*=1+f;why.push('fleeing')}}
  if(FEAT.pursuitBoost&&prey&&c.e<CFG.FED_MAX){spF*=CFG.PURSUIT_F;why.push('pursuing')}
  if(FEAT.foodSpeed){
    if(plantsNear===0){spF*=CFG.SEARCH_F;why.push('searching')}
    else if(plantsNear>CFG.GRAZE_N){spF*=CFG.GRAZE_F;why.push('grazing')}
  }
  if(FEAT.crowdSpeed){
    if(crowd>=CFG.CROWD_BIG){spF*=CFG.CROWD_BIG_F;why.push('crowded')}
    else if(crowd>=CFG.CROWD_MID){spF*=CFG.CROWD_MID_F;why.push('busy')}
    else if(crowd===0){spF*=CFG.ALONE_F;why.push('alone')}
  }
  const sp=spBase*Math.max(CFG.SP_MIN,Math.min(CFG.SP_MAX,spF));
  c.spd=sp;c.why=why;c.spBase=spBase;
  c.x+=Math.cos(c.a)*sp*dt;c.y+=Math.sin(c.a)*sp*dt;
  const w=CFG.WALL;
  if(c.x<w||c.x>W-w){c.a=Math.PI-c.a;c.x=Math.max(w,Math.min(W-w,c.x))}
  if(c.y<w||c.y>H-w){c.a=-c.a;c.y=Math.max(w,Math.min(H-w,c.y))}
  spend(c,(CFG.DRAIN_BASE*Math.pow(CFG.DRAIN_META,c.sk.meta)+CFG.DRAIN_MOTIL*c.sk.motil+CFG.PRED_UPKEEP*c.sk.pred)*dt,'upkeep');
}

// eat: take the best-tier pellet(s) in reach.
function eat(c,P){
  const reach=P.r+CFG.REACH_BASE+c.sk.tool*CFG.REACH_TOOL;
  // What a pellet is worth depends on who is eating it: plants feed grazers and omnivores,
  // carrion feeds omnivores and secondaries. A hunter that has nothing to bite is not
  // secretly living off grass.
  // Preference with teeth: eat the best food this cell can actually reach and leave the
  // rest for later. The tier comes from PREF above, so every class with a menu behaves the
  // same way — an omnivore leaves a corpse for the plant beside it, a secondary leaves a
  // plant for the corpse beside it, an apex ignores both and hunts.
  const R2=reach*reach;let et=9;
  for(const f of food)if(!(f.t>0)&&CAN_EAT_FOOD(c,f)&&(f.x-c.x)**2+(f.y-c.y)**2<R2){const t=tierOf(c,f);if(t<et)et=t}
  for(let i=food.length-1;i>=0;i--){const f=food[i];if(f.t>0||!CAN_EAT_FOOD(c,f))continue;if(tierOf(c,f)!==et)continue;if((f.x-c.x)**2+(f.y-c.y)**2<reach*reach){food.splice(i,1);
    let val;
    if(isCarrion(f)){val=f.v*(FEAT.carrionGain?CARRION_GAIN[diet(c)]||1:1);gain(c,val,'carrion');wldIn('carrionDigest',val-f.v);if(val>f.v)c.fl=Math.max(c.fl,.6)}
    else if(FEAT.plantGrowth){
      // A plant is worth the energy it has stored, capped by what this eater can extract; the
      // part it cannot use is destroyed (plantLoss), so the meal never mints more than the plant held.
      const pe=plantE(f),want=Math.max(CFG.PLANT_MIN,PRM.plant+c.sk.meta*CFG.PLANT_META-CFG.PLANT_PRED*c.sk.pred);
      val=Math.min(pe,want)*(FEAT.plantYield?PLANT_YIELD[diet(c)]:1);
      if(pe-val>0)wldOut('plantLoss',pe-val);
      gain(c,val,'plant');
    } else {val=Math.max(CFG.PLANT_MIN,PRM.plant+c.sk.meta*CFG.PLANT_META-CFG.PLANT_PRED*c.sk.pred)*(FEAT.plantYield?PLANT_YIELD[diet(c)]:1);gain(c,val,'plant')}}}
}

// pressure: toxin damage, then every meter that fills from the cell's situation.
// Learning is archetype-weighted: a herbivore builds Defence and Metabolism, a
// hunter builds Reasoning and Motility, an omnivore sits between the two ends.
// profw() is 0 where the archetype has no capacity, so a grazer never picks up
// Predation no matter how hungry it gets.
function pressure(c,P,dt,plantsN){
  for(const z of tox)if((z.x-c.x)**2+(z.y-c.y)**2<z.r*z.r){spend(c,CFG.TOX_DMG*Math.pow(CFG.TOX_DEF,c.sk.def)*dt,'toxin');c.pr.def+=dt*CFG.R_TOX_DEF*profw(c,'def');c.pr.motil+=dt*CFG.R_TOX_MOTIL*profw(c,'motil')}
  if(P.hungry){
    c.pr.motil+=dt*CFG.R_MOTIL*profw(c,'motil');c.pr.sense+=dt*CFG.R_SENSE*profw(c,'sense');
    if(plantsN>CFG.PLANTS_GRAZE)c.pr.meta+=dt*CFG.R_META*(1-c.bias)*profw(c,'meta');        // plants about: grazing is worth learning
    // Hunting is only worth learning where it is nearly usable: a cell two levels
    // away from digesting meat would pay upkeep for a capability it cannot express.
    // The dscore>-2.5 term used to sit here and was the reason no colony ever grew a
    // predator: metabolism is learned first (plants are everywhere), which drags dscore to
    // -2 or lower before any non-kin prey exists to trigger this pressure, so the gate closed
    // in the same window that made hunting possible. profw() already returns 0 for a herbivore
    // archetype, which is the real "cannot digest meat" test.
    if(P.preyNear&&(plantsN<CFG.PLANTS_THIN||c.e<CFG.STARVING_E))c.pr.pred+=dt*CFG.R_PRED*(1+c.bias)*profw(c,'pred');
  }
  // Something that can eat me is nearby: armour up, at the rate this archetype can.
  if(P.threat<1e9)c.pr.def+=dt*CFG.R_DEF_THREAT*profw(c,'def');
  if(P.kin>=CFG.COOP_KIN)c.pr.coop+=dt*CFG.R_COOP*profw(c,'coop');
  if(c.sk.sense&&c.e>CFG.REASON_E)c.pr.reason+=dt*CFG.R_REASON*profw(c,'reason');
  if(c.sk.reason&&plantsN<CFG.TOOL_PLANTS)c.pr.tool+=dt*CFG.R_TOOL*(1-c.bias)*profw(c,'tool');
}

// learnDivide: at most one capability is learned (which divides); otherwise divide on surplus energy.
function learnDivide(c,dt){
  for(const s of CAPS)if(can(c,s)&&c.pr[s]>learnNeed(c,s)){learn(c,s);break}
  if(c.e>CFG.DIV_E)divide(c,true);
  if(c.fl>0)c.fl-=dt*CFG.FLASH_DECAY;
}

// parasites: not cells. They hunt the nearest cell, latch, drain, split, and re-target when the host dies.
function parasites(dt){
  if(!FEAT.parasites)return;
  for(const p of pars.slice()){
    spend(p,CFG.PAR_SELF*dt,'parasite');wldOut('parasiteUpkeep',CFG.PAR_SELF*dt);
    if(!p.host||!cells.includes(p.host)){
      let bd=CFG.PAR_RANGE*CFG.PAR_RANGE,h=null;
      for(const c of cells){const d=(c.x-p.x)**2+(c.y-p.y)**2;if(d<bd){bd=d;h=c}}
      p.host=h;
    }
    const h=p.host;
    if(h){
      const d=Math.hypot(h.x-p.x,h.y-p.y);
      if(d>rad(h)+CFG.PAR_LATCH){p.a=Math.atan2(h.y-p.y,h.x-p.x);p.x+=Math.cos(p.a)*CFG.PAR_SPEED*dt;p.y+=Math.sin(p.a)*CFG.PAR_SPEED*dt}
      else{
        const dr=CFG.PAR_HOST*Math.pow(CFG.PAR_DEF,h.sk.def)*dt;
        spend(h,dr,'parasite');gain(p,dr*CFG.PAR_EFF,'parasite');wldOut('parasiteLoss',dr*(1-CFG.PAR_EFF));wldXfer('parasiteDrain',dr);h.pr.def+=dt*CFG.R_PAR_DEF*profw(h,'def');
        if(p.e>CFG.PAR_SPLIT_E&&pars.length<CFG.PARCAP&&cells.length>1){const half=p.e/2;spend(p,half,'parasite');pars.push(mkPar(p.x+R(-CFG.PAR_OFFSET,CFG.PAR_OFFSET),p.y+R(-CFG.PAR_OFFSET,CFG.PAR_OFFSET)));wldIn('parasiteSplit',CFG.PAR_E0-half)}
      }
    }
  }
  for(const p of pars)if(p.e<=0&&p.e<0)wldIn('deathDebt',-p.e);   // a dead parasite's negative energy is cancelled too
  pars=pars.filter(p=>p.e>0);
}

// reap: remove the dead. Any death leaves carrion — starvation, toxin, a parasite, a predator's bite.
// One pellet per corpse at the place it fell, so scavengers can live off the world's mortality rather
// than only off clean kills.
function reap(){
  for(const c of cells)if(c.e<=0)spend(c,Math.max(0,c.e),'death');   // energy still held when reaped
  for(const c of cells)if(c.e<0)wldIn('deathDebt',-c.e);   // negative energy cancelled with the corpse
  if(FEAT.deathCarrion)for(const c of cells)if(c.e<=0&&food.filter(isCarrion).length<PRM.carcap){wldIn('carrionSpawn',PRM.carrion);food.push({x:c.x,y:c.y,v:PRM.carrion,t:CFG.SETTLE})}
  cells=cells.filter(c=>c.e>0);
}
// record: one lineage-history sample per simulated second.
function record(dt){histT+=dt;while(histT>=CFG.HIST_DT){histT-=CFG.HIST_DT;sample()}}

function step(dt){
  stepping=true;
  try{
  econTick(dt);
  const plantsN=environment(dt);
  for(const c of cells.slice()){
    if(c.e<=0)continue;   // killed earlier this frame (e.g. by a predator's bite): it must not take a turn
    ratchet(c);           // the one place the diet ratchet writes: once per cell per step
    c.e0=c.e;c._in=0;c._out=0;   // frame ledger opens
    const P=perceive(c,dt);
    strike(c,P,dt);
    steer(c,P,dt);
    move(c,P,dt);
    eat(c,P);
    pressure(c,P,dt,plantsN);
    learnDivide(c,dt);
  }
  parasites(dt);
  reap();
  record(dt);
  }finally{stepping=false}
}
function tri(x,y,a,s){g.beginPath();g.moveTo(x+Math.cos(a)*s*1.6,y+Math.sin(a)*s*1.6);g.lineTo(x+Math.cos(a+2.4)*s,y+Math.sin(a+2.4)*s);g.lineTo(x+Math.cos(a-2.4)*s,y+Math.sin(a-2.4)*s);g.fill()}
// Class silhouette: shape is the at-a-glance class read, so colour stays the lineage.
// Circle = herbivore, wedge = omnivore, diamond = secondary, star = apex. Radii are scaled
// so each silhouette covers roughly the same area as the old circle, which keeps a cell's
// visual weight tied to its capabilities rather than to its class.
function bodyPath(x,y,a,r,cls){
  g.beginPath();
  if(cls==='omnivore'){
    for(let i=0;i<3;i++){const b=a+i*2.094,p=x+Math.cos(b)*r*1.5,q=y+Math.sin(b)*r*1.5;i?g.lineTo(p,q):g.moveTo(p,q)}
    g.closePath();
  }else if(cls==='secondary'){
    for(let i=0;i<4;i++){const b=a+i*Math.PI/2,p=x+Math.cos(b)*r*1.2,q=y+Math.sin(b)*r*1.2;i?g.lineTo(p,q):g.moveTo(p,q)}
    g.closePath();
  }else if(cls==='apex'){
    for(let i=0;i<10;i++){const b=a+i*Math.PI/5,rr=r*(i%2?.6:1.45),p=x+Math.cos(b)*rr,q=y+Math.sin(b)*rr;i?g.lineTo(p,q):g.moveTo(p,q)}
    g.closePath();
  }else g.arc(x,y,r,0,6.28);
}
function draw(){
  g.clearRect(0,0,W,H);
  for(const z of tox){g.fillStyle='rgba(190,60,150,'+Math.min(.35,z.life/30)+')';g.beginPath();g.arc(z.x,z.y,z.r,0,6.28);g.fill()}
  for(const f of food){if(isCarrion(f)){g.fillStyle='#b4585f';g.beginPath();g.arc(f.x,f.y,3.2,0,6.28);g.fill()}
    else if(FEAT.plantGrowth){const k=Math.max(0,Math.min(1,plantE(f)/PRM.plant));g.fillStyle='rgba(232,211,106,'+(0.45+0.55*k).toFixed(2)+')';g.beginPath();g.arc(f.x,f.y,1.3+1.9*Math.sqrt(k),0,6.28);g.fill()}
    else{g.fillStyle='#e8d36a';g.beginPath();g.arc(f.x,f.y,2.6,0,6.28);g.fill()}}
  g.strokeStyle='rgba(255,180,220,.5)';g.lineWidth=1.5;
  for(const a of cells)if(a.sk.coop)for(const b of cells)if(b!==a&&b.sk.coop&&(a.x-b.x)**2+(a.y-b.y)**2<2025){g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()}
  for(const c of cells){
    const r=rad(c),hue=lins[c.lin].hue,k=c.sk,cls=c.cls,inner=cls==='apex'?.55:.8;
    if(c.fl>0){g.fillStyle='rgba(255,255,255,'+c.fl*.5+')';g.beginPath();g.arc(c.x,c.y,r+10*(1-c.fl)+4,0,6.28);g.fill()}
    g.strokeStyle='rgba(190,255,220,.85)';g.lineWidth=1.4;for(let i=0;i<k.motil;i++){const b=c.a+Math.PI+(i-(k.motil-1)/2)*.6,w=Math.sin(performance.now()/160+i*2)*4,L=6+k.motil*3,px=-Math.sin(b),py=Math.cos(b);g.beginPath();g.moveTo(c.x+Math.cos(b)*r,c.y+Math.sin(b)*r);g.quadraticCurveTo(c.x+Math.cos(b)*(r+L/2)+px*w,c.y+Math.sin(b)*(r+L/2)+py*w,c.x+Math.cos(b)*(r+L)-px*w,c.y+Math.sin(b)*(r+L)-py*w);g.stroke()}
    if(k.tool){g.strokeStyle='#ffa94d';g.lineWidth=2;g.beginPath();g.moveTo(c.x,c.y);g.lineTo(c.x+Math.cos(c.a+.7)*(r+2+k.tool*5),c.y+Math.sin(c.a+.7)*(r+2+k.tool*5));g.stroke()}
    g.fillStyle='hsla('+hue+',55%,'+(30+Math.min(c.e,100)*.2)+'%,.92)';
    bodyPath(c.x,c.y,c.a,r,cls);g.fill();
    if(k.def){g.strokeStyle='#cfe8ff';g.lineWidth=k.def*1.2;bodyPath(c.x,c.y,c.a,r+k.def*.6,cls);g.stroke()}
    for(let i=0;i<k.meta;i++){g.strokeStyle='rgba(255,220,120,.7)';g.lineWidth=1;g.beginPath();g.arc(c.x,c.y,Math.min(3+i*1.8,r*inner),0,6.28);g.stroke()}
    g.fillStyle=k.reason?'#c4b0ff':'rgba(255,255,255,.25)';g.beginPath();g.arc(c.x,c.y,2+k.reason*1.2,0,6.28);g.fill();
    g.fillStyle='#fff';for(let i=0;i<k.sense;i++){const a=c.a+(i-(k.sense-1)/2)*.55,er=cls==='apex'?r*.5:r-2;g.beginPath();g.arc(c.x+Math.cos(a)*er,c.y+Math.sin(a)*er,1.8,0,6.28);g.fill()}
    g.fillStyle='#ff6b5e';for(let i=0;i<k.pred;i++)tri(c.x+Math.cos(c.a+(i-(k.pred-1)/2)*.8)*(r+2),c.y+Math.sin(c.a+(i-(k.pred-1)/2)*.8)*(r+2),c.a+(i-(k.pred-1)/2)*.8,3.2);
  }
  for(const p of pars){
    if(p.host&&cells.includes(p.host)){g.strokeStyle='rgba(226,110,220,.45)';g.lineWidth=1.2;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.host.x,p.host.y);g.stroke()}
    g.fillStyle='#b026d3';g.beginPath();g.arc(p.x,p.y,4.4,0,6.28);g.fill();
    g.strokeStyle='rgba(255,205,255,.85)';g.lineWidth=1.2;
    for(let i=0;i<3;i++){const b=p.a+i*2.094;g.beginPath();g.moveTo(p.x+Math.cos(b)*4,p.y+Math.sin(b)*4);g.lineTo(p.x+Math.cos(b)*9.5,p.y+Math.sin(b)*9.5);g.stroke()}
  }
}
function drawSel(){if(sel&&cells.includes(sel)){g.strokeStyle='#fff';g.setLineDash([4,4]);g.lineWidth=1.5;bodyPath(sel.x,sel.y,sel.a,rad(sel)+9,sel.cls);g.stroke();g.setLineDash([])}}
// Why a capability row has no meter. A class whose capacity weight is 0 can never learn it, so
// naming a missing prerequisite would promise something that cannot happen: say "none" instead.
function reqText(c,s){
  const cls=diet(c);
  if(profw(c,s)<=0)return 'none ('+CLSN[cls]+' cannot learn this)';
  const miss=(REQ[s]||[]).filter(r=>!c.sk[r]).map(r=>NM[r].toLowerCase());
  return miss.length?'needs '+miss.join(' and '):'none';
}
function renderInsp(){
  const el=document.getElementById('insp'),bx=document.getElementById('insb');
  if(!sel){
    // Inspect mode keeps a panel on screen even before a cell is chosen, so the reader never
    // wonders where the data went; the panel is otherwise absent (not an empty box).
    if(tool==='inspect'){bx.innerHTML='<p>Inspect: tap a cell in the field to read its genome, class, diet and speed.</p>';el.style.display='block'}
    else{el.style.display='none'}
    return
  }
  const alive=cells.includes(sel);
  let h='<p>'+(alive?'Generation '+sel.gn+', lineage '+lins[sel.lin].label+', energy '+Math.round(sel.e)+', levels '+lv(sel)+'/'+CFG.BUDGET:'This cell has died')+'</p>';
  const cls=diet(sel);
  h+='<p>Class: <b>'+CLSG[cls]+' '+(CLSN[cls]||cls)+'</b> <i>(lean '+sel.bias.toFixed(2)+')</i></p>';
  const menu=[];
  if(eatsPlant(sel))menu.push(PLANT_YIELD[cls]<1?'plants (half value)':'plants');
  if(eatsCarrion(sel))menu.push('carrion');
  for(const k of EATS[cls])menu.push(k==='secondary'?'secondary carnivores':k==='apex'?'apex carnivores':k+'s');
  h+='<p>Eats: '+menu.join(', ')+
     (cls==='herbivore'?' <i>(no Predation: plants only — this lineage cannot gain it)</i>':
      sel.sk.pred?'':' <i>(nothing by force until it has a weapon)</i>')+
     (EATS[cls].includes(cls)&&sel.sk.pred?' <i>(its own class, other lineages only)</i>':'')+'</p>';
  h+='<p>Speed: <b>'+(sel.spd?sel.spd.toFixed(0):'—')+' px/s</b> <i>(body '+(sel.spBase?sel.spBase.toFixed(0):'—')+
     (sel.why&&sel.why.length?', '+sel.why.join(', '):'')+')</i></p>';
  for(const s of CAPS){
    const l=sel.sk[s];let x;
    if(l>=CFG.MAX)x='<span>max level</span>';
    else if(lv(sel)>=CFG.BUDGET)x='<span>no level budget left</span>';
    else if(can(sel,s)){const p=Math.min(100,sel.pr[s]/learnNeed(sel,s)*100);x='<u><i style="width:'+p+'%"></i></u>'}
    else x='<span>'+reqText(sel,s)+'</span>';
    h+='<div class="r"><span style="color:'+COL[s]+'">'+NM[s]+'</span><span>'+'●'.repeat(l)+'○'.repeat(CFG.MAX-l)+'</span>'+x+'</div>';
  }
  bx.innerHTML=h;el.style.display='block';
}
function renderTree(){
  let s='<svg viewBox="0 0 330 275"><g stroke="currentColor" opacity=".35" stroke-width="1.5">';
  for(const k in REQ)for(const r of REQ[k])s+='<line x1="'+POS[r][0]+'" y1="'+POS[r][1]+'" x2="'+POS[k][0]+'" y2="'+POS[k][1]+'"/>';
  s+='</g>';
  for(const k of CAPS){
    const n=cells.filter(c=>c.sk[k]>0).length,mx=Math.max(0,...cells.map(c=>c.sk[k])),[x,y]=POS[k];
    s+='<circle cx="'+x+'" cy="'+y+'" r="20" fill="'+COL[k]+'" opacity="'+(n?1:.22)+'"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" font-size="14" fill="#12302b">'+(n?mx:'')+'</text>';
    s+='<text x="'+x+'" y="'+(y+36)+'" text-anchor="middle" font-size="11" fill="currentColor">'+NM[k]+'</text><text x="'+x+'" y="'+(y+49)+'" text-anchor="middle" font-size="10" fill="currentColor" opacity=".65">'+n+' cell'+(n==1?'':'s')+'</text>';
  }
  document.getElementById('tree').innerHTML='<p>Capability tree. Lines show what unlocks what; the number is the colony\'s highest level. Each cell may hold '+CFG.BUDGET+' levels across all capabilities. Tap to close.</p>'+s+'</svg>';
}
let last=performance.now();
function loop(n){const dt=Math.min(.05,(n-last)/1000);last=n;const s=dt*speed,k=Math.max(1,Math.ceil(s/.05));for(let i=0;i<k;i++)step(s/k);draw();drawSel();ui();requestAnimationFrame(loop)}
// Stacked-area chart of how many living cells each lineage holds, one column per sampled
// second. Order is lineage-index (creation order) so a band never jumps across another.
function drawChart(){
  const cvs=document.getElementById('lgc');if(!cvs)return;
  const r=cvs.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
  if(w<8||h<8)return;
  if(cvs.width!==Math.round(w*dpr)||cvs.height!==Math.round(h*dpr)){cvs.width=Math.round(w*dpr);cvs.height=Math.round(h*dpr)}
  const x=cvs.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  x.fillStyle='rgba(0,0,0,.12)';x.fillRect(0,0,w,h);
  if(hist.length<2)return;
  const n=hist.length,dx=w/(n-1),maxT=Math.max(1,...hist.map(s=>s.total));
  const ids=new Set();for(const s of hist)for(const k in s.m)ids.add(+k);
  const base=new Float32Array(n);
  for(const id of [...ids].sort((a,b)=>a-b)){
    const L=lins[id];if(!L)continue;
    x.beginPath();
    for(let i=0;i<n;i++){const y=h-1-(base[i]/maxT)*(h-3);i?x.lineTo(i*dx,y):x.moveTo(0,y)}
    for(let i=n-1;i>=0;i--){const v=hist[i].m[id]||0;x.lineTo(i*dx,h-1-((base[i]+v)/maxT)*(h-3))}
    x.closePath();x.fillStyle='hsla('+L.hue+',62%,55%,.8)';x.fill();
    for(let i=0;i<n;i++)base[i]+=hist[i].m[id]||0;
  }
}
function ui(){fr++;if(fr%10===0){renderInsp();if(treeOpen)renderTree();drawChart()}
  const t=zero();cells.forEach(c=>CAPS.forEach(s=>t[s]+=c.sk[s]));
  const L=new Set(cells.map(c=>c.lin)).size;
  const mix=['apex','secondary','omnivore','herbivore'].map(k=>[k,cells.filter(c=>diet(c)===k).length]).filter(([,n])=>n);
  const plants=food.filter(f=>!isCarrion(f)).length,car=food.filter(isCarrion).length;
  document.getElementById('stats').textContent=(cells.length?cells.length+' cells, generation '+gen+', '+L+' lineage'+(L>1?'s':''):'Colony extinct')
    +(cells.length?' · '+mix.map(([k,n])=>n+' '+CLSG[k]).join(' / '):'');
  document.getElementById('info').innerHTML=(cells.length?'<b>'+cells.length+'</b> cells · gen <b>'+gen+'</b> · <b>'+L+'</b> lineage'+(L>1?'s':'')+' · '+mix.map(([k,n])=>'<b>'+n+'</b> '+CLSG[k]).join(' / '):'<b>Colony extinct</b>')
    +' · <b>'+plants+'</b> plants'+(car?' · <b>'+car+'</b> carrion':'')+(pars.length?' · <b>'+pars.length+'</b> parasite'+(pars.length>1?'s':''):'')
    +' · seeding <b>'+PRM.seed+'</b>/min'+(FEAT.dayNight?' · '+(isDay()?'☀ day':'☾ dark'):'');
  const live={};mix.forEach(([k])=>live[k]=1);
  document.getElementById('econTxt').textContent=Object.keys(CLSN).map(k=>{const v=econRate(k);
    return CLSG[k]+' '+(live[k]?(v<0?'−':'+')+Math.abs(v).toFixed(1):'—')}).join('  ')+'  E/s 30s';
  const alive=new Map();cells.forEach(c=>alive.set(c.lin,(alive.get(c.lin)||0)+1));
  document.getElementById('lgd').innerHTML=[...alive.keys()].sort((a,b)=>a-b).map(id=>{const l=lins[id];return '<span><i style="background:hsl('+l.hue+',62%,55%)"></i>'+l.label+' '+alive.get(id)+'</span>'}).join('');
  document.getElementById('skills').textContent=cells.length?'Capabilities: '+CAPS.map(s=>NM[s].toLowerCase()+' '+t[s]).join(', '):'Press Restart to begin again.';
}
cv.addEventListener('pointerdown',e=>{
  // one pointer, one action: ignore a second finger and any mouse button but the primary
  if(e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;
  const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  if(tool==='inspect'){let b=null,bd=CFG.PICK_R*CFG.PICK_R;for(const c of cells){const d=(c.x-x)**2+(c.y-y)**2;if(d<bd){bd=d;b=c}}
    // tapping empty space keeps the current selection: a stray tap should not wipe the readout
    if(b){sel=b}else{toast('tap a cell to inspect it')}
    renderInsp();return}
  if(tool==='food'){const room=CFG.FOODCAP-food.filter(f=>!isCarrion(f)).length;   // clamp at the cap: 59 plants + 6 used to make 65
    if(room<=0)toast('plenty of food already');else for(let i=0;i<Math.min(CFG.FOOD_TAP,room);i++)food.push(newPlant(x+R(-CFG.FOOD_SCATTER,CFG.FOOD_SCATTER),y+R(-CFG.FOOD_SCATTER,CFG.FOOD_SCATTER),true))}
  else if(tool==='toxin')tox.push({x,y,r:CFG.TOX_R,life:CFG.TOX_LIFE});
  else if(tool==='par'){if(pars.length>=CFG.PARCAP)toast('parasite limit reached');else{pars.push(mkPar(x,y));wldIn('spawn',CFG.PAR_E0)}}
  else if(SPAWN[tool])spawnCell(SPAWN[tool],x,y);
});
function setToolBtn(t){document.querySelectorAll('#bar button[data-t]').forEach(x=>{x.classList.toggle('on',x.dataset.t===t);x.setAttribute('aria-pressed',x.dataset.t===t)});tool=t}
document.querySelectorAll('#bar button[data-t]').forEach(b=>b.onclick=()=>{
  // pressing the armed tool again puts it down: Inspect closes its panel, nothing else changes
  if(b.dataset.t==='inspect'&&tool==='inspect'){closeInsp();return}
  setToolBtn(b.dataset.t);renderInsp();
});
function closeInsp(){sel=null;if(tool==='inspect'){tool='food';setToolBtn('food')}renderInsp()}
document.getElementById('insx').onclick=closeInsp;
document.getElementById('dr').onclick=e=>{drought=!drought;e.target.classList.toggle('on',drought)};
const tr=document.getElementById('tree');
function setTree(v){treeOpen=v;tr.style.display=v?'block':'none';document.getElementById('tr').classList.toggle('on',v);if(v)renderTree()}
document.getElementById('tr').onclick=()=>setTree(!treeOpen);
tr.onclick=()=>setTree(false);
document.getElementById('rs').onclick=()=>{init();closeInsp()};
// --- Parameter table (batch 5) --------------------------------------------------------------
// PARAMS: input id -> {path in CFG/state, min, max, integer}
// One table replaces the per-box bindings: each entry owns its clamp, so readParams() and
// writeParams() are the only code that touches the boxes. `path` names a key of P, which is the
// live parameter state the simulation reads. pSpeed is a run control, not a parameter, and is
// bound separately below.
const PARAMS={
  pSeed:{path:'seed',min:0,max:300,integer:true},
  pCarrion:{path:'carrion',min:1,max:99,integer:true},
  pCarcap:{path:'carcap',min:0,max:80,integer:true},
  pIfood:{path:'ifood',min:0,max:80,integer:true},
  pPlant:{path:'plant',min:6,max:60,integer:true},
  pPreyHerb:{path:'preyHerb',min:0,max:60,integer:true},
  pPreyOmni:{path:'preyOmni',min:0,max:60,integer:true},
  pPreySec:{path:'preySec',min:0,max:60,integer:true},
  pPreyApex:{path:'preyApex',min:0,max:60,integer:true},
};
function clampParam(spec,v){
  if(!isFinite(v))v=spec.min;
  v=Math.max(spec.min,Math.min(spec.max,v));
  return spec.integer?Math.round(v):v;
}
// Read one box (or, with no id, all of them): a non-numeric or blank field writes nothing and,
// on a final event, is restored to the last valid value — never NaN, never zero.
function readParams(final,id){
  for(const k in PARAMS){
    if(id&&k!==id)continue;
    const spec=PARAMS[k],box=document.getElementById(k);
    if(!box)continue;
    const raw=parseFloat(box.value);
    if(!isFinite(raw)){if(final)box.value=PRM[spec.path];continue}
    PRM[spec.path]=clampParam(spec,raw);
    if(final)box.value=PRM[spec.path];
  }
}
function writeParams(){
  for(const k in PARAMS){const box=document.getElementById(k);if(box)box.value=PRM[PARAMS[k].path]}
}
// Start food still takes effect on Restart: PRM.ifood is START.food, which init() reads.
function bindParams(){
  for(const k in PARAMS){
    const box=document.getElementById(k);if(!box)continue;
    box.addEventListener('input',()=>readParams(false,k));
    box.addEventListener('change',()=>readParams(true,k));
    box.addEventListener('blur',()=>readParams(true,k));
  }
  writeParams();
}
// Speed is a run control bound directly, with the element's own clamp (0.1–3x).
function bindParam(id,p){
  const el=document.getElementById(id);
  const apply=final=>{
    let v=parseFloat(el.value);
    if(!isFinite(v)){if(final)el.value=p.get();return}
    const lo=isFinite(+el.min)?+el.min:-Infinity,hi=isFinite(+el.max)?+el.max:Infinity;
    v=Math.max(lo,Math.min(hi,v));
    p.set(v);
    if(final)el.value=p.get();
  };
  el.value=p.get();
  el.addEventListener('input',()=>apply(false));
  el.addEventListener('change',()=>apply(true));
  el.addEventListener('blur',()=>apply(true));
}
bindParam('pSpeed',{get:()=>speed,set:v=>{speed=v}});
bindParams();

// --- Profiles (batch 5) ----------------------------------------------------------------------
// A profile is a plain in-memory object and nothing else:
//   {v:1, slot:1..4, seed:null|int, params:{...nine P keys...}, start:{n,spread,food}}
// Four slots live in one array for the lifetime of the page. There is no localStorage, so a
// profile does not survive a reload; Save writes the slot in memory and Load reads it back.
const PROF_SLOTS=4;
const PROF_KEYS=['seed','carrion','carcap','ifood','plant','preyHerb','preyOmni','preySec','preyApex'];
const profiles=[null,null,null,null];
// Defaults for a profile field that is missing: CFG where CFG owns the number, START for the
// founding composition.
const SDEF={n:START_DEF.n,spread:START_DEF.spread,food:START_DEF.food};
function captureProfile(slot){
  const params={};for(const k of PROF_KEYS)params[k]=PRM[k];
  return {v:1,slot:Math.max(1,Math.min(PROF_SLOTS,slot|0||1)),seed:getSeed(),params,
    start:{n:START.n,spread:START.spread,food:START.food}};
}
// One validation funnel. Unknown keys are dropped, a missing or unusable key takes the default,
// and every number is clamped exactly as its box clamps it. Key order is fixed, which is what
// makes profileJSON/profileFromJSON round-trip byte-identically.
function canonProfile(o){
  o=(o&&typeof o==='object')?o:{};
  const src=(o.params&&typeof o.params==='object')?o.params:{};
  const st=(o.start&&typeof o.start==='object')?o.start:{};
  const params={};
  for(const k of PROF_KEYS){
    let spec=null;for(const id in PARAMS)if(PARAMS[id].path===k)spec=PARAMS[id];
    const v=src[k];
    const raw=(v===undefined||v===null||v===''||!isFinite(+v))?SDEF_PARAM[k]:+v;
    params[k]=spec?clampParam(spec,raw):raw;
  }
  const nRaw=(st.n===undefined||st.n===null||!isFinite(+st.n))?SDEF.n:+st.n;
  const spRaw=(st.spread===undefined||st.spread===null||!isFinite(+st.spread))?SDEF.spread:+st.spread;
  const fdRaw=(st.food===undefined||st.food===null||!isFinite(+st.food))?SDEF.food:+st.food;
  return {v:1,slot:Math.max(1,Math.min(PROF_SLOTS,o.slot|0||1)),
    seed:(o.seed===null||o.seed===undefined)?null:(Math.trunc(+o.seed)||0),
    params,
    start:{n:Math.max(1,Math.min(16,Math.round(nRaw))),
      spread:Math.max(0,Math.min(1,spRaw)),
      food:clampParam(PARAMS.pIfood,fdRaw)}};
}
const SDEF_PARAM={seed:CFG.SEED_PER_MIN,carrion:CFG.CARRION,carcap:CFG.CARCAP,ifood:SDEF.food,
  plant:CFG.PLANT_BASE,preyHerb:CFG.PREY_VALUE.herbivore,preyOmni:CFG.PREY_VALUE.omnivore,
  preySec:CFG.PREY_VALUE.secondary,preyApex:CFG.PREY_VALUE.apex};
function profileJSON(p){return JSON.stringify(canonProfile(p))}
function profileFromJSON(o){
  try{if(!o||typeof o!=='object'||o.v!==1)return null}catch(e){return null}
  return canonProfile(o);
}
// Apply: write the parameters and the founding composition, set (or clear) the fixed seed, drop
// every piece of state the previous world could leave behind, then init(). init() itself resets
// cells, food (plants and carrion), toxin, parasites, lineages, selection, generation, the
// lineage-cache, the history and the econ counters; drought and the tree overlay are cleared here
// because init() deliberately leaves them alone on a plain Restart.
function applyProfile(p){
  if(!p||typeof p!=='object'||p.v!==1)return false;
  const q=canonProfile(p);
  for(const k of PROF_KEYS)PRM[k]=q.params[k];
  PRM.ifood=q.start.food;              // start.food is authoritative for the founding count
  START.n=q.start.n;START.spread=q.start.spread;
  if(q.seed===null)seedFixed=false;else setSeed(q.seed);
  drought=false;
  const drb=document.getElementById('dr');if(drb)drb.classList.toggle('on',false);
  if(treeOpen)setTree(false);
  init();writeParams();
  return true;
}
// The slot row: the selected slot is the only identity — no prompt, no text field.
const pslot=document.getElementById('pslot');
function slotIndex(){return Math.max(0,Math.min(PROF_SLOTS-1,(pslot&&pslot.selectedIndex)|0))}
document.getElementById('psave').onclick=()=>{
  const i=slotIndex();profiles[i]=captureProfile(i+1);toast('Saved Slot '+(i+1))};
document.getElementById('pload').onclick=()=>{
  const i=slotIndex();
  if(!profiles[i]){toast('Slot '+(i+1)+' is empty');return}
  applyProfile(profiles[i]);toast('Loaded Slot '+(i+1))};
init();requestAnimationFrame(loop);
