// Calendar logic without a browser: all-day and overnight events, selection, unreachable calendars.
import assert from 'node:assert/strict';
import * as C from '../src/calendar.js';
const d=(m,day,h=0,min=0)=>new Date(2026,m-1,day,h,min);
const all=C.calendars({states:{'calendar.b':{state:'off',attributes:{}},'calendar.a':{state:'on',attributes:{}},'light.x':{state:'on',attributes:{}}},name:id=>id},{});
assert.deepEqual([...all].sort(),['calendar.a','calendar.b']);
assert.deepEqual(C.chosen(all,{}),all,'without a selection every calendar is shown');
assert.deepEqual(C.chosen(all,{calendar:{entities:['calendar.b','calendar.gone']}}),['calendar.b']);
assert.deepEqual(C.chosen(all,{calendar:{entities:[]}}),[],'an empty selection stays empty');
const cells=C.grid(d(12,1),1);
assert.equal(cells.length,42);assert.equal(cells[0].getDay(),1);assert.ok(cells.some(x=>C.sameDay(x,d(12,31))));
assert.equal(+C.addDays(d(10,25),1),+d(10,26),'day arithmetic survives the clock change');
const client={states:{'calendar.a':{state:'on'},'calendar.b':{state:'off'}},async call(m){
 if(m.target.entity_id==='calendar.b')throw Error('down');
 return {response:{'calendar.a':{events:[{start:'2026-12-24',end:'2026-12-26',summary:'Frei'},{start:d(12,24,22).toISOString(),end:d(12,25,2).toISOString(),summary:'Fahrt'}]}}};
}};
const {events,failed}=await C.load(client,['calendar.a','calendar.b'],d(12,1),d(12,31));
assert.deepEqual(failed,['calendar.b']);
const names=day=>C.onDay(events,day).map(e=>e.title).sort();
assert.deepEqual(names(d(12,23)),[]);assert.deepEqual(names(d(12,24)),['Fahrt','Frei']);
assert.deepEqual(names(d(12,25)),['Fahrt','Frei']);assert.deepEqual(names(d(12,26)),[],'the end day of an all-day event is exclusive');
assert.equal(C.upcoming(events,d(12,25,3))[0].title,'Frei');
console.log('Calendar logic passed');
// below the date
const now=d(12,24,12),show=(k,limit)=>C.agenda(events,now,k,limit),titles=a=>a.groups.map(g=>g.events.map(e=>e.title).join('+'));
assert.equal(C.period({}),'two');assert.equal(C.period({calendar:{next:true}}),'next','the former widget becomes the next events');assert.equal(C.period({calendar:{show:'off',next:true}}),'off');
assert.deepEqual(titles(show('today')),['Frei+Fahrt']);
assert.deepEqual(titles(C.agenda(events,d(12,22,12),'two')),[]);
assert.deepEqual(titles(C.agenda(events,d(12,23,12),'two')),['Frei+Fahrt']);
assert.equal(+C.agenda(events,d(12,25,1),'today').groups[0].day,+d(12,25),'a running event belongs to today');
assert.equal(show('two',1).more,1);assert.equal(show('two',1).groups.length,1);
assert.deepEqual(C.under(['a','b'],{}),['a','b']);assert.deepEqual(C.under(['a','b'],{calendar:{under:['b','x']}}),['b']);assert.deepEqual(C.under(['a'],{calendar:{under:[]}}),[]);
console.log('Events below the date passed');
