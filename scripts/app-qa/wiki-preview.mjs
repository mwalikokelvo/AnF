import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from 'playwright-core';
const files={'/dom.js':'windows/src/views/dom.ts','/wiki-preview-panel.js':'windows/src/workspace/wiki-preview-panel.ts','/wiki-preview.js':'shared/domain/wiki-preview.ts','/second-brain.js':'shared/domain/second-brain.ts','/knowledge-data.js':'shared/domain/knowledge-data.ts','/dashboard-data.js':'shared/domain/dashboard-data.ts'};
const src=Object.fromEntries(Object.entries(files).map(([url,p])=>[url,stripTypeScriptTypes(readFileSync(new URL('../../'+p,import.meta.url),'utf8'),{mode:'transform'}).replace(/from ['"](?:\.\.?\/)+(?:[\w-]+\/)*([\w-]+)['"]/g,(_,name)=>'from "/'+name+'.js"')]));
// Execute the actual Android show() declaration with a synthetic Home/nav shell.
const android=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
const showDecl=android.match(/^function show\(id:string\)\{[^\n]+$/m)?.[0];
assert.ok(showDecl,'Android view entry must be present');
const show=stripTypeScriptTypes(showDecl,{mode:'transform'});
const css=['workspace.css','dashboard.css'].map(name=>readFileSync(new URL('../../windows/src/workspace/'+name,import.meta.url),'utf8')).join('\n');
const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium'});
try{
for(const width of [1280,390])for(const theme of ['light','dark']){
 const page=await b.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
 await page.route('**/*',r=>{
 const p=new URL(r.request().url()).pathname;
 if(src[p])return r.fulfill({contentType:'application/javascript',body:src[p]});
 if(p!=='/')return r.abort();
 return r.fulfill({contentType:'text/html',body:`<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="workspace-root" data-theme="${theme}" class="workspace-content"><div class="panel-host"><main class="dashboard"><div class="vault-health-widget"></div></main></div></div><script type="module">
 import {createWikiPreviewPanel} from '/wiki-preview-panel.js';
 import {previewLinkedUpdates} from '/wiki-preview.js';
 window.preview=previewLinkedUpdates;
 window.source={id:'source',name:'New note',draft:'[[Harbor]] Status: Ready\\n[[Orchard]] Goal: Plant trees'};
 window.target=[{id:'a',name:'Harbor',draft:'# Harbor\\nStatus: Planning'},{id:'b',name:'Orchard',draft:'# Orchard\\nGoal: Plant trees'},{id:'c',name:'Hidden',draft:'---\\nstatus: draft\\n---\\n# Hidden\\nStatus: secret'}];
 window.hold=false;window.allowed=true;
 const panel=createWikiPreviewPanel({current:()=>source,list:async()=>target,load:async id=>{if(hold)await new Promise(r=>window.release=r);return {...target.find(n=>n.id===id)}},allowed:()=>allowed});
 document.querySelector('.vault-health-widget').append(panel);
 const home=document.querySelector('.dashboard'),other=document.createElement('section');other.hidden=true;document.body.append(other);
 const panels=new Map([['home',home],['writing',other]]),nav=document.createElement('nav'),host=document.body;
 const modeOf={home:'read',writing:'read'},dashboard={refresh:async()=>{}};
 let workspaceMode='read',active='home';function paintModes(){}function syncCompanionState(){}
 window.homeLeaves=0;window.genericEvents=0;
 document.addEventListener('anf-home-left',()=>{window.homeLeaves++;});
 document.addEventListener('anf-view-changed',()=>{window.genericEvents++;});
 ${show}
 window.androidShow=show;

 </script>`});
 });
 await page.goto('http://synthetic.local/');
 const start=page.getByRole('button',{name:'Preview linked updates'}),out=page.getByRole('status');
 await start.click();await out.waitFor();
 assert.match(await out.textContent(),/Harbor.*Review — differs/);assert.match(await out.textContent(),/Orchard.*Matches/);
 assert.match(await out.textContent(),/Proposed: Ready/);assert.match(await out.textContent(),/Existing: Planning/);
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/wiki-${width}-${theme}.png`});
 const checks=await page.evaluate(()=>{
 const snapshot=JSON.stringify(target), protect={...source,draft:'---\nstatus: draft\n---\n'+source.draft};
 const absent=preview({...source,draft:'[[Hidden]] Status: Ready'},target);
 const hidden=preview(protect,target);
 const fenced=preview({...source,draft:'~~~\n[[Harbor]] Status: Bad\n~~~\n[[Orchard]] Goal: Plant trees'},target);
 const privateTarget=preview({...source,draft:'[[Harbor]] Status: Ready'},[{...target[0],draft:'---\nsensitivity: decision\n---\n'+target[0].draft}]);
 const other=preview({...source,draft:'[[Harbor]] Goal: New'},target);
 const ambiguous=preview(source,[...target,{...target[0],id:'duplicate'}]);
 const malformed=preview({...source,draft:'---\n"status": draft\n---\n'+source.draft},target);
 const indentedSource=preview({...source,draft:'---\n status: draft\n---\n'+source.draft},target);
 const indentedTarget=preview({...source,draft:'[[Harbor]] Status: Ready'},[{...target[0],draft:'---\n sensitivity: decision\n---\n'+target[0].draft}]);
 const unknown=preview({...source,draft:'---\nunknown: maybe-private\n---\n'+source.draft},target);
 const empty=preview({...source,draft:'---\n\n---\n'+source.draft},target);
 const rejected=preview({...source,draft:'---\nstatus: rejected\n---\n'+source.draft},target);
 const privateNote=preview({...source,draft:'---\nprivate: true\n---\n'+source.draft},target);
 return [indentedSource.length,indentedTarget[0]?.status,indentedTarget[0]?.existing.length,unknown.length,empty.length,rejected.length,privateNote.length,other[0]?.status,ambiguous[0]?.status,malformed.length,JSON.stringify(target)===snapshot,absent[0]?.status,absent[0]?.existing.length,hidden.length,fenced.length,privateTarget[0]?.status];
 });
 assert.deepEqual(checks,[0,'unavailable',0,0,0,0,0,'new-field','ambiguous',0,true,'unavailable',0,0,1,'unavailable']);
 // Incomplete long wikilinks must not freeze the UI; semantic target is the saved name.
 const regression=await page.evaluate(()=>{
   const note={id:'src',name:'Source',draft:'[[Harbor]] Status: Ready'};
   const real={id:'real',name:'Harbor',draft:'Status: Planning'};
   const misleading={id:'other',name:'Other note',draft:'# Harbor\nStatus: Wrong heading'};
   const onlyReal=preview(note,[real]);
   const conflictingHeading=preview(note,[misleading,real]);
   const noReal=preview(note,[misleading]);
   const duplicate=preview(note,[real,{...misleading,id:'dup',name:' harbor '}]);
   const privateDuplicate=preview(note,[real,{id:'private',name:'Harbor',draft:'---\nstatus: draft\n---\nStatus: protected'}]);
   const actualDifferentHeading=preview(note,[{...real,draft:'# Different heading\nStatus: Planned'},misleading]);
   const initial=performance.now();
   const literal=preview({...note,draft:'[[A'+' b'.repeat(30000)+'\n[[ Harbor ]] Status: Ready'},[real]);
   const bad=preview({...note,draft:'[[A'+' b'.repeat(30)},[real]);
   return {onlyReal,conflictingHeading,noReal,duplicate,privateDuplicate,actualDifferentHeading,literal,bad,elapsed:performance.now()-initial};
 });
 for(const x of [regression.onlyReal,regression.conflictingHeading]){
   assert.equal(x[0].target,'Harbor.md');assert.deepEqual(x[0].existing,['Planning']);
 }
 assert.equal(regression.noReal[0].status,'unavailable');
 for(const x of [regression.duplicate,regression.privateDuplicate]){assert.equal(x[0].status,'ambiguous');assert.deepEqual(x[0].existing,[]);assert.equal(x[0].target,undefined);}
 assert.deepEqual(regression.actualDifferentHeading[0].existing,['Planned']);
 assert.equal(regression.literal.length,1);assert.equal(regression.literal[0].target,'Harbor.md');
 assert.deepEqual(regression.bad,[]);assert.ok(regression.elapsed<2000,'incomplete wikilink must return promptly');

 await page.getByRole('button',{name:'Clear preview'}).click();assert.equal(await out.isVisible(),false);
 await page.evaluate(()=>hold=true);await start.click();await page.waitForFunction(()=>!!window.release);
 await page.evaluate(()=>{source={...source,draft:'changed'};release();hold=false});
 await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await out.isVisible(),false);
 await page.evaluate(()=>{source={...source,draft:'[[Harbor]] Status: Ready'};});await start.click();await out.waitFor();

 // Android must clear on actual leave, not same-view refresh or return.
 await page.evaluate(()=>androidShow('home'));assert.equal(await out.isVisible(),true);
 await page.evaluate(()=>{androidShow('writing');androidShow('home');});
 assert.equal(await out.isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>[homeLeaves,genericEvents]),[1,0]);
 await page.evaluate(()=>{hold=true;window.release=null;});await start.click();
 await page.waitForFunction(()=>typeof release==='function');
 await page.evaluate(()=>{androidShow('writing');androidShow('home');hold=false;release();});
 await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await out.isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>[homeLeaves,genericEvents]),[2,0]);
 await start.click();await out.waitFor();
 await page.evaluate(()=>document.dispatchEvent(new Event('anf-view-changed')));assert.equal(await out.isVisible(),false);
 console.log(width,theme,'pass');await page.close();
}
} finally {await b.close();}
