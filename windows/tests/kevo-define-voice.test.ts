import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseDefineRequest } from '../src/workspace/jarvis/voice/kevo-dictionary';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('parseDefineRequest', () => {
  it('hears the usual ways to ask for a definition', () => {
    assert.equal(parseDefineRequest('define serendipity'), 'serendipity');
    assert.equal(parseDefineRequest('Kevo, define the word serendipity please.'), 'serendipity');
    assert.equal(parseDefineRequest('What does serendipity mean?'), 'serendipity');
    assert.equal(parseDefineRequest('what does the word ephemeral mean'), 'ephemeral');
    assert.equal(parseDefineRequest('what is the definition of ubiquitous'), 'ubiquitous');
    assert.equal(parseDefineRequest("what's the meaning of ubiquitous"), 'ubiquitous');
    assert.equal(parseDefineRequest('meaning of ubiquitous'), 'ubiquitous');
    assert.equal(parseDefineRequest('what does serendipity mean?'), 'serendipity');
  });
  it('leaves phrases, ideas and other commands for the AI or their own handler', () => {
    assert.equal(parseDefineRequest('what does this mean'), null);
    assert.equal(parseDefineRequest('what does that mean?'), null);
    assert.equal(parseDefineRequest('what does love mean to you'), null);
    assert.equal(parseDefineRequest('define success in business'), null);
    assert.equal(parseDefineRequest('what does the fox say'), null);
    assert.equal(parseDefineRequest('how do you spell serendipity'), null);
    assert.equal(parseDefineRequest('define'), null);
  });
});

describe('dictionary by voice (dispatcher)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  function stub(status: number, body: unknown) {
    const urls: string[] = [];
    globalThis.fetch = (async (url: any) => {
      urls.push(String(url));
      return { ok: status >= 200 && status < 300, status, json: async () => body } as any;
    }) as typeof fetch;
    return urls;
  }
  const entry = [{ word: 'serendipity', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'the chance finding of something good.' }] }] }];

  it('"define serendipity" reads the dictionary definition', async () => {
    const urls = stub(200, entry);
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('define serendipity');
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /serendipity: As a noun: the chance finding of something good\./);
    assert.deepEqual(urls, ['https://api.dictionaryapi.dev/api/v2/entries/en/serendipity']);
  });
  it('"what does serendipity mean?" works too', async () => {
    stub(200, entry);
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what does serendipity mean?');
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /chance finding/);
  });
  it('says when the dictionary has no entry', async () => {
    stub(404, {});
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('define qzxv');
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /no entry for qzxv/);
  });
  it('says when the dictionary cannot be reached', async () => {
    globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('define serendipity');
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /could not look that word up/);
  });
  it('respects the online lookups switch', async () => {
    const urls = stub(200, entry);
    const a = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false } as any);
    const res = await a.processVoiceInput('define serendipity');
    assert.equal(res.actionName, 'define_word');
    assert.match(res.speechReply, /Online lookups are off/);
    assert.equal(urls.length, 0);
  });
});
