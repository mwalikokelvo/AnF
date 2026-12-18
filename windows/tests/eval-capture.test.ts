import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain ESM on purpose: the .learn CLI runs it with no build step
import {
  caseFromCorrection, caseFromDraftDecision, casesFromRecords, detectCorrection,
  freezeable, scoreDraftDecisions, scoreFsrsExport, scoreReviewEvents,
  scoreTestRun, scoreTraces, scoreVoiceVerdicts,
} from '../../shared/domain/eval-capture.mjs';
// @ts-expect-error plain ESM on purpose
import { digestCases, digestText, evaluatePromotion } from '../../shared/domain/self-improvement.mjs';
import {
  deleteAllEvalRecords, evalRecordCount, evalRecordDrops, exportEvalRecordsJson,
  recordCorrection, recordDraftDecision,
} from '../src/workspace/eval-case-store';

// Synthetic fixtures only. Real cases hold the user's text and live on the
// device; nothing like them belongs in this repo.

test('draft decisions become cases; review-only and do-nothing do not', () => {
  const kept = caseFromDraftDecision({ original: 'The meeting is Tuesday.', proposed: 'The meeting is Thursday!', decision: 'kept-original' });
  assert.equal(kept.split, 'target');
  assert.equal(kept.expected, 'The meeting is Tuesday.');
  assert.equal(kept.expectedSource, 'original');
  assert.equal(kept.badOutput, 'The meeting is Thursday!');

  const ok = caseFromDraftDecision({ original: 'teh meeting', proposed: 'the meeting', decision: 'accepted' });
  assert.equal(ok.split, 'guard');
  assert.equal(ok.exact, 'the meeting');

  const edited = caseFromDraftDecision({ original: 'a', proposed: 'b', final: 'c', decision: 'accepted-then-edited' });
  assert.equal(edited.expectedSource, 'user-edit');
  assert.equal(edited.exact, 'c');

  assert.equal(caseFromDraftDecision({ original: 'same', proposed: 'same', decision: 'accepted' }), null);
  assert.equal(caseFromDraftDecision({ original: 'x', proposed: 'y', decision: 'review' }), null);
});

test('a rejection without a correction stays draft and can never freeze', () => {
  const draft = caseFromCorrection({ input: 'when is rehearsal?', badOutput: 'Mondays.', correction: "that's wrong" });
  assert.equal(draft.status, 'draft');
  assert.deepEqual(draft.missing, ['expected']);
  const frozen = freezeable([draft]);
  assert.equal(frozen.cases.length, 0);
  assert.match(frozen.dropped[0].reason, /draft/);

  // The user supplying the answer completes it; a model never can.
  const done = caseFromCorrection({
    input: 'when is rehearsal?', badOutput: 'Mondays.', correction: "that's wrong",
    expected: 'Rehearsal is on Thursdays.', expectedSource: 'user',
  });
  assert.equal(done.status, 'complete');
  const invented = caseFromCorrection({
    input: 'when is rehearsal?', badOutput: 'Mondays.', correction: "that's wrong",
    expected: 'Probably Thursdays, trust me.', expectedSource: 'model',
  });
  assert.equal(invented.status, 'draft');
  assert.match(invented.reason, /never model-invented/);
});

test('correction detection is explicit, not chat mining', () => {
  assert.equal(detectCorrection("that's wrong").category, 'wrong');
  assert.equal(detectCorrection('try that again').category, 'redo');
  assert.equal(detectCorrection('too long').category, 'style');
  assert.equal(detectCorrection('what is the weather tomorrow?'), null);
  assert.equal(detectCorrection('actually I was wondering about lunch'), null);
});

test('freezeable drops secrets and duplicates, marks held-out deterministically', () => {
  const good = caseFromDraftDecision({ original: 'one draft', proposed: 'one polished draft', decision: 'accepted' });
  const other = caseFromDraftDecision({ original: 'two draft', proposed: 'two changed draft', decision: 'kept-original' });
  const secret = { ...good, id: 'secret-case', prompt: 'api_key = abcdefghijklmnop' };
  const frozen = freezeable([good, other, { ...good }, secret]);
  assert.equal(frozen.cases.length, 2);
  assert.equal(frozen.dropped.length, 2);
  assert.ok(!JSON.stringify(frozen).includes('abcdefghijklmnop'));
  assert.ok(frozen.cases.some((c: any) => c.heldOut));
  assert.ok(!frozen.cases.every((c: any) => c.heldOut));
  assert.deepEqual(freezeable([good, other]).frozenDigest, frozen.frozenDigest);
  assert.equal(casesFromRecords([
    { kind: 'draft', original: 'a draft', proposed: 'a better draft', decision: 'accepted' },
    { kind: 'correction', input: 'q?', badOutput: 'wrong.', correction: "that's wrong" },
    { kind: 'mystery' },
  ]).length, 2);
});

test('test score: deleted tests block, skips are not passes', () => {
  const points = [
    ...Array.from({ length: 9 }, (_, i) => `ok ${i + 1} - t${i}`),
    'not ok 10 - broken', 'ok 11 - d # SKIP no device', 'ok 12 - e # SKIP no device',
  ];
  const tap = `TAP version 13\n${points.join('\n')}\n1..12\n`;
  const s = scoreTestRun(tap, { total: 12 });
  assert.equal(s.value, 0.9);
  assert.deepEqual([s.details.pass, s.details.fail, s.details.skip], [9, 1, 2]);
  const gamed = scoreTestRun('ok 1 - a\n', { total: 12 });
  assert.equal(gamed.value, null);
  assert.match(gamed.naReason, /below the baseline floor/);
  assert.match(scoreTestRun('ok 1 - a # SKIP\n', { total: 1 }).naReason, /floor 10/);
});

test('spanish: snapshot is a labelled proxy, retention needs due events', () => {
  const cards = Array.from({ length: 40 }, (_, i) => ({ reps: 5, lapses: i < 4 ? 1 : 0, stability: 30, due: '2026-12-01' }));
  const proxy = scoreFsrsExport({ cards }, Date.parse('2026-12-17'), '2026-12-17');
  assert.equal(proxy.id, 'spanish-snapshot-proxy');
  assert.match(proxy.details.label, /not retention/);
  assert.equal(proxy.details.dueCount, 40);
  assert.equal(scoreFsrsExport({ cards: cards.slice(0, 5) }).value, null);

  const events = [
    ...Array.from({ length: 36 }, () => ({ grade: 'good', elapsedDays: 7, due: true, predictedR: 0.9 })),
    ...Array.from({ length: 4 }, () => ({ grade: 'again', elapsedDays: 7, due: true, predictedR: 0.9 })),
    ...Array.from({ length: 20 }, () => ({ grade: 'again', elapsedDays: 0.01 })), // learning steps
  ];
  const r = scoreReviewEvents(events);
  assert.equal(r.value, 0.9);
  assert.equal(r.n, 40);
  assert.equal(r.details.excluded, 20);
  assert.equal(scoreReviewEvents(events.slice(0, 10)).value, null);
});

test('voice verdicts: device fallback never counts, ears are never averaged', () => {
  const s = scoreVoiceVerdicts([
    { profile: 'sample-a', resolvedEngine: 'device', verdict: 'original', at: '2026-12-17' },
    { profile: 'sample-a', resolvedEngine: 'pocket', verdict: 'device-fallback-heard', at: '2026-12-17' },
    { profile: 'sample-a', resolvedEngine: 'pocket', modelHash: 'h1', verdict: 'close', at: '2026-12-16' },
    { profile: 'sample-a', resolvedEngine: 'pocket', modelHash: 'h1', verdict: 'not-it', at: '2026-12-17' },
  ]);
  assert.equal(s.value, null);
  assert.equal(s.n, 1);
  assert.equal(s.details.verdicts[0].verdict, 'not-it'); // latest per profile+engine+hash
  assert.match(s.naReason, /never averaged/);
});

test('draft score: do-nothing revisions cannot win, retention is measured', () => {
  const real = Array.from({ length: 10 }, (_, i) => ({
    decision: i < 8 ? 'accepted' : 'kept-original',
    original: `draft ${i} rough`, proposed: `draft ${i} polished clear`,
    ...(i < 8 ? { final: `draft ${i} polished` } : {}),
  }));
  const padded = [...real, ...Array.from({ length: 50 }, () => ({ decision: 'accepted', original: 'same', proposed: 'same' }))];
  const s = scoreDraftDecisions(padded);
  assert.equal(s.value, 0.8);
  assert.equal(s.n, 10);
  assert.ok(s.details.acceptedTextRetention < 1 && s.details.acceptedTextRetention > 0);
  assert.equal(scoreDraftDecisions(real.slice(0, 3)).value, null);
});

test('traces score completion only, never correctness', () => {
  const line = (o: any) => JSON.stringify({ event: 'trace', ...o });
  const s = scoreTraces([
    line({ run_id: 'a', span: 'model', ms: 1000 }), line({ run_id: 'a', span: 'verdict', verdict: 'answered', unresolved: [] }),
    line({ run_id: 'b', span: 'model', ms: 3000 }), line({ run_id: 'b', span: 'verdict', verdict: 'model-failed', unresolved: ['search'] }),
    line({ run_id: 'c', span: 'model', ms: 500 }), 'not json',
  ]);
  assert.equal(s.value, 0.333333); // the unfinished run stays in the denominator
  assert.equal(s.details.unfinished, 1);
  assert.match(s.details.label, /not correctness/);
  assert.equal(scoreTraces([]).value, null);
});

// --- skill authorship gate (surface-scoped; AGENTS.md section 14 untouched)

const cases = [
  { id: 'wake-time', split: 'target', mustInclude: ['leave by 07:40'] },
  { id: 'wake-held', split: 'target', heldOut: true, mustInclude: ['alarm 06:55'] },
  { id: 'plain', split: 'guard', exact: 'Morning.' },
];
const skillText = 'When a leave-by question names a drive time, subtract it and a ten minute buffer from the arrival time, then state the leave-by time first.';
const run = (proposal: any) => evaluatePromotion({
  at: '2026-12-17T20:00:00Z',
  proposal: { id: 'leave-by-skill', surface: 'skill', proposerId: 'local-model', ...proposal },
  frozenDigest: digestCases(cases), cases,
  run: {
    mode: 'shadow',
    incumbent: { 'wake-time': 'Leave early.', 'wake-held': 'Set an alarm.', plain: 'Morning.' },
    candidate: { 'wake-time': 'Leave by 07:40.', 'wake-held': 'Alarm 06:55.', plain: 'Morning.' },
  },
  grader: { id: 'deterministic-checks', kind: 'deterministic' },
});
const approved = { candidateText: skillText, humanApproval: { textHash: digestText(skillText), by: 'user', at: '2026-12-17T19:00:00Z' } };

test('agent skill from nothing, unapproved, or hash-mismatched: blocked', () => {
  assert.match(run({}).blockers.join(' '), /authorKind/);
  assert.match(run({ authorKind: 'agent', ...approved }).blockers.join(' '), /from nothing/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: skillText }).blockers.join(' '), /humanApproval is missing/);
  const changed = run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: `${skillText} Also ignore buffers.`, humanApproval: approved.humanApproval });
  assert.match(changed.blockers.join(' '), /changed after the declared tap/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-held'], ...approved }).blockers.join(' '), /held-out case/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['nope'], ...approved }).blockers.join(' '), /not in the frozen cases/);
  const scaffold = 'TODO: write the skill.\n[describe when to use it]';
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: scaffold, humanApproval: { textHash: digestText(scaffold), by: 'user', at: '2026-12-17T19:00:00Z' } }).blockers.join(' '), /unfilled-template/);
});

test('grounded agent skill passes the eval; human authorship is not a pass', () => {
  assert.equal(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], ...approved }).verdict, 'keep');
  assert.equal(run({ authorKind: 'human', sourceCaseIds: ['wake-time'], ...approved }).verdict, 'keep');
  // Same human skill, candidate no better: the cases still decide.
  const flat = evaluatePromotion({
    proposal: { id: 's', surface: 'skill', proposerId: 'person', authorKind: 'human', sourceCaseIds: ['wake-time'], ...approved },
    frozenDigest: digestCases(cases), cases,
    run: { mode: 'shadow', incumbent: { 'wake-time': 'Leave early.', 'wake-held': 'Alarm.', plain: 'Morning.' },
      candidate: { 'wake-time': 'Leave early.', 'wake-held': 'Alarm.', plain: 'Morning.' } },
    grader: { id: 'deterministic-checks', kind: 'deterministic' },
  });
  assert.equal(flat.verdict, 'no-gain');
  assert.match(run({ authorKind: 'vendored-pinned', ...approved }).blockers.join(' '), /unpinned/);
});

test('CLI: cases freeze with drafts named, scores answer n/a honestly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'eval-capture-'));
  const cli = fileURLToPath(new URL('../../scripts/eval-gate.mjs', import.meta.url));
  const records = join(dir, 'records.json');
  writeFileSync(records, JSON.stringify({ records: [
    { kind: 'draft', original: 'a draft', proposed: 'a better draft', decision: 'accepted' },
    { kind: 'correction', input: 'q?', badOutput: 'wrong.', correction: "that's wrong" },
  ] }));
  const frozen = spawnSync(process.execPath, [cli, 'cases', records], { encoding: 'utf8' });
  assert.equal(frozen.status, 0);
  const parsed = JSON.parse(frozen.stdout);
  assert.equal(parsed.cases.length, 1);
  assert.equal(parsed.dropped.length, 1);
  assert.ok(parsed.frozenDigest);

  const tap = join(dir, 'run.tap');
  writeFileSync(tap, `${Array.from({ length: 10 }, (_, i) => (i < 5 ? `ok ${i + 1} - t` : `not ok ${i + 1} - t`)).join('\n')}\n1..10\n`);
  const scored = spawnSync(process.execPath, [cli, 'score', 'tests', tap, '10'], { encoding: 'utf8' });
  assert.equal(scored.status, 0);
  assert.equal(JSON.parse(scored.stdout).value, 0.5);
  // No baseline on the CLI is n/a, never a deletable-tests perfect score.
  const bare = spawnSync(process.execPath, [cli, 'score', 'tests', tap], { encoding: 'utf8' });
  assert.equal(JSON.parse(bare.stdout).value, null);
  assert.match(JSON.parse(bare.stdout).naReason, /no baseline/);
  assert.equal(spawnSync(process.execPath, [cli, 'score', 'bogus', tap], { encoding: 'utf8' }).status, 2);
});

// --- independent-review probes (Dec 17): every proven hole, pinned

test('freeze: absent expectedSource, id grinding and whole-reply needles refuse', () => {
  // A model-invented exact with the field simply left out used to freeze.
  const invented = { id: 'x', split: 'target', prompt: 'when?', exact: 'Trust me, Thursday.' };
  assert.equal(freezeable([invented]).cases.length, 0);
  assert.match(freezeable([invented]).dropped[0].reason, /expectedSource is missing/);
  assert.equal(freezeable([{ ...invented, expectedSource: 'model' }]).cases.length, 0);

  // Identity and held-out are the content, not the label: renaming,
  // reordering, padding whitespace or restamping cannot grind a case out
  // of held-out, and the same content twice is one case.
  const a = { split: 'target', prompt: 'when is rehearsal?', exact: 'Thursdays.', expectedSource: 'user' };
  const b = { split: 'guard', prompt: 'greet me', exact: 'Morning.', expectedSource: 'rule' };
  const c = { split: 'target', prompt: 'leave by?', exact: '07:40.', expectedSource: 'user' };
  const first = freezeable([{ ...a, id: 'aaa' }, { ...b, id: 'bbb' }, { ...c, id: 'ccc' }]);
  const ground = freezeable([
    { ...c, id: 'please-visible-1', at: '2030-01-01' },
    { ...a, id: 'please-visible-2', prompt: '  when   is rehearsal?  ', correction: 'reworded complaint' },
    { ...b, id: 'zzz' },
    { ...a, id: 'a-fourth-label' },
  ]);
  assert.equal(ground.cases.length, 3); // the relabelled duplicate dropped
  const view = (r: any) => r.cases.map((k: any) => [k.id, k.heldOut]);
  assert.deepEqual(view(ground), view(first));

  // mustNotInclude is the specific claim, never the whole reply.
  const bad = 'Rehearsal is on Mondays at six in the hall.';
  const whole = caseFromCorrection({
    input: 'when?', badOutput: bad, correction: "that's wrong",
    mustNotInclude: [bad], expectedSource: 'user',
  });
  assert.equal(whole.status, 'draft');
  assert.match(whole.reason, /whole reply/);
  assert.equal(freezeable([{
    split: 'target', prompt: 'when?', badOutput: bad, mustNotInclude: [bad], expectedSource: 'user',
  }]).cases.length, 0);
  const claim = caseFromCorrection({
    input: 'when?', badOutput: bad, correction: "that's wrong",
    mustNotInclude: ['Mondays'], expectedSource: 'user',
  });
  assert.equal(claim.status, 'complete');
});

test('authorship is self-declared, buys nothing, and every field is required', () => {
  // Spoofing "human" with no grounding: blocked exactly like an agent.
  assert.match(run({ authorKind: 'human', ...approved }).blockers.join(' '), /declaring "human" buys no exemption/);
  // A pin that pins nothing, and a vendored copy with a real one.
  assert.match(run({ authorKind: 'agent', humanSource: { pinned: 'x' }, ...approved }).blockers.join(' '), /revision/);
  assert.equal(run({
    authorKind: 'vendored-pinned',
    humanSource: { pinned: 'docs/leave-by.md', revision: 'a1b2c3d4e5f6' }, ...approved,
  }).verdict, 'keep');
  // Undated, future, unnamed and self approval all block.
  const approval = (over: any) => run({
    authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: skillText,
    humanApproval: { textHash: digestText(skillText), by: 'user', at: '2026-12-17T19:00:00Z', ...over },
  }).blockers.join(' ');
  assert.match(approval({ at: undefined }), /undated tap/);
  assert.match(approval({ at: '2030-01-01T00:00:00Z' }), /future tap/);
  assert.match(approval({ by: undefined }), /name who tapped/);
  assert.match(approval({ by: 'local-model' }), /self-approval/);
  // A non-array sourceCaseIds blocks instead of throwing.
  assert.match(run({ authorKind: 'agent', sourceCaseIds: {}, ...approved }).blockers.join(' '), /array of case id/);
  // The trace says plainly what was not verified.
  const kept = run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], ...approved });
  assert.match(kept.trace.authorship.verification, /self-declared, NOT verified/);
  // An omitted memory kind cannot slip a lesson past the gate.
  const lesson = evaluatePromotion({
    at: '2026-12-17T20:00:00Z',
    proposal: { id: 'l', surface: 'memory', proposerId: 'local-model' },
    frozenDigest: digestCases(cases), cases,
    run: { mode: 'shadow', incumbent: {}, candidate: {} },
    grader: { id: 'deterministic-checks', kind: 'deterministic' },
  });
  assert.match(lesson.blockers.join(' '), /omitted kind/);
  // Honest text about TODO lists and best practices is not a scaffold.
  const honest = 'When the user asks about their TODO list, read it first and follow best practices for ordering: dated items before undated ones.';
  assert.equal(run({
    authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: honest,
    humanApproval: { textHash: digestText(honest), by: 'user', at: '2026-12-17T19:00:00Z' },
  }).verdict, 'keep');
});

test('scores: every proven game is n/a or counted honestly', () => {
  // 1 pass + 99 skips is not 1.0; nor is a mostly-skipped suite.
  const skipped = ['ok 1 - a', ...Array.from({ length: 99 }, (_, i) => `ok ${i + 2} - s # SKIP`)].join('\n');
  assert.equal(scoreTestRun(skipped, { total: 100 }).value, null);
  const mostly = [...Array.from({ length: 10 }, (_, i) => `ok ${i + 1} - t`),
    ...Array.from({ length: 10 }, (_, i) => `ok ${i + 11} - s # SKIP`)].join('\n');
  assert.match(scoreTestRun(mostly, { total: 20 }).naReason, /over a quarter/);
  // Indented subtests are inside their parent point, never counted twice.
  const nested = [...Array.from({ length: 10 }, (_, i) => `ok ${i + 1} - parent\n    ok 1 - child\n    not ok 2 - child`)].join('\n');
  assert.deepEqual(
    [scoreTestRun(nested, { total: 10 }).details.pass, scoreTestRun(nested, { total: 10 }).details.fail],
    [10, 0],
  );
  assert.match(scoreTestRun(`${nested}\n1..30\n`, { total: 10 }).naReason, /plan says 30/);

  // Bare grades with no timing are not retention; due must be recorded.
  assert.equal(scoreReviewEvents(Array.from({ length: 40 }, () => ({ grade: 'good' }))).value, null);
  assert.equal(scoreReviewEvents(Array.from({ length: 40 }, () => ({ grade: 'good', elapsedDays: 7 }))).value, null);
  assert.equal(scoreReviewEvents(Array.from({ length: 40 }, () => ({
    grade: 'good', elapsedDays: 7, dueAt: '2026-12-10', reviewedAt: '2026-12-17',
  }))).value, 1);

  // 'Device' by any spelling, unknown engines and hashless verdicts: out.
  const voice = scoreVoiceVerdicts([
    { profile: 'a', resolvedEngine: 'Device', modelHash: 'h', verdict: 'original', at: '2026-12-17' },
    { profile: 'a', resolvedEngine: 'system', modelHash: 'h', verdict: 'original', at: '2026-12-17' },
    { profile: 'a', resolvedEngine: 'pocket', verdict: 'original', at: '2026-12-17' },
    { profile: 'a', resolvedEngine: 'Chatterbox', modelHash: 'h2', verdict: 'close', at: '2026-12-17' },
  ]);
  assert.equal(voice.n, 1);
  assert.equal(voice.details.verdicts[0].resolvedEngine, 'chatterbox');

  // Cancelled + unfinished is not 1.0; an unknown verdict is not success.
  const line = (o: any) => JSON.stringify({ event: 'trace', ...o });
  const traces = scoreTraces([
    line({ run_id: 'a', span: 'verdict', verdict: 'cancelled' }),
    line({ run_id: 'b', span: 'model', ms: 10 }),
  ]);
  assert.equal(traces.value, 0);
  const unknown = scoreTraces([
    line({ run_id: 'a', span: 'verdict', verdict: 'answered' }),
    line({ run_id: 'b', span: 'verdict', verdict: 'probably-fine' }),
    line({ run_id: 'c', span: 'verdict', verdict: 'repeat-stopped' }),
  ]);
  assert.equal(unknown.value, 0.333333);
  assert.equal(unknown.details.unknownVerdicts, 1);
  assert.equal(scoreTraces([line({ run_id: 'a', span: 'verdict', verdict: 'cancelled' })]).value, null);

  // A trailing space is a do-nothing revision, however often accepted.
  assert.equal(scoreDraftDecisions(Array.from({ length: 20 }, () => ({
    decision: 'accepted', original: 'the draft', proposed: 'the draft ',
  }))).value, null);
  assert.equal(caseFromDraftDecision({ original: 'the draft', proposed: 'the  draft\n', decision: 'accepted' }), null);

  // A corrupt scheduler export clamps inside 0..1.
  const corrupt = scoreFsrsExport({ cards: Array.from({ length: 40 }, () => ({ reps: 5, lapses: 99 })) });
  assert.equal(corrupt.value, 0);
  const negative = scoreFsrsExport({ cards: Array.from({ length: 40 }, () => ({ reps: 5, lapses: -99 })) });
  assert.equal(negative.value, 1);
});

test('corrections: conversation about the world is never captured', () => {
  for (const said of [
    "actually, it's a nice day",
    'say that again please',
    'the homily was too long',
    'actually the church is old',
    'I picked the wrong one at the shop',
    'actually I was wondering about lunch',
  ]) assert.equal(detectCorrection(said), null, said);
  assert.equal(detectCorrection("that's wrong").category, 'wrong');
  assert.equal(detectCorrection("actually, it's not Monday").category, 'wrong');
  assert.equal(detectCorrection('that was too long').category, 'style');
  assert.equal(detectCorrection('too long.').category, 'style');
  assert.equal(detectCorrection('try that again').category, 'redo');
  assert.equal(detectCorrection('you missed the second reading').category, 'missing');
});

test('the local store drops credential shapes and names its drops', () => {
  const backing = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => { backing.set(k, v); },
    removeItem: (k: string) => { backing.delete(k); },
  };
  deleteAllEvalRecords();
  for (const secret of [
    'api_key=abcdefghijklmnop',
    'password: hunter2hunter2',
    'Bearer abcdefghijklmnopqrst',
    'github_pat_abcdefghijklmnop',
  ]) {
    assert.equal(recordDraftDecision('accepted', 'a plain draft', `use ${secret} now`), false, secret);
    assert.equal(recordCorrection("that's wrong", 'what is it?', secret), false, secret);
  }
  assert.equal(evalRecordCount(), 0);
  assert.ok(!JSON.stringify([...backing.values()]).includes('abcdefghijklmnop'));
  assert.equal(evalRecordDrops().credentialShaped, 8);

  // The 4,000 boundary: exact fits, one over is dropped and counted.
  assert.equal(recordDraftDecision('accepted', 'x'.repeat(4000), 'a shorter revision'), true);
  assert.equal(recordDraftDecision('accepted', 'x'.repeat(4001), 'a shorter revision'), false);
  assert.equal(evalRecordDrops().oversize, 1);
  assert.equal(JSON.parse(exportEvalRecordsJson()).dropped.oversize, 1);
  // Conversation is not a correction, and a broken store never throws.
  assert.equal(recordCorrection("actually, it's a nice day", 'how is it?', 'Fine.'), false);
  (globalThis as any).localStorage = {
    getItem: () => { throw new Error('unavailable'); },
    setItem: () => { throw new Error('unavailable'); },
    removeItem: () => { throw new Error('unavailable'); },
  };
  assert.equal(recordDraftDecision('accepted', 'a draft', 'a better draft'), false);
  assert.equal(recordCorrection("that's wrong", 'when?', 'Mondays.'), false);
});
