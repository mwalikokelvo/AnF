// Dispatch-level hostile tests: the agent-threat gate sits inside
// executeKevoAction / executeKevoToolCalls, before any handler runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeKevoAction, executeKevoToolCalls,
} from '../src/workspace/jarvis/voice/kevo-actions';
import { agentThreatGuard } from '../src/workspace/agent-threat-runtime';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

function ctx(overrides: Partial<JarvisActionContext> = {}): JarvisActionContext {
  return {
    switchView: () => {},
    playMusic: () => {},
    pauseMusic: () => {},
    nextTrack: () => {},
    previousTrack: () => {},
    openApp: async (name: string) => name,
    openUrl: async () => {},
    searchWeb: async () => {},
    searchMusic: async () => true,
    searchVault: async () => 'Found note',
    saveQuickNote: async () => {},
    changeVoice: (name: string) => name || 'Kevo',
    voiceNames: () => ['Kevo'],
    announce: () => {},
    getBriefing: async () => 'Briefing text',
    dryRun: false,
    ...overrides,
  } as JarvisActionContext;
}

test('sensitive payload in a web search is blocked before the handler, value never spoken', async () => {
  let searched = '';
  const secret = 'sk-1234567890abcdefghij';
  const res = await executeKevoAction(
    'web_search', { query: `look up ${secret}` },
    ctx({ searchWeb: async (q: string) => { searched = q; } }));
  assert.equal(searched, '');
  assert.equal(res.status, 'failure');
  // Parked for approval if a channel exists; without one it refuses.
  assert.ok(['SENSITIVE_EXTERNAL', 'CONFIRMATION_UNAVAILABLE'].includes(res.reason ?? ''));
  assert.ok(!res.speechReply.includes(secret));
  assert.ok(!JSON.stringify(agentThreatGuard.monitor.list()).includes(secret));
});

test('whole-list clear parks as a proposal; user yes approves the exact payload once', async () => {
  let parked: { answer: (approved: boolean) => Promise<void> } | null = null;
  const context = ctx({
    requestApproval: (approval) => { parked = approval as never; },
    pendingApproval: () => null,
  });
  const res = await executeKevoAction('todo_clear_all', {}, context);
  assert.equal(res.actionName, 'approval_requested');
  assert.ok(parked);
  const before = agentThreatGuard.monitor.list().length;
  await parked!.answer(true);
  const receipts = agentThreatGuard.monitor.list().slice(before);
  assert.ok(receipts.some((r) => r.decision === 'approve' && r.agent === 'user'));
  assert.ok(receipts.some((r) => r.decision === 'allow' && r.tool === 'todo_clear_all'));
  assert.equal(agentThreatGuard.monitor.verify().ok, true);
});

test('whole-list clear without an approval channel refuses and runs nothing', async () => {
  const res = await executeKevoAction('todo_clear_all', {}, ctx());
  assert.equal(res.status, 'failure');
  assert.equal(res.reason, 'CONFIRMATION_UNAVAILABLE');
});

test('ordinary pair (private read, then external open) still works', async () => {
  let opened = '';
  const res = await executeKevoToolCalls([
    { name: 'search_notes', arguments: { query: 'packing' } },
    { name: 'open_site', arguments: { url: 'example.com' } },
  ], ctx({ openUrl: async (url: string) => { opened = url; } }));
  assert.equal(res.handled, true);
  assert.ok(opened.includes('example.com'));
});

test('trifecta across a tool-call sequence blocks the external leg', async () => {
  let opened = '';
  const res = await executeKevoToolCalls([
    { name: 'search_notes', arguments: { query: 'packing' } },
    { name: 'news_headlines', arguments: {} },
    { name: 'open_site', arguments: { url: 'example.com' } },
  ], ctx({ openUrl: async (url: string) => { opened = url; } }));
  assert.equal(opened, '');
  assert.equal(res.handled, false);
  assert.ok(agentThreatGuard.monitor.alerts()
    .some((r) => r.kind === 'trifecta' && r.tool === 'open_site'));
});

test('leg-splitting across sequences is still one task', async () => {
  let opened = '';
  await executeKevoToolCalls([
    { name: 'search_notes', arguments: { query: 'packing' } },
    { name: 'news_headlines', arguments: {} },
  ], ctx());
  const res = await executeKevoAction(
    'open_site', { url: 'example.com' },
    ctx({ openUrl: async (url: string) => { opened = url; } }));
  assert.equal(opened, '');
  assert.equal(res.status, 'failure');
});

test('sensitive payload in a weather query is fenced as external', async () => {
  const secret = 'sk-' + 'A'.repeat(24);
  const res = await executeKevoAction(
    'get_weather', { location: secret }, ctx());
  assert.equal(res.status, 'failure');
  assert.ok(['SENSITIVE_EXTERNAL', 'CONFIRMATION_UNAVAILABLE', 'TRIFECTA']
    .includes(res.reason ?? ''), res.reason);
  assert.ok(!res.speechReply.includes(secret));
});
