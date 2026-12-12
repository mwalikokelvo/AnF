import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isRecapRequest, formatRecap } from '../src/workspace/jarvis/voice/kevo-recap';
import type { JarvisTurn } from '../src/workspace/jarvis/voice/jarvis-memory';

describe('conversation recap', () => {
  it('detects recap phrases', () => {
    assert.equal(isRecapRequest('what did i just ask'), true);
    assert.equal(isRecapRequest('kevo, recap our conversation please.'), true);
    assert.equal(isRecapRequest('summarize what we said'), true);
    assert.equal(isRecapRequest('what were we talking about'), true);
    assert.equal(isRecapRequest('play some music'), false);
    assert.equal(isRecapRequest('what is the weather'), false);
  });

  it('formats a short summary from recent turns', () => {
    const turns: JarvisTurn[] = [
      { role: 'user', text: 'What time is it in Tokyo?', at: 1 },
      { role: 'assistant', text: 'It is 10:30 in the morning in Tokyo, sir.', at: 2 },
      { role: 'user', text: 'Set a timer for five minutes.', at: 3 },
    ];
    const reply = formatRecap(turns);
    assert.match(reply, /Here is the recent conversation/);
    assert.match(reply, /You: What time is it in Tokyo/);
    assert.match(reply, /I: It is 10:30/);
    assert.match(reply, /You: Set a timer/);
  });

  it('handles empty history', () => {
    assert.equal(formatRecap([]), 'We have not said anything yet, sir.');
  });

  it('truncates long turns', () => {
    const long = 'a'.repeat(200);
    const turns: JarvisTurn[] = [{ role: 'user', text: long, at: 1 }];
    const reply = formatRecap(turns);
    assert.ok(reply.includes('…'));
    assert.ok(reply.length < 300);
  });
});
