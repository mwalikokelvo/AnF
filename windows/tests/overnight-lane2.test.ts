import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHiddenSongs, hideSong, unhideSong, isHidden, visibleTracks, loadHiddenSongs, saveHiddenSongs} from '../../shared/domain/hidden-songs.js';
import {searchCapabilities, DESK_CAPABILITIES} from '../../shared/domain/desk-capabilities.js';
import {advancePairing, pairingProgress, validateCode} from '../../shared/domain/soft-pairing.js';
import {mineTranscript, redactSecrets} from '../../shared/domain/transcript-miner.js';
import {SecretBroker} from '../../shared/domain/secret-broker.js';
import {classifyEndpoint, contextChip} from '../../shared/domain/byom-honesty.js';
import {parseCallRows, summarizeCalls} from '../../shared/domain/call-ledger.js';
import {parseHideRequest, formatHideReply} from '../src/workspace/jarvis/voice/kevo-hide-song.js';

const NOW = 1_800_000_000_000;
test('hidden songs expire, hostile storage is dropped, save refusal is honest', () => {
  const list = hideSong([], 'a', 'Song A', NOW, 30);
  assert.equal(isHidden(list, 'a', NOW + 29 * 86400000), true);
  assert.equal(isHidden(list, 'a', NOW + 31 * 86400000), false);
  assert.deepEqual(visibleTracks([{id: 'a'}, {id: 'b'}], list, NOW).map((t) => t.id), ['b']);
  assert.deepEqual(parseHiddenSongs('not json', NOW), []);
  assert.deepEqual(parseHiddenSongs(JSON.stringify([{id: 1}, {id: 'x', until: 'NaN'}, null, {id: 'y', until: NOW - 1}]), NOW), []);
  assert.equal(unhideSong(list, 'a').length, 0);
  const bad = {getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); }};
  assert.deepEqual(loadHiddenSongs(bad, NOW), []);
  assert.equal(saveHiddenSongs(bad, list), false);
});
test('hide voice phrases are whole-request only', () => {
  assert.deepEqual(parseHideRequest('hide this song for a month'), {kind: 'hide', days: 30});
  assert.deepEqual(parseHideRequest('please hide this track for 7 days'), {kind: 'hide', days: 7});
  assert.deepEqual(parseHideRequest('unhide this song'), {kind: 'unhide'});
  assert.equal(parseHideRequest('hide this song on YouTube'), null);
  assert.equal(parseHideRequest('I want to hide this song'), null);
  assert.match(formatHideReply({kind: 'hide', days: 30}, {ok: true, changed: false, count: 1, title: 'X', saved: false}), /storage refused/);
});
test('desk capability list searches and never claims a run', () => {
  assert.ok(DESK_CAPABILITIES.some((c) => c.say.includes('hide this song')));
  assert.equal(searchCapabilities('liked').length >= 3, true);
  assert.equal(searchCapabilities('zzz-no-match').length, 0);
  assert.equal(searchCapabilities('').length, DESK_CAPABILITIES.length);
});
test('soft pairing advances one field, code never enters state', () => {
  let s = {step: 'device' as const, device: '', address: '', error: ''};
  s = advancePairing(s, '  ') as typeof s; assert.match(s.error, /Name the device/);
  s = advancePairing(s, 'Phone') as typeof s; assert.equal(s.step, 'address');
  s = advancePairing(s, 'bad address') as typeof s; assert.match(s.error, /spaces/);
  s = advancePairing(s, '192.168.1.5') as typeof s; assert.equal(s.step, 'code');
  const done = advancePairing(s, 'abcd-efgh-1234');
  assert.equal(done.step, 'done');
  assert.equal(JSON.stringify(done).includes('abcd'), false);
  assert.equal(pairingProgress('done'), 1);
  assert.match(validateCode('abc'), /at least 6/);
});
test('transcript miner counts, redacts, JSONL, caps', () => {
  const text = Array(4).fill('run the morning report please').join('\n') +
    '\n{"text":"no, actually use the other folder"}\napi_key=supersecretvalue123\nrun the morning report please';
  const r = mineTranscript(text);
  assert.equal(r.proposals[0].count, 5);
  assert.ok(r.proposals.some((p) => p.kind === 'correction'));
  assert.equal(JSON.stringify(r).includes('supersecretvalue123'), false);
  assert.ok(r.redacted >= 1);
  assert.equal(redactSecrets('Bearer abcdefgh1234').count, 1);
  assert.equal(mineTranscript('x'.repeat(300000)).truncated, true);
});
test('secret broker: host/header/https only, redacted preview+audit, no URL leak', async () => {
  const b = new SecretBroker();
  assert.equal(b.register('weather', 'api.example.com', 'Authorization', 's3cr3t-value'), '');
  const ok = b.build('https://api.example.com/v1', 'Bearer {{secret:weather}}');
  assert.equal(ok.ok, true);
  if (ok.ok) { assert.equal(ok.headers.Authorization, 'Bearer s3cr3t-value'); assert.equal(ok.preview.includes('s3cr3t'), false); }
  assert.equal(b.build('https://evil.example.com/v1', 'Bearer {{secret:weather}}').ok, false);
  assert.equal(b.build('http://api.example.com/v1', 'Bearer {{secret:weather}}').ok, false);
  assert.equal(b.build('https://api.example.com/{{secret:weather}}', 'Bearer {{secret:weather}}').ok, false);
  assert.equal(b.build('https://api.example.com/v1', 'Bearer {{secret:missing}}').ok, false);
  const sent = await b.send('https://api.example.com/v1', 'Bearer {{secret:weather}}',
    async () => new Response('echo s3cr3t-value back', {status: 200}));
  assert.equal(sent.text.includes('s3cr3t'), false);
  assert.equal(JSON.stringify(b.audit).includes('s3cr3t'), false);
  assert.match(b.register('x', 'https://bad/host', 'Authorization', 'y'), /bare hostname/);
});
test('byom honesty labels loopback/LAN/public/invalid', () => {
  assert.equal(classifyEndpoint('http://localhost:11434').scope, 'loopback');
  assert.equal(classifyEndpoint('http://192.168.1.9:8080').scope, 'private-network');
  const pub = classifyEndpoint('http://api.example.com');
  assert.equal(pub.scope, 'public'); assert.match(pub.warning, /Not https/);
  assert.equal(classifyEndpoint('not a url').scope, 'invalid');
  assert.match(contextChip('abcd'), /1 tokens \(estimate\)/);
});
test('call ledger parses JSONL+CSV, skips hostile rows, p95', () => {
  const {rows, skipped} = parseCallRows(
    '{"model":"a","tokens":100,"latencyMs":10,"costUsd":0.01}\n' +
    'b,200,20,0.02\nmodel,tokens,latencyMs,costUsd\n{"model":"x","tokens":-5,"latencyMs":1}\ngarbage');
  assert.equal(rows.length, 2); assert.equal(skipped, 2);
  const s = summarizeCalls(rows, skipped);
  assert.equal(s.tokens, 300); assert.equal(s.avgLatencyMs, 15);
  assert.equal(summarizeCalls([]).rows, 0);
});
test('hostile fixes: broker exact port + redirect error, miner JWT/PEM redaction', async () => {
  const b = new SecretBroker();
  assert.equal(b.register('weather', 'api.example.com', 'X-Api-Key', 's3cr3t-value'), '');
  assert.equal(b.build('https://api.example.com:8443/v1', '{{secret:weather}}').ok, false);
  let seen: RequestInit | undefined;
  await b.send('https://api.example.com/v1', '{{secret:weather}}',
    async (_u: unknown, init?: RequestInit) => { seen = init; return new Response('ok', {status: 200}); });
  assert.equal(seen?.redirect, 'error');
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart';
  assert.equal(redactSecrets('token ' + jwt).text.includes('eyJ'), false);
  assert.equal(redactSecrets('-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----').count, 1);
});
