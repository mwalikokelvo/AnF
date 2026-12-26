import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_HOST_CANDIDATES, evaluateFit, renderFreeHostText,
} from '../../shared/domain/free-host-fit.js';

const byId = (id: string) => {
  const c = FREE_HOST_CANDIDATES.find((x) => x.id === id);
  assert.ok(c, id);
  return c;
};

test('instabox free is a burst workbench, not an always-on host', () => {
  const c = byId('instabox-free');
  assert.equal(c.cardRequired, true);
  assert.equal(evaluateFit(c, 'always-on').fits, false);
  assert.match(evaluateFit(c, 'always-on').blockers.join(' '), /cap at 480 minutes/);
  assert.match(evaluateFit(c, 'always-on').blockers.join(' '), /auto-pauses after 30/);
  assert.equal(evaluateFit(c, 'burst').fits, true);
  assert.equal(evaluateFit(c, 'small-service').fits, false);
});

test('oracle always free fits always-on on checked figures', () => {
  const v = evaluateFit(byId('oracle-always-free'), 'always-on');
  assert.equal(v.fits, true);
  assert.deepEqual(v.blockers, []);
  assert.match(v.warnings.join(' '), /payment card/);
});

test('render free is too small for burst and pauses when idle', () => {
  const c = byId('render-free');
  assert.equal(evaluateFit(c, 'burst').fits, false);
  assert.equal(evaluateFit(c, 'always-on').fits, false);
});

test('rendered sheet names card gate, caps and re-check honesty', () => {
  const text = renderFreeHostText('always-on');
  assert.match(text, /FREE-HOST FIT/);
  assert.match(text, /InstaBox Free.*card required.*max run 480 min.*idle pause 30 min/);
  assert.match(text, /blocker: runs cap/);
  assert.match(text, /warning: a payment card/);
  assert.match(renderFreeHostText('small-service'), /warning: sleeps after 15 idle minutes/);
  assert.match(text, /re-check before signing up/);
  assert.match(text, /AnF signs up for nothing/);
});
