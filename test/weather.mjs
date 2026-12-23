// Weather: BOARD=weather. Sky in the 3D views, none in the plan, temperature button, sheet with forecast.
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
const prepare=p=>p.evaluate(()=>{
 const h=window.__hass,sub=h.connection.subscribeMessage;window.asked=[];window.ended=0;window.mode='ok';
 const at=n=>new Date(Date.now()+n*36e5).toISOString(),K=['cloudy','fog','rainy','pouring','snowy','partlycloudy','sunny','lightning-rainy'];
 const day=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return d.toISOString()};
 window.__hass={...h,connection:{...h.connection,subscribeMessage:async(cb,m)=>{
  if(m.type!=='weather/subscribe_forecast')return sub(cb,m);
  window.asked.push(m.entity_id+':'+m.forecast_type);if(window.mode==='fail')throw {code:'invalid'};
  setTimeout(()=>cb({type:m.forecast_type,forecast:m.forecast_type==='daily'?K.map((condition,i)=>({datetime:day(i),condition,temperature:4-i,templow:-1-i,precipitation:i*1.3})):Array.from({length:30},(_,i)=>({datetime:at(i),condition:i<4?'cloudy':K[i%8],temperature:1.6-i/5,precipitation:i<5?0:.4}))}),30);
  return ()=>{window.ended++}}}};
 window.setWeather=(state,sun,more={})=>{
  window.__fixtures['weather.b_home']={entity_id:'weather.b_home',state,attributes:{friendly_name:'Beispielort',temperature:1.8,temperature_unit:'°C',humidity:96,pressure:1013.4,pressure_unit:'hPa',wind_speed:3.7,wind_speed_unit:'km/h',wind_bearing:'O',visibility:12.1,visibility_unit:'km',uv_index:1,cloud_coverage:80,precipitation_unit:'mm',supported_features:3,attribution:'Beispieldienst',...more}};
  window.__fixtures['weather.a_other']={entity_id:'weather.a_other',state:'sunny',attributes:{friendly_name:'Andere Quelle',temperature:12,temperature_unit:'°C',supported_features:0}};
  window.__fixtures['sun.sun']={entity_id:'sun.sun',state:sun>0?'above_horizon':'below_horizon',attributes:{elevation:sun,azimuth:170,next_rising:at(9),next_setting:at(16)}};window.__push();
 };
 window.setWeather('cloudy',20);window.__store.doc.settings={...window.__store.doc.settings,addon:{weather:{entity:'weather.b_home'}}};
});
export async function weather(p,panel){
 await prepare(p);await p.evaluate(()=>{window.__store.rev++;window.__store.subs.forEach(f=>f({event:'updated',rev:window.__store.rev}))});await p.waitForTimeout(600);
 const chip=panel.locator('button.tc-weather'),sheet=panel.locator('.tc-sheet'),pic=n=>p.screenshot({path:`test/weather-${n}.png`});
 const sky=()=>panel.locator('.np-view3d>:first-child').evaluate(e=>e.closest('.np-view3d').querySelector('[data-sky]')?.dataset.sky||e.closest('.np-view3d').dataset.sky||'');
 await size(p,1280,800);
 if(await chip.count()===0)console.log(await panel.locator('.tc-head').innerText());
 assert.match(await chip.innerText(),/1,8° außen/);
 for(const v of ['day','night'])for(const [k,el] of [['sunny',35],['partlycloudy',20],['cloudy',20],['rainy',20],['fog',12],['snowy',15],['lightning-rainy',20],['sunny',1],['clear-night',-20],['cloudy',-20]]){
  if(!(await panel.locator('.np-app').getAttribute('class')).includes('tc-'+v))await view(p,panel,v);
  await p.evaluate(([k,el])=>window.setWeather(k,el,k==='sunny'||k==='clear-night'?{cloud_coverage:0}:{}),[k,el]);await p.waitForTimeout(350);
  assert.equal(await sky(),k+' '+(el<-2?'night':'day'),v);
  await pic(`${v}-${k}-${el}`);
 }
 await view(p,panel,'plan');assert.equal(await panel.locator('.np-app').getAttribute('data-sky'),null);await pic('plan');
 await p.evaluate(()=>window.setWeather('cloudy',20));
 // sheet
 await chip.click();await sheet.locator('.tw-days>div').first().waitFor();
 assert.deepEqual((await p.evaluate(()=>window.asked)).sort(),['weather.b_home:daily','weather.b_home:hourly']);
 const all=await sheet.innerText();
 for(const t of ['Bewölkt','1,8°','Beispielort','Heute','Morgen','Wind','3,7 km/h O','96 %','1.013 hPa','Sonnenaufgang','Niederschlag ab etwa','Beispieldienst'])assert.ok(all.includes(t)||all.includes(t.replace('3,7','4')),t+'\n'+all);
 assert.equal(await sheet.locator('.tw-days>div').count(),7);await p.waitForTimeout(300);await pic('sheet');
 await p.keyboard.press('Escape');await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>window.ended),2,'subscriptions end with the sheet');
 // menu entry, small screens
 for(const [w,h] of [[390,760],[844,390],[800,1280]]){
  await size(p,w,h);await panel.locator('.tc-head button[aria-label="Menü"]').click();await sheet.getByRole('button',{name:'Wetter',exact:true}).click();await sheet.locator('.tw-days>div').first().waitFor();await p.waitForTimeout(250);
  assert.ok(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no sideways scrolling '+w);await pic('sheet-'+w);await p.keyboard.press('Escape');
 }
 await size(p,1280,800);
 // source without forecast, failing source, missing source
 await chip.click();await sheet.locator('.tw-setup summary').click();await sheet.locator('.tw-setup select').selectOption('weather.a_other');await p.waitForTimeout(400);
 assert.match(await sheet.innerText(),/keine Vorhersage/);assert.match(await chip.innerText(),/12°/);
 await p.evaluate(()=>{window.mode='fail'});await sheet.locator('.tw-setup select').selectOption('weather.b_home');await sheet.locator('[role=alert]').first().waitFor();
 await p.evaluate(()=>{window.mode='ok'});await sheet.locator('[role=alert] button').first().click();await p.waitForTimeout(300);
 await sheet.locator('.tw-setup input').uncheck();await p.waitForFunction(()=>window.__store.doc.settings.addon?.weather?.band!==undefined,null,{timeout:6000});
 assert.equal(await p.evaluate(()=>window.__store.doc.settings.addon.weather.band),false);await p.keyboard.press('Escape');
 await p.evaluate(()=>window.setWeather('unavailable',20));await p.waitForTimeout(300);assert.equal(await chip.count(),0);
 // guests see the weather but cannot set it up
 await p.evaluate(()=>{window.setWeather('rainy',20);window.__hass={...window.__hass,user:{is_admin:false}};window.__push()});await p.waitForTimeout(400);
 await chip.click();await sheet.locator('.tw header').waitFor();assert.equal(await sheet.locator('.tw-setup').count(),0);assert.match(await sheet.innerText(),/Zurzeit fällt Niederschlag/);
 assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'no device was switched');
 console.log('Weather checked');
}
