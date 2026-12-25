// Finish of the tablet views: surfaces, soft contact shading, rounded edges, and on capable devices shadows and reflections.
// Everything is prepared once per scene. low = surfaces only, medium = plus sun shadow and light reflections,
// high = plus shadows of lamps and floors that mirror the room. The dashboard cards keep their own designs.
import {pad,foliage,join,measure} from './Forms.js';
const textures=new Map();
function noise(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
/** Bright, tiling pictures: the colour of the object is multiplied with them. One tile is about one metre. */
function paint(kind){
 const n=256,c=document.createElement('canvas');c.width=c.height=n;
 const g=c.getContext('2d');if(!g)return null;
 const random=noise(kind.length*977+kind.charCodeAt(0));
 g.fillStyle=kind==='wood'?'#f3ece4':'#f8f7f5';g.fillRect(0,0,n,n);
 if(kind==='wood')for(let i=0;i<150;i++){
  const y=random()*n,a=random()*5,dark=random()<.62,w=.5+random()*1.5;
  g.strokeStyle=dark?`rgba(92,56,24,${.05+random()*.13})`:`rgba(255,255,255,${.1+random()*.2})`;g.lineWidth=w;
  // The same line above and below keeps the edge of the tile invisible.
  for(const o of [-n,0,n]){g.beginPath();for(let x=0;x<=n;x+=16){const v=y+o+a*Math.sin(x/n*Math.PI*2+i);x?g.lineTo(x,v):g.moveTo(x,v)}g.stroke()}
 }
 const d=g.getImageData(0,0,n,n),p=d.data;
 for(let i=0;i<p.length;i+=4){
  const x=i/4%n,y=i/4/n|0;let v=0;
  if(kind==='fabric')v=((x>>1)+(y>>1)&1?-9:7)+(random()-.5)*20;
  else if(kind==='wall')v=(random()+random()-1)*7;
  else v=(random()-.5)*5;
  for(let k=0;k<3;k++)p[i+k]+=v;
 }
 g.putImageData(d,0,0);
 return c;
}
function texture(T,kind){
 if(!textures.has(kind)){
  const c=paint(kind);if(!c)return null;
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.userData.keep=true;textures.set(kind,t);
 }
 return textures.get(kind);
}
const surfaces={wood:'wood',light_wood:'wood',trunk:'wood',fabric:'fabric',fabric2:'fabric',rug:'fabric',wall:'wall'};
// The plain tones of the first library are stronger than real wood and upholstery.
const softer={a7794d:'#a08062',cfae84:'#cdb798','7f8b99':'#8c959e','9a6e5c':'#a08478',b9bdc3:'#c4c7ca'};
const tile={wood:.9,fabric:.16,wall:1.4};
const gloss={paint:[.24,.75],metal:[.28,.85],glass:[.06,.9],white:[.42,.3],black:[.16,.55],dark:[.4,.35],wood:[.5,.22],light_wood:[.5,.22],panel:[.2,.7],water:[.08,.9]};

/** A box with slightly rounded edges and as many corner points as a plain box. */
export function box(T,w,h,d){
 const min=Math.min(w,h,d);
 if(min<.012)return new T.BoxGeometry(w,h,d);
 const r=Math.min(.018,min*.22),size=[w,h,d],pos=[],nor=[],uv=[],index=[],at={};
 // Three points per corner, one for each face. key: corner bits + axis
 for(let c=0;c<8;c++)for(let a=0;a<3;a++){
  const s=[c&1?1:-1,c&2?1:-1,c&4?1:-1];
  at[c*3+a]=pos.length/3;
  for(let k=0;k<3;k++){pos.push(s[k]*(size[k]/2-(k===a?0:r)));nor.push(k===a?s[k]:0)}
  const [i,j]=a===0?[2,1]:a===1?[0,2]:[0,1];
  uv.push(s[i]*size[i]/2,s[j]*size[j]/2);
 }
 const p=i=>pos.slice(i*3,i*3+3);
 // Winding is fixed by the outward direction, so no face can end up inside out.
 const tri=(a,b,c)=>{
  const A=p(a),B=p(b),C=p(c),u=B.map((v,i)=>v-A[i]),v=C.map((x,i)=>x-A[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],out=A.map((x,i)=>x+B[i]+C[i]);
  n[0]*out[0]+n[1]*out[1]+n[2]*out[2]>=0?index.push(a,b,c):index.push(a,c,b);
 };
 const quad=(a,b,c,e)=>{tri(a,b,c);tri(b,e,c)};
 for(let a=0;a<3;a++){
  const u=1<<(a+1)%3,v=1<<(a+2)%3,s=1<<a;
  for(const o of [0,s])quad(at[o*3+a],at[(o|u)*3+a],at[(o|v)*3+a],at[(o|u|v)*3+a]);
  // Edges along axis a join the faces of the two other axes.
  const x=(a+1)%3,y=(a+2)%3;
  for(const o of [0,u,v,u|v])quad(at[o*3+x],at[(o|s)*3+x],at[o*3+y],at[(o|s)*3+y]);
 }
 for(let c=0;c<8;c++)tri(at[c*3],at[c*3+1],at[c*3+2]);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);g.userData.rounded=true;return g;
}
/** Fabric becomes upholstery, everything else a box with softened edges. */
export const block=(T,w,h,d,role,fine)=>/^fabric/.test(role)&&Math.min(w,h,d)>.045?pad(T,w,h,d,{r:Math.min(.07,Math.min(w,h,d)*.45),puff:Math.min(w,h,d)*.08,fine}):box(T,w,h,d);
/** Leaves instead of a green ball; other balls are rounder. */
export function ball(T,kit,r,role,o){
 if(role!=='leaf'||r<.03)return new T.Mesh(new T.IcosahedronGeometry(r,Math.max(o.detail??1,r>.12?3:2)),kit.mat(role,o));
 const m=kit.mat('leaf',{color:o.color||'#5f8f4a',leafy:1});m.vertexColors=true;m.side=T.DoubleSide;
 return new T.Mesh(foliage(T,r*1.04,{fine:kit.detail??1}),m);
}
const drawn=sc=>!!sc.settings?.tablet&&sc.settings.tablet!=='plan';
/** The resting parts of an object in as few drawing steps as possible. */
export const whole=(sc,T,built)=>sc.settings?.tablet&&!sc.styleB?join(T,built):built;
export const cut=(sc,style)=>!drawn(sc)?style.wallCap:sc.settings.tablet==='night'?'#6e6055':'#c3b9ab';
export const daylight=sc=>sc.settings.tablet==='day'&&sc.quality!=='low'?1.7:1;
/** Skirting board on the room side of a wall. true = the wall needs no drawn edges. */
export function skirting(sc,T,floor,wall,length,height,bottom,thick,out){
 if(!drawn(sc))return false;
 if(bottom>.02||height<.4||length<.06)return true;
 let depth=thick+.024,z=0;
 if(out){const w=wall.rotation.y,side=out[0]*Math.sin(w)+out[1]*Math.cos(w)>0?-1:1;depth=.013;z=side*(thick/2+.0055)}
 const boards=floor.userData.boards||=(()=>{const g=new T.Group();floor.add(g);return g})();
 const m=new T.Mesh(new T.BoxGeometry(length,.075,depth),sc.kit.mat('white'));m.receiveShadow=true;
 m.position.set(wall.position.x+Math.sin(wall.rotation.y)*z,.0375,wall.position.z+Math.cos(wall.rotation.y)*z);m.rotation.y=wall.rotation.y;boards.add(m);
 return true;
}
/** A small lit room as the source of soft reflections on metal, glass, lacquer and polished floors. */
function surroundings(sc,T){
 const evening=sc.settings.tablet==='night',s=new T.Scene();
 const shell=new T.Mesh(new T.BoxGeometry(20,10,20),new T.MeshBasicMaterial({color:evening?'#1d222d':'#b9c6d2',side:T.BackSide}));s.add(shell);
 const card=(color,power,w,h,x,y,z)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 card(evening?'#ffcf96':'#ffffff',evening?3:4,7,4,0,4.8,0);card(evening?'#6f86b5':'#e9f3ff',evening?.8:2.6,5,5,9,1,3);card(evening?'#ffb873':'#fff3e0',evening?1.4:1.8,3,5,-9,0,-4);
 const floor=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshBasicMaterial({color:evening?'#2a2320':'#8d7f70'}));floor.rotation.x=-Math.PI/2;floor.position.y=-4.9;s.add(floor);
 const make=new T.PMREMGenerator(sc.renderer),target=make.fromScene(s,.04);make.dispose();
 s.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
 return target;
}
const head=`
uniform float uLevels[8];
varying vec3 vCaptain;
#ifdef CAPTAIN_MIRROR
uniform sampler2D uMirror;uniform vec2 uMirrorSize;uniform float uMirrorY;uniform float uMirrorOn;uniform float uGloss;
#endif
`;
/** Darkens a surface where it meets the floor. A few operations per pixel, no additional drawing. */
const contact=`
{float hCaptain=100.;for(int i=0;i<8;i++){float d=vCaptain.y-uLevels[i];if(d>-.03&&d<hCaptain)hCaptain=d;}
diffuseColor.rgb*=1.-.34*exp(-max(hCaptain,0.)*9.);}
`;
const mirror=`
#ifdef CAPTAIN_MIRROR
if(uMirrorOn>.5&&abs(vCaptain.y-uMirrorY)<.05){
 vec2 at=gl_FragCoord.xy/uMirrorSize;at.y=1.-at.y;vec2 px=1.6/vec2(textureSize(uMirror,0));vec4 m=texture2D(uMirror,at)*.28;
 m+=(texture2D(uMirror,at+px)+texture2D(uMirror,at-px)+texture2D(uMirror,at+vec2(px.x,-px.y))+texture2D(uMirror,at+vec2(-px.x,px.y)))*.18;
 float look=1.-max(dot(normalize(vViewPosition),normal),0.);
 outgoingLight=mix(outgoingLight,m.rgb,clamp(m.a,0.,1.)*uGloss*(.35+.65*look*look));
}
#endif
`;
function dress(sc,m,{shade=true,shine=0}={}){
 if(m.userData.dressed)return;
 m.userData.dressed=true;
 const look=sc._look;
 if(shine)m.defines={...m.defines,CAPTAIN_MIRROR:''};
 m.onBeforeCompile=s=>{
  s.uniforms.uLevels=look.levels;
  if(shine)Object.assign(s.uniforms,{uMirror:look.mirror,uMirrorSize:look.size,uMirrorY:look.y,uMirrorOn:look.on,uGloss:{value:shine}});
  s.vertexShader='varying vec3 vCaptain;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvCaptain=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=head+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>'+(shade?contact:''));
  if(shine)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',mirror+'\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>'captain'+(shade?1:0)+(shine?1:0);
}
/** Lawn, paving and beds change slowly from place to place, so their picture does not repeat visibly. */
const patchy=`
{vec2 q=vCaptain.xz*.55;vec2 c=floor(q),f=q-c;f=f*f*(3.-2.*f);
vec4 h=fract(sin(vec4(dot(c,vec2(12.99,78.23)),dot(c+vec2(1,0),vec2(12.99,78.23)),dot(c+vec2(0,1),vec2(12.99,78.23)),dot(c+vec2(1,1),vec2(12.99,78.23))))*4375.85);
float n=mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);diffuseColor.rgb*=.86+.26*n;}
`;
function ground(m,green){
 if(m.userData.dressed)return;m.userData.dressed=true;
 if(green){const v={};m.color.getHSL(v);m.color.setHSL(v.h-.012,v.s*.62,v.l*.9)}
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vCaptain;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvCaptain=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec3 vCaptain;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>'+patchy);
 };
 m.customProgramCacheKey=()=>'captain-ground';
}
/** A wall that turns to glass is a copy of its material and keeps the same finish. */
export function copied(sc,from,to){if(from.userData.dressed){to.userData={...to.userData,dressed:false};dress(sc,to)}}
const shiny=kind=>/^tiles|marble|stone|terrazzo|granite/.test(kind||'')?.55:/concrete|screed|resin/.test(kind||'')?.34:/carpet|rug|grass|gravel/.test(kind||'')?0:.24;
export function apply(sc,T){
 const old=sc._look;old?.env?.dispose();for(const l of old?.lamps||[])l.dispose();sc._look=null;
 const mode=sc.settings?.tablet;
 sc.renderer.shadowMap.autoUpdate=true;
 if(!mode){old?.target?.dispose();return}
 const q=sc.quality,plan=mode==='plan';
 const look=sc._look={levels:{value:new Float32Array(8).fill(-999)},mirror:{value:null},size:{value:new T.Vector2(1,1)},y:{value:0},on:{value:0},target:null,floors:[],stale:true,key:'',need:true,wait:false,lamps:[]};
 if(old?.target){if(q==='high'&&!plan&&old.renderer===sc.renderer)look.target=old.target;else old.target.dispose()}
 look.renderer=sc.renderer;
 if(mode==='night'&&sc.bloom){sc.bloom.strength=.3;sc.bloom.radius=.45;sc.bloom.threshold=1.1}
 for(const g of sc.floorGroups.values())g.traverse(o=>{if(o.userData.boards){join(T,{group:o.userData.boards,parts:{}});o.userData.boards=null}});
 if(mode==='day'&&q!=='low'){sc.hemi.intensity=.86;sc.amb.intensity=.18;sc.renderer.toneMappingExposure=1.17}
 const env=q==='low'?null:surroundings(sc,T);look.env=env;
 const floors=new Map([...sc.rooms.values()].map(r=>[r.mesh,r.room]));
 for(const g of sc.gardenGroups)g.traverse(o=>{const m=o.material;if(o.isMesh&&!o.isInstancedMesh&&m?.isMeshStandardMaterial&&m.map&&m.bumpMap&&!m.userData.role){const v={};m.color.getHSL(v);ground(m,v.h>.18&&v.h<.45&&v.s>.2)}});
 let turn=0;
 sc.root.traverse(o=>{
  if(!o.isMesh||!o.material)return;
  const room=floors.get(o);
  if(room){
   if(room.outdoor)return;
   const m=o.material,shine=q==='high'&&!plan?shiny(room.floorMat||'wood'):0;
   dress(sc,m,{shade:false,shine});if(shine)look.floors.push(o);
   if(env){m.envMap=env.texture;m.envMapIntensity=/^tiles/.test(room.floorMat||'')?.3:.16;m.roughness=Math.min(m.roughness,.62)}
   return;
  }
  const list=Array.isArray(o.material)?o.material:[o.material];
  const role=list.find(m=>m.userData.role)?.userData.role;if(!role)return;
  const kind=surfaces[role];
  if(kind&&o.geometry.attributes.uv&&!o.geometry.userData.measured){
   const g=o.geometry;g.computeBoundingBox();const b=g.boundingBox;
   measure(g,[b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z],kind==='wall'?0:(turn=(turn+.618)%1)*5);g.userData.measured=true;
  }
  for(const m of list){
   if(m.userData.finished||!m.isMeshStandardMaterial)continue;m.userData.finished=true;
   const r=m.userData.role;if(!r)continue;
   const calm=softer[m.color.getHexString()];if(calm)m.color.set(calm);
   const face=surfaces[r];
   if(face&&!m.map){
    const base=texture(T,face);
    if(base){m.map=base.clone();m.map.repeat.setScalar(1/tile[face]);m.map.needsUpdate=true;
     if(face!=='wall'&&q!=='low'){m.bumpMap=m.map;m.bumpScale=face==='fabric'?.6:.25}}
   }
   const shine=gloss[r];
   if(shine&&env){m.roughness=shine[0];m.envMap=env.texture;m.envMapIntensity=shine[1];}
   if(r!=='glass'&&r!=='water')dress(sc,m);
  }
 });
 // Copies for walls that turn to glass while the scene is built.
 for(const m of sc.glassMats.values())if(m.userData.role==='wall'&&!m.userData.finished){m.userData.finished=true;const base=texture(T,'wall');if(base&&!m.map){m.map=base.clone();m.map.repeat.setScalar(1/tile.wall);m.map.needsUpdate=true}dress(sc,m)}
 const sun=sc.sun;look.lamps=[...sc.pointLights,...sun?[sun]:[]];
 if(sun&&q!=='low'){
  // The shadow picture covers the house instead of a fixed 50 metres: sharper with fewer pixels.
  const b=new T.Box3();for(const r of sc.rooms.values())if(!r.room.outdoor)b.expandByObject(r.mesh);
  const reach=b.isEmpty()?25:Math.min(25,b.getSize(new T.Vector3()).length()/2+4);
  if(!b.isEmpty())look.center=b.getCenter(new T.Vector3());
  const c=sun.shadow.camera;c.left=c.bottom=-reach;c.right=c.top=reach;c.updateProjectionMatrix();
  const size=q==='high'?2048:1024;sun.castShadow=true;sun.shadow.mapSize.set(size,size);sun.shadow.radius=q==='high'?2.6:1.6;
  sc.renderer.shadowMap.enabled=true;sc.renderer.shadowMap.autoUpdate=false;
 }
 if(q==='high'&&mode==='night')for(const l of sc.pointLights.slice(0,3)){l.castShadow=true;l.shadow.mapSize.set(512,512);l.shadow.camera.near=.32;l.shadow.bias=-.004;l.shadow.normalBias=.03;l.shadow.radius=3}
}
/** The house did change, not only the point of view. */
export const changed=sc=>{if(sc._look)sc._look.stale=true};
/** New states often change nothing that throws a shadow, so they are only compared. */
export const check=sc=>{if(sc._look)sc._look.check=true};
/** Lamps count in steps of four and the number never falls. Otherwise every switched lamp would prepare all surfaces again and the picture would stop for a moment. */
/** Resolution of the picture. Small screens may draw as many points as a wall tablet does at this level, so phones stay sharp. */
export const sharp=(q,box,dpr=window.devicePixelRatio||1)=>{
 if(q==='high')return Math.min(dpr,2);
 const area=(box?.clientWidth||300)*(box?.clientHeight||200),least=q==='low'?1:1.25;
 return Math.min(dpr,2,Math.max(least,Math.sqrt((q==='low'?1e6:1.4e6)/area)));
};
export const smooth=(q,box)=>q!=='low'||(box?.clientWidth||300)*(box?.clientHeight||200)<45e4;
export const keep=(sc,i,on)=>{const k=sc._look;if(!k)return false;const n=Math.max(k.lights||0,Math.ceil(Math.max(on,sc.quality==='low'?0:1)/4)*4);if(n!==k.lights){k.lights=n;k.need=true}return i<k.lights};
const shape=sc=>{
 const n=v=>v.toFixed(2);let k=sc.sun?sc.sun.position.toArray().map(n).join():'';
 for(const l of sc.pointLights)if(l.castShadow)k+='|'+(l.intensity>0?l.position.toArray().map(n).join():'');
 for(const d of sc.dyn)if(d.group&&d.group.visible===false)k+='-'+(d.f?.id||'');
 return k;
};
/** The graphics card translates the surfaces in the background. Until then the last picture stays and everything can be operated. */
function prepare(sc,look){
 look.need=false;
 const r=sc.renderer,target=r.getRenderTarget();let waiting;
 try{r.setRenderTarget(sc.composer&&sc.bloom?.strength>.04?sc.composer.renderTarget1:null);waiting=r.compile(sc.scene,sc.camera)}catch{return}finally{r.setRenderTarget(target)}
 look.wait=true;const end=performance.now()+8000;
 // Materials may disappear meanwhile, for example when the plan is changed. compileAsync of three.js would fail then.
 const poll=()=>{
  for(const m of waiting){const p=r.properties.get(m).currentProgram;if(!p||p.isReady())waiting.delete(m)}
  if(waiting.size&&performance.now()<end&&sc._look===look)return setTimeout(poll,15);
  look.wait=false;sc.dirty=true;
 };
 poll();
}
/** Runs right before each picture. false = the picture is not ready to be drawn. */
export function frame(sc,T){
 const look=sc._look;if(!look)return true;
 if(look.need)prepare(sc,look);if(look.wait)return false;
 let i=0;const v=new T.Vector3();let top=-1e9;
 for(const g of sc.floorGroups.values()){if(i<8){g.getWorldPosition(v);look.levels.value[i++]=v.y}if(g.visible)top=Math.max(top,g.getWorldPosition(v).y)}
 for(const a of sc.anims)if(typeof a==='object'){look.stale=true;break}
 if(look.check){look.check=false;const k=shape(sc);if(k!==look.key){look.key=k;look.stale=true}}
 for(const l of sc.pointLights)if(l.castShadow)l.shadow.autoUpdate=l.intensity>0;
 if(look.stale){sc.renderer.shadowMap.needsUpdate=true;look.stale=false}
 look.on.value=0;
 if(!look.floors.length||sc.camera.position.y<top+.3)return true;
 const r=sc.renderer,size=r.getDrawingBufferSize(new T.Vector2()),w=Math.max(2,size.x>>1),h=Math.max(2,size.y>>1);
 look.target||=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType});
 if(look.target.width!==w||look.target.height!==h)look.target.setSize(w,h);
 // Seen through the floor: the camera below it, upside down. Everything below the floor is cut away.
 const y=top+.012,c=look.camera||=new T.PerspectiveCamera();
 c.matrixAutoUpdate=false;c.matrixWorldAutoUpdate=false;sc.camera.updateMatrixWorld();
 const flip=new T.Matrix4().set(1,0,0,0, 0,-1,0,2*y, 0,0,1,0, 0,0,0,1);
 c.matrixWorld.copy(sc.camera.matrixWorld).premultiply(flip);
 // Mirroring the picture as well keeps the winding of all triangles.
 c.matrixWorld.multiply(new T.Matrix4().makeScale(1,-1,1));c.matrixWorldInverse.copy(c.matrixWorld).invert();
 c.projectionMatrix.copy(sc.camera.projectionMatrix);
 // The near side of the picture is the floor itself (oblique projection). A clipping plane would need its own shaders.
 const plane=new T.Plane(new T.Vector3(0,1,0),-y-.004).applyMatrix4(c.matrixWorldInverse),e=c.projectionMatrix.elements,cut=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
 const q=new T.Vector4((Math.sign(cut.x)+e[8])/e[0],(Math.sign(cut.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
 cut.multiplyScalar(2/cut.dot(q));e[2]=cut.x;e[6]=cut.y;e[10]=cut.z+1;e[14]=cut.w;c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
 const back=sc.scene.background,target=r.getRenderTarget(),alpha=r.getClearAlpha();
 const hidden=[...look.floors,sc.plate].filter(o=>o?.visible);
 try{
  for(const o of hidden)o.visible=false;for(const g of sc.gardenGroups)if(g.visible){g.visible=false;hidden.push(g)}
  sc.scene.background=null;r.setClearAlpha(0);
  r.setRenderTarget(look.target);r.clear();r.render(sc.scene,c);
 }finally{
  r.setRenderTarget(target);r.setClearAlpha(alpha);sc.scene.background=back;for(const o of hidden)o.visible=true;
 }
 look.mirror.value=look.target.texture;look.y.value=y;look.on.value=1;
 // The main picture is drawn at full size, or by the composer at the same size.
 look.size.value.copy(size);
 return true;
}
