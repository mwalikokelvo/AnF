import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatTrackRemaining } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo track remaining time', () => {
  it('formats remaining time with minutes and seconds', () => {
    assert.equal(formatTrackRemaining(185, 60), 'About 2 minutes 5 seconds left.');
  });

  it('formats remaining time under one minute', () => {
    assert.equal(formatTrackRemaining(45, 10), 'About 35 seconds left.');
  });

  it('handles zero remaining', () => {
    assert.equal(formatTrackRemaining(100, 100), 'About 0 seconds left.');
  });

  it('clamps negative remaining to zero', () => {
    assert.equal(formatTrackRemaining(50, 60), 'About 0 seconds left.');
  });
});
