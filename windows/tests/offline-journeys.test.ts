import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_VERIFY_STEPS, MAP_MANUAL_STEPS, MESH_LIMITS, PHRASES, REGION_PACKS,
  STARTER_ARTICLES, ackMesh, addArticle, composeMesh, deleteArticle,
  emptyJourneys, openJourneysSession, exportLibrary, exportMeshBundle, importLibrary,
  importMeshBundle, librarySizeKb, libraryTags, loadJourneys, packExpiry,
  phoneBrainCheck, planMapPacks, relayMesh, saveJourneys, searchLibrary,
  sweepMesh, translateOffline,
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
  // Pass the fixture clock: import drops messages past their 72h TTL
  // against the real clock, so this test aged out on Dec 29, 2026.
  const theirs = importMeshBundle([], bundle, now);
  assert.equal(theirs.added, 1);
  assert.equal(importMeshBundle(theirs.queue, bundle, now).added, 0);
  assert.equal(importMeshBundle(theirs.queue, bundle, now).skipped, 1);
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

test('library: accent-fold AND search, tag filter, delete, export/import, starters', () => {
  let lib = addArticle([], {title: 'Agua potable', tags: ['water'],
    body: 'El agua está limpia. Boil it anyway.'}, TODAY).library;
  lib = addArticle(lib, {title: 'Knots', tags: ['rope'],
    body: 'A bowline holds.'}, TODAY).library;
  assert.equal(searchLibrary(lib, 'esta limpia').length, 1); // accents folded
  assert.equal(searchLibrary(lib, 'agua bowline').length, 0); // AND, not OR
  assert.equal(searchLibrary(lib, '', 'rope')[0].article.title, 'Knots');
  const bundle = exportLibrary(lib);
  const restored = importLibrary([], bundle, TODAY);
  assert.equal(restored.added, 2);
  assert.equal(importLibrary(restored.library, bundle, TODAY).added, 0);
  assert.throws(() => importLibrary([], '{"kind":"other"}', TODAY));
  assert.equal(deleteArticle(lib, lib[0].id).length, 1);
  assert.ok(STARTER_ARTICLES.length >= 3);
  for (const s of STARTER_ARTICLES) assert.ok(s.body.length > 100);
});

test('mesh two nodes: bundle A->B->C costs hops, dedupes, drops expired/forged', () => {
  const now = '2026-12-26T20:00:00Z';
  const a = composeMesh([], {from: 'ana', to: 'all', body: 'meet at hall', hops: 2}, now).queue;
  const b = importMeshBundle([], exportMeshBundle(a), now);
  assert.equal(b.added, 1);
  assert.equal(b.queue[0].hopsLeft, 1);
  assert.equal(b.queue[0].state, 'relayed');
  const c = importMeshBundle([], exportMeshBundle(b.queue), now);
  assert.equal(c.queue[0].hopsLeft, 0);
  // No hops left: a fourth node does not receive/forward it.
  assert.equal(importMeshBundle([], exportMeshBundle(c.queue), now).added, 0);
  // Duplicate inside one bundle + forged/expired rows are dropped.
  const forged = JSON.stringify({kind: 'anf-mesh-bundle-v1', messages: [
    a[0], a[0], {id: 'x', from: '', to: 'all', body: 'spam', createdAt: now, hopsLeft: 5},
    {...a[0], id: 'old', createdAt: '2026-12-20T20:00:00Z', ttlHours: 1}]});
  const got = importMeshBundle([], forged, now);
  assert.equal(got.added, 1);
  assert.equal(got.skipped, 3);
});

test('honesty labels: AI self-reported, maps manual OSM, phrasebook emergency', () => {
  assert.match(AI_VERIFY_STEPS, /airplane mode/);
  assert.match(phoneBrainCheck({modelName: 'm', modelOnDevice: true,
    answeredOffline: true, freeGb: 8}).headline, /You reported/);
  assert.match(MAP_MANUAL_STEPS, /does not download maps itself/);
  assert.match(MAP_MANUAL_STEPS, /OpenStreetMap/);
  assert.match(MAP_MANUAL_STEPS, /ODbL/);
  const unproven = packExpiry([{packId: 'home-city', downloadedAt: TODAY}], TODAY);
  assert.match(unproven[0].note, /unproven/);
  const proven = packExpiry([{packId: 'home-city', downloadedAt: TODAY,
    openedOffline: true}], TODAY);
  assert.match(proven[0].note, /proven/);
  assert.ok(PHRASES.length >= 90);
  assert.equal(translateOffline('call the police', 'es').result, 'llame a la policía');
  assert.equal(translateOffline('necesitamos agua potable', 'en').result,
    'we need drinking water');
});

test('corrupt stored rows are sanitized, not crashed on', () => {
  const map = new Map<string, string>([['anf-offline-journeys-v1',
    JSON.stringify({library: [{title: 'Ok', body: 'text'}, {title: 5}, null],
      mesh: [{id: '1'}, null], places: [{name: 'Home'}, {}],
      mapPacks: ['home-city', 7], downloaded: [{packId: 'x'}]})]]);
  const store = {getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); }};
  const s = loadJourneys(store);
  assert.equal(s.library.length, 1);
  assert.equal(s.mesh.length, 0);
  assert.equal(s.places.length, 1);
  assert.deepEqual(s.mapPacks, ['home-city']);
  assert.equal(searchLibrary(s.library, 'text').length, 1);
});

test('journeys: denied or malformed read never becomes writable empty', () => {
  for (const initial of ['{broken', '', JSON.stringify({...emptyJourneys(), places: [{}]}),
    JSON.stringify({...emptyJourneys(), mesh: [{id: 'm', from: 'synthetic', to: 'synthetic', body: 'fixture',
      createdAt: '2026-01-01T00:00:00Z', ttlHours: 1, hopsLeft: 1, state: ['queued']}]})]) {
    let raw: string | null = initial, writes = 0;
    const store = {getItem: () => raw, setItem: (_k: string, v: string) => { writes++; raw = v; }};
    const session = openJourneysSession(store);
    assert.ok(session.problem);
    assert.equal(session.commit({...emptyJourneys(), mapPacks: ['new']}), false);
    assert.equal(writes, 0); assert.equal(raw, initial);
  }
  let denied = true, writes = 0;
  const store = {getItem: () => { if (denied) throw Error('denied'); return null; },
    setItem: () => { writes++; }};
  const session = openJourneysSession(store);
  denied = false;
  assert.ok(session.problem); assert.equal(session.commit(emptyJourneys()), false); assert.equal(writes, 0);
});

test('journeys: failed write leaves previous state and permits explicit retry', () => {
  const prior = {...emptyJourneys(), mapPacks: ['home-city'], extra: 'retained'};
  let raw: string | null = JSON.stringify(prior), fail = false, writes = 0;
  const store = {getItem: () => raw, setItem: (_k: string, v: string) => {
    if (fail) throw Error('quota'); raw = v; writes++;
  }};
  const session = openJourneysSession(store);
  let current = session.state;
  const article = addArticle(current.library, {title: 'Synthetic guide', body: 'synthetic test'}, TODAY).library;
  const rejected = {...current, library: article};
  const initialRaw = raw;
  fail = true;
  assert.equal(session.commit(rejected), false); assert.equal(raw, initialRaw); assert.equal(writes, 0);
  assert.deepEqual(current.library, []);
  fail = false;
  const next = {...current, places: [{name: 'Synthetic place', note: '', packId: 'home-city'}]};
  if (session.commit(next)) current = next;
  assert.deepEqual(JSON.parse(raw!).library, []);
  assert.equal(JSON.parse(raw!).extra, 'retained');
  assert.equal(JSON.parse(raw!).places[0].name, 'Synthetic place');
  const retry = {...current, library: article};
  assert.equal(session.commit(retry), true);
  assert.equal(JSON.parse(raw!).library[0].title, 'Synthetic guide');
  assert.equal(writes, 2);
});

test('journeys: stale session refuses overwrite and empty installation works', () => {
  let raw: string | null = null, writes = 0;
  const store = {getItem: () => raw, setItem: (_k: string, v: string) => { raw = v; writes++; }};
  const a = openJourneysSession(store), b = openJourneysSession(store);
  assert.equal(a.problem, undefined);
  assert.equal(a.commit({...a.state, places: [{name: 'Synthetic'}]} as unknown as Parameters<typeof a.commit>[0]), false);
  assert.equal(raw, null); assert.equal(writes, 0);
  assert.equal(a.commit({...a.state, mapPacks: ['home-city']}), true);
  const saved = raw;
  assert.equal(b.commit({...b.state, places: [{name: 'Synthetic', note: '', packId: ''}]}), false);
  assert.equal(raw, saved); assert.equal(writes, 1);
});
