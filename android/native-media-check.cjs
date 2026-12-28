// Integration contract: delayed native replies must not steal browser playback.
const assert=require('node:assert/strict');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.classList={add(){}};}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,fn){this.handlers[k]=fn;}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;}
}
const requests=[];let poll,stopped=0;
global.document={hidden:false,createElement:t=>new Element(t),createTextNode:t=>t,body:new Element('body')};
global.window={addEventListener(){},AnFAndroid:{mediaRequest(id,op,data){requests.push({id,op,data});}}};
global.setInterval=fn=>{poll=fn;return 1;};
const {nativeMediaPanel,phoneMusicPanel,searchPhoneTracks}=require(process.argv[2]);
const state=(playing)=>({title:'Test',position:0,duration:1000,playing,count:1,error:false});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const reply=(request,playing,error='')=>window.coucouMediaResult(request.id,JSON.stringify(state(playing)),error);
(async()=>{
 const panel=nativeMediaPanel(()=>[],()=> 'off',()=>stopped++,()=>{});
 poll();const old=requests.shift();assert.equal(old.op,'status');
 const pause=panel.suspend();const action=requests.shift();assert.equal(action.op,'pause');
 poll();assert.equal(requests.length,0,'No status polling during handoff');
 reply(action,false);await pause;
 reply(old,true);await flush();assert.equal(stopped,0,'Old playing status must not stop the browser');
 poll();reply(requests.shift(),true);await flush();assert.equal(stopped,1,'Fresh external play should stop browser audio');
 const failedPause=panel.suspend();reply(requests.shift(),true,'Cannot pause');
 await assert.rejects(failedPause,/Cannot pause/,'Failed pause must prevent starting a second player');
 // Background transport must await the other player's acknowledgement.
 let allowStart,rejectStart;
 const delayed=nativeMediaPanel(()=>[],()=> 'off',()=>new Promise((resolve,reject)=>{allowStart=resolve;rejectStart=reject;}),()=>{});
 poll();reply(requests.shift(),false);await flush();
 const find=(el,text)=>el.children.find(child=>child && child.textContent===text);
 const dock=document.body.children.at(-1),toggle=find(dock,'Play');
 toggle.handlers.click();await flush();assert.equal(requests.length,0,'Do not play before handoff acknowledgement');
 allowStart();await flush();const play=requests.shift();assert.equal(play.op,'play');reply(play,true);await flush();
 toggle.handlers.click();const paused=requests.shift();assert.equal(paused.op,'pause');reply(paused,false);await flush();
 toggle.handlers.click();await flush();rejectStart(Error('Other player did not pause'));await flush();
 assert.equal(requests.length,0,'Failed handoff must not reach the native play command');
 // Phone library: search filters, scan lists real items, tap queues from that index.
 const songs=[{id:1,title:'Wimbo Wangu',artist:'Test Artist',album:'A',duration:180000},{id:2,title:'Other Song',artist:'Someone',album:'B',duration:120000},...Array.from({length:148},(_,i)=>({id:i+3,title:'Filler '+(i+3),artist:'Someone',album:'B',duration:60000}))];
 assert.equal(searchPhoneTracks(songs,'wimbo').length,1);
 assert.equal(searchPhoneTracks(songs,'test artist')[0].id,1);
 assert.equal(searchPhoneTracks(songs,'').length,150);
 assert.equal(searchPhoneTracks(songs,'artist wimbo')[0].id,1,'Search words match in any order across fields');
 assert.equal(searchPhoneTracks([{id:9,title:'Café del Mar',artist:'X',album:'Y',duration:1}],'cafe')[0].id,9,'Search ignores accents');
 assert.equal(searchPhoneTracks(songs,'wimbo someone').length,0,'Every search word must match');
 let phoneStopped=0;const phone=phoneMusicPanel(()=>phoneStopped++,()=>{});
 const scan=phone.root.children[2].children[0];scan.handlers.click();await flush();
 const listRequest=requests.shift();assert.equal(listRequest.op,'library_list');
 window.coucouMediaResult(listRequest.id,JSON.stringify({permission:true,items:songs}),'');await flush();
 const listEl=phone.root.children[3];assert.equal(listEl.children.length,150,'Scan must list phone tracks');
 listEl.children[149].handlers.click();await flush();assert.equal(phoneStopped,1,'Phone play must stop browser audio first');
 const queueRequest=requests.shift();assert.equal(queueRequest.op,'queue_phone');
 const queueData=JSON.parse(queueRequest.data);assert.equal(queueData.items.length,100,'Queue must fit the 100-item playback service limit');assert.equal(queueData.index,99,'Selected track must be preserved in the queue window');assert.equal(queueData.items[99].id,150);
 reply(queueRequest,true);await flush();
 console.log('PASS: delayed status, handoff polling, external resume, pause failure and awaited background transport handoff');
})().catch(e=>{console.error(e);process.exitCode=1;});
