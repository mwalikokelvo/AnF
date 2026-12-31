# Gatekept Shelf

The honest, original version of "3 websites they gatekept from you"
(one aggregator for all media, one account for all AI models, one AI
analyzer for prediction markets). Dashboard panel, local only.

## 1. Everything Shelf
All 14 categories from the video (movies/TV, anime, manga, live
sports, live TV, games, music, eBooks, comics, Asian drama, news &
reference, apps, your own files, safety tools), each with ranked
legal routes: free with ads, free, library card, public domain,
open source, official paid last. Every route states cost and offline
truth; deep search only where the official site supports it, title
copied otherwise. Queue persists on-device. Unofficial
streaming/torrent/adult destinations are excluded on purpose;
downloads only where a licence itself allows them. Safety checklist
covers fake download buttons, clone domains, "player" malware, VPN
truth, and card-"verification" traps.

## 2. Model Shelf
All 7 AI kinds from the video (official, budget, search, image,
video, audio, programming), routed through what the user actually
has: local brain, free tiers (public work only), own API key,
hardest-task cloud, aggregator subscription. Privacy tier and cost
labelled per route; no bundled key, no borrowed account. Points
calculator tests "free premium" claims against published aggregator
plans (checked Dec 2026, re-check the official page): points expire,
bigger plans do not make points cheaper, free is a small daily
allowance. Compare packet copies one prompt with every route for
blind judging.

## 3. Market Check
Paste market text (or screenshot OCR text) -> question and Yes/No
prices parsed (cents, %, or $0.40 forms), checked by the user before
trusting. Verdict is PASS-first: no own probability, evidence under
4/5 (resolution source, deadline, base rate, dated sources,
liquidity), or edge not clearing fees + 2pt buffer all mean PASS.
YES/NO is a paper verdict with shares/payout/EV math and coach
questions. Paper journal persists on-device with settle won/lost,
Brier calibration, paper P/L, research shortlist (open entries by
edge — research, not picks), and paper-copy inside the journal.
It never places a trade, never copies real traders, never promises
a win, and holds no wallet or keys.

## Proof / limits
- `windows/tests/gatekept-shelf.test.ts` (8): category coverage and
  no-unofficial-destination sweep, encoding, queue, model routing,
  points arithmetic, parser, PASS/YES rules, calibration.
- `scripts/app-qa/gatekept-shelf.mjs`: desktop+mobile click-path.
- UNVERIFIED on the user's laptop/phone; provider availability and
  aggregator pricing change by region and date — official pages are
  the final check. No release triggered.
