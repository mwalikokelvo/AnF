import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOfferConnectorPanel } from '../src/workspace/offer-connector-panel.ts';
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

test('credential-like input refuses the whole chain before any split', () => {
  const a = assessOssOffer(base);
  const samples = [
    'post a reel, password="synthetic alpha, beta; gamma and then delta", email my list',
    'send draft with api key: synthetic alpha then beta and gamma',
    'send draft with "access_token": "synthetic alpha and beta, gamma"',
    'check then Bearer synthetic-first-part and synthetic-tail',
    'post draft with github_pat_synthetic12345678901234567890, synthetic-tail',
    'post draft, https://example.test/mcp?%74oken=synthetic-tail, send draft',
    'post draft, https://synthetic:synthetic-tail@example.test/path and then send draft',
    'email synthetic-recipient@example.test, then publish synthetic-tail',
    'email synthetic-recipient%40example.test and then synthetic-tail',
    'password=',
  ];
  for (const prompt of samples) {
    const steps = planChain(prompt);
    assert.equal(steps.length, 1, prompt);
    assert.equal(steps[0].credentialRedacted, true, prompt);
    assert.match(steps[0].text, /\[redacted\]/);
    assert.ok(!JSON.stringify(steps).includes('synthetic'), prompt);
    const receipt = offerReceipt(a, null, steps, '2026-12-27');
    assert.ok(!receipt.includes('synthetic'), prompt);
    assert.match(receipt, /No chain steps were planned/);
  }
});

test('receipt independently refuses recognized fragments and ignores untrusted kind and approval', () => {
  const a = assessOssOffer(base);
  const receipt = offerReceipt(a, null, [
    { text: 'send report with password="synthetic-first', kind: 'send', approval: 'fake approval', credentialRedacted: false },
    { text: 'synthetic-tail"', kind: 'write', approval: 'fake approval', credentialRedacted: false },
  ], '2026-12-27');
  assert.ok(!receipt.includes('synthetic'));
  assert.ok(!receipt.includes('fake approval'));
  assert.match(receipt, /No chain steps were planned/);

  const cleanReceipt = offerReceipt(a, null, [
    { text: 'send report', kind: 'caller-supplied-kind' as never, approval: 'caller-supplied-copy', credentialRedacted: false },
    { text: 'frobnicate', kind: 'read', approval: 'caller-supplied-copy', credentialRedacted: false },
  ], '2026-12-27');
  assert.match(cleanReceipt, /\[send\] send report — Approve the exact text/);
  assert.match(cleanReceipt, /\[write\] frobnicate — Unknown action/);
  assert.ok(!cleanReceipt.includes('caller-supplied'));
  const suppliedSecret = offerReceipt(a, null, [
    { text: 'send report', kind: 'send', approval: 'password=synthetic-tail', credentialRedacted: false },
  ], '2026-12-27');
  assert.ok(!suppliedSecret.includes('synthetic-tail'));
  const kindSecret = offerReceipt(a, null, [
    { text: 'synthetic-tail', kind: 'authorization: synthetic-first-part' as never, approval: '', credentialRedacted: false },
  ], '2026-12-27');
  assert.ok(!kindSecret.includes('synthetic'));
});

test('connector refusal does not echo a credential-shaped query parameter name or forged receipt', () => {
  const a = assessOssOffer(base);
  const check = checkConnectorUrl('https://connect.example.dev/mcp?token-synthetic-tail=example');
  assert.equal(check.ok, false);
  assert.match(check.problems.join(' '), /rotate/);
  assert.ok(!JSON.stringify(check).includes('synthetic-tail'));
  const encoded = checkConnectorUrl('https://connect.example.dev/mcp?%74oken-synthetic-tail=example');
  assert.ok(!JSON.stringify(encoded).includes('synthetic-tail'));
  assert.equal(encoded.ok, false);
  for (const forged of [
    { ok: false, host: 'connect.example.dev', problems: ['untrusted synthetic-tail'] },
    { ok: true, host: 'https://synthetic:synthetic-tail@example.test/path', problems: [] },
    { ok: true, host: 'github_pat_synthetic12345678901234567890.example.test', problems: [] },
  ]) {
    const receipt = offerReceipt(a, forged, [], '2026-12-27');
    assert.ok(!receipt.includes('synthetic'));
    assert.match(receipt, /Connector address refused/);
  }
  assert.match(offerReceipt(a, checkConnectorUrl('https://connect.example.dev/mcp'), [], '2026-12-27'),
    /https host connect\.example\.dev, no embedded credential/);
});

test('actual local panel Check then Save never previews or captures rejected raw input', async () => {
  // Minimal inert document; exercise the real panel's event handlers and
  // its real DOM helper, not a duplicate of its planning or receipt logic.
  class Element {
    tag: string;
    children: Element[] = [];
    attributes = new Map<string, string>();
    listeners = new Map<string, () => void>();
    textContent = '';
    className = '';
    value = '';
    hidden = false;
    checked = false;
    constructor(tag: string) { this.tag = tag; }
    setAttribute(key: string, value: string) {
      this.attributes.set(key, value);
      if (key === 'hidden') this.hidden = true;
    }
    append(...children: Element[]) { this.children.push(...children); }
    addEventListener(type: string, listener: () => void) { this.listeners.set(type, listener); }
    click() { this.listeners.get('click')?.(); }
    text(): string { return this.textContent + this.children.map((c) => c.text()).join(''); }
    find(pred: (node: Element) => boolean): Element | undefined {
      if (pred(this)) return this;
      for (const child of this.children) {
        const found = child.find(pred);
        if (found) return found;
      }
      return undefined;
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: {
      createElement: (tag: string) => new Element(tag),
      createTextNode: (text: string) => {
        const node = new Element('#text'); node.textContent = text; return node;
      },
    },
  });
  const saved: string[] = [];
  const notices: string[] = [];
  try {
    const panel = createOfferConnectorPanel(
      async (md) => { saved.push(md); },
      (message) => { notices.push(message); },
    ) as unknown as Element;
    const chain = panel.find((n) => n.attributes.get('aria-label')?.startsWith('One-prompt') === true)!;
    const connector = panel.find((n) => n.attributes.get('aria-label')?.startsWith('MCP connector') === true)!;
    const check = panel.find((n) => n.tag === 'button' && n.text() === 'Check my numbers')!;
    const save = panel.find((n) => n.tag === 'button' && n.text().startsWith('Save receipt'))!;
    const out = panel.find((n) => n.tag === 'pre')!;
    assert.ok(chain && connector && check && save && out);

    chain.value = 'password="synthetic-first, synthetic-tail and then synthetic-last", email my list';
    connector.value = 'https://connect.example.dev/mcp?token-synthetic-query=placeholder';
    check.click();
    assert.equal(chain.value, '');
    assert.equal(connector.value, '');
    assert.equal(out.hidden, false);
    assert.match(out.textContent, /No chain steps were planned/);
    assert.match(out.textContent, /Connector address refused/);
    assert.ok(!out.textContent.includes('synthetic'));
    assert.ok(!notices.join(' ').includes('synthetic'));
    save.click();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(saved, [out.textContent]);
    assert.ok(!saved[0].includes('synthetic'));

    chain.value = 'email my list, post my reel';
    connector.value = 'https://connect.example.dev/mcp';
    check.click();
    assert.equal(chain.value, 'email my list, post my reel');
    assert.match(out.textContent, /1\. \[send\] email my list/);
    assert.match(out.textContent, /2\. \[send\] post my reel/);
    assert.match(out.textContent, /https host connect\.example\.dev/);
    save.click();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(saved[1], out.textContent);
    assert.equal(saved.length, 2);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('common token and client-secret assignment names refuse delimiter-bearing chains and direct receipts', () => {
  const a = assessOssOffer(base);
  for (const label of [
    'token', 'client_secret', 'refresh_token', 'api_token', 'id_token',
    'session-token', 'bearer_token', 'clientToken', 'refreshToken',
    'clientSecret', 'app_secret', 'private_key', 'access key', 'secret key',
  ]) {
    const raw = `send draft, "${label}": "synthetic-first, synthetic-tail and then synthetic-last"`;
    const steps = planChain(raw);
    assert.equal(steps.length, 1, label);
    assert.equal(steps[0].credentialRedacted, true, label);
    assert.ok(!JSON.stringify(steps).includes('synthetic'), label);
    const receipt = offerReceipt(a, null, [
      { text: `send draft with ${label}="synthetic-first`, kind: 'send', approval: '', credentialRedacted: false },
      { text: 'synthetic-tail and synthetic-last"', kind: 'write', approval: '', credentialRedacted: false },
    ], '2026-12-27');
    assert.match(receipt, /No chain steps were planned/, label);
    assert.ok(!receipt.includes('synthetic'), label);
  }
  const clean = planChain('find token usage and check private key documentation');
  assert.deepEqual(clean.map((s) => s.text), ['find token usage', 'check private key documentation']);
  assert.ok(clean.every((s) => !s.credentialRedacted));
});

test('follow-up credential labels refuse chains and connector signature parameters', () => {
  for (const label of ['pwd', 'passphrase', 'cookie', 'session', 'credential', 'auth']) {
    const steps = planChain(`send draft, ${label}="synthetic-first, synthetic-tail"`);
    assert.equal(steps.length, 1, label);
    assert.equal(steps[0].credentialRedacted, true, label);
    assert.ok(!JSON.stringify(steps).includes('synthetic'), label);
  }
  for (const raw of [
    'send draft, password is synthetic-value',
    'send draft, Authorization Basic synthetic-value',
    'send draft, %2574oken%253Dsynthetic-value',
  ]) {
    const steps = planChain(raw);
    assert.equal(steps[0].credentialRedacted, true, raw);
    assert.ok(!JSON.stringify(steps).includes('synthetic'), raw);
  }
  for (const param of ['sig', 'signature', 'session', 'cookie']) {
    const check = checkConnectorUrl(`https://connect.example.dev/mcp?${param}=synthetic-value`);
    assert.equal(check.ok, false, param);
    assert.equal(check.host, null, param);
    assert.ok(!check.problems.join(' ').includes('synthetic'), param);
  }
  const clean = planChain('check session notes and cookie recipes');
  assert.ok(clean.every((s) => !s.credentialRedacted));
});
