// 3D quality: BOARD=look. Every level and view, with pictures (LOOK=prefix) and drawing times. GPU=1 uses the graphics card.
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
import {defs} from '../src/Furniture.js';
export const rooms=[['sofa_l',1.6,2.9,{w:2.6,d:1.8,h:.85,rot:Math.PI}],['coffee_table',1.5,1.7,{w:1.1,d:.6,h:.42}],['rug',1.6,1.9,{w:2.4,d:1.7,h:.02}],['tv_board',1.6,.35,{w:1.8,d:.4,h:.45}],['tv',1.6,.3,{w:1.3,d:.08,h:.75,elev:.6}],['shelf',4.7,2.6,{w:1.2,d:.32,h:1.9,rot:-Math.PI/2}],['armchair',3.9,1.2,{w:.85,d:.85,h:.85,rot:-1.1}],
 ['dining_table',7,2.4,{w:1.6,d:.9,h:.75}],['counter',7.4,.33,{w:2.4,d:.6,h:.9}],['kitchen_sink',5.6,.33,{w:.8,d:.6,h:.9}],['bed_double',2,6.8,{w:1.8,d:2.1,h:.5,rot:Math.PI}],['wardrobe',.35,5.2,{w:1.8,d:.6,h:2.1,rot:-Math.PI/2}],['nightstand',3.3,7.7,{w:.45,d:.4,h:.5}],['bathtub',6.2,7.3,{w:.75,d:1.6,h:.55}],['toilet',4.4,6,{w:.4,d:.65,h:.8,rot:-Math.PI/2}],['sideboard',7.3,5.5,{w:1.4,d:.4,h:.8,rot:-Math.PI/2}]];
const lampsAt=[['tripod_lamp',4.4,.5],['pendant_trio',7,2.4],['tripod_lamp',.5,3.5],['ceiling_lamp',2,5.6],['globe_table_lamp',3.3,7.7,{elev:.5}],['lit_mirror',5.5,4.1]];
export async function look(p,panel){
 const out=process.env.LOOK||'look',furniture=[...rooms,...lampsAt.map(([k,x,y,m])=>[k,x,y,{w:defs[k].w,d:defs[k].d,h:defs[k].h,entity:'light.look',...m}])].map(([kind,x,y,m],i)=>({id:'k'+i,floorId:'f1',kind,x,y,rot:0,entity:'',...m}));
 await p.evaluate(f=>{window.__fixtures['light.look']={entity_id:'light.look',state:'on',attributes:{brightness:200,friendly_name:'Licht'}};
  for(const id in window.__fixtures)if(id==='sun.sun')window.__fixtures[id].attributes={...window.__fixtures[id].attributes,azimuth:215,elevation:38};window.__push();
  const s=window.__store,plan=s.doc.plans[0];plan.furniture=f;plan.garden=[{id:'g1',kind:'lawn',floorId:'f1',points:[[-2,-3],[11,-3],[11,11],[-2,11]]}];
  Object.assign(plan.rooms[1],{floorMat:'tiles60'});Object.assign(plan.rooms[3],{floorMat:'tiles'});Object.assign(plan.rooms[2],{floorMat:'oak'});s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}))},furniture);
 await size(p,1280,800);p.setDefaultTimeout(20000);
 p.on("console",m=>{if(m.type()==="error"||m.type()==="warning")console.log(m.text().slice(0,900))});
 const canvas=panel.locator('.np-view3d').first(),result={};
 // The surfaces are prepared in the background, so wait for the first new picture.
 const drawn=()=>p.waitForFunction(()=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene;return !s._look||!s._look.need&&!s._look.wait},null,{timeout:20000});
 if(process.env.SWITCH){
  // Time until the first picture, including the preparation of all shaders.
  const lamps=on=>p.evaluate(on=>{window.__fixtures['light.look']={entity_id:'light.look',attributes:{},...window.__fixtures['light.look'],state:on?'on':'off'};window.__push()},on);
  const longest=async f=>{await p.evaluate(()=>{window.__gap=0;let last=performance.now();const run=t=>{window.__gap=Math.max(window.__gap,t-last);last=t;window.__gapId=requestAnimationFrame(run)};requestAnimationFrame(run)});await f();await p.waitForTimeout(2500);return Math.round(await p.evaluate(()=>{cancelAnimationFrame(window.__gapId);return window.__gap}))};
  p.setDefaultTimeout(60000);const table={};
  // The very first change into another view, before any shader exists. FIRST=high
  if(process.env.FIRST){
   const q=process.env.FIRST,first={};await longest(()=>canvas.evaluate((e,q)=>e.__scene.setQuality(q),q));
   for(const v of ['night','plan','day','night']){const n=v+(first[v]?' again':''),a=Date.now();first[n]=await longest(async()=>{await view(p,panel,v);await p.waitForFunction(()=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene;return !s._look||!s._look.need&&!s._look.wait});first[n+' ready']=Date.now()-a})}
   console.log(q,'longest pause while changing the view',JSON.stringify(first));return;
  }
  for(const v of ['day','night'])for(const q of ['low','medium','high']){
   await view(p,panel,v);const row=table[v+' '+q]={};
   row.set=await longest(async()=>{await canvas.evaluate((e,q)=>e.__scene.setQuality(q),q);await drawn()});
   assert.ok(await canvas.evaluate(e=>e.__scene.quality==='low'||e.__scene.pointLights.some(l=>l.intensity>0)),'lamps are lit right after the change of the level');
   row.off=await longest(()=>lamps(false));row.on=await longest(()=>lamps(true));row.offAgain=await longest(()=>lamps(false));row.onAgain=await longest(()=>lamps(true));
  }
  console.log('longest pause in ms');console.table(table);
  return;
 }
 for(const q of (process.env.ONLYQ||'low,medium,high').split(','))for(const v of (process.env.ONLYV||'day,night,plan').split(',')){
  await view(p,panel,v);await canvas.evaluate((e,q)=>{e.__scene.setQuality(q);e.__scene.updateStates()},q);await drawn();await p.waitForTimeout(900);
  await p.screenshot({path:`test/${out}-${v}-${q}.png`});
  if(v!=='plan'){await canvas.evaluate(e=>{const s=e.__scene;s._home=[s.camera.position.clone(),s.controls.target.clone()];s._cancelFly();s.camera.position.set(7.4,5.2,8.2);s.controls.target.set(2.6,.4,2.2);s.controls.update();s.dirty=true});
   await p.waitForTimeout(700);await p.screenshot({path:`test/${out}-${v}-${q}-near.png`})}
  result[v+" "+q]=await canvas.evaluate(e=>{
   const s=e.__scene,r=s.renderer,gl=r.getContext(),px=new Uint8Array(4),times=[];let t=performance.now()+1e5;const info=r.info;info.autoReset=false;let calls=0,tri=0;
   for(let i=0;i<50;i++){s.camera.position.x+=i%2?.02:-.02;s.dirty=true;info.reset();const a=performance.now();s._loop(t+=40);cancelAnimationFrame(s._raf);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(i>9)times.push(performance.now()-a);calls=info.render.calls;tri=info.render.triangles}
   info.autoReset=true;s._last=performance.now();s._raf=requestAnimationFrame(s._loop);times.sort((a,b)=>a-b);
   return {ms:+times[20].toFixed(2),calls,tri,textures:info.memory.textures,programs:info.programs.length,shadow:s.sun.castShadow,quality:s.quality};
  });
  if(v!=='plan')await canvas.evaluate(e=>{const s=e.__scene;s.camera.position.copy(s._home[0]);s.controls.target.copy(s._home[1]);s.dirty=true});
 }
 console.table(result);
 // Rebuilding the house again and again must not collect textures or geometries.
 const held=await canvas.evaluate(async e=>{const s=e.__scene,a=[];for(let i=0;i<8;i++){s.rebuild();s.updateStates();for(let k=0;k<200&&(s.dirty||s._look.need||s._look.wait);k++)await new Promise(r=>setTimeout(r,30));a.push([s.renderer.info.memory.textures,s.renderer.info.memory.geometries,s.renderer.info.programs.length])}return a});
 console.log('held',JSON.stringify(held));assert.ok(held[7][0]<=held[2][0]&&held[7][1]<=held[2][1]&&held[7][2]<=held[2][2],'nothing piles up');
 if(!process.env.ONLYQ&&!process.env.ONLYV)for(const q of ['low','medium','high'])assert.equal(result['day '+q].quality,q);
 return result;
}
