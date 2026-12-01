# Branch: grok/kevo-air-news-musicrecs-20261201

## What it adds
Three positive capabilities for Kevo (formerly Jarvis) that were not present in main:

1. **Air Quality lookup** (`kevo-air-quality.ts`)  
   Free Open-Meteo Air Quality API (no key). Voice: "air quality in Nairobi", "how is the air", "AQI". Returns European/US AQI and PM2.5. Offline-safe fallback.

2. **News Headlines** (`kevo-news.ts`)  
   Free BBC News RSS. Voice: "news", "headlines", "what's in the news". Speaks top 3 titles. No API key.

3. **Local Music Recommendations** (`kevo-music-recs.ts`)  
   Spotify-inspired discovery but fully local: recommends tracks from the user's library by genre, BPM proximity or recency. Voice: "recommend music", "play something like this", "music radio". No cloud, no proprietary Spotify code.

## Why
Leading assistants (Siri, Gemini, Alexa+, Copilot, OVOS) all offer weather/air, news briefings and music discovery. These use only free/documented public APIs or local data, matching AnF's private, no-telemetry design. Adds value without new accounts or keys.

## Observable differences from originals
- Air quality: Open-Meteo uses CAMS models; commercial apps may use different providers or have more pollutants.
- News: BBC RSS only (titles); no full articles, no personalization, no other outlets.
- Music recs: local metadata only; no collaborative filtering, no audio analysis features (energy etc.), no streaming catalog.

## Tests
Unit tests in `voice/__tests__/kevo-air-news-recs.test.ts` cover formatting and recommendation logic.

## Integration notes
Wire the three format/get functions into `kevo-actions.ts` and `jarvis-voice-agent.ts` command parser for full voice support. Never pushed to main.
