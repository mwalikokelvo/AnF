import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from 'playwright-core';
const src=stripTypeScriptTypes(readFileSync(new URL('../../windows/src/workspace/lecture-cards.ts',import.meta.url),'utf8'),{mode:'transform'});
const android=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
const androidShow=stripTypeScriptTypes(android.match(/^function show\(id:string\)\{[^\n]+/m)[0],{mode:'transform'});
const androidExport=stripTypeScriptTypes(android.match(/^function exportText\(name:string,text:string,mime:string\)\{[^\n]+/m)[0],{mode:'transform'});
assert.match(android,/const audioStudio=createAudioStudio\([^\n]+,undefined,exportText\);/);
const css=['workspace.css','audio-studio.css'].map(name=>readFileSync(new URL('../../windows/src/workspace/'+name,import.meta.url),'utf8')).join('\n');
const source='---\ntitle: "Workshop"\ndate: 2026-12-24\ntype: voice-memo\nwords: 12\n---\n\n# Synthetic workshop\n\n> **[00:00 - 00:15]** Leaves face the sun.\n\n> **[00:15 - 00:30]** A seedling grows toward light.\n';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium'});
try{for(const width of [1280,390])for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,acceptDownloads:true});
 await page.route('**/*',r=>{const p=new URL(r.request().url()).pathname;if(p==='/panel.js')return r.fulfill({contentType:'application/javascript',body:src});if(p!=='/')return r.abort();return r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="workspace-root" data-theme="${theme}" class="workspace-content"><main class="audio-studio" id="audio"><h2>Audio Studio</h2><div id="mount"></div></main><div id="home" hidden></div></div><script type="module">import {createLectureCardsPanel} from '/panel.js';const native={export(name,text,mime){if(window.failExport)throw Error('synthetic failure');window.exports.push({name,text,mime});}};
window.exports=[];let active='audio',workspaceMode='listen';const modeOf={},panels=new Map([['audio',document.querySelector('#audio')],['home',document.querySelector('#home')]]),nav=document.createElement('nav'),host=document.createElement('div'),dashboard={refresh(){}},paintModes=()=>{},syncCompanionState=()=>{},notify=()=>{};
${androidExport}
window.panel=createLectureCardsPanel(${width===390?'exportText':'undefined'});const audioStudio={clearLectureCard:panel.reset};
${androidShow}
window.showView=show;document.querySelector('#mount').append(panel.root);const original=File.prototype.text;File.prototype.text=function(){if(this.name==='held.md')return new Promise(r=>window.release=r);return original.call(this)};</script>`});});
 await page.goto('http://synthetic.local/'); const root=page.locator('.lecture-cards'),status=root.locator('[role=status]'),tap=async l=>width===390?l.tap():l.click();
 const summary=root.locator('summary'),file=root.getByLabel('Local AnF transcript'),q=root.getByLabel('Your question'),a=root.getByLabel('Your answer'),dl=root.getByRole('button',{name:'Download Anki text'}),select=root.getByLabel('Timestamped segment');
 const choose=(name,text)=>file.setInputFiles({name,mimeType:'text/markdown',buffer:Buffer.from(text)});
 await tap(summary);await choose('workshop.md',source);await page.waitForFunction(()=>document.querySelector('.lecture-cards [role=status]').textContent.includes('2 timestamped'));await select.selectOption('1');
 assert.match(await root.locator('.lecture-cards-excerpt').textContent(),/seedling grows/);assert.match(await root.locator('.lecture-cards-source').textContent(),/workshop.md · 00:15–00:30/);
 assert(await dl.isDisabled());await q.fill('\u0001');await a.fill('answer');assert(await dl.isDisabled());await q.fill('Which direction does a seedling grow?');await a.fill('Toward light.');assert(!(await dl.isDisabled()));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const l of [summary,file,select,q,a,dl])assert((await l.boundingBox()).height>=44);
 await root.scrollIntoViewIfNeeded();if(process.env.SCREENSHOT_DIR)await root.screenshot({path:process.env.SCREENSHOT_DIR+'/lecture-'+width+'-'+theme+'.png'});
 let data;
 if(width===390){
   await page.evaluate(()=>window.failExport=true);await tap(dl);assert.match(await status.textContent(),/Could not request/);assert.deepEqual(await page.evaluate(()=>window.exports),[]);
   await page.evaluate(()=>window.failExport=false);await tap(dl);const records=await page.evaluate(()=>window.exports);assert.equal(records.length,1);assert.equal(records[0].name,'transcript-study-card.txt');assert.equal(records[0].mime,'text/plain');data=records[0].text;assert.match(await status.textContent(),/Export requested/);
 }else{const pending=page.waitForEvent('download');await tap(dl);const d=await pending;assert.equal(d.suggestedFilename(),'transcript-study-card.txt');data=readFileSync(await d.path(),'utf8');}
assert.equal(data,'#separator:Tab\n#html:false\n"Which direction does a seedling grow?"\t"Toward light. · Source: workshop.md · 00:15–00:30 (relative to transcript)"\n');
 if(width===390){await page.evaluate(()=>showView('home'));await page.evaluate(()=>showView('audio'));assert.equal(await root.getAttribute('open'),null);assert.equal(await root.locator('.lecture-cards-source').textContent(),'');assert.equal(await q.inputValue(),'');assert.equal(await a.inputValue(),'');await tap(summary);await choose('workshop.md',source);await page.waitForFunction(()=>document.querySelector('.lecture-cards [role=status]').textContent.includes('2 timestamped'));await select.selectOption('1');}
 await select.selectOption('0');assert.equal(await q.inputValue(),'');assert(await dl.isDisabled());
 await choose('held.md',source);await page.waitForFunction(()=>typeof release==='function');await choose('replacement.md',source);await page.waitForFunction(()=>document.querySelector('.lecture-cards-source').textContent.includes('replacement.md'));await page.evaluate(t=>release(t),source);assert.match(await root.locator('.lecture-cards-source').textContent(),/replacement.md/);
 await choose('held.md',source);await page.waitForFunction(()=>typeof release==='function');await page.evaluate(isAndroid=>{if(isAndroid){showView('home');showView('audio');}else document.dispatchEvent(new Event('anf-view-changed'));},width===390);await page.evaluate(t=>release(t),source);assert.equal(await root.getAttribute('open'),null);assert.equal(await root.locator('.lecture-cards-excerpt').textContent(),'');
 await tap(summary);await choose('held.md',source);await page.waitForFunction(()=>typeof release==='function');await tap(summary);await tap(summary);await page.evaluate(t=>release(t),source);assert.equal(await root.locator('.lecture-cards-excerpt').textContent(),'');await choose('broken.md','broken');await page.waitForFunction(()=>document.querySelector('.lecture-cards [role=status]').textContent.includes('Could not load'));assert(await dl.isHidden());await tap(summary);assert.equal(await status.textContent(),'');
 console.log(width,theme,'PASS');await page.close();
}}finally{await browser.close();}
