import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seekTarget } from '../src/workspace/music-hub.js';
import {
  clearReminders,
  createReminder,
  listReminders,
  checkDueReminders,
  pickReminderToSnooze,
  snoozeNextReminder,
  type KevoReminder,
} from '../src/workspace/jarvis/voice/jarvis-schedule.js';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// main.ts builds the whole workspace on import, so the wiring is checked in its source.
const mainSource = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
const ctxStart = mainSource.indexOf('const jarvisActionContext');
const ctx = mainSource.slice(ctxStart, mainSource.indexOf('\n};', ctxStart));

describe('seek and snooze reach the app (main.ts voice context)', () => {
  it('passes the Music Hub seek functions to the voice agent', () => {
    assert.match(ctx, /seekRelative:\s*seconds\s*=>\s*musicHub\.seekRelative\(seconds\)/);
    assert.match(ctx, /seekToStart:\s*\(\)\s*=>\s*musicHub\.seekToStart\(\)/);
  });
  it('passes the reminder store snooze to the voice agent', () => {
    assert.match(ctx, /snoozeNextReminder:\s*async\s*minutes\s*=>\s*snoozeNextReminder\(minutes\)/);
  });
});

describe('seekTarget (Music Hub relative seek)', () => {
  it('moves forward and back inside the track, never below 0', () => {
    assert.equal(seekTarget(40, 30, 200), 70);
    assert.equal(seekTarget(40, -10, 200), 30);
    assert.equal(seekTarget(5, -10, 200), 0);
  });
  it('refuses a jump that reaches the end of a known-length track', () => {
    assert.equal(seekTarget(190, 30, 200), null);
    assert.equal(seekTarget(170, 30, 200), null);
  });
  it('allows a forward jump when the length is unknown (live stream)', () => {
    assert.equal(seekTarget(40, 30, 0), 70);
  });
  it('refuses a non-number', () => {
    assert.equal(seekTarget(40, Number.NaN, 200), null);
  });
});

describe('snoozeNextReminder (local store)', () => {
  beforeEach(async () => {
    await clearReminders();
  });

  it('prefers the reminder that just went off over the next one to come', () => {
    const now = 1_000_000_000;
    const list: KevoReminder[] = [
      { id: 'a', message: 'stretch', trigger_at: now - 5 * 60_000, created_at: 0, fired: true },
      { id: 'b', message: 'call Mum', trigger_at: now + 60 * 60_000, created_at: 0, fired: false },
      { id: 'c', message: 'old', trigger_at: now - 3 * 60 * 60_000, created_at: 0, fired: true },
    ];
    assert.equal(pickReminderToSnooze(list, now)?.id, 'a');
    assert.equal(pickReminderToSnooze(list.slice(1), now), null, 'an hours-old fired reminder is not snoozed, and neither is the next one to come');
    assert.equal(pickReminderToSnooze([], now), null);
  });

  it('re-arms a reminder that just fired, the given minutes from now', async () => {
    const now = Date.now();
    await createReminder('take the bread out', now - 1000);
    const fired = await checkDueReminders(now);
    assert.equal(fired.length, 1);
    const res = await snoozeNextReminder(10, now);
    assert.deepEqual(res, { ok: true, message: 'take the bread out' });
    const [r] = await listReminders();
    assert.equal(r.fired, false);
    assert.equal(r.trigger_at, now + 10 * 60_000);
  });

  it('changes nothing when none just fired (Kelvin, Dec 13 2026)', async () => {
    const now = Date.now();
    await createReminder('later', now + 3 * 60 * 60_000);
    await createReminder('soon', now + 20 * 60_000);
    const res = await snoozeNextReminder(5, now);
    assert.deepEqual(res, { ok: false });
    const list = await listReminders();
    assert.equal(list.find((r) => r.message === 'soon')!.trigger_at, now + 20 * 60_000);
    assert.equal(list.find((r) => r.message === 'later')!.trigger_at, now + 3 * 60 * 60_000);
  });

  it('says there is nothing to snooze when there are no reminders', async () => {
    assert.deepEqual(await snoozeNextReminder(10), { ok: false });
  });
});

describe('voice: snooze phrasings and honest seek failures', () => {
  const snoozer = (calls: number[]) =>
    new JarvisVoiceAgent({
      switchView: () => {},
      snoozeNextReminder: async (m: number) => {
        calls.push(m);
        return { ok: true, message: 'call Mum' };
      },
    });

  it('understands "snooze", "snooze five minutes" and "snooze it for 15 minutes"', async () => {
    const calls: number[] = [];
    const agent = snoozer(calls);
    for (const said of ['snooze', 'snooze five minutes', 'snooze it for 15 minutes', 'Snooze for thirty minutes.']) {
      const res = await agent.processVoiceInput(said);
      assert.equal(res.actionName, 'snooze_reminder', said);
    }
    assert.deepEqual(calls, [10, 5, 15, 30]);
  });

  it('names the snoozed reminder', async () => {
    const res = await snoozer([]).processVoiceInput('snooze ten minutes');
    assert.equal(res.speechReply, 'Snoozed "call Mum" for 10 minutes, sir.');
  });

  it('does not claim a seek it could not do', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Song' }),
      seekRelative: () => false,
      seekToStart: () => false,
    });
    for (const said of ['skip ahead 30 seconds', 'go back 10 seconds', 'start this song over']) {
      const res = await agent.processVoiceInput(said);
      assert.equal(res.actionName, 'seek_track', said);
      assert.equal(res.status, 'failure', said);
      assert.equal(res.verified, false, said);
      assert.doesNotMatch(res.speechReply, /skipping|going back|starting/i, said);
    }
  });
});
