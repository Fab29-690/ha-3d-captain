// Storeys of the tablet views: which ones are shown, where they stand, the fixed 2D plan and the switch.
import React,{useEffect,useState} from 'react';
const AXES={plan:[0,1,.001],day:[.34,1,.65],night:[-.43,1,.73]},KEY='fab3d:floors',GAP=1.4;
const byLevel=plan=>[...plan?.floors||[]].sort((a,b)=>(a.level||0)-(b.level||0));
const used=(plan,f)=>['rooms','furniture','devices','openings'].some(k=>(plan[k]||[]).some(x=>x.floorId===f.id));
/** Storeys that hold something, lowest first. An empty plan keeps all of its storeys. */
export function floors(plan){const all=byLevel(plan),full=all.filter(f=>used(plan,f));return full.length?full:all}
/** The garden belongs to the storey at ground level, not to a basement. */
export function ground(list){return list.find(f=>(f.elevation||0)>=-.5&&(f.elevation||0)<1)||list[0]}
export function shown(plan,view={}){
 const all=floors(plan);
 if(view.mode==='floor'&&all.some(f=>f.id===view.floorId))return all.filter(f=>f.id===view.floorId);
 const pick=all.filter(f=>(view.floors||[]).includes(f.id)),list=pick.length?pick:all;
 return view.mode==='room'&&view.floorId?all.filter(f=>list.includes(f)||f.id===view.floorId):list;
}
const basis=mode=>{
 const [x,y,z]=AXES[mode],n=Math.hypot(x,z),len=Math.hypot(x,y,z);
 return {dir:[x/len,y/len,z/len],right:[z/n,-x/n],front:[x/n,z/n],tilt:y/len};
};
function outline(plan,floor){
 const pts=(plan.rooms||[]).filter(r=>r.floorId===floor.id).flatMap(r=>r.points||[]);
 if(floor===ground(byLevel(plan)))pts.push(...(plan.garden||[]).flatMap(g=>g.points||[]));
 if(!pts.length)for(const f of (plan.furniture||[]).filter(x=>x.floorId===floor.id))pts.push([f.x-.5,f.y-.5],[f.x+.5,f.y+.5]);
 return pts.length?pts:[[0,0],[4,4]];
}
/** Places storeys side by side as seen from the camera. The number of columns follows the shape of the screen. */
export function layout(plan,list,mode,aspect){
 const place=new Map(list.map(f=>[f.id,[0,0]]));
 if(list.length<2)return place;
 const {right,front,tilt}=basis(mode),dot=(p,a)=>p[0]*a[0]+p[1]*a[1];
 const box=list.map(f=>{const p=outline(plan,f),a=p.map(q=>dot(q,right)),b=p.map(q=>dot(q,front));return {id:f.id,x0:Math.min(...a),x1:Math.max(...a),y0:Math.min(...b),y1:Math.max(...b)}});
 let best;
 for(let cols=list.length;cols;cols--){
  const rows=[];for(let i=0;i<box.length;i+=cols)rows.push(box.slice(i,i+cols));
  const size=rows.map(r=>({w:r.reduce((s,b)=>s+b.x1-b.x0+GAP,-GAP),y0:Math.min(...r.map(b=>b.y0)),y1:Math.max(...r.map(b=>b.y1))}));
  const w=Math.max(...size.map(s=>s.w)),h=size.reduce((s,r)=>s+r.y1-r.y0+GAP*1.4,-GAP*1.4),scale=Math.min(aspect/w,1/(h*tilt+1.4));
  if(!best||scale>best.scale*1.02)best={rows,size,w,scale};
 }
 // The lowest storey stands left and in front.
 let y=0;
 best.rows.forEach((row,i)=>{
  const s=best.size[i];let x=(best.w-s.w)/2;
  y-=s.y1-s.y0;
  for(const b of row){const u=x-b.x0,v=y-s.y0;place.set(b.id,[right[0]*u+front[0]*v,right[1]*u+front[1]*v]);x+=b.x1-b.x0+GAP}
  y-=GAP*1.4;
 });
 return place;
}
/** Captions under the storeys. */
export function captions(scene,T){
 const mode=scene.settings?.tablet,plan=scene.activePlan;
 scene.floorNames=[];
 if(!mode||!plan||scene.view.site||floors(plan).length<2)return;
 const {right,front}=basis(mode);
 for(const f of floors(plan)){
  const group=scene.floorGroups.get(plan.id+':'+f.id);if(!group)continue;
  const p=outline(plan,f),a=p.map(q=>q[0]*right[0]+q[1]*right[1]),b=p.map(q=>q[0]*front[0]+q[1]*front[1]);
  const u=(Math.min(...a)+Math.max(...a))/2,v=Math.max(...b)+.75;
  const label=scene._label('np-floorname',new T.Vector3(right[0]*u+front[0]*v,0,right[1]*u+front[1]*v),group);
  label.el.textContent=f.name;scene.floorNames.push(label);
 }
}
/** Shows and places the storeys. Returns false outside the tablet views, which keep their own rules. */
export function arrange(scene){
 const mode=scene.settings?.tablet,plan=scene.activePlan,fixed=mode==='plan';
 if(scene.controls){
  Object.assign(scene.controls,{enableRotate:!fixed,enablePan:!fixed,enableZoom:!fixed,maxDistance:fixed?4000:160});
  const cam=scene.camera,fov=fixed?10:45;
  if(!scene.look&&cam.fov!==fov)Object.assign(cam,{fov,near:fixed?1:.05,far:fixed?5000:600}),cam.updateProjectionMatrix();
 }
 if(!mode||!plan||scene.view.site)return false;
 if(fixed&&scene.scene)scene.scene.fog=null;
 const list=shown(plan,scene.view),many=list.length>1,place=layout(plan,list,mode,scene.camera.aspect||1);
 let moved=false;
 for(const [key,g] of scene.floorGroups||[]){
  const [planId,id]=key.split(':'),at=place.get(id),floor=plan.floors.find(f=>f.id===id);
  if(planId!==plan.id)continue;
  g.visible=!!at;
  if(!at)continue;
  const y=many?0:floor.elevation||0;
  if(Math.abs(g.position.x-at[0])+Math.abs(g.position.z-at[1])+Math.abs(g.position.y-y)>1e-4){g.position.set(at[0],y,at[1]);moved=true}
 }
 for(const l of scene.floorNames||[])l.hidden=!many;
 if(scene.container?.dataset)scene.container.dataset.storeys=list.length;
 if(scene.plate){
  scene.plate.visible=!many;scene.plate.position.y=(many?0:list[0]?.elevation||0)-.02;
  Object.assign(scene.plate.material,{opacity:1,depthWrite:true});
 }
 if(moved)scene.root.updateMatrixWorld(true);
 scene.dirty=true;
 return moved||true;
}
export function offset(scene,planId,floor){
 const g=scene.settings?.tablet&&scene.floorGroups?.get(planId+':'+floor.id);
 return g?[g.position.x,g.position.y,g.position.z]:[0,floor.elevation||0,0];
}
/** Exact fit of everything shown into the free part of the picture. */
function fit(scene,T,pts,mode){
 const {dir}=basis(mode),d=new T.Vector3(...dir),box=new T.Box3().setFromPoints(pts),target=box.getCenter(new T.Vector3());
 const cam=scene.camera.clone(),W=scene.container.clientWidth||300,H=scene.container.clientHeight||200;
 const full=H>(scene.container.parentElement?.clientHeight||H)-8,top=full?96:12,bottom=full?mode==='night'?26:104:14,side=Math.min(26,W*.03);
 // The switch at the right edge stays free.
 const app=scene.container.closest?.('.np-app.tc'),right=app&&floors(scene.activePlan).length>1?app.clientWidth<=780?86:app.clientHeight<=500?150:Math.max(118,app.clientWidth*.02+100):side;
 const sx0=side/W*2-1,sx1=1-right/W*2,sy0=bottom/H*2-1,sy1=1-top/H*2,tan=Math.tan(cam.fov*Math.PI/360);
 let dist=box.getSize(new T.Vector3()).length()/tan;
 for(let i=0;i<14;i++){
  cam.position.copy(target).addScaledVector(d,dist);cam.lookAt(target);cam.updateMatrixWorld(true);
  let x0=9,x1=-9,y0=9,y1=-9;
  for(const p of pts){const q=p.clone().project(cam);x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y)}
  const k=Math.max((x1-x0)/(sx1-sx0),(y1-y0)/(sy1-sy0));
  const right=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,1);
  target.addScaledVector(right,((x0+x1)/2-(sx0+sx1)/2*k)*dist*tan*cam.aspect).addScaledVector(up,((y0+y1)/2-(sy0+sy1)/2*k)*dist*tan);
  dist*=k;
 }
 return {pos:target.clone().addScaledVector(d,dist),target};
}
/** Frames the storeys. True when done here. The 2D plan always shows the same picture and never flies. */
export function frame(scene,T,instant){
 const mode=scene.settings?.tablet,view=scene.view,plan=scene.activePlan;
 if(!mode||view.site||!plan.rooms?.length)return false;
 const before=[...scene.floorGroups.values()].map(g=>g.position.toArray().join()).join('|');
 arrange(scene);
 if(before!==[...scene.floorGroups.values()].map(g=>g.position.toArray().join()).join('|'))scene.updateStates();
 const list=shown(plan,view),all=floors(plan);
 if(mode!=='plan'&&(view.mode!=='house'||all.length<2))return false;
 const pts=[],many=list.length>1;
 for(const f of list){
  const [x,y,z]=offset(scene,plan.id,f),p=outline(plan,f);
  for(const [a,b] of p)pts.push(new T.Vector3(a+x,y,b+z),...(mode==='plan'?[]:[new T.Vector3(a+x,y+1.1,b+z)]));
 }
 if(many)for(const l of scene.floorNames||[])if(l.anchor.parent.visible)pts.push(l.anchor.getWorldPosition(new T.Vector3()));
 scene._framed=scene._autoFramed=true;scene._lastMode=view.mode;
 const {pos,target}=fit(scene,T,pts,mode);
 if(mode==='plan'){
  scene._cancelFly();
  if(scene.look){Object.assign(scene.look,{pos:pos.clone(),target:target.clone()});return true}
  scene.camera.position.copy(pos);scene.controls.target.copy(target);scene.controls.update();scene.dirty=true;
 }else scene.flyTo(pos,target,instant);
 return true;
}

const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{return {}}};
/** Chooses storeys on this device. An empty list means all of them. */
export function pick(plan,ids,show){
 const all=floors(plan).map(f=>f.id),list=all.filter(id=>ids.includes(id)),value=list.length===all.length?[]:list;
 try{localStorage.setItem(KEY,JSON.stringify({...read(),[plan.id]:value}))}catch{}
 show({mode:'house',floorId:null,roomId:null,site:false,floors:value});
}
const short=name=>name.replace(/\bKellergeschoss\b|\bKeller\b/i,'KG').replace(/(\S)\S*geschoss\b/i,(_,c)=>c.toUpperCase()+'G');
export function Switch({plan,view,show,en}){
 const list=floors(plan),now=shown(plan,view).map(f=>f.id),[several,set]=useState(()=>now.length>1&&now.length<list.length);
 useEffect(()=>{const saved=read()[plan.id];if(Array.isArray(saved)&&saved.length)show({floors:saved});else show({floors:[]})},[plan.id]);
 if(list.length<2)return null;
 const every=now.length===list.length;
 const tap=id=>{
  if(!several||every&&list.length>2)return pick(plan,[id],show);
  const next=now.includes(id)?now.filter(x=>x!==id):[...now,id];
  if(next.length)pick(plan,next,show);
 };
 return <div className="tf" role="group" aria-label={en?'Storeys':'Stockwerke'}>
  <button aria-pressed={every} onClick={()=>pick(plan,[],show)}>{en?'All':'Alle'}</button>
  {[...list].reverse().map(f=><button key={f.id} title={f.name} aria-label={f.name} aria-pressed={!every&&now.includes(f.id)} data-shown={now.includes(f.id)||undefined} onClick={()=>tap(f.id)}>{short(f.name)}</button>)}
  {list.length>2&&<button className="tf-more" aria-pressed={several} title={en?'Choose several storeys':'Mehrere Stockwerke wählen'} onClick={()=>set(!several)}>{en?'Several':'Mehrere'}</button>}
 </div>;
}
/** Rooms of the shown storeys, grouped for the list beside the plan. */
export function groups(plan,view,rooms){
 const list=shown(plan,view),many=floors(plan).length>1;
 return list.map(f=>({id:f.id,name:many?f.name:'',rooms:rooms.filter(r=>r.floorId===f.id)})).filter(g=>g.rooms.length);
}
export const visible=(plan,view,rooms)=>groups(plan,view,rooms).flatMap(g=>g.rooms);
export const tag=(plan,room)=>floors(plan).length>1?plan.floors.find(f=>f.id===room.floorId)?.name:'';
