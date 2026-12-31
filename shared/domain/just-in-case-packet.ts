// Just-in-case packet: a locator/checklist summary the user fills in
// on-device so family can find people, things, and original documents.
// This is NOT legal drafting or advice: it records where real documents
// live, never recreates them. Pure functions, no network, no model calls;
// answers stay in the caller's local store unless the user exports them.

export const PACKET_LABEL = 'Locator summary, not a legal document';
export const PACKET_STORAGE_KEY = 'anf-just-in-case-packet-v1';
const MAX_ANSWER = 2000;

export interface PacketQuestion { id: string; prompt: string }
export interface PacketSection {
  id: string; title: string; questions: PacketQuestion[];
}

export const PACKET_SECTIONS: PacketSection[] = [
  { id: 'who-to-call', title: 'Who to call', questions: [
    { id: 'first-call', prompt: 'Who should be called first? (name, relationship, phone)' },
    { id: 'also-call', prompt: 'Who else should be told, and how to reach them?' },
  ]},
  { id: 'where-things-are', title: 'Where things are', questions: [
    { id: 'important-things', prompt: 'Where are the important things kept? (keys, safe, files, valuables — locations only, no combinations)' },
    { id: 'home-notes', prompt: 'Anything about the home someone would need to know? (shutoffs, pets, plants — no alarm codes)' },
  ]},
  { id: 'accounts', title: 'Accounts that exist', questions: [
    { id: 'account-list', prompt: 'Which accounts exist, and at which institutions? (names only — no passwords or full account numbers)' },
    { id: 'bills', prompt: 'Which bills or subscriptions keep running, and how are they paid?' },
  ]},
  { id: 'documents', title: 'Documents checklist', questions: [
    { id: 'originals', prompt: 'Where do the original documents live? (folder, safe, lawyer, bank box)' },
    { id: 'copies', prompt: 'Who already holds copies, if anyone?' },
  ]},
  { id: 'wishes', title: 'Wishes', questions: [
    { id: 'care-wishes', prompt: 'If you could not speak for yourself, where is your healthcare directive, and what should family know? (this packet does not replace that directive)' },
    { id: 'gathering-wishes', prompt: 'Any wishes for a gathering, service, or burial/cremation?' },
  ]},
  { id: 'people-and-pets', title: 'People and pets', questions: [
    { id: 'dependents', prompt: 'Who depends on you day to day, and who steps in for them?' },
    { id: 'pets', prompt: 'Pets: names, food, vet, and who takes them?' },
  ]},
  { id: 'digital', title: 'Digital life', questions: [
    { id: 'devices', prompt: 'Which devices exist, and where are they? (no passcodes here)' },
    { id: 'online-accounts', prompt: 'Which online accounts matter, and is a password manager or legacy contact set up? (where, not the password)' },
  ]},
  { id: 'notes', title: 'Notes for family', questions: [
    { id: 'first-days', prompt: 'What should family do in the first few days?' },
    { id: 'anything-else', prompt: 'Anything else they should know?' },
  ]},
];

export type DocStatus = 'present' | 'missing' | 'unknown';
export interface DocCheck { id: string; label: string }
export const DOC_CHECKS: DocCheck[] = [
  { id: 'will', label: 'Will' },
  { id: 'beneficiaries', label: 'Beneficiary designations reviewed' },
  { id: 'power-of-attorney', label: 'Power of attorney' },
  { id: 'healthcare-directive', label: 'Healthcare directive / living will' },
  { id: 'insurance', label: 'Insurance policies' },
  { id: 'identity-documents', label: 'Identity documents (passport, birth certificate)' },
];

export interface PacketAnswers {
  answers: Record<string, string>;
  docs: Record<string, { status: DocStatus; location: string }>;
}

export function emptyPacket(): PacketAnswers {
  return { answers: {}, docs: {} };
}

const QUESTION_IDS = new Set(PACKET_SECTIONS.flatMap((s) => s.questions.map((q) => q.id)));
const DOC_IDS = new Set(DOC_CHECKS.map((d) => d.id));
const STATUSES: DocStatus[] = ['present', 'missing', 'unknown'];

// Keep only known ids and bounded strings, whatever was on disk.
export function normalizePacket(raw: unknown): PacketAnswers {
  const out = emptyPacket();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const answers = (r.answers ?? {}) as Record<string, unknown>;
  for (const [id, v] of Object.entries(answers)) {
    if (QUESTION_IDS.has(id) && typeof v === 'string') {
      out.answers[id] = v.replace(/\f/g, ' ').slice(0, MAX_ANSWER);
    }
  }
  const docs = (r.docs ?? {}) as Record<string, unknown>;
  for (const [id, v] of Object.entries(docs)) {
    if (!DOC_IDS.has(id) || !v || typeof v !== 'object') continue;
    const d = v as Record<string, unknown>;
    const status = STATUSES.includes(d.status as DocStatus)
      ? (d.status as DocStatus) : 'unknown';
    out.docs[id] = {
      status,
      location: typeof d.location === 'string' ? d.location.replace(/[\r\n\f]+/g, ' ').slice(0, MAX_ANSWER) : '',
    };
  }
  return out;
}

export interface ChecklistRow {
  id: string; label: string; status: DocStatus; location: string;
}
export function completeness(packet: PacketAnswers): ChecklistRow[] {
  return DOC_CHECKS.map((d) => {
    const entry = packet.docs[d.id];
    return {
      id: d.id, label: d.label,
      status: entry?.status ?? 'unknown',
      location: entry?.location ?? '',
    };
  });
}

export function packetProgress(packet: PacketAnswers): { answered: number; total: number } {
  const total = QUESTION_IDS.size;
  const answered = [...QUESTION_IDS].filter((id) => packet.answers[id]?.trim()).length;
  return { answered, total };
}

// One page per chosen section, in catalogue order, each page labelled.
// Unknown section ids are ignored; no chosen sections means no pages.
export function renderPacketPages(
  packet: PacketAnswers, chosenSectionIds: string[], dateLabel = '',
): string[] {
  const chosen = new Set(chosenSectionIds);
  const pages: string[] = [];
  for (const section of PACKET_SECTIONS) {
    if (!chosen.has(section.id)) continue;
    const lines = [PACKET_LABEL, '', `Just in case — ${section.title}`, ...(dateLabel ? [`Updated: ${dateLabel}`] : []), ''];
    for (const q of section.questions) {
      lines.push(q.prompt);
      lines.push(packet.answers[q.id]?.trim() || '— not filled in');
      lines.push('');
    }
    if (section.id === 'documents') {
      lines.push('Completeness checklist (existence and location only):');
      for (const row of completeness(packet)) {
        const where = row.location.trim() ? ` — ${row.location.trim()}` : '';
        lines.push(`- ${row.label}: ${row.status}${where}`);
      }
      lines.push('');
    }
    lines.push(PACKET_LABEL);
    pages.push(lines.join('\n'));
  }
  return pages;
}

// Form feed between pages so printers/exports keep page breaks.
export function renderPacketText(
  packet: PacketAnswers, chosenSectionIds: string[], dateLabel = '',
): string {
  return renderPacketPages(packet, chosenSectionIds, dateLabel).join('\n\f\n');
}

// Local store seam: the panel passes localStorage; tests pass a Map.
// Nothing here touches the network or any model.
export interface PacketStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export function loadPacket(store: PacketStore): PacketAnswers {
  try {
    const raw = store.getItem(PACKET_STORAGE_KEY);
    return raw ? normalizePacket(JSON.parse(raw)) : emptyPacket();
  } catch { return emptyPacket(); }
}
export function savePacket(store: PacketStore, packet: PacketAnswers): void {
  store.setItem(PACKET_STORAGE_KEY, JSON.stringify(normalizePacket(packet)));
}
export function deletePacket(store: PacketStore): void {
  store.removeItem(PACKET_STORAGE_KEY);
}

// Strict snapshot seam for a mounted editor. Unlike loadPacket, storage errors
// must not look like an empty record; compare the exact serialized value.
// A storage-unavailable getItem throw propagates. An unparseable record is
// different: it is reported as corrupt with its raw value retained, so the
// caller can block edits/preview (never silently overwrite it) while still
// removing that exact record via deleteCurrentPacket.
export interface PacketSnapshot {
  raw: string | null; packet: PacketAnswers; corrupt: boolean;
}
export function readPacketSnapshot(store: PacketStore): PacketSnapshot {
  const raw = store.getItem(PACKET_STORAGE_KEY);
  if (raw === null) return {raw, packet: emptyPacket(), corrupt: false};
  try {
    return {raw, packet: normalizePacket(JSON.parse(raw)), corrupt: false};
  } catch {
    return {raw, packet: emptyPacket(), corrupt: true};
  }
}

export function saveCurrentPacket(store: PacketStore, expected: string | null, packet: PacketAnswers): string | null {
  if (store.getItem(PACKET_STORAGE_KEY) !== expected) throw new Error('Packet changed');
  if (expected !== null) {
    try { JSON.parse(expected); } catch {
      throw new Error('Packet record is corrupt and unreadable; remove it before saving new answers');
    }
  }
  const raw = JSON.stringify(normalizePacket(packet));
  store.setItem(PACKET_STORAGE_KEY, raw);
  if (store.getItem(PACKET_STORAGE_KEY) !== raw) throw new Error('Packet save not verified');
  return raw;
}

export function deleteCurrentPacket(store: PacketStore, expected: string | null): void {
  if (store.getItem(PACKET_STORAGE_KEY) !== expected) throw new Error('Packet changed');
  deletePacket(store);
  if (store.getItem(PACKET_STORAGE_KEY) !== null) throw new Error('Packet removal not verified');
}
