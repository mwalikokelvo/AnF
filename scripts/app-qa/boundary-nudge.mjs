// Run with Node 24 + Playwright. Isolated real capture card, fake local adapter.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from 'playwright-core';
const src = p=>stripTypeScriptTypes(readFileSync(new URL('../../'+p,import.meta.url),'utf8'),{mode:'transform'});
const dom=src('windows/src/views/dom.ts');
const module=src('windows/src/workspace/boundary-nudge.ts').replace('../views/dom','/dom.js');
const css=['workspace.css','dashboard.css'].map(name=>readFileSync(new URL('../../windows/src/workspace/'+name,import.meta.url),'utf8')).join('\n');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try {
 for(const width of [1280,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
  await page.route('**/*',r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/dom.js'||path==='/card.js')return r.fulfill({contentType:'application/javascript',body:path==='/dom.js'?dom:module});
   if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="workspace-root" data-theme="${theme}" class="workspace-content"><div class="panel-host"><main class="dashboard"></main></div></div><script type=module>
    import {createCaptureBoundary} from '/card.js';
    window.calls=[];window.allowed=true;window.pending=null;window.build=()=>{const scratch=document.createElement('textarea');scratch.setAttribute('aria-label','Quick capture');const state=document.createElement('p');state.setAttribute('role','status');const card=createCaptureBoundary({scratch,state,storage:localStorage,allowed:()=>window.allowed,capture:t=>{calls.push(['save',t]);return new Promise((resolve,reject)=>pending={resolve,reject})},list:async()=>[{id:'fictional',name:'Today'}],open:async id=>calls.push(['open',id]),notify:()=>{},dayName:()=>'Today',refresh:()=>{}});document.querySelector('main').replaceChildren(card)};build();
    </script>`});
   return r.abort();
  });
  await page.goto('http://synthetic.local/');
  const scratch=page.getByLabel('Quick capture',{exact:true}),save=page.getByRole('button',{name:'Save to today’s log'}),cue=page.getByLabel('Optional next step'),dismiss=page.getByRole('button',{name:'Dismiss for 24 hours'}),open=page.getByRole('button',{name:'Open today’s log'});
  const count=()=>page.evaluate(()=>calls.filter(c=>c[0]==='open').length);
  await scratch.fill('fictional task');await save.click();assert.equal(await cue.isVisible(),false);
  await page.evaluate(()=>pending.resolve());await cue.waitFor({state:'visible'});assert.equal(await count(),0);
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/boundary-${width}-${theme}.png`});
  await open.click();await cue.waitFor({state:'hidden'});await page.waitForFunction(()=>calls.some(c=>c[0]==='open'));assert.equal(await count(),1);
  await scratch.fill('edited');await save.click();await scratch.fill('different');await page.evaluate(()=>pending.resolve());await save.waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);assert.equal(await scratch.inputValue(),'different');
  await save.click();await page.evaluate(()=>pending.reject(new Error('synthetic failure')));await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);
  await save.click();await page.evaluate(()=>{allowed=false;pending.resolve()});await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);
  await page.evaluate(()=>allowed=true);await scratch.fill('blur');await save.click();await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));pending.resolve()});await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);
  await scratch.fill('another');await save.click();await page.evaluate(()=>pending.resolve());await cue.waitFor({state:'visible'});await dismiss.click();assert.equal(await cue.isVisible(),false);
  await page.evaluate(()=>build());await scratch.fill('new card');await save.click();await page.evaluate(()=>pending.resolve());await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);
  await page.evaluate(()=>localStorage.setItem('anf-quick-capture-nudge-snooze',String(Date.now()-1)));
  await page.evaluate(()=>build());await scratch.fill('next day');await save.click();await page.evaluate(()=>pending.resolve());await cue.waitFor({state:'visible'});await scratch.fill('mid-task');assert.equal(await cue.isVisible(),false);
  assert.equal(await count(),1);
  // Windows dispatches anf-view-changed; Android's show() only toggles the host panel.
  await scratch.fill('Windows pending');await save.click();await page.evaluate(()=>{document.querySelector('main').hidden=true;document.dispatchEvent(new Event('anf-view-changed'));pending.resolve()});await page.evaluate(()=>{document.querySelector('main').hidden=false;document.dispatchEvent(new Event('anf-view-changed'))});await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false);
  await scratch.fill('Android visible cue');await save.click();await page.evaluate(()=>pending.resolve());await cue.waitFor({state:'visible'});
  await page.evaluate(()=>{const panel=document.querySelector('main');panel.hidden=true;panel.hidden=false});assert.equal(await cue.isVisible(),false,'leaving and returning must dismiss Android cue');
  await scratch.fill('Android pending');await save.click();await page.evaluate(()=>{const panel=document.querySelector('main');panel.hidden=true;panel.hidden=false;pending.resolve()});await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await cue.isVisible(),false,'Android pending completion after navigation must stay quiet');
  await scratch.fill('Fresh boundary');await save.click();await page.evaluate(()=>pending.resolve());await cue.waitFor({state:'visible'});assert.equal(await count(),1);
  await page.close();console.log(width,theme,'pass');
 }
}finally{await browser.close()}
