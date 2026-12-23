import {internalTemperature} from './deviceTypes.js';
import {Music,musicPlayer} from './Music.jsx';
export {NowPlaying} from './Music.jsx';
import React,{useState} from 'react';

const valid=s=>s&&!['unavailable','unknown'].includes(s.state);
const numeric=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v));
export function unit(client,attrs){
 return attrs?.temperature_unit||client?.hass?.config?.unit_system?.temperature||client?.config?.unit_system?.temperature||'°C';
}
const deviceHeat=/device_temperature|geraete?temperatur|gerätetemperatur|battery|batterie|processor|cpu|internal|chip_temp|system_temp|heatsink|vorlauf|rücklauf|wasser|water_temp|outdoor|aussen|außen|setpoint|solltemperatur/i;
function ids(client,room){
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

const status={playing:'Wiedergabe',paused:'Pausiert',idle:'Bereit',standby:'Standby',off:'Aus',on:'Ein',buffering:'Lädt',unknown:'Unbekannt',unavailable:'Nicht erreichbar'};
export function Media({client,rooms,Player}){
 const [chosen,select]=useState(''),[musicOnly,filter]=useState(false);
 const names=new Map();
 for(const room of rooms)for(const id of ids(client,room))names.set(id,room.name);
 const devices=Object.keys(client.states).filter(id=>{
  const reg=client.hass?.entities?.[id];
  return id.startsWith('media_player.')&&!reg?.disabled_by&&!reg?.hidden&&!reg?.hidden_by;
 }).sort((a,b)=>client.name(a).localeCompare(client.name(b),'de'));
 const music=devices.filter(id=>musicPlayer(client,id));
 const all=musicOnly&&music.length?music:devices;
 const online=all.filter(id=>valid(client.states[id]));
 if(chosen&&online.includes(chosen))return <div className="mc-player" key={chosen}>
  <button className="mc-back" onClick={()=>select('')}>‹ Alle Geräte</button>
  <Player client={client} eid={chosen} players={[chosen]} onClose={()=>select('')}/>
  <Music client={client} id={chosen}/>
 </div>;
 if(!all.length)return <p>Keine Mediengeräte gefunden.</p>;
 const groups=new Map();
 for(const id of online){
  const area=client.areaOf?.(id)||client.hass?.entities?.[id]?.area_id;
  const label=names.get(id)||client.hass?.areas?.[area]?.name||'Weitere Geräte';
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(id);
 }
 const row=id=>{
  const s=client.states[id],a=s.attributes;
  return <button key={id} disabled={!valid(s)} className="mc-item" onClick={()=>select(id)}>
   <span className={s.state==='playing'?'mc-playing':''}>{s.state==='playing'?'▶':'♫'}</span>
   <span>{client.name(id)}<small>{[music.includes(id)&&'Music Assistant',status[s.state]||s.state,valid(s)&&a.media_title].filter(Boolean).join(' · ')}</small></span>
   {valid(s)&&<b>›</b>}
  </button>
 };
 return <div className="mc-list">
  {!!music.length&&<div className="ma-controls"><button aria-pressed={!musicOnly} onClick={()=>filter(false)}>Alle Geräte</button><button aria-pressed={musicOnly} onClick={()=>filter(true)}>Music Assistant</button></div>}
  {!online.length&&<p>Zurzeit ist kein Mediengerät erreichbar.</p>}
  {[...groups].map(([label,devices])=><section key={label}><h3>{label}</h3>{devices.map(row)}</section>)}
  {online.length<all.length&&<details><summary>Nicht erreichbar ({all.length-online.length})</summary>{all.filter(id=>!valid(client.states[id])).map(row)}</details>}
 </div>;
}

export function fitPanel(host,wrap){
 const viewport=window.visualViewport;
 let pending=0;
 function resize(){
  pending=0;
  if(!host.isConnected)return;
  const box=host.getBoundingClientRect();
  const bottom=Math.min(window.innerHeight,(viewport?.height??innerHeight)+(viewport?.offsetTop||0));
  const size=Math.floor(bottom-Math.max(0,box.top));
  wrap.style.maxHeight=size>0?size+'px':'';
 }
 const schedule=()=>{if(!pending)pending=requestAnimationFrame(resize)};
 const observer=new ResizeObserver(schedule);
 observer.observe(host);
 if(host.parentElement)observer.observe(host.parentElement);
 window.addEventListener('resize',schedule);
 viewport?.addEventListener('resize',schedule);
 viewport?.addEventListener('scroll',schedule);
 schedule();
 return ()=>{
  cancelAnimationFrame(pending);observer.disconnect();
  window.removeEventListener('resize',schedule);
  viewport?.removeEventListener('resize',schedule);
  viewport?.removeEventListener('scroll',schedule);
 };
}
export function Temperatures({client,rooms,plan,devices,choose}){
 return <aside className="mc-temps" aria-label="Raumtemperaturen">
  <div><strong>Raum</strong><strong>Ist</strong><strong>Soll</strong></div>
  {rooms.map((r,i)=>{
   const data=climate(client,r,devices(client,plan,r));
   return <button key={r.id} onClick={()=>choose(r)}><span><i>{i+1}</i>{r.name}</span><b>{data.value}</b><b>{data.target}</b></button>;
  })}
 </aside>
}
