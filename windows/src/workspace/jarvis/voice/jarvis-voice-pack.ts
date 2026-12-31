/**
 * AnF Voice Pack & Speech Synthesis Profile Registry
 * Manages custom reference voice audio samples (cloned voices) and Web Speech / Neural TTS synthesis.
 */

export interface VoiceProfile {
  id: string;
  name: string;
  description: string;
  filename: string;
  isPersonaVoice?: boolean;
  accent?: string;
  style?: string;
  /** Which system voices suit this profile; the reference MP3 itself is not used to speak. */
  gender?: 'female' | 'male';
}

export const JARVIS_VOICE_PACK: readonly VoiceProfile[] = [
  {
    id: 'nath-british-calm',
    name: 'Nath (British & Calm - Classic AnF)',
    description: 'Engaging, British, polished and calm. True AI butler feel.',
    filename: 'Nath - engaging, british and calm.mp3',
    isPersonaVoice: true,
    accent: 'en-GB',
    gender: 'male',
    style: 'calm-butler',
  },
  {
    id: 'burt-deep-smooth',
    name: 'Burt (Deep, Smooth & Clear)',
    description: 'Deep, resonant, authoritative and articulate.',
    filename: 'Burt - deep, smooth and clear.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'authoritative',
  },
  {
    id: 'anf-gentle-bass',
    // The id is a stored preference and stays; the voice is shown as AnF.
    name: 'AnF (Gentle Bass)',
    description: 'Gentle, warm bass voice: the voice of AnF.',
    filename: 'AnF - gentle bass.mp3',
    accent: 'en',
    gender: 'male',
    style: 'comforting',
  },
  {
    id: 'dav-movie-trailer',
    name: 'Dav (Movie Trailer Narrator)',
    description: 'Dramatic, deep and cinematic narrator voice.',
    filename: 'Dav - movie trailer narrator.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'cinematic',
  },
  {
    id: 'cart-rugged',
    name: 'Cart (Rich, Smooth & Rugged)',
    description: 'Rich, textured masculine voice.',
    filename: 'Cart - rich, smooth and rugged.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'rugged',
  },
  {
    id: 'bria-resonant',
    name: 'Bria (Deep, Resonant & Comforting)',
    description: 'Deep, soothing and comforting presence.',
    filename: 'Bria - deep, resonant and comforting.mp3',
    accent: 'en-US',
    gender: 'female',
    style: 'comforting',
  },
  {
    id: 'jean-audiobook',
    name: 'Jean (Audiobook Narrator)',
    description: 'Clear, engaging storytelling cadence.',
    filename: 'Jean - audiobook narrator.mp3',
    accent: 'en-US',
    gender: 'female',
    style: 'narrative',
  },
  {
    id: 'aust-raspy',
    name: 'Aust (Deep, Raspy & Authentic)',
    description: 'Warm, raspy and authentic conversational tone.',
    filename: 'Aust - deep, raspy and authentic.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'conversational',
  },
  {
    id: 'bra-gentle',
    name: 'Bra (Gentle & Romantic)',
    description: 'Soft, gentle and melodic presence.',
    filename: 'Bra - romantic & gentle.mp3',
    accent: 'en-US',
    gender: 'female',
    style: 'gentle',
  },
  {
    id: 'lil-velvety',
    name: 'Lil (Velvety Actress)',
    description: 'Smooth, polished feminine actress cadence.',
    filename: 'Lil - velvety actress.mp3',
    accent: 'en-US',
    gender: 'female',
    style: 'expressive',
  },
  {
    id: 'seraf-sensual',
    name: 'Seraf (Melodic & Warm)',
    description: 'Warm, expressive, melodic vocal style.',
    filename: 'Seraf - sensual temptress.mp3',
    accent: 'en-US',
    gender: 'female',
    style: 'melodic',
  },
  {
    id: 'husky-bold',
    name: 'Husky (Engaging & Bold)',
    description: 'High energy, bold and engaging announcer style.',
    filename: 'Husky, engaging and bold.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'bold',
  },
  {
    id: 'grandpa',
    name: 'Grandpa (Wise & Gentle)',
    description: 'Wise, gentle, vintage storytelling voice.',
    filename: 'grandpa.mp3',
    accent: 'en-US',
    gender: 'male',
    style: 'storyteller',
  },
];

const PREF_VOICE_KEY = 'jarvis-active-voice-id';
let _memVoiceId: string | null = null;

/** AnF speaks as AnF unless the owner picks another voice. */
const DEFAULT_VOICE_ID = 'anf-gentle-bass';

export function getSelectedVoiceId(): string {
  if (_memVoiceId !== null) return _memVoiceId;
  try {
    const stored = (typeof localStorage !== 'undefined' && localStorage.getItem(PREF_VOICE_KEY)) || DEFAULT_VOICE_ID;
    // A stored id from before the Dec 31, 2026 rename is not in the pack;
    // it meant this same default voice, so resolve to it, never to nothing.
    return JARVIS_VOICE_PACK.some(v => v.id === stored) ? stored : DEFAULT_VOICE_ID;
  } catch {
    return DEFAULT_VOICE_ID;
  }
}

export function setSelectedVoiceId(id: string): void {
  _memVoiceId = id;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PREF_VOICE_KEY, id);
  } catch {}
}

export function getSelectedVoiceProfile(): VoiceProfile {
  const id = getSelectedVoiceId();
  return JARVIS_VOICE_PACK.find(v => v.id === id) || JARVIS_VOICE_PACK.find(v => v.id === DEFAULT_VOICE_ID) || JARVIS_VOICE_PACK[0];
}

/** Dev/build URL for a voice-pack MP3 (Vite serves /voice-pack/*). */
export function voicePackUrl(filename: string): string {
  return `/voice-pack/${encodeURIComponent(filename)}`;
}

export interface VoicePreviewResult {
  success: boolean;
  fallbackUsed: boolean;
  profile?: VoiceProfile;
}

/**
 * Validates the voice pack registry, ensuring all 13 profiles have required fields and non-empty filenames.
 */
export function verifyVoicePackRegistry(): { total: number; valid: boolean; profiles: readonly VoiceProfile[] } {
  const total = JARVIS_VOICE_PACK.length;
  const valid = total === 13 && JARVIS_VOICE_PACK.every(p => p.id && p.name && p.filename && p.gender);
  return { total, valid, profiles: JARVIS_VOICE_PACK };
}

/**
 * Preview a voice profile. If speaker is provided, delegates to speaker.playVoicePreview.
 */
export async function playVoicePreview(voiceId: string, speaker?: { playVoicePreview: (id: string) => Promise<VoicePreviewResult> }): Promise<VoicePreviewResult> {
  if (speaker && typeof speaker.playVoicePreview === 'function') {
    return speaker.playVoicePreview(voiceId);
  }
  // No speaker means nothing was played: report that, never a fake success,
  // and never substitute another profile for an unknown id.
  const prof = JARVIS_VOICE_PACK.find(v => v.id === voiceId);
  return { success: false, fallbackUsed: false, profile: prof };
}
