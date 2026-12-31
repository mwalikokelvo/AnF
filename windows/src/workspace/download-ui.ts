// Shared one-tap in-app download UI (user, Dec 28, 2026): one click starts
// the download inside AnF — never a reroute to Hugging Face or a browser —
// with a real progress bar, Pause (partial kept), Resume, size and licence
// shown before the tap, and SHA-256 verification before anything activates.
import {h} from '../views/dom';
import {publishAmbient} from '../notch/ambient-producer';

export interface DownloadBar {
  root: HTMLElement;
  /** done/total bytes; total 0 hides the bar. */
  set(done: number, total: number): void;
  hide(): void;
}

export function downloadBar(label: string): DownloadBar {
  const bar = h('progress', {'aria-label': label, max: 100, value: 0, hidden: true,
    style: 'width:100%;height:10px;margin:6px 0'}) as HTMLProgressElement;
  let lastPct = -1;
  return {
    root: bar,
    set(done, total) {
      if (!(total > 0)) { bar.hidden = true; return; }
      bar.hidden = false;
      bar.value = Math.min(100, Math.floor((done / total) * 100));
      if (bar.value !== lastPct) { // pill hears whole-percent steps only
        lastPct = bar.value;
        publishAmbient({kind: 'download', label: `${label.replace(/ progress$/, '')}… ${bar.value}%`, progress: bar.value / 100});
      }
    },
    hide() {
      bar.hidden = true;
      if (lastPct >= 0) { lastPct = -1; publishAmbient({kind: 'clear', of: 'download'}); }
    },
  };
}

/** "2.91 GB" / "81 MB" — the size a person agrees to before tapping. */
export function downloadSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}
