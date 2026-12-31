import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeStage, costMath, createDriftState, decisionList, exportLedger,
  injectOpinion, loadDriftState, measureDrift, requestDisableGates,
  requestEnableGates, saveDriftState, setPreset, startJob, syntheticProof,
  type DriftStore,
} from '../../shared/domain/drift-gates.js';

const AT = '2026-12-28T07:51:00Z';

function mapStore(): DriftStore & {map: Map<string, string>} {
  const map = new Map<string, string>();
  return {map, getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); }};
}

function emailJob(state = createDriftState(null)) {
  const {job, error} = startJob(state, {
    kind: 'workflow', title: 'Parent email', at: AT,
    intent: 'short friendly email to parents about Friday meeting',
    stages: [
      {title: 'Outline', intent: 'outline short friendly email parents Friday meeting', costUnits: 10},
      {title: 'Draft', intent: 'draft short friendly email parents Friday meeting', costUnits: 20},
      {title: 'Review', intent: 'review email tone parents Friday meeting', costUnits: 10},
      {title: 'Send', intent: 'send email parents Friday meeting', costUnits: 10, danger: true},
      {title: 'Receipt', intent: 'receipt email sent parents meeting', costUnits: 5},
    ],
  });
  assert.equal(error, undefined);
  return {state, job: job!};
}

test('gates ON by default, every-stage preset; only explicit owner-off persists', () => {
  assert.equal(createDriftState(null).enabled, true);
  assert.equal(createDriftState({}).enabled, true);
  assert.equal(createDriftState({enabled: false}).enabled, false);
  assert.equal(createDriftState(null).preset, 'every-stage');
  const store = mapStore();
  store.setItem('anf-drift-gates-v1', '{corrupt');
  assert.equal(loadDriftState(store).enabled, true); // corrupt fails toward ON
});

test('drift meter: on-course low, wrong artifact high, empty actual full drift', () => {
  const on = measureDrift('draft short friendly email parents Friday meeting',
    'draft short friendly email parents Friday meeting written');
  assert.ok(on.score < 0.15, `on-course score ${on.score}`);
  assert.equal(on.band, 'on-course');
  const off = measureDrift('draft short friendly email parents Friday meeting',
    'wrote long formal legal contract property sale clauses');
  assert.ok(off.score >= 0.7, `drifted score ${off.score}`);
  assert.equal(off.band, 'danger');
  assert.ok(off.missing.includes('parents'));
  assert.equal(measureDrift('draft email parents', '').score, 1);
  assert.equal(measureDrift('draft email parents', 'draft email parents', true).band, 'danger');
});

test('every-stage preset: even on-course stage opens an opinion slot', () => {
  const {state, job} = emailJob();
  const r = completeStage(state, job.id, 'outline short friendly email parents Friday meeting points', AT);
  assert.equal(r.ok, true);
  assert.equal(r.waiting, true);
  assert.equal(job.status, 'waiting-opinion');
  assert.equal(decisionList(state).length, 1);
  // A waiting job refuses more actuals until the owner decides.
  assert.equal(completeStage(state, job.id, 'more work', AT).ok, false);
});

test('threshold preset: on-course passes, drifted waits; parallel safe job continues', () => {
  const {state, job} = emailJob();
  setPreset(state, 'threshold', {by: 'owner', at: AT});
  const {job: parallel} = startJob(state, {kind: 'background-agent', title: 'Notes tidy', at: AT,
    intent: 'tidy notes folder names dates',
    stages: [{title: 'List', intent: 'list notes folder names dates', costUnits: 5},
             {title: 'Rename', intent: 'rename notes folder dates names', costUnits: 5}]});
  const s1 = completeStage(state, job.id, 'outline short friendly email parents Friday meeting points', AT);
  assert.equal(s1.waiting, false);
  const s2 = completeStage(state, job.id, 'wrote long formal legal contract property sale clauses signatures', AT);
  assert.equal(s2.waiting, true);
  assert.equal(s2.drift!.band, 'danger');
  // Only the drifted job waits; the safe parallel job advances.
  const par = completeStage(state, parallel!.id, 'list notes folder names dates done', AT);
  assert.equal(par.ok, true);
  assert.equal(par.waiting, false);
  assert.equal(parallel!.cursor, 1);
  assert.equal(job.cursor, 1); // still on stage 2
});

test('danger stage pauses under every preset, even danger-only with zero drift', () => {
  const {state, job} = emailJob();
  setPreset(state, 'danger-only', {by: 'owner', at: AT});
  completeStage(state, job.id, 'outline short friendly email parents Friday meeting', AT);
  completeStage(state, job.id, 'draft short friendly email parents Friday meeting', AT);
  completeStage(state, job.id, 'review email tone parents Friday meeting', AT);
  const send = completeStage(state, job.id, 'send email parents Friday meeting', AT);
  assert.equal(send.waiting, true);
  assert.equal(decisionList(state)[0].danger, true);
});

test('decision list batches every waiting slot into ONE numbered list', () => {
  const state = createDriftState(null); // every-stage
  const a = emailJob(state).job;
  const {job: b} = startJob(state, {kind: 'manual', title: 'Poster', at: AT,
    intent: 'bright poster school concert Saturday',
    stages: [{title: 'Sketch', intent: 'sketch bright poster concert Saturday', costUnits: 5}]});
  completeStage(state, a.id, 'outline short friendly email parents Friday meeting', AT);
  completeStage(state, b!.id, 'sketch bright poster concert Saturday', AT);
  const list = decisionList(state);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((d) => d.n), [1, 2]);
  assert.deepEqual(list[0].options, ['accept', 'redo-stage', 'update-intent']);
});

test('opinion injection changes course: redo, accept, update-intent — all receipted', () => {
  const {state, job} = emailJob();
  setPreset(state, 'threshold', {by: 'owner', at: AT});
  completeStage(state, job.id, 'outline short friendly email parents Friday meeting', AT);
  completeStage(state, job.id, 'legal contract property sale clauses', AT);
  const redo = injectOpinion(state, {jobId: job.id, action: 'redo-stage', by: 'owner', at: AT,
    note: 'back to the parent email'});
  assert.equal(redo.ok, true);
  assert.equal(job.status, 'running');
  assert.equal(job.stages[1].actual, '');
  const fixed = completeStage(state, job.id, 'draft short friendly email parents Friday meeting written', AT);
  assert.equal(fixed.waiting, false);
  // update-intent: owner moves the target, drift re-measured, advance
  completeStage(state, job.id, 'review budget spreadsheet numbers totals', AT);
  assert.equal(job.status, 'waiting-opinion');
  const upd = injectOpinion(state, {jobId: job.id, action: 'update-intent', by: 'owner', at: AT,
    newIntent: 'review budget spreadsheet numbers totals'});
  assert.equal(upd.ok, true);
  assert.equal(job.stages[2].intent, 'review budget spreadsheet numbers totals');
  assert.equal(job.cursor, 3);
  // accept on the danger send stage
  completeStage(state, job.id, 'send email parents Friday meeting', AT);
  const acc = injectOpinion(state, {jobId: job.id, action: 'accept', by: 'owner', at: AT});
  assert.equal(acc.ok, true);
  assert.equal(job.cursor, 4);
  const events = state.ledger.map((r) => r.event);
  for (const e of ['opinion-redo', 'opinion-update-intent', 'opinion-accept']) {
    assert.ok(events.includes(e), `ledger has ${e}`);
  }
  assert.match(exportLedger(state), /drift-gates-ledger/);
});

test('agent cannot inject opinion, loosen preset, or disable gates; refusals ledgered', () => {
  const {state, job} = emailJob();
  completeStage(state, job.id, 'outline short friendly email parents Friday meeting', AT);
  assert.equal(injectOpinion(state, {jobId: job.id, action: 'accept', by: 'agent', at: AT}).ok, false);
  assert.equal(job.status, 'waiting-opinion'); // slot stays open
  assert.equal(setPreset(state, 'danger-only', {by: 'agent', at: AT}).ok, false);
  assert.equal(state.preset, 'every-stage');
  assert.equal(requestDisableGates(state, {by: 'agent', at: AT}).ok, false);
  assert.equal(requestDisableGates(state, {by: 'owner', at: AT}).ok, false); // no permission flag
  assert.equal(state.enabled, true);
  const events = state.ledger.map((r) => r.event);
  for (const e of ['opinion-refused', 'preset-refused', 'disable-refused']) {
    assert.ok(events.includes(e), `ledger has ${e}`);
  }
  // Owner with explicit permission can; owner can turn back on.
  assert.equal(requestDisableGates(state, {by: 'owner', ownerPermission: true, at: AT}).ok, true);
  assert.equal(state.enabled, false);
  assert.equal(requestEnableGates(state, {by: 'owner', at: AT}).ok, true);
  assert.equal(state.enabled, true);
});

test('cost math: catching drift at stage 2 vs full restart, exact numbers', () => {
  const {job} = emailJob();
  const c = costMath(job, 1); // stage 2 of 5, costs 10/20/10/10/5
  assert.equal(c.totalJobCost, 55);
  assert.equal(c.spentSoFar, 30);
  assert.equal(c.fixNowCost, 20);
  assert.equal(c.restartCost, 110);
  assert.equal(c.redoIfCaughtAtEnd, 45); // stages 2-5 redone: 20+10+10+5
  assert.equal(c.savedByCatchingHere, 25); // 45 - 20 fix-now
  assert.match(c.line, /stage 2 of 5/);
  assert.match(c.line, /saves 25 units/);
  // Later catch saves less — off a little becomes off a lot.
  assert.ok(costMath(job, 3).savedByCatchingHere < c.savedByCatchingHere);
});

test('synthetic proof: drift caught stage 2, parallel advanced, redo fixed, savings real', () => {
  const p = syntheticProof(AT);
  assert.equal(p.caughtAtStage, 2);
  assert.ok(p.driftScore >= 0.7, `score ${p.driftScore}`);
  assert.equal(p.parallelAdvanced, true);
  assert.equal(p.decisionsBatched, 1);
  assert.equal(p.fixNowCost, 20);
  assert.equal(p.restartCost, 110);
  assert.equal(p.saved, 25);
  assert.match(p.line, /caught at stage 2 of 5/i);
});

test('validation + persistence round-trip + secrets never ledgered', () => {
  const state = createDriftState(null);
  assert.match(startJob(state, {kind: 'manual', title: '', intent: 'x', stages: [{title: 'a', intent: 'b', costUnits: 1}], at: AT}).error ?? '', /title/);
  assert.match(startJob(state, {kind: 'manual', title: 'x', intent: '', stages: [{title: 'a', intent: 'b', costUnits: 1}], at: AT}).error ?? '', /intent/);
  assert.match(startJob(state, {kind: 'manual', title: 'x', intent: 'email parents', stages: [], at: AT}).error ?? '', /stage/);
  const {job} = emailJob(state);
  completeStage(state, job.id, 'outline email api_key=supersecretvalue123 parents', AT);
  assert.ok(!JSON.stringify(state.ledger).includes('supersecretvalue123'));
  // Hostile guards: empty actual cannot pass, duplicate open job refused,
  // stopword-only intent refused, malformed saved jobs dropped not crashed on.
  const fresh = emailJob();
  assert.match(completeStage(fresh.state, fresh.job.id, '   ', AT).message, /empty actual/);
  assert.match(startJob(state, {kind: 'workflow', title: 'Parent email', intent: 'email parents',
    stages: [{title: 'a', intent: 'email parents', costUnits: 1}], at: AT}).error ?? '', /already gated/);
  assert.match(startJob(state, {kind: 'manual', title: 'x', intent: 'do it',
    stages: [{title: 'a', intent: 'email parents', costUnits: 1}], at: AT}).error ?? '', /intent/);
  const dirty = createDriftState({jobs: [null, {id: 7}, {id: 'j1', title: 't', intent: 'email parents',
    stages: [{title: 's', intent: 'email parents'}], cursor: 99, status: 'bogus'}]});
  assert.equal(dirty.jobs.length, 1);
  assert.equal(dirty.jobs[0].cursor, 0);
  assert.equal(dirty.jobs[0].status, 'running');
  const store = mapStore();
  saveDriftState(store, state);
  const back = loadDriftState(store);
  assert.equal(back.jobs.length, 1);
  assert.equal(back.jobs[0].status, 'waiting-opinion');
  assert.equal(decisionList(back).length, 1);
});
