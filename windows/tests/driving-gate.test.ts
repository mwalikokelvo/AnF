import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DrivingGate, DRIVING_GATE_HONEST_LABEL, looksLikeNavigation, passphraseProblem,
} from '../../shared/domain/driving-gate.js';

function gate() {
  let t = 1_000_000;
  const g = new DrivingGate(() => t);
  assert.equal(g.enroll('blue river'), null);
  g.setEnabled(true);
  return { g, advance: (ms: number) => { t += ms; } };
}

test('honest label: passphrase, not voice recognition; no dialling claim', () => {
  assert.match(DRIVING_GATE_HONEST_LABEL, /not voice recognition/);
  assert.match(DRIVING_GATE_HONEST_LABEL, /Anyone who knows your passphrase/);
  assert.match(DRIVING_GATE_HONEST_LABEL, /does not place calls/);
});

test('off: gate does not apply; no enrolment: refuses and queues', () => {
  const g = new DrivingGate(() => 0);
  assert.equal(g.hear('call mum').verdict, 'off');
  g.setEnabled(true);
  const d = g.hear('call mum');
  assert.equal(d.verdict, 'refused-no-passphrase');
  assert.equal(d.queued, true);
  assert.equal(g.hear('in 500 metres turn left').verdict, 'ignored-navigation');
});

test('weak passphrases rejected', () => {
  assert.ok(passphraseProblem('kevo'));
  assert.ok(passphraseProblem('hey kevo'));
  assert.ok(passphraseProblem('call mum now'));
  assert.equal(passphraseProblem('blue river'), null);
});

test('unknown speaker: refused, silent, queued, receipt logged', () => {
  const { g } = gate();
  const d = g.hear('call mum');
  assert.equal(d.verdict, 'refused-unknown-speaker');
  assert.equal(d.reply, '');
  assert.equal(d.queued, true);
  assert.equal(g.queued.length, 1);
  assert.equal(g.receipts.at(-1)?.verdict, 'refused-unknown-speaker');
  // Passenger chatter and a wrong passphrase fare the same.
  assert.equal(g.hear('red river call mum').verdict, 'refused-unknown-speaker');
  assert.equal(g.hear('are we there yet').verdict, 'refused-unknown-speaker');
});

test('navigation announcements ignored, even inside unlock window', () => {
  const { g } = gate();
  for (const nav of [
    'in 500 metres turn left', 'turn right onto the ramp',
    'recalculating', 'you have arrived', 'continue straight for two miles',
    'at the roundabout take the second exit', 'speed camera ahead',
  ]) {
    const d = g.hear(nav);
    assert.equal(d.verdict, 'ignored-navigation', nav);
    assert.equal(d.reply, '', nav);
    assert.equal(d.queued, false, nav);
  }
  assert.equal(g.hear('blue river').verdict, 'acted'); // opens window
  assert.equal(g.hear('in 200 metres keep left').verdict, 'ignored-navigation');
  assert.ok(looksLikeNavigation('merge onto the motorway'));
});

test('allowlist acts: note, music, navigate queued honestly', () => {
  const { g } = gate();
  const note = g.hear('Blue river, note that buy milk');
  assert.deepEqual([note.verdict, note.kind, note.argument], ['acted', 'note', 'buy milk']);
  const music = g.hear('play music'); // inside unlock window
  assert.deepEqual([music.verdict, music.kind], ['acted', 'music']);
  const nav = g.hear('blue river navigate to the airport');
  assert.deepEqual([nav.verdict, nav.kind, nav.argument, nav.queued],
    ['acted', 'navigate', 'the airport', true]);
  assert.match(nav.reply, /Tap to start when stopped/);
  // Note mentioning a turn is deliberate when passphrase is spoken.
  const turnNote = g.hear('blue river note that turn left at the church');
  assert.equal(turnNote.verdict, 'acted');
  assert.equal(turnNote.kind, 'note');
});

test('not allowlisted while driving: refused and queued, even with passphrase', () => {
  const { g } = gate();
  for (const cmd of ['blue river delete my emails', 'blue river send money to sam',
    'blue river open settings', 'blue river what is the weather']) {
    const d = g.hear(cmd);
    assert.equal(d.verdict, 'refused-not-allowlisted', cmd);
    assert.equal(d.queued, true, cmd);
  }
});

test('call is two-step: park, passphrase confirm, queued not dialled', () => {
  const { g } = gate();
  const first = g.hear('blue river call mum');
  assert.equal(first.verdict, 'needs-confirm');
  assert.equal(g.pendingCallee, 'mum');
  // Bare confirm inside the window is not enough (passenger could say it).
  assert.equal(g.hear('confirm call').verdict, 'refused-unknown-speaker');
  assert.equal(g.pendingCallee, 'mum');
  const done = g.hear('blue river confirm call');
  assert.deepEqual([done.verdict, done.kind, done.argument, done.queued],
    ['acted', 'call', 'mum', true]);
  assert.match(done.reply, /I do not dial by voice/);
  assert.equal(g.pendingCallee, null);
});

test('call confirm expires; cancel clears; confirm with nothing parked refuses', () => {
  const { g, advance } = gate();
  assert.equal(g.hear('blue river confirm call').verdict, 'refused-not-allowlisted');
  g.hear('blue river call sam');
  advance(31_000);
  assert.equal(g.pendingCallee, null);
  assert.equal(g.hear('blue river confirm call').verdict, 'refused-not-allowlisted');
  g.hear('blue river call sam');
  assert.equal(g.hear('blue river cancel').verdict, 'cancelled');
  assert.equal(g.pendingCallee, null);
});

test('unlock window expires; disabling locks and clears pending', () => {
  const { g, advance } = gate();
  g.hear('blue river');
  advance(61_000);
  assert.equal(g.hear('play music').verdict, 'refused-unknown-speaker');
  g.hear('blue river call mum');
  g.setEnabled(false);
  assert.equal(g.pendingCallee, null);
  assert.equal(g.unlocked, false);
  g.setEnabled(true);
  assert.equal(g.hear('play music').verdict, 'refused-unknown-speaker');
});

test('passphrase never appears in receipts or queue', () => {
  const { g } = gate();
  g.hear('blue river note that secret plan');
  g.hear('blue river delete everything');
  const blob = JSON.stringify({ r: g.receipts, q: g.queued });
  assert.ok(!blob.includes('blue river'), blob);
  assert.ok(blob.includes('[passphrase]'));
});

test('hash restore round-trips without plain passphrase', () => {
  const { g } = gate();
  const hash = g.storedHash;
  assert.ok(hash && !hash.includes('blue'));
  const g2 = new DrivingGate(() => 0);
  g2.restoreHash(hash, g.storedWords);
  g2.setEnabled(true);
  assert.equal(g2.hear('blue river play music').verdict, 'acted');
  g2.restoreHash('garbage', 2); // ignored, enrolment unchanged
  assert.equal(g2.enrolled, true);
});
