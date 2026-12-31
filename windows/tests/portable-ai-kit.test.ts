import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAMPLE_KIT_MODELS, buildKitFiles, evaluateUsbCopy, planPortableKit, renderPortableKitCard,
} from '../../shared/domain/portable-ai-kit.js';

const base = {
  os: 'windows' as const, ramGb: 16, usbGb: 32,
  modelFileGb: 3.2, modelFileName: 'Qwen3.5-2B-Q8_0.llamafile',
};

test('windows small model: single file, .exe rename, start.bat, loopback only', () => {
  const p = planPortableKit(base);
  assert.equal(p.mode, 'single-file');
  assert.deepEqual(p.blockers, []);
  assert.equal(p.stickFiles[0].name, 'Qwen3.5-2B-Q8_0.llamafile.exe');
  assert.equal(p.launcher?.fileName, 'start.bat');
  assert.match(p.launcher!.content, /--host 127\.0\.0\.1/);
  assert.doesNotMatch(p.launcher!.content, /0\.0\.0\.0/);
  assert.equal(p.chatUrl, 'http://127.0.0.1:8080');
});

test('oversized Windows bundle cannot lend its size or SHA-256 to different raw weights', () => {
  const hashBundle = 'b'.repeat(64);
  const blocked = buildKitFiles({
    ...base, modelFileGb: 4.1, modelFileName: 'Qwen3.5-4B-Q5_K_S.llamafile',
    weightsFileName: 'Qwen3.5-4B-Q5_K_S.gguf', sha256: hashBundle,
  });
  assert.equal(blocked.plan.mode, 'blocked');
  assert.deepEqual(blocked.plan.stickFiles, []);
  assert.deepEqual(blocked.files, []);
  assert.match(blocked.plan.blockers.join(' '), /actual separate .gguf file name, size and independent listing hash/);
  const hashWeights = 'c'.repeat(64);
  const actual = buildKitFiles({
    ...base, modelFileGb: 3.8, modelFileName: 'Qwen3.5-4B-Q5_K_S.gguf',
    sha256: hashWeights,
  });
  assert.equal(actual.plan.mode, 'split');
  assert.deepEqual(actual.plan.stickFiles.map((f) => f.name), ['llamafile.exe', 'Qwen3.5-4B-Q5_K_S.gguf']);
  assert.equal(actual.plan.stickFiles[1].gb, 3.8);
  const sums = actual.files.find((f)=>f.name==='SHA256SUMS.txt')!.content;
  assert.ok(sums.includes(hashWeights));
  assert.ok(!sums.includes(hashBundle));
});
test('macos: no split at 4.1GB, chmod step, start.command', () => {
  const p = planPortableKit({
    ...base, os: 'macos', modelFileGb: 4.1,
    modelFileName: 'Qwen3.5-4B-Q5_K_S.llamafile',
  });
  assert.equal(p.mode, 'single-file');
  assert.equal(p.launcher?.fileName, 'start.command');
  assert.match(p.steps.join('\n'), /chmod \+x/);
  assert.match(p.steps.join('\n'), /exFAT/);
});

test('ram too small blocks with plain reason; stick cannot lend RAM', () => {
  const p = planPortableKit({ ...base, ramGb: 4 });
  assert.equal(p.mode, 'blocked');
  assert.equal(p.launcher, null);
  assert.match(p.blockers.join(' '), /cannot lend RAM/);
});

test('stick too small blocks; tight RAM warns but does not block', () => {
  assert.equal(planPortableKit({ ...base, usbGb: 3 }).mode, 'blocked');
  const tight = planPortableKit({ ...base, ramGb: 6 });
  assert.equal(tight.mode, 'single-file');
  assert.match(tight.warnings.join(' '), /little to spare/);
});

test('hostile file names are refused, never reach the launcher', () => {
  for (const name of ['../evil.llamafile', 'a b.llamafile', 'x;rm.llamafile', 'dir/x.llamafile']) {
    const p = planPortableKit({ ...base, modelFileName: name });
    assert.equal(p.mode, 'blocked', name);
    assert.equal(p.launcher, null);
  }
});

test('honesty warnings always present: host computes, no auto-start, trust', () => {
  const p = planPortableKit(base);
  const w = p.warnings.join(' ');
  assert.match(w, /only stores the files/);
  assert.match(w, /Nothing starts by itself/);
  assert.match(w, /source you trust/);
});

test('example catalog: windows single-file only under the 4GB line', () => {
  for (const m of EXAMPLE_KIT_MODELS) {
    const p = planPortableKit({
      ...base, ramGb: 32, usbGb: 64,
      modelFileGb: m.gb, modelFileName: m.fileName,
    });
    // Split needs separate .gguf weights; bundled name alone blocks honestly.
    assert.equal(p.mode, m.gb < 4 ? 'single-file' : 'blocked', m.label);
  }
});

test('card renders escaped, names mode and loopback url', () => {
  const html = renderPortableKitCard(planPortableKit(base), 'Kit <b>x</b>');
  assert.match(html, /One file on the stick/);
  assert.match(html, /127\.0\.0\.1:8080/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
});

test('split without .gguf weights blocks: bundled file is not weights', () => {
  const p = planPortableKit({ ...base, modelFileGb: 4.1, modelFileName: 'm.llamafile' });
  assert.equal(p.mode, 'blocked');
  assert.match(p.blockers.join(' '), /\.gguf/);
});

test('buildKitFiles emits selected host text files, manifest and README without claiming execution', () => {
  const hash = 'a'.repeat(64);
  const { plan, files } = buildKitFiles({ ...base, sha256: hash });
  assert.equal(plan.mode, 'single-file');
  const names = files.map((f) => f.name);
  for (const n of ['start.bat', 'verify.bat', 'SHA256SUMS.txt', 'kit.json', 'README.txt']) {
    assert.ok(names.includes(n), n);
  }
  for (const n of ['start.command', 'start.sh', 'verify.sh']) assert.ok(!names.includes(n), n);
  const bat = files.find((f) => f.name === 'start.bat')!.content;
  assert.match(bat, /--host 127\.0\.0\.1 --port 8080/);
  assert.doesNotMatch(bat, /0\.0\.0\.0/);
  assert.match(files.find((f) => f.name === 'SHA256SUMS.txt')!.content, new RegExp(hash));
  assert.match(files.find((f) => f.name === 'verify.bat')!.content, /certutil -hashfile/);
  assert.match(files.find((f) => f.name === 'README.txt')!.content, /exFAT/);
  assert.equal(JSON.parse(files.find((f) => f.name === 'kit.json')!.content).loopbackOnly, true);
});

test('bad sha / port / runner size block instead of building', () => {
  assert.equal(buildKitFiles({ ...base, sha256: 'xyz' }).files.length, 0);
  assert.equal(planPortableKit({ ...base, port: 80 }).mode, 'blocked');
  assert.equal(planPortableKit({ ...base, runnerGb: 9 }).mode, 'blocked');
});

test('usb copy byte math: fits and does-not-fit are exact', () => {
  const plan = planPortableKit(base);
  assert.equal(evaluateUsbCopy(plan, 32e9).ok, true);
  const no = evaluateUsbCopy(plan, 3e9);
  assert.equal(no.ok, false);
  assert.match(no.message, /Does not fit/);
});

test('raw .gguf always requires separate runner, regardless of selected host or small size', () => {
  for (const os of ['windows', 'macos', 'linux'] as const) {
    const { plan, files } = buildKitFiles({ ...base, os, modelFileName: 'weights.gguf', modelFileGb: 2, runnerSha256: 'b'.repeat(64) });
    const runner = os === 'windows' ? 'llamafile.exe' : 'llamafile';
    const launcher = os === 'windows' ? 'start.bat' : os === 'macos' ? 'start.command' : 'start.sh';
    assert.equal(plan.mode, 'split');
    assert.deepEqual(plan.stickFiles.map((f)=>f.name), [runner, 'weights.gguf']);
    assert.equal(plan.launcher?.fileName, launcher);
    assert.deepEqual(files.filter((f)=>f.name.startsWith('start.')).map((f)=>f.name), [launcher]);
    assert.match(files.find((f)=>f.name==='SHA256SUMS.txt')!.content, new RegExp(runner));
    assert.match(plan.reasons.join(' '), /weights, not a program/);
    assert.match(plan.warnings.join(' '), /UNVERIFIED/);
    assert.equal(JSON.parse(files.find((f)=>f.name==='kit.json')!.content).deviceVerified, false);
    assert.match(plan.steps[0], /existing compatible/);
    assert.doesNotMatch(plan.steps[0], /^Format/);
  }
});
test('unknown file types never launch; raw weights name mismatch is blocked', () => {
  for (const modelFileName of ['unknown.exe','model.bin','model.gguf.exe']) {
    assert.equal(buildKitFiles({...base,modelFileName}).files.length,0);
  }
  assert.equal(buildKitFiles({...base,modelFileName:'weights.gguf',weightsFileName:'other.gguf'}).files.length,0);
});

test('unsupported OS is blocked and does not produce text files', () => {
  assert.equal(buildKitFiles({...base,os:'other' as never}).files.length,0);
});
