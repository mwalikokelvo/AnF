import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from 'playwright-core';

const src=stripTypeScriptTypes(readFileSync(new URL('../../windows/src/workspace/jarvis/safe-diagnostic-export.ts',import.meta.url),'utf8'),{mode:'transform'});
const css=['anf-design.css','workspace.css'].map(name=>readFileSync(new URL('../../windows/src/workspace/'+name,import.meta.url),'utf8')).join('\n');
const privateText='PRIVATE_SYNTHETIC_SENTINEL';
const report={result:'fail',version:'0.1.67',systemStats:{memoryTotalBytes:8589934592,memoryAvailableBytes:0,memoryUsedBytes:0,cpuUsagePercent:0,hostName:privateText},wakeClips:{total:20,wakes:17},lookalikeClips:{total:10,falseWakes:2},phase0Checks:[{check:'timer',passed:false,details:privateText}],errors:[privateText]};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium'});
try {
 for(const width of [1280,390]) for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,acceptDownloads:true});
  const blocked=[];let downloads=0;page.on('download',()=>downloads++);
  await page.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin==='http://synthetic.local'&&url.pathname==='/panel.js')return r.fulfill({contentType:'application/javascript',body:src});
   if(url.origin!=='http://synthetic.local'||url.pathname!=='/'){blocked.push(url.href);return r.abort();}
   return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="workspace-root" data-theme="${theme}" class="workspace-content"><section id="mount"></section></div><script type="module">import {createSafeDiagnosticExport} from '/panel.js';window.panel=createSafeDiagnosticExport();document.querySelector('#mount').append(panel.root); const revoke=URL.revokeObjectURL;window.revoked=0;URL.revokeObjectURL=function(url){window.revoked++;return revoke.call(URL,url)}</script>`});
  });
  await page.goto('http://synthetic.local/');
  const root=page.locator('.jarvis-safe-diagnostic'),summary=root.locator('summary'),dl=root.getByRole('button',{name:'Download safe diagnostic JSON'}),pre=root.locator('pre');
  const tap=async l=>width===390?l.tap():l.click();
  await tap(summary);assert(await dl.isDisabled());assert.equal(await pre.textContent(),'');
  const id=await page.evaluate(()=>panel.begin());await page.evaluate(({id,report})=>panel.complete(id,report),{id,report});
  assert(!await dl.isDisabled());assert.equal(downloads,0);
  const bytes=await pre.textContent();assert.match(bytes,/"reportedSelfTest": "fail"/);assert(!bytes.includes(privateText));
  assert.deepEqual(JSON.parse(bytes).reportedSystemSnapshot,{memoryTotalMb:8192,memoryAvailableMb:null,memoryUsedMb:null,cpuUsagePercent:0});
  for(const l of [summary,dl])assert((await l.boundingBox()).height>=44);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.SCREENSHOT_DIR)await root.screenshot({path:process.env.SCREENSHOT_DIR+'/safe-diagnostic-'+width+'-'+theme+'.png'});
  const pending=page.waitForEvent('download');await tap(dl);const d=await pending;
  assert.equal(d.suggestedFilename(),'anf-safe-diagnostic.json');assert.equal(readFileSync(await d.path(),'utf8'),bytes);
  await page.waitForFunction(()=>revoked===1);
  const next=await page.evaluate(()=>panel.begin());assert(await dl.isDisabled());assert.equal(await pre.textContent(),'');
  await page.evaluate(({id,report})=>panel.complete(id,report),{id,report});assert(await dl.isDisabled());
  await page.evaluate(id=>panel.fail(id),next);assert(await dl.isDisabled());
  const malformed=await page.evaluate(()=>panel.begin());await page.evaluate(id=>panel.complete(id,{result:'bad'}),malformed);assert(await dl.isDisabled());
  const unavailable=await page.evaluate(()=>panel.begin());await page.evaluate(id=>panel.complete(id,{result:'could_not_start'}),unavailable);assert(!await dl.isDisabled());assert.match(await pre.textContent(),/"reportedSelfTest": "could_not_start"/);
  await page.evaluate(()=>panel.dispose());assert(await dl.isDisabled());assert.equal(await pre.textContent(),'');
  assert.equal(downloads,1);assert.equal(blocked.length,0);
  console.log(width,theme,'PASS');await page.close();
 }
}finally{await browser.close()}
