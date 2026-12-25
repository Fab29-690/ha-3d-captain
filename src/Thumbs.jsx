import React,{useEffect,useRef,useState} from 'react';
// Pictures of the furniture library, drawn once from the real 3D models.
const pictures=new Map(),queue=[];
let studio=null,timer=0,idle=0;
function open(T){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setSize(176,132,false);
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 const scene=new T.Scene(),sun=new T.DirectionalLight('#fff1dc',2.6);
 sun.position.set(3,6,5);scene.add(new T.HemisphereLight('#ffffff','#b9b2a4',2.1),sun);
 return {renderer,scene,camera:new T.PerspectiveCamera(28,4/3,.01,200)};
}
function close(){if(studio){studio.renderer.dispose();studio.renderer.forceContextLoss();studio=null}}
// Lamps are shown switched on: bright parts with a soft halo.
function glow(T,group,material,radius,materials){
 material.emissiveIntensity=1.5;
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),f=g.createRadialGradient(32,32,0,32,32,32);
 f.addColorStop(0,'#ffffff');f.addColorStop(.25,'#ffffff70');f.addColorStop(1,'#ffffff00');g.fillStyle=f;g.fillRect(0,0,64,64);
 const map=new T.CanvasTexture(c),size=radius*.42,meshes=[];materials.push(map);
 group.traverse(o=>{if(o.isMesh&&o.material===material)meshes.push(o)});
 const m=new T.SpriteMaterial({map,color:material.emissive,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,opacity:meshes.length>20?.22:.34});materials.push(m);
 for(const o of meshes){
  o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,e=b.getSize(new T.Vector3()),mid=b.getCenter(new T.Vector3()),long=['x','y','z'].sort((p,q)=>e[q]*o.scale[q]-e[p]*o.scale[p])[0];
  const n=Math.max(1,Math.min(14,Math.round(e[long]*o.scale[long]/size*2)));
  for(let i=0;i<n;i++){const s=new T.Sprite(m),p=mid.clone();if(n>1)p[long]+=(i/(n-1)-.5)*e[long];s.position.copy(o.localToWorld(p));s.scale.setScalar(size);group.add(s)}
 }
}
function draw({three:T,build,Kit,style,item}){
 studio=studio||open(T);
 const {renderer,scene,camera}=studio,materials=[];let lamp=null;
 const kit=Object.assign(new Kit(style,materials,null),{fine:true,detail:0}),group=new T.Group();
 for(const f of item.items||[item]){
  const {group:part,parts}=build(kit,f);if(parts?.shade&&!item.items)lamp=parts;
  part.position.set(f.dx||0,f.elev&&item.items?f.elev:0,f.dy||0);part.rotation.y=-(f.rot||0);group.add(part);
 }
 scene.add(group);group.updateMatrixWorld(true);
 const ball=new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere());
 const flat=item.h<.1,below=lamp?.mountTop,dir=new T.Vector3(.75,below?-.5:flat&&!lamp?1.5:.62,1).normalize();
 if(lamp)glow(T,group,lamp.shade.material,ball.radius,materials);
 scene.background=lamp?new T.Color('#39424d'):null;
 camera.position.copy(ball.center).addScaledVector(dir,Math.max(ball.radius,.05)/Math.sin(Math.PI*14/180)*1.02);
 camera.lookAt(ball.center);
 renderer.render(scene,camera);
 const url=renderer.domElement.toDataURL('image/png');
 scene.remove(group);group.traverse(o=>o.geometry?.dispose());materials.forEach(m=>m.dispose());
 return url;
}
function work(){
 timer=0;
 const job=queue.shift();
 if(!job){idle=setTimeout(close,4000);return}
 if(job.active()){
  if(!pictures.has(job.key))try{pictures.set(job.key,draw(job))}catch(e){pictures.set(job.key,'');console.warn('3D Captain: no picture for',job.key,e)}
  job.done(pictures.get(job.key));
 }
 timer=setTimeout(work,0);
}
export function Thumb(props){
 const {item,style,children}=props,key=item.kind,ref=useRef(null),[url,set]=useState(()=>pictures.get(key));
 useEffect(()=>{
  if(url!==undefined)return;
  let active=true;
  const o=new IntersectionObserver(([e])=>{
   if(!e.isIntersecting)return;
   o.disconnect();clearTimeout(idle);
   queue.push({...props,key,active:()=>active,done:set});
   timer=timer||setTimeout(work,0);
  },{rootMargin:'150px'});
  o.observe(ref.current);
  return ()=>{active=false;o.disconnect()};
 },[]);
 return url?<img className="tk-thumb" src={url} alt=""/>:<span className="tk-thumb" ref={ref}>{url===''&&children}</span>;
}
