import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isLastNoteRequest,
  findLastEditedNote,
  lastNoteReply,
} from '../src/workspace/jarvis/voice/kevo-last-note';

describe('Kevo: Last note edited', () => {
  it('recognizes last note requests', () => {
    assert.equal(isLastNoteRequest('last note'), true);
    assert.equal(isLastNoteRequest('last note edited'), true);
    assert.equal(isLastNoteRequest('what was the last note I edited'), true);
    assert.equal(isLastNoteRequest('what is the last note'), true);
    assert.equal(isLastNoteRequest('what time is it'), false);
  });

  it('finds the latest note by updated time', () => {
    const notes = [
      { name: 'Old', updated: '2026-01-01T00:00:00Z' },
      { name: 'New', updated: '2026-12-01T00:00:00Z' },
    ];
    const last = findLastEditedNote(notes);
    assert.equal(last?.name, 'New');
  });

  it('reports empty when no notes', () => {
    assert.equal(lastNoteReply(null), 'You have no notes yet.');
    assert.equal(lastNoteReply(findLastEditedNote([])), 'You have no notes yet.');
  });

  it('reports the name', () => {
    assert.equal(lastNoteReply({ name: 'Packing' }), 'The last note you edited is Packing.');
  });
});
