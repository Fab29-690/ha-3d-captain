// The room menu and all other menus: close at the very top right, heating through Heating Captain. BOARD=roommenu
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
export async function roommenu(p,panel){
 p.setDefaultTimeout(20000);
 const sheet=panel.locator('.tc-sheet'),room=panel.locator('.fx-room'),card=room.locator('[data-by=heating_captain]');
 // A small Heating Captain that behaves like the real one (1.8).
 await p.evaluate(()=>{
  const at=h=>new Date(Date.now()+h*36e5).toISOString();
  const hc=window.hc={role:'user',season:'heat',global_mode:'auto',active_profile:'urlaub',mode:'auto',profile:null,boost:null,fail:false,off:false,calls:[]};
  const answer=()=>{const mode=hc.global_mode==='manual'?'manual':hc.mode,profile=hc.profile||hc.active_profile;return {role:hc.role,season:hc.season,global_mode:hc.global_mode,active_profile:hc.active_profile,settings:{},
   profiles:[{id:'komfort',name:'Komfort'},{id:'urlaub',name:'Urlaub'}],rooms:{wz:{mode:hc.mode,profile_override:hc.profile,profile,off:hc.off,min_temp:null,max_temp:25,boost:hc.boost}},
   thermostats:[{entity_id:'climate.test',area_id:'wz',enabled:!hc.unmanaged,mode,profile,target:20.5,next:{at:at(3),temp:17},command:hc.off?'off':'heat',reason:hc.boost?'boost':hc.off?'room_off':null}]}};
  const f=window.__fixtures;
  f['climate.test']={entity_id:'climate.test',state:'heat',attributes:{friendly_name:'Heizung Wohnzimmer',current_temperature:21,temperature:20.5,min_temp:5,max_temp:30,target_temp_step:.5,hvac_action:'heating',hvac_modes:['auto','heat']}};
  window.hcSensor=on=>{if(on)f['sensor.heating_captain_wz']={entity_id:'sensor.heating_captain_wz',state:'20.5',attributes:{climate_entity:'climate.test',control_reason:null,mode:hc.mode,friendly_name:'Soll laut Zeitplan'}};else delete f['sensor.heating_captain_wz'];window.__push()};
  const h=window.__hass,call=h.callWS.bind(h);
  window.__hass={...h,async callWS(q){
   if(q.type==='call_service')return h.callService(q.domain,q.service,q.service_data,q.target);
   if(!q.type.startsWith('heating_captain/'))return call(q);
   const {type,...rest}=q;hc.calls.push([type.split('/')[1],rest]);
   if(hc.fail)throw {code:'invalid'};
   if(type.endsWith('/save_room_options'))hc.boost=rest.boost_minutes?{temp:rest.boost_temp,until:at(rest.boost_minutes/60)}:null;
   if(type.endsWith('/set_room_mode')){hc.mode=rest.mode;hc.boost=null}
   if(type.endsWith('/set_room_profile'))hc.profile=rest.profile_id;
   return structuredClone(answer());
  }};
  window.hcSensor(true);
 });
 const calls=()=>p.evaluate(()=>window.hc.calls.splice(0).filter(c=>c[0]!=='get'));
 const services=()=>p.evaluate(()=>window.__log.splice(0).filter(x=>x.startsWith('svc:climate')));
 const open=async()=>{await panel.locator('.tc-nav button').nth(2).click();await sheet.locator('.tc-device').first().click();await room.waitFor()};
 const close=()=>room.getByRole('button',{name:'Schließen'}).click();
 await services();await size(p,1280,800);await view(p,panel,'day');await open();await card.waitFor();
 // Warmer means: until the next switching time, by Heating Captain, not past it.
 await card.getByText('Nach Zeitplan',{exact:false}).waitFor();
 const plus=card.getByRole('button',{name:'Wärmer'});await plus.click();await plus.click();
 await card.getByText('21,5° bis',{exact:false}).waitFor();
 let done=await calls();assert.equal(done.length,1,'two taps are one command');
 assert.deepEqual([done[0][0],done[0][1].area_id,done[0][1].boost_temp],['save_room_options','wz',21.5]);assert.ok(Math.abs(done[0][1].boost_minutes-180)<=1);
 assert.deepEqual(await services(),[],'the thermostat is not operated past Heating Captain');
 await p.screenshot({path:'test/roommenu-heating.png'});
 await card.getByRole('button',{name:'Zurück zum Zeitplan'}).click();await card.getByText('Nach Zeitplan',{exact:false}).waitFor();
 assert.equal((await calls())[0][1].boost_minutes,0);
 // The room's own upper limit is kept.
 for(let i=0;i<14;i++)await plus.click();
 await card.getByText('25° bis',{exact:false}).waitFor();assert.equal((await calls())[0][1].boost_temp,25);
 // Profile and mode of the room
 await card.locator('select').selectOption('komfort');assert.deepEqual((await calls()).at(-1),['set_room_profile',{area_id:'wz',profile_id:'komfort'}]);
 await card.getByRole('button',{name:'Manuell'}).click();await card.getByText('Zeitplan pausiert',{exact:false}).waitFor();
 assert.deepEqual((await calls()).at(-1),['set_room_mode',{area_id:'wz',mode:'manual'}]);
 // By hand the schedule is out of the way, so the temperature goes to the thermostat.
 await services();await plus.click();await p.waitForTimeout(1300);
 assert.deepEqual(await calls(),[]);assert.ok((await services()).some(x=>x.startsWith('svc:climate.set_temperature')));
 // A change that is still waiting is not lost when the menu closes.
 await card.getByRole('button',{name:'Automatik'}).click();await card.getByText('Nach Zeitplan',{exact:false}).waitFor();await calls();
 await plus.click();await close();await p.waitForTimeout(500);assert.equal((await calls())[0]?.[0],'save_room_options');
 // Errors are said, rights are kept.
 await p.evaluate(()=>{window.hc.boost=null});await open();await card.waitFor();await p.evaluate(()=>{window.hc.fail=true});
 await card.locator('select').selectOption('');await card.getByRole('alert').waitFor();
 await p.evaluate(()=>{window.hc.fail=false;window.hc.role='readonly'});await close();await open();await card.getByText('nicht verstellen',{exact:false}).waitFor();
 assert.ok(await plus.isDisabled());assert.ok(await card.getByRole('button',{name:'Manuell'}).isDisabled());
 // Not looked after by Heating Captain, or no Heating Captain at all: the plain thermostat.
 await p.evaluate(()=>{window.hc.role='user';window.hc.unmanaged=true});await close();await open();
 await room.locator('.fx-climate:not(.hc-room) .fx-clim-target').waitFor();assert.equal(await card.count(),0);
 await services();await room.locator('.fx-climate').getByRole('button',{name:'Wärmer'}).click();await p.waitForTimeout(900);assert.ok((await services()).some(x=>x.startsWith('svc:climate.set_temperature')),'a thermostat of its own stays usable');
 await p.evaluate(()=>{window.hc.unmanaged=false;window.hcSensor(false);window.hc.calls.length=0});await close();await open();
 await room.locator('.fx-climate:not(.hc-room) .fx-clim-target').waitFor();assert.equal(await p.evaluate(()=>window.hc.calls.length),0);
 await p.evaluate(()=>window.hcSensor(true));await close();
 // The way out of every menu
 const wrong=[];
 const corner=async name=>{
  await p.waitForTimeout(350);
  const all=await panel.evaluate(el=>{
   const r=el.shadowRoot,seen=e=>e.getClientRects().length>0;
   return [...r.querySelectorAll('.tc-sheet,.np-panel,.np-modal-box,dialog[open]')].filter(seen).map(b=>{
    const x=[...b.querySelectorAll('button')].filter(seen).find(k=>/^(Schließen|Close|Abbrechen)$/.test(k.getAttribute('aria-label')||'')||/^[✕×]$/.test(k.textContent.trim()));
    if(!x)return [b.className,null];
    const at=()=>{const o=b.getBoundingClientRect(),q=x.getBoundingClientRect(),hit=r.elementFromPoint(q.left+q.width/2,q.top+q.height/2);return [Math.round(q.top-o.top),Math.round(o.right-q.right),Math.round(q.width),Math.round(q.height),x.contains(hit)]};
    const first=at(),lists=[b,...b.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+4&&/auto|scroll/.test(getComputedStyle(e).overflowY));
    lists.forEach(e=>e.scrollTop=1e5);const last=at();lists.forEach(e=>e.scrollTop=0);
    return [b.className,first,last];
   })});
  assert.ok(all.length,name+': nothing is open');
  for(const [box,...at] of all){if(!at[0]){wrong.push(name+': no way out in '+box);continue}
   for(const [top,right,w,h,free] of at)if(!(top<=16&&top>=0&&right<=16&&right>=0&&w>=43&&h>=43&&free)){wrong.push(`${name} (${box}): `+JSON.stringify(at));break}}
  return all.length;
 };
 let seen=0;
 for(const [w,h] of [[1280,800],[390,844],[844,390]])for(const v of w===1280?['day','night','plan']:['day']){
  const at=n=>`${w}x${h} ${v} ${n}`;
  await size(p,w,h);await view(p,panel,v);
  const menu=async()=>{await panel.locator('.tc-head button[aria-label="Menü"]').click();await sheet.waitFor()};
  await menu();const names=(await sheet.locator('button').allInnerTexts()).map(n=>n.split('\n')[0]);seen+=await corner(at('menu'));await p.keyboard.press('Escape');
  for(const [i,n] of names.entries()){
   if(!n.trim()||/Vollbild|^Editor|Rollladenpos|Captain-Ansicht|geschoss|^EG|^OG/.test(n))continue;
   await menu();await sheet.locator('button').nth(i).click();await p.waitForTimeout(250);
   if(!await panel.locator('.tc-sheet,.np-panel,dialog[open]').first().isVisible())continue; // floors and plans only change the view
   seen+=await corner(at(n));
   if(n==='Einstellungen'){
    const pages=await panel.locator('.np-settings [data-page]').evaluateAll(l=>l.map(e=>e.dataset.page));
    for(const page of pages){
     await panel.locator(`.np-settings [data-page=${page}]`).click();seen+=await corner(at('settings '+page));
     const cv=panel.locator('.cv-panel');if(await cv.count())await cv.getByRole('button',{name:'Abbrechen'}).click();
     const back=panel.locator('.np-panel .cs-back,.np-panel .cx-back').last();if(await back.count()&&await back.isVisible())await back.click();
     await panel.locator('.np-settings [data-page]').first().waitFor();
    }
    await panel.locator('.np-settings>header button[aria-label="Schließen"]').click();
   }else await p.keyboard.press('Escape');
   await p.waitForTimeout(150);
  }
  for(const i of [1,2,3]){
   await panel.locator('.tc-nav button').nth(i).click();if(!await sheet.locator('.tc-device').count()){await p.keyboard.press('Escape');continue}
   await sheet.locator('.tc-device').first().click();await room.waitFor();seen+=await corner(at('room '+i));
   if(v!=='plan')await p.screenshot({path:`test/roommenu-${w}-${v}.png`});await close();await room.waitFor({state:'detached'});
  }
 }
 assert.deepEqual(wrong,[]);
 assert.ok(seen>90,'menus checked: '+seen);
 console.log('Room menu ok:',seen,'menus');
}
