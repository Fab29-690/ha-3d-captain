import {climate,ids} from './climate.js';
export {unit,sensor,climate} from './climate.js';
import {Music,musicPlayer} from './Music.jsx';
export {NowPlaying} from './Music.jsx';
import React,{useState} from 'react';

const valid=s=>s&&!['unavailable','unknown'].includes(s.state);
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
