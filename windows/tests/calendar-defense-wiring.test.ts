import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defendDay, defenseEventsForDate, leaveByForAppointment, localTimeMs,
  type BookedAppointment,
} from '../src/workspace/cal-desk.js';

// The entry point is the Cal Desk panel (dashboard modal); these are the
// pure helpers that panel calls, over bookings AnF actually stores.
// No calendar sync exists in AnF and none is pretended here.
const DATE = '2027-01-04';
const at = (hh: number, mm = 0) => new Date(2027, 0, 4, hh, mm).getTime();
const appt = (p: Partial<BookedAppointment> & { id: string; timeStr: string }): BookedAppointment => ({
  title: p.id, attendeeName: 'Someone', attendeeEmail: 's@example.com',
  dateStr: DATE, durationMinutes: 60, createdAt: 1, ...p,
});
const opts = { label: 'Study', minutes: 90, windowStartTime: '13:00', windowEndTime: '18:00' };

test('wiring: a day\'s real bookings are fixed events; other days and bad rows stay out', () => {
  const events = defenseEventsForDate([
    appt({ id: 'class', timeStr: '09:00', durationMinutes: 120 }),
    appt({ id: 'other-day', timeStr: '09:00', dateStr: '2027-01-05' }),
    appt({ id: 'broken', timeStr: '25:99' }),
    appt({ id: 'zero', timeStr: '10:00', durationMinutes: 0 }),
  ], DATE);
  assert.deepEqual(events, [{
    id: 'class', title: 'class', start: at(9), end: at(11), kind: 'fixed',
  }]);
  assert.equal(localTimeMs(DATE, '13:30'), at(13, 30));
  assert.equal(localTimeMs('2027-02-30', '10:00'), null);
  assert.equal(localTimeMs(DATE, '9am'), null);
});

test('wiring: proposal fits around bookings and writes nothing back', () => {
  const bookings = [
    appt({ id: 'class', timeStr: '13:00', durationMinutes: 120 }),
    appt({ id: 'vespers', timeStr: '17:30', durationMinutes: 30 }),
  ];
  const before = structuredClone(bookings);
  const { result, conflicts } = defendDay(bookings, DATE, { ...opts, bufferMinutes: 0 });
  assert.deepEqual(conflicts, []);
  assert.equal(result.proposals[0].start, at(15));
  assert.equal(result.proposals[0].end, at(16, 30));
  assert.deepEqual(result.proposals[0].moves, []);
  assert.equal(result.proposals[0].requiresApproval, true);
  assert.deepEqual(bookings, before); // propose-only, end to end

  // A full window is named, not squeezed.
  const full = defendDay(
    [appt({ id: 'retreat', timeStr: '13:00', durationMinutes: 300 })], DATE, opts);
  assert.equal(full.result.proposals.length, 0);
  assert.deepEqual(full.result.undefended[0].blockedBy, ['retreat']);
});

test('wiring: only the booking the user marks flexible may be proposed for moving', () => {
  const bookings = [
    appt({ id: 'errands', timeStr: '13:00', durationMinutes: 60 }),
    appt({ id: 'class', timeStr: '14:30', durationMinutes: 210 }),
  ];
  // Unmarked: errands is fixed, so 90 minutes cannot be defended.
  assert.equal(defendDay(bookings, DATE, opts).result.proposals.length, 0);
  const { result } = defendDay(bookings, DATE, { ...opts, flexibleId: 'errands' });
  assert.equal(result.proposals[0].start, at(13));
  assert.equal(result.proposals[0].moves.length, 1);
  assert.equal(result.proposals[0].moves[0].eventId, 'errands');
  assert.equal(result.proposals[0].moves[0].toStart, at(12)); // nearest, same day
  assert.equal(bookings[0].timeStr, '13:00'); // still only a proposal
});

test('wiring: leave-by uses typed travel only and flags the booking in the way', () => {
  const bookings = [
    appt({ id: 'class', timeStr: '12:30', durationMinutes: 60 }),
    appt({ id: 'parish', timeStr: '14:00', durationMinutes: 120 }),
  ];
  const l = leaveByForAppointment(bookings, DATE, 'parish', 45, 10);
  assert.equal(l?.leaveBy, at(13, 5));
  assert.deepEqual(l?.blockers, ['class']);
  assert.equal(l?.atRisk, true);
  assert.equal(leaveByForAppointment(bookings, DATE, 'gone', 45), null);
  assert.throws(() => leaveByForAppointment(bookings, DATE, 'parish', NaN), /finite/);
  assert.throws(() => defendDay(bookings, DATE, { ...opts, minutes: NaN }), /finite/);
});
