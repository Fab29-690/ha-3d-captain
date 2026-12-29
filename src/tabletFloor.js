// Coordinates in metres, with floor UVs (x, -z). Bake once on scene rebuild.
function randomSource(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function finish(ctx,kind,radius,random,scale) {
  const wood=['wood','oak','laminate'].includes(kind);
  const w=wood?1.8:kind==='tiles'?.3:kind==='tiles60'?.6:1.2;
  const h=wood?.18:Math.min(w,.6);
  ctx.fillStyle=wood?'#a6988c':'#bcbab6';
  ctx.fillRect(-radius,-radius,2*radius,2*radius);
  const seam=Math.max(.003,(wood?.42:.65)/scale);
  for(let j=-Math.ceil(radius/h);j<=radius/h;j++){
    const y=j*h,offset=wood?(random()-.5)*w:0;
    for(let i=-Math.ceil(radius/w)-1;i<=radius/w+1;i++){
      const x=i*w+offset;
      const tone=Math.round(wood?221+random()*32:239+random()*14);
      ctx.fillStyle='rgb('+tone+','+(tone-2)+','+(tone-5)+')';
      ctx.fillRect(x,y,w-seam,h-seam);
      if(!wood)continue;
      const phase=random()*6;
      ctx.lineWidth=.006;
      for(let k=1;k<24;k++){
        const v=y+h*k/25;
        ctx.strokeStyle=random()<.6?'rgba(75,46,22,.075)':'rgba(255,255,255,.32)';
        ctx.beginPath();
        ctx.moveTo(x,v);
        const bend=.018*Math.sin(phase+k*.28);
        ctx.bezierCurveTo(x+.5,v+bend,x+1.25,v-bend,x+w-seam,v);
        ctx.stroke();
      }
    }
  }
}

export function floorSurface(T,plan,room,material,quality,original){
  if(room.outdoor||!original||!material)return original;
  const points=room.points, xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const x=Math.min(...xs),z=Math.min(...zs),w=Math.max(...xs)-x,h=Math.max(...zs)-z;
  if(!(w>.01&&h>.01)||Math.max(w,h)>32)return original;
  const scale=Math.min(quality==='low'?40:quality==='high'?112:72,768/Math.max(w,h));
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const ctx=canvas.getContext('2d');
  if(!ctx)return original;
  const kind=room.floorMat||'wood',random=randomSource(719);
  ctx.scale(canvas.width/w,canvas.height/h);
  ctx.save();
  ctx.translate(w/2,h/2);
  ctx.rotate(-(room.floorRot||0)*Math.PI/180);
  const radius=Math.hypot(w,h)/2+.01;
  if(['wood','laminate','oak','tiles','tiles60','tiles_xl'].includes(kind)){
    finish(ctx,kind,radius,random,scale);
    // Fine, deterministic flecks keep stone from looking like a flat grid.
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const n=(random()+random()-1)*10;
      for(let c=0;c<3;c++)pixels.data[i+c]+=n;
    }
    ctx.putImageData(pixels,0,0);
  }else{
    const pattern=ctx.createPattern(original.image,'repeat');
    if(!pattern)return original;
    ctx.scale(material.size/original.image.width,material.size/original.image.width);
    ctx.fillStyle=pattern;
    const extent=radius*original.image.width/material.size;
    ctx.fillRect(-extent,-extent,2*extent,2*extent);
  }
  ctx.restore();
  ctx.translate(-x,-z);
  ctx.strokeStyle=ctx.fillStyle='#322922';
  ctx.lineJoin='round';
  ctx.beginPath();
  points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));
  ctx.closePath();
  for(const [width,alpha] of [[.65,.035],[.46,.05],[.32,.08],[.23,.12],[.16,.22]]){
    ctx.lineWidth=width;ctx.globalAlpha=alpha;ctx.stroke();
  }
  for(const f of plan.furniture||[]){
    if(f.floorId!==room.floorId||!f.w||!f.d||f.elevation>0||/mirror|solar|rug|tv|speaker|soundbar|plant|tree|bush|palm|monstera|cactus|lamp|stool|curtain|conifer/.test(f.kind))continue;
    const r=Math.hypot(f.w,f.d)/2+.3;
    if(f.x<x-r||f.x>x+w+r||f.y<z-r||f.y>z+h+r)continue;
    ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.rot||0);
    ctx.globalAlpha=/chair|table|desk/.test(f.kind)?.1:.26;
    ctx.shadowColor='#221911';ctx.shadowBlur=scale*.22;
    ctx.fillRect(-f.w*.47,-f.d*.47,f.w*.94,f.d*.94);
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.repeat.set(1/w,1/h);map.offset.set(-x/w,1+z/h);
  return map;
}
