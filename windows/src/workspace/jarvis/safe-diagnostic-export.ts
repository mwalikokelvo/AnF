/** A deliberately small, local-only projection of the reported self-test.
 * Never spread the source report or serialize arbitrary strings.
 */
type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
const number = (value: unknown, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null;
const count = (value: unknown): number | null => {
  const n = number(value, 100_000);
  return n !== null && Number.isInteger(n) ? n : null;
};
function counts(value: unknown, key: 'wakes' | 'falseWakes') {
  const source = record(value), total = count(source.total), detected = count(source[key]);
  return total !== null && detected !== null && detected <= total
    ? { total, [key]: detected } : null;
}
const phaseNames = ['several_in_a_row', 'open_app', 'timer', 'typed_request', 'stop'] as const;

export function safeDiagnosticSummary(value: unknown) {
  const report = record(value);
  const result = report.result;
  if (result !== 'pass' && result !== 'fail' && result !== 'could_not_start') return null;
  const stats = record(report.systemStats);
  const ramMb = (bytes: unknown) => {
    const valid = number(bytes, 1024 ** 5);
    // NativeSystemStats uses a zero byte count for an unavailable OS measurement.
    return valid === null || valid === 0 ? null : Math.round(valid / 1024 ** 2);
  };
  const rows = Array.isArray(report.phase0Checks) ? report.phase0Checks.map(record) : [];
  const phase0Checks = Object.fromEntries(phaseNames.map(name => {
    const matches = rows.filter(row => row.check === name);
    return [name, matches.length === 1 && typeof matches[0].passed === 'boolean' ? matches[0].passed : null];
  }));
  return {
    schema: 'anf-safe-diagnostic-v1',
    version: typeof report.version === 'string' && report.version.trim() === report.version && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(report.version) ? report.version : null,
    reportedSelfTest: result,
    verification: 'UNVERIFIED',
    note: 'Reported self-test values may contain test fallbacks. They are not installed-device or real-load proof.',
    wakeClips: counts(report.wakeClips, 'wakes'),
    lookalikeClips: counts(report.lookalikeClips, 'falseWakes'),
    backgroundClips: counts(report.backgroundClips, 'falseWakes'),
    phase0Checks,
    reportedSystemSnapshot: {
      memoryTotalMb: ramMb(stats.memoryTotalBytes),
      memoryAvailableMb: ramMb(stats.memoryAvailableBytes),
      memoryUsedMb: ramMb(stats.memoryUsedBytes),
      cpuUsagePercent: number(stats.cpuUsagePercent, 100),
    },
    reportedTimingsMs: {
      firstSpokenSentence: number(report.firstSpokenSentenceMs, 3_600_000),
      bargeInStop: number(report.bargeInStopDelayMs, 3_600_000),
      firstModelCommand: number(record(report.modelCommandLatencies).firstModelCommandMs, 3_600_000),
    },
    coldStartUnderRealLoadMs: null,
    coreBriefing: 'UNVERIFIED',
    installedDeviceAndEars: 'UNVERIFIED',
    crashAndLogTail: 'not included',
  };
}

export function createSafeDiagnosticExport() {
  const root = document.createElement('details');
  root.className = 'jarvis-safe-diagnostic';
  root.style.cssText = 'flex:1 1 100%;min-width:0;max-width:100%';
  const summary = document.createElement('summary');
  summary.textContent = 'Safe diagnostic summary';
  summary.style.cssText = 'min-height:44px;line-height:44px;cursor:pointer';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const note = document.createElement('p');
  note.textContent = 'Review the local summary before sharing it. No raw logs, speech text or device identifiers are included. Nothing is sent.';
  const preview = document.createElement('pre');
  preview.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:18rem;overflow:auto';
  preview.setAttribute('aria-label', 'Diagnostic JSON preview');
  const download = document.createElement('button');
  download.type = 'button';
  download.className = 'jarvis-btn';
  download.style.minHeight = '44px';
  download.textContent = 'Download safe diagnostic JSON';
  root.append(summary, note, status, preview, download);
  let bytes: string | null = null;
  let generation = 0;
  function clear(message: string) {
    bytes = null;
    preview.textContent = '';
    preview.hidden = true;
    download.disabled = true;
    status.textContent = message;
  }
  clear('Run the existing self-test to create a summary.');
  download.addEventListener('click', () => {
    if (bytes === null) return;
    let url: string | undefined;
    try {
      url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'anf-safe-diagnostic.json';
      root.append(link);
      try { link.click(); } finally { link.remove(); }
    } catch {
      status.textContent = 'Could not download the summary. Try again.';
    } finally {
      if (url) { const used = url; setTimeout(() => URL.revokeObjectURL(used), 1000); }
    }
  });
  return {
    root,
    begin() {
      generation++;
      clear('Running self-test…');
      return generation;
    },
    complete(id: number, value: unknown) {
      if (id !== generation) return;
      const safe = safeDiagnosticSummary(value);
      if (!safe) { clear('No valid self-test result is available.'); return; }
      bytes = JSON.stringify(safe, null, 2) + '\n';
      preview.textContent = bytes;
      preview.hidden = false;
      download.disabled = false;
      status.textContent = 'Self-test reported: ' + safe.reportedSelfTest + '. Real-load and installed-device proof remain UNVERIFIED.';
    },
    fail(id: number) {
      if (id === generation) clear('No self-test result is available.');
    },
    dispose() {
      generation++;
      clear('No self-test result is available.');
    },
  };
}
