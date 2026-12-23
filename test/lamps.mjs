// Lamps: BOARD=lamps. The new lamps follow the linked light: on, off, colour. Ceiling lamps hang under the ceiling.
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
import {defs} from '../src/Furniture.js';
export async function lamps(p,panel){
 const put=[['ceiling_lamp',1.2,1.2],['pendant_trio',3.4,2],['led_cove',7,2,{w:3,d:3}],['lit_wardrobe',1.2,4.45],['lit_headboard',2.6,7.8,{rot:Math.PI}],['tripod_lamp',3.5,7],['lit_mirror',5.5,4.1],['light_column',8.4,7.4],['garden_spot',-1,2],['path_lights',2,9.5],['festoon_lights',6.5,9.8],['globe_table_lamp',.5,3.4]];
 const furniture=put.map(([kind,x,y,more],i)=>({id:'lamp'+i,floorId:'f1',kind,x,y,rot:0,w:defs[kind].w,d:defs[kind].d,h:defs[kind].h,...more,entity:'light.lamp_'+i}));
 const set=(state,attributes)=>p.evaluate(([n,state,attributes])=>{for(let i=0;i<n;i++)window.__fixtures['light.lamp_'+i]={entity_id:'light.lamp_'+i,state,attributes:{friendly_name:'Lampe '+i,...attributes}};window.__push()},[put.length,state,attributes]);
 await set('off',{});
 await p.evaluate(f=>{const s=window.__store;s.doc.plans[0].furniture=f;s.doc.plans[0].garden=[{id:'g1',kind:'lawn',floorId:'f1',points:[[-2,-3],[11,-3],[11,11],[-2,11]]}];s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}))},furniture);
 await size(p,1280,800);await p.waitForTimeout(800);
 const canvas=panel.locator('.np-view3d canvas').first();
 const mean=async name=>{const png=(await canvas.screenshot({path:`test/lamps-${name}.png`})).toString('base64');return p.evaluate(async b=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(0,0,c.width,c.height).data,s=[0,0,0];for(let k=0;k<d.length;k+=4)for(let j=0;j<3;j++)s[j]+=d[k+j];return s.map(x=>x/(d.length/4))},png)};
 for(const v of ['night','day','plan']){
  await view(p,panel,v);await set('off',{});await p.waitForTimeout(900);const off=await mean(v+'-off');
  await set('on',{brightness:255});await p.waitForTimeout(900);const on=await mean(v+'-on');
  await set('on',{brightness:255,rgb_color:[60,90,255]});await p.waitForTimeout(900);const blue=await mean(v+'-blue');
  console.log(v,off.map(Math.round),on.map(Math.round),blue.map(Math.round));
  const sum=a=>a[0]+a[1]+a[2];
  assert.ok(sum(on)>sum(off)+(v==='night'?6:.5),v+' gets brighter');assert.ok(blue[2]-blue[0]>on[2]-on[0]+(v==='night'?2:.3),v+' follows the colour');
 }
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'no device was switched');
 console.log('Lamps checked');
}
