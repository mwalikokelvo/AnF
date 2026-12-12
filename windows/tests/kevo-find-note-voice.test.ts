import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo find-my-note by voice', () => {
  it('searches the vault for find my note about X', async () => {
    const queries: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchVault: async (q) => {
        queries.push(q);
        return `Found a note about ${q}.`;
      },
    });
    const res = await agent.processVoiceInput('find my note about the meeting');
    assert.equal(res.actionName, 'search_vault');
    assert.deepEqual(queries, ['the meeting']);
    assert.match(res.speechReply ?? '', /meeting/);
  });

  it('searches for do I have a note on X', async () => {
    const queries: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchVault: async (q) => {
        queries.push(q);
        return `No notes for ${q}.`;
      },
    });
    const res = await agent.processVoiceInput('do I have a note on equalizer');
    assert.equal(res.actionName, 'search_vault');
    assert.deepEqual(queries, ['equalizer']);
  });
});
