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

// Valid-shaped image fixtures: a frame and scan for JPEG, real CRCs for PNG.
const bytesOf = (s: string) => [...s].map((c) => c.charCodeAt(0));
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload];
const JFIF = seg(0xe0, [...bytesOf('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const SOF = seg(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);          // 1x1, one component
const SOS = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0];
const jpegOf = (...parts: number[][]) => Uint8Array.from([0xff, 0xd8, ...parts.flat(), 0xff, 0xd9]);
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (data: number[]) => { let c = 0xffffffff; for (const b of data) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const be32 = (n: number) => [n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const chunk = (type: string, data: number[], badCrc = false) =>
  [...be32(data.length), ...bytesOf(type), ...data, ...be32(crc32([...bytesOf(type), ...data]) ^ (badCrc ? 1 : 0))];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
const pngOf = (...parts: number[][]) => Uint8Array.from([...PNG_SIG, ...parts.flat()]);
const textOf = (r: ReturnType<typeof stripImageMetadata>) => (r.ok ? String.fromCharCode(...r.bytes) : '');

test('JPEG share copy: EXIF/comment gone, image data and colour segments kept', () => {
  const r = stripImageMetadata(jpegOf(
    JFIF,
    seg(0xe1, bytesOf('Exif\0\0GPSDATA')),
    seg(0xfe, bytesOf('a comment')),
    seg(0xee, [...bytesOf('Adobe'), 0, 100, 0, 0, 0, 0, 1]), // colour transform, keep
    SOF, SOS, [0x11, 0xff, 0x00, 0x22, 0xff, 0xd0, 0x33],      // stuffed byte + restart
  ));
  assert.ok(r.ok);
  if (r.ok) {
    assert.ok(!textOf(r).includes('GPSDATA') && !textOf(r).includes('a comment'));
    assert.ok(textOf(r).includes('JFIF') && textOf(r).includes('Adobe'));
    assert.deepEqual([...r.bytes.slice(-9)], [0x11, 0xff, 0x00, 0x22, 0xff, 0xd0, 0x33, 0xff, 0xd9]);
    assert.deepEqual(r.removed.sort(), ['EXIF/XMP', 'comment']);
  }
});

test('JPEG regression: nothing rides after a scan, past the end, or in unknown segments', () => {
  // Trailing bytes after EOI are dropped, not copied.
  const trailing = stripImageMetadata(Uint8Array.from([...jpegOf(JFIF, SOF, SOS, [0x11]), ...bytesOf('Exif GPS-TRAILING /home/alice')]));
  assert.ok(trailing.ok && !textOf(trailing).includes('GPS-TRAILING') && !textOf(trailing).includes('alice'));
  // APP1 between two scans (progressive shape) drops; both scans stay.
  const between = stripImageMetadata(jpegOf(SOF, SOS, [0x11], seg(0xe1, bytesOf('Exif\0\0GPS-AFTER-SOS')), SOS, [0x22]));
  assert.ok(between.ok && !textOf(between).includes('GPS-AFTER-SOS'));
  // Unknown APP3, an ICC profile carrying text, and a JFIF thumbnail all drop.
  const thumb = seg(0xe0, [...bytesOf('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 1, 1, ...bytesOf('THUMBNAIL')]);
  const unknown = stripImageMetadata(jpegOf(thumb, seg(0xe3, bytesOf('APP3-SECRET')),
    seg(0xe2, [...bytesOf('ICC_PROFILE\0'), 1, 1, ...bytesOf('ICC-SECRET')]), SOF, SOS, [0x11]));
  assert.ok(unknown.ok && !/APP3-SECRET|ICC-SECRET|THUMBNAIL/.test(textOf(unknown)) && textOf(unknown).includes('JFIF'));
  // Incomplete or unintelligible files are refused, never "cleaned".
  assert.equal(stripImageMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])).ok, false);          // no image
  assert.equal(stripImageMetadata(jpegOf(SOS, [0x11])).ok, false);                                // scan, no frame
  assert.equal(stripImageMetadata(jpegOf(SOF)).ok, false);                                        // frame, no scan
  assert.equal(stripImageMetadata(jpegOf(SOF, SOS, [])).ok, false);                               // empty scan
  assert.equal(stripImageMetadata(Uint8Array.from([0xff, 0xd8, ...SOF, ...SOS, 0x11, 0x22])).ok, false); // no EOI
  assert.equal(stripImageMetadata(jpegOf(seg(0xf0, bytesOf('???')), SOF, SOS, [0x11])).ok, false); // unknown structure
});

test('PNG share copy: eXIf/text gone, pixels kept; other formats refused, not passed through', () => {
  const r = stripImageMetadata(pngOf(IHDR, chunk('eXIf', [9, 9, 9]),
    chunk('tEXt', bytesOf('Author\0Someone')), chunk('IDAT', [7, 7, 7]), chunk('IEND', [])));
  assert.ok(r.ok);
  assert.ok(!textOf(r).includes('Someone') && !textOf(r).includes('eXIf') && textOf(r).includes('IDAT'));
  assert.equal(stripImageMetadata(Uint8Array.from(bytesOf('GIF89a'))).ok, false);
  assert.equal(stripImageMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 99])).ok, false);
});

test('PNG regression: unknown/ICC/trailing drop; header, pixels and CRCs are required', () => {
  const ok = stripImageMetadata(Uint8Array.from([...pngOf(IHDR, chunk('vpAg', bytesOf('UNKNOWN-GPS')),
    chunk('iCCP', bytesOf('PROFILE-SECRET')), chunk('gAMA', [0, 0, 0xb1, 0x8f]),
    chunk('IDAT', [7]), chunk('IEND', [])), ...bytesOf('TRAILING-PNG')]));
  assert.ok(ok.ok && !/UNKNOWN-GPS|PROFILE-SECRET|TRAILING-PNG/.test(textOf(ok)));
  assert.ok(textOf(ok).includes('gAMA') && textOf(ok).includes('IDAT'));
  assert.equal(stripImageMetadata(pngOf(chunk('IEND', []))).ok, false);                            // no IHDR/IDAT
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('IEND', []))).ok, false);                      // no pixels
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('IDAT', []), chunk('IEND', []))).ok, false);   // empty pixels
  assert.equal(stripImageMetadata(pngOf(chunk('gAMA', [0, 0, 0, 1]), IHDR, chunk('IDAT', [7]), chunk('IEND', []))).ok, false);
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('IDAT', [7], true), chunk('IEND', []))).ok, false);   // bad CRC
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('tEXt', bytesOf('x'), true), chunk('IDAT', [7]), chunk('IEND', []))).ok, false);
  assert.equal(stripImageMetadata(pngOf(chunk('IHDR', [0, 0, 0, 0, 0, 0, 0, 1, 8, 6, 0, 0, 0]), chunk('IDAT', [7]), chunk('IEND', []))).ok, false);
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('gAMA', [...bytesOf('HIDDEN-TEXT!')]), chunk('IDAT', [7]), chunk('IEND', []))).ok, false);
  assert.equal(stripImageMetadata(pngOf(IHDR, chunk('IDAT', [7]))).ok, false);                     // no IEND
});

test('export paths lose the account name, keep the rest', () => {
  assert.equal(redactLocalPaths('C:\\Users\\someone\\Docs\\a.md and /home/someone/notes.md and /Users/someone/x'),
    '~\\Docs\\a.md and ~/notes.md and ~/x');
  assert.equal(redactLocalPaths('https://example.com/home/page'), 'https://example.com/home/page');
});

test('export path regression: every probed shape loses the name', () => {
  const cases: [string, string][] = [
    [String.raw`C:\Users\alice\Docs\a.md`, String.raw`~\Docs\a.md`],
    [String.raw`C:\users\alice\Docs`, String.raw`~\Docs`],
    ['C:/Users/alice/Docs', '~/Docs'],
    ['path=/home/alice/notes', 'path=~/notes'],
    ['file:///home/alice/x', '~/x'],
    ['file:///C:/Users/alice/x', '~/x'],
    ['[/home/alice/x]', '[~/x]'],
    ['/root/.ssh', '~/.ssh'],
    ['log: /var/home/alice/x', 'log: ~/x'],
    [String.raw`C:\Users\Alice Smith\Docs`, String.raw`~\Docs`],
    ['C:/Users/Alice Smith/Docs', '~/Docs'],
    [String.raw`\\server\Users\alice\share`, String.raw`~\share`],
    ['"/Users/alice/x"', '"~/x"'],
    [String.raw`C:\Documents and Settings\alice\Docs`, String.raw`~\Docs`],
    ['/mnt/c/Users/alice/Docs', '~/Docs'],
    ['~alice/notes', '~/notes'],
    ['/home/alice and /etc/hosts', '~ and /etc/hosts'],   // prose is not swallowed
    ['https://example.com/Users/alice', 'https://example.com/Users/alice'],
  ];
  for (const [input, expected] of cases) assert.equal(redactLocalPaths(input), expected, input);
});

test('auth regression: headers are a claim; conflicts flag and the worst result wins', () => {
  const pass = 'Authentication-Results: a; spf=pass dkim=pass dmarc=pass';
  const fail = 'Authentication-Results: b; spf=fail dkim=fail dmarc=fail';
  for (const headers of [`${pass}\n${fail}`, `${fail}\n${pass}`]) {
    const a = parseAuthentication(headers);
    assert.deepEqual([a.spf, a.dkim, a.dmarc, a.headerCount, a.conflicting], ['fail', 'fail', 'fail', 2, true]);
    const r = checkMessage({ from: 'x@evil.test', body: 'hello', headers });
    assert.ok(ids(r).includes('auth-headers-conflicting') && !ids(r).includes('auth-pass'));
  }
  const forged = checkMessage({ from: 'Support <x@evil.test>', body: 'hello', headers: pass });
  const detail = forged.signals.find((s) => s.id === 'auth-pass')!.detail;
  assert.match(detail, /claim/); assert.match(detail, /forge/); assert.doesNotMatch(detail, /proves the domain sent it/);
  const agreeing = checkMessage({ from: 'x@example.com', body: 'hi', headers: `${pass}\nAuthentication-Results: c; spf=pass` });
  assert.ok(ids(agreeing).includes('auth-headers-multiple'));
  // Authentication text in the body is still not headers.
  assert.equal(checkMessage({ from: 'x@evil.test', body: `${pass}\nhello` }).authentication.spf, 'unknown');
});

test('lookalike regression: ordinary words are not imitations; real lures still catch', () => {
  assert.equal(lookalikeOf('purchase.test', ['chase.test']), null);
  assert.equal(lookalikeOf('jpmorganchase.test', ['chase.test']), null);
  assert.equal(lookalikeOf('pineapple.test', ['apple.test']), null);
  assert.equal(lookalikeOf('phase.test', ['chase.test'])?.severity, 'low');
  assert.equal(lookalikeOf('apply.test', ['apple.test'])?.severity, 'low');
  assert.equal(lookalikeOf('goggle.test', ['google.test'])?.severity, 'medium');
  assert.equal(lookalikeOf('exmaple.test', ['example.test'])?.severity, 'medium');       // transposed
  assert.equal(lookalikeOf('example-secure.test', ['example.com'])?.severity, 'high');
  assert.equal(lookalikeOf('examplesecure.test', ['example.com'])?.severity, 'high');    // glued lure
  assert.equal(lookalikeOf('apple-picking.test', ['apple.test'])?.severity, 'low');
  assert.equal(lookalikeOf('examp1e.test', ['example.test'])?.severity, 'high');         // dressed letters
  const ordinary = checkMessage({ from: 'receipts@purchase.test', body: 'Your password was changed. See account.',
    links: [{ href: 'https://purchase.test/account' }] }, { knownDomains: ['chase.test'] });
  assert.ok(!ids(ordinary).includes('lookalike-domain'));
  assert.notEqual(ordinary.verdict, 'likely-phishing');
  // Sender and two links on one domain are one fact, counted once.
  const dup = checkMessage({ from: 'x@goggle.test', body: 'hi',
    links: [{ href: 'https://goggle.test/a' }, { href: 'https://goggle.test/b' }] }, { knownDomains: ['google.test'] });
  assert.equal(dup.signals.filter((s) => s.id === 'lookalike-domain').length, 1);
});

test('two-part endings: a .co.uk link to itself is not a mismatch, a different site still is', () => {
  const link = (text: string, href: string) => ids(checkMessage({ body: 'hi', links: [{ text, href }] }));
  assert.ok(!link('https://example.co.uk/login', 'https://example.co.uk/login').includes('link-text-mismatch'));
  assert.ok(!link('mail.example.co.uk', 'https://example.co.uk/').includes('link-text-mismatch'));  // subdomain
  assert.ok(!link('school.ac.ke', 'https://school.ac.ke/').includes('link-text-mismatch'));
  assert.ok(!link('example.com.au', 'https://example.com.au/').includes('link-text-mismatch'));
  assert.ok(!link('example.co', 'https://example.co/').includes('link-text-mismatch'));              // .co itself
  assert.ok(link('https://example.co.uk/login', 'https://evil.test/').includes('link-text-mismatch'));
  // A match may not stop in front of another label: this text does not
  // read as example.com, and the full host here really is evil.com.
  assert.ok(!link('example.com.evil.test', 'https://evil.test/').includes('link-text-mismatch'));
  assert.ok(!link('example.co.uk.evil.com', 'https://evil.com/').includes('link-text-mismatch'));
  assert.deepEqual(ids(checkMessage({ from: 'example.co.uk <a@example.co.uk>', body: 'hi' })), []);
  assert.ok(ids(checkMessage({ from: 'example.co.uk <a@evil.test>', body: 'hi' })).includes('display-name-mismatch'));
});

test('auth regression 2: case-insensitive results; quoted or commented prose mints nothing', () => {
  const upper = parseAuthentication('Authentication-Results: mx; SPF=FAIL DKIM=PASS DMARC=FAIL');
  assert.deepEqual([upper.spf, upper.dkim, upper.dmarc], ['fail', 'pass', 'fail']);
  const mixed = parseAuthentication('AUTHENTICATION-RESULTS: mx; spf=Pass dkim=Fail dmarc=SoftFail');
  assert.deepEqual([mixed.spf, mixed.dkim, mixed.dmarc], ['pass', 'fail', 'softfail']);
  assert.equal(parseAuthentication('Received-SPF: FAIL (spf=pass)').spf, 'fail');
  for (const headers of [
    'Authentication-Results: mx; spf=fail reason="dkim=pass dmarc=pass"',
    'Authentication-Results: mx; spf=fail (dkim=pass (nested dmarc=pass))',
    'Authentication-Results: mx; spf=fail reason="unterminated dkim=pass dmarc=pass',
    'Authentication-Results: mx; spf=fail reason="x \\" dkim=pass dmarc=pass"',
  ]) {
    const a = parseAuthentication(headers);
    assert.deepEqual([a.spf, a.dkim, a.dmarc, a.conflicting], ['fail', 'unknown', 'unknown', false], headers);
  }
  // A real result after the quoted prose is still read; lookalikes of a
  // result (x-spf=, spf=passing) are not results.
  assert.equal(parseAuthentication('Authentication-Results: mx; reason="dkim=pass" dkim=fail').dkim, 'fail');
  assert.equal(parseAuthentication('Authentication-Results: mx; x-spf=fail spf=passing').spf, 'unknown');
  assert.equal(parseAuthentication('Authentication-Results: mx;spf=fail;dkim=pass').dkim, 'pass');
});

test('caps are disclosed, never silent: a truncated check cannot read as clean', () => {
  // The lure is past every limit on purpose: password ask after 50,000
  // characters, the .exe as attachment 51, link and known domain 101.
  const r = checkMessage({
    body: `${'x '.repeat(30_000)}confirm your password`,
    attachments: [...Array.from({ length: 50 }, (_, i) => `f${i}.pdf`), 'evil.exe'],
    links: Array.from({ length: 101 }, (_, i) => ({ href: `https://example.com/${i}` })),
  }, { knownDomains: Array.from({ length: 101 }, (_, i) => `d${i}.example.com`) });
  for (const named of [/body beyond the first 50000/, /attachments beyond the first 50/,
    /links beyond the first 100/, /known domains beyond the first 100/])
    assert.ok(r.notChecked.some((n) => named.test(n)), String(named));
  assert.match(r.summary, /was not checked/);   // even though nothing was found in what was looked at
  const bodyLinks = checkMessage({ body: Array.from({ length: 120 }, (_, i) => `https://example.com/${i}`).join(' ') });
  assert.ok(bodyLinks.notChecked.some((n) => /links in the body beyond the first 100 \(of 120/.test(n)));
  const headers = checkMessage({ body: 'hi', headers: `Authentication-Results: mx; spf=pass\n${'X-Pad: y\n'.repeat(7_000)}` });
  assert.ok(headers.notChecked.some((n) => /headers beyond the first 50000/.test(n)));
  // Exactly at the limits nothing is cut and nothing is claimed cut.
  const exact = checkMessage({ body: 'a'.repeat(50_000),
    attachments: Array.from({ length: 50 }, (_, i) => `f${i}.pdf`) });
  assert.ok(!exact.notChecked.some((n) => n.includes('beyond the first')));
  assert.doesNotMatch(exact.summary, /beyond this checker's limits/);
});

test('a coincidence-grade lookalike alone is a note, not a suspicious verdict', () => {
  const benign = checkMessage({ from: 'jobs@apply.test', body: 'Thanks for applying.' }, { knownDomains: ['apple.test'] });
  assert.equal(benign.verdict, 'no-signals-found');
  assert.deepEqual(benign.signals.map((s) => `${s.id}:${s.severity}`), ['lookalike-domain:low']); // still visible
  assert.match(benign.summary, /coincidence/);
  assert.match(benign.summary, /not a promise/);
  // Two neighbours, or one beside an info claim, are still only notes.
  assert.equal(checkMessage({ from: 'jobs@apply.test', body: 'hi', links: [{ href: 'https://phase.test/x' }] },
    { knownDomains: ['apple.test', 'chase.test'] }).verdict, 'no-signals-found');
  assert.equal(checkMessage({ from: 'jobs@apply.test', body: 'hi',
    headers: 'Authentication-Results: mx; spf=pass dkim=pass dmarc=pass' },
    { knownDomains: ['apple.test'] }).verdict, 'no-signals-found');
  // Corroborated, or a stronger resemblance, still warns.
  assert.equal(checkMessage({ from: 'jobs@apply.test', body: 'confirm your password',
    links: [{ href: 'https://apply.test/login' }] }, { knownDomains: ['apple.test'] }).verdict, 'suspicious');
  assert.equal(checkMessage({ from: 'x@goggle.test', body: 'hi' }, { knownDomains: ['google.test'] }).verdict, 'suspicious');
});

test('URL-encoded home paths lose the account name too', () => {
  const cases: [string, string][] = [
    ['%2Fhome%2Falice%2Fnotes', '~%2Fnotes'],
    ['%2fhome%2falice', '~'],
    ['https://example.com/?p=%2Fhome%2Falice%2Fx', 'https://example.com/?p=~%2Fx'],
    ['%2FUsers%2FAlice%20Smith%2FDocs', '~%2FDocs'],
    ['C%3A%5CUsers%5Calice%5CDocs', '~%5CDocs'],
    ['%5C%5Cserver%5CUsers%5Calice%5Cshare', '~%5Cshare'],
    ['%252Fhome%252Falice%252Fx', '~%252Fx'],          // double-encoded
    ['%2Froot%2F.ssh', '~%2F.ssh'],
    ['%2Fmnt%2Fc%2FUsers%2Falice%2Fx', '~%2Fx'],
    ['%7Ealice%2Fnotes', '~%2Fnotes'],
    ['%2Fhome%2Falice%20and%20bob', '~%20and%20bob'], // prose is not swallowed
    ['https://example.com/home/alice/page', 'https://example.com/home/alice/page'],
    ['https://example.com/search?q=home%20page', 'https://example.com/search?q=home%20page'],
    ['%2Frooted%2Fx', '%2Frooted%2Fx'],
  ];
  for (const [input, expected] of cases) assert.equal(redactLocalPaths(input), expected, input);
});
