import React,{useState} from 'react';
const integration='music_assistant';
const registry=(c,id)=>c.hass?.entities?.[id]||c._entityReg?.[id]||{};
export function musicPlayer(c,id){
 const r=registry(c,id),s=c.states[id];
 return id.startsWith('media_player.')&&!!s&&!r.hidden&&!r.hidden_by&&!r.disabled_by&&
  (r.platform===integration||!!s.attributes?.mass_player_type)&&s.attributes?.device_class!=='tv';
}
const categories={track:'Titel',album:'Album',artist:'Interpret',playlist:'Playlist',radio:'Radio',podcast:'Podcast',audiobook:'Hörbuch'};
export function Music({client:c,id}){
 const [query,text]=useState(''),[type,kind]=useState('track'),[busy,wait]=useState(false),[items,results]=useState([]),[selected,pick]=useState(null),[notice,say]=useState('');
 const actions=c.hass?.services?.music_assistant;
 if(!musicPlayer(c,id)||!actions?.play_media)return null;
 function reset(){results([]);pick(null);say('')}
 async function search(){
  if(!query.trim()||busy)return;
  wait(true);reset();
  try{
   let entry=registry(c,id).config_entry_id;
   if(!entry)entry=(await c.call({type:'config/entity_registry/get',entity_id:id}))?.config_entry_id;
   if(!entry)throw Error();
   const data=await c.call({type:'call_service',domain:integration,service:'search',return_response:true,service_data:{config_entry_id:entry,name:query.trim(),media_type:[type],limit:6}});
   const hits=Object.values(data?.response||{}).filter(Array.isArray).flat().filter(x=>x?.uri&&x.name);
   results(hits);say(hits.length?'Treffer auswählen':'Keine Treffer. Du kannst direkt per Namen abspielen.');
  }catch{say('Suche nicht verfügbar. Gib einen Namen oder eine Musik-URI ein.')}
  finally{wait(false)}
 }
 async function play(enqueue){
  if(busy||!query.trim()||!musicPlayer(c,id))return;
  wait(true);
  try{
   await c.callService(integration,'play_media',{media_id:selected?.uri||query.trim(),media_type:type,enqueue},{entity_id:id});
   say(({play:'Wiedergabe angefordert',next:'Als Nächstes eingereiht',add:'Zur Warteschlange hinzugefügt'})[enqueue]);
  }catch{say('Aktion fehlgeschlagen. Prüfe den Player und die Musikquelle.')}
  finally{wait(false)}
 }
 return <section className="ma-box">
  <strong>Music Assistant</strong>
  <div className="ma-search"><select aria-label="Musiktyp" disabled={busy} value={type} onChange={e=>{kind(e.target.value);reset()}}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <input type="search" aria-label="Musik suchen" placeholder="Name oder URI" disabled={busy} value={query} onChange={e=>{text(e.target.value);reset()}} onKeyDown={e=>{if(e.key==='Enter'&&actions.search){e.preventDefault();search()}}}/>
  </div>
  {actions.search&&<button disabled={busy||!query.trim()} onClick={search}>Suchen</button>}
  <small role="status">{busy?'Bitte warten …':notice}</small>
  {items.map((item,i)=><button key={i} className="ma-hit" disabled={busy} aria-pressed={selected===item} onClick={()=>{pick(item);say('Ausgewählt · '+item.name)}}>{item.name}<small>{item.artists?.map?.(a=>a.name||a).join(', ')||item.provider||''}</small></button>)}
  <div className="ma-controls">{[['play','Abspielen'],['next','Als Nächstes'],['add','Anhängen']].map(([key,label])=><button key={key} disabled={busy||!query.trim()||(items.length>0&&!selected)} onClick={()=>play(key)}>{label}</button>)}</div>
 </section>;
}
export function NowPlaying({client:c,ids}){
 return [...new Set(ids)].filter(id=>musicPlayer(c,id)&&c.states[id].state==='playing').map(id=>{
  const a=c.states[id].attributes;
  return <div key={id} className="ma-now"><strong>♫ {a.media_title||c.name(id)}</strong><small>{[a.media_artist,c.name(id)].filter(Boolean).join(' · ')}</small></div>
 });
}
