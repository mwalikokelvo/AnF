import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SecretBroker, runKeyShieldDemo, scrambleFrames} from '../../shared/domain/secret-broker.js';

const SECRET = 'sk-live-UNIQUEVALUE-98765';
function fakeClock(start = 1_800_000_000_000) {
  let now = start;
  const timers = new Map<number, {fn: () => void; at: number}>();
  let seq = 0;
  return {
    clock: {
      now: () => now,
      setTimer: (fn: () => void, ms: number) => { const id = ++seq; timers.set(id, {fn, at: now + ms}); return id; },
      clearTimer: (id: unknown) => { timers.delete(id as number); },
    },
    advance(ms: number) {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); }
    },
    set(ms: number) { now = ms; },
    pending: () => timers.size,
    now: () => now,
  };
}

test('key shield: default 15-min TTL, countdown data, expiry deletes + receipt + refusal', () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  assert.equal(b.register('weather', 'api.example.com', 'Authorization', SECRET), '');
  const [entry] = b.list();
  assert.equal(entry.placeholder, '{{secret:weather}}');
  assert.equal(entry.ttlMinutes, 15);
  assert.equal(entry.remainingMs, 15 * 60000);
  fc.advance(14 * 60000);
  assert.equal(b.list()[0].remainingMs, 60000);
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer {{secret:weather}}').ok, true);
  fc.advance(60000); // timer fires at expiry
  assert.equal(b.list().length, 0);
  assert.equal(fc.pending(), 0);
  const receipt = b.audit.find((a) => a.event === 'expired-deleted');
  assert.ok(receipt); assert.match(receipt.note, /auto-deleted/);
  const refused = b.preview('https://api.example.com/v1', 'Bearer {{secret:weather}}');
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.error, /No secret registered|expired and was deleted/);
});

test('key shield: expiry race at the exact instant, lazy sweep without timer', () => {
  const fc = fakeClock();
  const b = new SecretBroker({...fc.clock, setTimer: () => 0, clearTimer: () => {}});
  b.register('weather', 'api.example.com', 'Authorization', SECRET, 1);
  fc.set(fc.now() + 60000); // exactly at expiry, timer never fired
  const refused = b.preview('https://api.example.com/v1', 'Bearer {{secret:weather}}');
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.error, /expired and was deleted/);
  assert.ok(b.audit.some((a) => a.event === 'expired-deleted'));
  assert.equal(b.list().length, 0);
});

test('key shield: TTL tamper refused (0, 61, NaN, Infinity, string)', () => {
  const b = new SecretBroker(fakeClock().clock);
  for (const ttl of [0, 0.5, 61, Number.NaN, Number.POSITIVE_INFINITY, '15' as unknown as number]) {
    assert.match(b.register('weather', 'api.example.com', 'Authorization', SECRET, ttl), /Lifetime must be 1–60/);
  }
  assert.equal(b.list().length, 0);
  assert.equal(b.register('weather', 'api.example.com', 'Authorization', SECRET, 60), '');
  assert.equal(b.register('weather', 'api.example.com', 'Authorization', SECRET, 1), '');
});

test('key shield: no public surface returns the secret (list/preview/audit/export/receipts)', async () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  b.register('weather', 'api.example.com', 'Authorization', SECRET);
  const preview = b.preview('https://api.example.com/v1', 'Bearer {{secret:weather}}');
  const sent = await b.send('https://api.example.com/v1', 'Bearer {{secret:weather}}',
    async () => new Response(`echo ${SECRET}`, {status: 200}));
  const surfaces = JSON.stringify({list: b.list(), preview, sent, audit: b.audit}) + b.exportAudit();
  assert.equal(surfaces.includes(SECRET), false);
  assert.equal(surfaces.includes('UNIQUEVALUE'), false);
  assert.match(b.exportAudit(), /Key Shield audit \(redacted/);
  fc.advance(16 * 60000); // after deletion the export is still clean
  assert.equal(b.exportAudit().includes(SECRET), false);
  assert.ok(b.audit.some((a) => a.event === 'expired-deleted'));
});

test('key shield: secret substring in a fetch error note is redacted at insert', async () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  b.register('weather', 'api.example.com', 'Authorization', SECRET);
  const sent = await b.send('https://api.example.com/v1', 'Bearer {{secret:weather}}',
    async () => { throw new Error(`boom ${SECRET} boom`); });
  assert.equal(sent.text.includes(SECRET), false);
  fc.advance(16 * 60000);
  assert.equal(JSON.stringify(b.audit).includes(SECRET), false);
  assert.equal(b.exportAudit().includes(SECRET), false);
});

test('key shield: placeholder case works, unicode/nested/malformed tricks refused', () => {
  const b = new SecretBroker(fakeClock().clock);
  b.register('Weather', 'api.example.com', 'Authorization', SECRET);
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer {{SECRET:WEATHER}}').ok, true);
  // Fullwidth braces / homoglyphs never substitute.
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer ｛｛secret:weather｝｝').ok, false);
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer {{sеcret:weather}}').ok, false);
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer {{secret:weather} }').ok, false);
  const nested = b.preview('https://api.example.com/v1', 'Bearer {{secret:{{secret:weather}}}}');
  assert.equal(nested.ok, false);
  if (!nested.ok) assert.match(nested.error, /malformed/);
  assert.equal(b.preview('https://api.example.com/v1', 'Bearer {{secret:weather}} {{secret:weather}}').ok, true);
  assert.equal(b.preview('https://api.example.com/v1', `Bearer ${SECRET}`).ok, false); // real value typed directly
});

test('key shield: re-register replaces value+timer; stale timer cannot kill successor', async () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  b.register('weather', 'api.example.com', 'Authorization', 'old-value-111', 1);
  fc.advance(30000);
  b.register('weather', 'api.example.com', 'Authorization', SECRET, 15);
  assert.equal(fc.pending(), 1);
  fc.advance(60000); // old expiry passes; successor lives
  assert.equal(b.list().length, 1);
  let header = '';
  await b.send('https://api.example.com/v1', 'Bearer {{secret:weather}}',
    async (_u: unknown, init?: RequestInit) => {
      header = String((init?.headers as Record<string, string>).Authorization);
      return new Response('ok', {status: 200});
    });
  assert.equal(header, `Bearer ${SECRET}`);
  assert.equal(b.forget('weather'), true);
  assert.equal(b.forget('weather'), false);
  assert.equal(fc.pending(), 0);
  assert.ok(b.audit.some((a) => a.event === 'forgotten-deleted'));
});

test('key shield: expiry mid-flight still redacts the reply', async () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  b.register('weather', 'api.example.com', 'Authorization', SECRET, 1);
  const sent = await b.send('https://api.example.com/v1', 'Bearer {{secret:weather}}',
    async () => { fc.advance(120000); return new Response(`late echo ${SECRET}`, {status: 200}); });
  assert.equal(sent.ok, true);
  assert.equal(sent.text.includes(SECRET), false);
  assert.ok(b.audit.some((a) => a.event === 'expired-deleted'));
  assert.equal(b.list().length, 0);
});

test('key shield demo: full fake journey, isolated from a real registry', async () => {
  const real = new SecretBroker(fakeClock().clock);
  real.register('weather', 'api.example.com', 'Authorization', SECRET);
  const demo = await runKeyShieldDemo();
  assert.equal(demo.placeholder, '{{secret:demo}}');
  assert.match(demo.reply, /\[redacted\]/);
  assert.match(demo.afterExpiry, /expired and was deleted|No secret registered/);
  assert.ok(demo.receipts.some((a) => a.event === 'expired-deleted'));
  const all = JSON.stringify(demo);
  assert.equal(all.includes('demo-fake-not-a-real-key'), false);
  // Real registry untouched: no demo entry, weather still live.
  assert.deepEqual(real.list().map((e) => e.name), ['weather']);
  assert.equal(JSON.stringify(real.audit).includes('demo'), false);
});

test('key shield scramble: resolves to placeholder, never a value', () => {
  let seed = 42;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const frames = scrambleFrames('{{secret:demo}}', rng);
  assert.equal(frames[frames.length - 1], '{{secret:demo}}');
  assert.ok(frames.every((f) => f.length === '{{secret:demo}}'.length));
  assert.equal(frames.join(' ').includes(SECRET), false);
});

test('key shield: dispose clears timers and values (no timer leaks)', () => {
  const fc = fakeClock();
  const b = new SecretBroker(fc.clock);
  b.register('a', 'api.example.com', 'Authorization', SECRET);
  b.register('b', 'api.example.com', 'Authorization', SECRET);
  assert.equal(fc.pending(), 2);
  b.dispose();
  assert.equal(fc.pending(), 0);
  assert.equal(b.list().length, 0);
});
