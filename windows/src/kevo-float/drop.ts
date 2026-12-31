/**
 * File drop handling for Kevo float pill (H.5).
 * Uses the HTML5 drop bridge `onDragDrop` in `windows/src/core/bridge.ts`.
 * - Books/documents/archives/images/audio are parsed locally first and
 *   the pill shows the real receipt; nothing is claimed imported before
 *   parsing succeeds. PDF/PNG/JPG keep the native OCR reader, so a
 *   scanned file is honestly "saved locally" rather than refused.
 * - Unsupported/parked types get an honest refusal (no ingest).
 * - Oversize files (> 200 MB) are refused (no ingest).
 * - Files are copied, never moved; several files queue one by one, each
 *   with its own receipt, and one bad file never blocks the rest.
 */
import type { DragDropPayload, DroppedFile } from '../core/bridge';
import {
  parseDocument, receiptLine, PARKED_EXTS, type ParsedDocument,
} from '../../../shared/domain/document-intake';

export const MAX_DROP_BYTES = 200 * 1024 * 1024; // 200 MB

export type FileCategory =
  | 'markdown_text' | 'document' | 'audio' | 'image' | 'archive' | 'unsupported';

export function categorizeFile(name: string): FileCategory {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (['md', 'markdown', 'txt'].includes(ext)) return 'markdown_text';
  if (['pdf', 'mobi', 'azw3', 'azw', 'prc', 'epub', 'rtf', 'fb2', 'docx',
    'odt', 'html', 'htm', 'cbz', 'djvu'].includes(ext)) return 'document';
  if (ext === 'zip') return 'archive';
  if (['m4b', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'aac', 'webm'].includes(ext)) {
    return 'audio';
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image';
  return 'unsupported';
}

export interface PillDropFile {
  name: string;
  size?: number;
  ingest: () => Promise<DroppedFile>;
  bytes?: () => Promise<Uint8Array>;
}

export interface FileDropHandlerOptions {
  showMessage: (msg: string) => void;
  importVault?: (file: DroppedFile) => Promise<unknown>;
  importEpub?: (file: DroppedFile) => Promise<unknown>;
  importDocument?: (file: DroppedFile) => Promise<unknown>;
  importAudio?: (file: DroppedFile) => Promise<unknown>;
  /** Parse locally for the receipt; defaults to the shared intake. */
  parseFile?: (name: string, bytes: Uint8Array) => Promise<ParsedDocument>;
  maxSize?: number;
}

export async function handlePillDrop(
  payload: DragDropPayload,
  options: FileDropHandlerOptions
): Promise<void> {
  if (payload.type !== 'drop' || !payload.file) return;
  // Several files at once: take them one by one, each with its own receipt.
  if (payload.files && payload.files.length > 1) {
    for (const entry of payload.files) {
      await handlePillDrop({ type: 'drop', file: entry }, options);
    }
    return;
  }

  const file = payload.file as PillDropFile;
  const maxSize = options.maxSize ?? MAX_DROP_BYTES;
  if (typeof file.size === 'number' && file.size > maxSize) {
    options.showMessage("File exceeds 200 MB limit.");
    return;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const category = categorizeFile(file.name);
  if (category === 'unsupported') {
    options.showMessage(PARKED_EXTS[ext]
      ? PARKED_EXTS[ext] + " aren't supported yet"
      : "I can't take that file yet");
    return;
  }

  try {
    // Parse before claiming anything. Native-OCR formats (PDF/PNG/JPG)
    // may not parse in the page; they are saved for the native reader
    // with honest wording instead of a fake receipt.
    let receipt = '';
    if (file.bytes) {
      try {
        const doc = await (options.parseFile ?? parseDocument)(file.name, await file.bytes());
        receipt = receiptLine(doc);
      } catch (err) {
        if (!['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) throw err;
        receipt = 'saved locally for the native reader (OCR for scanned pages)';
      }
    }
    const dropped = await file.ingest();
    if (dropped.size > maxSize) {
      options.showMessage("File exceeds 200 MB limit.");
      return;
    }
    if (category === 'markdown_text' && options.importVault) {
      await options.importVault(dropped);
      options.showMessage(`Saved ${dropped.name} to vault`);
    } else if (category === 'audio' && options.importAudio) {
      await options.importAudio(dropped);
      options.showMessage(receipt || `Saved ${dropped.name} locally`);
    } else {
      if (category === 'document' || category === 'archive' || category === 'image') {
        if (options.importDocument) await options.importDocument(dropped);
        else if (options.importEpub) await options.importEpub(dropped);
      }
      options.showMessage(receipt
        ? `Imported ${dropped.name} · ${receipt}`
        : `Saved ${dropped.name} locally — nothing uploaded`);
    }
  } catch (err) {
    options.showMessage(String(err).replace(/^Error:\s*/, ''));
  }
}
