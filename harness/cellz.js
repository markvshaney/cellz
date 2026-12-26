
const cv=document.getElementById('c');let g=cv.getContext('2d');
// Offscreen layer for the daytime foreground lift: the whole foreground is drawn once into it
// and composited back with a single filtered drawImage, instead of filtering every draw call.
let _fgC=null;
function fgLayer(){
  try{
    if(!_fgC){_fgC=document.createElement('canvas');_fgC._x=_fgC.getContext('2d');if(!_fgC._x)return null}
    const pw=Math.round(W*dpr),ph=Math.round(H*dpr);
    if(_fgC.width!==pw||_fgC.height!==ph){_fgC.width=pw;_fgC.height=ph}
    _fgC._x.setTransform(dpr,0,0,dpr,0,0);
    return _fgC;
  }catch(e){return null}
}
let W,H,dpr=Math.min(devicePixelRatio||1,2);
function rs(){const r=cv.getBoundingClientRect();W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',rs);
// the field re-measures when its own box changes, not only when the window does: a stale
// backing store would rescale the whole world on the fly
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>rs()).observe(document.getElementById('wrap'));
rs();
// The field is a torus: no walls. An offset between two points takes the short way round the
// seam, and a cell that leaves one side comes back on the opposite one.
function wdx(d,L){if(!(L>0))return d;d%=L;if(d>L/2)d-=L;else if(d<-L/2)d+=L;return d}
function wrapD2(ax,ay,bx,by){const dx=wdx(ax-bx,W),dy=wdx(ay-by,H);return dx*dx+dy*dy}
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
  // liquid solution: 20 molecule species on a 24x18 concentration grid. MOL_EDEN is the
  // chemical energy one grid cell holds at concentration 1, scaled by each species Efac.
  MOL_GW:24, MOL_GH:18, MOL_EDEN:6, MOL_DIFF:.14, MOL_RATE:1.15, MOL_WASTE:.09, MOL_EXCAP:1.5,
  // plant genes: four nutrient-processing loci (0..PLANT_GENE_MAX copies). Plants absorb raw
  // molecules from their grid cell and their enzymes turn them into stored compounds; the
  // compounds speed photosynthesis and are part of the grazer's meal. PLANT_NUT_SHARE caps the
  // compounds as a fraction of a mature plant's energy, PLANT_NUT_RATE is product concentration
  // per second at full expression, PLANT_NUT_BOOST is the photosynthesis-rate bonus at full store.
  PLANT_GENE_MAX:3, PLANT_NUT_RATE:.025, PLANT_NUT_SHARE:.5, PLANT_NUT_BOOST:.6, PLANT_NUT_MUT:.22, PLANT_GENE_SPREAD:80,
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
  TURN_GAIN:4, WANDER:4, BRAIN_DRIVE:.45, BRAIN_MUT:.22, SP_BASE:8, SP_MOTIL:7, SP_META:1.5, SP_MIN:.35, SP_MAX:1.6,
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
  genome:true,           // genes build organs; organs carry capabilities and body traits, not learning
  brain:true,            // Reasoning genes build a small neural-network brain that steers the body
  molecules:true,        // the water is a liquid solution of 20 molecule species that diffuse, react, feed and receive waste
  plantNutrients:true,   // plants absorb raw molecules and their genes turn them into compounds that feed the plant and grazers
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
let cells,food,tox,pars=[],tool='food',spawnT=0,dayT=0,toastT=0,gen,drought=false,sel=null,fr=0,treeOpen=false,speed=.5,skyAmt=0;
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
function plantE(f){return (f.e===undefined?PRM.plant:f.e)+plantCmpE(f)} // mature when a fixture supplies a bare pellet; compounds add to the store
function worldStock(){let s=0;for(const c of cells)s+=c.e;for(const p of pars)s+=p.e;for(const f of food)if(isCarrion(f))s+=f.v;else if(FEAT.plantGrowth)s+=plantE(f);if(FEAT.molecules)s+=molEnergy();return s}
function wldIn(k,a){if(a>0)WLD.mint[k]=(WLD.mint[k]||0)+a;else if(a<0)WLD.sink[k]=(WLD.sink[k]||0)-a}
function wldOut(k,a){if(a>0)WLD.sink[k]=(WLD.sink[k]||0)+a}
function wldXfer(k,a){if(a>0)WLD.xfer[k]=(WLD.xfer[k]||0)+a}
function worldReset(){if(FEAT.molecules)molRecount();WLD.stock0=worldStock();WLD.sun=0;WLD.mint={};WLD.sink={};WLD.xfer={}}
// Classify one cell energy movement by its tag; site-specific entries (carrion digest, coop,
// parasite, spawn, rot, carrion spawn, split) are recorded where their counter-party is known.
function wldCell(src,amount,dir){
  if(dir==='in'){
    if(src==='plant'){if(FEAT.plantGrowth)wldXfer('plantEat',amount);else WLD.sun+=amount}
    else if(src==='learn')wldIn('learnFloor',amount);
    else if(src==='prey')wldIn('preyPayout',amount);
    else if(src==='molecule')wldXfer('moleculeUptake',amount);
  }else{
    if(src==='upkeep')wldOut('upkeep',amount);
    else if(src==='strike')wldOut('strike',amount);
    else if(src==='bite')wldOut('bite',amount);
    else if(src==='toxin')wldOut('toxin',amount);
    else if(src==='death')wldOut('death',amount);
    else if(src==='divide')wldXfer('divide',amount);
    else if(src==='waste')wldXfer('moleculeExcrete',amount);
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


// --- Liquid solution: 20 molecule species on a concentration grid ------------------------------
// The water is a real substrate, not scenery. Twenty species live in 24x18 concentration cells
// (0..1.5), diffuse to their neighbours every step, and react under light and dark rules
// (photosynthesis, respiration, fermentation, decay, oxidation, precipitation). Cells take up
// glucose and amino acids from the cell they swim over and excrete waste back into it; plants
// draw CO2 and water as they photosynthesise and are drawn as molecule aggregates. Every joule
// of chemical energy in the grid is part of worldStock(), and every change is booked to the world
// ledger: light-driven gains as sun, chemical losses as molDecay, cell uptake and excretion as
// zero-net transfers. All arithmetic is deterministic (no RNG), so the seeded stream is untouched.
const MOL_SPECIES=[
  {k:'H2O',n:'water',c:'#6ec7ff',e:0,b:.88},
  {k:'CO2',n:'carbon dioxide',c:'#9aa7b0',e:0,b:.68},
  {k:'O2',n:'oxygen',c:'#8fe3ff',e:0,b:.55},
  {k:'N2',n:'nitrogen',c:'#b8b8ff',e:0,b:.78},
  {k:'NH3',n:'ammonia',c:'#7be0a8',e:.15,b:.12},
  {k:'NO3',n:'nitrate',c:'#8bd7c8',e:.2,b:.17},
  {k:'PO4',n:'phosphate',c:'#ffd27d',e:.2,b:.15},
  {k:'SO4',n:'sulfate',c:'#e6c86e',e:.1,b:.25},
  {k:'H2S',n:'hydrogen sulfide',c:'#d8e36b',e:.25,b:.08},
  {k:'CH4',n:'methane',c:'#c9a0ff',e:.5,b:.06},
  {k:'GLU',n:'glucose',c:'#ffe27a',e:1.0,b:.18},
  {k:'AMINO',n:'amino acids',c:'#ffb36b',e:.8,b:.12},
  {k:'LIPID',n:'lipids',c:'#f2a0c0',e:1.15,b:.06},
  {k:'NUC',n:'nucleotides',c:'#b9a7ff',e:1.0,b:.05},
  {k:'WASTE',n:'waste',c:'#9a8b7a',e:.2,b:.08},
  {k:'TOXIN',n:'toxin',c:'#ff6b8a',e:0,b:.01},
  {k:'ROS',n:'peroxide',c:'#ff9b6b',e:0,b:.02},
  {k:'SIG',n:'signal',c:'#7fffd4',e:0,b:.02},
  {k:'DET',n:'detritus',c:'#a0846b',e:.1,b:.10},
  {k:'FE',n:'iron',c:'#d9a066',e:.1,b:.05},
];
const MOL_N=MOL_SPECIES.length, MOL_GN=CFG.MOL_GW*CFG.MOL_GH;
const MOL_NAME=MOL_SPECIES.map(s=>s.n), MOL_KEY=MOL_SPECIES.map(s=>s.k);
const MOL_COL=MOL_SPECIES.map(s=>s.c), MOL_E=MOL_SPECIES.map(s=>s.e), MOL_BASE=MOL_SPECIES.map(s=>s.b);
const MI={};MOL_KEY.forEach((k,i)=>MI[k]=i);
let MOL=[],MOL_TMP=new Float64Array(MOL_GN),MOL_ETOT=0,MOL_ACC=0;
function molReset(){
  MOL=[];for(let s=0;s<MOL_N;s++){
    const a=new Float64Array(MOL_GN),b=MOL_BASE[s];
    for(let j=0;j<MOL_GN;j++){
      const v=b*(0.72+0.34*Math.sin(j*0.63+s*1.7)+0.12*Math.cos(j*1.93+s*0.51));
      a[j]=Math.max(.005,Math.min(1.3,v));
    }
    MOL.push(a);
  }
  molRecount();MOL_ACC=0;
}
molReset();
function molIndexAt(x,y){const gx=Math.max(0,Math.min(CFG.MOL_GW-1,Math.floor(x/W*CFG.MOL_GW))),gy=Math.max(0,Math.min(CFG.MOL_GH-1,Math.floor(y/H*CFG.MOL_GH)));return gy*CFG.MOL_GW+gx}
function molAt(s,i){return MOL[s][i]}
function molAdd(s,i,d){MOL[s][i]=Math.max(0,Math.min(CFG.MOL_EXCAP,MOL[s][i]+d))}
function molRecount(){let e=0;for(let s=0;s<MOL_N;s++){const f=CFG.MOL_EDEN*MOL_E[s];if(!f)continue;const a=MOL[s];for(let j=0;j<MOL_GN;j++)e+=a[j]*f}MOL_ETOT=e;return e}
function molEnergy(){return MOL_ETOT}
function molCellEnergy(s,i){return MOL[s][i]*CFG.MOL_EDEN*MOL_E[s]}
// Diffusion: Jacobi 4-neighbour average, no-flux walls. Deterministic, conserves the sum.
function molDiffuse(dt){
  const GW=CFG.MOL_GW,GH=CFG.MOL_GH,k=Math.min(.22,CFG.MOL_DIFF*dt);
  for(let s=0;s<MOL_N;s++){
    const a=MOL[s];
    for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){
      const i=y*GW+x,up=y>0?a[i-GW]:a[i],dn=y<GH-1?a[i+GW]:a[i],lf=x>0?a[i-1]:a[i],rt=x<GW-1?a[i+1]:a[i];
      MOL_TMP[i]=Math.max(0,Math.min(CFG.MOL_EXCAP,a[i]+k*(up+dn+lf+rt-4*a[i])));
    }
    for(let i=0;i<MOL_GN;i++)a[i]=MOL_TMP[i];
  }
}
// Reactions: stoich lists are [speciesIndex, coefficient]. light: 1 = daylight only, 0 = dark only,
// -1 = either. Coefficients are relative concentration units; the change in stored chemical
// energy is measured from the arrays themselves and booked as sun (gain) or molDecay (loss).
const MOL_RX=[
  {light:1,k:.012,r:[[MI.CO2,1],[MI.H2O,1]],p:[[MI.GLU,1],[MI.O2,1]]},                 // photosynthesis
  {light:1,k:.0035,r:[[MI.NO3,1],[MI.GLU,1.2]],p:[[MI.AMINO,1],[MI.O2,.2]]},            // nitrate assimilation
  {light:1,k:.0025,r:[[MI.PO4,1],[MI.GLU,1],[MI.NH3,.5]],p:[[MI.NUC,1],[MI.WASTE,.3]]}, // nucleotide synthesis
  {light:1,k:.003,r:[[MI.H2S,1],[MI.CO2,1]],p:[[MI.GLU,1],[MI.SO4,1]]},                 // sulfur photosynthesis
  {light:1,k:.0015,r:[[MI.O2,1],[MI.H2O,1]],p:[[MI.ROS,1.2]]},                          // photolysis
  {light:1,k:.002,r:[[MI.GLU,1.3]],p:[[MI.LIPID,1],[MI.O2,.2]]},                        // lipid synthesis
  {light:-1,k:.02,r:[[MI.SIG,1]],p:[]},                                                 // signal decay
  {light:-1,k:.004,r:[[MI.TOXIN,1]],p:[[MI.WASTE,.5]]},                                 // toxin hydrolysis
  {light:-1,k:.02,r:[[MI.ROS,1]],p:[[MI.O2,.5],[MI.H2O,.5]]},                           // peroxide repair
  {light:-1,k:.0015,r:[[MI.FE,1],[MI.H2S,1]],p:[[MI.SO4,.2],[MI.DET,.4]]},              // iron sulfide precipitation
  {light:0,k:.012,r:[[MI.GLU,1],[MI.O2,1]],p:[[MI.CO2,1],[MI.H2O,1]]},                  // respiration
  {light:0,k:.004,r:[[MI.GLU,1]],p:[[MI.LIPID,.35],[MI.WASTE,.5],[MI.CO2,1]]},          // fermentation
  {light:0,k:.0025,r:[[MI.AMINO,1]],p:[[MI.NH3,1],[MI.WASTE,.6],[MI.CO2,1]]},           // deamination
  {light:0,k:.0015,r:[[MI.LIPID,1]],p:[[MI.WASTE,1],[MI.CH4,.5],[MI.CO2,.5]]},          // lipid hydrolysis
  {light:0,k:.003,r:[[MI.CH4,1],[MI.O2,1]],p:[[MI.CO2,1],[MI.H2O,1]]},                  // methane oxidation
  {light:0,k:.004,r:[[MI.H2S,1],[MI.O2,1.5]],p:[[MI.SO4,1],[MI.H2O,1]]},                // sulfide oxidation
  {light:0,k:.002,r:[[MI.DET,1]],p:[[MI.WASTE,1],[MI.NH3,.3],[MI.CO2,.5]]},             // detritus decay
  {light:0,k:.0015,r:[[MI.WASTE,1],[MI.O2,1]],p:[[MI.NH3,.5],[MI.CO2,1],[MI.H2O,1]]},   // waste decay
  {light:0,k:.001,r:[[MI.CH4,1],[MI.SO4,1]],p:[[MI.H2S,1],[MI.CO2,1],[MI.H2O,1]]},      // sulfate reduction
];
function molReact(dt,light){
  for(let j=0;j<MOL_GN;j++)for(const rx of MOL_RX){
    if(rx.light===1&&!light)continue; if(rx.light===0&&light)continue;
    let amt=rx.k*dt;
    for(const [s,st] of rx.r)amt=Math.min(amt,MOL[s][j]*.5/st);
    if(amt<=1e-9)continue;
    const seen=new Set();
    for(const [s] of rx.r)seen.add(s);for(const [s] of rx.p)seen.add(s);
    let before=0,after=0;
    for(const s of seen)before+=MOL[s][j]*MOL_E[s];
    for(const [s,st] of rx.r)molAdd(s,j,-st*amt);
    for(const [s,st] of rx.p)molAdd(s,j,st*amt);
    for(const s of seen)after+=MOL[s][j]*MOL_E[s];
    const dE=(after-before)*CFG.MOL_EDEN;MOL_ETOT+=dE;
    if(dE>0)WLD.sun+=dE; else if(dE<0)wldOut('molDecay',-dE);
  }
}
function molStep(dt,light){MOL_ACC+=dt;if(MOL_ACC<.2)return;const d=MOL_ACC;MOL_ACC=0;molDiffuse(d);molReact(d,light)}
// Cells take up glucose (mostly) and amino acids from the grid cell they occupy and excrete waste
// and CO2 back. Gains and losses are measured from the grid so the world ledger closes exactly.
function molExchange(c,dt){
  if(!FEAT.molecules)return;
  const i=molIndexAt(c.x,c.y),g=MOL[MI.GLU][i],a=MOL[MI.AMINO][i],ox=MOL[MI.O2][i];
  const eG=g*MOL_E[MI.GLU],eA=a*MOL_E[MI.AMINO],tot=eG+eA;
  if(tot>1e-5){
    const oxF=ox>.05?1:.35;
    let want=CFG.MOL_RATE*(1+.12*c.sk.meta)*dt*tot*oxF;
    want=Math.min(want,tot*.3);
    const before=(MOL[MI.GLU][i]*MOL_E[MI.GLU]+MOL[MI.AMINO][i]*MOL_E[MI.AMINO])*CFG.MOL_EDEN;
    const dg=want*(eG/tot)/(MOL_E[MI.GLU]*1),da=want*(eA/tot)/(MOL_E[MI.AMINO]*1);
    molAdd(MI.GLU,i,-dg);molAdd(MI.AMINO,i,-da);
    const after=(MOL[MI.GLU][i]*MOL_E[MI.GLU]+MOL[MI.AMINO][i]*MOL_E[MI.AMINO])*CFG.MOL_EDEN;
    const de=before-after;if(de>0){MOL_ETOT-=de;gain(c,de,'molecule')}
  }
  if(c.e>1){
    const w=Math.min(c.e*.5,CFG.MOL_WASTE*(1+.1*c.sk.meta)*dt);
    const before=MOL[MI.WASTE][i]*MOL_E[MI.WASTE]*CFG.MOL_EDEN;
    molAdd(MI.WASTE,i,w/(CFG.MOL_EDEN*MOL_E[MI.WASTE]));
    molAdd(MI.CO2,i,.3*w/(CFG.MOL_EDEN*1));
    const after=MOL[MI.WASTE][i]*MOL_E[MI.WASTE]*CFG.MOL_EDEN;
    const de=after-before;if(de>0){MOL_ETOT+=de;spend(c,de,'waste')}
  }
}
// Read-only view of the solution: two soft dots per grid cell for its strongest non-water species.
// In daylight the dots are lightened toward white and shown more opaque so they do not wash
// out against the bright blue sky; at night the original colours stay.
function lightenHex(hx,w){
  const n=parseInt(hx.slice(1),16),r=n>>16&255,gc=n>>8&255,b=n&255,mg=c=>Math.round(c+(255-c)*w);
  return 'rgb('+mg(r)+','+mg(gc)+','+mg(b)+')';
}
let _molLit={};
function drawMolecules(now){
  const GW=CFG.MOL_GW,GH=CFG.MOL_GH,cw=W/GW,ch=H/GH,t=now/1000;
  const lw=Math.round(skyAmt*10)/10;
  const look=[MI.GLU,MI.AMINO,MI.LIPID,MI.NUC,MI.WASTE,MI.TOXIN,MI.CH4,MI.O2,MI.H2S,MI.DET,MI.SIG,MI.ROS,MI.FE];
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){
    const i=y*GW+x;let b1=-1,b2=-1,v1=0,v2=0;
    for(const s of look){const v=MOL[s][i]*MOL_BASE[s];if(v>v1){v2=v1;b2=b1;v1=v;b1=s}else if(v>v2){v2=v;b2=s}}
    for(const [b,v,r] of [[b1,v1,1],[b2,v2,2]]){
      if(b<0||v<.035)continue;
      const h=Math.sin((x*12.9898+y*78.233+b*3.7+r)*43758.5453)*.5+.5;
      const px=(x+.15+.7*h)*cw,py=(y+.15+.7*((h*7.13)%1))*ch;
      const a=Math.min(.92,(.16+v*.60)*(1+.7*lw));
      const rr=1.25+Math.min(3.6,v*3.3)+.5*lw+.25*Math.sin(t*1.7+h*6);
      const key=MOL_COL[b]+'|'+lw;
      let col=MOL_COL[b];
      if(lw>0){col=_molLit[key];if(!col)_molLit[key]=col=lightenHex(MOL_COL[b],.55*lw)}
      g.fillStyle=col;g.globalAlpha=a;g.beginPath();g.arc(px,py,rr,0,6.28);g.fill();
    }
  }
  g.globalAlpha=1;
}

// --- Genome: genes code for organs; organs carry capabilities and body traits ----------------
// A cell carries one encoded genome. Two pure readers turn it into what the rest of the game
// sees: express(g) -> {organs, sk, tr}. Each capability locus is an organ gene whose copies
// make that organ (ORGAN_NAME); organCaps() is the single table that turns assembled organs
// into gameplay capability levels, so organs stay the physical intermediate. Meiosis is
// inherit(parent, rng) -> genome (one locus may mutate). Nothing outside this section, birth,
// feeding/gift transfer and the inspector's gene readout touches g.cap/g.m; the simulation
// consumes c.sk and the renderer consumes c.organs/c.tr. With FEAT.genome false the old
// learning/archetype path runs untouched, checked by hash-identical legacy goldens.
const MORPH_GENES=['size','shape','tint','frill'];
// Neural-network brain: every organism carries at least a two-neuron nerve net; each Reasoning
// gene copy adds two hidden neurons (2..8). The weight vector is part of the genome, inherited
// and mutated like any other gene. Inputs are world-frame steering cues, outputs are a desired
// heading vector (x,y) and a speed-drive signal. The seeded weights are an instinctive basal
// wiring (seek prey/food, avoid threats and toxin); evolution tunes them from there.
const BRAIN={IN:10,HID:8,OUT:3};
const BRAIN_LEN=BRAIN.HID*BRAIN.IN+BRAIN.HID+BRAIN.OUT*BRAIN.HID+BRAIN.OUT;
const brainH=reason=>2+2*Math.max(0,Math.min(3,reason|0));
function baseBrain(){
  const w=new Array(BRAIN_LEN).fill(0);
  const o1=BRAIN.HID*BRAIN.IN,o2=o1+BRAIN.HID;
  // x inputs: prey 0, food 2, threat-away 4, toxin-away 6; y inputs are the +1 neighbours.
  // Each pair of hidden neurons computes one steering-vector axis; four pairs give a hierarchy
  // of drives. Any prefix of neuron pairs (even two neurons) is a working steering circuit.
  const pairs=[[1.6,1.2,1.9,2.2],[2.8,.6,.8,1.2],[.6,2.8,1.0,1.5],[.4,.5,2.6,3.0]];
  const outW=[1.2,.45,.45,.35];
  for(let h=0;h<BRAIN.HID;h++){
    const pair=h>>1,axis=h&1,ix=[0,2,4,6],iy=[1,3,5,7],src=axis?iy:ix;
    for(let k=0;k<4;k++)w[h*BRAIN.IN+src[k]]=pairs[pair][k];
  }
  for(let pair=0;pair<4;pair++){
    w[o2+0*BRAIN.HID+pair*2]=outW[pair];
    w[o2+1*BRAIN.HID+pair*2+1]=outW[pair];
  }
  return w;
}
function brainEval(b,inp){
  const H=Math.max(1,Math.min(BRAIN.HID,(b&&b.h)|0)),w=(b&&b.w)||[];
  const o1=BRAIN.HID*BRAIN.IN,o2=o1+BRAIN.HID,hid=new Array(H);
  for(let h=0;h<H;h++){
    let sum=w[o1+h]||0,base=h*BRAIN.IN;
    for(let i=0;i<BRAIN.IN;i++)sum+=(w[base+i]||0)*inp[i];
    hid[h]=Math.tanh(sum);
  }
  const out=new Array(BRAIN.OUT);
  for(let o=0;o<BRAIN.OUT;o++){
    let sum=w[o2+BRAIN.OUT*BRAIN.HID+o]||0,row=o2+o*BRAIN.HID;
    for(let h=0;h<H;h++)sum+=(w[row+h]||0)*hid[h];
    out[o]=Math.tanh(sum);
  }
  return out;
}
function jitterBrain(w,rng,n,amp){
  for(let k=0;k<n;k++){
    const i=Math.floor(rng()*BRAIN_LEN);
    w[i]=Math.max(-4,Math.min(4,(w[i]||0)+(rng()*2-1)*amp));
  }
  return w;
}
// The organ each locus builds, in cell readouts and on the drawn body.
const ORGAN_NAME={motil:'flagella',sense:'eyespots',meta:'food vacuoles',def:'shell plates',pred:'mouth hooks',coop:'adhesion pili',reason:'brain',tool:'probing spine'};
const genomeDefaultMorph=()=>({size:1,shape:1,tint:1,frill:1});
function makeGenome(caps,morph){
  const g={cap:{},m:{...genomeDefaultMorph()},brain:baseBrain()};
  for(const s of CAPS)g.cap[s]=Math.max(0,Math.min(CFG.MAX,(caps&&caps[s])|0));
  if(morph)for(const k of MORPH_GENES)if(morph[k]!==undefined)g.m[k]=Math.max(0,Math.min(3,morph[k]|0));
  return g;
}
const cloneGenome=g=>({cap:{...g.cap},m:{...g.m},brain:(g.brain||baseBrain()).slice()});
const genomeFromSk=(sk,m)=>makeGenome(sk||{},m);
const genomeTotal=g=>CAPS.reduce((n,s)=>n+(g.cap[s]|0),0);
// A locus may only be added when its prerequisites are already encoded and the level budget has room.
const geneCanAdd=(g,s)=>g.cap[s]<CFG.MAX&&genomeTotal(g)<CFG.BUDGET&&(REQ[s]||[]).every(r=>g.cap[r]>0);
// Organ assembly -> capability levels, in one table. Today one copy of an organ gives one
// level of its capability; a future mapping (e.g. two eyespots per Sense) changes only here.
function organCaps(organs){const sk={};for(const s of CAPS)sk[s]=Math.min(CFG.MAX,organs[s]|0);return sk}
// Pure expression: genome -> organs -> capabilities + physical traits.
// sizeF scales the drawn body (0.80..1.16), elong tapers it front-to-back (0..1), lobe ruffles
// the membrane (0..1), tint shifts hue within the family band (-1.5..+1.5 units of 12 degrees).
function express(g){
  const organs={};for(const s of CAPS)organs[s]=Math.min(CFG.MAX,g.cap[s]|0);
  const m=g.m||genomeDefaultMorph();
  return {organs,sk:organCaps(organs),tr:{sizeF:.80+.12*(m.size|0),elong:(m.shape|0)/3,lobe:(m.frill|0)/3,tint:(m.tint|0)-1.5},
    brain:{h:brainH(organs.reason),w:g.brain||baseBrain()}};
}
// One-parent inheritance with a per-division mutation roll. A lost prerequisite disables the
// genes that depended on it, so every expressed genome remains a valid adult.
function inherit(parent,rng){
  const g=cloneGenome(parent);
  if(!rng||rng()>=CFG.MUT_P)return g;
  const loci=CAPS.concat(MORPH_GENES,['brain']),pick=loci[Math.floor(rng()*loci.length)],dir=rng()<.5?1:-1;
  if(pick==='brain'){
    const i=Math.floor(rng()*BRAIN_LEN);
    g.brain=g.brain||baseBrain();
    g.brain[i]=Math.max(-4,Math.min(4,(g.brain[i]||0)+(rng()*2-1)*CFG.BRAIN_MUT));
  } else if(CAPS.includes(pick)){
    if(dir>0){if(geneCanAdd(g,pick))g.cap[pick]++}
    else if(g.cap[pick]>0){
      g.cap[pick]--;
      let changed=true;
      while(changed){changed=false;for(const t of CAPS)if((REQ[t]||[]).some(r=>g.cap[r]===0)&&g.cap[t]>0){g.cap[t]=0;changed=true}}
    }
  } else {
    g.m[pick]=Math.max(0,Math.min(3,g.m[pick]+dir));
  }
  return g;
}
// Founders draw a small viable genome: 4-6 capability levels and four free morphology loci.
// Lean biases which capability is picked first (positive favours Predation, negative Metabolism),
// so the initial colony still spans the diet spectrum without any class-fixed shape table.
function founderGenome(bias,rng){
  const g=makeGenome({},null);
  for(const k of MORPH_GENES)g.m[k]=Math.floor(rng()*4);
  const target=4+Math.floor(rng()*3);
  for(let n=0;n<target;n++){
    const opts=CAPS.filter(s=>geneCanAdd(g,s));
    if(!opts.length)break;
    const w=opts.map(s=>s==='pred'?1+Math.max(0,bias)*1.2:s==='meta'?1+Math.max(0,-bias)*1.2:1);
    let r=rng()*w.reduce((a,b)=>a+b,0),pick=opts[0];
    for(let i=0;i<opts.length;i++){r-=w[i];if(r<=0){pick=opts[i];break}}
    g.cap[pick]++;
  }
  jitterBrain(g.brain,rng,5,.18);   // inherited brains start near instinct, with heritable variation
  return g;
}
// Read-only view for the inspector (the only UI surface that shows the encoding as genes).
const geneView=c=>c&&c.genome?{cap:{...c.genome.cap},m:{...c.genome.m},total:genomeTotal(c.genome)}:null;
// Horizontal transfer: raise one capability allele on a recipient, then re-express it.
function genomeRaise(c,s){
  if(!c.genome||!geneCanAdd(c.genome,s))return false;
  c.genome.cap[s]++;const ex=express(c.genome);c.organs=ex.organs;c.sk=ex.sk;c.tr=ex.tr;c.brain=ex.brain;return true;
}
// --- Plant genes: four nutrient-processing loci, inherited by nearby seeds -----------------------
// Plants are sessile producers: they take CO2 and H2O from their grid cell for photosynthesis and
// take raw N/P/S molecules for their enzymes. Each gene copy adds one enzyme unit that turns a
// raw molecule into a stored compound: nitrate (and sulfate) into amino acids, phosphate into
// nucleotides, and CO2/H2O into lipids. Compounds are capped at PLANT_NUT_SHARE of a mature
// plant's energy; they speed photosynthesis and count as part of the plant's meal for grazers.
// Genomes are position-hashed (no RNG call), so adding them never shifts the seeded stream.
const PLANT_GENES=['nitro','phospho','sulfo','lipo'];
const PLANT_GENE_NAME={nitro:'nitrate reductase',phospho:'phosphatase',sulfo:'sulfotransferase',lipo:'fatty-acid synthase'};
const PLANT_CMP=[MI.AMINO,MI.NUC,MI.LIPID];
const PLANT_CMP_NAME=['amino acids','nucleotides','lipids'];
const PLANT_PATH=[
  {g:'nitro',  ci:0, r:[[MI.NO3,1],[MI.CO2,1]]},              // nitrate assimilation -> amino acids
  {g:'phospho',ci:1, r:[[MI.PO4,1],[MI.NH3,.5],[MI.CO2,1]]},  // nucleotide synthesis  -> nucleotides
  {g:'sulfo',  ci:0, r:[[MI.SO4,1],[MI.CO2,1]]},              // sulfur assimilation   -> amino acids
  {g:'lipo',   ci:2, r:[[MI.CO2,1.3],[MI.H2O,1]]},            // lipid synthesis       -> lipids
];
const plantHash=(x,y,salt)=>Math.abs(Math.sin(x*12.9898+y*78.233+(salt||0)*37.719)*43758.5453)%1;
function plantFounderGenome(x,y){
  const g={};
  for(let i=0;i<PLANT_GENES.length;i++){
    const a=plantHash(x,y,1+i), b=plantHash(x,y,11+i);
    g[PLANT_GENES[i]]=a<.15?0:1+(b<.4?1:0);
  }
  if(PLANT_GENES.every(k=>g[k]===0))g.lipo=1;
  return g;
}
function plantInheritGenome(parent,x,y){
  const g={};for(const k of PLANT_GENES)g[k]=parent[k]|0;
  if(plantHash(x,y,97)<CFG.PLANT_NUT_MUT){
    const k=PLANT_GENES[Math.floor(plantHash(x,y,101)*PLANT_GENES.length)%PLANT_GENES.length];
    const dir=plantHash(x,y,103)<.5?1:-1;
    g[k]=Math.max(0,Math.min(CFG.PLANT_GENE_MAX,g[k]+dir));
  }
  return g;
}
const plantCmpE=f=>{if(!f||!f.cmp)return 0;let s=0;for(let i=0;i<PLANT_CMP.length;i++)s+=(f.cmp[i]||0)*MOL_E[PLANT_CMP[i]]*CFG.MOL_EDEN;return s};
const plantCmpByName=f=>{const o={};for(let i=0;i<PLANT_CMP.length;i++)o[PLANT_CMP_NAME[i]]=f&&f.cmp?(f.cmp[i]||0)*MOL_E[PLANT_CMP[i]]*CFG.MOL_EDEN:0;return o};
// Absorption + processing, daylight only (the light powers the synthetic steps). Runs once per
// plant per frame before photosynthesis, so compounds collected this frame can speed growth.
function plantNutrients(f,dt){
  if(!FEAT.plantNutrients||!FEAT.molecules||!f.g||!f.cmp)return;
  if(!isDay())return;
  const i=molIndexAt(f.x,f.y);
  const capE=PRM.plant*CFG.PLANT_NUT_SHARE;
  let nutE=plantCmpE(f);
  for(const path of PLANT_PATH){
    if(nutE>=capE-1e-9)break;
    const lv=f.g[path.g]|0;if(lv<=0)continue;
    const act=lv/CFG.PLANT_GENE_MAX;
    let amt=CFG.PLANT_NUT_RATE*act*dt;
    for(const [s,st] of path.r)amt=Math.min(amt,molAt(s,i)/st);
    const prodE=MOL_E[PLANT_CMP[path.ci]]*CFG.MOL_EDEN;
    if(prodE<=0)continue;
    amt=Math.min(amt,(capE-nutE)/prodE);
    if(amt<1e-8)continue;
    const seen=path.r.map(r=>r[0]);
    let before=0;for(const s of seen)before+=molAt(s,i)*MOL_E[s]*CFG.MOL_EDEN;
    for(const [s,st] of path.r)molAdd(s,i,-st*amt);
    let after=0;for(const s of seen)after+=molAt(s,i)*MOL_E[s]*CFG.MOL_EDEN;
    const removed=before-after;
    f.cmp[path.ci]=(f.cmp[path.ci]||0)+amt;
    const made=amt*prodE;
    MOL_ETOT-=removed;
    const dE=made-removed;
    if(dE>0)WLD.sun+=dE;else if(dE<0)wldOut('molDecay',-dE);
    nutE+=made;
  }
}

const zero=()=>Object.fromEntries(CAPS.map(k=>[k,0]));
const lv=c=>CAPS.reduce((n,k)=>n+c.sk[k],0);
const can=(c,s)=>c.sk[s]<CFG.MAX&&lv(c)<CFG.BUDGET&&(REQ[s]||[]).every(r=>c.sk[r]>0)&&(FEAT.genome||profw(c,s)>0);
const rad=c=>CFG.RAD_BASE+(c.sk.sense+c.sk.meta+c.sk.def+c.sk.reason)*CFG.RAD_PER;
// progress a capability's pressure meter must reach before it is learned; Reasoning shortens it
const learnNeed=(c,s)=>(CFG.LEARN_BASE+c.sk[s]*CFG.LEARN_STEP)/(1+CFG.REASON_CUT*c.sk.reason);
function mk(x,y,sk,e,gn,lin,bias,genome){
  const c={x,y,a:R(0,6.28),e,sk:{...sk},pr:zero(),hit:0,cd:0,gn,fl:0,lin,
  e0:e,_in:0,_out:0,   // frame ledger (batch 4): every energy change goes through gain()/spend()
  bias:bias===undefined?R(-CFG.BIAS_RANGE,CFG.BIAS_RANGE):bias};
  if(FEAT.genome){c.genome=genome?cloneGenome(genome):genomeFromSk(sk);const ex=express(c.genome);c.organs=ex.organs;c.sk=ex.sk;c.tr=ex.tr;c.brain=ex.brain}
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
  herbivore:{sk:{meta:3,def:2,sense:1},m:{size:2,shape:1,tint:0,frill:1},bias:-.6},
  omnivore:{sk:{meta:1,motil:1,sense:1},m:{size:1,shape:3,tint:3,frill:1},bias:0},
  secondary:{sk:{pred:1,meta:1,motil:1,sense:1},m:{size:1,shape:2,tint:2,frill:2},bias:.3},
  apex:{sk:{pred:2,motil:2,sense:1,reason:1},m:{size:2,shape:2,tint:1,frill:3},bias:.8},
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
  const m=CFG.SPAWN_MARGIN,g=FEAT.genome?makeGenome({...zero(),...G.sk},G.m):undefined;
  const c=mk(Math.max(m,Math.min(W-m,x)),Math.max(m,Math.min(H-m,y)),{...zero(),...G.sk},CFG.SPAWN_E,1,newRoot(),G.bias,g);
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
    const bias=n<2?0:sp*(2*i/(n-1)-1);
    if(FEAT.genome){
      const g=founderGenome(bias,rnd),ex=express(g);
      cells.push(mk(W/2+(i-(n-1)/2)*CFG.FOUNDER_GAP,H/2,ex.sk,CFG.FOUNDER_E,1,i,bias,g));
    }else cells.push(mk(W/2+(i-(n-1)/2)*CFG.FOUNDER_GAP,H/2,zero(),CFG.FOUNDER_E,1,i,bias));
  }
  food=[];tox=[];pars=[];gen=1;lcache=new Map();hist=[];histT=0;molReset();
  for(let i=0;i<START.food;i++)food.push(newPlant(R(CFG.FOOD_MARGIN,W-CFG.FOOD_MARGIN),R(CFG.FOOD_MARGIN,H-CFG.FOOD_MARGIN),true));
  worldReset()}
// One history sample per simulated second; called from step() with the accumulated sim time.
function sample(){const m={};let total=0;for(const c of cells){m[c.lin]=(m[c.lin]||0)+1;total++}
  hist.push({m,total});if(hist.length>CFG.HIST_LEN)hist.shift()}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,2000)}
function divide(c,mut){
  if(cells.length>=CFG.POP)return;
  const lin=FEAT.branching&&rnd()<CFG.BRANCH_P?newLineage(c.lin):c.lin;
  const o=CFG.DIV_OFFSET;
  if(FEAT.genome){
    // Genes are copied at birth; a mutation roll may alter one organ/morph locus. A daughter
    // from a gift-induced split (mut=false) is a clone. No parent-earned class is copied: its
    // class comes from the genes it actually inherited.
    const g=FEAT.divideMutation&&mut?inherit(c.genome,rnd):cloneGenome(c.genome);
    const ex=express(g);
    const k=mk(c.x+R(-o,o),c.y+R(-o,o),ex.sk,c.e/2,c.gn+1,lin,Math.max(-1,Math.min(1,c.bias+R(-CFG.BIAS_DRIFT,CFG.BIAS_DRIFT))),g);
    spend(c,c.e/2,'divide');gen=Math.max(gen,k.gn);cells.push(k);return;
  }
  const k=mk(c.x+R(-o,o),c.y+R(-o,o),c.sk,c.e/2,c.gn+1,lin,Math.max(-1,Math.min(1,c.bias+R(-CFG.BIAS_DRIFT,CFG.BIAS_DRIFT))));
  if(c.sk.pred>0&&RANK[c.cls]>RANK[k.cls])k.cls=c.cls;   // a daughter is never less than what its parent earned
  if(FEAT.divideMutation&&mut&&rnd()<CFG.MUT_P){const s=CAPS[Math.floor(R(0,CAPS.length))];if(can(k,s)){k.sk[s]++;k.fl=1}}
  spend(c,c.e/2,'divide');gen=Math.max(gen,k.gn);cells.push(k);
}
// TODO(PRD D): the Math.max(c.e,30) floor below hands a free energy refill on every learn (economy change).
function learn(c,s){c.sk[s]++;c.pr[s]=0;c.fl=1;if(FEAT.learnFloor&&c.e<CFG.LEARN_FLOOR)gain(c,CFG.LEARN_FLOOR-c.e,'learn');toast(NM[s]+' learned (level '+c.sk[s]+')');divide(c,false)}
function give(a,b){const o=CAPS.filter(s=>a.sk[s]>b.sk[s]&&can(b,s));if(!o.length)return null;const s=o[Math.floor(R(0,o.length))];if(FEAT.genome){if(!genomeRaise(b,s))return null}else b.sk[s]++;b.fl=1;return s}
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
  if(FEAT.plantGrowth){
    // Genome: inherit from the nearest established plant within PLANT_GENE_SPREAD, else a founder
    // genome. The hash is positional and draws no RNG, so the seeded stream is untouched.
    let parent=null,bd=CFG.PLANT_GENE_SPREAD*CFG.PLANT_GENE_SPREAD;
    if(FEAT.plantNutrients&&typeof food!=='undefined'&&food)
      for(const f of food){if(f===p||isCarrion(f)||!f.g)continue;const dx=f.x-x,dy=f.y-y,d=dx*dx+dy*dy;if(d<bd){bd=d;parent=f}}
    p.g=parent?plantInheritGenome(parent.g,x,y):plantFounderGenome(x,y);
    p.cmp=[0,0,0];   // stored compounds (aligned with PLANT_CMP), filled by plantNutrients()
    p.e=mature?PRM.plant:Math.min(PRM.plant,CFG.PLANT_SEED);WLD.sun+=p.e
  }
  return p;
}
// Photosynthesis: in daylight every plant accumulates energy up to PRM.plant, at a rate that takes
// PLANT_GROW seconds of daylight from the seed charge to full; the deposit is the sun's income.
function growPlants(dt){
  if(!FEAT.plantGrowth)return;
  const cap=PRM.plant,baseRate=Math.max(0,cap-CFG.PLANT_SEED)/CFG.PLANT_GROW,nutCap=cap*CFG.PLANT_NUT_SHARE;
  for(const f of food){if(isCarrion(f))continue;
    // absorb and process raw molecules first, so compounds made this frame can speed growth
    if(FEAT.plantNutrients&&FEAT.molecules&&f.g)plantNutrients(f,dt);
    const e=f.e===undefined?cap:f.e;   // a bare fixture pellet is a mature plant
    if(e<cap){
      const nutE=plantCmpE(f);
      const boost=f.g&&nutCap>0?1+CFG.PLANT_NUT_BOOST*Math.min(1,nutE/nutCap):1;
      const want=Math.min(cap-e,baseRate*boost*dt);
      let lim=1;
      if(FEAT.molecules){const i=molIndexAt(f.x,f.y),ci=molAt(MI.CO2,i),wi=molAt(MI.H2O,i);lim=Math.min(1,ci/.05,wi/.05);if(lim>0){molAdd(MI.CO2,i,-Math.min(ci*.5,.03*want*lim));molAdd(MI.H2O,i,-Math.min(wi*.5,.03*want*lim))}}
      const de=want*lim;f.e=e+de;WLD.sun+=de}}
}
function environment(dt){
  const light=isDay();
  dayT=(dayT+dt)%CFG.DAY_LEN;
  if(light)spawnT+=dt;
  if(light)growPlants(dt);
  if(FEAT.molecules)molStep(dt,light);
  const m=CFG.FOOD_CLAMP;
  for(const f of food){f.x=Math.max(m,Math.min(W-m,f.x));f.y=Math.max(m,Math.min(H-m,f.y))}   // field may have shrunk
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
  let prey=null,pd=0,preyT=9,kin=0,preyNear=false,threat=1e9,threatD=1e9,threatO=null,crowd=0,plantsNear=0;
  const nearR2=CFG.NEAR_FOOD_R**2,crowdR2=CFG.CROWD_R**2,threatR2=CFG.THREAT_R**2,kinR2=CFG.KIN_R**2,coopR2=CFG.COOP_R**2,tradeR2=CFG.TRADE_R**2;
  for(const f of food)if(CAN_EAT_FOOD(c,f)&&wrapD2(f.x,f.y,c.x,c.y)<nearR2)plantsNear++;   // food this cell can actually eat, within 100 px
  for(const o of cells){
    if(o===c||o.e<=0)continue;
    const d=wrapD2(o.x,o.y,c.x,c.y);
    if(d<crowdR2)crowd++;                                                  // rivals within 120 px
    if(canEatCell(o,c)&&d<threatR2&&d<threatD){threatD=d;threat=Math.sqrt(d);threatO=o}  // nearest wins: compare squared with squared // something that can eat me, within 160 px
    if(d<kinR2){if(isKin(c.lin,o.lin))kin++;else if(canTarget(c,o))preyNear=true}
    if(FEAT.coopShare&&c.sk.coop&&o.sk.coop&&d<coopR2&&c.e>o.e+CFG.COOP_GAP){const t=CFG.COOP_RATE*c.sk.coop*dt;spend(c,t,'coop');gain(o,t,'coop');wldXfer('coop',t)}
    if(d<tradeR2){
      if(c.sk.coop&&o.sk.coop){if(FEAT.trade&&rnd()<CFG.TRADE_P*dt){const x=give(c,o),y=give(o,c);if(x||y)toast('Two cells traded capabilities')}}
      else if(FEAT.acquire&&rnd()<CFG.ACQUIRE_P*dt){const s=give(o,c);if(s)toast('A cell acquired '+NM[s])}
    }
    if(canEatCell(c,o)&&d<(CFG.HUNT_BASE+c.sk.sense*CFG.HUNT_SENSE)**2){const t=tierOf(c,o);if(t<preyT||(t===preyT&&(!prey||d<pd))){preyT=t;pd=d;prey=o}}
  }
  return{r,hungry,prey,pd,kin,preyNear,threat,threatO,crowd,plantsNear};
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
    spend(c,CFG.PRED_COST,'strike');spend(prey,dm,'bite');gain(c,(PREY_VALUE[diet(prey)]??CFG.PREY_DEFAULT)*scale*CFG.PRED_GAIN,'prey');if(!FEAT.genome)prey.pr.def+=CFG.DEF_HIT;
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
// In genome mode the brain (a tiny neural network carried by c.brain) reads the same cues as a
// world-frame vector field and outputs the desired heading, plus a speed-drive signal read by move().
function steer(c,P,dt){
  let want=null,tx=null;
  if(P.prey)want=Math.atan2(wdx(P.prey.y-c.y,H),wdx(P.prey.x-c.x,W));
  else if(c.sk.sense){const R2=(CFG.SENSE_BASE+c.sk.sense*CFG.SENSE_PER)**2;let bd=R2,bt=9;for(const f of food){if(!CAN_EAT_FOOD(c,f))continue;const d=wrapD2(f.x,f.y,c.x,c.y);if(d>=R2)continue;const t=tierOf(c,f);if(t<bt||(t===bt&&d<bd)){bt=t;bd=d;tx=f}}if(tx)want=Math.atan2(wdx(tx.y-c.y,H),wdx(tx.x-c.x,W))}
  const useBrain=FEAT.genome&&FEAT.brain&&c.brain&&c.brain.w;
  if(!useBrain&&FEAT.toxAvoid&&c.sk.reason)for(const z of tox){const dx=wdx(c.x-z.x,W),dy=wdx(c.y-z.y,H),d=Math.hypot(dx,dy);if(d<z.r+CFG.TOX_AVOID){want=Math.atan2(dy,dx);break}}
  if(useBrain){
    const inp=new Array(BRAIN.IN).fill(0);
    if(P.prey){
      const dx=wdx(P.prey.x-c.x,W),dy=wdx(P.prey.y-c.y,H),d=Math.hypot(dx,dy)||1;
      const s=.4+.6/(1+Math.sqrt(P.pd)/80);
      inp[0]=dx/d*s;inp[1]=dy/d*s;
    }
    let fx=null,fd2=0;
    if(c.sk.sense){const R2=(CFG.SENSE_BASE+c.sk.sense*CFG.SENSE_PER)**2;let bd=R2,bt=9;for(const f of food){if(!CAN_EAT_FOOD(c,f))continue;const d=wrapD2(f.x,f.y,c.x,c.y);if(d>=R2)continue;const t=tierOf(c,f);if(t<bt||(t===bt&&d<bd)){bt=t;bd=d;fx=f;fd2=d}else if(t===bt&&d<bd){bd=d;fx=f;fd2=d}}
      if(fx){const dx=wdx(fx.x-c.x,W),dy=wdx(fx.y-c.y,H),d=Math.sqrt(fd2)||1,s=.35+.65*(1-Math.min(1,d/Math.sqrt(R2)));inp[2]=dx/d*s*.8;inp[3]=dy/d*s*.8}
    }
    if(P.threatO){const dx=wdx(c.x-P.threatO.x,W),dy=wdx(c.y-P.threatO.y,H),d=Math.hypot(dx,dy)||1,s=.45+.55*Math.max(0,1-P.threat/CFG.THREAT_R);inp[4]=dx/d*s;inp[5]=dy/d*s}
    if(c.sk.reason){let bd=1e9,bz=null;for(const z of tox){const d=Math.sqrt(wrapD2(z.x,z.y,c.x,c.y));if(d<z.r+CFG.TOX_AVOID&&d<bd){bd=d;bz=z}}
      if(bz){const dx=wdx(c.x-bz.x,W),dy=wdx(c.y-bz.y,H),d=Math.hypot(dx,dy)||1;inp[6]=dx/d;inp[7]=dy/d}}
    inp[8]=Math.max(0,Math.min(1,1-c.e/CFG.DIV_E));
    inp[9]=Math.max(0,Math.min(1,c.e/CFG.FED_MAX));
    const out=brainEval(c.brain,inp);P.bout=out;
    want=Math.hypot(out[0],out[1])>.03?Math.atan2(out[1],out[0]):null;
  }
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
  if(FEAT.molecules)molExchange(c,dt);
  if(FEAT.genome&&FEAT.brain&&P.bout){
    const dr=1+CFG.BRAIN_DRIVE*P.bout[2];
    spF*=Math.max(.55,Math.min(1.45,dr));
    if(P.bout[2]>.15)why.push('eager');else if(P.bout[2]<-.15)why.push('cautious');
  }
  const sp=spBase*Math.max(CFG.SP_MIN,Math.min(CFG.SP_MAX,spF));
  c.spd=sp;c.why=why;c.spBase=spBase;
  c.x+=Math.cos(c.a)*sp*dt;c.y+=Math.sin(c.a)*sp*dt;
  c.x=((c.x%W)+W)%W;c.y=((c.y%H)+H)%H;   // torus: leave one edge, enter the opposite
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
  for(const f of food)if(!(f.t>0)&&CAN_EAT_FOOD(c,f)&&wrapD2(f.x,f.y,c.x,c.y)<R2){const t=tierOf(c,f);if(t<et)et=t}
  for(let i=food.length-1;i>=0;i--){const f=food[i];if(f.t>0||!CAN_EAT_FOOD(c,f))continue;if(tierOf(c,f)!==et)continue;if(wrapD2(f.x,f.y,c.x,c.y)<reach*reach){food.splice(i,1);
    let val;
    if(isCarrion(f)){val=f.v*(FEAT.carrionGain?CARRION_GAIN[diet(c)]||1:1);gain(c,val,'carrion');wldIn('carrionDigest',val-f.v);if(val>f.v)c.fl=Math.max(c.fl,.6)}
    else if(FEAT.plantGrowth){
      // A plant is worth the energy it has stored, capped by what this eater can extract; the
      // part it cannot use is destroyed (plantLoss), so the meal never mints more than the plant held.
      const pe=plantE(f),nut=plantCmpE(f),want=Math.max(CFG.PLANT_MIN,PRM.plant+c.sk.meta*CFG.PLANT_META-CFG.PLANT_PRED*c.sk.pred)+nut;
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
  for(const z of tox)if(wrapD2(z.x,z.y,c.x,c.y)<z.r*z.r){spend(c,CFG.TOX_DMG*Math.pow(CFG.TOX_DEF,c.sk.def)*dt,'toxin');if(!FEAT.genome){c.pr.def+=dt*CFG.R_TOX_DEF*profw(c,'def');c.pr.motil+=dt*CFG.R_TOX_MOTIL*profw(c,'motil')}}
  if(FEAT.genome)return;   // genes are fixed at birth: no situational learning meters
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
  if(!FEAT.genome)for(const s of CAPS)if(can(c,s)&&c.pr[s]>learnNeed(c,s)){learn(c,s);break}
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
      for(const c of cells){const d=wrapD2(c.x,c.y,p.x,p.y);if(d<bd){bd=d;h=c}}
      p.host=h;
    }
    const h=p.host;
    if(h){
      const dx=wdx(h.x-p.x,W),dy=wdx(h.y-p.y,H),d=Math.hypot(dx,dy);
      if(d>rad(h)+CFG.PAR_LATCH){p.a=Math.atan2(dy,dx);p.x+=Math.cos(p.a)*CFG.PAR_SPEED*dt;p.y+=Math.sin(p.a)*CFG.PAR_SPEED*dt;p.x=((p.x%W)+W)%W;p.y=((p.y%H)+H)%H}
      else{
        const dr=CFG.PAR_HOST*Math.pow(CFG.PAR_DEF,h.sk.def)*dt;
        spend(h,dr,'parasite');gain(p,dr*CFG.PAR_EFF,'parasite');wldOut('parasiteLoss',dr*(1-CFG.PAR_EFF));wldXfer('parasiteDrain',dr);if(!FEAT.genome)h.pr.def+=dt*CFG.R_PAR_DEF*profw(h,'def');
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
// --- Organism rendering -------------------------------------------------------------------------
// Cells are drawn as small living bodies: a wobbly membrane, cytoplasm, a nucleus and
// organelles, with capability appendages around them. Shape still carries the class at a
// glance (round herbivore alga, teardrop omnivore flagellate, spindle secondary hunter,
// lobed apex amoeba) and lineage hue stays the fill. Everything here is read-only over game
// state and the wobble uses performance.now(), so headless runs and the golden hashes are
// unaffected by the render path.
function orgPhase(c){return c.lin*2.399+c.gn*.713+c.a*.37}
// Legacy class outlines stay available only when FEAT.genome is off (old learning mode).
function legacyTraits(cls){
  if(cls==='omnivore')return{sizeF:1,elong:.42,lobe:.05,tint:0};
  if(cls==='secondary')return{sizeF:1,elong:.82,lobe:.02,tint:0};
  if(cls==='apex')return{sizeF:1,elong:.22,lobe:.62,tint:0};
  return{sizeF:1,elong:0,lobe:0,tint:0};
}
const traitsOf=c=>c.tr||legacyTraits(c.cls);
// Body outline from the morphology organs: elong tapers the body front-to-back, lobe ruffles
// the membrane. No class table: two sister cells with different morphology genes look different.
function orgLocal(tr,th,t,ph){
  const cs=Math.cos(th),sn=Math.sin(th),e=tr.elong,lb=tr.lobe;
  let fx=cs*(1+.42*e*(cs>=0?1:.55));
  let fy=sn*(1-.34*e*(1-.15*Math.abs(cs)));
  const lob=1+.17*lb*Math.sin(3*th+t*1.4+ph)+.09*lb*Math.sin(5*th-t*1.9+ph*2.1);
  fx*=lob;fy*=lob;
  const wob=1+.04*Math.sin(4*th+t*2.0+ph)+.025*Math.sin(7*th-t*1.3+ph*1.7);
  return [fx*wob,fy*wob];
}
function orgPts(x,y,a,r,tr,ph){
  const n=20,t=performance.now()/1000,ca=Math.cos(a),sa=Math.sin(a),pts=[];
  for(let i=0;i<n;i++){
    const th=i*Math.PI*2/n,lp=orgLocal(tr,th,t,ph),fx=lp[0]*r,fy=lp[1]*r;
    pts.push([x+fx*ca-fy*sa,y+fx*sa+fy*ca]);
  }
  return pts
}
function traceClosed(pts){
  const n=pts.length;g.beginPath();
  g.moveTo((pts[n-1][0]+pts[0][0])/2,(pts[n-1][1]+pts[0][1])/2);
  for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}
  g.closePath();
}
// Shared body outline: cells, their shell wall and the selection halo all use it.
function bodyPath(x,y,a,r,tr,ph){
  traceClosed(orgPts(x,y,a,r,tr,ph===undefined?x*.011+y*.017:ph));
}
function blobPath(x,y,r,n,seed,amp){
  const pts=[];
  for(let i=0;i<n;i++){const th=i*Math.PI*2/n,rr=r*(1+amp*Math.sin(i*2.3+seed)+amp*.6*Math.sin(i*4.1+seed*1.7));pts.push([x+Math.cos(th)*rr,y+Math.sin(th)*rr])}
  traceClosed(pts);
}
function drawCellBody(c,now){
  const tr=traitsOf(c),r=rad(c)*tr.sizeF,hue=(lins[c.lin].hue+tr.tint*12+360)%360,k=c.sk,o=c.organs||c.sk,cls=c.cls,t=now/1000,ph=orgPhase(c);
  const x=c.x,y=c.y,light=30+Math.min(c.e,100)*.2;
  // Motility organ: beating flagella trailing behind the body (one per flagellum gene copy).
  if(o.motil){
    g.lineCap='round';g.strokeStyle='rgba(155,229,100,.7)';
    for(let i=0;i<o.motil;i++){
      const b=c.a+Math.PI+(i-(o.motil-1)/2)*.5,w=Math.sin(t*6.3+i*2+ph)*3.5,L=r+7+o.motil*4,px=-Math.sin(b),py=Math.cos(b);
      g.lineWidth=1.3;
      g.beginPath();g.moveTo(x+Math.cos(b)*r*.9,y+Math.sin(b)*r*.9);
      g.quadraticCurveTo(x+Math.cos(b)*(r+L*.5)+px*w,y+Math.sin(b)*(r+L*.5)+py*w,
                         x+Math.cos(b)*L+px*w*.4,y+Math.sin(b)*L+py*w*.4);
      g.stroke();
    }
  }
  // Tool organ: an orange probing spine held out to one side.
  if(o.tool){
    const b=c.a+.7,L=r+2+o.tool*5;g.strokeStyle='#ffa94d';g.lineWidth=2;g.lineCap='round';
    g.beginPath();g.moveTo(x+Math.cos(b)*r*.75,y+Math.sin(b)*r*.75);
    g.quadraticCurveTo(x+Math.cos(b+.16)*(r+L*.55),y+Math.sin(b+.16)*(r+L*.55),
                       x+Math.cos(b)*(r+L),y+Math.sin(b)*(r+L));
    g.stroke();
  }
  // Cooperation organ: knobbed adhesion pili around the rim.
  if(o.coop){
    g.strokeStyle='rgba(255,196,130,.75)';g.lineWidth=1;g.lineCap='round';
    for(let i=0;i<o.coop;i++){
      const b=c.a+Math.PI*.6+i*6.283/Math.max(2,o.coop);
      const x0=x+Math.cos(b)*r*.9,y0=y+Math.sin(b)*r*.9,x1=x+Math.cos(b)*(r+3.2),y1=y+Math.sin(b)*(r+3.2);
      g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();
      g.fillStyle='rgba(255,210,150,.9)';g.beginPath();g.arc(x1,y1,1.1,0,6.28);g.fill();
    }
  }
  // Frill organ: short cilia around the membrane (morphology gene, not a capability).
  if(tr.lobe>.05){
    g.strokeStyle='hsla('+hue+',60%,72%,.38)';g.lineWidth=.7;
    const n=Math.round(tr.lobe*7);
    for(let i=0;i<n;i++){
      const b=i*6.283/n+ph*.2;
      g.beginPath();g.moveTo(x+Math.cos(b)*r*.98,y+Math.sin(b)*r*.98);
      g.lineTo(x+Math.cos(b)*(r+1.6+.5*Math.sin(t*3+i)),y+Math.sin(b)*(r+1.6+.5*Math.sin(t*3+i)));g.stroke();
    }
  }
  // Cell body: membrane fill, then organelles clipped inside it.
  g.fillStyle='hsla('+hue+',55%,'+light+'%,.94)';
  bodyPath(x,y,c.a,r,tr,ph);g.fill();
  g.save();bodyPath(x,y,c.a,r,tr,ph);g.clip();
  // Cytoplasm sheen on the lit side.
  g.fillStyle='hsla('+hue+',62%,'+(light+16)+'%,.30)';
  g.beginPath();g.ellipse(x+Math.cos(c.a-.9)*r*.22,y+Math.sin(c.a-.9)*r*.22,r*.62,r*.48,c.a,0,6.28);g.fill();
  // Chloroplasts: green plastids inside herbivore algae.
  if(cls==='herbivore'){
    for(let i=0;i<4;i++){
      const aa=ph+i*1.87,rr=r*(.34+.2*((i*7)%3)/2);
      g.fillStyle='rgba(150,225,120,.45)';
      g.beginPath();g.ellipse(x+Math.cos(aa)*rr,y+Math.sin(aa)*rr,r*.16,r*.1,aa+.6,0,6.28);g.fill();
    }
  }
  // Food vacuoles: Metabolism organ.
  for(let i=0;i<o.meta;i++){
    const aa=ph+i*2.1+1.3,rr=r*(.42+.1*((i*5)%3));
    g.fillStyle='rgba(255,224,140,.25)';g.strokeStyle='rgba(255,220,120,.7)';g.lineWidth=.8;
    g.beginPath();g.arc(x+Math.cos(aa)*rr,y+Math.sin(aa)*rr,Math.min(1.6+i*.5,r*.2),0,6.28);g.fill();g.stroke();
  }
  // Nucleus / brain: every cell has a nucleus; Reasoning gene copies build it into a bilobed
  // neural ganglion with visible synaptic nodes and connections (the network that steers).
  const nr=r*(.24+.035*Math.min(o.reason,3)),nx=x-Math.cos(c.a)*r*.10,ny=y-Math.sin(c.a)*r*.10;
  if(o.reason){
    const side=.42*nr,lx=-Math.sin(c.a)*side,ly=Math.cos(c.a)*side;
    g.strokeStyle='rgba(196,176,255,.45)';g.lineWidth=.7;
    const nodes=Math.min(6,o.reason+2);
    for(let i=0;i<nodes;i++){
      const aa=ph+i*1.9,ox=Math.cos(aa)*nr*.62,oy=Math.sin(aa)*nr*.5;
      for(let j=i+1;j<nodes;j++){
        const ab=ph+j*1.9,bx=Math.cos(ab)*nr*.62,by=Math.sin(ab)*nr*.5;
        if(Math.hypot(ox-bx,oy-by)<nr*.8){g.beginPath();g.moveTo(nx+ox,ny+oy);g.lineTo(nx+bx,ny+by);g.stroke()}
      }
    }
    g.fillStyle='rgba(196,176,255,.88)';
    for(const sgn of [-1,1]){g.beginPath();g.ellipse(nx+lx*sgn,ny+ly*sgn,nr*.62,nr*.86,c.a,0,6.28);g.fill()}
    g.fillStyle='rgba(255,255,255,.75)';
    for(let i=0;i<nodes;i++){const aa=ph+i*1.9;g.beginPath();g.arc(nx+Math.cos(aa)*nr*.62,ny+Math.sin(aa)*nr*.5,nr*.13,0,6.28);g.fill()}
  } else {
    g.fillStyle='hsla('+hue+',50%,70%,.55)';
    g.beginPath();g.ellipse(nx,ny,nr,nr*.86,c.a,0,6.28);g.fill();
    g.fillStyle='hsla('+hue+',55%,38%,.65)';
    g.beginPath();g.arc(nx+Math.cos(c.a)*nr*.2,ny+Math.sin(c.a)*nr*.2,nr*.34,0,6.28);g.fill();
  }
  g.restore();
  // Membrane edge, then the shell-plate wall outside it (Defence organ).
  g.strokeStyle='hsla('+hue+',65%,68%,.55)';g.lineWidth=1.2;
  bodyPath(x,y,c.a,r,tr,ph);g.stroke();
  if(o.def){g.strokeStyle='rgba(207,232,255,.85)';g.lineWidth=o.def*1.15;
    bodyPath(x,y,c.a,r+1+o.def*.7,tr,ph);g.stroke()}
  // Sense organ: eyespots at the front rim, with a pupil.
  for(let i=0;i<o.sense;i++){
    const aa=c.a+(i-(o.sense-1)/2)*.5,er=r*.85;
    const ex=x+Math.cos(aa)*er,ey=y+Math.sin(aa)*er;
    g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.arc(ex,ey,2,0,6.28);g.fill();
    g.fillStyle='#0b2422';g.beginPath();g.arc(ex+Math.cos(c.a)*.7,ey+Math.sin(c.a)*.7,.95,0,6.28);g.fill();
  }
  // Predation organ: curved mouth hooks and a dark oral groove at the front.
  if(o.pred){
    g.lineCap='round';g.strokeStyle='#ff6b5e';
    for(let i=0;i<o.pred;i++){
      for(const sgn of [-1,1]){
        const b=c.a+sgn*(.5+i*.13),len=3.2+i*1.6,r0=r*.96;
        g.lineWidth=1.8;
        g.beginPath();g.moveTo(x+Math.cos(b)*r0,y+Math.sin(b)*r0);
        g.quadraticCurveTo(x+Math.cos(b+sgn*.24)*(r+len*.6),y+Math.sin(b+sgn*.24)*(r+len*.6),
                           x+Math.cos(c.a+sgn*.16)*(r+len),y+Math.sin(c.a+sgn*.16)*(r+len));
        g.stroke();
      }
    }
    g.strokeStyle='rgba(30,12,18,.55)';g.lineWidth=1.2;
    g.beginPath();g.arc(x+Math.cos(c.a)*r*.72,y+Math.sin(c.a)*r*.72,r*.22,c.a-.85,c.a+.85);g.stroke();
  }
}
// Plants: a small rooted aquatic herb seen from above — a rosette of arching blades that grows
// out of a seed in the silt, older blades longer and darker, young centre shoots short and pale.
// Growth stage (energy k) drives size, blade count and overlap; every blade angle, length and
// curl comes from a position hash (no RNG, no state), so a plant keeps its shape frame to frame
// and only turns gently in the current.
function drawPlant(f){
  const t=performance.now()/1000,k=FEAT.plantGrowth?Math.max(0,Math.min(1,plantE(f)/PRM.plant)):1;
  const h1=Math.abs(Math.sin(f.x*12.9898+f.y*78.233)*43758.5453)%1;
  const h2=Math.abs(Math.sin(f.x*39.346+f.y*11.135)*24634.6345)%1;
  const h3=Math.abs(Math.sin(f.x*7.233+f.y*45.164)*19876.543)%1;
  if(FEAT.plantGrowth&&k<.18){
    // seed: swollen husk on the silt, pale seam, a radicle curling out as it breaks open
    const sp=k/.18;
    g.save();g.translate(f.x,f.y);g.rotate((h1-.5)*.9);
    g.fillStyle='rgba(0,0,0,.22)';g.beginPath();g.ellipse(.4,1.6,2.4,1.6,0,0,6.28);g.fill();
    g.fillStyle='rgba(96,74,42,.96)';g.beginPath();g.ellipse(0,0,2.0,2.4,0,0,6.28);g.fill();
    g.fillStyle='rgba(146,118,68,.85)';g.beginPath();g.ellipse(-.5,-.4,1.05,1.4,.35,0,6.28);g.fill();
    g.strokeStyle='rgba(208,186,132,.75)';g.lineWidth=.7;
    g.beginPath();g.moveTo(-.4,1.9);g.quadraticCurveTo(.25,.4,.35,-1.75);g.stroke();
    if(sp>.12){
      const e=Math.min(1,(sp-.12)/.88);
      g.strokeStyle='rgba(146,210,108,.95)';g.lineWidth=.95;g.lineCap='round';
      g.beginPath();g.moveTo(.45,-2.0);
      g.quadraticCurveTo(1.5,-2.4-1.3*e,2.2+1.7*e,-1.4-1.3*e);g.stroke();
      g.lineCap='butt';
    }
    g.restore();
    return;
  }
  const L=3.6+7.4*k;                 // longest blade: ~4px sprout to ~11px mature
  const w0=1.5+1.25*k;
  // soft contact shadow on the silt under the rosette
  g.fillStyle='rgba(0,0,0,.25)';
  g.beginPath();g.ellipse(f.x,f.y+.6,2.2+2.8*k,.95+1.05*k,0,0,6.28);g.fill();
  // the old seed husk lingers at the base through early growth
  if(FEAT.plantGrowth&&k<.42){
    const a=Math.max(0,1-(k-.18)/.24);
    g.save();g.translate(f.x,f.y);g.rotate((h1-.5)*.9);
    g.fillStyle='rgba(96,74,42,'+(0.85*a).toFixed(2)+')';
    g.beginPath();g.ellipse(0,0,1.7,.95,0,0,6.28);g.fill();
    g.restore();
  }
  // basal crown: a small dark node the blades spring from (drawn first so the blade bases hide it)
  g.fillStyle='rgba(66,88,44,.96)';
  g.beginPath();g.ellipse(f.x,f.y,1.2+.7*k,.8+.45*k,0,0,6.28);g.fill();
  g.fillStyle='rgba(140,176,88,.55)';
  g.beginPath();g.ellipse(f.x-.3,f.y-.2,.55+.3*k,.3+.18*k,0,0,6.28);g.fill();
  const n=FEAT.plantGrowth?(k<.35?3:5+Math.floor(h1*3)+(k>.62?1:0)):5;
  // top-down rosette: blades radiate in all directions from the crown, so it has no "up";
  // the whole rosette turns gently with the current and each blade sways on its own phase
  const rot=h1*6.2832+Math.sin(t*1.05+f.x*.05+f.y*.04)*.13;
  for(let i=0;i<n;i++){
    const base=i*6.2832/n+rot;
    const th1=(Math.abs(Math.sin((i+1)*12.9898+h2*78.233)*43758.5453)%1);
    const th2=(Math.abs(Math.sin((i+1)*3.71+h3*6.283)*9993.7)%1);
    const ang=base+(th1-.5)*.5;
    const swirl=(th2-.5)*.55+(Math.sin(t*1.4+i*.9+f.x*.03)*.10);
    const len=L*(.55+.45*th1);
    const bx=f.x, by=f.y;
    const a2=ang+swirl;
    const nx=Math.cos(ang+1.5708), ny=Math.sin(ang+1.5708);
    const px2=Math.cos(a2+1.5708), py2=Math.sin(a2+1.5708);
    const w=w0*(.55+.45*len/L);
    const rr=w*.72, r2=rr*.55;
    const cx2=bx+Math.cos(a2)*Math.max(1,len-rr), cy2=by+Math.sin(a2)*Math.max(1,len-rr);
    const mx=bx+Math.cos(ang+swirl*.35)*len*.5, my=by+Math.sin(ang+swirl*.35)*len*.5;
    const outer=th2;                                   // longer, lower blades get the darker shade
    g.fillStyle='rgba('+(52+24*outer|0)+','+(126+26*(1-outer)|0)+',58,.97)';
    g.beginPath();g.moveTo(bx,by);
    g.quadraticCurveTo(mx-nx*w,my-ny*w,cx2-px2*rr,cy2-py2*rr);
    g.arc(cx2,cy2,rr,a2-1.5708,a2+1.5708,false);
    g.quadraticCurveTo(mx+nx*w,my+ny*w,bx,by);
    g.closePath();g.fill();
    g.strokeStyle='rgba(24,66,32,.85)';g.lineWidth=.55;g.stroke();
    // lighter inner vane, narrower and set toward the lit side
    const w2=w*.5;
    g.fillStyle='rgba('+(86+46*outer|0)+','+(168+44*(1-outer)|0)+',72,.92)';
    g.beginPath();g.moveTo(bx,by);
    g.quadraticCurveTo(mx*.95-nx*w2,my*.95-ny*w2,cx2-px2*r2,cy2-py2*r2);
    g.arc(cx2,cy2,r2,a2-1.5708,a2+1.5708,false);
    g.quadraticCurveTo(mx*.95+nx*w2,my*.95+ny*w2,bx,by);
    g.closePath();g.fill();
    // lit edge glint
    g.strokeStyle='rgba(214,246,162,'+(0.40+0.40*(1-outer)).toFixed(2)+')';
    g.lineWidth=.5;
    g.beginPath();g.moveTo(bx,by);
    g.quadraticCurveTo(mx-nx*w*.72,my-ny*w*.72,cx2+Math.cos(a2)*rr,cy2+Math.sin(a2)*rr);g.stroke();
  }
  // young centre shoots: short, pale blades still unfurling over the older rosette
  const m=FEAT.plantGrowth?(k<.35?1:2):2;
  for(let i=0;i<m;i++){
    const ang=rot+.7+i*2.3+Math.sin(t*1.8+i*2.1+f.x*.04)*.14;
    const len=L*(.24+.09*i);
    const sw2=.18*Math.sin(i*2.7+h2*6.28);
    const tx=f.x+Math.cos(ang+sw2)*len, ty=f.y+Math.sin(ang+sw2)*len;
    const mx=f.x+Math.cos(ang+sw2*.4)*len*.55, my=f.y+Math.sin(ang+sw2*.4)*len*.55;
    const nx=Math.cos(ang+1.5708), ny=Math.sin(ang+1.5708), w=w0*.36*(.55+.45*len/L);
    g.fillStyle='rgba(120,188,92,.95)';
    g.beginPath();g.moveTo(f.x,f.y);
    g.quadraticCurveTo(mx+nx*w,my+ny*w,tx,ty);
    g.quadraticCurveTo(mx-nx*w*.9,my-ny*w*.9,f.x,f.y);
    g.fill();
    g.strokeStyle='rgba(40,92,44,.8)';g.lineWidth=.45;g.stroke();
    g.strokeStyle='rgba(226,250,178,.65)';g.lineWidth=.45;
    g.beginPath();g.moveTo(f.x,f.y);
    g.quadraticCurveTo(mx-nx*w*.6,my-ny*w*.6,tx,ty);g.stroke();
  }
  // stored nutrient compounds: up to three small beads around the crown, coloured like the
  // molecule each one is made from (amino acids, nucleotides, lipids) and sized by its energy
  if(FEAT.plantNutrients&&f.cmp){
    const nutCap=PRM.plant*CFG.PLANT_NUT_SHARE;
    if(nutCap>0){
      const byE=PLANT_CMP.map((idx,ci)=>(f.cmp[ci]||0)*MOL_E[idx]*CFG.MOL_EDEN);
      if(byE[0]+byE[1]+byE[2]>0.05){
        g.save();
        for(let ci=0;ci<3;ci++){
          const ce=byE[ci];if(ce<0.08)continue;
          const frac=Math.min(1,ce/(nutCap*.5)),ang=rot+ci*2.094+0.6,rr=3.2+1.2*k;
          const bx2=f.x+Math.cos(ang)*rr,by2=f.y+Math.sin(ang)*rr;
          g.globalAlpha=.35+.55*frac;g.fillStyle=MOL_COL[PLANT_CMP[ci]];
          g.beginPath();g.arc(bx2,by2,.8+1.1*frac,0,6.28);g.fill();
          g.globalAlpha=.85;g.strokeStyle='rgba(255,255,255,.65)';g.lineWidth=.45;g.stroke();
        }
        g.restore();
      }
    }
  }
}
// Carrion: a ragged dead-cell remnant with pale debris inside.
function drawCarrion(f){
  g.fillStyle='rgba(180,88,95,.92)';
  blobPath(f.x,f.y,3.6,7,f.x*.7+f.y*.3,.16);g.fill();
  g.strokeStyle='rgba(95,35,44,.8)';g.lineWidth=1;
  blobPath(f.x,f.y,3.6,7,f.x*.7+f.y*.3,.16);g.stroke();
  g.fillStyle='rgba(240,190,180,.55)';
  g.beginPath();g.arc(f.x-1,f.y-.6,1.1,0,6.28);g.fill();
  g.beginPath();g.arc(f.x+1.2,f.y+.9,.8,0,6.28);g.fill();
}
// Parasites: a small purple flagellate with pili and a feeding tube into its host.
function drawParasite(p,now){
  const t=now/1000;
  if(p.host&&cells.includes(p.host)){
    const mx=(p.x+p.host.x)/2+Math.sin(t*2+p.a)*4,my=(p.y+p.host.y)/2+Math.cos(t*2+p.a)*4;
    g.strokeStyle='rgba(226,110,220,.45)';g.lineWidth=1.2;
    g.beginPath();g.moveTo(p.x,p.y);g.quadraticCurveTo(mx,my,p.host.x,p.host.y);g.stroke();
  }
  g.save();g.translate(p.x,p.y);g.rotate(p.a);
  g.strokeStyle='rgba(226,150,235,.85)';g.lineWidth=1.1;g.lineCap='round';
  for(let i=0;i<3;i++){
    const yy=(i-1)*2.4,w=Math.sin(t*7+i*2)*2.4;
    g.beginPath();g.moveTo(-4,yy);g.quadraticCurveTo(-8,yy+w,-12.5,yy+w*.4);g.stroke();
  }
  g.strokeStyle='rgba(255,205,255,.6)';g.lineWidth=.9;
  for(let i=0;i<5;i++){const xx=-3+i*1.8;
    g.beginPath();g.moveTo(xx,-3);g.lineTo(xx+.6,-4.8);g.moveTo(xx,3);g.lineTo(xx+.6,4.8);g.stroke();
  }
  g.fillStyle='#b026d3';g.beginPath();g.ellipse(0,0,5.2,3.4,0,0,6.28);g.fill();
  g.strokeStyle='rgba(255,205,255,.85)';g.lineWidth=1;g.beginPath();g.ellipse(0,0,5.2,3.4,0,0,6.28);g.stroke();
  g.fillStyle='rgba(58,8,78,.85)';g.beginPath();g.ellipse(0,0,1.9,1.4,0,0,6.28);g.fill();
  g.restore();
}
// --- Day/night sky (read-only) ---------------------------------------------------------------
// A visible sun, moon and starlit dark, driven by the same dayT the simulation uses. This reads
// dayT and never writes it, and never touches the seeded rnd() stream (hash-based star positions,
// fixed ray angles): drawing stays a pure function of (W, H, dayT, now).
function skyGrad(x0,y0,r0,x1,y1,r1,stops){
  // Guarded gradient builder: the harness canvas stub returns undefined for createRadialGradient.
  try{
    const gr=g.createRadialGradient(x0,y0,r0,x1,y1,r1);
    if(!gr||typeof gr.addColorStop!=='function')return null;
    for(const s of stops)gr.addColorStop(s[0],s[1]);
    return gr
  }catch(e){return null}
}
function drawSky(now){
  const L=FEAT.dayNight?CFG.DAY_LIGHT:1;
  const p=FEAT.dayNight?(dayT/CFG.DAY_LEN)%1:0.25;
  const day=p<L;
  const t=day?(L>0?p/L:0):((p-L)/(1-L||1));
  const el=day?Math.sin(Math.PI*Math.max(0,Math.min(1,t))):0;
  const nel=day?0:Math.sin(Math.PI*Math.max(0,Math.min(1,t)));
  const h=day?el:-nel;                                     // sun height: + by day, − by night
  const amt=Math.max(0,Math.min(1,h*2.4));                 // 0 at the horizon, 1 in full day
  const ngt=Math.max(0,Math.min(1,-h*2.4));                // 0 at the horizon, 1 in deep night
  skyAmt=FEAT.dayNight?amt:0;                              // daylight level, read by draw() for foreground lift
  const R0=Math.min(W,H);
  g.fillStyle='#06201f';g.fillRect(0,0,W,H);
  if(!FEAT.dayNight){
    // day/night off: a still, evenly lit field
    g.fillStyle='rgba(90,180,170,.07)';g.fillRect(0,0,W,H);return
  }
  if(day){
    // daylight: a bright blue sky fades in over the dark field as the sun rises, then one smooth
    // radial pool of soft light from above. The harness canvas stub has no usable
    // createRadialGradient, so the gradient is guarded and falls back to a flat wash.
    // deeper than sky-blue so green plants, pale cells and molecule dots keep their contrast
    g.fillStyle='rgba(18,104,176,'+(0.95*amt).toFixed(4)+')';g.fillRect(0,0,W,H);
    const pool=Math.max(W,H)*0.92;
    const gl=skyGrad(W*0.5,H*0.16,0,W*0.5,H*0.16,pool,[
      [0,'rgba(150,205,255,'+(0.26*amt).toFixed(4)+')'],
      [0.42,'rgba(22,112,185,'+(0.12*amt).toFixed(4)+')'],
      [1,'rgba(0,0,0,0)']]);
    if(gl){g.fillStyle=gl;g.fillRect(0,0,W,H)}
    else{g.fillStyle='rgba(22,112,185,'+(0.25*amt).toFixed(4)+')';g.fillRect(0,0,W,H)}
    // the sun sweeps from fully off the left edge to fully off the right edge over the day,
    // sliding in and out instead of popping into existence; no duplicate on the far side
    const r=Math.max(7,R0*0.052);
    const cx=-r+(W+2*r)*t,cy=H*(0.50-0.38*el);
    // colour follows elevation: bright red at the horizon, bright orange on the way up,
    // bright yellow high in the sky (dawn reads red→orange→yellow, sunset the reverse)
    // colour ramp tied to the horizontal edge crossing (centre travelling from -r to +r):
    // bright red as the orb first appears, bright orange a third of the way across the edge,
    // fully bright yellow the moment it has cleared the horizon — mirrored at sunset
    const tin=Math.min(.45,r/(W+2*r));
    const k=Math.max(0,Math.min(1,Math.min(t,1-t)/tin));
    const mix3=(A,B,f)=>[A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f,A[2]+(B[2]-A[2])*f];
    const rgbf=(a,al)=>'rgba('+Math.round(a[0])+','+Math.round(a[1])+','+Math.round(a[2])+','+al+')';
    const su=Math.min(1,k*3);
    const su2=Math.max(0,Math.min(1,(k-1/3)/(2/3)));
    const sunC=su<1?mix3([255,58,36],[255,140,30],su):mix3([255,140,30],[255,215,92],su2);
    // the DISC stays fully opaque at the horizon (it arrives already bright red), but the
    // surrounding radiance eases in and out over the pass ends instead of switching like a lamp
    const env=Math.max(0,Math.min(1,Math.min(t,1-t)/0.08));
    g.save();
    // twilight warmth near the horizon at dawn and dusk, tinted with the sun's own colour
    if(amt<1){
      const tw=1-amt;
      const tg=skyGrad(cx,cy,0,cx,cy,r*9,[[0,rgbf(sunC,(0.32*tw*env).toFixed(4))],[1,'rgba(0,0,0,0)']]);
      if(tg){g.fillStyle=tg;g.fillRect(0,0,W,H)}
    }
    // soft corona (gradient when available, gentle flat halo fallback), then disc
    const cHot=mix3(sunC,[255,246,222],.5),cMid=mix3(sunC,[255,236,196],.28);
    const cg=env>0?skyGrad(cx,cy,0,cx,cy,r*5.2,[
      [0,rgbf(cHot,(0.40+0.18*amt)*env)],
      [0.4,rgbf(cMid,(0.18+0.08*amt)*env)],
      [1,rgbf(sunC,'0')]]):null;
    if(cg){g.fillStyle=cg;g.beginPath();g.arc(cx,cy,r*5.2,0,6.2832);g.fill()}
    else if(env>0){g.fillStyle=rgbf(cMid,(0.14+0.08*amt)*env);g.beginPath();g.arc(cx,cy,r*3.2,0,6.2832);g.fill()}
    // slowly turning rays
    g.strokeStyle=rgbf(mix3(sunC,[255,240,196],.3),(0.20+0.22*amt)*env);g.lineWidth=1.2;
    for(let i=0;i<12;i++){
      const a=i*0.5236+now*0.00012, l0=r*(1.45+0.18*(i%2)), l1=r*(2.1+0.5*(i%3)/2);
      g.beginPath();g.moveTo(cx+Math.cos(a)*l0,cy+Math.sin(a)*l0);g.lineTo(cx+Math.cos(a)*l1,cy+Math.sin(a)*l1);g.stroke();
    }
    g.fillStyle=rgbf(sunC,1);g.beginPath();g.arc(cx,cy,r,0,6.2832);g.fill();
    g.fillStyle=rgbf(mix3(sunC,[255,250,235],.8),'.75');g.beginPath();g.arc(cx-r*0.25,cy-r*0.25,r*0.45,0,6.2832);g.fill();
    g.restore();
  }
  // night darkening fades in as the sun sinks and back out toward dawn (no hard switch)
  if(ngt>0){
    g.fillStyle='rgba(2,9,24,'+((0.34+0.10*nel)*ngt).toFixed(4)+')';g.fillRect(0,0,W,H);
    g.fillStyle='rgba(4,14,32,'+(0.28*ngt).toFixed(4)+')';g.fillRect(0,0,W,H*0.55);
  }
  if(!day&&ngt>0){
    // fixed stars (hash positions, twinkle from now), fading with the night
    for(let i=0;i<46;i++){
      const hx=Math.abs(Math.sin(i*12.9898+1.7)*43758.5453)%1,hy=Math.abs(Math.sin(i*78.233+4.1)*12543.853)%1;
      const sx=8+hx*(W-16),sy=6+hy*(H*0.55),sr=0.6+((i*7)%5)*0.2;
      const tw=(0.30+0.55*Math.abs(Math.sin(now*0.0011+i*1.7)))*ngt;
      g.fillStyle='rgba(214,232,255,'+tw.toFixed(3)+')';g.beginPath();g.arc(sx,sy,sr,0,6.2832);g.fill();
    }
    // moon on its own arc, sweeping fully off one edge and in from the other, no duplicate
    const mr=Math.max(6,R0*0.042);
    const mx=-mr+(W+2*mr)*t,my=H*(0.46-0.33*nel);
    const msf=Math.max(0,Math.min(1,t/0.08,(1-t)/0.08));
    g.save();g.globalAlpha=ngt*msf;
    const mg=skyGrad(mx,my,0,mx,my,mr*4.4,[[0,'rgba(196,220,250,.24)'],[0.45,'rgba(170,200,235,.09)'],[1,'rgba(170,200,235,0)']]);
    if(mg){g.fillStyle=mg;g.beginPath();g.arc(mx,my,mr*4.4,0,6.2832);g.fill()}
    else{g.fillStyle='rgba(190,215,245,.10)';g.beginPath();g.arc(mx,my,mr*2.2,0,6.2832);g.fill()}
    g.fillStyle='#d9e6f5';g.beginPath();g.arc(mx,my,mr,0,6.2832);g.fill();
    g.fillStyle='rgba(120,146,175,.55)';
    g.beginPath();g.arc(mx-mr*0.3,my-mr*0.2,mr*0.24,0,6.2832);g.fill();
    g.beginPath();g.arc(mx+mr*0.28,my+mr*0.3,mr*0.17,0,6.2832);g.fill();
    g.beginPath();g.arc(mx+mr*0.12,my-mr*0.42,mr*0.12,0,6.2832);g.fill();
    g.restore();
  }
}
function draw(){
  const now=performance.now();
  g.clearRect(0,0,W,H);g.lineCap='butt';
  drawSky(now);
  // in daylight the foreground lifts (brighter, more saturated) so dots, plants and cells
  // stand out from the blue sky; night keeps the old palette. The lift is one filtered
  // composite of an offscreen layer — never a per-draw-call filter, which is what kills fps.
  const lift=skyAmt>0.02?'saturate('+(1+0.55*skyAmt).toFixed(3)+') brightness('+(1+0.30*skyAmt).toFixed(3)+') contrast('+(1+0.12*skyAmt).toFixed(3)+')':'';
  const main=g,layer=lift?fgLayer():null;
  if(layer){g=layer._x;g.clearRect(0,0,W,H)}
  else if(lift)g.filter=lift;
  if(FEAT.molecules)drawMolecules(now);
  for(const z of tox){
    const a=Math.min(.35,z.life/30);
    g.fillStyle='rgba(190,60,150,'+a+')';g.beginPath();g.arc(z.x,z.y,z.r,0,6.28);g.fill();
    g.strokeStyle='rgba(255,150,220,'+Math.min(1,a*1.3)+')';g.lineWidth=1;
    for(let i=0;i<6;i++){const th=i*1.047+z.x*.01,rr=z.r*(.25+.55*((i*3)%4)/3);
      g.beginPath();g.arc(z.x+Math.cos(th)*rr,z.y+Math.sin(th)*rr,1.5+i%3,0,6.28);g.stroke()}
  }
  for(const f of food){if(isCarrion(f))drawCarrion(f);else drawPlant(f)}
  g.strokeStyle='rgba(255,180,220,.5)';g.lineWidth=1.5;
  for(const a of cells)if(a.sk.coop)for(const b of cells)if(b!==a&&b.sk.coop&&(a.x-b.x)**2+(a.y-b.y)**2<2025){g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()}
  for(const c of cells){
    if(c.fl>0){g.fillStyle='rgba(255,255,255,'+c.fl*.5+')';g.beginPath();g.arc(c.x,c.y,rad(c)+10*(1-c.fl)+4,0,6.28);g.fill()}
    drawCellBody(c,now);
  }
  for(const p of pars)drawParasite(p,now);
  if(layer){
    g=main;g.save();g.filter=lift;g.drawImage(layer,0,0,W,H);g.restore();
  }else if(lift)g.filter='none';
}
function drawSel(){
  // A plant has no sk: it is a minimal cell {x,y,e}. Ring the living plant, not a ghost.
  if(sel&&!sel.sk){if(food.includes(sel)){g.strokeStyle='#fff';g.setLineDash([4,4]);g.lineWidth=1.5;g.beginPath();g.arc(sel.x,sel.y,12,0,6.28);g.stroke();g.setLineDash([])}return}
  if(sel&&cells.includes(sel)){g.strokeStyle='#fff';g.setLineDash([4,4]);g.lineWidth=1.5;bodyPath(sel.x,sel.y,sel.a,rad(sel)*traitsOf(sel).sizeF+8,traitsOf(sel),orgPhase(sel));g.stroke();g.setLineDash([])}}
// Readout for a plant: a special, sessile kind of cell. It has no genome or capabilities,
// only the sunlight energy it has stored and who can digest it.
function renderPlantInsp(f,bx,el){
  const sunE=f.e===undefined?PRM.plant:f.e,nutE=plantCmpE(f),e=sunE+nutE,cap=PRM.plant,k=cap>0?Math.max(0,Math.min(1,e/cap)):0;
  const alive=food.includes(f)&&!isCarrion(f);
  if(!alive){bx.innerHTML='<p>This plant has been eaten</p>';el.style.display='block';return}
  let h='<p>Plant <i>(sessile cell)</i> · energy <b>'+Math.round(e)+'</b> E'+(nutE>0.05?' (sun '+Math.round(sunE)+' + compounds '+Math.round(nutE)+')':'')+' · sun cap '+cap+' E</p>';
  if(FEAT.plantGrowth){
    const nutCap=cap*CFG.PLANT_NUT_SHARE,nutFrac=nutCap>0?Math.min(1,nutE/nutCap):0;
    const boost=FEAT.plantNutrients&&f.g?1+CFG.PLANT_NUT_BOOST*nutFrac:1;
    const stage=k<.18?'seed':k<1?'growing':'mature';
    const rate=Math.max(0,cap-CFG.PLANT_SEED)/CFG.PLANT_GROW*boost;
    h+='<p>Stage: <b>'+stage+'</b> ('+Math.round(k*100)+'% of mature) · grows in daylight at '+rate.toFixed(1)+' E/s</p>';
    if(FEAT.plantNutrients&&f.g){
      h+='<p>Plant genes: '+PLANT_GENES.map(g=>PLANT_GENE_NAME[g]+' ×'+f.g[g]).join(', ')+'</p>';
      const by=plantCmpByName(f);
      h+='<p>Stored compounds: '+PLANT_CMP_NAME.map(n=>n+' '+by[n].toFixed(1)+' E').join(', ')+' · nutrient cap '+nutCap.toFixed(0)+' E</p>';
    }
  } else h+='<p>Stage: fixed at '+cap+' E</p>';
  const eaters=['herbivore','omnivore','secondary','apex'].filter(c=>(PLANT_YIELD[c]||0)>0)
    .map(c=>CLSG[c]+((PLANT_YIELD[c]||0)<1?' (half value)':''));
  h+='<p>Eaten by: '+(eaters.length?eaters.join(', '):'no one')+'</p>';
  h+='<p>Rooted in the field: it does not move, steer, sense or reproduce by division; a seed is dropped at random in daylight.</p>';
  bx.innerHTML=h;el.style.display='block';
}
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
    if(tool==='inspect'){bx.innerHTML='<p>Inspect: tap a cell or plant in the field to read its genome, class, diet and speed.</p>';el.style.display='block'}
    else{el.style.display='none'}
    return
  }
  // A plant is selectable in inspect mode as a special kind of cell: it has no sk (no genome),
  // and is picked from `food` (plants have no v; carrion does).
  if(!sel.sk){renderPlantInsp(sel,bx,el);return}
  const alive=cells.includes(sel);
  let h='<p>'+(alive?'Generation '+sel.gn+', lineage '+lins[sel.lin].label+', energy '+Math.round(sel.e)+', levels '+lv(sel)+'/'+CFG.BUDGET:'This cell has died')+'</p>';
  const cls=diet(sel),gv=FEAT.genome?geneView(sel):null;
  h+='<p>Class: <b>'+CLSG[cls]+' '+(CLSN[cls]||cls)+'</b> <i>(lean '+sel.bias.toFixed(2)+')</i></p>';
  if(gv){
    const organs=CAPS.filter(s=>gv.cap[s]>0).map(s=>ORGAN_NAME[s]+' ×'+gv.cap[s]);
    h+='<p>Organs: '+(organs.length?organs.join(', '):'none')+'</p>';
    h+='<p>Body genes: size '+(gv.m.size+1)+'/4, shape '+(gv.m.shape+1)+'/4, frill '+(gv.m.frill+1)+'/4, pigment '+(gv.m.tint+1)+'/4</p>';
    if(sel.brain)h+='<p>Brain: '+sel.brain.h+' neurons (neural net'+(sel.sk.reason?', '+sel.sk.reason+' brain lobes':'')+')</p>';
  }
  const menu=[];
  if(eatsPlant(sel))menu.push(PLANT_YIELD[cls]<1?'plants (half value)':'plants');
  if(eatsCarrion(sel))menu.push('carrion');
  for(const k of EATS[cls])menu.push(k==='secondary'?'secondary carnivores':k==='apex'?'apex carnivores':k+'s');
  h+='<p>Eats: '+menu.join(', ')+
     (cls==='herbivore'?(FEAT.genome?' <i>(no mouth hooks: plants only)</i>':' <i>(no Predation: plants only — this lineage cannot gain it)</i>'):
      sel.sk.pred?'':' <i>(nothing by force until it has a weapon)</i>')+
     (EATS[cls].includes(cls)&&sel.sk.pred?' <i>(its own class, other lineages only)</i>':'')+'</p>';
  h+='<p>Speed: <b>'+(sel.spd?sel.spd.toFixed(0):'—')+' px/s</b> <i>(body '+(sel.spBase?sel.spBase.toFixed(0):'—')+
     (sel.why&&sel.why.length?', '+sel.why.join(', '):'')+')</i></p>';
  for(const s of CAPS){
    const l=sel.sk[s];let x;
    if(FEAT.genome){
      const al=gv?gv.cap[s]:l;
      x='<span>'+ORGAN_NAME[s]+' ×'+al+(al>=CFG.MAX?' (max)':'')+'</span>';
      if(l===0)x+=' <span>'+reqText(sel,s)+'</span>';
    }else if(l>=CFG.MAX)x='<span>max level</span>';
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
  document.getElementById('tree').innerHTML='<p>Capability tree. Lines show what unlocks what; the number is the colony\'s highest level. Each cell may hold '+CFG.BUDGET+' organ gene copies across all capabilities. Tap to close.</p>'+s+'</svg>';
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
function renderMols(){
  const el=document.getElementById('mols');if(!el)return;
  if(!FEAT.molecules){el.innerHTML='';return}
  const pick=['GLU','AMINO','LIPID','NUC','O2','CO2','NO3','PO4','WASTE','TOXIN'];
  el.innerHTML='<span style="width:100%;color:#7fb3a8">Solution · 20 species · mean concentration</span>'+
    pick.map(k=>{const s=MI[k];let v=0;for(let i=0;i<MOL_GN;i++)v+=MOL[s][i];v/=MOL_GN;
      return '<span><i style="background:'+MOL_COL[s]+'"></i>'+MOL_NAME[s]+' '+v.toFixed(3)+'</span>'}).join('');
}
function ui(){fr++;if(fr%10===0){renderInsp();renderMols();if(treeOpen)renderTree();drawChart()}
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
  if(tool==='inspect'){let b=null,bd=CFG.PICK_R*CFG.PICK_R;
    for(const c of cells){const d=(c.x-x)**2+(c.y-y)**2;if(d<bd){bd=d;b=c}}
    // Plants are inspectable too: same picker, nearest living plant within reach; carrion is skipped.
    for(const f of food){if(isCarrion(f))continue;const d=(f.x-x)**2+(f.y-y)**2;if(d<bd){bd=d;b=f}}
    // tapping empty space keeps the current selection: a stray tap should not wipe the readout
    if(b){sel=b}else{toast('tap a cell or plant to inspect it')}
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
const treeEl=document.getElementById('tree');var tr=treeEl;
const dashEl=document.getElementById('dash'),dashBtn=document.getElementById('dashBtn');var dashOpen=false;
function setDash(v){dashOpen=!!v;dashEl.classList.toggle('open',dashOpen);dashBtn.hidden=dashOpen;dashBtn.setAttribute('aria-expanded',dashOpen?'true':'false');dashEl.setAttribute('aria-hidden',dashOpen?'false':'true');if(dashOpen)drawChart()}
dashBtn.onclick=e=>{e.stopPropagation();setDash(true)};
document.getElementById('dashX').onclick=()=>setDash(false);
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
// The slot row: each slot has a player-chosen name (default "Slot N"). New opens the in-page
// dialog on whichever slot is selected ("the previous preset"): name the new preset, answer
// "Save the previous preset?" — Yes keeps it and puts the new preset in the next free position,
// No overwrites the selected slot — and tick which fields of the previous preset to carry into
// the new one (nothing ticked = factory defaults). Names live only in memory with the profiles.
const pslot=document.getElementById('pslot');
const profNames=['','','',''];
let pendingSlot=-1,pendingOld=-1;
function slotIndex(){return Math.max(0,Math.min(PROF_SLOTS-1,(pslot&&pslot.selectedIndex)|0))}
function slotLabel(i){return profNames[i]||('Slot '+(i+1))}
function refreshSlots(){
  if(pslot&&pslot.options)for(let i=0;i<PROF_SLOTS;i++)
    if(pslot.options[i])pslot.options[i].textContent=slotLabel(i);
}
// The next free position in the slot list: the first empty slot, or the slot after `from` when
// all four hold presets (the batch-19 rule).
function nextFreeSlot(from){
  let i=profiles.findIndex(p=>!p);
  if(i<0)i=(from+1)%PROF_SLOTS;
  return i;
}
// Every field a preset stores, with the checkbox id that carries it and its value in a snapshot.
const CARRY=[
  ['cbSeed',s=>s.seed===null?'—':s.seed],
  ['cbSeedRate',s=>s.params.seed],
  ['cbIfood',s=>s.params.ifood],
  ['cbCarrion',s=>s.params.carrion],
  ['cbCarcap',s=>s.params.carcap],
  ['cbPlant',s=>s.params.plant],
  ['cbPreyHerb',s=>s.params.preyHerb],
  ['cbPreyOmni',s=>s.params.preyOmni],
  ['cbPreySec',s=>s.params.preySec],
  ['cbPreyApex',s=>s.params.preyApex],
  ['cbStartN',s=>s.start.n],
  ['cbStartSpread',s=>s.start.spread],
];
const namedlg=document.getElementById('namedlg'),slotName=document.getElementById('slotName');
function closeNameDlg(){pendingSlot=-1;pendingOld=-1;if(namedlg)namedlg.classList.remove('open')}
// Open the New dialog for the selected slot `oldIdx`: the name prefills the free position the
// new preset will take on Yes, the question names the previous preset, Yes is ticked, and all
// carry-over boxes start unticked showing the previous preset's current values.
function openNameDlg(oldIdx){
  const to=nextFreeSlot(oldIdx),snap=captureProfile(oldIdx+1);
  pendingOld=oldIdx;pendingSlot=to;
  if(slotName){
    slotName.value=profNames[to]||('Slot '+(to+1));
    if(slotName.focus)slotName.focus();
    if(slotName.select)slotName.select();
  }
  const q=document.getElementById('saveQ');
  if(q)q.textContent='Save '+slotLabel(oldIdx)+' before creating the new preset?';
  const sy=document.getElementById('saveYes'),sn=document.getElementById('saveNo');
  if(sy)sy.checked=true;if(sn)sn.checked=false;
  for(const [id,val] of CARRY){
    const cb=document.getElementById(id);if(cb)cb.checked=false;
    const v=document.getElementById(id+'V');if(v)v.textContent=String(val(snap));
  }
  if(namedlg)namedlg.classList.add('open');
}
// The new preset starts at factory defaults; each ticked box copies that one field from the
// previous preset's snapshot instead.
function carriedProfile(target,snap){
  const params={};for(const k of PROF_KEYS)params[k]=SDEF_PARAM[k];
  const out={v:1,slot:target+1,seed:null,params,
    start:{n:SDEF.n,spread:SDEF.spread,food:SDEF.food}};
  if(!snap)return out;
  const on=id=>{const e=document.getElementById(id);return !!(e&&e.checked)};
  if(on('cbSeed'))out.seed=snap.seed;
  if(on('cbSeedRate'))out.params.seed=snap.params.seed;
  if(on('cbIfood')){out.params.ifood=snap.params.ifood;out.start.food=snap.start.food}
  if(on('cbCarrion'))out.params.carrion=snap.params.carrion;
  if(on('cbCarcap'))out.params.carcap=snap.params.carcap;
  if(on('cbPlant'))out.params.plant=snap.params.plant;
  if(on('cbPreyHerb'))out.params.preyHerb=snap.params.preyHerb;
  if(on('cbPreyOmni'))out.params.preyOmni=snap.params.preyOmni;
  if(on('cbPreySec'))out.params.preySec=snap.params.preySec;
  if(on('cbPreyApex'))out.params.preyApex=snap.params.preyApex;
  if(on('cbStartN'))out.start.n=snap.start.n;
  if(on('cbStartSpread'))out.start.spread=snap.start.spread;
  return out;
}
// Create: with Yes (the default) the previous preset keeps its place — and, when it already
// holds a saved preset, it is saved with the current world settings first — while the new
// preset takes the next free position. With No the new preset overwrites the selected slot.
// Either way the new slot is named, selected, left unsaved (null) and applied with the
// carried-over fields on top of factory defaults.
function createNamedSlot(oldIdx,target,rawName,saveOld,snap){
  const name=String(rawName==null?'':rawName).trim().slice(0,24)||('Slot '+(target+1));
  if(saveOld&&profiles[oldIdx]){
    profiles[oldIdx]=snap;
    if(!profNames[oldIdx])profNames[oldIdx]='Slot '+(oldIdx+1);
  }
  profNames[target]=name;
  profiles[target]=null;pslot.selectedIndex=target;
  refreshSlots();
  applyProfile(carriedProfile(target,snap));
  toast('New preset '+name);
}
// New: open the dialog on the currently selected slot; Cancel leaves everything as it was.
document.getElementById('pnew').onclick=()=>openNameDlg(slotIndex());
document.getElementById('nameForm').onsubmit=e=>{
  if(e&&e.preventDefault)e.preventDefault();
  const old=pendingOld,to=pendingSlot;closeNameDlg();
  if(old<0||to<0)return;
  const sn=document.getElementById('saveNo');
  const saveOld=!(sn&&sn.checked);
  const snap=captureProfile(old+1);
  createNamedSlot(old,saveOld?to:old,slotName?slotName.value:'',saveOld,snap);
};
document.getElementById('slotCancel').onclick=()=>closeNameDlg();
if(namedlg)namedlg.onkeydown=e=>{if(e&&e.key==='Escape')closeNameDlg()};
document.getElementById('psave').onclick=()=>{
  const i=slotIndex();profiles[i]=captureProfile(i+1);
  if(!profNames[i])profNames[i]='Slot '+(i+1);
  refreshSlots();toast('Saved '+slotLabel(i))};
document.getElementById('pload').onclick=()=>{
  const i=slotIndex();
  if(!profiles[i]){toast(slotLabel(i)+' is empty');return}
  applyProfile(profiles[i]);toast('Loaded '+slotLabel(i))};
refreshSlots();
// Boot presets (batch 34): save the default world as Slot 1, then start a new slot as a
// simplified model of a real biological system. It is "similar" because it starts from the same
// nine fields and the same founding rules; it differs in four ecological choices:
//   - a trophic pyramid: a herbivore meal is 14 E, an omnivore 20, a secondary 28, an apex 40.
//     Producers are many and small, hunters are few and large (the old table paid every class 26).
//   - standing plant biomass starts higher (40 pellets) and a mature plant is worth 24 E, while
//     new plant seeding stays at 40/min: a fuller meadow with the same colonisation rate.
//   - detritus recycles: carrion is 12 E (some energy is lost, as to decomposers) and the carrion
//     cap is 24 (a slow detritus pool, up from 14) instead of decaying instantly.
//   - five founding cells spread across the lean range instead of three: both producers and
//     hunters are present at the start, so the food web has all its levels from t=0.
// Boot is skipped when `window` is absent (the Node harness), so the deterministic defaults,
// goldens and conformance expectations are untouched. Slot 2 is left unsaved (a "new slot"),
// exactly as the New dialog leaves a new preset until the player presses Save.
function bootPresets(){
  profiles[0]=captureProfile(1);
  profNames[0]='Slot 1';
  const bio=canonProfile({v:1,slot:2,seed:null,
    params:{seed:40,carrion:12,carcap:24,ifood:40,plant:24,preyHerb:14,preyOmni:20,preySec:28,preyApex:40},
    start:{n:5,spread:START_DEF.spread,food:40}});
  profiles[1]=null;
  profNames[1]='Biological model';
  if(pslot)pslot.selectedIndex=1;
  refreshSlots();
  return bio;
}
if(typeof window!=='undefined')applyProfile(bootPresets());
init();requestAnimationFrame(loop);
