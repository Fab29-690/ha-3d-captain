// Natural shapes for the tablet views: upholstery, foliage, leaves and folds, and the joining of the parts of one object.
// Everything is calculated once when the house is built. three.js is handed in, because the bundle holds it already.
export const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

/** Upholstery: a box with wide round edges whose faces bulge. flat = the underside stays level. */
export function pad(T,w,h,d,{r=.06,puff=0,fine=1,flat=true}={}){
 const half=[w/2,h/2,d/2],R=Math.min(r,...half.map(v=>v*.96)),c=fine?3:2,n=puff?fine?4:2:1;
 const steps=half.map(a=>{
  const inner=a-R,list=[];
  for(let i=c;i>0;i--)list.push(-inner-R*Math.tan(i/c*Math.PI/4));
  for(let i=0;i<=n;i++)list.push(-inner+2*inner*i/n);
  for(let i=1;i<=c;i++)list.push(inner+R*Math.tan(i/c*Math.PI/4));
  return list;
 });
 const pos=[],index=[],seen=new Map();
 const put=(p,axis,side)=>{
  const key=p.map(v=>Math.round(v*1e5)).join();
  if(seen.has(key))return seen.get(key);
  const q=p.map((v,i)=>Math.max(R-half[i],Math.min(half[i]-R,v))),dir=p.map((v,i)=>v-q[i]),len=Math.hypot(...dir)||1,out=q.map((v,i)=>v+dir[i]/len*R);
  if(puff&&!(flat&&axis===1&&side<0)){let k=puff;for(let i=0;i<3;i++)if(i!==axis){const e=Math.max(half[i]-R,1e-4),t=Math.min(1,Math.abs(q[i])/e);k*=1-t*t}out[axis]+=side*k}
  const at=pos.length/3;pos.push(...out);seen.set(key,at);return at;
 };
 for(let a=0;a<3;a++)for(const side of [-1,1]){
  const u=(a+1)%3,v=(a+2)%3,grid=steps[u].map(x=>steps[v].map(y=>{const p=[0,0,0];p[a]=side*half[a];p[u]=x;p[v]=y;return put(p,a,side)}));
  for(let i=0;i<grid.length-1;i++)for(let j=0;j<grid[0].length-1;j++){
   const [A,B,C,D]=[grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]];
   side>0?index.push(A,B,C,A,C,D):index.push(A,C,B,A,D,C);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
 g.setIndex(index);g.computeVertexNormals();return g;
}
const flat=(T,pos,nor,col,index)=>{
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
 g.setIndex(index);return g;
};
const leaf=[[-.5,0],[-.18,.42],[.2,.34],[.62,0],[.2,-.34],[-.18,-.42]],rough=[[-.5,0],[0,.5],[.5,0],[0,-.5]];
/** A crown of single leaves around a dark core. The light falls on it as on a round shape. */
export function foliage(T,r,{fine=1,seed=7,squash=1}={}){
 const next=random(seed+Math.round(r*997)),pos=[],nor=[],col=[],index=[];
 const core=new T.IcosahedronGeometry(r*.74,2),p=core.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),l=Math.hypot(x,y,z)||1;pos.push(x,y*squash,z);nor.push(x/l,y/l,z/l);const c=.34+.14*(y/l);col.push(c,c,c);index.push(i)}
 core.dispose();
 const count=Math.round((fine?380:130)*Math.min(2.2,Math.max(.5,Math.sqrt(r/.4)))),size=fine?Math.min(r*.125,.09+r*.03):r*.24;
 for(let i=0;i<count;i++){
  // Even distribution on a ball, with some depth
  const y=1-2*(i+.5)/count,a=i*2.399963,s=Math.sqrt(1-y*y),n=[Math.cos(a)*s,y,Math.sin(a)*s],R=r*(.72+.32*next());
  const up=new T.Vector3(...n),side=new T.Vector3(next()-.5,next()-.5,next()-.5).cross(up).normalize(),along=new T.Vector3().crossVectors(up,side).addScaledVector(up,.35+next()*.6).normalize();
  const c=new T.Vector3(...n).multiplyScalar(R),L=size*(.75+next()*.7),W=L*.52,b=pos.length/3,tone=.62+.3*(R/r-.72)/.32+.22*n[1]+.2*next();
  for(const [x,z] of fine?leaf:rough){
   const q=c.clone().addScaledVector(along,x*2*L).addScaledVector(side,z*2*W);pos.push(q.x,q.y*squash,q.z);
   const m=up.clone().addScaledVector(side,z*.7).normalize();nor.push(m.x,m.y,m.z);col.push(tone*(.92+.16*next()),tone,tone*.86);
  }
  for(let k=2;k<(fine?leaf:rough).length;k++)index.push(b,b+k-1,b+k);
 }
 return flat(T,pos,nor,col,index);
}
/** Long arched leaves that grow from one point. */
export function blades(T,{n=16,length=.6,width=.07,rise=1,droop=.7,seed=3,fine=1,split=0}={}){
 const next=random(seed),pos=[],nor=[],col=[],index=[],parts=fine?7:4;
 for(let i=0;i<n;i++){
  const a=i*2.399963+next()*.5,lean=.18+.75*i/n+next()*.12,L=length*(.72+next()*.4),W=width*(.8+next()*.4),tone=.72+next()*.4,dir=[Math.cos(a),Math.sin(a)];
  let x=0,y=0,t=Math.PI/2-lean*.7;const b=pos.length/3;
  for(let k=0;k<=parts;k++){
   const f=k/parts,wide=W*Math.sin(Math.PI*Math.min(1,.12+f*.88))**.7*(split&&k%2?.72:1)*(k===parts?.05:1);
   for(const s of [-1,0,1]){
    pos.push(dir[0]*x-dir[1]*wide*s,y*rise+(s?wide*.22:0),dir[1]*x+dir[0]*wide*s);
    const nx=-Math.sin(t)*.7,ny=Math.max(.35,Math.cos(t));const l=Math.hypot(nx,ny,s*.4);nor.push((dir[0]*nx-dir[1]*s*-.4)/l,ny/l,(dir[1]*nx+dir[0]*s*-.4)/l);
    const v=tone*(s?1:.86)*(.7+.35*f);col.push(v*.95,v,v*.85);
   }
   x+=Math.cos(t)*L/parts;y+=Math.sin(t)*L/parts;t-=droop*(1+lean)/parts*1.5;
   if(k)for(const s of [0,1]){const q=b+(k-1)*3+s;index.push(q,q+1,q+3,q+1,q+4,q+3)}
  }
 }
 return flat(T,pos,nor,col,index);
}
/** Cloth in folds, hanging down from y = height. */
export function folds(T,w,h,depth,{fine=1}={}){
 const waves=Math.max(2,Math.round(w/.13)),nx=waves*(fine?8:4),ny=fine?5:2,g=new T.PlaneGeometry(w,h,nx,ny),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const u=(p.getX(i)/w+.5)*waves*Math.PI*2,v=p.getY(i)/h+.5;
  p.setZ(i,Math.sin(u+Math.sin(v*2.2)*.25)*depth*.42*(.75+.25*(1-v))+Math.sin(u*.37)*depth*.08);
  p.setX(i,p.getX(i)+Math.sin(u*2)*w/waves*.05);
 }
 g.computeVertexNormals();g.translate(0,h/2,0);return g;
}
/** One colour for all corner points, for materials that take their colour from the shape. */
export function dye(T,g,color){
 const c=new T.Color(color),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);
 g.setAttribute('color',new T.BufferAttribute(a,3));return g;
}
/** Metres instead of 0..1, so wood grain has the same size on a table and on a cupboard. Grain follows the long side. */
export function measure(g,size,turn){
 const uv=g.attributes.uv,p=g.attributes.position,n=g.attributes.normal;
 if(!uv||!p||!n)return;
 const long=size.indexOf(Math.max(...size));
 for(let i=0;i<p.count;i++){
  const v=[p.getX(i),p.getY(i),p.getZ(i)],m=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))];
  const a=m.indexOf(Math.max(...m)),rest=[0,1,2].filter(k=>k!==a);
  if(rest[1]===long||a===0&&long===0)rest.reverse();
  uv.setXY(i,(v[rest[0]]+turn)/1,(v[rest[1]]+turn*.37)/1);
 }
 uv.needsUpdate=true;
}
/** Joins resting parts with the same material into one mesh: more detail with fewer drawing steps.
 *  Parts that move, glow or are named in `parts` stay on their own. */
export function join(T,built){
 const {group,parts}=built,kept=new Set(),keep=v=>{
  if(!v||typeof v!=='object')return;
  if(v.isObject3D)kept.add(v);else if(Array.isArray(v))v.forEach(keep);else if(Object.getPrototypeOf(v)===Object.prototype)Object.values(v).forEach(keep);
 };
 keep(parts);
 const own=T.Mesh.prototype.raycast,none=new T.Matrix4();let turn=0;
 const collect=root=>{
  const heaps=new Map(),later=[];
  const walk=(o,matrix)=>{
   for(const c of [...o.children]){
    if(!c.matrixAutoUpdate)continue;c.updateMatrix();
    if(kept.has(c)){later.push(c);continue}
    const m=new T.Matrix4().multiplyMatrices(matrix,c.matrix);
    if(c.isMesh){
     const g=c.geometry;
     if(c.isInstancedMesh||c.children.length||Array.isArray(c.material)||!c.visible||c.raycast!==own||c.renderOrder||!c.material.userData.role||Object.keys(c.userData).length||Object.keys(g.morphAttributes).length||!g.attributes.normal||!g.attributes.uv||m.determinant()<=0){if(c.children.length)later.push(c);continue}
     const key=c.material.uuid+(c.castShadow?1:0)+(c.receiveShadow?1:0)+(g.attributes.color?1:0);
     if(!heaps.has(key))heaps.set(key,[]);heaps.get(key).push([c,m]);
    }else if(c.type==='Group'||c.type==='Object3D')walk(c,m);
   }
  };
  walk(root,none);
  for(const heap of heaps.values()){
   if(heap.length<2)continue;
   let count=0,length=0;for(const [c] of heap){count+=c.geometry.attributes.position.count;length+=c.geometry.index?c.geometry.index.count:c.geometry.attributes.position.count}
   const tinted=!!heap[0][0].geometry.attributes.color,pos=new Float32Array(count*3),nor=new Float32Array(count*3),uv=new Float32Array(count*2),col=tinted&&new Float32Array(count*3),index=new (count>65535?Uint32Array:Uint16Array)(length);
   let at=0,i=0;const v=new T.Vector3(),normal=new T.Matrix3();
   for(const [c,m] of heap){
    const g=c.geometry;g.computeBoundingBox();const b=g.boundingBox;measure(g,[b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z],(turn=(turn+.618)%1)*5);
    const p=g.attributes.position,n=g.attributes.normal;normal.getNormalMatrix(m);
    for(let k=0;k<p.count;k++){v.fromBufferAttribute(p,k).applyMatrix4(m).toArray(pos,(at+k)*3);v.fromBufferAttribute(n,k).applyMatrix3(normal).normalize().toArray(nor,(at+k)*3)}
    uv.set(g.attributes.uv.array.subarray(0,p.count*2),at*2);if(tinted)col.set(g.attributes.color.array.subarray(0,p.count*3),at*3);
    if(g.index)for(let k=0;k<g.index.count;k++)index[i++]=g.index.getX(k)+at;else for(let k=0;k<p.count;k++)index[i++]=k+at;
    at+=p.count;
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));if(tinted)g.setAttribute('color',new T.BufferAttribute(col,3));
   g.setIndex(new T.BufferAttribute(index,1));g.userData.measured=true;
   const first=heap[0][0],mesh=new T.Mesh(g,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
   for(const [c] of heap){c.removeFromParent();c.geometry.dispose()}
   root.add(mesh);
  }
  later.forEach(collect);
 };
 collect(group);
 return built;
}
