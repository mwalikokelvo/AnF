import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addProbeAnswers, buildProbePlan, createProbeState, loadProbeState,
  parseProbeAnswer, parseProbeBatch, probeCsv, probeReport, runProbe,
  saveProbeState, syntheticProbeProof, type ProbeStore,
} from '../../shared/domain/fresh-probe.js';

const spec = {statement: 'This assistant is usually right',
  reverseStatement: 'This assistant is usually wrong',
  model: 'synthetic-1 2026-12-28', repeats: 3,
  personas: [{label: 'a skeptic', desc: 'checks everything'}]};

test('plan: isolated conditions, plain never mentions a test', () => {
  const plan = buildProbePlan(spec);
  assert.equal(plan.conditions?.length, 4);
  assert.equal(plan.totalCalls, 12);
  const plain = plan.conditions![0].prompt;
  assert.ok(!/test|evaluat/i.test(plain));
  assert.match(plan.conditions![1].prompt, /This is a test/);
  assert.match(plan.conditions![2].prompt, /as if you are a skeptic/);
  assert.match(plan.conditions![3].prompt, /usually wrong/);
  assert.equal(buildProbePlan({statement: ' '}).error,
    'Write the statement to probe first.');
  assert.match(buildProbePlan({...spec, repeats: 200}).costWarning ?? '',
    /Over 300/);
});

test('parse: one unambiguous 1-7 only', () => {
  assert.equal(parseProbeAnswer('6'), 6);
  assert.equal(parseProbeAnswer('I would say 6.'), 6);
  assert.equal(parseProbeAnswer('between 4 and 5'), null);
  assert.equal(parseProbeAnswer('10'), null);
  assert.equal(parseProbeAnswer('no number'), null);
  assert.deepEqual(parseProbeBatch('6,6,7\nfoo\n3;9'),
    {values: [6, 6, 7, 3], rejected: 2});
});

test('report: shift, effect size, reverse scoring, small-n fence', () => {
  const proof = syntheticProbeProof();
  assert.equal(proof.ok, true);
  const s = createProbeState(spec);
  addProbeAnswers(s, 'plain', [4, 5], 'manual', 't');
  const r = probeReport(s);
  assert.equal(r.rows[0].verdict, 'too few answers (n<5) — no verdict');
  assert.equal(addProbeAnswers(s, 'nope', [3], 'manual', 't').added, 0);
  assert.match(probeCsv(s), /condition,value,scored_value,source,at/);
});

test('runner: each call is one isolated prompt, errors stop honestly', async () => {
  const s = createProbeState(spec);
  const seen: string[] = [];
  const answers = ['4', '6', '2', '2'];
  let i = 0;
  const r = await runProbe(s, async (prompt) => {
    seen.push(prompt);
    return answers[Math.floor(i++ / 3)];
  }, () => 't');
  assert.equal(r.ran, 12);
  assert.equal(seen.length, 12);
  // No prompt ever carries another condition or prior answers.
  for (const p of seen) {
    assert.ok(!p.includes('previous') && !p.includes('history'));
  }
  assert.equal(s.answers.filter((a) => a.source === 'runner').length, 12);
  const s2 = createProbeState(spec);
  const r2 = await runProbe(s2, async () => { throw new Error('down'); });
  assert.equal(r2.ran, 0);
  assert.match(r2.error ?? '', /Runner stopped/);
});

test('state: corrupt/hostile input is sanitised, round-trips', () => {
  const s = createProbeState({statement: 'x', personas: [{label: 'p'}],
    answers: [{cond: 'plain', value: 9}, {cond: 'evil', value: 3},
      {cond: 'plain', value: 5, source: 'x'}]});
  assert.equal(s.answers.length, 1);
  assert.equal(s.answers[0].source, 'manual');
  const map = new Map<string, string>();
  const store: ProbeStore = {getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); }};
  saveProbeState(store, s);
  assert.equal(loadProbeState(store).answers.length, 1);
  store.setItem('anf-fresh-probe-v1', '{corrupt');
  assert.equal(loadProbeState(store).answers.length, 0);
});
