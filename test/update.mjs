// After an update an open page shows a notice. It loads again only when the person presses the button.
import fs from 'node:fs';import {chromium} from 'playwright';
import {vendor} from './vendor.mjs';
const {version}=JSON.parse(fs.readFileSync('custom_components/fab3d/manifest.json','utf8'));
const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
const check=(ok,name,detail='')=>{console.log(ok?'ok  ':'FAIL',name,ok?'':detail);if(!ok)process.exitCode=1};
async function open(served,{language='de',remove}={}){
 const p=await b.newPage({viewport:{width:1300,height:1300}}),seen={loads:0,asked:0,fresh:0,outside:[]};
 p.on('pageerror',e=>{console.log('PAGEERROR',e.message);process.exitCode=1});
 p.on('load',()=>seen.loads++);
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),n=u.pathname;
  if(u.host!=='test.local'){seen.outside.push(u.host);return r.abort()}
  if(n==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync('test/ha.html','utf8')});
  if(n==='/ha-stub.js')return r.fulfill({path:'custom_components/fab3d/frontend/fab3d.js',contentType:'application/javascript'});
  if(n==='/fab3d_static/fab3d.js'){seen.fresh++;return r.fulfill({body:''})}
  if(n==='/fab3d_static/version.json'){seen.asked++;return r.fulfill({json:{version:served}})}
  if(n.startsWith('/fab3d_static/vendor/'))return vendor(r,n);
  return r.fulfill({status:204});
 });
 await p.addInitScript(()=>{window.connectStates={fab3d:'loaded'};window.__notices=[];window.addEventListener('hass-notification',e=>window.__notices.push(e.detail))});
 await p.goto('http://test.local/');await p.waitForFunction(()=>window.__ready);
 await p.evaluate(l=>{window.__hass.language=l},language);
 if(remove)await p.evaluate(()=>document.querySelectorAll('fab3d-panel,fab3d-card').forEach(e=>e.remove()));
 await p.waitForTimeout(6000);
 return {p,seen,notices:await p.evaluate(()=>window.__notices.map(n=>({message:n.message,button:n.action.text,duration:n.duration})))};
}
{const {p,seen,notices}=await open(version);check(seen.asked===1&&!notices.length&&seen.loads===1,'same version: nothing happens',JSON.stringify([seen,notices]));
 check(!seen.outside.length,'nothing is loaded from the internet',seen.outside.join());await p.close()}
{const {p,seen,notices}=await open('99.0.0');
 check(notices.length===1&&notices[0].message.includes('99.0.0')&&notices[0].button==='Neu laden'&&notices[0].duration===-1,'newer version: one notice',JSON.stringify(notices));
 check(seen.loads===1,'the page does not reload by itself',JSON.stringify(seen));
 await Promise.all([p.waitForEvent('load'),p.evaluate(()=>{window.__notices[0].action.action()})]);
 check(seen.loads===2&&seen.fresh>0,'the button loads the new version',JSON.stringify(seen));await p.close()}
{const {p,notices}=await open('99.0.0',{language:'en'});check(notices[0]?.button==='Reload','the notice is in English too',JSON.stringify(notices));await p.close()}
{const {p,seen,notices}=await open('99.0.0',{remove:true});check(!seen.asked&&!notices.length,'pages without 3D Captain ask nothing',JSON.stringify([seen,notices]));await p.close()}
await b.close();
