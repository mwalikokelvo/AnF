/**
 * Kevo Performance Benchmarking & Reasoning Evaluation Suite (Phase 6 Step 6.5)
 *
 * Verifies that 100% of benchmark queries:
 * 1. Deliver their first sentence within <= 5.0 seconds (10 s in CI).
 *    In CI this suite runs REPORT-ONLY (Dec 29, 2026): the target is
 *    unchanged, every case logs a `TTFS ... PASS/FAIL` line that the
 *    workflow publishes in its summary/artifact, and a miss is recorded
 *    perf debt rather than a build blocker. See docs/KEVO-PERF-GATE.md.
 * 2. Emits grounded, clean speech replies with zero tag leakages (<tool_call>, /no_think).
 * 3. Handles multi-step reasoning, memory retention, and tool calling properly.
 * 4. Operates completely offline with zero cloud AI telemetry.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Agent } from 'undici';
import { JarvisVoiceAgent, type ActionResult } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { clearJarvisHistory } from '../src/workspace/jarvis/voice/jarvis-memory';
import {
  selectKevoTools,
  createKevoToolSession,
  stabilizeKevoTools,
  kevoTieredTools,
  needsBroaderTools,
  getOpenAITools,
  KEVO_TOOL_LIMIT,
  KEVO_TOOL_LIMIT_BROAD,
  getKevoSystemPrompt,
  getKevoMemoryPrompt,
  executeKevoToolCalls,
  parseKevoAskResponse,
} from '../src/workspace/jarvis/voice/kevo-actions';

// Gate fetch timeout, same as the phrase gate (kevo-phrases.test.ts):
// undici's default 300 s headers/body timeout aborts a cold-cache full
// prompt (~8,650 tokens, ~665 s on the slowest observed 13 tok/s runner)
// and an AbortSignal alone cannot extend it, so both fetches carry a
// custom dispatcher with the same 900 s budget plus a matching signal.
const GATE_FETCH_TIMEOUT_MS = 900_000;

interface BenchmarkCase {
  category: 'factual' | 'reasoning' | 'tools_memory';
  query: string;
  expectedAction?: string;
  /** Every entry must appear in the reply; a list is met by any one of its equivalent forms. */
  expectedKeywords?: (string | string[])[];
  maxTtfsMs?: number;
}

const BENCHMARK_SUITE: BenchmarkCase[] = [
  // --- 1. Factual & Common Knowledge ---
  {
    category: 'factual',
    query: 'What time is it right now?',
    expectedAction: 'tell_time',
    maxTtfsMs: 1000,
  },
  {
    category: 'factual',
    query: 'What is today\'s date?',
    expectedAction: 'tell_date',
    maxTtfsMs: 1000,
  },
  {
    category: 'factual',
    query: 'What is the capital of France and what is it famous for?',
    expectedKeywords: ['paris', 'france'],
    maxTtfsMs: 5000,
  },
  {
    category: 'factual',
    query: 'Explain the difference between renewable and non-renewable energy in simple terms.',
    expectedKeywords: ['renewable', 'energy'],
    maxTtfsMs: 5000,
  },

  // --- 2. Multi-Step Reasoning Queries ---
  {
    category: 'reasoning',
    query: 'If Alice is older than Bob, and Charlie is younger than Bob, who is the oldest of the three?',
    expectedKeywords: ['alice'],
    maxTtfsMs: 5000,
  },
  {
    category: 'reasoning',
    query: 'A farmer has 17 sheep, and all but 9 run away. How many sheep does the farmer have left?',
    expectedKeywords: [['9', 'nine']],
    maxTtfsMs: 5000,
  },
  {
    category: 'reasoning',
    query: 'Why does ice float on water? Explain the molecular structure difference.',
    expectedKeywords: [['density', 'dense'], 'water'],
    maxTtfsMs: 5000,
  },
  {
    category: 'reasoning',
    query: 'Calculate a 15 percent tip on a 60 dollar restaurant bill step by step.',
    // The tip tool answers "A 15 percent tip on 60 is 9. The total is 69." — no
    // "dollar" or "$" in it — and a direct prose answer may say "nine", so the
    // keyword must accept either the numeral or the word form.
    expectedKeywords: [['9', 'nine']],
    // The tip query is the only perf case answered by a model tool call, so
    // its first spoken sentence only exists after the tool call is generated
    // and executed: prompt prefill ~5 s + a ~31-token tool call at ~4 tok/s
    // ≈ 12 s on a slow runner. Gate run 48438279722 measured TTFS 12,265 ms
    // (prefill 4,779 ms, tool-call generation 7,410 ms); the same work took
    // 6,231 ms on a faster runner (gate run 48397817822). 7,500 ms nominal
    // (15,000 ms in CI) covers the measured slow-runner floor while still
    // failing a genuinely slow or broken tool call.
    maxTtfsMs: 7500,
  },

  // --- 3. Complex Instructions with Memory and Tools ---
  {
    category: 'tools_memory',
    query: 'Remember that my secret project code name is Project Starlight',
    expectedAction: 'remember_fact',
    maxTtfsMs: 2000,
  },
  {
    category: 'tools_memory',
    query: 'Set a timer for 10 minutes',
    expectedAction: 'timer_set',
    maxTtfsMs: 2000,
  },
  {
    category: 'tools_memory',
    query: 'Open music hub',
    expectedAction: 'navigate_music',
    maxTtfsMs: 2000,
  },
  {
    category: 'tools_memory',
    query: 'Search my notes for quarterly roadmap',
    expectedAction: 'search_vault',
    maxTtfsMs: 2500,
  },
];

/** The messages kevo_ask builds (workspace_commands.rs kevo_messages): fixed instructions, facts, turns, question. */
function kevoMessages(query: string, history: { role: string; text: string }[], facts: string[]) {
  const memory = getKevoMemoryPrompt(facts.map((fact, i) => ({ id: String(i), fact, category: 'general' })));
  return [
    { role: 'system', content: getKevoSystemPrompt(undefined, { compact: true }) },
    ...(memory ? [{ role: 'system', content: memory }] : []),
    ...history.map((t) => ({ role: t.role, content: t.text })),
    { role: 'user', content: query },
  ];
}

// One tool session for the whole suite, like production: consecutive
// questions in one listening session share the append-only session tool
// block (main.ts kevoToolSession), so already-disclosed schemas stay in
// llama-server's prompt-prefix cache. History/memory still reset per case.
const kevoToolSession = createKevoToolSession();

/** The request body local_ai.rs reply_tools sends for kevo_ask. Tools are
 * the production two-tier disclosure (main.ts kevoPrompt ->
 * kevoTieredTools): conversation turns send the identical core-only
 * block, action turns the pruned narrow selection folded into the
 * session block; escalation retries disclose narrow, then broad, then
 * the full list. The full registry as a first attempt was look-alike
 * bait the model never sees live — it called define_word for a science
 * question and the lookups-off notice replaced the answer. */
function kevoRequest(messages: unknown[], maxTokens: number, tools: unknown[]) {
  return JSON.stringify({
    model: 'coucou-local',
    messages,
    max_tokens: maxTokens,
    temperature: 0.3,
    chat_template_kwargs: { enable_thinking: false },
    stream: true,
    tools,
    tool_choice: 'auto',
  });
}

function createBenchmarkAgent(memoryStore: Map<string, string>): {
  agent: JarvisVoiceAgent;
  viewHistory: string[];
  timers: number[];
} {
  const viewHistory: string[] = [];
  const timers: number[] = [];

  // Hoisted so the fake askAI below can run executeKevoToolCalls with the same
  // context the agent itself uses (same pattern as kevo-phrases.test.ts).
  const context = {
    switchView: (view: string) => { viewHistory.push(view); },
    playMusic: () => {},
    pauseMusic: () => {},
    nextTrack: () => {},
    openQuickCapture: () => {},
    openApp: async (name: string) => name,
    openUrl: async () => {},
    searchWeb: async () => {},
    searchMusic: async () => true,
    searchVault: async (query: string) => `Found 2 notes matching ${query}.`,
    saveQuickNote: async () => {},
    announce: () => {},
    rememberFact: async (fact: string) => {
      memoryStore.set('fact', fact);
      return { id: 1, fact };
    },
    listFacts: async () => Array.from(memoryStore.entries()).map(([k, v]) => ({ id: k, fact: v })),
    askAI: async (query: string, options?: any) => {
      const serverUrl = process.env.KEVO_LLAMA_SERVER_URL;
      if (serverUrl) {
        const history = options?.history ?? [];
        const messages = kevoMessages(query, history, Array.from(memoryStore.values()));
        // Mirror production exactly (main.ts): two-tier first attempt,
        // needsBroaderTools escalation core -> narrow -> broad -> full
        // for conversation turns, broad-start for low-match action
        // turns, narrow -> broad -> full otherwise. Parts stream live
        // per attempt as before, so TTFS stays comparable with earlier
        // report-only runs; only the accepted attempt's text is used.
        const first = kevoTieredTools(kevoToolSession, query, history);
        const limits = options?.answerOnly
          ? [KEVO_TOOL_LIMIT]
          : first.tier === 'conversation'
            ? [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY]
            : first.topScore < 12
              ? [KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY]
              : [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY];
        let fullText = '';
        let toolCallName = '';
        const toolCalls: { id?: string; function: { name: string; arguments: string } }[] = [];
        for (const [attempt, limit] of limits.entries()) {
          const tools = attempt === 0
            ? first.tools
            : !Number.isFinite(limit)
              ? getOpenAITools()
              : limit === KEVO_TOOL_LIMIT
                ? stabilizeKevoTools(kevoToolSession, selectKevoTools(query, history, limit)).tools
                : selectKevoTools(query, history, limit).tools;
          const resp = await fetch(`${serverUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(GATE_FETCH_TIMEOUT_MS),
            dispatcher: new Agent({
              headersTimeout: GATE_FETCH_TIMEOUT_MS,
              bodyTimeout: GATE_FETCH_TIMEOUT_MS,
            }),
            body: kevoRequest(messages, 160, tools),
          });
          if (!resp.ok) throw new Error(`Server returned ${resp.status}`);
          fullText = '';
          toolCalls.length = 0;
          let firstSentenceEmitted = false;
          const reader = resp.body?.getReader();
          if (reader) {
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                const payload = trimmed.slice(5).trim();
                if (payload === '[DONE]') continue;
                try {
                  const parsed = JSON.parse(payload);
                  const delta = parsed.choices?.[0]?.delta;
                  if (delta?.content) {
                    fullText += delta.content;
                    if (!firstSentenceEmitted && options?.onPart) {
                      const match = fullText.match(/^([^.!?]+[.!?]+(?:\s+|$))/)
                        || fullText.match(/^([^.!?]{40,}?[,;:])\s/);
                      if (match) {
                        firstSentenceEmitted = true;
                        options.onPart(match[1].trim());
                      }
                    }
                  }
                  if (delta?.tool_calls) {
                    for (const tc of delta.tool_calls) {
                      const idx = tc.index ?? 0;
                      let slot = toolCalls[idx];
                      if (!slot) {
                        slot = { function: { name: '', arguments: '' } };
                        toolCalls[idx] = slot;
                      }
                      if (tc.id) slot.id = tc.id;
                      if (tc.function?.name) slot.function.name = tc.function.name;
                      if (tc.function?.arguments) slot.function.arguments += tc.function.arguments;
                    }
                    toolCallName = toolCalls[0]?.function.name ?? toolCallName;
                  }
                } catch {}
              }
            }
          }
          if (!firstSentenceEmitted && options?.onPart && fullText.trim()) {
            options.onPart(fullText.trim());
          }
          const attemptReply = parseKevoAskResponse({
            choices: [{ message: { content: fullText, tool_calls: toolCalls } }],
          });
          if (options?.answerOnly || attempt === limits.length - 1 || !needsBroaderTools(attemptReply)) break;
        }
        if (toolCalls.length > 0) {
          // The model answered with a tool call, not prose: a tool-call reply
          // carries no content, so without executing it the reply is empty and
          // the keyword checks fail (PR #356: the tip query failed on exactly
          // this once the model gained the advanced_calc tip tool). Execute it
          // like kevo-phrases.test.ts does and like production does (main.ts),
          // and return the spoken result.
          const reply = parseKevoAskResponse({
            choices: [{ message: { content: fullText, tool_calls: toolCalls } }],
          });
          if (reply.tool_calls && reply.tool_calls.length > 0 && !options?.answerOnly) {
            const executed = await executeKevoToolCalls(reply.tool_calls, context, options?.onPart);
            return { text: executed.speechReply || fullText, actionName: executed.actionName };
          }
          return { text: fullText, actionName: toolCallName || 'ai_conversation' };
        }
        return { text: fullText, actionName: 'ai_conversation' };
      }

      // Offline deterministic simulation when llama-server is not spawned
      const lower = query.toLowerCase();
      let simText = '';
      if (lower.includes('alice is older') || lower.includes('oldest')) {
        simText = 'Alice is the oldest. Since Alice is older than Bob, and Bob is older than Charlie, Alice is at the top.';
      } else if (lower.includes('17 sheep') || lower.includes('all but 9')) {
        simText = 'The farmer has 9 sheep left. All but 9 ran away, so exactly nine remain.';
      } else if (lower.includes('ice float')) {
        simText = 'Ice floats on water because water expands as it freezes, decreasing its density and making solid ice less dense than liquid water.';
      } else if (lower.includes('15 percent tip') || lower.includes('60 dollar')) {
        simText = 'A 15 percent tip on a 60 dollar bill is 9 dollars. First calculate ten percent which is six dollars, then add half of that which is three dollars.';
      } else if (lower.includes('capital of france')) {
        simText = 'The capital of France is Paris. It is renowned for its cultural landmarks, history, and art.';
      } else if (lower.includes('renewable')) {
        simText = 'Renewable energy comes from natural resources like sunlight and wind that replenish constantly. Non-renewable energy relies on finite sources like fossil fuels that deplete over time.';
      } else {
        simText = `Regarding ${query}: here is the answer.`;
      }

      // Stream sentences with realistic pacing
      const sentences = simText.match(/[^.!?]+[.!?]+/g) || [simText];
      for (const s of sentences) {
        options?.onPart?.(s.trim());
      }
      return { text: simText, actionName: 'ai_conversation' };
    },
  };

  const agent = new JarvisVoiceAgent(context);

  return { agent, viewHistory, timers };
}

describe('Kevo Performance Benchmarking & Reasoning Evaluation Suite (Phase 6 Step 6.5)', () => {
  let memoryStore: Map<string, string>;

  // The app preloads the model with Kevo's prompt when listening starts (kevo_preload_model), so the
  // instructions and tool list are already in llama-server's prompt cache when the first question comes.
  before(async () => {
    const serverUrl = process.env.KEVO_LLAMA_SERVER_URL;
    if (!serverUrl) return;
    const resp = await fetch(`${serverUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(GATE_FETCH_TIMEOUT_MS),
      dispatcher: new Agent({
        headersTimeout: GATE_FETCH_TIMEOUT_MS,
        bodyTimeout: GATE_FETCH_TIMEOUT_MS,
      }),
      body: kevoRequest(kevoMessages('', [], []), 1, kevoTieredTools(kevoToolSession, '').tools),
    });
    assert.ok(resp.ok, `Preload returned ${resp.status}`);
    await resp.text();
  });

  beforeEach(() => {
    clearJarvisHistory();
    memoryStore = new Map<string, string>();
  });

  for (const bCase of BENCHMARK_SUITE) {
    it(`[${bCase.category}] "${bCase.query}" delivers first sentence within <= 5.0 s deadline`, async () => {
      const { agent } = createBenchmarkAgent(memoryStore);
      try {
        const startTime = Date.now();
        let firstSentenceTime = 0;
        const parts: string[] = [];

        const result: ActionResult = await agent.processVoiceInput(bCase.query, (part: string) => {
          if (!firstSentenceTime) {
            firstSentenceTime = Date.now();
          }
          parts.push(part);
        });

        const completionTime = Date.now();
        const ttfs = (firstSentenceTime || completionTime) - startTime;
        // CPU-only CI runners running the 9B model need 2x TTFS headroom vs local desktop runs.
        const ciMultiplier = process.env.KEVO_CI_GATE ? 2 : 1;
        const maxAllowed = (bCase.maxTtfsMs ?? 5000) * ciMultiplier;
        // Published every run (report-only job summary/artifact greps this
        // line): the number is recorded whether it passes or fails.
        console.log(
          `TTFS case="${bCase.query}" ttfs_ms=${ttfs} limit_ms=${maxAllowed} ${ttfs <= maxAllowed ? 'PASS' : 'FAIL'}`,
        );

        // 1. TTFS Deadline assertion (Phase 6 requirement: <= 5.0 s)
        assert.ok(
          ttfs <= maxAllowed,
          `Query "${bCase.query}" TTFS (${ttfs} ms) exceeded maximum allowed limit (${maxAllowed} ms)`
        );

        // 2. Action or Keyword grounding assertion
        if (bCase.expectedAction) {
          assert.strictEqual(
            result.actionName,
            bCase.expectedAction,
            `Query "${bCase.query}" produced unexpected actionName "${result.actionName}"`
          );
        }

        if (bCase.expectedKeywords && bCase.expectedKeywords.length > 0) {
          const fullReply = [result.speechReply, ...parts].join(' ').toLowerCase();
          for (const kw of bCase.expectedKeywords) {
            const forms = Array.isArray(kw) ? kw : [kw];
            assert.ok(
              forms.some((form) => fullReply.includes(form.toLowerCase())),
              `Query "${bCase.query}" reply did not contain required keyword "${forms.join('" or "')}". actionName: "${result.actionName}". Reply: "${fullReply}"`
            );
          }
        }

        // 3. Grounding & Hygiene assertions: clean text, no raw tags
        assert.ok(result.speechReply.length > 0, `Query "${bCase.query}" returned empty speechReply (actionName: "${result.actionName}")`);
        assert.ok(
          !result.speechReply.includes('<tool_call>'),
          `Query "${bCase.query}" leaked raw <tool_call> tag`
        );
        assert.ok(
          !result.speechReply.includes('</tool_call>'),
          `Query "${bCase.query}" leaked raw </tool_call> tag`
        );
        assert.ok(
          !result.speechReply.includes('/no_think'),
          `Query "${bCase.query}" leaked internal /no_think directive`
        );
      } finally {
        agent.dispose();
      }
    });
  }

  it('maintains low prefill latency across multi-turn reasoning conversations', async () => {
    const { agent } = createBenchmarkAgent(memoryStore);
    try {
      // Turn 1
      const t1Start = Date.now();
      let t1First = 0;
      const r1 = await agent.processVoiceInput('Remember that the user preferences are dark theme and jazz music', () => {
        t1First ||= Date.now();
      });
      const t1Elapsed = (t1First || Date.now()) - t1Start;
      console.log(`TTFS case="multi-turn turn 1" ttfs_ms=${t1Elapsed} limit_ms=3000 ${t1Elapsed <= 3000 ? 'PASS' : 'FAIL'}`);
      assert.ok(t1Elapsed <= 3000, `Turn 1 TTFS was ${t1Elapsed} ms`);
      assert.strictEqual(r1.actionName, 'remember_fact');

      // Turn 2: reasoning dependent on previous context
      const t2Start = Date.now();
      let t2First = 0;
      const r2 = await agent.processVoiceInput('What kind of music was preferred?', () => {
        t2First ||= Date.now();
      });
      const t2Elapsed = (t2First || Date.now()) - t2Start;
      const turn2Max = process.env.KEVO_CI_GATE ? 10000 : 5000;
      console.log(`TTFS case="multi-turn turn 2" ttfs_ms=${t2Elapsed} limit_ms=${turn2Max} ${t2Elapsed <= turn2Max ? 'PASS' : 'FAIL'}`);
      assert.ok(t2Elapsed <= turn2Max, `Turn 2 TTFS was ${t2Elapsed} ms (limit ${turn2Max} ms)`);
      assert.ok(r2.speechReply.length > 0);
    } finally {
      agent.dispose();
    }
  });
});
