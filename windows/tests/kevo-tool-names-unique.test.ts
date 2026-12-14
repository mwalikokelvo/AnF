import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEVO_ACTIONS, KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, getActionByName, getAllActions, getOpenAITools, selectKevoTools,
  type OpenAITool,
} from '../src/workspace/jarvis/voice/kevo-actions';

// AnF Queued #3 (Dec 14, 2026): the AI tool list Kevo sends to the local model
// must never name a tool twice. The Dec 11 duplicate `conversation_recap` was
// caught only by tsc; this guard catches it in `npm test`. (Grok, Test Writer)

/** Names that appear more than once, each listed once, in first-seen order. */
function duplicateToolNames(tools: Array<OpenAITool | { name: string }>): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const t of tools) {
    const name = 'function' in t ? t.function.name : t.name;
    if (seen.has(name) && !dupes.includes(name)) dupes.push(name);
    seen.add(name);
  }
  return dupes;
}

describe('Kevo AI tool names are unique', () => {
  it('the registry lists every action name once', () => {
    assert.ok(KEVO_ACTIONS.length > 50, `registry looks empty: ${KEVO_ACTIONS.length}`);
    assert.deepEqual(duplicateToolNames(KEVO_ACTIONS), []);
    assert.deepEqual(duplicateToolNames(getAllActions()), []);
  });

  it('the full tool list sent to the model has one entry per action, with unique names', () => {
    const tools = getOpenAITools();
    assert.equal(tools.length, KEVO_ACTIONS.length);
    assert.deepEqual(duplicateToolNames(tools), []);
  });

  it('every name looks up its own action (a second action with the same name would shadow the first)', () => {
    for (const action of KEVO_ACTIONS) assert.equal(getActionByName(action.name), action, action.name);
  });

  it('every name is a valid function name for the OpenAI-style tools API', () => {
    for (const action of KEVO_ACTIONS) assert.match(action.name, /^[a-zA-Z0-9_-]{1,64}$/, action.name);
  });

  it('narrow, broad and full selections never repeat a name', () => {
    const queries = ['what did we talk about', 'recap our conversation', 'play some music', 'set a timer for 5 minutes',
      'convert 5 km to miles', 'what is the weather', 'remind me to pray at 7', 'roll two dice', ''];
    for (const q of queries) {
      for (const limit of [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, KEVO_ACTIONS.length]) {
        const sel = selectKevoTools(q, [{ role: 'user', text: 'and the recap again' }], limit);
        assert.deepEqual(duplicateToolNames(sel.tools), [], `${q} @${limit}`);
        assert.equal(new Set(sel.names).size, sel.names.length, `${q} @${limit}`);
        assert.deepEqual(sel.tools.map((t) => t.function.name), sel.names, `${q} @${limit}`);
      }
    }
  });

  it('the guard fails on an injected duplicate (the Dec 11 conversation_recap case)', () => {
    const recap = getOpenAITools(['conversation_recap']);
    assert.equal(recap.length, 1);
    assert.deepEqual(duplicateToolNames([...getOpenAITools(), ...recap]), ['conversation_recap']);
    assert.deepEqual(duplicateToolNames([...KEVO_ACTIONS, { name: 'conversation_recap' }, { name: 'tell_time' }, { name: 'tell_time' }]), ['conversation_recap', 'tell_time']);
    // getOpenAITools passes the names it is given straight through, so a caller
    // that repeats a name would send it twice; selectKevoTools dedupes first.
    assert.deepEqual(duplicateToolNames(getOpenAITools(['tell_time', 'tell_time'])), ['tell_time']);
  });
});
