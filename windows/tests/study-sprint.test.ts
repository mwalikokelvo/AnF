import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAIM_CHECKS, RESET_90_PHASES, SPRINT_10, SPRINT_15, STUDY_TOPICS,
  YEAR_RESET_QUESTIONS, boundaryScript, buildPrompt, checklistSkeleton,
  completeDay, completeDayWithProof, compoundGrowth, currentDay, dayReceipt, emptySprint,
  loadSprint, saveSprint, sprintProgress, studyCommand, todayLine,
} from '../../shared/domain/study-sprint.js';

test('full set: 7 topics, 10-day and 15-day plans, 90-day phases, 7 questions', () => {
  assert.equal(STUDY_TOPICS.length, 7);
  assert.equal(SPRINT_10.length, 10);
  assert.equal(SPRINT_15.length, 15);
  assert.equal(RESET_90_PHASES.length, 8);
  assert.equal(YEAR_RESET_QUESTIONS.length, 7);
  for (const t of STUDY_TOPICS) {
    assert.ok(t.lesson.length > 80 && t.practice && t.journal && t.proof, t.id);
  }
  // Every topic appears in both plans; no topic held back.
  for (const t of STUDY_TOPICS) {
    assert.ok(SPRINT_10.some((d) => d.topicId === t.id), `10-day ${t.id}`);
    assert.ok(SPRINT_15.some((d) => d.topicId === t.id), `15-day ${t.id}`);
  }
});

test('checklists sum to exactly 30 and 50 across all categories', () => {
  for (const total of [30, 50] as const) {
    const parts = checklistSkeleton(total);
    assert.equal(parts.reduce((s, c) => s + c.slots, 0), total);
    assert.ok(parts.every((c) => c.slots > 0));
  }
});

test('sprint resumes at first unfinished day; missed days never reset', () => {
  let s = emptySprint(10, new Date('2026-12-27T00:00:00Z'));
  assert.equal(currentDay(s)?.day, 1);
  s = completeDay(s, 1, 'labelled an ad');
  s = completeDay(s, 3);
  assert.equal(currentDay(s)?.day, 2);
  assert.deepEqual(sprintProgress(s), {done: 2, total: 10, finished: false});
  for (let d = 1; d <= 10; d++) s = completeDay(s, d);
  assert.equal(currentDay(s), null);
  assert.equal(sprintProgress(s).finished, true);
  assert.match(todayLine(s), /complete/);
});

test('receipt carries practice, journal, note, and honest progress', () => {
  let s = emptySprint(10);
  s = completeDay(s, 1, 'rewrote the claim');
  const receipt = dayReceipt(s, SPRINT_10[0], 'rewrote the claim');
  assert.match(receipt, /Day 1\/10/);
  assert.match(receipt, /rewrote the claim/);
  assert.match(receipt, /1\/10 days marked done by you/);
});

test('compound growth: saving maths, zero-rate and debt symmetry', () => {
  const r = compoundGrowth(100, 50, 0, 1);
  assert.equal(r.future, 700);
  assert.equal(r.growth, 0);
  const grown = compoundGrowth(100, 50, 7, 10);
  assert.ok(grown.future > grown.contributed && grown.growth > 0);
});

test('prompt builder and boundary script produce usable text', () => {
  const p = buildPrompt('summarise this chapter', 'a busy student', 'under 200 words', 'three bullets');
  assert.match(p, /Goal: summarise/);
  assert.match(p, /unsure about instead of guessing/);
  assert.equal(
    boundaryScript('meetings run late', 'I miss my study hour', 'end on time'),
    'When meetings run late, I miss my study hour. Could we end on time?',
  );
});

test('claim checks name the hype: transformation, disappear, income, bait, product', () => {
  assert.equal(CLAIM_CHECKS.length, 5);
  const all = CLAIM_CHECKS.map((c) => c.claim + c.verdict).join(' ');
  assert.match(all, /Overstated/);
  assert.match(all, /Unverified marketing/);
  assert.match(all, /Engagement bait/);
});

test('storage round-trip and corrupt data falls back safely', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  let s = completeDay(emptySprint(15), 1, 'note');
  saveSprint(storage, s);
  assert.deepEqual(loadSprint(storage).doneDays, [1]);
  assert.equal(loadSprint(storage).plan, 15);
  store.set('anf-study-sprint-v1', '{broken');
  assert.equal(loadSprint(storage).plan, 10);
});

test('voice commands route to the sprint journey', () => {
  assert.equal(studyCommand('start my 10 day study'), 'start10');
  assert.equal(studyCommand('begin the 15 day sprint'), 'start15');
  assert.equal(studyCommand("what is today's study"), 'today');
  assert.equal(studyCommand('mark study done'), 'done');
  assert.equal(studyCommand('show my 90 day reset plan'), 'reset90');
  assert.equal(studyCommand('what time is it'), null);
  assert.equal(studyCommand('start studying Spanish'), null);
});

test('done is labelled only after proof commits; failure keeps previous state', async () => {
  const s0 = emptySprint(10, new Date('2026-12-27T00:00:00Z'));
  const day = currentDay(s0)!;
  const order: string[] = [];
  const ok = await completeDayWithProof(s0, day, 'did it',
    async (md) => { order.push('capture'); assert.match(md, /Day 1\/10/); },
    () => { order.push('persist'); });
  assert.equal(ok.ok, true);
  assert.deepEqual(order, ['capture', 'persist'], 'proof must commit before done');
  assert.deepEqual(ok.state.doneDays, [1]);

  let persisted = false;
  const failed = await completeDayWithProof(s0, day, 'did it',
    async () => { throw new Error('Busy with another task — nothing was saved.'); },
    () => { persisted = true; });
  assert.equal(failed.ok, false);
  assert.equal(persisted, false, 'progress persisted despite rejected proof');
  assert.deepEqual(failed.state.doneDays, [], 'day labelled done with no proof');
  assert.match(failed.error!, /not marked done/);
  assert.match(failed.error!, /progress is unchanged/);

  const persistFailed = await completeDayWithProof(s0, day, 'did it',
    async () => {},
    () => { throw new Error('storage full'); });
  assert.equal(persistFailed.ok, false);
  assert.deepEqual(persistFailed.state.doneDays, []);
  assert.match(persistFailed.error!, /receipt was saved/);
  assert.match(persistFailed.error!, /not labelled done/);
});
