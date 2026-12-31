// Study Opening — Gregorian chant before reading/study.
// Honest framing is the feature: no frequency (432/528/963 Hz, binaural
// beats) is proven to open intelligence or raise IQ. Chant here is prayer
// plus calm attention; the reading that follows does the learning.
// Latin texts are medieval/traditional (public domain by age). English
// below is an original literal translation written for AnF. Audio files
// are bundled in the app (windows/src/assets/chant/, see SOURCES.txt
// there): three public-domain recordings and one CC BY-SA 3.0 recording,
// byte-identical to their Wikimedia Commons originals. Nothing is
// fetched at runtime; play works offline, in-app, one tap.

export interface Chant {
  id: string;
  title: string;
  /** What this chant asks for, in plain words. */
  intention: string;
  latin: string[];
  english: string[];
  /** Bundled file name under windows/src/assets/chant/. */
  audioFile: string;
  durationSeconds: number;
  /** Honest scope of the recording (excerpt vs full). */
  recordingNote: string;
  performer: string;
  licence: string;
  sourcePage: string;
  sha256: string;
  bytes: number;
}

export const STUDY_OPENING_HONESTY =
  'No frequency is proven to open intelligence. 432/528/963 Hz and ' +
  'binaural-beat claims are unproven for IQ. This shelf is chant as ' +
  'prayer and calm attention before study — then reading does the work.';

export const CHANTS: Chant[] = [
  {
    id: 'veni-creator-spiritus',
    title: 'Veni Creator Spiritus',
    intention: 'Come, Creator Spirit — visit the minds of your people. The Church’s prayer before study and solemn work.',
    latin: [
      'Veni, Creator Spiritus, mentes tuorum visita, imple superna gratia quae tu creasti pectora.',
      'Qui diceris Paraclitus, altissimi donum Dei, fons vivus, ignis, caritas, et spiritalis unctio.',
      'Tu septiformis munere, digitus paternae dexterae, tu rite promissum Patris, sermone ditans guttura.',
      'Accende lumen sensibus, infunde amorem cordibus, infirma nostri corporis virtute firmans perpeti.',
      'Hostem repellas longius pacemque dones protinus; ductore sic te praevio vitemus omne noxium.',
      'Per te sciamus da Patrem, noscamus atque Filium, teque utriusque Spiritum credamus omni tempore.',
      'Deo Patri sit gloria, et Filio, qui a mortuis surrexit, ac Paraclito, in saeculorum saecula. Amen.',
    ],
    english: [
      'Come, Creator Spirit, visit the minds of your people; fill with grace from above the hearts you created.',
      'You are called the Advocate, gift of God most high, living fountain, fire, love, and spiritual anointing.',
      'Sevenfold in your gifts, finger of the Father’s right hand, the Father’s promised gift, enriching throats with speech.',
      'Kindle light in our senses, pour love into our hearts, strengthen our weak bodies with lasting power.',
      'Drive the enemy far away and give peace at once; with you as our guide, may we avoid all harm.',
      'Through you may we know the Father, and know the Son, and believe in you, the Spirit of both, at all times.',
      'Glory to God the Father, and to the Son who rose from the dead, and to the Advocate, for ever and ever. Amen.',
    ],
    audioFile: 'veni-creator-spiritus.ogg',
    durationSeconds: 30,
    recordingNote: 'Short excerpt (30 s, opening) — not the full seven stanzas. Full Latin text is below to read or sing.',
    performer: 'Membeth (own work, 2010)',
    licence: 'Public domain (released by the recordist)',
    sourcePage: 'https://commons.wikimedia.org/wiki/File:Veni.creator.spiritus.ogg',
    sha256: '06f2469fed33701f6680d4dc626f41c8c02b9976dae8c7fad664eaa3ae0c44e9',
    bytes: 479272,
  },
  {
    id: 'veni-sancte-spiritus',
    title: 'Veni Sancte Spiritus',
    intention: 'Come, Holy Spirit — send light into darkness. The Pentecost sequence, asking for wisdom and understanding.',
    latin: [
      'Veni, Sancte Spiritus, et emitte caelitus lucis tuae radium.',
      'Veni, pater pauperum, veni, dator munerum, veni, lumen cordium.',
      'Consolator optime, dulcis hospes animae, dulce refrigerium.',
      'In labore requies, in aestu temperies, in fletu solatium.',
      'O lux beatissima, reple cordis intima tuorum fidelium.',
      'Sine tuo numine nihil est in homine, nihil est innoxium.',
      'Lava quod est sordidum, riga quod est aridum, sana quod est saucium.',
      'Flecte quod est rigidum, fove quod est frigidum, rege quod est devium.',
      'Da tuis fidelibus in te confidentibus sacrum septenarium.',
      'Da virtutis meritum, da salutis exitum, da perenne gaudium. Amen. Alleluia.',
    ],
    english: [
      'Come, Holy Spirit, and send from heaven a ray of your light.',
      'Come, father of the poor, come, giver of gifts, come, light of hearts.',
      'Best of comforters, sweet guest of the soul, sweet refreshment.',
      'Rest in labour, coolness in heat, comfort in weeping.',
      'O most blessed light, fill the inmost hearts of your faithful.',
      'Without your power there is nothing in us, nothing harmless.',
      'Wash what is soiled, water what is dry, heal what is wounded.',
      'Bend what is stiff, warm what is cold, guide what has strayed.',
      'Give your faithful who trust in you your sacred sevenfold gift.',
      'Give the reward of virtue, give a saving end, give everlasting joy. Amen. Alleluia.',
    ],
    audioFile: 'veni-sancte-spiritus.ogg',
    durationSeconds: 157,
    recordingNote: 'Full sequence recording (2 min 37 s).',
    performer: 'Membeth (own work, 2010)',
    licence: 'Public domain (released by the recordist)',
    sourcePage: 'https://commons.wikimedia.org/wiki/File:Veni.sancte.spiritus.ogg',
    sha256: '22aeb5b96f243dd2e416053d1fe59d74d143f49903028af79720f807ba8a0799',
    bytes: 2418909,
  },
  {
    id: 'o-sapientia',
    title: 'O Sapientia',
    intention: 'O Wisdom — come and teach us the way of prudence. The first Great O Antiphon (17 December).',
    latin: [
      'O Sapientia, quae ex ore Altissimi prodiisti, attingens a fine usque ad finem, fortiter suaviterque disponens omnia: veni ad docendum nos viam prudentiae.',
    ],
    english: [
      'O Wisdom, who came forth from the mouth of the Most High, reaching from end to end, ordering all things strongly and gently: come and teach us the way of prudence.',
    ],
    audioFile: 'o-sapientia.ogg',
    durationSeconds: 49,
    recordingNote: 'Full antiphon recording (49 s), monks of the Benedictine monastery of Olinda.',
    performer: 'Monks of the Benedictine monastery of Olinda; recordist anonymous (Commons uploader Amatnecks, 2009)',
    licence: 'Public domain (released by the recordist)',
    sourcePage: 'https://commons.wikimedia.org/wiki/File:OSapientiaJaymeAmatnecks.ogg',
    sha256: '845a278a1c1c3b2aa6a2da278257f9ae7e48d410cbd621b3cdfc2880e8a47ffe',
    bytes: 913238,
  },
  {
    id: 'salve-regina',
    title: 'Salve Regina',
    intention: 'Hail, holy Queen, Mother of mercy — turn your merciful eyes toward us. A closing, trusting prayer.',
    latin: [
      'Salve, Regina, mater misericordiae, vita, dulcedo, et spes nostra, salve.',
      'Ad te clamamus, exsules filii Evae. Ad te suspiramus, gementes et flentes in hac lacrimarum valle.',
      'Eia ergo, advocata nostra, illos tuos misericordes oculos ad nos converte.',
      'Et Iesum, benedictum fructum ventris tui, nobis post hoc exsilium ostende.',
      'O clemens, o pia, o dulcis Virgo Maria.',
    ],
    english: [
      'Hail, Queen, mother of mercy, our life, sweetness and hope, hail.',
      'To you we cry, exiled children of Eve. To you we sigh, mourning and weeping in this valley of tears.',
      'Come then, our advocate, turn your merciful eyes toward us.',
      'And after this exile show us Jesus, the blessed fruit of your womb.',
      'O merciful, O loving, O sweet Virgin Mary.',
    ],
    audioFile: 'salve-regina.ogg',
    durationSeconds: 190,
    recordingNote: 'Full antiphon recording (3 min 10 s), boys’ choir.',
    performer: 'Les Petits Chanteurs de Passy singing Salve Regina by Hermann of Reichenau (Hermann Contract)',
    licence: 'CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/) — attribution above, share-alike for adaptations; file bundled unmodified',
    sourcePage: 'https://commons.wikimedia.org/wiki/File:Petits_Chanteurs_de_Passy_-_Salve_Regina_de_Hermann_Contract.ogg',
    sha256: '582721705a78aa6b2b0dc9860d8a4b0006f51402d75ce88777d329cbbaed9d5c',
    bytes: 4812802,
  },
];

export const SILENCE_SECONDS = 60;

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Remaining silence from a start timestamp; pure so tests can prove it. */
export function silenceRemaining(startedAtMs: number, nowMs: number, totalSeconds = SILENCE_SECONDS): number {
  return Math.max(0, totalSeconds - (nowMs - startedAtMs) / 1000);
}

export const READING_PROMPT =
  'Now read: one abstract or one chapter section. Every word understood, ' +
  'gaps marked, one-sentence summary, one transfer to your life. ' +
  'Intelligence grows by reading, memory, education, skills — and money ' +
  'wisdom follows the same discipline.';

export function openingReceipt(chantTitle: string, listenedSeconds: number, silenceDone: boolean): string {
  return [
    '## Study Opening',
    `- Chant: ${chantTitle} (listened ${Math.round(listenedSeconds)}s in-app, bundled recording)`,
    `- Silence: ${silenceDone ? '1 minute completed' : 'not completed'}`,
    `- Next: ${READING_PROMPT}`,
  ].join('\n');
}
