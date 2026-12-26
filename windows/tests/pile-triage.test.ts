import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPileTriagePanel } from '../src/workspace/pile-triage-panel.js';
import {
  AiSummaryQuota, SYNTHETIC_PILE_ITEMS, confirmAction, movePile,
  proposeAction, redactPileSecrets, sortItem, sortPiles, type PileItem,
} from '../src/workspace/pile-triage.js';

const now = new Date('2026-12-23T15:00:00Z');
const item = (p: Partial<PileItem>): PileItem =>
  ({ id: 'x', kind: 'message', title: 'Hello', source: 'Synthetic local demo', ...p });

describe('three-pile triage', () => {
  test('sorts into Needs you / Worth a look / Low with one-line summary and why', () => {
    const needs = sortItem(item({ title: 'Can you approve this?', mentionsYou: true, asksReply: true, unread: true }), now);
    assert.equal(needs.pile, 'needs-you');
    assert.match(needs.why, /mentions you and asks for a reply/);
    assert.ok(!needs.summary.includes('\n'));

    const worth = sortItem(item({ kind: 'task', title: 'Renew the card', dueAt: '2026-12-27T15:00:00Z' }), now);
    assert.equal(worth.pile, 'worth-a-look');
    assert.match(worth.why, /due this week/);

    const low = sortItem(item({ kind: 'notification', title: 'Weekly digest', body: 'FYI, no reply needed.', unread: true }), now);
    assert.equal(low.pile, 'low');
    assert.match(low.why, /FYI/);

    const piles = sortPiles(SYNTHETIC_PILE_ITEMS, now);
    assert.ok(piles['needs-you'].length >= 1 && piles.low.length >= 1);
    assert.equal(Object.values(piles).flat().length, SYNTHETIC_PILE_ITEMS.length);
    for (const s of Object.values(piles).flat()) {
      assert.ok(s.summary.length > 0 && !s.summary.includes('\n'));
      assert.match(s.why, /^Here because /);
    }
  });

  test('overdue and due-within-a-day need you; quiet items stay low', () => {
    assert.equal(sortItem(item({ kind: 'task', title: 'Pay the bill', dueAt: '2026-12-22T15:00:00Z' }), now).pile, 'needs-you');
    assert.equal(sortItem(item({ kind: 'task', title: 'Pack a bag', dueAt: '2026-12-24T10:00:00Z' }), now).pile, 'needs-you');
    assert.equal(sortItem(item({ kind: 'notification', title: 'Backup finished' }), now).pile, 'low');
  });

  test('sorting and moving never mutate, delete, or archive the source', () => {
    const src = item({ title: 'Can you decide today?', mentionsYou: true, asksReply: true });
    const frozen = { ...src };
    const sorted = sortItem(src, now);
    const moved = movePile(sorted, 'low');
    assert.deepEqual(src, frozen);
    assert.equal(moved.item, src);
    assert.match(moved.why, /you moved it/);
    assert.match(moved.why, /Source unchanged/);
  });

  test('draft is a proposal until confirmed; confirm cannot run twice', () => {
    const proposal = proposeAction(sortItem(item({ title: 'Can you approve this?' }), now));
    assert.equal(proposal.status, 'proposed');
    assert.equal(proposal.sourcePreserved, true);
    assert.throws(() => confirmAction(proposal, false), /Not confirmed/);
    const confirmed = confirmAction(proposal, true);
    assert.equal(confirmed.status, 'confirmed');
    assert.throws(() => confirmAction(confirmed, true), /Already confirmed/);
  });

  test('AI quota exhaustion is a visible pause; local sorting still works', () => {
    const q = new AiSummaryQuota(2);
    assert.equal(q.state, 'ready');
    assert.equal(q.spend().ok, true);
    assert.equal(q.spend().ok, true);
    const paused = q.spend();
    assert.equal(paused.ok, false);
    assert.equal(paused.state, 'paused');
    assert.match(q.banner(), /paused/);
    assert.match(q.banner(), /Local piles and summaries keep working/);
    // Local piles do not depend on the quota at all.
    assert.equal(sortItem(item({ title: 'Hello' }), now).pile, 'low');
    q.reset();
    assert.equal(q.state, 'ready');
    assert.throws(() => new AiSummaryQuota(-1), /whole number/);
  });

  test('credential-looking text is redacted from summaries and drafts', () => {
    const s = sortItem(item({ title: 'key is sk-abcdefghijklmnop ok' }), now);
    assert.ok(!s.summary.includes('sk-abcdefghijklmnop'));
    assert.match(s.summary, /\[redacted\]/);
    assert.ok(!proposeAction(s).draft.includes('sk-abcdefghijklmnop'));
    // Google-shaped key (synthetic) via the existing secret scanner.
    const g = sortItem(item({ title: `key AIzaSy${'A'.repeat(33)} here` }), now);
    assert.ok(!g.summary.includes('AIzaSy'));
    assert.ok(!proposeAction(g).draft.includes('AIzaSy'));
  });
});

test('known shapes are omitted whole before draft and final confirmation; due facts outrank FYI', () => {
  const shapes=['glpat-'+'A'.repeat(20),'xoxb-'+'B'.repeat(25),'https://dummy:example@host.invalid/a','github_pat_'+'C'.repeat(25),'password: synthetic-password'];
  for(const shape of shapes){
    const s=sortItem(item({title:shape}),now);
    assert.equal(s.summary,'[redacted]');
    assert.doesNotMatch(proposeAction(s).draft,new RegExp(shape.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
    assert.equal(confirmAction({...proposeAction(s),draft:shape},true).draft,'[redacted]');
    assert.equal(redactPileSecrets(shape),'[redacted]');
  }
  assert.equal(sortItem(item({title:'FYI digest',dueAt:'2026-12-22T15:00:00Z'}),now).pile,'needs-you');
  assert.equal(sortItem(item({title:'No reply needed',dueAt:'2026-12-24T10:00:00Z'}),now).pile,'needs-you');
  assert.match(new AiSummaryQuota(1).banner(),/simulated.*No AI provider/);
});

class FakeNode {
  children: FakeNode[]=[]; attrs: Record<string,string>={}; events:Record<string,()=>void>={};
  textContent='';className='';value='';dataset:Record<string,string>={};hidden=false;disabled=false;open=false;isConnected=true;
  constructor(readonly tag:string){}
  setAttribute(k:string,v:string){this.attrs[k]=v;if(k==='value')this.value=v;if(k==='hidden')this.hidden=true;if(k==='disabled')this.disabled=true;}
  addEventListener(k:string,f:()=>void){this.events[k]=f;}
  append(c:FakeNode){this.children.push(c);if(this.tag==='select'&&!this.value)this.value=c.value;}
  replaceChildren(...c:FakeNode[]){this.children=c;}
  all(f:(n:FakeNode)=>boolean):FakeNode[]{return [...(f(this)?[this]:[]),...this.children.flatMap(x=>x.all(f))];}
  find(f:(n:FakeNode)=>boolean){return this.all(f)[0];}
  contains(n:FakeNode){return this.all(x=>x===n).length>0;}
  closest(){return this.hidden?this:null;}
  getClientRects(){return this.hidden?[]:[{}];}
}
test('panel omits raw values, rejects retained handlers and detached queued confirmation, saves only explicit current draft', async()=>{
  const prev=globalThis.document;
  Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{createElement:(tag:string)=>new FakeNode(tag),createTextNode:(text:string)=>Object.assign(new FakeNode('#text'),{textContent:text})}});
  try {
    const writes:string[]=[],notices:string[]=[];
    const panel=createPileTriagePanel(async md=>{writes.push(md);},n=>notices.push(n)) as unknown as FakeNode;
    panel.open=true;panel.events.toggle();
    const find=(text:string)=>panel.find(n=>n.textContent===text)!;
    const input=panel.find(n=>n.attrs['aria-label']==='Add a local item')!;
    const proposal=panel.find(n=>n.className==='review-output')!;
    const confirm=find('Confirm draft & save to today’s log');
    const status=panel.find(n=>n.attrs.role==='status'&&n.className==='hint')!;
    const shape='glpat-'+'A'.repeat(20);
    input.value=shape;find('Add & sort locally').events.click();
    assert.equal(input.value,'');assert.ok(!panel.all(n=>n.textContent.includes(shape)||(n.attrs['aria-label']||'').includes(shape)).length);
    const row=panel.all(n=>n.className==='pile-card').find(n=>n.find(x=>x.textContent==='[redacted]'))!;
    const old=row.find(n=>n.textContent==='Draft / next step')!;
    old.events.click();assert.equal(writes.length,0);assert.match(proposal.textContent,/\[redacted\]/);
    input.value='new synthetic item';input.events.input();old.events.click();assert.equal(proposal.textContent,'');
    const current=panel.find(n=>n.textContent==='Draft / next step')!;
    current.events.click();confirm.events.click();panel.isConnected=false;
    for(let i=0;i<8;i++)await Promise.resolve();assert.equal(writes.length,0);
    panel.isConnected=true;panel.events.toggle();
    panel.find(n=>n.textContent==='Draft / next step')!.events.click();
    confirm.events.click();confirm.events.click();
    for(let i=0;i<8;i++)await Promise.resolve();
    assert.equal(writes.length,1);assert.ok(!writes[0].includes(shape));assert.equal(notices.length,1);
    assert.match(proposal.textContent,/Saved to today’s log/);
    assert.match(status.textContent,/Confirmed draft saved to today’s log/);
    assert.doesNotMatch(status.textContent,/saving/i);
    panel.open=false;panel.events.toggle();confirm.events.click();assert.equal(writes.length,1);
  }finally{Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:prev});}
});

test('pile selects can shrink below the shared row minimum and receipts wrap', () => {
  const css=readFileSync(new URL('../src/workspace/dashboard.css',import.meta.url),'utf8');
  assert.match(css,/\.pile-panel \.row select\{min-width:0;max-width:100%\}/);
  assert.match(css,/\.review-output\{white-space:pre-wrap;overflow-wrap:anywhere/);
});
