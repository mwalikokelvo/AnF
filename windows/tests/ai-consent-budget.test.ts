import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createAiConsentPanel } from '../src/workspace/ai-consent-panel.js';
import {
  budgetReceipt, cancelReservation, eligibleText, grantConsent, healthCheck, initialBudget,
  remainingCents, reserve, resume, revokeConsent, settle,
} from '../src/workspace/ai-consent-budget.js';

const on = (cap = 100) => grantConsent(initialBudget(cap), 'before-my-place', '2026-12-23').state;

describe('AI consent / budget / health', () => {
  test('off by default: reserve refuses with no consent', () => {
    const s = initialBudget();
    assert.equal(s.enabled, false);
    assert.equal(s.consent, null);
    const r = reserve(s, 10);
    assert.equal(r.ok, false);
    assert.match(r.ok ? '' : r.reason, /off/);
  });

  test('whole-document scope needs the full-text warning ack', () => {
    const refused = grantConsent(initialBudget(), 'whole-document', '2026-12-23', false);
    assert.equal(refused.ok, false);
    assert.equal(refused.state.enabled, false);
    const ok = grantConsent(initialBudget(), 'whole-document', '2026-12-23', true);
    assert.equal(ok.ok, true);
    assert.equal(ok.state.consent?.scope, 'whole-document');
  });

  test('reserve is up front, warns at 80%, and pauses instead of overspending', () => {
    const r1 = reserve(on(100), 80);
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    assert.match(r1.warning ?? '', /80%/);
    assert.equal(remainingCents(r1.state), 20);
    const r2 = reserve(r1.state, 40);
    assert.equal(r2.ok, false);
    assert.equal(r2.state.paused, 'cap-reached');
    assert.equal(r2.state.spentCents, 0, 'nothing overspent');
    const back = resume(r2.state);
    assert.equal(back.ok, true);
    assert.equal(back.state.monthlyCapCents, 100, 'resume never raises the cap');
  });

  test('settle over 3x the estimate pauses for a human decision', () => {
    const r = reserve(on(1000), 40);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const s = settle(r.state, r.reservation, 150);
    assert.equal(s.pausedForDecision, true);
    assert.equal(s.state.paused, 'overrun-needs-decision');
    assert.equal(s.state.spentCents, 150, 'charge recorded honestly');
    assert.equal(reserve(s.state, 10).ok, false, 'no new work while paused');
    assert.equal(resume(s.state).ok, true);
  });

  test('revoke turns off and resume cannot resurrect it', () => {
    const off = revokeConsent(on());
    assert.equal(off.enabled, false);
    assert.equal(off.consent, null);
    assert.equal(resume(off).ok, false);
    const r = reserve(on(1000), 40);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(revokeConsent(r.state).reservedCents, 0, 'revoke releases reservations');
    assert.equal(reserve(off, 1).ok, false);
  });

  test('spoiler/place boundary: after-place text is structurally excluded', () => {
    const text = 'before the place. AFTER THE PLACE SPOILER.';
    assert.equal(eligibleText('before-my-place', text, 17), 'before the place.');
    assert.equal(eligibleText('local-only', text, 17), '');
    assert.equal(eligibleText('whole-document', text, 17), text);
    assert.equal(eligibleText('before-my-place', text, 9999), text);
    assert.equal(eligibleText('before-my-place', text, -5), '');
  });

  test('health: unknown stays unknown, device mismatch fails loud', () => {
    const rows = healthCheck({ requestedDevice: 'gpu', reportedDevice: 'cpu', freeSpaceMb: 100 });
    const by = Object.fromEntries(rows.map((r) => [r.check, r]));
    assert.equal(by['Provider reachable'].status, 'unknown');
    assert.equal(by['Device'].status, 'fail');
    assert.match(by['Device'].detail, /refusing silent fallback/);
    assert.equal(by['Free space'].status, 'fail');
    const ok = healthCheck({ providerReachable: true, keyPresent: true, requestedDevice: 'cpu', reportedDevice: 'cpu' });
    assert.equal(ok.find((r) => r.check === 'Device')?.status, 'pass');
    assert.doesNotMatch(JSON.stringify(ok), /sk-|api[_-]?key/i, 'no key material in health rows');
  });

  test('receipt names scope, cap maths, and the synthetic boundary', () => {
    const r = reserve(on(100), 40);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const receipt = budgetReceipt(r.state, healthCheck({}), '2026-12-23');
    assert.match(receipt, /before my place/);
    assert.match(receipt, /cap: 100c · spent 0c · reserved 40c · remaining 60c/);
    assert.match(receipt, /no provider was called/);
    assert.match(receipt, /Off by default/);
  });
});

 test('exact active handle, valid integer cents and cancel/revoke', () => {
  const a = on(100);
  for (const n of [0, -1, NaN, Infinity, 0.1]) { const bad=reserve(a,n); assert.equal(bad.ok,false); assert.equal(bad.state,a); }
  const r=reserve(a,100); assert.ok(r.ok); if(!r.ok)return;
  assert.equal(r.state.paused,'cap-reached'); assert.equal(resume(r.state).ok,false);
  assert.equal(reserve(r.state,1).state,r.state);
  for(const n of [-1,NaN,Infinity,0.1]) assert.equal(settle(r.state,r.reservation,n).state,r.state);
  assert.equal(settle(r.state,{...r.reservation},50).state,r.state);
  assert.equal(settle(r.state,{id:'forged',estimateCents:-5},30).state,r.state);
  const cancelled=cancelReservation(r.state,r.reservation); assert.equal(cancelled.ok,true); assert.equal(cancelled.state.reservedCents,0);
  assert.equal(cancelReservation(cancelled.state,r.reservation).ok,false); assert.equal(settle(cancelled.state,r.reservation,20).state,cancelled.state);
  const next=reserve(cancelled.state,40); assert.ok(next.ok); if(!next.ok)return;
  assert.equal(settle(next.state,r.reservation,30).state,next.state);
  const paid=settle(next.state,next.reservation,30); assert.equal(paid.state.spentCents,30); assert.equal(settle(paid.state,next.reservation,30).state,paid.state);
  const free=reserve(paid.state,5); assert.ok(free.ok); if(!free.ok)return;
  assert.equal(settle(free.state,free.reservation,0).state.spentCents,30);
  const off=revokeConsent(free.state); assert.equal(settle(off,free.reservation,1).state,off); assert.equal(off.outstanding.length,0);
 });
 test('atomic consent and truthful safe scope and cap',()=>{
   const a=on(100),r=reserve(a,40); assert.ok(r.ok); if(!r.ok)return;
   assert.equal(grantConsent(r.state,'whole-document','synthetic',false,1).state,r.state);
   assert.equal(grantConsent(a,'unknown' as never,'synthetic',true).state,a);
   assert.equal(grantConsent(a,'whole-document','synthetic',true,100001).state,a);
   assert.equal(grantConsent(r.state,'local-only','synthetic',false,100).state,r.state);
   assert.equal(eligibleText('unknown' as never,'SECRET',3),''); assert.equal(eligibleText('before-my-place','SECRET',Infinity),'');
   const over=settle(r.state,r.reservation,150).state; assert.equal(over.spentCents,150); assert.equal(over.paused,'overrun-needs-decision'); assert.equal(resume(over).ok,false);
   const bigger=grantConsent(over,'local-only','synthetic',false,200); assert.equal(bigger.state.paused,'overrun-needs-decision'); assert.equal(resume(bigger.state).ok,true);
   assert.match(budgetReceipt(a,healthCheck({}),'synthetic'),/session-only/); assert.match(budgetReceipt(a,healthCheck({}),'synthetic'),/Only explicitly saving the receipt writes a synthetic summary to your local log/); assert.match(budgetReceipt(a,healthCheck({}),'synthetic'),/no provider was called/);
 });

 test('multiple reachable FIFO reservations retain exact identity, release and charges',()=>{
 const a=reserve(on(100),40); assert.ok(a.ok); if(!a.ok)return;
 const b=reserve(a.state,40); assert.ok(b.ok); if(!b.ok)return;
 assert.deepEqual(b.state.outstanding,[a.reservation,b.reservation]);
 const first=settle(b.state,b.state.outstanding[0]!,30); assert.deepEqual(first.state.outstanding,[b.reservation]); assert.equal(first.state.reservedCents,40);
 const second=cancelReservation(first.state,first.state.outstanding[0]!); assert.equal(second.state.reservedCents,0); assert.equal(second.state.spentCents,30);
 const c=reserve(on(200),40); assert.ok(c.ok); if(!c.ok)return;
 const d=reserve(c.state,40); assert.ok(d.ok); if(!d.ok)return;
 const over=settle(d.state,c.reservation,150); assert.equal(over.state.paused,'overrun-needs-decision');
 const remaining=settle(over.state,d.reservation,1); assert.equal(remaining.state.paused,'overrun-needs-decision'); assert.equal(remaining.state.reservedCents,0);
 });

class DemoNode {
 children:DemoNode[]=[]; attrs:Record<string,string>={}; events:Record<string,()=>void>={}; textContent=''; value=''; checked=false; hidden=false;
 constructor(readonly tag:string){}
 setAttribute(k:string,v:string){this.attrs[k]=v;if(k==='value')this.value=v;if(k==='hidden')this.hidden=true;}
 addEventListener(k:string,v:()=>void){this.events[k]=v;}
 append(n:DemoNode){this.children.push(n);}
 all(f:(n:DemoNode)=>boolean):DemoNode[]{return [...(f(this)?[this]:[]),...this.children.flatMap(n=>n.all(f))];}
}
 test('exact panel preserves denied cap and reports correct scope / FIFO lifecycle',()=>{
 const original=globalThis.document; let writes=0;
 Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{createElement:(tag:string)=>new DemoNode(tag),createTextNode:(text:string)=>Object.assign(new DemoNode('#text'),{textContent:text})}});
 try{
 const panel=createAiConsentPanel(async()=>{writes++;},()=>{}) as unknown as DemoNode;
 const find=(f:(n:DemoNode)=>boolean)=>panel.all(f)[0]!;
 const button=(text:string)=>find(n=>n.tag==='button'&&n.textContent.includes(text));
 const scope=find(n=>n.attrs['aria-label']==='What AI help may see'), cap=find(n=>n.attrs['aria-label']==='Demo session cap in cents'), ack=find(n=>n.attrs.type==='checkbox'), out=find(n=>n.tag==='pre'), status=find(n=>n.attrs.role==='status');
 scope.value='before-my-place'; button('Turn on').events.click(); button('reserve a 40c').events.click(); assert.match(status.textContent,/After-place text excluded/);
 scope.value='whole-document';cap.value='1';button('Turn on').events.click();assert.match(out.textContent,/Demo session cap: 100c · spent 0c · reserved 40c/);
 button('reserve a 40c').events.click(); assert.match(out.textContent,/reserved 80c/); button('Cancel oldest').events.click(); assert.match(out.textContent,/reserved 40c/);
 button('Cancel oldest').events.click(); assert.match(out.textContent,/reserved 0c/);button('Cancel oldest').events.click();assert.match(status.textContent,/No active demo reservation to cancel/);cap.value='100';ack.checked=true;button('Turn on').events.click();button('reserve a 40c').events.click();assert.match(status.textContent,/Whole synthetic document eligible/);assert.doesNotMatch(status.textContent,/excluded/);
 button('Turn off').events.click();assert.match(out.textContent,/reserved 0c/);button('settle at 150c').events.click();assert.match(out.textContent,/spent 0c/);assert.equal(writes,0);
 }finally{Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:original});}
 });
