/**
 * Kevo's log: one JSON line per event (microphone, phrases heard or ignored, requests, timers, Stop) in
 * `kevo/kevo-log.jsonl` in AnF's data folder, written by the `kevo_log_append` command. Nothing leaves the PC.
 * Every string field passes through the reading-feed redaction first, so a
 * private feed address in any heard/ignored/request phrase never reaches disk.
 */
import { redactReadingFeedAddress } from './voice/kevo-reading-sources';

/** Why a phrase that was heard did not become a request. */
export type KevoIgnoredReason = 'no_wake_word' | 'window_closed' | 'muted' | 'own_voice';

/** Where the log is kept (Tauri commands in the app); the desk only calls these. */
export interface KevoLogStore {
  append: (entry: Record<string, unknown>) => Promise<unknown>;
  /** Copies the log to Downloads and returns where it went. */
  save: () => Promise<string>;
  openFolder: () => Promise<unknown>;
}

/** Records one event without waiting for it: a log that cannot be written never gets in Kevo's way. */
export type KevoLog = (event: string, fields?: Record<string, unknown>) => void;

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactReadingFeedAddress(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactValue(v)]));
  }
  return value;
}

export function createKevoLog(append?: KevoLogStore['append']): KevoLog {
  return (event, fields) => {
    if (!append) return;
    try {
      const safe = fields ? (redactValue(fields) as Record<string, unknown>) : {};
      void append({ t: new Date().toISOString(), event, ...safe }).catch(() => {});
    } catch { /* never breaks Kevo */ }
  };
}
