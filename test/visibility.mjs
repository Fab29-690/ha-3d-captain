import assert from 'node:assert/strict';
export async function check(p,panel){
 await p.evaluate(()=>{
  for(const id of ['media_player.radio','media_player.tv','sensor.radio_battery']){
   window.__fixtures[id]={entity_id:id,state:'idle',attributes:{friendly_name:id}};
   window.__hass.entities[id]={entity_id:id,device_id:id.endsWith('tv')?'tv':'radio',area_id:'wohnzimmer'};
  }
  window.__hass={...window.__hass,entities:{...window.__hass.entities}};
  document.querySelector('fab3d-panel').narrow=true;
  Object.assign(document.querySelector('#panelbox').style,{top:'48px',width:'100%',height:'940px'});
  window.__push()
 });
 await p.setViewportSize({width:390,height:760});
 const btn=name=>panel.getByRole('button',{name,exact:true});
 await panel.locator('.tc-head button[aria-label="Menü"]').click();
 await btn('Einstellungen').click();
 await panel.locator('.np-settings [data-page=items]').click();
 const box=panel.locator('.cv-panel');
 await box.locator('select').first().selectOption('smart');
 const row=id=>box.locator('article').filter({hasText:id});
 assert.equal(await row('sensor.radio_battery').locator('input').first().isChecked(),false);
 await box.locator('input[type=search]').fill('media_player');
 await row('media_player.tv').locator('input').first().uncheck();
 await row('media_player.radio').locator('summary').click();
 await row('media_player.radio').getByPlaceholder('Anzeigename').fill('Küchenradio');
 await row('media_player.radio').locator('select').first().selectOption('kuche');
 await box.evaluate(el=>el.scrollTop=0);
 await p.screenshot({path:'test/verwaltung.png'});
 await box.getByText('Speichern').click();
 await panel.locator('.np-settings .np-x').click();
 await btn('Media').click();
 await panel.locator('.mc-item',{hasText:'Küchenradio'}).waitFor();
 const media=await panel.locator('.tc-sheet').innerText();
 console.log(media);
 assert.ok(!media.includes('media_player.tv')&&media.includes('Küche'));
 await p.waitForFunction(()=>window.__store.doc.captainDisplay?.items['media_player.tv'].show===false);
 assert.equal(await p.evaluate(()=>window.__hass.entities['media_player.radio'].area_id),'wohnzimmer');
}
