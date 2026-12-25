import React,{useEffect,useState} from 'react';
import {deviationsView} from '../custom_components/fab3d/frontend/captain-deviations.js';
export * as Twin from './Twin.jsx';
export * as Render from './TwinRender.js';
export * as Heating from './Heating.jsx';
export * as Shutters from './ShutterNote.jsx';
const labels={
 de:{partial:'Einzelne Messwerte fehlen oder sind veraltet',missing:'Nicht installiert',unloaded:'Nicht geladen',connected:'Verbunden',permission:'Freigabe erforderlich',limited:'Eingeschränkt kompatibel',incompatible:'Inkompatibel',error:'Kommunikationsfehler',admin:'Diagnose und Freigaben erfordern Administratorrechte.',refresh:'Aktualisieren',areas:'Räume',devices:'Geräte',grant:'Freigeben',revoke:'Widerrufen',last:'Letzter Kontakt',policy:'Nur Leserechte für die genannten Werte und die Raumzuordnung der Geräte. Alle lokalen Connect-Partner können freigegebene Räume abrufen. Keine Steuerrechte.',unknown_area:'Raum ohne gültige HA-Zuordnung',unknown_floor:'Etage fehlt',duplicate_area:'Mehrere Räume mit derselben HA-ID',missing_sensor:'Sensor fehlt oder ist gesperrt',binding:'Zuordnung geändert. Freigabe prüfen.',conflict:'Lokale Zuordnung widerspricht Home Assistant',timeout:'Zeitüberschreitung',invalid:'Antwort ungültig',stale:'Veraltete Daten',share:'Lesefreigaben',none:'Keine Räume zugeordnet',wait:'Prüfe …',event:'Letztes Ereignis',differences:'Abweichungen'},
 en:{partial:'Some readings are missing or stale',missing:'Not installed',unloaded:'Not loaded',connected:'Connected',permission:'Permission required',limited:'Limited compatibility',incompatible:'Incompatible',error:'Communication error',admin:'Diagnostics and sharing require administrator access.',refresh:'Refresh',areas:'Rooms',devices:'Devices',grant:'Share',revoke:'Revoke',last:'Last contact',policy:'Read-only access for all local Connect partners to the listed values and the room assignment of devices. No control permissions.',unknown_area:'Room without a valid HA area',unknown_floor:'Missing floor',duplicate_area:'Multiple rooms mapped to the same HA ID',missing_sensor:'Sensor missing or blocked',binding:'Mapping changed. Review access.',conflict:'Local mapping conflicts with Home Assistant',timeout:'Timeout',invalid:'Invalid response',stale:'Stale data',share:'Read access',none:'No rooms mapped',wait:'Checking …',event:'Last event',differences:'Differences'}
};
const titles={fab3d:'3D Captain',light_captain:'Light Captain',heating_captain:'Heating Captain',shutter_captain:'Shutter Captain'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/** The external client has no hass object, so both clients pass the same small view of it. */
function Differences({client,items,title,busy,accept}){
 const by=(rows,key)=>Object.fromEntries((rows||[]).map(r=>[r[key],r]));
 const en=!client.language?.startsWith('de');
 const html=deviationsView(items,{self:'fab3d',en,esc,
  hass:{states:client.states,areas:by(client.areas,'area_id'),floors:by(client.floors,'floor_id')},
  button:(signature,accepted,label)=>`<button type="button" ${busy?'disabled':''} data-signature="${esc(signature)}" data-accepted="${accepted}">${esc(label)}</button>`});
 return <article className="cc3-differences"><b>{title}</b><div onClick={e=>{
  const button=e.target.closest('button[data-signature]');
  if(button)accept({signature:button.dataset.signature,accepted:button.dataset.accepted==='true'});
 }} dangerouslySetInnerHTML={{__html:html}}/></article>
}
const inflight=new WeakMap();
export function read(client){
 if(!inflight.has(client)){
  const request=client.call({type:'fab3d/connect3'}).finally(()=>inflight.delete(client));
  inflight.set(client,request);
 }
 return inflight.get(client);
}
export async function refs(client,domain){
 if(!(client.hass?.user?.is_admin||client.captainAdmin))return [];
 const data=await read(client);
 return data.partners.filter(p=>p.plugin_id===domain&&p.status==='connected').flatMap(p=>p.entities||[]);
}
export function Panel({client}){
 const [data,set]=useState(null),[busy,pending]=useState(false),[error,fail]=useState(false);
 const admin=client.hass?.user?.is_admin||client.captainAdmin;
 const l=client.language?.startsWith('de')?labels.de:labels.en;
 const area=id=>client.areas?.find(a=>a.area_id===id)?.name||id;
 const device=id=>{const d=client.devices?.find(d=>d.id===id);return d?.name_by_user||d?.name||id};
 const date=t=>new Date(t).toLocaleString(client.language);
 async function load(grant,accept){
  if(!admin||busy)return;
  pending(true);fail(false);
  try{
   const next=grant||accept?await client.call({type:'fab3d/connect3',...(grant?{grant}:{accept})}):await read(client);
   if(next?.schema_version!=='3.0'||!Array.isArray(next.partners))throw Error();
   set(next);
  }catch{fail(true);set(null)}
  finally{pending(false)}
 }
 useEffect(()=>{load()},[client,admin]);
 if(!admin)return <p>{l.admin}</p>;
 return <section className="cc3">
  <header><b>Captain Connect</b><button disabled={busy} onClick={()=>load()}>{busy?l.wait:l.refresh}</button></header>
  {error&&<p role="alert">{l.error}</p>}
  {(!!data?.deviations?.length||!!data?.grants.length)&&<Differences client={client} items={data.deviations} title={l.differences} busy={busy} accept={accept=>load(undefined,accept)}/>}
  {data?.partners.map(p=><article key={p.config_entry_id||p.plugin_id}>
   <b>{titles[p.plugin_id]||p.plugin_id} {p.plugin_version}</b>
   <small>{l[p.status]} {p.connect_version&&'· API '+p.connect_version} {l[p.error]}</small>
   {!!p.capabilities?.length&&<small>{p.capabilities.join(' · ')}</small>}
   {!!p.areas?.length&&<small>{l.areas} · {p.areas.map(area).join(', ')}</small>}
   {!!p.devices?.length&&<small>{l.devices} · {p.devices.map(device).join(', ')}</small>}
   {p.last&&<small>{l.last} · {date(p.last)}</small>}
   {p.last_event&&<small>{l.event} · {date(p.last_event)}</small>}
  </article>)}
  {data&&<><b>{l.share}</b><p>{l.policy}</p>
   {data.issues.map(key=><p key={key} role="status">{l[key]}</p>)}
   {!data.areas.length&&<p>{l.none}</p>}
   {[...new Set([...data.areas.map(a=>a.area_id),...data.grants])].map(id=>{
    const row=data.areas.find(a=>a.area_id===id),granted=data.grants.includes(id);
    return <article key={id}><b>{area(id)}</b><small>{row?.capabilities.join(' · ')}</small>
     {!granted&&<button disabled={busy} onClick={()=>load({area_id:id,enabled:true,detail:true,revision:data.revision})}>{l===labels.de?'Mit Geometrie und Gerätepositionen freigeben':'Share including geometry and device positions'}</button>}
     {granted&&!row?.enabled&&<small>{l.binding}</small>}
     <button disabled={busy} onClick={()=>load({area_id:id,enabled:!granted,revision:data.revision})}>{granted?l.revoke:l.grant}</button>
    </article>
   })}
  </>}
 </section>
}
