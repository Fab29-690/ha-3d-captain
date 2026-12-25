// Walks through menu, pages, rooms and editor in English and lists German texts that are left.
import {open} from './showcase.mjs';
// Parts that can run at the same time: node test/english.mjs views | menu | room | settings | editor
const part=process.argv[2];
const app=await open('en',{quality:'high'}),{page,panel,sheet}=app;page.setDefaultTimeout(12000);
const found=new Map();
// "an edge" and "an update" are English, "an" before a consonant is German.
const german=/[äöüßÄÖÜ]|\b(und|oder|der|die|das|den|dem|ein|eine|einen|kein|keine|nicht|mit|für|von|aus|auf|bei|zum|zur|ist|sind|wird|noch|nur|alle|heute|morgen|an(?! [aeiou])|zu|offen|Raum|Etage|Haus|Wohnung|Licht|Farbe|Breite|Tiefe|Ansicht|Karte|Hinweis|Dauer|Einrichtung|Darstellung|Automatik|Wand|Fenster|Boden|Verlauf|Aus|Vorlage|Abend|Wohnatelier|Abendmodus|Raumplan|Mittwoch|Dezember|Vollbild|Suche|Zeit|Name des|Werkzeug|Garten|Dach|Bauen|Eigene|Eigener|Startansicht|Rollladen\w*|Klima|Verbundene|Geladen|Soll|Ist)\b/;
const look=async where=>{await page.waitForTimeout(350);
 for(const t of await panel.evaluate(el=>{const out=[],walk=n=>{if(n.nodeType===3){const v=n.nodeValue.trim();if(v&&n.parentElement.tagName!=='STYLE')out.push(v)}else{if(n.nodeType===1&&n.tagName!=='STYLE')for(const a of ['title','placeholder','aria-label'])if(n.getAttribute(a))out.push(n.getAttribute(a));for(const c of n.childNodes)walk(c)}};walk(el.shadowRoot);return out}))if(german.test(t)&&!found.has(t))found.set(t,where)};
const tried=async(name,fn)=>{try{await fn()}catch(e){console.log('SKIPPED',name,e.message.split('\n')[0]);process.exitCode=1;await page.keyboard.press('Escape').catch(()=>{})}};
if(!part||part==='views'){await look('day');
for(const n of ['night','plan','day']){await tried('view '+n,()=>app.view(n));await look('view')}
await panel.locator('.tc-picker').click();await look('picker');await app.close();
const nav=panel.locator('.tc-nav button');
for(let i=1;i<await nav.count();i++){await tried('nav '+i,()=>nav.nth(i).click());await look('nav '+i);await app.close()}}
if(!part||part==='menu'){await app.menu();await look('menu');const rows=await sheet.locator('button').count();await app.close();
for(let i=1;i<rows;i++)await tried('menu '+i,async()=>{
 await app.menu();const b=sheet.locator('button').nth(i),name=(await b.innerText()).replace(/\n/g,' ');
 if(/Vollbild|full screen|Editor|Rolll|Shutter pos|Settings/i.test(name))return app.close();
 await b.click();await look(name);
 for(const s of await panel.locator('summary:visible').all())await s.click().catch(()=>{});await look(name);await app.close();await app.close()})}
if(!part||part==='room')await tried('room',async()=>{await app.view('plan');await panel.locator('.tc-rooms button').first().click();await look('room');for(const s of await panel.locator('.fx-room summary').all())await s.click().catch(()=>{});await look('room');await panel.locator('.fx-room>header').getByRole('button',{name:'Close',exact:true}).click();await panel.locator('.fx-room').waitFor({state:'detached'})});
if(!part||part==='settings')await tried('settings',async()=>{await app.menu();await sheet.locator('button').last().click();await look('settings');const pages=panel.locator('.np-settings [data-page]');for(let i=0;i<await pages.count();i++){await pages.nth(i).click();await look('settings '+i);if(!await pages.count())break}});
await app.browser.close();
if(!part||part==='editor'){const ed=await open('en',{quality:'high'});ed.page.setDefaultTimeout(12000);
const {panel,sheet,page}=ed;const lookEd=async w=>{const old=panel;await page.waitForTimeout(300);for(const t of await old.evaluate(el=>[...el.shadowRoot.querySelectorAll('*')].filter(e=>e.tagName!=='STYLE').flatMap(e=>[...[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue.trim()),e.title,e.placeholder,e.getAttribute('aria-label')]).filter(Boolean)))if(german.test(t)&&!found.has(t))found.set(t,w)};
 await tried('editor',async()=>{await ed.menu();await sheet.getByRole('button',{name:'Editor',exact:true}).click();await panel.locator('.fx-tabs').waitFor();await lookEd('editor');
  const tabs=panel.locator('.fx-tabs button');for(let i=0;i<await tabs.count();i++){const n=await tabs.nth(i).innerText();if(/^3D/.test(n))continue;await tabs.nth(i).click().catch(()=>{});await lookEd('editor '+n)}});
 await tried('library',async()=>{await panel.getByRole('button',{name:'Furniture',exact:true}).first().click();await lookEd('library');await panel.locator('.np-lib .np-x').click();
  for(const n of [/^Build/,/^Outside/,/^Devices/]){await panel.getByRole('button',{name:n}).first().click();await lookEd('menu '+n);await page.keyboard.press('Escape')}});
 console.log(ed.errors);await ed.browser.close()}
console.log(found.size);for(const [t,w] of found)console.log(JSON.stringify(t)+'  <'+w+'>');
if(found.size)process.exitCode=1;
