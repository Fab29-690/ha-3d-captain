import assert from 'node:assert/strict';
export async function testConnect(p,panel){
 await p.evaluate(()=>{
  let enabled=false,accepted=false;
  const h=window.__hass,call=h.callWS.bind(h);
  window.requests=[];
  window.__hass={...h,async callWS(msg){
   window.requests.push(msg);
   if(msg.type!=='fab3d/connect3')return call(msg);
   if(msg.grant)enabled=msg.grant.enabled;
   if(msg.accept)accepted=msg.accept.accepted;
   const deviations=enabled?[{signature:'0123456789abcdef',rule:'window.azimuth',entity_id:'cover.wohnzimmer',device_id:null,area_id:'wohnzimmer',pause:true,accepted,accepted_by:accepted?'fab3d':null,sides:[{plugin_id:'fab3d',value:180},{plugin_id:'shutter_captain',value:'<i>90</i>'}]}]:[];
   return {deviations,schema_version:'3.0',revision:'mock',partners:[
    {plugin_id:'fab3d',plugin_version:'1.25.0',connect_version:'3.0',status:enabled?'connected':'permission'},
    {plugin_id:'heating_captain',status:'limited'},
    {plugin_id:'shutter_captain',status:'error',error:'timeout'}],
    issues:['conflict'],areas:[{area_id:'studio_01',enabled,capabilities:['room.geometry']}],grants:enabled?['studio_01']:[]}
  }};
  window.__push();
 });
 await panel.locator('.tc-head button[aria-label="Menü"]').click();
 await panel.locator('.tc-sheet').getByRole('button',{name:/Captain Connect/}).click();
 const pane=panel.locator('.tc-sheet .cc3');
 await pane.getByText('Zeitüberschreitung',{exact:false}).waitFor();
 await pane.getByRole('button',{name:'Freigeben',exact:true}).click();
 const differences=pane.locator('.cc3-differences');
 await differences.getByText('Fensterausrichtung unterschiedlich hinterlegt').waitFor();
 assert.ok((await differences.innerText()).includes('<i>90</i>'));
 if(process.env.SHOT)await differences.screenshot({path:process.env.SHOT});
 await differences.getByRole('button',{name:'Ist so gewollt'}).click();
 await differences.getByText('Gewollte Unterschiede (1)').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.requests.filter(x=>x.accept).map(x=>x.accept)),[{signature:'0123456789abcdef',accepted:true}]);
 await pane.getByRole('button',{name:'Widerrufen'}).click();
 await pane.getByRole('button',{name:'Freigeben',exact:true}).waitFor();
 await p.keyboard.press('Escape');
 await panel.locator('.tc-head button[aria-label="Menü"]').click();
 await panel.locator('.tc-sheet').getByRole('button',{name:/Verbundene Plugins/}).click();
 await panel.locator('.cc-dialog .cc3').getByText('Eingeschränkt kompatibel').waitFor();
 const calls=await p.evaluate(()=>window.requests);
 assert.deepEqual(calls.filter(x=>x.grant).map(x=>x.grant.enabled),[true,false]);
 assert.ok(!calls.some(x=>['shutter_captain/get_config','heating_captain/get','call_service'].includes(x.type)));
 assert.ok(!await p.evaluate(()=>window.__log.some(x=>x.startsWith('svc:'))));
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{
  window.__hass={...window.__hass,language:'en',user:{is_admin:false}};
  window.__push();
 });
 await panel.locator('.tc-head button[aria-label="Menu"]').click();
 await panel.locator('.tc-sheet').getByRole('button',{name:/Connected plugins/}).click();
 await panel.locator('.cc-dialog').getByText(/require administrator access/).waitFor();
 assert.equal(await panel.locator('.cc-dialog .cc3 button').count(),0);
 console.log('Connect 3.0 tablet, dialog, grant, revoke, no device calls passed');
}
