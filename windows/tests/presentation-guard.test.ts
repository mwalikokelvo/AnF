import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  addSlide, applyCommand, audienceText, emptyDeck, parseCommand, removeCurrentSlide,
  sanitizeDeck, type DeckState,
} from '../../shared/domain/presentation.js';
import {
  analyzeLink, hygieneSummary, stripInvisible,
} from '../../shared/domain/link-guard.js';

const deck = (): DeckState => {
  let d = emptyDeck();
  d = addSlide(d, 'Genesis 1:2', 'The earth was formless.', 'La tierra estaba desordenada.', 'KJV', 'And the earth was without form.').state;
  d = addSlide(d, 'Genesis 1:5', 'God called the light Day.', 'Dios llamó a la luz Día.', 'KJV', 'And God called the light Day.').state;
  return d;
};

describe('voice presentation control', () => {
  test('reference / next / back / translation grammar', () => {
    let d = deck();
    let r = applyCommand(d, 'Genesis 1 verse 5');
    assert.equal(r.state.index, 1);
    assert.match(r.message, /Genesis 1:5/);
    d = r.state;
    r = applyCommand(d, 'go back');
    assert.equal(r.state.index, 0);
    d = r.state;
    r = applyCommand(d, 'next verse');
    assert.equal(r.state.index, 1);
    d = r.state;
    r = applyCommand(d, 'give me the KJV translation');
    assert.equal(r.state.variant, 'KJV');
    assert.match(audienceText(r.state).lines[0], /And God called/);
    assert.equal(parseCommand('next').kind, 'next');
    assert.equal(parseCommand('back').kind, 'back');
  });

  test('operator vs audience: bilingual audience, no controls, Spanish switch', () => {
    let d = deck();
    // Default audience is bilingual: English + Spanish lines.
    assert.deepEqual(audienceText(d).lines,
      ['The earth was formless.', 'La tierra estaba desordenada.']);
    let r = applyCommand(d, 'Spanish');
    assert.equal(r.state.audience, 'spanish');
    assert.deepEqual(audienceText(r.state).lines, ['La tierra estaba desordenada.']);
    r = applyCommand(r.state, 'bilingual');
    assert.equal(r.state.audience, 'bilingual');
    assert.equal(audienceText(r.state).lines.length, 2);
  });

  test('mishearing fails safe: unknown command/reference/translation move nothing', () => {
    const d = deck();
    for (const spoken of ['banana hammock', 'Exodus 9 verse 9',
      'give me the XYZ translation', '']) {
      const r = applyCommand(d, spoken);
      assert.equal(r.state.index, d.index, spoken);
      assert.equal(r.moved, false, spoken);
      assert.match(r.message, /Nothing|Not understood|No slide|No "/);
    }
    // Ends of deck do not wrap.
    assert.match(applyCommand(d, 'back').message, /first slide/);
    const last = applyCommand(d, 'Genesis 1:5').state;
    assert.match(applyCommand(last, 'next').message, /last slide/);
    assert.match(applyCommand(emptyDeck(), 'next').message, /No slides/);
    assert.equal(sanitizeDeck({ slides: [{ reference: 'A 1:1', english: 'x' }], index: 99 }).index, 0);
    assert.match(addSlide(emptyDeck(), '', 'x', '').error ?? '', /reference/);
  });
});

describe('link homograph guard', () => {
  test('Cyrillic lookalike domain warns; plain domain does not', () => {
    // Second "a" is Cyrillic а (U+0430).
    const evil = analyzeLink('https://am\u0430zon.com/login');
    assert.equal(evil.level, 'warn');
    assert.ok(evil.reasons.some((r) => r.includes('impersonates Latin "a"')));
    assert.ok(evil.reasons.some((r) => r.includes('mixes scripts')));
    const good = analyzeLink('https://www.amazon.com/dp/example');
    assert.equal(good.level, 'safe');
    assert.equal(good.ok, true);
  });

  test('punycode, brand-in-subdomain, credentials, IP, invisible chars warn', () => {
    assert.equal(analyzeLink('https://xn--amzon-3ve.com/').level, 'warn');
    const sub = analyzeLink('https://usps.ops-pack.example.com/track');
    assert.equal(sub.level, 'warn');
    assert.ok(sub.reasons.some((r) => r.includes('subdomain')));
    assert.equal(analyzeLink('https://amazon.com@evil.example.net/').level, 'warn');
    assert.equal(analyzeLink('http://203.0.113.9/login').level, 'warn');
    assert.equal(analyzeLink('https://exa\u200Bmple.com/').level, 'warn');
    assert.equal(analyzeLink('not a link at all ::').level, 'invalid');
    assert.equal(analyzeLink('').level, 'invalid');
    // Legit internationalised-free and subdomain uses stay safe.
    assert.equal(analyzeLink('https://mail.google.com/inbox').level, 'safe');
    assert.equal(analyzeLink('https://en.wikipedia.org/wiki/Homograph').level, 'safe');
  });
});

describe('paste hygiene', () => {
  test('9 hidden characters stripped, count reported, visible text unchanged', () => {
    const dirty = 'Hel\u200Blo \u200Cwor\u200Dld\uFEFF!\u202E\u2066\u00AD\u0007\u{E0041}';
    const r = stripInvisible(dirty);
    assert.equal(r.removed, 9);
    assert.equal(r.text, 'Hello world!');
    assert.match(hygieneSummary(r), /Removed 9 invisible/);
    assert.equal(r.byCategory['zero-width'], 4);
    assert.equal(r.byCategory['bidi-override'], 2);
  });

  test('tabs, newlines, accents and emoji bases survive; clean text untouched', () => {
    const clean = 'café\tlínea\nsegunda línea 🌍';
    const r = stripInvisible(clean);
    assert.equal(r.removed, 0);
    assert.equal(r.text, clean);
    assert.match(hygieneSummary(r), /No invisible/);
    // Words split by zero-width chars become searchable again.
    assert.equal(stripInvisible('sea\u200Brch').text, 'search');
  });
});

describe('hostile-review regressions', () => {
  test('numbered-book exact reference selects its slide', () => {
    let d = deck();
    d = addSlide(d, '1 John 2:3', 'By this we know.', 'En esto sabemos.').state;
    const r = applyCommand(d, '1 John 2:3');
    assert.equal(r.state.index, 2);
    assert.match(r.message, /1 John 2:3/);
    assert.equal(applyCommand(d, '1 John 2 verse 3').state.index, 2);
  });

  test('regional brand domains are not misclassified as subdomains', () => {
    assert.equal(analyzeLink('https://www.amazon.co.uk/dp/example').level, 'safe');
    assert.equal(analyzeLink('https://www.google.co.uk/search').level, 'safe');
    assert.equal(analyzeLink('https://www.amazon.com.au/dp/example').level, 'safe');
    // Brand still warns when it decorates somebody else's domain.
    assert.equal(analyzeLink('https://amazon.co.uk.evil.example.net/').level, 'warn');
    assert.equal(analyzeLink('https://usps.ops-pack.example.co.uk/track').level, 'warn');
  });

  test('oversized slide text is refused, not silently truncated', () => {
    const d = deck();
    const r = addSlide(d, 'Genesis 1:9', 'x'.repeat(4017), '');
    assert.match(r.error ?? '', /limit is 4000/);
    assert.equal(r.state.slides.length, d.slides.length);
    assert.equal(addSlide(d, 'Genesis 1:9', 'x'.repeat(4000), '').error, undefined);
  });
});

describe('hostile-review regressions round 2', () => {
  test('percent-encoded Unicode host warns like the literal spelling', () => {
    const literal = analyzeLink('https://\u0435xample.com/login');
    const encoded = analyzeLink('https://%D0%B5xample.com/login');
    assert.equal(literal.level, 'warn');
    assert.equal(encoded.level, 'warn');
    assert.ok(encoded.reasons.some((r) => r.includes('Punycode')));
  });

  test('named translation round-trips back to base English', () => {
    let d = deck();
    d = applyCommand(d, 'give me the KJV translation').state;
    assert.match(audienceText(d).lines[0], /without form/);
    const back = applyCommand(d, 'English');
    assert.equal(back.state.variant, null);
    assert.equal(audienceText(back.state).lines[0], 'The earth was formless.');
    const viaBase = applyCommand(d, 'base translation');
    assert.equal(viaBase.state.variant, null);
  });

  test('full translation names ending in Version/Translation are selectable', () => {
    let d = emptyDeck();
    d = addSlide(d, 'Genesis 1:2', 'Base text.', 'Texto.', 'King James Version', 'KJV full-name text.').state;
    const r = applyCommand(d, 'King James Version');
    assert.equal(r.state.variant, 'KING JAMES VERSION');
    assert.equal(audienceText(r.state).lines[0], 'KJV full-name text.');
    assert.equal(applyCommand(d, 'give me the King James Version').state.variant,
      'KING JAMES VERSION');
  });
});

describe('hostile-review regressions round 3', () => {
  test('digit-swap and brand-in-registrable domains warn; innocent words do not', () => {
    assert.equal(analyzeLink('https://amaz0n.com/').level, 'warn');
    assert.equal(analyzeLink('https://amazon-login.com/').level, 'warn');
    assert.equal(analyzeLink('https://secure-paypal.com/').level, 'warn');
    assert.equal(analyzeLink('https://groups.example.com/').level, 'safe');
    assert.equal(analyzeLink('https://upstart.example.com/').level, 'safe');
    assert.equal(analyzeLink('https://purchase.example.com/').level, 'safe');
    assert.equal(analyzeLink('https://amazonaws.com/').level, 'safe');
    assert.equal(analyzeLink('https://mail.amazon.com/').level, 'safe');
  });

  test('non-web schemes are invalid, plain http and IPv6 warn', () => {
    assert.equal(analyzeLink('javascript:alert(1)').level, 'invalid');
    assert.equal(analyzeLink('data:text/html,hi').level, 'invalid');
    assert.equal(analyzeLink('http://www.amazon.com/').level, 'warn');
    assert.equal(analyzeLink('https://[::1]/').level, 'warn');
  });

  test('orphan translation and duplicate reference refused; slide removable', () => {
    const d = deck();
    assert.match(addSlide(d, 'Genesis 1:9', 'E', 'S', '', 'orphan').error ?? '',
      /both a name and its text/);
    assert.match(addSlide(d, 'Genesis 1:2', 'E', 'S').error ?? '', /already in the deck/);
    const removed = removeCurrentSlide(applyCommand(d, 'next').state);
    assert.equal(removed.state.slides.length, 1);
    assert.equal(removed.state.index, 0);
    assert.match(removeCurrentSlide(emptyDeck()).error ?? '', /No slide/);
  });

  test('english translation, go-to lead-in and accented commands work', () => {
    const d = deck();
    assert.equal(applyCommand(d, 'english translation').state.audience, 'english');
    assert.equal(applyCommand(d, 'go to Genesis 1:5').state.index, 1);
    assert.equal(applyCommand(applyCommand(d, 'next').state, 'atrás').state.index, 0);
    assert.equal(applyCommand(d, 'español').state.audience, 'spanish');
  });
});
