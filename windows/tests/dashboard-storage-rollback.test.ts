import test from 'node:test';
import assert from 'node:assert/strict';
import { AppFlowyManager } from '../src/workspace/appflowy-workspace.ts';
import { ChatwootInboxManager } from '../src/workspace/chatwoot-inbox.ts';

const boardKey = 'anf-appflowy-board';
const inboxKey = 'anf-chatwoot-inbox-data';
const card = { id: 'a', title: 'A', status: 'todo' as const, priority: 'low' as const, tags: [], createdAt: 1, updatedAt: 1 };
const thread = { id: 'a', contactName: 'Example', subject: 'A', status: 'open' as const, channel: 'reader-note' as const,
  createdAt: '2026-01-01', updatedAt: '2026-01-01', tags: [], messages: [] };
function fixture() {
  const data = new Map([[boardKey, JSON.stringify({ id: 'board', name: 'Local', cards: [card] })],
    [inboxKey, JSON.stringify([thread])]]);
  let reads = 0, writes = 0, refuseAt = -1, refuseWrite = false;
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key: string) { if (++reads === refuseAt) throw new Error('read refused'); return data.get(key) ?? null; },
    setItem(key: string, value: string) { ++writes; if (refuseWrite) throw new Error('write refused'); data.set(key, value); },
  }});
  return { data, failReadAfter: (n: number) => { refuseAt = reads + n; },
    failWrites: () => { refuseWrite = true; }, writes: () => writes,
    restore() { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else Reflect.deleteProperty(globalThis, 'localStorage'); } };
}
const newCard = () => ({title: 'B', status: 'todo' as const, priority: 'low' as const, tags: []});
const newThread = () => ({contactName: 'Example', subject: 'B', initialMessage: 'Hello'});
for (const [label, action] of [
  ['delete', (b: AppFlowyManager) => assert.equal(b.deleteCard('a'), false)],
  ['move', (b: AppFlowyManager) => assert.equal(b.moveCard('a', 'done'), false)],
  ['add', (b: AppFlowyManager) => assert.throws(() => b.addCard(newCard()))],
] as const) test('board freshness failure: ' + label + ' leaves visible snapshot and recovers', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), old = f.data.get(boardKey);
    f.failReadAfter(1); action(b);
    assert.deepEqual(b.getCards(), [card]);
    assert.equal(b.storageState, 'unreadable'); assert.equal(f.data.get(boardKey), old); assert.equal(f.writes(), 0);
    assert.equal(b.moveCard('a', 'review'), true); assert.equal(new AppFlowyManager().getCards()[0].status, 'review');
  } finally { f.restore(); }
});
for (const [label, action] of [
  ['delete', (i: ChatwootInboxManager) => assert.equal(i.deleteConversation('a'), false)],
  ['status', (i: ChatwootInboxManager) => assert.equal(i.updateStatus('a', 'resolved'), false)],
  ['reply', (i: ChatwootInboxManager) => assert.throws(() => i.replyToConversation('a', 'Local note'))],
  ['create', (i: ChatwootInboxManager) => assert.throws(() => i.createConversation(newThread()))],
] as const) test('inbox freshness failure: ' + label + ' leaves visible snapshot and recovers', () => {
  const f = fixture();
  try {
    const i = new ChatwootInboxManager(), old = f.data.get(inboxKey);
    f.failReadAfter(1); action(i);
    assert.deepEqual(i.listConversations(), [thread]); assert.equal(i.storageState, 'unreadable');
    assert.equal(f.data.get(inboxKey), old); assert.equal(f.writes(), 0);
    assert.equal(i.updateStatus('a', 'pending'), true); assert.equal(new ChatwootInboxManager().getConversation('a')?.status, 'pending');
  } finally { f.restore(); }
});
test('healthy changed payload adopts both other managers’ rows and never rolls them back', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), i = new ChatwootInboxManager();
    const latestB = new AppFlowyManager(), latestI = new ChatwootInboxManager();
    latestB.addCard(newCard()); latestI.createConversation(newThread());
    assert.equal(b.deleteCard('a'), false); assert.equal(i.deleteConversation('a'), false);
    assert.deepEqual(b.getCards(), latestB.getCards()); assert.deepEqual(i.listConversations(), new ChatwootInboxManager().listConversations());
    assert.equal(f.writes(), 2);
    assert.equal(b.moveCard('a', 'done'), true); assert.equal(i.updateStatus('a','resolved'), true);
    assert.equal(new AppFlowyManager().getCards().length, 2); assert.equal(new ChatwootInboxManager().listConversations().length, 2);
  } finally { f.restore(); }
});
test('changed payload then failed adoption read preserves old visible rows, recovery adopts latest', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), i = new ChatwootInboxManager();
    new AppFlowyManager().addCard(newCard()); new ChatwootInboxManager().createConversation(newThread());
    f.failReadAfter(2); assert.equal(b.deleteCard('a'), false); assert.deepEqual(b.getCards(), [card]);
    f.failReadAfter(2); assert.equal(i.deleteConversation('a'), false); assert.deepEqual(i.listConversations(), [thread]);
    assert.equal(f.writes(), 2); assert.equal(b.retryLoad(), true); assert.equal(i.retryLoad(), true);
    assert.equal(b.getCards().length, 2); assert.equal(i.listConversations().length, 2);
  } finally { f.restore(); }
});
test('corrupt changed payload keeps last known rows and never overwrites bytes', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), i = new ChatwootInboxManager();
    f.data.set(boardKey, '{'); f.data.set(inboxKey, '[');
    assert.equal(b.deleteCard('a'), false); assert.equal(i.deleteConversation('a'), false);
    assert.deepEqual(b.getCards(), [card]); assert.deepEqual(i.listConversations(), [thread]);
    assert.equal(b.retryLoad(), false); assert.equal(i.retryLoad(), false);
    assert.equal(f.data.get(boardKey), '{'); assert.equal(f.data.get(inboxKey), '['); assert.equal(f.writes(), 0);
  } finally { f.restore(); }
});
test('write refusal preserves previous visible and durable rows', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), i = new ChatwootInboxManager();
    f.failWrites(); assert.equal(b.deleteCard('a'), false); assert.equal(i.deleteConversation('a'), false);
    assert.deepEqual(b.getCards(), [card]); assert.deepEqual(i.listConversations(), [thread]);
    assert.deepEqual(new AppFlowyManager().getCards(), [card]); assert.deepEqual(new ChatwootInboxManager().listConversations(), [thread]);
  } finally { f.restore(); }
});
test('unavailable storage during recovery is not empty session-only data', () => {
  const f = fixture();
  try {
    const b = new AppFlowyManager(), i = new ChatwootInboxManager();
    f.failReadAfter(1); assert.equal(b.deleteCard('a'), false);
    f.failReadAfter(1); assert.equal(i.deleteConversation('a'), false);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
    assert.equal(b.retryLoad(), false); assert.equal(i.retryLoad(), false);
    assert.deepEqual(b.getCards(), [card]); assert.deepEqual(i.listConversations(), [thread]);
    assert.equal(b.storageState, 'unreadable'); assert.equal(i.storageState, 'unreadable');
  } finally { f.restore(); }
});
