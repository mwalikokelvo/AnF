import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FRAME_POLICY, MentionMemory, annotate, annotationExport, decideVisionRoute,
  evaluateGrant, imageIntakeVerdict, indicatorFor, latencyReceipt,
  parseRecipeText, retainFrame, targetingVerdict, type ScreenElement,
} from '../../shared/domain/screen-context.js';

const elements: ScreenElement[] = [
  {id: 'export', label: 'Export', rect: {x: 40, y: 40, width: 140, height: 44}, source: 'os'},
  {id: 'send', label: 'Send', rect: {x: 620, y: 40, width: 140, height: 44}, source: 'os'},
  {id: 'off', label: 'Off-frame', rect: {x: 790, y: 490, width: 100, height: 100}, source: 'ocr'},
  {id: 'deg', label: 'Degenerate', rect: {x: 10, y: 10, width: 0, height: 0}, source: 'ocr'},
];

describe('screen context grant + indicator', () => {
  it('indicator is visible in every state and names live honestly', () => {
    for (const state of ['off', 'requesting', 'live', 'denied', 'excluded', 'stopped'] as const) {
      assert.equal(indicatorFor(state).visible, true);
    }
    assert.match(indicatorFor('live', {appLabel: 'Notes', surface: 'window'}).label, /LIVE — Notes/);
    assert.match(indicatorFor('off').label, /off/);
  });

  it('no grant, no capture; picker pick grants that window only', () => {
    const scope = {appLabel: 'Notes', surface: 'window' as const};
    assert.equal(evaluateGrant(scope, {userPickedThisTime: false}).allowed, false);
    assert.equal(evaluateGrant(scope, {userPickedThisTime: true}).allowed, true);
    assert.equal(
      evaluateGrant(scope, {userPickedThisTime: false, grantedApps: ['Notes']}).allowed, true);
  });

  it('exclusion wins over grant and whole-screen, defaults included', () => {
    const bank = {appLabel: 'My Bank', surface: 'screen' as const};
    const verdict = evaluateGrant(bank, {userPickedThisTime: true, grantedApps: ['My Bank']});
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.state, 'excluded');
    const custom = evaluateGrant({appLabel: 'Diary', surface: 'window'},
      {userPickedThisTime: true, excluded: ['diary']});
    assert.equal(custom.allowed, false);
  });

  it('targeting refuses excluded apps before the picker', () => {
    assert.equal(targetingVerdict('1Password', 'window', {}).ok, false);
    const ok = targetingVerdict('Notes', 'window', {grantedApps: ['Notes']});
    assert.equal(ok.ok, true);
    assert.equal(ok.pickerHint.displaySurface, 'window');
  });
});

describe('vision routing walls', () => {
  const base = {localVisionCapable: false, localOcrCapable: true,
    cloudGrant: false, providerTier: null} as const;
  it('local vision first, OCR fallback labelled, no cloud without grant', () => {
    assert.equal(decideVisionRoute({...base, sensitivity: 'private-screen',
      localVisionCapable: true}).route, 'local-vision');
    const ocr = decideVisionRoute({...base, sensitivity: 'private-screen'});
    assert.equal(ocr.route, 'local-ocr');
    assert.match(ocr.label, /No cloud grant/);
    assert.match(ocr.label, /text only/);
  });
  it('private screen never goes Tier B, even with a cloud grant', () => {
    const verdict = decideVisionRoute({...base, sensitivity: 'private-screen',
      cloudGrant: true, providerTier: 'B'});
    assert.equal(verdict.route, 'local-ocr');
    assert.match(verdict.label, /never goes there/);
    const refused = decideVisionRoute({...base, sensitivity: 'private-screen',
      localOcrCapable: false, cloudGrant: true, providerTier: 'B'});
    assert.equal(refused.route, 'refused');
  });
  it('Tier A cloud needs the explicit grant; public image may use B', () => {
    assert.equal(decideVisionRoute({...base, sensitivity: 'private-screen',
      cloudGrant: true, providerTier: 'A'}).route, 'tier-a-cloud');
    assert.equal(decideVisionRoute({...base, sensitivity: 'private-screen',
      cloudGrant: false, providerTier: 'A'}).route, 'local-ocr');
    assert.equal(decideVisionRoute({...base, sensitivity: 'public-image',
      cloudGrant: true, providerTier: 'B'}).route, 'tier-b-cloud-public');
    // Route labels are decisions, never claims that anything was sent:
    // the panel may still honestly report NOT sent afterwards.
    for (const verdict of [
      decideVisionRoute({...base, sensitivity: 'private-screen', cloudGrant: true, providerTier: 'A'}),
      decideVisionRoute({...base, sensitivity: 'public-image', cloudGrant: true, providerTier: 'B'}),
      decideVisionRoute({...base, sensitivity: 'private-screen', localVisionCapable: true}),
    ]) {
      assert.match(verdict.label, /^Route chosen:/);
      assert.doesNotMatch(verdict.label, /^(Sent|Public image sent|Looked at)/);
      assert.match(verdict.label, /sent nothing|looked at nothing/);
    }
  });
  it('nothing stored by default; keep needs its own tap', () => {
    assert.equal(FRAME_POLICY.storeByDefault, false);
    assert.equal(retainFrame('frame', false), null);
    assert.equal(retainFrame('frame', true), 'frame');
  });
});

describe('annotation + grounding geometry', () => {
  it('boxes are clamped percentages of the frame; degenerate dropped', () => {
    const boxes = annotate(elements, {width: 800, height: 500});
    assert.equal(boxes.length, 3);
    const exp = boxes.find((b) => b.id === 'export');
    assert.deepEqual(
      [exp?.boxPct.left, exp?.boxPct.top, exp?.boxPct.width, exp?.boxPct.height],
      [5, 8, 17.5, 8.8]);
    const off = boxes.find((b) => b.id === 'off');
    assert.equal(off?.rect.width, 10);
    assert.equal(off?.rect.height, 10);
  });
  it('annotation export carries rects, % boxes and no-storage truth', () => {
    const parsed = JSON.parse(annotationExport(elements, {width: 800, height: 500},
      {appLabel: 'Notes', surface: 'window'}));
    assert.equal(parsed.storedByDefault, false);
    assert.equal(parsed.elements.length, 3);
    assert.equal(parsed.elements[0].boxPct.left, 5);
  });
});

describe('mention memory', () => {
  it('this/it resolves to the mentioned element, clarifies otherwise', () => {
    const memory = new MentionMemory();
    assert.equal(memory.resolve('what is this?', elements).kind, 'clarify');
    memory.remember(elements[0]);
    const resolved = memory.resolve('open this', elements);
    assert.equal(resolved.kind, 'resolved');
    if (resolved.kind === 'resolved') assert.equal(resolved.element.id, 'export');
    memory.remember(elements[1]);
    assert.equal(memory.resolve('what is it?', elements).kind, 'clarify');
    const named = memory.resolve('tap the Send button', elements);
    assert.equal(named.kind, 'resolved');
    memory.clear();
    assert.equal(memory.size, 0);
    assert.equal(memory.resolve('open this', elements).kind, 'clarify');
  });
});

describe('recipe handwriting journey (OCR fallback, honest)', () => {
  it('handwritten-card text becomes an ingredient list', () => {
    const recipe = parseRecipeText([
      'Brownies (handwritten card)', 'Ingredients',
      '200 g dark chocolate', '3 eggs', '150 g sugar', '100 g butter',
      '80 g flour', '2 tbsp cocoa', '1 pinch salt',
      'Method', 'Melt, mix, bake 25 minutes.',
    ].join('\n'), 'local-ocr');
    assert.equal(recipe.title, 'Brownies (handwritten card)');
    assert.deepEqual(recipe.ingredients, [
      '200 g dark chocolate', '3 eggs', '150 g sugar', '100 g butter',
      '80 g flour', '2 tbsp cocoa', '1 pinch salt',
    ]);
    assert.match(recipe.sourceLabel, /handwriting can be misread/);
  });
  it('numbered method steps never become ingredients', () => {
    const recipe = parseRecipeText(
      'Cake\nIngredients\n200 g chocolate\n2 eggs\nMethod\n1. Melt chocolate.\n2. Mix with eggs.',
      'local-ocr');
    assert.deepEqual(recipe.ingredients, ['200 g chocolate', '2 eggs']);
  });
  it('image intake accepts photos, refuses other files and huge ones', () => {
    assert.equal(imageIntakeVerdict({type: 'image/jpeg', size: 1000}).ok, true);
    assert.equal(imageIntakeVerdict({type: 'application/pdf', size: 1000}).ok, false);
    assert.equal(imageIntakeVerdict({type: 'image/png', size: 99 * 1024 * 1024}).ok, false);
  });
  it('latency receipt sums measured stages', () => {
    assert.match(latencyReceipt([{stage: 'frame', ms: 12.4}, {stage: 'ocr', ms: 100}]),
      /total 112 ms/);
  });
});
