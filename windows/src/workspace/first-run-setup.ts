// First-run setup: the one-time DeepSeek model download, shown above the workspace
// until the model is installed. It reuses the verified downloader behind Settings >
// Offline models (same Rust commands, same progress events, same SHA-256 check);
// this is only the first-run surface for it, so the "download the model in
// Settings" status line becomes a setup step instead of a permanent banner.
// Nothing here blocks the rest of the app: the download runs in Rust and the
// card hides itself once the model is ready.
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {h} from '../views/dom';
import {createLocalAiManager,describeInstall,OFFICIAL_PROFILES,type DownloadEvent,type ListenFn,type ModelStatus} from './local-ai-manager';

export interface SetupStep {
  /** False once the model is installed: the card hides itself. */
  visible: boolean;
  heading: string;
  note: string;
  buttonLabel: string;
  showCancel: boolean;
  buttonDisabled: boolean;
}

/** Pure render decision for one profile's setup state; unit-tested without a DOM. */
export function describeSetupStep(
  profile: (typeof OFFICIAL_PROFILES)[number],
  status: ModelStatus | undefined,
  live: DownloadEvent | undefined,
  runtimeMissing: boolean,
): SetupStep {
  const gb = (n: number) => (n / 1e9).toFixed(2) + ' GB';
  if (status?.state === 'installed' && live?.phase !== 'downloading' && live?.phase !== 'verifying') {
    return {visible: false, heading: '', note: '', buttonLabel: '', showCancel: false, buttonDisabled: false};
  }
  const busy = live ? live.phase === 'downloading' || live.phase === 'verifying' : !!status?.downloading;
  const note =
    `Offline AI needs a one-time ${gb(profile.sizeBytes)} model download from huggingface.co. ` +
    'It is checked against a pinned SHA-256 and installed only if the check passes. ' +
    'The rest of the app works while it downloads.' +
    (runtimeMissing ? ' The offline runtime is missing too — open Settings → Check installation for details.' : '');
  const buttonLabel = busy
    ? 'Downloading…'
    : live?.phase === 'failed'
      ? 'Try again'
      : live?.phase === 'cancelled' || status?.state === 'partial'
        ? 'Resume download'
        : `Download the model (${gb(profile.sizeBytes)})`;
  return {visible: true, heading: 'Set up offline AI', note, buttonLabel, showCancel: busy, buttonDisabled: busy};
}

export function createFirstRunSetup(options?: {
  invokeFn?: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
  listenFn?: ListenFn;
  /** Called after the download verifies, so the caller can refresh its own status. */
  onReady?: () => void;
}) {
  const manager = createLocalAiManager({
    invokeFn: options?.invokeFn ?? ((cmd, args) => invoke(cmd, args)),
    listenFn: options?.listenFn ?? (async (event, handler) => listen<DownloadEvent>(event, e => handler(e.payload))),
  });
  const profile = OFFICIAL_PROFILES[0];
  const live = new Map<string, DownloadEvent>();
  let statuses: ModelStatus[] = [];
  let runtimeMissing = false;
  const state = h('p', {role: 'status', class: 'hint'});
  const start = h('button', {type: 'button', 'data-keep-enabled': true, class: 'primary', text: 'Download the model'}) as HTMLButtonElement;
  const stop = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Cancel', hidden: true}) as HTMLButtonElement;
  const note = h('p', {class: 'hint'});
  const card = h('section', {class: 'workspace-panel', style: 'padding:18px 32px 0', 'aria-label': 'Set up offline AI'},
    h('div', {class: 'settings-card'},
      h('h3', {text: 'Set up offline AI'}),
      note,
      state,
      h('div', {class: 'row'}, start, stop)));
  card.hidden = true;

  const render = () => {
    const ev = live.get(profile.id);
    const st = statuses.find(s => s.id === profile.id);
    const step = describeSetupStep(profile, st, ev, runtimeMissing);
    card.hidden = !step.visible;
    if (!step.visible) return;
    note.textContent = step.note;
    state.textContent = describeInstall(profile, st, ev);
    start.textContent = step.buttonLabel;
    start.disabled = step.buttonDisabled;
    stop.hidden = !step.showCancel;
  };

  start.onclick = async () => {
    live.delete(profile.id);
    statuses = statuses.map(s => (s.id === profile.id ? {...s, downloading: true} : s));
    render();
    let ready = false;
    try {
      await manager.downloadWeights(profile.id, () => {}, e => {
        live.set(profile.id, e);
        if (e.phase === 'ready') ready = true;
        render();
      });
    } catch {
      // The failed/cancelled event already carries the reason; the button becomes Try again / Resume.
    } finally {
      await refresh();
      if (ready) options?.onReady?.();
    }
  };
  stop.onclick = () => { void manager.cancelDownload(profile.id); };

  async function refresh(missingRuntime?: boolean) {
    if (missingRuntime !== undefined) runtimeMissing = missingRuntime;
    try { statuses = await manager.getInstallStatus(); } catch { statuses = []; }
    render();
  }

  // Hidden until the first refresh() knows the install state, so users who
  // already have the model never see the card flash on startup.
  return {root: card, refresh};
}
