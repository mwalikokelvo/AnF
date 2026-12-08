import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getSportsScores, isSportsRequest } from '../src/workspace/jarvis/voice/kevo-sports';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

// Shape copied from a real ESPN scoreboard answer (2026-12-06, Premier League).
const ESPN_BODY = {
  events: [
    {
      name: 'Fulham at Everton',
      competitions: [{
        competitors: [
          { homeAway: 'home', score: '2', team: { shortDisplayName: 'Everton' } },
          { homeAway: 'away', score: '2', team: { shortDisplayName: 'Fulham' } },
        ],
        status: { type: { state: 'post', shortDetail: 'FT' } },
      }],
    },
    {
      name: 'Sunderland at Newcastle United',
      competitions: [{
        competitors: [
          { homeAway: 'home', score: '2', team: { shortDisplayName: 'Newcastle' } },
          { homeAway: 'away', score: '1', team: { shortDisplayName: 'Sunderland' } },
        ],
        status: { type: { state: 'in', shortDetail: "72'" } },
      }],
    },
    {
      name: 'Arsenal at Tottenham Hotspur',
      competitions: [{
        competitors: [
          { homeAway: 'home', team: { shortDisplayName: 'Spurs' } },
          { homeAway: 'away', team: { shortDisplayName: 'Arsenal' } },
        ],
        status: { type: { state: 'pre', shortDetail: '7:30 PM' } },
      }],
    },
  ],
};

const mockFetch = (body: unknown, ok = true, status = 200): LookupFetch =>
  async (url: string) => {
    assert.equal(url, 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard');
    return { ok, status, json: async () => body };
  };

describe('Kevo sports scores: lookup', () => {
  it('reports final, live and upcoming matches', async () => {
    const r = await getSportsScores(mockFetch(ESPN_BODY));
    assert.equal(r.ok, true);
    assert.equal(r.scores?.length, 3);
    assert.deepEqual(
      r.scores?.map((s) => [s.home, s.away, s.status, s.detail]),
      [
        ['Everton', 'Fulham', 'final', 'full time'],
        ['Newcastle', 'Sunderland', 'live', '72 minutes in'],
        ['Spurs', 'Arsenal', 'scheduled', 'starts 7:30 PM'],
      ]
    );
    assert.equal(
      r.speech,
      'Premier League scores, sir. Everton 2, Fulham 2 — full time. Newcastle 2, Sunderland 1 — 72 minutes in. Spurs vs Arsenal — starts 7:30 PM.'
    );
  });

  it('says so on a day with no matches, instead of inventing scores', async () => {
    const r = await getSportsScores(mockFetch({ events: [] }));
    assert.equal(r.ok, false);
    assert.match(r.speech, /No Premier League matches today/);
  });

  it('says so when the service answers an error or never answers', async () => {
    const err = await getSportsScores(mockFetch({}, false, 429));
    assert.equal(err.ok, false);
    assert.match(err.speech, /scores service answered 429/);
    const hanging: LookupFetch = () => new Promise<never>(() => {});
    const started = Date.now();
    const r = await getSportsScores(hanging, 50);
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
    assert.equal(r.ok, false);
    assert.match(r.speech, /did not answer/);
  });
});

describe('Kevo sports scores: parsing', () => {
  it('parses the score forms', () => {
    assert.equal(isSportsRequest("what's the score"), true);
    assert.equal(isSportsRequest('what is the score'), true);
    assert.equal(isSportsRequest('football scores'), true);
    assert.equal(isSportsRequest('soccer scores'), true);
    assert.equal(isSportsRequest('sports update'), true);
    assert.equal(isSportsRequest('live scores'), true);
  });

  it('does not steal other requests', () => {
    assert.equal(isSportsRequest('check the cricket score'), false);
    assert.equal(isSportsRequest('play music'), false);
    assert.equal(isSportsRequest('how did i do on the test'), false);
  });
});

describe('Kevo sports scores: actions and voice', () => {
  it('executes sports_scores via executeKevoAction', async () => {
    assert.ok(getActionByName('sports_scores'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ESPN_BODY }) as any;
    try {
      const res = await executeKevoAction('sports_scores', {}, { onlineLookupsEnabled: () => true } as any);
      assert.equal(res.handled, true);
      assert.match(res.speechReply, /Everton 2, Fulham 2 — full time/);

      const off = await executeKevoAction('sports_scores', {}, { onlineLookupsEnabled: () => false } as any);
      assert.match(off.speechReply, /Online lookups are off/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ESPN_BODY }) as any;
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      } as any);
      const res = await agent.processVoiceInput("what's the score?");
      assert.equal(res.actionName, 'sports_scores');
      assert.match(res.speechReply, /Premier League scores, sir\. Everton 2, Fulham 2 — full time/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stays off until online lookups are on, and sends nothing until then', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => ESPN_BODY } as any;
    };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => false,
      } as any);
      const res = await agent.processVoiceInput('football scores');
      assert.equal(res.actionName, 'sports_scores');
      assert.match(res.speechReply, /Online lookups are off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
