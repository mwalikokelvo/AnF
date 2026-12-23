import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWritingIntegrityPanel } from '../src/workspace/writing-integrity-panel.js';

// Tiny in-memory DOM for the exact panel/h event handlers. No app adapter,
// local storage, browser network, or real writing is involved.
class Element {
  textContent = '';
  value = '';
  disabled = false;
  hidden = false;
  className = '';
  attrs: Record<string, string> = {};
  children: Element[] = [];
  events: Record<string, () => void> = {};
  constructor(readonly tag: string) {}
  setAttribute(key: string, value: string) {
    this.attrs[key] = value;
    if (key === 'disabled') this.disabled = true;
    if (key === 'hidden') this.hidden = true;
  }
  addEventListener(key: string, fn: () => void) { this.events[key] = fn; }
  append(child: Element) { this.children.push(child); }
  find(fn: (e: Element) => boolean): Element | undefined {
    if (fn(this)) return this;
    for (const child of this.children) { const match = child.find(fn); if (match) return match; }
  }
}
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
test('editing or clearing any input invalidates receipt and the fake save sink', async () => {
  const prior = globalThis.document;
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: {
    createElement: (tag: string) => new Element(tag),
    createTextNode: (text: string) => Object.assign(new Element('#text'), { textContent: text }),
  } });
  try {
    const writes: string[] = [], notices: string[] = [];
    let release: (() => void) | undefined;
    const node = createWritingIntegrityPanel(md => {
      writes.push(md);
      return new Promise<void>(resolve => { release = resolve; });
    }, message => notices.push(message)) as unknown as Element;
    const field = (label: string) => node.find(e => e.attrs['aria-label'] === label)!;
    const draft = field('Your draft to check'), notes = field('Your own notes, for repeated-phrase comparison'), refs = field('References, one per line');
    const check = node.find(e => e.tag === 'button' && e.textContent.startsWith('Check my draft'))!;
    const save = node.find(e => e.tag === 'button' && e.textContent.startsWith('Save receipt'))!;
    const out = node.find(e => e.className.includes('integrity-output'))!;
    const edit = (e: Element, value: string) => { e.value = value; e.events.input(); };
    for (const input of [draft, notes, refs]) {
      edit(draft, 'Research shows 42% of synthetic cases include DRAFT MARKER.');
      edit(notes, 'synthetic notes');
      edit(refs, 'doi:10.12/REFERENCE-MARKER');
      check.events.click();
      assert.match(out.textContent, /DRAFT MARKER/);
      assert.equal(save.disabled, false);
      edit(input, '');
      assert.equal(out.textContent, '');
      assert.equal(out.hidden, true);
      assert.equal(save.disabled, true);
      save.events.click(); // direct stale handler, even though disabled
      assert.equal(writes.length, 0);
    }
    edit(draft, 'Research shows 42% of synthetic cases include DRAFT MARKER.');
    check.events.click();
    draft.value = ''; // programmatic clear with no input event
    save.events.click();
    check.events.click();
    assert.equal(out.textContent, '');
    assert.equal(writes.length, 0);
    edit(draft, 'Research shows 12% of synthetic cases include CURRENT MARKER.');
    check.events.click();
    save.events.click();
    edit(notes, 'edit before adapter starts');
    await flush();
    assert.equal(writes.length, 0);
    check.events.click();
    save.events.click();
    await flush();
    assert.equal(writes.length, 1);
    assert.match(writes[0], /CURRENT MARKER/);
    assert.doesNotMatch(writes[0], /DRAFT MARKER|REFERENCE-MARKER/);
    edit(draft, '');
    release!();
    await flush();
    assert.equal(notices.length, 0);
    assert.equal(out.hidden, true);
    assert.equal(save.disabled, true);
    edit(draft, 'Research shows 8% of synthetic cases include NEW MARKER.');
    check.events.click();
    save.events.click();
    await flush();
    release!();
    await flush();
    assert.equal(notices.length, 1);
    assert.match(writes[1], /NEW MARKER/);
  } finally {
    Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: prior });
  }
});
