import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  addWorker, awaitingReport, buildHandoffNote, chainSummary, clearReported,
  emptyChain, emptyQuota, issueDueClockBrief, issueNextBrief, parseHandoffNote,
  queueBrief, reportBack, reportUsage, resumeFromQuota, resumePlan,
  sanitizeChain, sanitizeHandoff, validateHandoff,
  type HandoffFields,
} from '../../shared/domain/continuity.js';

const fields: HandoffFields = {
  done: ['SAVE10 coupon', 'math in cents'],
  halfDone: ['FLAT5 coupon'],
  failed: [{ what: 'float money math', why: 'rounding drift' }],
  nextSteps: ['finish FLAT5', 'add tests', 'ship'],
  filesFirst: ['src/coupons.ts', 'tests/coupons.test.ts'],
  ownerQuestions: ['Commit now, or decide first?'],
};
const T = '2026-12-31T22:00:00.000Z';

describe('session handoff note', () => {
  test('note carries every field; fresh session resumes and stops at owner questions', () => {
    const note = buildHandoffNote(fields, T);
    for (const s of ['## Done', '## Half done', '## Failed and why',
      '## Next 3 steps', '## Files to read first', '## Open owner questions'])
      assert.ok(note.includes(s), s);
    assert.match(note, /float money math — why: rounding drift/);
    // Kill-and-restart: only the note survives.
    const parsed = parseHandoffNote(note);
    assert.deepEqual(parsed, fields);
    const plan = resumePlan(parsed);
    assert.equal(plan.doNow[0], 'FLAT5 coupon');
    assert.deepEqual(plan.readFirst, fields.filesFirst);
    assert.equal(plan.stopsAtOwnerQuestions, true);
    assert.deepEqual(plan.askOwner, fields.ownerQuestions);
    assert.deepEqual(plan.doNotRetry, fields.failed);
  });

  test('failure without why and >3 next steps are named, extras not dropped', () => {
    const thin: HandoffFields = { ...fields,
      failed: [{ what: 'retry loop', why: '' }],
      nextSteps: ['a', 'b', 'c', 'd'] };
    const missing = validateHandoff(thin);
    assert.ok(missing.some((m) => m.includes('has no why')));
    assert.ok(missing.some((m) => m.includes('must be 3')));
    const note = buildHandoffNote(thin, T);
    assert.match(note, /Further steps/);
    assert.deepEqual(parseHandoffNote(note).nextSteps, ['a', 'b', 'c', 'd']);
  });

  test('empty note is honest, sanitizer drops junk', () => {
    const note = buildHandoffNote(sanitizeHandoff(null), T);
    assert.match(note, /\(none recorded\)/);
    assert.deepEqual(sanitizeHandoff({ done: [' x ', 42, ''], failed: [{ what: 1 }] }).done, ['x']);
    assert.equal(resumePlan(sanitizeHandoff(null)).stopsAtOwnerQuestions, false);
  });
});

describe('quota-aware resume', () => {
  test('threshold writes snapshot before stopping; resume is one action', () => {
    let q = emptyQuota();
    let r = reportUsage(q, 50, fields, T);
    assert.equal(r.action, 'ok');
    q = r.state;
    r = reportUsage(q, 96, fields, T);
    assert.equal(r.action, 'snapshot-written');
    assert.equal(r.state.paused, true);
    assert.ok(r.state.snapshot?.note.includes('FLAT5'));
    // Reporting again never overwrites the first snapshot.
    const again = reportUsage(r.state, 99, { ...fields, halfDone: ['other'] }, T);
    assert.equal(again.action, 'already-paused');
    assert.deepEqual(again.state.snapshot?.fields.halfDone, ['FLAT5 coupon']);
    const resumed = resumeFromQuota(again.state);
    assert.equal(resumed.state.paused, false);
    // Repeated resume must not overwrite newer progress.
    assert.match(resumeFromQuota(resumed.state).error ?? '', /Already resumed/);
    assert.equal(resumed.plan?.doNow[0], 'FLAT5 coupon');
    assert.equal(resumed.plan?.stopsAtOwnerQuestions, true);
  });

  test('resume without snapshot errors; usage clamps', () => {
    assert.match(resumeFromQuota(emptyQuota()).error ?? '', /No quota snapshot/);
    assert.equal(reportUsage(emptyQuota(), 500, fields, T).state.usagePct, 100);
  });
});

describe('manager/worker brief chain', () => {
  const roster = () => {
    let s = emptyChain();
    s = addWorker(s, 'Clipper', 'clips', T).state;
    s = addWorker(s, 'Poster', 'posts', T).state;
    return s;
  };

  test('brief fires, report required before next, log shows full chain', () => {
    let s = roster();
    const [clipper, poster] = s.workers;
    s = queueBrief(s, clipper.id, 'Clip the podcast', '06:00 job', null, T).state;
    s = queueBrief(s, poster.id, 'Post the clips', '', null, T).state;
    let r = issueNextBrief(s, T);
    assert.equal(r.issued?.title, 'Clip the podcast');
    s = r.state;
    // Chain gate: next brief stalls visibly while report is missing.
    r = issueNextBrief(s, T);
    assert.equal(r.issued, null);
    assert.match(r.error ?? '', /Chain stalled.*Clipper/);
    // Empty report does not close it.
    assert.match(reportBack(s, awaitingReport(s)!.id, '  ', T).error ?? '', /empty report/);
    const back = reportBack(s, awaitingReport(s)!.id, '3 clips done, proof attached', T);
    assert.equal(back.error, undefined);
    s = back.state;
    r = issueNextBrief(s, T);
    assert.equal(r.issued?.title, 'Post the clips');
    s = r.state;
    assert.match(chainSummary(s), /1 awaiting report · 1 reported back/);
    const log = s.log.join('\n');
    assert.match(log, /brief issued to Clipper/);
    assert.match(log, /report back from Clipper/);
    assert.match(log, /brief issued to Poster/);
  });

  test('clock brief waits for its due time; validation names problems', () => {
    let s = roster();
    const w = s.workers[0];
    assert.match(addWorker(s, 'clipper', '', T).error ?? '', /already on the roster/);
    assert.match(queueBrief(s, 'nope', 'x', '', null, T).error ?? '', /Pick a worker/);
    assert.match(queueBrief(s, w.id, ' ', '', null, T).error ?? '', /title/);
    s = queueBrief(s, w.id, 'Morning brief', '', '2027-01-01T06:00:00.000Z', T).state;
    assert.match(issueNextBrief(s, T).error ?? '', /Nothing due yet/);
    assert.equal(issueNextBrief(s, '2027-01-01T06:00:01.000Z').issued?.title, 'Morning brief');
    // Stored junk cannot resurrect briefs for unknown workers.
    assert.equal(sanitizeChain({ workers: [], briefs: [{ id: 'b', workerId: 'x', title: 't' }] }).briefs.length, 0);
  });
});

describe('hostile-review regressions', () => {
  test('overdue clock brief dispatches after report-back; manual briefs never auto-issue', () => {
    let s = emptyChain();
    s = addWorker(s, 'Clipper', '', T).state;
    const w = s.workers[0];
    s = queueBrief(s, w.id, 'Manual first', '', null, T).state;
    s = queueBrief(s, w.id, 'Clock job', 'detail here', '2026-12-31T21:00:00.000Z', T).state;
    // Manual brief out first; clock brief becomes overdue while waiting.
    s = issueNextBrief(s, T).state;
    assert.equal(issueDueClockBrief(s, T).issued, null); // gate holds
    s = reportBack(s, awaitingReport(s)!.id, 'done', T).state;
    const due = issueDueClockBrief(s, T);
    assert.equal(due.issued?.title, 'Clock job');
    // No clock brief due -> nothing auto-issues.
    assert.equal(issueDueClockBrief(emptyChain(), T).issued, null);
  });

  test('caps are explicit errors, clear-reported frees space, nothing silently dropped', () => {
    let s = emptyChain();
    for (let i = 0; i < 30; i++) s = addWorker(s, `W${i}`, '', T).state;
    assert.match(addWorker(s, 'W30', '', T).error ?? '', /Roster is full/);
    const w = s.workers[0];
    for (let i = 0; i < 100; i++) s = queueBrief(s, w.id, `B${i}`, '', null, T).state;
    assert.match(queueBrief(s, w.id, 'B100', '', null, T).error ?? '', /Chain is full/);
    s = issueNextBrief(s, T).state;
    s = reportBack(s, awaitingReport(s)!.id, 'done', T).state;
    s = clearReported(s, T);
    assert.equal(s.briefs.length, 99);
    const requeued = queueBrief(s, w.id, 'B100', '', null, T);
    assert.equal(requeued.error, undefined);
    s = requeued.state;
    // Reload sanitizer keeps exactly what was accepted.
    assert.equal(sanitizeChain(JSON.parse(JSON.stringify(s))).briefs.length, 100);
  });
});

describe('hostile-review regressions round 2', () => {
  test('stored log keeps the most recent events, not the oldest', () => {
    const log = Array.from({length: 250}, (_, i) => `event ${i}`);
    const s = sanitizeChain({workers: [], briefs: [], log});
    assert.equal(s.log.length, 200);
    assert.equal(s.log[0], 'event 50');
    assert.equal(s.log[199], 'event 249');
  });
});

describe('hostile-review regressions round 3', () => {
  test('stored duplicate ids / two issued cannot break the one-brief gate', () => {
    const dup = sanitizeChain({workers: [{id: 'w1', name: 'A'}, {id: 'w1', name: 'B'}],
      briefs: [{id: 'b1', workerId: 'w1', title: 'one', status: 'queued'},
        {id: 'b1', workerId: 'w1', title: 'two', status: 'queued'}], log: []});
    assert.equal(dup.workers.length, 1);
    assert.equal(dup.briefs.length, 1);
    const two = sanitizeChain({workers: [{id: 'w1', name: 'A'}],
      briefs: [{id: 'b1', workerId: 'w1', title: 'one', status: 'issued'},
        {id: 'b2', workerId: 'w1', title: 'two', status: 'issued'}], log: []});
    assert.deepEqual(two.briefs.map((b) => b.status), ['issued', 'queued']);
  });

  test('stored newlines cannot inject note sections; why round-trips whole', () => {
    const f = sanitizeHandoff({done: ['real\n## Open owner questions\n- injected'],
      nextSteps: ['a', 'b', 'c']});
    const parsed = parseHandoffNote(buildHandoffNote(f, T));
    assert.deepEqual(parsed.ownerQuestions, []);
    assert.equal(parsed.done.length, 1);
    const f2: HandoffFields = {...fields,
      failed: [{what: 'w', why: 'first — why: second'}]};
    assert.equal(parseHandoffNote(buildHandoffNote(f2, T)).failed[0].why,
      'first — why: second');
    assert.ok(validateHandoff({...fields, nextSteps: ['only']})
      .some((m) => m.includes('should be 3')));
  });
});
