// First-run readiness (0.1.67 release gate): downloading AnF must result in a
// fully functioning app. This card is the one setup flow: it reads the
// hardware profile from diagnostics, chooses the right-sized brain
// (<=12 GB RAM -> always-on Qwen3.5 4B, more -> DeepSeek 9B; the 9B stays
// available as escalation and its status is stated, never silently swapped),
// downloads it through the verified Rust downloader (progress, resume,
// pinned SHA-256; repair re-downloads only the missing/corrupt piece), then
// runs the Rust self-test. The card hides itself only when every required
// check passes — Ready is earned on this machine, not assumed.
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {h} from '../views/dom';
import {
  chooseBrainProfileId, createLocalAiManager, describeInstall, engineProfileId,
  ESCALATION_PROFILE_ID, OFFICIAL_PROFILES,
  type DownloadEvent, type ListenFn, type ModelStatus,
} from './local-ai-manager';
import {downloadBar} from './download-ui';
import {createReactiveCompanion} from './reactive-companion';

export interface SetupStep {
  /** False once the chosen model is installed: the self-test decides the rest. */
  visible: boolean;
  heading: string;
  note: string;
  buttonLabel: string;
  showCancel: boolean;
  buttonDisabled: boolean;
}

/** Hardware/diagnostics facts the setup flow decides from (bytes; 0 = unmeasured). */
export interface HardwareInput {
  runtimeMissing?: boolean;
  totalRam?: number;
  freeRam?: number;
  diskFree?: number;
  vulkan?: boolean;
  ocr?: boolean;
}

export interface SelfTestCheck {
  id: string;
  label: string;
  required: boolean;
  pass: boolean;
  detail: string;
}

/** Pure readiness decision: Ready only when every required check passes. */
export function describeReadiness(checks: SelfTestCheck[]): {ready: boolean; lines: string[]} {
  const ready = checks.length > 0 && checks.every(c => !c.required || c.pass);
  const lines = checks.map(c => `${c.pass ? '✓' : '✗'} ${c.label}${c.required ? '' : ' (not required)'} — ${c.detail}`);
  return {ready, lines};
}

const gb = (n: number) => (n / 1e9).toFixed(2) + ' GB';

/** Measured engine residency from Rust diagnostics (bytes; 0 = unmeasured). */
export interface EngineResidency {
  running?: boolean;
  device?: string;
  tier?: string;
  context?: number;
  loadMode?: string;
  residentBytes?: number;
}

/**
 * Honest one-line engine state for diagnostics: plain CPU after fallback,
 * the tier actually served, and how much is resident now — plus a plain
 * warning when free RAM is low enough that Windows will page the brain.
 */
export function engineResidencyNote(engine?: EngineResidency, freeRam?: number): string {
  const low = !!freeRam && freeRam > 0 && freeRam < 1073741824
    ? ' · Low free RAM: close some apps or answers may slow while Windows pages.'
    : '';
  if (!engine?.running) return `Engine not running yet${low}`;
  const resident = engine.residentBytes
    ? `resident ${(engine.residentBytes / 1073741824).toFixed(1)} GB`
    : 'resident not measured';
  return `Engine ${engine.device ?? 'local'} · ${engine.tier ?? 'local model'} · ${resident}` +
    `${engine.context ? ` · ctx ${engine.context}` : ''}` +
    `${engine.loadMode ? ` · load ${engine.loadMode}` : ''}${low}`;
}

/** Why this brain was chosen for this machine, in plain words. */
export function brainChoiceNote(totalRamBytes: number, profileId: string): string {
  const ram = totalRamBytes > 0 ? `${(totalRamBytes / 1073741824).toFixed(1)} GB RAM` : 'RAM not measured';
  const cost = ' Local answers cost no tokens, but they use this machine\'s RAM, battery and heat.';
  return profileId === ESCALATION_PROFILE_ID
    ? `This machine (${ram}) can carry the 9B brain, so it is the default.${cost}`
    : `This machine (${ram}) gets the always-on 4B brain for routine work; hard questions escalate to the 9B when it is downloaded, and under 16 GB that can be slow while Windows pages.${cost}`;
}

/** Pure render decision for one profile's setup state; unit-tested without a DOM. */
export function describeSetupStep(
  profile: (typeof OFFICIAL_PROFILES)[number],
  status: ModelStatus | undefined,
  live: DownloadEvent | undefined,
  runtimeMissing: boolean,
  hardware?: HardwareInput,
  otherInstalled?: boolean,
): SetupStep {
  if (status?.state === 'installed' && live?.phase !== 'downloading' && live?.phase !== 'verifying') {
    return {visible: false, heading: '', note: '', buttonLabel: '', showCancel: false, buttonDisabled: false};
  }
  const busy = live ? live.phase === 'downloading' || live.phase === 'verifying' : !!status?.downloading;
  const remaining = profile.sizeBytes - (status?.state === 'partial' ? status.partial_bytes : 0);
  const diskShort = !!hardware?.diskFree && status?.state !== 'unverified' && hardware.diskFree < remaining + 500_000_000;
  const note =
    `${brainChoiceNote(hardware?.totalRam ?? 0, profile.id)} ` +
    `Offline AI needs a one-time ${gb(profile.sizeBytes)} download of ${profile.name} from huggingface.co. ` +
    'One tap downloads it inside AnF — you are never sent to a browser. Pause keeps what arrived and Resume continues it. ' +
    `Licence: ${profile.licence}. ` +
    'It is checked against a pinned SHA-256 and installed only if the check passes. ' +
    'The rest of the app works while it downloads.' +
    (otherInstalled ? ' The other brain is already downloaded and stays available.' : '') +
    (hardware?.vulkan ? ' Vulkan graphics detected; if GPU startup fails the engine falls back to CPU.' : '') +
    (hardware && hardware.ocr === false ? ' OCR models are missing from the offline pack — run the full installer again to repair them.' : '') +
    (diskShort ? ` Only ${gb(hardware!.diskFree!)} of disk is free; free some space first.` : '') +
    (runtimeMissing ? ' The offline runtime is missing too — open Settings → Check installation for details.' : '');
  const buttonLabel = busy
    ? 'Downloading…'
    : diskShort
      ? 'Not enough disk space'
      : status?.state === 'unverified'
        ? 'Verify / repair model'
        : live?.phase === 'failed'
          ? 'Try again'
          : live?.phase === 'cancelled' || status?.state === 'partial'
            ? 'Resume download'
            : `Download the model (${gb(profile.sizeBytes)})`;
  return {visible: true, heading: 'Set up offline AI', note, buttonLabel, showCancel: busy, buttonDisabled: busy || diskShort};
}

export function createFirstRunSetup(options?: {
  invokeFn?: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
  listenFn?: ListenFn;
  /** Called after setup verifies and the self-test passes, so the caller can refresh its own status. */
  onReady?: () => void;
}) {
  const invokeFn = options?.invokeFn ?? ((cmd: string, args: Record<string, unknown>) => invoke(cmd, args));
  const manager = createLocalAiManager({
    invokeFn,
    listenFn: options?.listenFn ?? (async (event, handler) => listen<DownloadEvent>(event, e => handler(e.payload))),
  });
  let profile = OFFICIAL_PROFILES[0];
  const live = new Map<string, DownloadEvent>();
  let statuses: ModelStatus[] = [];
  let hardware: HardwareInput = {};
  let checks: SelfTestCheck[] | undefined;
  let testing = false;
  let testedFor = '';
  const state = h('p', {role: 'status', class: 'hint'});
  const checklist = h('div', {class: 'hint', style: 'white-space:pre-line'});
  const start = h('button', {type: 'button', 'data-keep-enabled': true, class: 'primary', text: 'Download the model'}) as HTMLButtonElement;
  const stop = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Pause', hidden: true}) as HTMLButtonElement;
  const bar = downloadBar('Offline model download progress');
  const note = h('p', {class: 'hint'});
  const companion = createReactiveCompanion();
  const card = h('section', {class: 'workspace-panel offline-ai-setup', style: 'padding:18px 32px 0', 'aria-label': 'Set up offline AI'},
    h('div', {class: 'settings-card'},
      h('h3', {text: 'Set up offline AI'}),
      companion.root,
      note,
      state,
      bar.root,
      checklist,
      h('div', {class: 'row'}, start, stop)));
  card.hidden = true;
  companion.watch(card);

  const chosenStatus = () => statuses.find(s => s.id === profile.id);
  const otherInstalled = () => statuses.some(s => s.id !== profile.id && s.state === 'installed');

  const render = () => {
    const ev = live.get(profile.id);
    const st = chosenStatus();
    const step = describeSetupStep(profile, st, ev, !!hardware.runtimeMissing, hardware, otherInstalled());
    if (step.visible) {
      card.hidden = false;
      if (ev?.phase === 'failed') companion.setMood('error', 'That download hit a snag — Try again keeps what arrived.');
      else if (ev?.phase === 'downloading' || ev?.phase === 'verifying') companion.setMood('typing', 'Working on it — downloading inside AnF.');
      else if (companion.mood() === 'error' || companion.mood() === 'typing') companion.setMood('idle');
      note.textContent = step.note;
      state.textContent = describeInstall(profile, st, ev);
      checklist.textContent = checks ? describeReadiness(checks).lines.join('\n') : '';
      start.textContent = step.buttonLabel;
      start.disabled = step.buttonDisabled;
      stop.hidden = !step.showCancel;
      if (ev && (ev.phase === 'downloading' || ev.phase === 'verifying')) bar.set(ev.done, ev.total);
      else if (st?.state === 'partial') bar.set(st.partial_bytes, st.size);
      else bar.hide();
      return;
    }
    // Chosen model installed: Ready only after the self-test passes here.
    if (testing) {
      card.hidden = false;
      note.textContent = `${brainChoiceNote(hardware.totalRam ?? 0, profile.id)} Running the self-test: starting the model and checking runtime, OCR and voice.`;
      state.textContent = 'Self-test running…';
      checklist.textContent = '';
      start.textContent = 'Self-test running…';
      start.disabled = true;
      stop.hidden = true;
      return;
    }
    if (checks && !describeReadiness(checks).ready) {
      card.hidden = false;
      companion.setMood('error', 'A check failed on this machine — repair is one tap.');
      const repairable = checks.some(c => (c.id === 'model' || c.id === 'reply') && !c.pass);
      note.textContent = repairable
        ? 'Setup is not finished: a required check failed on this machine. Repair re-verifies this brain and re-downloads only it if corrupt or missing.'
        : 'Setup is not finished: a required check failed on this machine. Runtime/OCR pieces come from the installer — run the full installer again to repair them, then re-run the self-test.';
      state.textContent = describeInstall(profile, st, ev);
      checklist.textContent = describeReadiness(checks).lines.join('\n');
      start.textContent = repairable ? 'Repair / run self-test again' : 'Run self-test again';
      start.disabled = false;
      stop.hidden = true;
      return;
    }
    card.hidden = true;
  };

  async function runSelfTest() {
    if (testing) return;
    testing = true;
    render();
    try {
      const res = await invokeFn('workspace_self_test', {model: engineProfileId(profile.id)}) as {checks?: SelfTestCheck[]};
      checks = Array.isArray(res?.checks) ? res.checks : undefined;
    } catch (e) {
      checks = [{id: 'reply', label: 'Model starts and answers', required: true, pass: false, detail: String(e)}];
    } finally {
      testing = false;
      testedFor = profile.id;
      render();
      if (checks && describeReadiness(checks).ready) { companion.setMood('success', 'Ready — the self-test passed on this machine.'); options?.onReady?.(); }
    }
  }

  start.onclick = async () => {
    const st = chosenStatus();
    if (st?.state === 'installed' && checks && !describeReadiness(checks).ready) {
      // Repair: re-verify/re-download only this brain if its check failed, then re-test.
      const modelCheck = checks.find(c => (c.id === 'model' || c.id === 'reply') && !c.pass);
      if (modelCheck) {
        try {
          await manager.downloadWeights(profile.id, () => {}, e => { live.set(profile.id, e); render(); });
          // A corrupt file is deleted by the re-hash; download it again in the same repair.
          const after = await manager.getInstallStatus().catch(() => []);
          if (after.find(s => s.id === profile.id)?.state !== 'installed') {
            await manager.downloadWeights(profile.id, () => {}, e => { live.set(profile.id, e); render(); });
          }
        } catch { /* event carries the reason */ }
      }
      checks = undefined;
      await refresh();
      await runSelfTest();
      return;
    }
    live.delete(profile.id);
    checks = undefined;
    testedFor = '';
    statuses = statuses.map(s => (s.id === profile.id ? {...s, downloading: true} : s));
    render();
    try {
      await manager.downloadWeights(profile.id, () => {}, e => {
        live.set(profile.id, e);
        render();
      });
    } catch {
      // The failed/cancelled event already carries the reason; the button becomes Try again / Resume.
    } finally {
      // refresh() auto-runs the self-test once for the newly installed brain.
      await refresh();
    }
  };
  stop.onclick = () => { void manager.cancelDownload(profile.id); };

  async function refresh(input?: boolean | HardwareInput) {
    if (typeof input === 'boolean') hardware = {...hardware, runtimeMissing: input};
    else if (input) hardware = {...hardware, ...input};
    const chosenId = chooseBrainProfileId((hardware.totalRam ?? 0) / 1073741824);
    profile = OFFICIAL_PROFILES.find(p => p.id === chosenId) || OFFICIAL_PROFILES[0];
    try { statuses = await manager.getInstallStatus(); } catch { statuses = []; }
    render();
    // Fresh profile or newly installed brain: prove Ready once per brain.
    if (chosenStatus()?.state === 'installed' && testedFor !== profile.id && !testing) {
      await runSelfTest();
    }
  }

  // Hidden until the first refresh() knows the install state, so users who
  // already have the model never see the card flash on startup.
  return {root: card, refresh};
}
