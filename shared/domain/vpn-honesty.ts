// Honest VPN status: this build has no signal that can see a VPN.
// The web view can really report online/offline (and sometimes a
// connection type) — that is shown as exactly that, never dressed up
// as VPN detection. Whether a VPN is on is a manual check by the
// user; their answer is stored on-device with its time and labelled
// self-reported, and it goes stale instead of pretending to be live.

export interface VpnSelfReport {
  state: 'on' | 'off';
  /** Epoch milliseconds when the user checked by hand. */
  at: number;
}

export interface VpnSignals {
  /** navigator.onLine, or null when unavailable. NOT a VPN signal. */
  online: boolean | null;
  /** navigator.connection.effectiveType when exposed, else ''. */
  effectiveType: string;
  selfReport: VpnSelfReport | null;
  now: number;
}

export const VPN_MANUAL_STEPS = [
  'Open your VPN app and read its own status line — connected or not, and to which place.',
  'If it says connected, check the system tray / status bar VPN icon agrees.',
  'Then tap the matching button below. AnF records your answer and the time; it cannot see the VPN itself.',
];

const STALE_MS = 24 * 60 * 60 * 1000;

export function vpnStatusLines(s: VpnSignals): string[] {
  const lines: string[] = [];
  lines.push(s.online === null
    ? 'Connection: this view cannot tell whether the device is online.'
    : s.online
      ? 'Connection: the device reports it is online. That says nothing about a VPN — a VPN can be on or off either way.'
      : 'Connection: the device reports it is offline, so no VPN tunnel can be carrying traffic right now.');
  if (s.effectiveType) {
    lines.push(`Connection type the browser exposes: ${s.effectiveType}. ` +
      'Still not a VPN signal.');
  }
  if (!s.selfReport) {
    lines.push('VPN: unknown — not checked by hand yet. AnF will not guess.');
  } else {
    const ageMs = Math.max(0, s.now - s.selfReport.at);
    const when = new Date(s.selfReport.at).toLocaleString();
    lines.push(ageMs > STALE_MS
      ? `VPN: you reported it ${s.selfReport.state} on ${when} — that is ` +
        'over a day old, so treat it as unknown and check again.'
      : `VPN: you reported it ${s.selfReport.state} at ${when} ` +
        '(self-reported, checked by hand — not detected by AnF).');
  }
  return lines;
}

export function parseVpnSelfReport(raw: string | null): VpnSelfReport | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<VpnSelfReport>;
    if ((value.state === 'on' || value.state === 'off') &&
        typeof value.at === 'number' && Number.isFinite(value.at)) {
      return {state: value.state, at: value.at};
    }
  } catch { /* corrupted storage reads as never checked */ }
  return null;
}
