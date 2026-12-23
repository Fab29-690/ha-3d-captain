// Cars, garages and carports. A car is a side view pulled to its width: painted body with wheel arches, dark glass,
// painted roof and pillars. All sizes follow width, depth and height. Front = +z.
// parts.whole = the car disappears while its tracker is away; parts.gates = doors that follow a cover.
export const isCar=kind=>Object.hasOwn(looks,kind);
export const isGarage=kind=>/^garage/.test(kind);
export const isCarport=kind=>/^carport/.test(kind);
/** Things other objects stand in or on. They are drawn first in the plan, so that a car on them can still be picked. */
export const holds=kind=>isGarage(kind)||isCarport(kind)||kind==='parking_space';
const mix=(a,b,t)=>a+(b-a)*t;
// body: upper outline from the rear to the front, z in shares of the length from the middle, y in shares of the height
// cabin: [rear bottom, rear top, front top, front bottom] in z; belt = lower edge of the windows
const looks={
 car:{color:'#a8322b',body:[[-.485,.36],[-.475,.62],[-.33,.655],[.2,.65],[.43,.55],[.485,.44],[.49,.3]],cabin:[-.435,-.35,.02,.215],belt:.635,wheels:[-.3,.315],r:.325,pillars:[-.15]},
 city_car:{color:'#4f9bb0',body:[[-.48,.34],[-.475,.6],[-.3,.63],[.23,.63],[.44,.52],[.485,.42],[.49,.28]],cabin:[-.455,-.39,.05,.26],belt:.61,wheels:[-.325,.33],r:.29,pillars:[-.1]},
 sedan_car:{color:'#3b4a5c',body:[[-.49,.36],[-.485,.66],[-.36,.7],[-.2,.67],[.19,.66],[.43,.56],[.485,.45],[.49,.3]],cabin:[-.33,-.2,.02,.205],belt:.65,wheels:[-.285,.32],r:.33,pillars:[-.09]},
 estate_car:{color:'#7d868d',body:[[-.49,.36],[-.485,.63],[-.35,.655],[.19,.645],[.43,.55],[.485,.44],[.49,.3]],cabin:[-.47,-.41,.02,.205],belt:.635,wheels:[-.285,.32],r:.33,pillars:[-.26,-.07],rails:true},
 suv:{color:'#e4e6e6',body:[[-.485,.34],[-.48,.62],[-.33,.64],[.2,.635],[.43,.57],[.48,.47],[.49,.28]],cabin:[-.455,-.39,.03,.215],belt:.62,wheels:[-.295,.31],r:.37,pillars:[-.25,-.07],rails:true,high:true},
 electric_car:{color:'#dfe5ea',body:[[-.485,.36],[-.48,.66],[-.38,.69],[-.2,.66],[.24,.63],[.43,.52],[.485,.42],[.49,.3]],cabin:[-.4,-.12,.03,.27],belt:.63,wheels:[-.31,.325],r:.34,pillars:[-.06],strip:true,charge:true},
 sports_car:{color:'#c8342c',body:[[-.485,.4],[-.48,.7],[-.4,.74],[-.2,.68],[.12,.64],[.4,.52],[.485,.38],[.49,.28]],cabin:[-.36,-.13,.0,.17],belt:.66,wheels:[-.29,.3],r:.335,pillars:[],spoiler:true},
 convertible:{color:'#2f6b8f',body:[[-.485,.38],[-.48,.66],[-.38,.7],[-.2,.69],[.17,.68],[.42,.58],[.485,.46],[.49,.3]],open:true,cabin:[-.26,-.2,.07,.17],belt:.68,wheels:[-.29,.31],r:.31,pillars:[]},
 classic_car:{color:'#8fb8a4',body:[[-.485,.3],[-.47,.48],[-.4,.6],[-.27,.63],[.2,.63],[.3,.6],[.42,.55],[.475,.43],[.485,.28]],cabin:[-.36,-.24,.05,.19],belt:.61,wheels:[-.29,.31],r:.3,pillars:[-.08],chrome:true},
 minivan:{color:'#5b6f8c',body:[[-.49,.28],[-.485,.52],[-.35,.54],[.29,.53],[.45,.46],[.485,.38],[.49,.23]],cabin:[-.475,-.44,.17,.35],belt:.52,wheels:[-.3,.325],r:.33,pillars:[-.24,.05],rails:true},
 delivery_van:{color:'#f0f1ef',body:[[-.49,.2],[-.49,.96],[-.47,.99],[.2,.99],[.27,.95],[.385,.52],[.47,.44],[.488,.36],[.49,.2]],van:true,belt:.52,wheels:[-.29,.33],r:.35,pillars:[]},
 pickup_truck:{color:'#46604a',body:[[-.49,.34],[-.49,.6],[.2,.6],[.43,.56],[.48,.47],[.49,.28]],cabin:[-.09,-.06,.09,.225],belt:.585,wheels:[-.31,.32],r:.39,pillars:[.03],bed:true,high:true}
};
/** Cuts long triangles into short ones, so that the narrowing of nose and tail stays smooth. Shared edges are cut alike. */
function split(T,g,limit=.45){
 const p=g.attributes.position,out=[],at=i=>[p.getX(i),p.getY(i),p.getZ(i)],far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 const cut=(a,b,c)=>{
  const e=[far(a,b),far(b,c),far(c,a)],m=Math.max(...e);
  if(m<=limit)return void out.push(...a,...b,...c);
  const mid=(u,v)=>u.map((x,i)=>(x+v[i])/2);
  if(e[0]===m){const q=mid(a,b);cut(a,q,c);cut(q,b,c)}else if(e[1]===m){const q=mid(b,c);cut(a,b,q);cut(a,q,c)}else{const q=mid(c,a);cut(a,b,q);cut(q,b,c)}
 };
 for(let i=0;i<p.count;i+=3)cut(at(i),at(i+1),at(i+2));
 g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.deleteAttribute('uv');g.deleteAttribute('normal');g.clearGroups();
}
export function cars(add,{wheel}){
 // side view pulled across the car. taper: the cabin leans inwards, nose and tail are a little narrower
 const skin=(k,draw,width,x,role,o,{belt=1e9,roof=1,lean=0,bevel=0}={})=>{
  const T=k.three,s=new T.Shape();draw(s);
  const g=new T.ExtrudeGeometry(s,{depth:Math.max(.002,width-2*bevel),bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel*.6,bevelOffset:-bevel*.6,bevelSegments:2,curveSegments:10});
  g.rotateY(-Math.PI/2);g.translate(width/2-bevel+x,0,0);
  split(T,g);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const y=p.getY(i),z=Math.abs(p.getZ(i))/k.d;let f=1;if(y>belt)f-=lean*(y-belt)/(roof-belt);if(z>.38)f-=.1*((z-.38)/.12)**2;p.setX(i,p.getX(i)*f)}
  g.computeVertexNormals();
  const m=new T.Mesh(g,k.kit.mat(role,o));m.castShadow=m.receiveShadow=true;k.parent.add(m);return m;
 };
 const poly=points=>s=>{points.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));s.closePath()};
 // the same with soft corners
 const soft=(points,t=.3)=>s=>{const n=points.length;for(let i=0;i<n;i++){const a=points[(i+n-1)%n],b=points[i],c=points[(i+1)%n],p=[mix(b[0],a[0],t),mix(b[1],a[1],t)],q=[mix(b[0],c[0],t),mix(b[1],c[1],t)];i?s.lineTo(...p):s.moveTo(...p);s.quadraticCurveTo(...b,...q)}s.closePath()};
 const tyre=(k,r,x,z,t)=>{
  const side=Math.sign(x),lay=(R,w,off,role,o)=>{const m=k.cyl(R,R,w,x+side*off,0,z,role,o);m.rotation.z=Math.PI/2;m.position.y=r;return m};
  lay(r,t,0,'black',{seg:26,color:'#17191c'});lay(r*.68,t,.006,'metal',{seg:22,color:'#c3c8cd'});lay(r*.6,t,.008,'dark',{seg:22,color:'#3a3f45'});
  for(let i=0;i<3;i++){const b=k.box(.012,r*1.2,r*.16,x+side*(t/2+.008),r*.4,z,'metal',{color:'#c3c8cd',edges:false});b.position.y=r;b.rotation.x=i*Math.PI/3}
  lay(r*.17,t,.016,'metal',{seg:12});
 };
 const vehicle=k=>{
  const {w,d,h,parts}=k,c=looks[k.f.kind],paint={color:k.f.color||c.color},glass={color:'#1d252c',edges:false};
  const r=Math.min(c.r*Math.min(d/4.4,1.15)**.5,h*.3),low=c.high?h*.17:h*.125,belt=c.belt*h,gap=r*1.16,wb=c.wheels.map(z=>z*d);
  const top=c.body.map(([z,y])=>[z*d,y*h]),a=Math.asin(Math.max(-.95,Math.min(.95,(low-r)/gap)));
  skin(k,s=>{
   s.moveTo(top[0][0],low+.05);s.lineTo(top[0][0]+.05,low);
   // the arc joins itself to the line; a second point at the same place would tear the surface
   for(const z of wb)s.absarc(z,r,gap,Math.PI-a,a,true);
   const last=top.at(-1);s.lineTo(last[0]-.05,low);s.lineTo(last[0],low+.05);
   // outline from the front over the bonnet to the rear, with soft corners
   for(let i=top.length-1;i>=0;i--){const b=top[i],p=top[i+1],n=top[i-1];if(!p||!n){s.lineTo(...b);continue}s.lineTo(mix(b[0],p[0],.35),mix(b[1],p[1],.35));s.quadraticCurveTo(...b,mix(b[0],n[0],.35),mix(b[1],n[1],.35))}
   s.closePath();
  },w,0,'paint',paint,{bevel:.05,...c.van?{belt:h*.5,roof:h,lean:.1}:{}});
  // dark underside with the insides of the wheel arches
  k.box(w*.8,h*.25,d*.8,0,low+.02,0,'black',{color:'#15171a',edges:false});
  for(const z of wb)for(const x of [-1,1])tyre(k,r,x*(w/2-.115),z,.21);
  if(c.cabin){
   const [z0,z1,z2,z3]=c.cabin.map(z=>z*d),cw=w*.93,opt={belt,roof:h,lean:.2},under=belt-h*.05;
   if(c.open){
    k.box(w*.76,.02,(z3-z0)*.94,0,belt+h*.012,(z0+z3)/2-.03,'black',{color:'#26221f',edges:false});
    for(const x of [-1,1])for(const z of [.62,.2]){const s=mix(z0,z3,z);k.box(w*.29,h*.11,.4,x*w*.18,belt-h*.03,s,'fabric',{color:'#b08a62',edges:false});k.box(w*.29,h*.27,.11,x*w*.18,belt-.02,s-.23,'fabric',{color:'#b08a62',edges:false})}
    const ring=k.kit.cyl(k.parent,.17,.17,.025,w*.18,belt+h*.09,z3-.42,'black',{seg:20});ring.rotation.x=1.1;
    k.beam([0,belt,z3],[0,h*.97,z2],w*.78,'glass',.02);for(const x of [-1,1])k.beam([x*w*.41,belt-.02,z3+.02],[x*w*.38,h*.98,z2],.045,'black',.045,{color:paint.color});k.box(w*.77,.03,.04,0,h*.965,z2,'black',{color:paint.color,edges:false});
   }else{
    skin(k,soft([[z0,under],[z1,h*.985],[z2,h*.985],[z3,under]],.12),cw,0,'black',glass,{...opt,bevel:.03});
    const at=(z,y)=>[z,y],t=h*.045,rear=y=>mix(z0,z1,(y-under)/(h*.985-under)),front=y=>mix(z3,z2,(y-under)/(h*.985-under));
    skin(k,soft([[rear(h-t)-.015,h-t],[z1-.01,h],[z2+.01,h],[front(h-t)+.015,h-t]],.25),cw+.012,0,'paint',{...paint,edges:false},opt);
    const post=(b0,b1,t1,t0)=>{for(const x of [-1,1])skin(k,poly([at(b0,under),at(b1,under),at(t1,h-t*.6),at(t0,h-t*.6)]),.05,x*(cw/2-.018),'paint',{...paint,edges:false},opt)};
    post(z3-.09,z3+.015,z2+.02,z2-.075);
    // the last pillar carries more metal on a hatchback than on an estate
    const wide=c.pillars.length>1||c.van?.1:.2;post(z0-.015,z0+wide,z1+wide*.75,z1-.02);
    for(const p of c.pillars)post(p*d-.05,p*d+.05,p*d+.035,p*d-.045);
    if(c.rails)for(const x of [-1,1])k.box(.03,.03,(z2-z1)*.8,x*w*.34,h+.004,(z1+z2)/2,'metal',{edges:false});
    if(c.strip)k.box(cw*.68,.006,(z2-z1)*.9+.5,0,h-.003,(z1+z2)/2-.15,'black',{color:'#1d252c',edges:false});
   }
  }
  if(c.van){
   // windscreen and side windows of the driver's cabin only
   k.beam([0,.54*h,.383*d],[0,.925*h,.278*d],w*.82,'black',.03,glass);
   for(const x of [-1,1])skin(k,soft([[.17*d,.55*h],[.17*d,.87*h],[.268*d,.87*h],[.352*d,.55*h]],.12),.02,x*(w/2-.004),'black',glass,{belt:h*.5,roof:h,lean:.1});
   k.box(.016,h*.66,.012,w/2-.008,h*.24,d*.02,'dark',{edges:false});k.box(.016,h*.66,.012,w/2-.008,h*.24,-d*.2,'dark',{edges:false});k.box(.012,h*.66,.016,0,h*.24,-d*.49,'dark',{edges:false});
  }
  if(c.bed){
   const from=-.475*d,to=c.cabin[0]*d-.06,len=to-from;
   k.box(w*.8,.012,len,0,c.body[1][1]*h-.004,(from+to)/2,'black',{color:'#1a1c1f',edges:false});
   for(const x of [-1,1])k.box(.07,.05,len,x*(w*.44),c.body[1][1]*h,(from+to)/2,'dark',{edges:false});k.box(.02,.05,.05,0,c.body[1][1]*h,from,'dark');
  }
  // details: doors, handles, mirrors, lights, plates
  if(!c.van)for(const x of [-1,1]){
   const split=c.pillars.length?c.pillars.at(-1)*d:c.cabin[0]*d+.25,side=x*(w/2+.001),cut=z=>k.box(.004,belt-low-h*.1,.012,side,low+h*.07,z,'dark',{edges:false});
   cut(split);cut(c.cabin[3]*d-.12);if(c.pillars.length>1)cut(c.pillars[0]*d);
   for(const z of c.pillars.length>1?[split+.14,c.pillars[0]*d+.14]:[split+.14])k.box(.018,.022,.16,x*(w/2+.006),belt-h*.075,z,c.chrome?'metal':'paint',c.chrome?{edges:false}:{...paint,edges:false});
  }
  const mz=c.van?.33*d:c.cabin[3]*d-.2,my=c.van?h*.55:belt+h*.01;
  for(const x of [-1,1])k.box(.17,h*.075*(c.van?1.5:1),.09,x*(w/2+.05),my,mz,'paint',{...paint,edges:false});
  const nose=c.body.at(-2),fy=nose[1]*h,fz=nose[0]*d,ry=c.body[1][1]*h,rz=c.body[1][0]*d;
  parts.lights=[];
  for(const x of [-1,1]){
   if(c.chrome){const m=k.disc(.11,x*w*.34,fy+.02,fz+.02,'metal',.05);m;parts.lights.push(k.kit.sphere(k.parent,.09,x*w*.34,fy+.02,fz+.035,'emissive',{color:'#fff4cc',intensity:.55,detail:2}))}
   else parts.lights.push(k.box(w*.2,h*(c.strip?.025:.055),.05,x*w*.345,fy-h*.045,fz-.012,'emissive',{color:'#fff6da',intensity:.6,edges:false}));
   k.box(w*(c.van?.05:.17),h*(c.van?.16:.05),.03,x*w*(c.van?.455:.37),c.van?h*.36:ry-h*.13,rz-.004,'emissive',{color:'#c0281f',intensity:.35,edges:false});
  }
  if(c.strip)k.box(w*.5,.012,.03,0,fy-h*.033,fz+.004,'emissive',{color:'#fff6da',intensity:.5,edges:false});
  else k.box(w*.42,h*.075,.03,0,fy-h*.095,fz-.001,'black',{edges:false});
  for(const z of [-1,1]){
   k.box(w*.84,h*.075,.05,0,low+h*.02,z*(d*.49-.012),c.chrome?'metal':'dark',{edges:false});
   k.box(.46,.1,.012,0,low+h*.115,z*(d*.49+.006),'white',{color:'#f4f4ef',edges:false});
  }
  if(c.spoiler){for(const x of [-1,1])k.box(.04,.08,.1,x*w*.32,.72*h,-.43*d,'dark',{edges:false});k.box(w*.84,.025,.2,0,.72*h+.08,-.445*d,'paint',{...paint,edges:false})}
  if(c.charge)k.box(.006,.13,.15,-w/2-.001,belt-h*.17,-.36*d,'dark',{edges:false});
  parts.whole=true;
 };
 const V=tags=>({entity:'device_tracker',tags:'Auto Pkw Fahrzeug Wagen '+tags});
 const wall=(k,w,h,d,x,y,z)=>k.box(w,h,d,x,y,z,'white',{color:k.f.color||'#e7e3da'});
 const roof=(k,z=0,over=.12)=>{
  const {w,d,h}=k,kind=k.f.roof,c={color:k.f.roofColor||'#5b6167'};
  if(kind==='flat')k.box(w+over*2,.12,d+over*2,0,h,z,'dark',c);
  else if(kind==='glass'){k.box(w+over*2,.03,d+over*2,0,h+.03,z,'glass');for(let i=0;i<=3;i++)k.box(.05,.05,d+over*2,-w/2+i*w/3,h,z,'metal',{edges:false})}
  else if(kind==='gable'){const rise=w*.3,len=Math.hypot(w/2+over,rise*(1+2*over/w)),a=Math.atan2(rise,w/2);k.gable(w,rise,d,h,'white',{color:k.f.color||'#e7e3da'});for(const s of [-1,1]){const m=k.box(len,.07,d+over*2,0,0,z,'dark',{color:k.f.roofColor||'#8a4638'});m.position.set(s*(w/2+over)/2,h+rise/2-over*rise/w+.04,z);m.rotation.z=-s*a}}
 };
 // sectional door that is pulled up; the group hangs from the lintel
 const gate=(k,x,width,height,entity)=>{
  const z=k.d/2-.06,g=k.group(x,height,z),m=k.on(g),n=4;
  m.box(width,height,.045,0,-height,0,'white',{color:k.f.gateColor||'#f4f4f1'});
  for(let i=1;i<n;i++)m.box(width-.04,.018,.075,0,-height*i/n,0,'dark',{edges:false});
  m.box(.16,.03,.1,0,-height+.14,0,'metal',{edges:false});
  for(const s of [-1,1])k.box(.05,height,.1,x+s*(width/2+.025),0,z,'metal',{edges:false});
  (k.parts.gates=k.parts.gates||[]).push({g,entity});
 };
 const garage=(k,doors)=>{
  const {w,d,h}=k,t=.12,high=Math.min(h-.25,Math.max(1.8,h*.84)),mid=doors>1?.35:0,gw=(w-2*t-.3-mid*(doors-1))/doors;
  k.box(w,.03,d,0,0,0,'metal',{color:'#a9aaa7'});
  for(const x of [-1,1])wall(k,t,h,d,x*(w-t)/2,0,0);
  wall(k,w-2*t,h,t,0,0,-(d-t)/2);wall(k,w-2*t,h-high,t,0,high,(d-t)/2);
  for(const x of [-1,1])wall(k,.15,high,t,x*(w/2-t-.075),0,(d-t)/2);
  for(let i=1;i<doors;i++)wall(k,mid,high,t,(i-doors/2)*(gw+mid),0,(d-t)/2);
  for(let i=0;i<doors;i++)gate(k,(i-(doors-1)/2)*(gw+mid),gw,high,i?'entity2':'entity');
  // window at the side, lamp under the lintel
  k.box(.02,.5,1,-w/2-.005,h*.55,-d*.18,'dark',{edges:false});k.box(.02,.42,.92,-w/2-.012,h*.55+.04,-d*.18,'black',{color:'#7fa6bb',edges:false});
  roof(k);
 };
 const carport=(k,wood)=>{
  const {w,d,h}=k,role=wood?'wood':'metal',o=k.f.color?{color:k.f.color}:{},kind=k.f.roof||'flat',y=h-.27;
  for(const x of w>4.5&&!wood?[-1,0,1]:[-1,1])for(const z of [-1,0,1])if(x||z<1)k.box(.12,y,.12,x*(w/2-.08),0,z*(d/2-.08),role,o);
  for(const x of [-1,1])k.box(.1,.15,d+.2,x*(w/2-.08),y,0,role,o);
  const n=Math.max(4,Math.round(d/.9));for(let i=0;i<=n;i++)k.box(w+.2,.1,.06,0,y+.02,-d/2+i*d/n,role,{...o,edges:false});
  if(kind!=='open'){const f={...k.f,roof:kind};roof({...k,f,h:h-.12},0,.15)}
 };
 add('Auto & Garage',[
  ['car','Kompaktwagen',1.82,4.35,1.47,vehicle,V('Golfklasse Limousine')],
  ['city_car','Kleinwagen',1.68,3.65,1.5,vehicle,V('Stadtauto klein')],
  ['sedan_car','Limousine',1.84,4.8,1.44,vehicle,V('Stufenheck')],
  ['estate_car','Kombi',1.84,4.8,1.48,vehicle,V('Familienauto')],
  ['suv','SUV',1.9,4.65,1.7,vehicle,V('Geländewagen')],
  ['electric_car','Elektroauto',1.88,4.7,1.46,vehicle,V('E-Auto Stromer Wallbox')],
  ['sports_car','Sportwagen',1.9,4.5,1.28,vehicle,V('Coupé')],
  ['convertible','Cabrio',1.8,4.25,1.34,vehicle,V('offen Roadster')],
  ['classic_car','Oldtimer',1.6,4.05,1.5,vehicle,V('Klassiker')],
  ['minivan','Kleinbus',1.95,4.95,1.95,vehicle,V('Van Bus Familienauto')],
  ['delivery_van','Transporter',2.02,5.6,2.45,vehicle,V('Lieferwagen Kastenwagen')],
  ['pickup_truck','Pick-up',1.92,5.3,1.8,vehicle,V('Ladefläche Geländewagen')],
  ['garage','Garage',3.2,6,2.6,k=>garage(k,1),{entity:'cover',tags:'Auto Einzelgarage Fertiggarage Tor Garagentor'}],
  ['garage_double','Doppelgarage, ein Tor',6,6,2.6,k=>garage(k,1),{entity:'cover',tags:'Auto Tor Garagentor breit'}],
  ['garage_two_doors','Doppelgarage, zwei Tore',6.4,6,2.6,k=>garage(k,2),{entity:'cover',tags:'Auto Tor Garagentor'}],
  ['carport','Carport',3,5.5,2.4,k=>carport(k,false),{tags:'Auto Unterstand Stellplatz Metall'}],
  ['carport_wood','Carport aus Holz',3.2,5.5,2.4,k=>carport(k,true),{tags:'Auto Unterstand Stellplatz'}],
  ['carport_double','Doppelcarport',5.8,5.5,2.4,k=>carport(k,false),{tags:'Auto Unterstand Stellplatz'}],
  ['parking_space','Stellplatz',2.6,5.2,.03,k=>{const {w,d}=k;k.box(w,.015,d,0,0,0,'dark',{color:k.f.color||'#6c6f72',edges:false});for(const x of [-1,1])k.box(.1,.006,d,x*(w/2-.05),.015,0,'white',{edges:false});k.box(w,.006,.1,0,.015,-d/2+.05,'white',{edges:false})},{tags:'Parkplatz Auto Markierung Hof'}],
  ['tyre_rack','Reifenregal',1.1,.45,1.5,k=>{const {w,d,h}=k;for(const x of [-1,1])for(const z of [-1,1])k.box(.04,h,.04,x*(w/2-.02),0,z*(d/2-.02),'metal');for(const y of [.12,h*.56]){for(const z of [-1,1])k.box(w,.04,.04,0,y,z*d*.3,'metal',{edges:false});for(let i=0;i<4;i++){const x=(i-1.5)*(w-.1)/4;for(const [r,t,role] of [[.31,.2,'black'],[.2,.205,'metal']]){const m=k.cyl(r,r,t,x,0,0,role,{seg:22});m.rotation.z=Math.PI/2;m.position.y=y+.3}}}},{tags:'Autoreifen Winterreifen Räder Werkstatt'}]
 ]);
}
/** Doors of the garages follow their covers or contacts: called with every update and while they move. */
export function gates(entry,states,anims){
 for(const p of entry.parts.gates||[]){
  const id=entry.f[p.entity],s=id&&states[id],at=s?.attributes?.current_position;
  p.target=!id||!s||['unavailable','unknown'].includes(s.state)?(id&&p.target!=null?p.target:entry.f.gateOpen?1:0):at!=null?at/100:['open','opening','on'].includes(s.state)?1:0;
  if(p.cur==null){p.cur=p.target;hang(p)}else if(p.cur!==p.target)anims.add(entry);
 }
}
const hang=p=>{p.g.scale.y=Math.max(.03,1-p.cur)};
export function moveGates(entry,dt){
 let busy=false;
 for(const p of entry.parts.gates||[])if(p.cur!==p.target){p.cur+=Math.sign(p.target-p.cur)*Math.min(Math.abs(p.target-p.cur),dt*.6);hang(p);busy=busy||p.cur!==p.target}
 return busy;
}
/** A garage door never moves with a single tap: the tap opens its window with the buttons. */
export const careful=kind=>isGarage(kind||'');
/** Drawing order in the plan: what holds something comes first. */
export const order=list=>[...list].sort((a,b)=>holds(b.kind)-holds(a.kind));
