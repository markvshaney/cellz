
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
const FOODCAP=60;   // the Food tool stops adding plants here
const MAX=3,POP=70,BUDGET=12,PARCAP=12,PAR_SELF=.6,PAR_HOST=3.5,PRED_COST=8,PRED_GAIN=.9,PRED_UPKEEP=.3,SETTLE=2;
// Base energy a predator draws from one bite on each prey class. 26 is the old flat bite
// base, so the defaults reproduce the pre-box economics exactly; the setter boxes in #prey
// change it live. The prey's Defence and the biter's Predation still scale the payout.
const PREY_VALUE={herbivore:26,omnivore:26,secondary:26,apex:26};
// strike cooldown multiplier by class: a specialist killer arms itself faster than a
// scavenger, who can fall back on carrion
const STRIKE={apex:.55,secondary:.8};
// how much of a target's Defence a hunter's bite has to cut through, by class. 1 = none.
// measured by sweep (cellz_sweep_niche.js, 10 runs × 9 settings at 150 s): .85 kept more
// niches alive at the end than 1 (no piercing) or .75 (shut the substratum off too hard).
const PIERCE={apex:.5,secondary:.85};
// carrion is worth more to a secondary than to an omnivore: scavenging is that class's whole
// fallback income, and a flat 16-energy pellet could not pay for its weapon upkeep.
const CARRION_GAIN={secondary:2};
// Lineages form a family tree. `lin` on a cell is an index into `lins`; a branch gets a plain-number
// label ('1', '1.1', '1.2', '1.2.1'). Kinship is tree distance, not id equality, so a mother and the
// lineage her daughter founds still count as family (KIN_DEPTH = 1: parent, child; siblings are not kin).
const KIN_DEPTH=1;
let lins=[],lcache=new Map();
// Colour a new family with the hue furthest from every lineage already on the field, leaning
// toward `from` so a branch still reads as related. The old rule was a ±40 random walk around
// the parent, which kept every branch inside the founder's green band (measured: ten lineages all
// between hue 123 and 198), so no new colour ever appeared on screen.
function farHue(from){let hue=from,best=-1e9;
  // measure against LIVE lineages only: `lins` never shrinks (cells index into it), and against
  // 300+ dead entries every hue is within a degree of one, so a branch landed beside its parent
  const live=new Set(cells.map(c=>c.lin));
  for(let k=0;k<72;k++){
    const h=(from+k*5+R(-2,2)+720)%360;
    let near=360;
    for(const id of live){const L=lins[id];if(!L)continue;const d=Math.abs(L.hue-h);near=Math.min(near,Math.min(d,360-d))}
    const score=near-0.02*k;         // separation first, then stay near the parent
    if(score>best){best=score;hue=h}
  }
  return hue}
function newLineage(p){const P=lins[p],id=lins.length;P.kids++;
  lins.push({id,parent:p,hue:farHue(P.hue),label:P.label+'.'+P.kids,kids:0});return id}
// A player-added organism founds its own root family: two spawned cells must be able to eat each
// other, and kin never bite kin. The label keeps counting up past the three founders ('4', '5'…).
function newRoot(){const id=lins.length;
  const label=String(lins.filter(L=>L.parent===null).length+1);
  lins.push({id,parent:null,hue:farHue(R(0,360)),label,kids:0});return id}
function lindist(a,b){if(a===b)return 0;const k=a*100000+b;if(lcache.has(k))return lcache.get(k);
  const A=new Map();for(let i=0,x=a;x!==null;x=lins[x].parent,i++)A.set(x,i);
  let d=99;for(let j=0,y=b;y!==null;y=lins[y].parent,j++)if(A.has(y)){d=A.get(y)+j;break}
  lcache.set(k,d);return d}
const isKin=(a,b)=>lindist(a,b)<=KIN_DEPTH;
let cells,food,tox,pars=[],tool='food',spawnT=0,toastT=0,gen,drought=false,sel=null,fr=0,treeOpen=false,speed=.5;
// Player-tunable world knobs. `initFood` is how many pellets `init()` lays down (applies on
// Restart); `seedRate` is plants per minute spawned during play (applies live).
let initFood=20,seedRate=40;
// The rest of the player-tunable knobs. `CARRION` sets the energy in new corpses (existing
// pellets keep the value they fell with); `CARCAP` caps how many corpses lie around at once;
// `PLANT_BASE` is the base of a plant's value: max(6, PLANT_BASE + 3*Meta - 2*Pred).
let CARRION=16,CARCAP=14,PLANT_BASE=22;
// Lineage history for the chart: one sample per simulated second, last ~160 seconds, each
// `{m:{linIdx:count}, total}`. Resets with the world on Restart so old lineage indices
// cannot leak into a new run.
let hist=[],histT=0;
const COL={motil:'#9be564',sense:'#ffffff',meta:'#ffdc78',def:'#cfe8ff',pred:'#ff6b5e',coop:'#ffb4dc',reason:'#c4b0ff',tool:'#ffa94d'};
const POS={motil:[40,40],sense:[120,40],meta:[210,40],def:[295,40],pred:[80,130],coop:[150,130],reason:[230,130],tool:[230,220]};
const R=(a,b)=>a+Math.random()*(b-a);
const zero=()=>Object.fromEntries(CAPS.map(k=>[k,0]));
const lv=c=>CAPS.reduce((n,k)=>n+c.sk[k],0);
const can=(c,s)=>c.sk[s]<MAX&&lv(c)<BUDGET&&(REQ[s]||[]).every(r=>c.sk[r]>0)&&profw(c,s)>0;
const rad=c=>7+(c.sk.sense+c.sk.meta+c.sk.def+c.sk.reason)*.8;
function mk(x,y,sk,e,gn,lin,bias){const c={x,y,a:R(0,6.28),e,sk:{...sk},pr:zero(),hit:0,cd:0,gn,fl:0,lin,
  bias:bias===undefined?R(-.35,.35):bias};
  c.cls=clsFrom(dscore(c));   // a new cell starts wherever its genome points
  return c}
// Where a cell sits on the diet spectrum, from what it has actually built (and its innate lean).
// positive = predator, negative = herbivore, in between = omnivore.
const dscore=c=>c.sk.pred*1.5-(c.sk.meta+c.sk.tool)+c.bias*.6;
// Four classes now: predators come in two tiers. An apex is a hunter that has built real
// weaponry; a secondary is a predator that has paid for it in metabolism or tools and so has
// to scavenge as well.
const RANK={herbivore:0,omnivore:1,secondary:2,apex:3};
const clsFrom=d=>d>=2.5?'apex':d>=1.5?'secondary':d<=-1?'herbivore':'omnivore';
// A cell's class only ever ratchets up the spectrum, never back down. Without this an apex
// that learned Tool use (one level is enough to drop dscore from 3.0 to 2.0) silently became
// an omnivore within twenty seconds, and the two-tier predator split erased itself in play.
// Capabilities are not lost in this world, so a class once reached stays reached.
// Herbivory is a commitment, not a drift: a cell with no Predation becomes a herbivore only once its
// diet score is at or below -1 AND it holds HERB_META Metabolism levels. Until then it stays an omnivore
// with Predation still learnable. (Free drift turned 85-95% of every colony into herbivores within
// minutes, because the founder learns Metabolism first and that closed Predation for good.)
const HERB_META=3;
const diet=c=>{let w=clsFrom(dscore(c));
  if(c.sk.pred===0){if(w==='herbivore'&&c.sk.meta<HERB_META)w='omnivore';c.cls=w}   // no weapon to lose: follows its diet
  else if(RANK[w]>RANK[c.cls])c.cls=w;   // once armed, a class only ratchets up
  return c.cls};

// --- Four archetypes --------------------------------------------------------
// A cell's diet class is not a label it can walk away from: it decides which
// capabilities the cell is able to learn, and what it can eat.
//   herbivore: Defence is its strength; it never learns Predation.
//   apex     : Reasoning and Motility are its strength; Defence barely.
//   secondary: a hunter that paid for its weapon — between omnivore and apex.
//   omnivore : a spectrum position between the two ends, not a fixed profile.
// Weights also gate `can()`, so division mutations and gifts between cells
// cannot push a lineage outside its own archetype.
const PROF={
  herbivore:{def:1,meta:.85,sense:.55,coop:.5,motil:.3,reason:.1,tool:.05,pred:0},
  omnivore:{def:.56,meta:.5,sense:.58,coop:.35,motil:.65,reason:.55,tool:.3,pred:.5},
  secondary:{def:.3,meta:.3,sense:.59,coop:.27,motil:.83,reason:.8,tool:.43,pred:.8},
  apex:{def:.12,meta:.15,sense:.6,coop:.2,motil:1,reason:1,tool:.55,pred:1},
};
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
const PLANT_YIELD={herbivore:1,omnivore:1,secondary:.5,apex:0};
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
const tierOf=(c,item)=>{const p=PREF[diet(c)];return p?(p[item.sk?item.cls:(isCarrion(item)?'carrion':'plant')]??9):0};
const CLSN={herbivore:'herbivore',omnivore:'omnivore',secondary:'secondary carnivore',apex:'apex carnivore'};
// One glyph per class for the text readouts; the same silhouettes the field draws.
const CLSG={herbivore:'●',omnivore:'▲',secondary:'◆',apex:'★'};
function mkPar(x,y){return{x,y,a:R(0,6.28),e:14,host:null}}
// Add one organism of a class at the tap point. It founds a new root family (see newRoot), so a
// player can put two different classes down and actually watch one hunt the other.
function spawnCell(cls,x,y){
  if(cells.length>=POP){toast('population is at its cap');return null}
  const G=SPAWN_GENOME[cls];if(!G)return null;
  const c=mk(Math.max(10,Math.min(W-10,x)),Math.max(10,Math.min(H-10,y)),{...zero(),...G.sk},60,1,newRoot(),G.bias);
  c.cls=cls;c.fl=1;cells.push(c);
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
function init(){sel=null;
  lins=[{id:0,parent:null,hue:160,label:'1',kids:0},
        {id:1,parent:null,hue:265,label:'2',kids:0},
        {id:2,parent:null,hue:10,label:'3',kids:0}];
  cells=[-.35,0,.35].map((b,i)=>mk(W/2+(i-1)*24,H/2,zero(),60,1,i,b));
  food=[];tox=[];pars=[];gen=1;lcache=new Map();hist=[];histT=0;
  for(let i=0;i<initFood;i++)food.push({x:R(20,W-20),y:R(20,H-20)})}
// One history sample per simulated second; called from step() with the accumulated sim time.
function sample(){const m={};let total=0;for(const c of cells){m[c.lin]=(m[c.lin]||0)+1;total++}
  hist.push({m,total});if(hist.length>160)hist.shift()}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,2000)}
function divide(c,mut){
  if(cells.length>=POP)return;
  const lin=Math.random()<.06?newLineage(c.lin):c.lin;
  const k=mk(c.x+R(-6,6),c.y+R(-6,6),c.sk,c.e/2,c.gn+1,lin,Math.max(-1,Math.min(1,c.bias+R(-.14,.14))));
  if(c.sk.pred>0&&RANK[c.cls]>RANK[k.cls])k.cls=c.cls;   // a daughter is never less than what its parent earned
  if(mut&&Math.random()<.15){const s=CAPS[Math.floor(R(0,CAPS.length))];if(can(k,s)){k.sk[s]++;k.fl=1}}
  c.e/=2;gen=Math.max(gen,k.gn);cells.push(k);
}
// TODO(PRD D): the Math.max(c.e,30) floor below hands a free energy refill on every learn (economy change).
function learn(c,s){c.sk[s]++;c.pr[s]=0;c.fl=1;c.e=Math.max(c.e,30);toast(NM[s]+' learned (level '+c.sk[s]+')');divide(c,false)}
function give(a,b){const o=CAPS.filter(s=>a.sk[s]>b.sk[s]&&can(b,s));if(!o.length)return null;const s=o[Math.floor(R(0,o.length))];b.sk[s]++;b.fl=1;return s}
function step(dt){
  spawnT+=dt;
  for(const f of food){f.x=Math.max(4,Math.min(W-4,f.x));f.y=Math.max(4,Math.min(H-4,f.y))}   // field may have shrunk (inspector)
  if(!drought&&spawnT>60/seedRate&&food.filter(f=>!isCarrion(f)).length<30){spawnT=0;food.push({x:R(20,W-20),y:R(20,H-20)})}
  tox=tox.filter(z=>(z.life-=dt)>0);
  // Carrion settles for SETTLE seconds, then rots if nothing with Predation finds it.
  for(let i=food.length-1;i>=0;i--){const f=food[i];if(f.t>0)f.t-=dt;else if(isCarrion(f)){f.age=(f.age||0)+dt;if(f.age>25)food.splice(i,1)}}
  const plantsN=food.filter(f=>!isCarrion(f)).length;   // how much grazing the world is offering this frame
  for(const c of cells.slice()){
    if(c.e<=0)continue;   // killed earlier this frame (e.g. by a predator's bite): it must not take a turn
    const r=rad(c),hungry=c.e<40;
    // What this cell can digest is decided by its class, not by its capabilities: a hunter
    // crops nothing, an apex ignores carrion, an omnivore eats both. CAN_EAT_FOOD is the one
    // predicate behind eating, food targeting, and the local food count, so the inspector's
    // "Eats" line and the simulated diet cannot disagree.
    let prey=null,pd=0,preyT=9,kin=0,near=false,preyNear=false,threat=1e9,threatD=1e9,crowd=0,plantsNear=0;
    for(const f of food)if(CAN_EAT_FOOD(c,f)&&(f.x-c.x)**2+(f.y-c.y)**2<10000)plantsNear++;   // food this cell can actually eat, within 100 px
    for(const o of cells){
      if(o===c||o.e<=0)continue;
      const d=(o.x-c.x)**2+(o.y-c.y)**2;
      if(d<14400)crowd++;                                                  // rivals within 120 px
      if(canEatCell(o,c)&&d<25600&&d<threatD){threatD=d;threat=Math.sqrt(d)}  // nearest wins: compare squared with squared // something that can eat me, within 160 px
      if(d<3600){if(isKin(c.lin,o.lin))kin++;else if(canTarget(c,o))preyNear=true}
      if(c.sk.coop&&o.sk.coop&&d<2025&&c.e>o.e+15){const t=3*c.sk.coop*dt;c.e-=t;o.e+=t}
      if(d<256){
        if(c.sk.coop&&o.sk.coop){if(Math.random()<.075*dt){const x=give(c,o),y=give(o,c);if(x||y)toast('Two cells traded capabilities')}}
        else if(Math.random()<.01*dt){const s=give(o,c);if(s)toast('A cell acquired '+NM[s])}
      }
      if(canEatCell(c,o)&&d<(30+c.sk.sense*25)**2){const t=tierOf(c,o);if(t<preyT||(t===preyT&&(!prey||d<pd))){preyT=t;pd=d;prey=o}}
    }
    if(prey&&c.cd<=0&&c.e>PRED_COST&&c.e<70&&pd<(r+rad(prey)+4)**2){
      // armour softens a bite at 0.7 per Defence level: at 0.6, a Defence-2 prey made
      // every bite cost more than it returned and no predator niche could persist.
      // Hunters crack armour: an apex counts half the prey's Defence because it has no plants
      // and no carrion to fall back on; a secondary counts three quarters, so it can make a
      // slower living off armoured prey instead of being shut out of the only food it can hunt.
      const armour=prey.sk.def*(PIERCE[diet(c)]||1);
      const scale=Math.pow(.7,armour)*(1+.15*c.sk.pred);
      const dm=26*scale;
      // TODO(PRD D): payout is not limited by the prey's remaining energy (overkill pays in full),
      // and nothing caps c.e above (no energy ceiling anywhere).
      c.e-=PRED_COST;prey.e-=dm;c.e+=(PREY_VALUE[diet(prey)]??26)*scale*PRED_GAIN;prey.pr.def+=6;
      // satiation: a well-fed hunter waits longer before it strikes again, which leaves
      // prey time to recover and is what keeps both classes alive in one world.
      // A specialised killer recovers faster: an apex pays for its weapons in upkeep and has
      // no plants or carrion at all, so at the shared cooldown its income never covered that
      // upkeep and it starved out of every world but the richest.
      c.cd=(1.5+3*Math.min(1,c.e/85))*(STRIKE[diet(c)]||1);
      if(prey.e<=0)toast('A kill leaves carrion');
      if(Math.random()<.25){const s=give(prey,c);if(s)toast('Predator absorbed '+NM[s])}
    }
    c.cd-=dt;
    let want=null,tx=null;
    if(prey)want=Math.atan2(prey.y-c.y,prey.x-c.x);
    else if(c.sk.sense){const R2=(40+c.sk.sense*35)**2;let bd=R2,bt=9;for(const f of food){if(!CAN_EAT_FOOD(c,f))continue;const d=(f.x-c.x)**2+(f.y-c.y)**2;if(d>=R2)continue;const t=tierOf(c,f);if(t<bt||(t===bt&&d<bd)){bt=t;bd=d;tx=f}}if(tx)want=Math.atan2(tx.y-c.y,tx.x-c.x)}
    if(c.sk.reason)for(const z of tox){const d=Math.hypot(z.x-c.x,z.y-c.y);if(d<z.r+25){want=Math.atan2(c.y-z.y,c.x-z.x);break}}
    if(want!==null){let d=want-c.a;d=Math.atan2(Math.sin(d),Math.cos(d));c.a+=d*Math.min(1,4*dt)}else c.a+=R(-4,4)*dt;
    // Speed is not a gene alone: innate capability sets the ceiling, reserves set the
    // delivery, and the neighbourhood decides how much of it is actually used.
    //   base   = 8 + 7*Motility + 1.5*Metabolism   (what the body can do)
    //   energy = starving cells crawl, well-fed cells sprint
    //   threat = a predator in range buys flight, scaled by Motility (legs to flee with)
    //   food   = nothing nearby: search harder; plenty nearby: graze without moving
    //   crowd  = rivals jostling for the same pellets slow everyone down
    const spBase=8+7*c.sk.motil+1.5*c.sk.meta;
    let spF=1;const why=[];
    if(c.e<25){spF*=0.72;why.push('starving')}
    else if(c.e>70){spF*=1.12;why.push('full')}
    if(threat<1e9&&c.sk.motil){const f=0.35*Math.min(1,c.sk.motil/2)*(1-threat/160);if(f>0){spF*=1+f;why.push('fleeing')}}
    if(prey&&c.e<70){spF*=1.15;why.push('pursuing')}
    if(plantsNear===0){spF*=1.12;why.push('searching')}
    else if(plantsNear>3){spF*=0.92;why.push('grazing')}
    if(crowd>=6){spF*=0.82;why.push('crowded')}
    else if(crowd>=3){spF*=0.92;why.push('busy')}
    else if(crowd===0){spF*=1.05;why.push('alone')}
    const sp=spBase*Math.max(.35,Math.min(1.6,spF));
    c.spd=sp;c.why=why;c.spBase=spBase;
    c.x+=Math.cos(c.a)*sp*dt;c.y+=Math.sin(c.a)*sp*dt;
    if(c.x<6||c.x>W-6){c.a=Math.PI-c.a;c.x=Math.max(6,Math.min(W-6,c.x))}
    if(c.y<6||c.y>H-6){c.a=-c.a;c.y=Math.max(6,Math.min(H-6,c.y))}
    c.e-=(2.2*Math.pow(.72,c.sk.meta)+.3*c.sk.motil+PRED_UPKEEP*c.sk.pred)*dt;
    const reach=r+3+c.sk.tool*5;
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
      const val=isCarrion(f)?f.v*(CARRION_GAIN[diet(c)]||1):Math.max(6,PLANT_BASE+c.sk.meta*3-2*c.sk.pred)*PLANT_YIELD[diet(c)];
      c.e+=val;if(isCarrion(f)&&val>f.v)c.fl=Math.max(c.fl,.6)}}
    for(const z of tox)if((z.x-c.x)**2+(z.y-c.y)**2<z.r*z.r){c.e-=9*Math.pow(.5,c.sk.def)*dt;c.pr.def+=dt*2.2*profw(c,'def');c.pr.motil+=dt*1.5*profw(c,'motil')}
    // Learning is archetype-weighted: a herbivore builds Defence and Metabolism, a
    // hunter builds Reasoning and Motility, an omnivore sits between the two ends.
    // profw() is 0 where the archetype has no capacity, so a grazer never picks up
    // Predation no matter how hungry it gets.
    if(hungry){
      c.pr.motil+=dt*1.4*profw(c,'motil');c.pr.sense+=dt*1.4*profw(c,'sense');
      if(plantsN>4)c.pr.meta+=dt*1.4*(1-c.bias)*profw(c,'meta');        // plants about: grazing is worth learning
      // Hunting is only worth learning where it is nearly usable: a cell two levels
      // away from digesting meat would pay upkeep for a capability it cannot express.
      // The dscore>-2.5 term used to sit here and was the reason no colony ever grew a
      // predator: metabolism is learned first (plants are everywhere), which drags dscore to
      // -2 or lower before any non-kin prey exists to trigger this pressure, so the gate closed
      // in the same window that made hunting possible. profw() already returns 0 for a herbivore
      // archetype, which is the real "cannot digest meat" test.
      if(preyNear&&(plantsN<12||c.e<25))c.pr.pred+=dt*1.5*(1+c.bias)*profw(c,'pred');
    }
    // Something that can eat me is nearby: armour up, at the rate this archetype can.
    if(threat<1e9)c.pr.def+=dt*1.6*profw(c,'def');
    if(kin>=2)c.pr.coop+=dt*1.2*profw(c,'coop');
    if(c.sk.sense&&c.e>45)c.pr.reason+=dt*.6*profw(c,'reason');
    if(c.sk.reason&&plantsN<10)c.pr.tool+=dt*1.5*(1-c.bias)*profw(c,'tool');
    for(const s of CAPS)if(can(c,s)&&c.pr[s]>(8+c.sk[s]*5)/(1+.25*c.sk.reason)){learn(c,s);break}
    if(c.e>85)divide(c,true);
    if(c.fl>0)c.fl-=dt*1.5;
  }
  for(const p of pars.slice()){
    p.e-=PAR_SELF*dt;
    if(!p.host||!cells.includes(p.host)){
      let bd=400*400,h=null;
      for(const c of cells){const d=(c.x-p.x)**2+(c.y-p.y)**2;if(d<bd){bd=d;h=c}}
      p.host=h;
    }
    const h=p.host;
    if(h){
      const d=Math.hypot(h.x-p.x,h.y-p.y);
      if(d>rad(h)+9){p.a=Math.atan2(h.y-p.y,h.x-p.x);p.x+=Math.cos(p.a)*26*dt;p.y+=Math.sin(p.a)*26*dt}
      else{
        const dr=PAR_HOST*Math.pow(.5,h.sk.def)*dt;
        h.e-=dr;p.e+=dr*.8;h.pr.def+=dt*2*profw(h,'def');
        if(p.e>90&&pars.length<PARCAP&&cells.length>1){p.e/=2;pars.push(mkPar(p.x+R(-6,6),p.y+R(-6,6)))}
      }
    }
  }
  pars=pars.filter(p=>p.e>0);
  // Any death leaves carrion — starvation, toxin, a parasite, a predator's bite. One pellet
  // per corpse at the place it fell, so scavengers can live off the world's mortality rather
  // than only off clean kills.
  for(const c of cells)if(c.e<=0&&food.filter(isCarrion).length<CARCAP)food.push({x:c.x,y:c.y,v:CARRION,t:SETTLE});
  cells=cells.filter(c=>c.e>0);
  histT+=dt;while(histT>=1){histT-=1;sample()}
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
  for(const f of food){g.fillStyle=isCarrion(f)?'#b4585f':'#e8d36a';g.beginPath();g.arc(f.x,f.y,isCarrion(f)?3.2:2.6,0,6.28);g.fill()}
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
  let h='<p>'+(alive?'Generation '+sel.gn+', lineage '+lins[sel.lin].label+', energy '+Math.round(sel.e)+', levels '+lv(sel)+'/'+BUDGET:'This cell has died')+'</p>';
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
    if(l>=MAX)x='<span>max level</span>';
    else if(lv(sel)>=BUDGET)x='<span>no level budget left</span>';
    else if(can(sel,s)){const p=Math.min(100,sel.pr[s]/((8+l*5)/(1+.25*sel.sk.reason))*100);x='<u><i style="width:'+p+'%"></i></u>'}
    else x='<span>'+reqText(sel,s)+'</span>';
    h+='<div class="r"><span style="color:'+COL[s]+'">'+NM[s]+'</span><span>'+'●'.repeat(l)+'○'.repeat(MAX-l)+'</span>'+x+'</div>';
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
  document.getElementById('tree').innerHTML='<p>Capability tree. Lines show what unlocks what; the number is the colony\'s highest level. Each cell may hold '+BUDGET+' levels across all capabilities. Tap to close.</p>'+s+'</svg>';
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
    +' · seeding <b>'+seedRate+'</b>/min';
  const alive=new Map();cells.forEach(c=>alive.set(c.lin,(alive.get(c.lin)||0)+1));
  document.getElementById('lgd').innerHTML=[...alive.keys()].sort((a,b)=>a-b).map(id=>{const l=lins[id];return '<span><i style="background:hsl('+l.hue+',62%,55%)"></i>'+l.label+' '+alive.get(id)+'</span>'}).join('');
  document.getElementById('skills').textContent=cells.length?'Capabilities: '+CAPS.map(s=>NM[s].toLowerCase()+' '+t[s]).join(', '):'Press Restart to begin again.';
}
cv.addEventListener('pointerdown',e=>{
  // one pointer, one action: ignore a second finger and any mouse button but the primary
  if(e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;
  const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  if(tool==='inspect'){let b=null,bd=34*34;for(const c of cells){const d=(c.x-x)**2+(c.y-y)**2;if(d<bd){bd=d;b=c}}
    // tapping empty space keeps the current selection: a stray tap should not wipe the readout
    if(b){sel=b}else{toast('tap a cell to inspect it')}
    renderInsp();return}
  if(tool==='food'){const room=FOODCAP-food.filter(f=>!isCarrion(f)).length;   // clamp at the cap: 59 plants + 6 used to make 65
    if(room<=0)toast('plenty of food already');else for(let i=0;i<Math.min(6,room);i++)food.push({x:x+R(-18,18),y:y+R(-18,18)})}
  else if(tool==='toxin')tox.push({x,y,r:45,life:30});
  else if(tool==='par'){if(pars.length>=PARCAP)toast('parasite limit reached');else pars.push(mkPar(x,y))}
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
// Parameter panel: one number box per world knob. Each box applies as you type (clamped to its
// range) and settles to a clean value on change/blur; Start food still takes effect on Restart.
// A blank or non-numeric box is reverted rather than treated as zero.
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
bindParam('pSeed',{get:()=>seedRate,set:v=>{seedRate=Math.round(v)}});
bindParam('pIfood',{get:()=>initFood,set:v=>{initFood=Math.round(v)}});
bindParam('pCarrion',{get:()=>CARRION,set:v=>{CARRION=Math.round(v)}});
bindParam('pCarcap',{get:()=>CARCAP,set:v=>{CARCAP=Math.round(v)}});
bindParam('pPlant',{get:()=>PLANT_BASE,set:v=>{PLANT_BASE=Math.round(v)}});
for(const k of ['herbivore','omnivore','secondary','apex'])
  bindParam('pPrey'+({herbivore:'Herb',omnivore:'Omni',secondary:'Sec',apex:'Apex'})[k],
    {get:()=>PREY_VALUE[k],set:v=>{PREY_VALUE[k]=Math.round(v)}});
init();requestAnimationFrame(loop);
