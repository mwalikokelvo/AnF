import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_STEPS, auditOwnFiles, buildDiscoveryQuery, cleanTopic,
  importVerdict, loadChecklist, saveChecklist, verdictFor,
} from '../../shared/domain/drive-sharing-audit.js';

test('restricted file is private and needs no fix', () => {
  const v = verdictFor({ name: 'Tax notes', setting: 'restricted', role: 'viewer', linkPostedPublicly: false });
  assert.equal(v.exposure, 'private');
});

test('anyone-link alone is NOT searchable (the viral claim corrected)', () => {
  const v = verdictFor({ name: 'Handout', setting: 'anyone-link', role: 'viewer', linkPostedPublicly: false });
  assert.equal(v.exposure, 'link-only');
  assert.match(v.headline, /search does not index/);
});

test('anyone-link posted publicly IS searchable, fix kills the link', () => {
  const v = verdictFor({ name: 'Diary', setting: 'anyone-link', role: 'viewer', linkPostedPublicly: true });
  assert.equal(v.exposure, 'searchable');
  assert.match(v.fix, /Restricted/);
});

test('editor link warns about edit access', () => {
  const v = verdictFor({ name: 'Budget', setting: 'anyone-link', role: 'editor', linkPostedPublicly: false });
  assert.match(v.headline, /EDIT/);
});

test('published file is searchable with unpublish fix', () => {
  const v = verdictFor({ name: 'Poster', setting: 'published', role: 'viewer', linkPostedPublicly: false });
  assert.equal(v.exposure, 'searchable');
  assert.match(v.fix, /Stop publishing/);
});

test('audit summary counts searchable first', () => {
  const r = auditOwnFiles([
    { name: 'A', setting: 'restricted', role: 'viewer', linkPostedPublicly: false },
    { name: 'B', setting: 'published', role: 'viewer', linkPostedPublicly: false },
    { name: 'C', setting: 'anyone-link', role: 'viewer', linkPostedPublicly: false },
  ]);
  assert.equal(r.searchable, 1);
  assert.equal(r.linkOnly, 1);
  assert.match(r.summary, /1 of 3/);
  assert.match(auditOwnFiles([]).summary, /No files/);
});

test('discovery refuses unsure intent — findable is not a licence', () => {
  const r = buildDiscoveryQuery({ topic: 'biology notes', intent: 'unsure' });
  assert.equal(r.ok, false);
  assert.equal(r.query, '');
});

test('discovery bakes licence terms into the query', () => {
  const pd = buildDiscoveryQuery({ topic: 'biology notes', intent: 'public-domain' });
  assert.equal(pd.ok, true);
  assert.match(pd.query, /^site:drive\.google\.com biology notes "public domain"$/);
  assert.ok(pd.checks.length >= 3);
  const own = buildDiscoveryQuery({ topic: 'my sermon', intent: 'own-file' });
  assert.equal(own.query, 'site:drive.google.com my sermon');
});

test('own-file query carries an ownership predicate or says it is generic', () => {
  const narrowed = buildDiscoveryQuery(
    { topic: 'sermon', intent: 'own-file', ownerName: 'A. Example' });
  assert.equal(narrowed.query, 'site:drive.google.com sermon "A. Example"');
  assert.match(narrowed.reason, /Narrowed to files showing/);
  // No name: must not claim these are your own files.
  const generic = buildDiscoveryQuery({ topic: 'sermon', intent: 'own-file' });
  assert.match(generic.reason, /generic public search/);
  assert.match(generic.reason, /anyone/);
  assert.doesNotMatch(generic.reason, /finds your own/);
  // Owner name cannot smuggle operators or break out of the quotes.
  const hostile = buildDiscoveryQuery(
    { topic: 'sermon', intent: 'own-file', ownerName: 'x" site:evil.example' });
  assert.equal((hostile.query.match(/site:/g) ?? []).length, 1);
  assert.equal((hostile.query.match(/"/g) ?? []).length, 2);
  // Owner name is ignored for licence intents.
  const pd = buildDiscoveryQuery(
    { topic: 'notes', intent: 'public-domain', ownerName: 'A. Example' });
  assert.doesNotMatch(pd.query, /Example/);
});

test('topic cannot smuggle search operators', () => {
  assert.equal(cleanTopic('site:evil.example filetype:pdf "notes"'), 'notes');
  const r = buildDiscoveryQuery({ topic: 'site:drive.google.com secret', intent: 'open-licence' });
  assert.equal((r.query.match(/site:/g) ?? []).length, 1);
});

test('import gate: licence must be seen and attribution noted', () => {
  assert.equal(importVerdict({ declared: 'unsure', licenceSeenInFile: true, attributionNoted: true }).ok, false);
  assert.equal(importVerdict({ declared: 'public-domain', licenceSeenInFile: false, attributionNoted: true }).ok, false);
  assert.equal(importVerdict({ declared: 'open-licence', licenceSeenInFile: true, attributionNoted: false }).ok, false);
  assert.equal(importVerdict({ declared: 'open-licence', licenceSeenInFile: true, attributionNoted: true }).ok, true);
  assert.equal(importVerdict({ declared: 'own-file', licenceSeenInFile: false, attributionNoted: false }).ok, true);
});

test('checklist round-trips and survives corrupt storage', () => {
  const map = new Map<string, string>();
  const store = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
  const done = AUDIT_STEPS.map((_, i) => i % 2 === 0);
  saveChecklist(store, done);
  assert.deepEqual(loadChecklist(store), done);
  map.set('anf-drive-sharing-audit-v1', '{not json');
  assert.deepEqual(loadChecklist(store), AUDIT_STEPS.map(() => false));
});
