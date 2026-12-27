import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendJarvisTurn,
  clearJarvisHistory,
  formatJarvisHistoryForPrompt,
  getJarvisHistory,
  selectJarvisSession,
  JARVIS_SESSION_IDLE_MS,
  healHistory,
  rememberFact,
  listFacts,
  deleteFact,
  clearFacts,
  formatRememberedFactsForPrompt,
  rememberExperience,
  listExperiences,
  hasValidExperience,
  formatExperiencesForPrompt,
  syncJarvisHistoryFromNative,
  type JarvisTurn,
  type KevoFact,
  type KevoExperience,
} from '../src/workspace/jarvis/voice/jarvis-memory.js';
import { Bridge } from '../src/core/bridge.js';

describe('Kevo conversational memory', () => {
  beforeEach(() => {
    clearJarvisHistory();
  });

  it('stores turns and formats a prompt transcript', () => {
    appendJarvisTurn('user', 'What time is rehearsal?');
    appendJarvisTurn('assistant', 'I do not have your calendar, sir.');
    const hist = getJarvisHistory();
    assert.equal(hist.length, 2);
    const prompt = formatJarvisHistoryForPrompt();
    assert.match(prompt, /User: What time is rehearsal\?/);
    assert.match(prompt, /Kevo: I do not have your calendar/);
  });

  it('drops a saved history where Kevo answered itself in a loop, and keeps ordinary repeats', () => {
    const turn = (role: 'user' | 'assistant', text: string) => ({ role, text, at: 0 });
    const long = 'I see that you are having trouble with the offline runtime. Could you check the system requirements again?';
    assert.deepEqual(healHistory([turn('user', 'hi'), turn('assistant', long), turn('user', long), turn('assistant', long)]), []);
    const normal = [turn('user', 'a'), turn('assistant', 'I do not have your calendar, sir.'), turn('user', 'b'), turn('assistant', 'I do not have your calendar, sir.')];
    assert.equal(healHistory(normal), normal);
    const apart = [turn('assistant', long), turn('assistant', 'Something else entirely.'), turn('assistant', long)];
    assert.equal(healHistory(apart), apart);
  });

  it('keeps only the last 20 turns', () => {
    for (let i = 0; i < 25; i++) {
      appendJarvisTurn('user', `msg-${i}`);
      appendJarvisTurn('assistant', `ack-${i}`);
    }
    assert.equal(getJarvisHistory().length, 20);
    assert.equal(getJarvisHistory()[0].text, 'msg-15');
  });

  it('remembers facts, lists them, and supports category queries', async () => {
    await clearFacts();

    const fact1 = await rememberFact('Prefers dark chocolate', 'diet');
    assert.strictEqual(fact1.fact, 'Prefers dark chocolate');
    assert.strictEqual(fact1.category, 'diet');
    assert.ok(fact1.id.startsWith('fact_'));

    const fact2 = await rememberFact('Writes code in TypeScript');
    assert.strictEqual(fact2.category, 'general');

    const all = await listFacts();
    assert.strictEqual(all.length, 2);

    const filtered = await listFacts('chocolate');
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].id, fact1.id);
  });

  it('deletes specific facts and clears all facts', async () => {
    await clearFacts();
    const fact = await rememberFact('Temporary memory');
    assert.strictEqual((await listFacts()).length, 1);

    const deleted = await deleteFact(fact.id);
    assert.strictEqual(deleted, true);
    assert.strictEqual((await listFacts()).length, 0);

    await rememberFact('Memory 1');
    await rememberFact('Memory 2');
    assert.strictEqual((await listFacts()).length, 2);

    const cleared = await clearFacts();
    assert.strictEqual(cleared, true);
    assert.strictEqual((await listFacts()).length, 0);
  });

  it('formats remembered facts cleanly for prompt injection', () => {
    const facts: KevoFact[] = [
      { id: '1', fact: 'Likes jazz', category: 'music', created_at: 1, updated_at: 1 },
      { id: '2', fact: 'Uses Windows 11', category: 'device', created_at: 2, updated_at: 2 },
    ];
    const promptSection = formatRememberedFactsForPrompt(facts);
    assert.match(promptSection, /# Remembered Facts/);
    assert.match(promptSection, /- \[music\] Likes jazz/);
    assert.match(promptSection, /- \[device\] Uses Windows 11/);
  });

  it('syncs history from native Bridge when available', async () => {
    clearJarvisHistory();
    const orig = Bridge.kevoMemoryLoadHistory;
    const origWindow = (globalThis as any).window;
    try {
      (globalThis as any).window = {
        __TAURI__: { core: { invoke: async () => {} } },
      };
      Bridge.kevoMemoryLoadHistory = async (limit?: number) => [
        { id: 't1', role: 'user', text: 'Restored turn', at: 12345 },
        { id: 't2', role: 'assistant', text: 'Restored reply', at: 12346 },
      ];
      await syncJarvisHistoryFromNative();
      const history = getJarvisHistory();
      assert.strictEqual(history.length, 2);
      assert.strictEqual(history[0].text, 'Restored turn');
      assert.strictEqual(history[1].text, 'Restored reply');
    } finally {
      Bridge.kevoMemoryLoadHistory = orig;
      (globalThis as any).window = origWindow;
    }
  });

  it('survives simulated restart and permanently removes deleted facts from prompts', async () => {
    await clearFacts();
    const fact1 = await rememberFact('Likes green tea', 'beverage');
    const fact2 = await rememberFact('Lives in Nairobi', 'location');

    let currentFacts = await listFacts();
    assert.strictEqual(currentFacts.length, 2);
    let prompt = formatRememberedFactsForPrompt(currentFacts);
    assert.match(prompt, /Likes green tea/);
    assert.match(prompt, /Lives in Nairobi/);

    // Delete fact1
    const deleted = await deleteFact(fact1.id);
    assert.strictEqual(deleted, true);

    // Verify deleted fact never appears in list or prompt
    currentFacts = await listFacts();
    assert.strictEqual(currentFacts.length, 1);
    assert.strictEqual(currentFacts[0].id, fact2.id);
    prompt = formatRememberedFactsForPrompt(currentFacts);
    assert.doesNotMatch(prompt, /Likes green tea/);
    assert.match(prompt, /Lives in Nairobi/);
  });

  it('gracefully recovers from corrupted or failing native memory bridge responses', async () => {
    const origList = Bridge.kevoMemoryListFacts;
    const origWindow = (globalThis as any).window;
    try {
      (globalThis as any).window = {
        __TAURI__: { core: { invoke: async () => {} } },
      };
      // Bridge throws or returns corrupted non-array data
      Bridge.kevoMemoryListFacts = async () => {
        throw new Error('Corrupted memory file');
      };
      // Should not throw, should fall back to local store
      const facts = await listFacts();
      assert.ok(Array.isArray(facts));
    } finally {
      Bridge.kevoMemoryListFacts = origList;
      (globalThis as any).window = origWindow;
    }
  });

  it('rejects experience lessons missing cue, lesson, or evidence and stores valid ones', async () => {
    await clearFacts();

    assert.equal(hasValidExperience({ cue: 'on error', lesson: 'retry', evidence: '' }), false);
    assert.equal(hasValidExperience({ cue: '', lesson: 'retry', evidence: 'test passed' }), false);
    assert.equal(hasValidExperience({ cue: 'on error', lesson: '   ', evidence: 'test passed' }), false);

    await assert.rejects(
      () => rememberExperience({ cue: 'audio clip skips', lesson: 'normalize sample rate', evidence: '' }),
      /cue, lesson, and evidence/i
    );

    const saved = await rememberExperience({
      cue: 'user asks to play youtube link with tracking params',
      lesson: 'strip ?si= and utm_* params before resolving stream',
      evidence: 'stripTrackingParams test passes cleanly',
      domain: 'music',
    });

    assert.equal(saved.domain, 'music');
    const listed = await listExperiences('music');
    assert.equal(listed.length, 1);
    assert.equal(listed[0].cue, 'user asks to play youtube link with tracking params');
    assert.equal(listed[0].evidence, 'stripTrackingParams test passes cleanly');

    const prompt = formatExperiencesForPrompt(listed);
    assert.match(prompt, /# Verified Lessons/);
    assert.match(prompt, /\[music\] Cue: user asks to play youtube link/);
    assert.match(prompt, /Evidence: stripTrackingParams test passes cleanly/);
  });
});

describe('Kevo active conversation memory', () => {
  const now = 5_000_000;
  const pair = (at: number, text = 'synthetic'): JarvisTurn[] => [
    { role: 'user', text: text + ' question', at },
    { role: 'assistant', text: text + ' reply', at: at + 1 },
  ];
  it('keeps only the newest contiguous completed pairs across the idle boundary', () => {
    const old = pair(now - JARVIS_SESSION_IDLE_MS - 20);
    const fresh = pair(now - 10);
    const all = [...old, ...fresh];
    assert.deepEqual(selectJarvisSession(all, now), fresh);
    assert.deepEqual(all, [...old, ...fresh]);
    assert.deepEqual(selectJarvisSession(pair(now - JARVIS_SESSION_IDLE_MS - 1), now), []);
    assert.deepEqual(selectJarvisSession(pair(now - JARVIS_SESSION_IDLE_MS), now), pair(now - JARVIS_SESSION_IDLE_MS));
  });
  it('retains identical long answers after an idle gap on native history sync, but heals an active loop', async () => {
    const answer = 'An intentionally repeated synthetic answer is legitimate when the next conversation begins after a long idle gap.';
    const first = pair(now - JARVIS_SESSION_IDLE_MS - 2);
    first[1].text = answer;
    const second = pair(first[1].at + JARVIS_SESSION_IDLE_MS);
    second[1].text = answer;
    const separated = [...first, ...second];
    assert.equal(healHistory(separated), separated);
    const sameSession = [...first, ...pair(second[0].at - 1)];
    sameSession[3].text = answer;
    assert.deepEqual(healHistory(sameSession), []);
    const originalWindow = (globalThis as any).window;
    const originalLoad = Bridge.kevoMemoryLoadHistory;
    try {
      (globalThis as any).window = { __TAURI__: { core: { invoke: async () => {} } } };
      Bridge.kevoMemoryLoadHistory = async () => separated.map((t, i) => ({ ...t, id: String(i) }));
      await syncJarvisHistoryFromNative();
      assert.deepEqual(getJarvisHistory(), separated);
      assert.deepEqual(selectJarvisSession(getJarvisHistory(), now), second);
      Bridge.kevoMemoryLoadHistory = async () => sameSession.map((t, i) => ({ ...t, id: String(i) }));
      await syncJarvisHistoryFromNative();
      assert.deepEqual(getJarvisHistory(), []);
    } finally {
      Bridge.kevoMemoryLoadHistory = originalLoad;
      (globalThis as any).window = originalWindow;
      clearJarvisHistory();
    }
  });
  it('does not skip invalid, incomplete, future or backwards turns', () => {
    const fresh = pair(now - 10);
    assert.deepEqual(selectJarvisSession([...fresh, { role: 'user', text: 'unfinished', at: now }], now), []);
    assert.deepEqual(selectJarvisSession(pair(now), now), []);
    assert.deepEqual(selectJarvisSession([fresh[1], fresh[0]], now), []);
    assert.deepEqual(selectJarvisSession([{ ...fresh[0], at: NaN }, fresh[1]], now), []);
    assert.deepEqual(selectJarvisSession([{ ...fresh[0], at: now }, fresh[1]], now), []);
    assert.deepEqual(selectJarvisSession([...pair(now - 2), ...fresh], now), fresh);
  });
  it('caps turn count and character budget without cutting or skipping pairs', () => {
    const all = Array.from({ length: 6 }, (_, i) => pair(now - 20 + i * 2)).flat();
    assert.deepEqual(selectJarvisSession(all, now), all.slice(-8));
    const huge = pair(now - 10, 'x'.repeat(7000));
    assert.deepEqual(selectJarvisSession([...pair(now - 20), ...huge], now), []);
    const large = pair(now - 10, 'x'.repeat(3990));
    assert.deepEqual(selectJarvisSession([...pair(now - 20, 'y'.repeat(3990)), ...large], now), large);
  });
});
