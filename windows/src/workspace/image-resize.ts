import { h } from '../views/dom';

export const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_PIXELS = 12000000;
const MAX_EDGE = 4096;
type ImageKind = 'image/png' | 'image/jpeg';
type Dimensions = { width: number; height: number };

function validSize(width: number, height: number): Dimensions {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      width > 12000 || height > 12000 || width * height > MAX_PIXELS) throw Error('Image dimensions exceed the local limit (12 megapixels).');
  return { width, height };
}

/** Check byte signature and dimensions before asking the browser to decode. */
export function inspectImage(bytes: Uint8Array): Dimensions & { type: ImageKind } {
  if (bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES) throw Error('Choose a PNG or JPEG up to 16 MiB.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if ([137,80,78,71,13,10,26,10].every((value, i) => bytes[i] === value)) {
    let dimensions: Dimensions | undefined;
    let seenData = false;
    for (let at = 8; at + 12 <= bytes.length;) {
      const size = view.getUint32(at);
      const tag = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
      if (size > bytes.length - at - 12) break;
      if (at === 8) {
        if (tag !== 'IHDR' || size !== 13) break;
        dimensions = validSize(view.getUint32(at + 8), view.getUint32(at + 12));
      } else if (tag === 'IHDR') break;
      if (tag === 'acTL' || tag === 'fcTL' || tag === 'fdAT') throw Error('Animated PNG is not supported.');
      if (tag === 'IDAT') seenData = true;
      if (tag === 'IEND' && dimensions && seenData && size === 0 && at + 12 === bytes.length) return { ...dimensions, type: 'image/png' };
      at += size + 12;
    }
    throw Error('Malformed PNG.');
  }
  if (bytes[0] === 255 && bytes[1] === 216) {
    let dimensions: Dimensions | undefined;
    for (let at = 2; at < bytes.length;) {
      if (bytes[at++] !== 255) break;
      while (at < bytes.length && bytes[at] === 255) at++;
      const marker = bytes[at++];
      if (marker === 217 || marker === 0 || marker === 216 || (marker >= 208 && marker <= 215) || at + 2 > bytes.length) break;
      const size = view.getUint16(at);
      if (size < 2 || size > bytes.length - at) break;
      // Only ordinary baseline/extended/progressive still JPEG.
      if (marker === 192 || marker === 193 || marker === 194) {
        if (dimensions || size < 8 || bytes[at + 2] !== 8) break;
        dimensions = validSize(view.getUint16(at + 5), view.getUint16(at + 3));
      }
      if (marker === 226 && String.fromCharCode(...bytes.subarray(at + 2, at + 6)) === 'MPF\0') throw Error('Multi-picture JPEG is not supported.');
      if (marker === 218 && dimensions && bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) return { ...dimensions, type: 'image/jpeg' };
      at += size;
    }
    throw Error('Malformed or unsupported JPEG.');
  }
  throw Error('Choose a still PNG or JPEG file.');
}

export function fitImage(width: number, height: number, edge: number): Dimensions {
  validSize(width, height);
  if (!Number.isInteger(edge) || edge < 1 || edge > MAX_EDGE) throw Error('Enter a maximum edge from 1 to 4096 pixels.');
  const ratio = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export function openImageResize(host: HTMLElement, restoreFocus: () => void): void {
  const dialog = h('dialog', { class: 'music-dialog writing-image-resize', 'aria-label': 'Resize image copy' });
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', 'aria-label': 'Local PNG or JPEG' });
  const edge = h('input', { type: 'number', min: 1, max: MAX_EDGE, step: 1, value: 1600, 'aria-label': 'Maximum edge (pixels)' });
  const format = h('select', { 'aria-label': 'Output format' }, h('option', { value: 'image/png', text: 'PNG (preserve transparency)' }), h('option', { value: 'image/jpeg', text: 'JPEG (white background)' }));
  const preview = h('img', { alt: 'Resized image preview', hidden: true });
  const status = h('p', { class: 'hint', role: 'status', text: 'Choose a local image.' });
  const prepare = h('button', { type: 'button', text: 'Prepare preview', disabled: true });
  const save = h('button', { type: 'button', text: 'Save copy', class: 'primary', disabled: true });
  let url: string | undefined;
  let extension = 'png';
  let revision = 0;
  let busy = false;
  function invalidate() {
    revision++;
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    preview.removeAttribute('src');
    preview.hidden = true;
    save.disabled = true;
    prepare.disabled = busy || !file.files?.[0];
    status.textContent = file.files?.[0] ? 'Prepare a new preview.' : 'Choose a local image.';
  }
  file.addEventListener('change', invalidate);
  edge.addEventListener('input', invalidate);
  format.addEventListener('change', invalidate);
  prepare.addEventListener('click', async () => {
    if (routeLost(lifecycle.takeRecords())) dispose(false);
    if (disposed || busy || !dialog.open || !dialog.isConnected || !host.getClientRects().length) return;
    const source = file.files?.[0];
    if (!source) return;
    invalidate();
    const current = revision;
    const limit = edge.valueAsNumber;
    const kind = format.value as ImageKind;
    const active = () => {
      if (routeLost(lifecycle.takeRecords())) dispose(false);
      return !disposed && dialog.open && dialog.isConnected && host.getClientRects().length > 0 && revision === current;
    };
    busy = true;
    prepare.disabled = true;
    status.textContent = 'Preparing locally…';
    let bitmap: ImageBitmap | undefined;
    let canvas: HTMLCanvasElement | undefined;
    try {
      if (source.size > MAX_IMAGE_BYTES || !source.size) throw Error('Choose a PNG or JPEG up to 16 MiB.');
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EDGE) throw Error('Enter a maximum edge from 1 to 4096 pixels.');
      if (kind !== 'image/png' && kind !== 'image/jpeg') throw Error('Choose PNG or JPEG.');
      const inspection = inspectImage(new Uint8Array(await source.arrayBuffer()));
      if (!active()) return;
      bitmap = await createImageBitmap(new Blob([source], { type: inspection.type }), { imageOrientation: 'from-image' });
      if (!active()) return;
      const { width, height } = bitmap;
      if (!((width === inspection.width && height === inspection.height) || (width === inspection.height && height === inspection.width))) throw Error('Decoded dimensions do not match the file.');
      const target = fitImage(width, height, limit);
      canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Image conversion is unavailable here.');
      if (kind === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, target.width, target.height);
      }
      ctx.drawImage(bitmap, 0, 0, target.width, target.height);
      const output = await new Promise<Blob | null>(resolve => canvas!.toBlob(resolve, kind, 0.9));
      if (!active()) return;
      if (!output || output.type !== kind || !output.size || output.size > MAX_IMAGE_BYTES) throw Error('Could not encode a copy within the local limit.');
      url = URL.createObjectURL(output);
      extension = kind === 'image/jpeg' ? 'jpg' : 'png';
      preview.src = url;
      preview.hidden = false;
      save.disabled = false;
      status.textContent = `${width} × ${height} → ${target.width} × ${target.height} pixels · ${Math.ceil(output.size / 1024)} KiB`;
    } catch (error) {
      if (active()) status.textContent = error instanceof Error && /^(Choose|Enter|Animated|Multi-picture|Malformed|Image dimensions|Decoded dimensions|Image conversion|Could not encode)/.test(error.message)
        ? error.message : 'Could not decode or convert this image.';
    } finally {
      bitmap?.close();
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      busy = false;
      if (dialog.open) prepare.disabled = !file.files?.[0];
    }
  });
  save.addEventListener('click', () => {
    if (routeLost(lifecycle.takeRecords())) dispose(false);
    if (!url || save.disabled || !dialog.open || !dialog.isConnected || !host.getClientRects().length) return;
    const anchor = h('a', { href: url, download: `image-copy.${extension}` });
    dialog.append(anchor);
    try { anchor.click(); status.textContent = 'Download requested. Check your downloads for the copy.'; }
    catch { status.textContent = 'Could not request the download.'; }
    finally { anchor.remove(); }
  });
  // A workspace route can remove or hide the writer without a dialog close event.
  // Observe only while this scratch is open; do not retain a detached file or URL.
  let disposed = false;
  const dispose = (focus: boolean) => {
    if (disposed) return;
    disposed = true;
    lifecycle.disconnect();
    document.removeEventListener('anf-view-changed', leaveView);
    file.value = '';
    invalidate();
    if (dialog.open) dialog.close();
    dialog.remove();
    if (focus && host.isConnected && host.getClientRects().length) restoreFocus();
  };
  const routeLost = (records: MutationRecord[]) => !dialog.isConnected || !host.isConnected ||
    records.some(record => Array.from(record.removedNodes).some(node =>
      node === host || node === dialog || node.contains(host) || node.contains(dialog))) ||
    (records.some(record => record.type === 'attributes' && (record.target as Element).contains(host)) &&
      !host.getClientRects().length);
  const lifecycle = new MutationObserver(records => { if (routeLost(records)) dispose(false); });
  const leaveView = () => dispose(false);
  dialog.addEventListener('close', () => dispose(true));
  dialog.append(h('h3', { text: 'Resize image copy' }),
    h('p', { class: 'hint', text: 'Local still PNG or JPEG only (16 MiB, 12 megapixels). Never enlarges. Re-encoding may change colour, detail and metadata; print DPI is not preserved. Your original stays unchanged.' }),
    h('label', {}, 'Choose an image', file),
    h('label', {}, 'Maximum edge (pixels)', edge),
    h('label', {}, 'Output format', format),
    prepare, status, preview, save, h('button', { type: 'button', text: 'Close', onclick: () => dialog.close() }));
  host.append(dialog);
  dialog.showModal();
  lifecycle.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('anf-view-changed', leaveView);
}
