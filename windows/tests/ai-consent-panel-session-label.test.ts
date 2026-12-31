import test from 'node:test';
import assert from 'node:assert/strict';
import {createAiConsentPanel} from '../src/workspace/ai-consent-panel.js';

// Inert actual panel DOM. No providers, persistence, network or spending.
class Element {
  children: Element[] = [];
  attrs = new Map<string,string>();
  listeners = new Map<string, (() => void)[]>();
  text = '';
  value = '';
  hidden = false;
  checked = false;
  constructor(public tag: string) {}
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(v: string) { this.text = v; this.children = []; }
  append(...children: Element[]) { this.children.push(...children); }
  setAttribute(k: string,v: string) { this.attrs.set(k,v); if(k==='hidden') this.hidden=true; }
  addEventListener(k: string,fn: ()=>void) { this.listeners.set(k,[...(this.listeners.get(k)??[]),fn]); }
  click() { for(const fn of this.listeners.get('click')??[]) fn(); }
  find(fn:(e:Element)=>boolean):Element|undefined {
    return fn(this)?this:this.children.map(c=>c.find(fn)).find(Boolean);
  }
}

test('session cap is consistently labelled and never invents spend or durable consent',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:(tag:string)=>new Element(tag),
    createTextNode:(s:string)=>Object.assign(new Element('#text'),{text:s}),
  }});
  try {
    let saves=0;
    const panel=createAiConsentPanel(async()=>{saves++;},()=>{}) as unknown as Element;
    const find=(p:(e:Element)=>boolean)=>{const e=panel.find(p);assert.ok(e);return e;};
    const cap=find(e=>e.tag==='input'&&e.attrs.get('type')==='number');
    const scope=find(e=>e.tag==='select');
    const status=find(e=>e.attrs.get('role')==='status');
    const receipt=find(e=>e.tag==='pre');
    const on=find(e=>e.tag==='button'&&e.textContent.startsWith('Turn on'));
    const off=find(e=>e.tag==='button'&&e.textContent.startsWith('Turn off'));
    assert.match(panel.textContent,/Session-only cap \(cents\) — simulated limit/);
    assert.match(cap.attrs.get('aria-label')??'',/Session-only cap/);
    assert.doesNotMatch(panel.textContent,/monthly cap/i);
    on.click(); assert.match(status.textContent,/Type a session-only cap/);
    cap.value='-1'; on.click(); assert.match(status.textContent,/Session-only cap must be/);
    cap.value='125'; scope.value='before-my-place'; on.click();
    assert.match(status.textContent,/saving a receipt does not persist them/);
    assert.match(receipt.textContent,/Session cap: 125c · spent 0c · reserved 0c · remaining 125c/);
    assert.match(receipt.textContent,/no provider is connected, none was called/);
    off.click(); assert.match(receipt.textContent,/spent 0c · reserved 0c/); assert.equal(saves,0);
  } finally {
    if(descriptor) Object.defineProperty(globalThis,'document',descriptor);
    else Reflect.deleteProperty(globalThis,'document');
  }
});
