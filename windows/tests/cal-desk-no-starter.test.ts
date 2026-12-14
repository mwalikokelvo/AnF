import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CalDeskManager } from '../src/workspace/cal-desk.js';

// Legacy plaintext store (used when IndexedDB is unavailable, as in Node).
const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined' || !globalThis.localStorage?.getItem) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => mockStorage.get(k) ?? null,
      setItem: (k: string, v: string) => mockStorage.set(k, String(v)),
      removeItem: (k: string) => mockStorage.delete(k),
      clear: () => mockStorage.clear(),
      key: (i: number) => Array.from(mockStorage.keys())[i] ?? null,
      get length() { return mockStorage.size; },
    },
  });
}

const tick = () => new Promise(r => setTimeout(r, 30));
const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

const seed = (over: Record<string, unknown> = {}) => ({
  id: 'cal-1797000000000',
  title: 'AnF Architecture & Product Review',
  attendeeName: 'Engineering Lead',
  attendeeEmail: 'lead@coucou.internal',
  dateStr: tomorrow(),
  timeStr: '10:00',
  durationMinutes: 30,
  notes: 'Review native Cap and Cal.com integration milestones.',
  createdAt: 1797000000000,
  ...over,
});
const userAppt = {
  id: 'cal-1797000001000-ab12',
  title: 'Dentist',
  attendeeName: 'Kelvin',
  attendeeEmail: 'k@example.com',
  dateStr: '2030-01-02',
  timeStr: '09:00',
  durationMinutes: 30,
  createdAt: 1797000001000,
};

beforeEach(() => {
  mockStorage.clear();
  globalThis.localStorage.clear();
});

test('fresh Cal Desk with empty storage starts with no appointments', async () => {
  const cal = new CalDeskManager();
  await tick();
  assert.deepEqual(cal.getAppointments(), []);
  const ten = cal.getSlotsForDate(tomorrow()).find(s => s.time === '10:00');
  assert.equal(ten?.available, true);
});

test('a booked appointment is kept, without the starter', async () => {
  const cal = new CalDeskManager();
  await tick();
  const res = cal.bookAppointment({
    title: 'Dentist', attendeeName: 'Kelvin', attendeeEmail: 'k@example.com',
    dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(res.success, true);
  assert.deepEqual(cal.getAppointments().map(a => a.title), ['Dentist']);
});

test('a saved starter appointment from an older version is dropped on load, user bookings kept', async () => {
  globalThis.localStorage.setItem('anf-calcom-bookings', JSON.stringify([seed(), userAppt]));
  const cal = new CalDeskManager();
  await tick();
  assert.deepEqual(cal.getAppointments().map(a => a.title), ['Dentist']);
});

test('a saved appointment that only looks like the starter is left alone', async () => {
  // Same title, but booked by the user (id has the random suffix).
  const lookalike = seed({ id: 'cal-1797000002000-zz99' });
  // Seed-shaped id, but the user changed the details.
  const edited = seed({ id: 'cal-1797000003000', attendeeEmail: 'someone@example.com' });
  globalThis.localStorage.setItem('anf-calcom-bookings', JSON.stringify([lookalike, edited]));
  const cal = new CalDeskManager();
  await tick();
  assert.deepEqual(cal.getAppointments().map(a => a.id), [lookalike.id, edited.id]);
});
