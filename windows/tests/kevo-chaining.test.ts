import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent, splitRequests } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { parseRadioSearchRequest } from '../src/workspace/jarvis/voice/kevo-radio-search';

describe('Kevo multi-action chaining: splitting', () => {
  it('splits two commands joined by "and" or "and then"', () => {
    const cases: [string, string[]][] = [
      ['play music and tell me the time', ['play music', 'tell me the time']],
      ['pause the music and tell me a joke', ['pause the music', 'tell me a joke']],
      ['play music and flip a coin', ['play music', 'flip a coin']],
      ['play music and roll the dice', ['play music', 'roll the dice']],
      ['play music and shuffle', ['play music', 'shuffle']],
      ['play music and repeat this song', ['play music', 'repeat this song']],
      ['play music and add milk to my shopping list', ['play music', 'add milk to my shopping list']],
      ['play music and add write report to my to-do list', ['play music', 'add write report to my to-do list']],
      ['play music and wake me at 7 am', ['play music', 'wake me at 7 am']],
      ['play music and remind me to call mom', ['play music', 'remind me to call mom']],
      ["what's the weather and when does the sun set", ["what's the weather", 'when does the sun set']],
      ['play music and will it rain tomorrow', ['play music', 'will it rain tomorrow']],
      ['play music and what is the air quality', ['play music', 'what is the air quality']],
      ['play music and when is the next holiday', ['play music', 'when is the next holiday']],
      ['play music and how many days until christmas', ['play music', 'how many days until christmas']],
      ['play music and search podcasts for space', ['play music', 'search podcasts for space']],
      ['play music and find a podcast about history', ['play music', 'find a podcast about history']],
      ['play music and what are the lyrics to imagine', ['play music', 'what are the lyrics to imagine']],
      ['play music and crypto price of bitcoin', ['play music', 'crypto price of bitcoin']],
      ["play music and what's the price of ethereum", ['play music', "what's the price of ethereum"]],
      ['play music and football scores', ['play music', 'football scores']],
      ['play music and list my playlists', ['play music', 'list my playlists']],
      ['play music and start a pomodoro for 25 minutes', ['play music', 'start a pomodoro for 25 minutes']],
      ['play music and stop the stopwatch', ['play music', 'stop the stopwatch']],
      ['play music and check off reading', ['play music', 'check off reading']],
      ['play music and tell me the news', ['play music', 'tell me the news']],
      ['play music and translate hello to french', ['play music', 'translate hello to french']],
      ['play music and spell serendipity', ['play music', 'spell serendipity']],
      ['play music and create a playlist called chill', ['play music', 'create a playlist called chill']],
      ['play music and next track', ['play music', 'next track']],
      ['play music and weather this week in nairobi', ['play music', 'weather this week in nairobi']],
      ['tell me a joke and then flip a coin', ['tell me a joke', 'flip a coin']],
      ['set a timer for five minutes, and then play music', ['set a timer for five minutes', 'play music']],
    ];
    for (const [input, expected] of cases) assert.deepEqual(splitRequests(input), expected, input);
  });

  it('does not split song titles, phrases or non-commands', () => {
    for (const one of [
      'play rock and roll',
      'play thunder and weather',
      'what is the difference between cats and dogs',
      'fish and chips',
      'salt and pepper',
      'play music and chill',
      'tell me about the birds and the bees',
      'add milk and eggs to my shopping list',
    ]) assert.deepEqual(splitRequests(one), [one], one);
  });

  it('splits a trailing volume modifier off as its own volume step', () => {
    const cases: [string, string[]][] = [
      ['play jazz radio, but not too loud', ['play jazz radio', 'turn the volume down a bit']],
      ['play jazz radio but not too loud', ['play jazz radio', 'turn the volume down a bit']],
      ['play jazz radio, not too loud', ['play jazz radio', 'turn the volume down a bit']],
      ['play jazz radio, but not too loudly', ['play jazz radio', 'turn the volume down a bit']],
      ['set a timer for five minutes, quietly', ['set a timer for five minutes', 'turn the volume down a bit']],
      ['pause the music and set a timer, quietly', ['pause the music', 'set a timer', 'turn the volume down a bit']],
      ['play music, but not too loud and tell me the time', ['play music', 'tell me the time', 'turn the volume down a bit']],
      ['play music, softly', ['play music', 'turn the volume down a bit']],
      ['play music, keep it down', ['play music', 'turn the volume down a bit']],
      ['play music, a bit quieter', ['play music', 'turn the volume down a bit']],
      ['play music, at a low volume', ['play music', 'turn the volume down a bit']],
      ['play music, loudly', ['play music', 'turn the volume up a bit']],
      ['play jazz, nice and loud', ['play jazz', 'turn the volume up a bit']],
      ['play music, a little louder', ['play music', 'turn the volume up a bit']],
    ];
    for (const [input, expected] of cases) assert.deepEqual(splitRequests(input), expected, input);
  });

  it('does not strip a modifier without a comma or "but", or a bare volume command', () => {
    for (const one of [
      'play say it loudly',
      'play music loudly',
      'turn it down a bit',
      'turn the volume down',
      'quietly',
    ]) assert.deepEqual(splitRequests(one), [one], one);
  });

  it('leaves the radio search query clean once the modifier is split off', () => {
    const [first] = splitRequests('play jazz radio, but not too loud');
    assert.deepEqual(parseRadioSearchRequest(first), { query: 'jazz' });
  });
});

describe('Kevo multi-action chaining: voice', () => {
  it('runs two actions in order and reports both', async () => {
    let paused = false;
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      pauseMusic: () => { paused = true; },
      playMusic: () => { played = true; },
    } as any);
    const res = await agent.processVoiceInput('pause the music and play music');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'pause_music+play_music');
    assert.equal(paused, true);
    assert.equal(played, true);
    assert.match(res.speechReply, /Music paused, sir\./);
    assert.match(res.speechReply, /Resuming your music, sir\./);
    assert.equal(res.status, 'success');
  });

  it('says plainly when the first action is not understood, and still runs the second', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
    } as any);
    const res = await agent.processVoiceInput('turn on the lights and play music');
    assert.equal(played, true);
    assert.equal(res.actionName, 'unknown+play_music');
    assert.match(res.speechReply, /I didn't understand "turn on the lights"\./);
    assert.match(res.speechReply, /Resuming your music, sir\./);
    assert.equal(res.status, 'failure');
  });

  it('runs the second action even when the first fails, and says the first failed', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      getWeather: async () => 'Sunny.',
      weatherEnabled: () => false,
    } as any);
    const res = await agent.processVoiceInput('what is the weather and play music');
    assert.equal(played, true);
    assert.equal(res.actionName, 'weather_off+play_music');
    assert.match(res.speechReply, /Weather is off/);
    assert.match(res.speechReply, /Resuming your music, sir\./);
    assert.equal(res.status, 'failure');
  });

  it('names a failing second action instead of claiming success', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      getWeather: async () => 'Sunny.',
      weatherEnabled: () => false,
    } as any);
    const res = await agent.processVoiceInput('play music and what is the weather');
    assert.equal(played, true);
    assert.equal(res.actionName, 'play_music+weather_off');
    assert.match(res.speechReply, /Weather is off/);
    assert.equal(res.status, 'failure');
  });

  it('chains two list writes through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await agent.processVoiceInput('add chain milk to my shopping list and add chain report to my to-do list');
    assert.equal(res.actionName, 'add_to_shopping_list+todo_add');
    assert.match(res.speechReply, /Added chain milk to your shopping list/);
    assert.match(res.speechReply, /Added chain report/);
    assert.equal(res.status, 'success');
  });

  it('chains play and shuffle through the dispatcher', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      setShuffle: () => true,
      setRepeat: () => 'off',
      getPlaybackModes: () => ({ shuffle: true, repeat: 'off' }),
    } as any);
    const res = await agent.processVoiceInput('play music and shuffle');
    assert.equal(played, true);
    assert.equal(res.actionName, 'play_music+music_shuffle');
    assert.match(res.speechReply, /Shuffle on, sir\./);
    assert.equal(res.status, 'success');
  });

  it('runs a trailing "but not too loud" as a volume step after playing', async () => {
    let played = false;
    let level = 50;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      setMusicVolume: (change: { kind: string }) => {
        if (change.kind === 'down') level -= 10;
        if (change.kind === 'up') level += 10;
        return level;
      },
    } as any);
    const res = await agent.processVoiceInput('play music, but not too loud');
    assert.equal(played, true);
    assert.equal(level, 40);
    assert.equal(res.actionName, 'play_music+volume_down');
    assert.match(res.speechReply, /Resuming your music, sir\./);
    assert.match(res.speechReply, /Music volume 40 percent\./);
    assert.equal(res.status, 'success');
  });

  it('runs a trailing "quietly" as a volume step after the timer', async () => {
    let paused = false;
    let level = 50;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      pauseMusic: () => { paused = true; },
      announce: () => {},
      setMusicVolume: (change: { kind: string }) => {
        if (change.kind === 'down') level -= 10;
        if (change.kind === 'up') level += 10;
        return level;
      },
    } as any);
    try {
      const res = await agent.processVoiceInput('pause the music and set a timer for five minutes, quietly');
      assert.equal(paused, true);
      assert.equal(level, 40);
      assert.equal(res.actionName, 'pause_music+timer_set+volume_down');
      assert.match(res.speechReply, /Music paused, sir\./);
      assert.match(res.speechReply, /Timer set for 5 minutes\./);
      assert.match(res.speechReply, /Music volume 40 percent\./);
      assert.equal(res.status, 'success');
    } finally {
      agent.dispose();
    }
  });
});
