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
 // Low grassy shoulders taper to level haul lanes. Peaks stay outside the grid.
 function survey(x,z){
  const outside=smooth(Math.max((Math.abs(x)-halfX)/10,(Math.abs(z)-halfZ)/10));
  const peak=(cx,cz,r)=>Math.max(0,1-Math.hypot(x-cx,z-cz)/r);
  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19));
  const foothills=outside*(1.3+.7*Math.sin(.12*x+.17*z)+.45*Math.cos(.24*x-.08*z));
  const mound=(cx,cz,rx,rz)=>smooth(1-Math.hypot((x-cx)/rx,(z-cz)/rz));
  const rolling=.55*mound(11,-14,7,5)+.42*mound(18,14,6,4)+.32*mound(-20,-16,7,3);
  const h=rolling+foothills+outside*ridge*(1+.07*Math.sin(.6*x+.4*z)+.05*Math.cos(.91*z));
  const haul=(x>=-30&&x<=7&&Math.abs(z-11)<=2.25)||(x>=5&&x<=22&&Math.abs(z)<=2)||
   (x>=-39&&x<=57&&Math.abs(z)>=20&&Math.abs(z)<=23)||(x>=-39&&x<=57&&Math.abs(z)>=30&&Math.abs(z)<=34&&(x<3||x>30))||(x>=-39&&x<3&&Math.abs(z)>=21&&Math.abs(z)<=34)||
   (x>=40&&x<=57&&Math.abs(z)<=34)||(x>=34&&x<40&&Math.abs(z)<=27);
  // Broad compacted dirt shoulders and staging aprons beside, not inside, claims.
  const yard=smooth(Math.min((x+43)/3,(59-x)/3,(36-Math.abs(z))/3));
  const staging=x<0&&z<-17||x>30||Math.abs(z)>21;
  const grain=.022*Math.sin(x*13.57+z*9.31)*Math.cos(z*3.14-x*1.71);
  const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.56,.43,.30],[.65,.48,.33],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const patch=.5+.5*Math.sin(x*.31+z*.17)*Math.cos(x*.11-z*.27);
  const field=blend(blend(blend(soil,[.55,.50,.31],smooth(rolling/.38)),[.40,.50,.30],grass),[.52,.48,.32],patch*.22);
  let color=h>12?[.74,.79,.83]:h>4?[.47,.51,.52]:haul?[.69,.56,.39]:staging?blend(field,[.64,.52,.37],yard):field;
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
