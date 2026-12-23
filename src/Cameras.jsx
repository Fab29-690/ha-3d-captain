import React,{useEffect,useRef,useState} from 'react';
const words={
 de:{pick:'Kameras auswählen',one:'Groß zeigen',all:'Alle ausgewählten zeigen',none:'Keine Kamera ausgewählt.',empty:'Home Assistant hat noch keine Kamera. Füge sie unter Einstellungen → Geräte & Dienste hinzu.',gone:'Nicht erreichbar',wait:'Bild wird geladen …',unlock:'Aufschließen',lock:'Abschließen',open:'Tür öffnen',confirm:'Noch einmal tippen',failed:'Das hat nicht geklappt.',busy:'Bitte warten …',talk:'Sprechen',more:'Details',setup:'Einrichten',done:'Fertig',door:'Tür für',nodoor:'Keine Tür',auto:'Automatisch',offer:'Diese Kameras anzeigen',hidden:'Alle Kameras sind ausgeblendet. Ein Administrator kann sie unter „Einrichten“ wieder anzeigen.',menu:'Kameras in der Menüleiste zeigen',info:'„Sprechen“ erscheint bei Kameras, die Gegensprechen in Home Assistant unterstützen (ab Version 2026.11, einschalten unter Einstellungen → System → Labs). Im Browser braucht das Mikrofon eine HTTPS-Verbindung.',shared:'Ausgeblendete Kameras und Türen gelten für alle Geräte. Welche Bilder oben eingeschaltet sind, merkt sich jedes Gerät selbst.',jammed:'Schloss klemmt',locked:'Verriegelt',unlocked:'Entriegelt'},
 en:{pick:'Choose cameras',one:'Show large',all:'Show all selected',none:'No camera selected.',empty:'Home Assistant has no camera yet. Add one under Settings → Devices & services.',gone:'Not available',wait:'Loading image …',unlock:'Unlock',lock:'Lock',open:'Open door',confirm:'Tap again',failed:'That did not work.',busy:'Please wait …',talk:'Talk',more:'Details',setup:'Set up',done:'Done',door:'Door for',nodoor:'No door',auto:'Automatic',offer:'Show these cameras',hidden:'All cameras are hidden. An administrator can show them again under “Set up”.',menu:'Show cameras in the menu bar',info:'“Talk” appears for cameras that support two-way audio in Home Assistant (2026.11 or later, enable it under Settings → System → Labs). In a browser the microphone needs an HTTPS connection.',shared:'Hidden cameras and doors apply to all devices. Each device remembers which images are switched on above.',jammed:'Lock is jammed',locked:'Locked',unlocked:'Unlocked'}
};
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
const domain=id=>(id||'').split('.')[0];
const key='fab3d:cameras';
const dead=s=>!s||s.state==='unavailable';
const streams=s=>!!((s?.attributes?.supported_features||0)&2);
/** Real cameras first: maps and weather images have no live stream. */
export function cameras(client){
 return Object.keys(client.states).filter(id=>domain(id)==='camera').sort((a,b)=>streams(client.states[b])-streams(client.states[a])||client.name(a).localeCompare(client.name(b)));
}
/** Cameras the user has not hidden. */
export const offered=(client,settings)=>cameras(client).filter(id=>!settings.cameras?.hidden?.includes(id));
export function initial(client,settings){
 const all=offered(client,settings);
 try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved))return saved.filter(id=>all.includes(id))}catch{}
 const live=all.filter(id=>streams(client.states[id])&&!dead(client.states[id]));
 return (live.length?live:all.filter(id=>!dead(client.states[id]))).slice(0,4);
}
export const showCameras=(client,settings)=>settings.cameras?.menu??Object.entries(client.states).some(([id,s])=>domain(id)==='camera'&&streams(s));
const device=(client,id)=>client.hass?.entities?.[id]?.device_id;
/** The lock of the same device, unless another door is linked. */
export function doorOf(client,settings,id){
 const linked=settings.cameras?.doors?.[id];
 if(linked!==undefined)return linked;
 const d=device(client,id);
 return d?Object.keys(client.states).find(e=>domain(e)==='lock'&&device(client,e)===d)||'':'';
}
/** What the door buttons do. "risky" ones need a second tap. */
export function actions(client,id){
 const s=client.states[id],d=domain(id);
 if(dead(s))return [];
 if(d==='lock'){
  const out=[s.state==='locked'?{name:'unlock',service:'unlock',risky:true}:{name:'lock',service:'lock'}];
  if((s.attributes?.supported_features||0)&1)out.push({name:'open',service:'open',risky:true});
  return out;
 }
 const service={cover:'open_cover',button:'press',input_button:'press',switch:'turn_on',input_boolean:'turn_on',script:'turn_on',scene:'turn_on'}[d];
 return service?[{name:'open',service,risky:true}]:[];
}
const details=(e,id)=>e.currentTarget.dispatchEvent(new CustomEvent('hass-more-info',{bubbles:true,composed:true,detail:{entityId:id}}));
let loading;
/** Home Assistant loads its camera player on demand; a picture card pulls it in. */
function player(){
 if(customElements.get('ha-camera-stream'))return Promise.resolve(true);
 if(!window.loadCardHelpers)return Promise.resolve(false);
 return loading=loading||window.loadCardHelpers().then(h=>{
  h.createCardElement({type:'picture-entity',entity:'camera.none',camera_view:'live'});
  return Promise.race([customElements.whenDefined('ha-camera-stream').then(()=>true),new Promise(r=>setTimeout(()=>r(false),8000))]);
 }).catch(()=>false).then(ok=>{if(!ok)loading=null;return ok});
}
function Live({client,id}){
 const box=useRef(null),el=useRef(null),[ready,set]=useState(false);
 useEffect(()=>{let on=true;player().then(ok=>on&&set(ok));return ()=>{on=false}},[]);
 useEffect(()=>{
  if(!ready)return;
  const e=el.current=document.createElement('ha-camera-stream');
  e.muted=true;e.controls=false;e.hass=client.hass;e.stateObj=client.states[id];
  box.current.append(e);
  return ()=>{e.remove();el.current=null};
 },[ready,id]);
 useEffect(()=>{if(el.current){el.current.hass=client.hass;el.current.stateObj=client.states[id]}});
 return <div className="tk-live" ref={box}/>;
}
function Picture({client,id,live}){
 const s=client.states[id],src=s?.attributes?.entity_picture,l=text(client),[tick,set]=useState(()=>Date.now()),[good,ok]=useState(false);
 useEffect(()=>{
  const t=setInterval(()=>document.hidden||set(Date.now()),live?15000:3000);
  return ()=>clearInterval(t);
 },[live]);
 if(dead(s))return <p className="tk-noimage">{l.gone}</p>;
 return <>{!good&&<p className="tk-noimage">{l.wait}</p>}
  {src&&<img src={client.imageUrl(src)+(src.includes('?')?'&':'?')+'_t='+tick} alt={client.name(id)} style={good?undefined:{visibility:'hidden'}} onLoad={()=>ok(true)} onError={()=>ok(false)}/>}
  {live&&<Live client={client} id={id}/>}</>;
}
function Door({client,id}){
 const l=text(client),[ask,set]=useState(''),[state,tell]=useState('');
 useEffect(()=>{if(!ask)return;const t=setTimeout(()=>set(''),3000);return ()=>clearTimeout(t)},[ask]);
 const s=client.states[id];
 if(!s)return null;
 const run=async(e,a)=>{
  if(s.attributes?.code_format)return details(e,id);
  if(a.risky&&ask!==a.name)return set(a.name);
  set('');tell('busy');
  try{await client.callService(domain(id),a.service,{},{entity_id:id});tell('')}catch{tell('failed')}
 };
 const list=actions(client,id),status=dead(s)?l.gone:state?l[state]:domain(id)==='lock'?l[s.state]||'':'';
 return <div className="tk-door"><span>{client.name(id)}{status&&<small role="status">{status}</small>}</span>
  {list.map(a=><button key={a.name} className={ask===a.name?'ask':a.risky?'':'calm'} disabled={state==='busy'} onClick={e=>run(e,a)}>{ask===a.name?l.confirm:l[a.name]}</button>)}</div>;
}
function Camera({client,settings,id,live,big,zoom}){
 const l=text(client),[talk,set]=useState(false),door=doorOf(client,settings,id);
 useEffect(()=>{
  let on=true;
  if(streams(client.states[id]))client.call({type:'camera/capabilities',entity_id:id}).then(r=>on&&set(r?.two_way_audio===true)).catch(()=>{});
  return ()=>{on=false};
 },[id]);
 return <figure className="tk-cam"><button className="tk-picture" aria-label={(big?l.all:l.one)+': '+client.name(id)} onClick={zoom}><Picture client={client} id={id} live={live}/></button>
  <figcaption><b>{client.name(id)}</b>{talk&&<button onClick={e=>details(e,id)}>🎙 {l.talk}</button>}<button className="calm" onClick={e=>details(e,id)}>{l.more}</button></figcaption>
  {door&&<Door client={client} id={door}/>}</figure>;
}
const doors=/^(lock|cover|button|input_button|switch|input_boolean|script|scene)\./;
export function Cameras({client,settings,save}){
 const l=text(client),every=cameras(client),all=offered(client,settings),[picked,pick]=useState(()=>initial(client,settings)),[big,enlarge]=useState(''),[setup,open]=useState(false);
 const choose=ids=>{pick(ids);enlarge('');try{localStorage.setItem(key,JSON.stringify(ids))}catch{}};
 const shown=(big?[big]:picked).filter(id=>all.includes(id));
 const offer=(id,on)=>{
  const hidden=(settings.cameras?.hidden||[]).filter(x=>x!==id);
  if(!on)hidden.push(id);
  if(big===id)enlarge('');
  save({cameras:{...settings.cameras,hidden}});
 };
 const link=(id,entity)=>{const map={...settings.cameras?.doors};if(entity===undefined)delete map[id];else map[id]=entity;save({cameras:{...settings.cameras,doors:map}})};
 const targets=Object.keys(client.states).filter(id=>doors.test(id)).sort((a,b)=>(domain(b)==='lock')-(domain(a)==='lock')||client.name(a).localeCompare(client.name(b)));
 if(!every.length)return <p>{l.empty}</p>;
 return <section className="tk tk-cams">
  <div className="tk-chips" role="group" aria-label={l.pick}>{all.map(id=><button key={id} aria-pressed={picked.includes(id)} onClick={()=>choose(picked.includes(id)?picked.filter(x=>x!==id):[...picked,id])}>{client.name(id)}</button>)}
   {save&&<button className="tk-setup" aria-expanded={setup} onClick={()=>open(!setup)}>{setup?l.done:l.setup}</button>}</div>
  {setup&&save&&<div className="tk-config">
   <fieldset><legend>{l.offer}</legend>{every.map(id=><label className="tk-tile" key={id}><input type="checkbox" checked={all.includes(id)} onChange={e=>offer(id,e.target.checked)}/><span>{client.name(id)}<small>{id}{dead(client.states[id])&&" · "+l.gone}</small></span></label>)}</fieldset>
   {all.map(id=>{
    const value=settings.cameras?.doors?.[id];
    return <label key={id}>{l.door} {client.name(id)}<select value={value===undefined?'auto':value} onChange={e=>link(id,e.target.value==='auto'?undefined:e.target.value)}>
     <option value="auto">{l.auto}</option><option value="">{l.nodoor}</option>{value&&!targets.includes(value)&&<option value={value}>{value}</option>}{targets.map(t=><option key={t} value={t}>{client.name(t)} ({t})</option>)}</select></label>;
   })}
   <label className="tk-tile"><input type="checkbox" checked={showCameras(client,settings)} onChange={e=>save({cameras:{...settings.cameras,menu:e.target.checked}})}/>{l.menu}</label>
   <small>{l.info}</small><small>{l.shared}</small></div>}
  {shown.length?<div className="tk-wall" data-count={Math.min(shown.length,5)}>{shown.map(id=><Camera key={id} client={client} settings={settings} id={id} big={!!big} zoom={()=>picked.length>1&&enlarge(big?'':id)} live={streams(client.states[id])&&shown.length<=4}/>)}</div>:<p>{all.length?l.none:l.hidden}</p>}
 </section>;
}
