import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as nodeModule from 'node:module';
// Only exercise the passive UI with fictional text and inert fixture results.
// No real roster, storage, save/export click, agent, or account.
const source = readFileSync(new URL('../src/workspace/fleet-health-panel.ts', import.meta.url),'utf8');
const body=source.slice(source.indexOf('export function createFleetHealthPanel(')).replace('export function','function');
const strip=(nodeModule as unknown as {stripTypeScriptTypes?:(s:string)=>string}).stripTypeScriptTypes;
const js=strip?strip(body):(await import('esbuild')).transformSync(body,{loader:'ts'}).code;
class Elem {
  children:Elem[]=[]; value=''; text=''; disabled=false;
  listeners=new Map<string,(()=>void)[]>();
  constructor(public tag:string,public attrs:Record<string,any>,children:any[]){
    this.disabled=!!attrs.disabled;this.text=attrs.text??'';
    this.children=children.filter(c=>c instanceof Elem);
  }
  addEventListener(k:string,fn:()=>void){this.listeners.set(k,[...(this.listeners.get(k)??[]),fn]);}
  emit(k:string){for(const fn of this.listeners.get(k)??[])fn();}
  click(){if(!this.disabled)this.emit('click');}
  replaceChildren(...children:Elem[]){this.children=children;}
  get textContent():string{return this.text+this.children.map(c=>c.textContent).join('');}
  find(p:(e:Elem)=>boolean):Elem|undefined{return p(this)?this:this.children.map(c=>c.find(p)).find(Boolean);}
}
const h=(tag:string,attrs:Record<string,any>,...children:any[])=>new Elem(tag,attrs,children);
const parseFleetRoster=(text:string)=>{if(!text.trim())throw Error('Empty fictional snapshot');return text;};
const checkFleetHealth=()=>({summary:'Fictional snapshot checked',bots:[]});
const fail=()=>{throw Error('Forbidden fixture side effect');};
const make=new Function('h','parseFleetRoster','checkFleetHealth','syntheticFleetRoster','fleetReceiptToMarkdown',js+';return createFleetHealthPanel;')(h,parseFleetRoster,checkFleetHealth,fail,fail);
function fixture(){
  const panel=make(fail,fail) as Elem;
  const find=(p:(e:Elem)=>boolean)=>{const el=panel.find(p);assert.ok(el);return el;};
  const input=find(e=>e.tag==='textarea'), output=find(e=>e.attrs.role==='status');
  const check=find(e=>e.text==='Check fleet health');
  const exp=find(e=>e.text==='Export receipt (.md)');
  const save=find(e=>e.text==="Save receipt to today's log");
  return {panel,input,output,check,exp,save};
}
test('edited snapshot invalidates visible receipt and disables passive controls until rechecked',()=>{
  const {input,output,check,exp,save}=fixture();
  input.value='fictional first'; check.click();
  assert.match(output.textContent,/Fictional snapshot checked/);
  assert.equal(exp.disabled,false);assert.equal(save.disabled,false);
  input.value='fictional second';input.emit('input');
  assert.doesNotMatch(output.textContent,/Fictional snapshot checked/);
  assert.match(output.textContent,/check again/);
  assert.equal(exp.disabled,true);assert.equal(save.disabled,true);
  check.click();assert.equal(exp.disabled,false);assert.equal(save.disabled,false);
});
test('empty or invalid snapshot is not eligible for save or export',()=>{
  const {input,output,check,exp,save}=fixture();
  assert.equal(exp.disabled,true);assert.equal(save.disabled,true);
  input.value='fictional first';check.click();input.value='';check.click();
  assert.match(output.textContent,/Empty fictional snapshot/);
  assert.equal(exp.disabled,true);assert.equal(save.disabled,true);
});
test('manual snapshot description explicitly disclaims missing evidence',()=>{
  const {panel}=fixture();
  assert.match(panel.textContent,/Snapshot labels are not verified/);
  assert.match(panel.textContent,/missing numeric or yes\/no fields may display as 0 or no/);
  assert.match(panel.textContent,/Unknown entries cannot establish current health/);
});
