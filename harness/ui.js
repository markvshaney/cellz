// Checks the bottom data panel: the parameter entry boxes, the richer info line, the lineage
// legend, and the per-second lineage history that feeds the chart.
const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(require('path').join(__dirname,'..','cellz-game.html'),'utf8');
const src=html.match(/<script>([\s\S]*)<\/script>/)[1];
const hook=src.replace('init();requestAnimationFrame(loop);',
  'init();globalThis.__api={init,step:(dt)=>step(dt),ui,sample,drawChart,draw,drawSel,mkPar,spawnCell,SPAWN,POP:CFG.POP,'+
  'P:PRM,START,PARAMS,readParams,writeParams,captureProfile,applyProfile,profileJSON,profileFromJSON,getProfiles:()=>profiles,'+
  'slotLabel,slotIndex,openNameDlg,closeNameDlg,createNamedSlot,carriedProfile,nextFreeSlot,'+
  'getProfNames:()=>profNames,getPendingSlot:()=>pendingSlot,getPendingOld:()=>pendingOld,'+
  'setInitFood:v=>{PRM.ifood=v},setSeedRate:v=>{PRM.seed=v},setCarrion:v=>{PRM.carrion=v},'+
  'setCarcap:v=>{PRM.carcap=v},setPlant:v=>{PRM.plant=v},setCells:v=>{cells=v},setFood:v=>{food=v},'+
  'setTool:v=>{tool=v},getTool:()=>tool,getLins:()=>lins,diet,zero,mk,PREY_VALUE,'+
  'getPrey:()=>PREY_VALUE,setSel:v=>{sel=v},renderInsp,getPars:()=>pars,setPars:v=>{pars=v},PARCAP:CFG.PARCAP,FOODCAP:CFG.FOODCAP,newRoot,newLineage,'+
  'getFood:()=>food,getHist:()=>hist,getCells:()=>cells,getInitFood:()=>PRM.ifood,setSeed,getSeed,'+
  'getSeedRate:()=>PRM.seed,getCarrion:()=>PRM.carrion,getCarcap:()=>PRM.carcap,getPlant:()=>PRM.plant,'+
  'getGen:()=>gen,getSel:()=>sel,getEcon:()=>econCheck(),setDrought:v=>{drought=v},getDrought:()=>drought}');
if(hook===src)throw new Error('export hook did not match');

const els=new Map();
const noop=()=>{};
function el(id){
  if(els.has(id))return els.get(id);
  // min/max come from the shipped markup, so bindParam clamps against the real attributes
  const tag=new RegExp('<input id="'+id+'"[^>]*>').exec(html),attr=n=>{const m=tag&&new RegExp(' '+n+'="([^"]*)"').exec(tag[0]);return m?m[1]:''};
  const e={id,min:attr('min'),max:attr('max'),style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
    dataset:{},textContent:'',_html:'',width:0,height:0,
    get innerHTML(){return this._html},set innerHTML(v){this._html=String(v)},
    _h:{},addEventListener(t,f){this._h[t]=f},
    getContext:()=>new Proxy({},{get:(t,p)=>p in t?t[p]:noop,set:(t,p,v)=>{t[p]=v;return true}}),
    getBoundingClientRect:()=>({left:0,top:0,width:390,height:54})};
  els.set(id,e);return e;
}
const sb={document:{getElementById:el,querySelectorAll:()=>[]},addEventListener:noop,
  requestAnimationFrame:noop,devicePixelRatio:2,performance:{now:()=>0},Math,Object,Set,Map,Proxy,
  Float32Array,console,setTimeout:noop,clearTimeout:noop,Date,Array,
  ResizeObserver:function(){this.observe=noop}};
sb.globalThis=sb;vm.createContext(sb);vm.runInContext(hook,sb);
const A=sb.__api;
let pass=0,fail=0;
function t(name,cond,got){if(cond){pass++}else{fail++;console.log('FAIL '+name+' — got '+JSON.stringify(got))}}
const plants=()=>A.getFood().filter(f=>!f.v).length;

// 1. initFood controls the starting pellet count
A.setInitFood(0);A.init();
t('initFood=0 seeds no plants',plants()===0,plants());
A.setInitFood(35);A.init();
t('initFood=35 seeds 35 plants',plants()===35,plants());

// 2. seeding rate is live: 120/min = one every 0.5 s, 5/min = one every 12 s
A.setInitFood(0);A.init();A.setCells([]);A.setSeedRate(120);
for(let i=0;i<10;i++)A.step(.1);
t('seeding 120/min adds plants within 1s',plants()>=1,plants());
A.setInitFood(0);A.init();A.setCells([]);A.setSeedRate(5);
for(let i=0;i<10;i++)A.step(.1);
t('seeding 5/min spawns nothing in 1s',plants()===0,plants());

// 2b. the parameter boxes are wired to the world knobs (input event applies live)
const box=(id,v)=>{const e=el(id);e.value=String(v);e._h.input()};
t('Carrion box starts at 16',el('pCarrion').value===16,el('pCarrion').value);
box('pCarrion',40);
t('Carrion box sets the energy of new corpses',A.getCarrion()===40,A.getCarrion());
A.setInitFood(0);A.init();
for(const c of A.getCells())c.e=0;
A.step(.1);
const corpses=A.getFood().filter(f=>f.v);
t('a corpse carries the Carrion value',corpses.length>0&&corpses.every(f=>f.v===40),corpses.map(f=>f.v));
A.setCarcap(1);A.setInitFood(0);A.init();
for(const c of A.getCells())c.e=0;
A.step(.1);
t('Carrion cap limits corpses on the field',A.getFood().filter(f=>f.v).length===1,A.getFood().filter(f=>f.v).length);
A.setCarcap(14);A.setPlant(30);A.setInitFood(0);A.init();
const hc=A.getCells()[0];
Object.assign(hc,{e:50,x:200,y:27,bias:0,cls:'omnivore'});
A.setCells([hc]);A.setFood([{x:200,y:27}]);
const e0=hc.e;A.step(1/60);
t('Plant value sets what a plant is worth',Math.abs((hc.e-e0)-30)<0.2,(hc.e-e0).toFixed(2));
A.setPlant(22);

// 2c. prey-value boxes: a default per organism class, applied live to the bite payout
const preyGain=(v)=>{
  box('pPreyHerb',v);
  A.setInitFood(0);A.setSeedRate(0);A.init();
  const p=A.mk(200,300,{...A.zero(),sense:1,motil:1,pred:2},45,1,0,1);
  const q=A.mk(206,300,{...A.zero(),meta:3},70,1,1);
  A.setCells([p,q]);
  const e0=p.e;A.step(1/60);return p.e-e0;
};
t('the four prey boxes start at 26',['pPreyHerb','pPreyOmni','pPreySec','pPreyApex']
  .every(id=>el(id).value===26),['pPreyHerb','pPreyOmni','pPreySec','pPreyApex'].map(id=>el(id).value));
const g26=preyGain(26), g40=preyGain(40);
t('prey value 26 reproduces the old damage-based bite gain',Math.abs(g26-(26*1.3*0.9-8))<0.6,+g26.toFixed(2));
t('raising a prey value pays the predator more',g40-g26>12,+(g40-g26).toFixed(2));
t('the prey box writes the live table',A.getPrey().herbivore===40,A.getPrey().herbivore);
const pb=el('pPreyHerb');pb.min='0';pb.max='60';
box('pPreyHerb',999);
t('a prey box is clamped to its max',A.getPrey().herbivore===60,A.getPrey().herbivore);
box('pPreyHerb',0);
t('prey value 0 pays nothing for the bite',A.getPrey().herbivore===0,A.getPrey().herbivore);
box('pPreyHerb',26);
// the star box prices the one bite nothing else can make: apex on apex
box('pPreyApex',40);
A.setInitFood(0);A.setSeedRate(0);A.init();
// On a torus the two are always neighbours whichever edge they sit near, so the prey would
// bite back in the same frame; a short cooldown on the prey isolates the predator's bite.
const p2=A.mk(200,27,{...A.zero(),sense:1,motil:1,pred:2},45,1,0,1);
const q2=A.mk(206,27,{...A.zero(),pred:2},80,1,1,1);q2.cd=1;
A.setCells([p2,q2]);
const e2=p2.e;A.step(1/60);
t('the apex box prices an apex-on-apex bite',Math.abs((p2.e-e2)-(40*1.3*0.9-8))<0.7,+(p2.e-e2).toFixed(2));
box('pPreyApex',26);

// 3. history samples once per simulated second and counts every live cell
A.setInitFood(20);A.setSeedRate(40);A.init();
const nc=A.getCells().length;
for(let i=0;i<11;i++)A.step(.1);
const h=A.getHist();
t('one history sample after 1s',h.length===1,h.length);
t('sample records a non-empty population',h.length&&h[0].total>0,h[0]);
t('sample counts sum to total',h.length&&Object.values(h[0].m).reduce((a,b)=>a+b,0)===h[0].total,h[0]);

// 4. Restart clears history
A.init();
t('Restart clears history',A.getHist().length===0,A.getHist().length);

// 5. the panel renders and fills all three surfaces
A.setInitFood(20);A.setSeedRate(40);A.init();
for(let i=0;i<11;i++)A.step(.1);
A.ui();
const info=el('info')._html,lgd=el('lgd')._html;
t('info line reports plants',/plants/.test(info),info);
t('info line reports seeding',/seeding <b>40<\/b>\/min/.test(info),info);
t('legend lists every live lineage with a hue chip',/i style="background:hsl\(/.test(lgd)&&/>1 \d+<\/span>/.test(lgd),lgd);
t('skills line still renders',/Capabilities:/.test(el('skills').textContent),el('skills').textContent);
try{A.drawChart();t('drawChart runs without throwing',true)}
catch(e){t('drawChart runs without throwing',false,String(e))}

// 6. the organism buttons add a cell of that class, each in its own root family
A.setInitFood(0);A.setSeedRate(40);A.init();A.setCells([]);
for(const [key,cls] of Object.entries(A.SPAWN)){
  const c=A.spawnCell(cls,100,30);
  t('spawn '+cls+' is a '+cls+' cell',!!c&&A.diet(c)===cls,c&&A.diet(c));
  t('spawn '+cls+' starts a root lineage',!!c&&A.getLins()[c.lin].parent===null,c&&A.getLins()[c.lin]);
}
t('spawn adds one cell per call',A.getCells().length===4,A.getCells().length);
for(const c of A.getCells()){
  const total=Object.values(c.sk).reduce((a,b)=>a+b,0);
  t('spawned '+c.cls+' stays within the level budget',total<=12,total);
}
A.setCells(new Array(A.POP).fill(A.getCells()[0]));
const refused=A.spawnCell('herbivore',100,30);
t('spawn refuses at the population cap',refused===null&&A.getCells().length===A.POP,A.getCells().length);

// 7. an armed spawn button places the cell where the field is tapped
A.init();A.setCells([]);A.setTool('sec');
el('c')._h.pointerdown({clientX:120,clientY:20,isPrimary:true,pointerType:'mouse',button:0});
const tap=A.getCells()[0];
t('tapping the field with Sec armed adds a secondary there',!!tap&&tap.cls==='secondary'&&Math.abs(tap.x-120)<1e-6&&Math.abs(tap.y-20)<1e-6,tap&&[tap.cls,tap.x,tap.y]);

// 8. batch 1 regressions (2026-12-06)
const tapAt=(o={})=>el('c')._h.pointerdown({clientX:100,clientY:100,isPrimary:true,pointerType:'mouse',button:0,...o});
// 2b/3. Carrion box floor is 1, Plant box floor is 6 (the floor the payout formula already enforces)
box('pCarrion',0);t('Carrion box cannot go below 1',A.getCarrion()===1,A.getCarrion());box('pCarrion',16);
box('pPlant',0);t('Plant value box cannot go below 6',A.getPlant()===6,A.getPlant());
box('pPlant',3);t('Plant value box 3 clamps to 6',A.getPlant()===6,A.getPlant());
box('pPlant',22);
// 4. pointer filter: secondary button / second finger do nothing, the primary one acts
A.setInitFood(0);A.setSeedRate(0);A.init();A.setCells([]);A.setTool('sec');
tapAt({button:2});t('a right-button pointerdown does not place a cell',A.getCells().length===0,A.getCells().length);
tapAt({isPrimary:false,pointerType:'touch',button:0});t('a non-primary touch does not place a cell',A.getCells().length===0,A.getCells().length);
tapAt({pointerType:'touch',button:-1});t('a primary touch (button -1) does place a cell',A.getCells().length===1,A.getCells().length);
// 5. parasite tap respects PARCAP
A.setCells([A.mk(100,100,A.zero(),60,1,0,0)]);A.setPars([]);A.setTool('par');
for(let i=0;i<A.PARCAP+3;i++)tapAt();
t('parasite taps stop at PARCAP',A.getPars().length===A.PARCAP,A.getPars().length);
// 6. Food tool clamps at its cap (59 + 6 used to give 65)
A.setFood(new Array(A.FOODCAP-1).fill(0).map(()=>({x:5,y:5})));A.setTool('food');tapAt();
t('Food tap at 59 plants adds exactly one (clamped to the cap)',A.getFood().length===A.FOODCAP,A.getFood().length);
for(let i=0;i<5;i++)tapAt();
t('repeated Food taps never pass the cap',A.getFood().length===A.FOODCAP,A.getFood().length);
// 9. inspector requirement text
const predRow=()=>(/Predation<\/span>.*?<\/div>/.exec(el('insb')._html)||[''])[0];
A.setCells([]);A.setInitFood(0);A.init();
const hv=A.mk(100,100,{...A.zero(),meta:3,sense:1,motil:1},60,1,0,-.6);A.setCells([hv]);A.setSel(hv);A.renderInsp();
t('herbivore with sense+motil: Predation row says none, not "needs ?"',/none/.test(predRow())&&!/\?/.test(predRow()),predRow());
const sh=A.spawnCell('herbivore',100,100);A.setSel(sh);A.renderInsp();
t('spawn herbivore: Predation row does not promise motility',/none/.test(predRow())&&!/needs motility/.test(predRow()),predRow());
const ov=A.mk(100,100,{...A.zero(),sense:1,meta:1},60,1,0,0);A.setCells([ov]);A.setSel(ov);A.renderInsp();
t('omnivore with sense only: Predation row still says needs motility',/needs motility/.test(predRow()),predRow());

// 10. render smoke (batch 2): a throwing draw() or renderInsp() must fail the suite. One crowded world with every
// class, a parasite, toxin, plants and carrion on the field, drawn once with and once without a selection.
A.setInitFood(20);A.setSeedRate(40);A.init();
for(const k of ['herbivore','omnivore','secondary','apex'])A.spawnCell(k,120+10*['herbivore','omnivore','secondary','apex'].indexOf(k),140);
A.getPars().push(A.mkPar(150,150));
A.getFood().push({x:60,y:60,v:16,t:0});
for(let i=0;i<120;i++)A.step(1/20);
const tryRun=(f)=>{try{f();return null}catch(e){return String(e&&e.stack||e)}};
t('draw() runs without throwing',tryRun(()=>A.draw())===null,tryRun(()=>A.draw()));
A.setSel(A.getCells()[0]||null);
t('drawSel() runs without throwing',tryRun(()=>A.drawSel())===null,tryRun(()=>A.drawSel()));
t('renderInsp() runs without throwing on a live cell',tryRun(()=>A.renderInsp())===null,tryRun(()=>A.renderInsp()));
t('the inspector reads out the selected cell',/lineage/.test(el('insb')._html)&&/Class:/.test(el('insb')._html),el('insb')._html.slice(0,80));
A.setSel({...A.getCells()[0]});   // a selection that is not in `cells` = a dead cell
t('renderInsp() runs without throwing on a dead selection',tryRun(()=>A.renderInsp())===null&&/died/.test(el('insb')._html),el('insb')._html.slice(0,80));
t('ui() runs without throwing',tryRun(()=>A.ui())===null,tryRun(()=>A.ui()));


// 10b. the #econ row (batch 4): one compact line of net E/s per class under the field.
A.setCells([]);A.setFood([]);A.setPars([]);A.setSel(null);
A.setInitFood(0);A.setSeedRate(0);A.init();
A.setCells([A.mk(100,100,{...A.zero(),meta:1},60,1,0,0)]);
for(let i=0;i<40;i++)A.step(1/20);
A.ui();
const econTxt=el('econTxt').textContent;
t('#econ draws one glyph per class and a trailing window label',
  /^● .*(  ▲ .*)(  ◆ .*)(  ★ .*)  E\/s 30s$/.test(econTxt),econTxt);
t('#econ shows — for a class that is absent',/★ —/.test(econTxt),econTxt);
t('#econ is a flex:none row that cannot wrap',/#econ\{flex:none;[^}]*white-space:nowrap/.test(html),'css');

// 11. the render leak (batch 3): a *read* of the diet class must not write. ui() calls diet() every
// frame; when the ratchet lived in the getter, a rendered run drifted away from a headless one.
A.setCells([]);A.setFood([]);A.setPars([]);A.setSel(null);
const armer=A.mk(100,100,{...A.zero(),pred:2},60,1,0,0);armer.cls='herbivore';
A.setCells([armer]);
for(let i=0;i<20;i++)A.diet(armer);
t('reading diet() outside step() never writes c.cls',armer.cls==='herbivore',armer.cls);
A.step(0.05);
t('the ratchet still happens in the simulation',armer.cls!=='herbivore'&&armer.cls===A.diet(armer),armer.cls);
const stateHash=()=>{let h=7;for(const c of A.getCells()){h=(h*31+Math.round(c.x*10)+Math.round(c.y*10)+Math.round(c.e))%1000000007;h=(h*31+c.cls.length+c.sk.meta*7+c.sk.pred*11)%1000000007}return h};
const runWorld=(withRender)=>{A.setInitFood(20);A.setSeedRate(40);A.setSeed(5);A.init();
  for(let i=0;i<300;i++){if(withRender){A.draw();for(const c of A.getCells())A.diet(c);A.ui()}A.step(1/20)}return stateHash()};
const dry=runWorld(false), wet=runWorld(true);
t('a rendered run and a headless run follow the same trajectory',dry===wet,dry+' vs '+wet);

// 12. batch 5: the parameter table, profiles, and the #prof row. The table clamps both ways; a
// blank box keeps the last valid value; a profile round-trips through JSON, rejects v:2, and
// applies cleanly enough that the same profile twice is the same world and two profiles differ.
const finalBox=(id,v)=>{const e=el(id);e.value=String(v);e._h.change()};
A.writeParams();
finalBox('pSeed',9999);
t('a parameter above its max clamps to max',A.P.seed===300,A.P.seed);
t('the clamped box settles to the clamped value',el('pSeed').value===300,el('pSeed').value);
finalBox('pCarrion',-5);
t('a parameter below its min clamps to min',A.P.carrion===1,A.P.carrion);
const keepPlant=A.P.plant;
finalBox('pPlant','');
t('a blank field keeps the previous value',A.P.plant===keepPlant,A.P.plant);
t('a blank field restores its last valid text',el('pPlant').value===keepPlant,el('pPlant').value);
t('the table covers exactly the nine profile keys, and pSpeed is not one',
  Object.keys(A.PARAMS).length===9&&!A.PARAMS.pSpeed,Object.keys(A.PARAMS).join());

A.setSeed(3);A.setInitFood(20);A.setSeedRate(40);A.setCarrion(24);A.setCarcap(10);A.setPlant(22);
A.init();
const prof=A.captureProfile(2);
t('captureProfile records the live parameters and the founding composition',
  prof.v===1&&prof.slot===2&&prof.seed===3&&prof.params.carrion===24&&prof.params.carcap===10&&
  prof.start.n===3&&Math.abs(prof.start.spread-.35)<1e-12&&prof.start.food===20,
  JSON.stringify(prof));
const js=A.profileJSON(prof);
const back=A.profileFromJSON(JSON.parse(js));
t('a profile round-trips through JSON byte-identically',A.profileJSON(back)===js,js);
t('profileFromJSON rejects a non-v:1 object',A.profileFromJSON({v:2,slot:1,params:{},start:{}})===null,
  A.profileFromJSON({v:2,slot:1,params:{},start:{}}));
const loose=A.profileFromJSON({v:1,slot:3,seed:9,params:{carrion:40,nonsense:1},start:{}});
const applied=A.applyProfile(loose);
t('applyProfile ignores unknown keys and defaults the missing ones',
  applied===true&&A.P.carrion===40&&A.P.plant===22&&A.START.food===20&&A.getSeed()===9,
  [applied,A.P.carrion,A.P.plant,A.START.food,A.getSeed()].join());

// A hash wide enough to notice a founding difference: positions, energy, genes, lineage, food,
// parasites, lineage count and generation.
const fullHash=()=>{let h=7;const mix=v=>{h=(h*1000003+(v|0))>>>0};
  for(const c of A.getCells()){[c.x,c.y,c.e,c.sk.meta,c.sk.pred,c.sk.motil,c.lin].forEach(v=>mix(Math.round(v*100)));mix(c.cls.length)}
  for(const f of A.getFood())mix(Math.round(f.x*100)+Math.round(f.y*100)+(f.v?9973:0));
  for(const p of A.getPars())mix(Math.round(p.x*100)+Math.round(p.y*100));
  mix(A.getLins().length);mix(A.getGen());return h.toString(16).padStart(8,'0')};
const runProfile=()=>{for(let i=0;i<200;i++)A.step(1/20);return fullHash()};
A.applyProfile(prof);const h1=runProfile();
A.applyProfile(prof);const h2=runProfile();
t('applying the same profile twice produces the identical world over 200 steps',h1===h2,h1+' vs '+h2);
const other=A.profileFromJSON(JSON.parse(A.profileJSON(prof)));other.seed=4;
A.applyProfile(other);const h3=runProfile();
t('two different profiles produce different worlds',h1!==h3,h1+' vs '+h3);

// A profile application must clear what the previous world left behind.
A.applyProfile(prof);
A.getFood().push({x:10,y:10,v:16,t:0});
A.getPars().push(A.mkPar(20,20));
A.setSel(A.getCells()[0]);
A.setDrought(true);
A.getLins().push({id:99,parent:0,hue:1,label:'99',kids:0});
A.applyProfile(prof);
t('applying a profile clears leftover carrion, parasites, selection, lineages and drought',
  A.getFood().every(f=>!f.v)&&A.getPars().length===0&&A.getSel()===null&&
  A.getLins().length===3&&A.getGen()===1&&A.getDrought()===false,
  JSON.stringify({carrion:A.getFood().filter(f=>f.v).length,pars:A.getPars().length,sel:!!A.getSel(),
    lins:A.getLins().length,gen:A.getGen(),drought:A.getDrought()}));

t('#prof is a flex:none nowrap row directly above #econ',
  /#prof\{flex:none;[^}]*white-space:nowrap/.test(html)&&
  html.indexOf('id="prof"')<html.indexOf('id="econ"'),'css/markup');
t('#prof offers four default slots and New/Save/Load buttons',
  (html.match(/<option>Slot \d<\/option>/g)||[]).length===4&&/id="pnew"/.test(html)&&/id="psave"/.test(html)&&/id="pload"/.test(html),
  'markup');
t('the name dialog has a text input, Create and Cancel',
  /id="namedlg"/.test(html)&&/id="slotName"[^>]*type="text"/.test(html)&&/id="slotOk"/.test(html)&&/id="slotCancel"/.test(html),'markup');
const codeOnly=src.replace(/\/\/[^\n]*/g,'');
t('the page uses no localStorage, alert, prompt or confirm',
  !/localStorage|(^|[^.\w])alert\(|(^|[^.\w])prompt\(|(^|[^.\w])confirm\(/.test(codeOnly),'code');

// 12b. batch 20: New asks for a name; the slot label follows the name; Cancel changes nothing;
// a saved named slot is untouched by a later New; a blank name falls back to Slot N.
el('pnew').onclick();
t('New asks for a name for the next empty slot',
  A.getPendingSlot()===0&&el('slotName').value==='Slot 1',[A.getPendingSlot(),el('slotName').value]);
el('slotCancel').onclick();
t('Cancel closes the name dialog without changing anything',
  A.getPendingSlot()===-1&&A.getProfNames().every(n=>!n)&&A.slotIndex()===0,
  [A.getPendingSlot(),A.getProfNames().join('|'),A.slotIndex()]);
let prevented=false;
el('pnew').onclick();el('slotName').value='Warm pond';
el('nameForm').onsubmit({preventDefault(){prevented=true}});
t('Create names the slot, selects it and resets the world to defaults',
  prevented&&A.getProfNames()[0]==='Warm pond'&&el('pslot').selectedIndex===0&&
  el('toast').textContent==='New preset Warm pond'&&A.P.carrion===16&&A.getPendingSlot()===-1,
  [prevented,A.getProfNames().join('|'),el('pslot').selectedIndex,el('toast').textContent,A.P.carrion,A.getPendingSlot()].join());
finalBox('pCarrion',33);el('psave').onclick();
t('Save stores the slot under its name',el('toast').textContent==='Saved Warm pond',el('toast').textContent);
finalBox('pCarrion',12);el('pload').onclick();
t('Load restores the named slot and says so',
  A.P.carrion===33&&el('toast').textContent==='Loaded Warm pond',[A.P.carrion,el('toast').textContent].join());
el('pnew').onclick();
t('a later New picks the next empty slot and offers its default name',
  A.getPendingSlot()===1&&el('slotName').value==='Slot 2',[A.getPendingSlot(),el('slotName').value]);
el('slotName').value='Dry season';el('nameForm').onsubmit({preventDefault(){}});
t('a second named slot does not disturb the first',
  A.getProfNames()[1]==='Dry season'&&A.getProfNames()[0]==='Warm pond',A.getProfNames().join('|'));
el('psave').onclick();
el('pslot').selectedIndex=0;el('pload').onclick();
t('the first slot still loads its own saved parameters',
  A.P.carrion===33&&el('toast').textContent==='Loaded Warm pond',[A.P.carrion,el('toast').textContent].join());
el('pnew').onclick();el('slotName').value='   ';el('nameForm').onsubmit({preventDefault(){}});
t('a blank name falls back to Slot N',A.getProfNames()[2]==='Slot 3'&&el('toast').textContent==='New preset Slot 3',
  [A.getProfNames().join('|'),el('toast').textContent].join());

// 12c. batch 21: New asks whether to save the previous slot (Yes keeps it and places the new
// preset in the next free position; No overwrites the selected slot) and offers carry-over
// checkboxes for each field of the previous preset.
t('the New dialog offers Yes/No on saving the previous preset and twelve carry-over checkboxes',
  /type="radio"[^>]*id="saveYes"/.test(html)&&/type="radio"[^>]*id="saveNo"/.test(html)&&
  (html.match(/type="checkbox"/g)||[]).length===12&&
  /id="cbCarrion"/.test(html)&&/id="cbStartSpread"/.test(html),'markup');
// select the saved "Warm pond" (carrion 33), make unsaved edits, then New with Yes and two boxes ticked
el('pslot').selectedIndex=0;el('pload').onclick();
finalBox('pCarrion',44);finalBox('pCarcap',20);A.setSeed(1234);
el('pnew').onclick();
t('New opens on the selected slot and names it in the question, with values shown on the boxes',
  A.getPendingOld()===0&&A.getPendingSlot()===2&&
  el('saveQ').textContent==='Save Warm pond before creating the new preset?'&&
  el('cbCarrionV').textContent==='44'&&el('cbCarcapV').textContent==='20'&&el('cbSeedV').textContent==='1234'&&
  el('cbCarrion').checked===false&&el('cbStartSpread').checked===false,
  [A.getPendingOld(),A.getPendingSlot(),el('saveQ').textContent,el('cbCarrionV').textContent,
   el('cbCarcapV').textContent,el('cbSeedV').textContent,el('cbCarrion').checked].join());
el('cbCarrion').checked=true;el('cbSeed').checked=true;
el('slotName').value='Carried';el('nameForm').onsubmit({preventDefault(){}});
t('Yes keeps the previous preset (saved with its live settings) and puts the new preset in the next free slot',
  A.getProfNames()[0]==='Warm pond'&&A.getProfNames()[2]==='Carried'&&el('pslot').selectedIndex===2&&
  A.getProfiles()[0]&&A.getProfiles()[0].params.carrion===44&&A.getProfiles()[0].params.carcap===20&&
  A.getProfiles()[2]===null&&el('toast').textContent==='New preset Carried',
  [A.getProfNames().join('|'),el('pslot').selectedIndex,JSON.stringify(A.getProfiles()[0]),el('toast').textContent].join());
t('ticked boxes are carried into the new preset and unticked fields stay at factory defaults',
  A.P.carrion===44&&A.P.carcap===14&&A.getSeed()===1234&&A.P.plant===22,
  [A.P.carrion,A.P.carcap,A.getSeed(),A.P.plant].join());
el('pslot').selectedIndex=0;el('pload').onclick();
t('the kept slot loads its saved live settings',A.P.carrion===44&&A.P.carcap===20&&A.getSeed()===1234,
  [A.P.carrion,A.P.carcap,A.getSeed()].join());
// now answer No: the new preset overwrites the selected slot in place
el('pnew').onclick();el('saveNo').checked=true;el('slotName').value='Overwrite';
el('nameForm').onsubmit({preventDefault(){}});
t('No overwrites the selected slot and resets the world to factory defaults',
  A.getProfNames()[0]==='Overwrite'&&el('pslot').selectedIndex===0&&A.getProfiles()[0]===null&&
  A.P.carrion===16&&A.getSeed()===null&&A.getProfNames()[1]==='Dry season'&&A.getProfNames()[2]==='Carried'&&
  A.getProfiles()[1]!==null, [A.getProfNames().join('|'),el('pslot').selectedIndex,
   A.P.carrion,A.getSeed(),!!A.getProfiles()[1]].join());
// an empty selected slot gets the new preset in place without creating a phantom saved copy
el('pnew').onclick();
t('New on an empty slot targets that free position',A.getPendingOld()===0&&A.getPendingSlot()===0,
  [A.getPendingOld(),A.getPendingSlot()].join());
el('slotName').value='Fresh start';el('nameForm').onsubmit({preventDefault(){}});
t('a new preset on an empty slot leaves the other slots alone',
  A.getProfNames()[0]==='Fresh start'&&A.getProfiles()[0]===null&&el('pslot').selectedIndex===0&&
  A.getProfNames()[1]==='Dry season'&&A.getProfNames()[2]==='Carried'&&A.getProfNames()[3]==='',
  [A.getProfNames().join('|'),el('pslot').selectedIndex,!!A.getProfiles()[0]].join());
// all four full: Yes wraps to the slot after the selected one
for(let i=0;i<4;i++){el('pslot').selectedIndex=i;el('psave').onclick();}
t('with all four slots full the next free position is the slot after the selected one',
  A.nextFreeSlot(0)===1&&A.nextFreeSlot(3)===0,[A.nextFreeSlot(0),A.nextFreeSlot(3)].join());
el('pslot').selectedIndex=0;el('pnew').onclick();
t('New on a full list still targets the slot after the selected one',
  A.getPendingOld()===0&&A.getPendingSlot()===1,[A.getPendingOld(),A.getPendingSlot()].join());
el('slotCancel').onclick();

console.log((pass)+' passed, '+fail+' failed');
process.exit(fail?1:0);