import assert from 'node:assert/strict';
import {advise} from '../src/coordination.js';
import {roomSensor} from '../src/logic.js';
const hub = {shutter_captain:'hub', master:true, vacation:false, emergency:false, frost_locked:false, alarms:[], sun_elevation:18, weather:'sunny', areas:{living:{auto:true}}};
const thermostat = {current_temperature:25,temperature:21};
const schedule = {climate_entity:'climate.test', area_id:'wz', mode:'auto',unit_of_measurement:'°C',device_class:'temperature'};
const states = {
  'sensor.shutter_captain_status': {state:'normal',attributes:hub},
  'switch.heating_captain_automatik': {state:'on'},
  'sensor.heating_captain_wz': {state:'21',attributes:schedule},
  'climate.test': {state:'heat',attributes:thermostat},
};
const check = (group='living') => advise(states,{area:'wz'},[],group).action;
assert.equal(check(),'sun_protect');
assert.equal(check('all'),undefined);
assert.equal(check('sleep'),undefined);
assert.equal(roomSensor({states,entitiesOfArea:()=>['sensor.heating_captain_wz','climate.test']},{area:'wz'},'temperature').state,'25');
for (const [obj, changes] of [[hub,{weather:'rainy',emergency:true,alarms:['wind'],master:false,vacation:true,frost_locked:true,sun_elevation:0,areas:{}}],[schedule,{mode:'manual',unit_of_measurement:'°F'}],[thermostat,{temperature:22,current_temperature:21,hvac_action:'heating'}]]) {
  for (const [key,value] of Object.entries(changes)) {
    const old = obj[key]; obj[key] = value;
    assert.equal(check(),undefined,key);
    obj[key] = old;
  }
}
thermostat.current_temperature = 20;
assert.equal(check(),'open');
states['climate.test'].state = 'unavailable';
assert.equal(check(),undefined);
console.log('Captain coordination tests passed');
