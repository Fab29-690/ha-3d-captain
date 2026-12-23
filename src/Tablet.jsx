import React,{useEffect,useState,useRef} from 'react';
import Connect from './Connect.jsx';
import {Panel as ConnectPanel} from './Connect3.jsx';
import {Layers} from './Twin.jsx';
import {groups} from './coordination.js';
import {roomEntities, roomSensor, roomLights, formatState} from './logic.js';
const choices={auto:'Automatisch',day:'Wohnatelier',night:'Abendmodus',plan:'Raumplan',classic:'Klassisch'};
const key='fab3d:tablet-view';
export function useTablet(client,enabled){
 const [mode,set]=useState(()=>{try{const m=localStorage.getItem(key);return Object.hasOwn(choices,m)?m:'auto'}catch{return 'auto'}});
 const [now,tick]=useState(()=>new Date());
 const sun=client.states['sun.sun']?.state;
 const [solar,sync]=useState(sun);
 useEffect(()=>{
  if(!enabled)return;
  sync(client.states['sun.sun']?.state);
  const off=client.on(()=>sync(client.states['sun.sun']?.state));
  const timer=setInterval(()=>tick(new Date()),15000);
  return ()=>{off();clearInterval(timer)};
 },[enabled,client]);
 const night=solar==='below_horizon'||(solar!=='above_horizon'&&(now.getHours()<7||now.getHours()>=19));
 const view=enabled&&mode!=='classic'?(mode==='auto'?night?'night':'day':mode):'';
 return {mode,view,now,choose:m=>{set(m);try{localStorage.setItem(key,m)}catch{}}};
}
export function design(view,settings){
 if(!view)return {};
 const night=view==='night',flat=view==='plan';
 return {modules:{...settings.modules,fun:false},tablet:view,sunPatches:false,style:night?'homely_evening':'homely',autoStyle:false,styleEntity:'',startCam:null,keepView:false,orbitIdle:false,flyIn:false,
 menuTheme:night?'dark':'light',menuColor:'',showLabels:true,showTemps:true,roomHeat:false,labels:'important',holograms:false,flowLines:false,showValues:false,
 floorCards:false,compass:false,sunPath:false,badges:false,roofInHouseView:false,wallMode:'cut',heatmap:'',background:{mode:'gradient',color:night?'#262c39':flat?'#edf3fa':'#fbfaf5',color2:night?'#0d111a':flat?'#dce5ef':'#e5e3db'}};
}
const paths=['M3 9 12 3 21 9V20H15V13H9V20H3Z','M9 17V15A6 6 0 1 1 15 15V17Z M10 21H14','M10 14V5A3 3 0 0 1 16 5V14A5 5 0 1 1 10 14 M13 10V18 M5 6H7 M5 10H7','M3 4H21V20H3Z M3 8H21 M3 12H21 M3 16H21','M4 6H20 M4 12H20 M4 18H20','M3 7 12 2 21 7 12 12Z M3 7V17L12 22 21 17V7 M12 12V22','M6 6L18 18 M6 18L18 6'];
const icon=n=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[n]}/></svg>;
const tabs=['Wohnung','Licht','Klima','Rollläden','Menü','Tablet-Ansicht','Räume','Captain Connect','Gebäudezwilling'];
const modes={test:'Testlauf',live:'Automatik aktiv',off:'Aus'};
function useStatus(client,visible){
 const [data,set]=useState(null);
 useEffect(()=>{
  if(!visible)return;
  let active=true,timer,timeout;
  async function check(){
   try{
    const result=await Promise.race([client.call({type:'fab3d/coordination'}),new Promise((_,reject)=>{timeout=setTimeout(reject,8000)})]);
    if(active)set(result?.rules&&result.status&&Array.isArray(result.history)?result:false);
   }catch{if(active)set(false)}
   finally{clearTimeout(timeout);if(active)timer=setTimeout(check,30000)}
  }
  check();
  return ()=>{active=false;clearTimeout(timer);clearTimeout(timeout)};
 },[client,visible]);
 return visible?data:null;
}
function statusLabel(data){
 if(!data)return data===false?'Status unbekannt':'Prüfe …';
 const values=Object.keys(groups).map(id=>data.rules[id]?.mode||'off');
 if(values.includes('live'))return values.includes('test')?'Aktiv + Testlauf':modes.live;
 return values.includes('test')?modes.test:'Automatik aus';
}
function StatusList({data}){
 if(!data)return <p>{data===false?'Status derzeit nicht verfügbar.':'Status wird geladen …'}</p>;
 return <>{Object.entries(groups).map(([id,name])=>{
  const mode=data.rules[id]?.mode||'off';
  const last=data.history.find(item=>item.group===id);
  return <article className="tc-group" key={id}>
   <div>{name}<b>{modes[mode]||'Unbekannt'}</b></div>
   {mode!=='off'&&<p>{data.status[id]||'Noch keine Entscheidung'}</p>}
   {mode!=='off'&&last&&<small>Letzte Änderung · {new Date(last.at*1000).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small>}
  </article>
 })}<small>Im Testlauf sendet Captain Connect für die jeweilige Gruppe keine Fahrbefehle.</small></>;
}
const online=s=>s&&!['unknown','unavailable'].includes(s.state);
const degrees=n=>n.toLocaleString('de-DE',{maximumFractionDigits:1})+'°';
function details(client,plan,r,page){
 const states=client.states;
 if(page===1){
  const ids=roomLights(client,plan,r);
  if(!ids.length)return;
  const on=ids.filter(id=>states[id]?.state==='on').length;
  const missing=ids.filter(id=>!online(states[id])).length;
  return {value:missing===ids.length?'–':on+' an',note:missing?missing+' nicht verfügbar':ids.length===1?'1 Licht':ids.length+' Lichter',lit:on>0};
 }
 const ids=roomEntities(client,r);
 if(page===3){
  const covers=ids.filter(id=>id.startsWith('cover.')&&!['garage','door','gate','window','damper'].includes(states[id]?.attributes.device_class));
  if(!covers.length)return;
  const lines=covers.map(id=>[client.name(id),online(states[id])?formatState(client,id):'Nicht verfügbar']);
  return {lines,value:covers.length===1?'1 Rollladen':covers.length+' Rollläden'};
 }
 const value=temperature(client,r);
 if(page===6)return {value};
 const thermostats=ids.filter(id=>id.startsWith('climate.')).map(id=>states[id]);
 if(!value&&!thermostats.length)return;
 const targets=[...new Set(thermostats.filter(s=>online(s)&&s.state!=='off').map(s=>s.attributes.temperature).filter(Number.isFinite))];
 const heating=thermostats.some(s=>online(s)&&s.attributes.hvac_action==='heating');
 const note=[heating?'Heizt':'',targets.length?'Ziel '+targets.map(degrees).join(' / '):'',thermostats.some(s=>!online(s))?'Thermostat nicht verfügbar':''].filter(Boolean).join(' · ');
 return {value:value||'–',note:note||(thermostats.length?'Kein aktives Heizziel':'Raumtemperatur'),lit:heating};
}
function Preview({mode}){
 const flat=mode==='plan';
 return <svg className={'tc-preview tc-mini-'+mode} viewBox="0 0 96 64" aria-hidden="true">
  <g transform={flat?'translate(22 11)':mode==='night'?'matrix(.94 -.30 .46 .67 14 26)':'matrix(.94 .30 -.46 .67 30 10)'}>
   <path d="M0 0H58V42H0Z" fill="currentColor" opacity=".25"/>
   <path d="M0 0H58V42H0Z M32 0V12M32 20V42M32 24H43M49 24H58" stroke="currentColor" fill="none" strokeWidth="3"/>
   <path d="M7 8V30H23M39 7H51V15H39Z" stroke="currentColor" strokeWidth="5" fill="none" opacity=".65"/>
  </g>
  {flat&&<path d="M6 13H15M6 21H15M6 29H15M6 37H15" stroke="currentColor" strokeWidth="3"/>}
 </svg>
}
export function Switch({ui,home}){
 return <select className="tc-select" aria-label="Tablet-Ansicht" value={ui.mode} onChange={ev=>{ui.choose(ev.target.value);home()}}>
 {Object.entries(choices).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>;
}
function temperature(client,r){
 const t=roomSensor(client,r,'temperature');
 const v=Number.parseFloat(t?.state);
 return Number.isFinite(v)&&online(client.states[t.entity_id]||t)?degrees(v):'';
}
export function Tablet({ui,client,plan,plans,setDoc,home,room,floor,tab,settings,heat,toggle,view,panel}){
 const [page,go]=useState(0);
 const admin=!!client.hass?.user?.is_admin;
 const status=useStatus(client,admin);
 const screen=useRef(null);
 const sheet=useRef(null);
 useEffect(()=>{
  const el=sheet.current;
  if(!el)return;
  const opener=el.getRootNode().activeElement;
  el.scrollTop=0;
  el.querySelector('button').focus({preventScroll:true});
  return ()=>opener?.focus({preventScroll:true});
 },[page]);
 const [full,setFull]=useState(!!document.fullscreenElement);
 const [error,warn]=useState('');
 useEffect(()=>{
  const changed=()=>setFull(!!document.fullscreenElement);
  document.addEventListener('fullscreenchange',changed);
  return ()=>{
   document.removeEventListener('fullscreenchange',changed);
   if(screen.current?.matches(':fullscreen'))document.exitFullscreen().catch(()=>{});
  };
 },[]);
 async function fullscreen(e){
  warn('');
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else {
    screen.current=e.currentTarget.closest('.np-app');
    await screen.current.requestFullscreen();
   }
   close();
  }catch{warn('Dieser Browser lässt Vollbild hier nicht zu.')}
 }
 const [,draw]=useState(0);
 useEffect(()=>client.on(()=>draw(n=>n+1)),[client]);
 useEffect(()=>{const onKey=e=>{if(e.key==='Escape')go(0)};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
 const rooms=plan.rooms.filter(r=>!r.outdoor);
 const weather=Object.values(client.states).find(s=>s.entity_id?.startsWith('weather.')&&Number.isFinite(s.attributes.temperature));
 const close=()=>go(0);
 const reset=()=>{close();home()};
 const header=useRef(null);
 const category=useRef('');
 const pick=r=>{
  category.current=['','light','climate','cover'][page]||'';
  close();room(r);
 };
 useEffect(()=>{
  if(page||!category.current)return;
  const frame=requestAnimationFrame(()=>{
   const root=header.current?.closest('.np-app')?.querySelector('.fx-room');
   if(!root)return;
   const section=root.querySelector('[data-category="'+category.current+'"]')||
    (category.current==='climate'&&root.querySelector('[data-category="sensor"]'));
   category.current='';
   if(section)section.scrollIntoView({block:'nearest'});
  });
  return ()=>cancelAnimationFrame(frame);
 },[panel,page]);
 const rows=page===6||page>0&&page<4?rooms.map(r=>[r,details(client,plan,r,page)]).filter(([,v])=>v):[];
 const active=ui.view==='plan';
 return <>
 <header ref={header} className="tc-head">
  <button className="tc-logo" aria-label="Zur Gesamtansicht" onClick={reset}>{icon(5)}</button>
  <div><strong>3D Captain</strong><small>{plan.name}</small></div>
  <span style={{flex:1}}/>
  {weather&&<span className="tc-weather">{weather.attributes.temperature} {weather.attributes.temperature_unit||'°C'} außen</span>}
  <button className="tc-picker" aria-label="Tablet-Ansicht" aria-haspopup="dialog" onClick={()=>go(5)}>
   <span>{ui.mode==='auto'?'Auto · '+(ui.view==='night'?'Nacht':'Tag'):choices[ui.mode]}</span>
   <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6L8 11L13 6" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
  </button>
  {admin&&<button className="tc-status" onClick={()=>go(7)}><i/>{statusLabel(status)}</button>}
  <Connect client={client} plan={plan} setDoc={setDoc}/>
  <button aria-label="Menü" onClick={()=>go(4)}>{icon(4)}</button>
 </header>
 {!active&&<div className="tc-time">{ui.now.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}<small>{ui.now.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}</small></div>}
 {active&&(!panel||panel==="room")&&<aside className="tc-rooms"><strong>Räume</strong>{rooms.map((r,j)=><button key={r.id} onClick={()=>pick(r)}><i>{j+1}</i>{r.name}<b>{temperature(client,r)}</b></button>)}</aside>}
 {!panel&&<nav className="tc-nav">{tabs.slice(0,4).map((t,j)=><button key={j} aria-label={t} aria-pressed={page===j} onClick={()=>j?go(j):reset()}>{icon(j)}<span>{t}</span></button>)}</nav>}
 {view.mode!=='house'&&!panel&&<button className="tc-reset" onClick={reset}>Alle Räume</button>}
 {page>0&&<div className="tc-back" onClick={close}><section ref={sheet} className="tc-sheet" role="dialog" aria-modal="true" aria-label={tabs[page]} onClick={e=>e.stopPropagation()} onKeyDown={e=>{
  if(e.key!=='Tab')return;
  const buttons=e.currentTarget.querySelectorAll('button');
  const first=buttons[0],last=buttons[buttons.length-1];
  if(e.target===(e.shiftKey?first:last)){e.preventDefault();(e.shiftKey?last:first).focus()}
 }}>
 <div><strong>{tabs[page]}</strong><button aria-label="Schließen" onClick={close}>{icon(6)}</button></div>
 {page===8?<Layers client={client} plan={plan} setDoc={setDoc}/>:page===7?<><ConnectPanel client={client}/><StatusList data={status}/></>:page===5?<>
 <button className="tc-choice" aria-pressed={ui.mode==='auto'} onClick={()=>{ui.choose('auto');reset()}}>
 <span>Automatisch<small>Tag und Nacht nach Sonnenstand</small></span><b>{ui.mode==='auto'?'✓':''}</b></button>
 {['day','night','plan'].map((m,i)=><button key={m} className="tc-choice" aria-pressed={ui.mode===m} onClick={()=>{ui.choose(m);reset()}}>
 <Preview mode={m}/><span>{choices[m]}<small>{['Tag · helle 3D-Ansicht','Nacht · warmes Licht','Draufsicht mit Raumliste'][i]}</small></span><b>{ui.mode===m?'✓':''}</b></button>)}
 <small>Die Auswahl bleibt auf diesem Gerät gespeichert.</small>
 <button onClick={()=>{ui.choose('classic');reset()}}>Klassische Ansicht</button>
 </>:page===4?<>
 {admin&&<button onClick={()=>go(7)}>Captain Connect <b>{statusLabel(status)}</b></button>}
 <button onClick={()=>go(8)}>Gebäudezwilling</button>
 <small>Darstellung</small>
 <button onClick={()=>go(5)}>Tablet-Ansicht <b>{choices[ui.mode]}</b></button>
 {document.fullscreenEnabled&&<button onClick={fullscreen}>{full?'Vollbild beenden':'Vollbild starten'}</button>}
 {error&&<p role="alert">{error}</p>}
 <button onClick={()=>go(6)}>Räume <b>{rooms.length}</b></button>
 <button onClick={()=>{toggle(v=>!v);close()}}>Captain-Ansicht <b>{heat?'Ein':'Aus'}</b></button>
 {plan.floors.map(f=><button key={f.id} onClick={()=>{floor(f);close()}}>{f.name}<b>Etage</b></button>)}
 {plans.length>1&&plans.map(p=><button key={p.id} onClick={()=>{setDoc(d=>({...d,activePlan:p.id}));reset()}}>{p.name}<b>Grundriss</b></button>)}
 <small>Einrichtung</small>
 <button onClick={()=>{close();tab('editor')}}>Editor</button>
 <button onClick={()=>{close();tab('ext')}}>Erweiterungen</button>
 <button onClick={()=>{close();settings()}}>Einstellungen</button>
 </>:<>{rows.length===0&&<p>Keine passenden Geräte in den Räumen.</p>}
 {rows.map(([r,v])=><button className="tc-device" key={r.id} onClick={()=>pick(r)}>
 <span className={v.lit?'tc-on':''}>{icon(page===6?0:page)}</span>
 <span>{r.name}{v.note&&<small>{v.note}</small>}</span><b>{v.value}</b><span aria-hidden="true">›</span>
 {v.lines?.map(([name,value],i)=><small key={i}>{name}<b>{value}</b></small>)}
 </button>)}</>}
 </section></div>}
 </>;
}


