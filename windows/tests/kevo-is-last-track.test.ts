import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatIsLastTrack } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo is last track in queue', () => {
  it('reports last when no upcoming', () => {
    assert.equal(formatIsLastTrack(0), 'Yes, this is the last song in the queue.');
  });

  it('reports more when upcoming exist', () => {
    assert.equal(formatIsLastTrack(1), 'No, there are more songs after this one.');
    assert.equal(formatIsLastTrack(5), 'No, there are more songs after this one.');
  });
});
