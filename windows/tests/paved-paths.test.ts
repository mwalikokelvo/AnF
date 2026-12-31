import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addManual, clearAll, createPavedState, dismiss, exportData, importData,
  loadPavedState, pave, pavedList, recordUse, savePavedState, setRecording,
  suggestions, syntheticProof, type PathStore,
} from '../../shared/domain/paved-paths.js';

const NOW = 1767225600000, DAY = 86400000;

test('dirt path emerges only after repeated recent use', () => {
  const s = createPavedState(null);
  recordUse(s, 'panel-reader', 'Reader', NOW - DAY, 4);
  recordUse(s, 'panel-reader', 'Reader', NOW, 4);
  assert.deepEqual(suggestions(s, NOW), []);
  recordUse(s, 'panel-reader', 'Reader', NOW, 4);
  assert.deepEqual(suggestions(s, NOW).map((x) => x.id), ['panel-reader']);
  const old = createPavedState(null);
  for (let i = 0; i < 5; i++) recordUse(old, 'panel-old', 'Old', NOW - 40 * DAY);
  assert.deepEqual(suggestions(old, NOW), []);
});

test('unsafe destinations never recorded or paved', () => {
  const s = createPavedState(null);
  for (const [id, label] of [['delete-book', 'Delete'], ['send-mail', 'Send'],
      ['pay-now', 'Pay'], ['panel-x', 'Delete everything'], ['bad id!', 'Fine']]) {
    assert.equal(recordUse(s, id, label, NOW).recorded, false, id);
    assert.equal(addManual(s, id, label).ok, false, id);
  }
  assert.equal(s.paths['delete-book'], undefined);
});

test('dismiss suppresses until use doubles; pave counts only later walks', () => {
  const s = createPavedState(null);
  for (let i = 0; i < 3; i++) recordUse(s, 'panel-reader', 'Reader', NOW, 4);
  dismiss(s, 'panel-reader');
  assert.deepEqual(suggestions(s, NOW), []);
  for (let i = 0; i < 3; i++) recordUse(s, 'panel-reader', 'Reader', NOW, 4);
  assert.deepEqual(suggestions(s, NOW).map((x) => x.id), ['panel-reader']);
  assert.equal(pave(s, 'panel-reader'), true);
  assert.equal(pavedList(s, NOW)[0].stepsSavedEstimate, 0);
  recordUse(s, 'panel-reader', 'Reader', NOW, 4);
  assert.equal(pavedList(s, NOW)[0].stepsSavedEstimate, 3);
  assert.equal(pavedList(s, NOW)[0].manual, false);
});

test('manual labelled, recording off stops, clear wipes, stale flagged not removed', () => {
  const s = createPavedState(null);
  assert.equal(addManual(s, 'panel-settings', 'Settings').ok, true);
  assert.equal(pavedList(s, NOW)[0].manual, true);
  setRecording(s, false);
  assert.equal(recordUse(s, 'panel-settings', 'Settings', NOW).recorded, false);
  clearAll(s);
  assert.deepEqual(pavedList(s, NOW), []);
  const st = createPavedState(null);
  for (let i = 0; i < 3; i++) recordUse(st, 'panel-library', 'Library', NOW - 40 * DAY);
  pave(st, 'panel-library');
  assert.equal(pavedList(st, NOW)[0].stale, true);
  assert.equal(pavedList(st, NOW).length, 1);
});

test('export/import round-trip, hostile import rejected, corrupt store empty', () => {
  const st = createPavedState(null);
  for (let i = 0; i < 3; i++) recordUse(st, 'panel-library', 'Library', NOW);
  pave(st, 'panel-library');
  const st2 = createPavedState(null);
  assert.equal(importData(st2, exportData(st)).ok, true);
  assert.deepEqual(pavedList(st2, NOW).map((x) => x.id), ['panel-library']);
  assert.equal(importData(st2, 'not json').ok, false);
  assert.equal(importData(st2, '{"kind":"other"}').ok, false);
  const map = new Map<string, string>([['anf-paved-paths-v1', '{corrupt']]);
  const store: PathStore = {getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); }};
  assert.deepEqual(loadPavedState(store).paths, {});
  savePavedState(store, st);
  assert.deepEqual(pavedList(loadPavedState(store), NOW).map((x) => x.id),
    ['panel-library']);
});

test('synthetic proof', () => {
  const proof = syntheticProof();
  assert.deepEqual(proof.suggestions, ['open-reader']);
  assert.deepEqual(proof.paved, ['open-reader']);
  assert.equal(proof.unsafeRecorded, false);
  assert.equal(proof.stepsSavedEstimate, 6);
});
