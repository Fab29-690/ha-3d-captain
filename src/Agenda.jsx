// Events right below the date, and the level of the 3D picture on this device.
import React,{useEffect,useRef,useState} from 'react';
import {agenda,calendars,chosen,days,period,periods,reach,startOf,under} from './calendar.js';
import {useEvents} from './events.js';
const words={
 de:{today:'Heute',tomorrow:'Morgen',none:{today:'Heute keine Termine',two:'Heute und morgen frei',next:'Keine Termine'},failed:'Kalender nicht erreichbar',more:n=>`+ ${n} weitere`,untitled:'Ohne Titel',
  title:'Unter dem Datum',periods:{two:'Heute und morgen',today:'Nur heute',next:'Nächste Termine',off:'Nichts zeigen'},from:'Diese Kalender zeigen',hint:'Es stehen höchstens drei Termine unter dem Datum. Tippe darauf, um den Kalender zu öffnen.',
  level:'Leistung',levels:{auto:['Automatisch','Schätzt das Gerät ein und stellt sich selbst herunter, wenn das Bild ruckelt.'],high:['Hoch','Schatten von Sonne und Lampen, Spiegelungen im Boden, feinste Kanten. Für schnelle Geräte.'],medium:['Ausgewogen','Schatten der Sonne, Lichtreflexe und Leuchten der Lampen. Für gute Tablets.'],low:['Sparsam','Oberflächen und weiche Schatten ohne weitere Effekte. Für ältere Tablets.']},
  now:'Zurzeit',device:'Gilt nur für dieses Gerät. Ruckelt das Bild, wähle eine Stufe niedriger.'},
 en:{today:'Today',tomorrow:'Tomorrow',none:{today:'No events today',two:'Nothing today or tomorrow',next:'No events'},failed:'Calendar not available',more:n=>`+ ${n} more`,untitled:'Untitled',
  title:'Below the date',periods:{two:'Today and tomorrow',today:'Today only',next:'Next events',off:'Show nothing'},from:'Show these calendars',hint:'At most three events stand below the date. Tap them to open the calendar.',
  level:'Performance',levels:{auto:['Automatic','Estimates the device and steps down by itself when the picture stutters.'],high:['High','Shadows of sun and lamps, reflections in the floor, finest edges. For fast devices.'],medium:['Balanced','Shadows of the sun, light reflections and glowing lamps. For good tablets.'],low:['Economical','Surfaces and soft shading without further effects. For older tablets.']},
  now:'Currently',device:'Applies to this device only. If the picture stutters, choose a lower level.'}
};
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
const locale=c=>c.language||'de-DE';
const clock=(c,d)=>d.toLocaleTimeString(locale(c),{hour:'2-digit',minute:'2-digit'});
const dayName=(c,d,now)=>{const n=days(now,d),l=text(c);return n<=0?l.today:n===1?l.tomorrow:d.toLocaleDateString(locale(c),{weekday:'short',day:'numeric',month:'short'})};
/** rows: how many lines fit. Day names and the remaining number need a line as well. */
function fit(events,now,show,limit,rows){
 for(let n=limit;;n--){const a=agenda(events,now,show,n),lines=a.groups.reduce((s,g)=>s+g.events.length+(days(now,g.day)>0),a.more?1:0);if(n<=1||lines<=rows)return a}
}
function usePlan({client,settings,display,now},limit,rows=99){
 const show=period(settings),ids=show==='off'?[]:under(chosen(calendars(client,display),settings),settings);
 const {events,failed,loading}=useEvents(client,ids,startOf(now),reach(show==='off'?'today':show,now));
 return {show,ids,loading,failed,...fit(events,now,show,limit,rows)};
}
/** Inside the clock button. Reports its height, so the tiles beside the clock can make room. */
export function Agenda(props){
 const {client,now,view}=props,l=text(client),ref=useRef(null),[rows,setRows]=useState(99),{show,ids,groups,more,failed,loading}=usePlan(props,3,rows);
 const on=show!=='off'&&!!ids.length&&!(loading&&!groups.length);
 useEffect(()=>{
  const el=ref.current,root=el?.closest('.tc');if(!root)return;
  const run=()=>{
   root.style.setProperty('--agenda',el.offsetHeight+'px');
   // In the evening the menu stands below the clock, by day the card grows upwards.
   const nav=root.classList.contains('tc-night')&&root.querySelector('.tc-nav')?.getBoundingClientRect();
   setRows(nav?Math.max(1,Math.floor((nav.top-el.getBoundingClientRect().top-18)/21)):99);
  };run();
  const o=new ResizeObserver(run);o.observe(el);o.observe(root);
  return ()=>{o.disconnect();root.style.removeProperty('--agenda')};
 },[on,view]);
 if(!on)return null;
 return <span className="tk-agenda" ref={ref}>
  {groups.map(g=><React.Fragment key={+g.day}>{days(now,g.day)>0&&<em>{dayName(client,g.day,now)}</em>}
   {g.events.map((e,i)=><span key={e.id+i+ +e.start}>{!e.allDay&&e.start>=g.day&&<b>{clock(client,e.start)}</b>}<span>{e.title||l.untitled}</span></span>)}</React.Fragment>)}
  {!groups.length&&<em>{failed.length?l.failed:l.none[show]}</em>}
  {more>0&&<em>{l.more(more)}</em>}</span>;
}
/** The same as one chip, for screens without the large clock. */
export function AgendaChip({open,...props}){
 const {client,now}=props,l=text(client),{groups,more}=usePlan(props,1),g=groups[0];
 if(!g)return null;
 const e=g.events[0],title=dayName(client,g.day,now)+(e.allDay||e.start<g.day?'':' '+clock(client,e.start));
 return <button className="fx-schip val tk-next" onClick={open} title={l.title}>
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6H20V20H4Z M4 10H20 M8 3V7 M16 3V7"/></svg>
  <span>{title}</span><b>{(e.title||l.untitled)+(more?' +'+more:'')}</b></button>;
}
/** Administrators choose here what stands below the date. */
export function Under({client,settings,display,save}){
 const l=text(client),show=period(settings),ids=chosen(calendars(client,display),settings),on=under(ids,settings);
 const set=patch=>{const {next,...rest}=settings.calendar||{};save({calendar:{...rest,show,...patch}})};
 return <fieldset className="tk-under"><legend>{l.title}</legend>
  <div className="tk-seg">{periods.map(k=><button key={k} aria-pressed={show===k} onClick={()=>set({show:k})}>{l.periods[k]}</button>)}</div>
  {show!=='off'&&ids.length>1&&<><p>{l.from}</p>{ids.map(id=><label key={id}><input type="checkbox" checked={on.includes(id)} onChange={e=>set({under:e.target.checked?[...on,id]:on.filter(x=>x!==id)})}/>{client.name(id)}</label>)}</>}
  {show!=='off'&&<small>{l.hint}</small>}</fieldset>;
}
export const levelTitle=(client,value)=>value?text(client).levels[value]?.[0]:text(client).level;
/** Open to everybody: the choice is stored on this device and changes nothing for others. */
export function Level({client,perf}){
 const l=text(client),ref=useRef(null),[now,set]=useState('');
 useEffect(()=>{
  const run=()=>set(ref.current?.closest('.np-app')?.querySelector('.np-view3d')?.__scene?.quality||'');
  run();const t=setInterval(run,1000);return ()=>clearInterval(t);
 },[perf.value]);
 return <section className="tk tk-level" ref={ref}>{Object.entries(l.levels).map(([k,[name,hint]])=><button key={k} className="tc-choice" data-level={k} aria-pressed={perf.value===k} onClick={()=>perf.set(k)}>
  <span>{name}{k==='auto'&&perf.value==='auto'&&l.levels[now]?` · ${l.now} ${l.levels[now][0]}`:''}<small>{hint}</small></span><b>{perf.value===k?'✓':''}</b></button>)}
  <p>{l.device}</p></section>;
}
