import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  COLD_EMAIL_CHECKLIST, OUTREACH_DISCLAIMER, RUNNING_COST_LINES,
  SESSION_ONLY_WARNING, addLead, addOptOut, approve, buildDraft,
  costLedger, emptyState, isOptedOut, lintDraft, markSentByUser,
  loadOutreachState, outreachReceipt, recordDecisionMaker,
  recordSignal, reject,
  runningCosts, saveOutreachState, submitForApproval,
  type OutreachState,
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

test('P2-1 over-long draft refused before stage advances; rebuild unapproved', () => {
  let s = addLead(emptyState(), {
    id: 'l1', company: 'Acme Clinics', signal: '', decisionMaker: '',
    contact: 'ops@acme.example', lawfulBasis: '', quote});
  s = recordSignal(s, 'l1', 'opened a second branch in March');
  s = recordDecisionMaker(s, 'l1', 'Wanjiku, Operations Lead',
    'B2B legitimate interest');
  // >1200-char body must be refused at build time, not trap the lead.
  assert.throws(() => buildDraft(s, 'l1', 'A. Sender', 'x'.repeat(1300)),
    /1200/);
  assert.equal(s.leads[0].stage, 'decision_maker');
  assert.equal(s.leads[0].draftBody, '');
  // Shorter offer then builds fine — user was never trapped.
  s = buildDraft(s, 'l1', 'A. Sender', 'We fill weekday gaps.');
  assert.equal(s.leads[0].stage, 'drafted');
  // An unapproved draft can be rebuilt (drafted and pending alike).
  s = buildDraft(s, 'l1', 'A. Sender', 'A better, shorter offer line.');
  assert.match(s.leads[0].draftBody, /better, shorter/);
  s = submitForApproval(s, 'l1');
  s = buildDraft(s, 'l1', 'A. Sender', 'Rebuilt while pending approval.');
  assert.equal(s.leads[0].stage, 'drafted');
  assert.match(s.leads[0].draftBody, /Rebuilt while pending/);
  // Approved drafts cannot be silently rebuilt past the approval gate.
  s = approve(submitForApproval(s, 'l1'), 'l1', 'the user');
  assert.throws(() => buildDraft(s, 'l1', 'A. Sender', 'sneaky rewrite'),
    /needs stage decision_maker/);
});

test('P2-3 opt-out history touches only leads the new entry stops', () => {
  let s = seeded(); // l1 ops@acme.example, drafted
  s = addLead(s, {
    id: 'l2', company: 'Beta', signal: '', decisionMaker: '',
    contact: 'hi@beta.example', lawfulBasis: '', quote});
  s = addLead(s, {
    id: 'l3', company: 'Gamma', signal: '', decisionMaker: '',
    contact: 'yo@gamma.example', lawfulBasis: '', quote});
  s = reject(s, 'l3', 'not a fit');
  s = addOptOut(s, 'acme.example');
  const l1History = [...s.leads[0].history];
  assert.equal(s.leads[0].stage, 'opted_out');
  assert.equal(l1History.filter((h) => /opt-out honoured/.test(h)).length, 1);
  // A second, unrelated opt-out must not re-append to l1.
  s = addOptOut(s, 'beta.example');
  assert.equal(s.leads[1].stage, 'opted_out');
  assert.deepEqual(s.leads[0].history, l1History);
  // Re-adding an existing opt-out appends nothing anywhere.
  const before = s.leads.map((l) => [...l.history]);
  s = addOptOut(s, 'acme.example');
  assert.deepEqual(s.leads.map((l) => l.history), before);
  // Rejected lead matching a new opt-out keeps its stage and history;
  // the opt-out list itself still blocks any future lead.
  const l3History = [...s.leads[2].history];
  s = addOptOut(s, 'gamma.example');
  assert.equal(s.leads[2].stage, 'rejected');
  assert.deepEqual(s.leads[2].history, l3History);
  assert.equal(isOptedOut(s, 'yo@gamma.example'), true);
});

test('P2-2 save failure is surfaced, opt-out still honoured in-session', () => {
  const s = addOptOut(emptyState(), 'blocked.example');
  const throwing = {setItem: () => { throw new Error('quota'); }};
  const failed = saveOutreachState(throwing, s);
  assert.equal(failed.saved, false);
  assert.match(failed.warning, /session only/i);
  assert.match(SESSION_ONLY_WARNING, /opt-out/i);
  // Persistence failed, but the in-session state still honours it.
  assert.equal(isOptedOut(s, 'anyone@blocked.example'), true);
  const store = new Map<string, string>();
  const ok = saveOutreachState(
    {setItem: (k: string, v: string) => { store.set(k, v); }}, s);
  assert.equal(ok.saved, true);
  assert.equal(ok.warning, '');
  assert.match([...store.values()][0], /blocked\.example/);
});

test('P2-1b long recorded signal/company cannot trap the lead', () => {
  let s = addLead(emptyState(), {
    id: 'big', company: 'C'.repeat(300), signal: '',
    decisionMaker: '', contact: 'ops@big.example', lawfulBasis: '',
    quote});
  s = recordSignal(s, 'big', `opened ${'a very long signal '.repeat(80)}`);
  s = recordDecisionMaker(s, 'big', `${'N'.repeat(200)}, Owner`, 'basis');
  s = buildDraft(s, 'big', 'A. Sender', 'Short offer.');
  assert.equal(s.leads[0].stage, 'drafted');
  assert.equal(lintDraft(s.leads[0]).ok, true);
});

test('P2-2b unreadable saved state reported, never silently wiped', () => {
  assert.equal(loadOutreachState({getItem: () => null}).loadFailed, false);
  assert.equal(loadOutreachState({getItem: () => '{corrupt'}).loadFailed,
    true);
  assert.equal(loadOutreachState(
    {getItem: () => { throw new Error('blocked'); }}).loadFailed, true);
  const good = loadOutreachState({getItem: () =>
    JSON.stringify({leads: [], optOuts: ['x.example']})});
  assert.equal(good.loadFailed, false);
  assert.deepEqual(good.state.optOuts, ['x.example']);
});
