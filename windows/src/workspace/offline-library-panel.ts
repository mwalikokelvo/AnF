// Offline library: Kiwix packs (Gutenberg, Wikipedia, Khan Academy,
// medicine, farming…) downloaded inside AnF to a folder or USB stick the
// user chooses — one tap, progress, Pause keeps the partial, Resume
// continues, publisher SHA-256 verified before "Ready". Never a reroute to
// a browser or the Kiwix site. Also: open a .zim you already have
// (import → search → read), build a gift-USB kit (manifest + README +
// SHA256SUMS), backup-verify a copy by re-hashing, and the persisted
// airplane-proof checklist.
//
// Honest limits, labelled in the UI: most real packs use zstd-compressed
// clusters AnF cannot decode yet, so in-AnF reading covers uncompressed
// articles and everything else gets the free Kiwix reader bridge steps.
// In a plain browser (no desktop shell) pack downloads cannot write to a
// USB folder, so that part is labelled manual; kit files and ZIM import
// still work.
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {h} from '../views/dom';
import {downloadBar, downloadSize} from './download-ui';
import {
  AIRPLANE_STEPS, CATALOGUE_CHECKED_AT, CATALOGUE_SOURCE, LIBRARY_PACKS,
  airplaneVerdict, buildKitFiles, downloadHeadline, downloadReducer,
  kitFit, loadAirplaneChecks, packSize, packWarnings, receiptVerdict,
  saveAirplaneChecks, type AirplaneChecks, type DownloadState,
  type LibraryPack, type PackGroup,
} from '../../../shared/domain/offline-library';
import {ZimArchive, ZimCompressedError} from './zim-archive';

const FOLDER_KEY = 'anf.offlineLibrary.folder.v1';
const GROUP_LABELS: Record<PackGroup, string> = {
  books: 'Books — Project Gutenberg',
  encyclopedia: 'Encyclopedia — Wikipedia',
  courses: 'Courses & repair',
  medicine: 'Medicine',
  farming: 'Farming & practical living',
};

interface PackStatusReply {
  state: string; partial_bytes: number;
  receipt: {sha256?: string; publisherSha256?: string; verifiedAt?: string} | null;
  free_bytes: number;
}

export function offlineLibraryPanel() {
  const states = new Map<string, DownloadState>();
  const kitPicks = new Set<string>();
  let checks: AirplaneChecks = {};
  try { checks = loadAirplaneChecks(localStorage); } catch { checks = {}; }
  const persistChecks = () => { try { saveAirplaneChecks(localStorage, checks); } catch { /* keep in-memory */ } };

  const folderInput = h('input', {type: 'text',
    placeholder: 'Folder or USB stick path, e.g. E:\\ or /media/usb',
    'aria-label': 'Download folder or USB stick path'}) as HTMLInputElement;
  try { folderInput.value = localStorage.getItem(FOLDER_KEY) ?? ''; } catch { /* fresh */ }
  const folderOut = h('p', {class: 'hint', role: 'status',
    text: 'Pick where packs land — a USB stick works. AnF downloads into that folder; nothing opens a browser.'});
  const offlineOut = h('p', {class: 'hint offline-library-status', role: 'status',
    text: 'Offline status: check a folder to list packs already downloaded and verified there.'});

  const folder = () => folderInput.value.trim();
  const saveFolder = () => { try { localStorage.setItem(FOLDER_KEY, folder()); } catch { /* ignore */ } };

  async function refreshStatuses() {
    if (!folder()) return;
    saveFolder();
    const ready: string[] = [];
    let free = 0;
    for (const pack of LIBRARY_PACKS) {
      try {
        const s = await invoke<PackStatusReply>('offline_library_status',
          {folderPath: folder(), file: pack.file, size: pack.sizeBytes});
        free = s.free_bytes;
        if (s.state === 'ready') {
          states.set(pack.id, {phase: 'ready', done: pack.sizeBytes, total: pack.sizeBytes,
            sha256: s.receipt?.sha256});
          ready.push(pack.title);
        } else if (s.state === 'partial' && states.get(pack.id)?.phase !== 'downloading') {
          states.set(pack.id, {phase: 'paused', done: s.partial_bytes, total: pack.sizeBytes});
        }
      } catch { /* folder not reachable yet; row states stay as-is */ }
      renderRow(pack.id);
    }
    folderOut.textContent = free > 0
      ? `Folder ready. About ${packSize(free)} free on that disk.`
      : 'Folder set. Free space could not be read — downloads still check space before starting.';
    offlineOut.textContent = ready.length
      ? `Readable offline from this folder (${ready.length} verified): ${ready.join('; ')}. ` +
        'These work in airplane mode; open them below or in the Kiwix reader.'
      : 'Offline status: no verified packs in this folder yet. Download one below, then it reads with no network.';
  }

  const checkFolder = h('button', {type: 'button', class: 'secondary', text: 'Check folder',
    onclick: () => { void refreshStatuses(); }});

  // ── Pack rows ─────────────────────────────────────────────────────────────
  const rowRenderers = new Map<string, () => void>();
  const renderRow = (id: string) => rowRenderers.get(id)?.();

  function packRow(pack: LibraryPack) {
    if (!states.has(pack.id)) states.set(pack.id, {phase: 'idle', done: 0, total: pack.sizeBytes});
    const state = h('p', {class: 'hint', role: 'status'});
    const bar = downloadBar(`${pack.title} download progress`);
    const warnings = packWarnings(pack);
    const kitBox = h('input', {type: 'checkbox', 'aria-label': `Include ${pack.title} in gift USB kit`}) as HTMLInputElement;
    kitBox.addEventListener('change', () => {
      if (kitBox.checked) kitPicks.add(pack.id); else kitPicks.delete(pack.id);
      renderKit();
    });
    const start = h('button', {type: 'button', 'data-keep-enabled': true, class: 'primary'}) as HTMLButtonElement;
    const pause = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Pause', hidden: true}) as HTMLButtonElement;
    const verify = h('button', {type: 'button', class: 'secondary', text: 'Backup verify (re-hash)', hidden: true}) as HTMLButtonElement;

    const render = () => {
      const s = states.get(pack.id)!;
      state.textContent = downloadHeadline(pack, s);
      const busy = s.phase === 'downloading' || s.phase === 'verifying';
      start.disabled = busy || s.phase === 'ready';
      start.textContent = s.phase === 'ready' ? 'Ready offline'
        : busy ? 'Downloading…'
        : s.phase === 'paused' || s.phase === 'failed' ? `Resume (${packSize(pack.sizeBytes)})`
        : `Download in AnF (${packSize(pack.sizeBytes)})`;
      pause.hidden = !busy;
      verify.hidden = s.phase !== 'ready';
      if (busy || s.phase === 'paused') bar.set(s.done, s.total);
      else if (s.phase === 'ready') bar.set(s.total, s.total);
      else bar.hide();
    };
    rowRenderers.set(pack.id, render);

    start.onclick = async () => {
      if (!('__TAURI_INTERNALS__' in window)) {
        state.textContent = 'Manual step in this build: downloading packs to a USB folder needs the AnF desktop app. ' +
          'Kit files and opening a .zim you already have still work below.';
        return;
      }
      if (!folder()) {
        state.textContent = 'Choose the download folder or USB stick path above first.';
        folderInput.focus();
        return;
      }
      saveFolder();
      if (pack.sizeBytes >= 10e9 && typeof confirm === 'function' &&
          !confirm(`Download ${pack.title}?\n\nSize: ${packSize(pack.sizeBytes)} (${pack.sizeBytes.toLocaleString('en-US')} bytes).\n` +
            'Use Wi-Fi or wired internet. Pause keeps what arrived and Resume continues it.')) {
        state.textContent = 'Not started — size not confirmed.';
        return;
      }
      states.set(pack.id, {phase: 'downloading', done: states.get(pack.id)?.done ?? 0, total: pack.sizeBytes});
      render();
      const unlisten = await listen<{id: string; phase: string; done: number; total: number; error?: string; sha256?: string}>(
        'offline-library-download', (e) => {
          if (e.payload.id !== pack.id) return;
          states.set(pack.id, downloadReducer(states.get(pack.id)!, e.payload));
          render();
        }).catch(() => () => {});
      try {
        const sha = await invoke<string>('offline_library_download', {
          id: pack.id, file: pack.file, url: pack.url, size: pack.sizeBytes,
          sha256: pack.sha256, folderPath: folder(),
        });
        states.set(pack.id, {phase: 'ready', done: pack.sizeBytes, total: pack.sizeBytes, sha256: sha});
        checks = {...checks, downloaded: true}; persistChecks(); renderChecks();
      } catch (e) {
        const msg = String(e).replace(/^Error: /, '');
        const paused = /Paused/i.test(msg);
        states.set(pack.id, {...states.get(pack.id)!,
          phase: paused ? 'paused' : 'failed', error: msg});
        if (!paused && /not.*desktop|invoke|undefined/i.test(msg)) {
          state.textContent = 'Manual step in this build: pack downloads to a USB folder need the AnF desktop app. ' +
            'Kit files and opening a .zim you already have still work below.';
        }
      } finally {
        unlisten();
        render();
        void refreshStatuses();
      }
    };
    pause.onclick = () => {
      void invoke('offline_library_download_cancel', {id: pack.id}).catch(() => {});
      state.textContent = 'Pausing… what arrived is kept.';
    };
    verify.onclick = async () => {
      state.textContent = 'Re-hashing the copy in the chosen folder…';
      try {
        const recomputed = await invoke<string>('offline_library_verify',
          {folderPath: folder(), file: pack.file});
        const verdict = receiptVerdict({
          packId: pack.id, file: pack.file, sizeBytes: pack.sizeBytes,
          sha256: states.get(pack.id)?.sha256 ?? pack.sha256,
          publisherSha256: pack.sha256, verifiedAt: '',
        }, recomputed);
        state.textContent = verdict.headline;
        if (verdict.ok) { checks = {...checks, hash: true}; persistChecks(); renderChecks(); }
      } catch (e) {
        state.textContent = String(e).replace(/^Error: /, '');
      }
    };

    render();
    return h('div', {class: 'offline-library-pack'},
      h('h4', {text: `${pack.title} · ${downloadSize(pack.sizeBytes)}`}),
      h('p', {class: 'hint', text: `${pack.detail} ${pack.articles.toLocaleString('en-US')} articles/books · pack built ${pack.built}.`}),
      h('p', {class: 'hint', text: `Licence: ${pack.licence}.`}),
      ...warnings.lines.map((line) => h('p', {class: 'hint', text: `⚠ ${line}`})),
      state, bar.root,
      h('div', {class: 'row'}, start, pause, verify,
        h('label', {}, kitBox, ' Gift USB kit')));
  }

  const groups = (Object.keys(GROUP_LABELS) as PackGroup[]).map((group) =>
    h('div', {}, h('h4', {text: GROUP_LABELS[group]}),
      ...LIBRARY_PACKS.filter((p) => p.group === group).map(packRow)));

  // ── Open a .zim you already have: import → search → read ─────────────────
  const zimOut = h('p', {class: 'hint', role: 'status',
    text: 'Open a .zim pack already on this device to search and read it here, offline. ' +
      'Uncompressed articles read in AnF; compressed ones (most Kiwix packs) get Kiwix-reader steps — AnF never invents text.'});
  const zimSearch = h('input', {type: 'search', placeholder: 'Search titles in the open pack',
    'aria-label': 'Search titles in the open ZIM pack'}) as HTMLInputElement;
  const zimHits = h('div', {});
  const zimReader = h('div', {class: 'offline-library-reader'});
  let archive: ZimArchive | null = null;

  const renderHits = () => {
    if (!archive) { zimHits.replaceChildren(); return; }
    const {hits, truncated} = archive.searchTitles(zimSearch.value, 25);
    zimHits.replaceChildren(
      ...(truncated ? [h('p', {class: 'hint', text: 'Large pack: title scan capped in AnF; the Kiwix reader searches the whole pack.'})] : []),
      ...hits.map((hit) => h('div', {class: 'row'},
        h('button', {type: 'button', class: 'secondary', text: `Read: ${hit.title}`,
          onclick: () => {
            try {
              const art = archive!.readArticleText(hit);
              zimReader.replaceChildren(h('h5', {text: art.title}),
                h('p', {class: 'hint', text: `${art.mimeType} · read offline, text only (no scripts, no external loads)`}),
                h('p', {text: art.text.slice(0, 20000)}));
            } catch (e) {
              zimReader.replaceChildren(h('p', {class: 'hint',
                text: e instanceof ZimCompressedError ? e.message : String(e)}));
            }
          }}),
        h('span', {class: 'hint', text: `${hit.namespace}/${hit.url}`}))));
  };
  zimSearch.addEventListener('input', renderHits);

  const zimFile = h('input', {type: 'file', accept: '.zim,application/x-zim',
    'aria-label': 'Open a ZIM pack file'}) as HTMLInputElement;
  zimFile.addEventListener('change', async () => {
    const file = zimFile.files?.[0];
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      archive = ZimArchive.open(bytes);
      const meta = archive.metadata();
      const main = archive.mainPage();
      zimOut.textContent = `Opened ${file.name}: ${archive.header.articleCount.toLocaleString('en-US')} entries` +
        `${meta.Title ? ` · ${meta.Title}` : ''}${meta.Creator ? ` · ${meta.Creator}` : ''}` +
        `${meta.Language ? ` · ${meta.Language}` : ''}. Search titles below — works in airplane mode.`;
      renderHits();
      if (main) {
        try {
          const art = archive.readArticleText(main);
          zimReader.replaceChildren(h('h5', {text: art.title}), h('p', {text: art.text.slice(0, 20000)}));
        } catch (e) {
          zimReader.replaceChildren(h('p', {class: 'hint',
            text: e instanceof ZimCompressedError ? e.message : String(e)}));
        }
      }
    } catch (e) {
      archive = null;
      zimOut.textContent = String(e instanceof Error ? e.message : e);
      zimHits.replaceChildren(); zimReader.replaceChildren();
    }
    zimFile.value = '';
  });

  // ── Gift USB kit ──────────────────────────────────────────────────────────
  const stickSelect = h('select', {'aria-label': 'USB stick size'},
    ...[32, 64, 128, 200, 256, 512].map((gb) =>
      h('option', {value: String(gb), text: `${gb} GB stick`, ...(gb === 256 ? {selected: true} : {})}))) as HTMLSelectElement;
  const kitOut = h('p', {class: 'hint', role: 'status'});
  const renderKit = () => {
    const packs = LIBRARY_PACKS.filter((p) => kitPicks.has(p.id));
    kitOut.textContent = kitFit(packs, Number(stickSelect.value)).headline +
      ' Tick "Gift USB kit" on packs above, download them into the stick folder, then write the kit files.';
  };
  stickSelect.addEventListener('change', renderKit);

  const writeKit = h('button', {type: 'button', class: 'primary', text: 'Write kit files to folder', onclick: async () => {
    const packs = LIBRARY_PACKS.filter((p) => kitPicks.has(p.id));
    if (!packs.length) { kitOut.textContent = 'Tick at least one pack for the kit first.'; return; }
    const files = buildKitFiles(packs, new Date().toISOString().slice(0, 10));
    if (folder()) {
      try {
        const written = await invoke<string[]>('offline_library_write_kit', {
          folderPath: folder(), manifest: files.manifest, readme: files.readme, sha256sums: files.sha256sums,
        });
        kitOut.textContent = `Kit files written to the folder: ${written.join(', ')}. ` +
          'Download the ticked packs into the same folder, then run the airplane proof below.';
        return;
      } catch (e) {
        kitOut.textContent = `Could not write kit files to that folder (${String(e).replace(/^Error: /, '')}). ` +
          'Downloading the three kit files instead — save them onto the stick.';
      }
    }
    // Browser fallback: the three kit files download as files to save onto the stick.
    for (const [name, body] of [['anf-library-manifest.json', files.manifest],
      ['README-OFFLINE-LIBRARY.txt', files.readme], ['SHA256SUMS.txt', files.sha256sums]] as const) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([body], {type: 'text/plain'}));
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
    kitOut.textContent = 'Kit files downloaded — save them onto the stick beside the .zim packs.';
  }});

  // ── Airplane proof ────────────────────────────────────────────────────────
  const checkOut = h('p', {class: 'hint', role: 'status'});
  const checkRows = AIRPLANE_STEPS.map((step) => {
    const box = h('input', {type: 'checkbox', 'aria-label': step.label}) as HTMLInputElement;
    box.checked = !!checks[step.id];
    box.addEventListener('change', () => {
      checks = {...checks, [step.id]: box.checked};
      persistChecks(); renderChecks();
    });
    return {step, box, node: h('label', {}, box, ` ${step.label}`)};
  });
  const renderChecks = () => {
    for (const row of checkRows) row.box.checked = !!checks[row.step.id];
    checkOut.textContent = airplaneVerdict(checks).headline;
  };
  renderKit();
  renderChecks();

  const panel = h('details', {class: 'offline-library'},
    h('summary', {text: 'Offline library — Gutenberg, Wikipedia, Khan, medicine & farming packs'}),
    h('p', {class: 'hint', text: 'One tap downloads a pack inside AnF to the folder or USB stick you choose — ' +
      'progress, Pause (partial kept), Resume, size and licence before the tap, publisher SHA-256 verified before Ready. ' +
      'You are never sent to a browser or the Kiwix site. Packs come from lb.download.kiwix.org under the hood.'}),
    h('p', {class: 'hint', text: `Catalogue checked ${CATALOGUE_CHECKED_AT} against ${CATALOGUE_SOURCE}. ` +
      'Plain truth on sizes: all-English Gutenberg is 221.25 GB, so it does not fit a 200 GB stick; ' +
      'all-languages Gutenberg (197.71 GB) or subject/language packs do. Files over 4 GB need an exFAT stick, not FAT32.'}),
    h('label', {}, 'Download folder / USB stick ', folderInput),
    h('div', {class: 'row'}, checkFolder),
    folderOut, offlineOut,
    ...groups,
    h('h4', {text: 'Open a pack you already have — works in-app, offline'}),
    zimFile, zimSearch, zimOut, zimHits, zimReader,
    h('h4', {text: 'Gift USB kit — manifest, README and hashes generated in-app'}),
    h('label', {}, 'Stick size ', stickSelect), kitOut,
    h('div', {class: 'row'}, writeKit),
    h('h4', {text: 'Airplane proof — finish before gifting (saved on this device)'}),
    ...checkRows.map((r) => r.node), checkOut);
  panel.addEventListener('toggle', () => {
    if ((panel as HTMLDetailsElement).open && folder()) void refreshStatuses();
  });
  return panel;
}
