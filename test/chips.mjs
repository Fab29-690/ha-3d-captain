// Status chips on a phone: nothing may be cut off. BOARD=chips
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
import {sharp} from '../src/Look.js';
export async function chips(p,panel){
 p.setDefaultTimeout(20000);
 const set=list=>p.evaluate(list=>{
  const add=(id,state,attributes={})=>{window.__fixtures[id]={entity_id:id,state,attributes};window.__hass.entities[id]={entity_id:id}};
  add('sensor.c0','45',{friendly_name:'Waschmaschine',unit_of_measurement:'%'});add('sensor.c1','1.8',{friendly_name:'Außen',unit_of_measurement:'°C'});
  add('switch.c2','off',{friendly_name:'Kaffeemaschine'});add('lock.c3','locked',{friendly_name:'Haustür'});add('binary_sensor.c4','on',{friendly_name:'Post ist da'});
  add('sensor.c5','1240',{friendly_name:'Stromverbrauch der ganzen Wohnung',unit_of_measurement:'W'});add('light.c6','on',{friendly_name:'Flurlicht'});add('sensor.c7','54',{friendly_name:'Luftfeuchtigkeit',unit_of_measurement:'%'});
  const s=window.__store;s.doc.settings.statusChips=list;s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}));window.__push();window.__log.length=0;
 },list);
 await p.evaluate(()=>{window.__fixtures['weather.home']={entity_id:'weather.home',state:'cloudy',attributes:{friendly_name:'Home',temperature:5.5,temperature_unit:'°C',supported_features:0}};const d=window.__store.doc;d.settings={...d.settings,addon:{...d.settings.addon,weather:{entity:'weather.home'}}}});
 const kinds=['value','value','control','control','warn','value','control','value'],ids=['sensor.c0','sensor.c1','switch.c2','lock.c3','binary_sensor.c4','sensor.c5','light.c6','sensor.c7'];
 const list=n=>ids.slice(0,n).map((entity,i)=>({id:'c'+i,kind:kinds[i],entity,...i===1?{place:'clock'}:{}}));
 const measure=()=>panel.evaluate(el=>{
  const r=el.shadowRoot,strip=r.querySelector('.tk-strip'),w=r.querySelector('.tc').getBoundingClientRect(),view=r.querySelector('.np-view3d').getBoundingClientRect(),s=strip.getBoundingClientRect();
  return {w:w.width,strip:[s.top,s.bottom].map(Math.round),view:Math.round(view.top),chips:[...strip.querySelectorAll('.fx-schip')].filter(c=>c.getClientRects().length).map(c=>{const b=c.getBoundingClientRect(),t=[...c.querySelectorAll('span,b')];return {text:c.innerText.replace(/\s+/g,' '),x:Math.round(b.left-w.left),r:Math.round(b.right-w.left),y:Math.round(b.top),b:Math.round(b.bottom),h:Math.round(b.height),cut:t.some(e=>e.scrollWidth>e.clientWidth+1)}})};
 });
 const strict=!process.env.SEE;
 for(const n of (process.env.N||'2,5,8').split(',').map(Number))for(const [w,h] of [[360,740],[390,844],[430,932],[844,390],[667,375],[1024,768]])for(const v of ['day','night','plan']){
  if(process.env.SEE&&v!=='day'&&n!==5)continue;
  await size(p,w,h);await set(list(n));await view(p,panel,v);await p.waitForTimeout(700);
  const m=await measure();await p.screenshot({path:`test/chips-${n}-${w}-${v}.png`});
  if(!strict){console.log(n,w,v,JSON.stringify(m));continue}
  const at=`${n} chips ${w}x${h} ${v} `+JSON.stringify(m);
  const more=m.chips.find(c=>/^\+\d+$/.test(c.text)),rows=new Set(m.chips.map(c=>c.y)).size;
  if(n===2&&w<h)assert.ok(!more,'few chips are all there: '+at);
  assert.ok(m.chips.length-!!more+(more?+more.text:0)>=n,'none is missing: '+at);assert.ok(rows<=(w<h&&w<=780?2:1),at);
  if(n>=5)assert.ok(m.chips.some(c=>c.text.includes('Post ist da')),'the alert is in view: '+at);
  for(const c of m.chips){assert.ok(c.x>=0&&c.r<=m.w&&c.h>=36,'inside the screen: '+at);assert.ok(!c.cut||w>h&&c.text.includes('ganzen Wohnung'),'whole text: '+at)}
  assert.ok(m.view>=m.strip[1]-2||w>h,'the picture starts below: '+at);
 }
 // sharp on phones at every level, unchanged on tablets
 const box=(clientWidth,clientHeight)=>({clientWidth,clientHeight});
 assert.ok(sharp('low',box(402,650),3)>=1.9);assert.equal(sharp('low',box(402,650),1),1);assert.equal(sharp('low',box(1280,800),2),1);assert.equal(sharp('medium',box(1280,800),2),1.25);assert.equal(sharp('high',box(1920,1080),3),2);
 const cdp=await p.context().newCDPSession(p);await set(list(3));await size(p,402,790);await view(p,panel,'day');await p.waitForTimeout(700);await p.screenshot({path:'test/chips-sky-day.png'});await view(p,panel,'night');await size(p,402,790);
 await cdp.send('Emulation.setDeviceMetricsOverride',{width:402,height:790,deviceScaleFactor:3,mobile:true});
 const ratio=await panel.evaluate(async el=>{const s=el.shadowRoot.querySelector('.np-view3d').__scene;s.setQuality('low');await new Promise(r=>setTimeout(r,1500));return [s.renderer.getPixelRatio(),s.renderer.domElement.width/s.container.clientWidth]});
 console.log('ratio',ratio);assert.ok(ratio.every(r=>r>1.8));await p.waitForTimeout(800);await p.screenshot({path:'test/chips-phone.png'});
 await cdp.send('Emulation.clearDeviceMetricsOverride');await panel.evaluate(el=>el.shadowRoot.querySelector('.np-view3d').__scene.setQuality('high'));await set(list(8));
 // the rest opens with a tap and closes again, the picture stays where it is
 await size(p,390,844);await view(p,panel,'day');await p.waitForTimeout(700);const before=await measure();
 await panel.locator('.tk-more').click();await p.waitForTimeout(500);const all=await measure();await p.screenshot({path:'test/chips-open.png'});
 assert.equal(all.chips.length,10);assert.ok(all.chips.every(c=>!c.cut&&c.x>=0&&c.r<=390));assert.equal(all.view,before.view);
 await panel.locator('.tk-more',{hasText:'Weniger'}).click();await p.waitForTimeout(400);assert.deepEqual((await measure()).chips.map(c=>c.text),before.chips.map(c=>c.text));
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))));
 console.log('Chips checked');
}
