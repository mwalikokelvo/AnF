import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PRIVACY_TOGGLES, togglesFor, checklistProgress, loadBrowserPrivacyState, saveBrowserPrivacyState, browserPrivacyReceipt, emptyBrowserPrivacyState } from '../../shared/domain/browser-privacy.js';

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
    assert.match(done.summary, /not yet verified off/);
  });

  it('LibreWolf starts clean: no default-on sender to switch off', () => {
    const progress = checklistProgress('librewolf', []);
    assert.equal(progress.stillSending.length, 0);
    assert.ok(progress.total >= 5);
    // But guards and opt-ins are unverified — summary must not claim clean.
    assert.ok(progress.guardsOpen.length >= 1);
    assert.doesNotMatch(progress.summary, /every item on this list is checked/);
  });

  it('session-restore guard exists for both browsers and blocks a clean summary', () => {
    for (const b of ['brave', 'librewolf'] as const) {
      const guard = togglesFor(b).find((t) => t.action === 'guard' && /session restore/i.test(t.label));
      assert.ok(guard, b);
      const progress = checklistProgress(b, togglesFor(b).filter((t) => t.id !== guard.id).map((t) => t.id));
      assert.equal(progress.guardsOpen.length, 1);
      assert.match(progress.summary, /safety guard/);
    }
  });

  it('protective defaults are keep-on, never counted as still sending', () => {
    const progress = checklistProgress('brave', []);
    assert.ok(!progress.stillSending.some((t) => t.id === 'brave-shields-aggressive'));
    assert.ok(!progress.stillSending.some((t) => t.id === 'brave-webrtc'));
    assert.ok(progress.stillSending.some((t) => t.id === 'brave-sponsored-images'));
  });

  it('full set: adjacent items present for both browsers', () => {
    const brave = togglesFor('brave').map((t) => t.id);
    for (const id of ['brave-webrtc', 'brave-secure-dns', 'brave-clear-on-exit',
      'brave-sync', 'brave-extensions', 'brave-site-permissions',
      'brave-passwords-autofill', 'brave-search-engine', 'brave-session-restore'])
      assert.ok(brave.includes(id), id);
    const lw = togglesFor('librewolf').map((t) => t.id);
    for (const id of ['librewolf-rfp', 'librewolf-letterboxing', 'librewolf-https-only',
      'librewolf-doh', 'librewolf-drm', 'librewolf-updates', 'librewolf-session-restore'])
      assert.ok(lw.includes(id), id);
  });

  it('summary claims complete only when every item is checked', () => {
    const all = togglesFor('brave').map((t) => t.id);
    assert.match(checklistProgress('brave', all).summary, /every item on this list is checked/);
    const almost = checklistProgress('brave', all.filter((id) => id !== 'brave-shields-aggressive'));
    assert.doesNotMatch(almost.summary, /every item on this list is checked/);
    assert.match(almost.summary, /keep-on\/choice/);
  });

  it('persistence round-trips and drops unknown ids; receipt is honest', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    };
    const state = emptyBrowserPrivacyState();
    state.brave = ['brave-p3a', 'bogus-id'];
    saveBrowserPrivacyState(storage, state);
    const loaded = loadBrowserPrivacyState(storage);
    assert.deepEqual(loaded.brave, ['brave-p3a']);
    const receipt = browserPrivacyReceipt(loaded, '2026-12-27');
    assert.match(receipt, /\[x\] Privacy-preserving product analytics/);
    assert.match(receipt, /self-reported/);
    assert.match(receipt, /nothing sent anywhere/);
  });
});

import { settingsLink, diffScans, type BrowserScan } from '../../shared/domain/browser-privacy.js';
describe('functioning layer: deep links + re-scan diff', () => {
  it('every Brave/LibreWolf item with a settings page links to that browser only', () => {
    for (const t of PRIVACY_TOGGLES) {
      const link = settingsLink(t.id);
      if (!link) continue;
      if (t.browser === 'brave') assert.ok(link.startsWith('brave://settings'), `${t.id} ${link}`);
      else assert.ok(link.startsWith('about:'), `${t.id} ${link}`);
    }
    assert.equal(settingsLink('brave-session-restore'), 'brave://settings/getStarted');
  });
  it('diff names status changes with evidence, silent when unchanged', () => {
    const mk = (status: 'hardened'|'needs-change'): BrowserScan => ({browser: 'brave', profile: '/x', note: '',
      items: [{id: 'brave-p3a', status, evidence: 'brave.p3a.enabled = false', applyable: false}]});
    assert.match(diffScans(mk('needs-change'), mk('hardened'))[0], /needs-change → hardened/);
    assert.match(diffScans(mk('hardened'), mk('hardened'))[0], /no detected change/);
    assert.match(diffScans(null, mk('hardened'))[0], /First scan/);
  });
});
