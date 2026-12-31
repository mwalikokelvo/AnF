import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPEECH_CATALOGUE, catalogueStale, charCount, demoToneWav, estimateCosts,
  pickerVoices, pwaPackFiles, speechRequestBody, utf8Bytes, waveformPeaks, zipStore,
} from '../../shared/domain/voice-studio-generate';
import { SecretBroker } from '../../shared/domain/secret-broker';

describe('cost math: bytes vs characters', () => {
  it('ñ and emoji cost more bytes than characters', () => {
    assert.equal(charCount('niño'), 4);
    assert.equal(utf8Bytes('niño'), 5);
    assert.equal(charCount('a🎙️b'), 4); // mic + variation selector = 2 code points
    assert.ok(utf8Bytes('🎙') > charCount('🎙'));
    const r = estimateCosts('ñ'.repeat(1000));
    const fish = r.lines.find((l) => l.modelId === 'fish-s3-pro')!;
    const eleven = r.lines.find((l) => l.modelId === 'eleven-v4')!;
    assert.equal(fish.units, 2000);
    assert.equal(eleven.units, 1000);
    assert.ok(Math.abs(fish.costUsd - 0.03) < 1e-9);
    assert.ok(Math.abs(eleven.costUsd - 0.08) < 1e-9);
    assert.ok(Math.abs(fish.costWithCreditFeeUsd - 0.03 * 1.055) < 1e-9);
  });
  it('minutes/hours and Creator break-even are computed', () => {
    const r = estimateCosts('x'.repeat(121_000));
    assert.equal(r.estMinutes, 121);
    assert.equal(r.creator.creditsNeeded, 121_000);
    assert.equal(r.creator.monthsOfAllowance, 1);
    assert.ok(r.creator.breakEvenCharsPerMonth['eleven-v4'] > 250_000);
    assert.equal(r.creator.breakEvenCharsPerMonth['fish-s3-pro-free'], Infinity);
    assert.match(r.feeNote, /5\.5%/);
  });
  it('catalogue stale-flags after 45 days', () => {
    assert.equal(catalogueStale(new Date('2027-01-15T00:00:00Z')), false);
    assert.equal(catalogueStale(new Date('2027-03-01T00:00:00Z')), true);
  });
});

describe('free-model truth labels', () => {
  it('free never claims no-account or commercial use', () => {
    const free = SPEECH_CATALOGUE.find((m) => m.id === 'fish-s3-pro-free')!;
    assert.match(free.truth, /account/);
    assert.match(free.truth, /non-commercial/);
    assert.doesNotMatch(free.truth, /no sign-up|no account needed|unlimited free/i);
  });
  it('unverified Fish slug is null, never guessed', () => {
    assert.equal(SPEECH_CATALOGUE.find((m) => m.id === 'fish-s3-pro')!.openRouterId, null);
    assert.throws(() => speechRequestBody({modelId: '', voice: '', text: 'hi'}), /not guessed/);
    assert.throws(() => speechRequestBody({modelId: 'x y', voice: '', text: 'hi'}));
  });
  it('pack picker entry is preview-only and cannot generate', () => {
    const voices = pickerVoices([{name: 'Local', lang: 'en', localService: true},
      {name: 'Cloud', lang: 'en', localService: false}]);
    const pack = voices.find((v) => v.id === 'pack:preview')!;
    assert.equal(pack.canGenerateFile, false);
    assert.match(pack.label, /PREVIEW ONLY/);
    assert.match(pack.note, /byte-identical/);
    assert.ok(!voices.some((v) => v.id.includes('Cloud')));
    assert.match(voices.find((v) => v.id === 'demo:tone')!.label, /not speech/);
  });
});

describe('BYOK key: memory-only, exact host, never logged', () => {
  it('sendBytes substitutes only into approved header/host and redacts errors', async () => {
    const broker = new SecretBroker({setTimer: () => 0, clearTimer: () => {}});
    const fake = 'sk-or-test-fake-key-123';
    assert.equal(broker.register('openrouter', 'openrouter.ai', 'Authorization', fake, 15), '');
    let seenUrl = ''; let seenAuth = ''; let seenBody = '';
    const ok = await broker.sendBytes('https://openrouter.ai/api/v1/audio/speech',
      'Bearer {{secret:openrouter}}', speechRequestBody({modelId: 'elevenlabs/eleven-v4', voice: 'george', text: 'Hola ñ'}),
      async (url: unknown, init?: RequestInit) => {
        seenUrl = String(url);
        seenAuth = String((init?.headers as Record<string, string>).Authorization);
        seenBody = String(init?.body);
        return new Response(new Uint8Array([1, 2, 3]), {status: 200, headers: {'content-type': 'audio/mpeg'}});
      });
    assert.equal(ok.ok, true);
    assert.equal(ok.bytes?.byteLength, 3);
    assert.equal(seenUrl, 'https://openrouter.ai/api/v1/audio/speech');
    assert.equal(seenAuth, `Bearer ${fake}`);
    assert.ok(!seenBody.includes(fake));
    assert.ok(!JSON.stringify(broker.audit).includes(fake));
    assert.ok(!broker.exportAudit().includes(fake));
    // Wrong host refused, key never sent.
    let called = false;
    const bad = await broker.sendBytes('https://evil.example/api/v1/audio/speech',
      'Bearer {{secret:openrouter}}', '{}',
      async () => { called = true; return new Response('x'); });
    assert.equal(bad.ok, false);
    assert.equal(called, false);
    // Error body echoing the key comes back redacted.
    const err = await broker.sendBytes('https://openrouter.ai/api/v1/audio/speech',
      'Bearer {{secret:openrouter}}', '{}',
      async () => new Response(`bad key ${fake}`, {status: 401}));
    assert.ok(!err.text.includes(fake));
    assert.match(err.text, /\[redacted\]/);
    // Directly-typed secret in body refused.
    const direct = await broker.sendBytes('https://openrouter.ai/api/v1/audio/speech',
      'Bearer {{secret:openrouter}}', JSON.stringify({input: fake}),
      async () => new Response('x'));
    assert.equal(direct.ok, false);
    broker.dispose();
    assert.equal(broker.list().length, 0);
  });
});

describe('demo audio, waveform, download blob, PWA pack', () => {
  it('demo WAV is a real RIFF file, labelled demo in picker', () => {
    const wav = demoToneWav(1, 8000);
    assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
    assert.equal(wav.length, 44 + 8000 * 2);
    const blob = new Blob([wav], {type: 'audio/wav'});
    assert.equal(blob.size, wav.length);
  });
  it('waveform peaks track real samples', () => {
    const channel = new Float32Array(960).fill(0);
    channel[500] = 0.9; channel[10] = -0.5;
    const peaks = waveformPeaks(channel, 96);
    assert.equal(peaks.length, 96);
    assert.ok(Math.max(...peaks) >= 0.89);
    assert.ok(peaks.some((p) => p === 0));
    assert.deepEqual(waveformPeaks([], 8), Array(8).fill(0));
  });
  it('PWA pack has manifest, service worker, deploy README, no trackers', () => {
    const files = pwaPackFiles();
    assert.deepEqual(Object.keys(files).sort(),
      ['README-DEPLOY.md', 'icon.svg', 'index.html', 'manifest.webmanifest', 'service-worker.js']);
    assert.match(files['README-DEPLOY.md'], /Nothing was deployed/);
    assert.match(files['service-worker.js'], /never cached/);
    assert.match(files['index.html'], /DEMO tone \(synthetic, not speech\)/);
    assert.match(files['index.html'], /memory only/);
    assert.doesNotMatch(files['index.html'], /google-analytics|gtag|facebook\.net|hotjar/i);
    const zip = zipStore(files);
    assert.equal(String.fromCharCode(...zip.slice(0, 2)), 'PK');
    assert.ok(zip.length > files['index.html'].length);
  });
});
