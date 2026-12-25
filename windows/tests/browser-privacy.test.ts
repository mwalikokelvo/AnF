import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PRIVACY_TOGGLES, togglesFor, checklistProgress } from '../../shared/domain/browser-privacy.js';

describe('browser privacy defaults checklist', () => {
  it('covers every named Brave toggle with sends/default/hardened/where', () => {
    const ids = togglesFor('brave').map((t) => t.id);
    for (const id of ['brave-p3a', 'brave-daily-ping', 'brave-diagnostics',
      'brave-sponsored-ads', 'brave-cards-news', 'brave-rewards',
      'brave-web-discovery', 'brave-search-suggestions', 'brave-leo-history',
      'brave-wallet-web3', 'brave-location', 'brave-translate',
      'brave-shields-aggressive']) {
      assert.ok(ids.includes(id), `missing ${id}`);
    }
    for (const t of PRIVACY_TOGGLES) {
      assert.ok(t.sends.length > 20 && t.hardened.length > 2 && t.where.length > 5, t.id);
    }
  });

  it('labels opt-ins honestly: Rewards and Web Discovery are not default-on', () => {
    const byId = new Map(PRIVACY_TOGGLES.map((t) => [t.id, t]));
    assert.equal(byId.get('brave-rewards')?.defaultState, 'opt-in');
    assert.equal(byId.get('brave-web-discovery')?.defaultState, 'opt-in');
    assert.equal(byId.get('brave-p3a')?.defaultState, 'on-by-default');
    assert.equal(byId.get('librewolf-telemetry')?.defaultState, 'removed-by-default');
  });

  it('progress counts only real ids and names what still sends', () => {
    const fresh = checklistProgress('brave', []);
    assert.ok(fresh.stillSending.length >= 5);
    assert.match(fresh.summary, /still to switch off/);
    const doneIds = fresh.stillSending.map((t) => t.id);
    const done = checklistProgress('brave', [...doneIds, 'not-a-real-id']);
    assert.equal(done.stillSending.length, 0);
    assert.equal(done.done, doneIds.length);
    assert.match(done.summary, /nothing on this list still sends/);
  });

  it('LibreWolf starts clean: no default-on sender to switch off', () => {
    const progress = checklistProgress('librewolf', []);
    assert.equal(progress.stillSending.length, 0);
    assert.ok(progress.total >= 5);
  });
});
