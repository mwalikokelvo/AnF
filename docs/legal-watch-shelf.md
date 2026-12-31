# Legal Watch Shelf

Dashboard panel: type a movie / TV / anime title, get ranked legal
routes, open the official site. The honest version of "cancel
everything and watch free": free means your own shelf, ads, an antenna, a library card, or public
domain — never an unofficial aggregator. Unofficial aggregators are
never bundled, linked, or opened by the app.

- **Routes** (`shared/domain/legal-watch.ts`, 25 providers, every legal
  route class ranked owned-first to paid-last): your own shelf
  (discs/bought downloads/your files, fully offline), free with ads or
  broadcast (Tubi, Pluto TV, The Roku Channel, Plex free section,
  RetroCrush for classic anime, official YouTube uploads, antenna TV,
  PBS), free with a participating library card (Kanopy, hoopla) or a
  school/institution library, public domain (Internet Archive — check
  the item licence before keeping a copy), creator-direct (official
  channel/Patreon), rent/buy per title (Apple TV, Prime Video,
  Fandango at Home), and official paid subscriptions last (Netflix,
  Disney+/Hulu, Max, Paramount+/Peacock, Crunchyroll, HIDIVE). Each
  route states its real cost and offline truth; downloads are only
  ever where a service or licence allows. Catalogues rotate by
  licence and region; no legal free service guarantees a specific
  current title.
- **Opening**: official hosts only (allowlist in code). Deep search
  links only where proven (Archive, YouTube) and labelled Search;
  elsewhere the button is labelled manual search, opens the official
  home page, and reports truthfully whether the title copy worked.
  AnF cannot see those catalogues and never claims a title is there.
- **Archive check**: "Check Internet Archive now" really queries the
  archive.org public search API (8s timeout, archive.org already in
  CSP connect-src) and lists hits with item links; a hit does not
  prove public domain — the item licence is the final check. Offline
  failure is reported as no result, never as not-found.
- **Owned shelf**: titles the user owns persist on-device
  (`anf-legal-watch-owned-v1`); exact match makes the owned route say
  "You own this", a miss stays a labelled manual check.
- **Watchlist journey**: want → watching → done (tap the status),
  plus find-routes and remove per title. **Subscription audit**: local storage only
  (`anf-legal-watch-v1`); the audit shows monthly/yearly totals and
  what cancelling subscriptions not used this month would save.
  Only the Archive check fetches (the title goes to archive.org); watchlist/shelf/audit never leave the device.
- Tests: `windows/tests/legal-watch.test.ts` (7) + synthetic QA
  `scripts/app-qa/legal-watch.mjs` (desktop+mobile screenshots,
  anime route + watchlist + audit asserted). Device UNVERIFIED.
