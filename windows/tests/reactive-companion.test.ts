import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  COMPANION_CAPTIONS, gazeOffset, isSecretField, moodForField, poseFor,
} from '../src/workspace/reactive-companion.js';

describe('reactive onboarding companion', () => {
  it('looks away for password and secret fields, by type, autocomplete or label', () => {
    assert.equal(isSecretField({type: 'password'}), true);
    assert.equal(isSecretField({type: 'text', autocomplete: 'current-password'}), true);
    assert.equal(isSecretField({type: 'text', autocomplete: 'one-time-code'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Secret access key'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Access key ID'}), true);
    assert.equal(isSecretField({type: 'text', name: 'api_key'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Backup passphrase'}), true);
  });

  it('watches ordinary fields: email, username, bucket, endpoint', () => {
    for (const ariaLabel of ['Email', 'Username', 'Bucket name', 'S3 endpoint URL', 'Region', 'Device name']) {
      assert.equal(isSecretField({type: 'text', ariaLabel}), false, ariaLabel);
    }
    assert.equal(isSecretField({type: 'email', autocomplete: 'email'}), false);
    assert.equal(isSecretField({type: 'checkbox'}), false);
  });

  it('secret focus triggers look-away even while typing; typing leans in otherwise', () => {
    assert.equal(moodForField({type: 'password'}, true), 'secret');
    assert.equal(moodForField({type: 'password'}, false), 'secret');
    assert.equal(moodForField({type: 'text', ariaLabel: 'Bucket name'}, true), 'typing');
    assert.equal(moodForField({type: 'text', ariaLabel: 'Bucket name'}, false), 'attentive');
    assert.equal(moodForField(undefined, true), 'idle');
  });

  it('reduced motion renders still, keeping the secret look-away pose unanimated', () => {
    assert.deepEqual(poseFor('typing', true), {rendered: 'still', lookAway: false, animated: false});
    assert.deepEqual(poseFor('secret', true), {rendered: 'still', lookAway: true, animated: false});
    assert.deepEqual(poseFor('secret', false), {rendered: 'secret', lookAway: true, animated: true});
    assert.deepEqual(poseFor('idle', false), {rendered: 'idle', lookAway: false, animated: true});
  });

  it('gaze follows the pointer and is clamped inside the face', () => {
    assert.deepEqual(gazeOffset(0, 0), {x: 0, y: 0});
    const near = gazeOffset(24, 0);
    assert.ok(near.x > 0 && near.x < 3);
    const far = gazeOffset(10000, 10000);
    assert.ok(Math.hypot(far.x, far.y) <= 3.001);
    assert.deepEqual(gazeOffset(Number.NaN, 5), {x: 0, y: 0});
  });

  it('captions name the privacy signal plainly', () => {
    assert.match(COMPANION_CAPTIONS.secret, /Not looking/);
    assert.match(COMPANION_CAPTIONS.success, /worked/);
  });

  it('never reads a field value, and is wired into real surfaces', () => {
    const src = readFileSync(new URL('../src/workspace/reactive-companion.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.value\b/, 'companion must not read field values');
    assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|WebSocket/, 'companion is local only');
    const firstRun = readFileSync(new URL('../src/workspace/first-run-setup.ts', import.meta.url), 'utf8');
    assert.match(firstRun, /createReactiveCompanion\(\)/);
    assert.match(firstRun, /companion\.watch\(card\)/);
    const cloud = readFileSync(new URL('../src/workspace/cloud-backup-panel.ts', import.meta.url), 'utf8');
    assert.match(cloud, /createReactiveCompanion\(\)/);
    assert.match(cloud, /companion\.watch\(root\)/);
    const css = readFileSync(new URL('../src/workspace/reactive-companion.css', import.meta.url), 'utf8');
    assert.match(css, /prefers-reduced-motion:reduce/);
    assert.match(css, /data-look-away="true"/);
  });
});
