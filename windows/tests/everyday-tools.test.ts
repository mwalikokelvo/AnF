import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanLink} from '../../shared/domain/clean-link.js';
import {cleanDictation} from '../../shared/domain/filler-cleanup.js';
import {
  parseVpnSelfReport, vpnStatusLines,
} from '../../shared/domain/vpn-honesty.js';

test('clean-link strips campaign and click ids, keeps functional params', () => {
  const r = cleanLink(
    'https://example.com/watch?v=abc123&t=42&utm_source=news' +
    '&utm_medium=email&fbclid=XYZ&gclid=ABC&lang=en');
  assert.equal(r.ok, true);
  assert.equal(r.cleaned, 'https://example.com/watch?v=abc123&t=42&lang=en');
  assert.deepEqual(r.removed,
    ['utm_source', 'utm_medium', 'fbclid', 'gclid']);
  assert.deepEqual(r.kept, ['v', 't', 'lang']);
});

test('clean-link leaves a clean link and its fragment untouched', () => {
  const r = cleanLink('https://example.com/a/b?page=2#section-3');
  assert.equal(r.ok, true);
  assert.equal(r.cleaned, 'https://example.com/a/b?page=2#section-3');
  assert.deepEqual(r.removed, []);
});

test('clean-link is case-insensitive and dedupes removed names', () => {
  const r = cleanLink(
    'https://example.com/?UTM_Source=x&utm_source=y&MsClkId=z&q=tea');
  assert.equal(r.cleaned, 'https://example.com/?q=tea');
  assert.deepEqual(r.removed, ['UTM_Source', 'utm_source', 'MsClkId']);
});

test('clean-link host rules: si and tag only where they are tracking', () => {
  assert.equal(
    cleanLink('https://www.youtube.com/watch?v=x&si=share1&feature=share')
      .cleaned,
    'https://www.youtube.com/watch?v=x');
  // "si" and "tag" can be functional elsewhere: kept.
  assert.equal(
    cleanLink('https://example.com/list?si=large&tag=recipes').cleaned,
    'https://example.com/list?si=large&tag=recipes');
  assert.equal(
    cleanLink('https://www.amazon.com/dp/B0123?tag=aff-20&linkCode=osi' +
      '&psc=1').cleaned,
    'https://www.amazon.com/dp/B0123?psc=1');
});

test('clean-link refuses text, multiple links and non-http schemes', () => {
  assert.equal(cleanLink('').ok, false);
  assert.equal(cleanLink('just some words').ok, false);
  assert.equal(
    cleanLink('https://a.example/?utm_source=x https://b.example/').ok,
    false);
  assert.equal(cleanLink('mailto:someone@example.com').ok, false);
  assert.equal(cleanLink('javascript:alert(1)').ok, false);
});

test('clean-link assumes https only for a bare domain, and says so', () => {
  const r = cleanLink('example.com/page?utm_campaign=spring&id=7');
  assert.equal(r.ok, true);
  assert.equal(r.assumedScheme, true);
  assert.equal(r.cleaned, 'https://example.com/page?id=7');
});

test('filler cleanup removes um/uh, discourse like and repeats', () => {
  const r = cleanDictation(
    'Um, so I was, like, going to the the shop, uh, and then we left.');
  assert.equal(r.cleaned,
    'So I was going to the shop, and then we left.');
  assert.equal(r.counts.fillers, 2);
  assert.equal(r.counts.like, 1);
  assert.equal(r.counts.repeats, 1);
});

test('clean-link handles a bare host:port instead of reading a scheme', () => {
  const r = cleanLink('localhost:8080/x?utm_source=a&id=1');
  assert.equal(r.ok, true);
  assert.equal(r.cleaned, 'http://localhost:8080/x?id=1');
});

test('filler cleanup keeps quotative like before a quote', () => {
  const text = 'She said, like, "no way" and left.';
  assert.equal(cleanDictation(text).cleaned, text);
});

test('filler cleanup never touches meaningful like or doubled grammar', () => {
  const text = 'I like it because it looks like rain, and I had had ' +
    'enough of that that day.';
  const r = cleanDictation(text);
  assert.equal(r.cleaned, text);
  assert.equal(r.total, 0);
});

test('filler cleanup keeps repeats across sentences and emphasis', () => {
  assert.equal(cleanDictation('Stop. Stop now.').cleaned, 'Stop. Stop now.');
  assert.equal(cleanDictation('No no, ha ha.').cleaned, 'No no, ha ha.');
});

test('filler cleanup collapses stutters and triple repeats', () => {
  const r = cleanDictation('I-I-I think the the the plan works.');
  assert.equal(r.cleaned, 'I think the plan works.');
  assert.equal(r.counts.repeats, 3);
});

test('filler cleanup honours toggles and you-know is opt-in', () => {
  const text = 'Um, it was, you know, late.';
  assert.equal(cleanDictation(text).cleaned, 'It was, you know, late.');
  assert.equal(cleanDictation(text, {youKnow: true}).cleaned,
    'It was late.');
  assert.equal(cleanDictation(text, {fillers: false}).cleaned, text);
});

test('filler cleanup is deterministic and reports no-change honestly', () => {
  const text = 'The meeting moved to Tuesday.';
  const a = cleanDictation(text);
  assert.deepEqual(a, cleanDictation(text));
  assert.equal(a.changed, false);
  assert.equal(a.cleaned, text);
});

test('vpn lines never claim detection; self-report is labelled and stales', () => {
  const now = Date.UTC(2026, 11, 27, 18, 0, 0);
  const unknown = vpnStatusLines(
    {online: true, effectiveType: '', selfReport: null, now});
  assert.match(unknown.join(' '), /online/);
  assert.match(unknown.join(' '), /VPN: unknown/);
  assert.doesNotMatch(unknown.join(' '), /VPN is (on|off|connected)/);

  const fresh = vpnStatusLines({online: true, effectiveType: '4g',
    selfReport: {state: 'on', at: now - 60_000}, now});
  assert.match(fresh.join(' '), /you reported it on/);
  assert.match(fresh.join(' '), /not detected/);

  const stale = vpnStatusLines({online: false, effectiveType: '',
    selfReport: {state: 'on', at: now - 48 * 3600_000}, now});
  assert.match(stale.join(' '), /offline/);
  assert.match(stale.join(' '), /treat it as unknown/);
});

test('vpn self-report parsing rejects corrupt storage', () => {
  assert.equal(parseVpnSelfReport(null), null);
  assert.equal(parseVpnSelfReport('not json'), null);
  assert.equal(parseVpnSelfReport('{"state":"maybe","at":1}'), null);
  assert.deepEqual(parseVpnSelfReport('{"state":"off","at":123}'),
    {state: 'off', at: 123});
});
