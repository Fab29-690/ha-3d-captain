// Bins, mailboxes, washing machine and dryer: BOARD=household
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
import {defs} from '../src/Furniture.js';
export async function household(p,panel){
 p.setDefaultTimeout(20000);
 const put=[['bin',10,1,{entity:'sensor.waste_next',wasteType:'Restabfall',color:'#2b2e31'}],['bin',10.8,1,{entity:'sensor.waste_next',wasteType:'Bioabfall',color:'#6f4a2b'}],['bin_narrow',11.5,1,{entity:'calendar.waste',wasteType:'Papier',color:'#7b8288',lidColor:'#2563a8'}],['yellow_sacks',12.6,1,{entity:'sensor.sack',label:'Gelber Sack'}],
  ['mailbox',10.2,5,{entity:'binary_sensor.flap',emptiedEntity:'binary_sensor.door',color:'#b3332b'}],['mailbox_flag',11.8,5,{entity:'event.post',emptiedEntity:'input_button.emptied'}],
  ['washer',4.5,7.6,{rot:Math.PI,entity:'sensor.wash',timeEntity:'sensor.wash_left',programEntity:'sensor.wash_program'}],['dryer',5.2,7.6,{rot:Math.PI,entity:'sensor.dry_power'}]];
 const furniture=put.map(([kind,x,y,m],i)=>({id:'h'+i,floorId:'f1',kind,x,y,rot:0,...defs[kind]?{w:defs[kind].w,d:defs[kind].d,h:defs[kind].h}:{w:.6,d:.6,h:.85},...m}));
 await p.evaluate(furniture=>{
  const pad=n=>String(n).padStart(2,'0'),now=new Date(),d=n=>{const x=new Date(now.getFullYear(),now.getMonth(),now.getDate()+n);return x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate())},ago=m=>new Date(now-m*6e4);
  const add=window.__set=(id,state,attributes={},minutes=0)=>{window.__fixtures[id]={entity_id:id,state,attributes:{friendly_name:id.split('.')[1],...attributes},last_changed:new Date(Date.now()-minutes*6e4).toISOString()};window.__hass.entities[id]={entity_id:id,device_id:/wash/.test(id)?'dev_wash':undefined,translation_key:{'sensor.wash_left':'time_remaining','sensor.wash_program':'washer_program'}[id]}};
  add('sensor.waste_next','Restabfall in 1 days',{[d(1)]:'Restabfall',[d(2)]:'Bioabfall',[d(15)]:'Restabfall'});
  add('sensor.sack','in 12 days',{daysTo:12});add('calendar.waste','off');
  add('binary_sensor.flap','off',{device_class:'opening'},60);add('binary_sensor.door','off',{device_class:'door'},900);
  add('event.post',ago(300).toISOString());add('input_button.emptied',ago(200).toISOString());
  add('sensor.wash','running',{device_class:'enum'},30);add('sensor.wash_left','42',{device_class:'duration',unit_of_measurement:'min'});add('sensor.wash_program','Pflegeleicht 40');
  add('sensor.dry_power','1',{device_class:'power',unit_of_measurement:'W'},25);
  const h=window.__hass,call=h.callWS.bind(h),line=list=>list.map(([m,s])=>({s,lu:+ago(m)/1000,a:{}}));window.__history=[];
  window.__hass={...h,entities:{...h.entities},async callWS(m){
   if(m.type==='history/history_during_period'){window.__history.push(m.entity_ids);const all={'binary_sensor.flap':line([[900,'off'],[62,'on'],[60,'off']]),'binary_sensor.door':line([[1200,'off'],[902,'on'],[900,'off']]),'sensor.dry_power':line([[600,'1'],[100,'800'],[25,'1']])};return Object.fromEntries(m.entity_ids.filter(id=>all[id]).map(id=>[id,all[id]]))}
   if(m.type==='call_service'&&m.target.entity_id==='calendar.waste')return {response:{'calendar.waste':{events:[{start:d(6),end:d(7),summary:'Papier'},{start:d(3),end:d(4),summary:'Glas'}]}}};
   return call(m)}};
  const s=window.__store,plan=s.doc.plans[0];plan.furniture=furniture;plan.garden=[{id:'g1',kind:'lawn',floorId:'f1',points:[[-2,-3],[14,-3],[14,11],[-2,11]]}];s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}));window.__push();window.__log.length=0;
 },furniture);
 await size(p,1280,800);
 const labels=async()=>(await panel.locator('.np-labels .hh-label:visible').allInnerTexts()).map(t=>t.replace(/\s+/g,' ')).sort();
 const wait=(re,n=1)=>p.waitForFunction(([re,n])=>[...document.querySelector('fab3d-panel').shadowRoot.querySelectorAll('.hh-label')].filter(e=>e.style.display!=='none'&&new RegExp(re).test(e.innerText)).length===n,[re,n],{timeout:15000});
 const push=f=>p.evaluate(f).then(()=>p.evaluate(()=>window.__push()));
 for(const v of ['day','night','plan']){
  await view(p,panel,v);await wait('Restabfall');await wait('Papier');await wait('Fertig');await p.waitForTimeout(1200);
  await p.screenshot({path:`test/household-${v}.png`});
  const all=(await labels()).join(' | ');console.log(v,all);
  assert.match(all,/Restabfall Morgen.*Bioabfall in 2 Tagen.*Papier in 6 Tagen.*Gelber Sack in 12 Tagen/);assert.match(all,/Briefkasten Post ist da/);assert.match(all,/Waschmaschine Läuft · noch 42 min/);assert.match(all,/Trockner Fertig/);
  assert.equal((all.match(/Post ist da/g)||[]).length,1,'the emptied mailbox is quiet');
 }
 // the light of the machines and the letters follow the state
 const parts=()=>p.evaluate(()=>{const s=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-view3d').__scene;return Object.fromEntries(s.dyn.filter(r=>r.kind==='furniture').map(r=>[r.f.id,{glow:r.parts.glow?.material.emissiveIntensity,color:r.parts.glow?.material.emissive.getHexString(),mail:r.parts.mail?.visible,flag:r.parts.flagUp?.rotation.x,moving:s.anims.has(r)}]))});
 let q=await parts();assert.ok(q.h6.glow>0&&q.h7.glow>0&&q.h6.color!==q.h7.color);assert.equal(q.h4.mail,true);assert.ok(q.h5.flag<-1);await p.waitForTimeout(400);assert.equal((await parts()).h6.moving,false,'no endless drawing');
 // tap on a label opens the list, everybody may look
 await view(p,panel,'day');await panel.locator('.hh-label',{hasText:'Restabfall'}).click();
 const sheet=panel.locator('.tc-sheet');await sheet.locator('.hh-list').waitFor();const list=(await sheet.innerText()).replace(/\s+/g,' ');console.log(list);
 assert.match(list,/Haushalt/);assert.match(list,/Pflegeleicht 40 · fertig gegen/);assert.match(list,/danach/);assert.match(list,/Post kam heute|Post kam gestern/);assert.match(list,/Geleert/);
 await p.waitForTimeout(500);await p.screenshot({path:'test/household-list.png'});await p.keyboard.press('Escape');
 // live: emptied, new mail, machine finished and switched off
 await push(()=>window.__set('binary_sensor.door','on'));await wait('Post ist da',0);
 await push(()=>window.__set('event.post',new Date().toISOString()));await wait('Post ist da',1);q=await parts();assert.equal(q.h5.flag,0);assert.equal(q.h4.mail,false);
 await push(()=>{window.__set('sensor.wash','finished');window.__set('sensor.wash_left','unknown')});await wait('Waschmaschine\\s*Fertig');await p.waitForTimeout(500);await p.screenshot({path:'test/household-finished.png'});
 await push(()=>window.__set('sensor.wash','off'));await wait('Waschmaschine',0);
 await push(()=>window.__set('sensor.wash','unavailable'));await wait('Waschmaschine',0);
 assert.equal(await p.evaluate(()=>window.__history.flat().filter(id=>id==='binary_sensor.flap').length),1,'the history is read once');
 await panel.locator('.tc-head button[aria-label="Menü"]').click();await sheet.getByRole('button',{name:'Haushalt'}).click();await sheet.locator('.hh-list').waitFor();await p.keyboard.press('Escape');
 // small screens and guests
 for(const [w,h] of [[1024,768],[390,760]]){await size(p,w,h);await p.waitForTimeout(900);await p.screenshot({path:`test/household-w${w}.png`,clip:{x:0,y:0,width:w,height:h}})}
 await size(p,1280,800);
 // guests see the same, in their language, without the editor
 await p.evaluate(()=>{window.__set('sensor.wash','running');window.__set('sensor.wash_left','42',{device_class:'duration',unit_of_measurement:'min'});window.__admin=window.__hass;window.__hass={...window.__hass,language:'en',user:{is_admin:false}};window.__push()});
 await wait('Tomorrow');await wait('Running');console.log('guest',(await labels()).join(' | '));
 await panel.locator('.hh-label',{hasText:'Tomorrow'}).click();await sheet.locator('.hh-list').waitFor();const guest=(await sheet.innerText()).replace(/\s+/g,' ');console.log(guest);assert.doesNotMatch(guest,/Müll|Haushalt|Leer|Fertig|heute|Tagen/);assert.equal(await sheet.locator('.hh-list input,.hh-list select').count(),0);await p.screenshot({path:'test/household-guest.png'});await p.keyboard.press('Escape');
 await p.evaluate(()=>{window.__hass={...window.__admin};window.__push()});await wait('Morgen');
 if(process.env.FLOORS)return console.log('Household checked, storeys');
 // editor
 await panel.locator('.tc-head button[aria-label="Menü"]').click();await sheet.getByRole('button',{name:'Editor'}).click();await panel.locator('.np-epreview canvas').waitFor();await p.waitForTimeout(1500);
 const select=async(id,name)=>{const f=furniture.find(f=>f.id===id),at=await panel.locator('.np-svg').evaluate((s,f)=>{const g=[...s.querySelectorAll("g.np-f[data-kind]")][f];if(!g)return null;const b=g.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}},furniture.indexOf(f));if(!at)throw Error('not in the plan '+id);await p.mouse.click(at.x,at.y);await panel.locator('.np-form h4',{hasText:name}).waitFor({timeout:6000})};
 const plan=()=>p.evaluate(()=>window.__store.doc.plans[0].furniture);
 const form=panel.locator('.hh-form');
 await select('h0','Mülltonne');await p.screenshot({path:'test/household-edit-bin.png'});
 assert.match(await form.innerText(),/Nächste Abholung: Morgen/);assert.deepEqual(await form.locator('select').first().locator('option').allInnerTexts(),['Nächster Termin, egal welche Art','Bioabfall','Restabfall']);
 await form.getByRole('group',{name:'Farbe',exact:true}).getByRole('button',{name:'Gelb'}).click();await form.getByRole('group',{name:'Farbe des Deckels'}).getByRole('button',{name:'Schwarz'}).click();
 await form.locator('select').first().selectOption('Bioabfall');await form.getByText('Nächste Abholung: in 2 Tagen').waitFor();
 await select('h4','Briefkasten');assert.match(await form.innerText(),/Post gekommen[\s\S]*Post geleert/);await p.screenshot({path:'test/household-edit-mail.png'});
 await push(()=>{window.__set('sensor.wash','running');window.__set('sensor.wash_left','42',{device_class:'duration',unit_of_measurement:'min'})});
 await select('h7','Trockner');await form.locator('input').first().fill('sensor.wash');assert.match(await form.innerText(),/wurden mit verknüpft/);await form.getByText('Zurzeit: Läuft · noch 42 min').waitFor();assert.equal(await form.locator('input').nth(1).inputValue(),'sensor.wash_left');await p.screenshot({path:'test/household-edit-machine.png'});
 console.log(JSON.stringify((await plan()).filter(f=>['h0','h7'].includes(f.id))));
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'no device was switched');
 console.log('Household checked');
}
