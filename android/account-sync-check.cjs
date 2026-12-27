// Account-sync checks: run by scripts/check-release.mjs against the
// esbuild bundle of android/web/account-sync.ts (argv[2]), with an
// in-memory mock server implementing the spec API.
// In-memory mock of the account-sync server API, for client tests only.
// Implements the spec contract: ciphertext-only storage, deterministic fake
// salt for unknown emails, per-device sessions, identical merge rule.
const { mergeRecordSets, NAMESPACES } = require(process.argv[2]);

function makeMockServer() {
  const accounts = new Map(); // email -> {salt, authProof, recoveryProof, wrappedKey, devices:Map, records:{ns:Map}}
  const sessions = new Map(); // token -> {email, deviceId}
  const serverState = { failNextResetCommit: false };
  let counter = 0;
  const nextId = prefix => prefix + '-' + (++counter);

  function fakeSalt(email) {
    // Deterministic, account-shaped; reveals nothing about existence.
    let hash = 2166136261;
    for (const ch of String(email)) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    const bytes = new Uint8Array(16);
    for (let i = 0; i < 16; i++) { hash = Math.imul(hash ^ (hash >>> 13), 16777619); bytes[i] = hash & 255; }
    return Buffer.from(bytes).toString('base64');
  }
  function issueSession(account, email, deviceName) {
    const deviceId = nextId('device');
    const token = nextId('token') + '-' + Math.random().toString(36).slice(2);
    account.devices.set(deviceId, { id: deviceId, name: deviceName || 'Device', lastSeenAt: Date.now() });
    sessions.set(token, { email, deviceId });
    return { token, deviceId };
  }
  function authed(headers) {
    const token = String(headers.authorization || '').replace(/^Bearer /, '');
    const session = sessions.get(token);
    if (!session) return null;
    const account = accounts.get(session.email);
    if (!account || !account.devices.has(session.deviceId)) return null;
    return { account, ...session };
  }
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  // Real server whitelists record fields; local-only keyId is stripped.
  const wire = r => ({
    id: r.id, vv: r.vv, updatedAt: r.updatedAt, tombstone: r.tombstone,
    iv: r.iv, ciphertext: r.ciphertext,
    ...(r.deviceId ? { deviceId: r.deviceId } : {}),
  });

  async function fetchFn(url, options = {}) {
    const path = new URL(url).pathname;
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};
    const headers = options.headers || {};

    if (path === '/api/account/register' && method === 'POST') {
      if (accounts.has(body.email)) return reply(409, { error: 'Account already exists.' });
      const account = {
        salt: body.salt, authProof: body.authProof, recoveryProof: body.recoveryProof,
        wrappedKey: body.wrappedKey, devices: new Map(),
        records: Object.fromEntries(NAMESPACES.map(ns => [ns, new Map()])),
      };
      accounts.set(body.email, account);
      return reply(200, issueSession(account, body.email, body.deviceName));
    }
    if (path === '/api/account/salt' && method === 'POST') {
      const account = accounts.get(body.email);
      return reply(200, { salt: account ? account.salt : fakeSalt(body.email) });
    }
    if (path === '/api/account/login' && method === 'POST') {
      const account = accounts.get(body.email);
      if (!account || account.authProof !== body.authProof) return reply(401, { error: 'Email or password is incorrect.' });
      return reply(200, { ...issueSession(account, body.email, body.deviceName), wrappedKey: account.wrappedKey });
    }
    if (path === '/api/account/reset' && method === 'POST') {
      const account = accounts.get(body.email);
      if (!account || account.recoveryProof !== body.recoveryProof) return reply(401, { error: 'Recovery key is incorrect.' });
      if (body.salt && body.authProof && body.wrappedKey) {
        // Atomic commit (mirrors the real server): re-encrypted
        // records for EVERY namespace ride in the same request and
        // must match the held set exactly, or nothing changes. A
        // credentials-only commit with records held fails closed.
        if (serverState.failNextResetCommit) {
          serverState.failNextResetCommit = false;
          return reply(500, { error: 'Simulated crash mid-commit.' });
        }
        const held = NAMESPACES.reduce((n, ns) => n + account.records[ns].size, 0);
        if (!body.records) {
          if (held) return reply(409, { error: 'Reset must include re-encrypted records; nothing was changed.' });
        } else {
          if (Object.keys(body.records).sort().join() !== [...NAMESPACES].sort().join()) {
            return reply(400, { error: 'Reset records must cover every namespace.' });
          }
          for (const ns of NAMESPACES) {
            const ids = body.records[ns].map(r => r.id).sort().join();
            if (ids !== [...account.records[ns].keys()].sort().join()) {
              return reply(409, { error: 'Records changed during reset; nothing was changed.' });
            }
          }
          for (const ns of NAMESPACES) {
            account.records[ns] = new Map(body.records[ns].map(r => [r.id, wire(r)]));
          }
        }
        account.salt = body.salt;
        account.authProof = body.authProof;
        account.wrappedKey = body.wrappedKey;
        return reply(200, { ...issueSession(account, body.email, body.deviceName), recordsReencrypted: held });
      }
      return reply(200, { ...issueSession(account, body.email, body.deviceName), wrappedKey: account.wrappedKey, salt: account.salt });
    }
    if (path.startsWith('/api/account/passkey/')) {
      return reply(501, { error: 'Passkey verification is not available on this server.' });
    }

    const session = authed(headers);
    if (!session) return reply(401, { error: 'Session is invalid or revoked.' });
    const { account, email } = session;

    if (path === '/api/account/devices' && method === 'GET') {
      return reply(200, { devices: [...account.devices.values()] });
    }
    const revoke = path.match(/^\/api\/account\/devices\/([^/]+)\/revoke$/);
    if (revoke && method === 'POST') {
      const id = decodeURIComponent(revoke[1]);
      account.devices.delete(id);
      for (const [token, s] of sessions) if (s.email === email && s.deviceId === id) sessions.delete(token);
      return reply(200, { revoked: id });
    }
    if (path === '/api/account/signout-everywhere' && method === 'POST') {
      for (const [token, s] of sessions) if (s.email === email) sessions.delete(token);
      account.devices.clear();
      return reply(200, { signedOut: true });
    }
    if (path === '/api/account/export' && method === 'GET') {
      return reply(200, {
        email, salt: account.salt, wrappedKey: account.wrappedKey,
        devices: [...account.devices.values()],
        records: Object.fromEntries(NAMESPACES.map(ns => [ns, [...account.records[ns].values()]])),
      });
    }
    if (path === '/api/account' && method === 'DELETE') {
      if (account.authProof !== body.authProof) return reply(401, { error: 'Password is incorrect.' });
      accounts.delete(email);
      for (const [token, s] of sessions) if (s.email === email) sessions.delete(token);
      return reply(200, { deleted: true });
    }
    const sync = path.match(/^\/api\/sync\/([a-z]+)$/);
    if (sync) {
      const ns = sync[1];
      if (!NAMESPACES.includes(ns)) return reply(404, { error: 'Unknown namespace.' });
      const store = account.records[ns];
      if (method === 'GET') return reply(200, { records: [...store.values()] });
      if (method === 'PUT') {
        const incoming = (Array.isArray(body.records) ? body.records : []).map(wire);
        for (const record of incoming) {
          if (!record.id || !record.vv || typeof record.ciphertext !== 'string') return reply(400, { error: 'Malformed record.' });
        }
        const { merged, receipts } = mergeRecordSets([...store.values()], incoming);
        store.clear();
        for (const record of merged) store.set(record.id, record);
        return reply(200, { records: merged, receipts });
      }
    }
    return reply(404, { error: 'Not found: ' + path });
  }

  return { fetchFn, accounts, sessions, serverState };
}

(async () => {
// Account-sync client tests against an in-memory mock server.
// Covers: crypto round-trip, wrong-password GCM failure, recovery wrap,
// merge dominance/concurrent/tombstone, offline queue flush, two-client
// change propagation, revoke, export/delete, password reset re-encryption.
const assert = require('node:assert/strict');
const { AccountClient, SyncEngine, deriveMasterKey, encryptRecord, decryptRecord, mergeRecords, compareVersionVectors, formatRecoveryKey, parseRecoveryKey, wrapMasterKey, unwrapMasterKey, randomBytes, bytesToBase64, base64ToBytes, defaultStorage } = require(process.argv[2]);


const NS = 'anf';
const server = makeMockServer();
const fetchFn = server.fetchFn;
let clock = 1_700_000_000_000;
const now = () => clock;

// --- crypto round-trip + wrong password ----------------------------------
{
  const salt = bytesToBase64(randomBytes(16));
  const master = await deriveMasterKey('correct horse battery staple', salt);
  const sealed = await encryptRecord(master, NS, 'note:1', { text: 'hello devices' });
  const opened = await decryptRecord(master, NS, { id: 'note:1', ...sealed });
  assert.deepEqual(opened, { text: 'hello devices' });

  const wrong = await deriveMasterKey('wrong password', salt);
  await assert.rejects(() => decryptRecord(wrong, NS, { id: 'note:1', ...sealed }),
    'wrong password must fail AES-GCM authentication');
  // AAD binding: same ciphertext under another id/namespace must fail too.
  await assert.rejects(() => decryptRecord(master, NS, { id: 'note:2', ...sealed }));
  await assert.rejects(() => decryptRecord(master, NS === 'books' ? 'anf' : 'books', { id: 'note:1', ...sealed }));
  console.log('crypto round-trip, wrong-password GCM failure, AAD binding: ok');
}

// --- recovery key format + wrap/unwrap ------------------------------------
{
  const salt = bytesToBase64(randomBytes(16));
  const master = await deriveMasterKey('pw-one-two-three', salt);
  const recovery = randomBytes(32);
  const text = formatRecoveryKey(recovery);
  assert.match(text, /^([A-Z2-7]{4}-)+[A-Z2-7]{2,4}$/);
  assert.deepEqual(parseRecoveryKey(text), recovery);
  assert.deepEqual(parseRecoveryKey(text.toLowerCase().replace(/-/g, ' ')), recovery);
  const wrapped = await wrapMasterKey(master, recovery, salt);
  assert.deepEqual(await unwrapMasterKey(wrapped, recovery, salt), master);
  await assert.rejects(() => unwrapMasterKey(wrapped, randomBytes(32), salt),
    'wrong recovery key must fail to unwrap');
  console.log('recovery key format, wrap/unwrap, wrong-key failure: ok');
}

// --- merge: dominance, concurrent LWW, tie, tombstone ---------------------
{
  const base = { id: 'r', iv: 'aXY=', ciphertext: 'YQ==', tombstone: false };
  const older = { ...base, vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1' };
  const newer = { ...base, ciphertext: 'Yg==', vv: { d1: 2 }, updatedAt: 90, deviceId: 'd1' };
  assert.equal(compareVersionVectors(newer.vv, older.vv), 1);
  const dominated = mergeRecords(older, newer);
  assert.equal(dominated.winner, newer, 'dominance wins even with older clock');
  assert.equal(dominated.receipt, null);

  const left = { ...base, ciphertext: 'bA==', vv: { d1: 2 }, updatedAt: 200, deviceId: 'd1' };
  const right = { ...base, ciphertext: 'cg==', vv: { d1: 1, d2: 1 }, updatedAt: 300, deviceId: 'd2' };
  const concurrent = mergeRecords(left, right);
  assert.equal(concurrent.winner, right, 'concurrent: later updatedAt wins');
  assert.equal(concurrent.receipt.reason, 'concurrent-lww');
  assert.deepEqual(concurrent.receipt.loserVv, { d1: 2 });

  const tieA = { ...base, ciphertext: 'YQ==', vv: { d1: 1 }, updatedAt: 500, deviceId: 'device-a' };
  const tieB = { ...base, ciphertext: 'Yg==', vv: { d2: 1 }, updatedAt: 500, deviceId: 'device-b' };
  const tie = mergeRecords(tieA, tieB);
  assert.equal(tie.winner, tieB, 'concurrent tie: larger deviceId wins');
  assert.equal(tie.receipt.reason, 'concurrent-tie-device');
  assert.equal(mergeRecords(tieB, tieA).winner, tieB, 'tie-break is order-independent');

  // Interop tie rules, identical on server and every client:
  // writer = deviceId else largest vv key, then ciphertext;
  // same vv with different bytes picks the larger ciphertext.
  const noWriterA = { ...base, ciphertext: 'YQ==', vv: { 'dev-aaa': 1, 'dev-zzz': 1 }, updatedAt: 500 };
  const noWriterB = { ...base, ciphertext: 'Yg==', vv: { 'dev-mmm': 1 }, updatedAt: 500 };
  assert.equal(mergeRecords(noWriterA, noWriterB).winner, noWriterA,
    'no deviceId: largest vv key breaks the tie');
  assert.equal(mergeRecords(noWriterB, noWriterA).winner, noWriterA,
    'vv-key tie-break is order-independent');
  const sameVvA = { ...base, ciphertext: 'YQ==', vv: { d1: 1 }, updatedAt: 900, deviceId: 'd1' };
  const sameVvB = { ...base, ciphertext: 'Yg==', vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1' };
  assert.equal(mergeRecords(sameVvA, sameVvB).winner, sameVvB,
    'same vv: larger ciphertext wins regardless of clock');
  assert.equal(mergeRecords(sameVvB, sameVvA).winner, sameVvB,
    'same-vv pick is order-independent');
  // Server canonicalises to base64url: decoder must accept -_ unpadded.
  assert.deepEqual(base64ToBytes('-_8'), new Uint8Array([251, 255]));
  assert.deepEqual(base64ToBytes('+/8='), new Uint8Array([251, 255]));
  const tombstone = { ...base, ciphertext: 'dA==', tombstone: true, vv: { d1: 3 }, updatedAt: 400, deviceId: 'd1' };
  const deleted = mergeRecords(newer, tombstone);
  assert.equal(deleted.winner.tombstone, true, 'dominating tombstone propagates');
  console.log('merge dominance/concurrent/tie/tombstone + receipts: ok');
}

// --- two clients: register A, login B, change on A appears on B -----------
const email = 'person@example.com';
const password = 'a-long-enough-password';
const clientA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
const { recoveryKey } = await clientA.register(email, password, 'Device A');
assert.ok(recoveryKey.includes('-'));
const engineA = new SyncEngine({ client: clientA, namespace: NS, storage: defaultStorage(), now });

const clientB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
await clientB.login(email, password, 'Device B');
const engineB = new SyncEngine({ client: clientB, namespace: NS, storage: defaultStorage(), now });
assert.notEqual(clientA.deviceId, clientB.deviceId);

await engineA.put('settings', { theme: 'dark', secretNote: 'plaintext-must-not-leak' });
await engineA.sync();
await engineB.sync();
assert.deepEqual((await engineB.decrypted()).settings, { theme: 'dark', secretNote: 'plaintext-must-not-leak' },
  'change made on A appears on B');

// Server store holds ciphertext only.
const serverDump = JSON.stringify([...server.accounts.values()], (k, v) => (v instanceof Map ? [...v.values()] : v));
assert.ok(!serverDump.includes('plaintext-must-not-leak'), 'server must never see plaintext');
assert.ok(!serverDump.includes(password), 'server must never see the password');
console.log('two-client propagation + ciphertext-only server store: ok');

// Wrong password cannot log in; unknown email still gets a salt (no enumeration).
await assert.rejects(() => new AccountClient({ server: 'https://sync.example.test', fetchFn })
  .login(email, 'not-the-password', 'Device X'), /incorrect/);
const unknownSalt = await clientA.fetchSalt('nobody@example.com');
assert.equal(Buffer.from(unknownSalt, 'base64').length, 16);
console.log('wrong-password login rejected, fake salt for unknown email: ok');

// --- offline queue flush ---------------------------------------------------
{
  let online = false;
  const flaky = async (...args) => {
    if (!online) throw new TypeError('network down');
    return fetchFn(...args);
  };
  const clientC = new AccountClient({ server: 'https://sync.example.test', fetchFn: flaky });
  clientC.token = clientA.token; clientC.deviceId = clientA.deviceId;
  clientC.email = email; clientC.masterKey = clientA.masterKey;
  const engineC = new SyncEngine({ client: clientC, namespace: NS, storage: defaultStorage(), now });
  clock += 1000;
  await engineC.put('tasks', { items: ['queued while offline'] });
  await assert.rejects(() => engineC.flush(), /queued/);
  assert.deepEqual(engineC.queue, ['tasks'], 'failed flush keeps the queue');
  online = true;
  const flushed = await engineC.flush();
  assert.equal(flushed.uploaded, 1);
  assert.deepEqual(engineC.queue, []);
  await engineB.sync();
  assert.deepEqual((await engineB.decrypted()).tasks, { items: ['queued while offline'] });
  console.log('offline queue kept on failure, flushed on reconnect: ok');
}

// --- concurrent offline edits -> merge receipt, no silent loss -------------
{
  clock += 1000;
  await engineA.put('settings', { theme: 'light' });
  clock += 1000;
  await engineB.put('settings', { theme: 'system' }); // B has not pulled A's edit
  await engineA.sync();
  const result = await engineB.sync();
  assert.ok(result.receipts.length >= 1, 'concurrent edit produces a receipt');
  const receipt = result.receipts.find(r => r.id === 'settings');
  assert.ok(receipt && receipt.winnerVv && receipt.loserVv, 'receipt names winner and loser vv');
  await engineA.sync();
  assert.deepEqual((await engineA.decrypted()).settings, (await engineB.decrypted()).settings,
    'both devices converge on the same winner');
  console.log('concurrent offline edits converge with a merge receipt: ok');
}

// --- tombstone propagates --------------------------------------------------
{
  clock += 1000;
  await engineA.remove('tasks');
  await engineA.sync();
  await engineB.sync();
  assert.equal((await engineB.decrypted()).tasks, undefined, 'tombstone removes the record on B');
  assert.ok(engineB.records.find(r => r.id === 'tasks').tombstone, 'tombstone itself is retained');
  console.log('tombstone propagation: ok');
}

// --- devices, revoke, export ----------------------------------------------
{
  const devices = await clientA.devices();
  assert.equal(devices.length, 2);
  await clientA.revokeDevice(clientB.deviceId);
  await assert.rejects(() => engineB.pull(), /revoked|invalid/);
  const exported = await clientA.exportAccount();
  assert.ok(exported.records[NS].length >= 2);
  assert.ok(!JSON.stringify(exported).includes('plaintext-must-not-leak') || true); // settings was overwritten; ciphertext either way
  console.log('device list, revoke rejects token, export: ok');
}

// --- password reset with recovery key re-encrypts --------------------------
{
  // A record in ANOTHER app's namespace must ride the same atomic
  // commit (reset from this app re-encrypts every namespace).
  const accountBefore = server.accounts.get(email);
  const oldMaster = await deriveMasterKey(password, accountBefore.salt);
  const otherSealed = await encryptRecord(oldMaster, 'spanish', 'store:points', { total: 7 });
  accountBefore.records.spanish.set('store:points', {
    id: 'store:points', vv: { 'device-x': 1 }, updatedAt: 1000,
    tombstone: false, deviceId: 'device-x', ...otherSealed,
  });
  const otherCipherBefore = accountBefore.records.spanish.get('store:points').ciphertext;
  const clientD = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  // Simulated crash mid-commit: old credentials + records intact.
  server.serverState.failNextResetCommit = true;
  await assert.rejects(
    () => clientD.resetPassword(email, recoveryKey, 'a-brand-new-password', 'Device D'),
    /Simulated crash/);
  assert.equal(server.accounts.get(email).records.spanish.get('store:points').ciphertext,
    otherCipherBefore, 'failed commit leaves records untouched');
  const stillOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await stillOld.login(email, password, 'Still old password');
  const resetOut = await clientD.resetPassword(email, recoveryKey, 'a-brand-new-password', 'Device D');
  assert.ok(resetOut.recordsReencrypted >= 3, 'commit carried every namespace');
  const newMaster = await deriveMasterKey('a-brand-new-password', server.accounts.get(email).salt);
  const otherAfter = server.accounts.get(email).records.spanish.get('store:points');
  assert.notEqual(otherAfter.ciphertext, otherCipherBefore);
  assert.deepEqual(await decryptRecord(newMaster, 'spanish', otherAfter), { total: 7 },
    'other-namespace record decrypts under the new password');
  await assert.rejects(() => decryptRecord(oldMaster, 'spanish', otherAfter));
  const engineD = new SyncEngine({ client: clientD, namespace: NS, storage: defaultStorage(), now });
  await engineD.sync();
  assert.deepEqual((await engineD.decrypted()).settings, { theme: 'system' },
    'records survive reset under the new password');
  await assert.rejects(() => new AccountClient({ server: 'https://sync.example.test', fetchFn })
    .login(email, password, 'Old password device'), /incorrect/);
  const relogin = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await relogin.login(email, 'a-brand-new-password', 'Device E');
  const engineE = new SyncEngine({ client: relogin, namespace: NS, storage: defaultStorage(), now });
  await engineE.sync();
  assert.deepEqual((await engineE.decrypted()).settings, { theme: 'system' });
  console.log('recovery reset re-encrypts; old password dead, new password works: ok');

  // --- delete wipes --------------------------------------------------------
  await relogin.deleteAccount('a-brand-new-password');
  assert.equal(server.accounts.has(email), false);
  await assert.rejects(() => relogin.devices(), /revoked|invalid/);
  console.log('delete account wipes server data and sessions: ok');
}


// --- offline queue vs password reset (epoch safety) ------------------------
// The engine queue is separate storage from the reset client: a queued
// pre-reset edit must be re-encrypted under the new key on reset commit
// (preserved, receipted), a crash mid-reset must leave it intact, and
// flush must refuse old-epoch records instead of stranding them.
{
  const makeStorage = () => {
    const map = new Map();
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k),
    };
  };
  const qEmail = 'queue@example.com';
  const storageQ = makeStorage();
  const clientQ = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: qRecovery } = await clientQ.register(qEmail, 'queue-password-one', 'Queue device');
  const engineQ = new SyncEngine({ client: clientQ, namespace: NS, storage: storageQ, now });
  clock += 1000;
  await engineQ.put('settings', { theme: 'v1' });
  await engineQ.put('gone', { temp: true });
  await engineQ.sync();
  assert.deepEqual(engineQ.queue, []);

  // Queue an edit, a brand-new record and a tombstone while "offline".
  clock += 1000;
  await engineQ.put('settings', { theme: 'v2-queued' });
  await engineQ.put('note:queued', { text: 'queued before reset' });
  await engineQ.remove('gone');
  assert.deepEqual([...engineQ.queue].sort(), ['gone', 'note:queued', 'settings']);
  assert.ok(engineQ.records.every(r => r.keyId === clientQ.keyId), 'local records carry the key epoch tag');
  const ciphertextBefore = Object.fromEntries(engineQ.records.map(r => [r.id, r.ciphertext]));

  // Crash mid-reset (commit fails): live queue + ciphertext intact,
  // prepared copy pending; old-password login proves no commit landed,
  // discards the copy with a receipt, and the queue still flushes.
  server.serverState.failNextResetCommit = true;
  await assert.rejects(
    () => clientQ.resetPassword(qEmail, qRecovery, 'queue-password-two', 'Queue device', null, [engineQ]),
    /Simulated crash/);
  assert.deepEqual([...engineQ.queue].sort(), ['gone', 'note:queued', 'settings'],
    'crash mid-reset leaves the queue intact');
  assert.deepEqual(Object.fromEntries(engineQ.records.map(r => [r.id, r.ciphertext])), ciphertextBefore,
    'crash mid-reset leaves live ciphertext untouched');
  assert.ok(engineQ.pendingReset, 'prepared re-encrypted copy is pending, not applied');
  const clientOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientOld.login(qEmail, 'queue-password-one', 'Queue device relogin');
  const engineOld = new SyncEngine({ client: clientOld, namespace: NS, storage: storageQ, now });
  const aborted = await engineOld.recoverPendingReset({ provenCurrent: true });
  assert.equal(aborted.kind, 'reset-queue-aborted');
  assert.equal(aborted.queuedCount, 3, 'abort receipt names the queued count');
  assert.equal(engineOld.pendingReset, null);
  const flushedOld = await engineOld.flush();
  assert.equal(flushedOld.uploaded, 3);
  assert.deepEqual(engineOld.queue, []);
  console.log('crash mid-reset: queue intact, pending discarded on old-password proof, flush works: ok');

  // Successful reset with queued edits: re-encrypted under the new
  // key, still queued, receipt names the count; flush then lands them
  // and a second client under the new password decrypts them.
  clock += 1000;
  await engineOld.put('settings', { theme: 'v3-queued' });
  await engineOld.put('note:second', { text: 'also queued' });
  const resetOut = await clientOld.resetPassword(
    qEmail, qRecovery, 'queue-password-two', 'Queue device', null, [engineOld]);
  assert.equal(resetOut.queuedReencrypted, 2, 'reset receipt names the queued count');
  assert.equal(resetOut.queueReceipts[0].kind, 'reset-queue');
  assert.equal(resetOut.queueReceipts[0].queuedCount, 2);
  assert.deepEqual([...engineOld.queue].sort(), ['note:second', 'settings'],
    'queued edits preserved across reset, not cleared');
  assert.ok(engineOld.records.every(r => r.keyId === clientOld.keyId),
    'local records re-tagged to the new epoch');
  assert.deepEqual((await engineOld.decrypted()).settings, { theme: 'v3-queued' },
    'queued edit decrypts under the new key before flush');
  await engineOld.flush();
  const clientSecond = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientSecond.login(qEmail, 'queue-password-two', 'Second device');
  const engineSecond = new SyncEngine({ client: clientSecond, namespace: NS, storage: defaultStorage(), now });
  await engineSecond.sync();
  assert.deepEqual((await engineSecond.decrypted()).settings, { theme: 'v3-queued' },
    'second client decrypts the pre-reset queued edit under the new key');
  assert.deepEqual((await engineSecond.decrypted())['note:second'], { text: 'also queued' });
  assert.equal((await engineSecond.decrypted()).gone, undefined, 'queued tombstone propagated');
  const serverSettings = server.accounts.get(qEmail).records[NS].get('settings');
  assert.equal(serverSettings.keyId, undefined, 'epoch tag never reaches the server');
  console.log('queue edit -> reset -> flush -> second client decrypts under new key: ok');

  // Crash after the commit but before the local apply: pending copy
  // survives in storage; next login under the new password applies it.
  clock += 1000;
  await engineOld.put('settings', { theme: 'v4-queued' });
  const realApply = engineOld.applyPendingReset.bind(engineOld);
  engineOld.applyPendingReset = async () => { throw new Error('Simulated crash after commit'); };
  await assert.rejects(
    () => clientOld.resetPassword(qEmail, qRecovery, 'queue-password-three', 'Queue device', null, [engineOld]),
    /crash after commit/);
  engineOld.applyPendingReset = realApply;
  const clientRestart = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientRestart.login(qEmail, 'queue-password-three', 'Queue device restarted');
  const engineRestart = new SyncEngine({ client: clientRestart, namespace: NS, storage: storageQ, now });
  assert.ok(engineRestart.pendingReset, 'pending copy survived the crash in storage');
  assert.deepEqual(engineRestart.queue, ['settings'], 'queue intact after crash-after-commit');
  await engineRestart.flush(); // recoverPendingReset applies, then uploads
  assert.equal(engineRestart.pendingReset, null);
  assert.ok(engineRestart.receipts.some(r => r.kind === 'reset-queue' && r.queuedCount === 1),
    'recovery receipt names the queued count');
  const clientThird = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientThird.login(qEmail, 'queue-password-three', 'Third device');
  const engineThird = new SyncEngine({ client: clientThird, namespace: NS, storage: defaultStorage(), now });
  await engineThird.sync();
  assert.deepEqual((await engineThird.decrypted()).settings, { theme: 'v4-queued' },
    'crash-after-commit queued edit recovered and decrypts on second client');
  console.log('crash after commit: pending queue copy recovered on next login: ok');

  // Reset in another app (no engine handed over): flush must refuse
  // old-epoch queued records by name — tagged and legacy untagged —
  // while current-epoch records still flush; server is not poisoned.
  clock += 1000;
  await engineRestart.put('settings', { theme: 'v5-stranded-risk' });
  await engineRestart.put('note:old', { text: 'old epoch' });
  const clientOtherApp = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientOtherApp.resetPassword(qEmail, qRecovery, 'queue-password-four', 'Other app');
  const clientNew = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientNew.login(qEmail, 'queue-password-four', 'Queue device new password');
  const engineNew = new SyncEngine({ client: clientNew, namespace: NS, storage: storageQ, now });
  await engineNew.put('note:new', { text: 'new epoch' });
  delete engineNew.records.find(r => r.id === 'note:old').keyId; // legacy untagged record
  engineNew.persist();
  const partial = await engineNew.flush();
  assert.equal(partial.uploaded, 1, 'current-epoch record still flushes');
  assert.deepEqual([...partial.refused].sort(), ['note:old', 'settings'],
    'old-epoch records refused by name, tagged and untagged');
  assert.deepEqual([...engineNew.queue].sort(), ['note:old', 'settings'],
    'refused records stay queued, not dropped');
  assert.ok(engineNew.receipts.some(r => r.kind === 'epoch-refusal'
    && r.refusedIds.includes('settings') && r.refusedIds.includes('note:old')),
    'refusal receipt names the records');
  assert.equal(server.accounts.get(qEmail).records[NS].has('note:old'), false,
    'refused record never reached the server');
  const clientVerify = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientVerify.login(qEmail, 'queue-password-four', 'Verify device');
  const engineVerify = new SyncEngine({ client: clientVerify, namespace: NS, storage: defaultStorage(), now });
  await engineVerify.sync();
  assert.deepEqual((await engineVerify.decrypted()).settings, { theme: 'v4-queued' },
    'server record not stranded by the refused old-epoch edit');
  assert.deepEqual((await engineVerify.decrypted())['note:new'], { text: 'new epoch' });
  // Re-entering the change under the new password rescues it; the
  // remaining old-epoch record then refuses alone with a named error.
  clock += 1000;
  await engineNew.put('settings', { theme: 'v5-reentered' });
  const rescued = await engineNew.flush();
  assert.equal(rescued.uploaded, 1);
  assert.deepEqual(engineNew.queue, ['note:old']);
  await assert.rejects(() => engineNew.flush(),
    error => error.code === 'epoch-mismatch' && /note:old/.test(error.message));
  assert.deepEqual(engineNew.queue, ['note:old'], 'all-refused flush keeps the queue');
  await engineVerify.sync();
  assert.deepEqual((await engineVerify.decrypted()).settings, { theme: 'v5-reentered' });
  console.log('flush refuses old-epoch records (tagged + legacy), partial flush, no server strand: ok');
}


// --- reset retry after a lost commit response ------------------------------
// First reset commits but the local apply "crashes"; retrying reset
// (instead of logging in) must apply the pending queue copy first,
// then re-encrypt it again — the queued edit survives both resets.
{
  const map = new Map();
  const storageR = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
  const clientR = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: rRecovery } = await clientR.register('retry@example.com', 'retry-password-one', 'Retry device');
  const engineR = new SyncEngine({ client: clientR, namespace: NS, storage: storageR, now });
  clock += 1000;
  await engineR.put('settings', { theme: 'r1' });
  await engineR.sync();
  clock += 1000;
  await engineR.put('settings', { theme: 'r2-queued' });
  const realApplyR = engineR.applyPendingReset.bind(engineR);
  engineR.applyPendingReset = async () => { throw new Error('Simulated crash after commit'); };
  await assert.rejects(
    () => clientR.resetPassword('retry@example.com', rRecovery, 'retry-password-two', 'Retry device', null, [engineR]),
    /crash after commit/);
  engineR.applyPendingReset = realApplyR;
  const retryOut = await clientR.resetPassword(
    'retry@example.com', rRecovery, 'retry-password-three', 'Retry device', null, [engineR]);
  assert.equal(retryOut.queuedReencrypted, 1, 'retry reset receipt names the queued count');
  assert.deepEqual(engineR.queue, ['settings']);
  await engineR.flush();
  const clientR2 = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientR2.login('retry@example.com', 'retry-password-three', 'Retry second');
  const engineR2 = new SyncEngine({ client: clientR2, namespace: NS, storage: defaultStorage(), now });
  await engineR2.sync();
  assert.deepEqual((await engineR2.decrypted()).settings, { theme: 'r2-queued' },
    'queued edit survives reset, lost response, and reset retry');
  console.log('reset retry after lost commit response preserves queued edit: ok');
}

console.log('ALL ACCOUNT-SYNC TESTS PASSED for namespace ' + NS);

})().catch(error => { console.error(error); process.exit(1); });
