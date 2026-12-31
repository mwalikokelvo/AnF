import test from 'node:test';
import assert from 'node:assert/strict';
import {createDesignReviewPanel} from '../src/workspace/design-review-panel.js';

class El {
  tag: string;
  children: El[] = [];
  attrs = new Map<string,string>();
  listeners = new Map<string, Array<(e: Event) => void>>();
  style = {cssText:'',background:'',color:''};
  className = '';
  text = '';
  value = '';
  checked = false;
  hidden = false;
  parent: El | null = null;
  constructor(tag: string) {this.tag=tag;}
  get textContent(): string { return this.text+this.children.map(e=>e.textContent).join(''); }
  set textContent(t: string) {this.text=t;this.children=[];}
  setAttribute(k: string,v: string) {this.attrs.set(k,v);if(k==='value')this.value=v;}
  append(...es: El[]) {for(const e of es){e.parent=this;this.children.push(e);}}
  replaceChildren(...es: El[]) {this.children=[];this.append(...es);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}
  addEventListener(k:string,fn:(e:Event)=>void){(this.listeners.get(k)??this.listeners.set(k,[]).get(k)!).push(fn);}
  dispatchEvent(e:Event){for(const f of this.listeners.get(e.type)??[])f(e);return true;}
  click(){this.dispatchEvent(new Event('click'));}
  focus(){}
  all():El[]{return [this,...this.children.flatMap(c=>c.all())];}
  querySelectorAll(q:string){return this.all().filter(e=>q.slice(1)===e.className);}
}
test('actual design panel invalidates stale READY, approvals and save/download', async()=>{
  const saved:string[]=[], notifications:string[]=[];
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
  let downloads=0;
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:(t:string)=>new El(t),
    createTextNode:(t:string)=>Object.assign(new El('#text'),{text:t}), body:new El('body')
  }});
  URL.createObjectURL=()=>{downloads++;return 'blob:synthetic';}; URL.revokeObjectURL=()=>{};
  try {
    const root=createDesignReviewPanel(async s=>{saved.push(s);},s=>notifications.push(s)) as unknown as El;
    const find=(p:(e:El)=>boolean)=>{const e=root.all().find(p);assert.ok(e);return e;};
    const button=(s:string)=>find(e=>e.tag==='button'&&e.textContent===s);
    const byAria=(s:string)=>find(e=>e.attrs.get('aria-label')===s);
    const run=()=>button('Run design gate').click();
    const save=()=>button('Save receipt to today’s log').click();
    const download=()=>button('Download receipt (.md)').click();
    const status=find(e=>e.attrs.get('role')==='status');
    const edit=(e:El,v:string)=>{e.value=v;e.dispatchEvent(new Event('input'));};
    run();assert.match(status.textContent,/^READY/);
    save();await Promise.resolve();await Promise.resolve();await Promise.resolve();assert.equal(saved.length,1);
    edit(byAria('Body text size in pixels'),'18');assert.doesNotMatch(status.textContent,/^READY/);
    save();download();assert.equal(saved.length,1);assert.equal(downloads,0);
    run();assert.match(status.textContent,/^READY/);
    // Programmatic change without an input event is still checked at export.
    byAria('Copy or CSS to scan for vague words and slop tells (optional)').value='Changed fixture';
    save();download();assert.equal(saved.length,1);assert.equal(downloads,0);
    const frames=byAria('Storyboard frames, one per line: title, shot, seconds');
    edit(frames,'Opening | wide | 3');
    const approve=()=>byAria('Approve frame 1: Opening');
    approve().checked=true;approve().dispatchEvent(new Event('change'));run();assert.match(status.textContent,/^READY/);
    for(const invalid of ['unknown','-1','Infinity']) {
      edit(frames,'Opening | wide | '+invalid);run();
      assert.match(status.textContent,/duration/);
      save();download();assert.equal(saved.length,1);assert.equal(downloads,0);
      edit(frames,'Opening | wide | 3');assert.equal(approve().checked,false);
      approve().checked=true;approve().dispatchEvent(new Event('change'));run();assert.match(status.textContent,/^READY/);
    }
    edit(frames,'Opening | close-up | 4');assert.equal(approve().checked,false);
    run();assert.match(status.textContent,/^NOT READY/);
    approve().checked=true;approve().dispatchEvent(new Event('change'));run();assert.match(status.textContent,/^READY/);
    edit(byAria('Annotation note for the next pin'),'Pin fixture');
    button('Pin note at specimen centre').click();save();download();assert.equal(saved.length,1);assert.equal(downloads,0);
    run();assert.match(status.textContent,/^READY/);
    button('Resolve').click();save();assert.equal(saved.length,1);
    edit(frames,Array.from({length:25},(_,i)=>'Frame '+i).join('\n'));run();
    assert.match(status.textContent,/more than 24/);save();download();assert.equal(saved.length,1);assert.equal(downloads,0);
  } finally {
    URL.createObjectURL=create;URL.revokeObjectURL=revoke;
    if(original)Object.defineProperty(globalThis,'document',original);else Reflect.deleteProperty(globalThis,'document');
  }
});
