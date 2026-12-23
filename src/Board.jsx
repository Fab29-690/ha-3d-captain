import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {HouseChip} from './House.jsx';
import {AgendaChip,Under} from './Agenda.jsx';
import {useEvents} from './events.js';
import {addDays,calendars,chosen,days,firstDay,grid,load,onDay,sameDay,startOf,upcoming} from './calendar.js';
const words={
 de:{more:n=>`${n} weitere Statuschips zeigen`,less:'Weniger',today:'Heute',tomorrow:'Morgen',allDay:'Ganztägig',none:'Keine Termine',prev:'Voriger Monat',forward:'Nächster Monat',pick:'Kalender auswählen',empty:'Home Assistant hat noch keinen Kalender. Lege ihn unter Einstellungen → Geräte & Dienste an.',off:'Kein Kalender ausgewählt.',failed:'Nicht erreichbar',retry:'Erneut versuchen',loading:'Termine werden geladen …',untitled:'Ohne Titel',shared:'Gilt für alle Anzeigen dieses 3D-Captain-Projekts.',until:'bis',calendar:'Kalender öffnen',
  action:'Aktion',actions:{toggle:'Umschalten',run:'Szene oder Skript starten',service:'Dienst aufrufen',navigate:'Seite öffnen',url:'Adresse öffnen'},service:'Dienst',data:'Daten (JSON)',address:'Adresse',badData:'Das ist kein gültiges JSON.',place:'Platz',places:{top:'Oben am Bildschirm',clock:'Bei der Uhr',favorites:'Unter Favoriten'},open:'Öffnen',stop:'Anhalten',close:'Schließen',gone:'Nicht verfügbar',start:'Starten',confirm:'Noch einmal tippen',noFavoritesUser:'Noch keine Favoriten. Ein Administrator kann sie einrichten.',noFavorites:'Noch keine Favoriten. Füge über „Bearbeiten“ Geräte oder Buttons hinzu.',entity:'Gerät',button:'Button',inMenu:'Favoriten in der Menüleiste zeigen',favHint:'Ein Button kann schalten, eine Szene starten, einen Dienst aufrufen oder eine Seite öffnen.',edit:'Bearbeiten',done:'Fertig',intro:'Deine Status-Chips stehen oben am Bildschirm. Jeden Chip kannst du auch zur Uhr oder zu den Favoriten legen.',kinds:{control:'Steuern',value:'Anzeigen',warn:'Meldung'},about:{control:'Tippen schaltet das Gerät.',value:'Zeigt den aktuellen Wert.',warn:'Erscheint nur, wenn die Bedingung zutrifft.'},search:'Gerät oder Sensor suchen',change:'Ändern',name:'Name',auto:'Automatisch',icon:'Symbol',when:'Bedingung',ops:{'=':'ist','!=':'ist nicht','>':'größer als','<':'kleiner als'},val:'Wert',on:'an',level:'Stufe',levels:{info:'Hinweis',warn:'Warnung',alarm:'Alarm'},ok:'Auch zeigen, wenn alles in Ordnung ist',up:'Nach oben',down:'Nach unten',remove:'Entfernen',new:'Neu',missing:'Diese Entität ist nicht verfügbar oder ausgeblendet.',nothing:'Nichts gefunden.'},
 en:{more:n=>`Show ${n} more status chips`,less:'Less',today:'Today',tomorrow:'Tomorrow',allDay:'All day',none:'No events',prev:'Previous month',forward:'Next month',pick:'Choose calendars',empty:'Home Assistant has no calendar yet. Add one under Settings → Devices & services.',off:'No calendar selected.',failed:'Not available',retry:'Try again',loading:'Loading events …',untitled:'Untitled',shared:'Applies to all screens of this 3D Captain project.',until:'until',calendar:'Open calendar',
  action:'Action',actions:{toggle:'Switch',run:'Start scene or script',service:'Call a service',navigate:'Open a page',url:'Open an address'},service:'Service',data:'Data (JSON)',address:'Address',badData:'This is not valid JSON.',place:'Position',places:{top:'Top of the screen',clock:'Next to the clock',favorites:'In favourites'},open:'Open',stop:'Stop',close:'Close',gone:'Not available',start:'Start',confirm:'Tap again',noFavoritesUser:'No favourites yet. An administrator can set them up.',noFavorites:'No favourites yet. Use “Edit” to add devices or buttons.',entity:'Device',button:'Button',inMenu:'Show favourites in the menu bar',favHint:'A button can switch, start a scene, call a service or open a page.',edit:'Edit',done:'Done',intro:'Your status chips sit at the top of the screen. You can also place each chip next to the clock or in the favourites.',kinds:{control:'Control',value:'Show',warn:'Alert'},about:{control:'A tap switches the device.',value:'Shows the current value.',warn:'Appears only while the condition is met.'},search:'Search device or sensor',change:'Change',name:'Name',auto:'Automatic',icon:'Icon',when:'Condition',ops:{'=':'is','!=':'is not','>':'greater than','<':'less than'},val:'Value',on:'on',level:'Level',levels:{info:'Info',warn:'Warning',alarm:'Alarm'},ok:'Also show while everything is fine',up:'Move up',down:'Move down',remove:'Remove',new:'New',missing:'This entity is unavailable or hidden.',nothing:'Nothing found.'}
};
/** Only Home Assistant administrators change plans and settings. The integration refuses everyone else as well. */
export const mayEdit=c=>!c.hass||c.hass.user?.is_admin===true;
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
const locale=c=>c.language||'de-DE';
const colors=['#4d8dff','#e8833a','#3fae6b','#c75fc9','#d9a514','#e0566b','#26a9b5','#8b78e6'];
const color=(all,id)=>colors[all.indexOf(id)%colors.length];
const clock=(c,d)=>d.toLocaleTimeString(locale(c),{hour:'2-digit',minute:'2-digit'});
const at=(settings,place)=>(settings.statusChips||[]).filter(c=>c.entity&&(c.place||'top')===place);
/** Without a free column beside the 3D view, the tiles of the clock join the row at the top. */
function useInline(view){
 const ref=useRef(null),[inline,set]=useState(null),[noClock,hide]=useState(false);
 useEffect(()=>{
  const el=ref.current.closest('.tc'),run=()=>{const w=el.clientWidth,h=el.clientHeight,i=view==='plan'||w<=780||h<=500||view==='day'&&w<=1120;set(i||view==='night'&&h<=860);hide(i||h<=(view==='night'?640:550))};
  run();
  const o=new ResizeObserver(run);o.observe(el);
  return ()=>o.disconnect();
 },[view]);
 return [ref,inline,noClock];
}
const Tiles=({client,settings,Chips})=><Chips client={client} settings={{...settings,statusChips:at(settings,'clock')}}/>;
/** Between the clock and the menu. */
export function Board(props){
 const [ref,inline]=useInline(props.view);
 return <div className="tc-board" ref={ref}>{inline===false&&<Tiles {...props}/>}</div>;
}
/** No chip is cut off: they wrap into two rows on a phone and one row in the header. What does not fit waits behind "+3". */
function useFit(ref,more,open,l){
 const last=useRef('');
 const fit=()=>{
  const strip=ref.current,button=more.current;if(!strip?.clientWidth)return;
  const chips=[...strip.querySelectorAll('.fx-schip')].filter(e=>e!==button),below=getComputedStyle(strip).position==='absolute';
  const key=[strip.clientWidth,below,open,chips.map(e=>e.innerText+e.className).join()].join('|'),off=()=>strip.querySelectorAll('[data-off]').length;
  if(last.current===key+off())return;
  for(const e of chips)e.removeAttribute('data-off');
  button.hidden=true;strip.removeAttribute('data-full');
  const rows=()=>[...new Set([...chips.filter(e=>!e.hasAttribute('data-off')),...button.hidden?[]:[button]].map(e=>e.offsetTop))].length,max=below?2:1;
  if(rows()>max){
   // Alerts come first, so they are never the ones that wait.
   strip.setAttribute('data-full','');button.hidden=false;
   const queue=[...chips].sort((a,b)=>a.offsetTop-b.offsetTop||a.offsetLeft-b.offsetLeft);let n=0;
   const label=()=>{button.textContent=open?l.less:'+'+n;button.setAttribute('aria-label',open?l.less:l.more(n))};label();
   while(!open&&rows()>max&&queue.length>1){queue.pop().setAttribute('data-off','');n++;label()}
  }
  // The picture starts below the rows. Opened chips lie over it instead of moving it.
  if(!open)strip.closest('.tc').style.setProperty('--strip',(below&&chips.length?strip.offsetHeight:0)+'px');
  last.current=key+off();
 };
 useLayoutEffect(fit);
 useEffect(()=>{const o=new ResizeObserver(fit);o.observe(ref.current);o.observe(ref.current.firstChild);return ()=>o.disconnect()},[open]);
}
/** Status chips at the top of the screen. */
export function Strip(props){
 const [ref,inline,noClock]=useInline(props.view),{client,settings,Chips}=props,more=useRef(null),[open,setOpen]=useState(false);
 useFit(ref,more,open,text(client));
 return <div className={'tk-strip'+(props.busy?' busy':'')+(open?' open':'')} ref={ref}><div><HouseChip client={client} open={props.house}/>{noClock&&<AgendaChip client={client} settings={settings} display={props.display} now={props.now} open={props.calendar}/>}{inline&&<Tiles {...props}/>}<Chips client={client} settings={{...settings,statusChips:at(settings,'top')}}/><button ref={more} type="button" className="fx-schip tk-more" aria-expanded={open} onClick={()=>setOpen(!open)}/></div></div>;
}
function Event({client,e,day,all}){
 const l=text(client);
 const starts=sameDay(e.start,day),ends=e.end<=addDays(day,1);
 const time=e.allDay||!starts&&!ends?l.allDay:starts?clock(client,e.start)+(ends&&e.end-e.start>1?' – '+clock(client,e.end):''):l.until+' '+clock(client,e.end);
 const head=<><i style={{background:color(all,e.id)}}/><span>{e.title||l.untitled}<small>{time} · {client.name(e.id)}</small></span></>;
 return e.text||e.place?<details className="tk-event"><summary>{head}</summary>{e.place&&<p>{e.place}</p>}{e.text&&<p>{e.text}</p>}</details>:<div className="tk-event">{head}</div>;
}
export function Calendar({client,settings,display,save,now}){
 const l=text(client),all=calendars(client,display),ids=chosen(all,settings);
 const [month,turn]=useState(()=>new Date(now.getFullYear(),now.getMonth(),1)),[day,select]=useState(()=>startOf(now));
 const cells=grid(month,firstDay(client));
 const {events,failed,loading,retry}=useEvents(client,ids,cells[0],addDays(cells[41],1));
 const go=n=>{
  const m=new Date(month.getFullYear(),month.getMonth()+n,1);
  turn(m);select(m.getFullYear()===now.getFullYear()&&m.getMonth()===now.getMonth()?startOf(now):m);
 };
 const set=patch=>save({calendar:{...settings.calendar,...patch}});
 const list=onDay(events,day);
 if(!all.length)return <p>{l.empty}</p>;
 return <section className="tk">
  <header><button aria-label={l.prev} onClick={()=>go(-1)}>‹</button>
   <strong aria-live="polite">{month.toLocaleDateString(locale(client),{month:'long',year:'numeric'})}</strong>
   <button onClick={()=>{turn(new Date(now.getFullYear(),now.getMonth(),1));select(startOf(now))}}>{l.today}</button>
   <button aria-label={l.forward} onClick={()=>go(1)}>›</button></header>
  <div className="tk-grid">
   {cells.slice(0,7).map(d=><small key={+d}>{d.toLocaleDateString(locale(client),{weekday:'short'})}</small>)}
   {cells.map(d=>{
    const marks=[...new Set(onDay(events,d).map(e=>e.id))];
    return <button key={+d} className={'tk-day'+(d.getMonth()!==month.getMonth()?' out':'')+(sameDay(d,now)?' now':'')} aria-pressed={sameDay(d,day)}
     aria-label={d.toLocaleDateString(locale(client),{day:'numeric',month:'long'})+(marks.length?' · '+onDay(events,d).length:'')} onClick={()=>select(d)}>
     {d.getDate()}<span>{marks.slice(0,4).map(id=><i key={id} style={{background:color(all,id)}}/>)}</span></button>;
   })}
  </div>
  <h3>{day.toLocaleDateString(locale(client),{weekday:'long',day:'numeric',month:'long'})}</h3>
  {list.map((e,i)=><Event key={e.id+i+ +e.start} client={client} e={e} day={day} all={all}/>)}
  {!list.length&&<p>{!ids.length?l.off:loading?l.loading:l.none}</p>}
  {!loading&&!!failed.length&&<p role="alert">{l.failed}: {failed.map(id=>client.name(id)).join(', ')} <button onClick={retry}>{l.retry}</button></p>}
  {save&&<details className="tk-pick" open={!ids.length||undefined}><summary>{l.pick} <b>{ids.length}/{all.length}</b></summary>
   {all.map(id=><label key={id}><input type="checkbox" checked={ids.includes(id)} onChange={ev=>set({entities:ev.target.checked?[...ids,id]:ids.filter(x=>x!==id)})}/><i style={{background:color(all,id)}}/>{client.name(id)}</label>)}
   <Under client={client} settings={settings} display={display} save={save}/>
   <small>{l.shared}</small>
  </details>}
 </section>;
}
const switchable=/^(light|switch|input_boolean|fan|cover|lock|scene|script|automation|media_player|vacuum|button|input_button)\./;
function Pick({client,kind,choose}){
 const [q,find]=useState(''),l=text(client),s=q.trim().toLowerCase();
 const hits=s?Object.keys(client.states).filter(id=>(kind!=='control'||switchable.test(id))&&(id+' '+client.name(id)).toLowerCase().includes(s))
  .sort((a,b)=>client.name(a).length-client.name(b).length).slice(0,8):[];
 return <div className="tk-search"><input type="search" aria-label={l.search} placeholder={l.search} value={q} onChange={e=>find(e.target.value)}/>
  {hits.map(id=><button key={id} onClick={()=>choose(id)}><span>{client.name(id)}<small>{id}</small></span></button>)}
  {s&&!hits.length&&<p>{l.nothing}</p>}</div>;
}
export function Widgets({client,settings,save}){
 const l=text(client),list=settings.statusChips||[];
 const [open,show]=useState(-1);
 const write=next=>save({statusChips:next});
 const patch=(i,p)=>write(list.map((c,j)=>j===i?{...c,...p}:c));
 const move=(i,d)=>{const n=[...list],[c]=n.splice(i,1);n.splice(i+d,0,c);write(n);show(i+d)};
 return <section className="tk">
  <p>{l.intro}</p>
  {list.map((c,i)=>{
   const kind=c.kind||'value';
   return <article key={i} className="tk-widget">
    <button aria-expanded={open===i} onClick={()=>show(open===i?-1:i)}><span>{c.icon&&!c.icon.startsWith('mdi:')?c.icon+' ':''}{c.name||(c.entity?client.name(c.entity):l.new)}<small>{l.kinds[kind]}</small></span><b aria-hidden="true">{open===i?'⌃':'⌄'}</b></button>
    {open===i&&<>
     <div className="tk-seg">{Object.entries(l.kinds).map(([k,n])=><button key={k} aria-pressed={kind===k} onClick={()=>patch(i,{kind:k})}>{n}</button>)}</div>
     <small>{l.about[kind]}</small>
     {c.entity?<div className="tk-entity"><span>{client.name(c.entity)}<small>{c.entity}</small></span><button onClick={()=>patch(i,{entity:''})}>{l.change}</button></div>:<Pick client={client} kind={kind} choose={entity=>patch(i,{entity})}/>}
     {c.entity&&!client.states[c.entity]&&<p role="alert">{l.missing}</p>}
     <div className="tk-pair"><label>{l.name}<input value={c.name||''} placeholder={l.auto} maxLength={40} onChange={e=>patch(i,{name:e.target.value})}/></label>
     <label>{l.icon}<input value={c.icon||''} placeholder={l.auto} maxLength={40} onChange={e=>patch(i,{icon:e.target.value})}/></label></div>
     <label>{l.place}<select value={c.place||'top'} onChange={e=>patch(i,{place:e.target.value})}>{Object.entries(l.places).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
     {kind==='warn'&&<><div className="tk-pair"><label>{l.when}<select value={c.op||'='} onChange={e=>patch(i,{op:e.target.value})}>{Object.entries(l.ops).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
      <label>{l.val}<input value={c.value||''} placeholder={l.on} onChange={e=>patch(i,{value:e.target.value})}/></label></div>
      <label>{l.level}<select value={c.level||'warn'} onChange={e=>patch(i,{level:e.target.value})}>{Object.entries(l.levels).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
      <label className="tk-tile"><input type="checkbox" checked={!!c.showOk} onChange={e=>patch(i,{showOk:e.target.checked})}/>{l.ok}</label></>}
     <div className="tk-seg"><button aria-label={l.up} disabled={!i} onClick={()=>move(i,-1)}>↑</button><button aria-label={l.down} disabled={i===list.length-1} onClick={()=>move(i,1)}>↓</button><button onClick={()=>{write(list.filter((_,j)=>j!==i));show(-1)}}>{l.remove}</button></div>
    </>}
   </article>;
  })}
  <div className="tk-seg">{Object.entries(l.kinds).map(([k,n])=><button key={k} onClick={()=>{write([...list,{kind:k,entity:''}]);show(list.length)}}>＋ {n}</button>)}</div>
  <small>{l.shared}</small>
 </section>;
}
const domain=id=>(id||'').split('.')[0];
const off=s=>!s||['unavailable','unknown'].includes(s.state);
const active=s=>!off(s)&&['on','open','opening','playing','unlocked','home','heat','cool','cleaning'].includes(s.state);
const symbols={light:'💡',switch:'🔌',input_boolean:'🔘',fan:'🌀',cover:'🪟',lock:'🔒',scene:'🎬',script:'▶️',automation:'⚙️',media_player:'🎵',vacuum:'🤖',climate:'🌡️',sensor:'📈',binary_sensor:'📍',camera:'📷',button:'⏺️',input_button:'⏺️',person:'👤',weather:'⛅'};
const Icon=({icon,id})=>icon?.startsWith('mdi:')?<ha-icon icon={icon}/>:icon||symbols[domain(id)]||'⭐';
const json=t=>{try{return !t||!!JSON.parse(t)}catch{return false}};
export const showFavorites=s=>s.favoritesMenu??!!((s.favorites||[]).length||(s.customButtons||[]).length||at(s,'favorites').length);
/** Unlocking, opening a lock and disarming always need a second tap. */
export const risky=(client,b)=>{
 if(b.action==='service')return /^(lock\.(unlock|open)|alarm_control_panel\.alarm_disarm)$/.test((b.service||'').trim());
 return !['url','navigate'].includes(b.action)&&domain(b.entity)==='lock'&&client.states[b.entity]?.state!=='unlocked';
};
/** Quick dial: one tap operates a favorite, everything else opens its details. */
export function Favorites({client,settings,save,Chips,press,value}){
 const l=text(client),[ask,confirm]=useState(''),[edit,setEdit]=useState(false),[add,setAdd]=useState('');
 const list=settings.favorites||[],buttons=settings.customButtons||[],chips=at(settings,'favorites');
 useEffect(()=>{if(!ask)return;const t=setTimeout(()=>confirm(''),3000);return ()=>clearTimeout(t)},[ask]);
 const run=(key,b)=>{if(risky(client,b)&&ask!==key)return confirm(key);confirm('');press(client,b)};
 const more=(e,id)=>e.currentTarget.dispatchEvent(new CustomEvent('hass-more-info',{bubbles:true,composed:true,detail:{entityId:id}}));
 const cover=(id,s)=>client.callService('cover',s,{},{entity_id:id}).catch(()=>{});
 const tile=(key,name,icon,id,note,on,click,disabled)=><button key={key} className={'tk-dial'+(on?' on':'')+(ask===key?' ask':'')} disabled={disabled} onClick={click}>
  <i aria-hidden="true"><Icon icon={icon} id={id}/></i><span>{ask===key?l.confirm:name}<small>{note}</small></span></button>;
 const shift=(key,arr,i,d)=>{const n=[...arr],[x]=n.splice(i,1);n.splice(i+d,0,x);save({[key]:n})};
 const row=(key,arr,i,name,extra)=><article key={key+i} className="tk-widget"><div className="tk-entity"><span>{name}</span>
   <button aria-label={l.up+': '+name} disabled={!i} onClick={()=>shift(key,arr,i,-1)}>↑</button><button aria-label={l.remove+': '+name} onClick={()=>save({[key]:arr.filter((_,j)=>j!==i)})}>✕</button></div>{extra}</article>;
 const patch=(i,p)=>save({customButtons:buttons.map((b,j)=>j===i?{...b,...p}:b)});
 const empty=!list.length&&!buttons.length&&!chips.length;
 return <section className="tk tk-fav">
  {!edit&&<>
   {!!chips.length&&<Chips client={client} settings={{...settings,statusChips:chips}}/>}
   <div className="tk-dials">
    {list.map(id=>{
     const s=client.states[id],d=domain(id),name=client.name(id),note=off(s)?l.gone:value(client,id);
     if(d==='cover'&&!off(s))return <div key={id} className={'tk-dial wide'+(active(s)?' on':'')}><i aria-hidden="true"><Icon id={id}/></i><span>{name}<small>{note}</small></span>
      <button aria-label={l.open+': '+name} onClick={()=>cover(id,'open_cover')}>▲</button><button aria-label={l.stop+': '+name} onClick={()=>cover(id,'stop_cover')}>■</button><button aria-label={l.close+': '+name} onClick={()=>cover(id,'close_cover')}>▼</button></div>;
     const b={entity:id,action:'toggle'};
     return tile(id,name,'',id,['scene','script','button','input_button'].includes(d)&&!off(s)?l.start:note,active(s),e=>switchable.test(id)&&d!=='vacuum'&&d!=='automation'?run(id,b):more(e,id),!s||d!=='scene'&&!/button$/.test(d)&&s.state==='unavailable');
    })}
    {buttons.map((b,i)=>tile('b'+i,b.name||client.name(b.entity)||l.untitled,b.icon,b.entity,b.entity&&(!b.action||b.action==='toggle')?off(client.states[b.entity])?l.gone:value(client,b.entity):l.start,(!b.action||b.action==='toggle')&&active(client.states[b.entity]),()=>run('b'+i,b)))}
   </div>
   {empty&&<p>{save?l.noFavorites:l.noFavoritesUser}</p>}
  </>}
  {edit&&<>
   {list.map((id,i)=>row('favorites',list,i,client.name(id)))}
   {buttons.map((b,i)=>row('customButtons',buttons,i,b.name||client.name(b.entity)||l.untitled,
    <><div className="tk-pair"><label>{l.name}<input value={b.name||''} placeholder={l.auto} maxLength={40} onChange={e=>patch(i,{name:e.target.value})}/></label><label>{l.icon}<input value={b.icon||''} placeholder={l.auto} maxLength={40} onChange={e=>patch(i,{icon:e.target.value})}/></label></div>
    <label>{l.action}<select value={b.action||'toggle'} onChange={e=>patch(i,{action:e.target.value})}>{Object.entries(l.actions).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
    {['url','navigate'].includes(b.action)?<label>{l.address}<input value={b.url||''} placeholder={b.action==='url'?'https://…':'/lovelace/0'} onChange={e=>patch(i,{url:e.target.value})}/></label>
     :b.entity?<div className="tk-entity"><span>{client.name(b.entity)}<small>{b.entity}</small></span><button onClick={()=>patch(i,{entity:''})}>{l.change}</button></div>:<Pick client={client} kind="control" choose={entity=>patch(i,{entity})}/>}
    {b.action==='service'&&<div className="tk-pair"><label>{l.service}<input value={b.service||''} placeholder="light.turn_on" onChange={e=>patch(i,{service:e.target.value})}/></label><label>{l.data}<input value={b.data||''} placeholder='{"brightness_pct": 40}' onChange={e=>patch(i,{data:e.target.value})}/></label></div>}
    {b.action==='service'&&!json(b.data)&&<p role="alert">{l.badData}</p>}</>))}
   <div className="tk-seg"><button aria-pressed={add==='value'} onClick={()=>setAdd('value')}>＋ {l.entity}</button><button aria-pressed={add==='control'} onClick={()=>setAdd('control')}>＋ {l.button}</button></div>
   {add&&<Pick key={add} client={client} kind={add} choose={id=>{
    save(add==='value'?{favorites:[...new Set([...list,id])]}:{customButtons:[...buttons,{entity:id,name:'',action:/^(scene|script|automation)\./.test(id)?'run':'toggle'}]});setAdd('')}}/>}
   <label className="tk-tile"><input type="checkbox" checked={showFavorites(settings)} onChange={e=>save({favoritesMenu:e.target.checked})}/>{l.inMenu}</label>
   <small>{l.favHint}</small><small>{l.shared}</small>
  </>}
  {save&&<button className="tk-edit" onClick={()=>{setEdit(!edit);setAdd('')}}>{edit?l.done:l.edit}</button>}
 </section>;
}
export const label=client=>text(client).calendar;

export {Agenda,Level,levelTitle} from './Agenda.jsx';
export {Cameras,showCameras} from './Cameras.jsx';
export {House,HouseEntry} from './House.jsx';
