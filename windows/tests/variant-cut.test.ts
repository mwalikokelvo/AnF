import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildCutPlan, checkBriefLine, expandMatrix, exportReceipt, parseFactors,
  parsePieces, pieceKey, stableHash, MAX_VARIANTS, type CutInput,
} from '../../shared/domain/variant-cut.js';

const input: CutInput = {
  brief: ['size 1080x1920', '<= 15s', '"Save today"'],
  factors: [
    { name: 'opening', values: ['bold', 'soft'] },
    { name: 'size', values: ['1080x1920', '1080x1080'] },
  ],
  pieces: [
    { name: 'hook', seconds: 2, dependsOn: ['opening'], words: 'Watch this' },
    { name: 'demo', seconds: 8, dependsOn: [], words: 'Save today' },
    { name: 'end card', seconds: 2, dependsOn: ['size'], words: 'Save today' },
  ],
  fps: 30,
};
const T = '2027-01-02T07:00:00.000Z';

test('matrix expands every factor combination', () => {
  const { rows, error } = expandMatrix(input.factors);
  assert.equal(error, null);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { opening: 'bold', size: '1080x1920' });
  assert.deepEqual(rows[3], { opening: 'soft', size: '1080x1080' });
  const big = expandMatrix([{ name: 'x', values: Array.from({ length: MAX_VARIANTS + 1 }, (_, i) => String(i)) }]);
  assert.match(big.error ?? '', /256 variants/);
});

test('cache key: stable, only dependent factors change it', () => {
  const hook = input.pieces[0];
  const demo = input.pieces[1];
  const a = { opening: 'bold', size: '1080x1920' };
  const b = { opening: 'bold', size: '1080x1080' };
  const c = { opening: 'soft', size: '1080x1920' };
  assert.equal(pieceKey(hook, a), pieceKey(hook, a), 'same input, same key');
  assert.equal(pieceKey(hook, a), pieceKey(hook, b), 'size does not touch the hook');
  assert.notEqual(pieceKey(hook, a), pieceKey(hook, c), 'opening changes the hook');
  assert.equal(pieceKey(demo, a), pieceKey(demo, c), 'no dependencies, shared everywhere');
  assert.match(pieceKey(hook, a), /^[0-9a-f]{16}$/);
  assert.equal(stableHash('anf'), stableHash('anf'));
  assert.notEqual(stableHash('anf'), stableHash('AnF'));
});

test('shared vs unique pieces and frames drawn vs total', () => {
  const { plan, error } = buildCutPlan(input, T);
  assert.equal(error, null);
  assert.ok(plan);
  // hook x2 openings + demo x1 + end card x2 sizes = 5 distinct of 12 slots.
  assert.equal(plan.variants.length, 4);
  assert.equal(plan.distinctPieces.length, 5);
  const demo = plan.distinctPieces.find((d) => d.piece === 'demo');
  assert.equal(demo?.shared, true);
  assert.equal(demo?.usedBy, 4);
  assert.equal(plan.distinctPieces.filter((d) => d.shared).length, 5);
  // 12s per variant at 30fps = 360; total 1440. Drawn: (2+2)*30 hook,
  // 8*30 demo, (2+2)*30 end card = 480.
  assert.deepEqual(
    [plan.frames.total, plan.frames.drawn, plan.frames.saved], [1440, 480, 960]);
  assert.ok(plan.frames.drawn < plan.frames.total);
  assert.match(plan.summary, /4 variant\(s\)/);
  assert.match(plan.limit, /does not render/);
});

test('brief check: pass/fail per line, first failure named', () => {
  const { plan } = buildCutPlan(input, T);
  assert.ok(plan);
  const portrait = plan.variants.filter((v) => v.size === '1080x1920');
  const square = plan.variants.filter((v) => v.size === '1080x1080');
  for (const v of portrait) assert.equal(v.firstFailure, null, v.label);
  for (const v of square) {
    assert.match(v.firstFailure ?? '', /size 1080x1920 — size is 1080x1080/);
    assert.deepEqual(v.brief.map((b) => b.pass), [false, true, true]);
  }
  const v = { choices: { opening: 'bold' }, size: '1080x1920', seconds: 12 };
  assert.equal(checkBriefLine('opening=bold', v, input.pieces).pass, true);
  assert.match(checkBriefLine('opening=soft', v, input.pieces).detail, /opening is bold/);
  assert.equal(checkBriefLine('exactly 12 seconds', v, input.pieces).pass, true);
  assert.equal(checkBriefLine('under 10s', v, input.pieces).pass, false);
  assert.match(checkBriefLine('"missing words"', v, input.pieces).detail, /in no piece/);
  const vague = checkBriefLine('make it feel premium', v, input.pieces);
  assert.equal(vague.pass, false);
  assert.match(vague.detail, /uncheckable line/);
});

test('contact sheet lists one inspect moment per distinct piece', () => {
  const { plan } = buildCutPlan(input, T);
  assert.ok(plan);
  assert.equal(plan.contactSheet.length, plan.distinctPieces.length);
  const demo = plan.contactSheet.find((m) => m.piece === 'demo');
  assert.equal(demo?.atSec, 6); // hook 2s + half of demo 8s
  assert.equal(demo?.frame, 180);
  assert.match(demo?.why ?? '', /shared demo/);
  const keys = new Set(plan.distinctPieces.map((d) => d.key));
  for (const m of plan.contactSheet) assert.ok(keys.has(m.key));
});

test('parsers name bad lines instead of dropping them', () => {
  assert.match(parseFactors('opening bold, soft').errors[0], /name: value/);
  assert.match(parseFactors('opening: bold\nopening: soft').errors[0], /listed twice/);
  assert.match(parsePieces('hook | soon | opening').errors[0], /name \| seconds/);
  const ok = parsePieces('hook | 2 | opening, size | "Watch this"\ndemo | 8 | -');
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.pieces[0].dependsOn, ['opening', 'size']);
  assert.equal(ok.pieces[0].words, 'Watch this');
  assert.deepEqual(ok.pieces[1].dependsOn, []);
  const bad = buildCutPlan({ ...input, pieces: [{ name: 'x', seconds: 1, dependsOn: ['nope'], words: '' }] }, T);
  assert.match(bad.error ?? '', /depends on "nope"/);
});

test('export plan is JSON with a byte+hash receipt', () => {
  const { plan } = buildCutPlan(input, T);
  assert.ok(plan);
  const json = JSON.stringify(plan, null, 2);
  const back = JSON.parse(json);
  assert.equal(back.signature, 'AnF');
  assert.equal(back.kind, 'variant-cut-plan');
  assert.equal(back.variants.length, 4);
  const receipt = exportReceipt(json, 'plan.json');
  assert.match(receipt, /Exported plan\.json \(\d+ bytes, hash [0-9a-f]{16}\)/);
});

test('panel is collapsed, wired into the video area, persists locally', () => {
  const panel = readFileSync(new URL('../src/workspace/variant-cut-panel.ts', import.meta.url), 'utf8');
  const clipper = readFileSync(new URL('../src/workspace/video-clipper.ts', import.meta.url), 'utf8');
  assert.ok(panel.includes("h('details', { class: 'variant-cut-panel' }"), 'collapsed labelled section');
  assert.ok(panel.includes('Variant Cut Desk'));
  assert.ok(panel.includes('anf_variant_cut_v1'), 'localStorage persistence');
  assert.ok(panel.includes('Export JSON plan'));
  assert.ok(clipper.includes('createVariantCutPanel(options.notify)'), 'wired in video area');
  assert.ok(clipper.indexOf('createVideoTimelinePanel') < clipper.indexOf('createVariantCutPanel(options.notify)'));
});
