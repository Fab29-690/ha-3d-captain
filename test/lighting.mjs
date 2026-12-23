// Lighting from Light Captain: room panel, layers of the plan, scenes. BOARD=light CONNECT3=1 node test/tablet1231.mjs
import assert from 'node:assert/strict';
export async function lighting(p,panel){
 const sheet=panel.locator('.tc-sheet'),shot=async name=>{await p.waitForTimeout(900);await p.screenshot({path:'test/'+name+'.png'})};
 const menu=()=>panel.locator('.tc-head button[aria-label="Menü"]').click();
 const services=()=>p.evaluate(()=>window.__log.filter(x=>x.startsWith('svc:')));
 // Without Light Captain nothing appears.
 await menu();await sheet.getByRole('button',{name:'Gebäudezwilling',exact:true}).click();
 assert.equal(await sheet.getByRole('button',{name:/Lichtautomatik/}).count(),0);
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{
  const lamp=(id,state)=>window.__fixtures[id]={entity_id:id,state,attributes:{friendly_name:id}};
  lamp('light.decke_a','on');lamp('light.decke_b','off');lamp('light.stehlampe','off');
  for(const id of ['scene.filmabend','scene.alles_hell'])window.__fixtures[id]={entity_id:id,state:'unknown',attributes:{}};
  window.lightAnswer={version:1,rooms:[
   {area_id:'wohnzimmer',floor_id:null,lights:['light.decke_a','light.decke_b','light.stehlampe'],automation:'automatic',override:false,profile:'<b>Mein Tag</b>',unavailable:1,
    groups:[{id:'d',name:'Deckenlicht <i>',kind:'ceiling',lights:['light.decke_a','light.decke_b']},{id:'s',name:'Stehlampe',kind:'floor',lights:['light.stehlampe']}]},
   {area_id:'kaputt',automation:'later'},null],
   scenes:[{id:'film',name:'Filmabend',area_id:'wohnzimmer',active:false,entity_id:'scene.filmabend',lights:[]},{id:'x',name:'Entfernt',area_id:'wohnzimmer',active:false,entity_id:null,lights:[]},
    {id:'hell',name:'Alles hell',area_id:null,active:true,entity_id:'scene.alles_hell',lights:[]},{id:'boese',name:'Falsch',area_id:null,entity_id:'lock.haustuer'}]};
  const h=window.__hass,call=h.callWS.bind(h);
  window.__hass={...h,async callWS(q){return q.type==='light_captain/studio_scenes'?structuredClone(window.lightAnswer):call(q)}};
  window.__push();
 });
 const again=()=>p.evaluate(()=>window.__store.subs.forEach(f=>f({event:'hint'})));
 await again();
 await menu();await sheet.getByRole('button',{name:'Gebäudezwilling',exact:true}).click();
 await sheet.getByRole('button',{name:/Lichtautomatik/}).waitFor({timeout:70000});
 await sheet.getByRole('button',{name:/Lichtautomatik/}).click();await sheet.getByRole('button',{name:/Lichtprofil/}).click();await sheet.getByRole('button',{name:/Lichtbereiche/}).click();
 await shot('light-layers');await p.keyboard.press('Escape');
 const label=panel.locator('.dt-live').filter({hasText:'Automatik'}).first();await label.waitFor({state:'attached'});
 const said=await label.textContent();
 assert.ok(said.includes('<b>Mein Tag</b>')&&said.includes('Deckenlicht <i> 1/2'),said);
 await shot('light-plan');
 // the light page offers the scenes of the whole home
 await panel.getByRole('button',{name:'Licht',exact:true}).click();
 const home=sheet.locator('.lt');
 assert.deepEqual(await home.getByRole('button').evaluateAll(b=>b.map(x=>[x.firstChild.textContent,x.disabled])),[['Alles hell',false],['Falsch',true]]);
 assert.equal(await home.getByRole('button',{name:/Alles hell/}).getAttribute('aria-pressed'),'true');
 await shot('light-page');
 await sheet.locator('button.tc-device',{hasText:'Wohnzimmer'}).click();
 // room panel
 const room=panel.locator('.fx-room .lt');await room.waitFor();
 const words=await room.innerText();
 for(const w of ['Automatik','<b>Mein Tag</b>','Deckenlicht <i>','1 von 2 an','1 Leuchte nicht erreichbar'])assert.ok(words.includes(w),w+' | '+words);
 assert.ok(!words.includes('Von Hand')&&!words.includes('Alles hell'));
 assert.ok(await room.getByRole('button',{name:'Entfernt'}).isDisabled(),'a scene without an entity cannot start');
 assert.deepEqual(await services(),[],'looking switches nothing');
 await shot('light-room');
 await p.evaluate(()=>{Object.assign(window.lightAnswer.rooms[0],{override:true});window.lightAnswer.scenes[0].active=true});
 await room.getByRole('button',{name:'Filmabend'}).click();
 await room.getByText('Filmabend gestartet').waitFor();
 const sent=await services();assert.equal(sent.length,1);assert.ok(sent[0].includes('scene')&&sent[0].includes('turn_on')&&sent[0].includes('scene.filmabend'),sent[0]);
 await room.getByText('Von Hand eingestellt').waitFor();
 assert.equal(await room.getByRole('button',{name:/Filmabend/}).getAttribute('aria-pressed'),'true');
 for(const [w,h] of [[1280,800],[390,760]]){
  await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'}),[w,h]);await p.waitForTimeout(400);
  assert.ok(!await room.evaluate(el=>el.scrollWidth>el.clientWidth),'width '+w);
  for(const box of await room.getByRole('button').all())assert.ok((await box.boundingBox()).height>=43,'touch size');
  await shot('light-w'+w);
 }
 // Without administrator rights the same scenes stay usable once Light Captain releases them, and nothing else is asked.
 const guest=async answer=>{
  await p.evaluate(answer=>{
   const h=window.__hass,call=h.callWS;window.asked=[];
   window.__hass={...h,user:{is_admin:false},async callWS(q){window.asked.push(q.type);
    if(q.type==='light_captain/studio_scenes'){if(!answer)throw {code:'unauthorized'};return structuredClone(window.lightAnswer)}return call(q)}};
   window.__log.length=0;window.__push();
  },answer);
  await p.waitForFunction(()=>window.asked.includes('light_captain/studio_scenes'));
 };
 await guest(true);
 await room.getByRole('button',{name:/Filmabend/}).click();await room.getByText('Filmabend gestartet').waitFor();
 assert.equal((await services()).length,1);
 assert.ok(!await p.evaluate(()=>window.asked.includes('fab3d/twin')),'readings of the other Captains stay with administrators');
 await shot('light-guest');
 await p.evaluate(()=>{window.__hass={...window.__hass,user:{is_admin:true}};window.__push()});await p.waitForTimeout(300);
 await guest(false);await room.waitFor({state:'detached'});
 console.log('Lighting shown in the plan, scenes started through Home Assistant');
}
