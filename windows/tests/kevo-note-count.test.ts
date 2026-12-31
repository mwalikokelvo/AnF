import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isNoteCountRequest,
  noteCountReply,
} from '../src/workspace/jarvis/voice/kevo-note-count';

describe('Kevo: Note count', () => {
  it('recognizes note count requests', () => {
    assert.equal(isNoteCountRequest('how many notes do i have'), true);
    assert.equal(isNoteCountRequest('note count'), true);
    assert.equal(isNoteCountRequest('what is my note count'), true);
    assert.equal(isNoteCountRequest('what time is it'), false);
  });

  it('reports the count', () => {
    assert.equal(noteCountReply(5), 'You have 5 notes.');
    assert.equal(noteCountReply(1), 'You have 1 note.');
    assert.equal(noteCountReply(0), 'You have no notes yet.');
    assert.equal(noteCountReply(null), 'I could not read the note count.');
  });
});
