// Bins, mailboxes and laundry machines without React and three.js, so it can be tested in Node.
// Nothing here is tied to one manufacturer: every reader accepts several common formats.
import {addDays,days,load,startOf} from './calendar.js';
export const bins=['bin','bin_narrow','waste_container','food_caddy','yellow_sacks','paper_bundle','glass_basket'];
export const mailboxes=['mailbox','mailbox_wall','mailbox_flag','mailbox_group','parcel_box'];
export const machines=['washer','dryer','dishwasher','washer_dryer_tower'];
const type=new Map([...bins.map(k=>[k,'bin']),...mailboxes.map(k=>[k,'mail']),...machines.map(k=>[k,'machine'])]);
export const sort=kind=>type.get(kind)||null;
const domain=id=>(id||'').split('.')[0];
/** The client without the display filter: linked entities count even if they are hidden elsewhere. */
export const raw=c=>c&&Object.hasOwn(c,'allowed')?Object.getPrototypeOf(c):c;
export const missing=s=>!s||s.state==='unavailable'||s.state==='unknown'||s.state==='';

// ---- Bins ------------------------------------------------------------------------------------
/** Reads a day from the formats used by sensors: ISO, 24.12.2026, today, tomorrow, "in 3 days". Everything else is null. */
export function readDay(value,now){
 if(value==null)return null;
 const t=String(value).trim();let m;
 if(m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(t))return new Date(+m[1],m[2]-1,+m[3]);
 if(/^\d{4}-\d\d-\d\d[T ]\d\d:/.test(t)){const d=new Date(t);return isNaN(d)?null:startOf(d)}
 if(m=/(?:^|\s)(\d{1,2})\.(\d{1,2})\.(\d{4}|\d\d)?(?=$|[\s,)])/.exec(t)){
  const year=m[3]?+m[3]+(m[3].length===2?2000:0):now.getFullYear(),d=new Date(year,m[2]-1,+m[1]);
  if(d.getMonth()!==m[2]-1)return null;
  return !m[3]&&days(now,d)<-30?new Date(year+1,m[2]-1,+m[1]):d;
 }
 if(/übermorgen|day after tomorrow/i.test(t))return addDays(now,2);
 if(/\b(heute|today)\b/i.test(t))return startOf(now);
 if(/\b(morgen|tomorrow)\b/i.test(t))return addDays(now,1);
 if(m=/\bin\s+(\d{1,3})\s*(?:d|days?|tag|tage|tagen)\b/i.exec(t))return addDays(now,+m[1]);
 if(m=/^(\d{1,3})\s*(?:d|days?|tag|tage|tagen)$/i.exec(t))return addDays(now,+m[1]);
 return null;
}
const names=v=>(Array.isArray(v)?v:String(v??'').split(/,\s+/)).map(x=>String(x).trim()).filter(Boolean);
const skip=new Set(['attribution','friendly_name','icon','entity_picture','device_class','unit_of_measurement','state_class','last_update','last_updated','options','restored','supported_features','daysTo','description','location','start_time','end_time','message','all_day']);
/** Every collection a state knows: [{date,types}]. An empty list means that there is no date in it. */
export function dates(state,now){
 if(missing(state)&&!Object.keys(state?.attributes||{}).length)return [];
 const a=state.attributes||{},out=[];
 if(domain(state.entity_id)==='calendar'){
  const d=readDay(a.start_time,now);
  return d?[{date:d,types:names(a.message)}]:[];
 }
 for(const [k,v] of Object.entries(a)){
  if(skip.has(k)||k==='types'||k==='upcoming')continue;
  const key=/\d/.test(k)?readDay(k,now):null;
  if(key&&typeof v==='string')out.push({date:key,types:names(v)});
  else if(typeof v==='string'&&/\d/.test(v)){const d=readDay(v,now);if(d)out.push({date:d,types:[k]})}
 }
 for(const e of Array.isArray(a.upcoming)?a.upcoming:[]){const d=readDay(e?.date??e?.start,now);if(d)out.push({date:d,types:names(e.types??e.type??e.summary??e.name)})}
 if(!out.length||!out.some(e=>days(now,e.date)>=0)){
  const t=String(state.state).trim();
  const n=Number.isFinite(+a.daysTo)&&a.daysTo!==''&&a.daysTo!=null?+a.daysTo:/^\d{1,3}(\.0+)?$/.test(t)&&!/[%WkVA]/.test(a.unit_of_measurement||'')?+t:null;
  const d=n!=null?addDays(now,Math.round(n)):readDay(t,now);
  const word=t.replace(/\s*\b(in\s+\d+\s*\w+|heute|morgen|today|tomorrow)\b.*$/i,'').trim();
  if(d)out.push({date:d,types:/[a-zäöü]{3}/i.test(word)&&!/\d/.test(word)?names(word):[]});
 }
 return out.sort((x,y)=>x.date-y.date);
}
const same=(a,b)=>a.toLocaleLowerCase()===b.toLocaleLowerCase();
export const typesOf=list=>[...new Map(list.flatMap(e=>e.types).map(t=>[t.toLocaleLowerCase(),t])).values()].sort((a,b)=>a.localeCompare(b));
/** Next collections of a bin. `events` are the read events of a calendar. */
export function collections(state,f,now,events){
 let list=events?events.map(e=>({date:startOf(e.start),types:names(e.title)})):dates(state,now);
 if(f.wasteType)list=list.filter(e=>e.types.some(t=>same(t,f.wasteType)));
 return list.filter(e=>days(now,e.date)>=0).sort((x,y)=>x.date-y.date);
}

// ---- Mail ------------------------------------------------------------------------------------
const stamps=new Set(['event','button','input_button','scene']);
const on=/^(on|open|opened|detected|home|true|yes|ja|full|voll|arrived|delivered|da)$/i;
const valid=s=>s!=null&&s!==''&&s!=='unavailable'&&s!=='unknown';
function stamp(state){
 if(missing(state))return null;
 if(domain(state.entity_id)==='input_datetime'){const n=state.attributes?.timestamp;if(n>1e8)return n*1000;const d=new Date(String(state.state).replace(' ','T'));return isNaN(d)?null:+d}
 const d=new Date(state.state);return isNaN(d)?null:+d;
}
const isStamp=state=>stamps.has(domain(state?.entity_id))||domain(state?.entity_id)==='input_datetime'||state?.attributes?.device_class==='timestamp';
/** All moments at which something happened: a contact opened, a button was pressed, a counter rose. Gaps from restarts do not count. */
export function moments(state,log=[]){
 if(isStamp(state)){const t=stamp(state);return t?[t]:[]}
 const out=[];let last;
 for(const {t,s} of log){
  if(!valid(s))continue;
  if(last!==undefined&&last!==s){
   const a=parseFloat(last),b=parseFloat(s);
   if(!isNaN(a)&&!isNaN(b)?b>a:on.test(s)&&!on.test(last))out.push(t);
  }
  last=s;
 }
 return out;
}
const grace=60000;
/** Is there mail? With two sensors the later one wins. Opening the box to empty it also moves the flap, so the minute after emptying is ignored. */
export function mail(arrived,emptied,logs,now=Date.now()){
 const has=!!arrived,empty=!!emptied;
 if(!has&&!empty)return {here:null};
 const e=empty?moments(emptied,logs[emptied.entity_id]):[],at=has?moments(arrived,logs[arrived.entity_id]):[];
 const a=empty?at.filter(t=>!e.some(x=>t>=x&&t-x<=grace)):at;
 const came=a.at(-1)??null,gone=e.at(-1)??null,n=has?parseFloat(arrived.state):NaN,now1=has&&!missing(arrived)&&!isStamp(arrived)&&(isNaN(n)?on.test(arrived.state):n>0);
 if(has&&empty){
  if(came==null&&gone==null)return missing(arrived)?{here:null}:{here:now1,since:now1?+new Date(arrived.last_changed)||null:null};
  return {here:came!=null&&(gone==null||came>gone),since:came,gone};
 }
 if(!has)return {here:null,gone};
 if(isStamp(arrived))return {here:came!=null&&days(new Date(came),new Date(now))===0,since:came};
 return {here:missing(arrived)?null:now1,since:now1?came??(+new Date(arrived.last_changed)||null):came};
}

// ---- Machines --------------------------------------------------------------------------------
// Words from WashData, Home Connect, Miele, SmartThings, LG ThinQ, Electrolux and Whirlpool. The order matters.
const words=[
 ['done',/^(finished|finish|clean|anti_?wrinkle|anti_?crease|wrinkle_?(prevent|care|guard)\w*|program_?ended|cycle_?complete|completed?|end|ended|end_of_cycle|done|fertig|beendet|cooling_?down_?done|rinse_hold)$/],
 ['off',/^(off|idle|ready|ready_to_start|inactive|stop|stopped|standby|standby_mode|power_?off|initial|none|not_running|autocleaning|programmed|program_selected|on_standby|aus|bereit|sleep|not_connected|disconnected|connected|on|setting|end_of_life)$/],
 ['paused',/^(paused?|user_paused|pausiert|hold)$/],
 ['waiting',/^(delay\w*|waiting_to_start|waiting|reserved|scheduled|delayed_?start)$/],
 ['problem',/^(error\w*|failure|fault|action_?required|interrupted|program_interrupted|force_stopped|aborting|aborted|cancell?ed|problem|alarm|child_lock_error|water_leak)$/],
 ['running',/^(run|running|start|starting|started|ending|in_?use|active|washing|wash|main_?wash|pre_?wash|rinsing|rinse|spinning|spin|drying|dry|cooling|cool_?down|soaking|soak|steaming|detecting|detergent_amount|sensing|weight_?sensing|draining|drain|refreshing|heating|ai_\w+|air_wash|freeze_protection|delay_wash|shake\w*|tumbling|läuft|laeuft|wäscht|trocknet)$/]
];
export function phase(text){
 const t=String(text).toLowerCase().trim().replace(/^.*\./,'').replace(/[\s-]+/g,'_');
 for(const [k,re] of words)if(re.test(t))return k;
 return null;
}
const settle=180000,least=300000;
/** Running and finished times from power or on/off. Short pauses belong to the same run. */
export function runs(log,limit){
 const out=[];let open=null;
 for(const {t,s} of log){
  if(!valid(s))continue;
  const n=parseFloat(s),busy=isNaN(n)?on.test(s):n>limit,last=out.at(-1);
  if(busy&&!open){if(last&&t-last.end<settle){open=out.pop();delete open.end}else open={start:t}}
  else if(!busy&&open){open.end=t;out.push(open);open=null}
 }
 if(open)out.push(open);
 return out;
}
export function minutes(state,now=Date.now()){
 if(missing(state))return null;
 const a=state.attributes||{};
 if(a.device_class==='timestamp'||/T\d\d:/.test(state.state)){const d=new Date(state.state);return isNaN(d)?null:Math.max(0,(d-now)/6e4)}
 const c=/^(\d+):(\d\d)(?::(\d\d))?$/.exec(state.state);if(c)return +c[1]*60+ +c[2];
 const n=parseFloat(state.state);if(isNaN(n))return null;
 const u=(a.unit_of_measurement||'min').toLowerCase();return u.startsWith('h')?n*60:u.startsWith('s')?n/60:n;
}
/** off, running, paused, waiting, done, problem or null (not known). */
export function machine(states,f,logs,now=Date.now()){
 const s=states[f.entity];if(missing(s))return {phase:null};
 const left=minutes(states[f.timeEntity],now),p=states[f.programEntity],program=!missing(p)&&!/^(off|none|no_program|auto_detect|unknown)$/i.test(p.state)?p.state:null;
 const more={program,left:left>0?left:null};
 const plug=['switch','input_boolean','light','fan'].includes(domain(f.entity));
 const source=plug?states[f.powerEntity]:s;
 if(plug&&!f.powerEntity)return {phase:s.state==='on'?'running':'off',...more,plain:true};
 if(missing(source))return {phase:null};
 const n=/^-?\d+([.,]\d+)?$/.test(String(source.state).trim())?parseFloat(source.state):NaN;
 if(isNaN(n)&&domain(source.entity_id)!=='binary_sensor'){
  const k=phase(source.state);
  return {phase:k,text:k?null:source.state,since:+new Date(source.last_changed)||null,...more,left:k==='running'||k==='paused'?more.left:null,program:k==='off'?null:program};
 }
 // Power or a simple contact: finished is what stands between the end of a run and the next one, for a few hours.
 const limit=f.threshold??5,busy=isNaN(n)?on.test(source.state):n>limit,list=runs(logs[source.entity_id]||[],limit),last=list.at(-1);
 if(busy)return {phase:'running',since:last&&!last.end?last.start:null,...more};
 if(last?.end&&now-last.end<settle&&last.end-last.start>=least)return {phase:'running',since:last.start,...more,settling:last.end+settle};
 if(last?.end&&last.end-last.start>=least&&now-last.end<(f.doneHours??2)*36e5)return {phase:'done',since:last.end,until:last.end+(f.doneHours??2)*36e5};
 return {phase:'off'};
}
/** For the message "is finished": pauses and unknown states keep the last answer. */
export function running(client,f,before){
 const c=raw(client),r=machine(c.states,f,memory(c).logs);
 return r.phase==null?before:['running','paused'].includes(r.phase);
}

// ---- History and calendars, read once and then kept up to date ---------------------------------
const store=new WeakMap();
export function memory(client){
 // Panel and cards of one page share the connection and so this memory.
 const c=raw(client),key=c.hass?.connection||c;let m=store.get(key);
 if(!m)store.set(key,m={logs:{},asked:new Set(),events:{},at:{},heard:new Set()});
 return m;
}
/** Sensors whose past matters, with the hours to read. */
export function needs(states,furniture){
 const want=new Map();
 for(const f of furniture){
  const s=sort(f.kind);
  if(s==='mail')for(const id of [f.entity,f.emptiedEntity])id&&states[id]&&!isStamp(states[id])&&want.set(id,240);
  if(s==='machine'&&f.entity){
   const id=['switch','input_boolean','light','fan'].includes(domain(f.entity))?f.powerEntity:f.entity,x=states[id];
   if(x&&(domain(id)==='binary_sensor'||!isNaN(parseFloat(x.state))||x.attributes?.device_class==='power'))want.set(id,Math.max(want.get(id)||0,24));
  }
 }
 return want;
}
export function watch(client,furniture,changed){
 const c=raw(client),m=memory(c),want=needs(c.states,furniture),now=Date.now(),groups={};
 for(const [id,hours] of want){
  const s=c.states[id],log=m.logs[id]=m.logs[id]||[],last=log.at(-1);
  if(last?.s!==s.state)log.push({t:+new Date(s.last_changed)||now,s:s.state});
  if(log.length>5000)log.splice(0,1000);
  if(!m.asked.has(id)){m.asked.add(id);(groups[hours]=groups[hours]||[]).push(id)}
 }
 if(m.open)m.heard.add(changed);
 for(const [hours,ids] of Object.entries(groups)){m.open=(m.open||0)+1;m.heard.add(changed);Promise.resolve(c.timelines?.(ids,now-hours*36e5,now)).then(r=>{
  for(const id of ids){const old=r?.[id]?.map(({t,s})=>({t,s}))||[],from=old.at(-1)?.t??0;m.logs[id]=[...old,...(m.logs[id]||[]).filter(e=>e.t>from)]}
  m.open--;const all=[...m.heard];if(!m.open)m.heard.clear();for(const f of all)f();
 }).catch(()=>{m.open--})}
 for(const f of furniture)if(sort(f.kind)==='bin'&&domain(f.entity)==='calendar'&&c.states[f.entity])calendar(c,f.entity,changed);
}
/** Events of a waste calendar for the next three months, read again every hour. */
export function calendar(client,id,changed){
 const c=raw(client),m=memory(c),now=new Date();
 if(m.at[id]&&now-m.at[id]<36e5)return m.events[id];
 m.at[id]=+now;
 load(c,[id],startOf(now),addDays(now,90)).then(r=>{if(r.failed.length)m.at[id]=+now-33e5;else m.events[id]=r.events;changed()}).catch(()=>{});
 return m.events[id];
}
/** One entry per object for labels and lists. */
export function item(client,f,now=new Date()){
 const c=raw(client),m=memory(c),k=sort(f.kind);
 if(k==='bin'){const s=c.states[f.entity],list=s?collections(s,f,now,m.events[f.entity]):[];return {f,sort:k,linked:!!f.entity,list,days:list[0]?days(now,list[0].date):null,gone:!!f.entity&&missing(s)&&!list.length}}
 if(k==='mail')return {f,sort:k,linked:!!(f.entity||f.emptiedEntity),...mail(c.states[f.entity],c.states[f.emptiedEntity],m.logs,+now)};
 return {f,sort:k,linked:!!f.entity,...machine(c.states,f,m.logs,+now)};
}
/** Does the object call for somebody? */
export const calls=i=>i.sort==='bin'?i.days!=null&&i.days<=1:i.sort==='mail'?!!i.here:i.phase==='done'||i.phase==='problem';
/** Neighbours of the same sort share one label. */
export function clusters(items,reach={bin:2.4,mail:.8,machine:1.6}){
 const out=[];
 for(const i of items){
  const near=out.find(g=>g[0].sort===i.sort&&g[0].f.floorId===i.f.floorId&&g.some(o=>Math.hypot(o.f.x-i.f.x,o.f.y-i.f.y)<=reach[i.sort]));
  near?near.push(i):out.push([i]);
 }
 return out;
}
/** Remaining time and programme of the same device, found by the names every integration uses. */
export function relatives(client,id){
 const c=raw(client),reg=c._entityReg||{},device=reg[id]?.device_id;if(!device)return {};
 const all=Object.values(reg).filter(e=>e.device_id===device&&e.entity_id!==id&&domain(e.entity_id)==='sensor'&&c.states[e.entity_id]);
 const find=re=>all.find(e=>re.test((e.translation_key||'')+' '+e.entity_id))?.entity_id;
 const time=all.filter(e=>['duration','timestamp'].includes(c.states[e.entity_id].attributes?.device_class));
 const timeEntity=time.find(e=>/time_remaining|remaining_time|remain|verbleib|restzeit|restlauf|completion_time|program_finish|finish_time|time_to_end|fertig/.test((e.translation_key||'')+' '+e.entity_id))?.entity_id;
 return {timeEntity,programEntity:find(/washer_program|program(m)?(_name|_id|_type)?\b|programm$|current_course|current_cycle|selected_program/)};
}
