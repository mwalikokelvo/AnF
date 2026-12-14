/**
 * The user's behaviour decisions, Dec 13 2026 (relayed 11:12 PM PT), Grok Test Writer:
 *  1. "remind me to pray at 7 am" (a message plus a time said after it) sets the reminder directly.
 *     A time with no message ("remind me tomorrow", "remind me at 7 AM") still asks when.
 *  2. "half volume" sets the music volume to exactly 50%.
 *  3. "snooze" when no reminder went off in the last 30 minutes replies "There's nothing to snooze."
 *     and changes nothing.
 *  4. "what is the meaning of life" / "meaning of love" go to the AI, not the dictionary;
 *     plain word lookups still go to the dictionary.
 * No network: fetch is stubbed with a dictionary-shaped reply.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import {
  clearReminders,
  createReminder,
  listReminders,
  checkDueReminders,
  snoozeNextReminder,
} from '../src/workspace/jarvis/voice/jarvis-schedule.js';

const originalFetch = globalThis.fetch;
const dictionaryUrls: string[] = [];
before(() => {
  globalThis.fetch = (async (url: any) => {
    const u = String(url);
    if (u.includes('dictionaryapi.dev')) {
      dictionaryUrls.push(u);
      const word = decodeURIComponent(u.split('/').pop() || '');
      return { ok: true, status: 200, json: async () => [{ word, meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: `definition of ${word}` }] }] }] } as any;
    }
    throw new Error('no network in tests');
  }) as typeof fetch;
});
after(() => { globalThis.fetch = originalFetch; });

interface Reminder { message: string; at: number }
interface Outcome { action: string; reply: string; handled: boolean; modelAsked: boolean; reminders: Reminder[] }

// Sunday Dec 13 2026, 6:00 AM local time.
const NOW = new Date(2026, 11, 13, 6, 0, 0, 0).getTime();
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m, 0, 0).getTime();

async function say(utterance: string): Promise<Outcome> {
  const reminders: Reminder[] = [];
  let modelAsked = false;
  const ctx = {
    switchView: () => {},
    now: () => NOW,
    createReminder: async (m: string, t: number) => { reminders.push({ message: m, at: t }); return { id: 'r', message: m, trigger_at: t }; },
    listReminders: async () => [],
    askAI: async (q: string) => { modelAsked = true; return `A short friendly answer about ${q}`; },
    onlineLookupsEnabled: () => true,
    announce: () => {},
  } as unknown as JarvisActionContext;
  const agent = new JarvisVoiceAgent(ctx);
  try {
    const r = await agent.processVoiceInput(utterance);
    return { action: r.actionName, reply: r.speechReply, handled: r.handled, modelAsked, reminders };
  } finally {
    agent.dispose();
  }
}

describe('1. a reminder with the time said after the message is set directly', () => {
  const cases: Array<[string, string, number]> = [
    ['remind me to pray at 7 am', 'pray', at(13, 7)],
    ['Remind me to pray at 7 AM.', 'pray', at(13, 7)],
    ['please remind me to call mum at 7:30 pm', 'call mum', at(13, 19, 30)],
    ['remind me to pray at noon', 'pray', at(13, 12)],
    ['remind me to pray at seven am', 'pray', at(13, 7)],
    ['set a reminder to pray at 7 am', 'pray', at(13, 7)],
    ['remind me to pray tomorrow at 7 am', 'pray', at(14, 7)],
    ['remind me to pray at 7 am tomorrow', 'pray', at(14, 7)],
    ['remind me to pray at 5 am', 'pray', at(14, 5)],
    ['remind me to pray at 3 am', 'pray', at(14, 3)], // 3 AM today has passed at 6 AM
    ['remind me to pray tomorrow', 'pray', at(14, 6)],
    ['remind me about the meeting tomorrow', 'the meeting', at(14, 6)],
  ];
  for (const [said, message, when] of cases) {
    it(`"${said}" sets "${message}" for ${new Date(when).toLocaleString('en-US')}`, async () => {
      const o = await say(said);
      assert.equal(o.action, 'create_reminder', `${said}: ${o.action} "${o.reply}"`);
      assert.equal(o.reminders.length, 1, `${said}: ${JSON.stringify(o.reminders)}`);
      assert.equal(o.reminders[0].message, message, said);
      assert.equal(o.reminders[0].at, when, `${said}: set for ${new Date(o.reminders[0].at).toLocaleString('en-US')}`);
      assert.doesNotMatch(o.reply, /When should I remind you/);
    });
  }
  it('says when the reminder is for', async () => {
    assert.match((await say('remind me to pray at 7 am')).reply, /7:00 AM/);
    assert.match((await say('remind me to pray at 7 am tomorrow')).reply, /tomorrow/);
  });

  const stillAsks = [
    'remind me tomorrow',
    'remind me at 7 AM',
    'remind me tomorrow at 7',
    'set a reminder for tomorrow',
    'set a reminder for 7 am',
    'remind me later',
    'remind me tonight to pray',
    'remind me on Friday to call Mum',
    'remind me to pray at 25',
    'remind me to pray on Monday',
    'remind me at 7 am tomorrow',
    'set a reminder for 7 am tomorrow',
    'remind me tomorrow at 7 am',
  ];
  for (const said of stillAsks) {
    it(`"${said}" still creates nothing and asks when`, async () => {
      const o = await say(said);
      assert.deepEqual(o.reminders, [], `${said}: ${o.action} "${o.reply}"`);
      assert.equal(o.action, 'reminder_unclear', `${said}: ${o.action} "${o.reply}"`);
    });
  }

  it('time-first forms and plain reminders are unchanged', async () => {
    assert.deepEqual((await say('remind me at 7 AM to pray')).reminders, [{ message: 'pray', at: at(13, 7) }]);
    assert.deepEqual((await say('remind me tomorrow to call Mum')).reminders, [{ message: 'call Mum', at: at(14, 6) }]);
    assert.deepEqual((await say('remind me to pray')).reminders.map((r) => r.message), ['pray']);
    assert.deepEqual((await say('remind me to stretch in 20 minutes')).reminders, [{ message: 'stretch', at: NOW + 20 * 60_000 }]);
  });
});

describe('2. "half volume" sets the volume to 50%', () => {
  // The app passes setMusicVolume to musicHub.changeVolume (main.ts); mirror that mapping here and
  // check the hub itself below.
  it('the voice reply names 50 percent', async () => {
    let level = 80;
    const a = new JarvisVoiceAgent({
      switchView: () => {},
      setMusicVolume: (c: any) => {
        if (c.kind === 'half') level = 50;
        else if (c.kind === 'set') level = c.level;
        return level;
      },
    } as any);
    const r = await a.processVoiceInput('half volume');
    assert.equal(r.actionName, 'volume');
    assert.match(r.speechReply, /50 percent/);
  });
  it('the Music Hub sets 50%, not half of the current level', async () => {
    const { readFileSync } = await import('node:fs');
    const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
    const line = hub.split('\n').find((l) => l.includes("change.kind==='half'")) ?? '';
    assert.ok(line, 'half branch in changeVolume');
    assert.doesNotMatch(line, /v \/= 2/, line.trim());
    assert.match(line, /v\s*=\s*0\.5/, line.trim());
  });
});

describe('3. "snooze" when nothing went off recently', () => {
  before(async () => { await clearReminders(); });

  async function voiceSnooze(said: string) {
    const a = new JarvisVoiceAgent({ switchView: () => {}, snoozeNextReminder: (m: number) => snoozeNextReminder(m) } as any);
    const r = await a.processVoiceInput(said);
    a.dispose();
    return r;
  }

  it('leaves the next reminder where it is and replies "There\'s nothing to snooze."', async () => {
    await clearReminders();
    const now = Date.now();
    await createReminder('soon', now + 20 * 60_000);
    await createReminder('later', now + 3 * 60 * 60_000);
    for (const said of ['snooze', 'snooze 5 minutes', 'snooze it for fifteen minutes']) {
      const r = await voiceSnooze(said);
      assert.equal(r.actionName, 'snooze_reminder', said);
      assert.equal(r.speechReply, "There's nothing to snooze.", said);
      assert.equal(r.status, 'failure', said);
    }
    const list = await listReminders();
    assert.equal(list.find((x) => x.message === 'soon')!.trigger_at, now + 20 * 60_000);
    assert.equal(list.find((x) => x.message === 'later')!.trigger_at, now + 3 * 60 * 60_000);
  });

  it('a reminder that went off hours ago is not snoozed either', async () => {
    await clearReminders();
    const start = Date.now() - 3 * 60 * 60_000;
    await createReminder('old', start);
    await checkDueReminders(start + 1000);
    const r = await voiceSnooze('snooze 10 minutes');
    assert.equal(r.speechReply, "There's nothing to snooze.");
  });

  it('with no reminders at all, replies "There\'s nothing to snooze."', async () => {
    await clearReminders();
    assert.equal((await voiceSnooze('snooze')).speechReply, "There's nothing to snooze.");
  });

  it('still snoozes the reminder that just went off', async () => {
    await clearReminders();
    const now = Date.now();
    await createReminder('take the bread out', now - 1000);
    await createReminder('soon', now + 20 * 60_000);
    await checkDueReminders(now);
    const r = await voiceSnooze('snooze 10 minutes');
    assert.equal(r.speechReply, 'Snoozed "take the bread out" for 10 minutes, sir.');
    const bread = (await listReminders()).find((x) => x.message === 'take the bread out')!;
    assert.equal(bread.fired, false);
    assert.ok(Math.abs(bread.trigger_at - (Date.now() + 10 * 60_000)) < 5000);
  });
});

describe('4. idea questions about "meaning" go to the AI; word lookups stay in the dictionary', () => {
  for (const said of ['what is the meaning of life', 'What is the meaning of life?', "what's the meaning of love", 'meaning of love', 'what is the meaning of happiness', 'Kevo, what is the meaning of life?']) {
    it(`"${said}" is answered by the AI, not the dictionary`, async () => {
      dictionaryUrls.length = 0;
      const o = await say(said);
      assert.notEqual(o.action, 'define_word', `${said}: "${o.reply}"`);
      assert.equal(o.modelAsked, true, `${said}: ${o.action} "${o.reply}"`);
      assert.equal(dictionaryUrls.length, 0, said);
    });
  }
  for (const said of ['what is the meaning of serendipity', "what's the meaning of ubiquitous", 'meaning of ephemeral', 'define life', 'define love', 'what does love mean', 'what does life mean', 'what is the definition of life']) {
    it(`"${said}" still goes to the dictionary`, async () => {
      const o = await say(said);
      assert.equal(o.action, 'define_word', `${said}: ${o.action} "${o.reply}"`);
      assert.equal(o.modelAsked, false, said);
    });
  }
});
