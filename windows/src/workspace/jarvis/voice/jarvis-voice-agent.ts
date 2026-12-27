/**
 * Kevo Autonomous Action & Intent Dispatcher
 * Parses natural spoken voice instructions and executes corresponding actions across the entire workspace.
 * When a voice instruction isn't an explicit command, it routes to local AI with conversational memory.
 */

import { appendJarvisTurn, clearJarvisHistory, getJarvisHistory, rememberFact, listFacts, deleteFact, clearFacts, type JarvisTurn } from './jarvis-memory';
import type { KevoActionStatus } from './kevo-actions';
import { getAllActions } from './kevo-actions';
import { recordCorrection } from '../../eval-case-store';
import { ONLINE_LOOKUPS_OFF, onlineGet, parseOnlineLookupsSwitch, type LookupFetch } from './kevo-online';
import { fetchJoke, isJokeRequest } from './kevo-joke';
import { diceOverLimitRequest, isFactRequest, parseDiceRequest, parseSpokenCount, randomFact, rollDice, SPOKEN_COUNT } from './kevo-fun';
import { isQuoteRequest, quoteOfTheDay } from './kevo-quote';
import { isCoinFlipRequest, flipCoin, parseNumberPickRequest, pickNumber } from './kevo-randomizer';
import { isPasswordRequest, parsePasswordLength, generatePassword } from './kevo-password';
import { isIpRequest, getPublicIp } from './kevo-ip';
import { parseSpellingRequest, spellWord, phoneticSpelling } from './kevo-spelling';
import { parseDefineRequest, lookupWord, formatDefinition } from './kevo-dictionary';
import { parseSleepTimerRequest, setSleepTimer, getSleepTimer, cancelSleepTimer } from './kevo-sleep-timer';
import {
  parsePomodoroRequest,
  startPomodoroVoice,
  getPomodoroVoiceStatus,
  extendPomodoroVoice,
  pausePomodoroVoice,
  resumePomodoroVoice,
  cancelPomodoroVoice,
} from './kevo-pomodoro';
import { parseTimezoneRequest, placeName, timeInPlace } from './kevo-timezone';
import { parsePartOfDayRequest, answerPartOfDay } from "./kevo-part-of-day";
import { parseMinuteRequest, answerMinute } from "./kevo-minute";
import { parseWeekdayRequest, answerWeekday } from "./kevo-weekday";
import { answerTrivia, askTrivia, fetchTrivia, isTriviaRequest, type TriviaQuestion } from './kevo-trivia';
import { parseTranslateRequest, translateFromEnglish } from './kevo-translate';
import { isWhatsPlayingRequest, formatWhatsPlaying } from './kevo-whats-playing';
import { parseLyricsRequest, formatLyricsReply, trackLabel } from './kevo-lyrics';
import { parsePodcastSearchRequest, searchPodcasts, formatPodcastSearchReply } from './kevo-podcasts';
import { parseSpotifySearchRequest, spotifySearchUrl, formatSpotifySearchReply } from './kevo-spotify-search';
import { isHistoryRequest, todayInHistory } from './kevo-history';
import { isRecapRequest, formatRecap } from './kevo-recap';
import { isRepeatRequest, lastAssistantReply } from './kevo-repeat';
import { isStatusRequest, statusReply } from './kevo-status';
import { kevoTurnForHistory } from './kevo-action-guard';
import { isAdviceRequest, randomAdvice } from './kevo-advice';
import { fetchHeadlines, isNewsRequest } from './kevo-news';
import { fetchHackerNewsTop, isHackerNewsRequest } from './kevo-hacker-news';
import {
  addUserReadingFeed,
  fetchReadingBriefing,
  formatReadingSources,
  isReadingBriefingRequest,
  isReadingSourcesRequest,
  parseAddReadingFeed,
  readingSourceNameFromRequest,
} from './kevo-reading-sources';
import { getCryptoPrice, isCryptoRequest } from './kevo-crypto';
import { getStockQuote, parseStockRequest } from './kevo-stocks';
import { getSportsScores, isSportsRequest } from './kevo-sports';
import { aqiCategory, formatAQISpeech, formatHolidaySpeech, geocodePlace, getNextHoliday, type AQIResult } from './kevo-weather';
import { isRecommendRequest, recommendSimilar, type TrackMeta } from './kevo-recommend';
import { parseQueueRequest, formatQueueAddReply, formatUpcomingReply, formatClearReply, isBareWhatsNext, nextReminder, formatNextReminderReply, formatRelativeNextReminder, type QueueVoiceResult } from './kevo-queue';
import { parsePlaylistRequest, formatPlaylistResult, formatPlaylistList, type PlaylistVoiceResult, type PlaylistSummary } from './kevo-playlist';
import { parseSpeedRequest, formatSpeedReply } from './kevo-speed';
import { parseLikedRequest } from "./kevo-liked";
import { parseLastSongRequest } from "./kevo-last-song";
import { parseShuffleRepeatRequest, formatShuffleResult, formatRepeatResult, formatPlaybackModes, type RepeatRequest } from './kevo-shuffle-repeat';
import { parseListeningStatsRequest, formatListeningStats, type ListeningStats } from './kevo-listening-stats';
import { parseMoodRequest, buildMoodQueue, formatMoodQueueReply, parseTimedMoodRequest, timedQueueLimit, type Mood } from './kevo-dj';
import { buildArtistRadioQueue, formatArtistRadioReply, isArtistRadioRequest } from './kevo-artist-radio';
import { parseRadioSearchRequest, searchRadioStationsVoice, formatRadioSearchReply } from './kevo-radio-search';
import { parseDiscoveryRequest, discoverMusic, formatDiscoveryReply } from './kevo-discovery';
import { parseAudiusRequest, searchAudiusTracks, formatAudiusResults } from '../../audius';
import { parseCurrencyRequest, convertCurrency, formatConversion } from './kevo-currency';
import type { RepeatMode } from '../../audio-queue';
import {
  createReminder,
  listReminders,
  cancelReminder,
  clearReminders,
  scheduleDailyBriefing,
  getDailyBriefingSchedule,
  cancelDailyBriefingSchedule,
  parseTimeOfDay,
  calculateNextDailyOccurrence,
  formatTimeOfDay,
} from './jarvis-schedule';
import {
  addItemsToShoppingList,
  listShoppingList,
  clearShoppingList,
  removeFromShoppingList,
  getShoppingListCount,
} from './kevo-shopping';
import { parseAlarmRequest, setAlarm, listAlarms, cancelAlarm, firstAlarmTomorrow, getAlarms } from './kevo-alarm';
import { addTodo, listTodos, completeTodo, clearCompletedTodos, clearTodoList, getTodoItems } from './kevo-todo-list';
import { cleanSpokenTitle } from './kevo-clean-title';
import { hideCurrentSong, filterHidden } from './kevo-hide-song';
import {
  addHabit,
  checkHabit,
  listHabits,
  formatHabits,
  removeHabit,
  clearHabits,
} from './kevo-habits';
import {
  startStopwatch,
  pauseStopwatch,
  stopStopwatch,
  resetStopwatch,
  lapStopwatch,
  stopwatchStatus,
} from './kevo-stopwatch';
import { answerDaysUntil, dateInDays, parseDaysTarget } from './kevo-days';
import { advancedCalc } from './kevo-advanced-calc';
import { startStepByStep, currentStep, nextStep, previousStep, explainMath, explainPercent, allSteps, clearSession, getSession, touchSession, sessionIdle } from "./kevo-steps";
import { isBatteryRequest, isSystemStatusRequest, getBatteryStatus, getSystemStatus } from './kevo-battery';
import { parseClipboardRequest, readClipboard, writeClipboard, formatClipboardReply, formatClipboardFailure } from './kevo-clipboard';
import { kevoLinkBus } from '../kevo-link-bus';
import { resolveKevoRoutine, type KevoRoutinePlan, type KevoRoutineStep } from './kevo-routines';
import { isTimerLeftRequest, formatTimersLeft, type RunningTimer } from './kevo-timer-left';
import { parseConversionRequest } from './kevo-unit-convert';
import { parseNoteInsert, formatNoteInsertReply, type NoteInsertRequest, type NoteInsertResult } from './kevo-note-insert';

export type JarvisAskAiResult =
  | string
  | {
      text: string;
      actionName?: string;
      status?: 'success' | 'failure' | 'unverified';
      verified?: boolean;
      reason?: string;
      error?: string;
    };

export interface JarvisActionContext {
  switchView: (view: string) => void;
  playMusic?: () => void;
  pauseMusic?: () => void;
  nextTrack?: () => void;
  /** Skips to the previous music track. */
  previousTrack?: () => void;
  /** Returns the currently playing or loaded music track from Music Hub, or null if nothing is playing. */
  getCurrentTrack?: () => { title: string; artist?: string; album?: string; genre?: string; year?: number; duration?: number; position?: number } | null;
  /** Returns true if music is currently playing (not paused). */
  isMusicPlaying?: () => boolean;
  /** Seeks the current track by a relative number of seconds (positive forward, negative back). Returns true if a track was seeking. */
  seekRelative?: (seconds: number) => boolean;
  /** Seeks the current track to the start. Returns true if done. */
  seekToStart?: () => boolean;
  /** The Music Hub library as plain track metadata, for "play something like this". Empty when the hub has no tracks. */
  getMusicLibrary?: () => TrackMeta[];
  /** Changes the Music Hub volume and returns the new level, 0 to 100. */
  setMusicVolume?: (change: VolumeRequest) => number;
  /** Returns the current Music Hub volume, 0 to 100. 0 means muted. */
  getMusicVolume?: () => number;
  searchMusic?: (query: string) => Promise<boolean>;
  /**
   * Plays the top YouTube search hit for the words in Music Hub's own embedded player (never the browser).
   * No query opens Music Hub's YouTube lane. Fails with 'offline' when online lookups are off, 'not-found' when nothing came back.
   */
  playYouTube?: (query?: string) => Promise<{ ok: boolean; title?: string; reason?: 'offline' | 'not-found' }>;
  /** Why the last `searchMusic` call failed ('preview-only' | 'not-found'), or null. Read after a false return so Kevo can say the real reason. */
  searchMusicFailure?: () => string | null;
  /** Named playlists in the Music Hub, with track counts. */
  listPlaylists?: () => PlaylistSummary[];
  /** Creates a named playlist; with a query, fills it with library tracks matching it. */
  createPlaylist?: (name: string, query?: string) => Promise<PlaylistVoiceResult>;
  /** Adds a track (library match first, else the top streaming hit) to a named playlist, creating it when needed. */
  addTrackToPlaylist?: (trackQuery: string, playlistName: string) => Promise<PlaylistVoiceResult>;
  /** Plays a named playlist from the Music Hub; streamed tracks rehydrate first, so it comes back with tracks. */
  playPlaylist?: (name: string) => Promise<PlaylistVoiceResult>;
  /** Turns Music Hub shuffle on or off (no argument toggles it); returns the new state. */
  /** Changes the Music Hub playback speed (a hub speed, or one step up/down); returns the speed before and after. */
  setPlaybackSpeed?: (change: { speed: number } | { step: 1 | -1 }) => { before: number; after: number };
  /** Starts the Music Hub's Liked mix (favorites) and returns how many tracks it has. */
  playLikedMix?: () => Promise<number>;
  /** Adds the current track to liked/favorites. Returns true if a current track was present. */
  likeCurrent?: () => boolean;
  /** Removes the current track from liked/favorites. Returns true if it was removed. */
  unlikeCurrent?: () => boolean;
  /** Number of liked songs. */
  getLikedCount?: () => number;
  /** True when the current track is in the liked/favorites list. */
  isCurrentLiked?: () => boolean;
  /** The track played just before the current one, or null. */
  getPreviousTrack?: () => { title: string; artist?: string } | null;


  getPlaybackSpeed?: () => number;
  setShuffle?: (on?: boolean) => boolean;
  /** Sets the Music Hub repeat mode ('cycle' steps off → all → track → off, like the Repeat button); returns the new mode. */
  setRepeat?: (mode?: RepeatRequest) => RepeatMode;
  /** Current Music Hub shuffle and repeat state. */
  getPlaybackModes?: () => { shuffle: boolean; repeat: RepeatMode };
  /** Listening stats from the Music Hub's real heard-seconds record: most-played tracks/artists and total listening time. */
  getListeningStats?: () => ListeningStats;
  /** Adds a library track to the Music Hub play queue (after the current track when `next`). */
  queueTrack?: (query: string, next: boolean) => Promise<QueueVoiceResult>;
  /** The Music Hub tracks still to play after the current one (first `limit`) and how many there are. */
  getUpcoming?: (limit?: number) => { tracks: { title: string; artist?: string }[]; total: number };
  /** Clears the Music Hub queue except the current track; returns how many were removed. */
  clearQueue?: () => number;
  /** Plays the given library tracks (matched by title and artist) as a queue, starting with the first; returns how many queued. */
  playTracks?: (tracks: TrackMeta[]) => Promise<{ ok: boolean; count: number }>;
  /** Fetches lyrics text for a track from LRCLIB (the Music Hub provider), or null when none exist. Never invents lyrics. */
  getLyricsForTrack?: (track: { title: string; artist?: string; album?: string; duration?: number }) => Promise<string | null>;
  searchVault?: (query: string) => Promise<string>;
  /** Optional access to workspace notes for vault telemetry. */
  notes?: any[];
  /** Null when the vault could not be read — never a measured zero. */
  getVaultNoteCount?: () => Promise<number | null> | number | null;
  /** Opens an installed app by name; resolves to the name of the app it opened. */
  openApp?: (name: string) => Promise<string>;
  openQuickCapture?: () => void;
  saveQuickNote?: (text: string) => Promise<void>;
  /** Puts `text` on a new line right after the one line matching `anchor` in the named saved note; writes nothing unless both match exactly once. */
  insertInNote?: (request: NoteInsertRequest) => Promise<NoteInsertResult>;
  /** Remembers a persistent fact in Kevo memory. */
  rememberFact?: (fact: string, category?: string) => Promise<unknown>;
  /** Lists remembered facts from Kevo memory. */
  listFacts?: (query?: string) => Promise<unknown[]>;
  /** Deletes a remembered fact by ID. */
  deleteFact?: (id: string) => Promise<boolean>;
  /** Clears all remembered facts. */
  clearFacts?: () => Promise<boolean>;
  /** Schedules a reminder in persistent schedule store. */
  createReminder?: (message: string, trigger_at: number, recurring?: string) => Promise<unknown>;
  /** Lists reminders from persistent schedule store. */
  listReminders?: (include_fired?: boolean) => Promise<unknown[]>;
  /** Cancels a scheduled reminder by ID or query keyword. */
  cancelReminder?: (idOrQuery: string) => Promise<boolean>;
  /** Snoozes the next pending reminder by the given minutes. Returns ok and optional message. */
  snoozeNextReminder?: (minutes: number) => Promise<{ ok: boolean; message?: string }>;
  /** Clears all reminders. */
  clearReminders?: () => Promise<boolean>;
  /** Schedules the recurring daily briefing. */
  scheduleDailyBriefing?: (timeStr: string) => Promise<any>;
  /** Gets active daily briefing schedule. */
  getDailyBriefingSchedule?: () => Promise<any | null>;
  /** Cancels the active daily briefing schedule. */
  cancelDailyBriefing?: () => Promise<boolean>;
  /**
   * Asks the AI. `onPart` receives each sentence as soon as it is written. `answerOnly`: Kevo judged the words not to be a
   * command, so the AI answers in words and any tool call it makes is not run.
   */
  askAI?: (query: string, options?: {
    history: JarvisTurn[]; onPart?: (text: string) => void; answerOnly?: boolean;
    /** The agent's spoken yes/no doors, per request. The desk copies context fields into a new object, so a door lent to the agent's own context never reaches the context askAI executes model tool calls with; these travel with the call itself. */
    requestApproval?: (approval: PendingApproval) => void;
    pendingApproval?: () => PendingApproval | null;
  }) => Promise<JarvisAskAiResult>;
  /** Stops the answer the AI is writing. */
  cancelAI?: () => void;
  /** Opens a web search for the words in the owner's browser. */
  searchWeb?: (query: string) => Promise<void>;
  /** Opens a web page (https only) in the owner's browser. */
  openUrl?: (url: string) => Promise<void>;
  /** Changes Kevo's voice to the named one, or to the next one when no name is given. Null when the name is not a voice. */
  changeVoice?: (name?: string) => string | null;
  /** The names of Kevo's voices. */
  voiceNames?: () => string[];
  /** Active local AI model label/id (e.g. "fast", "balanced", "Qwen 1.7B Q8"). */
  getActiveModel?: () => string;
  /** Sets the float HUD badge. */
  setFloatBadge?: (badge: string) => void;
  /** Says something later, on Kevo's own initiative (a timer going off). */
  announce?: (text: string) => void;
  triageSupport?: () => number;
  getBriefing?: () => Promise<string>;
  /** Today's weather, spoken. No place: the last place asked about; null when there is none yet (Kevo asks which city). */
  getWeather?: (place?: string, day?: 0 | 1) => Promise<string | null>;
  /** Today's air quality, spoken. No place: the last place asked about; null when there is none yet (Kevo asks which city). */
  getAirQuality?: (place?: string) => Promise<string | null>;
  /** Whether weather is on. On unless the owner said "turn off weather": weather sends the city to Open-Meteo. */
  weatherEnabled?: () => boolean;
  /** Fahrenheit when true (US English); the voice agent's direct Open-Meteo calls use it. Defaults to Celsius. */
  useFahrenheit?: () => boolean;
  /** Turns weather on or off, remembered on this computer. */
  setWeatherEnabled?: (on: boolean) => void;
  /** Whether online lookups (Wikipedia, dictionary, currency rates and the rest) are on. On unless the owner said "turn off online lookups". */
  onlineLookupsEnabled?: () => boolean;
  /** Turns online lookups on or off, remembered on this computer. */
  setOnlineLookupsEnabled?: (on: boolean) => void;
  notify?: (msg: string) => void;
  /** Currently pending approval request (H.4b). */
  pendingApproval?: () => PendingApproval | null;
  /** Parks an approval behind the spoken yes/no. Set by the voice agent itself, so the model path in kevo-actions confirms destructive clears through the same card the fast paths use. */
  requestApproval?: (approval: PendingApproval) => void;
  answerApproval?: (id: number | string, approved: boolean) => Promise<unknown> | void;
  /** When true, actions are simulated without performing real side effects (Phase 0 step 0.4b). */
  dryRun?: boolean;
  /** Injectable clock for tests; returns timestamp in milliseconds. Defaults to Date.now. */
  now?: () => number;
  /** Expiration time for follow-up questions/subjects in milliseconds. Defaults to 30,000 (30 s). */
  followUpExpiryMs?: number;
  /** Resolves a named routine ("run my morning routine") to its steps. Defaults to the Rust `kevo_resolve_routine` plan. */
  resolveRoutine?: (utterance: string) => Promise<KevoRoutinePlan | null>;
}

export interface PendingApproval {
  id: number | string;
  action: string;
  summary: string;
  answer?: (approved: boolean) => Promise<unknown> | void;
}

export interface ActionResult {
  handled: boolean;
  actionName: string;
  speechReply: string;
  data?: unknown;
  status?: KevoActionStatus;
  verified?: boolean;
  error?: string;
  reason?: string;
  verificationDetails?: string;
}

export function formatTrackRemaining(duration: number, position: number): string {
  const remaining = Math.max(0, duration - position);
  const mins = Math.floor(remaining / 60);
  const secs = Math.floor(remaining % 60);
  return mins > 0 ? `About ${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'} left.` : `About ${secs} second${secs === 1 ? '' : 's'} left.`;
}

export function formatIsLastTrack(totalUpcoming: number): string {
  return totalUpcoming === 0 ? 'Yes, this is the last song in the queue.' : 'No, there are more songs after this one.';
}

export function formatNextTrackTitle(title?: string): string {
  return title ? `Next is ${title}.` : 'There is no next song in the queue.';
}

function speakClock24(): string {
  const now = new Date();
  const time = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `It is ${time}.`;
}

function speakClock(): string {
  const now = new Date();
  const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `It is ${time}, sir.`;
}
function speakMoonPhase(): string {
  const now = new Date();
  // Approximate moon phase from a known new moon (2000-01-06). Local calculation only.
  const known = new Date(2000, 0, 6);
  const days = Math.floor((now.getTime() - known.getTime()) / 86400000);
  const cycle = 29.53058867;
  const phase = (days % cycle) / cycle;
  let name = "waning crescent";
  if (phase < 0.03 || phase > 0.97) name = "new";
  else if (phase < 0.22) name = "waxing crescent";
  else if (phase < 0.28) name = "first quarter";
  else if (phase < 0.47) name = "waxing gibbous";
  else if (phase < 0.53) name = "full";
  else if (phase < 0.72) name = "waning gibbous";
  else if (phase < 0.78) name = "last quarter";
  return `The moon is ${name}.`;
}


function speakDate(): string {
  const now = new Date();
  const date = now.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  return `Today is ${date}, sir.`;
}

const WORKSPACE_PLACES: Record<string, { view: string; action: string; say: string }> = {};
for (const [names, view, action, say] of [
  ['notes|my notes|quick capture|quick note|quick notes', 'home', 'navigate_notes', 'Opening your notes, sir.'],
  ['music|music hub|the hub|hub', 'music', 'navigate_music', 'Opening Music Hub.'],
  ['chat|assistant|chat assistant', 'chat', 'navigate_chat', 'Opening Chat assistant.'],
  ['writing|editor|writing editor', 'writing', 'navigate_writing', 'Opening Writing editor.'],
  ['documents|document|library|document library', 'documents', 'navigate_docs', 'Opening Documents.'],
  ['audio|studio|audio studio', 'audio', 'navigate_audio', 'Opening Audio Studio.'],
  ['kevo|jarvis|command center|kevo command center', 'jarvis', 'navigate_jarvis', 'Opening Kevo.'],
  ['home|dashboard', 'home', 'navigate_home', 'Opening Home.'],
  ['settings|setting', 'settings', 'navigate_settings', 'Opening Settings.'],
] as const) {
  for (const name of names.split('|')) WORKSPACE_PLACES[name] = { view, action, say };
}

/** Kevo's reply to a YouTube request played in Music Hub's embed: no `what` is "play/open YouTube". */
function youTubeInMusicHub(r: { ok: boolean; title?: string; reason?: string }, what?: string): ActionResult {
  if (r.ok) {
    const speechReply = !what ? 'Opening YouTube in Music Hub.' : r.title ? `Playing ${r.title} from YouTube in Music Hub.` : `Playing ${what} from YouTube in Music Hub.`;
    return { handled: true, actionName: what ? 'youtube_search' : 'open_youtube', speechReply, status: 'success', verified: true };
  }
  const speechReply = r.reason === 'offline' ? 'Online lookups are off, so I can\'t search YouTube. Turn them on in Settings.'
    : r.reason === 'not-found' ? `I couldn't find ${what} on YouTube.` : `I couldn't play ${what ?? 'YouTube'} in Music Hub.`;
  return { handled: true, actionName: 'youtube_search_failed', speechReply, status: 'failure', verified: false, reason: 'EXECUTION_FAILED' };
}

/** Websites Kevo opens by name ("play YouTube", "open Gmail") in the owner's browser. */
const SITES: Record<string, { url: string; name: string }> = {
  youtube: { url: 'https://www.youtube.com', name: 'YouTube' },
  google: { url: 'https://www.google.com', name: 'Google' },
  gmail: { url: 'https://mail.google.com', name: 'Gmail' },
};

/** "open Brave", "open browser, Brave browser", "launch the Chrome browser": every word names a browser. */
const BROWSER_WORDS = new Set(['the', 'my', 'a', 'an', 'web', 'browser', 'brave', 'chrome', 'google', 'firefox', 'edge', 'microsoft', 'opera', 'vivaldi']);
function opensOnlyABrowser(request: string): boolean {
  const m = /^(?:open|launch|start)\s+(.+?)[.!?]*$/i.exec(request.trim());
  const words = m ? m[1].toLowerCase().split(/[\s,]+/).filter(Boolean) : [];
  return words.length > 0 && words.some((w) => w !== 'google' && w !== 'microsoft' && BROWSER_WORDS.has(w) && !['the', 'my', 'a', 'an', 'web'].includes(w)) && words.every((w) => BROWSER_WORDS.has(w));
}
/** Requests that open a page in the browser: a site by name, a YouTube search or a web search. */
const WEB_REQUEST = /^(?:(?:open|play|go to|launch|start|show)\s+(?:the\s+)?(?:youtube|google|gmail)(?:\.com)?(?:\s+(?:website|site|page))?|(?:play|search|find|look up|watch|put on|show(?: me)?)\s+.+?\s+(?:on|in|from)\s+youtube|(?:search|look up)\s+youtube\s+for\s+.+|(?:search (?:the )?(?:web|internet|online) for|google|look up|search online for)\s+.+)[.!?]*$/i;

/** The start of something Kevo can do, as opposed to a question for the AI. */
// What may come before a command in its clause: filler, "please", or a polite "can you".
const REQUEST_LEAD = /^(?:(?:please|now|just|so|and|then|ok|okay|i want to|i'd like to|i (?:want|need) you to|go ahead and|let'?s)\s+)*(?:(?:can|could|would|will) you\s+(?:(?:please|just)\s+)*)?/;

// Inside a sentence: a fresh start that cancels a hanging "don't", a hypothetical quotation lead, a question word.
const CORRECTION = /^(?:on second thought|actually|now|instead|no wait|wait)\b/;
// "what if I say, ..." and "did you say, ..." quote a command; "I said, ..." and "as I was saying, ..." restate one.
const QUOTE_LEAD = /^(?:what|why|how|if|when|whenever|suppose|imagine|did|do|does|would|could|should|can|will|are|is|was|were|am)\b.*\b(?:say|says|said|saying|ask|asks|asked|asking)$/;
const QUESTION_WORD = /^(?:why|what|how|when|where|who|which)\b(?!\s+about\b|\s+you(?:'re| are) ready\b)/;
// All that may follow the command in its sentence: anything else ("skip this song if I later say go") is a condition.
const POLITE_TAIL = /^(?:[\s,]*(?:please|now|for me|if you (?:can|could)|thanks|thank you|kevo|sir))*[\s,]*$/;

/**
 * True when the last clause that decides about `phrase` is a request to Kevo: after the lead it matches `verb`
 * and nothing but politeness follows in its sentence ("skip this song if I later say go" is a condition).
 * A clause decides when it requests or refuses the action; one that only mentions it ("is the next song good?"),
 * a question ("do I need to skip this song?") or a quotation ("what if I say, tell me the time?") does not.
 * Within its sentence, a negation left hanging before a comma ("please don't, under any circumstances, skip it")
 * reaches it unless a correction comes between ("don't skip it, actually, skip it").
 */
function asksFor(lower: string, phrase: RegExp, verb: RegExp): boolean {
  let asked = false;
  for (const sentence of lower.match(/[^.;!?]+[.;!?]*/g) ?? []) {
    const parts = sentence.replace(/[.;!?]+$/, '').split(',').map((p) => p.trim());
    parts.forEach((part, at) => {
      const found = phrase.exec(part);
      if (!found) return;
      const before = parts.slice(0, at);
      if (before.some((p) => QUOTE_LEAD.test(p)) || (sentence.trim().endsWith('?') && before.some((p) => QUESTION_WORD.test(p)))) return;
      const clause = part.replace(REQUEST_LEAD, '');
      const command = verb.exec(clause);
      if (!command) {
        const slice = part.slice(0, found.index);
        if (/\b(?:not|don'?t|never)\b/.test(slice) && !/\b(?:know|sure|matter|care|mind|wonder|think|believe)\b/i.test(slice)) asked = false;
        return;
      }
      asked = POLITE_TAIL.test([clause.slice(command[0].length), ...parts.slice(at + 1)].join(','));
      for (let i = at - 1; asked && i >= 0 && !CORRECTION.test(parts[i]); i--) if (/\b(?:not|don'?t|never)$/.test(parts[i])) asked = false;
    });
  }
  return asked;
}

// A refused song or clock command ("can you not skip this song?", "please don't skip that track"). Only checked once the
// commands above have said no, so "I don't know, skip this song" never gets here. Reminders ("remind me not to skip ...",
// "don't forget to tell me the time at noon") and "why don't you skip this song?" are not refusals: the model may act.
const REFUSED_COMMAND = /\b(?:not|don'?t|never)\b[^.;!?]*\b(?:skip(?: (?:this|the|that))? (?:song|track)|next (?:song|track)|tell me the (?:current )?time)\b/;
const NOT_A_REFUSAL = /\b(?:remind|remember|forget)\b|\bwhy don'?t you\b/;
// Questions about whether the user/assistant should/did skip a track ("Should I skip this song?", "Did you skip the song?").
const NON_REQUEST_SKIP_QUESTION = /^(?:(?:should|can|could|may|might|must|do|did|will|would) (?:i|we)\b.*\b(?:skip(?: (?:this|the|that))? (?:song|track)|next (?:song|track))|did you\b.*\bskip(?: (?:this|the|that))? (?:song|track))\b/;

/** True when a sentence quotes a command after a lead-in like "did you say, ..." or "imagine I say, ...". */
function isQuotedCommand(lower: string): boolean {
  return (lower.match(/[^.;!?]+[.;!?]*/g) ?? []).some((sentence) => {
    const parts = sentence.replace(/[.;!?]+$/, '').split(',').map((p) => p.trim());
    return parts.slice(0, -1).some((part) => QUOTE_LEAD.test(part));
  });
}

const COMMAND_START = /^(?:open|launch|start|play|stream|pause|resume|skip|set|cancel|search|google|look up|go to|show|take a note|note that|write this down|remember|keep in mind|forget|remind me)\b/i;

/** "In the meantime, can you open Brave browser?" is the command "open Brave browser". A question stays as it is. */
export function stripLeadIn(text: string): string {
  const whole = text.trim();
  const rest = whole
    .replace(/^(?:(?:in the meantime|meanwhile|also|now|and|ok(?:ay)?|so|then)[\s,]+)*(?:(?:can|could|would|will) you|please|i (?:need|want) you to|go ahead and)(?:\s+(?:please|just))*[\s,]+/i, '')
    .replace(/[\s,]+please(?=[.!?]*$)/i, '')
    .replace(/\?+$/, '');
  return rest !== whole && COMMAND_START.test(rest) ? rest : whole;
}

/** A volume wish trailing a request ("play jazz radio, but not too loud", "set a timer, quietly"): split off as its own volume step, run after the rest. The comma or "but" keeps a song title ending in "loudly" intact ("play say it loudly" stays one request). */
const VOLUME_MODIFIER_SEP = String.raw`(?:,\s*(?:but\s+)?|\s+but\s+)`;
const VOLUME_MODIFIER_DOWN = new RegExp(`${VOLUME_MODIFIER_SEP}(?:not too loud(?:ly)?|quietly|softly|keep it (?:down|quiet)|at a low volume|on low volume|a (?:little|bit) quieter)[.!?]*$`, 'i');
const VOLUME_MODIFIER_UP = new RegExp(`${VOLUME_MODIFIER_SEP}(?:loudly|nice and loud|a (?:little|bit) louder)[.!?]*$`, 'i');

/** "open Brave and play YouTube" is two requests. Only split where a new command starts ("rock and roll" stays one). */
export function splitRequests(text: string): string[] {
  const parts = text
    .split(/,?\s+(?:and(?: then)?|then)\s+(?=(?:open|launch|start|play|stream|pause|set|search|google|look up|go to|show|take a note|skip|turn (?:it|the|up|down)|mute|unmute|louder|quieter|softer|volume|(?:what'?s|what is|how'?s|how is|check|tell me) (?:the )?(?:weather|time|clock|date|air quality|air(?= (?:in|for|at|near|today|now|tonight|like)|$))|weather (?:in|for|today|tomorrow|now)|weather (?:this|next|coming) week|will it rain|chance of rain|when (?:does|is) the sun (?:rise|set)|when (?:is|does)(?: the)? (?:sunrise|sunset)|sun(?:rise|set)(?: time)?|next (?:public )?holidays?|when is (?:the )?next (?:public )?holidays?|what(?:'s| is) (?:the )?next (?:public )?holidays?|(?:how many days until|days until)|what day (?:is it|will it be)|tell me (?:a|another) joke|joke|flip (?:a|the) coin|roll (?:a |the |some )?(?:dice|die)|roll \w*d\d+|dj (?:for|something)|artist radio|play (?:a |an )?radio|start (?:a |an )?radio|shuffle|turn shuffle (?:on|off)|turn (?:on|off) shuffle|repeat (?:this|the) (?:song|track)|repeat (?:all|off|on)|wake me|remind me|list (?:my |the )?(?:playlists|habits|to-do|todo|shopping|reminders|alarms|memories)|add .+ to (?:the |my )?(?:(?:shopping|to-do|todo) list|habits|playlist)|check off|(?:pomodoro|focus timer)(?: status)?|extend (?:the |my )?(?:pomodoro|focus)|cancel (?:the |my )?(?:pomodoro|focus timer|alarm|reminder)|stop (?:the )?stopwatch|stopwatch|(?:crypto|stock) price of|what(?:'s| is) the price of|(?:football|soccer|live) scores|what(?:'s| is) the score|what are the lyrics|lyrics(?: to| for)?|show(?: me)? the lyrics|sing along|find (?:a |some )?podcasts? (?:about|on)|podcasts? (?:about|on)|find (?:a |an |some )?(?:\w+ )?radio stations?|play (?:a |an )?(?:\w+ )?radio station|find .+ on spotify|spotify search|discover(?: new)? (?:music|songs?|tracks?)|find new music (?:like|about|on)|translate|define|convert|spell (?:the word )?|how (?:do you )?spell|remember\b|schedule (?:a |the )?(?:daily |morning )?briefing|create (?:a )?playlist|make a playlist|next (?:track|song)|previous (?:track|song)|(?:tell|give) me (?:the )?(?:latest )?(?:news|headlines)|(?:the )?(?:latest )?(?:news|headlines)|what(?:'s| is) (?:happening|the news|in the news)|hacker news|tech news|what(?:'s| is) new in tech|top stories (?:on|from) hacker news|trivia|quiz me|(?:ask|give|tell) me (?:a |another )?(?:trivia|quiz) question|(?:the )?time|(?:the )?clock|what(?:'s| is) playing|what song is this|what are we listening to|(?:what happened )?(?:today in history|on this day)|(?:(?:tell|give) me (?:some |a piece of )?|random |some )?advice)\b)/i)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3);
  // A trailing volume modifier belongs to the request it trails, not to its search query ("play jazz radio,
  // but not too loud" searched for "jazz radio, but not too loud" before). Strip it and run it as one
  // volume step after the rest; when several requests carry one, the last word wins.
  let modifier: 'up' | 'down' | null = null;
  const cleaned = parts.map((part) => {
    for (const [pattern, kind] of [[VOLUME_MODIFIER_DOWN, 'down'], [VOLUME_MODIFIER_UP, 'up']] as const) {
      const rest = part.replace(pattern, '').trim();
      if (rest && rest !== part) {
        modifier = kind;
        return rest;
      }
    }
    return part;
  });
  if (modifier) cleaned.push(modifier === 'up' ? 'turn the volume up a bit' : 'turn the volume down a bit');
  return cleaned;
}

/** A routine step as words the dispatcher already understands, or null when no voice action covers it (named plainly, never faked). */
export function routineStepUtterance(step: KevoRoutineStep): string | null {
  switch (step.action) {
    case 'pause_music':
      return 'pause the music';
    case 'play_music':
      return 'play music';
    case 'focus_timer': {
      const minutes = Number(/(\d+)/.exec(step.target)?.[1]);
      return `start a focus timer for ${Number.isFinite(minutes) && minutes > 0 ? minutes : 25} minutes`;
    }
    case 'open_view':
      return step.target ? `open ${step.target}` : null;
    case 'list_reminders':
      return 'list my reminders';
    default:
      return null;
  }
}

/** The Rust presets are named "morning briefing", "study mode" and "wrap up session"; "run my morning routine" is the same routine in the owner's words. */
export function routineResolveUtterance(text: string): string {
  return text
    .replace(/morning routine/i, 'morning briefing')
    .replace(/study routine/i, 'study mode')
    .replace(/(?:wrap[ -]?up|end of day) routine/i, 'wrap up session');
}

const ROUTINE_RUN = /^(?:(?:please\s+)?(?:run|start|do|begin|activate|trigger)\s+)?(?:my\s+|the\s+)?(.+?)\s+routine[.!?]*$/i;
const ROUTINE_PRESET = /^(?:activate\s+)?(study mode|wrap up session|end session|morning briefing)[.!?]*$/i;
/** A question about a routine ("what is my morning routine") is not a request to run it. */
const ROUTINE_QUESTION = /^(?:what|which|how|why|when|where|who|is|are|do|does|can|could|tell|show|list|describe|explain)\b/i;

/**
 * The routine a request runs ("run my morning routine" gives "morning"), or null. Synchronous on purpose:
 * `handle` calls this before any await, so a non-routine request still reaches the AI in the same tick —
 * a caller that abandons or answers the AI call right after `processVoiceInput` depends on that.
 */
export function routineRequestName(text: string): string | null {
  const trimmed = text.trim();
  if (ROUTINE_QUESTION.test(trimmed)) return null;
  const run = ROUTINE_RUN.exec(trimmed);
  // A routine name is a few words and is not another command: "play Morning Routine" is a song, and "remind me
  // about my evening routine" or "add stretching to my morning routine" only mention one.
  // No word limit (user approved Dec 13, 2026); runRoutine runs it only when a saved routine matches exactly.
  if (run && !COMMAND_START.test(run[1].trim())) return run[1].trim();
  const preset = ROUTINE_PRESET.exec(trimmed);
  return preset ? preset[1].trim() : null;
}

/** True when the requested routine name is the plan's name, allowing the owner's aliases (morning, study, wrap up, end of day). */
export function routineNameMatches(requested: string, planName: string): boolean {
  const clean = (s: string) => s.toLowerCase().replace(/[-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const want = clean(planName);
  const got = clean(routineResolveUtterance(requested + ' routine')).replace(/ routine$/, '');
  const aliases: Record<string, string> = { morning: 'morning briefing', study: 'study mode', 'wrap up': 'wrap up session', 'end of day': 'wrap up session' };
  return got === want || aliases[got] === want || clean(requested) === want;
}

export class JarvisVoiceAgent {
  private context: JarvisActionContext;

  constructor(context: JarvisActionContext) {
    this.context = context;
    // The agent owns the spoken yes/no, so it lends the context the door:
    // a model-chosen clear parks here instead of running unconfirmed.
    context.requestApproval = (approval) => this.setPendingApproval(approval);
    context.pendingApproval = () => this.currentApproval;
  }

  setContext(context: JarvisActionContext): void {
    this.context = context;
    context.requestApproval = (approval) => this.setPendingApproval(approval);
    context.pendingApproval = () => this.currentApproval;
  }

  /** Running countdown timers, with when each ends, for "how much time is left on the timer". */
  private timers = new Map<ReturnType<typeof setTimeout>, RunningTimer>();
  private lastSpoken = '';
  private generation = 0;
  /** What the previous request did, for follow-ups such as "open it" or naming the app after a miss. */
  private lastAction = '';
  private lastActionTime = 0;
  /** The app or thing last talked about, which "open it" refers to. */
  private lastSubject = '';
  private lastSubjectTime = 0;
  /** The trivia question Kevo just asked, which the next reply may answer. */
  private trivia: TriviaQuestion | null = null;

  private now(): number {
    return this.context.now ? this.context.now() : Date.now();
  }

  private pruneFollowUpState(): void {
    const limit = this.context.followUpExpiryMs ?? 30_000;
    const current = this.now();
    if (this.lastAction && current - this.lastActionTime > limit) {
      this.lastAction = '';
    }
    if (this.lastSubject && current - this.lastSubjectTime > limit) {
      this.lastSubject = '';
    }
  }

  /** Things Kevo can answer or do without the AI. Null when the request is not one of them. */
  private quickAnswer(text: string): ActionResult | null {
    const lower = text.toLowerCase().replace(/[.!?]+$/, '').trim();
    const done = (
      actionName: string,
      speechReply: string,
      details?: { status?: KevoActionStatus; verified?: boolean; error?: string; reason?: string; verificationDetails?: string }
    ): ActionResult => {
      const res: ActionResult = { handled: true, actionName, speechReply };
      if (details?.status !== undefined) res.status = details.status;
      if (details?.verified !== undefined) res.verified = details.verified;
      if (details?.error !== undefined) res.error = details.error;
      if (details?.reason !== undefined) res.reason = details.reason;
      if (details?.verificationDetails !== undefined) res.verificationDetails = details.verificationDetails;
      return res;
    };

    if (/^(stop|cancel|never mind|nevermind|be quiet|quiet|that's all|thats all|thank you|thanks)$/.test(lower)) return { handled: true, actionName: 'dismiss', speechReply: '' };
    // Just a greeting or its name, however the recogniser spelled it: Kevo answers that it is there.
    // "Calvo" is the name misheard too (see processVoiceInput).
    if (/^(hey|hi|hello|ok|okay|yo)?[\s,]*(there|[kc][aeiy]{1,2}[vb][aeo]\w{0,2}|[kc]alvo)?$/.test(lower)) return done('greeting', 'Yes?');
    // "Hey Kevo" heard as "not Kevo" or "now Kevo": still just the name, not a statement for the AI.
    if (/^(now|not|so|um|uh|oh|and)[\s,]+(?:[kc][aeiy]{1,2}[vb][aeo]\w{0,2}|[kc]alvo)$/.test(lower)) return done('greeting', 'Yes?');
    if (/\b(what'?s|what is) your name\b|^who are you$/.test(lower)) return done('name', 'My name is Kevo.');
    // While a step-by-step explanation is open, bare "repeat" repeats the step (the reply invites it).
    if (lower === 'repeat' && getSession() && !sessionIdle(this.now())) {
      touchSession(this.now());
      return done('step_by_step', currentStep() || 'No active explanation, sir.');
    }
    if (/^(repeat( that)?|say that again|what did you say|come again)$/.test(lower)) return done('repeat', this.lastSpoken || getJarvisHistory().filter(t => t.role === 'assistant').pop()?.text || 'I have not said anything yet.');
    // Up to two stray words first ("maybe? what else can you do"), nothing after: "what can I do to fix this" is a question.
    if (/^(help|(\S+ ){0,2}what (else )?can (you|i) (do|say|ask)|what do you do)$/.test(lower)
      // "Which task can you do?", "what kind of things can you help me with", "what are you able to do"
      || /^(\S+ ){0,2}(what|which)( \S+){0,3} (can|could) you (do|handle|help( me)?( with)?)( for me)?$|^what are you (able to do|capable of|good at)$/.test(lower)) {
      const actions = getAllActions().slice(0, 10).map(a => a.name.replace(/_/g, ' ')).join(', ');
      return done('help', `I can ${actions}, and more. Ask me to open apps, play music, set timers, check the weather, take notes, or answer questions.`);
    }

    // Questions about hearing it: the answer is how the microphone works, which the AI does not know.
    // Only failures: "why can't you respond to my voice", "why did you go silent", "how come you stopped listening".
    // "Why did you answer that?" or "why do you listen to jazz?" are questions for the AI.
    const why = /^(why|how come)\b/.test(lower);
    if (/\b(keep|leave)\b.*\b(mic|microphone)\b.*\bon\b/.test(lower)
      || (why && /\b(?:(?:can'?t|cannot|don'?t|didn'?t|won'?t|aren'?t)\s+you|you\s+(?:stopped|never|don'?t|can'?t|didn'?t|won'?t))\s+(?:(?:even|just|really)\s+)?(?:respond|answer|hear|listen|reply)/.test(lower))
      || (why && /\byou\s+(?:\w+\s+)?(?:go|went|gone|going|stay|stayed|fall|fell|stop|stopped)\s+(?:silent|quiet|listening|responding|answering)\b/.test(lower))) {
      return done('mic_help', 'The microphone stays on until you turn it off. Say Kevo before each request. Right after I answer, you have a few seconds to go on without my name.');
    }

    // Remember fact fast path ("Remember: I prefer TypeScript", "Remember that I like jazz", "Keep in mind that my dog is Milo")
    const remMatch = /^(?:please\s+)?(?:remember(?:\s+that|:)?|keep in mind(?:\s+that)?)\s+(.+)$/i.exec(text.trim());
    if (remMatch && remMatch[1]) {
      const fact = remMatch[1].trim().replace(/[.!?]+$/, '');
      if (fact && !/^(?:what|who|where|when|why|how)\b/i.test(fact)) {
        if (this.context.rememberFact) {
          this.context.rememberFact(fact).catch(() => {});
        } else {
          rememberFact(fact).catch(() => {});
        }
        return done('remember_fact', `I will remember that: ${fact}`);
      }
    }

    if (this.context.voiceNames && /^(what|which) voices\b|\bwhat voices (do|can) you\b/.test(lower)) {
      return done('voice_list', `My voices are ${this.context.voiceNames().join(', ')}. Say change your voice, or change your voice to one of them.`);
    }
    // "Can you change your voice to another one?", "any other voice", and "just pick any" right after.
    const voiceAsk = /\b(change|switch|swap)\s+(?:your|kevo'?s)\s+voice\b/.test(lower) && !/^(how|why|what|when|where)\b/.test(lower) && !/\b(?:do not|don't|never)\s+(?:change|switch|swap)\b/.test(lower);
    const anotherVoice = /^(?:\S+ ){0,2}(?:any|an)?\s*(?:other|another|different|new) voice$/.test(lower);
    const pickAny = this.lastAction.startsWith('voice') && lower.split(/\s+/).length <= 7 && /\b(any|anyone|any one|whatever|you choose|you pick|surprise me|pick one|another one|next one)\b/.test(lower);
    if (this.context.changeVoice && (voiceAsk || anotherVoice || pickAny)) {
      const named = voiceAsk ? /\bvoice to (?:the |a )?(.+)$/.exec(lower)?.[1].replace(/\s+(voice|one)$/, '').trim() : undefined;
      const name = named && !/^(another|any|any other|a different|different|something else|someone else|other)( one)?$/.test(named) ? named : undefined;
      const chosen = this.context.changeVoice(name);
      if (!chosen) return done('voice_unknown', `I do not have a voice called ${name}. Say change your voice and I will pick one.`);
      return done('voice_changed', `Voice changed to ${chosen}. This is how I sound now.`);
    }

    const sleepTimer = parseSleepTimerRequest(lower);
    if (sleepTimer) {
      if (sleepTimer.action === 'cancel') {
        const res = cancelSleepTimer();
        return done('cancel_sleep_timer', res.speech);
      }
      if (sleepTimer.action === 'get') {
        const res = getSleepTimer();
        return done('get_sleep_timer', res.speech);
      }
      if (sleepTimer.action === 'set' && sleepTimer.minutes) {
        const res = setSleepTimer(sleepTimer.minutes, () => {
          if (this.context.pauseMusic) this.context.pauseMusic();
        });
        return done('set_sleep_timer', res.speech);
      }
    }

    // Pomodoro / focus timer, on the dashboard's engine ("start a pomodoro
    // for 25 minutes", "pomodoro status", "extend my pomodoro by 5 minutes",
    // "cancel the pomodoro"). Before the generic timer branch: "start a
    // focus timer" names a timer, but it is a Pomodoro request, not a
    // countdown timer.
    const pomodoroRequest = parsePomodoroRequest(lower);
    if (pomodoroRequest) {
      if (pomodoroRequest.action === 'cancel') return done('pomodoro_cancel', cancelPomodoroVoice());
      if (pomodoroRequest.action === 'pause') return done('pomodoro_pause', pausePomodoroVoice());
      if (pomodoroRequest.action === 'resume') return done('pomodoro_resume', resumePomodoroVoice());
      if (pomodoroRequest.action === 'status') return done('pomodoro_status', getPomodoroVoiceStatus());
      if (pomodoroRequest.action === 'extend') return done('pomodoro_extend', extendPomodoroVoice(pomodoroRequest.minutes));
      return done(
        'pomodoro_start',
        startPomodoroVoice(pomodoroRequest.minutes, pomodoroRequest.label, pomodoroRequest.mode, (msg) => {
          this.context.announce?.(msg);
        }),
      );
    }

    if (isTimerLeftRequest(lower)) return done('timer_remaining', formatTimersLeft([...this.timers.values()], this.now()));
    // A refused, quoted or questioned timer command is not a request:
    // "do not set a timer for five minutes", "what happens if I say, set a
    // timer for five minutes", "should I set a timer for the pasta?" must
    // reach the AI (in words only where the refusal check below applies),
    // never start or cancel a timer. Polite "can you set…" has already
    // been stripped to the command itself by stripLeadIn.
    const timerRefused = /\b(?:do not|don't|never)\s+(?:set|start|create|begin|make|put|cancel|stop|clear|remind)\b/.test(lower)
      || /^(?:should|shall|can|could|would|do|does|did|is|are|was|were|what|why|how|when|where|who|which|if)\b/.test(lower)
      || isQuotedCommand(lower);
    // "stop the timer in 30 minutes" is not "stop the timer": there is no
    // scheduled stop, so say the timer is still running instead of cancelling now.
    const stopLater = /\b(?:cancel|stop|clear)\b.*\btimers?\b.*\b(?:in|after)\s+/.test(lower) ? parseDuration(lower) : null;
    if (!timerRefused && stopLater) {
      return done('timer_cancel_later', this.timers.size
        ? `The timer is still running. I can only stop it now, not in ${stopLater.label}; say "cancel the timer" to stop it now.`
        : 'There is no timer running.');
    }
    if (!timerRefused && /\b(cancel|stop|clear)\b.*\btimers?\b/.test(lower)) {
      const count = this.timers.size;
      this.timers.forEach((_, t) => clearTimeout(t));
      this.timers.clear();
      return done('timer_cancel', count ? `Cancelled ${count === 1 ? 'the timer' : `${count} timers`}.` : 'There is no timer running.');
    }
    // Spoken number of active timers: "how many timers do I have", "how many timers are running".
    if (/\bhow many timers? (?:do i have|are running|are there)\b/i.test(lower)) {
      const count = this.timers.size;
      return done('timer_count', count ? `You have ${count} timer${count === 1 ? '' : 's'}.` : 'You have no timers.');
    }
    // Only a request to start one: "how does a timer work?" is a question for the AI.
    // "five minutes" right after "For how long?" is the timer's length.
    // "Not five minutes" is not an answer, and "play five minutes" is another command: only a length, with filler words.
    const timerLength = this.lastAction === 'timer_unclear' && lower.split(/\s+/).length <= 4 && parseDuration(lower) !== null && !/\b(?:not|don'?t|do not|never)\b/.test(lower)
      && /^(?:(?:um|uh|oh|ok|okay|so|just|maybe|about|around|for|in|make it|like)\b[\s,]*)*(?:(?:is fine|is good|will do|works|from now)\b[\s,]*)?$/.test(lower.replace(DURATION, ' ').replace(/[,.!?]|\b(?:please|thanks)\b/g, ' ').replace(/\s+/g, ' ').trim());
    if (!/\bsleep timer\b/.test(lower) && (timerLength || (!timerRefused && /\b(set|start|create|begin|make|put on)\b.*\btimer\b|\btimer for\b|\bremind me in\b|\bcount ?down\b.*\b(?:seconds?|minutes?|hours?)\b/.test(lower)))) {
      const duration = parseDuration(lower);
      // A length over the 24-hour limit parseDuration keeps: say the maximum.
      if (!duration && (parseDuration(lower, true)?.ms ?? 0) > 24 * 3_600_000) {
        return done('timer_too_long', 'I can set a timer for up to 24 hours.');
      }
      if (!duration) return done('timer_unclear', 'For how long? Say, for example, set a timer for five minutes.');
      if (!this.context.announce) return done('timer_unavailable', 'Timers are not available here.');
      // "remind me in an hour" (no message) is a reminder too, with a plain message.
      const about = /remind me in .*? to (.+)$/.exec(lower)?.[1]
        ?? (/\bremind me in\b/.test(lower) && !/\btimer\b/.test(lower) ? 'Reminder' : undefined);
      // "set a timer for 30 minutes for the laundry": the second "for" names
      // it. A trailing length ("for five minutes") is not a name.
      const nameMatch = about ? null : /^.*\bfor\s+(?:the\s+)?([a-z][a-z ]*)$/.exec(lower);
      const name = nameMatch && !parseDuration(nameMatch[1]) ? nameMatch[1].trim() : undefined;
      if (about) {
        const triggerAt = this.now() + duration.ms;
        if (this.context.createReminder) this.context.createReminder(about, triggerAt).catch(() => {});
        else createReminder(about, triggerAt).catch(() => {});
      }
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.context.announce?.(about ? (about === 'Reminder' ? 'Reminder.' : `Reminder: ${about}.`) : name ? `Your ${name} timer is done.` : `Your ${duration.label} timer is done.`);
      }, duration.ms);
      this.timers.set(timer, { endsAt: this.now() + duration.ms, label: duration.label, ...(about ? { about } : {}), ...(name ? { name } : {}) });
      // A reminder is a reminder, not a timer: name the action it took.
      return done(about ? 'create_reminder' : 'timer_set', about ? `I will remind you in ${duration.label}.` : `Timer set for ${duration.label}${name ? ` for the ${name}` : ''}.`);
    }


    // Spoken count of pending to-dos: "how many to-dos do I have", "how many items on my list".
    if (/\bhow many (?:to-?dos|todos|items) (?:do i have|on my list)\b/i.test(lower)) {
      const open = getTodoItems(false).length;
      const reply = open === 0 ? 'You have no to-dos, sir.' : `You have ${open} to-do${open === 1 ? '' : 's'}, sir.`;
      return { handled: true, actionName: 'todo_count', speechReply: reply, status: 'success', verified: true, data: { count: open } };
    }

    // Spoken current volume level: "what is the volume", "what volume is it at", "how loud is it".
    if (/\bwhat(?:'s| is) the volume\b|\bwhat volume is it at\b|\bhow loud is it\b|\bhow loud is the (?:music|volume)\b/i.test(lower)) {
      if (!this.context.getMusicVolume) {
        return { handled: true, actionName: 'volume_query', speechReply: 'Volume level is not available right now, sir.', status: 'failure', verified: false };
      }
      const level = this.context.getMusicVolume();
      if (level === 0) return { handled: true, actionName: 'volume_query', speechReply: 'Music is muted.', status: 'success', verified: true };
      return { handled: true, actionName: 'volume_query', speechReply: `Volume is ${level} percent.`, status: 'success', verified: true, data: { level } };
    }

    
    // Spoken whether music is muted: "is the music muted" or "is it muted".
    if (/^(?:is (?:the )?(?:music|volume) muted|is it muted|mute status)$/i.test(text.trim())) {
      if (!this.context.getMusicVolume) return { handled: true, actionName: 'mute_status', speechReply: 'Mute status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const level = this.context.getMusicVolume();
      const reply = level === 0 ? 'Music is muted.' : 'Music is not muted.';
      return { handled: true, actionName: 'mute_status', speechReply: reply, status: 'success', verified: true };
    }

// Music volume, only as a whole request: "turn it up", "volume down a bit", "mute", "set the volume to 40".
    // Whole-request matching keeps "mute" out of "commute" and "louder" out of a question about loudness.
    const volume = parseVolumeRequest(lower);
    if (volume && this.context.setMusicVolume) {
      const level = this.context.setMusicVolume(volume);
      if (volume.kind === 'mute') return done('volume_mute', 'Music muted.');
      if (volume.kind === 'unmute') return done('volume_unmute', `Music unmuted, at ${level} percent.`);
      if (volume.kind === 'relative') return done('volume', `Music volume ${level} percent.`);
      if (volume.kind === 'half') return done('volume', `Music volume ${level} percent.`);
      return done(volume.kind === 'set' ? 'volume_set' : volume.kind === 'up' ? 'volume_up' : 'volume_down', `Music volume ${level} percent.`);
    }

    // "convert 5 km to miles", "how many miles in 5 km": offline, only for units convert_units knows.
    const conversion = parseConversionRequest(lower);
    if (conversion) return done('convert_units', conversion.speech);

    const sum = solveArithmetic(lower);
    if (sum) return done('arithmetic', sum);

    // Advanced calculator: BMI, simple interest, square root, tip. After basic
    // arithmetic, whose percent-of and four operations this does not repeat.
    const advanced = advancedCalc(lower);
    if (advanced) return done('advanced_calc', advanced);

    // Step-by-step: "explain step by step 2 + 3 * 4", "show the working for 12 divided by 4 times 3".
    // Only when the working can really be shown; anything else goes on to the AI as before.
    if (/\b(step by step|show the working|explain the steps|steps for)\b/.test(lower)) {
      const steps = explainMath(lower);
      if (steps.length) {
        clearSession();
        startStepByStep(lower, steps);
        touchSession(this.now());
        return done('step_by_step', currentStep() || 'Here is the working, sir.');
      }
      // A percentage of an amount ("calculate a 15 percent tip on a 60 dollar bill step by step"): say the whole
      // working, ending with the result, so the answer is heard without asking for each step.
      const percentSteps = explainPercent(lower);
      if (percentSteps.length) {
        clearSession();
        startStepByStep(lower, percentSteps);
        touchSession(this.now());
        return done('step_by_step', allSteps(percentSteps));
      }
      // Arithmetic only: anything else is told so plainly instead of going on to the AI.
      clearSession();
      return done('step_by_step', 'I only do maths steps, sir.', { status: 'failure', verified: false });
    }
    // While an explanation is open: only the bare words, so "next song", "go back 10 seconds" and "repeat this song" still reach music.
    if (getSession()) {
      if (/^(?:next|next step|go on|continue|go back|back|previous step|step back|repeat|repeat (?:that|the|this) step)$/.test(lower)) touchSession(this.now());
      if (/^(?:next|next step|go on|continue)$/.test(lower)) return done('step_by_step', nextStep() || 'That was the last step, sir.');
      if (/^(?:go back|back|previous step|step back)$/.test(lower)) return done('step_by_step', previousStep() || 'Already at the first step, sir.');
      if (/^(?:repeat|repeat (?:that|the|this) step)$/.test(lower)) return done('step_by_step', currentStep() || 'No active explanation, sir.');
    }

    return null;
  }

  /** Stops timers when the view is closed. */
  dispose(): void {
    this.timers.forEach((_, t) => clearTimeout(t));
    this.timers.clear();
  }

  private currentApproval: PendingApproval | null = null;

  setPendingApproval(approval: PendingApproval | null): void {
    this.currentApproval = approval;
    kevoLinkBus.setPendingApproval(approval ? {
      id: String(approval.id),
      action: approval.action,
      summary: approval.summary,
    } : null);
  }

  getPendingApproval(): PendingApproval | null {
    return this.currentApproval ?? this.context.pendingApproval?.() ?? null;
  }

  /** Carries out a request and remembers what was said, so "say that again" repeats any kind of answer. */
  async processVoiceInput(spokenText: string, onPart?: (text: string) => void): Promise<ActionResult> {
    spokenText = normalizeCommandText(spokenText);
    // A typed "Hey Kevo, why…" is the question after the name.
    // Only with a greeting, the exact name, or a comma after it: "Cave diving is fun" keeps its first word.
    // "Calvo," is Kevo misheard; only that spelling, so "Calves, cows are livestock" keeps its first word.
    const unnamed = spokenText.trim().replace(/^(?:(?:hey|hi|hello|ok|okay|yo)[\s,]+(?:[kc][aeiy]{1,2}[vb][aeo]\w{0,2}|[kc]alvo\b)|kevo\b|(?:[kc][aeiy]{1,2}[vb][aeo]\w{0,2}|[kc]alvo)(?=[,:]))[\s,.:!]+(?=\S)/i, '');
    let requests = splitRequests(stripLeadIn(unnamed));
    // "Open Brave and play YouTube": opening the site already opens the browser. Starting the browser as well
    // races it, and the late browser window lands a blank New Tab over YouTube (session 3).
    if (requests.length > 1 && requests.slice(1).some((r) => WEB_REQUEST.test(r))) {
      requests = requests.filter((r, i) => i > 0 || !opensOnlyABrowser(r));
    }
    let result: ActionResult;
    if (requests.length > 1) {
      // One after another, each with its own short reply. Not streamed: the replies are joined.
      const results: ActionResult[] = [];
      const asked = this.generation;
      for (const request of requests) {
        results.push(await this.handleOne(request));
        // Stop pressed during one part: do not go on to open, play or write the next.
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      }
      // A part that was not understood, or that failed, is named as such: the joined reply never
      // claims success for an action that did not run. A failed first part does not stop the second.
      const parts = results.map((r, i) => (!r.handled ? `I didn't understand "${requests[i]}".` : r.speechReply));
      const failed = results.some((r) => !r.handled || r.status === 'failure');
      result = {
        handled: results.some((r) => r.handled),
        actionName: results.map((r) => r.actionName).join('+'),
        speechReply: parts.filter(Boolean).join(' '),
        status: failed ? 'failure' : 'success',
      };
    } else {
      result = await this.handleOne(requests[0] ?? '', onPart);
    }
    if (result.speechReply && result.actionName !== 'repeat') this.lastSpoken = result.speechReply;
    return result;
  }

  /** Runs a named routine: resolves its plan, then runs the steps as one chained request. Steps with no voice action are named, never faked. */
  private async runRoutine(text: string, name: string): Promise<ActionResult | null> {
    const plan = this.context.resolveRoutine
      ? await this.context.resolveRoutine(routineResolveUtterance(text.trim()))
      : await resolveKevoRoutine(routineResolveUtterance(text.trim()));
    // A phrase is a routine only when it matches a saved routine name (user approved Dec 13, 2026);
    // otherwise it goes on to its own command. The Rust resolver matches presets anywhere in the sentence,
    // so the plan's name must be the requested name (or its preset alias).
    if (!plan || !routineNameMatches(name, plan.name)) return null;
    const utterances: string[] = [];
    const undone: string[] = [];
    for (const step of plan.steps) {
      const said = routineStepUtterance(step);
      if (said) utterances.push(said);
      else undone.push(step.label);
    }
    if (utterances.length === 0) {
      return { handled: true, actionName: 'run_routine', speechReply: `${plan.name} routine: I could not do ${undone.join(', ')}, sir — there is no voice action for ${undone.length === 1 ? 'it' : 'them'}.`, status: 'failure', verified: false };
    }
    const inner = await this.processVoiceInput(utterances.join(' and '));
    if (inner.actionName === 'abandoned') return inner;
    const reply = `${plan.name} routine: ${inner.speechReply}` + (undone.length ? ` Could not do: ${undone.join(', ')}.` : '');
    return {
      handled: true,
      actionName: 'run_routine',
      speechReply: reply,
      status: inner.status === 'failure' || undone.length > 0 ? 'failure' : 'success',
      verified: inner.status !== 'failure' && undone.length === 0,
    };
  }

  private async handleOne(text: string, onPart?: (text: string) => void): Promise<ActionResult> {
    this.pruneFollowUpState();
    const result = await this.handle(text, onPart);
    // Stopped while it was being worked out: whatever was said after Stop owns the follow-up state now.
    if (result.actionName === 'abandoned') return result;
    const short = text.replace(/[.!?]+$/, '').trim();
    // A short name that was not a command ("Brave browser") is what a following "open it" means.
    if (short.split(/\s+/).length <= 3 && !COMMAND_START.test(short) && result.actionName !== 'greeting') {
      this.lastSubject = short;
      this.lastSubjectTime = this.now();
    }
    // "Say that again" repeats the last answer, so a pending "For how long?" or trivia question still stands. Nothing else carries over.
    if (result.actionName !== 'repeat' || (this.lastAction !== 'timer_unclear' && this.lastAction !== 'trivia')) {
      this.lastAction = result.actionName;
      this.lastActionTime = this.now();
    }
    return result;
  }

  /** Forget the answer being worked out: it was stopped, so it must not be saved or repeated. */
  abandon(): void {
    this.generation++;
  }

  /** A new conversation: "open it" and follow-ups must not reach back into the old one. */
  resetConversation(): void {
    this.lastSubject = '';
    this.lastSubjectTime = 0;
    this.lastAction = '';
    this.lastActionTime = 0;
  }

  /**
   * An answer from an online service, behind the online lookups switch. `say` runs only when the answer is still
   * wanted: Stop pressed or a new conversation while it was on its way leaves nothing said or kept.
   */
  private async online<T>(kind: 'translate' | 'trivia' | 'today_in_history' | 'podcast_search' | 'radio_search' | 'music_discovery' | 'audius_search', what: string, ask: () => Promise<T>, say: (answer: T) => string): Promise<ActionResult> {
    if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: kind, speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
    const asked = this.generation;
    try {
      const answer = await ask();
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: kind, speechReply: say(answer), status: 'success', verified: true };
    } catch (err: any) {
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      const errMsg = err?.message || String(err);
      return { handled: true, actionName: kind, speechReply: `I could not ${what}: ${errMsg}`, status: 'failure', verified: false, error: errMsg, reason: 'EXECUTION_FAILED' };
    }
  }

  private async handle(spokenText: string, onPart?: (text: string) => void): Promise<ActionResult> {
    let text = spokenText.trim();
    if (!text) {
      return { handled: false, actionName: 'none', speechReply: 'I am listening, sir.' };
    }
    {
      const lowerNow = text.toLowerCase().replace(/[.!?]+$/, '').trim();
      // A step session ends after 2 minutes idle, or as soon as an unrelated command comes in. Only the bare
      // step words and a new step-by-step request keep it (user approved Dec 13, 2026).
      if (getSession()) {
        const stepWord = /^(?:next|next step|go on|continue|go back|back|previous step|step back|repeat|repeat (?:that|the|this) step)$/.test(lowerNow);
        const newSteps = /\b(step by step|show the working|explain the steps|steps for)\b/.test(lowerNow);
        if (sessionIdle(this.now()) || (!stepWord && !newSteps)) clearSession();
      }
    }

    // "Open it" opens what was just talked about.
    if (/^(?:open|launch|start)\s+(?:it|that|this|that one|this one|it up)[.!?]*$/i.test(text)) {
      if (!this.lastSubject) return { handled: true, actionName: 'open_unclear', speechReply: 'Open what? Say the name of the app.' };
      text = `open ${this.lastSubject}`;
    }

    let lower = text.toLowerCase();

    // Spoken approval check when an approval card is open (H.4b)
    const approval = this.getPendingApproval();
    if (approval) {
      const norm = lower.replace(/[.!?]+$/, '').trim();
      if (['yes', 'sure', 'approve', 'ok', 'okay', 'go ahead', 'confirm', 'allow'].includes(norm)) {
        if (approval.answer) {
          await approval.answer(true);
        } else if (this.context.answerApproval) {
          await this.context.answerApproval(approval.id, true);
        }
        this.setPendingApproval(null);
        return { handled: true, actionName: 'approval_approved', speechReply: 'Approved, sir.' };
      }
      if (['no', 'cancel', 'deny', 'stop', "don't", 'reject'].includes(norm)) {
        if (approval.answer) {
          await approval.answer(false);
        } else if (this.context.answerApproval) {
          await this.context.answerApproval(approval.id, false);
        }
        this.setPendingApproval(null);
        return { handled: true, actionName: 'approval_denied', speechReply: 'Cancelled, sir.' };
      }
    }

    // Right after a trivia question, a letter, a choice or "I don't know" answers it; anything else is a new request.
    // It comes before the clock and the quick answers, so a choice such as "Time" is taken as the answer.
    // "Say that again" repeats the question and keeps it open.
    const pendingTrivia = this.lastAction === 'trivia' ? this.trivia : null;
    const triviaReply = pendingTrivia && answerTrivia(pendingTrivia, text);
    if (triviaReply) {
      this.trivia = null;
      return { handled: true, actionName: 'trivia_answer', speechReply: triviaReply };
    }

    // Translation (MyMemory, behind the online lookups switch) comes before the clock and the quick answers, so
    // "how do you say what time is it in French" is translated rather than answered.
    const translate = parseTranslateRequest(lower);
    if (translate) return this.online('translate', 'translate that', () => translateFromEnglish(translate.text, translate.code), (said) => `In ${translate.language}, ${translate.text} is: ${said}`);

    // "What time is it in Tokyo" before the local clock, which would otherwise answer it with the time here.
    const tzPlace = parseTimezoneRequest(lower);
    if (tzPlace) {
      const reply = timeInPlace(tzPlace);
      if (reply) return { handled: true, actionName: 'time_in_place', speechReply: reply, status: 'success', verified: true };
      return { handled: true, actionName: 'time_in_place', speechReply: `I do not know the time zone for ${placeName(tzPlace)} yet.`, status: 'failure', verified: false, reason: 'UNKNOWN_PLACE' };
    }
    // Spoken current weekday: "what day is it" or "what is the day".
    if (/^(?:what day of the week is it|what weekday is it|what(?:'s| is) the weekday|what day is it|what(?:'s| is) the day)$/i.test(text.trim())) {
      const weekday = new Date().toLocaleDateString(undefined, { weekday: 'long' });
      return { handled: true, actionName: 'tell_weekday', speechReply: `Today is ${weekday}.`, status: 'success', verified: true };
    }
    // Spoken days until the weekend: "how many days until the weekend" or "days to weekend".
    if (/^(?:how many days until the weekend|days until the weekend|days to weekend|how many days to the weekend)$/i.test(text.trim())) {
      const today = new Date().getDay(); // 0 Sun, 6 Sat
      const days = today === 0 || today === 6 ? 0 : 6 - today;
      const reply = days === 0 ? 'It is the weekend.' : days === 1 ? 'One day until the weekend.' : `${days} days until the weekend.`;
      return { handled: true, actionName: 'days_to_weekend', speechReply: reply, status: 'success', verified: true };
    }

    // Specific "how long until my next alarm" before general days-until.
    if (/^(?:how long until my next alarm|how long until the next alarm|time until next alarm)$/i.test(text.trim())) {
      const alarms = await getAlarms();
      if (!alarms.length) {
        return { handled: true, actionName: 'next_alarm_relative', speechReply: 'You have no alarms set.', status: 'success', verified: true };
      }
      const sorted = alarms.sort((a, b) => a.trigger_at - b.trigger_at);
      const next = sorted[0];
      const now = Date.now();
      const diff = next.trigger_at - now;
      if (diff <= 0) {
        return { handled: true, actionName: 'next_alarm_relative', speechReply: 'Your next alarm is due now.', status: 'success', verified: true };
      }
      const mins = Math.floor(diff / 60000);
      const hours = Math.floor(mins / 60);
      const remMins = mins % 60;
      let reply = 'Your next alarm is in ';
      if (hours > 0) reply += `${hours} hour${hours === 1 ? '' : 's'}`;
      if (hours > 0 && remMins > 0) reply += ' and ';
      if (remMins > 0 || hours === 0) reply += `${remMins} minute${remMins === 1 ? '' : 's'}`;
      reply += '.';
      return { handled: true, actionName: 'next_alarm_relative', speechReply: reply, status: 'success', verified: true };
    }

    // Days-until / date math ("how many days until Christmas?", "what day is it in 10 days?").
    // This sits before the clock/calendar block below: "what day is it in 10 days" contains
    // "what day is", which tell_date would otherwise answer with today's date.
    const daysUntilMatch = /^(?:how many days (?:until|to|till)|how long (?:until|till)|days? until)\s+(.+?)[.!?]*$/.exec(lower)
      ?? /^(?:how many days (?:until|to|till)|how long (?:until|till)|days? until)\s+(.+)$/.exec(lower.replace(/^(?:(?:can|could|would|will) you(?:\s+please)?|please)[\s,]+/i, '').trim());
    if (daysUntilMatch) {
      const target = daysUntilMatch[1].trim();
      return { handled: true, actionName: 'days_until', speechReply: answerDaysUntil(target), status: 'success', verified: true };
    }
    const bareUntilMatch = /^until\s+(.+?)[.!?]*$/.exec(lower);
    if (bareUntilMatch && parseDaysTarget(bareUntilMatch[1].trim())) {
      return { handled: true, actionName: 'days_until', speechReply: answerDaysUntil(bareUntilMatch[1].trim()), status: 'success', verified: true };
    }
    const dateInDaysMatch = /^(?:what day (?:is it|will it be)|what(?:'s| is) the date)(?: in)?\s+(\d+)\s+days?(?: from now)?[.!?]*$/.exec(lower)
      ?? /^in (\d+) days?,? what(?:'s| is) the date[.!?]*$/.exec(lower);
    if (dateInDaysMatch) {
      return { handled: true, actionName: 'date_in_days', speechReply: dateInDays(Number(dateInDaysMatch[1])), status: 'success', verified: true };
    }
    // Sunrise and sunset (Open-Meteo daily, no key): "when does the sun set today", "what time is sunrise".
    // Before the clock below: its "what time" match would otherwise answer "what time is sunset" with the time here.
    // Same weather switch and "Which city?" follow-up as weather.
    const answeredSunPlace = this.lastAction === 'sun_times_needs_place' ? placeReply(text) : undefined;
    const sunRequest = parseSunTimesRequest(lower);
    if (answeredSunPlace || sunRequest) {
      if (!this.context.weatherEnabled?.()) {
        return { handled: true, actionName: 'sun_times_off', speechReply: 'Weather is off. It asks the free Open-Meteo service, which gets the city you name. Say turn on weather to allow it.', status: 'failure', verified: false };
      }
      const place = answeredSunPlace ?? sunTimesPlace(text);
      if (!place) return { handled: true, actionName: 'sun_times_needs_place', speechReply: 'Which city? Say, for example, when does the sun set in Nairobi?' };
      try {
        const summary = await fetchSunTimes(place, { day: sunRequest?.day ?? 0, kind: sunRequest?.kind ?? 'both' });
        return { handled: true, actionName: 'sun_times', speechReply: summary };
      } catch (err) {
        return { handled: true, actionName: 'sun_times_failed', speechReply: `I could not get the sun times: ${String(err).replace(/^Error:\s*/, '')}` };
      }
    }


    // Spoken current local timezone: "what timezone am I in".
    if (/^(?:what timezone am I in|what(?:'s| is) my timezone|what timezone is it)$/i.test(text.trim())) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown";
      return { handled: true, actionName: "tell_timezone", speechReply: `You are in the ${tz} timezone.`, status: "success", verified: true };
    }

    // Spoken remaining battery time: "how long will the battery last".
    // Spoken current minute: "what minute is it".
    if (parseMinuteRequest(lower)) {
      return { handled: true, actionName: "current_minute", speechReply: answerMinute(new Date(this.now())), status: "success", verified: true };
    }
    // Spoken whether it is a weekday: "is it a weekday".
    if (parseWeekdayRequest(lower)) {
      return { handled: true, actionName: "is_weekday", speechReply: answerWeekday(new Date(this.now())), status: "success", verified: true };
    }


    if (/^(?:how long will the battery last|battery remaining time)$/i.test(text.trim())) {
    // Spoken part of the day: "is it morning", "what part of the day is it".
    if (parsePartOfDayRequest(lower)) {
      return { handled: true, actionName: "part_of_day", speechReply: answerPartOfDay(new Date(this.now())), status: "success", verified: true };
    }

      return { handled: true, actionName: "battery_remaining", speechReply: "Battery remaining time is unknown." };
    }

    // Spoken name of the current playlist: "what playlist is this".
    if (/^(?:what playlist is this|which playlist is playing)$/i.test(text.trim())) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      const name = track && (track as any).playlist ? (track as any).playlist : null;
      const reply = name ? `This is the ${name} playlist.` : "No playlist is playing.";
      return { handled: true, actionName: "current_playlist", speechReply: reply };
    }

    // Spoken current time in 24-hour format: "what time is it in 24 hour".
    if (/^(?:what time is it in 24 hour|time in military format|what is the time in 24 hour)$/i.test(text.trim())) {
      return { handled: true, actionName: "tell_time_24", speechReply: speakClock24() };
    }
    // Spoken current moon phase: "what is the moon phase", "what phase is the moon".
    if (/^(?:what(?:'s| is) the moon phase|what phase is the moon|moon phase today|current moon phase)$/i.test(text.trim())) {
      return { handled: true, actionName: "tell_moon_phase", speechReply: speakMoonPhase() };
    }


    // Clock / calendar (Phase 2B)
    if (
      lower.includes('what time') ||
      lower === 'time' ||
      lower.includes('current time') ||
      // Only the clock: "tell me the time complexity of quicksort" and "why did you tell me the time?" are for the AI.
      (/\btell me the (?:current )?time(?:,? (?:please|now))?[\s.!?]*$/.test(lower) && asksFor(lower, /\btell me the (?:current )?time\b/, /^tell me the (?:current )?time\b/)) ||
      lower.includes("what's the time") ||
      lower.includes('whats the time')
    ) {
      return { handled: true, actionName: 'tell_time', speechReply: speakClock() };
    }
    if (
      lower.includes("today's date") ||
      lower.includes('todays date') ||
      lower.includes('what day is') ||
      lower.includes('what is the date') ||
      lower.includes("what's the date") ||
      lower.includes('tell me the date') ||
      lower.includes("tell me today's date") ||
      lower.includes('date in words') ||
      lower.includes('date in full')
    ) {
      return { handled: true, actionName: 'tell_date', speechReply: speakDate() };
    }

    // Voice settings: "use Celsius" / "call me <name>"
    const tempMatch = /^(?:please\s+)?(?:use|switch to|set (?:temperature )?to)\s+(celsius|fahrenheit|°c|°f)[.!?]*$/i.exec(text.trim());
    if (tempMatch) {
      const unit = tempMatch[1].toLowerCase().replace('°', '');
      const useF = unit.startsWith('f');
      try { localStorage.setItem('anf-kevo-use-fahrenheit', useF ? '1' : '0'); } catch {}
      return { handled: true, actionName: 'set_temperature_unit', speechReply: `Temperature is now ${useF ? 'Fahrenheit' : 'Celsius'}.`, status: 'success', verified: true };
    }

    // Query temperature unit: "what temperature unit" or "are you using Celsius".
    if (/^(?:what (?:temperature unit|unit are you using)|are you using (celsius|fahrenheit))$/i.test(text.trim())) {
      let useF = false;
      try { useF = localStorage.getItem('anf-kevo-use-fahrenheit') === '1'; } catch {}
      return { handled: true, actionName: 'query_temperature_unit', speechReply: `I am using ${useF ? 'Fahrenheit' : 'Celsius'}.`, status: 'success', verified: true };
    }
    const nameMatch = /^(?:please\s+)?call me\s+([a-zA-Z0-9 ]{1,30})[.!?]*$/i.exec(text.trim());
    if (nameMatch) {
      const name = nameMatch[1].trim();
      try { localStorage.setItem('anf-kevo-display-name', name); } catch {}
      return { handled: true, actionName: 'set_display_name', speechReply: `I'll call you ${name}.`, status: 'success', verified: true };
    }

    // Query display name: "what do you call me" or "what is my name".
    if (/^(?:what (?:do you call me|is my name)|who am i)$/i.test(text.trim())) {
      let name = 'sir';
      try { name = localStorage.getItem('anf-kevo-display-name') || 'sir'; } catch {}
      return { handled: true, actionName: 'query_display_name', speechReply: `I call you ${name}.`, status: 'success', verified: true };
    }

    // Spoken current album: "what album is this" while music is playing.
    // Spoken current genre: "what genre is this" while music is playing.
    if (/^(?:what genre is this|what(?:'s| is) the genre)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'current_genre', speechReply: 'Genre lookup needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.genre) {
        return { handled: true, actionName: 'current_genre', speechReply: 'Nothing is playing, or the genre is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'current_genre', speechReply: `This is ${track.genre}.`, status: 'success', verified: true };
    }

    // Spoken album year: "what year is this album" or "when was this album released".
    if (/^(?:what year is this album|when was this album released|album year)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'album_year', speechReply: 'Album year needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.year) {
        return { handled: true, actionName: 'album_year', speechReply: 'Nothing is playing, or the album year is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'album_year', speechReply: `This album is from ${track.year}.`, status: 'success', verified: true };
    }

    // Spoken number of albums in the library: "how many albums do I have".
    if (/^(?:how many albums do I have|how many albums in my library)$/i.test(text.trim())) {
      if (!this.context.getMusicLibrary) return { handled: true, actionName: 'album_count', speechReply: 'Library size needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const library = this.context.getMusicLibrary();
      const albums = new Set(library.map(t => t.album).filter(Boolean));
      const n = albums.size;
      const reply = n === 0 ? 'You have no albums.' : `You have ${n} album${n === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'album_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken number of songs by the current artist: "how many songs by this artist".
    if (/^(?:how many songs by this artist|how many tracks by this singer|songs by this artist)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack || !this.context.getMusicLibrary) return { handled: true, actionName: 'artist_song_count', speechReply: 'Artist song count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.artist) {
        return { handled: true, actionName: 'artist_song_count', speechReply: 'Nothing is playing, or the artist is unknown.', status: 'success', verified: true };
      }
      const library = this.context.getMusicLibrary();
      const n = library.filter(t => t.artist === track.artist).length;
      const reply = n === 0 ? 'You have no songs by this artist.' : `You have ${n} song${n === 1 ? '' : 's'} by this artist.`;
      return { handled: true, actionName: 'artist_song_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken whether this is the last track in the queue: "is this the last song".
    if (/^(?:is this the last song|is the queue empty after this|is this the last track)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack || !this.context.getUpcoming) return { handled: true, actionName: 'is_last_track', speechReply: 'Last track check needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track) {
        return { handled: true, actionName: 'is_last_track', speechReply: 'Nothing is playing.', status: 'success', verified: true };
      }
      const up = this.context.getUpcoming(1);
      const reply = up.total === 0 ? 'Yes, this is the last song.' : 'No, there are more songs after this.';
      return { handled: true, actionName: 'is_last_track', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken current shuffle status: "is shuffle on" or "what is the shuffle status".
    if (/^(?:is shuffle on|what is the shuffle status|shuffle status|is shuffle enabled)$/i.test(text.trim())) {
      if (!this.context.getPlaybackModes) return { handled: true, actionName: 'shuffle_status', speechReply: 'Shuffle status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const modes = this.context.getPlaybackModes();
      const reply = modes.shuffle ? 'Shuffle is on.' : 'Shuffle is off.';
      return { handled: true, actionName: 'shuffle_status', speechReply: reply, status: 'success', verified: true, data: { shuffle: modes.shuffle } };
    }

    // Spoken current repeat mode: "what is the repeat mode" or "is repeat on".
    if (/^(?:what is the repeat mode|is repeat on|repeat mode|what repeat is set)$/i.test(text.trim())) {
      if (!this.context.getPlaybackModes) return { handled: true, actionName: 'repeat_mode', speechReply: 'Repeat mode needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const modes = this.context.getPlaybackModes();
      let reply = 'Repeat is off.';
      if (modes.repeat === 'all') reply = 'Repeat is on for all songs.';
      else if (modes.repeat === 'track') reply = 'Repeat is on for this song.';
      return { handled: true, actionName: 'repeat_mode', speechReply: reply, status: 'success', verified: true, data: { repeat: modes.repeat } };
    }

    // Spoken number of tracks in the current queue: "how many tracks in the queue" or "how many songs in the queue".
    if (/^(?:how many tracks in the current queue|how many songs in the current queue|queue length|how many tracks are queued)$/i.test(text.trim())) {
      if (!this.context.getUpcoming || !this.context.getCurrentTrack) return { handled: true, actionName: 'queue_track_count', speechReply: 'Queue count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      const up = this.context.getUpcoming(1);
      const total = (track ? 1 : 0) + (up.total || 0);
      const reply = total === 0 ? 'There are no tracks in the queue.' : `There ${total === 1 ? 'is 1 track' : `are ${total} tracks`} in the queue.`;
      return { handled: true, actionName: 'queue_track_count', speechReply: reply, status: 'success', verified: true, data: { total } };
    }

    // Spoken number of songs in the current genre: "how many songs in this genre".
    if (/^(?:how many songs in this genre|how many tracks in this genre|songs in this genre)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack || !this.context.getMusicLibrary) return { handled: true, actionName: 'genre_song_count', speechReply: 'Genre song count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.genre) {
        return { handled: true, actionName: 'genre_song_count', speechReply: 'Nothing is playing, or the genre is unknown.', status: 'success', verified: true };
      }
      const library = this.context.getMusicLibrary();
      const n = library.filter(t => t.genre === track.genre).length;
      const reply = n === 0 ? 'You have no songs in this genre.' : `You have ${n} song${n === 1 ? '' : 's'} in this genre.`;
      return { handled: true, actionName: 'genre_song_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken charging status: "is it charging".
    if (/^(?:is it charging|is the battery charging|is my (?:phone|computer|device) charging)$/i.test(text.trim())) {
      const status = await getBatteryStatus();
      const charging = /charging/i.test(status) && !/not charging/i.test(status);
      const reply = charging ? 'Yes, it is charging.' : 'No, it is not charging.';
      return { handled: true, actionName: 'battery_charging', speechReply: reply, status: 'success', verified: true };
    }




    // Spoken queue length: "how many songs in the queue".
    if (/^(?:how many songs?(?: are)?(?: in the)? queue|how many songs are queued|how many tracks in the queue)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'queue_length', speechReply: 'Queue length needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      const n = up.total || 0;
      const reply = n === 0 ? 'There are no songs in the queue.' : `There ${n === 1 ? 'is 1 song' : `are ${n} songs`} in the queue.`;
      return { handled: true, actionName: 'queue_length', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken number of tracks in the current queue (current + upcoming): "how many tracks in the current queue".
    if (/^(?:how many tracks in the current queue|how many songs in the current queue|total tracks in the queue)$/i.test(text.trim())) {
      if (!this.context.getUpcoming || !this.context.getCurrentTrack) return { handled: true, actionName: 'queue_track_count', speechReply: 'Queue count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      const up = this.context.getUpcoming(1);
      const total = (track ? 1 : 0) + (up.total || 0);
      const reply = total === 0 ? 'There are no tracks in the queue.' : `There ${total === 1 ? 'is 1 track' : `are ${total} tracks`} in the queue.`;
      return { handled: true, actionName: 'queue_track_count', speechReply: reply, status: 'success', verified: true, data: { total } };
    }

    // Spoken remaining time: "how much time left" or "how long is left on this song".
    if (/^(?:how much time (?:is )?left|how long is left(?: on this song)?|time left on this(?: song)?)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'remaining_time', speechReply: 'Remaining time needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || track.duration === undefined || track.position === undefined) {
        return { handled: true, actionName: 'remaining_time', speechReply: 'Nothing is playing, or the remaining time is unknown.', status: 'success', verified: true };
      }
      const remaining = Math.max(0, track.duration - track.position);
      const mins = Math.floor(remaining / 60);
      const secs = Math.floor(remaining % 60);
      const reply = mins > 0 ? `${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'} left.` : `${secs} second${secs === 1 ? '' : 's'} left.`;
      return { handled: true, actionName: 'remaining_time', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken current playback position: "where am I in this song" or "what is the current time in the track".
    if (/^(?:where am I in this song|what is the current time in the track|how far in is this song)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'playback_position', speechReply: 'Playback position needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || track.position === undefined) {
        return { handled: true, actionName: 'playback_position', speechReply: 'Nothing is playing, or the position is unknown.', status: 'success', verified: true };
      }
      const mins = Math.floor(track.position / 60);
      const secs = Math.floor(track.position % 60);
      const reply = mins > 0 ? `${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'} in.` : `${secs} second${secs === 1 ? '' : 's'} in.`;
      return { handled: true, actionName: 'playback_position', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken total duration of the current track: "how long is this song" or "what is the length of this track".
    if (/^(?:how long is this song|what is the length of this track|how long is this track|track duration)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'track_duration', speechReply: 'Track duration needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || track.duration === undefined) {
        return { handled: true, actionName: 'track_duration', speechReply: 'Nothing is playing, or the duration is unknown.', status: 'success', verified: true };
      }
      const mins = Math.floor(track.duration / 60);
      const secs = Math.floor(track.duration % 60);
      const reply = mins > 0 ? `This song is ${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'} long.` : `This song is ${secs} second${secs === 1 ? '' : 's'} long.`;
      return { handled: true, actionName: 'track_duration', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken remaining time in the current track: "how much is left in this song" or "how much longer".
    if (/^(?:how much is left in this song|how much longer is this song|how much time left in this track|remaining time in this song)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'track_remaining', speechReply: 'Remaining time needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || track.duration === undefined || track.position === undefined) {
        return { handled: true, actionName: 'track_remaining', speechReply: 'Nothing is playing, or the remaining time is unknown.', status: 'success', verified: true };
      }
      const remaining = Math.max(0, track.duration - track.position);
      const reply = formatTrackRemaining(track.duration, track.position);
      return { handled: true, actionName: 'track_remaining', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken progress percent: "how far into the song am I" or "what percent of this song is done".
    if (/^(?:how far into the song am i|what percent of this song is done|how much of the song is done|what percent played)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'track_progress_percent', speechReply: 'Progress needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.duration || track.position === undefined) {
        return { handled: true, actionName: 'track_progress_percent', speechReply: 'Nothing is playing.', status: 'success', verified: true };
      }
      const pct = Math.round((track.position / track.duration) * 100);
      if (pct === 0) return { handled: true, actionName: 'track_progress_percent', speechReply: 'Just started.', status: 'success', verified: true };
      return { handled: true, actionName: 'track_progress_percent', speechReply: `${pct} percent played.`, status: 'success', verified: true };
    }




    // Spoken number of upcoming tracks: "how many songs are left" or "how many tracks left".
    if (/^(?:how many songs?(?: are)? left|how many tracks left|how many songs left in the queue)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'upcoming_count', speechReply: 'Upcoming count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      const n = up.total || 0;
      const reply = n === 0 ? 'There are no songs left in the queue.' : `There ${n === 1 ? 'is 1 song' : `are ${n} songs`} left in the queue.`;
      return { handled: true, actionName: 'upcoming_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken title of the next track: "what is the next song" or "what song is next".
    if (/^(?:what is the next song|what song is next|what is next in the queue|next song title)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'next_track_title', speechReply: 'Next track needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      const next = up.tracks && up.tracks[0];
      const reply = formatNextTrackTitle(next?.title);
      return { handled: true, actionName: 'next_track_title', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken whether this is the last track in the queue: "is this the last song" or "is the queue ending".
    if (/^(?:is this the last song|is this the last track|is the queue ending|is this the end of the queue)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'is_last_track', speechReply: 'Queue status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      const isLast = (up.total || 0) === 0;
      const reply = formatIsLastTrack(up.total || 0);
      return { handled: true, actionName: 'is_last_track', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken whether lyrics are available for the current track: "are there lyrics for this song".
    if (/^(?:are there lyrics for this song|do you have the lyrics|are lyrics available)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack || !this.context.getLyricsForTrack) return { handled: true, actionName: 'lyrics_available', speechReply: 'Lyrics status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track) return { handled: true, actionName: 'lyrics_available', speechReply: 'Nothing is playing.', status: 'success', verified: true };
      const lyrics = await this.context.getLyricsForTrack(track);
      const reply = lyrics ? 'Yes, lyrics are available for this song.' : 'No, lyrics are not available for this song.';
      return { handled: true, actionName: 'lyrics_available', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken number of liked songs: "how many liked songs do I have" or "how many favorites do I have".
    if (/^(?:how many liked songs do i have|how many favorites do i have|how many liked tracks)$/i.test(text.trim())) {
      if (!this.context.getLikedCount) return { handled: true, actionName: 'liked_count', speechReply: 'Liked count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const n = this.context.getLikedCount() || 0;
      const reply = n === 0 ? 'You have no liked songs.' : `You have ${n} liked song${n === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'liked_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken whether the current song is liked: "is this song liked" or "is this one of my favorites".
    if (/^(?:is this song liked|is this one of my favorites|is this liked)$/i.test(text.trim())) {
      if (!this.context.isCurrentLiked) return { handled: true, actionName: 'is_current_liked', speechReply: 'Liked status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const liked = this.context.isCurrentLiked();
      const reply = liked ? 'Yes, this song is liked.' : 'No, this song is not liked.';
      return { handled: true, actionName: 'is_current_liked', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken whether there is a next track: "is there a next song" or "is there more in the queue".
    if (/^(?:is there a next song|is there a next track|is there more in the queue|any more songs)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'has_next_track', speechReply: 'Next track status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      const reply = up.total > 0 ? 'Yes, there is a next song.' : 'No, this is the last song.';
      return { handled: true, actionName: 'has_next_track', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken artist of the next track: "who is the next artist" or "what artist is next".
    if (/^(?:who is the next artist|what artist is next|next artist)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'next_artist', speechReply: 'Next artist needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      if (up.total === 0 || !up.tracks[0]) {
        return { handled: true, actionName: 'next_artist', speechReply: 'There is no next track.', status: 'success', verified: true };
      }
      const artist = up.tracks[0].artist || 'unknown artist';
      return { handled: true, actionName: 'next_artist', speechReply: `The next artist is ${artist}.`, status: 'success', verified: true };
    }

    // Spoken current year: "what year is it".
    if (/^(?:what year is it|what(?:'s| is) the year)$/i.test(text.trim())) {
      const year = new Date().getFullYear();
      return { handled: true, actionName: 'tell_year', speechReply: `It is ${year}.`, status: 'success', verified: true };
    }

    // Spoken days in the current month: "how many days are in this month".
    if (/^(?:how many days are in this month|how many days in this month|days in this month)$/i.test(text.trim())) {
      const now = new Date();
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return { handled: true, actionName: 'tell_days_in_month', speechReply: `There are ${days} days in this month.`, status: 'success', verified: true };
    }


    // Spoken current day of the month: "what day of the month is it".
    if (/^(?:what day of the month is it|what(?:'s| is) the day of the month)$/i.test(text.trim())) {
      const day = new Date().getDate();
      return { handled: true, actionName: 'tell_day_of_month', speechReply: `It is the ${day}${day === 1 || day === 21 || day === 31 ? "st" : day === 2 || day === 22 ? "nd" : day === 3 || day === 23 ? "rd" : "th"}.`, status: 'success', verified: true };
    }

    // Spoken current month: "what month is it".
    if (/^(?:what month is it|what(?:'s| is) the month)$/i.test(text.trim())) {
      const month = new Date().toLocaleString('en-US', { month: 'long' });
      return { handled: true, actionName: 'tell_month', speechReply: `It is ${month}.`, status: 'success', verified: true };
    }

    // Spoken playing status: "is music playing" or "is it playing".
    if (/^(?:is music playing|is it playing|is the music playing|is anything playing)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'is_playing', speechReply: 'Playback status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track) {
        return { handled: true, actionName: 'is_playing', speechReply: 'Nothing is playing.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'is_playing', speechReply: 'Music is playing.', status: 'success', verified: true };
    }


    // Spoken current hour: "what hour is it" or "what is the hour".
    if (/^(?:what hour is it|what(?:'s| is) the hour|what is the current hour)$/i.test(text.trim())) {
      const hour = new Date().getHours() % 12 || 12;
      return { handled: true, actionName: 'tell_hour', speechReply: `It is ${hour} o'clock.`, status: 'success', verified: true };
    }

    // Spoken current minute: "what minute is it" or "what is the minute".
    if (/^(?:what minute is it|what(?:'s| is) the minute|what is the current minute)$/i.test(text.trim())) {
      const minute = new Date().getMinutes();
      return { handled: true, actionName: 'tell_minute', speechReply: `It is ${minute} minute${minute === 1 ? '' : 's'} past the hour.`, status: 'success', verified: true };
    }

    // Spoken current week number: "what week is it" or "what week number is it".
    if (/^(?:what week is it|what week number is it|what(?:'s| is) the week)$/i.test(text.trim())) {
      const now = new Date();
      const start = new Date(now.getFullYear(), 0, 1);
      const days = Math.floor((now.getTime() - start.getTime()) / 86400000);
      const week = Math.ceil((days + start.getDay() + 1) / 7);
      return { handled: true, actionName: 'tell_week', speechReply: `It is week ${week}.`, status: 'success', verified: true };
    }

    // Spoken day of the year: "what day of the year is it" or "what day number is it".
    if (/^(?:what day of the year is it|what day number is it|what(?:'s| is) the day of the year)$/i.test(text.trim())) {
      const now = new Date();
      const start = new Date(now.getFullYear(), 0, 0);
      const diff = now.getTime() - start.getTime();
      const day = Math.floor(diff / 86400000);
      return { handled: true, actionName: 'tell_day_of_year', speechReply: `It is day ${day} of the year.`, status: 'success', verified: true };
    }

    // Spoken leap year: "is it a leap year" or "is this a leap year".
    if (/^(?:is it a leap year|is this a leap year|is the year a leap year)$/i.test(text.trim())) {
      const year = new Date().getFullYear();
      const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return { handled: true, actionName: 'tell_leap_year', speechReply: isLeap ? 'Yes, it is a leap year.' : 'No, it is not a leap year.', status: 'success', verified: true };
    }

    // Spoken morning or evening: "is it morning" or "is it evening".
    if (/^(?:is it (?:morning|afternoon|evening|night))$/i.test(text.trim())) {
      const hour = new Date().getHours();
      let period = 'evening';
      if (hour < 12) period = 'morning';
      else if (hour < 17) period = 'afternoon';
      else if (hour >= 21) period = 'night';
      return { handled: true, actionName: 'tell_period', speechReply: `It is ${period}.`, status: 'success', verified: true };
    }

    // Spoken next song in the queue: "what song is next" or "next in the queue".
    if (/^(?:what song is next|next in the queue|what(?:'s| is) the next song)$/i.test(text.trim())) {
      if (!this.context.getUpcoming) return { handled: true, actionName: 'next_song', speechReply: 'Next song needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const up = this.context.getUpcoming(1);
      if (!up.tracks || up.tracks.length === 0) {
        return { handled: true, actionName: 'next_song', speechReply: 'Nothing is next in the queue.', status: 'success', verified: true };
      }
      const next = up.tracks[0];
      const reply = next.artist ? `Next is ${next.title} by ${next.artist}.` : `Next is ${next.title}.`;
      return { handled: true, actionName: 'next_song', speechReply: reply, status: 'success', verified: true };
    }

    // Play songs by a named artist: "play songs by Artist" or "play Artist songs".
    if (/^(?:play songs by|play by) (.+)$/i.test(text.trim())) {
      const match = text.trim().match(/^(?:play songs by|play by) (.+)$/i);
      const artist = match ? match[1].trim() : '';
      if (!artist || artist.length < 2) return { handled: true, actionName: 'play_by_artist', speechReply: 'Please name an artist.', status: 'failure', verified: false };
      if (!this.context.getMusicLibrary || !this.context.playTracks) return { handled: true, actionName: 'play_by_artist', speechReply: 'Playing by artist needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const library = this.context.getMusicLibrary();
      const matches = library.filter(t => t.artist && t.artist.toLowerCase().includes(artist.toLowerCase()));
      if (matches.length === 0) return { handled: true, actionName: 'play_by_artist', speechReply: `No songs by ${artist} in your library.`, status: 'success', verified: true };
      const result = await this.context.playTracks(matches);
      if (!result.ok) return { handled: true, actionName: 'play_by_artist', speechReply: 'Could not start the songs.', status: 'failure', verified: false };
      const first = matches[0];
      const reply = `Playing ${matches.length} song${matches.length === 1 ? '' : 's'} by ${artist}. Starting with ${first.title}.`;
      return { handled: true, actionName: 'play_by_artist', speechReply: reply, status: 'success', verified: true };
    }

    // Play songs from a named album in the library: "play the album X" or "play album X".
    if (/^(?:play (?:the )?album) (.+)$/i.test(text.trim())) {
      const match = text.trim().match(/^(?:play (?:the )?album) (.+)$/i);
      const album = match ? match[1].trim() : '';
      if (!album || album.length < 2) return { handled: true, actionName: 'play_album', speechReply: 'Please name an album.', status: 'failure', verified: false };
      if (!this.context.getMusicLibrary || !this.context.playTracks) return { handled: true, actionName: 'play_album', speechReply: 'Playing an album needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const library = this.context.getMusicLibrary();
      const matches = library.filter(t => t.album && t.album.toLowerCase() === album.toLowerCase());
      if (matches.length === 0) return { handled: true, actionName: 'play_album', speechReply: 'No album named that.', status: 'success', verified: true };
      const result = await this.context.playTracks(matches);
      if (!result.ok) return { handled: true, actionName: 'play_album', speechReply: 'Could not start the album.', status: 'failure', verified: false };
      const first = matches[0];
      const reply = `Playing the album ${album}. Starting with ${first.title}.`;
      return { handled: true, actionName: 'play_album', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken library size: "how many songs do I have" or "how many tracks in my library".
    if (/^(?:how many songs do I have|how many tracks in my library|how many songs in my library)$/i.test(text.trim())) {
      if (!this.context.getMusicLibrary) return { handled: true, actionName: 'library_count', speechReply: 'Library size needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const tracks = this.context.getMusicLibrary();
      const n = Array.isArray(tracks) ? tracks.length : 0;
      const reply = n === 0 ? 'You have no songs in your library.' : `You have ${n} song${n === 1 ? '' : 's'} in your library.`;
      return { handled: true, actionName: 'library_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken playlist count: "how many playlists do I have".
    if (/^(?:how many playlists do I have|how many playlists)$/i.test(text.trim())) {
      if (!this.context.listPlaylists) return { handled: true, actionName: 'playlist_count', speechReply: 'Playlist count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const lists = this.context.listPlaylists();
      const n = Array.isArray(lists) ? lists.length : 0;
      const reply = n === 0 ? 'You have no playlists.' : `You have ${n} playlist${n === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'playlist_count', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken notes count: "how many notes do I have".
    if (/^(?:how many notes do I have|how many notes)$/i.test(text.trim())) {
      if (!this.context.getVaultNoteCount) return { handled: true, actionName: 'notes_count', speechReply: 'Note count is not available right now, sir.', status: 'failure', verified: false };
      const countPromise = this.context.getVaultNoteCount();
      const n = typeof countPromise === 'number' ? countPromise : await countPromise;
      const reply = n === 0 ? 'You have no notes.' : `You have ${n} note${n === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'notes_count', speechReply: reply, status: 'success', verified: true };
    }

    if (/^(?:what album is this|what(?:'s| is) the album)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'current_album', speechReply: 'Album lookup needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.album) {
        return { handled: true, actionName: 'current_album', speechReply: 'Nothing is playing, or the album is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'current_album', speechReply: `This is from the album ${track.album}.`, status: 'success', verified: true };
    }

    // Spoken current artist: "who is this" or "who is the artist" while music is playing.
    if (/^(?:who is (?:this|singing|the artist)|what(?:'s| is) the artist)$/i.test(text.trim())) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      if (!track || !track.artist) {
        return { handled: true, actionName: 'current_artist', speechReply: 'Nothing is playing, or the artist is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'current_artist', speechReply: `This is ${track.artist}.`, status: 'success', verified: true };
    }





    // Spoken title of the current track: "what is the title of this song" or "what is the song title".
    if (/^(?:what is the title of this song|what is the song title|current song title)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'track_title', speechReply: 'Track title needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.title) {
        return { handled: true, actionName: 'track_title', speechReply: 'Nothing is playing, or the title is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'track_title', speechReply: `The title is ${track.title}.`, status: 'success', verified: true };
    }

    // Spoken year of the current track: "what year is this" or "when was this released".
    if (/^(?:what year is this|when was this released|track year)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: 'track_year', speechReply: 'Track year needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || !track.year) {
        return { handled: true, actionName: 'track_year', speechReply: 'Nothing is playing, or the year is unknown.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'track_year', speechReply: `This is from ${track.year}.`, status: 'success', verified: true };
    }

    
    // Spoken the current track album and year together: "what album and year is this".
    if (/^(?:what album and year is this|album and year|what is the album and year)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: "album_and_year", speechReply: "Album and year needs the Music Hub, which is not available right now, sir.", status: "failure", verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || (!track.album && !track.year)) {
        return { handled: true, actionName: "album_and_year", speechReply: "Nothing is playing, or the album and year are unknown.", status: "success", verified: true };
      }
      const parts = [];
      if (track.album) parts.push(`from the album ${track.album}`);
      if (track.year) parts.push(`from ${track.year}`);
      const reply = parts.length ? `This is ${parts.join(" and ")}.` : "The album and year are unknown.";
      return { handled: true, actionName: "album_and_year", speechReply: reply, status: "success", verified: true };
    }

    // Spoken whether the current track is longer than 3 minutes: "is this song longer than 3 minutes".
    if (/^(?:is this song longer than 3 minutes|is this track over 3 minutes|longer than three minutes)$/i.test(text.trim())) {
      if (!this.context.getCurrentTrack) return { handled: true, actionName: "track_longer_than_3min", speechReply: "Track length check needs the Music Hub, which is not available right now, sir.", status: "failure", verified: false };
      const track = this.context.getCurrentTrack();
      if (!track || track.duration === undefined) {
        return { handled: true, actionName: "track_longer_than_3min", speechReply: "Nothing is playing, or the duration is unknown.", status: "success", verified: true };
      }
      const longer = track.duration > 180;
      const reply = longer ? "Yes, this song is longer than 3 minutes." : "No, this song is 3 minutes or shorter.";
      return { handled: true, actionName: "track_longer_than_3min", speechReply: reply, status: "success", verified: true };
    }

    // Spoken the current track position as a percentage: "what percent of the song is done" -- already exists, skip or variant.
    // Spoken whether there is a previous track: "is there a previous song".
    if (/^(?:is there a previous song|is there a previous track|was there a previous song)$/i.test(text.trim())) {
      if (!this.context.getPreviousTrack) return { handled: true, actionName: "has_previous_track", speechReply: "Previous track check needs the Music Hub, which is not available right now, sir.", status: "failure", verified: false };
      const prev = this.context.getPreviousTrack();
      const reply = prev ? "Yes, there is a previous track." : "No, there is no previous track.";
      return { handled: true, actionName: "has_previous_track", speechReply: reply, status: "success", verified: true };
    }

// Spoken whether music is currently playing or paused: "is the music playing" or "is it paused".
    if (/^(?:is the music playing|is it playing|is the music paused|is it paused|is music playing)$/i.test(text.trim())) {
      if (!this.context.isMusicPlaying) return { handled: true, actionName: 'music_playing', speechReply: 'Playback status needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const playing = this.context.isMusicPlaying();
      const reply = playing ? 'Yes, the music is playing.' : 'No, the music is paused.';
      return { handled: true, actionName: 'music_playing', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken count of alarms: "how many alarms do I have" or "how many alarms are set".
    if (/\bhow many alarms? (?:do i have|are set|are there)\b/i.test(lower)) {
      const alarms = await getAlarms();
      const n = alarms.length;
      const reply = n === 0 ? 'You have no alarms, sir.' : `You have ${n} alarm${n === 1 ? '' : 's'}, sir.`;
      return { handled: true, actionName: 'alarm_count', speechReply: reply, status: 'success', verified: true, data: { count: n } };
    }


    // Spoken count of shopping list items: "how many items on my shopping list" or "how many things to buy".
    if (/\bhow many (?:items|things) (?:on my shopping list|to buy)\b/i.test(lower)) {
      const n = getShoppingListCount();
      const reply = n === 0 ? 'Your shopping list is empty, sir.' : `You have ${n} item${n === 1 ? '' : 's'} on your shopping list, sir.`;
      return { handled: true, actionName: 'shopping_count', speechReply: reply, status: 'success', verified: true, data: { count: n } };
    }


    // Spoken count of habits: "how many habits do I have" or "how many habits are there".
    if (/\bhow many habits? (?:do i have|are there)\b/i.test(lower)) {
      const n = listHabits().length;
      const reply = n === 0 ? 'You have no habits, sir.' : `You have ${n} habit${n === 1 ? '' : 's'}, sir.`;
      return { handled: true, actionName: 'habit_count', speechReply: reply, status: 'success', verified: true, data: { count: n } };
    }

    // Answers that need no AI, so they come at once
    const quick = this.quickAnswer(text);
    if (quick) return quick;

    // Named routines by voice ("run my morning routine", "activate study mode"): the Rust plan's steps run
    // through the same chaining as a spoken "and", so each step is confirmed or named as failed.
    const routineName = routineRequestName(text);
    if (routineName !== null) {
      const routine = await this.runRoutine(text, routineName);
      if (routine) return routine;
    }

    // "Tell me a joke": a fresh one from icanhazdadjoke.com, always on (the owner's choice, 22 Nov 2026), whatever the
    // online lookups switch says. When the service does not answer, the AI below tells one offline.
    if (isJokeRequest(lower)) {
      const asked = this.generation;
      const joke = await fetchJoke().catch(() => null);
      // Stop pressed while the joke was on its way: say nothing and do not go on to the AI.
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      if (joke) return { handled: true, actionName: 'tell_joke', speechReply: joke, status: 'success', verified: true };
    }

    // Fast path for memory recall (Phase 3 Step 3.3)
    if (/^(what do you (remember|know)( about (me|myself))?|list (your |my )?memories)$/i.test(lower.replace(/[.!?]+$/, '').trim())) {
      const allFacts = this.context.listFacts ? await this.context.listFacts() : await listFacts();
      if (!allFacts || allFacts.length === 0) {
        return { handled: true, actionName: 'recall_facts', speechReply: 'I have not remembered any facts yet, sir.', status: 'success', verified: true };
      }
      const summary = allFacts.slice(-5).map((f: any) => f.fact).join('. ');
      return { handled: true, actionName: 'recall_facts', speechReply: `Here is what I remember: ${summary}.`, status: 'success', verified: true };
    }

    // Fast path for memory forget (Phase 3 Step 3.4)
    if (/^(?:forget (?:all|everything)(?: (?:you know|memories|facts))?|clear (?:all )?(?:memories|facts))$/i.test(lower.replace(/[.!?]+$/, '').trim())) {
      if (this.context.clearFacts) await this.context.clearFacts();
      else await clearFacts();
      return { handled: true, actionName: 'forget_fact', speechReply: 'I have forgotten all remembered facts, sir.', status: 'success', verified: true };
    }

    const forgetMatch = /^(?:please\s+)?(?:forget(?:\s+that|\s+what i said about|\s+my preference (?:for|about)|\s+everything (?:you know )?about|:)?)\s+(.+)$/i.exec(text.trim());
    if (forgetMatch && forgetMatch[1]) {
      const target = forgetMatch[1].trim().replace(/[.!?]+$/, '');
      if (target && !/^(?:what|who|where|when|why|how)\b/i.test(target)) {
        const matching = this.context.listFacts ? await this.context.listFacts(target) : await listFacts(target);
        if (matching && matching.length > 0) {
          for (const f of matching) {
            if (this.context.deleteFact) await this.context.deleteFact((f as any).id);
            else await deleteFact((f as any).id);
          }
          return { handled: true, actionName: 'forget_fact', speechReply: `I have forgotten that: ${(matching[0] as any).fact}`, status: 'success', verified: true };
        }
        return { handled: true, actionName: 'forget_fact', speechReply: `I do not remember anything about ${target}, sir.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
      }
    }

    // Fast path for reminder listing (Phase 4 Step 4.2)
    if (/^(what (are my reminders|reminders do i have)|list (my |all )?reminders|show (my |all )?reminders)$/i.test(lower.replace(/[.!?]+$/, '').trim())) {
      const reminders = this.context.listReminders ? await this.context.listReminders() : await listReminders();
      if (!reminders || reminders.length === 0) {
        return { handled: true, actionName: 'list_reminders', speechReply: 'You have no upcoming reminders, sir.', status: 'success', verified: true };
      }
      const summary = reminders.map((r: any) => r.message).join(', ');
      return { handled: true, actionName: 'list_reminders', speechReply: `You have ${reminders.length === 1 ? 'one upcoming reminder' : `${reminders.length} upcoming reminders`}: ${summary}.`, status: 'success', verified: true };
    }

    // Fast path for reminder cancelling (Phase 4 Step 4.2)
    const cancelRemMatch = /^(?:please\s+)?(?:cancel|clear|delete|remove)\s+(?:the\s+|my\s+)?reminder(?:\s+for|\s+to|\s+about)?\s*(.+)?$/i.exec(text.trim());
    if (cancelRemMatch && !/\btimers?\b/i.test(lower)) {
      const q = cancelRemMatch[1]?.trim().replace(/[.!?]+$/, '');
      if (!q || q.toLowerCase() === 'all' || q.toLowerCase() === 'everything') {
        if (this.context.clearReminders) await this.context.clearReminders();
        else await clearReminders();
        return { handled: true, actionName: 'cancel_reminder', speechReply: 'All reminders cleared, sir.', status: 'success', verified: true };
      }
      const ok = this.context.cancelReminder ? await this.context.cancelReminder(q) : await cancelReminder(q);
      return {
        handled: true,
        actionName: 'cancel_reminder',
        speechReply: ok ? `Cancelled reminder for ${q}, sir.` : `Could not find a reminder matching ${q}, sir.`,
        status: ok ? 'success' : 'failure',
        verified: ok,
        reason: ok ? undefined : 'NOT_FOUND',
      };
    }

    // Fast path for reminder setting ("remind me to call Mom", "set a reminder to buy milk")
    // A reminder at a clock time or tomorrow ("remind me at 7 AM to pray",
    // "remind me tomorrow to call Mum") is a reminder, not an alarm and not
    // a one-minute reminder whose message still contains the time words.
    const clockTime = String.raw`(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:oh\s+)?(?:five|ten|fifteen|twenty|thirty|forty|fifty)(?:\s+five)?|\s+o'clock)?(?:\s*(?:am|pm))?)`;
    const remindAtMatch = new RegExp(String.raw`^(?:please\s+)?remind me\s+(tomorrow\s+)?at\s+${clockTime}(\s+tomorrow)?\s+to\s+(.+)$`, 'i').exec(text.trim());
    const setReminderAtMatch = remindAtMatch ? null
      : new RegExp(String.raw`^(?:please\s+)?(?:set|create) a reminder\s+(?:for|at)\s+${clockTime}(\s+tomorrow)?\s+to\s+(.+)$`, 'i').exec(text.trim());
    const clockRemMatch = remindAtMatch || setReminderAtMatch;
    const tomorrowRemMatch = clockRemMatch ? null : /^(?:please\s+)?remind me\s+tomorrow\s+to\s+(.+)$/i.exec(text.trim());
    if (clockRemMatch || tomorrowRemMatch) {
      const message = (clockRemMatch ? clockRemMatch[clockRemMatch.length - 1] : tomorrowRemMatch![1]).trim().replace(/[.!?]+$/, '');
      const timeWord = remindAtMatch ? remindAtMatch[2] : setReminderAtMatch ? setReminderAtMatch[1] : undefined;
      const parsed = timeWord ? parseTimeOfDay(timeWord) : null;
      // A clock-shaped time that is not a time ("remind me at 25 to pray",
      // "at 7:99") must not fall into the generic branch below, which set
      // a one-minute reminder with the time words still in its message.
      // Ask instead; nothing is created.
      if (timeWord && !parsed) {
        return {
          handled: true,
          actionName: 'reminder_unclear',
          speechReply: `What time should I remind you, sir? "${timeWord.trim()}" is not a clock time I know — say, for example, remind me at 7 AM to ${message || 'pray'}.`,
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (message && (!timeWord || parsed)) {
        const tomorrow = Boolean(tomorrowRemMatch) || /\btomorrow\b/i.test(clockRemMatch![0].slice(0, clockRemMatch![0].toLowerCase().indexOf(' to ')));
        let triggerAt: number;
        let when: string;
        if (parsed) {
          const base = tomorrow ? new Date(this.now() + 24 * 60 * 60 * 1000) : new Date(this.now());
          if (tomorrow) base.setHours(0, 0, 0, 0);
          triggerAt = calculateNextDailyOccurrence(parsed.hours, parsed.minutes, base);
          when = `at ${formatTimeOfDay(parsed.hours, parsed.minutes)}${tomorrow ? ' tomorrow' : ''}`;
        } else {
          triggerAt = this.now() + 24 * 60 * 60 * 1000;
          when = 'tomorrow';
        }
        // dryRun (self-test) must not write to the real reminder store.
        if (!this.context.dryRun) {
          if (this.context.createReminder) await this.context.createReminder(message, triggerAt);
          else await createReminder(message, triggerAt);
        }
        return {
          handled: true,
          actionName: 'create_reminder',
          speechReply: `I will remind you ${when} to ${message}, sir.`,
          status: 'success',
          verified: !this.context.dryRun,
        };
      }
    }

    const setRemMatch = /^(?:please\s+)?(?:set a reminder|create a reminder|remind me)(?:\s+to|\s+for|\s+about)?\s+(.+)$/i.exec(text.trim());
    if (setRemMatch && !/\btimer\b/i.test(lower) && !/\bremind me in\b/i.test(lower)) {
      const remText = setRemMatch[1].trim().replace(/[.!?]+$/, '');
      if (remText && !/^(?:what|who|where|when|why|how)\b/i.test(remText)) {
        const duration = parseDuration(lower);
        // The user's decision (Dec 13 2026): a message with its time said after it
        // ("remind me to pray at 7 am", "remind me about the meeting tomorrow") is set
        // for that time. A time with no message still asks, below.
        const after = duration ? null : parseMessageThenTime(remText);
        if (after) {
          const parsed = after.clock ? parseTimeOfDay(after.clock) : null;
          let triggerAt: number;
          let when: string;
          if (parsed) {
            const base = after.tomorrow ? new Date(this.now() + 24 * 60 * 60 * 1000) : new Date(this.now());
            if (after.tomorrow) base.setHours(0, 0, 0, 0);
            triggerAt = calculateNextDailyOccurrence(parsed.hours, parsed.minutes, base);
            when = `at ${formatTimeOfDay(parsed.hours, parsed.minutes)}${after.tomorrow ? ' tomorrow' : ''}`;
          } else {
            triggerAt = this.now() + 24 * 60 * 60 * 1000;
            when = 'tomorrow';
          }
          if (!this.context.dryRun) {
            if (this.context.createReminder) await this.context.createReminder(after.message, triggerAt);
            else await createReminder(after.message, triggerAt);
          }
          return {
            handled: true,
            actionName: 'create_reminder',
            speechReply: `I will remind you ${when} to ${after.message}, sir.`,
            status: 'success',
            verified: !this.context.dryRun,
          };
        }
        // A day or clock time the fast path above could not place ("remind
        // me tomorrow", "remind me at 7 AM", "remind me to pray at 7 am",
        // "remind me on Friday to call Mum") must not become a one-minute
        // reminder with the time words in its message. Ask; create nothing.
        if (!duration && UNPLACED_REMINDER_TIME.test(remText)) {
          return {
            handled: true,
            actionName: 'reminder_unclear',
            speechReply: 'When should I remind you, sir? Say the time first — for example, remind me at 7 AM to pray, remind me tomorrow to pray, or remind me in 20 minutes to pray. Nothing is set yet.',
            status: 'failure',
            verified: false,
            reason: 'INVALID_ARGUMENT',
          };
        }
        const delayMs = duration ? duration.ms : 60000;
        const triggerAt = this.now() + delayMs;
        const cleanMsg = remText.replace(/\s+(?:in|after|for)\s+\d+\s*(?:seconds?|minutes?|hours?)$/i, '').trim();
        if (!this.context.dryRun) {
          if (this.context.createReminder) {
            await this.context.createReminder(cleanMsg || remText, triggerAt);
          } else {
            await createReminder(cleanMsg || remText, triggerAt);
          }
        }
        return {
          handled: true,
          actionName: 'create_reminder',
          speechReply: `Reminder set for ${cleanMsg || remText}, sir.`,
          status: 'success',
          verified: !this.context.dryRun,
        };
      }
    }

    // Fast path for alarms ("wake me at 7 AM", "set an alarm for 7 AM").
    // An alarm is a reminder in the persistent schedule store, so it
    // survives reloads and fires through the reminder alerts.
    const alarmRequest = parseAlarmRequest(lower);
    if (alarmRequest) {
      if (alarmRequest.action === 'list') {
        return { handled: true, actionName: 'list_alarms', speechReply: await listAlarms(), status: 'success', verified: true };
      }
      if (alarmRequest.action === 'cancel') {
        const res = await cancelAlarm(alarmRequest.query);
        return {
          handled: res.ok,
          actionName: 'cancel_alarm',
          speechReply: res.speech,
          status: res.ok ? 'success' : 'failure',
          verified: res.ok,
          ...(res.ok ? {} : { reason: 'NOT_FOUND' as const }),
        };
      }
      const res = await setAlarm(alarmRequest.time, alarmRequest.label, alarmRequest.daily, new Date(this.now()), alarmRequest.tomorrow);
      return {
        handled: res.ok,
        actionName: 'set_alarm',
        speechReply: res.speech,
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
      };
    }

    // "in my packing note, add sunscreen after towels": a new line right after the named line of a saved note.
    // Before the shopping fast path, whose "put X in my ..." would otherwise not match and fall through to the AI.
    const noteInsert = parseNoteInsert(text);
    if (noteInsert) {
      if (!this.context.insertInNote) {
        return { handled: true, actionName: 'insert_in_note', speechReply: 'Editing a saved note is not available right now, sir.', status: 'failure', verified: false };
      }
      let res: NoteInsertResult;
      try {
        res = await this.context.insertInNote(noteInsert);
      } catch (err) {
        res = { kind: 'failed', message: err instanceof Error ? err.message : String(err) };
      }
      const ok = res.kind === 'inserted';
      return { handled: true, actionName: 'insert_in_note', speechReply: formatNoteInsertReply(res), status: ok ? 'success' : 'failure', verified: ok };
    }

    // Fast path for shopping / grocery list
    const shopText = text
      .trim()
      .replace(/[.!?]+$/, '')
      .replace(/^(?:(?:can|could|would|will) you(?:\s+please)?|please)[\s,]+/i, '')
      .replace(/[\s,]+please$/i, '')
      .trim();
    const addShopMatch = /^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:the\s+|my\s+)?(?:shopping|grocery)\s+list$/i.exec(shopText);
    if (addShopMatch) {
      const item = addShopMatch[1].trim();
      if (this.context.dryRun) {
        return { handled: true, actionName: 'add_to_shopping_list', speechReply: `Added ${item} to your shopping list.`, status: 'success', verified: true };
      }
      const reply = addItemsToShoppingList(item);
      return { handled: true, actionName: 'add_to_shopping_list', speechReply: reply, status: 'success', verified: true };
    }
    const listShopMatch = /^(?:what(?:'s|\s+is)\s+on\s+(?:the\s+|my\s+)?(?:shopping|grocery)\s+list|(?:list|read|show|check)\s+(?:the\s+|my\s+)?(?:shopping|grocery)\s+list)$/i.exec(shopText);
    if (listShopMatch) {
      const reply = listShoppingList();
      return { handled: true, actionName: 'list_shopping_list', speechReply: reply, status: 'success', verified: true };
    }
    const clearShopMatch = /^(?:clear|empty)\s+(?:the\s+|my\s+)?(?:shopping|grocery)\s+list$/i.exec(shopText);
    if (clearShopMatch) {
      if (this.context.dryRun) {
        return { handled: true, actionName: 'clear_shopping_list', speechReply: 'Cleared your shopping list, sir.', status: 'success', verified: true };
      }
      this.setPendingApproval({
        id: `clear-shopping-${Date.now()}`,
        action: 'clear_shopping_list',
        summary: 'Clear your entire shopping list',
        answer: async (approved) => {
          this.setPendingApproval(null);
          if (approved) clearShoppingList();
        },
      });
      return { handled: true, actionName: 'approval_requested', speechReply: 'Clear your entire shopping list? Say yes to confirm or no to cancel.', status: 'success', verified: true };
    }
    const removeShopMatch = /^(?:remove|delete)\s+(.+?)\s+from\s+(?:the\s+|my\s+)?(?:shopping|grocery)\s+list$/i.exec(shopText);
    if (removeShopMatch) {
      const item = removeShopMatch[1].trim();
      if (this.context.dryRun) {
        return { handled: true, actionName: 'remove_from_shopping_list', speechReply: `Removed ${item} from your shopping list.`, status: 'success', verified: true };
      }
      const reply = removeFromShoppingList(item);
      const missing = /was not on your shopping list/i.test(reply);
      return {
        handled: !missing,
        actionName: 'remove_from_shopping_list',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    }

    // Fast path for habits ("add reading to my habits", "check off reading", "list my habits")
    const addHabitMatch = /^add\s+(.+?)\s+to\s+(?:the\s+|my\s+)?habits?$/i.exec(shopText)
      ?? /^(?:add|start|track)\s+(?:a\s+)?habit\s+(?:called\s+)?(.+)$/i.exec(shopText);
    if (addHabitMatch) {
      const reply = addHabit(addHabitMatch[1].trim());
      return { handled: true, actionName: 'add_habit', speechReply: reply, status: 'success', verified: true };
    }
    const checkHabitMatch = /^(?:check off|mark)\s+(.+?)(?:\s+as\s+done|\s+done)?$/i.exec(shopText)
      ?? /^i did\s+(?:my\s+)?(.+?)(?:\s+today)?$/i.exec(shopText);
    if (checkHabitMatch) {
      const reply = checkHabit(checkHabitMatch[1].trim());
      const missing = /have no habit called/i.test(reply);
      if (!missing) {
        return {
          handled: true,
          actionName: 'check_habit',
          speechReply: reply,
          status: 'success',
          verified: true,
        };
      }
      // Not a habit: fall through so the to-do list below can try
      // "check off <task>" / "mark <task> done".
    }
    const listHabitMatch = /^(?:what(?:'s|\s+is)\s+(?:on\s+)?(?:the\s+|my\s+)?habits?|(?:list|read|show|check)\s+(?:the\s+|my\s+)?habits?|how (?:are|is) my habits? (?:going|doing))$/i.exec(shopText);
    if (listHabitMatch) {
      return { handled: true, actionName: 'list_habits', speechReply: formatHabits(listHabits()), status: 'success', verified: true };
    }
    const removeHabitMatch = /^(?:remove|delete)\s+(.+?)\s+from\s+(?:the\s+|my\s+)?habits?$/i.exec(shopText)
      ?? /^(?:remove|delete)\s+habit\s+(.+)$/i.exec(shopText);
    if (removeHabitMatch) {
      const reply = removeHabit(removeHabitMatch[1].trim());
      const missing = /is not one of your habits/i.test(reply);
      return {
        handled: !missing,
        actionName: 'remove_habit',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    }
    const clearHabitMatch = /^(?:clear|empty)\s+(?:the\s+|my\s+)?habits?$/i.exec(shopText);
    if (clearHabitMatch) {
      if (this.context.dryRun) {
        return { handled: true, actionName: 'clear_habits', speechReply: 'Cleared your habits, sir.', status: 'success', verified: true };
      }
      this.setPendingApproval({
        id: `clear-habits-${Date.now()}`,
        action: 'clear_habits',
        summary: 'Clear all your habits',
        answer: async (approved) => {
          this.setPendingApproval(null);
          if (approved) clearHabits();
        },
      });
      return { handled: true, actionName: 'approval_requested', speechReply: 'Clear all your habits? Say yes to confirm or no to cancel.', status: 'success', verified: true };
    }

    // Fast path for the voice to-do list ("add write report to my to-do
    // list", "complete task 2", "clear completed tasks"). The dashboard
    // tasks are checkboxes in vault drafts, not a list store, so this is
    // its own list, persisted like the shopping list.
    const addTodoMatch = /^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:the\s+|my\s+)?(?:to-?do|todo)\s+list$/i.exec(shopText)
      || /^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:the\s+|my\s+)?tasks$/i.exec(shopText);
    if (addTodoMatch) {
      const task = addTodoMatch[1].trim();
      if (this.context.dryRun) {
        return { handled: true, actionName: 'todo_add', speechReply: `Added ${task} to your to-do list.`, status: 'success', verified: true };
      }
      return { handled: true, actionName: 'todo_add', speechReply: addTodo(task), status: 'success', verified: true };
    }
    const listTodoMatch = /^(?:what(?:'s|\s+is)\s+on\s+(?:the\s+|my\s+)?(?:to-?do|todo)\s+list|(?:list|read|show|check)\s+(?:the\s+|my\s+)?(?:to-?do|todo)\s+list)$/i.exec(shopText)
      || /^(?:(?:what are|list|show|check)\s+(?:my\s+)?tasks|what(?:'s|\s+is)\s+on\s+(?:my\s+)?tasks)$/i.exec(shopText);
    if (listTodoMatch) {
      return { handled: true, actionName: 'todo_list', speechReply: listTodos(), status: 'success', verified: true };
    }
    const completeTodoMatch = /^(?:complete|finish|done with)\s+(.+)$/i.exec(shopText)
      || /^mark\s+(.+?)\s+(?:as\s+)?(?:done|complete|finished)$/i.exec(shopText)
      || /^check\s+off\s+(.+)$/i.exec(shopText);
    if (completeTodoMatch) {
      const task = completeTodoMatch[1].trim();
      if (this.context.dryRun) {
        return { handled: true, actionName: 'todo_complete', speechReply: `Marked ${task} complete, sir.`, status: 'success', verified: true };
      }
      const reply = completeTodo(task);
      const missing = /could not find that open task/i.test(reply);
      return {
        handled: !missing,
        actionName: 'todo_complete',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    }
    const clearDoneMatch = /^(?:clear|remove)\s+(?:the\s+)?(?:completed|done|finished)\s+(?:tasks|to-?dos?|items)$/i.exec(shopText);
    if (clearDoneMatch) {
      if (this.context.dryRun) {
        return { handled: true, actionName: 'todo_clear_completed', speechReply: 'Cleared your completed tasks, sir.', status: 'success', verified: true };
      }
      return { handled: true, actionName: 'todo_clear_completed', speechReply: clearCompletedTodos(), status: 'success', verified: true };
    }
    const clearTodoMatch = /^(?:clear|empty)\s+(?:the\s+|my\s+)?(?:to-?do|todo)\s+list$/i.exec(shopText);
    if (clearTodoMatch) {
      if (this.context.dryRun) {
        return { handled: true, actionName: 'todo_clear_all', speechReply: 'Cleared your to-do list, sir.', status: 'success', verified: true };
      }
      this.setPendingApproval({
        id: `clear-todo-${Date.now()}`,
        action: 'todo_clear_all',
        summary: 'Clear your entire to-do list',
        answer: async (approved) => {
          this.setPendingApproval(null);
          if (approved) clearTodoList();
        },
      });
      return { handled: true, actionName: 'approval_requested', speechReply: 'Clear your entire to-do list? Say yes to confirm or no to cancel.', status: 'success', verified: true };
    }
    // Fast path for the stopwatch ("start the stopwatch", "stop the stopwatch", "stopwatch status").
    // Placed here, not with the countdown timers above: "stopwatch" has no "timer" word, so those
    // regexes never match it, and this block must not swallow "set a timer for five minutes".
    if (/^(?:start|begin|resume)\s+(?:the\s+)?stopwatch$/i.test(shopText)) {
      return { handled: true, actionName: 'start_stopwatch', speechReply: startStopwatch(), status: 'success', verified: true };
    }
    if (/^(?:stop)\s+(?:the\s+)?stopwatch$/i.test(shopText)) {
      return { handled: true, actionName: 'stop_stopwatch', speechReply: stopStopwatch(), status: 'success', verified: true };
    }
    if (/^(?:pause)\s+(?:the\s+)?stopwatch$/i.test(shopText)) {
      return { handled: true, actionName: 'pause_stopwatch', speechReply: pauseStopwatch(), status: 'success', verified: true };
    }
    if (/^(?:reset|clear)\s+(?:the\s+)?stopwatch$/i.test(shopText)) {
      return { handled: true, actionName: 'reset_stopwatch', speechReply: resetStopwatch(), status: 'success', verified: true };
    }
    if (/^(?:lap|mark a lap)(?:\s+(?:on|for)\s+(?:the\s+)?stopwatch)?$/i.test(shopText)) {
      return { handled: true, actionName: 'lap_stopwatch', speechReply: lapStopwatch(), status: 'success', verified: true };
    }
    if (/^(?:stopwatch\s+status|how long (?:is )?on (?:the\s+)?stopwatch|check (?:the\s+)?stopwatch|what(?:'s| is) (?:the\s+)?stopwatch (?:at|showing))$/i.test(shopText)) {
      return { handled: true, actionName: 'stopwatch_status', speechReply: stopwatchStatus(), status: 'success', verified: true };
    }

    // Right after an app was not found, a short name on its own ("Brave browser") is the app to open.
    if (this.lastAction === 'open_app_failed' && text.split(/\s+/).length <= 3 && !COMMAND_START.test(text)) {
      text = `open ${text}`;
      lower = text.toLowerCase();
    }

    // "play any song in YouTube", "search YouTube for lofi", "play Adele on YouTube": the top YouTube hit plays in
    // Music Hub's embedded player (user approved Dec 13); YouTube's search in the browser only where there is no hub.
    const tube = /^(?:play|search|find|look up|watch|put on|show(?: me)?)\s+(.+?)\s+(?:on|in|from)\s+youtube[.!?]*$/.exec(lower)
      ?? /^(?:search|look up)\s+youtube\s+for\s+(.+?)[.!?]*$/.exec(lower);
    if (tube && (this.context.playYouTube || this.context.openUrl || this.context.dryRun)) {
      const what = /^(?:any|a|some)\s+(?:song|music|track|video)s?$|^(?:something|anything|music|songs?)$/.test(tube[1]) ? 'popular songs' : tube[1];
      if (this.context.playYouTube && !this.context.dryRun) return youTubeInMusicHub(await this.context.playYouTube(what).catch(() => ({ ok: false })), what);
      if (this.context.dryRun) {
        return { handled: true, actionName: 'youtube_search', speechReply: `Searching YouTube for ${what}.`, status: 'success', verified: true };
      }
      try {
        await this.context.openUrl!(`https://www.youtube.com/results?search_query=${encodeURIComponent(what)}`);
        return { handled: true, actionName: 'youtube_search', speechReply: `Searching YouTube for ${what}.`, status: 'success', verified: true };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'open_site_failed', speechReply: `I could not open the browser: ${errorMsg}`, status: 'failure', verified: false, error: errorMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    const site = /^(?:open|play|go to|launch|start|show)\s+(?:the\s+)?(youtube|google|gmail)(?:\.com)?(?:\s+(?:website|site|page))?[.!?]*$/.exec(lower);
    // "play YouTube", "open YouTube": Music Hub's YouTube lane, not the browser (user approved Dec 13).
    if (site?.[1] === 'youtube' && this.context.playYouTube && !this.context.dryRun) {
      return youTubeInMusicHub(await this.context.playYouTube().catch(() => ({ ok: false })));
    }
    if (site && (this.context.openUrl || this.context.dryRun)) {
      const { url, name } = SITES[site[1]];
      if (this.context.dryRun) {
        return { handled: true, actionName: 'open_site', speechReply: `Opening ${name}.`, status: 'success', verified: true };
      }
      try {
        await this.context.openUrl!(url);
        return { handled: true, actionName: 'open_site', speechReply: `Opening ${name}.`, status: 'success', verified: true };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'open_site_failed', speechReply: `I could not open the browser: ${errorMsg}`, status: 'failure', verified: false, error: errorMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    // A named domain is a site, not an app: "open the website
    // wikipedia.org", "go to example.com", "open https://example.com/page".
    // A file name ("open notes.txt") is not a domain Kevo opens in the
    // browser, and "open the parish website" names no domain at all.
    // localhost and an IP address are sites too ("open localhost:3000",
    // "open 192.168.1.1"), over http unless a scheme was said; before,
    // they fell to the app branch as app names. A port may follow a domain.
    const domain = /^(?:open|go to|visit|launch|show(?: me)?)\s+(?:the\s+)?(?:website\s+|site\s+|web\s?page\s+)?((?:https?:\/\/)?(?:[a-z0-9-]+(?:\.[a-z0-9-]+)+|localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5})?(?:\/\S*)?)[.!?]*$/i.exec(text.trim());
    const domainHost = domain?.[1].replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
    const domainName = domainHost?.split(':')[0] ?? '';
    const domainTld = domainName.split('.').pop() ?? '';
    const isLocalHost = domainName === 'localhost'
      || (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(domainName) && domainName.split('.').every((o) => Number(o) <= 255));
    if (
      domain && domainHost && (isLocalHost || /^[a-z]{2,}$/.test(domainTld))
      && !['txt', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'gif', 'mp3', 'mp4', 'exe', 'zip', 'md'].includes(domainTld)
      && (this.context.openUrl || this.context.dryRun)
    ) {
      const url = /^https?:\/\//i.test(domain[1]) ? domain[1] : `${isLocalHost ? 'http' : 'https'}://${domain[1]}`;
      if (this.context.dryRun) {
        return { handled: true, actionName: 'open_site', speechReply: `Opening ${domainHost}.`, status: 'success', verified: true };
      }
      try {
        await this.context.openUrl!(url);
        return { handled: true, actionName: 'open_site', speechReply: `Opening ${domainHost}.`, status: 'success', verified: true };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'open_site_failed', speechReply: `I could not open the browser: ${errorMsg}`, status: 'failure', verified: false, error: errorMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    const web = /^(?:search (?:the )?(?:web|internet|online) for|google|look up|search online for)\s+(.+?)[.!?]*$/.exec(lower);
    if (web && (this.context.searchWeb || this.context.dryRun)) {
      if (this.context.dryRun) {
        return { handled: true, actionName: 'web_search', speechReply: `Searching the web for ${web[1]}.`, status: 'success', verified: true };
      }
      try {
        await this.context.searchWeb!(web[1]);
        return { handled: true, actionName: 'web_search', speechReply: `Searching the web for ${web[1]}.`, status: 'success', verified: true };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'web_search_failed', speechReply: `I could not open the browser: ${errorMsg}`, status: 'failure', verified: false, error: errorMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    // Weather (free Open-Meteo, no key): "what's the weather", "weather in Nairobi", "how's the weather in Haubstadt today".
    // Right after "Which city?", a short place name on its own is the answer.
    const onlineSwitch = parseOnlineLookupsSwitch(lower);
    if (onlineSwitch !== null && this.context.setOnlineLookupsEnabled) {
      this.context.setOnlineLookupsEnabled(onlineSwitch);
      return onlineSwitch
        ? { handled: true, actionName: 'online_lookups_on', speechReply: 'Online lookups are on. Ask, for example, what does serendipity mean, or convert 100 dollars to shillings.' }
        : { handled: true, actionName: 'online_lookups_off', speechReply: 'Online lookups are off.' };
    }

    // Offline fun: dice, facts and the quote of the day. Nothing is sent.
    const dice = parseDiceRequest(lower);
    if (dice) {
      const { rolls, reply } = rollDice(dice.count, dice.sides);
      return { handled: true, actionName: 'roll_dice', speechReply: reply, status: 'success', verified: true, verificationDetails: `Rolled ${rolls.join(', ')} on d${dice.sides}` };
    }
    // More than 20 dice (the user's limit stays 20): say so, instead of falling through to the AI.
    if (diceOverLimitRequest(lower)) {
      return { handled: true, actionName: 'dice_too_many', speechReply: 'I can roll up to 20 dice at a time.', status: 'failure', verified: false, reason: 'INVALID_ARGUMENT' };
    }
    if (isFactRequest(lower)) return { handled: true, actionName: 'random_fact', speechReply: randomFact(this.lastSpoken), status: 'success', verified: true };
    if (isQuoteRequest(lower)) return { handled: true, actionName: 'quote', speechReply: quoteOfTheDay(), status: 'success', verified: true };
    if (isStatusRequest(lower)) {
      return { handled: true, actionName: 'status_check', speechReply: statusReply(), status: 'success', verified: true };
    }

    // Same as "say that again": the last thing Kevo said (local replies included), not only the last AI answer.
    if (isRepeatRequest(lower)) {
      return { handled: true, actionName: 'repeat', speechReply: this.lastSpoken || lastAssistantReply(), status: 'success', verified: true };
    }

    if (isRecapRequest(lower)) {
      return { handled: true, actionName: 'conversation_recap', speechReply: formatRecap(), status: 'success', verified: true };
    }

    if (isAdviceRequest(lower)) {
      const asked = this.generation;
      const advice = await randomAdvice(this.context.onlineLookupsEnabled?.() ?? true);
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'random_advice', speechReply: advice, status: 'success', verified: true };
    }

    // Online, behind the online lookups switch: trivia (Open Trivia DB) and today in history (Wikipedia).
    if (isHistoryRequest(lower)) {
      return this.online(
        'today_in_history',
        'check today in history',
        () => todayInHistory(),
        (events) => (events ? `On this day in history: ${events}` : 'I could not find any recorded historical events for today, sir.')
      );
    }

    // Reading sources catalogue (offline) and the morning reading briefing
    // from feeds the user added themselves (online, behind the switch).
    const addFeed = parseAddReadingFeed(text);
    if (addFeed) {
      try {
        const feed = await addUserReadingFeed(addFeed.url);
        return { handled: true, actionName: 'reading_sources', speechReply: `Added ${feed.name} to your reading feeds, sir. Say "morning reading briefing" and I will brief you from it.`, status: 'success', verified: true, data: { feed: { name: feed.name } } };
      } catch (err) {
        return { handled: true, actionName: 'reading_sources', speechReply: err instanceof Error ? err.message : 'I could not add that feed, sir.', status: 'failure', verified: false };
      }
    }
    if (isReadingSourcesRequest(lower)) {
      return { handled: true, actionName: 'reading_sources', speechReply: formatReadingSources(readingSourceNameFromRequest(lower)), status: 'success', verified: true };
    }
    if (isReadingBriefingRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'reading_sources', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const briefing = await fetchReadingBriefing();
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'reading_sources', speechReply: briefing.speech, status: briefing.ok ? 'success' : 'failure', verified: briefing.ok, data: briefing.items.length ? { items: briefing.items } : undefined };
    }

    // Online, behind the online lookups switch: Hacker News top stories.
    if (isHackerNewsRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'hacker_news', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const hn = await fetchHackerNewsTop();
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'hacker_news', speechReply: hn.speech, status: hn.ok ? 'success' : 'failure', verified: hn.ok, data: hn.stories ? { stories: hn.stories } : undefined };
    }

    // Online, behind the online lookups switch: BBC headlines.
    if (isNewsRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'news_headlines', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const news = await fetchHeadlines();
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'news_headlines', speechReply: news.speech, status: news.ok ? 'success' : 'failure', verified: news.ok, data: news.items ? { items: news.items } : undefined };
    }

    // Crypto prices (free CoinGecko, no key): "crypto price of Bitcoin", "what's the price of ethereum".
    const coin = isCryptoRequest(lower);
    if (coin) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'crypto_price', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const price = await getCryptoPrice(coin);
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'crypto_price', speechReply: price.speech, status: price.ok ? 'success' : 'failure', verified: price.ok };
    }

    // Stock quotes (Yahoo Finance chart API, no key): "stock price of AAPL", "what's the stock price of MSFT".
    const ticker = parseStockRequest(lower);
    if (ticker) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'stock_quote', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const quote = await getStockQuote(ticker);
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'stock_quote', speechReply: quote.speech, status: quote.ok ? 'success' : 'failure', verified: quote.ok, data: quote.price !== undefined ? { symbol: quote.symbol, price: quote.price } : undefined };
    }

    // Football scores (ESPN scoreboard, no key): "what's the score", "football scores", "live scores".
    if (isSportsRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'sports_scores', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      const scores = await getSportsScores();
      if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
      return { handled: true, actionName: 'sports_scores', speechReply: scores.speech, status: scores.ok ? 'success' : 'failure', verified: scores.ok, data: scores.scores ? { scores: scores.scores } : undefined };
    }

    if (isCoinFlipRequest(lower)) {
      const coin = flipCoin();
      return { handled: true, actionName: 'flip_coin', speechReply: coin.speech, status: 'success', verified: true, data: { outcome: coin.outcome } };
    }
    const numPick = parseNumberPickRequest(lower);
    if (numPick) {
      const res = pickNumber(numPick.min, numPick.max);
      return { handled: true, actionName: 'pick_number', speechReply: res.speech, status: 'success', verified: true, data: res };
    }
    if (isPasswordRequest(lower)) {
      const len = parsePasswordLength(lower);
      const res = generatePassword(len);
      return { handled: true, actionName: 'generate_password', speechReply: res.speech, status: 'success', verified: true, data: res };
    }
    if (isIpRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'get_public_ip', speechReply: 'Online lookups are off.', status: 'failure', verified: false };
      try {
        const res = await getPublicIp();
        return { handled: true, actionName: 'get_public_ip', speechReply: res.speech, status: 'success', verified: true, data: { ip: res.ip } };
      } catch (err: any) {
        return { handled: true, actionName: 'get_public_ip', speechReply: `IP lookup failed: ${err?.message || 'unknown error'}`, status: 'failure', verified: false };
      }
    }
    // Dictionary by voice: "define serendipity", "what does serendipity mean". Online, behind the online lookups switch.
    const defineWord = parseDefineRequest(lower);
    if (defineWord) {
      if (!(this.context.onlineLookupsEnabled?.() ?? true)) {
        return { handled: true, actionName: 'define_word', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      }
      try {
        const entry = await lookupWord(defineWord);
        if (!entry) return { handled: true, actionName: 'define_word', speechReply: `The dictionary has no entry for ${defineWord}, sir.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        return { handled: true, actionName: 'define_word', speechReply: formatDefinition(entry), status: 'success', verified: true, data: entry };
      } catch (err: any) {
        return { handled: true, actionName: 'define_word', speechReply: `I could not look that word up: ${err?.message || String(err)}`, status: 'failure', verified: false, reason: 'EXECUTION_FAILED' };
      }
    }

    // Currency by voice: "convert 50 dollars to Kenyan shillings". Online,
    // behind the online lookups switch, on the same Frankfurter rate the
    // convert_currency tool uses. Units were already answered offline above.
    const currency = parseCurrencyRequest(lower);
    if (currency) {
      // Fail closed like online(): no switch wired means no lookup, not
      // a silent default-on. The generation guard matches online() too:
      // Stop or a new conversation while the rate is on its way leaves
      // nothing said.
      if (!this.context.onlineLookupsEnabled?.()) {
        return { handled: true, actionName: 'convert_currency', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      }
      const asked = this.generation;
      try {
        const conv = await convertCurrency(currency.amount, currency.from, currency.to);
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        if (!conv) return { handled: true, actionName: 'convert_currency', speechReply: `I could not find a rate from ${currency.from} to ${currency.to}, sir.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        return { handled: true, actionName: 'convert_currency', speechReply: formatConversion(conv), status: 'success', verified: true, data: conv };
      } catch (err: any) {
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        return { handled: true, actionName: 'convert_currency', speechReply: `I could not convert that: ${err?.message || String(err)}`, status: 'failure', verified: false, reason: 'EXECUTION_FAILED' };
      }
    }

    const spelling = parseSpellingRequest(lower);
    if (spelling) {
      const res = spelling.phonetic ? phoneticSpelling(spelling.word) : spellWord(spelling.word);
      return { handled: true, actionName: 'spell_word', speechReply: res.speech, status: 'success', verified: true, data: res };
    }

    // Online, behind the online lookups switch: trivia (Open Trivia DB). The old question goes first, so a failed or
    // blocked request leaves nothing for the next reply to answer.
    if (isTriviaRequest(lower)) {
      this.trivia = null;
      return this.online('trivia', 'get a trivia question', fetchTrivia, (question) => askTrivia((this.trivia = question)));
    }
    const weatherSwitch = parseWeatherSwitch(lower);
    if (weatherSwitch !== null && this.context.setWeatherEnabled) {
      this.context.setWeatherEnabled(weatherSwitch);
      return weatherSwitch
        ? { handled: true, actionName: 'weather_on', speechReply: 'Weather is on. Ask, for example, what is the weather in Nairobi.' }
        : { handled: true, actionName: 'weather_off', speechReply: 'Weather is off.' };
    }
    // Seven-day forecast with rain chances (Open-Meteo daily, no key): "what's the weather this week (in Nairobi)",
    // "7-day forecast". Same weather switch and "Which city?" follow-up as weather.
    const answeredWeekPlace = this.lastAction === 'week_forecast_needs_place' ? placeReply(text) : undefined;
    if (answeredWeekPlace || isWeekForecastRequest(lower)) {
      if (!this.context.weatherEnabled?.()) {
        return { handled: true, actionName: 'week_forecast_off', speechReply: 'Weather is off. It asks the free Open-Meteo service, which gets the city you name. Say turn on weather to allow it.', status: 'failure', verified: false };
      }
      const place = answeredWeekPlace ?? weekForecastPlace(text);
      if (!place) return { handled: true, actionName: 'week_forecast_needs_place', speechReply: 'Which city? Say, for example, weather this week in Nairobi.' };
      try {
        const summary = await fetchWeekForecast(place, { fahrenheit: this.context.useFahrenheit?.() });
        return { handled: true, actionName: 'week_forecast', speechReply: summary };
      } catch (err) {
        return { handled: true, actionName: 'week_forecast_failed', speechReply: `I could not get the week's forecast: ${String(err).replace(/^Error:\s*/, '')}` };
      }
    }

    // Chance of rain today or tomorrow: "will it rain tomorrow", "chance of rain in Nairobi".
    const answeredRainPlace = this.lastAction === 'rain_needs_place' ? placeReply(text) : undefined;
    const rainRequest = parseRainRequest(lower);
    if (answeredRainPlace || rainRequest) {
      if (!this.context.weatherEnabled?.()) {
        return { handled: true, actionName: 'rain_off', speechReply: 'Weather is off. It asks the free Open-Meteo service, which gets the city you name. Say turn on weather to allow it.', status: 'failure', verified: false };
      }
      const place = answeredRainPlace ?? rainPlace(text);
      if (!place) return { handled: true, actionName: 'rain_needs_place', speechReply: 'Which city? Say, for example, will it rain tomorrow in Nairobi?' };
      try {
        const summary = await fetchRainChance(place, { day: rainRequest?.day ?? 0 });
        return { handled: true, actionName: 'rain_chance', speechReply: summary };
      } catch (err) {
        return { handled: true, actionName: 'rain_failed', speechReply: `I could not get the chance of rain: ${String(err).replace(/^Error:\s*/, '')}` };
      }
    }

    const answeredPlace = this.lastAction === 'weather_needs_place' ? placeReply(text) : undefined;
    if (answeredPlace || isWeatherRequest(lower)) {
      if (!this.context.getWeather) return { handled: true, actionName: 'weather_unavailable', speechReply: 'Weather is not available right now.' };
      if (!this.context.weatherEnabled?.()) {
        return { handled: true, actionName: 'weather_off', speechReply: 'Weather is off. It asks the free Open-Meteo service, which gets the city you name. Say turn on weather to allow it.', status: 'failure', verified: false };
      }
      const place = answeredPlace ?? weatherPlace(text);
      try {
        const summary = await this.context.getWeather(place, /\btomorrow\b/.test(lower) ? 1 : 0);
        if (!summary) return { handled: true, actionName: 'weather_needs_place', speechReply: 'Which city? Say, for example, weather in Nairobi.' };
        return { handled: true, actionName: 'weather', speechReply: summary };
      } catch (err) {
        return { handled: true, actionName: 'weather_failed', speechReply: `I could not get the weather: ${String(err).replace(/^Error:\s*/, '')}` };
      }
    }

    // Air quality (free Open-Meteo air quality API, no key): "what's the air quality", "how's the air in Nairobi".
    // Same switch and last-place flow as weather; right after "Which city?", a short place name on its own is the answer.
    const answeredAqiPlace = this.lastAction === 'air_quality_needs_place' ? placeReply(text) : undefined;
    if (answeredAqiPlace || isAirQualityRequest(lower)) {
      if (!this.context.getAirQuality) return { handled: true, actionName: 'air_quality_unavailable', speechReply: 'Air quality is not available right now.' };
      if (!this.context.weatherEnabled?.()) {
        return { handled: true, actionName: 'air_quality_off', speechReply: 'Air quality is off. It asks the free Open-Meteo service, which gets the city you name. Say turn on weather to allow it.', status: 'failure', verified: false };
      }
      const place = answeredAqiPlace ?? airQualityPlace(text);
      const asked = this.generation;
      try {
        const summary = await this.context.getAirQuality(place);
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        if (!summary) return { handled: true, actionName: 'air_quality_needs_place', speechReply: 'Which city? Say, for example, air quality in Nairobi.' };
        return { handled: true, actionName: 'air_quality', speechReply: summary };
      } catch (err) {
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        return { handled: true, actionName: 'air_quality_failed', speechReply: `I could not get the air quality: ${String(err).replace(/^Error:\s*/, '')}` };
      }
    }

    // Next public holiday (free Nager.Date, no key; default country US — the dispatcher has no country notion):
    // "when is the next holiday", "what's the next public holiday".
    if (isHolidayRequest(lower)) {
      if (!this.context.onlineLookupsEnabled?.()) return { handled: true, actionName: 'next_holiday', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      const asked = this.generation;
      try {
        const holiday = await getNextHoliday();
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        if ('error' in holiday) return { handled: true, actionName: 'holiday_failed', speechReply: holiday.error, status: 'failure', verified: false, error: holiday.error, reason: 'EXECUTION_FAILED' };
        return { handled: true, actionName: 'next_holiday', speechReply: formatHolidaySpeech(holiday), status: 'success', verified: true };
      } catch (err) {
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        const errMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'holiday_failed', speechReply: `I could not get the next holiday: ${errMsg}`, status: 'failure', verified: false, error: errMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    // Daily Briefing Scheduler (Phase 4 Step 4.3)
    // 1. "schedule daily briefing at 8 AM", "set morning briefing for 8:30"
    const scheduleBriefingMatch = /^(?:please\s+)?(?:schedule|set(?: up)?|turn on|enable)\s+(?:a\s+|the\s+)?(?:daily\s+|morning\s+)?briefing(?:\s+(?:at|for)\s+(.+))?$/i.exec(text.trim());
    if (scheduleBriefingMatch) {
      const timeStr = scheduleBriefingMatch[1]?.trim().replace(/[.!?]+$/, '') || '8:00 AM';
      try {
        const rem = this.context.scheduleDailyBriefing
          ? await this.context.scheduleDailyBriefing(timeStr)
          : await scheduleDailyBriefing(timeStr);
        const matchTime = /\((.+?)\)/.exec(rem.message)?.[1] || timeStr;
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: `Daily briefing scheduled for ${matchTime} every day, sir.`,
        };
      } catch (err: any) {
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: `Could not schedule daily briefing: ${err?.message || 'invalid time'}.`,
        };
      }
    }

    // 2. "turn off daily briefing", "disable daily briefing", "cancel daily briefing"
    const cancelBriefingMatch = /^(?:please\s+)?(?:turn off|disable|cancel|stop|remove)\s+(?:the\s+)?(?:daily\s+|morning\s+)?briefing(?:\s+schedule)?$/i.exec(text.trim());
    if (cancelBriefingMatch) {
      const cancelled = this.context.cancelDailyBriefing
        ? await this.context.cancelDailyBriefing()
        : await cancelDailyBriefingSchedule();
      return {
        handled: true,
        actionName: 'schedule_briefing',
        speechReply: cancelled ? 'Daily briefing disabled, sir.' : 'No daily briefing schedule was active, sir.',
      };
    }

    // 3. "when is my daily briefing?", "check daily briefing"
    const checkBriefingMatch = /^(?:when is|what is|check|status of)\s+(?:the\s+|my\s+)?(?:daily\s+|morning\s+)?briefing(?:\s+scheduled)?$/i.exec(text.trim().replace(/[.!?]+$/, ''));
    if (checkBriefingMatch) {
      const active = this.context.getDailyBriefingSchedule
        ? await this.context.getDailyBriefingSchedule()
        : await getDailyBriefingSchedule();
      if (active) {
        const timeLabel = /\((.+?)\)/.exec(active.message)?.[1] || new Date(active.trigger_at).toLocaleTimeString();
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: `Daily briefing is scheduled for ${timeLabel} every day, sir.`,
        };
      }
      return {
        handled: true,
        actionName: 'schedule_briefing',
        speechReply: 'No daily briefing is currently scheduled, sir.',
      };
    }

    // 1. Briefing command
    if (lower.includes('briefing') || lower.includes('morning update') || lower.includes('status report')) {
      const briefingSummary = this.context.getBriefing ? await this.context.getBriefing() : '';
      if (briefingSummary) {
        return { handled: true, actionName: 'briefing', speechReply: briefingSummary, status: 'success', verified: true };
      }
      // No briefing source, or an empty one: nothing was measured, so no
      // "nominal" and no "ready" — those were claims nobody had checked.
      return {
        handled: true,
        actionName: 'briefing',
        speechReply: 'The briefing is not available, sir. Nothing was measured for it.',
        status: 'failure',
        verified: false,
        reason: 'BRIEFING_UNAVAILABLE',
      };
    }

    // Hide this song for a month: skips it in shuffle, mixes and radio for 30 days.
    if (/\bhide (?:this|the) (?:song|track)\b|\bhide (?:it|this) for a month\b/i.test(lower)) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      if (!track || !track.title) {
        return { handled: true, actionName: 'hide_song', speechReply: 'Nothing is playing to hide, sir.', status: 'failure', verified: false };
      }
      const reply = hideCurrentSong(track.title, track.artist);
      return { handled: true, actionName: 'hide_song', speechReply: reply, status: 'success', verified: true, data: { title: track.title } };
    }

    // Play a random song from the library: "play a random song", "play something random".
    if (/\bplay (?:a |an )?random (?:song|track)\b|\bplay something random\b/i.test(lower)) {
      if (!this.context.playTracks || !this.context.getMusicLibrary) {
        return { handled: true, actionName: 'music_random', speechReply: 'A random song needs the Music Hub library, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const library = filterHidden(this.context.getMusicLibrary());
      if (!library.length) {
        return { handled: true, actionName: 'music_random', speechReply: 'There is nothing to play in the library, sir.', status: 'failure', verified: false };
      }
      const pick = library[Math.floor(Math.random() * library.length)];
      const played = await this.context.playTracks([pick]);
      if (!played.ok) {
        return { handled: true, actionName: 'music_random', speechReply: 'I picked a song, sir, but the Music Hub could not play it.', status: 'failure', verified: false };
      }
      return { handled: true, actionName: 'music_random', speechReply: `Playing a random song: ${cleanSpokenTitle(pick.title)}${pick.artist ? ' by ' + cleanSpokenTitle(pick.artist) : ''}.`, status: 'success', verified: true, data: { title: pick.title } };
    }

    // "Play something like this", "recommend some music like this": similar tracks from the Music Hub library.
    // Before the music commands below, or "play something like this" would be heard as a search for that phrase.
    if (isRecommendRequest(lower)) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      const library = this.context.getMusicLibrary ? this.context.getMusicLibrary() : [];
      const res = recommendSimilar(track, library);
      return { handled: true, actionName: 'recommend_similar', speechReply: res.speech, status: 'success', verified: true, data: res.suggestions ? { suggestions: res.suggestions } : undefined };
    }

    // Local artist radio: "play radio like this", "start a radio", "artist radio".
    // After recommendations, which name similar tracks instead of queueing them; before the DJ mood queue,
    // the radio search and the generic "play X" branch below, or "artist radio" would be heard as a mood,
    // a station search, or a search for that phrase.
    if (isArtistRadioRequest(lower)) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      if (!track) {
        return { handled: true, actionName: 'artist_radio', speechReply: 'Nothing is playing to base a radio queue on, sir.', status: 'failure', verified: false };
      }
      if (!this.context.playTracks) {
        return { handled: true, actionName: 'artist_radio', speechReply: 'A radio queue needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const library = this.context.getMusicLibrary ? this.context.getMusicLibrary() : [];
      const built = buildArtistRadioQueue(track, library);
      if (!built.queue.length) {
        return { handled: true, actionName: 'artist_radio', speechReply: formatArtistRadioReply(track, built), status: 'failure', verified: false };
      }
      const played = await this.context.playTracks(built.queue);
      if (!played.ok) {
        return { handled: true, actionName: 'artist_radio', speechReply: 'I built a radio queue, sir, but the Music Hub could not queue it.', status: 'failure', verified: false };
      }
      return { handled: true, actionName: 'artist_radio', speechReply: formatArtistRadioReply(track, built), status: 'success', verified: true, data: { seed: track.title, count: played.count, similarCount: built.similarCount } };
    }

    // DJ / mood queue: "play something upbeat", "play a chill mix", "DJ for my workout".
    // Before the generic "play X" branch below, or "play something upbeat" would be heard as a search for that phrase.
    // After recommendations, or "play something like this" would be heard as a mood request.
    // Goodnight routine: lowers volume, calm mix, sleep timer, mentions next alarm.
    if (/^good ?night(?:,? (?:kevo|sir))?$/.test(lower.trim().replace(/[.!]+$/, ''))) {
      let volumeLowered = false;
      if (this.context.setMusicVolume) {
        this.context.setMusicVolume({ kind: 'set', level: 20 });
        volumeLowered = true;
      }
      let mixStarted = false;
      let calmTagged = true;
      if (this.context.playTracks && this.context.getMusicLibrary) {
        const library = this.context.getMusicLibrary();
        const built = buildMoodQueue('sleep', library, 5);
        calmTagged = built.fromMetadata;
        // A player that throws is a mix that did not start; the reply and sleep timer still follow.
        if (built.queue.length) mixStarted = await this.context.playTracks(built.queue).then((played) => !!played?.ok, () => false);
      }
      setSleepTimer(30, () => {
        if (this.context.pauseMusic) this.context.pauseMusic();
      });
      // Only tomorrow's first alarm, not the whole alarm list (user approved Dec 13, 2026).
      const alarms = await firstAlarmTomorrow(new Date(this.now()));
      const reply = `Good night, sir. ${volumeLowered ? 'Volume lowered' : 'Volume not lowered (no Music Hub)'}, ${!mixStarted ? 'no calm mix could start (empty library or no Music Hub)' : calmTagged ? 'calm mix started' : 'a shuffle of your library started (no calm genre tags found)'}, with a 30-minute sleep timer. ${alarms || 'No alarms set.'}`;
      return { handled: true, actionName: 'goodnight', speechReply: reply, status: 'success', verified: true };
    }

    // Timed mixes: "play 30 minutes of chill music"
    const timed = parseTimedMoodRequest(lower);
    if (timed) {
      if (!this.context.playTracks) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: 'A timed mix needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const library = this.context.getMusicLibrary ? this.context.getMusicLibrary() : [];
      const limit = timedQueueLimit(timed.minutes);
      const built = buildMoodQueue(timed.mood, library, limit);
      if (!built.queue.length) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: formatMoodQueueReply(timed.mood, built) + ` for about ${timed.minutes} minutes.`, status: 'failure', verified: false };
      }
      const played = await this.context.playTracks(built.queue);
      if (!played.ok) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: 'I built a timed mix, sir, but the Music Hub could not queue it.', status: 'failure', verified: false };
      }
      return { handled: true, actionName: 'dj_mood_queue', speechReply: formatMoodQueueReply(timed.mood, built) + ` Aimed at about ${timed.minutes} minutes.`, status: 'success', verified: true, data: { mood: timed.mood, minutes: timed.minutes, count: played.count } };
    }

    const moodReq: Mood | null = parseMoodRequest(lower);
    if (moodReq) {
      if (!this.context.playTracks) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: 'A mood mix needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const library = this.context.getMusicLibrary ? this.context.getMusicLibrary() : [];
      const built = buildMoodQueue(moodReq, library);
      if (!built.queue.length) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: formatMoodQueueReply(moodReq, built), status: 'failure', verified: false };
      }
      const played = await this.context.playTracks(built.queue);
      if (!played.ok) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: 'I built a mood mix, sir, but the Music Hub could not queue it.', status: 'failure', verified: false };
      }
      return { handled: true, actionName: 'dj_mood_queue', speechReply: formatMoodQueueReply(moodReq, built), status: 'success', verified: true, data: { mood: moodReq, count: played.count } };
    }

    // Internet radio search by voice: "find a jazz radio station", "play a news radio station".
    // Search only: the reply names stations and points at the Radio tab to play one.
    const radioReq = parseRadioSearchRequest(lower);
    if (radioReq) {
      return this.online('radio_search', 'search radio stations', () => searchRadioStationsVoice(radioReq.query), (stations) =>
        formatRadioSearchReply(radioReq.query, stations),
      );
    }

    // Audius search by voice: "find me some free tracks by Sauti Sol on
    // Audius". Naming Audius makes it this, not discovery below; search
    // only — it names tracks, never claims playback.
    const audiusReq = parseAudiusRequest(lower);
    if (audiusReq) {
      return this.online('audius_search', 'search Audius', () => searchAudiusTracks(audiusReq.query, 5), (tracks) =>
        tracks.length ? `On Audius for ${audiusReq.query}, sir: ${formatAudiusResults(tracks)}.` : `No tracks found on Audius for ${audiusReq.query}, sir.`,
      );
    }

    // Online music discovery by voice: "find new music like Adele", "discover songs about love".
    // Real tracks from Audius and iTunes, behind the online lookups switch. Discovery only — it names tracks, never claims playback.
    const discoveryReq = parseDiscoveryRequest(lower);
    if (discoveryReq) {
      return this.online('music_discovery', 'discover new music', () => discoverMusic(discoveryReq.query), (results) =>
        formatDiscoveryReply(discoveryReq.query, results),
      );
    }

    // Voice playlist builder: "create a playlist called Chill", "make a playlist of Adele",
    // Snooze the reminder that just went off (or the next one): "snooze", "snooze it for five minutes", "snooze 5 minutes".
    const snoozeMatch = lower
      .replace(/[.!?]+$/, '')
      .trim()
      .match(SNOOZE);
    const snoozeMinutes = snoozeMatch ? (snoozeMatch[1] ? parseSpokenCount(snoozeMatch[1]) : 10) : null;
    if (snoozeMatch && snoozeMinutes !== null && snoozeMinutes > 0) {
      const minutes = snoozeMinutes;
      if (this.context.snoozeNextReminder) {
        const result = await this.context.snoozeNextReminder(minutes);
        if (result.ok) {
          const what = result.message ? `"${result.message}"` : 'the reminder';
          return { handled: true, actionName: 'snooze_reminder', speechReply: `Snoozed ${what} for ${minutes} minutes, sir.`, status: 'success', verified: true };
        }
        return { handled: true, actionName: 'snooze_reminder', speechReply: "There's nothing to snooze.", status: 'failure', verified: false };
      }
      return { handled: true, actionName: 'snooze_reminder', speechReply: 'Snoozing reminders is not available right now, sir.', status: 'failure', verified: false };
    }

    // Spoken next alarm time: "when is my next alarm" or "what is the next alarm".
    if (/^(?:when is my next alarm|what is the next alarm|next alarm time)$/i.test(text.trim())) {
      const alarms = await getAlarms();
      if (!alarms.length) {
        return { handled: true, actionName: 'next_alarm', speechReply: 'You have no alarms set.', status: 'success', verified: true };
      }
      const sorted = alarms.sort((a, b) => a.trigger_at - b.trigger_at);
      const next = sorted[0];
      const when = new Date(next.trigger_at);
      const timeStr = formatTimeOfDay(when.getHours(), when.getMinutes());
      return { handled: true, actionName: 'next_alarm', speechReply: `The next alarm is at ${timeStr}.`, status: 'success', verified: true };
    }


    // Spoken next reminder: "what is my next reminder" or "when is my next alarm".
    if (/^(?:what(?:'s| is) my next (?:reminder|alarm)|when is my next (?:reminder|alarm))$/i.test(text.trim())) {
      const reminders = this.context.listReminders ? await this.context.listReminders() : await listReminders();
      return { handled: true, actionName: 'next_reminder', speechReply: formatNextReminderReply(nextReminder(reminders || [])), status: 'success', verified: true };
    }

    // Spoken list of the next three alarms.
    if (/^(?:what are my next three alarms|list the next three alarms|next three alarms)$/i.test(text.trim())) {
      const alarms = await getAlarms();
      if (!alarms.length) {
        return { handled: true, actionName: 'next_three_alarms', speechReply: 'You have no alarms set.', status: 'success', verified: true };
      }
      const sorted = alarms.sort((a, b) => a.trigger_at - b.trigger_at).slice(0, 3);
      const times = sorted.map(a => {
        const when = new Date(a.trigger_at);
        return formatTimeOfDay(when.getHours(), when.getMinutes());
      });
      const reply = times.length === 1 ? `Next alarm: ${times[0]}.` : `Next alarms: ${times.join(', ')}.`;
      return { handled: true, actionName: 'next_three_alarms', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken relative time to next reminder: "how long until my next reminder".
    if (/^(?:how long until my next reminder|when is my next reminder due)$/i.test(text.trim())) {
      const reminders = this.context.listReminders ? await this.context.listReminders() : await listReminders();
      return { handled: true, actionName: 'next_reminder_relative', speechReply: formatRelativeNextReminder(reminders || []), status: 'success', verified: true };
    }

    // Spoken count of pending reminders: "how many reminders do I have".
    if (/^(?:how many reminders do I have|how many reminders)$/i.test(text.trim())) {
      const reminders = this.context.listReminders ? await this.context.listReminders() : await listReminders();
      return { handled: true, actionName: 'reminder_count', speechReply: formatReminderCount(countPendingReminders(reminders || [])), status: 'success', verified: true };
    }

    // Pause music for a spoken number of minutes: "pause for 5 minutes".
    const pauseFor = /^(?:please\s+)?pause(?: the music)? for (\d+) minutes?$/i.exec(text.trim());
    if (pauseFor) {
      const mins = parseInt(pauseFor[1], 10);
      if (mins > 0 && mins < 120) {
        if (this.context.pauseMusic) this.context.pauseMusic();
        setTimeout(() => { if (this.context.resumeMusic) this.context.resumeMusic(); }, mins * 60 * 1000);
        return { handled: true, actionName: 'pause_for', speechReply: `Paused for ${mins} minutes, sir.`, status: 'success', verified: true };
      }
      return { handled: true, actionName: 'pause_for', speechReply: 'Please say a number of minutes between 1 and 120, sir.', status: 'failure', verified: false };
    }

    // The play queue: "add Hello to the queue", "play Hello next", "what's next", "clear the queue".
    // Before "add this song to …" and the playlist builder, which would otherwise save to a playlist named "queue".
    const queueReq = parseQueueRequest(lower);
    if (queueReq) {
      const unavailable = { handled: true, actionName: 'music_queue', speechReply: 'The play queue needs the Music Hub, which is not available right now, sir.', status: 'failure' as const, verified: false };
      if (queueReq.kind === 'add-current') {
        const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
        return track
          ? { handled: true, actionName: 'music_queue_add', speechReply: `"${track.title}" is playing now, sir.`, status: 'success', verified: true }
          : { handled: true, actionName: 'music_queue_add', speechReply: 'Nothing is playing right now, sir. Name a song to queue.', status: 'failure', verified: false };
      }
      if (queueReq.kind === 'add') {
        if (!this.context.queueTrack) return { ...unavailable, actionName: 'music_queue_add' };
        const res = await this.context.queueTrack(queueReq.query, queueReq.next);
        return { handled: true, actionName: 'music_queue_add', speechReply: formatQueueAddReply(queueReq.query, queueReq.next, res), status: res.ok ? 'success' : 'failure', verified: res.ok };
      }
      if (queueReq.kind === 'upcoming') {
        // A bare "what's next" while nothing is playing is about the next reminder, not the music queue (user, Dec 13, 2026).
        if (!queueReq.list && isBareWhatsNext(lower) && this.context.getCurrentTrack && !this.context.getCurrentTrack()) {
          const reminders = this.context.listReminders ? await this.context.listReminders() : await listReminders();
          return { handled: true, actionName: 'next_reminder', speechReply: formatNextReminderReply(nextReminder(reminders || [])), status: 'success', verified: true };
        }
        if (!this.context.getUpcoming) return { ...unavailable, actionName: 'music_queue_next' };
        const up = this.context.getUpcoming(3);
        return { handled: true, actionName: 'music_queue_next', speechReply: formatUpcomingReply(up.tracks, up.total, queueReq.list), status: 'success', verified: true };
      }
      if (!this.context.clearQueue) return { ...unavailable, actionName: 'music_queue_clear' };
      return { handled: true, actionName: 'music_queue_clear', speechReply: formatClearReply(this.context.clearQueue()), status: 'success', verified: true };
    }

    // "Save this song" or "add this song to Chill" acts on whatever is playing now.
    const saveThis = text.trim().match(/^(?:save this (?:song|track)|add this (?:song|track) to (.+))$/i);
    if (saveThis) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      if (!track) {
        return { handled: true, actionName: 'save_this_song', speechReply: 'Nothing playing right now, sir.', status: 'failure', verified: false };
      }
      const playlist = saveThis[1] ? saveThis[1].trim() : 'Saved by Kevo';
      if (this.context.addTrackToPlaylist) {
        const result = await this.context.addTrackToPlaylist(track.title, playlist);
        if (result.ok) {
          return { handled: true, actionName: 'save_this_song', speechReply: `Saved "${track.title}" to ${playlist}, sir.`, status: 'success', verified: true };
        }
      }
      return { handled: true, actionName: 'save_this_song', speechReply: 'Could not save the song right now, sir.', status: 'failure', verified: false };
    }

    // "add Hello to playlist Chill", "play playlist Chill", "list my playlists".
    // Before the generic "play X" branch below, or "play playlist Chill" would be heard as a search for "playlist Chill".
    const playlistReq = parsePlaylistRequest(lower);
    if (playlistReq) {
      if (playlistReq.kind === 'list') {
        const lists = this.context.listPlaylists ? this.context.listPlaylists() : [];
        return { handled: true, actionName: 'playlist_list', speechReply: formatPlaylistList(lists), status: 'success', verified: true };
      }
      if (playlistReq.kind === 'play-unnamed') {
        // "play my playlist": the user's only playlist plays; otherwise say
        // which playlists there are, or that there are none.
        const lists = this.context.listPlaylists ? this.context.listPlaylists() : [];
        if (lists.length !== 1 || !this.context.playPlaylist) {
          const speechReply = lists.length > 1
            ? `${formatPlaylistList(lists)} Which one should I play? Say, for example, "play playlist ${lists[0].name}".`
            : formatPlaylistList(lists);
          return { handled: true, actionName: 'playlist_play', speechReply, status: lists.length > 1 ? 'success' : 'failure', verified: false };
        }
        const only = await this.context.playPlaylist(lists[0].name);
        return { handled: true, actionName: 'playlist_play', speechReply: formatPlaylistResult({ kind: 'play', name: lists[0].name }, only), status: only.ok ? 'success' : 'failure', verified: only.ok };
      }
      if (playlistReq.kind === 'create' && !this.context.createPlaylist) {
        return { handled: true, actionName: 'playlist_create', speechReply: 'Playlists need the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      if (playlistReq.kind === 'add' && !this.context.addTrackToPlaylist) {
        return { handled: true, actionName: 'playlist_add', speechReply: 'Playlists need the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      if (playlistReq.kind === 'play' && !this.context.playPlaylist) {
        return { handled: true, actionName: 'playlist_play', speechReply: 'Playlists need the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const res = playlistReq.kind === 'create'
        ? await this.context.createPlaylist!(playlistReq.name, playlistReq.query)
        : playlistReq.kind === 'add'
          ? await this.context.addTrackToPlaylist!(playlistReq.trackQuery, playlistReq.playlistName)
          : await this.context.playPlaylist!(playlistReq.name);
      return { handled: true, actionName: 'playlist_' + playlistReq.kind, speechReply: formatPlaylistResult(playlistReq, res), status: res.ok ? 'success' : 'failure', verified: res.ok };
    }



    // Spoken previous artist: "who was the last artist" or "what was the previous artist".
    if (/^(?:who was the last artist|what was the previous artist|last artist)$/i.test(text.trim())) {
      if (!this.context.getPreviousTrack) return { handled: true, actionName: 'last_artist', speechReply: 'Previous track lookup needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const prev = this.context.getPreviousTrack();
      if (!prev || !prev.artist) return { handled: true, actionName: 'last_artist', speechReply: 'There is no previous artist, sir.', status: 'success', verified: true };
      return { handled: true, actionName: 'last_artist', speechReply: `The last artist was ${prev.artist}.`, status: 'success', verified: true };
    }

    // What was the last song? Answers with the track played just before the current one.
    // Not a request to skip; "previous song" still skips.
    if (parseLastSongRequest(lower)) {
      if (!this.context.getPreviousTrack) return { handled: true, actionName: 'last_song', speechReply: 'Previous track lookup needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const prev = this.context.getPreviousTrack();
      if (!prev || !prev.title) return { handled: true, actionName: 'last_song', speechReply: 'There is no previous track, sir.', status: 'failure', verified: false };
      const by = prev.artist ? ` by ${prev.artist}` : '';
      return { handled: true, actionName: 'last_song', speechReply: `The last song was ${prev.title}${by}, sir.`, status: 'success', verified: true, data: prev };
    }

    // Play the Music Hub's Liked mix by voice: "play my liked songs", "play my favorites".
    // Before the general "play ..." search, so it does not search for a song called "my liked songs".
    if (parseLikedRequest(lower)) {
      if (!this.context.playLikedMix) return { handled: true, actionName: 'play_liked', speechReply: 'Playing liked songs needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      if (this.context.dryRun) return { handled: true, actionName: 'play_liked', speechReply: 'Would play your liked songs, sir.', status: 'success', verified: false };
      const count = await this.context.playLikedMix();
      if (count === 0) return { handled: true, actionName: 'play_liked', speechReply: 'You have no liked songs yet, sir.', status: 'failure', verified: false };
      return { handled: true, actionName: 'play_liked', speechReply: `Playing your ${count} liked song${count === 1 ? '' : 's'}, sir.`, status: 'success', verified: true, data: { count } };
    }

    // Like the current song: "like this song", "I like this".
    if (/^(?:like this(?: song)?|i like this(?: song)?|like the current song)$/i.test(text.trim())) {
      if (!this.context.likeCurrent || !this.context.isCurrentLiked) return { handled: true, actionName: 'like_current', speechReply: 'Liking songs needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      if (this.context.isCurrentLiked()) return { handled: true, actionName: 'like_current', speechReply: 'Already liked.', status: 'success', verified: true };
      const ok = this.context.likeCurrent();
      if (!ok) return { handled: true, actionName: 'like_current', speechReply: 'Nothing is playing.', status: 'failure', verified: false };
      return { handled: true, actionName: 'like_current', speechReply: 'Liked.', status: 'success', verified: true };
    }

    // Unlike the current song: "unlike this song", "I don't like this".
    if (/^(?:unlike this(?: song)?|i don'?t like this(?: song)?|unlike the current song)$/i.test(text.trim())) {
      if (!this.context.unlikeCurrent) return { handled: true, actionName: 'unlike_current', speechReply: 'Unliking songs needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const removed = this.context.unlikeCurrent();
      if (!removed) return { handled: true, actionName: 'unlike_current', speechReply: 'This song was not liked, or nothing is playing, sir.', status: 'failure', verified: false };
      return { handled: true, actionName: 'unlike_current', speechReply: 'Unliked this song, sir.', status: 'success', verified: true };
    }

    // How many liked songs: "how many liked songs do I have".
    if (/^(?:how many liked songs(?: do i have)?|how many favorites(?: do i have)?)$/i.test(text.trim())) {
      if (!this.context.getLikedCount) return { handled: true, actionName: 'liked_count', speechReply: 'Liked song count needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const count = this.context.getLikedCount();
      const reply = count === 0 ? 'You have no liked songs.' : `You have ${count} liked song${count === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'liked_count', speechReply: reply, status: 'success', verified: true };
    }

    // Playback speed by voice: "play at 1.5x", "slow down", "speed up", "normal speed", "what speed is this".
    // Before the "play ..." search, or "play at 1.5x" would be searched for as a song.
    const speedReq = parseSpeedRequest(lower);
    if (speedReq) {
      if (speedReq.kind === 'status') {
        if (!this.context.getPlaybackSpeed) return { handled: true, actionName: 'music_speed', speechReply: 'Playback speed needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
        const now = this.context.getPlaybackSpeed();
        return { handled: true, actionName: 'music_speed', speechReply: formatSpeedReply(speedReq, now, now), status: 'success', verified: true };
      }
      if (speedReq.kind === 'unsupported') {
        return { handled: true, actionName: 'music_speed', speechReply: formatSpeedReply(speedReq, 1, 1), status: 'failure', verified: false, reason: 'UNSUPPORTED_SPEED' };
      }
      if (!this.context.setPlaybackSpeed) return { handled: true, actionName: 'music_speed', speechReply: 'Playback speed needs the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      const change = speedReq.kind === 'step' ? { step: speedReq.direction } : { speed: speedReq.kind === 'normal' ? 1 : speedReq.speed };
      if (this.context.dryRun) return { handled: true, actionName: 'music_speed', speechReply: 'Would change the playback speed, sir.', status: 'success', verified: false };
      const res = this.context.setPlaybackSpeed(change);
      return { handled: true, actionName: 'music_speed', speechReply: formatSpeedReply(speedReq, res.before, res.after), status: 'success', verified: true, data: res };
    }

    // 2. Music & Media Commands. Whole request only: a refusal, question
    // or hypothetical mentioning pause + music ("don't pause the music",
    // "should I pause the music", "what happens if I pause the music")
    // is not a request to pause, so it falls through to the model.
    if (
      /^(?:pause|pause it|pause the music|pause music|stop the music|stop music|pause playback)(?: now| please| for me)?[.!?]*$/.test(lower)
    ) {
      this.context.pauseMusic?.();
      return { handled: true, actionName: 'pause_music', speechReply: 'Music paused, sir.' };
    }

    if (/^(?:play music|resume(?: the)? music|resume playback|start music|unpause(?: the music)?|resume|play)[.!?]*$/.test(lower)) {
      this.context.playMusic?.();
      return { handled: true, actionName: 'play_music', speechReply: 'Resuming your music, sir.' };
    }

    if ((lower.startsWith('play ') || lower.startsWith('stream ')) && !lower.includes('game') && !lower.includes('video')) {
      // "play some Rhumba for me" searches for Rhumba: the filler around the
      // name is not part of it. A bare "play some" names nothing, so Kevo
      // asks instead of searching for "some".
      const songQuery = text
        .replace(/^(play|stream)\s+/i, '')
        .replace(/[.!?]+$/, '')
        .replace(/[\s,]+(?:please|for me)$/i, '')
        .replace(/^some\s+/i, '')
        .trim();
      if (!songQuery || /^(?:some|anything|something)$/i.test(songQuery)) {
        return { handled: true, actionName: 'play_unclear', speechReply: 'Play what, sir? Name a song, artist or genre.' };
      }
      if (songQuery) {
        if (this.context.searchMusic) {
          const found = await this.context.searchMusic(songQuery);
          return {
            handled: true,
            actionName: 'search_play_music',
            speechReply: found
              ? `Playing "${songQuery}" for you now, sir.`
              : this.context.searchMusicFailure?.() === 'preview-only'
                ? `I found "${songQuery}", sir, but only a 30-second clip is available, so I did not play it.`
                : `Searched Music Hub for "${songQuery}", sir.`,
          };
        }
        this.context.playMusic?.();
        return { handled: true, actionName: 'play_music', speechReply: `Playing "${songQuery}", sir.` };
      }
    }

    if (lower.startsWith('search song ') || lower.startsWith('search music ') || lower.startsWith('find song ')) {
      const songQuery = text.replace(/^(search song|search music|find song)\s+/i, '').trim();
      if (songQuery && this.context.searchMusic) {
        await this.context.searchMusic(songQuery);
        return {
          handled: true,
          actionName: 'search_music',
          speechReply: `Searching Music Hub for "${songQuery}", sir.`,
        };
      }
    }

    // "find my note about the meeting", "do I have a note on equalizer": the same vault search.
    const noteQuery = /^(?:kevo[\s,]+)?(?:(?:can you |please )?find (?:my|the|a) notes? (?:about|on|for)|do i have (?:a|any) notes? (?:about|on)|is there a note (?:about|on)) (.+?)[.!?]*$/i.exec(text.trim())?.[1]?.trim();
    if (noteQuery && this.context.searchVault) {
      const summary = await this.context.searchVault(noteQuery);
      return { handled: true, actionName: 'search_vault', speechReply: summary };
    }

    // Vault / notes BM25 search: "search notes for equalizer", "find in vault Spaces"
    if (
      lower.startsWith('search notes ') ||
      lower.startsWith('search note ') ||
      lower.startsWith('search vault ') ||
      lower.startsWith('find in vault ') ||
      lower.startsWith('search my notes ') ||
      lower.startsWith('find notes ')
    ) {
      const vaultQuery = text
        .replace(
          /^(search notes for|search note for|search notes|search note|search vault for|search vault|find in vault|search my notes for|search my notes|find notes for|find notes)\s+/i,
          ''
        )
        .trim();
      if (vaultQuery && this.context.searchVault) {
        const summary = await this.context.searchVault(vaultQuery);
        return { handled: true, actionName: 'search_vault', speechReply: summary };
      }
    }

    // Jump inside the current track: "skip ahead 30 seconds", "go back 10 seconds", "start this song over".
    const seekSaid = lower.replace(/[.!?]+$/, '').trim();
    const seekAhead = seekSaid.match(SEEK_AHEAD);
    const seekBack = seekSaid.match(SEEK_BACK);
    const seekSeconds = (m: RegExpMatchArray | null): number | null => {
      if (!m) return null;
      const n = parseSpokenCount(m[1]);
      if (n === null || n <= 0) return null;
      return /^m/.test(m[2] ?? '') ? n * 60 : n;
    };
    const aheadSecs = seekSeconds(seekAhead);
    const backSecs = seekSeconds(seekBack);
    const seekStart = /^(?:start (?:this |the )?(?:song|track) over|restart (?:this |the )?(?:song|track)|start over)$/.test(seekSaid);
    if (aheadSecs !== null || backSecs !== null || seekStart) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : { title: 'current' };
      if (!track) {
        return { handled: true, actionName: 'seek_track', speechReply: 'Nothing playing right now, sir.', status: 'failure', verified: false };
      }
      // The hub answers false when nothing is loaded or the jump would pass the end; say so, never claim it moved.
      const couldNot = { handled: true, actionName: 'seek_track', speechReply: "I couldn't move in this track: nothing is loaded, or that is past the end, sir.", status: 'failure' as const, verified: false };
      if (seekStart) {
        if (this.context.seekToStart) {
          if (this.context.seekToStart() === false) return couldNot;
          return { handled: true, actionName: 'seek_track', speechReply: 'Starting this song over, sir.', status: 'success', verified: true };
        }
      } else if (aheadSecs !== null && this.context.seekRelative) {
        const secs = aheadSecs;
        if (this.context.seekRelative(secs) === false) return couldNot;
        return { handled: true, actionName: 'seek_track', speechReply: `Skipping ahead ${secs} seconds, sir.`, status: 'success', verified: true };
      } else if (backSecs !== null && this.context.seekRelative) {
        const secs = backSecs;
        if (this.context.seekRelative(-secs) === false) return couldNot;
        return { handled: true, actionName: 'seek_track', speechReply: `Going back ${secs} seconds, sir.`, status: 'success', verified: true };
      }
      return { handled: true, actionName: 'seek_track', speechReply: 'Seeking is not available right now, sir.', status: 'failure', verified: false };
    }

    // "Can you skip this song?" is a request; "should I skip this song?" and "please don't skip it" are not.
    if (asksFor(lower, /\b(?:next|skip(?: (?:this|the|that))?) (?:song|track)/, /^(?:(?:skip|go|jump|move|switch|play|put on|give me|advance)(?: on| ahead| forward)?(?: to)? )?(?:the )?(?:next|skip(?: (?:this|the|that))?) (?:song|track)\b/)) {
      this.context.nextTrack?.();
      return { handled: true, actionName: 'next_track', speechReply: 'Skipping to next track, sir.' };
    }

    // "Previous song", "go back a track", "skip back a track"; "what was the last song?" is a question, not a request.
    if (asksFor(lower, /\b(?:previous|prev|last|back(?: a| one)?) (?:song|track)/, /^(?:(?:go|jump|move|switch|play|put on|give me|skip)(?: back)?(?: to)? )?(?:the )?(?:previous|prev|last|a|one) (?:song|track)\b/)) {
      this.context.previousTrack?.();
      return { handled: true, actionName: 'previous_track', speechReply: 'Going back to the previous track, sir.' };
    }

    // Voice shuffle / repeat: "shuffle the queue", "repeat this song", "repeat all", "turn repeat off", "is shuffle on".
    // Bare "repeat" never reaches here: it means "say that again" and is handled before the music commands.
    const shuffleRepeatReq = parseShuffleRepeatRequest(lower);
    if (shuffleRepeatReq) {
      if (!this.context.setShuffle || !this.context.setRepeat || !this.context.getPlaybackModes) {
        return { handled: true, actionName: 'music_shuffle_repeat', speechReply: 'Shuffle and repeat need the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      if (shuffleRepeatReq.kind === 'modes') {
        const modes = this.context.getPlaybackModes();
        return { handled: true, actionName: 'music_playback_modes', speechReply: formatPlaybackModes(modes.shuffle, modes.repeat), status: 'success', verified: true };
      }
      if (shuffleRepeatReq.kind === 'shuffle') {
        const on = this.context.setShuffle(shuffleRepeatReq.on);
        return { handled: true, actionName: 'music_shuffle', speechReply: formatShuffleResult(on), status: 'success', verified: true };
      }
      const mode = this.context.setRepeat(shuffleRepeatReq.mode);
      return { handled: true, actionName: 'music_repeat', speechReply: formatRepeatResult(mode), status: 'success', verified: true };
    }

    // "What's playing?", "what song is this", "what are we listening to"
    if (isWhatsPlayingRequest(lower)) {
      const track = this.context.getCurrentTrack ? this.context.getCurrentTrack() : null;
      return { handled: true, actionName: 'whats_playing', speechReply: formatWhatsPlaying(track), status: 'success', verified: true };
    }

    // Listening stats: "what have I been listening to most", "most played artists", "how much music have I listened to", "my listening stats".
    // From the hub's real heard-seconds record — never invented. After "what's playing?", or "what have I been listening to" would be heard as a request for the current track.
    const listeningReq = parseListeningStatsRequest(lower);
    if (listeningReq) {
      if (!this.context.getListeningStats) {
        return { handled: true, actionName: 'listening_stats', speechReply: 'Listening stats need the Music Hub, which is not available right now, sir.', status: 'failure', verified: false };
      }
      const stats = this.context.getListeningStats();
      return { handled: true, actionName: 'listening_stats', speechReply: formatListeningStats(stats, listeningReq), status: 'success', verified: true };
    }

    // Lyrics by voice: "what are the lyrics", "lyrics to Bohemian Rhapsody by Queen".
    // Only the opening lines are read aloud; when LRCLIB has nothing, Kevo says so.
    const lyricsReq = parseLyricsRequest(lower);
    if (lyricsReq) {
      if (!this.context.onlineLookupsEnabled?.()) {
        return { handled: true, actionName: 'lyrics', speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
      }
      const track =
        lyricsReq.kind === 'song'
          ? { title: lyricsReq.title, artist: lyricsReq.artist }
          : this.context.getCurrentTrack
            ? this.context.getCurrentTrack()
            : null;
      if (!track || !track.title?.trim()) {
        return {
          handled: true,
          actionName: 'lyrics',
          speechReply:
            lyricsReq.kind === 'song'
              ? 'Which song should I find the lyrics for, sir?'
              : 'Nothing is playing right now, sir. Play a song first, or tell me the song and artist.',
          status: 'failure',
          verified: false,
          reason: 'NOT_FOUND',
        };
      }
      if (!this.context.getLyricsForTrack) {
        return { handled: true, actionName: 'lyrics', speechReply: 'Lyrics lookup is not available, sir.', status: 'failure', verified: false, reason: 'NOT_FOUND' };
      }
      try {
        const lyrics = await this.context.getLyricsForTrack(track);
        return {
          handled: true,
          actionName: 'lyrics',
          speechReply: formatLyricsReply(track, lyrics),
          status: 'success',
          verified: true,
          data: { track: trackLabel(track) },
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return { handled: true, actionName: 'lyrics', speechReply: `I could not look up the lyrics: ${errMsg}`, status: 'failure', verified: false, error: errMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    // Podcast search by voice: "search podcasts for Roman history", "find a podcast about space".
    // Real shows from the iTunes Search API, behind the online lookups switch.
    const podcastQuery = parsePodcastSearchRequest(lower);
    if (podcastQuery) {
      return this.online('podcast_search', 'search podcasts', () => searchPodcasts(podcastQuery), (results) =>
        formatPodcastSearchReply(podcastQuery, results),
      );
    }

    // Spotify web search: "search Spotify for Daft Punk", "find Adele on Spotify".
    // URL-only (Spotify Connect is banned): opens a real Spotify search page, never playback.
    const spotifyQuery = parseSpotifySearchRequest(lower);
    if (spotifyQuery && (this.context.openUrl || this.context.dryRun)) {
      const url = spotifySearchUrl(spotifyQuery);
      if (this.context.dryRun) {
        return { handled: true, actionName: 'spotify_search', speechReply: formatSpotifySearchReply(spotifyQuery), status: 'success', verified: true, data: { url } };
      }
      try {
        await this.context.openUrl!(url);
        return { handled: true, actionName: 'spotify_search', speechReply: formatSpotifySearchReply(spotifyQuery), status: 'success', verified: true, data: { url } };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'open_site_failed', speechReply: `I could not open the browser: ${errorMsg}`, status: 'failure', verified: false, error: errorMsg, reason: 'EXECUTION_FAILED' };
      }
    }

    // Spoken CPU usage: "how busy is the processor".
    if (/^(?:how busy is the processor|what is the cpu usage|cpu usage)$/i.test(text.trim())) {
      const status = await getSystemStatus();
      const match = status.match(/Processor ([0-9]+) percent busy/);
      const reply = match ? `Processor is ${match[1]} percent busy.` : "Processor use is not available.";
      return { handled: true, actionName: "cpu_usage", speechReply: reply, status: "success", verified: true };
    }

    // Spoken free memory: "how much memory is free".
    if (/^(?:how much memory is free|how much free memory|free memory)$/i.test(text.trim())) {
      const status = await getSystemStatus();
      const match = status.match(/([0-9.]+ gigabytes) of memory free/);
      const reply = match ? `About ${match[1]} of memory free.` : "Memory use is not available.";
      return { handled: true, actionName: "free_memory", speechReply: reply, status: "success", verified: true };
    }

    // Spoken whether the device is connected to the internet: "am I online".
    if (/^(?:am i online|is the internet connected|are we online|is there internet)$/i.test(text.trim())) {
      const online = typeof navigator !== "undefined" && navigator.onLine;
      const reply = online ? "Yes, you are online." : "No, you are offline.";
      return { handled: true, actionName: "internet_status", speechReply: reply, status: "success", verified: true };
    }


    // Spoken system uptime: "how long has the computer been on".
    if (/^(?:how long has the computer been on|system uptime|how long has the system been up)$/i.test(text.trim())) {
      const uptime = process.uptime ? Math.floor(process.uptime()) : null;
      if (uptime === null) return { handled: true, actionName: 'system_uptime', speechReply: 'System uptime is not available.', status: 'success', verified: true };
      const hours = Math.floor(uptime / 3600);
      const mins = Math.floor((uptime % 3600) / 60);
      const reply = hours > 0 ? `The system has been up for ${hours} hour${hours === 1 ? '' : 's'} and ${mins} minute${mins === 1 ? '' : 's'}.` : `The system has been up for ${mins} minute${mins === 1 ? '' : 's'}.`;
      return { handled: true, actionName: 'system_uptime', speechReply: reply, status: 'success', verified: true };
    }

    // Spoken session uptime: "how long has the session been running".
    if (/^(?:how long has the session been running|app uptime|session uptime|how long have i been using the app)$/i.test(text.trim())) {
      const status = await getSystemStatus();
      const match = status.match(/AnF has been open for ([^.]+)\./);
      const reply = match ? `AnF has been open for ${match[1]}.` : "Session uptime is not available.";
      return { handled: true, actionName: "session_uptime", speechReply: reply, status: "success", verified: true };
    }

    // Spoken free storage for AnF: "how much storage is free for the app".
    if (/^(?:how much storage is free for the app|anf storage free|storage free for anf|how much space is free for the app)$/i.test(text.trim())) {
      const status = await getSystemStatus();
      const match = status.match(/About ([0-9.]+ gigabytes) of storage free for AnF\./);
      const reply = match ? `About ${match[1]} of storage free for AnF.` : "Storage free for AnF is not available.";
      return { handled: true, actionName: "anf_storage_free", speechReply: reply, status: "success", verified: true };
    }

    // Spoken system status summary: "system status summary".
    if (/^(?:system status summary|give me a system summary|system summary)$/i.test(text.trim())) {
      const status = await getSystemStatus();
      const reply = status && status.trim() ? status : "System status is not available.";
      return { handled: true, actionName: "system_summary", speechReply: reply, status: "success", verified: true };
    }

    // Spoken current Wi-Fi network name: "what Wi-Fi am I on".
    if (/^(?:what wi-fi am i on|current network|what network am i on|wi-fi name|wifi name)$/i.test(text.trim())) {
      // No reliable SSID API in the browser/Tauri webview without native plugin; report honestly.
      const reply = "Wi-Fi name is not available.";
      return { handled: true, actionName: "wifi_name", speechReply: reply, status: "success", verified: true };
    }

    // Spoken current focus mode or Do Not Disturb status: "is do not disturb on".
    if (/^(?:is do not disturb on|is dnd on|focus status|is focus mode on|is quiet mode on)$/i.test(text.trim())) {
      // No DND/focus API exposed; report honestly.
      const reply = "Do Not Disturb status is not available.";
      return { handled: true, actionName: "focus_status", speechReply: reply, status: "success", verified: true };
    }

    // Spoken current second: "what second is it".
    if (/^(?:what second is it|what is the current second|current second)$/i.test(text.trim())) {
      const sec = new Date().getSeconds();
      const reply = `It is second ${sec}.`;
      return { handled: true, actionName: "current_second", speechReply: reply, status: "success", verified: true };
    }



    // Battery / system status by voice: "how much battery?", "system status".
    // Local browser APIs only; anything the platform does not expose is reported as unavailable, never invented.
    if (isBatteryRequest(lower) || isSystemStatusRequest(lower)) {
      const full = isSystemStatusRequest(lower);
      const reply = full ? await getSystemStatus() : await getBatteryStatus();
      return { handled: true, actionName: full ? 'system_status' : 'battery_status', speechReply: reply, status: 'success', verified: true };
    }

    // Clipboard read/write by voice: "copy X to the clipboard", "what's on the clipboard".
    // Real navigator.clipboard via kevo-clipboard; no clipboard API or refused permission is said honestly.
    const clipboardReq = parseClipboardRequest(lower);
    if (clipboardReq) {
      if (clipboardReq.kind === 'write') {
        const res = await writeClipboard(clipboardReq.text);
        if (res.ok) return { handled: true, actionName: 'clipboard_copy', speechReply: 'Copied to the clipboard, sir.', status: 'success', verified: true };
        return { handled: true, actionName: 'clipboard_copy', speechReply: `${formatClipboardFailure(res.reason)}, sir.`, status: 'failure', verified: false };
      }
      const res = await readClipboard();
      if (res.ok) return { handled: true, actionName: 'clipboard_read', speechReply: formatClipboardReply(res.text), status: 'success', verified: true };
      return { handled: true, actionName: 'clipboard_read', speechReply: `${formatClipboardFailure(res.reason)}, sir.`, status: 'failure', verified: false };
    }

    // 3. Places inside AnF. Exact names only, so "open Visual Studio Code" or "open ChatGPT" reach the apps below.
    // "show me the music view" / "switch to the chat view" name the same places.
    const place = /^(?:open|go to|show(?: me)?|switch to)\s+(?:the\s+|my\s+)?(.+?)(?:\s+view)?[.!?]*$/.exec(lower);
    const route = place && WORKSPACE_PLACES[place[1]];
    if (route) {
      this.context.switchView(route.view);
      if (route.view === 'home' && route.say.includes('notes')) this.context.openQuickCapture?.();
      return { handled: true, actionName: route.action, speechReply: route.say };
    }

    // 3b. Apps on this computer: "open Brave browser", "launch Spotify".
    // "open Brave for me" opens Brave; "open the parish website" names no
    // app and no domain, so it falls through instead of launching an app
    // called "parish website".
    const app = /^(?:open|launch|start)\s+(?:the\s+|my\s+|an?\s+)?(.+?)(?:\s+(?:app|application|program))?[.!?]*$/i.exec(text);
    const appName = app?.[1].replace(/[\s,]+(?:please|for me)$/i, '').trim();
    // A Pomodoro/focus length is never an app name, even in a phrasing the
    // Pomodoro parser does not take ("start a pomodoro for 25"): it falls
    // through instead of launching an app called "pomodoro for 25".
    const pomodoroShaped = !!appName && /^(?:\d+[ -]minute\s+)?(?:pomodoro|focus(?:\s+timer)?)\b.*\b(?:minutes?|mins?|\d+)\b/i.test(appName);
    if (app && appName && !pomodoroShaped && !/\b(?:website|site|web\s?page)$/i.test(appName) && !/\.(?:txt|pdf|docx?|xlsx?|png|jpe?g|gif|mp3|mp4|exe|zip|md)$/i.test(appName) && (this.context.openApp || this.context.dryRun)) {
      this.lastSubject = appName;
      this.lastSubjectTime = this.now();
      if (this.context.dryRun) {
        return { handled: true, actionName: 'open_app', speechReply: `Opening ${appName}.`, status: 'success', verified: true };
      }
      try {
        const opened = await this.context.openApp!(appName);
        if (!opened) {
          return { handled: true, actionName: 'open_app_failed', speechReply: `I could not find or launch ${appName}, sir.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        }
        return { handled: true, actionName: 'open_app', speechReply: `Opening ${opened}.`, status: 'success', verified: true, verificationDetails: `Opened ${opened}` };
      } catch (err) {
        const errorMsg = String(err).replace(/^Error:\s*/, '');
        return { handled: true, actionName: 'open_app_failed', speechReply: errorMsg, status: 'failure', verified: false, error: errorMsg, reason: 'NOT_FOUND' };
      }
    }

    // 4. Note taking & Quick Capture Commands
    if (
      lower.startsWith('capture claim') ||
      lower.startsWith('highlight that') ||
      lower.startsWith('socratic note') ||
      lower.startsWith('capture quote')
    ) {
      const claimText = text
        .replace(/^(capture claim(:|\s+that)?|highlight that(:|\s+and challenge it)?|socratic note(:|\s+that)?|capture quote(:|\s+that)?)\s*/i, '')
        .trim();
      if (claimText && (this.context.saveQuickNote || this.context.dryRun)) {
        try {
          const firstSentence = claimText.split(/(?<=[.?!])\s+/)[0] || claimText;
          const words = claimText.match(/\b[A-Za-z]{4,}\b/g) || [];
          const freq: Record<string, number> = {};
          for (const w of words) { const l = w.toLowerCase(); freq[l] = (freq[l] || 0) + 1; }
          const topWords = Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0, 3).map(e=>e[0]);
          const topic = topWords.length ? topWords.join(', ') : 'this concept';
          const inquiry = `What core principle connects "${firstSentence.slice(0, 100)}..." to ${topic}, and what would challenge it?`;
          const boundary = `Under what boundary conditions would this assertion fail?`;
          const check = `Self-explanation: In one sentence, state the direct consequence of ${topic}.`;

          const socraticNote = `## Socratic Capture: ${topic}\n\n**Source Claim**:\n> ${claimText}\n\n**Critical Inquiry**:\n- ${inquiry}\n- **Boundary Test**: ${boundary}\n- **Recall Check**: ${check}\n\n*Captured via Kevo Voice Second Brain*`;

          if (!this.context.dryRun) {
            await this.context.saveQuickNote!(socraticNote);
          }
          return {
            handled: true,
            actionName: 'capture_socratic_claim',
            speechReply: `Socratic claim captured on ${topic}.`,
            status: 'success',
            verified: true,
            verificationDetails: `Saved Socratic note for topic: ${topic}`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'capture_socratic_claim',
            speechReply: `Could not capture claim: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
    }

    if (
      /^(?:take|make|write) a note\b/.test(lower) ||
      lower.startsWith('note that') ||
      lower.startsWith('note down') ||
      lower.startsWith('write this down')
    ) {
      const noteContent = text
        .replace(/^(?:(?:take|make|write) a note|note that|note down|write this down)(?::|\s+that|\s+saying)?\s*/i, '')
        .trim();
      if (noteContent && (this.context.saveQuickNote || this.context.dryRun)) {
        try {
          if (!this.context.dryRun) {
            await this.context.saveQuickNote!(noteContent);
          }
          return {
            handled: true,
            actionName: 'take_note',
            speechReply: `Note captured: ${noteContent.slice(0, 40)}...`,
            status: 'success',
            verified: true,
            verificationDetails: `Saved note (${noteContent.length} chars)`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'take_note',
            speechReply: `Could not save note: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
    }

    // 6. Support Triage Commands
    if (lower.includes('triage') || lower.includes('support ticket') || lower.includes('customer inbox')) {
      if (this.context.triageSupport) {
        const resolved = this.context.triageSupport();
        return {
          handled: true,
          actionName: 'support_triage',
          speechReply: `Support triage complete. Auto-resolved ${resolved} conversations, sir.`,
        };
      }
    }

    // 7. General AI Conversational Intelligence + memory
    // A lone unknown word is a cough, a fragment or the room, not a question for the AI. "Joke" is the exception: when the
    // joke service did not answer above, the AI tells one.
    if (!/\s/.test(lower.trim()) && !isJokeRequest(lower)) return { handled: true, actionName: 'ignored', speechReply: '' };
    if (this.context.askAI) {
      try {
        // A short history keeps the local model quick and stops old exchanges steering new answers.
        const asked = this.generation;
        const squash = (t: string) => t.replace(/\s+/g, '');
        const previous = squash(getJarvisHistory().filter((t) => t.role === 'assistant').pop()?.text ?? '');
        // Sentences are held back while they only repeat the previous answer, so a stuck answer is never spoken twice.
        const holding = () => {
          let held: string[] | null = previous ? [] : null;
          return onPart && ((part: string) => {
            if (!held) return onPart(part);
            held.push(part);
            if (previous.startsWith(squash(held.join('')))) return;
            const release = held;
            held = null;
            release.forEach(onPart);
          });
        };
        // Kevo already said no to the command (or quotation/question) it heard here: the model must not act on it either.
        const answerOnly =
          (REFUSED_COMMAND.test(lower) && !NOT_A_REFUSAL.test(lower)) ||
          isQuotedCommand(lower) ||
          NON_REQUEST_SKIP_QUESTION.test(lower);
        const approvalDoors = {
          requestApproval: (approval: PendingApproval) => this.setPendingApproval(approval),
          pendingApproval: () => this.getPendingApproval(),
        };
        let aiResult = await this.context.askAI(text, { history: getJarvisHistory(8), onPart: holding(), answerOnly, ...approvalDoors });
        let aiAnswer = typeof aiResult === 'string' ? aiResult : (aiResult?.text ?? '');
        let aiAction = (typeof aiResult === 'object' && aiResult?.actionName) ? aiResult.actionName : 'ai_conversation';
        if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
        // The same answer as last time means the model is stuck on the history, not answering: ask once more afresh.
        if (previous && squash(aiAnswer) === previous) {
          clearJarvisHistory();
          aiResult = await this.context.askAI(text, { history: [], onPart: holding(), answerOnly, ...approvalDoors });
          aiAnswer = typeof aiResult === 'string' ? aiResult : (aiResult?.text ?? '');
          aiAction = (typeof aiResult === 'object' && aiResult?.actionName) ? aiResult.actionName : 'ai_conversation';
          if (asked !== this.generation) return { handled: true, actionName: 'abandoned', speechReply: '' };
          if (squash(aiAnswer) === previous) {
            return { handled: true, actionName: 'ai_stuck', speechReply: 'I am not sure how to answer that. Try asking it another way.' };
          }
        }
        // An explicit correction ("that's wrong") keeps the previous pair as a
        // local draft eval record before history rolls off. Draft only: no
        // expected output is invented, it never blocks or delays the reply,
        // and anything that is not an explicit correction records nothing.
        try {
          const history = getJarvisHistory();
          const bad = [...history].reverse().find((t) => t.role === 'assistant');
          const askedBefore = bad ? [...history.slice(0, history.indexOf(bad))].reverse().find((t) => t.role === 'user') : undefined;
          if (bad && askedBefore) recordCorrection(text, askedBefore.text, bad.text);
        } catch {
          // Evidence only: a broken local store must never cost the reply.
        }
        // Saved only once answered, so a question that was stopped never steers later answers.
        // A price turn is saved as placeholders only: history is the next
        // turn's prompt and the recap's source, and a price belongs in neither.
        const recorded = kevoTurnForHistory(aiAction, text, aiAnswer);
        appendJarvisTurn('user', recorded.user);
        appendJarvisTurn('assistant', recorded.assistant);
        const objResult = typeof aiResult === 'object' && aiResult ? aiResult : null;
        return {
          handled: objResult?.status ? objResult.status !== 'failure' : true,
          actionName: aiAction,
          speechReply: aiAnswer,
          status: objResult?.status,
          verified: objResult?.verified,
          reason: objResult?.reason,
          error: objResult?.error,
        };
      } catch (err) {
        return {
          handled: false,
          actionName: 'error',
          speechReply: /cancelled/i.test(String(err)) ? '' : `That did not work: ${String(err).replace(/^Error:\s*/, '')}`,
        };
      }
    }

    return {
      handled: false,
      actionName: 'unknown',
      speechReply: `Understood, sir: "${text}". Standing by for further commands.`,
    };
  }
}

/**
 * Command text as speech-to-text and keyboards write it: curly apostrophes (’) become straight ones, and a
 * trailing comma or stray punctuation (",", ";", ":", "…") is dropped. A note keeps its own text, because what
 * follows "take a note" or "remember" is saved as said.
 */
export function normalizeCommandText(text: string): string {
  const straight = text.replace(/[\u2018\u2019\u02BC]/g, "'");
  if (/^(?:(?:(?:hey|hi|hello|ok|okay|yo)\s+)?kevo[\s,:]+)?(?:(?:can|could|would|will)\s+you\s+)?(?:(?:please\s+)?(?:take|make|write)\s+a\s+note\b|note\s+(?:that|down)\b|write\s+this\s+down\b|(?:please\s+)?(?:remember|keep\s+in\s+mind)\b)/i.test(straight.trim())) return straight;
  return straight.replace(/[\s,;:\u2026]+$/, '');
}

// Skip and snooze amounts in digits or words ("30", "thirty", "twenty-five"), from the dice number words.
const SEEK_UNIT = String.raw`seconds?|secs?|s|minutes?|mins?`;
const SEEK_AHEAD = new RegExp(String.raw`^(?:skip(?: ahead| forward)?|go forward|jump ahead|forward)\s+(${SPOKEN_COUNT})\s*(${SEEK_UNIT})?$`);
const SEEK_BACK = new RegExp(String.raw`^(?:go back|skip back|back|rewind)\s+(${SPOKEN_COUNT})\s*(${SEEK_UNIT})?$`);
const SNOOZE = new RegExp(String.raw`^snooze(?: (?:it|that|this|the reminder|my reminder))?(?: for)?(?: (${SPOKEN_COUNT}) minutes?)?$`);

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, fifty: 50, sixty: 60, ninety: 90, half: 0.5 };

// Longest names first, so "forty five" is not read as "five".
const DURATION = new RegExp(`\\b(\\d+(?:\\.\\d+)?|${Object.keys(NUMBER_WORDS).sort((x, y) => y.length - x.length).join('|')})\\s*(second|sec|minute|min|hour|hr)s?\\b`);

export type VolumeRequest = { kind: 'up' | 'down' | 'mute' | 'unmute' } | { kind: 'set'; level: number } | { kind: 'relative'; percent: number } | { kind: 'half' };

const VOLUME_THING = '(?:the )?(?:music|sound|volume|audio|song)';
const A_BIT = '(?: (?:a (?:little )?bit|a little|some|more|a notch))?';
const VOLUME_UP = new RegExp(`^(?:turn (?:it|${VOLUME_THING}) up|turn up ${VOLUME_THING}|(?:volume|music|sound) up|(?:make it |play it )?louder|(?:increase|raise) ${VOLUME_THING}|pump it up)${A_BIT}$`);
const VOLUME_DOWN = new RegExp(`^(?:turn (?:it|${VOLUME_THING}) down|turn down ${VOLUME_THING}|(?:volume|music|sound) down|(?:make it |play it )?(?:quieter|softer)|(?:decrease|lower|reduce) ${VOLUME_THING})${A_BIT}$`);
const VOLUME_MUTE = new RegExp(`^(?:mute|silence)(?: it| ${VOLUME_THING})?$`);
const VOLUME_UNMUTE = new RegExp(`^unmute(?: it| ${VOLUME_THING})?$`);
const VOLUME_SET = new RegExp(`^(?:(?:set|put|turn|make|change) )?${VOLUME_THING.replace('volume|', '')}? ?volume (?:(?:up|down) )?(?:to |at )?(\\d{1,3})(?: ?(?:percent|%))?$`);
// Also accept the bare "volume 40" or "volume 40 percent" as a set.
const VOLUME_BARE = new RegExp(`^volume (\\d{1,3})(?: ?(?:percent|%))?$`);

/** "Can you please turn it up, please" is "turn it up": the polite words around a short request. */
function withoutPoliteWords(said: string): string {
  return said
    .replace(/^(?:(?:hey |ok(?:ay)? )?kevo[\s,]+)?(?:(?:can|could|would|will) you(?: please)?|please|i want you to|go ahead and)[\s,]+/, '')
    .replace(/[\s,]+(?:please|for me|thanks|thank you)$/, '')
    .trim();
}

/** A whole request about the music volume, or null. "I have a long commute" and "how loud is a jet" are not. */
export function parseVolumeRequest(lower: string): VolumeRequest | null {
  const said = withoutPoliteWords(lower.replace(/[.!?]+$/, '').trim());
  if (VOLUME_UP.test(said)) return { kind: 'up' };
  if (VOLUME_DOWN.test(said)) return { kind: 'down' };
  if (VOLUME_MUTE.test(said)) return { kind: 'mute' };
  if (VOLUME_UNMUTE.test(said)) return { kind: 'unmute' };
  const set = VOLUME_SET.exec(said) || VOLUME_BARE.exec(said);
  if (set) return { kind: 'set', level: Math.min(100, Number(set[1])) };
  // "louder by 20%", "turn the volume down by 20 percent", "decrease the volume by 10": down is a negative percent.
  const rel = said.match(/^(?:(?:make it |turn it |turn (?:the )?volume )?(louder|up|quieter|softer|down) by |(increase|raise|decrease|lower) (?:the )?volume by |volume (up|down) by )(\d{1,3})(?: ?(?:percent|%))?$/);
  if (rel) {
    const down = /^(?:quieter|softer|down|decrease|lower)$/.test(rel[1] ?? rel[2] ?? rel[3]);
    return { kind: 'relative', percent: (down ? -1 : 1) * Math.min(100, parseInt(rel[4], 10)) || 0 }; // by 0 = no change
  }
  if (/^(?:(?:set |make )?(?:the )?)?(?:volume|sound|music)(?: to)? half$/.test(said) || said === 'half volume') return { kind: 'half' };
  return null;
}

/**
 * A message followed by its time ("pray at 7 am", "call mum at 7:30 pm", "pray tomorrow at 7 am",
 * "pray at 7 am tomorrow", "the meeting tomorrow"): the message, the clock word (if any) and
 * whether "tomorrow" was said. Null when there is no message, no such trailing time, or the
 * clock is not a time ("pray at 25").
 */
const REMINDER_CLOCK = String.raw`\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:oh\s+)?(?:five|ten|fifteen|twenty|thirty|forty|fifty)(?:\s+five)?|\s+o'clock)?(?:\s*(?:am|pm))?`;
const MESSAGE_THEN_TIME = new RegExp(
  String.raw`^(.+?)\s+(?:(tomorrow)\s+at\s+(${REMINDER_CLOCK})|at\s+(${REMINDER_CLOCK})(\s+tomorrow)?|(tomorrow))$`,
  'i',
);
export function parseMessageThenTime(remText: string): { message: string; clock: string | null; tomorrow: boolean } | null {
  const m = MESSAGE_THEN_TIME.exec(remText.trim());
  if (!m) return null;
  const message = m[1].trim();
  // "at 7 am tomorrow" captured without a message leaves only the leading "at": not a message.
  // No message, only a time ("remind me at 7 am tomorrow", "set a reminder for 7 am tomorrow"): ask.
  if (!message || /^(?:at|tomorrow)$/i.test(message) || new RegExp(String.raw`^(?:at\s+)?(?:${REMINDER_CLOCK})$`, 'i').test(message)) return null;
  const clock = m[3] ?? m[4] ?? null;
  if (clock && !parseTimeOfDay(clock)) return null;
  return { message, clock, tomorrow: Boolean(m[2] || m[5] || m[6]) };
}

/** Day or clock words in a reminder that only the time-first fast path can place. */
const UNPLACED_REMINDER_TIME = /\b(?:tomorrow|tonight|today|later|this (?:morning|afternoon|evening)|next (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:at|by) (?:\d{1,2}(?::\d{2})?|noon|midnight)|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i;

const WEATHER_WHEN = '(?: (?:today|now|right now|outside|tomorrow|this (?:morning|afternoon|evening)|tonight))?';
const WEATHER_PLACE = '(?: (?:in|for|at|near) [a-z][a-z .,\'-]*?)?';
/** The weather itself asked about, as the whole request. A question that only mentions weather goes to the AI. */
const WEATHER_REQUEST = new RegExp(`^(?:(?:what'?s|what is|how'?s|how is|check|tell me|give me|get(?: me)?)(?: the)? )?weather(?: (?:like|forecast|looking|report))?${WEATHER_WHEN}${WEATHER_PLACE}${WEATHER_WHEN}( (?:going to be )?like)?$`);
const MONTHS = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|next week|this week|weekend)\b/;

/** "what's the weather", "how's the weather in Nairobi", "weather for Haubstadt today". Not "open Weather" (the app), a song, or "what is the difference between weather and climate". */
export function isWeatherRequest(lower: string): boolean {
  const said = withoutPoliteWords(lower.replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim());
  return WEATHER_REQUEST.test(said) && !MONTHS.test(said);
}

/** "turn on weather" is true, "turn off weather" false, anything else null. */
export function parseWeatherSwitch(lower: string): boolean | null {
  const said = withoutPoliteWords(lower.replace(/[.!?]+$/, '').trim());
  const m = /^(?:(?:turn|switch) (on|off) (?:the )?weather|(?:turn|switch) (?:the )?weather (on|off)|(enable|allow|disable) (?:the )?weather)$/.exec(said);
  if (!m) return null;
  const word = m[1] ?? m[2] ?? m[3];
  return word === 'on' || word === 'enable' || word === 'allow';
}

/** The place in a weather request, as said ("in New York today" gives "New York"), or undefined. */
export function weatherPlace(text: string): string | undefined {
  const said = text.replace(/[.!?]+$/, '').trim();
  const m = /\bweather\b(?:\s+(?:like|forecast|looking|report))?(?:\s+(?:today|now|right now|outside|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said);
  if (!m) return undefined;
  const place = m[1].replace(/\s+(?:today|now|right now|please|tomorrow|outside|tonight|this (?:morning|afternoon|evening)|(?:going to be )?like)$/i, '').trim();
  return place || undefined;
}

/** The answer to "Which city?": a short place name ("Nairobi", "in New York"), else undefined so the request is handled as usual. */
export function placeReply(text: string): string | undefined {
  const said = text.replace(/[.!?]+$/, '').trim().replace(/^(?:in|for|at)\s+/i, '');
  if (!/^[a-z][a-z .,'-]*$/i.test(said) || said.split(/\s+/).length > 4) return undefined;
  if (/^(?:no|nope|never ?mind|cancel|stop|nothing|forget it|yes|yeah|ok|okay|thanks|thank you|who|what|where|when|why|how|which|tell|can|could|would|will|is|are|do|does|open|play|search|set|show|take|pause|skip|turn|mute)\b/i.test(said)) return undefined;
  return said;
}


/** The place in an air quality request, as said ("air quality in New York" gives "New York"), or undefined. */
export function airQualityPlace(text: string): string | undefined {
  const said = text.replace(/[.!?]+$/, '').trim();
  const m = /\bair(?: quality(?: index)?)?\b(?:\s+(?:like|today|now|right now|outside|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said);
  if (!m) return undefined;
  const place = m[1].replace(/\s+(?:today|now|right now|please|tomorrow|outside|tonight|this (?:morning|afternoon|evening)|(?:going to be )?like)$/i, '').trim();
  return place || undefined;
}

const AQI_WHEN = '(?: (?:today|now|right now|outside|tonight))?';
const AQI_PLACE = '(?: (?:in|for|at|near) [a-z][a-z .,\'-]*?)?';
/** The air quality itself asked about, as the whole request. "what's the air quality", "how's the air in Nairobi", "air quality index in Haubstadt". */
const AQI_REQUEST = new RegExp(`^(?:(?:what'?s|what is|how'?s|how is|check|tell me|give me|get(?: me)?)(?: the)? )?(?:air quality(?: index)?|air)(?: like)?${AQI_WHEN}${AQI_PLACE}${AQI_WHEN}( (?:going to be )?like)?$`);

/** "what's the air quality", "how's the air in Nairobi", "air quality in Haubstadt". Not "what is the air speed" or a song. */
export function isAirQualityRequest(lower: string): boolean {
  const said = withoutPoliteWords(lower.replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim());
  return AQI_REQUEST.test(said);
}

/** "when is the next holiday", "what's the next public holiday". Not "when is the next meeting" or a holiday song. */
export function isHolidayRequest(lower: string): boolean {
  const said = withoutPoliteWords(lower.replace(/[.!?]+$/, '').trim());
  return /^(?:(?:when is|when'?s|what'?s|what is|tell me|check)(?: the)? )?next (?:public )?holidays?$/.test(said);
}

/**
 * Today's weather for a place, as one spoken line, from Open-Meteo (https://open-meteo.com: free, no key).
 * Fahrenheit and mph when `fahrenheit` is set (US English), else Celsius and km/h.
 */
export async function fetchWeather(place: string, options: { fahrenheit?: boolean; day?: 0 | 1; fetchFn?: LookupFetch } = {}): Promise<string> {
  const get = (url: string) => onlineGet(url, 'the weather service', options.fetchFn);
  const found = await geocodePlace(place, options.fetchFn);
  const units = options.fahrenheit ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '';
  const res = await get(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2${units}`);
  if (!res.ok) throw new Error(`the weather service answered ${res.status}.`);
  const data = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
    daily?: { weather_code?: number[]; temperature_2m_max?: number[]; temperature_2m_min?: number[] };
  };
  if (options.day === 1) {
    const hiT = data.daily?.temperature_2m_max?.[1];
    const loT = data.daily?.temperature_2m_min?.[1];
    if (typeof hiT !== 'number' || typeof loT !== 'number') throw new Error('the weather service sent no forecast for tomorrow.');
    return `Tomorrow in ${found.name}: ${weatherCodeToText(data.daily?.weather_code?.[1] ?? -1)}, high ${Math.round(hiT)}, low ${Math.round(loT)}.`;
  }
  const temp = data.current?.temperature_2m;
  if (typeof temp !== 'number') throw new Error('the weather service sent no temperature.');
  const hi = data.daily?.temperature_2m_max?.[0];
  const lo = data.daily?.temperature_2m_min?.[0];
  const wind = data.current?.wind_speed_10m;
  const parts = [`In ${found.name} it is ${Math.round(temp)} degrees and ${weatherCodeToText(data.current?.weather_code ?? -1)}.`];
  if (typeof hi === 'number' && typeof lo === 'number') parts.push(`Today's high is ${Math.round(hi)}, low ${Math.round(lo)}.`);
  if (typeof wind === 'number') parts.push(`Wind ${Math.round(wind)} ${options.fahrenheit ? 'miles' : 'kilometres'} per hour.`);
  return parts.join(' ');
}

/**
 * Today's air quality for a place, as one spoken line, from Open-Meteo's air quality API (https://open-meteo.com: free,
 * no key). Same geocoding path as fetchWeather; the US AQI, falling back to the European AQI when it is missing.
 */
export async function fetchAirQuality(place: string, options: { fetchFn?: LookupFetch } = {}): Promise<string> {
  const get = (url: string) => onlineGet(url, 'the air quality service', options.fetchFn);
  const found = await geocodePlace(place, options.fetchFn);
  const res = await get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${found.latitude}&longitude=${found.longitude}&current=us_aqi,european_aqi&timezone=auto`);
  if (!res.ok) throw new Error(`the air quality service answered ${res.status}.`);
  const data = (await res.json()) as { current?: { us_aqi?: number; european_aqi?: number } };
  const aqi = data.current?.us_aqi ?? data.current?.european_aqi;
  if (typeof aqi !== 'number') throw new Error('the air quality service sent no reading.');
  const result: AQIResult = { aqi, category: aqiCategory(aqi), location: found.name };
  return formatAQISpeech(result);
}

/** "2026-12-10" as its weekday name, from the calendar date alone so the machine's time zone cannot shift it. */
function weekdayName(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

/**
 * Seven days of forecast for a place, as spoken lines, from Open-Meteo (https://open-meteo.com: free, no key).
 * Daily high/low plus the day's highest precipitation probability; a day whose probability the service did not
 * send says no rain chance instead of inventing one. Same geocoding path as fetchWeather.
 */
export async function fetchWeekForecast(place: string, options: { fahrenheit?: boolean; fetchFn?: LookupFetch; timeoutMs?: number } = {}): Promise<string> {
  const get = (url: string) => onlineGet(url, 'the weather service', options.fetchFn, undefined, options.timeoutMs);
  const found = await geocodePlace(place, options.fetchFn, options.timeoutMs);
  const units = options.fahrenheit ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '';
  const res = await get(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7${units}`);
  if (!res.ok) throw new Error(`the weather service answered ${res.status}.`);
  const data = (await res.json()) as {
    daily?: { time?: string[]; weather_code?: number[]; temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: (number | null)[] };
  };
  const days = data.daily?.time ?? [];
  const hi = data.daily?.temperature_2m_max ?? [];
  const lo = data.daily?.temperature_2m_min ?? [];
  if (!days.length || typeof hi[0] !== 'number' || typeof lo[0] !== 'number') throw new Error('the weather service sent no forecast.');
  const lines = days.map((date, i) => {
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : weekdayName(date);
    const rain = data.daily?.precipitation_probability_max?.[i];
    const rainPart = typeof rain === 'number' ? `, ${rain}% chance of rain` : '';
    return `${label}: ${weatherCodeToText(data.daily?.weather_code?.[i] ?? -1)}, high ${Math.round(hi[i] as number)}, low ${Math.round(lo[i] as number)}${rainPart}.`;
  });
  return `The week ahead in ${found.name}: ${lines.join(' ')}`;
}

/**
 * The chance of rain for a place today or tomorrow, as one spoken line, from Open-Meteo's daily precipitation
 * probability (free, no key). No probability in the answer: no claim.
 */
export async function fetchRainChance(place: string, options: { day?: 0 | 1; fetchFn?: LookupFetch; timeoutMs?: number } = {}): Promise<string> {
  const get = (url: string) => onlineGet(url, 'the weather service', options.fetchFn, undefined, options.timeoutMs);
  const found = await geocodePlace(place, options.fetchFn, options.timeoutMs);
  const res = await get(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&daily=precipitation_probability_max&timezone=auto&forecast_days=2`);
  if (!res.ok) throw new Error(`the weather service answered ${res.status}.`);
  const data = (await res.json()) as { daily?: { precipitation_probability_max?: (number | null)[] } };
  const day = options.day ?? 0;
  const chance = data.daily?.precipitation_probability_max?.[day];
  if (typeof chance !== 'number') throw new Error('the weather service sent no rain forecast.');
  return `${day === 1 ? 'Tomorrow' : 'Today'} in ${found.name}: ${chance}% chance of rain.`;
}

/** "what's the weather this week", "weather forecast for the week in Nairobi", "7-day forecast", "weekly forecast". Not today's weather. */
export function isWeekForecastRequest(lower: string): boolean {
  const said = withoutPoliteWords(lower.replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim());
  return /^(?:(?:what'?s|what is|how'?s|how is|check|tell me|give me|get(?: me)?)(?: the)? )?weather(?: (?:like|forecast|looking|report))? (?:this|next|coming) week(?: (?:in|for|at|near) [a-z][a-z .,'-]*)?$/.test(said)
    || /^(?:(?:what'?s|what is|give me|show me|tell me)(?: the)? )?(?:7|seven)[ -]day (?:weather )?forecast(?: (?:in|for|at|near) [a-z][a-z .,'-]*)?$/.test(said)
    || /^(?:(?:what'?s|what is|give me|show me|tell me)(?: the)? )?week(?:ly)? (?:weather )?forecast(?: (?:in|for|at|near) [a-z][a-z .,'-]*)?$/.test(said)
    || /^(?:(?:what'?s|what is|how'?s|how is|check|tell me|give me)(?: the)? )?weather forecast for (?:this|next|the|coming) week(?: (?:in|for|at|near) [a-z][a-z .,'-]*)?$/.test(said);
}

/** The place in a week-forecast request, as said ("weather this week in Nairobi" gives "Nairobi"), or undefined. */
export function weekForecastPlace(text: string): string | undefined {
  const said = text
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/\bweek(?:ly)?\s+forecast\b/i, 'forecast')
    .replace(/\b7[ -]day\b/i, '')
    .replace(/\b(?:for the |for |this |next |coming )?week\b/i, '');
  const m = /\b(?:weather|forecast)\b(?:\s+(?:like|forecast|looking|report))?(?:\s+(?:today|now|right now|outside|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said);
  if (!m) return undefined;
  const place = m[1].replace(/\s+(?:today|now|right now|please|tomorrow|outside|tonight|this (?:morning|afternoon|evening)|(?:going to be )?like)$/i, '').trim();
  return place || undefined;
}

/**
 * "will it rain tomorrow", "is it going to rain today", "chance of rain tomorrow in Nairobi": the day, or null.
 * "will it rain on Tuesday" and "will it rain on my wedding day" are not this: no day is named that Kevo can answer.
 */
export function parseRainRequest(lower: string): { day: 0 | 1 } | null {
  const said = withoutPoliteWords(lower.replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim());
  if (!/^(?:will it rain|is it going to rain|is it gonna rain|(?:what(?:'s| is)|whats) the chance of rain|chance of rain|will there be rain)/.test(said)) return null;
  if (/\brain (?:on|during|at my|for my)\b/.test(said)) return null;
  return { day: /\btomorrow\b/.test(said) ? 1 : 0 };
}

/** The place in a rain request, as said ("will it rain tomorrow in Nairobi" gives "Nairobi"), or undefined. */
export function rainPlace(text: string): string | undefined {
  const said = text.replace(/[.!?]+$/, '').trim();
  const m = /\brain\b(?:\s+(?:today|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said)
    ?? /\bchance of rain\b(?:\s+(?:today|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said);
  if (!m) return undefined;
  const place = m[1].replace(/\s+(?:today|now|right now|please|tomorrow|outside|tonight)$/i, '').trim();
  return place || undefined;
}

/** "2026-12-08T07:12" (Open-Meteo's local time, timezone=auto) as "7:12 AM"; null when it is not a time. */
export function formatSunTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = /T(\d{1,2}):(\d{2})/.exec(iso);
  if (!m) return null;
  const h = Number(m[1]);
  if (h < 0 || h > 23) return null;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Sunrise and sunset for a place today or tomorrow, as one spoken line, from Open-Meteo's daily
 * sunrise/sunset (free, no key; timezone=auto, so the times are the place's local times).
 * Only the half asked for is spoken; a missing time is refused instead of guessed.
 */
export async function fetchSunTimes(place: string, options: { day?: 0 | 1; kind?: 'sunrise' | 'sunset' | 'both'; fetchFn?: LookupFetch; timeoutMs?: number } = {}): Promise<string> {
  const get = (url: string) => onlineGet(url, 'the weather service', options.fetchFn, undefined, options.timeoutMs);
  const found = await geocodePlace(place, options.fetchFn, options.timeoutMs);
  const res = await get(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&daily=sunrise,sunset&timezone=auto&forecast_days=2`);
  if (!res.ok) throw new Error(`the weather service answered ${res.status}.`);
  const data = (await res.json()) as { daily?: { sunrise?: (string | null)[]; sunset?: (string | null)[] } };
  const day = options.day ?? 0;
  const kind = options.kind ?? 'both';
  const rise = formatSunTime(data.daily?.sunrise?.[day]);
  const set = formatSunTime(data.daily?.sunset?.[day]);
  if (kind !== 'sunset' && !rise) throw new Error('the weather service sent no sunrise time.');
  if (kind !== 'sunrise' && !set) throw new Error('the weather service sent no sunset time.');
  const where = `In ${found.name} ${day === 1 ? 'tomorrow' : 'today'}`;
  if (kind === 'sunrise') return `${where}, the sun rises at ${rise}.`;
  if (kind === 'sunset') return `${where}, the sun sets at ${set}.`;
  return `${where}, the sun rises at ${rise} and sets at ${set}.`;
}

/**
 * "when does the sun set today", "what time is sunrise in Nairobi tomorrow", "sunset time",
 * "sunrise and sunset times": which half, and which day — or null. The clock's "what time" must not
 * swallow "what time is sunset", so this is checked before the clock.
 */
export function parseSunTimesRequest(lower: string): { kind: 'sunrise' | 'sunset' | 'both'; day: 0 | 1 } | null {
  const said = withoutPoliteWords(lower.replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim());
  const day = /\btomorrow\b/.test(said) ? 1 : 0;
  const tail = '(?: (?:today|tomorrow|tonight))?(?: (?:in|for|at|near) [a-z][a-z .,\'-]*)?';
  const both = new RegExp(`^(?:when (?:are|is)|what time (?:are|is)|what(?:'s| is))(?: the)? (?:sunrise and sunset|sunset and sunrise)(?: times?)?${tail}$`).test(said)
    || new RegExp(`^(?:sunrise and sunset|sunset and sunrise)(?: times?)?${tail}$`).test(said);
  if (both) return { kind: 'both', day };
  const rise = new RegExp(`^(?:when (?:does|is)|what time (?:does|is)|what(?:'s| is) the time of)(?: the)? sun rise${tail}$`).test(said)
    || new RegExp(`^(?:what time (?:is|does)|when (?:is|does))(?: the)? sunrise${tail}$`).test(said)
    || new RegExp(`^sunrise(?: time)?${tail}$`).test(said);
  if (rise) return { kind: 'sunrise', day };
  const set = new RegExp(`^(?:when (?:does|is)|what time (?:does|is)|what(?:'s| is) the time of)(?: the)? sun set${tail}$`).test(said)
    || new RegExp(`^(?:what time (?:is|does)|when (?:is|does))(?: the)? sunset${tail}$`).test(said)
    || new RegExp(`^sunset(?: time)?${tail}$`).test(said);
  if (set) return { kind: 'sunset', day };
  return null;
}

/** The place in a sun-times request, as said ("when does the sun set in Nairobi" gives "Nairobi"), or undefined. */
export function sunTimesPlace(text: string): string | undefined {
  const said = text.replace(/[.!?]+$/, '').trim();
  const m = /(?:\bsun ?rise\b|\bsun ?set\b|\bsunrise\b|\bsunset\b)(?:\s+(?:today|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said)
    ?? /(?:sunrise and sunset|sunset and sunrise)(?: times?)?(?:\s+(?:today|tomorrow|tonight))?\s+(?:in|for|at|near)\s+(.+)$/i.exec(said);
  if (!m) return undefined;
  const place = m[1].replace(/\s+(?:today|now|right now|please|tomorrow|outside|tonight)$/i, '').trim();
  return place || undefined;
}

/** WMO weather code (Open-Meteo's `weather_code`) in a few words. */
export function weatherCodeToText(code: number): string {
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partly cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'foggy';
  if (code >= 51 && code <= 57) return 'drizzling';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'raining';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snowing';
  if (code >= 95 && code <= 99) return 'stormy';
  return 'unsettled';
}

/**
 * "5 minutes", "ninety seconds", and adjacent parts summed: "1 hour 30
 * minutes", "an hour and a half" (the half is of the hour before it).
 * Parts must touch, so "remind me in 20 minutes to stretch for 5 minutes"
 * is 20 minutes, not 25.
 */
export function parseDuration(text: string, overLimit = false): { ms: number; label: string } | null {
  const lower = text.toLowerCase();
  const m = DURATION.exec(lower);
  if (!m) return null;
  const part = (num: string, unitWord: string): { ms: number; label: string } | null => {
    const n = /^\d/.test(num) ? Number(num) : NUMBER_WORDS[num];
    if (!n || n <= 0) return null;
    const unit = unitWord.startsWith('s') ? 'second' : unitWord.startsWith('m') ? 'minute' : 'hour';
    return { ms: n * { second: 1000, minute: 60_000, hour: 3_600_000 }[unit], label: `${n} ${unit}${n === 1 ? '' : 's'}` };
  };
  const first = part(m[1], m[2]);
  if (!first) return null;
  let ms = first.ms;
  const labels = [first.label];
  let rest = lower.slice(m.index + m[0].length);
  for (;;) {
    const half = /^\s+and\s+a\s+half\b/.exec(rest);
    if (half && m[2].startsWith('h')) {
      ms += 30 * 60_000;
      labels.push('30 minutes');
      rest = rest.slice(half[0].length);
      continue;
    }
    const next = new RegExp(String.raw`^\s*(?:and\s+)?${DURATION.source}`).exec(rest);
    if (!next) break;
    const p = part(next[1], next[2]);
    if (!p) break;
    ms += p.ms;
    labels.push(p.label);
    rest = rest.slice(next[0].length);
  }
  if (!overLimit && ms > 24 * 3_600_000) return null;
  return { ms, label: labels.join(' and ') };
}

/** "what is 12 times 7", "15 plus 30", "100 divided by 8", "20 percent of 150". Null when it is not plain arithmetic. */
export function solveArithmetic(text: string): string | null {
  const t = text.toLowerCase().replace(/[?,]/g, '').replace(/^(what is|what's|whats|calculate|how much is)\s+/, '').trim();
  const percent = /^(-?\d+(?:\.\d+)?)\s*(?:percent|%)\s+of\s+(-?\d+(?:\.\d+)?)$/.exec(t);
  const m = percent ? null : /^(-?\d+(?:\.\d+)?)\s*(plus|\+|minus|-|times|x|\*|multiplied by|divided by|over|\/)\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  let value: number;
  if (percent) value = (Number(percent[1]) / 100) * Number(percent[2]);
  else if (m) {
    const [a, b] = [Number(m[1]), Number(m[3])];
    const op = m[2];
    if (/divided|over|\//.test(op) && b === 0) return 'You cannot divide by zero.';
    value = /plus|\+/.test(op) ? a + b : /minus|-/.test(op) ? a - b : /times|x|\*|multiplied/.test(op) ? a * b : a / b;
  } else return null;
  return `That is ${Number(value.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 })}.`;
}

/** True when what the microphone heard is (part of) what Kevo itself just said. */
export function isEchoOf(heard: string, reply: string): boolean {
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const h = norm(heard);
  // Short phrases ("yes", "open music") are too common to call an echo.
  return h.split(' ').length >= 4 && norm(reply).includes(h);
}

/** What is left of `whole` after the sentences already spoken; empty when they do not line up. */
export function unspokenRest(spoken: string, whole: string): string {
  const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
  const [said, all] = [flat(spoken), flat(whole)];
  return said && all.startsWith(said) ? all.slice(said.length).trim() : '';
}
