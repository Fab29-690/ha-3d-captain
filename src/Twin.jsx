import React,{useEffect,useState} from 'react';
import {building,lightState,types,lightFields,layers,rows} from './twin.js';
import {nearestWall} from './model.js';
export {route,paint} from './twin.js';
import {sensor} from './Mobile.jsx';
import {clean} from './lighting.js';
import * as Heating from './Heating.jsx';
export {RoomLight,HomeLight} from './Lighting.jsx';
const lang=c=>c.language?.startsWith('en')?1:0;
const fields={lumens:'lm',beam:'°',minKelvin:'K',maxKelvin:'K',watts:'W',azimuth:'°',inclination:'°'};
export function useRuntime(c,active){
 useEffect(()=>{
  if(!active)return;
  c.twinSensor=sensor;
  let closed=false,timer,unsub,pending=false,again=false,last='',lighting='';
  // Light Captain answers administrators, and everybody else once it is released for the household there.
  // Without it, or with an older version, nothing is shown.
  async function light(){
   let next=null;
   try{next=clean(await c.call({type:'light_captain/studio_scenes'}))}catch{}
   const text=JSON.stringify(next);
   if(closed||text===lighting)return;
   lighting=text;c.twinLighting=next;c.emit('state');
  }
  async function pull(){
   if(closed)return;
   if(pending){again=true;return}
   pending=true;
   light();
   let groups=[];
   try{
    const reply=await c.call({type:'fab3d/twin'});
    if(reply?.schema_version==='3.0')groups=reply.partners.filter(p=>p.status==='connected');
   }catch{}
   pending=false;
   if(closed)return;
   const records=groups.flatMap(p=>p.readings||[]);
   const signature=JSON.stringify(records);
   if(last!==signature){
    last=signature;
    c.twinFeed=new Map();c.twinById=new Map();
    for(const item of records){
     if(!c.twinFeed.has(item.area))c.twinFeed.set(item.area,[]);
     c.twinFeed.get(item.area).push(item);
     if(item.entity&&c.states[item.entity]&&item.kind!=='requested'){
      if(!c.twinById.has(item.entity))c.twinById.set(item.entity,{});
      c.twinById.get(item.entity)[item.key]=item;
     }
    }
    c.emit('state');
   }
   if(again){again=false;queue()}
  }
  function queue(){if(!timer&&!closed)timer=setTimeout(()=>{timer=null;pull()},500)}
  const admin=c.hass?.user?.is_admin||c.captainAdmin,refresh=admin?pull:light;
  c.captainLighting=light;
  refresh();
  if(admin){
   if(!c.hass)c.captainRefresh=queue;
   Promise.resolve(c.subscribe?.({type:'subscribe_events',event_type:'captain_connect_updated'},queue)).then(fn=>closed?fn?.():unsub=fn).catch(()=>{});
  }
  const poll=setInterval(refresh,60000);
  return ()=>{closed=true;clearTimeout(timer);clearInterval(poll);unsub?.();delete c.captainRefresh;delete c.captainLighting;delete c.twinLighting;delete c.twinSensor;delete c.twinFeed;delete c.twinById};
 },[c,active,c.hass?.user?.is_admin,c.captainAdmin]);
}
export function Layers({client:c,plan,setDoc}){
 const en=lang(c),model=building(plan);
 const [selected,update]=useState(c.twinLayers||[]);
 const [roomId,select]=useState('');
 const room=plan.rooms.find(r=>r.id===roomId)||plan.rooms[0];
 function choose(next){c.twinLayers=next;update(next);c.emit('state')}
 function patch(fn){setDoc(d=>({...d,plans:d.plans.map(p=>p.id===plan.id&&!p.locked?fn(p):p)}))}
 const f=room&&plan.floors.find(x=>x.id===room.floorId);
 const admin=(c.hass?.user?.is_admin||c.captainAdmin)&&!plan.locked;
 const ids=room?rows(c,room):null;
 const walls=[...model.exterior,...model.interior].filter(w=>w.floorId===room?.floorId&&w.rooms.includes(room?.id));
 const openings=[...model.windows,...model.doors].filter(o=>o.floorId===room?.floorId&&nearestWall([o.x,o.y],walls,.035));
 function bind(kind,entity){
  patch(p=>({...p,twin:{...p.twin,version:1,[kind]:{...p.twin?.[kind],[room.id]:entity}}}));
 }
 return <section className="dt">
  <button aria-pressed={!selected.length} onClick={()=>choose([])}>{en?'Building · reset':'Gebäude · zurücksetzen'}</button>
  <small>{en?'First layer sets floor colour. Room values, not a spatial simulation.':'Erste Ebene bestimmt die Bodenfarbe. Werte pro Raum, keine räumliche Simulation.'}</small>
  <section className="dt-grid">{Object.entries(layers).filter(([k])=>!['lightauto','lightprofile','lightareas'].includes(k)||c.twinLighting?.rooms.length||selected.includes(k)).map(([k,l])=><button key={k} aria-pressed={selected.includes(k)} onClick={()=>choose(selected.includes(k)?selected.filter(x=>x!==k):[...selected,k])}>{l[2]} {l[en]}</button>)}</section>
  {selected.includes('comfort')&&<small>{en?'Estimate: ±1 K and 40–60% RH':'Schätzung · ±1 K und 40–60 % Feuchte'}</small>}
  {selected.includes('temperature')&&<small>{en?'Blue below 18 · green 18–22 · amber 22–25 · red from 25 °C':'Blau unter 18 · Grün ab 18 · Gelb ab 22 · Rot ab 25 °C'}</small>}
  <b>{plan.name} · {model.floors.length} {en?(model.floors.length===1?'floor':'floors'):(model.floors.length===1?'Etage':'Etagen')}</b>
  {room&&<><select aria-label="Raum / Room" value={room.id} onChange={e=>select(e.target.value)}>{plan.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
   <Facts client={c} plan={plan} room={room}/>
   {admin&&<details><summary>{en?'Assignments & building data':'Zuordnung & Gebäudedaten'}</summary>
    <small>{en?'Local coordinates in metres · x right, y up the plan, z above floor':'Lokale Meter · x rechts, y im Plan nach oben, z über Boden'}</small>
    {openings.map(o=><details key={o.id}><summary>{o.kind} · {o.x} / {-o.y} m</summary>
     {['cover','entity'].map(k=><label key={k}>{k==='cover'?'Cover':'Kontakt / Contact'}
      <select value={o[k]||''} disabled={o.fixed} onChange={e=>{
       const value=e.target.value;
       patch(p=>({...p,openings:p.openings.map(x=>x.id===o.id?{...x,[k]:value}:x)}))
      }}>
       <option value="">–</option>
       {o[k]&&!c.states[o[k]]&&<option value={o[k]}>{o[k]} · ?</option>}
       {Object.keys(c.states).filter(id=>id.startsWith(k==='cover'?'cover.':'binary_sensor.')).map(id=><option key={id} value={id}>{c.name(id)} · {id}</option>)}
      </select>
     </label>)}
    </details>)}
    <label><input style={{width:22,display:'inline'}} type="checkbox" disabled={room.fixed} checked={!!room.underfloor} onChange={e=>{const underfloor=e.target.checked;patch(p=>({...p,rooms:p.rooms.map(x=>x.id===room.id?{...x,underfloor}:x)}))}}/>{en?'Underfloor heating · schematic':'Fußbodenheizung · schematisch'}</label>
    {f&&<label>{f.name} · HA Floor<select value={f.haFloor||''} onChange={e=>{const haFloor=e.target.value||null;patch(p=>({...p,floors:p.floors.map(x=>x.id===f.id?{...x,haFloor}:x)}))}}><option value="">–</option>{c.floors?.map(x=><option key={x.floor_id} value={x.floor_id}>{x.name}</option>)}</select></label>}
    <label>HA Area<select disabled={room.fixed} value={room.area||''} onChange={e=>{const area=e.target.value||null;patch(p=>({...p,rooms:p.rooms.map(x=>x.id===room.id?{...x,area}:x)}))}}><option value="">–</option>{c.areas.map(x=><option key={x.area_id} value={x.area_id}>{x.name}</option>)}</select></label>
    <label>{en?'Orientation °':'Ausrichtung °'}<input type="number" key={plan.id} min="0" max="359.99" step="any" defaultValue={plan.north??''} onBlur={e=>{if(e.target.validity.valid){const north=e.target.value===''?undefined:+e.target.value;patch(p=>({...p,north}))}}}/></label>
    {['wallU','floorU','ceilingU'].map(k=><label key={room.id+k}>{k} · W/(m² K)<input disabled={room.fixed} type="number" min=".001" step="any" defaultValue={room[k]??''} onBlur={e=>{if(e.target.validity.valid){const v=e.target.value===''?undefined:+e.target.value;patch(p=>({...p,rooms:p.rooms.map(x=>x.id===room.id?{...x,[k]:v}:x)}))}}}/></label>)}
    {Object.entries({systems:['Anlage','Plant'],circuits:['Heizkreis','Heating circuit'],zones:['Lichtzone','Light zone']}).map(([k,label])=><label key={k}>{label[en]}<select value={plan.twin?.[k]?.[room.id]||''} onChange={e=>bind(k,e.target.value)}><option value="">–</option>{[...ids.ids].filter(id=>k!=='zones'||id.startsWith('light.')).map(id=><option key={id} value={id}>{c.name(id)}</option>)}</select></label>)}
   </details>}
   {admin&&[...ids.ids].filter(id=>id.startsWith('light.')).map(id=>{
     const l=plan.twin?.lights?.[id]||model.lights.find(x=>x.entity_id===id)||{};
     function edit(k,v){patch(p=>({...p,twin:{...p.twin,version:1,lights:{...p.twin?.lights,[id]:{...p.twin?.lights?.[id],room_id:room.id,[k]:v}}}}))}
     return <details key={id}><summary>☀ {c.name(id)}</summary>
      <select aria-label="Typ / Type" value={l.type||'point'} onChange={e=>edit('type',e.target.value)}>{types.map(t=><option key={t}>{t}</option>)}</select>
      <select aria-label="RGB" value={l.rgb==null?'':String(l.rgb)} onChange={e=>edit('rgb',e.target.value===''?null:e.target.value==='true')}><option value="">RGB · –</option><option value="true">RGB ✓</option><option value="false">RGB ×</option></select>
      {lightFields.map(k=><label key={k}>{k} · {fields[k]}<input type="number" min={k==='inclination'?-180:0} max={fields[k]==='°'?360:1000000} step="any" defaultValue={l[k]??''} onBlur={e=>{if(e.target.validity.valid)edit(k,e.target.value===''?null:+e.target.value)}}/></label>)}
     </details>
   })}
  </>}
 </section>
}
export function Facts({client:c,room,plan}){
 const [msg,note]=useState('');
 const en=lang(c),model=building(plan),r=model.rooms.find(x=>x.id===room.id);
 const data=rows(c,room),d=data.display;
 const actual=sensor(c,room);
 const groups=[model.systems[room.id],model.circuits[room.id],model.zones[room.id]];
 const mapped=[...new Set([...data.ids,...groups,...model.devices.filter(x=>x.room_id===room.id).map(x=>x.entity)])].filter(x=>x&&(!c.allowed||c.allowed(x)));
 const fmt=x=>x==null?'–':Number(x.toFixed(2));
 async function send(id,service,args={}){
  try{await c.callService(id.split('.')[0],service,args,{entity_id:id});note(en?'Request sent':'Anfrage gesendet')}
  catch{note(en?'Blocked or unavailable':'Gesperrt oder nicht verfügbar')}
 }
 const heat=(id,value)=>Heating.set(c,id,value).then(()=>note(en?'Request sent':'Anfrage gesendet'),()=>note(en?'Blocked or unavailable':'Gesperrt oder nicht verfügbar'));
 return <details className="dt"><summary>{en?'Building twin':'Gebäudezwilling'} · {fmt(r?.surface)} m² · {fmt(r?.volume)} m³</summary>
  <p>{en?'Actual':'Ist'} {d.temperature??(actual?actual.state+(actual.attributes.unit_of_measurement||''):'–')} · {en?'Target':'Soll'} {d.target??'–'} · {d.humidity||'–'} · {d.energy||'–'}</p>
  {data.partner.map((x,i)=><small key={i}>{x.key} · {String(x.value)} {x.unit} · {x.kind==='requested'?(en?'Requested':'Angefordert'):x.kind}{x.entity?' · '+c.name(x.entity):''}</small>)}
  {mapped.map(id=>{
   const s=c.states[id],a=s?.attributes||{},l=lightState(s),domain=id.split('.')[0];
   const available=s&&!['unavailable','unknown'].includes(s.state);
   return <article key={id}><b>{c.name(id)}</b> · {available?s.state:'–'}
    {groups.includes(id)&&<small>{['⚙','♨','☀'][groups.indexOf(id)]} {id}</small>}
    {available&&domain==='sensor'&&a.unit_of_measurement}
    {available&&domain==='light'&&<><small>{[l.brightness!=null?Math.round(l.brightness/2.55)+'%':null,l.kelvin?l.kelvin+' K':null,l.rgb?.join?.('/'),l.scene].filter(Boolean).join(' · ')}</small><button onClick={()=>send(id,l.on?'turn_off':'turn_on')}>{l.on?'OFF':'ON'}</button></>}
    {available&&domain==='cover'&&<><small>{a.current_position??'–'} % · {a.current_tilt_position??'–'} %</small>{[['open_cover','↑',1],['stop_cover','■',8],['close_cover','↓',2]].map(([k,t,bit])=>(a.supported_features&bit)?<button key={k} aria-label={k} onClick={()=>send(id,k)}>{t}</button>:null)}</>}
    {available&&domain==='climate'&&<><small>{a.hvac_action} · {a.preset_mode||'–'} · {a.temperature??'–'}°</small>
     {Number.isFinite(a.temperature)&&Number.isFinite(a.min_temp)&&Number.isFinite(a.max_temp)&&[ -1,1 ].map(sign=>{
      const next=Number((a.temperature+sign*(a.target_temp_step||1)).toFixed(2));
      return <button key={sign} disabled={next<a.min_temp||next>a.max_temp} onClick={()=>heat(id,next)}>{sign<0?'−':'+'}</button>
     })}</>}
   </article>
  })}
  <small role="status">{msg}</small>
 </details>
}
