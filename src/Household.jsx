// Bins, mailboxes, washing machine and dryer: labels in the house, list and form in the editor.
import React,{useEffect,useId,useReducer,useRef,useState} from 'react';
import {calendars,days} from './calendar.js';
import {calendar,calls,clusters,dates,item,memory,missing,raw,relatives,running,sort,typesOf,watch} from './household.js';
export {running,sort};
const words={
 de:{title:'Haushalt',machine:'Waschen & Trocknen',bin:'Müll',mail:'Post',today:'Heute',tomorrow:'Morgen',inDays:n=>`in ${n} Tagen`,then:'danach',
  names:{washer:'Waschmaschine',dryer:'Trockner',dishwasher:'Spülmaschine',washer_dryer_tower:'Waschturm',mail:'Briefkasten',parcel_box:'Paketbox',bin:'Mülltonne'},
  phase:{off:'Aus',running:'Läuft',paused:'Pause',waiting:'Startet später',done:'Fertig',problem:'Störung'},left:t=>`noch ${t}`,ready:t=>`fertig gegen ${t} Uhr`,since:t=>`seit ${t} Uhr`,
  here:'Post ist da',empty:'Leer',came:t=>`Post kam ${t} Uhr`,emptied:t=>`Geleert ${t} Uhr`,yesterday:'gestern',todayAt:'heute',
  unknown:'Nicht erreichbar',noDate:'Kein Termin',unlinked:'Noch nicht verknüpft',none:'Stelle im Editor Mülltonnen, einen Briefkasten, eine Waschmaschine oder einen Trockner auf und verknüpfe sie mit einer Entität.',
  binEntity:'Abholtermin',binHint:'Sensor oder Kalender mit dem Termin, zum Beispiel aus Waste Collection Schedule.',type:'Abfallart',any:'Nächster Termin, egal welche Art',next:'Nächste Abholung',noRead:'In dieser Entität steht zurzeit kein Termin.',noType:'Für diese Abfallart ist kein Termin bekannt.',reading:'Termine werden gelesen …',
  show:'Im Haus anzeigen',always:'Immer',before:n=>n===0?'Nur am Abholtag':n===1?'Ab dem Vortag':`Ab ${n} Tagen vorher`,label:'Name',body:'Farbe',lid:'Farbe des Deckels',sameLid:'wie Tonne',standard:'Standard',own:'Eigene Farbe',
  arrived:'Post gekommen',gone:'Post geleert',mailHint:'Zum Beispiel ein Kontakt an der Klappe und einer an der Tür. Auch Taster, Zähler und Zeitstempel sind möglich. Es zählt, was zuletzt geschah.',oneHint:'Ohne zweite Entität gilt: eingeschaltet bedeutet, dass Post da ist.',now:'Zurzeit',
  state:'Zustand',stateHint:'Zustand der Maschine, zum Beispiel aus WashData, Home Connect, Miele oder SmartThings. Auch eine Leistungsmessung in Watt oder „läuft“ als An/Aus ist möglich.',time:'Restzeit (optional)',program:'Programm (optional)',power:'Leistung der Steckdose (optional)',limit:'Läuft ab (Watt)',hours:'„Fertig“ anzeigen für (Stunden)',found:'Restzeit und Programm dieses Geräts wurden mit verknüpft.',
  colors:['Grau','Schwarz','Blau','Gelb','Braun','Grün','Rot','Orange','Weiß']},
 en:{title:'Household',machine:'Laundry',bin:'Waste',mail:'Mail',today:'Today',tomorrow:'Tomorrow',inDays:n=>`in ${n} days`,then:'then',
  names:{washer:'Washing machine',dryer:'Dryer',dishwasher:'Dishwasher',washer_dryer_tower:'Laundry tower',mail:'Mailbox',parcel_box:'Parcel box',bin:'Bin'},
  phase:{off:'Off',running:'Running',paused:'Paused',waiting:'Starts later',done:'Finished',problem:'Problem'},left:t=>`${t} left`,ready:t=>`finished around ${t}`,since:t=>`since ${t}`,
  here:'You have mail',empty:'Empty',came:t=>`Mail came ${t}`,emptied:t=>`Emptied ${t}`,yesterday:'yesterday',todayAt:'today',
  unknown:'Not available',noDate:'No date',unlinked:'Not linked yet',none:'Place bins, a mailbox, a washing machine or a dryer in the editor and link them to an entity.',
  binEntity:'Collection date',binHint:'Sensor or calendar with the date, for example from Waste Collection Schedule.',type:'Type of waste',any:'Next date, whatever the type',next:'Next collection',noRead:'There is currently no date in this entity.',noType:'No date is known for this type.',reading:'Reading dates …',
  show:'Show in the house',always:'Always',before:n=>n===0?'On the day only':n===1?'From the day before':`From ${n} days before`,label:'Name',body:'Colour',lid:'Colour of the lid',sameLid:'like the bin',standard:'Default',own:'Own colour',
  arrived:'Mail arrived',gone:'Mail collected',mailHint:'For example a contact at the flap and one at the door. Buttons, counters and timestamps work as well. The latest event counts.',oneHint:'Without a second entity, on means that there is mail.',now:'Currently',
  state:'State',stateHint:'State of the machine, for example from WashData, Home Connect, Miele or SmartThings. A power meter in watts or a running contact works as well.',time:'Remaining time (optional)',program:'Programme (optional)',power:'Power of the plug (optional)',limit:'Running from (watts)',hours:'Show “finished” for (hours)',found:'Remaining time and programme of this device were linked as well.',
  colors:['Grey','Black','Blue','Yellow','Brown','Green','Red','Orange','White']}
};
const palette=['#7b8288','#2b2e31','#2563a8','#f2c318','#6f4a2b','#3d7f45','#b3332b','#e07b26','#eceeee'];
const paint0={yellow_sacks:'#f2cf3a',food_caddy:'#7a5230',paper_bundle:'#c8b48f',glass_basket:'#5f7f8c',mailbox_wall:'#e9ebec',mailbox_flag:'#3e6b8a',mailbox_group:'#5b636a',parcel_box:'#4b5157',mailbox:'#3f474e'};
/** Colour of an object without an own one. */
const tint=f=>f.color||paint0[f.kind]||'#4b5157';
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
const locale=c=>c.language||'de-DE';
export const title=c=>text(c).title;
export const has=plan=>(plan?.furniture||[]).some(f=>sort(f.kind)&&(f.entity||f.emptiedEntity));
const clock=(c,t)=>new Date(t).toLocaleTimeString(locale(c),{hour:'2-digit',minute:'2-digit'});
const moment=(c,t)=>{const l=text(c),n=days(new Date(t),new Date());return (n===0?l.todayAt:n===1?l.yesterday:new Date(t).toLocaleDateString(locale(c),{weekday:'short',day:'numeric',month:'short'}))+' '+clock(c,t)};
const span=m=>{m=Math.max(1,Math.round(m));return m>=60?`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`:`${m} min`};
const when=(l,n)=>n===0?l.today:n===1?l.tomorrow:l.inDays(n);
/** Name, value, second line and tone of one object. */
export function line(client,i,now=Date.now()){
 const l=text(client),{f}=i;
 if(i.sort==='bin'){
  const n=i.list[0],name=f.label||f.wasteType||n?.types.join(', ')||(f.entity?client.name(f.entity):l.names.bin);
  const day=d=>d.toLocaleDateString(locale(client),{weekday:'short',day:'numeric',month:'long'}),next=i.list.find(e=>+e.date>+n.date);
  return {name,value:!i.linked?l.unlinked:n?when(l,i.days):i.gone?l.unknown:l.noDate,sub:n?day(n.date)+(next?` · ${l.then} ${day(next.date)}`:''):'',color:f.lidColor||tint(f),tone:i.days===0?'now':i.days===1?'soon':''};
 }
 if(i.sort==='mail'){
  const name=f.label||l.names[f.kind]||l.names.mail;
  return {name,value:!i.linked?l.unlinked:i.here?l.here:i.here===false?l.empty:l.unknown,sub:i.here?(i.since?l.came(moment(client,i.since)):''):i.gone?l.emptied(moment(client,i.gone)):i.since?l.came(moment(client,i.since)):'',color:tint(f),tone:i.here?'now':''};
 }
 const p=i.phase,left=i.left?span(i.left):'';
 return {name:f.label||l.names[f.kind],value:!i.linked?l.unlinked:p?l.phase[p]+(left&&p!=='done'?` · ${l.left(left)}`:''):i.text||l.unknown,
  sub:[i.program,left&&p==='running'?l.ready(clock(client,now+i.left*6e4)):p==='done'&&i.since?l.since(moment(client,i.since)):''].filter(Boolean).join(' · '),
  color:light[p]||'#8b949c',tone:p==='done'?'done':p==='problem'?'now':''};
}
const light={running:'#2f9fd8',paused:'#e0a021',waiting:'#e0a021',done:'#2fa85c',problem:'#d2453a'};
/** What stands in the house. Quiet things stay quiet. */
const shown=i=>i.f.marker==='never'?false:i.sort==='bin'?i.days!=null&&(i.f.showDays==null||i.days<=i.f.showDays):i.sort==='mail'?!!i.here:!!(i.phase&&i.phase!=='off'||i.text||i.f.marker==='always'&&i.linked);

/** Labels, letters, flags and lights of the 3D view. Runs after every change of a state. */
export function paint(scene,T){
 const client=scene.client;if(!client?.states||!scene.dyn)return;
 let h=scene._household;
 if(!h||h.dyn!==scene.dyn){h=scene._household={dyn:scene.dyn,labels:new Map(),list:scene.dyn.filter(r=>r.kind==='furniture'&&sort(r.f.kind))}}
 clearTimeout(scene._householdTimer);
 if(!h.list.length)return;
 const again=h.again=h.again||(()=>{if(scene.container?.isConnected&&scene._household===h)paint(scene,T)});
 watch(client,h.list.map(r=>r.f),again);
 const off=(scene.settings.modules||{}).household===false,now=new Date(),glow=scene.style?.glow||1,seen=new Set();
 const items=h.list.map(r=>({...item(client,r.f,now),r}));
 for(const i of items){
  const {parts,f}=i.r;
  if(parts.mail)parts.mail.visible=!!i.here;
  if(parts.flagUp)parts.flagUp.rotation.x=i.here?0:-Math.PI/2;
  if(i.sort==='machine'){
   // The drum is round: turning it is invisible, but would keep a wall tablet drawing for hours.
   i.r.spinning=false;
   if(parts.glow){const m=parts.glow.material,c=light[i.phase];if(c)m.emissive.set(c);m.emissiveIntensity=c?(i.phase==='running'?1.4:1.8)*glow:0}
  }
 }
 const groups=off?[]:clusters(items.filter(i=>shown(i)&&i.r.group.visible));
 for(const g of groups){
  const floor=scene.floorGroups.get(g[0].r.plan.id+':'+g[0].f.floorId);if(!floor)continue;
  const key=g.map(i=>i.r.plan.id+i.f.id).join('|');seen.add(key);
  let label=h.labels.get(key);
  if(!label){
   const mid=k=>g.reduce((s,i)=>s+i.f[k],0)/g.length,top=Math.max(...g.map(i=>(i.f.elev||0)+(i.f.h||1)));
   label=scene._label('hh-label',new T.Vector3(mid('x'),top+.32,mid('y')),floor);h.labels.set(key,label);
   label.el.addEventListener('pointerdown',e=>e.stopPropagation());
   label.el.addEventListener('click',e=>{e.stopPropagation();label.el.dispatchEvent(new CustomEvent('captain-household',{bubbles:true}))});
  }
  label.hidden=false;
  const rows=g.sort((a,b)=>a.sort==='bin'?a.days-b.days:0).map(i=>({...line(client,i,+now),call:calls(i)})),text=JSON.stringify(rows);
  if(label.text!==text){
   label.text=text;label.el.replaceChildren(...rows.map(r=>{
    const p=document.createElement('span'),dot=document.createElement('i'),name=document.createElement('span'),value=document.createElement('b');
    dot.style.background=r.color;name.textContent=r.name;value.textContent=r.value;p.className=r.call?'call '+r.tone:'';p.append(dot,name,value);return p;
   }));
  }
 }
 for(const [key,label] of h.labels)if(!seen.has(key))label.hidden=true;
 scene.dirty=true;
 scene._householdTimer=setTimeout(again,60000);
}
/** Moves the labels away from room names, from each other and from the edge. Runs after every drawing. */
export function place(scene){
 const all=scene._household&&[...scene._household.labels.values()].filter(l=>!l.hidden&&l.el.style.display!=='none');
 if(!all?.length)return;
 const box=l=>l.el.getBoundingClientRect(),frame=scene.container.getBoundingClientRect();
 const taken=scene.labels.filter(l=>l.el.classList.contains('np-room-label')&&l.el.style.display!=='none').map(box).filter(b=>b.width);
 const storeys=scene.container.getRootNode().querySelector?.('.tf')?.getBoundingClientRect();if(storeys?.width)taken.push(storeys);
 const now=all.map(l=>{const b=box(l),[x,y]=l.shift||[0,0];return {l,x:b.x-x,y:b.y-y,w:b.width,h:b.height}}).filter(b=>b.w);
 for(const b of now){
  const up=b.h/2,side=b.w/2,best={cost:Infinity};
  // first above the object, then around it
  for(const [i,[x,y]] of [[0,-up],[0,-up-22],[side*.8,-up],[-side*.8,-up],[0,up+16],[side*.8,up+16],[-side*.8,up+16],[side+18,0],[-side-18,0],[0,-up-48],[0,up+46],[side*.8,-up-40],[-side*.8,-up-40]].entries()){
   const r={x:b.x+x,y:b.y+y,right:b.x+x+b.w,bottom:b.y+y+b.h};
   let hit=0;for(const t of taken)hit+=Math.max(0,Math.min(r.right,t.right)-Math.max(r.x,t.x)+4)*Math.max(0,Math.min(r.bottom,t.bottom)-Math.max(r.y,t.y)+2);
   const out=Math.max(0,frame.x-r.x)+Math.max(0,r.right-frame.right)+Math.max(0,frame.y-r.y)+Math.max(0,r.bottom-frame.bottom);
   const cost=hit*10+out*(out<b.w?200:0)+i*20-(b.l.at===i?30:0);
   if(cost<best.cost)Object.assign(best,{cost,i,x,y,r});
  }
  b.l.at=best.i;b.l.shift=[best.x,best.y];b.l.el.style.translate=best.x+'px '+best.y+'px';taken.push(best.r);
 }
}
/** Listens for a tap on a label and opens the list. */
export function Open({open}){
 const ref=useRef(null),go=useRef(open);go.current=open;
 useEffect(()=>{const app=ref.current?.closest('.np-app');if(!app)return;const f=()=>go.current();app.addEventListener('captain-household',f);return ()=>app.removeEventListener('captain-household',f)},[]);
 return <i ref={ref} hidden/>;
}
function useItems(client,furniture){
 const [,again]=useReducer(n=>n+1,0);
 useEffect(()=>{watch(client,furniture,again)});
 useEffect(()=>{const t=setInterval(again,30000),stop=client.on?.(again);return ()=>{clearInterval(t);if(typeof stop==='function')stop()}},[client]);
 return furniture.map(f=>item(client,f));
}
/** Everything in one list, for the menu and for the older household panel. */
export function List({client,plans}){
 const l=text(client),admin=!client.hass||client.hass.user?.is_admin===true;
 const items=useItems(client,plans.flatMap(p=>p.furniture||[]).filter(f=>sort(f.kind))).filter(i=>i.linked||admin&&i.sort!=='machine');
 if(!items.some(i=>i.linked))return <p className="hh-none">{l.none}</p>;
 const rank=i=>i.sort==='bin'?i.days??999:0;
 return <div className="hh-list">{['machine','bin','mail'].map(k=>{
  const rows=items.filter(i=>i.sort===k).sort((a,b)=>rank(a)-rank(b));
  return !!rows.length&&<section key={k}><h3>{l[k]}</h3>{rows.map(i=>{const r=line(client,i);return <div key={i.f.id} className={'hh-row '+(calls(i)?r.tone:'')} data-item={i.f.id}><i style={{background:r.color}}/><span>{r.name}{r.sub&&<small>{r.sub}</small>}</span><b>{r.value}</b></div>})}</section>;
 })}</div>;
}
export const Sheet=({client,plan})=><section className="tk"><List client={client} plans={[plan]}/></section>;

// ---- Editor ------------------------------------------------------------------------------------
function Pick({client,label,ids,value,onChange,hint}){
 const c=raw(client),list=useId(),s=value&&c.states[value];
 return <label className="hh-pick">{label}<input list={list} value={value||''} placeholder="sensor.…" className={value&&!s?'bad':''} onChange={e=>onChange(e.target.value.trim()||undefined)}/>
  <datalist id={list}>{ids.map(id=><option key={id} value={id}>{c.name(id)}</option>)}</datalist>
  {s?<small className="np-ok">{c.name(value)}</small>:hint&&<small>{hint}</small>}</label>;
}
function Colour({client,label,value,fallback,none,onChange}){
 const l=text(client);
 return <div className="hh-colour" role="group" aria-label={label}><span>{label}</span><div>{palette.map((c,i)=><button key={c} type="button" title={l.colors[i]} aria-label={l.colors[i]} aria-pressed={value===c} style={{background:c}} onClick={()=>onChange(c)}/>)}
  <input type="color" title={l.own} aria-label={label+': '+l.own} value={value||fallback} onChange={e=>onChange(e.target.value)}/><button type="button" className="hh-reset" aria-pressed={!value} onClick={()=>onChange(undefined)}>{none}</button></div></div>;
}
const first=re=>(a,b)=>re.test(b)-re.test(a)||a.localeCompare(b);
export function Form({client,o:f,patch}){
 const l=text(client),c=raw(client),k=sort(f.kind),[note,setNote]=useState(false),[i]=useItems(client,[f]),now=new Date();
 const ids=(domains,ok=()=>true)=>Object.keys(c.states).filter(id=>domains.includes(id.split('.')[0])&&ok(c.states[id]));
 const name=<label>{l.label}<input value={f.label||''} placeholder={line(client,{...i,f:{...f,label:''}}).name} onChange={e=>patch({label:e.target.value||undefined})}/></label>;
 const status=t=><p className="hh-now" role="status">{t}</p>,r=line(client,i),say=r.value+(r.sub?` (${r.sub})`:'');
 if(k==='bin'){
  const cal=f.entity?.startsWith('calendar.')&&calendar(client,f.entity,()=>{}),s=c.states[f.entity];
  const types=f.entity?typesOf(cal?cal.map(e=>({types:e.title?e.title.split(/,\s+/):[]})):s?dates(s,now):[]):[];
  return <div className="hh-form">
   <Pick client={client} label={l.binEntity} hint={l.binHint} ids={[...calendars(c),...ids(['sensor'],s=>s.attributes?.daysTo!=null||dates(s,now).some(e=>days(now,e.date)>=-1&&days(now,e.date)<400)&&!s.attributes?.unit_of_measurement&&s.attributes?.device_class!=='timestamp')].sort(first(/m(ü|ue)ll|abfall|waste|tonne|sack|papier|garbage|trash|recycl|bin/i))} value={f.entity} onChange={entity=>patch({entity:entity||'',wasteType:undefined})}/>
   {(types.length>0||f.wasteType)&&<label>{l.type}<select value={f.wasteType||''} onChange={e=>patch({wasteType:e.target.value||undefined})}><option value="">{l.any}</option>{[...new Set([...types,...f.wasteType?[f.wasteType]:[]])].map(t=><option key={t}>{t}</option>)}</select></label>}
   {f.entity&&status(i.list[0]?`${l.next}: ${say}`:f.entity.startsWith('calendar.')&&!memory(client).events[f.entity]&&!missing(s)?l.reading:f.wasteType?l.noType:l.noRead)}
   {name}
   <Colour client={client} label={l.body} value={f.color} fallback={tint(f)} none={l.standard} onChange={color=>patch({color})}/>
   {['bin','bin_narrow','waste_container','food_caddy'].includes(f.kind)&&<Colour client={client} label={l.lid} value={f.lidColor} fallback={tint(f)} none={l.sameLid} onChange={lidColor=>patch({lidColor})}/>}
   <label>{l.show}<select value={f.showDays??''} onChange={e=>patch({showDays:e.target.value===''?undefined:+e.target.value})}><option value="">{l.always}</option>{[...new Set([0,1,2,3,7,...f.showDays!=null?[f.showDays]:[]])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{l.before(n)}</option>)}</select></label>
  </div>;
 }
 if(k==='mail'){
  const any=ids(['binary_sensor','event','input_boolean','input_button','button','input_datetime','counter','input_number','switch','sensor'],s=>!s.entity_id.startsWith('sensor.')||!isNaN(Date.parse(s.state))||!s.attributes?.unit_of_measurement).sort(first(/brief|post|mail|letter|paket|parcel/i));
  return <div className="hh-form">
   <Pick client={client} label={l.arrived} ids={any} value={f.entity} onChange={entity=>patch({entity:entity||''})}/>
   <Pick client={client} label={l.gone} ids={any} value={f.emptiedEntity} onChange={emptiedEntity=>patch({emptiedEntity})}/>
   <p className="np-hint">{f.entity&&!f.emptiedEntity?l.oneHint:l.mailHint}</p>
   {i.linked&&status(`${l.now}: ${say}`)}
   {name}
   <Colour client={client} label={l.body} value={f.color} fallback={tint(f)} none={l.standard} onChange={color=>patch({color})}/>
  </div>;
 }
 const s=c.states[f.entity],plug=/^(switch|input_boolean|light|fan)\./.test(f.entity||''),source=plug?c.states[f.powerEntity]:s,number=source&&/^-?\d+([.,]\d+)?$/.test(source.state),simple=number||source?.entity_id.startsWith('binary_sensor.');
 const sensors=ids(['sensor']).sort(first(/wasch|wash|trockn|dry|sp(ü|ue)l|dish/i));
 return <div className="hh-form">
  <Pick client={client} label={l.state} hint={l.stateHint} ids={[...sensors,...ids(['binary_sensor','switch'])].sort(first(/(wasch|wash|trockn|dry|sp(ü|ue)l|dish).*(zustand|state|status)/i))} value={f.entity} onChange={entity=>{
   const near=entity&&c.states[entity]&&!/^(switch|light)\./.test(entity)?relatives(client,entity):{},add=near.timeEntity||near.programEntity;
   patch({entity:entity||'',...entity!==f.entity&&{timeEntity:near.timeEntity,programEntity:near.programEntity}});setNote(!!add)}}/>
  {note&&<p className="np-hint">{l.found}</p>}
  {f.entity&&status(`${l.now}: ${say}`)}
  {plug&&<Pick client={client} label={l.power} ids={sensors.filter(id=>c.states[id].attributes?.device_class==='power')} value={f.powerEntity} onChange={powerEntity=>patch({powerEntity})}/>}
  {number&&<label>{l.limit}<input type="number" min="0" step="1" value={f.threshold??5} onChange={e=>patch({threshold:e.target.value===''?undefined:+e.target.value})}/></label>}
  {simple&&<label>{l.hours}<input type="number" min="0" step=".5" value={f.doneHours??2} onChange={e=>patch({doneHours:e.target.value===''?undefined:+e.target.value})}/></label>}
  <Pick client={client} label={l.time} ids={sensors.filter(id=>['duration','timestamp'].includes(c.states[id].attributes?.device_class))} value={f.timeEntity} onChange={timeEntity=>patch({timeEntity})}/>
  <Pick client={client} label={l.program} ids={sensors} value={f.programEntity} onChange={programEntity=>patch({programEntity})}/>
  {name}
 </div>;
}
