// The menus of the editor open visibly, first of all the choice of the home: BOARD=planmenu
import assert from 'node:assert/strict';
import {size,view} from './floors.mjs';
export async function planmenu(p,panel){
 p.setDefaultTimeout(15000);
 await p.evaluate(()=>{const s=window.__store,plan=structuredClone(s.doc.plans[0]);plan.id='second';plan.name='Ferienwohnung am See';s.doc.plans.push(plan);s.rev++;s.subs.forEach(f=>f({event:'updated',rev:s.rev}));window.__push();window.__log.length=0});
 // saving only adds default fields to an old plan, so compare what was there
 const plans=()=>p.evaluate(()=>JSON.stringify(window.__store.doc.plans.map(({id,name,floors,rooms,walls,openings,devices,furniture,garden})=>({id,name,floors,rooms,walls,openings,devices,furniture,garden})))),before=await plans();
 // every entry can be seen and hit
 const reachable=pop=>pop.evaluate(e=>[...e.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect(),hit=e.getRootNode().elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {text:b.innerText.split('\n')[0],ok:b.contains(hit)&&r.x>=0&&r.right<=innerWidth}}));
 const opaque=pop=>pop.evaluate(e=>{const c=getComputedStyle(e).backgroundColor,m=c.match(/[\d.]+/g);return m.length<4||+m[3]===1});
 await size(p,1280,800);
 for(const v of ['day','night','plan']){
  await view(p,panel,v);
  await panel.locator('.tc-head button[aria-label="Menü"]').click();await panel.locator('.tc-sheet').getByRole('button',{name:'Editor'}).click();await panel.locator('.np-epreview canvas').waitFor();await p.waitForTimeout(800);
  const pick=panel.locator('.fx-planpick>button'),pop=panel.locator('.fx-planpick .fx-pop');
  for(const [w,h] of [[1280,800],[1024,768],[390,760]]){
   await size(p,w,h);await p.waitForTimeout(300);await pick.click();await pop.waitFor();await p.screenshot({path:`test/planmenu-${v}-${w}.png`,clip:{x:0,y:0,width:w,height:h}});
   const seen=await reachable(pop);console.log(v,w,JSON.stringify(seen));assert.equal(seen.length,2);assert.ok(seen.every(s=>s.ok),'every home can be chosen');assert.ok(await opaque(pop),'nothing shines through');
   if(w>1000){await p.keyboard.press('Escape');await pop.waitFor({state:'detached'});await pick.click();await p.mouse.click(w*.4,h*.45);await pop.waitFor({state:'detached'})}else{await pick.click();await pop.waitFor({state:'detached'})}
  }
  await size(p,1280,800);
  await pick.click();await pop.getByRole('button',{name:/Ferienwohnung/}).click();await panel.locator('.fx-planname',{hasText:'Ferienwohnung'}).waitFor();assert.equal(await pop.count(),0);
  await pick.click();await pop.getByRole('button',{name:/Modell A/}).click();await panel.locator('.fx-planname',{hasText:'Modell A'}).waitFor();
  // the other menus of the editor
  for(const b of await panel.locator('.np-etools .fx-rel>button').all()){const name=await b.innerText();await b.click();const m=panel.locator('.np-etools .fx-menu-pop');if(!await m.count())continue;const seen=await reachable(m);console.log(' ',name,seen.length,seen.filter(s=>!s.ok).map(s=>s.text).join());assert.ok(seen[0].ok&&await opaque(m),name);await b.click()}
  await panel.locator('.fx-tabs').getByRole('button',{name:'3D'}).click();await panel.locator('.tc-head').waitFor();
 }
 assert.equal(await plans(),before,'choosing a home changes no plan');assert.ok(!(await p.evaluate(()=>window.__log.some(l=>l.startsWith('svc:')))),'nothing switched');
 console.log('Editor menus checked');
}
