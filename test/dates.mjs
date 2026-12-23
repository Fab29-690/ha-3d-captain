// Events below the date and the level in the menu: BOARD=dates
import assert from 'node:assert/strict';
export async function dates(p,panel){
 p.setDefaultTimeout(40000);
 const sheet=panel.locator('.tc-sheet'),agenda=panel.locator('.tc-time .tk-agenda'),clock=panel.locator('.tc-time');
 const doc=calendar=>p.evaluate(c=>{const s=window.__store;s.doc={...s.doc,settings:{...s.doc.settings,calendar:c}};s.rev++;s.subs.forEach(cb=>cb({event:'updated',rev:s.rev}))},calendar);
 const saved=()=>p.evaluate(()=>window.__store.doc.settings.calendar);
 const shot=async n=>{await p.waitForTimeout(500);await p.screenshot({path:'test/dates-'+n+'.png'})};
 await p.evaluate(()=>{for(const id of ['#cardbox','#editorbox'])document.querySelector(id).style.display='none'});
 // default: today and tomorrow, all calendars, unreachable ones do not hide the others
 await agenda.getByText('Besuch').waitFor();await agenda.getByText('Morgen').waitFor();await agenda.getByText('Biotonne').waitFor();
 await shot('day');
 await clock.click();const pick=sheet.locator('.tk-pick');if(!await pick.evaluate(e=>e.open))await pick.locator('summary').click();
 const under=sheet.locator('.tk-under');await under.scrollIntoViewIfNeeded();await shot('settings');
 await under.getByRole('button',{name:'Nur heute'}).click();await agenda.getByText('Biotonne').waitFor({state:'detached'});
 await under.getByRole('button',{name:'Heute und morgen'}).click();await agenda.getByText('Biotonne').waitFor();
 await under.locator('label',{hasText:'Müll'}).locator('input').uncheck();await agenda.getByText('Biotonne').waitFor({state:'detached'});
 await p.waitForFunction(()=>window.__store.doc.settings.calendar?.under,null,{timeout:6000});
 assert.ok(!(await saved()).under.includes('calendar.waste'));assert.equal((await saved()).entities,undefined,'the calendar window keeps all calendars');
 await under.getByRole('button',{name:'Nichts zeigen'}).click();await agenda.waitFor({state:'detached'});
 await p.waitForFunction(()=>window.__store.doc.settings.calendar?.show==='off',null,{timeout:6000});await p.keyboard.press('Escape');
 await doc({entities:['calendar.broken']});await agenda.getByText('Kalender nicht erreichbar').waitFor();
 await doc({entities:['calendar.waste'],show:'today'});await agenda.getByText('Heute keine Termine').waitFor();
 await doc({entities:[]});await agenda.waitFor({state:'detached'});
 // many events: at most three, and in the evening never over the menu
 await p.evaluate(()=>{const h=window.__hass,old=h.callWS.bind(h),now=new Date(),at=(d,t)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+d,t).toISOString();
  window.__hass={...h,async callWS(m){if(m.type!=='call_service')return old(m);return {response:{[m.target.entity_id]:{events:[1,2,3,4,5].map(n=>({start:at(n,8+n),end:at(n,9+n),summary:'Ein langer Termin mit vielen Wörtern '+n}))}}}}};window.__push()});
 await doc({entities:['calendar.family'],show:'next'});await agenda.getByText('+ 2 weitere').waitFor();
 for(const [w,h] of [[1280,900],[1280,800],[1280,744],[1024,768],[1920,1200]])for(const v of [1,2]){
  await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'}),[w,h]);
  await panel.locator('.tc-picker').click();await sheet.locator('.tc-choice').nth(v).click();await p.waitForTimeout(500);
  if(!await clock.isVisible())continue;
  const a=await clock.boundingBox(),n=await panel.locator('.tc-nav').boundingBox(),x=await panel.locator('.tc-head').boundingBox();
  assert.ok(a.y>=x.y+x.height-12&&a.y+a.height<=h&&(a.y+a.height<=n.y||a.x+a.width<=n.x),`events ${w}x${h} view ${v} ${JSON.stringify([a,n])}`);
  await shot((v===1?'day':'night')+'-'+w+'x'+h);
 }
 // level: for everybody, on this device only
 await p.evaluate(()=>{window.__hass={...window.__hass,user:{is_admin:false}};window.__push();window.__log.length=0});
 const q=()=>panel.locator('.np-view3d').first().evaluate(e=>e.__scene.quality);
 for(const [k,name] of [['low','Sparsam'],['high','Hoch'],['medium','Ausgewogen']]){
  await panel.locator('.tc-head button[aria-label="Menü"]').click();await sheet.getByRole('button',{name:/^Leistung/}).click();
  await sheet.locator(`[data-level=${k}]`).click();await p.waitForTimeout(400);
  assert.equal(await q(),k);assert.equal(await p.evaluate(()=>localStorage.getItem('fab3d:perf')),k);assert.equal(await sheet.locator(`[data-level=${k}]`).getAttribute('aria-pressed'),'true');
  if(k==='high')await shot('level');
  const rows=await sheet.locator('[data-level]').evaluateAll(e=>e.map(x=>x.getBoundingClientRect().left));assert.ok(rows.length===4&&rows.every(x=>x===rows[0]),'the levels stand below each other');
  await p.keyboard.press('Escape');await panel.locator('.tc-head button[aria-label="Menü"]').click();assert.match(await sheet.innerText(),new RegExp('Leistung\\s*'+name));await p.keyboard.press('Escape');
 }
 assert.ok(!await p.evaluate(()=>window.__log.includes('fab3d/save')),'nothing is saved for other devices');
 console.log('Events below the date and level checked');
}
