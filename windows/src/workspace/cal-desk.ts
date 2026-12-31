/**
 * Local scheduling desk. Not connected to Cal.com or any calendar:
 * bookings are records on this device, conflicts are checked only
 * against those local bookings, no invite is sent, and the .ics is
 * a file the user downloads and shares themselves.
 */
import {publishAmbient} from '../notch/ambient-producer';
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

type EncryptedBookings = { iv: Uint8Array; cipher: ArrayBuffer };
type BookingWrite = 'saved' | 'conflict' | 'failed';
type PersistOutcome = 'confirmed' | 'committed-unconfirmed' | 'failed';

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameRecord(a: unknown, b: EncryptedBookings | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (typeof a !== 'object' || a === null) return false;
  const current = a as EncryptedBookings;
  return current.iv instanceof Uint8Array && current.cipher instanceof ArrayBuffer
    && sameBytes(current.iv, b.iv)
    && sameBytes(new Uint8Array(current.cipher), new Uint8Array(b.cipher));
}

/** Crypto runs before the transaction; compare and write run together in
 * request callbacks of one active readwrite transaction. The completion
 * event, not put's success, is the durable receipt. */
async function idbReplaceBookings(db: IDBDatabase, expected: EncryptedBookings | undefined,
  value: EncryptedBookings, newKey?: CryptoKey): Promise<BookingWrite> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      let result: BookingWrite = 'failed';
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve('failed');
      tx.onabort = () => resolve('failed');
      const read = store.get(IDB_DATA_ID);
      read.onsuccess = () => {
        if (!sameRecord(read.result, expected)) {
          result = 'conflict';
          return;
        }
        try {
          if (newKey) {
            // Two fresh managers must not replace each other's key.
            const keyRead = store.get(IDB_KEY_ID);
            keyRead.onsuccess = () => {
              if (keyRead.result !== undefined) {
                result = 'conflict';
                return;
              }
              try {
                store.put(newKey, IDB_KEY_ID);
                store.put(value, IDB_DATA_ID);
                result = 'saved';
              } catch { tx.abort(); }
            };
          } else {
            store.put(value, IDB_DATA_ID);
            result = 'saved';
          }
        } catch { tx.abort(); }
      };
    } catch { resolve('failed'); }
  });
}

function isStoredAppointment(a: unknown): boolean {
  if (!a || typeof a !== 'object') return false;
  const appt = a as Record<string, unknown>;
  return typeof appt.id === 'string' && !!appt.id && typeof appt.title === 'string'
    && typeof appt.dateStr === 'string' && typeof appt.timeStr === 'string'
    && typeof appt.durationMinutes === 'number' && Number.isFinite(appt.durationMinutes)
    && appt.durationMinutes > 0
    && (appt.attendeeName === undefined || typeof appt.attendeeName === 'string')
    && (appt.attendeeEmail === undefined || typeof appt.attendeeEmail === 'string')
    && (appt.notes === undefined || typeof appt.notes === 'string')
    && (appt.createdAt === undefined
      || (typeof appt.createdAt === 'number' && Number.isFinite(appt.createdAt)));
}

/** Legacy plaintext bookings: 'absent' only when provably nothing is
 * stored; a throw/corrupt/unknown shape is 'unreadable', never empty. */
function readLegacyBookings():
  | { kind: 'absent' }
  | { kind: 'present'; appointments: BookedAppointment[]; raw: string }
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
      return { kind: 'present', appointments: parsed, raw };
    }
  } catch { /* corrupt */ }
  return { kind: 'unreadable' };
}

/** True when an appointment matches the starter seeded by versions
 * before Dec 2026. Date and createdAt are deliberately ignored (the
 * seed date was relative), so a user who moved/edited and reverted
 * such an appointment also matches: provenance is ambiguous. Use this
 * only to label it, never to delete or drop it from persisted data. */
export function matchesExampleAppointment(a: BookedAppointment): boolean {
  return typeof a?.id === 'string'
    && /^cal-\d+$/.test(a.id)
    && a.title === 'AnF Architecture & Product Review'
    && a.attendeeName === 'Engineering Lead'
    && a.attendeeEmail === 'lead@coucou.internal'
    && a.timeStr === '10:00'
    && a.durationMinutes === 30
    && a.notes === 'Review native Cap and Cal.com integration milestones.';
}

/** @deprecated Misleading name: a match does not prove generated/untouched. Label only. */
export const isGeneratedStarter = matchesExampleAppointment;
export const EXAMPLE_APPOINTMENT_LABEL =
  'Matches an example appointment from an older build — kept, not deleted. Delete it yourself if it is not yours.';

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
  private expectedRecord: EncryptedBookings | undefined;
  private confirmed: BookedAppointment[] = [];
  private pending: Array<(rows: BookedAppointment[]) => BookedAppointment[] | null> = [];
  /** Exact legacy payload this session migrated; only that payload may
   * be removed after the encrypted copy lands. A legacy copy that
   * appears/changes later is never deleted by an unrelated save. */
  private migratedLegacyRaw: string | null = null;

  constructor() {
    this.hydrateSettled = this.hydrate().then(() => { this.confirmed = [...this.appointments]; });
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
      this.expectedRecord = record;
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
          // A legacy copy beside the encrypted record may hold bookings
          // the encrypted copy lacks (failed removal, older build, other
          // tab). Preserve/merge it; never let a later save delete it
          // unread. Same-id different content is ambiguous: block writes.
          const legacy = readLegacyBookings();
          if (legacy.kind === 'unreadable') {
            this.markUnreadable('Your saved bookings were read, but an older copy beside them could not be read, so changes are blocked rather than deleting it. Nothing was deleted.');
            return;
          }
          if (legacy.kind === 'present') {
            const byId = new Map(this.appointments.map((a) => [a.id, a]));
            const conflict = legacy.appointments.some((a) => {
              const cur = byId.get(a.id);
              return !!cur && JSON.stringify(cur) !== JSON.stringify(a);
            });
            if (conflict) {
              this.markUnreadable('An older copy of your bookings disagrees with the saved copy, so changes are blocked rather than overwriting either. Nothing was deleted.');
              return;
            }
            // Keep at least the multiplicity of every identical occurrence
            // in either copy before retiring the legacy payload.
            const available = [...this.appointments];
            for (const a of legacy.appointments) {
              const i = available.findIndex(cur => JSON.stringify(cur) === JSON.stringify(a));
              if (i >= 0) available.splice(i, 1);
              else this.appointments.push(a);
            }
            this.migratedLegacyRaw = legacy.raw;
            if (await this.persistEncrypted() !== 'confirmed') {
              if (!this.writeBlocked) this.markUnreadable('Older bookings are preserved, but their migration could not be confirmed. Reopen the desk before making changes.');
              return;
            }
          }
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
        this.migratedLegacyRaw = legacy.raw;
        const saved = await this.persistEncrypted();
        if (saved === 'confirmed') {
          this.state = 'ready';
          this.error = null;
        } else if (this.state !== 'unreadable') {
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
    if (legacy.kind === 'present') {
      this.mergeHydrated(legacy.appointments);
      this.migratedLegacyRaw = legacy.raw;
    }
    this.state = 'session-only';
    this.error = 'Encrypted booking storage is unavailable here; bookings last only for this session and are not saved.';
    this.notify();
  }

  private mergeHydrated(stored: BookedAppointment[]): void {
    // Preserve every stored appointment, including one matching an
    // older example (even date-edited): content cannot prove it was
    // never edited/moved and reverted. It is labelled in the UI and
    // export; only the user's explicit cancel removes it. The full
    // payload therefore survives migration and unrelated saves.
    this.appointments = structuredClone(stored);
  }

  /** Distinguish a confirmed save, a committed encrypted write with
   * unresolved legacy reconciliation, and a failed transaction. Block
   * writes outright when saved bookings could not be read. */
  private async persistEncrypted(snapshot: BookedAppointment[] = structuredClone(this.appointments)): Promise<PersistOutcome> {
    if (this.writeBlocked) return 'failed';
    try {
      const opened = await openVaultDb();
      if (!opened.db) {
        this.error = 'Bookings could not be saved on this device; they are shown for this session only.';
        return 'failed';
      }
      const db = opened.db;
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        this.error = 'Bookings could not be saved on this device; they are shown for this session only.';
        return 'failed';
      }
      const keyRes = await idbGet<CryptoKey>(db, IDB_KEY_ID);
      if (!keyRes.ok) {
        this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
        return 'failed';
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
          return 'failed';
        }
        key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      }
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(snapshot));
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
      const next = { iv, cipher };
      // A desk that did not read a newly appeared/changed legacy copy
      // cannot safely change bookings. Only hydration may migrate it.
      const legacyBefore = readLegacyBookings();
      if (this.migratedLegacyRaw === null ? legacyBefore.kind !== 'absent'
        : legacyBefore.kind !== 'present' || legacyBefore.raw !== this.migratedLegacyRaw) {
        this.markUnreadable('Older booking storage changed or could not be read. Reopen the desk before making changes. Nothing was overwritten.');
        return 'failed';
      }
      const result = await idbReplaceBookings(db, this.expectedRecord, next, keyRes.value ? undefined : key);
      if (result === 'conflict') {
        this.markUnreadable('Bookings changed in another desk. This change was not saved; reopen the desk to load the current bookings. Nothing was overwritten.');
        return 'failed';
      }
      const ok = result === 'saved';
      if (ok) {
        this.expectedRecord = next;
        // Legacy plaintext is removed only after the encrypted copy
        // landed, and only the exact payload this session migrated
        // (and included in that copy). A changed/new legacy copy is
        // kept untouched for the next load to merge or block on.
        try {
          if (this.migratedLegacyRaw !== null
            && localStorage.getItem(LEGACY_STORAGE_KEY) === this.migratedLegacyRaw) {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
          }
        } catch { /* the copy remains; verify rather than claiming removal */ }
        // Never accept edits against a surviving older copy: a later
        // hydrate could otherwise resurrect an explicitly cancelled row.
        // A changed copy is left untouched; reopen to reconcile it.
        if (readLegacyBookings().kind !== 'absent') {
          this.markUnreadable('The encrypted write landed, but an older copy of your bookings is still present or could not be checked. The final booking state is not confirmed; reopen the desk before retrying.');
          return 'committed-unconfirmed';
        }
        this.migratedLegacyRaw = null;
        if (this.state === 'ready') this.error = null;
      } else {
        this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
      }
      return ok ? 'confirmed' : 'failed';
    } catch {
      this.error = 'Bookings could not be saved on this device; the change was not kept in storage.';
      return 'failed';
    }
  }

  private notify(): void {
    for (const l of this.listeners) {
      try { l(); } catch {}
    }
    // Real next-up for the ambient pill: the soonest future booking, or clear.
    const now = Date.now();
    const next = this.appointments
      .map((a) => ({a, at: localTimeMs(a.dateStr, a.timeStr)}))
      .filter((x): x is {a: BookedAppointment; at: number} => x.at !== null && x.at >= now)
      .sort((x, y) => x.at - y.at)[0];
    if (next) {
      const when = new Date(next.at).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'});
      publishAmbient({kind: 'calendar', label: `Next: ${next.a.title} · ${when}`});
    } else {
      publishAmbient({kind: 'clear', of: 'calendar'});
    }
  }

  /** Queue a save behind loading and earlier saves. The returned
   * promise is the receipt: true only when the final state is confirmed. */
  save(): Promise<boolean> {
    return this.queueChange(rows => [...rows]);
  }

  /** Replay only still-pending operations against the last committed
   * state. A failed operation never contaminates a later save's input. */
  private queueChange(change: (rows: BookedAppointment[]) => BookedAppointment[] | null): Promise<boolean> {
    if (this.state === 'session-only') {
      this.appointments = change(this.appointments) ?? this.appointments;
      this.persistChain = Promise.resolve(false);
      this.notify();
      return this.persistChain;
    }
    this.pending.push(change);
    this.appointments = change(this.appointments) ?? this.appointments;
    const run = async (): Promise<boolean> => {
      await this.hydrateSettled;
      const next = change(this.confirmed);
      if (next === null && !this.writeBlocked)
        this.error = 'This change no longer fits the saved bookings; it was not saved. Check the desk before retrying.';
      const outcome = next === null ? 'failed' : await this.persistEncrypted(next);
      // A committed encrypted write is not rolled back merely because
      // cross-store reconciliation is uncertain; freeze and reopen.
      if (outcome !== 'failed' && next !== null) this.confirmed = next;
      this.pending.shift();
      this.appointments = this.writeBlocked ? [...this.confirmed]
        : this.pending.reduce((rows, op) => op(rows) ?? rows, [...this.confirmed]);
      this.notify();
      return outcome === 'confirmed';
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
    // Clones: callers must not mutate saved bookings past the receipts.
    return structuredClone(forDate
      ? this.appointments.filter(a => a.dateStr === forDate)
      : this.appointments);
  }

  getSlotsForDate(dateStr: string): AppointmentSlot[] {
    const dayBookings = this.appointments.filter(a => a.dateStr === dateStr);
    const standardTimes = [
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
      '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
    ];

    return standardTimes.map(time => {
      const start = localTimeMs(dateStr, time);
      const available = start !== null && start >= Date.now() && !dayBookings.some((a) => {
        const s = localTimeMs(a.dateStr, a.timeStr);
        return s !== null && Number.isFinite(a.durationMinutes) && a.durationMinutes > 0
          && start < s + a.durationMinutes * 60_000 && s < start + 30 * 60_000;
      });
      return { time, available };
    });
  }

  /** Success means accepted on this desk; whether it persisted is the
   * whenSaved() receipt. Refused while saved bookings are loading or
   * unreadable, so conflicts are never checked against a partial desk
   * and unread bookings are never overwritten. */
  bookAppointment(appt: Omit<BookedAppointment, 'id' | 'createdAt'>): { success: boolean; error?: string; appointment?: BookedAppointment; saved?: Promise<boolean> } {
    if (this.state === 'loading') {
      return { success: false, error: 'Saved bookings are still loading; try again in a moment.' };
    }
    if (this.state === 'unreadable') {
      return { success: false, error: this.error ?? 'Saved bookings could not be read; booking is blocked rather than overwriting them.' };
    }
    // Overlap against local bookings only, by real duration — a 60-minute
    // booking blocks the half hour after it too.
    if (!appt.title?.trim() || !appt.attendeeName?.trim()) {
      return { success: false, error: 'Type a meeting title and attendee name first — nothing is prefilled for you.' };
    }
    if (appt.attendeeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appt.attendeeEmail.trim())) {
      return { success: false, error: 'That attendee email does not look complete, or leave it empty — it is optional and nothing is sent to it.' };
    }
    const start = localTimeMs(appt.dateStr, appt.timeStr);
    if (start === null || !Number.isFinite(appt.durationMinutes) || appt.durationMinutes <= 0
      || appt.durationMinutes > 24 * 60) {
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

    let id = '';
    do {
      const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
      id = 'cal-' + Date.now() + '-' + rand;
    } while (this.appointments.some((a) => a.id === id));
    const created: BookedAppointment = {
      ...appt,
      title: appt.title.trim(), attendeeName: appt.attendeeName.trim(),
      attendeeEmail: (appt.attendeeEmail ?? '').trim(),
      id,
      createdAt: Date.now(),
    };
    const saved = this.queueChange(rows => {
      if (rows.some(a => {
        const s = localTimeMs(a.dateStr, a.timeStr);
        return a.id === created.id || (a.dateStr === created.dateStr && s !== null
          && start < s + a.durationMinutes * 60_000 && s < end);
      })) return null;
      return [...rows, created];
    });
    return { success: true, appointment: structuredClone(created), saved };
  }

  /** True means accepted on this desk; whether the removal persisted
   * is the whenSaved() receipt. If a ready desk's write is refused,
   * the booking is restored rather than vanishing until reopen. */
  cancelAppointment(id: string): boolean {
    return this.cancelAppointmentWithReceipt(id).accepted;
  }

  /** Accepted plus the exact save receipt for this removal. */
  cancelAppointmentWithReceipt(id: string): { accepted: boolean; saved: Promise<boolean> } {
    if (this.state === 'loading' || this.state === 'unreadable') {
      return { accepted: false, saved: Promise.resolve(false) };
    }
    const idx = this.appointments.findIndex(a => a.id === id);
    if (idx < 0) return { accepted: false, saved: Promise.resolve(false) };
    const target = this.appointments[idx];
    // Identity refers to one occurrence even if stored ids repeat.
    const saved = this.queueChange(rows => {
      const i = rows.indexOf(target);
      return i < 0 ? null : rows.filter((_, n) => i !== n);
    });
    return { accepted: true, saved };
  }

  exportIcs(appt: BookedAppointment): string {
    const startMs = localTimeMs(appt.dateStr, appt.timeStr);
    if (startMs === null || !Number.isFinite(appt.durationMinutes) || appt.durationMinutes <= 0) {
      throw new Error('That booking has no valid date, time or duration to export.');
    }
    const fmt = (ms: number) => {
      const d = new Date(ms);
      const p = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
    };
    // Escape ICS text/params: a title/note/name must never inject
    // extra calendar lines (fake attendees, events or alarms).
    const esc = (v: string) => String(v ?? '').replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
    const param = (v: string) => String(v ?? '').replace(/[\r\n:;,"]/g, ' ').trim();
    const email = String(appt.attendeeEmail ?? '').trim();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
    const notes = [appt.notes, matchesExampleAppointment(appt) ? EXAMPLE_APPOINTMENT_LABEL : '']
      .filter(Boolean).join('\n');
    // Local record only: no invite was sent, so the .ics claims none.
    // An attendee line exists only for a valid email the user typed.
    // End rolls to the next day correctly instead of hour 24+.
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AnF//LocalSchedulingDesk//EN',
      'BEGIN:VEVENT',
      `UID:${param(appt.id)}@anf.local`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART:${fmt(startMs)}`,
      `DTEND:${fmt(startMs + appt.durationMinutes * 60_000)}`,
      `SUMMARY:${esc(appt.title)}`,
      ...(notes ? [`DESCRIPTION:${esc(notes)}`] : []),
      ...(validEmail ? [`ATTENDEE;CN=${param(appt.attendeeName)}:mailto:${validEmail}`] : []),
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
  const emailInput = h('input', { type: 'email', placeholder: 'Attendee email (optional)', 'aria-label': 'Attendee email' }) as HTMLInputElement;
  const durationSelect = h('select', { 'aria-label': 'Duration' },
    h('option', { value: '15', text: '15 minutes' }),
    h('option', { value: '30', text: '30 minutes', selected: true }),
    h('option', { value: '60', text: '60 minutes' })
  ) as HTMLSelectElement;
  const notesInput = h('textarea', { placeholder: 'Meeting notes or agenda…', rows: 2, 'aria-label': 'Meeting notes or agenda' }) as HTMLTextAreaElement;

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
        if (await (res.saved ?? manager.whenSaved())) {
          notify?.(`Saved on this device: ${title}, ${res.appointment.dateStr} at ${res.appointment.timeStr}. No invite was sent.`);
        } else {
          notify?.(`${manager.storageError ?? 'Booking could not be confirmed on this device. Check the desk before retrying.'} No invite was sent.`);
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
    // All bookings, past included: a past (or example-matching) booking
    // must stay visible so the user can export or delete it; hiding it
    // would keep it stored forever with no way to remove it.
    const appts = manager.getAppointments()
      .sort((a, b) => {
        const aPast = a.dateStr < todayStr, bPast = b.dateStr < todayStr;
        return aPast === bPast
          ? `${a.dateStr} ${a.timeStr}`.localeCompare(`${b.dateStr} ${b.timeStr}`)
          : aPast ? 1 : -1;
      });
    if (!appts.length) {
      apptsList.append(h('p', { class: 'hint', text: manager.storageState === 'loading'
        ? 'Loading your saved bookings…'
        : manager.storageState === 'unreadable'
          ? 'Your saved bookings are kept as stored, but they could not be read here. Changes are blocked so nothing overwrites them.'
          : 'No bookings on this device yet.' }));
      return;
    }

    for (const a of appts) {
      const card = h('div', { class: 'cal-appt-card' });
      const head = h('div', { class: 'cal-appt-head' },
        h('strong', { text: a.title }),
        h('span', { class: 'badge', text: `${a.dateStr} @ ${a.timeStr}` })
      );
      const details = h('p', { class: 'hint', text: `With ${a.attendeeName || '(no name recorded)'}${a.attendeeEmail ? ` (${a.attendeeEmail})` : ''} · ${a.durationMinutes} mins · ${a.dateStr < todayStr ? 'past · ' : ''}${manager.storageState === 'ready' ? 'local booking' : 'shown here, storage not confirmed'}, no invite sent${matchesExampleAppointment(a) ? ` · ${EXAMPLE_APPOINTMENT_LABEL}` : ''}` });

      const exportIcsBtn = h('button', {
        type: 'button',
        class: 'chip',
        text: 'Export .ics',
        onclick: () => {
          let ics: string;
          try { ics = manager.exportIcs(a); } catch (e) {
            notify?.(e instanceof Error ? e.message : 'That booking could not be exported.');
            return;
          }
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
          const removal = manager.cancelAppointmentWithReceipt(a.id);
          if (!removal.accepted) {
            notify?.(manager.storageError ?? 'Booking could not be removed; it is still here.');
            renderSlots();
            renderAppts();
            return;
          }
          renderSlots();
          renderAppts();
          if (await removal.saved) {
            notify?.('Removed from this device. No cancellation was sent anywhere.');
          } else if (manager.storageState !== 'session-only') {
            // The manager restored the booking when the write was refused.
            notify?.(`${manager.storageError ?? 'Removal could not be confirmed. Check the desk before retrying.'} No cancellation was sent anywhere.`);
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
    h('span', { class: 'eyebrow', text: 'BOOKINGS ON THIS DEVICE (PAST INCLUDED)' }),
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
        ...day.map((a) => h('option', { value: a.id, text: `${a.timeStr} ${a.title}${matchesExampleAppointment(a) ? ' (matches an older example — kept)' : ''}` })));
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
