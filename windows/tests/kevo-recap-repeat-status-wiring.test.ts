import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEVO_ACTIONS } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { clearJarvisHistory } from '../src/workspace/jarvis/voice/jarvis-memory';
import { formatRecap } from '../src/workspace/jarvis/voice/kevo-recap';

// Follow-up to the staged recap / repeat / status features (7212f5d1, 46393581, 2e5c3087).

describe('recap, repeat and status: registered once', () => {
  it('kevo-actions.ts imports each module once, so the typecheck passes', () => {
    const src = readFileSync(new URL('../src/workspace/jarvis/voice/kevo-actions.ts', import.meta.url), 'utf8');
    const imports = src.match(/^import \{ formatRecap \} from '\.\/kevo-recap';$/gm) ?? [];
    assert.equal(imports.length, 1);
  });
  it('lists conversation_recap, repeat_last and status_check exactly once', () => {
    for (const name of ['conversation_recap', 'repeat_last', 'status_check']) {
      assert.equal(KEVO_ACTIONS.filter((a) => a.name === name).length, 1, name);
    }
    const names = KEVO_ACTIONS.map((a) => a.name);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  });
});

describe('repeat: "say it again" and "again" repeat the last thing Kevo said', () => {
  const make = () => {
    clearJarvisHistory();
    return new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => false,
      askAI: async () => 'Paris is the capital of France.',
    } as any);
  };
  for (const phrase of ['say it again', 'again', 'Kevo, say it again please.']) {
    it(`"${phrase}" repeats a local reply said after the last AI answer`, async () => {
      const agent = make();
      await agent.processVoiceInput('what is the capital of France');
      const joke = await agent.processVoiceInput('tell me a joke');
      assert.equal(joke.actionName, 'tell_joke');
      const again = await agent.processVoiceInput(phrase);
      assert.equal(again.speechReply, joke.speechReply);
      agent.dispose();
    });
  }
  it('agrees with "say that again"', async () => {
    const agent = make();
    const time = await agent.processVoiceInput('what time is it');
    const a = await agent.processVoiceInput('say that again');
    const b = await agent.processVoiceInput('say it again');
    assert.equal(a.speechReply, time.speechReply);
    assert.equal(b.speechReply, time.speechReply);
    agent.dispose();
  });
  it('says nothing was said yet when nothing was said', async () => {
    const agent = make();
    const r = await agent.processVoiceInput('say it again');
    assert.match(r.speechReply, /not said anything yet/);
    agent.dispose();
  });
});

describe('recap wording', () => {
  it('does not double the full stop at the end of a turn', () => {
    const reply = formatRecap([
      { role: 'user', text: 'What is the capital of France?', at: 1 },
      { role: 'assistant', text: 'Paris is the capital of France.', at: 2 },
    ]);
    assert.equal(reply, 'Here is the recent conversation: You: What is the capital of France? I: Paris is the capital of France.');
  });
});

describe('status check', () => {
  it('answers "how are you" and "are you there"', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false } as any);
    for (const q of ['how are you', 'Kevo, how are you?', 'are you there']) {
      const r = await agent.processVoiceInput(q);
      assert.equal(r.actionName, 'status_check', q);
    }
    agent.dispose();
  });
});
