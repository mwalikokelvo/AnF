import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  VoiceTriageSession, draftReply, isSchoolAddress, rankInbox,
  spokenSummary, syntheticInbox, type ReplyDraft,
} from '../src/workspace/voice-triage.js';

const NOW = Date.UTC(2026, 11, 31, 15, 0, 0);

test('seeded inbox of 10 triages in priority order, bulk last', () => {
  const ranked = rankInbox(syntheticInbox(NOW), NOW);
  assert.equal(ranked.length, 10);
  assert.equal(ranked[0].message.id, 'm1'); // deadline today + reply waiting
  assert.equal(ranked[1].message.id, 'm2'); // school, deadline this week
  const ids = ranked.map((r) => r.message.id);
  assert.ok(ids.indexOf('m6') > ids.indexOf('m3'), 'digest below real mail');
  assert.ok(ids.indexOf('m7') >= 8, 'sale at the bottom');
  for (const r of ranked) assert.ok(r.why.length > 0, 'every item says why');
});

test('spoken summary is short, names sender + why, queues long mail to screen', () => {
  const ranked = rankInbox(syntheticInbox(NOW), NOW);
  const spoken = spokenSummary(ranked);
  assert.match(spoken, /10 messages, in priority order/);
  assert.match(spoken, /Parish Office/);
  assert.match(spoken, /queued to your screen/);
  assert.ok(!spoken.includes('x'.repeat(50)), 'long body never read aloud');
  assert.equal(ranked.find((r) => r.message.id === 'm5')!.queueToScreen, true);
});

test('intent "tell them two days" drafts a polite reply with readback', () => {
  const msg = syntheticInbox(NOW)[0];
  const draft = draftReply(msg, 'tell them two days');
  assert.match(draft.body, /Could I have two days\?/);
  assert.equal(draft.subject, `Re: ${msg.subject}`);
  assert.match(draft.readback, /Say "send it"/);
  assert.throws(() => draftReply(msg, '  '), /Dictate an intent/);
});

test('no send without the confirm phrase (negative paths)', async () => {
  const sent: ReplyDraft[] = [];
  const s = new VoiceTriageSession(syntheticInbox(NOW), (d) => { sent.push(d); }, () => NOW);
  s.dictateIntent('m1', 'tell them two days');
  for (const phrase of ['yes', 'okay', 'sounds good', 'send', 'send it tomorrow', '']) {
    const r = await s.hear(phrase);
    assert.equal(r.kind, 'waiting', `"${phrase}" must not send`);
  }
  assert.equal(sent.length, 0);
  const ok = await s.hear('Send it.');
  assert.equal(ok.kind, 'sent');
  assert.equal(sent.length, 1);
  if (ok.kind === 'sent') {
    assert.equal(ok.receipt.toAddress, 'office@example-parish.org');
    assert.equal(ok.receipt.at, new Date(NOW).toISOString());
    assert.equal(ok.receipt.draftOnly, false);
  }
  // Draft consumed: a second confirm sends nothing more.
  assert.equal((await s.hear('send it')).kind, 'waiting');
  assert.equal(sent.length, 1);
});

test('cancel drops the draft, nothing sent', async () => {
  const sent: ReplyDraft[] = [];
  const s = new VoiceTriageSession(syntheticInbox(NOW), (d) => { sent.push(d); }, () => NOW);
  s.dictateIntent('m3', 'yes Thursday works');
  assert.equal((await s.hear("don't send")).kind, 'cancelled');
  assert.equal(sent.length, 0);
  assert.equal(s.pendingDraft, null);
});

test('school mail is draft-only even on explicit confirm', async () => {
  const sent: ReplyDraft[] = [];
  const s = new VoiceTriageSession(syntheticInbox(NOW), (d) => { sent.push(d); }, () => NOW);
  const draft = s.dictateIntent('m2', 'tell them two days');
  assert.equal(draft.school, true);
  assert.match(draft.readback, /will not be sent/);
  const r = await s.hear('send it');
  assert.equal(r.kind, 'draft-only');
  assert.equal(sent.length, 0, 'sender never called for school mail');
  if (r.kind === 'draft-only') assert.equal(r.receipt.draftOnly, true);
});

test('school detection: school domain and .edu, not lookalikes', () => {
  assert.equal(isSchoolAddress('a@saintmeinrad.edu'), true);
  assert.equal(isSchoolAddress('a@mail.saintmeinrad.edu'), true);
  assert.equal(isSchoolAddress('a@other.edu'), true);
  assert.equal(isSchoolAddress('a@saintmeinrad.edu.evil.com'), false);
  assert.equal(isSchoolAddress('a@example.com'), false);
  assert.equal(isSchoolAddress('not-an-address'), false);
});

test('trailing-dot school address cannot bypass draft-only', async () => {
  assert.equal(isSchoolAddress('a@saintmeinrad.edu.'), true);
  assert.equal(isSchoolAddress('a@mail.saintmeinrad.edu.'), true);
  assert.equal(isSchoolAddress('a@other.edu.'), true);
  assert.equal(isSchoolAddress('a@saintmeinrad.edu.evil.com.'), false);
  const sent: ReplyDraft[] = [];
  const msgs = syntheticInbox(NOW).map((m) =>
    m.id === 'm2' ? {...m, fromAddress: 'registrar@saintmeinrad.edu.'} : m);
  const s = new VoiceTriageSession(msgs, (d) => { sent.push(d); }, () => NOW);
  assert.equal(s.dictateIntent('m2', 'tell them two days').school, true);
  assert.equal((await s.hear('send it')).kind, 'draft-only');
  assert.equal(sent.length, 0);
});

test('confirm phrases are exactly the worded set', async () => {
  const sent: ReplyDraft[] = [];
  const s = new VoiceTriageSession(syntheticInbox(NOW), (d) => { sent.push(d); }, () => NOW);
  s.dictateIntent('m1', 'tell them two days');
  for (const phrase of ['send now', 'confirm send', 'send the draft', 'go ahead and send']) {
    assert.equal((await s.hear(phrase)).kind, 'waiting', `"${phrase}" is not a confirm phrase`);
  }
  assert.equal(sent.length, 0);
  assert.equal((await s.hear('Yes, send it')).kind, 'sent');
  assert.equal(sent.length, 1);
});

test('sender throw: no receipt, draft kept, retry can send', async () => {
  let fail = true;
  const sent: ReplyDraft[] = [];
  const s = new VoiceTriageSession(syntheticInbox(NOW), (d) => {
    if (fail) throw new Error('mailbox offline');
    sent.push(d);
  }, () => NOW);
  s.dictateIntent('m1', 'tell them two days');
  const r = await s.hear('send it');
  assert.equal(r.kind, 'waiting');
  assert.match(r.spoken, /Send failed \(mailbox offline\)/);
  assert.equal(s.receipts.length, 0, 'no receipt for a failed send');
  assert.ok(s.pendingDraft, 'draft kept for retry');
  fail = false;
  assert.equal((await s.hear('send it')).kind, 'sent');
  assert.equal(sent.length, 1);
  assert.equal(s.receipts.length, 1);
});

test('copy still works after school draft-only confirm', async () => {
  const s = new VoiceTriageSession(syntheticInbox(NOW), () => {}, () => NOW);
  const draft = s.dictateIntent('m2', 'tell them two days');
  assert.equal((await s.hear('send it')).kind, 'draft-only');
  assert.equal(s.pendingDraft, null);
  assert.equal(s.copyableDraft, draft, 'draft remains copyable for paste');
  // A second confirm does not duplicate the draft-only receipt.
  assert.equal((await s.hear('send it')).kind, 'waiting');
  assert.equal(s.receipts.length, 1);
});

test('negated duration never becomes the request', () => {
  const msg = syntheticInbox(NOW)[0];
  assert.match(draftReply(msg, 'tell them not two days, three days').body,
    /Could I have three days\?/);
  const declined = draftReply(msg, "tell them don't ask for two days");
  assert.ok(!/Could I have two days/.test(declined.body),
    'negated two days must not be requested');
  assert.match(draftReply(msg, 'tell them two days').body,
    /Could I have two days\?/);
});

test('mic is local-only guarded in the panel source', async () => {
  const {readFileSync} = await import('node:fs');
  const panel = readFileSync(
    new URL('../src/workspace/voice-triage-panel.ts', import.meta.url), 'utf8');
  assert.match(panel, /processLocally = true/);
  assert.match(panel, /no cloud fallback/);
  assert.match(panel, /would send mic audio to a cloud service, so AnF will not listen/);
});
