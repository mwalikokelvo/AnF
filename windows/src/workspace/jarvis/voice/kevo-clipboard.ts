/**
 * Clipboard read/write by voice: "copy X to the clipboard", "what's on the
 * clipboard", "read the clipboard", "paste from the clipboard".
 *
 * The default adapter is the real `navigator.clipboard` — the same API the
 * app UI already uses (music-hub, writing, main). There is no Tauri
 * clipboard command in this app, so no desktop fallback is invented: when
 * the browser exposes no clipboard API, or permission is refused, Kevo says
 * so honestly instead of pretending the copy worked.
 *
 * Canonical pick: `grok/kevo-clipboard-playlist-status` (`kevo-clipboard.ts`).
 * Reworked: that branch defaulted to an in-memory clipboard, so "copy X"
 * would never have reached the system clipboard. The adapter seam is kept
 * (tests inject the memory adapter; production uses the real one), and the
 * mock-based system-status module from the same branch was not used here.
 */
import { bareRequest } from './kevo-fun';

export interface ClipboardAdapter {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

/** In-memory clipboard: the test adapter, never the production default. */
export const memoryClipboardAdapter: ClipboardAdapter = (() => {
  let text = '';
  return {
    async readText() {
      return text;
    },
    async writeText(next: string) {
      text = next;
    },
  };
})();

/** Test override. Null means "use the real navigator.clipboard". */
let adapterOverride: ClipboardAdapter | null = null;

export function setClipboardAdapter(adapter: ClipboardAdapter | null): void {
  adapterOverride = adapter;
}

/** The real clipboard when the browser exposes it, else null. Resolved lazily at call time. */
function realClipboardAdapter(): ClipboardAdapter | null {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, any>) : undefined;
  const clipboard = nav?.clipboard;
  if (!clipboard || typeof clipboard.readText !== 'function' || typeof clipboard.writeText !== 'function') return null;
  return {
    readText: () => clipboard.readText(),
    writeText: (text: string) => clipboard.writeText(text),
  };
}

function currentAdapter(): ClipboardAdapter | null {
  return adapterOverride ?? realClipboardAdapter();
}

export type ClipboardFailure = 'unavailable' | 'denied';

/** Reads the clipboard. `denied` covers permission refusal and any read error — Kevo never guesses which. */
export async function readClipboard(): Promise<{ ok: true; text: string } | { ok: false; reason: ClipboardFailure }> {
  const adapter = currentAdapter();
  if (!adapter) return { ok: false, reason: 'unavailable' };
  try {
    return { ok: true, text: await adapter.readText() };
  } catch {
    return { ok: false, reason: 'denied' };
  }
}

/** Writes to the clipboard. Empty text is refused, not written as nothing. */
export async function writeClipboard(
  text: string,
): Promise<{ ok: true } | { ok: false; reason: ClipboardFailure | 'empty' }> {
  if (!text || !text.trim()) return { ok: false, reason: 'empty' };
  const adapter = currentAdapter();
  if (!adapter) return { ok: false, reason: 'unavailable' };
  try {
    await adapter.writeText(text);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'denied' };
  }
}

export type ClipboardRequest = { kind: 'read' } | { kind: 'write'; text: string };

/** Parses a clipboard request. Null for anything else — "copy that" with no clipboard mention is not one. */
export function parseClipboardRequest(lower: string): ClipboardRequest | null {
  const said = bareRequest(lower);
  let m = /^(?:copy|put|save) (.+) (?:to|on)(?: the)? clipboard$/.exec(said);
  if (m) {
    const text = m[1].trim();
    if (text) return { kind: 'write', text };
    return null;
  }
  if (
    /^(?:what(?:'s| is)(?: on)?(?: the| my)? clipboard|what(?:'s| is) on (?:the |my )?clipboard|read(?: the| my)? clipboard|paste(?: from)?(?: the)? clipboard|show(?: me)?(?: the| my)? clipboard)$/.test(
      said,
    )
  ) {
    return { kind: 'read' };
  }
  return null;
}

/** Spoken reply for clipboard contents: empty is named, long content is truncated honestly. */
export function formatClipboardReply(text: string): string {
  if (!text || !text.trim()) return 'Your clipboard is empty.';
  const snippet = text.length > 200 ? `${text.slice(0, 197)}…` : text;
  return `On your clipboard: ${snippet}`;
}

/** Spoken reply when a clipboard operation cannot run. */
export function formatClipboardFailure(reason: ClipboardFailure | 'empty'): string {
  if (reason === 'unavailable') return 'Clipboard access is not available on this device.';
  if (reason === 'empty') return 'Copy what? Tell me the text to put on the clipboard.';
  return 'I could not access the clipboard.';
}
