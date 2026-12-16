import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../src/workspace/studio';

// Minimal DOM mock for node test
const created: any[] = [];
(global as any).document = {
  createElement: (tag: string) => {
    const el: any = {
      tagName: tag.toUpperCase(),
      children: [],
      textContent: '',
      value: '',
      hidden: false,
      className: '',
      onclick: null,
      setAttribute: function(k: string, v: string) { this[k] = v; },
      getAttribute: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: function(ev: string, fn: any) { if (ev === 'click') this.onclick = fn; },
      replaceChildren: function(...kids: any[]) { this.children = kids; },
      append: function(c: any) { this.children.push(c); },
    };
    created.push(el);
    return el;
  },
  activeElement: null,
  addEventListener: () => {},
};
(global as any).window = { document: (global as any).document, speechSynthesis: null };

test('createStudio includes Search online media button', () => {
  const adapter = {
    list: async () => [],
    load: async (id: string) => ({ id, name: 'Test', draft: '', sources: [] }),
    current: () => ({ id: '1', name: 'Current', draft: '', sources: [] }),
    open: async () => {},
    append: () => {},
    view: () => {},
    health: () => 'ok',
    allowed: () => true,
    media: async () => [],
  };
  createStudio(adapter as any);
  const texts = created.filter(el => el.textContent).map(el => el.textContent);
  assert.ok(texts.includes('Search online media'), 'Search online media button is present in the dialog');
});
