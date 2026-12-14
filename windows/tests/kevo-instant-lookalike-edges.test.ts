/**
 * Edge tests for #392 instant commands and #391 residency diagnostics
 * (Grok Test Writer, Dec 13 2026). kevo-instant-commands.test.ts covers the
 * 44 benchmark traces, held-out paraphrases and its own negatives; this file
 * adds what it does not: song titles and list items that contain a command
 * word, cancels that must reach their own engine, look-alike questions and
 * refusals that must not act, and reminders whose day or clock time the
 * fast path cannot place (these used to become a one-minute reminder with
 * the time words in its message). No network: fetch is stubbed to fail.
 */

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { cancelSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';
import { cancelPomodoroVoice } from '../src/workspace/jarvis/voice/kevo-pomodoro';
import { cancelAlarm } from '../src/workspace/jarvis/voice/kevo-alarm';
import { engineResidencyNote } from '../src/workspace/first-run-setup';

const GIB = 1073741824;
const originalFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = (() => Promise.reject(new Error('no network in tests'))) as typeof fetch;
});

after(async () => {
  globalThis.fetch = originalFetch;
  cancelSleepTimer();
  cancelPomodoroVoice();
  await cancelAlarm('all');
});

interface Outcome { action: string; reply: string; modelAsked: boolean; effects: string[] }

/** One utterance through a fresh agent whose every side effect is recorded. */
async function say(utterance: string): Promise<Outcome> {
  const effects: string[] = [];
  let modelAsked = false;
  const log = (name: string) => (...args: unknown[]) => { effects.push(`${name}(${args.map((a) => JSON.stringify(a)).join(',')})`); };
  const ctx: JarvisActionContext = {
    switchView: () => {},
    playMusic: log('playMusic'),
    pauseMusic: log('pauseMusic'),
    nextTrack: log('nextTrack'),
    previousTrack: log('previousTrack'),
    getCurrentTrack: () => ({ title: 'Malaika', artist: 'Fadhili William' }),
    setMusicVolume: (c) => { log('setMusicVolume')(c); return 40; },
    searchMusic: async (q) => { log('searchMusic')(q); return true; },
    listPlaylists: () => [{ id: 'x', name: 'Vespers', count: 4 }],
    createPlaylist: async (n, q) => { log('createPlaylist')(n, q); return { ok: true, name: n, count: 0 }; },
    playPlaylist: async (n) => { log('playPlaylist')(n); return { ok: true, name: n, count: 4 }; },
    searchVault: async (q) => { log('searchVault')(q); return 'nothing'; },
    openApp: async (n) => { log('openApp')(n); return n; },
    saveQuickNote: async (t) => { log('saveQuickNote')(t); },
    createReminder: async (m, at) => { log('createReminder')(m); return { id: 'r', message: m, trigger_at: at }; },
    listReminders: async () => [],
    cancelReminder: async () => true,
    askAI: async (q) => { modelAsked = true; return `model: ${q}`; },
    searchWeb: async (q) => { log('searchWeb')(q); },
    openUrl: async (u) => { log('openUrl')(u); },
    changeVoice: () => null,
    voiceNames: () => ['Kevo'],
    announce: () => {},
    getBriefing: async () => 'briefing',
    getWeather: async (p) => { log('getWeather')(p); return 'fine'; },
    weatherEnabled: () => true,
    onlineLookupsEnabled: () => true,
  };
  const agent = new JarvisVoiceAgent(ctx);
  try {
    const r = await agent.processVoiceInput(utterance);
    return { action: r.actionName, reply: r.speechReply, modelAsked, effects };
  } finally {
    agent.dispose();
    cancelSleepTimer();
    cancelPomodoroVoice();
  }
}

describe('instant commands: a command word inside a title or list item is not the command', () => {
  const cases: Array<[string, string, string]> = [
    // [said, action, effect that must be recorded]
    ['play Wake Me Up by Avicii', 'search_play_music', 'searchMusic("Wake Me Up by Avicii")'],
    ['play Stop the Music', 'search_play_music', 'searchMusic("Stop the Music")'],
    ['play Pause by Pinkfong', 'search_play_music', 'searchMusic("Pause by Pinkfong")'],
    ['add Pomodoro to my shopping list', 'add_to_shopping_list', ''],
  ];
  for (const [said, action, effect] of cases) {
    it(`"${said}" -> ${action}`, async () => {
      const o = await say(said);
      assert.equal(o.modelAsked, false, o.reply);
      assert.equal(o.action, action, `${said}: ${o.reply}`);
      if (effect) assert.deepEqual(o.effects, [effect]);
      assert.ok(!o.effects.some((e) => /^(?:pauseMusic|createReminder|openApp)/.test(e)), JSON.stringify(o.effects));
    });
  }
});

describe('instant commands: each cancel reaches its own engine', () => {
  const cases: Array<[string, string]> = [
    ['cancel the sleep timer', 'cancel_sleep_timer'],
    ['cancel the pomodoro', 'pomodoro_cancel'],
    ['stop the pomodoro', 'pomodoro_cancel'],
    ['cancel my alarm', 'cancel_alarm'],
    ['cancel the alarm', 'cancel_alarm'],
    ['cancel the timer', 'timer_cancel'],
  ];
  for (const [said, action] of cases) {
    it(`"${said}" -> ${action}`, async () => {
      const o = await say(said);
      assert.equal(o.modelAsked, false, o.reply);
      assert.equal(o.action, action, `${said}: ${o.reply}`);
    });
  }

  it('"set the timer on the oven for ten minutes" is a countdown timer, not an alarm or sleep timer', async () => {
    const o = await say('set the timer on the oven for ten minutes');
    assert.equal(o.action, 'timer_set');
    assert.match(o.reply, /10 minutes/);
    const cancel = await say('cancel the timer');
    assert.equal(cancel.action, 'timer_cancel');
  });

  it('"how do you spell Mwaliko" spells, it does not define or search', async () => {
    const o = await say('how do you spell Mwaliko');
    assert.equal(o.action, 'spell_word');
    assert.match(o.reply, /M, W, A, L, I, K, O/);
  });
});

describe('instant commands: look-alike questions, mentions and refusals do not act', () => {
  const lookalikes = [
    // Questions about a feature are not requests for it.
    'what is a pomodoro',
    'what is Audius',
    'how do I set an alarm',
    'how do I set a timer',
    'what does a sleep timer do',
    'is the timer done',
    'is it time to wake up',
    'what is the exchange rate between dollars and shillings',
    'what is the battery life of an iPhone',
    // Past events and song lyrics.
    'my battery died yesterday',
    'I set an alarm for 6 yesterday',
    'did I set an alarm for 6',
    'wake me up before you go go',
    'why did you skip to the next song',
    // Refusals and "should I" for the #392 commands not in the PR's list.
    "don't open Brave",
    'should I open Brave',
    'do not play some Rhumba',
    "don't skip this song",
    'do not take a note',
    "don't remind me to call Mum",
    'never set an alarm for 6',
    'should I set an alarm for 6',
    "don't start a pomodoro",
    'should I start a pomodoro',
    "don't make a playlist called Road Trip",
    'should I spell Mwaliko',
    'what happens if I convert 50 dollars to Kenyan shillings',
    // A command verb with nothing to act on.
    'take a note',
    'make a playlist',
    'open the website',
    'search YouTube',
    'search the web',
    'search my notes',
    'set a sleep timer',
    'convert dollars to shillings',
    'convert this file to pdf',
    'add milk to my list',
    // Idioms and other devices.
    'roll the dice on this decision',
    'flip the table',
    'switch to dark mode',
    'turn off the lights in 30 minutes',
    'wake me at 25',
  ];
  for (const said of lookalikes) {
    it(`"${said}" is not acted on`, async () => {
      const o = await say(said);
      assert.deepEqual(o.effects, [], `${said}: ${o.action} "${o.reply}"`);
      assert.ok(o.modelAsked, `${said}: answered instantly as ${o.action} "${o.reply}"`);
    });
  }
});

describe('reminders: a day or clock time the fast path cannot place is asked about, not set for one minute', () => {
  const unplaced = [
    'remind me tomorrow',
    'remind me at 7 AM',
    'remind me tomorrow at 7',
    'set a reminder for tomorrow',
    'set a reminder for 7 am',
    'remind me tonight to pray',
    'remind me tomorrow morning to pray',
    'remind me on Friday to call Mum',
    'remind me next week to pay rent',
    'remind me later',
  ];
  for (const said of unplaced) {
    it(`"${said}" creates nothing and asks when`, async () => {
      const o = await say(said);
      assert.deepEqual(o.effects, [], `${said}: ${o.action} "${o.reply}"`);
      assert.equal(o.action, 'reminder_unclear', `${said}: ${o.action} "${o.reply}"`);
      assert.match(o.reply, /When should I remind you/);
      assert.doesNotMatch(o.reply, /Reminder set/);
    });
  }

  // Kelvin's decision (Dec 13 2026): a message with its time said after it is set directly.
  const messageThenTime: Array<[string, string]> = [
    ['remind me to pray tomorrow', 'createReminder("pray")'],
    ['remind me to pray at 7 am', 'createReminder("pray")'],
    ['remind me about the meeting tomorrow', 'createReminder("the meeting")'],
  ];
  for (const [said, effect] of messageThenTime) {
    it(`"${said}" sets its reminder directly`, async () => {
      const o = await say(said);
      assert.equal(o.action, 'create_reminder', `${said}: ${o.reply}`);
      assert.deepEqual(o.effects, [effect]);
    });
  }

  const placed: Array<[string, string]> = [
    ['remind me to stretch', 'createReminder("stretch")'],
    ['set a reminder to buy milk', 'createReminder("buy milk")'],
    ['remind me to stretch in 20 minutes', 'createReminder("stretch")'],
    ['remind me tomorrow to call Mum', 'createReminder("call Mum")'],
    ['remind me at 7 AM to pray', 'createReminder("pray")'],
    ['remind me about the retreat', 'createReminder("the retreat")'],
  ];
  for (const [said, effect] of placed) {
    it(`"${said}" still sets its reminder`, async () => {
      const o = await say(said);
      assert.equal(o.action, 'create_reminder', `${said}: ${o.reply}`);
      assert.deepEqual(o.effects, [effect]);
    });
  }
});

describe('#391 engine residency note: edges the PR test does not cover', () => {
  it('no engine report at all reads as not running, not as a crash or "CPU"', () => {
    assert.equal(engineResidencyNote(), 'Engine not running yet');
    assert.equal(engineResidencyNote(undefined, undefined), 'Engine not running yet');
  });

  it('low free RAM is warned about even before the engine starts', () => {
    const note = engineResidencyNote({ running: false }, 0.5 * GIB);
    assert.match(note, /^Engine not running yet · Low free RAM/);
  });

  it('the low-RAM warning starts below 1 GiB, not at it, and ignores nonsense values', () => {
    assert.doesNotMatch(engineResidencyNote({ running: true }, GIB), /Low free RAM/);
    assert.match(engineResidencyNote({ running: true }, GIB - 1), /Low free RAM/);
    assert.doesNotMatch(engineResidencyNote({ running: true }, -5), /Low free RAM/);
    assert.doesNotMatch(engineResidencyNote({ running: true }, Number.NaN), /Low free RAM/);
  });

  it('a running engine with nothing measured says so plainly and invents no context or load mode', () => {
    const note = engineResidencyNote({ running: true, residentBytes: 0, context: 0, loadMode: '' }, 8 * GIB);
    assert.equal(note, 'Engine local · local model · resident not measured');
  });

  it('a GPU engine names the device and tier it reports', () => {
    const note = engineResidencyNote({ running: true, device: 'GPU (Vulkan)', tier: '9B escalation', residentBytes: 5.8 * GIB, context: 8192 }, 6 * GIB);
    assert.equal(note, 'Engine GPU (Vulkan) · 9B escalation · resident 5.8 GB · ctx 8192');
  });
});
