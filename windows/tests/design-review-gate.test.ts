import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  contrastRatio, gateReceipt, iconCoverage, makeAnnotation, parseColour,
  parseFrames, parseTokens, runGate, scanCopy, typeScale,
  type GateInput,
} from '../src/workspace/design-review-gate.ts';

const OWN = '--bg:#101e21; --surface:#182a2d; --ink:#edf4ef; --muted:#b0c4bd; --accent:#a3e5cd; --accent-ink:#10392e;';

const base: GateInput = {
  tokenCss: OWN, copyOrCss: '', basePx: 16, ratio: 1.25,
  iconSourcePx: 512, annotations: [], frames: [],
};

test('contrast matches known WCAG values', () => {
  assert.equal(contrastRatio([0, 0, 0], [255, 255, 255]), 21);
  assert.equal(contrastRatio([255, 255, 255], [255, 255, 255]), 1);
  // #767676 on white is the textbook 4.54:1 AA boundary grey.
  assert.equal(contrastRatio(parseColour('#767676')!, [255, 255, 255]), 4.54);
});

test('colour parsing accepts hex/rgb and rejects junk', () => {
  assert.deepEqual(parseColour('#abc'), [170, 187, 204]);
  assert.deepEqual(parseColour('rgb(16, 30, 33)'), [16, 30, 33]);
  assert.equal(parseColour('url(javascript:alert(1))'), null);
  assert.equal(parseColour('#12'), null);
  assert.equal(parseColour('rgb(999,0,0)'), null);
});

test('own tokens pass the gate with no blockers', () => {
  const r = runGate(base);
  assert.equal(r.ready, true, JSON.stringify(r.findings));
  assert.ok(r.contrasts.length >= 5);
  assert.ok(r.contrasts.every((c) => c.aaNormal), JSON.stringify(r.contrasts));
});

test('seeded slop fixture fails: low contrast, gradient text, vague words', () => {
  const r = runGate({
    ...base,
    tokenCss: '--bg:#ffffff; --ink:#bbbbbb; --muted:#cccccc;',
    copyOrCss: 'Make it pop, beautiful and modern. .hero{background:linear-gradient(90deg,#7c3aed,#3b82f6);background-clip:text} lorem ipsum',
  });
  assert.equal(r.ready, false);
  const rules = r.findings.map((f) => f.rule);
  assert.ok(rules.includes('contrast'));
  assert.ok(rules.includes('gradient-text'));
  assert.ok(rules.includes('vague-word'));
  assert.ok(rules.includes('lorem'));
});

test('duplicate tokens warn and the last value is the one checked', () => {
  const { tokens, findings } = parseTokens('--ink:#000000; --ink:#ffffff; --bg:#ffffff;');
  assert.equal(tokens.find((t) => t.name === 'ink')?.value, '#ffffff');
  assert.ok(findings.some((f) => f.rule === 'duplicate-token'));
  assert.equal(runGate({ ...base, tokenCss: '--ink:#000; --ink:#fff; --bg:#fff;' }).ready, false);
});

test('no tokens and unknown pairs are honest, never a silent pass', () => {
  assert.equal(runGate({ ...base, tokenCss: 'hello' }).ready, false);
  const r = runGate({ ...base, tokenCss: '--brand:#123456;' });
  assert.ok(r.findings.some((f) => f.rule === 'no-known-pairs'));
  assert.equal(r.contrasts.length, 0);
});

test('type scale is monotonic and clamps hostile inputs', () => {
  const scale = typeScale(16, 1.25);
  for (let i = 1; i < scale.length; i++) assert.ok(scale[i].px > scale[i - 1].px);
  assert.equal(scale.find((s) => s.step === 'body')?.px, 16);
  assert.ok(typeScale(Number.NaN, 99).every((s) => Number.isFinite(s.px)));
  assert.ok(runGate({ ...base, basePx: 10 }).findings.some((f) => f.rule === 'body-size'));
});

test('annotations validate, clamp, and open blockers gate the verdict', () => {
  assert.equal(makeAnnotation(1, 'home', 50, 50, '   ', 'blocker'), null);
  const pin = makeAnnotation(1, 'home', 140, -5, 'CTA below the fold', 'blocker')!;
  assert.deepEqual([pin.x, pin.y], [100, 0]);
  assert.equal(runGate({ ...base, annotations: [pin] }).ready, false);
  assert.equal(runGate({ ...base, annotations: [{ ...pin, resolved: true }] }).ready, true);
});

test('storyboard must be approved frame by frame before render', () => {
  const frames = parseFrames('Opening | wide | 3\nKeys | close-up | 2\nDefault secs | pov | ');
  assert.equal(frames.length, 3);
  assert.equal(frames[2].seconds, 3);
  const blocked = runGate({ ...base, frames });
  assert.equal(blocked.ready, false);
  assert.equal(blocked.unapprovedFrames, 3);
  assert.equal(blocked.totalSeconds, 8);
  const approved = frames.map((f) => ({ ...f, approved: true }));
  assert.equal(runGate({ ...base, frames: approved }).ready, true);
});

test('icon coverage never claims upscaled sizes', () => {
  assert.deepEqual(iconCoverage(512).sizes, [16, 32, 48, 64, 128, 192, 256, 512]);
  const small = iconCoverage(64);
  assert.deepEqual(small.sizes, [16, 32, 48, 64]);
  assert.ok(small.findings.some((f) => f.rule === 'icon-source'));
  assert.deepEqual(iconCoverage(0).sizes, []);
});

test('scan names the design word instead of the vague ask', () => {
  const findings = scanCopy('stop saying dropdown, make it pop');
  assert.ok(findings.some((f) => /combobox|disclosure/.test(f.message)));
  assert.ok(findings.some((f) => /visual hierarchy/.test(f.message)));
  assert.deepEqual(scanCopy(''), []);
});

test('receipt carries verdict and pins, never the raw paste or secrets', () => {
  const pin = makeAnnotation(1, 'home', 10, 20, 'token ghp_1234567890abcdef in note | pipe', 'warn')!;
  const frames = parseFrames('Opening | wide | 3');
  const receipt = gateReceipt(runGate({ ...base, annotations: [pin], frames }), [pin], frames, '2026-12-27');
  assert.match(receipt, /NOT READY/);
  assert.match(receipt, /redacted credential-shaped/);
  assert.doesNotMatch(receipt, /ghp_1234567890abcdef/);
  assert.match(receipt, /\\\| pipe/);
  assert.match(receipt, /--ink on --bg:/);
});

test('dashboard wires the panel in (click-path exists in the app)', () => {
  const dashboard = readFileSync(new URL('../src/workspace/dashboard.ts', import.meta.url), 'utf8');
  assert.match(dashboard, /createDesignReviewPanel/);
  assert.match(dashboard, /from '\.\/design-review-panel'/);
});

test('threshold checks do not round a failure into a pass', () => {
  const r = runGate({...base, tokenCss: '--ink:rgb(119,118,118); --bg:#fff;'});
  // Independently compute luminance for an exact threshold-near colour below 4.5.
  const f = (v: number) => ((v/255 + .055)/1.055) ** 2.4;
  let found = false;
  for(let red=110;red<130;red++) for(let green=110;green<130;green++) {
    const raw=1.05/(.2126*f(red)+.7152*f(green)+.0722*f(118)+.05);
    if(raw>=4.495 && raw<4.5) {
      const checked=runGate({...base,tokenCss:`--ink:rgb(${red},${green},118); --bg:#fff;`});
      assert.equal(checked.contrasts[0].aaNormal,false);
      found=true;
    }
  }
  assert.ok(found);
  assert.ok(r.contrasts.length);
});
test('CSS comments never override actual colour declarations', () => {
  const r=runGate({...base,tokenCss:'--ink:#000; --bg:#fff; /* --ink:#fff; */'});
  assert.equal(r.contrasts[0].aaNormal,true);
  assert.equal(scanCopy('/* background-clip:text */').length,0);
});
test('storyboard accepts only finite positive supplied durations, defaults blank or omitted', () => {
  assert.deepEqual(parseFrames('Omitted\nBlank | wide | \nFraction | wide | 0.5\nMaximum | wide | 60').map(f=>f.seconds), [3,3,0.5,60]);
  for (const duration of ['unknown','nope','-1','0','Infinity','NaN','61']) {
    assert.throws(()=>parseFrames('Opening | wide | '+duration),/duration/);
  }
});
test('oversized storyboard and truncated token/copy checks refuse readiness', () => {
  assert.throws(()=>parseFrames(Array.from({length:25},(_,i)=>'Frame '+i).join('\n')),/24/);
  assert.throws(()=>parseFrames('A'.repeat(81)),/limits/);
  assert.throws(()=>parseFrames('A | wide | 61'),/60 seconds/);
  assert.equal(runGate({...base,tokenCss:OWN+' '.repeat(20001)}).ready,false);
  assert.equal(runGate({...base,copyOrCss:' '.repeat(20001)}).ready,false);
});
