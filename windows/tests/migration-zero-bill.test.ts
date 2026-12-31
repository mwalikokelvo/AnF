import assert from 'node:assert/strict';
import test from 'node:test';
import {
  claimCheck20Tb, compareStacks, evaluateMachine, migrationAgeDays,
  migrationPlan, r2StorageUsd, s3EgressUsd, stackReceipt,
  type MachineInput, type StackInput,
} from '../../shared/domain/migration-zero-bill';

const oldPc: MachineInput = {ramGb: 8, diskFreeGb: 120, cpuCores: 4,
  cpuSupportedWin11: false, tpm2: false, secureBoot: true,
  virtualization: true, windowsApps: 'office-files',
  hasWin11ProLicence: false, accountAversion: 'must-no-account',
  backupDriveGb: 500, dataToKeepGb: 80, wantsEncryption: true};
const smallSite: StackInput = {visitorsMonth: 30000, siteBandwidthGb: 80,
  storedGb: 20, fileEgressGb: 200, dbGb: 0.4, dbActiveHoursPerDay: 6,
  dbAvgCu: 0.25, dbEgressGb: 2, commercial: false};

test('old PC: Wild OS + generic Linux fit, Windows 11 blocked honestly', () => {
  const v = Object.fromEntries(evaluateMachine(oldPc).map((x) => [x.os, x]));
  assert.equal(v['Wild OS (Linux, Windows-like layout)'].fits, true);
  assert.equal(v['Generic Linux desktop'].fits, true);
  assert.equal(v['Windows 11'].fits, false);
  assert.ok(v['Windows 11'].blockers.some((b) => b.includes('TPM')));
  assert.ok(v['Windows 11'].blockers.some((b) => b.includes('Microsoft account')));
});

test('Windows-only apps: Pro licence + RAM gates, anti-cheat hard block', () => {
  const needWin = {...oldPc, windowsApps: 'windows-only' as const};
  const wild = evaluateMachine(needWin).find((x) => x.os.startsWith('Wild'))!;
  assert.equal(wild.fits, false);
  assert.ok(wild.blockers.some((b) => b.includes('Pro licence')));
  const withPro = evaluateMachine({...needWin, hasWin11ProLicence: true})
    .find((x) => x.os.startsWith('Wild'))!;
  assert.equal(withPro.fits, true);
  const lowRam = evaluateMachine({...needWin, hasWin11ProLicence: true, ramGb: 4})
    .find((x) => x.os.startsWith('Wild'))!;
  assert.equal(lowRam.fits, false);
  const cheat = evaluateMachine({...needWin, hasWin11ProLicence: true,
    windowsApps: 'kernel-anticheat' as const, ramGb: 32})
    .find((x) => x.os.startsWith('Wild'))!;
  assert.equal(cheat.fits, false);
  assert.throws(() => evaluateMachine({...oldPc, ramGb: -1}));
});

test('migration plan: backup gate, recovery key once, checksum, sources', () => {
  const plan = migrationPlan(oldPc);
  assert.ok(plan.includes('recovery key'));
  assert.ok(plan.includes('SHA256SUMS'));
  assert.ok(plan.includes('wildos.io') || plan.includes('github.com/wildorigins'));
  const noBackup = migrationPlan({...oldPc, backupDriveGb: 10});
  assert.ok(noBackup.includes('STOP: backup drive'));
});

test('zero-bill: small site is $0-ish on A, S3 egress bills on B', () => {
  const r = compareStacks(smallSite);
  // Neon free (45 CU-hrs), Pages $0, R2 (20-10)*0.015 = $0.15
  assert.equal(r.a.totalUsd, 0.15);
  // Supabase free + Hobby free + S3 20*0.023 + egress (200-100)*0.09 = 9.46
  assert.equal(r.b.totalUsd, 9.46);
  assert.equal(r.cheaper, r.a.name);
  assert.equal(r.cuHours, 45);
});

test('commercial + viral bandwidth: Vercel Pro overage, Pages stays $0', () => {
  const r = compareStacks({...smallSite, commercial: true,
    siteBandwidthGb: 2000, visitorsMonth: 500000, dbGb: 2,
    dbActiveHoursPerDay: 24, dbAvgCu: 1});
  const vercel = r.b.lines.find((l) => l.label.startsWith('Vercel'))!;
  assert.equal(vercel.usd, 170); // 20 + (2000-1000)*0.15
  const pages = r.a.lines.find((l) => l.label.includes('Pages'))!;
  assert.equal(pages.usd, 0);
  const neon = r.a.lines.find((l) => l.label.startsWith('Neon'))!;
  assert.ok(neon.usd > 0); // 720 CU-hrs over free allowance
  assert.throws(() => compareStacks({...smallSite, dbActiveHoursPerDay: 25}));
  assert.throws(() => compareStacks({...smallSite, storedGb: Number.NaN}));
});

test('20 TB claim check: units conflated, direction right', () => {
  const c = claimCheck20Tb('2026-12-28');
  assert.equal(c.r2Store20TbUsd, 299.85);
  assert.equal(c.s3Store20TbUsd, 460);
  assert.equal(c.r2Egress20TbUsd, 0);
  assert.equal(c.s3Egress20TbUsd, 1741.5);
  assert.equal(c.r2Store1TbUsd, 14.85);
  assert.equal(s3EgressUsd(50), 0); // inside 100 GB free
  assert.equal(r2StorageUsd(110, '2027-02-01'), 1.85); // 2027 rate
});

test('receipt + staleness are explicit', () => {
  const receipt = stackReceipt(smallSite);
  assert.ok(receipt.includes('ZERO-BILL STACK RECEIPT'));
  assert.ok(receipt.includes('Manual, labelled'));
  assert.equal(migrationAgeDays('2026-12-28'), 0);
  assert.ok(migrationAgeDays('not-a-date') > 45);
  assert.ok(stackReceipt(smallSite, '2027-06-01').includes('STALE'));
});
