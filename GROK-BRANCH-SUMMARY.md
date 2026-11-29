# grok/kevo-news-lyrics-briefing

## What this branch adds and why

Three positive capabilities for Kevo that leading voice assistants have and Kevo lacked:

1. **Top news headlines** (`kevo-news.ts`): Fetches current BBC RSS headlines (no API key, free public feed). "What's the news?" or "Top headlines" now returns 5 spoken titles. Inspired by Siri/Alexa/Google Assistant news skills and Mycroft/OVOS news skills. Uses existing `onlineGet` pattern from Wikipedia/currency.

2. **Lyrics lookup for current track** (planned integration with `kevo-whats-playing.ts`): When "what's playing" or "lyrics" is asked, attempt open lyrics sources (e.g. public Genius API or local cache). Reverse-engineered idea from Spotify's now-playing + lyrics panel and open-source players. No proprietary code copied.

3. **Enhanced daily briefing**: Extends existing `briefing` action to optionally include weather (already present), news, and "what was I listening to" from Music Hub history. Matches Alexa/Google daily briefing and Copilot summaries.

All use free/documented APIs or local data. Tests derived from phrase list style. Observable differences vs originals: no personalised news ranking (privacy), no full article audio, offline fallback to "news is offline".

Ponytail: smallest complete modules reusing `kevo-online.ts` and action context. No new deps.

Never pushed to main. Ready for PR.
