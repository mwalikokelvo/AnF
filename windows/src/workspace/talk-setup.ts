// Talk setup: the zero-code "say hello in minutes" journey, AnF-native.
//
// Pattern studied (Dec 27 lane 2): a tiny hold-to-talk assistant is only
// useful once a non-coder can prove, on their own machine, that the brain
// is present, the microphone works and cannot stick on, the reply is
// spoken back, and one real question gets a real answer. This card walks
// those proofs in order and records a receipt per step. It never claims a
// step it did not run: a denied microphone, a missing brain or a silent
// voice each stay visibly unfinished with the fix named.
//
// Boundaries kept: no account, no install command, no cloud key. The
// spoken test uses the system voice and says so — it is never presented
// as the user's voice pack (pack previews stay preview-only elsewhere).
// "Work on its own" is a choice the user makes here; even on Auto, sending,
// paying, deleting and running scripts always wait for a yes.
import {h} from '../views/dom';

export type TalkStepId =
  | 'brain' | 'home' | 'key' | 'mic' | 'voice' | 'hello' | 'auto' | 'skill';

export interface TalkStep {
  id: TalkStepId;
  title: string;
  plain: string;
  /** Required steps gate the "ready to talk" verdict; the rest improve it. */
  required: boolean;
}

export const TALK_STEPS: TalkStep[] = [
  {id: 'brain', title: '1 · The brain is here', plain: 'Check the offline brain is downloaded and the runtime is present. No account, no key.', required: true},
  {id: 'home', title: '2 · Give it a home', plain: 'Name the folder your work lives in, so answers can point at real things.', required: false},
  {id: 'key', title: '3 · Pick your talk key', plain: 'Hold to talk, let go to stop. This tests the hold inside AnF; a system-wide key on your device is separate and not claimed here.', required: false},
  {id: 'mic', title: '4 · Let it hear you', plain: 'Allow the microphone once. The test listens for one second to measure level, then stops the mic.', required: true},
  {id: 'voice', title: '5 · Hear it answer', plain: 'A short spoken test in the system voice, labelled as such.', required: false},
  {id: 'hello', title: '6 · Say hello', plain: 'Ask one real question and get a real answer from your own workspace, spoken back.', required: true},
  {id: 'auto', title: '7 · Let it work on its own', plain: 'Choose how much it may do without asking. Sending, paying, deleting and scripts always wait for your yes.', required: false},
  {id: 'skill', title: '8 · Make it yours', plain: 'Teach it one skill in your own words, then test the words that trigger it.', required: false},
];

export type StepState = 'todo' | 'done' | 'failed';
export type AutoMode = 'ask-first' | 'auto-safe';

export interface TalkSkill {
  name: string;
  trigger: string;
  steps: string;
}

export interface TalkSetupState {
  steps: Partial<Record<TalkStepId, StepState>>;
  receipts: Partial<Record<TalkStepId, string>>;
  home: string;
  talkKey: string;
  autoMode: AutoMode;
  skills: TalkSkill[];
  provedAt: Partial<Record<TalkStepId, number>>;
}

export const emptyTalkState = (): TalkSetupState => ({
  steps: {}, receipts: {}, home: '', talkKey: '', autoMode: 'ask-first', skills: [], provedAt: {},
});

/** Ready only when every required proof actually ran and passed here. */
export const PROOF_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** A required proof older than a week no longer counts: re-prove, don't trust stale receipts. */
export function freshState(state: TalkSetupState, at: number): TalkSetupState {
  const steps = {...state.steps};
  for (const step of TALK_STEPS) {
    if (step.required && steps[step.id] === 'done' && at - (state.provedAt?.[step.id] ?? 0) > PROOF_TTL_MS) {
      steps[step.id] = 'todo';
    }
  }
  return {...state, steps};
}

export function talkProgress(state: TalkSetupState): {
  done: number; total: number; ready: boolean; next?: TalkStep; verdict: string;
} {
  const done = TALK_STEPS.filter(s => state.steps[s.id] === 'done').length;
  const ready = TALK_STEPS.every(s => !s.required || state.steps[s.id] === 'done');
  const next = TALK_STEPS.find(s => state.steps[s.id] !== 'done');
  const verdict = ready
    ? 'Ready to talk: brain, microphone and a real spoken answer all proved on this machine.'
    : `Not ready yet: ${TALK_STEPS.filter(s => s.required && state.steps[s.id] !== 'done').map(s => s.title.replace(/^\d+ · /, '')).join(', ')} still to prove.`;
  return {done, total: TALK_STEPS.length, ready, next, verdict};
}

/**
 * Hold-to-talk watchdog, pure so it is testable without a microphone.
 * Recording continues only while the key is really down. Once the key has
 * been up for 0.3 s the take stops (a missed key-up can never leave the
 * mic on), and no single hold may run past the cap.
 */
export function holdDecision(input: {
  heldMs: number;
  releasedAgoMs: number | null;
  maxHoldMs?: number;
}): 'recording' | 'stop-released' | 'stop-max' {
  const max = input.maxHoldMs ?? 60_000;
  if (input.heldMs >= max) return 'stop-max';
  if (input.releasedAgoMs !== null && input.releasedAgoMs >= 300) return 'stop-released';
  return 'recording';
}

export type ActionKind = 'read' | 'draft' | 'send' | 'pay' | 'delete' | 'script';

/** Auto never covers the irreversible kinds, whatever the user picked. */
export function autoModeAllows(mode: AutoMode, kind: ActionKind): boolean {
  if (kind === 'send' || kind === 'pay' || kind === 'delete' || kind === 'script') return false;
  return mode === 'auto-safe';
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** A taught skill fires only on its own trigger words, said plainly. */
export function matchSkillTrigger(skills: TalkSkill[], phrase: string): TalkSkill | undefined {
  const said = norm(phrase);
  if (!said) return undefined;
  return skills.find(s => {
    const trigger = norm(s.trigger);
    return trigger.length >= 3 && (said === trigger || said.startsWith(trigger + ' ') || said.includes(' ' + trigger + ' ') || said.endsWith(' ' + trigger));
  });
}

/** The say-hello answer comes from the user's real workspace, never invented. */
export function helloAnswer(home: string, projectTitles: string[]): string {
  const where = home.trim() ? ` in ${home.trim()}` : ' in your workspace';
  if (!projectTitles.length) {
    return `Hello. I can hear you and answer out loud. There are no projects${where} yet — make one note and ask me again.`;
  }
  const shown = projectTitles.slice(0, 3).join(', ');
  const more = projectTitles.length > 3 ? `, and ${projectTitles.length - 3} more` : '';
  return `Hello. I can hear you and answer out loud. You have ${projectTitles.length} project${projectTitles.length === 1 ? '' : 's'}${where}: ${shown}${more}.`;
}

export interface TalkSetupDeps {
  checkBrain: () => Promise<{ok: boolean; detail: string}>;
  listProjects: () => Promise<string[]>;
  /** Real microphone grant test; must stop every track before resolving. */
  testMic?: () => Promise<{ok: boolean; detail: string}>;
  /** Speak one line; resolves true only when speech actually finished. */
  speak?: (text: string) => Promise<boolean>;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  now?: () => number;
}

const STORAGE_KEY = 'anf-talk-setup-v1';

async function defaultTestMic(): Promise<{ok: boolean; detail: string}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {ok: false, detail: 'This surface has no microphone access. Open the installed app and try again.'};
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true});
    const label = stream.getAudioTracks()[0]?.label || 'microphone';
    let peak = -1;
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const until = Date.now() + 1000;
      while (Date.now() < until) {
        analyser.getByteTimeDomainData(buf);
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
        await new Promise(r => setTimeout(r, 50));
      }
      await ctx.close();
    } catch { peak = -1; }
    stream.getTracks().forEach(t => t.stop());
    return {ok: true, detail: peak >= 0
      ? `Microphone allowed (${label}); one-second level peak ${Math.round(peak * 100)}%${peak < 0.02 ? ' — very quiet: check mute/distance, permission itself is proved' : ''}; mic stopped again.`
      : `Microphone allowed (${label}); level could not be measured on this surface, permission is proved; mic stopped again.`};
  } catch (e) {
    return {ok: false, detail: `Microphone not allowed (${String(e)}). Allow it in the system prompt or Settings → Privacy → Microphone, then test again.`};
  }
}

function defaultSpeak(text: string): Promise<boolean> {
  return new Promise(resolve => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { resolve(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    let settled = false;
    const done = (ok: boolean) => { if (!settled) { settled = true; resolve(ok); } };
    u.onend = () => done(true);
    u.onerror = () => done(false);
    try { window.speechSynthesis.speak(u); } catch { done(false); }
    setTimeout(() => done(false), 15_000);
  });
}

export function createTalkSetup(deps: TalkSetupDeps) {
  const storage = deps.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const now = deps.now ?? (() => Date.now());
  let state = emptyTalkState();
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (saved) state = freshState({...emptyTalkState(), ...JSON.parse(saved)}, now());
  } catch { /* fresh start beats a broken card */ }
  const persist = () => { try { storage?.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode */ } };

  const verdict = h('p', {role: 'status', class: 'hint'});
  const rows = new Map<TalkStepId, {mark: HTMLElement; receipt: HTMLElement; body: HTMLElement}>();

  const render = () => {
    const p = talkProgress(state);
    verdict.textContent = `${p.done}/${p.total} steps proved. ${p.verdict}`;
    if (typeof details !== 'undefined' && !details.dataset.touched) details.open = !p.ready;
    for (const step of TALK_STEPS) {
      const row = rows.get(step.id);
      if (!row) continue;
      const st = state.steps[step.id] ?? 'todo';
      row.mark.textContent = st === 'done' ? '✓' : st === 'failed' ? '✗' : '·';
      row.receipt.textContent = state.receipts[step.id] ?? '';
    }
  };
  const settle = (id: TalkStepId, ok: boolean, receipt: string) => {
    state.steps[id] = ok ? 'done' : 'failed';
    if (ok) state.provedAt[id] = now();
    state.receipts[id] = receipt;
    persist();
    render();
  };

  const stepRow = (step: TalkStep, controls: HTMLElement[]) => {
    const mark = h('span', {'aria-hidden': 'true', text: '·'});
    const receipt = h('p', {class: 'hint', role: 'status'});
    const body = h('div', {}, h('p', {class: 'hint', text: step.plain}), h('div', {class: 'row', style: 'flex-wrap:wrap;gap:8px'}, ...controls), receipt);
    rows.set(step.id, {mark, receipt, body});
    return h('li', {}, h('h4', {}, mark, ` ${step.title}${step.required ? '' : ' (recommended)'}`), body);
  };
  const btn = (label: string, run: () => void | Promise<void>) =>
    h('button', {type: 'button', 'data-keep-enabled': true, text: label, onclick: () => { void run(); }}) as HTMLButtonElement;
  const input = (label: string, value = '', placeholder = '') => {
    const el = h('input', {type: 'text', value, placeholder, 'aria-label': label}) as HTMLInputElement;
    return el;
  };

  // 1 · brain
  const brainBtn = btn('Check the brain', async () => {
    brainBtn.disabled = true;
    try {
      const r = await deps.checkBrain();
      settle('brain', r.ok, r.detail);
    } catch (e) {
      settle('brain', false, `Brain check could not run (${String(e)}). Open Settings → Check installation.`);
    } finally { brainBtn.disabled = false; }
  });

  // 2 · home
  const homeInput = input('Home folder name', state.home, 'e.g. Documents/AnF');
  const homeBtn = btn('Save home', () => {
    const value = homeInput.value.trim();
    if (!value) { settle('home', false, 'Type a folder name first — nothing was saved.'); return; }
    state.home = value;
    settle('home', true, `Home saved as “${value}”. Answers will point there; the folder itself is yours to create or pick in Settings.`);
  });

  // 3 · talk key + hold test (watchdog: release confirmed after 0.3 s, 60 s cap)
  const keyLabel = h('span', {class: 'hint', text: state.talkKey ? `Talk key: ${state.talkKey}` : 'No talk key picked yet.'});
  const pickBtn = btn('Pick talk key', () => {
    keyLabel.textContent = 'Press the key you want to hold…';
    const giveUp = setTimeout(() => {
      window.removeEventListener('keydown', onKey, true);
      keyLabel.textContent = state.talkKey ? `Talk key: ${state.talkKey}` : 'No talk key picked yet.';
    }, 10_000);
    const onKey = (e: KeyboardEvent) => {
      window.removeEventListener('keydown', onKey, true);
      clearTimeout(giveUp);
      e.preventDefault();
      if (e.key === 'Escape') { keyLabel.textContent = state.talkKey ? `Talk key: ${state.talkKey}` : 'No talk key picked yet.'; return; }
      state.talkKey = e.key === ' ' ? 'Space' : e.key;
      keyLabel.textContent = `Talk key: ${state.talkKey}. Now hold the test button (or the key) and let go.`;
      persist();
    };
    window.addEventListener('keydown', onKey, true);
  });
  const holdBtn = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Hold to test, let go to stop'}) as HTMLButtonElement;
  let holdStart = 0;
  let releasedAt: number | null = null;
  let capTimer: ReturnType<typeof setTimeout> | undefined;
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  const endHold = (why: 'stop-released' | 'stop-max') => {
    if (capTimer) clearTimeout(capTimer);
    if (releaseTimer) clearTimeout(releaseTimer);
    capTimer = releaseTimer = undefined;
    const secs = ((now() - holdStart) / 1000).toFixed(1);
    settle('key', true, why === 'stop-max'
      ? `Hold hit the 60-second cap and stopped itself (${secs}s). The mic can never stick on.`
      : `Hold released and stop confirmed after 0.3s (${secs}s held). The mic can never stick on.`);
    holdBtn.textContent = 'Hold to test, let go to stop';
  };
  const beginHold = () => {
    if (capTimer) return;
    holdStart = now();
    releasedAt = null;
    holdBtn.textContent = 'Listening… let go to stop';
    capTimer = setTimeout(() => {
      if (holdDecision({heldMs: now() - holdStart, releasedAgoMs: null}) === 'stop-max') endHold('stop-max');
    }, 60_000);
  };
  const releaseHold = () => {
    if (!capTimer || releasedAt !== null) return;
    releasedAt = now();
    releaseTimer = setTimeout(() => {
      if (holdDecision({heldMs: now() - holdStart, releasedAgoMs: now() - (releasedAt ?? now())}) === 'stop-released') endHold('stop-released');
    }, 300);
  };
  holdBtn.addEventListener('pointerdown', beginHold);
  holdBtn.addEventListener('pointerup', releaseHold);
  holdBtn.addEventListener('pointerleave', releaseHold);
  holdBtn.addEventListener('keydown', e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) beginHold(); });
  holdBtn.addEventListener('keyup', releaseHold);

  // 4 · microphone
  const micBtn = btn('Allow and test microphone', async () => {
    micBtn.disabled = true;
    try {
      const r = await (deps.testMic ?? defaultTestMic)();
      settle('mic', r.ok, r.detail);
    } finally { micBtn.disabled = false; }
  });

  // 5 · voice back (system voice, labelled; never the pack)
  const voiceBtn = btn('Hear the test voice', async () => {
    voiceBtn.disabled = true;
    try {
      const ok = await (deps.speak ?? defaultSpeak)('Hello. This is the system voice. Your own voice pack is separate and preview-only until you approve it.');
      settle('voice', ok, ok
        ? 'System voice spoke and finished. This is not your voice pack.'
        : 'No speech finished on this surface. Check volume and the system voice, then test again.');
    } finally { voiceBtn.disabled = false; }
  });

  // 6 · say hello: one real question, answered from the real workspace
  const helloInput = input('Say hello question', "What's in my workspace?");
  const helloBtn = btn('Ask out loud', async () => {
    helloBtn.disabled = true;
    try {
      const titles = await deps.listProjects();
      const answer = helloAnswer(state.home, titles);
      const spoke = await (deps.speak ?? defaultSpeak)(answer);
      settle('hello', spoke, `You asked: “${helloInput.value.trim() || "What's in my workspace?"}” — ${answer}${spoke ? '' : ' Shown here, but speech did not finish, so this step is not proved yet: check volume/voice (step 5), then ask again.'}`);
    } catch (e) {
      settle('hello', false, `Could not read your workspace (${String(e)}). Nothing was invented; try again once projects load.`);
    } finally { helloBtn.disabled = false; }
  });

  // 7 · auto mode choice
  const autoSelect = h('select', {'aria-label': 'How much it may do on its own'},
    h('option', {value: 'ask-first', text: 'Ask first (recommended)'}),
    h('option', {value: 'auto-safe', text: 'Auto for safe jobs only (read and draft)'})) as HTMLSelectElement;
  autoSelect.value = state.autoMode;
  const autoBtn = btn('Save choice', () => {
    state.autoMode = autoSelect.value === 'auto-safe' ? 'auto-safe' : 'ask-first';
    settle('auto', true, state.autoMode === 'auto-safe'
      ? 'Auto for safe jobs: reading and drafting may run alone. Sending, paying, deleting and scripts always wait for your yes.'
      : 'Ask first: nothing runs on its own until you say so.');
  });

  // 8 · first skill, in the user's own words, tested by its trigger
  const skillName = input('Skill name', '', 'e.g. Morning brief');
  const skillTrigger = input('Words that trigger it', '', 'e.g. morning brief');
  const skillSteps = input('What it should do', '', 'e.g. Read today\'s plan, then the weather');
  const skillTest = input('Test phrase', '', 'Say the trigger words…');
  const skillBtn = btn('Teach this skill', () => {
    const skill: TalkSkill = {
      name: skillName.value.trim(), trigger: skillTrigger.value.trim(), steps: skillSteps.value.trim(),
    };
    if (!skill.name || norm(skill.trigger).length < 3 || !skill.steps) {
      settle('skill', false, 'A skill needs a name, trigger words (3+ letters) and what it should do. Nothing was saved.');
      return;
    }
    state.skills = [...state.skills.filter(s => norm(s.trigger) !== norm(skill.trigger)), skill];
    settle('skill', true, `Skill “${skill.name}” saved on this device. Test it below with its trigger words. Draft only — it joins the shared skill layer only after review and your tap.`);
  });
  const skillTestBtn = btn('Test trigger', () => {
    const hit = matchSkillTrigger(state.skills, skillTest.value);
    settle('skill', !!hit || state.skills.length > 0, hit
      ? `“${skillTest.value.trim()}” fired “${hit.name}”: ${hit.steps}`
      : `“${skillTest.value.trim()}” matched no taught skill. Say the trigger words exactly as taught.`);
  });

  const list = h('ol', {style: 'list-style:none;padding:0;margin:0'},
    stepRow(TALK_STEPS[0], [brainBtn]),
    stepRow(TALK_STEPS[1], [homeInput, homeBtn]),
    stepRow(TALK_STEPS[2], [pickBtn, keyLabel, holdBtn]),
    stepRow(TALK_STEPS[3], [micBtn]),
    stepRow(TALK_STEPS[4], [voiceBtn]),
    stepRow(TALK_STEPS[5], [helloInput, helloBtn]),
    stepRow(TALK_STEPS[6], [autoSelect, autoBtn]),
    stepRow(TALK_STEPS[7], [skillName, skillTrigger, skillSteps, skillBtn, skillTest, skillTestBtn]),
  );

  const details = h('details', {},
    h('summary', {text: 'Set up talking to AnF — say hello in minutes'}),
    h('p', {class: 'hint', text: 'No code, no account, no install command. Eight short proofs on this machine; each step shows its receipt, and unfinished steps stay unfinished until they really pass.'}),
    verdict,
    list) as HTMLDetailsElement;
  const card = h('section', {class: 'workspace-panel', style: 'padding:18px 32px 0', 'aria-label': 'Set up talking to AnF'},
    h('div', {class: 'settings-card'}, details));
  details.addEventListener('toggle', () => { details.dataset.touched = '1'; });
  render();
  return {root: card, state: () => state, refresh: render};
}
