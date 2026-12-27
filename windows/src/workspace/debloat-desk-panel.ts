import {h} from '../views/dom';
import {
  DEBLOAT_CATALOGUE, appRemovalRefusal, buildReport, explainPayload,
  filterRows, initialSelection, isBloatwareCandidate, mergePluginEntries,
  parseProfile, planSteps, profileFromState, reportToText, scanRows,
  selectionToRegFile, toggleSelection, verdictFor,
  type DebloatEntry, type InstalledApp, type Profile, type RegValue,
  type ScanRow, type StepResult,
} from '../../../shared/domain/debloat-desk';

// Debloat Desk: 1 Check this PC (reads only) -> 2 Review the grouped
// list -> 3 Apply, with every value read back and reported. On Windows
// in AnF the native side (debloat.rs) does the reading/writing against
// an exact key allowlist. In a plain browser / off Windows there is no
// PC to change, so the panel runs the same journey against a clearly
// labelled fixture — never presented as your real machine.

const IS_TAURI = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const IGNORE_KEY = 'anf-debloat-desk-ignored';
const PROFILE_KEY = 'anf-debloat-desk-profile';

interface NativeRead { id: string; value: RegValue | null; error: string | null }
interface NativeWrite { id: string; ok: boolean; readback: RegValue | null; error: string | null }

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const {invoke: tauriInvoke} = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

// Fixture registry: a believable half-clean PC, labelled as a fixture.
function fixtureValues(entries: DebloatEntry[]): Map<string, RegValue | undefined> {
  const values = new Map<string, RegValue | undefined>();
  entries.forEach((entry, i) => {
    if (i % 4 === 0) values.set(entry.id, entry.recommended); // already applied
    else if (i % 4 === 1) values.set(entry.id, undefined); // value absent
    else values.set(entry.id, typeof entry.recommended === 'number' ? 1 - entry.recommended : 'Allow');
  });
  return values;
}

const FIXTURE_APPS: InstalledApp[] = [
  {name: 'Microsoft.BingNews', packageFamily: 'Microsoft.BingNews_8wekyb3d8bbwe', nonRemovable: false, isFramework: false, isResourcePackage: false},
  {name: 'Clipchamp.Clipchamp', packageFamily: 'Clipchamp.Clipchamp_yxz26nhyzhsrt', nonRemovable: false, isFramework: false, isResourcePackage: false},
  {name: 'Microsoft.WindowsStore', packageFamily: 'Microsoft.WindowsStore_8wekyb3d8bbwe', nonRemovable: true, isFramework: false, isResourcePackage: false},
  {name: 'Microsoft.VCLibs.140.00', packageFamily: 'Microsoft.VCLibs.140.00_8wekyb3d8bbwe', nonRemovable: false, isFramework: true, isResourcePackage: false},
];

export function createDebloatDeskPanel(
  capture?: (markdown: string) => void,
  notify?: (message: string) => void,
) {
  let entries: DebloatEntry[] = [...DEBLOAT_CATALOGUE];
  let rows: ScanRow[] = [];
  let apps: InstalledApp[] = [];
  let ticked = new Set<string>();
  let tickedApps = new Set<string>();
  let removedApps: string[] = [];
  let mode: 'apply' | 'restore' = 'apply';
  let fixture: Map<string, RegValue | undefined> | null = null;
  let fixtureApps: InstalledApp[] | null = null;
  let aiExplainOn = false;

  let ignored = new Set<string>();
  try { ignored = new Set(JSON.parse(localStorage.getItem(IGNORE_KEY) ?? '[]')); }
  catch { ignored = new Set(); }
  let profile: Profile | null = null;
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    if (saved) profile = parseProfile(saved);
  } catch { profile = null; }

  const status = h('p', {class: 'hint', role: 'status'});
  const list = h('div', {class: 'debloat-desk-list'});
  const detail = h('div', {class: 'debloat-desk-detail', 'aria-live': 'polite'});
  const reportBox = h('pre', {class: 'debloat-desk-report', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const search = h('input', {'aria-label': 'Search settings', placeholder: 'Search settings…', type: 'search'});
  const ioBox = h('textarea', {'aria-label': 'Profile or plugin JSON', rows: 4,
    placeholder: 'Paste a profile or plugin JSON here, or export one into this box.', style: 'width:100%'});

  const say = (msg: string) => { status.textContent = msg; notify?.(msg); };
  const persistIgnored = () =>
    localStorage.setItem(IGNORE_KEY, JSON.stringify([...ignored]));

  function refreshRows(values: Map<string, RegValue | undefined | null>) {
    rows = scanRows(entries, values, ignored);
    ticked = initialSelection(rows, profile);
    tickedApps = new Set(
      profile ? apps.filter((a) => profile!.apps.includes(a.packageFamily) &&
        !appRemovalRefusal(a)).map((a) => a.packageFamily) : []);
    render();
  }

  async function checkPc() {
    say('Step 1 of 3: checking this PC. Nothing is changed while it looks.');
    if (IS_TAURI) {
      try {
        const reads = await invoke<NativeRead[]>('debloat_read', {
          refs: entries.map((e) => ({id: e.id, path: e.path, valueName: e.valueName})),
        });
        const values = new Map<string, RegValue | undefined | null>();
        let unsupported = false;
        for (const read of reads) {
          if (read.error?.startsWith('unsupported')) unsupported = true;
          values.set(read.id, read.error && !read.error.startsWith('unsupported')
            ? null : (read.value ?? undefined));
        }
        if (unsupported) return checkFixture('Native scan is not available on this OS.');
        try {
          apps = await invoke<InstalledApp[]>('debloat_apps');
        } catch { apps = []; }
        fixture = null; fixtureApps = null;
        refreshRows(values);
        const open = rows.filter((r) => r.state === 'available').length;
        say(`Step 2 of 3: review. ${open} open changes, ` +
          `${rows.filter((r) => r.state === 'applied').length} already applied, ` +
          `${apps.length} installed Store apps. Tick what should go.`);
        return;
      } catch (err) {
        return checkFixture(`Native scan failed (${String(err)}).`);
      }
    }
    checkFixture('Not running as the Windows app.');
  }

  function checkFixture(why: string) {
    fixture = fixtureValues(entries);
    fixtureApps = [...FIXTURE_APPS];
    apps = fixtureApps;
    refreshRows(new Map(fixture));
    say(`${why} Showing a labelled fixture PC so the full journey can be ` +
      `tried end to end — this is not your machine and nothing real changes. ` +
      `Step 2 of 3: review the list.`);
  }

  async function writeSteps(
    steps: ReturnType<typeof planSteps>,
  ): Promise<StepResult[]> {
    if (fixture) {
      return steps.map((step) => {
        if (step.write === null) fixture!.delete(step.entry.id);
        else fixture!.set(step.entry.id, step.write);
        return verdictFor(step, fixture!.get(step.entry.id));
      });
    }
    const writes = await invoke<NativeWrite[]>('debloat_write', {
      requests: steps.map((s) => ({
        id: s.entry.id, path: s.entry.path,
        valueName: s.entry.valueName, write: s.write,
      })),
    });
    return steps.map((step) => {
      const w = writes.find((x) => x.id === step.entry.id);
      return verdictFor(step, w?.readback ?? undefined,
        w && !w.ok ? (w.error ?? 'failed') : undefined);
    });
  }

  async function applySelection() {
    const steps = planSteps(rows, ticked, mode);
    const appSteps = mode === 'apply'
      ? apps.filter((a) => tickedApps.has(a.packageFamily) && !appRemovalRefusal(a))
      : [];
    if (!steps.length && !appSteps.length) {
      say(mode === 'restore'
        ? 'Nothing to restore: tick rows in the "Already applied" group first.'
        : 'Nothing ticked that can be changed. Tick rows first.');
      return;
    }
    if (appSteps.length) {
      const names = appSteps.map((a) => a.name).join(', ');
      if (!confirm(`Remove these apps for your account: ${names}?\n\n` +
        'There is no undo inside AnF. A Store app means reinstalling ' +
        'from the Store; a classic program means its maker\'s installer.')) {
        say('App removal cancelled. Settings were not changed either.');
        return;
      }
    }
    say(`Step 3 of 3: ${mode === 'apply' ? 'applying' : 'restoring'} ` +
      `${steps.length} settings${appSteps.length ? ` and removing ${appSteps.length} apps` : ''}, then reading every value back…` +
      (fixture ? '' : ' Windows will ask you to confirm the exact list in its own dialog first; choosing No changes nothing.'));
    const results = await writeSteps(steps);
    const appLines: string[] = [];
    for (const app of appSteps) {
      try {
        if (fixtureApps) {
          fixtureApps = fixtureApps.filter((a) => a.packageFamily !== app.packageFamily);
          apps = fixtureApps;
        } else {
          await invoke<string>('debloat_remove_app', {packageFamily: app.packageFamily});
          apps = apps.filter((a) => a.packageFamily !== app.packageFamily);
        }
        removedApps.push(app.packageFamily);
        appLines.push(`[ok] removed app ${app.name} (no undo; reinstall from the Store to get it back)`);
      } catch (err) {
        appLines.push(`[failed] remove app ${app.name} — ${String(err)}`);
      }
    }
    const report = buildReport(results);
    reportBox.hidden = false;
    reportBox.textContent = reportToText(report) +
      (appLines.length ? `\n${appLines.join('\n')}` : '') +
      (fixture ? '\n(Fixture PC — no real settings were changed. On a real PC, rows marked (admin) need AnF run as administrator.)' : '');
    capture?.(`## Debloat Desk\n\n${reportBox.textContent}`);
    // Re-scan so rows move between Available / Already applied honestly.
    if (fixture) refreshRows(new Map(fixture));
    else await checkPc();
    say(`Done: ${report.applied} applied, ${report.failed} failed` +
      (report.adminFailures.length ? '; some need AnF run as administrator.' : '.') +
      (report.needsExplorerRestart ? (fixture ? ' On a real PC an Explorer restart would be offered — nothing restarts on its own.' : ' Explorer restart offered below — nothing restarts on its own.') : ''));
    if (report.needsExplorerRestart && !fixture) {
      const btn = h('button', {type: 'button', text: 'Restart Windows Explorer now'});
      btn.addEventListener('click', async () => {
        try { say(await invoke<string>('debloat_restart_explorer')); }
        catch (err) { say(String(err)); }
      });
      detail.replaceChildren(btn);
    }
  }

  async function applyOne(row: ScanRow, action: 'apply' | 'restore') {
    const steps = planSteps(rows, new Set([row.entry.id]), action);
    if (!steps.length) { say('That row cannot be changed that way.'); return; }
    const [result] = await writeSteps(steps);
    reportBox.hidden = false;
    reportBox.textContent = reportToText(buildReport([result])) +
      (fixture ? '\n(Fixture PC.)' : '');
    if (fixture) refreshRows(new Map(fixture));
    else await checkPc();
    say(result.ok ? `${action === 'apply' ? 'Applied' : 'Restored'}: ${row.entry.title} (readback verified).`
      : `Failed: ${row.entry.title} — ${result.error ?? 'readback did not match'}`);
  }

  function showDetail(row: ScanRow) {
    const e = row.entry;
    const kids: (Node | string)[] = [
      h('strong', {text: e.title}),
      h('p', {text: e.plain}),
      h('p', {class: 'hint', text:
        `Technical: ${e.path}  ·  ${e.valueName} (${e.valueType}) = ` +
        `${JSON.stringify(e.recommended)} to apply; restore writes ` +
        `${e.restore === undefined ? '— cannot be put back from here'
          : e.restore === null ? 'nothing (value removed)' : JSON.stringify(e.restore)}.` +
        `${e.admin ? ' Machine-wide: needs administrator.' : ''}` +
        `${e.restart !== 'none' ? ` Shows after ${e.restart} restart.` : ''}` +
        `${e.caveat ? ` ${e.caveat}` : ''}` +
        `${e.source === 'plugin' ? ' From your plugin file.' : ''}`}),
    ];
    const applyBtn = h('button', {type: 'button', text: 'Apply now'});
    applyBtn.addEventListener('click', () => void applyOne(row, 'apply'));
    const undoBtn = h('button', {type: 'button', text: 'Undo now'});
    undoBtn.addEventListener('click', () => void applyOne(row, 'restore'));
    const ignoreBtn = h('button', {type: 'button',
      text: ignored.has(e.id) ? 'Stop ignoring this entry' : 'Ignore this entry'});
    ignoreBtn.addEventListener('click', () => {
      if (ignored.has(e.id)) ignored.delete(e.id); else ignored.add(e.id);
      persistIgnored();
      rows = scanRows(entries, new Map(rows.map((r) => [r.entry.id, r.current])), ignored);
      ticked.delete(e.id);
      render(); showDetail(rows.find((r) => r.entry.id === e.id) ?? row);
      say(ignored.has(e.id)
        ? 'Ignored: it leaves the groups, can never be ticked, and no profile can apply it behind your back.'
        : 'No longer ignored.');
    });
    kids.push(h('div', {class: 'row'}, applyBtn, undoBtn, ignoreBtn));
    if (aiExplainOn) {
      const payload = JSON.stringify(explainPayload(e), null, 2);
      const btn = h('button', {type: 'button', text: 'Copy AI-explain payload'});
      btn.addEventListener('click', () => {
        void navigator.clipboard?.writeText(payload);
        say('Copied. Only this entry\'s name and technical details — never a scan of your PC. Nothing was sent anywhere.');
      });
      kids.push(h('p', {class: 'hint', text:
        'AI explanations are on. This is the exact payload that would be sent to a provider you choose; AnF sends nothing by itself.'}),
        h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere', text: payload}), btn);
    }
    detail.replaceChildren(...kids);
  }

  function render() {
    list.replaceChildren();
    if (!rows.length) {
      list.append(h('p', {class: 'hint', text:
        'Step 1: tap "Check this PC". It reads settings and installed apps; nothing is changed while it looks.'}));
      return;
    }
    const visible = filterRows(rows, search.value);
    const groups: [string, ScanRow[]][] = [
      ['Available changes', visible.filter((r) => r.state === 'available' || r.state === 'unknown')],
      ['Already applied — tick to restore defaults', visible.filter((r) => r.state === 'applied')],
      ['Ignored', visible.filter((r) => r.state === 'ignored')],
    ];
    for (const [label, groupRows] of groups) {
      if (!groupRows.length) continue;
      const box = h('fieldset', {}, h('legend', {text: `${label} (${groupRows.length})`}));
      const byCategory = new Map<string, ScanRow[]>();
      for (const row of groupRows) {
        const arr = byCategory.get(row.entry.category) ?? [];
        arr.push(row); byCategory.set(row.entry.category, arr);
      }
      for (const [category, catRows] of byCategory) {
        box.append(h('h4', {text: category}));
        for (const row of catRows) {
          const checkbox = h('input', {type: 'checkbox',
            'aria-label': `${mode === 'restore' && row.state === 'applied' ? 'Restore' : 'Apply'} ${row.entry.title}`});
          checkbox.checked = ticked.has(row.entry.id);
          checkbox.disabled = row.state === 'ignored';
          checkbox.addEventListener('change', () => {
            ticked = toggleSelection(rows, ticked, row.entry.id);
            render();
          });
          const title = h('button', {type: 'button', class: 'debloat-row-title',
            text: row.entry.title +
              (row.entry.admin ? ' (admin)' : '') +
              (row.state === 'unknown' ? ' (could not read)' : '')});
          title.addEventListener('click', () => showDetail(row));
          box.append(h('div', {class: 'row'}, checkbox, title));
        }
      }
      list.append(box);
    }
    if (apps.length) {
      const box = h('fieldset', {}, h('legend', {text: `Installed Store apps (${apps.length})`}));
      box.append(h('p', {class: 'hint', text:
        'Apps are never ticked for you. Removing asks again, and there is no undo.'}));
      for (const app of apps) {
        const refusal = appRemovalRefusal(app);
        const checkbox = h('input', {type: 'checkbox',
          'aria-label': `Remove ${app.name}`});
        checkbox.checked = tickedApps.has(app.packageFamily);
        checkbox.disabled = !!refusal;
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) tickedApps.add(app.packageFamily);
          else tickedApps.delete(app.packageFamily);
        });
        box.append(h('div', {class: 'row'}, checkbox,
          h('span', {text: app.name +
            (isBloatwareCandidate(app) ? ' — known bloatware candidate' : '') +
            (refusal ? ` — ${refusal}` : '')})));
      }
      list.append(box);
    }
  }

  const restorePointBtn = h('button', {type: 'button', text: 'Create restore point first (admin)'});
  restorePointBtn.addEventListener('click', async () => {
    if (fixture || !IS_TAURI) {
      say('Fixture PC: on a real Windows PC this creates a system restore point before you apply changes. It needs administrator rights.');
      return;
    }
    try { say(await invoke<string>('debloat_restore_point')); }
    catch (err) { say(`Restore point not created: ${String(err)} You can still apply, or run AnF as administrator and retry.`); }
  });
  const checkBtn = h('button', {type: 'button', text: '1 · Check this PC'});
  checkBtn.addEventListener('click', () => void checkPc());
  const applyBtn = h('button', {type: 'button', text: '3 · Apply ticked changes'});
  applyBtn.addEventListener('click', () => { mode = 'apply'; void applySelection(); });
  const restoreBtn = h('button', {type: 'button', text: 'Restore ticked defaults'});
  restoreBtn.addEventListener('click', () => { mode = 'restore'; void applySelection(); });
  search.addEventListener('input', render);

  const exportProfileBtn = h('button', {type: 'button', text: 'Save this PC as a profile'});
  exportProfileBtn.addEventListener('click', () => {
    const p = profileFromState('My PC', rows, removedApps);
    ioBox.value = JSON.stringify(p, null, 2);
    say('Profile in the box below: hand the file to the next machine and its check arrives ticked. ' +
      'Apps already gone before this run cannot be listed — Windows only lists installed packages.');
  });
  const importProfileBtn = h('button', {type: 'button', text: 'Use profile from box'});
  importProfileBtn.addEventListener('click', () => {
    try {
      profile = parseProfile(ioBox.value);
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      say(`Profile "${profile.name}" will tick ${profile.tweaks.length} settings and ` +
        `${profile.apps.length} apps on the next check. Ignored entries stay untickable.`);
      void checkPc();
    } catch (err) { say(`Profile not usable: ${String(err)}`); }
  });
  const pluginBtn = h('button', {type: 'button', text: 'Add plugin entries from box'});
  pluginBtn.addEventListener('click', () => {
    try {
      const merged = mergePluginEntries(entries, ioBox.value);
      entries = merged.entries;
      say(`Plugin loaded: ${merged.added} added, ${merged.replaced} replaced. ` +
        'Plugin entries are not in the native catalogue, so they can be reviewed and exported as .reg, never applied directly.');
      void checkPc();
    } catch (err) {
      say(`Plugin file could not be read (${String(err)}). One missing plugin, not a crash — the catalogue is unchanged.`);
    }
  });
  const regBtn = h('button', {type: 'button', text: 'Export ticked as .reg file'});
  regBtn.addEventListener('click', () => {
    const steps = planSteps(rows, ticked, 'apply');
    if (!steps.length) { say('Tick available changes first, then export.'); return; }
    const blob = new Blob([selectionToRegFile(steps)], {type: 'text/plain'});
    const a = h('a', {href: URL.createObjectURL(blob), download: 'anf-debloat-desk.reg'});
    a.click();
    URL.revokeObjectURL(a.href);
    say('Exported. Carry it anywhere, review it, merge it by hand on the other PC.');
  });
  const aiToggle = h('input', {type: 'checkbox', 'aria-label': 'Optional AI explanations'});
  aiToggle.addEventListener('change', () => {
    aiExplainOn = aiToggle.checked;
    say(aiExplainOn
      ? 'AI explanations on: selecting a row shows the exact payload. Nothing is sent by AnF itself.'
      : 'AI explanations off. Debloat Desk is completely local.');
  });

  render();
  say('Open the app, see what Windows is doing, decide for yourself what stays. ' +
    'Nothing is applied just because you opened this panel.');

  return h('article', {class: 'panel debloat-desk-panel', 'aria-label': 'Debloat Desk'},
    h('h3', {text: 'Debloat Desk — Windows, minus the slop'}),
    h('p', {class: 'hint', text:
      'Check → review → apply, with readback proof. Ads, AI extras, Edge nags, ' +
      'privacy switches and preinstalled apps in one list; every row explains ' +
      'itself in plain words and shows the exact registry value behind it.'}),
    status,
    h('div', {class: 'row'}, restorePointBtn, checkBtn, applyBtn, restoreBtn),
    h('label', {text: 'Search (ticks stay ticked across searches) '}, search),
    list, detail, reportBox,
    h('details', {},
      h('summary', {text: 'Profiles, plugins, portable export, AI explanations'}),
      h('div', {class: 'row'}, exportProfileBtn, importProfileBtn, pluginBtn, regBtn),
      ioBox,
      h('label', {}, aiToggle, ' Optional AI explanations (off by default; only the selected entry would ever be sent)'),
    ),
  );
}
