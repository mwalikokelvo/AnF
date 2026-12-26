import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTOR_REGISTRY, advanceLead, approveAction, approveBatch, cadenceFor,
  communityLeadMatch, connectorById, connectorsByWave, detectForgotten,
  draftFollowUp, eventJobFires, executeApproved, findOpenSlots, jobDue,
  evaluateJobs, meetingPrep, mineHistory, morningDigest, owedRanking, parseApproval,
  parseJobSpec, quoteDraft, scopeCheck, sharePageMarkdown, exampleAdapter, connectorRegistryLines,
  exampleRecords, watchDeskReceipt, type DraftAction,
} from '../src/workspace/watch-desk.js';

const NOW = '2026-12-24T08:00:00Z';
const records = exampleRecords(NOW);
const findings = detectForgotten(records, NOW);

describe('watch desk', () => {
  test('registry covers 50+ connectors in waves with read/change verbs and named walls', () => {
    assert.ok(CONNECTOR_REGISTRY.length >= 50, `${CONNECTOR_REGISTRY.length}`);
    for (const w of [1, 2, 3, 4]) assert.ok(connectorsByWave(w).length > 0);
    assert.ok(connectorById('whatsapp')!.wall!.includes('Business'));
    assert.ok(connectorById('imessage')!.wall!.includes('No Apple'));
    assert.ok(connectorById('quickbooks')!.change.some((v) => v.includes('mark paid')));
    assert.deepEqual(connectorById('bank-cards')!.change, []); // read-only money
    const ids = new Set(CONNECTOR_REGISTRY.map((s) => s.id));
    assert.equal(ids.size, CONNECTOR_REGISTRY.length);
  });

  test('forgotten detection: unanswered, quiet, overdue, renewal, promise, conflict', () => {
    const kinds = new Set(findings.map((f) => f.kind));
    for (const k of ['unanswered', 'quiet-thread', 'cold-lead', 'overdue-payment',
      'late-deposit', 'renewal-soon', 'open-promise', 'stale-commitment',
      'calendar-conflict', 'unanswered-review']) assert.ok(kinds.has(k as never), k);
    assert.ok(findings[0].score >= findings[findings.length - 1].score);
    // suppressions ("stop bringing this up") are honoured
    const quiet = detectForgotten(records, NOW, undefined, ['syn-thread-1']);
    assert.ok(!quiet.some((f) => f.recordId === 'syn-thread-1'));
  });

  test('morning digest is capped, ranked, counts omitted, names partial data', () => {
    const d = morningDigest(findings, 3, 2);
    assert.equal(d.shown, 3);
    assert.equal(d.omitted, findings.length - 3);
    assert.match(d.partialNote!, /Partial picture: 2 of/);
    assert.match(morningDigest(findings, 20).lines.join('\n'), /copy-paste only/);
  });

  test('draft in voice follows cadence and avoid-words', () => {
    assert.equal(cadenceFor(1), 'first');
    assert.equal(cadenceFor(5), 'nudge');
    assert.equal(cadenceFor(9), 'close-loop');
    const f = findings.find((x) => x.recordId === 'syn-thread-2')!;
    const draft = draftFollowUp(f, { formality: 'warm', signOff: 'With thanks', avoidWords: ['quiet'], maxSentences: 4 });
    assert.match(draft, /Hi Ben,/);
    assert.match(draft, /close this out/);
    assert.match(draft, /With thanks/);
    assert.ok(!/quiet/i.test(draft));
    const school = findings.find((x) => x.recordId === 'syn-school-1')!;
    assert.match(draftFollowUp(school), /Sorry for the slow reply/);
    assert.ok(!draftFollowUp(school).includes('Waiting on your reply'));
    const past = records.map((r) => r.kind === 'event'
      ? { ...r, dueAt: '2026-12-01T10:00:00Z', endsAt: '2026-12-01T11:00:00Z' } : r);
    assert.ok(!detectForgotten(past, NOW).some((x) => x.kind === 'calendar-conflict'));
  });

  test('approval: thumbs-up, short text, voice transcript; unclear never approves', () => {
    assert.equal(parseApproval('👍'), 'approve');
    assert.equal(parseApproval('yes'), 'approve');
    assert.equal(parseApproval('send it'), 'approve');
    assert.equal(parseApproval('no'), 'reject');
    assert.equal(parseApproval('edit it shorter'), 'edit');
    assert.equal(parseApproval('maybe later'), 'unclear');
  });

  test('exact-action binding: edited text invalidates approval; school email copy-paste only', async () => {
    const action: DraftAction = {
      id: 'a1', recordId: 'syn-thread-1', connectorId: 'gmail', verb: 'send message',
      to: 'Ada Example', text: 'Hi Ada, following up.', schoolEmail: false,
    };
    const approved = approveAction(action, '👍', 'thumbs-up');
    assert.equal(approved.ok, true);
    const adapter = exampleAdapter('gmail', records);
    const sent = await executeApproved(adapter, approved.action!);
    assert.equal(sent.ok, true);
    assert.match(sent.receipt!, /example:gmail:a1/);
    const tampered = { ...approved.action!, text: 'Different text entirely.' };
    assert.equal((await executeApproved(adapter, tampered)).ok, false);
    const unflagged = { ...approveAction({ ...action, id: 'a3', schoolEmail: true }, 'yes').action!, schoolEmail: false };
    assert.equal((await executeApproved(adapter, unflagged)).ok, false);
    const pay = approveAction({ ...action, id: 'a4', connectorId: 'bank-cards', verb: 'pay' }, 'yes').action!;
    assert.equal((await executeApproved(exampleAdapter('bank-cards', []), pay)).ok, false);
    const school = approveAction({ ...action, id: 'a2', schoolEmail: true }, 'yes').action!;
    const res = await executeApproved(adapter, school);
    assert.equal(res.copyPaste, action.text);
    assert.equal(res.receipt, undefined);
    assert.equal(approveAction(action, 'maybe').ok, false);
  });

  test('batch approval approves exactly the named set', () => {
    const mk = (id: string): DraftAction => ({
      id, recordId: id, connectorId: 'gmail', verb: 'send message', to: 'X', text: 'Hi', schoolEmail: false,
    });
    assert.equal(approveBatch([mk('a'), mk('b')], 'send both').length, 2);
    assert.equal(approveBatch([mk('a')], 'maybe').length, 0);
  });

  test('jobs: plain-language spec, schedule due, event rule, autonomy dial', () => {
    const job = parseJobSpec('Monday 08:00 unanswered list')!;
    assert.deepEqual(job.weekdays, [1]);
    assert.equal(job.time, '08:00');
    assert.equal(job.autonomy, 'approve-each');
    assert.equal(parseJobSpec('daily 07:30 digest, unattended just report')!.autonomy, 'unattended-report');
    const monday = new Date(2026, 11, 28, 9, 0).toISOString(); // local Monday 09:00
    assert.equal(jobDue(job, monday), true);
    assert.equal(jobDue(job, monday, new Date(2026, 11, 28, 8, 30).toISOString()), false);
    assert.equal(jobDue(job, new Date(2026, 11, 29, 9, 0).toISOString()), false); // Tuesday
    const alert = parseJobSpec('tell me when a deposit is late')!;
    assert.equal(eventJobFires(alert, findings), true);
    const leadJob = parseJobSpec('tell me when a new lead arrives')!;
    assert.equal(eventJobFires(leadJob, findings, records, NOW), false); // example lead is 3 days old
    const fresh = [{ ...records.find((r) => r.kind === 'lead')!, updatedAt: '2026-12-24T07:00:00Z' }];
    assert.equal(eventJobFires(leadJob, [], fresh, NOW), true);
    const firedAlert = evaluateJobs([alert], findings, records, NOW);
    assert.equal(firedAlert.length, 1);
    assert.match(firedAlert[0].report, /Event deposit/);
    assert.equal(evaluateJobs([alert], findings, records, NOW,
      { [alert.id]: firedAlert[0].handledIds!.join(',') }).length, 0); // unchanged: no repeat
    const leadReport = evaluateJobs([leadJob], [], fresh, NOW);
    assert.match(leadReport[0].report, /spring event/);
    assert.equal(parseJobSpec('whenever'), null);
    assert.equal(parseJobSpec('daily 24:00 unanswered list'), null);
    assert.equal(parseJobSpec('daily 09:90 unanswered list'), null);
    assert.notEqual(parseJobSpec('daily 08:00 unanswered list')!.id, parseJobSpec('daily 09:00 unanswered list')!.id);
  });

  test('lead pipeline moves one step; quote totals; scope check flags uncovered', () => {
    assert.equal(advanceLead('inquiry', 'quoted').ok, true);
    assert.equal(advanceLead('inquiry', 'contract').ok, false);
    assert.equal(advanceLead('proposal', 'lost').stage, 'lost');
    const q = quoteDraft('Ada Example', [{ label: 'Hall hire', qty: 2, unitCents: 5000 }], '50% deposit');
    assert.match(q, /Total: \$100\.00/);
    const scoped = scopeCheck(['hall hire', 'catering'], ['extra catering for 20', 'fireworks display']);
    assert.equal(scoped[0].coveredBy, 'catering');
    assert.equal(scoped[1].coveredBy, undefined);
  });

  test('owed ranking, open slots, meeting prep, mining, community match', () => {
    const owed = owedRanking(records, NOW);
    assert.equal(owed[0].recordId, 'syn-invoice-1'); // largest first
    const slots = findOpenSlots(records, NOW, 60);
    assert.ok(slots.includes('09:00'));
    assert.ok(!slots.includes('10:00')); // busy/conflict block
    const overnight = [{ id: 'e9', connectorId: 'google-calendar', kind: 'event' as const, title: 'Overnight', party: 'X', updatedAt: NOW, dueAt: '2026-12-23T23:00:00Z', endsAt: '2026-12-24T11:00:00Z', status: 'open' as const }];
    assert.ok(!findOpenSlots(overnight, NOW, 60).includes('09:00'));
    const cancelled = [{ ...overnight[0], dueAt: '2026-12-24T09:00:00Z', endsAt: '2026-12-24T17:00:00Z', status: 'cancelled' as const }];
    assert.ok(findOpenSlots(cancelled, NOW, 60).includes('09:00'));
    assert.match(meetingPrep(records, NOW).join('\n'), /Site visit/);
    assert.equal(mineHistory(records, 'spring event').length, 1);
    const matched = communityLeadMatch(
      [{ id: 'p1', text: 'Looking for a hall hire recommendation', group: 'Neighbours' },
       { id: 'p2', text: 'Nice weather today', group: 'Neighbours' }],
      ['hall hire']);
    assert.deepEqual(matched, [{ postId: 'p1', group: 'Neighbours', matched: 'hall hire' }]);
  });

  test('receipt + share page are local, honest, and send nothing', () => {
    const job = parseJobSpec('Monday 08:00 unanswered list')!;
    const receipt = watchDeskReceipt(findings, morningDigest(findings, 7, 3), [job], '2026-12-24');
    assert.match(receipt, /nothing is exported anywhere else/);
    assert.match(receipt, /Nothing was sent/);
    assert.match(receipt, /none connected in this panel/);
    assert.ok(!receipt.includes('Example data — not connected. The records below'));
    const exampleReceipt = watchDeskReceipt(findings, morningDigest(findings, 7, 0), [job], '2026-12-24', { example: true });
    assert.match(exampleReceipt, /Example data — not connected/);
    assert.match(exampleReceipt, /0 of \d+ connectors connected/);
    // Registry is a catalogue: every entry not-connected, wall named.
    assert.ok(CONNECTOR_REGISTRY.every((c) => c.status === 'not-connected' && !!c.wall));
    assert.match(connectorRegistryLines().join('\n'), /WhatsApp — not connected \(wall:/);
    assert.ok(records.every((r) => r.title.startsWith('Example: ')));
    assert.match(sharePageMarkdown('Recap', [{ heading: 'Next', lines: ['Send quote'] }]), /Made locally/);
  });
});

describe('watch desk blockers: approval, slots, secrets, local due day', () => {
  test('plain yes never batch-approves; zero-duration slots terminate empty', () => {
    const mk = (id: string): DraftAction => ({
      id, recordId: id, connectorId: 'gmail', verb: 'send message', to: 'X', text: 'Hi', schoolEmail: false,
    });
    assert.equal(approveBatch([mk('a'), mk('b')], 'yes').length, 0);
    assert.equal(approveBatch([mk('a'), mk('b')], 'send all').length, 2);
    assert.deepEqual(findOpenSlots(records, NOW, 0), []);
    assert.deepEqual(findOpenSlots(records, NOW, -30), []);
    assert.throws(() => quoteDraft('X', [{ label: 'y', qty: -1, unitCents: 100 }], 'terms'), /no total was invented/);
  });

  test('adapter failure or empty receipt is never claimed sent', async () => {
    const action: DraftAction = {
      id: 'a9', recordId: 'r9', connectorId: 'gmail', verb: 'send message',
      to: 'Ada Example', text: 'Hi', schoolEmail: false,
    };
    const approved = approveAction(action, 'yes').action!;
    const throwing = { connectorId: 'gmail', fetchRecords: async () => [], perform: async () => { throw new Error('boom'); } };
    assert.equal((await executeApproved(throwing, approved)).ok, false);
    const empty = { connectorId: 'gmail', fetchRecords: async () => [], perform: async () => ({ receipt: '' }) };
    const res = await executeApproved(empty, approved);
    assert.equal(res.ok, false);
    assert.match(res.reason, /no send is claimed/);
  });

  test('date-only due today is not overdue late in the local day; conflicts dedupe; secrets redacted', () => {
    const todayLocal = new Date(); todayLocal.setHours(23, 30, 0, 0);
    const due = [todayLocal.getFullYear(), String(todayLocal.getMonth() + 1).padStart(2, '0'),
      String(todayLocal.getDate()).padStart(2, '0')].join('-');
    const task = [{
      id: 't1', connectorId: 'local-notes', kind: 'task' as const,
      title: 'Submit password=hunter2secret', party: 'Project',
      updatedAt: todayLocal.toISOString(), dueAt: `${due}T00:00:00Z`, dueDateOnly: true,
      status: 'open' as const, ageKnown: false,
    }];
    assert.deepEqual(detectForgotten(task, todayLocal.toISOString()), []);
    const ev = (id: string, title: string) => ({
      id, connectorId: 'google-calendar', kind: 'event' as const, title, party: 'X',
      updatedAt: NOW, dueAt: '2026-12-24T10:00:00Z', endsAt: '2026-12-24T11:00:00Z', status: 'open' as const,
    });
    const conflicts = detectForgotten([ev('e1', 'A'), ev('e2', 'B'), ev('e3', 'C')], NOW)
      .filter((f) => f.kind === 'calendar-conflict');
    assert.equal(conflicts.length, 3, 'one finding per event, not per pair');
    const digest = morningDigest([{
      recordId: 't1', kind: 'overdue-follow-up', title: 'Pay api_key=supersecretvalue',
      party: 'Project\n## Injected', connectorId: 'local-notes', ageDays: 1,
      schoolEmail: false, score: 1, why: 'overdue',
    }], 7, 0);
    assert.ok(!digest.lines[0].includes('supersecretvalue'));
    assert.ok(!digest.lines[0].includes('\n'));
  });
});
