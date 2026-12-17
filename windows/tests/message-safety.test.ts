import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOOTPRINT_CHECKLIST, checkMessage, checklistProgress, lookalikeOf,
  parseAuthentication, parseMailbox, redactLocalPaths, registrableDomain,
  stripImageMetadata, toggleChecklistItem,
} from '../../shared/domain/message-safety.js';

// Synthetic fixtures only: example.com/.test, no real people or services.
const known = { knownDomains: ['example.com', 'school.example.edu'] };
const ids = (r: ReturnType<typeof checkMessage>) => r.signals.map((s) => s.id);

test('empty input is unknown, never safe; missing checks are named', () => {
  const r = checkMessage({});
  assert.equal(r.verdict, 'unknown');
  assert.match(r.summary, /Unknown is not safe/);
  assert.ok(r.notChecked.some((n) => n.includes('SPF/DKIM/DMARC')));
  assert.equal(r.authentication.spf, 'unknown');
});

test('ordinary message: no signals found, and that is not a safety promise', () => {
  const r = checkMessage({
    from: 'Library <library@example.com>', subject: 'Your book is ready',
    body: 'Pick it up at the desk whenever suits you.',
    headers: 'Authentication-Results: mx; spf=pass dkim=pass dmarc=pass',
  }, known);
  assert.equal(r.verdict, 'no-signals-found');
  assert.match(r.summary, /not a promise/);
  assert.deepEqual(ids(r), ['auth-pass']);
});

test('spoofed display name + reply-to + failed auth + urgency = likely phishing', () => {
  const r = checkMessage({
    from: '"Example Support" <help@random-mailer.test>',
    replyTo: 'collect@other.test',
    subject: 'URGENT: account will be closed',
    body: 'Verify now: confirm your password within 2 hours.',
    links: [{ text: 'https://example.com/login', href: 'https://example.com.evil.test/login' }],
    headers: 'Authentication-Results: mx; spf=fail dkim=fail dmarc=fail',
  }, known);
  assert.equal(r.verdict, 'likely-phishing');
  for (const id of ['display-name-brand', 'reply-to-mismatch', 'spf-fail', 'dmarc-fail', 'link-text-mismatch', 'lookalike-domain', 'credential-ask', 'urgency-pressure'])
    assert.ok(ids(r).includes(id), id);
  assert.match(r.summary, /Do not click/);
});

test('display name carrying a different address is caught', () => {
  const r = checkMessage({ from: '"billing@example.com" <x@sender.test>', body: 'Hello' }, known);
  assert.ok(ids(r).includes('display-name-mismatch'));
});

test('lookalikes: letter swaps, Cyrillic, typos, borrowed names, subdomain trick', () => {
  assert.ok(lookalikeOf('examp1e.com', ['example.com']));           // 1 for l
  assert.ok(lookalikeOf('еxample.com', ['example.com']));           // Cyrillic e
  assert.ok(lookalikeOf('exmaple.com', ['example.com']));           // typo distance
  assert.ok(lookalikeOf('example-secure.test', ['example.com']));   // borrowed name
  assert.ok(lookalikeOf('example.com.evil.test', ['example.com'])); // subdomain trick
  assert.equal(lookalikeOf('mail.example.com', ['example.com']), null);
  assert.equal(lookalikeOf('example.com', ['example.com']), null);
  assert.equal(lookalikeOf('unrelated.test', ['example.com']), null);
  assert.equal(registrableDomain('mail.school.co.ke'), 'school.co.ke');
});

test('punycode, IP, shortener, @-trick and odd schemes', () => {
  const r = checkMessage({ body: 'links', links: [
    { href: 'https://xn--exmple-cua.com/' },
    { href: 'http://192.0.2.10/login' },
    { href: 'https://bit.ly/abc' },
    { href: 'https://example.com@evil.test/' },
    { href: 'javascript:alert(1)' },
  ] }, known);
  for (const id of ['punycode', 'ip-link', 'shortened-link', 'link-credentials', 'odd-link-scheme', 'http-link'])
    assert.ok(ids(r).includes(id), id);
});

test('headers: only what was provided, unfolded, absent stays unknown', () => {
  const a = parseAuthentication('Authentication-Results: mx.example;\n\tspf=softfail dkim=pass\nFrom: x@example.com');
  assert.deepEqual([a.spf, a.dkim, a.dmarc], ['softfail', 'pass', 'unknown']);
  assert.equal(parseAuthentication('Received-SPF: fail (reason)').spf, 'fail');
  assert.equal(parseAuthentication('Subject: spf=pass dmarc=pass').spf, 'unknown'); // body text cannot fake it
  assert.equal(parseAuthentication('').source, 'not-provided');
});

test('attachments: double extension, executables, macros; plain pdf quiet', () => {
  const r = checkMessage({ body: 'see attached', attachments: ['invoice.pdf.exe', 'setup.msi', 'form.docm', 'notes.pdf'] });
  assert.ok(ids(r).includes('double-extension'));
  assert.ok(ids(r).includes('risky-attachment'));
  assert.ok(ids(r).includes('caution-attachment'));
  assert.equal(r.signals.filter((s) => s.detail.includes('notes.pdf')).length, 0);
});

test('money + secrecy + hurry is suspicious even from a plausible address', () => {
  const r = checkMessage({
    from: 'Boss <boss@example.com>',
    body: 'Please buy gift cards immediately and do not tell anyone. Keep this between us.',
  }, known);
  assert.equal(r.verdict, 'suspicious');
  assert.ok(ids(r).includes('money-ask') && ids(r).includes('secrecy'));
});

test('bare links in the body are checked; mailbox parsing is strict', () => {
  const r = checkMessage({ body: 'Go to https://bit.ly/xyz please' });
  assert.ok(ids(r).includes('shortened-link'));
  assert.deepEqual(parseMailbox('"A B" <a@Example.COM>'), { display: 'A B', address: 'a@example.com', domain: 'example.com' });
  assert.equal(parseMailbox('not an address'), null);
});

test('checklist: own footprint only, official HIBP link with no query, checkable', () => {
  const hibp = FOOTPRINT_CHECKLIST.find((i) => i.id === 'breach-check')!;
  assert.equal(hibp.officialUrl, 'https://haveibeenpwned.com');
  assert.match(hibp.how, /sends nothing/);
  let done = toggleChecklistItem([], 'unique-passwords');
  done = toggleChecklistItem(done, 'not-a-real-item');
  assert.deepEqual(checklistProgress(done), { done: 1, total: FOOTPRINT_CHECKLIST.length });
  assert.deepEqual(toggleChecklistItem(done, 'unique-passwords'), []);
  for (const i of FOOTPRINT_CHECKLIST) assert.ok(i.title && i.why && i.how);
});

test('JPEG share copy: EXIF/comment gone, image data and colour segments kept', () => {
  const seg = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
  const jpeg = Uint8Array.from([
    0xff, 0xd8,
    ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0]),        // JFIF, keep
    ...seg(0xe1, [...'Exif\0\0GPSDATA'].map((c) => c.charCodeAt(0))),
    ...seg(0xfe, [...'a comment'].map((c) => c.charCodeAt(0))),
    ...seg(0xee, [1, 2, 3]),                             // Adobe colour, keep
    0xff, 0xda, 0, 8, 1, 2, 3, 4, 5, 6, 0x11, 0x22, 0xff, 0xd9,
  ]);
  const r = stripImageMetadata(jpeg);
  assert.ok(r.ok);
  if (r.ok) {
    const text = String.fromCharCode(...r.bytes);
    assert.ok(!text.includes('GPSDATA') && !text.includes('a comment'));
    assert.ok(text.includes('JFIF'));
    assert.deepEqual([...r.bytes.slice(-4)], [0x11, 0x22, 0xff, 0xd9]);
    assert.deepEqual(r.removed.sort(), ['EXIF/XMP', 'comment']);
  }
});

test('PNG share copy: eXIf/text gone, pixels kept; other formats refused, not passed through', () => {
  const chunk = (type: string, data: number[]) => [
    0, 0, 0, data.length, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0,
  ];
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [0, 0, 0, 1]), ...chunk('eXIf', [9, 9, 9]),
    ...chunk('tEXt', [...'Author\0Someone'].map((c) => c.charCodeAt(0))),
    ...chunk('IDAT', [7, 7, 7]), ...chunk('IEND', []),
  ]);
  const r = stripImageMetadata(png);
  assert.ok(r.ok);
  if (r.ok) {
    const text = String.fromCharCode(...r.bytes);
    assert.ok(!text.includes('Someone') && !text.includes('eXIf') && text.includes('IDAT'));
  }
  const gif = stripImageMetadata(Uint8Array.from([...'GIF89a'].map((c) => c.charCodeAt(0))));
  assert.equal(gif.ok, false);
  assert.equal(stripImageMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 99])).ok, false);
});

test('export paths lose the account name, keep the rest', () => {
  assert.equal(redactLocalPaths('C:\\Users\\someone\\Docs\\a.md and /home/someone/notes.md and /Users/someone/x'),
    '~\\Docs\\a.md and ~/notes.md and ~/x');
  assert.equal(redactLocalPaths('https://example.com/home/page'), 'https://example.com/home/page');
});
