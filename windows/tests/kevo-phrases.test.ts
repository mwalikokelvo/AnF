/**
 * Kevo Phase 0 step 0.2: the phrase list (`kevo-phrases.json`) run through `JarvisVoiceAgent` with fake actions.
 * Each entry gets a fresh agent. `before` (optional) lists what was said just before it, for follow-ups.
 * Owner phrases (sessions 1-3) must all pass; variants at least 90%. Failing variants are real gaps, kept on purpose.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Agent } from 'undici';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { clearJarvisHistory } from '../src/workspace/jarvis/voice/jarvis-memory';
import {
  getOpenAITools,
  getKevoSystemPrompt,
  executeKevoToolCalls,
  parseKevoAskResponse,
  ANSWER_ONLY_NOTE,
} from '../src/workspace/jarvis/voice/kevo-actions';

type Phrase = { say: string; expect: string; source: 'session 1' | 'session 2' | 'session 3' | 'variant'; before?: string[]; fixed?: string };

const PHRASES = JSON.parse(readFileSync(new URL('./kevo-phrases.json', import.meta.url), 'utf8')) as Phrase[];
// Gate fetch timeout: Node's fetch (undici) aborts after 300 s with no
// signal, but a cold-cache full prompt (~8,650 tokens) takes 200-300+ s
// to process on a slow CI runner, so the first scored call was aborted
// as `error` (PR #339 rerun). An AbortSignal alone cannot extend that
// 300 s limit — it can only abort earlier — so the fetch also carries a
// custom undici dispatcher with the same 900 s budget for headers and
// body. 900 s covers the cold prompt on the slowest observed runner
// (~13 tok/s needs ~665 s) plus a long generation, while still bounding
// a hung call. (PR #341's 600 s signal did not help: proven locally, a
// 600 s signal against 305 s of delayed headers still aborts at 300 s.)
const GATE_FETCH_TIMEOUT_MS = 900_000;
const SOURCES = ['session 1', 'session 2', 'session 3', 'variant'] as const;
const VOICES = ['Nath', 'Burt', 'Kevo', 'Jean'];
/** Apps the fake computer does not have, so the "not found" follow-ups can be tried. */
const NOT_INSTALLED = /^(photoshop|bravo browser|browser)$/i; // the owner's PC (session 2): plain "browser" is not an app, so "Open browser." fails and its follow-up is tested

function freshAgent(): JarvisVoiceAgent {
  let at = 0;
  const context = {
    followUpExpiryMs: 600_000,
    switchView: () => {},
    playMusic: () => {},
    pauseMusic: () => {},
    nextTrack: () => {},
    openQuickCapture: () => {},
    openApp: async (name: string) => {
      if (NOT_INSTALLED.test(name)) throw new Error(`I could not find an app called ${name} in the Start Menu.`);
      return name;
    },
    openUrl: async () => {},
    searchWeb: async () => {},
    searchMusic: async () => true,
    searchVault: async () => 'Found 1 note.',
    saveQuickNote: async () => {},
    askAI: async (q: string, options?: any) => {
      const serverUrl = process.env.KEVO_LLAMA_SERVER_URL;
      if (!serverUrl) return `An answer to: ${q}`;

      const tools = getOpenAITools();
      const system = getKevoSystemPrompt();
      const messages = [
        { role: 'system', content: system },
        ...(options?.history ?? []).map((t: any) => ({ role: t.role, content: t.text })),
        { role: 'user', content: options?.answerOnly ? q + ANSWER_ONLY_NOTE : q },
      ];

      const resp = await fetch(`${serverUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(GATE_FETCH_TIMEOUT_MS),
        dispatcher: new Agent({
          headersTimeout: GATE_FETCH_TIMEOUT_MS,
          bodyTimeout: GATE_FETCH_TIMEOUT_MS,
        }),
        body: JSON.stringify({
          model: 'coucou-local',
          messages,
          tools,
          tool_choice: 'auto',
          // Deterministic gate: sampling at 0.3 made pass/fail a coin
          // flip near the 95% threshold (94.7% / owner session 10/11
          // one run, green on sibling PRs the same hour). Greedy +
          // fixed seed measures the routing, not the dice.
          // Thresholds unchanged.
          temperature: 0,
          seed: 42,
          chat_template_kwargs: { enable_thinking: false },
        }),
      });

      if (!resp.ok) {
        throw new Error(`Offline model error ${resp.status}`);
      }

      const data = await resp.json();
      const reply = parseKevoAskResponse(data);
      if (reply.tool_calls && reply.tool_calls.length > 0 && !options?.answerOnly) {
        const executed = await executeKevoToolCalls(reply.tool_calls, context, options?.onPart);
        return { text: executed.speechReply || reply.text || '', actionName: executed.actionName };
      }
      return { text: reply.text || '', actionName: 'ai_conversation' };
    },
    voiceNames: () => VOICES,
    changeVoice: (name?: string) => (name ? VOICES.find((v) => v.toLowerCase() === name) ?? null : VOICES[(at = (at + 1) % VOICES.length)]),
    announce: () => {},
  };
  return new JarvisVoiceAgent(context);
}

async function actionFor(phrase: Phrase): Promise<string> {
  clearJarvisHistory();
  const agent = freshAgent();
  try {
    for (const earlier of phrase.before ?? []) await agent.processVoiceInput(earlier);
    return (await agent.processVoiceInput(phrase.say)).actionName;
  } finally {
    agent.dispose(); // timers set by a phrase must not keep the test running
    clearJarvisHistory();
  }
}

describe('Kevo phrase list', () => {
  it('is well formed, with at least 60 variants', () => {
    for (const p of PHRASES) {
      assert.ok(typeof p.say === 'string' && p.say.trim(), JSON.stringify(p));
      assert.match(p.expect, /^[a-z_]+(\+[a-z_]+)*$/, JSON.stringify(p));
      assert.ok((SOURCES as readonly string[]).includes(p.source), JSON.stringify(p));
      if (p.fixed !== undefined) {
        assert.ok(typeof p.fixed === 'string' && p.fixed.trim(), JSON.stringify(p));
      }
    }
    assert.ok(PHRASES.filter((p) => p.source === 'variant').length >= 60);
    assert.ok(PHRASES.some((p) => Boolean(p.fixed)), 'must contain fixed entries');
    for (const source of SOURCES.slice(0, 3)) assert.ok(PHRASES.some((p) => p.source === source), source);
  });

  it('owner phrases pass 100%, fixed entries pass 100%, variants at least 90%', async () => {
    const failures: Record<string, string[]> = {};
    const fixedFailures: string[] = [];
    const lines: string[] = [];
    for (const source of SOURCES) {
      const group = PHRASES.filter((p) => p.source === source);
      failures[source] = [];
      for (const p of group) {
        const got = await actionFor(p);
        if (got !== p.expect) {
          const failMsg = `"${p.say}"${p.before ? ` (after ${JSON.stringify(p.before)})` : ''}: expected ${p.expect}, got ${got}`;
          failures[source].push(failMsg);
          if (p.fixed) {
            fixedFailures.push(`[${p.fixed}] ${failMsg}`);
          }
        }
      }
      const passed = group.length - failures[source].length;
      lines.push(`${source}: ${passed}/${group.length} (${((100 * passed) / group.length).toFixed(1)}%)`);
    }
    console.log(`Kevo phrase list pass rate\n  ${lines.join('\n  ')}`);
    if (failures.variant.length) console.log(`Variants Kevo does not handle yet:\n  ${failures.variant.join('\n  ')}`);
    if (fixedFailures.length) console.log(`Fixed entries that failed:\n  ${fixedFailures.join('\n  ')}`);

    const owner = [...failures['session 1'], ...failures['session 2'], ...failures['session 3']];
    assert.deepEqual(owner, [], 'every owner phrase from sessions 1-3 must pass');
    assert.deepEqual(fixedFailures, [], `fixed entries must keep passing (100% required):\n${fixedFailures.join('\n')}`);
    const variants = PHRASES.filter((p) => p.source === 'variant').length;
    assert.ok((variants - failures.variant.length) / variants >= 0.9, `variants below 90%:\n${failures.variant.join('\n')}`);

    const totalCount = PHRASES.length;
    const totalFailed = Object.values(failures).reduce((sum, f) => sum + f.length, 0);
    const overallRate = (totalCount - totalFailed) / totalCount;
    if (process.env.KEVO_CI_GATE) {
      assert.ok(
        overallRate >= 0.95,
        `Overall phrase list pass rate (${(overallRate * 100).toFixed(1)}%) is below the 95% CI gate threshold!`
      );
    }
  });
});
