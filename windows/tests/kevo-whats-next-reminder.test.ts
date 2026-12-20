import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isBareWhatsNext, nextReminder, formatNextReminderReply, formatQueueAddReply } from '../src/workspace/jarvis/voice/kevo-queue';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

const at = (h: number, m = 0, dayOffset = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d.getTime(); };

describe('bare "what\'s next" (user approved, Dec 13, 2026)', () => {
  it('knows a bare "what\'s next" from one that names the queue or the song', () => {
    for (const q of ["what's next", 'what is next?', "what's up next", 'Kevo, what\u2019s next please'.replace('\u2019', "'")]) assert.equal(isBareWhatsNext(q), true, q);
    for (const q of ["what's next in the queue", 'what is playing after this', "what's in the queue", "what's next on my calendar"]) assert.equal(isBareWhatsNext(q), false, q);
  });

  it('picks the earliest pending reminder and skips fired ones', () => {
    const list = [
      { message: 'later', trigger_at: at(18), fired: false },
      { message: 'done', trigger_at: at(1), fired: true },
      { message: 'sooner', trigger_at: at(15), fired: false },
    ];
    assert.equal(nextReminder(list)?.message, 'sooner');
    assert.equal(nextReminder([]), null);
  });

  it('says when the reminder is', () => {
    const now = new Date(); now.setHours(12, 0, 0, 0);
    assert.match(formatNextReminderReply({ message: 'call Mum', trigger_at: at(15) }, now), /^Nothing is playing\. Next up: reminder "call Mum" at .*3:00.* PM, sir\.$/);
    assert.match(formatNextReminderReply({ message: 'pray', trigger_at: at(9, 0, 1) }, now), /tomorrow at/);
    assert.equal(formatNextReminderReply(null, now), 'Nothing is playing, and you have no upcoming reminders, sir.');
  });

  function agent(playing: boolean, reminders: unknown[]) {
    return new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => (playing ? { title: 'Skyfall', artist: 'Adele' } : null),
      getUpcoming: () => ({ tracks: [{ title: 'Hello', artist: 'Adele' }], total: 1 }),
      listReminders: async () => reminders,
    } as any);
  }
  const reminders = [{ message: 'call Mum', trigger_at: at(15), fired: false }];

  it('answers about music while something is playing', async () => {
    const res = await agent(true, reminders).processVoiceInput("what's next");
    assert.equal(res.actionName, 'music_queue_next');
    assert.equal(res.speechReply, 'Up next: "Hello" by Adele, sir.');
  });

  it('answers a specific next-reminder query', async () => {
    const res = await agent(true, reminders).processVoiceInput("what is my next reminder");
    assert.equal(res.actionName, 'next_reminder');
    assert.match(res.speechReply, /reminder "call Mum"/);
  });

  it('answers bare what is next as reminder when nothing playing', async () => {
    const res = await agent(false, reminders).processVoiceInput("what's next?");
    assert.equal(res.actionName, 'next_reminder');
    assert.match(res.speechReply, /Next up: reminder "call Mum"/);
    const none = await agent(false, []).processVoiceInput('what is next');
    assert.equal(none.speechReply, 'Nothing is playing, and you have no upcoming reminders, sir.');
  });

  it('keeps "what\'s next in the queue" and "what\'s in the queue" about music even when nothing is playing', async () => {
    for (const q of ["what's next in the queue", "what's in the queue", 'what is playing after this']) {
      const res = await agent(false, reminders).processVoiceInput(q);
      assert.equal(res.actionName, 'music_queue_next', q);
    }
  });

  it('still says a song not in the library was not found, with no streaming search', () => {
    assert.equal(formatQueueAddReply('hello', false, { ok: false, reason: 'not-found' }), 'I could not find "hello" in your music library, sir.');
  });
});
