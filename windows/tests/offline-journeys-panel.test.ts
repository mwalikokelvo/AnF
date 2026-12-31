import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineJourneysPanel} from '../src/workspace/offline-journeys-panel.js';
import {emptyJourneys} from '../../shared/domain/offline-journeys.js';

class El {
  tag: string;
  children: El[] = [];
  attrs: Record<string, string> = {};
  listeners: Record<string, Array<() => unknown>> = {};
  textContent = '';
  className = '';
  value = '';
  checked = false;
  files: unknown[] = [];
  constructor(tag: string) { this.tag = tag; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; if (k === 'value') this.value = v; }
  append(...xs: El[]) { this.children.push(...xs); }
  replaceChildren(...xs: El[]) { this.children = xs; }
  addEventListener(k: string, fn: () => unknown) { (this.listeners[k] ??= []).push(fn); }
  fire(k: string) { return Promise.all((this.listeners[k] ?? []).map((fn) => fn())); }
  click() { void this.fire('click'); }
}
const descendants = (e: El): El[] => [e, ...e.children.flatMap(descendants)];

test('offline panel: unavailable read and failed writes never clear input or overwrite the prior snapshot', async () => {
  const d = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const s = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {
    createElement: (tag: string) => new El(tag),
    createTextNode: (str: string) => Object.assign(new El('#text'), {textContent: str}),
  }});
  let raw: string | null = null, failGet = false, failPut = false, writes = 0;
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: () => { if (failGet) throw Error('denied'); return raw; },
    setItem: (_k: string, v: string) => { if (failPut) throw Error('quota'); raw = v; writes++; },
  }});
  const mount = () => {
    const root = createOfflineJourneysPanel() as unknown as El;
    const find = (p: (e: El) => boolean) => { const e = descendants(root).find(p); assert.ok(e); return e; };
    return {find, aria: (a: string) => find((e) => e.attrs['aria-label'] === a),
      button: (t: string) => find((e) => e.tag === 'button' && e.textContent === t),
      status: (c: string) => find((e) => e.className === 'hint ' + c)};
  };
  try {
    for (const initial of ['{bad', JSON.stringify({...emptyJourneys(), places: [{}]})]) {
      raw = initial; const p = mount();
      p.aria('Offline article title').value = 'Synthetic';
      p.aria('Offline article text').value = 'Test';
      await p.button('Save to offline library').fire('click');
      assert.equal(writes, 0); assert.equal(raw, initial);
      assert.match(p.status('offline-library-out').textContent, /could not be read/);
      assert.match(p.status('offline-maps-out').textContent, /could not be read/);
      assert.match(p.status('offline-mesh-out').textContent, /could not be read/);
      assert.equal(p.aria('Offline article text').value, 'Test');
    }
    failGet = true; const blocked = mount(); failGet = false;
    blocked.aria('Offline article title').value = 'Synthetic';
    blocked.aria('Offline article text').value = 'Test';
    await blocked.button('Save to offline library').fire('click');
    assert.equal(writes, 0);

    raw = JSON.stringify({...emptyJourneys(), mapPacks: ['home-city'],
      library: [{id: 'old', title: 'Prior', body: 'fixture', tags: [], source: 'fixture', addedAt: '2026-01-01'}],
      mesh: [{id: 'expired-fixture', from: 'synthetic', to: 'synthetic', body: 'fixture',
        createdAt: '2020-01-01T00:00:00Z', ttlHours: 1, hopsLeft: 1, state: 'queued'}]});
    const before = raw; const p = mount();
    assert.equal(writes, 0);
    p.aria('Offline article title').value = 'Synthetic';
    p.aria('Offline article text').value = 'Test';
    failPut = true;
    await p.button('Save to offline library').fire('click');
    assert.equal(raw, before); assert.equal(p.aria('Offline article text').value, 'Test');
    assert.match(p.status('offline-library-out').textContent, /Not saved/);
    assert.ok(p.button('Read: Prior'));
    const box = p.find((e) => e.tag === 'input' && String(e.attrs['aria-label']).endsWith('map pack') && !e.checked);
    box.checked = true; await box.fire('change'); assert.equal(box.checked, false);
    failPut = false;
    p.aria('Saved place name').value = 'Synthetic place';
    await p.button('Save place offline').fire('click');
    assert.equal(JSON.parse(raw!).library.length, 1);
    assert.equal(JSON.parse(raw!).places[0].name, 'Synthetic place');
    assert.equal(JSON.parse(raw!).mesh[0].state, 'queued'); // rendering alone never writes expiry
    assert.equal(p.aria('Offline article text').value, 'Test');
    await p.button('Save to offline library').fire('click');
    assert.equal(JSON.parse(raw!).library.length, 2);
    assert.equal(p.aria('Offline article text').value, '');
    assert.equal(writes, 2);

    // File read failure must leave selection for explicit retry, not report success.
    const file = {name: 'synthetic.txt', text: async () => 'Synthetic file content'};
    const picker = p.aria('Import a text or markdown file into the offline library');
    picker.files = [file]; picker.value = 'synthetic.txt';
    failPut = true; await picker.fire('change');
    assert.equal(picker.value, 'synthetic.txt');
    assert.match(p.status('offline-library-out').textContent, /Not saved/);
    failPut = false; await picker.fire('change');
    assert.equal(picker.value, '');
    assert.equal(JSON.parse(raw!).library.length, 3);
  } finally {
    if (d) Object.defineProperty(globalThis, 'document', d); else Reflect.deleteProperty(globalThis, 'document');
    if (s) Object.defineProperty(globalThis, 'localStorage', s); else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
