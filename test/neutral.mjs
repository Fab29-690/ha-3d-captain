// Synthetic geometry only. No user backups, state exports or device identifiers.
export function fixture(empty=false){
 const rooms=[['Wohnzimmer','wohnzimmer'],['Küche','kuche'],['Schlafzimmer','schlafzimmer'],['Badezimmer','badezimmer'],['Flur','flur']].map(([name,area],i)=>{
  const x=[0,5,0,4,7][i], y=i<2?0:4, w=[5,4,4,3,2][i];
  return {id:'r'+(i+1),floorId:'f1',name,area,points:[[x,y],[x+w,y],[x+w,y+4],[x,y+4]]};
 });
 const openings=rooms.map((r,i)=>({id:'o'+i,floorId:'f1',kind:'window',x:(r.points[0][0]+r.points[1][0])/2,y:i<2?0:8,angle:0,width:1.4,height:1.3,sill:.9,cover:'cover.fixture_'+i}));
 return {version:1,activePlan:'p1',settings:{},plans:[{id:'p1',name:'Modell A',floors:[{id:'f1',name:'EG',level:0,elevation:0,height:2.6}],rooms:empty?[]:rooms,openings:empty?[]:openings,devices:[],furniture:[],garden:[],walls:[]}]};
}
// The same model with up to four storeys: basement, ground floor, upper floor, attic. The garden belongs to the ground floor.
export function storeys(count){
 const doc=fixture(),plan=doc.plans[0],base=plan.rooms;
 const all=[['f1','Erdgeschoss',0,0],['f2','Obergeschoss',1,2.9],['f0','Keller',-1,-2.7],['f3','Dachgeschoss',2,5.8]].slice(0,count);
 const names={f0:['Hobbyraum','Waschküche','Heizung','Vorrat','Flur'],f2:['Kinderzimmer','Büro','Gästezimmer','Bad','Flur'],f3:['Studio','Ankleide','Leseecke','Duschbad','Flur']};
 plan.floors=all.map(([id,name,level,elevation])=>({id,name,level,elevation,height:2.6}));
 for(const [id] of all)if(id!=='f1'){
  plan.rooms=[...plan.rooms,...base.map((r,i)=>({...r,id:id+r.id,floorId:id,name:names[id][i],area:id+'_'+i}))];
  plan.openings=[...plan.openings,...plan.openings.filter(o=>o.floorId==='f1').map(o=>({...o,id:id+o.id,floorId:id,cover:''}))];
 }
 const put=(id,floorId,kind,x,y,w,d,h)=>plan.furniture.push({id,floorId,kind,x,y,rot:0,w,d,h,entity:''});
 put('a1','f1','sofa',2.5,1,2.2,.9,.85);put('a2','f1','kitchen_sink',7,.5,.8,.6,.9);put('a3','f1','bed_double',2,5.4,1.8,2.1,.5);
 if(count>1){put('b1','f2','kids_bed',1,1.2,.9,1.7,.7);put('b2','f2','corner_desk',7,1,1.8,1.5,.75)}
 if(count>2)put('c1','f0','table_football',2.5,2,1.4,.76,.9);
 plan.garden=[{id:'g1',kind:'lawn',floorId:'f1',points:[[-2,-3],[11,-3],[11,11],[-2,11]]}];
 return doc;
}
