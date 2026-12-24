// Half-metre samples. Each old 3 m block contained 5 tonnes per metre.
const Terrain=(()=>{
 const {elevation,road,tint,id,coords,halfX,halfZ}=Landscape;
 const unit=5/36;
 const materials=["dirt","ore","gravel"];
 const mass=c=>(c?.dirt||0)+(c?.ore||0)+(c?.gravel||0);
 function add(target,source,f=1){for(const k of materials)if(source[k])target[k]=(target[k]||0)+source[k]*f;return target}
 function take(c,n){const total=mass(c),part={dirt:0,ore:0};if(total<=0||n<=0)return part;
  const f=Math.min(1,n/total);for(const k of materials)if(c[k]){part[k]=c[k]*f;c[k]=Math.max(0,c[k]-part[k]);}return part;
 }
 function nativeCargo(c,n){const dirt=(c.iron||c.goldBearing)?Math.min(n,Math.max(0,c.base+.4)*unit):n;
  return {dirt,ore:c.goldBearing?0:n-dirt,gravel:c.goldBearing?n-dirt:0};
 }
 function init(s){
  if(s.surface)return;
  s.surface={};
  for(const t of s.tiles)
   for(let i=-3;i<3;i++)for(let j=-3;j<3;j++)
    s.surface[id(t.x+i/2,t.z+j/2)]={base:t.h,iron:t.ore,dirt:0,ore:0,...(t.gold?{goldBearing:true}:{})};
 }
 const height=c=>c?c.base+mass(c)/unit:0;
 function sample(s,x,z,hard=false){
  const a=Math.floor(x*2),b=Math.floor(z*2),k=id(a/2,b/2),u=x*2-a,v=z*2-b;
  const h=i=>(elevation[i]||0)+(hard&&!s.surface[i]?.compacted?(s.surface[i]?.base??0):height(s.surface[i]));
  // Legacy interior is contiguous; extended samples use coordinate lookup across seams.
  if(a>=-80&&a<80&&b>=-48&&b<48)return (1-v)*((1-u)*h(k)+u*h(k+1))+v*((1-u)*h(k+161)+u*h(k+162));
  return (1-v)*((1-u)*h(k)+u*h(id((a+1)/2,b/2)))+v*((1-u)*h(id(a/2,(b+1)/2))+u*h(id((a+1)/2,(b+1)/2)));
 }
 function brush(p,r,visit){
  for(let i=Math.ceil(2*(p.x-r));i<=2*(p.x+r);i++)
   for(let j=Math.ceil(2*(p.z-r));j<=2*(p.z+r);j++){
    const d=Math.hypot(i/2-p.x,j/2-p.z);
    const k=id(i/2,j/2);if(k>=0&&d<r)visit(k,d/r);
   }
 }
 function deposit(s,p,dirt,ore,gravel=0){
  const weights=[];let sum=0;
  p={...p,x:Math.max(-halfX,Math.min(halfX,p.x)),z:Math.max(-halfZ,Math.min(halfZ,p.z))};
  brush(p,2.4,(k,d)=>{
   const w=(1-d)/(1+Math.max(0,height(s.surface[k]))**2);
   weights.push([k,w]);sum+=w;
  });
  for(const [k,w] of weights){
   const c=s.surface[k]??={base:0,dirt:0,ore:0};
   add(c,{dirt,ore,gravel},w/sum);
  }
  revision++;
 }
 let revision=0;
 function cut(s,p,limit,allowed){
  let taken=0;
  brush(p,1.25,(k,d)=>{
   let c=s.surface[k];if(!c)return;
   if(allowed){const q=coords(k);if(!allowed(q.x,q.z))return;}
   if(s.exAuto&&!s.manualCut&&protectedRamp(s,coords(k).x,coords(k).z))return;
   if(s.preview&&!Object.hasOwn(s.surface,k))c=s.surface[k]={...c};
   const loose=mass(c);
   const n=Math.min(limit-taken,(elevation[k]+height(c)-p.y+.12-d*d*.75)*unit,loose+(c.iron===undefined?0:(c.base+3)*unit));
   if(n<=1e-10)return;
   const recycled=Math.min(loose,n),native=n-recycled;
   const part=take(c,recycled);
   add(part,nativeCargo(c,native));c.base-=native/unit;add(s.bucket,part);
   taken+=n;s.dug+=n;
  });
  if(taken&&!s.preview)revision++;
  return taken;
 }

 // Main quarry west access: shallow 20% grade and a broad lower loading bench.
 const rampFootprint=(x,z)=>x>=3&&x<=21&&Math.abs(z)<=4;
 const exitFootprint=(x,z)=>x>21&&x<=29&&Math.abs(z)<=4;
 const rampStock=(x,z)=>x>=-12&&x<=-3&&z>=18&&z<=25;
 const rampLevel=x=>x>21?Math.min(0,-1.6+(x-21)*.2):-Math.min(1.6,Math.max(0,(x-3)*.2));
 // Independent entrances run along the long axis of narrow expansion claims.
 // Six metres of approach plus a three metre lower bench, leaving the rest mineable.
 const claimGeometryCache=new Map();
 function claimRampGeometry(s,key){
  const b=claimBounds(s,key),cacheKey=key+":"+b.x0+":"+b.z0+":"+b.z1;
  if(claimGeometryCache.has(cacheKey))return claimGeometryCache.get(cacheKey);
  const alongX=key==="northClaim"||key==="southClaim";
  const direction=alongX?1:key==="neReserve"?-1:key==="seReserve"?1:-1;
  const edge=alongX?b.x0:direction<0?b.z1:b.z0;
  const center=alongX?(b.z0+b.z1)/2:(b.x0+b.x1)/2,origin=edge-6*direction;
  const point=(q,side)=>alongX?{x:origin+q*direction,z:center+side}:{x:center+side,z:origin+q*direction};
  const local=(x,z)=>({q:((alongX?x:z)-origin)*direction,side:(alongX?z:x)-center});
  const contains=(x,z,margin=0)=>{const {q,side}=local(x,z);return q>=-margin&&q<=9+margin&&Math.abs(side)<3+margin;};
  const level=(q,side)=>-Math.min(1.2,Math.max(0,q*.2))*Math.min(1,Math.max(0,3-Math.abs(side)));
  const geometry={point,local,contains,level};claimGeometryCache.set(cacheKey,geometry);return geometry;
 }
 function claimRampReady(s,key){
  const g=claimRampGeometry(s,key);
  for(let q=0;q<=9;q+=.5)for(let side=-2;side<=2;side+=.5){
   const {x,z}=g.point(q,side),target=g.level(q,side),h=sample(s,x,z);
   if(Math.abs(h-target)>.22||Math.abs(sample(s,x,z,true)-h)>.25)return false;
  }
  return true;
 }
 function protectedRamp(s,x,z){
  if(s.pitRamp&&(rampFootprint(x,z)||((s.pitRamp.exit||s.pitRamp.exitSteps>0)&&exitFootprint(x,z))))return true;
  if(s.claimRamps)for(const key of Object.keys(s.claimRamps)){
   const r=s.claimRamps[key];if((r?.steps>0||r?.complete)&&claimRampGeometry(s,key).contains(x,z))return true;
  }
  return false;
 }
 // Survey half-metre wheel tracks independently of traffic and pathfinding timeouts.
 function passable(s,key="original",east=false){
  const g=key==="original"?null:claimRampGeometry(s,key);
  const length=g?9:east?8:18;
  const point=g?g.point:(q,side)=>({x:(east?21:3)+q,z:side});
  for(const offset of (g?[0,-1,1]:[0,-2,2])){
   let clear=true;
   for(let side=-1.5;side<=1.5&&clear;side+=.5){
    let last,prior;
    for(let q=0;q<=length;q+=.5){
     const {x,z}=point(q,side+offset),h=sample(s,x,z);
     if(h<=-3||Math.abs(h-last)>=.45||Math.abs(h-prior)>=.75){clear=false;break;}
     prior=last;last=h;
    }
   }
   if(clear)return true;
  }
  return false;
 }
 function needsAccessRamp(s){
  // A steep lip across the central entrance while native material remains inside.
  const blocked=[-1.5,0,1.5].filter(z=>[4,4.5,5,5.5,6,6.5].some(x=>(s.surface[id(x,z)]?.base??0)<-.8)).length>=2;
  // Survey the whole original pit, not just the west lip. Side-first excavation
  // is common with an automatic dozer or a relocated excavator.
  let deep=0,remaining=false;
  for(let x=4;x<24;x+=2)for(let z=-10;z<=10;z+=2){
   const c=s.surface[id(x,z)];
   if(!c||c.iron===undefined)continue;
   if(c.base<-.8)deep++;
   if(c.base>-2.6)remaining=true;
  }
  return remaining&&(blocked||deep>=8)&&!passable(s);
 }
 function rampGradeReady(s,east=false){
  // Verify the actual running surface, including any loose/compacted fill.
  for(let x=east?21.5:3;x<=(east?29:21);x+=.5)for(let z=-3;z<=3;z+=.5){
   if(Math.abs(sample(s,x,z)-rampLevel(x))>.22)return false;
   if(Math.abs(sample(s,x,z,true)-sample(s,x,z))>.25)return false;
  }
  return true;
 }
 function validateRampFlags(s){
  const r=s.pitRamp;if(!r)return false;
  if(r.complete&&!rampGradeReady(s)){
   r.complete=false;r.steps=0;r.exit=false;r.exitSteps=0;s.rampRequested=true;return true;
  }
  if(r.exit&&!rampGradeReady(s,true)){
   r.exit=false;r.exitSteps=0;s.rampRequested=true;return true;
  }
  return false;
 }
 function gradeAccessRamp(s,fraction=1,exitOnly=false,allowBorrow=false,key="original",patch=null){
  // A cut/fill plan. Displaced native and loose materials are real cargo; never invent fill.
  const cuts=[],fills=[];let supply=0,demand=0;
  const points=[];
  if(patch){
   const g=key==="original"?null:claimRampGeometry(s,key);
   for(let i=patch.first;i<=patch.last;i++)for(let j=patch.lo;j<=patch.hi;j++){
    const q=i/2,side=(2*j-patch.cols+1)/4,x=(exitOnly?21.5:3)+q;
    points.push(g?{...g.point(q,side),target:g.level(q,side)}:{x,z:side,target:rampLevel(x)});
   }
  }else if(key==="original"){
   for(let x=exitOnly?21.5:3;x<=(exitOnly?29:21);x+=.5)for(let z=-4;z<=4;z+=.5)points.push({x,z,target:rampLevel(x)});
  }else{
   const g=claimRampGeometry(s,key);
   for(let q=0;q<=9;q+=.5)for(let side=-2.5;side<=2.5;side+=.5)points.push({...g.point(q,side),target:g.level(q,side)});
  }
  // Ignore float32 survey rounding (below 0.1 mm of ground height) so an already graded ramp needs no fill.
  const eps=1e-5;
  for(const {x,z,target} of points){
   const k=id(x,z),c=s.surface[k],delta=(elevation[k]+height(c)-target)*unit;
   if(delta>eps){
    const n=Math.min(delta,mass(c)+(c?.iron===undefined&&!exitOnly&&key==="original"?0:Math.max(0,(c?.base||0)+3)*unit));
    if(n>eps){cuts.push({k,c,n});supply+=n;}
   }else if(delta< -eps){fills.push({k,n:-delta});demand-=delta;}
  }
  // If previous excavation left a cut/fill deficit, reuse real loose spoil.
  // The two stockyards are outside the grading footprint; never create material.
  const stock=[];
  if(supply+1e-7<demand){
   for(const [key,c] of Object.entries(s.surface)){
    if(mass(c)<=1e-9||c.compacted)continue;
    const k=+key,{x,z}=coords(k);
    if(protectedRamp(s,x,z)||!(rampStock(x,z)||(x>=24&&x<=29.5&&Math.abs(z)>4&&Math.abs(z)<=12)))continue;
    const n=Math.min(mass(c),demand-supply);
    stock.push({c,n});supply+=n;
    if(supply+1e-7>=demand)break;
   }
  }
  // Maintenance borrow bank: outside all mining claims and haul roads.
  // Recover a stalled career with real clean fill, not a cash charge or new claim.
  // Spread cuts over a broad tapered basin rather than digging a steep narrow hole.
  if(allowBorrow&&supply+1e-7<demand){
   const bank=[];let available=0;
   for(let x=-55;x<=-42;x+=.5)for(let z=-18;z<=18;z+=.5){
    const k=id(x,z),c=s.surface[k];
    if(k<0||c?.iron!==undefined||c?.compacted||mass(c)>1e-9)continue;
    const depth=2.4*Math.max(0,Math.min(1,(x+55)/4,(-42-x)/4,(z+18)/4,(18-z)/4));
    const n=Math.max(0,(depth+(c?.base||0))*unit);
    if(n>1e-9){bank.push({k,c,n,borrow:true});available+=n;}
   }
   const need=demand-supply;
   if(available+1e-7>=need){
    for(const q of bank)cuts.push({...q,n:q.n*need/available});
    supply+=need;
   }
  }
  if(supply+1e-7<demand)return false;
  const cargo={dirt:0,ore:0,gravel:0};
  for(const q of stock)add(cargo,take(q.c,q.n*fraction));
  for(const q of cuts){
   const c=q.c??(s.surface[q.k]={base:0,dirt:0,ore:0});
   const n=q.n*fraction,loose=Math.min(n,mass(c)),native=n-loose;
   add(cargo,take(c,loose));add(cargo,nativeCargo(c,native));c.base-=native/unit;if(!q.borrow)s.dug+=native;
  }
  for(const q of fills){
   const c=s.surface[q.k]??={base:0,dirt:0,ore:0};
   add(c,take(cargo,q.n*fraction));c.compacted=true;
  }
  // Spread surplus at a separate, loader-accessible stockpile above the pit.
  if(mass(cargo)>1e-8){
   const slots=[];
   for(let x=-12;x<=-3.5;x+=.5)for(let z=18;z<=25;z+=.5)slots.push(id(x,z));
   for(const k of slots)add(s.surface[k]??={base:0,dirt:0,ore:0},cargo,1/slots.length);
  }
  if(fraction>=1-1e-9){
   for(const {x,z} of points){
    const c=s.surface[id(x,z)];if(c&&mass(c)>1e-9)c.compacted=true;
   }
  }
  revision++;return true;
 }
 // Dozer tools use the same half-metre material grid as the excavator.
 function cells(p,r,allowed){
  const out=[];
  brush(p,r,(k,d)=>{
   const {x,z}=coords(k);
   if(allowed(x,z))out.push({k,x,z,w:1-d});
  });
  return out;
 }
 function blast(s,p,allowed){
  const panel=cells(p,2.8,allowed).filter(({k})=>s.surface[k]?.iron!==undefined);
  const cuts=panel.map(({k,w})=>{
   const c=s.surface[k];
   return {c,n:Math.max(0,Math.min((3+c.base)*unit,(.35+.45*w)*unit-mass(c)))};
  });
  const total=cuts.reduce((sum,q)=>sum+q.n,0);
  if(total<2)return 0;
  for(const {c,n} of cuts)if(n>0){
   add(c,nativeCargo(c,n));c.base-=n/unit;c.loosened=true;
  }
  revision++;return total;
 }
 function rip(s,p,depth,travel,allowed=()=>true,finish=false){
  if(depth<=0||travel<=0)return 0;
  const targets=cells(p,1.35,allowed).filter(({k})=>{
   const c=s.surface[k];return c&&c.iron!==undefined&&c.base>-3;
  });
  const weight=targets.reduce((a,c)=>a+c.w,0);
  let total=0;
  for(const {k,w} of targets){
   const c=s.surface[k],loose=mass(c);
   const n=Math.max(0,Math.min((finish&&c.surveyHeight?Math.max(0,c.base):c.base+3)*unit,depth*unit-loose,2.8*travel*w/weight));
   if(n<=1e-9)continue;
   add(c,nativeCargo(c,n));c.base-=n/unit;c.loosened=true;total+=n;
  }
  if(total>0)revision++;
  return total;
 }
 function grade(s,p,dest,level,travel,allowed=()=>true,spread=false){
  if(travel<=0)return 0;
  const targets=cells(p,1.45,allowed).filter(({k})=>!!s.surface[k]);
  const sourceKeys=new Set(targets.map(q=>q.k));
  const forwardX=dest.x-p.x,forwardZ=dest.z-p.z,forwardLength=Math.hypot(forwardX,forwardZ)||1;
  const destinations=cells(dest,spread?2.75:1.15,allowed).filter(q=>{
   if(Math.hypot(q.x-p.x,q.z-p.z)<=1.05)return false;
   if(!spread)return true;
   // Automated blade passes carry spoil forward, not sideways into cleared strips.
   const dx=q.x-p.x,dz=q.z-p.z;
   return !sourceKeys.has(q.k)&&(dx*forwardX+dz*forwardZ)/forwardLength>1.1&&Math.abs(dx*forwardZ-dz*forwardX)/forwardLength<=1.25;
  });
  const weight=targets.reduce((a,c)=>a+c.w,0);
  const capacity=q=>spread?Math.max(0,(q.x>=24?1.2:.55)*unit-mass(s.surface[q.k])):Infinity;
  const slots=destinations.map(q=>({...q,room:capacity(q)})).filter(q=>q.room>1e-9);
  const outWeight=slots.reduce((a,c)=>a+c.w,0);
  if(!weight||!outWeight)return 0;
  const cargo={dirt:0,ore:0};let room=slots.reduce((a,q)=>a+q.room,0);
  for(const {k,w} of targets){
   const c=s.surface[k],loose=mass(c);
   const n=Math.min((elevation[k]+height(c)-level)*unit,loose,3.2*travel*w/weight,room);
   if(n<=1e-9)continue;
   add(cargo,take(c,n));room-=n;
  }
  const total=mass(cargo);
  if(total<=1e-9)return 0;
  let remaining=total;
  // Fill broad, shallow receiving cells first; never discard material.
  if(spread)slots.sort((a,b)=>Number(b.x>=24)-Number(a.x>=24)||b.room-a.room||b.w-a.w);
  for(const q of slots){
   const n=spread?Math.min(q.room,remaining):total*q.w/outWeight;
   if(n<=0)continue;
   const c=s.surface[q.k]??={base:0,dirt:0,ore:0};
   add(c,cargo,n/total);c.loosened=true;remaining-=n;
  }
  revision++;
  return total;
 }
 // Shared colours avoid allocating a new array for each changed vertex.
 const layers={road:[.68,.60,.46],soil:[.40,.27,.18],stone:[.50,.47,.43],
  deep:[.34,.34,.35],iron:[.76,.31,.15],gravel:[.84,.68,.36],spoil:[.71,.54,.36]};
 function surfaceColor(k,c,graded=false){
  if(graded)return layers.road;
  if(!c)return tint[k];
  if(mass(c)>1e-8){
   if(c.gravel>Math.max(c.dirt,c.ore))return layers.gravel;
   return c.ore>c.dirt?layers.iron:layers.spoil;
  }
  if(c.base>=-1e-6)return tint[k];
  if(c.base>-.4)return layers.soil;
  if(c.goldBearing)return layers.gravel;
  if(c.iron)return layers.iron;
  return c.base<=-1.2?layers.deep:layers.stone;
 }
 function render(B,scene,s){
  // Lower subdivisions (2x instead of 4x) for mobile performance.
  // ~9k vertices vs previous ~36k. Still dense enough for half-metre material grid.
  const mesh=B.MeshBuilder.CreateGround("terrain",{width:halfX*2,height:halfZ*2,subdivisionsX:halfX*2,subdivisionsY:halfZ*2,updatable:true},scene);
  const ridgeMaterial=new B.StandardMaterial("distant strata",scene);ridgeMaterial.specularColor=B.Color3.Black();
  Landscape.horizon(B,scene,ridgeMaterial);
  const groundMaterial=new B.StandardMaterial("strata",scene);
  groundMaterial.specularColor=new B.Color3(.04,.04,.04);groundMaterial.specularPower=16;
  const grainTex=new B.DynamicTexture("ground grain",{width:128,height:128},scene,true),grainCtx=grainTex.getContext();
  grainCtx.fillStyle="#f4f4f2";grainCtx.fillRect(0,0,128,128);
  let grainSeed=7331;const grainRand=()=>{grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;return grainSeed/4294967296;};
  for(let i=0;i<420;i++){grainCtx.globalAlpha=.10+grainRand()*.22;grainCtx.fillStyle=i%3?"#5f5446":"#ffffff";const r=.7+grainRand()*2.1;grainCtx.beginPath();grainCtx.arc(grainRand()*128,grainRand()*128,r,0,6.283);grainCtx.fill();}
  grainCtx.globalAlpha=1;grainTex.update(true);grainTex.wrapU=B.Texture.WRAP_ADDRESSMODE;grainTex.wrapV=B.Texture.WRAP_ADDRESSMODE;grainTex.uScale=64;grainTex.vScale=40;
  groundMaterial.diffuseTexture=grainTex;mesh.material=groundMaterial;mesh.receiveShadows=true;
  const pos=mesh.getVerticesData("position"),norm=mesh.getVerticesData("normal"),indices=mesh.getIndices();
  const colors=new Float32Array(pos.length/3*4);
  mesh.setVerticesData("color",colors,true);
  const vertexKeys=new Int32Array(pos.length/3);
  for(let i=0;i<pos.length;i+=3)vertexKeys[i/3]=id(pos[i],pos[i+2]);
  const mottle=new Float32Array(vertexKeys.length);
  for(let i=0;i<vertexKeys.length;i++){const p=coords(vertexKeys[i]);mottle[i]=1+.055*Math.sin(p.x*2.7+p.z*1.3)+.045*Math.sin(p.x*.9-p.z*2.1)+.03*Math.cos(p.x*4.3+p.z*4.7);}

  // Bake initial heights/colors/normals once so the first frames are not a heavy rebuild.
  function rebuild(){
   const claimRoads=Object.entries(s.claimRamps||{}).filter(([key,r])=>r?.steps>0||r?.complete).map(([key])=>claimRampGeometry(s,key));
   for(let i=0;i<pos.length;i+=3){
    const k=vertexKeys[i/3],c=s.surface[k];
    pos[i+1]=elevation[k]+height(c);
    const graded=(s.pitRamp&&(rampFootprint(pos[i],pos[i+2])||exitFootprint(pos[i],pos[i+2])&&(s.pitRamp.exit||s.pitRamp.exitSteps>0))&&Math.abs(pos[i+1]-rampLevel(pos[i]))<.16)||claimRoads.some(g=>{if(!g.contains(pos[i],pos[i+2]))return false;const {q,side}=g.local(pos[i],pos[i+2]);return Math.abs(pos[i+1]-g.level(q,side))<.16;});
    const col=surfaceColor(k,c,graded);
    const m=graded?1:mottle[i/3],v=i/3*4;
    colors[v]=col[0]*m;colors[v+1]=col[1]*m;colors[v+2]=col[2]*m;colors[v+3]=1;
   }
   B.VertexData.ComputeNormals(pos,indices,norm);
   mesh.updateVerticesData("position",pos,true);
   mesh.updateVerticesData("normal",norm);
   mesh.updateVerticesData("color",colors);
  }
  rebuild(); // initial bake

  let last=revision, nextRefresh=performance.now()+500; // delay first dynamic refresh
  return ()=>{
   const now=performance.now();
   if(last===revision||now<nextRefresh)return;
   last=revision;nextRefresh=now+400; // 400 ms between rebuilds – less hitching on mobile
   rebuild();
  };
 }
 const goldGrade=6,goldPrice=125;
 const goldRecovery=s=>s.goldSluice===true?.9:.65;
 function materialValue(s,dirt,ore,gravel=0){return dirt*24+ore*(s.washPlant===true?260:s.oreSorter===true?204:170)+gravel*goldGrade*goldPrice*goldRecovery(s);}
 function receive(s,dirt,ore,gravel=0){
  const tons=dirt+ore+gravel,cash=materialValue(s,dirt,ore);
  s.sold+=tons;s.cash+=cash;if(gravel)s.goldFeed=(s.goldFeed||0)+gravel;
  if(s.materialSold){s.materialSold.dirt=(s.materialSold.dirt||0)+dirt;s.materialSold.ore=(s.materialSold.ore||0)+ore;s.materialSold.gravel=(s.materialSold.gravel||0)+gravel;}
  if(s.shift&&tons>0){s.shift.tons+=tons;s.shift.cash+=cash;s.shift.dirt+=dirt;s.shift.ore+=ore;s.shift.gravel+=gravel;}
 }
 function processGold(s,dt){
  if(!s.goldPlant||!(dt>0)||!(s.goldFeed>0))return 0;
  const n=Math.min(s.goldFeed,dt*(s.goldSluice?3:1.5)),grams=n*goldGrade,got=grams*goldRecovery(s);
  s.goldFeed-=n;s.goldProcessed=(s.goldProcessed||0)+n;s.goldRecovered=(s.goldRecovered||0)+got;
  s.goldTailings=(s.goldTailings||0)+grams-got;s.cash+=got*goldPrice;
  if(s.materialSold)s.materialSold.gold=(s.materialSold.gold||0)+got;
  if(s.shift){s.shift.cash+=got*goldPrice;s.shift.gold+=got;}
  return n;
 }
 function intakeZone(x,z){
  if(Math.abs(x+23.25)<=1.65&&Math.abs(z-11)<=2.15)return "throat";
  if(x>=-21.5&&x<=-16.5&&Math.abs(z-11)<=2.5)return "apron";
  return null;
 }
 function intake(s,dt){
  if(!(dt>0))return 0;
  // Full speed at the grizzly; slow feed from the receiving apron.
  const throat=[],apron=[];
  for(let i=-49;i<=-33;i++)for(let j=17;j<=27;j++){
   const c=s.surface[id(i/2,j/2)];if(!c||mass(c)<=0)continue;
   const x=i/2,z=j/2;
   const zone=intakeZone(x,z);if(zone==="throat")throat.push(c);
   else if(zone==="apron")apron.push(c);
  }
  function feed(cells,rate){
   const total=cells.reduce((sum,c)=>sum+mass(c),0);
   if(total<=0)return 0;
   const amount=Math.min(total,dt*rate),f=amount/total,cargo={dirt:0,ore:0};
   for(const c of cells)add(cargo,take(c,mass(c)*f));
   receive(s,cargo.dirt,cargo.ore,cargo.gravel);return mass(cargo);
  }
  const n=feed(throat,s.conveyorUpgrade===true?10.5:7)+feed(apron,s.conveyorUpgrade===true?3.6:1.2);
  if(n>0)revision++;
  return n;
 }
 // A loader may shave raised topsoil, never the underlying ore bed.
 function scoopLoose(s,p,r,limit,allowed=()=>true,hills=false){
  const cargo={dirt:0,ore:0};
  if(!(limit>0))return cargo;
  const targets=[];
  brush(p,r,(k,d)=>{const c=s.surface[k];if(c&&(mass(c)>0||hills&&c.surveyHeight&&c.base>0)&&allowed(k))targets.push({c,d})});
  targets.sort((a,b)=>a.d-b.d);
  for(const {c} of targets){
   const room=limit-mass(cargo);if(room<=1e-10)break;
   const n=Math.min(mass(c),room);
   if(n>0)add(cargo,take(c,n));
   if(hills&&c.surveyHeight&&c.base>0){
    const soil=Math.min(c.base*unit,room-n);
    c.base-=soil/unit;cargo.dirt+=soil;s.dug+=soil;
   }
  }
  if(mass(cargo)>0)revision++;
  return cargo;
 }
 return {surfaceColor,passable,claimRampGeometry,claimRampReady,protectedRamp,rampFootprint,exitFootprint,rampStock,rampLevel,needsAccessRamp,rampGradeReady,validateRampFlags,gradeAccessRamp,onRoad:(x,z)=>road[id(x,z)],init,sample,deposit,cut,blast,rip,grade,render,intake,intakeZone,scoopLoose,materialValue,mass,add,take,receive,processGold,goldRecovery,goldGrade,goldPrice};
})();

