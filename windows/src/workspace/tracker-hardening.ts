/**
 * Tracker-hardening checklist (pure core). Five manual steps that make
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

export interface TrackerStep {
  id: string;
  title: string;
  doIt: string;
  limit: string;
}

export const TRACKER_LIMITS =
  'Manual checklist only — AnF changes no setting and sends nothing. ' +
  'These steps make tracking harder; they do not stop it. Signed-in ' +
  'activity, server-side event sharing, and fingerprinting can still ' +
  'link you. Ticks are stored only in this install. Beyond these five: Google My Ad Center, location permissions/history, Global Privacy Control, separate browser profiles, and data-broker opt-outs each cut another link.';

export const TRACKER_STEPS: readonly TrackerStep[] = [
  {
    id: 'browser',
    title: 'Browse with tracker blocking on',
    doIt: 'Use a browser with built-in tracker blocking (for example Brave Shields or the DuckDuckGo browser), or add a content blocker such as uBlock Origin where your browser supports it. Confirm blocking is on for the sites you use.',
    limit: 'Blocks many in-browser pixels, including Meta Pixel requests. It cannot stop a site sharing events server-to-server, and it does not hide what you do while signed in.',
  },
  {
    id: 'meta-activity',
    title: 'Tell Meta not to use activity from other businesses',
    doIt: 'In Instagram or Facebook: profile/menu → Accounts Center (or Meta Account) → Your information and permissions → Activity from other businesses → choose “Don’t allow us to use this activity to show you relevant content” → Confirm. Menu names vary by app version and country. If your Facebook and Instagram accounts are not linked in one Accounts Center, repeat this in each account.',
    limit: 'This controls whether Meta uses activity other businesses send it to personalise ads, feed and AI responses. Businesses may still send that activity, and it does not delete data already received.',
  },
  {
    id: 'email-alias',
    title: 'Use a different email alias per service',
    doIt: 'For new sign-ups, use a unique relay address instead of your main email: Apple Hide My Email (needs iCloud+ for general use) or DuckDuckGo Email Protection (@duck.com, free). Keep a note of which alias belongs to which service.',
    limit: 'Breaks easy email-based correlation across services. It does not hide your IP address, device, payment details, or accounts you already created with your main email.',
  },
  {
    id: 'phone-tracking',
    title: 'Turn off cross-app tracking on the phone',
    doIt: 'iPhone: Settings → Privacy & Security → Tracking → turn off “Allow Apps to Request to Track”, and choose “Ask Apps to Stop Tracking” if offered. Android: search Settings for “Ads”, then Delete advertising ID (paths vary by maker; before Android 12, turn off ad personalization instead).',
    limit: 'Makes the system advertising identifier unavailable to apps that ask, for cross-company tracking; fingerprinting, location and same-company identifiers remain. It does not stop an app collecting data inside itself, and ads still appear.',
  },
  {
    id: 'cookies',
    title: 'Reject non-essential cookies by habit',
    doIt: 'On cookie banners choose “Reject all”, “Only required cookies”, or the most private option offered — not “Accept all”. If only a settings link is offered, open it and leave optional categories off.',
    limit: 'Refuses consent for optional tracking cookies. It does not stop fingerprinting, first-party analytics, or tracking inside accounts you are signed into.',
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

export function trackerReceipt(state: TrackerState, date: string): string {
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
  }
  lines.push('');
  lines.push(
    p.next
      ? `Next step to revisit: ${p.next.title} (${clean[p.next.id]}).`
      : p.done === p.total ? 'All five steps done. Re-check after app updates — menus and defaults change.' : 'No pending steps, but skipped steps above are not done — revisit them when ready.',
  );
  lines.push('No setting was changed by AnF; each tick records a step the user did themselves.');
  return lines.join('\n');
}
