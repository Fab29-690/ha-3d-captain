// Bins and mailboxes. All of them take a colour of their own, bins with a lid also a second one for it.
// parts.mail = shown only while there is mail, parts.flag = turns up while there is mail.
export function outdoor(add,{wheel}){
 const body=(k,c='#4b5157')=>({color:k.f.color||c}),lid=(k,c)=>({color:k.f.lidColor||k.f.color||c||'#4b5157'});
 // tapered body: narrow at the bottom, as real bins are
 const barrel=(k,{w,d,h,y=0,z=0,color,taper=.82})=>{const n=6;for(let i=0;i<n;i++){const s=taper+(1-taper)*(i+.5)/n;k.box(w*s,h/n+.002,d*s,0,y+i*h/n,z,'dark',{...color,edges:false})}};
 const cart=(k,ribs)=>{
  const {w,d,h}=k,c=body(k),l=lid(k),top=h*.9;
  barrel(k,{w:w*.94,d:d*.86,h:top-.06,y:.06,z:.02,color:c});
  k.box(w,.05,d*.94,0,top-.06,.01,'dark',c);
  k.box(w*.98,.045,d*.9,0,top,.03,'dark',l);k.box(w*.8,.03,d*.7,0,top+.04,.02,'dark',l);
  k.box(w*.5,.03,.05,0,top-.005,d*.49,'dark',l);
  for(const x of [-1,1]){wheel(k,.1,x*w*.36,-d*.4,.05);k.box(.03,.05,.1,x*w*.36,top-.02,-d*.47,'dark',c)}
  const g=k.cyl(.016,.016,w*.78,0,0,-d*.49,'dark',{...c,seg:8});g.rotation.z=Math.PI/2;g.position.y=top+.01;
  if(ribs)for(const x of [-.22,.22])k.box(.025,top*.6,.02,x*w,.2,d*.42,'dark',{...c,edges:false});
  k.box(w*.42,.12,.006,0,top*.62,d*.435,'white',{edges:false});
 };
 const slot=(k,w,x,y,z)=>{k.box(w,.022,.006,x,y,z,'black',{edges:false})};
 // letters looking out of the slot
 const letters=(k,w,x,y,z)=>{const g=k.group(x,y,z),m=k.on(g);g.rotation.x=.25;m.box(w*.86,.06,.008,0,0,.012,'white',{color:'#fdfbf4'});m.box(w*.7,.045,.008,w*.04,.018,.024,'white',{color:'#cfe0ee',edges:false});m.box(.03,.022,.004,w*.28,.034,.03,'red',{color:'#c8452e',edges:false});g.visible=false;k.parts.mail=g};
 add('Müll & Post',[
  ['bin','Mülltonne 240 l',.58,.73,1.07,k=>cart(k,true),{entity:'sensor',tags:'Abfalltonne Restmüll Papiertonne Biotonne Wertstofftonne gelbe Tonne blaue braune schwarze Müll'}],
  ['bin_narrow','Mülltonne 120 l',.48,.55,.93,k=>cart(k,false),{entity:'sensor',tags:'Abfalltonne klein Restmüll Papiertonne Biotonne gelbe Tonne Müll'}],
  ['waste_container','Müllcontainer 1100 l',1.37,1.07,1.4,k=>{const {w,d,h}=k,c=body(k),l=lid(k),b=.2,top=h*.82;barrel(k,{w:w*.96,d:d*.92,h:top-b,y:b,color:c,taper:.88});k.box(w,.06,d*.98,0,top-.05,0,'dark',c);
   const m=k.cyl(d*.5,d*.5,w*.97,0,0,0,'dark',{...l,seg:28});m.rotation.z=Math.PI/2;m.scale.x=.36;m.position.y=top;
   for(const x of [-1,1]){for(const z of [-1,1])wheel(k,.09,x*w*.38,z*d*.34,.05);k.box(.03,.22,d*.3,x*w*.5,top-.28,0,'metal')}for(const x of [-.3,0,.3])k.box(.03,(top-b)*.8,.02,x*w,b+.05,d*.44,'dark',{...c,edges:false});k.box(w*.4,.03,.05,0,top+.02,d*.5,'dark',l)},{entity:'sensor',tags:'Mülltonne Großbehälter Mehrfamilienhaus Papier Restmüll'}],
  ['food_caddy','Bioeimer',.32,.4,.42,k=>{const {w,d,h}=k,c=body(k,'#7a5230'),l=lid(k,'#7a5230');barrel(k,{w:w*.92,d:d*.86,h:h*.82,color:c});k.box(w,.045,d*.95,0,h*.82,0,'dark',l);k.box(w*.8,.02,d*.7,0,h*.82+.045,0,'dark',l);const g=k.cyl(.012,.012,w*.9,0,0,d*.47,'dark',{...c,seg:8});g.rotation.z=Math.PI/2;g.position.y=h*.7},{entity:'sensor',tags:'Biotonne Kompost Küchenabfall klein Food'}],
  ['yellow_sacks','Gelbe Säcke',1,.6,.7,k=>{const {w,d,h}=k,c={color:k.f.color||'#f2cf3a'};for(const [x,z,s] of [[-.26,0,1],[.24,.06,.86],[0,-.12,.76]]){const m=k.ball(.5,x*w,h*.4*s,z*d,'fabric',{...c,detail:2});m.scale.set(w*.5*s,h*.84*s,d*.72*s);k.cyl(.05,.018,.09*s,x*w,h*.79*s,z*d,'fabric',{...c,seg:9})}},{entity:'sensor',tags:'Gelber Sack Müllsack Wertstoff Verpackung Beutel'}],
  ['paper_bundle','Altpapier',.45,.35,.32,k=>{const {w,d,h}=k,n=9;for(let i=0;i<n;i++)k.box(w-(i*7%4)*.012,h/n-.003,d-(i*5%3)*.012,(i%3-1)*.006,i*h/n,0,'white',{color:k.f.color||['#d9cdb6','#c8b48f','#e8e4da'][i%3],edges:false});k.box(.014,h+.006,d+.012,0,0,0,'wood',{color:'#8b6a45',edges:false});k.box(w+.012,h+.006,.014,0,0,0,'wood',{color:'#8b6a45',edges:false})},{entity:'sensor',tags:'Papier Pappe Karton Bündel Müll'}],
  ['glass_basket','Altglaskorb',.42,.3,.36,k=>{const {w,d,h}=k,c=body(k,'#5f7f8c');barrel(k,{w,d,h:h*.55,color:c,taper:.88});for(let i=0;i<6;i++){const x=(i%3-1)*w*.28,z=(i<3?-1:1)*d*.2,g={color:['#4c7a4a','#7a4a22','#a9c9c2'][i%3]};k.cyl(.036,.036,h*.55,x,h*.2,z,'glass',{...g,seg:12});k.cyl(.013,.03,h*.22,x,h*.75,z,'glass',{...g,seg:12})}},{entity:'sensor',tags:'Glas Flaschen Müll Kiste'}],
  ['mailbox','Briefkasten auf Pfosten',.38,.24,1.25,k=>{const {w,d,h}=k,c=body(k,'#3f474e'),b=.42,y=h-b;k.box(.07,y,.05,0,0,0,'metal');k.box(w*.7,.02,d,0,0,0,'metal');k.box(w,b-.03,d,0,y,0,'dark',c);k.box(w+.02,.03,d+.05,0,h-.03,.015,'dark',lid(k,'#3f474e'));k.box(w*.8,.075,.012,0,h-.13,d/2+.006,'dark',{...lid(k,'#3f474e'),edges:false});slot(k,w*.76,0,h-.142,d/2+.012);k.box(w*.8,b*.55,.008,0,y+.03,d/2+.002,'dark',c);k.cyl(.009,.009,.012,w*.3,y+.12,d/2+.006,'metal',{seg:10});k.box(w*.3,.03,.004,-w*.2,y+.2,d/2+.008,'white',{edges:false});letters(k,w*.8,0,h-.13,d/2)},{entity:'binary_sensor',tags:'Post Brief Zeitung Postkasten'}],
  ['mailbox_wall','Wandbriefkasten',.38,.12,.36,k=>{const {w,d,h}=k,c=body(k,'#e9ebec');k.box(w,h-.02,d,0,0,0,'white',c);k.box(w+.02,.025,d+.03,0,h-.025,.01,'white',lid(k,'#e9ebec'));slot(k,w*.74,0,h-.075,d/2+.004);k.box(w*.24,.03,.004,0,h*.45,d/2+.004,'metal',{edges:false});k.line(w*.84,.006,0,h*.68);k.cyl(.009,.009,.012,w*.34,h*.3,d/2+.006,'metal',{seg:10});letters(k,w*.74,0,h-.07,d/2)},{elev:1.05,entity:'binary_sensor',tags:'Post Brief Wand Postkasten Haustür'}],
  ['mailbox_flag','Briefkasten mit Fahne',.24,.5,1.25,k=>{const {w,d,h}=k,c=body(k,'#3e6b8a'),b=.26,y=h-b;k.box(.09,y,.09,0,0,-.02,'wood');k.box(w,b*.55,d,0,y,0,'dark',c);const m=k.cyl(w/2,w/2,d,0,0,0,'dark',{...c,seg:24});m.rotation.x=Math.PI/2;m.position.y=y+b*.55;k.box(.03,.02,.03,0,y+b*.7,d/2+.01,'metal');const g=k.group(w/2+.012,y+b*.5,d*.12),f=k.on(g);f.box(.012,.17,.02,0,0,0,'red',{color:'#d23b2e'});f.box(.012,.06,.08,0,.12,.03,'red',{color:'#d23b2e'});g.rotation.x=-Math.PI/2;k.parts.flagUp=g},{entity:'binary_sensor',tags:'Post Brief amerikanisch US Postkasten'}],
  ['mailbox_group','Briefkastenanlage',1.15,.3,1.55,k=>{const {w,d,h}=k,c=body(k,'#5b636a');for(const x of [-1,1])k.box(.05,h,.05,x*(w/2-.03),0,0,'metal');k.box(w-.12,.82,d,0,h-.86,0,'metal',c);for(let i=0;i<3;i++)for(let j=0;j<2;j++){const x=(i-1)*(w-.14)/3,y=h-.84+j*.4;k.box((w-.2)/3,.37,.012,x,y,d/2+.004,'dark',lid(k,'#5b636a'));slot(k,.2,x,y+.31,d/2+.012);k.box(.09,.022,.004,x,y+.2,d/2+.012,'white',{edges:false})}letters(k,.22,0,h-.13,d/2+.005)},{entity:'binary_sensor',tags:'Post Brief Mehrfamilienhaus Wohnanlage Klingel'}],
  ['parcel_box','Paketbox',.55,.48,1.15,k=>{const {w,d,h}=k,c=body(k,'#4b5157'),l=lid(k,'#4b5157');k.box(w,h-.05,d,0,.03,0,'dark',c);k.box(w+.03,.035,d+.03,0,h-.035,.01,'dark',l);k.box(w*.88,h*.58,.01,0,.08,d/2+.003,'dark',l);k.box(w*.88,h*.2,.01,0,h*.7,d/2+.003,'dark',l);slot(k,w*.6,0,h*.83,d/2+.01);k.box(.02,.12,.03,w*.34,h*.36,d/2+.015,'metal');letters(k,w*.55,0,h*.84,d/2+.004)},{entity:'binary_sensor',tags:'Paket Post Paketkasten Lieferung Briefkasten'}]
 ]);
}
