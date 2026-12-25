// The example house in a simulated Home Assistant, German or English. All data is invented.
// import {open} from './showcase.mjs'; node test/showcase.mjs writes the pictures for the documentation.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {vendor} from './vendor.mjs';
import {demoPlan} from '../src/model.js';
import {DemoClient} from '../src/ha.js';
import {defs} from '../src/Furniture.js';
const version=JSON.parse(fs.readFileSync('custom_components/fab3d/manifest.json')).version;

const EN={'Demo-Haus':'Example house','Erdgeschoss':'Ground floor','Obergeschoss':'Upper floor',Wohnzimmer:'Living room','Küche':'Kitchen',Flur:'Hallway','Gäste-WC':'Guest toilet',Hauswirtschaft:'Utility room',Schlafzimmer:'Bedroom',Kinderzimmer:'Kids room',Bad:'Bathroom','Flur OG':'Landing','Büro':'Office',Garten:'Garden',
 'Wohnzimmer Decke':'Living room ceiling',Stehlampe:'Floor lamp','LED-Streifen TV':'LED strip TV','Küche Decke':'Kitchen ceiling','Kücheninsel':'Kitchen island',Nachttisch:'Bedside lamp',Gartenlicht:'Garden light',
 'Rollo Wohnzimmer':'Living room shutter','Rollo Küche':'Kitchen shutter','Rollo Schlafzimmer':'Bedroom shutter','Rollo Büro':'Office shutter','Haustür':'Front door','Terrassentür':'Patio door','Fenster Kinderzimmer':'Kids room window',
 'Heizung Wohnzimmer':'Living room heating','Heizung Bad':'Bathroom heating','Wärmepumpe':'Heat pump',Fernseher:'TV','Küchenradio':'Kitchen radio',Kaffeemaschine:'Coffee machine','Steckdose Schreibtisch':'Desk socket',
 'Kamera Haustür':'Front door camera','Türschloss':'Door lock',Kino:'Cinema','Gemütlich':'Cosy',Biotonne:'Organic waste','Restmüll':'Residual waste',Bio:'Organic',Briefkasten:'Mailbox',Waschmaschine:'Washing machine',Trockner:'Dryer','Pflegeleicht 40':'Easy care 40',Garage:'Garage',
 Abendessen:'Dinner with friends','Zahnarzt':'Dentist',Familie:'Family',Müllabfuhr:'Bin collection','Mein Tag':'My day',Filmabend:'Movie night','Alles hell':'All bright',Deckenlicht:'Ceiling light',Leselicht:'Reading light','Auto':'Car','Präsenz Wohnzimmer':'Living room presence','Präsenz Büro':'Office presence','Kühlschrank Tür':'Fridge door','Rauchmelder Küche':'Kitchen smoke detector','Bewegung Haustür':'Front door motion','Bewegung Flur':'Hallway motion','Auto lädt':'Car charging','Türklingel':'Doorbell',Wetter:'Weather','Tagesschau':'Evening news',Tage:'days'};
export const translate=(value,lang)=>lang==='de'?value:Array.isArray(value)?value.map(v=>translate(v,lang)):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,translate(v,lang)])):typeof value==='string'&&Object.hasOwn(EN,value)?EN[value]:value;

function model(lang){
 const plan=demoPlan(),client=new DemoClient();clearInterval(client._tick);
 const states=client.states,drop=(...ids)=>ids.forEach(id=>delete states[id]);
 const add=(id,state,attributes={})=>states[id]={entity_id:id,state,attributes,last_changed:new Date(Date.now()-18e5).toISOString()};
 // room trackers would let figures walk around, which is not needed in the pictures
 drop('sensor.anna_handy_area','sensor.ben_uhr_area','sensor.mia_handy_area','sensor.bello_halsband_area');
 const lamp=(id,on,rgb,bri)=>states['light.'+id]={...states['light.'+id],state:on?'on':'off',attributes:{...states['light.'+id].attributes,brightness:on?bri:null,rgb_color:on?rgb:null}};
 const warm=[255,196,130];
 lamp('wohnzimmer_decke',true,warm,190);lamp('wohnzimmer_stehlampe',true,[255,170,90],170);lamp('wohnzimmer_led',true,[255,140,60],160);lamp('kueche_insel',true,warm,190);lamp('kinderzimmer',true,[150,200,255],170);lamp('buero',true,[255,225,190],190);lamp('nachttisch',true,[255,150,70],110);
 states['sensor.pflanze_feuchte'].state='41';states['binary_sensor.terrassentuer'].state='off';states['binary_sensor.fenster_kinderzimmer'].state='off';
 states['cover.wohnzimmer'].attributes.current_position=100;
 for(const [id,name] of [['wohnzimmer','Heizung Wohnzimmer'],['bad','Heizung Bad']])states['climate.'+id].attributes.friendly_name=name;
 const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 add('sensor.waschmaschine','running',{friendly_name:'Waschmaschine',device_class:'enum'});
 add('cover.garage','open',{friendly_name:'Garage',device_class:'garage',supported_features:11,current_position:100});
 add('calendar.familie','off',{friendly_name:'Familie'});add('calendar.muell','off',{friendly_name:'Müllabfuhr'});
 add('scene.filmabend','unknown',{friendly_name:'Filmabend'});add('scene.alles_hell','unknown',{friendly_name:'Alles hell'});
 states['sensor.muell_bio'].state=day(1);
 states['weather.home']={...states['weather.home'],state:'partlycloudy',attributes:{friendly_name:'Wetter',temperature:9,temperature_unit:'°C',humidity:71,wind_speed:11,wind_speed_unit:'km/h',supported_features:3}};
 states['sun.sun'].attributes={elevation:34,azimuth:170};
 Object.assign(plan.furniture.find(f=>f.id==='f17'),{entity:'sensor.waschmaschine'});
 plan.furniture=plan.furniture.filter(f=>!['f20','f21','f22','f23','f3'].includes(f.id));
 const put=(id,kind,x,y,rot=0,extra={})=>{const d=defs[kind];if(!d)throw Error(kind);plan.furniture.push({id,floorId:'floor_eg',kind,x,y,rot,w:d.w,d:d.d,h:d.h,entity:'',...extra})};
 put('s1','garage',13.2,5.2,0,{entity:'cover.garage',roof:'open'});
 put('s2','suv',13.2,5.2,0,{color:'#2f6fae',entity:'device_tracker.auto',car:{soc:'sensor.auto_soc',range:'sensor.auto_reichweite'}});
 plan.garden=[['ga1','lawn',[[-3,-5],[17,-5],[17,11],[-3,11]]],['ga2','terrace',[[0,-3],[6,-3],[6,0],[0,0]]],['ga3','path',[[4.4,8],[5.6,8],[5.6,11],[4.4,11]]],['ga4','driveway',[[11.4,8],[15,8],[15,11],[11.4,11]]]].map(([id,kind,points])=>({id,floorId:'floor_eg',kind,points}));
 const by=(list,key)=>Object.fromEntries(list.map(x=>[x[key],x]));
 const doc={version:1,activePlan:plan.id,plans:[plan],templates:{},settings:{addon:{weather:{entity:'weather.home'}},calendar:{show:'soon'}}};
 return translate({doc,states,areas:by(client.areas,'area_id'),floors:by(client.floors,'floor_id'),entities:by(client.entities,'entity_id')},lang);
}

/** What the other Captains would answer. The field names are those of Captain Connect 3.1. */
function captains(lang){
 const areas=['wohnzimmer','kueche','schlafzimmer','bad','buero'];
 const at=new Date(Date.now()-4e4).toISOString();
 const partner=(plugin_id,plugin_version,capabilities)=>({plugin_id,plugin_version,connect_version:'3.1',status:'connected',capabilities,areas,last:at,entities:[]});
 return translate({
  partners:[partner('fab3d',version,['room.floor_area','room.height','window.area','window.azimuth','device.area']),
   partner('heating_captain','1.8.1',['room.temperature','heating.target','heating.demand']),
   partner('light_captain','1.0.2',['lighting.state','room.occupancy','room.illuminance']),
   partner('shutter_captain','4.10.0',['shutter.position','shutter.next_open','shutter.next_close','window.contact'])],
  capabilities:['room.floor_area','room.temperature','window.area','device.area'],areas,
  lights:{version:1,rooms:[{area_id:'wohnzimmer',floor_id:'eg',lights:['light.wohnzimmer_decke','light.wohnzimmer_stehlampe'],automation:'automatic',override:false,profile:'Mein Tag',unavailable:0,
   groups:[{id:'d',name:'Deckenlicht',kind:'ceiling',lights:['light.wohnzimmer_decke']},{id:'s',name:'Leselicht',kind:'floor',lights:['light.wohnzimmer_stehlampe']}]}],
   scenes:[{id:'film',name:'Filmabend',area_id:'wohnzimmer',active:false,entity_id:'scene.filmabend',lights:[]},{id:'hell',name:'Alles hell',area_id:null,active:false,entity_id:'scene.alles_hell',lights:[]}]}},lang);
}

// Runs in the page: a small Home Assistant that answers from the data above.
function home({data,connect,lang,icons,sample}){
 customElements.define('ha-icon',class extends HTMLElement{static observedAttributes=['icon'];connectedCallback(){this.draw()}attributeChangedCallback(){this.draw()}
  draw(){const d=icons[this.getAttribute('icon')]||'M12 4a8 8 0 100 16 8 8 0 000-16z';this.innerHTML='<svg width="1em" height="1em" viewBox="0 0 24 24" style="font-size:var(--mdc-icon-size)"><path fill="currentColor" d="'+d+'"/></svg>'}});
 const store=window.__store={doc:data.doc,rev:1,subs:[]},states=window.__states=data.states;
 const mode=id=>({id,name:null,icon:'mdi:'+id,base:id,off:false});
 const house={modes:['home','away','vacation_home','vacation_away','guests','homeoffice'].map(mode),active:'home',share:true,entity_id:'select.house_mode'};
 const names=lang==='de'?{home:'Komfort',eco:'Absenken'}:{home:'Comfort',eco:'Setback'};
 const own={heating_captain:'home',light_captain:'home',shutter_captain:'home'};
 const fits=m=>['home','guests','homeoffice'].includes(m)?['home','guests','homeoffice']:[m];
 const grants=new Set(connect.areas),accepted=new Set();let deviation=true;
 const push=window.__push=()=>{window.__hass={...window.__hass,states:{...states}};const el=document.querySelector('fab3d-panel');if(el)el.hass=window.__hass};
 window.__set=(id,state,attributes)=>{states[id]={...states[id],entity_id:id,state,attributes:{...states[id]?.attributes,...attributes},last_changed:new Date().toISOString()};push()};
 const pad=n=>String(n).padStart(2,'0'),date=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
 const answer=()=>({modes:structuredClone(house.modes),active:house.active,share:house.share,entity_id:house.entity_id,partners:Object.entries(own).map(([plugin_id,m])=>{
  const ok=fits(house.active).includes(m),signature=(plugin_id+'0123456789abcdef').slice(0,16);
  return {plugin_id,mode:m,name:plugin_id==='heating_captain'?(m==='home'?names.home:names.eco):null,follows:true,status:ok?'ok':'changing',...(ok?{}:{signature,accepted_by:null})}})});
 window.__house=m=>{house.active=m;states['select.house_mode']={entity_id:'select.house_mode',state:m,attributes:{options:house.modes.map(x=>x.id)}};push();
  Object.keys(own).forEach((k,i)=>setTimeout(()=>{own[k]=m;push()},1500+i*700))};
 async function callWS(q){
  const hours=(a,b)=>Array.from({length:a},(_,i)=>b(i));
  switch(q.type){
   case 'fab3d/get':return {doc:structuredClone(store.doc),rev:store.rev};
   case 'fab3d/save':store.doc=q.doc;store.rev++;store.subs.forEach(f=>f({event:'updated',rev:store.rev}));return {rev:store.rev};
   case 'fab3d/screens':return {screens:[]};
   case 'fab3d/backups':return {backups:[]};
   case 'fab3d/connect':return {fab3d:'loaded',shutter_captain:'loaded',heating_captain:'loaded',light_captain:'loaded'};
   case 'fab3d/coordination':return {rules:{},status:{},revision:'a',history:[]};
   case 'fab3d/house':case 'fab3d/house_edit':if(q.select)window.__house(q.select);if('share' in q)house.share=q.share;return answer();
   case 'fab3d/connect3':{
    if(q.grant)grants[q.grant.enabled?'add':'delete'](q.grant.area_id);
    if(q.accept)accepted[q.accept.accepted?'add':'delete'](q.accept.signature);
    const signature='0123456789abcdef';
    return {schema_version:'3.0',revision:'r'+grants.size,partners:structuredClone(connect.partners),issues:[],grants:[...grants],areas:connect.areas.map(area_id=>({area_id,enabled:grants.has(area_id),capabilities:connect.capabilities})),
     deviations:[{signature,rule:'window.azimuth',entity_id:'cover.wohnzimmer',device_id:null,area_id:'wohnzimmer',pause:true,accepted:accepted.has(signature),accepted_by:accepted.has(signature)?'fab3d':null,sides:[{plugin_id:'fab3d',value:270},{plugin_id:'shutter_captain',value:180}]}]}}
   case 'light_captain/studio_scenes':return structuredClone(connect.lights);
   case 'history/history_during_period':return {};
   case 'call_service':{const id=q.target?.entity_id;
    if(q.service==='get_events')return {response:{[id]:{events:id==='calendar.familie'?[{start:date(0)+'T19:00:00',end:date(0)+'T21:00:00',summary:sample.dinner},{start:date(1)+'T09:30:00',end:date(1)+'T10:00:00',summary:sample.dentist}]:[{start:date(1),end:date(2),summary:sample.bin}]}}};
    if(q.service==='get_forecasts'){const now=new Date();now.setMinutes(0,0,0);const kinds=['partlycloudy','cloudy','rainy','cloudy','sunny','sunny','partlycloudy'];
     return {response:{[id]:{forecast:q.service_data?.type==='hourly'?hours(24,i=>({datetime:new Date(+now+i*36e5).toISOString(),condition:kinds[(i>>2)%7],temperature:Math.round(9+3*Math.sin((now.getHours()+i-9)/24*2*Math.PI)),precipitation_probability:[10,30,70,40,5,5,10][(i>>2)%7]})):hours(7,i=>({datetime:new Date(+now+i*864e5).toISOString(),condition:kinds[i],temperature:[9,8,7,9,11,12,10][i],templow:[4,3,3,2,1,3,4][i],precipitation_probability:[20,40,80,30,5,5,15][i]}))}}}}
    return {}}
   default:throw new Error('unknown '+q.type);
  }
 }
 window.__services=[];
 window.__hass={user:{is_admin:true},states,language:lang,locale:{language:lang},config:{latitude:52.5,longitude:13.4,unit_system:{temperature:'°C'}},areas:data.areas,floors:data.floors,devices:{},entities:data.entities,
  hassUrl:p=>'http://home.example'+p,callWS,
  async callService(domain,service,args,target){
   const ids=[].concat((target||args||{}).entity_id||[]);window.__services.push(domain+'.'+service);
   for(const id of ids){const s=states[id];if(!s)continue;
    if(domain==='light'||domain==='switch'||domain==='homeassistant'){const on=service==='turn_on'||service==='toggle'&&s.state!=='on';window.__set(id,on?'on':'off',on?{brightness:args?.brightness_pct?args.brightness_pct*2.55:s.attributes.brightness||200,rgb_color:args?.rgb_color||s.attributes.rgb_color||[255,196,130]}:{brightness:null})}
    if(domain==='cover'){const to=service==='open_cover'?100:service==='close_cover'?0:args?.position??s.attributes.current_position;window.__set(id,to?'open':'closed',{current_position:to})}
    if(domain==='climate'&&args?.temperature)window.__set(id,s.state,{temperature:args.temperature});
   }},
  connection:{subscribeMessage:async cb=>{store.subs.push(cb);return()=>{}}}};
 window.__house('home');
}

/** Opens the panel. size: visible area in CSS pixels, scale: pixels per CSS pixel. */
export async function open(lang,{width=1280,height=800,scale=1,quality='high'}={}){
 const browser=await chromium.launch({args:['--no-sandbox','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,locale:lang==='de'?'de-DE':'en-GB'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(+process.env.WAIT||30000);
 await page.route('**/*',r=>{
  const url=new URL(r.request().url()),name=url.pathname;
  if(url.host!=='test.local')return r.abort();
  if(name==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!DOCTYPE html><html lang="'+lang+'"><body style="margin:0;overflow:hidden"><div id="box" style="width:100vw;height:100vh"></div></body></html>'});
  if(name==='/fab3d_static/version.json')return r.fulfill({json:{version}});
  if(name==='/fab3d.js')return r.fulfill({path:'custom_components/fab3d/frontend/fab3d.js',contentType:'application/javascript'});
  if(name.startsWith('/fab3d_static/vendor/'))return vendor(r,name);
  return r.fulfill({status:204});
 });
 await page.addInitScript(q=>localStorage.setItem('fab3d:perf',q),quality);
 await page.goto('http://test.local/');
 const icons={'mdi:home':'M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z'};
 await page.evaluate(`(${home})(${JSON.stringify({data:model(lang),connect:captains(lang),lang,icons,sample:translate({dinner:'Abendessen',dentist:'Zahnarzt',bin:'Biotonne'},lang)})})`);
 await page.evaluate(async()=>{await import('/fab3d.js');const el=document.createElement('fab3d-panel');el.style.cssText='display:block;height:100%';el.narrow=false;el.hass=window.__hass;document.getElementById('box').append(el);el.hass=window.__hass});
 const panel=page.locator('fab3d-panel'),sheet=panel.locator('.tc-sheet');
 await panel.locator('.tc-head').waitFor();await page.waitForTimeout(2500);
 const app={browser,page,panel,sheet,errors,
  menu:()=>panel.locator('.tc-head button').last().click(),
  view:async n=>{await panel.locator('.tc-picker').click();await sheet.locator('.tc-choice').nth({day:1,night:2,plan:3}[n]).click();await page.waitForTimeout(1500)},
  close:async()=>{await page.keyboard.press('Escape');await page.waitForTimeout(300)}};
 return app;
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 fs.mkdirSync('docs/images',{recursive:true});
 await Promise.all(['de','en'].map(async lang=>{
  const app=await open(lang),{page,panel,sheet}=app,de=lang==='de',pic=async name=>{await page.waitForTimeout(1200);await page.screenshot({path:`docs/images/${name}-${lang}.png`})};
  const entry=async(d,e)=>{await app.menu();await sheet.getByRole('button',{name:de?d:e}).first().click()};
  await app.view('day');await pic('day');await app.view('night');await pic('night');await app.view('plan');await pic('plan');await app.view('day');
  await panel.locator('.hm-chip').click();await pic('house-mode');await app.close();
  await entry(/^Captain Connect/,/^Captain Connect/);await pic('connect');await app.close();
  await entry(/^Haushalt/,/^Household/);await pic('household');await app.close();
  await panel.locator('.tc-nav button').nth(1).click();await pic('light');await sheet.locator('.tc-device').first().click();await pic('room');await page.keyboard.press('Escape');await panel.locator('.tc-logo').click();
  await entry(/^Editor/,/^Editor/);await panel.locator('.fx-tabs').waitFor();await pic('editor');
  await app.browser.close();if(app.errors.length)throw Error(app.errors.join());
 }));
}
