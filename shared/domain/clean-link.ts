// Clean-link: strip known tracking parameters from a pasted link,
// locally and deterministically. Nothing is fetched, followed, or sent
// anywhere: short links are NOT expanded (that would need a network
// request), and parameters we do not recognise are kept, because some
// of them make the page work (search terms, video id, page number…).
// The result names every parameter removed and every one kept, so the
// user can see exactly what changed before copying.

export interface CleanLinkResult {
  ok: boolean;
  /** The cleaned link (empty when ok is false). */
  cleaned: string;
  /** Names of tracking parameters removed, in the order found. */
  removed: string[];
  /** Names of parameters kept because they may be functional. */
  kept: string[];
  /** Plain-language problem when ok is false. */
  error: string;
  /** True when https:// had to be assumed for a bare domain. */
  assumedScheme: boolean;
}

// Prefix families that exist only to attribute a click to a campaign.
const TRACKING_PREFIXES = [
  'utm_', // Google Analytics campaign tags
  'mtm_', // Matomo campaign tags
  'pk_', // Piwik/Matomo legacy campaign tags
  'hsa_', // HubSpot ad tags
  'matomo_',
  'piwik_',
  'pd_rd_', // Amazon recommendation tracking
  'pf_rd_', // Amazon recommendation tracking
];

// Exact parameter names (compared lower-cased) that carry a click or
// share identifier rather than page content.
const TRACKING_PARAMS = new Set([
  'fbclid', // Facebook click id
  'gclid', 'dclid', 'gbraid', 'wbraid', 'gad_source', 'gad_campaignid',
  'srsltid', // Google shopping / search result id
  'msclkid', // Microsoft ads click id
  'twclid', // X/Twitter click id
  'ttclid', // TikTok click id
  'li_fat_id', // LinkedIn click id
  'yclid', // Yandex click id
  'epik', // Pinterest click id
  'igshid', 'igsh', // Instagram share id
  'mc_cid', 'mc_eid', // Mailchimp campaign / subscriber ids
  '_hsenc', '_hsmi', 'hsctatracking', // HubSpot
  'mkt_tok', // Marketo token
  'vero_id', 'wickedid', 'rb_clickid', 's_cid',
  '_ga', '_gl', // Google Analytics cross-domain linker
  'ref_src', 'ref_url', // share-source tags (plain "ref" is kept: it is
  // functional on some sites, e.g. branch or referral routing)
  'spm', 'scm', // Alibaba-family tracking
  'trk', 'trkcampaign', // LinkedIn / job-board tracking
  'icid',
  'share_id', 'shareid', 'shared_by', 'share_source',
  'si', // share id on video/music services (host-checked below for
  // other sites, where "si" can be a functional size/session value)
]);

// "si" is only treated as a share id on hosts known to use it that way.
const SI_SHARE_HOSTS = /(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/i;
// Amazon affiliate/recommendation tags are host-specific: "tag" is a
// functional filter on plenty of other sites, so it is kept elsewhere.
const AMAZON_HOST = /(^|\.)amazon\.[a-z.]+$/i;
// Only the affiliate/recommendation tags: search words, seller and
// quantity parameters stay, because removing them changes the page.
const AMAZON_PARAMS = new Set([
  'tag', 'linkcode', 'linkid', 'ref_', 'dib', 'dib_tag',
]);

function isTracking(name: string, host: string): boolean {
  const lower = name.toLowerCase();
  if (TRACKING_PREFIXES.some((p) => lower.startsWith(p))) return true;
  if (lower === 'si') return SI_SHARE_HOSTS.test(host);
  if (AMAZON_HOST.test(host) && AMAZON_PARAMS.has(lower)) return true;
  // YouTube's "feature=share" style tag; kept on other hosts.
  if (lower === 'feature' && SI_SHARE_HOSTS.test(host)) return true;
  return TRACKING_PARAMS.has(lower);
}

export function cleanLink(input: string): CleanLinkResult {
  const fail = (error: string): CleanLinkResult => ({
    ok: false, cleaned: '', removed: [], kept: [], error,
    assumedScheme: false,
  });
  const text = (input ?? '').trim();
  if (!text) return fail('Paste a link first.');
  if (/\s/.test(text)) {
    return fail('That looks like more than one link or some text. ' +
      'Paste a single link — nothing was changed.');
  }

  let assumedScheme = false;
  let url: URL;
  // host:port with no scheme parses as a scheme ("localhost:") in URL,
  // so catch that shape first and assume a scheme for it.
  const hostPort = /^(localhost|[\w-]+(?:\.[\w-]+)+):\d+([/?#].*)?$/i
    .exec(text);
  if (hostPort) {
    try {
      const scheme = /^localhost/i.test(text) ? 'http://' : 'https://';
      url = new URL(scheme + text);
      assumedScheme = true;
    } catch {
      return fail('That is not a link AnF can read. Nothing was changed.');
    }
  } else try {
    url = new URL(text);
  } catch {
    // Bare domain like example.com/page?utm_source=x — assume https,
    // but only when it really looks like a domain, never guess at text.
    if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(text)) {
      try {
        url = new URL('https://' + text);
        assumedScheme = true;
      } catch {
        return fail('That is not a link AnF can read. Nothing was changed.');
      }
    } else {
      return fail('That is not a link AnF can read. Nothing was changed.');
    }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return fail(`Links starting with ${url.protocol} are left alone — ` +
      'only http and https links are cleaned.');
  }

  const removed: string[] = [];
  const kept: string[] = [];
  // Collect first: deleting while iterating URLSearchParams skips entries.
  for (const name of [...url.searchParams.keys()]) {
    if (isTracking(name, url.hostname)) {
      if (!removed.includes(name)) removed.push(name);
    } else if (!kept.includes(name)) {
      kept.push(name);
    }
  }
  for (const name of removed) url.searchParams.delete(name);

  return {
    ok: true,
    cleaned: url.toString(),
    removed,
    kept,
    error: '',
    assumedScheme,
  };
}
