import {h} from '../views/dom';
import {
  MIGRATION_CHECKED, claimCheck20Tb, compareStacks, evaluateMachine,
  migrationAgeDays, migrationPlan, stackReceipt,
  type AccountAversion, type MachineInput, type StackInput, type WindowsAppsNeed,
} from '../../../shared/domain/migration-zero-bill';

// Migration + zero-bill desk. Both calculators run on this device
// over figures checked 2026-12-28. Manual, labelled: installing an
// OS, creating accounts, deploying and paying are user actions —
// this panel creates nothing and calls no provider. Exports are
// one-click in-app text downloads.
const TARGET = 'min-height:48px;min-width:48px';
export function createMigrationZeroBillPanel() {
  const num = (label: string, value: string) => {
    const input = h('input', {type: 'number', value, min: '0', step: 'any',
      'aria-label': label, style: TARGET});
    return {input, el: h('label', {style: TARGET}, `${label} `, input),
      v: () => Number(input.value) || 0};
  };
  const check = (label: string, on: boolean) => {
    const input = h('input', {type: 'checkbox', 'aria-label': label,
      style: 'width:48px;height:48px'});
    input.checked = on;
    return {input, el: h('label', {style: TARGET}, `${label} `, input),
      v: () => input.checked};
  };
  const sel = <T extends string>(label: string, opts: [T, string][]) => {
    const input = h('select', {'aria-label': label, style: TARGET},
      ...opts.map(([v, t]) => h('option', {value: v, text: t})));
    return {input, el: h('label', {style: TARGET}, `${label} `, input),
      v: () => input.value as T};
  };
  const download = (name: string, text: () => string, out: HTMLElement) => {
    const btn = h('button', {type: 'button', text: name, style: TARGET});
    btn.addEventListener('click', () => {
      try {
        const url = URL.createObjectURL(new Blob([text()], {type: 'text/plain'}));
        const a = h('a', {href: url, download: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.txt'});
        document.body.append(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
      } catch (e) { out.textContent = `Cannot download: ${(e as Error).message}`; }
    });
    return btn;
  };
  // --- OS migration ---
  const ram = num('RAM GB', '8'), disk = num('Free disk GB', '120'),
    cores = num('CPU cores', '4'), backup = num('Backup drive GB', '500'),
    keep = num('Data to keep GB', '80');
  const cpuOk = check('CPU on Windows 11 supported list', false),
    tpm = check('TPM 2.0', false), secure = check('Secure Boot capable', true),
    virt = check('Virtualisation on', true),
    pro = check('Own Windows 11 Pro licence', false),
    encrypt = check('Want full-disk encryption', true);
  const apps = sel<WindowsAppsNeed>('Windows programs needed', [
    ['none', 'None'], ['office-files', 'Office files only'],
    ['windows-only', 'Windows-only programs'],
    ['kernel-anticheat', 'Kernel anti-cheat games']]);
  const account = sel<AccountAversion>('Account stance', [
    ['none', 'No preference'], ['prefer-local', 'Prefer local account'],
    ['must-no-account', 'Must have no account']]);
  const machine = (): MachineInput => ({ramGb: ram.v(), diskFreeGb: disk.v(),
    cpuCores: cores.v(), cpuSupportedWin11: cpuOk.v(), tpm2: tpm.v(),
    secureBoot: secure.v(), virtualization: virt.v(), windowsApps: apps.v(),
    hasWin11ProLicence: pro.v(), accountAversion: account.v(),
    backupDriveGb: backup.v(), dataToKeepGb: keep.v(),
    wantsEncryption: encrypt.v()});
  const osOut = h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere',
    'aria-live': 'polite'});
  const renderOs = () => {
    try {
      osOut.textContent = evaluateMachine(machine()).map((v) =>
        `${v.fits ? '[fits]' : '[no]  '} ${v.headline} (score ${v.score})` +
        v.blockers.map((x) => `\n  blocker: ${x}`).join('') +
        v.warnings.map((x) => `\n  warning: ${x}`).join('')).join('\n');
    } catch (e) { osOut.textContent = `Cannot calculate: ${(e as Error).message}`; }
  };
  // --- Zero-bill stack ---
  const visitors = num('Visitors / month', '30000'),
    bandwidth = num('Site bandwidth GB/mo', '80'),
    stored = num('Stored files GB', '20'),
    fileEgress = num('File egress GB/mo', '200'),
    dbGb = num('Database GB', '0.4'),
    dbHours = num('DB active hours/day', '6'),
    dbCu = num('DB average CU', '0.25'),
    dbEgress = num('DB egress GB/mo', '2');
  const commercial = check('Commercial site', false);
  const stack = (): StackInput => ({visitorsMonth: visitors.v(),
    siteBandwidthGb: bandwidth.v(), storedGb: stored.v(),
    fileEgressGb: fileEgress.v(), dbGb: dbGb.v(),
    dbActiveHoursPerDay: dbHours.v(), dbAvgCu: dbCu.v(),
    dbEgressGb: dbEgress.v(), commercial: commercial.v()});
  const stackOut = h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere',
    'aria-live': 'polite'});
  const renderStack = () => {
    try {
      const r = compareStacks(stack());
      const fmt = (x: typeof r.a) =>
        `${x.name}: $${x.totalUsd.toFixed(2)}/mo${x.freeTierFits ? ' (free tiers)' : ''}` +
        x.lines.map((l) => `\n  ${l.label}: $${l.usd.toFixed(2)} — ${l.note}`).join('') +
        x.warnings.map((w) => `\n  warning: ${w}`).join('');
      stackOut.textContent = `${fmt(r.a)}\n\n${fmt(r.b)}\n\n` +
        `Cheaper: ${r.cheaper} (saves $${r.savingUsd.toFixed(2)}/mo)\n` +
        `20 TB claim check: ${claimCheck20Tb().verdict}`;
    } catch (e) { stackOut.textContent = `Cannot calculate: ${(e as Error).message}`; }
  };
  const osFields = [ram, disk, cores, backup, keep, cpuOk, tpm, secure, virt, pro, encrypt, apps, account];
  const stackFields = [visitors, bandwidth, stored, fileEgress, dbGb, dbHours, dbCu, dbEgress, commercial];
  for (const f of osFields) f.input.addEventListener('input', renderOs);
  for (const f of stackFields) f.input.addEventListener('input', renderStack);
  renderOs(); renderStack();
  return h('section', {class: 'migration-zero-bill-panel'},
    h('h3', {text: 'Migration + zero-bill desk'}),
    h('p', {class: 'hint', text:
      `Calculators run here on figures checked ${MIGRATION_CHECKED}` +
      (migrationAgeDays() > 45 ? ' (STALE — re-check sources)' : '') +
      '. Manual, labelled: installing an OS, signups, deploys and ' +
      'payments are your actions; nothing is created here.'}),
    h('h4', {text: 'Will this machine migrate? (Wild OS / Windows 11 / generic Linux)'}),
    ...osFields.map((f) => f.el), osOut,
    download('Download migration plan', () => migrationPlan(machine()), osOut),
    h('h4', {text: 'Zero-bill stack (Neon+Pages+R2 vs Supabase+Vercel+S3)'}),
    ...stackFields.map((f) => f.el), stackOut,
    download('Download stack receipt', () => stackReceipt(stack()), stackOut));
}
