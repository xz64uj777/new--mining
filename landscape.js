// Static survey in world metres. Saved base values remain relative to this surface.
const Landscape=(()=>{
 const elevation=new Float32Array(161*97),road=new Uint8Array(elevation.length);
 const tint=[];
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 // Low grassy shoulders taper to level haul lanes. Peaks stay outside the grid.
 function survey(x,z){
  const outside=smooth(Math.max((Math.abs(x)-40)/10,(Math.abs(z)-24)/10));
  const peak=(cx,cz,r)=>Math.max(0,1-Math.hypot(x-cx,z-cz)/r);
  const ridge=Math.max(17*peak(55,-34,24),12*peak(24,-47,19));
  const foothills=outside*(1.3+.7*Math.sin(.12*x+.17*z)+.45*Math.cos(.24*x-.08*z));
  const mound=(cx,cz,rx,rz)=>smooth(1-Math.hypot((x-cx)/rx,(z-cz)/rz));
  const rolling=.55*mound(11,-14,7,5)+.42*mound(18,14,6,4)+.32*mound(-20,-16,7,3);
  const h=rolling+foothills+outside*ridge*(1+.07*Math.sin(.6*x+.4*z)+.05*Math.cos(.91*z));
  const haul=(x>=-30&&x<=7&&Math.abs(z-11)<=2.25)||(x>=5&&x<=22&&Math.abs(z)<=2);
  const grain=.022*Math.sin(x*13.57+z*9.31)*Math.cos(z*3.14-x*1.71);
  const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const edge=Math.min(x-3,24-x,18-Math.abs(z))+.8*Math.sin(z*.6+x*.35);
  const soil=blend([.47,.4,.31],[.55,.42,.31],smooth((edge+3)/5));
  const grass=smooth((Math.max(Math.abs(z)-17,Math.abs(x)-29)+Math.sin(.34*x+.53*z))/5);
  const field=blend(blend(soil,[.51,.46,.29],smooth(rolling/.38)),[.38,.45,.29],grass);
  const color=h>12?[.86,.89,.9]:h>4?[.39,.39,.38]:haul?[.71,.64,.52]:field;
  return {h,haul,color:[...color.map(v=>v+grain),1]};
 }
 for(let k=0;k<elevation.length;k++){
  const q=survey((k%161-80)/2,(Math.floor(k/161)-48)/2);
  elevation[k]=q.h;road[k]=+q.haul;tint[k]=q.color;
 }
 // Match every boundary vertex, then use coarse rings out to the fog.
 function horizon(B,scene,material){
  const edge=[];
  for(let x=-40;x<40;x+=.5)edge.push([x,-24]);
  for(let z=-24;z<24;z+=.5)edge.push([40,z]);
  for(let x=40;x>-40;x-=.5)edge.push([x,24]);
  for(let z=24;z>-24;z-=.5)edge.push([-40,z]);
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
 return {elevation,road,tint,horizon};
})();
