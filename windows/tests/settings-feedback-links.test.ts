import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// The settings window is built by DOM code that runs on import, so these checks read the source,
// like csp.test.ts reads tauri.conf.json.
const source = readFileSync(new URL('../src/settings/main.ts', import.meta.url), 'utf8');
const rust = readFileSync(new URL('../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const start = source.indexOf('function feedbackSection(');
const end = source.indexOf('\n}\n', start);
const section = start >= 0 ? source.slice(start, end) : '';
const hrefs = [...section.matchAll(/https:\/\/[^"'`\s)]+/g)].map(m => m[0]);

test('settings has a Feedback & support section shown in the window', () => {
  assert.ok(section, 'feedbackSection() exists');
  assert.match(source.slice(source.indexOf('async function main(')), /feedbackSection\(\)/);
});

test('bug and suggestion links open the repo issue templates that exist', () => {
  const templates = hrefs.filter(u => u.startsWith('https://github.com/mwalikokelvo/AnF/issues/new?template='));
  assert.equal(templates.length, 2);
  for (const url of templates) {
    const name = new URL(url).searchParams.get('template')!;
    assert.ok(existsSync(new URL(`../../.github/ISSUE_TEMPLATE/${name}`, import.meta.url)), `missing template ${name}`);
  }
  assert.notEqual(templates[0], templates[1], 'separate bug and suggestion templates');
});

test('tip jar is the voluntary Ko-fi link and nothing is locked behind it', () => {
  // Compare parsed host and path, not a raw string (CodeQL js/incomplete-url-substring-sanitization).
  const tip = hrefs.map(u => new URL(u)).filter(u => u.hostname === 'ko-fi.com');
  assert.deepEqual(tip.map(u => u.pathname), ['/alwaysnforever1']);
  assert.match(section, /nothing is locked/);
});

test('no-GitHub fallback is the dedicated apps email, never a personal address', () => {
  assert.match(section, /alwaysnforeverapps@gmail\.com/);
  assert.match(section, /mailto:alwaysnforeverapps@gmail\.com/);
  assert.doesNotMatch(section, /address on the Ko-fi page/);
  // Rust open_url allows exactly this mailto (exact or ?subject), nothing wider.
  assert.match(rust, /url == "mailto:alwaysnforeverapps@gmail\.com"/);
  assert.match(rust, /starts_with\("mailto:alwaysnforeverapps@gmail\.com\?"\)/);
  assert.doesNotMatch(rust, /starts_with\("mailto:"\)/);
});

test('external links open in the system browser through Bridge.openUrl', () => {
  // Without the Tauri shell/opener plugin a target="_blank" anchor opens inside a bare app
  // window (Windows) or does nothing (Linux), so every other external link in the app goes
  // through the Rust open_url command.
  assert.match(section, /Bridge\.openUrl\(/);
  assert.doesNotMatch(section, /target:\s*"_blank"/);
});
