// Form of cars, garages and carports in the editor: colours, roof and doors.
import React,{useId} from 'react';
import {isCar,isCarport,isGarage} from './Cars.js';
const words={
 de:{paint:'Lackfarbe',wall:'Farbe der Wände',frame:'Farbe des Gestells',gate:'Farbe des Tors',standard:'Standard',own:'Eigene Farbe',roof:'Dach',
  roofs:{open:'Offen, das Auto bleibt von oben sichtbar',glass:'Glasdach',flat:'Flachdach',gable:'Satteldach'},rcolor:'Farbe des Dachs',
  first:'Tor',left:'Linkes Tor',right:'Rechtes Tor',gateHint:'Torantrieb (cover) oder Kontakt. Das Tor im Haus zeigt dann, ob es offen ist.',stand:'Tor offen darstellen',missing:'Diese Entität gibt es nicht.',
  car:'Ohne Entität steht das Auto immer da. Mit einem Standort des Autos (device_tracker) erscheint es nur, wenn es zu Hause ist.',place:'Tipp: Ein Auto kannst du direkt in die Garage oder unter den Carport schieben.',
  colors:['Weiß','Silber','Grau','Schwarz','Blau','Rot','Grün','Gelb','Beige']},
 en:{paint:'Paint colour',wall:'Colour of the walls',frame:'Colour of the frame',gate:'Colour of the door',standard:'Default',own:'Own colour',roof:'Roof',
  roofs:{open:'Open, the car can be seen from above',glass:'Glass roof',flat:'Flat roof',gable:'Gable roof'},rcolor:'Colour of the roof',
  first:'Door',left:'Left door',right:'Right door',gateHint:'Door opener (cover) or contact. The door in the house then shows whether it is open.',stand:'Show the door open',missing:'This entity does not exist.',
  car:'Without an entity the car is always there. With the location of the car (device_tracker) it only appears while it is at home.',place:'Tip: you can move a car right into the garage or under the carport.',
  colors:['White','Silver','Grey','Black','Blue','Red','Green','Yellow','Beige']}
};
const palette=['#eceeee','#b9bfc4','#6b7278','#1f2225','#2b5a94','#a8322b','#3f6b4a','#e2b62c','#cbbd9f'];
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
export const has=kind=>isCar(kind)||isGarage(kind)||isCarport(kind);
function Colour({l,label,value,onChange}){
 return <div className="hh-colour" role="group" aria-label={label}><span>{label}</span><div>{palette.map((c,i)=><button key={c} type="button" title={l.colors[i]} aria-label={l.colors[i]} aria-pressed={value===c} style={{background:c}} onClick={()=>onChange(c)}/>)}
  <input type="color" title={l.own} aria-label={label+': '+l.own} value={value||'#999999'} onChange={e=>onChange(e.target.value)}/><button type="button" className="hh-reset" aria-pressed={!value} onClick={()=>onChange(undefined)}>{l.standard}</button></div></div>;
}
function Door({client,l,label,value,onChange}){
 const list=useId(),s=value&&client.states[value],gate=id=>/garage|gate|door/.test(client.states[id].attributes?.device_class||'')||/garage|tor\b|gate/i.test(id);
 const ids=Object.keys(client.states).filter(id=>/^(cover|binary_sensor|input_boolean)\./.test(id)&&(id.startsWith('cover.')||gate(id))).sort((a,b)=>gate(b)-gate(a)||a.localeCompare(b));
 return <label className="hh-pick">{label}<input list={list} value={value||''} placeholder="cover.…" className={value&&!s?'bad':''} onChange={e=>onChange(e.target.value.trim())}/>
  <datalist id={list}>{ids.map(id=><option key={id} value={id}>{client.name(id)}</option>)}</datalist>
  <small className={s?'np-ok':''}>{s?client.name(value):value?l.missing:l.gateHint}</small></label>;
}
export function Form({client,o:f,patch}){
 const l=text(client),garage=isGarage(f.kind),two=f.kind==='garage_two_doors';
 if(isCar(f.kind))return <div className="hh-form"><Colour l={l} label={l.paint} value={f.color} onChange={color=>patch({color})}/><p className="np-hint">{l.car}</p></div>;
 const roof=f.roof||(garage?'open':'flat');
 return <div className="hh-form">
  {garage&&<Door client={client} l={l} label={two?l.left:l.first} value={f.entity} onChange={entity=>patch({entity})}/>}
  {two&&<Door client={client} l={l} label={l.right} value={f.entity2} onChange={v=>patch({entity2:v||undefined})}/>}
  {garage&&(!f.entity||two&&!f.entity2)&&<label className="np-check cg-check"><input type="checkbox" checked={!!f.gateOpen} onChange={e=>patch({gateOpen:e.target.checked||undefined})}/><span>{l.stand}</span></label>}
  <label>{l.roof}<select value={roof} onChange={e=>patch({roof:e.target.value})}>{Object.entries(l.roofs).filter(([k])=>garage||k!=='gable').map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
  <Colour l={l} label={garage?l.wall:l.frame} value={f.color} onChange={color=>patch({color})}/>
  {garage&&<Colour l={l} label={l.gate} value={f.gateColor} onChange={gateColor=>patch({gateColor})}/>}
  {['flat','gable'].includes(roof)&&<Colour l={l} label={l.rcolor} value={f.roofColor} onChange={roofColor=>patch({roofColor})}/>}
  <p className="np-hint">{l.place}</p>
 </div>;
}
