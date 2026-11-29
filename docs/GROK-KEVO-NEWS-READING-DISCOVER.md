# grok/kevo-news-reading-discover

## What this branch adds

Three new Kevo capabilities inspired by leading voice assistants (Siri, Alexa, Google, Copilot, OVOS) and Spotify-style discovery, implemented from public docs and free APIs only:

1. **News Briefing** (`kevo-news.ts`): “Kevo, what’s in the news?” pulls top headlines from BBC World RSS. No key, privacy-preserving.
2. **Reading Resume** (`kevo-reading-resume.ts`): “What was I reading?” queries local library/vault for last book and progress.
3. **Music Discover** (`kevo-music-discover.ts`): “Play something like [track]” uses free Audius search for similar titles. No proprietary Spotify code copied.

## Why

Fills gaps Kevo did not yet have: proactive news, personal reading memory, and open music recommendations. Matches user request for ≥3 positive features per branch, using documented free APIs.

## Observable differences vs originals

- No full multi-turn conversation memory beyond existing Kevo facts.
- Audius results are title-only (no direct playback control like Spotify Player API).
- News is RSS-only (no personalized feeds).
- Reading resume is a stub pending full vault wiring.

## Tests

`windows/tests/kevo-new-features.test.ts` covers formatting and null cases.

Never push to main. Claude or approved partner reviews and merges.
