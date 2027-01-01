import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeExtractedText } from '../../shared/domain/reader-data.ts';
import { processLocalPhoneVoiceCommand } from '../../android/web/desk-companion.ts';

// Source-level truth checks for the first-run journey: hold-to-talk must
// never invent a command, the connection badge must not claim a PC link
// before one is verified, Home/Chat/Desk must describe the phone brain
// truthfully (real offline Gemma once its model is downloaded, an honest
// download prompt before that, never a fake reply), and preview release
// notes must carry the Unreleased section instead of repeating the last
// proper release. (Pattern follows the other source-reading tests in
// this folder, e.g. app-version.test.ts.)

const main = readFileSync(new URL('../../android/web/main.ts', import.meta.url), 'utf8');
const desk = readFileSync(new URL('../../android/web/desk-companion.ts', import.meta.url), 'utf8');
const releaseYml = readFileSync(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8');
const releaseNotesScript = readFileSync(new URL('../../scripts/make-release-notes.mjs', import.meta.url), 'utf8');

test('hold-to-talk never fakes a command', () => {
  assert.equal(main.includes("handleStandaloneCommand('time')"), false);
  assert.equal(main.includes("'voice_command'"), false);
  // The actual transcript is what reaches the PC / the standalone parser.
  assert.ok(main.includes("linkCall<{text:string;notice:string}>('/v1/ask'"));
  assert.ok(main.includes('deskCompanion.handleStandaloneCommand(query)'));
});

test('desk companion feature-detects speech recognition and is honest without it', () => {
  assert.ok(desk.includes('SpeechRecognition'));
  assert.ok(desk.includes('webkitSpeechRecognition'));
  assert.ok(desk.includes('interimResults = false'));
  assert.ok(desk.includes('processLocally'));
  assert.ok(desk.includes("'processLocally' in recognition"));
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
  assert.ok(main.includes("'Talk to AnF'"));
  assert.ok(main.includes("'Connect my PC'"));
  assert.ok(main.includes('chat offline with the phone brain'));
  assert.ok(main.includes('once its model is downloaded in Chat'));
  assert.ok(main.includes('Ask phone brain (offline)'));
  assert.equal(main.includes('phone brain is not in this build yet'), false);
  assert.equal(main.includes('phone AI brain is not in this build yet'), false);
  assert.ok(main.indexOf('coreJourney') < main.indexOf("section('home','Home',coreJourney,homeWake.root,dashboard.root"));
  // Start-here card is defined before Home is assembled and comes
  // before the dashboard in that section (the wake card sits between).
  const homeSection = main.slice(main.indexOf("section('home','Home',"));
  assert.ok(main.indexOf('const coreJourney=') < main.indexOf("section('home','Home',"));
  assert.ok(homeSection.indexOf('coreJourney') < homeSection.indexOf('homeWake.root'));
  assert.ok(homeSection.indexOf('homeWake.root') < homeSection.indexOf('dashboard.root'));
  assert.ok(main.includes("section('companion','Desk',deskCompanion.root,deskWake.root)"));
});

test('preview release notes include the Unreleased section or fail loudly', () => {
  // Mechanism lives in scripts/make-release-notes.mjs; the workflow
  // must call it with the full (preview-suffixed) version.
  assert.ok(releaseYml.includes('make-release-notes.mjs'));
  assert.ok(releaseYml.includes('"$FULL"'));
  assert.ok(releaseNotesScript.includes('## Unreleased'));
  assert.ok(releaseNotesScript.includes('refusing to publish stale'));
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

test('extracted text spacing fixture: glued EPUB words and punctuation repair', () => {
  // Element-boundary spaces from the extractor, then normalization:
  assert.equal(
    normalizeExtractedText('early fifteenth century Tretyakov Gallery , Moscow , Russia . © HIP / Art Resource , New York . Italy © Cameraphoto'),
    'early fifteenth century Tretyakov Gallery, Moscow, Russia. © HIP/Art Resource, New York. Italy © Cameraphoto',
  );
  assert.equal(normalizeExtractedText('the Eastern Fathers / SS . Gregory'), 'the Eastern Fathers/SS. Gregory');
});

test('standalone parser: help, date, views, capture, unknown never repeats time', () => {
  const spoken: string[] = []; const views: string[] = []; const notes: string[] = []; const chat: string[] = [];
  const actions = { speak: (s: string) => spoken.push(s), switchView: (v: string) => views.push(v), captureNote: (s: string) => notes.push(s), openChatWithPrompt: (q: string) => chat.push(q) };
  assert.equal(processLocalPhoneVoiceCommand('help', actions).action, 'help');
  assert.equal(processLocalPhoneVoiceCommand('what day is it', actions).action, 'tell_date');
  assert.equal(processLocalPhoneVoiceCommand('open music', actions).action, 'open_music');
  assert.equal(processLocalPhoneVoiceCommand('open reader', actions).action, 'open_documents');
  const capture = processLocalPhoneVoiceCommand('capture note buy milk', actions);
  assert.equal(capture.action, 'capture_note');
  assert.ok(capture.reply.startsWith('Capturing note:'), 'async save must not be claimed done: ' + capture.reply);
  assert.deepEqual(notes, ['buy milk']);
  const unknown = processLocalPhoneVoiceCommand('explain music theory to me', actions);
  assert.equal(unknown.action, 'offline_notice');
  assert.ok(unknown.reply.includes('Asking the phone brain if its model is downloaded'));
  assert.deepEqual(chat, ['explain music theory to me']);
  assert.equal(processLocalPhoneVoiceCommand('what time is it', actions).action, 'tell_time');
  const weather = processLocalPhoneVoiceCommand("what is today's weather", actions);
  assert.equal(weather.action, 'offline_notice');
  assert.equal(processLocalPhoneVoiceCommand('remember when we met', actions).action, 'offline_notice');
  assert.deepEqual(notes, ['buy milk']);
});

test('phone-proof fixes are present in source', () => {
  const music = readFileSync(new URL('../../windows/src/workspace/music-hub.ts', import.meta.url), 'utf8');
  assert.ok(music.includes('no streaming catalog in this build'));
  assert.ok(music.includes('Search your local music library'));
  const player = readFileSync(new URL('../../windows/src/workspace/speech-player.ts', import.meta.url), 'utf8');
  assert.ok(player.includes('Preview voice'));
  assert.ok(player.includes('pack samples are preview-only'));
  assert.ok(player.includes('anf-reader-voice'));
  assert.ok(main.includes("linkCall<{text:string;notice:string}>('/v1/ask'"));
  assert.ok(main.includes('No phone model is downloaded yet. Download the phone brain model in Chat'));
  assert.ok(main.includes('The phone brain cannot answer in its current state. Check its status in Chat. Your question stayed on this phone.'));
  assert.ok(main.includes('Awaiting verification: '));
  assert.ok(main.includes('is size-complete. Ask phone brain checks SHA-256 locally before answering'));
  assert.ok(main.includes('if(brainCanUsePcFallback(status)&&pairing.value.trim())'));
  assert.ok(main.includes('Phone brain (offline AI)'));
  // The Stop button must survive run() disabling every other control,
  // or a generation could not be cancelled from Chat.
  assert.ok(main.includes("brainStopBtn.dataset.keepEnabled='1'"));
  assert.ok(main.includes("el.dataset.keepEnabled!=='1'"));
});
