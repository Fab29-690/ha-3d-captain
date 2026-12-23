// Calendar logic without React, so it can be tested in Node.
const day=864e5;
export const startOf=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
export const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
export const sameDay=(a,b)=>+startOf(a)===+startOf(b);
/** The client without the display filter. The smart filter hides every calendar, but here the user picks them. */
const raw=c=>Object.hasOwn(c,'allowed')?Object.getPrototypeOf(c):c;
export function calendars(client,display={}){
 const c=raw(client);
 return Object.keys(c.states).filter(id=>{
  if(!id.startsWith('calendar.'))return false;
  const r=c._entityReg?.[id]||c.hass?.entities?.[id]||{};
  return !r.disabled_by&&!r.hidden_by&&!r.hidden&&display?.items?.[id]?.show!==false&&display?.devices?.[r.device_id]!==false;
 }).sort((a,b)=>client.name(a).localeCompare(client.name(b)));
}
/** Without a selection every calendar is shown. An empty list means the user switched all of them off. */
export const chosen=(all,settings)=>Array.isArray(settings.calendar?.entities)?all.filter(id=>settings.calendar.entities.includes(id)):all;
function moment(v){
 const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
 return m?new Date(+m[1],m[2]-1,+m[3]):new Date(v);
}
export function parse(id,list){
 return (list||[]).map(e=>{
  const start=moment(e.start),end=moment(e.end);
  return {id,start,end:end>start?end:new Date(+start+1),allDay:/^\d{4}-\d\d-\d\d$/.test(e.start),
   title:e.summary||'',text:e.description||'',place:e.location||''};
 }).filter(e=>!isNaN(e.start)&&!isNaN(e.end));
}
const order=(a,b)=>a.start-b.start||b.allDay-a.allDay||a.title.localeCompare(b.title);
export function onDay(events,d){
 const from=startOf(d),to=addDays(d,1);
 return events.filter(e=>e.start<to&&e.end>from).sort((a,b)=>b.allDay-a.allDay||order(a,b));
}
export const upcoming=(events,now)=>events.filter(e=>e.end>now).sort(order);
/** Six weeks around a month. first: 0 = Sunday, 1 = Monday, 6 = Saturday. */
export function grid(month,first=1){
 const one=new Date(month.getFullYear(),month.getMonth(),1);
 const start=addDays(one,-((one.getDay()-first+7)%7));
 return Array.from({length:42},(_,i)=>addDays(start,i));
}
export function firstDay(client){
 const set={sunday:0,monday:1,saturday:6}[client.hass?.locale?.first_weekday];
 if(set!=null)return set;
 try{const l=new Intl.Locale(client.language||'de');return (l.getWeekInfo?.()||l.weekInfo).firstDay%7}catch{return 1}
}
/** Reads each calendar on its own: one broken calendar must not hide the others. Read only. */
export async function load(client,ids,from,to){
 const c=raw(client),failed=[];
 const lists=await Promise.all(ids.map(async id=>{
  try{
   if(c.states[id]?.state==='unavailable')throw Error();
   const r=await client.call({type:'call_service',domain:'calendar',service:'get_events',target:{entity_id:id},
    service_data:{start_date_time:from.toISOString(),end_date_time:to.toISOString()},return_response:true});
   return parse(id,r?.response?.[id]?.events);
  }catch{failed.push(id);return []}
 }));
 return {events:lists.flat(),failed};
}
export const days=(a,b)=>Math.round((startOf(b)-startOf(a))/day);
/** What stands under the date: off, today, two (today and tomorrow) or next. */
export const periods=['two','today','next','off'];
export const period=settings=>periods.includes(settings.calendar?.show)?settings.calendar.show:settings.calendar?.next?'next':'two';
/** Calendars under the date. Without an own selection these are all calendars of the calendar window. */
export const under=(ids,settings)=>Array.isArray(settings.calendar?.under)?ids.filter(id=>settings.calendar.under.includes(id)):ids;
export const reach=(show,now)=>addDays(startOf(now),show==='today'?1:show==='two'?2:60);
/** Groups by day, at most `limit` events. An event that began earlier belongs to today. */
export function agenda(events,now,show,limit=3){
 const end=reach(show,now),all=upcoming(events,now).filter(e=>e.start<end),groups=[];
 const from=e=>e.start<startOf(now)?startOf(now):startOf(e.start);
 const list=all.map(e=>({e,day:from(e)})).sort((a,b)=>a.day-b.day||b.e.allDay-a.e.allDay||order(a.e,b.e));
 for(const {e,day} of list.slice(0,limit)){const g=groups.at(-1);if(g&&+g.day===+day)g.events.push(e);else groups.push({day,events:[e]})}
 return {groups,more:Math.max(0,all.length-limit)};
}
