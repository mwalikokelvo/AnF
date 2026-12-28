/**
 * Tracker-hardening checklist (pure core). Six steps that make
 * cross-site tracking harder; AnF changes no account or phone setting,
 * sends nothing, and never claims tracking is stopped. The user does
 * each step in the named app themselves and ticks it here. State is
 * local to this install only.
 *
 * Honesty rules baked into the copy:
 * - Meta's "Activity from other businesses" controls whether Meta USES
 *   activity businesses send it; businesses may still send it.
 * - A tracker-blocking browser cannot stop server-side event sharing.
 * - Email aliases break email correlation only, not other identifiers.
 * - Rejecting cookies does not stop fingerprinting or signed-in tracking.
 */
export type StepStatus = 'pending' | 'done' | 'skipped';

export interface TrackerAction { label: string; url: string; }
export type VerifyMode = 'detected' | 'manual' | 'mixed';
export interface TrackerStep {
  id: string;
  title: string;
  doIt: string;
  limit: string;
  /** Deep links to the exact settings page. Opening one sends the user
   * to that service's own page; AnF changes nothing there. */
  actions: readonly TrackerAction[];
  verify: VerifyMode;
  verifyNote: string;
}

export const TRACKER_LIMITS =
  'AnF changes no account setting and sends nothing. Buttons open the service’s own settings page in your browser; you flip the switch there yourself. Local checks below run on this device only. ' +
  'These steps make tracking harder; they do not stop it. Signed-in ' +
  'activity, server-side event sharing, and fingerprinting can still ' +
  'link you. Ticks are stored only in this install. Beyond these six: location permissions/history, separate browser profiles, and data-broker opt-outs each cut another link.';

export const TRACKER_STEPS: readonly TrackerStep[] = [
  {
    id: 'browser',
    title: 'Browse with tracker blocking on',
    doIt: 'Use a browser with built-in tracker blocking (for example Brave Shields or the DuckDuckGo browser), or add a content blocker such as uBlock Origin where your browser supports it. Confirm blocking is on for the sites you use.',
    limit: 'Blocks many in-browser pixels, including Meta Pixel requests. It cannot stop a site sharing events server-to-server, and it does not hide what you do while signed in.',
    actions: [{ label: 'Open Brave Shields help', url: 'https://support.brave.com/hc/en-us/articles/360023646212-What-is-Shields' }, { label: 'Get uBlock Origin', url: 'https://ublockorigin.com/' }],
    verify: 'mixed',
    verifyNote: 'Local check can detect Brave and the Global Privacy Control signal in this webview; whether blocking is on in your everyday browser is manual.',
  },
  {
    id: 'meta-activity',
    title: 'Tell Meta not to use activity from other businesses',
    doIt: 'In Instagram or Facebook: profile/menu → Accounts Center (or Meta Account) → Your information and permissions → Activity from other businesses → choose “Don’t allow us to use this activity to show you relevant content” → Confirm. Menu names vary by app version and country. If your Facebook and Instagram accounts are not linked in one Accounts Center, repeat this in each account.',
    limit: 'This controls whether Meta uses activity other businesses send it to personalise ads, feed and AI responses. Businesses may still send that activity, and it does not delete data already received.',
    actions: [
      { label: 'Open Meta Accounts Center — Your information and permissions', url: 'https://accountscenter.facebook.com/info_and_permissions' },
      { label: 'Open Meta Ad preferences', url: 'https://accountscenter.facebook.com/ad_preferences' },
      { label: 'Open Facebook settings', url: 'https://www.facebook.com/settings' },
      { label: 'Open Instagram Accounts Center', url: 'https://accountscenter.instagram.com/' },
    ],
    verify: 'manual',
    verifyNote: 'Manual: Meta gives AnF no way to read this setting. The button lands on the exact page; you choose “Don’t allow” there and tick here.',
  },
  {
    id: 'email-alias',
    title: 'Use a different email alias per service',
    doIt: 'For new sign-ups, use a unique relay address instead of your main email: Apple Hide My Email (needs iCloud+ for general use) or DuckDuckGo Email Protection (@duck.com, free). Keep a note of which alias belongs to which service.',
    limit: 'Breaks easy email-based correlation across services. It does not hide your IP address, device, payment details, or accounts you already created with your main email.',
    actions: [{ label: 'Open DuckDuckGo Email Protection', url: 'https://duckduckgo.com/email/' }, { label: 'Open Apple Hide My Email help', url: 'https://support.apple.com/en-us/105078' }],
    verify: 'manual',
    verifyNote: 'Manual: AnF cannot see which aliases you created.',
  },
  {
    id: 'phone-tracking',
    title: 'Turn off cross-app tracking on the phone',
    doIt: 'iPhone: Settings → Privacy & Security → Tracking → turn off “Allow Apps to Request to Track”, and choose “Ask Apps to Stop Tracking” if offered. Android: search Settings for “Ads”, then Delete advertising ID (paths vary by maker; before Android 12, turn off ad personalization instead).',
    limit: 'Makes the system advertising identifier unavailable to apps that ask, for cross-company tracking; fingerprinting, location and same-company identifiers remain. It does not stop an app collecting data inside itself, and ads still appear.',
    actions: [{ label: 'Open Google Ads privacy help (Android path)', url: 'https://support.google.com/android/answer/12461628' }],
    verify: 'manual',
    verifyNote: 'Manual: no native bridge in this build can read the advertising ID, and AnF must not collect it. Android: Settings → search “Ads” → Delete advertising ID (Samsung: Security and privacy → More privacy settings → Ads). Intent for Android builds: android.settings.PRIVACY_SETTINGS, then Ads. iPhone path is in the step text.',
  },
  {
    id: 'cookies',
    title: 'Reject non-essential cookies by habit',
    doIt: 'On cookie banners choose “Reject all”, “Only required cookies”, or the most private option offered — not “Accept all”. If only a settings link is offered, open it and leave optional categories off.',
    limit: 'Refuses consent for optional tracking cookies. It does not stop fingerprinting, first-party analytics, or tracking inside accounts you are signed into.',
    actions: [],
    verify: 'mixed',
    verifyNote: 'Local check tests whether this webview accepts a first-party cookie and whether GPC/DNT signals are sent; banner choices on websites stay manual.',
  },
  {
    id: 'google-ads',
    title: 'Turn off Google personalized ads',
    doIt: 'Open Google My Ad Center, sign in with the account you use, and turn Personalized ads off. Repeat for each Google account you use. You flip the switch on Google’s page; AnF changes nothing.',
    limit: 'Stops Google using saved account activity to personalize ads on Google services. Ads still appear (contextual), and partner sites/apps are not covered.',
    actions: [{ label: 'Open Google My Ad Center', url: 'https://myadcenter.google.com/' }, { label: 'Open Google Ad Settings (signed-out)', url: 'https://adssettings.google.com/' }],
    verify: 'manual',
    verifyNote: 'Manual: Google gives AnF no way to read this toggle.',
  },
];

export type TrackerState = Record<string, StepStatus>;

export function initialTrackerState(): TrackerState {
  return Object.fromEntries(TRACKER_STEPS.map((s) => [s.id, 'pending' as StepStatus]));
}

/** Unknown ids and unknown statuses are dropped, never trusted. */
export function sanitizeTrackerState(raw: unknown): TrackerState {
  const state = initialTrackerState();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const step of TRACKER_STEPS) {
      const value = (raw as Record<string, unknown>)[step.id];
      if (value === 'done' || value === 'skipped' || value === 'pending') {
        state[step.id] = value;
      }
    }
  }
  return state;
}

export function setStepStatus(
  state: TrackerState,
  id: string,
  status: StepStatus,
): { ok: boolean; state: TrackerState; reason: string } {
  const step = TRACKER_STEPS.find((s) => s.id === id);
  if (!step) return { ok: false, state, reason: `Unknown step: ${id}` };
  if (status !== 'done' && status !== 'skipped' && status !== 'pending') {
    return { ok: false, state, reason: `Unknown status: ${String(status)}` };
  }
  return {
    ok: true,
    state: { ...sanitizeTrackerState(state), [id]: status },
    reason: `${step.title}: ${status}.`,
  };
}

export function trackerProgress(state: TrackerState): {
  done: number;
  skipped: number;
  pending: number;
  total: number;
  next: TrackerStep | null;
} {
  const clean = sanitizeTrackerState(state);
  const done = TRACKER_STEPS.filter((s) => clean[s.id] === 'done').length;
  const skipped = TRACKER_STEPS.filter((s) => clean[s.id] === 'skipped').length;
  const next = TRACKER_STEPS.find((s) => clean[s.id] === 'pending')
    ?? TRACKER_STEPS.find((s) => clean[s.id] === 'skipped') ?? null;
  return { done, skipped, pending: TRACKER_STEPS.length - done - skipped, total: TRACKER_STEPS.length, next };
}

export function trackerReceipt(state: TrackerState, date: string, findings: readonly SignalFinding[] = []): string {
  const clean = sanitizeTrackerState(state);
  const p = trackerProgress(clean);
  const lines = [
    `## Tracker-hardening checklist — ${date}`,
    '',
    TRACKER_LIMITS,
    '',
    `Done: ${p.done}/${p.total} · skipped: ${p.skipped} · pending: ${p.pending}`,
    '',
  ];
  for (const step of TRACKER_STEPS) {
    const mark = clean[step.id] === 'done' ? '[x]' : clean[step.id] === 'skipped' ? '[-]' : '[ ]';
    lines.push(`- ${mark} ${step.title} (${clean[step.id]})`);
    lines.push(`  Limit: ${step.limit}`);
    lines.push(`  Verify: ${step.verify} — ${step.verifyNote}`);
    for (const a of step.actions) lines.push(`  Open: ${a.label} — ${a.url}`);
    for (const fd of findings.filter((x) => x.stepId === step.id)) lines.push(`  Local check [${fd.state}] ${fd.label}: ${fd.detail}`);
  }
  lines.push('');
  lines.push(
    p.next
      ? `Next step to revisit: ${p.next.title} (${clean[p.next.id]}).${p.skipped ? ' skipped steps above are not done.' : ''}`
      : p.done === p.total ? 'All six steps done. Re-check after app updates — menus and defaults change.' : 'No pending steps, but skipped steps above are not done — revisit them when ready.',
  );
  lines.push('No account setting was changed by AnF; buttons open the service’s own page and each tick records a step the user did themselves. Local checks ran on-device; nothing was sent.');
  return lines.join('\n');
}

export interface LocalSignals {
  globalPrivacyControl: boolean | null;
  doNotTrack: string | null;
  cookieEnabled: boolean | null;
  firstPartyCookie: boolean | null;
  brave: boolean | null;
}
export interface SignalFinding {
  id: string; stepId: string; label: string;
  state: 'detected-on' | 'detected-off' | 'unavailable';
  detail: string;
}
/** Pure evaluation of signals the panel read locally. Nothing is sent. */
export function evaluateLocalSignals(sig: LocalSignals): SignalFinding[] {
  const f: SignalFinding[] = [];
  f.push(sig.globalPrivacyControl === null
    ? { id: 'gpc', stepId: 'browser', label: 'Global Privacy Control', state: 'unavailable', detail: 'This webview does not expose navigator.globalPrivacyControl; check in your everyday browser (Brave/Firefox send GPC when enabled).' }
    : { id: 'gpc', stepId: 'browser', label: 'Global Privacy Control', state: sig.globalPrivacyControl ? 'detected-on' : 'detected-off', detail: sig.globalPrivacyControl ? 'GPC signal is on in this webview — sites that honour it must treat it as a do-not-sell/share request.' : 'GPC signal is off in this webview. Turn it on in your browser privacy settings where offered.' });
  f.push(sig.brave === null
    ? { id: 'brave', stepId: 'browser', label: 'Brave browser', state: 'unavailable', detail: 'Brave detection not exposed here; manual.' }
    : { id: 'brave', stepId: 'browser', label: 'Brave browser', state: sig.brave ? 'detected-on' : 'detected-off', detail: sig.brave ? 'Running in Brave — confirm Shields are up for sites you use.' : 'Not Brave. Confirm your blocker is on in the browser you use.' });
  f.push(sig.doNotTrack === null
    ? { id: 'dnt', stepId: 'cookies', label: 'Do Not Track', state: 'unavailable', detail: 'DNT not exposed; most sites ignore DNT anyway — GPC is the signal with legal weight.' }
    : { id: 'dnt', stepId: 'cookies', label: 'Do Not Track', state: sig.doNotTrack === '1' ? 'detected-on' : 'detected-off', detail: `navigator.doNotTrack = ${sig.doNotTrack}. Most sites ignore DNT; GPC matters more.` });
  f.push(sig.firstPartyCookie === null || sig.cookieEnabled === null
    ? { id: 'cookie', stepId: 'cookies', label: 'First-party cookie test', state: 'unavailable', detail: 'Cookie test could not run here.' }
    : { id: 'cookie', stepId: 'cookies', label: 'First-party cookie test', state: sig.firstPartyCookie ? 'detected-on' : 'detected-off', detail: sig.firstPartyCookie ? 'This webview accepted and read back a test cookie (then deleted it). That says nothing about third-party cookies in your browser — banner choices stay manual.' : 'Test cookie was refused/read-back failed in this webview.' });
  return f;
}
