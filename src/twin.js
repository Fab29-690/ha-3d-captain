import {layer} from './lighting.js';
import {drive} from './shutters.js';
import {deriveWalls,pointInPoly,polyArea} from './model.js';
export const types=['point','ceiling','spot','strip','wall','floor','indirect','area'];
export const lightFields=['lumens','beam','minKelvin','maxKelvin','watts','azimuth','inclination'];
const cache=new WeakMap();
const finite=Number.isFinite;
export const coords=(x,y,z)=>[x,-y,finite(z)?z:null];
export function building(plan){
 if(cache.has(plan))return cache.get(plan);
 const floors=plan.floors.map(f=>({...f,floor_id:f.haFloor||null}));
 const walls=floors.flatMap(f=>deriveWalls(plan,f.id).map(w=>({...w,floorId:f.id})));
 const rooms=plan.rooms.map(r=>{
  const f=floors.find(x=>x.id===r.floorId);
  const height=r.height??f?.height;
  const area=Math.abs(polyArea(r.points))||null;
  return {...r,area_id:r.area||null,surface:area,volume:area&&height>0?area*height:null,
   floor:{material:r.floorMat,area},ceiling:{material:r.ceilingMat,area,height}};
 });
 const devices=[...plan.devices,...plan.furniture].map(d=>{
  const room=rooms.find(r=>r.floorId===d.floorId&&pointInPoly([d.x,d.y],r.points));
  return {...d,room_id:room?.id??null,position:coords(d.x,d.y,d.z??d.elev)};
 });
 const placed=new Map(devices.filter(d=>d.entity?.startsWith('light.')).map(d=>[d.entity,d]));
 const lights=[...new Set([...placed.keys(),...Object.keys(plan.twin?.lights||{})])].map(id=>{
  const d=placed.get(id),preset=plan.twin?.lights?.[id]||{};
  return {...Object.fromEntries(lightFields.map(k=>[k,null])),rgb:null,photometry:null,
   type:({strip:'strip',floor_lamp:'floor',lamp_post:'point'})[d?.kind]||({spot:'spot',wall:'wall',panel:'area',bulb:'ceiling'})[d?.lamp]||'point',
   ...preset,entity_id:id,room_id:d?.room_id??preset.room_id??null,position:d?.position??[null,null,null]};
 });
 const result={id:plan.id,version:1,origin:[0,0,0],north:plan.north??null,floors,rooms,
  exterior:walls.filter(w=>w.exterior),interior:walls.filter(w=>!w.exterior),devices,
  doors:plan.openings.filter(o=>['door','front','front_side','slide','double','garage','liftslide'].includes(o.kind)),
  windows:plan.openings.filter(o=>['window','slidewin','wide','lightwell','tophung','glasswall'].includes(o.kind)),
  furniture:plan.furniture,lights,systems:plan.twin?.systems||{},circuits:plan.twin?.circuits||{},zones:plan.twin?.zones||{}};
 cache.set(plan,result);
 return result;
}
export function lightState(s){
 const a=s?.attributes||{},available=['on','off'].includes(s?.state);
 return {available,on:available?s.state==='on':null,brightness:available?a.brightness??null:null,
  kelvin:available?a.color_temp_kelvin??null:null,rgb:available?a.rgb_color??null:null,
  scene:available?a.effect??null:null};
}
export function rows(c,r){
 const ids=new Set([...(c.entitiesOfArea(r.area)||[]),...(r.extraEntities||[]),r.temperatureEntity,r.humidityEntity].filter(Boolean));
 const all=[...ids].map(id=>c.states[id]).filter(s=>s&&!['unknown','unavailable'].includes(s.state));
 const climate=all.find(s=>s.entity_id.startsWith('climate.'));
 const a=climate?.attributes||{};
 const sensor=k=>all.find(s=>s.attributes?.device_class===k);
 const partner=(c.twinFeed?.get(r.area)||[]).filter(x=>!x.entity||c.states[x.entity]);
 const actual=k=>partner.find(x=>x.key===k&&x.kind!=='requested');
 const value=k=>actual(k)?.value;
 const number=x=>x==null||x===''||!finite(+x)?null:+x;
 const selected=r.temperatureEntity?c.states[r.temperatureEntity]:c.twinSensor?.(c,r);
 const unit=c.hass?.config?.unit_system?.temperature||'°C';
 const temp=number(value('room.temperature')??(selected?(['unknown','unavailable'].includes(selected.state)?null:r.temperatureEntity?.startsWith('climate.')?selected.attributes.current_temperature:selected.state):r.temperatureEntity?null:a.current_temperature));
 const target=number(value('heating.target')??a.temperature);
 const unitActual=actual('room.temperature')?.unit||selected?.attributes.unit_of_measurement||a.temperature_unit||unit;
 const unitTarget=actual('heating.target')?.unit||a.temperature_unit||unit;
 const delta=temp!=null&&target!=null&&unitActual===unitTarget?Math.round((temp-target)*10)/10:null;
 const humidity=number(value('room.humidity')??(r.humidityEntity?c.states[r.humidityEntity]?.state:a.current_humidity??sensor('humidity')?.state));
 const energy=sensor('energy'),lights=all.filter(s=>s.entity_id.startsWith('light.'));
 const cover=all.find(s=>s.entity_id.startsWith('cover.'));
 const contacts=all.filter(s=>['door','window','opening'].includes(s.attributes?.device_class)&&s.entity_id.startsWith('binary_sensor.'));
 const active=(k,mode)=>value(k)??(a.hvac_action?a.hvac_action===mode:null);
 const heat=active('heating.demand','heating'),cool=active('cooling.demand','cooling');
 const presence=value('room.occupancy')??sensor('occupancy')?.state??sensor('presence')?.state;
 const pos=value('shutter.position')??cover?.attributes.current_position;
 const show=(v,u='')=>v==null?null:typeof v==='boolean'?(v?'●':'○'):String(v)+u;
 const comfort=delta!=null&&humidity!=null&&['°C','°F'].includes(unitActual)?
  (Math.abs(delta)<=(unitActual==='°F'?1.8:1)&&humidity>=40&&humidity<=60?'✓':'△'):null;
 return {partner,all,ids,unitActual,temp,delta,heat,cool,humidity,display:{
  temperature:show(temp,unitActual),target:show(target,unitTarget),delta:show(delta,unitActual==='°F'?' Δ°F':' K'),
  heat:show(heat,actual('heating.demand')?.unit||''),cool:show(cool,actual('cooling.demand')?.unit||''),
  humidity:show(humidity,'%'),energy:show(value('energy.consumption')??energy?.state,actual('energy.consumption')?.unit||energy?.attributes.unit_of_measurement||''),
  comfort,windows:show(value('window.state')??(contacts.length?contacts.filter(s=>s.state==='on').length:null)),
  light:lights.length?String(lights.filter(s=>s.state==='on').length):null,shade:show(pos,'%'),
  presence:show(presence),sensors:show(all.filter(s=>s.entity_id.startsWith('sensor.')).length),
  ...layer(c,r.area),
  systems:show(all.filter(s=>/^(climate|water_heater|fan|humidifier)\./.test(s.entity_id)).length)
 }};
}
export const layers={temperature:['Raumtemperatur','Room temperature','🌡'],target:['Solltemperatur','Target','◎'],delta:['Sollabweichung','Deviation','Δ'],heat:['Heizung','Heating','♨'],cool:['Kühlung','Cooling','❄'],humidity:['Luftfeuchte','Humidity','💧'],energy:['Verbrauch','Energy','⚡'],comfort:['Komfort · geschätzt','Comfort · estimate','≋'],windows:['Fenster & Türen','Windows & doors','▣'],light:['Beleuchtung','Lighting','☀'],shade:['Beschattung','Shading','▤'],presence:['Anwesenheit','Presence','◉'],sensors:['Sensoren','Sensors','◌'],systems:['Technik','Equipment','⚙'],lightauto:['Lichtautomatik','Light automation','💡'],lightprofile:['Lichtprofil','Light profile','◐'],lightareas:['Lichtbereiche','Light areas','▦']};
export function paint(c,room,escape){
 if(!c.twinLayers?.length)return '';
 const data=rows(c,room.room),d=data.display;
 const field=c.twinLayers[0];
 let color;
 if(field==='temperature'&&data.temp!=null){
  const t=data.unitActual==='°F'?(data.temp-32)/1.8:data.temp;
  color=t<18?'#458be8':t<22?'#36af94':t<25?'#eda149':'#ec6855';
 }else if(d[field]!=null){
  if(field==='delta')color=data.delta<0?'#498fd9':data.delta>0?'#db7554':'#3aa78a';
  else if(field==='comfort')color=d[field]==='✓'?'#38b495':'#e99540';
  else if(!['0','0%','off','○','0 %'].includes(d[field]))color=({heat:'#ec6855',cool:'#5eaeed',light:'#ffce69',energy:'#eea556',humidity:'#408dda',windows:'#d1903a'})[field]||'#3cb69a';
 }
 if(field==='lightauto')color=d.lightcolor;
 if(color)room.mat.emissive.set(color).multiplyScalar(.42);
 return c.twinLayers.map(k=>layers[k]?layers[k][2]+' '+escape(String(d[k]??'–').slice(0,k==='lightareas'?60:22)):'').join(' · ');
}
const safety={cover:'shutter_captain',climate:'heating_captain'};
export async function route(c,domain,service,data,target){
 const ids=[target?.entity_id??data?.entity_id].flat().filter(Boolean);
 const affected=ids.filter(id=>/^(cover|climate)\./.test(id));
 if(!safety[domain]&&!(domain==='homeassistant'&&affected.length))return [domain,service];
 const partner=safety[domain]||safety[affected[0].split('.')[0]];
 let status;
 try{status=await c.call({type:'fab3d/connect'})}
 catch(error){
  if(!c.hass&&Array.isArray(c.config?.components)&&!c.config.components.includes('fab3d')&&
     !c.config.components.some(x=>Object.values(safety).includes(x)))return [domain,service];
  throw error;
 }
 if(status?.[partner]==='missing'&&affected.every(id=>status[safety[id.split('.')[0]]]==='missing'))return [domain,service];
 // Shutter Captain moves covers through Home Assistant itself, and so do we, for everybody and with its alarms and locks in mind.
 if(domain==='cover'&&status?.shutter_captain==='loaded'&&!(c.hass?.services||c.captainServices)?.shutter_captain?.[service]){
  const own=drive(c,service,data,target);
  if(own)return own;
 }
 const reject=()=>{throw Error('Captain · Geschützte Steuerung nicht verfügbar / Protected control unavailable')};
 if(status?.[partner]!=='loaded'||ids.length!==1||domain==='homeassistant'||!ids[0]?.startsWith(domain+'.')||
    !c.states[ids[0]]||['unknown','unavailable'].includes(c.states[ids[0]].state)||
    !(c.hass?.user?.is_admin||c.captainAdmin)||Object.keys(target||{}).some(k=>k!=='entity_id'))reject();
 const allowed={open_cover:[],close_cover:[],stop_cover:[],set_cover_position:['position'],set_cover_tilt_position:['tilt_position'],set_temperature:['temperature']}[service];
 if(!allowed||Object.keys(data||{}).some(k=>!allowed.includes(k))||allowed.some(k=>!finite(data[k])))reject();
 if(allowed.some(k=>k!=='temperature'&&(data[k]<0||data[k]>100)))reject();
 if(service==='set_temperature'){
  const {min_temp,max_temp}=c.states[ids[0]].attributes;
  if(!finite(min_temp)||!finite(max_temp)||data.temperature<min_temp||data.temperature>max_temp)reject();
 }
 const res=await c.call({type:'fab3d/twin'});
 const rows=res?.partners?.filter(x=>x.plugin_id===partner);
 if(res?.schema_version!=='3.0'||rows?.length!==1||rows[0].status!=='connected'||!rows[0].entities?.includes(ids[0])||
  !rows[0].controls?.includes(service)||!(c.hass?.services||c.captainServices)?.[partner]?.[service])reject();
 if(rows[0].readings?.some(x=>['shutter.lock','shutter.locked','shutter.alarm','heating.lock','heating.alarm'].includes(x.key)&&
    ![false,0,'off','clear','unlocked'].includes(x.value)))reject();
 return [partner,service];
}
