import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapSyllabus, approveProposal, rejectProposal, undoDecision,
  setProposalDate, approvedDeadlines, summarizeBook,
} from '../../shared/domain/syllabus-deadlines.js';

const SYLLABUS = [
  'Patristics — course outline',
  'Article review due January 6, 2027 at 4pm',
  'Homily presentation Jan 12',
  'Essay due 18 January 2027, 16:00',
  'Final exam TBA',
  'Reading: chapters 1-3 before class',
  'Quiz 01/13/2027',
  'Office hours every Tuesday',
].join('\n');

const BOUNDS = { semesterStart: '2027-01-04', semesterEnd: '2027-01-15' };

describe('syllabus deadline mapper (approve-first)', () => {
  it('reads explicit dates with time and evidence, all pending', () => {
    const book = mapSyllabus({ text: SYLLABUS, ...BOUNDS });
    const review = book.proposals.find((p) => p.kind === 'review');
    assert.ok(review);
    assert.equal(review.date, '2027-01-06');
    assert.equal(review.time, '16:00');
    assert.equal(review.confidence, 'high');
    assert.equal(review.status, 'pending');
    assert.match(review.sourceLine, /Article review due/);
    assert.ok(book.proposals.every((p) => p.status === 'pending'));
    assert.equal(approvedDeadlines(book, '2027-01-01').length, 0);
  });

  it('infers a missing year only from semester bounds and labels it', () => {
    const book = mapSyllabus({ text: SYLLABUS, ...BOUNDS });
    const homily = book.proposals.find((p) => p.kind === 'presentation');
    assert.equal(homily?.date, '2027-01-12');
    assert.equal(homily?.yearInferred, true);
    assert.equal(homily?.confidence, 'medium');
    const noBounds = mapSyllabus({ text: 'Homily presentation Jan 12' });
    assert.equal(noBounds.proposals[0].date, null);
    assert.equal(noBounds.proposals[0].confidence, 'low');
  });

  it('surfaces undated obligations and refuses to approve them dateless', () => {
    const book = mapSyllabus({ text: SYLLABUS, ...BOUNDS });
    const exam = book.proposals.find((p) => p.kind === 'exam');
    assert.ok(exam);
    assert.equal(exam.date, null);
    const refused = approveProposal(book, exam.id);
    assert.equal(refused.ok, false);
    const dated = setProposalDate(book, exam.id, '2027-01-15');
    assert.equal(dated.ok, true);
    const approved = approveProposal(dated.book, exam.id);
    assert.equal(approved.ok, true);
    assert.equal(approvedDeadlines(approved.book, '2027-01-01')[0].date, '2027-01-15');
  });

  it('flags ambiguous slash dates low and needs explicit confirmation', () => {
    const book = mapSyllabus({ text: 'Quiz 01/06/2027' });
    const quiz = book.proposals[0];
    assert.equal(quiz.confidence, 'low');
    assert.match(quiz.flags.join(' '), /ambiguous/);
    assert.equal(approveProposal(book, quiz.id).ok, false);
    assert.equal(approveProposal(book, quiz.id, { confirmAmbiguous: true }).ok, true);
    // Unambiguous slash (13 cannot be a month) reads without the alarm.
    const clear = mapSyllabus({ text: SYLLABUS, ...BOUNDS }).proposals.find((p) => p.kind === 'quiz');
    assert.equal(clear?.date, '2027-01-13');
    assert.notEqual(clear?.confidence, 'low');
  });

  it('approve / reject / undo round-trips and blocks duplicates', () => {
    let book = mapSyllabus({ text: SYLLABUS, ...BOUNDS });
    const review = book.proposals.find((p) => p.kind === 'review')!;
    book = approveProposal(book, review.id).book;
    assert.equal(approveProposal(book, review.id).ok, false);
    book = undoDecision(book, review.id).book;
    assert.equal(book.proposals.find((p) => p.id === review.id)?.status, 'pending');
    book = rejectProposal(book, review.id).book;
    assert.equal(approvedDeadlines(book, '2027-01-01').length, 0);
    book = undoDecision(book, review.id).book;
    assert.equal(book.proposals.find((p) => p.id === review.id)?.status, 'pending');

    const dup = mapSyllabus({ text: 'Essay due Jan 18, 2027\nEssay due Jan 18, 2027' });
    // Identical lines collapse to one proposal at parse time.
    assert.equal(dup.proposals.length, 1);
  });

  it('maps approved deadlines to weeks, overdue and clusters', () => {
    let book = mapSyllabus({ text: SYLLABUS, ...BOUNDS });
    for (const p of [...book.proposals]) {
      if (p.date) book = approveProposal(book, p.id, { confirmAmbiguous: true }).book;
    }
    const approved = approvedDeadlines(book, '2027-01-10', BOUNDS.semesterStart);
    assert.deepEqual(approved.map((d) => d.date), ['2027-01-06', '2027-01-12', '2027-01-13', '2027-01-18']);
    assert.equal(approved[0].overdue, true);
    assert.equal(approved[0].week, 1);
    assert.equal(approved[1].week, 2);
    assert.ok(approved.some((d) => d.clustered));
    assert.match(summarizeBook(book), /approved/);
    assert.match(summarizeBook(book), /until you approve/);
  });

  it('collects mixed date formats on one line and dotted meridiems', () => {
    const book = mapSyllabus({ text: 'Essay drafts due 2027-01-06 and January 13, 2027 at 4:30 p.m.' });
    assert.deepEqual(book.proposals.map((p) => p.date), ['2027-01-06', '2027-01-13']);
    assert.equal(book.proposals[0].time, '16:30');
    const morning = mapSyllabus({ text: 'Quiz due Jan 13, 2027 at 9 a.m.' });
    assert.equal(morning.proposals[0].time, '09:00');
  });

  it('rejects impossible dates instead of inventing them', () => {
    const book = mapSyllabus({ text: 'Essay due February 30, 2027' });
    assert.equal(book.proposals[0].date, null);
    assert.equal(approveProposal(book, book.proposals[0].id, { confirmAmbiguous: true }).ok, false);
    assert.equal(setProposalDate(book, book.proposals[0].id, '2027-02-30').ok, false);
  });
});
