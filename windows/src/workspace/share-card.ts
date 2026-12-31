/**
 * Shareable cards (quote cards, listening recap / year-in-review): drawn
 * locally on a canvas, then shared through the OS share sheet when the
 * device offers one, otherwise downloaded as a PNG. Nothing is uploaded.
 */
import { wrapCardText } from './radar-core';

export interface ShareCard {
  eyebrow: string;
  title: string;
  lines: string[];
  footer: string;
  fileName: string;
}

export function drawShareCard(card: ShareCard): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot draw a share card.');
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, '#0d2b1f'); grad.addColorStop(1, '#1c4a34');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1080);
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, 984, 984);
  ctx.fillStyle = '#c9a45c';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.fillText(card.eyebrow.toUpperCase().slice(0, 40), 96, 150);
  ctx.fillStyle = '#f5efe2';
  const titleLines = wrapCardText(card.title, 24, 6);
  const titleSize = titleLines.length <= 3 ? 64 : 46;
  ctx.font = '700 ' + titleSize + 'px system-ui, sans-serif';
  let y = 250;
  for (const line of titleLines) { ctx.fillText(line, 96, y); y += titleSize + 14; }
  ctx.font = '400 42px system-ui, sans-serif';
  ctx.fillStyle = '#e8dfca';
  y += 30;
  for (const raw of card.lines.slice(0, 6)) {
    for (const line of wrapCardText(raw, 34, 2)) {
      if (y > 920) break;
      ctx.fillText(line, 96, y); y += 58;
    }
    y += 14;
  }
  ctx.fillStyle = '#c9a45c';
  ctx.font = '600 32px system-ui, sans-serif';
  ctx.fillText(card.footer.slice(0, 48), 96, 980);
  return canvas;
}

/** Share the card PNG, or download it when no share sheet exists.
 * Returns how it left the app so the caller can report honestly. */
export async function shareCardPng(card: ShareCard): Promise<'shared' | 'downloaded'> {
  const canvas = drawShareCard(card);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The share card image could not be created.');
  const file = new File([blob], card.fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], title: card.title });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = card.fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}
