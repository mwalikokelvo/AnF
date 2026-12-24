import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from 'playwright-core';
const files={'/dom.js':'windows/src/views/dom.ts','/commitment-panel.js':'windows/src/workspace/commitment-panel.ts','/dashboard-data.js':'shared/domain/dashboard-data.ts'};
const src=Object.fromEntries(Object.entries(files).map(([url,p])=>[url,stripTypeScriptTypes(readFileSync(new URL('../../'+p,import.meta.url),'utf8'),{mode:'transform'}).replace(/from ['"](?:\.\.?\/)+(?:[\w-]+\/)*([\w-]+)['"]/g,(_,name)=>'from "/'+name+'.js"')]));
// Standalone panel verifies the event contract; composed #508 proof executes Android's actual view entry.
const verifyAndroidEntry=process.env.VERIFY_ANDROID_ENTRY==='1';
let show="function show(id){const leavingHome=active==='home'&&id!=='home';active=id;for(const [key,panel] of panels)panel.hidden=key!==id;if(leavingHome)document.dispatchEvent(new Event('anf-home-left'));}";
if(verifyAndroidEntry){
 const android=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
 const decl=android.match(/^function show\(id:string\)\{[^\n]+$/m)?.[0];
 assert.ok(decl?.includes("anf-home-left"),'compose #508 Home-leave dispatch first');
 show=stripTypeScriptTypes(decl,{mode:'transform'});
}
const css=['workspace.css','dashboard.css'].map(name=>readFileSync(new URL('../../windows/src/workspace/'+name,import.meta.url),'utf8')).join('\n');
const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium'});
try{for(const width of [1280,390])for(const theme of ['light','dark']){
 const page=await b.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
 await page.route('**/*',r=>{const p=new URL(r.request().url()).pathname;if(src[p])return r.fulfill({contentType:'application/javascript',body:src[p]});if(p!=='/')return r.abort();return r.fulfill({contentType:'text/html; charset=utf-8',body:`<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="workspace-root" data-theme="${theme}" class="workspace-content"><div class="panel-host"><main class="dashboard"><details open class="dashboard-task-drawer"><summary>Tasks across your drafts</summary><div id="mount"></div></details></main></div></div><script type="module">
 import {createCommitmentPanel,recentCommitments} from '/commitment-panel.js';
 window.recent=recentCommitments;window.now=new Date(2026,11,24,12);window.cur={id:'edit',name:'Daily · 2026-12-23',draft:'- [ ] unsaved'};window.rows=[{id:'edit',name:cur.name,draft:cur.draft},{id:'old',name:'Daily · 2026-12-16',draft:'- [ ] Old task'},{id:'invalid',name:'Daily · 2026-11-31',draft:'- [ ] Invalid date'},{id:'a',name:'Daily · 2026-12-17',draft:'- [ ] #habit/read\\n- [x] done\\n~~~\\n- [ ] fenced\\n~~~\\n- [ ] Synthetic return book'},{id:'hidden',name:'Daily · 2026-12-18',draft:'---\\nstatus: draft\\n---\\n- [ ] hidden task'},{id:'b',name:'Daily · 2026-12-19',draft:'- [ ] Synthetic call library'},{id:'today',name:'Daily · 2026-12-24',draft:'- [ ] today'}];window.opens=[];window.loads=[];window.hold=false;window.allowed=true;
 const panel=createCommitmentPanel({current:()=>cur,list:async()=>rows.map(({id,name})=>({id,name})),load:async id=>{loads.push(id);if(hold)await new Promise(r=>window.release=r);return {...rows.find(n=>n.id===id)}},open:async(id,line)=>{if(window.holdOpen)await new Promise((_,reject)=>window.rejectOpen=()=>reject(Error('open failed')));if(window.failOpen)throw Error('open failed');opens.push([id,line]);},allowed:()=>allowed},()=>now);document.querySelector('#mount').append(panel);
 const home=document.querySelector('.dashboard'),other=document.createElement('section');other.hidden=true;document.body.append(other);
 const panels=new Map([['home',home],['writing',other]]),nav=document.createElement('nav'),host=document.body;
 const modeOf={home:'read',writing:'read'},dashboard={refresh:async()=>{}};
 let workspaceMode='read',active='home';function paintModes(){}function syncCompanionState(){}
 window.homeLeaves=0;window.genericEvents=0;
 document.addEventListener('anf-home-left',()=>window.homeLeaves++);
 document.addEventListener('anf-view-changed',()=>window.genericEvents++);
 ${show}
 window.androidShow=show;

 </script>`});});
 await page.goto('http://synthetic.local/');const review=page.getByRole('button',{name:'Review a recent commitment'}),out=page.getByRole('status'),tap=async loc=>width===390?loc.tap():loc.click();
 await tap(review);await out.waitFor();assert.match(await out.textContent(),/Synthetic return book/);assert.match(await out.textContent(),/Daily · 2026-12-17/);assert.equal(await page.evaluate(()=>opens.length),0);assert.deepEqual(await page.evaluate(()=>loads),['a']);
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/commitment-${width}-${theme}.png`});

 // Failed open leaves no stale task visible and allows review of the same row again.
 await page.evaluate(()=>window.failOpen=true);await tap(page.getByRole('button',{name:'Open source'}));
 await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('Could not open saved source.'));
 assert.equal(await out.textContent(),'Could not open saved source.');assert.equal(await page.evaluate(()=>opens.length),0);
 await page.evaluate(()=>window.failOpen=false);await tap(review);await out.waitFor();assert.match(await out.textContent(),/Synthetic return book/);
 // Same view retains review; actual Home-leave contract clears.
 await page.evaluate(()=>androidShow('home'));assert.equal(await out.isVisible(),true);
 await page.evaluate(()=>{androidShow('writing');androidShow('home');});assert.equal(await out.isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>[homeLeaves,genericEvents]),[1,0]);
 await tap(review);await out.waitFor();
 // A late rejection after leaving must not paint an obsolete error or task.
 await page.evaluate(()=>{window.holdOpen=true;window.rejectOpen=null;});await tap(page.getByRole('button',{name:'Open source'}));
 await page.waitForFunction(()=>typeof rejectOpen==='function');
 await page.evaluate(()=>{androidShow('writing');androidShow('home');window.holdOpen=false;rejectOpen();});
 await page.waitForTimeout(30);assert.equal(await out.isVisible(),false);assert.equal(await page.evaluate(()=>opens.length),0);
 await tap(review);await out.waitFor();assert.match(await out.textContent(),/Synthetic return book/);
 await page.evaluate(()=>document.dispatchEvent(new Event('anf-view-changed')));assert.equal(await out.isVisible(),false);
 await tap(review);await out.waitFor();
  await tap(page.getByRole('button',{name:'Not now'}));assert.match(await out.textContent(),/Set aside/);
 await tap(review);await out.waitFor();assert.match(await out.textContent(),/Synthetic call library/);assert.equal(await page.evaluate(()=>opens.length),0);
 await page.evaluate(()=>rows.find(n=>n.id==='b').draft='- [x] Synthetic call library');await tap(page.getByRole('button',{name:'Open source'}));await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('changed'));assert.equal(await page.evaluate(()=>opens.length),0);
 await page.evaluate(()=>rows.find(n=>n.id==='b').draft='- [ ] Synthetic call library');await tap(review);await out.waitFor();await tap(page.getByRole('button',{name:'Open source'}));await page.waitForFunction(()=>opens.length===1);assert.deepEqual(await page.evaluate(()=>opens),[['b',0]]);
 const counts=await page.evaluate(()=>['2026-12-24','2026-12-16','2026-11-31','2026-12-17','2026-12-23'].map(d=>recent({id:'z',name:'Daily · '+d,draft:'- [ ] x'},now).length));assert.deepEqual(counts,[0,0,0,1,1]);
 assert.deepEqual(await page.evaluate(()=>['---\nstatus: draft\n---\n- [ ] x','    - [ ] x','<!--\n- [ ] x\n-->','~~~\n- [ ] x\n~~~','- [/] x','- [x] x','- [ ] #habit/x'].map(draft=>recent({id:'z',name:'Daily · 2026-12-23',draft},now).length)),[0,0,0,0,0,0,0]);
 for(const why of ['switch','close','blur','home','midnight']){
   await page.evaluate(why=>{hold=true;window.release=null;rows.find(n=>n.id==='a').draft='- [ ] Unsnoozed fixture '+why},why);
   await tap(review);await page.waitForFunction(()=>typeof release==='function');
   await page.evaluate(why=>{if(why==='switch')cur={...cur,draft:'changed'};if(why==='close')document.querySelector('details').open=false;if(why==='blur')window.dispatchEvent(new Event('blur'));if(why==='home'){androidShow('writing');androidShow('home');}if(why==='midnight')now=new Date(2026,11,25,0);hold=false;release();},why);
   await page.waitForFunction(()=>!document.querySelector('#mount button').disabled);assert.equal(await out.isVisible(),false);
   if(why==='close')await page.evaluate(()=>document.querySelector('details').open=true);
 }
 console.log(width,theme,'PASS');await page.close();
}}finally{await b.close();}
