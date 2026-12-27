import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  OFFER_CLAIMS, assessOssOffer, checkConnectorUrl, offerReceipt,
  planChain, type OssProfile,
} from '../src/workspace/offer-connector-truth.ts';

const base: OssProfile = {
  dependentRepos: 0, dependentPackages: 0, monthlyDownloads: 0,
  foundationCommitter: false, mergedExternalPrs: 0,
  externalContributors: 0, openssfScore: 0, githubAccountYears: 3,
  activeLast90Days: true, osiLicensedProject: true, ecosystemImpact: false,
};

test('a met bar plus clear gates means may-apply, never approved', () => {
  const a = assessOssOffer({ ...base, dependentRepos: 640 });
  assert.equal(a.verdict, 'may-apply');
  assert.deepEqual(a.barsMet, ['500+ dependent repositories']);
  assert.match(a.nextSteps.join(' '), /discretion/);
  assert.match(a.nextSteps.join(' '), /10,000/);
});

test('every published bar counts on its own', () => {
  for (const patch of [
    { dependentPackages: 100 }, { monthlyDownloads: 200_000 },
    { foundationCommitter: true }, { mergedExternalPrs: 100 },
    { externalContributors: 20 }, { openssfScore: 0.4 },
  ]) {
    assert.equal(assessOssOffer({ ...base, ...patch }).verdict, 'may-apply', JSON.stringify(patch));
  }
});

test('a failed general gate blocks even a met bar', () => {
  const a = assessOssOffer({ ...base, dependentRepos: 900, githubAccountYears: 1 });
  assert.equal(a.verdict, 'not-yet');
  assert.match(a.gatesFailed.join(' '), /2 years/);
});

test('below every bar: nearest gap named, inflation refused', () => {
  const a = assessOssOffer({ ...base, mergedExternalPrs: 80 });
  assert.equal(a.verdict, 'not-yet');
  assert.match(a.nearestGap ?? '', /20 more merged PRs/);
  assert.match(a.nextSteps.join(' '), /Do not inflate/);
});

test('ecosystem impact alone is discretionary-only', () => {
  const a = assessOssOffer({ ...base, ecosystemImpact: true });
  assert.equal(a.verdict, 'discretionary-only');
  assert.match(a.nextSteps.join(' '), /500 words/);
});

test('nonsense numbers never qualify anyone', () => {
  const a = assessOssOffer({ ...base, dependentRepos: Number.NaN, monthlyDownloads: -5 });
  assert.equal(a.verdict, 'not-yet');
  assert.equal(a.barsMet.length, 0);
});

test('claims card decomposes the hype honestly', () => {
  const text = OFFER_CLAIMS.map((c) => c.claim + c.truth).join(' ');
  assert.match(text, /discretionary/);
  assert.match(text, /not unlimited/);
  assert.match(text, /OAuth/);
  assert.match(text, /approval each/);
});

test('one-prompt chain splits into proposed steps, spend last-gated', () => {
  const steps = planChain('Post my new reel, email my list about it, and boost it with Meta ads');
  assert.deepEqual(steps.map((s) => s.kind), ['send', 'send', 'spend']);
  assert.match(steps[2].approval, /exact amount/);
  assert.match(steps[0].approval, /exact text/);
});

test('read and unknown steps are classified safely', () => {
  const steps = planChain('summarize my inbox then frobnicate the widget');
  assert.equal(steps[0].kind, 'read');
  assert.equal(steps[1].kind, 'write');
});

test('connector address: clean https passes, secrets refused', () => {
  assert.equal(checkConnectorUrl('https://connect.example.dev/mcp').ok, true);
  assert.equal(checkConnectorUrl('http://connect.example.dev/mcp').ok, false);
  assert.equal(checkConnectorUrl('https://user:pass@connect.example.dev/mcp').ok, false);
  const leaky = checkConnectorUrl('https://connect.example.dev/mcp?api_key=abc');
  assert.equal(leaky.ok, false);
  assert.match(leaky.problems.join(' '), /rotate/);
  assert.equal(checkConnectorUrl('not a url').ok, false);
});

test('receipt states what did not happen', () => {
  const a = assessOssOffer({ ...base, mergedExternalPrs: 12 });
  const receipt = offerReceipt(a, checkConnectorUrl('https://connect.example.dev/mcp'),
    planChain('email my list'), '2026-12-27');
  assert.match(receipt, /not yet eligible/);
  assert.match(receipt, /Not connected, not called/);
  assert.match(receipt, /Nothing was submitted, connected, sent or spent/);
  assert.match(receipt, /not verified against GitHub/);
});

test('credential-shaped chain input is redacted before preview and save', () => {
  const secret = 'sk-1234567890abcdefghij';
  const steps = planChain(
    `post my reel with api_key=${secret}, email alice@example.com the link ` +
    'https://connect.example.dev/mcp?token=abc123secret, boost it');
  const shown = steps.map((s) => s.text).join(' ');
  assert.ok(!shown.includes(secret), 'raw key echoed in a step');
  assert.ok(!shown.includes('alice@example.com'), 'private recipient echoed');
  assert.ok(!shown.includes('abc123secret'), 'token URL echoed');
  assert.ok(steps.some((s) => s.credentialRedacted));
  assert.match(shown, /\[redacted\]/);
  // Bearer and key=value shapes too.
  const bearer = planChain('send it with Bearer abcdefghijklmnopqrstuvwxyz');
  assert.ok(!bearer[0].text.includes('abcdefghijklmnopqrstuvwxyz'));
  // Receipt: proposed, never approved; no secret even from raw steps.
  const a = assessOssOffer({ ...base, mergedExternalPrs: 12 });
  const receipt = offerReceipt(a, null, steps, '2026-12-27');
  assert.match(receipt, /proposed steps \(nothing approved, nothing ran\)/);
  assert.ok(!receipt.includes('approved steps'));
  assert.ok(!receipt.includes(secret) && !receipt.includes('alice@example.com'));
  assert.match(receipt, /Credential-shaped text was removed/);
  const rawReceipt = offerReceipt(a, null,
    [{ text: `use ${secret}`, kind: 'write', approval: 'x', credentialRedacted: false }],
    '2026-12-27');
  assert.ok(!rawReceipt.includes(secret), 'receipt persisted a raw secret');
  // A clean chain is untouched.
  const clean = planChain('email my list, post my reel');
  assert.equal(clean[0].text, 'email my list');
  assert.ok(clean.every((s) => !s.credentialRedacted));
});

test('wired into the dashboard Home journey, not a stray file', () => {
  const dashboard = readFileSync(new URL('../src/workspace/dashboard.ts', import.meta.url), 'utf8');
  assert.ok(dashboard.includes("from './offer-connector-panel'"));
  assert.ok(dashboard.includes('createOfferConnectorPanel((md)=>a.capture(md),a.notify)'));
  const panel = readFileSync(new URL('../src/workspace/offer-connector-panel.ts', import.meta.url), 'utf8');
  assert.ok(panel.includes('Save receipt to today'));
  assert.equal(/fetch\(|XMLHttpRequest/.test(panel), false);
});
