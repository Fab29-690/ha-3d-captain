import React,{useEffect,useRef,useState} from 'react';
// A thermostat that Heating Captain looks after is operated through Heating Captain: schedule, profile and
// automatic mode stay in charge and a temperature set by hand lasts until the next switching time.
// Without Heating Captain, or for thermostats it does not look after, the plain control is shown.
const words={
 de:{by:'Über Heating Captain',auto:'Automatik',manual:'Manuell',mode:'Betriebsart',profile:'Profil',house:n=>`Wie das Haus (${n})`,colder:'Kälter',warmer:'Wärmer',off:'Aus',heating:'heizt',
  until:(t,w)=>`${t} bis ${w}, danach wieder nach Zeitplan`,back:'Zurück zum Zeitplan',next:(w,t)=>`Ab ${w}: ${t}`,plan:'Nach Zeitplan',hand:'Zeitplan pausiert. Die Temperatur bleibt, bis du sie änderst.',
  global:'Heating Captain steht insgesamt auf Manuell.',room:'Betriebsart und Profil gelten für den ganzen Raum.',readonly:'Du darfst die Heizung ansehen, aber nicht verstellen.',failed:'Heating Captain hat die Änderung nicht übernommen.',
  reasons:{room_off:'Raum ist in Heating Captain ausgeschaltet',window:'Fenster offen',airing:'Lüften erkannt',away:'Abwesenheit',override:'Sondermodus für das ganze Haus',preheat:'Heizt schon vor',solar:'Sonne hilft mit',cool:'Kühlen',no_cool:'Kein Kühlbetrieb'}},
 en:{by:'Through Heating Captain',auto:'Automatic',manual:'Manual',mode:'Mode',profile:'Profile',house:n=>`Same as the house (${n})`,colder:'Colder',warmer:'Warmer',off:'Off',heating:'heating',
  until:(t,w)=>`${t} until ${w}, then back to the schedule`,back:'Back to the schedule',next:(w,t)=>`From ${w}: ${t}`,plan:'On schedule',hand:'Schedule paused. The temperature stays until you change it.',
  global:'Heating Captain as a whole is set to manual.',room:'Mode and profile apply to the whole room.',readonly:'You can view the heating but not change it.',failed:'Heating Captain did not accept the change.',
  reasons:{room_off:'Room is switched off in Heating Captain',window:'Window open',airing:'Airing detected',away:'Away',override:'Special mode for the whole house',preheat:'Preheating',solar:'The sun helps',cool:'Cooling',no_cool:'No cooling'}}};
const known=new WeakMap(),hc=command=>'heating_captain/'+command;
const german=c=>!c.language||c.language.startsWith('de');
/** The schedule sensor Heating Captain offers for this thermostat. */
const sensor=(c,eid)=>Object.values(c.states).find(s=>s?.entity_id?.startsWith('sensor.')&&s.attributes?.climate_entity===eid&&'control_reason' in s.attributes);
const offered=(c,eid)=>eid.startsWith('climate.')&&typeof c.call==='function'&&(!!(c.hass?.services||c.captainServices)?.heating_captain||!!sensor(c,eid));
const usable=d=>Array.isArray(d?.thermostats)&&!!d.rooms&&typeof d.rooms==='object'&&Array.isArray(d.profiles);
async function ask(c,message={type:hc('get')}){
 const data=await c.call(message);
 if(!usable(data))throw Error('unusable');
 known.set(c,data);
 return data;
}
/** What Heating Captain knows about one thermostat, or null when it does not look after it. */
export function managed(data,eid){
 const own=usable(data)&&data.thermostats.find(t=>t.entity_id===eid&&t.enabled);
 return own?{...own,room:data.rooms[own.area_id||'_none']||{}}:null;
}
/** Minutes until the next switching time, one day at most. That is also the longest time Heating Captain accepts. */
export const minutes=(next,now=Date.now())=>{
 const left=next?.at?Math.ceil((Date.parse(next.at)-now)/6e4):NaN;
 return Number.isFinite(left)?Math.min(1440,Math.max(5,left)):1440;
};
const celsius=(c,s)=>(s?.attributes?.temperature_unit||c.hass?.config?.unit_system?.temperature||'°C')==='°C';
const range=(state,room)=>{
 const a=state?.attributes||{};
 return [Math.max(a.min_temp??5,room.min_temp??-Infinity),Math.min(a.max_temp??30,room.max_temp??Infinity)];
};
/** Heating Captain has answered that it leaves this thermostat alone (manual, or not looked after), so nothing
 * is bypassed by talking to it directly, the same way Heating Captain's own card does it. */
const direct=(c,domain,service,data={},target)=>c.call({type:'call_service',domain,service,service_data:data,target});
const open=new WeakMap();
const opened=c=>{
 if(!open.has(c))open.set(c,Object.create(c,{callService:{value:(...x)=>/^climate$/.test(x[0])?direct(c,...x):c.callService(...x)}}));
 return open.get(c);
};
/** Sets a temperature by the right way and returns the new answer of Heating Captain, if it took part. */
export async function set(c,eid,value){
 let data=null,own=null;
 if(offered(c,eid)){
  try{data=await ask(c);own=managed(data,eid)}catch{}
 }
 if(own&&own.mode==='auto'&&data.season!=='cool'&&celsius(c,c.states[eid])&&value>=5&&value<=30)
  return ask(c,{type:hc('save_room_options'),area_id:own.area_id||null,boost_minutes:minutes(own.next),boost_temp:value});
 await (data?opened(c):c).callService('climate','set_temperature',{temperature:value},{entity_id:eid});
 return null;
}
export function Thermostat({client,eid,Plain}){
 const [data,store]=useState(()=>known.get(client)||null),[failed,fail]=useState(false),[tried,settle]=useState(false);
 const [draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,wait]=useState(false);
 const live=offered(client,eid),seen=live&&sensor(client,eid);
 const stamp=seen?JSON.stringify([seen.state,seen.attributes]):'';
 const alive=useRef(true),timer=useRef(0),wanted=useRef(null);
 const send=async run=>{
  wait(true);setError('');
  try{const next=await run();if(alive.current&&next)store(next)}
  catch{if(alive.current)setError('failed')}
  finally{if(alive.current){wait(false);if(wanted.current===null)setDraft(null)}}
 };
 const flush=()=>{
  clearTimeout(timer.current);
  const value=wanted.current;wanted.current=null;
  return value===null?null:send(()=>set(client,eid,value));
 };
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;flush()}},[client,eid]);
 useEffect(()=>{
  if(!live)return;
  let active=true;
  ask(client).then(d=>{if(active){store(d);fail(false)}},()=>{if(active)fail(true)}).finally(()=>{if(active)settle(true)});
  return()=>{active=false};
 },[client,eid,live,stamp]);
 const state=client.states[eid],own=live&&!failed?managed(data,eid):null;
 if(!state)return null;
 // Until the first answer the plain control must not act past Heating Captain.
 if(live&&!data&&!tried)return <div className="fx-climate" data-entity={eid} aria-busy="true"><div className="fx-clim-head"><span className="np-name">🌡 {client.name(eid)}</span></div></div>;
 if(!own)return <Plain client={live&&!failed&&data?opened(client):client} eid={eid}/>;
 const l=german(client)?words.de:words.en,locale=client.language||'de-DE',a=state.attributes||{};
 const unit=celsius(client,state)?'°':' °F',num=v=>Number(v).toLocaleString(locale,{maximumFractionDigits:1}),degrees=v=>num(v)+unit;
 const when=at=>{
  const d=new Date(at),today=new Date().toDateString()===d.toDateString();
  return d.toLocaleString(locale,{...(today?{}:{weekday:'short'}),hour:'2-digit',minute:'2-digit'});
 };
 const {room}=own,area=own.area_id||null,automatic=own.mode==='auto',total=data.global_mode==='manual';
 const boost=automatic&&data.season!=='cool'?room.boost:null;
 const gone=['unavailable','unknown'].includes(state.state),closed=automatic?own.command==='off'||room.off:state.state==='off';
 const target=draft??boost?.temp??a.temperature??own.target,heating=a.hvac_action==='heating';
 const locked=gone||data.role==='readonly',still=locked||closed||!Number.isFinite(Number(target))||target===null;
 const step=a.target_temp_step||(unit==='°'?.5:1),[low,high]=range(state,room);
 const move=by=>{
  const value=Math.min(high,Math.max(low,Math.round((Number(target)+by)/step)*step));
  wanted.current=Number(value.toFixed(2));setDraft(wanted.current);
  clearTimeout(timer.current);timer.current=setTimeout(flush,700);
 };
 const tell=message=>send(()=>ask(client,message));
 const shared=data.thermostats.filter(t=>t.enabled&&(t.area_id||null)===area).length>1;
 const house=data.profiles.find(p=>p.id===data.active_profile)?.name||data.active_profile;
 const reason=l.reasons[own.reason];
 const note=!automatic?total?l.global:l.hand:boost?l.until(degrees(boost.temp),when(boost.until)):[reason||l.plan,own.next&&l.next(when(own.next.at),degrees(own.next.temp))].filter(Boolean).join(' · ');
 return <div className={'fx-climate hc-room'+(heating?' heating':'')+(closed?' off':'')+(gone?' dim':'')} data-entity={eid} data-by="heating_captain">
  <div className="fx-clim-head"><span className="np-name" title={eid}>{heating?'🔥':'🌡'} {client.name(eid)}</span>
   <span className="fx-clim-now">{a.current_temperature!=null&&num(a.current_temperature)+(unit==='°'?' °C':unit)}{a.current_humidity!=null&&' · '+num(a.current_humidity)+' %'}</span></div>
  <div className="fx-clim-row">
   <button className="fx-clim-btn" aria-label={l.colder} disabled={still} onClick={()=>move(-step)}>−</button>
   <b className="fx-clim-target" aria-live="polite">{closed?l.off:Number.isFinite(Number(target))&&target!==null?degrees(target):'–'}</b>
   <button className="fx-clim-btn" aria-label={l.warmer} disabled={still} onClick={()=>move(step)}>+</button>
   {heating&&<span className="fx-clim-act">{l.heating}</span>}
  </div>
  <small className="hc-note" role="status">{note}</small>
  {boost&&<button className="hc-back" disabled={locked||busy} onClick={()=>{clearTimeout(timer.current);wanted.current=null;setDraft(null);tell({type:hc('save_room_options'),area_id:area,boost_minutes:0})}}>{l.back}</button>}
  <div className="fx-seg fx-clim-modes" role="group" aria-label={l.mode}>{['auto','manual'].map(m=><button key={m} className={own.mode===m?'sel':''} aria-pressed={own.mode===m} disabled={locked||busy||total}
   onClick={()=>own.mode!==m&&tell({type:hc('set_room_mode'),area_id:area,mode:m})}>{l[m]}</button>)}</div>
  {automatic&&data.profiles.length>1&&<label className="fx-clim-preset">{l.profile}<select value={room.profile_override||''} disabled={locked||busy} onChange={e=>tell({type:hc('set_room_profile'),area_id:area,profile_id:e.target.value||null})}>
   <option value="">{l.house(house)}</option>{data.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
  {error&&<small role="alert">{l.failed}</small>}
  <small className="hc-by">{[l.by,shared&&l.room,data.role==='readonly'&&l.readonly].filter(Boolean).join(' · ')}</small>
 </div>;
}
