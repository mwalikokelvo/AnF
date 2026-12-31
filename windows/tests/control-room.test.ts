// Agent control room core journey: grouped board, validated persisted
// transitions, ACP registry (mock labelled, stdio manual-labelled,
// real HTTP handshake via injected fetch), diff parse + included
// toggle, delegation receipt.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addAgent, attachDiff, board, createSession, delegationReceipt,
  emptyState, loadState, parseDiff, removeAgent, saveState,
  setIncluded, setPinned, testAgent, transitionSession,
} from '../../shared/domain/control-room';

const DIFF = `diff --git a/src/app.py b/src/app.py
--- a/src/app.py
+++ b/src/app.py
@@ -1,3 +1,3 @@
 keep
-old line
+new line
+added line
diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -1 +1,2 @@
 title
+more
`;

test('board groups and transitions persist through storage', () => {
  const state = emptyState();
  const a = createSession(state, { title: 'Fix tests', agent: 'builder',
    task: 'make CI green', status: 'working' });
  createSession(state, { title: 'Needs a decision',
    status: 'needs_attention' });
  createSession(state, { title: 'Long runner', status: 'working',
    pinned: true });
  const groups = board(state);
  assert.equal(groups.needs_attention.length, 1);
  assert.equal(groups.working.length, 1);
  assert.equal(groups.pinned.length, 1);
  transitionSession(state, a.id, 'needs_attention', 'blocked', 'PR #1');
  assert.equal(board(state).needs_attention.length, 2);
  const done = transitionSession(state, a.id, 'done');
  assert.throws(() => transitionSession(state, done.id, 'idle'),
    /cannot move done -> idle/);
  setPinned(state, done.id, true);
  assert.equal(board(state).pinned.length, 2);
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  saveState(storage, state);
  const reloaded = loadState(storage);
  assert.equal(reloaded.sessions.length, 3);
  assert.equal(board(reloaded).pinned.length, 2);
  assert.equal(loadState({ getItem: () => 'junk{', setItem: () => {} })
    .sessions.length, 0);
});

test('registry: mock labelled, validation, remove', async () => {
  const state = emptyState();
  const mock = addAgent(state, { name: 'demo', transport: 'mock' });
  const verdict = await testAgent(state, mock.id);
  assert.equal(verdict.ok, true);
  assert.equal(verdict.mock, true);
  assert.match(verdict.detail, /mock/);
  assert.equal(state.agents[0].lastTest?.ok, true);
  assert.throws(() => addAgent(state, { name: 'demo', transport: 'mock' }),
    /already registered/);
  assert.throws(() => addAgent(state,
    { name: 'x', transport: 'http', target: 'file:///etc/passwd' }),
    /http\(s\)/);
  assert.throws(() => addAgent(state,
    { name: 'x', transport: 'http',
      target: 'http://user:pw@127.0.0.1:9/acp' }), /credentials/);
  assert.throws(() => addAgent(state,
    { name: 'x', transport: 'stdio', target: ' ' }), /command/);
  removeAgent(state, mock.id);
  assert.equal(state.agents.length, 0);
});

test('stdio test is manual-labelled, never a fake pass', async () => {
  const state = emptyState();
  const agent = addAgent(state, { name: 'local', transport: 'stdio',
    target: 'my-agent --acp' });
  const verdict = await testAgent(state, agent.id);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.manual, true);
  assert.match(verdict.detail, /manual/);
});

test('real HTTP handshake via injected fetch', async () => {
  const state = emptyState();
  const agent = addAgent(state, { name: 'web', transport: 'http',
    target: 'http://127.0.0.1:7777/acp' });
  let seenMethod = '';
  const verdict = await testAgent(state, agent.id, async (_url, init) => {
    seenMethod = JSON.parse(init.body).method;
    return { text: async () => JSON.stringify({
      jsonrpc: '2.0', id: 1,
      result: { protocolVersion: 1, agentInfo: { name: 'http-acp' } },
    }) };
  });
  assert.equal(seenMethod, 'initialize');
  assert.equal(verdict.ok, true);
  assert.equal(verdict.mock, false);
  assert.equal(verdict.agentName, 'http-acp');
  const down = await testAgent(state, agent.id, async () => {
    throw new Error('connection refused');
  });
  assert.equal(down.ok, false);
  assert.match(down.detail, /request failed/);
});

test('diff parse, included toggle, receipt export', () => {
  const state = emptyState();
  const s = createSession(state, { title: 'Ship it', agent: 'builder',
    task: 'land the change', status: 'working' });
  const attached = attachDiff(state, s.id, DIFF);
  assert.deepEqual(attached.files.map((f) => f.path),
    ['src/app.py', 'README.md']);
  assert.equal(attached.additions, 3);
  assert.equal(attached.deletions, 1);
  const toggled = setIncluded(state, s.id, ['src/app.py']);
  assert.deepEqual(toggled.included, ['src/app.py']);
  assert.throws(() => setIncluded(state, s.id, ['nope.py']),
    /not in this diff/);
  transitionSession(state, s.id, 'done', '', 'tests green');
  const { data, markdown } = delegationReceipt(state, s.id);
  const diff = data.diff as { filesIncluded: string[];
    filesPending: string[]; additionsIncluded: number };
  assert.deepEqual(diff.filesIncluded, ['src/app.py']);
  assert.deepEqual(diff.filesPending, ['README.md']);
  assert.equal(diff.additionsIncluded, 2);
  assert.match(markdown, /Delegation receipt/);
  assert.match(markdown, /Pending files: README\.md/);
});

test('diff parser: hunk dashes are content, junk refused', () => {
  const parsed = parseDiff(
    'diff --git a/x.md b/x.md\n--- a/x.md\n+++ b/x.md\n' +
    '@@ -1,3 +1,3 @@\n keep\n--- not a header\n+++ also content\n tail\n');
  assert.equal(parsed.files.length, 1);
  assert.equal(parsed.additions, 1);
  assert.equal(parsed.deletions, 1);
  assert.throws(() => parseDiff('not a diff'), /no file diffs/);
  assert.throws(() => parseDiff('x'.repeat(500_001)), /split it/);
});

test('title newlines collapsed (receipt spoof guard)', () => {
  const state = emptyState();
  const s = createSession(state,
    { title: 'real\n- Status: done (spoof)' });
  assert.ok(!s.title.includes('\n'));
});
