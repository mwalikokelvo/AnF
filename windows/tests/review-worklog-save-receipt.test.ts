import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLocalWorkLog} from '../src/workspace/brag-document.js';
import {createReviewPanel} from '../src/workspace/review-panel.js';

class Element {
  children: Element[] = [];
  attrs = new Map<string, string>();
  events = new Map<string, Array<() => void>>();
  textContent = '';
  value = '';
  disabled = false;
  hidden = false;
  constructor(public tag: string) {}
  setAttribute(k: string, v: string) {
    this.attrs.set(k,v);
    if (k === 'disabled') this.disabled = true;
    if (k === 'hidden') this.hidden = true;
  }
  append(...nodes: Element[]) { this.children.push(...nodes); }
  addEventListener(k: string, fn: () => void) { this.events.set(k,[...(this.events.get(k)??[]),fn]); }
  fire(k:string) { for(const fn of this.events.get(k)??[]) fn(); }
  find(fn:(e:Element)=>boolean):Element|undefined {
    if(fn(this))return this;
    for(const c of this.children){const found=c.find(fn);if(found)return found;}
  }
}
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
const row=(number:unknown,title='Synthetic test work')=>({number,title,mergedAt:'2026-12-20T00:00:00Z'});
test('local JSON PR exports skip and name nonpositive, fractional, unsafe and missing IDs',()=>{
  const data = [row(2), row(0),row(-1),row(2.5),row(Number.MAX_SAFE_INTEGER+1),row('3'),row(undefined),row(Number.MAX_SAFE_INTEGER)];
  const result=parseLocalWorkLog(JSON.stringify(data),'Test');
  assert.deepEqual(result.entries.map(e=>e.pr),[2,Number.MAX_SAFE_INTEGER]);
  assert.equal(result.skippedInvalidPrIds,6);
});
function fixture() {
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:(tag:string)=>new Element(tag),
    createTextNode:(text:string)=>Object.assign(new Element('#text'),{textContent:text})}});
  const calls:string[]=[], notices:string[]=[];
  const pending:{resolve:()=>void;reject:(error:Error)=>void}[]=[];
  const root=createReviewPanel((text)=>{calls.push(text);return new Promise<void>((resolve,reject)=>pending.push({resolve,reject}));},
    t=>notices.push(t)) as unknown as Element;
  const find=(p:(e:Element)=>boolean)=>{const e=root.find(p);assert.ok(e);return e;};
  const button=(t:string)=>find(e=>e.tag==='button'&&e.textContent===t);
  const paste=find(e=>e.attrs.get('aria-label')==='Paste local git log or PR JSON export');
  const status=find(e=>e.attrs.get('role')==='status');
  const save=button('Save to today’s log');
  const build=(text:string)=>{paste.value=text;button('Build work log from local data').fire('click');};
  return {calls, notices, pending, paste, status, save, build, restore:()=>{
    if(prior)Object.defineProperty(globalThis,'document',prior);else Reflect.deleteProperty(globalThis,'document');
  }};
}
test('same preview cannot duplicate saves, failure permits retry',async()=>{
  const f=fixture();
  try {
    f.build(JSON.stringify([row(1)])); f.save.fire('click');f.save.fire('click');
    assert.equal(f.calls.length,1);f.pending[0].reject(Error('synthetic failure'));await flush();
    assert.match(f.status.textContent,/synthetic failure/);assert.equal(f.save.disabled,false);
    f.save.fire('click');assert.equal(f.calls.length,2);f.pending[1].resolve();await flush();
    f.save.fire('click');assert.equal(f.calls.length,2);assert.equal(f.notices.length,1);
    assert.equal(f.save.disabled,true);
  } finally{f.restore();}
});
test('late completed or rejected save cannot overwrite new or cleared preview',async()=>{
  const f=fixture();
  try{
    f.build(JSON.stringify([row(1)]));f.save.fire('click');
    f.build(JSON.stringify([row(2,'New work')]));f.save.fire('click');
    assert.equal(f.calls.length,1);const newStatus=f.status.textContent;f.pending[0].resolve();await flush();
    assert.equal(f.notices.length,0);assert.equal(f.status.textContent,newStatus);assert.equal(f.save.disabled,false);
    f.save.fire('click');assert.match(f.calls[1],/New work/);
    f.build('');const clearedStatus=f.status.textContent;
    f.pending[1].reject(Error('late synthetic failure'));await flush();
    assert.equal(f.status.textContent,clearedStatus);assert.equal(f.save.disabled,true);assert.equal(f.notices.length,0);
  }finally{f.restore();}
});
test('work log edits invalidate preview and report skipped IDs',()=>{
  const f=fixture();
  try{
    f.build(JSON.stringify([row(3),row(-1)]));
    assert.match(f.status.textContent,/1 PR\(s\) with invalid IDs skipped/);
    f.paste.value='new text';f.paste.fire('input');f.save.fire('click');
    assert.equal(f.calls.length,0);assert.equal(f.save.disabled,true);assert.match(f.status.textContent,/Build again/);
  }finally{f.restore();}
});
