import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ambientStatus, continuityGreeting, isLocalAddress, loadHomeState,
  normalizeHomeState, planScene, presetScenes, renderHomeText,
  saveHomeState, validateDevice, type HomeDevice, type HomeStore,
} from '../../shared/domain/jarvis-home.js';

const lamp: HomeDevice = {id: 'lamp', name: 'Desk lamp', kind: 'light', room: 'Study',
  address: '192.168.1.40', controlUrl: 'http://192.168.1.40/control'};
const plug: HomeDevice = {id: 'plug', name: 'Fan plug', kind: 'plug', room: '',
  address: 'fan.local'};
const lock: HomeDevice = {id: 'lock', name: 'Front door', kind: 'lock', room: 'Hall',
  address: '10.0.0.9', controlUrl: 'http://10.0.0.9/control'};

test('only local addresses are accepted; public routes refused', () => {
  for (const ok of ['192.168.1.40', '10.0.0.9', '172.16.0.5', '127.0.0.1', 'lamp.local', 'localhost'])
    assert.equal(isLocalAddress(ok), true, ok);
  for (const bad of ['8.8.8.8', 'example.com', '172.32.0.1', '', 'https://api.vendor.example/x'])
    assert.equal(isLocalAddress(bad), false, bad);
  assert.match(validateDevice({...lamp, address: '8.8.8.8'})!, /not a local-network/);
  assert.match(validateDevice({...lamp, controlUrl: 'https://cloud.vendor.example/on'})!, /local-network/);
  assert.equal(validateDevice(lamp), null);
});

test('scene verdicts: run with URL, manual without, unknown blocked', () => {
  const scene = {id: 's', name: 'S', steps: [
    {deviceId: 'lamp', action: 'on' as const},
    {deviceId: 'plug', action: 'off' as const},
    {deviceId: 'ghost', action: 'on' as const}]};
  const v = planScene(scene, [lamp, plug], 'tap');
  assert.deepEqual(v.map((x) => x.verdict), ['run', 'manual', 'blocked']);
  assert.match(v[1].reason, /AnF sends nothing/);
});

test('voice never unlocks; unlocking always confirms; locking may run', () => {
  const unlock = {id: 'u', name: 'U', steps: [{deviceId: 'lock', action: 'unlock' as const}]};
  assert.equal(planScene(unlock, [lock], 'voice')[0].verdict, 'confirm');
  assert.match(planScene(unlock, [lock], 'voice')[0].reason, /voice never unlocks/);
  assert.equal(planScene(unlock, [lock], 'tap')[0].verdict, 'confirm');
  const lockUp = {id: 'l', name: 'L', steps: [{deviceId: 'lock', action: 'lock' as const}]};
  assert.equal(planScene(lockUp, [lock], 'voice')[0].verdict, 'run');
});

test('preset scenes derive from the registry only', () => {
  assert.deepEqual(presetScenes([]), []);
  const scenes = presetScenes([lamp, plug, lock]);
  assert.deepEqual(scenes.map((s) => s.id), ['all-off', 'evening', 'lock-up']);
  assert.equal(scenes[0].steps.length, 2);
  assert.equal(scenes[1].steps.length, 1);
});

test('ambient line uses only supplied facts and flags attention', () => {
  const a = ambientStatus({micOn: true, brain: 'local', batteryPct: 82,
    devicesOn: 1, devicesTotal: 3, nextCommitment: 'Mass 5pm'});
  assert.match(a.line, /mic on/); assert.match(a.line, /battery 82%/);
  assert.match(a.line, /1\/3 home devices on/); assert.equal(a.level, 'ok');
  const b = ambientStatus({brain: 'unavailable', batteryPct: 10});
  assert.equal(b.level, 'attention');
  assert.match(b.line, /mic unknown/);
  assert.doesNotMatch(ambientStatus({}).line, /battery/);
});

test('continuity greeting respects personality, gap and threads', () => {
  const p = {addressForm: 'sir', verbosity: 'brief' as const, tone: 'plain' as const};
  const now = 30 * 3_600_000;
  assert.match(continuityGreeting(p, {hour: 9, now}), /Good morning, sir\./);
  assert.match(continuityGreeting(p, {hour: 9, now, lastSeenAt: 0}), /day or more/);
  const g = continuityGreeting(p, {hour: 20, now, openThreads: ['Spanish lesson', 'second']});
  assert.match(g, /Good evening, sir\. Open: Spanish lesson\./);
  assert.doesNotMatch(g, /second/, 'brief keeps one thread');
});

test('state persists and untrusted state normalizes safely', () => {
  const map = new Map<string, string>();
  const store: HomeStore = {getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); }};
  saveHomeState(store, {devices: [lamp],
    personality: {addressForm: 'sir', verbosity: 'normal', tone: 'warm'}, lastSeenAt: 5});
  const loaded = loadHomeState(store);
  assert.equal(loaded.devices[0].name, 'Desk lamp');
  assert.equal(loaded.personality.tone, 'warm');
  const bad = normalizeHomeState({devices: [{id: 1}, 'junk'],
    personality: {verbosity: 'loud', tone: 'rude', addressForm: 42}});
  assert.deepEqual(bad.devices, []);
  assert.equal(bad.personality.verbosity, 'brief');
  assert.equal(bad.personality.addressForm, '');
  assert.match(renderHomeText(loaded), /voice never unlocks/);
});

test('invalid octets and credential-bearing control URLs are refused', () => {
  assert.equal(isLocalAddress('192.168.999.1'), false);
  assert.equal(isLocalAddress('10.0.0.256'), false);
  assert.match(validateDevice({...lamp, controlUrl: 'http://user:pass@192.168.1.40/on'})!, /credentials/);
});
