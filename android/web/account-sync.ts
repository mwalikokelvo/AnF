// Account sync (same account, many devices): client core + panel.
// Plain JS with JSDoc in a .ts module so esbuild bundles it like the
// neighbouring android/web modules; no dependencies, WebCrypto only.
// Account sync client core: same account, many devices, end-to-end encrypted.
// Original small core, duplicated per app. WebCrypto only, no dependencies.
// Contract: account-sync spec (Dec 26). The server stores ciphertext only;
// the master key is derived on this device and never sent anywhere.
//
// Crypto summary:
//   salt       16 random bytes per account, stored server-side (base64).
//   masterKey  PBKDF2-HMAC-SHA256(password, salt, 600000) -> 256 bit.
//   authProof  SHA-256(masterKey || "anf-auth-v1") hex; the password and the
//              master key themselves are never sent.
//   records    AES-256-GCM(masterKey, random 12-byte IV), AAD = ns + "/" + id.
//   recovery   32 random bytes shown once as grouped base32; wraps the master
//              key under PBKDF2(recoveryKey, salt, 600000). Lost password and
//              lost recovery key means the synced data cannot be recovered.
//   passkey    WebAuthn signs in (session) but does not decrypt: decryption
//              still needs the password or the recovery key, unless a future
//              PRF wrap is stored. The UI says this plainly; nothing is faked.

export const PBKDF2_ITERATIONS = 600000;
export const NAMESPACES = ['anf', 'books', 'spanish', 'kevoroom'];
const AUTH_LABEL = 'anf-auth-v1';
const RECOVERY_LABEL = 'anf-recovery-v1';
const KEY_ID_LABEL = 'anf-key-id-v1';
const VERIFIER_PLAINTEXT = 'anf-account-verifier-v1';
export const MAX_RECORD_BYTES = 512 * 1024;

const subtle = () => {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new Error('WebCrypto is unavailable on this device, so account sync cannot run safely.');
  return c.subtle;
};
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToBase64(bytes) {
  let text = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 8192) text += String.fromCharCode(...view.subarray(i, i + 8192));
  return btoa(text);
}
export function base64ToBytes(text) {
  // Accept standard base64 and base64url, padded or not: this client
  // emits standard base64, the server canonicalises to base64url.
  let clean = String(text || '').replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4) clean += '=';
  const raw = atob(clean);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
export function bytesToHex(bytes) {
  return [...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function randomBytes(length) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

// --- key derivation -------------------------------------------------------

async function pbkdf2Bits(material, saltBytes) {
  const base = await subtle().importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle().deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: PBKDF2_ITERATIONS }, base, 256);
  return new Uint8Array(bits);
}

/** Derive the 32-byte master key from a password and the account salt (base64). */
export async function deriveMasterKey(password, saltBase64) {
  if (!password) throw new Error('Enter your account password.');
  return pbkdf2Bits(encoder.encode(String(password)), base64ToBytes(saltBase64));
}

async function importAesKey(rawBytes) {
  return subtle().importKey('raw', rawBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function sha256Hex(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const joined = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { joined.set(part, at); at += part.length; }
  return bytesToHex(new Uint8Array(await subtle().digest('SHA-256', joined)));
}

/** Proof sent to the server instead of the password or the master key. */
export function authProof(masterKeyBytes) {
  return sha256Hex([masterKeyBytes, encoder.encode(AUTH_LABEL)]);
}

/** Proof that the caller holds the recovery key, without sending the key. */
export function recoveryProof(recoveryKeyBytes) {
  return sha256Hex([recoveryKeyBytes, encoder.encode(RECOVERY_LABEL)]);
}

/**
 * Local epoch tag for a master key: SHA-256(masterKey || label), first
 * 16 hex chars. Stored only beside local records (never sent; the
 * server whitelists record fields and would strip it) so the offline
 * queue can tell which key epoch encrypted a record after a password
 * reset changes the master key. Reveals nothing usable: the master
 * key is 256-bit and the tag is a one-way hash of it.
 */
export async function keyIdFor(masterKeyBytes) {
  return (await sha256Hex([masterKeyBytes, encoder.encode(KEY_ID_LABEL)])).slice(0, 16);
}

/** Wire shape of a record: local-only fields (keyId) never leave the device. */
function wireRecord(record) {
  const { keyId, ...wire } = record;
  return wire;
}

// --- record encryption ----------------------------------------------------

export async function encryptRecord(masterKeyBytes, namespace, id, value) {
  const plaintext = encoder.encode(JSON.stringify(value === undefined ? null : value));
  if (plaintext.length > MAX_RECORD_BYTES) {
    throw new Error('Record "' + id + '" is ' + plaintext.length + ' bytes; account sync caps one record at ' + MAX_RECORD_BYTES + ' bytes. It was not synced.');
  }
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(namespace + '/' + id) }, key, plaintext);
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
}

/** Throws (AES-GCM authentication failure) on a wrong key or tampered data. */
export async function decryptRecord(masterKeyBytes, namespace, record) {
  const key = await importAesKey(masterKeyBytes);
  const plaintext = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv), additionalData: encoder.encode(namespace + '/' + record.id) },
    key, base64ToBytes(record.ciphertext));
  return JSON.parse(decoder.decode(plaintext));
}

/**
 * Raw-byte variants for reset re-encryption: plaintext bytes are
 * preserved exactly, whatever JSON shape another app wrote.
 */
async function decryptRecordRaw(masterKeyBytes, namespace, record) {
  const key = await importAesKey(masterKeyBytes);
  const plaintext = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv), additionalData: encoder.encode(namespace + '/' + record.id) },
    key, base64ToBytes(record.ciphertext));
  return new Uint8Array(plaintext);
}

async function encryptRecordRaw(masterKeyBytes, namespace, id, plaintextBytes) {
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(namespace + '/' + id) }, key, plaintextBytes);
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
}

// --- recovery key ---------------------------------------------------------

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function formatRecoveryKey(bytes) {
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out.replace(/(.{4})/g, '$1-').replace(/-$/, '');
}
export function parseRecoveryKey(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  if (clean.length < 52) throw new Error('That recovery key is too short. Check it and try again.');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  const bytes = new Uint8Array(out.slice(0, 32));
  if (bytes.length !== 32) throw new Error('That recovery key does not decode to 32 bytes.');
  return bytes;
}

/** Wrap the master key under the recovery key. Returns an opaque JSON string. */
export async function wrapMasterKey(masterKeyBytes, recoveryKeyBytes, saltBase64) {
  const wrapKey = await pbkdf2Bits(recoveryKeyBytes, base64ToBytes(saltBase64));
  const iv = randomBytes(12);
  const key = await importAesKey(wrapKey);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(RECOVERY_LABEL) }, key, masterKeyBytes);
  return JSON.stringify({ v: 1, iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) });
}

/** Unwrap with the recovery key. Throws on a wrong recovery key. */
export async function unwrapMasterKey(wrappedKey, recoveryKeyBytes, saltBase64) {
  let blob;
  try { blob = typeof wrappedKey === 'string' ? JSON.parse(wrappedKey) : wrappedKey; } catch { throw new Error('The stored recovery wrap is unreadable.'); }
  if (!blob || !blob.iv || !blob.ciphertext) throw new Error('The stored recovery wrap is unreadable.');
  const wrapKey = await pbkdf2Bits(recoveryKeyBytes, base64ToBytes(saltBase64));
  const key = await importAesKey(wrapKey);
  const raw = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(blob.iv), additionalData: encoder.encode(RECOVERY_LABEL) },
    key, base64ToBytes(blob.ciphertext));
  return new Uint8Array(raw);
}

// --- version vectors and merge (identical rule on client and server) ------

/** -1: a is dominated by b, 0: equal, 1: a dominates b, 2: concurrent. */
export function compareVersionVectors(a, b) {
  let aAhead = false, bAhead = false;
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const key of keys) {
    const av = (a && a[key]) || 0, bv = (b && b[key]) || 0;
    if (av > bv) aAhead = true;
    if (bv > av) bAhead = true;
  }
  if (aAhead && bAhead) return 2;
  if (aAhead) return 1;
  if (bAhead) return -1;
  return 0;
}

function writerOf(record) {
  if (record && typeof record.deviceId === 'string' && record.deviceId) return record.deviceId;
  // Records without a writer field: largest vv key, the same fallback
  // the server and the other app clients use.
  return Object.keys(record?.vv || {}).sort().pop() || '';
}

function sameContent(a, b) {
  // Ciphertext + tombstone only, matching the server and other clients:
  // same vv and ciphertext is the same record even if iv differs.
  return a.ciphertext === b.ciphertext && !!a.tombstone === !!b.tombstone;
}

/**
 * Merge two versions of one record. Dominance wins; concurrent versions use
 * last-writer-wins on updatedAt, ties go to the larger device id. A concurrent
 * loser is never dropped silently: it is named in the returned receipt.
 */
export function mergeRecords(a, b, now = Date.now()) {
  if (!a) return { winner: b, receipt: null };
  if (!b) return { winner: a, receipt: null };
  const order = compareVersionVectors(a.vv, b.vv);
  if (order === 1) return { winner: a, receipt: null };
  if (order === -1) return { winner: b, receipt: null };
  if (order === 0 && sameContent(a, b)) return { winner: a, receipt: null };
  let winner, reason;
  if (order === 0) {
    // Same vv, different bytes: deterministic pick, still receipted.
    winner = a.ciphertext >= b.ciphertext ? a : b;
    reason = 'same-vv';
  } else if (a.updatedAt !== b.updatedAt) {
    winner = a.updatedAt > b.updatedAt ? a : b;
    reason = 'concurrent-lww';
  } else if (writerOf(a) !== writerOf(b)) {
    winner = writerOf(a) > writerOf(b) ? a : b;
    reason = 'concurrent-tie-device';
  } else {
    winner = a.ciphertext >= b.ciphertext ? a : b;
    reason = 'concurrent-tie-ciphertext';
  }
  const loser = winner === a ? b : a;
  const receipt = sameContent(winner, loser) ? null : {
    id: winner.id,
    reason,
    winnerVv: winner.vv, loserVv: loser.vv,
    winnerDevice: writerOf(winner), loserDevice: writerOf(loser),
    winnerTombstone: !!winner.tombstone, loserTombstone: !!loser.tombstone,
    at: now,
  };
  return { winner, receipt };
}

/** Merge two record lists by id. Returns { merged, receipts }. */
export function mergeRecordSets(local, remote, now = Date.now()) {
  const byId = new Map();
  const receipts = [];
  for (const record of local || []) byId.set(record.id, record);
  for (const record of remote || []) {
    const existing = byId.get(record.id);
    if (!existing) { byId.set(record.id, record); continue; }
    const { winner, receipt } = mergeRecords(existing, record, now);
    byId.set(record.id, winner);
    if (receipt) receipts.push(receipt);
  }
  return { merged: [...byId.values()], receipts };
}

// --- HTTP client ----------------------------------------------------------

export function normalizeServerUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Enter your sync server address, for example https://sync.example.com'); }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error('The sync server must use HTTPS (plain HTTP is only accepted for localhost).');
  }
  if (url.username || url.password) throw new Error('The sync server address must not contain a username or password.');
  return url.href.replace(/\/+$/, '');
}

export class AccountClient {
  constructor({ server, fetchFn } = {}) {
    this.server = normalizeServerUrl(server);
    this.fetchFn = fetchFn || ((...args) => globalThis.fetch(...args));
    this.token = null;
    this.deviceId = null;
    this.email = null;
    this.masterKey = null; // memory only, never persisted
    this.keyId = null; // epoch tag of masterKey (see keyIdFor)
    this.resetting = false; // true while resetPassword runs; engines refuse mutations
  }

  async request(path, { method = 'GET', body, auth = false } = {}) {
    let response;
    try {
      response = await this.fetchFn(this.server + path, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(auth && this.token ? { authorization: 'Bearer ' + this.token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      const offline = new Error('Could not reach the sync server. Changes stay queued on this device.');
      offline.code = 'offline';
      offline.cause = error;
      throw offline;
    }
    let data = null;
    try { data = await response.json(); } catch { /* empty body */ }
    if (!response.ok) {
      const error = new Error((data && data.error) || ('Sync server answered ' + response.status + '.'));
      error.status = response.status;
      throw error;
    }
    return data || {};
  }

  async fetchSalt(email) {
    const data = await this.request('/api/account/salt', { method: 'POST', body: { email } });
    if (!data.salt) throw new Error('The sync server did not return an account salt.');
    return data.salt;
  }

  /** Create the account. Returns the recovery key text, shown to the user once. */
  async register(email, password, deviceName) {
    const salt = bytesToBase64(randomBytes(16));
    const masterKey = await deriveMasterKey(password, salt);
    const recoveryKeyBytes = randomBytes(32);
    const wrappedKey = await wrapMasterKey(masterKey, recoveryKeyBytes, salt);
    const data = await this.request('/api/account/register', {
      method: 'POST',
      body: {
        email, salt, wrappedKey, deviceName,
        authProof: await authProof(masterKey),
        recoveryProof: await recoveryProof(recoveryKeyBytes),
      },
    });
    await this.adoptSession(data, email, masterKey);
    return { recoveryKey: formatRecoveryKey(recoveryKeyBytes), deviceId: this.deviceId };
  }

  async login(email, password, deviceName) {
    const salt = await this.fetchSalt(email);
    const masterKey = await deriveMasterKey(password, salt);
    const data = await this.request('/api/account/login', {
      method: 'POST',
      body: { email, deviceName, authProof: await authProof(masterKey) },
    });
    await this.adoptSession(data, email, masterKey);
    return { deviceId: this.deviceId };
  }

  async setMasterKey(masterKey) {
    this.masterKey = masterKey || null;
    this.keyId = masterKey ? await keyIdFor(masterKey) : null;
  }

  async adoptSession(data, email, masterKey) {
    if (!data.token || !data.deviceId) throw new Error('The sync server did not return a session.');
    this.token = data.token;
    this.deviceId = data.deviceId;
    this.email = email;
    if (masterKey) await this.setMasterKey(masterKey);
  }

  signOutLocal() {
    this.token = null;
    this.deviceId = null;
    this.email = null;
    this.masterKey = null;
    this.keyId = null;
  }

  async devices() {
    const data = await this.request('/api/account/devices', { auth: true });
    return Array.isArray(data.devices) ? data.devices : (Array.isArray(data) ? data : []);
  }
  revokeDevice(id) {
    return this.request('/api/account/devices/' + encodeURIComponent(id) + '/revoke', { method: 'POST', auth: true, body: {} });
  }
  signOutEverywhere() {
    return this.request('/api/account/signout-everywhere', { method: 'POST', auth: true, body: {} });
  }
  exportAccount() {
    return this.request('/api/account/export', { auth: true });
  }
  async deleteAccount(password) {
    const salt = await this.fetchSalt(this.email);
    const masterKey = await deriveMasterKey(password, salt);
    return this.request('/api/account', {
      method: 'DELETE', auth: true, body: { authProof: await authProof(masterKey) },
    });
  }

  // Passkeys: sign-in only. Decryption still needs password/recovery (above).
  async passkeyRegister() {
    const options = await this.request('/api/account/passkey/register/options', { method: 'POST', auth: true, body: {} });
    const credential = await createPasskeyCredential(options);
    return this.request('/api/account/passkey/register/verify', { method: 'POST', auth: true, body: { credential } });
  }
  async passkeyLogin(email, deviceName) {
    const options = await this.request('/api/account/passkey/login/options', { method: 'POST', body: { email } });
    const credential = await getPasskeyCredential(options);
    const data = await this.request('/api/account/passkey/login/verify', {
      method: 'POST', body: { email, deviceName, credential },
    });
    await this.adoptSession(data, email, null); // session only; master key stays locked
    return { deviceId: this.deviceId, decryptionLocked: true };
  }

  /**
   * Password reset with the recovery key, atomic. The master key is
   * derived from the password, so a new password means a new master
   * key: every namespace is downloaded, decrypted with the recovered
   * old key and re-encrypted under the new key LOCALLY, then the
   * re-encrypted records and the new credentials are sent in ONE
   * reset commit. The server swaps both in a single transaction, so
   * closing the app or failing anywhere mid-reset leaves the old
   * credentials and old-key records intact together — never a mix.
   * If records changed during the reset the server refuses (409,
   * nothing changed) and this retries from a fresh download.
   */
  async resetPassword(email, recoveryKeyText, newPassword, deviceName, onProgress, engines) {
    if (this.resetting) throw new Error('A password reset is already running on this device.');
    this.resetting = true;
    try {
    const recoveryKeyBytes = parseRecoveryKey(recoveryKeyText);
    const proof = await recoveryProof(recoveryKeyBytes);
    const start = await this.request('/api/account/reset', {
      method: 'POST', body: { email, recoveryProof: proof, deviceName },
    });
    if (!start.wrappedKey || !start.salt) throw new Error('The sync server did not return the recovery wrap.');
    const oldMaster = await unwrapMasterKey(start.wrappedKey, recoveryKeyBytes, start.salt);
    await this.adoptSession(start, email, oldMaster);
    const newSalt = bytesToBase64(randomBytes(16));
    const newMaster = await deriveMasterKey(newPassword, newSalt);
    const wrappedKey = await wrapMasterKey(newMaster, recoveryKeyBytes, newSalt);
    // Offline queues live in separate local storage from this client:
    // a queued pre-reset edit is NOT on the server, so the atomic
    // commit below cannot carry it, and flushing it afterwards under
    // the old key would strand that record. Before committing, each
    // engine prepares a re-encrypted copy of its local records under
    // the new key and persists it as pendingReset WITHOUT touching
    // the live records/queue. Commit success applies it (edits
    // preserved, still queued); failure or a crash before the commit
    // leaves the live queue intact under the old key; a crash after
    // the commit but before the apply is recovered on next unlock,
    // when the pending copy's keyId matches the new master key.
    const localEngines = Array.isArray(engines) ? engines : [];
    // A leftover pending copy whose epoch matches the recovered old
    // master means a previous reset DID commit (its response was
    // lost): apply it first so its queued edits are re-encrypted
    // again below instead of being overwritten by the new prepare.
    for (const engine of localEngines) {
      if (engine.pendingReset && engine.pendingReset.keyId === this.keyId) {
        await engine.applyPendingReset(engine.pendingReset, { deviceId: this.deviceId });
      }
    }
    const prepared = [];
    for (const engine of localEngines) {
      prepared.push({ engine, pending: await engine.preparePendingReset(oldMaster, newMaster) });
    }
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const records = {};
      for (const namespace of NAMESPACES) {
        if (onProgress) onProgress(namespace);
        const data = await this.request('/api/sync/' + namespace, { auth: true });
        const held = Array.isArray(data.records) ? data.records : [];
        records[namespace] = [];
        for (const record of held) {
          const plaintext = await decryptRecordRaw(oldMaster, namespace, record);
          const sealed = await encryptRecordRaw(newMaster, namespace, record.id, plaintext);
          records[namespace].push({
            ...record, ...sealed,
            vv: { ...record.vv, [this.deviceId]: ((record.vv && record.vv[this.deviceId]) || 0) + 1 },
            updatedAt: Date.now(), deviceId: this.deviceId,
          });
        }
      }
      // Remember the reset-carried version vectors in each pending
      // copy: on apply, queued edits merge them in so they DOMINATE
      // the reset copy instead of racing it on updatedAt (a skewed
      // device clock must not lose a queued edit to its own reset).
      for (const { engine, pending } of prepared) {
        pending.serverVv = Object.fromEntries(
          (records[engine.namespace] || []).map(r => [r.id, r.vv]));
        engine.write('pendingReset', pending);
      }
      try {
        const done = await this.request('/api/account/reset', {
          method: 'POST',
          body: {
            email, recoveryProof: proof, deviceName,
            salt: newSalt, wrappedKey, authProof: await authProof(newMaster),
            records,
          },
        });
        await this.adoptSession(done, email, newMaster);
        let queuedReencrypted = 0;
        const queueReceipts = [];
        for (const { engine, pending } of prepared) {
          const receipt = await engine.applyPendingReset(pending, { oldMaster, deviceId: this.deviceId });
          queuedReencrypted += receipt.queuedCount;
          queueReceipts.push(receipt);
        }
        return {
          deviceId: this.deviceId, recordsReencrypted: done.recordsReencrypted,
          queuedReencrypted, queueReceipts,
        };
      } catch (error) {
        lastError = error;
        if (!error || error.status !== 409) throw error;
        // Records changed mid-reset; server changed nothing. Retry
        // from a fresh download (session from the first call is
        // still valid because the commit never happened).
      }
    }
    throw lastError || new Error('Password reset could not be completed; nothing was changed.');
    } finally {
      // Deliberately NOT discarding prepared pendingReset copies on
      // failure: a lost response can mean the commit landed. The
      // next unlock decides by keyId — new key applies the copy,
      // old key discards it with the live queue intact.
      this.resetting = false;
    }
  }
}

// --- WebAuthn helpers (fail closed when the platform cannot do it) --------

export function passkeyAvailable() {
  return typeof globalThis.PublicKeyCredential !== 'undefined'
    && !!(globalThis.navigator && globalThis.navigator.credentials);
}
function base64UrlToBytes(text) {
  const padded = String(text).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(text).length % 4) % 4);
  return base64ToBytes(padded);
}
function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function credentialToJson(credential) {
  const response = credential.response;
  const json = {
    id: credential.id,
    rawId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    type: credential.type,
    response: { clientDataJSON: bytesToBase64Url(new Uint8Array(response.clientDataJSON)) },
  };
  if (response.attestationObject) json.response.attestationObject = bytesToBase64Url(new Uint8Array(response.attestationObject));
  if (response.authenticatorData) json.response.authenticatorData = bytesToBase64Url(new Uint8Array(response.authenticatorData));
  if (response.signature) json.response.signature = bytesToBase64Url(new Uint8Array(response.signature));
  if (response.userHandle) json.response.userHandle = bytesToBase64Url(new Uint8Array(response.userHandle));
  return json;
}
async function createPasskeyCredential(options) {
  if (!passkeyAvailable()) throw new Error('Passkeys are not available on this device or browser.');
  const publicKey = { ...options };
  publicKey.challenge = base64UrlToBytes(options.challenge);
  if (options.user && options.user.id) publicKey.user = { ...options.user, id: base64UrlToBytes(options.user.id) };
  if (Array.isArray(options.excludeCredentials)) {
    publicKey.excludeCredentials = options.excludeCredentials.map(c => ({ ...c, id: base64UrlToBytes(c.id) }));
  }
  const credential = await globalThis.navigator.credentials.create({ publicKey });
  if (!credential) throw new Error('Passkey creation was cancelled.');
  return credentialToJson(credential);
}
async function getPasskeyCredential(options) {
  if (!passkeyAvailable()) throw new Error('Passkeys are not available on this device or browser.');
  const publicKey = { ...options };
  publicKey.challenge = base64UrlToBytes(options.challenge);
  if (Array.isArray(options.allowCredentials)) {
    publicKey.allowCredentials = options.allowCredentials.map(c => ({ ...c, id: base64UrlToBytes(c.id) }));
  }
  // Ask for PRF output if the authenticator offers it; this round stores no
  // PRF wrap, so the result is reported honestly and never treated as a key.
  publicKey.extensions = { ...(options.extensions || {}), prf: {} };
  const credential = await globalThis.navigator.credentials.get({ publicKey });
  if (!credential) throw new Error('Passkey sign-in was cancelled.');
  return credentialToJson(credential);
}

// --- sync engine: offline queue, receipts, tombstones ---------------------

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}
export function defaultStorage() {
  try {
    const storage = globalThis.localStorage;
    const probe = '__account_sync_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch { return memoryStorage(); }
}

export class SyncEngine {
  constructor({ client, namespace, storage, now } = {}) {
    if (!NAMESPACES.includes(namespace)) throw new Error('Unknown sync namespace: ' + namespace);
    this.client = client;
    this.namespace = namespace;
    this.storage = storage || defaultStorage();
    this.now = now || (() => Date.now());
    this.prefix = 'account-sync:' + namespace + ':';
    this.records = this.read('records', []);
    this.queue = this.read('queue', []); // record ids waiting to upload
    this.receipts = this.read('receipts', []);
    this.lastSyncAt = this.read('lastSyncAt', null);
    this.pendingReset = this.read('pendingReset', null); // re-encrypted queue copy awaiting a reset commit
  }
  read(name, fallback) {
    try {
      const raw = this.storage.getItem(this.prefix + name);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  write(name, value) {
    try { this.storage.setItem(this.prefix + name, JSON.stringify(value)); } catch { /* quota: sync still works in memory */ }
  }
  persist() {
    this.write('records', this.records);
    this.write('queue', this.queue);
    this.write('receipts', this.receipts.slice(-50));
    this.write('lastSyncAt', this.lastSyncAt);
    if (this.pendingReset) this.write('pendingReset', this.pendingReset);
    else { try { this.storage.removeItem(this.prefix + 'pendingReset'); } catch { /* ignore */ } }
  }
  addReceipt(receipt) {
    this.receipts = this.receipts.concat([receipt]).slice(-50);
    return receipt;
  }
  async currentKeyId() {
    if (!this.client.masterKey) return null;
    if (!this.client.keyId) this.client.keyId = await keyIdFor(this.client.masterKey);
    return this.client.keyId;
  }
  requireNotResetting() {
    if (this.client.resetting) {
      throw new Error('A password reset is running; sync changes wait until it finishes so nothing is encrypted under the wrong key.');
    }
  }

  /**
   * Prepare (do not apply) a copy of every local record re-encrypted
   * under newMaster, persisted as pendingReset. Live records and the
   * queue are untouched, so a crash or failed commit before the
   * server swaps credentials leaves the queue intact under the old
   * key. Records already unreadable under oldMaster are carried
   * unchanged and named in unreadableIds — never dropped silently;
   * flush() will refuse them by epoch.
   */
  async preparePendingReset(oldMaster, newMaster) {
    const newKeyId = await keyIdFor(newMaster);
    const records = [];
    const unreadableIds = [];
    const source = {};
    for (const record of this.records) {
      source[record.id] = record.ciphertext;
      try {
        const plaintext = await decryptRecordRaw(oldMaster, this.namespace, record);
        const sealed = await encryptRecordRaw(newMaster, this.namespace, record.id, plaintext);
        records.push({ ...record, ...sealed, keyId: newKeyId });
      } catch {
        unreadableIds.push(record.id);
        records.push({ ...record });
      }
    }
    if (this.pendingReset && this.pendingReset.keyId !== newKeyId) {
      // Overwriting a copy from an aborted/other reset: live queue
      // is intact, but the discard is receipted, never silent.
      this.addReceipt({
        kind: 'reset-queue-aborted', id: '(offline queue)', at: this.now(),
        queuedCount: (this.pendingReset.queue || []).length,
        queuedIds: [...(this.pendingReset.queue || [])],
      });
    }
    const pending = {
      keyId: newKeyId, records, queue: [...this.queue], source,
      unreadableIds, preparedAt: this.now(),
    };
    this.pendingReset = pending;
    this.write('pendingReset', pending);
    // Quota failures are swallowed by write(); verify the copy really
    // persisted, because crash recovery depends on it. The in-memory
    // copy still applies on commit success either way.
    const readback = this.read('pendingReset', null);
    pending.persisted = !!(readback && readback.keyId === newKeyId
      && Array.isArray(readback.records) && readback.records.length === records.length);
    return pending;
  }

  /**
   * Apply a prepared pendingReset after the reset commit succeeded
   * (or on unlock, when its keyId matches the current master key —
   * the crash-after-commit recovery). Queued edits stay queued, get
   * a version-vector bump under the current device so they win over
   * the reset-carried server copy instead of losing to it, and are
   * named in the returned receipt. Local records changed since the
   * snapshot are re-encrypted too when oldMaster is still in memory,
   * otherwise kept as-is for flush() to refuse by epoch.
   */
  async applyPendingReset(pending, { oldMaster, deviceId } = {}) {
    if (!pending || !Array.isArray(pending.records)) return null;
    const currentKeyId = await this.currentKeyId();
    if (currentKeyId !== pending.keyId) {
      throw new Error('Refusing to apply a prepared reset queue copy under a different key epoch.');
    }
    // Verify the copy decrypts under the new key before swapping it
    // in; a corrupt copy must not replace the live records.
    for (const record of pending.records) {
      if ((pending.unreadableIds || []).includes(record.id)) continue;
      await decryptRecordRaw(this.client.masterKey, this.namespace, record);
    }
    const queue = [...new Set([...(pending.queue || []), ...this.queue])];
    const byId = new Map(pending.records.map(r => [r.id, { ...r }]));
    const unreadableIds = [...(pending.unreadableIds || [])];
    for (const record of this.records) {
      const sourceCiphertext = pending.source && pending.source[record.id];
      if (sourceCiphertext === record.ciphertext) continue; // unchanged since snapshot
      // Changed or new since the snapshot: preserve it, never overwrite.
      let kept = { ...record };
      if (oldMaster) {
        try {
          const plaintext = await decryptRecordRaw(oldMaster, this.namespace, record);
          const sealed = await encryptRecordRaw(this.client.masterKey, this.namespace, record.id, plaintext);
          kept = { ...record, ...sealed, keyId: currentKeyId };
        } catch { if (!unreadableIds.includes(record.id)) unreadableIds.push(record.id); }
      } else if (record.keyId !== currentKeyId && !unreadableIds.includes(record.id)) {
        unreadableIds.push(record.id);
      }
      byId.set(record.id, kept);
    }
    const writer = deviceId || this.client.deviceId || 'this-device';
    for (const id of queue) {
      const record = byId.get(id);
      if (!record || unreadableIds.includes(id)) continue;
      const vv = { ...record.vv };
      const serverVv = (pending.serverVv && pending.serverVv[id]) || {};
      for (const [device, counter] of Object.entries(serverVv)) {
        vv[device] = Math.max(vv[device] || 0, counter);
      }
      record.vv = { ...vv, [writer]: (vv[writer] || 0) + 1 };
      record.updatedAt = this.now();
      record.deviceId = writer;
    }
    this.records = [...byId.values()];
    this.queue = queue;
    this.pendingReset = null;
    const receipt = this.addReceipt({
      kind: 'reset-queue', id: '(offline queue)', at: this.now(),
      queuedCount: queue.length, queuedIds: [...queue],
      reencryptedCount: pending.records.length - (pending.unreadableIds || []).length,
      unreadableIds,
    });
    this.persist();
    return receipt;
  }

  /**
   * Resolve a leftover pendingReset on unlock/use. Matching keyId:
   * the reset commit landed, apply the re-encrypted queue. Different
   * keyId: that reset never committed (or another account signed
   * in), discard the copy — the live queue is intact either way and
   * the discard is receipted, not silent.
   */
  async recoverPendingReset({ provenCurrent = false } = {}) {
    if (!this.pendingReset || !this.client.masterKey || this.client.resetting) return null;
    const pending = this.pendingReset;
    const currentKeyId = await this.currentKeyId();
    if (pending.keyId !== currentKeyId) {
      // A mismatched key in memory does NOT prove the reset aborted:
      // a lost commit response leaves the old key in memory while the
      // server already swapped. Only a fresh login/register/unlock
      // against the server's current salt proves this key is current.
      if (!provenCurrent) return null;
      this.pendingReset = null;
      const receipt = this.addReceipt({
        kind: 'reset-queue-aborted', id: '(offline queue)', at: this.now(),
        queuedCount: (pending.queue || []).length, queuedIds: [...(pending.queue || [])],
      });
      this.persist();
      return receipt;
    }
    try {
      return await this.applyPendingReset(pending, {});
    } catch {
      // Corrupt/unreadable copy: name it, drop only the copy, keep
      // live records and queue (flush refuses old-epoch records).
      this.pendingReset = null;
      const receipt = this.addReceipt({
        kind: 'reset-queue-unreadable', id: '(offline queue)', at: this.now(),
        queuedCount: (pending.queue || []).length, queuedIds: [...(pending.queue || [])],
      });
      this.persist();
      return receipt;
    }
  }

  /**
   * Split records into those encrypted under the current key epoch
   * and those that are not. Epoch tag first; untagged legacy records
   * must prove it by decrypting under the current key, so a queued
   * pre-reset edit with no tag is still refused after a reset.
   */
  async partitionByEpoch(records) {
    const currentKeyId = await this.currentKeyId();
    const good = [];
    const refused = [];
    for (const record of records) {
      if (record.keyId && record.keyId !== currentKeyId) { refused.push(record); continue; }
      try {
        await decryptRecordRaw(this.client.masterKey, this.namespace, record);
        good.push(record.keyId ? record : { ...record, keyId: currentKeyId });
      } catch { refused.push(record); }
    }
    return { good, refused };
  }
  epochRefusalReceipt(refused, where) {
    return this.addReceipt({
      kind: 'epoch-refusal', id: '(offline queue)', at: this.now(), where,
      queuedCount: this.queue.length, refusedIds: refused.map(r => r.id),
    });
  }
  requireUnlocked() {
    if (!this.client.token || !this.client.deviceId) throw new Error('Sign in to your account first.');
    if (!this.client.masterKey) throw new Error('Enter your account password to unlock decryption on this device.');
  }

  /** Encrypt and queue one record. Works offline; flush() uploads later. */
  async put(id, value) {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    const existing = this.records.find(r => r.id === id);
    if (existing && !existing.tombstone) {
      // Unchanged value: do not bump the version vector, or every routine
      // sync would manufacture concurrent-edit conflicts on other devices.
      try {
        const current = await decryptRecord(this.client.masterKey, this.namespace, existing);
        if (JSON.stringify(current) === JSON.stringify(value === undefined ? null : value)) return existing;
      } catch { /* unreadable existing record: fall through and rewrite it */ }
    }
    const sealed = await encryptRecord(this.client.masterKey, this.namespace, id, value);
    const record = {
      id, ...sealed, tombstone: false, keyId: await this.currentKeyId(),
      vv: { ...(existing && existing.vv), [this.client.deviceId]: ((existing && existing.vv[this.client.deviceId]) || 0) + 1 },
      updatedAt: this.now(), deviceId: this.client.deviceId,
    };
    this.records = this.records.filter(r => r.id !== id).concat(record);
    if (!this.queue.includes(id)) this.queue.push(id);
    this.persist();
    return record;
  }

  /** Queue a tombstone so the deletion propagates to every device. */
  async remove(id) {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    const existing = this.records.find(r => r.id === id);
    if (existing && existing.tombstone) return existing;
    const sealed = await encryptRecord(this.client.masterKey, this.namespace, id, null);
    const record = {
      id, ...sealed, tombstone: true, keyId: await this.currentKeyId(),
      vv: { ...(existing && existing.vv), [this.client.deviceId]: ((existing && existing.vv[this.client.deviceId]) || 0) + 1 },
      updatedAt: this.now(), deviceId: this.client.deviceId,
    };
    this.records = this.records.filter(r => r.id !== id).concat(record);
    if (!this.queue.includes(id)) this.queue.push(id);
    this.persist();
    return record;
  }

  /**
   * Upload queued records; on network failure the queue is kept
   * intact. Records encrypted under an older key epoch (a queued
   * pre-reset edit that no reset re-encrypted — reset done in
   * another app, or a legacy untagged record) are REFUSED by name
   * and stay queued: uploading one would strand it on the server
   * under a key no device holds any more. Current-epoch records in
   * the same queue still flush.
   */
  async flush() {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    if (!this.queue.length) return { uploaded: 0, receipts: [], refused: [] };
    const queued = this.records.filter(r => this.queue.includes(r.id));
    const receipts = [];
    const missingIds = this.queue.filter(id => !queued.some(r => r.id === id));
    if (missingIds.length) {
      // Queue ids with no record hold no data to preserve; prune
      // them by name in a receipt instead of wedging flush forever.
      receipts.push(this.addReceipt({
        kind: 'epoch-refusal', id: '(offline queue)', at: this.now(), where: 'flush-missing',
        queuedCount: this.queue.length, refusedIds: missingIds,
      }));
      this.queue = this.queue.filter(id => !missingIds.includes(id));
      if (!this.queue.length) { this.persist(); return { uploaded: 0, receipts, refused: missingIds }; }
    }
    const { good, refused } = await this.partitionByEpoch(queued);
    if (refused.length) receipts.push(this.epochRefusalReceipt(refused, 'flush'));
    if (!good.length) {
      this.persist();
      const error = new Error('Refused to upload ' + refused.length + ' queued change(s) encrypted under the previous password key ('
        + refused.map(r => r.id).join(', ') + '). They stay queued on this device and were not sent, '
        + 'so no record is stranded on the server. Re-enter the change to sync it under the new password.');
      error.code = 'epoch-mismatch';
      error.refused = refused.map(r => r.id);
      throw error;
    }
    const data = await this.client.request('/api/sync/' + this.namespace, {
      method: 'PUT', auth: true, body: { records: good.map(wireRecord) },
    });
    const incoming = await this.partitionByEpoch(Array.isArray(data.records) ? data.records : []);
    if (incoming.refused.length) receipts.push(this.epochRefusalReceipt(incoming.refused, 'flush-response'));
    const merged = mergeRecordSets(this.records, incoming.good, this.now());
    this.records = merged.merged;
    receipts.push(...(Array.isArray(data.receipts) ? data.receipts : []), ...merged.receipts);
    this.receipts = this.receipts.concat(receipts).slice(-50);
    const uploadedIds = new Set(good.map(r => r.id));
    this.queue = this.queue.filter(id => !uploadedIds.has(id));
    this.lastSyncAt = this.now();
    this.persist();
    return { uploaded: good.length, receipts, refused: refused.map(r => r.id) };
  }

  /**
   * Download and merge the server copy. Records that do not decrypt
   * under the current key epoch (reset happened elsewhere) are
   * refused by name instead of overwriting local records with
   * ciphertext this device cannot read.
   */
  async pull() {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    const data = await this.client.request('/api/sync/' + this.namespace, { auth: true });
    const incoming = await this.partitionByEpoch(Array.isArray(data.records) ? data.records : []);
    const receipts = [];
    if (incoming.refused.length) receipts.push(this.epochRefusalReceipt(incoming.refused, 'pull'));
    const merged = mergeRecordSets(this.records, incoming.good, this.now());
    this.records = merged.merged;
    receipts.push(...merged.receipts);
    this.receipts = this.receipts.concat(receipts).slice(-50);
    this.lastSyncAt = this.now();
    this.persist();
    return { receipts, refused: incoming.refused.map(r => r.id) };
  }

  async sync() {
    const flushed = await this.flush();
    const pulled = await this.pull();
    return {
      uploaded: flushed.uploaded,
      receipts: [...flushed.receipts, ...pulled.receipts],
      refused: [...(flushed.refused || []), ...(pulled.refused || [])],
    };
  }

  /** Decrypted live records as { id: value }; tombstones are omitted. */
  async decrypted() {
    this.requireUnlocked();
    if (!this.client.resetting) await this.recoverPendingReset();
    const out = {};
    for (const record of this.records) {
      if (record.tombstone) continue;
      try {
        out[record.id] = await decryptRecord(this.client.masterKey, this.namespace, record);
      } catch {
        throw new Error('Record "' + record.id + '" cannot be decrypted under the current password key'
          + (this.queue.includes(record.id) ? '; it stays queued on this device and was not uploaded.' : '.'));
      }
    }
    return out;
  }

  clearLocal() {
    this.records = [];
    this.queue = [];
    this.receipts = [];
    this.lastSyncAt = null;
    this.pendingReset = null;
    for (const name of ['records', 'queue', 'receipts', 'lastSyncAt', 'pendingReset']) {
      try { this.storage.removeItem(this.prefix + name); } catch { /* ignore */ }
    }
  }
}

// Local verifier: lets a returning device check the password unlocks the
// master key without a server round-trip or a new device session.
export async function makeVerifier(masterKeyBytes) {
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode('account/verifier') }, key, encoder.encode(VERIFIER_PLAINTEXT));
  return JSON.stringify({ iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) });
}
export async function checkVerifier(masterKeyBytes, verifier) {
  try {
    const blob = JSON.parse(verifier);
    const key = await importAesKey(masterKeyBytes);
    const plaintext = await subtle().decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(blob.iv), additionalData: encoder.encode('account/verifier') },
      key, base64ToBytes(blob.ciphertext));
    return decoder.decode(plaintext) === VERIFIER_PLAINTEXT;
  } catch { return false; }
}


// Account sync panel: sign-in/out, devices, sync status, receipts,
// export/delete. Parameterized per app; the host app supplies collect()
// (local data -> { recordId: value }) and apply(records) (decrypted winners
// -> local data). Text is set with textContent only.

export function accountSyncPanel(options) {
  const {
    namespace, appLabel, scopeNote, extraNote,
    collect, apply, notify, storage, fetchFn,
  } = options;
  const store = storage || defaultStorage();
  const sessionKey = 'account-sync:session';
  const verifierKey = 'account-sync:verifier';
  let client = null;
  let engine = null;

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (name === 'text') node.textContent = value;
      else if (name === 'class') node.className = value;
      else node.setAttribute(name, value);
    }
    for (const child of children) if (child) node.append(child);
    return node;
  };
  const say = message => { status.textContent = message; if (notify) notify(message); };

  const root = el('section', { class: 'account-sync-panel', 'aria-label': 'Account sync' });
  const heading = el('h2', { text: 'Account sync — same account, many devices' });
  const intro = el('p', {
    text: 'Optional and off until you sign in. ' + scopeNote
      + ' Everything is encrypted on this device before it leaves; the server stores ciphertext only and cannot read it.'
      + ' If you lose both your password and your recovery key, the synced data cannot be recovered — by design.',
  });
  const status = el('p', { role: 'status', class: 'account-sync-status', text: 'Not signed in.' });

  const serverInput = el('input', { type: 'url', placeholder: 'https://sync.example.com', 'aria-label': 'Sync server address', autocomplete: 'url' });
  const emailInput = el('input', { type: 'email', placeholder: 'you@example.com', 'aria-label': 'Account email', autocomplete: 'email' });
  const passwordInput = el('input', { type: 'password', placeholder: 'Account password', 'aria-label': 'Account password', autocomplete: 'current-password' });
  const deviceInput = el('input', { type: 'text', placeholder: 'This device name', 'aria-label': 'This device name' });
  deviceInput.value = (globalThis.navigator && /Android/i.test(navigator.userAgent)) ? 'Android phone' : 'This device';

  const recoveryBox = el('div', { class: 'account-sync-recovery', hidden: '' });
  const deviceList = el('ul', { class: 'account-sync-devices' });
  const receiptList = el('ul', { class: 'account-sync-receipts' });
  const signedInBox = el('div', { hidden: '' });
  const signedOutBox = el('div', {});

  function saveSession() {
    if (!client || !client.token) { store.removeItem(sessionKey); return; }
    store.setItem(sessionKey, JSON.stringify({
      server: client.server, email: client.email, token: client.token, deviceId: client.deviceId,
    }));
  }
  async function saveVerifier() {
    if (client && client.masterKey) store.setItem(verifierKey, await makeVerifier(client.masterKey));
  }
  function restoreSession() {
    try {
      const saved = JSON.parse(store.getItem(sessionKey) || 'null');
      if (!saved || !saved.token) return false;
      client = new AccountClient({ server: saved.server, fetchFn });
      client.token = saved.token;
      client.deviceId = saved.deviceId;
      client.email = saved.email;
      engine = new SyncEngine({ client, namespace, storage: store });
      serverInput.value = saved.server;
      emailInput.value = saved.email || '';
      return true;
    } catch { return false; }
  }

  function render() {
    const signedIn = !!(client && client.token);
    signedOutBox.hidden = signedIn;
    signedInBox.hidden = !signedIn;
    if (!signedIn) {
      status.textContent = 'Not signed in. Your data stays only on this device.';
      return;
    }
    const queued = engine ? engine.queue.length : 0;
    const last = engine && engine.lastSyncAt ? new Date(engine.lastSyncAt).toLocaleString() : 'never on this device';
    status.textContent = 'Signed in as ' + client.email + ' (' + appLabel + '). '
      + (client.masterKey ? 'Decryption unlocked. ' : 'Decryption locked — enter your password below to unlock sync. ')
      + 'Queued changes: ' + queued + '. Last sync: ' + last + '.';
    receiptList.replaceChildren(...(engine ? engine.receipts.slice(-10).reverse() : []).map(receipt => {
      if (receipt.kind === 'reset-queue') {
        return el('li', { text: 'Reset receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + receipt.queuedCount + ' queued change(s) were re-encrypted under the new password and stay queued to upload'
          + (receipt.unreadableIds && receipt.unreadableIds.length
            ? '; ' + receipt.unreadableIds.length + ' already-unreadable record(s) kept unchanged (' + receipt.unreadableIds.join(', ') + ')'
            : '') + '. No queued edit was dropped.' });
      }
      if (receipt.kind === 'epoch-refusal') {
        return el('li', { text: 'Refusal receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + (receipt.refusedIds || []).length + ' record(s) encrypted under the previous password key were not '
          + (receipt.where === 'flush' ? 'uploaded' : 'merged') + ' (' + (receipt.refusedIds || []).join(', ')
          + '), so nothing is stranded on the server. They stay on this device; re-enter the change to sync it.' });
      }
      if (receipt.kind) {
        return el('li', { text: 'Queue receipt ' + new Date(receipt.at).toLocaleString() + ': a prepared reset copy of '
          + receipt.queuedCount + ' queued change(s) was ' + (receipt.kind === 'reset-queue-aborted' ? 'discarded because that reset never completed' : 'unreadable and discarded')
          + '; the live queue is intact.' });
      }
      return el('li', {
        text: 'Merge receipt ' + new Date(receipt.at).toLocaleString() + ': record "' + receipt.id + '" — kept '
          + receipt.winnerDevice + ' ' + JSON.stringify(receipt.winnerVv)
          + (receipt.winnerTombstone ? ' (deletion)' : '')
          + ', superseded ' + receipt.loserDevice + ' ' + JSON.stringify(receipt.loserVv)
          + (receipt.loserTombstone ? ' (deletion)' : '') + ' (' + receipt.reason + '). Nothing was dropped silently.',
      });
    }));
    if (engine && !engine.receipts.length) {
      receiptList.replaceChildren(el('li', { text: 'No merge conflicts yet.' }));
    }
  }

  async function refreshDevices() {
    if (!client || !client.token) return;
    try {
      const devices = await client.devices();
      deviceList.replaceChildren(...devices.map(device => {
        const label = (device.name || device.deviceName || 'Device') + ' · ' + device.id
          + (device.id === client.deviceId ? ' (this device)' : '')
          + (device.lastSeenAt ? ' · last seen ' + new Date(device.lastSeenAt).toLocaleString() : '');
        const revoke = el('button', { type: 'button', text: 'Revoke' });
        revoke.addEventListener('click', () => void guard(async () => {
          await client.revokeDevice(device.id);
          say('Device revoked. Its session token is rejected from now on.');
          await refreshDevices();
        }));
        return el('li', {}, el('span', { text: label + ' ' }), revoke);
      }));
      if (!devices.length) deviceList.replaceChildren(el('li', { text: 'No devices returned by the server.' }));
    } catch (error) {
      deviceList.replaceChildren(el('li', { text: 'Device list unavailable: ' + error.message }));
    }
  }

  async function guard(fn) {
    try { await fn(); } catch (error) { say(error.message || String(error)); }
    render();
  }

  function newClient() {
    client = new AccountClient({ server: serverInput.value, fetchFn });
    engine = new SyncEngine({ client, namespace, storage: store });
    return client;
  }

  const createButton = el('button', { type: 'button', text: 'Create account' });
  createButton.addEventListener('click', () => void guard(async () => {
    newClient();
    const result = await client.register(emailInput.value.trim(), passwordInput.value, deviceInput.value.trim() || 'This device');
    passwordInput.value = '';
    if (engine) await engine.recoverPendingReset({ provenCurrent: true });
    saveSession();
    await saveVerifier();
    recoveryBox.hidden = false;
    recoveryBox.replaceChildren(
      el('p', { text: 'Save this recovery key now — it is shown once. It is the only way back in if you forget your password.' }),
      el('p', { class: 'account-sync-recovery-key', text: result.recoveryKey }));
    say('Account created and signed in on this device. Save the recovery key above.');
    await refreshDevices();
  }));

  const signInButton = el('button', { type: 'button', text: 'Sign in' });
  signInButton.addEventListener('click', () => void guard(async () => {
    newClient();
    await client.login(emailInput.value.trim(), passwordInput.value, deviceInput.value.trim() || 'This device');
    passwordInput.value = '';
    if (engine) await engine.recoverPendingReset({ provenCurrent: true });
    saveSession();
    await saveVerifier();
    say('Signed in. Use "Sync now" to exchange encrypted changes with your other devices.');
    await refreshDevices();
  }));

  const passkeyNote = el('p', {
    text: passkeyAvailable()
      ? 'Passkey sign-in is available on this device. A passkey signs you in, but decrypting your data still needs your password or recovery key — the passkey alone cannot decrypt this round.'
      : 'Passkey sign-in is not available on this device or browser. Password sign-in still works; a passkey would only sign you in, decryption would still need your password or recovery key.',
  });
  const passkeyButton = el('button', { type: 'button', text: 'Sign in with passkey' });
  passkeyButton.disabled = !passkeyAvailable();
  passkeyButton.addEventListener('click', () => void guard(async () => {
    newClient();
    await client.passkeyLogin(emailInput.value.trim(), deviceInput.value.trim() || 'This device');
    saveSession();
    say('Signed in with passkey. Enter your password below to unlock decryption.');
    await refreshDevices();
  }));

  const resetRecoveryInput = el('input', { type: 'text', placeholder: 'Recovery key (XXXX-XXXX-…)', 'aria-label': 'Recovery key', autocomplete: 'off' });
  const resetPasswordInput = el('input', { type: 'password', placeholder: 'New password', 'aria-label': 'New password', autocomplete: 'new-password' });
  const resetButton = el('button', { type: 'button', text: 'Reset password with recovery key' });
  resetButton.addEventListener('click', () => void guard(async () => {
    newClient();
    say('Resetting: re-encrypting every namespace under the new password…');
    const resetResult = await client.resetPassword(emailInput.value.trim(), resetRecoveryInput.value, resetPasswordInput.value,
      deviceInput.value.trim() || 'This device',
      ns => { status.textContent = 'Re-encrypting "' + ns + '" under the new password…'; },
      engine ? [engine] : []);
    resetRecoveryInput.value = '';
    resetPasswordInput.value = '';
    saveSession();
    await saveVerifier();
    say('Password reset complete. ' + (resetResult.queuedReencrypted || 0)
      + ' queued change(s) on this device were re-encrypted under the new password and stay queued to upload. '
      + 'Sign in again on your other devices with the new password.');
    await refreshDevices();
  }));

  signedOutBox.append(
    el('label', { text: 'Sync server ' }, serverInput),
    el('label', { text: 'Email ' }, emailInput),
    el('label', { text: 'Password ' }, passwordInput),
    el('label', { text: 'Device name ' }, deviceInput),
    el('div', { class: 'account-sync-row' }, createButton, signInButton, passkeyButton),
    passkeyNote,
    el('details', {},
      el('summary', { text: 'Forgot your password?' }),
      el('p', { text: 'Use the recovery key you saved when the account was created. Reset re-encrypts all synced data under the new password in one step; if anything fails, nothing changes.' }),
      el('label', { text: 'Recovery key ' }, resetRecoveryInput),
      el('label', { text: 'New password ' }, resetPasswordInput),
      resetButton),
    recoveryBox);

  const unlockInput = el('input', { type: 'password', placeholder: 'Password to unlock decryption', 'aria-label': 'Password to unlock decryption', autocomplete: 'current-password' });
  const unlockButton = el('button', { type: 'button', text: 'Unlock decryption' });
  unlockButton.addEventListener('click', () => void guard(async () => {
    if (!client) throw new Error('Sign in first.');
    const salt = await client.fetchSalt(client.email);
    const masterKey = await deriveMasterKey(unlockInput.value, salt);
    const verifier = store.getItem(verifierKey);
    if (verifier && !(await checkVerifier(masterKey, verifier))) {
      // Stale verifier after a reset that committed before this
      // device applied its prepared queue copy: a pendingReset whose
      // keyId matches the derived key proves this is the new password.
      const pendingMatches = engine && engine.pendingReset
        && engine.pendingReset.keyId === await keyIdFor(masterKey);
      if (!pendingMatches) {
        throw new Error('That password does not unlock this account on this device.');
      }
    }
    await client.setMasterKey(masterKey);
    unlockInput.value = '';
    if (engine) await engine.recoverPendingReset({ provenCurrent: true });
    await saveVerifier();
    if (!verifier) await saveVerifier();
    say('Decryption unlocked on this device.');
  }));

  const syncButton = el('button', { type: 'button', text: 'Sync now' });
  syncButton.addEventListener('click', () => void guard(async () => {
    if (!engine) throw new Error('Sign in first.');
    const local = collect ? await collect(engine) : {};
    const recordsToPut = (local && local.records) || local || {};
    const skipped = [];
    for (const [id, value] of Object.entries(recordsToPut)) {
      try { await engine.put(id, value); } catch (error) { skipped.push(error.message); }
    }
    for (const id of (local && local.remove) || []) {
      await engine.remove(id);
    }
    const result = await engine.sync();
    const decrypted = await engine.decrypted();
    const applied = apply ? await apply(decrypted) : null;
    say('Sync complete: uploaded ' + result.uploaded + ' queued change(s), '
      + result.receipts.length + ' receipt(s) this round.'
      + (result.refused && result.refused.length
        ? ' Refused ' + result.refused.length + ' record(s) encrypted under the previous password key ('
          + result.refused.join(', ') + '); they stay on this device, nothing was stranded on the server.'
        : '')
      + (applied ? ' ' + applied : '')
      + (skipped.length ? ' Skipped: ' + skipped.join(' ') : ''));
    await refreshDevices();
  }));

  const passkeyAddButton = el('button', { type: 'button', text: 'Add a passkey for this account' });
  passkeyAddButton.disabled = !passkeyAvailable();
  passkeyAddButton.addEventListener('click', () => void guard(async () => {
    await client.passkeyRegister();
    say('Passkey added. It signs you in; decryption still needs your password or recovery key.');
  }));

  const devicesButton = el('button', { type: 'button', text: 'Refresh device list' });
  devicesButton.addEventListener('click', () => void guard(refreshDevices));

  const signOutButton = el('button', { type: 'button', text: 'Sign out on this device' });
  signOutButton.addEventListener('click', () => void guard(async () => {
    if (client) client.signOutLocal();
    saveSession();
    say('Signed out on this device. Queued encrypted changes stay queued for the next sign-in.');
  }));

  const signOutEverywhereButton = el('button', { type: 'button', text: 'Sign out everywhere' });
  signOutEverywhereButton.addEventListener('click', () => void guard(async () => {
    await client.signOutEverywhere();
    client.signOutLocal();
    saveSession();
    say('Signed out everywhere. Every device must sign in again.');
  }));

  const exportButton = el('button', { type: 'button', text: 'Export my account data (encrypted)' });
  exportButton.addEventListener('click', () => void guard(async () => {
    const data = await client.exportAccount();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'account-sync-export.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    say('Export downloaded. It contains ciphertext and metadata — readable only with your password or recovery key.');
  }));

  const deleteInput = el('input', { type: 'password', placeholder: 'Password to confirm deletion', 'aria-label': 'Password to confirm account deletion', autocomplete: 'current-password' });
  const deleteButton = el('button', { type: 'button', text: 'Delete my account and all synced data' });
  deleteButton.addEventListener('click', () => void guard(async () => {
    await client.deleteAccount(deleteInput.value);
    deleteInput.value = '';
    if (engine) engine.clearLocal();
    client.signOutLocal();
    saveSession();
    store.removeItem(verifierKey);
    say('Account deleted on the server. Local data in this app was not touched.');
  }));

  signedInBox.append(
    el('label', { text: 'Unlock ' }, unlockInput, unlockButton),
    el('div', { class: 'account-sync-row' }, syncButton, devicesButton, passkeyAddButton),
    el('h3', { text: 'Devices on this account' }),
    deviceList,
    el('h3', { text: 'Merge receipts' }),
    receiptList,
    el('div', { class: 'account-sync-row' }, signOutButton, signOutEverywhereButton, exportButton),
    el('details', {},
      el('summary', { text: 'Delete account' }),
      el('p', { text: 'This wipes the account and every synced record on the server. It does not delete data stored locally in this app.' }),
      el('label', { text: 'Confirm with password ' }, deleteInput),
      deleteButton));

  root.append(heading, intro, status, signedOutBox, signedInBox);
  if (extraNote) root.append(extraNote(el));

  if (restoreSession()) {
    render();
    void refreshDevices();
  } else {
    render();
  }
  return { root, refresh: render };
}
