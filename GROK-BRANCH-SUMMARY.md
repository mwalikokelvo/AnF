# grok/kevo-weather-news-playlist-2026

Adds three Kevo capabilities missing from current main:

1. **Weather** (`kevo-weather.ts`): current temp + code via Open-Meteo (no key, free). Default Berlin; extend with geocode later. Attribution in reply.
2. **News headlines** (`kevo-news.ts`): top 3 from BBC RSS, parsed minimally.
3. **Local playlist create** (`kevo-playlist.ts`): voice "create playlist X" helper for Music Hub.

Why: Matches leading assistants (Siri/Alexa/Gemini daily weather + news + media control) using only free/public APIs. Minimal code, reuses fetch. Tests cover playlist edge. Never push to main; partner reviews.

Observable differences: weather uses fixed lat/lon until location service; news is BBC-only; playlist is stub until wired to store.
