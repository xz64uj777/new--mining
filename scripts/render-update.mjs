// Build 77: richer graphics and removal of the old transfer page.
// Run from the repository root: node scripts/render-update.mjs
import fs from "node:fs";
const NL = String.fromCharCode(10), BT = String.fromCharCode(96);
const E = [];
const a = (f, from, to) => E.push([f, from, to]);

/* ---------- game.js ---------- */
a("game.js",
"scene.clearColor=new B.Color4(.63,.73,.79,1);scene.fogMode=B.Scene.FOGMODE_LINEAR;scene.fogColor=new B.Color3(.63,.73,.79);scene.fogStart=65;scene.fogEnd=150;",
`const haze=new B.Color3(.80,.84,.84);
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
const skyDome=B.MeshBuilder.CreateSphere("sky dome",{diameter:330,segments:16},scene);skyDome.material=skyMat;skyDome.infiniteDistance=true;skyDome.isPickable=false;`);

a("game.js",
'const hemi=new B.HemisphericLight("sky",V(0,1,0),scene);hemi.intensity=.8;const sun=new B.DirectionalLight("sun",V(-.6,-1,.35),scene);sun.intensity=1.3;sun.position=V(20,35,-15);',
`const hemi=new B.HemisphericLight("sky",V(0,1,0),scene);hemi.intensity=.58;hemi.diffuse=new B.Color3(.80,.88,1);hemi.groundColor=new B.Color3(.40,.33,.25);
const sun=new B.DirectionalLight("sun",V(-.62,-.62,.48),scene);sun.intensity=1.9;sun.diffuse=new B.Color3(1,.93,.8);sun.specular=new B.Color3(1,.94,.82);sun.position=V(37,37,-29);
const shadows=new B.ShadowGenerator(window.matchMedia("(pointer:coarse) and (hover:none)").matches?512:1024,sun);
shadows.darkness=.30;shadows.bias=.0012;shadows.normalBias=.02;sun.autoUpdateExtends=false;sun.orthoLeft=-44;sun.orthoRight=44;sun.orthoTop=36;sun.orthoBottom=-36;sun.shadowMinZ=10;sun.shadowMaxZ=150;
function castShadow(root){if(!root||!root.getChildMeshes)return;for(const m of root.getChildMeshes())if(m.isVisible)shadows.addShadowCaster(m,false);}`);

a("game.js",
`const mat=(name,hex)=>{const m=new B.StandardMaterial(name,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor=new B.Color3(.06,.06,.06);return m};
const goldGravel=mat("gold bearing gravel","#c49c4b");
const cargoMaterial=c=>(c.gravel||0)>Math.max(c.dirt,c.ore)?goldGravel:c.ore>c.dirt?iron:earth;
const earth=mat("earth","#937451"),soil=mat("soil","#a18764"),iron=mat("iron","#a64c30"),stone=mat("stone","#746c61"),grass=mat("grass","#718265"),road=mat("road","#b6a68b"),gold=mat("equipment","#e6a638"),dark=mat("rubber","#253139"),steel=mat("steel","#56656e"),glass=mat("glass","#8bbbc5"),blue=mat("sell","#087bff"),white=mat("mark","#ebdfb9");`,
`function grainTexture(name,flecks,seed){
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
 trunkMat=mat("tree trunk","#6a5137",{spec:"#241a10",power:12});`);

a("game.js",
"function cyl(name,d,h,x,y,z,m,parent=null){const a=B.MeshBuilder.CreateCylinder(name,{diameter:d,height:h,tessellation:12},scene);a.parent=parent;a.position=V(x,y,z);a.material=m;return a}",
"function cyl(name,d,h,x,y,z,m,parent=null){const a=B.MeshBuilder.CreateCylinder(name,{diameter:d,height:h,tessellation:16},scene);a.parent=parent;a.position=V(x,y,z);a.material=m;return a}");

a("game.js",
'box("engine",1.8,1,1.65,0,.55,-.35,gold,upper);box("counterweight",1.9,.85,.7,0,.45,-1.15,gold,upper);box("cab",.78,1.35,1.2,-.54,.94,.49,dark,upper);box("windshield",.72,.86,.035,-.54,1.12,1.10,glass,upper);',
`box("engine",1.8,1,1.65,0,.55,-.35,gold,upper);box("counterweight",1.9,.85,.7,0,.45,-1.15,gold,upper);box("cab",.78,1.35,1.2,-.54,.94,.49,dark,upper);box("windshield",.72,.86,.035,-.54,1.12,1.10,glass,upper);
box("cab roof",.88,.12,1.32,-.54,1.68,.49,gold,upper);box("cab side glass",.035,.62,.72,-.94,1.1,.5,glass,upper);
box("exhaust stack",.14,.62,.14,.62,1.36,-.86,steel,upper);box("beacon",.16,.2,.16,-.54,1.86,.32,beacon,upper);
for(const x of [-.5,.5])box("boom lamp",.18,.14,.1,x,.95,.52,lamp,upper);`);

a("game.js",
'box("dozer exhaust",.13,.88,.13,.58,2.29,.65,steel,dozerRoot);',
'box("dozer exhaust",.13,.88,.13,.58,2.29,.65,steel,dozerRoot);box("dozer beacon",.16,.22,.16,0,2.89,-.92,beacon,dozerRoot);for(const x of [-.5,.5])box("dozer headlamp",.22,.17,.06,x,1.62,1.55,lamp,dozerRoot);');

a("game.js",
` box("loader cab",1.45,1.3,1.3,0,2.05,-.05,glass,loaderRoot);
 box("loader cab roof",1.65,.16,1.5,0,2.8,-.05,gold,loaderRoot);`,
` box("loader cab",1.45,1.3,1.3,0,2.05,-.05,gold,loaderRoot);
 box("loader windshield",1.18,.72,.05,0,2.2,.62,glass,loaderRoot);
 for(const x of [-.74,.74])box("loader side window",.05,.7,.82,x,2.2,-.05,glass,loaderRoot);
 box("loader cab roof",1.65,.16,1.5,0,2.8,-.05,gold,loaderRoot);
 box("loader beacon",.16,.2,.16,.3,2.98,-.05,beacon,loaderRoot);
 for(const x of [-.95,.95])box("loader headlamp",.2,.15,.06,x,1.25,1.83,lamp,loaderRoot);
 box("loader exhaust",.13,.62,.13,.52,2.25,-1.2,steel,loaderRoot);`);

a("game.js",
' const loaderOre=box("loader bucket payload",2.35,.35,.85,0,.11,.43,earth,loaderBucket);',
` const loaderOre=box("loader bucket payload",2.35,.35,.85,0,.11,.43,earth,loaderBucket);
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
 addWorldShadows();`);

a("game.js",
'  box("truck frame",2.4,.48,4.8,0,.85,0,steel,truckRoot);box("truck cab",2.2,1.7,1.45,0,1.72,1.55,paint,truckRoot);box("truck glass",1.88,.76,.04,0,2.09,2.29,glass,truckRoot);',
`  box("truck frame",2.4,.48,4.8,0,.85,0,steel,truckRoot);box("truck cab",2.2,1.7,1.45,0,1.72,1.55,paint,truckRoot);box("truck glass",1.88,.76,.04,0,2.09,2.29,glass,truckRoot);
  box("truck roof",1.96,.14,1.22,0,2.63,1.47,paint,truckRoot);box("front bumper",2.3,.26,.22,0,.7,2.42,steel,truckRoot);
  for(const x of [-.75,.75]){box("truck headlamp",.3,.2,.08,x,1.24,2.52,lamp,truckRoot);box("truck tail light",.22,.14,.06,x,.82,-2.39,red,truckRoot);box("rear mudguard",.5,.12,1.5,x>0?1.2:-1.2,1.24,-1.55,dark,truckRoot);}
  box("truck exhaust",.12,.85,.12,-.82,2.16,.7,steel,truckRoot);box("truck beacon",.15,.18,.15,0,2.79,1.45,beacon,truckRoot);`);

a("game.js",
`  box("rock guard",2.55,.16,.25,0,1.14,2.29,steel,truckRoot);
  box("access steps",.42,.13,.8,-1.12,.62,1.35,steel,truckRoot);`,
`  box("rock guard",2.55,.16,.25,0,1.14,2.29,steel,truckRoot);
  box("access steps",.42,.13,.8,-1.12,.62,1.35,steel,truckRoot);
  for(const x of [.2,.95])box("quarry headlamp",.26,.2,.08,x,1.38,2.42,lamp,truckRoot);
  for(const x of [-.9,.9])box("quarry tail light",.24,.15,.06,x,1.02,-2.45,red,truckRoot);
  box("quarry beacon",.16,.2,.16,-.67,3.1,1.49,beacon,truckRoot);box("quarry exhaust",.14,.9,.14,-1.02,2.5,.6,steel,truckRoot);`);

a("game.js",
"let model=fleetModels.get(v.id);if(!model){model=createHaulerModel(v.id,v.truck.miningTruck===true);fleetModels.set(v.id,model)}",
"let model=fleetModels.get(v.id);if(!model){model=createHaulerModel(v.id,v.truck.miningTruck===true);fleetModels.set(v.id,model);castShadow(model.truckRoot)}");

a("game.js",
"const refreshTerrain=Terrain.render(B,scene,state);",
`// Decorative scenery sits on the quarry edges. Instances keep the draw cost low.
let propSeed=20261219;const propRand=()=>{propSeed=(Math.imul(propSeed,1664525)+1013904223)>>>0;return propSeed/4294967296;};
const usedSpots=[];
function spotFree(x,z){
 const k=Landscape.id(x,z);if(k<0||Landscape.road[k])return false;
 if(x>-2&&x<41&&z>-32&&z<32)return false;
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
const refreshTerrain=Terrain.render(B,scene,state);`);

a("game.js",
`function updateModels(){
 for(const marker of claimMarkers)`,
`function updateModels(){
 const pulse=.55+.45*Math.sin(performance.now()/280);beacon.emissiveColor.set(.95*pulse,.46*pulse,.08*pulse);
 for(const marker of claimMarkers)`);

/* ---------- terrain.js ---------- */
a("terrain.js",
`  const mesh=B.MeshBuilder.CreateGround("terrain",{width:halfX*2,height:halfZ*2,subdivisionsX:halfX*2,subdivisionsY:halfZ*2,updatable:true},scene);
  mesh.material=new B.StandardMaterial("strata",scene);
  mesh.material.specularColor=B.Color3.Black();
  Landscape.horizon(B,scene,mesh.material);`,
`  const mesh=B.MeshBuilder.CreateGround("terrain",{width:halfX*2,height:halfZ*2,subdivisionsX:halfX*2,subdivisionsY:halfZ*2,updatable:true},scene);
  const ridgeMaterial=new B.StandardMaterial("distant strata",scene);ridgeMaterial.specularColor=B.Color3.Black();
  Landscape.horizon(B,scene,ridgeMaterial);
  const groundMaterial=new B.StandardMaterial("strata",scene);
  groundMaterial.specularColor=new B.Color3(.04,.04,.04);groundMaterial.specularPower=16;
  const grainTex=new B.DynamicTexture("ground grain",{width:128,height:128},scene,true),grainCtx=grainTex.getContext();
  grainCtx.fillStyle="#f4f4f2";grainCtx.fillRect(0,0,128,128);
  let grainSeed=7331;const grainRand=()=>{grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;return grainSeed/4294967296;};
  for(let i=0;i<420;i++){grainCtx.globalAlpha=.10+grainRand()*.22;grainCtx.fillStyle=i%3?"#5f5446":"#ffffff";const r=.7+grainRand()*2.1;grainCtx.beginPath();grainCtx.arc(grainRand()*128,grainRand()*128,r,0,6.283);grainCtx.fill();}
  grainCtx.globalAlpha=1;grainTex.update(true);grainTex.wrapU=B.Texture.WRAP_ADDRESSMODE;grainTex.wrapV=B.Texture.WRAP_ADDRESSMODE;grainTex.uScale=64;grainTex.vScale=40;
  groundMaterial.diffuseTexture=grainTex;mesh.material=groundMaterial;mesh.receiveShadows=true;`);

a("terrain.js",
`  const colors=new Float32Array(pos.length/3*4);
  mesh.setVerticesData("color",colors,true);
  const vertexKeys=new Int32Array(pos.length/3);
  for(let i=0;i<pos.length;i+=3)vertexKeys[i/3]=id(pos[i],pos[i+2]);`,
`  const colors=new Float32Array(pos.length/3*4);
  mesh.setVerticesData("color",colors,true);
  const vertexKeys=new Int32Array(pos.length/3);
  for(let i=0;i<pos.length;i+=3)vertexKeys[i/3]=id(pos[i],pos[i+2]);
  const mottle=new Float32Array(vertexKeys.length);
  for(let i=0;i<vertexKeys.length;i++){const p=coords(vertexKeys[i]);mottle[i]=1+.055*Math.sin(p.x*2.7+p.z*1.3)+.045*Math.sin(p.x*.9-p.z*2.1)+.03*Math.cos(p.x*4.3+p.z*4.7);}`);

a("terrain.js",
"    colors.set(graded?[.64,.57,.44,1]:!c||(!loose&&c.base===0)?tint[k]:(loose?(c.gravel||0)>Math.max(c.dirt,c.ore):c.goldBearing&&c.base<=-.4)?[.82,.64,.28,1]:(loose?c.ore>c.dirt:c.iron&&c.base<=-.4)?[.74,.29,.13,1]:loose?[.75,.56,.34,1]:c.base<=-.4?[.44,.43,.4,1]:[.63,.44,.26,1],i/3*4);",
`    const col=graded?[.68,.60,.46]:!c||(!loose&&c.base===0)?tint[k]:(loose?(c.gravel||0)>Math.max(c.dirt,c.ore):c.goldBearing&&c.base<=-.4)?[.86,.70,.34]:(loose?c.ore>c.dirt:c.iron&&c.base<=-.4)?[.78,.32,.15]:loose?[.78,.60,.37]:c.base<=-1.2?[.40,.38,.36]:c.base<=-.4?[.49,.46,.42]:[.66,.47,.29];
    const m=graded?1:mottle[i/3],v=i/3*4;
    colors[v]=col[0]*m;colors[v+1]=col[1]*m;colors[v+2]=col[2]*m;colors[v+3]=1;`);

/* ---------- landscape.js ---------- */
a("landscape.js",
`  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.47,.4,.31],[.55,.42,.31],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const field=blend(blend(soil,[.51,.46,.29],smooth(rolling/.38)),[.38,.45,.29],grass);
  const color=h>12?[.86,.89,.9]:h>4?[.39,.39,.38]:haul?[.66,.53,.37]:staging?blend(field,[.60,.46,.32],yard):field;
  return {h,haul,color:[...color.map(v=>v+grain),1]};`,
`  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.56,.43,.30],[.65,.48,.33],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const patch=.5+.5*Math.sin(x*.31+z*.17)*Math.cos(x*.11-z*.27);
  const field=blend(blend(blend(soil,[.55,.50,.31],smooth(rolling/.38)),[.40,.50,.30],grass),[.52,.48,.32],patch*.22);
  let color=h>12?[.74,.79,.83]:h>4?[.47,.51,.52]:haul?[.69,.56,.39]:staging?blend(field,[.64,.52,.37],yard):field;
  const hazeOutside=smooth(Math.max((Math.abs(x)-halfX)/12,(Math.abs(z)-halfZ)/12));
  if(hazeOutside>0)color=blend(color,[.70,.77,.82],hazeOutside*.72);
  const grain2=.03*Math.sin(x*7.13+z*5.71)*Math.cos(z*2.37-x*3.19);
  return {h,haul,color:[...color.map(v=>v+grain+grain2),1]};`);

/* ---------- index.html ---------- */
a("index.html", "<title>Living Mine | Build 76</title>", "<title>Living Mine | Build 77</title>");
a("index.html", "BUILD 76 · GUIDE, GOALS, SAVE BACKUP", "BUILD 77 · HIGH-DETAIL QUARRY");
a("index.html", '<script src="terrain.js?v=76"></script><script src="game.js?v=76"></script>', '<script src="terrain.js?v=77"></script><script src="game.js?v=77"></script>');
a("index.html", "header,footer,.panel{background:#142029ed;", "header,footer,.panel{background:linear-gradient(#1a2a35ee,#121e27ee);");
a("index.html", "background:#293a45;color:#eaf0f2;font:700 12px system-ui;padding:8px 11px;cursor:pointer}", "background:linear-gradient(#31444f,#24333d);color:#eaf0f2;font:700 12px system-ui;padding:8px 11px;cursor:pointer;box-shadow:0 2px 5px #0005,inset 0 1px 0 #ffffff12}");
a("index.html", "touch-action:pan-y;background:#192832;color:#eaf0f2;", "touch-action:pan-y;background:linear-gradient(#20333f,#16242e);color:#eaf0f2;");

/* ---------- test.cjs ---------- */
a("test.cjs", `assert(html.includes('<script src="game.js?v=76"></script>'));`, `assert(html.includes('<script src="game.js?v=77"></script>'));`);
a("test.cjs", `assert(html.includes("BUILD 76"));`, `assert(html.includes("BUILD 77"));`);

/* ---------- README.md ---------- */
a("README.md", "| " + BT + "transfer.html" + BT + " | One-time save transfer page from the old Vercel site to GitHub Pages |" + NL, "");

const files = {};
for (const [f, from, to] of E) {
  if (!(f in files)) files[f] = fs.readFileSync(f, "utf8");
  const parts = files[f].split(from);
  if (parts.length !== 2) throw new Error("Expected one match in " + f + " for: " + from.slice(0, 60) + " (found " + (parts.length - 1) + ")");
  files[f] = parts[0] + to + parts[1];
}
for (const f of Object.keys(files)) fs.writeFileSync(f, files[f]);
if (fs.existsSync("transfer.html")) fs.unlinkSync("transfer.html");
console.log("Graphics update complete. Files changed: " + Object.keys(files).join(", "));
