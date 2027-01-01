import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  DEBLOAT_CATALOGUE, appRemovalRefusal, buildReport, explainPayload,
  filterRows, initialSelection, mergePluginEntries, parseProfile,
  planSteps, profileFromState, reportToText, scanRows,
  selectionToRegFile, toggleSelection, verdictFor,
  EXTERNAL_DEBLOAT_TOOLS, externalToolChecklist,
  validateExternalDebloatTools,
} from '../../shared/domain/debloat-desk';

const noIgnore = new Set<string>();

function scanned(values: Record<string, number | string | undefined>) {
  return scanRows(DEBLOAT_CATALOGUE, new Map(Object.entries(values)), noIgnore);
}

test('catalogue is substantial, unique, and every key is on the native allowlist', () => {
  assert.ok(DEBLOAT_CATALOGUE.length >= 40, `only ${DEBLOAT_CATALOGUE.length} entries`);
  const ids = new Set(DEBLOAT_CATALOGUE.map((e) => e.id));
  assert.equal(ids.size, DEBLOAT_CATALOGUE.length);
  const rust = readFileSync(
    new URL('../src-tauri/src/debloat.rs', import.meta.url), 'utf8');
  for (const entry of DEBLOAT_CATALOGUE) {
    assert.ok(rust.includes(entry.path),
      `${entry.id}: key ${entry.path} missing from debloat.rs allowlist`);
    // Exact native tuple: id + path + value name on one catalogue line,
    // so an arbitrary value under an allowlisted key cannot be written.
    const tuple = rust.split('\n').find((l) =>
      l.includes(`("${entry.id}",`) && l.includes(entry.path) &&
      l.includes(`"${entry.valueName}"`));
    assert.ok(tuple, `${entry.id}: exact tuple missing from debloat.rs catalogue`);
    const apply = typeof entry.recommended === 'number'
      ? `RegWrite::Dword(${entry.recommended})`
      : `RegWrite::Text("${entry.recommended}")`;
    assert.ok(tuple!.includes(apply),
      `${entry.id}: apply value ${apply} missing from debloat.rs tuple`);
    assert.ok(entry.plain.length > 20, `${entry.id} needs plain words`);
  }
  const categories = new Set(DEBLOAT_CATALOGUE.map((e) => e.category));
  for (const c of ['Ads', 'AI', 'Edge', 'Privacy', 'Explorer', 'Taskbar',
    'Appearance', 'Gaming', 'System', 'Updates']) {
    assert.ok(categories.has(c as never), `missing category ${c}`);
  }
});

test('scan classifies available / applied / ignored / unknown honestly', () => {
  const first = DEBLOAT_CATALOGUE[0];
  const rows = scanRows([first],
    new Map([[first.id, first.recommended]]), noIgnore);
  assert.equal(rows[0].state, 'applied');
  assert.equal(scanRows([first], new Map([[first.id, undefined]]), noIgnore)[0].state,
    'available');
  assert.equal(scanRows([first], new Map([[first.id, null]]), noIgnore)[0].state,
    'unknown');
  assert.equal(scanRows([first], new Map([[first.id, first.recommended]]),
    new Set([first.id]))[0].state, 'ignored');
});

test('initial ticks: defaults only, never applied/ignored, group keeps one', () => {
  const rows = scanned({});
  const ticked = initialSelection(rows);
  for (const id of ticked) {
    const row = rows.find((r) => r.entry.id === id)!;
    assert.equal(row.state, 'available');
    assert.ok(row.entry.defaultSelected || row.entry.group);
  }
  const searchTicks = [...ticked].filter((id) => id.startsWith('taskbar-search'));
  assert.ok(searchTicks.length <= 1);
  // A profile overrides defaults, but ignored rows stay untickable.
  const ignoredId = DEBLOAT_CATALOGUE[0].id;
  const withIgnore = scanRows(DEBLOAT_CATALOGUE, new Map(),
    new Set([ignoredId]));
  const profileTicks = initialSelection(withIgnore,
    {name: 'x', tweaks: [ignoredId], apps: []});
  assert.ok(!profileTicks.has(ignoredId));
});

test('toggle honours group exclusivity; search keeps ticks', () => {
  const rows = scanned({'taskbar-search-hide': 2, 'taskbar-search-icon': 2});
  let ticked = toggleSelection(rows, new Set(), 'taskbar-search-hide');
  ticked = toggleSelection(rows, ticked, 'taskbar-search-icon');
  assert.ok(!ticked.has('taskbar-search-hide'));
  assert.ok(ticked.has('taskbar-search-icon'));
  const visible = filterRows(rows, 'copilot');
  assert.ok(visible.length >= 2);
  assert.ok(ticked.has('taskbar-search-icon'), 'tick survives filtering out');
});

test('apply plan skips applied rows; restore plan only applied, restorable rows', () => {
  const rows = scanned({
    'ads-tips-suggestions': 0, // already applied
    'privacy-advertising-id': 1, // available
  });
  const ticked = new Set(['ads-tips-suggestions', 'privacy-advertising-id']);
  assert.deepEqual(planSteps(rows, ticked, 'apply').map((s) => s.entry.id),
    ['privacy-advertising-id']);
  const restore = planSteps(rows, ticked, 'restore');
  assert.deepEqual(restore.map((s) => s.entry.id), ['ads-tips-suggestions']);
  assert.equal(restore[0].write, null, 'restore deletes the value (documented default)');
});

test('verdict is readback, not the write not throwing', () => {
  const rows = scanned({'privacy-advertising-id': 1});
  const [step] = planSteps(rows, new Set(['privacy-advertising-id']), 'apply');
  assert.equal(verdictFor(step, 0).ok, true);
  assert.equal(verdictFor(step, 1).ok, false, 'readback mismatch must fail');
  assert.equal(verdictFor(step, 0, 'access denied').ok, false);
});

test('report names admin failures and restart needs, restarts nothing itself', () => {
  const rows = scanned({'ai-recall-off': 0, 'ads-start-recommendations': 1});
  const steps = planSteps(rows,
    new Set(['ai-recall-off', 'ads-start-recommendations']), 'apply');
  const results = steps.map((s) =>
    verdictFor(s, s.entry.id === 'ai-recall-off' ? 0 : s.write,
      s.entry.id === 'ai-recall-off' ? 'Access is denied.' : undefined));
  const report = buildReport(results);
  assert.equal(report.applied, 1);
  assert.equal(report.failed, 1);
  assert.deepEqual(report.adminFailures, ['Recall snapshots off (machine policy)']);
  assert.equal(report.needsExplorerRestart, true);
  assert.match(reportToText(report), /run AnF as administrator/);
  assert.match(reportToText(report), /Nothing restarts on its own/);
});

test('protected apps are refused; bloatware candidates are only marked', () => {
  const base = {name: 'x', nonRemovable: false, isFramework: false, isResourcePackage: false};
  assert.ok(appRemovalRefusal({...base, packageFamily: 'Microsoft.WindowsStore_8wekyb3d8bbwe'}));
  assert.ok(appRemovalRefusal({...base, packageFamily: 'Microsoft.VCLibs.140.00_x', isFramework: true}));
  assert.ok(appRemovalRefusal({...base, packageFamily: 'Foo.Bar_x', nonRemovable: true}));
  assert.equal(appRemovalRefusal({...base, packageFamily: 'Microsoft.BingNews_8wekyb3d8bbwe'}), null);
  // Case cannot bypass protection, and shell-critical packages added
  // in hostile review are refused in the panel as well as natively.
  assert.ok(appRemovalRefusal({...base, packageFamily: 'microsoft.windowsstore_x'}));
  assert.ok(appRemovalRefusal({...base, packageFamily: 'Microsoft.LockApp_x'}));
  assert.ok(appRemovalRefusal({...base, packageFamily: 'MicrosoftWindows.Client.WebExperience_x'}));
  assert.ok(appRemovalRefusal({...base, packageFamily: 'Microsoft.MicrosoftEdge.Stable_x'}));
});

test('profile round-trip: state reached, not one run; junk is rejected', () => {
  const rows = scanned({'ads-tips-suggestions': 0});
  const profile = profileFromState('Workshop', rows, ['Microsoft.BingNews_x']);
  assert.ok(profile.tweaks.includes('ads-tips-suggestions'));
  assert.deepEqual(parseProfile(JSON.stringify(profile)), profile);
  assert.throws(() => parseProfile('not json'));
  assert.deepEqual(parseProfile('{"name":1,"tweaks":"x"}'),
    {name: 'Untitled profile', tweaks: [], apps: []});
});

test('plugin entries add, replace by id, and refuse dangerous paths', () => {
  const plugin = JSON.stringify([{
    id: 'ads-tips-suggestions', category: 'Ads', title: 'My corrected entry',
    plain: 'Corrected.', path: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager',
    valueName: 'SubscribedContent-338387Enabled', recommended: 0,
  }, {
    id: 'custom-one', category: 'System', title: 'Custom', plain: 'Mine.',
    path: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
    valueName: 'TaskbarAl', recommended: 0,
  }]);
  const merged = mergePluginEntries(DEBLOAT_CATALOGUE, plugin);
  assert.equal(merged.added, 1);
  assert.equal(merged.replaced, 1);
  assert.equal(merged.entries.find((e) => e.id === 'ads-tips-suggestions')!.title,
    'My corrected entry');
  assert.throws(() => mergePluginEntries(DEBLOAT_CATALOGUE, JSON.stringify([{
    id: 'evil', title: 'Evil', path: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
    valueName: 'x', recommended: 'calc',
  }])), /not allowed|missing/);
  assert.throws(() => mergePluginEntries(DEBLOAT_CATALOGUE, '{"nope":1}'));
});

test('AI explain payload is only the one entry', () => {
  const payload = explainPayload(DEBLOAT_CATALOGUE[0]);
  assert.deepEqual(Object.keys(payload).sort(),
    ['admin', 'category', 'path', 'plain', 'recommended', 'restart',
      'restore', 'title', 'valueName']);
});

test('.reg export is portable, labelled, and escapes strings', () => {
  const rows = scanned({'privacy-location-deny': 'Allow', 'ads-tips-suggestions': 1});
  const steps = planSteps(rows,
    new Set(['privacy-location-deny', 'ads-tips-suggestions']), 'apply');
  const reg = selectionToRegFile(steps);
  assert.match(reg, /Windows Registry Editor Version 5\.00/);
  assert.match(reg, /Review before merging/);
  assert.match(reg, /"Value"="Deny"/);
  assert.match(reg, /dword:00000000/);
  assert.match(reg, /HKEY_CURRENT_USER/);
  const tricky = selectionToRegFile([{...steps[0],
    entry: {...steps[0].entry, valueName: 'A\\B"C'}, write: 'x\\y"z'}]);
  assert.match(tricky, /"A\\\\B\\"C"="x\\\\y\\"z"/);
});

test('hostile review: unknown rows untickable, undo receipt, plugin cannot inject', () => {
  // Unreadable row: cannot tick, cannot plan.
  const rows = scanRows(DEBLOAT_CATALOGUE,
    new Map([['ads-tips-suggestions', null]]), noIgnore);
  const unknown = rows.find((r) => r.entry.id === 'ads-tips-suggestions')!;
  assert.equal(unknown.state, 'unknown');
  assert.ok(!toggleSelection(rows, new Set(), unknown.entry.id).has(unknown.entry.id));
  assert.equal(planSteps(rows, new Set([unknown.entry.id]), 'apply').length, 0);
  // Undo receipt names the before value.
  const avail = scanned({'privacy-advertising-id': 1});
  const [step] = planSteps(avail, new Set(['privacy-advertising-id']), 'apply');
  const text = reportToText(buildReport([verdictFor(step, 0, undefined, 1)]));
  assert.match(text, /was 1, now 0/);
  assert.match(text, /Undo receipt/);
  // Missing native result shape: readback null + error is a failure,
  // and a delete step with unreadable readback never passes.
  const del = planSteps(scanned({'ads-tips-suggestions': 0}),
    new Set(['ads-tips-suggestions']), 'restore')[0];
  assert.equal(verdictFor(del, null, 'no result', null).ok, false);
  assert.equal(verdictFor(del, null).ok, false);
  // Plugin: newline title (.reg injection), non-DWORD, self-ticking.
  const base = {id: 'custom-x', title: 'X', plain: 'Mine.',
    path: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
    valueName: 'TaskbarAl', recommended: 0};
  assert.throws(() => mergePluginEntries(DEBLOAT_CATALOGUE,
    JSON.stringify([{...base, title: 'x\n[HKEY_LOCAL_MACHINE\\evil]'}])));
  assert.throws(() => mergePluginEntries(DEBLOAT_CATALOGUE,
    JSON.stringify([{...base, recommended: -1}])));
  assert.throws(() => mergePluginEntries(DEBLOAT_CATALOGUE,
    JSON.stringify([{...base, recommended: 1.5}])));
  const merged = mergePluginEntries(DEBLOAT_CATALOGUE,
    JSON.stringify([{...base, defaultSelected: true}]));
  assert.equal(merged.entries.find((e) => e.id === 'custom-x')!.defaultSelected, false);
  // .reg export refuses a non-DWORD instead of writing garbage.
  assert.throws(() => selectionToRegFile([{...step, write: -1}]));
});

test('Bloatynosy Origin: MIT portable pointer, warnings travel with it', () => {
  assert.deepEqual(validateExternalDebloatTools(), []);
  const tool = EXTERNAL_DEBLOAT_TOOLS.find((t) => t.id === 'bloatynosy-origin');
  assert.ok(tool);
  assert.equal(tool.licence, 'MIT');
  assert.equal(tool.portable, true);
  assert.equal(tool.preselectsApps, false);
  assert.equal(tool.url, 'https://github.com/builtbybel/Bloatynosy');
  const steps = externalToolChecklist(tool).join('\n');
  assert.match(steps, /never preselects apps/);
  assert.match(steps, /restore point first/);
  assert.match(steps, /no undo/);
  assert.match(steps, /not permanent against Windows updates/);
  // It is a pointer, not a catalogue entry: no registry row, so the
  // native allowlist can never be asked to run it.
  assert.ok(!DEBLOAT_CATALOGUE.some((e) => e.id === tool.id));
  // Poison: preselecting apps or dropping warnings fails validation.
  const poison = [{...tool, preselectsApps: true as never}];
  assert.ok(validateExternalDebloatTools(poison)
    .some((p) => p.includes('never preselect')));
  assert.ok(validateExternalDebloatTools([{...tool, warnings: []}])
    .some((p) => p.includes('restore-point')));
});
