import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseShuffleRepeatRequest,
  formatShuffleResult,
  formatRepeatResult,
  formatPlaybackModes,
} from '../src/workspace/jarvis/voice/kevo-shuffle-repeat';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo voice shuffle / repeat: parsing', () => {
  it('parses shuffle forms', () => {
    assert.deepEqual(parseShuffleRepeatRequest('shuffle'), { kind: 'shuffle' });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle the queue'), { kind: 'shuffle' });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle the music'), { kind: 'shuffle' });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle the songs'), { kind: 'shuffle' });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle remaining'), { kind: 'shuffle' });
    assert.deepEqual(parseShuffleRepeatRequest('turn shuffle on'), { kind: 'shuffle', on: true });
    assert.deepEqual(parseShuffleRepeatRequest('turn shuffle off'), { kind: 'shuffle', on: false });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle off'), { kind: 'shuffle', on: false });
    assert.deepEqual(parseShuffleRepeatRequest('mix up the queue'), { kind: 'shuffle' });
  });

  it('parses repeat forms', () => {
    assert.deepEqual(parseShuffleRepeatRequest('repeat this song'), { kind: 'repeat', mode: 'track' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat this track'), { kind: 'repeat', mode: 'track' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat this'), { kind: 'repeat', mode: 'track' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat all'), { kind: 'repeat', mode: 'all' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat everything'), { kind: 'repeat', mode: 'all' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat the queue'), { kind: 'repeat', mode: 'all' });
    assert.deepEqual(parseShuffleRepeatRequest('turn repeat on'), { kind: 'repeat', mode: 'all' });
    assert.deepEqual(parseShuffleRepeatRequest('repeat off'), { kind: 'repeat', mode: 'off' });
    assert.deepEqual(parseShuffleRepeatRequest('turn repeat off'), { kind: 'repeat', mode: 'off' });
    assert.deepEqual(parseShuffleRepeatRequest('stop repeating'), { kind: 'repeat', mode: 'off' });
  });

  it('parses mode questions', () => {
    assert.deepEqual(parseShuffleRepeatRequest('is shuffle on'), { kind: 'modes' });
    assert.deepEqual(parseShuffleRepeatRequest('is repeat on'), { kind: 'modes' });
    assert.deepEqual(parseShuffleRepeatRequest('what is the repeat mode'), { kind: 'modes' });
    assert.deepEqual(parseShuffleRepeatRequest('shuffle status'), { kind: 'modes' });
    assert.deepEqual(parseShuffleRepeatRequest('what are the shuffle and repeat settings'), { kind: 'modes' });
  });

  it('does not steal other requests', () => {
    // Bare "repeat" means "say that again" in the dispatcher, not repeat-the-song.
    assert.equal(parseShuffleRepeatRequest('repeat'), null);
    assert.equal(parseShuffleRepeatRequest('repeat that'), null);
    assert.equal(parseShuffleRepeatRequest('say that again'), null);
    assert.equal(parseShuffleRepeatRequest('repeat after me'), null);
    assert.equal(parseShuffleRepeatRequest('play music'), null);
    assert.equal(parseShuffleRepeatRequest('next song'), null);
  });

  it('formats the resulting state', () => {
    assert.equal(formatShuffleResult(true), 'Shuffle on, sir.');
    assert.equal(formatShuffleResult(false), 'Shuffle off, sir.');
    assert.equal(formatRepeatResult('track'), 'Repeating this song, sir.');
    assert.equal(formatRepeatResult('all'), 'Repeating all tracks, sir.');
    assert.equal(formatRepeatResult('off'), 'Repeat off, sir.');
    assert.equal(formatPlaybackModes(true, 'track'), 'Shuffle is on and repeat is set to this song, sir.');
    assert.equal(formatPlaybackModes(false, 'off'), 'Shuffle is off and repeat is off, sir.');
    assert.equal(formatPlaybackModes(true, 'all'), 'Shuffle is on and repeat is set to all, sir.');
  });
});

describe('Kevo voice shuffle / repeat: actions and voice', () => {
  function fakeContext() {
    let shuffle = false;
    let repeat: 'off' | 'all' | 'track' = 'off';
    return {
      ctx: {
        switchView: () => {},
        setShuffle: (on?: boolean) => { shuffle = typeof on === 'boolean' ? on : !shuffle; return shuffle; },
        setRepeat: (mode?: 'off' | 'all' | 'track' | 'cycle') => {
          repeat = !mode || mode === 'cycle' ? ({ off: 'all', all: 'track', track: 'off' } as const)[repeat] : mode;
          return repeat;
        },
        getPlaybackModes: () => ({ shuffle, repeat }),
      } as any,
      state: () => ({ shuffle, repeat }),
    };
  }

  it('executes shuffle / repeat actions via executeKevoAction', async () => {
    assert.ok(getActionByName('music_shuffle'));
    assert.ok(getActionByName('music_repeat'));
    assert.ok(getActionByName('music_playback_modes'));
    const { ctx, state } = fakeContext();

    const on = await executeKevoAction('music_shuffle', { on: true }, ctx);
    assert.equal(on.speechReply, 'Shuffle on, sir.');
    assert.equal(state().shuffle, true);

    const toggled = await executeKevoAction('music_shuffle', {}, ctx);
    assert.equal(toggled.speechReply, 'Shuffle off, sir.');

    const repeat = await executeKevoAction('music_repeat', { mode: 'track' }, ctx);
    assert.equal(repeat.speechReply, 'Repeating this song, sir.');
    assert.equal(state().repeat, 'track');

    const cycled = await executeKevoAction('music_repeat', { mode: 'cycle' }, ctx);
    assert.equal(cycled.speechReply, 'Repeat off, sir.');

    const modes = await executeKevoAction('music_playback_modes', {}, ctx);
    assert.equal(modes.speechReply, 'Shuffle is off and repeat is off, sir.');

    const noHub = await executeKevoAction('music_shuffle', { on: true }, {} as any);
    assert.match(noHub.speechReply, /Shuffle needs the Music Hub/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const { ctx } = fakeContext();
    const agent = new JarvisVoiceAgent(ctx);

    const shuffled = await agent.processVoiceInput('shuffle the queue');
    assert.equal(shuffled.actionName, 'music_shuffle');
    assert.equal(shuffled.speechReply, 'Shuffle on, sir.');

    const off = await agent.processVoiceInput('turn shuffle off');
    assert.equal(off.actionName, 'music_shuffle');
    assert.equal(off.speechReply, 'Shuffle off, sir.');

    const repeated = await agent.processVoiceInput('repeat this song');
    assert.equal(repeated.actionName, 'music_repeat');
    assert.equal(repeated.speechReply, 'Repeating this song, sir.');

    const all = await agent.processVoiceInput('repeat all');
    assert.equal(all.actionName, 'music_repeat');
    assert.equal(all.speechReply, 'Repeating all tracks, sir.');

    const stopped = await agent.processVoiceInput('turn repeat off');
    assert.equal(stopped.actionName, 'music_repeat');
    assert.equal(stopped.speechReply, 'Repeat off, sir.');

    const modes = await agent.processVoiceInput('is shuffle on');
    assert.equal(modes.actionName, 'music_playback_modes');
    assert.match(modes.speechReply, /Shuffle is off and repeat is off/);

    // Bare "repeat" still means "say that again", not repeat-the-song.
    const again = await agent.processVoiceInput('repeat');
    assert.equal(again.actionName, 'repeat');
  });
});
