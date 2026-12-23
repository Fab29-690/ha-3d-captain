import assert from 'node:assert/strict';
export async function check(p,panel){
 await p.evaluate(()=>{
  function add(id,area,state,attributes){
   window.__fixtures[id]={entity_id:id,state,attributes};
   window.__hass.entities[id]={entity_id:id,area_id:area};
  }
  add('sensor.meter_device_temperature','flur','50.1',{device_class:'temperature',unit_of_measurement:'°C'});
  add('sensor.tablet_batterietemperatur','flur','39',{device_class:'temperature'});
  add('media_player.echo_dot','kuche','paused',{friendly_name:'Echo Dot Küche',supported_features:16384+1+4+8+32+16+2048,source_list:['Radio','Bluetooth'],media_title:'Abendmusik',volume_level:.25});
  add('media_player.tv',null,'idle',{friendly_name:'TV',supported_features:128+256});
  add('media_player.echo_offline','wohnzimmer','unavailable',{friendly_name:'Soundbar'});
  for(const [area,temp] of [['wohnzimmer',20.8],['schlafzimmer',20],['kuche',20.2],['badezimmer',20.9]]){
   const room=window.__store.doc.plans[0].rooms.find(r=>r.area===area);
   if(room.temperatureEntity)add(room.temperatureEntity,area,String(temp),{device_class:'temperature'});
   add(area==='wohnzimmer'?'climate.test':'climate.'+area,area,'heat',{current_temperature:temp,temperature:area==='wohnzimmer'?20.5:21,hvac_action:'heating'});
  }
  window.__hass={...window.__hass,entities:{...window.__hass.entities}};
  document.querySelector('fab3d-panel').narrow=true;
  Object.assign(document.querySelector('#panelbox').style,{top:'48px',width:'100%',height:'940px'});
  document.querySelector('#cardbox').style.display='none';
  document.querySelector('#editorbox').style.display='none';
  window.__push();
 });
 const snap=async name=>{await p.waitForTimeout(500);await p.screenshot({path:'test/'+name+'.png'})};
 const btn=name=>panel.getByRole('button',{name,exact:true});
 for(const [width,height] of [[320,568],[844,390],[390,760]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(950);
  const nav=panel.locator('.tc-nav');
  assert.equal(await nav.locator('button').count(),5);
  for(const el of await nav.locator('button').all()){
   const box=await el.boundingBox(); assert.ok(box.y+box.height<=height&&box.x>=0&&box.x+box.width<=width,JSON.stringify(box));
  }
  await snap('mobil-'+width);
 }
 await btn('Klima').click();await snap('mobil-klima');
 const climate=await panel.locator('.tc-sheet').innerText();console.log(climate);
 assert.ok(climate.includes('Soll 20,5°')&&climate.includes('Ist 20,8°')&&!climate.includes('50,1'));
 await btn('Schließen').click();
 await btn('Media').click();await snap('mobil-media');
 await panel.locator('.mc-item',{hasText:'Echo Dot Küche'}).click();await snap('mobil-player');
 await panel.locator('.fx-media-play').click();
 assert.ok(await p.evaluate(()=>window.__log.some(l=>l.includes('svc:media_player.media_play_pause')&&l.includes('media_player.echo_dot'))));
 await panel.locator('.mc-back').click();await btn('Schließen').click();
 await btn('Klima').click();await btn('Temperaturansicht').click();
 await snap('mobil-temperatur');
  assert.equal(await panel.locator('.mc-temps button').count(),5);
 assert.equal(await panel.locator('.mc-temps button',{hasText:'Flur'}).innerText().then(s=>s.includes('50')),false);
 await panel.locator('.mc-temps button',{hasText:'Wohnzimmer'}).click();
 await panel.locator('.fx-room').waitFor();
 await snap('mobil-raum');
}

