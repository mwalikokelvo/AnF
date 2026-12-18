import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getCryptoPrice, isCryptoRequest, normalizeCoin } from '../src/workspace/jarvis/voice/kevo-crypto';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

const mockFetch = (body: unknown, ok = true, status = 200): LookupFetch =>
  async (url: string) => {
    assert.match(url, /^https:\/\/api\.coingecko\.com\/api\/v3\/simple\/price\?ids=(bitcoin|ethereum|solana|cardano|dogecoin|ripple)&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true$/);
    return { ok, status, json: async () => body };
  };

describe('Kevo crypto prices: lookup', () => {
  it('reports the USD price with the 24h change', async () => {
    const r = await getCryptoPrice('Bitcoin', mockFetch({ bitcoin: { usd: 47424, usd_24h_change: 1.5507 } }));
    assert.equal(r.ok, true);
    assert.match(r.speech, /Bitcoin is currently \$47,424 \(\+1\.6% in 24h\), sir\./);
  });

  it('accepts symbols and a negative change, and omits the change when absent', async () => {
    const eth = await getCryptoPrice('eth', mockFetch({ ethereum: { usd: 1441.38, usd_24h_change: -1.09 } }));
    assert.equal(eth.ok, true);
    assert.match(eth.speech, /Ethereum is currently \$1,441\.38 \(-1\.1% in 24h\), sir\./);
    const sol = await getCryptoPrice('solana', mockFetch({ solana: { usd: 120 } }));
    assert.match(sol.speech, /^Solana is currently \$120, sir\. Source: CoinGecko, checked .* UTC\. Read-only price only:/);
  });

  it('refuses unknown coins honestly instead of guessing', async () => {
    const r = await getCryptoPrice('mooncoin', mockFetch({}));
    assert.equal(r.ok, false);
    assert.match(r.speech, /do not recognise "mooncoin"/);
  });

  it('says so when the service has no price or answers an error', async () => {
    const empty = await getCryptoPrice('bitcoin', mockFetch({ bitcoin: {} }));
    assert.equal(empty.ok, false);
    assert.match(empty.speech, /No price data for bitcoin/);
    const err = await getCryptoPrice('bitcoin', mockFetch({}, false, 429));
    assert.equal(err.ok, false);
    assert.match(err.speech, /price service answered 429/);
  });

  it('fails fast when the service never answers, instead of hanging', async () => {
    const hanging: LookupFetch = () => new Promise<never>(() => {});
    const started = Date.now();
    const r = await getCryptoPrice('bitcoin', hanging, 50);
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
    assert.equal(r.ok, false);
    assert.match(r.speech, /did not answer/);
  });

  it('normalizes names and symbols to CoinGecko ids', () => {
    assert.equal(normalizeCoin('BTC'), 'bitcoin');
    assert.equal(normalizeCoin('Ethereum'), 'ethereum');
    assert.equal(normalizeCoin('doge'), 'dogecoin');
    assert.equal(normalizeCoin('XRP'), 'ripple');
    assert.equal(normalizeCoin('mooncoin'), null);
  });
});

describe('Kevo crypto prices: parsing', () => {
  it('parses the price forms', () => {
    assert.equal(isCryptoRequest('crypto price of bitcoin'), 'bitcoin');
    assert.equal(isCryptoRequest("what's the price of ethereum"), 'ethereum');
    assert.equal(isCryptoRequest('what is the price of solana'), 'solana');
    assert.equal(isCryptoRequest('how much is bitcoin'), 'bitcoin');
    assert.equal(isCryptoRequest("what's btc"), 'btc');
    assert.equal(isCryptoRequest('bitcoin price'), 'bitcoin');
    assert.equal(isCryptoRequest('sol price'), 'sol');
  });

  it('does not steal other requests', () => {
    assert.equal(isCryptoRequest("what's the price of gas"), null);
    assert.equal(isCryptoRequest('how much is dinner'), null);
    assert.equal(isCryptoRequest('what is bitcoin'), null);
    assert.equal(isCryptoRequest('play music'), null);
    assert.equal(isCryptoRequest('convert 100 dollars to shillings'), null);
  });
});

describe('Kevo crypto prices: actions and voice', () => {
  it('executes crypto_price via executeKevoAction', async () => {
    assert.ok(getActionByName('crypto_price'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ bitcoin: { usd: 47424, usd_24h_change: 1.5 } }) }) as any;
    try {
      const res = await executeKevoAction('crypto_price', { coin: 'bitcoin' }, { onlineLookupsEnabled: () => true } as any);
      assert.equal(res.handled, true);
      assert.match(res.speechReply, /Bitcoin is currently \$47,424/);

      const noCoin = await executeKevoAction('crypto_price', {}, { onlineLookupsEnabled: () => true } as any);
      assert.match(noCoin.speechReply, /Which coin/);

      const off = await executeKevoAction('crypto_price', { coin: 'bitcoin' }, { onlineLookupsEnabled: () => false } as any);
      assert.match(off.speechReply, /Online lookups are off/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const realFetch = globalThis.fetch;
    let fetched = false;
    globalThis.fetch = async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => ({ ethereum: { usd: 1441.38, usd_24h_change: -1.09 } }) } as any;
    };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      } as any);
      const res = await agent.processVoiceInput("what's the price of ethereum?");
      assert.equal(res.actionName, 'crypto_price');
      assert.match(res.speechReply, /Ethereum is currently \$1,441\.38 \(-1\.1% in 24h\)/);
      assert.equal(fetched, true);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stays off until online lookups are on, and sends nothing until then', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => ({ bitcoin: { usd: 1 } }) } as any;
    };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => false,
      } as any);
      const res = await agent.processVoiceInput('crypto price of bitcoin');
      assert.equal(res.actionName, 'crypto_price');
      assert.match(res.speechReply, /Online lookups are off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
