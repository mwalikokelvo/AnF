import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CalDeskManager } from '../src/workspace/cal-desk.js';

// Serialized synthetic IDB transactions. Requests see the transaction's
// staged values, and a failed transaction never commits any writes.
function storage(initial: Record<string, unknown> = {}) {
  let stored = new Map(Object.entries(initial));
  let active = false;
  let failNext = false;
  let failLegacyCleanup = false;
  let afterCommit: (() => void) | undefined;
  const queue: Array<() => void> = [];
  const startNext = () => {
    if (!active && queue.length) { active = true; queue.shift()!(); }
  };
  const db = {
    transaction(_store: string, mode: string) {
      let staging: Map<string, unknown>;
      let pending = 0, started = false, finished = false;
      const jobs: Array<() => void> = [];
      const tx = {
        oncomplete: undefined as (() => void) | undefined,
        onabort: undefined as (() => void) | undefined,
        onerror: undefined as (() => void) | undefined,
        abort() { finish(false); },
        objectStore() { return {
          get(key: string) { return request(() => structuredClone(staging.get(key))); },
          put(value: unknown, key: string) { return request(() => { staging.set(key, structuredClone(value)); }); },
        }; },
      };
      function finish(ok: boolean) {
        if (finished) return;
        finished = true;
        if (ok && mode === 'readwrite') {
          if (failNext) { failNext = false; ok = false; }
          else {
            stored = staging;
            const hook = afterCommit; afterCommit = undefined; hook?.();
          }
        }
        if (ok) tx.oncomplete?.(); else tx.onabort?.();
        active = false; startNext();
      }
      function request(action: () => unknown) {
        const req = { result: undefined as unknown, onsuccess: undefined as (() => void) | undefined };
        pending++;
        const job = () => setImmediate(() => {
          if (finished) return;
          req.result = action(); req.onsuccess?.();
          if (--pending === 0) finish(true);
        });
        if (started) job(); else jobs.push(job);
        return req;
      }
      queue.push(() => {
        staging = new Map(stored); started = true;
        for (const job of jobs) job();
        if (!pending) setImmediate(() => { if (!pending) finish(true); });
      });
      setImmediate(startNext);
      return tx;
    },
  };
  const oldIDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const oldCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let seq = 0;
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open() { const req = { result: db, onsuccess: undefined as (() => void) | undefined }; setImmediate(() => req.onsuccess?.()); return req; },
  } });
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {
    randomUUID: () => String(++seq).padStart(8, '0'),
    getRandomValues: (v: Uint8Array) => { v.fill(++seq); return v; },
    subtle: {
      generateKey: async () => ({ synthetic: ++seq }),
      encrypt: async (_: unknown, __: unknown, bytes: Uint8Array) => bytes.slice().buffer,
      decrypt: async (_: unknown, __: unknown, bytes: ArrayBuffer) => bytes.slice(0),
    },
  } });
  const legacy = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => legacy.get(k) ?? null,
    removeItem: (k: string) => { if (failLegacyCleanup) throw new Error("synthetic refusal"); legacy.delete(k); },
  } });
  return {
    refuseNext: () => { failNext = true; },
    legacy,
    refuseLegacyCleanup: (value: boolean) => { failLegacyCleanup = value; },
    afterNextCommit: (operation: () => void) => { afterCommit = operation; },
    restore() {
      for (const [key, desc] of [['indexedDB', oldIDB], ['crypto', oldCrypto], ['localStorage', oldStorage]] as const) {
        if (desc) Object.defineProperty(globalThis, key, desc); else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}
const book = (desk: CalDeskManager, title: string, timeStr: string) =>
  desk.bookAppointment({ title, timeStr, attendeeName: 'Synthetic', attendeeEmail: '',
    dateStr: '2030-06-12', durationMinutes: 30 });
const titles = (desk: CalDeskManager) => desk.getAppointments().map(a => a.title).sort();
async function fresh() { const desk = new CalDeskManager(); await desk.ready(); return desk; }

test('stale encrypted desk refuses instead of overwriting a committed appointment', async () => {
  const fake = storage();
  try {
    const seed = await fresh(); assert.equal(await book(seed, 'base', '09:00').saved, true);
    const a = await fresh(), b = await fresh();
    assert.equal(await book(a, 'new-a', '10:00').saved, true);
    assert.equal(await book(b, 'new-b', '11:00').saved, false);
    assert.equal(b.storageState, 'unreadable');
    assert.deepEqual(titles(await fresh()), ['base', 'new-a']);
    const retry = await fresh();
    assert.equal(await book(retry, 'new-b', '11:00').saved, true);
    assert.deepEqual(titles(await fresh()), ['base', 'new-a', 'new-b']);
  } finally { fake.restore(); }
});
test('failed cancellation restores only its own occurrence, later successful cancellation stays removed', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    const a = book(desk, 'cancel-a', '09:00'), b = book(desk, 'cancel-b', '10:00');
    assert.equal(await a.saved, true); assert.equal(await b.saved, true);
    fake.refuseNext();
    const x = desk.cancelAppointmentWithReceipt(a.appointment!.id), y = desk.cancelAppointmentWithReceipt(b.appointment!.id);
    assert.equal(x.accepted, true); assert.equal(y.accepted, true);
    assert.equal(await x.saved, false); assert.equal(await y.saved, true);
    assert.deepEqual(titles(desk), ['cancel-a']);
    assert.deepEqual(titles(await fresh()), ['cancel-a']);
  } finally { fake.restore(); }
});
test('failed add does not leak into a later successful save', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    fake.refuseNext();
    const a = book(desk, 'failed', '09:00'), b = book(desk, 'saved', '10:00');
    assert.equal(await a.saved, false); assert.equal(await b.saved, true);
    assert.deepEqual(titles(desk), ['saved']); assert.deepEqual(titles(await fresh()), ['saved']);
  } finally { fake.restore(); }
});
test('two fresh managers cannot create competing keys or overwrite each other', async () => {
  const fake = storage();
  try {
    const a = await fresh(), b = await fresh();
    const first = book(a, 'a', '09:00'), second = book(b, 'b', '10:00');
    const receipts = await Promise.all([first.saved, second.saved]);
    assert.equal(receipts.filter(Boolean).length, 1);
    assert.deepEqual(titles(await fresh()), [receipts[0] ? 'a' : 'b']);
  } finally { fake.restore(); }
});

test('failed cancellation cannot permit a subsequently conflicting booking', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    const a = book(desk, 'existing', '09:00'); assert.equal(await a.saved, true);
    fake.refuseNext();
    const removal = desk.cancelAppointmentWithReceipt(a.appointment!.id);
    const retry = book(desk, 'overlap', '09:00');
    assert.equal(retry.success, true);
    assert.equal(await removal.saved, false); assert.equal(await retry.saved, false);
    assert.deepEqual(titles(desk), ['existing']); assert.deepEqual(titles(await fresh()), ['existing']);
  } finally { fake.restore(); }
});
test('failed migration preserves legacy; an explicit later migration retains the original date', async () => {
  const fake = storage();
  try {
    const record = { id: 'synthetic-moved', title: 'Synthetic', attendeeName: 'Synthetic', attendeeEmail: '',
      dateStr: '2030-06-12', timeStr: '09:00', durationMinutes: 30, createdAt: 1 };
    const raw = JSON.stringify([record]);
    fake.legacy.set('anf-calcom-bookings', raw);
    fake.refuseNext();
    const failed = await fresh();
    assert.equal(failed.storageState, 'session-only');
    assert.equal(fake.legacy.get('anf-calcom-bookings'), raw);
    const retry = await fresh();
    assert.equal(retry.storageState, 'ready');
    assert.deepEqual(retry.getAppointments(), [record]);
    assert.deepEqual((await fresh()).getAppointments(), [record]);
  } finally { fake.restore(); }
});

test('failed legacy cleanup blocks cancellation until a fresh migration succeeds', async () => {
  const fake = storage();
  try {
    const record = { id: 'synthetic-legacy', title: 'Legacy', attendeeName: 'Synthetic', attendeeEmail: '',
      dateStr: '2030-06-12', timeStr: '09:00', durationMinutes: 30, createdAt: 1 };
    const raw = JSON.stringify([record]);
    fake.legacy.set('anf-calcom-bookings', raw);
    fake.refuseLegacyCleanup(true);
    const desk = await fresh();
    assert.equal(desk.storageState, 'unreadable');
    const blocked = desk.cancelAppointmentWithReceipt(record.id);
    assert.equal(blocked.accepted, false);
    assert.equal(await blocked.saved, false);
    assert.deepEqual(desk.getAppointments(), [record]);
    assert.equal(fake.legacy.get('anf-calcom-bookings'), raw);
    fake.refuseLegacyCleanup(false);
    const recovered = await fresh();
    assert.equal(recovered.storageState, 'ready');
    assert.equal(await book(recovered, 'unrelated', '10:00').saved, true);
    assert.deepEqual(titles(await fresh()), ['Legacy', 'unrelated']);
    const removal = recovered.cancelAppointmentWithReceipt(record.id);
    assert.equal(await removal.saved, true);
    assert.deepEqual(titles(await fresh()), ['unrelated']);
  } finally { fake.restore(); }
});
test('a legacy copy appearing after load is preserved and blocks stale changes', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    const first = book(desk, 'existing', '09:00'); assert.equal(await first.saved, true);
    const raw = JSON.stringify(desk.getAppointments());
    fake.legacy.set('anf-calcom-bookings', raw);
    const removal = desk.cancelAppointmentWithReceipt(first.appointment!.id);
    assert.equal(await removal.saved, false);
    assert.equal(desk.storageState, 'unreadable');
    assert.equal(fake.legacy.get('anf-calcom-bookings'), raw);
    assert.deepEqual(titles(await fresh()), ['existing']);
  } finally { fake.restore(); }
});

test('encrypted add committed before a new legacy copy appears stays visible, but receipt is unconfirmed', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    const legacy = { id: 'synthetic-late', title: 'legacy', attendeeName: 'Synthetic', attendeeEmail: '',
      dateStr: '2030-06-12', timeStr: '10:00', durationMinutes: 30, createdAt: 1 };
    const raw = JSON.stringify([legacy]);
    fake.afterNextCommit(() => fake.legacy.set('anf-calcom-bookings', raw));
    const added = book(desk, 'added', '09:00');
    assert.equal(await added.saved, false);
    assert.equal(desk.storageState, 'unreadable');
    assert.match(desk.storageError ?? '', /encrypted write landed.*not confirmed/i);
    assert.deepEqual(titles(desk), ['added']);
    assert.equal(fake.legacy.get('anf-calcom-bookings'), raw);
    assert.deepEqual(titles(await fresh()), ['added', 'legacy']);
  } finally { fake.restore(); }
});
test('encrypted cancellation committed before legacy reappears does not pretend rollback or final removal', async () => {
  const fake = storage();
  try {
    const desk = await fresh();
    const a = book(desk, 'cancel-a', '09:00'), b = book(desk, 'keep-b', '10:00');
    assert.equal(await a.saved, true); assert.equal(await b.saved, true);
    const raw = JSON.stringify([a.appointment]);
    fake.afterNextCommit(() => fake.legacy.set('anf-calcom-bookings', raw));
    const removal = desk.cancelAppointmentWithReceipt(a.appointment!.id);
    assert.equal(await removal.saved, false);
    assert.equal(desk.storageState, 'unreadable');
    assert.match(desk.storageError ?? '', /encrypted write landed.*not confirmed/i);
    assert.deepEqual(titles(desk), ['keep-b']);
    assert.equal(fake.legacy.get('anf-calcom-bookings'), raw);
    assert.deepEqual(titles(await fresh()), ['cancel-a', 'keep-b']);
  } finally { fake.restore(); }
});
