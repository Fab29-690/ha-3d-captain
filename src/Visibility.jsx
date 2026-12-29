import {internalTemperature} from './deviceTypes.js';
import React,{useState} from 'react';
const technical=/(^|[_. ])(battery|batterie|rssi|wifi|wlan|signal|uptime|firmware|linkquality|last_seen|diagnostic|device_temperature|cpu|voltage|spannung|reboot|restart|update|ip_address)/i;
const reg=(c,id)=>c._entityReg?.[id]||c.hass?.entities?.[id]||{};
const knownSets=new WeakMap();
function known(ids,id){
 if(!knownSets.has(ids))knownSets.set(ids,new Set(ids));
 return knownSets.get(ids).has(id);
}
const dev=(c,id)=>reg(c,id).device_id;
const title=(c,id)=>c.name(id)||id;
const rule=(p,id)=>p.items?.[id]||{};
function visible(c,p,id){
 const r=reg(c,id),d=dev(c,id),v=rule(p,id).show;
 if(r.disabled_by||r.hidden_by||r.hidden)return false;
 if(d&&p.devices?.[d]===false)return false;
 if(v!=null)return v;
 if(p.mode==='manual'||(p.known&&!known(p.known,id)))return false;
 if(p.mode==='smart')return !r.entity_category&&!internalTemperature(c,id)&&!technical.test(id+' '+title(c,id))&&!/^(automation|script|event|button|number|select|time|datetime|device_tracker|zone|calendar|sun|weather)\./.test(id);
 return !r.entity_category;
}
export function display(c,p){
 if(!p)return c;
 const v=Object.create(c),cache=new Map();
 let states,registry,view,areas;
 function refresh(){
  if(states===c.states&&registry===c.entities)return;
  states=c.states;registry=c.entities;cache.clear();areas=null;
  view=new Proxy(states,{
   get:(s,k)=>typeof k!=='string'||k==='sun.sun'||ok(k)?s[k]:undefined,
   ownKeys:s=>Object.keys(s).filter(ok),
   has:(s,k)=>k in s&&ok(k)
  });
 }
 function ok(id){
  refresh();
  if(!cache.has(id))cache.set(id,visible(c,p,id));
  return cache.get(id);
 }
 Object.defineProperty(v,'states',{get(){refresh();return view}});
 v.belongs=(id,area)=>!rule(p,id).area||rule(p,id).area===area;
 v.allowed=ok;
 v.areaOf=id=>rule(p,id).area??c.areaOf(id);
 v.name=id=>[rule(p,id).icon,rule(p,id).name||title(c,id)].filter(Boolean).join(' ');
 v.entitiesOfArea=area=>{
  if(!area)return [];
  refresh();
  if(!areas){
   areas=new Map();
   for(const id of Object.keys(view)){
    const key=v.areaOf(id);
    if(!areas.has(key))areas.set(key,[]);
    areas.get(key).push(id);
   }
  }
  return [...areas.get(area)||[]];
 };
 for(const k of ['on','call','service','emit'])if(typeof c[k]==='function')v[k]=c[k].bind(c);
 return v;
}
export function project(plans,c,p){
 if(!p)return plans;
 function map(o){
  const copy={...o};
  for(const key of ['entity','cover','lock','pulse','motion','temperatureEntity','humidityEntity','carbon_dioxideEntity']){
   const id=o[key];
   if(id&&!c.allowed(id))delete copy[key];
  }
  const r=rule(p,copy.entity);
  if(r.marker)copy.marker=r.marker;
  if(r.icon)copy.icon=r.icon;
  if(r.name)copy.label=r.name;
  return copy;
 }
 return plans.map(plan=>({...plan,
  devices:plan.devices.filter(d=>!d.entity||c.allowed(d.entity)).map(map),
  furniture:plan.furniture.map(map),openings:plan.openings.map(map),
  rooms:plan.rooms.map(room=>{
   const r=map(room);
   r.extraEntities=(room.extraEntities||[]).filter(id=>c.allowed(id)&&(!rule(p,id).area||rule(p,id).area===room.area));
   for(const k of ['temperatureEntity','humidityEntity','carbon_dioxideEntity'])if(rule(p,r[k]).area&&rule(p,r[k]).area!==room.area)delete r[k];
   return r;
  })
 }));
}
export function Manager({client:c,doc,setDoc,close}){
 const [p,set]=useState(doc.captainDisplay||{}),[search,find]=useState(''),[domain,type]=useState(''),[room,area]=useState(''),[limit,more]=useState(40);
 const ids=Object.keys(c.states).filter(id=>{const r=reg(c,id);return !r.disabled_by&&!r.hidden_by&&!r.hidden});
 const devices=new Map(c.devices.map(d=>[d.id,d.name_by_user||d.name||d.id]));
 const areas=new Map(c.areas.map(a=>[a.area_id,a.name]));
 for(const r of doc.plans.flatMap(x=>x.rooms))if(r.area)areas.set(r.area,r.name);
 const loc=id=>rule(p,id).area??c.areaOf(id);
 const shown=id=>visible(c,p,id);
 const filtered=ids.filter(id=>(!domain||id.startsWith(domain+'.'))&&(!room||(loc(id)||'-')===room)&&[id,title(c,id),rule(p,id).name,devices.get(dev(c,id))].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 const groups=new Map();
 for(const id of filtered){
  const key=dev(c,id)||id;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(id);
 }
 const patch=changes=>set({...p,...changes});
 function update(list,changes){
  const items={...p.items},devices={...p.devices};
  for(const id of list){
   items[id]={...items[id],...changes};
   if(changes.show&&dev(c,id))delete devices[dev(c,id)];
  }
  patch({items,devices});
 }
 const options=[...areas].map(([key,label])=><option key={key} value={key}>{label}</option>);
 const placed=new Set(doc.plans.flatMap(x=>[...x.devices,...x.furniture].map(d=>d.entity)));
 return <aside className="np-panel cv-panel">
  <header><h2>Geräte & Entitäten</h2><button className="np-x" aria-label="Abbrechen" onClick={close}>✕</button></header>
  <small>Gilt für alle Anzeigen dieses 3D-Captain-Projekts. Home Assistant bleibt unverändert.</small>
  <label>Auswahlmodus<select value={p.mode||'auto'} onChange={e=>patch({mode:e.target.value})}><option value="auto">Automatisch</option><option value="smart">Intelligent</option><option value="manual">Manuell</option></select></label>
  <small>{{auto:'Übernimmt die regulären Entitäten aus Home Assistant.',smart:'Filtert Diagnosewerte und technische Entitäten nach Kategorie und Name.',manual:'Zeigt nur ausdrücklich ausgewählte Entitäten.'}[p.mode||'auto']} Einzelne Vorgaben bleiben beim Wechsel erhalten.</small>
  <label><input type="checkbox" checked={!!p.known} onChange={e=>patch({known:e.target.checked?ids:undefined})}/> Neue Entitäten zunächst ausblenden</label>
  <input type="search" placeholder="Gerät, Name oder Entitäts-ID suchen" value={search} onChange={e=>find(e.target.value)}/>
  <div><select aria-label="Raumfilter" value={room} onChange={e=>area(e.target.value)}><option value="">Alle Räume</option><option value="-">Ohne Raum</option>{options}</select>
  <select aria-label="Gerätetyp" value={domain} onChange={e=>type(e.target.value)}><option value="">Alle Typen</option>{[...new Set(ids.map(id=>id.split('.')[0]))].sort().map(k=><option key={k}>{k}</option>)}</select></div>
  <strong>{filtered.filter(shown).length} von {filtered.length} Treffern sichtbar</strong>
  <div><button onClick={()=>update(filtered,{show:true})}>Alle auswählen</button><button onClick={()=>update(filtered,{show:false})}>Alle abwählen</button></div>
  {[...groups].slice(0,limit).map(([key,list])=>{
   const device=dev(c,list[0]),blocked=device&&p.devices?.[device]===false;
   return <section key={key}>
    {device&&<><label><input type="checkbox" checked={!blocked} onChange={e=>patch({devices:{...p.devices,[device]:e.target.checked}})}/>{devices.get(device)||'Gerät'} · freigegeben</label>
    <select aria-label="Gerät einem Raum zuordnen" value="" onChange={e=>update(ids.filter(id=>dev(c,id)===device),{area:e.target.value||undefined})}><option value="" disabled>Ganzes Gerät verschieben …</option><option value="">HA-Zuordnung wiederherstellen</option>{options}</select></>}
    {list.map(id=>{
     const r=rule(p,id),edit=x=>update([id],x);
     return <article key={id}><label><input type="checkbox" disabled={!!blocked} checked={shown(id)} onChange={e=>edit({show:e.target.checked})}/>{r.icon} {r.name||title(c,id)}</label>
      <small>{areas.get(loc(id))||'Ohne Raum'} · {id}</small>
      <details><summary>Anpassen</summary>
       <input placeholder="Anzeigename" maxLength={70} value={r.name||''} onChange={e=>edit({name:e.target.value})}/>
       <input placeholder="Symbol oder Emoji" maxLength={12} value={r.icon||''} onChange={e=>edit({icon:e.target.value})}/>
       <label>Raum<select value={r.area||''} onChange={e=>edit({area:e.target.value||undefined})}><option value="">Wie in Home Assistant</option>{options}</select></label>
       <label>3D-Marker<select value={r.marker||''} onChange={e=>edit({marker:e.target.value||undefined})}><option value="">Wie im Editor</option><option value="always">Immer</option><option value="active">Bei Aktivität</option><option value="never">Nie</option></select></label>
       {!placed.has(id)&&<small>Für einen Marker zuerst im Editor platzieren.</small>}
       <button onClick={()=>edit({show:undefined})}>Sichtbarkeit laut Modus</button>
      </details></article>
    })}
   </section>
  })}
  {groups.size>limit&&<button onClick={()=>more(limit+40)}>Weitere anzeigen</button>}
  <footer><button onClick={()=>set({})}>Zurücksetzen</button><button onClick={()=>{setDoc(d=>({...d,captainDisplay:p}));close()}}>Speichern</button></footer>
 </aside>;
}
