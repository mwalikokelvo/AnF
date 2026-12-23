import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { MeetingCopilot, suggestWhatToSay, redactSecrets } from '../src/workspace/meeting-copilot.js';

const start = (c: MeetingCopilot) => c.start({ consentConfirmed: true, participantsInformed: true, now: new Date('2026-12-23T15:00:00Z') });

describe('consent-first meeting copilot', () => {
  test('refuses to start without consent or without telling the room', () => {
    const c = new MeetingCopilot();
    assert.throws(() => c.start({ consentConfirmed: false, participantsInformed: true }), /Consent not confirmed/);
    assert.throws(() => c.start({ consentConfirmed: true, participantsInformed: false }), /no covert listening/);
    assert.equal(c.state, 'idle');
    assert.match(c.indicator(), /Off/);
  });

  test('listening is always visibly indicated; paused refuses and keeps nothing', () => {
    const c = new MeetingCopilot();
    start(c);
    assert.match(c.indicator(), /Listening/);
    c.addLine('Ana', 'Can we ship by Friday?');
    c.pause();
    assert.match(c.indicator(), /Paused/);
    assert.throws(() => c.addLine('Ana', 'secret aside'), /refused/);
    assert.equal(c.transcript().length, 1);
    c.resume();
    c.addLine('Ben', 'I will prepare the summary.');
    assert.equal(c.transcript().length, 2);
  });

  test('delete wipes transcript and consent; save needs a session', () => {
    const c = new MeetingCopilot();
    assert.throws(() => c.toMarkdown(), /No session/);
    start(c);
    c.addLine('Ana', 'We need to decide today.');
    c.end();
    assert.match(c.toMarkdown(), /everyone informed; local only/);
    c.deleteSession();
    assert.equal(c.state, 'idle');
    assert.equal(c.transcript().length, 0);
    assert.equal(c.consent, null);
  });

  test('credential-looking text is redacted before it is kept', () => {
    const c = new MeetingCopilot();
    start(c);
    const line = c.addLine('Ana', 'the key is sk-abcdefghijklmnop1234 ok');
    assert.ok(!line.text.includes('sk-abcdefghijklmnop1234'));
    assert.match(redactSecrets('Bearer abcdefghijklmnop'), /\[redacted\]/);
  });

  test('question earns answer/clarify/honest-unknown cards, never invented facts', () => {
    const cards = suggestWhatToSay([{ speaker: 'Ana', text: 'When will the report be ready?', at: '2026-12-23T15:00:00Z' }]);
    assert.deepEqual(cards.map((c) => c.kind).slice(0, 3), ['Answer', 'Clarify', 'Buy time honestly']);
    assert.ok(cards.every((c) => c.say.includes('[')), 'facts stay bracketed for the user');
  });

  test('decision, deadline, concern and action cues each surface a card', () => {
    const at = '2026-12-23T15:00:00Z';
    const kinds = suggestWhatToSay([
      { speaker: 'Ana', text: 'We must decide which option to approve.', at },
      { speaker: 'Ben', text: 'But I am worried about the risk.', at },
      { speaker: 'Ana', text: 'Deadline is due by Friday, I will send it.', at },
    ]).map((c) => c.kind);
    for (const k of ['Decide', 'Commit', 'Acknowledge', 'Next step']) assert.ok(kinds.includes(k), k);
  });

  test('ended session cannot be silently wiped by starting again; newlines cannot break saved notes', () => {
    const c = new MeetingCopilot();
    start(c);
    c.addLine('Ana\n# Forged', 'hello\n## Forged heading');
    c.end();
    assert.throws(() => start(c), /save or delete/);
    const md = c.toMarkdown();
    assert.ok(!md.includes('\n## Forged heading'));
    assert.match(redactSecrets('password=hunter2secret'), /\[redacted\]/);
  });

  test('empty transcript opens with the goal; double start refused', () => {
    const [open] = suggestWhatToSay([], 'agree the budget');
    assert.match(open.say, /agree the budget/);
    const c = new MeetingCopilot();
    start(c);
    assert.throws(() => start(c), /already running/);
  });
});
