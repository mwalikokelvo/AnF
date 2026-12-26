import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
function fixture(){
  const extract=(start:string,end:string)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
  const code='let busy=false;\n'+extract('let pairingGeneration=','\nconst ')+'\n'+extract('const pairingAccess=','const editor=')+'\n'+extract('function routeVoiceQuestion(','const startHereBtn=')+'\n'+extract('let linkSequence=','async function syncCompanionState')+'\n'+extract('const forgetPairing=','const connection=')+'\n'+extract("pairing.addEventListener('input'","const syncDocuments=");
  const controls=[{disabled:false},{disabled:false},{disabled:false},{disabled:true}],states:string[]=[];
  const settings={disabled:false},pairing={value:'A',disabled:false,handler:()=>{},addEventListener(_name:string,handler:()=>void){this.handler=handler;}};
  const buttons=new Map<string,{disabled:boolean;action:()=>void}>();
  const requests:string[]=[],spoken:string[]=[],messages:string[]=[],timers=new Map<number,()=>void>();
  const badge:boolean[]=[];let seq=0,saves=0;
  const ctx={window:{}, pairing, project:{id:'one'}, prompt:{value:''}, connectionStatus:{textContent:''},
    native:{linkRequest(id:string){requests.push(id);}}, deskCompanion:{setState(){},setConnected(v:boolean){badge.push(v);},dismissApproval(){},speakLocal(s:string){spoken.push(s);}},
    notify(s:string){messages.push(s);},show(){},autosave(){saves++;},
    button(label:string,action:()=>void){const b={disabled:false,action};buttons.set(label,b);return b;},
    root:{querySelectorAll(){return [...controls,settings,pairing,...buttons.values()];},setAttribute(_name:string,value:string){states.push(value);}},editor:{setReadOnly(){}},
    setTimeout(fn:()=>void){timers.set(++seq,fn);return seq;},clearTimeout(id:number){timers.delete(id);}};
  const api=runInNewContext(stripTypeScriptTypes(code)+'\n({routeVoiceQuestion,linkCall,invalidatePairing,run,register(el){pairingAccess.add(el);},isBusy(){return busy;},result:window.linkResult, move(){viewGeneration++;}, changeProject(){project={id:"two"};}})',ctx);
  api.register(settings);api.register(pairing);
  function change(value:string){ctx.pairing.value=value;ctx.pairing.handler();ctx.connectionStatus.textContent='Changed';}
  const response=(id:string,text:string)=>api.result(id,JSON.stringify({ok:{text}}),'');
  return{api,ctx,requests,spoken,messages,timers,badge,change,response,saves:()=>saves,settings,controls,states,forget:buttons.get('Forget pairing code')!};
}
const drain=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
test('pairing change/forget invalidates pending reply, timeout, and ABA',async()=>{
  const f=fixture();f.api.routeVoiceQuestion('old');const old=f.requests[0],timeout=[...f.timers.values()][0];
  f.change('B');f.change('A');assert.equal(f.timers.size,0);
  f.response(old,'old answer');f.api.result(old,'','old error');timeout();await drain();
  assert.equal(f.ctx.connectionStatus.textContent,'Changed');assert.deepEqual(f.spoken,[]);assert.equal(f.ctx.prompt.value,'');assert.equal(f.saves(),0);assert.equal(f.badge.includes(true),false);
  f.api.routeVoiceQuestion('fresh');f.response(f.requests[1],'fresh answer');await drain();assert.deepEqual(f.spoken,['fresh answer']);assert.equal(f.badge.at(-1),true);
  f.api.routeVoiceQuestion('forget');f.change('');f.response(f.requests[2],'late');await drain();assert.deepEqual(f.spoken,['fresh answer']);assert.equal(f.ctx.prompt.value,'');
});
test('voice callback belongs to current request, project and view',async()=>{
  const f=fixture();f.api.routeVoiceQuestion('old');f.api.routeVoiceQuestion('new');f.response(f.requests[0],'old');f.response(f.requests[1],'new');await drain();assert.deepEqual(f.spoken,['new']);
  f.api.routeVoiceQuestion('view');f.api.move();f.api.result(f.requests[2],'','late error');await drain();assert.equal(f.ctx.prompt.value,'');assert.equal(f.saves(),0);
  f.api.routeVoiceQuestion('project');f.api.changeProject();f.response(f.requests[3],'old project');await drain();assert.deepEqual(f.spoken,['new']);
  f.api.routeVoiceQuestion('current error');f.api.result(f.requests[4],'','current error');await drain();assert.equal(f.ctx.prompt.value,'current error');assert.equal(f.saves(),1);
});
test('pending regular call rejects on pairing change and fresh normal call succeeds',async()=>{
  const f=fixture();const old=f.api.linkCall('/v1/list',{});const failed=assert.rejects(old,/Pairing changed/);f.change('B');await failed;
  const fresh=f.api.linkCall('/v1/list',{});f.response(f.requests[0],'late');f.response(f.requests[1],'fresh');assert.equal((await fresh).text,'fresh');
  assert.equal(f.timers.size,0);assert.equal(f.badge.at(-1),true);
});
test('input and programmatic Forget both invalidate, and async consumers fence before use',()=>{
  assert.match(source,/pairing\.addEventListener\('input',\(\)=>\{invalidatePairing\(\)/);
  assert.match(source,/pairing\.value='';invalidatePairing\(\)/);
  assert.match(source,/if\(!current\(\)\|\|e instanceof PairingChanged\)return;prompt\.value=query/);
  assert.match(source,/if\(generation!==pairingGeneration\)return;\s+deskCompanion\.setConnected\(true\)/);
  assert.match(source,/catch\{if\(generation===pairingGeneration\)deskCompanion\.setConnected\(false\);\}/);
  assert.match(source,/requirePairing\(generation\);if\(owner!==project\)throw new PairingChanged\('Conversation changed'\);\s+if\(!result\.text/);
  assert.match(source,/requirePairing\(generation\);const received=fromWire\(result/);
});

test('actual busy wrapper preserves only pairing access during PC operation; Forget releases busy',async()=>{
  const f=fixture();
  const pending=f.api.run(async()=>{await f.api.linkCall('/v1/ask',{});assert.fail('stale request must reject');},true);
  assert.equal(f.api.isBusy(),true);assert.equal(f.settings.disabled,false);assert.equal(f.ctx.pairing.disabled,false);assert.equal(f.forget.disabled,false);assert.ok(f.controls.every(c=>c.disabled));
  f.forget.action();await pending;assert.equal(f.api.isBusy(),false);assert.equal(f.ctx.pairing.value,'');assert.equal(f.ctx.connectionStatus.textContent,'Pairing code forgotten. Connection not checked.');
  f.response(f.requests[0],'stale');await drain();assert.deepEqual(f.spoken,[]);assert.equal(f.badge.includes(true),false);assert.equal(f.saves(),0);
  assert.deepEqual(f.controls.map(c=>c.disabled),[false,false,false,true]);assert.deepEqual(f.states,['true','false']);
  let finish!:()=>void;const ordinary=f.api.run(()=>new Promise<void>(resolve=>{finish=resolve;}));
  assert.equal(f.settings.disabled,true);assert.equal(f.ctx.pairing.disabled,true);assert.equal(f.forget.disabled,true);finish();await ordinary;
  assert.equal(f.settings.disabled,false);assert.equal(f.ctx.pairing.disabled,false);assert.equal(f.forget.disabled,false);
});
test('busy exceptions are registered only for Settings, pairing and Forget, and only PC operations opt in',()=>{
  assert.match(source,/if\(id==='settings'\)pairingAccess\.add\(b\)/);
  assert.match(source,/pairingAccess\.add\(pairing\)/);assert.match(source,/pairingAccess\.add\(forgetPairing\)/);
  assert.equal((source.match(/pairingAccess\.add\(/g)||[]).length,3);
  assert.match(source,/const askPC=button[\s\S]*?\},true\),'primary'\);/);
  assert.match(source,/button\('Check connection',\(\)=>void run[\s\S]*?\},true\)\)/);
  assert.match(source,/button\('Sync now',\(\)=>void run\(syncNow,true\)/);
});
test('busy pairing edit cancels sync request locally without a timeout or stale state',async()=>{
  const f=fixture();
  const pending=f.api.run(async()=>{await f.api.linkCall('/v1/sync',{});assert.fail('old sync reply must reject');},true);
  const timeout=[...f.timers.values()][0];assert.equal(f.ctx.pairing.disabled,false);
  f.change('B');await pending;timeout();f.response(f.requests[0],'old');await drain();
  assert.equal(f.api.isBusy(),false);assert.equal(f.ctx.connectionStatus.textContent,'Changed');assert.equal(f.badge.includes(true),false);assert.equal(f.timers.size,0);
});
