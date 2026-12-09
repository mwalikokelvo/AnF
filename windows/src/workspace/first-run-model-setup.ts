// First-run setup step for the offline model. When the app starts and the
// DeepSeek model is missing, the startup banner used to be a permanent
// "Some offline files are missing" line pointing at Settings. This card
// replaces it with a one-time setup step: a Download button with a real
// progress bar, resume/retry and cancel, driven by the verified Rust
// downloader (`model_download` via `createLocalAiManager`).
//
// It never starts a download on its own — the 5.78 GB file only moves when
// the user presses Download — and it never blocks the rest of the app: the
// workspace keeps starting underneath it. "Not now" dismisses it for good
// (the Settings > Offline models panel still offers the download); a
// completed download removes the card and the app reports Ready.
import {h} from '../views/dom';
import {createLocalAiManager,describeInstall,OFFICIAL_PROFILES,type DownloadEvent,type ListenFn,type ModelStatus} from './local-ai-manager';

export const MODEL_SETUP_DISMISSED_KEY = 'anf.first-run-model-setup.dismissed';

/** Offer the setup step only while the model is missing and it was never dismissed. */
export function shouldOfferModelSetup(modelMissing: boolean): boolean {
  if (!modelMissing) return false;
  try {
    return typeof localStorage === 'undefined' || localStorage.getItem(MODEL_SETUP_DISMISSED_KEY) !== '1';
  } catch {
    return true;
  }
}

export function dismissModelSetup(): void {
  try {
    localStorage.setItem(MODEL_SETUP_DISMISSED_KEY, '1');
  } catch {
    // A browser that refuses storage just shows the step again next launch.
  }
}

/** Primary button label for the card's current state. Pure, so it is unit-tested. */
export function setupPrimaryLabel(status: ModelStatus | undefined, live: DownloadEvent | undefined): string {
  if (live) {
    switch (live.phase) {
      case 'downloading':
      case 'verifying':
      case 'retrying': return 'Downloading…';
      case 'failed': return 'Retry download';
      case 'cancelled': return 'Resume download';
      case 'ready': return 'Downloaded';
    }
  }
  if (status?.downloading) return 'Downloading…';
  if (status?.state === 'partial') return 'Resume download';
  if (status?.state === 'unverified') return 'Verify and install';
  return 'Download model';
}

const gb = (n: number) => (n / 1e9).toFixed(2) + ' GB';

export function mountFirstRunModelSetup(
  before: HTMLElement,
  opts: {
    invokeFn: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
    listenFn: ListenFn;
    systemRamGb?: number;
    onInstalled?: () => void;
    onDismissed?: () => void;
  },
): HTMLElement | null {
  if (before.parentElement?.querySelector('[data-first-run-model-setup]')) return null;
  const profile = OFFICIAL_PROFILES[0];
  if (!profile || profile.downloadStatus !== 'available') return null;

  const manager = createLocalAiManager({
    systemRamGb: opts.systemRamGb,
    invokeFn: opts.invokeFn,
    listenFn: opts.listenFn,
  });
  let statuses: ModelStatus[] = [];
  let live: DownloadEvent | undefined;
  // Tracked separately from `live`: TypeScript narrows `live` to undefined
  // after the assignment in `start.onclick`, so the catch below cannot read
  // its phase back.
  let lastPhase: DownloadEvent['phase'] | undefined;
  let thrownError: string | null = null;

  const state = h('p', {role: 'status', class: 'hint'});
  const bar = h('progress', {max: 100, value: 0, 'aria-label': 'Model download progress'}) as HTMLProgressElement;
  const start = h('button', {type: 'button', 'data-keep-enabled': true, class: 'primary', text: 'Download model'}) as HTMLButtonElement;
  const stop = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Cancel', hidden: true}) as HTMLButtonElement;
  const later = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Not now'}) as HTMLButtonElement;
  const done = h('button', {type: 'button', 'data-keep-enabled': true, class: 'primary', text: 'Done', hidden: true}) as HTMLButtonElement;

  const render = () => {
    const st = statuses.find(s => s.id === profile.id);
    const ready = live?.phase === 'ready' || st?.state === 'installed';
    state.textContent = thrownError && live?.phase !== 'failed' ? `Failed: ${thrownError}` : describeInstall(profile, st, live);
    const busy = live ? (live.phase === 'downloading' || live.phase === 'verifying' || live.phase === 'retrying') : !!st?.downloading;
    start.hidden = ready;
    start.disabled = busy;
    start.textContent = setupPrimaryLabel(st, live);
    stop.hidden = !busy;
    later.hidden = busy || ready;
    done.hidden = !ready;
    if (live?.phase === 'verifying') {
      bar.removeAttribute('value');
    } else if (live && live.total > 0) {
      bar.max = 100;
      bar.value = Math.min(100, Math.floor((live.done / live.total) * 100));
    } else if (st?.state === 'partial') {
      bar.max = 100;
      bar.value = Math.min(100, Math.floor((st.partial_bytes / st.size) * 100));
    } else {
      bar.max = 100;
      bar.value = ready ? 100 : 0;
    }
  };

  async function refresh() {
    try {
      statuses = await manager.getInstallStatus();
    } catch {
      statuses = [];
    }
    render();
  }

  start.onclick = async () => {
    live = undefined;
    lastPhase = undefined;
    thrownError = null;
    statuses = statuses.map(s => (s.id === profile.id ? {...s, downloading: true} : s));
    render();
    try {
      await manager.downloadWeights(
        profile.id,
        () => render(),
        e => {
          live = e;
          lastPhase = e.phase;
          if (e.phase === 'ready') opts.onInstalled?.();
          render();
        },
      );
    } catch (e) {
      // A failed download already arrived as a `failed` event with the reason;
      // only a pre-flight refusal (low RAM, no service) needs the thrown text.
      if (lastPhase !== 'failed') thrownError = e instanceof Error ? e.message : String(e);
    } finally {
      await refresh();
    }
  };
  stop.onclick = () => {
    void manager.cancelDownload(profile.id);
  };
  later.onclick = () => {
    dismissModelSetup();
    card.remove();
    opts.onDismissed?.();
  };
  done.onclick = () => {
    card.remove();
  };

  const card = h(
    'section',
    {class: 'workspace-panel', 'data-first-run-model-setup': 'true', 'aria-label': 'Set up offline AI'},
    h('h3', {text: 'Set up offline AI'}),
    h('p', {class: 'hint', text: `Download the ${profile.name} model (${gb(profile.sizeBytes)}) once — afterwards AnF answers offline. The download can pause and resume, retries a dropped connection on its own, and is installed only after its SHA-256 check passes.`}),
    state,
    bar,
    h('div', {class: 'row'}, start, stop, later, done),
  );
  before.before(card);
  void refresh();
  return card;
}
