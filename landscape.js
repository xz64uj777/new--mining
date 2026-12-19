// Static survey in world metres. Saved base values remain relative to this surface.
const Landscape=(()=>{
 // Keep the original 161 × 97 sample IDs intact so saved quarries need no migration.
 const legacyCount=161*97, oldX=48,oldZ=32,oldWidth=oldX*4+1,oldCount=legacyCount+oldWidth*(oldZ*4+1), halfX=60,halfZ=37, width=halfX*4+1,depth=halfZ*4+1;
 const elevation=new Float32Array(oldCount+width*depth),road=new Uint8Array(elevation.length);
 function id(x,z){
  const i=Math.round(x*2),j=Math.round(z*2);
  if(Math.abs(i)<=80&&Math.abs(j)<=48)return (j+48)*161+i+80;
  if(Math.abs(i)<=oldX*2&&Math.abs(j)<=oldZ*2)return legacyCount+(j+oldZ*2)*oldWidth+i+oldX*2;
  if(Math.abs(i)>halfX*2||Math.abs(j)>halfZ*2)return -1;
  return oldCount+(j+halfZ*2)*width+i+halfX*2;
 }
 function coords(k){
  if(k<legacyCount)return {x:(k%161-80)/2,z:(Math.floor(k/161)-48)/2};
  if(k<oldCount){const n=k-legacyCount;return {x:(n%oldWidth-oldX*2)/2,z:(Math.floor(n/oldWidth)-oldZ*2)/2};}
  const n=k-oldCount;return {x:(n%width-halfX*2)/2,z:(Math.floor(n/width)-halfZ*2)/2};
 }
 const tint=[];
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 // New pit layout: a chamfered octagonal quarry at (13.5, 0) with three broad benches.
 // Bench levels step down by 0.9 m: rim 0 m, middle -0.9 m, floor -1.8 m.
 function pitEdge(x,z,hx,hz,cut){
  const ax=Math.abs(x-13.5),az=Math.abs(z);
  return Math.max(ax-hx,az-hz,(ax+az-(hx+hz-cut))*0.70710678);
 }
 function rampSurface(x){
  if(x<=3)return 0;
  if(x<=21)return -Math.min(1.6,(x-3)*.2);
  if(x<=29)return Math.min(0,-1.6+(x-21)*.2);
  return 0;
 }
 // Low grassy shoulders taper to level haul lanes. Peaks stay outside the grid.
 function survey(x,z){
  const outside=smooth(Math.max((Math.abs(x)-halfX)/10,(Math.abs(z)-halfZ)/10));
  const peak=(cx,cz,r)=>Math.max(0,1-Math.hypot(x-cx,z-cz)/r);
  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19),21*peak(64,-26,30),15*peak(-52,-40,26),16*peak(-54,26,28),14*peak(46,46,24),12*peak(72,12,22));
  const foothills=outside*(1.3+.7*Math.sin(.12*x+.17*z)+.45*Math.cos(.24*x-.08*z));
  const mound=(cx,cz,rx,rz)=>smooth(1-Math.hypot((x-cx)/rx,(z-cz)/rz));
  const rolling=.55*mound(11,-14,7,5)+.42*mound(18,14,6,4)+.32*mound(-20,-16,7,3);
  let h=rolling+foothills+outside*ridge*(1+.07*Math.sin(.6*x+.4*z)+.05*Math.cos(.91*z));
  // Carve the terraced pit shell into the survey. Saved material stays at base 0 on each bench.
  const dOuter=pitEdge(x,z,12.0,13.5,8.0),dMiddle=pitEdge(x,z,9.0,10.5,5.8),dFloor=pitEdge(x,z,5.0,6.5,3.2);
  const tier=(d,w=.6)=>1-smooth((d+w)/(w*2));
  const inner=tier(dFloor),middle=tier(dMiddle);
  const pitH=-.9*middle-.9*inner;
  const pitW=1-smooth((dOuter+.35)/.7);
  h=h*(1-pitW)+pitH*pitW;
  // Two 8 m graded haul ramps share the central floor: west entry and east exit.
  const rampW=(x>=1.5&&x<=29.5)?1-smooth((Math.abs(z)-4.0)/1.4):0;
  if(rampW>0)h=h*(1-rampW)+rampSurface(x)*rampW;
  const haul=(x>=-30&&x<=7&&Math.abs(z-11)<=2.25)||(x>=5&&x<=22&&Math.abs(z)<=2)||(x>=1.5&&x<=29.5&&Math.abs(z)<=3.2)||
   (x>=-39&&x<=57&&Math.abs(z)>=20&&Math.abs(z)<=23)||(x>=-39&&x<=57&&Math.abs(z)>=30&&Math.abs(z)<=34&&(x<3||x>30))||(x>=-39&&x<3&&Math.abs(z)>=21&&Math.abs(z)<=34)||
   (x>=40&&x<=57&&Math.abs(z)<=34)||(x>=34&&x<40&&Math.abs(z)<=27);
  // Broad compacted dirt shoulders and staging aprons beside, not inside, claims.
  const yard=smooth(Math.min((x+43)/3,(59-x)/3,(36-Math.abs(z))/3));
  const staging=x<0&&z<-17||x>30||Math.abs(z)>21;
  const grain=.022*Math.sin(x*13.57+z*9.31)*Math.cos(z*3.14-x*1.71);
  const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const edge=Math.min(x-1.5,25.5-x,15-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.56,.43,.30],[.65,.48,.33],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const patch=.5+.5*Math.sin(x*.31+z*.17)*Math.cos(x*.11-z*.27);
  let terrain=blend(blend(blend(soil,[.55,.50,.31],smooth(rolling/.38)),[.40,.50,.30],grass),[.52,.48,.32],patch*.22);
  // Claim parcels carry bold ground colours: topsoil north, iron south, hard rock reserves and gold wash east.
  const zone=(x0,x1,z0,z1,b)=>smooth((Math.min(x-x0,x1-x,z-z0,z1-z)+b/2)/b);
  const clamp01=v=>Math.max(0,Math.min(1,v));
  // Parcel fills follow the exact stepped block footprints (clipped corners stay as open ground).
  const north=Math.max(zone(6,18,-33,-24,2.2),zone(3,6,-30,-27,2.2),zone(18,21,-30,-27,2.2));
  const south=Math.max(zone(6,18,24,33,2.2),zone(3,6,27,30,2.2),zone(18,21,27,30,2.2));
  const hard=Math.max(zone(27,30,-33,-24,2.2),zone(24,33,-30,-27,2.2),zone(30,33,-27,-24,2.2),zone(27,30,24,33,2.2),zone(24,33,27,30,2.2),zone(30,33,24,27,2.2));
  const gold=Math.max(zone(36,42,-6,6,2.2),zone(33,45,-3,3,2.2));
  // Narrow zone fields give each parcel a light outline halo around its edge.
  const northEdge=Math.max(zone(6,18,-33,-24,.8),zone(3,6,-30,-27,.8),zone(18,21,-30,-27,.8));
  const southEdge=Math.max(zone(6,18,24,33,.8),zone(3,6,27,30,.8),zone(18,21,27,30,.8));
  const hardEdge=Math.max(zone(27,30,-33,-24,.8),zone(24,33,-30,-27,.8),zone(30,33,-27,-24,.8),zone(27,30,24,33,.8),zone(24,33,27,30,.8),zone(30,33,24,27,.8));
  const goldEdge=Math.max(zone(36,42,-6,6,.8),zone(33,45,-3,3,.8));
  if(pitW>0){
   const rim=[.87,.79,.63],mid=[.73,.55,.34],floor=[.47,.30,.18];
   let tone=mid.map((v,i)=>v+(rim[i]-v)*(1-middle));
   tone=tone.map((v,i)=>v+(floor[i]-v)*inner);
   // Dark shadow on each bench face and a pale sunlit lip above it.
   const face=Math.max(middle*(1-middle)*4,inner*(1-inner)*4);
   const lip=pitW*(1-pitW)*4;
   tone=tone.map((v,i)=>clamp01(v*(1-.5*face)+.10*lip));
   // Strata, gravel and tone drift add fine detail to each flat bench.
   const strata=1+.055*Math.sin(h*13)+.03*Math.sin(x*1.15+z*.83)+.045*Math.sin(x*.33+z*.41+h*4);
   const grit=.05*Math.sin(x*9.7+z*6.3)*Math.cos(z*4.1-x*2.7)+.028*Math.sin(x*4.3-z*5.9);
   terrain=blend(terrain,tone.map(v=>clamp01(v*strata+grit)),pitW);
  }
  if(north>0)terrain=blend(terrain,blend([.30,.27,.17],[.36,.42,.22],patch*.45),north*.9);
  if(south>0)terrain=blend(terrain,blend([.74,.34,.20],[.86,.48,.27],patch*.4),south*.9);
  if(hard>0)terrain=blend(terrain,blend([.40,.46,.55],[.68,.70,.74],smooth(Math.sin(x*1.7+z*.9))*.5),hard*.9);
  if(gold>0)terrain=blend(terrain,blend([.80,.70,.42],[.95,.82,.38],Math.max(0,Math.sin(x*2.3+z*1.9))*.45),gold*.9);
  // Light outline halo around each stepped parcel edge.
  const halo=(fill,edge,col,a)=>{const b=fill-edge;if(b>0)terrain=blend(terrain,col,Math.min(.7,b*3*a));};
  halo(north,northEdge,[.66,.76,.50],.85);
  halo(south,southEdge,[.98,.72,.50],.85);
  halo(hard,hardEdge,[.90,.93,.97],.85);
  halo(gold,goldEdge,[.99,.94,.68],.85);
  let color=terrain;
  if(rampW>0){
   // Pale compacted ramp surface with darker wheel lanes and cut shoulders.
   const shoulder=rampW*(1-rampW)*4,lane=Math.exp(-Math.pow((Math.abs(z)-2.2)/.75,2));
   const surf=[.90,.82,.66].map(v=>clamp01(v-.10*lane-.18*shoulder+.035*Math.sin(x*2.1+z*.7)));
   color=blend(color,surf,Math.min(1,rampW*1.25));
  }
  if(haul&&rampW<.5)color=blend(color,[.83,.75,.59],.34+.07*Math.sin(Math.abs(z)*1.4));
  if(staging&&north+hard+gold+south<.5)color=blend(color,[.66,.54,.39],yard*.45);
  // Pale dry creek bed curls through the western meadow.
  const creek=zone(-halfX,-42,-24,24,2)*smooth(1-Math.abs(x+49+2.4*Math.sin(z*.42))/.95);
  if(creek>0)color=blend(color,[.72,.70,.62],creek*.7);
  if(h>12)color=[.74,.79,.83];else if(h>4)color=blend([.47,.51,.52],[.64,.69,.72],smooth((h-4)/8));
  else if(h>1.2)color=blend(color,[.48,.52,.50],smooth((h-1.2)/2.8)*.5);
  const hazeOutside=smooth(Math.max((Math.abs(x)-halfX)/12,(Math.abs(z)-halfZ)/12));
  if(hazeOutside>0)color=blend(color,[.70,.77,.82],hazeOutside*.72);
  const grain2=.03*Math.sin(x*7.13+z*5.71)*Math.cos(z*2.37-x*3.19);
  return {h,haul,color:[...color.map(v=>v+grain+grain2),1]};
 }
 for(let z=-halfZ;z<=halfZ;z+=.5)for(let x=-halfX;x<=halfX;x+=.5){
  const k=id(x,z),q=survey(x,z);
  elevation[k]=q.h;road[k]=+q.haul;tint[k]=q.color;
 }
 // Match every boundary vertex, then use coarse rings out to the fog.
 function horizon(B,scene,material){
  const edge=[];
  for(let x=-halfX;x<halfX;x+=.5)edge.push([x,-halfZ]);
  for(let z=-halfZ;z<halfZ;z+=.5)edge.push([halfX,z]);
  for(let x=halfX;x>-halfX;x-=.5)edge.push([x,halfZ]);
  for(let z=halfZ;z>-halfZ;z-=.5)edge.push([-halfX,z]);
  const data=new B.VertexData(),positions=[],indices=[],colors=[],normals=[];
  const n=edge.length;
  for(const scale of [1,1.06,1.15,1.3,1.55,1.9,2.5,3.4,5]){
   const start=positions.length/3;
   edge.forEach(([a,b],i)=>{
    const x=a*scale,z=b*scale,q=survey(x,z);
    positions.push(x,q.h,z);
    colors.push(...q.color);
    if(start){
     const j=start+i,k=start+(i+1)%n;
     indices.push(j-n,k-n,j,j,k-n,k);
    }
   });
  }
  B.VertexData.ComputeNormals(positions,indices,normals);
  if(normals[1]<0){
   indices.reverse();
   B.VertexData.ComputeNormals(positions,indices,normals);
  }
  Object.assign(data,{positions,indices,colors,normals});
  const mesh=new B.Mesh("distant ridges",scene);
  data.applyToMesh(mesh);
  mesh.material=material;mesh.isPickable=false;mesh.freezeWorldMatrix();
 }
 return {elevation,road,tint,horizon,id,coords,halfX,halfZ};
})();
