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
 // Preserve the original elevation datum only under previously constructed roads.
 function oldRoadDatum(x,z){
  const tier=(hx,hz,cut)=>{
   const ax=Math.abs(x-13.5),az=Math.abs(z);
   const d=Math.max(ax-hx,az-hz,(ax+az-hx-hz+cut)*Math.SQRT1_2);
   return 1-smooth((d+.6)/1.2);
  };
  return -.9*(tier(9,10.5,5.8)+tier(5,6.5,3.2));
 }
 // Low grassy shoulders taper to level haul lanes. Peaks stay outside the grid.
 let basin=false;
 function survey(x,z){
  const outside=smooth(Math.max((Math.abs(x)-halfX)/10,(Math.abs(z)-halfZ)/10));
  const peak=(cx,cz,r)=>Math.max(0,1-Math.hypot(x-cx,z-cz)/r);
  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19),21*peak(64,-26,30),15*peak(-52,-40,26),16*peak(-54,26,28),14*peak(46,46,24),12*peak(72,12,22));
  const foothills=outside*(1.3+.7*Math.sin(.12*x+.17*z)+.45*Math.cos(.24*x-.08*z));
  const mound=(cx,cz,rx,rz)=>smooth(1-Math.hypot((x-cx)/rx,(z-cz)/rz));
  const rolling=.55*mound(11,-14,7,5)+.42*mound(18,14,6,4)+.32*mound(-20,-16,7,3);
  let h=rolling+foothills+outside*ridge*(1+.07*Math.sin(.6*x+.4*z)+.05*Math.cos(.91*z));
  // Broad irregular swells taper out before the yard, haul road and stockpile.
  const field=smooth((x-3)/5)*smooth((24-x)/5)*smooth((12-Math.abs(z))/4);
  h+=field*(.14*Math.sin(.34*x+.17*z)+.095*Math.cos(.51*z-.19*x)+.04*Math.sin(.8*x-.36*z));
  if(basin){
   const rim=smooth((Math.abs(z)-33)/8)+smooth((-x-40)/10)+smooth((x-57)/10);
   h=field*(.28*Math.sin(.28*x+.18*z)+.14*Math.cos(.41*z))+.48*mound(13,15,8,4)
    +rim*(1.9+1.15*Math.sin(x*.22+z*.12))+outside*(.44*ridge+15*peak(-55,21,18)+11*peak(20,-49,20));
  }
  const haul=(x>=-30&&x<=7&&Math.abs(z-11)<=2.25)||
   (x>=-39&&x<=57&&Math.abs(z)>=20&&Math.abs(z)<=23)||(x>=-39&&x<=57&&Math.abs(z)>=30&&Math.abs(z)<=34&&(x<3||x>30))||(x>=-39&&x<3&&Math.abs(z)>=21&&Math.abs(z)<=34)||
   (x>=40&&x<=57&&Math.abs(z)<=34)||(x>=34&&x<40&&Math.abs(z)<=27);
  // Broad compacted dirt shoulders and staging aprons beside, not inside, claims.
  const yard=smooth(Math.min((x+43)/3,(59-x)/3,(36-Math.abs(z))/3));
  const staging=x<0&&z<-17||x>30||Math.abs(z)>21;
  const grain=.022*Math.sin(x*13.57+z*9.31)*Math.cos(z*3.14-x*1.71);
  const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const patch=.5+.25*Math.sin(.36*x+.19*z)+.25*Math.cos(.28*z-.14*x);
  const soil=blend([.49,.37,.26],[.62,.48,.33],patch);
  const grass=smooth((Math.max(Math.abs(z)-33,Math.abs(x)-47)+Math.sin(.34*x+.53*z))/6);
  let color=blend(soil,[.40,.50,.30],grass);
  if(haul)color=blend(color,[.83,.75,.59],.34+.07*Math.sin(Math.abs(z)*1.4));
  if(staging)color=blend(color,[.66,.54,.39],yard*.25);
  const zone=(x0,x1,z0,z1,b)=>smooth((Math.min(x-x0,x1-x,z-z0,z1-z)+b/2)/b);
  // Pale dry creek bed curls through the western meadow.
  const creek=zone(-halfX,-42,-24,24,2)*smooth(1-Math.abs(x+49+2.4*Math.sin(z*.42))/.95);
  if(creek>0)color=blend(color,[.72,.70,.62],creek*.7);
  if(basin){
   const bank=Math.abs(x+49+3.6*Math.sin(z*.17));
   color=blend(color,[.40,.47,.35],.37+.17*Math.cos(.18*x+.21*z));
   if(x<-40){
    color=blend(color,[.75,.71,.58],smooth((5-bank)/2));
    color=blend(color,[.13,.39,.46],smooth((3.6-bank)/.8));
    h*=smooth((bank-3.8)/2);
   }
   if(h>7)color=blend(color,[.91,.94,.96],smooth((h-7)/3));
  }
  if(h>12)color=[.74,.79,.83];else if(h>4)color=blend([.47,.51,.52],[.64,.69,.72],smooth((h-4)/8));
  else if(h>1.2)color=blend(color,[.48,.52,.50],smooth((h-1.2)/2.8)*.5);
  const hazeOutside=smooth(Math.max((Math.abs(x)-halfX)/12,(Math.abs(z)-halfZ)/12));
  if(hazeOutside>0)color=blend(color,[.70,.77,.82],hazeOutside*.72);
  const grain2=.03*Math.sin(x*7.13+z*5.71)*Math.cos(z*2.37-x*3.19);
  return {h,haul,color:[...color.map(v=>v+grain+grain2),1]};
 }
 function fillSurvey(){for(let z=-halfZ;z<=halfZ;z+=.5)for(let x=-halfX;x<=halfX;x+=.5){
  const k=id(x,z),q=survey(x,z);
  elevation[k]=q.h;road[k]=+q.haul;tint[k]=q.color;
 }
 }
 fillSurvey();
 function useBasin(){if(!basin){basin=true;fillSurvey();}}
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
 return {useBasin,oldRoadDatum,elevation,road,tint,horizon,id,coords,halfX,halfZ};
})();
