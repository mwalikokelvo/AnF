/**
 * Kevo Clipboard Assistant
 * Voice-driven read and write of the system clipboard.
 * Uses the browser/Tauri clipboard APIs where available; falls back to localStorage for tests.
 *
 * Trigger: "what's on my clipboard", "read the clipboard", "copy [text] to the clipboard".
 * Inputs: optional text to copy.
 * Outputs: spoken confirmation or the clipboard contents.
 * Failure modes: permission denied, empty clipboard, no clipboard API.
 */

export interface ClipboardAdapter {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

const memoryClipboard: { text: string } = { text: '' };

export const memoryClipboardAdapter: ClipboardAdapter = {
  async readText() {
    return memoryClipboard.text;
  },
  async writeText(text: string) {
    memoryClipboard.text = text;
  },
};

let adapter: ClipboardAdapter = memoryClipboardAdapter;

export function setClipboardAdapter(a: ClipboardAdapter) {
  adapter = a;
}

export async function readClipboard(): Promise<string> {
  try {
    return await adapter.readText();
  } catch {
    return '';
  }
}

export async function writeClipboard(text: string): Promise<boolean> {
  if (!text || typeof text !== 'string') return false;
  try {
    await adapter.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function formatClipboardReply(text: string): string {
  if (!text || !text.trim()) return 'Your clipboard is empty.';
  const snippet = text.length > 200 ? text.slice(0, 197) + '…' : text;
  return `On your clipboard: ${snippet}`;
}
