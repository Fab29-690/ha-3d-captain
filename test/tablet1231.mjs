import {vendor} from './vendor.mjs';
import {fixture,storeys} from './neutral.mjs';
import fs from 'node:fs'; import { chromium } from 'playwright';
const version=process.env.TABLET_VERSION||(process.env.CONNECT3?JSON.parse(fs.readFileSync('custom_components/fab3d/manifest.json')).version:'1.25.0');
// CHROME_PATH lets you use an installed Chrome instead of `npx playwright install chromium`
const launchOpts = (args) => ({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args });
const b = await chromium.launch(launchOpts(['--no-sandbox', '--allow-file-access-from-files', ...(process.env.GPU ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [])]));
const p = await b.newPage({ viewport: { width: 1300, height: 1300 } });
const errs = []; p.setDefaultTimeout(5000);
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });

p.on('pageerror', e=>console.error(e.stack?.slice(0,320)));
await p.route('**/*',async r=>{
 const url=new URL(r.request().url()), name=url.pathname;
 if(url.host!=='test.local')return r.abort();
 if(name==='/'){
  const doc=process.env.EMPTY?{plans:[]}:process.env.FLOORS?storeys(+process.env.FLOORS):fixture();
  let html=fs.readFileSync('test/ha.html','utf8').replace('window.__store = { doc,',()=> 'window.__store = { doc:'+JSON.stringify(doc)+',');
  if(process.env.EMPTY)html=html.replace('window.__fixtures = states;',`Object.assign(hass,{entities:{},areas:{},devices:{},floors:{},states:{},language:'en'});window.connectStates={fab3d:'loaded'};window.__fixtures={};`);
  return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
 }
 if(name==='/fab3d_static/version.json')return r.fulfill({json:{version}});
 if(name==='/ha-stub.js')return r.fulfill({path:(process.env.CONNECT3?'.':'release-'+version)+'/custom_components/fab3d/frontend/fab3d.js',contentType:'application/javascript'});
 if(name.startsWith('/fab3d_static/vendor/'))return vendor(r,name);
 return r.fulfill({status:204});
});
await p.addInitScript(()=>{
 window.__rules={rules:{living:{mode:'test',plans:[],contacts:[],covers:[]},sleep:{mode:'test',plans:[],contacts:[],covers:[]}},revision:'a',
 status:{living:'Fahrpause · 12 min',sleep:'Außerhalb der Öffnungszeit oder baldige Schließung'},
 history:[{group:'living',mode:'test',at:Math.floor(Date.now()/1000)-1080,text:'Fahrpause · 30 min'},
 {group:'living',mode:'test',at:Math.floor(Date.now()/1000)-1110,text:'Steuerung neu gestartet',restart:true},
 ...Array.from({length:12},(_,i)=>({group:'living',mode:'test',at:Math.floor(Date.now()/1000)-1300-i*120,text:i%2?'Position beibehalten':'Bedarf prüfen'}))]};
});
await p.addInitScript(()=>{window.connectStates={fab3d:'loaded',shutter_captain:'loaded',heating_captain:'loaded',light_captain:'loaded'}}); await p.goto('http://test.local/');

await p.waitForFunction(() => window.__ready);
await p.waitForTimeout(800);
const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { process.exitCode = 1; console.log('FAIL', name, e.message.split('\n')[0]); } };
const panel = p.locator('fab3d-panel'), card = p.locator('fab3d-card');
if(process.env.CONNECT3_UI){await (await import('./connect3-ui.mjs')).testConnect(p,panel);console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(process.env.EMPTY){
 await panel.locator('.tc-head').waitFor();
 await panel.locator('.tc-head button[aria-label="Menu"]').click();
 console.log(await panel.locator('.tc-sheet').innerText());await panel.locator('.tc-sheet').getByText(/Einstellungen|Settings/).click();
 await panel.locator('.np-settings [data-page=items]').click();
 await panel.locator('.cv-panel strong').getByText('0 von 0 Treffern sichtbar').or(panel.locator('.cv-panel strong',{hasText:'0 von 0'})).first().waitFor();
 if(await panel.locator('.tc-rooms button').count()||await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:'))))throw Error('Unexpected demo data or service call');
 console.log('Empty English host without Captain extensions',errs);await b.close();process.exit(errs.length?1:0);
}
const mode={async selectOption(value){
 const classic=panel.locator('select.tc-select');
 if(await classic.isVisible())return classic.selectOption(value);
 await (await import('./floors.mjs')).leaveRoom(panel);
 await panel.locator('.tc-picker').click();
 await panel.locator('.tc-sheet').getByRole('button',{name:{plan:'Raumplan',day:'Wohnatelier',night:'Abendmodus',classic:'Klassische Ansicht',auto:'Automatisch'}[value]}).click();
}};
async function shot(name){
 await p.waitForTimeout(1400);
 await p.screenshot({path:'test/'+name+'.png',clip:{x:0,y:0,width:1200,height:800}});
}
await p.evaluate(()=>{for(const [id,temp] of Object.entries({wohnzimmer:22.7,kuche:20.5,schlafzimmer:20.1,badezimmer:19.5})){const entity_id='sensor.demo_'+id;window.__fixtures[entity_id]={entity_id,state:String(temp),attributes:{device_class:'temperature',unit_of_measurement:'°C'}};window.__hass.entities[entity_id]={entity_id,area_id:id}}window.__hass={...window.__hass,entities:{...window.__hass.entities}};window.__push()})
console.log(await panel.locator('.np-app').getAttribute('class'));
await p.evaluate(()=>{
 for(const id of ['climate.test','cover.wohnzimmer','light.wohnzimmer']){
  window.__hass.entities[id]={entity_id:id,area_id:'wohnzimmer'};
 }
 window.__hass={...window.__hass,entities:{...window.__hass.entities}};
 window.__push();
});
if(process.env.BOARD){await (await import('./board.mjs')).check(p,panel);console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(process.env.TWIN){await (await import('./twin-ui.mjs')).testTwin(p,panel); console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(process.env.MUSIC){await (await import('./music.mjs')).check(p,panel); console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(process.env.VISIBILITY){await (await import('./visibility.mjs')).check(p,panel); console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(['1.23.4','1.24.0','1.24.1','1.25.0','1.27.0','1.28.0','1.28.1','1.29.0','1.30.0','1.31.0','1.32.0','1.32.1','1.33.0','1.34.0','1.35.0','1.36.0','1.37.0','1.37.1','1.38.0','1.38.2','1.38.3','1.38.4','1.39.0','1.39.1','1.40.0'].includes(version)&&process.env.PHONE){await (await import('./phone.mjs')).check(p,panel); console.log(errs);await b.close();process.exit(errs.length?1:0)}
if(version==='1.23.3'||['1.23.4','1.24.0','1.24.1','1.25.0','1.27.0','1.28.0','1.28.1','1.29.0','1.30.0','1.31.0','1.32.0','1.32.1','1.33.0','1.34.0','1.35.0','1.36.0','1.37.0','1.37.1','1.38.0','1.38.2','1.38.3','1.38.4','1.39.0','1.39.1','1.40.0'].includes(version)){
 const setCovers=async values=>p.evaluate(values=>{
  window.__store.doc.plans[0].openings.filter(o=>o.cover).forEach(({cover},i)=>{
   const pos=values[i%values.length];
   window.__fixtures[cover]={entity_id:cover,state:pos===null?'unavailable':pos===0?'closed':'open',attributes:{current_position:pos,device_class:'shutter'}};
  });
  window.__fixtures['sun.sun']={entity_id:'sun.sun',state:'above_horizon',attributes:{elevation:39,azimuth:170}};
  window.__push();
 },values);
 const toggle=async()=>{
  await panel.locator('.tc-head button[aria-label="Menü"]').click();
  await panel.getByRole('button',{name:/Rollladenpositionen/}).click();
 };
 await setCovers([100]);await shot('fenster-offen');
 await setCovers([50]);await shot('fenster-halb');
 await setCovers([0]);await shot('fenster-zu');
 await setCovers([50,100,0,35,null]);await toggle();await shot('positionen');
 const labels=await panel.locator('.tc-position:visible').allTextContents();
 if(labels.sort().join()!==['50 %','100 %','0 %','35 %','?'].sort().join())throw Error('Label mismatch '+labels);
 const control=panel.locator('.tc-window-key');
 await control.click();
 if(await panel.locator('.tc-position:visible').count())throw Error('Labels visible');
 await p.mouse.move(600,415);
 for(let i=0;i<15;i++)await p.mouse.wheel(0,-100);
 await shot('fenster-detail');
 await panel.locator('.tc-logo').click();
 await setCovers([100,50,0,35,100]);
}
await shot('day');
await panel.locator('.tc-head button[aria-label="Menü"]').click();
await panel.locator('.tc-sheet button',{hasText:/Captain Connect.*Testlauf/}).click();
await panel.locator('.tc-group',{hasText:'Fahrpause'}).waitFor();
await shot('status');
if(version!=='1.23.1'){
 await panel.getByText('Verlauf',{exact:true}).click();
 await panel.getByText('Steuerung neu gestartet',{exact:true}).waitFor();
 await shot('verlauf');
 await panel.locator('.tc-history button').click();
 if(await panel.locator('.tc-history article').count()!==14)throw Error('History pagination');
}
await p.keyboard.press('Escape');
for(const [name,value] of [['Licht','1 an'],['Klima',['1.23.4','1.24.0','1.24.1','1.25.0','1.27.0','1.28.0','1.28.1','1.29.0','1.30.0','1.31.0','1.32.0','1.32.1','1.33.0','1.34.0','1.35.0','1.36.0','1.37.0','1.37.1','1.38.0','1.38.2','1.38.3','1.38.4','1.39.0','1.39.1','1.40.0'].includes(version)?'Soll 22°':'Ziel 22°'],['Rollläden','60 % offen']]){
 await panel.getByRole('button',{name,exact:true}).click();
 await panel.locator('.tc-device',{hasText:value}).waitFor();
 if(name==='Klima')await shot('klima');
 await p.keyboard.press('Escape');
}
if(await p.evaluate(()=>window.__log.some(x=>x.startsWith('svc:'))))throw Error('Unexpected service call');
await panel.locator('.tc-picker').click();
await shot('ansichten');
await p.keyboard.press('Escape');
const menu=panel.locator('.tc-head button[aria-label="Menü"]');
await menu.click();
await panel.getByText('Vollbild starten',{exact:true}).click();
await p.waitForFunction(()=>!!document.fullscreenElement);
await menu.click();
await panel.getByText('Vollbild beenden',{exact:true}).click();
await p.waitForFunction(()=>!document.fullscreenElement);
await p.evaluate(()=>{window.__hass.states['sun.sun'].state='below_horizon';window.__push()});
await panel.locator('.tc-night').waitFor();
await shot('night');
await p.evaluate(()=>{
 const lamp=window.__fixtures['light.wohnzimmer'];
 window.__fixtures['light.wohnzimmer']={...lamp,state:'off'};
 window.__push();
});
await shot('nacht-ohne-licht');
await p.evaluate(()=>{
 const lamp=window.__fixtures['light.wohnzimmer'];
 window.__fixtures['light.wohnzimmer']={...lamp,state:'on'};
 window.__push();
});
await mode.selectOption('plan');
await shot('plan');
for(const w of [900,390]){
 await p.evaluate(w=>document.querySelector('#panelbox').style.width=w+'px',w);
 await p.waitForTimeout(450);
 if(await panel.locator('.tc-rooms').isVisible()!==(w>780))throw Error('Room list '+w);
 if(await panel.locator('.tc-head').evaluate(el=>el.scrollWidth>el.clientWidth))throw Error('Header overflow '+w);
 await menu.click();
 await panel.locator('.tc-sheet').getByRole('button',{name:/Räume/}).click();
 await panel.locator('.tc-sheet button',{hasText:'Wohnzimmer'}).waitFor();
 await p.keyboard.press('Escape');
}
await p.evaluate(()=>document.querySelector('#panelbox').style.width='1200px');
await panel.locator('.tc-rooms button').first().click();
await panel.locator('.fx-room').waitFor();
await shot('selected');
await mode.selectOption('day');
await panel.getByRole('button',{name:'Klima',exact:true}).click()
await panel.locator('.tc-sheet button',{hasText:'Wohnzimmer'}).click()
await panel.locator('.fx-room').waitFor();
await mode.selectOption('plan')
await p.reload()
await panel.locator('.tc-plan').waitFor()
await panel.locator('.tc-picker').click()
if(await panel.getByText('Klassische Ansicht').count())throw Error('Classic view still offered')
await p.keyboard.press('Escape')
await p.evaluate(()=>localStorage.setItem('fab3d:tablet-view','classic'))
await p.reload()
await panel.locator('.tc-day').waitFor()
await panel.locator('.tc-picker',{hasText:'Auto'}).waitFor()
await panel.locator('.tc-head button[aria-label="Menü"]').click();
await panel.locator('.tc-sheet').getByRole('button',{name:/Verbundene Plugins/}).click()
await panel.locator('.cc-dialog>div').filter({hasText:/Light Captain.*Geladen/}).first().waitFor(); await panel.getByText('Automatik im Hintergrund').click()
await panel.getByLabel('Betrieb').waitFor()
if(version!=='1.23.1'){
 await panel.getByText('Entscheidungsprotokoll',{exact:true}).click();
 await panel.getByText('Fahrpause begonnen · 30 min',{exact:true}).waitFor();
 await panel.getByRole('combobox',{name:'Gruppe',exact:true}).selectOption('sleep');
 await panel.getByText('Entscheidungsprotokoll',{exact:true}).click();
 await panel.getByText('Noch keine Einträge für diese Gruppe.').waitFor();
}
await p.keyboard.press('Escape');
await panel.locator('.tc-head button[aria-label="Menü"]').click();
await panel.locator('.tc-sheet').getByText('Editor',{exact:true}).click()
await panel.locator('.fx-tabs').waitFor()
if(await panel.locator('.fx-tabs').getByText('Erweiterungen').count()||await panel.locator('.fx-top .cc-trigger').count())throw Error('Old header entries')
await panel.locator('.fx-tabs button',{hasText:'3D'}).click()
await panel.locator('.tc-day').waitFor()
console.log('Tablet navigation, connect, persistence and editor checked',errs.slice(0,3));if(errs.length)process.exitCode=1;await b.close()
