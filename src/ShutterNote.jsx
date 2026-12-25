import React,{useEffect,useState} from 'react';
let number=0;
/** A command that is held back says why, on whatever page it was given. */
export const say=(client,text)=>{client.captainNote={text,id:++number};client.emit?.('note')};
export function Note({client}){
 const [note,show]=useState(null);
 useEffect(()=>{client.captainNote=null;return client.on(()=>show(client.captainNote||null))},[client]);
 useEffect(()=>{
  if(!note)return;
  const t=setTimeout(()=>{if(client.captainNote===note)client.captainNote=null;show(x=>x===note?null:x)},8000);
  return ()=>clearTimeout(t);
 },[note]);
 return note?<div className="np-toast cc-note" role="alert" key={note.id}>{note.text}</div>:null;
}
