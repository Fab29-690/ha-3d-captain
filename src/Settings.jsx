// Settings of the tablet views. Only options that change something in these views are listed here.
import React,{useEffect,useRef,useState} from 'react';
const words={
 de:{title:'Einstellungen',back:'Einstellungen',close:'Schließen',shared:'Gilt für alle Anzeigen dieses 3D-Captain-Projekts.',auto:'Automatisch',
  chips:'Favoriten & Chips',chipsSub:'Schnellwahl, eigene Knöpfe und Statusanzeigen',items:'Geräte & Entitäten',itemsSub:'Auswählen, was 3D Captain zeigt',ext:'Erweiterungen',extSub:'Kameras, Musik, Energie, Auto und mehr',
  look:'Ansicht',lookSub:'Wechsel zwischen Tag und Abend, Start, Sprache',weather:'Wetter & Himmel',weatherSub:'Wetterquelle und was der Himmel zeigt',warn:'Hinweise & Warnungen',warnSub:'Offene Fenster, Stromausfall, stumme Kontakte',
  wall:'Wandtablet',wallSub:'Bedienung, Ruhezustand, andere Bildschirme',data:'Daten & Sicherung',dataSub:'Sichern und wiederherstellen',about:'Version',
  favs:'Favoriten und eigene Knöpfe bearbeiten',widgets:'Chips & Widgets bearbeiten',dates:'Kalender und Termine unter dem Datum',favMenu:'Favoriten in der Menüleiste zeigen',
  change:'Automatische Ansicht wechselt',sun:'Nach der Sonne',time:'Nach der Uhrzeit',day:'Tag ab',evening:'Abend ab',changeHint:'Wirkt, wenn oben rechts „Automatisch“ gewählt ist.',floor:'Beim Start zeigen',house:'Ganzes Haus',names:'Größe der Raumnamen',glow:'Fenster leuchten abends nach draußen',patches:'Sonnenlicht fällt durch die Fenster',language:'Sprache',langs:{auto:'Wie Home Assistant',de:'Deutsch',en:'English'},
  source:'Wetterquelle',sky:'Himmel mit Wetter in den 3D-Ansichten zeigen',rain:'Regen',snow:'Schnee',fog:'Nebel',clouds:'Wolken',storm:'Gewitter',shows:'Der Himmel zeigt',
  openRain:'Warnen, wenn bei Regen ein Fenster offen ist',rainFrom:'Regen erkennen über',fromWeather:'Wetterquelle',deviceNames:'Gerätenamen in Warnungen nennen',silent:'Melden, wenn ein Kontakt nicht erreichbar ist',power:'Stromausfall erkennen über',
  inRoom:'Geräte nur im geöffneten Raum schalten',inRoomHint:'Das erste Tippen öffnet den Raum, erst das zweite schaltet.',lock:'Blickwinkel sperren',lockHint:'Zoomen und Verschieben gehen weiter.',idle:'Zurück zur Startansicht nach',sec:'Sekunden (0 = nie)',dim:'Bildschirm abdunkeln',dims:{off:'Nie',sun:'Von Sonnenuntergang bis Sonnenaufgang',time:'Zu festen Zeiten'},from:'Von',to:'Bis',dimHint:'Dunkelt nach 45 Sekunden ohne Bedienung ab. Ein Tipp macht wieder hell.',
  screens:'Geöffnete Bildschirme',none:'Zurzeit ist kein anderer Bildschirm geöffnet.',reload:'Neu laden',reloadAll:'Alle neu laden',reloaded:'Die Bildschirme werden neu geladen.',noList:'Diese Liste gibt es nur mit der 3D-Captain-Integration.',
  where:'Pläne und Einstellungen liegen in Home Assistant. Alle Bildschirme sehen denselben Stand.',local:'Pläne und Einstellungen liegen nur in diesem Browser.',save:'Als Datei speichern',load:'Aus Datei laden',point:'Sicherungspunkt anlegen',pointDone:'Sicherungspunkt angelegt.',points:'Sicherungspunkte',restore:'Wiederherstellen',sure:'Noch einmal tippen',restored:'Stand wiederhergestellt.',failed:'Das hat nicht geklappt.',loadHint:'Vor dem Laden wird automatisch ein Sicherungspunkt angelegt.',
  running:(v,n)=>`3D Captain ${v} · ${n} Entitäten`,update:'Zeigt diese Seite nach einem Update noch die alte Version, lade sie mit Strg+F5 neu.',disconnect:'Verbindung trennen'},
 en:{title:'Settings',back:'Settings',close:'Close',shared:'Applies to all screens of this 3D Captain project.',auto:'Automatic',
  chips:'Favourites & chips',chipsSub:'Quick dial, own buttons and status tiles',items:'Devices & entities',itemsSub:'Choose what 3D Captain shows',ext:'Extensions',extSub:'Cameras, music, energy, car and more',
  look:'View',lookSub:'Change between day and evening, start, language',weather:'Weather & sky',weatherSub:'Weather source and what the sky shows',warn:'Notices & warnings',warnSub:'Open windows, power failure, silent contacts',
  wall:'Wall tablet',wallSub:'Operation, idle state, other screens',data:'Data & backup',dataSub:'Back up and restore',about:'Version',
  favs:'Edit favourites and own buttons',widgets:'Edit chips & widgets',dates:'Calendar and events below the date',favMenu:'Show favourites in the menu bar',
  change:'The automatic view changes',sun:'With the sun',time:'At fixed times',day:'Day from',evening:'Evening from',changeHint:'Used when “Automatic” is selected at the top right.',floor:'Show at start',house:'Whole house',names:'Size of room names',glow:'Windows glow outside in the evening',patches:'Sunlight falls through the windows',language:'Language',langs:{auto:'Same as Home Assistant',de:'Deutsch',en:'English'},
  source:'Weather source',sky:'Show the sky with weather in the 3D views',rain:'Rain',snow:'Snow',fog:'Fog',clouds:'Clouds',storm:'Thunderstorm',shows:'The sky shows',
  openRain:'Warn when a window is open while it rains',rainFrom:'Detect rain with',fromWeather:'Weather source',deviceNames:'Name the device in warnings',silent:'Report contacts that cannot be reached',power:'Detect a power failure with',
  inRoom:'Operate devices only in the opened room',inRoomHint:'The first tap opens the room, the second one operates.',lock:'Lock the viewing angle',lockHint:'Zooming and moving still work.',idle:'Return to the start view after',sec:'seconds (0 = never)',dim:'Darken the screen',dims:{off:'Never',sun:'From sunset to sunrise',time:'At fixed times'},from:'From',to:'To',dimHint:'Darkens after 45 seconds without a touch. A tap brightens it again.',
  screens:'Open screens',none:'No other screen is open right now.',reload:'Reload',reloadAll:'Reload all',reloaded:'The screens are reloading.',noList:'This list needs the 3D Captain integration.',
  where:'Plans and settings are stored in Home Assistant. All screens see the same state.',local:'Plans and settings are stored in this browser only.',save:'Save to a file',load:'Load from a file',point:'Create a restore point',pointDone:'Restore point created.',points:'Restore points',restore:'Restore',sure:'Tap once more',restored:'State restored.',failed:'That did not work.',loadHint:'A restore point is created before loading.',
  running:(v,n)=>`3D Captain ${v} · ${n} entities`,update:'If this page still shows the old version after an update, reload it with Ctrl+F5.',disconnect:'Disconnect'}
};
const text=c=>!c.language||c.language.startsWith('de')?words.de:words.en;
/** The chosen language wins over the one of Home Assistant. */
export function language(client,choice){
 const own=['de','en'].includes(choice)?choice:'';
 if((client.captainLanguage||'')===own)return;
 client.captainLanguage=own;client.language=own||client.hass?.language||'de';
}
const minutes=(t,d)=>{const [h,m]=(/^\d\d:\d\d$/.test(t||'')?t:d).split(':');return h*60+ +m};
/** true = evening view. Undefined leaves the decision to the sun. */
export function evening(settings,now=new Date){
 if(settings?.styleSwitch!=='time')return undefined;
 const t=now.getHours()*60+now.getMinutes(),day=minutes(settings.dayFrom,'06:30'),eve=minutes(settings.eveningFrom,'18:00');
 return day<=eve?t<day||t>=eve:t>=eve&&t<day;
}
/** The view the panel returns to when nobody uses it. */
export function start(settings,plan,first){
 const house={mode:'house',floorId:null,roomId:null},q=new URLSearchParams(location.search);
 if(first&&(q.get('room')||q.get('floor')))return first;
 return plan.floors?.some(f=>f.id===settings.startFloor)?{mode:'floor',floorId:settings.startFloor,roomId:null}:house;
}
const Check=({on,set,children,hint})=><label className="cs-row"><span>{children}{hint&&<small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={e=>set(e.target.checked)}/></label>;
const Choice=({label,value,set,options,hint})=><label className="cs-field">{label}<select value={value} onChange={e=>set(e.target.value)}>{options.map(([k,n])=><option key={k} value={k}>{n}</option>)}</select>{hint&&<small>{hint}</small>}</label>;
const Time=({label,value,set})=><label className="cs-field">{label}<input type="time" value={value} onChange={e=>e.target.value&&set(e.target.value)}/></label>;
const ICONS={chips:'M12 3L14.8 8.8L21 9.7L16.5 14L17.6 20.3L12 17.3L6.4 20.3L7.5 14L3 9.7L9.2 8.8Z',items:'M4 6h16M4 12h16M4 18h16M8 4v4M15 10v4M10 16v4',ext:'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM16.5 13v7M13 16.5h7',look:'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
 weather:'M7 18.5h10a4 4 0 0 0 .6-7.95A5.6 5.6 0 0 0 6.9 9.7 4.45 4.45 0 0 0 7 18.5Z',warn:'M12 3.5 21.5 20h-19ZM12 10v4.5M12 17.3h.01',wall:'M5 3h14v18H5ZM11 18h2',data:'M12 3v11M7.5 10 12 14.5 16.5 10M4 17v4h16v-4'};
const Icon=({id})=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[id]}/></svg>;

export function Page({doc,setDoc,setSettings,client,store,onClose,onModules,onExport,onImport,onDisconnect,toast,openSheet,favorites,Manager}){
 const l=text(client),s=doc.settings,[page,go]=useState(''),[screens,setScreens]=useState(null),[points,setPoints]=useState([]),[ask,confirm]=useState(null),root=useRef(null);
 useEffect(()=>{if(root.current)root.current.scrollTop=0},[page]);
 const hosted=store?.kind==='integration',plan=doc.plans.find(p=>p.id===doc.activePlan)||doc.plans[0],weather=s.addon?.weather||{},warn=s.warn||{};
 const refresh=()=>hosted&&store.backups().then(b=>setPoints(b||[])).catch(()=>setPoints([]));
 useEffect(()=>{if(page==='wall'&&hosted)store.screens().then(setScreens).catch(()=>setScreens([]));if(page==='data')refresh()},[page,store]);
 useEffect(()=>{if(ask==null)return;const t=setTimeout(()=>confirm(null),3000);return ()=>clearTimeout(t)},[ask]);
 if(page==='items')return <Manager client={client} doc={doc} setDoc={setDoc} close={()=>go('')}/>;
 const set=patch=>setSettings({...s,...patch}),setWeather=patch=>set({addon:{...s.addon,weather:{...weather,...patch}}}),setWarn=patch=>set({warn:{...warn,...patch}});
 const named=(ids,chosen)=>[...new Set([...ids,...(chosen?[chosen]:[])])].map(id=>[id,client.name(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
 const ids=Object.keys(client.states),dim=s.nightDim||'off',fixed=/^(\d\d:\d\d)-(\d\d:\d\d)$/.exec(dim);
 const safe=job=>Promise.resolve().then(job).catch(()=>toast(l.failed));
 const pages={
  chips:()=><><button className="cs-link" onClick={()=>openSheet(12)}>{l.favs}</button><button className="cs-link" onClick={()=>openSheet(11)}>{l.widgets}</button><button className="cs-link" onClick={()=>openSheet(10)}>{l.dates}</button>
   <Check on={favorites} set={v=>set({favoritesMenu:v})}>{l.favMenu}</Check></>,
  look:()=><><Choice label={l.change} value={s.styleSwitch==='time'?'time':'sun'} set={v=>set({styleSwitch:v})} options={[['sun',l.sun],['time',l.time]]} hint={l.changeHint}/>
   {s.styleSwitch==='time'&&<div className="cs-pair"><Time label={l.day} value={s.dayFrom||'06:30'} set={v=>set({dayFrom:v})}/><Time label={l.evening} value={s.eveningFrom||'18:00'} set={v=>set({eveningFrom:v})}/></div>}
   {plan.floors?.length>1&&<Choice label={l.floor} value={plan.floors.some(f=>f.id===s.startFloor)?s.startFloor:''} set={v=>set({startFloor:v||undefined})} options={[['',l.house],...plan.floors.map(f=>[f.id,f.name])]}/>}
   <label className="cs-field">{l.names}: {s.roomNameSize||100} %<input type="range" min="60" max="200" step="10" value={s.roomNameSize||100} onChange={e=>set({roomNameSize:+e.target.value})}/></label>
   <Check on={s.sunPatches!==false} set={v=>set({sunPatches:v})}>{l.patches}</Check><Check on={s.windowGlow!==false} set={v=>set({windowGlow:v})}>{l.glow}</Check>
   <Choice label={l.language} value={['de','en'].includes(s.language)?s.language:'auto'} set={v=>set({language:v})} options={Object.entries(l.langs)}/></>,
  weather:()=>{const on=weather.band!==false&&s.modules?.weather!==false;return <><Choice label={l.source} value={weather.entity||''} set={v=>setWeather({entity:v||undefined})} options={[['',l.auto],...named(ids.filter(id=>id.startsWith('weather.')),weather.entity)]}/>
   <Check on={on} set={v=>set({modules:{...s.modules,...(v?{weather:true}:{})},addon:{...s.addon,weather:{...weather,band:v}}})}>{l.sky}</Check>
   {on&&<fieldset><legend>{l.shows}</legend>{[['clouds',l.clouds],['rain',l.rain],['snow',l.snow],['fog',l.fog],['lightning',l.storm]].map(([k,n])=><Check key={k} on={weather[k]!==false} set={v=>setWeather({[k]:v})}>{n}</Check>)}</fieldset>}</>},
  warn:()=><><Check on={warn.rain!==false} set={v=>setWarn({rain:v})}>{l.openRain}</Check>
   {warn.rain!==false&&<Choice label={l.rainFrom} value={warn.rainEntity||''} set={v=>setWarn({rainEntity:v||undefined})} options={[['',l.fromWeather],...named(ids.filter(id=>/^(binary_sensor|sensor)\..*(rain|regen|niederschlag|precipitation)/i.test(id)),warn.rainEntity)]}/>}
   <Check on={warn.names!==false} set={v=>setWarn({names:v})}>{l.deviceNames}</Check><Check on={warn.unavailable!==false} set={v=>setWarn({unavailable:v})}>{l.silent}</Check>
   <Choice label={l.power} value={warn.powerEntity||''} set={v=>setWarn({powerEntity:v||undefined})} options={[['',l.auto],...named(ids.filter(id=>/^(binary_sensor|sensor)\./.test(id)&&/(power|strom|netz|ups|grid|mains)/i.test(id)),warn.powerEntity)]}/></>,
  wall:()=><><Check on={!!s.switchOnlyInRoom} set={v=>set({switchOnlyInRoom:v})} hint={l.inRoomHint}>{l.inRoom}</Check><Check on={!!s.lockView} set={v=>set({lockView:v})} hint={l.lockHint}>{l.lock}</Check>
   <label className="cs-field">{l.idle}<span className="cs-unit"><input type="number" min="0" max="86400" step="10" inputMode="numeric" value={s.idleReturn||0} onChange={e=>set({idleReturn:Math.max(0,Math.min(86400,Math.round(+e.target.value)||0))})}/>{l.sec}</span></label>
   <Choice label={l.dim} value={fixed?'time':dim==='sun'?'sun':'off'} set={v=>set({nightDim:v==='time'?'22:00-06:00':v})} options={Object.entries(l.dims)} hint={dim!=='off'&&l.dimHint}/>
   {fixed&&<div className="cs-pair"><Time label={l.from} value={fixed[1]} set={v=>set({nightDim:v+'-'+fixed[2]})}/><Time label={l.to} value={fixed[2]} set={v=>set({nightDim:fixed[1]+'-'+v})}/></div>}
   <h3>{l.screens}</h3>{!hosted?<p>{l.noList}</p>:!screens?.length?<p>{l.none}</p>:screens.map(x=><div className="cs-row" key={x.screen}><span>{x.name}<small>{[x.user,x.screen].filter(Boolean).join(' · ')}</small></span><button onClick={()=>safe(()=>store.reloadScreens(x.screen))}>{l.reload}</button></div>)}
   {hosted&&<button className="cs-link" onClick={()=>safe(()=>store.reloadScreens().then(()=>toast(l.reloaded)))}>{l.reloadAll}</button>}</>,
  data:()=><><p>{hosted?l.where:l.local}</p><button className="cs-link" onClick={onExport}>{l.save}</button>
   <label className="cs-link cs-file">{l.load}<input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)safe(async()=>{if(hosted)await store.save(doc,{backup:true});await onImport(f);refresh()})}}/></label>
   {hosted&&<><small>{l.loadHint}</small><button className="cs-link" onClick={()=>safe(()=>store.save(doc,{backup:true}).then(()=>{toast(l.pointDone);refresh()}))}>{l.point}</button></>}
   {!!points.length&&<><h3>{l.points}</h3>{[...points].reverse().map(b=><div className="cs-row" key={b.index}><span>{new Date(b.at*1000).toLocaleString(client.language||'de-DE',{dateStyle:'medium',timeStyle:'short'})}</span>
    <button onClick={()=>{if(ask!==b.index)return confirm(b.index);confirm(null);safe(()=>store.restore(b.index).then(()=>toast(l.restored)))}}>{ask===b.index?l.sure:l.restore}</button></div>)}</>}
   {onDisconnect&&<button className="cs-link" onClick={onDisconnect}>{l.disconnect}</button>}</>
 };
 const list=['chips','items','ext','look','weather','warn','wall','data'];
 return <aside ref={root} className="np-panel np-settings cs" aria-label={l.title}>
  <header><div>{page&&<button className="cs-back" onClick={()=>go('')}>‹ {l.back}</button>}<h2>{page?l[page]:l.title}</h2></div><button className="np-x" aria-label={l.close} onClick={onClose}>✕</button></header>
  {page?<section key={page}>{pages[page]()}{['look','weather','warn','wall','chips'].includes(page)&&<small className="cs-note">{l.shared}</small>}</section>
   :<><nav>{list.map(id=><button key={id} data-page={id} onClick={()=>id==='ext'?onModules():go(id)}><i><Icon id={id}/></i><span>{l[id]}<small>{l[id+'Sub']}</small></span><b aria-hidden="true">›</b></button>)}</nav>
    <p className="cs-about">{l.running(__CAPTAIN_VERSION__,ids.length)}<small>{l.update}</small></p></>}
 </aside>;
}
/** What the modules really do in the tablet views. Modules without a function there are not offered. */
export const modules=(all,client)=>{
 const de=!client.language||client.language.startsWith('de'),say={energy:['Autarkie, Verbrauch und Tageskurven','Self-sufficiency, consumption and daily curves'],cockpit:['Kameras nebeneinander ansehen. Die Ansicht springt auf Wunsch bei Bewegung zur Kamera.','See cameras side by side. The view can jump to a camera on motion.'],
  sound:['Lautsprecher, Sender und Playlists. Musik folgt dir auf Wunsch von Raum zu Raum.','Speakers, stations and playlists. Music can follow you from room to room.'],heat:['Wärmepumpe, Vorlauf, Warmwasser und Heizkreise','Heat pump, flow, hot water and heating circuits'],household:['Mülltermine, Post, Pflanzen und Restlaufzeiten. Saugroboter an eine Stelle schicken.','Waste dates, mail, plants and remaining times. Send the vacuum to a spot.']};
 return Object.entries(all).filter(([k])=>!['weather','fun'].includes(k)).map(([k,m])=>[k,say[k]?{...m,desc:say[k][de?0:1]}:m]);
};
