import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  CHANTS, READING_PROMPT, SILENCE_SECONDS, STUDY_OPENING_HONESTY,
  formatClock, openingReceipt, silenceRemaining,
} from '../../shared/domain/study-opening.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('full set: four chants with Latin, English, licence, source', () => {
  assert.deepEqual(CHANTS.map((c) => c.id), [
    'veni-creator-spiritus', 'veni-sancte-spiritus', 'o-sapientia', 'salve-regina',
  ]);
  for (const c of CHANTS) {
    assert.equal(c.latin.length, c.english.length, c.id);
    assert.ok(c.latin.every((l) => l.length > 20), c.id);
    assert.ok(c.licence.length > 10 && c.sourcePage.startsWith('https://commons.wikimedia.org/'), c.id);
    assert.ok(c.durationSeconds > 20, c.id);
  }
  // Excerpt is labelled, never sold as the full hymn.
  assert.match(CHANTS[0].recordingNote, /excerpt/i);
  assert.match(CHANTS[3].licence, /CC BY-SA 3\.0/);
});

test('bundled audio is byte-identical to the verified Commons originals', () => {
  for (const c of CHANTS) {
    const file = path.join(root, 'src/assets/chant', c.audioFile);
    const bytes = readFileSync(file);
    assert.equal(statSync(file).size, c.bytes, c.id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), c.sha256, c.id);
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'OggS', c.id);
  }
  const sources = readFileSync(path.join(root, 'src/assets/chant/SOURCES.txt'), 'utf8');
  for (const c of CHANTS) assert.ok(sources.includes(c.sha256), c.id);
});

test('honesty label: no frequency claim, chant as prayer + attention', () => {
  assert.match(STUDY_OPENING_HONESTY, /No frequency is proven/);
  assert.match(STUDY_OPENING_HONESTY, /prayer/);
  assert.doesNotMatch(STUDY_OPENING_HONESTY, /opens your intelligence|raises IQ\./);
});

test('silence timer maths and clock format', () => {
  assert.equal(SILENCE_SECONDS, 60);
  assert.equal(silenceRemaining(1000, 1000), 60);
  assert.equal(silenceRemaining(1000, 31000), 30);
  assert.equal(silenceRemaining(1000, 999999), 0);
  assert.equal(formatClock(60), '1:00');
  assert.equal(formatClock(157), '2:37');
  assert.equal(formatClock(0), '0:00');
});

test('receipt states what happened; reading prompt is the ritual', () => {
  const r = openingReceipt('O Sapientia', 49.2, true);
  assert.match(r, /O Sapientia/);
  assert.match(r, /49s/);
  assert.match(r, /1 minute completed/);
  assert.match(openingReceipt('Salve Regina', 3, false), /not completed/);
  assert.match(READING_PROMPT, /one-sentence summary/);
});

test('wired into dashboard; panel plays bundled audio, never external', () => {
  const dash = readFileSync(path.join(root, 'src/workspace/dashboard.ts'), 'utf8');
  assert.match(dash, /createStudyOpeningPanel\(\(md\)=>a\.capture\(md\),a\.notify\)/);
  const panel = readFileSync(path.join(root, 'src/workspace/study-opening-panel.ts'), 'utf8');
  for (const c of CHANTS) assert.ok(panel.includes(c.audioFile), c.id);
  assert.match(panel, /audio\.play\(\)/);
  assert.match(panel, /startSilence/);
  assert.doesNotMatch(panel, /https?:\/\//);
  const android = readFileSync(path.join(root, '../scripts/build-android.mjs'), 'utf8');
  assert.match(android, /'\.ogg': 'file'/);
  assert.match(android, /CHANT-SOURCES\.txt/);
  const main = readFileSync(path.join(root, '../android/java/com/coucou/workspace/MainActivity.java'), 'utf8');
  assert.match(main, /audio\/ogg/);
  assert.match(main, /Content-Range/);
  const tauri = readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8');
  assert.match(tauri, /chant\/SOURCES\.txt/);
  // No dead save-copy link: audio is already bundled in-app.
  assert.doesNotMatch(panel, /download:/);
});
