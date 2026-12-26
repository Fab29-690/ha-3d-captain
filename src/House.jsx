import React,{useEffect,useState} from 'react';
import {MODES,leaves,returnDay,returnNotes,returnTime} from '../custom_components/fab3d/frontend/captain-deviations.js';
const words={
 de:{title:'Hausmodus',choose:'Noch nicht gewählt',pick:'Hausmodus wählen',intro:'Gilt für das ganze Haus. 3D Captain gibt ihn an die anderen Captains weiter. Jeder stellt sich nur um, wenn du das dort eingeschaltet hast. Wurde dort etwas von Hand geändert, wirst du hier erst gefragt.',like:'wie',captains:'Andere Captains',
  names:{heating_captain:'Heizung',light_captain:'Licht',shutter_captain:'Rollläden'},plural:{shutter_captain:true},
  fits:'passt',follows:'folgt dem Hausmodus',still:'folgt nicht automatisch',kept:'bleibt so',differs:(house,name,mode)=>`Haus steht auf ${house}, ${name} auf ${mode}.`,take:'Übernehmen',takes:(name,house)=>`${name} auf ${house} umstellen`,changing:'wird umgestellt …',leave:'So lassen',again:'Wieder melden',open:'Öffnen',confirmed:'Im Plugin selbst bestätigt.',
  later:'Soll ein Captain dem Hausmodus folgen, schalte es dort unter Captain Connect → Hausmodus ein. Dann gibt es hier auch „Übernehmen“.',unknown:'Dieser Modus lässt sich nicht vergleichen.',silent:'Meldet keinen Modus. Prüfe dort die Captain-Connect-Freigabe und die Version.',silentAt:{heating_captain:'Verbunden, meldet seinen Modus aber noch nicht. Schalte dort unter Captain Connect „Gemeinsame Profile“ ein.',shutter_captain:'Verbunden, meldet seinen Modus aber noch nicht. Schalte dort unter Captain Connect bei einem Rollladen unter „Freigabe“ „Status, Fensterkontakt, Sperren und Zeitprofil teilen“ ein.',light_captain:'Verbunden, meldet seinen Modus aber noch nicht. Gib dort mindestens eine Zone für Captain Connect frei.'},unloaded:'Nicht geladen',error:'Antwort ungültig',
  sharing:'Mit den anderen Captains abgleichen',sharingHint:'Gibt den Hausmodus an Heating, Light und Shutter Captain weiter. Dort legst du fest, was jeder Modus auslöst.',offUser:'Der Abgleich mit den anderen Captains ist ausgeschaltet. Ein Administrator kann ihn einschalten.',alone:'Keine weiteren Captains installiert.',first:'Wähle zuerst einen Modus.',
  edit:'Bearbeiten',done:'Fertig',shown:'Angezeigte Modi',own:'Eigene Modi',add:'＋ Eigener Modus',name:'Name',base:'Verhält sich',icon:'Symbol',save:'Speichern',cancel:'Abbrechen',remove:'Entfernen',activeHint:'aktiv',
  baseHint:'Der Grundtyp sagt den anderen Captains, was dein Modus bedeutet.',failed:'Nicht erreichbar',retry:'Erneut versuchen',loading:'Wird geladen …',
  errors:{name:'Gib einen Namen mit höchstens 40 Zeichen ein.',double:'Diesen Namen gibt es schon.',active:'Der aktive Modus muss sichtbar bleiben. Wähle vorher einen anderen.',many:'Mehr als 30 eigene Modi sind nicht möglich.',missing:'Das hat sich inzwischen geändert. Bitte noch einmal versuchen.',until:'Die Rückkehr muss in der Zukunft liegen, höchstens ein Jahr voraus.'},
  back:'Rückkehr',ask:'Wann kommst du zurück?',day:'Tag der Rückkehr',time:'Uhrzeit der Rückkehr',clear:'Entfernen',fail:'Das hat nicht geklappt. Bitte noch einmal versuchen.'},
 en:{title:'House mode',choose:'Not chosen yet',pick:'Choose house mode',intro:'Applies to the whole house. 3D Captain passes it on to the other Captains. Each one only changes if you switched that on there. If something was changed there by hand, you are asked here first.',like:'like',captains:'Other Captains',
  names:{heating_captain:'Heating',light_captain:'Light',shutter_captain:'Shutters'},
  fits:'fits',follows:'follows the house mode',still:'does not follow by itself',kept:'stays like this',differs:(house,name,mode)=>`The house is set to ${house}, ${name} to ${mode}.`,take:'Adopt',takes:(name,house)=>`Change ${name} to ${house}`,changing:'is changing …',leave:'Leave it',again:'Report again',open:'Open',confirmed:'Confirmed in the plugin itself.',
  later:'If a Captain should follow the house mode, switch it on there under Captain Connect → House mode. Then you can also use “Adopt” here.',unknown:'This mode cannot be compared.',silent:'Reports no mode. Check the Captain Connect sharing and the version there.',silentAt:{heating_captain:'Connected, but does not report its mode yet. Switch on “Shared profiles” there under Captain Connect.',shutter_captain:'Connected, but does not report its mode yet. Switch on “Share status, contact, locks and schedule” there under Captain Connect in the “Sharing” of a shutter.',light_captain:'Connected, but does not report its mode yet. Share at least one zone with Captain Connect there.'},unloaded:'Not loaded',error:'Invalid response',
  sharing:'Compare with the other Captains',sharingHint:'Passes the house mode on to Heating, Light and Shutter Captain. There you choose what each mode does.',offUser:'Comparing with the other Captains is switched off. An administrator can switch it on.',alone:'No other Captains installed.',first:'Choose a mode first.',
  edit:'Edit',done:'Done',shown:'Visible modes',own:'Own modes',add:'＋ Own mode',name:'Name',base:'Behaves',icon:'Icon',save:'Save',cancel:'Cancel',remove:'Remove',activeHint:'active',
  baseHint:'The type tells the other Captains what your mode means.',failed:'Not available',retry:'Try again',loading:'Loading …',
  errors:{name:'Enter a name with at most 40 characters.',double:'This name already exists.',active:'The active mode has to stay visible. Choose another one first.',many:'More than 30 own modes are not possible.',missing:'This has changed in the meantime. Please try again.',until:'The return has to be in the future, at most one year ahead.'},
  back:'Return',ask:'When will you be back?',day:'Day of the return',time:'Time of the return',clear:'Remove',fail:'That did not work. Please try again.'}
};
const icons=['home-outline','party-popper','broom','sleep','movie-open','baby-face-outline','school-outline','grill','snowflake','medical-bag','dog-side','wrench-outline'].map(n=>'mdi:'+n);
const panels={heating_captain:'/heating-captain',light_captain:'/light-captain',shutter_captain:'/shutter-captain'};
const german=c=>!c.language||c.language.startsWith('de');
const text=c=>german(c)?words.de:words.en;
const named=(c,mode,name)=>name||(Object.hasOwn(MODES,mode)?MODES[mode][german(c)?0:1]:mode);
const chosen=data=>data?.modes?.find(m=>m.id===data.active);
/** The chosen mode, short, with the day of the return. */
const short=(c,data,mode)=>named(c,mode.id,mode.name)+(data.back?' · '+returnDay(data.back,german(c)?0:1):'');

/** One answer per client. The chip, the menu and the open panel share it. */
const stores=new WeakMap();
function store(client){
 if(!stores.has(client))stores.set(client,{data:null,failed:false,turn:0,listeners:new Set(),
  put(patch){Object.assign(this,patch);this.listeners.forEach(f=>f(n=>n+1))},
  async ask(message={type:'fab3d/house'}){
   const turn=++this.turn;
   try{
    const data=await client.call(message);
    if(!Array.isArray(data?.modes))throw Error();
    // A slow older answer must not replace a newer one.
    if(turn===this.turn)this.put({data,failed:false});
   }catch(e){
    if(turn===this.turn&&message.type==='fab3d/house'&&!message.select&&!message.accept&&!message.adopt&&!('until' in message))this.put({failed:true});
    throw e;
   }
  }});
 return stores.get(client);
}
/** open: somebody just opened it. watch: always visible, so it keeps itself up to date. */
function useHouse(client,open,watch){
 const s=store(client),[,render]=useState(0);
 // Another screen, an automation or a voice command changes the entity.
 const entity=s.data?.entity_id&&client.states[s.data.entity_id],seen=entity?[entity.state,entity.attributes.return_time,entity.attributes.options?.join()].join('|'):'';
 useEffect(()=>{s.listeners.add(render);return ()=>{s.listeners.delete(render)}},[s]);
 useEffect(()=>{s.ask().catch(()=>{})},[s,seen,open]);
 // A plugin that is changing right now answers within seconds.
 const soon=!!s.data?.partners?.some(p=>p.status==='changing');
 useEffect(()=>{if(!open&&!watch&&!soon)return;const t=setInterval(()=>{if(!document.hidden)s.ask().catch(()=>{})},soon?1500:30000);return ()=>clearInterval(t)},[s,open,watch,soon]);
 return s;
}
const differing=data=>(data?.partners||[]).filter(p=>p.status==='different').length;

export function HouseChip({client,open}){
 const {data}=useHouse(client,false,true),mode=chosen(data),l=text(client),count=differing(data);
 if(!data)return null;
 const others=(data.partners||[]).filter(p=>p.mode),says=others.map(p=>l.names[p.plugin_id]+': '+named(client,p.mode,p.name)).join(' · ');
 return <button className="fx-schip val hm-chip" onClick={open} aria-haspopup="dialog" title={says||l.title} aria-label={l.title+': '+(mode?named(client,mode.id,mode.name)+(data.back?', '+l.back+' '+returnTime(data.back,german(client)?0:1):''):l.choose)+(says?' · '+says:'')+(count?' · '+l.captains+': '+count:'')}>
  <ha-icon icon={mode?.icon||'mdi:home-outline'}/><b>{mode?short(client,data,mode):l.pick}</b>
  {count>0&&<i className="hm-count">{count}</i>}<ha-icon icon="mdi:chevron-down"/></button>;
}
/** Hidden while the integration does not know house modes, for example in the demo. */
export function HouseEntry({client,open}){
 const {data}=useHouse(client),mode=chosen(data),l=text(client);
 return data?<button onClick={open}>{l.title} <b>{mode?short(client,data,mode):l.choose}</b></button>:null;
}
/** When the residents are back. The parent gives it a new key whenever another time counts. */
function Back({client,l,data,busy,send}){
 const [start,at]=(data.back||'T18:00').split('T'),[day,setDay]=useState(start),[time,setTime]=useState(at),i=german(client)?0:1;
 return <article className="tk-widget hm-back"><form onSubmit={e=>{e.preventDefault();send({until:day+'T'+time})}}>
  <b>{data.back?l.back+': '+returnTime(data.back,i):l.ask}</b>
  <div className="hm-when"><input type="date" aria-label={l.day} value={day} required onChange={e=>setDay(e.target.value)}/><input type="time" aria-label={l.time} value={time} required onChange={e=>setTime(e.target.value)}/></div>
  <div className="tk-seg"><button type="submit" className="hm-take" disabled={busy||!day||!time||day===start&&time===at}>{l.save}</button>{data.back&&<button type="button" disabled={busy} onClick={()=>send({until:null})}>{l.clear}</button>}</div>
  {returnNotes(data,i).map(n=><small key={n}>{n}</small>)}
 </form></article>;
}
function Partner({client,l,p,house,busy,send}){
 const answer=(signature,accepted)=>send({accept:{signature,accepted}});
 const name=l.names[p.plugin_id],mode=p.mode?named(client,p.mode,p.name):'';
 const open=<a href={panels[p.plugin_id]}>{l.open}</a>;
 if(p.status==='different')return <article className="tk-widget hm-differs" role="status"><p>{l.differs(house,name,mode)}</p>
  <div className="tk-seg">{p.follows&&<button className="hm-take" aria-label={l.take+': '+l.takes(name,house)} disabled={busy} onClick={()=>send({adopt:p.signature})}>{l.take}</button>}<button disabled={busy} onClick={()=>answer(p.signature,true)}>{l.leave}</button>{open}</div></article>;
 const note={ok:l.fits,kept:l.kept,unknown:l.unknown,changing:l.changing,silent:l.silentAt[p.plugin_id]||l.silent,unloaded:l.unloaded,error:l.error}[p.status];
 return <article className="tk-widget hm-partner"><span><b>{name}</b>{mode&&' · '+mode}<small>{[note,typeof p.follows==='boolean'&&(p.follows?l.follows:l.still),p.status==='kept'&&p.accepted_by!=='fab3d'&&l.confirmed].filter(Boolean).join(' · ')}</small></span>
  {p.status==='kept'&&p.accepted_by==='fab3d'?<button disabled={busy} onClick={()=>answer(p.signature,false)}>{l.again}</button>:p.status==='ok'?<b aria-hidden="true">✓</b>:open}</article>;
}
function Form({client,l,start,busy,save,close,remove}){
 const [draft,set]=useState(start),patch=p=>set(d=>({...d,...p}));
 return <article className="tk-widget"><form onSubmit={e=>{e.preventDefault();save(draft)}}>
  <label>{l.name}<input value={draft.name} maxLength={40} autoFocus onChange={e=>patch({name:e.target.value})}/></label>
  <label>{l.base}<select value={draft.base} onChange={e=>patch({base:e.target.value})}>{['home','away','vacation_home','vacation_away','guests','homeoffice'].map(b=><option key={b} value={b}>{l.like+' '+named(client,b)}</option>)}</select></label>
  <small>{l.baseHint}</small>
  <div className="hm-icons" role="group" aria-label={l.icon}>{[...new Set([start.icon,...icons])].map(i=><button type="button" key={i} aria-label={i.slice(4)} aria-pressed={draft.icon===i} onClick={()=>patch({icon:i})}><ha-icon icon={i}/></button>)}</div>
  <div className="tk-seg"><button type="submit" disabled={busy||!draft.name.trim()}>{l.save}</button><button type="button" onClick={close}>{l.cancel}</button>{remove&&<button type="button" disabled={busy} onClick={remove}>{l.remove}</button>}</div>
 </form></article>;
}
export function House({client,may}){
 const s=useHouse(client,true),l=text(client),{data}=s;
 const [busy,wait]=useState(false),[error,fail]=useState(''),[edit,setEdit]=useState(false),[form,setForm]=useState(null);
 async function send(message){
  if(busy)return false;
  wait(true);fail('');
  try{await s.ask(message);return true}
  catch(e){fail(l.errors[e?.code]||l.fail);s.ask().catch(()=>{});return false}
  finally{wait(false)}
 }
 const change=patch=>send({type:'fab3d/house_edit',...patch});
 if(!data)return <section className="tk"><p role={s.failed?'alert':'status'}>{s.failed?l.failed:l.loading} {s.failed&&<button onClick={()=>s.ask().catch(()=>{})}>{l.retry}</button>}</p></section>;
 const mode=chosen(data),name=m=>named(client,m.id,m.name),partners=data.partners.filter(p=>p.status!=='missing');
 const share=<label className="tk-tile"><input type="checkbox" checked={data.share} disabled={busy} onChange={e=>change({share:e.target.checked})}/>{l.sharing}</label>;
 return <section className="tk hm">
  {error&&<p role="alert">{error}</p>}
  {!edit&&<>
   <div className="hm-modes" role="radiogroup" aria-label={l.title}>{data.modes.filter(m=>!m.off).map(m=><button key={m.id} role="radio" aria-checked={m.id===data.active} disabled={busy} onClick={()=>send({type:'fab3d/house',select:m.id})}>
    <ha-icon icon={m.icon}/><span>{name(m)}{m.name&&<small>{l.like+' '+named(client,m.base)}</small>}</span></button>)}</div>
   {leaves(mode)&&<Back key={data.active+data.back} client={client} l={l} data={data} busy={busy} send={message=>send({type:'fab3d/house',...message})}/>}
   <small>{l.intro}</small>
   <h3>{l.captains}</h3>
   {!data.share?may?<>{share}<small>{l.sharingHint}</small></>:<p>{l.offUser}</p>
    :!mode&&<p>{l.first}</p>}
   {data.share&&mode?<>{partners.map(p=><Partner key={p.plugin_id} client={client} l={l} p={p} house={name(mode)} busy={busy} send={message=>send({type:'fab3d/house',...message})}/>)}
     {!partners.length&&<p>{l.alone}</p>}{partners.some(p=>p.follows===false)&&<small>{l.later}</small>}</>
    :partners.map(p=><Partner key={p.plugin_id} client={client} l={l} p={p}/>)}
  </>}
  {edit&&<>
   <h3>{l.shown}</h3>
   {data.modes.filter(m=>!m.name).map(m=><label key={m.id} className="tk-tile"><input type="checkbox" checked={!m.off} disabled={busy||m.id===data.active} onChange={e=>change({off:data.modes.filter(x=>!x.name&&(x.id===m.id?!e.target.checked:x.off)).map(x=>x.id)})}/><ha-icon icon={m.icon}/>{name(m)}{m.id===data.active&&<small>{l.activeHint}</small>}</label>)}
   <h3>{l.own}</h3>
   {data.modes.filter(m=>m.name).map(m=>form===m.id?<Form key={m.id} client={client} l={l} start={{name:m.name,icon:m.icon,base:m.base}} busy={busy} close={()=>setForm(null)}
     save={async d=>await change({mode:{...d,id:m.id}})&&setForm(null)} remove={m.id===data.active?null:async()=>await change({remove:m.id})&&setForm(null)}/>
    :<article key={m.id} className="tk-widget"><button onClick={()=>setForm(m.id)}><ha-icon icon={m.icon}/><span>{m.name}<small>{l.like+' '+named(client,m.base)}{m.id===data.active?' · '+l.activeHint:''}</small></span><b aria-hidden="true">⌄</b></button></article>)}
   {form==='new'?<Form client={client} l={l} start={{name:'',icon:icons[0],base:'home'}} busy={busy} close={()=>setForm(null)} save={async d=>await change({mode:d})&&setForm(null)}/>
    :<div className="tk-seg"><button onClick={()=>setForm('new')}>{l.add}</button></div>}
   {share}<small>{l.sharingHint}</small>
  </>}
  {may&&<button className="tk-edit" onClick={()=>{setEdit(!edit);setForm(null);fail('')}}>{edit?l.done:l.edit}</button>}
 </section>;
}
