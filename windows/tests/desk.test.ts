import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DeskSession, drifted, isApprovalClass, numberControls, resolveTarget,
  type DeskControl,
} from '../../shared/domain/desk.js';

const tree: DeskControl[] = [
  { id: 'search', name: 'Search', role: 'button', bounds: { x: 10, y: 10, w: 80, h: 30 }, invokable: true },
  { id: 'save', name: 'Save draft', role: 'button', bounds: { x: 120, y: 10, w: 90, h: 30 } },
  { id: 'pw', name: 'Password', role: 'edit', bounds: { x: 10, y: 60, w: 200, h: 30 }, editable: true, password: true },
  { id: 'off', name: 'Delete', role: 'button', bounds: { x: 10, y: 110, w: 80, h: 30 }, enabled: false },
  { id: 'dup1', name: 'Open', role: 'button', bounds: { x: 10, y: 160, w: 60, h: 30 }, invokable: true },
  { id: 'dup2', name: 'Open', role: 'button', bounds: { x: 200, y: 160, w: 60, h: 30 }, invokable: true },
];

test('resolve: invoke beats click-centre beats screenshot', () => {
  assert.equal(resolveTarget(tree, 'Search').kind, 'invoke');
  assert.equal(resolveTarget(tree, 'Save draft').kind, 'click-centre');
  assert.equal(resolveTarget(tree, 'missing').kind, 'screenshot');
  assert.equal(resolveTarget(tree, 'Open').kind, 'screenshot'); // ambiguous
  assert.equal(resolveTarget(tree, 'Password').kind, 'screenshot'); // never eligible
});

test('numbered: password/disabled/duplicates skipped, cap held', () => {
  const { badges, skipped } = numberControls(tree);
  assert.deepEqual(badges.map((b) => b.controlId), ['search', 'save']);
  assert.ok(skipped.some((s) => s.includes('duplicate')));
  const many = Array.from({ length: 80 }, (_, i) => ({
    id: `c${i}`, name: `Item ${i}`, role: 'button',
    bounds: { x: i * 100, y: 0, w: 50, h: 20 },
  }));
  assert.equal(numberControls(many).badges.length, 48);
});

test('dry-run default: plan acts on nothing, approval class parks', () => {
  let t = 1000;
  const s = new DeskSession(() => t);
  assert.equal(s.mode, 'dry-run');
  const step = s.plan('Search', tree);
  assert.equal(step.kind, 'invoke');
  assert.equal(s.snapshot().acts, false);
  s.plan('Send email to supplier', tree, 'Search');
  assert.equal(s.state, 'confirm');
  assert.equal(s.confirm('yes').acted, false); // string is not approval
  assert.equal(s.state, 'stopped');
});

test('expiry never consent; drive needs explicit enable; kill resets', () => {
  let t = 0;
  const s = new DeskSession(() => t);
  assert.equal(s.setMode('drive'), false);
  assert.equal(s.setMode('drive', true), true);
  s.plan('Search', tree);
  assert.equal(s.state, 'confirm');
  t += 31_000;
  assert.equal(s.confirm(true).acted, false);
  s.kill();
  assert.equal(s.mode, 'dry-run');
  assert.deepEqual(s.snapshot().badges, []);
});

test('badges expire in 20s and selection consumes', () => {
  let t = 0;
  const s = new DeskSession(() => t);
  const badges = s.showNumbers(tree);
  assert.equal(s.selectBadge(badges[0].n)?.controlId, 'search');
  assert.equal(s.selectBadge(badges[1].n), null);
  s.showNumbers(tree);
  t += 21_000;
  assert.equal(s.selectBadge(1), null);
});

test('approval stems and drift tolerance', () => {
  for (const title of ['email her', 'wiping the folder', 'pay supplier', 'read draft and send it']) {
    assert.equal(isApprovalClass(title), true, title);
  }
  assert.equal(isApprovalClass('check my payment status'), true); // conservative
  assert.equal(isApprovalClass('open search'), false);
  assert.equal(drifted({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(drifted({ x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 0, w: 10, h: 10 }), true);
});
