import React,{useEffect,useState,useRef} from 'react';
import Connect from './Connect.jsx';
import {groups} from './coordination.js';
import {roomEntities, roomSensor, roomLights, roomClimates, formatState} from './logic.js';
import {climate} from './climate.js';
import {Agenda,Board,Calendar,Cameras,Favorites,House,HouseEntry,Level,Strip,Widgets,label as calendarLabel,levelTitle,mayEdit,showCameras,showFavorites} from './Board.jsx';
import {Panel as ConnectPanel} from './Connect3.jsx';
import {DecisionLog} from './DecisionLog.jsx';
import * as Floors from './Floors.jsx';
import * as Household from './Household.jsx';
import {Media,Temperatures} from './Mobile.jsx';
import {evening} from './Settings.jsx';
import {HomeLight,Layers} from './Twin.jsx';
import * as Weather from './Weather.jsx';
import {MediaCard} from './mediaUI.jsx';
const choices={auto:'Automatisch',day:'Wohnatelier',night:'Abendmodus',plan:'Raumplan'};
const key='fab3d:tablet-view',blindKey='fab3d:blind-labels';
export function useTablet(client,enabled,own){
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
 const night=evening(own,now)??(solar==='below_horizon'||(solar!=='above_horizon'&&(now.getHours()<7||now.getHours()>=19)));
 const view=enabled?(mode==='auto'?night?'night':'day':mode):'';
 return {mode,view,now,choose:m=>{set(m);try{localStorage.setItem(key,m)}catch{}}};
}
export function design(view,settings){
 if(!view)return {};
 const night=view==='night',flat=view==='plan';
 return {modules:{...settings.modules,fun:false},tablet:view,sunPatches:settings.sunPatches!==false,style:night?'homely_evening':'homely',autoStyle:false,styleEntity:'',startCam:null,keepView:false,orbitIdle:false,flyIn:false,
 menuTheme:night?'dark':'light',menuColor:'',showLabels:true,showTemps:true,roomHeat:false,labels:'important',holograms:false,flowLines:false,showValues:false,
 floorCards:false,compass:false,sunPath:false,badges:false,roofInHouseView:false,wallMode:'cut',heatmap:'',background:{mode:'gradient',color:night?'#262c39':flat?'#edf3fa':'#fbfaf5',color2:night?'#0d111a':flat?'#dce5ef':'#e5e3db'}};
}
const paths=['M3 9 12 3 21 9V20H15V13H9V20H3Z','M9 17V15A6 6 0 1 1 15 15V17Z M10 21H14','M10 14V5A3 3 0 0 1 16 5V14A5 5 0 1 1 10 14 M13 10V18 M5 6H7 M5 10H7','M3 4H21V20H3Z M3 8H21 M3 12H21 M3 16H21','M4 6H20 M4 12H20 M4 18H20','M3 7 12 2 21 7 12 12Z M3 7V17L12 22 21 17V7 M12 12V22','M6 6L18 18 M6 18L18 6','M12 3L14.8 8.8L21 9.7L16.5 14L17.6 20.3L12 17.3L6.4 20.3L7.5 14L3 9.7L9.2 8.8Z','M3 7H15V17H3Z M15 11L21 8V16L15 13'];
const icon=n=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[n]}/></svg>;
const note=<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M9 17V5L20 3V15M9 9L20 7M9 17a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0M20 15a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0"/></svg>;
const navIcon=id=>id===13?icon(8):id===12?icon(7):id===8?note:icon(id);
const tabs=['Wohnung','Licht','Klima','Rollläden','Menü','Tablet-Ansicht','Räume','Captain Connect','Media','Gebäudezwilling','Kalender','Chips & Widgets','Favoriten','Kameras','Hausmodus','Wetter','Leistung','Haushalt'];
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
   {mode!=='off'&&last&&!last.restart&&<small>Letzte Änderung · {new Date(last.at*1000).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small>}
   {last&&<DecisionLog key={id} data={data} group={id} compact/>}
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
 const heat=climate(client,r,roomClimates(client,plan,r));
 return page===6?{value:heat.value}:{...heat,value:'Ist '+heat.value};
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
export function Tablet({ui,client,plan,plans,setDoc,home,room,tab,settings,heat,toggle,view,show,panel,board}){
 const [page,go]=useState(0);
 board.sheet.current=go; // other parts of the app open and close the sheets
 const en=client.language?.startsWith('en');
 const [showBlinds,setBlinds]=useState(()=>{try{return localStorage.getItem(blindKey)==='on'}catch{return false}});
 const hideBlinds=()=>{setBlinds(false);try{localStorage.removeItem(blindKey)}catch{}};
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
 const active=ui.view==='plan',may=mayEdit(client),floors=Floors.floors(plan);
 return <>
 <header ref={header} className="tc-head" data-blinds={showBlinds?'on':'off'}>
  <button className="tc-logo" aria-label="Zur Gesamtansicht" onClick={reset}>{icon(5)}</button>
  <div><strong>3D Captain</strong><small>{plan.name}</small></div>
  <Household.Open open={()=>go(17)}/>
  <Strip {...board} view={ui.view} now={ui.now} busy={!!panel||showBlinds} calendar={()=>go(10)} house={()=>go(14)}/>
  <Weather.Chip client={board.client} settings={board.settings} open={()=>go(15)}/>
  <button className="tc-picker" aria-label="Tablet-Ansicht" aria-haspopup="dialog" onClick={()=>go(5)}>
   <span>{ui.mode==='auto'?'Auto · '+(ui.view==='night'?'Nacht':'Tag'):choices[ui.mode]}</span>
   <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6L8 11L13 6" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
  </button>
  <Connect client={client} plan={plan} setDoc={setDoc}/>
  <button aria-label="Menü" onClick={()=>go(4)}>{icon(4)}</button>
 </header>
 {showBlinds&&<button className="tc-window-key" onClick={hideBlinds} title="Raumnamen wieder anzeigen">Rollläden · 100 % offen · ? unbekannt　×</button>}
 {!panel&&!showBlinds&&<Board {...board} view={ui.view} now={ui.now} calendar={()=>go(10)}/>}
 {!active&&<button className="tc-time" aria-haspopup="dialog" title={calendarLabel(client)} onClick={()=>go(10)}>{ui.now.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}<small>{ui.now.toLocaleDateString(client.language||'de-DE',{weekday:'long',day:'numeric',month:'long'})}</small><Agenda client={client} settings={board.settings} display={board.display} now={ui.now} view={ui.view}/></button>}
 {active&&(!panel||panel==="room")&&<aside className="tc-rooms"><strong>Räume</strong>{Floors.groups(plan,view,rooms).map(g=><React.Fragment key={g.id}>{g.name&&<h4>{g.name}</h4>}{g.rooms.map(r=><button key={r.id} onClick={()=>pick(r)}><i>{rooms.indexOf(r)+1}</i>{r.name}<b>{temperature(client,r)}</b></button>)}</React.Fragment>)}</aside>}
 <div hidden={!!panel} style={{display:panel?'none':'contents'}}><Floors.Switch plan={plan} view={view} show={show} en={en}/></div>
 {heat&&!panel&&!showBlinds&&<Temperatures client={client} rooms={Floors.visible(plan,view,rooms)} plan={plan} devices={roomClimates} choose={pick}/>}
 {!panel&&<nav className="tc-nav">{[0,1,2,3,8,...(showCameras(client,board.settings)?[13]:[]),...(showFavorites(board.settings)?[12]:[])].map(id=><button key={id} aria-label={tabs[id]} aria-pressed={page===id} onClick={()=>id?go(id):reset()}>{navIcon(id)}<span>{tabs[id]}</span></button>)}</nav>}
 {view.mode!=='house'&&!panel&&<button className="tc-reset" onClick={reset}>Alle Räume</button>}
 {page>0&&<div className="tc-back" onClick={close}><section ref={sheet} className="tc-sheet" role="dialog" aria-modal="true" aria-label={tabs[page]} onClick={e=>e.stopPropagation()} onKeyDown={e=>{
  if(e.key!=='Tab')return;
  const buttons=[...e.currentTarget.querySelectorAll('button:not(:disabled),input,select,summary')].filter(el=>el.getClientRects().length);
  const first=buttons[0],last=buttons[buttons.length-1];
  if(e.target===(e.shiftKey?first:last)){e.preventDefault();(e.shiftKey?last:first).focus()}
 }}>
 <div><strong>{tabs[page]}</strong><button aria-label="Schließen" onClick={close}>{icon(6)}</button></div>
 {page===2&&<button className="mc-heat-btn" aria-pressed={heat} onClick={()=>{toggle(!heat);if(!heat)hideBlinds();close()}}>{heat?'Zur Wohnungsansicht':'Temperaturansicht'}</button>}
 {page===17?<Household.Sheet client={client} plan={plan}/>
 :page===16?<Level {...board}/>
 :page===15?<Weather.Sheet {...board} now={ui.now}/>
 :page===14?<House client={client} may={may}/>
 :page===13?<Cameras {...board}/>
 :page===12?<Favorites {...board}/>
 :page===10?<Calendar {...board} now={ui.now}/>
 :page===11?<Widgets {...board}/>
 :page===9?<Layers client={client} plan={plan} setDoc={setDoc}/>
 :page===8?<Media client={client} rooms={rooms} Player={MediaCard}/>
 :page===7?<><ConnectPanel client={client}/><StatusList data={status}/></>
 :page===5?<>
 <button className="tc-choice" aria-pressed={ui.mode==='auto'} onClick={()=>{ui.choose('auto');reset()}}>
 <span>Automatisch<small>Tag und Nacht nach Sonnenstand</small></span><b>{ui.mode==='auto'?'✓':''}</b></button>
 {['day','night','plan'].map((m,i)=><button key={m} className="tc-choice" aria-pressed={ui.mode===m} onClick={()=>{ui.choose(m);reset()}}>
 <Preview mode={m}/><span>{choices[m]}<small>{['Tag · helle 3D-Ansicht','Nacht · warmes Licht','Draufsicht mit Raumliste'][i]}</small></span><b>{ui.mode===m?'✓':''}</b></button>)}
 <small>Die Auswahl bleibt auf diesem Gerät gespeichert.</small>
 </>:page===4?<>
 <HouseEntry client={client} open={()=>go(14)}/>
 {admin&&<button onClick={()=>go(7)}>Captain Connect <b>{statusLabel(status)}</b></button>}
 <button onClick={()=>{const trigger=header.current.querySelector('.cc-trigger');close();trigger.click()}}>Verbundene Plugins <b>{header.current?.querySelector('.cc-trigger span')?.textContent}</b></button>
 <small>Darstellung</small>
 <button onClick={()=>go(5)}>Tablet-Ansicht <b>{choices[ui.mode]}</b></button>
 <button onClick={()=>go(16)}>{levelTitle(client)} <b>{levelTitle(client,board.perf.value)}</b></button>
 {document.fullscreenEnabled&&<button onClick={fullscreen}>{full?'Vollbild beenden':'Vollbild starten'}</button>}
 {error&&<p role="alert">{error}</p>}
 <button onClick={()=>go(6)}>Räume <b>{rooms.length}</b></button>
 <button onClick={()=>go(9)}>{en?'Building twin':'Gebäudezwilling'}</button>
 <button onClick={()=>go(15)}>{Weather.title(client)}</button>
 {Household.has(plan)&&<button onClick={()=>go(17)}>{Household.title(client)}</button>}
 <button onClick={()=>go(10)}>{en?'Calendar':'Kalender'}</button>
 <button onClick={()=>go(13)}>{en?'Cameras':'Kameras'}</button>
 <button onClick={()=>go(12)}>{en?'Favourites':'Favoriten'}</button>
 {may&&<button onClick={()=>go(11)}>Chips & Widgets</button>}
 <button onClick={()=>go(8)}>Media</button>
 {plan.openings?.some(o=>o.cover&&o.kind!=='garage')&&<button aria-pressed={showBlinds} onClick={()=>{setBlinds(!showBlinds);try{localStorage.setItem(blindKey,showBlinds?'off':'on')}catch{}close()}}>Rollladenpositionen <b>{showBlinds?'Ein':'Aus'}</b></button>}
 <button onClick={()=>{toggle(v=>!v);close()}}>Captain-Ansicht <b>{heat?'Ein':'Aus'}</b></button>
 {floors.length>1&&floors.map(f=><button key={f.id} onClick={()=>{Floors.pick(plan,[f.id],show);close()}}>{f.name}<b>Etage</b></button>)}
 {plans.length>1&&plans.map(p=><button key={p.id} onClick={()=>{setDoc(d=>({...d,activePlan:p.id}));reset()}}>{p.name}<b>Grundriss</b></button>)}
 {may&&<>
 <small>Einrichtung</small>
 <button onClick={()=>{close();tab('editor')}}>Editor</button>
 <button onClick={()=>{close();settings()}}>Einstellungen</button>
 </>}
 </>:<>{page===1&&<HomeLight client={client}/>}{rows.length===0&&<p>Keine passenden Geräte in den Räumen.</p>}
 {rows.map(([r,v])=><button className="tc-device" key={r.id} onClick={()=>pick(r)}>
 <span className={v.lit?'tc-on':''}>{icon(page===6?0:page)}</span>
 <span>{r.name}{Floors.tag(plan,r)&&<small>{Floors.tag(plan,r)}</small>}{v.note&&<small>{v.note}</small>}</span><b>{v.value}</b><span aria-hidden="true">›</span>
 {v.lines?.map(([name,value],i)=><small key={i}>{name}<b>{value}</b></small>)}
 </button>)}</>}
 </section></div>}
 </>;
}

