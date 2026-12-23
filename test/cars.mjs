// Cars, garages and carports: BOARD=cars
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
import {defs,isCar} from '../src/Furniture.js';
export async function cars(p,panel){
 p.setDefaultTimeout(20000);
 const item=([kind,x,y,m],i)=>({id:'c'+i,floorId:'f1',kind,x,y,rot:0,w:defs[kind].w,d:defs[kind].d,h:defs[kind].h,...m});
 const scene=f=>p.evaluate(f=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene;return eval('('+f+')')(s)},String(f));
 const look=async(pos,target,name)=>{await p.evaluate(([a,b])=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene;s._cancelFly();s.controls.minDistance=.5;s.camera.position.set(...a);s.controls.target.set(...b);s.controls.update();s.dirty=true},[pos,target]);await p.waitForTimeout(700);await p.screenshot({path:`test/cars-${name}.png`})};
 const place=async(put,lawn)=>{const furniture=put.map(item);await p.evaluate(([furniture,lawn])=>{const s=window.__store,plan=s.doc.plans[0];plan.furniture=furniture;plan.garden=[{id:'g1',kind:'lawn',floorId:'f1',points:lawn}];s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}));window.__push();window.__log.length=0},[furniture,lawn]);await p.waitForTimeout(1500);return furniture};
 await p.evaluate(()=>{window.__set=(id,state,attributes={})=>{window.__fixtures[id]={entity_id:id,state,attributes:{friendly_name:id.split('.')[1],...attributes},last_changed:new Date().toISOString()};window.__hass.entities[id]={entity_id:id}};
  window.__set('cover.garage_a','closed',{device_class:'garage'});window.__set('cover.garage_b','open',{device_class:'garage',current_position:100});window.__set('device_tracker.car','home');window.__set('sensor.car_soc','72',{unit_of_measurement:'%'});window.__set('binary_sensor.gate','off',{device_class:'garage_door'})});
 await size(p,1280,800);
 const kinds=Object.keys(defs).filter(isCar);assert.ok(kinds.length>=10);
 // all cars in two rows, seen closely
 if(process.env.CLOSE!=='0'){
  await place(kinds.map((k,i)=>[k,14+(i%6)*2.9,2+Math.floor(i/6)*7]),[[-2,-3],[32,-3],[32,14],[-2,14]]);await view(p,panel,'day');await p.waitForTimeout(1500);
  const off=await scene(s=>{const r=s.dyn.find(r=>r.f?.kind==='car'),v=r.group.getWorldPosition(r.group.position.clone());return [v.x-r.f.x,v.z-r.f.y]});
  for(let row=0;row<2;row++)for(let half=0;half<2;half++){const x=14+2.9+half*8.7+off[0],z=2+row*7+off[1];await look([x-2.6,2.6,z+(row?8.6:6.4)],[x,.6,z],`close-${row}${half}`);if(!half)await look([x+4,3.4,z-8],[x,.6,z],`back-${row}`)}
 }
 // garages with cars
 const put=[['garage_two_doors',14.6,3,{entity:'cover.garage_a',entity2:'cover.garage_b',gateColor:'#6b7278'}],['suv',13.1,2.8,{color:'#2b5a94'}],['electric_car',16.1,2.8,{entity:'device_tracker.car',car:{soc:'sensor.car_soc'}}],['carport_wood',21,3,{roof:'glass'}],['sports_car',21,3,{}],['garage',25.6,3,{gateOpen:true,roof:'gable'}],['classic_car',25.6,3.2,{}],['parking_space',14.6,10,{}],['delivery_van',14.6,10,{w:2.02}],['tyre_rack',11.7,.6,{}]];
 const furniture=await place(put,[[-2,-3],[29,-3],[29,14],[-2,14]]);
 for(const v of ['day','night','plan']){await view(p,panel,v);await p.waitForTimeout(1500);await p.screenshot({path:`test/cars-${v}.png`})}
 await view(p,panel,'day');await p.waitForTimeout(1200);
 const gates=()=>scene(s=>s.dyn.filter(r=>r.parts?.gates).map(r=>r.parts.gates.map(g=>+g.g.scale.y.toFixed(2))));
 const moving=()=>scene(s=>[...s.anims].filter(o=>o.parts?.gates).length);
 assert.deepEqual(await gates(),[[1,.03],[.03]]);
 const off=await scene(s=>{const r=s.dyn.find(r=>r.f?.kind==='suv'),v=r.group.getWorldPosition(r.group.position.clone());return [v.x-r.f.x,v.z-r.f.y]});
 await look([14.6+off[0]-6,8,3+off[1]+12],[15.5+off[0],.6,3+off[1]],'garage');await look([23+off[0]-3,5,3+off[1]+12],[23.4+off[0],1,3+off[1]],'roofs');
 const push=f=>p.evaluate(f).then(()=>p.evaluate(()=>window.__push()));
 await push(()=>window.__set('cover.garage_a','open',{device_class:'garage'}));await p.waitForTimeout(500);const half=(await gates())[0][0];assert.ok(half<1&&half>.03,'the door moves slowly '+half);
 await p.waitForTimeout(3500);assert.equal((await gates())[0][0],.03);assert.equal(await moving(),0,'no endless drawing');
 await push(()=>window.__set('cover.garage_a','unavailable'));await p.waitForTimeout(500);assert.equal((await gates())[0][0],.03,'keeps its last position');
 await push(()=>window.__set('cover.garage_b','open',{device_class:'garage',current_position:50}));await p.waitForTimeout(2500);assert.equal((await gates())[0][1],.5);
 // the car is there only while it is at home
 const there=()=>scene(s=>s.dyn.find(r=>r.f?.kind==='electric_car').group.visible);
 assert.equal(await there(),true);await push(()=>window.__set('device_tracker.car','not_home'));await p.waitForTimeout(400);assert.equal(await there(),false);await push(()=>window.__set('device_tracker.car','home'));
 // a tap on the garage opens a window with buttons and never moves the door itself
 const pop=async id=>p.evaluate(id=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene,r=s.dyn.find(r=>r.f?.id===id),plan=window.__store.doc.plans[0];s.h.onPick({type:'furniture',planId:plan.id,id,entity:r.f.entity},{x:400,y:300})},id);
 await push(()=>window.__set('cover.garage_a','closed',{device_class:'garage'}));
 await pop('c0');await p.waitForTimeout(600);await p.screenshot({path:'test/cars-popup.png'});
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'a tap does not move the door');
 await p.keyboard.press('Escape');
 // editor: a car in a garage can be picked, the form offers what fits
 await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:'Editor'}).click();await panel.locator('.np-epreview canvas.np-canvas').waitFor();await p.waitForTimeout(1500);
 const select=async(kind,name,at=.5)=>{const b=await panel.locator(`.np-svg g.np-f[data-kind="${kind}"] rect`).first().evaluate(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]});await p.mouse.click(b[0]+b[2]/2,b[1]+b[3]*at);await panel.locator('.np-form h4',{hasText:name}).waitFor({timeout:6000})};
 const form=panel.locator('.np-form').last(),plan=()=>p.evaluate(()=>window.__store.doc.plans[0].furniture);
 await select('suv','SUV');await p.waitForTimeout(500);await p.screenshot({path:'test/cars-edit-car.png'});let t=await form.innerText();
 assert.match(t,/Lackfarbe[\s\S]*Auto Pro[\s\S]*Ladestand/i);assert.doesNotMatch(t,/Farbe \/ Stoff|Holz \(auch/);
 await form.getByRole('button',{name:'Rot'}).click();
 await select('garage_two_doors','Doppelgarage, zwei Tore',.02);await p.waitForTimeout(500);await p.screenshot({path:'test/cars-edit-garage.png'});t=await form.innerText();
 assert.match(t,/Linkes Tor[\s\S]*Rechtes Tor[\s\S]*Dach/);assert.doesNotMatch(t,/Farbe \/ Stoff|Live-Entität/);
 await form.locator('.hh-form select').selectOption('flat');await form.getByRole('group',{name:'Farbe des Tors'}).getByRole('button',{name:'Weiß'}).click();
 await p.waitForTimeout(1500);const now=await plan();assert.equal(now.find(f=>f.kind==='suv').color,'#a8322b');assert.equal(now.find(f=>f.kind==='garage_two_doors').roof,'flat');
 // library
 await panel.getByRole('button',{name:'Möbel',exact:true}).first().click();await panel.locator('.np-lib').waitFor();await panel.locator('.np-lib input[type=search]').fill('garage');await p.waitForTimeout(1500);await p.screenshot({path:'test/cars-library.png'});
 const lib=await panel.locator('.np-lib').innerText();for(const n of ['Kleinwagen','Pick-up','Doppelgarage, zwei Tore','Doppelcarport'])assert.ok(lib.includes(n),n);
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'no device was switched');
 console.log('Cars checked',kinds.length);
}
