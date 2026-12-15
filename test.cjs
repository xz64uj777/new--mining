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

// Follow chassis height with the blade held fully down, as in manual drive.
new Function('assert',fs.readFileSync('terrain.js','utf8')+`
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
