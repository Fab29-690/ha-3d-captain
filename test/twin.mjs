import assert from 'node:assert/strict';
import {building,route,rows,lightState} from '../src/twin.js';
import {drive} from '../src/shutters.js';
import {brightness,animate} from '../src/TwinRender.js';
import {fixture} from './neutral.mjs';
const plan=fixture().plans[0];
plan.devices.push({id:'lamp',entity:'light.alpha',x:1,y:2,z:2.5,floorId:'f1'});
const original=JSON.stringify(plan);
const twin=building(plan);
assert.equal(JSON.stringify(plan),original);
assert.equal(twin.lights[0].room_id,'r1');
assert.deepEqual(twin.lights[0].position,[1,-2,2.5]);
assert.ok(twin.exterior.length&&twin.interior.length);
assert.equal(twin.rooms[0].volume,52);
assert.equal(lightState({state:'unavailable'}).on,null);
assert.equal(brightness({twin:{lights:{l:{lumens:400}}}},'l',1),.5);
const c={hass:{user:{is_admin:true},services:{shutter_captain:{open_cover:{}},heating_captain:{set_temperature:{}}}},states:{'cover.demo':{state:'open',attributes:{}},'climate.demo':{state:'heat',attributes:{min_temp:8,max_temp:28}}}};
let status='missing',controls=['open_cover','set_temperature'];
c.call=async msg=>msg.type==='fab3d/connect'?{shutter_captain:status,heating_captain:status}:
 {schema_version:'3.0',partners:['shutter_captain','heating_captain'].map(plugin_id=>({plugin_id,controls,entities:Object.keys(c.states),status:'connected'}))};
const run=()=>route(c,'cover','open_cover',{}, {entity_id:'cover.demo'});
assert.deepEqual(await run(),['cover','open_cover']);
status='disabled';await assert.rejects(run);
status='loaded';assert.deepEqual(await run(),['shutter_captain','open_cover']);
assert.deepEqual(await route(c,'climate','set_temperature',{temperature:20},{entity_id:'climate.demo'}),['heating_captain','set_temperature']);
await assert.rejects(route(c,'climate','set_temperature',{temperature:33},{entity_id:'climate.demo'}));
await assert.rejects(route(c,'homeassistant','toggle',{}, {entity_id:['cover.demo','light.other']}));
c.hass.user.is_admin=false;await assert.rejects(run);
c.hass.user.is_admin=true;
const normal=c.call;
c.call=async msg=>{
 const result=await normal(msg);
 if(result.partners)result.partners[0].readings=[{key:'shutter.alarm',value:true}];
 return result;
};
await assert.rejects(run);
c.call=normal;
c.hass.user.is_admin=true;controls=[];await assert.rejects(run);
c.entitiesOfArea=()=>[];
c.twinFeed=new Map([['q',[{key:'shutter.position',kind:'requested',value:100},{key:'shutter.position',kind:'measured',value:34},{key:'room.temperature',kind:'measured',value:22,unit:'°C'},{key:'heating.target',kind:'measured',value:20,unit:'°C'}]]]);
const d=rows(c,{area:'q'}).display;
assert.equal(d.shade,'34%');assert.equal(d.delta,'2 K');
const large={...plan,rooms:Array.from({length:350},(_,i)=>({id:String(i),floorId:'f1',points:[[i,0],[i+1,0],[i+1,1],[i,1]]}))};
const start=performance.now(),model=building(large);
for(let i=0;i<1000;i++)assert.equal(building(large),model);
console.log('350 rooms and 1000 cached reads',Math.round(performance.now()-start),'ms. Mapping, lighting, requests, protected routing passed.');

// Shutter Captain without control services of its own: single covers move through Home Assistant, for everybody.
{
 const mk=(attributes={},state='open')=>({language:'de',hass:{user:{is_admin:false},services:{shutter_captain:{command:{}}}},
  states:{'cover.a':{entity_id:'cover.a',state,attributes:{friendly_name:'Küche',current_position:60}},'cover.b':{entity_id:'cover.b',state:'open',attributes:{friendly_name:'Bad'}},
   'cover.garage':{entity_id:'cover.garage',state:'closed',attributes:{}},'cover.all':{entity_id:'cover.all',state:'open',attributes:{entity_id:['cover.a','cover.b']}},
   'sensor.a':{entity_id:'sensor.a',state:'down',attributes:{shutter_captain:'shutter',cover_entity:'cover.a',alarm:null,emergency:false,locked:false,frost_lock:false,closing_locked:false,...attributes}}},
  async call(m){if(m.type!=='fab3d/connect')throw Error('only administrators');return {shutter_captain:'loaded',heating_captain:'missing'}}});
 const go=(c,service,data={},id='cover.a')=>route(c,'cover',service,data,{entity_id:id});
 for(const [service,data] of [['open_cover'],['close_cover'],['stop_cover'],['set_cover_position',{position:20}],['set_cover_tilt_position',{tilt_position:50}]])
  assert.deepEqual(await go(mk(),service,data),['cover',service,{entity_id:'cover.a'},'']);
 for(const block of [{alarm:'wind1'},{alarm:'fire'},{emergency:true},{locked:true}])for(const id of ['cover.a','cover.all']){
  const c=mk(block);
  for(const service of ['open_cover','close_cover'])for(let i=0;i<2;i++)await assert.rejects(go(c,service,{},id),/Alarm aktiv|Gesperrt/,'holds also on the second tap');
  assert.equal((await go(c,'stop_cover',{},id))[1],'stop_cover','stop always works');
 }
 let c=mk({closing_locked:true});
 await assert.rejects(go(c,'close_cover'),/offen/);assert.equal((await go(c,'open_cover'))[1],'open_cover');
 await assert.rejects(go(c,'close_cover'),/offen/,'another command in between asks again');
 assert.equal((await go(c,'close_cover'))[1],'close_cover');
 await assert.rejects(go(c,'close_cover'),/offen/,'the consent counts once');
 c=mk({closing_locked:true});await assert.rejects(go(c,'set_cover_position',{position:30}));assert.equal((await go(mk({closing_locked:true}),'set_cover_position',{position:80}))[1],'set_cover_position');
 c=mk({closing_locked:true});assert.throws(()=>drive(c,'close_cover',{}, {entity_id:'cover.a'},1000));assert.throws(()=>drive(c,'close_cover',{}, {entity_id:'cover.a'},99000),'too late');
 c=mk({frost_lock:true});await assert.rejects(go(c,'open_cover'),/Frost/);await go(c,'open_cover');
 // Several covers: the free ones move, the note names the others.
 const some=await go(mk({locked:true}),'close_cover',{},['cover.a','cover.b']);
 assert.deepEqual(some.slice(0,3),['cover','close_cover',{entity_id:['cover.b']}]);assert.match(some[3],/Küche/);
 // Toggling becomes one clear command; a garage door is not Shutter Captain's business.
 assert.equal((await go(mk(),'toggle'))[1],'close_cover');assert.equal((await go(mk({},'closed'),'toggle'))[1],'open_cover');assert.equal((await go(mk({alarm:'rain'},'opening'),'toggle'))[1],'stop_cover');
 assert.equal((await go(mk({alarm:'fire'}),'toggle',{},'cover.garage'))[1],'open_cover');
 // Nonsense and unreachable covers stay out, and so does everything when no status is there.
 await assert.rejects(go(mk(),'set_cover_position',{position:101}));await assert.rejects(go(mk(),'set_cover_position',{}));await assert.rejects(go(mk(),'open_cover',{x:1}));
 await assert.rejects(go(mk({},'unavailable'),'open_cover'),/erreichbar/);await assert.rejects(route(mk(),'cover','open_cover',{}, {area_id:'x'}));
 c=mk();delete c.states['sensor.a'];await assert.rejects(go(c,'open_cover'));
 c=mk({locked:true});c.language='en';await assert.rejects(go(c,'open_cover'),/Locked/);
}
console.log('Shutter control ok');
