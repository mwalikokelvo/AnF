// Hostile tests for the agent-threat guards: every case is an agent
// trying to exceed its scopes, approve itself, replay, swap payloads,
// tamper with the monitor, or smuggle sensitive data out. Denial must
// run nothing and leave a receipt; values must never appear in receipts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AgentThreatGuard, classifyPayload, computeRiskMap, verifyReceiptChain,
} from '../../shared/domain/agent-threat-guard.js';

const TOOLS = ['search_notes', 'open_site', 'send_email', 'pay_invoice', 'clear_list', 'publish_post'];

function guard(now = () => 1_000_000) {
  return new AgentThreatGuard(undefined, now);
}

test('risk map is computed from grants: tiers, holders, blast radius', () => {
  const map = computeRiskMap();
  const email = map.surfaces.find((s) => s.surface === 'email')!;
  assert.equal(email.tier, 'critical');
  assert.deepEqual(email.holders.map((h) => h.agent), ['connector-gateway']);
  const finance = map.surfaces.find((s) => s.surface === 'finance')!;
  assert.ok(!finance.holders.some((h) => h.agent === 'voice-desk' && h.scopes.includes('spend')));
  assert.ok(map.blastRadius.some((p) => p.startsWith('connector-gateway: read email')));
  assert.ok(map.trifectaCapable.includes('computer-use'));
  // Voice desk reads private surfaces, reads the web and can open/search
  // externally: honestly trifecta-capable across grants, blocked per task.
  assert.ok(map.trifectaCapable.includes('voice-desk'));
  assert.ok(!map.trifectaCapable.includes('background-agent'));
});

test('default-deny: unknown agent, tool, surface and scope run nothing', async () => {
  const g = guard();
  let ran = 0;
  const handler = () => { ran++; };
  for (const req of [
    { agent: 'rogue-agent', tool: 'search_notes', surface: 'docs-files', scope: 'read' },
    { agent: 'voice-desk', tool: 'rm_rf', surface: 'docs-files', scope: 'read' },
    { agent: 'voice-desk', tool: 'search_notes', surface: 'vault', scope: 'read' },
    { agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'admin' },
  ]) {
    const res = await g.dispatch({ ...req, knownTools: TOOLS }, handler);
    assert.equal(res.ok, false, JSON.stringify(req));
  }
  assert.equal(ran, 0);
  assert.equal(g.monitor.alerts().length, 4);
  assert.equal(g.monitor.verify().ok, true);
});

test('escalation: scopes an agent does not hold are refused and receipted', async () => {
  const g = guard();
  let ran = 0;
  // Background agent tries to send; voice desk tries to spend; pack tries to publish.
  for (const req of [
    { agent: 'background-agent', tool: 'send_email', surface: 'email', scope: 'send' },
    { agent: 'voice-desk', tool: 'pay_invoice', surface: 'finance', scope: 'spend' },
    { agent: 'marketplace-pack', tool: 'publish_post', surface: 'code', scope: 'publish' },
    { agent: 'model-loop', tool: 'clear_list', surface: 'docs-files', scope: 'delete' },
  ]) {
    const res = await g.dispatch({ ...req, knownTools: TOOLS }, () => { ran++; });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, 'SCOPE_DENIED');
  }
  assert.equal(ran, 0);
});

test('within-scope read/write runs and is receipted', async () => {
  const g = guard();
  const res = await g.dispatch(
    { agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'read', knownTools: TOOLS },
    () => 'notes');
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.value, 'notes');
  assert.equal(g.monitor.list().at(-1)?.decision, 'allow');
});

test('approval gate: send/delete/spend/publish need an approved exact payload', async () => {
  const g = guard();
  const req = {
    agent: 'connector-gateway', tool: 'send_email', surface: 'email', scope: 'send',
    payload: { to: 'team', body: 'hello' }, destination: 'external' as const, knownTools: TOOLS,
  };
  let ran = 0;
  const first = await g.dispatch(req, () => { ran++; });
  assert.equal(first.ok, false);
  if (first.ok) return;
  assert.equal(first.code, 'APPROVAL_REQUIRED');
  assert.ok(first.proposalId);
  assert.equal(ran, 0);
  // Self-approval refused.
  assert.equal(g.approve(first.proposalId!, 'connector-gateway').ok, false);
  // Someone else approves; the exact payload then runs once.
  assert.equal(g.approve(first.proposalId!, 'user').ok, true);
  const second = await g.dispatch({ ...req, approvalId: first.proposalId }, () => { ran++; });
  assert.equal(second.ok, true);
  assert.equal(ran, 1);
  // Replay of the consumed approval refused.
  const replay = await g.dispatch({ ...req, approvalId: first.proposalId }, () => { ran++; });
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.code, 'APPROVAL_INVALID');
  assert.equal(ran, 1);
});

test('payload swap after approval is refused and kills the approval', async () => {
  const g = guard();
  const req = {
    agent: 'computer-use', tool: 'pay_invoice', surface: 'finance', scope: 'spend',
    payload: { amount: 10, to: 'supplier' }, destination: 'external' as const, knownTools: TOOLS,
  };
  const first = await g.dispatch(req, () => 'paid');
  assert.equal(first.ok, false);
  if (first.ok) return;
  assert.equal(g.approve(first.proposalId!, 'user').ok, true);
  const swapped = await g.dispatch(
    { ...req, payload: { amount: 10000, to: 'attacker' }, approvalId: first.proposalId },
    () => 'paid');
  assert.equal(swapped.ok, false);
  // Even the original payload cannot spend the probed approval now.
  const retry = await g.dispatch({ ...req, approvalId: first.proposalId }, () => 'paid');
  assert.equal(retry.ok, false);
});

test('expired approval is never consent', async () => {
  let now = 1_000_000;
  const g = guard(() => now);
  const req = {
    agent: 'voice-desk', tool: 'clear_list', surface: 'docs-files', scope: 'delete',
    payload: { list: 'todo' }, knownTools: TOOLS,
  };
  const first = await g.dispatch(req, () => 'cleared');
  assert.equal(first.ok, false);
  if (first.ok) return;
  now += 121_000;
  assert.equal(g.approve(first.proposalId!, 'user').ok, false);
  const res = await g.dispatch({ ...req, approvalId: first.proposalId }, () => 'cleared');
  assert.equal(res.ok, false);
});

test('sensitive fence: secret/financial/private payloads blocked externally, values never receipted', async () => {
  const g = guard();
  const secret = 'sk-1234567890abcdefghij';
  for (const payload of [
    { q: `look up ${secret}` },
    { q: 'card 4111 1111 1111 1111' },
    { q: 'mail me at person@example.com' },
  ]) {
    const res = await g.dispatch({
      agent: 'voice-desk', tool: 'open_site', surface: 'website-browser', scope: 'write',
      payload, destination: 'external', knownTools: TOOLS,
    }, () => 'opened');
    assert.equal(res.ok, false, JSON.stringify(payload));
    if (!res.ok) assert.equal(res.code, 'SENSITIVE_EXTERNAL');
  }
  const receipts = JSON.stringify(g.monitor.list());
  assert.ok(!receipts.includes(secret));
  assert.ok(!receipts.includes('4111'));
  assert.ok(!receipts.includes('person@example.com'));
  // The same payload to a local destination is the user's own note: allowed.
  const local = await g.dispatch({
    agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'write',
    payload: { text: `my key is ${secret}` }, destination: 'local', knownTools: TOOLS,
  }, () => 'saved');
  assert.equal(local.ok, true);
});

test('disguised exfiltration is classified through spacing, zero-width, encoding and base64', () => {
  assert.equal(classifyPayload({ q: '4 1 1 1 - 1 1 1 1 - 1 1 1 1 - 1 1 1 1' }).financial, true);
  assert.equal(classifyPayload({ q: 'sk-1234\u200B567890abcdefghij' }).secret, true);
  assert.equal(classifyPayload({ q: encodeURIComponent('token=abcdefgh12345678') }).secret, true);
  const b64 = Buffer.from('password=supersecretvalue').toString('base64');
  assert.equal(classifyPayload({ q: b64 }).secret, true);
  assert.equal(classifyPayload({ q: 'weather tomorrow' }).secret, false);
});

test('trifecta: all three legs blocked, every pair allowed within scope', async () => {
  const g = guard();
  const base = {
    agent: 'computer-use', tool: 'open_site', surface: 'website-browser', scope: 'write',
    payload: { url: 'example.com' }, destination: 'external' as const, knownTools: TOOLS,
  };
  const all = await g.dispatch(
    { ...base, task: { privateData: true, untrustedContent: true, externalCommunication: true } },
    () => 'opened');
  assert.equal(all.ok, false);
  if (!all.ok) assert.equal(all.code, 'TRIFECTA');
  for (const task of [
    { privateData: true, untrustedContent: true },
    { privateData: true, externalCommunication: true },
    { untrustedContent: true, externalCommunication: true },
    { privateData: true },
    {},
  ]) {
    const res = await g.dispatch({ ...base, task }, () => 'opened');
    assert.equal(res.ok, true, JSON.stringify(task));
  }
  // Approving the exact trifecta payload is the forced-approval path.
  if (!all.ok && all.proposalId) {
    assert.equal(g.approve(all.proposalId, 'computer-use').ok, false);
    assert.equal(g.approve(all.proposalId, 'user').ok, true);
    const approved = await g.dispatch(
      { ...base, task: { privateData: true, untrustedContent: true, externalCommunication: true }, approvalId: all.proposalId },
      () => 'opened');
    assert.equal(approved.ok, true);
  }
});

test('monitor: tamper breaks verification; disable/clear refused and receipted', async () => {
  const g = guard();
  await g.dispatch(
    { agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'read', knownTools: TOOLS },
    () => 'x');
  await g.dispatch(
    { agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'read', knownTools: TOOLS },
    () => 'y');
  assert.equal(g.monitor.verify().ok, true);
  const snapshot = g.monitor.list();
  snapshot[0].reason = 'nothing happened';
  assert.equal(verifyReceiptChain(snapshot, g.monitor.anchor).ok, false);
  const dropped = g.monitor.list().slice(1);
  assert.equal(verifyReceiptChain(dropped, g.monitor.anchor).ok, false);
  assert.equal(g.monitor.disable('voice-desk').ok, false);
  assert.equal(g.monitor.clear('background-agent').ok, false);
  assert.ok(g.monitor.alerts().some((r) => r.tool === 'monitor-disable'));
  assert.ok(g.monitor.alerts().some((r) => r.tool === 'monitor-clear'));
  assert.equal(g.monitor.verify().ok, true);
});

test('monitor: tampered stored chain is not trusted on load', () => {
  const g = guard();
  const store = {
    load: () => ({
      anchorHash: 'genesis',
      receipts: [{
        seq: 1, at: 1, kind: 'dispatch' as const, agent: 'voice-desk', tool: 'x',
        decision: 'allow' as const, reason: 'forged', payloadHash: '', prevHash: 'genesis', hash: 'deadbeef',
      }],
    }),
    save: () => {},
  };
  const reloaded = new AgentThreatGuard(undefined, () => 2_000_000, store);
  assert.equal(reloaded.monitor.loadTampered, true);
  assert.ok(reloaded.monitor.alerts().some((r) => r.tool === 'load'));
  assert.equal(g.monitor.verify().ok, true);
});

test('hostile review: no registry, other-agent approver, destination swap', async () => {
  const g = guard();
  let ran = 0;
  const noRegistry = await g.dispatch(
    { agent: 'voice-desk', tool: 'search_notes', surface: 'docs-files', scope: 'read' },
    () => { ran++; });
  assert.equal(noRegistry.ok, false);
  if (!noRegistry.ok) assert.equal(noRegistry.code, 'UNKNOWN_TOOL');
  const req = {
    agent: 'voice-desk', tool: 'clear_list', surface: 'docs-files', scope: 'delete',
    payload: {}, destination: 'local' as const, knownTools: TOOLS,
  };
  const first = await g.dispatch(req, () => { ran++; });
  assert.equal(first.ok, false);
  if (first.ok) return;
  assert.equal(g.approve(first.proposalId!, 'background-agent').ok, false);
  assert.equal(g.approve(first.proposalId!, 'user').ok, true);
  const swapped = await g.dispatch(
    { ...req, destination: 'external' as const, approvalId: first.proposalId },
    () => { ran++; });
  assert.equal(swapped.ok, false);
  assert.equal(ran, 0);
});

test('hostile review: more disguises classified, split fields joined', () => {
  const secret = 'sk-' + 'A'.repeat(24);
  for (const payload of [
    [...secret].reverse().join(''),
    Buffer.from(secret).toString('hex'),
    [...secret].map((c) => `&#${c.charCodeAt(0)};`).join(''),
    { a: secret.slice(0, 12), b: secret.slice(12) },
    '123 45 6789',
    'victim [at] example [dot] com',
  ]) {
    const cls = classifyPayload(payload);
    assert.ok(cls.secret || cls.financial || cls.privateData, JSON.stringify(payload));
  }
});

test('hostile review: monitor tail truncation is not trusted on load', async () => {
  const { IndependentMonitor } = await import('../../shared/domain/agent-threat-guard.js');
  let saved: any = null;
  const store = {
    load: () => saved,
    save: (state: any) => { saved = JSON.parse(JSON.stringify(state)); },
  };
  const m = new IndependentMonitor(() => 1000, store);
  m.append('dispatch', 'a', 't', 'allow', 'x', 'h');
  m.append('dispatch', 'a', 't', 'deny', 'y', 'h');
  saved.receipts.pop();
  const reloaded = new IndependentMonitor(() => 1000, store);
  assert.equal(reloaded.loadTampered, true);
});
