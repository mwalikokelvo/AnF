# Model claim check

Before believing a "banned / free / beats everything" model video, check
the model at its primary source and check it fits this machine — before
any download.

`shared/domain/model-claim-check.ts` is pure: the caller fetches a
snapshot (repo found? gated? private? licence? file list with sizes) from
the primary source, and `checkModelClaim` returns one plain verdict:

- availability: available / gated / private / not-found (a "banned" claim
  is debunked or confirmed by the source, not by the video);
- the real quant ladder (GGUF weights only — vision towers, patches and
  imatrix files excluded), smallest first, each marked fits / too big
  against a RAM budget that reserves 1.5 GB for KV cache and runtime;
- refusal-removed (abliterated/uncensored/heretic) builds named plainly:
  never bundled or shipped, local research only;
- author benchmark claims flagged unverified until independently run;
- gated repos: a backup-mirror listing is not a download — only a mirror
  file whose SHA-256 matches the primary source counts.

Worked example (checked at the primary source 2026-12-25): the 27B
refusal-removed GGUF repos in the video were public and ungated
(Apache-2.0), so "banned" was false — but the smallest real quant was
11.7 GB, so on an 8.3 GB laptop the honest verdict is "available, but not
for this machine." No download follows from this check; model choice
still goes through the readiness gate and the user's word.
