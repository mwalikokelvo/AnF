import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StepLedger, approveCall, assessCompletion, canonical, checkAuthority,
  claimVerdict, looksLikeSecret, planLanes, preflight, spendApproval,
  type Observation, type ProposedCall,
} from '../../shared/domain/open-agent-guard.js';
import { assessFit, hubModel, planDownload } from '../../shared/domain/model-hub.js';

const obs = (version = 1): Observation => ({
  id: 'screen', version, stateHash: `state-${version}`, capturedAtMs: 1_000,
});
const call = (over: Partial<ProposedCall> = {}): ProposedCall => ({
  tool: 'click', args: { target: 'Save button' },
  observationId: 'screen', observationVersion: 1, observationStateHash: 'state-1',
  ...over,
});

test('authority: references pass, secret values anywhere refuse', () => {
  assert.equal(checkAuthority({ task: 'summarize' }, [{ ref: 'freellmapi-key', purpose: 'cloud tier' }]).ok, true);
  assert.equal(checkAuthority({ note: 'key is ' + 'sk-' + 'x'.repeat(24) }, []).ok, false);
  assert.equal(checkAuthority({ nested: { h: 'Bearer ' + 'y'.repeat(24) } }, []).ok, false);
  assert.equal(checkAuthority({}, [{ ref: 'x', purpose: '' }]).ok, false);
  assert.equal(looksLikeSecret('password=' + 'z'.repeat(12)), true);
  assert.equal(looksLikeSecret('the password field is empty'), false);
});

test('observation-bound: changed or stale screen refuses the action', () => {
  assert.equal(preflight(call(), obs(1), 2_000).ok, true);
  assert.equal(preflight(call(), obs(2), 2_000).ok, false);
  assert.equal(preflight(call(), obs(1), 1_000 + 31_000).ok, false);
  assert.equal(preflight(call({ observationId: 'other' }), obs(1), 2_000).ok, false);
});

test('exact-call approval: tamper, expiry, reuse and screen change refuse', () => {
  const a = approveCall(call(), 1_000);
  assert.equal(spendApproval(a, call({ args: { target: 'Delete button' } }), 2_000).ok, false);
  assert.equal(spendApproval(a, call(), 1_000 + 121_000).ok, false);
  assert.equal(spendApproval(a, call({ observationVersion: 2, observationStateHash: 'state-2' }), 2_000).ok, false);
  const spent = spendApproval(a, call(), 2_000);
  assert.equal(spent.ok, true);
  if (spent.ok) assert.equal(spendApproval(spent.approval, call(), 3_000).ok, false);
  // Key order in args must not matter; values must.
  assert.equal(canonical({ b: 1, a: { d: 2, c: 3 } }), canonical({ a: { c: 3, d: 2 }, b: 1 }));
});

test('ledger: uncertain step reconciles, never replays; duplicates refuse', () => {
  const ledger = new StepLedger();
  const logged = ledger.log(call(), 1_000);
  assert.equal(logged.ok, true);
  if (!logged.ok) return;
  assert.equal(ledger.log(call(), 1_100).ok, false); // identical in-flight
  ledger.dispatch(logged.step.id);
  ledger.markUncertain(logged.step.id, 'drop');
  assert.equal(ledger.log(call(), 1_200).ok, false); // still unresolved
  assert.equal(ledger.reconcile(logged.step.id, true, '').ok, false); // basis required
  assert.equal(ledger.reconcile(logged.step.id, true, 'fresh observation shows saved').ok, true);
  assert.equal(ledger.unresolved().length, 0);
  // A reconciled-not-done step may be proposed again as a new step.
  const l2 = new StepLedger();
  const s2 = l2.log(call(), 1_000);
  if (s2.ok) {
    l2.dispatch(s2.step.id); l2.markUncertain(s2.step.id);
    l2.reconcile(s2.step.id, false, 'fresh observation: not saved');
    assert.equal(l2.log(call(), 2_000).ok, true);
  }
});

test('evidence-gated completion: claim is not evidence, unresolved blocks', () => {
  const reqs = [{ id: 'clicked', label: 'Save clicked', eligibleKinds: ['observation'] }];
  const ledger = new StepLedger();
  assert.equal(assessCompletion(reqs, [], ledger).ok, false);
  assert.equal(assessCompletion(reqs,
    [{ id: 'e1', requirementId: 'clicked', kind: 'claim', ref: 'model said done' }], ledger).ok, false);
  const logged = ledger.log(call(), 1_000);
  if (logged.ok) { ledger.dispatch(logged.step.id); ledger.markUncertain(logged.step.id); }
  assert.equal(assessCompletion(reqs,
    [{ id: 'e2', requirementId: 'clicked', kind: 'observation', ref: 'screen v2' }], ledger).ok, false);
  if (logged.ok) ledger.reconcile(logged.step.id, true, 'screen v2 shows saved');
  assert.equal(assessCompletion(reqs,
    [{ id: 'e2', requirementId: 'clicked', kind: 'observation', ref: 'screen v2' }], ledger).ok, true);
  assert.equal(assessCompletion([], [], new StepLedger()).ok, false);
});

test('claim provenance: beats-X without comparator in table is unverified', () => {
  const v = claimVerdict({
    model: 'Cascade-3', benchmark: 'Terminal Bench 2.1', score: 85.3,
    measuredBy: 'vendor', harness: 'mini-swe-agent 2.4.6',
    comparator: 'Claude Opus 5', comparatorScore: 84.6, comparatorInSourceTable: false,
  });
  assert.equal(v.label, 'unverified');
  assert.match(v.plain, /not in the source table/);
  assert.equal(claimVerdict({
    model: 'Cascade-3', benchmark: 'Terminal Bench 2.1', score: 85.3, measuredBy: 'vendor',
  }).label, 'vendor-reported');
  assert.equal(claimVerdict({
    model: 'X', benchmark: 'B', score: 1, measuredBy: 'independent',
  }).label, 'independently-measured');
});

test('parallel lanes: isolated names, cap of 8, secret task refuses', () => {
  const ok = planLanes([{ task: 'a' }, { task: 'b', credentialRefs: ['freellmapi-key'] }]);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.notEqual(ok.lanes[0].sandbox, ok.lanes[1].sandbox);
    assert.notEqual(ok.lanes[0].target, ok.lanes[1].target);
  }
  assert.equal(planLanes(Array.from({ length: 9 }, (_, i) => ({ task: `t${i}` }))).ok, false);
  assert.equal(planLanes([{ task: 'use ' + 'sk-' + 'x'.repeat(24) }]).ok, false);
  assert.equal(planLanes([]).ok, false);
});

test('Cascade-3 catalog: honest fit — blocked on 8 GB, BF16 needs a big machine', () => {
  const model = hubModel('nemotron-cascade-3-30b-a3b');
  assert.ok(model);
  assert.equal(model!.license, 'OpenMDW-1.1');
  const laptop = { ramGb: 8.3, integratedGpu: true };
  assert.equal(assessFit(model!, 'NVFP4-community', laptop).status, 'blocked');
  assert.equal(assessFit(model!, 'BF16-official', laptop).status, 'blocked');
  assert.equal(assessFit(model!, 'NVFP4-community', { ramGb: 10.1, integratedGpu: true }).status, 'blocked'); // phone
  assert.equal(planDownload(model!, 'NVFP4-community', laptop, { userConfirmed: true }).ok, false);
  assert.equal(assessFit(model!, 'NVFP4-community', { ramGb: 32 }).status, 'fits');
  assert.equal(assessFit(model!, 'BF16-official', { ramGb: 64 }).status, 'blocked');
  assert.match(model!.note, /not an agent/);
  assert.match(model!.note, /unverified/);
});

test('hostile review: approval registry, future screen, confirmed replay, claim evidence', async () => {
  const { ApprovalBook } = await import('../../shared/domain/open-agent-guard.js');
  const book = new ApprovalBook();
  const a = book.issue(call(), 1_000);
  assert.equal(book.spend(a, call(), 2_000, obs(1)).ok, true);
  // Presenting the original object again must refuse: single-use is real.
  assert.equal(book.spend(a, call(), 3_000, obs(1)).ok, false);
  // Screen moved after approval: spend against current observation refuses.
  const a2 = book.issue(call(), 1_000);
  assert.equal(book.spend(a2, call(), 2_000, obs(2)).ok, false);
  // Future-dated observation never goes stale; refuse it.
  assert.equal(preflight(call(), { ...obs(1), capturedAtMs: 999_000 }, 2_000).ok, false);
  // NaN must not hash-collide with null.
  assert.notEqual(canonical({ x: Number.NaN }), canonical({ x: null }));
  // A confirmed step cannot be replayed from the same observation.
  const ledger = new StepLedger();
  const s = ledger.log(call(), 1_000);
  assert.equal(s.ok, true);
  if (s.ok) { ledger.dispatch(s.step.id); ledger.confirm(s.step.id); }
  assert.equal(ledger.log(call(), 2_000).ok, false);
  // A logged-but-never-dispatched step blocks completion.
  const l2 = new StepLedger();
  l2.log(call(), 1_000);
  assert.equal(assessCompletion(
    [{ id: 'r', label: 'R', eligibleKinds: ['observation'] }],
    [{ id: 'e', requirementId: 'r', kind: 'observation', ref: 'screen v1' }], l2).ok, false);
  // "claim" evidence never counts, even if a requirement lists it.
  assert.equal(assessCompletion(
    [{ id: 'r', label: 'R', eligibleKinds: ['claim'] }],
    [{ id: 'e', requirementId: 'r', kind: 'claim', ref: 'model said done' }],
    new StepLedger()).ok, false);
  // False "beats" arithmetic is unverified on its own numbers.
  assert.equal(claimVerdict({
    model: 'M', benchmark: 'B', score: 80, measuredBy: 'vendor',
    comparator: 'X', comparatorScore: 85, comparatorInSourceTable: true,
  }).label, 'unverified');
  // Secret in a credential purpose refuses.
  assert.equal(checkAuthority({}, [{ ref: 'k', purpose: 'use ' + 'sk-' + 'x'.repeat(24) }]).ok, false);
  // Smallest community quant still blocked on laptop and phone.
  const model = hubModel('nemotron-cascade-3-30b-a3b')!;
  assert.equal(assessFit(model, 'Q2_K-community', { ramGb: 8.3, integratedGpu: true }).status, 'blocked');
  assert.equal(assessFit(model, 'Q2_K-community', { ramGb: 10.1, integratedGpu: true }).status, 'blocked');
});
