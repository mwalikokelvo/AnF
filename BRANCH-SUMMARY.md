# Branch: grok/kevo-air-quality-news-music-stats

## What this branch adds and why

Three new capabilities for Kevo (AnF's voice assistant), inspired by leading voice assistants (Siri, Alexa, Google/Gemini, Copilot, OVOS) and Spotify-style personalization, using only free or local data. None of these existed in the current main.

1. **Air quality reports** (`kevo-air-quality.ts`)  
   Complements the existing Open-Meteo weather. Users can ask "what's the air quality in Berlin?" and get European AQI, category, and PM values. Why: most modern assistants pair weather with air quality for outdoor planning. Uses the free, no-key air-quality-api.open-meteo.com.

2. **Top Hacker News stories** (`kevo-hn-news.ts`)  
   "What's new on Hacker News?" or "tech news" returns the current top 5 stories with scores. Why: quick tech/news brief is a common assistant feature; HN API is free, no key, and fits AnF's privacy-first local model (only titles are fetched).

3. **Local music listening stats** (`kevo-music-stats.ts`)  
   Spotify-inspired "your top artists and tracks" computed entirely from local Music Hub listening history. Why: reverse-engineered the value of personalization without copying proprietary recommendation code or requiring a Spotify account. Fully offline and private.

Tests in `windows/tests/kevo-new-capabilities.test.ts` cover the pure functions and formatting.  
Integration into the voice agent / kevo-actions can be done in a follow-up PR (add intent parsers and tool definitions).  
Observable differences from any original: these are original implementations; no proprietary code was copied.

Never push to main — this is a feature branch for review.
