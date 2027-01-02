const fs=require('node:fs'),assert=require('node:assert/strict');
const script=fs.readFileSync('game.js','utf8').split('function start()')[0];
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+'\n'+script+`
const s=state;
const inventory=()=>Object.values(s.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(s.bucket)+mass(s.load)+s.sold);
const job=planDig(s,0);assert(job);assert.equal(inventory(),0);
Object.assign(s.ex,job);
assert(scoopArc(s,0,0,2.2).tons>0);
dumpArc(s,0,0,2.2,0);assert(mass(s.bucket)<1e-7);
assert(Math.abs(inventory())<1e-8);
s.load={dirt:6,ore:10};s.truck.tip=1;
discharge(s,3);assert.equal(s.sold,0);
s.surface=JSON.parse(JSON.stringify(s.surface));
assert(Terrain.cut(s,{x:-3,z:1,y:0},4)>0);
assert(s.bucket.ore>0);assert(Math.abs(inventory()-16)<1e-8);
console.log("Passed",job,s.bucket);
`)(assert);

// A near-miss manual dump still lands in the hauler bed; clear misses still drop on the ground.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);
Object.assign(s.truck,{x:0,z:0,yaw:0,tip:0});
Object.assign(s.ex,{x:4.6,z:.8,yaw:-Math.PI/2,slew:0,reach:3.5,lift:2.2,curl:1.12});
s.bucket={dirt:4,ore:0};s.load={dirt:0,ore:0};
const held=()=>mass(s.bucket)+mass(s.load)+Object.values(s.surface).reduce((n,c)=>n+Terrain.mass(c),0);
const before=held(),outlet=bucketPose(s.ex,0,1.12).outlet;
assert(!aboveBed(outlet,s.truck,0),"near miss is outside the strict bed box");
assert(aboveBed(outlet,s.truck,0,true),"near miss is inside the forgiving manual dump box");
const res=dumpArc(s,0,0,1.12,0,false);
assert(res.tons>3.99);assert(mass(s.load)>3.99);assert(mass(s.bucket)<1e-7);assert(Math.abs(held()-before)<1e-8);
// A clear miss still drops the bucket load on the ground and keeps the same total material.
const away=createModel();Terrain.init(away);away.bucket={dirt:4,ore:0};away.load={dirt:0,ore:0};
const heldAway=()=>mass(away.bucket)+mass(away.load)+Object.values(away.surface).reduce((n,c)=>n+Terrain.mass(c),0);
const beforeAway=heldAway();const missed=dumpArc(away,0,0,2.2,0,false);
assert.equal(missed.tons,0);assert(mass(away.bucket)<1e-7);assert(mass(away.load)===0);assert.match(missed.reason,/missed the hauler/);assert(Math.abs(heldAway()-beforeAway)<1e-8);
console.log("Near-miss manual dumps land in the hauler; clear misses still drop on the ground with a clear message.");
`)(assert);

// Follow chassis height with the blade held fully down, as in manual drive.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+`
for(const ripped of [false,true]){
 const s={tiles:[]};
 for(let x=4.5;x<=22.5;x+=3)for(let z of [-1.5,1.5])s.tiles.push({x,z,h:0,ore:true});
 Terrain.init(s);
 if(ripped)for(let x=5;x<17;x+=.08)Terrain.rip(s,{x,z:0},.8,.08);
 const bases=Object.entries(s.surface).map(([k,c])=>[k,c.base]);
 const totals=()=>Object.values(s.surface).reduce(([d,o],c)=>[d+c.dirt,o+c.ore],[0,0]);
 const before=totals();
 let pushed=0;
 for(let pass=0;pass<5;pass++)for(let x=3;x<15;x+=.08){
  pushed+=Terrain.grade(s,{x:x+2.55,z:0},{x:x+4.05,z:0},Terrain.sample(s,x,0)-.45,.08);
 }
 const low=Math.min(...Object.values(s.surface).map(c=>c.base));
 console.log({ripped,low,pushed});
 assert(bases.every(([k,h])=>s.surface[k].base===h));
 assert.equal(pushed>0,ripped);
 totals().forEach((n,i)=>assert(Math.abs(n-before[i])<1e-8));
}
`)(assert);

const game=fs.readFileSync('game.js','utf8');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function dozerWork','// Work in bounded')+section('function loaderPose','function updateLoader')+
 section('function operateLoader','function createHaulerModel').split('const haulerModels')[0]+`
state.cash=80000;
for(const buy of [buyLoader,buyDozer,purchaseHauler,purchaseHauler,buyNorthClaim,s=>buyNorthClaim(s,true)])assert.equal(buy(state),null);
assert(validClaim(JSON.parse(JSON.stringify(state)),56));
for(const machine of [state.ex,state.truck,state.dozer,state.loader,...state.parkedHaulers.map(h=>h.truck)]){
 const saved={...machine};
 Object.assign(machine,{x:7,z:3,yaw:0});
 const path=routeBetween(machine,{x:7,z:16},machine===state.ex?state.truck:state.ex);
 assert(path);
 for(let i=0;i<200&&path.length;i++)followRoute(machine,path,.05,2,2);
 assert(!path.length&&ground(machine.x,machine.z)<.6);
 Object.assign(machine,saved);
}
assert(Landscape.elevation.every(h=>h>=-1.81&&h<.6));assert(ground(11,-14)>.5&&ground(-19,11)===0);
assert(Math.abs(ground(13.5,0))<.3&&Math.abs(ground(29,0))<.05);
const oreTest=createModel();Terrain.init(oreTest);
const seam=oreTest.tiles.find(t=>t.ore);
Terrain.cut(oreTest,{...seam,y:ground(seam.x,seam.z)-.18},4);
assert(oreTest.bucket.dirt>0&&oreTest.bucket.ore===0);
Terrain.cut(oreTest,{...seam,y:ground(seam.x,seam.z)-1},4);
assert(oreTest.bucket.ore>0);
for(const t of [state.truck,...state.parkedHaulers.map(v=>v.truck)]){
 const saved={...t};
 for(const z of [-21,18]){
  Object.assign(t,{x:6,z,yaw:Math.PI/2});
  for(const x of [33,6]){
   const path=routeBetween(t,{x,z},state.ex);
   assert(path);
   for(let i=0;i<300&&path.length;i++)followRoute(t,path,.05,4,2);
   assert(!path.length&&Math.abs(t.x-x)<.04);
  }
 }
 Object.assign(t,saved);
}
const axis=()=>0,touchMode={matches:false};
const loader=state.loader;
Terrain.deposit(state,loaderPose(loader),3,1);
operateLoader(loader,.05,1);assert(mass(loader.cargo)>0);
loader.curl=-.6;operateLoader(loader,.1,0);assert.equal(mass(loader.cargo),0);
Object.assign(state.dozer,{x:13,z:0,ripper:.5});
assert(dozerWork(state.dozer,.08)>0);
state.truck.tip=1;state.load.dirt=4;assert.equal(discharge(state,1),4);
// The central pit floor is flat, so it is a safe short move between benches.
assert(safeSegment({x:13,z:0},{x:13,z:2},state.truck,state.dozer));
assert(routeBetween({x:13,z:0},{x:13,z:2},state.truck,state.dozer)?.length===1);
routingDeadline=performance.now()-1;
assert.equal(routeBetween(state.ex,{x:7,z:16},state.truck),null);
console.log('Six vehicles drove level ground. Three haulers turned around on both edges. Claims, tools and routing guards passed.');
`)(assert);

// Resume saved stockpile jobs in both corners with no material to collect.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function loaderHaulerPhase',' function dispatchParkedFull')+
 section('function backgroundDrive',' function driveAI')+`
const document={getElementById:()=>({})};
const fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=40000;buyLoader(state);purchaseHauler(state);
state.loader.auto=state.loader.hired=true;
const v=state.parkedHaulers[0];v.hired=true;
for(const z of [-15,15]){
 Object.assign(v.truck,{x:33,z});v.job={phase:"loaderWait",loaderService:true,bay:{x:33,z}};
 for(let i=0;i<900;i++){scheduleLoaderHauler();backgroundDrive(.05)}
 assert(!v.job&&v.truck.x<0);
}
state.loader.cargo.dirt=1;scheduleLoaderHauler();
assert.equal(v.job.phase,"loaderTravel");
for(let i=0;i<900;i++)backgroundDrive(.05);
assert.equal(v.job.phase,"loaderWait");
v.load.ore=4;state.loader.cargo.dirt=0;
for(let i=0;i<1500;i++){scheduleLoaderHauler();backgroundDrive(.05)}
assert(!v.job&&v.truck.x<0&&Math.abs(state.sold-4)<1e-7);
console.log("Both idle corners cleared and loader dispatch resumed.");
`)(assert);

// A graded claim can support docking and repositioning below the original datum.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dozerWork','// Loader retrieves')+`
buyDozer(state);const stranded=state.dozer;
Object.assign(stranded,{x:13,z:0,auto:true});selected="watch";
assert(!enclosedDozer(stranded));
state.exAuto=true;
assert.equal(scoopArc(state,0,0,2.2).tons,0);
state.exAuto=false;
const manual=JSON.parse(JSON.stringify(state));
assert(scoopArc(manual,0,0,2.2).tons>0);
for(let x=8;x<=18;x+=.5)for(let z=-5;z<=5;z+=.5){
 const r=Math.hypot(x-13,z);
 if(r>2.5&&r<5)state.surface[(z*2+48)*161+x*2+80].base=-2;
}
assert(enclosedDozer(stranded));
const before=JSON.stringify(state.surface);
for(let i=0;i<260;i++)dozerAI(.05);
assert(stranded.x<0&&stranded.auto&&JSON.stringify(state.surface)===before);
console.log("Trapped dozer recovered, excavation preserved");
const pad={x:13,z:0,yaw:0};
for(const c of Object.values(state.surface))c.base=-.65;
assert(firmTruckPad(pad));
const stands=[];addPreparedStands(stands);assert(stands.some(p=>p.x===13&&p.z===0));
assert(routeBetween({x:7,z:0},pad,state.ex));
Terrain.deposit(state,pad,8,0);assert(!firmTruckPad(pad));
state=createModel();Terrain.init(state);state.parkedHaulers=[];
buyDozer(state);state.dozer.auto=true;selected="watch";
for(let i=0;i<12000;i++){routingDeadline=performance.now()+8;dozerAI(.05)}
console.log("10 minute dozer test",state.dozer.completed.length,state.dozer.ripped,state.dozer.pushed,dozerStatus);
assert(state.dozer.completed.length>=2&&state.dozer.pushed>0);
`)(assert);

// Career investments: default saves, one-time purchases, material conservation and upgraded dispatch.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function loaderHaulerPhase',' function dispatchParkedFull')+
 section('function backgroundDrive',' function driveAI')+`
const s=state;
assert.equal(excavatorCapacity(s),4);assert.equal(haulerCapacity(s),16);assert.equal(loaderCapacity(s),3);
s.cash=0;assert(buyExBucket(s));assert(buyHaulFleet(s));assert(buyHeavyLoader(s));assert.equal(s.cash,0);
s.cash=100000;assert.equal(buyLoader(s),null);assert(buyHeavyLoader(s));
assert.equal(buyLoaderBucket(s),null);assert.equal(buyHeavyLoader(s),null);assert.equal(loaderCapacity(s),6);
assert.equal(buyExBucket(s),null);assert.equal(buyHaulFleet(s),null);
const cash=s.cash;
for(const purchase of [buyExBucket,buyHaulFleet,buyHeavyLoader])assert(purchase(s));
assert.equal(s.cash,cash);
const restored=JSON.parse(JSON.stringify(s));assert.equal(excavatorCapacity(restored),6);assert.equal(haulerCapacity(restored),24);assert.equal(loaderCapacity(restored),6);
assert(validClaim(restored,56));
const inventory=()=>Object.values(s.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(s.bucket)+mass(s.load)+s.sold+mass(s.loader.cargo));
const before=inventory(),job=planDig(s,0);assert(job.tons>4);assert(job.tons<=6+1e-8);
Object.assign(s.ex,job);assert(scoopArc(s,0,0,2.2).tons>4);assert(mass(s.bucket)<=6+1e-8);
assert(Math.abs(before-inventory())<1e-8);
const dock=planDump(s,0,0);assert(dock);Object.assign(s.ex,dock);
s.load={dirt:21,ore:0};const total=mass(s.bucket)+mass(s.load);
assert(dumpArc(s,0,0,2.2,0,true).tons>2.99);assert(Math.abs(mass(s.load)-24)<1e-7);
assert(Math.abs(mass(s.bucket)+mass(s.load)-total)<1e-7);
assert(!dispatchDecision(16,"plan",true,false,haulerCapacity(s)));
assert(dispatchDecision(24,"plan",true,false,haulerCapacity(s)));
assert(!dispatchDecision(24,"dump",true,false,haulerCapacity(s)));
assert(dispatchDecision(1,"plan",true,true,haulerCapacity(s)));
const doc={getElementById:()=>({})},document=doc;
const fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
purchaseHauler(s);const v=s.parkedHaulers[0];v.hired=true;s.loader.auto=s.loader.hired=true;
v.load.ore=16;s.loader.cargo.dirt=1;scheduleLoaderHauler();
assert.equal(v.job.phase,"loaderTravel");
v.load.ore=24;v.job={loaderService:true,phase:"loaderWait",bay:{x:v.truck.x,z:v.truck.z}};
backgroundDrive(.05);assert.equal(v.job.phase,"loaderReady");
v.job={phase:"toSale",loaderService:true};
const soldBefore=s.sold,paidBefore=s.cash;
for(let i=0;i<1800;i++)backgroundDrive(.05);
assert(mass(v.load)<1e-7);assert(Math.abs(s.sold-soldBefore-24)<1e-7);assert(Math.abs(s.cash-paidBefore-24*170)<1e-6);
console.log("Career upgrades, upgraded excavation, material conservation, save compatibility and 24-tonne delivery passed.");
`)(assert);

// The heavy-duty bucket is actually used by the manual loader, not just the HUD.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function loaderPose','function updateLoader')+
 section('function operateLoader','function createHaulerModel')+`
const axis=()=>0,touchMode={matches:false};
state.cash=50000;buyLoader(state);buyLoaderBucket(state);buyHeavyLoader(state);
const loader=state.loader,point=loaderPose(loader);
Terrain.deposit(state,point,18,0);
for(let i=0;i<300;i++)operateLoader(loader,.05,1);
assert(Math.abs(mass(loader.cargo)-6)<1e-7);
const before=Object.values(state.surface).reduce((n,c)=>n+mass(c),0)+mass(loader.cargo);
loader.curl=-.6;
for(let i=0;i<80;i++)operateLoader(loader,.05,0);
assert(mass(loader.cargo)<1e-7);
assert(Math.abs(Object.values(state.surface).reduce((n,c)=>n+mass(c),0)-before)<1e-7);
console.log("Heavy loader bucket scoops and dumps six tonnes without material loss.");
`)(assert);

// Rich reserves add native material without altering an existing quarry or obstructing the bypass.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function firmTruckPad')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dockCandidates',' // Retain active-hauler')+
 section('function dozerWork','// Work in bounded')+`
const s=state,loading={x:-3,z:4},approachPad={x:-17,z:11};
s.cash=100000;
assert(buyReserve(s));assert(buyReserve(s,true));
assert.equal(buyNorthClaim(s),null);assert.equal(buyNorthClaim(s,true),null);
const old=s.tiles.length;
Terrain.deposit(s,{x:27,z:-15},2,3);
const originalCell={...s.surface[48*161+100]};
assert.equal(buyReserve(s),null);assert.equal(buyReserve(s,true),null);
assert.equal(s.tiles.length,old+12);assert(validClaim(JSON.parse(JSON.stringify(s)),56));
assert.deepEqual(s.surface[48*161+100],originalCell);
assert(buyReserve(s));assert(buyReserve(s,true));
const totalLoose=Object.values(s.surface).reduce((n,c)=>n+c.dirt+c.ore,0);assert(Math.abs(totalLoose-5)<1e-8);
const positions=[];addReserveStands(positions);assert(positions.some(p=>p.x===35&&p.z===28));assert(positions.some(p=>p.x===35&&p.z===-29));
for(const sign of [-1,1]){
 const pad={x:27,z:22*sign},target={x:33,z:22*sign};
 assert(safeSegment(pad,target,s.truck,s.ex));
 assert(safeSegment(target,{x:33,z:0},s.truck,s.ex));
 // Exercise the full dig/dock pair, not just the new claim flags.
 const preview={...s,workClaim:sign<0?"neReserve":"seReserve",ex:{...s.ex,x:27,z:22*sign},bucket:{dirt:0,ore:0}};
 const job=planDig(preview,ground(preview.ex.x,preview.ex.z));assert(job&&job.tons>2);
 const dock=findDock(preview.ex,true);assert(dock);assert(planDump({...preview,truck:dock},ground(preview.ex.x,preview.ex.z),ground(dock.x,dock.z)));
 const before=mass(s.bucket);assert(Terrain.cut(s,{x:27,z:28.5*sign,y:-1},4)>0);assert(mass(s.bucket)>before);
}
console.log("Both rich reserve claims purchased, restored, dug, docked and perimeter routes preserved.");
`)(assert);

// Processing upgrades work at the actual receiving apron and across truck sale paths.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function loaderHaulerPhase',' function dispatchParkedFull')+
 section('function backgroundDrive',' function driveAI')+`
const s=state;const fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
s.cash=80000;assert(buyWash(s));assert.equal(buyOreSorter(s),null);assert.equal(buyWash(s),null);assert.equal(buyConveyor(s),null);
const cash=s.cash;assert(buyWash(s));assert(buyConveyor(s));assert.equal(s.cash,cash);
assert.equal(Terrain.materialValue(s,2,3),828);
const apron=(22+48)*161+42; // x=-19, z=11
s.surface[apron]={base:0,dirt:0,ore:10};
const before=s.cash;assert(Math.abs(Terrain.intake(s,1)-3.6)<1e-8);assert(Math.abs(s.cash-before-3.6*260)<1e-7);
Object.assign(s.truck,{x:-21,z:11,yaw:Math.PI/2,tip:1});s.load={dirt:1,ore:2};
let paid=s.cash;assert.equal(discharge(s,3,true),3);assert.equal(s.cash-paid,544);
purchaseHauler(s);const v=s.parkedHaulers[0];v.hired=true;
Object.assign(v.truck,{x:-21,z:11,yaw:Math.PI/2,tip:1});
v.load={dirt:0,ore:4};v.job={phase:"tip"};
paid=s.cash;
for(let i=0;i<60;i++)backgroundDrive(.05);
assert(mass(v.load)<1e-7);assert(Math.abs(s.cash-paid-1040)<1e-6);
assert.deepEqual(haulStats(s,1),{tons:3,cash:544});assert(Math.abs(haulStats(s,v.id).tons-4)<1e-6);assert(Math.abs(haulStats(s,v.id).cash-1040)<1e-6);
const restored=JSON.parse(JSON.stringify(s));assert(restored.washPlant&&restored.conveyorUpgrade);
console.log("Conveyor intake, ore sale prices, active/background payouts and facility save restoration passed.");
`)(assert);

// When the original ore is exhausted, the fresh-face planner sees the purchased reserve.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function firmTruckPad')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dockCandidates',' // Retain active-hauler')+`
const loading={x:-3,z:4},approachPad={x:-17,z:11};
state.cash=50000;buyNorthClaim(state);buyNorthClaim(state,true);
for(const c of Object.values(state.surface))if(c.iron!==undefined)c.base=-3;
buyReserve(state);buyReserve(state,true);
for(const sign of [-1,1]){
 assignClaim(state,sign<0?"neReserve":"seReserve");Object.assign(state.ex,{x:33,z:22*sign,yaw:Math.PI});Object.assign(state.truck,{x:19,z:22*sign,yaw:Math.PI/2});state.auto=true;
 startFreshFace(0);
 let result;
 for(let i=0;i<2400;i++){result=stepFreshFace();if(result.done)break;}
 assert(result?.done&&result.route,"Expected a productive, connected reserve stand");
 const end=result.route.at(-1),next={...state.ex,...end};
 assert(end.x>=24&&Math.abs(end.z)>=11);
 assert(planDig({...state,ex:next,bucket:{dirt:0,ore:0}},ground(end.x,end.z)).tons>=2);
}
console.log("Automatic fresh-face planner finds both new reserve zones after the original quarry is exhausted.");
`)(assert);

// Mixed fleet: three standard trucks plus a distinct 32-tonne rig; all truck capacities are local to the truck.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function dockCandidates',' // Retain active-hauler')+
 section('function loaderHaulerPhase',' function backgroundDrive')+
 section('function backgroundDrive',' function driveAI')+
 section('function loaderPose','function updateLoader')+`
const s=state,document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
s.cash=150000;assert(purchaseMineTruck(s));assert.equal(buyHaulFleet(s),null);
assert.equal(purchaseHauler(s),null);assert.equal(purchaseHauler(s),null);assert(purchaseHauler(s));
assert.equal(purchaseMineTruck(s),null);assert(purchaseMineTruck(s));assert.equal(allHaulers(s).length,4);
const v=s.parkedHaulers.find(v=>v.truck.miningTruck),id=v.id;
assert.equal(haulerCapacity(s),24);assert.equal(haulerCapacity(s,v.truck),32);
assert(haulerDriveSpeed(s,v.truck,{dirt:32,ore:0},true)<haulerDriveSpeed(s,v.truck,{dirt:0,ore:0},true));
assert.equal(assignHauler(s,id),null);assert.equal(s.haulerId,id);assert.equal(haulerCapacity(s),32);
Object.assign(s.truck,{x:-3,z:4,yaw:0,tip:0});
const job=planDump(s,0,0);assert(job);Object.assign(s.ex,job);
s.bucket={dirt:4,ore:2};s.load={dirt:22,ore:8};
const inventory=mass(s.bucket)+mass(s.load);dumpArc(s,0,0,2.2,0,true);
assert(Math.abs(mass(s.load)-32)<1e-8);assert(Math.abs(mass(s.load)+mass(s.bucket)-inventory)<1e-8);
assert(!dispatchDecision(24,"plan",true,false,haulerCapacity(s)));assert(dispatchDecision(32,"plan",true,false,haulerCapacity(s)));
const restored=JSON.parse(JSON.stringify(s));assert.equal(haulerCapacity(restored),32);assert.equal(allHaulers(restored).length,4);
assert.equal(assignHauler(s,1),null);assert.equal(haulerCapacity(s),24);
const heavy=s.parkedHaulers.find(v=>v.id===id);heavy.hired=true;s.auto=true;
// Loader's tipping pose clears the actual raised rim of the mining model.
Object.assign(heavy.truck,{x:33,z:15,yaw:Math.PI/2});const loaderStand=loaderTruckStand(heavy.truck);
assert(aboveBed(loaderPose(loaderStand),heavy.truck,ground(heavy.truck.x,heavy.truck.z)));
heavy.load={dirt:0,ore:24};assert(!dispatchParkedFull());heavy.load.ore=32;assert(dispatchParkedFull());
const cash=s.cash,sold=s.sold;
for(let i=0;i<4000;i++){routingDeadline=performance.now()+8;backgroundDrive(.05);if(!heavy.job)break;}
assert(!heavy.job,"Mining truck must unload and return to parking");
assert(Math.abs(s.sold-sold-32)<1e-6);assert(Math.abs(s.cash-cash-32*170)<1e-6);
console.log("Mixed four-truck fleet: purchase, switch, heavier bed, 32-tonne dispatch, parking and save passed.");
`)(assert);

// Dozer autonomously works purchased extensions and preserves stockpile material.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dozerWork','function stockNear')+`
state.cash=100000;buyNorthClaim(state);buyNorthClaim(state,true);
buyDozer(state);state.dozer.auto=true;selected="watch";
const inventory=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
const before=inventory();
for(let i=0;i<24000;i++){routingDeadline=performance.now()+8;dozerAI(.05);}
assert(state.dozer.completed.some(z=>z<=-26));assert(state.dozer.completed.some(z=>z>=26));
assert(Math.abs(inventory()-before)<1e-7);
const id=Landscape.id;
assert(stockCell(id(26,-26))&&stockCell(id(26,26)));assert(!stockCell(id(26,16)));
console.log("Expanded dozer lanes completed",state.dozer.completed,"material conserved");
`)(assert);

// End-to-end simulation of a fully staffed, mixed-capacity career after expansion.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.cash=200000;
for(const buy of [buyLoader,buyDozer,purchaseHauler,purchaseHauler,buyHaulFleet,purchaseMineTruck,buyExBucket,buyLoaderBucket,buyHeavyLoader,buyNorthClaim,s=>buyNorthClaim(s,true),buyReserve,s=>buyReserve(s,true)])assert.equal(buy(state),null);
state.hired=state.auto=state.exHired=state.exAuto=true;
state.loader.hired=state.loader.auto=state.dozer.hired=state.dozer.auto=true;
for(const v of state.parkedHaulers)v.hired=true;
selected="watch";
const inventory=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.loader.cargo)+state.sold+allHaulers(state).reduce((n,v)=>n+mass(v.load),0));
const before=inventory();
for(let i=0;i<12000;i++){
 routingDeadline=performance.now()+8;
 if(!serviceRampPriority(.05)){const loaderFirst=state.loader?.auto&&!loaderJob&&loaderRetry<=.05;if(loaderFirst)loaderAI(.05);driveAI(.05);excavatorAI(.05,false);scheduleLoaderHauler();unloadTruck(.05);dispatchParkedFull();backgroundDrive(.05);dozerAI(.05);if(!loaderFirst)loaderAI(.05);}Terrain.intake(state,.05);crewWatchdog(.05);
 if(i%1200===0)for(const v of allHaulers(state))assert(mass(v.load)<=haulerCapacity(state,v.truck)+1e-7);
}
assert(state.sold>60,"Expanded fleet must sustain production");
assert(Math.abs(inventory()-before)<1e-6);
console.log("Ten-minute combined fleet:",state.sold.toFixed(1),"tonnes delivered;",state.dozer.completed.length,"dozer strips;",allHaulers(state).length,"trucks. Material conserved.");
`)(assert);

// Two excavators share one real driver. Save and reload while both truck and buckets hold material.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=100000;purchaseHauler(state);hireExtraCrew(state);hireExtraCrew(state);
state.parkedHaulers[0].hired=true;
const initial=state.cash;
const inventory=()=>Object.values(state.surface).reduce((sum,c)=>sum+c.base*5/36+mass(c),state.sold+mass(state.parkedHaulers[0].load)+state.crews.reduce((n,c)=>n+mass(c.bucket),0));
const before=inventory();
let restored=false,loaded=false;
for(let i=0;i<7200;i++){
 routingDeadline=performance.now()+8;
 const paid=state.cash;
 backgroundDrive(.05);updateExtraCrews(state,.05);
 const v=state.parkedHaulers[0];
 if(state.cash>paid)assert(manualHopper(v.truck)&&v.truck.tip>=.48);
 if(!state.sold)assert.equal(state.cash,initial);
 if(mass(v.load)>0&&v.job?.phase==="crewLoad")loaded=true;
 if(!restored&&v.job?.phase==="toSale"&&mass(v.load)>0){
  state=parseSave(JSON.stringify(state));fleetRoutes.clear();restored=true;
  assert(Math.abs(inventory()-before)<1e-6);
 }
 if(state.crews.every(c=>c.cash>0))break;
}
assert(restored&&loaded&&state.crews.every(c=>c.cash>0));
assert(Math.abs(inventory()-before)<1e-6);
assert(Math.abs(state.cash-initial-state.crews.reduce((n,c)=>n+c.cash,0))<1e-6);
console.log("Two crews shared one truck, retained cargo on reload and earned only at receiving.");
`)(assert);

// Old excavator trenches split every full strip. The dozer and loader still work.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=100000;buyDozer(state);buyLoader(state);selected="watch";
const d=state.dozer,l=state.loader;
Object.assign(d,{x:27,z:-8,yaw:0,hired:true,auto:true});
Object.assign(l,{x:29,z:10,yaw:0,hired:true});
for(let x=10;x<=12;x+=.5)for(let z=-12;z<=12;z+=.5){
 const cell=state.surface[Landscape.id(x,z)];if(cell)cell.base=-2;
}
const total=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(l.cargo)+state.sold);
const before=total(),cash=state.cash;
const shot=blastFace(state);assert(shot.tons>2);assert.equal(state.cash,cash-100);
assert(Math.abs(before-total())<1e-6);
let short=false;
for(let i=0;i<1800;i++){
 routingDeadline=performance.now()+8;dozerAI(.05);
 if(dozerJob){assert(dozerJob.start.x>12||dozerJob.end.x<10);short=true;}
}
console.log(shot,short,d.ripped,d.pushed,dozerStatus);
assert(short&&d.pushed>0);
l.auto=true;
for(let i=0;i<2500;i++){
 routingDeadline=performance.now()+8;dozerAI(.05);loaderAI(.05);Terrain.intake(state,.05);
 if(state.sold>.1)break;
}
console.log("delivered",state.sold,loaderStatus,dozerStatus);
assert(state.sold>.1);assert(Math.abs(before-total())<1e-6);
`)(assert);

// Paid site transfer keeps excavations, hills, and shared cargo through export and return.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
state.cash=100000;buyLoader(state);buyNorthClaim(state);state.load.ore=3;
const k=Landscape.id(9,0);state.surface[k].base=-1.5;
const basin=travelCareer(state);Landscape.useBasin();
assert.equal(basin.cash,state.cash-25000);assert(!basin.northClaim);assert(basin.loader);
const peak=Landscape.id(12,-5),h=basin.surface[peak].base;assert(h>2);
const before=claimSurvey(basin,"original").available;
const cut=Terrain.scoopLoose(basin,{x:12,z:-5},1.15,3,undefined,true);
assert.equal(cut.dirt,3);assert(basin.surface[peak].base<h&&basin.surface[peak].base>=0);
assert(Math.abs(before-claimSurvey(basin,"original").available-3)<1e-6);
Terrain.add(basin.loader.cargo,cut);
const home=travelCareer(parseSave(JSON.stringify(basin)));
assert(home.northClaim&&home.surface[k].base===-1.5&&home.load.ore===3&&home.loader.cargo.dirt===3);
const again=travelCareer(home);
assert.equal(again.cash,basin.cash);assert.equal(again.surface[peak].base,basin.surface[peak].base);
console.log("Willow Basin round trip and hillside mass balance passed.");
`)(assert);

// Topsoil pickup uses a company truck and pays once, only on departure.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=100000;buyLoader(state);purchaseHauler(state);
state=travelCareer(state);Landscape.useBasin();
const v=state.parkedHaulers[0];v.hired=true;v.load.dirt=8;state.resale=true;queueDelivery(v);
const startCash=state.cash;
for(let i=0;i<900;i++){routingDeadline=performance.now()+8;backgroundDrive(.05);}
assert.equal(haulStop(state,{}, {dirt:1,ore:1},approachPad),approachPad);
assert(Math.abs(yardTons(state)-8)<1e-5);assert.equal(state.cash,startCash);
assert(requestBuyer(state));selected="watch";state.loader.hired=state.loader.auto=true;
for(let i=0;i<4000&&state.buyer;i++){
 routingDeadline=performance.now()+8;buyerStep(state,.05);loaderAI(.05);
 if(state.buyer)assert.equal(state.cash,startCash);
}
console.log(state.cash-startCash,state.sold,yardTons(state),state.buyer?.phase,loaderStatus);
assert(!state.buyer);assert(Math.abs(state.cash-startCash-256)<.4);
`)(assert);

// Conveyor spills outside intake need a physical loader trip.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=40000;buyLoader(state);state.loader.auto=state.loader.hired=true;selected="watch";
Object.assign(state.loader,{x:-26,z:4,yaw:0});
assert(!stockCell(Landscape.id(-19,11))&&!stockCell(Landscape.id(-23,11)));
const k=Landscape.id(-26,9);
state.surface[k]={base:0,dirt:1,ore:1,gravel:0};
assert.equal(Terrain.intake(state,1),0);
for(let i=0;i<1400&&state.sold<1.999;i++){
 routingDeadline=performance.now()+8;loaderAI(.05);Terrain.intake(state,.05);
}
assert(state.sold>1.999,loaderStatus);
assert(Math.abs(state.sold+mass(state.loader.cargo)+Object.values(state.surface).reduce((n,c)=>n+mass(c),0)-2)<1e-6);
console.log("Loader recovered conveyor spill and conserved two tonnes.");
`)(assert);
// A resumed career can have spoil just inside the claim and its truck already assigned to the corner.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=40000;buyLoader(state);purchaseHauler(state);buyDozer(state);
state.loader.auto=state.loader.hired=true;selected="watch";
Object.assign(state.loader,{x:29,z:0,yaw:-Math.PI/2});
const truck=state.parkedHaulers[0];truck.hired=true;
Object.assign(truck.truck,{x:33,z:15,yaw:Math.PI/2});
truck.job={phase:"loaderWait",loaderService:true,bay:{x:33,z:15},bayIndex:0};
// A parked machine blocks the original loading stance.
Object.assign(state.dozer,{x:28.75,z:15});
for(const z of [-1,-.5,0,.5,1])for(const x of [22,22.5,23]){
 const k=Math.round(2*z+48)*161+Math.round(2*x+80);
 const c=state.surface[k]??={base:0,dirt:0,ore:0};c.dirt+=.12;
}
const total=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.loader.cargo)+mass(truck.load)+state.sold);
const before=total();
let loaded=0;
for(let i=0;i<4000;i++){
 routingDeadline=performance.now()+8;
 const loaderFirst=!loaderJob&&loaderRetry<=.05;if(loaderFirst)loaderAI(.05);
 scheduleLoaderHauler();backgroundDrive(.05);if(!loaderFirst)loaderAI(.05);
 loaded=Math.max(loaded,mass(truck.load));
 if(loaded>1)break;
}
assert(loaded>1,"Loader should find the inner-edge material and load the truck at a clear bay");
assert(Math.abs(total()-before)<1e-7);
console.log("Saved corner hauler moved to a clear bay, loader recovered inner-edge spoil, and cargo was preserved.");
`)(assert);

// Wide haul yard preserves every old save key and adds independent extension cells.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+`
const s=state;
const seen=new Set();
for(let z=-37;z<=37;z+=.5)for(let x=-60;x<=60;x+=.5){
 const k=Landscape.id(x,z);assert(!seen.has(k));seen.add(k);
 assert.deepEqual(Landscape.coords(k),{x,z});
 if(Math.abs(x)<=40&&Math.abs(z)<=24)assert.equal(k,Math.round(2*z+48)*161+Math.round(2*x+80));
 else if(Math.abs(x)<=48&&Math.abs(z)<=32)assert.equal(k,161*97+Math.round(2*z+64)*193+Math.round(2*x+96));
}
const cell=s.surface[Landscape.id(10,0)];assert(cell);const initialHeight=Terrain.sample(s,10,0);cell.base=-1;
assert(Math.abs(Terrain.sample(s,10,0)-(initialHeight-1))<1e-6);
Terrain.deposit(s,{x:42,z:25},3,2);
assert(Math.abs(Object.values(s.surface).reduce((n,c)=>n+mass(c),0)-5)<1e-8);
const restored=JSON.parse(JSON.stringify(s));assert(Math.abs(Terrain.sample(restored,10,0)-(initialHeight-1))<1e-6);
assert.equal(Terrain.sample(restored,42,25),Terrain.sample(s,42,25));
assert.equal(Terrain.sample(s,41,-25),0);
assert(withinTravelBounds(42,-26)&&withinTravelBounds(42,26)&&withinTravelBounds(-36,-24));
assert(!withinTravelBounds(-34,11)&&!withinTravelBounds(57,0)&&withinTravelBounds(55,30));
assert(Terrain.onRoad(42,-25)&&Terrain.onRoad(20,21)&&Terrain.onRoad(54,0)&&Terrain.onRoad(53,32));
state.cash=50000;purchaseHauler(state);purchaseHauler(state);
const t=s.truck,block=s.parkedHaulers[0].truck;
Object.assign(t,{x:38,z:-10,yaw:0});Object.assign(block,{x:38,z:0});
const path=routeBetween(t,{x:38,z:10},s.ex);assert(path&&path.length>1,"Passing path around parked truck");
for(let i=0;i<800&&path.length;i++)followRoute(t,path,.05,4,2.5);
assert(!path.length&&Math.abs(t.z-10)<.06);
Object.assign(t,{x:32,z:25,yaw:Math.PI/2});
for(let i=0;i<50;i++)assert(advance(t,.2,0));
assert(Math.abs(t.x-42)<1e-8);
Object.assign(t,{x:53,z:-10,yaw:0});Object.assign(block,{x:49,z:0});
const pass=routeBetween(t,{x:53,z:10},s.ex);assert(pass,"Two trucks can pass in the expanded east yard");
for(let i=0;i<800&&pass.length;i++)followRoute(t,pass,.05,4,2.5);
assert(!pass.length&&Math.abs(t.z-10)<.06);
Terrain.deposit(s,{x:54,z:30},3,2);assert.equal(Landscape.coords(Landscape.id(54,30)).x,54);
console.log("Expanded yard: legacy save keys unchanged, new deposits conserved, perimeter passes and obstacle bypass verified.");
`)(assert);

// Gold is a conserved third material; only recovered grams earn gold revenue.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=state,near=(a,b)=>assert(Math.abs(a-b)<1e-7,[a,b].join(" != "));
s.cash=100000;assert(buyGoldClaim(s));assert(buyGoldSluice(s));
assert.equal(buyGoldPlant(s),null);assert.equal(buyGoldClaim(s),null);assert.equal(s.cash,64000);
assert.equal(s.tiles.length,68);assert(validClaim(JSON.parse(JSON.stringify(s)),56));assert(buyGoldClaim(s));
const p={x:34.5,z:1.5};
const total=()=>Object.values(s.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(s.bucket)+mass(s.load)+s.sold);
const before=total();
Terrain.cut(s,{...p,y:-.2},4);assert(s.bucket.dirt>0&&!s.bucket.gravel);
Terrain.cut(s,{...p,y:-1.5},4);assert(s.bucket.gravel>0);
near(total(),before);
const dug=Terrain.take(s.bucket,mass(s.bucket));Terrain.deposit(s,{x:34.5,z:4.5},dug.dirt,dug.ore,dug.gravel);
near(total(),before);
assert(Terrain.rip(s,{x:37.5,z:1.5},1.3,1)>0);
assert(Terrain.grade(s,{x:37.5,z:1.5},{x:37.5,z:3.5},-.5,1)>0);
const loose=Terrain.scoopLoose(s,{x:37.5,z:3.5},2.5,8);assert(loose.gravel>0);Terrain.add(s.load,loose);near(total(),before);
const g=s.load.gravel,cash=s.cash,dirt=s.load.dirt;
Object.assign(s.truck,{x:-21,z:11,yaw:Math.PI/2,tip:1.02});assert(discharge(s,10,true)>0);
near(s.goldFeed,g);near(s.cash,cash+dirt*24);near(total(),before);
near(Terrain.processGold(s,.2),Math.min(g,.3));Terrain.processGold(s,100);
near(s.goldRecovered,g*6*.65);near(s.goldTailings,g*6*.35);near(s.cash,cash+dirt*24+g*6*.65*125);
assert.equal(buyGoldSluice(s),null);
Terrain.deposit(s,{x:-23.25,z:11},0,0,4);
for(let i=0;i<100;i++){Terrain.intake(s,.1);Terrain.processGold(s,.1);}
assert(s.goldProcessed>g+2);near(s.goldRecovered+s.goldTailings,6*s.goldProcessed);assert(validClaim(JSON.parse(JSON.stringify(s)),56));
console.log("Gold purchase, geology, cargo, ripping, grading, intake, recovery balance, upgrade and save passed.");
`)(assert);

// A hired crew can relocate from an active iron quarry and produce saleable gold.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.cash=100000;buyGoldPlant(state);buyGoldClaim(state);purchaseHauler(state);state.parkedHaulers[0].hired=true;
state.hired=state.auto=state.exHired=state.exAuto=true;selected="watch";
const inventory=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+state.sold+allHaulers(state).reduce((n,v)=>n+mass(v.load),0));
const before=inventory();
for(let i=0;i<12000;i++){
 routingDeadline=performance.now()+8;
 if(!serviceRampPriority(.05)){driveAI(.05);excavatorAI(.05,false);scheduleLoaderHauler();unloadTruck(.05);dispatchParkedFull();backgroundDrive(.05);}Terrain.intake(state,.05);Terrain.processGold(state,.05);crewWatchdog(.05);
 if(i%2400===0)console.log("Gold fleet",i/20,state.ex.x.toFixed(1),state.ex.z.toFixed(1),exPhase,state.sold.toFixed(1),state.goldRecovered||0);
 if((state.goldRecovered||0)>25)break;
}
assert(state.claimRamps?.goldClaim?.complete||Terrain.passable(state,"goldClaim"),"Gold crew needs usable access");
assert(state.goldRecovered>25,"Automatic fleet should deliver and recover gold");
assert(Math.abs(inventory()-before)<1e-6);assert(Math.abs(state.goldRecovered+state.goldTailings-state.goldProcessed*6)<1e-6);
console.log("Automatic gold mining delivered",state.sold.toFixed(1),"tonnes and recovered",state.goldRecovered.toFixed(1),"grams.");
`)(assert);

 
// Live dealership affordability: income earned with the dialog open must unlock
// purchases without rebuilding the fleet list or clearing transaction feedback.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('let dealerOfferCash',' function dealerStatus(message')+`
const nodes=new Map(),hire={disabled:true};
const document={getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:"",disabled:false,hidden:false,open:false,querySelectorAll:()=>id==="fleetList"?[hire]:[]});return nodes.get(id);}};
state.cash=12999.95;
assert.equal(buyNorthClaim(state),null);
assert.equal(state.northClaim,true);assert(!state.southClaim);
$("dealerPanel").open=true;
$("dealerMessage").textContent="North claim opened.";
refreshDealerOffers();
assert.equal($("buySouthClaim").disabled,true);
assert.equal($("dealerCash").textContent,"Available: $6,499");
assert.equal($("buySE").disabled,true);
assert.equal($("buySE").textContent,"South claim required");
state.cash=6500;
refreshDealerIfOpen();
assert.equal($("buySouthClaim").disabled,false);
assert.equal($("buyNorthClaim").disabled,true);
assert.equal($("dealerMessage").textContent,"North claim opened.");
assert.equal(buyNorthClaim(state,true),null);
refreshDealerOffers();
assert(state.southClaim&&state.northClaim);
assert.equal(state.cash,0);assert.equal(state.tiles.length,84);
assert(validClaim(JSON.parse(JSON.stringify(state)),56));
assert.equal($("buySouthClaim").textContent,"South claim owned");
assert.equal($("buySE").disabled,true);assert(hire.disabled);
state.cash=500;refreshDealerIfOpen();assert(!hire.disabled);
state.cash=9000;refreshDealerIfOpen();assert.equal($("buySE").disabled,false);
assert.equal(buyReserve(state,true),null);refreshDealerOffers();assert(state.seReserve);
assert($("buySE").disabled);assert(validClaim(JSON.parse(JSON.stringify(state)),56));
console.log("Live dealership: north then south claim, exact cash threshold, income refresh, driver hiring and south-east reserve passed.");
`)(assert);


// Independent mobile settings pages keep the game off the UI thread while open.
{
 const html=fs.readFileSync("index.html","utf8");
 const panel=html.slice(html.indexOf('<dialog id="optionsPanel"'),html.indexOf('<dialog id="dealerPanel"'));
 for(const id of ["sensitivity","cameraSensitivity","camera","resumeFleet","recoverTruck","recoverCrew","fleetDiagnostics","save","reset","optionsClose"])assert.equal(panel.split('id="'+id+'"').length-1,1,id);
 for(const tab of ["Controls","Fleet","Diagnostics","Career"]){
  assert(panel.includes('aria-controls="option'+tab+'"'));
  assert(panel.includes('id="option'+tab+'"'));
 }
 assert.match(html,/#optionsPanel\[open\]\{[^}]*overflow:hidden/);
 assert.match(html,/\.options-content\{[^}]*overflow-y:auto/);
}

new Function('assert',`
const nodes=new Map();
const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,scrollTop:100,textContent:"",attrs:{},setAttribute(k,v){this.attrs[k]=v}});return nodes.get(id);};
let diagnosticRefreshes=0;const refreshFleetDiagnostics=()=>diagnosticRefreshes++;
`+section('const OPTION_TABS=','$("options").onclick')+`
for(const choice of OPTION_TABS){
 $("optionsContent").scrollTop=100;
 $("optionsMessage").textContent="old message";
 $("optionsTab"+choice).onclick();
 for(const name of OPTION_TABS){assert.equal($("option"+name).hidden,name!==choice);assert.equal($("optionsTab"+name).attrs["aria-pressed"],String(name===choice))}
 assert.equal($("optionsContent").scrollTop,0);
 assert.equal($("optionsMessage").textContent,"");
}
assert.equal(diagnosticRefreshes,1);
console.log("Four independent settings pages switch and refresh diagnostics correctly.");
`)(assert);
new Function('assert',`
const panel={open:false,textContent:"",classList:{toggle(){},contains(){return false}},setAttribute(){}},$=()=>panel;
let ticks=0,modelUpdates=0,renders=0,otherMenu=false;const materialFx={update:()=>{}},say=()=>{};
const tick=dt=>{assert(dt<=.05);ticks++};
const engine={getDeltaTime:()=>16},scene={render:()=>renders++},updateModels=()=>modelUpdates++;
const menuOpen=()=>panel.open||otherMenu;
`+section('let lastSceneRender=0;','// Own the animation request')+`
renderFrame();
assert.equal(ticks,1);assert.equal(renders,1);assert.equal(modelUpdates,1);
panel.open=true;
for(let i=0;i<120;i++)renderFrame();
assert.equal(ticks,1);assert.equal(renders,1);assert.equal(modelUpdates,1);
panel.open=false;
renderFrame();
assert.equal(ticks,2);assert.equal(renders,2);assert.equal(modelUpdates,2);
otherMenu=true;
renderFrame();assert.equal(ticks,3);
panel.onclick();renderFrame();assert.equal(ticks,5);assert.equal(panel.textContent,"Speed 2×");
panel.onclick();renderFrame();assert.equal(ticks,9);assert.equal(panel.textContent,"Speed 4×");
otherMenu=false;panel.onclick();renderFrame();assert.equal(ticks,10);assert.equal(panel.textContent,"Speed 1×");
console.log("Options suspends tick and render, closes without catch-up, and dealership/market continue simulation. Speed cycles 1x, 2x and 4x through bounded substeps.");
`)(assert);

// A trench around the quarry must not isolate the interior from excavator and truck.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function firmTruckPad')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dockCandidates',' // Retain active-hauler')+`
const s=state,loading={x:-3,z:4},approachPad={x:-17,z:11};
for(let x=3;x<=7;x+=.5)for(let z=-10;z<=10;z+=.5){const c=s.surface[Landscape.id(x,z)];if(c)c.base=-2.1;}
assert(Terrain.needsAccessRamp(s));
const inventory=()=>Object.values(s.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(s.bucket));
const before=inventory();
s.pitRamp={steps:0,complete:false};
for(let i=0;i<10;i++){assert(Terrain.gradeAccessRamp(s,1/(10-i),false,true));s.pitRamp.steps++;}
s.pitRamp.complete=true;
assert(Math.abs(inventory()-before)<1e-7);
for(let x=3;x<=21;x+=.5)for(let z=-3;z<=3;z+=.5)assert(Math.abs(ground(x,z)-Terrain.rampLevel(x))<1e-6);
const left={x:0,z:-2,yaw:Math.PI/2},inside={x:16,z:-2};
Object.assign(s.ex,left);Object.assign(s.truck,{x:0,z:7,yaw:Math.PI/2});
const route=routeBetween(s.ex,inside,s.truck);
assert(route,"Excavator must reach center through the ramp");
for(let i=0;i<1000&&route.length;i++)followRoute(s.ex,route,.05,2.6,2.5);
assert(!route.length&&dist(s.ex,inside)<.06);
const bay={x:16,z:2,yaw:Math.PI/2};
assert(firmTruckPad(bay));assert(planDump({...s,truck:bay},ground(s.ex.x,s.ex.z),ground(bay.x,bay.z)));
const tr=routeBetween(s.truck,bay,s.ex);
assert(tr,"Hauler must reach the interior loading bench");
for(let i=0;i<1000&&tr.length;i++)followRoute(s.truck,tr,.05,3,2.5);
assert(!tr.length&&dist(s.truck,bay)<.06);
s.exAuto=true;
const cutBefore=ground(15,0);Terrain.cut(s,{x:15,z:0,y:-3},4);
assert.equal(ground(15,0),cutBefore,"Automatic digging must preserve the access floor");
assert(Terrain.cut(s,{x:16,z:-6,y:-3},4)>0,"Remaining interior material can still be mined");
assert(Math.abs(inventory()-before)<1e-7);
assert.equal(Terrain.sample(JSON.parse(JSON.stringify(s)),15,0),cutBefore);
console.log("Pit access: graded cut/fill, conserved spoil, excavator and hauler drove into the pit, floor protected, save restored.");
`)(assert);

// Exercise actual hired-excavator ramp construction and interior relocation.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
for(let x=3;x<=7;x+=.5)for(let z=-10;z<=10;z+=.5){const c=state.surface[Landscape.id(x,z)];if(c)c.base=-2.1;}
state.exHired=state.exAuto=state.hired=state.auto=true;selected="watch";
let reached=false;
const grade=Terrain.gradeAccessRamp;
let contacts=0;
Terrain.gradeAccessRamp=(s,f,east,borrow,key,patch)=>{
 assert(patch,"Operator must not reshape the whole road");
 const tooth=bucketPose(s.ex,ground(s.ex.x,s.ex.z)).tooth;
 const x=(east?21.5:3)+(patch.first+patch.last)/4,z=(patch.lo+patch.hi-patch.cols+1)/4;
 assert(Math.hypot(tooth.x-x,tooth.z-z)<.13&&Math.abs(tooth.y-ground(x,z))<.13);
 assert(dist(s.ex,{x,z})<7);
 contacts++;
 return grade(s,f,east,borrow,key,patch);
};
const before=Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
for(let i=0;i<5000;i++){
 routingDeadline=performance.now()+8;driveAI(.05);excavatorAI(.05,false);unloadTruck(.05);Terrain.intake(state,.05);
 if(state.pitRamp?.exit&&state.ex.x>=11&&state.ex.x<=21&&Math.abs(state.ex.z)<=4){reached=true;break;}
}
assert(state.pitRamp?.complete&&state.pitRamp.exit,"Operator must actually grade both ramps");
assert(contacts>=100,"Both roads must require bucket contact across every strip");
assert(reached,"Operator must relocate inside the pit rather than circle the perimeter");
const after=Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.load)+state.sold);
assert(Math.abs(before-after)<1e-7);
console.log("Hired excavator graded both ramps and relocated into the quarry interior.");
`)(assert);

// The ramp's surplus is in the hired loader's recoverable stock area.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function requestRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=30000;buyLoader(state);
state.loader.hired=state.loader.auto=true;selected="watch";
for(let x=3;x<=21;x+=.5)for(let z=-3;z<=3;z+=.5){const c=state.surface[Landscape.id(x,z)];if(c)c.base+=.5;}
state.pitRamp={steps:10,complete:true};assert(Terrain.gradeAccessRamp(state));
const stock=Object.entries(state.surface).filter(([k])=>stockCell(+k)).reduce((n,[,c])=>n+mass(c),0);
assert(stock>10,"Ramp cuts should leave a recoverable spoil stockpile");
Object.assign(state.loader,{x:-7,z:29,yaw:Math.PI,lift:-.48,curl:.1});
for(let i=0;i<2500;i++){routingDeadline=performance.now()+8;loaderAI(.05);if(mass(state.loader.cargo)>.25)break;}
assert(mass(state.loader.cargo)>.25,"Hired loader should take ramp spoil from upper yard");
assert.equal(stockAreas().length,1,"Ramp stock must not mutate the shared claim stockpile ranges");
console.log("Hired loader recovered ramp spoil from upper yard.");
`)(assert);

// One-way truck circulation: west ingress, east egress, no lost or invented material.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function firmTruckPad')+`
const s=state,inventory=()=>Object.values(s.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
const before=inventory();
s.pitRamp={steps:10,complete:true,exitSteps:10,exit:true};
assert(Terrain.gradeAccessRamp(s,1,false,true));
assert(Terrain.gradeAccessRamp(s,1,true));
assert(Math.abs(inventory()-before)<1e-7);
for(let x=21.5;x<=29;x+=.5)for(let z=-3;z<=3;z+=.5)assert(Math.abs(ground(x,z)-Terrain.rampLevel(x))<1e-6);
Object.assign(s.ex,{x:15,z:-2});Object.assign(s.truck,{x:-3,z:2,yaw:Math.PI/2});
const bay={x:15,z:2},arrival=routeBetween(s.truck,bay,s.ex);
assert(arrival&&arrival.every(p=>p.x<22),"Inbound hauler uses west ramp");
for(let i=0;i<2000&&arrival.length;i++)followRoute(s.truck,arrival,.05,4,2.5);
assert(!arrival.length&&dist(s.truck,bay)<.06);
const receiver={x:-17,z:11},departure=routeBetween(s.truck,receiver,s.ex);
assert(departure&&departure.some(p=>p.x>=29),"Outbound hauler uses east ramp for one-way circulation");
const onExit=departure.find(p=>p.x>=29);
assert(onExit);
for(let i=0;i<3000&&departure.length;i++)followRoute(s.truck,departure,.05,4,2.5);
assert(!departure.length&&dist(s.truck,receiver)<.06);
assert.equal(Terrain.sample(JSON.parse(JSON.stringify(s)),25,0),ground(25,0));
// Two trucks can traverse opposite sides simultaneously.
s.cash=50000;assert.equal(purchaseHauler(s),null);
const incoming=s.truck,outgoing=s.parkedHaulers[0].truck;
Object.assign(s.ex,{x:16,z:-2});
Object.assign(incoming,{x:-3,z:2,yaw:Math.PI/2});Object.assign(outgoing,{x:20,z:2,yaw:Math.PI/2});
const incomingPath=routeBetween(incoming,{x:12,z:2},s.ex);
const outgoingPath=routeBetween(outgoing,{x:-17,z:11},s.ex);
assert(incomingPath&&outgoingPath&&outgoingPath.some(p=>p.x>=29));
for(let i=0;i<3000&&(incomingPath.length||outgoingPath.length);i++){
 if(incomingPath.length)followRoute(incoming,incomingPath,.05,4,2.5);
 if(outgoingPath.length)followRoute(outgoing,outgoingPath,.05,4,2.5);
 assert(dist(incoming,outgoing)>=3.6-1e-6);
}
assert(!incomingPath.length&&!outgoingPath.length);
console.log("Two haulers circulated simultaneously — west entry and east exit, with safe separation.");
`)(assert);

// Events match real material transfers, not planner previews or blocked/empty operations.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+`
const events=[],document={getElementById:()=>({})};let flowActive=false,flowTime=0;
materialFx={emit:(kind,cargo,p,yaw,floor)=>events.push({kind,cargo:{...cargo},p,yaw,floor})};
const start=planDig(state,0);assert(start);assert.equal(events.length,0);
Object.assign(state.ex,start,{curl:0});
for(let i=0;i<50;i++)operateBucket(.05,1,false);
const scooped=mass(state.bucket);assert(scooped>0);
assert(Math.abs(events.filter(e=>e.kind==="scoop").reduce((n,e)=>n+mass(e.cargo),0)-scooped)<1e-7);
const dump=planDump(state,0,0);assert(dump);Object.assign(state.ex,dump,{curl:2.2});
for(let i=0;i<50;i++)operateBucket(.05,-1,true);
assert(mass(state.load)>0);const dumped=events.filter(e=>e.kind==="dump").reduce((n,e)=>n+mass(e.cargo),0);
assert(Math.abs(dumped-mass(state.load))<1e-7);
Object.assign(state.truck,{x:-21,z:11,yaw:Math.PI/2,tip:1});
const before=mass(state.load);while(mass(state.load)>1e-8)discharge(state,.05,true);
assert(Math.abs(events.filter(e=>e.kind==="truck").reduce((n,e)=>n+mass(e.cargo),0)-before)<1e-7);
const count=events.length;discharge(state,.05,true);assert.equal(events.length,count);
assert(events.every(e=>Number.isFinite(e.p.x)&&Number.isFinite(e.floor)));
console.log("Scoop, bucket dump and hauler visual events matched actual transferred material.");
`)(assert);

// Graphics pool stays bounded and particles expire, even under sustained dumping.
new Function('assert',`
const meshes=[],vec=()=>({x:0,y:0,z:0,copyFromFloats(x,y,z){Object.assign(this,{x,y,z});}});
const B={MeshBuilder:{CreateBox:(name,opts,scene)=>({createInstance:()=>{const m={position:vec(),rotation:vec(),scaling:vec(),isVisible:false};meshes.push(m);return m;}})}};
const scene={},earth={},iron={},goldGravel={};let materialFx;
`+section('materialFx=(()=>{','blue.emissiveColor=')+`
assert.equal(meshes.length,84);
materialFx.emit("dump",{dirt:1,ore:1,gravel:1},{x:1,y:4,z:1},0,0);
assert(meshes.some(m=>m.isVisible));
for(let i=0;i<30;i++){materialFx.emit("truck",{dirt:30,ore:30,gravel:30},{x:1,y:4,z:1},0,0);materialFx.update(.05);}
assert.equal(meshes.length,84);for(let i=0;i<100;i++)materialFx.update(.05);
assert(meshes.every(m=>!m.isVisible));
console.log("Fixed 84-instance mixed-material pool and gravity-based particle expiry passed.");
`)(assert);

// Distinct claim surveys, saved legacy locations, and strict excavation assignment.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=state;s.cash=100000;
assert.equal(buyNorthClaim(s),null);assert.equal(buyNorthClaim(s,true),null);
const north=claimBounds(s,"northClaim"),south=claimBounds(s,"southClaim");
assert(north.z1<=-24&&south.z0>=24);assert(!s.surface[Landscape.id(10,18)]?.iron);
assert.equal(activeClaim(s),"original");assert(!assignClaim(s,"goldClaim"));
assert(Terrain.cut(s,{x:10,z:26,y:-1},4,(x,z)=>claimContains(s,activeClaim(s),x,z))===0);
assert(assignClaim(s,"southClaim"));
assert(Terrain.cut(s,{x:10,z:26,y:-1},4,(x,z)=>claimContains(s,activeClaim(s),x,z))>0);
const restored=JSON.parse(JSON.stringify(s));assert.equal(activeClaim(restored),"southClaim");assert.deepEqual(claimBounds(restored,"northClaim"),north);
const legacy=createModel();Terrain.init(legacy);legacy.northClaim=true;
installClaimTiles(legacy,claimTiles(legacy,"northClaim"));assert(validClaim(legacy,56));const k=Landscape.id(10,-15);legacy.surface[k].base=-1.25;
const old=JSON.parse(JSON.stringify(legacy));assert.equal(claimBounds(old,"northClaim").z0,-18);assert.equal(old.surface[k].base,-1.25);assert(assignClaim(old,"northClaim"));
old.cash=100000;assert.equal(buyReserve(old),null);assert.equal(claimBounds(old,"neReserve").z0,-21);assert.equal(old.surface[k].base,-1.25);
console.log("Distinct north/south sites, isolated work assignment and legacy claim terrain preserved.");
`)(assert);

// Remote work claims have reachable excavation stands, safe loading docks and a path to the shared plant.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','function firmTruckPad')+
 section('function firmTruckPad',' function recoveryPad')+
 section('function dockCandidates',' // Retain active-hauler')+`
const loading={x:-3,z:4},approachPad={x:-17,z:11};
state.cash=100000;buyNorthClaim(state);buyNorthClaim(state,true);state.auto=true;
for(const key of ["northClaim","southClaim"]){
 assignClaim(state,key);state.ex.x=1;state.ex.z=0;state.truck.x=-3;state.truck.z=4;
 const b=claimBounds(state,key);
 startFreshFace(0);let result;
 for(let i=0;i<4000;i++){result=stepFreshFace();if(result.done)break;}
 assert(result?.route,"No connected work face for "+key);
 const stand=result.route.at(-1),next={...state.ex,...stand};
 assert(stand.z>=b.z0-7&&stand.z<=b.z1+7);
 const dock=findDock(next);assert(dock,"No loading bay for "+key);
 assert(routeBetween(dock,approachPad,next),"No haul path to shared processing plant");
 const preview={...state,ex:next,truck:dock,bucket:{dirt:0,ore:0}};
 assert(planDig(preview,ground(stand.x,stand.z)).tons>=2);
}
console.log("Both physically separate claims have connected work faces, loading docks and haul routes.");
`)(assert);

// Crew survey reads actual saved ground rather than inventing delivery history.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=state;s.cash=100000;
const before=claimSurvey(s,"original");
assert(Math.abs(before.available-840)<1e-6);assert.equal(before.removed,0);
assert.equal(buyNorthClaim(s),null);
const north=claimSurvey(s,"northClaim");assert(Math.abs(north.available-210)<1e-6);
const native=Landscape.id(10,-26);
s.surface[native].base=-1.5;s.surface[native].dirt=1; // loose stock does not undo native extraction
const after=claimSurvey(s,"northClaim");
assert(Math.abs(after.removed-1.5*5/36)<1e-7);
assert(Math.abs(after.removed+after.available-north.available)<1e-6);
assert.deepEqual(claimSurvey(s,"original"),before);
assert.deepEqual(claimSurvey(JSON.parse(JSON.stringify(s)),"northClaim"),after);
assert.deepEqual(haulStats(s,1),{tons:0,cash:0});
const oldCash=s.cash;Object.assign(s.truck,{x:-21,z:11,yaw:Math.PI/2,tip:1});s.load={dirt:4,ore:2,gravel:1};
while(mass(s.load)>1e-8)discharge(s,.05,true);
assert(Math.abs(haulStats(s,1).tons-7)<1e-7);
assert(Math.abs(haulStats(s,1).cash-(s.cash-oldCash))<1e-7);
assert(Math.abs(s.goldFeed-1)<1e-8);
s.truck.tip=0;assert.equal(purchaseHauler(s),null);assert.equal(assignHauler(s,2),null);
s.load={dirt:1,ore:0};s.truck.tip=1;
Object.assign(s.truck,{x:0,z:16,yaw:0});discharge(s,.1,false);
assert.deepEqual(haulStats(s,2),{tons:0,cash:0});
recordHaulDelivery(s,2,2,100);
assert.deepEqual(haulStats(JSON.parse(JSON.stringify(s)),2),{tons:2,cash:100});
assert(Math.abs(haulStats(s,1).tons-7)<1e-7);
console.log("Claim survey reads saved native depth; truck ledger tracks actual direct hopper deliveries by stable vehicle ID.");
`)(assert);

// Crew management hooks: shared assignment path, live roster, and cargo-preserving claim changes.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 `
const nodes=new Map();
function node(){return {dataset:{},children:[],style:{},attrs:{},open:false,disabled:false,textContent:"",
 append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},setAttribute(k,v){this.attrs[k]=v},
 showModal(){this.open=true},close(){this.open=false},click(){this.onclick?.()}}}
const document={createElement:node,getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}};
let exFaceSearch=null,exWeakScoops=0,exFreshRetry=0,stored;
const localStorage={setItem:(k,v)=>{stored=JSON.parse(v)}},keys=new Set(),held=new Map();
const resetTouch=()=>{},choose=s=>{selected=s},dealerStatus=()=>{},hud=()=>refreshCrews();
`+section('function changeWorkClaim(', ' $("goldFocus").onclick')+`
state.cash=100000;assert.equal(buyNorthClaim(state),null);assert.equal(buyNorthClaim(state,true),null);
assert.equal(buyLoader(state),null);assert.equal(buyDozer(state),null);assert.equal(purchaseHauler(state),null);
state.hired=state.auto=state.exHired=state.exAuto=state.loader.hired=state.loader.auto=true;
const v=state.parkedHaulers[0];v.hired=true;v.job={phase:"toSale"};state.load={dirt:2,ore:0};
recordHaulDelivery(state,v.id,10,240);
$("crews").click();assert($("crewPanel").open);assert.equal($("crewHired").textContent,"4");
const roadCard=$("roadCard").children[0];assert(roadCard.children[1].textContent.includes("Overcast in 1:30"));
state.worldClock=50;refreshCrews(true);assert.equal($("roadCard").children[0],roadCard);assert(roadCard.children[1].textContent.includes("Overcast in 0:40"));state.worldClock=0;
assert.equal($("crewClaims").children.length,3);assert.equal($("crewMachines").children.length,3);assert.equal($("crewHaulers").children.length,2);
const cards=$("crewClaims").children,original=cards[0],north=cards[1],btn=north.children[0].children[1];
assert(original.children[0].children[1].disabled);assert(!btn.disabled);btn.click();
assert.equal(activeClaim(state),"northClaim");assert.equal(stored.workClaim,"northClaim");assert.equal(mass(state.load),2);assert(sendRequested);
state.dozer.hired=state.dozer.auto=true;dozerJob={z:-10};dozerRetry=20;assert(purchaseWorkClaim(s=>buyReserve(s,true),"seReserve"));assert.equal(dozerJob,null);assert.equal(dozerRetry,0);assert.equal(activeClaim(state),"seReserve");assert.equal(mass(state.load),2);assert.equal(stored.workClaim,"seReserve");assert(!purchaseWorkClaim(s=>buyReserve(s,true),"seReserve"));assert.equal(activeClaim(state),"seReserve");changeWorkClaim("northClaim");refreshCrews(true);
const current=$("crewClaims").children[1];assert(current.children[0].children[1].disabled);
state.surface[Landscape.id(10,-26)].base=-3;refreshCrews(true);
assert.equal($("crewClaims").children[1],current);assert(current.children[2].textContent.includes("0.4 t removed"));
assert($("crewHaulers").children[1].children[1].textContent.includes("10 t delivered"));
$("crewWatch").click();assert(!$("crewPanel").open);assert.equal(selected,"watch");
console.log("Crew panel: owned claim assignment, persistent selection, live survey, hired roster, delivery stats, and preserved cargo passed.");
`)(assert);


// Regression: request a ramp with hired machines actually standing in the work area.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.cash=40000;buyDozer(state);buyLoader(state);
state.exHired=state.exAuto=state.hired=state.auto=true;selected="watch";state.rampRequested=true;
Object.assign(state.ex,{x:9,z:0,yaw:0});
Object.assign(state.truck,{x:16,z:0,yaw:0});
Object.assign(state.dozer,{x:23,z:0,hired:true,auto:true});
Object.assign(state.loader,{x:5,z:-3,hired:true,auto:true});
state.load.dirt=5;state.loader.cargo.ore=1;
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.load)+mass(state.loader.cargo));
const before=inv();
let cleared=false;
for(let i=0;i<3600;i++){
 routingDeadline=performance.now()+12;serviceRampPriority(.05);
 if(exPhase==="gradeRamp")cleared=true;
 if(state.pitRamp?.exit)break;
}
assert(cleared,"Requested ramp must actively clear hired equipment");
assert(state.pitRamp?.complete&&state.pitRamp.exit,"Both ramps must be completed with a hired fleet in the way: "+exStatus);
assert.equal(state.load.dirt,5);assert.equal(state.loader.cargo.ore,1);
assert(Math.abs(inv()-before)<1e-7,"Ramp work must conserve material and carried cargo");
console.log("Fleet ramp request: cleared four hired machines, graded both ramps, preserved cargo and material.");
`)(assert);

// Deficit ramps may reuse real stockpiled spoil rather than abandon a saved request.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
for(let x=3;x<=21;x+=.5)for(let z=-4;z<=4;z+=.5){const k=Landscape.id(x,z);state.surface[k]??={dirt:0,ore:0};state.surface[k].base=-2.6;}
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
assert.equal(Terrain.gradeAccessRamp(state),false,"Without fill, leave terrain unchanged");
Terrain.deposit(state,{x:-7,z:21},320,0);
const before=inv();
assert(Terrain.gradeAccessRamp(state),"Use existing stockpile to meet the fill shortage");
assert(Math.abs(inv()-before)<1e-7);
assert(Math.abs(Terrain.sample(state,15,0)-Terrain.rampLevel(15))<1e-6);
console.log("Ramp fill shortage uses existing stockpile; material balance preserved.");
`)(assert);

// A side-first mine has a working pit but no specific west-edge lip. It needs access too.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.exHired=state.exAuto=state.hired=state.auto=true; selected="watch";
for(let x=10;x<=19;x+=.5)for(let z=-9;z<=4;z+=.5)state.surface[Landscape.id(x,z)].base=-1.6;
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.load)+state.sold);
const before=inv();
for(let i=0;i<3600&&!state.pitRamp?.exit;i++){routingDeadline=performance.now()+8;serviceRampPriority(.05);}
assert(state.pitRamp?.complete&&state.pitRamp.exit,"Side-first quarry must receive both ramps without requesting them");
assert(Math.abs(ground(7,0)+.8)<.05&&Math.abs(ground(15,0)+1.6)<.05&&Math.abs(ground(25,0)+.8)<.05);
assert(Math.abs(inv()-before)<1e-7);
console.log("Side-first quarry automatically grades an accessible west entry and east exit.");
`)(assert);

// A saved completion flag is not proof the road still exists. Repair after a manual cut.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.exHired=state.exAuto=state.hired=state.auto=true;selected="watch";
assert(Terrain.gradeAccessRamp(state,1,false,true));assert(Terrain.gradeAccessRamp(state,1,true));
state.pitRamp={steps:10,complete:true,exitSteps:10,exit:true};
for(let x=4;x<=6;x+=.5)for(let z=-2;z<=2;z+=.5){let c=state.surface[Landscape.id(x,z)];c.base=-2.4;c.dirt=0;c.ore=0;}
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.load)+state.sold);
const before=inv();
for(let i=0;i<3600;i++){routingDeadline=performance.now()+8;serviceRampPriority(.05);}
assert(Math.abs(ground(5,0)+.4)<.05,"Saved finished flag must not mask a damaged west ramp");
assert(state.pitRamp.complete&&state.pitRamp.exit);
assert(Math.abs(inv()-before)<1e-7);
console.log("Damaged saved west access is rebuilt with conserved spoil and exit revalidated.");
`)(assert);

// Requesting work from the frozen Options screen must resume the simulation.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 `
const nodes={optionsPanel:{open:true,close(){this.open=false}}};
const document={getElementById:id=>nodes[id]??=( {})};
const localStorage={setItem:()=>{}};
let rampRetry=0,rampClearJob=null,exFaceSearch=null;
const choose=s=>{selected=s};
state.exHired=true;
`+section('function requestRecovery',' function dockCandidates')+`
nodes.requestRamp.onclick();
assert(!state.rampRequested);
for(let z=-4;z<=4;z+=.5)state.surface[Landscape.id(5,z)].base=-2;
nodes.requestRamp.onclick();
assert(state.rampRequested&&state.exAuto&&selected==="watch");
assert.equal(nodes.optionsPanel.open,false,"Prepare ramp must close paused Options and let the crew grade");
console.log("Prepare ramp resumes simulation without requiring a second action.");
`)(assert);

// A deeply mined original pit with no available cash or loose stock still gets access.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
state.cash=0;
for (const c of Object.values(state.surface)) { c.base=-3; c.dirt=0;c.ore=0;c.gravel=0; }
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
const before=inv();
for(let i=0;i<10;i++)assert(Terrain.gradeAccessRamp(state,1/(10-i),false,true));
assert(Terrain.rampGradeReady(state));
for(let i=0;i<10;i++)assert(Terrain.gradeAccessRamp(state,1/(10-i),true,true));
assert(Terrain.rampGradeReady(state,true));
assert.equal(state.cash,0);
assert(!state.northClaim&&!state.southClaim);
assert(Math.abs(inv()-before)<1e-6,"Borrow fill must conserve total terrain mass");
assert(Object.entries(state.surface).some(([k,c])=>Landscape.coords(+k).x<-42&&c.base<0));
console.log("Cashless depleted-pit ramp recovery: both grades complete, no claim purchased, material conserved.");
`)(assert);

// Separate claims must receive their own graded entrance without rewriting the original pit.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
state.cash=100000;buyNorthClaim(state);buyNorthClaim(state,true);buyReserve(state);buyReserve(state,true);buyGoldPlant(state);buyGoldClaim(state);
state.exHired=state.exAuto=state.hired=state.auto=true;selected="watch";
const inventory=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),mass(state.bucket)+mass(state.load)+state.sold);
const original=JSON.stringify(Object.entries(state.surface).filter(([k,c])=>{const p=Landscape.coords(+k);return claimContains(state,"original",p.x,p.z)}));
const before=inventory(),cash=state.cash;
for(const key of ["northClaim","southClaim","neReserve","seReserve","goldClaim"]){
 assert(assignClaim(state,key));exPhase="plan";
 const g=Terrain.claimRampGeometry(state,key);
 routingDeadline=performance.now()+12;
 assert(!serviceRampPriority(.05),key+" should use level ground without construction");
 assert(!state.claimRamps[key].steps);
 // Cut a genuine trench across the entrance and leave the spoil in the stockyard.
 for(let side=-2.5;side<=2.5;side+=.5){
  const p=g.point(6,side),k=Landscape.id(p.x,p.z);
  const c=state.surface[k]??={base:0,dirt:0,ore:0};
  c.base-=1.5;
  Terrain.deposit(state,{x:-8,z:20},1.5*5/36,0);
 }
 for(let i=0;i<3600&&!state.claimRamps?.[key]?.complete;i++){routingDeadline=performance.now()+12;serviceRampPriority(.05);}
 assert(state.claimRamps?.[key]?.complete,key+" must automatically receive access: "+exStatus);
 assert(Terrain.claimRampReady(state,key),key+" must have physically graded access");
 const r=Terrain.claimRampGeometry(state,key);const start=r.point(0,0),end=r.point(8,0);
 assert(safeSegment(start,end,state.ex,state.truck),key+" must support machinery driving on the actual ramp");
 assert(dist(state.ex,start)<7,key+" operator must travel to the work site");
 const savedEx={...state.ex},savedTruck={...state.truck};
 Object.assign(state.ex,{x:-30,z:0});Object.assign(state.truck,start,{yaw:0});
 for(const dest of [end,start]){
  routingDeadline=performance.now()+12;const path=routeBetween(state.truck,dest,state.ex);assert(path,key+" ramp route");
  for(let i=0;i<500&&path.length;i++)followRoute(state.truck,path,.05,3,2.5);
  assert(!path.length&&dist(state.truck,dest)<.06,key+" hauler traverses ramp in both directions");
 }
 Object.assign(state.ex,savedEx);Object.assign(state.truck,savedTruck);
 assert.equal(JSON.stringify(Object.entries(state.surface).filter(([k,c])=>{const p=Landscape.coords(+k);return claimContains(state,"original",p.x,p.z)})),original);
}
assert.equal(state.cash,cash);assert(Math.abs(inventory()-before)<1e-6);
const restored=JSON.parse(JSON.stringify(state));for(const key of ["northClaim","southClaim","neReserve","seReserve","goldClaim"])assert(Terrain.claimRampReady(restored,key)&&restored.claimRamps[key].complete);
console.log("Separate claim entrances: all five graded, operator travelled, terrain and save inventory conserved.");
`)(assert);

// Old adjoining claim saves keep their original surveyed tiles; access follows that footprint.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const originalKeys=new Set(Object.keys(state.surface));
state.northClaim=true;installClaimTiles(state,claimTiles(state,"northClaim"));
state.cash=40000;assert.equal(buyReserve(state),null);
assert.equal(claimBounds(state,"northClaim").z0,-18);
const inv=()=>Object.values(state.surface).reduce((n,c)=>n+c.base*5/36+mass(c),0);
const before=inv();
const pick=()=>Object.entries(state.surface).filter(([k])=>originalKeys.has(k));
const old=JSON.stringify(pick());
for(const key of ["northClaim","neReserve"]){
 for(let i=0;i<10;i++)assert(Terrain.gradeAccessRamp(state,1/(10-i),false,true,key));
 assert(Terrain.claimRampReady(state,key));
 Object.assign(claimAccessRecord(state,key,true),{steps:10,complete:true});
}
assert.equal(JSON.stringify(pick()),old);
assert(Math.abs(inv()-before)<1e-7);
assert(validClaim(JSON.parse(JSON.stringify(state)),56));
console.log("Legacy adjoining claims keep their tiles and receive separate access without disturbing the original pit.");
`)(assert);

// The equipment menu separates all purchase, ownership, claim and plant controls.
{
 const html=fs.readFileSync("index.html","utf8");
 const panel=html.slice(html.indexOf('<dialog id="dealerPanel"'),html.indexOf('<dialog id="crewPanel"'));
 const groups={
  Buy:["buyHauler","buyMineTruck","buyDozer","buyLoader"],
  Fleet:["exFleetInfo","ownedDozer","ownedLoader","fleetList","hireFleetEx","hireDozer","hireLoader","dealerFleetTools"],
  Upgrades:["buyExBucket","buyDozerBlade","buyDozerRipper","buyLoaderBucket","buyHeavyLoader","buyHaulFleet"],
  Claims:["activeClaim","buyNorthClaim","buySouthClaim","buyNE","buySE","buyGoldClaim","goldFocus"],
  Plants:["buyOreSorter","buyConveyor","buyWash","buyGoldPlant","buyGoldSluice"]
 };
 for(const [name,ids] of Object.entries(groups)){
  const begin=panel.indexOf('<section id="dealerSection'+name+'"'),end=panel.indexOf('</section>',begin);
  assert(begin>=0&&end>begin);
  const sub=panel.slice(begin,end);
  assert.equal(sub.includes(' hidden>'),name!=="Buy");
  for(const id of ids){assert(sub.includes('id="'+id+'"'),id+' in '+name);assert.equal(panel.split('id="'+id+'"').length-1,1,id);}
  assert(panel.includes('aria-controls="dealerSection'+name+'"'));
 }
 assert.match(html,/#dealerPanel\[open\]\{[^}]*overflow:hidden/);
 assert.match(html,/#dealerContent\{[^}]*overflow-y:auto/);
}
new Function('assert',`
 const nodes=new Map();
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,scrollTop:100,textContent:"",attrs:{},setAttribute(k,v){this.attrs[k]=v}});return nodes.get(id);};
 `+section('const DEALER_TABS=','const OPTION_TABS=')+`
 for(const choice of DEALER_TABS){
  $("dealerContent").scrollTop=100;
  $("dealerMessage").textContent="Purchase completed.";
  $("dealerTab"+choice).onclick();
  for(const name of DEALER_TABS){assert.equal($("dealerSection"+name).hidden,name!==choice);assert.equal($("dealerTab"+name).attrs["aria-pressed"],String(name===choice));}
  assert.equal($("dealerContent").scrollTop,0);
  assert.equal($("dealerMessage").textContent,"Purchase completed.");
 }
 console.log("Equipment tabs separate all controls, preserve transaction feedback, and reset scrolling.");
 `)(assert);

// Save backup text is validated before it can replace a quarry.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`const s=createModel();
const copy=parseSave(JSON.stringify(s));
assert.equal(copy.v,1);assert.equal(copy.cash,12000);assert.equal(copy.tiles.length,56);
for(const bad of ["","not json","{}",JSON.stringify({...s,v:2}),JSON.stringify({...s,tiles:[]}),JSON.stringify({...s,ex:null}),JSON.stringify({...s,load:null}),JSON.stringify({...s,southClaim:true})]){
 let message="";try{parseSave(bad)}catch(e){message=e.message}
 assert(message.length>8,"Rejected: "+bad.slice(0,30));
}
const claimed=createModel();Terrain.init(claimed);claimed.northClaim=true;installClaimTiles(claimed,claimTiles(claimed,"northClaim"));
assert.equal(parseSave(JSON.stringify(claimed)).tiles.length,70);
console.log("Save backup text loads a valid quarry and rejects broken or mismatched text.");
`)(assert);
// Goals follow real quarry progress and need no extra save fields.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`const s=createModel();Terrain.init(s);initFleet(s);
let goals=goalsFor(s);
assert.equal(goals.length,8);assert.equal(goals.filter(g=>g.done).length,0);
assert.equal(goals[0].title,"Deliver 25 t to the hopper");assert.equal(goals[0].text,"0 / 25 t");
assert.equal(goals[2].text,"0 / 1");
s.sold=25;goals=goalsFor(s);assert(goals[0].done);assert.equal(goals[0].text,"Done");
s.hired=true;assert(goalsFor(s).find(g=>g.id==="firstOperator").done);
s.cash=100000;assert.equal(purchaseHauler(s),null);assert(goalsFor(s).find(g=>g.id==="secondHauler").done);
assert.equal(buyNorthClaim(s),null);assert(goalsFor(s).find(g=>g.id==="northClaim").done);
assert.equal(buyOreSorter(s),null);assert(goalsFor(s).find(g=>g.id==="oreSorter").done);
s.sold=100;s.goldRecovered=10;
goals=goalsFor(s);assert.equal(goals.filter(g=>g.done).length,7);assert.equal(goals.find(g=>g.id==="ironEmpire").done,false);assert.equal(goals.find(g=>g.id==="ironEmpire").text,"1 / 4");
assert.equal(buyNorthClaim(s,true),null);assert.equal(buyReserve(s),null);assert.equal(buyReserve(s,true),null);
goals=goalsFor(s);assert(goals.every(g=>g.done));
const copy=JSON.parse(JSON.stringify(s));copy.sold=24;copy.hired=false;copy.goldRecovered=0;
assert.equal(goalsFor(copy).filter(g=>g.done).length,4);
console.log("Goals track delivery, hiring, fleet, claims, plants and gold from existing state.");
`)(assert);

// Claim ground identities and old-save migration onto the redesigned map.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const clean=createModel();Terrain.init(clean);
assert.equal(clean.mapRev,3);
// Redesigned map: natural uncut ground, no prebuilt ramps, and stepped parcels.
const Lg=(x,z)=>Landscape.elevation[Landscape.id(x,z)];
assert.equal(clean.tiles.length,56);
assert.deepEqual([-12,-9,-6,-3,0,3,6,9,12].map(z=>clean.tiles.filter(t=>t.z===z).length),[4,6,6,8,8,8,6,6,4]);
assert(clean.tiles.every(t=>Math.abs(Lg(t.x,t.z))<.6));
assert(Math.abs(Lg(13.5,0)-Lg(9,5))>.02);
assert(Terrain.passable(clean));
for(const c of [{iron:true},{goldBearing:true},{}]){
 const k=Landscape.id(13,0),cell={...c,base:0,dirt:0,ore:0};
 assert.equal(Terrain.surfaceColor(k,cell),Landscape.tint[k]);
 cell.base=-.2;const shallow=Terrain.surfaceColor(k,cell);
 assert.notEqual(shallow,Landscape.tint[k]);
 cell.base=-.5;const exposed=Terrain.surfaceColor(k,cell);
 assert.notEqual(exposed,shallow);
 if(c.iron)assert(exposed[0]>2*exposed[1]);
 if(c.goldBearing)assert(exposed[1]>.6);
 cell.dirt=1;assert.notEqual(Terrain.surfaceColor(k,cell),exposed);
}
assert(!Terrain.rampGradeReady(clean)&&!Terrain.rampGradeReady(clean,true));
assert(!Terrain.needsAccessRamp(clean),"A fresh quarry starts without ramp work");
const accessible=createModel();Terrain.init(accessible);
for(let x=3;x<=21;x+=.5)for(let z=-2;z<=2;z+=.5){
 accessible.surface[Landscape.id(x,z)].base=-Math.min(1,(x-3)*.2)-Lg(x,z);
}
for(let x=10;x<=19;x+=.5)for(let z=-9;z<=-4;z+=.5)accessible.surface[Landscape.id(x,z)].base=-1.6;
assert(Terrain.passable(accessible)&&!Terrain.needsAccessRamp(accessible),"Deep work with a usable entrance needs no automatic grading");
assert.deepEqual(claimBounds(clean,"northClaim"),{x0:3,x1:21,z0:-33,z1:-24});
assert.deepEqual(claimBounds(clean,"southClaim"),{x0:3,x1:21,z0:24,z1:33});
assert.deepEqual(claimBounds(clean,"neReserve"),{x0:24,x1:33,z0:-33,z1:-24});
assert.deepEqual(claimBounds(clean,"seReserve"),{x0:24,x1:33,z0:24,z1:33});
assert.deepEqual(claimBounds(clean,"goldClaim"),{x0:33,x1:45,z0:-6,z1:6});
const north=claimTiles(clean,"northClaim"),south=claimTiles(clean,"southClaim"),hardRock=claimTiles(clean,"neReserve"),seRock=claimTiles(clean,"seReserve"),gold=goldClaimTiles();
assert.equal(north.length,14);assert.equal(south.length,14);assert.equal(hardRock.length,6);assert.equal(seRock.length,6);
assert(north.every(t=>t.x>3&&t.x<21&&t.z>-33&&t.z<-24)&&!north.some(t=>t.x===4.5&&t.z===-31.5)&&!north.some(t=>t.x===19.5&&t.z===-25.5)&&north.some(t=>t.x===4.5&&t.z===-28.5),"North claim is a stepped parcel with clipped corners");
assert(south.every(t=>t.x>3&&t.x<21&&t.z>24&&t.z<33)&&!south.some(t=>t.x===4.5&&t.z===31.5)&&!south.some(t=>t.x===19.5&&t.z===25.5)&&south.some(t=>t.x===19.5&&t.z===28.5),"South claim mirrors the northern stepped parcel");
assert(!hardRock.some(t=>t.x===25.5&&t.z===-31.5)&&!hardRock.some(t=>t.x===31.5&&t.z===-31.5)&&!hardRock.some(t=>t.x===25.5&&t.z===-25.5)&&hardRock.some(t=>t.x===31.5&&t.z===-25.5),"Northeast reserve clips three corners");
assert(!seRock.some(t=>t.x===25.5&&t.z===25.5)&&!seRock.some(t=>t.x===25.5&&t.z===31.5)&&!seRock.some(t=>t.x===31.5&&t.z===31.5)&&seRock.some(t=>t.x===31.5&&t.z===25.5),"Southeast reserve mirrors the northeast parcel");
assert(gold.every(t=>t.x>33&&t.x<45&&t.z>-6&&t.z<6)&&!gold.some(t=>t.x===34.5&&t.z===-4.5)&&!gold.some(t=>t.x===43.5&&t.z===4.5)&&gold.some(t=>t.x===37.5&&t.z===4.5),"Gold prospect clips its four corners");
const northOre=north.filter(t=>t.ore).length;
assert(northOre>0&&northOre<north.length,"North claim mixes topsoil with a few iron seams");
assert(south.every(t=>t.ore),"South claim carries iron in every block");
assert(hardRock.every(t=>t.ore),"Reserves are all hard-rock iron blocks");
assert(goldClaimTiles().length===12&&goldClaimTiles().every(t=>t.gold));
const old=clean;old.cash=43210;old.hired=true;old.exHired=true;old.exBucketUpgrade=true;old.northClaim=true;installClaimTiles(old,claimTiles(old,"northClaim"));
old.load={dirt:2,ore:3};old.sold=12;old.truck.x=-3.5;
old.loader={x:29,z:0,yaw:0,lift:-.48,curl:.1,cargo:{dirt:1,ore:0},hired:true,auto:true,bucketUpgrade:true};
old.dozer={x:13,z:0,yaw:0,blade:.5,ripper:.2,ripped:9,pushed:8,hired:true,auto:true,completed:[-10]};
old.parkedHaulers=[{id:2,truck:{x:33,z:15,yaw:0,tip:0},load:{dirt:0,ore:2},hired:true,job:{phase:"toSale"}},{id:3,truck:{x:41,z:0,yaw:0,tip:0,miningTruck:true},load:{dirt:1,ore:0},hired:false}];
old.haulerId=1;delete old.mapRev;
const raw=JSON.stringify(old);assert(!raw.includes("mapRev"));
const restored=parseSave(raw);
assert.equal(restored.mapRev,3);assert.equal(restored.cash,43210);assert(restored.hired&&restored.exHired&&restored.exBucketUpgrade);
assert.equal(restored.tiles.length,70);assert.equal(restored.sold,12);assert.equal(restored.truck.x,-3);assert.equal(restored.truck.z,4);
assert.equal(mass(restored.load),5);assert.equal(restored.surface[Landscape.id(13.5,0)].base,0);
assert.equal(claimBounds(restored,"northClaim").z0,-33);assert(!restored.pitRamp&&!restored.claimRamps);
assert(restored.loader.hired&&restored.loader.cargo.dirt===1&&restored.loader.x<0);
assert(restored.dozer.hired&&restored.dozer.pushed===8&&restored.dozer.completed.length===0);
assert.equal(restored.parkedHaulers.length,2);assert(restored.parkedHaulers[0].hired&&restored.parkedHaulers[0].truck.x<0&&!restored.parkedHaulers[0].job);
assert(restored.parkedHaulers[1].truck.miningTruck===true&&restored.parkedHaulers[1].load.dirt===1);
assert(validClaim(restored,56));
const mid=createModel();mid.mapRev=2;mid.cash=25000;mid.exBucketUpgrade=true;const moved=parseSave(JSON.stringify(mid));
assert.equal(moved.mapRev,3);assert.equal(moved.cash,25000);assert(moved.exBucketUpgrade);
assert.equal(parseSave(JSON.stringify({...createModel(),cash:77})).mapRev,3);
console.log("Claim identities (topsoil, iron, hard rock, gold wash) and old-save migration passed.");
`)(assert);

// Production check names the current slowdown and points to the next purchase.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);
const run=rt=>productionHint(s,{selected:"watch",exAuto:true,truckAuto:true,...rt});
let h=run({selected:"ex"});
assert.equal(h.key,"noDriver");assert.equal(h.action,"dealer");assert.equal(h.tab,"Fleet");assert.equal(h.target,"fleetList");assert.equal(h.label,"Hire driver · $500");assert.equal(h.status,"Hauler has no driver");
s.hired=true;h=run({});
assert.equal(h.key,"noOperator");assert.equal(h.tab,"Fleet");assert.equal(h.target,"hireFleetEx");assert.equal(h.label,"Hire excavator operator · $750");
s.exHired=true;s.auto=false;h=run({truckAuto:false});
assert.equal(h.key,"truckPaused");assert.equal(h.action,"options");assert.equal(h.tab,"Fleet");assert.equal(h.target,"resumeFleet");
s.auto=true;s.exAuto=false;h=run({exAuto:false});
assert.equal(h.key,"exPaused");assert.equal(h.action,"options");assert.equal(h.target,"resumeFleet");
s.exAuto=true;h=run({});
assert.equal(h.key,"noFreeTruck");assert.equal(h.status,"No free truck");assert.equal(h.tab,"Buy");assert.equal(h.target,"buyHauler");assert.equal(h.label,"Buy hauler · $4,500");
s.goldFeed=2;h=run({});
assert.equal(h.key,"goldStuck");assert.equal(h.tab,"Plants");assert.equal(h.target,"buyGoldPlant");assert.equal(h.label,"Build gold plant · $16,000");
s.goldPlant=true;s.goldFeed=20;h=run({});
assert.equal(h.key,"goldSlow");assert.equal(h.tab,"Plants");assert.equal(h.target,"buyGoldSluice");assert.equal(h.label,"Upgrade sluice · $12,000");
s.goldFeed=0;s.goldSluice=true;
Terrain.deposit(s,{x:-23.25,z:11},10,0,0);assert(hopperBacklog(s)>=6);
h=run({});assert.equal(h.key,"hopperFull");assert.equal(h.tab,"Plants");assert.equal(h.target,"buyConveyor");assert.equal(h.label,"Install conveyor · $9,500");
s.conveyorUpgrade=true;h=run({exPhase:"waitTruck",exStatus:"Waiting for hauler"});
assert.equal(h.key,"noFreeTruck");assert.equal(h.tab,"Buy");assert.equal(h.target,"buyHauler");assert.equal(h.label,"Buy hauler · $4,500");
s.cash=100000;assert.equal(purchaseHauler(s),null);h=run({exPhase:"waitTruck",exStatus:"Waiting for hauler"});
assert.equal(h.key,"parkedNoDriver");assert.equal(h.status,"Hauler 02 has no driver");assert.equal(h.tab,"Fleet");assert.equal(h.target,"fleetList");assert.equal(h.label,"Hire driver · $500");
s.parkedHaulers[0].hired=true;h=run({exPhase:"waitTruck",exStatus:"Waiting for hauler"});
assert.equal(h.key,"noFreeTruck");assert.equal(h.target,"buyHauler");
assert.equal(purchaseHauler(s),null);for(const v of s.parkedHaulers)v.hired=true;
h=run({exPhase:"waitTruck",exStatus:"Waiting for hauler"});
assert.equal(h.key,"noFreeTruck");assert.equal(h.tab,"Upgrades");assert.equal(h.target,"buyHaulFleet");assert.equal(h.label,"Upgrade haul fleet · $24,000");
s.haulFleetUpgrade=true;h=run({exPhase:"waitTruck",exStatus:"Waiting for hauler"});
assert.equal(h.key,"noFreeTruck");assert.equal(h.tab,"Buy");assert.equal(h.target,"buyMineTruck");assert.equal(h.label,"Buy mining truck · $35,000");
assert.equal(purchaseMineTruck(s),null);for(const v of s.parkedHaulers)v.hired=true;
h=run({exStatus:"No safe face in Quarry floor — clear access or assign another claim"});
assert.equal(h.key,"noFace");assert.equal(h.tab,"Claims");assert.equal(h.target,"buyGoldClaim");assert.equal(h.label,"Open the gold prospect · $20,000");
s.oreSorter=s.washPlant=s.goldClaim=s.exBucketUpgrade=s.northClaim=s.southClaim=s.neReserve=s.seReserve=true;
h=run({});assert.equal(h.key,"complete");assert.equal(h.action,null);assert.equal(h.label,"");
// One hired truck keeps the second-hauler advice between haul cycles; two hired trucks then show the next upgrade.
const fresh=createModel();Terrain.init(fresh);initFleet(fresh);fresh.hired=fresh.exHired=true;fresh.auto=fresh.exAuto=true;
let fh=productionHint(fresh,{selected:"watch",exAuto:true,truckAuto:true});
assert.equal(fh.key,"noFreeTruck");assert.equal(fh.target,"buyHauler");assert.equal(fh.label,"Buy hauler · $4,500");
assert.equal(purchaseHauler(fresh),null);
fh=productionHint(fresh,{selected:"watch",exAuto:true,truckAuto:true});
assert.equal(fh.key,"parkedNoDriver");assert.equal(fh.status,"Hauler 02 has no driver");assert.equal(fh.label,"Hire driver · $500");
fresh.parkedHaulers[0].hired=true;
fh=productionHint(fresh,{selected:"watch",exAuto:true,truckAuto:true});
assert.equal(fh.key,"steady");assert.equal(fh.status,"Income is steady");assert.equal(fh.tab,"Plants");assert.equal(fh.target,"buyOreSorter");assert.equal(fh.label,"Install ore sorter · $4,500");
console.log("Production check names missing operators, hopper backlogs, idle excavators and no free truck, and points to the next purchase.");
`)(assert);

// Offline catch-up pays only hired active crews, adds cash and hopper stock, and caps long absences.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const now=Date.UTC(2026,11,21,18,0,0),s=createModel();Terrain.init(s);initFleet(s);
assert.equal(s.sound,false);assert.equal(s.lastSeen,0);
s.lastSeen=now-2*3600*1000;
assert.equal(offlineCatchUp(s,now),null,"no hired crew means no catch-up");
s.exHired=true;s.exAuto=true;s.hired=true;s.auto=true;
s.lastSeen=now-2*3600*1000;
const before=s.cash,stockOf=st=>Object.values(st.surface).reduce((n,c)=>n+Terrain.mass(c),0),stockBefore=stockOf(s);
const r=offlineCatchUp(s,now);
assert(r&&r.tons===24&&r.cash===1752&&r.stock>0);assert.equal(r.trucks,1);assert.equal(r.claim,"original");assert.equal(r.label,"2 h");assert.equal(r.capped,false);
assert.equal(s.lastSeen,now);assert(Math.abs(s.cash-before-r.cash)<1);assert(stockOf(s)>stockBefore+1);assert.equal(r.tons,r.sold+r.stock);
assert.equal(offlineCatchUp(s,now),null,"same timestamp pays nothing");
s.lastSeen=now-30000;assert.equal(offlineCatchUp(s,now),null,"under one minute pays nothing");
s.lastSeen=now-100*3600*1000;const capped=offlineCatchUp(s,now);assert(capped&&capped.capped);assert.equal(capped.seconds,7200);assert.equal(capped.tons,24);assert.equal(capped.label,"100 h");
s.cash=200000;purchaseHauler(s);purchaseHauler(s);buyHaulFleet(s);purchaseMineTruck(s);
for(const v of s.parkedHaulers)v.hired=true;
s.lastSeen=now-8*3600000;const fleet=offlineCatchUp(s,now);
assert.equal(fleet.trucks,4);assert.equal(fleet.tons,96);assert.equal(fleet.cash,7009);assert.equal(fleet.stock,28.8);
s.lastSeen=now+5000;assert.equal(offlineCatchUp(s,now),null,"a backwards clock pays nothing");
assert.match(offlineReportText(r),/added to cash/);assert.match(offlineReportText(capped),/capped at 2 hours/);
assert.equal(formatDuration(3720),"1 h 02 m");assert.equal(formatDuration(300),"5 min");
console.log("Offline catch-up pays only hired active crews, adds cash and hopper stock, caps long absences and ignores short or backwards clocks.");
`)(assert);

// Goal pointer targets the hopper, ramp work and claims; minimap shows owned and locked claims plus machines.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);
let p=goalPointer(s,"ex");
assert.equal(p.goalId,"firstLoad");assert.equal(p.kind,"hopper");assert.equal(p.label,"Receiving hopper");assert.equal(p.x,-23.25);assert.equal(p.z,11);
assert(p.distance>20);assert.equal(p.compass,compassDirection(-23.25,11).name);
s.rampRequested=true;p=goalPointer(s,"ex");assert.equal(p.kind,"ramp");assert.equal(p.label,"West pit access ramp");assert.equal(p.x,3);assert.equal(p.z,0);
s.rampRequested=false;s.sold=25;p=goalPointer(s,"ex");assert.equal(p.goalId,"firstOperator");assert.equal(p.kind,"truck");assert.equal(p.label,"Hauler 01");
s.hired=true;assert.equal(goalTarget(s,"firstOperator").label,"Excavator 01");
p=goalPointer(s,"ex");assert.equal(p.goalId,"secondHauler");assert.equal(p.kind,"loading");assert.equal(p.label,"Quarry loading bay");
s.cash=100000;assert.equal(buyNorthClaim(s),null);assert.equal(purchaseHauler(s),null);s.parkedHaulers[0].hired=true;
assert.equal(goalTarget(s,"northClaim").kind,"claim");assert.equal(goalTarget(s,"gold").claim,"goldClaim");assert.equal(goalTarget(s,"ironEmpire").claim,"southClaim");
const m=minimapModel(s,"ex");
assert.equal(m.claims.length,7);assert(m.claims.find(c=>c.key==="northClaim").owned);assert(!m.claims.find(c=>c.key==="southClaim").owned);
assert.equal(m.active,"original");assert.equal(m.hopper.x,-23.25);assert(m.goal&&m.goal.label);assert(m.self&&m.self.kind==="ex");
assert.equal(m.machines.filter(v=>v.kind==="truck").length,2);assert.equal(minimapModel(s,"watch").self,null);
assert.deepEqual(compassDirection(0,-1),{degrees:0,name:"N",arrow:"↑"});
assert.deepEqual(compassDirection(1,0),{degrees:90,name:"E",arrow:"→"});
assert.match(saveFileName(new Date("2026-12-21T18:55:00Z")),/^living-mine-save-202612211855\.json$/);
const raw=JSON.stringify(s);assert.equal(parseSave(raw).tiles.length,s.tiles.length);
console.log("Goal pointer targets hopper, ramp and claims; minimap lists owned and locked claims, machines and goal; save file names are valid.");
`)(assert);

// Build 84: repeatable site contracts use every material and scale rewards between cycles.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);
let v=contractView(s);
assert.equal(v.id,"topsoil");assert.equal(v.number,1);assert.equal(v.target,40);assert.equal(v.reward,1200);assert(!v.done);assert.match(v.detail,/topsoil/);
assert.match(claimContract(s),/not complete/);
const startCash=s.cash;Terrain.receive(s,39,0);assert.equal(contractView(s).progress,39);assert(!contractView(s).done);
Terrain.receive(s,1,0);v=contractView(s);assert(v.done);const reward1=v.reward;
assert.equal(claimContract(s),null);assert.equal(s.contractsDone,1);assert.equal(s.cash,startCash+40*24+reward1);
v=contractView(s);assert.equal(v.id,"iron");assert.equal(v.target,30);
Terrain.receive(s,0,30);v=contractView(s);assert(v.done);const reward2=v.reward;assert.equal(claimContract(s),null);
v=contractView(s);assert.equal(v.id,"gold");assert.equal(v.target,12);Terrain.receive(s,0,0,12);v=contractView(s);assert(v.done);const reward3=v.reward;assert.equal(claimContract(s),null);
v=contractView(s);assert.equal(v.id,"mixed");assert.equal(v.target,90);Terrain.receive(s,45,25);assert(!contractView(s).done);Terrain.receive(s,20,0);v=contractView(s);assert(v.done);const reward4=v.reward;assert.equal(claimContract(s),null);
v=contractView(s);assert.equal(v.id,"topsoil");assert.equal(v.number,5);assert.equal(v.cycle,1);assert.equal(v.reward,Math.round(1200*1.25));assert(v.reward>reward1);
assert.equal(s.materialSold.dirt,40+45+20);assert.equal(s.materialSold.ore,30+25);assert.equal(s.materialSold.gravel,12);
const copy=parseSave(JSON.stringify(s));assert.equal(copy.contractsDone,4);assert.equal(contractView(copy).id,"topsoil");
console.log("Site contracts: repeatable cycle, dirt, iron, gold and mixed orders, rewards and save persistence passed.");
`)(assert);

// Build 90: players choose the next order, and focused extra crews supply it.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);s.cash=100000;
assert.equal(buyNorthClaim(s),null);assert.equal(buyNorthClaim(s,true),null);
assert.equal(buyGoldPlant(s),null);assert.equal(buyGoldClaim(s),null);
assert.equal(chooseContract(s,"bogus"),"Unknown contract.");
Terrain.receive(s,15,0);assert.equal(chooseContract(s,"iron"),null);
assert.equal(contractView(s).id,"iron");assert.equal(contractView(s).progress,0);
Terrain.receive(s,0,30);assert(contractView(s).done);assert.match(chooseContract(s,"topsoil"),/Claim the finished/);
const cash=s.cash,reward=contractView(s).reward;assert.equal(claimContract(s),null);assert.equal(s.cash,cash+reward);assert.equal(contractView(s).id,"gold");
assert.equal(hireExtraCrew(s),null);assert.equal(hireExtraCrew(s),null);
assert.equal(setContractFocus(s,true),null);assert.equal(s.contract.focus,true);
assert(s.crews.every(c=>c.claim==="goldClaim"),"focus moves active crews to claims that supply needed material");
assert.match(assignExtraCrew(s,s.crews[0].id,"northClaim"),/focus/i);
const gravel=s.materialSold.gravel;
let held=0;
for(let i=0;i<320&&held<.4;i++){updateExtraCrews(s,.5);held=s.crews.reduce((n,c)=>n+(c.bucket?.gravel||0),0);}
assert(held>.4,"focused crews must dig contract material");
// Deliver the focused crews' buckets as the hired hauler fleet does.
for(const c of s.crews){const got=c.bucket?.gravel||0;c.bucket.gravel=0;if(got>0)Terrain.receive(s,0,0,got);}
assert(s.materialSold.gravel-gravel>.4,"focused crews must supply the contract material");assert(contractView(s).progress>0);
assert.equal(toggleExtraCrew(s,s.crews[0].id),null);assert.equal(s.crews[0].active,false);
assert.equal(chooseContract(s,"topsoil"),null);
assert.equal(s.crews[0].claim,"goldClaim");assert.equal(s.crews[1].claim,"northClaim");
assert.equal(setContractFocus(s,false),null);assert.equal(s.crews[1].claim,"northClaim");
assert.equal(assignExtraCrew(s,s.crews[1].id,"southClaim"),null);assert.equal(s.crews[1].claim,"southClaim");
const copy=parseSave(JSON.stringify(s));assert.equal(copy.contract.focus,false);assert.equal(contractView(copy).id,"topsoil");
assert.equal(createModel().contract.focus,false);
console.log("Contract choice and focus: choose order, claim lock, focus moves active extra crews, supplies contract material, pause and save passed.");
`)(assert);

// Build 84: extra excavation crews mine owned claims, conserve material, pause and save.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);s.cash=60000;
assert.equal(buyNorthClaim(s),null);
assert.equal(hireExtraCrew(s),null);assert.equal(s.crews.length,1);assert.equal(s.crews[0].claim,"original");
assert.equal(assignExtraCrew(s,s.crews[0].id,"southClaim"),"That claim is not owned.");
assert.equal(assignExtraCrew(s,s.crews[0].id,"northClaim"),null);
const c=s.crews[0],beforeAvail=claimSurvey(s,"northClaim").available,beforeCash=s.cash;
const inv=()=>Object.values(s.surface).reduce((n,cell)=>n+cell.base*5/36+mass(cell),mass(s.bucket)+mass(s.load)+s.sold+s.crews.reduce((n,c)=>n+mass(c.bucket),0));
const before=inv();
for(let i=0;i<40;i++)updateExtraCrews(s,.5);
assert(c.produced>2,"extra crew must mine its assigned claim");assert(claimSurvey(s,"northClaim").available<beforeAvail);
assert.equal(s.cash,beforeCash);assert.equal(s.sold,0);assert.equal(mass(c.bucket),4);assert(Math.abs(inv()-before)<1e-6);assert.match(c.status,/hauler/);
assert.equal(assignExtraCrew(s,c.id,"goldClaim"),"That claim is not owned.");
assert.equal(hireExtraCrew(s),null);assert.equal(hireExtraCrew(s),"Crew limit reached.");
assert.equal(toggleExtraCrew(s,c.id),null);assert.equal(c.active,false);const produced=c.produced;
updateExtraCrews(s,1);assert.equal(c.produced,produced);
assert.equal(toggleExtraCrew(s,s.crews[1].id),null);assert.equal(updateExtraCrews(s,1),0);
assert.equal(toggleExtraCrew(s,c.id),null);assert(c.active);
const copy=parseSave(JSON.stringify(s));assert.equal(copy.crews.length,2);assert.equal(copy.crews[0].claim,"northClaim");assert(copy.crews[0].xp>0);
// Before Build 100, a career could own both crews without either machine.
for(const crew of copy.crews){delete crew.machine;delete crew.bucket;crew.ready=false;crew.claim="original";crew.active=true;}
const paid=copy.cash;
const [first,second]=copy.crews.map(crew=>crewMachine(copy,crew));
assert(first&&second&&dist(first,second)>3.8);assert.equal(copy.cash,paid);
assert(parkedEquipment(copy).includes(second));
updateExtraCrews(copy,.1);
for(const m of [first,second])assert(m.target&&dist(m,m.target)<=5.6);
assert.deepEqual(parseSave(JSON.stringify(copy)).crews[0].machine,first);
console.log("Extra excavation crews: hire, claim assignment, physical digging, material conservation, pause and save passed.");
`)(assert);

// Two hires sharing the last gold pocket must not cycle through empty stands.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);s.cash=100000;
buyGoldPlant(s);buyGoldClaim(s);hireExtraCrew(s);hireExtraCrew(s);
for(const c of s.crews)assignExtraCrew(s,c.id,"goldClaim");
for(const cell of Object.values(s.surface))if(cell.goldBearing)cell.base=-3;
s.surface[Landscape.id(40.5,0)].base=0;
Object.assign(s.ex,{x:39,z:0});
let changes=0;
for(let i=0;i<600;i++){
 const last=s.crews.map(c=>crewMachine(s,c));updateExtraCrews(s,.05);
 for(const [j,c] of s.crews.entries())if(crewMachine(s,c)!==last[j])changes++;
}
assert.equal(changes,0);
assert.equal(s.crews[1].needsClaim,"Last gold patch already assigned");
assert.equal(s.crews[0].needsClaim,"No clear gold face");
Object.assign(s.ex,{x:-5,z:0});
updateExtraCrews(s,4);
assert(s.crews[0].produced>0);assert.equal(s.crews[1].produced,0);
assert.equal(assignExtraCrew(s,s.crews[1].id,"original"),null);
updateExtraCrews(s,.2);assert(s.crews[1].produced>0);assert(!s.crews[1].needsClaim);
console.log("Last gold pocket: no bouncing, lead resumes and second crew reassigns.");
`)(assert);

// A restored prospect from Build 99 earns the same one-time reward as a new completion.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);s.cash=100000;buyGoldPlant(s);buyGoldClaim(s);
const before=s.cash;
s.restoration={claim:"goldClaim"};const report=completeRestoration(s);
assert(report.unlocked&&report.bonus===RESTORE_GRANT);assert.equal(s.cash,before+RESTORE_GRANT);
assert(!claimMineable(s,"goldClaim")&&claimMineable(s,"creekGold"));
assert(claimSurvey(s,"creekGold").available>150);assert(assignClaim(s,"creekGold"));
assert.equal(activeClaim(s),"creekGold");assert(validClaim(s,56));
const old=createModel();Terrain.init(old);old.cash=100000;buyGoldPlant(old);buyGoldClaim(old);old.restored.goldClaim=true;
const loaded=parseSave(JSON.stringify(old)),again=parseSave(JSON.stringify(loaded));
assert.equal(loaded.cash,old.cash+RESTORE_GRANT);assert.equal(again.cash,loaded.cash);assert.equal(again.tiles.length,80);
assert.equal(hireExtraCrew(again),null);assert.equal(assignExtraCrew(again,2,"creekGold"),null);
assert(updateExtraCrews(again,.2)>0);
console.log("Restoration rewards and North Creek Gold survive reload without duplicate payments.");
`)(assert);

// Build 84: paid site restoration uses the dozer and closes a worked-out claim.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);s.cash=60000;
assert.equal(buyNorthClaim(s),null);assert.equal(buyDozer(s),null);
assert.match(startRestoration(s,"northClaim"),/Hire a dozer operator/);
s.dozer.hired=true;s.workClaim="northClaim";s.goldFocus=false;
assert(!restorationReady(s,"northClaim"));assert.match(startRestoration(s,"northClaim"),/still has/);
for(const [k,cell] of Object.entries(s.surface)){
 const p=Landscape.coords(+k);
 if(claimContains(s,"northClaim",p.x,p.z)){cell.base=-3;cell.dirt=0;cell.ore=0;cell.gravel=0;}
}
assert(claimSurvey(s,"northClaim").available<1);assert(restorationReady(s,"northClaim"));
const cash=s.cash;assert.equal(startRestoration(s,"northClaim"),null);assert.equal(s.cash,cash-RESTORE_PRICE);
assert(s.restoration&&s.dozer.auto);assert.notEqual(activeClaim(s),"northClaim");
assert.equal(updateRestoration(s,10),null);assert(s.restoration.elapsed>=10);
const cashBeforeGrant=s.cash,report=updateRestoration(s,20);assert(report&&report.claim==="northClaim");assert.equal(report.grant,RESTORE_GRANT);assert.equal(s.cash,cashBeforeGrant+RESTORE_GRANT);
assert(claimRestored(s,"northClaim"));assert(!s.restoration);assert.equal(claimSurvey(s,"northClaim").available,0);assert(!restorationReady(s,"northClaim"));
assert.equal(assignClaim(s,"northClaim"),false);assert.equal(claimMineable(s,"northClaim"),false);
let kept=0;for(const [k,cell] of Object.entries(s.surface)){
 const p=Landscape.coords(+k);
 if(claimContains(s,"northClaim",p.x,p.z)){kept++;assert.equal(cell.base,0);assert.equal(cell.iron,undefined);assert.equal(Terrain.mass(cell),0);}
}
assert(kept>0);
const copy=parseSave(JSON.stringify(s));assert(claimRestored(copy,"northClaim"));assert(!copy.restoration);
console.log("Site restoration: paid dozer work, reclamation grant, automatic claim switch, safe closure, zeroed worked-out ground and save passed.");
`)(assert);

// Build 84: road wear slows trucks, rain worsens it and operator/driver repair restores speed.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);
const idle=haulerDriveSpeed(s,s.truck,{dirt:0,ore:0},true);
recordHaulDelivery(s,1,200,1000);assert(s.roadWear>0.1);assert(haulerDriveSpeed(s,s.truck,{dirt:0,ore:0},true)<idle);assert(roadSpeedFactor(s)<1);
const rain=createModel();Terrain.init(rain);rain.worldClock=150;recordHaulDelivery(rain,1,200,1000);assert(rain.roadWear>s.roadWear,"rain adds road wear");
const roadwise=createModel();Terrain.init(roadwise);roadwise.worldClock=150;roadwise.hired=true;gainOperatorXp(roadwise,"truck",100);
assert.equal(operatorLevel(roadwise,"truck"),2);assert.equal(setOperatorSpec(roadwise,"truck","roadwise"),null);recordHaulDelivery(roadwise,1,200,1000);
assert(roadwise.roadWear<rain.roadWear*.6,"Roadwise halves wear");
const clean=createModel();Terrain.init(clean);assert.match(requestRoadRepair(clean),/Buy a bulldozer/);
clean.cash=60000;assert.equal(buyDozer(clean),null);clean.dozer.hired=true;clean.dozer.auto=false;clean.roadWear=.5;
assert.equal(requestRoadRepair(clean),null);assert(clean.roadRepair&&clean.dozer.auto);
assert(serviceHaulRoad(clean,10)>0);const plainWear=clean.roadWear;
const roadcrew=createModel();Terrain.init(roadcrew);roadcrew.cash=60000;assert.equal(buyDozer(roadcrew),null);roadcrew.dozer.hired=true;roadcrew.roadWear=.5;gainOperatorXp(roadcrew,"dozer",100);
assert.equal(setOperatorSpec(roadcrew,"dozer","roadcrew"),null);assert.equal(requestRoadRepair(roadcrew),null);serviceHaulRoad(roadcrew,10);assert(roadcrew.roadWear<plainWear);
for(let i=0;i<80;i++)serviceHaulRoad(clean,1);assert.equal(clean.roadWear,0);assert.equal(clean.roadRepair,false);
assert(haulerDriveSpeed(clean,clean.truck,{dirt:0,ore:0},true)===idle);
const auto=createModel();Terrain.init(auto);auto.cash=60000;assert.equal(buyDozer(auto),null);auto.dozer.hired=auto.dozer.auto=true;auto.roadWear=.5;serviceHaulRoad(auto,.1);
assert(auto.roadRepair&&auto.roadWear<.5,"dozer operator starts repair on a worn road");
console.log("Haul road wear: wet weather, speed loss, Roadwise, dozer repair, Road crew bonus and automatic repair passed.");
`)(assert);

// Build 84: operators earn XP from work, unlock specialisations and keep them in saves.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=state;Terrain.init(s);initFleet(s);
assert.equal(operatorLevel(s,"ex"),1);assert.equal(operatorSpec(s,"ex"),"");
assert.match(setOperatorSpec(s,"ex","fast"),/level 2/);assert.equal(gainOperatorXp(s,"truck",100),0);assert.equal(operatorXp(s,"truck"),0);
s.hired=true;assert.equal(gainOperatorXp(s,"truck",100),2);assert.equal(operatorXp(s,"truck"),100);assert.equal(operatorLevel(s,"truck"),2);
const baseSpeed=haulerDriveSpeed(s,s.truck,{dirt:0,ore:0},true);
assert.equal(setOperatorSpec(s,"truck","safe"),null);assert(haulerDriveSpeed(s,s.truck,{dirt:0,ore:0},true)>baseSpeed*1.09);
assert.equal(setOperatorSpec(s,"truck","bad"),"Unknown specialisation.");assert.equal(setOperatorSpec(s,"nope","safe"),"Unknown operator role.");
s.exHired=true;gainOperatorXp(s,"ex",100);assert.equal(operatorLevel(s,"ex"),2);
const baseRates=motionRates(100);assert.equal(setOperatorSpec(s,"ex","fast"),null);const fastRates=exRates(true);
assert(Math.abs(fastRates.boom-baseRates.boom*1.12)<1e-9);
assert.equal(setOperatorSpec(s,"ex","sharp"),null);s.operators.ex.xp=100;gainOperatorXp(s,"ex",10);assert.equal(operatorXp(s,"ex"),112.5);
s.cash=60000;assert.equal(buyDozer(s),null);s.dozer.hired=true;gainOperatorXp(s,"dozer",100);assert.equal(operatorLevel(s,"dozer"),2);
const blade=dozerBladeGain(s.dozer);assert.equal(setOperatorSpec(s,"dozer","grading"),null);assert(Math.abs(dozerBladeGain(s.dozer)-blade*1.25)<1e-9);
assert.equal(buyLoader(s),null);s.loader.hired=true;gainOperatorXp(s,"loader",100);assert.equal(operatorLevel(s,"loader"),2);assert.equal(setOperatorSpec(s,"loader","quick"),null);
const copy=parseSave(JSON.stringify(s));assert.equal(operatorSpec(copy,"ex"),"sharp");assert.equal(operatorLevel(copy,"truck"),2);assert.equal(operatorSpec(copy,"loader"),"quick");
s.operators.loader.xp=100000;assert.equal(operatorLevel(s,"loader"),OPERATOR_MAX_LEVEL);
console.log("Operators: XP from work, level 2 unlock, all specialisations, stat effects and save persistence passed.");
`)(assert);

// Build 84: shift reports close every three minutes and keep a bounded production history.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);
assert.equal(updateShift(s,100),null);assert.equal(s.shift.seconds,100);
Terrain.receive(s,10,5,2);assert.equal(s.shift.tons,17);assert.equal(s.shift.dirt,10);assert.equal(s.shift.ore,5);assert.equal(s.shift.gravel,2);
const materialCash=s.shift.cash;assert(materialCash>0);
s.goldPlant=true;Terrain.receive(s,0,0,4);Terrain.processGold(s,1);assert(s.shift.gold>0);assert(s.shift.cash>materialCash);
const expectedCash=s.shift.cash,report=updateShift(s,80);
assert(report&&report.number===1);assert.equal(report.tons,21);assert.equal(report.dirt,10);assert.equal(report.ore,5);assert.equal(report.gravel,6);assert(report.cash>=expectedCash-2);assert(report.gold>0);
assert.equal(s.shiftNumber,2);assert.equal(s.shift.seconds,0);assert.equal(s.shift.tons,0);assert.equal(s.history.length,1);assert.equal(s.history[0].number,1);
const carry=updateShift(s,200);assert.equal(carry.number,2);assert.equal(s.shift.seconds,20);
for(let i=0;i<20;i++)updateShift(s,180);
assert.equal(s.history.length,SHIFT_HISTORY_LIMIT);assert.equal(s.history[0].number,22);assert.equal(s.shiftNumber,23);
const copy=parseSave(JSON.stringify(s));assert.equal(copy.history.length,SHIFT_HISTORY_LIMIT);assert.equal(copy.history[0].number,22);assert.equal(copy.shiftNumber,23);
console.log("Shift report: timer, material and gold totals, carry-over, history cap and save persistence passed.");
`)(assert);

// Build 84: step-by-step first-job coaching follows real player progress.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();Terrain.init(s);initFleet(s);
let c=coachView(s);assert.equal(c.number,1);assert.equal(c.total,5);assert.equal(c.id,"scoop");assert(!c.done&&!c.hidden);
assert.equal(updateCoach(s),false);
s.bucket.dirt=.5;assert(updateCoach(s));assert.equal(coachView(s).number,2);assert.equal(coachView(s).id,"dump");
s.bucket.dirt=0;s.load.ore=.5;assert(updateCoach(s));assert.equal(coachView(s).number,3);assert.equal(coachView(s).id,"sell");
s.load.ore=0;s.sold=.2;assert(updateCoach(s));assert.equal(coachView(s).number,4);assert.equal(coachView(s).id,"hire");
s.hired=true;assert(updateCoach(s));assert.equal(coachView(s).number,5);assert.equal(coachView(s).id,"grow");
s.parkedHaulers.push({id:2,truck:{},load:{dirt:0,ore:0},hired:false});assert(updateCoach(s));c=coachView(s);assert(c.done&&c.hidden);assert.equal(c.title,"");assert.equal(updateCoach(s),false);
const hidden=createModel();hidden.coach.hidden=true;assert.equal(coachView(hidden).hidden,true);assert.equal(updateCoach(hidden),false);
const old=createModel();old.hired=true;delete old.coach;const restored=initBuild84(old);assert(restored.coach.done&&restored.coach.hidden);
const fresh=createModel();assert(!fresh.coach.done&&!fresh.coach.hidden);
console.log("First-job coaching: five steps follow scoop, load, sale, hire and growth; hide and old-save inference passed.");
`)(assert);

// Build 84: accessibility settings toggle, and old saves receive every new field safely.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const s=createModel();assert.equal(s.access.largeText,false);assert.equal(toggleAccess(s,"largeText"),true);assert(s.access.largeText);
assert.equal(toggleAccess(s,"largeText"),false);assert.equal(toggleAccess(s,"bogus"),false);
assert.equal(toggleAccess(s,"highContrast"),true);assert.equal(toggleAccess(s,"reduceMotion"),true);
const copy=parseSave(JSON.stringify(s));assert(copy.access.highContrast&&copy.access.reduceMotion);assert(!copy.access.largeText);
const raw=JSON.parse(JSON.stringify(createModel()));
for(const k of ["operators","materialSold","contract","crews","restored","restoration","shift","history","shiftNumber","contractsDone","access","coach","roadWear","roadRepair","worldClock"])delete raw[k];
raw.hired=true;raw.sold=30;
const old=parseSave(JSON.stringify(raw));
assert(old.operators&&old.operators.ex&&Number.isFinite(old.operators.ex.xp));assert(old.materialSold&&Number.isFinite(old.materialSold.dirt));
assert(old.contract&&Number.isInteger(old.contract.index)&&old.contract.focus===false);assert(Array.isArray(old.crews)&&old.crews.length===0);assert.deepEqual(old.restored,{});
assert(old.shift&&Number.isFinite(old.shift.seconds));assert(Array.isArray(old.history)&&old.history.length===0);assert(old.shiftNumber>=1);
assert(old.access&&old.access.largeText===false);assert(old.coach&&old.coach.done&&old.coach.hidden);assert.equal(old.roadWear,0);assert.equal(old.roadRepair,false);assert.equal(old.worldClock,0);
console.log("Accessibility settings persist; old saves receive safe defaults for every Build 84 feature.");
`)(assert);

// Build 84: weather and time of day cycle, persist and affect hauling.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
assert.equal(weatherAt(0).key,"clear");assert.equal(weatherAt(100).key,"overcast");assert.equal(weatherAt(150).key,"rain");assert.equal(weatherAt(200).key,"fog");assert.equal(weatherAt(239).key,"clear");
let f=weatherForecast(0);assert.equal(f.text,"Overcast in 1:30");assert.equal(f.weather,"overcast");assert.equal(f.seconds,90);
f=weatherForecast(50);assert.equal(f.text,"Overcast in 0:40");assert.equal(f.clock,"0:40");
f=weatherForecast(90);assert.equal(f.text,"Rain in 0:40");assert.equal(f.weather,"rain");
f=weatherForecast(130);assert.equal(f.text,"Fog in 0:55");
f=weatherForecast(185);assert.equal(f.text,"Clear in 0:30");
f=weatherForecast(215);assert.equal(f.text,"Overcast in 1:55");assert.equal(f.weather,"overcast");
f=weatherForecast(240);assert.equal(f.text,"Overcast in 1:30");f=weatherForecast(330);assert.equal(f.text,"Rain in 0:40");
const s=createModel();let e=environmentFor(s);
assert.equal(e.hour,8);assert.equal(e.label,"08:00 · Clear");assert.equal(e.forecastLabel,"Overcast in 1:30");assert.equal(e.forecast.text,"Overcast in 1:30");assert.equal(e.phase,"Day");assert.equal(e.day,1);assert.equal(e.haul,1);assert.equal(e.night,0);
assert.equal(clockHour(30),9);assert.equal(clockHour(480),0);assert.equal(formatClock(8.5),"08:30");assert.equal(formatClock(24),"00:00");
assert.equal(daylight(12),1);assert.equal(daylight(22),0);assert(Math.abs(daylight(19)-2/3)<1e-9);
const night=environmentFor({worldClock:450});assert.equal(night.phase,"Night");assert.equal(night.day,0);assert.equal(night.weather,"fog");assert.equal(night.label,"23:00 · Fog");assert.equal(night.forecastLabel,"Clear in 0:05");
s.worldClock=150;e=environmentFor(s);assert.equal(e.weather,"rain");assert.equal(e.haul,.9);assert(e.wear>1);assert.equal(e.forecastLabel,"Fog in 0:35");
const clear=createModel(),rain=createModel();Terrain.init(clear);Terrain.init(rain);rain.worldClock=150;
assert(haulerDriveSpeed(rain,rain.truck,{dirt:0,ore:0},true)<haulerDriveSpeed(clear,clear.truck,{dirt:0,ore:0},true));
const w=createModel();assert.equal(updateWorldClock(w,3),false);assert.equal(updateWorldClock(w,3),true);assert.equal(w.worldClock,6);
const saved=parseSave(JSON.stringify({...createModel(),worldClock:150}));assert.equal(saved.worldClock,150);assert.equal(environmentFor(saved).weather,"rain");
console.log("Weather and time: clear, overcast, rain and fog cycle; forecast countdown, day/night, haul penalty, clock persistence passed.");
`)(assert);

// Game code lives in game.js; the page carries the guide, goal, map, sound and backup controls.
{
 const html=fs.readFileSync("index.html","utf8");
 const js=fs.readFileSync("game.js","utf8");
 assert.equal(html.split("<script").length-1,4);
 // Version tags must agree across files and match the build label in game.js,
 // instead of pinning one build number that breaks on every bump.
 const tag=(html.match(/game\.js\?v=(\d+)/)||[])[1];
 assert(tag&&/^\d+$/.test(tag),"cache-bust version tag on the game scripts");
 assert(html.includes('<script src="game.js?v='+tag+'"></script>'),'game.js tag');
 assert(html.includes('<script src="terrain.js?v='+tag+'"></script>'),'terrain.js matches game.js tag');
 assert(html.includes('<script src="landscape.js?v='+tag+'"></script>'),'landscape.js matches game.js tag');
 assert(js.includes("BUILD "+tag),"game.js build label matches the script tag");
 assert(!html.includes("function start()"));
 assert(js.includes("function start()")&&js.includes('"use strict";'));
 for(const id of ["guide","guidePanel","guideClose","goalNow","goalTitle","goalProgress","goalDistance","goalList","productionNow","prodStatus","prodDetail","prodAction","sitePanel","panelToggle","panelMain","speed","sound","minimap","minimapBox","minimapView","offlinePanel","offlineText","offlineClose","downloadSave","importFile","saveFile","exportSave","importSave","saveBox","saveText","loadSave"])assert.equal(html.split('id="'+id+'"').length-1,1,id);
 for(const id of ["coach","coachStep","coachTitle","coachText","coachHide","coachRestart","contractNow","contractTitle","contractProgress","contractPick","contractFocus","contractClaim","reports","reportPanel","reportTons","reportCash","reportGold","shiftCurrent","shiftList","reportClose","accessText","accessContrast","accessMotion","weatherShade","worldStatus","weatherForecast","roadCard","operatorList","extraCrews","extraCrewFocusNote","restoreList"])assert(html.includes('id="'+id+'"'),id+" in Build 84");
 assert(html.includes("FIRST JOB ·"));assert(html.includes("SITE CONTRACT"));assert(html.includes("Shift reports"));assert(html.includes("Site restoration"));
 assert(html.includes("html.large-text")&&html.includes("html.high-contrast")&&html.includes("html.reduce-motion"));
 assert(js.includes("function applyEnvironment")&&js.includes("function refreshReports")&&js.includes("refreshRestoreList();")&&js.includes("applyAccessibility();"));
 assert(js.includes("updateExtraCrews(")&&js.includes("updateRestoration(")&&js.includes("updateShift(")&&js.includes("updateWorldClock(")&&js.includes("serviceHaulRoad(")&&js.includes("weatherForecast(")&&js.includes("forecastLabel"));
 assert(html.includes("PRODUCTION CHECK"));assert(html.includes("QUARRY MAP"));assert(html.includes("Sound off"));
 assert.match(html,/\.panel\{max-width:248px/);assert.match(html,/\.panel\.collapsed #panelMain\{display:none\}/);
 assert.match(html,/#minimapBox\{[^}]*position:absolute/);assert.match(html,/#minimap\{[^}]*width:172px/);
 const panel=html.slice(html.indexOf('<dialog id="optionsPanel"'),html.indexOf('<dialog id="dealerPanel"'));
 for(const id of ["exportSave","importSave","saveBox","saveText","loadSave"])assert(panel.includes('id="'+id+'"'),id+" in Options");
 assert(html.includes("BUILD "+tag));
 assert(js.includes("Assign gold mining crew")&&html.includes("sluice recovers gold automatically"));
 console.log("Page markup: game.js loaded once, guide and goals present, save backup sits in Options -> Career.");
}


// A Build 82 completion flag alone must not resurrect an untouched factory road.
for(const worked of [false,true]){
 const source=fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script;
 const [saved,natural]=new Function(source+';return [state,Terrain.sample(state,7,0)]')();
 delete saved.naturalGround;delete saved.earthworks;saved.cash=45678;
 saved.pitRamp={steps:10,complete:true,exitSteps:10,exit:true};
 if(worked)saved.surface[48*161+80+24].compacted=true;
 const restored=new Function('localStorage',source+';return [state,Terrain.sample(state,7,0),Terrain.sample(state,25,0)]')({getItem:()=>JSON.stringify(saved)});
 assert.equal(restored[0].cash,45678);assert.equal(!!restored[0].pitRamp,worked);
 assert(Math.abs(restored[1]-(worked?-.8:natural))<.01&&Math.abs(restored[2])<.01);
}
console.log("Old saves retain worked access and discard unbuilt road flags.");

// Reset/import isolate their active storage slot from both old and stale tabs.
{
 const source=fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script;
 for(const action of ['cancel','reset','import']){
  const storage=new Map(),local={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const open=()=>new Function('localStorage',source+';return {state,save,careerStorageKey,careerGeneration}') (local);
  const stale=open();
  stale.state.cash=91234;stale.save(false);
  const run=new Function('assert','localStorage','action',source+`
   const location={reload(){dirty=true;save(false)}};
   const nodes={reset:{}},document={getElementById:id=>nodes[id]},confirm=()=>action!=='cancel';
   dirty=true;
   `+game.slice(game.indexOf('$("reset").onclick='),game.indexOf('\n',game.indexOf('$("reset").onclick=')))+`
   if(action==='import')replaceCareer({...state,cash:44444});else nodes.reset.onclick();
   if(action==='cancel')assert.equal(localStorage.getItem(careerPointerKey),null);
   else assert(localStorage.getItem(careerPointerKey));
   `);
  run(assert,local,action);
  if(action!=='cancel'){
   stale.state.cash=77777;stale.save(false); // stale Build 92 tab
   local.setItem('living-mine-v1',JSON.stringify({...stale.state,cash:99999})); // earlier Build 85 tab
  }
  const newCareer=open();
  assert.equal(newCareer.state.cash,action==='cancel'?91234:action==='import'?44444:12000);
  newCareer.state.cash+=100;newCareer.save(false);
  assert.equal(open().state.cash,newCareer.state.cash);
 }
}
console.log('Reset, cancel, import and new career autosaves survive old and stale tabs.');


// Multiple hired trucks can move concurrently, but only one receives the hopper.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function loaderHaulerPhase',' function backgroundDrive')+
 section('function backgroundDrive',' function driveAI')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=50000;assert.equal(purchaseHauler(state),null);assert.equal(purchaseHauler(state),null);
state.hired=state.auto=true;
const [first,second]=state.parkedHaulers;
first.hired=second.hired=true;first.load={dirt:16,ore:0};second.load={dirt:16,ore:0};
assert(dispatchParkedFull());assert(dispatchParkedFull());
assert.equal(first.job.phase,"toSale");assert.equal(second.job.phase,"haulQueue");
let concurrent=false;
for(let i=0;i<6000;i++){
 routingDeadline=performance.now()+8;
 const a={...first.truck},b={...second.truck};
 backgroundDrive(.05);
 if(dist(a,first.truck)>.005&&dist(b,second.truck)>.005)concurrent=true;
 assert(state.parkedHaulers.filter(v=>["toSale","align","reverse","tip","lower"].includes(v.job?.phase)).length<=1);
 if(!first.job&&!second.job)break;
}
assert(concurrent,"Two background haulers should move in the same tick");
assert(!first.job&&!second.job,"Both haulers complete their deliveries");
assert(Math.abs(state.sold-32)<1e-6);
console.log("Three-truck fleet: simultaneous hauling and staging, exclusive hopper, both loads sold.");
`)(assert);

// Multiple overlapping mobile lifecycle events must leave one live frame request.
new Function('assert',`
const events={},frames=new Map(),window={addEventListener:(k,f)=>events[k]=f},document={...window,hidden:false};
let id=0,dirty=true,saved=0,replacingCareer=false,lastSceneRender=0,watchdog;
const keys=new Set(),held=new Set(),canvas={},resetTouch=()=>{},say=()=>{},save=()=>saved++;
const requestAnimationFrame=f=>{frames.set(++id,f);return id},cancelAnimationFrame=k=>frames.delete(k);
const setInterval=f=>watchdog=f,performance={now:()=>1234};
const engine={resize(){},beginFrame(){},endFrame(){},onContextLostObservable:{add:f=>events.lost=f},onContextRestoredObservable:{add:f=>events.restored=f}};
const renderFrame=()=>{};
`+section('// Own the animation request','\n}\ntry{start()')+`
assert.equal(frames.size,1);
document.hidden=true;events.visibilitychange();assert.equal(saved,1);assert.equal(frames.size,0);
events.freeze();events.focus();assert.equal(frames.size,0);
document.hidden=false;events.resume();events.pageshow();events.focus();assert.equal(frames.size,1);
events.lost();events.focus();assert.equal(frames.size,0);
events.restored();assert.equal(frames.size,1);
frames.clear();lastFrame=-4000;watchdog();assert.equal(frames.size,1);
console.log("Tab resume, context recovery and missing frame watchdog passed.");
`)(assert);

// A parked manual machine must not hold a loaded automatic hauler indefinitely.
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function operateBucket','function watchView')+
 section('function withinTravelBounds','function requestRecovery')+
 section('function dockCandidates','function requestCrewRecovery')+
 section('function loaderHaulerPhase','function tick(dt)')+
 section('function loaderPose','function updateLoader')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11},loading={x:-3,z:4};
let flowTime=0,flowActive=false;const hud=()=>{};
buyDozer(state);Object.assign(state.dozer,{x:14,z:0});
state.hired=state.auto=state.exHired=state.exAuto=true;
state.rampRequested=true;state.load.dirt=16;selected="watch";
assert(!serviceRampPriority(.05));assert(rampRetry>0);
for(let i=0;i<390;i++){
 routingDeadline=performance.now()+8;
 if(!serviceRampPriority(.05)){driveAI(.05);excavatorAI(.05,false);unloadTruck(.05)}
}
assert(state.sold>15.99);assert.equal(state.dozer.x,14);
console.log("Blocked ramp released the fleet and the loaded hauler delivered its cargo.");
`)(assert);
new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+`
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
for(let lift=-3;lift<=3.5;lift+=.25)for(let reach=2.7;reach<=7.1;reach+=.1){
 const e={...state.ex,lift,reach,slew:reach+lift},arm=excavatorArm(e,-1.5),pose=bucketPose(e,-1.5);
 assert(Math.abs(length(arm.base,arm.joint)-4.15)<1e-8);
 assert(Math.abs(length(arm.joint,pose.pivot)-2.75)<1e-8);
}
assert(pinReach({reach:7,lift:-3})<6);
console.log("Boom and stick lengths fixed throughout lift, reach and swing.");
`)(assert);

new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+
 section('function ground(', '\n')+section('function withinTravelBounds','const PRODUCTIVE_SCOOP')+
 section('function firmTruckPad',' function recoverHauler')+
 section('function loaderHaulerPhase',' function driveAI')+`
const document={getElementById:()=>({})},fleetRoutes=new Map(),approachPad={x:-17,z:11},sales={x:-21,z:11};
state.cash=50000;purchaseHauler(state);purchaseHauler(state);
state.auto=state.hired=state.exAuto=state.exHired=true;selected="watch";
const [far,next]=state.parkedHaulers;far.hired=next.hired=true;
Object.assign(far.truck,{x:-34,z:-18});Object.assign(next.truck,{x:-15,z:-10});
state.load.dirt=4;const before=dist(next.truck,state.truck);
for(let i=0;i<250;i++){routingDeadline=performance.now()+8;backgroundDrive(.05)}
const gap=dist(next.truck,state.truck);
assert(Math.abs(gap-13)<.05&&!Terrain.onRoad(next.truck.x,next.truck.z));assert(!far.job&&!next.job);
state.load.dirt=16;routingDeadline=performance.now()+12;
assert(rotateLoadingQueue());assert.equal(state.haulerId,next.id);
console.log("Relief hauler moved from",before,"to",gap,"metres before dispatch.");
`)(assert);
