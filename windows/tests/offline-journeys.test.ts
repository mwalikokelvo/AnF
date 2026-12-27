import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESH_LIMITS, PHRASES, REGION_PACKS, ackMesh, addArticle, composeMesh,
  emptyJourneys, exportMeshBundle, importMeshBundle, librarySizeKb,
  libraryTags, loadJourneys, packExpiry, phoneBrainCheck, planMapPacks,
  relayMesh, saveJourneys, searchLibrary, sweepMesh, translateOffline,
} from '../../shared/domain/offline-journeys.js';

const TODAY = '2026-12-26';

test('library: add, dedupe, browse tags, search ranks title over body', () => {
  let lib = addArticle([], {title: 'Clean water', tags: ['Water', 'survival'],
    body: 'Boil water for one minute. Filter before boiling.'}, TODAY).library;
  const again = addArticle(lib, {title: 'Clean water',
    body: 'Boil water for one minute. Filter before boiling.'}, TODAY);
  assert.equal(again.added, false);
  lib = addArticle(lib, {title: 'Knots', tags: ['survival'],
    body: 'A bowline holds in water and rope.'}, TODAY).library;
  assert.deepEqual(libraryTags(lib),
    [{tag: 'survival', count: 2}, {tag: 'water', count: 1}]);
  const hits = searchLibrary(lib, 'water');
  assert.equal(hits[0].article.title, 'Clean water');
  assert.match(hits[0].snippet, /Boil water/);
  assert.ok(librarySizeKb(lib) >= 0);
  assert.equal(searchLibrary(lib, '').length, 2);
  assert.throws(() => addArticle(lib, {title: '', body: 'x'}, TODAY));
});

test('phone brain check verifies, names gaps, never claims unproven', () => {
  const ready = phoneBrainCheck({modelName: 'small local model',
    modelOnDevice: true, answeredOffline: true, freeGb: 8});
  assert.equal(ready.ready, true);
  const unproven = phoneBrainCheck({modelName: '', modelOnDevice: true,
    answeredOffline: false, freeGb: 8});
  assert.equal(unproven.ready, false);
  assert.match(unproven.gaps[0], /airplane mode/);
  const none = phoneBrainCheck({modelName: '', modelOnDevice: false,
    answeredOffline: false, freeGb: 0.5});
  assert.equal(none.gaps.length, 2);
});

test('maps: region packs plan against free space, expiry warns', () => {
  assert.ok(REGION_PACKS.length >= 6);
  const plan = planMapPacks(['home-city', 'home-state'], 4);
  assert.equal(plan.fits, true);
  assert.equal(plan.totalGb, 1.8);
  assert.match(plan.headline, /estimated/);
  assert.equal(planMapPacks(['continent'], 4).fits, false);
  assert.match(planMapPacks([], 4).headline, /home city/);
  const fresh = packExpiry([{packId: 'home-city', downloadedAt: '2026-12-01'}], TODAY);
  assert.equal(fresh[0].stale, false);
  const old = packExpiry([{packId: 'home-city', downloadedAt: '2025-06-01'}], TODAY);
  assert.equal(old[0].stale, true);
  assert.match(old[0].note, /expire/);
});

test('translate: exact phrases both ways, unknown words marked', () => {
  assert.ok(PHRASES.length >= 50);
  assert.equal(translateOffline('Where is the hospital?', 'es').result,
    'dónde está el hospital');
  assert.equal(translateOffline('¿Dónde está el hospital?', 'en').result,
    'where is the hospital');
  assert.equal(translateOffline('thank you very much', 'es').exact, true);
  const rough = translateOffline('i need a helicopter', 'es');
  assert.match(rough.result, /\[helicopter\?\]/);
  assert.deepEqual(rough.unknown, ['helicopter']);
  assert.match(rough.note, /never guessed/);
  assert.equal(translateOffline('', 'es').result, '');
});

test('mesh: compose, dedupe, relay hops, ack, ttl expiry', () => {
  const now = '2026-12-26T20:00:00Z';
  let q = composeMesh([], {from: 'me', to: 'neighbour',
    body: 'Power is out on our street, are you ok?'}, now).queue;
  const dup = composeMesh(q, {from: 'me', to: 'neighbour',
    body: 'Power is out on our street, are you ok?'}, now);
  assert.equal(dup.deduped, true);
  assert.equal(dup.queue.length, 1);
  const id = q[0].id;
  q = relayMesh(q, id, now);
  assert.equal(q[0].state, 'relayed');
  assert.equal(q[0].hopsLeft, 4);
  q = ackMesh(q, id);
  assert.equal(q[0].state, 'acked');
  const later = sweepMesh(composeMesh([], {from: 'a', to: 'b', body: 'hi',
    ttlHours: 1}, now).queue, '2026-12-27T20:00:00Z');
  assert.equal(later[0].state, 'expired');
  assert.throws(() => composeMesh([], {from: '', to: 'b', body: 'x'}, now));
  assert.match(MESH_LIMITS, /UNVERIFIED/);
});

test('mesh bundle: export/import relays between devices, dedupes', () => {
  const now = '2026-12-26T20:00:00Z';
  const mine = composeMesh([], {from: 'me', to: 'all', body: 'meet at the hall'}, now).queue;
  const bundle = exportMeshBundle(mine);
  const theirs = importMeshBundle([], bundle);
  assert.equal(theirs.added, 1);
  assert.equal(importMeshBundle(theirs.queue, bundle).added, 0);
  assert.equal(importMeshBundle(theirs.queue, bundle).skipped, 1);
  assert.throws(() => importMeshBundle([], 'not json'));
  assert.throws(() => importMeshBundle([], '{"kind":"other"}'));
});

test('journey state persists and survives corrupt storage', () => {
  const map = new Map<string, string>();
  const store = {getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); }};
  const state = emptyJourneys();
  state.mapPacks = ['home-city'];
  saveJourneys(store, state);
  assert.deepEqual(loadJourneys(store).mapPacks, ['home-city']);
  map.set([...map.keys()][0], '{broken');
  assert.deepEqual(loadJourneys(store), emptyJourneys());
});
