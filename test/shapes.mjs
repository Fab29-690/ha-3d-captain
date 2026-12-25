/** Every naturally shaped piece of furniture against its plain model: size, moving parts, own colours, few drawing steps. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {size,view} from './floors.mjs';
export async function shapes(p,panel){
 const source=readFileSync(new URL('../src/Real.js',import.meta.url),'utf8').split('export const real=')[1];
 const kinds=[...new Set([...source.matchAll(/^ ([a-z_]+):/gm),...source.matchAll(/[,\s]([a-z_]+):bed\b/g),...source.matchAll(/^ ?([a-z_]+):[a-z]+,/gm)].map(m=>m[1]))];
 assert.ok(kinds.length>45,'furniture found: '+kinds.length);
 await size(p,1280,800);await view(p,panel,'day');
 const c=panel.locator('.np-view3d').first();
 const result=await c.evaluate(async(e,kinds)=>{
  const s=e.__scene,store=window.__store,plan=store.doc.plans[0],push=()=>{store.rev++;store.subs.forEach(f=>f({event:'updated',rev:store.rev}))};
  const std={wardrobe:[1.8,.6,2.1],bed_double:[1.8,2.1,.5],bed_queen:[1.4,2.1,.95],box_spring_bed:[1.8,2.1,1.15],bed_single:[.95,2.05,.5],tree:[1.6,1.6,2.4],conifer:[2,2,5],stairs:[.95,2.4,2.4],curtain:[1.6,.12,2.2],rug:[2,1.4,.02],mirror:[.6,.03,1.5],wall_art:[.9,.04,.7],radiator:[1,.12,.6],towel_radiator:[.5,.1,1.5],tv:[1.2,.08,.7],fridge:[.65,.65,1.9],pantry:[.6,.6,2],shelf:[1.2,.35,1.9],bookcase:[1.4,.35,2.1],shower:[.9,.9,2.1],bunk_bed:[.95,2.05,1.7],kitchen_l:[2.6,2,.9]};
  plan.openings=[];plan.walls=[];plan.devices=[];plan.furniture=kinds.map((kind,i)=>{const [w,d,h]=std[kind]||[1.2,.7,.85];return {id:'n'+i,floorId:'f1',kind,x:(i%8)*4,y:(i/8|0)*4,rot:0,w,d,h,entity:'',woodColor:'#123456',fabricColor:'#654321'}});push();
  await new Promise(r=>setTimeout(r,800));s.setQuality('high');
  const read=()=>Object.fromEntries(s.dyn.filter(o=>o.kind==='furniture').map(o=>{
   const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];let bad=0,meshes=0;o.group.updateMatrixWorld(true);const back=o.group.matrixWorld.clone().invert(),v=o.group.position.clone();
   o.group.traverse(m=>{if(!m.isMesh)return;meshes++;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).applyMatrix4(back);[v.x,v.y,v.z].forEach((n,k)=>{if(!Number.isFinite(n))bad++;lo[k]=Math.min(lo[k],n);hi[k]=Math.max(hi[k],n)})}});
   const colors=new Set;o.group.traverse(m=>m.isMesh&&colors.add(m.material.color?.getHexString()));
   return [o.f.kind,{lo,hi,bad,meshes,parts:Object.keys(o.parts).sort(),w:o.f.w,d:o.f.d,h:o.f.h,colors:[...colors]}]}));
  const fine=read(),tablet=s.settings.tablet;s.settings={...s.settings,tablet:undefined};s.rebuild();const plain=read();s.settings={...s.settings,tablet};s.rebuild();return {fine,plain};
 },kinds);
 const wrong=[];
 for(const k of kinds){const f=result.fine[k],q=result.plain[k];if(!f||!q){wrong.push(k+' missing');continue}
  if(f.bad)wrong.push(k+' broken points');
  const plant=/plant|palm|tree|bush|conifer|round_dining|bathtub|piano|counter|kitchen/.test(k),slack=plant?.45:.16;
  [0,1,2].forEach(i=>{if(f.lo[i]<Math.min(q.lo[i],i===1?0:-(i?f.d:f.w)/2)-slack||f.hi[i]>Math.max(q.hi[i],i===1?f.h:(i?f.d:f.w)/2)+slack)wrong.push(`${k} ${'xyz'[i]} ${f.lo[i].toFixed(2)}..${f.hi[i].toFixed(2)} plain ${q.lo[i].toFixed(2)}..${q.hi[i].toFixed(2)}`)});
  const lost=q.parts.filter(n=>!f.parts.includes(n));if(lost.length)wrong.push(k+' lost parts '+lost);
  if(f.meshes>26)wrong.push(k+' '+f.meshes+' meshes');
  for(const c of ['123456','654321'])if(q.colors.includes(c)&&!f.colors.includes(c))wrong.push(k+' lost colour '+c);
 }
 console.log('Shapes: '+kinds.length+' pieces');assert.deepEqual(wrong,[]);
}
