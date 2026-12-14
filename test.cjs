const fs=require('node:fs'),assert=require('node:assert/strict');
const script=fs.readFileSync('index.html','utf8').split('<script>')[1].split('function start()')[0];
new Function('assert',fs.readFileSync('terrain.js','utf8')+'\n'+script+`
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
