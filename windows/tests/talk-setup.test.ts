import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  TALK_STEPS, autoModeAllows, emptyTalkState, helloAnswer, holdDecision,
  matchSkillTrigger, talkProgress, freshState, PROOF_TTL_MS, type TalkSetupState,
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
  });

  it('is wired into the workspace home beside first-run setup, with real probes', () => {
    const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
    assert.match(main, /createTalkSetup/);
    assert.match(main, /panels\.get\('home'\)\?\.append\(talkSetup\.root\)/);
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
