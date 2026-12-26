/**
 * Local scheduling desk. Not connected to Cal.com or any calendar:
 * bookings are records on this device, conflicts are checked only
 * against those local bookings, no invite is sent, and the .ics is
 * a file the user downloads and shares themselves.
 */
import { h } from '../views/dom';
import {
  proposeDefense, detectConflicts, leaveByTimes,
  type Conflict, type DefenseEvent, type DefenseResult, type LeaveBy,
} from './calendar-defense';

export interface AppointmentSlot {
  time: string; // "09:00", "09:30"
  available: boolean;
}

export interface BookedAppointment {
  id: string;
  title: string;
  attendeeName: string;
  attendeeEmail: string;
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:MM
  durationMinutes: number;
  notes?: string;
  createdAt: number;
}

/**
 * Calendar defense wiring: the bookings AnF actually has are the calendar.
 * There is no Google/Outlook sync in AnF, so none is pretended here — a
 * day's booked appointments are fixed events (one may be marked flexible by
 * the user, and then only ever *proposed* for moving), and every answer is
 * a proposal on screen. Nothing in this section books, moves, or writes.
 */

/** Local wall time on a date, or null. Local construction keeps DST real;
 * a wall time that does not exist that day (spring-forward gap) is refused
 * instead of silently rolled to a different hour. */
export function localTimeMs(dateStr: string, timeStr: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const t = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!d || !t) return null;
  const [y, mo, day, hh, mm] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  const at = new Date(y, mo - 1, day, hh, mm);
  if (at.getFullYear() !== y || at.getMonth() !== mo - 1 || at.getDate() !== day
    || at.getHours() !== hh || at.getMinutes() !== mm) return null;
  return at.getTime();
}

export function defenseEventsForDate(
  appointments: BookedAppointment[], dateStr: string, flexibleId?: string,
): DefenseEvent[] {
  const events: DefenseEvent[] = [];
  for (const a of appointments) {
    if (a.dateStr !== dateStr) continue;
    const start = localTimeMs(a.dateStr, a.timeStr);
    if (start === null || !Number.isFinite(a.durationMinutes) || a.durationMinutes <= 0) continue;
    events.push({
      id: a.id, title: a.title, start, end: start + a.durationMinutes * 60_000,
      kind: a.id === flexibleId ? 'flexible' : 'fixed',
    });
  }
  return events;
}

export interface DefendDayOptions {
  label: string;
  minutes: number;
  windowStartTime: string; // "13:00" local
  windowEndTime: string; // "18:00" local
  bufferMinutes?: number;
  /** One booking the user says may be proposed for moving. */
  flexibleId?: string;
}

export function defendDay(
  appointments: BookedAppointment[], dateStr: string, opts: DefendDayOptions,
): { events: DefenseEvent[]; result: DefenseResult; conflicts: Conflict[] } {
  const windowStart = localTimeMs(dateStr, opts.windowStartTime);
  const windowEnd = localTimeMs(dateStr, opts.windowEndTime);
  const dayStart = localTimeMs(dateStr, '00:00');
  if (windowStart === null || windowEnd === null || dayStart === null) {
    throw new Error('that date or time does not exist on this calendar day');
  }
  const d = new Date(dayStart);
  const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const events = defenseEventsForDate(appointments, dateStr, opts.flexibleId);
  return {
    events,
    conflicts: detectConflicts(events),
    result: proposeDefense({
      events, horizonStart: dayStart, horizonEnd: dayEnd,
      bufferMinutes: opts.bufferMinutes,
      habits: [{
        id: 'defended-block', label: opts.label.trim() || 'Defended time',
        minutes: opts.minutes, windowStart, windowEnd,
      }],
    }),
  };
}

/** Leave-by for one booking, from travel minutes the user typed. Other
 * bookings carry no travel time, so none is guessed for them. */
export function leaveByForAppointment(
  appointments: BookedAppointment[], dateStr: string, eventId: string,
  travelMinutes: number, prepMinutes = 0,
): LeaveBy | null {
  const events = defenseEventsForDate(appointments, dateStr)
    .map((e) => (e.id === eventId ? { ...e, travelMinutes } : e));
  return leaveByTimes(events, { prepMinutes })[0] ?? null;
}

const LEGACY_STORAGE_KEY = 'anf-calcom-bookings';
const IDB_NAME = 'anf-calcom-vault';
const IDB_STORE = 'vault';
const IDB_KEY_ID = 'aes-key';
const IDB_DATA_ID = 'appointments-enc';

/** 'unavailable' (no IndexedDB at all) is distinct from a failed open:
 * a failed open may be hiding saved bookings, so it must never be
 * treated as an empty desk or fall through to older legacy data. */
type VaultOpen = { db: IDBDatabase } | { db: null; unavailable: boolean };

async function openVaultDb(): Promise<VaultOpen> {
  if (typeof indexedDB === 'undefined') return { db: null, unavailable: true };
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve({ db: req.result });
      req.onerror = () => resolve({ db: null, unavailable: false });
      req.onblocked = () => resolve({ db: null, unavailable: false });
    } catch {
      resolve({ db: null, unavailable: false });
    }
  });
}

/** ok:false (read failed) is distinct from ok:true with no value
 * (nothing stored): only the latter may be treated as empty. */
async function idbGet<T>(db: IDBDatabase, key: string): Promise<{ ok: true; value: T | undefined } | { ok: false }> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve({ ok: true, value: req.result as T | undefined });
      req.onerror = () => resolve({ ok: false });
      tx.onabort = () => resolve({ ok: false });
    } catch {
      resolve({ ok: false });
    }
  });
}

async function idbSet(db: IDBDatabase, key: string, value: unknown): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function isStoredAppointment(a: unknown): boolean {
  if (!a || typeof a !== 'object') return false;
  const appt = a as Record<string, unknown>;
  return typeof appt.id === 'string' && typeof appt.title === 'string'
    && typeof appt.dateStr === 'string' && typeof appt.timeStr === 'string'
    && typeof appt.durationMinutes === 'number' && Number.isFinite(appt.durationMinutes);
}

/** Legacy plaintext bookings: 'absent' only when provably nothing is
 * stored; a throw/corrupt/unknown shape is 'unreadable', never empty. */
function readLegacyBookings():
  | { kind: 'absent' }
  | { kind: 'present'; appointments: BookedAppointment[] }
  | { kind: 'unreadable' } {
  let raw: string | null;
  try {
    if (typeof localStorage === 'undefined') return { kind: 'absent' };
    raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return { kind: 'unreadable' };
  }
  if (raw === null) return { kind: 'absent' };
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every(isStoredAppointment)) {
      return { kind: 'present', appointments: parsed };
    }
  } catch { /* corrupt */ }
  return { kind: 'unreadable' };
}

/** True only for the starter appointment seeded by versions before Dec 2026. */
function isGeneratedStarter(a: BookedAppointment): boolean {
  return typeof a?.id === 'string'
    && /^cal-\d+$/.test(a.id)
    && a.title === 'AnF Architecture & Product Review'
    && a.attendeeName === 'Engineering Lead'
    && a.attendeeEmail === 'lead@coucou.internal'
    && a.timeStr === '10:00'
    && a.durationMinutes === 30
    && a.notes === 'Review native Cap and Cal.com integration milestones.';
}

/** 'unreadable' is not an empty desk: saved bookings exist (or may
 * exist) but could not be read, so booking/cancelling/writing stay
 * blocked rather than overwriting them. 'session-only' means no
 * encrypted storage exists here, so bookings are not saved. */
export type CalStorageState = 'loading' | 'ready' | 'unreadable' | 'session-only';

export class CalDeskManager {
  private appointments: BookedAppointment[] = [];
  private listeners: (() => void)[] = [];
  private persistChain: Promise<boolean>;
  private hydrateSettled: Promise<void>;
  private state: CalStorageState = 'loading';
  private error: string | null = null;
  private writeBlocked = false;
  private dirty = false;
  private cancelledIds = new Set<string>();

  constructor() {
    this.hydrateSettled = this.hydrate();
    this.persistChain = this.hydrateSettled.then(() => this.state === 'ready');
  }

  get storageState(): CalStorageState { return this.state; }
  get storageError(): string | null { return this.error; }

  /** Resolves once saved bookings have loaded (or loading has failed
   * honestly). Book/cancel refuse while loading, so conflict checks
   * never run against a half-loaded desk. */
  async ready(): Promise<CalStorageState> {
    await this.hydrateSettled;
    return this.state;
  }

  private markUnreadable(message: string): void {
    this.state = 'unreadable';
    this.error = message;
    this.writeBlocked = true;
    this.notify();
  }

  private async hydrate(): Promise<void> {
    const opened = await openVaultDb();
    if (opened.db) {
      const db = opened.db;
      const recordRes = await idbGet<{ iv: Uint8Array; cipher: ArrayBuffer }>(db, IDB_DATA_ID);
      const keyRes = await idbGet<CryptoKey>(db, IDB_KEY_ID);
      if (!recordRes.ok || !keyRes.ok) {
        this.markUnreadable('Your saved bookings could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.');
        return;
      }
      const record = recordRes.value;
      if (record !== undefined) {
        // Encrypted bookings exist. Any failure from here is unreadable:
        // never create a fresh key, never fall back to older legacy
        // data, and never write over the record.
        if (!record?.iv || !record?.cipher || !keyRes.value
          || typeof crypto === 'undefined' || !crypto.subtle) {
          this.markUnreadable('Your saved bookings could not be unlocked, so changes are blocked rather than overwriting them. Nothing was deleted.');
          return;
        }
        try {
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(record.iv) }, keyRes.value, record.cipher);
          const parsed = JSON.parse(new TextDecoder().decode(plain));
          if (!Array.isArray(parsed) || !parsed.every(isStoredAppointment)) throw new Error('unknown shape');
          this.mergeHydrated(parsed);
          this.state = 'ready';
          this.error = null;
          this.notify();
        } catch {
          this.markUnreadable('Your saved bookings could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.');
        }
        return;
      }
      // Provably no encrypted bookings: one-time legacy migration.
      const legacy = readLegacyBookings();
      if (legacy.kind === 'unreadable') {
        this.markUnreadable('Your older saved bookings could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.');
        return;
      }
      if (legacy.kind === 'present') {
        this.mergeHydrated(legacy.appointments);
        const saved = await this.persistEncrypted();
        if (saved) {
          this.state = 'ready';
          this.error = null;
        } else {
          this.state = 'session-only';
          this.error = 'Older bookings are shown, but they could not be moved into encrypted storage; the older copy is kept as stored and new changes are not saved.';
        }
        this.notify();
        return;
      }
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        this.state = 'session-only';
        this.error = 'Encrypted booking storage is unavailable here; bookings last only for this session and are not saved.';
      } else {
        this.state = 'ready';
        this.error = null;
      }
      this.notify();
      return;
    }
    if (!opened.unavailable) {
      // Storage exists but would not open: saved bookings may be inside.
      this.markUnreadable('Booking storage could not be opened, so changes are blocked rather than overwriting any saved bookings. Nothing was deleted.');
      return;
    }
    // No IndexedDB at all: legacy bookings may still be shown, but
    // nothing can be saved encrypted here.
    const legacy = readLegacyBookings();
    if (legacy.kind === 'unreadable') {
      this.markUnreadable('Your older saved bookings could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.');
      return;
    }
    if (legacy.kind === 'present') this.mergeHydrated(legacy.appointments);
    this.state = 'session-only';
    this.error = 'Encrypted booking storage is unavailable here; bookings last only for this session and are not saved.';
    this.notify();
  }

  private mergeHydrated(stored: BookedAppointment[]): void {
    // Drop the old made-up starter appointment that earlier versions saved along
    // with real bookings. Only an untouched generated seed matches: its id has no
    // random suffix (user bookings are `cal-<time>-<rand>`), plus its exact
    // title, attendee and notes.
    const parsed = stored.filter(a => !isGeneratedStarter(a));
    if (!this.dirty) {
      this.appointments = parsed;
      return;
    }
    const existingIds = new Set(this.appointments.map(a => a.id));
    const merged = [...this.appointments];
    for (const item of parsed) {
      if (!existingIds.has(item.id) && !this.cancelledIds.has(item.id)) {
        merged.push(item);
      }
    }
    this.appointments = merged;
  }

  /** True only when the encrypted write actually landed. Blocked
   * outright when saved bookings were never successfully read, so an
   * unread record is never overwritten. */
  private async persistEncrypted(): Promise<boolean> {
    if (this.writeBlocked) return false;
    try {
      const opened = await openVaultDb();
      if (!opened.db) {
        this.error = 'Bookings could not be saved on this device; they are shown for this session only.';
        return false;
      }
      const db = opened.db;
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        this.error = 'Bookings could not be saved on this device; they are shown for this session only.';
        return false;
      }
      const keyRes = await idbGet<CryptoKey>(db, IDB_KEY_ID);
      if (!keyRes.ok) {
        this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
        return false;
      }
      let key = keyRes.value;
      if (!key) {
        // A fresh key is only safe when no encrypted bookings exist;
        // otherwise it would orphan them under the lost key.
        const recordRes = await idbGet(db, IDB_DATA_ID);
        if (!recordRes.ok || recordRes.value !== undefined) {
          this.writeBlocked = true;
          this.state = 'unreadable';
          this.error = 'Your saved bookings could not be unlocked, so changes are blocked rather than overwriting them. Nothing was deleted.';
          return false;
        }
        key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        if (!await idbSet(db, IDB_KEY_ID, key)) {
          this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
          return false;
        }
      }
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(this.appointments));
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
      const ok = await idbSet(db, IDB_DATA_ID, { iv, cipher });
      if (ok) {
        // Legacy plaintext is removed only after the encrypted copy landed.
        try {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch { /* encrypted copy is authoritative; stale legacy is ignored */ }
        if (this.state === 'ready') this.error = null;
      } else {
        this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
      }
      return ok;
    } catch {
      this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
      return false;
    }
  }

  private notify(): void {
    for (const l of this.listeners) {
      try { l(); } catch {}
    }
  }

  /** Queue a save behind loading and earlier saves. The returned
   * promise is the receipt: true only when the write landed. */
  save(): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      await this.hydrateSettled;
      const ok = await this.persistEncrypted();
      this.notify();
      return ok;
    };
    this.persistChain = this.persistChain.then(run, run);
    this.notify();
    return this.persistChain;
  }

  /** Receipt for the most recent queued save. */
  whenSaved(): Promise<boolean> {
    return this.persistChain;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  getAppointments(forDate?: string): BookedAppointment[] {
    return forDate
      ? this.appointments.filter(a => a.dateStr === forDate)
      : [...this.appointments];
  }

  getSlotsForDate(dateStr: string): AppointmentSlot[] {
    const bookedTimes = new Set(
      this.appointments.filter(a => a.dateStr === dateStr).map(a => a.timeStr)
    );
    const standardTimes = [
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
      '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
    ];

    return standardTimes.map(time => ({
      time,
      available: !bookedTimes.has(time),
    }));
  }

  /** Success means accepted on this desk; whether it persisted is the
   * whenSaved() receipt. Refused while saved bookings are loading or
   * unreadable, so conflicts are never checked against a partial desk
   * and unread bookings are never overwritten. */
  bookAppointment(appt: Omit<BookedAppointment, 'id' | 'createdAt'>): { success: boolean; error?: string; appointment?: BookedAppointment } {
    if (this.state === 'loading') {
      return { success: false, error: 'Saved bookings are still loading; try again in a moment.' };
    }
    if (this.state === 'unreadable') {
      return { success: false, error: this.error ?? 'Saved bookings could not be read; booking is blocked rather than overwriting them.' };
    }
    // Overlap against local bookings only, by real duration — a 60-minute
    // booking blocks the half hour after it too.
    const start = localTimeMs(appt.dateStr, appt.timeStr);
    if (start === null || !Number.isFinite(appt.durationMinutes) || appt.durationMinutes <= 0) {
      return { success: false, error: 'That date, time or duration does not exist.' };
    }
    const end = start + appt.durationMinutes * 60_000;
    const conflict = this.appointments.find((a) => {
      if (a.dateStr !== appt.dateStr) return false;
      const s = localTimeMs(a.dateStr, a.timeStr);
      return s !== null && start < s + a.durationMinutes * 60_000 && s < end;
    });
    if (conflict) {
      return { success: false, error: `${appt.timeStr} on ${appt.dateStr} is already booked locally: it overlaps "${conflict.title}" (${conflict.timeStr}, ${conflict.durationMinutes} mins).` };
    }

    const created: BookedAppointment = {
      ...appt,
      id: 'cal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      createdAt: Date.now(),
    };
    this.dirty = true;
    this.appointments.push(created);
    this.save();
    return { success: true, appointment: created };
  }

  /** True means accepted on this desk; whether the removal persisted
   * is the whenSaved() receipt. If a ready desk's write is refused,
   * the booking is restored rather than vanishing until reopen. */
  cancelAppointment(id: string): boolean {
    if (this.state === 'loading' || this.state === 'unreadable') return false;
    const snapshot = [...this.appointments];
    if (!snapshot.some(a => a.id === id)) return false;
    this.appointments = this.appointments.filter(a => a.id !== id);
    this.cancelledIds.add(id);
    this.dirty = true;
    void this.save().then((ok) => {
      if (!ok && this.state === 'ready' && !this.appointments.some(a => a.id === id)) {
        const addedSince = this.appointments.filter(a => !snapshot.some(s => s.id === a.id));
        this.appointments = [...snapshot, ...addedSince];
        this.cancelledIds.delete(id);
        this.notify();
      }
    });
    return true;
  }

  exportIcs(appt: BookedAppointment): string {
    const cleanDate = appt.dateStr.replace(/-/g, '');
    const [h, m] = appt.timeStr.split(':').map(Number);
    const startTime = `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
    const endMinutes = m + appt.durationMinutes;
    const endHour = h + Math.floor(endMinutes / 60);
    const endRemMin = endMinutes % 60;
    const endTime = `${String(endHour).padStart(2, '0')}${String(endRemMin).padStart(2, '0')}00`;

    // Local record only: no invite was sent, so the .ics claims none.
    // An attendee line exists only when the user typed an email.
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AnF//LocalSchedulingDesk//EN',
      'BEGIN:VEVENT',
      `UID:${appt.id}@anf.local`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART:${cleanDate}T${startTime}`,
      `DTEND:${cleanDate}T${endTime}`,
      `SUMMARY:${appt.title}`,
      ...(appt.notes ? [`DESCRIPTION:${appt.notes}`] : []),
      ...(appt.attendeeEmail ? [`ATTENDEE;CN=${appt.attendeeName}:mailto:${appt.attendeeEmail}`] : []),
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
  }
}

/**
 * Visual local scheduling desk component
 */
export function createCalDeskPanel(manager: CalDeskManager, notify?: (msg: string) => void): HTMLElement {
  const container = h('div', { class: 'cal-desk-panel' });

  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  let selectedDate = [tomorrow.getFullYear(), String(tomorrow.getMonth() + 1).padStart(2, '0'), String(tomorrow.getDate()).padStart(2, '0')].join('-');
  let selectedTimeSlot: string | null = null;

  const header = h('div', { class: 'cal-desk-header' },
    h('div', { class: 'cal-desk-title-wrap' },
      h('strong', { text: 'Local scheduling desk' }),
      h('span', { class: 'badge quiet', text: 'Local only — not connected to Cal.com' })
    ),
    h('p', { class: 'hint', text: 'Bookings stay on this device. Nothing is sent to the attendee and no calendar is checked — pick a time, save it here, and download an .ics yourself if you want one.' })
  );

  const storageWarning = h('p', { class: 'hint', role: 'alert', hidden: true });
  const mainLayout = h('div', { class: 'cal-desk-layout' });
  const leftCol = h('div', { class: 'cal-desk-left' });
  const rightCol = h('div', { class: 'cal-desk-right' });

  // Date picker input
  const dateInput = h('input', {
    type: 'date',
    class: 'cal-date-picker',
    value: selectedDate,
    'aria-label': 'Select Appointment Date',
  }) as HTMLInputElement;

  const slotsGrid = h('div', { class: 'cal-slots-grid' });
  const bookingForm = h('div', { class: 'cal-booking-form' });

  // No prefill: a made-up title or attendee must never be saved as real.
  const titleInput = h('input', { type: 'text', placeholder: 'Meeting title (you type it)', 'aria-label': 'Meeting title' }) as HTMLInputElement;
  const nameInput = h('input', { type: 'text', placeholder: 'Attendee name (you type it)', 'aria-label': 'Attendee name' }) as HTMLInputElement;
  const emailInput = h('input', { type: 'email', placeholder: 'Attendee email (optional)' }) as HTMLInputElement;
  const durationSelect = h('select', { 'aria-label': 'Duration' },
    h('option', { value: '15', text: '15 minutes' }),
    h('option', { value: '30', text: '30 minutes', selected: true }),
    h('option', { value: '60', text: '60 minutes' })
  ) as HTMLSelectElement;
  const notesInput = h('textarea', { placeholder: 'Meeting notes or agenda…', rows: 2 }) as HTMLTextAreaElement;

  const confirmBtn = h('button', { type: 'button', class: 'primary', text: 'Save booking on this device' }) as HTMLButtonElement;

  function renderSlots(): void {
    slotsGrid.replaceChildren();
    const slots = manager.getSlotsForDate(selectedDate);
    for (const slot of slots) {
      const btn = h('button', {
        type: 'button',
        class: `cal-slot-btn ${slot.available ? '' : 'slot-booked'} ${selectedTimeSlot === slot.time ? 'slot-selected' : ''}`,
        text: `${slot.time} ${slot.available ? '' : '(local booking)'}`,
        disabled: !slot.available,
        onclick: () => {
          selectedTimeSlot = slot.time;
          renderSlots();
        },
      });
      slotsGrid.append(btn);
    }
  }

  dateInput.addEventListener('change', () => {
    selectedDate = dateInput.value;
    selectedTimeSlot = null;
    renderSlots();
    renderAppts();
    renderDefenseOptions();
  });

  function renderStorageWarning(): void {
    const message = manager.storageState === 'loading'
      ? 'Loading your saved bookings…'
      : manager.storageError;
    storageWarning.hidden = !message;
    storageWarning.textContent = message ?? '';
  }

  confirmBtn.addEventListener('click', async () => {
    if (!selectedTimeSlot) {
      notify?.('Please select an available time slot first.');
      return;
    }
    const title = titleInput.value.trim();
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    if (!title || !name) {
      notify?.('Type a meeting title and attendee name first — nothing is prefilled for you.');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify?.('That attendee email does not look complete, or leave it empty — it is optional and nothing is sent to it.');
      return;
    }

    confirmBtn.disabled = true;
    try {
      await manager.ready();
      const res = manager.bookAppointment({
        title,
        attendeeName: name,
        attendeeEmail: email,
        dateStr: selectedDate,
        timeStr: selectedTimeSlot,
        durationMinutes: Number(durationSelect.value) || 30,
        notes: notesInput.value.trim(),
      });

      if (res.success && res.appointment) {
        selectedTimeSlot = null;
        renderSlots();
        renderAppts();
        // "Saved" is claimed only on the storage receipt.
        if (await manager.whenSaved()) {
          notify?.(`Saved on this device: ${title}, ${res.appointment.dateStr} at ${res.appointment.timeStr}. No invite was sent.`);
        } else {
          notify?.(`Booking shown here but NOT saved on this device: ${title}, ${res.appointment.dateStr} at ${res.appointment.timeStr}. It will be lost when this closes unless you export the .ics. No invite was sent.`);
        }
        renderStorageWarning();
        renderAppts();
      } else {
        notify?.(res.error || 'Failed to book appointment.');
      }
    } finally {
      confirmBtn.disabled = false;
    }
  });

  bookingForm.append(
    h('span', { class: 'eyebrow', text: 'BOOKING DETAILS' }),
    titleInput,
    nameInput,
    emailInput,
    durationSelect,
    notesInput,
    h('div', { class: 'row' }, confirmBtn)
  );

  leftCol.append(
    h('span', { class: 'eyebrow', text: 'PICK A TIME (LOCAL BOOKINGS ONLY — AVAILABILITY NOT CHECKED)' }),
    dateInput,
    slotsGrid,
    bookingForm
  );

  // Right Column: Booked appointments list
  const apptsList = h('div', { class: 'cal-appts-list' });

  function renderAppts(): void {
    apptsList.replaceChildren();
    const today = new Date();
    const todayStr = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    const appts = manager.getAppointments()
      .filter((a) => a.dateStr >= todayStr)
      .sort((a, b) => `${a.dateStr} ${a.timeStr}`.localeCompare(`${b.dateStr} ${b.timeStr}`));
    if (!appts.length) {
      apptsList.append(h('p', { class: 'hint', text: manager.storageState === 'loading'
        ? 'Loading your saved bookings…'
        : manager.storageState === 'unreadable'
          ? 'Your saved bookings are kept as stored, but they could not be read here. Changes are blocked so nothing overwrites them.'
          : 'No upcoming bookings on this device yet.' }));
      return;
    }

    for (const a of appts) {
      const card = h('div', { class: 'cal-appt-card' });
      const head = h('div', { class: 'cal-appt-head' },
        h('strong', { text: a.title }),
        h('span', { class: 'badge', text: `${a.dateStr} @ ${a.timeStr}` })
      );
      const details = h('p', { class: 'hint', text: `With ${a.attendeeName}${a.attendeeEmail ? ` (${a.attendeeEmail})` : ''} · ${a.durationMinutes} mins · ${manager.storageState === 'ready' ? 'saved locally' : 'shown here, not saved'}, no invite sent` });

      const exportIcsBtn = h('button', {
        type: 'button',
        class: 'chip',
        text: 'Export .ics',
        onclick: () => {
          const ics = manager.exportIcs(a);
          const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const link = h('a', { href: url, download: `meeting-${a.dateStr}-${a.timeStr.replace(':', '')}.ics` }) as HTMLAnchorElement;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
          notify?.('Downloaded .ics file. Nothing was sent — share it yourself if you want to.');
        },
      });

      const cancelBtn = h('button', {
        type: 'button',
        class: 'danger chip',
        text: 'Cancel',
        onclick: async () => {
          await manager.ready();
          if (!manager.cancelAppointment(a.id)) {
            notify?.(manager.storageError ?? 'Booking could not be removed; it is still here.');
            renderSlots();
            renderAppts();
            return;
          }
          renderSlots();
          renderAppts();
          if (await manager.whenSaved()) {
            notify?.('Removed from this device. No cancellation was sent anywhere.');
          } else if (manager.storageState === 'ready') {
            // The manager restored the booking when the write was refused.
            notify?.('Removal could not be saved, so the booking is still here. No cancellation was sent anywhere.');
          } else {
            notify?.('Removed here, but the removal was not saved on this device. No cancellation was sent anywhere.');
          }
          renderStorageWarning();
          renderSlots();
          renderAppts();
        },
      });

      card.append(head, details, h('div', { class: 'row' }, exportIcsBtn, cancelBtn));
      apptsList.append(card);
    }
  }

  rightCol.append(
    h('span', { class: 'eyebrow', text: 'UPCOMING BOOKINGS ON THIS DEVICE' }),
    apptsList
  );

  // Calendar defense: proposals only, over the selected day's real bookings.
  // No apply button exists on purpose — booking or moving stays the user's act.
  const defense = h('div', { class: 'cal-defense', style: 'margin-top:20px;' });
  const defLabel = h('input', { type: 'text', placeholder: 'Block name (you type it)', 'aria-label': 'Block name' }) as HTMLInputElement;
  const defMinutes = h('input', { type: 'number', placeholder: 'minutes', min: '5', 'aria-label': 'Block minutes' }) as HTMLInputElement;
  const defFrom = h('input', { type: 'time', 'aria-label': 'Earliest start' }) as HTMLInputElement;
  const defTo = h('input', { type: 'time', 'aria-label': 'Latest end' }) as HTMLInputElement;
  const defBuffer = h('input', { type: 'number', placeholder: 'buffer mins (blank = 0)', min: '0', 'aria-label': 'Quiet buffer minutes' }) as HTMLInputElement;
  const defFlexible = h('select', { 'aria-label': 'Booking that may be proposed for moving' }) as HTMLSelectElement;
  const leaveAppt = h('select', { 'aria-label': 'Appointment to leave for' }) as HTMLSelectElement;
  const leaveTravel = h('input', { type: 'number', min: '0', placeholder: 'travel minutes you know', 'aria-label': 'Known travel minutes' }) as HTMLInputElement;
  const leavePrep = h('input', { type: 'number', placeholder: 'prep mins (blank = 0)', min: '0', 'aria-label': 'Prep minutes' }) as HTMLInputElement;
  const defOut = h('div', { class: 'cal-defense-out', 'aria-live': 'polite' });
  const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const say = (lines: string[]) => defOut.replaceChildren(
    ...lines.map((line) => h('p', { class: 'hint', text: line })));

  function renderDefenseOptions(): void {
    const day = manager.getAppointments(selectedDate);
    for (const [select, empty] of [[defFlexible, 'Nothing may move'], [leaveAppt, 'Pick an appointment']] as const) {
      const keep = select.value;
      select.replaceChildren(h('option', { value: '', text: empty }),
        ...day.map((a) => h('option', { value: a.id, text: `${a.timeStr} ${a.title}` })));
      if ([...select.options].some((o) => o.value === keep)) select.value = keep;
    }
    defOut.replaceChildren();
  }

  const proposeBtn = h('button', {
    type: 'button', class: 'primary', text: 'Propose a defended block',
    onclick: () => {
      if (!defLabel.value.trim() || !defMinutes.value || !defFrom.value || !defTo.value) {
        say(['Type the block name, minutes, earliest start and latest end yourself — none are prefilled.']);
        return;
      }
      try {
        const { events, result, conflicts } = defendDay(manager.getAppointments(), selectedDate, {
          label: defLabel.value, minutes: Number(defMinutes.value),
          windowStartTime: defFrom.value, windowEndTime: defTo.value,
          bufferMinutes: defBuffer.value === '' ? 0 : Number(defBuffer.value),
          flexibleId: defFlexible.value || undefined,
        });
        const title = (id: string) => events.find((e) => e.id === id)?.title ?? id;
        const lines = conflicts.map((c) =>
          `Already overlapping that day: "${title(c.aId)}" and "${title(c.bId)}" (${c.overlapMinutes} minutes).`);
        for (const p of result.proposals) {
          lines.push(`${p.label}: ${clock(p.start)}–${clock(p.end)} on ${selectedDate}. ${p.reason}.`);
          for (const m of p.moves) {
            lines.push(`Only if you choose it: "${m.title}" would move ${clock(m.fromStart)}–${clock(m.fromEnd)} to ${clock(m.toStart)}–${clock(m.toEnd)}.`);
          }
        }
        for (const u of result.undefended) {
          lines.push(`No honest room for ${u.label}: ${u.reason}${u.blockedBy.length ? ` — in the way: ${u.blockedBy.map(title).join(', ')}` : ''}.`);
        }
        lines.push('A proposal only: nothing was booked, moved, or written anywhere. Book it above yourself if you like it.');
        say(lines);
      } catch (e) {
        say([e instanceof Error ? e.message : 'That request could not be planned.']);
      }
    },
  });
  const leaveBtn = h('button', {
    type: 'button', text: 'Work out leave-by',
    onclick: () => {
      if (!leaveAppt.value) { say(['Pick an appointment that day first.']); return; }
      if (leaveTravel.value === '') {
        say(['Type the travel minutes you actually know — none will be guessed for you.']);
        return;
      }
      try {
        const l = leaveByForAppointment(manager.getAppointments(), selectedDate, leaveAppt.value,
          Number(leaveTravel.value), leavePrep.value === '' ? 0 : Number(leavePrep.value));
        if (!l) { say(['That appointment is no longer on this day.']); return; }
        const day = manager.getAppointments(selectedDate);
        const names = l.blockers.map((id) => day.find((a) => a.id === id)?.title ?? id);
        say([`Leave by ${clock(l.leaveBy)} for "${l.title}".`
          + (l.atRisk ? ` At risk: ${names.join(', ')} runs into your prep or travel.` : ' Nothing booked runs into your prep or travel.')]);
      } catch (e) {
        say([e instanceof Error ? e.message : 'That leave-by could not be worked out.']);
      }
    },
  });

  defense.append(
    h('span', { class: 'eyebrow', text: 'DEFEND TIME · LEAVE-BY' }),
    h('p', { class: 'hint', text: 'Over this day\'s bookings in AnF (no calendar sync is pretended). Bookings never move silently; at most one you mark may be proposed for moving, and nothing is applied.' }),
    h('div', { class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;' }, defLabel, defMinutes, defFrom, defTo, defBuffer, defFlexible, proposeBtn),
    h('div', { class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;' }, leaveAppt, leaveTravel, leavePrep, leaveBtn),
    defOut
  );

  mainLayout.append(leftCol, rightCol);
  container.append(header, storageWarning, mainLayout, defense);

  renderStorageWarning();
  renderSlots();
  renderAppts();
  renderDefenseOptions();
  manager.subscribe(() => {
    renderStorageWarning();
    renderSlots();
    renderAppts();
    renderDefenseOptions();
  });

  return container;
}
