/**
 * AnF's log: one JSON line per event (microphone, phrases heard or ignored, requests, timers, Stop) in
 * The event log in AnF's data folder (pre-rename on-device path
 * retained so existing logs are kept), written by `anf_log_append`.
 * Nothing leaves the PC.
 * Every string field passes through the reading-feed redaction first, so a
 * private feed address in any heard/ignored/request phrase never reaches disk.
 * A fetched price never reaches it either: any field carrying the
 * deterministic price speech becomes the same placeholder history keeps
 * (and the request that asked for it the user placeholder), whatever the
 * action was called — a routine or a repeat carries the number too.
 */
import { redactReadingFeedAddress } from './voice/anf-reading-sources';
import {
  containsAnFPriceSpeech, ANF_PRICE_HISTORY_ASSISTANT, ANF_PRICE_HISTORY_USER,
} from './voice/anf-action-guard';

/** Why a phrase that was heard did not become a request. */
export type AnFIgnoredReason = 'no_wake_word' | 'window_closed' | 'muted' | 'own_voice';

/** Where the log is kept (Tauri commands in the app); the desk only calls these. */
export interface AnFLogStore {
  append: (entry: Record<string, unknown>) => Promise<unknown>;
  /** Copies the log to Downloads and returns where it went. */
  save: () => Promise<string>;
  openFolder: () => Promise<unknown>;
}

/** Records one event without waiting for it: a log that cannot be written never gets in AnF's way. */
export type AnFLog = (event: string, fields?: Record<string, unknown>) => void;

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return containsAnFPriceSpeech(value) ? ANF_PRICE_HISTORY_ASSISTANT : redactReadingFeedAddress(value);
  }
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactValue(v)]));
  }
  return value;
}

export function createAnFLog(append?: AnFLogStore['append']): AnFLog {
  return (event, fields) => {
    if (!append) return;
    try {
      const safe = fields ? (redactValue(fields) as Record<string, unknown>) : {};
      // A price was in this event: the phrase that asked for it names the
      // asset, so it becomes the placeholder too, as in history.
      if (Object.values(safe).includes(ANF_PRICE_HISTORY_ASSISTANT) && typeof safe.text === 'string'
        && safe.text !== ANF_PRICE_HISTORY_ASSISTANT) {
        safe.text = ANF_PRICE_HISTORY_USER;
      }
      void append({ t: new Date().toISOString(), event, ...safe }).catch(() => {});
    } catch { /* never breaks AnF */ }
  };
}
