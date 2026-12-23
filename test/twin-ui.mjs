import assert from 'node:assert/strict';
export async function testTwin(p,panel){
 const btn=name=>panel.getByRole('button',{name,exact:true});
 const menu=panel.locator('.tc-head button[aria-label="Menü"]');
 await p.evaluate(()=>{
  const id='cover.fixture_0';
  window.__fixtures[id]={entity_id:id,state:'open',attributes:{current_position:50,current_tilt_position:35,device_class:'blind'}};
  window.__hass.entities[id]={entity_id:id,area_id:'wohnzimmer'};
  window.__hass={...window.__hass,entities:{...window.__hass.entities}};
  window.__push();
 });
 await menu.click();await btn('Gebäudezwilling').click();
 await panel.locator('.dt-grid button').first().click();
 await panel.locator('.dt-grid button').filter({hasText:'Heizung'}).click();
 await panel.locator('.tc-sheet .dt summary').first().click();
 await panel.locator('.tc-sheet').evaluate(el=>el.scrollTop=0);
 await p.waitForTimeout(300);
 await p.screenshot({path:'test/layers.png',clip:{x:0,y:0,width:1200,height:800}});
 await p.keyboard.press('Escape');
 const label=panel.locator('.dt-live').filter({hasText:'20°C'}).first();
 await label.waitFor({state:'attached'});
 const canvas=await panel.locator('.np-view3d canvas').first().elementHandle();
 await p.evaluate(()=>{
  window.__fixtures['climate.test'].attributes.current_temperature=19;
  window.__fixtures['cover.fixture_0'].attributes.current_tilt_position=82;
  window.__push();
 });
 await panel.locator('.dt-live').filter({hasText:'19°C'}).first().waitFor({state:'attached'});
 assert.ok(await canvas.evaluate(el=>el.isConnected));
 await p.waitForTimeout(750);
 await p.screenshot({path:'test/overlay.png',clip:{x:0,y:0,width:1200,height:800}});
 await btn('Klima').click();await panel.locator('.tc-sheet button',{hasText:'Wohnzimmer'}).click();
 await panel.locator('.fx-room .dt summary').click();
 assert.ok((await panel.locator('.fx-room .dt').innerText()).includes('52 m³'));
 await panel.locator('.fx-room .fx-hbtns button:last-child').click();
 await p.setViewportSize({width:360,height:640});
 await p.evaluate(()=>{
  Object.assign(document.querySelector('#panelbox').style,{top:'48px',width:'100%',height:'940px'});
  document.querySelector('fab3d-panel').narrow=true;
  window.__push();
 });
 await menu.click();await btn('Gebäudezwilling').click();
 await p.waitForTimeout(500);
 const sheet=panel.locator('.tc-sheet');
 assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight+1));
 await p.screenshot({path:'test/twin-phone.png'});
 assert.ok(!await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:'))));
 console.log('Layer composition, room geometry, live update, slats, stable canvas passed');
}
