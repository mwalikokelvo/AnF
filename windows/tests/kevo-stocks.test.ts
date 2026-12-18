import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getStockQuote, normalizeTicker, parseStockRequest } from '../src/workspace/jarvis/voice/kevo-stocks';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

const AAPL_BODY = {
  chart: {
    result: [{ meta: { symbol: 'AAPL', regularMarketPrice: 349.46, regularMarketChangePercent: 1.038, currency: 'USD', exchangeName: 'NMS' } }],
    error: null,
  },
};

const NOT_FOUND_BODY = {
  chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } },
};

const mockFetch = (body: unknown, ok = true, status = 200): LookupFetch =>
  async (url: string) => {
    assert.match(url, /^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/[A-Z.]+[?]?range=1d&interval=1d$/);
    return { ok, status, json: async () => body };
  };

describe('Kevo stock quotes: lookup', () => {
  it('reports the latest quote with the day change', async () => {
    const r = await getStockQuote('AAPL', mockFetch(AAPL_BODY));
    assert.equal(r.ok, true);
    assert.equal(r.symbol, 'AAPL');
    assert.equal(r.price, 349.46);
    assert.match(r.speech, /AAPL is trading at \$349\.46 \(\+1\.04% today\), sir\./);
  });

  it('accepts lowercase symbols and omits the change when absent', async () => {
    const r = await getStockQuote('msft', mockFetch({ chart: { result: [{ meta: { symbol: 'MSFT', regularMarketPrice: 458.57, currency: 'USD' } }], error: null } }));
    assert.equal(r.ok, true);
    assert.match(r.speech, /^MSFT is trading at \$458\.57, sir\. Source: Yahoo Finance, checked .* UTC\. Read-only price only:/);
  });

  it('refuses unknown tickers honestly instead of guessing', async () => {
    const r = await getStockQuote('ZZZZ', mockFetch(NOT_FOUND_BODY));
    assert.equal(r.ok, false);
    assert.match(r.speech, /could not find a quote for ZZZZ/);
  });

  it('refuses inputs that are not tickers', async () => {
    const r = await getStockQuote('microsoft', mockFetch(AAPL_BODY));
    assert.equal(r.ok, false);
    assert.match(r.speech, /could not find a ticker for "microsoft"/);
  });

  it('says so when the service answers an error or never answers', async () => {
    const err = await getStockQuote('AAPL', mockFetch({}, false, 429));
    assert.equal(err.ok, false);
    assert.match(err.speech, /quote service answered 429/);
    const hanging: LookupFetch = () => new Promise<never>(() => {});
    const started = Date.now();
    const r = await getStockQuote('AAPL', hanging, 50);
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
    assert.equal(r.ok, false);
    assert.match(r.speech, /did not answer/);
  });

  it('normalizes tickers', () => {
    assert.equal(normalizeTicker('aapl'), 'AAPL');
    assert.equal(normalizeTicker('BRK.B'), 'BRK.B');
    assert.equal(normalizeTicker('123'), null);
    assert.equal(normalizeTicker('microsoft'), null);
    assert.equal(normalizeTicker(''), null);
  });
});

describe('Kevo stock quotes: parsing', () => {
  it('parses the quote forms', () => {
    assert.equal(parseStockRequest('stock price of aapl'), 'aapl');
    assert.equal(parseStockRequest("what's the stock price of msft"), 'msft');
    assert.equal(parseStockRequest('what is the stock quote of aapl'), 'aapl');
    assert.equal(parseStockRequest('aapl stock price'), 'aapl');
    assert.equal(parseStockRequest('how much is aapl stock'), 'aapl');
  });

  it('does not steal other requests', () => {
    assert.equal(parseStockRequest("what's the price of aapl"), null);
    assert.equal(parseStockRequest('stock market news'), null);
    assert.equal(parseStockRequest('crypto price of bitcoin'), null);
    assert.equal(parseStockRequest('play music'), null);
  });
});

describe('Kevo stock quotes: actions and voice', () => {
  it('executes stock_quote via executeKevoAction', async () => {
    assert.ok(getActionByName('stock_quote'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => AAPL_BODY }) as any;
    try {
      const res = await executeKevoAction('stock_quote', { symbol: 'AAPL' }, { onlineLookupsEnabled: () => true } as any);
      assert.equal(res.handled, true);
      assert.match(res.speechReply, /AAPL is trading at \$349\.46/);

      const noSymbol = await executeKevoAction('stock_quote', {}, { onlineLookupsEnabled: () => true } as any);
      assert.match(noSymbol.speechReply, /Which ticker/);

      const off = await executeKevoAction('stock_quote', { symbol: 'AAPL' }, { onlineLookupsEnabled: () => false } as any);
      assert.match(off.speechReply, /Online lookups are off/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => AAPL_BODY }) as any;
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      } as any);
      const res = await agent.processVoiceInput('stock price of AAPL?');
      assert.equal(res.actionName, 'stock_quote');
      assert.match(res.speechReply, /AAPL is trading at \$349\.46 \(\+1\.04% today\)/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stays off until online lookups are on, and sends nothing until then', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => AAPL_BODY } as any;
    };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => false,
      } as any);
      const res = await agent.processVoiceInput('stock price of AAPL');
      assert.equal(res.actionName, 'stock_quote');
      assert.match(res.speechReply, /Online lookups are off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
