import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

class FakeNode {
  constructor(public textContent: string = '') {}
}

class FakeEl {
  children: (FakeEl | FakeNode)[] = [];
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  listeners: Record<string, ((e: any) => void)[]> = {};
  classList = {
    classes: new Set<string>(),
    add(...cls: string[]) { for (const c of cls) this.classes.add(c); },
    remove(...cls: string[]) { for (const c of cls) this.classes.delete(c); },
    toggle(c: string, force?: boolean) {
      if (force === true) { this.classes.add(c); return true; }
      if (force === false) { this.classes.delete(c); return false; }
      if (this.classes.has(c)) { this.classes.delete(c); return false; }
      this.classes.add(c); return true;
    },
    contains(c: string) { return this.classes.has(c); },
  };
  private _className = '';
  get className(): string { return this._className; }
  set className(v: string) {
    this._className = v;
    this.classList.classes.clear();
    for (const c of v.split(/\s+/)) if (c) this.classList.add(c);
  }
  textContent = '';
  innerHTML = '';
  hidden = false;
  disabled = false;

  constructor(public tag: string) {}

  append(...items: (FakeEl | FakeNode)[]) {
    this.children.push(...items);
  }

  replaceChildren(...items: (FakeEl | FakeNode)[]) {
    this.children = [...items];
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  }

  setAttribute(k: string, v: string) {
    this.attributes[k] = v;
    if (k === 'class') {
      this.className = v;
    }
  }

  getAttribute(k: string): string | null {
    return this.attributes[k] ?? null;
  }

  addEventListener(type: string, fn: (e: any) => void) {
    (this.listeners[type] ??= []).push(fn);
  }

  click() {
    for (const fn of this.listeners['click'] ?? []) fn({ preventDefault() {} });
  }

  querySelector<T = FakeEl>(selector: string): T | null {
    const isClass = selector.startsWith('.');
    const cls = isClass ? selector.slice(1) : '';
    const match = (el: FakeEl): boolean => {
      if (isClass) {
        if (el.className.split(/\s+/).includes(cls) || el.classList.contains(cls)) return true;
      } else if (el.tag === selector.toLowerCase()) {
        return true;
      }
      return false;
    };

    const search = (node: FakeEl): FakeEl | null => {
      for (const child of node.children) {
        if (child instanceof FakeEl) {
          if (match(child)) return child;
          const found = search(child);
          if (found) return found;
        }
      }
      return null;
    };

    return search(this) as unknown as T;
  }
}

const g = globalThis as any;
const origDocument = g.document;
const origWindow = g.window;

// Each test gets a fresh event target, matching the browser lifecycle
// hooks registered by the real companion without retaining old listeners.
beforeEach(() => {
  g.document = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: (tag: string) => new FakeEl(tag),
    createTextNode: (text: string) => new FakeNode(text),
  });
  g.window = new EventTarget();
});
afterEach(() => {
  g.document = origDocument;
  g.window = origWindow;
});

import { createDeskCompanionView, type DeskCompanionState, processLocalPhoneVoiceCommand } from '../../android/web/desk-companion';

describe('Kevo Phase 8 Step 8.1: Android Desk Companion View & UI Components', () => {
  it('instantiates desk companion view with default idle state', () => {
    const companion = createDeskCompanionView();
    assert.ok(companion.root, 'root element exists');
    assert.strictEqual(companion.getState(), 'idle');
    assert.strictEqual(companion.getLevel(), 0);
  });

  it('updates state transitions correctly across all supported Kevo states', () => {
    const companion = createDeskCompanionView();
    const states: DeskCompanionState[] = ['off', 'idle', 'listening', 'thinking', 'speaking', 'alert'];

    for (const st of states) {
      companion.setState(st);
      assert.strictEqual(companion.getState(), st);
      assert.strictEqual(companion.root.getAttribute('data-state'), st);
    }
  });

  it('clamps speech loudness levels safely between 0 and 1', () => {
    const companion = createDeskCompanionView();
    companion.setState('speaking');

    companion.setLevel(0.75);
    assert.strictEqual(companion.getLevel(), 0.75);

    // Negative values clamp to 0
    companion.setLevel(-0.5);
    assert.strictEqual(companion.getLevel(), 0);

    // Values > 1 clamp to 1
    companion.setLevel(1.8);
    assert.strictEqual(companion.getLevel(), 1);
  });

  it('resets level to 0 when state transitions away from speech or listening', () => {
    const companion = createDeskCompanionView();
    companion.setState('speaking');
    companion.setLevel(0.8);
    assert.strictEqual(companion.getLevel(), 0.8);

    companion.setState('idle');
    assert.strictEqual(companion.getLevel(), 0);
  });

  it('displays and handles remote approval requests cleanly (HUD H.4)', () => {
    let approvedId: string | null = null;
    let approvalOutcome: boolean | null = null;

    const companion = createDeskCompanionView({
      onApprove: (id, approved) => {
        approvedId = id;
        approvalOutcome = approved;
      },
    });

    companion.showApprovalRequest({
      id: 'req-42',
      action: 'Send file to Android',
      summary: 'Send vault note "Meeting Notes.md" to phone',
    });

    assert.strictEqual(companion.getState(), 'alert');

    // Simulate clicking approve
    const approveBtn = companion.root.querySelector<FakeEl>('.desk-approve-btn');
    assert.ok(approveBtn, 'approve button exists');
    approveBtn.click();

    assert.strictEqual(approvedId, 'req-42');
    assert.strictEqual(approvalOutcome, true);
    assert.strictEqual(companion.getState(), 'idle');
  });

  it('handles remote denial of approval requests cleanly', () => {
    let approvedId: string | null = null;
    let approvalOutcome: boolean | null = null;

    const companion = createDeskCompanionView({
      onApprove: (id, approved) => {
        approvedId = id;
        approvalOutcome = approved;
      },
    });

    companion.showApprovalRequest({
      id: 'req-99',
      action: 'Delete local log file',
      summary: 'Delete kevo.log from disk',
    });

    // Simulate clicking deny
    const denyBtn = companion.root.querySelector<FakeEl>('.desk-deny-btn');
    assert.ok(denyBtn, 'deny button exists');
    denyBtn.click();

    assert.strictEqual(approvedId, 'req-99');
    assert.strictEqual(approvalOutcome, false);
    assert.strictEqual(companion.getState(), 'idle');
  });

  it('toggles connection badge between connected and offline states', () => {
    const companion = createDeskCompanionView();
    companion.setConnected(true, 'Main-PC');

    const badge = companion.root.querySelector<FakeEl>('.desk-connection-badge');
    assert.ok(badge);
    assert.ok(badge.textContent?.includes('Main-PC Connected'));
    assert.ok(badge.classList.contains('connected'));

    companion.setConnected(false);
    assert.ok(badge.textContent?.includes('Offline'));
    assert.ok(badge.classList.contains('disconnected'));
  });

  it('triggers exit callback when exit button clicked', () => {
    let exited = false;
    const companion = createDeskCompanionView({
      onExit: () => { exited = true; },
    });

    const exitBtn = companion.root.querySelector<FakeEl>('.desk-exit-btn');
    assert.ok(exitBtn);
    exitBtn.click();
    assert.strictEqual(exited, true);
  });

  it('auto-dismisses approval request when timeoutMs expires', async () => {
    let notifiedMsg = '';
    const companion = createDeskCompanionView({
      notify: (msg) => { notifiedMsg = msg; },
    });

    companion.showApprovalRequest({
      id: 'req-timeout',
      action: 'Restart Kevo Core',
      summary: 'Restarts speech and listener pipelines',
    }, 50);

    assert.ok(companion.getActiveApproval());
    assert.strictEqual(companion.getState(), 'alert');

    // Wait 70ms for timeout to fire
    await new Promise((r) => setTimeout(r, 70));

    assert.strictEqual(companion.getActiveApproval(), null);
    assert.strictEqual(companion.getState(), 'idle');
    assert.ok(notifiedMsg.includes('timed out'));
  });

  it('allows manual dismiss of approval without invoking onApprove', () => {
    let approvedCalled = false;
    const companion = createDeskCompanionView({
      onApprove: () => { approvedCalled = true; },
    });

    companion.showApprovalRequest({
      id: 'req-dismiss',
      action: 'Test action',
      summary: 'Testing dismiss',
    });

    assert.ok(companion.getActiveApproval());
    companion.dismissApproval();
    assert.strictEqual(companion.getActiveApproval(), null);
    assert.strictEqual(approvedCalled, false);
    assert.strictEqual(companion.getState(), 'idle');
  });

  it('processLocalPhoneVoiceCommand handles standalone instant queries offline', () => {
    let spoken = '';
    let stopped = false;
    let switchedView = '';

    const actions = {
      speak: (t: string) => { spoken = t; },
      stopSpeaking: () => { stopped = true; },
      switchView: (v: string) => { switchedView = v; },
    };

    const resTime = processLocalPhoneVoiceCommand('what time is it', actions);
    assert.strictEqual(resTime.handled, true);
    assert.strictEqual(resTime.action, 'tell_time');
    assert.ok(spoken.includes('It is currently'));

    const resDate = processLocalPhoneVoiceCommand('tell me the date', actions);
    assert.strictEqual(resDate.handled, true);
    assert.strictEqual(resDate.action, 'tell_date');
    assert.ok(spoken.includes('Today is'));

    const resStop = processLocalPhoneVoiceCommand('stop', actions);
    assert.strictEqual(resStop.handled, true);
    assert.strictEqual(resStop.action, 'stop');
    assert.strictEqual(stopped, true);

    const resNav = processLocalPhoneVoiceCommand('open writing', actions);
    assert.strictEqual(resNav.handled, true);
    assert.strictEqual(resNav.action, 'open_writing');
    assert.strictEqual(switchedView, 'writing');

    const resOffline = processLocalPhoneVoiceCommand('do complex math', actions);
    assert.strictEqual(resOffline.handled, true);
    assert.strictEqual(resOffline.action, 'offline_notice');
    assert.ok(spoken.includes('Asking the phone brain if its model is downloaded'));
  });

  it('handleStandaloneCommand triggers standalone phone parser', () => {
    const companion = createDeskCompanionView();
    const res = companion.handleStandaloneCommand('what time is it');
    assert.strictEqual(res.handled, true);
    assert.strictEqual(res.action, 'tell_time');
  });
});

describe('Kevo Phase 8 Step 8.5: Automated Verification & Desk Companion Test Suite', () => {
  it('waveform visualizer applies scale transform across all 7 frequency bars', () => {
    const companion = createDeskCompanionView();
    companion.setState('speaking');
    companion.setLevel(0.85);

    const waveform = companion.root.querySelector<FakeEl>('.desk-kevo-waveform');
    assert.ok(waveform);
    assert.strictEqual(waveform.children.length, 7);

    for (const child of waveform.children) {
      if (child instanceof FakeEl) {
        assert.ok(child.style['transform']?.includes('scaleY'));
      }
    }
  });

  it('handles simulated Wi-Fi disconnect and reconnection state recovery', () => {
    const companion = createDeskCompanionView();
    companion.setConnected(true, 'Studio-PC');
    assert.strictEqual(companion.root.querySelector<FakeEl>('.desk-connection-badge')?.classList.contains('connected'), true);

    // Wi-Fi disconnect event
    companion.setConnected(false);
    const badgeDisconnected = companion.root.querySelector<FakeEl>('.desk-connection-badge');
    assert.strictEqual(badgeDisconnected?.classList.contains('disconnected'), true);
    assert.ok(badgeDisconnected?.textContent?.includes('Offline'));

    // Wi-Fi reconnection event
    companion.setConnected(true, 'Studio-PC');
    const badgeReconnected = companion.root.querySelector<FakeEl>('.desk-connection-badge');
    assert.strictEqual(badgeReconnected?.classList.contains('connected'), true);
    assert.ok(badgeReconnected?.textContent?.includes('Studio-PC Connected'));
  });

  it('hold-to-talk button dispatches start and end callbacks with active styling', () => {
    let talkStarted = false;
    let talkEnded = false;

    const companion = createDeskCompanionView({
      onHoldToTalkStart: () => { talkStarted = true; },
      onHoldToTalkEnd: () => { talkEnded = true; },
    });

    const btn = companion.root.querySelector<FakeEl>('.desk-hold-talk-btn');
    assert.ok(btn);

    // Simulate mousedown
    const mousedownListeners = btn.listeners['mousedown'] ?? [];
    for (const fn of mousedownListeners) fn({ button: 0, preventDefault() {} });

    assert.strictEqual(talkStarted, true);
    assert.strictEqual(btn.classList.contains('active'), true);
    assert.ok(btn.textContent.includes('Listening'));

    // Simulate mouseup
    const mouseupListeners = btn.listeners['mouseup'] ?? [];
    for (const fn of mouseupListeners) fn({ button: 0, preventDefault() {} });

    assert.strictEqual(talkEnded, true);
    assert.strictEqual(btn.classList.contains('active'), false);
    assert.ok(btn.textContent.includes('Hold to talk'));
  });

  it('verifies zero hardcoded mock figures or simulated cloud data in desk companion', () => {
    const companion = createDeskCompanionView();
    const rendered = JSON.stringify(companion.root);
    assert.strictEqual(rendered.includes('$30,000'), false);
    assert.strictEqual(rendered.includes('18,740'), false);
    assert.strictEqual(rendered.includes('$475'), false);
    assert.strictEqual(rendered.includes('24,500'), false);
  });
});

describe('Kevo Phase 8: desk companion local speech recovers from a failed voice', () => {
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let spoken: any[];
  let fire: ((u: any) => void) | null;
  let savedWindow: unknown;
  let savedUtterance: unknown;

  beforeEach(() => {
    spoken = [];
    fire = null;
    savedWindow = g.window;
    savedUtterance = g.SpeechSynthesisUtterance;
    g.SpeechSynthesisUtterance = class {
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    };
    g.window = Object.assign(new EventTarget(), {
      speechSynthesis: {
        getVoices: () => (g as any).__deskVoices ?? [{ name: 'Local EN', voiceURI: 'local-en', lang: 'en-US', localService: true }],
        cancel: () => {},
        speak: (u: any) => { spoken.push(u); fire?.(u); },
      },
    });
  });
  afterEach(() => {
    g.window = savedWindow;
    g.SpeechSynthesisUtterance = savedUtterance;
    delete (g as any).__deskVoices;
  });

  it('no verified local voice: reply stays text-only, never fake Speaking', () => {
    (g as any).__deskVoices = [{ name: 'Remote EN', voiceURI: 'remote-en', lang: 'en-US', localService: false }];
    const companion = createDeskCompanionView();
    companion.speakLocal('It is currently 7:00 AM.');
    assert.strictEqual(companion.getState(), 'idle');
    assert.strictEqual(companion.getLevel(), 0);
    assert.equal(spoken.length, 0, 'remote/default voice must not speak private text');
  });

  it('an utterance error returns the companion to idle instead of sticking on Speaking…', async () => {
    fire = (u) => { u.onerror?.(); };
    const companion = createDeskCompanionView();
    companion.speakLocal('Hello there.');
    assert.strictEqual(companion.getState(), 'idle');
    assert.strictEqual(companion.getLevel(), 0);
    assert.equal(spoken.length, 1);
  });

  it('a voice that never reports back returns to idle on the safety timer', async () => {
    const companion = createDeskCompanionView();
    companion.speakLocal('Hi.');
    assert.strictEqual(companion.getState(), 'speaking');
    await sleep(1600);
    assert.strictEqual(companion.getState(), 'idle');
    assert.strictEqual(companion.getLevel(), 0);
  });

  it('a stale safety timer from an ended utterance cannot cut a new one short', async () => {
    // Only the first utterance ends: the second one stays speaking so the first timer can be caught firing.
    fire = (u) => { fire = null; u.onend?.(); };
    const companion = createDeskCompanionView();
    companion.speakLocal('Hi.');
    assert.strictEqual(companion.getState(), 'idle', 'the first utterance ended');
    companion.speakLocal('Hello there, this is a much longer second line.');
    assert.strictEqual(companion.getState(), 'speaking');
    await sleep(1600);
    assert.strictEqual(companion.getState(), 'speaking', 'the first utterance timer must not end the second one');
    await sleep(1800);
    assert.strictEqual(companion.getState(), 'idle', 'the second utterance timer still returns to idle');
  });
});
