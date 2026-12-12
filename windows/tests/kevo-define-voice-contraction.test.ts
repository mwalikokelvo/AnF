import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseDefineRequest } from '../src/workspace/jarvis/voice/kevo-dictionary';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// "what's the meaning of X" was understood, but the same contraction with "definition" was not.
describe('dictionary by voice: "what\'s the definition of"', () => {
  it('hears the contracted question like "what is the definition of"', () => {
    assert.equal(parseDefineRequest("what's the definition of serendipity"), 'serendipity');
    assert.equal(parseDefineRequest("What's the definition of ephemeral?"), 'ephemeral');
    assert.equal(parseDefineRequest("what’s the definition of serendipity"), 'serendipity');
    assert.equal(parseDefineRequest("Kevo, what's the definition of the word ubiquitous please"), 'ubiquitous');
  });
  it('still leaves this/that and longer questions alone', () => {
    assert.equal(parseDefineRequest("what's the definition of this"), null);
    assert.equal(parseDefineRequest("what's the definition of that?"), null);
    assert.equal(parseDefineRequest("what's the definition of success in business"), null);
    assert.equal(parseDefineRequest("what's the definition"), null);
  });
});

describe('dictionary by voice: contracted definition (dispatcher)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  it('"what\'s the definition of serendipity?" reads the dictionary definition', async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (url: any) => {
      urls.push(String(url));
      return { ok: true, status: 200, json: async () => [{ word: 'serendipity', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'the chance finding of something good.' }] }] }] } as any;
    }) as typeof fetch;
    const a = new JarvisVoiceAgent({ switchView: () => {}, askAI: async () => 'AI' } as any);
    const res = await a.processVoiceInput("What's the definition of serendipity?");
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /chance finding/);
    assert.deepEqual(urls, ['https://api.dictionaryapi.dev/api/v2/entries/en/serendipity']);
  });
});
