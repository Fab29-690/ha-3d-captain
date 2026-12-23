import assert from 'node:assert/strict';
export async function check(p,panel){
 await p.evaluate(()=>{
  const h=window.__hass;
  for(const id of ['media_player.studio','media_player.screen','media_player.hidden']){
   window.__fixtures[id]={entity_id:id,state:'playing',attributes:{friendly_name:id.split('.')[1],media_title:'Evening',media_artist:'Test Duo',supported_features:16385}};
   h.entities[id]={entity_id:id,platform:id.endsWith('screen')?'other':'music_assistant',config_entry_id:'example',area_id:'wohnzimmer',hidden:id.endsWith('hidden')};
  }
  window.actions=[];
  const old=h.callWS.bind(h);
  window.__hass={...h,entities:{...h.entities},services:{music_assistant:{search:{},play_media:{}}},
   async callWS(msg){if(msg.domain!=='music_assistant')return old(msg);window.actions.push(msg);return {response:{tracks:[{name:'Morning',uri:'demo://track/a',artists:[{name:'Example'}]}]}}},
   async callService(domain,service,data,target){window.actions.push({domain,service,data,target})}};
  document.querySelector('fab3d-panel').narrow=true;
  Object.assign(document.querySelector('#panelbox').style,{top:'48px',width:'100%',height:'940px'});
  window.__push();
 });
 await p.setViewportSize({width:390,height:760});
 const btn=name=>panel.getByRole('button',{name,exact:true});
 await btn('Media').click();
 await btn('Music Assistant').click();
 assert.equal(await panel.locator('.mc-item').count(),1);
 await panel.locator('.mc-item').click();
 await panel.locator('.ma-search input').fill('Morning');
 await btn('Suchen').click();
 await panel.locator('.ma-hit').click();
 await btn('Anhängen').click();
 await btn('Als Nächstes').click();
 await btn('Abspielen').click();
 await p.screenshot({path:'test/music.png'});
 const [search,...plays]=await p.evaluate(()=>window.actions);
 assert.equal(search.service_data.config_entry_id,'example');
 assert.equal(search.return_response,true);
 assert.deepEqual(plays.map(p=>p.data.enqueue),['add','next','play']);
 for(const a of plays)assert.deepEqual(a,{domain:'music_assistant',service:'play_media',data:{media_id:'demo://track/a',media_type:'track',enqueue:a.data.enqueue},target:{entity_id:'media_player.studio'}});
 await panel.locator('.mc-back').click();
 await btn('Schließen').click();
 await btn('Klima').click();
 await panel.locator('.tc-sheet button',{hasText:'Wohnzimmer'}).click();
 await panel.locator('.ma-now',{hasText:'Evening'}).waitFor();
 console.log('Room, filters, search, target, queue and playback passed');
}
