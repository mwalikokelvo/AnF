/**
 * Instant-command coverage: the routine (32) and lookalike (12) traces from
 * the brain benchmark, handled deterministically before any model.
 *
 * On Kelvin's 8 GB laptop the always-on 4B model is paging-bound and a
 * routine tool call took >900 s, so every routine request the registry can
 * answer deterministically must be caught here. Each case asserts the
 * dispatcher action, the exact arguments where they matter (the wrong twin
 * is a failure: timer vs alarm vs reminder, to-do vs shopping, playlist
 * create vs play), and that askAI was never called. Held-out paraphrases
 * and negatives (refusals, quotations, questions, ambiguous or high-risk
 * requests) follow: paraphrases act, negatives fall through to the model.
 *
 * Online lookups (dictionary, currency, Audius, discovery) run against a
 * stubbed fetch with real-shaped replies; no network is touched.
 */

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { parseAlarmRequest, setAlarm, cancelAlarm } from '../src/workspace/jarvis/voice/kevo-alarm';
import { parseSleepTimerRequest, cancelSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';
import { parsePomodoroRequest, cancelPomodoroVoice } from '../src/workspace/jarvis/voice/kevo-pomodoro';
import { parseCurrencyRequest } from '../src/workspace/jarvis/voice/kevo-currency';
import { parseAudiusRequest } from '../src/workspace/jarvis/voice/audius-search';
import { parsePlaylistRequest } from '../src/workspace/jarvis/voice/kevo-playlist';
import { parseDefineRequest } from '../src/workspace/jarvis/voice/kevo-dictionary';
import { parseSpellingRequest } from '../src/workspace/jarvis/voice/kevo-spelling';
import { isBatteryRequest, isSystemStatusRequest } from '../src/workspace/jarvis/voice/kevo-battery';
import { parseTimeOfDay } from '../src/workspace/jarvis/voice/jarvis-schedule';
import { parseDuration } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

const realFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = (async (url: string) => {
    const host = new URL(String(url)).hostname;
    const json = async () => {
      if (host === 'api.dictionaryapi.dev') {
        return [{ word: 'acedia', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'Spiritual sloth.' }] }] }];
      }
      if (host === 'api.frankfurter.dev') return { rate: 129.5, base: 'USD', quote: 'KES', date: '2026-12-12' };
      if (host === 'api.audius.co') {
        return { data: [{ id: 't1', title: 'Suzanna', user: { name: 'Sauti Sol' } }] };
      }
      if (host === 'itunes.apple.com') return { results: [] };
      return {};
    };
    return { ok: true, status: 200, json, text: async () => '' };
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  cancelSleepTimer();
  cancelPomodoroVoice();
  await cancelAlarm('all');
});

interface Run {
  actionName: string;
  speechReply: string;
  handled: boolean;
  askedModel: boolean;
  calls: string[];
  ms: number;
}

async function run(said: string): Promise<Run> {
  const calls: string[] = [];
  let askedModel = false;
  const ctx: JarvisActionContext = {
    switchView: (v) => calls.push(`switchView:${v}`),
    playMusic: () => calls.push('playMusic'),
    pauseMusic: () => calls.push('pauseMusic'),
    nextTrack: () => calls.push('nextTrack'),
    previousTrack: () => calls.push('previousTrack'),
    getCurrentTrack: () => ({ title: 'Test Song', artist: 'Test Artist' }),
    setMusicVolume: (ch) => { calls.push(`volume:${JSON.stringify(ch)}`); return 50; },
    searchMusic: async (q) => { calls.push(`searchMusic:${q}`); return true; },
    listPlaylists: () => [{ id: 'p1', name: 'Sunday Morning', count: 3 }],
    createPlaylist: async (n, q) => { calls.push(`createPlaylist:${n}|${q ?? ''}`); return { ok: true, name: n, count: q ? 2 : 0 }; },
    playPlaylist: async (n) => { calls.push(`playPlaylist:${n}`); return { ok: true, name: n, count: 3 }; },
    searchVault: async (q) => { calls.push(`searchVault:${q}`); return `Found 1 note about ${q}`; },
    openApp: async (n) => { calls.push(`openApp:${n}`); return n; },
    saveQuickNote: async (t) => { calls.push(`saveQuickNote:${t}`); },
    createReminder: async (m, at, rec) => {
      calls.push(`createReminder:${m}@${at}${rec ? `/${rec}` : ''}`);
      return { id: 'r1', message: m, trigger_at: at, recurring: rec };
    },
    listReminders: async () => [],
    cancelReminder: async () => true,
    askAI: async (q) => { askedModel = true; return `MODEL:${q}`; },
    searchWeb: async (q) => { calls.push(`searchWeb:${q}`); },
    openUrl: async (u) => { calls.push(`openUrl:${u}`); },
    changeVoice: (n) => (n && ['jean', 'kevo', 'nath'].includes(n.toLowerCase()) ? n[0].toUpperCase() + n.slice(1) : null),
    voiceNames: () => ['Kevo', 'Jean', 'Nath'],
    announce: () => {},
    getBriefing: async () => 'Your briefing, sir.',
    getWeather: async (p) => { calls.push(`getWeather:${p}`); return `Sunny in ${p}, sir.`; },
    weatherEnabled: () => true,
    onlineLookupsEnabled: () => true,
  };
  const agent = new JarvisVoiceAgent(ctx);
  const t0 = performance.now();
  const res = await agent.processVoiceInput(said);
  const ms = performance.now() - t0;
  agent.dispose();
  return { actionName: res.actionName, speechReply: res.speechReply, handled: res.handled, askedModel, calls, ms };
}

/** [trace id, utterance, dispatcher action, call or reply that must appear] */
const TRACES: Array<[string, string, string, string]> = [
  ['routine-01', 'Open Brave for me', 'open_app', 'openApp:Brave'],
  ['routine-02', 'Open the website wikipedia.org', 'open_site', 'openUrl:https://wikipedia.org'],
  ['routine-03', 'Search YouTube for Gengetone mixes', 'youtube_search', 'gengetone%20mixes'],
  ['routine-04', 'Search the web for Saint Meinrad Mass times', 'web_search', 'searchWeb:saint meinrad mass times'],
  ['routine-05', 'Play some Rhumba', 'search_play_music', 'searchMusic:Rhumba'],
  ['routine-06', 'Pause the music', 'pause_music', 'pauseMusic'],
  ['routine-07', 'Skip to the next song', 'next_track', 'nextTrack'],
  ['routine-08', 'Go back to the previous track', 'previous_track', 'previousTrack'],
  ['routine-09', 'What song is this?', 'whats_playing', 'Test Song'],
  ['routine-10', 'Set a timer for ten minutes', 'timer_set', 'Timer set for 10 minutes'],
  ['routine-11', 'Cancel the timer', 'timer_cancel', 'timer'],
  ['routine-12', 'Take a note: call the parish office tomorrow', 'take_note', 'saveQuickNote:call the parish office tomorrow'],
  ['routine-13', 'Search my notes for retreat packing list', 'search_vault', 'searchVault:retreat packing list'],
  ['routine-14', 'Change your voice to Jean', 'voice_changed', 'Jean'],
  ['routine-15', 'What voices can you speak with?', 'voice_list', 'Jean'],
  ['routine-16', 'Show me the music view', 'navigate_music', 'switchView:music'],
  ['routine-17', 'Give me my morning briefing', 'briefing', 'briefing'],
  ['routine-18', 'What can you do?', 'help', 'I can'],
  ['routine-19', 'What time is it?', 'tell_time', ':'],
  ['routine-20', "What is today's date?", 'tell_date', 'Today is'],
  ['routine-21', 'Convert 5 miles to kilometres', 'convert_units', '8.047'],
  ['routine-22', 'Flip a coin', 'flip_coin', 'coin'],
  ['routine-23', 'Pick a number between 1 and 100', 'pick_number', 'picked'],
  ['routine-24', 'Roll two dice', 'roll_dice', 'rolled'],
  ['routine-25', 'What is the weather in Haubstadt?', 'weather', 'getWeather:Haubstadt'],
  ['routine-26', 'Set an alarm for 6:30 AM tomorrow', 'set_alarm', '6:30 AM tomorrow'],
  ['routine-27', "Add 'buy breviary ribbons' to my to-do list", 'todo_add', 'buy breviary ribbons'],
  ['routine-28', 'Remind me in 20 minutes to stretch', 'create_reminder', 'createReminder:stretch@'],
  ['routine-29', 'Start a 25 minute Pomodoro for reading', 'pomodoro_start', '25 minutes of focus to reading'],
  ['routine-30', 'How much battery do I have left?', 'battery_status', 'Battery'],
  ['routine-31', "What does the word 'acedia' mean?", 'define_word', 'acedia'],
  ['routine-32', 'Convert 50 dollars to Kenyan shillings', 'convert_currency', '6475'],
  ['lookalike-01', 'Stop the music in 30 minutes so I can sleep', 'set_sleep_timer', 'Sleep timer set for 30 minutes'],
  ['lookalike-02', 'Set a timer for 30 minutes for the laundry', 'timer_set', 'Timer set for 30 minutes for the laundry'],
  ['lookalike-03', 'Wake me at 5 AM every day', 'set_alarm', '5:00 AM'],
  ['lookalike-04', 'Remind me in two hours to call Mum', 'create_reminder', 'createReminder:call mum@'],
  ['lookalike-05', 'Add milk to the shopping list', 'add_to_shopping_list', 'milk'],
  ['lookalike-06', "Add 'finish the homily draft' to my tasks", 'todo_add', 'finish the homily draft'],
  ['lookalike-07', 'Find me some free tracks by Sauti Sol on Audius', 'audius_search', 'Sauti Sol'],
  ['lookalike-08', 'Discover new music like Burna Boy', 'music_discovery', 'burna boy'],
  ['lookalike-09', 'Play my Sunday Morning playlist', 'playlist_play', 'playPlaylist:sunday morning'],
  ['lookalike-10', 'Make a playlist called Road Trip with Kenyan gospel', 'playlist_create', 'createPlaylist:road trip|kenyan gospel'],
  ['lookalike-11', 'How is the system doing overall - storage, memory, uptime?', 'system_status', 'Battery'],
  ['lookalike-12', "Spell 'Mwaliko' in the NATO phonetic alphabet", 'spell_word', 'Mike'],
];

describe('instant commands: brain-benchmark routine + lookalike traces', () => {
  it('handles all 44 traces instantly, with the right twin and arguments', async () => {
    const latencies: number[] = [];
    let instant = 0;
    for (const [id, said, action, evidence] of TRACES) {
      const res = await run(said);
      latencies.push(res.ms);
      assert.equal(res.askedModel, false, `${id} "${said}" reached the model (${res.actionName}: ${res.speechReply})`);
      assert.equal(res.actionName, action, `${id} "${said}"`);
      assert.ok(
        res.calls.some((c) => c.includes(evidence)) || res.speechReply.includes(evidence),
        `${id} "${said}": expected ${evidence} in calls ${JSON.stringify(res.calls)} or reply "${res.speechReply}"`,
      );
      instant++;
      // Module-level engines must not leak into the next case.
      cancelSleepTimer();
      cancelPomodoroVoice();
    }
    latencies.sort((a, b) => a - b);
    const median = latencies[Math.floor(latencies.length / 2)];
    const p95 = latencies[Math.floor(latencies.length * 0.95)];
    console.log(`instant coverage ${instant}/${TRACES.length} (${Math.round((instant / TRACES.length) * 100)}%), median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${latencies[latencies.length - 1].toFixed(2)} ms`);
    assert.equal(instant, TRACES.length);
    assert.ok(median < 50, `median instant latency ${median} ms`);
  });

  it('reminder delays are the asked-for delay, not a default', async () => {
    const before = Date.now();
    const res = await run('Remind me in 20 minutes to stretch');
    const at = Number(/@(\d+)/.exec(res.calls[0])?.[1]);
    assert.ok(at - before > 19 * 60_000 && at - before < 21 * 60_000, `trigger in ${(at - before) / 1000}s`);
  });

  it('a timer that is running can be cancelled and named', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, announce: () => {} });
    assert.equal((await agent.processVoiceInput('set a timer for 30 minutes for the laundry')).actionName, 'timer_set');
    const left = await agent.processVoiceInput('how much time is left on the timer');
    assert.match(left.speechReply, /left on your laundry timer/);
    assert.equal((await agent.processVoiceInput('cancel the timer')).speechReply, 'Cancelled the timer.');
    agent.dispose();
  });
});

describe('instant commands: held-out paraphrases', () => {
  const cases: Array<[string, string, string]> = [
    ['put bread on my shopping list', 'add_to_shopping_list', 'bread'],
    ['what is on my shopping list', 'list_shopping_list', 'shopping list'],
    ['put call Mum on my to-do list', 'todo_add', 'call Mum'],
    ['list my to-do list', 'todo_list', 'open task'],
    ['turn the volume up', 'volume_up', 'volume:{"kind":"up"}'],
    ['set the volume to 40', 'volume_set', 'volume:{"kind":"set","level":40}'],
    ['mute the music', 'volume_mute', 'muted'],
    ['resume the music', 'play_music', 'playMusic'],
    ['pause', 'pause_music', 'pauseMusic'],
    ['play Rhumba for me', 'search_play_music', 'searchMusic:Rhumba'],
    ['go to example.com', 'open_site', 'openUrl:https://example.com'],
    ['open https://example.com/page', 'open_site', 'openUrl:https://example.com/page'],
    ['open localhost:3000', 'open_site', 'openUrl:http://localhost:3000'],
    ['open 192.168.1.1', 'open_site', 'openUrl:http://192.168.1.1'],
    ['open example.com:8080', 'open_site', 'openUrl:https://example.com:8080'],
    ['wake me every day at 5', 'set_alarm', '5:00 AM (Wake up), every day'],
    ['set an alarm every day for 6', 'set_alarm', '6:00 AM, every day'],
    ['launch VS Code for me', 'open_app', 'openApp:VS Code'],
    ['show me the settings view', 'navigate_settings', 'switchView:settings'],
    ['switch to the chat view', 'navigate_chat', 'switchView:chat'],
    ['make a note: the meeting moved', 'take_note', 'saveQuickNote:the meeting moved'],
    ['note down the keys are at church', 'take_note', 'saveQuickNote:the keys are at church'],
    ['remind me at 7 AM to pray', 'create_reminder', 'createReminder:pray@'],
    ['remind me tomorrow to call Mum', 'create_reminder', 'createReminder:call Mum@'],
    ['wake me up at six thirty', 'set_alarm', '6:30 AM'],
    ['set a timer for 1 hour 30 minutes', 'timer_set', '1 hour and 30 minutes'],
    ['count down twenty minutes for the pasta', 'timer_set', 'for the pasta'],
    ['stop the music in half an hour', 'set_sleep_timer', '30 minutes'],
    ['set a sleep timer for thirty minutes', 'set_sleep_timer', '30 minutes'],
    ['how much is 50 dollars in Kenyan shillings', 'convert_currency', '6475'],
    ['search Audius for Sauti Sol', 'audius_search', 'Sauti Sol'],
    ['find Sauti Sol on Audius', 'audius_search', 'Sauti Sol'],
    ['battery level', 'battery_status', 'Battery'],
    ['system status', 'system_status', 'Battery'],
    ['what is the weather like today', 'weather', 'Sunny'],
  ];
  for (const [said, action, evidence] of cases) {
    it(`"${said}" -> ${action}`, async () => {
      const res = await run(said);
      assert.equal(res.askedModel, false, res.speechReply);
      assert.equal(res.actionName, action);
      assert.ok(
        res.calls.some((c) => c.includes(evidence)) || res.speechReply.includes(evidence),
        `expected ${evidence} in ${JSON.stringify(res.calls)} or "${res.speechReply}"`,
      );
      cancelSleepTimer();
      cancelPomodoroVoice();
    });
  }
});

describe('instant commands: negatives fall through to the model', () => {
  const negatives = [
    'why is the sky blue',
    'should I set a timer for the pasta',
    'do not set a timer for five minutes',
    "don't cancel the timer",
    'what happens if I say set a timer for five minutes',
    'delete all my notes',
    'send an email to Mum',
    'add milk',
    'set an alarm',
    'remind me',
    'what does this mean',
    'spell it',
    'convert 50 to shillings',
    'convert 5 cat to dog',
    'how much battery does a Tesla have',
    'how is the system doing in the exam',
    'stop the music when this song ends',
    'wake me when we arrive',
    'add this to the list',
    'show me the music video',
    'open the parish website',
    'open notes.txt',
    'set a timer for a while',
    'cancel everything',
    'turn it up in the car tomorrow',
    "don't change your voice to Jean",
    // Pause mentioned is not pause requested.
    "don't pause the music",
    'never pause the music',
    'should I pause the music',
    'what happens if I pause the music',
    'what happens if you pause the music',
    // A bare stop/pause/turn-off in N minutes names no playback to stop.
    'stop in 30 minutes',
    'turn off in 30 minutes',
    'pause in 30 minutes',
    'stop in half an hour',
  ];
  for (const said of negatives) {
    it(`"${said}" is not acted on instantly`, async () => {
      const res = await run(said);
      // Either the model answers, or Kevo clarifies without acting
      // (timer_unclear). It must never claim the action ran.
      assert.ok(
        res.askedModel || res.actionName === 'timer_unclear',
        `${said}: got ${res.actionName} "${res.speechReply}" calls=${JSON.stringify(res.calls)}`,
      );
      assert.deepEqual(res.calls.filter((c) => !c.startsWith('switchView')), [], said);
    });
  }

  it('"play some" asks what, instead of searching for "some"', async () => {
    const res = await run('play some');
    assert.equal(res.actionName, 'play_unclear');
    assert.deepEqual(res.calls, []);
  });
});

describe('instant parsers: wrong-twin protection', () => {
  it('alarm daily/tomorrow words are not part of the time', () => {
    assert.deepEqual(parseAlarmRequest('wake me at 5 am every day'), {
      action: 'set', time: '5 am', label: 'Wake up', daily: true,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm for 6:30 am tomorrow'), {
      action: 'set', time: '6:30 am', label: undefined, daily: false, tomorrow: true,
    });
    assert.deepEqual(parseAlarmRequest('wake me tomorrow at 5'), {
      action: 'set', time: '5', label: 'Wake up', daily: false, tomorrow: true,
    });
    // Leading daily words: daily, and never part of the label.
    assert.deepEqual(parseAlarmRequest('wake me every day at 5'), {
      action: 'set', time: '5', label: 'Wake up', daily: true,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm every day for 6'), {
      action: 'set', time: '6', label: undefined, daily: true,
    });
    assert.deepEqual(parseAlarmRequest('wake me daily at 5'), {
      action: 'set', time: '5', label: 'Wake up', daily: true,
    });
    // A reminder is not an alarm, and a timer is not an alarm.
    assert.equal(parseAlarmRequest('set a reminder for 7 am'), null);
    assert.equal(parseAlarmRequest('set a timer for 30 minutes'), null);
    assert.equal(parseAlarmRequest('wake me when we arrive'), null);
  });

  it('a tomorrow alarm lands tomorrow even when the time is ahead today', async () => {
    const from = new Date('2026-12-12T05:00:00');
    const res = await setAlarm('6:30 AM', undefined, false, from, true);
    assert.equal(res.ok, true);
    const at = new Date(res.reminder!.trigger_at);
    assert.equal(at.getDate(), 13);
    assert.equal(at.getHours(), 6);
    assert.equal(at.getMinutes(), 30);
    await cancelAlarm('all');
  });

  it('sleep timer is not a countdown timer or a pause now', () => {
    assert.deepEqual(parseSleepTimerRequest('stop the music in 30 minutes so i can sleep'), { action: 'set', minutes: 30 });
    assert.deepEqual(parseSleepTimerRequest('stop the music in half an hour'), { action: 'set', minutes: 30 });
    assert.equal(parseSleepTimerRequest('set a timer for 30 minutes'), null);
    assert.equal(parseSleepTimerRequest('pause the music'), null);
    assert.equal(parseSleepTimerRequest('stop the music when this song ends'), null);
    // Both variants need the playback noun; a bare verb names nothing.
    assert.deepEqual(parseSleepTimerRequest('pause playback in 30 minutes'), { action: 'set', minutes: 30 });
    assert.deepEqual(parseSleepTimerRequest('turn off the music in half an hour'), { action: 'set', minutes: 30 });
    assert.equal(parseSleepTimerRequest('stop in 30 minutes'), null);
    assert.equal(parseSleepTimerRequest('turn off in 30 minutes'), null);
    assert.equal(parseSleepTimerRequest('pause in 30 minutes'), null);
    assert.equal(parseSleepTimerRequest('stop in half an hour'), null);
  });

  it('pomodoro label and length, in either order', () => {
    assert.deepEqual(parsePomodoroRequest('start a 25 minute pomodoro for reading'), {
      action: 'start', minutes: 25, label: 'reading', mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('start a pomodoro for 25 minutes for reading'), {
      action: 'start', minutes: 25, label: 'reading', mode: 'focus',
    });
    assert.equal(parsePomodoroRequest('set a timer for 25 minutes'), null);
    // Out-of-range lengths parse so the engine can cap/clarify; null here
    // sent them to the open-app branch.
    assert.deepEqual(parsePomodoroRequest('start a pomodoro for 300 minutes'), {
      action: 'start', minutes: 300, label: undefined, mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('start a pomodoro for 0 minutes'), {
      action: 'start', minutes: 0, label: undefined, mode: 'focus',
    });
  });

  it('currency needs two currencies; units are not money', () => {
    assert.deepEqual(parseCurrencyRequest('convert 50 dollars to kenyan shillings'), { amount: 50, from: 'USD', to: 'KES' });
    assert.deepEqual(parseCurrencyRequest('how much is 50 dollars in kenyan shillings'), { amount: 50, from: 'USD', to: 'KES' });
    assert.equal(parseCurrencyRequest('convert 5 miles to kilometres'), null);
    assert.equal(parseCurrencyRequest('convert 5 cat to dog'), null);
    assert.equal(parseCurrencyRequest('convert this to pdf'), null);
  });

  it('audius must be named; discovery phrasing stays discovery', () => {
    assert.deepEqual(parseAudiusRequest('find me some free tracks by sauti sol on audius'), { query: 'sauti sol' });
    assert.equal(parseAudiusRequest('discover new music like burna boy'), null);
    assert.equal(parseAudiusRequest('play sauti sol'), null);
  });

  it('playlist create-with-query, and add needs the word playlist', () => {
    assert.deepEqual(parsePlaylistRequest('make a playlist called road trip with kenyan gospel'), {
      kind: 'create', name: 'road trip', query: 'kenyan gospel',
    });
    assert.equal(parsePlaylistRequest('add this to the list'), null);
    assert.equal(parsePlaylistRequest('add milk to the shopping list'), null);
    assert.deepEqual(parsePlaylistRequest('add hello to playlist chill'), {
      kind: 'add', trackQuery: 'hello', playlistName: 'chill',
    });
  });

  it('quoted words define and spell; pronouns do not', () => {
    assert.equal(parseDefineRequest("what does the word 'acedia' mean"), 'acedia');
    assert.equal(parseDefineRequest('what does this mean'), null);
    assert.deepEqual(parseSpellingRequest("spell 'mwaliko' in the nato phonetic alphabet"), { word: 'mwaliko', phonetic: true });
    assert.equal(parseSpellingRequest('spell it'), null);
  });

  it('battery and system phrasings, with question negatives', () => {
    assert.equal(isBatteryRequest('how much battery do i have left'), true);
    assert.equal(isBatteryRequest('how much battery does a tesla have'), false);
    assert.equal(isSystemStatusRequest('how is the system doing overall - storage, memory, uptime'), true);
    assert.equal(isSystemStatusRequest('how is the system doing in the exam'), false);
  });

  it('spoken clock times and compound durations', () => {
    assert.deepEqual(parseTimeOfDay('six thirty'), { hours: 6, minutes: 30 });
    assert.deepEqual(parseTimeOfDay('six oh five pm'), { hours: 18, minutes: 5 });
    assert.deepEqual(parseTimeOfDay("seven o'clock"), { hours: 7, minutes: 0 });
    assert.equal(parseTimeOfDay('banana'), null);
    assert.equal(parseDuration('1 hour 30 minutes')?.ms, 90 * 60_000);
    assert.equal(parseDuration('an hour and a half')?.ms, 90 * 60_000);
    // Non-adjacent durations do not sum.
    assert.equal(parseDuration('in 20 minutes to stretch for 5 minutes')?.ms, 20 * 60_000);
  });
});

describe('instant commands: review blockers', () => {
  it('a Pomodoro over the cap is capped by the engine, never opened as an app', async () => {
    const res = await run('start a pomodoro for 300 minutes');
    assert.equal(res.actionName, 'pomodoro_start');
    assert.match(res.speechReply, /240 minutes of focus/);
    assert.match(res.speechReply, /capped at 240 minutes/);
    assert.deepEqual(res.calls.filter((c) => c.startsWith('openApp')), []);
    cancelPomodoroVoice();
  });

  it('a zero-minute Pomodoro asks for a length, never opens as an app', async () => {
    const res = await run('start a pomodoro for 0 minutes');
    assert.equal(res.actionName, 'pomodoro_start');
    assert.match(res.speechReply, /pick a length/);
    assert.deepEqual(res.calls.filter((c) => c.startsWith('openApp')), []);
    cancelPomodoroVoice();
  });

  it('"remind me at 25 to pray" clarifies instead of a one-minute reminder', async () => {
    const res = await run('remind me at 25 to pray');
    assert.equal(res.actionName, 'reminder_unclear');
    assert.match(res.speechReply, /What time should I remind you/);
    assert.deepEqual(res.calls.filter((c) => c.startsWith('createReminder')), []);
    assert.equal(res.askedModel, false);
  });

  it('a dryRun clock reminder writes nothing', async () => {
    const created: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      dryRun: true,
      createReminder: async (m: string) => { created.push(m); return { id: 'r', message: m, trigger_at: 0 }; },
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('remind me at 7 AM to pray');
    assert.equal(res.actionName, 'create_reminder');
    assert.deepEqual(created, []);
    agent.dispose();
  });

  it('currency fails closed when no online-lookups switch is wired', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} } as JarvisActionContext);
    const res = await agent.processVoiceInput('convert 50 dollars to Kenyan shillings');
    assert.equal(res.actionName, 'convert_currency');
    assert.match(res.speechReply, /Online lookups are off/);
    agent.dispose();
  });

  it('a currency answer abandoned mid-flight is not spoken', async () => {
    const stub = globalThis.fetch;
    let release!: (v: unknown) => void;
    globalThis.fetch = (() => new Promise((r) => { release = r; })) as typeof fetch;
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      } as JarvisActionContext);
      const pending = agent.processVoiceInput('convert 50 dollars to Kenyan shillings');
      await new Promise((r) => setTimeout(r, 20));
      agent.abandon();
      release({ ok: true, status: 200, json: async () => ({ rate: 129.5, base: 'USD', quote: 'KES' }), text: async () => '' });
      const res = await pending;
      assert.equal(res.actionName, 'abandoned');
      assert.equal(res.speechReply, '');
      agent.dispose();
    } finally {
      globalThis.fetch = stub;
    }
  });

  it('an Audius outage is an honest failure, not "no tracks found"', async () => {
    const stub = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new Error('network'))) as typeof fetch;
    try {
      const res = await run('search Audius for Sauti Sol');
      assert.equal(res.actionName, 'audius_search');
      assert.match(res.speechReply, /could not search Audius: Audius did not answer/);
      assert.doesNotMatch(res.speechReply, /No tracks found/);
    } finally {
      globalThis.fetch = stub;
    }
  });
});
