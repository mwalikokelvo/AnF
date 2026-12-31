// Drive sharing audit + licensed public-file discovery (original).
//
// Truth this encodes (Google Drive / Docs Editors Help, checked 2026-12-27):
// - New files are Restricted by default; only invited people can open them.
// - "Anyone with the link" lets anyone holding the link open the file with
//   no sign-in, but search engines do NOT crawl or index it for that alone.
//   It becomes search-discoverable only if someone posts the link on a
//   public, crawlable page, or the file is published to the web.
// - So the viral claim "public files show up in Google search" is only
//   partly true: what search finds is files whose links were posted
//   publicly or that were published — not every link-shared file, and
//   never a Restricted file.
//
// Scope, by design: audit YOUR OWN sharing, and build discovery queries
// only for material you declare is public-domain, openly licensed, or
// your own. Nothing here fetches, lists, or imports anyone else's files.

export type SharingSetting = 'restricted' | 'anyone-link' | 'org' | 'published';
export type ShareRole = 'viewer' | 'commenter' | 'editor';

export interface OwnFile {
  name: string;
  setting: SharingSetting;
  role: ShareRole;
  /** True if the link was ever posted somewhere public (site, forum, social). */
  linkPostedPublicly: boolean;
}

export type Exposure = 'private' | 'link-only' | 'searchable' | 'org-wide';

export interface FileVerdict {
  name: string;
  exposure: Exposure;
  headline: string;
  fix: string;
}

export function verdictFor(file: OwnFile): FileVerdict {
  const name = file.name.trim() || '(unnamed file)';
  switch (file.setting) {
    case 'restricted':
      return {
        name, exposure: 'private',
        headline: 'Private. Only people you invited can open it; search cannot find it.',
        fix: 'No change needed. Re-check if you add people later.',
      };
    case 'org':
      return {
        name, exposure: 'org-wide',
        headline: 'Anyone in your school/work organisation with the link can open it.',
        fix: 'If that is wider than intended: Share → General access → Restricted, then invite named people.',
      };
    case 'published':
      return {
        name, exposure: 'searchable',
        headline: 'Published to the web. Anyone can open it and search engines may index it.',
        fix: 'To undo: File → Share → Publish to web → Stop publishing, then set General access to Restricted.',
      };
    case 'anyone-link': {
      if (file.linkPostedPublicly) {
        return {
          name, exposure: 'searchable',
          headline: 'Link was posted publicly, so search engines can crawl and index this file.',
          fix: 'Share → General access → Restricted. That kills the old link everywhere it was posted; invite named people instead.',
        };
      }
      const editNote = file.role === 'editor'
        ? ' Worse: link holders can EDIT it, not just view.'
        : '';
      return {
        name, exposure: 'link-only',
        headline: `Anyone holding the link can open it without signing in, but search does not index it unless the link is posted publicly.${editNote}`,
        fix: file.role === 'editor'
          ? 'Share → General access → Restricted, or at minimum drop the role to Viewer.'
          : 'Fine for a deliberate handout. For anything private: Share → General access → Restricted.',
      };
    }
  }
}

export interface AuditReport {
  verdicts: FileVerdict[];
  searchable: number;
  linkOnly: number;
  summary: string;
}

export function auditOwnFiles(files: OwnFile[]): AuditReport {
  const verdicts = files.map(verdictFor);
  const searchable = verdicts.filter((v) => v.exposure === 'searchable').length;
  const linkOnly = verdicts.filter((v) => v.exposure === 'link-only').length;
  const summary = files.length === 0
    ? 'No files checked yet. Add the files you are unsure about.'
    : searchable > 0
      ? `${searchable} of ${files.length} file(s) can be found through search. Fix those first.`
      : linkOnly > 0
        ? `None are search-findable. ${linkOnly} open for anyone holding the link — keep only if deliberate.`
        : `All ${files.length} file(s) checked are private or organisation-only.`;
  return { verdicts, searchable, linkOnly, summary };
}

/** Steps to find your own link-shared files inside Drive itself. */
export const AUDIT_STEPS: readonly string[] = [
  'Open Google Drive and sign in with the account you want to check.',
  'In Drive search, type owner:me and press Enter — that lists files you own.',
  'Open each file you do not remember sharing deliberately: Share button (top right).',
  'Read "General access": Restricted is private; "Anyone with the link" opens for link holders; published files are search-findable.',
  'For anything private, set General access to Restricted. The old link stops working immediately.',
  'Check folders too: a shared folder exposes everything inside it, including files added later.',
  'Repeat for every Google account you use (personal, school, work) — settings are per account.',
];

// --- Licensed discovery -------------------------------------------------

export type LicenceIntent = 'public-domain' | 'open-licence' | 'own-file' | 'unsure';

export interface DiscoveryRequest {
  topic: string;
  intent: LicenceIntent;
  /** Own-file self-check only: the name as it appears on the user's own
   *  files. Quoted into the query as the ownership predicate — web search
   *  has no owner: operator, so without this the query is generic public
   *  search and must be labelled as such. */
  ownerName?: string;
}

export interface DiscoveryResult {
  ok: boolean;
  query: string;
  reason: string;
  checks: string[];
}

const LICENCE_TERMS: Record<Exclude<LicenceIntent, 'unsure'>, string> = {
  'public-domain': '"public domain"',
  'open-licence': '("creative commons" OR CC0 OR "open licence" OR "open license")',
  'own-file': '',
};

/** Strip search operators a topic could smuggle in (site:, filetype:, quotes). */
export function cleanTopic(topic: string): string {
  return topic
    .replace(/\b(site|filetype|intitle|inurl|cache|link):\S*/gi, ' ')
    .replace(/["<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function buildDiscoveryQuery(req: DiscoveryRequest): DiscoveryResult {
  const topic = cleanTopic(req.topic);
  if (!topic) {
    return { ok: false, query: '', reason: 'Type a topic first, e.g. biology notes.', checks: [] };
  }
  if (req.intent === 'unsure') {
    return {
      ok: false, query: '',
      reason: 'Pick what you are allowed to use first. Public in search does not mean free to copy — ' +
        'a file can be findable and still fully copyrighted. Choose public domain, open licence, or your own file.',
      checks: [],
    };
  }
  const terms = LICENCE_TERMS[req.intent];
  const owner = req.intent === 'own-file' ? cleanTopic(req.ownerName ?? '') : '';
  const query = ['site:drive.google.com', topic, terms, owner ? `"${owner}"` : '']
    .filter(Boolean).join(' ');
  if (req.intent === 'own-file') {
    return {
      ok: true,
      query,
      reason: owner
        ? `Narrowed to files showing "${owner}" — your own publicly posted files the way a stranger would see them. A self-check, not a harvest; still confirm each result is really yours.`
        : 'No name given, so this is a generic public search: it can return anyone\u2019s publicly posted files, not only yours. Add the name as it appears on your files to narrow it to your own.',
      checks: [
        'Confirm the author shown on each result is you before treating it as your file.',
        'A file of yours that search can find was posted publicly or published — restrict it if that was not deliberate.',
        'Someone else\u2019s file in the results is not yours to import: findable is not a licence.',
      ],
    };
  }
  return {
    ok: true,
    query,
    reason: 'Licence terms are baked into the query so results skew to material you may reuse. Still verify each file.',
    checks: [
      'Open the file and find its licence statement inside it — the search result alone proves nothing.',
      'No licence statement = treat as copyrighted: read it, do not copy it into the app or redistribute it.',
      'Note the author and licence next to anything you keep, so the credit travels with it.',
    ],
  };
}

// --- Import licence gate --------------------------------------------------

export interface LicenceCheck {
  declared: LicenceIntent;
  licenceSeenInFile: boolean;
  attributionNoted: boolean;
}

export function importVerdict(check: LicenceCheck): { ok: boolean; reason: string } {
  if (check.declared === 'own-file') {
    return { ok: true, reason: 'Your own file: import freely.' };
  }
  if (check.declared === 'unsure' || !check.licenceSeenInFile) {
    return {
      ok: false,
      reason: 'Do not import yet. Findable in search is not a licence. Open the file and confirm a public-domain or open-licence statement inside it first.',
    };
  }
  if (!check.attributionNoted) {
    return {
      ok: false,
      reason: 'Licence confirmed — now note the author and licence beside the file before importing, so credit is never lost.',
    };
  }
  return { ok: true, reason: 'Licence seen in the file and attribution noted: import is clear.' };
}

// --- Checklist persistence (this device only) -----------------------------

export interface ChecklistStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const CHECKLIST_KEY = 'anf-drive-sharing-audit-v1';

export function loadChecklist(store: ChecklistStore): boolean[] {
  try {
    const raw = store.getItem(CHECKLIST_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return AUDIT_STEPS.map(() => false);
    return AUDIT_STEPS.map((_, i) => parsed[i] === true);
  } catch {
    return AUDIT_STEPS.map(() => false);
  }
}

export function saveChecklist(store: ChecklistStore, done: boolean[]): void {
  store.setItem(CHECKLIST_KEY, JSON.stringify(AUDIT_STEPS.map((_, i) => done[i] === true)));
}
