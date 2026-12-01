# Branch Summary: grok/kevo-air-crypto-localrecs-20261201

This branch adds three new capabilities to Kevo that are not present on main (checked against existing grok/* branches and README):

1. **Air Quality lookup** (`kevo-air-quality.ts`): Uses the free Open-Meteo Air Quality API (no key) to report European/US AQI and PM2.5 for a location. Inspired by voice assistants that include environmental data in briefings.

2. **Crypto price** (`kevo-crypto.ts`): Uses free CoinGecko simple price endpoint for current USD price of coins like bitcoin. Useful instant command for market checks.

3. **Local music recommendations** (`kevo-local-recs.ts`): Offline "similar tracks" based on matching artist/genre/album from the local library. Reverse-engineered idea from Spotify-style recommendations without proprietary code or network.

**Integration notes** (for the owner/Claude to merge):
- Import and add three new actions to `KEVO_ACTIONS` in `windows/src/workspace/jarvis/voice/kevo-actions.ts`.
- Wire location for air quality via existing geolocation or user preference.
- Add tests from `kevo-new-features.test.ts` to the suite.
- All use free/documented APIs or pure local logic. No proprietary code copied.

**Why**: Expands Kevo's instant commands with practical, privacy-friendly features matching leading assistants (weather/environment, market info, personal media discovery) while staying local-first where possible.

Never pushed to main. Ready for review and selective merge.
