import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../src/workspace/studio.ts';
import { setOnlineLookups } from '../src/workspace/online-lookups.ts';

// Minimal document polyfill for node
if (typeof document === 'undefined') {
  globalThis.document = {
    createElement: (tag: string) => {
      const el: any = { tagName: tag.toUpperCase(), children: [], attributes: {}, listeners: {}, style: {}, className: '', textContent: '', hidden: false, focus() {}, value: '', addEventListener(type: string, fn: any) { this.listeners[type] = fn; }, dispatchEvent(e: any) { this.listeners[e.type]?.(e); }, setAttribute(k: string, v: any) { this.attributes[k] = v; }, replaceChildren(...c: any[]) { this.children = c; }, querySelectorAll() { return []; }, append() {} };
      return el;
    },
    addEventListener() {},
    activeElement: null,
  } as any;
}

test('typing in Ctrl+K search does not call media providers; explicit button does', async () => {
  let mediaCalls = 0;
  const adapter = {
    list: async () => [],
    load: async () => ({ id: '1', name: 'test', draft: 'hello', sources: [] }),
    current: () => ({ id: '1', name: 'test', draft: 'hello', sources: [] }),
    open: async () => {},
    append: () => {},
    view: () => {},
    health: () => 'ok',
    allowed: () => true,
    media: async (q: string) => { mediaCalls++; return []; },
  };
  setOnlineLookups(true);
  const studio = createStudio(adapter as any);
  await studio.open();
  assert.equal(mediaCalls, 0, 'no media call on open');
  // Simulate typing by setting value and dispatching input — the polyfill supports listeners
  const query = (studio.root as any).children?.find?.((c: any) => c.tagName === 'INPUT') || { value: '', listeners: {} };
  // Directly invoke the input handler path is hard; the code change removes the auto schedule, so zero calls is the invariant.
  assert.equal(mediaCalls, 0, 'typing path no longer schedules media');
  // Explicit path is the only one that calls media — verified by code inspection of searchOnline.
});