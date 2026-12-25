/** Shutters that Shutter Captain looks after: its status sensors tell everybody about alarms, locks and open doors. */
const words={
 de:{alarm:'Alarm aktiv. Shutter Captain hält diesen Rollladen.',locked:'Gesperrt in Shutter Captain.',door:'Fenster oder Tür ist offen. Zum Schließen noch einmal tippen.',
  frost:'Frostsperre aktiv. Zum Bewegen noch einmal tippen.',gone:'Rollladen ist nicht erreichbar.',left:'Nicht bewegt'},
 en:{alarm:'Alarm active. Shutter Captain holds this shutter.',locked:'Locked in Shutter Captain.',door:'A window or door is open. Tap again to close.',
  frost:'Frost lock active. Tap again to move.',gone:'The shutter cannot be reached.',left:'Not moved'}};
const services={open_cover:[],close_cover:[],stop_cover:[],toggle:[],set_cover_position:['position'],set_cover_tilt_position:['tilt_position'],open_cover_tilt:[],close_cover_tilt:[],stop_cover_tilt:[]};
const AGAIN=8000;
export const status=states=>new Map(Object.values(states||{}).filter(s=>s?.attributes?.shutter_captain==='shutter'&&s.attributes.cover_entity).map(s=>[s.attributes.cover_entity,s.attributes]));
const members=(states,id,seen=new Set)=>{
 if(seen.has(id))return [];seen.add(id);
 const list=states[id]?.attributes?.entity_id;
 return Array.isArray(list)&&list.length?list.flatMap(x=>members(states,x,seen)):[id];
};
/**
 * Returns the service call for covers, or null when Shutter Captain shows no status and the general protection decides.
 * Alarm and lock always hold. An open door (closing) and frost need a second tap. Stop always works.
 */
export function drive(c,service,data,target,now=Date.now()){
 const known=status(c.states),ids=[target?.entity_id].flat().filter(Boolean);
 if(!known.size||!ids.length||Object.keys(target).some(k=>k!=='entity_id')||!ids.every(id=>id.startsWith('cover.')))return null;
 const l=words[String(c.language||c.hass?.language||'de').startsWith('de')?'de':'en'],fields=services[service];
 if(!fields||Object.keys(data||{}).some(k=>!fields.includes(k))||fields.some(k=>!Number.isFinite(data?.[k])||data[k]<0||data[k]>100))return null;
 const blocks=id=>{
  const s=c.states[id],stop=service.startsWith('stop_');
  if(!s||['unknown','unavailable'].includes(s.state))return 'gone';
  if(stop||service==='toggle'&&['opening','closing'].includes(s.state))return '';
  for(const m of members(c.states,id)){
   const a=known.get(m),at=c.states[m]?.attributes?.current_position;
   if(!a)continue;
   if(a.alarm||a.emergency)return 'alarm';
   if(a.locked)return 'locked';
   const down=service==='close_cover'||service==='toggle'&&s.state!=='closed'||service==='set_cover_position'&&data.position<(at??100);
   if(a.closing_locked&&down)return 'door';
   if(a.frost_lock)return 'frost';
  }
  return '';
 };
 const key=JSON.stringify([service,ids]),again=c.captainAsked?.key===key&&now-c.captainAsked.at<AGAIN;
 const held=ids.map(id=>[id,blocks(id)]).filter(([,why])=>why&&!(again&&['door','frost'].includes(why)));
 c.captainAsked=!again&&held.some(([,why])=>['door','frost'].includes(why))?{key,at:now}:null;
 const free=ids.filter(id=>!held.some(([x])=>x===id));
 const name=id=>c.states[id]?.attributes?.friendly_name||id;
 const why=held.map(([id,w])=>(ids.length>1?name(id)+': ':'')+l[w]).join(' ');
 if(!free.length)throw Error(why);
 const s=c.states[free[0]];
 const real=service!=='toggle'?service:free.length>1?'toggle':['opening','closing'].includes(s.state)?'stop_cover':s.state==='closed'?'open_cover':'close_cover';
 return ['cover',real,{entity_id:Array.isArray(target.entity_id)?free:free[0]},why?l.left+' · '+why:''];
}
