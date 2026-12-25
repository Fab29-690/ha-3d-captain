import {pad,foliage,blades,folds,dye,random} from './Forms.js';
// The basic furniture of the first library in natural shapes, for the tablet views. Same outer size, same moving and
// glowing parts (k.parts) as the plain models, so plans, colours and connected devices keep working.
// width along x, depth along z (front = +z), standing on y = 0. y of a part is its underside.
const palette=['#7d4a3c','#3f5a72','#c9b78f','#54684f','#74606f','#b68a4c','#d9d2c4','#39424c','#9c6b55','#8a9aa0'];
const mesh=(k,g,material,x=0,y=0,z=0,to=k.parent)=>{const m=new k.three.Mesh(g,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;to.add(m);return m};
/** Upholstery */
const soft=(k,w,h,d,x,y,z,{role='fabric',tint=role==='fabric'?k.tint:{},to,...o}={})=>mesh(k,pad(k.three,w,h,d,{fine:k.kit.detail??1,...o}),k.kit.mat(role,tint),x,y+h/2,z,to);
/** Many colours, one material */
const paint=(k,g,color,x,y,z,to)=>{const m=k.kit.mat('white',{painted:1});m.vertexColors=true;m.color.set('#ffffff');return mesh(k,dye(k.three,g,color),m,x,y,z,to)};
const green=(k,g,x,y,z)=>{const m=k.kit.mat('leaf',{color:'#5f8f4a',leafy:1});m.vertexColors=true;m.side=k.three.DoubleSide;return mesh(k,g,m,x,y,z)};
const peg=(k,x,z,h,{r=.022,role='wood',lean=.03,y=0}={})=>{
 // slightly splayed and thinner at the floor
 const m=k.cyl(r,r*.62,h,x,y,z,role,{seg:12}),sx=Math.sign(x)||0,sz=Math.sign(z)||0;m.rotation.set(-sz*lean,0,sx*lean);return m;
};
const pegs=(k,h,inset,o)=>{for(const x of [-1,1])for(const z of [-1,1])peg(k,x*(k.w/2-inset),z*(k.d/2-inset),h,o)};
const bar=(k,w,x,y,z,to=k)=>{to.box(w,.012,.018,x,y,z+.02,'metal',{edges:false});for(const s of [-1,1])to.box(.01,.01,.02,x+s*(w/2-.015),y+.001,z+.008,'metal',{edges:false})};
const knob=(k,x,y,z)=>k.disc(.013,x,y,z,'metal',.022,{seg:12});
/** Doors or drawers with real gaps on a body */
function fronts(k,{x=0,y,z,w,h,cols=1,rows=1,role='white',grip='bar',gap=.005,o={}}){
 const cw=w/cols,rh=h/rows;
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
  const cx=x-w/2+(i+.5)*cw,cy=y+j*rh;
  k.box(cw-gap,rh-gap,.018,cx,cy+gap/2,z+.009,role,{edges:false,...o});
  if(grip==='bar')bar(k,Math.min(.16,cw*.45),cx,cy+rh-.055,z+.018);
  else if(grip==='knob')knob(k,cx,cy+rh/2,z+.03);
  else if(grip==='tall'){const s=i%2?-1:1;k.box(.012,Math.min(.32,rh*.4),.016,cx+s*(cw/2-.045),cy+rh*.42,z+.034,'metal',{edges:false})}
 }
}
function chairAt(k,x,z,rot=0,to=k.parent){
 const c=new k.three.Group();c.position.set(x,0,z);c.rotation.y=rot;to.add(c);const q=k.on(c);
 for(const a of [-1,1]){peg(q,a*.18,.17,.44,{r:.019});const m=q.box(.032,.9,.028,a*.18,0,-.19,'wood',{edges:false});m.rotation.x=-.06}
 for(const a of [-1,1])q.box(.02,.03,.34,a*.18,.37,-.01,'wood',{edges:false});
 q.box(.43,.026,.42,0,.435,.005,'wood',{edges:false});
 soft(q,.39,.045,.37,0,.455,.01,{tint:{color:'#8f8579'},puff:.008,r:.02,to:c});
 for(const [y,h] of [[.62,.05],[.74,.05],[.85,.075]])q.box(.35,h,.018,0,y,-.2-(y-.45)*.05,'wood',{edges:false});
}
function books(k,x0,x1,y,z,depth,room,next){
 let x=x0+.008;
 while(x<x1-.03){
  const w=.018+next()*.028,h=Math.min(room-.035,.17+next()*.1);
  if(next()<.07){x+=.05+next()*.09;continue}
  if(x+w>x1)break;
  const g=new k.three.BoxGeometry(w-.002,h,depth*(.62+next()*.2)),m=paint(k,g,palette[next()*palette.length|0],x+w/2,y+h/2,z+depth*.04);
  if(next()<.05&&x+w+.05<x1){m.rotation.z=-.16;x+=.045}
  x+=w;
 }
}
function vase(k,x,y,z,color,s=1){
 const v=(a,b)=>new k.three.Vector2(a*s,b*s);
 paint(k,new k.three.LatheGeometry([v(0,0),v(.045,0),v(.065,.05),v(.06,.1),v(.03,.15),v(.035,.18),v(.028,.18)],20),color,x,y,z);
}
function shelving(k,cols,rows,gapEvery){
 const {w,h,d}=k,next=random(Math.round(w*100)+cols*7+rows),t=.022,bh=(h-.05-t)/rows,cw=(w-t)/cols;
 k.box(w-.01,h-.05,.008,0,.05,-d/2+.006,'wood',{edges:false});k.box(w-.03,.05,d-.04,0,0,0,'wood',{edges:false});
 for(let i=0;i<=cols;i++)k.box(t,h-.05,d,-w/2+t/2+i*cw,.05,0,'wood',{edges:false});
 for(let j=0;j<=rows;j++)k.box(w-t,t,d-.012,0,.05+j*bh,.0,'wood',{edges:false});
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
  const a=-w/2+t+i*cw,b=a+cw-t,y=.05+j*bh+t,room=bh-t;
  if((i*2+j*3)%gapEvery===1){vase(k,a+(b-a)*.3,y,0,palette[(i+j*3)%palette.length],Math.min(1,room/.24));books(k,a+(b-a)*.55,b,y,0,d,room,next)}
  else books(k,a,(i+j)%3===2?a+(b-a)*.68:b,y,0,d,room,next);
 }
}
/** A run of kitchen units along x */
function units(k,w,d,{hob,sink,upper=true}={}){
 const n=Math.max(1,Math.round(w/.6)),F=d/2-.02;
 k.box(w-.02,.1,d-.08,0,0,-.03,'dark',{edges:false});k.box(w,.76,d-.02,0,.1,-.01,'white',{edges:false});
 for(let i=0;i<n;i++){const x=-w/2+(i+.5)*w/n;if(i%3===1)fronts(k,{x,y:.105,z:F,w:w/n,h:.75,rows:3});else fronts(k,{x,y:.105,z:F,w:w/n,h:.75})}
 k.box(w+.01,.038,d+.025,0,.86,.008,'dark',{edges:false});
 k.box(w,.55,.012,0,.898,-d/2+.006,'light_wood',{edges:false});
 if(hob!=null){
  k.box(.58,.006,.5,hob,.898,.01,'black',{edges:false});
  for(const [x,z,r] of [[-.14,-.11,.085],[.14,-.11,.07],[-.14,.12,.07],[.14,.12,.095]]){const m=new k.three.Mesh(new k.three.TorusGeometry(r,.0025,4,28),k.kit.mat('metal'));m.rotation.x=Math.PI/2;m.position.set(hob+x,.905,.01+z);k.parent.add(m)}
 }
 if(sink!=null)basin(k,sink,.9,.0,.5,.38,'metal');
 if(upper){k.box(w,.7,.33,0,1.48,-d/2+.165,'white',{edges:false});for(let i=0;i<n;i++)fronts(k,{x:-w/2+(i+.5)*w/n,y:1.48,z:-d/2+.33,w:w/n,h:.7,grip:''})}
}
/** The warm tone is only as opaque as it glows: a cold radiator shows no dark plate, a heating one turns orange by day too. */
const warmth=(k,m)=>{Object.assign(m.material,{transparent:true,depthWrite:false});m.material.customProgramCacheKey=()=>'captain-warmth';
 m.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=clamp(max(emissive.r,max(emissive.g,emissive.b))*1.2,0.,.7);\n#include <opaque_fragment>')};m.castShadow=m.receiveShadow=false;return m};
/** Sunken bowl with rim and tap */
function basin(k,x,y,z,w,d,role='white'){
 for(const s of [-1,1]){k.box(w,.014,.03,x,y,z+s*(d/2-.015),role,{edges:false});k.box(.03,.014,d,x+s*(w/2-.015),y,z,role,{edges:false})}
 k.box(w-.05,.004,d-.05,x,y+.001,z,role==='metal'?'dark':'metal',{edges:false});k.disc(.02,x,y+.006,z,'metal',.004,{seg:14}).rotation.x=0;
 tap(k,x,y+.01,z-d/2-.02);
}
function tap(k,x,y,z,s=1){
 k.cyl(.014*s,.017*s,.2*s,x,y,z,'metal',{seg:14});
 const m=new k.three.Mesh(new k.three.TorusGeometry(.055*s,.01*s,8,14,Math.PI),k.kit.mat('metal'));m.rotation.y=-Math.PI/2;m.position.set(x,y+.2*s,z+.055*s);m.castShadow=true;k.parent.add(m);
 k.box(.05*s,.01*s,.012*s,x+.03*s,y+.08*s,z,'metal',{edges:false});
}
const bowl=(k,x,y,z,w,d,h,role='white')=>{
 const v=(a,b)=>new k.three.Vector2(a,b),g=new k.three.LatheGeometry([v(0,.02*h),v(.3,0),v(.42,.35*h),v(.5,h),v(.47,h),v(.38,.4*h),v(.2,.12*h),v(0,.1*h)],30),m=mesh(k,g,k.kit.mat(role,{sided:1}),x,y,z);
 m.material.side=k.three.DoubleSide;m.scale.set(w,1,d);return m;
};
const pot=(k,r,h,role='white')=>{
 const v=(a,b)=>new k.three.Vector2(a,b);mesh(k,new k.three.LatheGeometry([v(0,0),v(r*.72,0),v(r*.96,h*.86),v(r,h),v(r*.9,h),v(r*.86,h*.86)],28),k.kit.mat(role));k.cyl(r*.88,r*.88,.02,0,h*.83,0,'trunk',{seg:22});
};
/** Boughs in layers, wide below and short at the top */
const boughs=(k,h,r,from)=>{
 const n=(k.kit.detail??1)?9:6,m=k.kit.mat('leaf',{color:'#4b7550',leafy:1});m.vertexColors=true;m.side=k.three.DoubleSide;
 for(let i=0;i<n;i++){const f=i/n,R=r*(1-f*.9);mesh(k,blades(k.three,{n:Math.round((k.kit.detail??1?38:22)-15*f),length:R*1.12,width:R*.085,rise:.38,droop:.75,seed:i*7+5,fine:0}),m,0,from+(h-from)*(.07+f*.9),0).rotation.y=i*.7}
 k.cyl(.012,r*.13,h*.96,0,0,0,'trunk',{seg:12});
};
const sofa=k=>{
 const {w,h,d}=k,arm=Math.min(.2,w*.18),seat=Math.min(.44,h*.52),inner=w-2*arm,n=Math.max(1,Math.round(inner/.78)),cw=inner/n;
 pegs(k,.12,.09,{r:.024,lean:.1});
 soft(k,w-.02,.17,d-.04,0,.11,0,{r:.04});
 for(const s of [-1,1])soft(k,arm,Math.min(.52,h*.62),d-.02,s*(w/2-arm/2),.12,.005,{r:.075,puff:.012});
 soft(k,w-.06,h-.2,.17,0,.14,-d/2+.095,{r:.07});
 for(let i=0;i<n;i++){
  const x=-inner/2+(i+.5)*cw;
  soft(k,cw-.008,.17,d-.2,x,seat-.17,.09,{r:.05,puff:.022});
  soft(k,cw-.015,h-seat-.01,.17,x,seat-.005,-d/2+.235,{r:.07,puff:.035,flat:false}).rotation.x=-.16;
 }
 if(w>1.4)for(const [x,a] of [[-inner/2+.24,.35],[inner/2-.24,-.3]]){const m=soft(k,.4,.38,.13,x,seat+.01,-d/2+.4,{tint:{color:'#b3906f'},r:.055,puff:.05,flat:false});m.rotation.set(-.32,a,0)}
};
const bed=k=>{
 const {w,h,d,parts}=k,two=w>1.25,top=Math.max(.42,Math.min(.62,h));
 for(const x of [-1,1])for(const z of [-1,1])k.box(.06,.12,.06,x*(w/2-.08),0,z*(d/2-.1),'wood',{edges:false});
 k.box(w,.18,d-.04,0,.1,.02,'wood',{edges:false});
 k.box(w+.02,1,.05,0,.06,-d/2+.025,'wood',{edges:false});
 for(const s of two?[-1,1]:[0])soft(k,two?w/2-.03:w-.05,.56,.07,s*w/4,.45,-d/2+.075,{tint:{color:'#958b80'},r:.03,puff:.015,flat:false});
 soft(k,w-.04,top-.2,d-.12,0,.2,.03,{role:'white',r:.05});
 for(const s of two?[-1,1]:[0]){const m=soft(k,two?w/2-.13:w-.2,.15,.42,s*w/4,top-.015,-d/2+.34,{role:'white',r:.07,puff:.04});m.rotation.x=.22}
 // turned-down edge of the blanket
 soft(k,w+.03,.05,.24,0,top-.01,-d/2+.74,{role:'white',r:.024,puff:.008});
 parts.glow=soft(k,w+.05,.13,d-.86,0,top-.075,d/2-(d-.86)/2-.0,{r:.055,puff:.03});
};
const wardrobe=k=>{
 const {w,h,d}=k,n=Math.max(1,Math.round(w/.5));
 k.box(w-.03,.07,d-.05,0,0,-.01,'dark',{edges:false});k.box(w,h-.07,d-.02,0,.07,-.01,'white',{edges:false});
 fronts(k,{y:.075,z:d/2-.02,w:w-.004,h:h-.1,cols:n,grip:'tall'});k.box(w+.012,.022,d+.012,0,h-.022,0,'white',{edges:false});
};
const table=(k,{apron=true,shelf=false}={})=>{
 const {w,h,d}=k;k.box(w,.032,d,0,h-.032,0,'wood',{edges:false});
 pegs(k,h-.032,.07,{r:.03,lean:.035});
 if(apron)for(const s of [-1,1]){k.box(w-.2,.06,.018,0,h-.092,s*(d/2-.07),'wood',{edges:false});k.box(.018,.06,d-.2,s*(w/2-.07),h-.092,0,'wood',{edges:false})}
 if(shelf)k.box(w-.16,.018,d-.16,0,h*.32,0,'wood',{edges:false});
};
const appliance=k=>{
 const {w,h,d}=k;k.box(w-.02,.05,d-.05,0,0,-.01,'dark',{edges:false});k.box(w,h-.05,d-.01,0,.05,-.005,'white',{edges:false});
 k.box(w-.01,.004,.006,0,h-.13,d/2-.005,'dark',{edges:false});k.box(w*.26,.07,.008,-w*.33,h-.108,d/2-.003,'white',{edges:false});
 k.disc(.026,0,h-.072,d/2+.004,'metal',.02);k.box(w*.24,.032,.006,w*.28,h-.09,d/2-.002,'black',{edges:false});
};
const washer=k=>{
 appliance(k);const {d,parts,f,three:T}=k,y=Math.min(.42,k.h*.5);
 const ring=mesh(k,new T.TorusGeometry(.17,.026,12,36),k.kit.mat('metal'),0,y,d/2+.006);
 k.disc(.152,0,y,d/2,'dark',.012);
 parts.glow=new T.Mesh(new T.CircleGeometry(.146,32),k.kit.mat('emissive',{color:f.kind==='dryer'?'#ffb000':'#00e5ff',intensity:0}));
 parts.glow.position.set(0,y,d/2+.0085);parts.glow.material.roughness=.12;k.parent.add(parts.glow);
 const grip=k.box(.02,.075,.02,.163,y-.037,d/2+.024,'metal',{edges:false});parts.spin=ring;ring.attach?.(grip);
};
export const real={
 sofa,armchair:sofa,
 sofa_l:k=>{
  const {w,h,d}=k,sd=Math.min(.98,d*.62),arm=.2,seat=.42,long=w-arm-sd,n=Math.max(1,Math.round(long/.75)),cw=long/n,x1=w/2-sd/2;
  for(const [x,z] of [[-w/2+.1,-d/2+.1],[-w/2+.1,-d/2+sd-.1],[w/2-.1,-d/2+.1],[w/2-.1,d/2-.1],[w/2-sd+.1,d/2-.1]])peg(k,x,z,.12,{r:.024,lean:.05});
  soft(k,w-.02,.18,sd-.03,0,.11,-d/2+sd/2,{r:.04});soft(k,sd-.02,.18,d-sd+.1,x1,.11,d/2-(d-sd+.1)/2,{r:.04});
  soft(k,arm,.52,sd-.02,-w/2+arm/2,.12,-d/2+sd/2,{r:.075,puff:.012});
  soft(k,w-.04,h-.2,.17,0,.14,-d/2+.095,{r:.07});
  for(let i=0;i<n;i++){
   const x=-w/2+arm+(i+.5)*cw;
   soft(k,cw-.008,.17,sd-.2,x,seat-.17,-d/2+sd/2+.09,{r:.05,puff:.022});
   soft(k,cw-.015,h-seat,.17,x,seat-.005,-d/2+.235,{r:.07,puff:.035,flat:false}).rotation.x=-.16;
  }
  soft(k,sd-.02,.17,d-.2,x1,seat-.17,.09,{r:.05,puff:.022});
  soft(k,sd-.03,h-seat,.17,x1,seat-.005,-d/2+.235,{r:.07,puff:.035,flat:false}).rotation.x=-.16;
  for(const [x,a] of [[-w/2+arm+.24,.35],[-w/2+arm+.62,.12],[w/2-.32,-.3]]){const m=soft(k,.4,.38,.13,x,seat+.01,-d/2+.4,{tint:{color:'#b3906f'},r:.055,puff:.05,flat:false});m.rotation.set(-.32,a,0)}
 },
 recliner:k=>{
  const {w,h,d}=k;soft(k,w-.06,.2,d*.75,0,.09,.05,{r:.05});k.cyl(.24,.26,.09,0,0,.03,'dark',{seg:28});
  soft(k,w-.34,.17,d*.72,0,.29,.09,{r:.06,puff:.025});
  for(const s of [-1,1])soft(k,.16,.36,d*.74,s*(w/2-.08),.24,.05,{r:.07,puff:.012});
  soft(k,w-.3,h-.38,.2,0,.4,-d/2+.14,{r:.08,puff:.035,flat:false}).rotation.x=-.25;
 },
 beanbag:k=>{const m=soft(k,k.w,k.h*.8,k.d,0,0,0,{r:.3,puff:.06});m.rotation.y=.4;soft(k,k.w*.72,k.h*.5,k.d*.42,0,k.h*.45,-k.d*.2,{r:.2,puff:.03,flat:false}).rotation.x=-.3},
 chair:k=>chairAt(k,0,0),
 dining_table:k=>{
  table(k);const {w,d}=k,n=Math.max(1,Math.round(w/.6));
  for(let i=0;i<n;i++){const x=-w/2+(i+.5)*(w/n);chairAt(k,x,d/2+.22,Math.PI);chairAt(k,x,-d/2-.22,0)}
 },
 coffee_table:k=>table(k,{apron:false,shelf:true}),
 garden_table:k=>{
  const {w,h,d}=k,n=Math.max(4,Math.round(d/.11));
  for(let i=0;i<n;i++)k.box(w,.026,d/n-.008,0,h-.026,-d/2+(i+.5)*d/n,'wood',{edges:false});
  for(const x of [-1,1])for(const s of [-1,1])k.beam([x*(w/2-.22),0,s*(d/2+.2)],[x*(w/2-.22),h-.03,s*d*.18],.055,'wood');
  for(const x of [-1,1])k.box(.05,.05,d+.62,x*(w/2-.22),.36,0,'wood',{edges:false});
  for(const s of [-1,1])for(const o of [0,.12])k.box(w*.95,.028,.11,0,.41,s*(d/2+.17+o),'wood',{edges:false});
 },
 island:k=>{
  const {w,h,d}=k,n=Math.max(1,Math.round(w/.6));
  k.box(w-.12,.09,d-.16,0,0,0,'dark',{edges:false});k.box(w-.06,h-.13,d-.1,0,.09,0,'white',{edges:false});
  fronts(k,{y:.095,z:d/2-.05,w:w-.066,h:h-.14,cols:n});k.box(w,.04,d,0,h-.04,0,'light_wood',{edges:false});
 },
 desk:k=>{
  const {w,h,d,parts}=k;k.box(w,.028,d,0,h-.028,0,'wood',{edges:false});
  for(const s of [-1,1]){for(const z of [-1,1])k.box(.04,h-.028,.04,s*(w/2-.05),0,z*(d/2-.05),'dark',{edges:false});k.box(.04,.04,d-.1,s*(w/2-.05),h-.07,0,'dark',{edges:false})}
  k.box(w-.1,.04,.03,0,h-.07,-d/2+.05,'dark',{edges:false});
  const z=-d/2+.17;k.box(.62,.37,.022,0,h+.11,z,'black',{edges:false});k.box(.05,.14,.02,0,h+.01,z-.025,'metal',{edges:false});k.box(.24,.01,.17,0,h,z-.01,'metal',{edges:false});
  parts.screen=k.box(.596,.34,.003,0,h+.125,z+.0125,'emissive',{color:'#7fb4ff',intensity:0,edges:false});parts.screen.material.roughness=.14;
  k.box(.42,.012,.13,-.02,h,z+.24,'dark',{edges:false});soft(k,.062,.03,.1,.28,h,z+.24,{role:'dark',r:.014,puff:.004});
 },
 office_chair:k=>{
  for(let i=0;i<5;i++){const a=i*Math.PI*.4+.3,x=Math.cos(a),z=Math.sin(a);k.beam([x*.03,.1,z*.03],[x*.28,.065,z*.28],.034,'dark');k.ball(.028,x*.28,.03,z*.28,'black')}
  k.cyl(.02,.028,.34,0,.09,0,'metal');k.box(.2,.03,.2,0,.42,0,'dark',{edges:false});
  soft(k,.5,.09,.49,0,.445,.01,{role:'dark',r:.04,puff:.014});
  soft(k,.46,.56,.075,0,.62,-.235,{role:'dark',r:.035,puff:.02,flat:false}).rotation.x=-.12;k.box(.06,.3,.02,0,.44,-.255,'dark',{edges:false});
  for(const s of [-1,1]){k.box(.03,.2,.04,s*.265,.47,-.02,'dark',{edges:false});soft(k,.06,.03,.25,s*.265,.66,0,{role:'black',r:.014})}
 },
 tv:k=>{
  const {w,h,parts}=k;k.box(w,h,.022,0,0,.012,'black',{edges:false});k.box(w*.6,h*.55,.03,0,h*.12,-.012,'dark',{edges:false});
  parts.screen=k.box(w-.016,h-.022,.003,0,.014,.0245,'emissive',{color:'#2a6cff',intensity:0,edges:false});parts.screen.material.roughness=.1;
  if(!(k.f.elev>1))for(const s of [-1,1])k.box(.03,.012,.2,s*w*.32,-.008,.0,'dark',{edges:false});
 },
 tv_board:k=>{
  const {w,h,d}=k,n=Math.max(2,Math.round(w/.6));k.box(w,h-.02,d-.02,0,.1,-.01,'white',{edges:false});k.box(w+.01,.02,d+.005,0,h+.08,0,'wood',{edges:false});
  fronts(k,{y:.105,z:d/2-.02,w:w-.006,h:h-.03,cols:n,rows:1,grip:''});for(const x of [-1,1])for(const z of [-1,1])peg(k,x*(w/2-.14),z*(d/2-.08),.1,{lean:.1});
 },
 shelf:k=>shelving(k,Math.max(1,Math.round(k.w/.6)),5,5),
 bookcase:k=>shelving(k,Math.max(2,Math.round(k.w/.7)),6,7),
 rug:k=>{
  const {w,d}=k,c=new k.three.Color(k.f.color||'#b9a58a'),tone=(l,s=1)=>{const x=c.clone(),v={};x.getHSL(v);return x.setHSL(v.h,v.s*s,Math.min(.95,v.l*l)).getStyle()};
  const m=k.kit.mat('rug',{painted:1});m.vertexColors=true;m.color.set('#ffffff');
  const layer=(a,b,y,color)=>mesh(k,dye(k.three,pad(k.three,a,.012,b,{r:.006,fine:0}),color),m,0,y+.006,0);
  layer(w,d,0,tone(.78));layer(w-.12,d-.12,.0016,tone(1.12,.8));layer(w-.17,d-.17,.0026,tone(.9));layer(w-.21,d-.21,.0036,tone(1.05));
 },
 plant:k=>{
  const {h}=k,s=Math.min(1.5,Math.max(.6,(h||1.2)/1.2)),v=(a,b)=>new k.three.Vector2(a,b);
  mesh(k,new k.three.LatheGeometry([v(0,0),v(.12,0),v(.17,.3),v(.18,.34),v(.165,.34),v(.155,.3)],28),k.kit.mat('white'));k.cyl(.156,.156,.02,0,.29,0,'trunk',{seg:22});
  green(k,blades(k.three,{n:20,length:.78*s,width:.055*s,droop:.85,seed:11,fine:k.kit.detail??1}),0,.3,0);
 },
 bar_stool:k=>{k.cyl(.19,.2,.016,0,0,0,'metal',{seg:28});k.cyl(.022,.022,k.h-.08,0,.01,0,'metal');const m=new k.three.Mesh(new k.three.TorusGeometry(.13,.009,8,28),k.kit.mat('metal'));m.rotation.x=Math.PI/2;m.position.y=.26;k.parent.add(m);soft(k,.37,.08,.36,0,k.h-.08,0,{role:'dark',r:.038,puff:.012})},
 counter:k=>units(k,k.w,k.d,{hob:-k.w/4,sink:k.w/4}),
 kitchen_l:k=>{
  const {w,d}=k,dd=.62,a=k.group(0,0,-d/2+dd/2),b=k.group(-w/2+dd/2,0,dd/2);b.rotation.y=Math.PI/2;
  units(k.on(a),w,dd,{hob:w/4});units(k.on(b),d-dd,dd,{sink:0,upper:false});
 },
 fridge:k=>{
  const {w,h,d,parts,three:T}=k;k.box(w,h-.03,d-.06,0,.03,-.03,'metal',{edges:false});k.box(w-.04,.03,d-.1,0,0,-.03,'dark',{edges:false});
  const pivot=new T.Group;pivot.position.set(w/2,0,d/2-.05);k.parent.add(pivot);const p=k.on(pivot);
  p.box(w-.004,h*.62-.006,.05,-w/2,h*.38,.025,'metal',{edges:false});p.box(w-.004,h*.38-.036,.05,-w/2,.034,.025,'metal',{edges:false});
  for(const [y,l] of [[h*.44,.42],[h*.2,.22]])p.box(.016,l,.02,-w+.05,y-(l===.22?.1:0),.078,'dark',{edges:false});
  parts.door=pivot;parts.doorMax=-1.9;parts.inner=k.box(w-.06,h-.1,.01,0,.05,d/2-.06,'emissive',{color:'#dff4ff',intensity:0,edges:false});
 },
 oven:k=>{
  const {w,h,d,parts}=k;k.box(w-.02,.08,d-.06,0,0,-.01,'dark',{edges:false});k.box(w,h-.08,d-.02,0,.08,-.01,'white',{edges:false});
  const y=Math.min(.75,Math.max(.1,h-.62));k.box(w-.03,.46,.014,0,y,d/2-.004,'black',{edges:false});k.box(w-.03,.1,.014,0,y+.465,d/2-.004,'metal',{edges:false});bar(k,w*.72,0,y+.41,d/2+.004);
  for(const s of [-1,1])k.disc(.02,s*w*.3,y+.515,d/2+.012,'dark',.024);
  parts.glow=k.box(w-.14,.28,.003,0,y+.07,d/2+.0045,'emissive',{color:'#ff7a2a',intensity:0,edges:false});parts.glow.material.roughness=.15;
 },
 dishwasher:k=>{
  const {w,h,d,parts}=k;k.box(w-.02,.09,d-.06,0,0,-.01,'dark',{edges:false});k.box(w,h-.09,d-.02,0,.09,-.01,'white',{edges:false});k.box(w-.008,h-.2,.018,0,.095,d/2-.011,'white',{edges:false});
  k.box(w-.008,.09,.018,0,h-.1,d/2-.011,'metal',{edges:false});bar(k,w*.6,0,h-.14,d/2-.002);
  parts.glow=k.box(w*.2,.01,.004,0,h-.055,d/2,'emissive',{color:'#2bff88',intensity:0,edges:false});
 },
 bed_double:bed,bed_single:bed,bed_queen:bed,box_spring_bed:bed,
 round_dining_table:k=>{k.round(.032,k.h-.032,'wood',{seg:44});k.cyl(.05,.07,k.h-.06,0,.03,0,'wood',{seg:22});k.round(.03,0,'wood',{seg:36},.45);for(let i=0;i<4;i++){const a=i*Math.PI/2;chairAt(k,Math.sin(a)*(k.w/2+.2),Math.cos(a)*(k.d/2+.2),a+Math.PI)}},
 potted_palm:k=>{const s=k.h/1.8;pot(k,k.w*.24,.32*s);const m=k.cyl(.022,.035,k.h*.52,0,.25*s,0,'trunk',{seg:12});m.rotation.z=.05;green(k,blades(k.three,{n:18,length:k.h*.46,width:.05*s,droop:1.05,seed:21,fine:k.kit.detail??1,split:1}),-.03,.25*s+k.h*.51,0)},
 snake_plant:k=>{pot(k,k.w*.4,k.h*.3);green(k,blades(k.three,{n:13,length:k.h*.66,width:.034,droop:.08,rise:1.05,seed:9,fine:0}),0,k.h*.24,0).scale.set(.42,1,.42)},
 conifer:k=>boughs(k,k.h,k.w/2,k.h*.08),
 wall_art:k=>{
  const {w,h,d,f}=k,z=d/2,c=f.color||'#b9836a';for(const s of [-1,1]){k.box(w,.025,d,0,s>0?h-.025:0,0,'wood',{edges:false});k.box(.025,h,d,s*(w/2-.0125),0,0,'wood',{edges:false})}
  const flat=(a,b,x,y,color,l)=>paint(k,new k.three.BoxGeometry(a,b,.003),color,x,y,z-.012+l*.0015),W=w-.05,H=h-.05;flat(W,H,0,h/2,'#efe9dd',0);
  const disc=(r,x,y,color,l)=>{const m=paint(k,new k.three.CylinderGeometry(r,r,.003,34),color,x,y,z-.012+l*.0015);m.rotation.x=Math.PI/2};
  const q=Math.min(W,H);disc(q*.21,W*.16,h/2+H*.17,c,1);flat(W*.8,H*.2,0,h/2-H*.3,'#5f7480',2);flat(W*.5,H*.32,-W*.15,h/2-H*.16,'#d8c4a4',3);flat(W*.24,H*.4,W*.22,h/2-H*.18,'#8b9a88',4);
 },
 mirror:k=>{const {w,h,d}=k;k.box(w,h,d*.6,0,0,-d*.2,'metal',{edges:false});k.box(w-.03,h-.03,.004,0,.015,d*.12,'glass',{edges:false})},
 bunk_bed:k=>{
  const {w,h,d}=k;for(const x of [-1,1])for(const z of [-1,1])k.box(.06,h,.06,x*(w/2-.03),0,z*(d/2-.03),'wood',{edges:false});
  for(const y of [.22,h-.42]){k.box(w-.03,.1,d-.04,0,y,0,'wood',{edges:false});soft(k,w-.1,.14,d-.1,0,y+.09,0,{role:'white',r:.045});soft(k,w-.32,.11,.32,0,y+.22,-d/2+.26,{role:'white',r:.05,puff:.03});soft(k,w-.05,.09,d*.62,0,y+.165,d*.16,{r:.04,puff:.02})}
  for(const s of [-1,1]){k.box(.024,.07,d-.1,s*(w/2-.02),h-.1,0,'wood',{edges:false});k.box(.024,.07,d-.1,s*(w/2-.02),h-.22,0,'wood',{edges:false});k.box(w-.1,.07,.024,0,h-.1,s*(d/2-.02),'wood',{edges:false})}
  for(let i=1;i<6;i++)k.box(.035,.03,.36,w/2+.02,i*(h-.3)/6,d/2-.3,'wood',{edges:false});for(const z of [-.12,-.48])k.box(.035,h-.1,.035,w/2+.02,0,d/2+z,'wood',{edges:false});
 },
 crib:k=>{
  const {w,h,d}=k,n=Math.max(8,Math.round(w/.09));for(const x of [-1,1])for(const z of [-1,1])k.box(.045,h,.045,x*(w/2-.02),0,z*(d/2-.02),'white',{edges:false});
  for(const z of [-1,1]){for(const y of [.24,h-.05])k.box(w-.06,.035,.028,0,y,z*(d/2-.02),'white',{edges:false});for(let i=1;i<n;i++)k.cyl(.008,.008,h-.3,-w/2+i*w/n,.26,z*(d/2-.02),'white',{seg:8})}
  for(const x of [-1,1])k.box(.024,h-.24,d-.06,x*(w/2-.02),.22,0,'white',{edges:false});k.box(w-.06,.03,d-.06,0,.27,0,'white',{edges:false});
  soft(k,w-.08,.11,d-.08,0,.3,0,{role:'white',r:.04});soft(k,w*.55,.05,d-.1,w*.16,.39,0,{r:.022,puff:.012});
 },
 pantry:k=>{
  const {w,h,d,parts}=k;k.box(w-.02,.07,d-.07,0,0,-.02,'dark',{edges:false});k.box(w,h-.07,d-.04,0,.07,-.02,'white',{edges:false});
  const p=new k.three.Group;p.position.set(w/2,0,d/2-.04);k.parent.add(p);const q=k.on(p);q.box(w-.006,h-.08,.022,-w/2,.075,.012,'white',{edges:false});q.box(.014,.36,.02,-w+.05,h*.44,.036,'metal',{edges:false});parts.door=p;parts.doorMax=-1.7;
 },
 filing_cabinet:k=>{const {w,h,d}=k;k.box(w,h-.04,d-.02,0,.04,-.01,'white',{edges:false});k.box(w-.04,.04,d-.06,0,0,-.01,'dark',{edges:false});fronts(k,{y:.045,z:d/2-.02,w:w-.01,h:h-.055,rows:3})},
 piano:k=>{
  const {w,h,d}=k;k.box(w,h-.02,d*.5,0,0,-d*.24,'black',{edges:false});k.box(w+.02,.025,d*.54,0,h-.025,-d*.23,'black',{edges:false});k.box(w,.05,d*.44,0,.66,d*.24,'black',{edges:false});
  for(const s of [-1,1]){k.box(.05,.16,d*.44,s*(w/2-.025),.66,d*.24,'black',{edges:false});k.box(.05,.66,.05,s*(w/2-.03),0,d*.42,'black',{edges:false})}
  const n=Math.round((w-.12)/.024);k.box(w-.11,.022,d*.27,0,.71,d*.3,'white',{edges:false});for(let i=0;i<n;i++)if([1,2,4,5,6].includes(i%7))k.box(.012,.014,d*.17,-w/2+.055+i*(w-.11)/n,.732,d*.25,'black',{edges:false});
  k.box(w*.5,.24,.012,0,h-.36,.012,'dark',{edges:false});soft(k,w*.46,.07,.34,0,.42,d/2+.28,{role:'black',r:.03,puff:.01});for(const x of [-1,1])for(const z of [-1,1])k.box(.035,.42,.035,x*w*.2,0,d/2+.28+z*.13,'black',{edges:false});
 },
 fireplace:k=>{
  const {w,h,d,parts}=k,W=w*.62,H=h*.5;for(const s of [-1,1])k.box((w-W)/2,h-.05,d,s*(W/2+(w-W)/4),0,0,'white',{edges:false});k.box(W,h-.05-H-.14,d,0,H+.14,0,'white',{edges:false});k.box(W,.14,d,0,0,0,'white',{edges:false});
  k.box(w+.08,.05,d+.07,0,h-.05,.02,'light_wood',{edges:false});k.box(W,H,.02,0,.14,-d/2+.03,'black',{edges:false});k.box(w+.04,.03,.2,0,0,d/2+.03,'dark',{edges:false});
  for(const [x,z,a] of [[-.1,.02,.25],[.1,.03,-.2],[0,-.04,.05]]){const m=k.cyl(.038,.04,W*.55,x,0,z,'trunk',{seg:10});m.rotation.set(Math.PI/2,0,Math.PI/2+a);m.position.y=.185+(z<0?.05:0)}
  parts.glow=warmth(k,k.box(W*.8,H*.6,.01,0,.16,d/2-.06,'emissive',{color:'#ff6a1a',intensity:0,edges:false}));parts.flicker=true;
 },
 nightstand:k=>{const {w,h,d}=k;pegs(k,.12,.06,{r:.018,lean:.08});k.box(w,h-.12,d-.02,0,.12,-.01,'wood',{edges:false});fronts(k,{y:.13,z:d/2-.02,w:w-.03,h:h-.15,rows:2,role:'wood',grip:'knob'})},
 wardrobe,
 dresser:k=>{
  const {w,h,d,parts}=k;pegs(k,.1,.08,{r:.02,lean:.06});k.box(w,h-.1,d-.02,0,.1,-.01,'wood',{edges:false});k.box(w+.012,.02,d+.01,0,h-.02,0,'wood',{edges:false});
  const rh=(h-.14)/3;
  for(let i=0;i<3;i++){
   const g=k.group(0,0,d/2-.025),q=k.on(g);q.box(w-.04,rh-.008,.02,0,.11+i*rh,.015,'light_wood',{edges:false});for(const s of [-1,1])knob(q,s*w*.24,.11+(i+.5)*rh,.037);
   if(i===2)parts.drawer=g;
  }
 },
 sideboard:k=>{const {w,h,d}=k;for(const x of [-1,1])for(const z of [-1,1])peg(k,x*(w/2-.12),z*(d/2-.07),.14,{lean:.1});k.box(w,h-.14,d-.02,0,.14,-.01,'wood',{edges:false});fronts(k,{y:.16,z:d/2-.02,w:w-.05,h:h-.18,cols:Math.max(2,Math.round(w/.5)),role:'wood',grip:'knob'})},
 bathtub:k=>{
  const {w,h,d}=k,t=.07;
  for(const s of [-1,1]){k.box(w,h,t,0,0,s*(d/2-t/2),'white',{edges:false});k.box(t,h,d-t*1.4,s*(w/2-t/2),0,0,'white',{edges:false})}
  k.box(w-t,.08,d-t,0,.06,0,'white',{edges:false});k.box(w-t*1.9,.006,d-t*1.9,0,h*.72,0,'water',{edges:false});
  const q=w>=d?[-w/2+t/2,0]:[0,-d/2+t/2],g=k.group(q[0],h,q[1]);if(w>=d)g.rotation.y=Math.PI/2;tap(k.on(g),0,0,0,.8);
 },
 shower:k=>{
  const {w,h,d}=k;k.box(w,.045,d,0,0,0,'white',{edges:false});k.disc(.045,0,.047,0,'metal',.004).rotation.x=0;
  k.box(w,h,.008,0,.045,d/2-.004,'glass',{edges:false});k.box(.008,h,d,w/2-.004,.045,0,'glass',{edges:false});
  k.box(w,.02,.02,0,.045+h-.02,d/2-.004,'metal',{edges:false});k.box(.02,.02,d,w/2-.004,.045+h-.02,0,'metal',{edges:false});k.box(.02,h,.02,w/2-.006,.045,d/2-.006,'metal',{edges:false});
  const x=-w/4,z=-d/2+.05;k.cyl(.011,.011,1.05,x,1,z,'metal');k.beam([x,2.04,z],[x,2.04,z+.3],.02,'metal');k.cyl(.12,.12,.012,x,2.01,z+.3,'metal',{seg:28});k.box(.24,.04,.05,x,1.05,z,'metal',{edges:false});
 },
 toilet:k=>{
  const {d}=k;soft(k,.2,.36,.42,0,0,-.02,{role:'white',r:.07});
  bowl(k,0,.2,.07,.38,.5,.2);const seat=mesh(k,pad(k.three,.385,.028,.46,{r:.014}),k.kit.mat('white'),0,.415,.06);seat.scale.set(1,1,1);
  soft(k,.38,.022,.44,0,.43,.05,{role:'white',r:.011});
  soft(k,.38,.36,.15,0,.42,-d/2+.085,{role:'white',r:.03});k.disc(.024,0,.785,-d/2+.085,'metal',.008).rotation.x=0;
 },
 basin:k=>{
  const {w,d}=k;k.box(w-.02,.46,d-.03,0,.32,-.01,'wood',{edges:false});fronts(k,{y:.325,z:d/2-.025,w:w-.026,h:.45,rows:2,role:'wood'});k.box(w,.05,d,0,.785,0,'white',{edges:false});
  bowl(k,0,.8,.03,Math.min(.5,w*.7),d*.7,.09);tap(k,0,.835,-d/2+.06,.8);k.box(w*.8,.7,.012,0,1.15,-d/2+.008,'glass',{edges:false});k.box(w*.8+.02,.72,.006,0,1.14,-d/2+.003,'metal',{edges:false});
 },
 double_basin:k=>{
  const {w,d}=k;k.box(w-.02,.46,d-.03,0,.32,-.01,'wood',{edges:false});fronts(k,{y:.325,z:d/2-.025,w:w-.026,h:.45,rows:2,cols:2,role:'wood'});k.box(w,.05,d,0,.785,0,'white',{edges:false});
  for(const s of [-1,1]){bowl(k,s*w/4,.8,.03,Math.min(.5,w*.36),d*.7,.1);tap(k,s*w/4,.835,-d/2+.06,.8)}
  k.box(w*.9,.8,.012,0,1.15,-d/2+.008,'glass',{edges:false});k.box(w*.9+.02,.82,.006,0,1.14,-d/2+.003,'metal',{edges:false});
 },
 washer,dryer:washer,
 radiator:k=>{
  const {w,h,d,parts}=k,n=Math.max(5,Math.round(w/.07));k.box(w,h,.02,0,0,-d/2+.012,'white',{edges:false});k.box(w,h,.02,0,0,d/2-.018,'white',{edges:false});
  for(let i=0;i<n;i++)k.box(w/n*.55,h-.06,.012,-w/2+(i+.5)*w/n,.03,d/2-.006,'white',{edges:false});
  k.box(w,.014,d,0,h-.012,0,'white',{edges:false});k.cyl(.02,.02,.06,w/2+.035,h-.1,0,'white',{seg:16}).rotation.z=Math.PI/2;
  parts.glow=warmth(k,k.box(w,h*.9,.005,0,h*.05,d/2+.004,'emissive',{color:'#ff5a1f',intensity:0,edges:false}));
 },
 towel_radiator:k=>{
  const {w,h,parts}=k,n=Math.max(8,Math.round(h/.075));for(const s of [-1,1])k.cyl(.016,.016,h,s*(w/2-.016),0,0,'white',{seg:16});
  for(let i=0;i<n;i++)if(i%6!==5){const m=k.cyl(.011,.011,w-.03,0,0,.004,'white',{seg:12});m.rotation.z=Math.PI/2;m.position.y=.05+i*(h-.1)/(n-1)}
  soft(k,w*.62,.34,.05,0,h*.45,.012,{tint:{color:'#c9b9a4'},r:.024});
  parts.glow=warmth(k,k.box(w-.04,h-.1,.004,0,.05,.045,'emissive',{color:'#ff5a1f',intensity:0,edges:false}));
 },
 stairs:k=>{
  const {w,h,d}=k,n=Math.max(3,Math.round(h/.18)),sh=h/n,sd=d/n;
  for(let i=0;i<n;i++){const z=d/2-(i+.5)*sd;k.box(w-.05,.045,sd+.03,0,sh*(i+1)-.045,z+.015,'wood',{edges:false})}
  // Open treads between two stringers: the room behind stays visible.
  const len=Math.hypot(h-sh,d-sd)+sh*.6;for(const s of [-1,1]){const m=k.box(.035,.2,len,s*(w/2-.017),0,0,'white',{edges:false});m.rotation.x=Math.atan2(h-sh,d-sd);m.position.y=h/2+sh*.18}
 },
 curtain:k=>{
  const {w,h,d,parts,three:T}=k,material=k.kit.mat('fabric2',{...k.tint,folded:1});material.side=T.DoubleSide;parts.curtain=[];
  for(const s of [-1,1]){const g=k.group(s*w/2,0,0);mesh(k,folds(T,w/2,h,Math.max(.08,d),{fine:k.kit.detail??1}),material,-s*w/4,0,0,g);parts.curtain.push(g)}
  const rod=k.cyl(.012,.012,w+.24,0,h,0,'metal',{seg:12});rod.rotation.z=Math.PI/2;rod.position.y=h+.012;for(const s of [-1,1])k.ball(.024,s*(w/2+.13),h+.012,0,'metal');
 },
 tree:k=>{
  const {w,h}=k,T=k.three,next=random(Math.round(h*100)+5),r=w/2;k.cyl(.05,.13,h*.55,0,0,0,'trunk',{seg:14});
  for(let i=0;i<5;i++){const a=i*1.257+.4;k.beam([0,h*(.36+.03*i),0],[Math.cos(a)*r*.55,h*.62,Math.sin(a)*r*.55],.05,'trunk')}
  for(let i=0;i<7;i++){const a=i*2.4,q=i?r*(.42+.12*next()):0,s=r*(i?.56:.7);green(k,foliage(T,s,{fine:k.kit.detail??1,seed:i*13+3}),Math.cos(a)*q,h*(i?.55+.2*next():.78),Math.sin(a)*q)}
 },
 bush:k=>{const {w,h,d}=k,r=w/2;for(const [x,z,s] of [[-.4,.1,.62],[.38,.2,.6],[0,-.25,.7],[.05,.15,.78]])green(k,foliage(k.three,r*s,{fine:k.kit.detail??1,seed:Math.round(x*90+z*40+200),squash:Math.min(1.3,h/w*1.25)}),x*r,h*.45,z*(d||w)/2)},
 bench:k=>{
  const {w,d}=k;for(let i=0;i<4;i++)k.box(w,.028,.09,0,.42,-.12+i*.11,'wood',{edges:false});for(let i=0;i<3;i++)k.box(w,.085,.024,0,.54+i*.11,-d/2+.06-i*.014,'wood',{edges:false});
  for(const s of [-1,1]){const x=s*(w/2-.14);k.box(.04,.42,.04,x,0,.22,'dark',{edges:false});k.beam([x,0,-d/2+.12],[x,.86,-d/2+.02],.04,'dark');k.box(.04,.03,.42,x,.39,.03,'dark',{edges:false});k.box(.045,.03,.4,x,.62,.03,'dark',{edges:false});k.box(.03,.2,.03,x,.42,.2,'dark',{edges:false})}
 }
};
