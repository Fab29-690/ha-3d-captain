// Patches the tagged 1.25.0 bundle and writes the result into custom_components. Never touches the tagged version.
import fs from 'node:fs';
import {build} from 'esbuild';
const out='custom_components/fab3d/';
const version=JSON.parse(fs.readFileSync(out+'manifest.json','utf8')).version;
// The same result on Windows and Linux, whatever line endings Git checked out.
const read=file=>fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const base='release-1.25.0/custom_components/fab3d/';
const pack=(entry,globalName)=>build({entryPoints:[entry],bundle:true,format:'iife',globalName,minify:true,write:false,jsx:'automatic',define:{__CAPTAIN_VERSION__:JSON.stringify(version)},plugins:[{name:'react',setup(b){
 b.onResolve({filter:/^react(\/jsx-runtime)?$/},a=>({path:a.path,namespace:'host'}));
 b.onLoad({filter:/.*/,namespace:'host'},a=>({contents:'module.exports='+ (a.path==='react'?'pn':'L')}));
}}]});
const bundle=await pack('src/Connect3.jsx','CaptainV3'),board=await pack('src/Board.jsx','CaptainBoard'),thumbs=await pack('src/Thumbs.jsx','CaptainThumbs'),floors=await pack('src/Floors.jsx','CaptainFloors'),weather=await pack('src/Weather.jsx','CaptainWeather'),settings=await pack('src/Settings.jsx','CaptainSettings'),furniture=await pack('src/Furniture.js','CaptainFurniture'),look=await pack('src/Look.js','CaptainLook'),household=await pack('src/Household.jsx','CaptainHousehold'),garage=await pack('src/CarForm.jsx','CaptainGarage');
let js=read(base+'frontend/fab3d.js');
function change(a,b){
 if(js.split(a).length!==2)throw Error(a);
 js=js.replace(a,()=>b);
}
change('var CaptainMobile=',bundle.outputFiles[0].text+'\n'+board.outputFiles[0].text+'\n'+thumbs.outputFiles[0].text+'\n'+floors.outputFiles[0].text+'\n'+weather.outputFiles[0].text+'\n'+settings.outputFiles[0].text+'\n'+look.outputFiles[0].text+'\n'+household.outputFiles[0].text+'\n'+garage.outputFiles[0].text+'\nvar CaptainMobile=');
change('s_=(jy+', 's_=(jy+'+JSON.stringify(read('src/connect3.css'))+'+');
change('m===7?(0,a.jsx)(Ue,{data:h})','m===7?a.jsxs(a.Fragment,{children:[a.jsx(CaptainV3.Panel,{client:n}),a.jsx(Ue,{data:h})]})');
change('r&&e.hass?.user?.is_admin&&(0,W.jsx)(ue,{client:e})','r&&W.jsx(CaptainV3.Panel,{client:e}),r&&e.hass?.user?.is_admin&&(0,W.jsx)(ue,{client:e})');
change('shutter_captain/get_config','shutter_captain/public');
change('heating_captain/get','heating_captain/public');
change('Y=await Promise.race([e.call({type:C}),B])','Y=await Promise.race([C.endsWith("/public")?CaptainV3.refs(e,C.split("/")[0]):e.call({type:C}),B])');
change('l&&(l.current=j);let[Y,F]', 'CaptainV3.Twin.useRuntime(e,u==="3d");l&&(l.current=j);let[Y,F]');
change('"Captain Connect","Media"]','"Captain Connect","Media","Gebäudezwilling"]');
change('a.jsx("button",{onClick:()=>x(8),children:"Media"})','a.jsx("button",{onClick:()=>x(9),children:n.language?.startsWith("en")?"Building twin":"Gebäudezwilling"}),a.jsx("button",{onClick:()=>x(8),children:"Media"})');
change('m===8?a.jsx(CaptainMobile.Media','m===9?a.jsx(CaptainV3.Twin.Layers,{client:n,plan:t,setDoc:o}):m===8?a.jsx(CaptainMobile.Media');
// The head with the close button comes first in the room menu. Scenes, music and facts follow below it.
const more='L.jsx(CaptainBridge.LightScenes,{client:e,room:n},n.id),L.jsx(CaptainMobile.NowPlaying,{client:e,ids:c}),';
change(more+'(0,L.jsxs)("header"','(0,L.jsxs)("header"');
change('onClick:a,children:"\\u2715"})]})]}),(0,L.jsxs)("div",{className:"np-actions"','"aria-label":"Schlie\xDFen",onClick:a,children:"\\u2715"})]})]}),'+more+'L.jsx(CaptainV3.Twin.Facts,{client:e,room:n,plan:t}),(0,L.jsxs)("div",{className:"np-actions"');
change('(0,t.jsx)("button",{onClick:l,children:"Abbrechen"})]}),(0,t.jsx)("small"','(0,t.jsx)("button",{className:"np-x","aria-label":"Abbrechen",onClick:l,children:"\\u2715"})]}),(0,t.jsx)("small"');
// A thermostat that Heating Captain looks after is operated through Heating Captain.
change('function Ku({client:e,eid:t}){','function Ku(q){return L.jsx(CaptainV3.Heating.Thermostat,{...q,Plain:PlainThermostat})}function PlainThermostat({client:e,eid:t}){');
change('f=m=>l("climate","set_temperature",{temperature:Math.round(m/d)*d})','f=m=>CaptainV3.Heating.set(e,t,Math.round(m/d)*d).catch(()=>{})');
change('!n.area&&(0,L.jsx)("p",{className:"np-hint warn"','L.jsx(CaptainV3.Twin.RoomLight,{client:e,room:n},"light"+n.id),!n.area&&(0,L.jsx)("p",{className:"np-hint warn"');
change('let m=d.join(" ");m!==c.label.text', 'let twin=CaptainV3.Twin.paint(t,c,Uu);if(twin)d=[d[0],\'<span class="dt-live">\'+twin+"</span>",c.alert?"⚠":""];let m=d.join(" ");m!==c.label.text');
change('!e.connected&&!e.demo&&(0,$.jsx)("div",{className:"np-offline"','$.jsx(CaptainV3.Shutters.Note,{client:e},"note"),!e.connected&&!e.demo&&(0,$.jsx)("div",{className:"np-offline"');
change('return this.hass.callService(t,n,a,o).catch','return CaptainV3.Twin.route(this,t,n,a,o).then(([domain,service,to,note])=>(note&&CaptainV3.Shutters.say(this,note),this.hass.callService(domain,service,a,to||o)),i=>{throw CaptainV3.Shutters.say(this,i.message),i}).catch');
change('let d=a[c.cover],f=this.settings.tablet?CaptainWindows.read(r,d):','let d=CaptainV3.Render.readBlind(T,this,r,a[c.cover]),f=this.settings.tablet?CaptainWindows.read(r,d):');
change('CaptainWindows.move(t,a,t.blind.visible)','CaptainWindows.move(t,a,t.blind.visible),CaptainV3.Render.blades(t)');
change('o.blind&&o.blindTarget!=null','i=CaptainV3.Render.animate(o,t)||i,o.blind&&o.blindTarget!=null');
change('o.sash&&(o.tilt,o.sash.rotation.x=-.18*o.cur)','o.sash&&CaptainV3.Render.sash(o)');
change('r.target=isNaN(d)?u?1:0:Math.max(0,Math.min(90,d))/10.3','const windowState=t.twinById?.get(c.entity)?.["window.state"]?.value??p?.state;r.swing=windowState==="open"&&isNaN(d);r.target=isNaN(d)?["open","tilted"].includes(windowState)||u?1:0:Math.max(0,Math.min(90,d))/10.3;CaptainV3.Render.sash(r)');
change('pos:r.pos,color:d,bri:u.bri','pos:r.pos,color:d,bri:CaptainV3.Render.brightness(r.plan,c,u.bri)');
change('pos:y,color:b,bri:h.bri','pos:y,color:b,bri:CaptainV3.Render.brightness(r.plan,c.entity,h.bri)');
change('s_=(jy+', 's_=(jy+'+JSON.stringify(read('src/twin.css'))+'+');
change('r&&W.jsx(CaptainV3.Panel,{client:e}),','r&&W.jsx(CaptainV3.Panel,{client:e}),r&&W.jsxs("details",{children:[W.jsx("summary",{children:e.language?.startsWith("en")?"Building twin":"Gebäudezwilling"}),W.jsx(CaptainV3.Twin.Layers,{client:e,plan:n,setDoc:t})]}),');
change('this.enabled("heat")&&this._buildFloorLoops()','this._buildFloorLoops()');
change('o.line.material.opacity=i&&this.enabled("heat")?.9:0,o.heating=i','const circuit=o.e.plan.twin?.circuits?.[o.e.room.id],act=n.states[circuit],demand=n.twinFeed?.get(o.e.room.area)?.find(x=>x.key==="heating.circuit"&&x.kind!=="requested"&&(!x.entity||n.states[x.entity]));if(circuit)i=act?.state==="on"||act?.attributes.hvac_action==="heating";if(demand)i=[true,"on","heating"].includes(demand.value);const visible=this.enabled("heat")||n.twinLayers?.includes("heat");o.line.material.opacity=visible?(i?.9:.15):0,o.heating=visible&&i');
change('entitiesOfArea(t){if(!t)return[];let n=[];for(let a in this.states){if(this._entityArea[a]!==t)continue;let o=this._entityReg&&this._entityReg[a];o&&(o.hidden_by||o.disabled_by||o.entity_category)||n.push(a)}return n.sort()}','entitiesOfArea(t){if(!t)return[];if(this._indexVersion!==this.version||!this._areaCache){this._indexVersion=this.version;this._areaCache=new Map;for(const id in this.states){const area=this._entityArea[id],reg=this._entityReg?.[id];if(!area||reg?.hidden_by||reg?.disabled_by||reg?.entity_category)continue;if(!this._areaCache.has(area))this._areaCache.set(area,[]);this._areaCache.get(area).push(id)}}return [...this._areaCache.get(t)||[]].sort()}');
change('q.download="fab3d-"','q.download="3d-captain-"');
change('style|design|fab3d style','style|design|3d captain style');
// Calendar and widgets of the tablet view. The tiles reuse the status chips (tv) and their settings.
change('s_=(jy+', 's_=(jy+'+JSON.stringify(read('src/board.css')+read('src/household.css')+read('src/cameras.css')+read('src/editor.css')+read('src/house.css')+read('src/lighting.css')+read('src/floors.css')+read('src/weather.css')+read('src/settings.css')+read('src/close.css'))+'+');
change('heat:ccView,toggle:ccToggle,view:f,panel:h})','heat:ccView,toggle:ccToggle,view:f,panel:h,board:{client:e,settings:ge,display:o.captainDisplay,Chips:tv,press:ov,value:He,save:patch=>i(d=>({...d,settings:{...d.settings,...patch}}))}})');
change('toggle:s,view:M,panel:p}){','toggle:s,view:M,panel:p,board}){');
change('"Media","Gebäudezwilling"]','"Media","Gebäudezwilling","Kalender","Chips & Widgets","Favoriten","Kameras","Hausmodus"]');
change('"M6 6L18 18 M6 18L18 6"],ee=','"M6 6L18 18 M6 18L18 6","M12 3L14.8 8.8L21 9.7L16.5 14L17.6 20.3L12 17.3L6.4 20.3L7.5 14L3 9.7L9.2 8.8Z","M3 7H15V17H3Z M15 11L21 8V16L15 13"],ee=');
change('(0,a.jsx)("span",{style:{flex:1}}),K&&','a.jsx(CaptainBoard.Strip,{...board,view:e.view,now:e.now,busy:!!p||showBlinds,calendar:()=>x(10),house:()=>x(14)}),K&&');
change('[...ge.slice(0,4),ge[8]].map((l,k)=>(0,a.jsxs)("button",{"aria-label":l,"aria-pressed":m===(k===4?8:k),onClick:()=>k?x(k===4?8:k):O(),children:[k===4?','[0,1,2,3,8,...(CaptainBoard.showCameras(n,board.settings)?[13]:[]),...(CaptainBoard.showFavorites(board.settings)?[12]:[])].map((id,k,_,l=ge[id])=>(0,a.jsxs)("button",{"aria-label":l,"aria-pressed":m===id,onClick:()=>id?x(id):O(),children:[id===13?ee(8):id===12?ee(7):id===8?');
change('!ye&&(0,a.jsxs)("div",{className:"tc-time",children:[','!p&&!showBlinds&&a.jsx(CaptainBoard.Board,{...board,view:e.view,now:e.now,calendar:()=>x(10)}),!ye&&(0,a.jsxs)("button",{className:"tc-time","aria-haspopup":"dialog",title:CaptainBoard.label(n),onClick:()=>x(10),children:[');
change('m===9?a.jsx(CaptainV3.Twin.Layers','m===14?a.jsx(CaptainBoard.House,{client:n,may:CaptainBoard.mayEdit(n)}):m===13?a.jsx(CaptainBoard.Cameras,board):m===12?a.jsx(CaptainBoard.Favorites,board):m===10?a.jsx(CaptainBoard.Calendar,{...board,now:e.now}):m===11?a.jsx(CaptainBoard.Widgets,board):m===9?a.jsx(CaptainV3.Twin.Layers');
// Scenes of Light Captain for the whole home stand above the lights.
change('we.length===0&&(0,a.jsx)("p",','m===1&&a.jsx(CaptainV3.Twin.HomeLight,{client:n}),we.length===0&&(0,a.jsx)("p",');
change('a.jsx("button",{onClick:()=>x(8),children:"Media"})','a.jsx("button",{onClick:()=>x(10),children:n.language?.startsWith("en")?"Calendar":"Kalender"}),a.jsx("button",{onClick:()=>x(13),children:n.language?.startsWith("en")?"Cameras":"Kameras"}),a.jsx("button",{onClick:()=>x(12),children:n.language?.startsWith("en")?"Favourites":"Favoriten"}),a.jsx("button",{onClick:()=>x(11),children:"Chips & Widgets"}),a.jsx("button",{onClick:()=>x(8),children:"Media"})');
// Status, automation and connections open from the menu. The dialog stays mounted, only its button is hidden.
change('v&&(0,a.jsxs)("button",{className:"tc-status",onClick:()=>x(7),children:[(0,a.jsx)("i",{}),Ne(h)]}),','');
change('(0,a.jsx)("b",{children:Ne(h)})]}),(0,a.jsx)("small",{children:"Darstellung"})','(0,a.jsx)("b",{children:Ne(h)})]}),a.jsxs("button",{onClick:()=>{const el=oe.current.querySelector(".cc-trigger");N();el.click()},children:["Verbundene Plugins ",a.jsx("b",{children:oe.current?.querySelector(".cc-trigger span")?.textContent})]}),(0,a.jsx)("small",{children:"Darstellung"})');
change('cc&&L.jsx(CaptainBridge.Connect,cc),','');
// House mode is the first entry of the menu.
change('(0,a.jsxs)(a.Fragment,{children:[v&&(0,a.jsxs)("button",{onClick:()=>x(7),','(0,a.jsxs)(a.Fragment,{children:[a.jsx(CaptainBoard.HouseEntry,{client:n,open:()=>x(14)}),v&&(0,a.jsxs)("button",{onClick:()=>x(7),');
// The classic view is gone from the panel. Devices that stored it fall back to automatic.
change('plan:"Raumplan",classic:"Klassisch"}','plan:"Raumplan"}');
change('n&&t!=="classic"?t==="auto"','n?t==="auto"');
change(',(0,a.jsx)("button",{onClick:()=>{e.choose("classic"),O()},children:"Klassische Ansicht"})','');
// Extensions are a panel of the settings instead of a page of their own.
change('(0,a.jsx)("button",{onClick:()=>{N(),g("ext")},children:"Erweiterungen"}),','');
change(',(0,L.jsxs)("button",{className:a==="ext"?"sel":"",onClick:()=>o("ext"),title:"Erweiterungen",children:["\\u2726 ",(0,L.jsx)("span",{className:"fx-tablbl",children:"Erweiterungen"})]})','');
change('function iv({doc:e,','function iv({onModules,doc:e,');
change('onClick:()=>openManager(true),children:"Geräte & Entitäten"}),','onClick:()=>openManager(true),children:"Geräte & Entitäten"}),C.jsx("button",{className:"cv-open",onClick:onModules,children:"Erweiterungen"}),');
change('h==="settings"&&(0,$.jsx)(iv,{','h==="extensions"&&$.jsx(ox,{settings:ut,setSettings:sn,client:e,onClose:()=>b(null),back:()=>b("settings"),open:D=>D==="timetravel"?(b(null),Dt(!0)):b(D==="cockpit"?"camwall":D)}),h==="settings"&&(0,$.jsx)(iv,{onModules:()=>b("extensions"),');
change('function ox({settings:e,setSettings:t,client:n,onClose:a}){','function ox({settings:e,setSettings:t,client:n,onClose:a,back,open}){');
change('(0,z.jsx)("h2",{children:"\\u{1F9E9} Module"})','back&&z.jsx("button",{className:"cx-back",onClick:back,children:"‹ Einstellungen"}),(0,z.jsx)("h2",{children:"Erweiterungen"})');
change('o[m]!==!1&&["cockpit","weather",','open&&o[m]!==!1&&["cockpit","energy","sound","car","household","heat","timetravel"].includes(m)&&z.jsx("button",{className:"np-linkbtn cx-open",onClick:()=>open(m),children:"Öffnen"}),o[m]!==!1&&["cockpit","weather",');
change('className:"fx-cbtn fx-chipcfg",children:[','className:"fx-cbtn fx-chipcfg",children:[(0,C.jsxs)("label",{children:["Platz",(0,C.jsxs)("select",{value:w.place||"top",onChange:U=>A("place",U.target.value),children:[(0,C.jsx)("option",{value:"top",children:"Oben am Bildschirm"}),(0,C.jsx)("option",{value:"clock",children:"Bei der Uhr"}),(0,C.jsx)("option",{value:"favorites",children:"Unter Favoriten"})]})]}),');
change('(0,C.jsx)("h3",{children:"\\u2B50 Favoriten"}),','(0,C.jsx)("h3",{children:"\\u2B50 Favoriten"}),(0,C.jsxs)("label",{className:"np-check",children:[(0,C.jsx)("input",{type:"checkbox",checked:CaptainBoard.showFavorites(d),onChange:w=>f("favoritesMenu",w.target.checked)})," Favoriten in der Menüleiste zeigen"]}),');
// The editor and its 3D preview use the same view as the main screen.
change('tc tc-"+tcUI.view+" ":"")+"np-app','tc tc-"+tcUI.view+" ":tcUI.view&&u==="editor"?"te te-"+tcUI.view+" ":"")+"np-app');
change('jsx)(Bh,{doc:o,setDoc:i,client:e,onClose:()=>d("3d"),toast:j,store:t,onArrange:()=>','jsx)(Bh,{doc:o,setDoc:i,client:e,look:tcUI.view?{settings:ge,style:uo}:null,onClose:()=>d("3d"),toast:j,store:t,onArrange:tcUI.view?null:()=>');
change('function Bh({doc:e,','function Bh({look,doc:e,');
change('({...e.settings,showLabels:!0,sunPath:!1,quality:"medium",roofInHouseView:!0,explode:!1,floorCards:!1,badges:!1,compass:!1,zoomStyle:""}),[e.settings])','({...look?look.settings:e.settings,showLabels:!0,sunPath:!1,quality:"medium",roofInHouseView:!look||e.settings?.editorRoof===!0,explode:!1,floorCards:!1,badges:!1,compass:!1,zoomStyle:""}),[look?look.settings:e.settings,e.settings?.editorRoof])');
change('settings:q,style:Rr,view:zr','settings:q,style:look?look.style:Rr,view:zr');
change('(0,N.jsx)(Hh,{compact:!0,settings:e.settings,setStyle:D,onEdit:$o})','!look&&(0,N.jsx)(Hh,{compact:!0,settings:e.settings,setStyle:D,onEdit:$o})');
change('(0,N.jsx)(Hh,{settings:e.settings,setStyle:D,onEdit:$o})','look&&(0,N.jsx)("p",{className:"np-hint",children:"Gilt für Dashboard-Karten. Hier richtet sich das Aussehen nach der Tablet-Ansicht."}),(0,N.jsx)(Hh,{settings:e.settings,setStyle:D,onEdit:$o})');
// Furniture library: pictures of the real models; an open tool menu closes on any other choice.
change('function Tv({onPick:e,','var furnitureImage=(item,rect)=>(0,S.jsx)(CaptainThumbs.Thumb,{three:T,build:m1,Kit:vu,style:ra.homely,item,children:rect});function Tv({onPick:e,');
change('children:[(0,S.jsx)("svg",{viewBox:"-1.6 -1.6 3.2 3.2",children:(0,S.jsx)("rect",{x:-w.w/2/Math.max(w.w,w.d)*2.6,y:-w.d/2/Math.max(w.w,w.d)*2.6,width:w.w/Math.max(w.w,w.d)*2.6,height:w.d/Math.max(w.w,w.d)*2.6,rx:"0.08"})})','children:[furnitureImage({...w,kind:_},(0,S.jsx)("svg",{viewBox:"-1.6 -1.6 3.2 3.2",children:(0,S.jsx)("rect",{x:-w.w/2/Math.max(w.w,w.d)*2.6,y:-w.d/2/Math.max(w.w,w.d)*2.6,width:w.w/Math.max(w.w,w.d)*2.6,height:w.d/Math.max(w.w,w.d)*2.6,rx:"0.08"})}))');
change('children:[(0,S.jsx)("svg",{viewBox:"-1.6 -1.6 3.2 3.2",children:(0,S.jsx)("rect",{x:"-1.2",y:"-0.9",width:"2.4",height:"1.8",rx:"0.1"})})','children:[furnitureImage({kind:"block:"+_.id,items:_.items},(0,S.jsx)("svg",{viewBox:"-1.6 -1.6 3.2 3.2",children:(0,S.jsx)("rect",{x:"-1.2",y:"-0.9",width:"2.4",height:"1.8",rx:"0.1"})}))');
change('className:"np-editor fx-editor"+(W?"":" tools-closed"),','className:"np-editor fx-editor"+(W?"":" tools-closed"),onPointerDownCapture:x=>{U&&!x.target.closest(".fx-rel")&&K(null)},');
// Editing, setting up and changing is for administrators. Others keep viewing and operating; nothing they do is saved to the plan.
change('if(c.current){c.current=!1;return}if(n)return;','if(c.current){c.current=!1;return}if(n||!CaptainBoard.mayEdit(e))return;');
change('[u,d]=(0,ye.useState)("3d"),prefs=','may=CaptainBoard.mayEdit(rawClient),[u,setTab]=(0,ye.useState)("3d"),d=D=>setTab(may?D:"3d"),prefs=');
change('[h,b]=(0,ye.useState)(null),[y,v]=(0,ye.useState)(null),[g,k]','[h0,b]=(0,ye.useState)(null),h=!may&&["settings","extensions","designs","styleedit"].includes(h0)?null:h0,[y,v]=(0,ye.useState)(null),[g,k]');
change('Jo=u==="editor"&&!c&&','Jo=may&&u==="editor"&&!c&&');
change('Sr=u==="ext"&&!c&&','Sr=may&&u==="ext"&&!c&&');
change('save:patch=>i(d=>({...d,settings:{...d.settings,...patch}}))','save:may?patch=>i(d=>({...d,settings:{...d.settings,...patch}})):null');
change('tab:u,setTab:d,showTabs:!p,onSettings:()=>b(h==="settings"?null:"settings")','tab:u,setTab:d,showTabs:!p&&may,onSettings:may&&(()=>b(h==="settings"?null:"settings"))');
change('onViewBar:u==="3d"&&!c?','onViewBar:u==="3d"&&!c&&may?');
change('(0,L.jsx)("button",{className:"fx-round",title:"Einstellungen",onClick:s,','s&&(0,L.jsx)("button",{className:"fx-round",title:"Einstellungen",onClick:s,');
change('ua("designs",(0,$.jsx)("button"','may&&ua("designs",(0,$.jsx)("button"');
change('!c&&(0,$.jsx)("button",{className:"fx-round"+(Kn?" sel":"")','!c&&may&&(0,$.jsx)("button",{className:"fx-round"+(Kn?" sel":"")');
change('!c&&(0,$.jsx)("button",{className:"fx-round"+(hn?" sel":"")','!c&&may&&(0,$.jsx)("button",{className:"fx-round"+(hn?" sel":"")');
change('(0,$.jsx)("p",{children:"Zeichne dein Zuhause im Editor \\u2013 oder lege Etagen und R\\xE4ume direkt aus Home Assistant an."}),(0,$.jsx)("button"','(0,$.jsx)("p",{children:may?"Zeichne dein Zuhause im Editor \\u2013 oder lege Etagen und R\\xE4ume direkt aus Home Assistant an.":"Ein Administrator kann den Grundriss im Editor anlegen."}),may&&(0,$.jsx)("button"');
change('cal:zi(y),onCal:D=>Ri(y,D)','cal:zi(y),onCal:may?D=>Ri(y,D):null');
change('o&&l&&(0,ce.jsx)(e_,{cal:i,','o&&l&&(s||i)&&(0,ce.jsx)(e_,{cal:i,');
change('children:"Stelle im 3D antippen \\u2013 dort wird gesaugt"}):','children:"Stelle im 3D antippen \\u2013 dort wird gesaugt"}):!t?null:');
change('(0,ce.jsxs)("details",{className:"fx-vac-more",open:!i,children:[(0,ce.jsxs)("summary",{children:["Einmessen','t&&(0,ce.jsxs)("details",{className:"fx-vac-more",open:!i,children:[(0,ce.jsxs)("summary",{children:["Einmessen');
change('r&&f?.states&&(0,W.jsx)(fe,','r&&CaptainBoard.mayEdit(e)&&f?.states&&(0,W.jsx)(fe,');
change('a.jsx("button",{onClick:()=>x(11),','CaptainBoard.mayEdit(n)&&a.jsx("button",{onClick:()=>x(11),');
change('(0,a.jsx)("small",{children:"Einrichtung"}),(0,a.jsx)("button",{onClick:()=>{N(),g("editor")},children:"Editor"}),(0,a.jsx)("button",{onClick:()=>{N(),u()},children:"Einstellungen"})','CaptainBoard.mayEdit(n)&&(0,a.jsxs)(a.Fragment,{children:[(0,a.jsx)("small",{children:"Einrichtung"}),(0,a.jsx)("button",{onClick:()=>{N(),g("editor")},children:"Editor"}),(0,a.jsx)("button",{onClick:()=>{N(),u()},children:"Einstellungen"})]})');
// Home Assistant announces a save before it answers it. Wait for the answer, otherwise the own save reloads the plan and drops newer input.
change('async save(t,n={}){let a=!!n.backup','save(t,n={}){const run=this._save(t,n);this._saving=run.catch(()=>{});return run}async _save(t,n={}){let a=!!n.backup');
change('i=l=>{l.event==="updated"&&(l.rev===','i=async l=>{l.event==="updated"&&await this._saving;l.event==="updated"&&(l.rev===');
// Storeys: the tablet views show the chosen ones side by side; the 2D plan is fixed.
change('_explodeWanted(){let t=this.activePlan;return!!(','_explodeWanted(){let t=this.activePlan;return!this.settings?.tablet&&!!(');
change('_applyVisibility(){let t=this.view,n=this.activePlan','_applyVisibility(){if(CaptainFloors.arrange(this)){for(let i of this.roofGroups||[])i.visible=!1;return}let t=this.view,n=this.activePlan');
change('if(!a)return;let o=!n.site&&(n.mode==="room"','if(!a||CaptainFloors.frame(this,T,t))return;let o=!n.site&&(n.mode==="room"');
change('let l=this._fitSaved(o);return','let l=this._fitSaved(o);if(this.settings.tablet){const F=a.floors.find(x=>x.id===n.floorId);if(F){const[x,y,z]=CaptainFloors.offset(this,a.id,F);for(const p of[l.pos,l.target])p.add(fe(x,y-(F.elevation||0),z))}}return');
change('c=l.floor.elevation;i.set(fe(r.minX,c,r.minY),fe(r.maxX,c+1.2,r.maxY))','[cx,c,cz]=CaptainFloors.offset(this,a.id,l.floor);i.set(fe(r.minX+cx,c,r.minY+cz),fe(r.maxX+cx,c+1.2,r.maxY+cz))');
change('flyTo(t,n,a){if(','flyTo(t,n,a){if(this.settings?.tablet==="plan"&&!this.view.site)return;if(');
change('j.enableRotate=!0','j.enableRotate=a.tablet!=="plan"');
change('},[a.lockView])','},[a.lockView,a.tablet])');
change('||i>70)','||i>70&&!this.settings?.tablet)');
change('y.position.set(d,-.02,f)','(this.plate=y).position.set(d,-.02,f)');
change('u.level===s&&this._buildGarden(d,t)','(this.settings.tablet?u===CaptainFloors.ground(i):u.level===s)&&this._buildGarden(d,t)');
change('this._buildBadges(),this._applyVisibility()','this._buildBadges(),CaptainFloors.captions(this,T),this._applyVisibility()');
change('s&&this.rebuild(),this.container','(s||this._view!==a.tablet)&&this.rebuild(),this._view!==a.tablet&&(this._view=a.tablet,this._hasData&&this.frame(!0)),this.container');
change('view:f,panel:h,board:{client:e','view:f,show:mn,panel:h,board:{client:e');
change('view:M,panel:p,board}){','view:M,show,panel:p,board}){');
change('S.map((l,k)=>(0,a.jsxs)("button",{onClick:()=>be(l),children:[(0,a.jsx)("i",{children:k+1}),l.name,(0,a.jsx)("b",{children:Te(n,l)})]},l.id))','CaptainFloors.groups(t,M,S).map(g=>a.jsxs(E.Fragment,{children:[g.name&&a.jsx("h4",{children:g.name}),g.rooms.map(l=>(0,a.jsxs)("button",{onClick:()=>be(l),children:[(0,a.jsx)("i",{children:S.indexOf(l)+1}),l.name,(0,a.jsx)("b",{children:Te(n,l)})]},l.id))]},g.id))');
change('w&&!p&&!showBlinds&&a.jsx(CaptainMobile.Temperatures,{client:n,rooms:S','a.jsx("div",{hidden:!!p,style:{display:p?"none":"contents"},children:a.jsx(CaptainFloors.Switch,{plan:t,view:M,show,en:n.language?.startsWith("en")})}),w&&!p&&!showBlinds&&a.jsx(CaptainMobile.Temperatures,{client:n,rooms:CaptainFloors.visible(t,M,S)');
change('t.floors.map(l=>(0,a.jsxs)("button",{onClick:()=>{c(l),N()}','CaptainFloors.floors(t).length>1&&CaptainFloors.floors(t).map(l=>(0,a.jsxs)("button",{onClick:()=>{CaptainFloors.pick(t,[l.id],show),N()}');
change('children:[l.name,k.note&&','children:[l.name,CaptainFloors.tag(t,l)&&a.jsx("small",{children:CaptainFloors.tag(t,l)}),k.note&&');
// The preview beside the 2D editor stays a movable 3D picture.
change('({...look?look.settings:e.settings,showLabels:!0','({...look?{...look.settings,tablet:look.settings.tablet==="plan"?"day":look.settings.tablet}:e.settings,showLabels:!0');
change('.tc .np-labels>:not(.np-room-label):not(.alert):not(.tc-position),','.tc .np-labels>:not(.np-room-label):not(.alert):not(.tc-position):not(.np-floorname),');
// Weather: quiet sky behind the house in the 3D views, sheet behind the outdoor temperature.
change('this.scene.background&&(this.scene.background.needsUpdate=!0)}_planGroup','this.scene.background&&(this.scene.background.needsUpdate=!0);this._weather&&(this._weather.key="");CaptainWeather.paint(this,T)}_planGroup');
// Evening lamps fall off more gently, so a wall right next to a lamp is no longer burnt out.
change('c.decay=2,c.intensity=u.bri*(this.settings.tablet==="night"?13:','c.decay=this.settings.tablet?1.25:2,c.intensity=u.bri*(this.settings.tablet==="night"?5.6:this.settings.tablet?1.5:');
change('c.visible=!1,c.intensity=0','c.visible=CaptainLook.keep(this,p,r.length),c.intensity=0');
change('updateStates(){let t=this.client;if(!t||!this.style)return;','updateStates(){let t=this.client;if(!t||!this.style)return;CaptainWeather.paint(this,T);');
change('this.camera.aspect=t/n,this.camera.updateProjectionMatrix(),','this.camera.aspect=t/n,this.camera.updateProjectionMatrix(),CaptainWeather.paint(this,T),');
change('_updateWeather(){let t=this.weather;if(!t)return;','_updateWeather(){let t=this.weather;if(!t)return;if(this.sc.settings.tablet){for(let o of[t.rain,t.snow,t.moon,...t.clouds])o.visible=!1;t.active=t.lightning=!1;return}');
change('(0,a.jsxs)("span",{className:"tc-weather",children:[K.attributes.temperature," ",K.attributes.temperature_unit||"\\xB0C"," au\\xDFen"]})','a.jsx(CaptainWeather.Chip,{client:board.client,settings:board.settings,open:()=>x(15)})');
change(',K&&a.jsx(CaptainWeather',',a.jsx(CaptainWeather');
change('m===14?a.jsx(CaptainBoard.House,','m===15?a.jsx(CaptainWeather.Sheet,{...board,now:e.now}):m===14?a.jsx(CaptainBoard.House,');
change('"Kameras","Hausmodus"]','"Kameras","Hausmodus","Wetter"]');
change('a.jsx("button",{onClick:()=>x(10),children:n.language?.startsWith("en")?"Calendar":"Kalender"})','a.jsx("button",{onClick:()=>x(15),children:CaptainWeather.title(n)}),a.jsx("button",{onClick:()=>x(10),children:n.language?.startsWith("en")?"Calendar":"Kalender"})');
// More furniture and everyday objects.
change('}var Bt={sofa:','}'+furniture.outputFiles[0].text+'\nvar Bt={sofa:');
change('group:"Au\\xDFen",entity:"lawn_mower"}}','group:"Au\\xDFen",entity:"lawn_mower"},...CaptainFurniture.defs}');
// Settings: the tablet views have a page of their own with options that work there. The flight from space is gone everywhere.
change('h==="settings"&&(0,$.jsx)(iv,{','h==="settings"&&(0,$.jsx)(tcUI.view?CaptainSettings.Page:iv,{Manager:CaptainVisibility.Manager,favorites:CaptainBoard.showFavorites(o.settings),openSheet:D=>{b(null);tcSheet.current?.(D)},');
change('tcUI=CaptainBridge.useTablet(e,a==="panel"&&!p&&!c)','tcSheet=(0,ye.useRef)(null),tcUI=CaptainBridge.useTablet(e,a==="panel"&&!p&&!c,o.settings)');
change('function Ye(e,n){','function Ye(e,n,own){');
change('let u=c==="below_horizon"||','let u=CaptainSettings.evening(own,o)??(c==="below_horizon"||');
change('(o.getHours()<7||o.getHours()>=19);return{mode:t','(o.getHours()<7||o.getHours()>=19));return{mode:t');
change('board:{client:e,settings:ge,','board:{sheet:tcSheet,client:e,settings:ge,');
change('let[m,x]=(0,E.useState)(0),v=!!n.hass?.user?.is_admin','let[m,x]=(0,E.useState)(0),v=!!n.hass?.user?.is_admin;board.sheet.current=x;let _v=0');
change('mn(Vs.current||{mode:"house",floorId:null,roomId:null})','tcSheet.current?.(0),mn(tcUI.view?CaptainSettings.start(ge,et,Vs.current):Vs.current||{mode:"house",floorId:null,roomId:null})');
change('Fo=Xy(o.settings&&o.settings.language,e)','Fo=(CaptainSettings.language(rawClient,o.settings?.language),Xy(o.settings&&o.settings.language,e))');
change('this.language=t.language||"de",a&&','this.language=this.captainLanguage||t.language||"de",a&&');
change('pu(Cn,e,ge.warn||{})','pu(Cn,e,{...ge.warn,weatherEntity:ge.addon?.weather?.entity})');
change('[e.version,Cn,ge.warn]','[e.version,Cn,ge.warn,ge.addon]');
change('Object.entries(Hu).map(([m,h])=>(0,z.jsxs)("div",{className:"np-mod"','(open?CaptainSettings.modules(Hu,n):Object.entries(Hu)).map(([m,h])=>(0,z.jsxs)("div",{className:"np-mod"');
change('this.settings&&this.settings.flyIn&&!e._introShown&&','!1&&');
for(const [x,y] of [['(0,C.jsxs)("label",{className:"np-check",children:[(0,C.jsx)("input",{type:"checkbox",checked:!!d.flyIn','),w.mode==="color"&&'],['(0,S.jsxs)("label",{className:"np-check",children:[(0,S.jsx)("input",{type:"checkbox",checked:!!o.flyIn','),(0,S.jsx)("h4",{children:"Bodenplatte"})']]){
 const from=js.indexOf(x),to=js.indexOf(y,from);
 if(from<0||to<0||to-from>700)throw Error('flyIn');
 js=js.slice(0,from)+'null'+js.slice(to+1);
}
change('"Fenster seit "+Math.round(m)+" min offen','"Fenster seit "+(m<120?Math.round(m)+" min":m<2880?Math.round(m/60)+" Stunden":Math.round(m/1440)+" Tagen")+" offen');
for(const [x,y] of [['Lege sie unter \\u{1F9E9} Module \\u2192','Lege sie in den Einstellungen fest, unter Erweiterungen \\u2192'],['Lege unter \\u{1F9E9} Module \\u2192 Auto Pro die','Lege in den Einstellungen unter Erweiterungen \\u2192 Auto Pro die'],['und unter \\u{1F9E9} Module \\u2192','und in den Einstellungen unter Erweiterungen \\u2192'],['under \\u{1F9E9} Modules \\u2192','in the settings under Extensions \\u2192']])js=js.split(x).join(y);
if(js.includes('\\u{1F9E9} Module'))throw Error('Module');
change('b(D==="cockpit"?"camwall":D)','D==="cockpit"&&tcUI.view?(b(null),tcSheet.current?.(13)):b(D==="cockpit"?"camwall":D)');
change('r.sprite.scale.setScalar(1+h.bri*1.5)','r.sprite.scale.setScalar((1+h.bri*1.5)*(u.halo??1)||.001)');
change('default:a.box(o,s,r,l,0,0,0,"base")}','default:CaptainFurniture.build(a,o,t,de,i,p)||a.box(o,s,r,l,0,0,0,"base")}');
change('"shelf","dishwasher"]','"shelf","dishwasher","console_table","display_cabinet","cube_shelf","bar_cabinet","wall_cabinet","base_cabinet","tall_cabinet","kitchen_sink","sliding_wardrobe","open_wardrobe","chest","changing_table","shoe_cabinet","bathroom_cabinet","broom_cabinet","office_cabinet","toy_shelf"]');
change('(w.name+" "+_).toLowerCase()','(w.name+" "+_+" "+(w.tags||"")+" "+w.group).toLowerCase()');
js=js.replaceAll('Captain Connect 2.0','Captain Connect');
change('br="1.25.0"','br="'+version+'"');
// Events below the date and the level of the picture in the menu, both for the tablet views.
change('month:"long"})})]}),ye&&(!p||p==="room")','month:"long"})}),a.jsx(CaptainBoard.Agenda,{client:n,settings:board.settings,display:board.display,now:e.now,view:e.view})]}),ye&&(!p||p==="room")');
change('board:{sheet:tcSheet,','board:{sheet:tcSheet,perf:{value:qs||o.settings.quality||"auto",set:Mi},');
change('"Hausmodus","Wetter"]','"Hausmodus","Wetter","Leistung"]');
change('m===15?a.jsx(','m===16?a.jsx(CaptainBoard.Level,board):m===15?a.jsx(');
// Bins, mailboxes, washing machine and dryer: labels in the house, a list in the menu and their own form in the editor.
change('case"bin":a.box(o,s,r-.05,l,0,0,0,"dark",p),a.box(o,s+.03,.05,l+.03,0,r-.05,0,"dark",p);break;','');
{const from=js.indexOf('case"mailbox":{a.box('),to=js.indexOf('case"garden_table":',from);if(from<0||to-from>500||to<from)throw Error('mailbox');js=js.slice(0,from)+js.slice(to)}
change('this.addons.update(),','this.addons.update(),CaptainHousehold.paint(this,T),');
change('(r==="bin"||r==="mailbox"||r==="plant"||l.timeEntity)&&','(r==="plant"||l.timeEntity&&!CaptainHousehold.sort(r))&&');
change('n.kind==="furniture"&&n.f.entity&&we(n.f.entity)==="sensor"','n.kind==="furniture"&&n.f.entity&&!CaptainHousehold.sort(n.f.kind)&&we(n.f.entity)==="sensor"');
change(':not(.tc-position):not(.np-floorname)',':not(.tc-position):not(.np-floorname):not(.hh-label)');
// The choice of the home closes with a tap beside it or Escape, also on a tablet without a mouse
change('f=e.find(m=>m.id===t)||e[0];return(0,L.jsxs)("header",{className:"fx-top"','f=e.find(m=>m.id===t)||e[0],pickRef=(0,pn.useRef)(null);(0,pn.useEffect)(()=>{if(!u)return;const away=ev=>{ev.composedPath().includes(pickRef.current)||d(!1)},key=ev=>{ev.key==="Escape"&&d(!1)};window.addEventListener("pointerdown",away,!0);window.addEventListener("keydown",key,!0);return()=>{window.removeEventListener("pointerdown",away,!0);window.removeEventListener("keydown",key,!0)}},[u]);return(0,L.jsxs)("header",{className:"fx-top"');
change('className:"fx-planpick",children:[(0,L.jsxs)("button",{onClick:()=>d(!u),','className:"fx-planpick",ref:pickRef,children:[(0,L.jsxs)("button",{onClick:()=>d(!u),"aria-expanded":u,');
change('className:"fx-pop",onMouseLeave:()=>d(!1),','className:"fx-pop",');
change('"Wetter","Leistung"]','"Wetter","Leistung","Haushalt"]');
change('m===16?a.jsx(','m===17?a.jsx(CaptainHousehold.Sheet,{client:n,plan:t}):m===16?a.jsx(');
change('a.jsx(CaptainBoard.Strip,','a.jsx(CaptainHousehold.Open,{open:()=>x(17)}),a.jsx(CaptainBoard.Strip,');
change('a.jsx("button",{onClick:()=>x(10),children:n.language?.startsWith("en")?"Calendar":"Kalender"})','CaptainHousehold.has(t)&&a.jsx("button",{onClick:()=>x(17),children:CaptainHousehold.title(n)}),a.jsx("button",{onClick:()=>x(10),children:n.language?.startsWith("en")?"Calendar":"Kalender"})');
{const from=js.indexOf('(0,z.jsx)("h3",{children:"M\\xFCll"})'),to=js.indexOf('(0,z.jsx)("h3",{children:"Pflanzen"})',from);if(from<0||to<from||to-from>2200)throw Error('household panel');js=js.slice(0,from)+'z.jsx(CaptainHousehold.List,{client:e,plans:t}),'+js.slice(to)}
change('t.entity&&(0,S.jsx)(wv,{o:t,patch:a}),(0,S.jsxs)("div",{className:"np-grid3",children:[(0,S.jsx)(De,{label:"Breite"','CaptainHousehold.sort(t.kind)?S.jsx(CaptainHousehold.Form,{client:n,o:t,patch:a},t.id):t.entity&&(0,S.jsx)(wv,{o:t,patch:a}),(0,S.jsxs)("div",{className:"np-grid3",children:[(0,S.jsx)(De,{label:"Breite"');
change('(0,S.jsx)(Pe,{client:n,label:f.entity?"Live-Entit','!CaptainHousehold.sort(t.kind)&&(0,S.jsx)(Pe,{client:n,label:f.entity?"Live-Entit');
change('we(t.entity)==="sensor"&&(0,S.jsx)(De,{label:"L','!CaptainHousehold.sort(t.kind)&&we(t.entity)==="sensor"&&(0,S.jsx)(De,{label:"L');
change('["switch","input_boolean","light","fan"].includes(we(t.entity))&&(0,S.jsxs)(S.Fragment','!CaptainHousehold.sort(t.kind)&&["switch","input_boolean","light","fan"].includes(we(t.entity))&&(0,S.jsxs)(S.Fragment');
change('(0,S.jsxs)("label",{children:["Farbe / Stoff"','!["bin","mail"].includes(CaptainHousehold.sort(t.kind))&&(0,S.jsxs)("label",{children:["Farbe / Stoff"');
change('(0,S.jsxs)("label",{children:["Holz (auch Arbeitsplatte)"','!["bin","mail"].includes(CaptainHousehold.sort(t.kind))&&(0,S.jsxs)("label",{children:["Holz (auch Arbeitsplatte)"');
change('(e.kind==="bin"||e.kind==="plant"||e.kind==="mailbox"||e.timeEntity)&&','(e.kind==="plant"||e.timeEntity&&!CaptainHousehold.sort(e.kind))&&');
change('e.kind==="bin"&&(0,S.jsxs)(S.Fragment','!1&&(0,S.jsxs)(S.Fragment');
change('["washer","dryer","dishwasher","printer_3d"','!CaptainHousehold.sort(e.kind)&&["washer","dryer","dishwasher","printer_3d"');
change('||!m.entity||we(m.entity)!=="sensor")continue;let h=','||!m.entity)continue;let h=');
change('y=h>(m.threshold??5);l.current["run:"+m.id]=y,b===!0&&!y&&(','y=CaptainHousehold.running(e,m,l.current["run:"+m.id]);l.current["run:"+m.id]=y,b===!0&&y===!1&&(!a.current?.settings?.tablet&&');
change('o.el.style.display="",o.el.style.transform=`translate(-50%,-50%) translate(${(a.x+1)/2*t}px, ${(1-a.y)/2*n}px)`}','o.el.style.display="",o.el.style.transform=`translate(-50%,-50%) translate(${(a.x+1)/2*t}px, ${(1-a.y)/2*n}px)`}CaptainHousehold.place(this)');
change('s=a.filter(r=>r.timeEntity&&e.states[r.timeEntity])','s=a.filter(r=>r.timeEntity&&e.states[r.timeEntity]&&!CaptainHousehold.sort(r.kind))');

change('children:["Tablet-Ansicht ",(0,a.jsx)("b",{children:te[e.mode]})]}),','children:["Tablet-Ansicht ",(0,a.jsx)("b",{children:te[e.mode]})]}),a.jsxs("button",{onClick:()=>x(16),children:[CaptainBoard.levelTitle(n)," ",a.jsx("b",{children:CaptainBoard.levelTitle(n,board.perf.value)})]}),');
change('\\xC4ndern: Editor \\u2192 \\u2699 Plan \\u2192 Aussehen.','\\xC4ndern: Men\\xFC \\u2192 Leistung.');
change('Ohne Schatten, etwas geringere Aufl\\xF6sung, Himmel seltener neu gemalt','Schatten der Sonne, etwas geringere Aufl\\xF6sung, Himmel seltener neu gemalt');
// Cars, garages and carports (Cars.js, CarForm.jsx)
{const from=js.indexOf('case"car":{a.box('),to=js.indexOf('case"tree":',from);if(from<0||to<from||to-from>1200)throw Error('car');js=js.slice(0,from)+js.slice(to)}
change('case"carport":case"pergola_roof":','case"pergola_roof":');
change('a.box(o,.12,r-.15,.12,u,0,d,t.kind==="carport"?"metal":"wood")','a.box(o,.12,r-.15,.12,u,0,d,"wood")');
change('t.kind==="carport"?"dark":"glass"','"glass"');
change('this.enabled("car")&&r==="car"&&','this.enabled("car")&&CaptainFurniture.isCar(r)&&');
change('e.kind==="car"&&(0,S.jsxs)','CaptainFurniture.isCar(e.kind)&&(0,S.jsxs)');
change('let o=n.flatMap(c=>c.furniture).find(c=>c.kind==="car")||{}','let cars=n.flatMap(c=>c.furniture||[]).filter(c=>CaptainFurniture.isCar(c.kind)),o=cars.find(c=>c.car||c.entity)||cars[0]||{}');
change('u.whole&&(r.group.visible=f)','u.whole&&(r.group.visible=f||!c.entity),u.gates&&CaptainFurniture.gates(r,a,this.anims)');
change('else if(o.kind==="furniture"){let s=o.parts;if(','else if(o.kind==="furniture"){let s=o.parts;s.gates&&(i=CaptainFurniture.moveGates(o,t));if(');
change('if(mk.includes(X)){F.toggle(W)','if(mk.includes(X)&&!(j.type==="furniture"&&CaptainFurniture.careful(Ee.flatMap(se=>se.furniture||[]).find(se=>se.id===j.id)?.kind))){F.toggle(W)');
change('In(c.furniture).map(x=>(0,N.jsxs)("g",{"data-kind":x.kind','CaptainFurniture.order(In(c.furniture)).map(x=>(0,N.jsxs)("g",{"data-kind":x.kind');
change('CaptainHousehold.sort(t.kind)?S.jsx(CaptainHousehold.Form,','CaptainGarage.has(t.kind)?S.jsx(CaptainGarage.Form,{client:n,o:t,patch:a},t.id):CaptainHousehold.sort(t.kind)?S.jsx(CaptainHousehold.Form,');
js=js.replaceAll('!["bin","mail"].includes(CaptainHousehold.sort(t.kind))&&(0,S.jsxs)("label",{children:["','!CaptainGarage.has(t.kind)&&!["bin","mail"].includes(CaptainHousehold.sort(t.kind))&&(0,S.jsxs)("label",{children:["');
change('!CaptainHousehold.sort(t.kind)&&(0,S.jsx)(Pe,{client:n,label:f.entity?"Live-Entit','!CaptainFurniture.isGarage(t.kind)&&!CaptainHousehold.sort(t.kind)&&(0,S.jsx)(Pe,{client:n,label:f.entity?"Live-Entit');
change('.filter(_=>!n||_===n),y=(_,w)=>(!n||w.group===n)&&','.filter(_=>!n||_===n||n==="Au\\xDFen"&&_==="Auto & Garage"),y=(_,w)=>(!n||w.group===n||n==="Au\\xDFen"&&w.group==="Auto & Garage")&&');
// Phones: resolution by the size of the picture instead of one point per CSS pixel.
change('n.setPixelRatio(t==="low"?1:Math.min(window.devicePixelRatio||1,t==="medium"?1.25:2))','n.setPixelRatio(CaptainLook.sharp(t,this.container))');
change('antialias:t!=="low"','antialias:CaptainLook.smooth(t,this.container)');
change('this.renderer.setSize(t,n,!1),this.renderer.domElement.style.width=t+"px"','this.renderer.setPixelRatio(CaptainLook.sharp(this.quality,this.container)),this.renderer.setSize(t,n,!1),this.renderer.domElement.style.width=t+"px"');
// After a change of the level the lamps are lit at once, not only with the next message from Home Assistant.
change('this.quality=t,this._initRenderer(),this.rebuild())','this.quality=t,this._initRenderer(),this.rebuild(),this.client&&this.updateStates())');
// Finish of the tablet views (Look.js): surfaces, contact shading, shadows and reflections depending on the level of the device.
change('p=new de.Mesh(new de.BoxGeometry(Math.max(.001,n),Math.max(.001,a),Math.max(.001,o)),this.mat(r,c))','p=new de.Mesh(this.fine&&r!=="emissive"?CaptainLook.block(de,Math.max(.001,n),Math.max(.001,a),Math.max(.001,o),r,this.detail):new de.BoxGeometry(Math.max(.001,n),Math.max(.001,a),Math.max(.001,o)),this.mat(r,c))');
// Natural shapes: upholstery, foliage, basic furniture. The resting parts of one object are joined into few meshes.
change('new de.CylinderGeometry(n,a,o,c.seg||16)','new de.CylinderGeometry(n,a,o,c.seg||(this.fine?22:16))');
change('let r=new de.Mesh(new de.IcosahedronGeometry(n,l.detail??1),this.mat(s,l));','let r=this.fine&&s!=="emissive"?CaptainLook.ball(de,this,n,s,l):new de.Mesh(new de.IcosahedronGeometry(n,l.detail??1),this.mat(s,l));');
change('edges(t,n){if(!this.reg&&','edges(t,n){if(this.fine&&!this.lines||!this.reg&&');
change('switch(t.kind){case"sofa":case"armchair":{','switch(CaptainFurniture.natural(a,o,t,de,i,p)?"":t.kind){case"":break;case"sofa":case"armchair":{');
change('let i=Bt[o.kind]||{},{group:s,parts:l}=m1(this._kitAt(n,a,o.x,o.y),o)','let i=Bt[o.kind]||{},{group:s,parts:l}=CaptainLook.whole(this,de,m1(this._kitAt(n,a,o.x,o.y),o))');
// Walls: a light cut edge without drawn lines, skirting boards on the room side.
change('n.wallCap&&Math.abs(he-E)<.01&&((!this._capMat||this._capMat.userData.color!==n.wallCap)&&(this._capMat=new T.MeshStandardMaterial({color:n.wallCap,roughness:.9}),this._capMat.userData.color=n.wallCap,','n.wallCap&&Math.abs(he-E)<.01&&((!this._capMat||this._capMat.userData.color!==CaptainLook.cut(this,n))&&(this._capMat=new T.MeshStandardMaterial({color:CaptainLook.cut(this,n),roughness:.9}),this._capMat.userData.color=CaptainLook.cut(this,n),');
change('wt.add(Yn),','CaptainLook.skirting(this,T,d,wt,X,he-ne,ne,R,Y)||wt.add(Yn),');
change('this.settings.tablet?1.12+.65*Math.max(0,Math.min(1,c/50))','this.settings.tablet?CaptainLook.daylight(this)*(1.12+.65*Math.max(0,Math.min(1,c/50)))');
change('/mirror|solar|rug|tv|speaker|soundbar/','/mirror|solar|rug|tv|speaker|soundbar|plant|tree|bush|palm|monstera|cactus|lamp|stool|curtain|conifer/');
change('e.globalAlpha=/chair|table|desk/.test(t.kind)?.15:.38,e.shadowColor="#221911",e.shadowBlur=u*.16','e.globalAlpha=/chair|table|desk/.test(t.kind)?.1:.26,e.shadowColor="#221911",e.shadowBlur=u*.22');
change('"rgba(60,80,40,0.16)"','"rgba(60,80,40,0.05)"');
change('return this.mats.push(o),a&&(this.cache[a]=o),o}edgeMat(t)','return o.userData.role=t==="emissive"?"":t,this.mats.push(o),a&&(this.cache[a]=o),o}edgeMat(t)');
change('r={edgeMat:i,wallMat:s,extWallMat:l};return this.wallMatCache.set(n,r),r}','r={edgeMat:i,wallMat:s,extWallMat:l};return s.userData.role=l.userData.role="wall",this.wallMatCache.set(n,r),r}');
change('this.kits.set(n,new vu(this.style,this.mats,this.styleB?(a,o)=>this._reg(a,t||null,o,!1):null)),','(this.kits.set(n,new vu(this.style,this.mats,this.styleB?(a,o)=>this._reg(a,t||null,o,!1):null)),this.kits.get(n).fine=!!this.settings?.tablet,this.kits.get(n).lines=this.settings?.tablet==="plan",this.kits.get(n).detail=this.quality==="low"?0:1),');
change('n.opacity=Math.min(t.opacity,this._glassA??.2),this.glassMats.set(t.uuid,n)','n.opacity=Math.min(t.opacity,this._glassA??.2),CaptainLook.copied(this,t,n),this.glassMats.set(t.uuid,n)');
change('this.root.updateMatrixWorld(!0),this.addons.build(),this.dirty=!0}','this.root.updateMatrixWorld(!0),CaptainLook.apply(this,T),this.addons.build(),this.dirty=!0}');
change('this.composer&&this.bloom&&this.bloom.strength>.04?this.composer.render(n):this.renderer.render(this.scene,this.camera),this._updateLabels()','CaptainLook.frame(this,T)&&(this.composer&&this.bloom&&this.bloom.strength>.04?this.composer.render(n):this.renderer.render(this.scene,this.camera)),this._updateLabels()');
change('updateStates(){let t=this.client;if(!t||!this.style)return;','updateStates(){let t=this.client;if(!t||!this.style)return;CaptainLook.check(this);');
change('_applyVisibility(){if(','_applyVisibility(){CaptainLook.changed(this);if(');
change('p.mesh.castShadow=!u&&this.style.solid','p.mesh.castShadow!==(!u&&this.style.solid)&&(p.mesh.castShadow=!u&&this.style.solid,CaptainLook.changed(this))');
// Values of entities reach the room label as HTML. Everything that is not a fixed text has to be escaped.
change('<span class="mc-temp">Ist \'+h.value+\' · Soll \'+h.target+"</span>":"<span>"+h.value+"</span>"','<span class="mc-temp">Ist \'+Uu(h.value)+\' · Soll \'+Uu(h.target)+"</span>":"<span>"+Uu(h.value)+"</span>"');
change('"<span>"+He(t,b.entity_id)+"</span>"','"<span>"+Uu(He(t,b.entity_id))+"</span>"');
// What a service or the automatic camera shows is only for this screen. It never changes the stored plan or style.
change('doc:o,setDoc:i,cmdRef:s,toastRef:l,onDisconnect:r}){','doc:storedDoc,setDoc:storeDoc,cmdRef:s,toastRef:l,onDisconnect:r}){let[remote,setRemote]=(0,ye.useState)(null),shown=remote&&remote.base===storedDoc.activePlan&&storedDoc.plans.some(D=>D.id===remote.plan)?remote.plan:null,showPlan=D=>setRemote({plan:D,base:storedDoc.activePlan}),o=(0,ye.useMemo)(()=>shown?{...storedDoc,activePlan:shown}:storedDoc,[storedDoc,shown]),i=(0,ye.useCallback)(D=>{if(!shown)return storeDoc(D);let run=q=>typeof D==="function"?D(q):D;if(run(o).activePlan!==shown)setRemote(null);return storeDoc(q=>{let I=run({...q,activePlan:shown});return I.activePlan===shown?{...I,activePlan:q.activePlan}:I})},[o,shown,storeDoc]);');
change('let ln=(D,q)=>{let I=ae.current;I&&(D.planId!==o.activePlan&&!c&&i(ee=>({...ee,activePlan:D.planId}))','let ln=(D,q)=>{let I=ae.current;I&&(D.planId!==o.activePlan&&!c&&(q?showPlan(D.planId):i(ee=>({...ee,activePlan:D.planId})))');
change('Xs=D=>{b(null),D.planId!==o.activePlan&&!c&&i(q=>({...q,activePlan:D.planId}))','Xs=(D,far)=>{b(null),D.planId!==o.activePlan&&!c&&(far?showPlan(D.planId):i(q=>({...q,activePlan:D.planId})))');
change('Qo=async D=>{','Qo=async(D,far)=>{');
change('Xs({type:"room",planId:ee.p.id,room:ee.r})','Xs({type:"room",planId:ee.p.id,room:ee.r},far)');
change('Xs(Ge[0])','Xs(Ge[0],far)');
change('sn({...ut,style:Ce[0],autoStyle:!1})','far?kt(Ce[0]):sn({...ut,style:Ce[0],autoStyle:!1})');
change('if(D.cmd==="ask"){Qo(D.text);return}','if(D.cmd==="ask"){Qo(D.text,!0);return}');
change('q.id!==o.activePlan&&!c&&i(re=>({...re,activePlan:q.id}))','q.id!==o.activePlan&&!c&&showPlan(q.id)');
// English for the tablet views: words and patterns from src/english.js join the dictionary, dates follow the language.
const english=await import('./src/english.js');
change('Yo={"3D daneben"','Yo={'+JSON.stringify(english.words).slice(1,-1)+',"3D daneben"');
change("b5=[[/^","b5=["+english.patterns.map(([a,b])=>'['+new RegExp(a)+','+JSON.stringify(b)+']').join()+',[/^');
js=js.replaceAll('e.now.toLocaleDateString("de-DE",','e.now.toLocaleDateString(n.language||"de-DE",');
fs.writeFileSync(out+'frontend/version.json',JSON.stringify({version},null,2)+'\n');
fs.writeFileSync(out+'frontend/fab3d.js',js);
