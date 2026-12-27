import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  ackMessage, addNode, enqueueMessage, exportBundle, importBundle, initialMesh,
  markSent, meshReceipt, parseMeshState, presenceOf, recordHeartbeat,
  removeNode, transportHealth, watcherAlerts, MAX_NODES,
} from '../src/workspace/mesh-presence.js';

const T0 = Date.parse('2026-12-24T12:00:00Z');
const min = (n: number) => T0 + n * 60000;
const withPhone = () => addNode(initialMesh(), { name: 'Phone', kind: 'phone', transport: 'relay' }, T0).state;

describe('device mesh presence', () => {
  test('add validates name, kind, transport, duplicates, cap, credential-shaped names', () => {
    assert.equal(addNode(initialMesh(), { name: ' ', kind: 'phone', transport: 'relay' }, T0).ok, false);
    assert.equal(addNode(initialMesh(), { name: 'X', kind: 'rocket', transport: 'relay' }, T0).ok, false);
    assert.equal(addNode(initialMesh(), { name: 'X', kind: 'phone', transport: 'smoke-signal' }, T0).ok, false);
    assert.equal(addNode(initialMesh(), { name: 'sk-abcdef123456', kind: 'phone', transport: 'relay' }, T0).ok, false);
    const s = withPhone();
    assert.equal(addNode(s, { name: 'phone', kind: 'phone', transport: 'lan' }, T0).ok, false, 'duplicate name refused');
    let full = initialMesh();
    for (let i = 0; i < MAX_NODES; i++) full = addNode(full, { name: `Device ${i}`, kind: 'other', transport: 'manual' }, T0).state;
    assert.equal(addNode(full, { name: 'One more', kind: 'other', transport: 'manual' }, T0).ok, false);
  });

  test('presence ladder: never → fresh → recent → stale → lost', () => {
    let s = withPhone();
    assert.equal(presenceOf(s.nodes[0], T0), 'never');
    s = recordHeartbeat(s, s.nodes[0].id, T0).state;
    assert.equal(presenceOf(s.nodes[0], min(5)), 'fresh');
    assert.equal(presenceOf(s.nodes[0], min(30)), 'recent');
    assert.equal(presenceOf(s.nodes[0], min(31)), 'stale');
    assert.equal(presenceOf(s.nodes[0], min(24 * 60 + 1)), 'lost');
  });

  test('heartbeat telemetry ranges validated; unknown stays unknown', () => {
    const s = withPhone(); const id = s.nodes[0].id;
    assert.equal(recordHeartbeat(s, id, T0, { batteryPct: 101 }).ok, false);
    assert.equal(recordHeartbeat(s, id, T0, { signalDbm: 5 }).ok, false);
    assert.equal(recordHeartbeat(s, id, T0, { hops: 1.5 }).ok, false);
    const r = recordHeartbeat(s, id, T0, { batteryPct: 82 });
    assert.equal(r.ok, true);
    assert.equal(r.state.nodes[0].telemetry.signalDbm, undefined);
    assert.match(meshReceipt(r.state, T0), /battery 82% · signal unknown/);
  });

  test('a heartbeat older than the last heard is refused — presence never rewinds', () => {
    let s = withPhone(); const id = s.nodes[0].id;
    s = recordHeartbeat(s, id, min(10)).state;
    const replay = recordHeartbeat(s, id, min(5));
    assert.equal(replay.ok, false);
    assert.match(replay.reason, /never rewinds/);
    assert.equal(replay.state.nodes[0].heartbeats, 1);
  });

  test('watcher alerts rank high first: lost, low battery, stale, weak signal, many hops', () => {
    let s = withPhone();
    s = addNode(s, { name: 'Laptop', kind: 'laptop', transport: 'tunnel' }, T0).state;
    const [phone, laptop] = s.nodes;
    s = recordHeartbeat(s, phone.id, T0, { batteryPct: 8, signalDbm: -95, hops: 5 }).state;
    const alerts = watcherAlerts(s, min(25 * 60));
    assert.equal(alerts[0].severity, 'high');
    assert.match(alerts[0].message, /lost|battery 8%/);
    assert.ok(alerts.some((a) => /never heard/.test(a.message) && a.node === 'Laptop'));
    assert.ok(alerts.some((a) => /weak signal -95/.test(a.message)));
    assert.ok(alerts.some((a) => /5 hops/.test(a.message)));
    void laptop;
    const calm = recordHeartbeat(withPhone(), withPhone().nodes[0].id, T0, { batteryPct: 90, signalDbm: -60, hops: 1 }).state;
    assert.deepEqual(watcherAlerts(calm, min(2)), []);
  });

  test('transport health verdicts: unknown until heard, healthy, degraded, down', () => {
    let s = withPhone();
    assert.equal(transportHealth(s, T0)[0].verdict, 'unknown');
    s = recordHeartbeat(s, s.nodes[0].id, T0).state;
    assert.equal(transportHealth(s, min(2))[0].verdict, 'healthy');
    s = addNode(s, { name: 'Tablet', kind: 'tablet', transport: 'relay' }, T0).state;
    assert.equal(transportHealth(s, min(2))[0].verdict, 'degraded');
    assert.equal(transportHealth(s, min(25 * 60))[0].verdict, 'down');
  });

  test('receipt leads with no-probing honesty and counts presence', () => {
    let s = withPhone();
    s = recordHeartbeat(s, s.nodes[0].id, T0, { batteryPct: 55 }).state;
    const r = meshReceipt(s, min(3));
    assert.match(r, /probed no radio, network, or device/);
    assert.match(r, /Devices: 1 · fresh 1/);
    assert.match(r, /relay: healthy \(1\/1/);
    assert.match(meshReceipt(initialMesh(), T0), /No devices on the list yet/);
  });

  test('remove only removes a listed device', () => {
    const s = withPhone();
    assert.equal(removeNode(s, 'node-999').ok, false);
    const r = removeNode(s, s.nodes[0].id);
    assert.equal(r.ok, true);
    assert.equal(r.state.nodes.length, 0);
  });

  test('store-and-forward: queue, export, import dedupe, ack receipt', () => {
    let a = withPhone(); const phoneId = a.nodes[0].id;
    const q = enqueueMessage(a, { to: phoneId, body: 'Meet at the gate at six' }, T0);
    assert.equal(q.ok, true); a = q.state;
    assert.match(q.reason, /not sent/);
    const bundle = exportBundle(a, T0);
    a = markSent(a, T0).state;
    assert.equal(a.messages[0].status, 'sent');
    // Receiving device imports; second import dedupes by id.
    let b = initialMesh();
    const first = importBundle(b, bundle, min(10)); b = first.state;
    assert.equal(first.report.added, 1);
    assert.equal(b.messages[0].hops, 1);
    assert.equal(b.messages[0].status, 'queued');
    const second = importBundle(b, bundle, min(11)); b = second.state;
    assert.equal(second.report.duplicates, 1);
    assert.equal(b.messages.length, 1);
    // Ack on sender proves delivery; duplicate ack ignored.
    const ack = ackMessage(a, a.messages[0].id, min(12));
    assert.equal(ack.ok, true);
    assert.match(ack.reason, /delivery proven/);
    assert.equal(ackMessage(ack.state, a.messages[0].id, min(13)).ok, false);
    assert.match(meshReceipt(ack.state, min(13)), /1 acked/);
  });

  test('queue guards: credential body, unknown recipient, expiry, hop limit, invalid bundle', () => {
    const s = withPhone(); const id = s.nodes[0].id;
    assert.equal(enqueueMessage(s, { to: id, body: 'password: hunter2' }, T0).ok, false);
    assert.equal(enqueueMessage(s, { to: 'node-999', body: 'hi' }, T0).ok, false);
    assert.equal(enqueueMessage(s, { to: id, body: 'x'.repeat(1001) }, T0).ok, false);
    // TTL expiry: exported after expiry carries nothing.
    let a = enqueueMessage(s, { to: id, body: 'short lived', ttlMin: 30 }, T0).state;
    assert.equal(JSON.parse(exportBundle(a, min(31))).messages.length, 0);
    assert.match(meshReceipt(a, min(31)), /1 expired/);
    // Hop limit 0: any import is past the limit.
    a = enqueueMessage(s, { to: 'broadcast', body: 'local only', hopLimit: 0 }, T0).state;
    const imp = importBundle(initialMesh(), exportBundle(a, T0), min(1));
    assert.equal(imp.report.overHop, 1);
    assert.equal(imp.report.added, 0);
    // Invalid bundles import nothing.
    assert.equal(importBundle(initialMesh(), 'not json', T0).ok, false);
    assert.equal(importBundle(initialMesh(), '{"kind":"other","version":1,"messages":[]}', T0).ok, false);
    const tampered = importBundle(initialMesh(), JSON.stringify({ kind: 'anf-mesh-bundle', version: 1, exportedAt: T0,
      messages: [{ id: 'msg-x', to: 'broadcast', body: 'token=abc', createdAt: T0, expiresAt: min(60), hopLimit: 3, hops: 0 }] }), T0);
    assert.equal(tampered.report.invalid, 1);
  });

  test('persisted state round-trips; malformed storage falls back empty', () => {
    let s = withPhone();
    s = enqueueMessage(s, { to: 'broadcast', body: 'hello mesh' }, T0).state;
    const restored = parseMeshState(JSON.stringify(s));
    assert.equal(restored.nodes.length, 1);
    assert.equal(restored.messages.length, 1);
    assert.deepEqual(parseMeshState('{broken'), initialMesh());
    assert.deepEqual(parseMeshState(null), initialMesh());
  });
});
