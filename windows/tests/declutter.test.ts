import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldFoldCopy, SECONDARY_COPY_MIN_CHARS } from '../src/workspace/declutter.ts';

// Progressive disclosure: primary journey first, secondary desks and long
// guidance collapsed into labelled sections, nothing deleted.

const dashboard = readFileSync(
  new URL('../src/workspace/dashboard.ts', import.meta.url), 'utf8');
const declutter = readFileSync(
  new URL('../src/workspace/declutter.ts', import.meta.url), 'utf8');
const css = readFileSync(
  new URL('../src/workspace/dashboard.css', import.meta.url), 'utf8');

const rootSegment = dashboard.slice(
  dashboard.indexOf("const root=h('div',{class:'dashboard'}"),
  dashboard.indexOf('async function refresh()'));

test('home primary journey comes before every desk group', () => {
  const primary = ['jump,', 'companionStudioCard,', 'captureCard,', 'habits,', 'taskDrawer,'];
  const firstGroup = rootSegment.indexOf('deskGroup(');
  assert.ok(firstGroup > 0);
  for (const node of primary) {
    const at = rootSegment.indexOf(node);
    assert.ok(at >= 0 && at < firstGroup, `${node} must precede desk groups`);
  }
});

test('all 57 secondary desk panels survive, grouped and labelled', () => {
  const calls = rootSegment.match(/create\w+Panel\(/g) ?? [];
  assert.equal(calls.length, 57); // 56 declutter + Errand Bots (Dec 31)
  for (const label of ['Study & review', 'Day & tools', 'Safety & privacy', 'Desks & system']) {
    assert.ok(rootSegment.includes(`deskGroup('${label}'`), label);
  }
  // The two pre-existing duplicate panels are preserved, not deduped away.
  assert.equal((rootSegment.match(/createPileTriagePanel\(/g) ?? []).length, 2);
  assert.equal((rootSegment.match(/createWatchDeskPanel\(/g) ?? []).length, 2);
  // No desk panel is appended full-length outside a group.
  const outsideGroups = rootSegment.slice(0, rootSegment.indexOf('deskGroup('));
  assert.equal(/create\w+Panel\(/.test(outsideGroups), false);
});

test('desk groups are closed disclosures with a count, not deletions', () => {
  assert.ok(declutter.includes('h(\n    "details"') || declutter.includes('"details"'));
  assert.ok(declutter.includes('desk-group-count'));
  assert.equal(declutter.includes('open:'), false);
  assert.ok(css.includes('.desk-group-summary'));
  assert.ok(css.includes('min-height:48px'));
});

test('foldGuidance stays exported from dashboard for existing callers', () => {
  assert.ok(dashboard.includes("export {foldGuidance} from './declutter';"));
  assert.ok(declutter.includes('export function foldGuidance'));
  assert.ok(declutter.includes('About this view'));
  assert.ok(declutter.includes('More detail'));
});

test('only long, non-status, unsheltered copy folds', () => {
  const long = 'x'.repeat(SECONDARY_COPY_MIN_CHARS);
  assert.equal(shouldFoldCopy({ text: long }), true);
  assert.equal(shouldFoldCopy({ text: 'Short hint.' }), false);
  assert.equal(shouldFoldCopy({ text: long, role: 'status' }), false);
  assert.equal(shouldFoldCopy({ text: long, role: 'alert' }), false);
  assert.equal(shouldFoldCopy({ text: long, live: 'polite' }), false);
  assert.equal(shouldFoldCopy({ text: long, id: 'status-line' }), false);
  assert.equal(shouldFoldCopy({ text: long, sheltered: true }), false);
  assert.equal(shouldFoldCopy({ text: long, interactive: true }), false);
});
