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
  against a RAM budget that reserves 1.5 GB for KV cache and runtime.
  Standard numbered GGUF shards are grouped by complete filename stem and
  all their weights are summed; missing, duplicate, conflicting, invalid or
  unknown-size sets are not assessed;
- refusal-removed (abliterated/uncensored/heretic) builds named plainly:
  never bundled or shipped, local research only;
- author benchmark claims flagged unverified until independently run;
- gated repos: no download eligibility or fit is assessed by this checker.
  Follow the primary source terms; no mirror or credential flow is provided.

Worked example (checked at the primary source 2026-12-25): the 27B
refusal-removed GGUF repos in the video were public and ungated
(Apache-2.0), so "banned" was false — but the smallest real quant was
11.7 GB, so on an 8.3 GB laptop the honest verdict is "available, but not
for this machine." No download follows from this check; model choice
still goes through the readiness gate and the user's word.

## Desktop Settings → Offline models → Check a model snapshot

Enter a public metadata JSON object with `repoId`, `found`, `gated`,
`isPrivate`, `license` and `files` (each has a `name` and `sizeGb`),
plus the model's usable RAM budget in GB, if known. Unknown values may
be null. The built-in synthetic example contains two 4 GB shards; with
a 6 GB budget the whole 8 GB set plus reserve does not fit. No secret
fields, account details or real model files are needed.

This is a size estimate from **supplied metadata, not a live source
check or runtime measurement**. No request, storage, download, model
selection or existing download path change follows. Closing the panel,
switching Settings category or leaving Settings clears the scratch input
and result. The numbered shard convention is
documented in the [GGUF format spec](https://github.com/ggml-org/ggml/blob/master/docs/gguf.md).
