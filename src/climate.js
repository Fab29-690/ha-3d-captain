// Temperature of a room: which sensor measures it, what the thermostats want.
import {internalTemperature} from './deviceTypes.js';

const valid=s=>s&&!['unavailable','unknown'].includes(s.state);
const numeric=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v));
export function unit(client,attrs){
 return attrs?.temperature_unit||client?.hass?.config?.unit_system?.temperature||client?.config?.unit_system?.temperature||'°C';
}
const deviceHeat=/device_temperature|geraete?temperatur|gerätetemperatur|battery|batterie|processor|cpu|internal|chip_temp|system_temp|heatsink|vorlauf|rücklauf|wasser|water_temp|outdoor|aussen|außen|setpoint|solltemperatur/i;
export function ids(client,room){
 return [...new Set([...(client.entitiesOfArea(room.area)||[]),...(room.extraEntities||[])])];
}
export function sensor(client,room){
 const explicit=room.temperatureEntity;
 const read=id=>{
  const state=client.states[id];
  if(!valid(state))return null;
  if(id.startsWith('climate.')){
   const v=state.attributes.current_temperature;
   return numeric(v)?{entity_id:id,state:String(v),attributes:{device_class:'temperature',unit_of_measurement:unit(client,state.attributes)}}:null;
  }
  return numeric(state.state)?state:null;
 };
 if(explicit)return read(explicit);
 const all=ids(client,room);
 for(const id of all.filter(id=>id.startsWith('climate.'))){
  const current=read(id);
  if(current)return current;
 }
 for(const id of all){
  if(!id.startsWith('sensor.'))continue;
  const state=read(id),a=state?.attributes;
  if(a?.device_class!=='temperature'||a.climate_entity||internalTemperature(client,id)||deviceHeat.test(id+' '+(a.friendly_name||'')))continue;
  const entity=client._entityReg?.[id]||client.hass?.entities?.[id];
  if(entity?.entity_category||entity?.hidden||entity?.hidden_by||entity?.disabled_by)continue;
  return state;
 }
 return null;
}
export function climate(client,room,thermostats=[]){
 const degrees=(v,u)=>numeric(v)?Number(v).toLocaleString(client.language||'de-DE',{maximumFractionDigits:1})+(u==='°C'?'°':u):'–';
 const all=ids(client,room);
 const list=[...new Set([...thermostats,...all,room.temperatureEntity].filter(id=>id?.startsWith('climate.')))].map(id=>client.states[id]);
 const active=list.filter(s=>valid(s)&&s.state!=='off');
 const measurement=sensor(client,room);
 const fallback=!room.temperatureEntity?active.find(s=>numeric(s.attributes.current_temperature))?.attributes:null;
 const actual=measurement?.state??fallback?.current_temperature;
 const targets=active.map(({attributes:a})=>numeric(a.temperature)?degrees(a.temperature,unit(client,a)):
  numeric(a.target_temp_low)&&numeric(a.target_temp_high)?degrees(a.target_temp_low,unit(client,a))+'–'+degrees(a.target_temp_high,unit(client,a)):null).filter(Boolean);
 const target=[...new Set(targets)].join(' / ')||'–';
 const heat=active.some(s=>s.attributes.hvac_action==='heating');
 const status=heat?'Heizt':list.some(s=>!valid(s))?'Thermostat nicht verfügbar':list.length&&!active.length?'Heizung aus':'';
 return {value:degrees(actual,measurement?.attributes.unit_of_measurement||unit(client,fallback)),target,lit:heat,note:['Soll '+target,status].filter(Boolean).join(' · ')};
}
