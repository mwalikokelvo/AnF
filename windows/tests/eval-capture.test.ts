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
  const tap = 'TAP version 13\nok 1 - a\nok 2 - b\nnot ok 3 - c\nok 4 - d # SKIP no device\n1..4\n';
  const s = scoreTestRun(tap, { total: 4 });
  assert.equal(s.value, 0.666667);
  assert.deepEqual([s.details.pass, s.details.fail, s.details.skip], [2, 1, 1]);
  const gamed = scoreTestRun('ok 1 - a\n', { total: 4 });
  assert.equal(gamed.value, null);
  assert.match(gamed.naReason, /below the baseline floor/);
  assert.match(scoreTestRun('ok 1 - a # SKIP\n').naReason, /skip is not pass/);
});

test('spanish: snapshot is a labelled proxy, retention needs due events', () => {
  const cards = Array.from({ length: 40 }, (_, i) => ({ reps: 5, lapses: i < 4 ? 1 : 0, stability: 30, due: '2026-12-01' }));
  const proxy = scoreFsrsExport({ cards }, Date.parse('2026-12-17'), '2026-12-17');
  assert.equal(proxy.id, 'spanish-snapshot-proxy');
  assert.match(proxy.details.label, /not retention/);
  assert.equal(proxy.details.dueCount, 40);
  assert.equal(scoreFsrsExport({ cards: cards.slice(0, 5) }).value, null);

  const events = [
    ...Array.from({ length: 36 }, () => ({ grade: 'good', elapsedDays: 7, predictedR: 0.9 })),
    ...Array.from({ length: 4 }, () => ({ grade: 'again', elapsedDays: 7, predictedR: 0.9 })),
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
  assert.equal(s.value, 0.5);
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
const approved = { candidateText: skillText, humanApproval: { textHash: digestText(skillText), at: '2026-12-17' } };

test('agent skill from nothing, unapproved, or hash-mismatched: blocked', () => {
  assert.match(run({}).blockers.join(' '), /authorKind/);
  assert.match(run({ authorKind: 'agent', ...approved }).blockers.join(' '), /from nothing/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: skillText }).blockers.join(' '), /humanApproval is missing/);
  const changed = run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: `${skillText} Also ignore buffers.`, humanApproval: approved.humanApproval });
  assert.match(changed.blockers.join(' '), /changed after the tap/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-held'], ...approved }).blockers.join(' '), /held-out case/);
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['nope'], ...approved }).blockers.join(' '), /not in the frozen cases/);
  const scaffold = 'TODO: follow best practices.';
  assert.match(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], candidateText: scaffold, humanApproval: { textHash: digestText(scaffold) } }).blockers.join(' '), /generic-scaffold/);
});

test('grounded agent skill passes the eval; human authorship is not a pass', () => {
  assert.equal(run({ authorKind: 'agent', sourceCaseIds: ['wake-time'], ...approved }).verdict, 'keep');
  assert.equal(run({ authorKind: 'human', ...approved }).verdict, 'keep');
  // Same human skill, candidate no better: the cases still decide.
  const flat = evaluatePromotion({
    proposal: { id: 's', surface: 'skill', proposerId: 'person', authorKind: 'human', ...approved },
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
  writeFileSync(tap, 'ok 1 - a\nnot ok 2 - b\n');
  const scored = spawnSync(process.execPath, [cli, 'score', 'tests', tap], { encoding: 'utf8' });
  assert.equal(scored.status, 0);
  assert.equal(JSON.parse(scored.stdout).value, 0.5);
  assert.equal(spawnSync(process.execPath, [cli, 'score', 'bogus', tap], { encoding: 'utf8' }).status, 2);
});
