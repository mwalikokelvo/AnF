import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  COLD_EMAIL_CHECKLIST, OUTREACH_DISCLAIMER, RUNNING_COST_LINES,
  addLead, addOptOut, approve, buildDraft, costLedger, emptyState,
  isOptedOut, lintDraft, markSentByUser, outreachReceipt,
  recordDecisionMaker, recordSignal, reject, runningCosts,
  submitForApproval, type OutreachState,
} from '../../shared/domain/outreach-desk';

const quote = {provider: 'manual web search', estCost: 0,
  currency: 'USD', confirmed: false};

function seeded(): OutreachState {
  let s = addLead(emptyState(), {
    id: 'l1', company: 'Acme Clinics', signal: '', decisionMaker: '',
    contact: 'ops@acme.example', lawfulBasis: '', quote});
  s = recordSignal(s, 'l1', 'opened a second branch in March');
  s = recordDecisionMaker(s, 'l1', 'Wanjiku, Operations Lead',
    'B2B legitimate interest: role-relevant, one note, opt-out given');
  s = buildDraft(s, 'l1', 'A. Sender',
    'We help clinics fill weekday appointment gaps.');
  return s;
}

test('full pipeline: find->signal->decision-maker->draft->approve->sent mark', () => {
  let s = seeded();
  assert.equal(s.leads[0].stage, 'drafted');
  assert.match(s.leads[0].draftBody, /second branch/);
  assert.match(s.leads[0].draftBody, /opt out/i);
  s = submitForApproval(s, 'l1');
  s = approve(s, 'l1', 'the user');
  assert.equal(s.leads[0].approvedBy, 'the user');
  s = markSentByUser(s, 'l1');
  assert.equal(s.leads[0].stage, 'sent');
  assert.match(s.leads[0].history.join('\n'), /desk sent nothing/);
});

test('approval gate: nothing sends without recorded human approval', () => {
  const s = seeded();
  assert.throws(() => markSentByUser(s, 'l1'), /needs stage approved/);
  assert.throws(() => approve(s, 'l1', 'the user'),
    /needs stage pending_approval/);
  const pending = submitForApproval(s, 'l1');
  assert.throws(() => approve(pending, 'l1', '  '), /approver required/);
  assert.throws(() => markSentByUser(pending, 'l1'),
    /needs stage approved/);
});

test('pipeline order enforced; signal, decision-maker, basis required', () => {
  let s = addLead(emptyState(), {
    id: 'a', company: 'Beta', signal: '', decisionMaker: '',
    contact: 'hi@beta.example', lawfulBasis: '', quote});
  assert.throws(() => buildDraft(s, 'a', 'S', 'offer'),
    /needs stage decision_maker/);
  assert.throws(() => recordSignal(s, 'a', ' '), /signal required/);
  s = recordSignal(s, 'a', 'hiring two technicians');
  assert.throws(() => recordDecisionMaker(s, 'a', '', 'basis'),
    /decision-maker/);
  assert.throws(() => recordDecisionMaker(s, 'a', 'Jo, Owner', ''),
    /lawful basis/);
});

test('cost shown before paid search: unconfirmed paid quote refused', () => {
  assert.throws(() => addLead(emptyState(), {
    id: 'p', company: 'Paid Co', signal: '', decisionMaker: '',
    contact: 'x@paid.example', lawfulBasis: '',
    quote: {provider: 'lead provider', estCost: 12, currency: 'USD',
      confirmed: false}}), /cost shown before search/);
  const s = addLead(emptyState(), {
    id: 'p', company: 'Paid Co', signal: '', decisionMaker: '',
    contact: 'x@paid.example', lawfulBasis: '',
    quote: {provider: 'lead provider', estCost: 12, currency: 'USD',
      confirmed: true}});
  assert.match(s.leads[0].history[0], /confirmed before search/);
  const ledger = costLedger(s);
  assert.equal(ledger.paidSearches, 1);
  assert.equal(ledger.byCurrency.USD, 12);
});

test('opt-out honoured at add, draft, approval and after approval', () => {
  let s = addOptOut(emptyState(), 'blocked.example');
  assert.equal(isOptedOut(s, 'anyone@blocked.example'), true);
  assert.throws(() => addLead(s, {
    id: 'b', company: 'Blocked', signal: '', decisionMaker: '',
    contact: 'anyone@blocked.example', lawfulBasis: '', quote}),
    /opt-out list/);
  // Opt-out arriving after approval still blocks the send mark.
  let t = approve(submitForApproval(seeded(), 'l1'), 'l1', 'the user');
  t = addOptOut(t, 'ops@acme.example');
  assert.equal(t.leads[0].stage, 'opted_out');
  assert.throws(() => markSentByUser(t, 'l1'), /needs stage approved/);
  assert.throws(() => addOptOut(emptyState(), 'not-an-address'),
    /email address or a domain/);
});

test('draft lint bites: fake Re:, missing opt-out, placeholder, no signal', () => {
  const s = seeded();
  const good = s.leads[0];
  assert.equal(lintDraft(good).ok, true);
  assert.match(lintDraft({...good, draftSubject: 'Re: hello'})
    .problems.join(), /fake a reply/);
  assert.match(lintDraft({...good,
    draftBody: good.draftBody.replace(/opt out/i, 'unsubscribe-ish')})
    .problems.join(), /opt-out line/);
  assert.match(lintDraft({...good, draftBody: 'Hi {{name}} — opt out'})
    .problems.join(), /placeholder/);
  assert.match(lintDraft({...good,
    draftBody: 'Generic pitch. — S\nReply "opt out".'})
    .problems.join(), /recorded signal/);
});

test('duplicate live contact refused (no double-send)', () => {
  const s = seeded();
  assert.throws(() => addLead(s, {
    id: 'l2', company: 'Acme Again', signal: '', decisionMaker: '',
    contact: 'OPS@acme.example', lawfulBasis: '', quote}),
    /already has a live lead/);
});

test('reject, running costs, checklist and receipt honesty', () => {
  const s = reject(seeded(), 'l1', 'not a fit');
  assert.equal(s.leads[0].stage, 'rejected');
  const costs = runningCosts([20, 6, 1, 0, 5]);
  assert.equal(costs.monthly, 32);
  assert.equal(costs.yearly, 384);
  assert.equal(costs.lines.length, RUNNING_COST_LINES.length);
  assert.match(costs.note, /paid model plan, mailbox and domain/);
  assert.throws(() => runningCosts([1, 2]), /expected 5/);
  assert.throws(() => runningCosts([20, -1, 1, 0, 5]), />= 0/);
  assert.ok(COLD_EMAIL_CHECKLIST.length >= 5);
  assert.match(JSON.stringify(COLD_EMAIL_CHECKLIST), /CAN-SPAM/);
  assert.match(JSON.stringify(COLD_EMAIL_CHECKLIST), /CASL/);
  assert.match(OUTREACH_DISCLAIMER, /sends nothing/);
  assert.match(OUTREACH_DISCLAIMER, /NOT legal advice/);
  const receipt = outreachReceipt(approve(
    submitForApproval(seeded(), 'l1'), 'l1', 'the user'));
  assert.match(receipt, /desk sent nothing/);
  assert.match(receipt, /approved by: the user/);
  assert.match(outreachReceipt(seeded()),
    /nobody — not sendable/);
});
