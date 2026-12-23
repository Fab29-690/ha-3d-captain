// Rotating blades share one geometry, material and draw call per blind.
export function readBlind(T,host,item,state){
 const feed=host.client.twinById?.get(item.o.cover);
 const pos=feed?.['shutter.position'];
 const a=state?.attributes||{};
 const tilt=feed?.['shutter.tilt']||a.current_tilt_position;
 const value=typeof tilt==='object'&&tilt?tilt.value:tilt;
 const degrees=tilt?.unit==='°';
 if(Number.isFinite(value)&&Math.abs(value)<=(degrees?90:100)&&(degrees||value>=0)&&
    (feed?.['shutter.tilt']||!['unknown','unavailable'].includes(state?.state))){
  if(!item.blades){
   const count=Math.max(2,Math.min(96,Math.ceil(item.blindH/.055)));
   const material=new T.MeshStandardMaterial({color:'#d2d7dd',roughness:.48,metalness:.28});
   host.mats.push(material);
   const mesh=new T.InstancedMesh(new T.BoxGeometry(Math.max(.02,item.o.width-.05),.006,item.blindH/count*1.04),material,count);
   mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.raycast=()=>{};
   item.blind.parent.add(mesh);
   item.blades={mesh,count,pivot:new T.Object3D()};
  }
  item.nextAngle=(degrees?value:90-value*.9)*Math.PI/180;
  item.angle??=item.nextAngle;
  if(item.angle!==item.nextAngle)host.anims.add(item);
 }else if(item.blades){item.blades.mesh.visible=false;item.nextAngle=null}
 if(pos?.unit==='%'&&Number.isFinite(pos.value)&&pos.value>=0&&pos.value<=100)
  return {...state,state:'open',attributes:{...a,current_position:pos.value}};
 return state;
}
export function blades(item){
 if(!item.blades||item.nextAngle==null)return;
 const {mesh,count,pivot}=item.blades;
 const step=item.blindH/count,h=item.blind.scale.y;
 mesh.count=Math.min(count,Math.round(h/step));mesh.visible=mesh.count>0;
 item.blind.visible=false;
 if(item.lastHeight===h&&item.lastAngle===item.angle)return;
 item.lastHeight=h;item.lastAngle=item.angle;
 pivot.rotation.x=item.angle;
 for(let i=0;i<mesh.count;i++){
  pivot.position.set(0,item.blindTop-(i+.5)*step,item.blind.position.z);
  pivot.updateMatrix();mesh.setMatrixAt(i,pivot.matrix);
 }
 mesh.instanceMatrix.needsUpdate=true;
}
export function animate(o,dt){
 if(o.nextAngle==null||o.angle===o.nextAngle)return false;
 const delta=o.nextAngle-o.angle;
 o.angle=Math.abs(delta)<=dt*2?o.nextAngle:o.angle+Math.sign(delta)*dt*2;
 blades(o);
 return o.angle!==o.nextAngle;
}
export function sash(o){
 if(o.swing){
  const angle=o.cur*1.15;
  o.sash.rotation.set(0,angle,0);
  o.sash.position.x=(Math.cos(angle)-1)*o.o.width/2;
  o.sash.position.z=-Math.sin(angle)*o.o.width/2;
 }else{
  o.sash.position.x=o.sash.position.z=0;
  o.sash.rotation.set(-.18*o.cur,0,0);
 }
}
export function brightness(plan,id,bri){
 const profile=plan.twin?.lights?.[id];
 if(!profile)return bri;
 const gain=Number.isFinite(profile.lumens)?Math.min(3,profile.lumens/800):1;
 const factor=profile.type==='indirect'?.62:profile.type==='spot'&&profile.beam?Math.min(2,60/profile.beam):1;
 return Math.min(3,bri*gain*factor);
}
