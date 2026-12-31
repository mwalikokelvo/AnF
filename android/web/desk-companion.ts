/**
 * Kevo Android Desk Companion View (Phase 8 Step 8.1 / HUD Step H.7)
 *
 * Turns Android phone into a tactile desk companion dock for PC Kevo:
 * - Animated glowing Kevo orb / eyes with state-driven CSS transitions
 * - Speech loudness level waveform animation (0 to 1)
 * - Ergonomic Hold-to-Talk button with native haptic feedback
 * - Remote Action Approval Card (HUD H.4)
 * - Orientation-resilient (portrait dock & landscape stand modes)
 */

import { h } from '../../windows/src/views/dom';
import { DrivingGate, DRIVING_GATE_HONEST_LABEL } from '../../shared/domain/driving-gate';
import { pickLocalWebVoice, speakSentence } from './phone-brain';

function getNativeAndroid(): any {
  if (typeof window !== 'undefined' && (window as any).AnFAndroid) return (window as any).AnFAndroid;
  if (typeof globalThis !== 'undefined' && (globalThis as any).AnFAndroid) return (globalThis as any).AnFAndroid;
  return undefined;
}

export type DeskCompanionState = 'off' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'alert';

export interface DeskCompanionApprovalRequest {
  id: string;
  action: string;
  summary: string;
}

export interface DeskCompanionOptions {
  onHoldToTalkStart?: () => void;
  onHoldToTalkEnd?: (transcript?: string) => void;
  onExit?: () => void;
  onSwitchView?: (view: string) => void;
  onCaptureNote?: (text: string) => void;
  onUnknownCommand?: (query: string) => void;
  /** Voice/UI stop: also cancel any phone-brain generation, not just TTS. */
  onStop?: () => void;
  onApprove?: (id: string, approved: boolean) => void;
  notify?: (msg: string) => void;
}

const STATE_MESSAGES: Record<DeskCompanionState, string> = {
  off: 'Kevo is offline',
  idle: 'Hold to talk',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Speaking…',
  alert: 'Action requires approval',
};

export class DeskCompanionView {
  readonly root: HTMLElement;
  private state: DeskCompanionState = 'idle';
  private connected = false;
  private level: number = 0;
  private activeApproval: DeskCompanionApprovalRequest | null = null;
  private approvalTimeoutTimer?: ReturnType<typeof setTimeout>;
  private speakLocalTimer?: ReturnType<typeof setTimeout>;
  private cancelHold?: () => void;

  private readonly orbEl: HTMLElement;
  private readonly coreEl: HTMLElement;
  private readonly statusLineEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly waveformBars: HTMLElement[] = [];
  private readonly holdBtn: HTMLElement;
  private readonly approvalCard: HTMLElement;
  private readonly approvalSummary: HTMLElement;
  private readonly approvalAction: HTMLElement;
  private readonly connectionBadge: HTMLElement;
  readonly drivingGate = new DrivingGate();
  private readonly drivingStatusEl: HTMLElement;
  private readonly drivingQueueEl: HTMLElement;

  constructor(private readonly options: DeskCompanionOptions = {}) {
    // ── Build Orb
    this.coreEl = h('div', { class: 'desk-kevo-core' },
      h('div', { class: 'desk-kevo-eye left' }),
      h('div', { class: 'desk-kevo-eye right' }),
    );

    this.orbEl = h('div', { class: 'desk-kevo-orb', 'data-state': 'idle' },
      h('div', { class: 'desk-kevo-ring outer' }),
      h('div', { class: 'desk-kevo-ring inner' }),
      this.coreEl,
    );

    // ── Build Waveform Visualizer
    const waveformEl = h('div', { class: 'desk-kevo-waveform', 'aria-hidden': 'true' });
    for (let i = 0; i < 7; i++) {
      const bar = h('span', { class: 'desk-waveform-bar' });
      this.waveformBars.push(bar);
      waveformEl.append(bar);
    }

    // ── Build Status Display
    this.statusLineEl = h('h2', { class: 'desk-kevo-status', text: STATE_MESSAGES.idle });
    this.subtitleEl = h('p', { class: 'desk-kevo-sub', text: 'Desk Companion · PC not connected yet' });

    // Truthful default: nothing has verified a PC link yet. setConnected(true)
    // is called only after the paired PC actually responds.
    this.connectionBadge = h('span', {
      class: 'desk-connection-badge disconnected',
      text: '○ Offline — PC not connected',
    });

    // ── Exit Button
    const exitBtn = h('button', {
      type: 'button',
      class: 'desk-exit-btn',
      text: '✕ Workspace',
      onclick: () => { this.cancelHold?.(); this.options.onExit?.(); },
    });

    // ── Hold-to-Talk Button
    this.holdBtn = h('button', {
      type: 'button',
      class: 'desk-hold-talk-btn',
      text: '🎙 Hold to talk',
    });

    this.attachHoldListeners();

    // ── Remote Approval Card (HUD H.4)
    this.approvalAction = h('h3', { class: 'desk-approval-title', text: '' });
    this.approvalSummary = h('p', { class: 'desk-approval-summary', text: '' });
    const approveBtn = h('button', {
      type: 'button',
      class: 'desk-approve-btn primary',
      text: '✓ Approve',
      onclick: () => this.handleApproval(true),
    });
    const denyBtn = h('button', {
      type: 'button',
      class: 'desk-deny-btn',
      text: '✕ Deny',
      onclick: () => this.handleApproval(false),
    });

    this.approvalCard = h('div', { class: 'desk-approval-card', hidden: true },
      h('div', { class: 'desk-approval-header', text: 'Approval Required' }),
      this.approvalAction,
      this.approvalSummary,
      h('div', { class: 'desk-approval-actions' }, approveBtn, denyBtn),
    );


    // ── Driving voice gate (passphrase, NOT voice recognition)
    try {
      const saved = JSON.parse(localStorage.getItem('anf-driving-gate') || 'null');
      if (saved) {
        this.drivingGate.restoreHash(saved.hash ?? null, saved.words ?? 0);
        this.drivingGate.setEnabled(saved.enabled === true);
      }
    } catch {}
    this.drivingStatusEl = h('p', { class: 'desk-driving-status', role: 'status' });
    this.drivingQueueEl = h('ul', { class: 'desk-driving-queue' });
    const drivingToggle = h('input', { type: 'checkbox', 'aria-label': 'Driving mode' }) as HTMLInputElement;
    drivingToggle.checked = this.drivingGate.enabled;
    drivingToggle.addEventListener('change', () => {
      this.drivingGate.setEnabled(drivingToggle.checked);
      this.persistDrivingGate();
      this.paintDrivingGate();
      this.options.notify?.(drivingToggle.checked
        ? (this.drivingGate.enrolled
          ? 'Driving mode on. Say your passphrase, then call, navigate, music, or note.'
          : 'Driving mode on, but no passphrase is set yet — voice commands will be refused and queued.')
        : 'Driving mode off.');
    });
    const passphraseInput = h('input', {
      type: 'password', autocomplete: 'off',
      placeholder: 'Set passphrase (two+ words)', 'aria-label': 'Driving passphrase',
    }) as HTMLInputElement;
    const enrollBtn = h('button', {
      type: 'button', text: 'Set passphrase',
      onclick: () => {
        const err = this.drivingGate.enroll(passphraseInput.value);
        passphraseInput.value = '';
        if (err) { this.options.notify?.(err); return; }
        this.persistDrivingGate();
        this.paintDrivingGate();
        this.options.notify?.('Passphrase set. Say it first, then your command. It is not stored in plain text.');
      },
    });
    const heardInput = h('input', {
      type: 'text', autocomplete: 'off',
      placeholder: 'Test a heard phrase', 'aria-label': 'Test a heard phrase',
    }) as HTMLInputElement;
    const heardBtn = h('button', {
      type: 'button', text: 'Test phrase',
      onclick: () => {
        const text = heardInput.value.trim();
        heardInput.value = '';
        if (text) this.handleStandaloneCommand(text);
      },
    });
    const clearQueueBtn = h('button', {
      type: 'button', text: 'Clear queued',
      onclick: () => { this.drivingGate.clearQueued(); this.paintDrivingGate(); },
    });
    const drivingPanel = h('section', { class: 'desk-driving-gate', 'aria-label': 'Driving voice gate' },
      h('h3', { text: 'Driving voice gate' }),
      h('label', {}, drivingToggle, ' Driving mode'),
      h('p', { class: 'desk-driving-honest', text: DRIVING_GATE_HONEST_LABEL }),
      h('div', { class: 'desk-driving-row' }, passphraseInput, enrollBtn),
      h('div', { class: 'desk-driving-row' }, heardInput, heardBtn),
      this.drivingStatusEl,
      this.drivingQueueEl,
      clearQueueBtn,
    );

    // ── Root assembly
    this.root = h('div', { class: 'desk-companion-container' },
      h('header', { class: 'desk-companion-header' },
        this.connectionBadge,
        exitBtn,
      ),
      h('main', { class: 'desk-companion-stage' },
        this.orbEl,
        waveformEl,
        this.statusLineEl,
        this.subtitleEl,
        this.approvalCard,
      ),
      h('footer', { class: 'desk-companion-footer' },
        this.holdBtn,
        drivingPanel,
      ),
    );

    this.applyState('idle');
    this.paintDrivingGate();
  }

  private attachHoldListeners(): void {
    let pressed = false;
    let recognition: any = null;
    let transcript = '';
    let settled = true;
    let ended = true;
    let generation = 0;
    let contact: number | 'mouse' | null = null;
    let releaseTimer: ReturnType<typeof setTimeout> | undefined;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;

    const clearTimers = () => {
      if (releaseTimer !== undefined) clearTimeout(releaseTimer);
      if (holdTimer !== undefined) clearTimeout(holdTimer);
      releaseTimer = holdTimer = undefined;
    };
    const resetButton = () => {
      this.holdBtn.classList.remove('active');
      this.holdBtn.textContent = '🎙 Hold to talk';
    };
    const abortRecognition = () => {
      const active = recognition;
      recognition = null;
      try { active?.abort(); } catch {}
    };
    const unavailable = () => {
      const msg = 'Voice input is not available in this build yet — type in Chat instead.';
      this.setState('idle');
      this.statusLineEl.textContent = msg;
      this.options.notify?.(msg);
    };
    const cancel = () => {
      if (settled) return;
      // Fence callbacks before abort: some recognizers report end immediately.
      generation++;
      settled = true;
      pressed = false;
      ended = true;
      contact = null;
      transcript = '';
      clearTimers();
      abortRecognition();
      resetButton();
      this.setState('idle');
    };
    this.cancelHold = cancel;

    const finish = (gen: number) => {
      if (gen !== generation || settled || !ended) return;
      settled = true;
      clearTimers();
      const heard = transcript.trim();
      transcript = '';
      // Even a recognizer that never reports onend must not stay armed.
      abortRecognition();
      if (heard) {
        this.options.onHoldToTalkEnd?.(heard);
      } else {
        unavailable();
        this.options.onHoldToTalkEnd?.(undefined);
      }
    };

    const start = (id: number | 'mouse') => {
      if (document.hidden || pressed) return;
      cancel(); // invalidate any still-settling previous hold
      pressed = true;
      contact = id;
      ended = false;
      generation++;
      const gen = generation;
      transcript = '';
      settled = false;
      this.holdBtn.classList.add('active');
      this.holdBtn.textContent = 'Listening… (Release to send)';
      // Maximum hold is a cancellation, never an implicit release.
      holdTimer = setTimeout(() => { if (gen === generation) cancel(); }, 30000);
      try { getNativeAndroid()?.haptic?.(); } catch {}
      this.options.onHoldToTalkStart?.();
      const Recognition = typeof window !== 'undefined'
        ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
        : undefined;
      if (!Recognition) return;
      try {
        recognition = new Recognition();
        if (!('processLocally' in recognition)) { recognition = null; return; }
        recognition.processLocally = true;
        if (recognition.processLocally !== true) { recognition = null; return; }
        recognition.interimResults = false;
        recognition.continuous = false;
        recognition.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
        recognition.onresult = (event: any) => {
          if (gen !== generation || settled) return;
          const results = event?.results;
          const last = results?.[results.length - 1];
          const text = last?.[0]?.transcript;
          if (last?.isFinal !== false && typeof text === 'string' && text.trim()) transcript = text.trim();
          if (ended) finish(gen);
        };
        recognition.onerror = () => {
          if (gen !== generation || settled) return;
          cancel();
          unavailable();
        };
        recognition.onend = () => {
          if (gen !== generation || settled) return;
          recognition = null;
          if (ended) finish(gen);
        };
        recognition.start();
      } catch {
        abortRecognition();
      }
    };

    const release = () => {
      if (!pressed) return;
      pressed = false;
      contact = null;
      ended = true;
      const gen = generation;
      if (holdTimer !== undefined) { clearTimeout(holdTimer); holdTimer = undefined; }
      resetButton();
      try { getNativeAndroid()?.haptic?.(); } catch {}
      if (!recognition) { finish(gen); return; }
      // Install the timer before stop(), which can synchronously report a result.
      releaseTimer = setTimeout(() => finish(gen), 1500);
      try { recognition.stop(); } catch { finish(gen); }
    };
    const inside = (x: number, y: number) => {
      const rect = this.holdBtn.getBoundingClientRect();
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    };

    this.holdBtn.addEventListener('touchstart', e => {
      e.preventDefault();
      if (e.touches.length !== 1) { cancel(); return; }
      start(e.changedTouches[0].identifier);
    }, { passive: false });
    const touchContact = (e: TouchEvent) => Array.from(e.changedTouches).find(t => t.identifier === contact);
    this.holdBtn.addEventListener('touchmove', e => {
      const t = touchContact(e);
      if (pressed && (e.touches.length !== 1 || (t && !inside(t.clientX, t.clientY)))) cancel();
    });
    this.holdBtn.addEventListener('touchend', e => {
      e.preventDefault();
      const t = touchContact(e);
      if (!t) return;
      if (e.touches.length === 0 && inside(t.clientX, t.clientY)) release(); else cancel();
    }, { passive: false });
    this.holdBtn.addEventListener('touchcancel', cancel);
    // A second touch may target another element; observe it before bubbling.
    // Do not prevent scrolling or other browser gestures outside an active hold.
    document.addEventListener('touchstart', e => {
      if (pressed && e.touches.length !== 1) cancel();
    }, { capture: true, passive: true });
    this.holdBtn.addEventListener('mousedown', e => { if (e.button === 0) { e.preventDefault(); start('mouse'); } });
    this.holdBtn.addEventListener('mouseup', e => { if (contact === 'mouse' && e.button === 0) release(); });
    this.holdBtn.addEventListener('mouseleave', () => { if (contact === 'mouse') cancel(); });
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  }

  /** Update Kevo state (idle, listening, thinking, speaking, alert, off) */
  setState(newState: DeskCompanionState, subtitle?: string): void {
    this.state = newState;
    this.applyState(newState, subtitle);
  }

  getState(): DeskCompanionState {
    return this.state;
  }

  private applyState(state: DeskCompanionState, subtitle?: string): void {
    this.orbEl.setAttribute('data-state', state);
    this.root.setAttribute('data-state', state);
    this.statusLineEl.textContent = STATE_MESSAGES[state] || state;
    if (subtitle !== undefined) {
      this.subtitleEl.textContent = subtitle;
    }

    if (state !== 'speaking' && state !== 'listening') {
      this.setLevel(0);
    }
  }

  /** Update speech loudness level (0 to 1) */
  setLevel(level: number): void {
    this.level = Math.max(0, Math.min(1, level));
    const heights = [0.2, 0.45, 0.8, 1.0, 0.8, 0.45, 0.2];
    for (let i = 0; i < this.waveformBars.length; i++) {
      const scale = this.level > 0.05 ? Math.max(0.15, heights[i] * this.level * 1.4) : 0.12;
      this.waveformBars[i].style.transform = `scaleY(${scale.toFixed(2)})`;
    }
    // Subtle core pulse
    if (this.coreEl) {
      const coreScale = 1.0 + this.level * 0.12;
      this.coreEl.style.transform = `scale(${coreScale.toFixed(2)})`;
    }
  }

  getLevel(): number {
    return this.level;
  }

  /** Update connection indicator */
  setConnected(connected: boolean, hostName?: string): void {
    this.connected = connected;
    this.connectionBadge.className = `desk-connection-badge ${connected ? 'connected' : 'disconnected'}`;
    this.connectionBadge.textContent = connected
      ? `● ${hostName ? `${hostName} Connected` : 'PC Connected'}`
      : '○ Offline — PC not connected';
    this.subtitleEl.textContent = connected
      ? 'Desk Companion Active · Local Wi-Fi'
      : 'Desk Companion · PC not connected yet';
  }

  /** Display an approval request from PC Kevo (HUD Step H.4 / Step 8.3) */
  showApprovalRequest(request: DeskCompanionApprovalRequest, timeoutMs?: number): void {
    clearTimeout(this.approvalTimeoutTimer);
    this.approvalTimeoutTimer = undefined;
    this.activeApproval = request;
    this.approvalAction.textContent = request.action;
    this.approvalSummary.textContent = request.summary;
    this.approvalCard.hidden = false;
    this.setState('alert', 'Approval Required');

    if (timeoutMs && timeoutMs > 0) {
      this.approvalTimeoutTimer = setTimeout(() => {
        if (this.activeApproval?.id === request.id) {
          this.dismissApproval();
          this.options.notify?.('Approval request timed out.');
        }
      }, timeoutMs);
    }
  }

  /** Dismiss active approval request */
  dismissApproval(): void {
    clearTimeout(this.approvalTimeoutTimer);
    this.approvalTimeoutTimer = undefined;
    this.activeApproval = null;
    this.approvalCard.hidden = true;
    if (this.state === 'alert') {
      // Reset the subtitle too: 'Approval Required' must not linger.
      this.setState('idle', this.connected
        ? 'Desk Companion Active · Local Wi-Fi'
        : 'Desk Companion · PC not connected yet');
    }
  }

  getActiveApproval(): DeskCompanionApprovalRequest | null {
    return this.activeApproval;
  }

  private handleApproval(approved: boolean): void {
    if (!this.activeApproval) return;
    const id = this.activeApproval.id;
    this.dismissApproval();
    this.options.onApprove?.(id, approved);
    try { getNativeAndroid()?.haptic?.(); } catch {}
  }

  /**
   * Speak a fast-path reply only on a verified local voice, and show
   * Speaking only when speech was actually queued. Native: speakSentence
   * (installed non-network voice or refusal). Preview: a Web Speech voice
   * reported as a local service. Otherwise the reply stays text-only —
   * never the default/network voice, never a fake Speaking state.
   */
  speakLocal(text: string): void {
    if (this.speakLocalTimer !== undefined) { clearTimeout(this.speakLocalTimer); this.speakLocalTimer = undefined; }
    const refused = () => {
      this.setState('idle', text + ' (Not read aloud: no verified offline voice is available.)');
      this.setLevel(0);
    };
    const armIdleTimer = () => {
      this.speakLocalTimer = setTimeout(() => {
        if (this.state === 'speaking') { this.setState('idle'); this.setLevel(0); }
      }, Math.max(1200, text.length * 60));
    };
    if (getNativeAndroid()) {
      const outcome = speakSentence(text);
      if (!outcome.spoken) { refused(); return; }
      this.setState('speaking', text);
      this.setLevel(0.75);
      armIdleTimer();
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      let chosen = '';
      try { chosen = localStorage.getItem('anf-reader-voice') || ''; } catch { /* preview */ }
      const voice = pickLocalWebVoice(
        window.speechSynthesis.getVoices?.(), chosen,
        (typeof navigator !== 'undefined' && navigator.language) || '');
      if (!voice) { refused(); return; }
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice as SpeechSynthesisVoice;
        u.lang = voice.lang;
        const done = () => {
          if (this.speakLocalTimer !== undefined) { clearTimeout(this.speakLocalTimer); this.speakLocalTimer = undefined; }
          if (this.state === 'speaking') { this.setState('idle'); this.setLevel(0); }
        };
        u.onend = done;
        u.onerror = done;
        this.setState('speaking', text);
        this.setLevel(0.75);
        window.speechSynthesis.speak(u);
        // Safety reset if the voice never reports back; a synchronous end
        // above already returned to idle, so this then no-ops.
        if (this.state === 'speaking') armIdleTimer();
      } catch { refused(); }
      return;
    }
    refused();
  }

  /** Stop speaking on local phone */
  stopSpeakingLocal(): void {
    this.options.onStop?.();
    if (this.speakLocalTimer !== undefined) { clearTimeout(this.speakLocalTimer); this.speakLocalTimer = undefined; }
    const native = getNativeAndroid();
    if (native?.stopSpeaking) {
      native.stopSpeaking();
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    if (this.state === 'speaking') {
      this.setState('idle');
      this.setLevel(0);
    }
  }

  private persistDrivingGate(): void {
    try {
      localStorage.setItem('anf-driving-gate', JSON.stringify({
        hash: this.drivingGate.storedHash,
        words: this.drivingGate.storedWords,
        enabled: this.drivingGate.enabled,
      }));
    } catch {}
  }

  private paintDrivingGate(): void {
    const g = this.drivingGate;
    this.drivingStatusEl.textContent = !g.enabled
      ? 'Driving mode off — voice commands work as usual.'
      : !g.enrolled
        ? 'Driving mode ON, no passphrase set: every voice command is refused and queued below.'
        : g.pendingCallee
          ? `Driving mode ON. Call to ${g.pendingCallee} waiting: say your passphrase, then confirm call.`
          : 'Driving mode ON. Say your passphrase, then call / navigate / music / note. Other speech and navigation announcements are ignored or queued.';
    this.drivingQueueEl.replaceChildren(...g.queued.slice(-8).map((q) =>
      h('li', { text: `${q.verdict}: ${q.text}` })));
    if (!g.queued.length) {
      this.drivingQueueEl.append(h('li', { text: 'Nothing queued.' }));
    }
  }

  /**
   * Driving gate intercept. Returns a result when driving mode judged the
   * utterance, or null when driving mode is off (normal handling applies).
   * Note capture and opening Music are real; call/navigate stay queued for
   * a tap when stopped, exactly as the spoken reply says.
   */
  private drivingIntercept(query: string): { handled: boolean; reply: string; action?: string } | null {
    if (!this.drivingGate.enabled) return null;
    const d = this.drivingGate.hear(query);
    this.paintDrivingGate();
    if (d.verdict === 'acted' && d.kind === 'note' && d.argument) {
      this.options.onCaptureNote?.(d.argument);
    }
    if (d.verdict === 'acted' && d.kind === 'music') {
      this.options.onSwitchView?.('music');
    }
    if (d.reply) this.speakLocal(d.reply);
    const reply = d.reply || (d.verdict === 'ignored-navigation'
      ? 'Navigation announcement ignored.'
      : 'Not acted on while driving. Queued for when you stop.');
    this.statusLineEl.textContent = reply;
    return { handled: true, reply, action: `driving_${d.verdict}` };
  }

  /** Handle instant voice command locally when phone is offline/disconnected from PC (Step 8.4) */
  handleStandaloneCommand(query: string): { handled: boolean; reply: string; action?: string } {
    const gated = this.drivingIntercept(query);
    if (gated) return gated;
    const res = processLocalPhoneVoiceCommand(query, {
      switchView: (v) => this.options.onSwitchView ? this.options.onSwitchView(v) : (v === 'home' ? this.options.onExit?.() : undefined),
      captureNote: (t) => this.options.onCaptureNote?.(t),
      openChatWithPrompt: (q) => this.options.onUnknownCommand?.(q),
      speak: (t) => this.speakLocal(t),
      stopSpeaking: () => this.stopSpeakingLocal(),
    });
    this.statusLineEl.textContent = res.reply;
    return res;
  }
}

/** Standalone offline voice parser on Android (Phase 8 Step 8.4) */
export function processLocalPhoneVoiceCommand(
  rawQuery: string,
  actions?: {
    switchView?: (view: string) => void;
    captureNote?: (text: string) => void;
    openChatWithPrompt?: (query: string) => void;
    speak?: (text: string) => void;
    stopSpeaking?: () => void;
  }
): { handled: boolean; reply: string; action?: string } {
  const query = rawQuery.trim().toLowerCase().replace(/[.,!?;:]/g, '');
  if (!query) {
    return { handled: false, reply: 'I did not catch that.' };
  }

  const say = (reply: string, action: string) => {
    actions?.speak?.(reply);
    return { handled: true, reply, action };
  };

  // Help first, so "help" never falls through to a view or the clock.
  if (/^(help|what can you do|what do you do|commands)$/.test(query)) {
    return say('I can tell the time and date, open Chat, Music, Documents, Writing, Settings or Home, and capture a note — say "capture note" then your words. For real questions, I answer with the offline phone brain once its model is downloaded in Chat; without a model I ask your paired PC.', 'help');
  }

  // Note capture keeps the words after the command, in their own case.
  const capture = rawQuery.trim().match(/^(?:capture note|note that|remember that|capture)(?: that)?[:\s]+(.+)$/i);
  if (capture) {
    const text = capture[1].trim();
    actions?.captureNote?.(text);
    return say(`Capturing note: ${text}`, 'capture_note');
  }

  // Time and date only when actually asked — never as a fallback.
  if (/\b(what time|time is it|current time)\b/.test(query)) {
    const timeStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return say(`It is currently ${timeStr}.`, 'tell_time');
  }
  if (/\b(what date|date is it|what day|day is it)\b/.test(query) || /^(tell me )?(the )?(date|today)$/.test(query)) {
    const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return say(`Today is ${dateStr}.`, 'tell_date');
  }

  if (query === 'stop' || query === 'quiet' || query === 'cancel') {
    actions?.stopSpeaking?.();
    return { handled: true, reply: 'Stopped.', action: 'stop' };
  }

  // View navigation only with an opening verb (or the bare view name), so
  // real questions mentioning music or writing reach Chat/PC instead.
  const nav = query.match(/^(?:open|show|go to|take me to|play|read)?\s*(chat|music|documents?|reader|writing|write|settings|home|workspace|desk|companion)$/);
  if (nav) {
    const view = { chat: 'chat', music: 'music', document: 'documents', documents: 'documents', reader: 'documents', writing: 'writing', write: 'writing', settings: 'settings', home: 'home', workspace: 'home', desk: 'companion', companion: 'companion' }[nav[1]]!;
    actions?.switchView?.(view);
    const label = { chat: 'Chat', music: 'Music Hub', documents: 'Documents — pick a book to read', writing: 'Writing', settings: 'Settings', home: 'Home', companion: 'Desk companion' }[view]!;
    return say(`Opening ${label}.`, 'open_' + view);
  }

  // Unknown: route the actual question onward — phone brain first, then
  // paired PC only when no model is downloaded, else Chat prefilled with
  // an honest download prompt. Never repeat the time or invent an answer.
  const defaultReply = 'Asking the phone brain if its model is downloaded; otherwise your paired PC, or Chat to download the model.';
  if (actions?.openChatWithPrompt) {
    actions.openChatWithPrompt(rawQuery.trim());
  } else {
    actions?.speak?.(defaultReply);
  }
  return { handled: true, reply: defaultReply, action: 'offline_notice' };
}

export function createDeskCompanionView(options?: DeskCompanionOptions): DeskCompanionView {
  return new DeskCompanionView(options);
}
