import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAMPLE_BANNER, localNotesSummary, noteDate, parseDue,
  pileItemsFromLocalNotes, recordsFromLocalNotes, scanLocalNotes,
  scanPileItems, type LocalNote,
} from '../src/workspace/local-notes.js';
import { detectForgotten, morningDigest } from '../src/workspace/watch-desk.js';
import { AppFlowyManager, isUntouchedExampleCard } from '../src/workspace/appflowy-workspace.js';
import { ChatwootInboxManager, EXAMPLE_CONVERSATIONS, isUntouchedExample } from '../src/workspace/chatwoot-inbox.js';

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

describe('seeded dashboard data removed', () => {
  test('support inbox starts empty; untouched examples recognised, edited ones kept', () => {
    assert.deepEqual(new ChatwootInboxManager().listConversations(), []);
    const seed = EXAMPLE_CONVERSATIONS[0];
    assert.equal(isUntouchedExample(structuredClone(seed)), true);
    const replied = structuredClone(seed);
    replied.messages.push({ id: 'm9', sender: 'agent', senderName: 'Me', text: 'Hi', timestamp: NOW });
    assert.equal(isUntouchedExample(replied), false);
    const retagged = structuredClone(seed);
    retagged.tags = ['mine'];
    assert.equal(isUntouchedExample(retagged), false);
    const renamed = structuredClone(seed);
    renamed.messages[0].senderName = 'Me';
    assert.equal(isUntouchedExample(renamed), false);
  });

  test('local board starts empty; untouched example cards recognised', () => {
    assert.deepEqual(new AppFlowyManager().getCards(), []);
    const seedCard = {
      id: 'card-1', title: 'Architect offline-first studio pipeline',
      description: 'Ensure all media processing stays private and local on device.',
      status: 'done' as const, priority: 'urgent' as const,
      tags: ['architecture', 'security'], dueDate: '2026-11-15',
      createdAt: 0, updatedAt: 0,
    };
    assert.equal(isUntouchedExampleCard(seedCard), true);
    // Any edit — description, priority, tags, due date — keeps the card.
    assert.equal(isUntouchedExampleCard({ ...seedCard, description: 'Mine' }), false);
    assert.equal(isUntouchedExampleCard({ ...seedCard, priority: 'low' }), false);
    assert.equal(isUntouchedExampleCard({ ...seedCard, tags: [] }), false);
    assert.equal(isUntouchedExampleCard({ ...seedCard, dueDate: '2027-01-01' }), false);
    assert.equal(isUntouchedExampleCard({ ...seedCard, title: 'My own card' }), false);
  });
});
