# grok/kevo-currency-news-music

## What this branch adds

Three new positive capabilities for Kevo (formerly Jarvis), researched from leading voice assistants (Siri, Alexa, Google, Mycroft/OVOS) and open APIs, implemented from scratch using free/documented sources (RSS feeds, Audius public API, pure Intl):

1. **News headlines** — Fetch and speak top world news from free public RSS (BBC, Reuters). Matches Alexa/Google "what's the news" behavior. Failure modes handled gracefully.

2. **Mood-based music recommendations** — Suggest open tracks from Audius by mood (happy, chill, energetic, focus). Inspired by Spotify recommendations and music skills in assistants, without copying proprietary code or using restricted Spotify endpoints.

3. **World clock / time in city** — Offline time queries for major cities (London, Tokyo, Nairobi, etc.). Matches common Siri/Alexa time zone features.

## Why

These expand Kevo's instant commands beyond existing ones (time, reminders, music play, history, advice, currency which is already present). All use free or offline methods, no new keys required for core use, fit the private local-first design. Tests cover formatting, empty results, and known/unknown inputs derived from expected assistant behaviors.

## Observable differences from originals

- News: limited to free RSS, not personalized or multi-source aggregation like commercial assistants.
- Music: open sources only (Audius), no Spotify catalog, no user listening history personalization.
- Clock: limited city list, pure local calculation, no DST edge cases beyond Intl.

REA setup was attempted but blocked by Node version in the agent environment (requires 22+). Research used public docs, changelogs, and open APIs instead. Partner (Claude) to review and push to main if approved.
