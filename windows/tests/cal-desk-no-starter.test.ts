import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CalDeskManager, matchesExampleAppointment } from '../src/workspace/cal-desk.js';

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
  attendeeName: 'Owner',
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
    title: 'Dentist', attendeeName: 'Owner', attendeeEmail: 'k@example.com',
    dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(res.success, true);
  assert.deepEqual(cal.getAppointments().map(a => a.title), ['Dentist']);
});

test('a saved starter-matching appointment is preserved and labelled, never dropped', async () => {
  globalThis.localStorage.setItem('anf-calcom-bookings', JSON.stringify([seed(), userAppt]));
  const cal = new CalDeskManager();
  await cal.ready();
  assert.deepEqual(cal.getAppointments().map(a => a.title),
    ['AnF Architecture & Product Review', 'Dentist']);
  assert.equal(matchesExampleAppointment(cal.getAppointments()[0] as never), true);
  assert.match(cal.exportIcs(cal.getAppointments()[0]), /Matches an example appointment/);
});

test('date-edited starter-matching appointment survives failed migration and unrelated booking', async () => {
  // Reviewer fixture: moved to 2030-06-12. Date is ignored by the
  // matcher, so provenance is ambiguous and it must be kept.
  const moved = seed({ id: 'cal-1000', dateStr: '2030-06-12' });
  const raw = JSON.stringify([moved, userAppt]);
  globalThis.localStorage.setItem('anf-calcom-bookings', raw);
  const cal = new CalDeskManager();
  assert.equal(await cal.ready(), 'session-only'); // Node: no IndexedDB, migration cannot land
  assert.deepEqual(cal.getAppointments().map(a => a.id), ['cal-1000', userAppt.id]);
  const res = cal.bookAppointment({
    title: 'Unrelated', attendeeName: 'Owner', attendeeEmail: '',
    dateStr: '2030-06-13', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(res.success, true);
  assert.equal(await res.saved, false, 'not saved, and the legacy copy is not deleted');
  assert.equal(globalThis.localStorage.getItem('anf-calcom-bookings'), raw,
    'legacy payload byte-identical after failed migration + unrelated booking');
  const reopened = new CalDeskManager();
  await reopened.ready();
  assert.deepEqual(reopened.getAppointments().map(a => a.id), ['cal-1000', userAppt.id],
    'moved example-matching appointment and user booking both survive reopen');
  // Only the user's explicit cancel removes it.
  assert.equal(reopened.cancelAppointment('cal-1000'), true);
  assert.deepEqual(reopened.getAppointments().map(a => a.id), [userAppt.id]);
});

test('slots respect duration overlap; ics escapes injection and rolls past midnight', async () => {
  const cal = new CalDeskManager();
  await cal.ready();
  const res = cal.bookAppointment({
    title: 'Long\r\nATTENDEE:mailto:evil@example.com', attendeeName: 'Owner;X',
    attendeeEmail: 'owner@example.com', dateStr: '2030-01-02', timeStr: '09:00',
    durationMinutes: 60, notes: 'line1\nBEGIN:VEVENT',
  });
  assert.equal(res.success, true);
  const slots = cal.getSlotsForDate('2030-01-02');
  assert.equal(slots.find(s => s.time === '09:30')?.available, false, '60-min booking blocks 09:30');
  assert.equal(slots.find(s => s.time === '10:00')?.available, true);
  const ics = cal.exportIcs({
    id: 'cal-x', title: 'Late\r\nATTENDEE:mailto:evil@example.com',
    attendeeName: 'Owner;X', attendeeEmail: 'owner@example.com',
    dateStr: '2030-01-02', timeStr: '23:30', durationMinutes: 60, createdAt: 1,
  });
  assert.ok(!ics.includes('\r\nATTENDEE:mailto:evil@example.com'));
  assert.match(ics, /DTEND:20300103T003000/);
  assert.equal(cal.bookAppointment({
    title: ' ', attendeeName: 'Owner', attendeeEmail: '',
    dateStr: '2030-01-03', timeStr: '09:00', durationMinutes: 30,
  }).success, false, 'blank title is not saved as a real booking');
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

test('booking is refused while saved bookings are still loading', async () => {
  const cal = new CalDeskManager();
  const early = cal.bookAppointment({
    title: 'Too early', attendeeName: 'Owner', attendeeEmail: '',
    dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(early.success, false);
  assert.match(early.error ?? '', /still loading/);
  await cal.ready();
  const res = cal.bookAppointment({
    title: 'After load', attendeeName: 'Owner', attendeeEmail: '',
    dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(res.success, true);
});

test('corrupt legacy bookings are unreadable, never overwritten or treated as empty', async () => {
  for (const raw of ['{broken synthetic', JSON.stringify({ nope: true }), JSON.stringify([null])]) {
    mockStorage.clear();
    globalThis.localStorage.setItem('anf-calcom-bookings', raw);
    const cal = new CalDeskManager();
    assert.equal(await cal.ready(), 'unreadable');
    assert.deepEqual(cal.getAppointments(), []);
    const res = cal.bookAppointment({
      title: 'Nope', attendeeName: 'Owner', attendeeEmail: '',
      dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
    });
    assert.equal(res.success, false, 'booking blocked rather than overwriting unread bookings');
    assert.equal(cal.cancelAppointment('cal-anything'), false);
    assert.equal(await cal.whenSaved(), false);
    assert.equal(globalThis.localStorage.getItem('anf-calcom-bookings'), raw, 'stored data byte-identical');
  }
});

test('without encrypted storage the save receipt is false, never a false saved claim', async () => {
  // Node has no IndexedDB: the desk is session-only and must say so.
  const cal = new CalDeskManager();
  assert.equal(await cal.ready(), 'session-only');
  const res = cal.bookAppointment({
    title: 'Session only', attendeeName: 'Owner', attendeeEmail: '',
    dateStr: '2030-01-02', timeStr: '09:00', durationMinutes: 30,
  });
  assert.equal(res.success, true, 'accepted on the desk for this session');
  assert.equal(await cal.whenSaved(), false, 'but not saved');
  assert.match(cal.storageError ?? '', /not saved|session only|could not be saved/);
});
