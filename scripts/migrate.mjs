// One-time update: move the game script into game.js, add the first-day
// guide, goals and save export/import. Run from the repository root.
import fs from "node:fs";

const NL = String.fromCharCode(10), BT = String.fromCharCode(96);

function once(text, from, to, label) {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error("Expected one match for " + label + ", found " + (parts.length - 1));
  return parts[0] + to + parts[1];
}

const OPEN_TAG = '<script src="https://cdn.babylonjs.com/v9.40.0/babylon.js"></script><script src="landscape.js?v=68"></script><script src="terrain.js?v=74"></script><script>';
const CLOSE_TAG = "</script></body></html>";

let html = fs.readFileSync("index.html", "utf8");
const open = html.indexOf(OPEN_TAG), close = html.lastIndexOf(CLOSE_TAG);
if (open < 0 || close < open + OPEN_TAG.length) throw new Error("Inline script block not found");
let js = html.slice(open + OPEN_TAG.length, close).trim();
if (!js.startsWith('"use strict";')) throw new Error("Inline script does not start with strict mode");
if (js.includes("</script")) throw new Error("Inline script contains a closing script tag");

const CSS = `
#goalNow{margin-top:8px;padding-top:7px;border-top:1px solid #52616b}
#goalNow b{display:block;font-size:12px}
#goalNow small{display:block;color:#a8d5b1;font-size:11px;margin-top:2px}
#saveBox{margin:4px 0 12px}
#saveText{width:100%;min-height:96px;resize:vertical;background:#142029;color:#eaf0f2;border:1px solid #657582;border-radius:8px;padding:8px;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
#loadSave{margin-top:8px;width:100%}
.goal-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:6px}
.goal-list li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border:1px solid #52616b;border-radius:8px;background:#142029}
.goal-list li>div{min-width:0}
.goal-list li b{display:block;font-size:12px}
.goal-list li small{display:block;color:#9fb0ba;font-size:11px;margin-top:2px;line-height:1.35}
.goal-list li>span{color:#bdc9cf;font-size:11px;white-space:nowrap}
.goal-list li.done{border-color:#5d8c68}
.goal-list li.done b,.goal-list li.done>span{color:#a8d5b1}
.guide-steps{margin:6px 0 10px;padding-left:20px;line-height:1.55}
.guide-steps li{margin:6px 0}
.guide-steps b{color:#ffce75}
`;

const CAREER_ROWS = `
<div class="option-row"><div><b>Export save</b><small>Show this quarry as text to back it up or move it</small></div><button id="exportSave">Export save</button></div>
<div class="option-row"><div><b>Import save</b><small>Paste saved text to load it on this device</small></div><button id="importSave">Import save</button></div>
<div id="saveBox" hidden><textarea id="saveText" aria-label="Save text" spellcheck="false" placeholder="Paste saved text here"></textarea><button id="loadSave" class="action">Load this save</button></div>`;

const GUIDE_DIALOG = `<dialog id="guidePanel" aria-labelledby="guideTitle">
<div class="dealer-head"><div><h2 id="guideTitle">First day at the quarry</h2><p class="options-paused">Open this guide any time with the Guide button</p></div><button id="guideClose">Start mining</button></div>
<div id="guideContent">
<h3>Your first load</h3>
<ol class="guide-steps">
<li><b>Scoop.</b> Keep Excavator 01 selected (key 1). Drive to a brown or rust cliff with W A S D. Lower the bucket with F, then hold J to curl and scoop material.</li>
<li><b>Dump.</b> Raise the bucket with R. Swing with Q or E until the bucket is over the hauler bed. Hold K to dump.</li>
<li><b>Sell.</b> Press 2 to drive Hauler 01. Follow the dirt road west to the blue hopper pad. Stop on the pad and hold U to raise the bed. Lower it with I before you drive away.</li>
<li><b>Grow.</b> Spend cash in Equipment on a second hauler, operators, upgrades and new claims. Hired crews keep working while you watch.</li>
</ol>
<p class="dealer-note">Keys: WASD drive · Q/E swing · R/F lift · Z/X reach · J/K curl or dump · U/I truck bed · 1/2/3 select machine · C camera. On a phone, use the on-screen sticks and buttons.</p>
<h3>Goals</h3>
<p class="dealer-note">Goals follow your progress. No extra step is needed to finish them.</p>
<ul id="goalList" class="goal-list"></ul>
</div></dialog>`;

const NEW_TOP = `function parseSave(raw){
 let saved;
 try{saved=JSON.parse(raw)}catch(e){throw Error("Save text is not valid. Paste the full save text.")}
 if(!saved||typeof saved!=="object"||saved.v!==1)throw Error("This text is not a Living Mine save.");
 if(!validClaim(saved,createModel().tiles.length))throw Error("This save has missing or extra mine areas, so it was not loaded.");
 if(!saved.ex||!saved.truck||!saved.bucket||!saved.load)throw Error("This save is missing machines or cargo, so it was not loaded.");
 return saved;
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
}`;

const NEW_HANDLERS = `function refreshGoals(){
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
 if($("guidePanel").open)refreshGoals();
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
 try{localStorage.setItem(key,JSON.stringify(saved))}catch(e){$("optionsMessage").textContent="Browser storage unavailable. The save was not loaded.";return;}
 location.reload();
};`;

// Game script edits.
js = once(js,
  'try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&saved.v===1&&validClaim(saved,state.tiles.length)&&saved.ex&&saved.truck&&saved.bucket&&saved.load){state=saved;say("Previous quarry restored.")}}catch(e){}',
  'let saveWasRestored=false;' + NL + 'try{state=parseSave(localStorage.getItem(key));saveWasRestored=true;say("Previous quarry restored.")}catch(e){}',
  "save restore");
js = once(js,
  'function save(show=true){try{localStorage.setItem(key,JSON.stringify(state));dirty=false;if(show)say("Quarry saved on this device.")}catch(e){if(show)say("Browser storage unavailable.")}}',
  'function save(show=true){try{localStorage.setItem(key,JSON.stringify(state));dirty=false;if(show)say("Quarry saved on this device.")}catch(e){if(show)say("Browser storage unavailable.")}}' + NL + NEW_TOP,
  "save helper");
js = once(js,
  '$("objective").textContent="Claim · "+CLAIM_NAMES[activeClaim(state)];',
  '$("objective").textContent="Claim · "+CLAIM_NAMES[activeClaim(state)];refreshGoalHud();',
  "hud goals");
js = once(js,
  'if($("dealerPanel").open||$("optionsPanel").open||$("marketPanel").open)return;',
  'if($("dealerPanel").open||$("optionsPanel").open||$("marketPanel").open||$("guidePanel").open)return;',
  "key guard");
js = once(js,
  '$("reset").onclick=()=>{if(confirm("Reset this quarry and all progress?")){try{localStorage.removeItem(key)}catch(e){}location.reload()}};',
  '$("reset").onclick=()=>{if(confirm("Reset this quarry and all progress?")){try{localStorage.removeItem(key)}catch(e){}location.reload()}};' + NL + NEW_HANDLERS,
  "reset handler");
js = once(js,
  'hud();updateModels();let lastSceneRender=0;',
  'hud();updateModels();if(!saveWasRestored)openGuide();let lastSceneRender=0;',
  "startup guide");
fs.writeFileSync("game.js", js + NL);
html = html.slice(0, open) + '<script src="https://cdn.babylonjs.com/v9.40.0/babylon.js"></script><script src="landscape.js?v=68"></script><script src="terrain.js?v=76"></script><script src="game.js?v=76"></script>' + CLOSE_TAG + NL;

// Page markup edits.
html = once(html, "<title>Living Mine | Build 75</title>", "<title>Living Mine | Build 76</title>", "title");
html = once(html, "BUILD 75 · ORGANIZED EQUIPMENT", "BUILD 76 · GUIDE, GOALS, SAVE BACKUP", "build label");
html = once(html, "</style></head>", CSS + "</style></head>", "styles");
html = once(html, '<div id="detail"></div></div>',
  '<div id="detail"></div><div id="goalNow"><div class="sectionlabel">NEXT GOAL</div><b id="goalTitle"></b><small id="goalProgress"></small></div></div>', "goal box");
html = once(html, '<button id="market">Market</button><button id="options">⚙ Options</button>',
  '<button id="market">Market</button><button id="guide">Guide</button><button id="options">⚙ Options</button>', "guide button");
html = once(html,
  '<div class="option-row"><div><b>Save progress</b><small>Stored on this device</small></div><button id="save">Save</button></div>',
  '<div class="option-row"><div><b>Save progress</b><small>Stored on this device</small></div><button id="save">Save</button></div>' + CAREER_ROWS, "career backup");
html = once(html, '<div id="error" role="alert"></div>', GUIDE_DIALOG + '<div id="error" role="alert"></div>', "guide dialog");
fs.writeFileSync("index.html", html);

// Tests.
let test = fs.readFileSync("test.cjs", "utf8");
test = once(test,
  "const script=fs.readFileSync('index.html','utf8').split('<script>')[1].split('function start()')[0];",
  "const script=fs.readFileSync('game.js','utf8').split('function start()')[0];", "test script");
test = once(test,
  "const game=fs.readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0];",
  "const game=fs.readFileSync('game.js','utf8');", "test game");
const T1 = `const s=createModel();
const copy=parseSave(JSON.stringify(s));
assert.equal(copy.v,1);assert.equal(copy.cash,12000);assert.equal(copy.tiles.length,56);
for(const bad of ["","not json","{}",JSON.stringify({...s,v:2}),JSON.stringify({...s,tiles:[]}),JSON.stringify({...s,ex:null}),JSON.stringify({...s,load:null}),JSON.stringify({...s,southClaim:true})]){
 let message="";try{parseSave(bad)}catch(e){message=e.message}
 assert(message.length>8,"Rejected: "+bad.slice(0,30));
}
const claimed=createModel();Terrain.init(claimed);claimed.northClaim=true;installClaimTiles(claimed,claimTiles(claimed,"northClaim"));
assert.equal(parseSave(JSON.stringify(claimed)).tiles.length,70);
console.log("Save backup text loads a valid quarry and rejects broken or mismatched text.");
`;
const T2 = `const s=createModel();Terrain.init(s);initFleet(s);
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
`;
const wrap = body => "new Function('assert',fs.readFileSync('landscape.js','utf8')+fs.readFileSync('terrain.js','utf8')+script+" + BT + body + BT + ")(assert);" + NL;
const NEW_TESTS = NL +
"// Save backup text is validated before it can replace a quarry." + NL + wrap(T1) +
"// Goals follow real quarry progress and need no extra save fields." + NL + wrap(T2) +
`
// Game code lives in game.js; the page carries the guide, goal and backup controls.
{
 const html=fs.readFileSync("index.html","utf8");
 const js=fs.readFileSync("game.js","utf8");
 assert.equal(html.split("<script").length-1,4);
 assert(html.includes('<script src="game.js?v=76"></script>'));
 assert(!html.includes("function start()"));
 assert(js.includes("function start()")&&js.includes('"use strict";'));
 for(const id of ["guide","guidePanel","guideClose","goalNow","goalTitle","goalProgress","goalList","exportSave","importSave","saveBox","saveText","loadSave"])assert.equal(html.split('id="'+id+'"').length-1,1,id);
 const panel=html.slice(html.indexOf('<dialog id="optionsPanel"'),html.indexOf('<dialog id="dealerPanel"'));
 for(const id of ["exportSave","importSave","saveBox","saveText","loadSave"])assert(panel.includes('id="'+id+'"'),id+" in Options");
 assert(html.includes("BUILD 76"));
 console.log("Page markup: game.js loaded once, guide and goals present, save backup sits in Options -> Career.");
}
`;
fs.writeFileSync("test.cjs", test + NEW_TESTS);

// README.
let readme = fs.readFileSync("README.md", "utf8");
readme = once(readme, "| `index.html` | Main game: page structure, styles and game script |",
  "| `index.html` | Page structure and styles |" + NL + "| `game.js` | Main game: controls, machines, crews, goals and rendering |", "readme files");
readme = once(readme,
  "The test file loads `landscape.js`, `terrain.js` and the game script from `index.html`, then checks material balance, digging, grading, ramps, haul routes, claims, loading, saving and the menus.",
  "The test file loads `landscape.js`, `terrain.js` and `game.js`, then checks material balance, digging, grading, ramps, haul routes, claims, loading, saving, goals, save backup and the menus.", "readme tests");
readme = once(readme,
  "Progress is saved in the browser's local storage. It stays on that device and browser.",
  "Progress is saved in the browser's local storage. It stays on that device and browser. Open **Options → Career** to export the save as text, or to load a saved copy from another browser. A first-day guide opens on a new quarry. Open **Guide** at any time to read the steps and the goal list.", "readme progress");
fs.writeFileSync("README.md", readme);
console.log("Migration complete.");
