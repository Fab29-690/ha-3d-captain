// Shutter buttons beside a loaded Shutter Captain, as a user without administrator rights. BOARD=shutters
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
export async function shutters(p,panel){
 p.setDefaultTimeout(8000);
 const room=panel.locator('.fx-room'),row=room.locator('[data-category=cover]'),note=panel.locator('.cc-note');
 const set=patch=>p.evaluate(patch=>{
  const f=window.__fixtures;
  f['cover.wohnzimmer']={entity_id:'cover.wohnzimmer',state:'open',attributes:{friendly_name:'Rollladen Süd',current_position:70,supported_features:15}};
  f['sensor.shutter']={entity_id:'sensor.shutter',state:'down',attributes:{shutter_captain:'shutter',cover_entity:'cover.wohnzimmer',alarm:null,emergency:false,locked:false,frost_lock:false,closing_locked:false,...patch}};
  window.connectStates={fab3d:'loaded',shutter_captain:'loaded',heating_captain:'missing'};
  if(!window.quiet){const h=window.__hass;window.quiet=1;window.__hass={...h,user:{is_admin:false}}}
  window.__push();
 },patch);
 const sent=()=>p.evaluate(()=>window.__log.splice(0).filter(x=>x.startsWith('svc:')));
 const press=async t=>{await row.getByRole('button',{name:t,exact:true}).first().click();await p.waitForTimeout(250)};
 await set({});await size(p,1280,800);await view(p,panel,'plan');await panel.locator('.tc-nav button').nth(3).click();await panel.locator('.tc-sheet .tc-device').first().click();await room.waitFor();await row.waitFor();await sent();
 await press('▲');await press('■');await press('▼');
 assert.deepEqual((await sent()).map(x=>x.split(':')[1]),['cover.open_cover','cover.stop_cover','cover.close_cover']);
 assert.equal(await note.count(),0,'nothing to explain');
 await set({alarm:'wind1'});await press('▼');await press('▼');assert.deepEqual(await sent(),[]);
 assert.match(await note.innerText(),/Alarm aktiv/);
 const seen=await note.evaluate(e=>{const r=e.getBoundingClientRect(),x=e.getRootNode().elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>0&&r.right<=innerWidth&&(x===e||e.contains(x))});assert.ok(seen,'the note is on top');
 assert.equal(await note.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(31, 45, 68)','readable on every ground');
 await p.screenshot({path:'test/shutters.png'});
 await set({closing_locked:true});await press('▼');assert.deepEqual(await sent(),[]);assert.match(await note.innerText(),/noch einmal tippen/);
 await press('▼');assert.equal((await sent()).length,1,'the second tap closes');
 await note.waitFor({state:'detached',timeout:12000});
 console.log('Shutters ok');
}
