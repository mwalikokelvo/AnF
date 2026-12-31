import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as nodeModule from 'node:module';

// Exercise only the two passive preview sections with inert inputs, adapters
// and events. No VPN section, real URL, clipboard, navigator, or user data.
const source = readFileSync(new URL('../src/workspace/everyday-tools-panel.ts', import.meta.url), 'utf8');
const sections = source.slice(source.indexOf('function cleanLinkSection()'), source.indexOf('function vpnSection()'));
const strip = (nodeModule as unknown as {stripTypeScriptTypes?: (s:string)=>string}).stripTypeScriptTypes;
const js = strip ? strip(sections) : (await import('esbuild')).transformSync(sections, {loader:'ts'}).code;
class Elem {
  children: Elem[] = []; value = ''; text = ''; disabled = false; checked = false;
  listeners = new Map<string, (()=>void)[]>();
  constructor(public tag:string, public attrs:Record<string,any>, children:any[]) {
    this.disabled=!!attrs.disabled; this.text=attrs.text??'';
    for(const [key,val] of Object.entries(attrs)) if(key.startsWith('on')&&typeof val==='function') this.addEventListener(key.slice(2),val as ()=>void);
    this.children=children.filter(c=>c instanceof Elem);
  }
  set textContent(v:string){this.text=v;} get textContent(){return this.text;}
  addEventListener(k:string,fn:()=>void){this.listeners.set(k,[...(this.listeners.get(k)??[]),fn]);}
  emit(k:string){for(const fn of this.listeners.get(k)??[])fn();}
  click(){if(!this.disabled)this.emit('click');}
  find(predicate:(e:Elem)=>boolean):Elem|undefined{return predicate(this)?this:this.children.map(c=>c.find(predicate)).find(Boolean);}
}
const h=(tag:string,attrs:Record<string,any>,...children:any[])=>new Elem(tag,attrs,children);
const cleanLink=(input:string)=>input.trim()?{ok:true,cleaned:'fictional preview',removed:[],kept:[],assumedScheme:false}:{ok:false,error:'empty'};
const cleanDictation=()=>({cleaned:'fictional words',counts:{fillers:1,like:0,youKnow:0,repeats:0},total:1});
let copyCalls=0;
const copyText=()=>{copyCalls++;};
const create = new Function('h','cleanLink','cleanDictation','copyText',js+';return {cleanLinkSection,dictationSection};')(h,cleanLink,cleanDictation,copyText);
function byLabel(root:Elem,label:string){const e=root.find(x=>x.attrs['aria-label']===label);assert.ok(e);return e;}
function button(root:Elem,label:string){const e=root.find(x=>x.tag==='button'&&x.text===label);assert.ok(e);return e;}
test('link edit invalidates previous fixture preview and disables copy',()=>{
  const panel=create.cleanLinkSection() as Elem;
  const input=byLabel(panel,'Link to clean'), output=byLabel(panel,'Cleaned link');
  const clean=button(panel,'Clean link'), copy=button(panel,'Copy cleaned link');
  input.value='fictional first'; clean.click();
  assert.equal(output.value,'fictional preview'); assert.equal(copy.disabled,false);
  input.value='fictional newer'; input.emit('input');
  assert.equal(output.value,''); assert.equal(copy.disabled,true);
  copy.click(); assert.equal(copyCalls,0);
  input.value=''; clean.click(); assert.equal(output.value,''); assert.equal(copy.disabled,true);
});
test('dictation input edit and changed rules revoke stale preview and undo',()=>{
  const panel=create.dictationSection() as Elem;
  const input=byLabel(panel,'Dictated text to clean'), output=byLabel(panel,'Cleaned text');
  const clean=button(panel,'Clean dictation'), copy=button(panel,'Copy cleaned text'), undo=button(panel,'Undo cleanup');
  input.value='fictional first'; clean.click();
  assert.equal(output.value,'fictional words'); assert.equal(undo.disabled,false);
  input.value='fictional newer'; input.emit('input');
  assert.equal(output.value,''); assert.equal(copy.disabled,true); assert.equal(undo.disabled,true);
  undo.click(); assert.equal(input.value,'fictional newer'); copy.click(); assert.equal(copyCalls,0);
  clean.click(); const box=byLabel(panel,'Remove um and uh'); box.checked=false; box.emit('change');
  assert.equal(output.value,''); assert.equal(copy.disabled,true); assert.equal(undo.disabled,true);
  clean.click(); input.value=''; clean.click();
  assert.equal(output.value,''); assert.equal(copy.disabled,true); assert.equal(undo.disabled,true);
});
test('undo discards only the preview, even if the input is replaced before an input event',()=>{
  const panel=create.dictationSection() as Elem;
  const input=byLabel(panel,'Dictated text to clean'), output=byLabel(panel,'Cleaned text');
  const clean=button(panel,'Clean dictation'), undo=button(panel,'Undo cleanup');
  input.value='fictional first';clean.click();input.value='new fictional words';undo.click();
  assert.equal(input.value,'new fictional words');assert.equal(output.value,'');
});
