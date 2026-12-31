import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  TALK_STEPS, autoModeAllows, createHoldController, defaultSpeak, emptyTalkState,
  helloAnswer, holdDecision, matchSkillTrigger, pickLocalVoice, spokenHelloAnswer,
  talkProgress, freshState, PROOF_TTL_MS, type TalkSetupState,
} from '../src/workspace/talk-setup.js';

const state = (over: Partial<TalkSetupState> = {}): TalkSetupState => ({...emptyTalkState(), ...over});

describe('talk setup journey', () => {
  it('has eight steps and is not ready before any proof runs', () => {
    assert.equal(TALK_STEPS.length, 8);
    const p = talkProgress(state());
    assert.equal(p.ready, false);
    assert.equal(p.done, 0);
    assert.match(p.verdict, /Not ready yet/);
    assert.match(p.verdict, /Let it hear you/);
  });

  it('ready only when brain, mic and hello all passed — recommended steps cannot substitute', () => {
    const almost = state({steps: {home: 'done', key: 'done', voice: 'done', auto: 'done', skill: 'done', brain: 'done', mic: 'done'}});
    assert.equal(talkProgress(almost).ready, false, 'hello missing means not ready');
    const ready = state({steps: {brain: 'done', mic: 'done', hello: 'done'}});
    assert.equal(talkProgress(ready).ready, true);
    assert.match(talkProgress(ready).verdict, /Ready to talk/);
    const failed = state({steps: {brain: 'done', mic: 'failed', hello: 'done'}});
    assert.equal(talkProgress(failed).ready, false, 'a failed mic is not a pass');
  });

  it('hold watchdog: recording only while really held, stop 0.3s after release, cap always wins', () => {
    assert.equal(holdDecision({heldMs: 1000, releasedAgoMs: null}), 'recording');
    assert.equal(holdDecision({heldMs: 1000, releasedAgoMs: 100}), 'recording', 'brief bounce does not cut the take');
    assert.equal(holdDecision({heldMs: 1000, releasedAgoMs: 300}), 'stop-released');
    assert.equal(holdDecision({heldMs: 1000, releasedAgoMs: 5000}), 'stop-released', 'missed key-up still stops');
    assert.equal(holdDecision({heldMs: 60_000, releasedAgoMs: null}), 'stop-max', 'stuck key stops itself');
    assert.equal(holdDecision({heldMs: 61_000, releasedAgoMs: 0}), 'stop-max');
  });

  it('auto mode never covers send, pay, delete or scripts', () => {
    for (const kind of ['send', 'pay', 'delete', 'script'] as const) {
      assert.equal(autoModeAllows('auto-safe', kind), false, kind);
      assert.equal(autoModeAllows('ask-first', kind), false, kind);
    }
    assert.equal(autoModeAllows('auto-safe', 'read'), true);
    assert.equal(autoModeAllows('auto-safe', 'draft'), true);
    assert.equal(autoModeAllows('ask-first', 'read'), false);
  });

  it('taught skills fire on their trigger words and nothing vaguer', () => {
    const skills = [{name: 'Morning brief', trigger: 'morning brief', steps: 'Plan, then weather'}];
    assert.equal(matchSkillTrigger(skills, 'Morning brief!')?.name, 'Morning brief');
    assert.equal(matchSkillTrigger(skills, 'please morning brief now')?.name, 'Morning brief');
    assert.equal(matchSkillTrigger(skills, 'morning'), undefined);
    assert.equal(matchSkillTrigger(skills, 'brief morning'), undefined);
    assert.equal(matchSkillTrigger(skills, ''), undefined);
    assert.equal(matchSkillTrigger([{name: 'X', trigger: 'ab', steps: 'y'}], 'ab'), undefined, 'too-short trigger never fires');
  });

  it('say-hello answers from the real workspace and invents nothing when empty', () => {
    assert.match(helloAnswer('', []), /no projects/);
    assert.match(helloAnswer('Documents/AnF', []), /Documents\/AnF/);
    const answer = helloAnswer('', ['Notes', 'Reading', 'Spanish', 'Music']);
    assert.match(answer, /4 projects/);
    assert.match(answer, /Notes, Reading, Spanish, and 1 more/);
    assert.match(helloAnswer('', ['Only']), /1 project in your workspace: Only/);
    assert.doesNotMatch(helloAnswer('', ['Only']), /I can hear you/, 'typed input is not claimed as heard');
  });

  it('spoken hello is project count only — no home folder, no private titles', () => {
    const spoken = spokenHelloAnswer(4);
    assert.equal(spoken, 'Hello. You have 4 projects in your workspace.');
    for (const secret of ['Notes', 'Reading', 'Spanish', 'Music', 'Documents/AnF']) {
      assert.doesNotMatch(spoken, new RegExp(secret.replace('/', '\\/')), secret);
    }
    assert.equal(spokenHelloAnswer(1), 'Hello. You have 1 project in your workspace.');
    assert.match(spokenHelloAnswer(0), /no projects/);
    const src = readFileSync(new URL('../src/workspace/talk-setup.ts', import.meta.url), 'utf8');
    assert.match(src, /spokenHelloAnswer\(titles\.length\)/, 'hello speaks the count line');
    assert.doesNotMatch(src, /speak[^)]*\(answer\)/, 'the on-screen answer is never spoken');
  });

  it('speech uses a known local voice only, and declines without one', async () => {
    const network = {name: 'Cloud Voice', localService: false, default: true};
    const local = {name: 'Local Voice', localService: true};
    const localDefault = {name: 'Local Default', localService: true, default: true};
    assert.equal(pickLocalVoice([network, local, localDefault]), localDefault, 'local default beats network default');
    assert.equal(pickLocalVoice([network, local]), local);
    assert.equal(pickLocalVoice([network]), undefined);
    assert.equal(pickLocalVoice([]), undefined);

    let spoke = 0;
    const declined = await defaultSpeak('private text', {
      synth: {getVoices: () => [network], speak: () => { spoke++; }},
      makeUtterance: () => ({voice: null, onend: null, onerror: null}),
    });
    assert.equal(declined.ok, false, 'no local voice means the step stays unproved');
    assert.equal(spoke, 0, 'nothing is sent to a network voice');
    assert.match(declined.detail, /No known local/);

    const utterance: {voice: unknown; onend: (() => void) | null; onerror: (() => void) | null} =
      {voice: null, onend: null, onerror: null};
    const done = defaultSpeak('Hello. You have 2 projects in your workspace.', {
      synth: {getVoices: () => [network, local], speak: u => { spoke++; u.onend?.(); }},
      makeUtterance: () => utterance,
    });
    const outcome = await done;
    assert.equal(outcome.ok, true);
    assert.equal(utterance.voice, local, 'utterance carries the local voice');
    assert.match(outcome.detail, /Local Voice/, 'receipt names the local voice');
  });

  it('hold test starts and stops a real recorder; failure is labelled, never claimed', async () => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    let started = 0;
    let stopped = 0;
    const settles: Array<[boolean, string]> = [];
    const hold = createHoldController({
      startRecorder: async () => { started++; return {stop: () => { stopped++; }}; },
      onSettle: (ok, receipt) => { settles.push([ok, receipt]); },
      releaseDelayMs: 5,
      maxHoldMs: 10_000,
    });
    await hold.begin();
    assert.equal(started, 1, 'recorder starts on hold');
    hold.release();
    await sleep(30);
    assert.equal(stopped, 1, 'recorder stops after release');
    assert.equal(settles.length, 1);
    assert.equal(settles[0][0], true);
    assert.match(settles[0][1], /Recorder started while held and stopped/);

    const failed: Array<[boolean, string]> = [];
    const denied = createHoldController({
      startRecorder: async () => { throw new Error('permission denied'); },
      onSettle: (ok, receipt) => { failed.push([ok, receipt]); },
      releaseDelayMs: 5,
    });
    await denied.begin();
    denied.release();
    await sleep(20);
    assert.equal(failed.length, 1);
    assert.equal(failed[0][0], false, 'a recorder that never started fails the step');
    assert.match(failed[0][1], /Key timing only/);
    assert.match(failed[0][1], /NOT proved/);
    assert.doesNotMatch(failed[0][1], /can never stick/);
  });

  it('hold release timer firing a tick early still stops the recorder', async () => {
    // Regression: the single-shot release timer could fire before the
    // confirm delay elapsed (clock granularity), holdDecision said
    // 'recording', and nothing rescheduled — the recorder never stopped
    // (gates flake: stopped 0 !== 1). Fake clock pins the early fire.
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    let t = 0;
    let stopped = 0;
    const settles: Array<[boolean, string]> = [];
    const hold = createHoldController({
      startRecorder: async () => ({stop: () => { stopped++; }}),
      onSettle: (ok, receipt) => { settles.push([ok, receipt]); },
      now: () => t,
      releaseDelayMs: 5,
      maxHoldMs: 10_000,
    });
    await hold.begin();
    hold.release();
    t = 4; // timer fires with only 4ms elapsed: must re-arm, not drop
    await sleep(15);
    assert.equal(stopped, 0, 'not stopped before the confirm delay');
    t = 10;
    await sleep(30);
    assert.equal(stopped, 1, 'recorder stops once the delay has elapsed');
    assert.equal(settles.length, 1);
    assert.equal(settles[0][0], true);
  });

  it('is wired into the workspace home beside first-run setup, with real probes', () => {
    const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
    assert.match(main, /createTalkSetup/);
    assert.match(main, /section\('home','Home',dashboard\.root\)/, 'home panel holds the dashboard');
    assert.match(main, /homePanel\.prepend\(talkSetup\.root\)/,
      'talk card prepends before the dashboard, not buried after it');
    assert.doesNotMatch(main, /\.append\(talkSetup\.root\)/);
    assert.match(main, /if\(!homePanel\)throw new Error\('Talk setup: home panel missing/,
      'missing home panel fails loud, card never silently dropped');
    assert.doesNotMatch(main, /panels\.get\('home'\)\?\./, 'no silent optional chaining on placement');
    assert.doesNotMatch(main, /firstRunSetup\.root,talkSetup\.root/,
      'talk card must not sit in the shell flow above every view');
    assert.match(main, /workspace_diagnostics/);
    assert.match(main, /workspace_list_projects/);
  });

  it('stale required proofs expire instead of trusting old receipts', () => {
    const old = state({steps: {brain: 'done', mic: 'done', hello: 'done', home: 'done'}, provedAt: {brain: 0, mic: 0, hello: 0}});
    const fresh = freshState(old, PROOF_TTL_MS + 1);
    assert.equal(talkProgress(fresh).ready, false);
    assert.equal(fresh.steps.home, 'done', 'choices persist; only required proofs expire');
    assert.equal(talkProgress(freshState(old, 1000)).ready, true);
  });

  it('never labels the system voice as the voice pack', () => {
    const src = readFileSync(new URL('../src/workspace/talk-setup.ts', import.meta.url), 'utf8');
    assert.match(src, /not your voice pack/);
    assert.match(src, /preview-only/);
    assert.doesNotMatch(src, /curl|install\.sh|sign in to/i, 'no install-command or account step');
  });
});
