import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNextTrackTitle } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo next track title', () => {
  it('names the next track', () => {
    assert.equal(formatNextTrackTitle('Summer Song'), 'Next is Summer Song.');
  });

  it('reports none when missing', () => {
    assert.equal(formatNextTrackTitle(undefined), 'There is no next song in the queue.');
    assert.equal(formatNextTrackTitle(''), 'There is no next song in the queue.');
  });
});
