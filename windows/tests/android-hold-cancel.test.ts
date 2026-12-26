import test from 'node:test';
import assert from 'node:assert/strict';
import { DeskCompanionView } from '../../android/web/desk-companion.ts';

test('hold sends only on current deliberate release, never on interruption', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis,'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis,'document');
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {hidden:false});
  const calls: (string | undefined)[] = [];
  const recognizers: Recognition[] = [];
  class Recognition {
    processLocally = false;
    onresult?: (event: unknown) => void;
    onend?: () => void;
    onerror?: () => void;
    aborted = 0;
    stopped = 0;
    started = 0;
    constructor() { recognizers.push(this); }
    start() { assert.equal(this.processLocally,true); this.started++; }
    stop() { this.stopped++; }
    abort() { this.aborted++; this.onend?.(); }
    result(text: string) { this.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:true})]}); }
  }
  Object.assign(win,{SpeechRecognition:Recognition});
  Object.defineProperty(globalThis,'window',{configurable:true,value:win});
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  try {
    const button = Object.assign(new EventTarget(), {
      classList:new Set<string>(), textContent:'',
      getBoundingClientRect:()=>({left:0,right:20,top:0,bottom:20}),
    });
    Object.assign(button.classList,{remove:button.classList.delete.bind(button.classList)});
    const view = Object.create(DeskCompanionView.prototype);
    Object.assign(view,{holdBtn:button,statusLineEl:{textContent:''},options:{
      onHoldToTalkEnd:(heard?:string)=>calls.push(heard),
    },setState:()=>{}});
    view.attachHoldListeners();
    const emit = (target:EventTarget,type:string,props:Record<string,unknown>={})=>
      target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
    const mouse = (type:string)=>emit(button,type,{button:0});
    const touch = (type:string,id=1,x=5)=>emit(button,type,{
      changedTouches:[{identifier:id,clientX:x,clientY:5}],
      touches:type==='touchstart'||type==='touchmove'?[{identifier:id}]:[],
    });
    // Each cancellation discards already recognized content; late callbacks do not send.
    for (const interrupt of [
      ()=>mouse('mouseleave'),
      ()=>emit(win,'blur'),
      ()=>emit(win,'pagehide'),
      ()=>{doc.hidden=true;emit(doc,'visibilitychange');doc.hidden=false;},
      ()=>t.mock.timers.tick(30000),
    ]) {
      mouse('mousedown'); const r=recognizers.at(-1)!;r.result('old');
      interrupt(); r.result('late'); r.onend?.(); mouse('mouseup');
      assert.deepEqual(calls,[]);
      assert.equal(r.aborted,1); assert.equal(button.classList.has('active'),false);
    }
    touch('touchstart'); const cancelled=recognizers.at(-1)!;cancelled.result('touch old');
    touch('touchcancel'); cancelled.result('late');touch('touchend');
    assert.equal(cancelled.aborted,1);assert.deepEqual(calls,[]);
    touch('touchstart');const outside=recognizers.at(-1)!;outside.result('outside');
    touch('touchmove',1,25);touch('touchend',1,25);
    assert.equal(outside.aborted,1);assert.deepEqual(calls,[]);
    // Another finger outside the button must cancel, even if lifted first.
    touch('touchstart');const multi=recognizers.at(-1)!;multi.result('multiple');
    emit(doc,'touchstart',{touches:[{identifier:1},{identifier:2}],changedTouches:[{identifier:2}]});
    emit(doc,'touchend',{touches:[{identifier:1}],changedTouches:[{identifier:2}]});
    touch('touchend');multi.result('late multi');
    assert.equal(multi.aborted,1);assert.deepEqual(calls,[]);
    // Release with another touch still active is independently rejected.
    touch('touchstart');const residual=recognizers.at(-1)!;residual.result('residual');
    emit(button,'touchend',{touches:[{identifier:2}],changedTouches:[{identifier:1,clientX:5,clientY:5}]});
    residual.result('late residual');assert.equal(residual.aborted,1);assert.deepEqual(calls,[]);
    // Release settles delayed result only once. Old timers/callbacks stay fenced.
    mouse('mousedown');const normal=recognizers.at(-1)!;mouse('mouseup');
    assert.equal(normal.stopped,1);normal.result('current');normal.result('duplicate');normal.onend?.();
    t.mock.timers.tick(1500);assert.deepEqual(calls,['current']);
    mouse('mousedown');const old=recognizers.at(-1)!;mouse('mouseup');
    mouse('mousedown');const fresh=recognizers.at(-1)!;old.result('stale');old.onend?.();
    t.mock.timers.tick(1500);assert.deepEqual(calls,['current']);
    mouse('mouseup');fresh.result('fresh');assert.deepEqual(calls,['current','fresh']);
    // Pagehide can interrupt release settlement; no later result is dispatched.
    mouse('mousedown');const settling=recognizers.at(-1)!;mouse('mouseup');
    emit(win,'pagehide');settling.result('hidden');t.mock.timers.tick(1500);
    assert.deepEqual(calls,['current','fresh']);assert.equal(settling.aborted,1);
    // A recognizer without local capability is never started.
    class NoLocal { start(){throw new Error('must not start');} }
    Object.assign(win,{SpeechRecognition:NoLocal});
    mouse('mousedown');mouse('mouseup');assert.deepEqual(calls,['current','fresh',undefined]);
  } finally {
    if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else Reflect.deleteProperty(globalThis,'window');
    if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else Reflect.deleteProperty(globalThis,'document');
    t.mock.timers.reset();
  }
});
