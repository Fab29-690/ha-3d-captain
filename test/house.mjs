// House mode: choose, compare, leave it, edit. BOARD=house CONNECT3=1 node test/tablet1231.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
// Real symbols if @mdi/js is there, circles otherwise.
let icons={};try{icons={...createRequire(import.meta.url)('@mdi/js')}}catch{}
export async function house(p,panel){
 const sheet=panel.locator('.tc-sheet'),shot=async name=>{await p.waitForTimeout(700);await p.screenshot({path:'test/'+name+'.png'})};
 const requests=()=>p.evaluate(()=>window.houseCalls.filter(m=>Object.keys(m).length>1));
 const menu=async()=>{await panel.locator('.tc-head button[aria-label="Menü"]').click()};
 // Without the integration there is neither an entry nor a chip.
 await menu();assert.equal(await sheet.getByText('Hausmodus').count(),0);await p.keyboard.press('Escape');
 await p.evaluate(paths=>{
  if(!customElements.get('ha-icon'))customElements.define('ha-icon',class extends HTMLElement{static observedAttributes=['icon'];connectedCallback(){this.draw()}attributeChangedCallback(){this.draw()}
   draw(){const d=paths[(this.getAttribute('icon')||'').replace(/[:-](.)/g,(_,c)=>c.toUpperCase())]||'M12 4a8 8 0 100 16 8 8 0 000-16zm0 2a6 6 0 110 12 6 6 0 010-12z';
    this.innerHTML='<svg width="1em" height="1em" viewBox="0 0 24 24" style="font-size:var(--mdc-icon-size)"><path fill="currentColor" d="'+d+'"/></svg>'}});
  const m=(id,icon)=>({id,name:null,icon:'mdi:'+icon,base:id,off:false}),id='select.hausmodus';
  const kept=new Set(),pending=new Set(),plug={heating_captain:['komfort','Komfort',['home','away','guests','vacation_home']],light_captain:['mixed',null,null],shutter_captain:['vacation',null,['vacation_home','vacation_away']]};
  const state=window.house={modes:[m('home','home-account'),m('away','home-export-outline'),m('vacation_home','palm-tree'),m('vacation_away','airplane'),m('guests','account-group'),m('homeoffice','laptop')],active:null,share:false,entity_id:id};
  window.houseCalls=[];
  const follows=window.houseFollows=new Set(['heating_captain']);
  // The plugin changes itself a moment after it was asked.
  const target={heating_captain:['komfort','Komfort',['home','away','guests','vacation_home']],light_captain:['normal','Normal',['home','vacation_home']],shutter_captain:['regular',null,['home','away','guests','homeoffice']]};
  window.houseManual=(id,row)=>{plug[id]=row};
  const entity=()=>{const c=state.modes.find(x=>x.id===state.active);window.__fixtures[id]={entity_id:id,state:c?c.name||c.id:'unknown',attributes:{options:state.modes.filter(x=>!x.off).map(x=>x.name||x.id)}};window.__push()};
  window.houseSelect=x=>{state.active=x;state.back=null;kept.clear();entity()};
  const answer=()=>{const c=state.modes.find(x=>x.id===state.active);
   return structuredClone({...state,partners:Object.entries(plug).map(([plugin_id,[mode,name,fits]])=>{
    const sig=(plugin_id+'0123456789abcdef').slice(0,16),asks=c&&state.share,bad=asks&&fits&&!fits.includes(c.base);
    return {plugin_id,mode,name,follows:follows.has(plugin_id),status:!asks?'reported':!fits?'unknown':!bad?'ok':pending.has(sig)?'changing':kept.has(sig)?'kept':'different',...(state.back&&plugin_id==='heating_captain'&&follows.has(plugin_id)&&mode==='urlaub'?{returns:true,start:'2027-01-03T07:15',started:false}:{}),...(bad?{signature:sig,accepted_by:kept.has(sig)?'fab3d':null}:{})}})})};
  const h=window.__hass,call=h.callWS.bind(h);
  window.__hass={...h,async callWS(q){
   if(!q.type.startsWith('fab3d/house'))return call(q);
   window.houseCalls.push(q);
   if(q.type==='fab3d/house_edit'&&!window.__hass.user?.is_admin)throw {code:'unauthorized'};
   if(q.select)window.houseSelect(q.select);
   if('until' in q){if(q.until&&q.until<'2027')throw {code:'until'};state.back=q.until}
   if(q.accept)kept[q.accept.accepted?'add':'delete'](q.accept.signature);
   if(q.adopt){pending.add(q.adopt);setTimeout(()=>{pending.delete(q.adopt);const id=Object.keys(plug).find(k=>q.adopt===(k+'0123456789abcdef').slice(0,16));plug[id]=target[id]},900)}
   if('share' in q)state.share=q.share;
   if(q.off)state.modes.forEach(x=>{x.off=q.off.includes(x.id)});
   if(q.remove)state.modes=state.modes.filter(x=>x.id!==q.remove);
   if(q.mode){
    if(state.modes.some(x=>x.id!==q.mode.id&&x.name===q.mode.name))throw {code:'double'};
    const old=state.modes.find(x=>x.id===q.mode.id);
    if(old)Object.assign(old,q.mode);else state.modes.push({off:false,...q.mode,id:'mode_'+state.modes.length});
   }
   entity();
   return answer();
  }};
  window.__push();
 },icons);
 // Before a mode is chosen the chip already offers it and shows what the others are set to.
 const chip=panel.locator('.hm-chip');
 await menu();await p.keyboard.press('Escape');
 await chip.getByText('Hausmodus wählen').waitFor();
 assert.match(await chip.getAttribute('aria-label'),/Hausmodus: Noch nicht gewählt · Heizung: Komfort · Licht: .* · Rollläden: Urlaub/);
 await chip.click();await sheet.locator('.hm-partner',{hasText:'Heizung · Komfort'}).waitFor();
 assert.equal(await sheet.locator('.hm-differs').count(),0);await shot('house-start');await p.keyboard.press('Escape');
 // choose
 await menu();
 await sheet.getByRole('button',{name:/Hausmodus.*Noch nicht gewählt/}).waitFor({timeout:3000}).catch(async()=>{await p.keyboard.press('Escape');await menu()});
 await sheet.getByRole('button',{name:/Hausmodus/}).click();
 assert.equal(await sheet.getByRole('radio').count(),6);
 await sheet.getByRole('checkbox',{name:/abgleichen/}).click();
 await sheet.getByText('Wähle zuerst einen Modus.').waitFor();
 await sheet.getByRole('radio',{name:'Anwesend'}).click();
 await sheet.locator('[role=radio][aria-checked=true]',{hasText:'Anwesend'}).waitFor();
 // compare
 await sheet.getByText('Haus steht auf Anwesend, Rollläden auf Urlaub.').waitFor();
 await sheet.getByText('Dieser Modus lässt sich nicht vergleichen.').waitFor();
 await sheet.locator('.hm-partner',{hasText:'Heizung · Komfort'}).getByText('passt · folgt dem Hausmodus').waitFor();
 await sheet.getByText(/schalte es dort unter Captain Connect → Hausmodus ein/).waitFor();
 assert.equal(await panel.locator('.hm-chip .hm-count').innerText(),'1');
 await shot('house-differs');
 await sheet.getByRole('button',{name:'So lassen'}).click();
 await sheet.getByText('bleibt so').waitFor();
 assert.equal(await panel.locator('.hm-count').count(),0);
 await sheet.getByRole('button',{name:'Wieder melden'}).click();
 await sheet.getByRole('button',{name:'So lassen'}).waitFor();
 // adopt: only a plugin that follows offers it, and only while it differs
 assert.equal(await sheet.getByRole('button',{name:/Übernehmen/}).count(),0);
 await p.evaluate(()=>{for(const id of ['light_captain','shutter_captain'])window.houseFollows.add(id);
  window.houseManual('heating_captain',['urlaub','Urlaub',['vacation_away']]);window.houseManual('light_captain',['guests','Gäste',['guests']])});
 await sheet.getByRole('radio',{name:'Homeoffice'}).click();
 await sheet.getByRole('radio',{name:'Anwesend'}).click();
 await sheet.getByText('Haus steht auf Anwesend, Heizung auf Urlaub.').waitFor();
 assert.equal(await panel.locator('.hm-count').innerText(),'3');
 await shot('house-take');
 for(const name of ['Heizung','Licht','Rollläden'])await sheet.getByRole('button',{name:`Übernehmen: ${name} auf Anwesend umstellen`}).click();
 await sheet.getByText('wird umgestellt').first().waitFor();
 await sheet.locator('.hm-partner',{hasText:'Rollläden · Normalbetrieb'}).getByText('passt').waitFor({timeout:6000});
 for(const text of ['Heizung · Komfort','Licht · Normal'])await sheet.locator('.hm-partner',{hasText:text}).getByText('passt').waitFor();
 assert.equal(await panel.locator('.hm-count').count(),0);
 assert.equal((await requests()).filter(m=>m.adopt).length,3);
 await p.evaluate(()=>{window.houseFollows.delete('light_captain');window.houseFollows.delete('shutter_captain');window.houseManual('light_captain',['mixed',null,null]);window.houseManual('shutter_captain',['vacation',null,['vacation_home','vacation_away']])});
 // edit
 await sheet.getByRole('button',{name:'Bearbeiten'}).click();
 assert.ok(await sheet.getByRole('checkbox',{name:/Anwesend/}).isDisabled(),'the active mode stays visible');
 await sheet.getByRole('checkbox',{name:'Homeoffice'}).click();
 await sheet.getByRole('button',{name:/Eigener Modus/}).click();
 await sheet.getByLabel('Name').fill('<b>Putztag</b>');
 await sheet.getByLabel('Verhält sich').selectOption('away');
 await sheet.getByRole('button',{name:'broom'}).click();
 await shot('house-edit');
 await sheet.getByRole('button',{name:'Speichern'}).click();
 await sheet.getByRole('button',{name:/<b>Putztag/}).waitFor();
 await sheet.getByRole('button',{name:/Eigener Modus/}).click();
 await sheet.getByLabel('Name').fill('<b>Putztag</b>');
 await sheet.getByRole('button',{name:'Speichern'}).click();
 await sheet.getByRole('alert').getByText('Diesen Namen gibt es schon.').waitFor();
 await sheet.getByRole('button',{name:'Abbrechen'}).click();
 await sheet.getByRole('button',{name:'Fertig'}).click();
 assert.equal(await sheet.getByRole('radio').count(),6);
 await sheet.getByRole('radio',{name:/Putztag/}).click();
 await sheet.getByText('Haus steht auf <b>Putztag</b>, Rollläden auf Urlaub.').waitFor();
 await shot('house-own');
 await p.keyboard.press('Escape');
 // an automation or another screen changes the mode
 await p.evaluate(()=>window.houseSelect('vacation_away'));
 await panel.locator('.hm-chip',{hasText:'Verreist'}).waitFor();
 assert.equal((await panel.locator('.hm-chip').innerText()).replace(/\s+/g,' ').trim(),'Verreist 1','only the whole house, the others after opening');
 await shot('house-chip');
 // return: entered next to the mode, the heating answers when it starts
 await panel.locator('.hm-chip').click();
 await sheet.getByText('Wann kommst du zurück?').waitFor();
 const day=sheet.getByLabel('Tag der Rückkehr'),store=sheet.getByRole('button',{name:'Speichern'});
 assert.ok(await store.isDisabled(),'a day is needed');
 await day.fill('2026-01-03');await store.click();
 await sheet.getByRole('alert').getByText('Die Rückkehr muss in der Zukunft liegen').waitFor();
 await day.fill('2027-01-03');await store.click();
 await sheet.getByText('Die Heizung steht gerade nicht auf Urlaub und heizt deshalb nicht eigens vor.').waitFor();
 await p.evaluate(()=>{window.houseManual('heating_captain',['urlaub','Urlaub',['vacation_away']])});
 await p.keyboard.press('Escape');await panel.locator('.hm-chip',{hasText:'Verreist · bis 3.1.'}).click();
 await sheet.getByText('Rückkehr: So., 3. Jan., 18:00').waitFor();
 await sheet.getByText('Die Heizung fängt voraussichtlich am So., 3. Jan., 07:15 Uhr an zu heizen.').waitFor();
 await sheet.getByText('Zu dieser Zeit steht das Haus von selbst wieder auf „Anwesend“.').waitFor();
 assert.ok(await store.isDisabled(),'nothing changed');
 await shot('house-return');await p.keyboard.press('Escape');
 await menu();await sheet.getByRole('button',{name:/Hausmodus.*Verreist · bis 3.1./}).waitFor();await p.keyboard.press('Escape');
 await p.evaluate(()=>window.houseManual('heating_captain',['komfort','Komfort',['home','away','guests','vacation_home']]));
 // sizes and views
 for(const [w,h] of [[1280,800],[800,1280],[390,760]]){
  await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'}),[w,h]);await p.waitForTimeout(400);
  assert.ok(!await panel.locator('.tc-head').evaluate(el=>el.scrollWidth>el.clientWidth),'header '+w);
  await panel.locator('.hm-chip').click();await sheet.getByRole('radio').first().waitFor();
  assert.ok(!await sheet.evaluate(el=>el.scrollWidth>el.clientWidth),'sheet '+w);
  for(const box of await sheet.locator('.hm button').all())assert.ok((await box.boundingBox()).height>=43,'touch size');
  await shot('house-w'+w);await p.keyboard.press('Escape');
 }
 // everyone chooses and answers, administrators edit
 await p.evaluate(()=>{window.__hass={...window.__hass,user:{is_admin:false}};window.houseSelect('home')});
 await panel.locator('.hm-chip',{hasText:'Anwesend'}).click();
 await sheet.getByRole('button',{name:'So lassen'}).click();await sheet.getByText('bleibt so').waitFor();
 assert.equal(await sheet.getByRole('button',{name:'Bearbeiten'}).count(),0);
 await sheet.getByRole('radio',{name:'Gäste'}).click();await sheet.locator('[aria-checked=true]',{hasText:'Gäste'}).waitFor();
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{window.__hass={...window.__hass,language:'en'};window.__push()});
 await panel.locator('.hm-chip',{hasText:'Guests'}).click();await sheet.getByText('The house is set to Guests, Shutters to Vacation.').waitFor();
 const sent=await requests();
 assert.deepEqual(sent.filter(m=>'until' in m).map(m=>m.until),['2026-01-03T18:00','2027-01-03T18:00']);
 assert.deepEqual(sent.filter(m=>m.mode).map(m=>m.mode)[0],{name:'<b>Putztag</b>',icon:'mdi:broom',base:'away'});
 assert.deepEqual(sent.find(m=>m.off).off,['homeoffice']);
 assert.ok(!await p.evaluate(()=>window.__log.some(x=>x.startsWith('svc:')||x==='fab3d/save')),'no device, no plan');
 console.log('House mode chosen, compared, answered and edited');
}
