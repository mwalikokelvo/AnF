// OS-migration readiness + zero-bill stack calculator.
// Original logic built from claim-checked public figures (checked
// 2026-12-28, sources below). Nothing here copies any OS look or
// code, signs up for anything, or calls a provider: the maths runs
// locally and exports are plain-text files the user downloads.
// Manual, labelled: installing an OS, creating accounts, deploying
// and paying are user actions outside this desk.
export const MIGRATION_CHECKED = '2026-12-28';
export const MIGRATION_SOURCES: string[] = [
  'Wild OS repo (GPL-3.0-or-later, Debian 13/KDE, Windows mode = real Win11 Pro VM, not Wine): https://github.com/wildorigins/wildos',
  'Wild OS requirements (4 GB RAM / 40 GB min; Windows mode 8 GB+, ~26-30 GB, Pro licence): https://help.wildos.io/getting-started/system-requirements/',
  'Wild OS encryption/recovery key (on by default, key shown once): https://help.wildos.io/install/encryption-and-recovery-key/',
  'Wild OS backup (daily encrypted to own drive): https://help.wildos.io/apps/backup/',
  'Windows 11 minimums (4 GB / 64 GB / TPM 2.0 / Secure Boot / supported CPU / account): https://www.microsoft.com/en-gb/windows/windows-11-specifications',
  'Neon pricing (Free 100 CU-hrs + 1 GB/project, scale-to-zero; Launch $0.106/CU-hr, storage $0.35/GB-mo): https://neon.com/pricing',
  'Cloudflare Pages (static requests free+unlimited; Functions metered): https://developers.cloudflare.com/pages/functions/pricing',
  'Cloudflare R2 (10 GB free, egress free, $0.015/GB-mo rising to $0.0185 in 2027): https://developers.cloudflare.com/r2/pricing/',
  'Supabase (Free 500 MB DB, pauses after 1 idle week; Pro from $25): https://supabase.com/pricing',
  'Vercel (Hobby 100 GB non-commercial; Pro $20, 1 TB then ~$0.15/GB): https://vercel.com/pricing',
  'AWS S3 us-east-1 ($0.023/GB-mo; egress $0.09/GB first 10 TB after 100 GB free): https://aws.amazon.com/s3/pricing/',
];
export function migrationAgeDays(today: string = MIGRATION_CHECKED): number {
  const t = Date.parse(today);
  if (Number.isNaN(t)) return 9999;
  return Math.floor((t - Date.parse(MIGRATION_CHECKED)) / 86400000);
}
const round2 = (n: number): number => Math.round(n * 100) / 100;
function need(name: string, v: number, max = 1e9): number {
  if (!Number.isFinite(v) || v < 0 || v > max) {
    throw new Error(`${name} must be a number between 0 and ${max}`);
  }
  return v;
}

// ---------- 1. OS migration readiness ----------
export type WindowsAppsNeed = 'none' | 'office-files' | 'windows-only' | 'kernel-anticheat';
export type AccountAversion = 'none' | 'prefer-local' | 'must-no-account';
export interface MachineInput {
  ramGb: number; diskFreeGb: number; cpuCores: number;
  cpuSupportedWin11: boolean; tpm2: boolean; secureBoot: boolean;
  virtualization: boolean; windowsApps: WindowsAppsNeed;
  hasWin11ProLicence: boolean; accountAversion: AccountAversion;
  backupDriveGb: number; dataToKeepGb: number; wantsEncryption: boolean;
}
export interface OsVerdict {
  os: string; fits: boolean; score: number;
  blockers: string[]; warnings: string[]; headline: string;
}
export function evaluateMachine(m: MachineInput): OsVerdict[] {
  need('RAM GB', m.ramGb, 1024); need('free disk GB', m.diskFreeGb, 100000);
  need('CPU cores', m.cpuCores, 256); need('backup drive GB', m.backupDriveGb, 100000);
  need('data to keep GB', m.dataToKeepGb, 100000);
  const out: OsVerdict[] = [];
  const finish = (os: string, blockers: string[], warnings: string[]): void => {
    const fits = blockers.length === 0;
    out.push({os, fits, blockers, warnings,
      score: Math.max(0, 100 - blockers.length * 25 - warnings.length * 5),
      headline: fits ? `${os}: fits this machine on checked figures.`
        : `${os}: does not fit — ${blockers[0]}`});
  };
  { // Wild OS: 4 GB / 40 GB floor; Windows mode is a real Win11 Pro VM.
    const b: string[] = []; const w: string[] = [];
    if (m.ramGb < 4) b.push(`RAM ${m.ramGb} GB < 4 GB minimum`);
    if (m.diskFreeGb < 40) b.push(`free disk ${m.diskFreeGb} GB < 40 GB installer minimum (alongside Windows it wants ~45 GB free)`);
    if (m.cpuCores < 2) w.push('single-core CPU: expect a slow desktop');
    if (m.windowsApps === 'windows-only' || m.windowsApps === 'kernel-anticheat') {
      if (!m.hasWin11ProLicence) b.push('Windows programs need your own Windows 11 Pro licence (Home unsupported, Windows not bundled, not Wine)');
      if (!m.virtualization) b.push('Windows mode needs virtualisation switched on in firmware');
      if (m.ramGb < 8) b.push(`Windows mode needs 8 GB RAM or more (16 GB comfortable); you have ${m.ramGb} GB`);
      else if (m.ramGb < 16) w.push('Windows mode runs at 8 GB but 16 GB is the comfortable figure');
      if (m.diskFreeGb < 70) w.push('Windows mode adds ~26-30 GB on top of the 40 GB system space');
      if (m.windowsApps === 'kernel-anticheat') b.push('games with kernel anti-cheat will not run in Windows mode');
    }
    if (m.windowsApps === 'office-files') w.push('Word/Excel files open in the bundled office apps; complex layouts can shift');
    w.push('young beta, small tested-hardware range: try from USB/VM first, back up before installing');
    if (m.accountAversion !== 'none') w.push('no account, no advertising ID, no usage tracking claimed by the project (verify on its privacy page)');
    finish('Wild OS (Linux, Windows-like layout)', b, w);
  }
  { // Windows 11 official minimums.
    const b: string[] = []; const w: string[] = [];
    if (m.ramGb < 4) b.push(`RAM ${m.ramGb} GB < 4 GB minimum`);
    if (m.diskFreeGb < 64) b.push(`free disk ${m.diskFreeGb} GB < 64 GB minimum`);
    if (!m.cpuSupportedWin11) b.push('CPU not on the supported list (many pre-2018 chips are refused however fast)');
    if (!m.tpm2) b.push('TPM 2.0 required');
    if (!m.secureBoot) b.push('UEFI Secure Boot capability required');
    if (m.accountAversion === 'must-no-account') b.push('Home/Pro personal setup requires internet + a Microsoft account');
    else if (m.accountAversion === 'prefer-local') w.push('setup pushes a Microsoft account; local-only use is restricted');
    if (m.ramGb < 8) w.push('4 GB installs but is cramped in daily use');
    finish('Windows 11', b, w);
  }
  { // Generic mainstream Linux desktop (stated assumption, not a vendor quote).
    const b: string[] = []; const w: string[] = [];
    if (m.ramGb < 4) w.push('under 4 GB: pick a lightweight desktop variant');
    if (m.diskFreeGb < 25) b.push(`free disk ${m.diskFreeGb} GB < ~25 GB for a mainstream desktop install`);
    if (m.windowsApps === 'windows-only') w.push('Windows-only programs are not guaranteed (compatibility layers vary per app; a VM needs a Windows licence + RAM)');
    if (m.windowsApps === 'kernel-anticheat') b.push('kernel anti-cheat games generally refuse Linux/VMs');
    if (m.windowsApps === 'office-files') w.push('office files open in LibreOffice-class apps; complex layouts can shift');
    w.push('no vendor account needed; full-disk encryption is an installer choice on most distros, not always default');
    finish('Generic Linux desktop', b, w);
  }
  return out.sort((a, b2) => Number(b2.fits) - Number(a.fits) || b2.score - a.score);
}
export function migrationPlan(m: MachineInput): string {
  const verdicts = evaluateMachine(m);
  const lines: string[] = [
    'OS MIGRATION PLAN (generated locally; installing is a manual step)',
    `Machine: ${m.ramGb} GB RAM, ${m.diskFreeGb} GB free disk, ${m.cpuCores} cores, ` +
      `TPM2=${m.tpm2}, SecureBoot=${m.secureBoot}, virtualisation=${m.virtualization}, ` +
      `Win11-supported CPU=${m.cpuSupportedWin11}, Windows apps=${m.windowsApps}, ` +
      `Win11 Pro licence=${m.hasWin11ProLicence}, account stance=${m.accountAversion}`,
    '',
  ];
  for (const v of verdicts) {
    lines.push(`${v.fits ? '[fits]' : '[no]  '} ${v.headline} (score ${v.score})`);
    for (const x of v.blockers) lines.push(`  blocker: ${x}`);
    for (const x of v.warnings) lines.push(`  warning: ${x}`);
  }
  lines.push('', 'CHECKLIST (in order):');
  const backupOk = m.backupDriveGb >= m.dataToKeepGb && m.dataToKeepGb > 0;
  lines.push(backupOk
    ? `[ ] 1. Back up ${m.dataToKeepGb} GB to the ${m.backupDriveGb} GB drive, then open a few files from the backup to prove it reads.`
    : `[ ] 1. STOP: backup drive ${m.backupDriveGb} GB does not cover ${m.dataToKeepGb} GB of data to keep. Get a bigger drive first; no installer step before this.`);
  lines.push('[ ] 2. Download the ISO (~2.5 GB per official help; a video said 2.3 GB — trust the download page) and its SHA256SUMS; verify the checksum before writing an 8 GB+ USB stick (everything on the stick is erased).');
  lines.push('[ ] 3. Try the live USB session first: Wi-Fi, sound, display, printer. Beta software on untested hardware is the main risk.');
  lines.push(m.wantsEncryption
    ? '[ ] 4. Keep full-disk encryption ON (default). Choose a disk password of 8+ characters you will type at every start.'
    : '[ ] 4. You chose no encryption: anyone with the disk can read it. Reconsider; encryption is the default for a reason.');
  lines.push('[ ] 5. Save the recovery key the moment it is shown — it appears once and is not kept on the PC. USB stick or paper, stored away from the PC. Lose password AND key = data gone.');
  lines.push('[ ] 6. Pick the drive carefully in the installer; alongside Windows needs ~45 GB free and BitLocker/Fast Startup dealt with first.');
  if (m.windowsApps === 'windows-only') {
    lines.push('[ ] 7. Windows mode: confirm Pro licence (often in firmware), virtualisation on, 8 GB+ RAM, ~26-30 GB spare; test your must-have program before wiping anything.');
  }
  lines.push('[ ] 8. After first boot: set up the built-in encrypted daily backup to your own drive, write down its password separately, and make a restore point before updates.');
  lines.push('[ ] 9. Keep the old system/drive untouched for at least a week of real use before reusing it.');
  lines.push('', `Figures checked ${MIGRATION_CHECKED}; re-check sources before installing:`,
    ...MIGRATION_SOURCES.map((s) => `- ${s}`));
  return lines.join('\n');
}

// ---------- 2. Zero-bill stack calculator ----------
export interface StackInput {
  visitorsMonth: number; siteBandwidthGb: number; storedGb: number;
  fileEgressGb: number; dbGb: number; dbActiveHoursPerDay: number;
  dbAvgCu: number; dbEgressGb: number; commercial: boolean;
}
export interface StackLine {label: string; usd: number; note: string}
export interface StackResult {
  name: string; lines: StackLine[]; totalUsd: number;
  freeTierFits: boolean; warnings: string[];
}
export function s3EgressUsd(gb: number): number {
  need('egress GB', gb);
  let left = Math.max(0, gb - 100); // 100 GB/mo free, account-wide
  let cost = 0;
  for (const [cap, rate] of [[10000, 0.09], [40000, 0.085], [100000, 0.07], [Infinity, 0.05]] as const) {
    const take = Math.min(left, cap);
    cost += take * rate; left -= take;
    if (left <= 0) break;
  }
  return round2(cost);
}
export function r2StorageUsd(gb: number, today: string = MIGRATION_CHECKED): number {
  need('stored GB', gb);
  const rate = today >= '2027-01-01' ? 0.0185 : 0.015; // 2027 rise, new subs
  return round2(Math.max(0, gb - 10) * rate);
}
export function compareStacks(s: StackInput, today: string = MIGRATION_CHECKED):
  {a: StackResult; b: StackResult; cheaper: string; savingUsd: number; cuHours: number} {
  need('visitors', s.visitorsMonth); need('site bandwidth GB', s.siteBandwidthGb);
  need('stored GB', s.storedGb); need('file egress GB', s.fileEgressGb);
  need('database GB', s.dbGb); need('DB active hours/day', s.dbActiveHoursPerDay, 24);
  need('DB average CU', s.dbAvgCu, 56); need('DB egress GB', s.dbEgressGb);
  const cuHours = round2(s.dbAvgCu * s.dbActiveHoursPerDay * 30);
  // Stack A: Neon + Cloudflare Pages + R2
  const aLines: StackLine[] = []; const aWarn: string[] = [];
  const neonFree = cuHours <= 100 && s.dbGb <= 1 && s.dbEgressGb <= 5;
  aLines.push(neonFree
    ? {label: 'Neon Free', usd: 0, note: `${cuHours} CU-hrs (<=100), ${s.dbGb} GB DB (<=1), scale-to-zero after 5 idle min`}
    : {label: 'Neon Launch (pay-as-you-use, no minimum)', usd: round2(cuHours * 0.106 + s.dbGb * 0.35 + Math.max(0, s.dbEgressGb - 500) * 0.09),
       note: `${cuHours} CU-hrs x $0.106 + ${s.dbGb} GB x $0.35; idle compute $0, storage still bills`});
  aLines.push({label: 'Cloudflare Pages (static)', usd: 0,
    note: `${s.siteBandwidthGb} GB static bandwidth: free+unlimited; dynamic Functions are metered (100k req/day free)`});
  if (s.visitorsMonth > 100000) aWarn.push('visitor volume may exceed free Functions requests if pages are dynamic; static assets stay free');
  aLines.push({label: 'Cloudflare R2', usd: r2StorageUsd(s.storedGb, today),
    note: `${s.storedGb} GB stored (10 GB free), ${s.fileEgressGb} GB egress at $0; ops free up to 1M writes/10M reads`});
  const a: StackResult = {name: 'Neon + Cloudflare Pages + R2', lines: aLines,
    totalUsd: round2(aLines.reduce((t, l) => t + l.usd, 0)),
    freeTierFits: neonFree && r2StorageUsd(s.storedGb, today) === 0, warnings: aWarn};
  // Stack B: Supabase + Vercel + S3
  const bLines: StackLine[] = []; const bWarn: string[] = [];
  const supaFree = s.dbGb <= 0.5 && s.dbEgressGb <= 5;
  if (s.dbActiveHoursPerDay === 0) bWarn.push('Supabase Free pauses after ~1 week of low activity (Neon Free does not pause, it scales to zero)');
  bLines.push(supaFree
    ? {label: 'Supabase Free', usd: 0, note: `${s.dbGb} GB DB (<=0.5), 2 active projects, pauses when idle a week`}
    : {label: 'Supabase Pro', usd: round2(25 + Math.max(0, s.dbGb - 8) * 0.125 + Math.max(0, s.dbEgressGb - 250) * 0.09),
       note: '$25/mo flat whether users come or not, incl. 8 GB disk + 250 GB egress'});
  const vercelFree = !s.commercial && s.siteBandwidthGb <= 100;
  if (s.commercial) bWarn.push('Vercel Hobby is non-commercial only; a commercial site needs Pro even at low traffic');
  bLines.push(vercelFree
    ? {label: 'Vercel Hobby', usd: 0, note: `${s.siteBandwidthGb} GB of 100 GB included, non-commercial`}
    : {label: 'Vercel Pro', usd: round2(20 + Math.max(0, s.siteBandwidthGb - 1000) * 0.15),
       note: `$20/mo incl. 1 TB transfer, then ~$0.15/GB (request-tier models vary; check billing page)`});
  bLines.push({label: 'AWS S3 (us-east-1)', usd: round2(s.storedGb * 0.023 + s3EgressUsd(s.fileEgressGb)),
    note: `${s.storedGb} GB x $0.023 storage + ${s.fileEgressGb} GB egress tiered from $0.09/GB (100 GB free)`});
  const b: StackResult = {name: 'Supabase + Vercel + S3', lines: bLines,
    totalUsd: round2(bLines.reduce((t, l) => t + l.usd, 0)),
    freeTierFits: supaFree && vercelFree && bLines[2].usd === 0, warnings: bWarn};
  const cheaper = a.totalUsd === b.totalUsd ? 'tie' : a.totalUsd < b.totalUsd ? a.name : b.name;
  return {a, b, cheaper, savingUsd: round2(Math.abs(a.totalUsd - b.totalUsd)), cuHours};
}
/** The video claim "store 20 TB: $15 instead of $1700", taken apart. */
export function claimCheck20Tb(today: string = MIGRATION_CHECKED) {
  return {
    r2Store20TbUsd: r2StorageUsd(20000, today),
    s3Store20TbUsd: round2(20000 * 0.023),
    r2Egress20TbUsd: 0,
    s3Egress20TbUsd: s3EgressUsd(20000),
    r2Store1TbUsd: r2StorageUsd(1000, today),
    verdict: 'As stated it mixes units: ~$15 is R2 storage for 1 TB, ~$1,700 is S3 egress for 20 TB. ' +
      'Storing 20 TB costs about $300/mo on R2 vs $460 on S3 (2026 rates); serving 20 TB out costs $0 on R2 vs about $1,742 on S3. Direction right, numbers conflated.',
  };
}
export function stackReceipt(s: StackInput, today: string = MIGRATION_CHECKED): string {
  const r = compareStacks(s, today);
  const c = claimCheck20Tb(today);
  const fmt = (x: StackResult): string[] => [
    `${x.name}: $${x.totalUsd.toFixed(2)}/month${x.freeTierFits ? ' (fits free tiers)' : ''}`,
    ...x.lines.map((l) => `  ${l.label}: $${l.usd.toFixed(2)} — ${l.note}`),
    ...x.warnings.map((w) => `  warning: ${w}`),
  ];
  return [
    'ZERO-BILL STACK RECEIPT (estimate from published rates, not a quote)',
    `Inputs: ${s.visitorsMonth} visitors/mo, ${s.siteBandwidthGb} GB site bandwidth, ` +
      `${s.storedGb} GB stored, ${s.fileEgressGb} GB file egress, DB ${s.dbGb} GB, ` +
      `active ${s.dbActiveHoursPerDay} h/day at ${s.dbAvgCu} CU (${r.cuHours} CU-hrs/mo), ` +
      `DB egress ${s.dbEgressGb} GB, commercial=${s.commercial}`,
    '', ...fmt(r.a), '', ...fmt(r.b), '',
    `Cheaper: ${r.cheaper} (saves $${r.savingUsd.toFixed(2)}/month on these inputs)`,
    `Claim check 20 TB: ${c.verdict}`,
    'Not modelled: request/ops overages beyond free allowances, seats, domains, taxes, support plans.',
    `Rates checked ${MIGRATION_CHECKED}${migrationAgeDays(today) > 45 ? ' — STALE, re-check before acting' : ''}:`,
    ...MIGRATION_SOURCES.map((x) => `- ${x}`),
    'Manual, labelled: accounts, deploys and payments are your taps; this desk creates nothing.',
  ].join('\n');
}
