import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAMPLE_BANNER, localNotesSummary, noteDate, parseDue,
  pileItemsFromLocalNotes, recordsFromLocalNotes, scanLocalNotes,
  scanPileItems, type LocalNote,
} from '../src/workspace/local-notes.js';
import { detectForgotten, morningDigest } from '../src/workspace/watch-desk.js';
import { AppFlowyManager, matchesExampleCard } from '../src/workspace/appflowy-workspace.js';
import { ChatwootInboxManager, EXAMPLE_CONVERSATIONS, matchesExampleConversation } from '../src/workspace/chatwoot-inbox.js';

const NOW = '2026-12-26T08:00:00Z';
const notes: LocalNote[] = [
  {
    id: 'n1', name: 'Daily · 2026-12-20',
    draft: [
      '# Log',
      '- [ ] Send the price list due 2026-12-22',
      '- [x] Done thing due 2026-12-21',
      '- [ ] Water the plants',
      'I promised to send the hall photos.',
      'Waiting for a reply from the venue.',
      'Reply to the course question.',
      'Invoice $250.00 due 2026-12-24',
      '```',
      '- [ ] Example in a fence due 2026-12-01',
      'I promised a fenced thing.',
      '```',
    ].join('\n'),
    sources: [{ name: 'Hall contract.pdf' }],
  },
  { id: 'n2', name: 'Project', draft: '- [ ] Decide the date tomorrow\nMeeting with Sam 2026-12-27' },
];

describe('local notes records (real, passed in)', () => {
  test('records come only from the notes’ own words; done and fenced lines excluded', () => {
    const records = recordsFromLocalNotes(notes, NOW);
    const titles = records.map((r) => r.title).join('\n');
    assert.match(titles, /Send the price list/);
    assert.ok(!titles.includes('Done thing'));
    assert.ok(!titles.includes('fence'));
    assert.ok(!titles.includes('fenced'));
    for (const r of records) {
      assert.equal(r.connectorId, 'local-notes');
      assert.ok(['Daily · 2026-12-20', 'Project'].includes(r.party), r.party);
    }
    const invoice = records.find((r) => r.kind === 'invoice')!;
    assert.equal(invoice.amountCents, 25000);
    assert.equal(invoice.dueAt, '2026-12-24T00:00:00Z');
  });

  test('ages come from the daily-log date only; undated notes are not aged by guess', () => {
    assert.equal(noteDate('Daily · 2026-12-20'), '2026-12-20');
    assert.equal(noteDate('Project'), null);
    assert.equal(parseDue('due tomorrow', null), undefined);
    assert.equal(parseDue('due tomorrow', '2026-12-20'), '2026-12-21T00:00:00Z');
    assert.equal(parseDue('due 2026-02-31', null), undefined);
    const records = recordsFromLocalNotes(notes, NOW);
    const undated = records.filter((r) => r.party === 'Project');
    assert.ok(undated.every((r) => r.updatedAt === NOW));
    // Digest over real records flags the overdue task and the promise.
    const findings = detectForgotten(records, NOW);
    const kinds = new Set(findings.map((f) => f.kind));
    assert.ok(kinds.has('overdue-follow-up'));
    assert.ok(kinds.has('open-promise'));
    assert.ok(kinds.has('overdue-payment'));
    const digest = morningDigest(findings, 7, 0);
    assert.match(digest.partialNote!, /0 of \d+ connectors connected/);
  });

  test('empty notes stay empty; summary counts only what was passed in', () => {
    assert.deepEqual(recordsFromLocalNotes([], NOW), []);
    assert.deepEqual(pileItemsFromLocalNotes([]), []);
    const summary = localNotesSummary([], []).join('\n');
    assert.match(summary, /Scanned 0 of your local note/);
    assert.match(summary, /Nothing is shown in their place/);
    const real = localNotesSummary(notes, recordsFromLocalNotes(notes, NOW)).join('\n');
    assert.match(real, /Scanned 2 of your local note/);
    assert.match(real, /Attached sources named on them: 1/);
    assert.match(real, /2026-12-20 to 2026-12-20/);
  });

  test('date-only deadlines are not overdue during their due day', () => {
    const dueToday: LocalNote[] = [{ id: 'd1', name: 'Project', draft: '- [ ] Submit report due 2026-12-26' }];
    const records = recordsFromLocalNotes(dueToday, NOW);
    assert.equal(records[0].dueDateOnly, true);
    assert.deepEqual(detectForgotten(records, NOW), []);
    const tomorrow = detectForgotten(records, '2026-12-27T08:00:00Z');
    assert.equal(tomorrow[0]?.kind, 'overdue-follow-up');
    assert.match(tomorrow[0].why, /1 day\(s\) overdue/);
  });

  test('record identity survives lines inserted above it', () => {
    const before = recordsFromLocalNotes(
      [{ id: 's1', name: 'Project', draft: '- [ ] Pay the hall due 2026-12-20' }], NOW);
    const after = recordsFromLocalNotes(
      [{ id: 's1', name: 'Project', draft: 'New line one\nNew line two\n- [ ] Pay the hall due 2026-12-20' }], NOW);
    assert.equal(after[0].id, before[0].id);
    // Suppression bound to that id still hits the same task, not another.
    assert.deepEqual(detectForgotten(after, NOW, undefined, [before[0].id]), []);
  });

  test('record cap reports coverage and keeps the urgent late record', () => {
    const many: LocalNote[] = [
      { id: 'm1', name: 'Project', draft: Array.from({ length: 205 }, (_, i) => `- [ ] Ordinary task ${i}`).join('\n') },
      { id: 'm2', name: 'Project', draft: '- [ ] Urgent overdue due 2026-12-01' },
    ];
    const scan = scanLocalNotes(many, NOW);
    assert.equal(scan.totalFound, 206);
    assert.equal(scan.truncated, true);
    assert.equal(scan.items.length, 200);
    assert.ok(scan.items.some((r) => r.title.includes('Urgent overdue')));
    assert.ok(detectForgotten(scan.items, NOW).some((f) => f.title.includes('Urgent overdue')));
    const pile = scanPileItems(many);
    assert.equal(pile.truncated, true);
    assert.ok(pile.items.some((i) => i.title.includes('Urgent overdue')));
  });

  test('pile items are the open tasks and waiting lines, sourced to their note', () => {
    const items = pileItemsFromLocalNotes(notes);
    assert.ok(items.length >= 4);
    assert.ok(items.every((i) => i.source.startsWith('Your note')));
    assert.ok(!items.some((i) => i.title.includes('Done thing')));
    assert.match(EXAMPLE_BANNER, /Example data — not connected/);
  });
});

describe('legacy example-matching records: preserved and labelled, never auto-deleted', () => {
  // Synthetic storage only; no real records are touched.
  const withStorage = (initial: Record<string, string>, fn: (store: Map<string, string>) => void) => {
    const store = new Map(Object.entries(initial));
    const g = globalThis as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    };
    try { fn(store); } finally {
      if (prev === undefined) delete g.localStorage; else g.localStorage = prev;
    }
  };

  test('support inbox: fresh empty; exact-match legacy thread survives unrelated save/reopen, edit/revert and status move/back', () => {
    const seed = EXAMPLE_CONVERSATIONS[0];
    assert.equal(matchesExampleConversation(structuredClone(seed)), true);
    const replied = structuredClone(seed);
    replied.messages.push({ id: 'm9', sender: 'agent', senderName: 'Me', text: 'Hi', timestamp: NOW });
    assert.equal(matchesExampleConversation(replied), false);
    const retagged = structuredClone(seed);
    retagged.tags = ['mine'];
    assert.equal(matchesExampleConversation(retagged), false);

    withStorage({}, (store) => {
      assert.deepEqual(new ChatwootInboxManager().listConversations(), []);
      assert.equal(store.has('anf-chatwoot-inbox-data'), false, 'fresh install seeds nothing');
    });

    // Stored record edited then returned to its original fields: it
    // matches the example exactly, so provenance is ambiguous.
    const reverted = structuredClone(seed);
    reverted.subject = 'Mine for a while';
    reverted.tags = ['mine'];
    reverted.subject = seed.subject;
    reverted.tags = [...seed.tags];
    assert.equal(matchesExampleConversation(reverted), true);

    withStorage({ 'anf-chatwoot-inbox-data': JSON.stringify([reverted]) }, () => {
      const mgr = new ChatwootInboxManager();
      assert.deepEqual(mgr.listConversations().map((c) => c.id), ['cw-101'], 'exact match is preserved, not filtered on load');
      assert.match(mgr.exportToMarkdown('cw-101'), /Matches an example thread from an older build — kept, not deleted/);
      // Unrelated save must not overwrite storage without it.
      mgr.createConversation({ contactName: 'Synthetic Person', subject: 'Unrelated synthetic', initialMessage: 'Hello' });
      const reopened = new ChatwootInboxManager();
      assert.ok(reopened.getConversation('cw-101'), 'survives unrelated save + reopen');
      assert.equal(reopened.listConversations().length, 2);
      // Status move and back, then another unrelated save/reopen.
      reopened.updateStatus('cw-101', 'resolved');
      reopened.updateStatus('cw-101', 'open');
      reopened.createConversation({ contactName: 'Synthetic Two', subject: 'Another unrelated', initialMessage: 'Hi' });
      const again = new ChatwootInboxManager();
      assert.ok(again.getConversation('cw-101'), 'survives status move/back + unrelated save + reopen');
      // Only the user's explicit delete removes it.
      assert.equal(again.deleteConversation('cw-101'), true);
      assert.equal(again.deleteConversation('cw-101'), false);
      assert.equal(new ChatwootInboxManager().getConversation('cw-101'), undefined);
      assert.equal(new ChatwootInboxManager().listConversations().length, 2, 'unrelated threads remain');
    });
  });

  test('local board: fresh empty; exact-match legacy card survives unrelated save/reopen, edit/revert and move/back', () => {
    const seedCard = {
      id: 'card-1', title: 'Architect offline-first studio pipeline',
      description: 'Ensure all media processing stays private and local on device.',
      status: 'done' as const, priority: 'urgent' as const,
      tags: ['architecture', 'security'], dueDate: '2026-11-15',
      createdAt: 1000, updatedAt: 1000,
    };
    assert.equal(matchesExampleCard(seedCard), true);
    assert.equal(matchesExampleCard({ ...seedCard, description: 'Mine' }), false);
    assert.equal(matchesExampleCard({ ...seedCard, priority: 'low' }), false);
    assert.equal(matchesExampleCard({ ...seedCard, tags: [] }), false);
    assert.equal(matchesExampleCard({ ...seedCard, dueDate: '2027-01-01' }), false);
    assert.equal(matchesExampleCard({ ...seedCard, title: 'My own card' }), false);

    withStorage({}, (store) => {
      assert.deepEqual(new AppFlowyManager().getCards(), []);
      assert.equal(store.has('anf-appflowy-board'), false, 'fresh install seeds nothing');
    });

    const db = { id: 'appflowy-default', name: 'Project Workspace', cards: [seedCard] };
    withStorage({ 'anf-appflowy-board': JSON.stringify(db) }, () => {
      const mgr = new AppFlowyManager();
      assert.deepEqual(mgr.getCards().map((c) => c.id), ['card-1'], 'exact match is preserved, not filtered on load');
      assert.match(mgr.exportMarkdownTable(), /matches an example card from an older build — kept, not deleted/);
      // Unrelated save must not overwrite storage without it.
      mgr.addCard({ title: 'Unrelated synthetic card', status: 'todo', priority: 'medium', tags: [] });
      const reopened = new AppFlowyManager();
      assert.ok(reopened.getCards().some((c) => c.id === 'card-1'), 'survives unrelated save + reopen');
      // Edit and revert (updatedAt changes; content matches again),
      // then move and move back: still ambiguous, still preserved.
      reopened.updateCard('card-1', { description: 'Mine for a while' });
      reopened.updateCard('card-1', { description: seedCard.description });
      reopened.moveCard('card-1', 'todo');
      reopened.moveCard('card-1', 'done');
      const edited = reopened.getCards().find((c) => c.id === 'card-1')!;
      assert.equal(matchesExampleCard(edited), true, 'edit/revert + move/back still matches: label only, never delete');
      reopened.addCard({ title: 'Second unrelated synthetic', status: 'todo', priority: 'low', tags: [] });
      const again = new AppFlowyManager();
      assert.ok(again.getCards().some((c) => c.id === 'card-1'), 'survives edit/revert + move/back + unrelated save + reopen');
      assert.equal(again.getCards().length, 3);
      // Only the user's explicit delete removes it.
      assert.equal(again.deleteCard('card-1'), true);
      assert.ok(!new AppFlowyManager().getCards().some((c) => c.id === 'card-1'));
      assert.equal(new AppFlowyManager().getCards().length, 2, 'unrelated cards remain');
    });
  });
});

describe('storage receipts: failed reads/writes never claim success or overwrite', () => {
  // Synthetic storage only; no real records are touched.
  const install = (storage: unknown) => {
    const g = globalThis as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = storage;
    return () => { if (prev === undefined) delete g.localStorage; else g.localStorage = prev; };
  };
  const mineThread = () => {
    const t = structuredClone(EXAMPLE_CONVERSATIONS[1]);
    t.id = 'cw-999';
    t.subject = 'Synthetic mine';
    return t;
  };
  const mineCard = {
    id: 'card-999', title: 'Synthetic mine', description: 'Mine.',
    status: 'todo' as const, priority: 'low' as const, tags: [] as string[],
    createdAt: 2000, updatedAt: 2000,
  };

  test('inbox: write refusal rolls back delete/status/reply/create; reopening keeps both threads', () => {
    const store = new Map([['anf-chatwoot-inbox-data', JSON.stringify([EXAMPLE_CONVERSATIONS[0], mineThread()])]]);
    const rawBefore = store.get('anf-chatwoot-inbox-data');
    let refuseWrites = true;
    const restore = install({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { if (refuseWrites) throw new Error('quota'); store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    try {
      const mgr = new ChatwootInboxManager();
      assert.equal(mgr.storageState, 'ready');
      assert.equal(mgr.listConversations().length, 2);
      assert.equal(mgr.deleteConversation('cw-101'), false, 'delete must not claim success when the write is refused');
      assert.equal(mgr.listConversations().length, 2, 'thread stays visible');
      assert.equal(mgr.updateStatus('cw-999', 'open'), false);
      assert.equal(mgr.getConversation('cw-999')?.status, 'resolved', 'status rolls back');
      assert.throws(() => mgr.replyToConversation('cw-999', 'Synthetic reply'), /could not be saved/);
      assert.equal(mgr.getConversation('cw-999')?.messages.length, 2, 'reply rolls back');
      assert.throws(
        () => mgr.createConversation({ contactName: 'Synthetic', subject: 'Nope', initialMessage: 'Hi' }),
        /could not be saved/);
      assert.equal(mgr.listConversations().length, 2, 'create rolls back');
      assert.equal(store.get('anf-chatwoot-inbox-data'), rawBefore, 'stored data untouched');
      assert.equal(new ChatwootInboxManager().listConversations().length, 2, 'reopen restores nothing false');
      refuseWrites = false;
      assert.equal(mgr.deleteConversation('cw-101'), true, 'delete succeeds once writes work');
      assert.deepEqual(new ChatwootInboxManager().listConversations().map((c) => c.id), ['cw-999']);
    } finally { restore(); }
  });

  test('inbox: failed read is not empty — writes blocked until a read succeeds, then records survive', () => {
    const store = new Map([['anf-chatwoot-inbox-data', JSON.stringify([EXAMPLE_CONVERSATIONS[0], mineThread()])]]);
    const rawBefore = store.get('anf-chatwoot-inbox-data');
    let refuseReads = true;
    const restore = install({
      getItem: (k: string) => { if (refuseReads) throw new Error('denied'); return store.get(k) ?? null; },
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    try {
      const mgr = new ChatwootInboxManager();
      assert.equal(mgr.storageState, 'unreadable');
      assert.throws(
        () => mgr.createConversation({ contactName: 'Synthetic', subject: 'Nope', initialMessage: 'Hi' }),
        /could not be read/);
      assert.equal(mgr.deleteConversation('cw-101'), false);
      assert.equal(store.get('anf-chatwoot-inbox-data'), rawBefore, 'unread records are never overwritten');
      refuseReads = false;
      const created = mgr.createConversation({ contactName: 'Synthetic', subject: 'After recovery', initialMessage: 'Hi' });
      const reopened = new ChatwootInboxManager();
      assert.equal(reopened.listConversations().length, 3, 'recovered read preserves both stored threads');
      assert.ok(reopened.getConversation('cw-101'));
      assert.ok(reopened.getConversation(created.id));
    } finally { restore(); }
  });

  test('inbox: corrupt stored data stays blocked and byte-identical', () => {
    const store = new Map([['anf-chatwoot-inbox-data', '{broken synthetic']]);
    const restore = install({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    try {
      const mgr = new ChatwootInboxManager();
      assert.equal(mgr.storageState, 'unreadable');
      assert.throws(
        () => mgr.createConversation({ contactName: 'Synthetic', subject: 'Nope', initialMessage: 'Hi' }),
        /could not be read/);
      assert.equal(store.get('anf-chatwoot-inbox-data'), '{broken synthetic');
    } finally { restore(); }
  });

  test('board: write refusal rolls back delete/move/update/add; reopening keeps both cards', () => {
    const db = { id: 'appflowy-default', name: 'Project Workspace', cards: [mineCard, { ...mineCard, id: 'card-1000', title: 'Second synthetic' }] };
    const store = new Map([['anf-appflowy-board', JSON.stringify(db)]]);
    const rawBefore = store.get('anf-appflowy-board');
    let refuseWrites = true;
    const restore = install({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { if (refuseWrites) throw new Error('quota'); store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    try {
      const mgr = new AppFlowyManager();
      assert.equal(mgr.storageState, 'ready');
      assert.equal(mgr.deleteCard('card-999'), false, 'delete must not claim success when the write is refused');
      assert.equal(mgr.getCards().length, 2, 'card stays visible');
      assert.equal(mgr.moveCard('card-999', 'done'), false);
      assert.equal(mgr.getCards().find((c) => c.id === 'card-999')?.status, 'todo', 'move rolls back');
      assert.equal(mgr.updateCard('card-999', { title: 'Changed' }), false);
      assert.equal(mgr.getCards().find((c) => c.id === 'card-999')?.title, 'Synthetic mine', 'update rolls back');
      assert.throws(
        () => mgr.addCard({ title: 'Nope', status: 'todo', priority: 'low', tags: [] }),
        /could not be saved/);
      assert.equal(mgr.getCards().length, 2, 'add rolls back');
      assert.equal(mgr.save(), false);
      assert.equal(store.get('anf-appflowy-board'), rawBefore, 'stored data untouched');
      assert.equal(new AppFlowyManager().getCards().length, 2, 'reopen restores nothing false');
      refuseWrites = false;
      assert.equal(mgr.deleteCard('card-999'), true, 'delete succeeds once writes work');
      assert.deepEqual(new AppFlowyManager().getCards().map((c) => c.id), ['card-1000']);
    } finally { restore(); }
  });

  test('board: failed read is not empty — writes blocked until a read succeeds, then cards survive', () => {
    const db = { id: 'appflowy-default', name: 'Project Workspace', cards: [mineCard, { ...mineCard, id: 'card-1000', title: 'Second synthetic' }] };
    const store = new Map([['anf-appflowy-board', JSON.stringify(db)]]);
    const rawBefore = store.get('anf-appflowy-board');
    let refuseReads = true;
    const restore = install({
      getItem: (k: string) => { if (refuseReads) throw new Error('denied'); return store.get(k) ?? null; },
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    try {
      const mgr = new AppFlowyManager();
      assert.equal(mgr.storageState, 'unreadable');
      assert.throws(
        () => mgr.addCard({ title: 'Nope', status: 'todo', priority: 'low', tags: [] }),
        /could not be read/);
      assert.equal(mgr.deleteCard('card-999'), false);
      assert.equal(mgr.save(), false, 'save never overwrites unread data');
      assert.equal(store.get('anf-appflowy-board'), rawBefore, 'unread cards are never overwritten');
      refuseReads = false;
      mgr.addCard({ title: 'After recovery', status: 'todo', priority: 'low', tags: [] });
      const reopened = new AppFlowyManager();
      assert.equal(reopened.getCards().length, 3, 'recovered read preserves both stored cards');
      assert.ok(reopened.getCards().some((c) => c.id === 'card-999'));
    } finally { restore(); }
  });

  test('board: corrupt or unknown-shape stored data stays blocked and byte-identical', () => {
    for (const raw of ['{broken synthetic', JSON.stringify({ cards: 'nope' }), JSON.stringify({ cards: [null] })]) {
      const store = new Map([['anf-appflowy-board', raw]]);
      const restore = install({
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
      });
      try {
        const mgr = new AppFlowyManager();
        assert.equal(mgr.storageState, 'unreadable');
        assert.throws(
          () => mgr.addCard({ title: 'Nope', status: 'todo', priority: 'low', tags: [] }),
          /could not be read/);
        assert.equal(store.get('anf-appflowy-board'), raw);
      } finally { restore(); }
    }
  });
});

describe('remaining fake/data-loss/privacy blockers', () => {
  test('multiple unlabelled dates are not guessed as a deadline; labelled due wins', () => {
    assert.equal(parseDue('Invoice dated 2026-01-01, amount due', null), undefined);
    assert.equal(parseDue('Created 2026-01-01, due 2026-02-02', null), '2026-02-02T00:00:00Z');
    assert.equal(parseDue('Meeting 2026-02-02', null), '2026-02-02T00:00:00Z');
  });

  test('credential-looking note text is redacted from records and pile items', () => {
    const secretNotes: LocalNote[] = [{
      id: 'sec1', name: 'Project',
      draft: '- [ ] Rotate api_key=supersecretvalue due 2026-12-20\nI promised to send password=hunter2secret',
    }];
    const records = recordsFromLocalNotes(secretNotes, NOW);
    assert.ok(!JSON.stringify(records).includes('supersecretvalue'));
    assert.ok(!JSON.stringify(records).includes('hunter2secret'));
    assert.ok(!JSON.stringify(pileItemsFromLocalNotes(secretNotes)).includes('supersecretvalue'));
  });

  test('undated records are named unaged, not silently cleared', () => {
    const undated: LocalNote[] = [{ id: 'u1', name: 'Project', draft: 'I promised to send the photos.' }];
    const records = recordsFromLocalNotes(undated, NOW);
    assert.equal(records[0].ageKnown, false);
    assert.deepEqual(detectForgotten(records, NOW), []);
    const summary = localNotesSummary(undated, records).join('\n');
    assert.match(summary, /cannot be aged/);
    assert.match(summary, /source text was not scanned/);
  });

  test('stale board/inbox manager cannot overwrite a newer save from elsewhere', () => {
    const store = new Map<string, string>();
    const g = globalThis as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    };
    try {
      const boardA = new AppFlowyManager();
      const boardB = new AppFlowyManager();
      boardA.addCard({ title: 'From A', status: 'todo', priority: 'low', tags: [] });
      assert.throws(
        () => boardB.addCard({ title: 'From stale B', status: 'todo', priority: 'low', tags: [] }),
        /changed elsewhere/);
      assert.deepEqual(new AppFlowyManager().getCards().map((c) => c.title), ['From A'],
        'newer card survives; stale write refused and stored board adopted');

      const inboxA = new ChatwootInboxManager();
      const inboxB = new ChatwootInboxManager();
      inboxA.createConversation({ contactName: 'A', subject: 'From A', initialMessage: 'hi' });
      assert.throws(
        () => inboxB.createConversation({ contactName: 'B', subject: 'From stale B', initialMessage: 'hi' }),
        /changed elsewhere/);
      assert.deepEqual(new ChatwootInboxManager().listConversations().map((c) => c.subject), ['From A']);
    } finally {
      if (prev === undefined) delete g.localStorage; else g.localStorage = prev;
    }
  });

  test('unknown card/thread status is unreadable and preserved, never hidden', () => {
    const store = new Map<string, string>([
      ['anf-appflowy-board', JSON.stringify({ id: 'x', name: 'x', cards: [{
        id: 'card-x', title: 'Odd', status: 'doing', priority: 'low', tags: [],
        createdAt: 1, updatedAt: 1,
      }] })],
      ['anf-chatwoot-inbox-data', JSON.stringify([{
        ...structuredClone(EXAMPLE_CONVERSATIONS[0]), status: 'waiting',
      }])],
    ]);
    const g = globalThis as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    };
    try {
      const boardRaw = store.get('anf-appflowy-board');
      const board = new AppFlowyManager();
      assert.equal(board.storageState, 'unreadable');
      assert.equal(board.deleteCard('card-x'), false);
      assert.equal(store.get('anf-appflowy-board'), boardRaw);
      const inboxRaw = store.get('anf-chatwoot-inbox-data');
      const inbox = new ChatwootInboxManager();
      assert.equal(inbox.storageState, 'unreadable');
      assert.equal(inbox.deleteConversation('cw-101'), false);
      assert.equal(store.get('anf-chatwoot-inbox-data'), inboxRaw);
    } finally {
      if (prev === undefined) delete g.localStorage; else g.localStorage = prev;
    }
  });
});
