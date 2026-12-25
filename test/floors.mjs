// Storeys and the fixed 2D plan: BOARD=floors FLOORS=1..4. Pictures of the furniture library: BOARD=furniture.
import assert from 'node:assert/strict';
const VIEWS={day:1,night:2,plan:3},SIZES=[[1280,800],[1024,768],[800,1280],[390,760],[844,390]];
export const size=async(p,w,h)=>{await p.setViewportSize({width:w,height:h});await p.evaluate(([w,h])=>{for(const id of ['#cardbox','#editorbox'])document.querySelector(id).style.display='none';Object.assign(document.querySelector('#panelbox').style,{width:w+'px',height:h+'px'})},[w,h]);await p.waitForTimeout(250)};
/** The room menu reaches up to the top and covers the choice of view: close it first, by its X. */
export const leaveRoom=async panel=>{const x=panel.locator('.fx-room>header').getByRole('button',{name:'Schließen',exact:true});if(await x.isVisible().catch(()=>false)){await x.click();await panel.locator('.fx-room').waitFor({state:'detached'})}};
export const view=async(p,panel,v)=>{await leaveRoom(panel);await panel.locator('.tc-picker').click();await panel.locator('.tc-sheet .tc-choice').nth(VIEWS[v]).click();await p.waitForTimeout(1300)};
// (setPointerCapture is stubbed below because scripted fingers have no real pointer behind them.)
export async function floors(p,panel){
 const n=+process.env.FLOORS,sw=panel.locator('.tf'),pic=name=>p.screenshot({path:`test/floors-${n}-${name}.png`});
 // Visible captions and room labels stand for what is drawn, their places for what the camera shows.
 const seen=()=>panel.evaluate(el=>[...el.shadowRoot.querySelectorAll('.np-floorname')].filter(e=>e.style.display!=='none'&&e.getClientRects().length).map(e=>e.textContent).sort());
 const labels=()=>panel.evaluate(el=>[...el.shadowRoot.querySelectorAll('.np-view3d .np-room-label')].filter(e=>e.style.display!=='none'&&e.getClientRects().length).map(e=>{const b=e.getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]}));
 const btn=name=>sw.getByRole('button',{name,exact:true});
 await size(p,1280,800);
 if(n===1){
  assert.equal(await sw.count(),0,'one storey needs no switch');
  await view(p,panel,'plan');assert.deepEqual(await seen(),[]);await pic('plan');
 }else{
  const names=['Erdgeschoss','Obergeschoss','Keller','Dachgeschoss'].slice(0,n);
  for(const v of ['day','night','plan']){
   await view(p,panel,v);
   assert.deepEqual(await seen(),[...names].sort(),v+' shows every storey');
   assert.equal((await labels()).length,5*n,v+' room labels');
   await pic(v+'-all');
   await btn('Obergeschoss').click();await p.waitForTimeout(1100);
   assert.deepEqual(await seen(),[]);assert.equal((await labels()).length,5,v+' single storey');
   assert.equal(await btn('Obergeschoss').getAttribute('aria-pressed'),'true');
   await pic(v+'-one');
   if(n>2){
    await btn('Mehrere').click();await btn('Keller').click();await p.waitForTimeout(1100);
    assert.deepEqual(await seen(),['Keller','Obergeschoss']);await pic(v+'-two');
    if(v==='plan')assert.deepEqual(await panel.locator('.tc-rooms h4').allInnerTexts(),['Keller','Obergeschoss']);
    await btn('Obergeschoss').click();await btn('Keller').click();await p.waitForTimeout(900);
    assert.equal((await labels()).length,5,'the last storey stays');
    await btn('Mehrere').click();
   }
   await btn('Alle').click();await p.waitForTimeout(1100);
  }
  // the choice stays on this device
  await btn('Erdgeschoss').click();await p.waitForTimeout(300);
  await p.reload();await panel.locator('.tf').waitFor();await p.waitForTimeout(1500);
  assert.equal(await btn('Erdgeschoss').getAttribute('aria-pressed'),'true');assert.equal((await labels()).length,5);
  await size(p,1280,800);
  // room lists name the storey, the menu switches it
  await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:/Räume/}).click();
  assert.equal(await panel.locator('.tc-device small',{hasText:'Obergeschoss'}).count(),5);await p.keyboard.press('Escape');
  await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:/Obergeschoss/}).click();
  assert.equal(await btn('Obergeschoss').getAttribute('aria-pressed'),'true');
  await btn('Alle').click();
 }
 // The plan stays where it is: dragging, wheel, touch and opening a room move nothing.
 await view(p,panel,'plan');await p.waitForTimeout(500);
 const before=JSON.stringify(await labels());
 for(const button of ['left','right','middle']){await p.mouse.move(700,300);await p.mouse.down({button});await p.mouse.move(860,430,{steps:6});await p.mouse.up({button});await p.keyboard.press('Escape')}
 await p.mouse.move(700,330);for(let i=0;i<6;i++)await p.mouse.wheel(0,-200);
 await p.evaluate(()=>{const c=document.querySelector('fab3d-panel').shadowRoot.querySelector('.np-canvas');c.setPointerCapture=c.releasePointerCapture=()=>{};const e=(t,id,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true,button:0,buttons:1}));try{e('pointerdown',91,600,300);e('pointerdown',92,700,300);e('pointermove',91,500,300);e('pointermove',92,800,300);e('pointerup',91,500,300);e('pointerup',92,800,300)}catch{}});
 await p.waitForTimeout(900);
 assert.equal(JSON.stringify(await labels()),before,'the 2D plan must not move');
 await panel.locator('.tc-rooms button').first().click();await panel.locator('.fx-room').waitFor();await p.waitForTimeout(1200);await pic('plan-room');
 assert.equal(await panel.locator('.tf').isVisible().catch(()=>false),false);
 await view(p,panel,'plan').catch(async()=>{});
 // The other views still turn.
 await view(p,panel,'day');const day=JSON.stringify(await labels());
 await p.mouse.move(640,420);await p.mouse.down();await p.mouse.move(760,450,{steps:6});await p.mouse.up();await p.waitForTimeout(700);
 assert.notEqual(JSON.stringify(await labels()),day,'3D views stay movable');
 // Nothing overlaps the switch, nothing leaves the picture.
 const bad=[];
 for(const v of ['day','night','plan'])for(const [w,h] of SIZES){
  await size(p,w,h);await view(p,panel,v);
  const hit=await panel.evaluate(el=>{const r=el.shadowRoot,box=e=>{const b=e?.getBoundingClientRect();return b&&b.width&&b.height?b:null},out=[],a=box(r.querySelector('.tf'));
   const cross=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
   if(a){if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)out.push('switch frame');for(const s of ['.tc-nav','.tc-head>button','.tc-rooms','.tc-time','.tc-board','.tk-strip .fx-schip'])for(const e of r.querySelectorAll(s)){const b=box(e);if(b&&cross(a,b))out.push('switch '+s)}}
   for(const e of r.querySelectorAll('.np-view3d .np-room-label,.np-view3d .np-floorname')){if(e.style.display==='none')continue;const b=box(e);if(!b)continue;if(a&&cross(a,b))out.push('switch covers '+e.textContent);const x=b.x+b.width/2,y=b.y+b.height/2;if(x<0||x>innerWidth||y<0||y>innerHeight)out.push('label outside '+e.textContent)}
   return out});
  if(hit.length)bad.push([v,w,h,...new Set(hit)].join(' '));
  await pic(v+'-'+w+'x'+h);
 }
 assert.deepEqual(bad,[]);
 console.log('Storeys checked',n);
}
export async function furniture(p,panel){
 await size(p,1280,800);await view(p,panel,'day');
 await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:'Editor'}).click();
 await panel.locator('.np-epreview canvas').waitFor();await p.waitForTimeout(1200);
 await panel.locator('.np-etools').getByRole('button',{name:/^Möbel$/}).first().click();
 const lib=panel.locator('.np-lib');await lib.locator('.fx-libcard').first().waitFor();await p.screenshot({path:'test/furniture-library.png'});
 const names=await lib.locator('.fx-libcard b').allInnerTexts();
 assert.equal(new Set(names).size,names.length,'names are unique');assert.ok(names.length>440,'items '+names.length);
 await lib.locator('input[type=search]').fill('couch');assert.ok(await lib.locator('.fx-libcard',{hasText:'Zweisitzer'}).count());
 await lib.locator('input[type=search]').fill('');
 const pics=await lib.evaluate(async e=>{const c=[...e.querySelectorAll('.fx-libcard')];for(const x of c){x.scrollIntoView();await new Promise(r=>setTimeout(r,60))}await new Promise(r=>setTimeout(r,2500));return [...e.querySelectorAll('.fx-libcard')].map(x=>[x.querySelector('b').innerText,x.querySelector('img.tk-thumb')?.src||''])});
 const missing=pics.filter(x=>!x[1]).map(x=>x[0]);
 const known=(process.env.ONLY||'').split('|').filter(Boolean),show=known.length?pics.filter(x=>known.includes(x[0])):pics;
 const q=await p.context().browser().newPage();await q.setViewportSize({width:1500,height:1180});
 for(let i=0;i*70<show.length;i++){await q.setContent('<body style="margin:6px;display:grid;grid-template-columns:repeat(10,1fr);gap:4px;font:11px Segoe UI;background:#fff">'+show.slice(i*70,i*70+70).map(([n,s])=>`<div style="text-align:center"><img src="${s}" style="width:140px;background:#eef1f3"><br>${n}</div>`).join(''));await q.screenshot({path:`test/furniture-${i+1}.png`})}
 await q.close();
 assert.deepEqual(missing,[]);console.log('Furniture pictures',pics.length);
}
