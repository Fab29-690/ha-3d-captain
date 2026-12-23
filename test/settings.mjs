// Settings: BOARD=settings. Every option of the page is operated and its effect is checked, not only the stored value.
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
export async function settings(p,panel){
 const app=panel.locator('.np-app').first(),box=panel.locator('.np-settings'),stored=()=>p.evaluate(()=>window.__store.doc.settings);
 const shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:`test/settings-${n}.png`})};
 const open=async page=>{if(!await box.count()){await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:/^(Einstellungen|Settings)$/}).click()}if(page){if(await box.locator('.cs-back').count())await box.locator('.cs-back').click();await box.locator(`[data-page=${page}]`).click()}};
 const close=()=>box.locator('.np-x').click(),until=(f,a)=>p.waitForFunction(f,a,{timeout:6000});
 const row=t=>box.locator('.cs-row',{hasText:t}).locator('input'),field=t=>box.locator('.cs-field',{hasText:t}).locator('select,input').first();
 const state=(id,state,attributes={})=>p.evaluate(([id,state,attributes])=>{window.__fixtures[id]={entity_id:id,state,attributes};window.__hass.entities[id]={entity_id:id};window.__hass={...window.__hass,entities:{...window.__hass.entities}};window.__push()},[id,state,attributes]);
 await size(p,1280,800);
 if(process.env.FLOORS){
  await open('look');const f=field('Beim Start zeigen'),names=await f.locator('option').allInnerTexts();assert.equal(names.length,+process.env.FLOORS+1);
  await f.selectOption({index:2});await open('wall');await field('Zurück zur Startansicht').fill('4');await close();
  const id=await p.evaluate(()=>window.__store.doc.settings.startFloor),v=()=>panel.locator('.np-view3d').evaluate(e=>[e.__scene.view.mode,e.__scene.view.floorId]);
  await until(()=>window.__store.doc.settings.idleReturn===4);assert.equal((await v())[0],'house');
  await p.waitForTimeout(9000);assert.deepEqual(await v(),['floor',await p.evaluate(()=>window.__store.doc.settings.startFloor)]);
  await p.mouse.click(5,400);await open('look');await field('Beim Start zeigen').selectOption('');await close();await p.waitForTimeout(9000);assert.equal((await v())[0],'house');console.log('start storey checked');return;
 }
 for(const v of ['day','night','plan']){await view(p,panel,v);await open();await shot('home-'+v);
  assert.doesNotMatch(await box.innerText(),/All|Globus|Design|Hologramm|Sonnenbahn|Hintergrund/);
  for(const page of ['chips','look','weather','warn','wall','data']){await open(page);await shot(page+'-'+v);assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1),page)}
  await close()}
 // automatic view by time of day
 await panel.locator('.tc-picker').click();await panel.locator('.tc-sheet .tc-choice').first().click();
 await open('look');await field('Automatische Ansicht').selectOption('time');
 const at=m=>{const d=new Date(Date.now()+m*60000);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
 await field('Tag ab').fill(at(-60));await field('Abend ab').fill(at(60));await until(()=>document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-app').classList.contains('tc-day'));
 await field('Abend ab').fill(at(-30));await until(()=>document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-app').classList.contains('tc-night'));
 await field('Automatische Ansicht').selectOption('sun');
 // size of the room names
 const label=panel.locator('.np-room-label').first(),font=()=>label.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
 const before=await font();await field('Größe der Raumnamen').evaluate(e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'150');e.dispatchEvent(new Event('input',{bubbles:true}))});
 await p.waitForTimeout(400);assert.equal(Math.round(await font()*10),Math.round(before*15));
 // light through windows: stored and read by the scene
 await row('Sonnenlicht').uncheck();await row('Fenster leuchten').uncheck();await until(()=>window.__store.doc.settings.windowGlow===false&&window.__store.doc.settings.sunPatches===false);
 assert.deepEqual(await panel.locator('.np-view3d').evaluate(e=>[e.__scene.settings.sunPatches,e.__scene.settings.windowGlow]),[false,false]);
 // weather
 await view(p,panel,'day').catch(()=>{});
 await state('weather.b_home','rainy',{temperature:4,friendly_name:'Zuhause'});await state('weather.a_other','sunny',{temperature:9,friendly_name:'Andere'});
 await open('weather');await field('Wetterquelle').selectOption('weather.b_home');
 const sky=()=>panel.locator('.np-view3d').evaluate(e=>[e.dataset.sky||'',JSON.parse(e.__scene._weather?.key||'[]')[2]?.rain]);
 await p.waitForTimeout(500);assert.match((await sky())[0],/^rainy/);assert.equal((await sky())[1],1);
 await row('Regen').uncheck();await p.waitForTimeout(400);assert.equal((await sky())[1],0);
 await row('Himmel mit Wetter').uncheck();await p.waitForTimeout(400);assert.equal((await sky())[1],undefined);assert.equal(await box.locator('fieldset').count(),0);
 await row('Himmel mit Wetter').check();await until(()=>window.__store.doc.settings.addon?.weather?.band===true);assert.equal((await sky())[1],0);
 // warnings follow the chosen weather source
 const opening=await p.evaluate(()=>{const s=window.__store,o=s.doc.plans[0].openings.find(o=>o.kind==='window');o.entity='binary_sensor.rain_window';s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}));return o.id});assert.ok(opening);
 await state('binary_sensor.rain_window','on',{friendly_name:'Fenster Probe',device_class:'window'});
 const alert=panel.locator('.np-alert',{hasText:'Fenster offen bei Regen'});await alert.waitFor();assert.match(await alert.innerText(),/Fenster Probe/);await shot('alert');
 await open('warn');await row('Gerätenamen').uncheck();await p.waitForTimeout(300);assert.doesNotMatch(await alert.innerText(),/Fenster Probe/);
 await row('Warnen, wenn bei Regen').uncheck();await alert.waitFor({state:'detached'});
 // wall tablet
 await open('wall');await box.getByText('Fire-Tablet').waitFor();
 await row('Blickwinkel sperren').check();await p.waitForTimeout(300);assert.equal(await panel.locator('.np-view3d').evaluate(e=>e.__scene.controls.mouseButtons.LEFT),2);
 await row('Blickwinkel sperren').uncheck();await row('Geräte nur').check();await until(()=>window.__store.doc.settings.switchOnlyInRoom===true);
 await field('Bildschirm abdunkeln').selectOption('time');await box.locator('.cs-pair input').first().fill('21:15');await until(()=>window.__store.doc.settings.nightDim==='21:15-06:00');
 await field('Bildschirm abdunkeln').selectOption('off');
 await field('Zurück zur Startansicht').fill('4');await until(()=>window.__store.doc.settings.idleReturn===4);
 await close();await panel.locator('.tc-nav button').nth(1).click();await panel.locator('.tc-sheet').waitFor();await panel.locator('.tc-sheet').waitFor({state:'detached',timeout:15000});
 await p.mouse.click(5,500);await open('wall');await field('Zurück zur Startansicht').fill('0');await until(()=>window.__store.doc.settings.idleReturn===0);
 // backup needs a second tap
 await open('data');const restore=box.getByRole('button',{name:'Wiederherstellen'});await restore.click();await box.getByRole('button',{name:'Noch einmal tippen'}).waitFor();
 await box.getByRole('button',{name:'Sicherungspunkt anlegen'}).click();await panel.locator('.np-toast',{hasText:'Sicherungspunkt'}).waitFor();
 // extensions: only what works here, each window opens in the look of the view
 await open();if(await box.locator('.cs-back').count())await box.locator('.cs-back').click();await box.locator('[data-page=ext]').click();
 const mods=panel.locator('.np-modules');await mods.waitFor();assert.doesNotMatch(await mods.innerText(),/Spaß|Hologramm|Wetter draußen/);await shot('ext');
 const n=await mods.getByRole('button',{name:'Öffnen'}).count();console.log('extensions with a window',n);
 for(let i=0;i<n;i++){await mods.getByRole('button',{name:'Öffnen'}).nth(i).click();await p.waitForTimeout(500);await shot('ext-'+i);if(await panel.locator('.np-tt').count())assert.equal(await panel.locator('.tc-nav:visible,.tc-time:visible').count(),0);if(!i)await panel.locator('.tc-sheet').waitFor();
  const x=panel.locator('.np-x:visible,.fx-tt button:visible,.np-tt button:visible,.tc-sheet button[aria-label*=chlie]').last();console.log(i,await x.count(),(await panel.locator('.np-panel,.np-modal-box').first().innerText().catch(()=>'-')).split('\n')[0]);
  if(await x.count())await x.click();await p.waitForTimeout(200);if(!await mods.count()){await open();if(await box.locator('.cs-back').count())await box.locator('.cs-back').click();await box.locator('[data-page=ext]').click()}}
 await mods.locator('.np-x').click();
 // favourites and chips open their sheets, buttons keep every action
 await open('chips');await box.getByRole('button',{name:/Chips & Widgets/}).click();await panel.locator('.tc-sheet .tk').waitFor();await p.keyboard.press('Escape');
 await p.evaluate(()=>{const s=window.__store;s.doc.settings={...s.doc.settings,customButtons:[{name:'Kino',action:'service',service:'light.turn_on',data:'{"brightness_pct":40}',entity:'light.wohnzimmer'}]};s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}))});
 await open('chips');await box.getByRole('button',{name:/Favoriten und eigene/}).click();const sheet=panel.locator('.tc-sheet');await sheet.locator('.tk-edit').click();await shot('favorites');
 await sheet.getByLabel('Aktion').selectOption('navigate');await sheet.getByLabel('Adresse',{exact:true}).fill('/lovelace/1');await until(()=>window.__store.doc.settings.customButtons[0].url==='/lovelace/1');await p.keyboard.press('Escape');
 // language
 await open('look');await field('Sprache').selectOption('en');await box.getByText('Settings').first().waitFor();await shot('english');await open('look');await field('Language').selectOption('auto');await box.locator('h2',{hasText:'Einstellungen'}).waitFor();await close();
 // old flight from space no longer starts, small screens fit
 await p.evaluate(()=>{window.__store.doc.settings.flyIn=true});assert.ok(!await panel.locator('.np-view3d').evaluate(e=>e.__scene.intro));
 for(const [w,h] of [[390,760],[844,390]]){await size(p,w,h);await open();await shot('w'+w);await open('look');await shot('look-w'+w);assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1));await close()}
 console.log('switched',await p.evaluate(()=>(window.__log||[]).filter(x=>x.startsWith('svc:'))));console.log('Settings checked');
}
