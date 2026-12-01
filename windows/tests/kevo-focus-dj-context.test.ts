/**
 * Tests for focus session, local mood DJ, and workspace context snapshot.
 * Grok research branch 2026-12 — three new Kevo capabilities.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFocusStart,
  isFocusStatusRequest,
  isFocusCancelRequest,
  parseFocusExtend,
  startFocusSession,
  getFocusSession,
  cancelFocusSession,
  extendFocusSession,
  formatFocusStatus,
  formatFocusStarted,
  _resetFocusSessionForTests,
} from '../src/workspace/jarvis/voice/kevo-focus-session';
import {
  parseMoodDjRequest,
  buildMoodQueue,
  formatMoodQueueReply,
  type LocalTrack,
} from '../src/workspace/jarvis/voice/kevo-local-dj';
import {
  isContextSnapshotRequest,
  formatContextSnapshot,
} from '../src/workspace/jarvis/voice/kevo-context-snapshot';

describe('kevo-focus-session', () => {
  it('parses start requests with optional duration', () => {
    assert.deepEqual(parseFocusStart('start a focus session'), { minutes: 25, label: 'pomodoro' });
    assert.deepEqual(parseFocusStart('focus for 40 minutes'), { minutes: 40, label: 'focus' });
    assert.deepEqual(parseFocusStart('pomodoro 15'), { minutes: 15, label: 'focus' });
    assert.equal(parseFocusStart('tell me a joke'), null);
  });

  it('starts, reports status, extends and cancels', () => {
    _resetFocusSessionForTests();
    const now = 1_000_000;
    const session = startFocusSession(25, 'pomodoro', now);
    assert.equal(session.minutes, 25);
    assert.match(formatFocusStarted(session), /25 minutes/);
    assert.match(formatFocusStatus(getFocusSession(now + 5 * 60_000), now + 5 * 60_000), /20 minute/);
    const extended = extendFocusSession(5, now + 5 * 60_000);
    assert.ok(extended);
    assert.equal(extended!.minutes, 30);
    assert.equal(cancelFocusSession(), true);
    assert.equal(getFocusSession(), null);
    assert.match(formatFocusStatus(null), /No focus session/);
  });

  it('matches status and cancel phrases', () => {
    assert.equal(isFocusStatusRequest('how much focus time left'), true);
    assert.equal(isFocusCancelRequest('cancel focus session'), true);
    assert.equal(parseFocusExtend('extend focus by 10 minutes'), 10);
  });
});

describe('kevo-local-dj', () => {
  const library: LocalTrack[] = [
    { title: 'LoFi Study', artist: 'A', tags: ['lofi', 'chill'], energy: 0.2 },
    { title: 'Gym Banger', artist: 'B', tags: ['workout', 'edm'], energy: 0.95 },
    { title: 'Evening Jazz', artist: 'C', tags: ['jazz', 'evening'], energy: 0.3 },
    { title: 'Happy Pop', artist: 'D', tags: ['pop', 'happy'], energy: 0.7 },
  ];

  it('parses mood requests', () => {
    assert.equal(parseMoodDjRequest('play some chill music'), 'chill');
    assert.equal(parseMoodDjRequest('dj evening tracks'), 'evening');
    assert.equal(parseMoodDjRequest('shuffle upbeat from my library'), 'upbeat');
    assert.equal(parseMoodDjRequest('what time is it'), null);
  });

  it('builds a non-empty mood queue from the local library', () => {
    const chill = buildMoodQueue(library, 'chill', 3);
    assert.ok(chill.length >= 1);
    const empty = buildMoodQueue([], 'chill');
    assert.equal(empty.length, 0);
    assert.match(formatMoodQueueReply('chill', chill), /Queued/);
    assert.match(formatMoodQueueReply('chill', []), /empty/);
  });
});

describe('kevo-context-snapshot', () => {
  it('matches snapshot phrases', () => {
    assert.equal(isContextSnapshotRequest('what am i working on'), true);
    assert.equal(isContextSnapshotRequest("what's on my desk"), true);
    assert.equal(isContextSnapshotRequest('tell me a joke'), false);
  });

  it('formats a useful spoken summary', () => {
    const reply = formatContextSnapshot({
      view: 'Music Hub',
      openDocuments: ['Architecture notes', 'Canon Law outline'],
      currentTrack: { title: 'LoFi Study', artist: 'A' },
      focusActive: true,
      focusMinutesLeft: 12,
      pendingReminders: 2,
    });
    assert.match(reply, /Music Hub/);
    assert.match(reply, /Architecture notes/);
    assert.match(reply, /LoFi Study/);
    assert.match(reply, /12 minute/);
    assert.match(reply, /2 pending/);
    assert.match(formatContextSnapshot({}), /quiet/);
  });
});
