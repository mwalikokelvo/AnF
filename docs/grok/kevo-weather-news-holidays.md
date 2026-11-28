# grok/kevo-weather-news-holidays

Adds three new instant Kevo capabilities that were missing:

1. **Weather** (`kevo-weather.ts`) — Open-Meteo free API, no key. Supports place name or auto. Formats spoken report with temp, condition, wind, humidity.
2. **Public holidays** (`kevo-holidays.ts`) — Nager.Date free API. List or next holiday for a country code.
3. **News headlines** (`kevo-news.ts`) — BBC RSS feeds (general/tech/world). Top 5 titles spoken.

All follow existing `onlineGet` + free/no-key pattern (like currency). Integration into `kevo-actions.ts` and phrase list remains for the reviewer; modules are self-contained and testable.

Why: Completes common voice-assistant daily utilities (weather/news/calendar-adjacent) without new deps or telemetry, staying local-first and offline-capable where possible.

Differences vs original assistants: no location permission auto-use yet (fallback city), no personalized news, RSS only (not full article body).
