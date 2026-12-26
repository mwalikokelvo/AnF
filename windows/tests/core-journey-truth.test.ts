import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Source-level truth checks for the first-run journey: hold-to-talk must
// never invent a command, the connection badge must not claim a PC link
// before one is verified, Home must say plainly what needs a paired PC,
// and preview release notes must carry the Unreleased section instead of
// repeating the last proper release. (Pattern follows the other
// source-reading tests in this folder, e.g. app-version.test.ts.)

const main = readFileSync(new URL('../../android/web/main.ts', import.meta.url), 'utf8');
const desk = readFileSync(new URL('../../android/web/desk-companion.ts', import.meta.url), 'utf8');
const releaseYml = readFileSync(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8');

test('hold-to-talk never fakes a command', () => {
  assert.equal(main.includes("handleStandaloneCommand('time')"), false);
  assert.equal(main.includes("'voice_command'"), false);
  // The actual transcript is what reaches the PC / the standalone parser.
  assert.ok(main.includes("linkCall<{ ok: boolean }>('/v1/kevo/command', { query })"));
  assert.ok(main.includes('deskCompanion.handleStandaloneCommand(query)'));
});

test('desk companion feature-detects speech recognition and is honest without it', () => {
  assert.ok(desk.includes('SpeechRecognition'));
  assert.ok(desk.includes('webkitSpeechRecognition'));
  assert.ok(desk.includes('interimResults = false'));
  assert.ok(desk.includes('onHoldToTalkEnd?: (transcript?: string) => void'));
  assert.ok(desk.includes('Voice input is not available in this build yet — type in Chat instead.'));
});

test('connection badge defaults to not connected, not PC Connected', () => {
  assert.equal(desk.includes("text: '● PC Connected'"), false);
  assert.equal(desk.includes("class: 'desk-connection-badge connected'"), false);
  assert.ok(desk.includes("text: '○ Offline — PC not connected'"));
  assert.ok(desk.includes('setConnected(connected: boolean'));
  // Main only claims connected after the PC responds, and drops the claim
  // when the pairing code changes or is forgotten.
  assert.ok(main.includes('deskCompanion.setConnected(true)'));
  assert.ok(main.includes('deskCompanion.setConnected(false)'));
});

test('home opens with an honest Start here card before the dashboard', () => {
  assert.ok(main.includes("text:'Start here'"));
  assert.ok(main.includes("'Talk to Kevo'"));
  assert.ok(main.includes("'Connect my PC'"));
  assert.ok(main.includes('phone AI brain is not in this build yet'));
  assert.ok(main.includes('Chat needs a paired PC for an AI reply'));
  assert.ok(main.indexOf('coreJourney') < main.indexOf("section('home','Home',coreJourney,dashboard.root"));
});

test('preview release notes include the Unreleased section or fail loudly', () => {
  assert.ok(releaseYml.includes('## Unreleased'));
  assert.ok(releaseYml.includes('"$FULL"'));
  assert.ok(releaseYml.includes('refusing to publish stale'));
});

test('review fixes: timeout drops connection claim, approval subtitle resets, re-press race guarded', () => {
  assert.ok(main.includes("Connection timed out. Check Windows sharing and Wi-Fi.';deskCompanion.setConnected(false)"));
  assert.ok(desk.includes("this.setState('idle', this.connected"));
  assert.ok(desk.includes('let ended = true;'));
  assert.ok(desk.includes('generation++'));
  // Standalone parser view claims are wired to real navigation.
  assert.ok(main.includes('onSwitchView: (view) => show(view)'));
  assert.ok(desk.includes('this.options.onSwitchView(v)'));
});
