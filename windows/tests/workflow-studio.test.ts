import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATES, blockStep, completeStep, createRun, currentStep, inferTemplate,
  loadRun, progress, receiptText, saveRun, skipStep, unblockStep, type RunStore,
} from '../../shared/domain/workflow-studio.js';
import {
  applySettingsCommand, contrastRatio, escPress, loadSettings, saveSettings,
  sessionTransition, DEFAULT_SETTINGS, type SettingsStore,
} from '../../shared/domain/live-settings.js';

function mapStore(): RunStore & SettingsStore & {map: Map<string, string>} {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('all three catalog workflow families exist with gated outward steps', () => {
  assert.deepEqual(TEMPLATES.map((t) => t.id), ['coding', 'team', 'marketing']);
  for (const t of TEMPLATES) {
    assert.ok(t.steps.some((s) => s.gate === 'approval+evidence'), `${t.id} has an approval gate`);
  }
});

test('goal words infer the template; unknown goals infer nothing', () => {
  assert.equal(inferTemplate('fix the login bug'), 'coding');
  assert.equal(inferTemplate('coordinate the agent team lanes'), 'team');
  assert.equal(inferTemplate('plan a social campaign for the audience'), 'marketing');
  assert.equal(inferTemplate('water the plants'), null);
});

test('empty goal is refused; a run starts on its first step', () => {
  assert.match(createRun('coding', '  ', '2026-12-26T21:00:00Z').error ?? '', /goal/);
  const {run} = createRun('coding', 'fix the login bug', '2026-12-26T21:00:00Z');
  assert.ok(run);
  assert.equal(currentStep(run)?.def.id, 'plan');
  assert.deepEqual(progress(run), {done: 0, total: 7, finished: false});
});

test('evidence gates refuse done without evidence; approval gates refuse without approval', () => {
  let {run} = createRun('marketing', 'post about the launch', '2026-12-26T21:00:00Z');
  assert.ok(run);
  assert.match(completeStep(run, {}).error ?? '', /evidence/);
  run = completeStep(run, {evidence: 'audience: local readers'}).run;
  run = completeStep(run, {evidence: 'draft v1 written'}).run;
  assert.equal(currentStep(run)?.def.id, 'approve');
  assert.match(completeStep(run, {evidence: 'exact text shown'}).error ?? '', /approval/);
  run = completeStep(run, {evidence: 'exact text shown', approved: true}).run;
  assert.equal(currentStep(run)?.def.id, 'schedule');
});

test('gate steps cannot be skipped; blocked steps keep their reason and unblock', () => {
  let {run} = createRun('team', 'coordinate the lanes', '2026-12-26T21:00:00Z');
  assert.ok(run);
  assert.match(skipStep(run).error ?? '', /cannot be skipped/);
  assert.match(blockStep(run, '').error ?? '', /blocker/);
  run = blockStep(run, 'waiting on reviewer').run;
  assert.equal(currentStep(run)?.step.status, 'blocked');
  assert.match(receiptText(run), /waiting on reviewer/);
  run = unblockStep(run);
  assert.equal(currentStep(run)?.step.status, 'active');
  run = completeStep(run, {evidence: 'roster named'}).run;
  assert.match(receiptText(run), /Blocked: Name the roster — waiting on reviewer/);
});

test('a full coding run finishes and its receipt states what did not happen', () => {
  let {run} = createRun('coding', 'fix the login bug', '2026-12-26T21:00:00Z');
  assert.ok(run);
  for (let i = 0; i < 7; i++) {
    const r = completeStep(run, {evidence: `proof ${i}`, approved: true});
    assert.equal(r.error, undefined);
    run = r.run;
  }
  assert.equal(progress(run).finished, true);
  assert.match(completeStep(run, {evidence: 'x'}).error ?? '', /finished/);
  const receipt = receiptText(run);
  assert.match(receipt, /7\/7 steps done/);
  assert.match(receipt, /posted and sent nothing/);
});

test('run persistence round-trips and rejects malformed stored runs', () => {
  const store = mapStore();
  const {run} = createRun('team', 'coordinate the lanes', '2026-12-26T21:00:00Z');
  assert.ok(run);
  saveRun(store, run);
  assert.equal(loadRun(store)?.goal, 'coordinate the lanes');
  store.setItem('anf-workflow-studio-run-v1', '{"templateId":"nope","steps":[]}');
  assert.equal(loadRun(store), null);
  saveRun(store, null);
  assert.equal(loadRun(store), null);
});

test('settings commands change overlay colour, cursor speed and mode by words', () => {
  let r = applySettingsCommand(DEFAULT_SETTINGS, 'make the overlay text red');
  assert.equal(r.settings.overlayText, '#d7263d');
  r = applySettingsCommand(r.settings, 'background dark green');
  assert.equal(r.settings.overlayBg, '#123524');
  r = applySettingsCommand(r.settings, 'cursor faster');
  assert.equal(r.settings.cursorSpeed, 'fast');
  r = applySettingsCommand(r.settings, 'do it for me');
  assert.equal(r.settings.mode, 'do');
  r = applySettingsCommand(r.settings, 'guide me');
  assert.equal(r.settings.mode, 'guide');
  const bad = applySettingsCommand(r.settings, 'sing me a song');
  assert.match(bad.error ?? '', /Not recognized/);
  assert.deepEqual(bad.settings, r.settings);
});

test('low-contrast overlay choices are warned about, never silently accepted', () => {
  const r = applySettingsCommand(DEFAULT_SETTINGS, 'overlay text dark green');
  assert.ok(r.changes.some((c) => /hard to read/.test(c)));
  assert.ok(contrastRatio('#000000', '#ffffff') > 20);
});

test('Esc twice within the window stops; slow presses do not', () => {
  let s = escPress({lastPressMs: null}, 1000);
  assert.equal(s.triggered, false);
  s = escPress(s.state, 1400);
  assert.equal(s.triggered, true);
  s = escPress({lastPressMs: null}, 1000);
  s = escPress(s.state, 2000);
  assert.equal(s.triggered, false);
});

test('mute, minimize and stop stay three distinct session states', () => {
  assert.equal(sessionTransition('live', 'mute').state, 'muted');
  assert.equal(sessionTransition('muted', 'unmute').state, 'live');
  assert.equal(sessionTransition('live', 'minimize').state, 'minimized');
  assert.equal(sessionTransition('minimized', 'restore').state, 'live');
  assert.equal(sessionTransition('minimized', 'stop').state, 'idle');
  assert.match(sessionTransition('live', 'minimize').note, /still live/);
  assert.match(sessionTransition('live', 'stop').note, /ended/);
});

test('settings persistence sanitizes unknown stored values', () => {
  const store = mapStore();
  saveSettings(store, {...DEFAULT_SETTINGS, cursorSpeed: 'fast', mode: 'do'});
  assert.equal(loadSettings(store).cursorSpeed, 'fast');
  store.setItem('anf-live-settings-v1', '{"overlayBg":"red","cursorSpeed":"warp","mode":"yolo"}');
  assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
});

test('user mute/stop fence: deferred auto-unmute never undoes explicit mute or stop (fake listener)', async () => {
  const {createUserMicFence} = await import('../../shared/domain/live-settings.js');
  const fake = {
    muted: false, listening: true, awake: 0,
    setMuted(m: boolean) { this.muted = m; },
    keepAwake() { this.awake++; },
    getMuted() { return this.muted; },
    getListeningState() { return this.listening; },
  };
  const fence = createUserMicFence(fake);
  // Speech ends; the 400 ms idle callback is scheduled (deferred).
  fence.autoMute();
  const genAtSchedule = fence.generation();
  let release!: () => void;
  const deferred = new Promise<void>((r) => { release = r; });
  const idleCallback = deferred.then(() => fence.autoUnmute(genAtSchedule));
  // User presses Mute before the deferred callback fires.
  assert.equal(fence.muteByUser(), 'muted');
  release();
  assert.equal(await idleCallback, false);
  assert.equal(fake.muted, true, 'explicit user mute survives the deferred idle callback');
  assert.equal(fence.state(), 'muted');
  // Only explicit resume reopens.
  assert.equal(fence.resumeByUser(), 'listening');
  assert.equal(fake.muted, false);
  // Stop: same fence, actual state reported as stopped, auto paths no-op.
  const gen2 = fence.generation();
  assert.equal(fence.stopByUser(), 'stopped');
  assert.equal(fence.autoUnmute(gen2), false);
  assert.equal(fence.autoUnmute(), false);
  assert.equal(fake.muted, true, 'stop never unmutes');
  assert.equal(fence.resumeByUser(), 'listening');
  // No user fence: deferred auto-unmute still reopens (normal follow-up).
  fence.autoMute();
  assert.equal(fence.autoUnmute(fence.generation()), true);
  assert.equal(fake.muted, false);
});
