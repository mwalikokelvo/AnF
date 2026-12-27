import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addClip, applyCommand, buildSrt, emptyProject, formatReceipt, planExport,
  type VideoProject,
} from '../../shared/domain/video-timeline.js';

function project(): VideoProject {
  let p = emptyProject();
  p = addClip(p, { id: 'a', name: 'red.mp4', durationSec: 4, hasAudio: true });
  p = addClip(p, { id: 'b', name: 'blue.mp4', durationSec: 6, hasAudio: true });
  return p;
}

test('commands reorder, trim and speed the timeline', () => {
  let p = project();
  p = applyCommand(p, 'move 2 to 1').project;
  assert.deepEqual(p.items.map((i) => i.clipId), ['b', 'a']);
  p = applyCommand(p, 'trim 1 0.5 2').project;
  p = applyCommand(p, 'speed 2 1.5').project;
  const plan = planExport(p);
  assert.deepEqual(plan.segments.map((s) => s.name), ['blue.mp4', 'red.mp4']);
  assert.equal(plan.segments[0].timelineDurationSec, 1.5);
  assert.ok(Math.abs(plan.totalDurationSec - (1.5 + 4 / 1.5)) < 1e-9);
  assert.equal(plan.audioMode, 'original');
});

test('caption, colour, title, aspect and ambient commands land', () => {
  let p = project();
  p = applyCommand(p, 'caption 0 1.5 Blue first').project;
  p = applyCommand(p, 'captions burned').project;
  p = applyCommand(p, 'colour brightness 0.1 contrast 1.2 saturation 9').project;
  p = applyCommand(p, 'title My Title').project;
  p = applyCommand(p, 'aspect vertical').project;
  p = applyCommand(p, 'ambient on').project;
  const plan = planExport(p);
  assert.equal(plan.captionMode, 'burned');
  assert.equal(plan.colour.saturation, 2); // clamped, not rejected silently
  assert.equal(plan.title, 'My Title');
  assert.deepEqual([plan.width, plan.height], [720, 1280]);
  assert.equal(plan.audioMode, 'declared-ambient');
  assert.match(plan.audioLabel, /declared ambient\/foley.*ducked/);
  assert.match(buildSrt(plan.captions), /00:00:00,000 --> 00:00:01,500\nBlue first/);
});

test('sound gate: silent clip refused, declared ambient labelled', () => {
  let p = emptyProject();
  p = addClip(p, { id: 's', name: 'silent.mp4', durationSec: 3, hasAudio: false });
  assert.throws(() => planExport(p), /Refused: "silent\.mp4" has no sound/);
  p = applyCommand(p, 'ambient on').project;
  p = applyCommand(p, 'duck off').project;
  const plan = planExport(p);
  assert.equal(plan.audioMode, 'declared-ambient');
  assert.match(plan.audioLabel, /labelled in file metadata/);
});

test('unknown audio is probe-required, never assumed present', () => {
  let p = emptyProject();
  p = addClip(p, { id: 'u', name: 'mystery.mp4', durationSec: 3, hasAudio: null });
  const plan = planExport(p);
  assert.equal(plan.audioMode, 'probe-required');
  assert.match(plan.audioLabel, /silence is refused/);
});

test('bad commands change nothing and say why', () => {
  const p = project();
  assert.throws(() => applyCommand(p, 'move 9 to 1'), /no clip 9/);
  assert.throws(() => applyCommand(p, 'trim 1 3 2'), /start before end/);
  assert.throws(() => applyCommand(p, 'trim 1 0 99'), /past it/);
  assert.throws(() => applyCommand(p, 'speed 1 9'), /0\.25x and 4x/);
  assert.throws(() => applyCommand(p, 'make it viral'), /Unknown command/);
  assert.deepEqual(p.items.map((i) => i.clipId), ['a', 'b']);
});

test('receipt carries order, probe numbers and the honesty lines', () => {
  const text = formatReceipt({
    path: '/tmp/out.mp4', sidecarPath: '/tmp/out.srt', thumbnailPath: '/tmp/out.jpg',
    durationSec: 2.5, width: 720, height: 1280, audioPresent: true,
    audioLabel: 'original clip audio', sizeBytes: 12345, sha256: 'a'.repeat(64),
    captionMode: 'both', segmentOrder: ['blue.mp4', 'red.mp4'],
  });
  assert.match(text, /Order: blue\.mp4 → red\.mp4/);
  assert.match(text, /2\.50s · 720x1280/);
  assert.match(text, /Audio: present/);
  assert.match(text, /generative pixel edits/);
  assert.match(text, /never a fake file/);
});

test('empty timeline and over-long export are refused', () => {
  assert.throws(() => planExport(emptyProject()), /at least one clip/);
  let p = emptyProject();
  p = addClip(p, { id: 'long', name: 'long.mp4', durationSec: 900, hasAudio: true });
  assert.throws(() => planExport(p), /capped at 10 minutes/);
});
