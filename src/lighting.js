/** Lighting that Light Captain shares: areas, light profile, automation, manual state and scenes. */
const text=v=>typeof v==='string'&&v.length>0&&v.length<=200;
const list=v=>Array.isArray(v)?v:[];
const lamps=v=>[...new Set(list(v).filter(id=>text(id)&&id.startsWith('light.')))];
const modes=['automatic','trial','manual'];
/** Only what the plan needs. Anything that does not look right is left out, the rest stays usable. */
export function clean(raw){
 if(raw?.version!==1)return null;
 return {
  rooms:list(raw.rooms).filter(r=>r&&text(r.area_id)&&modes.includes(r.automation)).map(r=>({
   area:r.area_id,automation:r.automation,override:r.override===true,profile:text(r.profile)?r.profile:null,
   unavailable:Number.isInteger(r.unavailable)&&r.unavailable>0?r.unavailable:0,lights:lamps(r.lights),
   groups:list(r.groups).filter(g=>g&&text(g.id)&&text(g.name)).map(g=>({id:g.id,name:g.name,lights:lamps(g.lights)}))})),
  scenes:list(raw.scenes).filter(s=>s&&text(s.id)&&text(s.name)).map(s=>({
   id:s.id,name:s.name,area:text(s.area_id)?s.area_id:null,active:s.active===true,
   entity:text(s.entity_id)&&/^scene\.[a-z0-9_]+$/.test(s.entity_id)?s.entity_id:null}))};
}
export const words={
 de:{title:'Licht aus Light Captain',automatic:'Automatik',trial:'Probelauf',manual:'Automatik aus',override:'Von Hand eingestellt',profile:'Lichtprofil',
  areas:'Lichtbereiche',scenes:'Szenen',home:'Szenen fürs ganze Haus',on:(n,all)=>n?n+' von '+all+' an':'aus',gone:n=>n===1?'1 Leuchte nicht erreichbar':n+' Leuchten nicht erreichbar',
  active:'läuft',started:name=>name+' gestartet',failed:'Die Szene ließ sich nicht starten.',missing:'In Home Assistant nicht verfügbar'},
 en:{title:'Lighting from Light Captain',automatic:'Automatic',trial:'Trial run',manual:'Automation off',override:'Set by hand',profile:'Light profile',
  areas:'Light areas',scenes:'Scenes',home:'Scenes for the whole home',on:(n,all)=>n?n+' of '+all+' on':'off',gone:n=>n===1?'1 light unavailable':n+' lights unavailable',
  active:'running',started:name=>name+' started',failed:'The scene could not be started.',missing:'Not available in Home Assistant'}};
export const speak=c=>c.language?.startsWith('en')?words.en:words.de;
export const lit=(c,ids)=>ids.filter(id=>c.states[id]?.state==='on').length;
export const room=(c,area)=>area&&c.twinLighting?.rooms.find(r=>r.area===area)||null;
/** What a room says as a layer of the plan. */
export function layer(c,area){
 const r=room(c,area),l=speak(c);
 if(!r)return {};
 return {lightauto:r.override?l.override:l[r.automation],lightprofile:r.profile,
  lightareas:r.groups.length?r.groups.map(g=>g.name+' '+lit(c,g.lights)+'/'+g.lights.length).join(', '):null,
  lightcolor:r.override?'#eda149':{automatic:'#36af94',trial:'#8b78e6',manual:null}[r.automation]};
}
