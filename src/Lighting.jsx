import React,{useState} from 'react';
import {speak,lit,room as find} from './lighting.js';
/** Scenes start through Home Assistant like any other scene. There is no second way to control lights. */
function Scenes({client:c,scenes,title}){
 const l=speak(c),[note,say]=useState(''),[busy,wait]=useState('');
 if(!scenes.length)return null;
 async function start(s){
  wait(s.id);say('');
  try{await c.callService('scene','turn_on',{},{entity_id:s.entity});say(l.started(s.name));setTimeout(()=>c.captainLighting?.(),1500)}
  catch{say(l.failed)}
  finally{wait('')}
 }
 return <div className="lt-scenes"><b>{title}</b><div>{scenes.map(s=>{
  const ready=s.entity&&c.states[s.entity]&&c.states[s.entity].state!=='unavailable';
  return <button key={s.id} disabled={!ready||!!busy} aria-pressed={s.active} title={ready?undefined:l.missing} onClick={()=>start(s)}>{s.name}{s.active&&<small>{l.active}</small>}</button>})}</div>
  <small role="status">{note}</small></div>;
}
export function RoomLight({client:c,room}){
 const r=find(c,room.area),l=speak(c);
 if(!r)return null;
 return <section className="lt"><h4>{l.title}</h4>
  <p><span className={'lt-state '+(r.override?'override':r.automation)}>{l[r.automation]}</span>{r.override&&<span className="lt-state override">{l.override}</span>}{r.profile&&<span>{l.profile}: {r.profile}</span>}</p>
  {r.unavailable>0&&<p role="status">⚠ {l.gone(r.unavailable)}</p>}
  {r.groups.length>0&&<><b>{l.areas}</b><ul>{r.groups.map(g=><li key={g.id}><span>{g.name}</span><span>{l.on(lit(c,g.lights),g.lights.length)}</span></li>)}</ul></>}
  <Scenes client={c} title={l.scenes} scenes={c.twinLighting.scenes.filter(s=>s.area===room.area)}/>
 </section>;
}
/** Scenes without a room, on the light page of the menu. */
export function HomeLight({client:c}){
 const scenes=c.twinLighting?.scenes.filter(s=>!s.area)||[];
 return scenes.length?<section className="lt"><Scenes client={c} title={speak(c).home} scenes={scenes}/></section>:null;
}
