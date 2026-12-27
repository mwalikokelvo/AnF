import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCorrection, extractList, planIntent, planReceipt, runPlan,
} from '../src/workspace/live-loop.js';

test('draft + subject chain plans one draft step, nothing sent', () => {
  const p = planIntent('Draft an email to Andrew and make the subject Skydive');
  assert.equal(p.steps.length, 1);
  assert.equal(p.steps[0].kind, 'draft-message');
  assert.match(p.steps[0].detail, /To Andrew/);
  assert.match(p.steps[0].detail, /Subject: Skydive/);
  assert.equal(p.steps[0].needsApproval, false);
});

test('send and delete always need approval and pause unapproved', async () => {
  const p = planIntent('Send it to Andrew and delete this', {currentTitle: 'Old draft'});
  assert.ok(p.steps.every((s) => s.needsApproval));
  await runPlan(p, {});
  assert.ok(p.steps.every((s) => s.status === 'paused'));
});

test('even approved, send/delete have no executor in this core', async () => {
  const p = planIntent('Delete this', {currentTitle: 'Old draft'});
  await runPlan(p, {}, new Set([0]));
  assert.equal(p.steps[0].status, 'paused');
});

test('"move this to tomorrow" resolves only with named context', () => {
  const withCtx = planIntent('Move this to tomorrow', {currentTitle: 'Crit review'});
  assert.equal(withCtx.steps[0].kind, 'move-task');
  assert.match(withCtx.steps[0].detail, /Crit review/);
  const noCtx = planIntent('Move this to tomorrow');
  assert.equal(noCtx.steps[0].kind, 'clarify');
  assert.match(noCtx.steps[0].detail, /will not guess/);
});

test('correction sets subject on pending draft; stop cancels pending only', async () => {
  const p = planIntent('Draft an email to Andrew and note buy stamps');
  assert.match(applyCorrection(p, 'make the subject Hello'), /Subject set/);
  assert.match(p.steps[0].detail, /Subject: Hello/);
  await runPlan(p, {draftMessage: () => {}, captureNote: () => {}});
  assert.ok(p.steps.every((s) => s.status === 'done'));
  assert.match(applyCorrection(p, 'stop'), /0 pending/);
});

test('interrupt between steps cancels the rest', async () => {
  const p = planIntent('Note one and note two and note three');
  let calls = 0;
  await runPlan(p, {captureNote: () => { calls++; }}, new Set(), () => calls >= 1);
  assert.equal(p.steps[0].status, 'done');
  assert.ok(p.steps.slice(1).every((s) => s.status === 'cancelled'));
});

test('extract list uses supplied text only, capped and cleaned', () => {
  assert.deepEqual(extractList('- flour\n* sugar\n\nx\n2 eggs'),
    ['flour', 'sugar', '2 eggs']);
  const p = planIntent('Make it a list with all the ingredients');
  assert.equal(p.steps[0].kind, 'clarify');
});

test('unknown intent clarifies instead of inventing an action', () => {
  const p = planIntent('Play the game yourself, faster');
  assert.equal(p.steps[0].kind, 'clarify');
});

test('receipt states what did not happen', () => {
  const r = planReceipt(planIntent('Delete this', {currentTitle: 'X'}));
  assert.match(r, /sent nothing and deleted nothing/);
  assert.match(r, /needs your approval/);
});

test('empty intent plans a clarify, runs nothing', async () => {
  const p = planIntent('   ');
  assert.equal(p.steps[0].kind, 'clarify');
  await runPlan(p, {captureNote: () => { throw new Error('must not run'); }});
  assert.equal(p.steps[0].status, 'skipped');
});

test('conjunction inside captured content is preserved', () => {
  const p = planIntent('Note buy bread and milk');
  assert.equal(p.steps.length, 1);
  assert.match(p.steps[0].detail, /buy bread and milk/);
});

test('draft body is preserved in the step', () => {
  const p = planIntent('Draft an email to Andrew saying the meeting is cancelled');
  assert.match(p.steps[0].detail, /Draft: the meeting is cancelled/);
});

test('context resolves per clause, explicit target wins', () => {
  const p = planIntent('Note it is raining and move Dentist to tomorrow',
    {currentTitle: 'Budget review'});
  const move = p.steps.find((s) => s.kind === 'move-task')!;
  assert.match(move.detail, /Dentist/);
  assert.doesNotMatch(move.detail, /Budget review/);
});

test('concurrent runs cannot duplicate a step', async () => {
  const p = planIntent('Note one and note two');
  let calls = 0;
  const slow = async () => { calls++; await new Promise((r) => setTimeout(r, 20)); };
  await Promise.all([
    runPlan(p, {captureNote: slow}), runPlan(p, {captureNote: slow}),
  ]);
  assert.equal(calls, 2);
});

test('list without source text clarifies, never saves instruction', async () => {
  const p = planIntent('Make it a list with all the ingredients');
  assert.equal(p.steps[0].kind, 'clarify');
  await runPlan(p, {extractList: () => { throw new Error('must not run'); }});
  assert.equal(p.steps[0].status, 'skipped');
});

test('rejecting handler fails the step, never sticks running, retry works', async () => {
  const p = planIntent('Note buy stamps');
  await runPlan(p, {captureNote: () => { throw new Error('Busy — nothing was saved.'); }});
  assert.equal(p.steps[0].status, 'failed');
  assert.match(p.steps[0].error!, /nothing was saved/);
  assert.match(planReceipt(p), /\[failed\].*failed: Busy/);
  let saved = '';
  await runPlan(p, {captureNote: (t) => { saved = t; }});
  assert.equal(p.steps[0].status, 'done');
  assert.equal(p.steps[0].error, undefined);
  assert.match(saved, /buy stamps/);
});

test('handler reporting false is failed, not done', async () => {
  const p = planIntent('Note buy stamps');
  await runPlan(p, {captureNote: () => false});
  assert.equal(p.steps[0].status, 'failed');
});

test('recorded proposal is separate from executed action', async () => {
  const p = planIntent('Move this to tomorrow', {currentTitle: 'Crit review'});
  await runPlan(p, {moveTask: () => 'recorded' as const});
  assert.equal(p.steps[0].status, 'recorded');
  assert.match(planReceipt(p), /\[recorded\].*proposal recorded — not executed/);
});
