import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFleetHealth, fleetReceiptToJson, fleetReceiptToMarkdown,
  parseFleetRoster, syntheticFleetRoster,
} from '../../shared/domain/fleet-health.js';

const NOW = '2026-12-25T22:41:00.000Z';

test('synthetic 14-bot roster: 10 healthy, one of each named failure', () => {
  const r = checkFleetHealth(syntheticFleetRoster(NOW), { now: NOW });
  assert.equal(r.total, 14);
  assert.equal(r.healthy, 10);
  assert.equal(r.counts['stale-path'], 1);
  assert.equal(r.counts['wrong-tz'], 1);
  assert.equal(r.counts['no-ACK'], 1);
  assert.equal(r.counts['oversized-prompt'], 1);
  assert.match(r.summary, /^10\/14 healthy/);
  const byName = Object.fromEntries(r.bots.map((b) => [b.name, b]));
  assert.equal(byName.Master.verdict, 'healthy');
  assert.equal(byName.Master.skillsCount, 0);
  assert.equal(byName.Archivist.verdict, 'stale-path');
  assert.equal(byName.Scheduler.verdict, 'wrong-tz');
  assert.match(byName.Scheduler.issues.join(' '), /America\/New_York" is not America\/Chicago/);
  assert.equal(byName.Newcomer.verdict, 'no-ACK');
  assert.match(byName.Newcomer.issues.join(' '), /never run/);
  assert.equal(byName.Omnibus.verdict, 'oversized-prompt');
  assert.match(byName.Omnibus.issues.join(' '), /31 skills/);
});

test('parser whitelists fields: secrets and webhook URLs never reach the receipt', () => {
  const roster = parseFleetRoster(JSON.stringify({ bots: [{
    name: 'Master', model: 'auto:mausbot', workspacePath: 'bots/master',
    promptChars: 100, skillsCount: 0, briefAck: true, appsLocked: true,
    routine: { cron: '48 6 * * *', timezone: 'America/Chicago',
      nextRun: '2026-12-26T12:48:00.000Z' },
    lastRun: { status: 'completed', at: NOW },
    apiKey: 'sk-secret-value', webhookUrl: 'https://example.invalid/hook?token=abc',
    token: 'do-not-keep',
  }] }));
  assert.equal(roster[0].routine?.tz, 'America/Chicago');
  assert.equal(roster[0].lastRunStatus, 'completed');
  const r = checkFleetHealth(roster, { now: NOW });
  assert.equal(r.bots[0].verdict, 'healthy');
  for (const out of [fleetReceiptToMarkdown(r), fleetReceiptToJson(r)]) {
    assert.equal(out.includes('sk-secret-value'), false);
    assert.equal(out.includes('do-not-keep'), false);
    assert.equal(out.includes('webhook'), false);
  }
});

test('wrong model, unlocked apps, failed run, overdue and duplicate are named', () => {
  const base = syntheticFleetRoster(NOW)[0];
  const r = checkFleetHealth([
    { ...base, name: 'Drifty', model: 'some-other-model', appsLocked: false },
    { ...base, name: 'Stuck', lastRunStatus: 'failed',
      routine: { cron: '0 8 * * *', tz: 'America/Chicago',
        nextRun: '2026-12-25T00:00:00.000Z', paused: false } },
    { ...base, name: 'Twin' }, { ...base, name: 'twin' },
    { ...base, name: 'Paused', routine: { cron: '0 8 * * *',
      tz: 'America/Chicago', nextRun: null, paused: true } },
    { ...base, name: 'Lost', workspacePath: '' },
  ], { now: NOW });
  const byName = Object.fromEntries(r.bots.map((b) => [b.name, b]));
  assert.equal(byName.Drifty.verdict, 'needs-attention');
  assert.match(byName.Drifty.issues.join(' '), /not the fleet chain/);
  assert.match(byName.Drifty.issues.join(' '), /apps not locked/);
  assert.match(byName.Stuck.issues.join(' '), /last run failed/);
  assert.match(byName.Stuck.issues.join(' '), /already past/);
  assert.match(byName.twin.issues.join(' '), /duplicate bot name/);
  assert.equal(byName.Paused.verdict, 'healthy'); // paused is noted, not failed
  assert.equal(byName.Lost.verdict, 'stale-path');
});

test('expected path prefix catches a live-looking but wrong root', () => {
  const base = syntheticFleetRoster(NOW)[0];
  const r = checkFleetHealth([{ ...base, workspacePath: 'elsewhere/master' }],
    { now: NOW, expectedPathPrefix: 'bots/' });
  assert.equal(r.bots[0].verdict, 'stale-path');
  assert.match(r.bots[0].issues.join(' '), /outside the expected root/);
});

test('receipt markdown leads with snapshot honesty and escapes pipes', () => {
  const base = syntheticFleetRoster(NOW)[0];
  const r = checkFleetHealth([{ ...base, name: 'A|B' }], { now: NOW });
  const md = fleetReceiptToMarkdown(r);
  assert.match(md, /pasted roster snapshot only — no live fleet/);
  assert.match(md, /\| A\\\|B \| healthy \|/);
  const bs = fleetReceiptToMarkdown(checkFleetHealth([{ ...base, name: 'C:\\bots' }], { now: NOW }));
  assert.match(bs, /C:\\\\bots/);
  assert.match(md, /America\/Chicago/);
  assert.match(md, /auto:mausbot/);
});

test('bad rosters refuse plainly; empty roster judges nothing', () => {
  assert.throws(() => parseFleetRoster('not json'), /not valid JSON/);
  assert.throws(() => parseFleetRoster('{"nope":1}'), /"bots" array/);
  assert.throws(() => parseFleetRoster('[{"model":"x"}]'), /no name/);
  const r = checkFleetHealth([], { now: NOW });
  assert.equal(r.total, 0);
  assert.match(r.summary, /nothing judged/);
});
