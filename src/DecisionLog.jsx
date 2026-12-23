import React,{useState} from 'react';

const labels={test:'Testlauf',live:'Automatik',off:'Aus'};
const stamp=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});

export function DecisionLog({data,group,compact=false}){
 const [limit,show]=useState(compact?4:12);
 const entries=data.history.filter(item=>item.group===group);
 return <details className="tc-history">
  <summary>{compact?'Verlauf':'Entscheidungsprotokoll'}</summary>
  {data.history_available===false&&<p role="alert">Gespeicherter Verlauf nicht lesbar. Neue Einträge bleiben nur bis zum nächsten Neustart erhalten.</p>}
  {!entries.length&&<p>Noch keine Einträge für diese Gruppe.</p>}
  {entries.slice(0,limit).map((item,i)=>
   <article key={item.at+'-'+i} data-restart={item.restart||false}>
    <small>{stamp.format(new Date(item.at*1000))} · {labels[item.mode]||'Modus unbekannt'}</small>
    <div>{item.text.replace(/^Fahrpause · /,'Fahrpause begonnen · ')}</div>
   </article>)}
  {entries.length>limit&&<button type="button" onClick={()=>show(n=>n+24)}>Ältere Einträge anzeigen ({entries.length-limit})</button>}
 </details>;
}
