import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODEL_CATALOG, assessFit, pickBestQuant, planDownload, sortHub, type HubModel } from '../../shared/domain/model-hub.js';

// Isolate only the actual local catalogue function; no Settings startup,
// native services or hardware reads. This bounded section has three type annotations.
const source = readFileSync(new URL('../src/settings/main.ts', import.meta.url), 'utf8');
const start = source.indexOf('function modelHubSection(): HTMLElement {');
const end = source.indexOf('// ── Feedback and tip jar', start);
assert.ok(start >= 0 && end > start);
const section = source.slice(start, end).replace('function modelHubSection(): HTMLElement', 'function modelHubSection()')
  .replace(' as HTMLSelectElement', '').replace(' as HTMLOptionElement', '');
class El {
  children: El[] = []; text = ''; value = ''; selected = false;
  events = new Map<string, () => void>();
  tag: string; attrs: Record<string, string>;
  constructor(tag: string, attrs: Record<string, string> = {}) { this.tag = tag; this.attrs = attrs; }
  set textContent(s: string) { this.text = s; this.children = []; }
  get textContent(): string { return this.text + this.children.map(x => x.textContent).join(''); }
  append(...xs: El[]) { this.children.push(...xs); if (this.tag === 'select') for (const x of xs) if (x.selected) this.value = x.value; }
  addEventListener(k: string, f: () => void) { this.events.set(k, f); }
  fire(k: string) { this.events.get(k)?.(); }
  all(): El[] { return [this, ...this.children.flatMap(x => x.all())]; }
}
const h = (tag: string, attrs: Record<string, string> = {}, ...xs: El[]) => { const x = new El(tag, attrs); x.text = attrs.text ?? ''; x.value = attrs.value ?? ''; x.append(...xs); return x; };
const clear = (x: El) => { x.children = []; };
const factory = new Function('h', 'clear', 'MODEL_CATALOG', 'assessFit', 'pickBestQuant', 'planDownload', 'sortHub', section + '\nreturn modelHubSection();');
const mount = (catalog: HubModel[] = MODEL_CATALOG): El => factory(h, clear, catalog, assessFit, pickBestQuant, planDownload, sortHub);
const find = (root: El, pred: (e: El) => boolean): El => { const e = root.all().find(pred); assert.ok(e); return e; };
const row = (root: El, name: string) => find(root, e => e.tag === 'div' && e.attrs.class === 'row' && e.children.some(c => c.tag === 'span' && c.children[0]?.textContent === name));
const check = (root: El, name: string) => find(row(root, name), e => e.tag === 'button').fire('click');
const receipt = (root: El) => find(root, e => e.attrs['aria-live'] === 'polite');
const ram = (root: El, value: number) => { const el = find(root, e => e.tag === 'select'); el.value = String(value); el.fire('change'); };

test('download plan receipt expires whenever selected RAM changes', () => {
  const r = mount(); ram(r, 64); check(r, 'Qwen4-35B-A3B');
  assert.match(receipt(r).textContent, /plan allowed, 35\.18 GB/);
  ram(r, 8); assert.match(row(r, 'Qwen4-35B-A3B').textContent, /Blocked/);
  assert.doesNotMatch(receipt(r).textContent, /plan allowed/);
  check(r, 'Qwen4-35B-A3B'); assert.match(receipt(r).textContent, /refused/);
  ram(r, 32); assert.doesNotMatch(receipt(r).textContent, /refused/);
  check(r, 'Qwen4-35B-A3B'); assert.match(receipt(r).textContent, /plan allowed, 28\.72 GB/);
});
test('download plan uses the exact selected quant ID, never a reason-label substring', () => {
  const r = mount([{ id: 's', label: 'Synthetic', note: '', engine: 'local', cloudDependency: false, kvGbPer1kTokens: 0, overheadGb: 0, quants: [
    { id: 'low', label: 'Q', qualityRank: 1, mainGb: 1 }, { id: 'high', label: 'Q plus', qualityRank: 2, mainGb: 2 },
  ] }]);
  check(r, 'Synthetic'); assert.match(receipt(r).textContent, /plan allowed, 2 GB/);
});

test('retained old row cannot publish an estimate after RAM changes or returns to same value', () => {
  const r = mount(); ram(r, 64);
  const old = find(row(r, 'Qwen4-35B-A3B'), e => e.tag === 'button');
  ram(r, 8); const current = receipt(r).textContent;
  old.fire('click'); assert.equal(receipt(r).textContent, current);
  ram(r, 64); const again = receipt(r).textContent;
  old.fire('click'); assert.equal(receipt(r).textContent, again);
  const live = find(row(r, 'Qwen4-35B-A3B'), e => e.tag === 'button');
  find(r, e => e.tag === 'select').value = '8';
  live.fire('click'); assert.equal(receipt(r).textContent, again);
});
