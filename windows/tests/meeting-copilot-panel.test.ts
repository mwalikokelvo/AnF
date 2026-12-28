import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeetingCopilotPanel } from '../src/workspace/meeting-copilot-panel';

// Mount the real panel and DOM helper on an inert tree: no browser, microphone,
// log backend, or real notes. Only the panel's typed-input lifecycle is used.
class El {
  children: El[] = [];
  attrs = new Map<string, string>();
  events = new Map<string, (() => void)[]>();
  dataset: Record<string, string> = {};
  className = ''; value = ''; checked = false; disabled = false; hidden = false; open = false;
  private text = '';
  constructor(readonly tag: string) {}
  set textContent(s: string) { this.text = s; this.children = []; }
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); if (k === 'hidden') this.hidden = true; }
  addEventListener(k: string, fn: () => void) { this.events.set(k, [...(this.events.get(k) ?? []), fn]); }
  fire(k: string) { for (const fn of this.events.get(k) ?? []) fn(); }
  click() { if (!this.disabled) this.fire('click'); }
  append(...xs: El[]) { this.children.push(...xs); }
  replaceChildren(...xs: El[]) { this.text = ''; this.children = xs; }
  all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
}
const mount = (save: (md: string) => Promise<void> = async () => {}) => {
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: (tag: string) => new El(tag),
    createTextNode: (text: string) => { const el = new El('#text'); el.textContent = text; return el; },
  }});
  const notices: string[] = [];
  const root = createMeetingCopilotPanel(save, t => notices.push(t)) as unknown as El;
  const find = (pred: (e: El) => boolean) => { const el = root.all().find(pred); assert.ok(el); return el; };
  const input = (label: string) => find(e => e.attrs.get('aria-label') === label);
  const button = (prefix: string) => find(e => e.tag === 'button' && e.textContent.startsWith(prefix));
  const consent = input('I consent to local transcription');
  const informed = input('Everyone in the meeting has been told');
  const goal = input('My goal for this meeting');
  const speaker = input('Speaker name');
  const line = input('Transcript line');
  const summary = find(e => e.tag === 'summary');
  const banner = find(e => e.className === 'copilot-banner');
  const transcript = find(e => e.tag === 'pre');
  const status = find(e => e.attrs.get('role') === 'status' && e.className === 'hint');
  const start = () => { consent.checked = informed.checked = true; button('Start').click(); };
  const add = (text: string) => { speaker.value = 'Team'; line.value = text; button('Add line').click(); };
  return {root, notices, button, consent, informed, goal, speaker, line, summary, banner, transcript, status, start, add};
};
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test('collapsed summary is current typed/pasted state and consent revocation pauses input until reconfirmed', () => {
  const p = mount();
  assert.equal(p.root.open, false);
  p.button('Start').click(); assert.match(p.summary.textContent, /Off/);
  p.start(); assert.match(p.summary.textContent, /Ready.*typed\/pasted/i);
  p.add('Agenda today'); assert.match(p.summary.textContent, /1 line/);
  assert.match(p.transcript.textContent, /Agenda today/);
  p.informed.checked = false; p.informed.fire('change');
  assert.match(p.summary.textContent, /Paused/);
  p.add('Next topic'); assert.doesNotMatch(p.transcript.textContent, /Next topic/);
  p.button('Resume').click(); assert.match(p.summary.textContent, /Paused/);
  p.informed.checked = true; p.informed.fire('change');
  p.button('Resume').click(); assert.match(p.summary.textContent, /Ready/);
  p.add('Next topic'); assert.match(p.transcript.textContent, /Next topic/);
  p.consent.checked = false; p.consent.fire('change'); assert.match(p.summary.textContent, /Paused/);
  p.button('Resume').click(); assert.match(p.summary.textContent, /Paused/);
  p.consent.checked = true; p.button('Resume').click();
  p.consent.checked = false; // retained handler must still check current input even without change event.
  p.add('Another topic'); assert.doesNotMatch(p.transcript.textContent, /Another topic/);
  p.button('End').click(); assert.match(p.summary.textContent, /Ended/);
});

test('explicit clear resets unsent fields, transcript and both confirmations', () => {
  const p = mount(); p.start(); p.add('Agenda today');
  p.goal.value = 'Discuss plans'; p.speaker.value = 'Colleague'; p.line.value = 'Unsent topic';
  p.button('Delete session').click();
  assert.equal(p.goal.value, ''); assert.equal(p.speaker.value, ''); assert.equal(p.line.value, '');
  assert.equal(p.consent.checked, false); assert.equal(p.informed.checked, false);
  assert.equal(p.transcript.textContent, ''); assert.match(p.summary.textContent, /Off/);
  assert.match(p.status.textContent, /does not cancel/i);
});

test('submitted save is single-flight; prior settlement never labels a later session', async () => {
  const requests: {resolve: () => void; reject: (e: Error) => void}[] = [];
  const p = mount(() => new Promise<void>((resolve,reject) => { requests.push({resolve,reject}); }));
  p.start(); p.add('Agenda today'); p.button('End').click();
  p.button('Save notes').click(); p.button('Save notes').click();
  assert.equal(requests.length, 1); assert.match(p.status.textContent, /cannot be canceled/i);
  p.button('Delete session').click(); p.start(); p.add('New topic');
  p.button('Save notes').fire('click'); assert.equal(requests.length, 1);
  const before = p.status.textContent;
  requests[0].resolve(); await tick();
  assert.equal(p.status.textContent, before); assert.deepEqual(p.notices, []);
  p.button('Save notes').click(); assert.equal(requests.length, 2);
  p.button('Delete session').click(); p.start();
  const after = p.status.textContent;
  requests[1].reject(new Error('Synthetic failure')); await tick();
  assert.equal(p.status.textContent, after); assert.deepEqual(p.notices, []);
  p.add('Final topic'); p.button('Save notes').click(); requests[2].resolve(); await tick();
  assert.match(p.status.textContent, /saved/i); assert.equal(p.notices.length, 1);
});
