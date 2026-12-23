// Weather in the tablet views: a quiet sky behind the house, the outdoor temperature at the top and the weather sheet.
import React,{useEffect,useState} from 'react';
const WET=['rainy','pouring','lightning-rainy','snowy-rainy','hail'],SNOW=['snowy','snowy-rainy'],STORM=['lightning','lightning-rainy'];
const COVER={sunny:0,'clear-night':0,partlycloudy:.4,cloudy:.8,fog:.7,rainy:.85,pouring:.95,'lightning-rainy':.95,lightning:.85,snowy:.8,'snowy-rainy':.9,hail:.9,windy:.25,'windy-variant':.6,exceptional:.7};
const words={
 de:{title:'Wetter',outside:'außen',open:'Wetter öffnen',now:'Jetzt',today:'Heute',tomorrow:'Morgen',none:'Home Assistant hat noch keine Wetter-Entität. Lege unter Einstellungen → Geräte & Dienste eine Wetter-Integration an.',gone:'Die Wetterquelle ist gerade nicht erreichbar.',
  hours:'Nächste Stunden',days:'Nächste Tage',loading:'Vorhersage wird geladen …',noForecast:'Diese Wetterquelle liefert keine Vorhersage.',failed:'Die Vorhersage konnte nicht geladen werden.',retry:'Erneut versuchen',
  range:(a,b)=>`heute ${a} bis ${b}`,feels:'Gefühlt',wind:'Wind',gust:'Böen',humidity:'Luftfeuchte',pressure:'Luftdruck',cloud:'Bewölkung',visibility:'Sicht',uv:'UV-Index',dew:'Taupunkt',rise:'Sonnenaufgang',set:'Sonnenuntergang',
  wetNow:'Zurzeit fällt Niederschlag.',wetAt:t=>`Niederschlag ab etwa ${t} Uhr erwartet.`,dry:n=>`In den nächsten ${n} Stunden wird kein Niederschlag erwartet.`,frost:'Es kann Frost geben.',
  source:'Wetterquelle',auto:'Automatisch',sky:'Himmel mit Wetter in den 3D-Ansichten zeigen',shared:'Gilt für alle Anzeigen dieses 3D-Captain-Projekts.',setup:'Einrichten',
  states:{sunny:'Sonnig','clear-night':'Klare Nacht',cloudy:'Bewölkt',partlycloudy:'Teils bewölkt',rainy:'Regen',pouring:'Starkregen',lightning:'Gewitter','lightning-rainy':'Gewitter mit Regen',snowy:'Schnee','snowy-rainy':'Schneeregen',hail:'Hagel',fog:'Nebel',windy:'Windig','windy-variant':'Windig, bewölkt',exceptional:'Unwetter'},dirs:['N','NO','O','SO','S','SW','W','NW']},
 en:{title:'Weather',outside:'outside',open:'Open weather',now:'Now',today:'Today',tomorrow:'Tomorrow',none:'Home Assistant has no weather entity yet. Add a weather integration under Settings → Devices & services.',gone:'The weather source is not available right now.',
  hours:'Next hours',days:'Next days',loading:'Loading forecast …',noForecast:'This weather source has no forecast.',failed:'The forecast could not be loaded.',retry:'Try again',
  range:(a,b)=>`today ${a} to ${b}`,feels:'Feels like',wind:'Wind',gust:'Gusts',humidity:'Humidity',pressure:'Pressure',cloud:'Cloud cover',visibility:'Visibility',uv:'UV index',dew:'Dew point',rise:'Sunrise',set:'Sunset',
  wetNow:'There is precipitation right now.',wetAt:t=>`Precipitation expected from about ${t}.`,dry:n=>`No precipitation expected in the next ${n} hours.`,frost:'Frost is possible.',
  source:'Weather source',auto:'Automatic',sky:'Show the sky with weather in the 3D views',shared:'Applies to all screens of this 3D Captain project.',setup:'Set up',
  states:{sunny:'Sunny','clear-night':'Clear night',cloudy:'Cloudy',partlycloudy:'Partly cloudy',rainy:'Rain',pouring:'Heavy rain',lightning:'Thunderstorm','lightning-rainy':'Thunderstorm with rain',snowy:'Snow','snowy-rainy':'Sleet',hail:'Hail',fog:'Fog',windy:'Windy','windy-variant':'Windy, cloudy',exceptional:'Severe weather'},dirs:['N','NE','E','SE','S','SW','W','NW']}
};
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en,locale=c=>c.language||'de-DE';
const dead=s=>!s||['unknown','unavailable'].includes(s.state);
const num=v=>v==null||v===''||!isFinite(+v)?null:+v;
export const title=c=>text(c).title;
/** The chosen weather entity, else the first one that answers. */
export function entity(client,settings){
 const chosen=settings?.addon?.weather?.entity,st=client.states;
 if(chosen&&st[chosen])return chosen;
 const all=Object.keys(st).filter(id=>id.startsWith('weather.')).sort();
 return all.find(id=>!dead(st[id]))||all[0]||null;
}

// ---------------------------------------------------------------- sky behind the house
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),rgba=(c,a)=>`rgba(${c.map(Math.round).join()},${a})`;
/** 0 = new moon, .5 = full moon */
export const phase=d=>{const p=((+d-Date.UTC(2000,0,6,18,14))/864e5/29.530588853)%1;return p<0?p+1:p};
/** What the sky shows: brightness from the real sun, everything else from the weather entity. */
export function sky(client,settings,now=new Date){
 const cfg=settings?.addon?.weather||{},id=entity(client,settings),s=id&&client.states[id],preview=settings?.weatherPreview;
 const kind=preview||(dead(s)?'':s.state),sun=client.states['sun.sun'],a=!preview&&s?.attributes||{};
 let el=num(sun?.attributes?.elevation);
 if(el==null)el=sun?(sun.state==='below_horizon'?-20:30):now.getHours()>=7&&now.getHours()<19?30:-20;
 else if(sun.state==='below_horizon'&&el>0)el=-20;
 const share=num(a.cloud_coverage),cover=cfg.clouds===false?0:share!=null&&kind&&!WET.includes(kind)&&!SNOW.includes(kind)&&!STORM.includes(kind)?clamp(Math.max(share/100,(COVER[kind]||0)*.7)):COVER[kind]||0;
 return {kind,el:Math.round(el),az:num(sun?.attributes?.azimuth)??180,cover:Math.round(cover*10)/10,rain:cfg.rain!==false&&WET.includes(kind)?kind==='pouring'||kind==='hail'?2:1:0,snow:cfg.snow!==false&&SNOW.includes(kind),storm:cfg.lightning!==false&&STORM.includes(kind),fog:cfg.fog!==false&&kind==='fog',moon:Math.round(phase(now)*30)/30};
}
export const active=scene=>['day','night'].includes(scene.settings?.tablet)&&!scene.view?.site&&(scene.settings.modules||{}).weather!==false&&scene.settings.addon?.weather?.band!==false;
const seeded=n=>()=>{n=(n*16807)%2147483647;return n/2147483647};
function draw(g,W,H,k,head,s){
 const night=clamp((-s.el-2)/8),dusk=clamp(1-Math.abs(s.el-1)/7)*(1-s.cover*.75),rnd=seeded(7);
 const band=Math.min(H*.55,head+300*k),grey=mix([176,189,201],[44,51,64],night),clear=mix([126,180,222],[24,36,66],night);
 let top=mix(clear,grey,clamp(s.cover*1.05));if(dusk)top=mix(top,[120,124,168],dusk*.55);
 const low=dusk?mix(mix(top,[255,255,255],.25*(1-night)),[243,178,132],dusk*.8):mix(top,[255,255,255],.35*(1-night));
 const fade=g.createLinearGradient(0,0,0,band);
 for(const [at,a] of [[0,.92],[.3,.84],[.5,.62],[.68,.36],[.84,.13],[1,0]])fade.addColorStop(at,rgba(mix(top,low,Math.min(1,at*1.5)),a));
 g.fillStyle=fade;g.fillRect(0,0,W,band);
 const soft=(x,y,r,c,a)=>{const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,rgba(c,a));f.addColorStop(.5,rgba(c,a*.6));f.addColorStop(1,rgba(c,0));g.fillStyle=f;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
 if(night>.5&&s.cover<.7)for(let i=0;i<60;i++){const x=rnd()*W,y=rnd()*band*.7;g.fillStyle=rgba([255,255,255],(.25+rnd()*.5)*(1-s.cover)*(1-y/band));g.beginPath();g.arc(x,y,(.5+rnd()*.6)*k,0,7);g.fill()}
 // Sun and moon travel from left (east) to right (west).
 const r=19*k,open=1-clamp((s.cover-.4)/.35);
 if(s.el>-3&&!s.fog&&open>0){
  const x=W*(.3+.4*clamp((s.az-70)/220)),y=head+(46-clamp(s.el/50)*26)*k,c=mix([255,214,120],[255,160,96],dusk);
  soft(x,y,r*4.6,c,.34*open);g.fillStyle=rgba(mix(c,[255,255,255],.25),open);g.beginPath();g.arc(x,y,r,0,7);g.fill();
 }else if(night>.5&&!s.fog&&open>0){
  const x=W*.62,y=head+28*k,m=r*.85,p=s.moon,lit=Math.cos(p*2*Math.PI),side=p<.5?1:-1;
  soft(x,y,m*3.4,[214,224,245],.16*open);g.fillStyle=rgba([228,233,242],.13*open);g.beginPath();g.arc(x,y,m,0,7);g.fill();
  g.fillStyle=rgba([236,238,240],.95*open);g.beginPath();g.arc(x,y,m,-Math.PI/2,Math.PI/2,side<0);g.ellipse(x,y,m*Math.abs(lit),m,0,Math.PI/2,-Math.PI/2,lit>0===side>0);g.fill();
 }
 if(s.cover>.15&&!s.fog){
  const n=Math.round(2+s.cover*7),tone=mix(mix([255,255,255],[206,214,223],clamp((s.cover-.4)*1.6)),[92,102,120],night);
  for(let i=0;i<n;i++){
   const x=W*((i+.5)/n+(rnd()-.5)*.12),y=head+(rnd()*62-20)*k,size=(34+rnd()*26)*k;
   for(let j=0;j<7;j++)soft(x+(j-3)*size*.52,y-Math.sin((j+.6)/7*Math.PI)*size*.42+rnd()*5*k,size*(.5+Math.sin((j+.5)/7*Math.PI)*.42),mix(tone,mix([150,162,176],[52,60,76],night),j%2*.18),night>.5?.3:.5);
  }
 }
 if(s.fog)for(let i=0;i<3;i++){const y=head+(i*62-50)*k,f=g.createLinearGradient(0,y,0,y+110*k),c=mix([238,241,243],[104,113,128],night);f.addColorStop(0,rgba(c,0));f.addColorStop(.5,rgba(c,.4));f.addColorStop(1,rgba(c,0));g.fillStyle=f;g.fillRect(0,y,W,110*k)}
 if(s.rain){
  g.lineWidth=1.1*k;g.lineCap='round';const c=mix([74,104,138],[170,190,220],night);
  for(let i=0,n=W/k/(s.rain>1?5:9);i<n;i++){const x=rnd()*W,y=head+rnd()*(band-head)*.85,len=(9+rnd()*8)*k;g.strokeStyle=rgba(c,.5*(1-(y-head)/(band-head)));g.beginPath();g.moveTo(x,y);g.lineTo(x-len*.22,y+len);g.stroke()}
 }
 if(s.snow)for(let i=0,n=W/k/9;i<n;i++){const y=head+rnd()*(band-head)*.9;g.fillStyle=rgba([255,255,255],.95*(1-(y-head)/(band-head)*.8));g.beginPath();g.arc(rnd()*W,y,(1.2+rnd()*1.4)*k,0,7);g.fill()}
 if(s.storm){let x=W*.42,y=head+26*k;g.strokeStyle=rgba([255,226,150],.9);g.lineWidth=2*k;g.lineJoin='round';g.beginPath();g.moveTo(x,y);for(const [a,b] of [[-7,19],[7,2],[-9,24]]){x+=a*k;y+=b*k;g.lineTo(x,y)}g.stroke()}
 return mix(top,low,.2);
}
/** Paints the sky into the background of the scene. Only when something changed. */
export function paint(scene,T){
 const box=scene.container,app=box?.closest?.('.np-app');
 if(!scene.scene||!scene._bgCanvas)return;
 if(scene.scene.background!==scene._weather?.texture)scene._bgPlain=scene.scene.background;
 if(!active(scene)||!scene.client){
  if(scene._weather){scene._weather.texture.dispose();scene._weather=null;scene.scene.background=scene._bgPlain;scene.dirty=true}
  if(app)delete app.dataset.sky;
  return;
 }
 const w=box.clientWidth||300,h=box.clientHeight||200,s=sky(scene.client,scene.settings),inset=box.offsetLeft>0&&app?.classList.contains('tc'),under=box.offsetTop>40&&app?.classList.contains('tc');
 const full=!!app?.classList.contains('tc')&&box.offsetTop<10&&h>420,key=JSON.stringify([w,h,s,inset,under,full,scene.settings.tablet,scene.settings.background]);
 let sky2=scene._weather;
 if(sky2?.key===key&&scene.scene.background===sky2.texture)return;
 if(!sky2){
  const canvas=document.createElement('canvas'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;sky2=scene._weather={canvas,texture};
 }
 const k=Math.min(1.5,1600/w),W=Math.round(w*k),H=Math.round(h*k),c=sky2.canvas,layer=document.createElement('canvas');
 if(c.width!==W||c.height!==H){c.width=W;c.height=H;sky2.texture.dispose()}
 layer.width=W;layer.height=H;
 const l=layer.getContext('2d'),g=c.getContext('2d'),tone=draw(l,W,H,k,(full?84:18)*k,s);
 if(inset){const f=l.createLinearGradient(0,0,W*.2,0);f.addColorStop(0,'rgba(0,0,0,0)');f.addColorStop(1,'#000');l.globalCompositeOperation='destination-in';l.fillStyle=f;l.fillRect(0,0,W,H)}
 // On a phone the picture starts below the header: the sky fades in there instead of ending at a hard edge.
 if(under){const f=l.createLinearGradient(0,0,0,H*.2);f.addColorStop(0,'rgba(0,0,0,0)');f.addColorStop(1,'#000');l.globalCompositeOperation='destination-in';l.fillStyle=f;l.fillRect(0,0,W,H)}
 g.globalAlpha=1;g.drawImage(scene._bgCanvas,0,0,W,H);
 // The evening view stays dark, the day view stays light: a sky of the other kind is toned down.
 g.globalAlpha=scene.settings.tablet==='night'?s.el>-2?.5:.95:s.el<-2?.8:1;g.drawImage(layer,0,0);g.globalAlpha=1;
 sky2.key=key;sky2.texture.needsUpdate=true;scene.scene.background=sky2.texture;scene.dirty=true;
 box.dataset.sky=[s.kind||'-',s.el<-2?'night':'day'].join(' ');
 if(app)full&&!inset&&tone[0]*.3+tone[1]*.59+tone[2]*.11<110?app.dataset.sky='dark':delete app.dataset.sky;
}

// ---------------------------------------------------------------- symbols: one thin line, one colour
const cloud='M7 18.5h10a4 4 0 0 0 .6-7.95A5.6 5.6 0 0 0 6.9 9.7 4.45 4.45 0 0 0 7 18.5Z',high='M7 14.5h10a3.6 3.6 0 0 0 .6-7.15A5.4 5.4 0 0 0 7.2 6.4 4.1 4.1 0 0 0 7 14.5Z';
const sunny='M12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',moon='M19.5 14.3A8 8 0 0 1 9.7 4.5a8 8 0 1 0 9.8 9.8Z';
const part='M8.2 19.5h8.6a3.4 3.4 0 0 0 .5-6.75 4.8 4.8 0 0 0-9.2-.8 3.8 3.8 0 0 0 .1 7.55ZM5.2 11.2A4 4 0 0 1 12 7.1M9 2.5v1.4M3.2 4.9l1 1M2 10.4h1.4M14.8 4.9l-1 1';
const drops='M8.5 17.5l-.9 3M12.5 17.5l-.9 3M16.5 17.5l-.9 3',flakes='M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.3h.01M14 21.3h.01',bolt='M12.6 13l-2.4 4h3.4l-2 4',air='M3 9h11a2.6 2.6 0 1 0-2.5-3.4M3 13h15a2.7 2.7 0 1 1-2.6 3.5M3 17h7.5';
const ICON={sunny,'clear-night':moon,partlycloudy:part,cloudy:cloud,rainy:high+drops,pouring:high+drops+'M10.5 19.6l-.6 2M14.5 19.6l-.6 2',lightning:high+bolt,'lightning-rainy':high+bolt+'M7.5 17.5l-.9 3M17 17.5l-.9 3',snowy:high+flakes,'snowy-rainy':high+'M8.5 17.5l-.9 3M16.5 17.5l-.9 3M12.2 18.5h.01M11.8 21.3h.01',hail:high+flakes,fog:high+'M5 18h14M7.5 21h9',windy:air,'windy-variant':air,exceptional:'M12 3.5 21.5 20h-19ZM12 10v4.5M12 17.3h.01'};
export const Icon=({kind,size=24})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={size>40?1.2:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[kind]||cloud}/></svg>;
const deg=(c,v,digits=0)=>v==null?'–':(+v).toLocaleString(locale(c),{maximumFractionDigits:digits,minimumFractionDigits:0}).replace(/^-0$/,'0').replace('-','−')+'°';

/** Outdoor temperature in the header. Opens the sheet. */
export function Chip({client,settings,open}){
 const id=entity(client,settings),s=id&&client.states[id],t=num(s?.attributes?.temperature);
 if(dead(s)||t==null)return null;
 const l=text(client);
 return <button className="tc-weather" aria-haspopup="dialog" aria-label={l.open+': '+(l.states[s.state]||s.state)+', '+deg(client,t,1)} title={l.states[s.state]||s.state} onClick={open}><Icon kind={s.state} size={22}/><span>{deg(client,t,1)} {l.outside}</span></button>;
}

const FEATURE={daily:1,hourly:2,twice_daily:4};
function useForecast(client,id,type){
 const [got,set]=useState({}),[turn,again]=useState(0);
 useEffect(()=>{
  if(!id||!type){set({list:[]});return}
  let live=true,off;set({loading:true});
  const slow=setTimeout(()=>live&&set(g=>g.loading?{failed:true}:g),15000);
  Promise.resolve().then(()=>client.subscribe({type:'weather/subscribe_forecast',entity_id:id,forecast_type:type},m=>live&&set({list:Array.isArray(m?.forecast)?m.forecast:[]}))).then(f=>{off=f;if(!live)f?.()}).catch(()=>live&&set({failed:true}));
  return ()=>{live=false;clearTimeout(slow);try{off?.()}catch{}};
 },[id,type,turn]);
 return {...got,retry:()=>again(n=>n+1)};
}
/** Day rows from daily entries, or from day and night halves where a source has only those. */
export function dayRows(list){
 const rows=new Map();
 for(const f of list||[]){
  const d=new Date(f.datetime);if(isNaN(d))continue;
  const key=d.toDateString(),r=rows.get(key)||{date:d,hi:null,lo:null,rain:null,chance:null,kind:f.condition},t=num(f.temperature),lo=num(f.templow);
  if(f.is_daytime!==false){r.kind=f.condition;if(t!=null)r.hi=Math.max(r.hi??-999,t)}else if(t!=null)r.lo=Math.min(r.lo??999,t);
  if(lo!=null)r.lo=Math.min(r.lo??999,lo);
  if(num(f.precipitation)!=null)r.rain=(r.rain||0)+num(f.precipitation);
  if(num(f.precipitation_probability)!=null)r.chance=Math.max(r.chance||0,num(f.precipitation_probability));
  rows.set(key,r);
 }
 return [...rows.values()];
}
const wetKind=k=>WET.includes(k)||SNOW.includes(k),wet=f=>num(f.precipitation)>.1&&!(num(f.precipitation_probability)<30)||num(f.precipitation_probability)>=50||wetKind(f.condition);
/** One or two plain sentences about what is coming. */
export function outlook(client,state,hours,now){
 const l=text(client),next=(hours||[]).filter(f=>+new Date(f.datetime)>+now-36e5&&+new Date(f.datetime)<+now+12*36e5),out=[];
 if(wetKind(state))out.push(l.wetNow);
 else if(next.length>3){const f=next.find(wet);out.push(f?l.wetAt(new Date(Math.max(+new Date(f.datetime),+now)).toLocaleTimeString(locale(client),{hour:'2-digit',minute:'2-digit'})):l.dry(Math.min(12,Math.round((+new Date(next[next.length-1].datetime)-now)/36e5)+1)))}
 return out;
}
const direction=(l,v)=>typeof v==='string'&&!isFinite(+v)?v:num(v)==null?'':l.dirs[Math.round(((+v%360+360)%360)/45)%8];
export function Sheet({client,settings,save,now}){
 const l=text(client),loc=locale(client),id=entity(client,settings),s=id&&client.states[id],a=s?.attributes||{};
 const has=num(a.supported_features)||0,daily=has&FEATURE.daily?'daily':has&FEATURE.twice_daily?'twice_daily':'',hourly=has&FEATURE.hourly?'hourly':'';
 const days=useForecast(client,id,daily),hours=useForecast(client,id,hourly);
 const all=Object.keys(client.states).filter(x=>x.startsWith('weather.')).sort(),cfg=settings.addon?.weather||{};
 const set=patch=>save({addon:{...settings.addon,weather:{...cfg,...patch}}});
 const setup=save&&all.length>0&&<details className="tw-setup"><summary>{l.setup}</summary>
  <label>{l.source}<select value={cfg.entity||''} onChange={e=>set({entity:e.target.value||undefined})}><option value="">{l.auto}</option>{all.map(x=><option key={x} value={x}>{client.name(x)}</option>)}</select></label>
  <label className="tk-tile"><input type="checkbox" checked={cfg.band!==false} onChange={e=>set({band:e.target.checked})}/>{l.sky}</label><small>{l.shared}</small></details>;
 if(!id)return <p>{l.none}</p>;
 if(dead(s))return <section className="tw"><p role="alert">{l.gone}</p>{setup}</section>;
 const time=v=>{const d=new Date(v);return isNaN(d)?null:d.toLocaleTimeString(loc,{hour:'2-digit',minute:'2-digit'})},n=(v,unit,digits=0)=>num(v)==null?null:(+v).toLocaleString(loc,{maximumFractionDigits:digits})+(unit?' '+unit:'');
 const rows=dayRows(days.list).filter(r=>r.date>=new Date(now.getFullYear(),now.getMonth(),now.getDate())).slice(0,7),coming=(hours.list||[]).filter(f=>+new Date(f.datetime)>+now-36e5).slice(0,24);
 const today=rows[0]&&rows[0].date.toDateString()===now.toDateString()?rows[0]:null,sun=client.states['sun.sun']?.attributes||{};
 const min=Math.min(...rows.flatMap(r=>[r.lo,r.hi]).filter(v=>v!=null)),max=Math.max(...rows.flatMap(r=>[r.lo,r.hi]).filter(v=>v!=null)),pos=v=>(v-min)/Math.max(1,max-min)*100;
 const dir=direction(l,a.wind_bearing),unit=a.precipitation_unit||'mm';
 const facts=[[l.feels,num(a.apparent_temperature)==null?null:deg(client,a.apparent_temperature,1)],[l.wind,n(a.wind_speed,a.wind_speed_unit)&&n(a.wind_speed,a.wind_speed_unit)+(dir?' '+dir:'')],[l.gust,n(a.wind_gust_speed,a.wind_speed_unit)],[l.humidity,n(a.humidity,'%')],[l.pressure,n(a.pressure,a.pressure_unit)],[l.cloud,n(a.cloud_coverage,'%')],[l.visibility,n(a.visibility,a.visibility_unit,1)],[l.uv,n(a.uv_index,'',0)],[l.dew,num(a.dew_point)==null?null:deg(client,a.dew_point,1)],[l.rise,time(sun.next_rising)],[l.set,time(sun.next_setting)]].filter(f=>f[1]);
 const sentences=outlook(client,s.state,coming,now),c=/F/.test(a.temperature_unit||'')?32:0;
 if([num(a.temperature),today?.lo,...coming.slice(0,12).map(f=>num(f.temperature))].some(v=>v!=null&&v<=c))sentences.push(l.frost);
 const problem=x=>x.loading?<p>{l.loading}</p>:x.failed?<p role="alert">{l.failed} <button onClick={x.retry}>{l.retry}</button></p>:null;
 return <section className="tw">
  <header><Icon kind={s.state} size={64}/><div><b>{deg(client,num(a.temperature),1)}</b><span>{l.states[s.state]||s.state}</span>
   <small>{client.name(id)}{today&&today.hi!=null&&today.lo!=null&&' · '+l.range(deg(client,today.lo),deg(client,today.hi))}</small></div></header>
  {!!sentences.length&&<p className="tw-say">{sentences.join(' ')}</p>}
  {(hourly||!daily)&&<h3>{l.hours}</h3>}
  {hourly&&(problem(hours)||(coming.length?<div className="tw-hours" tabIndex={0} role="group" aria-label={l.hours}>{coming.map((f,i)=><div key={f.datetime}><small>{i?time(f.datetime):l.now}</small><Icon kind={f.condition}/><b>{deg(client,num(f.temperature))}</b><small>{num(f.precipitation)>0?n(f.precipitation,unit,1):num(f.precipitation_probability)>0?n(f.precipitation_probability,'%'):' '}</small></div>)}</div>:<p>{l.noForecast}</p>))}
  {!hourly&&!daily&&<p>{l.noForecast}</p>}
  {daily&&<><h3>{l.days}</h3>{problem(days)||(rows.length?<div className="tw-days">{rows.map(r=>{const d=Math.round((new Date(r.date).setHours(0,0,0,0)-new Date(now).setHours(0,0,0,0))/864e5);return <div key={+r.date}>
   <span>{d===0?l.today:d===1?l.tomorrow:r.date.toLocaleDateString(loc,{weekday:'long'})}</span><Icon kind={r.kind}/><small>{r.rain>0?n(r.rain,unit,1):r.chance>0?n(r.chance,'%'):''}</small>
   <em>{r.lo==null?'':deg(client,r.lo)}</em><i>{r.lo!=null&&r.hi!=null&&<u style={{left:pos(r.lo)+'%',right:100-pos(r.hi)+'%'}}/>}</i><b>{deg(client,r.hi)}</b></div>})}</div>:<p>{l.noForecast}</p>)}</>}
  {!!facts.length&&<dl>{facts.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
  {a.attribution&&<small>{a.attribution}</small>}
  {setup}
 </section>;
}
