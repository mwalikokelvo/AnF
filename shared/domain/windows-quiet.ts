// Windows Quiet: turn off what nags, watches, and lingers.
//
// Studied from a Dec 2026 short-form video ("three things Microsoft
// does not want you to disable") plus the same creator's adjacent
// hover-to-focus tip, comment-thread claims (debloat scripts, switch
// to Linux, toggles re-enabling after updates), and Microsoft's own
// documentation for the neighbouring toggles on the same Settings
// pages. Every row is labelled by source so nothing is presented as
// shown in the video when it was not.
//
// Original implementation: a guided checklist with exact Settings
// paths and deep links, an honest floor note (required diagnostic
// data cannot be turned off on Home/Pro), a drift check for toggles
// that flip back after updates, and an own-app audit so AnF itself
// keeps the same three promises (no recommendations, no telemetry,
// nothing running after close). AnF changes no Windows setting
// itself and runs no third-party debloat script: the user flips each
// toggle in Settings, then marks it here. State stays on this device.

export type QuietSource =
  | 'video-core'        // shown in the studied video
  | 'creator-adjacent'  // same creator, another video
  | 'primary-doc'       // neighbouring toggle in Microsoft docs
  | 'comment-claim';    // raised in comments, checked here

export type QuietGroup =
  | 'recommendations' | 'telemetry' | 'background' | 'accessibility' | 'strategy';

export interface QuietCheck {
  id: string;
  group: QuietGroup;
  title: string;
  source: QuietSource;
  /** Exact click path, in order. */
  path: string[];
  /** Settings deep link the user can paste/open; null when none exists. */
  deepLink: string | null;
  /** What turning it off actually does. */
  effect: string;
  /** Honest limit: what this does NOT do. */
  floor: string;
  reversible: boolean;
  /** 'off' = recommended off, 'choice' = user's call, 'info' = no toggle. */
  stance: 'off' | 'choice' | 'info';
}

export const QUIET_CHECKS: QuietCheck[] = [
  { id: 'start-tips', group: 'recommendations', source: 'video-core', stance: 'off',
    title: 'Start menu tips and app recommendations off',
    path: ['Win+I (Settings)', 'Personalization', 'Start',
      'Off: Show recommendations for tips, shortcuts, new apps, and more'],
    deepLink: 'ms-settings:personalization-start',
    effect: 'Start stops suggesting apps and tips you did not ask for.',
    floor: 'Recently added and most-used apps are separate toggles on the same page; this one only kills the recommendations.',
    reversible: true },
  { id: 'optional-diagnostic', group: 'telemetry', source: 'video-core', stance: 'off',
    title: 'Send optional diagnostic data off',
    path: ['Win+I (Settings)', 'Privacy & security', 'Diagnostics & feedback',
      'Diagnostic data', 'Off: Send optional diagnostic data'],
    deepLink: 'ms-settings:privacy-feedback',
    effect: 'Drops telemetry to the required minimum: no browsing/search terms from Microsoft browsers, no detailed app-use history, no fuller crash reports that can contain document fragments.',
    floor: 'Required diagnostic data cannot be turned off on Windows Home/Pro — anyone promising zero telemetry through Settings is overselling. Enterprise/Education/Server can set it to off by policy.',
    reversible: true },
  { id: 'edge-startup-boost', group: 'background', source: 'video-core', stance: 'off',
    title: 'Edge Startup boost off',
    path: ['Open Microsoft Edge', '… (Settings and more)', 'Settings',
      'System and performance', 'Off: Startup boost'],
    deepLink: 'edge://settings/system/manageSystem',
    effect: 'Edge stops pre-loading minimal processes at sign-in just to open faster.',
    floor: 'Edge opens a little slower. That is the whole trade.',
    reversible: true },
  { id: 'edge-background', group: 'background', source: 'video-core', stance: 'off',
    title: 'Edge background running after close off',
    path: ['Open Microsoft Edge', '… (Settings and more)', 'Settings',
      'System and performance',
      'Off: Continue running background extensions and apps when Microsoft Edge is closed'],
    deepLink: 'edge://settings/system/manageSystem',
    effect: 'Closing the last Edge window actually ends Edge; extensions stop running with no window open.',
    floor: 'Extensions that relied on running closed (mail notifiers and the like) only work while Edge is open.',
    reversible: true },
  { id: 'inking-typing', group: 'telemetry', source: 'primary-doc', stance: 'off',
    title: 'Improve inking and typing off',
    path: ['Win+I (Settings)', 'Privacy & security', 'Diagnostics & feedback',
      'Off: Improve inking and typing'],
    deepLink: 'ms-settings:privacy-feedback',
    effect: 'Microsoft stops using samples of your typing/handwriting to improve its services.',
    floor: 'On the same page as optional diagnostic data; the video did not show it, Microsoft docs list it beside it.',
    reversible: true },
  { id: 'personalized-offers', group: 'recommendations', source: 'primary-doc', stance: 'off',
    title: 'Personalized offers / tailored experiences off',
    path: ['Win+I (Settings)', 'Privacy & security', 'Recommendations & offers',
      'Off: Personalized offers (older builds: Diagnostics & feedback → Tailored experiences)'],
    deepLink: 'ms-settings:privacy',
    effect: 'Diagnostic signals stop being used to personalize tips, ads, and suggestions.',
    floor: 'Microsoft is explicit: this reduces targeting, not necessarily the number of ads. The Start toggle above cuts the Start ones.',
    reversible: true },
  { id: 'advertising-id', group: 'telemetry', source: 'primary-doc', stance: 'off',
    title: 'Advertising ID off',
    path: ['Win+I (Settings)', 'Privacy & security', 'Recommendations & offers',
      'Off: Let apps show me personalized ads by using my advertising ID'],
    deepLink: 'ms-settings:privacy',
    effect: 'Apps can no longer build a per-device ad profile from the Windows advertising ID.',
    floor: 'Apps can still track inside their own accounts; this removes the shared Windows identifier only.',
    reversible: true },
  { id: 'app-launch-tracking', group: 'telemetry', source: 'primary-doc', stance: 'choice',
    title: 'App launch tracking (Start ranking) — your call',
    path: ['Win+I (Settings)', 'Privacy & security', 'Recommendations & offers',
      'Off: Improve Start and search results / Let Windows track app launches'],
    deepLink: 'ms-settings:privacy',
    effect: 'Windows stops recording which apps you launch to rank most-used lists.',
    floor: 'Leave it on if you like the most-used list; it is local ranking fuel, listed here so the choice is yours, not hidden.',
    reversible: true },
  { id: 'delete-diagnostic', group: 'telemetry', source: 'primary-doc', stance: 'choice',
    title: 'Delete already-collected diagnostic data',
    path: ['Win+I (Settings)', 'Privacy & security', 'Diagnostics & feedback',
      'Delete diagnostic data', 'Delete'],
    deepLink: 'ms-settings:privacy-feedback',
    effect: 'Asks Microsoft to delete diagnostic data already collected from this device.',
    floor: 'Microsoft says deletion can take up to 30 days; it does not stop future required data.',
    reversible: false },
  { id: 'edge-startup-entry', group: 'background', source: 'primary-doc', stance: 'off',
    title: 'Edge in Windows Startup apps off',
    path: ['Win+I (Settings)', 'Apps', 'Startup', 'Off: Microsoft Edge'],
    deepLink: 'ms-settings:startupapps',
    effect: 'Windows stops launching Edge at sign-in through the startup list (separate from Startup boost).',
    floor: 'If Edge is absent from the list, nothing to do — that is already the quiet state.',
    reversible: true },
  { id: 'restartable-apps', group: 'background', source: 'primary-doc', stance: 'choice',
    title: 'Restartable apps at sign-in — your call',
    path: ['Win+I (Settings)', 'Accounts', 'Sign-in options',
      'Off: Automatically save my restartable apps and restart them when I sign in'],
    deepLink: 'ms-settings:signinoptions',
    effect: 'Apps (Edge included) stop reopening themselves after sign-in/restart.',
    floor: 'Convenient if you like your session restored; off if reopened windows surprise you.',
    reversible: true },
  { id: 'hover-focus', group: 'accessibility', source: 'creator-adjacent', stance: 'choice',
    title: 'Activate a window by hovering (fewer clicks)',
    path: ['Start', 'Type: Control Panel', 'Ease of Access',
      'Change how your mouse works',
      'On: Activate a window by hovering over it with the mouse', 'Apply'],
    deepLink: null,
    effect: 'Moving the cursor over a window brings it to the front without a click — the same creator\'s earlier tip.',
    floor: 'Many people find it annoying: windows switch when you only meant to pass over them. Try it, keep it only if it helps your hands.',
    reversible: true },
  { id: 'edge-uninstall', group: 'strategy', source: 'video-core', stance: 'info',
    title: 'Edge cannot be fully uninstalled — background-off is the lever',
    path: ['No Settings path removes Edge on current Windows'],
    deepLink: null,
    effect: 'The video\'s claim checks out in substance: Edge is a system component; forced removals are undone by updates. Turning off Startup boost + background running gets the quiet without the fight.',
    floor: 'You never have to use Edge as your browser; set your default browser in Settings → Apps → Default apps.',
    reversible: true },
  { id: 'debloat-scripts', group: 'strategy', source: 'comment-claim', stance: 'info',
    title: 'Third-party debloat scripts: read before running',
    path: ['No path — this is a caution, not a toggle'],
    deepLink: null,
    effect: 'Commenters pointed at all-in-one debloat tools. They can flip everything above at once, but a script that edits registry/services can also break updates, Store, or games, and you are trusting code you did not read.',
    floor: 'AnF runs no debloat script and never will silently. The checklist above is the same ground, one reversible toggle at a time.',
    reversible: true },
  { id: 'linux-switch', group: 'strategy', source: 'comment-claim', stance: 'info',
    title: 'Switching to Linux: the honest trade',
    path: ['No path — a decision, not a toggle'],
    deepLink: null,
    effect: 'Half the comments said switch OS. Linux does end this whole category of nagging/telemetry, and dual-boot or a spare drive keeps Windows for what needs it.',
    floor: 'Costs are real: some games (anti-cheat), some work/school software, and relearning. Quiet-Windows first; switch only if the remaining floor still bothers you.',
    reversible: true },
];

export type QuietMark = 'done' | 'skipped' | 'unknown';
export type QuietState = Record<string, QuietMark>;

export interface QuietProgress {
  done: number; skipped: number; unknown: number; total: number;
  /** Checks with stance 'off' not yet marked done — the real remaining work. */
  remainingOff: string[];
}

export function quietProgress(state: QuietState): QuietProgress {
  let done = 0, skipped = 0, unknown = 0;
  const remainingOff: string[] = [];
  for (const c of QUIET_CHECKS) {
    const m = state[c.id] ?? 'unknown';
    if (m === 'done') done++;
    else if (m === 'skipped') skipped++;
    else unknown++;
    if (c.stance === 'off' && m !== 'done') remainingOff.push(c.id);
  }
  return { done, skipped, unknown, total: QUIET_CHECKS.length, remainingOff };
}

/**
 * Drift check: commenters report toggles re-enabling after Windows
 * updates. Snapshot marks before an update, compare after; anything
 * that was done and no longer is gets named, never silently reset.
 */
export function quietDrift(before: QuietState, after: QuietState): string[] {
  return QUIET_CHECKS
    .filter((c) => before[c.id] === 'done' && after[c.id] !== 'done')
    .map((c) => c.id);
}

export interface OwnAppQuiet {
  recommendations: boolean;   // app suggests content/apps unasked
  telemetry: boolean;         // app sends usage/diagnostic data out
  backgroundAfterClose: boolean; // app keeps running after close
}

/** AnF's own three promises, auditable by every app in the family. */
export function auditOwnApp(app: string, q: OwnAppQuiet): string[] {
  const bad: string[] = [];
  if (q.recommendations) bad.push(`${app} recommends unasked — Start-tips rule broken`);
  if (q.telemetry) bad.push(`${app} sends telemetry — optional-diagnostic rule broken`);
  if (q.backgroundAfterClose) bad.push(`${app} runs after close — Edge-background rule broken`);
  return bad;
}

const SOURCE_LABEL: Record<QuietSource, string> = {
  'video-core': 'shown in video',
  'creator-adjacent': 'same creator, other video',
  'primary-doc': 'Microsoft docs, same Settings pages',
  'comment-claim': 'comment claim, checked',
};

export function renderQuietText(state: QuietState): string {
  const p = quietProgress(state);
  const lines = [
    'WINDOWS QUIET — no nags, no optional telemetry, nothing lingering',
    `${p.done}/${p.total} done · ${p.skipped} skipped · ${p.unknown} not checked`,
    'AnF changes no Windows setting itself and runs no debloat script.',
    'You flip each toggle in Settings; mark it here. State stays on this device.',
    '',
  ];
  for (const c of QUIET_CHECKS) {
    const mark = state[c.id] ?? 'unknown';
    lines.push(`[${mark === 'done' ? 'x' : mark === 'skipped' ? '-' : ' '}] ${c.title} (${SOURCE_LABEL[c.source]})`);
    lines.push(`    ${c.path.join(' → ')}`);
    if (c.deepLink) lines.push(`    Open: ${c.deepLink}`);
    lines.push(`    ${c.effect}`);
    lines.push(`    Honest floor: ${c.floor}`);
  }
  if (p.remainingOff.length) {
    lines.push('', `Still on (recommended off): ${p.remainingOff.join(', ')}`);
  } else {
    lines.push('', 'Every recommended-off toggle is marked done. Re-check after Windows updates — toggles have been reported flipping back.');
  }
  return lines.join('\n');
}

export const QUIET_STORAGE_KEY = 'anf.windows-quiet.v1';

export function loadQuietState(
  storage: Pick<Storage, 'getItem'>,
): QuietState {
  try {
    const raw = storage.getItem(QUIET_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: QuietState = {};
    for (const c of QUIET_CHECKS) {
      const v = parsed[c.id];
      if (v === 'done' || v === 'skipped' || v === 'unknown') out[c.id] = v;
    }
    return out;
  } catch { return {}; }
}

export function saveQuietState(
  storage: Pick<Storage, 'setItem'>, state: QuietState,
): void {
  storage.setItem(QUIET_STORAGE_KEY, JSON.stringify(state));
}
