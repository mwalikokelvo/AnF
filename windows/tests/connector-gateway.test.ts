import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTORS, ConnectorGateway, defaultGrant, loadGrants, normalizeGrants,
  renderGatewayText, saveGrants, type GrantStore,
} from '../../shared/domain/connector-gateway.js';

function gw() { return new ConnectorGateway(); }
function grantAll(g: ConnectorGateway, id: string, extra = {}) {
  g.setGrant({...defaultGrant(id), maxRisk: 'delete', privateData: true, ...extra});
}

test('default grant is read-only: send/delete blocked by ceiling, not confirmable', () => {
  const g = gw();
  assert.equal(g.plan({connectorId: 'mail', actionId: 'send', source: 'typed'}).verdict, 'blocked');
  assert.equal(g.plan({connectorId: 'notes', actionId: 'delete', source: 'typed'}).verdict, 'blocked');
  assert.equal(g.plan({connectorId: 'notes', actionId: 'search', source: 'typed'}).verdict, 'run');
});

test('voice never sends or deletes alone even with full grant and sure ears', () => {
  const g = gw(); grantAll(g, 'mail'); grantAll(g, 'notes');
  for (const [c, a] of [['mail', 'send'], ['mail', 'delete'], ['notes', 'delete']] as const) {
    const p = g.plan({connectorId: c, actionId: a, source: 'voice', earsConfidence: 0.99});
    assert.equal(p.verdict, 'confirm', `${c}:${a}`);
    assert.match(p.reason, /voice alone never/);
    assert.equal(g.authorize(p, false), false);
  }
});

test('a spoken yes never confirms; only a tap redeems, once', () => {
  const g = gw(); grantAll(g, 'mail');
  const p = g.plan({connectorId: 'mail', actionId: 'send', source: 'voice', earsConfidence: 0.99});
  assert.equal(g.confirm(p.id, p.confirmToken!, 'voice').ok, false);
  assert.equal(g.confirm(p.id, p.confirmToken!, 'typed').ok, false);
  assert.equal(g.confirm(p.id, 'wrong-token', 'tap').ok, false);
  assert.equal(g.confirm(p.id, p.confirmToken!, 'tap').ok, true);
  assert.equal(g.confirm(p.id, p.confirmToken!, 'tap').ok, false, 'single use');
  assert.ok(g.receipts.some((r) => r.event === 'confirm-rejected'));
  assert.ok(g.receipts.some((r) => r.event === 'confirmed'));
});

test('confirmation expires and cannot be redeemed late', () => {
  const g = gw(); grantAll(g, 'notes');
  const p = g.plan({connectorId: 'notes', actionId: 'delete', source: 'typed', now: 1000});
  assert.equal(g.confirm(p.id, p.confirmToken!, 'tap', 1000 + 121_000).ok, false);
});

test('private work blocked from hosted without per-connector opt-in; public may plan', () => {
  const g = gw();
  g.setGrant({...defaultGrant('mail'), maxRisk: 'delete'}); // no privateData
  assert.equal(g.plan({connectorId: 'mail', actionId: 'search', source: 'typed'}).verdict, 'blocked',
    'private by default');
  assert.equal(g.plan({connectorId: 'mail', actionId: 'search', source: 'typed', private: false}).verdict, 'run');
  g.setGrant({...defaultGrant('mail'), maxRisk: 'delete', privateData: true});
  assert.equal(g.plan({connectorId: 'mail', actionId: 'search', source: 'typed'}).verdict, 'run');
  assert.equal(g.plan({connectorId: 'notes', actionId: 'search', source: 'typed'}).verdict, 'run',
    'local always fine');
});

test('per-connector grants are independent; revoke and expiry block everything', () => {
  const g = gw(); grantAll(g, 'notes');
  assert.equal(g.plan({connectorId: 'mail', actionId: 'send', source: 'typed'}).verdict, 'blocked');
  g.revoke('notes');
  assert.equal(g.plan({connectorId: 'notes', actionId: 'search', source: 'typed'}).verdict, 'blocked');
  g.setGrant({...defaultGrant('files'), expiresAt: 500});
  assert.equal(g.plan({connectorId: 'files', actionId: 'search', source: 'typed', now: 501}).verdict, 'blocked');
});

test('source restrictions and low ears confidence gate before risk', () => {
  const g = gw();
  g.setGrant({...defaultGrant('notes'), sources: ['typed']});
  assert.equal(g.plan({connectorId: 'notes', actionId: 'search', source: 'voice', earsConfidence: 0.99}).verdict, 'blocked');
  const g2 = gw();
  assert.equal(g2.plan({connectorId: 'notes', actionId: 'search', source: 'voice'}).verdict, 'confirm');
  assert.equal(g2.plan({connectorId: 'notes', actionId: 'search', source: 'voice', earsConfidence: 0.4}).verdict, 'confirm');
});

test('discover shows locked actions above ceiling and hides revoked', () => {
  const g = gw();
  const hits = g.discover('send mail');
  const send = hits.find((x) => x.connectorId === 'mail' && x.actionId === 'send');
  assert.ok(send && send.locked);
  g.revoke('mail');
  assert.ok(!g.discover('mail').some((x) => x.connectorId === 'mail'));
});

test('unknown connector/action blocked; receipts cover every verdict', () => {
  const g = gw();
  assert.equal(g.plan({connectorId: 'nope', actionId: 'x', source: 'typed'}).verdict, 'blocked');
  assert.equal(g.plan({connectorId: 'notes', actionId: 'nope', source: 'typed'}).verdict, 'blocked');
  assert.equal(g.receipts.filter((r) => r.event === 'planned').length, 2);
});

test('grants persist and untrusted stored grants normalize to safe defaults', () => {
  const map = new Map<string, string>();
  const store: GrantStore = {getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); }};
  saveGrants(store, [{...defaultGrant('mail'), maxRisk: 'send', privateData: true}]);
  assert.equal(loadGrants(store)[0].maxRisk, 'send');
  const bad = normalizeGrants([{connectorId: 'mail', maxRisk: 'everything', sources: ['voice', 'root'], privateData: 'yes'}]);
  assert.equal(bad[0].maxRisk, 'read');
  assert.deepEqual(bad[0].sources, ['voice']);
  assert.equal(bad[0].privateData, false);
  assert.deepEqual(normalizeGrants('junk'), []);
});

test('catalogue declares locality and text export carries the rules', () => {
  assert.ok(CONNECTORS.every((c) => c.locality === 'local' || c.locality === 'hosted'));
  const text = renderGatewayText(gw());
  assert.match(text, /Voice alone never sends or deletes/);
  assert.match(text, /blocked from hosted/);
});

test('authorize trusts only issued, tap-confirmed plans — never a boolean or forgery', () => {
  const g = gw(); grantAll(g, 'mail');
  const p = g.plan({connectorId: 'mail', actionId: 'send', source: 'voice', earsConfidence: 0.99});
  assert.equal(g.authorize(p, true), false, 'caller boolean is not confirmation');
  assert.equal(g.confirm(p.id, p.confirmToken!, 'tap').ok, true);
  assert.equal(g.authorize({...p, actionId: 'delete'}), false, 'mutated plan');
  assert.equal(g.authorize(p), true, 'exact tap-confirmed plan');
  assert.equal(g.authorize(p), false, 'single use, no replay');
  const forged = {...p, id: 'plan-forged', verdict: 'run' as const};
  assert.equal(g.authorize(forged, true), false, 'forged run plan');
  const read = g.plan({connectorId: 'notes', actionId: 'search', source: 'typed'});
  assert.equal(g.authorize(read), true);
  assert.equal(g.authorize(read), false, 'read plan also single-use');
  const nan = g.plan({connectorId: 'notes', actionId: 'search', source: 'voice', earsConfidence: Number.NaN});
  assert.equal(nan.verdict, 'confirm', 'NaN ears confidence fails closed');
});

test('revoke/opt-out/ceiling-cut/expiry after planning stops confirm and authorize', () => {
  // Revoke between plan and confirm.
  const g1 = gw(); grantAll(g1, 'mail');
  const p1 = g1.plan({connectorId: 'mail', actionId: 'send', source: 'typed'});
  g1.revoke('mail');
  assert.equal(g1.confirm(p1.id, p1.confirmToken!, 'tap').ok, false, 'revoked before confirm');
  assert.equal(g1.authorize(p1), false);
  // Private opt-out between confirm and authorize.
  const g2 = gw(); grantAll(g2, 'mail');
  const p2 = g2.plan({connectorId: 'mail', actionId: 'send', source: 'typed'});
  assert.equal(g2.confirm(p2.id, p2.confirmToken!, 'tap').ok, true);
  g2.setGrant({...defaultGrant('mail'), maxRisk: 'delete', privateData: false});
  assert.equal(g2.authorize(p2), false, 'opt-out after confirm');
  // Ceiling cut after a read plan was issued.
  const g3 = gw(); grantAll(g3, 'notes');
  const p3 = g3.plan({connectorId: 'notes', actionId: 'search', source: 'typed'});
  g3.revoke('notes');
  assert.equal(g3.authorize(p3), false, 'revoked read plan');
  // Grant expiry between plan and confirm.
  const g4 = gw();
  g4.setGrant({...defaultGrant('notes'), maxRisk: 'delete', expiresAt: 5000});
  const p4 = g4.plan({connectorId: 'notes', actionId: 'delete', source: 'typed', now: 1000});
  assert.equal(g4.confirm(p4.id, p4.confirmToken!, 'tap', 6000).ok, false, 'grant expired');
  // Caller mutating the returned plan cannot extend its own token.
  const g5 = gw(); grantAll(g5, 'notes');
  const p5 = g5.plan({connectorId: 'notes', actionId: 'delete', source: 'typed', now: 1000});
  p5.confirmExpiresAt = Number.MAX_SAFE_INTEGER;
  p5.confirmToken = 'ct-forged';
  assert.equal(g5.confirm(p5.id, 'ct-forged', 'tap', 2000).ok, false, 'mutated token ignored');
  assert.equal(g5.confirm(p5.id, p5.confirmToken!, 'tap', 1000 + 121_000).ok, false,
    'mutated expiry ignored');
});

test('a revoked, reduced or replaced grant never revives an old pending/confirmed/read plan', () => {
  const variants = [
    (g: ConnectorGateway) => g.revoke('mail'),
    (g: ConnectorGateway) => g.setGrant({...defaultGrant('mail'), maxRisk: 'read', privateData: true}),
    (g: ConnectorGateway) => g.setGrant({...defaultGrant('mail'), maxRisk: 'delete', privateData: false}),
    (g: ConnectorGateway) => g.setGrant({...defaultGrant('mail'), maxRisk: 'delete', privateData: true, sources: ['voice']}),
    (g: ConnectorGateway) => grantAll(g, 'mail'), // deliberate replacement, even same values
  ];
  for (const replace of variants) {
    const g = gw(); grantAll(g, 'mail');
    const pending = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
    const tapped = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
    const read = g.plan({connectorId: 'mail', actionId: 'search', source: 'typed', now: 1000});
    const other = g.plan({connectorId: 'notes', actionId: 'search', source: 'typed', now: 1000});
    assert.equal(g.confirm(tapped.id, tapped.confirmToken!, 'tap', 1001).ok, true);
    replace(g);
    grantAll(g, 'mail');
    assert.equal(g.authorize(tapped, false, 1002), false);
    assert.equal(g.confirm(pending.id, pending.confirmToken!, 'tap', 1002).ok, false);
    assert.equal(g.authorize(read, false, 1002), false);
    assert.equal(g.authorize(other, false, 1002), true, 'other connector unaffected');
    const fresh = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1002});
    assert.equal(g.confirm(fresh.id, fresh.confirmToken!, 'tap', 1003).ok, true);
    assert.equal(g.authorize(fresh, false, 1004), true);
    assert.equal(g.authorize(fresh, false, 1004), false, 'fresh tap also single-use');
  }
});

test('a tap never extends the issued deadline or revives an expired authorization', () => {
  const g = gw(); grantAll(g, 'mail');
  const p = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
  const deadline = p.confirmExpiresAt!;
  assert.equal(g.confirm(p.id, p.confirmToken!, 'tap', deadline - 1).ok, true);
  assert.equal(g.authorize({...p, confirmExpiresAt: Number.MAX_SAFE_INTEGER}, false, deadline + 1), false);
  assert.equal(g.authorize(p, false, deadline - 1), false, 'expired plan cannot revive');
  const fresh = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
  assert.equal(g.confirm(fresh.id, fresh.confirmToken!, 'tap', deadline).ok, true);
  assert.equal(g.authorize(fresh, false, deadline), true, 'exact deadline is still valid');
});

test('invalid clock and changed privacy classification cannot authorize a plan', () => {
  const g = gw();
  const p = g.plan({connectorId: 'mail', actionId: 'search', source: 'typed', private: false});
  assert.equal(g.authorize({...p, private: true}), false, 'public plan is not a private grant');
  assert.equal(g.authorize(p), true);
  grantAll(g, 'mail');
  const tapped = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
  assert.equal(g.confirm(tapped.id, tapped.confirmToken!, 'tap', 1001).ok, true);
  assert.equal(g.authorize(tapped, false, Number.NaN), false);
  const invalidClock = g.plan({connectorId: 'mail', actionId: 'send', source: 'typed', now: 1000});
  assert.equal(g.confirm(invalidClock.id, invalidClock.confirmToken!, 'tap', Number.NaN).ok, false);
});
