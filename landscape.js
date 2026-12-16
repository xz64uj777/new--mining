// Static survey in world metres. Saved base values remain relative to this surface.
const Landscape=(()=>{
 const elevation=new Float32Array(161*97),road=new Uint8Array(elevation.length);
 const tint=[];
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 const mix=(a,b,t)=>a+(b-a)*t;
 function survey(x,z){
  const r=Math.abs(z),drift=.42*Math.sin(x*.57)+.18*Math.cos(x*1.3);
  const shoulder=Math.min(smooth((x-1)/4),smooth((24-x)/3));
  const lane=Math.min(Math.abs(x-7),Math.abs(x-20));
  const ramp=Math.max(0,r-3)*.16;
  const bench=r+drift;
  const steps=1.05*smooth((bench-6)/.85)+1.15*smooth((bench-11)/.85)+1.25*smooth((bench-16)/.9);
  const wall=smooth((lane-1.8)/2.2);
  const rim=smooth(Math.max((r-17)/7,(x-29)/10,(-30-x)/10));
  const hills=5+1.65*Math.sin(.32*x+.16*z)+1.2*Math.cos(.42*z-.15*x)+.42*Math.sin(.83*x+.5*z);
  const valley=-.55*smooth((x-5)/6)*smooth((24-x)/6)*Math.exp(-((z-1.3*Math.sin(x*.45))**2)/8);
  const haul=(lane<=1.8&&r>=2)||(x>=-30&&x<=7&&Math.abs(z-11)<=2.25)||(x>=5&&x<=22&&r<=2);
  const h=mix(shoulder*mix(ramp,steps,wall)+valley,hills,rim);
  const grain=.035*Math.sin(x*53+z*77)*Math.cos(z*9-x*11);
  const band=Math.floor((h+.12*Math.sin(x*.5))*3)%3;
  let color=haul?[.71,.64,.52]:rim>.38?[.38,.45,.29]:[.55,.42,.31];
  if(!haul&&shoulder>.4&&wall>.3&&r>5){
   color=band===0?[.68,.46,.32]:band===1?[.48,.39,.35]:[.78,.63,.45];
  }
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
    const rise=smooth((scale-1)/.8)*(5+3*Math.cos(x*.09+z*.07));
    positions.push(x,q.h+rise,z);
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
