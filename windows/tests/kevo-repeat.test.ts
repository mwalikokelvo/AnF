import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isRepeatRequest, lastAssistantReply } from '../src/workspace/jarvis/voice/kevo-repeat';
import type { JarvisTurn } from '../src/workspace/jarvis/voice/jarvis-memory';

describe('repeat last', () => {
  it('detects repeat phrases', () => {
    assert.equal(isRepeatRequest('repeat that'), true);
    assert.equal(isRepeatRequest('say that again'), true);
    assert.equal(isRepeatRequest('what did you say'), true);
    assert.equal(isRepeatRequest('play music'), false);
  });

  it('returns last assistant text or fallback', () => {
    // Note: lastAssistantReply reads from memory; this test checks the fallback path via empty.
    // Full history injection is covered by the recap tests; here we just verify the function shape.
    const reply = lastAssistantReply();
    assert.ok(typeof reply === 'string');
    assert.ok(reply.length > 0);
  });
});
