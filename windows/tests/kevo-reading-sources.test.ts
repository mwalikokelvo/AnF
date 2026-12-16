import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  addUserReadingFeed,
  buildReadingQueueExport,
  fetchReadingBriefing,
  formatReadingBriefing,
  formatReadingSources,
  isReadingBriefingRequest,
  isReadingSourcesRequest,
  normalizeUserFeedUrl,
  parseAddReadingFeed,
  parseReadingFeedXml,
  redactReadingFeedAddress,
  READING_SOURCES,
  removeUserReadingFeed,
  userReadingFeeds,
} from '../src/workspace/jarvis/voice/kevo-reading-sources';
import { createKevoLog } from '../src/workspace/jarvis/kevo-log';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';

// Invented fixture content only — no real article text is bundled in tests.
const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel><title>Example Essays</title>
    <item>
      <title>Older &amp; Wiser</title>
      <link>https://example.com/essays/older</link>
      <dc:creator>A. Writer</dc:creator>
      <pubDate>Mon, 14 Dec 2026 06:00:00 GMT</pubDate>
      <description><![CDATA[<p>A short <b>summary</b> of the older essay.</p>]]></description>
      <content:encoded><![CDATA[<p>FULL TEXT THAT MUST NEVER BE READ ALOUD OR EXPORTED.</p>]]></content:encoded>
    </item>
    <item>
      <title>Newest Essay</title>
      <link>https://example.com/essays/newest</link>
      <pubDate>Tue, 15 Dec 2026 06:00:00 GMT</pubDate>
      <description>The newest summary.</description>
    </item>
    <item>
      <title>Duplicate</title>
      <link>https://example.com/essays/newest</link>
      <description>Same link again.</description>
    </item>
    <item>
      <title>Insecure Link</title>
      <link>http://example.com/essays/insecure</link>
      <description>Skipped: not https.</description>
    </item>
  </channel>
</rss>`;

const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>A Public-Domain Book</title>
    <link href="https://www.gutenberg.org/ebooks/12345"/>
    <author><name>An Old Author</name></author>
    <updated>2026-12-15T00:00:00Z</updated>
    <summary>Rights: Public domain in the USA.</summary>
    <content type="html">FULL BOOK TEXT THAT MUST NEVER BE READ.</content>
  </entry>
</feed>`;

beforeEach(async () => {
  for (const feed of await userReadingFeeds()) await removeUserReadingFeed(feed.id);
});

describe('reading sources catalogue', () => {
  it('covers Aeon, Substack, Gutenberg and Instapaper with access, feed pattern and terms', () => {
    assert.deepEqual(
      READING_SOURCES.map((s) => s.id),
      ['aeon', 'substack', 'gutenberg', 'instapaper'],
    );
    for (const source of READING_SOURCES) {
      assert.ok(source.what.length > 20, source.id);
      assert.ok(source.access.length > 10, source.id);
      assert.ok(source.feedPattern.length > 10, source.id);
      assert.ok(source.terms.length > 40, source.id);
      assert.match(source.homepage, /^https:\/\//);
    }
    const byId = Object.fromEntries(READING_SOURCES.map((s) => [s.id, s]));
    assert.match(byId.aeon.feedPattern, /aeon\.co\/feed\.rss/);
    assert.match(byId.aeon.access, /[Ff]ree/);
    assert.match(byId.substack.feedPattern, /<publication>\.substack\.com\/feed/);
    assert.match(byId.substack.terms, /paywall/);
    assert.match(byId.substack.terms, /never tries to get past/);
    assert.match(byId.gutenberg.feedPattern, /search\.opds/);
    assert.match(byId.gutenberg.terms, /public domain in the USA/i);
    assert.match(byId.instapaper.feedPattern, /Download/);
    assert.match(byId.instapaper.access, /Premium/);
  });

  it('speaks the catalogue and one source in detail, bundling nothing', () => {
    const all = formatReadingSources();
    for (const name of ['Aeon', 'Substack', 'Project Gutenberg', 'Instapaper']) assert.match(all, new RegExp(name));
    assert.match(all, /bundles none of their content/);
    assert.match(formatReadingSources('Substack'), /paywall/);
    assert.match(formatReadingSources('nope'), /do not have a reading source/);
  });

  it('parses catalogue and briefing phrasings without stealing news or habits', () => {
    for (const said of ['reading sources', 'what can i read', 'where can i read essays', 'reading catalogue', 'kevo, reading sources?']) {
      assert.equal(isReadingSourcesRequest(said), true, said);
    }
    for (const said of ['morning reading briefing', 'reading briefing', 'top essay', "today's top essay", 'give me the top essay']) {
      assert.equal(isReadingBriefingRequest(said), true, said);
    }
    for (const said of ['tell me the news', 'morning briefing', 'add reading to my habits', 'read my notes']) {
      assert.equal(isReadingSourcesRequest(said), false, said);
      assert.equal(isReadingBriefingRequest(said), false, said);
    }
  });
});

describe('user-added feeds only', () => {
  it('starts empty, adds https feeds, and refuses unsafe addresses', async () => {
    assert.deepEqual(await userReadingFeeds(), []);
    const feed = await addUserReadingFeed('https://aeon.co/feed.rss', 'Aeon');
    assert.ok(!('url' in feed), 'the saved-feed summary must never carry the address');
    assert.equal(feed.name, 'Aeon');
    assert.equal((await userReadingFeeds()).length, 1);
    for (const bad of [
      'http://aeon.co/feed.rss',
      'https://user:pass@example.com/feed',
      'https://localhost/feed',
      'https://localhost./feed',
      'https://0x7f000001/feed',
      'https://127.0.0.1/feed',
      'https://192.168.1.10/feed',
      'https://[::1]/feed',
      'https://example.com:8443/feed',
      'not a url',
    ]) {
      assert.equal(normalizeUserFeedUrl(bad), null, bad);
      await assert.rejects(() => addUserReadingFeed(bad), /not a feed address/);
    }
    assert.equal(await removeUserReadingFeed('Aeon'), true);
    assert.deepEqual(await userReadingFeeds(), []);
  });

  it('keeps a case-sensitive private feed token intact when adding by command', () => {
    const parsed = parseAddReadingFeed('Add reading feed https://www.instapaper.com/rss/AbC123xYz');
    assert.equal(parsed?.url, 'https://www.instapaper.com/rss/AbC123xYz');
    assert.equal(parseAddReadingFeed('add reading to my habits'), null);
    assert.equal(
      redactReadingFeedAddress('add reading feed https://www.instapaper.com/rss/SecretToken123'),
      'add reading feed [private feed address]',
    );
    assert.equal(redactReadingFeedAddress('open https://example.com/article'), 'open https://example.com/article');
    // The log choke point redacts even the listener's ignored-transcript path.
    const entries: Array<Record<string, unknown>> = [];
    const log = createKevoLog(async (entry) => { entries.push(entry); });
    log('ignored', { text: 'add reading feed https://www.instapaper.com/rss/SecretToken123', reason: 'window_closed' });
    assert.equal(entries[0].text, 'add reading feed [private feed address]');
    assert.ok(!JSON.stringify(entries).includes('SecretToken123'));
  });
});

describe('feed XML parsing: metadata and excerpt only', () => {
  it('reads RSS metadata newest-first, dedupes, and never touches full text', () => {
    const items = parseReadingFeedXml(RSS, 'Example Essays');
    assert.equal(items.length, 2);
    assert.equal(items[0].title, 'Newest Essay');
    assert.equal(items[1].title, 'Older & Wiser');
    assert.equal(items[1].author, 'A. Writer');
    assert.equal(items[1].excerpt, 'A short summary of the older essay.');
    assert.equal(items[1].published, '2026-12-14T06:00:00.000Z');
    assert.ok(!JSON.stringify(items).includes('FULL TEXT'));
  });

  it('reads Atom/OPDS entries the same way', () => {
    const items = parseReadingFeedXml(ATOM, 'Project Gutenberg');
    assert.equal(items.length, 1);
    assert.equal(items[0].author, 'An Old Author');
    assert.match(items[0].excerpt ?? '', /Public domain/);
    assert.ok(!JSON.stringify(items).includes('FULL BOOK TEXT'));
  });

  it('prefers the human-readable OPDS link over the download link', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Book</title>` +
      `<link rel="http://opds-spec.org/acquisition" href="https://www.gutenberg.org/ebooks/1.epub" type="application/epub+zip"/>` +
      `<link rel="alternate" href="https://www.gutenberg.org/ebooks/1" type="text/html"/>` +
      `<summary>Rights: Public domain in the USA.</summary></entry></feed>`;
    assert.equal(parseReadingFeedXml(xml)[0].url, 'https://www.gutenberg.org/ebooks/1');
  });

  it('reads single-quoted Atom link attributes', () => {
    const xml = `<feed xmlns='http://www.w3.org/2005/Atom'><entry><title>Quoted</title>` +
      `<link rel='alternate' href='https://example.com/quoted'/><summary>Preview.</summary></entry></feed>`;
    const items = parseReadingFeedXml(xml);
    assert.equal(items.length, 1);
    assert.equal(items[0].url, 'https://example.com/quoted');
  });

  it('never takes the excerpt from inside full-text XHTML content', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Essay</title>` +
      `<link rel="alternate" href="https://example.com/essay"/>` +
      `<content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><details><summary>ARTICLE BODY TEXT</summary></details></div></content>` +
      `<summary>The public preview.</summary></entry></feed>`;
    const items = parseReadingFeedXml(xml);
    assert.equal(items[0].excerpt, 'The public preview.');
    assert.ok(!JSON.stringify(items).includes('ARTICLE BODY TEXT'));
  });

  it('never discovers an entry embedded inside full-text content', () => {
    const xml = `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>` +
      `<item><title>Real Essay</title><link>https://example.com/real</link><description>Preview.</description>` +
      `<content:encoded><![CDATA[<entry><title>Example</title><link href="https://example.com/example"/><summary>Article-body text</summary></entry>]]></content:encoded></item>` +
      `</channel></rss>`;
    const items = parseReadingFeedXml(xml);
    assert.equal(items.length, 1);
    assert.equal(items[0].title, 'Real Essay');
    assert.ok(!JSON.stringify(items).includes('Article-body text'));
  });

  it('caps the excerpt', () => {
    const xml = `<rss><channel><item><title>Long</title><link>https://example.com/long</link><description>${'word '.repeat(200)}</description></item></channel></rss>`;
    const [item] = parseReadingFeedXml(xml);
    assert.ok((item.excerpt ?? '').length <= 281);
    assert.match(item.excerpt ?? '', /\u2026$/);
  });
});

describe('morning briefing and AnFBooks queue export', () => {
  it('briefs from user feeds, survives one failing feed, and never speaks a feed URL', async () => {
    await addUserReadingFeed('https://example.com/feed.rss', 'Example Essays');
    await addUserReadingFeed('https://private.example.com/rss/SecretToken123', 'Saved List');
    const result = await fetchReadingBriefing({
      fetchText: async (feed) => {
        if (feed.name === 'Saved List') throw new Error('down');
        return RSS;
      },
    });
    assert.equal(result.ok, true);
    assert.match(result.speech, /top essay, sir: Newest Essay/);
    assert.match(result.speech, /Saved List/);
    assert.ok(!result.speech.includes('SecretToken123'));
    assert.ok(!JSON.stringify(result.items).includes('SecretToken123'));
  });

  it('says plainly when no feed has been added', async () => {
    const result = await fetchReadingBriefing({ fetchText: async () => RSS });
    assert.equal(result.ok, false);
    assert.match(result.speech, /add reading feed/i);
    assert.match(formatReadingBriefing([]), /No reading in your feeds/);
  });

  it('exports OPML, CSV and JSON queues with metadata and links only', () => {
    const items = parseReadingFeedXml(RSS, 'Example Essays');
    const json = buildReadingQueueExport(items, 'json');
    assert.equal(json.filename, 'anf-reading-queue.json');
    const parsed = JSON.parse(json.content);
    assert.equal(parsed.kind, 'reading-queue');
    assert.equal(parsed.items[0].url, 'https://example.com/essays/newest');
    assert.ok(!json.content.includes('FULL TEXT'));

    const csv = buildReadingQueueExport(
      [{ title: '=SUM(A1:A2)', url: 'https://example.com/x', excerpt: 'a, "quoted" excerpt' }],
      'csv',
    );
    assert.match(csv.content, /^title,url,author,published,excerpt,source\r\n/);
    assert.match(csv.content, /"'=SUM\(A1:A2\)"/);
    assert.match(csv.content, /"a, ""quoted"" excerpt"/);

    const opml = buildReadingQueueExport(items, 'opml');
    assert.match(opml.content, /<opml version="2\.0">/);
    assert.match(opml.content, /htmlUrl="https:\/\/example\.com\/essays\/newest"/);
    assert.match(opml.content, /Older &amp; Wiser/);
    assert.ok(!opml.content.includes('FULL TEXT'));
  });
});

describe('wiring: voice dispatcher and tool action', () => {
  it('answers the catalogue and adds a feed through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true } as never);
    const catalogue = await agent.processVoiceInput('reading sources');
    assert.equal(catalogue.actionName, 'reading_sources');
    assert.match(catalogue.speechReply, /Aeon/);

    const added = await agent.processVoiceInput('add reading feed https://aeon.co/feed.rss');
    assert.equal(added.actionName, 'reading_sources');
    assert.match(added.speechReply, /Added aeon\.co/);
    assert.equal((await userReadingFeeds()).length, 1);
  });

  it('briefing with no feeds asks for one instead of inventing essays', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true } as never);
    const briefing = await agent.processVoiceInput('morning reading briefing');
    assert.equal(briefing.actionName, 'reading_sources');
    assert.match(briefing.speechReply, /add reading feed/i);
  });

  it('tool action: catalogue offline, briefing gated by online lookups, export shape', async () => {
    assert.ok(getActionByName('reading_sources'));
    const offline = { onlineLookupsEnabled: () => false } as never;
    const catalogue = await executeKevoAction('reading_sources', { mode: 'catalogue', source: 'Aeon' }, offline);
    assert.match(catalogue.speechReply, /aeon\.co\/feed\.rss/);

    const gated = await executeKevoAction('reading_sources', { mode: 'briefing' }, offline);
    assert.equal(gated.status, 'failure');
    assert.match(gated.speechReply, /Online lookups are off/);

    const listed = await executeKevoAction('reading_sources', { mode: 'list_feeds' }, offline);
    assert.match(listed.speechReply, /no reading feeds yet/);
  });
});
