import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isStatusRequest, statusReply } from '../src/workspace/jarvis/voice/kevo-status';

describe('status check', () => {
  it('detects status phrases', () => {
    assert.equal(isStatusRequest('how are you'), true);
    assert.equal(isStatusRequest("how's it going"), true);
    assert.equal(isStatusRequest('status'), true);
    assert.equal(isStatusRequest('play a song'), false);
  });

  it('returns a ready reply', () => {
    assert.match(statusReply(), /ready to help/);
  });
});
