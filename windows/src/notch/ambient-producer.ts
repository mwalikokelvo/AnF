// Real producers publish ambient-island signals here. Same-window surfaces
// get a CustomEvent; other app windows get the Tauri event of the same name
// (downloads and calendar live in the workspace window, the pill in the
// island window). Publishing is fire-and-forget and never throws into the
// producer: a missing pill must not break a download or a booking.
export type AmbientSignal =
  | { kind: 'notification'; title: string; body?: string; id?: string }
  | { kind: 'download' | 'calendar' | 'mic'; label: string; progress?: number }
  | { kind: 'clear'; of: 'download' | 'calendar' | 'mic' | 'music' };

let seq = 0;
export function publishAmbient(signal: AmbientSignal): void {
  // One id per signal: the pill dedupes the same-window + cross-window copies.
  if (signal.kind === 'notification' && !signal.id) {
    signal = { ...signal, id: `amb-${Date.now()}-${++seq}` };
  }
  try {
    window.dispatchEvent(new CustomEvent('anf:ambient', { detail: signal }));
  } catch { /* no window (tests) */ }
  const internals = (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  if (!internals) return;
  void import('@tauri-apps/api/event')
    .then(({ emit }) => emit('anf-ambient', signal))
    .catch(() => { /* pill window absent: signal simply has nowhere to land */ });
}
