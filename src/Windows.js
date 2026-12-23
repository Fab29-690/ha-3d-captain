// Home Assistant positions describe the open fraction, not the curtain length.
export function position(state){
 if(!state||['unavailable','unknown'].includes(state.state))return null;
 const value=state.attributes?.current_position;
 if(Number.isFinite(value)&&value>=0&&value<=100)return value/100;
 return state.state==='closed'?0:null;
}

function texture(T,paint){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=128;
 paint(canvas.getContext('2d'));
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 return map;
}

function glass(ctx){
 const sky=ctx.createLinearGradient(0,0,45,128);
 for(const [y,color] of [[0,'#e1f4ff'],[.42,'#93bbd4'],[.49,'#cfe6ed'],[.51,'#699095'],[1,'#365664']])sky.addColorStop(y,color);
 ctx.fillStyle=sky;ctx.fillRect(0,0,128,128);
 ctx.transform(1,0,-.55,1,0,0);
 ctx.fillStyle='#ffffff68';
 for(const [x,w] of [[53,18],[76,4],[147,9]])ctx.fillRect(x,0,w,128);
}

function slats(ctx){
 const g=ctx.createLinearGradient(0,0,0,128);
 for(const [y,c] of [[0,'#52606d'],[.09,'#879099'],[.15,'#f1f3f5'],[.35,'#d9dfe4'],[.9,'#a4acb5'],[1,'#4e5864']])g.addColorStop(y,c);
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
}

// Batch the rails, sill and reveals into one draw call per frame.
function trim(T,host,parent,parts){
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.48,metalness:.16});
 host.mats.push(mat);
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,parts.length);
 parts.forEach(([x,y,z,w,h,d,color],i)=>{
  mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
  mesh.setColorAt(i,new T.Color(color));
 });
 mesh.raycast=()=>{};mesh.receiveShadow=true;
 mesh.geometry.addEventListener('dispose',()=>mesh.dispose());
 parent.add(mesh);
}

export function build(T,host,parent,item,side){
 const o=item.o;
 if(!['window','wide','slide','slidewin','liftslide','tophung','glasswall','lightwell'].includes(o.kind))return;
 const w=o.width,h=o.height,b=o.sill||0,y=b+h/2;
 const base='#dddcd5',metal='#7c858b';
 const parts=[[0,b+.025,0,w,.05,.13,metal],[0,b+h-.025,0,w,.05,.12,base]];
 for(const sign of [-1,1]){
  parts.push([sign*(w/2-.025),y,0,.05,h,.12,base]);
  if(item.blind)parts.push([sign*(w/2-.018),y,side*.098,.036,h,.055,metal]);
 }
 if(b>.18)parts.push([0,b-.019,side*.025,w+.1,.038,.24,'#cbd1d3']);
 const panes=[];
 parent.traverse(node=>{
  if(node.isMesh&&node.geometry.parameters?.depth===.03&&node.material.transparent)panes.push(node);
 });
 const paneMat=new T.MeshStandardMaterial({map:texture(T,glass),roughness:.16,metalness:.08,
  transparent:true,opacity:.43,depthWrite:false,emissive:'#284455',emissiveIntensity:.35});
 host.mats.push(paneMat);
 for(const pane of panes){
  pane.material=paneMat;pane.castShadow=false;pane.receiveShadow=false;
  for(const child of pane.children)if(child.isLineSegments)child.visible=false;
 }
 if(item.slide){
  parts.push([-.02,y,-.03,.044,h,.052,base]);
  trim(T,host,item.slide,[[.02,y,.03,.044,h,.055,base],[.07,y,-side*.065,.025,.27,.04,metal]]);
 }else if(o.kind!=='glasswall'){
  const count=Math.max(1,Math.min(6,Math.round(o.leaves||1)));
  const sash=[];
  for(let i=1;i<count;i++)sash.push([w*(i/count-.5),h/2,0,.056,h-.06,.085,base]);
  if(item.sash){
   sash.push([count>1?.045:w/2-.067,h*.48,-side*.05,.024,.15,.035,metal]);
   trim(T,host,item.sash,sash);
  }
 }
 trim(T,host,parent,parts);
 if(!item.blind)return;
 const shade=item.blind;
 shade.position.z=side*.099;
 shade.material.map=texture(T,slats);
 shade.material.map.wrapT=T.RepeatWrapping;
 shade.material.color.set('#e5e7e8');
 shade.material.roughness=.54;shade.castShadow=true;
 const edge=new T.Mesh(new T.BoxGeometry(w,.038,.035),new T.MeshStandardMaterial({color:'#636e78'}));
 host.mats.push(edge.material);
 edge.raycast=()=>{};parent.add(edge);item.rail=edge;
 item.readout=host._label('tc-position',new T.Vector3(0,b+h+.12,side*.18),parent);
}

export function move(item,height,visible){
 if(!item.rail)return;
 item.blind.material.map.repeat.y=height/.055;
 item.rail.visible=visible;
 item.rail.position.set(0,item.blindTop-height+.018,item.blind.position.z);
}

export function read(item,state){
 const value=position(state);
 if(item.readout){
  const el=item.readout.el;
  const label=value===null?'?':Math.round(value*100)+' %';
  el.textContent=label;
  el.title=(state?.attributes?.friendly_name||item.o.cover)+' · '+(value===null?'Position unbekannt':label+' offen');
  el.dataset.known=String(value!==null);
 }
 // No invented movement when the position becomes unavailable.
 if(value===null)return 1-item.blindCur;
 if(!item.initialized){item.blindCur=1-value;item.initialized=true}
 return value;
}

function falloff(ctx,night,split){
 const img=ctx.createImageData(128,128);
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
  const x=i/127,y=j/127,k=4*(j*128+i);
  const edge=Math.min(x,1-x);
  const alpha=night?Math.sin(x*Math.PI)**1.4*y**1.8:
    Math.min(1,edge*13,y*11,(1-y)*11)*(split?.35+.65*Math.min(1,Math.abs(x-.5)*24):1);
  img.data.set([255,255,255,Math.round(255*alpha)],k);
 }
 ctx.putImageData(img,0,0);
}

export function lightMaps(T,host,c){
 const room=host.rooms.get(c.plan.id+':'+c.room.id);
 if(!room)return;
 c.sun.geometry.dispose();
 c.sun.geometry=room.mesh.geometry.clone();
 c.sun.position.y=.018;
 c.sun.material.map=texture(T,ctx=>falloff(ctx,false,c.o.leaves===2||c.o.kind==='slide'));
 c.night.geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
 c.night.material.map=texture(T,ctx=>falloff(ctx,true,false));
 c.project=true;
}

// Trace each floor vertex back to the glazing plane. The room geometry clips
// the projected beam at walls, including concave corners and stair cut-outs.
export function project(c,dir,face,open){
 const {o,u,out}=c;
 const {position:p,uv}=c.sun.geometry.attributes;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)-o.x,z=p.getZ(i)-o.y;
  const t=-(x*out[0]+z*out[1])/face;
  const along=(x+t*dir.x)*u[0]+(z+t*dir.z)*u[1];
  uv.setXY(i,.5+along/o.width,(t*dir.y-(o.sill||0))/(o.height*open));
 }
 uv.needsUpdate=true;
}
