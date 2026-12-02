import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseChain, formatChainPlan } from '../src/workspace/jarvis/voice/kevo-chain';
import { createPlaylist, listPlaylists, findTracksByGenreOrArtist } from '../src/workspace/jarvis/voice/kevo-playlists';
import { buildDigest } from '../src/workspace/jarvis/voice/kevo-digest';

describe('Kevo multi-action chain', () => {
  it('splits on and/then', () => {
    const steps = parseChain('set a timer for 5 minutes and take a note about the meeting then play some music');
    assert.equal(steps.length, 3);
    assert.equal(steps[0].actionHint, 'timer');
    assert.equal(steps[1].actionHint, 'note');
    assert.equal(steps[2].actionHint, 'music');
  });

  it('formats a plan', () => {
    const plan = formatChainPlan(parseChain('weather and news'));
    assert.ok(plan.includes('2 things'));
  });
});

describe('Kevo local playlists', () => {
  it('creates and lists a playlist', () => {
    const tracks = [
      { title: 'Song A', artist: 'Artist', genre: 'rock' },
      { title: 'Song B', genre: 'jazz' },
    ];
    const msg = createPlaylist('Workout', findTracksByGenreOrArtist(tracks, 'rock'));
    assert.ok(msg.includes('Created playlist "Workout"'));
    assert.ok(listPlaylists().includes('Workout'));
  });
});

describe('Kevo morning digest', () => {
  it('builds a multi-part briefing', () => {
    const text = buildDigest({
      time: 'It is 8 AM.',
      weather: 'Sunny, 22 degrees.',
      news: 'Top story: local team wins.',
      shopping: 'You have milk on the list.',
    });
    assert.ok(text.includes('briefing'));
    assert.ok(text.includes('Sunny'));
    assert.ok(text.includes('milk'));
  });
});
