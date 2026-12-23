// Values of entities must never run as script, and remote commands must never change what is stored.
import {vendor} from './vendor.mjs'; import fs from 'node:fs'; import {chromium} from 'playwright';
const X=t=>`<img src=x onerror="(window.__xss=window.__xss||[]).push('${t}')">`;
const sensor=(id,device_class,state,unit_of_measurement)=>({entity_id:id,state,attributes:{device_class,unit_of_measurement}});
const cases={
 'unit of a temperature sensor':{drop:['climate.wz'],add:[sensor('sensor.temp_wz','temperature','21.4',X(1))]},
 'unit of a thermostat':{add:[{entity_id:'climate.wz',state:'heat',attributes:{current_temperature:21,temperature:22,temperature_unit:X(2)}}]},
 'unit of a humidity sensor':{settings:{heatmap:'humidity'},add:[sensor('sensor.hum','humidity','50',X(3))]},
 'unit of a CO2 sensor':{settings:{heatmap:'carbon_dioxide'},add:[sensor('sensor.co2','carbon_dioxide','600',X(4))]},
 'temperature map':{settings:{heatmap:'temperature'},add:[{entity_id:'climate.wz',state:'heat',attributes:{current_temperature:21,temperature:22,temperature_unit:X(5)}}]},
 'names of all entities':{name:X(6)},
};
const version=JSON.parse(fs.readFileSync('custom_components/fab3d/manifest.json','utf8')).version;
const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
async function open(change,cards){
 const p=await b.newPage({viewport:{width:1300,height:1300}});
 p.on('pageerror',e=>{console.log('PAGEERROR',e.message);process.exitCode=1});
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),n=u.pathname;
  if(u.host!=='test.local')return r.abort();
  if(n==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync('test/ha.html','utf8').replace('<script type="module">',()=>`<script>(${change})(${JSON.stringify(cards)})</script><script type="module">`)});
  if(n==='/ha-stub.js')return r.fulfill({path:'custom_components/fab3d/frontend/fab3d.js',contentType:'application/javascript'});
  if(n==='/fab3d_static/version.json')return r.fulfill({json:{version}});
  if(n.startsWith('/fab3d_static/vendor/'))return vendor(r,n);
  return r.fulfill({status:204});
 });
 await p.addInitScript(()=>{window.connectStates={fab3d:'loaded'}});
 await p.goto('http://test.local/');await p.waitForFunction(()=>window.__ready);
 await p.waitForFunction(()=>[...document.querySelector('fab3d-panel').shadowRoot.querySelectorAll('b')].some(x=>x.textContent==='Wohnzimmer'));
 await p.waitForTimeout(1500);
 return p;
}
const check=(ok,name,detail='')=>{console.log(ok?'ok  ':'FAIL',name,ok?'':detail);if(!ok)process.exitCode=1};
const inject=`c=>{const f=window.__fixtures,h=window.__hass;
 for(const id of c.drop||[]){delete f[id];delete h.entities[id]}
 for(const s of c.add||[]){f[s.entity_id]=s;h.entities[s.entity_id]={entity_id:s.entity_id,area_id:'wz'}}
 if(c.name)for(const s of Object.values(f))s.attributes.friendly_name=c.name;
 Object.assign(window.__store.doc.settings,c.settings)}`;
await Promise.all(Object.entries(cases).map(async([name,c])=>{
 const p=await open(inject,c);
 const r=await p.evaluate(()=>({ran:window.__xss||[],shown:['fab3d-panel','fab3d-card'].map(t=>document.querySelector(t).shadowRoot.innerHTML).join().includes('&lt;img')}));
 // The value has to be visible as text, otherwise the case would test nothing.
 check(!r.ran.length&&(c.name||r.shown),name,JSON.stringify(r));
 await p.close();
}));
{
 const p=await open(`()=>{const d=window.__store.doc,p=structuredClone(d.plans[0]);for(const r of p.rooms)r.name='Zweit '+r.name;d.plans.push({...p,id:'p2',name:'Zweit'})}`);
 const has=text=>p.waitForFunction(t=>[...document.querySelector('fab3d-panel').shadowRoot.querySelectorAll('b')].some(x=>x.textContent===t),text,{timeout:6000}).then(()=>true,()=>false);
 const stored=()=>p.evaluate(()=>({active:window.__store.doc.activePlan,style:window.__store.doc.settings.style,saves:window.__log.filter(x=>x==='fab3d/save').length}));
 const send=async ev=>{await p.evaluate(ev=>window.__store.subs.slice().forEach(f=>f({event:'command',...ev})),ev);await p.waitForTimeout(1500)};
 const before=await stored();
 await send({cmd:'show',plan:'Zweit'});check(await has('Zweit Wohnzimmer'),'show opens the other plan');
 await send({cmd:'show',plan:'Zuhause'});check(await has('Wohnzimmer'),'show goes back');
 await send({cmd:'show',plan:'Zweit'});await send({cmd:'ask',text:'style neon'});await p.waitForTimeout(4000); // saving takes a moment
 const after=await stored();
 check(JSON.stringify(after)===JSON.stringify(before),'remote commands store nothing',JSON.stringify([before,after]));
 // The person at the screen still chooses: first the plan that is stored already, then the other one.
 const pick=async name=>{await p.locator('fab3d-panel .tc-head button[aria-label="Menü"]').click();await p.locator('fab3d-panel .tc-sheet button',{hasText:'Grundriss'}).filter({hasText:name}).click();await p.waitForTimeout(3500);await p.keyboard.press('Escape')};
 await pick('Zuhause');check(await has('Wohnzimmer')&&(await stored()).active==='p1','choosing the stored plan ends the remote view');
 await pick('Zweit');check(await has('Zweit Wohnzimmer')&&(await stored()).active==='p2','choosing another plan is stored',JSON.stringify(await stored()));
 await p.close();
}
await b.close();
