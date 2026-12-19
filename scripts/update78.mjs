// Build 78: redesigned first map look, claim ground identities, save migration.
// Run from the repository root: node scripts/update78.mjs
import fs from "node:fs";
const NL = String.fromCharCode(10), BT = String.fromCharCode(96);
const E = [];
const a = (f, from, to) => E.push([f, from, to]);

/* ---------- game.js ---------- */
a("game.js",
" return {v:1,cash:12000,sold:0,dug:0,tiles,bucket:{dirt:0,ore:0},load:{dirt:0,ore:0},ex:{x:0,z:0,yaw:Math.PI/2,slew:0,lift:.1,reach:4.5,curl:0,bucketPose:2},truck:{x:-3,z:4,yaw:0,tip:0},auto:false};",
" return {v:1,mapRev:2,cash:12000,sold:0,dug:0,tiles,bucket:{dirt:0,ore:0},load:{dirt:0,ore:0},ex:{x:0,z:0,yaw:Math.PI/2,slew:0,lift:.1,reach:4.5,curl:0,bucketPose:2},truck:{x:-3,z:4,yaw:0,tip:0},auto:false};");

a("game.js",
'const CLAIM_NAMES={original:"Original quarry",northClaim:"North claim",southClaim:"South claim",neReserve:"Northeast reserve",seReserve:"Southeast reserve",goldClaim:"Gold prospect"};',
'const CLAIM_NAMES={original:"Quarry floor",northClaim:"North topsoil claim",southClaim:"South iron claim",neReserve:"Northeast hard rock",seReserve:"Southeast hard rock",goldClaim:"Gold prospect"};');

a("game.js",
`function claimTiles(s,key){
 const b=claimBounds(s,key),tiles=[],reserve=key==="neReserve"||key==="seReserve";
 for(let x=b.x0+1.5;x<b.x1;x+=3)for(let z=b.z0+1.5;z<b.z1;z+=3)tiles.push({x,z,h:0,ore:reserve||((Math.round(x/3)+Math.round(z/3))%3!==0)});
 return tiles;
}`,
`function claimTiles(s,key){
 const b=claimBounds(s,key),tiles=[],reserve=key==="neReserve"||key==="seReserve";
 // Claim identity: north is shallow topsoil with sparse iron, south is rich iron, reserves are hard rock.
 for(let x=b.x0+1.5;x<b.x1;x+=3)for(let z=b.z0+1.5;z<b.z1;z+=3){
  const i=Math.round(x/3),j=Math.round(z/3);
  const ore=reserve||key==="southClaim"||(key==="northClaim"?(i+j)%3===0:((i+j)%3!==0));
  tiles.push({x,z,h:0,ore});
 }
 return tiles;
}`);

a("game.js",
`function parseSave(raw){
 let saved;
 try{saved=JSON.parse(raw)}catch(e){throw Error("Save text is not valid. Paste the full save text.")}
 if(!saved||typeof saved!=="object"||saved.v!==1)throw Error("This text is not a Living Mine save.");
 if(!validClaim(saved,createModel().tiles.length))throw Error("This save has missing or extra mine areas, so it was not loaded.");
 if(!saved.ex||!saved.truck||!saved.bucket||!saved.load)throw Error("This save is missing machines or cargo, so it was not loaded.");
 return saved;
}`,
`const MAP_REV=2;
function migrateSave(saved){
 // Old saves keep their cash, fleet, claims and dug ground. Mark the new map and fill any missing base cells.
 if((saved.mapRev||1)>=MAP_REV)return saved;
 saved.mapRev=MAP_REV;
 Terrain.init(saved);
 return saved;
}
function parseSave(raw){
 let saved;
 try{saved=JSON.parse(raw)}catch(e){throw Error("Save text is not valid. Paste the full save text.")}
 if(!saved||typeof saved!=="object"||saved.v!==1)throw Error("This text is not a Living Mine save.");
 if(!validClaim(saved,createModel().tiles.length))throw Error("This save has missing or extra mine areas, so it was not loaded.");
 if(!saved.ex||!saved.truck||!saved.bucket||!saved.load)throw Error("This save is missing machines or cargo, so it was not loaded.");
 return migrateSave(saved);
}`);

a("game.js",
'const claimSpecs=Object.keys(CLAIM_NAMES).filter(k=>k!=="original").map(key=>({key,label:CLAIM_NAMES[key].toUpperCase(),...claimBounds(state,key),color:key==="goldClaim"?"#ffd05a":key.includes("Reserve")?"#72caff":"#59e0a1"}));',
'const claimSpecs=Object.keys(CLAIM_NAMES).filter(k=>k!=="original").map(key=>({key,label:CLAIM_NAMES[key].toUpperCase(),...claimBounds(state,key),color:key==="goldClaim"?"#ffd05a":key.includes("Reserve")?"#a9c7e8":key==="southClaim"?"#ff8a5c":"#9fd07a"}));');

/* ---------- landscape.js ---------- */
a("landscape.js",
"  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19));",
"  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19),21*peak(64,-26,30),15*peak(-52,-40,26),16*peak(-54,26,28),14*peak(46,46,24),12*peak(72,12,22));");

a("landscape.js",
`  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.56,.43,.30],[.65,.48,.33],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const patch=.5+.5*Math.sin(x*.31+z*.17)*Math.cos(x*.11-z*.27);
  const field=blend(blend(blend(soil,[.55,.50,.31],smooth(rolling/.38)),[.40,.50,.30],grass),[.52,.48,.32],patch*.22);
  let color=h>12?[.74,.79,.83]:h>4?[.47,.51,.52]:haul?[.69,.56,.39]:staging?blend(field,[.64,.52,.37],yard):field;
  const hazeOutside=smooth(Math.max((Math.abs(x)-halfX)/12,(Math.abs(z)-halfZ)/12));
  if(hazeOutside>0)color=blend(color,[.70,.77,.82],hazeOutside*.72);
  const grain2=.03*Math.sin(x*7.13+z*5.71)*Math.cos(z*2.37-x*3.19);
  return {h,haul,color:[...color.map(v=>v+grain+grain2),1]};`,
`  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.56,.43,.30],[.65,.48,.33],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const patch=.5+.5*Math.sin(x*.31+z*.17)*Math.cos(x*.11-z*.27);
  let terrain=blend(blend(blend(soil,[.55,.50,.31],smooth(rolling/.38)),[.40,.50,.30],grass),[.52,.48,.32],patch*.22);
  // Claim parcels carry soft ground colours: pit rim, topsoil, iron, hard rock and gold wash.
  const zone=(x0,x1,z0,z1,b)=>smooth((Math.min(x-x0,x1-x,z-z0,z1-z)+b/2)/b);
  const inPit=zone(3,24,-12,12,2),north=zone(3,24,-30,-12,3),south=zone(3,24,12,34,3),hard=Math.max(zone(24,30,-33,-12,3),zone(24,30,12,33,3)),gold=zone(33,39,-9,9,2.5);
  if(inPit>0){const rim=Math.min(x-3,24-x,12-Math.abs(z));terrain=blend(terrain,blend([.69,.54,.36],[.80,.72,.57],smooth(1-rim/1.8)),inPit);terrain=blend(terrain,[.60,.46,.30],inPit*smooth(1-Math.abs(x-13.5)/9)*smooth(1-Math.abs(z)/8)*.35);}
  if(north>0){terrain=blend(terrain,blend([.39,.34,.25],[.40,.45,.29],patch*.35),north*.55);}
  if(south>0){terrain=blend(terrain,blend([.66,.41,.28],[.74,.48,.31],patch*.3),south*.55);}
  if(hard>0){terrain=blend(terrain,blend([.47,.50,.55],[.58,.60,.62],smooth(Math.sin(x*1.7+z*.9))*.3),hard*.62);}
  if(gold>0){terrain=blend(terrain,blend([.66,.63,.56],[.80,.68,.40],Math.max(0,Math.sin(x*2.3+z*1.9))*.22),gold*.65);}
  let color=terrain;
  if(haul)color=blend(color,[.78,.71,.57],.3+.08*Math.sin(Math.abs(z)*1.4));
  if(staging&&north+hard+gold+south<.5)color=blend(color,[.66,.54,.39],yard*.45);
  // Pale dry creek bed curls through the western meadow.
  const creek=zone(-halfX,-42,-24,24,2)*smooth(1-Math.abs(x+49+2.4*Math.sin(z*.42))/.95);
  if(creek>0)color=blend(color,[.72,.70,.62],creek*.7);
  if(h>12)color=[.74,.79,.83];else if(h>4)color=blend([.47,.51,.52],[.64,.69,.72],smooth((h-4)/8));
  else if(h>1.2)color=blend(color,[.48,.52,.50],smooth((h-1.2)/2.8)*.5);
  const hazeOutside=smooth(Math.max((Math.abs(x)-halfX)/12,(Math.abs(z)-halfZ)/12));
  if(hazeOutside>0)color=blend(color,[.70,.77,.82],hazeOutside*.72);
  const grain2=.03*Math.sin(x*7.13+z*5.71)*Math.cos(z*2.37-x*3.19);
  return {h,haul,color:[...color.map(v=>v+grain+grain2),1]};`);

/* ---------- index.html ---------- */
a("index.html", "<title>Living Mine | Build 77</title>", "<title>Living Mine | Build 78</title>");
a("index.html", "BUILD 77 · HIGH-DETAIL QUARRY", "BUILD 78 · REDESIGNED FIRST MAP");
a("index.html", '<script src="landscape.js?v=68"></script><script src="terrain.js?v=77"></script><script src="game.js?v=77"></script>', '<script src="landscape.js?v=78"></script><script src="terrain.js?v=78"></script><script src="game.js?v=78"></script>');
a("index.html", '<option id="claimOptoriginal" value="original">Original quarry</option><option id="claimOptnorthClaim" value="northClaim">North claim</option><option id="claimOptsouthClaim" value="southClaim">South claim</option><option id="claimOptneReserve" value="neReserve">Northeast reserve</option><option id="claimOptseReserve" value="seReserve">Southeast reserve</option><option id="claimOptgoldClaim" value="goldClaim">Gold prospect</option>', '<option id="claimOptoriginal" value="original">Quarry floor</option><option id="claimOptnorthClaim" value="northClaim">North topsoil claim</option><option id="claimOptsouthClaim" value="southClaim">South iron claim</option><option id="claimOptneReserve" value="neReserve">Northeast hard rock</option><option id="claimOptseReserve" value="seReserve">Southeast hard rock</option><option id="claimOptgoldClaim" value="goldClaim">Gold prospect</option>');
a("index.html", "<h3>Iron quarry expansion</h3>", "<h3>Expansion claims</h3>");
a("index.html", "<b>Northern claim · 126 m²</b><span>14 fresh dig blocks · separate northern site · shared haul plant</span>", "<b>North topsoil claim · 126 m²</b><span>14 fresh dig blocks · dark topsoil with a few iron seams · separate northern site · shared haul plant</span>");
a("index.html", "<b>Southern claim · 126 m²</b><span>14 fresh dig blocks · separate southern site · shared haul plant</span>", "<b>South iron claim · 126 m²</b><span>14 fresh dig blocks · rich red ground with iron ore in every block · separate southern site · shared haul plant</span>");
a("index.html", "<b>Northeast iron reserve · 54 m²</b><span>6 rich iron blocks · requires northern claim · east bypass retained</span>", "<b>Northeast hard rock · 54 m²</b><span>6 dense iron blocks in grey hard rock · requires northern claim · east bypass retained</span>");
a("index.html", "<b>Southeast iron reserve · 54 m²</b><span>6 rich iron blocks · requires south claim · east bypass retained</span>", "<b>Southeast hard rock · 54 m²</b><span>6 dense iron blocks in grey hard rock · requires south claim · east bypass retained</span>");
a("index.html", "<b>East gold prospect · 108 m²</b><span>12 marked blocks beyond the iron quarry · gravel beneath topsoil · requires gold plant</span>", "<b>East gold prospect · 108 m²</b><span>12 marked blocks in a pale gravel wash beyond the iron quarry · gravel beneath topsoil · requires gold plant</span>");

/* ---------- test.cjs ---------- */
a("test.cjs",
` assert(html.includes('<script src="game.js?v=77"></script>'));`,
` assert(html.includes('<script src="game.js?v=78"></script>'));
 assert(html.includes('<script src="terrain.js?v=78"></script>'));
 assert(html.includes('<script src="landscape.js?v=78"></script>'));`);
a("test.cjs", ` assert(html.includes("BUILD 77"));`, ` assert(html.includes("BUILD 78"));`);
const testBlock = [
"// Claim ground identities and old-save migration onto the redesigned map.",
"new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+" + BT,
'const clean=createModel();Terrain.init(clean);',
'assert.equal(clean.mapRev,2);',
'const north=claimTiles(clean,"northClaim"),south=claimTiles(clean,"southClaim"),hardRock=claimTiles(clean,"neReserve");',
'assert.equal(north.length,14);assert.equal(south.length,14);assert.equal(hardRock.length,6);',
'const northOre=north.filter(t=>t.ore).length;',
'assert(northOre>0&&northOre<north.length,"North claim mixes topsoil with a few iron seams");',
'assert(south.every(t=>t.ore),"South claim carries iron in every block");',
'assert(hardRock.every(t=>t.ore),"Reserves are all hard-rock iron blocks");',
'assert(goldClaimTiles().length===12&&goldClaimTiles().every(t=>t.gold));',
'const old=clean;old.cash=43210;old.hired=true;old.exHired=true;old.northClaim=true;installClaimTiles(old,claimTiles(old,"northClaim"));',
'old.truck.x=-3.5;old.sold=12;delete old.mapRev;',
'const raw=JSON.stringify(old);assert(!raw.includes("mapRev"));',
'const restored=parseSave(raw);',
'assert.equal(restored.mapRev,2);assert.equal(restored.cash,43210);assert(restored.hired&&restored.exHired);',
'assert.equal(restored.tiles.length,70);assert.equal(restored.sold,12);assert.equal(restored.truck.x,-3.5);',
'assert.equal(restored.surface[Landscape.id(10,0)].base,0);',
'assert.equal(parseSave(JSON.stringify({...createModel(),cash:77})).mapRev,2);',
'console.log("Claim identities (topsoil, iron, hard rock, gold wash) and old-save migration passed.");',
BT + ")(assert);",
"",
"// Game code lives in game.js; the page carries the guide, goal and backup controls."
].join(NL);
a("test.cjs", "// Game code lives in game.js; the page carries the guide, goal and backup controls.", testBlock);

/* ---------- README.md ---------- */
a("README.md",
"Play online: <https://xz64uj777.github.io/new--mining/>" + NL,
"Play online: <https://xz64uj777.github.io/new--mining/>" + NL + NL + "The first map has five ground zones: a warm quarry floor, dark topsoil claim, red iron claim, grey hard-rock reserves and a pale gold gravel wash. The game keeps the original layout so old saves open with their cash, fleet and dug ground." + NL);

const files = {};
for (const [f, from, to] of E) {
  if (!(f in files)) files[f] = fs.readFileSync(f, "utf8");
  const parts = files[f].split(from);
  if (parts.length !== 2) throw new Error("Expected one match in " + f + " for: " + from.slice(0, 70) + " (found " + (parts.length - 1) + ")");
  files[f] = parts[0] + to + parts[1];
}
for (const f of Object.keys(files)) fs.writeFileSync(f, files[f]);
console.log("Build 78 update complete. Files changed: " + Object.keys(files).join(", "));
