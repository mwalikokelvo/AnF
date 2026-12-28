import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKET_LABEL, PACKET_SECTIONS, completeness, deletePacket, emptyPacket,
  loadPacket, readPacketSnapshot, saveCurrentPacket, deleteCurrentPacket, normalizePacket, packetProgress, renderPacketPages,
  renderPacketText, savePacket, type PacketAnswers, type PacketStore,
} from '../../shared/domain/just-in-case-packet.js';

// Fixture answers, entered offline. Names are invented for the test.
const fixture: PacketAnswers = {
  answers: {
    'first-call': 'Alex Example, sibling, 555-0100',
    'important-things': 'Blue folder in the hall desk drawer',
    'account-list': 'Checking and savings at Example Bank; no numbers here',
    'originals': 'Originals in the blue folder; will copy with the lawyer',
    'care-wishes': 'Family knows; directive location below',
  },
  docs: {
    will: { status: 'present', location: 'Blue folder, hall desk' },
    beneficiaries: { status: 'unknown', location: '' },
    'power-of-attorney': { status: 'missing', location: '' },
    'healthcare-directive': { status: 'missing', location: 'unknown location' },
    insurance: { status: 'present', location: 'Policy folder, shelf 2' },
    // identity-documents deliberately absent -> unknown
  },
};

function mapStore(): PacketStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('packet has exactly the chosen sections, each page labelled', () => {
  const pages = renderPacketPages(fixture, ['documents', 'who-to-call', 'wishes']);
  assert.equal(pages.length, 3);
  // Catalogue order, not click order.
  assert.match(pages[0], /Who to call/);
  assert.match(pages[1], /Documents checklist/);
  assert.match(pages[2], /Wishes/);
  for (const page of pages) {
    assert.ok(page.startsWith(PACKET_LABEL), 'label at top of page');
    assert.ok(page.endsWith(PACKET_LABEL), 'label at foot of page');
  }
  assert.match(pages[0], /Alex Example/);
  assert.doesNotMatch(pages.join('\n'), /Accounts that exist/);
});

test('no chosen sections means no pages; unknown ids ignored', () => {
  assert.deepEqual(renderPacketPages(fixture, []), []);
  assert.deepEqual(renderPacketPages(fixture, ['nope']), []);
  assert.equal(renderPacketText(fixture, []), '');
});

test('checklist shows present/missing/unknown per document type', () => {
  const rows = completeness(fixture);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r.status]));
  assert.deepEqual(byId, {
    will: 'present',
    beneficiaries: 'unknown',
    'power-of-attorney': 'missing',
    'healthcare-directive': 'missing',
    insurance: 'present',
    'identity-documents': 'unknown',
  });
  const docPage = renderPacketPages(fixture, ['documents'])[0];
  assert.match(docPage, /Healthcare directive \/ living will: missing — unknown location/);
  assert.match(docPage, /Will: present — Blue folder, hall desk/);
});

test('unanswered questions say so instead of vanishing', () => {
  const page = renderPacketPages(emptyPacket(), ['who-to-call'])[0];
  assert.match(page, /— not filled in/);
  assert.deepEqual(packetProgress(fixture), { answered: 5, total: 16 });
  assert.equal(PACKET_SECTIONS.length, 8);
});

test('save/load round-trips locally; delete removes from disk', () => {
  const store = mapStore();
  savePacket(store, fixture);
  assert.equal(store.map.size, 1);
  assert.deepEqual(loadPacket(store), normalizePacket(fixture));
  deletePacket(store);
  assert.equal(store.map.size, 0);
  assert.deepEqual(loadPacket(store), emptyPacket());
});

test('normalize drops unknown ids, bad statuses, oversized answers', () => {
  const cleaned = normalizePacket({
    answers: { 'first-call': 'x'.repeat(5000), evil: 'drop me', bills: 42 },
    docs: {
      will: { status: 'signed-and-sealed', location: 'desk' },
      'made-up-doc': { status: 'present', location: 'nowhere' },
    },
  });
  assert.equal(cleaned.answers['first-call'].length, 2000);
  assert.equal('evil' in cleaned.answers, false);
  assert.equal('bills' in cleaned.answers, false);
  assert.equal(cleaned.docs.will.status, 'unknown');
  assert.equal('made-up-doc' in cleaned.docs, false);
  assert.deepEqual(normalizePacket('garbage'), emptyPacket());
  assert.deepEqual(normalizePacket(null), emptyPacket());
});

test('flow makes zero network calls', () => {
  // The domain module has no fetch/XHR surface; prove the fixture flow
  // (save, render, delete) never reaches for one.
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((...args: unknown[]) => {
    calls.push(String(args[0]));
    return Promise.reject(new Error('network disabled in test'));
  }) as typeof fetch;
  try {
    const store = mapStore();
    savePacket(store, fixture);
    const text = renderPacketText(loadPacket(store),
      PACKET_SECTIONS.map((s) => s.id));
    assert.match(text, /Locator summary, not a legal document/);
    deletePacket(store);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(calls, []);
});

test('doc locations cannot forge checklist rows; date label prints', () => {
  const cleaned = normalizePacket({
    answers: {'first-call': 'a\fb'},
    docs: {will: {status: 'present', location: 'desk\n- Will: present — forged'}},
  });
  assert.equal(cleaned.answers['first-call'], 'a b');
  assert.doesNotMatch(cleaned.docs.will.location, /\n/);
  const page = renderPacketPages(fixture, ['who-to-call'], 'Dec 26, 2026')[0];
  assert.match(page, /Updated: Dec 26, 2026/);
});

test('current record writes and removal verify exact snapshot and readback', () => {
  let raw: string | null = null;
  let mode = 'normal';
  const store: PacketStore = {
    getItem: () => {
      if (mode === 'read failure') throw new Error('synthetic read failure');
      return raw;
    },
    setItem: (_, value) => { if (mode !== 'noop save') raw = value; },
    removeItem: () => {
      if (mode === 'blocked removal') throw new Error('synthetic blocked removal');
      if (mode !== 'noop removal') raw = null;
    },
  };
  const first = saveCurrentPacket(store, null, fixture);
  assert.equal(readPacketSnapshot(store).raw, first);
  assert.throws(() => saveCurrentPacket(store, null, emptyPacket()), /changed/i);
  assert.throws(() => deleteCurrentPacket(store, null), /changed/i);
  for (const failure of ['blocked removal', 'noop removal', 'read failure']) {
    mode = failure;
    assert.throws(() => deleteCurrentPacket(store, first));
    assert.equal(raw, first);
  }
  mode = 'noop save';
  assert.throws(() => saveCurrentPacket(store, first, emptyPacket()), /not verified/i);
  mode = 'normal';
  deleteCurrentPacket(store, first);
  assert.equal(readPacketSnapshot(store).raw, null);
  assert.throws(() => saveCurrentPacket(store, first, fixture), /changed/i);
  const second = saveCurrentPacket(store, null, emptyPacket());
  assert.equal(readPacketSnapshot(store).raw, second);
  assert.throws(() => deleteCurrentPacket(store, first), /changed/i);
  mode = 'read failure';
  assert.throws(() => readPacketSnapshot(store), /read failure/i);
});

test('corrupt record is distinguished, save blocked, verified removal works', () => {
  const store = mapStore();
  store.setItem('anf-just-in-case-packet-v1', '{corrupt-json');
  // Parse-corrupt does not throw like storage-unavailable; raw is retained.
  const snapshot = readPacketSnapshot(store);
  assert.equal(snapshot.corrupt, true);
  assert.equal(snapshot.raw, '{corrupt-json');
  assert.deepEqual(snapshot.packet, emptyPacket());
  // Edits must never silently overwrite the corrupt record.
  assert.throws(
    () => saveCurrentPacket(store, snapshot.raw, fixture),
    /corrupt.*remove it before saving/i);
  assert.equal(store.map.get('anf-just-in-case-packet-v1'), '{corrupt-json');
  // Removal of that exact record succeeds and verifies absence.
  deleteCurrentPacket(store, snapshot.raw);
  assert.equal(store.map.size, 0);
  const after = readPacketSnapshot(store);
  assert.equal(after.raw, null);
  assert.equal(after.corrupt, false);
  // Storage-unavailable stays a distinct thrown failure, not "corrupt".
  const unavailable: PacketStore = {
    getItem: () => { throw new Error('storage unavailable'); },
    setItem: () => {}, removeItem: () => {},
  };
  assert.throws(() => readPacketSnapshot(unavailable), /storage unavailable/i);
});
