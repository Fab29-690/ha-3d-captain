// Calendar, widgets, header and extensions of the tablet view.
// BOARD=use and BOARD=layout are independent and can run at the same time: BOARD=use CONNECT3=1 node test/tablet1231.mjs
import assert from 'node:assert/strict';
export async function check(p,panel){
 const shot=async name=>{await p.waitForTimeout(700);await p.screenshot({path:'test/'+name+'.png'})};
 const sheet=panel.locator('.tc-sheet');
 const setup=async()=>p.evaluate(()=>{
  const add=(id,state,attributes={})=>{window.__fixtures[id]={entity_id:id,state,attributes};window.__hass.entities[id]={entity_id:id}};
  add('calendar.family','off',{friendly_name:'Familie'});
  add('calendar.waste','off',{friendly_name:'Müll'});
  add('calendar.broken','off',{friendly_name:'Defekt'});
  add('calendar.offline','unavailable',{friendly_name:'Offline'});
  add('sensor.washer','45',{friendly_name:'Waschmaschine',unit_of_measurement:'%'});
  add('camera.live','idle',{friendly_name:'Eingang',supported_features:2});
  add('switch.coffee','off',{friendly_name:'Kaffeemaschine'});
  add('lock.front','locked',{friendly_name:'Haustür'});
  add('binary_sensor.mail','on',{friendly_name:'Post'});
  const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const now=new Date(),d=n=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+n);
  window.eventCalls=[];
  const h=window.__hass,call=h.callWS.bind(h);
  window.__hass={...h,entities:{...h.entities},async callWS(m){
   if(m.type!=='call_service')return call(m);
   window.eventCalls.push(m);
   const id=m.target.entity_id;
   if(id==='calendar.broken')throw Error('broken');
   const events=id==='calendar.family'?[{start:iso(d(0)),end:iso(d(3)),summary:'Besuch'},{start:new Date(+d(1)-120000).toISOString(),end:new Date(+d(1)-60000).toISOString(),summary:'<b>Zahnarzt</b>',location:'Praxis',description:'Karte mitnehmen'}]:[{start:iso(d(1)),end:iso(d(2)),summary:'Biotonne'}];
   return {response:{[id]:{events}}};
  }};
  window.__push();
 });
 await setup();
 const services=()=>p.evaluate(()=>window.__log.filter(x=>x.startsWith('svc:')));
 const menu=async name=>{await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name}).click()};
 const settings=()=>p.evaluate(()=>window.__store.doc.settings);

 if(process.env.BOARD==='layout')return layout();
 if(process.env.BOARD==='editor')return editor();
 if(process.env.BOARD==='cameras')return cams();
 if(process.env.BOARD==='guest')return guest();
 if(process.env.BOARD==='house')return (await import('./house.mjs')).house(p,panel);
 if(process.env.BOARD==='weather')return (await import('./weather.mjs')).weather(p,panel);
 if(process.env.BOARD==='floors')return (await import('./floors.mjs')).floors(p,panel);
 if(process.env.BOARD==='furniture')return (await import('./floors.mjs')).furniture(p,panel);
 if(process.env.BOARD==='lamps')return (await import('./lamps.mjs')).lamps(p,panel);
 if(process.env.BOARD==='cars')return (await import('./cars.mjs')).cars(p,panel);
 if(process.env.BOARD==='chips')return (await import('./chips.mjs')).chips(p,panel);
 if(process.env.BOARD==='shapes')return (await import('./shapes.mjs')).shapes(p,panel);
 if(process.env.BOARD==='roommenu')return (await import('./roommenu.mjs')).roommenu(p,panel);
 if(process.env.BOARD==='shutters')return (await import('./shutters.mjs')).shutters(p,panel);
 if(process.env.BOARD==='household')return (await import('./household.mjs')).household(p,panel);
 if(process.env.BOARD==='planmenu')return (await import('./planmenu.mjs')).planmenu(p,panel);
 if(process.env.BOARD==='dates')return (await import('./dates.mjs')).dates(p,panel);
 if(process.env.BOARD==='look')return (await import('./look.mjs')).look(p,panel);
 if(process.env.BOARD==='settings')return (await import('./settings.mjs')).settings(p,panel);
 if(process.env.BOARD==='light')return (await import('./lighting.mjs')).lighting(p,panel);
 // header
 assert.equal(await panel.locator('.tc-status:visible,.tc-head .cc-trigger:visible').count(),0);
 await panel.locator('.tc-head button[aria-label="Menü"]').click();
 const text=await panel.locator('.tc-sheet').innerText();
 assert.match(text,/Captain Connect\s*Testlauf/);assert.match(text,/Leistung\s*Automatisch/);assert.match(text,/Verbundene Plugins\s*4\/4/);assert.doesNotMatch(text,/Erweiterungen/);
 await shot('board-menu');
 await panel.locator('.tc-sheet').getByRole('button',{name:/Verbundene Plugins/}).click();
 await panel.locator('.cc-dialog[open]').getByText('Light Captain').first().waitFor();
 await panel.locator('.cc-dialog [aria-label="Schließen"]').click();

 // calendar
 await panel.locator('.tc-time').click();
 await sheet.locator('.tk-event',{hasText:'Besuch'}).waitFor();
 await sheet.getByText('<b>Zahnarzt</b>').click();
 await sheet.getByText('Karte mitnehmen').waitFor();
 assert.match(await sheet.locator('[role=alert]').innerText(),/Defekt/);
 await shot('board-calendar');
 await sheet.locator('.tk-pick summary').click();
 await sheet.locator('.tk-pick>label',{hasText:'Müll'}).locator('input').uncheck();
 await sheet.locator('.tk-pick>label',{hasText:'Defekt'}).locator('input').uncheck();
 await sheet.locator('.tk-pick>label',{hasText:'Offline'}).locator('input').uncheck();
 await sheet.getByRole('button',{name:'Nächste Termine'}).click();
 await sheet.locator('[role=alert]').waitFor({state:'detached'});
 await p.waitForTimeout(1500);
 assert.deepEqual((await settings()).calendar,{entities:['calendar.family'],show:'next'});
 const calls=await p.evaluate(()=>window.eventCalls);
 assert.ok(calls.length&&calls.every(c=>c.domain==='calendar'&&c.service==='get_events'&&c.return_response));
 assert.ok(!calls.some(c=>c.target.entity_id==='calendar.offline'));
 await sheet.getByRole('button',{name:'Nächster Monat'}).click();
 await sheet.getByRole('button',{name:'Heute',exact:true}).click();
 await p.keyboard.press('Escape');
 await panel.locator('.tc-time .tk-agenda',{hasText:'Besuch'}).waitFor();

 // widgets
 await menu('Chips & Widgets');
 for(const [kind,search,hit] of [['Anzeigen','wasch','sensor.washer'],['Steuern','kaffee','switch.coffee'],['Steuern','haust','lock.front'],['Meldung','post','binary_sensor.mail']]){
  await sheet.getByRole('button',{name:'＋ '+kind}).click();
  await sheet.locator('.tk-search input').fill(search);
  await sheet.locator('.tk-search button',{hasText:hit}).click();
 }
 await sheet.getByLabel('Name').fill('Post ist da');
 await shot('board-widgets');
 assert.equal(await sheet.getByLabel('Name').inputValue(),'Post ist da');
 await p.waitForFunction(()=>window.__store.doc.settings.statusChips?.[3]?.name==='Post ist da',null,{timeout:6000});
 assert.deepEqual((await settings()).statusChips.map(c=>[c.kind,c.entity,c.name]),[['value','sensor.washer',undefined],['control','switch.coffee',undefined],['control','lock.front',undefined],['warn','binary_sensor.mail','Post ist da']].map(r=>r.filter((x,i)=>i<2||x)).map(r=>r.length<3?[...r,undefined]:r));
 await sheet.getByLabel('Platz').selectOption('clock');
 await p.waitForFunction(()=>window.__store.doc.settings.statusChips?.[3]?.place==='clock',null,{timeout:6000});
 await p.keyboard.press('Escape');
 const board=panel.locator('.tk-strip');
 assert.equal(await board.locator('.fx-schip:not(.tk-more)').count(),3);
 assert.equal(await panel.locator('.tc-board .fx-schip').count(),1);
 await shot('board-chips');
 assert.deepEqual(await services(),[]);
 await board.locator('.fx-schip',{hasText:'Haustür'}).click();
 await board.getByText('Entriegeln?').waitFor();
 assert.deepEqual(await services(),[],'one tap must not unlock');
 await board.locator('.fx-schip',{hasText:'Kaffeemaschine'}).click();
 assert.equal((await services()).length,1);
 await p.evaluate(()=>{window.__fixtures['binary_sensor.mail']={...window.__fixtures['binary_sensor.mail'],state:'off'};window.__push()});
 await panel.locator('.tc-board').getByText('Post ist da').waitFor({state:'detached'});
 await p.evaluate(()=>{window.__fixtures['binary_sensor.mail']={...window.__fixtures['binary_sensor.mail'],state:'on'};window.__push()});

 // favourites: quick dial in a small side menu
 const nav=panel.locator('.tc-nav').getByRole('button',{name:'Favoriten'});
 assert.equal(await nav.count(),0);
 await menu('Favoriten');
 await sheet.getByText('Noch keine Favoriten').waitFor();
 await sheet.getByRole('button',{name:'Bearbeiten'}).click();
 for(const [kind,search,hit] of [['Gerät','kaffee','switch.coffee'],['Gerät','haust','lock.front'],['Gerät','wasch','sensor.washer'],['Button','haust','lock.front']]){
  await sheet.getByRole('button',{name:'＋ '+kind}).click();
  await sheet.locator('.tk-search input').fill(search);
  await sheet.locator('.tk-search button',{hasText:hit}).click();
 }
 await sheet.getByLabel('Name').fill('Tür auf');
 await p.waitForFunction(()=>window.__store.doc.settings.customButtons?.[0]?.name==='Tür auf',null,{timeout:6000});
 assert.deepEqual((await settings()).favorites,['switch.coffee','lock.front','sensor.washer']);
 await shot('board-favorites-edit');
 await sheet.getByRole('button',{name:'Fertig'}).click();
 await p.keyboard.press('Escape');
 await nav.click();
 const before=(await services()).length;
 for(const name of ['Haustür','Tür auf'])await sheet.locator('.tk-dial',{hasText:name}).click();
 await sheet.getByText('Noch einmal tippen').waitFor();
 assert.equal((await services()).length,before,'one tap must not unlock');
 await sheet.locator('.tk-dial',{hasText:'Kaffeemaschine'}).click();
 assert.equal((await services()).length,before+1);
 await shot('board-favorites');
 await sheet.getByRole('button',{name:'Bearbeiten'}).click();
 await sheet.getByRole('checkbox',{name:/Menüleiste/}).uncheck();
 await nav.waitFor({state:'detached'});
 await sheet.getByRole('checkbox',{name:/Menüleiste/}).check();
 await p.keyboard.press('Escape');

 await extensions();
 console.log('Header, calendar, widgets and extensions checked');

 async function layout(){
 await p.evaluate(()=>{const S=window.__store;S.doc={...S.doc,settings:{...S.doc.settings,favorites:['switch.coffee'],calendar:{next:true,entities:['calendar.family']},statusChips:[{kind:'value',entity:'sensor.washer'},{kind:'control',entity:'switch.coffee'},{kind:'warn',entity:'binary_sensor.mail',name:'Post ist da'},{kind:'control',entity:'lock.front',place:'clock'}]}};S.rev++;S.subs.forEach(cb=>cb({event:'updated',rev:S.rev}))});
 await panel.locator('.tc-time .tk-agenda',{hasText:'Besuch'}).waitFor();
 // layout: tiles overlap neither clock, menu nor header, in every view and size
 await p.evaluate(()=>{for(const id of ['#cardbox','#editorbox'])document.querySelector(id).style.display='none'});
 const bad=[];
 for(const view of ['day','night','plan'])for(const [w,h] of [[1280,800],[1280,744],[1024,768],[800,1280],[390,760],[844,390]]){
  await p.setViewportSize({width:w,height:h});
  await p.evaluate(([w,h])=>{Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'})},[w,h]);
  await p.waitForTimeout(150);
  await panel.locator('.tc-picker').click();
  await sheet.locator('.tc-choice').nth({day:1,night:2,plan:3}[view]).click();
  await p.waitForTimeout(350);
  const hit=await panel.evaluate(el=>{
   const r=el.shadowRoot,box=s=>{const e=r.querySelector(s);if(!e)return;const b=e.getBoundingClientRect();return b.width&&b.height?b:null};
   const out=[],seen=new Set([...r.querySelectorAll('.tk-strip .fx-schip:not(.tk-more),.tc-board .fx-schip')].filter(e=>e.getClientRects().length).map(e=>e.title));
   // The events stand below the date or, without the large clock, in a chip at the top. Never twice, never missing.
   const dates=[...r.querySelectorAll('.tk-agenda,.tk-next')].filter(e=>e.getClientRects().length);
   if(dates.length!==1&&!(innerWidth<=780&&innerHeight<=500))out.push('events '+dates.length);
   if(dates[0]?.matches('.tk-agenda'))seen.add('events');
   // What does not fit is counted on "+2" and opens with a tap.
   const more=r.querySelector('.tk-more'),waiting=more?.getClientRects().length?+more.textContent:0;
   if(seen.size+waiting!==5)out.push('tiles '+seen.size+' + '+waiting);
   for(const e of r.querySelectorAll('.tk-strip .fx-schip')){const b=e.getBoundingClientRect(),f=box('.tk-strip');if(b.width&&(b.left<f.left-1||b.right>f.right+1||b.left<0||b.right>innerWidth))out.push('cut off '+e.innerText)}
   for(const a of ['.tc-board','.tk-strip']){
    const b=box(a);if(!b||!r.querySelector(a+' .fx-schip'))continue;
    if(b.left<0||b.right>innerWidth||b.bottom>innerHeight||b.height<40)out.push(a+' frame '+JSON.stringify(b));
    const bar=box('.tc-nav');if(bar&&(bar.left<0||bar.right>innerWidth+1||bar.top<0))out.push('menu frame '+JSON.stringify(bar));
    for(const s of ['.tc-time','.tc-nav','.tc-menu-x','.tc-rooms','.tc-picker','.tc-logo']){const o=box(s);if(o&&b.left<o.right-1&&o.left<b.right-1&&b.top<o.bottom-1&&o.top<b.bottom-1)out.push(a+' '+s)}
   }
   const clock=box('.tc-time'),nav=box('.tc-nav');
   if(clock&&nav&&clock.left<nav.right-1&&nav.left<clock.right-1&&clock.top<nav.bottom-1&&nav.top<clock.bottom-1)out.push('clock over menu');
   return out;
  });
  if(hit.length)bad.push([view,w,h,...hit]);
  await p.screenshot({path:`test/board-${view}-${w}x${h}.png`});
 }
 assert.deepEqual(bad,[]);
 console.log('Layout in 18 sizes checked');
 }

 async function guest(){
  // without administrator rights: viewing and operating only, nothing is saved
  await p.evaluate(()=>{const s=window.__store;s.doc.settings={...s.doc.settings,favorites:['light.wohnzimmer'],calendar:{entities:[]}};s.doc.plans.push({...structuredClone(s.doc.plans[0]),id:'p2',name:'Modell B'});s.rev++;s.subs.forEach(cb=>cb({event:'updated',rev:s.rev}));
   window.__fixtures['camera.live']={entity_id:'camera.live',state:'idle',attributes:{friendly_name:'Eingang',supported_features:2}};
   window.__hass={...window.__hass,user:{is_admin:false}};window.__push();window.__log.length=0});
  const menu=()=>panel.locator('.tc-head').getByRole('button',{name:'Menü',exact:true}).click(),nav=n=>panel.locator('.tc-nav').getByRole('button',{name:n}).click();
  await menu();
  for(const name of ['Editor','Einstellungen','Chips & Widgets'])assert.equal(await sheet.getByRole('button',{name,exact:true}).count(),0,name);
  await shot('board-guest-menu');
  await sheet.getByRole('button',{name:/Modell B/}).click();
  await panel.locator('.tc-head').getByText('Modell B').waitFor();
  await nav('Kameras');await sheet.locator('.tk-cam').first().waitFor();
  assert.equal(await sheet.getByRole('button',{name:'Einrichten'}).count(),0);await p.keyboard.press('Escape');
  await nav('Favoriten');assert.equal(await sheet.getByRole('button',{name:'Bearbeiten'}).count(),0);
  assert.ok(await sheet.locator('.tk-dial').count(),'favourites stay usable');await p.keyboard.press('Escape');
  await panel.locator('.tc-time').click();await sheet.locator('.tk-grid').waitFor();assert.equal(await sheet.locator('.tk-pick').count(),0);await p.keyboard.press('Escape');
  await menu();await sheet.getByRole('button',{name:/Verbundene Plugins/}).click();await panel.locator('.cc-dialog').getByText('Integrationen in Home Assistant').waitFor();
  await p.waitForTimeout(1200);assert.equal(await panel.locator('.cc-dialog .cc-rooms').count(),0);
  assert.ok(!await p.evaluate(()=>window.__log.includes('fab3d/save')),'nothing is saved');
  console.log('Without administrator rights checked');
 }
 async function cams(){
  // cameras: selection, side by side, linked door with a second tap, talk only where supported
  await p.route('**/api/camera_proxy/**',r=>{const c=new URL(r.request().url()).pathname.split('/').pop();return r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><rect width="1600" height="900" fill="${c}"/><circle cx="800" cy="450" r="200" fill="#fff5"/></svg>`})});
  await p.evaluate(()=>{
   const pic=c=>'/api/camera_proxy/'+c+'?token=x';
   const add=(id,state,attributes={},device_id)=>{window.__fixtures[id]={entity_id:id,state,attributes};window.__hass.entities[id]={entity_id:id,device_id}};
   for(const id of Object.keys(window.__fixtures))if(id.startsWith('camera.'))delete window.__fixtures[id];
   add('camera.door','idle',{friendly_name:'Eingang',supported_features:2,entity_picture:pic('teal')},'dev1');
   add('camera.garden','idle',{friendly_name:'Garten',supported_features:2,entity_picture:pic('olive')},'dev2');
   add('camera.map','idle',{friendly_name:'Roboterkarte',supported_features:0,entity_picture:pic('gray')},'dev3');
   add('camera.old','unavailable',{friendly_name:'Alte Kamera',supported_features:2},'dev4');
   window.__fixtures['lock.front']={...window.__fixtures['lock.front'],attributes:{friendly_name:'Haustür',supported_features:1}};window.__hass.entities['lock.front'].device_id='dev1';
   const h=window.__hass,call=h.callWS.bind(h);window.__hass={...h,async callWS(m){return m.type==='camera/capabilities'?{frontend_stream_types:['web_rtc'],two_way_audio:m.entity_id==='camera.door'}:call(m)}};
   if(!customElements.get('ha-camera-stream'))customElements.define('ha-camera-stream',class extends HTMLElement{});
   window.addEventListener('hass-more-info',e=>(window.infos=window.infos||[]).push(e.detail.entityId));
   window.__push();
  });
  await panel.locator('.tc-nav').getByRole('button',{name:'Kameras'}).click();
  const cam=sheet.locator('.tk-cam');
  await cam.nth(1).waitFor();assert.equal(await cam.count(),2,'live cameras are preselected');
  assert.equal(await sheet.locator('ha-camera-stream').count(),2);
  await sheet.getByRole('button',{name:/Sprechen/}).waitFor();assert.equal(await sheet.getByRole('button',{name:/Sprechen/}).count(),1);
  await p.waitForFunction(()=>[...document.querySelector('fab3d-panel').shadowRoot.querySelectorAll('.tk-picture img')].every(i=>i.naturalWidth));
  assert.equal(await sheet.getByText('Bild wird geladen').count(),0);
  await shot('board-cameras-2');
  assert.deepEqual(await services(),[]);
  const door=sheet.locator('.tk-door');assert.equal(await door.count(),1,'lock of the same device');
  await door.getByRole('button',{name:'Tür öffnen'}).click();
  await door.getByRole('button',{name:'Noch einmal tippen'}).waitFor();
  assert.deepEqual(await services(),[],'one tap must not open');
  await door.getByRole('button',{name:'Aufschließen'}).click();assert.deepEqual(await services(),[],'the second tap must hit the same button');
  await door.getByRole('button',{name:'Noch einmal tippen'}).click();await p.waitForTimeout(200);
  assert.equal((await services()).length,1);assert.match((await services())[0],/lock.*unlock/);
  await sheet.getByRole('button',{name:/Sprechen/}).click();
  assert.deepEqual(await p.evaluate(()=>window.infos),['camera.door']);
  await sheet.locator('.tk-picture').nth(1).click();assert.equal(await cam.count(),1);await shot('board-cameras-1');
  await sheet.locator('.tk-picture').click();assert.equal(await cam.count(),2);
  await sheet.getByRole('button',{name:'Roboterkarte',exact:true}).click();await sheet.getByRole('button',{name:'Alte Kamera',exact:true}).click();
  assert.equal(await cam.count(),4);await sheet.getByText('Nicht erreichbar').waitFor();await shot('board-cameras-4');
  await sheet.getByRole('button',{name:'Alte Kamera',exact:true}).click();
  await sheet.getByRole('button',{name:'Einrichten'}).click();
  await sheet.getByLabel('Tür für Garten').selectOption('switch.coffee');
  await sheet.getByLabel('Tür für Eingang').selectOption('');
  await p.waitForFunction(()=>window.__store.doc.settings.cameras?.doors?.['camera.door']==='',null,{timeout:6000});
  assert.deepEqual((await settings()).cameras.doors,{'camera.garden':'switch.coffee','camera.door':''});
  await shot('board-cameras-setup');
  // hidden cameras disappear for everyone and can come back
  await sheet.getByRole('checkbox',{name:/^Alte Kamera/}).uncheck();await sheet.getByRole('checkbox',{name:/^Garten/}).uncheck();
  await p.waitForFunction(()=>window.__store.doc.settings.cameras?.hidden?.length===2,null,{timeout:6000});
  assert.equal(await sheet.locator('.tk-chips').getByRole('button',{name:'Alte Kamera',exact:true}).count(),0);
  assert.equal(await sheet.getByLabel('Tür für Garten').count(),0);assert.equal(await cam.count(),2);
  await shot('board-cameras-hidden');
  await sheet.getByRole('checkbox',{name:/^Garten/}).check();
  await p.waitForFunction(()=>window.__store.doc.settings.cameras?.hidden?.join()==='camera.old',null,{timeout:6000});
  assert.equal((await settings()).cameras.doors['camera.garden'],'switch.coffee','the door stays linked');
  await sheet.getByRole('button',{name:'Fertig'}).click();assert.equal(await door.count(),1);
  await p.keyboard.press('Escape');
  await panel.locator('.tc-nav').getByRole('button',{name:'Kameras'}).click();
  assert.equal(await cam.count(),3,'selection is remembered on this device');
  for(const [w,h] of [[1024,768],[390,760],[844,390]]){await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>{Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'})},[w,h]);await shot('board-cameras-w'+w);
   assert.ok(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no sideways scrolling at '+w)}
  console.log('Cameras checked');
 }
 async function editor(){
  await p.setViewportSize({width:1280,height:800});await p.evaluate(()=>Object.assign(document.querySelector('#panelbox').style,{width:'1280px',height:'800px'}));
  for(const view of [1,2,3]){
   await panel.locator('.tc-picker').click();await sheet.locator('.tc-choice').nth(view).click();
   await menu('Editor');
   await panel.locator('.np-epreview canvas').waitFor();
   await p.waitForTimeout(1500);await shot('board-editor-'+view);
   if(process.env.LIB&&+process.env.LIB===view){
    const tools=panel.locator('.np-etools'),pic=name=>shot('board-edit-'+view+'-'+name);
    const tool=name=>tools.getByRole('button',{name}).first();
    for(const [name,file] of [[/Bauen/,'build'],[/Draußen/,'outside'],[/Etage:/,'floors'],[/^⚙/,'more']]){await tool(name).click();await pic(file)}
    assert.equal(await panel.locator('.fx-menu-pop').count(),1);
    await tool(/^Möbel$/).click();
    assert.equal(await panel.locator('.fx-menu-pop').count(),0,'menu closes');
    await panel.locator('.np-lib img.tk-thumb').nth(11).waitFor();await pic('library');
    const box=panel.locator('.np-lib'),covered=await box.evaluate(e=>{const b=e.getBoundingClientRect(),r=e.getRootNode();return [[.5,.05],[.1,.1],[.9,.1],[.5,.5]].filter(([x,y])=>!e.contains(r.elementFromPoint(b.x+b.width*x,b.y+b.height*y))).length});
    assert.equal(covered,0,'library lies above the tool bar');
    assert.equal(await box.evaluate(e=>getComputedStyle(e).backgroundImage+getComputedStyle(e).backgroundColor.startsWith('rgba')),'nonefalse');
    const missing=await box.evaluate(async e=>{for(const c of e.querySelectorAll('.fx-libcard')){c.scrollIntoView();await new Promise(r=>setTimeout(r,40))}await new Promise(r=>setTimeout(r,2500));return [...e.querySelectorAll('.fx-libcard')].filter(c=>!c.querySelector('img.tk-thumb')).map(c=>c.innerText)});
    assert.deepEqual(missing,[]);await pic('library-end');
    await box.evaluate(e=>e.scrollTop=0);await box.locator('.fx-libcard button',{hasText:'Sofa'}).first().click();
    const plan=await panel.locator('.np-svg').boundingBox();
    await p.mouse.click(plan.x+360,plan.y+100);await p.waitForTimeout(400);await pic('sofa');
    await tool(/^Auswählen$/).click();
    await panel.locator('.np-r text',{hasText:'Küche'}).evaluate(e=>0);
    await p.mouse.click(plan.x+570,plan.y+170);await pic('room');
    await p.mouse.click(plan.x+570,plan.y+170,{button:'right'});await pic('context');await p.keyboard.press('Escape');
    await p.mouse.click(plan.x+375,plan.y+40);await pic('window');
    await p.mouse.click(plan.x+483,plan.y+120);await pic('wall');
    await tool(/^Wandansicht$/).click();await pic('wallview');await tool(/^Wandansicht$/).click();
    for(const [name,file] of [[/Plan, Dach/,'tab-plan'],[/Pläne & Import/,'tab-import'],[/Papierkorb/,'tab-trash']]){await p.mouse.click(plan.x+30,plan.y+350);const b=panel.locator('.fx-props').getByRole('button',{name}).or(panel.getByRole('button',{name}));if(await b.count()){await b.first().click();await pic(file)}}
    for(const [w,h] of [[1024,768],[390,760]]){await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>{Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'})},[w,h]);await pic(w)}
    return;
   }
   await panel.locator('.fx-tabs button',{hasText:'3D'}).click();
  }
  console.log('Editor preview checked');
 }
 async function extensions(){
 // extensions live in the settings
 await p.setViewportSize({width:1280,height:800});await p.evaluate(()=>Object.assign(document.querySelector('#panelbox').style,{width:'1280px',height:'800px'}));
 for(const view of [1,2]){
  await panel.locator('.tc-picker').click();await sheet.locator('.tc-choice').nth(view).click();
  await menu('Einstellungen');
  await shot('board-settings-'+view);
  await panel.locator('.np-settings').getByRole('button',{name:'Erweiterungen'}).click();
  await panel.locator('.np-modules').waitFor();
  await shot('board-extensions-'+view);
  await panel.locator('.np-modules .np-x').click();
 }
 }
}
