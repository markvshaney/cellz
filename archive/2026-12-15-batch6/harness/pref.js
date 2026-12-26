// Omnivore food preference: plants > herbivore > non-lineage omnivore > carrion.
//  A) tierOf ranks the four foods in that order for an omnivore and flattens for others.
//  B) in reach, a plant beside a corpse is eaten and the corpse is left.
//  C) with no higher tier in reach, carrion is eaten (the preference is not a ban).
//  D) steering: a far plant beats a near corpse; a far herbivore beats a near omnivore.
//  E) a class without a menu is untouched: a secondary still eats reachable carrion.
const fs=require('fs'), vm=require('vm');
const src=fs.readFileSync(require('path').join(__dirname,'cellz.js'),'utf8').replace('init();requestAnimationFrame(loop);',
 `init(); globalThis.__api={step:(dt)=>step(dt),init,mk,zero,diet,rad,tierOf,canEatCell,CAN_EAT_FOOD,eatsCarrion,eatsPlant,
    get cells(){return cells},set cells(v){cells=v},get food(){return food},set food(v){food=v},
    get tox(){return tox},set tox(v){tox=v},get pars(){return pars},set pars(v){pars=v}};`);
const noop=()=>{}; const fakeCtx=()=>new Proxy({},{get:(t,p)=>p in t?t[p]:noop,set:(t,p,v)=>{t[p]=v;return true}});
const el=()=>({style:{},classList:{add:noop,remove:noop,toggle:noop},addEventListener:noop,getContext:fakeCtx,
  getBoundingClientRect:()=>({width:390,height:620,left:0,top:0}),set innerHTML(v){},get innerHTML(){return ''},dataset:{},textContent:''});
const sb={document:{getElementById:el,querySelectorAll:()=>[]},addEventListener:noop,requestAnimationFrame:noop,
  devicePixelRatio:2,performance:{now:()=>0},Math,Object,Set,Proxy,console,setTimeout:noop,clearTimeout:noop,Date};
sb.globalThis=sb; vm.createContext(sb); vm.runInContext(src,sb);
const A=sb.__api,{mk,zero,step,diet,tierOf,CAN_EAT_FOOD,eatsCarrion,eatsPlant}=A,DT=1/60;
let pass=0,fail=0;
const t=(n,ok,x='')=>{ok?pass++:fail++;console.log((ok?'PASS  ':'FAIL  ')+n+(x?'  ('+x+')':''))};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

const OMNI={meta:1,pred:1,sense:1};
const OMNI_S3={meta:1,pred:1,sense:3};
// A class needs the ratchet's Metabolism commitment to read as a herbivore, not just a lean score.
const HERB={meta:3,def:1};
const SEC={pred:2,meta:1,sense:1};
const plant=(x,y)=>({x,y});
const corpse=(x,y)=>({x,y,v:16,t:0});

// A) the ordering itself, read off the live predicate
A.init();A.tox=[];A.pars=[];A.food=[];
const oc=mk(200,300,{...zero(),...OMNI},60,1,0);
const hc=mk(200,300,{...zero(),...HERB},60,1,1);
const oc2=mk(200,300,{...zero(),...OMNI},60,1,2);
const pl=plant(200,300), ca=corpse(200,300);
const order=[tierOf(oc,pl),tierOf(oc,hc),tierOf(oc,oc2),tierOf(oc,ca)];
t('omnivore tier order is plant < herbivore < omnivore < carrion', JSON.stringify(order)==='[0,1,2,3]', JSON.stringify(order));
const sc=mk(200,300,{...zero(),...SEC},60,1,1);
const sc2=mk(200,300,{...zero(),...SEC},60,1,2);
const sOrder=[tierOf(sc,hc),tierOf(sc,oc),tierOf(sc,sc2),tierOf(sc,ca)];
t('secondary tier order is herbivore < omnivore < secondary < carrion',
  JSON.stringify(sOrder)==='[1,2,3,4]', JSON.stringify(sOrder)+' (plant fallback: '+tierOf(sc,pl)+')');

// A2) the apex ordering
A.init();A.tox=[];A.pars=[];A.food=[];
const ac=mk(200,300,{...zero(),pred:2,motil:1,sense:1},60,1,0);
const aOrder=[tierOf(ac,hc),tierOf(ac,oc),tierOf(ac,sc),tierOf(ac,mk(200,300,{...zero(),pred:2,motil:1,sense:1},60,1,2))];
t('apex tier order is herbivore < omnivore < secondary < apex', JSON.stringify(aOrder.slice(0,3))==='[1,2,3]' && aOrder[3]>=4,
  JSON.stringify(aOrder));

// B) both in reach: the plant goes, the corpse stays
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const b=mk(200,300,{...zero(),...OMNI},60,1,0);A.cells=[b];
A.food=[plant(200,307),corpse(206,300)];
  const r0=A.food.length; step(DT);
t('a plant in reach is eaten before a corpse in reach',
  A.food.length===1 && !!A.food[0].v, 'left: '+(A.food[0]? (A.food[0].v?'carrion':'plant') : 'nothing'));

// C) corpse alone in reach is still eaten
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const c=mk(200,300,{...zero(),...OMNI},60,1,0);A.cells=[c];
A.food=[corpse(203,300)];
step(DT);
t('with nothing better in reach, carrion is eaten', A.food.length===0);

// D1) steering: near corpse vs far plant, both inside the sense radius
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const s1=mk(60,300,{...zero(),...OMNI_S3},60,1,0);s1.a=0;A.cells=[s1];
A.food=[plant(170,300),corpse(30,300)];
for(let i=0;i<15;i++)step(DT);
t('an omnivore swims at a far plant over a nearer corpse', Math.abs(wrap(s1.a))<0.15,
  'heading '+(wrap(s1.a)*180/Math.PI).toFixed(1)+'° (plant ahead, corpse behind)');

// D2) steering: near other-lineage omnivore vs far herbivore
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const s2=mk(150,300,{...zero(),...OMNI_S3},60,1,0);s2.a=0;
const farHerb=mk(240,300,{...zero(),...HERB},60,1,1);
const nearOmni=mk(90,300,{...zero(),...OMNI_S3},60,1,2);
A.cells=[s2,farHerb,nearOmni];
for(let i=0;i<15;i++)step(DT);
t('an omnivore locks a far herbivore over a nearer rival omnivore', Math.cos(wrap(s2.a))>0.8,
  'heading '+(wrap(s2.a)*180/Math.PI).toFixed(1)+'° (herbivore ahead, rival behind)');

// E) a herbivore is untouched by the omnivore's menu: plant goes, corpse is refused
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const s3=mk(200,300,{...zero(),...HERB},60,1,1);A.cells=[s3];
A.food=[plant(200,306),corpse(205,300)];
step(DT);
t('a herbivore eats the plant and refuses the corpse (no preference leaks out of the omnivore)',
  A.food.length===1 && !!A.food[0].v, 'left: '+(A.food[0]?(A.food[0].v?'carrion':'plant'):'nothing'));

// F) apex steering: near secondary vs far herbivore
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const f1=mk(60,300,{...zero(),pred:2,motil:1,sense:3},70,1,0);f1.a=0;
const fHerb=mk(170,300,{...zero(),...HERB},70,1,1);
const fSec=mk(90,300,{...zero(),...SEC},70,1,2);
A.cells=[f1,fHerb,fSec];
for(let i=0;i<15;i++)step(DT);
t('an apex swims at a far herbivore over a nearer secondary', Math.abs(wrap(f1.a))<0.15,
  'heading '+(wrap(f1.a)*180/Math.PI).toFixed(1)+'° (herbivore ahead, secondary behind)');

// G) apex steering: near rival apex vs far secondary
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const f2=mk(150,300,{...zero(),pred:2,motil:1,sense:3},70,1,0);f2.a=0;
const farSec=mk(250,300,{...zero(),...SEC},70,1,1);
const nearApex=mk(110,300,{...zero(),pred:2,motil:1,sense:3},70,1,2);
A.cells=[f2,farSec,nearApex];
for(let i=0;i<15;i++)step(DT);
t('an apex prefers a far secondary over a nearer rival apex', Math.cos(wrap(f2.a))>0.8,
  'heading '+(wrap(f2.a)*180/Math.PI).toFixed(1)+'° (secondary ahead, rival behind)');

// H) secondary steering: near corpse vs far herbivore
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const h1=mk(60,300,{...zero(),pred:2,meta:1,sense:3},60,1,0);h1.a=0;
const hHerb=mk(150,300,{...zero(),...HERB},60,1,1);
A.cells=[h1,hHerb];
A.food=[corpse(20,300)];
for(let i=0;i<15;i++)step(DT);
t('a secondary swims at a far herbivore over a nearer corpse', Math.abs(wrap(h1.a))<0.2,
  'heading '+(wrap(h1.a)*180/Math.PI).toFixed(1)+'° (herbivore ahead, corpse behind)');

// I) secondary eating: carrion outranks a plant that is also in reach (plants are off its list)
A.init();A.tox=[];A.pars=[];A.food=[];A.cells=[];
const h2=mk(200,300,{...zero(),pred:2,meta:1,sense:3},60,1,0);h2.a=0;A.cells=[h2];
A.food=[corpse(206,300),plant(200,307)];
step(DT);
t('a secondary eats the corpse and leaves the plant beside it',
  A.food.length===1 && !A.food[0].v, 'left: '+(A.food[0]?(A.food[0].v?'carrion':'plant'):'nothing'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
