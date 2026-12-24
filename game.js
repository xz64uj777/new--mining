"use strict";
function originalClaimTiles(){
 // Retain the 56 underground resource blocks for save compatibility.
 const rows=[[-12,[9,12,15,18]],[-9,[6,9,12,15,18,21]],[-6,[6,9,12,15,18,21]],[-3,[3,6,9,12,15,18,21,24]],[0,[3,6,9,12,15,18,21,24]],[3,[3,6,9,12,15,18,21,24]],[6,[6,9,12,15,18,21]],[9,[6,9,12,15,18,21]],[12,[9,12,15,18]]];
 const tiles=[];
 for(const [z,xs] of rows)for(const x of xs){const i=Math.round(x/3),j=Math.round(z/3);tiles.push({x,z,h:0,ore:(i+j)%3!==0});}
 return tiles;
}
// Site records hold the land. Equipment, cargo, staff and accounts travel together.
const BASIN_PRICE=25000;
function basinTiles(){
 const tiles=[];
 const rows=[[12,5],[9,6],[6,7],[3,7],[3,7],[3,7],[6,7],[6,6],[6,4]];
 rows.forEach(([start,count],row)=>{
  const z=(row-4)*3;
  for(let i=0;i<count;i++){
   const x=start+3*i,gold=Math.abs(x-13.5-5*Math.sin(z*.21))<3.4;
   tiles.push({x,z,h:0,ore:!gold&&(x>=15||row%3===0),gold});
  }
 });
 return tiles;
}
function travelCareer(current){
 if(!current.otherSite&&current.cash<BASIN_PRICE)return null;
 const next=JSON.parse(JSON.stringify(current));
 const fields=["buyer","resale","tiles","surface","workClaim","goldFocus","separateClaims","pitRamp","claimRamps","rampRequested","restored","restoration","reclamationPaid","roadWear","roadRepair","legacyGrade","legacyExit","oldWest","oldEast",...Object.keys(CLAIM_NAMES).filter(k=>k!=="original")];
 const departing={completed:next.dozer?.completed||[],assignments:(next.crews||[]).map(c=>[c.id,c.claim])};
 for(const k of fields){if(k in next)departing[k]=next[k];delete next[k];}
 const arrival=next.otherSite;
 next.site=next.site==="basin"?"quarry":"basin";
 if(!arrival){
  next.cash-=BASIN_PRICE;next.tiles=basinTiles();Terrain.init(next);
  // Overburden lives in the material ledger, above the buried ore datum.
  for(const [k,c] of Object.entries(next.surface)){
   const {x,z}=Landscape.coords(+k);
   const knoll=(a,b,w,h)=>Math.max(0,1-((x-a)/w)**2-((z-b)/h)**2)**2;
   c.base=c.surveyHeight=2.35*knoll(12,-5,6.4,5.9)+1.35*knoll(15,5.6,6,5.6)+.68*knoll(6,1,4,3);
  }
  // Loose alluvial bars belong to the deposit, so recovering them never creates mass.
  for(const z of [-9,6])Terrain.blast(next,{x:19,z},()=>true);
 }else for(const k of fields)if(Object.hasOwn(arrival,k))next[k]=arrival[k];
 next.otherSite=departing;
 if(!validClaim(next,56)||!next.surface)throw Error("Incomplete site record");
 initBuild84(next);
 Object.assign(next.ex,{x:0,z:0,yaw:Math.PI/2,slew:0,lift:2,curl:1.9,reach:3});
 Object.assign(next.truck,{resaleRun:undefined,x:-3,z:4,yaw:0,tip:0});
 next.parkedHaulers.forEach((v,i)=>{
  Object.assign(v.truck,{resaleRun:undefined,x:-26+8*i,z:-18,yaw:Math.PI/2,tip:0});
  if(Terrain.mass(v.load)>.000001&&v.hired)v.job={phase:"haulQueue",sourceCrew:v.job?.sourceCrew};
  else delete v.job;
 });
 if(next.loader)Object.assign(next.loader,{x:-14,z:-12,lift:.15,yaw:Math.PI/2});
 if(next.dozer)Object.assign(next.dozer,{x:-8,z:-11,blade:.7,ripper:0,completed:arrival?.completed||[]});
 for(const c of next.crews){
  const key=arrival?.assignments?.find(([id])=>id===c.id)?.[1];
  Object.assign(c,{claim:key&&claimMineable(next,key)?key:activeClaim(next),machine:null,swing:null,retryFace:0,surveyIn:0,needsClaim:"",status:"Arrived"});
 }
 next.lastSeen=Date.now();return next;
}
function createModel(){
 const tiles=originalClaimTiles();
 const model={v:1,mapRev:3,naturalGround:true,earthworks:true,cash:12000,sold:0,dug:0,tiles,bucket:{dirt:0,ore:0},load:{dirt:0,ore:0},ex:{x:0,z:0,yaw:Math.PI/2,slew:0,lift:.1,reach:4.5,curl:0,bucketPose:2},truck:{x:-3,z:4,yaw:0,tip:0},auto:false,sound:false,lastSeen:0};
 initBuild84(model);
 return model;
}
const NORTH_CLAIM_PRICE=6500;
const CLAIM_NAMES={original:"Quarry floor",northClaim:"North topsoil claim",southClaim:"South iron claim",neReserve:"Northeast hard rock",seReserve:"Southeast hard rock",goldClaim:"Gold prospect",creekGold:"North Creek Gold"};
const RECLAMATION_BONUS=4500;
function goldSite(key){return key==="goldClaim"||key==="creekGold";}
function claimBounds(s,key){
 if(key==="creekGold")return {x0:36,x1:48,z0:-20,z1:-8};
 if(key==="original")return {x0:1.5,x1:25.5,z0:-13.5,z1:13.5};
 if(key==="goldClaim")return {x0:33,x1:45,z0:-6,z1:6};
 const south=key==="southClaim"||key==="seReserve",reserve=key==="neReserve"||key==="seReserve",parent=south?"southClaim":"northClaim";
 const separate=reserve?(s[key]?!!s.separateClaims?.[key]:!!s.separateClaims?.[parent]||!s[parent]):!s[key]||!!s.separateClaims?.[key];
 // New parcels are stepped blocks. Legacy adjoining saves keep their old rectangular footprint.
 if(reserve)return separate?{x0:24,x1:33,z0:south?24:-33,z1:south?33:-24}:{x0:24,x1:30,z0:south?12:-21,z1:south?21:-12};
 return separate?{x0:3,x1:21,z0:south?24:-33,z1:south?33:-24}:{x0:3,x1:24,z0:south?12:-18,z1:south?18:-12};
}
function inClaimBounds(b,x,z){return x>=b.x0&&x<b.x1&&z>=b.z0&&z<b.z1;}
function claimContains(s,key,x,z){return inClaimBounds(claimBounds(s,key),x,z);}
function claimOwned(s,key){return key==="original"||Object.hasOwn(CLAIM_NAMES,key)&&s[key]===true;}
function claimRestored(s,key){return s.restored?.[key]===true;}
function claimMineable(s,key){return claimOwned(s,key)&&!claimRestored(s,key);}
function activeClaim(s){
 if(s.goldClaim&&s.goldFocus&&claimMineable(s,"goldClaim"))return "goldClaim";
 if(claimMineable(s,s.workClaim))return s.workClaim;
 if(claimMineable(s,"original"))return "original";
 return Object.keys(CLAIM_NAMES).find(k=>claimMineable(s,k))||"original";
}
function assignClaim(s,key){if(!claimMineable(s,key))return false;s.workClaim=key;s.goldFocus=key==="goldClaim";return true;}
function claimAccessRecord(s,key=activeClaim(s),create=false){
 if(key==="original")return s.pitRamp;
 if(create)return (s.claimRamps??={})[key]??={steps:0,complete:false};
 return s.claimRamps?.[key];
}
function claimSurvey(s,key){
 if(claimRestored(s,key))return {removed:0,available:0,restored:true};
 const b=claimBounds(s,key),unit=5/36;
 let available=0,removed=0;
 for(let z=b.z0;z<b.z1;z+=.5)for(let x=b.x0;x<b.x1;x+=.5){
  const c=s.surface[Landscape.id(x,z)];
  if(!c||c.iron===undefined||!Number.isFinite(c.base))continue;
  const depth=Math.max(-3,Math.min(c.surveyHeight||0,c.base));
  removed+=((c.surveyHeight||0)-depth)*unit;available+=(3+depth)*unit;
 }
 return {removed,available};
}
function haulStats(s,id){
 const saved=s.haulLedger?.[id];
 return {tons:Number.isFinite(saved?.tons)&&saved.tons>=0?saved.tons:0,cash:Number.isFinite(saved?.cash)&&saved.cash>=0?saved.cash:0};
}
function recordHaulDelivery(s,id,tons,cash){
 if(s.preview||!Number.isInteger(id)||id<=0||!(tons>0)||!Number.isFinite(tons)||!Number.isFinite(cash)||cash<0)return;
 const old=haulStats(s,id);
 (s.haulLedger??={})[id]={tons:old.tons+tons,cash:old.cash+cash};
 gainOperatorXp(s,"truck",tons*1.5);
 addRoadWear(s,tons);
}
function claimTiles(s,key){
 if(key==="original")return originalClaimTiles();
 const b=claimBounds(s,key),tiles=[],reserve=key==="neReserve"||key==="seReserve";
 const cols=Math.max(1,Math.round((b.x1-b.x0)/3)),rows=Math.max(1,Math.round((b.z1-b.z0)/3));
 // Claim identity: north is shallow topsoil with sparse iron, south is rich iron, reserves are hard rock.
 // New parcels clip their corners into stepped shapes; legacy adjoining rectangles stay full.
 for(let ix=0;ix<cols;ix++)for(let iz=0;iz<rows;iz++){
  let keep=true;
  if(key==="northClaim"||key==="southClaim"){
   if(cols===6&&rows===3)keep=!(ix===0||ix===cols-1)||iz===1;
  }else if(reserve){
   if(cols===3&&rows===3){
    if(key==="neReserve")keep=!((iz===0&&(ix===0||ix===2))||(iz===2&&ix===0));
    else keep=!((iz===0&&ix===0)||(iz===2&&(ix===0||ix===2)));
   }
  }else if(goldSite(key))keep=!((ix===0||ix===3)&&(iz===0||iz===3));
  if(!keep)continue;
  const x=b.x0+1.5+ix*3,z=b.z0+1.5+iz*3,i=Math.round(x/3),j=Math.round(z/3);
  const ore=reserve||key==="southClaim"||(key==="northClaim"?(i+j)%3===0:false);
  tiles.push({x,z,h:0,ore});
 }
 return tiles;
}
const RESERVE_PRICE=9000,CONVEYOR_PRICE=9500,WASH_PLANT_PRICE=18000;
const GOLD_PLANT_PRICE=16000,GOLD_CLAIM_PRICE=20000,GOLD_SLUICE_PRICE=12000;
function goldClaimTiles(key="goldClaim"){return claimTiles({},key).map(t=>({...t,ore:false,gold:true}));}
function buyGoldPlant(s){if(s.goldPlant)return "Gold plant already installed.";if(s.cash<GOLD_PLANT_PRICE)return "Not enough cash.";s.cash-=GOLD_PLANT_PRICE;s.goldPlant=true;return null;}
function buyGoldClaim(s){if(s.goldClaim)return "Gold prospect already owned.";if(!s.goldPlant)return "Build the gold plant first.";if(s.cash<GOLD_CLAIM_PRICE)return "Not enough cash.";installClaimTiles(s,goldClaimTiles());s.cash-=GOLD_CLAIM_PRICE;s.goldClaim=true;s.goldFocus=true;return null;}
function buyGoldSluice(s){if(s.goldSluice)return "Sluice already upgraded.";if(!s.goldPlant)return "Build the gold plant first.";if(s.cash<GOLD_SLUICE_PRICE)return "Not enough cash.";s.cash-=GOLD_SLUICE_PRICE;s.goldSluice=true;return null;}
function goldArea(x,z){return x>=33&&x<39&&Math.abs(z)<=9;}
function validClaim(s,originalCount){return Array.isArray(s.tiles)&&s.tiles.length===originalCount+(s.northClaim===true?14:0)+(s.southClaim===true?14:0)+(s.neReserve===true?6:0)+(s.seReserve===true?6:0)+(s.goldClaim===true?12:0)+(s.creekGold===true?12:0);}
function installClaimTiles(s,tiles){
 const addition={tiles};Terrain.init(addition);
 for(const [k,c] of Object.entries(addition.surface)){
  const old=s.surface[k];if(!old)s.surface[k]=c;
  else if(old.iron===undefined){old.iron=c.iron;old.base=c.base;if(c.goldBearing)old.goldBearing=true;}
 }
 s.tiles.push(...tiles);
 Terrain.deposit(s,{x:10,z:0},0,0);
}
function buyReserve(s,south=false){
 const field=south?"seReserve":"neReserve";
 if(s[field]===true)return "Reserve already owned.";
 if(!(south?s.southClaim:s.northClaim))return "Purchase the adjacent claim first.";
 if(s.cash<RESERVE_PRICE)return "Not enough cash.";
 const separate=!!s.separateClaims?.[south?"southClaim":"northClaim"];installClaimTiles(s,claimTiles(s,field));(s.separateClaims??={})[field]=separate;s[field]=true;s.cash-=RESERVE_PRICE;return null;
}
function buyConveyor(s){if(s.conveyorUpgrade===true)return "Conveyor already installed.";if(s.cash<CONVEYOR_PRICE)return "Not enough cash.";s.cash-=CONVEYOR_PRICE;s.conveyorUpgrade=true;return null;}
function buyWash(s){if(s.washPlant===true)return "Washing plant already built.";if(!s.oreSorter)return "Install the ore sorter first.";if(s.cash<WASH_PLANT_PRICE)return "Not enough cash.";s.cash-=WASH_PLANT_PRICE;s.washPlant=true;return null;}
function buyNorthClaim(s,south=false){
 const field=south?"southClaim":"northClaim";
 if(s[field])return "Claim already owned.";
 if(s.cash<NORTH_CLAIM_PRICE)return "Not enough cash.";
 installClaimTiles(s,claimTiles(s,field));(s.separateClaims??={})[field]=true;s[field]=true;s.cash-=NORTH_CLAIM_PRICE;return null;
}
function mass(c){return Terrain.mass(c)}
let materialFx=null;
function emitMaterial(kind,cargo,p,yaw,floor){
 if(materialFx&&mass(cargo)>1e-8&&Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&Number.isFinite(p?.z))
  materialFx.emit(kind,cargo,p,yaw||0,Number.isFinite(floor)?floor:p.y-.5);
}
function cargoGain(after,before){return {dirt:Math.max(0,(after.dirt||0)-(before.dirt||0)),ore:Math.max(0,(after.ore||0)-(before.ore||0)),gravel:Math.max(0,(after.gravel||0)-(before.gravel||0))};}

// Fixed pin-to-pin dimensions in metres. Keep the linkage short of dead centre.
const boomLength=4.15,stickLength=2.75,shoulderOffset=.65,shoulderHeight=1.7;
const maxSpanSq=boomLength**2+stickLength**2+2*boomLength*stickLength*Math.cos(20*Math.PI/180);
function pinReach(e){
 const dy=e.lift+.45-shoulderHeight;
 return Math.min(Math.max(2.7,e.reach),7,shoulderOffset+Math.sqrt(Math.max(0,maxSpanSq-dy*dy)));
}
function excavatorArm(e,baseY){
 const dx=pinReach(e)-shoulderOffset,dy=e.lift+.45-shoulderHeight;
 const span=Math.hypot(dx,dy);
 const along=(boomLength**2-stickLength**2+span*span)/(2*span);
 const rise=Math.sqrt(Math.max(0,boomLength**2-along*along));
 const yaw=e.yaw+e.slew;
 function pin(r,h){
  return {x:e.x+Math.sin(yaw)*(shoulderOffset+r),y:baseY+shoulderHeight+h,z:e.z+Math.cos(yaw)*(shoulderOffset+r)};
 }
 return {base:pin(0,0),joint:pin((dx*along-dy*rise)/span,(dy*along+dx*rise)/span)};
}
function bucketPose(e,baseY,angle=e.curl||0){
 const yaw=e.yaw+e.slew,reach=pinReach(e),px=e.x+Math.sin(yaw)*reach,pz=e.z+Math.cos(yaw)*reach,py=baseY+e.lift+.45;
 const c=Math.cos(angle),s=Math.sin(angle);
 const point=(y,z)=>({x:px+Math.sin(yaw)*(y*s+z*c),y:py+y*c-z*s,z:pz+Math.cos(yaw)*(y*s+z*c)});
 return {pivot:{x:px,y:py,z:pz},tooth:point(-.53,.9),outlet:point(-.46,.19)};
}
// Use the same exclusion for previews and real automatic cuts. Manual digging stays available.
function reservedWork(s,x,z){
 const j=dozerJob;
 if(s.dozer?.auto&&j?.end&&Math.abs(z-j.z)<2.2&&x>=j.bladeStart.x-2&&x<=j.end.x+4.5)return true;
 const l=s.loader;
 if(l?.auto&&loaderJob?.q){
  const q=loaderJob.q;
  if(Math.abs(q.x-x)<2.4&&Math.abs(q.z-z)<2.4||Math.abs(l.x-x)<2.4&&Math.abs(l.z-z)<2.4)return true;
 }
 return false;
}
const BLAST_FEE=100;
function blastFace(s){
 const key=activeClaim(s),b=claimBounds(s,key);
 if(!claimMineable(s,key)||s.restoration?.claim===key)return {error:"Choose an open claim."};
 if(s.cash<BLAST_FEE)return {error:"Not enough cash."};
 const machines=[s.ex,s.truck,...parkedEquipment(s)];
 // Select a clear panel near the spoil edge, with the deposit and surface left in place.
 const ok=(x,z)=>inClaimBounds(b,x,z)&&!Terrain.protectedRamp(s,x,z)&&!reservedWork(s,x,z);
 for(let x=b.x1-3;x>=b.x0+2;x-=3)for(let z=b.z0+3;z<=b.z1-2;z+=3){
  if(machines.some(o=>Math.hypot(o.x-x,o.z-z)<7)||!ok(x,z))continue;
  const tons=Terrain.blast(s,{x,z},ok);
  if(tons>0){s.cash-=BLAST_FEE;return {x,z,tons};}
 }
 return {error:"No clear solid face. Move equipment away or collect loose material first."};
}
function scoopArc(s,baseY,from,to,automatic=false){
 if(to<=from)return {tons:0};
 let tons=0;
 const bounds=automatic?claimBounds(s,activeClaim(s)):null,allowed=bounds?(x,z)=>inClaimBounds(bounds,x,z)&&!reservedWork(s,x,z):undefined;
 // Fixed angular samples keep planner predictions consistent at every sensitivity and frame rate.
 const start=Math.floor((from+1e-9)/.025)+1,end=Math.floor((to+1e-9)/.025);
 for(let i=start;i<=end&&mass(s.bucket)<excavatorCapacity(s)-1e-8;i++){
  const p=bucketPose(s.ex,baseY,i*.025).tooth;
  // Protect active and parked truck footprints, including the cutting brush radius.
  if([s.truck,...parkedEquipment(s)].some(t=>t&&Math.hypot(t.x-p.x,t.z-p.z)<3.7))continue;
  // Reserve a brush-width margin around the exit to the nearer claim edge.
  const d=s.dozer;
  if(s.exAuto&&d&&Math.abs(p.z-d.z)<3.35&&(
     (d.x>=3&&d.x<=24&&(d.x<13.5?p.x<=d.x:p.x>=d.x))||
     (d.x>24&&d.x<30&&(d.z<0?s.neReserve:s.seReserve)&&Math.abs(d.z)>=12&&Math.abs(d.z)<=21&&p.x>=d.x)))continue;
  tons+=Terrain.cut(s,p,excavatorCapacity(s)-mass(s.bucket),allowed);
 }
 return {tons};
}
function aboveBed(p,t,truckY,assist=false){
 const dx=p.x-t.x,dz=p.z-t.z,c=Math.cos(t.yaw),s=Math.sin(t.yaw);
 const x=dx*c-dz*s,z=dx*s+dz*c;
 const mining=t.miningTruck===true;
 // Manual dumps use a wider catch box so a small misalignment still lands in the truck.
 if(assist)return Math.abs(x)<=(mining?1.9:1.8)&&z>=-2.7&&z<=1.2&&p.y>=truckY+(mining?1.8:1.65);
 return Math.abs(x)<=(mining?1.12:1.04)&&z>=-1.93&&z<=.62&&p.y>=truckY+(mining?2.29:2.15);
}
function dumpArc(s,baseY,truckY,from,to,auto=false){
 if(to>=from||mass(s.bucket)<=1e-8)return {tons:0,reason:""};

 const active=Math.min(from,1.12)-Math.max(to,0);
 if(active<=0)return {tons:0,reason:""};
 const count=Math.max(1,Math.ceil(active/.025)),step=active/count;
 let tons=0,reason="";
 for(let i=0;i<count;i++){
  const angle=Math.min(from,1.12)-step*(i+.5),p=bucketPose(s.ex,baseY,angle).outlet;
  if(s.truck.tip>.08||!aboveBed(p,s.truck,truckY,!auto)){
   if(auto){reason="Automatic dump blocked — realigning";break}
   const total=mass(s.bucket);if(!total)break;
   const cargo=Terrain.take(s.bucket,Math.min(total,step*13));
   if(inHopper(p))Terrain.receive(s,cargo.dirt,cargo.ore,cargo.gravel);
   else Terrain.deposit(s,p,cargo.dirt,cargo.ore,cargo.gravel);
   if(!s.preview)emitMaterial("dump",cargo,p,s.ex.yaw+s.ex.slew,Terrain.sample(s,p.x,p.z));
   reason=inHopper(p)?"Discharging into receiving hopper":"Bucket missed the hauler — material dropped on the ground.";continue;
  }
  const total=mass(s.bucket),room=haulerCapacity(s)-mass(s.load),amount=Math.min(total,room,step*13);
  if(total<=1e-8)break;
  if(amount<=1e-8){reason="Hauler is full.";break}
  const cargo=Terrain.take(s.bucket,amount);Terrain.add(s.load,cargo);
  if(!s.preview)emitMaterial("dump",cargo,p,s.ex.yaw+s.ex.slew,truckY+1.45);
  tons+=amount;
 }
 return {tons,reason};
}
function fmtT(n){return (Math.round(n*10)/10).toFixed(1).replace(/\.0$/,"")}
function sell(s){const n=mass(s.load);if(!n)return 0;const before=s.cash;Terrain.receive(s,s.load.dirt,s.load.ore,s.load.gravel);s.load={dirt:0,ore:0};return s.cash-before}
const $=id=>document.getElementById(id),say=m=>{$("message").textContent=m},clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
let recoveryNeeded=false,recoveryCooldown=0,routeRetry=0,crewIdle=0,crewCooldown=0,crewSnapshot="";
let state=createModel(),selected="ex",view=0,dirty=false,autoPhase="wait",lastSave=0,exPhase="plan",exJob=null,exStatus="",exDelay=0,sendRequested=false,watchTop=false,dockTarget=null,dockCheck=0,driveBlocked=0,exRoute=null,truckRoute=null,truckRouteKey="",relocations=0;
const key="living-mine-v1",careerPointerKey=key+"-active";
function activeCareerGeneration(){
 const value=localStorage.getItem?.(careerPointerKey);
 return typeof value==="string"&&/^[a-z0-9]+-[a-z0-9]+$/.test(value)?value:"";
}
const MAP_REV=3;
let careerGeneration="",saveWasRestored=false;
const careerStorageKey=(generation=careerGeneration)=>generation?key+"-"+generation:key;
try{careerGeneration=activeCareerGeneration();state=parseSave(localStorage.getItem(careerStorageKey()));saveWasRestored=true;say("Previous quarry restored.")}catch(e){}
if(state.site==="basin")Landscape.useBasin();
Terrain.init(state);
// Preserve the original survey under existing player-built or partially graded roads.
if(!state.earthworks){
 // Build 82 could mark a factory-graded road complete without moving any material.
 // Retain only sections where an operator actually cut or compacted the road.
 const worked=(start,end)=>{
  for(let x=start;x<=end;x+=.5)for(let z=-4;z<=4;z+=.5){
   const c=state.surface[Landscape.id(x,z)];
   if(c?.compacted||c?.base<-.001)return true;
  }
  return false;
 };
 const r=state.pitRamp;
 state.legacyGrade=!!(r?.steps&&worked(3,21));
 state.legacyExit=!!(r?.exitSteps&&worked(21.5,29));
 if(!state.legacyGrade)delete state.pitRamp;
 else if(!state.legacyExit){r.exit=false;r.exitSteps=0;}
 state.earthworks=true;dirty=true;
}
if(!state.naturalGround){
 state.oldWest=!!state.pitRamp?.steps;
 state.oldEast=!!state.pitRamp?.exitSteps;
 state.naturalGround=true;dirty=true;
}
if(state.oldWest||state.oldEast){
 for(let x=3;x<=29;x+=.5)for(let z=-5;z<=5;z+=.5){
  if(x<=21?!state.oldWest:!state.oldEast)continue;
  const k=Landscape.id(x,z),t=Math.max(0,(Math.abs(z)-4)/1.4),w=t*t*(3-2*t);
  const datum=Landscape.oldRoadDatum(x,z);
  const legacy=x<=21?state.legacyGrade:state.legacyExit;
  Landscape.elevation[k]=legacy?Terrain.rampLevel(x)*(1-w)+datum*w:datum;
 }
}
if(Terrain.validateRampFlags(state))dirty=true;
 const DOZER_PRICE=6500,DOZER_HIRE=750,LOADER_PRICE=5000,LOADER_HIRE=750;
 const LOADER_BUCKET_PRICE=3200,ORE_SORTER_PRICE=4500;
 const EX_BUCKET_PRICE=12000,HAUL_FLEET_PRICE=24000,HEAVY_LOADER_PRICE=8000;
 const DOZER_BLADE_PRICE=6000,DOZER_RIPPER_PRICE=7500;
 function buyDozerUpgrade(s,field,price){
  if(!s.dozer)return "Buy a dozer first.";
  if(s.dozer[field]===true)return "Upgrade already installed.";
  if(s.cash<price)return "Not enough cash.";
  s.cash-=price;s.dozer[field]=true;return null;
 }
 function dozerBladeGain(d){return (d.bladeUpgrade===true?1.4:1)*(operatorSpec(state,"dozer")==="grading"?1.25:1);}
 function dozerRipperGain(d){return (d.ripperUpgrade===true?1.35:1)*(operatorSpec(state,"dozer")==="grading"?1.25:1);}
 function excavatorCapacity(s){return s.exBucketUpgrade===true?6:4;}
 function haulerCapacity(s,truck=s.truck){return truck?.miningTruck===true?32:s.haulFleetUpgrade===true?24:16;}
 function haulerDriveSpeed(s,truck,load,automatic=false){let speed=(automatic?5:6)*(operatorSpec(s,"truck")==="safe"?1.1:1)*roadSpeedFactor(s)*weatherHaulFactor(s);if(!truck.miningTruck)return speed;return speed*(1-.18*Math.min(1,Math.max(0,mass(load)/haulerCapacity(s,truck))));}
 function buyExBucket(s){if(s.exBucketUpgrade===true)return "Excavator bucket already upgraded.";if(s.cash<EX_BUCKET_PRICE)return "Not enough cash.";s.cash-=EX_BUCKET_PRICE;s.exBucketUpgrade=true;return null;}
 function buyHaulFleet(s){if(s.haulFleetUpgrade===true)return "Haul fleet already upgraded.";if(s.cash<HAUL_FLEET_PRICE)return "Not enough cash.";s.cash-=HAUL_FLEET_PRICE;s.haulFleetUpgrade=true;return null;}
 function buyHeavyLoader(s){if(!s.loader?.bucketUpgrade)return "Install the first loader bucket upgrade.";if(s.loader.heavyBucket===true)return "Heavy-duty bucket already installed.";if(s.cash<HEAVY_LOADER_PRICE)return "Not enough cash.";s.cash-=HEAVY_LOADER_PRICE;s.loader.heavyBucket=true;return null;}
 function loaderCapacity(s){return s.loader?.heavyBucket===true?6:s.loader?.bucketUpgrade===true?4:3;}
 function buyLoaderBucket(s){if(!s.loader)return "Buy a loader first.";if(s.loader.bucketUpgrade===true)return "Bucket already upgraded.";if(s.cash<LOADER_BUCKET_PRICE)return "Not enough cash.";s.cash-=LOADER_BUCKET_PRICE;s.loader.bucketUpgrade=true;return null;}
 function buyOreSorter(s){if(s.oreSorter===true)return "Ore sorter already installed.";if(s.cash<ORE_SORTER_PRICE)return "Not enough cash.";s.cash-=ORE_SORTER_PRICE;s.oreSorter=true;return null;}
 function buyLoader(s,accept=()=>true){
  if(s.loader)return "Loader already owned.";
  if(s.cash<LOADER_PRICE)return "Not enough cash.";
  const bays=[{x:-14,z:-12},{x:-8,z:-11},{x:-20,z:-10},{x:-14,z:13},{x:-8,z:13},{x:-26,z:-10}];
  const bay=bays.find(p=>[s.ex,s.truck,...parkedEquipment(s)].every(o=>dist(o,p)>=5)&&accept({...p,yaw:Math.PI/2,tip:0}));
  if(!bay)return "No safe loader delivery bay.";
  s.loader={...bay,yaw:Math.PI/2,lift:-.48,curl:.1,cargo:{dirt:0,ore:0},hired:false,auto:false};s.cash-=LOADER_PRICE;return null;
 }
 let dozerJob=null,dozerRetry=0,dozerStatus="Waiting";
 let loaderJob=null,loaderRetry=0,loaderStatus="Waiting",loaderChoiceCursor=0;
 const dozerBlockedUntil=new Map();let dozerClock=0;
 function parkedEquipment(s){return [...(s.parkedHaulers||[]).map(v=>v.truck),...(s.dozer?[s.dozer]:[]),...(s.loader?[s.loader]:[]),...(s.crews||[]).map(c=>c.machine).filter(Boolean),...(s.buyer?[s.buyer.truck]:[])]}
 function buyDozer(s,accept=()=>true){
  if(s.dozer)return "Dozer already owned.";
  if(s.cash<DOZER_PRICE)return "Not enough cash.";
  const bays=[{x:-8,z:-11},{x:-14,z:-12},{x:-8,z:13},{x:-14,z:13},{x:-26,z:-10},{x:-20,z:-10},{x:-14,z:-10}];
  const bay=bays.find(p=>[s.ex,s.truck,...parkedEquipment(s)].every(o=>dist(o,p)>=5)&&accept({...p,yaw:Math.PI/2,tip:0}));
  if(!bay)return "No safe dozer delivery bay. No purchase made.";
  s.dozer={...bay,yaw:Math.PI/2,blade:.7,ripper:0,ripped:0,pushed:0,hired:false,auto:false,completed:[]};s.cash-=DOZER_PRICE;return null;
 }
const HAULER_PRICE=4500,MINE_TRUCK_PRICE=35000,MAX_HAULERS=4,MAX_STANDARD_HAULERS=3;
function initFleet(s){
 if(!Array.isArray(s.parkedHaulers))s.parkedHaulers=[];
 if(!Number.isInteger(s.haulerId))s.haulerId=1;
}
function haulerName(id){return "Hauler "+String(id).padStart(2,"0")}
function allHaulers(s){return [{id:s.haulerId,truck:s.truck,load:s.load,hired:!!s.hired,active:true},...s.parkedHaulers]}
function canAddHauler(s,mining=false){
 const fleet=allHaulers(s);
 return fleet.length<MAX_HAULERS&&(mining?s.haulFleetUpgrade===true&&!fleet.some(v=>v.truck.miningTruck===true):fleet.filter(v=>v.truck.miningTruck!==true).length<MAX_STANDARD_HAULERS);
}
function haulerLabel(id,truck){return truck?.miningTruck===true?"Mine truck "+String(id).padStart(2,"0"):haulerName(id);}
function purchaseMineTruck(s,acceptBay=()=>true){return purchaseHauler(s,acceptBay,true);}
function purchaseHauler(s,acceptBay=()=>true,mining=false){
 if(mining&&!s.haulFleetUpgrade)return "Install the high-capacity fleet upgrade first.";
 if(!canAddHauler(s,mining))return "Fleet limit reached.";
 const price=mining?MINE_TRUCK_PRICE:HAULER_PRICE;
 if(s.cash<price)return "Not enough cash.";
 const bays=[{x:-34,z:-18},{x:-26,z:-18},{x:-18,z:-18},{x:-10,z:-18},{x:-26,z:-10},{x:-20,z:-10},{x:-26,z:-4},{x:-20,z:-4},{x:-14,z:-10},{x:-26,z:-16},{x:-14,z:-16},{x:-8,z:-16},{x:-26,z:3}];
 const bay=bays.find(p=>[s.ex,s.truck,...parkedEquipment(s)].every(v=>dist(v,p)>=5)&&[p,{x:p.x+1,z:p.z},{x:p.x-1,z:p.z},{x:p.x,z:p.z+1},{x:p.x,z:p.z-1}].every(q=>Math.abs(Terrain.sample(s,q.x,q.z))<.35)&&acceptBay({...p,yaw:Math.PI/2,tip:0}));
 if(!bay)return "No safe delivery bay clear of active haul routes. No purchase made.";
 const id=Math.max(...allHaulers(s).map(v=>v.id))+1;
 s.parkedHaulers.push({id,truck:{...bay,yaw:Math.PI/2,tip:0,...(mining?{miningTruck:true}:{})},load:{dirt:0,ore:0},hired:false});
 s.cash-=price;
 return null;
}
function assignHauler(s,id){
 if(id===s.haulerId)return null;
 const index=s.parkedHaulers.findIndex(v=>v.id===id);if(index<0)return "Truck not owned.";
 if(s.parkedHaulers[index].job)return "Wait for this driver to finish its delivery.";
 if((s.truck.tip||0)>.08)return "Lower the current truck bed before switching.";
 const v=s.parkedHaulers[index];
 s.parkedHaulers.splice(index,1,{id:s.haulerId,truck:s.truck,load:s.load,hired:!!s.hired});
 s.haulerId=v.id;s.truck=v.truck;s.load=v.load;s.hired=!!v.hired;s.auto=false;
 return null;
}
initFleet(state);
function settingPercent(value,min,max,fallback){return typeof value==="number"&&Number.isFinite(value)?clamp(Math.round(value/5)*5,min,max):fallback;}
state.sensitivity=settingPercent(state.sensitivity,25,150,100);
state.cameraSensitivity=settingPercent(state.cameraSensitivity,10,150,50);
function motionRates(percent){const scale=percent/100/1.5;return {boom:6.5*scale,reach:4.3*scale,swing:Math.PI*scale,curl:2.2*scale}}
function exRates(auto=false){const rates=motionRates(auto?100:state.sensitivity);if(operatorSpec(state,"ex")==="fast")for(const k of Object.keys(rates))rates[k]*=1.12;return rates}
if(state.ex.bucketPose!==2){state.ex.curl=mass(state.bucket)>0?2.2:0;state.ex.bucketPose=2}

function planDig(s,baseY){
 const e=s.ex,room=excavatorCapacity(s)-mass(s.bucket);
 const bounds=claimBounds(s,activeClaim(s));
 const centers=s.tiles.filter(t=>inClaimBounds(bounds,t.x,t.z)).map(t=>({x:t.x,z:t.z,d:Math.hypot(t.x-e.x,t.z-e.z),height:Terrain.sample(s,t.x,t.z)})).filter(p=>p.d>=2.7&&p.d<=7).sort((a,b)=>a.d-b.d);
 let best=null;
 function inspect(p,offsets){
  const slew=Math.atan2(p.x-e.x,p.z-e.z)-e.yaw;
  for(const offset of offsets){
   const lift=Math.max(-3,Math.min(3.5,p.height-baseY+offset));
   const target={slew,reach:p.d,lift};
   const preview={...s,ex:{...e,...target,curl:0},preview:true,surface:Object.create(s.surface),bucket:{...s.bucket}};
   const result=scoopArc(preview,baseY,0,2.2,true);
   if(result.tons>.005&&(!best||result.tons>best.tons))best={...target,tons:result.tons};
   if(result.tons>=room-1e-6)return true;
  }
  return false;
 }
 if(s.site==="basin")centers.sort((a,b)=>Math.max(0,b.height-.7)-Math.max(0,a.height-.7));
 for(const p of centers)if(inspect(p,[-.15,-.4,-.75,-1.1,-1.45,-1.8,.1]))return best;
 // The old cell centers miss intact material between previously excavated cuts.
 const fine=[];
 for(let x=Math.ceil((e.x-7)*2)/2;x<=e.x+7;x+=.5)for(let z=Math.ceil((e.z-7)*2)/2;z<=e.z+7;z+=.5){
  const d=Math.hypot(x-e.x,z-e.z);if(d<2.7||d>7||!inClaimBounds(bounds,x,z))continue;
  // Native quarry coverage or nearby deposited material, including isolated stockpiles.
  let available=false;
  for(let ix=-3;ix<=3&&!available;ix++)for(let iz=-3;iz<=3;iz++){
   const sx=x+ix/2,sz=z+iz/2,k=Landscape.id(sx,sz),c=s.surface[k];
   if(c&&(mass(c)>1e-6||(c.iron!==undefined&&c.base>-2.999))){available=true;break}
  }
  if(available)fine.push({x,z,d,height:Terrain.sample(s,x,z)});
 }
 fine.sort((a,b)=>b.height-a.height||a.d-b.d);
 for(const p of fine){
  if(inspect(p,[-.15,-.55,-.95,-1.35,-1.75,.25]))return best;
 }
 return best;
}
function safeDumpPose(e,baseY,t,truckY){
 if((t.tip||0)>.08)return false;
 for(let i=0;i<=56;i++)if(!aboveBed(bucketPose(e,baseY,i*.02).outlet,t,truckY))return false;
 return true;
}
function planDump(s,baseY,truckY){
 if((s.truck.tip||0)>.08)return null;
 const e=s.ex,t=s.truck,x=t.x-Math.sin(t.yaw)*.65,z=t.z-Math.cos(t.yaw)*.65,d=Math.hypot(x-e.x,z-e.z);
 if(d<2.2||d>7.5)return null;
 const target={slew:Math.atan2(x-e.x,z-e.z)-e.yaw,reach:Math.max(2.7,Math.min(7,d)),lift:Math.min(3.5,Math.max(2.8,truckY-baseY+2.8))};
 const test={...e,...target};
 if(safeDumpPose(test,baseY,t,truckY))return target;
 return null;
}
function approach(v,target,delta){return v<target?Math.min(target,v+delta):Math.max(target,v-delta)}
function angleDelta(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a))}
function dispatchDecision(cargo,phase,excavatorAuto,sendRequested,capacity=16){
 if(excavatorAuto&&(phase==="dump"||phase==="aimDump"))return false;
 return cargo>=capacity-1e-6||(sendRequested&&cargo>.01);
}
state.truck.tip=Math.max(0,Math.min(1.02,Number(state.truck.tip)||0));
function inHopper(p){return Math.abs(p.x+23.25)<=1.65&&Math.abs(p.z-11)<=2.15}
function manualHopper(t){return rearOverHopper(t)||inHopper({x:t.x-3*Math.sin(t.yaw),z:t.z-3*Math.cos(t.yaw)})}
function rearOverHopper(t){
 const x=t.x-Math.sin(t.yaw)*2.25,z=t.z-Math.cos(t.yaw)*2.25;
 return Math.abs(x+23.25)<=1.6&&Math.abs(z-11)<=2&&Math.sin(t.yaw)>.65;
}
// The west resale yard accepts only pure dirt. The buyer pays once on departure.
const dirtPad={x:-31,z:-7},soilPrice=32;
function topsoilOnly(load){return load.dirt>0&&!load.ore&&!load.gravel;}
function haulStop(s,t,load,normal){
 if(t.resaleRun===undefined)t.resaleRun=!!s.resale&&topsoilOnly(load);
 return t.resaleRun?dirtPad:normal;
}
function atResale(t){return t.resaleRun&&dist(t,dirtPad)<.2;}
function yardCell(k){
 const p=Landscape.coords(k);
 return Math.hypot(p.x+34,p.z+7)<2.5;
}
function yardTons(s){
 let total=0;
 for(let x=-36.5;x<=-31.5;x+=.5)for(let z=-9.5;z<=-4.5;z+=.5){
  const k=Landscape.id(x,z),c=s.surface[k];
  if(c&&yardCell(k)&&topsoilOnly(c))total+=c.dirt;
 }
 return total;
}
function requestBuyer(s){
 if(s.buyer||!s.loader||yardTons(s)<.1)return false;
 s.buyer={id:5,truck:{x:-49,z:2,yaw:Math.PI/2,tip:0},load:{dirt:0,ore:0},phase:"arrive"};
 return true;
}
function buyerStep(s,dt){
 const buyer=s.buyer;if(!buyer)return;
 const t=buyer.truck;
 if(buyer.phase==="load"){
  if(buyer.load.dirt>=15.999999||buyer.send||buyer.load.dirt>0&&yardTons(s)<.01&&mass(s.loader.cargo)<1e-6)buyer.phase="leave";
  else return;
 }
 const arriving=buyer.phase==="arrive",x=approach(t.x,arriving?-35:-49,dt*3);
 if([s.ex,s.truck,s.loader,s.dozer,...s.parkedHaulers.map(v=>v.truck)].some(o=>o&&Math.hypot(o.x-x,o.z-t.z)<3.6))return;
 t.x=x;
 if(arriving&&x===-35)buyer.phase="load";
 if(!arriving&&x===-49){
  const tons=buyer.load.dirt,cash=tons*soilPrice;
  s.cash+=cash;s.sold+=tons;s.materialSold.dirt+=tons;s.shift.tons+=tons;s.shift.cash+=cash;s.shift.dirt+=tons;
  s.buyer=null;return cash;
 }
}
function discharge(s,dt,auto=false){
 if(auto&&!manualHopper(s.truck)&&!(atResale(s.truck)&&topsoilOnly(s.load)))return 0;
 if((s.truck.tip||0)<.48)return 0;
 const total=mass(s.load);
 if(total<=1e-8)return 0;
 const amount=Math.min(total,dt*7*Math.min(1,(s.truck.tip-.48)/.26));
 if(amount<=0)return 0;
 const cargo=Terrain.take(s.load,amount);
 if(materialFx&&!s.preview){const t=s.truck,surface=s.surface?s:state,base=Terrain.sample(surface,t.x,t.z),p={x:t.x-2.18*Math.sin(t.yaw),y:base+1.42,z:t.z-2.18*Math.cos(t.yaw)};
  emitMaterial("truck",cargo,p,t.yaw+Math.PI,Terrain.sample(surface,p.x,p.z));}
 if(manualHopper(s.truck)){
  const before=s.cash;
  Terrain.receive(s,cargo.dirt,cargo.ore,cargo.gravel);
  recordHaulDelivery(s,s.haulerId,amount,s.cash-before);
 }else{
  const t=s.truck;
  Terrain.deposit(s,{x:t.x-3*Math.sin(t.yaw),z:t.z-3*Math.cos(t.yaw)},cargo.dirt,cargo.ore,cargo.gravel);
 }
 return amount;
}
// Reset/import activates a different storage slot; old tabs may write only their obsolete slot.
let replacingCareer=false;
function replaceCareer(saved=null){
 const generation=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),oldKey=careerStorageKey(),newKey=careerStorageKey(generation);
 try{
  // Write any imported data before switching the active pointer. A reset has no saved data.
  if(saved!==null)localStorage.setItem(newKey,JSON.stringify(saved));
  localStorage.setItem(careerPointerKey,generation);
 }catch(e){
  try{localStorage.removeItem(newKey)}catch(_){}
  $("optionsMessage").textContent="Browser storage unavailable. Your current quarry is unchanged.";
  return;
 }
 replacingCareer=true;
 dirty=false;
 try{localStorage.removeItem(oldKey)}catch(e){}
 location.reload();
}
function save(show=true){
 if(replacingCareer)return;
 try{
  if(activeCareerGeneration()!==careerGeneration){if(show)say("This quarry was replaced in another tab. Reload to continue.");return;}
  state.lastSeen=Date.now();localStorage.setItem(careerStorageKey(),JSON.stringify(state));dirty=false;
  if(show)say("Quarry saved on this device.");
 }catch(e){if(show)say("Browser storage unavailable.")}
}
function migrateSave(saved){
 // Old saves move to the new terraced map with cash, fleet, upgrades, cargo, claims and progress intact.
 if((saved.mapRev||1)>=MAP_REV)return saved;
 const claims=["northClaim","southClaim","neReserve","seReserve","goldClaim","creekGold"].filter(k=>saved[k]===true);
 saved.separateClaims=saved.separateClaims||{};
 saved.separateClaims.northClaim=!!saved.northClaim;saved.separateClaims.southClaim=!!saved.southClaim;
 saved.separateClaims.neReserve=!!saved.neReserve;saved.separateClaims.seReserve=!!saved.seReserve;
 const tiles=originalClaimTiles();
 for(const key of claims)tiles.push(...(goldSite(key)?goldClaimTiles(key):claimTiles(saved,key)));
 saved.tiles=tiles;
 // The new map has its own shape, so rebuild the material grid and re-grade access ramps.
 delete saved.surface;
 Terrain.init(saved);
 delete saved.pitRamp;delete saved.claimRamps;saved.rampRequested=false;
 // Keep every machine and upgrade, and park the fleet on firm pads clear of the new pit.
 saved.auto=false;saved.exAuto=false;
 Object.assign(saved.ex,{x:0,z:0,yaw:Math.PI/2,slew:0,lift:.1,reach:4.5,curl:0,bucketPose:2});
 Object.assign(saved.truck,{x:-3,z:4,yaw:0,tip:0});
 if(saved.dozer){Object.assign(saved.dozer,{x:-8,z:-11,yaw:Math.PI/2,blade:.7,ripper:0});saved.dozer.auto=false;saved.dozer.completed=[];delete saved.dozer.job;}
 if(saved.loader){Object.assign(saved.loader,{x:-14,z:-12,yaw:Math.PI/2,lift:-.48,curl:.1});saved.loader.auto=false;}
 const haulerBays=[{x:-34,z:-18},{x:-26,z:-18},{x:-18,z:-18},{x:-10,z:-18}];
 if(Array.isArray(saved.parkedHaulers))saved.parkedHaulers.forEach((v,i)=>{
  if(!v)return;delete v.job;
  if(v.truck)Object.assign(v.truck,haulerBays[i%haulerBays.length],{yaw:Math.PI/2,tip:0});
 });
 if(saved.workClaim&&!claims.includes(saved.workClaim))saved.workClaim="original";
 if(!saved.goldClaim)saved.goldFocus=false;
 saved.mapRev=MAP_REV;
 return saved;
}
function parseSave(raw){
 let saved;
 try{saved=JSON.parse(raw)}catch(e){throw Error("Save text is not valid. Paste the full save text.")}
 if(!saved||typeof saved!=="object"||saved.v!==1)throw Error("This text is not a Living Mine save.");
 if(!validClaim(saved,createModel().tiles.length))throw Error("This save has missing or extra mine areas, so it was not loaded.");
 if(!saved.ex||!saved.truck||!saved.bucket||!saved.load)throw Error("This save is missing machines or cargo, so it was not loaded.");
 const career=initBuild84(migrateSave(saved));
 applyReclamationRewards(career);
 return career;
}
const GOALS=[
 {id:"firstLoad",title:"Deliver 25 t to the hopper",detail:"Scoop with Excavator 01, dump into Hauler 01, then tip at the blue hopper pad.",text:s=>fmtT(Math.min(s.sold||0,25))+" / 25 t",done:s=>(s.sold||0)>=25},
 {id:"firstOperator",title:"Hire your first operator",detail:"Use a Hire button or the Equipment panel so a machine can work on its own.",text:s=>"0 / 1",done:s=>!!(s.hired||s.exHired||s.dozer?.hired||s.loader?.hired)},
 {id:"secondHauler",title:"Buy a second hauler",detail:"A second truck lets the excavator keep digging while the first truck sells.",text:s=>Math.min((s.parkedHaulers||[]).length,1)+" / 1",done:s=>(s.parkedHaulers||[]).length>=1},
 {id:"northClaim",title:"Open the north claim",detail:"Buy the north claim in Equipment → Claims for $6,500.",text:s=>s.northClaim?"Open":"Locked",done:s=>s.northClaim===true},
 {id:"deliver100",title:"Deliver 100 t in total",detail:"Keep the trucks moving. Iron pays much more than topsoil.",text:s=>fmtT(Math.min(s.sold||0,100))+" / 100 t",done:s=>(s.sold||0)>=100},
 {id:"oreSorter",title:"Install the ore sorter",detail:"The ore sorter raises the iron price from $170 to $204 per tonne.",text:s=>s.oreSorter?"Installed":"Not installed",done:s=>s.oreSorter===true},
 {id:"gold",title:"Recover 10 g of gold",detail:"Build the gold plant, then open the east gold prospect in Equipment → Claims.",text:s=>fmtT(Math.min(s.goldRecovered||0,10))+" / 10 g",done:s=>(s.goldRecovered||0)>=10},
 {id:"ironEmpire",title:"Own every iron claim and reserve",detail:"Buy the north and south claims, then both rich reserves.",text:s=>[s.northClaim,s.southClaim,s.neReserve,s.seReserve].filter(v=>v===true).length+" / 4",done:s=>!!(s.northClaim&&s.southClaim&&s.neReserve&&s.seReserve)}
];
function goalsFor(s){
 return GOALS.map(g=>{const done=g.done(s);return {id:g.id,title:g.title,detail:g.detail,text:done?"Done":g.text(s),done};});
}
// Production check: name what is slowing income down and point to the next purchase.
const HAULER_DRIVER_HIRE=500,EXCAVATOR_OPERATOR_HIRE=750;
function prodMoney(n){return "$"+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,",");}
function hopperBacklog(s){
 if(!s.surface)return 0;
 let total=0;
 // Same receiving throat and apron cells that Terrain.intake feeds from.
 for(let i=-49;i<=-33;i++)for(let j=17;j<=27;j++){
  const x=i/2,z=j/2,c=s.surface[Landscape.id(x,z)];
  if(!c||typeof c.dirt!=="number")continue;
  if(Terrain.intakeZone(x,z))total+=Terrain.mass(c);
 }
 return total;
}
const PRODUCTION_UPGRADES=[
 {group:"Plants",tab:"Plants",target:"buyOreSorter",label:"Install ore sorter · "+prodMoney(ORE_SORTER_PRICE),ok:s=>!s.oreSorter},
 {group:"Plants",tab:"Plants",target:"buyWash",label:"Build washing plant · "+prodMoney(WASH_PLANT_PRICE),ok:s=>!!s.oreSorter&&!s.washPlant},
 {group:"Plants",tab:"Plants",target:"buyGoldPlant",label:"Build gold plant · "+prodMoney(GOLD_PLANT_PRICE),ok:s=>!s.goldPlant},
 {group:"Claims",tab:"Claims",target:"buyGoldClaim",label:"Open the gold prospect · "+prodMoney(GOLD_CLAIM_PRICE),ok:s=>!!s.goldPlant&&!s.goldClaim},
 {group:"Plants",tab:"Plants",target:"buyGoldSluice",label:"Upgrade sluice · "+prodMoney(GOLD_SLUICE_PRICE),ok:s=>!!s.goldPlant&&!s.goldSluice},
 {group:"Plants",tab:"Plants",target:"buyConveyor",label:"Install conveyor · "+prodMoney(CONVEYOR_PRICE),ok:s=>!s.conveyorUpgrade},
 {group:"Upgrades",tab:"Upgrades",target:"buyExBucket",label:"Upgrade excavator bucket · "+prodMoney(EX_BUCKET_PRICE),ok:s=>!s.exBucketUpgrade},
 {group:"Upgrades",tab:"Upgrades",target:"buyHaulFleet",label:"Upgrade haul fleet · "+prodMoney(HAUL_FLEET_PRICE),ok:s=>!s.haulFleetUpgrade},
 {group:"Claims",tab:"Claims",target:"buyNorthClaim",label:"Open north claim · "+prodMoney(NORTH_CLAIM_PRICE),ok:s=>!s.northClaim},
 {group:"Claims",tab:"Claims",target:"buySouthClaim",label:"Open south claim · "+prodMoney(NORTH_CLAIM_PRICE),ok:s=>!s.southClaim},
 {group:"Claims",tab:"Claims",target:"buyNE",label:"Open northeast reserve · "+prodMoney(RESERVE_PRICE),ok:s=>!!s.northClaim&&!s.neReserve},
 {group:"Claims",tab:"Claims",target:"buySE",label:"Open southeast reserve · "+prodMoney(RESERVE_PRICE),ok:s=>!!s.southClaim&&!s.seReserve}
];
function productionHint(s,rt={}){
 const exAuto=rt.exAuto===undefined?!!s.exAuto:!!rt.exAuto;
 const truckAuto=rt.truckAuto===undefined?!!s.auto:!!rt.truckAuto;
 const selected=rt.selected||"",fleet=s.parkedHaulers||[];
 const dealer=(key,status,detail,tab,target,label)=>({key,status,detail,action:"dealer",tab,target,label});
 const resume=(key,status,detail,target)=>({key,status,detail,action:"options",tab:"Fleet",target,label:"Resume operators"});
 // A missing or paused operator stops the whole line, so check this first.
 if(!s.hired&&selected!=="truck")return dealer("noDriver","Hauler has no driver","Hire a driver so full loads reach the hopper.","Fleet","fleetList","Hire driver · "+prodMoney(HAULER_DRIVER_HIRE));
 if(!s.exHired&&selected!=="ex")return dealer("noOperator","Excavator has no operator","Hire an operator so digging continues on its own.","Fleet","hireFleetEx","Hire excavator operator · "+prodMoney(EXCAVATOR_OPERATOR_HIRE));
 if(s.hired&&!truckAuto&&selected!=="truck")return resume("truckPaused","Hauler driver is paused","Resume the hired operators so loads move again.","resumeFleet");
 if(s.exHired&&!exAuto&&selected!=="ex")return resume("exPaused","Excavator operator is paused","Resume the hired operators so digging starts again.","resumeFleet");
 // Material that waits in the hopper is income that has not been paid yet.
 if(!s.goldPlant&&(s.goldFeed||0)>=.5)return dealer("goldStuck","Gold gravel is stuck in the hopper","Gold pays only after washing. Build a gold plant to recover it.","Plants","buyGoldPlant","Build gold plant · "+prodMoney(GOLD_PLANT_PRICE));
 if(s.goldPlant&&!s.goldSluice&&(s.goldFeed||0)>=12)return dealer("goldSlow","The hopper is backing up","Gold gravel waits for the wash plant. A sluice washes twice as fast and recovers more gold.","Plants","buyGoldSluice","Upgrade sluice · "+prodMoney(GOLD_SLUICE_PRICE));
 if(!s.conveyorUpgrade&&hopperBacklog(s)>=6)return dealer("hopperFull","The receiving hopper is full","Loose material is piled at the hopper. A conveyor clears it much faster.","Plants","buyConveyor","Install conveyor · "+prodMoney(CONVEYOR_PRICE));
 if(/No safe face/.test(rt.exStatus||"")){
  const claim=PRODUCTION_UPGRADES.find(u=>u.group==="Claims"&&u.ok(s));
  if(claim)return dealer("noFace","The claim has no safe dig face","Open fresh ground so the excavator can keep digging.",claim.tab,claim.target,claim.label);
 }
 const waiting=exAuto&&s.exHired&&truckAuto&&(rt.exPhase==="waitTruck"||/Waiting for (a )?hauler|Hauler full/.test(rt.exStatus||""));
 if(waiting){
  const parked=fleet.find(v=>!v.hired&&!v.job);
  if(parked)return dealer("parkedNoDriver",haulerLabel(parked.id,parked.truck)+" has no driver","Hire a driver so a second truck joins the haul.","Fleet","fleetList","Hire driver · "+prodMoney(HAULER_DRIVER_HIRE));
  if(canAddHauler(s))return dealer("noFreeTruck","No free truck","The excavator waits while the truck hauls. A second hauler keeps digging.","Buy","buyHauler","Buy hauler · "+prodMoney(HAULER_PRICE));
  if(!s.haulFleetUpgrade)return dealer("noFreeTruck","No free truck","Every truck is busy. Bigger loads raise fleet output.","Upgrades","buyHaulFleet","Upgrade haul fleet · "+prodMoney(HAUL_FLEET_PRICE));
  if(canAddHauler(s,true))return dealer("noFreeTruck","No free truck","Every truck is busy. A 32-tonne mining truck adds capacity.","Buy","buyMineTruck","Buy mining truck · "+prodMoney(MINE_TRUCK_PRICE));
 }
 // The same bottleneck applies between haul cycles, so the advice does not flip to "steady".
 const operating=exAuto&&s.exHired&&truckAuto&&s.hired;
 if(operating){
  const parked=fleet.find(v=>!v.hired&&!v.job);
  if(parked)return dealer("parkedNoDriver",haulerLabel(parked.id,parked.truck)+" has no driver","Hire a driver so another truck joins the haul.","Fleet","fleetList","Hire driver · "+prodMoney(HAULER_DRIVER_HIRE));
  if(!fleet.length&&canAddHauler(s))return dealer("noFreeTruck","No free truck","The excavator waits while the truck hauls. A second hauler keeps digging.","Buy","buyHauler","Buy hauler · "+prodMoney(HAULER_PRICE));
 }
 const next=PRODUCTION_UPGRADES.find(u=>u.ok(s));
 if(next)return dealer("steady","Income is steady","No slowdown found. Next purchase to earn more:",next.tab,next.target,next.label);
 return {key:"complete",status:"Income is steady",detail:"No slowdown found. All plants, upgrades and claims are installed.",action:null,tab:"",target:"",label:""};
}
// Offline catch-up: hired crews keep a small share of output while the quarry is closed.
const OFFLINE_MIN_MS=60000,OFFLINE_CAP_MS=2*3600*1000,OFFLINE_RATE_PER_MIN=.2;
function formatDuration(totalSeconds){
 const sec=Math.max(0,Math.round(totalSeconds)),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);
 if(h&&m)return h+" h "+String(m).padStart(2,"0")+" m";
 if(h)return h+" h";
 if(m)return m+" min";
 return sec+" s";
}
function offlineReportText(r){
 return "You were away for "+r.label+". Your hired crews kept working: "+r.tons.toFixed(1)+" t produced · $"+r.cash.toLocaleString()+" added to cash · "+r.stock.toFixed(1)+" t stockpiled at the receiving hopper."+(r.capped?" Output is capped at 2 hours.":"");
}
function offlineCatchUp(s,now=Date.now()){
 const last=Number(s.lastSeen);
 if(!s.exAuto||!s.exHired||!Number.isFinite(last)||last<=0||now<=last)return null;
 const trucks=allHaulers(s).filter(v=>v.hired&&(v.active?s.auto:true)).length;
 if(!trucks)return null;
 const raw=now-last,elapsed=Math.min(raw,OFFLINE_CAP_MS);
 if(elapsed<OFFLINE_MIN_MS)return null;
 const tons=Math.min(MAX_HAULERS,trucks)*OFFLINE_RATE_PER_MIN*(elapsed/60000);
 const claim=activeClaim(s);
 const mix=claim==="northClaim"?{dirt:.7,ore:.3,gravel:0}:goldSite(claim)?{dirt:.1,ore:0,gravel:.9}:claim==="southClaim"||claim==="neReserve"||claim==="seReserve"?{dirt:.15,ore:.85,gravel:0}:{dirt:.45,ore:.55,gravel:0};
 const soldTons=tons*.7,stockTons=tons*.3,before=s.cash;
 Terrain.receive(s,soldTons*mix.dirt,soldTons*mix.ore,soldTons*mix.gravel);
 const cash=s.cash-before;
 Terrain.deposit(s,{x:-23.25,z:11},stockTons*mix.dirt,stockTons*mix.ore,stockTons*mix.gravel);
 s.lastSeen=now;
 return {seconds:Math.round(elapsed/1000),label:formatDuration(raw/1000),tons:Math.round(tons*10)/10,sold:Math.round(soldTons*10)/10,stock:Math.round(stockTons*10)/10,cash:Math.round(cash),trucks,claim,capped:raw>OFFLINE_CAP_MS};
}
function tabReturnCatchUp(s,baseStamp,now=Date.now(),storedRaw=null){
 if(saveIsStale(storedRaw,baseStamp))return {stale:true,report:null};
 return {stale:false,report:offlineCatchUp(s,now)};
}
function saveFileName(now=new Date()){
 const stamp=(now instanceof Date?now:new Date(now)).toISOString().slice(0,16).replace(/[-:T]/g,"");
 return "living-mine-save-"+stamp+".json";
}
const COMPASS_POINTS=["N","NE","E","SE","S","SW","W","NW"];
function compassDirection(dx,dz){
 const degrees=Math.round((Math.atan2(dx,-dz)*180/Math.PI+360)%360),index=Math.round(degrees/45)%8;
 return {degrees,name:COMPASS_POINTS[index],arrow:"↑↗→↘↓↙←↖"[index]};
}
function claimCenter(s,key){const b=claimBounds(s,key);return {x:(b.x0+b.x1)/2,z:(b.z0+b.z1)/2};}
function goalTarget(s,goalId){
 const hopper={x:-23.25,z:11,label:"Receiving hopper",kind:"hopper"};
 if(goalId==="firstLoad"||goalId==="deliver100"||goalId==="oreSorter")return hopper;
 if(goalId==="firstOperator")return s.hired?{x:s.ex.x,z:s.ex.z,label:"Excavator 01",kind:"excavator"}:{x:s.truck.x,z:s.truck.z,label:"Hauler 01",kind:"truck"};
 if(goalId==="secondHauler")return {x:-3,z:4,label:"Quarry loading bay",kind:"loading"};
 if(goalId==="northClaim")return {...claimCenter(s,"northClaim"),label:CLAIM_NAMES.northClaim,kind:"claim",claim:"northClaim"};
 if(goalId==="gold")return {...claimCenter(s,"goldClaim"),label:CLAIM_NAMES.goldClaim,kind:"claim",claim:"goldClaim"};
 if(goalId==="ironEmpire"){
  const next=["northClaim","southClaim","neReserve","seReserve"].find(k=>!s[k]);
  return next?{...claimCenter(s,next),label:CLAIM_NAMES[next],kind:"claim",claim:next}:null;
 }
 return null;
}
function goalPointer(s,selectedKey="ex"){
 const next=goalsFor(s).find(g=>!g.done);if(!next)return null;
 let target=goalTarget(s,next.id);
 if(s.rampRequested){
  const claim=activeClaim(s);
  if(claim==="original"&&!s.pitRamp?.complete)target={x:3,z:0,label:"West pit access ramp",kind:"ramp"};
  else if(claim!=="original"&&!claimAccessRecord(s,claim)?.complete){
   const p=Terrain.claimRampGeometry(s,claim).point(0,0),started=(claimAccessRecord(s,claim)?.steps||0)>0;
   target={x:p.x,z:p.z,label:started?CLAIM_NAMES[claim]+" ramp work":CLAIM_NAMES[claim]+" access ramp",kind:"ramp"};
  }
 }
 if(!target)return null;
 const ref=(selectedKey&&selectedKey!=="watch"&&s[selectedKey])||s.ex||{x:0,z:0};
 const dx=target.x-ref.x,dz=target.z-ref.z,dir=compassDirection(dx,dz);
 return {...target,goalId:next.id,goalTitle:next.title,distance:Math.hypot(dx,dz),compass:dir.name,arrow:dir.arrow,degrees:dir.degrees};
}
const MINIMAP_VIEW={x0:-40,x1:57,z0:-34,z1:34};
const MINIMAP_SHORT={original:["Floor"],northClaim:["N soil"],southClaim:["S iron"],neReserve:["NE","rock"],seReserve:["SE","rock"],goldClaim:["Gold"],creekGold:["Creek","Gold"]};
const MINIMAP_COLOR={original:"#8b6d4b",northClaim:"#7d8a4c",southClaim:"#bd5a34",neReserve:"#8b96a6",seReserve:"#8b96a6",goldClaim:"#d6ac4d",creekGold:"#e9b94d"};
function minimapModel(s,selectedKey="ex"){
 const claims=Object.keys(CLAIM_NAMES).map(key=>({key,name:CLAIM_NAMES[key],short:MINIMAP_SHORT[key],bounds:claimBounds(s,key),owned:claimOwned(s,key),restored:claimRestored(s,key),color:MINIMAP_COLOR[key]}));
 const machines=[{kind:"ex",x:s.ex.x,z:s.ex.z,yaw:s.ex.yaw,label:"Excavator 01"},...allHaulers(s).map(v=>({kind:"truck",x:v.truck.x,z:v.truck.z,yaw:v.truck.yaw,label:haulerLabel(v.id,v.truck)})),...(s.dozer?[{kind:"dozer",x:s.dozer.x,z:s.dozer.z,yaw:s.dozer.yaw,label:"Dozer 01"}]:[]),...(s.loader?[{kind:"loader",x:s.loader.x,z:s.loader.z,yaw:s.loader.yaw,label:"Loader 01"}]:[])];
 const ref=(selectedKey&&selectedKey!=="watch"&&s[selectedKey])||s.ex,pointer=goalPointer(s,selectedKey);
 return {claims,active:activeClaim(s),hopper:{x:-23.25,z:11},machines,self:selectedKey==="watch"?null:{x:ref.x,z:ref.z,yaw:ref.yaw||0,kind:selectedKey},goal:pointer?{x:pointer.x,z:pointer.z,label:pointer.label}:null};
}
// Build 84: contracts, extra crews, restoration, road care, operators, shifts, coaching, access and weather.
function initBuild84(s){
 s.operators=s.operators&&typeof s.operators==="object"?s.operators:{};
 for(const role of ["ex","truck","dozer","loader"]){
  const op=s.operators[role]&&typeof s.operators[role]==="object"?s.operators[role]:{};
  op.xp=Number.isFinite(op.xp)&&op.xp>0?op.xp:0;
  op.spec=typeof op.spec==="string"?op.spec:"";
  s.operators[role]=op;
 }
 if(!s.materialSold||typeof s.materialSold!=="object")s.materialSold={dirt:0,ore:0,gravel:0,gold:0};
 for(const k of ["dirt","ore","gravel","gold"])s.materialSold[k]=Number.isFinite(s.materialSold[k])&&s.materialSold[k]>0?s.materialSold[k]:0;
 if(!s.contract||typeof s.contract!=="object"||typeof s.contract.index!=="number"||!s.contract.base||typeof s.contract.base!=="object"){
  s.contract={index:0,tier:0,base:{dirt:s.materialSold.dirt,ore:s.materialSold.ore,gravel:s.materialSold.gravel}};
 }
 s.contract.focus=s.contract.focus===true;
 if(!Number.isFinite(s.contractsDone)||s.contractsDone<0)s.contractsDone=0;
 s.crews=Array.isArray(s.crews)?s.crews.filter(c=>c&&typeof c==="object"):[];
 s.crews.forEach((c,i)=>{
  if(!Number.isInteger(c.id)||c.id<2)c.id=i+2;
  if(typeof c.claim!=="string")c.claim="";
  c.active=c.active!==false;
  c.xp=Number.isFinite(c.xp)&&c.xp>0?c.xp:0;
  c.produced=Number.isFinite(c.produced)&&c.produced>0?c.produced:0;
  c.cash=Number.isFinite(c.cash)&&c.cash>0?c.cash:0;
  if(typeof c.status!=="string")c.status="Assign an owned claim";
 });
 if(!s.restored||typeof s.restored!=="object")s.restored={};
 if(s.restoration&&(!s.restoration.claim||!Number.isFinite(s.restoration.elapsed)||!Number.isFinite(s.restoration.duration)))s.restoration=null;
 if(!Number.isFinite(s.roadWear))s.roadWear=0;
 s.roadWear=Math.max(0,Math.min(1,s.roadWear));
 if(typeof s.roadRepair!=="boolean")s.roadRepair=false;
 if(!s.shift||typeof s.shift!=="object")s.shift={seconds:0,tons:0,cash:0,dirt:0,ore:0,gravel:0,gold:0};
 for(const k of ["seconds","tons","cash","dirt","ore","gravel","gold"])s.shift[k]=Number.isFinite(s.shift[k])&&s.shift[k]>0?s.shift[k]:0;
 if(!Array.isArray(s.history))s.history=[];
 if(!Number.isInteger(s.shiftNumber)||s.shiftNumber<1)s.shiftNumber=1;
 if(!s.access||typeof s.access!=="object")s.access={largeText:false,highContrast:false,reduceMotion:false};
 for(const k of ["largeText","highContrast","reduceMotion"])s.access[k]=s.access[k]===true;
 if(!s.coach||typeof s.coach!=="object"||typeof s.coach.step!=="number"){
  const done=!!(s.exHired||s.hired||s.dozer?.hired||s.loader?.hired||(s.sold||0)>=25);
  const bucketMass=(s.bucket?.dirt||0)+(s.bucket?.ore||0)+(s.bucket?.gravel||0);
  s.coach={step:done?5:(s.sold>0?3:bucketMass>.4?1:0),done,hidden:done};
 }else{
  s.coach.step=Math.max(0,Math.floor(s.coach.step));
  s.coach.done=s.coach.done===true||s.coach.step>=5;
  s.coach.hidden=s.coach.hidden===true||s.coach.done;
 }
 if(!Number.isFinite(s.worldClock)||s.worldClock<0)s.worldClock=0;
 return s;
}

// Repeatable site contracts use every saleable material.
const CONTRACT_DEFS=[
 {id:"topsoil",material:"dirt",title:"Topsoil delivery",target:40,reward:1200},
 {id:"iron",material:"ore",title:"Iron ore order",target:30,reward:2600},
 {id:"gold",material:"gravel",title:"Gold gravel order",target:12,reward:4500},
 {id:"mixed",material:"total",title:"Mixed quarry order",target:90,reward:3200}
];
function contractView(s){
 const ms=s.materialSold||{dirt:0,ore:0,gravel:0},c=s.contract||{index:0,base:{}},def=CONTRACT_DEFS[((Number(c.index)||0)%CONTRACT_DEFS.length+CONTRACT_DEFS.length)%CONTRACT_DEFS.length];
 const base=c.base||{dirt:0,ore:0,gravel:0};
 const now=def.material==="total"?ms.dirt+ms.ore+ms.gravel:ms[def.material]||0;
 const start=def.material==="total"?(base.dirt||0)+(base.ore||0)+(base.gravel||0):base[def.material]||0;
 const raw=Math.max(0,now-start),done=raw>=def.target-1e-6;
 const cycle=Math.floor((s.contractsDone||0)/CONTRACT_DEFS.length),reward=Math.round(def.reward*(1+.25*cycle));
 const what=def.material==="total"?"topsoil, iron ore or gold gravel":def.material==="dirt"?"topsoil":def.material==="ore"?"iron ore":"gold gravel";
 return {id:def.id,title:def.title,detail:"Deliver "+fmtT(def.target)+" t of "+what+".",material:def.material,target:def.target,progress:Math.min(def.target,Math.round(raw*10)/10),rawProgress:raw,done,reward,number:(s.contractsDone||0)+1,cycle};
}
function chooseContract(s,id){
 const index=CONTRACT_DEFS.findIndex(def=>def.id===id);
 if(index<0)return "Unknown contract.";
 const view=contractView(s);
 if(view.id===id)return null;
 if(view.done)return "Claim the finished contract first.";
 const ms=s.materialSold||(s.materialSold={dirt:0,ore:0,gravel:0,gold:0});
 s.contract={index,tier:0,focus:s.contract?.focus===true,base:{dirt:ms.dirt||0,ore:ms.ore||0,gravel:ms.gravel||0}};
 if(s.contract.focus)focusExtraCrews(s);
 return null;
}
function claimContract(s){
 const view=contractView(s);
 if(!view.done)return "Contract is not complete.";
 const ms=s.materialSold||(s.materialSold={dirt:0,ore:0,gravel:0,gold:0});
 s.cash+=view.reward;s.contractsDone=(s.contractsDone||0)+1;
 const nextIndex=(((Number(s.contract?.index)||0)+1)%CONTRACT_DEFS.length);
 s.contract={index:nextIndex,tier:0,focus:s.contract?.focus===true,base:{dirt:ms.dirt||0,ore:ms.ore||0,gravel:ms.gravel||0}};
 if(s.contract.focus)focusExtraCrews(s);
 return null;
}

// Extra excavation crews mine owned claims and feed the shared plant.
const EXTRA_CREW_PRICE=12000,MAX_EXTRA_CREWS=2;
function extraCrewName(id){return "Excavation crew "+String(id).padStart(2,"0");}
function extraCrewLevel(c){return Math.min(5,1+Math.floor((Math.max(0,Number(c?.xp)||0))/100));}
function hireExtraCrew(s){
 const crews=s.crews||(s.crews=[]);
 if(crews.length>=MAX_EXTRA_CREWS)return "Crew limit reached.";
 if(s.cash<EXTRA_CREW_PRICE)return "Not enough cash.";
 const used=crews.map(c=>c.id),id=Math.max(1,...used)+1;
 const claim=[activeClaim(s),...Object.keys(CLAIM_NAMES)].find((k,i,a)=>k&&claimMineable(s,k)&&claimSurvey(s,k).available>.5&&a.indexOf(k)===i)||"";
 s.cash-=EXTRA_CREW_PRICE;
 crews.push({id,claim,active:!!claim,xp:0,produced:0,cash:0,status:claim?"Ready":"Assign an owned claim"});
 if(s.contract?.focus)focusExtraCrews(s);
 return null;
}
function assignExtraCrew(s,id,claim){
 const c=(s.crews||[]).find(v=>v.id===id);if(!c)return "Crew not found.";
 if(s.contract?.focus===true)return "Turn off contract focus to assign claims by hand.";
 if(!claimMineable(s,claim))return claimRestored(s,claim)?"That site is restored and closed.":"That claim is not owned.";
 if(claimSurvey(s,claim).available<.2)return "That claim has no material left.";
 c.swing=null;c.machine=null;c.needsClaim="";c.retryFace=0;c.claim=claim;c.active=true;c.status="Digging "+CLAIM_NAMES[claim];return null;
}
function toggleExtraCrew(s,id){
 const c=(s.crews||[]).find(v=>v.id===id);if(!c)return "Crew not found.";
 if(!c.claim)return "Assign a claim first.";
 c.active=!c.active;c.status=c.active?"Ready":"Paused";if(c.active&&s.contract?.focus)focusExtraCrews(s);return null;
}
const FOCUS_CLAIM_ORDER={dirt:["northClaim","original","southClaim","goldClaim","neReserve","seReserve"],ore:["southClaim","neReserve","seReserve","original","northClaim"],gravel:["goldClaim"]};
function claimMaterialLeft(s,key,material){
 if(!claimMineable(s,key))return false;
 const b=claimBounds(s,key);
 for(let z=b.z0;z<b.z1;z+=.5)for(let x=b.x0;x<b.x1;x+=.5){
  const c=s.surface[Landscape.id(x,z)];
  if(!c||c.iron===undefined||!(c.base>-2.99))continue;
  if(material==="gravel"&&c.goldBearing)return true;
  if(material==="ore"&&c.iron)return true;
  if(material==="dirt"&&c.base>-.4)return true;
 }
 return material==="total"&&claimSurvey(s,key).available>.2;
}
function extraCrewFocusClaim(s,c){
 const material=contractView(s).material;
 if(material==="total")return c.claim&&claimMaterialLeft(s,c.claim,"total")?c.claim:(Object.keys(CLAIM_NAMES).find(k=>claimMaterialLeft(s,k,"total"))||"");
 return (FOCUS_CLAIM_ORDER[material]||Object.keys(CLAIM_NAMES)).find(k=>claimMaterialLeft(s,k,material))||"";
}
function focusExtraCrews(s){
 if(s.contract?.focus!==true)return false;
 let changed=false;
 for(const c of s.crews||[]){
  if(!c.active)continue;
  const claim=extraCrewFocusClaim(s,c);
  if(!claim)continue;
  if(c.claim!==claim){c.claim=claim;c.status="Digging "+CLAIM_NAMES[claim];changed=true;}
 }
 return changed;
}
function setContractFocus(s,on){
 if(!s.contract||typeof s.contract!=="object")s.contract={index:0,tier:0,base:{dirt:s.materialSold?.dirt||0,ore:s.materialSold?.ore||0,gravel:s.materialSold?.gravel||0}};
 s.contract.focus=on===true;
 if(s.contract.focus)focusExtraCrews(s);
 return null;
}
// Old crew saves have no machine. Reserve a separate stand for each crew on first use.
function crewMachine(s,c){
 if(c.machine&&c.machine.claim===c.claim)return c.machine;
 const b=claimBounds(s,c.claim||"original");
 const obstacles=[s.ex,s.truck,...parkedEquipment(s)];
 for(let offset=0;offset<10;offset++){
   const index=((c.standIndex||0)+offset)%10;
   const side=(index<5?1:-1)*(c.id%2?1:-1),f=[.5,.25,.75,.1,.9][index%5];
   const x=b.x0+(b.x1-b.x0)*f,z=side===1?b.z1-1:b.z0+1;
   if(obstacles.some(o=>Math.hypot(o.x-x,o.z-z)<3.8)||Terrain.sample(s,x,z)<-2.8)continue;
   c.standIndex=index;
   return c.machine={claim:c.claim,x,z,yaw:side===1?Math.PI:0,reach:4.5,lift:1,curl:0,slew:0};
 }
 return null;
}
function extraCrewDig(s,c,limit){
 if(!(limit>0)||!c.claim||!claimMineable(s,c.claim))return {tons:0,cash:0};
 const m=crewMachine(s,c);
 if(!m)return {tons:0,cash:0};
 const b=claimBounds(s,c.claim),obstacles=[s.ex,s.truck,...parkedEquipment(s),m];
 const allowed=(x,z)=>inClaimBounds(b,x,z)&&!reservedWork(s,x,z)&&obstacles.every(o=>Math.hypot(o.x-x,o.z-z)>2);
 // Keep the bucket on one reachable cut for a scoop, then select another nearby face.
 if(!m.target||m.left<=0||!allowed(m.target.x,m.target.z)){
  let best=-Infinity;
  m.target=null;
  const step=goldSite(c.claim)?.5:1;
  for(let z=Math.floor(m.z)-5.5;z<=m.z+6;z+=step)for(let x=Math.floor(m.x)-5.5;x<=m.x+6;x+=step){
   const reach=Math.hypot(x-m.x,z-m.z);
   if(reach<3.7||reach>5.6||!allowed(x,z))continue;
   const cell=s.surface[Landscape.id(x,z)];
   if(!cell||cell.iron===undefined||cell.base<=-2.99)continue;
   const score=cell.base-.02*Math.abs(reach-4.8);
   if(score>best){best=score;m.target={x,z};}
  }
  m.left=1;
 }
 const target=m.target;
 if(!target){
  // Probe other stands without moving the actual machine. Commit only a productive cut.
  if(!c.probing){
   const trial={...c,probing:true};
   for(let i=1;i<10;i++){
    trial.machine=null;trial.standIndex=(c.standIndex+i)%10;
    const candidate=crewMachine(s,trial);
    if(!candidate||trial.standIndex!==(c.standIndex+i)%10)continue;
    const result=extraCrewDig(s,trial,limit);
    if(result.tons>0){c.machine=candidate;c.standIndex=trial.standIndex;return result;}
   }
  }
  return {tons:0,cash:0};
 }
 m.misses=0;
 const temp={...s,bucket:{dirt:0,ore:0,gravel:0},exAuto:false};
 const tons=Terrain.cut(temp,{x:target.x,z:target.z,y:Terrain.sample(s,target.x,target.z)-.28},limit,allowed);
 m.left-=tons;
 if(!(tons>1e-9)){m.target=null;return {tons:0,cash:0};}
 s.dug=(s.dug||0)+tons;
 Terrain.add(c.bucket??={dirt:0,ore:0,gravel:0},temp.bucket);
 return {tons};
}
// A compact remaining face has room for one bucket. Recheck only on a planning interval.
function lastGoldFace(s,key="goldClaim"){
 const b=claimBounds(s,key);
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
 for(let z=b.z0;z<b.z1;z+=.5)for(let x=b.x0;x<b.x1;x+=.5){
  const cell=s.surface[Landscape.id(x,z)];
  if(!cell?.goldBearing||cell.base<=-2.99)continue;
  x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
  if(x1-x0>3||z1-z0>3)return false;
 }
 return true;
}
function updateExtraCrews(s,dt){
 if(!(dt>0)||!Array.isArray(s.crews)||!s.crews.length)return 0;
 if(s.contract?.focus)focusExtraCrews(s);
 let total=0;
 for(const c of s.crews){
  if(!c.active)continue;
  const held=mass(c.bucket);
  if(held>=excavatorCapacity(s)-1e-6||c.ready&&held>1e-8){
   c.ready=true;c.waitTime=(c.waitTime||0)+dt;
   const driver=s.parkedHaulers.find(v=>v.job?.pickup===c.id);
   c.status=driver?(driver.job.phase==="crewLoad"?"Loading ":"Waiting for ")+haulerName(driver.id):"Bucket ready — waiting for a free hired hauler";
   continue;
  }
  c.ready=false;
  c.retryFace=Math.max(0,(c.retryFace||0)-dt);
  if(c.retryFace>0)continue;
  c.surveyIn=(c.surveyIn||0)-dt;
  if(c.surveyIn<=0||c.checkedClaim!==c.claim||c.needsClaim){
   c.surveyIn=2;c.checkedClaim=c.claim;
   let reason="";
   if(!c.claim||!claimMineable(s,c.claim)||claimSurvey(s,c.claim).available<.2)
    reason=claimRestored(s,c.claim)?"Site restored":c.claim?"Claim worked out":"Assign an owned claim";
   else if(goldSite(c.claim)&&lastGoldFace(s,c.claim)){
    const lead=s.exAuto&&activeClaim(s)===c.claim||s.crews.some(o=>o.id<c.id&&o.active&&o.claim===c.claim);
    if(lead)reason="Last gold patch already assigned";
   }
   c.needsClaim=reason;
   if(reason){if(held>1e-8)c.ready=true;c.status=reason+" — choose another claim";c.retryFace=3;continue;}
  }
  const rate=.24*(1+.08*Math.max(0,extraCrewLevel(c)-1));
  const got=extraCrewDig(s,c,Math.min(.6,rate*dt,excavatorCapacity(s)-held));
  if(got.tons>0){c.status="Digging "+CLAIM_NAMES[c.claim];c.produced=(c.produced||0)+got.tons;c.xp=(c.xp||0)+got.tons*3;total+=got.tons;}
  else{
   if(held>1e-8)c.ready=true;
   c.status="Waiting for a clear dig face";c.retryFace=3;
   if(goldSite(c.claim))c.needsClaim="No clear gold face";
  }
 }
 return total;
}

// Paid site restoration uses the dozer on a worked-out claim.
const RESTORE_PRICE=1800,RESTORE_GRANT=RECLAMATION_BONUS,RESTORE_SECONDS=24,RESTORE_MIN_REMAINING=8;
function restorationReady(s,key){
 return claimOwned(s,key)&&!claimRestored(s,key)&&claimSurvey(s,key).available<=RESTORE_MIN_REMAINING&&s.restoration?.claim!==key;
}
function startRestoration(s,key){
 if(!s.dozer)return "Buy a bulldozer first.";
 if(!s.dozer.hired)return "Hire a dozer operator first.";
 if(!claimOwned(s,key))return "You do not own that claim.";
 if(claimRestored(s,key))return "That claim is already restored.";
 if(s.restoration)return "Finish the current restoration first.";
 if(claimSurvey(s,key).available>RESTORE_MIN_REMAINING)return CLAIM_NAMES[key]+" still has "+fmtT(claimSurvey(s,key).available)+" t to mine.";
 if(s.cash<RESTORE_PRICE)return "Not enough cash.";
 s.cash-=RESTORE_PRICE;
 if(activeClaim(s)===key){
  const next=["original","northClaim","southClaim","neReserve","seReserve","goldClaim","creekGold"].find(k=>k!==key&&claimMineable(s,k)&&claimSurvey(s,k).available>.5);
  if(next)assignClaim(s,next);
 }
 s.restoration={claim:key,elapsed:0,duration:RESTORE_SECONDS};
 s.dozer.auto=true;
 return null;
}
// The paid ledger travels with the save, including imported pre-reward careers.
function applyReclamationRewards(s){
 const paid=s.reclamationPaid??={};
 let bonus=0;
 for(const key of Object.keys(CLAIM_NAMES)){
  if(!claimOwned(s,key)||!claimRestored(s,key)||paid[key])continue;
  paid[key]=true;bonus+=RECLAMATION_BONUS;
 }
 s.cash+=bonus;
 const unlocked=s.goldClaim&&claimRestored(s,"goldClaim")&&!s.creekGold;
 if(unlocked){
  Terrain.init(s);
  installClaimTiles(s,goldClaimTiles("creekGold"));
  s.creekGold=true;
 }
 return {bonus,unlocked};
}
function completeRestoration(s){
 const r=s.restoration;if(!r)return null;
 const b=claimBounds(s,r.claim);
 for(const [k,c] of Object.entries(s.surface||{})){
  const p=Landscape.coords(+k);
  if(!inClaimBounds(b,p.x,p.z))continue;
  c.base=0;c.dirt=0;c.ore=0;c.gravel=0;c.iron=undefined;delete c.goldBearing;c.restored=true;c.compacted=true;
 }
 (s.restored||(s.restored={}))[r.claim]=true;
 s.restoration=null;
 Terrain.deposit(s,claimCenter(s,r.claim),0,0,0);
 return {claim:r.claim,name:CLAIM_NAMES[r.claim],grant:RESTORE_GRANT,...applyReclamationRewards(s)};
}
function updateRestoration(s,dt){
 const r=s.restoration;if(!r||!(dt>0))return null;
 if(!s.dozer||!s.dozer.hired||!s.dozer.auto)return null;
 r.elapsed+=dt*(operatorSpec(s,"dozer")==="grading"?1.2:1);
 if(r.elapsed<r.duration)return null;
 return completeRestoration(s);
}

// Haul road wear and dozer repair.
const ROAD_WEAR_PER_TON=.0011,ROAD_REPAIR_MIN=.05,ROAD_REPAIR_AUTO=.45,ROAD_REPAIR_RATE=.022;
function roadSpeedFactor(s){return 1-.25*clamp(Number(s?.roadWear)||0,0,1);}
function weatherHaulFactor(s){return environmentFor(s).haul;}
function addRoadWear(s,tons){
 if(!(tons>0))return Number(s?.roadWear)||0;
 const wear=clamp(Number(s.roadWear)||0,0,1);
 const env=environmentFor(s),factor=(operatorSpec(s,"truck")==="roadwise"?.5:1)*env.wear;
 s.roadWear=clamp(wear+tons*ROAD_WEAR_PER_TON*factor,0,1);
 return s.roadWear;
}
function roadRepairActive(s){return !!(s?.dozer?.hired&&s.roadRepair);}
function requestRoadRepair(s){
 if(!s.dozer)return "Buy a bulldozer first.";
 if(!s.dozer.hired)return "Hire a dozer operator first.";
 if((s.roadWear||0)<ROAD_REPAIR_MIN)return "The haul road is in good shape.";
 if(s.roadRepair)return "Road repair is already underway.";
 s.roadRepair=true;s.dozer.auto=true;return null;
}
function serviceHaulRoad(s,dt){
 if(!(dt>0))return 0;
 if(!s.dozer||!s.dozer.hired){s.roadRepair=false;return 0;}
 if(!s.roadRepair&&s.dozer.auto&&(s.roadWear||0)>=ROAD_REPAIR_AUTO)s.roadRepair=true;
 if(!s.roadRepair)return 0;
 const before=Number(s.roadWear)||0;
 if(before<=0){s.roadRepair=false;return 0;}
 const rate=ROAD_REPAIR_RATE*(operatorSpec(s,"dozer")==="roadcrew"?1.75:1);
 s.roadWear=Math.max(0,before-rate*dt);
 if(s.roadWear<=.003){s.roadWear=0;s.roadRepair=false;}
 return before-s.roadWear;
}

// Operator experience and specialisations.
const OPERATOR_ROLES=["ex","truck","dozer","loader"],OPERATOR_SPEC_LEVEL=2,OPERATOR_XP_PER_LEVEL=100,OPERATOR_MAX_LEVEL=5;
const OPERATOR_NAMES={ex:"Excavator operator",truck:"Hauler driver",dozer:"Dozer operator",loader:"Loader operator"};
const OPERATOR_SPECS={ex:{fast:"Fast cycle",sharp:"Sharp eye"},truck:{safe:"Safe hauler",roadwise:"Roadwise"},dozer:{grading:"Finish grading",roadcrew:"Road crew"},loader:{quick:"Quick bucket",stockpile:"Stockpile eye"}};
const OPERATOR_SPEC_INFO={fast:"Excavator arm moves 12% faster.",sharp:"Excavator operator earns 25% more XP.",safe:"Hauler drives 10% faster.",roadwise:"Hauler causes half the road wear.",grading:"Dozer blade and ripper work 25% faster.",roadcrew:"Haul road repairs finish 75% faster.",quick:"Loader fills its bucket 20% faster.",stockpile:"Loader operator earns 25% more XP."};
function operatorXp(s,role){return Math.max(0,Number(s?.operators?.[role]?.xp)||0);}
function operatorLevel(s,role){return Math.min(OPERATOR_MAX_LEVEL,1+Math.floor(operatorXp(s,role)/OPERATOR_XP_PER_LEVEL));}
function operatorSpec(s,role){const op=s?.operators?.[role];if(!op||typeof op.spec!=="string"||!op.spec)return "";return operatorLevel(s,role)>=OPERATOR_SPEC_LEVEL?op.spec:"";}
function operatorEmployed(s,role){return role==="ex"?!!s.exHired:role==="truck"?!!s.hired:role==="dozer"?!!s.dozer?.hired:!!s.loader?.hired;}
function gainOperatorXp(s,role,tons=0){
 if(!s||!OPERATOR_ROLES.includes(role)||!(tons>0)||!operatorEmployed(s,role))return 0;
 const op=(s.operators||(s.operators={}))[role]||(s.operators[role]={xp:0,spec:""});
 const bonus=(role==="ex"&&operatorSpec(s,role)==="sharp")||(role==="loader"&&operatorSpec(s,role)==="stockpile")?1.25:1;
 const before=operatorLevel(s,role);op.xp=(Number(op.xp)||0)+tons*bonus;
 return operatorLevel(s,role)>before?operatorLevel(s,role):0;
}
function setOperatorSpec(s,role,spec){
 if(!OPERATOR_SPECS[role])return "Unknown operator role.";
 if(operatorLevel(s,role)<OPERATOR_SPEC_LEVEL)return "Reach level 2 to unlock a specialisation.";
 if(spec&&!Object.hasOwn(OPERATOR_SPECS[role],spec))return "Unknown specialisation.";
 const op=(s.operators||(s.operators={}))[role]||(s.operators[role]={xp:0,spec:""});
 op.spec=spec||"";return null;
}

// Shift report and production history.
const SHIFT_SECONDS=180,SHIFT_HISTORY_LIMIT=12;
function updateShift(s,dt){
 if(!(dt>0))return null;
 if(!s.shift||typeof s.shift!=="object")s.shift={seconds:0,tons:0,cash:0,dirt:0,ore:0,gravel:0,gold:0};
 const sh=s.shift;sh.seconds=(Number(sh.seconds)||0)+dt;
 if(sh.seconds<SHIFT_SECONDS)return null;
 const carry=Math.max(0,sh.seconds-SHIFT_SECONDS);
 const report={number:s.shiftNumber||1,seconds:SHIFT_SECONDS,duration:formatDuration(SHIFT_SECONDS),tons:Math.round((Number(sh.tons)||0)*10)/10,cash:Math.round(Number(sh.cash)||0),dirt:Math.round((Number(sh.dirt)||0)*10)/10,ore:Math.round((Number(sh.ore)||0)*10)/10,gravel:Math.round((Number(sh.gravel)||0)*10)/10,gold:Math.round((Number(sh.gold)||0)*10)/10};
 s.history=[report,...(Array.isArray(s.history)?s.history:[])].slice(0,SHIFT_HISTORY_LIMIT);
 s.shiftNumber=(s.shiftNumber||1)+1;
 s.shift={seconds:carry,tons:0,cash:0,dirt:0,ore:0,gravel:0,gold:0};
 return report;
}

// Step-by-step first-job coaching.
const COACH_STEPS=[
 {id:"scoop",title:"Scoop material",text:"Keep Excavator 01 selected. Drive to a cliff, lower the bucket with F, then hold J to scoop."},
 {id:"dump",title:"Load Hauler 01",text:"Raise with R, swing with Q or E over the truck bed, and hold K to dump."},
 {id:"sell",title:"Deliver your first load",text:"Press 2 to drive Hauler 01. Reverse onto the blue hopper pad and hold U to raise the bed."},
 {id:"hire",title:"Hire your first operator",text:"Open Equipment, Fleet or Crews. Hire a truck driver or an excavator operator."},
 {id:"grow",title:"Grow the quarry",text:"Open Equipment. Buy a second hauler or open the north claim."}
];
function anyOperatorHired(s){return !!(s.hired||s.exHired||s.dozer?.hired||s.loader?.hired||(s.crews||[]).length);}
function coachView(s){
 const c=s.coach||{step:0,done:false,hidden:false};
 if(c.done||c.hidden||(Number(c.step)||0)>=COACH_STEPS.length)return {step:COACH_STEPS.length,total:COACH_STEPS.length,number:COACH_STEPS.length,done:true,hidden:true,title:"",text:""};
 const step=clamp(Math.floor(Number(c.step)||0),0,COACH_STEPS.length-1),item=COACH_STEPS[step];
 return {step,total:COACH_STEPS.length,number:step+1,done:false,hidden:false,id:item.id,title:item.title,text:item.text};
}
function updateCoach(s){
 const c=s.coach||(s.coach={step:0,done:false,hidden:false});
 if(c.done||c.hidden)return false;
 let step=clamp(Math.floor(Number(c.step)||0),0,COACH_STEPS.length);
 if(step===0&&(mass(s.bucket)>.4||mass(s.load)>.4||(s.sold||0)>0))step=1;
 if(step===1&&(mass(s.load)>.4||(s.sold||0)>0))step=2;
 if(step===2&&(s.sold||0)>.1)step=3;
 if(step===3&&anyOperatorHired(s))step=4;
 if(step===4&&((s.parkedHaulers||[]).length>=1||s.northClaim||s.southClaim||(s.crews||[]).length>=1))step=5;
 if(step>=COACH_STEPS.length){c.step=COACH_STEPS.length;c.done=true;return true;}
 if(step!==c.step){c.step=step;return true;}
 return false;
}

// Accessibility controls.
const ACCESS_KEYS=["largeText","highContrast","reduceMotion"];
function toggleAccess(s,key){
 if(!ACCESS_KEYS.includes(key))return false;
 if(!s.access||typeof s.access!=="object")s.access={largeText:false,highContrast:false,reduceMotion:false};
 s.access[key]=!s.access[key];return s.access[key];
}

// Weather and time of day.
const WEATHER_CYCLE=240;
function weatherAt(elapsed){
 const t=((Number(elapsed)||0)%WEATHER_CYCLE+WEATHER_CYCLE)%WEATHER_CYCLE;
 if(t<90)return {key:"clear",label:"Clear",haul:1,wear:1};
 if(t<130)return {key:"overcast",label:"Overcast",haul:.97,wear:1.08};
 if(t<185)return {key:"rain",label:"Rain",haul:.9,wear:1.25};
 if(t<215)return {key:"fog",label:"Fog",haul:.95,wear:1.05};
 return {key:"clear",label:"Clear",haul:1,wear:1};
}
function weatherForecast(elapsed){
 const e=Number(elapsed)||0,t=((e%WEATHER_CYCLE)+WEATHER_CYCLE)%WEATHER_CYCLE;
 const next=t<90?{weather:"overcast",label:"Overcast",at:90}:t<130?{weather:"rain",label:"Rain",at:130}:t<185?{weather:"fog",label:"Fog",at:185}:t<215?{weather:"clear",label:"Clear",at:215}:{weather:"overcast",label:"Overcast",at:WEATHER_CYCLE+90};
 // Clear weather continues across the cycle wrap, so 215-330 s is one clear spell.
 const seconds=Math.max(0,Math.ceil(e-t+next.at-e)),clock=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
 return {weather:next.weather,label:next.label,seconds,clock,text:next.label+" in "+clock};
}
function clockHour(elapsed){return (((8+(Number(elapsed)||0)/30)%24)+24)%24;}
function daylight(hour){const h=((Number(hour)||0)%24+24)%24;if(h>=7&&h<=18)return 1;if(h>18&&h<21)return 1-(h-18)/3;if(h>=21||h<4)return 0;return (h-4)/3;}
function formatClock(hour){const total=((Number(hour)||0)%24+24)%24,h=Math.floor(total),m=Math.floor((total-h)*60);return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");}
function environmentFor(s){
 const elapsed=Number(s?.worldClock)||0,hour=clockHour(elapsed),w=weatherAt(elapsed),day=daylight(hour),forecast=weatherForecast(elapsed);
 const phase=hour<6?"Night":hour<8?"Dawn":hour<18?"Day":hour<20?"Dusk":"Night";
 return {elapsed,hour,hourLabel:formatClock(hour),phase,day,night:1-day,weather:w.key,weatherLabel:w.label,haul:w.haul,wear:w.wear,forecast,forecastLabel:forecast.text,label:formatClock(hour)+" · "+w.label};
}
function updateWorldClock(s,dt){
 if(!(dt>0))return false;
 const before=Math.floor((Number(s.worldClock)||0)/5);
 s.worldClock=(Number(s.worldClock)||0)+dt;
 return Math.floor(s.worldClock/5)!==before;
}

function start(){
if(!window.BABYLON)throw Error("Babylon.js did not load. Check your connection and reload.");
const offlineReport=saveWasRestored?offlineCatchUp(state,Date.now()):null;
if(offlineReport){dirty=true;save(false);}
const B=BABYLON,V=(x,y,z)=>new B.Vector3(x,y,z),canvas=$("world"),engine=new B.Engine(canvas,true,{preserveDrawingBuffer:false,stencil:true}),scene=new B.Scene(engine);
engine.setHardwareScalingLevel(Math.max(1,devicePixelRatio/1.25));
const haze=new B.Color3(.80,.84,.84);
scene.clearColor=new B.Color4(haze.r,haze.g,haze.b,1);scene.fogMode=B.Scene.FOGMODE_LINEAR;scene.fogColor=haze;scene.fogStart=80;scene.fogEnd=205;
const skyTex=new B.DynamicTexture("sky gradient",{width:512,height:256},scene,false),skyCtx=skyTex.getContext();
const skyGrad=skyCtx.createLinearGradient(0,0,0,256);
skyGrad.addColorStop(0,"#24528c");skyGrad.addColorStop(.42,"#5f92c4");skyGrad.addColorStop(.68,"#a9c7d9");skyGrad.addColorStop(.84,"#dfdccb");skyGrad.addColorStop(1,"#efe2c4");
skyCtx.fillStyle=skyGrad;skyCtx.fillRect(0,0,512,256);
let cloudSeed=9041;const cloudRand=()=>{cloudSeed=(Math.imul(cloudSeed,1664525)+1013904223)>>>0;return cloudSeed/4294967296;};
for(let i=0;i<26;i++){
 const cx=cloudRand()*512,cy=50+cloudRand()*60,rx=22+cloudRand()*48,ry=6+cloudRand()*11,a=.12+cloudRand()*.22;
 const g=skyCtx.createRadialGradient(cx,cy,1,cx,cy,rx);g.addColorStop(0,"rgba(255,251,241,"+a+")");g.addColorStop(1,"rgba(255,251,241,0)");
 skyCtx.save();skyCtx.beginPath();skyCtx.ellipse(cx,cy,rx,ry,0,0,6.283);skyCtx.clip();skyCtx.fillStyle=g;skyCtx.fillRect(cx-rx,cy-ry,rx*2,ry*2);skyCtx.restore();
}
skyTex.update(true);skyTex.wrapU=B.Texture.WRAP_ADDRESSMODE;
const skyMat=new B.StandardMaterial("sky",scene);skyMat.emissiveTexture=skyTex;skyMat.disableLighting=true;skyMat.backFaceCulling=false;skyMat.fogEnabled=false;skyMat.specularColor=B.Color3.Black();
const skyDome=B.MeshBuilder.CreateSphere("sky dome",{diameter:330,segments:16,slice:.5},scene);skyDome.material=skyMat;skyDome.infiniteDistance=true;skyDome.isPickable=false;
const orbit=new B.ArcRotateCamera("orbit",-Math.PI/2,1.05,28,V(0,0,0),scene);orbit.lowerRadiusLimit=12;orbit.upperRadiusLimit=80;orbit.upperBetaLimit=1.45;orbit.wheelPrecision=22;orbit.panningSensibility=0;orbit.attachControl(canvas,true);scene.activeCamera=orbit;
const follow=new B.UniversalCamera("follow",V(0,5,-10),scene);follow.minZ=.1;orbit.minZ=.1;
let orbitHeading=null;
function applyCameraSensitivity(){const gain=state.cameraSensitivity/100;orbit.angularSensibilityX=1000/gain;orbit.angularSensibilityY=1000/gain;orbit.wheelPrecision=22/gain;orbit.pinchPrecision=12/gain;orbit.panningSensibility=selected==="watch"?1000/gain:0;}
function manualOrbit(){const o=state[selected];view=0;orbit.detachControl();scene.activeCamera=orbit;orbit.target.copyFromFloats(o.x,ground(o.x,o.z)+.6,o.z);orbit.alpha=-Math.PI/2-o.yaw;orbitHeading=o.yaw;orbit.beta=1.12;orbit.radius=18;orbit.inertialAlphaOffset=orbit.inertialBetaOffset=orbit.inertialRadiusOffset=0;orbit.attachControl(canvas,true);applyCameraSensitivity();$("camera").textContent="Camera: orbit";}
applyCameraSensitivity();
const hemi=new B.HemisphericLight("sky",V(0,1,0),scene);hemi.intensity=.58;hemi.diffuse=new B.Color3(.80,.88,1);hemi.groundColor=new B.Color3(.40,.33,.25);
const sun=new B.DirectionalLight("sun",V(-.62,-.62,.48),scene);sun.intensity=1.9;sun.diffuse=new B.Color3(1,.93,.8);sun.specular=new B.Color3(1,.94,.82);sun.position=V(37,37,-29);
const shadows=new B.ShadowGenerator(window.matchMedia("(pointer:coarse) and (hover:none)").matches?512:1024,sun);
shadows.darkness=.30;shadows.bias=.0012;shadows.normalBias=.02;sun.autoUpdateExtends=false;sun.orthoLeft=-44;sun.orthoRight=44;sun.orthoTop=36;sun.orthoBottom=-36;sun.shadowMinZ=10;sun.shadowMaxZ=150;
let environmentKey="";
function applyEnvironment(force=false){
 const env=environmentFor(state),key=env.weather+"|"+Math.floor(env.hour*2)+"|"+env.phase;
 if(!force&&key===environmentKey)return;environmentKey=key;
 const day=env.day,w=env.weather,lightMod=w==="overcast"?.78:w==="rain"?.58:w==="fog"?.7:1;
 workLightLevel=clamp(env.night*1.5,0,1);
 lamp.emissiveColor.set(workLightLevel,.94*workLightLevel,.72*workLightLevel);
 for(const light of workLights){light.intensity=workLightLevel*(light.metadata?.nightPower??3);light.setEnabled(workLightLevel>0);}
 const base=w==="rain"?[.58,.65,.70]:w==="overcast"?[.66,.71,.74]:w==="fog"?[.78,.81,.82]:[.80,.84,.84];
 const bright=.28+.72*day,fog=[base[0]*bright,base[1]*bright,Math.min(1,base[2]*bright+(1-day)*.05)];
 scene.clearColor=new B.Color4(fog[0],fog[1],fog[2],1);scene.fogColor=new B.Color3(fog[0],fog[1],fog[2]);
 scene.fogStart=w==="fog"?43:w==="rain"?55:80;scene.fogEnd=w==="fog"?150:w==="rain"?165:205;
 sun.intensity=(.32+1.58*day)*lightMod;hemi.intensity=(.94-.36*day)*(.86+.14*lightMod);
 const warm=(env.hour>=5&&env.hour<8)||(env.hour>=17&&env.hour<20);
 sun.diffuse=day<.3?new B.Color3(.62,.72,.95):new B.Color3(1,.93-(warm?.06:0),.8+(warm?.03:0));
 hemi.diffuse=new B.Color3(.80,.88,1).scale(.75+.25*day);hemi.groundColor=new B.Color3(.40,.33,.25).scale(.76+.24*day);
 const shade=$("weatherShade");
 if(shade){
  let bg="transparent";
  if(env.night>.35)bg="rgba(7,16,38,"+(.04+env.night*.08).toFixed(2)+")";
  else if(w==="rain")bg="rgba(30,62,96,.22)";
  else if(w==="fog")bg="rgba(214,224,224,.18)";
  else if(w==="overcast")bg="rgba(35,45,55,.12)";
  else if(env.phase==="Dawn"||env.phase==="Dusk")bg="rgba(255,140,70,.10)";
  shade.style.backgroundColor=bg;shade.className=w;
 }
}
function castShadow(root){if(!root||!root.getChildMeshes)return;for(const m of root.getChildMeshes())if(m.isVisible)shadows.addShadowCaster(m,false);}
function grainTexture(name,flecks,seed){
 const tex=new B.DynamicTexture(name,{width:128,height:128},scene,true),c=tex.getContext();
 c.fillStyle="#ffffff";c.fillRect(0,0,128,128);
 let s=seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 for(let i=0;i<300;i++){c.fillStyle=flecks[i%flecks.length];c.globalAlpha=.22+rnd()*.32;const r=.8+rnd()*2.3;c.beginPath();c.arc(rnd()*128,rnd()*128,r,0,6.283);c.fill();}
 c.globalAlpha=1;tex.update(true);tex.wrapU=B.Texture.WRAP_ADDRESSMODE;tex.wrapV=B.Texture.WRAP_ADDRESSMODE;return tex;
}
const mat=(name,hex,opt={})=>{
 const m=new B.StandardMaterial(name,scene);m.diffuseColor=B.Color3.FromHexString(hex);
 m.specularColor=B.Color3.FromHexString(opt.spec||"#1a1a1a");m.specularPower=opt.power||32;
 if(opt.emissive)m.emissiveColor=B.Color3.FromHexString(opt.emissive);
 if(opt.alpha!==undefined)m.alpha=opt.alpha;
 if(opt.tex){m.diffuseTexture=opt.tex;const t=opt.tile||1;opt.tex.uScale=t;opt.tex.vScale=t;}
 return m;
};
const goldGravel=mat("gold bearing gravel","#c49c4b",{tex:grainTexture("gravel grain",["#7a5a22","#ffe08a","#b38b3d","#e8c579"],41),tile:2,spec:"#4a3a1a",power:40});
const cargoMaterial=c=>(c.gravel||0)>Math.max(c.dirt,c.ore)?goldGravel:c.ore>c.dirt?iron:earth;
const earth=mat("earth","#9a7954",{tex:grainTexture("dirt grain",["#5f4630","#c9a878","#7a5a3a","#e0c9a4"],11),tile:2}),
 soil=mat("soil","#a98a63",{tex:grainTexture("soil grain",["#6b5136","#d6bd97","#8a6a45"],23),tile:2}),
 iron=mat("iron","#ad5032",{tex:grainTexture("iron grain",["#5e2412","#e07a4d","#9b3d20","#ffc08a"],37),tile:2,spec:"#3a241c",power:20}),
 stone=mat("stone","#7c7468",{tex:grainTexture("stone grain",["#4e4a44","#a39a8c","#8b8377"],53),tile:2}),
 grass=mat("grass","#7d8f5c",{tex:grainTexture("grass grain",["#4f5f36","#a3b274","#8f9d63"],61),tile:2}),
 road=mat("road","#b9a98c",{tex:grainTexture("road grain",["#8f8168","#d8c9ab","#a69677"],71),tile:3}),
 gold=mat("equipment","#e9a92e",{spec:"#6e5a22",power:48}),
 dark=mat("rubber","#222d36",{spec:"#0c0f12",power:8}),
 steel=mat("steel","#5b6a73",{spec:"#9aa8b0",power:64}),
 glass=mat("glass","#9fc9d6",{spec:"#ffffff",power:96,alpha:.55}),
 blue=mat("sell","#087bff"),
 white=mat("mark","#ebdfb9"),
 lamp=mat("headlamp","#fff6cf",{emissive:"#fff0a8"}),
 red=mat("tail light","#e2483a",{emissive:"#6e150d"}),
 beacon=mat("beacon","#ff9a1f",{emissive:"#ff7a00"}),
 rockMat=mat("rock","#6f665a",{tex:grainTexture("rock grain",["#4d4840","#948b7e","#5e584f"],83),tile:2,spec:"#2a2824",power:18}),
 crownMat=mat("tree crown","#4c6642",{tex:grainTexture("crown grain",["#2c4026","#6f8c61","#405a38"],97),tile:1,spec:"#151f12",power:10}),
 trunkMat=mat("tree trunk","#6a5137",{spec:"#241a10",power:12});
function box(name,w,h,d,x,y,z,m,parent=null){const a=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);a.parent=parent;a.position=V(x,y,z);a.material=m;return a}
function cyl(name,d,h,x,y,z,m,parent=null){const a=B.MeshBuilder.CreateCylinder(name,{diameter:d,height:h,tessellation:16},scene);a.parent=parent;a.position=V(x,y,z);a.material=m;return a}


// Decorative particles never alter cargo, physics or saves. Fixed mobile-friendly instance pool.
materialFx=(()=>{
 const kinds=["dirt","ore","gravel"],materials=[earth,iron,goldGravel],pools=[],carry={},capacity=28;
 let seed=8147;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<3;i++){
  const source=B.MeshBuilder.CreateBox("material grain "+kinds[i],{size:1},scene);
  source.material=materials[i];source.isVisible=false;source.isPickable=false;
  const pool=[];
  for(let j=0;j<capacity;j++){
   const mesh=source.createInstance("grain "+i+"-"+j);mesh.isVisible=false;mesh.isPickable=false;
   pool.push({mesh,life:0,vx:0,vy:0,vz:0,floor:0});
  }
  pools.push(pool);
 }
 function emit(kind,cargo,p,yaw,floor){
  const spread=kind==="truck"?.9:kind==="loaderDump"?.72:.38;
  const speed=kind==="truck"?.85:kind==="scoop"?.8:.28;
  for(let i=0;i<3;i++){
   const key=kind+i;carry[key]=(carry[key]||0)+(cargo[kinds[i]]||0)*22;
   let count=Math.min(20,Math.floor(carry[key]));carry[key]-=count;
   while(count-->0){
    const q=pools[i].find(q=>q.life<=0);if(!q)break;
    const m=q.mesh,side=(rand()-.5)*spread,forward=(rand()-.5)*.22;
    m.position.copyFromFloats(p.x+Math.cos(yaw)*side+Math.sin(yaw)*forward,p.y+(rand()-.5)*.1,p.z-Math.sin(yaw)*side+Math.cos(yaw)*forward);
    const size=(kind==="truck"?.075:.055)+rand()*.09;m.scaling.copyFromFloats(size,size*(.65+rand()*.65),size*(.8+rand()*.5));
    m.rotation.copyFromFloats(rand()*6,rand()*6,rand()*6);m.isVisible=true;
    q.vx=Math.sin(yaw)*speed+(rand()-.5)*.55;q.vz=Math.cos(yaw)*speed+(rand()-.5)*.55;q.vy=kind==="scoop"?.65+rand()*1.25:-.15-rand()*.55;
    q.floor=Math.min(floor,p.y-.025);q.life=1.7;
   }
  }
 }
 function update(dt){
  for(const pool of pools)for(const q of pool)if(q.life>0){
   const m=q.mesh;q.life-=dt;q.vy-=9.81*dt;
   m.position.x+=q.vx*dt;m.position.y+=q.vy*dt;m.position.z+=q.vz*dt;
   m.rotation.x+=dt*3;m.rotation.z+=dt*2;
   if(q.life<=0||(q.vy<0&&m.position.y<=q.floor)){q.life=0;m.isVisible=false;}
  }
 }
 return {emit,update};
})();
blue.emissiveColor=B.Color3.FromHexString("#1557b8");
box("hopper approach",5,.09,5,-19,.14,11,blue);
for(const z of [-2.2,2.2])box("hopper white boundary",4.8,.025,.09,-19,.20,11+z,white);
const hopperX=-23.25,hopperZ=11;
box("receiving opening",3.3,.06,4.3,hopperX,.09,hopperZ,dark);
for(const z of [-2.3,2.3]){box("hopper retaining wall",3.8,.65,.22,hopperX,.34,hopperZ+z,steel);box("yellow edge",3.8,.08,.25,hopperX,.71,hopperZ+z,gold)}
box("rear hopper wall",.25,.75,4.6,hopperX-1.85,.39,hopperZ,steel);
for(let z=-1.8;z<=1.8;z+=.45)box("grizzly bar",2.9,.09,.065,hopperX,.14,hopperZ+z,steel);
for(const z of [-1.6,1.6])box("wheel stop",.25,.12,.6,-21.95,.1,11+z,gold);
const conveyor=box("feed conveyor",5.3,.32,1.15,-27,.95,11,steel);conveyor.rotation.z=-.35;
const belt=box("rubber conveyor belt",5.1,.07,.94,-27,1.15,11,dark);belt.rotation.z=-.35;
for(const x of [-25.6,-28.4])for(const z of [-.47,.47])box("conveyor support",.18,1.4,.18,x,.7,11+z,steel);
const stock=box("receiving stockpile",3.3,.2,3,-29,.12,11,earth);
const hopperSign=box("receiving sign",.15,1.1,3.3,-25.4,1.85,13.8,steel);
const signTex=new B.DynamicTexture("hopper sign",{width:512,height:256},scene,false);
signTex.drawText("RECEIVING",null,100,"bold 56px Arial","#ffe0a0","#26343c",true);signTex.drawText("BACK IN  •  TIP",null,190,"bold 38px Arial","#ffffff",null,true);
const signMat=new B.StandardMaterial("receiving label",scene);signMat.diffuseTexture=signTex;signMat.emissiveColor=new B.Color3(.45,.45,.45);
const sign=B.MeshBuilder.CreatePlane("hopper instructions",{width:3.1,height:1.2,sideOrientation:B.Mesh.DOUBLESIDE},scene);sign.position=V(-25.3,1.85,13.8);sign.rotation.y=Math.PI/2;sign.material=signMat;

for(let i=0;i<7;i++)box("road mark",1.4,.025,.15,-5-i*4,.09,11,white);
// Claim ends before x=24. Mark the separate east-side spoil collection area.
for(const z of [-13.1,13.1])box("stockpile end marker",4,.035,.13,26,.03,z,gold);
for(const x of [24.1,28])for(let z=-13;z<=13;z+=2)box("stockpile side marker",.13,.035,.65,x,.03,z,gold);
// Surveyed claim corners are markers, not physical barriers. Place signs at the actual parcel edges.
const claimSpecs=Object.keys(CLAIM_NAMES).filter(k=>k!=="original").map(key=>({key,label:CLAIM_NAMES[key].toUpperCase(),...claimBounds(state,key),color:goldSite(key)?"#ffd05a":key.includes("Reserve")?"#a9c7e8":key==="southClaim"?"#ff8a5c":"#9fd07a"}));
const claimMarkers=claimSpecs.map(spec=>{
 const root=new B.TransformNode(spec.label+" survey",scene),paint=mat(spec.label+" stake paint",spec.color);
 paint.emissiveColor=B.Color3.FromHexString(spec.color).scale(.24);
 const stake=(x,z)=>{const y=Terrain.sample(state,x,z,true);
  box(spec.label+" survey stake",.16,1.45,.16,x,y+.725,z,paint,root).isPickable=false;
  box("reflective stake cap",.24,.22,.24,x,y+1.44,z,white,root).isPickable=false;
 };
 for(const x of [spec.x0,spec.x1])for(let z=spec.z0;z<=spec.z1;z+=3)stake(x,z);
 for(const z of [spec.z0,spec.z1])for(let x=spec.x0+3;x<spec.x1;x+=3)stake(x,z);
 const x=(spec.x0+spec.x1)/2,z=spec.z1<=0?spec.z0:spec.z1,y=Terrain.sample(state,x,z,true);
 const tex=new B.DynamicTexture(spec.label+" notice",{width:1024,height:256},scene,false);
 tex.drawText(spec.label,null,105,"bold 72px Arial",spec.color,"#172a30",true);
 tex.drawText("OWNED • MINING CLAIM",null,203,"bold 45px Arial","#ffffff",null,true);
 const m=new B.StandardMaterial(spec.label+" sign",scene);m.diffuseTexture=tex;m.emissiveColor=new B.Color3(.7,.7,.7);m.backFaceCulling=false;
 const notice=B.MeshBuilder.CreatePlane(spec.label+" board",{width:5.8,height:1.45,sideOrientation:B.Mesh.DOUBLESIDE},scene);
 notice.parent=root;notice.position=V(x,y+2.7,z);notice.material=m;notice.billboardMode=B.Mesh.BILLBOARDMODE_ALL;notice.isPickable=false;
 root.setEnabled(!!state[spec.key]);return {root,key:spec.key};
});
const rampMarker=new B.TransformNode("Pit access survey",scene);
for(const z of [-4.6,4.6]){box("ramp boundary post",.2,1.4,.2,2.5,.7,z,gold,rampMarker);box("ramp reflective cap",.26,.2,.26,2.5,1.4,z,white,rampMarker);}
const rampTex=new B.DynamicTexture("pit access sign",{width:512,height:128},scene,false);
rampTex.drawText("PIT ACCESS",null,88,"bold 65px Arial","#ffdb84","#26343c",true);
const rampSignMat=new B.StandardMaterial("pit access label",scene);rampSignMat.diffuseTexture=rampTex;rampSignMat.emissiveColor=new B.Color3(.5,.5,.5);
const rampSign=B.MeshBuilder.CreatePlane("Pit Access",{width:3.5,height:.875,sideOrientation:B.Mesh.DOUBLESIDE},scene);
rampSign.parent=rampMarker;rampSign.position=V(2.5,2.1,-4.8);rampSign.billboardMode=B.Mesh.BILLBOARDMODE_ALL;rampSign.material=rampSignMat;rampSign.isPickable=false;
rampMarker.setEnabled(!!state.pitRamp?.complete);
// Reuse the access sign material; each new claim gets a visible entrance marker.
const claimAccessMarkers=Object.keys(CLAIM_NAMES).filter(k=>k!=="original").map(key=>{
 const root=new B.TransformNode(CLAIM_NAMES[key]+" access",scene);
 box("access post",.2,1.4,.2,0,.7,0,gold,root).isPickable=false;
 const sign=B.MeshBuilder.CreatePlane("Claim access",{width:3.5,height:.875,sideOrientation:B.Mesh.DOUBLESIDE},scene);
 sign.parent=root;sign.position=V(0,1.9,0);sign.billboardMode=B.Mesh.BILLBOARDMODE_ALL;sign.material=rampSignMat;sign.isPickable=false;root.setEnabled(false);
 return {key,root};
});
const exitMarker=new B.TransformNode("Pit exit survey",scene);
for(const z of [-4.6,4.6]){box("exit boundary post",.2,1.4,.2,29.5,.7,z,gold,exitMarker);box("exit reflective cap",.26,.2,.26,29.5,1.4,z,white,exitMarker);}
const exitTex=new B.DynamicTexture("pit exit sign",{width:512,height:128},scene,false);
exitTex.drawText("PIT EXIT",null,88,"bold 68px Arial","#ffdb84","#26343c",true);
const exitSignMat=new B.StandardMaterial("pit exit label",scene);exitSignMat.diffuseTexture=exitTex;exitSignMat.emissiveColor=new B.Color3(.5,.5,.5);
const exitSign=B.MeshBuilder.CreatePlane("Pit Exit",{width:3.5,height:.875,sideOrientation:B.Mesh.DOUBLESIDE},scene);
exitSign.parent=exitMarker;exitSign.position=V(29.5,2.1,-4.8);exitSign.billboardMode=B.Mesh.BILLBOARDMODE_ALL;exitSign.material=exitSignMat;exitSign.isPickable=false;
exitMarker.setEnabled(!!state.pitRamp?.exit);
const conveyorUpgradeRoot=new B.TransformNode("High capacity conveyor",scene);
for(const z of [-.66,.66])box("reinforced conveyor rail",5.3,.24,.12,-27,1.12,11+z,steel,conveyorUpgradeRoot).rotation.z=-.35;
box("conveyor motor",.95,.65,.75,-25.2,.65,12.1,gold,conveyorUpgradeRoot);
const washRoot=new B.TransformNode("Ore washing plant",scene);
box("wash plant base",7,.35,4.6,-33.4,.19,11,steel,washRoot);
box("screening deck",4.8,.46,2.7,-33,2.05,11,steel,washRoot).rotation.z=.14;
for(const x of [-35.1,-31.1])for(const z of [9.8,12.2])box("plant support",.24,1.75,.24,x,1.05,z,steel,washRoot);
const drum=cyl("rotary wash drum",2.3,3.5,-34,3.25,11,dark,washRoot);drum.rotation.z=Math.PI/2;
for(const x of [-35.6,-32.4]){const collar=cyl("drum collar",2.48,.19,x,3.25,11,steel,washRoot);collar.rotation.z=Math.PI/2;}
cyl("water tank",1.9,2.7,-36,1.55,14,blue,washRoot);
box("wash discharge belt",3.5,.25,1.1,-36,1.08,11,steel,washRoot).rotation.z=-.3;
const goldPlantRoot=new B.TransformNode("Gold recovery circuit",scene),goldSluiceRoot=new B.TransformNode("Secondary sluice",scene);
box("gold plant foundation",6,.25,3.2,-34.2,.15,16.4,steel,goldPlantRoot);
const trommel=cyl("gravel trommel",1.7,2.8,-35,2,16.4,dark,goldPlantRoot);trommel.rotation.z=Math.PI/2;
for(const x of [-36,-33.8])box("trommel support",.25,1.4,1.5,x,.9,16.4,steel,goldPlantRoot);
box("sluice channel",3.7,.24,1.4,-32.3,.88,16.4,goldGravel,goldPlantRoot).rotation.z=-.13;
for(let x=-33.8;x<=-30.8;x+=.4)box("sluice riffle",.08,.13,1.3,x,.99-(x+32.3)*.13,16.4,steel,goldPlantRoot);
box("secondary recovery deck",3,.3,1,-34,.55,17.5,goldGravel,goldSluiceRoot);
// Decorative scenery sits on the quarry edges. Instances keep the draw cost low.
let propSeed=20261219;const propRand=()=>{propSeed=(Math.imul(propSeed,1664525)+1013904223)>>>0;return propSeed/4294967296;};
const usedSpots=[];
function spotFree(x,z){
 const k=Landscape.id(x,z);if(k<0||Landscape.road[k])return false;
 if(x>0&&x<47&&Math.abs(z)<35)return false;
 if(x>-40&&x<-12&&z>5&&z<20)return false;
 if(x>-40&&x<-4&&z>-25&&z<2)return false;
 if(x>=-14&&x<=-1&&z>5&&z<19)return false;
 for(const p of usedSpots)if(Math.hypot(p[0]-x,p[1]-z)<2.4)return false;
 usedSpots.push([x,z]);return true;
}
function findSpot(maxX,maxZ){for(let i=0;i<90;i++){const x=(propRand()*2-1)*maxX,z=(propRand()*2-1)*maxZ;if(spotFree(x,z))return {x,z};}return null;}
function placeProps(source,count,maxX,maxZ,minS,maxS,sink){
 let placed=0;
 for(let i=0;i<count;i++){
  const p=findSpot(maxX,maxZ);if(!p)continue;
  const y=Terrain.sample(state,p.x,p.z,true),s=minS+propRand()*(maxS-minS);
  const m=placed===0?source:source.createInstance(source.name+" "+placed);
  if(placed===0)source.setEnabled(true);else m.isPickable=false;
  m.position.set(p.x,y-sink*s,p.z);m.scaling.set(s*(.8+propRand()*.5),s*(.75+propRand()*.5),s*(.8+propRand()*.5));m.rotation.y=propRand()*6.283;placed++;
 }
 return placed;
}
const rockSource=B.MeshBuilder.CreateIcoSphere("rock",{radius:1,subdivisions:1},scene);rockSource.convertToFlatShadedMesh();rockSource.material=rockMat;rockSource.isPickable=false;rockSource.setEnabled(false);
placeProps(rockSource,70,56,35,.22,.95,.28);
const bushSource=B.MeshBuilder.CreateSphere("bush",{diameter:1,segments:5},scene);bushSource.material=crownMat;bushSource.isPickable=false;bushSource.setEnabled(false);
placeProps(bushSource,80,56,35,.4,1.15,.2);
const trunkSource=B.MeshBuilder.CreateCylinder("tree trunk",{diameterTop:.22,diameterBottom:.36,height:1.9,tessellation:7},scene);trunkSource.material=trunkMat;trunkSource.isPickable=false;trunkSource.setEnabled(false);
const crownSource=B.MeshBuilder.CreateCylinder("tree crown",{diameterTop:.05,diameterBottom:2.3,height:3.3,tessellation:8},scene);crownSource.material=crownMat;crownSource.isPickable=false;crownSource.setEnabled(false);
{
 const treeSpots=[];let placed=0;
 for(let i=0;i<34;i++){
  let p=null;
  for(let k=0;k<120;k++){const x=(propRand()*2-1)*58,z=(propRand()*2-1)*36;if(!(x>=57||x<=-41||Math.abs(z)>=34))continue;const id=Landscape.id(x,z);if(id<0||Landscape.road[id])continue;let ok=true;for(const q of treeSpots)if(Math.hypot(q.x-x,q.z-z)<3.2)ok=false;if(ok){p={x,z};break;}}
  if(!p)continue;treeSpots.push(p);
  const y=Terrain.sample(state,p.x,p.z,true),h=1.6+propRand()*1.3,w=.8+propRand()*.5;
  const t=placed===0?trunkSource:trunkSource.createInstance("tree trunk "+placed),c=placed===0?crownSource:crownSource.createInstance("tree crown "+placed);
  if(placed===0){trunkSource.setEnabled(true);crownSource.setEnabled(true);}else{t.isPickable=false;c.isPickable=false;}
  t.position.set(p.x,y+h/2-.1,p.z);t.scaling.set(w,h/1.9,w);t.rotation.y=propRand()*6.283;
  c.position.set(p.x,y+h+1.15*w,p.z);c.scaling.set(w,w,w);c.rotation.y=propRand()*6.283;
  shadows.addShadowCaster(t,false);shadows.addShadowCaster(c,false);placed++;
 }
}
const refreshTerrain=Terrain.render(B,scene,state);


// One shadow-free cone per vehicle. Only the terrain needs the extra light slots.
const workLights=[],litGround=scene.getMeshByName("terrain");
let workLightLevel=0;
litGround.material.maxSimultaneousLights=2+MAX_HAULERS+3+2+MAX_EXTRA_CREWS;
function workLight(parent,y,z){
 const light=new B.SpotLight("work beam",V(0,y,z),V(0,-.4,1).normalize(),1.12,2,scene);
 light.parent=parent;
 light.includedOnlyMeshes=[litGround];
 light.diffuse=new B.Color3(1,.94,.76);
 light.range=13;
 light.intensity=3*workLightLevel;light.setEnabled(workLightLevel>0);
 workLights.push(light);
}
// Short, warm pools around the equipment leave the road dark.
function yardLamp(x,z,dx,dz){
 const fixtures=scene.meshes.filter(m=>m===litGround||Math.hypot(m.position.x-x,m.position.z-z)<7);
 box("yard mast",.12,5,.12,x,2.5,z,steel);
 box("yard hood",.75,.2,.48,x,5,z,dark);
 box("yard bulb",.72,.32,.44,x,4.76,z,lamp);
 const light=new B.SpotLight("yard pool",V(x,4.8,z),V(dx,-4.8,dz).normalize(),1.18,2,scene);
 light.includedOnlyMeshes=fixtures;
 light.diffuse=new B.Color3(1,.76,.46);
 light.range=11;
 light.metadata={nightPower:4.5};
 light.setEnabled(false);
 workLights.push(light);
}
for(const z of [-9.6,-4.4])box("topsoil yard edge",5.2,.06,.12,-34,.04,z,gold);
for(const x of [-36.6,-31.4])box("topsoil yard edge",.12,.06,5.2,x,.04,-7,gold);
yardLamp(-24.8,8.7,2,2);
yardLamp(-34.8,13.1,1.5,1.1);
function excavatorBody(name){
const exRoot=new B.TransformNode(name,scene);
for(const x of [-.93,.93]){box("track",.6,.64,2.9,x,.38,0,dark,exRoot);for(let z=-1;z<=1;z+=.5)box("track tread",.62,.12,.13,x,.73,z,steel,exRoot)}
box("underbody",1.6,.45,2.5,0,.72,0,steel,exRoot);
const upper=new B.TransformNode("turret",scene);upper.parent=exRoot;upper.position.y=.99;
box("engine",1.8,1,1.65,0,.55,-.35,gold,upper);box("counterweight",1.9,.85,.7,0,.45,-1.15,gold,upper);box("cab",.78,1.35,1.2,-.54,.94,.49,dark,upper);box("windshield",.72,.86,.035,-.54,1.12,1.10,glass,upper);
box("cab roof",.88,.12,1.32,-.54,1.68,.49,gold,upper);box("cab side glass",.035,.62,.72,-.94,1.1,.5,glass,upper);
box("exhaust stack",.14,.62,.14,.62,1.36,-.86,steel,upper);box("beacon",.16,.2,.16,-.54,1.86,.32,beacon,upper);
workLight(upper,1.1,.6);
for(const x of [-.5,.5])box("boom lamp",.18,.14,.1,x,.95,.52,lamp,upper);
return {exRoot,upper};
}
const {exRoot,upper}=excavatorBody("Excavator 01");
const dozerRoot=new B.TransformNode("Bulldozer 01",scene);
 for(const x of [-1.15,1.15]){box("dozer track",.72,.75,3.6,x,.43,0,dark,dozerRoot);for(let z=-1.55;z<=1.56;z+=.35)box("dozer tread",.75,.10,.17,x,.81,z,steel,dozerRoot);for(const z of [-1.2,1.2]){const w=cyl("dozer sprocket",.64,.75,x,.45,z,steel,dozerRoot);w.rotation.z=Math.PI/2}}
 box("dozer frame",2.15,.55,3.2,0,.77,0,steel,dozerRoot);box("dozer hood",1.75,1.05,1.9,0,1.4,.58,gold,dozerRoot);box("dozer cab",1.55,1.42,1.18,0,1.91,-.92,gold,dozerRoot);box("dozer windshield",1.31,.89,.04,0,2.04,-.30,glass,dozerRoot);for(const x of [-.79,.79])box("dozer side window",.04,.85,.84,x,2.04,-.93,glass,dozerRoot);box("dozer roof",1.7,.15,1.34,0,2.68,-.92,dark,dozerRoot);box("dozer exhaust",.13,.88,.13,.58,2.29,.65,steel,dozerRoot);box("dozer beacon",.16,.22,.16,0,2.89,-.92,beacon,dozerRoot);for(const x of [-.5,.5])box("dozer headlamp",.22,.17,.06,x,1.62,1.55,lamp,dozerRoot);
 const bladeRoot=new B.TransformNode("blade linkage",scene);bladeRoot.parent=dozerRoot;box("moldboard",3.55,1.02,.24,0,.56,2.45,gold,bladeRoot);box("cutting edge",3.6,.18,.29,0,.08,2.5,steel,bladeRoot);for(const x of [-1.73,1.73])box("blade end plate",.15,1.0,.48,x,.55,2.38,gold,bladeRoot);
 const bladeArms=[-1.15,1.15].map(x=>({x,m:box("blade push arm",.16,1,.16,0,0,0,steel,dozerRoot)}));
 const ripperRoot=new B.TransformNode("ripper linkage",scene);ripperRoot.parent=dozerRoot;box("ripper crossbar",2.5,.28,.28,0,.76,-2.05,steel,ripperRoot);for(const x of [-.85,0,.85]){const shank=box("ripper shank",.19,1.08,.23,x,.2,-2.15,steel,ripperRoot);shank.rotation.x=-.24;box("ripper tooth",.19,.15,.43,x,-.28,-1.95,steel,ripperRoot)}
 const ripperArms=[-.8,.8].map(x=>({x,m:box("ripper lift arm",.16,1,.16,0,0,0,steel,dozerRoot)}));
 function updateDozerModel(){const d=state.dozer;dozerRoot.setEnabled(!!d);if(!d)return;dozerRoot.position=V(d.x,ground(d.x,d.z),d.z);dozerRoot.rotation.y=d.yaw;const floor=Terrain.sample(state,d.x+2.55*Math.sin(d.yaw),d.z+2.55*Math.cos(d.yaw),true);
 bladeRoot.position.y=Math.max(d.blade,floor-dozerRoot.position.y);ripperRoot.position.y=.35-d.ripper;for(const a of bladeArms)beam(a.m,V(a.x,.82,.65),V(a.x,.35+bladeRoot.position.y,2.38));for(const a of ripperArms)beam(a.m,V(a.x,.87,-1.35),V(a.x,1.11-d.ripper,-2.05))}
 const fleetPaint=[gold,mat("hauler 02 paint","#d37f32"),mat("hauler 03 paint","#7c9d65")],minePaint=mat("mining truck paint","#dbad4f"),fleetModels=new Map();
const loaderRoot=new B.TransformNode("Wheel loader",scene);
workLight(dozerRoot,1.65,1.6);
workLight(loaderRoot,1.3,1.9);
 box("loader chassis",2.5,.7,3.7,0,.95,0,gold,loaderRoot);
 box("loader counterweight",2.35,1.1,1.4,0,1.35,-1.05,gold,loaderRoot);
 box("loader cab",1.45,1.3,1.3,0,2.05,-.05,gold,loaderRoot);
 box("loader windshield",1.18,.72,.05,0,2.2,.62,glass,loaderRoot);
 for(const x of [-.74,.74])box("loader side window",.05,.7,.82,x,2.2,-.05,glass,loaderRoot);
 box("loader cab roof",1.65,.16,1.5,0,2.8,-.05,gold,loaderRoot);
 box("loader beacon",.16,.2,.16,.3,2.98,-.05,beacon,loaderRoot);
 for(const x of [-.95,.95])box("loader headlamp",.2,.15,.06,x,1.25,1.83,lamp,loaderRoot);
 box("loader exhaust",.13,.62,.13,.52,2.25,-1.2,steel,loaderRoot);
 for(const x of [-1.27,1.27])for(const z of [-1.25,1.25]){
  const w=cyl("loader tire",1.42,.52,x,.71,z,dark,loaderRoot);w.rotation.z=Math.PI/2;
  const h=cyl("loader hub",.65,.55,x,.71,z,steel,loaderRoot);h.rotation.z=Math.PI/2;
 }
 const loaderArms=new B.TransformNode("Loader lift linkage",scene);loaderArms.parent=loaderRoot;loaderArms.position=V(0,1.5,.65);
 for(const x of [-.7,.7])box("loader lift arm",.2,.25,2.35,x,0,1.175,gold,loaderArms);
 const loaderBucket=new B.TransformNode("Loader bucket hinge",scene);loaderBucket.parent=loaderArms;loaderBucket.position=V(0,0,2.35);
 box("loader bucket floor",2.65,.13,1.12,0,-.12,.44,steel,loaderBucket);
 box("loader bucket back",2.65,.7,.15,0,.22,-.07,steel,loaderBucket);
 for(const x of [-1.25,1.25])box("loader bucket side",.13,.65,1.05,x,.18,.43,steel,loaderBucket);
 const loaderOre=box("loader bucket payload",2.35,.35,.85,0,.11,.43,earth,loaderBucket);
 function addWorldShadows(){
  for(const m of scene.meshes){
   if(!m.isVisible||!m.material)continue;
   if(m.name==="terrain"||m.name==="distant ridges"||m.name==="sky dome"||m.name==="target")continue;
   if(m.name.startsWith("grain ")||m.name.startsWith("material grain"))continue;
   if(m.material===glass||m.material===blue||m.material===red||m.material===lamp)continue;
   if(m.material.diffuseTexture)continue;
   shadows.addShadowCaster(m,false);
  }
 }
 addWorldShadows();
 function loaderPose(o){
  const reach=.65+2.35*Math.cos(o.lift)+.8*Math.cos(o.curl);
  return {x:o.x+Math.sin(o.yaw)*reach,z:o.z+Math.cos(o.yaw)*reach,y:ground(o.x,o.z)+1.5+2.35*Math.sin(o.lift)+.8*Math.sin(o.curl)-.12};
 }
 function updateLoader(){
  const o=state.loader;loaderRoot.setEnabled(!!o);if(!o)return;
  loaderRoot.position=V(o.x,ground(o.x,o.z),o.z);loaderRoot.rotation.y=o.yaw;
  loaderArms.rotation.x=-o.lift;loaderBucket.rotation.x=o.lift-o.curl;
  loaderOre.isVisible=mass(o.cargo)>.001;loaderOre.scaling.y=Math.max(.03,mass(o.cargo)/loaderCapacity(state));loaderOre.material=cargoMaterial(o.cargo);
 }
 function operateLoader(o,dt,speed){
  const gain=state.sensitivity/100;
  const lift=clamp(axis("r","f")+(touchMode.matches?-touch.right.y:0),-1,1);
  const curl=clamp(axis("j","k")+(touchMode.matches?-touch.right.x:0),-1,1);
  o.lift=clamp(o.lift+lift*dt*.82*gain,-.55,1.05);
  o.curl=clamp(o.curl+curl*dt*.95*gain,-.9,.85);
  if(lift||curl)dirty=true;
  const p=loaderPose(o),floor=ground(p.x,p.z);
  if(o.lift<.03&&o.curl>-.15&&o.curl<.65&&p.y<=floor+.38&&(speed>.1||curl>.1)){
   const got=Terrain.scoopLoose(state,p,1.15,Math.min(Math.max(0,loaderCapacity(state)-mass(o.cargo)),dt*2.4),undefined,true);
   Terrain.add(o.cargo,got);if(mass(got)>0){emitMaterial("scoop",got,{...p,y:Math.max(p.y,floor+.08)},o.yaw+Math.PI,floor);dirty=true;}
  }
  if(o.curl<-.35&&mass(o.cargo)>0){
   const n=Math.min(mass(o.cargo),dt*3.5);
   const target=(state.buyer?.phase==="load"&&topsoilOnly(o.cargo)?[state.buyer,...allHaulers(state)]:allHaulers(state)).find(v=>(v.truck.tip||0)<.12&&aboveBed(p,v.truck,ground(v.truck.x,v.truck.z)));
   const amount=target?Math.min(n,Math.max(0,(target===state.buyer?16:haulerCapacity(state,target.truck))-mass(target.load))):n;
   if(amount>0){
    const cargo=Terrain.take(o.cargo,amount);
    if(target)Terrain.add(target.load,cargo);
    else Terrain.deposit(state,p,cargo.dirt,cargo.ore,cargo.gravel);
    emitMaterial("loaderDump",cargo,p,o.yaw,target?ground(target.truck.x,target.truck.z)+1.45:ground(p.x,p.z));dirty=true;
   }
  }
 }
 function createHaulerModel(id,mining=false){
 const truckRoot=new B.TransformNode(haulerName(id),scene),paint=mining?minePaint:fleetPaint[(id-1)%fleetPaint.length];
 if(mining){
  box("reinforced quarry frame",2.55,.54,4.8,0,.91,0,steel,truckRoot);
  box("engine hood",1.22,1.26,1.65,.57,1.77,1.48,paint,truckRoot);
  box("front radiator",1.13,.77,.08,.57,1.82,2.32,dark,truckRoot);
  box("offset quarry cab",1.1,1.65,1.45,-.67,2.03,1.49,paint,truckRoot);
  box("quarry windscreen",.94,.72,.05,-.67,2.35,2.23,glass,truckRoot);
  box("cab roof",1.25,.14,1.57,-.67,2.92,1.49,steel,truckRoot);
  box("rock guard",2.55,.16,.25,0,1.14,2.29,steel,truckRoot);
  box("access steps",.42,.13,.8,-1.12,.62,1.35,steel,truckRoot);
  for(const x of [.2,.95])box("quarry headlamp",.26,.2,.08,x,1.38,2.42,lamp,truckRoot);
  for(const x of [-.9,.9])box("quarry tail light",.24,.15,.06,x,1.02,-2.45,red,truckRoot);
  box("quarry beacon",.16,.2,.16,-.67,3.1,1.49,beacon,truckRoot);box("quarry exhaust",.14,.9,.14,-1.02,2.5,.6,steel,truckRoot);
  for(const x of [-1.13,1.13])for(const z of [-1.65,-.5,1.56]){
   const w=cyl("heavy quarry tire",1.29,.54,x,.68,z,dark,truckRoot);w.rotation.z=Math.PI/2;
   const hub=cyl("reinforced hub",.56,.57,x,.68,z,steel,truckRoot);hub.rotation.z=Math.PI/2;
  }
 }else{
  box("truck frame",2.4,.48,4.8,0,.85,0,steel,truckRoot);box("truck cab",2.2,1.7,1.45,0,1.72,1.55,paint,truckRoot);box("truck glass",1.88,.76,.04,0,2.09,2.29,glass,truckRoot);
  box("truck roof",1.96,.14,1.22,0,2.63,1.47,paint,truckRoot);box("front bumper",2.3,.26,.22,0,.7,2.42,steel,truckRoot);
  for(const x of [-.75,.75]){box("truck headlamp",.3,.2,.08,x,1.24,2.52,lamp,truckRoot);box("truck tail light",.22,.14,.06,x,.82,-2.39,red,truckRoot);box("rear mudguard",.5,.12,1.5,x>0?1.2:-1.2,1.24,-1.55,dark,truckRoot);}
  box("truck exhaust",.12,.85,.12,-.82,2.16,.7,steel,truckRoot);box("truck beacon",.15,.18,.15,0,2.79,1.45,beacon,truckRoot);
  for(const x of [-1.15,1.15])for(const z of [-1.55,1.55]){const w=cyl("tire",1.1,.5,x,.62,z,dark,truckRoot);w.rotation.z=Math.PI/2;const hub=cyl("hub",.47,.53,x,.62,z,steel,truckRoot);hub.rotation.z=Math.PI/2}
 }
const bedRoot=new B.TransformNode("rear bed hinge",scene);bedRoot.parent=truckRoot;bedRoot.position=V(0,1.28,-2.03);
const bedWidth=mining?2.64:2.35,sideHeight=mining?.89:.75,sideY=.135+sideHeight/2;
box("bed",bedWidth,.27,2.8,0,0,1.38,paint,bedRoot);for(const x of [-bedWidth/2+.075,bedWidth/2-.075]){
 box("side",.15,sideHeight,2.8,x,sideY,1.38,paint,bedRoot);
 if(mining)for(const z of [.45,1.4,2.35])box("bed stiffener",.1,sideHeight,.12,x>0?x+.075:x-.075,sideY,z,steel,bedRoot);
}
box("headboard",bedWidth-.05,sideHeight,.13,0,sideY,2.73,paint,bedRoot);
const gate=new B.TransformNode("tailgate hinge",scene);gate.parent=bedRoot;gate.position=V(0,.135+sideHeight,.03);box("tailgate",bedWidth-.05,sideHeight,.13,0,-sideHeight/2,0,paint,gate);
const pile=box("cargo",mining?2.25:1.99,mining?.75:.6,2.5,0,.25,1.38,earth,bedRoot);
const hoist=box("hydraulic hoist",.22,1,.22,0,0,0,steel,truckRoot);

 workLight(truckRoot,1.35,2.55);
 return {truckRoot,bedRoot,gate,pile,hoist};
}
function updateHaulerModel(v){
 let model=fleetModels.get(v.id);if(!model){model=createHaulerModel(v.id,v.truck.miningTruck===true);fleetModels.set(v.id,model);castShadow(model.truckRoot)}
 const {truckRoot,bedRoot,gate,pile,hoist}=model,t=v.truck,tipAngle=t.tip||0;
 truckRoot.position=V(t.x,ground(t.x,t.z),t.z);truckRoot.rotation.y=t.yaw;
 bedRoot.rotation.x=-tipAngle;gate.rotation.x=Math.max(0,Math.min(1.15,(tipAngle-.3)*2.1));
 pile.isVisible=mass(v.load)>.001;pile.scaling.y=Math.max(.04,mass(v.load)/haulerCapacity(state,v.truck));pile.position.y=.135+.3*pile.scaling.y;pile.position.z=1.38-Math.min(.75,tipAngle*.6);pile.material=cargoMaterial(v.load);
 const pinA=V(0,.83,-.15),pinB=V(0,1.28+Math.sin(tipAngle)*1.65,-2.03+Math.cos(tipAngle)*1.65);beam(hoist,pinA,pinB);

}
let flowTime=0,flowActive=false;
 const fleetRoutes=new Map();

const boom=box("boom",.38,1,.46,0,0,0,gold),stick=box("stick",.27,1,.34,0,0,0,gold),ram=box("hydraulic",.12,1,.12,0,0,0,steel);
const bucketYaw=new B.TransformNode("bucket heading",scene),bucket=new B.TransformNode("bucket hinge",scene);bucket.parent=bucketYaw;
const profile=[[-.46,-.40],[.02,-.50],[.35,-.27],[.38,.25],[.06,.65],[-.46,.78]];
for(let i=0;i<profile.length-1;i++){const [y1,z1]=profile[i],[y2,z2]=profile[i+1],dy=y2-y1,dz=z2-z1;const shell=box("bucket shell",1.05,Math.hypot(dy,dz)+.08,.10,0,(y1+y2)/2,(z1+z2)/2,steel,bucket);shell.rotation.x=Math.atan2(dz,dy)}
const sideMaterial=mat("bucket side","#65727a");sideMaterial.backFaceCulling=false;
for(const x of [-.52,.52]){const side=new B.Mesh("bucket side",scene),positions=profile.flatMap(([y,z])=>[x,y,z]),indices=[];for(let i=1;i<profile.length-1;i++)indices.push(0,i,i+1);const normals=[];B.VertexData.ComputeNormals(positions,indices,normals);const vd=new B.VertexData();vd.positions=positions;vd.indices=indices;vd.normals=normals;vd.applyToMesh(side);side.material=sideMaterial;side.parent=bucket}
for(const x of [-.42,-.21,0,.21,.42]){const tooth=box("cutting tooth",.14,.12,.32,x,-.49,.79,steel,bucket);tooth.rotation.x=.25}
const pin=cyl("bucket hinge pin",.22,1.12,0,0,0,dark,bucket);pin.rotation.z=Math.PI/2;
const bucketOre=box("bucket material",.84,.45,.82,0,-.10,.13,earth,bucket);

const marker=B.MeshBuilder.CreateTorus("target",{diameter:1.6,thickness:.07,tessellation:28},scene);marker.material=white;
// Soft 3D pointer at the next goal or ramp target.
const goalBeacon=new B.TransformNode("goal pointer",scene),goalRingMat=mat("goal ring glow","#ffd36b",{emissive:"#ffb000",alpha:.95}),goalBeamMat=mat("goal beam glow","#ffd36b",{emissive:"#ffb000",alpha:.5}),goalArrowMat=mat("goal arrow glow","#ffd36b",{emissive:"#ffb000"});
const goalRing=B.MeshBuilder.CreateTorus("goal ring",{diameter:3,thickness:.16,tessellation:28},scene);goalRing.material=goalRingMat;goalRing.parent=goalBeacon;goalRing.position.y=.2;goalRing.isPickable=false;
const goalBeam=B.MeshBuilder.CreateCylinder("goal beam",{height:8,diameter:.28,tessellation:10},scene);goalBeam.material=goalBeamMat;goalBeam.parent=goalBeacon;goalBeam.position.y=4.15;goalBeam.isPickable=false;
const goalArrow=B.MeshBuilder.CreateCylinder("goal arrow",{height:1,diameterTop:.8,diameterBottom:.02,tessellation:4},scene);goalArrow.material=goalArrowMat;goalArrow.parent=goalBeacon;goalArrow.position.y=5.2;goalArrow.isPickable=false;
goalBeacon.setEnabled(false);
const sales={x:-21,z:11},approachPad={x:-17,z:11},loading={x:-3,z:4};
function ground(x,z){return Terrain.sample(state,x,z)}
function tileAt(x,z){return {h:ground(x,z)}}

const boomPin=cyl("stick hinge",.43,.58,0,0,0,steel);
boomPin.rotation.z=Math.PI/2;
const boomFoot=box("boom foot",.39,1,.48,0,0,0,gold);
function beam(m,a,b){const d=b.subtract(a);m.position=a.add(b).scale(.5);m.scaling.y=Math.max(.01,d.length());m.rotationQuaternion=m.rotationQuaternion||new B.Quaternion();B.Quaternion.FromUnitVectorsToRef(B.Axis.Y,d.normalize(),m.rotationQuaternion)}
const mapCanvas=$("minimap"),mapCtx=mapCanvas&&typeof mapCanvas.getContext==="function"?mapCanvas.getContext("2d"):null;
let mapNext=0;
function drawMinimap(){
 if(!mapCtx)return;
 const now=performance.now();if(now<mapNext)return;mapNext=now+110;
 const c=mapCtx,W=mapCanvas.width,H=mapCanvas.height,m=minimapModel(state,selected);
 c.clearRect(0,0,W,H);
 const v=MINIMAP_VIEW,pad=10,scale=Math.min((W-pad*2)/(v.x1-v.x0),(H-pad*2)/(v.z1-v.z0));
 const ox=pad+(W-pad*2-(v.x1-v.x0)*scale)/2,oz=pad+(H-pad*2-(v.z1-v.z0)*scale)/2;
 const X=x=>ox+(x-v.x0)*scale,Z=z=>oz+(z-v.z0)*scale;
 c.fillStyle="#101c24";c.fillRect(0,0,W,H);
 c.fillStyle="#26343f";c.fillRect(X(v.x0),Z(v.z0),(v.x1-v.x0)*scale,(v.z1-v.z0)*scale);
 c.strokeStyle="#5c6a70";c.lineWidth=Math.max(2,scale*.8);
 c.beginPath();c.moveTo(X(-39),Z(11));c.lineTo(X(-25),Z(11));c.stroke();
 c.beginPath();c.moveTo(X(-3),Z(4));c.lineTo(X(3),Z(0));c.stroke();
 const labelSize=Math.max(14,Math.round(W*.044)),subSize=Math.max(11,Math.round(W*.034));
 for(const cl of m.claims){
  const x=X(cl.bounds.x0),z=Z(cl.bounds.z0),w=(cl.bounds.x1-cl.bounds.x0)*scale,h=(cl.bounds.z1-cl.bounds.z0)*scale;
  c.globalAlpha=cl.owned?.78:.22;c.fillStyle=cl.restored?"#5f9a70":cl.color;c.fillRect(x,z,w,h);
  c.globalAlpha=1;c.lineWidth=cl.key===m.active?2.6:1.4;c.setLineDash(cl.restored?[2,2]:cl.owned?[]:[4,3]);c.strokeStyle=cl.restored?"#c8f5d0":cl.key===m.active?"#ffd36b":cl.owned?"#f2e6cf":"#8fa1ad";c.strokeRect(x+1,z+1,w-2,h-2);c.setLineDash([]);
  const cx=x+w/2,cy=z+h/2;c.textAlign="center";c.textBaseline="middle";
  c.fillStyle=cl.owned?"#ffffff":"#b9c6ce";
  if(cl.short.length>1){
   c.font="700 "+labelSize+"px system-ui,sans-serif";c.fillText(cl.short[0],cx,cy-6);
   c.font="600 "+subSize+"px system-ui,sans-serif";c.fillText(cl.short[1],cx,cy+8);
  }else{
   c.font="700 "+labelSize+"px system-ui,sans-serif";c.fillText(cl.short[0],cx,cy);
  }
  if(!cl.owned){
   const lx=x+w-13,ly=z+5;
   c.fillStyle="#c7d2d8";c.fillRect(lx,ly+4,8,6);
   c.strokeStyle="#c7d2d8";c.lineWidth=1.6;c.beginPath();c.arc(lx+4,ly+4,2.8,Math.PI,0);c.stroke();
  }
 }
 const hx=X(m.hopper.x),hz=Z(m.hopper.z);c.fillStyle="#39a7ff";c.fillRect(hx-6,hz-6,12,12);c.strokeStyle="#bfe2ff";c.lineWidth=1.5;c.strokeRect(hx-6,hz-6,12,12);
 if(m.goal){c.save();c.translate(X(m.goal.x),Z(m.goal.z));c.rotate(Math.PI/4);c.fillStyle="#ffd36b";c.strokeStyle="#1a2a35";c.lineWidth=2;c.fillRect(-6,-6,12,12);c.strokeRect(-6,-6,12,12);c.restore();}
 for(const o of m.machines){
  if(m.self&&o.kind===m.self.kind&&o.x===m.self.x&&o.z===m.self.z&&o.yaw===m.self.yaw)continue;
  c.fillStyle=o.kind==="truck"?"#dfe8ee":o.kind==="ex"?"#ffce75":o.kind==="dozer"?"#c9d6de":"#f0b46a";
  c.beginPath();c.arc(X(o.x),Z(o.z),4,0,6.283);c.fill();
 }
 if(m.self){
  const sx=X(m.self.x),sz=Z(m.self.z),fx=Math.sin(m.self.yaw),fz=Math.cos(m.self.yaw);
  c.fillStyle="#ffce75";c.strokeStyle="#101c24";c.lineWidth=2;c.beginPath();c.moveTo(sx+fx*11,sz+fz*11);c.lineTo(sx-fz*6-fx*5,sz+fx*6-fz*5);c.lineTo(sx+fz*6-fx*5,sz-fx*6-fz*5);c.closePath();c.fill();c.stroke();
 }
 const cx=W-40,cy=40,r=26;
 c.fillStyle="rgba(12,22,29,.85)";c.beginPath();c.arc(cx,cy,r,0,6.283);c.fill();c.strokeStyle="#6f818c";c.lineWidth=2;c.stroke();
 c.font="700 15px system-ui,sans-serif";c.fillStyle="#ffce75";c.textAlign="center";c.textBaseline="middle";c.fillText("N",cx,cy-r+10);
 const va=orbit.alpha,vx=-Math.cos(va),vz=-Math.sin(va);
 c.strokeStyle="#7fd6ff";c.lineWidth=3;c.beginPath();c.moveTo(cx+vx*r*.35,cy+vz*r*.35);c.lineTo(cx+vx*(r-4),cy+vz*(r-4));c.stroke();
 c.fillStyle="#7fd6ff";c.beginPath();c.arc(cx+vx*(r-4),cy+vz*(r-4),3.5,0,6.283);c.fill();
 const view=$("minimapView");if(view){const label="View "+compassDirection(vx,vz).name;if(view.textContent!==label)view.textContent=label;}
}
const crewModels=new Map();
function drawCrew(c){
 const m=crewMachine(state,c);
 if(!m)return;
 let model=crewModels.get(c.id);
 if(!model){
  const body=excavatorBody(extraCrewName(c.id));
  const head=bucketYaw.clone("crew bucket "+c.id,null);
  model={...body,head,fill:head.getChildMeshes().find(o=>o.name.endsWith("bucket material")),hinge:head.getChildren()[0],boom:boom.clone("crew boom"),stick:stick.clone("crew stick")};
  crewModels.set(c.id,model);
 }
 const y=ground(m.x,m.z),p=m.target;
 if(p){
  const progress=clamp(1-m.left,0,1),lift=Math.max(0,Math.cos(progress*Math.PI*2));
  m.slew=Math.atan2(p.x-m.x,p.z-m.z)-m.yaw;
  m.reach=Math.hypot(p.x-m.x,p.z-m.z)-.65;
  m.lift=clamp(ground(p.x,p.z)-y+lift*1.65,-3,2);
  m.curl=.2+1.35*progress;
 }
 if(c.swing)Object.assign(m,c.swing);
 else if(c.ready){m.lift=2.2;m.curl=1.9;}
 if(model.fill){model.fill.isVisible=mass(c.bucket)>.01;model.fill.scaling.y=mass(c.bucket)/excavatorCapacity(state);}
 model.exRoot.position.set(m.x,y,m.z);model.exRoot.rotation.y=m.yaw;model.upper.rotation.y=m.slew;
 const arm=excavatorArm(m,y),pose=bucketPose(m,y),vec=q=>V(q.x,q.y,q.z);
 beam(model.boom,vec(arm.base),vec(arm.joint));
 beam(model.stick,vec(arm.joint),vec(pose.pivot));
 model.head.position.copyFrom(vec(pose.pivot));model.head.rotation.y=m.yaw+m.slew;
 model.hinge.rotation.x=m.curl;
}
function updateModels(){
 applyEnvironment();
 const still=state.access?.reduceMotion===true,clock=performance.now(),pulse=still?.7:.55+.45*Math.sin(clock/280);beacon.emissiveColor.set(.95*pulse,.46*pulse,.08*pulse);
 for(const marker of claimMarkers)marker.root.setEnabled(!!state[marker.key]);rampMarker.setEnabled(!!state.pitRamp?.complete);exitMarker.setEnabled(!!state.pitRamp?.exit);
 for(const marker of claimAccessMarkers){
  const ready=claimOwned(state,marker.key)&&!!claimAccessRecord(state,marker.key)?.complete;
  marker.root.setEnabled(ready);
  if(ready){const p=Terrain.claimRampGeometry(state,marker.key).point(0,3.5);marker.root.position.copyFromFloats(p.x,ground(p.x,p.z),p.z);}
 }
 conveyorUpgradeRoot.setEnabled(!!state.conveyorUpgrade);washRoot.setEnabled(!!state.washPlant);goldPlantRoot.setEnabled(!!state.goldPlant);goldSluiceRoot.setEnabled(!!state.goldSluice);
 const goal=goalPointer(state,selected);
 goalBeacon.setEnabled(!!goal);
 if(goal){const gy=ground(goal.x,goal.z),t=performance.now(),still=state.access?.reduceMotion===true;goalBeacon.position.copyFromFloats(goal.x,gy,goal.z);goalRing.rotation.y=still?0:t/700;goalArrow.position.y=still?5.1:5.1+.3*Math.sin(t/320);goalArrow.rotation.y=still?0:t/900;}
 drawMinimap();
refreshTerrain();
const e=state.ex,t=state.truck,a=e.yaw+e.slew,y=ground(e.x,e.z);

exRoot.position=V(e.x,y,e.z);exRoot.rotation.y=e.yaw;upper.rotation.y=e.slew;
const arm=excavatorArm(e,y),pose=bucketPose(e,y),vec=p=>V(p.x,p.y,p.z);
const base=vec(arm.base),joint=vec(arm.joint),end=vec(pose.pivot);
const axisBoom=joint.subtract(base),up=V(-Math.sin(a)*axisBoom.y,Math.sin(a)*axisBoom.x+Math.cos(a)*axisBoom.z,-Math.cos(a)*axisBoom.y).normalize();
const bend=base.add(axisBoom.scale(.4)).add(up.scale(.53));
beam(boomFoot,base,bend);beam(boom,bend,joint);beam(stick,joint,end);
beam(ram,base.add(V(Math.sin(a)*.5,-.48,Math.cos(a)*.5)),bend.subtract(up.scale(.16)));
boomPin.position=joint;boomPin.rotation.y=a;
bucketYaw.position=V(pose.pivot.x,pose.pivot.y,pose.pivot.z);bucketYaw.rotation.y=a;bucket.rotation.x=e.curl||0;bucketOre.isVisible=mass(state.bucket)>.01;bucketOre.scaling.y=Math.max(.03,mass(state.bucket)/excavatorCapacity(state));bucketOre.material=cargoMaterial(state.bucket);
for(const vehicle of allHaulers(state))updateHaulerModel(vehicle);
if(state.buyer)updateHaulerModel(state.buyer);
fleetModels.get(5)?.truckRoot.setEnabled(!!state.buyer);updateDozerModel();updateLoader();
for(const c of state.crews||[])drawCrew(c);
stock.scaling.y=1+Math.min(10,state.sold/20);stock.position.y=.1*stock.scaling.y;
const target=tileAt(pose.tooth.x,pose.tooth.z);marker.isVisible=selected==="ex"&&!!target;marker.position=V(pose.tooth.x,(target?target.h:0)+.06,pose.tooth.z);
if(selected==="watch")return;
const obj=state[selected],sy=ground(obj.x,obj.z),f=V(Math.sin(obj.yaw),0,Math.cos(obj.yaw));
if(view===0){orbit.target.copyFromFloats(obj.x,sy+.6,obj.z);if(orbitHeading!==null)orbit.alpha-=angleDelta(orbitHeading,obj.yaw);orbitHeading=obj.yaw;}
else{const origin=V(obj.x,sy+(view===1?5:2.45),obj.z);follow.position.copyFrom(origin.add(f.scale(view===1?-9:.3)));follow.setTarget(origin.add(f.scale(view===1?4:10)).add(V(0,view===1?-3:-1,0)))}
}
function operateBucket(dt,command,auto=false){
  const e=state.ex,from=e.curl||0,to=clamp(from+command*dt*exRates(auto).curl,0,2.2);
 if(Math.abs(to-from)<1e-9)return;
 const baseY=ground(e.x,e.z);
 if(to>from){const previous={...state.bucket};const result=scoopArc(state,baseY,from,to,auto);
 if(result.tons>0){const p=bucketPose(e,baseY,to).tooth;emitMaterial("scoop",cargoGain(state.bucket,previous),{...p,y:Math.max(p.y,ground(p.x,p.z)+.08)},e.yaw+e.slew+Math.PI,ground(p.x,p.z));}
 if(result.tons>0)say("Scooping · "+fmtT(mass(state.bucket))+" / "+excavatorCapacity(state)+" t");else if(mass(state.bucket)>=excavatorCapacity(state)-.001)say("Bucket full — raise and swing over the hauler.")}

 else{const result=dumpArc(state,baseY,ground(state.truck.x,state.truck.z),from,to,state.exAuto);if(result.tons>0)say("Dumping into "+haulerName(state.haulerId)+" · "+fmtT(mass(state.load))+" / "+haulerCapacity(state)+" t");else if(result.reason)say(result.reason)}

 e.curl=to;dirty=true;
}
function tipTruck(dt,command){
 const t=state.truck,old=t.tip||0;t.tip=clamp(old+command*dt*.62,0,1.02);
 if(Math.abs(t.tip-old)>1e-8)dirty=true;
}
function unloadTruck(dt){
 flowTime+=dt;const n=discharge(state,dt,state.auto);flowActive=n>0;
 if(n>0){dirty=true;if(!manualHopper(state.truck)){say("Tipping onto terrain · "+fmtT(mass(state.load))+" t left");return}say("Discharging into receiving hopper · "+fmtT(mass(state.load))+" t left");if(mass(state.load)<.001)say("Delivery complete — lower bed before driving.")}

}
function watchView(){
 view=0;watchTop=false;orbitHeading=null;orbit.detachControl();scene.activeCamera=orbit;orbit.attachControl(canvas,true);
 const e=state.ex,t=state.truck;
 const fleet=[...allHaulers(state).map(v=>v.truck),...(state.dozer?[state.dozer]:[]),...(state.loader?[state.loader]:[])];
 const minX=Math.min(e.x,sales.x,...fleet.map(v=>v.x),-4),maxX=Math.max(e.x,sales.x,...fleet.map(v=>v.x),28),minZ=Math.min(e.z,sales.z,...fleet.map(v=>v.z),-16),maxZ=Math.max(e.z,sales.z,...fleet.map(v=>v.z),16);
 orbit.target.copyFromFloats((minX+maxX)/2,0,(minZ+maxZ)/2);
 orbit.radius=Math.min(86,Math.max(48,Math.hypot(maxX-minX,maxZ-minZ)*1.55));orbit.beta=.8;applyCameraSensitivity();
 $("camera").textContent="Camera: overview";
}
function choose(s){
 if(s==="loader"&&!state.loader)return;
 if(s==="loader"&&state.loader.auto){state.loader.auto=false;loaderJob=null;loaderStatus="Manual control";say("Loader operator paused for manual control.");}
 if(s==="dozer"&&!state.dozer)return;
 if(s==="dozer"&&state.dozer.auto){state.dozer.auto=false;dozerJob=null;dozerStatus="Manual control";say("Dozer operator paused for manual control.");}
 if(s!==selected){resetTouch();keys.clear();held.clear()}
 selected=s;
 $("hud").dataset.vehicle=s;
 if(s==="watch"){watchView();say("Spectator mode — operators continue working.");hud();return}
 orbit.panningSensibility=0;
 if(s==="ex"&&state.exAuto){state.exAuto=false;exPhase="plan";exJob=null;say("Excavator operator paused for manual control.")}
 if(s==="truck"&&state.auto){state.auto=false;autoPhase="wait";sendRequested=false;say("Driver paused for manual control.")}
 manualOrbit();
 dirty=true;hud();
}
function toggleCamera(){
 if(selected==="watch"){watchTop=!watchTop;orbit.beta=watchTop?.18:.8;$("camera").textContent=watchTop?"Camera: overhead":"Camera: overview";return}
 view=(view+1)%3;if(!view){manualOrbit();return;}orbit.detachControl();scene.activeCamera=follow;$("camera").textContent="Camera: "+["orbit","chase","cab"][view]
}
function toggleLoader(){const o=state.loader;if(!o)return;if(!o.hired){if(state.cash<LOADER_HIRE){say("Not enough cash to hire loader operator.");return}state.cash-=LOADER_HIRE;o.hired=true;}o.auto=!o.auto;loaderJob=null;loaderRetry=0;loaderStatus=o.auto?"Planning work":"Paused";dirty=true;resetTouch();if(o.auto&&selected==="loader")choose("watch");save(false);hud();say(o.auto?"Loader operator active. Recovering side stockpile.":"Loader operator paused.");}
function toggleDozer(){const d=state.dozer;if(!d)return;if(!d.hired){if(state.cash<DOZER_HIRE){say("Not enough cash to hire dozer operator.");return}state.cash-=DOZER_HIRE;d.hired=true;}d.auto=!d.auto;dozerJob=null;dozerRetry=0;dozerStatus=d.auto?"Planning work":"Paused";dirty=true;resetTouch();if(d.auto&&selected==="dozer")choose("watch");save(false);hud();say(d.auto?"Dozer operator active. Preparing loose material.":"Dozer operator paused.");}
 function toggleEx(){if(!state.exHired){if(state.cash<750){say("Not enough cash to hire excavator operator.");return}state.cash-=750;state.exHired=true}state.exAuto=!state.exAuto;exPhase="plan";exJob=null;exDelay=0;resetTouch();dirty=true;say(state.exAuto?"Excavator operator active. Park a hauler within reach.":"Excavator operator paused.");if(state.exAuto&&state.auto&&selected!=="watch")choose("watch");hud()}
function autoToggle(){if(!state.hired){if(state.cash<500){say("Not enough cash.");return}state.cash-=500;state.hired=true}state.auto=!state.auto;autoPhase="wait";sendRequested=false;dockTarget=null;dockCheck=0;dirty=true;say(state.auto?"Truck driver active. Waiting for a full "+haulerCapacity(state)+" t load.":"Driver paused.");if(state.auto&&(state.exAuto||selected==="truck")&&selected!=="watch")choose("watch");hud()}
const keys=new Set(),held=new Map();let repeat=0;
const touchMode=window.matchMedia("(pointer:coarse) and (hover:none)");
const touch={left:{x:0,y:0},right:{x:0,y:0},trackL:{x:0,y:0},trackR:{x:0,y:0}};
const touchControls=[];
function normalizedStick(x,y,vertical=false){
 if(vertical)x=0;
 const length=Math.hypot(x,y),scale=length>1?1/length:1;
 const rawX=x*scale,rawY=y*scale,mag=Math.min(length,1),dead=.12;
 const gain=mag<=dead?0:(mag-dead)/(1-dead)/mag;
 return {rawX,rawY,x:rawX*gain,y:rawY*gain};
}
function trackMix(l,r){return {speed:(l+r)/2,turn:(l-r)/2}}
function bindTouch(id,key,vertical=false){
 const el=$(id),knob=el.querySelector(".knob");let pointer=null;
 function center(){const old=pointer;pointer=null;touch[key].x=touch[key].y=0;knob.style.transform="translate(-50%,-50%)";el.classList.remove("engaged");if(old!==null&&el.hasPointerCapture(old))el.releasePointerCapture(old)}
 function move(e){
   if(pointer!==e.pointerId)return;
   e.preventDefault();
   const rect=el.getBoundingClientRect(),radius=vertical?Math.max(1,(rect.height-knob.offsetHeight)/2-3):Math.max(1,(rect.width-knob.offsetWidth)/2-3);
   const v=normalizedStick((e.clientX-rect.left-rect.width/2)/radius,(e.clientY-rect.top-rect.height/2)/radius,vertical||(key==="right"&&selected==="truck"));
   touch[key].x=v.x;touch[key].y=v.y;
   knob.style.transform="translate(calc(-50% + "+(v.rawX*radius)+"px),calc(-50% + "+(v.rawY*radius)+"px))";
 }
 el.addEventListener("pointerdown",e=>{if(!touchMode.matches||pointer!==null||(e.pointerType==="mouse"&&e.button!==0))return;e.preventDefault();pointer=e.pointerId;el.setPointerCapture(pointer);el.classList.add("engaged");move(e)});
 el.addEventListener("pointermove",move);
 for(const event of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(event,e=>{if(pointer===e.pointerId)center()});
 touchControls.push(center);
}
function resetTouch(){for(const center of touchControls)center()}
bindTouch("leftStick","left");bindTouch("rightStick","right");bindTouch("trackLeft","trackL",true);bindTouch("trackRight","trackR",true);
if(touchMode.addEventListener)touchMode.addEventListener("change",resetTouch);


function press(k){if(k==="1")choose("ex");else if(k==="2")choose("truck");else if(k==="3")choose("watch");else if(k==="c")toggleCamera();}
window.addEventListener("keydown",e=>{if($("dealerPanel").open||$("optionsPanel").open||$("marketPanel").open||$("guidePanel").open||$("crewPanel").open||$("reportPanel")?.open||$("offlinePanel")?.open)return;if(["w","a","s","d","q","e","r","f","z","x","j","k","1","2","3","c"," ","u","i"].includes(e.key.toLowerCase())){e.preventDefault();const k=e.key.toLowerCase();keys.add(k);if(!e.repeat)press(k)}});
window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));window.addEventListener("blur",()=>{keys.clear();held.clear();resetTouch()});
document.querySelectorAll("[data-hold]").forEach(b=>{b.addEventListener("pointerdown",e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.hold)});const release=e=>held.delete(e.pointerId);b.addEventListener("pointerup",release);b.addEventListener("pointercancel",release);b.addEventListener("lostpointercapture",release)});
const down=k=>keys.has(k)||Array.from(held.values()).includes(k),axis=(a,b)=>Number(down(a))-Number(down(b));
function deliveryBayClear(bay){
 const e=state.ex,t=state.truck;
 if(!firmTruckPad(bay))return false;
 function clearPath(start,path){
  let a=start;
  for(const b of path||[]){
   const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;
   const f=l?clamp(((bay.x-a.x)*dx+(bay.z-a.z)*dz)/l,0,1):0;
   if(Math.hypot(bay.x-a.x-dx*f,bay.z-a.z-dz*f)<4.2)return false;
   a=b;
  }
  return true;
 }
 // Never deliver a parked vehicle into an existing route or loading target.
 if(!clearPath(t,truckRoute)||!clearPath(e,exRoute)||!clearPath(approachPad,[sales]))return false;
 if(dockTarget&&dist(bay,dockTarget)<4.2)return false;
 const temporary={id:-1,truck:bay,load:{dirt:0,ore:0},hired:false};
 state.parkedHaulers.push(temporary);
 try{
  if(state.auto){
   const target=autoPhase==="toSale"||autoPhase==="align"||autoPhase==="reverse"||autoPhase==="tip"||autoPhase==="lower"?approachPad:dockTarget;
   if(target&&autoPhase!=="tip"&&autoPhase!=="lower"&&!routeBetween(t,target,e))return false;
   if(autoPhase==="wait"&&mass(state.load)>0&&!routeBetween(t,approachPad,e))return false;
   if(state.exAuto&&!findDock(e,true)&&exPhase!=="relocate")return false;
  }
  if(exPhase==="relocate"&&exRoute?.length&&!findDock({...e,...exRoute[exRoute.length-1]},true))return false;
  return true;
 }finally{state.parkedHaulers.pop()}
}
function selectManualHauler(id){
  const report=message=>{if($("dealerPanel").open)dealerStatus(message);say(message);};
  if(id===state.haulerId){if($("dealerPanel").open)$("dealerPanel").close();choose("truck");save(false);return true;}
  const target=state.parkedHaulers.find(v=>v.id===id);
  if(!target){report("Truck not owned.");return false;}
  if((state.truck.tip||0)>.08){report("Lower the current truck bed before switching.");return false;}
  if(target.job&&(target.truck.tip||0)>.08){report(haulerName(id)+" is tipping. Switch when its bed is lowered.");return false;}
  const priorJob=target.job;
  if(priorJob?.pickup){const crew=state.crews.find(c=>c.id===priorJob.pickup);if(crew)crew.swing=null;}
  if(priorJob)delete target.job;
  const error=assignHauler(state,id);
  if(error){if(priorJob)target.job=priorJob;report(error);return false;}
  fleetRoutes.delete(id);
  autoPhase="wait";dockTarget=null;dockCheck=0;driveBlocked=0;recoveryNeeded=false;truckRoute=null;sendRequested=false;flowActive=false;exPhase="plan";exJob=null;exDelay=0;exRoute=null;dirty=true;
  if($("dealerPanel").open)$("dealerPanel").close();
  choose("truck");say(haulerName(state.haulerId)+" selected. Previous truck parked; selected driver paused for manual control.");save(false);return true;
 }
 function updateHaulerSelectors(){
  const others=state.parkedHaulers.slice().sort((a,b)=>a.id-b.id);
  for(let i=0;i<MAX_HAULERS-1;i++){
   const btn=$("truckSelectAlt"+(i+1)),v=others[i];
   btn.hidden=!v;if(!v)continue;
   btn.dataset.haulerId=String(v.id);btn.textContent=haulerLabel(v.id,v.truck);btn.title=v.job?"Take manual control of this driver":"Drive this truck";
  }
 }
 let dealerOfferCash=-1;
 function refreshDealerOffers(){
  dealerOfferCash=Math.floor(state.cash);
  $("siteTravel").disabled=!state.otherSite&&state.cash<BASIN_PRICE;
  $("siteTravel").textContent=state.site==="basin"?"Return to original quarry":state.otherSite?"Travel to Willow Basin":"Open Willow Basin · $25,000";
  const set=(el,prop,value)=>{if(el[prop]!==value)el[prop]=value;};
 set($("ownedDozer"),"hidden",!state.dozer);set($("ownedLoader"),"hidden",!state.loader);set($("dozerUpgradeGroup"),"hidden",!state.dozer);set($("loaderUpgradeGroup"),"hidden",!state.loader);
 set($("exFleetInfo"),"textContent",excavatorCapacity(state)+" t bucket · "+(state.exHired?(state.exAuto?"Operator active":"Operator paused"):"No operator"));
 set($("hireFleetEx"),"disabled",!state.exHired&&state.cash<750);
 set($("hireFleetEx"),"textContent",!state.exHired?"Hire operator · $750":state.exAuto?"Pause operator":"Resume operator");
 if(state.dozer)set($("dozerFleetInfo"),"textContent",(state.dozer.bladeUpgrade?"High-force blade":"Standard blade")+" · "+(state.dozer.ripperUpgrade?"Heavy-duty ripper":"Standard ripper"));
 if(state.loader)set($("loaderFleetInfo"),"textContent",loaderCapacity(state)+" t bucket · "+(state.loader.hired?(state.loader.auto?"Operator active":"Operator paused"):"No operator"));
 for(const [id,field,price,label] of [["buyDozerBlade","bladeUpgrade",DOZER_BLADE_PRICE,"Upgrade blade"],["buyDozerRipper","ripperUpgrade",DOZER_RIPPER_PRICE,"Upgrade ripper"]]){
  const owned=state.dozer?.[field]===true,b=$(id);set(b,"disabled",!state.dozer||owned||state.cash<price);set(b,"textContent",owned?"Installed":label+" · $"+price.toLocaleString());
 }

 set($("dealerCash"),"textContent","Available: $"+dealerOfferCash.toLocaleString());
 set($("buySouthClaim"),"disabled",!!state.southClaim||state.cash<NORTH_CLAIM_PRICE);
 set($("buySouthClaim"),"textContent",state.southClaim?"South claim owned":"Buy south claim · $6,500");
 set($("buyNorthClaim"),"disabled",!!state.northClaim||state.cash<NORTH_CLAIM_PRICE);set($("buyNorthClaim"),"textContent",state.northClaim?"North claim owned":"Buy north claim · $6,500");
 set($("buyHauler"),"disabled",state.cash<HAULER_PRICE||!canAddHauler(state));
 set($("buyMineTruck"),"disabled",state.cash<MINE_TRUCK_PRICE||!canAddHauler(state,true));set($("buyMineTruck"),"textContent",allHaulers(state).some(v=>v.truck.miningTruck===true)?"Mining truck owned":"Buy mining truck · $35,000");
 set($("buyDozer"),"disabled",!!state.dozer||state.cash<DOZER_PRICE);set($("buyDozer"),"textContent",state.dozer?"Dozer owned":"Buy dozer · $6,500");
 set($("buyLoader"),"disabled",!!state.loader||state.cash<LOADER_PRICE);set($("buyLoader"),"textContent",state.loader?"Loader owned":"Buy loader · $5,000");
 set($("buyLoaderBucket"),"disabled",!state.loader||state.loader.bucketUpgrade===true||state.cash<LOADER_BUCKET_PRICE);set($("buyLoaderBucket"),"textContent",state.loader?.bucketUpgrade===true?"Bucket upgraded":"Upgrade bucket · $3,200");
 set($("buyOreSorter"),"disabled",state.oreSorter===true||state.cash<ORE_SORTER_PRICE);set($("buyOreSorter"),"textContent",state.oreSorter===true?"Ore sorter installed":"Install ore sorter · $4,500");
 for(const [id,owned,price,label] of [
  ["buyExBucket",state.exBucketUpgrade===true,EX_BUCKET_PRICE,"Upgrade excavator"],
  ["buyHaulFleet",state.haulFleetUpgrade===true,HAUL_FLEET_PRICE,"Upgrade fleet"],
  ["buyHeavyLoader",state.loader?.heavyBucket===true,HEAVY_LOADER_PRICE,"Upgrade loader"]
 ]){const b=$(id);set(b,"disabled",owned||state.cash<price||(id==="buyHeavyLoader"&&!state.loader?.bucketUpgrade));set(b,"textContent",owned?"Installed":label+" · $"+price.toLocaleString());}
 for(const [id,owned,requires,price,label] of [
  ["buyNE",state.neReserve,state.northClaim,RESERVE_PRICE,"Buy northeast reserve"],
  ["buySE",state.seReserve,state.southClaim,RESERVE_PRICE,"Buy southeast reserve"],
  ["buyConveyor",state.conveyorUpgrade,true,CONVEYOR_PRICE,"Install conveyor"],
  ["buyWash",state.washPlant,state.oreSorter,WASH_PLANT_PRICE,"Build washing plant"],
  ["buyGoldPlant",state.goldPlant,true,GOLD_PLANT_PRICE,"Build gold plant"],
  ["buyGoldClaim",state.goldClaim,state.goldPlant,GOLD_CLAIM_PRICE,"Buy gold prospect"],
  ["buyGoldSluice",state.goldSluice,state.goldPlant,GOLD_SLUICE_PRICE,"Upgrade sluice"]
 ]){const b=$(id);set(b,"disabled",!!owned||!requires||state.cash<price);const prerequisite=id==="buyNE"?"North claim required":id==="buySE"?"South claim required":id==="buyWash"?"Ore sorter required":id==="buyGoldClaim"||id==="buyGoldSluice"?"Gold plant required":"";set(b,"textContent",owned?"Owned / installed":!requires?prerequisite:label+" · $"+price.toLocaleString());}
 set($("activeClaim"),"value",activeClaim(state));
 for(const key of Object.keys(CLAIM_NAMES))set($("claimOpt"+key),"disabled",!claimMineable(state,key));
 set($("goldFocus"),"hidden",!claimMineable(state,"goldClaim")&&!claimMineable(state,"creekGold"));set($("goldFocus"),"textContent",goldSite(activeClaim(state))?"Return to original quarry":"Prioritize gold mining");
 for(const hire of $("fleetList").querySelectorAll("[data-unhired-driver]"))set(hire,"disabled",state.cash<500);
 }
 function refreshDealerIfOpen(){if($("dealerPanel").open&&dealerOfferCash!==Math.floor(state.cash))refreshDealerOffers();}
 function dealerStatus(message=""){
  refreshDealerOffers();
  $("dealerMessage").textContent=message;
 const list=$("fleetList");list.replaceChildren();
 for(const v of allHaulers(state).sort((a,b)=>a.id-b.id)){
  const row=document.createElement("div");row.className="fleet-row";
  const info=document.createElement("div"),name=document.createElement("b"),detail=document.createElement("small");
  name.textContent=haulerLabel(v.id,v.truck)+(v.active?" · Loading assignment":v.job?" · "+(v.job.loaderService?"Stockpile / ":"")+v.job.phase:" · Queued / parked");
  detail.textContent=fmtT(mass(v.load))+"/"+haulerCapacity(state,v.truck)+" t · "+(v.hired?"Driver hired":"No driver")+" · "+(v.truck.miningTruck?"Heavy mining truck":state.haulFleetUpgrade?"Upgraded capacity":"Standard capacity");
  info.append(name,document.createElement("br"),detail);
  const btn=document.createElement("button");btn.textContent=v.active?"Drive assigned truck":"Drive this truck";
  btn.onclick=()=>selectManualHauler(v.id);
  const hire=document.createElement("button");hire.textContent=v.hired?"Driver hired":"Hire driver · $500";hire.disabled=v.hired||state.cash<500;if(!v.hired)hire.dataset.unhiredDriver="";
  hire.onclick=()=>{if(state.cash<500)return;const target=v.active?state:state.parkedHaulers.find(h=>h.id===v.id);if(!target||target.hired)return;target.hired=true;state.cash-=500;dirty=true;save(false);dealerStatus(haulerName(v.id)+" driver hired. "+(v.active?"Activate driver from main controls.":"Driver ready for the loading queue."));hud()};
  row.append(info,btn,hire);list.append(row);
 }
}
const DEALER_TABS=["Buy","Fleet","Upgrades","Claims","Plants"];
 function selectDealerTab(tab){
  if(!DEALER_TABS.includes(tab))return;
  for(const name of DEALER_TABS){const active=name===tab;$("dealerSection"+name).hidden=!active;$("dealerTab"+name).setAttribute("aria-pressed",String(active));}
  $("dealerContent").scrollTop=0;
 }
 for(const tab of DEALER_TABS)$("dealerTab"+tab).onclick=()=>selectDealerTab(tab);
 const OPTION_TABS=["Controls","Fleet","Diagnostics","Career"];
function selectOptionsTab(tab){
 if(!OPTION_TABS.includes(tab))return;
 for(const name of OPTION_TABS){const active=name===tab;$("option"+name).hidden=!active;$("optionsTab"+name).setAttribute("aria-pressed",String(active));}
 $("optionsContent").scrollTop=0;
 $("optionsMessage").textContent="";
 if(tab==="Diagnostics")refreshFleetDiagnostics();
}
for(const tab of OPTION_TABS)$("optionsTab"+tab).onclick=()=>selectOptionsTab(tab);
const ACCESS_BUTTONS=[{id:"accessText",key:"largeText",label:"Large text"},{id:"accessContrast",key:"highContrast",label:"High contrast"},{id:"accessMotion",key:"reduceMotion",label:"Reduce motion"}];
function refreshAccessButtons(){
 for(const item of ACCESS_BUTTONS){
  const on=state.access?.[item.key]===true,btn=$(item.id);if(!btn)continue;
  btn.textContent=item.label+": "+(on?"on":"off");btn.setAttribute("aria-pressed",String(on));if(btn.classList)btn.classList.toggle("active",on);
 }
}
function applyAccessibility(){
 if(typeof document==="undefined"||!document.documentElement)return;
 const root=document.documentElement;
 root.classList.toggle("large-text",state.access?.largeText===true);
 root.classList.toggle("high-contrast",state.access?.highContrast===true);
 root.classList.toggle("reduce-motion",state.access?.reduceMotion===true);
 refreshAccessButtons();
 placeMinimap(true);
}
for(const item of ACCESS_BUTTONS)$(item.id).onclick=()=>{
 toggleAccess(state,item.key);applyAccessibility();dirty=true;save(false);
 say(item.label+(state.access[item.key]?" on.":" off."));hud();
};
applyAccessibility();

$("options").onclick=()=>{resetTouch();keys.clear();held.clear();hud();$("optionsPanel").showModal();selectOptionsTab("Controls")};$("optionsClose").onclick=()=>$("optionsPanel").close();$("dealer").onclick=()=>{resetTouch();keys.clear();held.clear();dealerStatus();$("dealerPanel").showModal();selectDealerTab("Buy")};
$("dealerClose").onclick=()=>$("dealerPanel").close();
 $("dealerFleetTools").onclick=()=>{$("dealerPanel").close();$("options").click();selectOptionsTab("Fleet");};
 for(const [id,machine] of [["driveFleetEx","ex"],["driveFleetLoader","loader"],["driveFleetDozer","dozer"]])$(id).onclick=()=>{$("dealerPanel").close();choose(machine);save(false);};
 $("hireFleetEx").onclick=()=>{toggleEx();save(false);dealerStatus();};
 for(const [id,field,price,label] of [["buyDozerBlade","bladeUpgrade",DOZER_BLADE_PRICE,"High-force blade installed."],["buyDozerRipper","ripperUpgrade",DOZER_RIPPER_PRICE,"Heavy-duty ripper installed."]])$(id).onclick=()=>{
  const error=buyDozerUpgrade(state,field,price);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus(label);hud();
 };
 let marketSnapshot="";
 $("soilRoute").onclick=()=>{state.resale=!state.resale;dirty=true;marketStatus();};
 $("callBuyer").onclick=()=>{
  if(state.buyer){if(state.buyer.phase==="load"){if(state.buyer.load.dirt>0)state.buyer.send=true;else state.buyer.phase="leave";}}
  else if(requestBuyer(state)){loaderRetry=0;if(loaderJob?.kind==="park")loaderJob=null;}
  dirty=true;marketStatus();
 };
 function marketStatus(){
  const buyer=state.buyer,available=yardTons(state);
  $("soilRoute").textContent=state.resale?"Pure dirt → Resale pile":"Pure dirt → Plant";
  $("yardAmount").textContent=fmtT(available)+" t piled · $32/t"+(buyer?" · "+fmtT(buyer.load.dirt)+"/16 t loaded":"");
  $("callBuyer").textContent=buyer?(buyer.phase==="arrive"?"Buyer arriving":buyer.phase==="leave"?"Buyer departing":buyer.load.dirt>0?"Send loaded truck":"Cancel pickup"):"Call landscaping truck";
  $("callBuyer").disabled=buyer?buyer.phase!=="load":!state.loader||available<.1;
  const money=n=>"$"+Math.round(n).toLocaleString();
  $("dirtRate").textContent=money(Terrain.materialValue(state,1,0))+"/t";
  $("oreRate").textContent=money(Terrain.materialValue(state,0,1))+"/t";
  $("oreRateInfo").textContent=state.washPlant?"Washing plant installed · maximum current rate":state.oreSorter?"Ore sorter installed · washing plant raises rate to $260/t":"Base rate · ore sorter raises rate to $204/t";
  $("gravelRate").textContent=money(Terrain.materialValue(state,0,0,1))+"/t est.";
  $("goldRateInfo").textContent=state.goldPlant?Math.round(Terrain.goldRecovery(state)*100)+"% recovery · 6 g/t · $125/g": "Build gold plant and purchase the east gold prospect";
  $("goldFeedInfo").textContent=fmtT(state.goldFeed||0)+" t awaiting wash · "+fmtT(state.goldRecovered||0)+" g recovered";
  const loads=[["Excavator bucket",state.bucket],...(state.loader?[["Loader bucket",state.loader.cargo]]:[]),...allHaulers(state).sort((a,b)=>a.id-b.id).map(v=>[haulerLabel(v.id,v.truck),v.load])];
  const snapshot=JSON.stringify([$("dirtRate").textContent,$("oreRate").textContent,loads.map(([name,l])=>[name,fmtT(l.dirt),fmtT(l.ore),fmtT(l.gravel||0),Math.round(Terrain.materialValue(state,l.dirt,l.ore,l.gravel))])]);
  if(snapshot===marketSnapshot)return;marketSnapshot=snapshot;
  const rows=loads.map(([name,load])=>{const row=document.createElement("div");row.className="market-load";const info=document.createElement("div"),label=document.createElement("b"),detail=document.createElement("span"),value=document.createElement("b");label.textContent=name;detail.textContent=fmtT(load.dirt)+" t dirt · "+fmtT(load.ore)+" t iron"+(load.gravel?" · "+fmtT(load.gravel)+" t gold gravel":"");info.append(label,document.createElement("br"),detail);value.textContent=money(Terrain.materialValue(state,load.dirt,load.ore,load.gravel));row.append(info,value);return row;});
  $("marketLoads").replaceChildren(...rows);
 }
 $("market").onclick=()=>{resetTouch();keys.clear();held.clear();marketStatus();$("marketPanel").showModal();};
 $("marketClose").onclick=()=>$("marketPanel").close();

 $("buyLoaderBucket").onclick=()=>{const error=buyLoaderBucket(state);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus("4-tonne loader bucket installed.");hud();};
 $("buyOreSorter").onclick=()=>{const error=buyOreSorter(state);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus("Ore sorter installed. Iron now sells for $204/t.");hud();};
 for(const [id,buy,label] of [
  ["buyExBucket",buyExBucket,"6-tonne excavator bucket installed."],
  ["buyHaulFleet",buyHaulFleet,"Fleet upgraded to 24 tonnes per hauler. Existing cargo retained."],
  ["buyHeavyLoader",buyHeavyLoader,"6-tonne loader bucket installed."]
 ])$(id).onclick=()=>{const error=buy(state);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus(label);hud();};
 for(const [id,south] of [["buyNE",false],["buySE",true]])$(id).onclick=()=>purchaseWorkClaim(s=>buyReserve(s,south),south?"seReserve":"neReserve");
 for(const [id,buy,label] of [["buyConveyor",buyConveyor,"Conveyor upgraded. Loose receiving material now clears faster."],["buyWash",buyWash,"Washing plant commissioned. Iron sells for $260/t."]])$(id).onclick=()=>{const error=buy(state);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus(label);hud();};
 for(const [id,buy,label] of [["buyGoldPlant",buyGoldPlant,"Gold plant commissioned. Deliver gold gravel to the existing hopper."],["buyGoldSluice",buyGoldSluice,"Sluice upgraded to 90% recovery."]])$(id).onclick=()=>{const error=buy(state);if(error){dealerStatus(error);return;}dirty=true;save(false);dealerStatus(label);hud();};
 function changeWorkClaim(key){
 if(!assignClaim(state,key))return;
 exJob=null;exFaceSearch=null;exRoute=null;exPhase="plan";exDelay=0;exWeakScoops=0;exFreshRetry=0;dockCheck=0;
 if(["wait","return","dockAlign"].includes(autoPhase)){dockTarget=null;truckRoute=null;autoPhase="wait";}
 if(state.dozer?.auto){dozerJob=null;dozerRetry=0;}
 if(mass(state.load)>.01)sendRequested=true;
 dirty=true;save(false);
 const message="Crew assigned to "+CLAIM_NAMES[key]+". Existing cargo retained.";
 if($("dealerPanel").open)dealerStatus(message);else say(message);
 hud();
 
 }
 function purchaseWorkClaim(buy,key){
  const error=buy(state);if(error){dealerStatus(error);return false;}
  changeWorkClaim(key);return true;
 }
 $("buyGoldClaim").onclick=()=>purchaseWorkClaim(buyGoldClaim,"goldClaim");
 $("activeClaim").onchange=()=>changeWorkClaim($("activeClaim").value);
 let crewRefreshAt=0,crewSnapshotKey="",crewClaimLayout="";const crewClaimCards=new Map();
 const crewMoney=n=>"$"+Math.floor(n).toLocaleString();
 const phaseLabel=phase=>({crewTravel:"Travelling to excavation crew",crewLoad:"Loading at crew",wait:"Awaiting load",toSale:"Hauling to plant",align:"Aligning at hopper",reverse:"Reversing into hopper",tip:"Unloading",lower:"Lowering bed",return:"Returning to loading bay",dockAlign:"Aligning for loading",loaderTravel:"Travelling to loader",loaderAlign:"Aligning at stockpile",loaderWait:"Waiting for loader",loaderReady:"Stockpile load ready",haulQueue:"Travelling / waiting for hopper",park:"Returning to staging"})[phase]||"Planning route";
 function crewCard(name,status,detail,active=false){
  const card=document.createElement("div");card.className="crew-card";
  const row=document.createElement("div");row.className="crew-row";
  const title=document.createElement("b"),badge=document.createElement("span");
  title.textContent=name;badge.className="crew-state"+(active?"":" inactive");badge.textContent=status;
  row.append(title,badge);const info=document.createElement("div");info.className="crew-detail";info.textContent=detail;
  card.append(row,info);return card;
 }
 let roadSnapshot="",roadDetail=null,operatorSnapshot="",extraCrewSnapshot="",restoreLayout="",restoreActiveCard=null,extraCrewHire=null;
 const operatorCards=new Map(),extraCrewCards=new Map(),restoreCards=new Map();
 function refreshRoadCard(){
  const el=$("roadCard");if(!el)return;
  const wear=clamp(Number(state.roadWear)||0,0,1),good=Math.round((1-wear)*100),speed=Math.round(roadSpeedFactor(state)*100),env=environmentFor(state),d=state.dozer;
  const repairing=roadRepairActive(state),status=repairing?"Repairing":good>=95?"Good":good>=55?"Worn":"Poor";
  const detail="Condition "+good+"% · trucks run at "+speed+"% speed · "+env.weatherLabel+" · "+env.forecastLabel+(wear>0?" · wear slows every haul":"");
  const snap=JSON.stringify([good,speed,repairing,!!d,!!d?.hired,env.weather]);
  if(snap===roadSnapshot){if(roadDetail&&roadDetail.textContent!==detail)roadDetail.textContent=detail;return;}
  roadSnapshot=snap;
  const card=crewCard("Haul road",status,detail,good>=95);
  roadDetail=card.children[1];
  const btn=document.createElement("button");
  btn.textContent=repairing?"Repair in progress":!d?"Dozer required":!d.hired?"Hire dozer operator first":good>=95?"No repair needed":"Repair haul road now";
  btn.disabled=repairing||!d||!d.hired||wear<ROAD_REPAIR_MIN;
  btn.onclick=()=>{const err=requestRoadRepair(state);if(err){say(err);return;}dirty=true;dozerJob=null;dozerRetry=0;save(false);say("Dozer operator assigned to repair the haul road. Hauling slows less as wear drops.");refreshCrews(true);hud();};
  card.append(btn);el.replaceChildren(card);
 }
 function refreshOperatorList(){
  const el=$("operatorList");if(!el)return;
  const rows=OPERATOR_ROLES.map(role=>({role,level:operatorLevel(state,role),xp:operatorXp(state,role),spec:operatorSpec(state,role),hired:operatorEmployed(state,role)}));
  const snap=JSON.stringify(rows.map(r=>[r.role,r.level,r.spec,r.hired]));
  if(snap!==operatorSnapshot){
   operatorSnapshot=snap;operatorCards.clear();
   el.replaceChildren(...rows.map(r=>{
    const card=document.createElement("div");card.className="crew-card";
    const row=document.createElement("div");row.className="crew-row";
    const name=document.createElement("b"),badge=document.createElement("span");badge.className="crew-state"+(r.hired?"":" inactive");
    name.textContent=OPERATOR_NAMES[r.role];badge.textContent=r.hired?"Level "+r.level:"No operator hired";row.append(name,badge);
    const progress=document.createElement("div");progress.className="crew-detail";card.append(row,progress);
    const detail=document.createElement("div");detail.className="crew-detail";card.append(detail);
    const refs={badge,progress,detail};
    if(r.level>=OPERATOR_SPEC_LEVEL){
     const sel=document.createElement("select");sel.setAttribute("aria-label",OPERATOR_NAMES[r.role]+" specialisation");
     const none=document.createElement("option");none.value="";none.textContent="No specialisation";sel.append(none);
     for(const [id,label] of Object.entries(OPERATOR_SPECS[r.role])){const opt=document.createElement("option");opt.value=id;opt.textContent=label;sel.append(opt);}
     sel.value=r.spec;
     sel.onchange=()=>{const err=setOperatorSpec(state,r.role,sel.value);if(err){say(err);sel.value=operatorSpec(state,r.role);return;}dirty=true;operatorSnapshot="";save(false);say(OPERATOR_NAMES[r.role]+" specialisation: "+(sel.value?OPERATOR_SPECS[r.role][sel.value]:"none")+".");refreshCrews(true);hud();};
     card.append(sel);
    }
    operatorCards.set(r.role,refs);return card;
   }));
  }
  for(const r of rows){
   const refs=operatorCards.get(r.role);if(!refs)continue;
   refs.badge.textContent=r.hired?"Level "+r.level:"No operator hired";
   refs.progress.textContent=r.level>=OPERATOR_MAX_LEVEL?"XP "+Math.floor(r.xp)+" · max level":"XP "+Math.floor(r.xp)+" / "+(r.level*OPERATOR_XP_PER_LEVEL);
   refs.detail.textContent=r.level<OPERATOR_SPEC_LEVEL?"Reach level 2 to unlock a specialisation. XP comes from real work.":r.spec?OPERATOR_SPEC_INFO[r.spec]:"Choose one specialisation for this operator.";
  }
 }
 function refreshExtraCrewsUI(){
  const el=$("extraCrews");if(!el)return;
  const crews=state.crews||[],owned=Object.keys(CLAIM_NAMES).filter(k=>claimMineable(state,k)&&claimSurvey(state,k).available>.2);
  const order=contractView(state),focused=state.contract?.focus===true,hasSource=Object.keys(CLAIM_NAMES).some(k=>claimMaterialLeft(state,k,order.material));
  const snap=JSON.stringify([crews.map(c=>[c.id,c.claim,c.active]),owned,focused,order.id,hasSource]);
  if(snap!==extraCrewSnapshot){
   extraCrewSnapshot=snap;extraCrewCards.clear();
   const nodes=[];
   extraCrewHire=document.createElement("button");extraCrewHire.className="action";
   extraCrewHire.onclick=()=>{const err=hireExtraCrew(state);if(err){say(err);return;}dirty=true;save(false);say(state.contract?.focus?"Extra excavation crew hired. It follows the focused contract.":"Extra excavation crew hired and assigned. Choose its claim below.");refreshCrews(true);hud();};
   nodes.push(extraCrewHire);
   for(const c of crews){
    const card=crewCard(extraCrewName(c.id),c.active?"Active":"Paused","",c.active);
    const badge=card.querySelector(".crew-state"),info=card.querySelector(".crew-detail");
    const status=document.createElement("div");status.className="crew-detail";
    const sel=document.createElement("select");sel.setAttribute("aria-label",extraCrewName(c.id)+" claim");sel.disabled=focused;
    const choices=owned.includes(c.claim)||!c.claim?owned:[c.claim,...owned];
    if(!choices.length){const opt=document.createElement("option");opt.value="";opt.textContent="No mineable claim";sel.append(opt);}
    for(const k of choices){
     const opt=document.createElement("option");opt.value=k;
     opt.textContent=CLAIM_NAMES[k]+(k===c.claim&&!owned.includes(k)?" (worked out)":"");
     if(!claimMineable(state,k))opt.disabled=true;sel.append(opt);
    }
    sel.value=c.claim||"";
    sel.onchange=()=>{const err=assignExtraCrew(state,c.id,sel.value);if(err){say(err);sel.value=c.claim||"";return;}dirty=true;extraCrewSnapshot="";save(false);say(extraCrewName(c.id)+" assigned to "+CLAIM_NAMES[sel.value]+".");refreshCrews(true);hud();};
    const toggle=document.createElement("button");toggle.textContent=c.active?"Pause crew":"Activate crew";toggle.disabled=!c.claim;
    toggle.onclick=()=>{const err=toggleExtraCrew(state,c.id);if(err){say(err);return;}dirty=true;extraCrewSnapshot="";save(false);refreshCrews(true);hud();};
    const locate=document.createElement("button");locate.textContent="View excavator "+String(c.id).padStart(2,"0");
    locate.onclick=()=>{
     const m=crewMachine(state,c);if(!m){status.textContent="Waiting for a safe stand";return;}
     $("crewPanel").close();choose("watch");watchView();
     orbit.target.copyFromFloats(m.x,ground(m.x,m.z)+1,m.z);orbit.alpha=m.yaw+Math.PI/4;orbit.radius=20;
    };
    card.append(status,sel,toggle,locate);nodes.push(card);
    extraCrewCards.set(c.id,{badge,info,status,toggle});
   }
   el.replaceChildren(...nodes);
  }
  const note=$("extraCrewFocusNote");
  if(note){
   note.hidden=!focused;
   const text=!focused?"":hasSource?"Focus is on. Active extra crews move to owned claims that supply "+order.title+". Turn focus off in the site contract panel to set claims by hand.":"Focus is on, but no owned claim can supply "+order.title+" yet. Active extra crews keep their current claims.";
   if(note.textContent!==text)note.textContent=text;
  }
  if(extraCrewHire){
   extraCrewHire.disabled=crews.length>=MAX_EXTRA_CREWS||state.cash<EXTRA_CREW_PRICE;
   extraCrewHire.textContent=crews.length>=MAX_EXTRA_CREWS?"Crew limit reached":"Hire excavation crew · "+prodMoney(EXTRA_CREW_PRICE);
  }
  for(const c of crews){
   const refs=extraCrewCards.get(c.id);if(!refs)continue;
   refs.badge.textContent=c.active?"Active":"Paused";refs.badge.className="crew-state"+(c.active?"":" inactive");
   refs.info.textContent="Level "+extraCrewLevel(c)+" · "+fmtT(c.produced||0)+" t dug · "+fmtT(mass(c.bucket))+" t in bucket · "+crewMoney(c.cash||0)+" revenue";
   refs.status.textContent=c.status||(c.claim?CLAIM_NAMES[c.claim]:"No claim assigned");
   refs.toggle.textContent=c.active?"Pause crew":"Activate crew";refs.toggle.disabled=!c.claim;
  }
 }
 function refreshRestoreList(){
  const el=$("restoreList");if(!el)return;
  const rows=Object.keys(CLAIM_NAMES).filter(k=>claimOwned(state,k)&&!claimRestored(state,k)&&k!==state.restoration?.claim).map(k=>({k,q:claimSurvey(state,k),ready:restorationReady(state,k)}));
  const active=state.restoration,restored=Object.keys(CLAIM_NAMES).filter(k=>claimOwned(state,k)&&claimRestored(state,k));
  const disabledReason=active?"Another restoration is active.":!state.dozer?"Requires a bulldozer.":!state.dozer.hired?"Hire a dozer operator first.":state.cash<RESTORE_PRICE?"Not enough cash.":"";
  // Rebuild only when the controls change; live counts and progress update in place so taps are not lost.
  const layout=JSON.stringify([rows.map(r=>[r.k,r.ready]),active?active.claim:null,restored,!!state.dozer,!!state.dozer?.hired,state.cash>=RESTORE_PRICE]);
  if(layout!==restoreLayout){
   restoreLayout=layout;restoreCards.clear();restoreActiveCard=null;
   const nodes=[];
   if(active){
    const pct=Math.round(clamp(active.elapsed/active.duration,0,1)*100);
    const card=crewCard("Restoring "+CLAIM_NAMES[active.claim],pct+"%","Dozer grading the worked-out site. Keep the dozer operator hired and active. Reclamation grant "+prodMoney(RESTORE_GRANT)+" pays when done.",true);
    const meter=document.createElement("div"),fill=document.createElement("span");meter.className="crew-meter";fill.style.width=pct+"%";meter.append(fill);card.append(meter);nodes.push(card);
    restoreActiveCard={badge:card.children[0].children[1],fill};
   }
   for(const r of rows){
    const card=crewCard(CLAIM_NAMES[r.k],r.ready?"Worked out":fmtT(r.q.available)+" t left",r.ready?"Closes this site permanently. Earn a "+prodMoney(RESTORE_GRANT)+" reclamation grant on completion."+(r.k==="goldClaim"?" Unlocks North Creek Gold.":""):"Mine down to "+fmtT(RESTORE_MIN_REMAINING)+" t or less to restore this site for a "+prodMoney(RESTORE_GRANT)+" grant.");
    const refs={badge:card.children[0].children[1],info:card.children[1],btn:null,why:null};
    if(r.ready){
     const btn=document.createElement("button");btn.className="action";btn.textContent="Restore site · "+prodMoney(RESTORE_PRICE);
     btn.disabled=!!active||!state.dozer||!state.dozer.hired||state.cash<RESTORE_PRICE;
     btn.onclick=()=>{const err=startRestoration(state,r.k);if(err){say(err);return;}dirty=true;dozerJob=null;dozerRetry=0;save(false);say(CLAIM_NAMES[r.k]+" restoration started. "+prodMoney(RESTORE_PRICE)+" paid; "+prodMoney(RESTORE_GRANT)+" grant on completion; dozer operator assigned.");refreshCrews(true);hud();};
     card.append(btn);refs.btn=btn;
     if(btn.disabled){const why=document.createElement("small");why.className="crew-detail";why.textContent=disabledReason;card.append(why);refs.why=why;}
    }
    restoreCards.set(r.k,refs);nodes.push(card);
   }
   if(restored.length)nodes.push(crewCard("Restored sites",restored.length+" complete",restored.map(k=>CLAIM_NAMES[k]).join(" · ")+" — closed to mining and safe ground. Reclamation grants paid: "+prodMoney(restored.length*RESTORE_GRANT)+(state.creekGold?" · North Creek Gold unlocked.":""),true));
   if(!nodes.length)nodes.push(crewCard("Site restoration","No owned claims","Buy a claim to restore it later."));
   el.replaceChildren(...nodes);
   return;
  }
  if(active&&restoreActiveCard){
   const pct=Math.round(clamp(active.elapsed/active.duration,0,1)*100);
   restoreActiveCard.badge.textContent=pct+"%";restoreActiveCard.fill.style.width=pct+"%";
  }
  for(const r of rows){
   const refs=restoreCards.get(r.k);if(!refs)continue;
   if(!r.ready){refs.badge.textContent=fmtT(r.q.available)+" t left";refs.info.textContent="Mine down to "+fmtT(RESTORE_MIN_REMAINING)+" t or less to restore this site.";}
  }
 }
 function refreshCrews(force=false){
  if(!$("crewPanel").open&&!force)return;
  const now=performance.now();if(!force&&now<crewRefreshAt)return;crewRefreshAt=now+1000;
  const assigned=activeClaim(state),fleet=allHaulers(state).sort((a,b)=>a.id-b.id);
  const claimRows=Object.keys(CLAIM_NAMES).filter(k=>claimOwned(state,k)).map(k=>[k,claimSurvey(state,k)]);
  const machineRows=[["Excavator 01",state.exHired,state.exAuto,"Assigned: "+CLAIM_NAMES[assigned]+" · "+fmtT(mass(state.bucket))+"/"+excavatorCapacity(state)+" t bucket",exStatus||"Planning work"]];
  if(state.dozer)machineRows.push(["Bulldozer 01",state.dozer.hired,state.dozer.auto,"Shared site preparation · "+fmtT(state.dozer.ripped||0)+" t ripped · "+fmtT(state.dozer.pushed||0)+" t pushed",dozerStatus]);
  if(state.loader)machineRows.push(["Loader 01",state.loader.hired,state.loader.auto,"Shared stockpile recovery · "+fmtT(mass(state.loader.cargo))+"/"+loaderCapacity(state)+" t bucket",loaderStatus]);
  const haulRows=fleet.map(v=>{
   const auto=v.active?state.auto:!!v.job,status=v.active?(state.auto?phaseLabel(autoPhase):"Driver paused"):v.job?phaseLabel(v.job.phase):v.hired?"Ready / queued":"Parked";
   const role=v.active?"Excavation loading assignment":v.job?.pickup?extraCrewName(v.job.pickup):v.job?.loaderService?"Stockpile service":"Shared haul fleet";
   const ledger=haulStats(state,v.id);
   return [haulerLabel(v.id,v.truck),v.hired,auto,role+" · "+fmtT(mass(v.load))+"/"+haulerCapacity(state,v.truck)+" t · "+(v.hired?status:"No driver hired"),fmtT(ledger.tons)+" t delivered · "+crewMoney(ledger.cash)+" direct sales"];
  });
  $("crewHired").textContent=String(machineRows.filter(m=>m[1]).length+fleet.filter(v=>v.hired).length+(state.crews||[]).length);
  $("crewSold").textContent=fmtT(state.sold)+" t";$("crewCash").textContent=crewMoney(state.cash);
  refreshRoadCard();refreshOperatorList();refreshExtraCrewsUI();refreshRestoreList();
  const snapshot=JSON.stringify([assigned,claimRows.map(([k,q])=>[k,fmtT(q.removed),fmtT(q.available)]),machineRows,haulRows]);
  if(!force&&snapshot===crewSnapshotKey)return;crewSnapshotKey=snapshot;
  const layout=JSON.stringify([assigned,claimRows.map(([k,q])=>[k,!!q.restored])]);
  if(layout!==crewClaimLayout){
   crewClaimLayout=layout;crewClaimCards.clear();
   $("crewClaims").replaceChildren(...claimRows.map(([k,q])=>{
    const current=assigned===k,card=document.createElement("div");card.className="crew-card"+(current?" current":"");
    const row=document.createElement("div");row.className="crew-row";
    const title=document.createElement("b"),btn=document.createElement("button");
    title.textContent=CLAIM_NAMES[k];btn.textContent=q.restored?"Restored":current?"Assigned":goldSite(k)?"Assign gold mining crew":"Assign crew";btn.disabled=current||!!q.restored;
    btn.onclick=()=>{if(k!==activeClaim(state)){changeWorkClaim(k);refreshCrews(true);}};
    row.append(title,btn);
    const meter=document.createElement("div"),fill=document.createElement("span");
    meter.className="crew-meter";meter.append(fill);
    meter.setAttribute("role","progressbar");meter.setAttribute("aria-label",CLAIM_NAMES[k]+" native material removed");
    const info=document.createElement("div");info.className="crew-detail";
    crewClaimCards.set(k,{meter,fill,info});card.append(row,meter,info);return card;
   }));
  }
  for(const [k,q] of claimRows){
   const {meter,fill,info}=crewClaimCards.get(k),pct=q.restored?100:Math.round(100*q.removed/Math.max(1,q.removed+q.available));
   fill.style.width=pct+"%";meter.setAttribute("aria-valuenow",String(pct));
   info.textContent=q.restored?"Restored to safe ground · closed to mining":fmtT(q.removed)+" t removed · "+fmtT(q.available)+" t native material left";
  }
  $("crewMachines").replaceChildren(...machineRows.map(([name,hired,auto,role,status])=>crewCard(name,!hired?"No operator":auto?"Active":"Paused",role+" · "+(hired&&auto?status:"Manual available"),auto)));
  $("crewHaulers").replaceChildren(...haulRows.map(([name,hired,auto,detail,sales])=>crewCard(name,!hired?"No driver":auto?"Active":"Standby / paused",detail+" · "+sales,auto)));
 }
 $("crews").onclick=()=>{resetTouch();keys.clear();held.clear();$("crewPanel").showModal();refreshCrews(true);};
 $("crewClose").onclick=()=>$("crewPanel").close();
 $("crewDealer").onclick=()=>{$("crewPanel").close();$("dealer").click();selectDealerTab("Fleet");};
 $("blastFace").onclick=()=>{
  const r=blastFace(state);
  if(r.error){$("blastInfo").textContent=r.error;return;}
  dirty=true;dozerRetry=loaderRetry=0;save(false);
  $("crewPanel").close();choose("watch");watchView();
  const y=ground(r.x,r.z);
  orbit.target.copyFromFloats(r.x,y,r.z);orbit.radius=24;
  say(fmtT(r.tons)+" t loosened for the dozer and loader.");
  if(!state.access?.reduceMotion)for(let i=0;i<6;i++)emitMaterial("scoop",{dirt:1},{x:r.x+Math.sin(i)*1.4,y:y+1,z:r.z+Math.cos(i)*1.4},i,y);
 };
 $("siteTravel").onclick=()=>{
  if(activeCareerGeneration()!==careerGeneration){dealerStatus("Reload the current career first.");return;}
  const name=state.site==="basin"?"the original quarry":"Willow Basin";
  if(!confirm("Move your fleet to "+name+(state.otherSite?" for free":" for $25,000")+"? This site will pause. Your equipment and cargo travel with you."))return;
  const next=travelCareer(state);if(!next)return;
  replaceCareer(next);
  if(!replacingCareer)dealerStatus("Could not save both sites. Your current quarry is unchanged.");
 };
 $("hud").dataset.vehicle=selected;
 if(state.site==="basin")$("buildVersion").textContent="BUILD 104 · WILLOW BASIN";
 $("crewWatch").onclick=()=>{$("crewPanel").close();choose("watch");};
$("reports").onclick=()=>{resetTouch();keys.clear();held.clear();$("reportPanel").showModal();reportPanelSnapshot="";refreshReports();};
$("reportClose").onclick=()=>$("reportPanel").close();
 
 $("goldFocus").onclick=()=>changeWorkClaim(goldSite(activeClaim(state))?"original":state.creekGold?"creekGold":"goldClaim");
 $("buyNorthClaim").onclick=()=>purchaseWorkClaim(buyNorthClaim,"northClaim");
 $("buySouthClaim").onclick=()=>purchaseWorkClaim(s=>buyNorthClaim(s,true),"southClaim");
$("buyDozer").onclick=()=>{const error=buyDozer(state,deliveryBayClear);if(error){dealerStatus(error);return}dirty=true;save(false);dealerStatus("Dozer delivered. Hire an operator or choose Dozer 01 for manual control.");selectDealerTab("Fleet");hud()};$("dozerSelect").onclick=()=>choose("dozer");
$("loaderSelect").onclick=()=>{if(state.loader)choose("loader");else $("dealer").click()};$("buyLoader").onclick=()=>{const error=buyLoader(state,deliveryBayClear);if(error){dealerStatus(error);return}dirty=true;save(false);dealerStatus("Loader delivered. Choose Loader 01 to drive.");$("dealerPanel").close();choose("loader");say("Loader delivered. Drive with the left joystick; lift and curl with the right.")};
 $("buyMineTruck").onclick=()=>{const error=purchaseMineTruck(state,deliveryBayClear);if(error){dealerStatus(error);return;}dirty=true;dockCheck=0;routeRetry=0;crewIdle=0;crewCooldown=0;crewSnapshot="";save(false);dealerStatus("32-tonne mining truck delivered. Hire its driver below or drive it yourself.");selectDealerTab("Fleet");hud();};
 $("buyHauler").onclick=()=>{const error=purchaseHauler(state,deliveryBayClear);if(error){dealerStatus(error);return}dirty=true;dockCheck=0;routeRetry=0;crewIdle=0;crewCooldown=0;crewSnapshot="";save(false);dealerStatus("Truck delivered to a safe parking bay. Current operators continue working. Hire its own driver below.");selectDealerTab("Fleet");hud()};
$("exSelect").onclick=()=>choose("ex");$("truckSelect").onclick=()=>selectManualHauler(state.haulerId);for(let i=1;i<MAX_HAULERS;i++){$("truckSelectAlt"+i).onclick=()=>selectManualHauler(Number($("truckSelectAlt"+i).dataset.haulerId));}$("watchSelect").onclick=()=>choose("watch");$("resumeFleet").onclick=()=>{yieldRampWork();fleetRoutes.clear();exFaceSearch=null;activeDockSearch=null;resumeWorld();if(state.exHired)state.exAuto=true;if(state.hired)state.auto=true;if(state.dozer?.hired){state.dozer.auto=true;dozerJob=null;dozerRetry=0;}if(state.loader?.hired){state.loader.auto=true;loaderJob=null;loaderRetry=0;}exPhase="plan";exJob=null;exDelay=0;exRoute=null;autoPhase="wait";dockTarget=null;dockCheck=0;truckRoute=null;sendRequested=false;routeRetry=0;crewIdle=0;crewCooldown=0;crewSnapshot="";dirty=true;choose("watch");$("optionsPanel").close();save(false);};$("sendTruck").onclick=()=>{if(state.auto&&autoPhase==="wait"&&mass(state.load)>.01){sendRequested=true;say("Partial load dispatch requested; waiting for bucket to clear.");}};$("camera").onclick=toggleCamera;$("auto").onclick=autoToggle;$("autoEx").onclick=toggleEx;$("autoDozer").onclick=toggleDozer;$("autoLoader").onclick=toggleLoader;$("hireLoader").onclick=()=>{toggleLoader();dealerStatus()};$("hireDozer").onclick=()=>{toggleDozer();dealerStatus()};for(const id of ["sensitivity","cameraSensitivity"]){const slider=$(id);slider.oninput=()=>{state[id]=Number(slider.value);$(id+"Value").textContent=state[id]+"%";dirty=true;if(id==="cameraSensitivity")applyCameraSensitivity();};slider.onchange=()=>save(false);}$("save").onclick=()=>{save();$("optionsMessage").textContent=$("message").textContent};$("reset").onclick=()=>{if(confirm("Reset this quarry and all progress?"))replaceCareer();};
function refreshGoals(){
 const goals=goalsFor(state),rows=goals.map(g=>{
  const li=document.createElement("li"),info=document.createElement("div"),title=document.createElement("b"),text=document.createElement("span");
  li.className=g.done?"done":"";
  title.textContent=(g.done?"✓ ":"")+g.title;info.append(title);
  if(!g.done){const hint=document.createElement("small");hint.textContent=g.detail;info.append(hint);}
  text.textContent=g.text;li.append(info,text);return li;
 });
 $("goalList").replaceChildren(...rows);
}
function refreshGoalHud(){
 const goals=goalsFor(state),next=goals.find(g=>!g.done),title=next?next.title:"All goals complete",text=next?next.text:"";
 if($("goalTitle").textContent!==title)$("goalTitle").textContent=title;
 if($("goalProgress").textContent!==text)$("goalProgress").textContent=text;
 const pointer=next?goalPointer(state,selected):null;
 const where=pointer?(pointer.distance<1.5?pointer.label+" · here":pointer.label+" · "+Math.round(pointer.distance)+" m "+pointer.compass):"";
 if($("goalDistance")&&$("goalDistance").textContent!==where)$("goalDistance").textContent=where;
 if($("guidePanel").open)refreshGoals();
}
function refreshContract(){
 const v=contractView(state),focused=state.contract?.focus===true;
 if($("contractTitle").textContent!=="#"+v.number+" · "+v.title)$("contractTitle").textContent="#"+v.number+" · "+v.title;
 const line=fmtT(v.progress)+" / "+fmtT(v.target)+" t · reward "+prodMoney(v.reward)+(focused?" · extra crews focused":"");
 if($("contractProgress").textContent!==line)$("contractProgress").textContent=line;
 const pick=$("contractPick");
 if(pick){if(pick.value!==v.id)pick.value=v.id;pick.disabled=v.done;}
 const focus=$("contractFocus");
 if(focus){const label="Focus extra crews: "+(focused?"on":"off");if(focus.textContent!==label)focus.textContent=label;focus.setAttribute("aria-pressed",String(focused));if(focus.classList)focus.classList.toggle("active",focused);}
 const btn=$("contractClaim");btn.hidden=!v.done;btn.disabled=!v.done;if(v.done)btn.textContent="Claim "+prodMoney(v.reward);
}
function refreshCoach(){
 const el=$("coach");if(!el)return;
 const c=coachView(state);
 if(c.hidden||c.done){el.hidden=true;return;}
 el.hidden=false;
 $("coachStep").textContent="STEP "+c.number+" OF "+c.total;
 $("coachTitle").textContent=c.title;
 $("coachText").textContent=c.text;
}
let reportPanelSnapshot="";
function refreshReports(){
 if(!$("reportPanel").open)return;
 const sh=state.shift||{},env=environmentFor(state);
 const snap=JSON.stringify([sh,state.shiftNumber,state.history,env.label]);
 if(snap===reportPanelSnapshot)return;reportPanelSnapshot=snap;
 $("shiftCurrent").textContent="Shift "+(state.shiftNumber||1)+" · "+formatDuration(sh.seconds||0)+" of "+formatDuration(SHIFT_SECONDS)+" · "+env.label;
 $("reportTons").textContent=fmtT(sh.tons||0)+" t";
 $("reportCash").textContent=prodMoney(Math.round(sh.cash||0));
 $("reportGold").textContent=fmtT(sh.gold||0)+" g";
 const rows=(state.history||[]).map(r=>{
  const card=document.createElement("div");card.className="crew-card";
  const row=document.createElement("div");row.className="crew-row";
  const title=document.createElement("b"),right=document.createElement("span");right.className="crew-state";
  title.textContent="Shift "+r.number+" · "+(r.duration||formatDuration(r.seconds||SHIFT_SECONDS));right.textContent=fmtT(r.tons||0)+" t";
  row.append(title,right);
  const detail=document.createElement("div");detail.className="crew-detail";
  detail.textContent=prodMoney(Math.round(r.cash||0))+" revenue · "+fmtT(r.dirt||0)+" t topsoil · "+fmtT(r.ore||0)+" t iron · "+fmtT(r.gravel||0)+" t gold gravel"+(r.gold?" · "+fmtT(r.gold)+" g gold":"");
  card.append(row,detail);return card;
 });
 if(!rows.length){const p=document.createElement("p");p.className="dealer-note";p.textContent="No completed shifts yet. The first report closes after 3 minutes of work.";$("shiftList").replaceChildren(p);}
 else $("shiftList").replaceChildren(...rows);
}
$("contractClaim").onclick=()=>{
 const done=contractView(state),err=claimContract(state);
 if(err){say(err);return;}
 dirty=true;save(false);soundCue("chime");say("Contract complete. "+prodMoney(done.reward)+" added. Next: "+contractView(state).title+".");
 hud();
};
$("contractPick").onchange=()=>{
 const before=contractView(state),err=chooseContract(state,$("contractPick").value);
 if(err){say(err);$("contractPick").value=before.id;return;}
 dirty=true;save(false);say("Contract changed to "+contractView(state).title+(state.contract.focus?" Extra crews follow it.":"."));hud();
};
$("contractFocus").onclick=()=>{
 const on=state.contract?.focus!==true,err=setContractFocus(state,on);
 if(err){say(err);return;}
 dirty=true;save(false);const order=contractView(state),hasSource=Object.keys(CLAIM_NAMES).some(k=>claimMaterialLeft(state,k,order.material));
 say(!on?"Extra crews focus off.":hasSource?"Extra crews follow "+order.title+" when active.":"Focus is on. No owned claim can supply "+order.title+" yet.");
 hud();
};
$("coachHide").onclick=()=>{state.coach.hidden=true;dirty=true;save(false);refreshCoach();};
$("coachRestart").onclick=()=>{state.coach={step:0,done:false,hidden:false};updateCoach(state);dirty=true;save(false);say("First-job tips restarted in the work order panel.");$("guidePanel").close();hud();};
let productionNow=null,productionKey="";
function refreshProduction(){
 const hint=productionHint(state,{exPhase,exStatus,autoPhase,selected});
 productionNow=hint;
 const key=[hint.key,hint.status,hint.detail,hint.label,hint.tab,hint.target,hint.action].join("|");
 if(key===productionKey)return;productionKey=key;
 $("prodStatus").textContent=hint.status;$("prodDetail").textContent=hint.detail;
 const button=$("prodAction");button.hidden=!hint.action;button.textContent=hint.action?hint.label:"";
 $("productionNow").classList.toggle("alert",hint.key!=="steady"&&hint.key!=="complete");
}
function followProductionHint(){
 const hint=productionNow;if(!hint?.action)return;
 resetTouch();keys.clear();held.clear();
 if(hint.action==="dealer"){dealerStatus();$("dealerPanel").showModal();selectDealerTab(hint.tab)}
 else{$("optionsPanel").showModal();selectOptionsTab(hint.tab)}
 const target=$(hint.target);
 if(target&&target.scrollIntoView)requestAnimationFrame(()=>{
  target.scrollIntoView({block:"center",inline:"nearest"});target.classList.add("hintTarget");
  setTimeout(()=>target.classList.remove("hintTarget"),2600);
 });
}
$("prodAction").onclick=followProductionHint;
$("menuToggle").onclick=()=>{
 const open=$("hud").classList.toggle("expanded");
 $("menuToggle").textContent=open?"Close":"Menu";
 $("menuToggle").setAttribute("aria-expanded",String(open));
 placeMinimap(true);
};
$("mapToggle").onclick=()=>{
 const open=$("hud").classList.toggle("show-map");
 $("mapToggle").classList.toggle("active",open);
 $("mapToggle").setAttribute("aria-pressed",String(open));placeMinimap(true);
};
$("barToggle").onclick=()=>{
 const hidden=$("fleetBar").classList.toggle("minimized");
 $("barToggle").textContent=hidden?"Show bar":"Hide bar";
 $("barToggle").setAttribute("aria-expanded",String(!hidden));
 placeMinimap(true);
};
function showWorkOrder(open){
 $("sitePanel").classList.toggle("collapsed",!open);

 $("panelToggle").textContent=open?"Hide":"Work order";
 $("panelToggle").setAttribute("aria-expanded",String(open));
}
showWorkOrder(false);
$("panelToggle").onclick=()=>showWorkOrder($("sitePanel").classList.contains("collapsed"));
function placeMinimap(force=false){
 const box=$("minimapBox"),header=document.querySelector("#hud header");
 if(!box||!header)return;
 const top=Math.round(header.getBoundingClientRect().bottom+6),topPx=top+"px";
 if(box.style.top!==topPx)box.style.top=topPx;
 const footer=document.querySelector("#hud footer"),fr=footer&&footer.getBoundingClientRect?footer.getBoundingClientRect():null;
 const limit=fr&&fr.height>0?fr.top:Infinity;
 const key=top+"|"+limit+"|"+innerWidth;
 if(force||box._mapFitKey!==key){
  const height=Number(box.offsetHeight)||0;
  const fits=limit===Infinity||top+height<=limit+.5;
  box.style.visibility=fits?"":"hidden";
  box.setAttribute("aria-hidden",String(!fits));
  box._mapFitKey=key;
 }
}
function openGuide(){$("guidePanel").showModal();refreshGoals();}
$("guide").onclick=()=>{resetTouch();keys.clear();held.clear();openGuide();};
$("guideClose").onclick=()=>$("guidePanel").close();
$("exportSave").onclick=()=>{
 const text=JSON.stringify(state);
 $("saveText").value=text;$("saveBox").hidden=false;$("saveText").focus();$("saveText").select();
 const note="Save shown below and selected. Copy the text and keep it safe.";
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(()=>{$("optionsMessage").textContent="Save copied to the clipboard. Keep the text safe."}).catch(()=>{$("optionsMessage").textContent=note;});
 else $("optionsMessage").textContent=note;
};
$("importSave").onclick=()=>{$("saveBox").hidden=false;$("saveText").value="";$("saveText").focus();$("optionsMessage").textContent="Paste your saved text below, then press Load this save.";};
$("loadSave").onclick=()=>{
 let saved;
 try{saved=parseSave($("saveText").value)}catch(e){$("optionsMessage").textContent=e.message;return;}
 if(!confirm("Load this save? It replaces your current quarry."))return;
 replaceCareer(saved);
};
$("downloadSave").onclick=()=>{
 const text=JSON.stringify(state),name=saveFileName(new Date());
 $("saveText").value=text;$("saveBox").hidden=false;
 try{
  const blob=new Blob([text],{type:"application/json"}),url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download=name;link.style.display="none";document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  $("optionsMessage").textContent="Save file downloaded: "+name;
 }catch(e){$("optionsMessage").textContent="Download failed. Copy the save text below instead.";}
};
$("importFile").onclick=()=>{const input=$("saveFile");if(!input)return;input.value="";input.click();};
$("saveFile").onchange=async()=>{
 const input=$("saveFile"),file=input.files&&input.files[0];if(!file)return;
 $("saveBox").hidden=false;
 try{
  if(file.size>2000000)throw Error("That file is too large to be a Living Mine save.");
  const text=await file.text();parseSave(text);
  $("saveText").value=text;$("saveText").focus();$("saveText").select();
  $("optionsMessage").textContent="Save file \""+file.name+"\" read into the box. Press Load this save to apply it.";
 }catch(e){$("optionsMessage").textContent=e.message||"Could not read that save file.";}
};
// Shared travel limits leave a usable bypass around both pit edges and the stockpile.
function withinTravelBounds(x,z){return x>=-39&&x<=56&&Math.abs(z)<=33&&!(x<-29&&z>5&&z<18);}
function canDrive(x,z,from){
 if(!withinTravelBounds(x,z))return false;
 const others=[state.ex,state.truck,...parkedEquipment(state)].filter(o=>o!==from);
 if(others.some(o=>dist({x,z},o)<Math.min(3.6,dist(from,o))))return false;
 const h=ground(x,z),dx=x-from.x,dz=z-from.z,len=Math.hypot(dx,dz)||1;
 const ahead=ground(x+dx/len,z+dz/len);
 return h>-3&&Math.abs(h-ground(from.x,from.z))<.45&&Math.abs(ahead-h)<.95;
}
function advance(o,dx,dz){const nx=o.x+dx,nz=o.z+dz;if(canDrive(nx,nz,o)){o.x=nx;o.z=nz;dirty=true;return true}return false}
function safeSegment(a,b,other,mover=a,extra=[]){
 const d=dist(a,b);if(d<1e-8)return true;
 const parked=[...parkedEquipment(state),...extra].filter(o=>o!==mover&&o!==other).map(o=>({truck:o,initial:dist(a,o)}));
 const n=Math.ceil(d/.35),dx=(b.x-a.x)/d,dz=(b.z-a.z)/d,initial=dist(a,other);
 let prev=a;
 for(let i=1;i<=n;i++){
  const p={x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n},y=ground(p.x,p.z);
  if(!withinTravelBounds(p.x,p.z)||y<=-3||dist(p,other)<Math.min(3.6,initial)-1e-6||Math.abs(y-ground(prev.x,prev.z))>=.4||Math.abs(ground(p.x+dx,p.z+dz)-y)>=.75)return false;
  if(parked.some(v=>dist(p,v.truck)<Math.min(3.6,v.initial)-1e-6))return false;
  prev=p;
 }
 return true;
}
// All machines share a short routing budget so blocked lanes cannot stall rendering.
let routingDeadline=Infinity;
const routeBudgetExhausted=()=>performance.now()>=routingDeadline;
function routeBetween(start,end,other,mover=start,extra=[]){
 if(routeBudgetExhausted())return null;
 const deadline=Math.min(routingDeadline,performance.now()+6);
 const parked=[...parkedEquipment(state),...extra].filter(o=>o!==mover&&o!==other);
 const obstacles=[other,...parked];
 const clear=(a,b)=>{
  const d=dist(a,b);if(d<1e-8)return true;
  const n=Math.ceil(d/.35),dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
  const minimum=obstacles.map(o=>Math.min(3.6,dist(a,o))-1e-6);
  let prevY=ground(a.x,a.z);
  for(let i=1;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n,y=ground(x,z);
   if(!withinTravelBounds(x,z)||y<=-3||Math.abs(y-prevY)>=.4||Math.abs(ground(x+dx,z+dz)-y)>=.75)return false;
   for(let j=0;j<obstacles.length;j++)if(Math.hypot(x-obstacles[j].x,z-obstacles[j].z)<minimum[j])return false;
   prevY=y;
  }
  return true;
 };
 if(!withinTravelBounds(end.x,end.z)||ground(end.x,end.z)<=-3||
    obstacles.some(o=>dist(end,o)<Math.min(3.6,dist(start,o))-1e-6))return null;
 if(state.pitRamp?.exit&&mover!==state.ex){
  const inPit=p=>p.x>=11&&p.x<=21&&Math.abs(p.z)<=4;
  const outbound=inPit(start)&&end.x<3, inbound=start.x<3&&inPit(end);
  if(outbound||inbound){
   for(const z of [-2,2,0].sort((a,b)=>Math.abs((outbound?start.z:end.z)-a)-Math.abs((outbound?start.z:end.z)-b))){
    if(performance.now()>=deadline)break;
    for(const rim of (outbound?[21,-21]:[0])){
     const path=outbound?[{x:21,z},{x:31,z},{x:32,z:rim},{x:end.x,z:rim},{...end}]:[{x:1,z},{x:11,z},{...end}];
     if(path.every((p,i)=>clear(i?path[i-1]:start,p)))return path;
    }
   }
  }
 }
 if(clear(start,end))return [{x:end.x,z:end.z}];
 if(state.pitRamp?.complete&&(start.x>=3&&start.x<=21||end.x>=3&&end.x<=21)){
  for(const z of [-2,2,0]){
   const path=[{x:start.x,z},{x:end.x,z},{...end}];
   if(path.every((p,i)=>clear(i?path[i-1]:start,p)))return path;
  }
 }
  // Fast perimeter detours bypass long dug faces and steep bench risers instead of searching through them.
  // Short cross-country lanes are tried before the long outer ring.
  if(Math.max(start.x,end.x)>18&&dist(start,end)>12){
   const candidates=[-24,24,-30,30,-32,32].sort((a,b)=>Math.abs(start.z-a)+Math.abs(end.z-a)-Math.abs(start.z-b)-Math.abs(end.z-b));
   for(const z of candidates){
    if(performance.now()>=deadline)break;
    const path=[{x:start.x,z},{x:end.x,z},{x:end.x,z:end.z}];
    if(path.every((p,i)=>clear(i?path[i-1]:start,p)))return path;
   }
   const outer=[46,51,55].sort((a,b)=>Math.abs(start.x-a)+Math.abs(end.x-a)-Math.abs(start.x-b)-Math.abs(end.x-b));
   for(const x of outer){if(performance.now()>=deadline)break;const path=[{x,z:start.z},{x,z:end.z},{x:end.x,z:end.z}];if(path.every((p,i)=>clear(i?path[i-1]:start,p)))return path;}
  }
 const key=(x,z)=>x+","+z,open=[],seen=new Map(),closed=new Set();
 const less=(a,b)=>a.f<b.f||(a.f===b.f&&a.h<b.h);
 function push(node){let i=open.length;open.push(node);while(i){const p=(i-1)>>1;if(!less(open[i],open[p]))break;[open[i],open[p]]=[open[p],open[i]];i=p;}}
 function pop(){const top=open[0],last=open.pop();if(open.length){open[0]=last;let i=0;for(;;){const l=i*2+1,r=l+1;let m=i;if(l<open.length&&less(open[l],open[m]))m=l;if(r<open.length&&less(open[r],open[m]))m=r;if(m===i)break;[open[i],open[m]]=[open[m],open[i]];i=m;}}return top;}
 function add(x,z,g,parent){const k=key(x,z),old=seen.get(k);if(old&&old.g<=g)return;const h=dist({x,z},end),node={x,z,g,h,f:g+1.18*h,parent,k};seen.set(k,node);push(node)}
 for(let x=Math.floor(start.x)-1;x<=Math.ceil(start.x)+1;x++)for(let z=Math.floor(start.z)-1;z<=Math.ceil(start.z)+1;z++)if(clear(start,{x,z}))add(x,z,dist(start,{x,z}),null);
 let expanded=0;
 while(open.length&&expanded<650&&performance.now()<deadline){
  const p=pop();if(closed.has(p.k)||seen.get(p.k)!==p)continue;closed.add(p.k);expanded++;
  if(dist(p,end)<=2&&clear(p,end)){const path=[{x:end.x,z:end.z}];for(let q=p;q;q=q.parent)path.unshift({x:q.x,z:q.z});
   // Remove grid zigzags only on clear hauler segments within the routing budget.
   if(mover===state.truck){
    for(let i=0;i+1<path.length&&performance.now()<deadline;i++){
     const from=i?path[i-1]:start;
     for(let j=Math.min(i+8,path.length-1);j>i&&performance.now()<deadline;j--){
      if(clear(from,path[j])){path.splice(i,j-i);break}
     }
    }
   }
   return path;
  }
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
   const x=p.x+dx,z=p.z+dz;if(!withinTravelBounds(x,z)||closed.has(key(x,z)))continue;
   const cost=p.g+Math.hypot(dx,dz)*(Terrain.onRoad(x,z)?1:1.14)+2*Math.abs(ground(x,z)-ground(p.x,p.z));
   if((seen.get(key(x,z))?.g??Infinity)>cost&&clear(p,{x,z}))add(x,z,cost,p);
  }
 }
 return null;
}
function followRoute(o,route,dt,speed,turnRate){
 while(route.length&&dist(o,route[0])<.035)route.shift();
 if(!route.length)return "arrived";
 const p=route[0],d=dist(o,p),yaw=Math.atan2(p.x-o.x,p.z-o.z),delta=angleDelta(o.yaw,yaw);
 o.yaw+=clamp(delta,-dt*turnRate,dt*turnRate);dirty=true;
 if(Math.abs(delta)>.06)return "turning";
 const step=Math.min(d,dt*speed);
 return advance(o,(p.x-o.x)/d*step,(p.z-o.z)/d*step)?"moving":"blocked";
}
function addClaimStands(positions,key){
 const b=claimBounds(state,key);
 for(let x=b.x0-2;x<=b.x1+2;x+=2)for(const z of [b.z0-2,b.z1+2])if(withinTravelBounds(x,z))positions.push({x,z});
 for(let z=b.z0;z<=b.z1;z+=2)for(const x of [b.x0-2,b.x1+2])if(withinTravelBounds(x,z))positions.push({x,z});
 for(let x=b.x0+2;x<b.x1;x+=4)for(let z=b.z0+2;z<b.z1;z+=2){
  const h=ground(x,z);if(h>-2.9&&h-Terrain.sample(state,x,z,true)<.2)positions.push({x,z});
 }
}
function addGoldStands(positions){if(state.goldClaim)addClaimStands(positions,"goldClaim");}
function addReserveStands(positions){
 for(const key of ["northClaim","southClaim","neReserve","seReserve","goldClaim","creekGold"])if(claimOwned(state,key))addClaimStands(positions,key);
}
function addPreparedStands(positions){
 const key=activeClaim(state);
 if(key!=="original"){
  if(claimAccessRecord(state,key)?.complete){
   const g=Terrain.claimRampGeometry(state,key);
   for(const q of [6,7,8])for(const side of [-1,0,1])positions.push({...g.point(q,side),interior:true});
  }
  addClaimStands(positions,key);return;
 }
 for(let x=5;x<=21;x+=4)for(let z=-10;z<=10;z+=2){
  const h=ground(x,z);if(h>-2.9&&h-Terrain.sample(state,x,z,true)<.2)positions.push({x,z});
 }
}
const PRODUCTIVE_SCOOP=2.5, REPOSITION_SCOOP=2, WEAK_SCOOP=2;
let exWeakScoops=0,exFreshRetry=0,exFaceSearch=null;
function findWorkStand(requireDig,currentYield=0){
 const e=state.ex,t=state.truck,positions=[];
 for(const x of [-2,0,2])for(let z=-12;z<=12;z+=2)positions.push({x,z});
 for(const z of [-13,-12,12,13])for(let x=4;x<=22;x+=2)positions.push({x,z});
 if(activeClaim(state)!=="original")positions.length=0;
 let fallbackRoute=null,fallbackTons=0;
 const minimum=Math.max(1.25,Math.min(PRODUCTIVE_SCOOP,currentYield+.5));
 addPreparedStands(positions);positions.sort((a,b)=>dist(e,a)-dist(e,b));
 for(const p of positions){if(routeBudgetExhausted())break;
  if(dist(e,p)<1.5||dist(p,t)<3.8||parkedEquipment(state).some(o=>dist(p,o)<3.8))continue;
  const y=ground(p.x,p.z);
  if(y<=-3||[[-1,0],[1,0],[0,1],[0,-1]].some(([dx,dz])=>Math.abs(ground(p.x+dx,p.z+dz)-y)>.4))continue;
  const route=routeBetween(e,p,t);if(!route)continue;
  const next={...e,...p};
  const dock=state.auto?findDock(next):null;
  if(state.auto&&!dock)continue;
  if(requireDig){
   const preview={...state,ex:next,truck:dock||t};
   const job=planDig(preview,y);if(!job||job.tons<minimum)continue;
   // Prefer productive faces; remember a materially better fallback.
   if(job.tons<PRODUCTIVE_SCOOP){if(job.tons>fallbackTons){fallbackTons=job.tons;fallbackRoute=route;}continue;}
  }
  return route;
 }
 return fallbackRoute;
}
// Spread candidate routing, docking and yield checks across frames.
 function startFreshFace(currentYield){
  const e=state.ex,positions=[];
  if(state.pitRamp?.complete)for(const x of [12,14,16,18,20])for(const z of [-2,0,2])positions.push({x,z,interior:true});
  for(const x of [-2,0,2,25.5,27.5])for(let z=-12;z<=12;z+=2)positions.push({x,z});
  for(const z of [-15,-13,-12,12,13,15])for(let x=4;x<=24;x+=2)positions.push({x,z});
  if(activeClaim(state)!=="original")positions.length=0;addPreparedStands(positions);positions.sort((a,b)=>Number(!!b.interior)-Number(!!a.interior)||dist(e,a)-dist(e,b));
  exFaceSearch={positions,index:0,stage:"route",candidate:null,best:null,minimum:Math.max(REPOSITION_SCOOP,Math.min(PRODUCTIVE_SCOOP,currentYield+.5))};
 }
 function stepFreshFace(){
  const j=exFaceSearch,e=state.ex,t=state.truck;
  if(!j)return {done:true,route:null};
  if(routeBudgetExhausted())return {done:false};
  if(j.stage==="route"){
   while(j.index<j.positions.length){
    const p=j.positions[j.index++];
    if(dist(e,p)<1.5||[t,...parkedEquipment(state)].some(o=>dist(p,o)<3.8))continue;
    const y=ground(p.x,p.z);
    if(y<=-3||[[-1,0],[1,0],[0,1],[0,-1]].some(([dx,dz])=>Math.abs(ground(p.x+dx,p.z+dz)-y)>.4))continue;
    const route=routeBetween(e,p,t);
    if(route){j.candidate={next:{...e,...p},y,route};j.stage="dock";}
    return {done:false};
   }
   return {done:true,route:j.best?.route||null};
  }
  if(j.stage==="dock"){
   const p=j.candidate;
   p.dock=state.auto?findDock(p.next):t;
   if(!p.dock||!planDump({...state,ex:p.next,truck:p.dock},p.y,ground(p.dock.x,p.dock.z))){j.stage="route";return {done:false};}
   j.stage="yield";return {done:false};
  }
  const p=j.candidate;
  const job=planDig({...state,ex:p.next,truck:p.dock,bucket:{dirt:0,ore:0}},p.y);
  j.stage="route";
  if(job&&job.tons>=PRODUCTIVE_SCOOP)return {done:true,route:p.route};
  if(job&&job.tons>=j.minimum&&(!j.best||job.tons>j.best.tons))j.best={route:p.route,tons:job.tons};
  return {done:false};
 }
function firmTruckPad(p){
  const y=ground(p.x,p.z);if(!withinTravelBounds(p.x,p.z)||y<=-3)return false;
  for(const dx of [-1.4,0,1.4])for(const dz of [-2.2,0,2.2]){
   const x=p.x+dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw),z=p.z-dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw);
   // Reject unstable loose piles, not an entire mining lease.
   if(ground(x,z)-Terrain.sample(state,x,z,true)>.25)return false;
   if(Math.abs(ground(x,z)-y)>.25)return false;
  }return true;
 }
 function recoveryPad(t=state.truck){
  const e=state.ex,pads=[];
  // Recovery service can lift the truck out of an inaccessible pit.
  // Prefer firm, clear pads on the haul-road side of the quarry.
  for(let x=-14;x<=-4;x+=2)for(let z=-10;z<=10;z+=2)pads.push({x,z,yaw:Math.PI/2});
  pads.sort((a,b)=>dist(a,t)-dist(b,t));
  for(const p of pads){if(routeBudgetExhausted())break;
   if(!firmTruckPad(p)||[e,...parkedEquipment(state)].some(o=>dist(p,o)<5))continue;
   if(routeBetween(p,approachPad,e,t))return p;
  }
  return null;
 }
 function recoverHauler(automatic=false){
  const t=state.truck,p=recoveryPad();
  if(!p){recoveryNeeded=true;recoveryCooldown=5;say("No clear recovery pad. Move other equipment clear first.");return false}
  Object.assign(t,p,{tip:0});recoveryNeeded=false;recoveryCooldown=5;routeRetry=0;autoPhase="wait";dockTarget=null;dockCheck=0;driveBlocked=0;truckRoute=null;
  exPhase="plan";exJob=null;exDelay=0;exRoute=null;sendRequested=false;flowActive=false;dirty=true;
  save(false);hud();say(haulerName(state.haulerId)+(automatic?" automatically recovered":" recovered to firm ground")+" — cargo retained.");return true;
 }
 function requestRecovery(){
  if(!confirm("Recover "+haulerName(state.haulerId)+" to firm ground? All cargo and progress will be retained."))return;
  if(recoverHauler()){yieldRampWork();resumeWorld();$("optionsPanel").close();}
  else $("optionsMessage").textContent="No clear recovery pad. Move other equipment clear first.";
 }
 $("requestRamp").onclick=()=>{
 const key=activeClaim(state);
 if(key==="original"){
  if(Terrain.validateRampFlags(state))dirty=true;
  if(state.pitRamp?.exit){$("optionsMessage").textContent="Both ramps ready: PIT ACCESS west, PIT EXIT east.";return;}
 }else if(claimAccessRecord(state,key)?.complete&&Terrain.claimRampReady(state,key)){
  $("optionsMessage").textContent=CLAIM_NAMES[key]+" entrance ready.";return;
 }
 if(Terrain.passable(state,key,key==="original"&&!!state.pitRamp?.complete)){
  $("optionsMessage").textContent="The approach is already driveable. No grading needed.";return;
 }
 if(!state.exHired){$("optionsMessage").textContent="Hire an excavator operator first.";return;}
 if(key==="original")state.rampRequested=true;else {const r=claimAccessRecord(state,key,true);r.complete=false;r.steps=0;r.requested=true;}state.exAuto=true;exPhase="plan";exJob=null;exFaceSearch=null;exRoute=null;exDelay=0;rampRetry=0;rampClearJob=null;dirty=true;choose("watch");
 $("optionsPanel").close();say("Ramp crew assigned — clearing the site and grading actual terrain.");save(false);
};
$("recoverTruck").onclick=requestRecovery;$("quickRecover").onclick=requestRecovery;
 function dockCandidates(e=state.ex){
 const t=state.truck,base=ground(e.x,e.z),options=[];
 const check=(x,z,yaw)=>{
  if(!withinTravelBounds(x,z)||Math.hypot(x-e.x,z-e.z)<3.8||parkedEquipment(state).some(o=>dist({x,z},o)<3.8))return;
  const y=ground(x,z);
   if(!firmTruckPad({x,z,yaw}))return;
  const candidate={x,z,yaw,tip:0,miningTruck:t.miningTruck===true};
  if(!planDump({...state,ex:e,truck:candidate},base,y))return;
  const d=dist(t,candidate);
  options.push({...candidate,score:d+.12*Math.abs(angleDelta(t.yaw,yaw))});
 };
 for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])check(loading.x,loading.z,yaw);
 for(const radius of [4.2,5.2,6.2])for(let i=0;i<16;i++){const a=i*Math.PI/8;for(const yaw of [a,a+Math.PI/2])check(e.x+Math.sin(a)*radius,e.z+Math.cos(a)*radius,yaw)}
 for(let x=-3;x<=22;x+=1.5)for(const yaw of [Math.PI/2,-Math.PI/2])check(x,14,yaw);
 options.sort((a,b)=>a.score-b.score);return options;
 }
 function findDock(e=state.ex,rescue=false){const t=state.truck;for(const p of dockCandidates(e).slice(0,rescue?32:24)){if(routeBudgetExhausted())break;if((rescue||safeSegment(t,p,e)||routeBetween(t,p,e))&&routeBetween(p,approachPad,e))return p;}return null;}
 // Retain active-hauler dock candidates across frames instead of restarting after a routing timeout.
 let activeDockSearch=null;
 function stepActiveDock(){
  const e=state.ex,t=state.truck,key=[state.haulerId,e.x.toFixed(1),e.z.toFixed(1),t.x.toFixed(1),t.z.toFixed(1)].join(":");
  if(!activeDockSearch||activeDockSearch.key!==key){activeDockSearch={key,options:dockCandidates(e),i:0,outbound:null};return {pending:true};}
  const j=activeDockSearch;if(routeBudgetExhausted())return {pending:true};
  if(j.outbound){const p=j.outbound;j.outbound=null;const exit=routeBetween(p,approachPad,e);if(exit){activeDockSearch=null;return {dock:p};}return {pending:true};}
  if(j.i>=j.options.length){activeDockSearch=null;return {dock:null};}
  const p=j.options[j.i++];if(parkedEquipment(state).some(o=>dist(p,o)<3.8))return {pending:true};
  if(safeSegment(t,p,e)||routeBetween(t,p,e))j.outbound=p;
  return {pending:true};
 }
function recoverCrew(){
 const e=state.ex,t=state.truck,stands=[];
 for(let z=-12;z<=12;z+=2)for(const x of [-2,0,1.5])stands.push({x,z});
 for(let x=4;x<=22;x+=2)for(const z of [-12,-13,12,13])stands.push({x,z});
 if(activeClaim(state)!=="original")stands.length=0;addPreparedStands(stands);stands.sort((a,b)=>dist(e,a)-dist(e,b));
 let fallback=null,choice=null;
 for(const p of stands){if(routeBudgetExhausted())break;
  if(parkedEquipment(state).some(o=>dist(p,o)<4.5))continue;
  const y=ground(p.x,p.z);
  if(y<=-3||[[-1.5,0],[1.5,0],[0,1.5],[0,-1.5]].some(([dx,dz])=>Math.abs(ground(p.x+dx,p.z+dz)-y)>.35))continue;
  const next={...e,...p},dock=findDock(next,true);
  if(!dock)continue;
  const pair={next,dock};
  if(!fallback)fallback=pair;
  // Probe with an empty bucket even when the real bucket is loaded.
  const job=planDig({...state,ex:next,truck:dock,bucket:{dirt:0,ore:0}},y);
  if(job&&job.tons>.3){choice=pair;break}
 }
 choice=choice||fallback;
 if(!choice){say("Crew recovery: no safe loading area remains. Move parked equipment clear.");return false}
 Object.assign(e,choice.next,{lift:3.5,reach:2.7,curl:2.2,slew:0});
 Object.assign(t,choice.dock,{tip:0});
 if(state.exHired)state.exAuto=true;if(state.hired)state.auto=true;
 exPhase="plan";exJob=null;exDelay=0;exRoute=null;autoPhase="wait";dockTarget=null;dockCheck=0;driveBlocked=0;truckRoute=null;routeRetry=0;recoveryNeeded=false;recoveryCooldown=5;crewIdle=0;crewCooldown=90;crewSnapshot="";
 sendRequested=mass(state.load)>.01&&!mass(state.bucket)&&!planDig(state,ground(e.x,e.z));flowActive=false;dirty=true;
 save(false);say("Crew recovered together — all cargo, cash and terrain retained.");return true;
}
function crewWatchdog(dt){
 if(!state.auto||!state.exAuto||["freshSearch","gradeRamp","gradeExit","clearRamp"].includes(exPhase)){crewIdle=0;crewSnapshot="";return}
 const backgrounds=state.parkedHaulers.filter(v=>v.job);
 crewCooldown=Math.max(0,crewCooldown-dt);
 const e=state.ex,t=state.truck;
 const snapshot=[e.x,e.z,e.slew,e.lift,e.reach,e.curl,t.x,t.z,t.yaw,t.tip,mass(state.bucket),mass(state.load),state.sold,...backgrounds.flatMap(v=>[v.truck.x,v.truck.z,v.truck.yaw,v.truck.tip,mass(v.load)])].map(v=>Math.round((v||0)*100)).join(",");
 if(snapshot!==crewSnapshot){crewIdle=0;crewSnapshot=snapshot;return}
 crewIdle+=dt;
 if(crewIdle>18&&crewCooldown<=0){
  crewCooldown=90;crewIdle=0;
  if(!recoverCrew())recoveryNeeded=true;
 }
}
function requestCrewRecovery(){
 if(!confirm("Recover both assigned machines to a safe loading area? Cargo, cash and excavated terrain will remain unchanged."))return;
 if(recoverCrew()){yieldRampWork();resumeWorld();choose("watch");$("optionsPanel").close();hud();say("Crew recovered together — all progress retained.")}
 else $("optionsMessage").textContent="No safe loading area found. Clear parked equipment.";
}
$("recoverCrew").onclick=requestCrewRecovery;
// A parked fleet record can own a delivery job while the active record owns the loading bay.
 function loaderHaulerPhase(phase){return ["loaderTravel","loaderAlign","loaderWait","loaderReady"].includes(phase);}
 function backgroundHauler(){return state.parkedHaulers.find(v=>v.job&&!loaderHaulerPhase(v.job.phase))}
 function loaderHauler(){return state.parkedHaulers.find(v=>v.job?.loaderService);}
 function hopperExitClear(t){return dist(t,sales)>7&&dist(t,approachPad)>5;}
 function hopperBusy(except=null){
  if(state.auto&&["toSale","align","reverse","tip","lower"].includes(autoPhase))return true;
  return state.parkedHaulers.some(v=>v!==except&&v.job&&(["toSale","align","reverse","tip","lower"].includes(v.job.phase)||(v.job.phase==="park"&&!hopperExitClear(v.truck))));
 }
 function queueDelivery(v){
  v.job={...(v.job?.loaderService?{loaderService:true}:{}),phase:hopperBusy(v)?"haulQueue":manualHopper(v.truck)?"tip":"toSale"};
  fleetRoutes.delete(v.id);dirty=true;
 }
 function loaderTruckStand(t){
  const lift=.85,curl=-.65,yaw=Math.PI/2,reach=.65+2.35*Math.cos(lift)+.8*Math.cos(curl);
  return {x:t.x-1.5-reach,z:t.z,yaw,lift,curl};
 }
 function loaderDemand(){
  return state.loader?.auto&&(mass(state.loader.cargo)>.03||loaderJob?.kind==="scoop");
 }
 function scheduleLoaderHauler(){
  const existing=loaderHauler();
  if(existing){
   if(existing.job.phase==="loaderReady"&&!manualHopper(state.truck)){
    queueDelivery(existing);
   }
   return;
  }
  if(state.buyer||!loaderDemand()||!state.loader.hired||loaderJob?.kind==="dump")return;
  const v=state.parkedHaulers.find(v=>v.hired&&!v.job&&(v.truck.tip||0)<.01);
  if(!v)return;
  v.job={loaderService:true,phase:mass(v.load)>=haulerCapacity(state,v.truck)-1e-6?"loaderReady":"loaderTravel",bayIndex:0,idle:0};dirty=true;
 }
 function dispatchParkedFull(){
  if(!state.auto)return false;
  const v=state.parkedHaulers.find(v=>v.hired&&!v.job&&mass(v.load)>=haulerCapacity(state,v.truck)-1e-6);
  if(!v)return false;
  queueDelivery(v);
  say(haulerName(v.id)+" dispatched to receiving hopper");return true;
 }
 function rotateLoadingQueue(){
  if(!state.auto||!state.exAuto||(selected!=="watch"&&selected!=="dozer"&&selected!=="loader")||exPhase==="dump"||exPhase==="aimDump"||autoPhase!=="wait"||!dispatchDecision(mass(state.load),exPhase,true,sendRequested,haulerCapacity(state))||(state.truck.tip||0)>.001)return false;
  const candidates=state.parkedHaulers.filter(v=>v.hired&&(!v.job||(v.job.phase==="park"&&hopperExitClear(v.truck)))&&mass(v.load)<haulerCapacity(state,v.truck)-1e-6&&(v.truck.tip||0)<.01).sort((a,b)=>dist(a.truck,state.truck)-dist(b.truck,state.truck)||(a.lastServed||0)-(b.lastServed||0)||a.id-b.id);
  if(!candidates.length)return false;
  // Validate the outgoing truck can reach the receiving approach before transferring the dock.
  if(!hopperBusy()&&!routeBetween(state.truck,approachPad,state.ex))return false;
  const next=candidates[0],oldId=state.haulerId;
  if(next.job){delete next.job;fleetRoutes.delete(next.id);}
  if(assignHauler(state,next.id))return false;
  const outgoing=state.parkedHaulers.find(v=>v.id===oldId);
  queueDelivery(outgoing);
  state.fleetTurn=(state.fleetTurn||0)+1;outgoing.lastServed=state.fleetTurn;
  state.auto=true;autoPhase="wait";dockTarget=null;dockCheck=0;driveBlocked=0;truckRoute=null;routeRetry=0;recoveryNeeded=false;sendRequested=false;flowActive=false;
  if(mass(state.bucket)>.001&&exPhase!=="relocate"){exPhase="raiseLoaded";exJob=null;exDelay=0}
  crewIdle=0;crewSnapshot="";dirty=true;
  say(haulerName(oldId)+" hauling · "+haulerName(next.id)+" called to loading bay");
  save(false);return true;
 }
 function scheduleCrewPickup(dt){
  if(!state.crews?.length)return;
  for(const c of state.crews)c.pickupDelay=Math.max(0,(c.pickupDelay||0)-dt);
  const waiting=state.crews.filter(c=>c.active&&c.machine&&c.ready&&mass(c.bucket)>0&&!c.pickupDelay&&!state.parkedHaulers.some(v=>v.job?.pickup===c.id));
  if(!waiting.length)return;
  const c=waiting.sort((a,b)=>b.waitTime-a.waitTime)[0];
  const v=state.parkedHaulers.find(v=>v.hired&&(!v.job||v.job.phase==="park"&&hopperExitClear(v.truck))&&mass(v.load)<1e-8&&!(v.truck.tip>.01));
  if(!v)return;
  v.job={phase:"crewTravel",pickup:c.id,claim:c.claim,index:0,idle:0};
  fleetRoutes.delete(v.id);dirty=true;
 }
 function backgroundDrive(dt){
  if(state.crews?.length)scheduleCrewPickup(dt);
  stageNextHauler(dt);
  const jobs=state.parkedHaulers.filter(v=>v.job);
  if(!jobs.length)return;
  const offset=(backgroundDrive.cursor||0)%jobs.length;backgroundDrive.cursor=offset+1;
  for(let i=0;i<jobs.length;i++){const v=jobs[(i+offset)%jobs.length];if(v.job)driveBackgroundHauler(dt,v);}
 }
 // Stage one relief driver beside the live loading point. Keep the outbound
 // path to receiving clear and leave all other trucks available for the loader.
 function stageNextHauler(dt){
  stageNextHauler.delay=Math.max(0,(stageNextHauler.delay||0)-dt);
  if(stageNextHauler.delay||!state.auto||!state.exAuto||autoPhase!=="wait"||routeBudgetExhausted())return;
  stageNextHauler.delay=1.5;
  const dock=state.truck,e=state.ex;
  if(dist(dock,e)>8||state.parkedHaulers.some(v=>v.job?.standby))return;
  const candidates=state.parkedHaulers.filter(v=>v.hired&&(!v.job||v.job.phase==="park"&&hopperExitClear(v.truck))&&mass(v.load)<.01&&!(v.truck.tip>.01));
  const v=candidates.sort((a,b)=>dist(a.truck,dock)-dist(b.truck,dock))[0];
  if(!v||Math.abs(dist(v.truck,dock)-13)<.5)return;
  const heading=Math.atan2(approachPad.x-dock.x,approachPad.z-dock.z);
  const pads=[];
  for(const side of [-1,1])for(const angle of [1.45,1.95,2.45,2.95]){
   const yaw=heading+side*angle;
   const p={x:dock.x+13*Math.sin(yaw),z:dock.z+13*Math.cos(yaw),yaw:yaw+Math.PI};
   if(Terrain.onRoad(p.x,p.z)||dist(p,e)<7||!hopperExitClear(p)||!firmTruckPad(p))continue;
   if(parkedEquipment(state).some(o=>o!==v.truck&&dist(p,o)<5))continue;
   if(!safeSegment(p,dock,e,v.truck))continue;
   pads.push(p);
  }
  for(const bay of pads.sort((a,b)=>dist(a,v.truck)-dist(b,v.truck))){
   if(routeBudgetExhausted())break;
   if(!routeBetween(v.truck,bay,e,v.truck,[dock]))continue;
   v.job={phase:"park",bay,standby:true};fleetRoutes.delete(v.id);dirty=true;break;
  }
 }
 function driveBackgroundHauler(dt,v){
  const t=v.truck,j=v.job,e=state.ex;
  // Include the loading truck as an obstacle, excluding the vehicle currently being routed.
  const original=state.parkedHaulers;
  state.parkedHaulers=[...original.filter(w=>w!==v),{truck:state.truck}];
  try{
   const runtime=fleetRoutes.get(v.id)||{retry:0,route:null,key:""};
   fleetRoutes.set(v.id,runtime);runtime.retry=Math.max(0,runtime.retry-dt);
   const change=phase=>{j.phase=phase;runtime.route=null;runtime.retry=0;dirty=true};
   const turnTo=yaw=>{const d=angleDelta(t.yaw,yaw);t.yaw+=clamp(d,-dt*1.4,dt*1.4);dirty=true;if(Math.abs(d)<.025){t.yaw=yaw;return true}return false};
   const tipTo=target=>{t.tip=approach(t.tip||0,target,dt*.62);dirty=true;return Math.abs(t.tip-target)<.001};
   function travel(dest){
    if(dist(t,dest)<.06){t.x=dest.x;t.z=dest.z;dirty=true;return true}
    const key=j.phase+":"+dest.x+":"+dest.z;
    if(!runtime.route||runtime.key!==key){
     if(runtime.retry>0||routeBudgetExhausted())return false;
     runtime.route=null;runtime.key=key;
     // Bypass the pit via a clear perimeter lane before a long grid search.
     if(safeSegment(t,dest,e,t))runtime.route=[{x:dest.x,z:dest.z}];
     if(!runtime.route&&Math.max(t.x,dest.x)>25&&Math.min(t.x,dest.x)<0){
      const east=t.x>25?t:dest;
      for(const z of [east.z<0?-24:24,east.z<0?24:-24,east.z<0?-16:16,east.z<0?16:-16]){
       const path=[{x:Math.max(east.x,42),z:east.z},{x:Math.max(east.x,42),z},{x:-16,z}];
       if(t.x<0)path.reverse();
       path.push({x:dest.x,z:dest.z});
       if(path.every((p,i)=>safeSegment(i?path[i-1]:t,p,e,t))){runtime.route=path;break;}
      }
     }
     runtime.route??=routeBetween(t,dest,e);
    }
    const result=runtime.route?followRoute(t,runtime.route,dt,haulerDriveSpeed(state,t,v.load,true),2.5):"blocked";
    if(result==="moving")runtime.failures=0;
    if(result==="blocked"){
     runtime.route=null;runtime.retry=1;
     runtime.failures=(runtime.failures||0)+1;
     if(runtime.failures>=6&&!routeBudgetExhausted()){
      const pad=recoveryPad(t);
      if(pad){
       Object.assign(t,pad,{tip:0});runtime.failures=0;dirty=true;
       say(haulerName(v.id)+" recovered to clear ground with cargo retained.");
      }
     }
    }
    return false;
   }
   if(j.phase==="crewTravel"||j.phase==="crewLoad"){
    const c=state.crews.find(o=>o.id===j.pickup),m=c?.machine;
    function release(){
     if(c){c.swing=null;c.pickupDelay=3;}
     if(mass(v.load)>1e-8){queueDelivery(v);v.job.sourceCrew=j.pickup;}
     else{v.job={phase:"park"};fleetRoutes.delete(v.id);}
     dirty=true;
    }
    if(!c?.active||!m||c.claim!==j.claim||!v.hired||j.phase==="crewLoad"&&dist(m,t)>7){release();return;}
    if(j.phase==="crewTravel"){
     j.elapsed=(j.elapsed||0)+dt;
     if(j.elapsed>60){release();return;}
     if(runtime.retry>0||!tipTo(0)||routeBudgetExhausted())return;
     // Try one loading bay per frame. Face away from the tracks so the bed is close.
     if(!j.bay){
      const yaw=m.yaw+Math.PI+(j.index++%12)*Math.PI/6;
      const p={x:m.x+5.4*Math.sin(yaw),z:m.z+5.4*Math.cos(yaw),yaw,miningTruck:t.miningTruck};
      if(!firmTruckPad(p)||[e,...parkedEquipment(state)].some(o=>dist(o,p)<3.8)||
         original.some(w=>w!==v&&w.job?.bay&&dist(p,w.job.bay)<4)||
         !planDump({ex:m,truck:p},ground(m.x,m.z),ground(p.x,p.z)))return;
      j.bay=p;
     }
     if(!travel(j.bay)){if(runtime.retry>0)delete j.bay;return;}
     if(turnTo(j.bay.yaw))change("crewLoad");
     return;
    }
    const room=haulerCapacity(state,t)-mass(v.load);
    if(room<1e-6||mass(v.load)>=8-1e-6){release();return;}
    if(!c.ready||mass(c.bucket)<1e-8){
     j.idle+=dt;if(j.idle>30||c.needsClaim)release();return;
    }
    const aim=planDump({ex:m,truck:t},ground(m.x,m.z),ground(t.x,t.z));
    if(!aim||dist(t,j.bay)>.1){release();return;}
    const swing=c.swing??={slew:m.slew,reach:m.reach,lift:m.lift,curl:1.9};
    swing.lift=approach(swing.lift,aim.lift,dt*2);
    if(swing.lift!==aim.lift)return;
    const delta=angleDelta(swing.slew,aim.slew);
    swing.slew+=clamp(delta,-dt*1.2,dt*1.2);
    swing.reach=approach(swing.reach,aim.reach,dt*2);
    if(Math.abs(delta)>.01||swing.reach!==aim.reach)return;
    if(!safeDumpPose({...m,...swing},ground(m.x,m.z),t,ground(t.x,t.z))){release();return;}
    swing.curl=approach(swing.curl,0,dt*2);
    if(swing.curl>0)return;
    Terrain.add(v.load,Terrain.take(c.bucket,Math.min(room,mass(c.bucket))));
    c.swing=null;c.waitTime=0;c.ready=mass(c.bucket)>1e-8;j.idle=0;dirty=true;
    return;
   }
   if(loaderHaulerPhase(j.phase)){
     if(mass(v.load)<=.03&&!loaderDemand()){
      j.emptySeconds=(j.emptySeconds||0)+dt;
      if(j.emptySeconds>=6||!state.loader?.auto){
       delete j.bay;delete j.loaderService;change("park");return;
      }
     }else j.emptySeconds=0;
     if(!state.loader?.auto&&j.phase!=="loaderReady"){
      if(mass(v.load)>.03)change("loaderReady");else{delete v.job;fleetRoutes.delete(v.id);dirty=true;}return;
     }
     if(j.phase==="loaderReady")return;
     if(j.phase==="loaderTravel"){
      if(!tipTo(0)||runtime.retry>0)return;
      const bays=[15,-15,22,-22].map(z=>({x:37,z,yaw:Math.PI/2}));
      if(!j.bay){
       for(let i=0;i<bays.length;i++){
        const k=((j.bayIndex||0)+i)%bays.length,p=bays[k],q=loaderTruckStand(p);
        if(!firmTruckPad(p)||Math.abs(ground(q.x,q.z))>.35||[e,state.truck,...parkedEquipment(state)].some(o=>o!==t&&(dist(o,p)<4||(o!==state.loader&&dist(o,q)<3.8))))continue;
        j.bay=p;j.bayIndex=k;break;
       }
       if(!j.bay){runtime.retry=2;return;}
      }
      if(travel(j.bay)){change("loaderAlign");return;}
      if(!runtime.route&&runtime.retry>0){j.bayIndex=((j.bayIndex||0)+1)%bays.length;delete j.bay;}
      return;
     }
     if(j.phase==="loaderAlign"){if(turnTo(Math.PI/2)){j.idle=0;change("loaderWait");}return;}
     if(j.phase==="loaderWait"){
      const cargo=mass(v.load);
      if(cargo>=haulerCapacity(state,t)-1e-6){change("loaderReady");return;}
      if(Math.abs(cargo-(j.lastLoad||0))>.0001){j.lastLoad=cargo;j.idle=0;}
      else if(cargo>.03&&mass(state.loader.cargo)<.03&&(!loaderJob||loaderJob.kind==="park"))j.idle=(j.idle||0)+dt;
      else j.idle=0;
      if(j.idle>=20)change("loaderReady");
      return;
     }
    }
    if(j.phase==="haulQueue"){
   if(!tipTo(0))return;
   if(!hopperBusy(v)){delete j.bay;change("toSale");return;}
   if(!j.bay&&runtime.retry<=0){
    const bays=[{x:-8,z:10},{x:-9,z:17},{x:-5,z:15},{x:-10,z:3},{x:-14,z:19},{x:-7,z:22},{x:-14,z:3},{x:-11,z:-6}].sort((a,b)=>dist(t,a)-dist(t,b));
    j.bay=bays.find(p=>firmTruckPad({...p,yaw:Math.PI/2})&&[e,...parkedEquipment(state)].every(o=>dist(o,p)>=5)&&state.parkedHaulers.every(w=>!w.job?.bay||dist(w.job.bay,p)>=5)&&routeBetween(t,p,e));
    if(!j.bay){runtime.retry=2;return;}
   }
   if(j.bay&&dist(t,j.bay)>.06&&!travel(j.bay)&&!runtime.route&&runtime.retry>0)delete j.bay;
   return;
  }
  if(j.phase==="toSale"){if(!tipTo(0))return;if(travel(haulStop(state,t,v.load,approachPad)))change("align");return}
   if(j.phase==="align"){if(turnTo(Math.PI/2))change(atResale(t)?"tip":"reverse");return}
   if(j.phase==="reverse"){
    if(dist(t,sales)<.06||manualHopper(t)){change("tip");return}
    if(!advance(t,-Math.min(2.2*dt,Math.max(0,t.x-sales.x)),clamp(sales.z-t.z,-dt,dt))){change("toSale");runtime.retry=1}return;
   }
   if(j.phase==="tip"){
    if(!manualHopper(t)&&!atResale(t)){change("toSale");return}
    tipTo(1.02);
    if(atResale(t)){
     discharge({truck:t,load:v.load,surface:state.surface},dt,true);dirty=true;
     if(mass(v.load)<=1e-6)change("lower");return;
    }
    const before=mass(v.load),delivery={truck:t,load:v.load,cash:0,sold:0,oreSorter:state.oreSorter,washPlant:state.washPlant,materialSold:state.materialSold,shift:state.shift};
    discharge(delivery,dt,true);recordHaulDelivery(state,v.id,delivery.sold,delivery.cash);state.cash+=delivery.cash;state.sold+=delivery.sold;if(delivery.goldFeed)state.goldFeed=(state.goldFeed||0)+delivery.goldFeed;
    if(j.sourceCrew){
     const crew=state.crews.find(c=>c.id===j.sourceCrew);
     if(crew)crew.cash=(crew.cash||0)+delivery.cash;
    }
    if(mass(v.load)!==before)dirty=true;
    if(mass(v.load)<=1e-6)change("lower");return;
   }
   if(j.phase==="lower"){if(tipTo(0)){delete t.resaleRun;
     delete j.bay;
     if(j.loaderService&&loaderDemand()){j.idle=0;j.lastLoad=0;change("loaderTravel");}
     else{delete j.loaderService;change("park");}
    }return}
   if(j.phase==="park"){
    if(j.standby&&(!j.bay||!state.auto||!state.exAuto||dist(j.bay,e)>22)){
     delete v.job;fleetRoutes.delete(v.id);dirty=true;return;
    }
    if(!j.bay){
     if(runtime.retry>0)return;
     const bays=[{x:-34,z:-18},{x:-26,z:-18},{x:-18,z:-18},{x:-10,z:-18},{x:-26,z:-10},{x:-20,z:-10},{x:-26,z:-4},{x:-20,z:-4},{x:-14,z:-10},{x:-10,z:-10},{x:-26,z:3},{x:-26,z:-16},{x:-14,z:-16},{x:-8,z:-16}];
     j.bay=bays.sort((a,b)=>dist(a,e)+.5*dist(a,t)-dist(b,e)-.5*dist(b,t)).find(p=>firmTruckPad({...p,yaw:Math.PI/2})&&[e,...parkedEquipment(state)].every(o=>dist(o,p)>=5)&&state.parkedHaulers.every(w=>!w.job?.bay||dist(w.job.bay,p)>=5)&&routeBetween(t,p,e));
     if(!j.bay){runtime.retry=2;return}
    }
    if(travel(j.bay)){if(j.standby&&!turnTo(j.bay.yaw))return;delete v.job;fleetRoutes.delete(v.id);dirty=true;say(haulerName(v.id)+" empty and ready for the next load");}
    else if(!runtime.route&&runtime.retry>0){delete j.bay}
   }
  }finally{state.parkedHaulers=original}
 }
 function driveAI(dt){
 const t=state.truck,e=state.ex,cargo=mass(state.load);
 dockCheck=Math.max(0,dockCheck-dt);recoveryCooldown=Math.max(0,recoveryCooldown-dt);routeRetry=Math.max(0,routeRetry-dt);
 if(recoveryNeeded&&recoveryCooldown<=0&&!firmTruckPad(t)){if(recoverHauler(true))return}
 // Outbound delivery may continue during relocation; inbound docking waits for the new stand.
 const relocating=state.exAuto&&(exPhase==="relocate"||exPhase==="freshSearch"||exPhase==="gradeRamp"||exPhase==="gradeExit");
 if(relocating&&(autoPhase==="return"||autoPhase==="dockAlign")){
  if(sendRequested&&cargo>.01){autoPhase="wait";dockTarget=null;truckRoute=null}
  else{truckRoute=null;return}
 }
 if(autoPhase==="wait"){
   if(cargo>.001&&manualHopper(t)&&!hopperBusy()){autoPhase="tip";sendRequested=false;return}
   if((t.tip||0)>.001){tipTruck(dt,-1);return}
  if(dispatchDecision(cargo,exPhase,state.exAuto,sendRequested,haulerCapacity(state))){if(rotateLoadingQueue())return;if(hopperBusy())return;autoPhase="toSale";sendRequested=false;dockTarget=null}
  else if(!relocating&&state.exAuto&&exPhase!=="dump"&&exPhase!=="aimDump"&&dockCheck<=0){
   dockCheck=1;
   if(!firmTruckPad(t)||!planDump(state,ground(e.x,e.z),ground(t.x,t.z))){
    const result=stepActiveDock();if(result.pending){dockCheck=.08;return;}dockTarget=result.dock;if(dockTarget)autoPhase="return";
    else if(!firmTruckPad(t)){recoveryNeeded=true;exStatus="Hauler needs safe ground"}else if(exPhase==="waitTruck"||exPhase==="aimDump"){
     exRoute=findWorkStand(false);
     if(exRoute){beginRelocation();exJob=null;exStatus="Moving excavator into loading reach";dockCheck=2;return}
     exStatus="No connected loading bay — reposition excavator onto firm quarry edge";dockCheck=4;
    }
   }
  }
 }
 if(autoPhase==="wait")return;
 if(autoPhase==="tip"){if(!manualHopper(t)&&!atResale(t)){tipTruck(dt,-1);autoPhase="toSale";return}tipTruck(dt,1);if(mass(state.load)<=1e-6)autoPhase="lower";return}
 if(autoPhase==="lower"){tipTruck(dt,-1);if(t.tip<=.001){delete t.resaleRun;autoPhase="return";dockTarget=null}return}
 if((t.tip||0)>.001){tipTruck(dt,-1);return}
 if(autoPhase==="align"){const delta=angleDelta(t.yaw,Math.PI/2);t.yaw+=Math.max(-dt*1.4,Math.min(dt*1.4,delta));dirty=true;if(Math.abs(delta)<.025){t.yaw=Math.PI/2;autoPhase=atResale(t)?"tip":"reverse"}return}
 if(autoPhase==="reverse"){if(dist(t,sales)<.05||manualHopper(t)){autoPhase="tip";driveBlocked=0;return}if(!advance(t,-Math.min(2.2*dt,Math.max(0,t.x-sales.x)),clamp(sales.z-t.z,-dt,dt))){driveBlocked+=dt;if(driveBlocked>3){driveBlocked=0;autoPhase="toSale";truckRoute=null;routeRetry=1}}else driveBlocked=0;return}
 if(autoPhase==="dockAlign"){const d=angleDelta(t.yaw,dockTarget.yaw);t.yaw+=clamp(d,-dt*1.4,dt*1.4);dirty=true;if(Math.abs(d)<.025){t.yaw=dockTarget.yaw;autoPhase="wait";dockTarget=null;exDelay=0}return}
 if(autoPhase==="return"&&!dockTarget){const result=stepActiveDock();if(result.pending)return;dockTarget=result.dock;if(!dockTarget){autoPhase="wait";dockCheck=0;return}}
 const dest=autoPhase==="toSale"?haulStop(state,t,state.load,approachPad):dockTarget,d=dist(t,dest);
 if(d<.06){if(autoPhase==="toSale"){t.x=dest.x;t.z=dest.z;autoPhase="align"}else{autoPhase="dockAlign";exDelay=0}driveBlocked=0;return}
 const routeKey=autoPhase+":"+dest.x+":"+dest.z;
 if(!truckRoute||truckRouteKey!==routeKey){if(routeRetry>0)return;truckRoute=routeBetween(t,dest,e);truckRouteKey=routeKey}
 const result=truckRoute?followRoute(t,truckRoute,dt,haulerDriveSpeed(state,t,state.load,true),2.5):"blocked";
 if(result==="blocked"){
  driveBlocked+=truckRoute?dt:.75;truckRoute=null;routeRetry=.75;
  if(driveBlocked>=1.5){driveBlocked=0;recoveryNeeded=true;say("Hauler route blocked — recovery available.");if(!firmTruckPad(t)&&recoveryCooldown<=0){recoverHauler(true);return}if(autoPhase==="return"){dockTarget=null;autoPhase="wait";dockCheck=2}}
 }else {driveBlocked=0;recoveryNeeded=false;}
 }
 function beginRelocation(){
 exPhase="relocate";
 // Latch dispatch for the outgoing load, even if the hopper is busy until relocation ends.
 if(state.auto&&mass(state.load)>.01&&["wait","return","dockAlign"].includes(autoPhase))sendRequested=true;
}
let rampRetry=0;
function rampSiteClear(){
 return [state.truck,...parkedEquipment(state)].every(o=>!(o.x>2.2&&o.x<=22.2&&Math.abs(o.z)<=5.2));
}
function exitSiteClear(){
 return [state.truck,...parkedEquipment(state)].every(o=>!(o.x>=21&&o.x<=30.2&&Math.abs(o.z)<=5.2));
}
let rampClearJob=null,rampClearRetry=0,rampPriorityActive=false,rampClearCursor=0,rampSurveyClock=0,rampPriorityClaim=null,claimRampTravel=null;
// Each pass crosses one strip. Drive on the finished portion, then sweep the
// cutting edge over adjacent patches. A stalled or distant operator cannot grade.
function workRamp(dt,key,east,step){
 const e=state.ex,original=key==="original",rates=exRates(true);
 if(!state.exAuto||mass(state.bucket)>.001)return false;
 const point=original?(q,side)=>({x:(east?21.5:3)+q,z:side}):Terrain.claimRampGeometry(state,key).point;
 const rows=original?(east?16:37):19,cols=original?17:11;
 const first=Math.floor(step*rows/10),last=Math.floor((step+1)*rows/10)-1;
 const q=(first+last)/4,pad=point(q-3.6,0);
 const id=key+":"+east+":"+step;
 if(claimRampTravel?.id!==id)claimRampTravel={id,patch:0,retry:0};
 const job=claimRampTravel;
 // Release the rest of the fleet if a pad is inaccessible or outside boom range.
 if(!job.anchor||dist(e,job.anchor)>.5){
  job.anchor={x:e.x,z:e.z};job.wait=0;
 }
 job.wait+=dt;
 if(job.wait>35){
  rampRetry=12;claimRampTravel=null;exPhase="plan";
  exStatus="Ramp paused — work position unreachable";return false;
 }
 const label=original?(east?"east exit":"pit entrance"):CLAIM_NAMES[key];
 dirty=true;
 if(dist(e,pad)>.08){
  exStatus="Moving excavator to "+label+" · "+(step+1)+"/10";
  e.lift=approach(e.lift,1.8,dt*rates.boom);
  e.reach=approach(e.reach,2.7,dt*rates.reach);
  if(e.lift<1.7||e.reach>2.8)return false;
  job.retry=Math.max(0,job.retry-dt);
  if(!job.route&&!job.retry&&!routeBudgetExhausted()){
   job.route=routeBetween(e,pad,state.truck);
   if(!job.route)job.retry=.5;
  }
  if(job.route&&followRoute(e,job.route,dt,2.6,1.8)==="blocked"){job.route=null;job.retry=.5;}
  if(!job.route)exStatus="Waiting for a clear path to "+label;
  return false;
 }
 const count=Math.ceil(cols/4),pass=step%2?count-1-job.patch:job.patch;
 const lo=Math.floor(pass*cols/count),hi=Math.floor((pass+1)*cols/count)-1;
 const aim=point(q,(lo+hi-cols+1)/4);
 const yaw=Math.atan2(aim.x-e.x,aim.z-e.z)-e.yaw;
 const base=ground(e.x,e.z),surface=ground(aim.x,aim.z);
 // Solve for the pivot using the same tooth geometry as manual excavation.
 const curl=1.05,reach=dist(e,aim)+.53*Math.sin(curl)-.9*Math.cos(curl);
 const lift=surface-base-.45+.53*Math.cos(curl)+.9*Math.sin(curl);
 e.slew+=clamp(angleDelta(e.slew,yaw),-dt*rates.swing,dt*rates.swing);
 e.reach=approach(e.reach,clamp(reach,2.7,7),dt*rates.reach);
 e.curl=approach(e.curl,curl,dt*rates.curl);
 e.lift=approach(e.lift,clamp(lift,-3,3.5),dt*rates.boom);
 exStatus="Grading "+label+" · "+(step+1)+"/10";
 const tooth=bucketPose(e,base).tooth;
 if(dist(tooth,aim)>.12||Math.abs(tooth.y-surface)>.12)return false;
 const patch={first,last,lo,hi,cols};
 if(!Terrain.gradeAccessRamp(state,1,east,true,key,patch)){
  exStatus="Waiting for ramp fill";rampRetry=15;exPhase="plan";claimRampTravel=null;return false;
 }
 emitMaterial("scoop",{dirt:.15,ore:0},tooth,e.yaw+e.slew,ground(aim.x,aim.z));
 job.wait=0;
 if(++job.patch<count)return false;
 claimRampTravel=null;return true;
}
function serviceClaimRampWork(dt,key){
 const r=claimAccessRecord(state,key,true);
 exPhase="gradeRamp";
 if(r.steps<10){
  if(!workRamp(dt,key,false,r.steps))return;
  r.steps++;
 }
 if(r.steps>=10){
  const e=state.ex,g=Terrain.claimRampGeometry(state,key);
  if(dist(e,g.point(0,0))<3.7||g.contains(e.x,e.z)){
   exStatus="Clearing the finished ramp for haulers";
   e.lift=approach(e.lift,2,dt*exRates(true).boom);dirty=true;
   if(e.lift<1.9)return;
   const job=claimRampTravel??={cursor:0};
   if(!job.route&&!routeBudgetExhausted()){
    const side=[0,2,-2][job.cursor++%3];
    job.route=routeBetween(e,g.point(-4,side),state.truck);
   }
   if(job.route&&["blocked","arrived"].includes(followRoute(e,job.route,dt,2.6,1.8)))job.route=null;
   return;
  }
  r.requested=false;r.blocked=false;r.complete=Terrain.claimRampReady(state,key);if(!r.complete){r.steps=0;rampRetry=15;}
  exPhase="plan";exDelay=.2;exJob=null;exWeakScoops=0;claimRampTravel=null;exStatus=r.complete?CLAIM_NAMES[key]+" access ready — resuming mining":"Claim access needs further grading";
 }
}
function rampBlocked(o,east){
 if(activeClaim(state)!=="original")return Terrain.claimRampGeometry(state,activeClaim(state)).contains(o.x,o.z,1.2);
 return east?o.x>=21&&o.x<=30.2&&Math.abs(o.z)<=5.2:o.x>2.2&&o.x<=22.2&&Math.abs(o.z)<=5.2;
}
function rampCrew(){
 return [{o:state.ex,name:"Excavator",auto:state.exAuto},{o:state.truck,name:haulerName(state.haulerId),auto:state.hired},
 ...state.parkedHaulers.map(v=>({o:v.truck,name:haulerName(v.id),auto:v.hired})),
 ...(state.dozer?[{o:state.dozer,name:"Dozer",auto:state.dozer.hired}]:[]),...(state.loader?[{o:state.loader,name:"Loader",auto:state.loader.hired}]:[])];
}
let rampProgress="",rampStall=0;
function yieldRampWork(){
 rampClearJob=null;claimRampTravel=null;rampPriorityActive=false;
 rampClearRetry=0;rampRetry=20;rampProgress="";rampStall=0;
 if(["gradeRamp","gradeExit","clearRamp"].includes(exPhase))exPhase="plan";
}
function serviceRampPriority(dt){
 const key=activeClaim(state),original=state.exAuto&&key==="original",expanded=state.exAuto&&key!=="original";
 if(rampPriorityClaim!==key){rampPriorityClaim=key;rampPriorityActive=false;rampClearJob=null;claimRampTravel=null;rampRetry=0;rampSurveyClock=0;}
 rampSurveyClock-=dt;
 if(expanded&&rampSurveyClock<=0){
  rampSurveyClock=2;
  const r=claimAccessRecord(state,key,true);
  if(r.complete&&!Terrain.claimRampReady(state,key)){r.complete=false;r.steps=0;dirty=true;}
  if(!r.complete&&!r.steps&&!r.requested)r.blocked=!Terrain.passable(state,key);
 }

 if(original&&rampSurveyClock<=0){
  rampSurveyClock=2;
  if(Terrain.validateRampFlags(state)){dirty=true;rampRetry=0;rampClearJob=null;exPhase="plan";}
  if(state.pitRamp?.complete&&!state.pitRamp.exit)state.pitRamp.exitNeeded=state.auto&&!Terrain.passable(state,"original",true);
  if(!state.pitRamp?.complete&&!state.rampRequested&&Terrain.needsAccessRamp(state)){state.rampRequested=true;dirty=true;}
 }
 const east=original&&!!state.pitRamp?.complete;
 const record=claimAccessRecord(state,key);
 const wanted=original&&!record?.exit&&(state.rampRequested||record&&(!east||record.exitSteps||record.exitNeeded))||
  expanded&&!record?.complete&&(record?.requested||record?.blocked||record?.steps);
 if(!wanted||rampRetry>0||mass(state.bucket)>.001){
  rampProgress="";rampStall=0;rampClearJob=null;rampPriorityActive=false;claimRampTravel=null;if(exPhase==="clearRamp"||expanded&&exPhase==="gradeRamp")exPhase="plan";return false;
 }
 // A failed approach or a parked blocker must not hold every operator.
 const mover=rampClearJob?.o||state.ex;
 const progress=[key,record?.steps,record?.exitSteps,claimRampTravel?.patch,
  Math.round(mover.x*4),Math.round(mover.z*4)].join("/");
 if(progress!==rampProgress){rampProgress=progress;rampStall=0;}
 else if((rampStall+=dt)>6){
  yieldRampWork();exStatus="Ramp deferred — resuming production";return false;
 }
 if(!rampPriorityActive){
  rampPriorityActive=true;rampClearRetry=0;rampClearCursor=0;exRoute=null;exJob=null;exFaceSearch=null;
  if(!["gradeRamp","gradeExit"].includes(exPhase))exPhase="plan";
  exDelay=0;truckRoute=null;dockTarget=null;dockCheck=0;activeDockSearch=null;
  if(autoPhase==="dockAlign"||autoPhase==="return")autoPhase="wait";
  dozerJob=null;loaderJob=null;dozerRetry=0;loaderRetry=0;fleetRoutes.clear();
 }
 const crew=rampCrew();
 if(expanded)for(const v of crew){if(v.o===state.truck)v.auto=state.auto;else if(v.o===state.dozer||v.o===state.loader)v.auto=v.o.auto;}
 const blocked=crew.filter(v=>v.o!==state.ex&&rampBlocked(v.o,east));
 if(!blocked.length){
  rampClearJob=null;
  if(expanded){serviceClaimRampWork(dt,key);return true;}
  if(!["gradeRamp","gradeExit"].includes(exPhase)){exPhase="plan";exDelay=0;}
  excavatorAI(dt,false);return true;
 }
 const blocker=blocked.find(v=>v.o===rampClearJob?.o)||blocked.find(v=>v.auto&&selected!==(v.o===state.ex?"ex":v.o===state.truck?"truck":v.o===state.dozer?"dozer":v.o===state.loader?"loader":""))||blocked[0];
 const o=blocker.o;
 claimRampTravel=null;
 exPhase="clearRamp";
 if(!blocker.auto||selected===(o===state.ex?"ex":o===state.truck?"truck":o===state.dozer?"dozer":o===state.loader?"loader":"")){yieldRampWork();exStatus="Ramp deferred: move "+blocker.name+" clear of the marked work area";return false;}
 exStatus="Ramp crew clearing "+blocker.name+(expanded?" from "+CLAIM_NAMES[key]+" access":east?" from east exit":" from west access");
 if(o.tip>.001){o.tip=Math.max(0,o.tip-dt*.75);dirty=true;return true;}
 if(o===state.dozer){o.blade=approach(o.blade,.7,dt*.7);o.ripper=approach(o.ripper,0,dt*.65);dirty=true;if(o.blade<.69||o.ripper>.01)return true;}
 if(o===state.loader){o.lift=approach(o.lift,.45,dt*.82);o.curl=approach(o.curl,.7,dt*.95);dirty=true;if(Math.abs(o.lift-.45)>.02||Math.abs(o.curl-.7)>.02)return true;}
 if(o===state.ex){o.lift=approach(o.lift,3.5,dt*exRates(true).boom);o.reach=approach(o.reach,2.7,dt*exRates(true).reach);dirty=true;if(o.lift<3.49||o.reach>2.71)return true;}
 if(rampClearJob?.o!==o){rampClearJob={o,route:null};rampClearCursor=0;rampClearRetry=0;}
 rampClearRetry=Math.max(0,rampClearRetry-dt);
 if(!rampClearJob.route&&rampClearRetry<=0){
  const pads=[];
  for(const x of [o.x,0,4,8,12,16,20,24,30,34,-5])for(const z of [-8,8,-12,12,o.z])if(!rampBlocked({x,z},east))pads.push({x,z});
  if(expanded){
   const g=Terrain.claimRampGeometry(state,key);
   for(const q of [-4,0,4,8,13])for(const side of [-5,5,0]){
    const p=g.point(q,side);if(withinTravelBounds(p.x,p.z)&&!rampBlocked(p,false))pads.push(p);
   }
  }
  pads.sort((a,b)=>dist(o,a)-dist(o,b));
  const other=o===state.ex?state.truck:state.ex,extra=o!==state.ex&&o!==state.truck?[state.truck]:[];
  for(let i=0;i<4&&i<pads.length&&!routeBudgetExhausted();i++){
   const p=pads[rampClearCursor++%pads.length];
   if(crew.some(v=>v.o!==o&&dist(p,v.o)<4.2))continue;
   const path=routeBetween(o,p,other,o,extra);
   if(path){rampClearJob.route=path;break;}
  }
  if(!rampClearJob.route){
   // Like the existing crew recovery service, rescue stranded hired equipment
   // only after trying all staging routes; never move a manually controlled machine.
   if(rampClearCursor>=pads.length){
    const recovery=[-8,-14,-20,-26].flatMap(x=>[-9,-16,5,17].map(z=>({x,z,yaw:Math.PI/2})))
     .find(p=>crew.every(v=>v.o===o||dist(p,v.o)>=5)&&firmTruckPad(p));
    if(recovery){Object.assign(o,recovery);rampClearJob=null;dirty=true;say(blocker.name+" recovered to safe staging for ramp work — cargo retained.");return true;}
    rampClearCursor=0;
   }
   rampClearRetry=.45;exStatus="Ramp queued: finding a safe route for "+blocker.name;return true;
  }
 }
 if(rampClearJob.route){
  const result=followRoute(o,rampClearJob.route,dt,2.6,1.8);
  if(result==="blocked"){rampClearJob.route=null;rampClearRetry=.4;}
  if(result==="arrived")rampClearJob=null;
 }
 if(o===state.truck){autoPhase="wait";truckRoute=null;dockTarget=null;}
 return true;
}
function excavatorAI(dt,truckMoving){
 const e=state.ex,baseY=ground(e.x,e.z),truckY=ground(state.truck.x,state.truck.z);
 const status=m=>{exStatus=m};
 const rates=exRates(true),boomLiftRate=rates.boom,boomLowerRate=rates.boom;
 function raise(){e.lift=approach(e.lift,3.5,dt*boomLiftRate);return Math.abs(e.lift-3.5)<.001}
 function aim(job){const delta=angleDelta(e.slew,job.slew);e.slew+=Math.max(-dt*rates.swing,Math.min(dt*rates.swing,delta));e.reach=approach(e.reach,job.reach,dt*rates.reach);return Math.abs(angleDelta(e.slew,job.slew))<1e-8&&Math.abs(e.reach-job.reach)<1e-8}
 function curlTo(target){const d=target-(e.curl||0);if(Math.abs(d)<1e-7)return true;operateBucket(dt,Math.max(-1,Math.min(1,d/(dt*rates.curl))),true);return Math.abs((e.curl||0)-target)<1e-6}
 const empty=mass(state.bucket)<.001,room=haulerCapacity(state)-mass(state.load);
 const truckAvailable=!truckMoving&&(!state.auto||(autoPhase==="wait"&&firmTruckPad(state.truck)));
 rampRetry=Math.max(0,rampRetry-dt);
 if(exDelay>0){exDelay-=dt;return}
 if(exPhase==="plan"){
  if(empty&&rampRetry<=0&&activeClaim(state)==="original"&&state.pitRamp?.complete&&!state.pitRamp.exit&&(state.rampRequested||state.pitRamp.exitNeeded||state.pitRamp.exitSteps)&&exitSiteClear()){
   state.pitRamp.exitSteps??=0;exPhase="gradeExit";dirty=true;status("Preparing separate east exit ramp");return;
  }
  if(empty&&rampRetry<=0&&activeClaim(state)==="original"&&!state.pitRamp?.complete&&rampSiteClear()&&(state.rampRequested||state.pitRamp||Terrain.needsAccessRamp(state))){
   state.pitRamp??={steps:0,complete:false};exPhase="gradeRamp";dirty=true;status("Preparing graded pit access");return;
  }
  if(!empty){exPhase="raiseLoaded";status("Lifting loaded bucket")}
  else{
   exJob=planDig(state,baseY);
   const predicted=exJob?.tons||0, persistentWeak=exWeakScoops>=2;
   if(predicted<REPOSITION_SCOOP||persistentWeak){
     startFreshFace(persistentWeak?Math.min(predicted,WEAK_SCOOP):predicted);
     exPhase="freshSearch";status("Low bucket yield — searching the pit for a fresh face");return;
    }
    exPhase="raiseEmpty";status("Preparing to dig")
  }
 }
 if((exPhase==="aimDump"||exPhase==="dump")&&!truckAvailable){exPhase="raiseLoaded";exJob=null;status("Waiting for stationary hauler")}
 switch(exPhase){
  case "gradeExit":{
   if(!exitSiteClear()){exPhase="plan";exDelay=3;status("Waiting for equipment to clear exit site");break;}
   if(!workRamp(dt,"original",true,state.pitRamp.exitSteps))break;
   state.pitRamp.exitSteps++;dirty=true;
   if(state.pitRamp.exitSteps>=10&&!Terrain.rampGradeReady(state,true)){state.pitRamp.exitSteps=0;rampRetry=15;exPhase="plan";status("East exit needs further grading");break;}
   if(state.pitRamp.exitSteps>=10){state.pitRamp.exit=true;state.rampRequested=false;exPhase="plan";exDelay=.2;status("East exit open — one-way circulation ready");}
   break;
  }
  case "gradeRamp":{
   if(!rampSiteClear()){exPhase="plan";exDelay=3;status("Waiting for equipment to clear ramp site");break;}
   if(!workRamp(dt,"original",false,state.pitRamp.steps))break;
   state.pitRamp.steps++;dirty=true;
   if(state.pitRamp.steps>=10&&!Terrain.rampGradeReady(state)){state.pitRamp.steps=0;rampRetry=15;exPhase="plan";status("West access needs further grading");break;}
   if(state.pitRamp.steps>=10){state.pitRamp.complete=true;state.pitRamp.exit=Terrain.rampGradeReady(state,true);state.rampRequested=false;exJob=null;exWeakScoops=0;state.pitRamp.exitNeeded=state.auto&&!Terrain.passable(state,"original",true);if(state.pitRamp.exitNeeded&&exitSiteClear()){state.pitRamp.exitSteps??=0;exPhase="gradeExit";status("West entrance ready — grading east exit");}else{startFreshFace(0);exPhase="freshSearch";status("Ramp ready — seeking an interior loading bench");}}
   break;
  }
  case "freshSearch":{
    const result=stepFreshFace();
    if(!result.done)break;
    exFaceSearch=null;
    if(result.route){exRoute=result.route;beginRelocation();status("Moving to a productive dig face");break}
    const predicted=exJob?.tons||0;
    
    if(predicted>=.12&&exWeakScoops<2){
     exPhase="raiseEmpty";status("Finishing remaining material — no richer safe stand");
    }else{
     if(state.auto&&room<haulerCapacity(state)-.01)sendRequested=true;
     exPhase="plan";exDelay=8;status("No safe face in "+CLAIM_NAMES[activeClaim(state)]+" — clear access or assign another claim");
    }
    break;
   }
   case "relocate":{
   if(!raise())break;
   if(!curlTo(2.2))break;
   e.reach=approach(e.reach,2.7,dt*rates.reach);
   const swing=angleDelta(e.slew,0);e.slew+=clamp(swing,-dt*rates.swing,dt*rates.swing);
   if(Math.abs(swing)>.02||Math.abs(e.reach-2.7)>.01)break;
   const result=exRoute?followRoute(e,exRoute,dt,1.8,1.3):"blocked";
   if(result==="arrived"||result==="blocked"){
    exRoute=null;exPhase="plan";exDelay=result==="arrived"?.3:3;
    if(result==="arrived"){relocations++;exWeakScoops=0;exFreshRetry=0;status("Fresh dig face reached")}else {exFreshRetry=2;status("Excavator route blocked — replanning");}
    if(autoPhase==="return"||autoPhase==="dockAlign"){autoPhase="wait";dockTarget=null}
    dockCheck=0;truckRoute=null;
   }
   break;
  }
  case "raiseEmpty":if(raise()){exPhase="openEmpty";status("Opening empty bucket")}break;
  case "openEmpty":if(curlTo(0)){exPhase="aimDig";status("Swinging to dig face")}break;
  case "aimDig":if(aim(exJob)){exPhase="lower";status("Lowering bucket")}break;
  case "lower":e.lift=approach(e.lift,exJob.lift,dt*boomLowerRate);if(Math.abs(e.lift-exJob.lift)<.001){e.lift=exJob.lift;exPhase="scoop";status("Scooping material")}break;
  case "scoop":if(curlTo(2.2)){const actual=mass(state.bucket);gainOperatorXp(state,"ex",actual*3);exWeakScoops=actual<WEAK_SCOOP?exWeakScoops+1:0;exPhase=actual>.001?"raiseLoaded":"plan";exDelay=.15;status(actual<WEAK_SCOOP?"Small scoop — monitoring dig face":"Scoop complete")}break;
  case "raiseLoaded":if(raise()){exPhase="closeLoaded";status("Securing bucket")}break;
  case "closeLoaded":if(curlTo(2.2)){exPhase="waitTruck";status("Waiting for hauler")}break;
  case "waitTruck":
   if(room<=1e-6){status("Hauler full");break}
   if(!truckAvailable){status("Waiting for hauler");break}
   exJob=planDump(state,baseY,truckY);
   if(!exJob){status(state.auto?"Finding reachable loading bay":"Truck out of reach — move hauler closer");exDelay=.5;break}
   exPhase="aimDump";status("Swinging over truck");break;
  case "aimDump":
   if(!planDump(state,baseY,truckY)){exPhase="waitTruck";status("Finding reachable loading bay");break}
   exJob=planDump(state,baseY,truckY);
   if(aim(exJob)){e.lift=approach(e.lift,exJob.lift,dt*(exJob.lift<e.lift?boomLowerRate:boomLiftRate));if(Math.abs(e.lift-exJob.lift)<.001){exPhase="dump";status("Dumping into truck")}}break;
  case "dump":
   if(!safeDumpPose(e,baseY,state.truck,truckY)){exPhase="raiseLoaded";exJob=null;status("Realigning — retaining bucket load");break}
   if(curlTo(0)){exPhase="plan";exDelay=.2;status("Truck loaded")}break;
 }
 dirty=true;
}
function dozerWork(d,travel,automatic=false){
 if(travel<=0)return 0;
 let moved=0;
 const sx=Math.sin(d.yaw),sz=Math.cos(d.yaw),point=n=>({x:d.x+sx*n,z:d.z+sz*n});
 const stripBounds=["northClaim","southClaim"].filter(key=>claimOwned(state,key)).map(key=>claimBounds(state,key));
 const reserveBounds=["goldClaim","creekGold","neReserve","seReserve"].filter(key=>claimOwned(state,key)).map(key=>claimBounds(state,key));
 const allowed=(x,z)=>{
  if(Object.keys(state.restored||{}).some(key=>state.restored[key]&&inClaimBounds(claimBounds(state,key),x,z)))return false;
  if(automatic&&Terrain.protectedRamp(state,x,z))return false;
  const reserve=!automatic&&reserveBounds.some(b=>inClaimBounds(b,x,z));
  const newStrip=stripBounds.some(b=>x>=3&&x<=28&&z>=b.z0&&z<=b.z1);
  if(!reserve&&!newStrip&&(x<-28||x>(automatic?28:27.5)||z<(state.northClaim?-18:-12.5)||z>(state.southClaim?18:14.5)||(x<-12&&z>7.5)))return false;
   if(automatic&&!newStrip&&(x<3||z< -11.5||z>11.5))return false;
  if([state.ex,state.truck,...parkedEquipment(state).filter(o=>o!==d),...(dockTarget?[dockTarget]:[])].some(o=>dist({x,z},o)<4))return false;
  return true;
 };
 if(d.blade<.35){
  const n=Terrain.grade(state,point(2.55),point(4.05),(automatic&&state.site==="basin"?Math.min(0,Terrain.sample(state,d.x,d.z,true)):Terrain.sample(state,d.x,d.z,true))+d.blade,travel*dozerBladeGain(d),allowed,automatic);
  moved+=n;
  if(n>0){d.pushed=(d.pushed||0)+n;dirty=true;}
 }
 if(d.ripper>.03){
  const n=Terrain.rip(state,point(-2.35),d.ripper,travel*dozerRipperGain(d),(x,z)=>allowed(x,z)&&(!automatic||x<24),automatic&&state.site==="basin");
  if(n>0){d.ripped=(d.ripped||0)+n;dirty=true;}
  moved+=n;
 }
 if(moved>0)gainOperatorXp(state,"dozer",moved*2);
 return moved;
}
// Work in bounded quarry strips; travel with raised implements, rip first, then push.
 function dozerLaneClearance(z,d){
  // Estimate clearance along the entire work strip, including blade reach.
  const others=[state.ex,state.truck,...parkedEquipment(state).filter(o=>o!==d),...(dockTarget?[dockTarget]:[])];
  return Math.min(...others.map(o=>Math.hypot(o.x-clamp(o.x,4,25.5),o.z-z)));
 }
 function dozerClear(p,d){return [state.ex,state.truck,...parkedEquipment(state).filter(o=>o!==d),...(dockTarget?[dockTarget]:[])].every(o=>dist(p,o)>5.2)}
 function dozerStripSafe(start,end,d){
  let prev=Terrain.sample(state,start.x,start.z,true);
  for(let x=start.x;x<=end.x+.001;x+=.25){const p={x,z:start.z},h=Terrain.sample(state,x,start.z,true);if((state.site==="basin"&&h>1.05)||!dozerClear(p,d)||h<=-3||Math.abs(h-prev)>=.4||Math.abs(Terrain.sample(state,x+1,start.z,true)-h)>=.9)return false;prev=h;}
  return true;
 }
 // Only check stationary equipment. Ignore vehicles so passing traffic cannot trigger recovery.
 function enclosedDozer(d){
  const queue=[[0,0]],seen=new Set([0]);
  for(let i=0;i<queue.length;i++){
   const [a,b]=queue[i],x=d.x+a,z=d.z+b,h=ground(x,z);
   if(Math.abs(a)>=8||Math.abs(b)>=8)return false;
   for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const key=(a+u)*20+b+v;
    if(seen.has(key)||!withinTravelBounds(x+u,z+v))continue;
    const y=ground(x+u,z+v),mid=ground(x+u*.5,z+v*.5);
    if(y<=-3||Math.abs(y-h)>=.95||Math.abs(mid-h)>=.85||Math.abs(mid-y)>=.85)continue;
    seen.add(key);queue.push([a+u,b+v]);
   }
  }
  return true;
 }
 let dozerWatch=null;
 function recoverDozer(){
  const d=state.dozer;if(!d)return false;
  for(const x of [-5,-11,-17,-23])for(const z of [-8,0,-14,5]){
   if(!dozerClear({x,z},d))continue;
   const h=ground(x,z);
   if(Math.abs(h)>.15||[-2,0,2].some(i=>[-2,0,2].some(j=>Math.abs(ground(x+i,z+j)-h)>.2)))continue;
   Object.assign(d,{x,z,yaw:Math.PI/2,blade:.7,ripper:0});
   dozerJob=null;dozerRetry=2;dozerWatch=null;dozerBlockedUntil.clear();
   dozerStatus="Recovered to level ground";dirty=true;return true;
  }
  return false;
 }
 function dozerAI(dt){
  const d=state.dozer;if(!d?.auto||selected==="dozer")return;
  if(state.restoration){dozerStatus="Restoring "+CLAIM_NAMES[state.restoration.claim]+" — "+Math.round(Math.min(1,state.restoration.elapsed/state.restoration.duration)*100)+"%";dozerJob=null;return;}
  if(state.roadRepair){dozerStatus="Repairing haul road — "+Math.round((1-(state.roadWear||0))*100)+"% good";dozerJob=null;return;}
  if(!dozerWatch||dist(d,dozerWatch)>.65)dozerWatch={x:d.x,z:d.z,time:0};
  dozerWatch.time+=dt;
  if(dozerWatch.time>=12){
   dozerWatch.time=0;
   if(enclosedDozer(d)&&recoverDozer())return;
  }
  dozerClock+=dt;dozerRetry=Math.max(0,dozerRetry-dt);
  const raise=()=>{d.blade=Math.min(.7,d.blade+dt*.7);d.ripper=Math.max(0,d.ripper-dt*.65);dirty=true;return d.blade>=.699&&d.ripper<=.001};
  const stop=(msg,delay=4,blocked=true)=>{if(blocked&&dozerJob)dozerBlockedUntil.set(dozerJob.z,dozerClock+25);dozerStatus=msg;dozerJob=null;dozerRetry=delay;raise()};
  if(!dozerJob){
   if(!raise()||dozerRetry>0)return;
   d.completed=Array.isArray(d.completed)?d.completed:[];
   const hasPile=z=>{for(let x=6;x<24;x+=.5)for(let dz=-.5;dz<=.5;dz+=.5){const c=state.surface[Landscape.id(x,z+dz)];if(c&&mass(c)>.12*5/36)return true;}return false;};
   const extraLanes=["northClaim","southClaim"].filter(key=>claimMineable(state,key)).flatMap(key=>{const b=claimBounds(state,key);return [b.z0+2,b.z0+4];});
   const workKey=activeClaim(state),workBounds=claimBounds(state,workKey),priority=z=>workKey==="northClaim"||workKey==="southClaim"?Number(z>=workBounds.z0&&z<workBounds.z1):0;
   const lanes=[-10,-8,-6,-4,-2,0,2,4,6,8,10,...extraLanes].filter(z=>(!d.completed.includes(z)||hasPile(z)||Terrain.sample(state,12,z,true)>-.75)&&(dozerBlockedUntil.get(z)||0)<=dozerClock).map(z=>({z,clearance:dozerLaneClearance(z,d)})).sort((a,b)=>Number(d.completed.includes(a.z))-Number(d.completed.includes(b.z))||priority(b.z)-priority(a.z)||b.clearance-a.clearance||Math.abs(d.z-a.z)-Math.abs(d.z-b.z)).map(l=>l.z);
   // Keep full passes where possible, then use safe sections on either side of a cut.
   search:for(const [from,to] of [[7,21.5],[14,21.5],[7,13],[10,17],[17,21.5]]){
    for(const z of lanes){
     if(routeBudgetExhausted())break search;
     if(Math.abs(z)<=10&&claimRestored(state,"original"))continue;
     const start={x:from,z},end={x:to,z};
     if(!dozerStripSafe(start,end,d))continue;
     let available=false,cleanup=false;
     for(let x=from-2;x<=to+2;x+=.5){
      const cell=state.surface[Landscape.id(x,z)];
      if(!cell||Terrain.protectedRamp(state,x,z))continue;
      if(x<=to-2&&cell.iron!==undefined&&cell.base>-.8)available=true;
      if(x>=from&&mass(cell)>.12*5/36)cleanup=true;
     }
     if(!available&&!cleanup)continue;
     const pushStart={x:from-3,z};
     const bladeStart=dozerStripSafe(pushStart,end,d)?pushStart:start;
     const target=cleanup?bladeStart:start;
     const route=routeBetween(d,target,state.ex,d,[state.truck]);if(!route)continue;
     dozerJob={z,start,end,bladeStart,phase:"approach",route,cleanup};break search;
    }
   }
   if(!dozerJob){dozerStatus=lanes.length?"Waiting for a safe fresh work strip":"All assigned strips prepared";dozerRetry=5;return}
  }
  const j=dozerJob;
  if(j.phase==="approach"||j.phase==="return"){
   if(!raise())return;
   dozerStatus=j.phase==="approach"?"Travelling to rip strip":"Returning for blade pass";
   const result=followRoute(d,j.route,dt,2.3,1.4);
   if(result==="blocked"){stop("Waiting: travel path blocked");return}
   if(result==="arrived")j.phase=j.phase==="approach"&&!j.cleanup?"rip":"push";
   return;
  }
  if(!dozerClear(d,d)){stop("Waiting: equipment nearby");return}
  const delta=angleDelta(d.yaw,Math.PI/2);
  if(Math.abs(delta)>.045){d.yaw+=clamp(delta,-dt*1.4,dt*1.4);dirty=true;return}
  const ripping=j.phase==="rip";
  dozerStatus=ripping?"Ripping hard ground":"Pushing loose material";
  d.blade=ripping?Math.min(.7,d.blade+dt*.7):Math.max(-.07,d.blade-dt*.7);
  d.ripper=ripping?Math.min(.32,d.ripper+dt*.65):Math.max(0,d.ripper-dt*.65);dirty=true;
  if(ripping?d.ripper<.319||d.blade<.69:d.ripper>.001||d.blade>-.069)return;
  const remaining=j.end.x-d.x,n=Math.min(1.05*dt,remaining);
  if(remaining<=.01){
   if(ripping){const route=routeBetween(d,j.bladeStart||j.start,state.ex,d,[state.truck]);if(!route){stop("Waiting: return path blocked");return}j.phase="return";j.route=route;return}
   dozerBlockedUntil.set(j.z,dozerClock+60);if(j.start.x===7&&j.end.x===21.5&&!d.completed.includes(j.z))d.completed.push(j.z);stop("Blade pass finished — spoil ready for loader",2,false);return;
  }
  if(!dozerClear({x:d.x+n,z:d.z},d)){stop("Waiting: equipment in work strip");return}
  if(!advance(d,n,0)){
   if(ripping){j.phase="push";j.cleanup=true;return;}
   if(dozerWork(d,Math.max(n,dt*1.05),true)>1e-8){dozerStatus="Grading loose pile before advancing";return;}
   stop("Waiting: unsafe ground or no room to spread pile");return;
  }
  dozerWork(d,n,true);
 }

// Loader retrieves loose spoil from the dozer's eastern staging edge, including material left just inside the claim.
let stockAreaCache={key:null,areas:[]};
function stockAreas(){const key=[state.northClaim,state.southClaim,state.separateClaims?.northClaim,state.separateClaims?.southClaim].join(":");if(stockAreaCache.key!==key){stockAreaCache={key,areas:["original","northClaim","southClaim"].filter(k=>claimOwned(state,k)).map(k=>{const b=claimBounds(state,k);return [21.5,29.5,b.z0,b.z1,false];})};}return stockAreaCache.areas;}
// Only loose material outside the live receiving cells needs loader assistance.
function yardSpill(x,z){
 return x>=-30&&x<=-15&&z>=7&&z<=15&&!Terrain.intakeZone(x,z);
}
function loaderPickupCell(k){const {x,z}=Landscape.coords(k);
 if(state.dozer?.auto&&dozerJob?.end&&Math.abs(z-dozerJob.z)<2.2&&x>=dozerJob.bladeStart.x-2&&x<=dozerJob.end.x+4.5)return false;
 return stockCell(k);
}
function stockCell(k){const {x,z}=Landscape.coords(k);
 if(state.surface[k]?.iron!==undefined&&(mass(state.surface[k])>0||state.surface[k].base>0&&state.surface[k].surveyHeight)&&!Terrain.protectedRamp(state,x,z))return true;
 return yardSpill(x,z)||(!!(state.pitRamp||state.claimRamps)&&Terrain.rampStock(x,z))||!Terrain.protectedRamp(state,x,z)&&stockAreas().some(([x0,x1,z0,z1])=>x>=x0&&x<=x1&&z>=z0&&z<=z1);}

function loaderYield(c){return mass(c)+(c.surveyHeight?Math.max(0,c.base)*5/36:0);}
function stockNear(p){
 let total=0;
 for(let i=Math.ceil(2*(p.x-1.15));i<=2*(p.x+1.15);i++)for(let j=Math.ceil(2*(p.z-1.15));j<=2*(p.z+1.15);j++){
  if(Math.hypot(i/2-p.x,j/2-p.z)>=1.15)continue;
  const k=Landscape.id(i/2,j/2),c=state.surface[k];if(c&&loaderPickupCell(k))total+=loaderYield(c);
 }
 return total;
}
function loaderAI(dt){
 const o=state.loader;if(!o?.auto||selected==="loader")return;
 loaderRetry=Math.max(0,loaderRetry-dt);
 const obstacles=()=>[state.ex,state.truck,...parkedEquipment(state).filter(p=>p!==o),...(dockTarget?[dockTarget]:[])];
 const clear=p=>obstacles().every(q=>dist(p,q)>=3.8);
 const route=p=>routeBetween(o,p,state.ex,o,[state.truck,...(dockTarget?[dockTarget]:[])]);
 const stand=(p,yaw,lift,curl)=>{
  const reach=.65+2.35*Math.cos(lift)+.8*Math.cos(curl);
  return {x:p.x-Math.sin(yaw)*reach,z:p.z-Math.cos(yaw)*reach,yaw,lift,curl};
 };
 const turn=yaw=>{const d=angleDelta(o.yaw,yaw);o.yaw+=clamp(d,-dt*1.5,dt*1.5);dirty=true;return Math.abs(d)<.035;};
 const pose=(lift,curl)=>{o.lift=approach(o.lift,lift,dt*.82);o.curl=approach(o.curl,curl,dt*.95);dirty=true;return Math.abs(o.lift-lift)<.015&&Math.abs(o.curl-curl)<.015;};
 const retry=(status)=>{loaderJob=null;loaderRetry=2;loaderStatus=status;};
 if(!loaderJob){
  if(loaderRetry>0)return;
  const carrying=mass(o.cargo)>1e-8;
  if(carrying&&!state.buyer&&["loaderTravel","loaderAlign"].includes(loaderHauler()?.job.phase)){
   o.waitForDriver=(o.waitForDriver||0)+dt;
   if(o.waitForDriver<18){loaderStatus="Driver approaching loading bay";return;}
  }else o.waitForDriver=0;
  const choices=[];
  if(state.buyer?.phase==="arrive"&&!carrying){loaderStatus="Waiting for landscaping truck";loaderRetry=.5;return;}
  const buyer=state.buyer?.phase==="load"&&state.buyer;
  if(buyer&&carrying&&topsoilOnly(o.cargo)){
   const p={x:-36.55,z:1.15};
   for(const yaw of [0,Math.PI,-Math.PI/2,Math.PI/2]){
    const q=stand(p,yaw,.72,-.65);
    if(clear(q)&&withinTravelBounds(q.x,q.z))choices.push({q,p,score:-dist(o,q),kind:"buyerDump"});
   }
  }else if(buyer&&!carrying&&yardTons(state)>.01){
   for(let x=-36;x<=-32;x+=.5)for(let z=-9;z<=-5;z+=.5){
    const k=Landscape.id(x,z),cell=state.surface[k];if(!cell||!yardCell(k)||!topsoilOnly(cell))continue;
    const p={x,z};
    for(const yaw of [0,Math.PI,-Math.PI/2,Math.PI/2]){
     const q=stand(p,yaw,-.55,.1);
     if(withinTravelBounds(q.x,q.z)&&clear(q)&&Math.abs(ground(q.x,q.z))<.5)choices.push({q,p,score:cell.dirt-dist(o,q)*.025,kind:"scoop",yard:true});
    }
   }
  }else if(carrying&&loaderHauler()?.job.phase==="loaderWait"){
    const v=loaderHauler();
    if(v.job.phase!=="loaderWait"||mass(v.load)>=haulerCapacity(state,v.truck)-1e-6){retry("Waiting for stockpile hauler");return;}
    const q=loaderTruckStand(v.truck),p={x:v.truck.x-1.5,z:v.truck.z};
    if(clear(q)&&Math.abs(ground(q.x,q.z))<.5)choices.push({q,p,score:0,kind:"truckDump",truckId:v.id});
   }else if(carrying){
    const p={x:-19,z:11};
   for(const yaw of [0,Math.PI,-Math.PI/2,Math.PI/2]){
    const q=stand(p,yaw,.55,-.65);
    if(clear(q)&&Math.abs(ground(q.x,q.z))<.5)choices.push({q,p,score:-dist(o,q),kind:"dump"});
   }
  }else{
   const areas=stockAreas().slice();
   areas.push([-30,-15,7,15,true,true]);
   // Sample a bounded set of loose patches. Advance the cursor on failed route searches.
   const tiles=state.tiles;
   let checked=0,found=0;
   while(checked++<tiles.length&&found<12){
    const tile=tiles[loaderAI.cursor||0];loaderAI.cursor=((loaderAI.cursor||0)+1)%tiles.length;
    let best=0,point=null;
    for(let a=-3;a<3;a++)for(let b=-3;b<3;b++){
     const x=tile.x+a/2,z=tile.z+b/2,k=Landscape.id(x,z),cell=state.surface[k];
     if(cell&&loaderYield(cell)>best&&loaderPickupCell(k)&&Terrain.sample(state,x,z)<1.45){best=loaderYield(cell);point={x,z};}
    }
    if(point){areas.push([point.x,point.x,point.z,point.z,true,false,true]);found++;}
   }
   if(state.pitRamp||state.claimRamps)areas.push([-12,-3,18,25,true]);
   for(const [x0,x1,z0,z1,west,spill,face] of areas)for(let x=x0;x<=x1;x+=.5)for(let z=z0;z<=z1;z+=.5){
    if(spill){
     const cell=state.surface[Landscape.id(x,z)];
     if(!cell||mass(cell)<1e-8||!yardSpill(x,z))continue;
    }
    const p={x,z},amount=stockNear(p);if(amount<.035)continue;
    for(const yaw of (west?[0,Math.PI,Math.PI/2,-Math.PI/2]:[-Math.PI/2,-Math.PI/4,-3*Math.PI/4,0,Math.PI])){
     const q=stand(p,yaw,-.55,.1);
     if((face&&reservedWork(state,q.x,q.z))||(!west&&q.x<23)||!withinTravelBounds(q.x,q.z)||!clear(q))continue;
     const h=ground(q.x,q.z);
     if(face&&Math.abs(h-ground(x,z))>1.2)continue;
     if(h<=-3||h-Terrain.sample(state,q.x,q.z,true)>.55||[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>Math.abs(ground(q.x+dx,q.z+dz)-h)>.7))continue;
     choices.push({q,p,spill,face,score:(spill?10:0)+Math.min(loaderCapacity(state),amount)*4-dist(o,q)*.12+(yaw===-Math.PI/2?.5:0),kind:"scoop"});
    }
   }
  }
  choices.sort((a,b)=>b.score-a.score);
  // Resume scanning after a failed route instead of attempting the same first stand forever.
   if(choices.length){
    for(let i=0;i<Math.min(choices.length,24);i++){
     if(routeBudgetExhausted())break;
     const c=choices[loaderChoiceCursor%choices.length];loaderChoiceCursor++;
     const path=route(c.q);
     if(path){loaderJob={...c,path,phase:"travel",taken:0};loaderChoiceCursor=0;break;}
    }
   }else loaderChoiceCursor=0;
  if(!loaderJob){
   if(!carrying&&o.x<25){for(const p of [{x:36,z:0},{x:36,z:23},{x:36,z:-23}]){if(!clear(p))continue;const path=route(p);if(path){loaderJob={q:p,path,kind:"park",phase:"travel"};break;}}}
   if(!loaderJob){
     const v=carrying&&loaderHauler();
     if(v?.job?.phase==="loaderWait"&&!routeBudgetExhausted()){
      v.job.blockedPlans=(v.job.blockedPlans||0)+1;
      if(v.job.blockedPlans>=4){
       v.job.blockedPlans=0;v.job.bayIndex=((v.job.bayIndex||0)+1)%4;
       delete v.job.bay;v.job.phase="loaderTravel";fleetRoutes.delete(v.id);dirty=true;
      }
     }
     retry(carrying?(loaderHauler()?"Waiting for clear truck loading bay":"Waiting for clear receiving apron"):(choices.length?"Waiting for reachable stockpile route":"Waiting for loose stockpile material"));return;
    }
  }
 }
 const j=loaderJob;
  if(j.kind==="dump"&&!state.buyer&&loaderHauler()?.job.phase==="loaderWait"&&o.x>5){retry("Switching to stockpile hauler");return;}
  if(j.kind==="truckDump"&&!state.parkedHaulers.some(v=>v.id===j.truckId&&v.job?.phase==="loaderWait"&&mass(v.load)<haulerCapacity(state,v.truck)-1e-6)){retry("Waiting for stockpile hauler");return;}
  if(j.phase==="travel"){
  loaderStatus=j.kind==="scoop"?"Travelling to stockpile":j.kind==="dump"?"Carrying material to receiving":j.kind==="truckDump"?"Carrying material to stockpile hauler":"Clearing haul road";
  if(!pose(.15,.6))return;
  const result=followRoute(o,j.path,dt,3.4,1.5);
  if(result==="blocked"){retry("Waiting for clear route");return;}
  if(result==="arrived"){if(j.kind==="park"){retry("Waiting for loose stockpile material");return;}j.phase="work";}
  return;
 }
 if(!clear(o)){retry("Waiting for nearby equipment");return;}
 if(!turn(j.q.yaw))return;
 if(j.kind==="scoop"){
  loaderStatus=j.yard?"Loading resale topsoil":j.spill?"Cleaning conveyor spill":j.face?"Collecting loose material":"Scooping side stockpile";
  if(j.phase==="work"&&!pose(-.55,.1))return;
  j.phase="scoop";
  const p=loaderPose(o);
  const room=Math.max(0,loaderCapacity(state)-mass(o.cargo));
  const got=Terrain.scoopLoose(state,p,1.15,Math.min(room,dt*2.4*(operatorSpec(state,"loader")==="quick"?1.2:1)),j.yard?k=>yardCell(k)&&topsoilOnly(state.surface[k]):loaderPickupCell,true);
  Terrain.add(o.cargo,got);if(mass(got)>0){gainOperatorXp(state,"loader",mass(got)*2);emitMaterial("scoop",got,{...p,y:Math.max(p.y,ground(p.x,p.z)+.08)},o.yaw+Math.PI,ground(p.x,p.z));dirty=true;j.taken+=mass(got);}
  if(room<=.01||mass(got)<1e-8){if(mass(o.cargo)>1e-8){loaderJob=null;loaderRetry=0;}else retry("No loose material in reach");}
  return;
 }
 if(j.kind==="buyerDump"){
   const b=state.buyer;
   if(!b||b.phase!=="load"){retry("Buyer departed");return;}
   loaderStatus="Loading landscaping truck";
   if(!pose(j.q.lift,j.q.curl))return;
   const p=loaderPose(o);
   if(!aboveBed(p,b.truck,ground(b.truck.x,b.truck.z))){retry("Aligning with buyer");return;}
   Terrain.add(b.load,Terrain.take(o.cargo,Math.min(mass(o.cargo),dt*3.5,16-b.load.dirt)));dirty=true;
   if(mass(o.cargo)<1e-8||b.load.dirt>=15.999999){loaderJob=null;loaderRetry=0;}
   return;
 }
 if(j.kind==="truckDump"){
   const v=state.parkedHaulers.find(v=>v.id===j.truckId);
   loaderStatus="Loading "+haulerName(v.id)+" · "+fmtT(mass(v.load))+"/"+haulerCapacity(state,v.truck)+" t";
   if(!pose(j.q.lift,j.q.curl))return;
   const p=loaderPose(o);
   if((v.truck.tip||0)>.1||!aboveBed(p,v.truck,ground(v.truck.x,v.truck.z))){retry("Realigning with stockpile hauler");return;}
   const total=mass(o.cargo),n=Math.min(total,dt*3.5,Math.max(0,haulerCapacity(state,v.truck)-mass(v.load)));
   if(n>0){
    const cargo=Terrain.take(o.cargo,n);Terrain.add(v.load,cargo);emitMaterial("loaderDump",cargo,p,o.yaw,ground(v.truck.x,v.truck.z)+1.45);v.job.blockedPlans=0;dirty=true;
   }
   if(mass(o.cargo)<1e-8||mass(v.load)>=haulerCapacity(state,v.truck)-1e-6){loaderJob=null;loaderRetry=0;}
   return;
  }
  loaderStatus="Feeding receiving apron";
 if(!pose(.55,-.65))return;
 const p=loaderPose(o);
 if(Math.abs(p.x+19)>.35||Math.abs(p.z-11)>.35){retry("Realigning with receiving apron");return;}
 const total=mass(o.cargo),n=Math.min(total,dt*3.5);
 if(n>0){
  const cargo=Terrain.take(o.cargo,n);
  Terrain.deposit(state,{x:-19,z:11},cargo.dirt,cargo.ore,cargo.gravel);emitMaterial("loaderDump",cargo,p,o.yaw,ground(-19,11));dirty=true;
 }
 if(mass(o.cargo)<1e-8){loaderJob=null;loaderRetry=0;}
}

function menuOpen(){return $("dealerPanel").open||$("optionsPanel").open||$("marketPanel").open||$("crewPanel").open||$("reportPanel")?.open||$("offlinePanel")?.open||false;}
 // Sound effects: off until the player turns them on. Built from Web Audio tones, no files.
 let audio=null,audioMaster=null,soundEngineGain=null,soundEngineFilter=null,soundOsc1=null,soundOsc2=null,soundNoise=null;
 let soundCash=state.cash,soundBeepAt=0,soundScrapeAt=0,soundChimeAt=0;
 function ensureAudio(){
  if(audio)return audio;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
  try{
   audio=new AC();audioMaster=audio.createGain();audioMaster.gain.value=.55;audioMaster.connect(audio.destination);
   soundEngineGain=audio.createGain();soundEngineGain.gain.value=0;
   soundEngineFilter=audio.createBiquadFilter();soundEngineFilter.type="lowpass";soundEngineFilter.frequency.value=190;
   soundOsc1=audio.createOscillator();soundOsc1.type="sawtooth";soundOsc1.frequency.value=48;
   soundOsc2=audio.createOscillator();soundOsc2.type="triangle";soundOsc2.frequency.value=72;
   const g2=audio.createGain();g2.gain.value=.4;
   soundOsc1.connect(soundEngineFilter);soundOsc2.connect(g2);g2.connect(soundEngineFilter);soundEngineFilter.connect(soundEngineGain);soundEngineGain.connect(audioMaster);
   soundOsc1.start();soundOsc2.start();
   const len=Math.floor(audio.sampleRate*.35);soundNoise=audio.createBuffer(1,len,audio.sampleRate);const d=soundNoise.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  }catch(e){audio=null;}
  return audio;
 }
 function unlockAudio(){
  if(state.sound!==true)return;
  const a=ensureAudio();
  if(a&&a.state==="suspended")a.resume().catch(()=>{});
 }
 function audioTone(freq,duration,type="sine",volume=.04,slideTo=0,delay=0){
  if(!state.sound||!audio||audio.state==="suspended")return;
  const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();
  o.type=type;o.frequency.setValueAtTime(freq,t);if(slideTo)o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+duration);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  o.connect(g);g.connect(audioMaster);o.start(t);o.stop(t+duration+.03);
 }
 function audioNoise(duration,volume=.05,frequency=520,type="bandpass",delay=0){
  if(!state.sound||!audio||!soundNoise||audio.state==="suspended")return;
  const t=audio.currentTime+delay,src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
  src.buffer=soundNoise;f.type=type;f.frequency.value=frequency;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  src.connect(f);f.connect(g);g.connect(audioMaster);src.start(t);src.stop(t+duration+.02);
 }
 function soundCue(kind){
  if(!state.sound)return;
  if(!audio)ensureAudio();if(!audio)return;if(audio.state==="suspended")audio.resume().catch(()=>{});
  const now=performance.now();
  if(kind==="chime"){if(now-soundChimeAt<350)return;soundChimeAt=now;audioTone(880,.12,"sine",.045);audioTone(1320,.16,"sine",.04,0,.09);}
  else if(kind==="beep"){if(now-soundBeepAt<650)return;soundBeepAt=now;audioTone(760,.13,"square",.025);}
  else if(kind==="scrape"){if(now-soundScrapeAt<170)return;soundScrapeAt=now;audioNoise(.16,.05,420,"bandpass");}
  else if(kind==="dump"){if(now-soundScrapeAt<170)return;soundScrapeAt=now;audioNoise(.22,.055,240,"lowpass");audioTone(95,.18,"sine",.035,60);}
 }
 function updateSound(dt){
  if(!state.sound||!audio)return;
  if(state.cash>soundCash+1)soundCue("chime");
  const moving=selected!=="watch"&&(down("w")||down("s")||down("a")||down("d"));
  const working=state.exAuto||state.auto||state.dozer?.auto||state.loader?.auto;
  const load=selected==="watch"?(working?.55:.12):(moving?.8:.35);
  if(audio.state==="running"&&soundEngineGain){
   soundEngineGain.gain.setTargetAtTime(load*.05,audio.currentTime,.25);
   if(soundOsc1)soundOsc1.frequency.setTargetAtTime(44+load*24,audio.currentTime,.3);
   if(soundOsc2)soundOsc2.frequency.setTargetAtTime(66+load*38,audio.currentTime,.3);
  }
  if((state.auto&&(autoPhase==="reverse"||autoPhase==="align"))||(selected==="truck"&&!menuOpen()&&down("s")))soundCue("beep");
  if(state.exAuto&&(exPhase==="scoop"||exPhase==="dump"))soundCue(exPhase==="scoop"?"scrape":"dump");
  else if(selected==="ex"&&!state.exAuto&&!menuOpen()&&(down("j")||down("k"))){const e=state.ex,p=tip();if(down("j")&&p.y<ground(e.x,e.z)+2.2)soundCue("scrape");else if(down("k")&&mass(state.bucket)>.05)soundCue("dump");}
  soundCash=state.cash;
 }
 function tick(dt){
 routingDeadline=performance.now()+8;
 try{
let turn=0,speed=0;if(selected!=="watch"&&!menuOpen()){const o=state[selected];turn=axis("d","a");speed=axis("w","s");if(touchMode.matches){const m=selected==="ex"?trackMix(-touch.trackL.y,-touch.trackR.y):{speed:-touch.left.y,turn:touch.left.x};turn=clamp(turn+m.turn,-1,1);speed=clamp(speed+m.speed,-1,1)}if(selected==="ex"&&state.exAuto&&(Math.abs(turn)+Math.abs(speed)+Math.abs(axis("e","q"))+Math.abs(axis("r","f"))+Math.abs(axis("x","z"))+Math.abs(axis("j","k"))+(touchMode.matches?Math.abs(touch.left.x)+Math.abs(touch.left.y)+Math.abs(touch.right.x)+Math.abs(touch.right.y):0)>.01)){state.exAuto=false;exPhase="plan";exJob=null;dirty=true;say("Manual excavator control — operator paused.")}if(selected==="truck"){const bedCommand=clamp(axis("u","i")+(touchMode.matches?-touch.right.y:0),-1,1);if(bedCommand)tipTruck(dt*state.sensitivity/100,bedCommand);if((o.tip||0)>.12){if(Math.abs(turn)+Math.abs(speed)>.01)say("Lower the dump bed before driving.");turn=0;speed=0}}const manualGain=state.sensitivity/100;turn*=manualGain;speed*=manualGain;o.yaw+=turn*dt*1.45;if(turn)dirty=true;if(selected==="dozer"){const blade=clamp(axis("r","f")+(touchMode.matches?-touch.right.y:0),-1,1),rip=clamp(axis("j","k")+(touchMode.matches?-touch.right.x:0),-1,1);o.blade=clamp(o.blade+blade*dt*.7*manualGain,-.45,.95);o.ripper=clamp(o.ripper+rip*dt*.65*manualGain,0,.8);if(blade||rip)dirty=true;if(speed){const travel=speed*dt*((o.blade<.15||o.ripper>.03)?1.6:2.8);if(advance(o,Math.sin(o.yaw)*travel,Math.cos(o.yaw)*travel)&&travel>0)dozerWork(o,travel)}}else if(selected==="loader"){if(speed)advance(o,Math.sin(o.yaw)*speed*dt*3.4,Math.cos(o.yaw)*speed*dt*3.4);operateLoader(o,dt,speed)}else if(speed)advance(o,Math.sin(o.yaw)*speed*dt*(selected==="ex"?2.6:haulerDriveSpeed(state,o,state.load)),Math.cos(o.yaw)*speed*dt*(selected==="ex"?2.6:haulerDriveSpeed(state,o,state.load)));
if(selected==="ex"&&!state.exAuto){const e=state.ex,sw=clamp(axis("e","q")+(touchMode.matches?touch.left.x:0),-1,1),li=clamp(axis("r","f")+(touchMode.matches?-touch.right.y:0),-1,1),re=clamp(axis("x","z")+(touchMode.matches?-touch.left.y:0),-1,1),curl=clamp(axis("j","k")+(touchMode.matches?-touch.right.x:0),-1,1);const rates=exRates();e.slew=(e.slew+sw*dt*rates.swing+Math.PI*4)%(Math.PI*2);e.lift=clamp(e.lift+li*dt*rates.boom,-3,3.5);e.reach=clamp(e.reach+re*dt*rates.reach,2.7,7);e.reach=pinReach(e);if(curl)operateBucket(dt,curl);if(sw||li||re||curl)dirty=true}
}
if(state.buyer){const receipt=buyerStep(state,dt);dirty=true;if(receipt)say("Topsoil sold · +$"+Math.round(receipt));}
const restoredNow=updateRestoration(state,dt);if(restoredNow){dirty=true;say(restoredNow.name+" restored to safe ground. Reclamation grant "+prodMoney(restoredNow.grant)+" paid."+(restoredNow.unlocked?" · North Creek Gold unlocked in Crews.":""));soundCue("chime");}if(serviceHaulRoad(state,dt)>0)dirty=true;const workingRamp=serviceRampPriority(dt);if(!workingRamp){const loaderFirst=state.loader?.auto&&!loaderJob&&loaderRetry<=dt;if(loaderFirst)loaderAI(dt);if(state.auto)driveAI(dt);if(state.exAuto)excavatorAI(dt,selected==="truck"&&(Math.abs(turn)+Math.abs(speed)>.01));scheduleLoaderHauler();unloadTruck(dt);dispatchParkedFull();backgroundDrive(dt);dozerAI(dt);if(!loaderFirst)loaderAI(dt);}if(updateExtraCrews(state,dt)>0)dirty=true;if(Terrain.intake(state,dt)>0)dirty=true;if(Terrain.processGold(state,dt)>0)dirty=true;const closedShift=updateShift(state,dt);if(closedShift){dirty=true;if(closedShift.tons>0||closedShift.cash>0){say("Shift "+closedShift.number+" closed: "+fmtT(closedShift.tons)+" t delivered, "+prodMoney(Math.round(closedShift.cash))+" revenue.");soundCue("chime");}}if(updateCoach(state))dirty=true;if(updateWorldClock(state,dt))dirty=true;crewWatchdog(dt);repeat+=dt;if(repeat>.25){hud();repeat=0}lastSave+=dt;if(lastSave>10){if(dirty)save(false);lastSave=0}updateSound(dt);}finally{routingDeadline=Infinity}}
function refreshFleetDiagnostics(){const panel=$("optionsPanel"),diag=$("fleetDiagnostics");if(!panel.open||$("optionDiagnostics").hidden)return;let info=state.parkedHaulers.map(v=>haulerName(v.id)+": "+(v.job?v.job.phase:v.hired?"queued":"parked")+" / "+fmtT(mass(v.load))+" t").join("\n")+"\n"+"Excavator: "+(state.exAuto?"AUTO":"MANUAL")+" / "+exPhase+"\nHauler "+state.haulerId+": "+(state.auto?"AUTO":"MANUAL")+" / "+autoPhase+"\nBucket: "+fmtT(mass(state.bucket))+" t | Cargo: "+fmtT(mass(state.load))+" t\nExcavator position: "+state.ex.x.toFixed(1)+", "+state.ex.z.toFixed(1)+" | Ground "+ground(state.ex.x,state.ex.z).toFixed(1)+" m\nHauler position: "+state.truck.x.toFixed(1)+", "+state.truck.z.toFixed(1)+" | Ground "+ground(state.truck.x,state.truck.z).toFixed(1)+" m\n"+exStatus;const l=state.loader,d=state.dozer;if(l)info+="\nLoader: "+(l.auto?"AUTO / "+loaderStatus:"MANUAL")+" / "+fmtT(mass(l.cargo))+" t";if(d)info+="\nDozer: "+(d.auto?"AUTO / "+dozerStatus:"MANUAL")+" / ripped "+fmtT(d.ripped||0)+" t / pushed "+fmtT(d.pushed||0)+" t";if(diag.textContent!==info)diag.textContent=info;}
 function baseHud(){$("truckSelect").textContent=haulerLabel(state.haulerId,state.truck);updateHaulerSelectors();$("resumeFleet").hidden=false;$("resumeFleet").disabled=!(state.hired||state.exHired||state.dozer?.hired||state.loader?.hired);$("resumeFleet").textContent=state.auto&&state.exAuto?"Restart operators":"Resume operators";for(const id of ["sensitivity","cameraSensitivity"]){const slider=$(id),readout=$(id+"Value"),value=String(state[id]);if(slider.value!==value)slider.value=value;if(readout.textContent!==value+"%")readout.textContent=value+"%";}$("quickRecover").hidden=!recoveryNeeded;$("hud").classList.toggle("watching",selected==="watch");$("watchSelect").classList.toggle("active",selected==="watch");$("sendTruck").hidden=!(state.auto&&autoPhase==="wait"&&mass(state.load)>.01&&mass(state.load)<haulerCapacity(state)-1e-6);$("sendTruck").disabled=sendRequested;$("sendTruck").textContent=sendRequested?"Dispatch queued":"Send partial load";$("mobileControls").classList.toggle("truck",selected==="truck");$("leftTitle").textContent=selected==="ex"?"Left joystick":"Drive joystick";$("leftHelp").textContent=selected==="ex"?"Swing · stick in/out":"Forward/reverse · steer";$("leftStick").setAttribute("aria-label",selected==="ex"?"Left joystick: swing and reach":"Truck drive and steering");$("rightTitle").textContent=selected==="truck"?"Dump bed":"Right joystick";$("rightHelp").textContent=selected==="truck"?"↑ Raise · ↓ Lower":"Boom · left curl / right dump";$("rightStick").setAttribute("aria-label",selected==="truck"?"Dump bed: push up to raise, down to lower":"Right joystick: boom and bucket curl");$("cash").textContent="$"+Math.floor(state.cash).toLocaleString();$("bucket").textContent=fmtT(mass(state.bucket))+"/"+excavatorCapacity(state)+" t";$("cargo").textContent=fmtT(mass(state.load))+"/"+haulerCapacity(state)+" t";$("sold").textContent=fmtT(state.sold)+" t";$("exSelect").classList.toggle("active",selected==="ex");$("truckSelect").classList.toggle("active",selected==="truck");$("auto").textContent=!state.hired?"Hire truck driver $500":state.auto?"Truck driver: active":"Truck driver: paused";$("autoEx").textContent=!state.exHired?"Hire excavator $750":state.exAuto?"Excavator: auto":"Excavator: paused";$("autoEx").classList.toggle("active",!!state.exAuto);$("auto").classList.toggle("active",state.auto);$("tipUp").hidden=selected!=="truck"||touchMode.matches;$("tipDown").hidden=selected!=="truck"||touchMode.matches;$("tipUp").disabled=(state.truck.tip||0)>=1.019;$("tipDown").disabled=(state.truck.tip||0)<=.001;$("arm").style.opacity=selected==="ex"?"1":".45";$("arm").querySelectorAll("button").forEach(b=>b.disabled=selected!=="ex");$("objective").textContent=state.sold?"Quarry operating · expand production":"Deliver your first load";const e=state.ex,pose=bucketPose(e,ground(e.x,e.z)),t=tileAt(pose.tooth.x,pose.tooth.z),aligned=aboveBed(pose.outlet,state.truck,ground(state.truck.x,state.truck.z),true);$("detail").textContent=selected!=="truck"&&state.exAuto?"Operator: "+(exStatus||"Starting")+(state.auto?" · Truck: "+(autoPhase==="wait"?"waiting for full load "+fmtT(mass(state.load))+"/"+haulerCapacity(state)+" t":autoPhase==="return"?"returning":autoPhase==="tip"?"tipping":autoPhase==="lower"?"lowering bed":autoPhase==="align"||autoPhase==="reverse"?"backing into hopper":"hauling"):""):selected==="ex"?(aligned?"Over truck bed · uncurl right":"Teeth "+pose.tooth.y.toFixed(1)+" m · "+(t?"ground "+t.h.toFixed(1)+" m":"outside dig area")):selected==="watch"?"Watching all machines · "+(state.auto?(autoPhase==="wait"?"Truck waiting: "+fmtT(mass(state.load))+"/"+haulerCapacity(state)+" t":autoPhase==="return"?"Truck returning":autoPhase==="tip"?"Truck unloading":autoPhase==="lower"?"Truck lowering bed":autoPhase==="align"||autoPhase==="reverse"?"Truck backing into hopper":"Truck hauling"):"Truck operator paused"):"Bed "+Math.round((state.truck.tip||0)*180/Math.PI)+"° · "+(rearOverHopper(state.truck)?"Aligned — raise bed":"Reverse onto hopper facing east · "+dist(state.truck,sales).toFixed(1)+" m")}
function fleetLoadHud(){const l=state.loader;$("loaderLoadStat").hidden=!l;$("loaderLoad").textContent=l?fmtT(mass(l.cargo))+"/"+loaderCapacity(state)+" t":"";$("cargoLabel").textContent=haulerLabel(state.haulerId,state.truck);const others=state.parkedHaulers.slice().sort((a,b)=>a.id-b.id);for(let i=1;i<MAX_HAULERS;i++){const v=others[i-1];$("extraLoadStat"+i).hidden=!v;$("extraLoadLabel"+i).textContent=v?haulerLabel(v.id,v.truck):"";$("extraLoad"+i).textContent=v?fmtT(mass(v.load))+"/"+haulerCapacity(state,v.truck)+" t":"";}}
let dismissedClaimNotice="";
function refreshClaimNotice(){
 const waiting=(state.crews||[]).filter(c=>c.active&&c.needsClaim);
 const main=state.exAuto&&goldSite(activeClaim(state))&&exStatus.startsWith("No safe face");
 const message=waiting.length?waiting.map(c=>"Crew "+c.id+" · "+c.needsClaim).join(" / "):main?"Excavator 01 · No safe gold face":"";
 if(!message&&exPhase!=="freshSearch")dismissedClaimNotice="";
 const notice=$("claimNotice");
 notice.hidden=!message||message===dismissedClaimNotice;
 if(!notice.hidden&&$("claimReason").textContent!==message)$("claimReason").textContent=message;
}
$("claimLater").onclick=()=>{dismissedClaimNotice=$("claimReason").textContent;$("claimNotice").hidden=true;};
$("claimChoose").onclick=()=>{
 $("crews").click();
 const extra=(state.crews||[]).some(c=>c.active&&c.needsClaim);
 $(extra?"extraCrews":"crewClaims").scrollIntoView({block:"center"});
};
function hud(){refreshClaimNotice();placeMinimap();baseHud();refreshContract();refreshCoach();refreshReports();const envHud=environmentFor(state);if($("worldStatus").textContent!==envHud.label)$("worldStatus").textContent=envHud.label;const forecastEl=$("weatherForecast");if(forecastEl&&forecastEl.textContent!==envHud.forecastLabel)forecastEl.textContent=envHud.forecastLabel;const claimKey=activeClaim(state),ramp=claimAccessRecord(state,claimKey);const rampText=claimKey!=="original"?(ramp?.complete?CLAIM_NAMES[claimKey]+" access ready":rampRetry>0?"Claim access retry in "+Math.ceil(rampRetry)+"s":exPhase==="clearRamp"||exPhase==="gradeRamp"?exStatus:CLAIM_NAMES[claimKey]+(ramp?.blocked||ramp?.requested||ramp?.steps?" access queued":" · monitoring access")):ramp?.exit?"Both ramps ready":rampRetry>0?"Insufficient fill · retry in "+Math.ceil(rampRetry)+"s":state.rampRequested||ramp?((exStatus&&["clearRamp","gradeRamp","gradeExit"].includes(exPhase))?exStatus:(ramp?.complete?"West access ready":"West ramp queued")):"Grade a west entrance and interior loading bench";if($("rampStatus").textContent!==rampText)$("rampStatus").textContent=rampText;fleetLoadHud();refreshFleetDiagnostics();refreshCrews();$("goldStat").hidden=!state.goldPlant;$("goldLegend").hidden=!state.goldClaim;$("goldRecovered").textContent=fmtT(state.goldRecovered||0)+" g";$("objective").textContent="Claim · "+CLAIM_NAMES[activeClaim(state)];refreshGoalHud();refreshProduction();if($("marketPanel").open)marketStatus();refreshDealerIfOpen();const l=state.loader;$("autoLoader").hidden=!l;$("loaderHireRow").hidden=!l;$("autoLoader").textContent=!l?.hired?"Hire loader operator $750":l.auto?"Loader: auto":"Loader: paused";$("autoLoader").classList.toggle("active",!!l?.auto);$("hireLoader").disabled=!l||(!l.hired&&state.cash<LOADER_HIRE);$("hireLoader").textContent=!l?.hired?"Hire operator · $750":l.auto?"Pause operator":"Resume operator";$("loaderOperatorStatus").textContent=!l?.hired?"Not hired":l.auto?loaderStatus:"Paused";if(l&&selected==="watch")$("detail").textContent+=" · Loader: "+(l.auto?loaderStatus:"Paused");const loading=selected==="loader";$("loaderSelect").hidden=false;$("loaderSelect").textContent=state.loader?"Loader 01":"Buy loader";$("loaderSelect").classList.toggle("active",loading);$("loaderTools").hidden=!loading;$("mobileControls").classList.toggle("loader",loading);const active=selected==="dozer",d=state.dozer;$("dozerSelect").hidden=!d;$("autoDozer").hidden=!d;$("autoDozer").textContent=!d?.hired?"Hire dozer operator $750":d.auto?"Dozer: auto":"Dozer: paused";$("autoDozer").classList.toggle("active",!!d?.auto);$("dozerHireRow").hidden=!d;$("hireDozer").disabled=!d||(!d.hired&&state.cash<DOZER_HIRE);$("hireDozer").textContent=!d?.hired?"Hire operator · $750":d.auto?"Pause operator":"Resume operator";$("dozerOperatorStatus").textContent=!d?.hired?"Not hired":d.auto?dozerStatus:"Paused";$("dozerSelect").classList.toggle("active",active);$("dozerTools").hidden=!active;$("arm").style.display=active?"none":"";$("mobileControls").classList.toggle("dozer",active);if(loading){const o=state.loader;$("arm").style.display="none";$("mobileControls").classList.add("truck");$("leftTitle").textContent="Loader drive";$("leftHelp").textContent="Forward / reverse · steer";$("rightTitle").textContent="Lift / bucket";$("rightHelp").textContent="↑↓ Lift · ← curl / → dump";$("rightStick").setAttribute("aria-label","Loader lift and curl");$("detail").textContent="Loader bucket: "+fmtT(mass(o.cargo))+" / "+loaderCapacity(state)+" t · recover loose material";}if(d&&!active&&selected==="watch")$("detail").textContent+=" · Dozer: "+(d.auto?dozerStatus:"Paused");if(active){$("mobileControls").classList.add("truck");$("leftTitle").textContent="Dozer drive";$("leftHelp").textContent="Forward / reverse · steer";$("rightTitle").textContent="Blade / ripper";$("rightHelp").textContent="↑↓ Blade · ← lower / → raise ripper";$("leftStick").setAttribute("aria-label","Dozer drive and steering");$("rightStick").setAttribute("aria-label","Up down blade; left lowers ripper, right raises ripper");$("detail").textContent="Blade "+d.blade.toFixed(2)+" m · Ripper "+d.ripper.toFixed(2)+" m · Pushed "+fmtT(d.pushed||0)+" t · Ripped "+fmtT(d.ripped||0)+" t";}}
function showOfflineReport(r){
 $("offlineText").textContent=offlineReportText(r);
 $("offlineClose").onclick=()=>$("offlinePanel").close();
 $("offlinePanel").showModal();
}
const soundButton=$("sound");
function refreshSoundButton(){const on=state.sound===true;soundButton.textContent=on?"Sound on":"Sound off";soundButton.classList.toggle("active",on);soundButton.setAttribute("aria-pressed",String(on));}
soundButton.onclick=()=>{
 state.sound=state.sound!==true;
 if(state.sound){const a=ensureAudio();if(a&&a.state==="suspended")a.resume().catch(()=>{});}
 refreshSoundButton();save(false);
 say(state.sound?"Sound on. Engine, scrape, reverse beep and cash chime play at low volume.":"Sound off. Effects are muted.");
};
refreshSoundButton();
for(const event of ["pointerdown","keydown","touchstart","click"])window.addEventListener(event,unlockAudio,{capture:true,passive:event!=="keydown"});
if(offlineReport)showOfflineReport(offlineReport);
if((state.auto&&state.exAuto)||state.dozer?.auto||state.loader?.auto)choose("watch");else manualOrbit();hud();updateModels();if(!saveWasRestored)openGuide();let lastSceneRender=0;
let gameSpeed=1;
$("speed").onclick=()=>{gameSpeed=gameSpeed===1?2:gameSpeed===2?4:1;const b=$("speed");b.textContent="Speed "+gameSpeed+"×";b.classList.toggle("active",gameSpeed>1);b.setAttribute("aria-label","Game speed "+gameSpeed+" times");say("Game speed "+gameSpeed+"×. Machines and controls run faster.");};
function renderFrame(){
 // Settings must remain responsive on mobile even with a busy hired fleet.
 // Do not advance or render the simulation here; leave every operator/job intact.
 if($("optionsPanel").open)return;
 const elapsed=engine.getDeltaTime();
 const dt=elapsed>0&&Number.isFinite(elapsed)?Math.min(.05,elapsed/1000):1/60;
 for(let i=0;i<gameSpeed;i++)tick(dt);
 materialFx?.update(dt*gameSpeed);
 const now=performance.now();if(!menuOpen()||now-lastSceneRender>=1000/15){updateModels();scene.render();lastSceneRender=now;}
}
// Own the animation request so a discarded callback can be replaced on resume.
let stalledSince=null,healthySince=null;
let frameId=null,suspended=document.hidden,graphicsLost=false,lastFrame=0;
function scheduleFrame(){
 if(frameId===null&&!suspended&&!graphicsLost&&!document.hidden)
  frameId=requestAnimationFrame(drawFrame);
}
function drawFrame(){
 frameId=null;
 if(suspended||graphicsLost||document.hidden)return;
 lastFrame=performance.now();
 try{
  engine.beginFrame();
  try{renderFrame()}finally{engine.endFrame()}
  if(!graphicsLost){
   stalledSince=null;
   healthySince??=lastFrame;
   if(lastFrame-healthySince>15000){
    try{sessionStorage.removeItem("mine-reload")}catch{}
    healthySince=Infinity;
   }
  }
 }catch(error){
  if(stalledSince===null)console.error("Mine frame failed",error);
  stalledSince??=performance.now();healthySince=null;
 }finally{scheduleFrame()}
}
function cancelFrame(){
 if(frameId!==null)cancelAnimationFrame(frameId);
 frameId=null;
}
function suspendWorld(){
 suspended=true;cancelFrame();stalledSince=null;healthySince=null;
 resetTouch();keys.clear();held.clear();
 if(dirty)save(false);
}
function resumeWorld(){
 if(document.hidden||replacingCareer)return;
 suspended=false;cancelFrame();
 if(graphicsLost)return;
 lastSceneRender=0;lastFrame=performance.now();
 engine.resize();scheduleFrame();
}
document.addEventListener("visibilitychange",()=>document.hidden?suspendWorld():resumeWorld());
document.addEventListener("freeze",suspendWorld);
document.addEventListener("resume",resumeWorld);
window.addEventListener("pagehide",suspendWorld);
window.addEventListener("pageshow",resumeWorld);
window.addEventListener("focus",resumeWorld);
engine.onContextLostObservable.add(()=>{
 graphicsLost=true;cancelFrame();healthySince=null;
 if(dirty)save(false);
 say("Graphics paused. Restoring the mine…");
});
engine.onContextRestoredObservable.add(()=>{
 graphicsLost=false;resumeWorld();say("Graphics restored.");
});
const resizeWorld=()=>{if(!suspended&&!graphicsLost)engine.resize();placeMinimap(true)};
window.addEventListener("resize",resizeWorld);
if(window.ResizeObserver){new ResizeObserver(resizeWorld).observe(canvas);const nav=document.querySelector("#hud header");if(nav)new ResizeObserver(placeMinimap).observe(nav);}
// Some mobile browsers drop the pending frame without firing a focus event.
setInterval(()=>{
 if(document.hidden||replacingCareer)return;
 const now=performance.now();
 if(graphicsLost||now-lastFrame>2000)stalledSince??=now;
 if(!graphicsLost&&(suspended||now-lastFrame>2000))resumeWorld();
 if(stalledSince===null||now-stalledSince<8000)return;
 // Last resort after a failed renderer restore. Never reload over unsaved changes.
 try{
  if(activeCareerGeneration()!==careerGeneration||sessionStorage.getItem("mine-reload"))return;
  save(false);
  if(dirty)return;
  sessionStorage.setItem("mine-reload","1");
  location.reload();
 }catch(error){console.error("Unable to restart mine",error)}
},1500);
resumeWorld();
}
try{start()}catch(e){$("error").style.display="block";$("error").textContent="Unable to start 3D renderer: "+e.message;console.error(e)}
