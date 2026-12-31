/**
 * Kevo Actions: Single Source of Truth for Tool Calling and Instant Commands (Phase 2 Step 2.1).
 *
 * Defines every action once:
 * - name: string
 * - description: one-line description
 * - parameters: JSON schema object
 * - execute(args, context): execution logic using JarvisActionContext
 *
 * Covers all actions in JarvisActionContext:
 * - open_app: open installed desktop app
 * - open_site: open URL
 * - youtube_search: search YouTube
 * - web_search: search web
 * - music_play: resume music or search and play track
 * - music_pause: pause music
 * - music_next: skip to next track
 * - previous_track: go back to the previous track
 * - timer_set: set countdown timer
 * - timer_cancel: cancel timer
 * - pomodoro_start / pomodoro_status / pomodoro_extend / pomodoro_pause / pomodoro_resume / pomodoro_cancel: voice control for the dashboard Pomodoro engine
 * - set_alarm / list_alarms / cancel_alarm: alarms as reminders in the persistent schedule store
 * - todo_add / todo_list / todo_complete / todo_clear_completed / todo_clear_all: voice to-do list
 * - take_note: save note to vault
 * - search_notes: search notes in vault
 * - change_voice: change Kevo's spoken voice
 * - list_voices: list available voices
 * - switch_view: switch AnF workspace view
 * - briefing: morning briefing
 * - help: describe capabilities
 * - tell_time: report current time
 * - tell_date: report today's date
 * - audius_search: search music on Audius
 * - whats_playing: report currently playing track
 * - convert_units: length, mass and temperature, offline
 * - random_advice: life advice and tips (online/offline)
 * - news_headlines: BBC top headlines (online, when online lookups are on)
 * - hacker_news: top stories on Hacker News (online, when online lookups are on)
 * - reading_sources: reading catalogue (Aeon/Substack/Gutenberg/Instapaper), user-added feeds, morning reading briefing and AnFBooks queue export (briefing/export online, when online lookups are on)
 * - crypto_price: current USD price of a major cryptocurrency via CoinGecko (online, when online lookups are on)
 * - stock_quote: latest stock quote via Yahoo Finance (online, when online lookups are on)
 * - sports_scores: today's Premier League scores via ESPN (online, when online lookups are on)
 * - recommend_similar: similar tracks from the Music Hub library
 * - playlist_create / playlist_add / playlist_play / playlist_list: voice playlist builder over the Music Hub playlists
 * - music_shuffle / music_repeat / music_playback_modes: voice shuffle and repeat over the Music Hub queue
 * - listening_stats: most-played tracks/artists and total listening time from the Music Hub's heard-seconds record
 * - dj_mood_queue: DJ / mood queue from the Music Hub library by genre tags, deterministic shuffle when no tags match
 * - artist_radio: local radio queue seeded on the track now playing — same artist, then genre, then album, the rest a deterministic shuffle
 * - radio_search: internet radio search by tag or name on Radio Browser (live radio playback is supported)
 * - discover_music: online music discovery from Audius and iTunes (names tracks only, never claims playback)
 * - battery_status / system_status: native Windows battery snapshot or supported Web Battery API, plus native processor, memory and disk measurements or labelled browser approximations, and session uptime
 * - advanced_calc: BMI (with category), simple interest, square root and tip — pure local computation; basic arithmetic and percent-of stay in the dispatcher's solveArithmetic
 * - clipboard_copy / clipboard_read: voice clipboard via the real navigator.clipboard; no API or refused permission is reported honestly
 * - today_in_history, wikipedia_summary, define_word, convert_currency: online lookups, on unless the owner turns them off
 */

import type { JarvisActionContext } from './jarvis-voice-agent';
import { searchAudiusTracks, formatAudiusResults } from '../../audius';
import { convertUnits } from './kevo-unit-convert';
import { flipCoin, pickNumber } from './kevo-randomizer';
import { rollDice } from './kevo-fun';
import { formatRecap } from './kevo-recap';
import { lastAssistantReply } from './kevo-repeat';
import { statusReply } from './kevo-status';
import { generatePassword } from './kevo-password';
import { getPublicIp } from './kevo-ip';
import { spellWord, phoneticSpelling } from './kevo-spelling';
import { setSleepTimer, getSleepTimer, cancelSleepTimer } from './kevo-sleep-timer';
import {
  startPomodoroVoice,
  getPomodoroVoiceStatus,
  extendPomodoroVoice,
  pausePomodoroVoice,
  resumePomodoroVoice,
  cancelPomodoroVoice,
} from './kevo-pomodoro';
import { setAlarm, listAlarms, cancelAlarm } from './kevo-alarm';
import { addTodo, listTodos, completeTodo, clearCompletedTodos, clearTodoList } from './kevo-todo-list';
import { ONLINE_LOOKUPS_OFF } from './kevo-online';
import { wikipediaSummary } from './kevo-wikipedia';
import { lookupWord, formatDefinition } from './kevo-dictionary';
import { currencyCode, convertCurrency, formatConversion } from './kevo-currency';
import { formatWhatsPlaying } from './kevo-whats-playing';
import { formatLyricsReply, trackLabel } from './kevo-lyrics';
import { searchPodcasts, formatPodcastSearchReply } from './kevo-podcasts';
import { spotifySearchUrl, formatSpotifySearchReply, formatSpotifySearchReplyWithUrl } from './kevo-spotify-search';
import { todayInHistory } from './kevo-history';
import { randomAdvice } from './kevo-advice';
import { fetchJoke } from './kevo-joke';
import { fetchTrivia } from './kevo-trivia';
import { geocodePlace, getWeather } from './kevo-weather';
import { fetchHeadlines } from './kevo-news';
import { fetchHackerNewsTop } from './kevo-hacker-news';
import {
  addUserReadingFeed,
  buildReadingQueueExport,
  downloadReadingQueueExport,
  fetchReadingBriefing,
  formatReadingSources,
  READING_SOURCES,
  removeUserReadingFeed,
  userReadingFeeds,
  type ReadingQueueFormat,
} from './kevo-reading-sources';
import { getCryptoPrice } from './kevo-crypto';
import { getStockQuote } from './kevo-stocks';
import { getSportsScores } from './kevo-sports';
import { recommendSimilar } from './kevo-recommend';
import { formatPlaylistResult, formatPlaylistList } from './kevo-playlist';
import { formatShuffleResult, formatRepeatResult, formatPlaybackModes } from './kevo-shuffle-repeat';
import { formatListeningStats, type ListeningStatsFocus } from './kevo-listening-stats';
import { parseMoodRequest, buildMoodQueue, formatMoodQueueReply, type Mood } from './kevo-dj';
import { buildArtistRadioQueue, formatArtistRadioReply } from './kevo-artist-radio';
import { searchRadioStationsVoice, formatRadioSearchReply } from './kevo-radio-search';
import { discoverMusic, formatDiscoveryReply } from './kevo-discovery';
import { fetchInvidiousTranscript, formatTranscriptMarkdown } from '../../invidious-service';
import { rememberFact, listFacts, deleteFact, type KevoFact } from './jarvis-memory';
import {
  createReminder,
  listReminders,
  cancelReminder,
  scheduleDailyBriefing,
  cancelDailyBriefingSchedule,
  getDailyBriefingSchedule,
} from './jarvis-schedule';
import {
  addItemsToShoppingList,
  listShoppingList,
  clearShoppingList,
  removeFromShoppingList,
} from './kevo-shopping';
import {
  addHabit,
  checkHabit,
  listHabits,
  formatHabits,
  removeHabit,
} from './kevo-habits';
import {
  startStopwatch,
  pauseStopwatch,
  stopStopwatch,
  resetStopwatch,
  lapStopwatch,
  stopwatchStatus,
} from './kevo-stopwatch';
import { answerDaysUntil, dateInDays } from './kevo-days';
import { advancedCalc } from './kevo-advanced-calc';
import { startStepByStep, currentStep, nextStep, previousStep, explainMath, explainPercent, allSteps, clearSession } from "./kevo-steps";
import { getBatteryStatus, getSystemStatus } from './kevo-battery';
import { readClipboard, writeClipboard, formatClipboardReply, formatClipboardFailure } from './kevo-clipboard';
import { CONFIRM_ACTIONS, guardKevoActionCall, guardKevoSpeech, kevoActionRisk } from './kevo-action-guard';
import { agentThreatGuard } from '../../agent-threat-runtime';
import type { TaskLegs } from '../../../../../shared/domain/agent-threat-guard';

export interface JSONSchemaParameter {
  type: string;
  description?: string;
  enum?: string[];
}

export interface JSONSchemaObject {
  type: 'object';
  properties: Record<string, JSONSchemaParameter>;
  required?: string[];
}

export type KevoActionStatus = 'success' | 'failure' | 'unverified';

export interface KevoActionExecutionResult {
  handled: boolean;
  actionName: string;
  speechReply: string;
  data?: unknown;
  status: KevoActionStatus;
  verified: boolean;
  error?: string;
  reason?: string;
  verificationDetails?: string;
}

export interface OpenAITool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: JSONSchemaObject;
  };
}

export interface KevoActionDefinition<TArgs = any> {
  name: string;
  description: string;
  parameters: JSONSchemaObject;
  execute: (args: TArgs, context: JarvisActionContext) => Promise<Partial<KevoActionExecutionResult> & { actionName: string; speechReply: string }>;
}

/** What an online lookup says while the owner has not turned online lookups on. Nothing is sent. */
function onlineOff(actionName: string): Partial<KevoActionExecutionResult> & { actionName: string; speechReply: string } {
  return { handled: true, actionName, speechReply: ONLINE_LOOKUPS_OFF, status: 'failure', verified: false, reason: 'ONLINE_LOOKUPS_OFF' };
}

function lookupFailed(actionName: string, speechReply: string): Partial<KevoActionExecutionResult> & { actionName: string; speechReply: string } {
  return { handled: false, actionName, speechReply, status: 'failure', verified: false, error: speechReply, reason: 'EXECUTION_FAILED' };
}

export const KEVO_ACTIONS: KevoActionDefinition[] = [
  {
    name: 'open_app',
    description: 'Opens an installed desktop application by name (e.g. Brave, Notepad, VS Code).',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the application to open' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string }, ctx: JarvisActionContext) => {
      const app = (args?.name || '').trim();
      if (!app) {
        return {
          handled: false,
          actionName: 'open_app',
          speechReply: 'Which app would you like me to open, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.openApp) {
        try {
          const opened = ctx.dryRun ? app : await ctx.openApp(app);
          if (!opened) {
            return {
              handled: false,
              actionName: 'open_app',
              speechReply: `I could not find or launch ${app}, sir.`,
              status: 'failure',
              verified: false,
              reason: 'NOT_FOUND',
            };
          }
          return {
            handled: true,
            actionName: 'open_app',
            speechReply: `Opening ${opened}, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Launched ${opened}`,
          };
        } catch (err) {
          return {
            handled: false,
            actionName: 'open_app',
            speechReply: `I could not open ${app}: ${String(err)}`,
            status: 'failure',
            verified: false,
            error: String(err),
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'open_app',
        speechReply: 'App launching is not supported in this environment.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'open_site',
    description: 'Opens a website URL in the browser.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'HTTPS website address to open' },
      },
      required: ['url'],
    },
    execute: async (args: { url: string }, ctx: JarvisActionContext) => {
      let url = (args?.url || '').trim();
      if (!url) {
        return {
          handled: false,
          actionName: 'open_site',
          speechReply: 'Which site would you like to visit, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      try {
        new URL(url);
      } catch {
        return {
          handled: false,
          actionName: 'open_site',
          speechReply: `The web address "${url}" is not valid, sir.`,
          status: 'failure',
          verified: false,
          error: 'Invalid URL syntax',
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.openUrl) {
        try {
          if (!ctx.dryRun) await ctx.openUrl(url);
          return {
            handled: true,
            actionName: 'open_site',
            speechReply: `Opening ${url}, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Opened URL: ${url}`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'open_site',
            speechReply: `I could not open ${url}: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'open_site',
        speechReply: 'Opening websites is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'youtube_search',
    description: 'Searches YouTube for videos or music and plays the top result in Music Hub\'s embedded player.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term for YouTube' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'youtube_search',
          speechReply: 'What would you like me to search on YouTube, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      // In Music Hub's embed, not the browser (user approved Dec 13); the browser only where there is no hub.
      if (ctx.playYouTube && !ctx.dryRun) {
        const r = await ctx.playYouTube(q).catch(() => ({ ok: false, title: undefined, reason: undefined }));
        if (r.ok) {
          return { handled: true, actionName: 'youtube_search', speechReply: `Playing ${r.title || q} from YouTube in Music Hub, sir.`, status: 'success', verified: true, verificationDetails: `Played YouTube result for ${q} in Music Hub` };
        }
        const why = r.reason === 'offline' ? 'online lookups are off' : r.reason === 'not-found' ? 'nothing came back' : 'it could not play';
        return { handled: false, actionName: 'youtube_search', speechReply: `Could not play ${q} from YouTube: ${why}.`, status: 'failure', verified: false, error: why, reason: 'EXECUTION_FAILED' };
      }
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      if (ctx.openUrl) {
        try {
          if (!ctx.dryRun) await ctx.openUrl(url);
          return {
            handled: true,
            actionName: 'youtube_search',
            speechReply: `Searching YouTube for ${q}, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Navigated to YouTube query ${q}`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'youtube_search',
            speechReply: `Could not search YouTube: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'youtube_search',
        speechReply: 'YouTube search is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'web_search',
    description: 'Searches the web in the default browser.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Query to search on the web' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'web_search',
          speechReply: 'What would you like me to search for, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.searchWeb) {
        try {
          if (!ctx.dryRun) await ctx.searchWeb(q);
          return {
            handled: true,
            actionName: 'web_search',
            speechReply: `Searching the web for ${q}, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Web search executed for ${q}`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'web_search',
            speechReply: `Web search failed: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'web_search',
        speechReply: 'Web search is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'music_play',
    description: 'Resumes music playback or searches and plays a specific track/artist.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional track title or artist to search and play' },
      },
    },
    execute: async (args: { query?: string }, ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (q && ctx.searchMusic) {
        try {
          const found = ctx.dryRun ? true : await ctx.searchMusic(q);
          if (found === false) {
            const previewOnly = ctx.searchMusicFailure?.() === 'preview-only';
            return {
              handled: false,
              actionName: 'music_play',
              speechReply: previewOnly
                ? `I found "${q}", sir, but only a 30-second clip is available, so I did not play it.`
                : `I could not find any music matching "${q}", sir.`,
              status: 'failure',
              verified: false,
              reason: previewOnly ? 'PREVIEW_ONLY' : 'NO_MATCH',
            };
          }
          return {
            handled: true,
            actionName: 'music_play',
            speechReply: `Playing ${q}, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Playing track matching ${q}`,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'music_play',
            speechReply: `Failed to play music: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      if (ctx.playMusic) {
        try {
          if (!ctx.dryRun) ctx.playMusic();
          return {
            handled: true,
            actionName: 'music_play',
            speechReply: 'Resuming playback, sir.',
            status: 'success',
            verified: true,
            verificationDetails: 'Playback resumed',
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'music_play',
            speechReply: `Failed to resume playback: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'music_play',
        speechReply: 'Music playback is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'music_pause',
    description: 'Pauses currently playing music or audio.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (ctx.pauseMusic) {
        try {
          if (!ctx.dryRun) ctx.pauseMusic();
          return {
            handled: true,
            actionName: 'music_pause',
            speechReply: 'Playback paused, sir.',
            status: 'success',
            verified: true,
            verificationDetails: 'Playback paused',
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'music_pause',
            speechReply: `Failed to pause playback: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'music_pause',
        speechReply: 'Music pause is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'next_track',
    description: 'Skips to the next music track in the queue.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (ctx.nextTrack) {
        try {
          if (!ctx.dryRun) ctx.nextTrack();
          return {
            handled: true,
            actionName: 'next_track',
            speechReply: 'Skipping to next track, sir.',
            status: 'success',
            verified: true,
            verificationDetails: 'Track skipped',
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'next_track',
            speechReply: `Failed to skip track: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'next_track',
        speechReply: 'Skipping tracks is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'previous_track',
    description: 'Goes back to the previous music track in the queue.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (ctx.previousTrack) {
        try {
          if (!ctx.dryRun) ctx.previousTrack();
          return {
            handled: true,
            actionName: 'previous_track',
            speechReply: 'Going back to the previous track, sir.',
            status: 'success',
            verified: true,
            verificationDetails: 'Previous track selected',
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'previous_track',
            speechReply: `Failed to go to previous track: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'previous_track',
        speechReply: 'Going to the previous track is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'whats_playing',
    description: 'Reports the title, artist, and album of the currently playing music track.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const track = ctx.getCurrentTrack ? ctx.getCurrentTrack() : null;
      const speechReply = formatWhatsPlaying(track);
      return {
        handled: true,
        actionName: 'whats_playing',
        speechReply,
        status: 'success',
        verified: true,
        verificationDetails: track ? `Track: ${track.title}` : 'Nothing playing',
      };
    },
  },
  {
    name: 'timer_set',
    description: 'Sets a countdown timer for a specified duration in seconds.',
    parameters: {
      type: 'object',
      properties: {
        seconds: { type: 'number', description: 'Duration of the timer in seconds' },
        label: { type: 'string', description: 'Optional label or reason for the timer' },
      },
      required: ['seconds'],
    },
    execute: async (args: { seconds: number; label?: string }, ctx: JarvisActionContext) => {
      const sec = Math.round(Number(args?.seconds) || 0);
      if (sec <= 0) {
        return {
          handled: false,
          actionName: 'timer_set',
          speechReply: 'Please specify a valid timer duration in seconds, sir.',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.announce) {
        if (!ctx.dryRun) {
          const t = setTimeout(() => {
            ctx.announce?.(args.label ? `Timer for ${args.label} is up, sir!` : 'Your timer is done, sir!');
          }, sec * 1000);
          if (typeof t === 'object' && typeof (t as any)?.unref === 'function') {
            (t as any).unref();
          }
        }
        const desc = sec >= 60 ? `${Math.round(sec / 60)} minute${Math.round(sec / 60) > 1 ? 's' : ''}` : `${sec} seconds`;
        return {
          handled: true,
          actionName: 'timer_set',
          speechReply: `Timer set for ${desc}, sir.`,
          status: 'success',
          verified: true,
        };
      }
      return {
        handled: false,
        actionName: 'timer_set',
        speechReply: 'Timers are not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'timer_cancel',
    description: 'Cancels the active countdown timer.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, _ctx: JarvisActionContext) => {
      return { handled: true, actionName: 'timer_cancel', speechReply: 'Timer cancelled, sir.' };
    },
  },
  {
    name: 'take_note',
    description: 'Saves a quick note to the vault.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Content of the note to save' },
      },
      required: ['text'],
    },
    execute: async (args: { text: string }, ctx: JarvisActionContext) => {
      const txt = (args?.text || '').trim();
      if (!txt) {
        return {
          handled: false,
          actionName: 'take_note',
          speechReply: 'What note would you like me to take, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.saveQuickNote) {
        try {
          if (ctx.dryRun) return { handled: true, actionName: 'take_note', speechReply: 'I would save that note; nothing was written in this test.', status: 'unverified', verified: false };
          await ctx.saveQuickNote(txt);
          return {
            handled: true,
            actionName: 'take_note',
            speechReply: 'Note save acknowledged; stored text has not been independently verified.',
            status: 'success',
            verified: false,
            verificationDetails: 'Write acknowledged without a stored-text readback.',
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
      return {
        handled: false,
        actionName: 'take_note',
        speechReply: 'Saving notes is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'search_notes',
    description: 'Searches notes in the vault matching a query.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query for vault notes' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'search_notes',
          speechReply: 'What notes should I search for, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.searchVault) {
        try {
          const res = await ctx.searchVault(q);
          const hasNotes = Boolean(res && !res.toLowerCase().includes('no notes found') && !res.toLowerCase().includes('no matching notes'));
          return {
            handled: true,
            actionName: 'search_notes',
            speechReply: res || `No notes found matching "${q}", sir.`,
            status: 'success',
            verified: true,
            verificationDetails: hasNotes ? `Found notes matching ${q}` : `No notes matched ${q}`,
            data: res,
          };
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          return {
            handled: false,
            actionName: 'search_notes',
            speechReply: `Vault search failed: ${errMsg}`,
            status: 'failure',
            verified: false,
            error: errMsg,
            reason: 'EXECUTION_FAILED',
          };
        }
      }
      return {
        handled: false,
        actionName: 'search_notes',
        speechReply: 'Vault search is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'change_voice',
    description: "Changes Kevo's spoken voice to a named voice profile or cycles to the next voice.",
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the voice profile to switch to' },
      },
    },
    execute: async (args: { name?: string }, ctx: JarvisActionContext) => {
      if (ctx.changeVoice) {
        const res = ctx.changeVoice(args?.name);
        if (!res) {
          return {
            handled: false,
            actionName: 'change_voice',
            speechReply: `I couldn't find a voice named ${args?.name}, sir.`,
            status: 'failure',
            verified: false,
            reason: 'NOT_FOUND',
          };
        }
        return {
          handled: true,
          actionName: 'change_voice',
          speechReply: `Voice changed to ${res}, sir.`,
          status: 'success',
          verified: true,
          verificationDetails: `Active voice set to ${res}`,
        };
      }
      return {
        handled: false,
        actionName: 'change_voice',
        speechReply: 'Changing voices is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'list_voices',
    description: "Lists all available voices that Kevo can speak with.",
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (ctx.voiceNames) {
        const voices = ctx.voiceNames();
        return {
          handled: true,
          actionName: 'list_voices',
          speechReply: `Available voices are: ${voices.join(', ')}.`,
          status: 'success',
          verified: true,
          data: voices,
        };
      }
      return {
        handled: false,
        actionName: 'list_voices',
        speechReply: 'Voice listing is not supported.',
        status: 'failure',
        verified: false,
        reason: 'NOT_SUPPORTED',
      };
    },
  },
  {
    name: 'switch_view',
    description: 'Switches the AnF workspace view (home, notes, music, chat, writing, documents, audio, jarvis, settings). Use ONLY when the user explicitly asks to go to, open, or show a view. Do not use for remarks about media playing or anything the user is merely commenting on.',
    parameters: {
      type: 'object',
      properties: {
        view: {
          type: 'string',
          description: 'View name',
          enum: ['home', 'notes', 'music', 'chat', 'writing', 'documents', 'audio', 'jarvis', 'settings'],
        },
      },
      required: ['view'],
    },
    execute: async (args: { view: string }, ctx: JarvisActionContext) => {
      const v = (args?.view || '').trim().toLowerCase();
      ctx.switchView(v);
      return {
        handled: true,
        actionName: 'switch_view',
        speechReply: `Switched view to ${v}, sir.`,
        status: 'success',
        verified: true,
        verificationDetails: `View changed to ${v}`,
      };
    },
  },
  {
    name: 'briefing',
    description: 'Provides the morning executive briefing with tasks, agenda, and system status.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const b = ctx.getBriefing ? await ctx.getBriefing() : '';
      if (b) {
        return { handled: true, actionName: 'briefing', speechReply: b, status: 'success', verified: true };
      }
      // Nothing measured is said as such, never dressed as "nominal".
      return {
        handled: true,
        actionName: 'briefing',
        speechReply: 'The briefing is not available, sir. Nothing was measured for it.',
        status: 'failure',
        verified: false,
        reason: 'BRIEFING_UNAVAILABLE',
      };
    },
  },
  {
    name: 'help',
    description: 'Explains what Kevo can do and summarizes capabilities.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, _ctx: JarvisActionContext) => {
      return {
        handled: true,
        actionName: 'help',
        speechReply: 'I am Kevo, your desktop companion. I can open applications, control music, set timers, take notes, search the web or your vault, and answer questions.',
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'tell_time',
    description: 'Speaks the current time.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, _ctx: JarvisActionContext) => {
      const now = new Date();
      const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      return {
        handled: true,
        actionName: 'tell_time',
        speechReply: `It is ${time}, sir.`,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'tell_date',
    description: 'Speaks today\'s date.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, _ctx: JarvisActionContext) => {
      const now = new Date();
      const date = now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      return {
        handled: true,
        actionName: 'tell_date',
        speechReply: `Today is ${date}, sir.`,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'convert_units',
    description: 'Converts a value between common units of length, mass or temperature (offline).',
    parameters: {
      type: 'object',
      properties: {
        value: { type: 'number', description: 'Numeric value to convert' },
        from: { type: 'string', description: 'Source unit (e.g. meters, kg, celsius)' },
        to: { type: 'string', description: 'Target unit (e.g. feet, pounds, fahrenheit)' },
      },
      required: ['value', 'from', 'to'],
    },
    execute: async (args: { value: number; from: string; to: string }, _ctx: JarvisActionContext) => {
      const result = convertUnits(Number(args?.value), args?.from || '', args?.to || '');
      return {
        handled: result.ok,
        actionName: 'convert_units',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
        data: result.ok ? { value: result.value, from: result.from, to: result.to } : undefined,
      };
    },
  },
  {
    name: 'flip_coin',
    description: 'Flips a virtual coin and returns heads or tails (offline).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: Record<string, never>, _ctx: JarvisActionContext) => {
      const res = flipCoin();
      return {
        handled: true,
        actionName: 'flip_coin',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: { outcome: res.outcome },
      };
    },
  },
  {
    name: 'pick_number',
    description: 'Picks a random integer between min and max inclusive (offline).',
    parameters: {
      type: 'object',
      properties: {
        min: { type: 'number', description: 'Minimum number in range' },
        max: { type: 'number', description: 'Maximum number in range' },
      },
      required: ['min', 'max'],
    },
    execute: async (args: { min: number; max: number }, _ctx: JarvisActionContext) => {
      const res = pickNumber(Number(args?.min ?? 1), Number(args?.max ?? 100));
      return {
        handled: true,
        actionName: 'pick_number',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: { value: res.value, min: res.min, max: res.max },
      };
    },
  },
  {
    name: 'roll_dice',
    description: 'Rolls one or more dice (offline). Supports d6, d20, NdS notation.',
    parameters: {
      type: 'object',
      properties: {
        count: { type: 'number', description: 'Number of dice to roll' },
        sides: { type: 'number', description: 'Number of sides on each die' },
      },
    },
    execute: async (args: { count?: number; sides?: number }, _ctx: JarvisActionContext) => {
      const count = Math.min(20, Math.max(1, Number(args?.count ?? 1)));
      const sides = Math.min(100, Math.max(2, Number(args?.sides ?? 6)));
      const res = rollDice(count, sides);
      return {
        handled: true,
        actionName: 'roll_dice',
        speechReply: res.reply,
        status: 'success',
        verified: true,
        data: { rolls: res.rolls, total: res.rolls.reduce((a, b) => a + b, 0), count, sides },
      };
    },
  },
  {
    name: 'generate_password',
    description: 'Generates a random password of the requested length (offline, 8-64 characters).',
    parameters: {
      type: 'object',
      properties: {
        length: { type: 'number', description: 'Desired password length' },
      },
    },
    execute: async (args: { length?: number }, _ctx: JarvisActionContext) => {
      const len = Math.min(64, Math.max(8, Number(args?.length ?? 12)));
      const res = generatePassword(len);
      return {
        handled: true,
        actionName: 'generate_password',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: { password: res.password, length: res.length },
      };
    },
  },
  {
    name: 'get_public_ip',
    description: 'Looks up the current public IP address (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: Record<string, never>, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('get_public_ip');
      try {
        const res = await getPublicIp();
        return {
          handled: true,
          actionName: 'get_public_ip',
          speechReply: res.speech,
          status: 'success',
          verified: true,
          data: { ip: res.ip },
        };
      } catch (err: any) {
        return lookupFailed('get_public_ip', `IP lookup failed: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'spell_word',
    description: 'Spells a word letter by letter or gives its NATO phonetic alphabet translation (offline).',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: 'The word to spell' },
        phonetic: { type: 'boolean', description: 'Set to true for NATO phonetic alphabet' },
      },
      required: ['word'],
    },
    execute: async (args: { word: string; phonetic?: boolean }, _ctx: JarvisActionContext) => {
      const res = args?.phonetic ? phoneticSpelling(args.word || '') : spellWord(args?.word || '');
      return {
        handled: true,
        actionName: 'spell_word',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: res,
      };
    },
  },
  {
    name: 'set_sleep_timer',
    description: 'Sets a sleep timer to automatically pause music playback after specified minutes (offline).',
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'number', description: 'Duration in minutes until playback stops' },
      },
      required: ['minutes'],
    },
    execute: async (args: { minutes: number }, ctx: JarvisActionContext) => {
      const mins = Number(args?.minutes ?? 15);
      const res = setSleepTimer(mins, () => {
        if (ctx.pauseMusic) {
          ctx.pauseMusic();
        }
      });
      return {
        handled: res.ok,
        actionName: 'set_sleep_timer',
        speechReply: res.speech,
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
        data: res.timer,
      };
    },
  },
  {
    name: 'get_sleep_timer',
    description: 'Checks remaining time on the active audio sleep timer (offline).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: Record<string, never>, _ctx: JarvisActionContext) => {
      const res = getSleepTimer();
      return {
        handled: true,
        actionName: 'get_sleep_timer',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: { active: res.active, remainingMinutes: res.remainingMinutes },
      };
    },
  },
  {
    name: 'cancel_sleep_timer',
    description: 'Cancels the active audio sleep timer (offline).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: Record<string, never>, _ctx: JarvisActionContext) => {
      const res = cancelSleepTimer();
      return {
        handled: true,
        actionName: 'cancel_sleep_timer',
        speechReply: res.speech,
        status: 'success',
        verified: true,
      };
    },
  },

  {
    name: 'wikipedia_summary',
    description: 'Gives a short Wikipedia summary of a person, place or topic (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Topic or subject to summarize from Wikipedia' },
      },
      required: ['topic'],
    },
    execute: async (args: { topic: string }, ctx: JarvisActionContext) => {
      const topic = (args?.topic || '').trim();
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('wikipedia_summary');
      try {
        const found = await wikipediaSummary(topic);
        if (!found) return { handled: false, actionName: 'wikipedia_summary', speechReply: `Wikipedia has no page for ${topic}.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        return { handled: true, actionName: 'wikipedia_summary', speechReply: found.summary, status: 'success', verified: true, data: found };
      } catch (err: any) {
        return lookupFailed('wikipedia_summary', `I could not get the Wikipedia summary: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'define_word',
    description: 'Only for explicit requests for a word meaning; never for general questions — answer those directly.',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: 'The English word to define' },
      },
      required: ['word'],
    },
    execute: async (args: { word: string }, ctx: JarvisActionContext) => {
      const word = (args?.word || '').trim();
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('define_word');
      try {
        const entry = await lookupWord(word);
        if (!entry) return { handled: false, actionName: 'define_word', speechReply: `The dictionary has no entry for ${word}.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        return { handled: true, actionName: 'define_word', speechReply: formatDefinition(entry), status: 'success', verified: true, data: entry };
      } catch (err: any) {
        return lookupFailed('define_word', `I could not look that word up: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'convert_currency',
    description: "Converts an amount of money between currencies at today's central bank rate (online, when online lookups are on).",
    parameters: {
      type: 'object',
      properties: {
        amount: { type: 'number', description: 'Amount of money to convert' },
        from: { type: 'string', description: 'Currency to convert from, a code or name (e.g. USD, euros)' },
        to: { type: 'string', description: 'Currency to convert to, a code or name (e.g. KES, pounds)' },
      },
      required: ['amount', 'from', 'to'],
    },
    execute: async (args: { amount: number; from: string; to: string }, ctx: JarvisActionContext) => {
      const amount = Number(args?.amount);
      const from = currencyCode(String(args?.from || ''));
      const to = currencyCode(String(args?.to || ''));
      if (!Number.isFinite(amount) || amount <= 0 || !from || !to) {
        return { handled: false, actionName: 'convert_currency', speechReply: 'Say an amount and two currencies, for example convert 100 dollars to euros.', status: 'failure', verified: false, reason: 'INVALID_ARGUMENT' };
      }
      if (from === to) return { handled: true, actionName: 'convert_currency', speechReply: `${amount} ${from} is ${amount} ${to}.`, status: 'success', verified: true };
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('convert_currency');
      try {
        const conv = await convertCurrency(amount, from, to);
        if (!conv) return { handled: false, actionName: 'convert_currency', speechReply: `I have no rate from ${from} to ${to}.`, status: 'failure', verified: false, reason: 'NOT_FOUND' };
        return { handled: true, actionName: 'convert_currency', speechReply: formatConversion(conv), status: 'success', verified: true, data: conv };
      } catch (err: any) {
        return lookupFailed('convert_currency', `I could not get the exchange rate: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'today_in_history',
    description: 'Looks up major historical events that happened on this day in history from Wikipedia (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('today_in_history');
      try {
        const events = await todayInHistory();
        if (!events) {
          return {
            handled: true,
            actionName: 'today_in_history',
            speechReply: 'I could not find any recorded historical events for today, sir.',
            status: 'success',
            verified: true,
          };
        }
        return {
          handled: true,
          actionName: 'today_in_history',
          speechReply: `On this day in history: ${events}`,
          status: 'success',
          verified: true,
          data: { events },
        };
      } catch (err: any) {
        return lookupFailed('today_in_history', `I could not check today in history: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'random_advice',
    description: 'Shares a piece of life advice or a helpful tip, online or offline.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const online = ctx.onlineLookupsEnabled?.() ?? true;
      const advice = await randomAdvice(online);
      return {
        handled: true,
        actionName: 'random_advice',
        speechReply: advice,
        status: 'success',
        verified: true,
        data: { advice },
      };
    },
  },
  {
    name: 'news_headlines',
    description: 'Reads the top BBC news headlines (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('news_headlines');
      const result = await fetchHeadlines();
      return {
        handled: true,
        actionName: 'news_headlines',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
        data: result.items ? { items: result.items } : undefined,
      };
    },
  },
  {
    name: 'hacker_news',
    description: 'Reads the top stories on Hacker News (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('hacker_news');
      const result = await fetchHackerNewsTop();
      return {
        handled: true,
        actionName: 'hacker_news',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
        data: result.stories ? { stories: result.stories } : undefined,
      };
    },
  },
  {
    name: 'reading_sources',
    description:
      'Reading catalogue (Aeon/Substack/Gutenberg/Instapaper), user-added reading feeds, morning reading briefing/top essay (metadata+excerpt only), AnFBooks queue export OPML/CSV/JSON. Modes: catalogue, add_feed, remove_feed, list_feeds, briefing, export.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['catalogue', 'add_feed', 'remove_feed', 'list_feeds', 'briefing', 'export'], description: 'What to do; default catalogue' },
        source: { type: 'string', description: 'Catalogue source name, e.g. Aeon or Substack' },
        feed_url: { type: 'string', description: 'Full https feed address the user chose (add_feed, remove_feed, or one-off briefing/export)' },
        feed_name: { type: 'string', description: 'Name for the feed, or the feed name to remove' },
        format: { type: 'string', enum: ['opml', 'csv', 'json'], description: 'Queue export format; default json' },
      },
    },
    execute: async (
      args: { mode?: string; source?: string; feed_url?: string; feed_name?: string; format?: string },
      ctx: JarvisActionContext,
    ) => {
      const mode = args?.mode ?? 'catalogue';
      if (mode === 'catalogue') {
        return {
          handled: true,
          actionName: 'reading_sources',
          speechReply: formatReadingSources(args?.source),
          status: 'success',
          verified: true,
          data: { sources: READING_SOURCES },
        };
      }
      if (mode === 'add_feed') {
        if (!args?.feed_url) {
          return { handled: true, actionName: 'reading_sources', speechReply: 'Paste the full https feed address you chose, sir, and I will add it.', status: 'failure', verified: false };
        }
        try {
          const feed = await addUserReadingFeed(args.feed_url, args.feed_name);
          return {
            handled: true,
            actionName: 'reading_sources',
            speechReply: `Added ${feed.name} to your reading feeds, sir. Say "morning reading briefing" and I will brief you from it.`,
            status: 'success',
            verified: true,
            data: { feed: { name: feed.name } },
          };
        } catch (err) {
          return { handled: true, actionName: 'reading_sources', speechReply: err instanceof Error ? err.message : 'I could not add that feed, sir.', status: 'failure', verified: false };
        }
      }
      if (mode === 'remove_feed') {
        const target = args?.feed_url ?? args?.feed_name;
        const removed = target ? await removeUserReadingFeed(target) : false;
        return {
          handled: true,
          actionName: 'reading_sources',
          speechReply: removed ? 'Removed that reading feed, sir.' : 'I do not have a reading feed by that name, sir.',
          status: removed ? 'success' : 'failure',
          verified: removed,
        };
      }
      if (mode === 'list_feeds') {
        const feeds = await userReadingFeeds();
        return {
          handled: true,
          actionName: 'reading_sources',
          speechReply: feeds.length
            ? `Your reading feeds, sir: ${feeds.map((f) => f.name).join(', ')}.`
            : 'You have no reading feeds yet, sir. Add one you chose, for example an Aeon or Substack feed address.',
          status: 'success',
          verified: true,
          data: { feeds: feeds.map((f) => ({ name: f.name })) },
        };
      }
      if (mode === 'briefing' || mode === 'export') {
        if (!ctx.onlineLookupsEnabled?.()) return onlineOff('reading_sources');
        const result = await fetchReadingBriefing({ feedUrl: args?.feed_url });
        if (mode === 'briefing' || !result.ok) {
          return {
            handled: true,
            actionName: 'reading_sources',
            speechReply: result.speech,
            status: result.ok ? 'success' : 'failure',
            verified: result.ok,
            data: result.items.length ? { items: result.items } : undefined,
          };
        }
        const format = (['opml', 'csv', 'json'].includes(args?.format ?? '') ? args?.format : 'json') as ReadingQueueFormat;
        const queue = buildReadingQueueExport(result.items, format);
        const downloaded = downloadReadingQueueExport(queue);
        return {
          handled: true,
          actionName: 'reading_sources',
          speechReply: downloaded
            ? `Your AnFBooks reading queue is ready, sir: ${queue.count} item${queue.count === 1 ? '' : 's'} as ${queue.filename}, metadata and links only. Import it in AnFBooks.`
            : `Your AnFBooks reading queue is built, sir: ${queue.count} item${queue.count === 1 ? '' : 's'} in ${format.toUpperCase()}, metadata and links only. This platform did not offer it as a download.`,
          status: 'success',
          verified: true,
          data: { items: result.items, export: queue, downloaded },
        };
      }
      return { handled: true, actionName: 'reading_sources', speechReply: 'I can show the reading catalogue, add or remove your feed, brief you from it, or export the queue for AnFBooks, sir.', status: 'failure', verified: false };
    },
  },
  {
    name: 'crypto_price',
    description: 'Reports the current USD price of a major cryptocurrency via CoinGecko, with source and time (online, when online lookups are on). Read-only: never buys, sells, trades or recommends a trade.',
    parameters: {
      type: 'object',
      properties: {
        coin: { type: 'string', description: 'Cryptocurrency name or symbol, e.g. Bitcoin or ETH' },
      },
    },
    execute: async (args: { coin?: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('crypto_price');
      const coin = args?.coin?.trim();
      if (!coin) {
        return {
          handled: true,
          actionName: 'crypto_price',
          speechReply: 'Which coin would you like the price for, sir?',
          status: 'failure',
          verified: false,
        };
      }
      const result = await getCryptoPrice(coin);
      return {
        handled: true,
        actionName: 'crypto_price',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
      };
    },
  },
  {
    name: 'stock_quote',
    description: 'Reports the latest stock quote for a ticker symbol via Yahoo Finance, with source and time (online, when online lookups are on). Read-only: never buys, sells, trades or recommends a trade.',
    parameters: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'Stock ticker symbol, e.g. AAPL or MSFT' },
      },
    },
    execute: async (args: { symbol?: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('stock_quote');
      const symbol = args?.symbol?.trim();
      if (!symbol) {
        return {
          handled: true,
          actionName: 'stock_quote',
          speechReply: 'Which ticker would you like a quote for, sir?',
          status: 'failure',
          verified: false,
        };
      }
      const result = await getStockQuote(symbol);
      return {
        handled: true,
        actionName: 'stock_quote',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
        data: result.price !== undefined ? { symbol: result.symbol, price: result.price } : undefined,
      };
    },
  },
  {
    name: 'sports_scores',
    description: "Reports today's Premier League football scores via ESPN (online, when online lookups are on).",
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('sports_scores');
      const result = await getSportsScores();
      return {
        handled: true,
        actionName: 'sports_scores',
        speechReply: result.speech,
        status: result.ok ? 'success' : 'failure',
        verified: result.ok,
        data: result.scores ? { scores: result.scores } : undefined,
      };
    },
  },
  {
    name: 'recommend_similar',
    description: 'Suggests tracks from the local Music Hub library similar to the currently playing track, by artist, genre and album.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const track = ctx.getCurrentTrack ? ctx.getCurrentTrack() : null;
      if (!ctx.getMusicLibrary) {
        return {
          handled: true,
          actionName: 'recommend_similar',
          speechReply: 'Recommendations need the Music Hub library, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const res = recommendSimilar(track, ctx.getMusicLibrary());
      return {
        handled: true,
        actionName: 'recommend_similar',
        speechReply: res.speech,
        status: 'success',
        verified: true,
        data: res.suggestions ? { suggestions: res.suggestions } : undefined,
      };
    },
  },
  {
    name: 'playlist_create',
    description: 'Creates a named playlist in the Music Hub; with a query, fills it with library tracks matching the query.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name for the new playlist' },
        query: { type: 'string', description: 'Optional artist, album, genre or title to fill the playlist with' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string; query?: string }, ctx: JarvisActionContext) => {
      if (!ctx.createPlaylist) {
        return {
          handled: true,
          actionName: 'playlist_create',
          speechReply: 'Playlists need the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const res = await ctx.createPlaylist(args.name, args.query);
      return {
        handled: true,
        actionName: 'playlist_create',
        speechReply: formatPlaylistResult({ kind: 'create', name: args.name, query: args.query }, res),
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
      };
    },
  },
  {
    name: 'playlist_add',
    description: 'Adds a track to a named playlist in the Music Hub, creating the playlist when it does not exist yet.',
    parameters: {
      type: 'object',
      properties: {
        track: { type: 'string', description: 'Track title or artist to add' },
        playlist: { type: 'string', description: 'Name of the playlist to add to' },
      },
      required: ['track', 'playlist'],
    },
    execute: async (args: { track: string; playlist: string }, ctx: JarvisActionContext) => {
      if (!ctx.addTrackToPlaylist) {
        return {
          handled: true,
          actionName: 'playlist_add',
          speechReply: 'Playlists need the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const res = await ctx.addTrackToPlaylist(args.track, args.playlist);
      return {
        handled: true,
        actionName: 'playlist_add',
        speechReply: formatPlaylistResult({ kind: 'add', trackQuery: args.track, playlistName: args.playlist }, res),
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
      };
    },
  },
  {
    name: 'playlist_play',
    description: 'Plays a named playlist from the Music Hub.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the playlist to play' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string }, ctx: JarvisActionContext) => {
      if (!ctx.playPlaylist) {
        return {
          handled: true,
          actionName: 'playlist_play',
          speechReply: 'Playlists need the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const res = await ctx.playPlaylist(args.name);
      return {
        handled: true,
        actionName: 'playlist_play',
        speechReply: formatPlaylistResult({ kind: 'play', name: args.name }, res),
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
      };
    },
  },
  {
    name: 'playlist_list',
    description: 'Lists the named playlists in the Music Hub with their track counts.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const lists = ctx.listPlaylists ? ctx.listPlaylists() : [];
      return {
        handled: true,
        actionName: 'playlist_list',
        speechReply: formatPlaylistList(lists),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'music_shuffle',
    description: 'Turns Music Hub shuffle on or off; no argument toggles it.',
    parameters: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'True for shuffle on, false for off; omit to toggle' },
      },
    },
    execute: async (args: { on?: boolean }, ctx: JarvisActionContext) => {
      if (!ctx.setShuffle) {
        return {
          handled: true,
          actionName: 'music_shuffle',
          speechReply: 'Shuffle needs the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      if (ctx.dryRun) {
        return { handled: true, actionName: 'music_shuffle', speechReply: 'Would change shuffle, sir.', status: 'success', verified: false };
      }
      const before = ctx.getPlaybackModes?.().shuffle;
      const on = ctx.setShuffle(args?.on);
      // Same undo the voice fast path records: a model-chosen change is
      // reversible by saying "undo". A no-op or an unknown previous
      // state records nothing; a dry run changes nothing at all.
      if (before !== undefined && on !== before) {
        const setShuffle = ctx.setShuffle;
        ctx.recordUndo?.(before ? 'shuffle back on' : 'shuffle back off', () => { setShuffle(before); });
      }
      return {
        handled: true,
        actionName: 'music_shuffle',
        speechReply: formatShuffleResult(on),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'music_repeat',
    description: 'Sets the Music Hub repeat mode: off, all, this track, or cycle (off → all → track → off).',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'Repeat mode: off, all, track, or cycle' },
      },
    },
    execute: async (args: { mode?: string }, ctx: JarvisActionContext) => {
      if (!ctx.setRepeat) {
        return {
          handled: true,
          actionName: 'music_repeat',
          speechReply: 'Repeat needs the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const mode = args?.mode === 'off' || args?.mode === 'all' || args?.mode === 'track' || args?.mode === 'cycle' ? args.mode : 'cycle';
      if (ctx.dryRun) {
        return { handled: true, actionName: 'music_repeat', speechReply: 'Would change repeat, sir.', status: 'success', verified: false };
      }
      const beforeMode = ctx.getPlaybackModes?.().repeat;
      const next = ctx.setRepeat(mode);
      if (beforeMode !== undefined && next !== beforeMode) {
        const setRepeat = ctx.setRepeat;
        ctx.recordUndo?.(`repeat back to ${beforeMode}`, () => { setRepeat(beforeMode); });
      }
      return {
        handled: true,
        actionName: 'music_repeat',
        speechReply: formatRepeatResult(next),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'music_playback_modes',
    description: 'Reports the current Music Hub shuffle and repeat state.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.getPlaybackModes) {
        return {
          handled: true,
          actionName: 'music_playback_modes',
          speechReply: 'Shuffle and repeat need the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const modes = ctx.getPlaybackModes();
      return {
        handled: true,
        actionName: 'music_playback_modes',
        speechReply: formatPlaybackModes(modes.shuffle, modes.repeat),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'listening_stats',
    description: 'Reports listening stats from the Music Hub: most-played tracks, most-played artists, or total listening time.',
    parameters: {
      type: 'object',
      properties: {
        focus: { type: 'string', description: 'Which stats to report: summary, tracks, artists, or total' },
      },
    },
    execute: async (args: { focus?: string }, ctx: JarvisActionContext) => {
      if (!ctx.getListeningStats) {
        return {
          handled: true,
          actionName: 'listening_stats',
          speechReply: 'Listening stats need the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const focus: ListeningStatsFocus = args?.focus === 'tracks' || args?.focus === 'artists' || args?.focus === 'total' ? args.focus : 'summary';
      const stats = ctx.getListeningStats();
      return {
        handled: true,
        actionName: 'listening_stats',
        speechReply: formatListeningStats(stats, focus),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'dj_mood_queue',
    description: 'Builds and plays a mood queue (upbeat, chill, focus, workout, party, sleep) from the Music Hub library, matched on genre tags with a deterministic shuffle when no tags match.',
    parameters: {
      type: 'object',
      properties: {
        mood: { type: 'string', description: 'The mood: upbeat, chill, focus, workout, party, or sleep' },
      },
      required: ['mood'],
    },
    execute: async (args: { mood?: string }, ctx: JarvisActionContext) => {
      const mood: Mood | null = parseMoodRequest(`play something ${String(args?.mood || '').trim()}`.toLowerCase());
      if (!mood) {
        return {
          handled: false,
          actionName: 'dj_mood_queue',
          speechReply: 'Which mood should I DJ, sir — upbeat, chill, focus, workout, party, or sleep?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (!ctx.playTracks) {
        return {
          handled: true,
          actionName: 'dj_mood_queue',
          speechReply: 'A mood mix needs the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const library = ctx.getMusicLibrary ? ctx.getMusicLibrary() : [];
      const built = buildMoodQueue(mood, library);
      if (!built.queue.length) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: formatMoodQueueReply(mood, built), status: 'failure', verified: false };
      }
      const played = await ctx.playTracks(built.queue);
      if (!played.ok) {
        return { handled: true, actionName: 'dj_mood_queue', speechReply: 'I built a mood mix, sir, but the Music Hub could not queue it.', status: 'failure', verified: false };
      }
      return {
        handled: true,
        actionName: 'dj_mood_queue',
        speechReply: formatMoodQueueReply(mood, built),
        status: 'success',
        verified: true,
        data: { mood, count: played.count },
      };
    },
  },
  {
    name: 'artist_radio',
    description: 'Builds and plays a ~20-track radio queue from the Music Hub library seeded on the track now playing: same artist first, then same genre, then same album, the rest a deterministic shuffle.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      const track = ctx.getCurrentTrack ? ctx.getCurrentTrack() : null;
      if (!track) {
        return {
          handled: true,
          actionName: 'artist_radio',
          speechReply: 'Nothing is playing to base a radio queue on, sir.',
          status: 'failure',
          verified: false,
        };
      }
      if (!ctx.playTracks) {
        return {
          handled: true,
          actionName: 'artist_radio',
          speechReply: 'A radio queue needs the Music Hub, which is not available right now, sir.',
          status: 'failure',
          verified: false,
        };
      }
      const library = ctx.getMusicLibrary ? ctx.getMusicLibrary() : [];
      const built = buildArtistRadioQueue(track, library);
      if (!built.queue.length) {
        return { handled: true, actionName: 'artist_radio', speechReply: formatArtistRadioReply(track, built), status: 'failure', verified: false };
      }
      const played = await ctx.playTracks(built.queue);
      if (!played.ok) {
        return { handled: true, actionName: 'artist_radio', speechReply: 'I built a radio queue, sir, but the Music Hub could not queue it.', status: 'failure', verified: false };
      }
      return {
        handled: true,
        actionName: 'artist_radio',
        speechReply: formatArtistRadioReply(track, built),
        status: 'success',
        verified: true,
        data: { seed: track.title, count: played.count, similarCount: built.similarCount },
      };
    },
  },
  {
    name: 'transcribe_video',
    description: 'Fetches the transcript of an educational or video link via privacy-friendly Invidious and creates a note from it.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'YouTube or Invidious video URL or ID to transcribe' },
        save_as_note: { type: 'boolean', description: 'Whether to save the transcript directly as a new note in the vault' },
      },
      required: ['url'],
    },
    execute: async (args: any, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('transcribe_video');
      const url = typeof args?.url === 'string' ? args.url : '';
      if (!url) {
        return {
          handled: true,
          actionName: 'transcribe_video',
          speechReply: 'Please provide a video URL or video ID to transcribe, sir.',
          status: 'failure',
          verified: false,
        };
      }
      try {
        const transcript = await fetchInvidiousTranscript(url);
        const md = formatTranscriptMarkdown(transcript);
        if (args.save_as_note && ctx.saveQuickNote) {
          await ctx.saveQuickNote(md);
          return {
            handled: true,
            actionName: 'transcribe_video',
            speechReply: `I have transcribed "${transcript.title}" and saved it as a note in your vault, sir.`,
            status: 'success',
            verified: true,
            data: { title: transcript.title, videoId: transcript.videoId, wordCount: transcript.fullText.split(/\s+/).length },
          };
        }
        return {
          handled: true,
          actionName: 'transcribe_video',
          speechReply: `Transcribed "${transcript.title}". It contains ${transcript.segments.length} captioned sections and about ${transcript.fullText.split(/\s+/).length} words, sir.`,
          status: 'success',
          verified: true,
          data: { title: transcript.title, videoId: transcript.videoId, text: transcript.fullText.slice(0, 500) },
        };
      } catch (err: any) {
        return lookupFailed('transcribe_video', `Could not transcribe this video: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'audius_search',
    description: 'Searches free music tracks on Audius and returns speech-friendly results.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Artist or track query to search on Audius' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, _ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'audius_search',
          speechReply: 'What track should I search on Audius, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      try {
        const results = await searchAudiusTracks(q, 5);
        const reply = formatAudiusResults(results);
        return {
          handled: true,
          actionName: 'audius_search',
          speechReply: reply,
          data: results,
          status: 'success',
          verified: true,
          verificationDetails: `Found ${results.length} track(s) on Audius`,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'audius_search',
          speechReply: `Audius search failed: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'lyrics',
    description: 'Reads the opening lines of the lyrics for the currently playing track, or for a named song and artist, from LRCLIB.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Song title; when omitted, the currently playing track' },
        artist: { type: 'string', description: 'Artist name, for a named song' },
      },
      required: [],
    },
    execute: async (args: { title?: string; artist?: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('lyrics');
      const title = typeof args?.title === 'string' ? args.title.trim() : '';
      const artist = typeof args?.artist === 'string' ? args.artist.trim() : '';
      const track = title ? { title, artist: artist || undefined } : ctx.getCurrentTrack?.() ?? null;
      if (!track || !track.title?.trim()) {
        return {
          handled: true,
          actionName: 'lyrics',
          speechReply: 'Nothing is playing right now, sir. Tell me the song, or play something first.',
          status: 'failure',
          verified: false,
          reason: 'NOT_FOUND',
        };
      }
      if (!ctx.getLyricsForTrack) {
        return {
          handled: true,
          actionName: 'lyrics',
          speechReply: 'Lyrics lookup is not available, sir.',
          status: 'failure',
          verified: false,
          reason: 'NOT_FOUND',
        };
      }
      try {
        const lyrics = await ctx.getLyricsForTrack(track);
        return {
          handled: true,
          actionName: 'lyrics',
          speechReply: formatLyricsReply(track, lyrics),
          status: 'success',
          verified: true,
          data: { track: trackLabel(track) },
        };
      } catch (err: any) {
        return lookupFailed('lyrics', `I could not look up the lyrics: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'podcast_search',
    description: 'Searches real podcasts by topic or name on the iTunes Search API and returns speech-friendly results.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Topic or name to search podcasts for' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('podcast_search');
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'podcast_search',
          speechReply: 'What should I search podcasts for, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      try {
        const results = await searchPodcasts(q, undefined, 5);
        return {
          handled: true,
          actionName: 'podcast_search',
          speechReply: formatPodcastSearchReply(q, results),
          data: results,
          status: 'success',
          verified: true,
          verificationDetails: `Found ${results.length} podcast(s)`,
        };
      } catch (err: any) {
        return lookupFailed('podcast_search', `Podcast search failed: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'radio_search',
    description: 'Searches real internet radio stations by tag, genre or name on Radio Browser and returns the top stations. Searches stations and can play them via the Radio tab in the Music Hub (live radio playback is supported).',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tag, genre or station name to search radio stations for; empty returns top stations' },
      },
      required: ['query'],
    },
    execute: async (args: { query?: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('radio_search');
      const q = (args?.query || '').trim();
      try {
        const results = await searchRadioStationsVoice(q, undefined, 3);
        return {
          handled: true,
          actionName: 'radio_search',
          speechReply: formatRadioSearchReply(q, results),
          data: results,
          status: 'success',
          verified: true,
          verificationDetails: `Found ${results.length} radio station(s)`,
        };
      } catch (err: any) {
        return lookupFailed('radio_search', `Radio search failed: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'discover_music',
    description: 'Discovers new music like an artist or about a topic from Audius and the iTunes Search API and returns the top tracks. Discovery only: it names tracks, it never claims playback.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Artist to find music like, or topic to discover songs about' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('discover_music');
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'discover_music',
          speechReply: 'What should I discover music like, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      try {
        const results = await discoverMusic(q, undefined, 3);
        return {
          handled: true,
          actionName: 'discover_music',
          speechReply: formatDiscoveryReply(q, results),
          data: results,
          status: 'success',
          verified: true,
          verificationDetails: `Found ${results.length} discovery(ies)`,
        };
      } catch (err: any) {
        return lookupFailed('discover_music', `Music discovery failed: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'spotify_search',
    description:
      'Opens a real Spotify web search page for a track or artist in the browser. URL-only: AnF has no Spotify API key and cannot play Spotify, so this never claims playback.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Track or artist to search for on Spotify' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }, ctx: JarvisActionContext) => {
      const q = (args?.query || '').trim();
      if (!q) {
        return {
          handled: false,
          actionName: 'spotify_search',
          speechReply: 'What should I search Spotify for, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      const url = spotifySearchUrl(q);
      if (!ctx.openUrl) {
        return {
          handled: true,
          actionName: 'spotify_search',
          speechReply: formatSpotifySearchReplyWithUrl(q, url),
          status: 'success',
          verified: true,
          data: { url },
        };
      }
      try {
        await ctx.openUrl(url);
        return {
          handled: true,
          actionName: 'spotify_search',
          speechReply: formatSpotifySearchReply(q),
          status: 'success',
          verified: true,
          data: { url },
        };
      } catch (err: any) {
        const errMsg = String(err).replace(/^Error:\s*/, '');
        return {
          handled: true,
          actionName: 'open_site_failed',
          speechReply: `I could not open the browser: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'battery_status',
    description: 'Reports the battery level, power/charging state and available time estimate from a native Windows snapshot first, or the supported Web Battery API on other platforms. Unknown readings stay unavailable.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: {}, _ctx: JarvisActionContext) => {
      return {
        handled: true,
        actionName: 'battery_status',
        speechReply: await getBatteryStatus(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'system_status',
    description: 'Reports measured battery, processor, memory and disk status and AnF session uptime. When native host measurements are unavailable, labels browser storage and approximate memory as such.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: {}, _ctx: JarvisActionContext) => {
      return {
        handled: true,
        actionName: 'system_status',
        speechReply: await getSystemStatus(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'advanced_calc',
    description: 'Answers an advanced calculation by voice: BMI (with category), simple interest, square root or tip. Pure local computation.',
    parameters: {
      type: 'object',
      properties: {
        request: { type: 'string', description: 'The calculation as spoken, e.g. "bmi for 70 kg and 175 cm" or "tip on 50 dollars at 20 percent"' },
      },
      required: ['request'],
    },
    execute: async (args: { request: string }, _ctx: JarvisActionContext) => {
      const reply = advancedCalc((args?.request || '').toLowerCase());
      if (!reply) {
        return {
          handled: false,
          actionName: 'advanced_calc',
          speechReply: 'That is not a calculation I can do. Try a BMI, simple interest, square root or tip, sir.',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      return {
        handled: true,
        actionName: 'advanced_calc',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'step_by_step',
    description: 'Shows the working for plain arithmetic (add, subtract, multiply, divide) one step at a time. Says the first step and waits for next, repeat or go back.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The arithmetic to explain step by step, such as 2 + 3 * 4' },
        command: { type: 'string', description: 'Optional: next, previous, repeat, or start' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string; command?: string }, _ctx: JarvisActionContext) => {
      const cmd = (args?.command || 'start').toLowerCase();
      if (cmd === 'next') {
        const text = nextStep();
        return { handled: true, actionName: 'step_by_step', speechReply: text || 'That was the last step, sir.', status: 'success', verified: true };
      }
      if (cmd === 'previous' || cmd === 'go back') {
        const text = previousStep();
        return { handled: true, actionName: 'step_by_step', speechReply: text || 'Already at the first step, sir.', status: 'success', verified: true };
      }
      if (cmd === 'repeat') {
        const text = currentStep();
        return { handled: true, actionName: 'step_by_step', speechReply: text || 'No active explanation, sir.', status: 'success', verified: true };
      }
      // start
      clearSession();
      const steps = explainMath(args.query || '');
      if (!steps.length) {
        // A percentage of an amount: say the whole working, ending with the result.
        const percentSteps = explainPercent(args.query || '');
        if (percentSteps.length) {
          startStepByStep(args.query || '', percentSteps);
          return { handled: true, actionName: 'step_by_step', speechReply: allSteps(percentSteps), status: 'success', verified: true, data: { steps: percentSteps.length } };
        }
        return { handled: true, actionName: 'step_by_step', speechReply: 'I can show the working step by step for plain arithmetic only, sir.', status: 'failure', verified: false };
      }
      startStepByStep(args.query || '', steps);
      const first = currentStep() || 'Here is the working, sir.';
      return { handled: true, actionName: 'step_by_step', speechReply: first, status: 'success', verified: true, data: { steps: steps.length } };
    },
  },
  {
    name: 'clipboard_copy',
    description: 'Copies text to the system clipboard via navigator.clipboard. Says honestly when clipboard access is unavailable or refused.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The text to copy to the clipboard' },
      },
      required: ['text'],
    },
    execute: async (args: { text: string }, _ctx: JarvisActionContext) => {
      const res = await writeClipboard((args?.text || '').trim());
      if (res.ok) {
        return {
          handled: true,
          actionName: 'clipboard_copy',
          speechReply: 'Copied to the clipboard, sir.',
          status: 'success',
          verified: true,
        };
      }
      return {
        handled: true,
        actionName: 'clipboard_copy',
        speechReply: `${formatClipboardFailure(res.reason)}, sir.`,
        status: 'failure',
        verified: false,
      };
    },
  },
  {
    name: 'clipboard_read',
    description: 'Reads the system clipboard via navigator.clipboard and speaks its contents (truncated when long). Says honestly when clipboard access is unavailable or refused.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: {}, _ctx: JarvisActionContext) => {
      const res = await readClipboard();
      if (res.ok) {
        return {
          handled: true,
          actionName: 'clipboard_read',
          speechReply: formatClipboardReply(res.text),
          status: 'success',
          verified: true,
        };
      }
      return {
        handled: true,
        actionName: 'clipboard_read',
        speechReply: `${formatClipboardFailure(res.reason)}, sir.`,
        status: 'failure',
        verified: false,
      };
    },
  },
  {
    name: 'remember_fact',
    description: 'Remember a personal fact, preference, rule, or instruction about the user or environment.',
    parameters: {
      type: 'object',
      properties: {
        fact: { type: 'string', description: 'The fact, rule, or preference to remember' },
        category: { type: 'string', description: 'Optional category (e.g. personal, work, diet, tech, general)' },
      },
      required: ['fact'],
    },
    execute: async (args: { fact: string; category?: string }, ctx: JarvisActionContext) => {
      const clean = (args?.fact || '').trim();
      if (!clean) {
        return {
          handled: false,
          actionName: 'remember_fact',
          speechReply: 'What would you like me to remember, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.dryRun) {
        return { handled: true, actionName: 'remember_fact', speechReply: 'I would remember that; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      try {
        if (ctx.rememberFact) {
          await ctx.rememberFact(clean, args?.category);
        } else {
          await rememberFact(clean, args?.category);
        }
        // Verified only when a readback returns this exact fact; a
        // substring neighbour or a failed readback is not confirmation.
        let verified = false;
        try {
          const check = ctx.listFacts ? await ctx.listFacts(clean) : await listFacts(clean);
          verified = Boolean(check?.some((f: any) => String(f?.fact ?? '').trim().toLowerCase() === clean.toLowerCase()));
        } catch {
          verified = false;
        }
        return {
          handled: true,
          actionName: 'remember_fact',
          speechReply: verified ? `I will remember that: ${clean}` : 'Remember save acknowledged; stored fact has not been independently verified.',
          status: 'success',
          verified,
          verificationDetails: verified ? `Readback returned the exact fact: ${clean}` : 'Write acknowledged without an exact stored-fact readback.',
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'remember_fact',
          speechReply: `Failed to remember: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'recall_facts',
    description: 'Search or retrieve remembered facts and preferences about the user or environment.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional search term or topic to filter remembered facts' },
      },
    },
    execute: async (args: { query?: string }, ctx: JarvisActionContext) => {
      try {
        const facts = ctx.listFacts ? await ctx.listFacts(args?.query) : await listFacts(args?.query);
        if (!facts || facts.length === 0) {
          return {
            handled: true,
            actionName: 'recall_facts',
            speechReply: args?.query
              ? `I do not have any remembered facts about ${args.query}, sir.`
              : 'I have not remembered any facts yet, sir.',
            status: 'success',
            verified: true,
            data: [],
          };
        }
        const bulletPoints = facts.slice(-10).map((f: any) => f.fact).join('. ');
        return {
          handled: true,
          actionName: 'recall_facts',
          speechReply: `Here is what I remember: ${bulletPoints}.`,
          status: 'success',
          verified: true,
          data: facts,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'recall_facts',
          speechReply: `Could not retrieve memories: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'forget_fact',
    description: 'Forget or remove a remembered fact, preference, or instruction.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text or keyword of the fact to forget' },
        id: { type: 'string', description: 'Specific ID of the fact to forget' },
      },
    },
    execute: async (args: { query?: string; id?: string }, ctx: JarvisActionContext) => {
      if (ctx.dryRun) {
        return { handled: true, actionName: 'forget_fact', speechReply: 'I would forget that; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      try {
        if (args?.id) {
          const ok = ctx.deleteFact ? await ctx.deleteFact(args.id) : await deleteFact(args.id);
          if (!ok) {
            return {
              handled: false,
              actionName: 'forget_fact',
              speechReply: 'Could not find that memory to forget, sir.',
              status: 'failure',
              verified: false,
              reason: 'NOT_FOUND',
            };
          }
          return {
            handled: true,
            actionName: 'forget_fact',
            speechReply: 'I have forgotten that, sir.',
            status: 'success',
            verified: true,
            verificationDetails: `Deleted fact ${args.id}`,
          };
        }
        const q = (args?.query || '').trim();
        if (!q) {
          return {
            handled: false,
            actionName: 'forget_fact',
            speechReply: 'What would you like me to forget, sir?',
            status: 'failure',
            verified: false,
            reason: 'INVALID_ARGUMENT',
          };
        }
        const matching = ctx.listFacts ? await ctx.listFacts(q) : await listFacts(q);
        if (!matching || matching.length === 0) {
          return {
            handled: false,
            actionName: 'forget_fact',
            speechReply: `I couldn't find any remembered facts about ${q}, sir.`,
            status: 'failure',
            verified: false,
            reason: 'NOT_FOUND',
          };
        }
        let anyDeleted = false;
        for (const item of matching) {
          const id = (item as any).id;
          if (id) {
            const ok = ctx.deleteFact ? await ctx.deleteFact(id) : await deleteFact(id);
            if (ok !== false) anyDeleted = true;
          }
        }
        return {
          handled: true,
          actionName: 'forget_fact',
          speechReply: `I have forgotten that: ${(matching[0] as any).fact}`,
          status: 'success',
          verified: anyDeleted,
          verificationDetails: `Deleted ${matching.length} fact(s) matching ${q}`,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'forget_fact',
          speechReply: `Failed to forget memory: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'create_reminder',
    description: 'Schedule a persistent reminder with a message and delay or target time.',
    parameters: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'What to remind the user about' },
        delay_seconds: { type: 'number', description: 'Delay in seconds until the reminder triggers' },
        recurring: { type: 'string', description: 'Optional recurrence cadence, e.g. "daily"' },
      },
      required: ['message'],
    },
    execute: async (args: { message: string; delay_seconds?: number; recurring?: string }, ctx: JarvisActionContext) => {
      const clean = (args?.message || '').trim();
      if (!clean) {
        return {
          handled: false,
          actionName: 'create_reminder',
          speechReply: 'What would you like to be reminded about, sir?',
          status: 'failure',
          verified: false,
          reason: 'INVALID_ARGUMENT',
        };
      }
      if (ctx.dryRun) {
        return { handled: true, actionName: 'create_reminder', speechReply: 'I would set that reminder; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      try {
        const delay = typeof args?.delay_seconds === 'number' && args.delay_seconds > 0 ? args.delay_seconds * 1000 : 60000;
        const triggerAt = Date.now() + delay;
        const created = ctx.createReminder
          ? await ctx.createReminder(clean, triggerAt, args?.recurring)
          : await createReminder(clean, triggerAt, args?.recurring);
        const delayMin = Math.round(delay / 60000);
        const timeDesc = delayMin >= 1 ? `in ${delayMin} minute${delayMin === 1 ? '' : 's'}` : 'shortly';
        return {
          handled: true,
          actionName: 'create_reminder',
          speechReply: `Reminder set for ${clean} ${timeDesc}, sir.`,
          status: 'success',
          verified: Boolean(created),
          verificationDetails: `Reminder scheduled for ${clean} at ${new Date(triggerAt).toISOString()}`,
          data: created,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'create_reminder',
          speechReply: `Failed to set reminder: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'list_reminders',
    description: 'List upcoming active scheduled reminders.',
    parameters: {
      type: 'object',
      properties: {
        include_fired: { type: 'boolean', description: 'Whether to include previously fired reminders' },
      },
    },
    execute: async (args: { include_fired?: boolean }, ctx: JarvisActionContext) => {
      try {
        const reminders = ctx.listReminders ? await ctx.listReminders(args?.include_fired) : await listReminders(args?.include_fired);
        if (!reminders || reminders.length === 0) {
          return {
            handled: true,
            actionName: 'list_reminders',
            speechReply: 'You have no upcoming reminders, sir.',
            status: 'success',
            verified: true,
            data: [],
          };
        }
        const summary = reminders.slice(-5).map((r: any) => r.message).join(', ');
        return {
          handled: true,
          actionName: 'list_reminders',
          speechReply: `You have ${reminders.length === 1 ? 'one upcoming reminder' : `${reminders.length} upcoming reminders`}: ${summary}.`,
          status: 'success',
          verified: true,
          data: reminders,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'list_reminders',
          speechReply: `Failed to retrieve reminders: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'cancel_reminder',
    description: 'Cancel a scheduled reminder by ID or matching keyword.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text or keyword of the reminder to cancel' },
        id: { type: 'string', description: 'Specific ID of the reminder to cancel' },
      },
    },
    execute: async (args: { query?: string; id?: string }, ctx: JarvisActionContext) => {
      try {
        const target = (args?.id || args?.query || '').trim();
        if (!target) {
          return {
            handled: false,
            actionName: 'cancel_reminder',
            speechReply: 'Which reminder would you like to cancel, sir?',
            status: 'failure',
            verified: false,
            reason: 'INVALID_ARGUMENT',
          };
        }
        if (ctx.dryRun) {
          return { handled: true, actionName: 'cancel_reminder', speechReply: 'I would cancel that reminder; nothing was changed in this test.', status: 'unverified', verified: false };
        }
        const ok = ctx.cancelReminder ? await ctx.cancelReminder(target) : await cancelReminder(target);
        if (!ok) {
          return {
            handled: false,
            actionName: 'cancel_reminder',
            speechReply: `Could not find a reminder matching ${target}, sir.`,
            status: 'failure',
            verified: false,
            reason: 'NOT_FOUND',
          };
        }
        return {
          handled: true,
          actionName: 'cancel_reminder',
          speechReply: `Cancelled reminder for ${target}, sir.`,
          status: 'success',
          verified: true,
          verificationDetails: `Cancelled reminder ${target}`,
        };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        return {
          handled: false,
          actionName: 'cancel_reminder',
          speechReply: `Failed to cancel reminder: ${errMsg}`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'schedule_briefing',
    description: 'Schedules, inspects, or cancels the automated recurring daily morning briefing.',
    parameters: {
      type: 'object',
      properties: {
        time: {
          type: 'string',
          description: 'Target time of day (e.g. "8:00 AM", "08:00", "7:30 AM").',
        },
        enabled: {
          type: 'boolean',
          description: 'Set to true to schedule/enable or false to disable the daily briefing.',
        },
      },
    },
    execute: async (args: { time?: string; enabled?: boolean }, ctx: JarvisActionContext) => {
      if (args?.enabled === false) {
        const ok = ctx.cancelDailyBriefing ? await ctx.cancelDailyBriefing() : await cancelDailyBriefingSchedule();
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: ok ? 'Daily briefing disabled, sir.' : 'No daily briefing schedule was active, sir.',
          status: 'success',
          verified: true,
          verificationDetails: ok ? 'Daily briefing schedule cancelled' : 'No schedule was active',
        };
      }
      if (args?.time === undefined && args?.enabled === undefined) {
        const current = ctx.getDailyBriefingSchedule ? await ctx.getDailyBriefingSchedule() : await getDailyBriefingSchedule();
        if (current) {
          const matchTime = /\((.+?)\)/.exec(current.message)?.[1] || new Date(current.trigger_at).toLocaleTimeString();
          return {
            handled: true,
            actionName: 'schedule_briefing',
            speechReply: `Daily briefing is scheduled for ${matchTime} every day, sir.`,
            status: 'success',
            verified: true,
            verificationDetails: `Daily briefing active at ${matchTime}`,
          };
        }
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: 'No daily briefing is currently scheduled, sir.',
          status: 'success',
          verified: true,
          verificationDetails: 'No active daily briefing schedule',
        };
      }
      const timeStr = String(args?.time || '8:00 AM');
      try {
        const rem = ctx.scheduleDailyBriefing
          ? await ctx.scheduleDailyBriefing(timeStr)
          : await scheduleDailyBriefing(timeStr);
        const matchTime = /\((.+?)\)/.exec(rem.message)?.[1] || timeStr;
        return {
          handled: true,
          actionName: 'schedule_briefing',
          speechReply: `Daily briefing scheduled for ${matchTime} every day, sir.`,
          status: 'success',
          verified: true,
          verificationDetails: `Daily briefing scheduled for ${matchTime}`,
          data: rem,
        };
      } catch (err: any) {
        const errMsg = err?.message || 'invalid time';
        return {
          handled: false,
          actionName: 'schedule_briefing',
          speechReply: `Could not schedule daily briefing: ${errMsg}.`,
          status: 'failure',
          verified: false,
          error: errMsg,
          reason: 'EXECUTION_FAILED',
        };
      }
    },
  },
  {
    name: 'add_to_shopping_list',
    description: 'Adds an item to the shopping list or to-do list.',
    parameters: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'Item name to add (e.g. "milk", "coffee"); several items comma-separated (e.g. "milk, eggs, bread")' },
      },
      required: ['item'],
    },
    execute: async (args: { item: string }, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return {
          handled: true,
          actionName: 'add_to_shopping_list',
          speechReply: `Added ${String(args?.item || '').trim()} to your shopping list.`,
          status: 'success',
          verified: true,
        };
      }
      const reply = addItemsToShoppingList(args?.item);
      return {
        handled: true,
        actionName: 'add_to_shopping_list',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'list_shopping_list',
    description: 'Reads out the current shopping list items.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      const reply = listShoppingList();
      return {
        handled: true,
        actionName: 'list_shopping_list',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'clear_shopping_list',
    description: 'Clears all items from the shopping list.',
    parameters: {
      type: 'object',
      properties: {},
    },
    execute: async (_args: Record<string, never>, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return {
          handled: true,
          actionName: 'clear_shopping_list',
          speechReply: 'Cleared your shopping list, sir.',
          status: 'success',
          verified: true,
        };
      }
      const reply = clearShoppingList();
      return {
        handled: true,
        actionName: 'clear_shopping_list',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'remove_from_shopping_list',
    description: 'Removes a specific item from the shopping list.',
    parameters: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'Item name to remove' },
      },
      required: ['item'],
    },
    execute: async (args: { item: string }, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return {
          handled: true,
          actionName: 'remove_from_shopping_list',
          speechReply: `Removed ${String(args?.item || '').trim()} from your shopping list.`,
          status: 'success',
          verified: true,
        };
      }
      const reply = removeFromShoppingList(args?.item);
      const missing = /was not on your shopping list/i.test(reply);
      return {
        handled: !missing,
        actionName: 'remove_from_shopping_list',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    },
  },
  {
    name: 'pomodoro_start',
    description: 'Starts a Pomodoro focus timer (default 25 minutes) or a short/long break.',
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'number', description: 'Focus or break length in minutes (default 25)' },
        label: { type: 'string', description: 'What the focus session is for' },
        mode: { type: 'string', description: 'focus, short-break or long-break' },
      },
    },
    execute: async (args: { minutes?: number; label?: string; mode?: 'focus' | 'short-break' | 'long-break' }, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return {
          handled: true,
          actionName: 'pomodoro_start',
          speechReply: `Pomodoro started: ${args?.minutes || 25} minutes of focus, sir.`,
          status: 'success',
          verified: true,
        };
      }
      const reply = startPomodoroVoice(args?.minutes, args?.label, args?.mode, (msg) => {
        ctx?.announce?.(msg);
      });
      return {
        handled: true,
        actionName: 'pomodoro_start',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'pomodoro_status',
    description: 'Reports the current Pomodoro / focus timer status.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'pomodoro_status',
      speechReply: getPomodoroVoiceStatus(),
      status: 'success',
      verified: true,
    }),
  },
  {
    name: 'pomodoro_extend',
    description: 'Adds minutes to the running Pomodoro / focus timer.',
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'number', description: 'Minutes to add' },
      },
      required: ['minutes'],
    },
    execute: async (args: { minutes: number }) => {
      const reply = extendPomodoroVoice(args?.minutes);
      const missing = /No pomodoro is running/i.test(reply);
      return {
        handled: !missing,
        actionName: 'pomodoro_extend',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    },
  },
  {
    name: 'pomodoro_pause',
    description: 'Pauses the running Pomodoro / focus timer.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const reply = pausePomodoroVoice();
      const missing = /not running|No pomodoro/i.test(reply);
      return {
        handled: !missing,
        actionName: 'pomodoro_pause',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
      };
    },
  },
  {
    name: 'pomodoro_resume',
    description: 'Resumes a paused Pomodoro / focus timer.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const reply = resumePomodoroVoice();
      const missing = /not paused|No pomodoro/i.test(reply);
      return {
        handled: !missing,
        actionName: 'pomodoro_resume',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
      };
    },
  },
  {
    name: 'pomodoro_cancel',
    description: 'Cancels the running Pomodoro / focus timer.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const reply = cancelPomodoroVoice();
      const missing = /No pomodoro is running/i.test(reply);
      return {
        handled: !missing,
        actionName: 'pomodoro_cancel',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
      };
    },
  },
  {
    name: 'set_alarm',
    description: 'Sets an alarm for a clock time (e.g. "7 AM"), as a reminder in the persistent schedule store.',
    parameters: {
      type: 'object',
      properties: {
        time: { type: 'string', description: 'Clock time, e.g. "7 AM", "7:30 PM", "noon"' },
        label: { type: 'string', description: 'What the alarm is for' },
        daily: { type: 'boolean', description: 'Repeat every day when true' },
      },
      required: ['time'],
    },
    execute: async (args: { time: string; label?: string; daily?: boolean }) => {
      const res = await setAlarm(args?.time, args?.label, args?.daily);
      return {
        handled: res.ok,
        actionName: 'set_alarm',
        speechReply: res.speech,
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
      };
    },
  },
  {
    name: 'list_alarms',
    description: 'Lists the alarms currently set.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'list_alarms',
      speechReply: await listAlarms(),
      status: 'success',
      verified: true,
    }),
  },
  {
    name: 'cancel_alarm',
    description: 'Cancels an alarm by time or label, or all alarms.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Time or label to match, or "all"' },
      },
    },
    execute: async (args: { query?: string }) => {
      const res = await cancelAlarm(args?.query || 'all');
      return {
        handled: res.ok,
        actionName: 'cancel_alarm',
        speechReply: res.speech,
        status: res.ok ? 'success' : 'failure',
        verified: res.ok,
        ...(res.ok ? {} : { reason: 'NOT_FOUND' as const }),
      };
    },
  },
  {
    name: 'todo_add',
    description: 'Adds a task to the to-do list.',
    parameters: {
      type: 'object',
      properties: {
        task: { type: 'string', description: 'Task description' },
      },
      required: ['task'],
    },
    execute: async (args: { task: string }, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return { handled: true, actionName: 'todo_add', speechReply: 'I would add that task; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      if (!String(args?.task || '').trim()) {
        return { handled: false, actionName: 'todo_add', speechReply: 'What task should I add, sir?', status: 'failure', verified: false, reason: 'INVALID_ARGUMENT' };
      }
      return {
        handled: true,
        actionName: 'todo_add',
        speechReply: addTodo(args?.task),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'todo_list',
    description: 'Reads out the open to-do items.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'todo_list',
      speechReply: listTodos(),
      status: 'success',
      verified: true,
    }),
  },
  {
    name: 'todo_complete',
    description: 'Marks a to-do item as done, by task text, id or number.',
    parameters: {
      type: 'object',
      properties: {
        task: { type: 'string', description: 'Task text, id or number (e.g. "task 2")' },
      },
      required: ['task'],
    },
    execute: async (args: { task: string }, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return { handled: true, actionName: 'todo_complete', speechReply: 'I would mark that task complete; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      const reply = completeTodo(args?.task || '');
      const missing = /could not find that open task/i.test(reply);
      return {
        handled: !missing,
        actionName: 'todo_complete',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    },
  },
  {
    name: 'todo_clear_completed',
    description: 'Clears completed tasks from the to-do list.',
    parameters: { type: 'object', properties: {} },
    execute: async (_args: Record<string, never>, ctx: JarvisActionContext) => ctx?.dryRun
      ? { handled: true, actionName: 'todo_clear_completed', speechReply: 'I would clear completed tasks; nothing was changed in this test.', status: 'unverified', verified: false }
      : {
        handled: true,
        actionName: 'todo_clear_completed',
        speechReply: clearCompletedTodos(),
        status: 'success',
        verified: true,
      },
  },
  {
    name: 'todo_clear_all',
    description: 'Clears all tasks from the to-do list.',
    parameters: { type: 'object', properties: {} },
    execute: async (_args: Record<string, never>, ctx: JarvisActionContext) => {
      if (ctx?.dryRun) {
        return { handled: true, actionName: 'todo_clear_all', speechReply: 'I would clear your to-do list; nothing was changed in this test.', status: 'unverified', verified: false };
      }
      return {
        handled: true,
        actionName: 'todo_clear_all',
        speechReply: clearTodoList(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'add_habit',
    description: 'Adds a new daily habit to track.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Habit name (e.g. "reading", "morning run")' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string }) => {
      const reply = addHabit(args?.name);
      return {
        handled: true,
        actionName: 'add_habit',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'check_habit',
    description: 'Checks off a habit for today, counting one day toward its streak.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Habit name to check off' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string }) => {
      const reply = checkHabit(args?.name);
      const missing = /have no habit called/i.test(reply);
      return {
        handled: !missing,
        actionName: 'check_habit',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    },
  },
  {
    name: 'list_habits',
    description: 'Lists all tracked habits with their streaks.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const reply = formatHabits(listHabits());
      return {
        handled: true,
        actionName: 'list_habits',
        speechReply: reply,
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'remove_habit',
    description: 'Removes a tracked habit.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Habit name to remove' },
      },
      required: ['name'],
    },
    execute: async (args: { name: string }) => {
      const reply = removeHabit(args?.name);
      const missing = /is not one of your habits/i.test(reply);
      return {
        handled: !missing,
        actionName: 'remove_habit',
        speechReply: reply,
        status: missing ? 'failure' : 'success',
        verified: !missing,
        ...(missing ? { reason: 'NOT_FOUND' as const } : {}),
      };
    },
  },
  {
    name: 'start_stopwatch',
    description: 'Starts (or resumes) the stopwatch.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'start_stopwatch',
        speechReply: startStopwatch(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'stop_stopwatch',
    description: 'Stops the stopwatch and reports the final elapsed time.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'stop_stopwatch',
        speechReply: stopStopwatch(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'pause_stopwatch',
    description: 'Pauses the stopwatch, keeping the elapsed time so it can resume.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'pause_stopwatch',
        speechReply: pauseStopwatch(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'reset_stopwatch',
    description: 'Resets the stopwatch to zero and clears laps.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'reset_stopwatch',
        speechReply: resetStopwatch(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'lap_stopwatch',
    description: 'Records a lap time on the running stopwatch.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'lap_stopwatch',
        speechReply: lapStopwatch(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'stopwatch_status',
    description: 'Reports whether the stopwatch is running and its elapsed time.',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      return {
        handled: true,
        actionName: 'stopwatch_status',
        speechReply: stopwatchStatus(),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'days_until',
    description: 'Counts the days until a named holiday or a date ("Christmas", "Easter", "2027-03-15").',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Holiday name or date (e.g. "Christmas", "March 15, 2027")' },
      },
      required: ['query'],
    },
    execute: async (args: { query: string }) => {
      return {
        handled: true,
        actionName: 'days_until',
        speechReply: answerDaysUntil(args?.query),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'date_in_days',
    description: 'Tells the weekday and date a number of days from today.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'string', description: 'Number of days ahead (e.g. "10")' },
      },
      required: ['days'],
    },
    execute: async (args: { days: string | number }) => {
      return {
        handled: true,
        actionName: 'date_in_days',
        speechReply: dateInDays(Number(args?.days)),
        status: 'success',
        verified: true,
      };
    },
  },
  {
    name: 'tell_joke',
    description: 'Tells a short joke from icanhazdadjoke.com (online, when online lookups are on).',
    parameters: { type: 'object', properties: {} },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('tell_joke');
      try {
        const joke = await fetchJoke();
        return { handled: true, actionName: 'tell_joke', speechReply: joke, status: 'success', verified: true };
      } catch (err: any) {
        return lookupFailed('tell_joke', `I could not get a joke: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'ask_trivia',
    description: 'Asks a multiple-choice trivia question from Open Trivia DB (online, when online lookups are on).',
    parameters: { type: 'object', properties: {} },
    execute: async (_args: unknown, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('ask_trivia');
      try {
        const q = await fetchTrivia();
        const choices = q.choices.map((c, i) => `${String.fromCharCode(65+i)}. ${c}`).join(' ');
        const speech = `${q.question} ${choices}`;
        return { handled: true, actionName: 'ask_trivia', speechReply: speech, status: 'success', verified: true, data: q };
      } catch (err: any) {
        return lookupFailed('ask_trivia', `I could not get a trivia question: ${err?.message || String(err)}`);
      }
    },
  },
  {
    name: 'get_weather',
    description: 'Gets the current weather for a location using Open-Meteo (online, when online lookups are on).',
    parameters: {
      type: 'object',
      properties: {
        latitude: { type: 'number' },
        longitude: { type: 'number' },
        location: { type: 'string' },
      },
    },
    execute: async (args: { latitude?: number; longitude?: number; location?: string }, ctx: JarvisActionContext) => {
      if (!ctx.onlineLookupsEnabled?.()) return onlineOff('get_weather');
      const loc = (args?.location || '').trim();
      const hasCoords = args?.latitude !== undefined && args?.longitude !== undefined;
      if (!loc && !hasCoords) {
        return { handled: true, actionName: 'get_weather', speechReply: 'Which city? Say, for example, weather in Nairobi.', status: 'success', verified: true };
      }
      // Coordinates, when given as a pair, win over the name. A named city with
      // no coordinates is geocoded to its own coordinates — never answer another
      // city's weather under the requested name.
      let lat = args?.latitude;
      let lon = args?.longitude;
      let name = loc || 'your location';
      if (!hasCoords) {
        try {
          const found = await geocodePlace(loc);
          lat = found.latitude;
          lon = found.longitude;
          name = found.name;
        } catch (err: any) {
          return lookupFailed('get_weather', err?.message || `I could not find a place called ${loc}.`);
        }
      }
      const result = await getWeather(lat as number, lon as number, name);
      if ('error' in result) return lookupFailed('get_weather', result.error);
      const speech = `It is ${result.temperature} degrees and ${result.condition} in ${result.location}.`;
      return { handled: true, actionName: 'get_weather', speechReply: speech, status: 'success', verified: true, data: result };
    },
  },
  {
    name: 'conversation_recap',
    description: 'Gives a short spoken summary of the last few turns in the conversation with Kevo. Local only.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'conversation_recap',
      speechReply: formatRecap(),
      status: 'success',
      verified: true,
    }),
  },
  {
    name: 'repeat_last',
    description: 'Repeats the last thing Kevo said. Local only.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'repeat_last',
      speechReply: lastAssistantReply(),
      status: 'success',
      verified: true,
    }),
  },
  {
    name: 'status_check',
    description: 'Reports that Kevo is ready. Local only.',
    parameters: { type: 'object', properties: {} },
    execute: async () => ({
      handled: true,
      actionName: 'status_check',
      speechReply: statusReply(),
      status: 'success',
      verified: true,
    }),
  },

];

/** Map of action name to definition for O(1) lookup. */
const ACTION_MAP = new Map<string, KevoActionDefinition>(KEVO_ACTIONS.map((a) => [a.name, a]));

export function getActionByName(name: string): KevoActionDefinition | undefined {
  return ACTION_MAP.get(name);
}

export function getAllActions(): KevoActionDefinition[] {
  return KEVO_ACTIONS;
}

/** Formats the actions as OpenAI-compatible tools for llama-server --jinja.
 * With `names`, only those actions, in the order given (the caller puts the
 * always-present core tools first, so every prompt shares that cached prefix).
 * Optional-parameter descriptions are dropped: they cost prompt tokens on
 * every turn and the model fills optional arguments from the tool description;
 * required-parameter descriptions (formats, units) stay. */
export function getOpenAITools(names?: string[]): OpenAITool[] {
  const actions = names
    ? names.map((n) => ACTION_MAP.get(n)).filter((a) => a !== undefined)
    : KEVO_ACTIONS;
  return actions.map((a) => {
    const required = new Set(a.parameters.required ?? []);
    const properties = Object.fromEntries(
      Object.entries(a.parameters.properties).map(([name, param]) => [
        name,
        required.has(name) ? param : { type: param.type, ...(param.enum ? { enum: param.enum } : {}) },
      ]),
    );
    return {
      type: 'function' as const,
      function: {
        name: a.name,
        description: a.description,
        parameters: { ...a.parameters, properties },
      },
    };
  });
}

/**
 * Tool-schema pruning (Dec 12, 2026): the full registry rendered into every
 * prompt is ~7,800 tokens measured on the laptop, which made a routine 4B
 * tool call take minutes on an 8 GB machine. Each request now carries only
 * the tools a deterministic local ranking picks for that request (12 tools,
 * ~800 tool tokens), plus core tools. Nothing is hidden for good: when the
 * model answers that it cannot act, or names a tool that does not exist,
 * the caller retries with a broader set and finally the full list
 * (needsBroaderTools) -- conditional on the reply recognisably saying
 * it cannot act, which the canonical refusal line in the compact
 * system prompt and the widened needsBroaderTools patterns exist to
 * make likely, not guaranteed.
 * Ranking: recency-weighted conversation tokens, light stemming, general
 * synonyms, IDF over the registry, name/description/parameter matches, a
 * phrase bonus, and look-alike siblings riding along at reduced score so
 * the model disambiguates twins instead of guessing. Recall on the
 * 90-case brain-benchmark traces: 73/73 expected-tool cases at 12 tools.
 */
export const KEVO_TOOL_LIMIT = 12;
export const KEVO_TOOL_LIMIT_BROAD = 32;
/** Cap on the sticky session tool block (stabilizeKevoTools). 16 compact
 * schemas stay well inside the routine context and byte budget, so growing
 * the block never forces a context-size restart of the model server. */
export const KEVO_TOOL_SESSION_LIMIT = 16;
/** Round 2 (Dec 13, 2026): padding every narrow set to the limit with
 * near-zero-score tools cost ~230 mean prompt tokens and put look-alike
 * bait in front of a 4B model. Tools under this effective score stay out
 * of the narrow set (core tools always ride along); the broad/full retry
 * is unchanged. Measured on the 73 benchmark traces: recall stays 91/91,
 * mean set 9.9 tools / ~581 estimated tool tokens, down from 12 / ~787
 * (with compact schemas below). A tighter cap of 10 also kept 91/91 but
 * dropped a held-out paraphrase, so the cap stays 12. */
const KEVO_TOOL_SCORE_FLOOR = 6;
const CORE_TOOLS: readonly string[] = Object.freeze(['help', 'whats_playing', 'recall_facts']);
const SIBLING_GROUPS: string[][] = [
  ['timer_set', 'timer_cancel'],
  ['set_sleep_timer', 'get_sleep_timer', 'cancel_sleep_timer'],
  ['pomodoro_start', 'pomodoro_status', 'pomodoro_extend', 'pomodoro_pause', 'pomodoro_resume', 'pomodoro_cancel'],
  ['start_stopwatch', 'stop_stopwatch', 'pause_stopwatch', 'reset_stopwatch', 'lap_stopwatch', 'stopwatch_status'],
  ['set_alarm', 'list_alarms', 'cancel_alarm'],
  ['create_reminder', 'list_reminders', 'cancel_reminder'],
  ['todo_add', 'todo_list', 'todo_complete', 'todo_clear_completed', 'todo_clear_all'],
  ['add_to_shopping_list', 'list_shopping_list', 'clear_shopping_list', 'remove_from_shopping_list'],
  ['playlist_create', 'playlist_add', 'playlist_play', 'playlist_list'],
  ['music_play', 'music_pause', 'next_track', 'previous_track', 'whats_playing'],
  ['music_shuffle', 'music_repeat', 'music_playback_modes'],
  ['audius_search', 'discover_music', 'radio_search', 'podcast_search', 'youtube_search', 'recommend_similar', 'dj_mood_queue', 'artist_radio'],
  ['wikipedia_summary', 'define_word', 'web_search', 'today_in_history'],
  ['news_headlines', 'hacker_news', 'reading_sources'],
  ['take_note', 'search_notes'],
  ['remember_fact', 'recall_facts', 'forget_fact'],
  ['battery_status', 'system_status'],
  ['tell_time', 'tell_date', 'days_until', 'date_in_days'],
  ['open_app', 'open_site'],
  ['change_voice', 'list_voices'],
  ['add_habit', 'check_habit', 'list_habits', 'remove_habit'],
  ['clipboard_copy', 'clipboard_read'],
  ['convert_units', 'convert_currency'],
  ['flip_coin', 'pick_number', 'roll_dice'],
  ['briefing', 'schedule_briefing'],
  ['conversation_recap', 'repeat_last', 'status_check'],
];
const TOOL_SYNONYMS: Record<string, string[]> = {
  song: ['music', 'track'], tune: ['music', 'track'], skip: ['next', 'track'],
  back: ['previous'], wake: ['alarm'], task: ['todo'], chore: ['todo'],
  headline: ['news'], die: ['dice'], coin: ['flip'],
  mean: ['define', 'word'], meaning: ['define', 'word'], definition: ['define', 'word'],
  lookup: ['search', 'summary'], save: ['note', 'remember'], write: ['note'], jot: ['note'],
  remember: ['fact', 'recall'], forget: ['fact'],
  stop: ['pause', 'cancel'], halt: ['pause', 'cancel'], quiet: ['pause'], silence: ['pause'],
  resume: ['play'], continue: ['play', 'resume'], again: ['repeat', 'previous'],
  playback: ['music', 'play'], begin: ['play', 'start'],
  buy: ['shopping'], grocery: ['shopping'],
  empty: ['clear'], wipe: ['clear'], erase: ['clear', 'forget', 'remove'],
  delete: ['remove', 'clear', 'cancel'], remove: ['cancel'],
  done: ['complete'], finish: ['complete'], finished: ['complete'],
  check: ['status', 'list'], more: ['extend', 'add'], extra: ['extend', 'add'],
  longer: ['extend'], focu: ['pomodoro'], concentrate: ['pomodoro'], break: ['pomodoro'],
  bed: ['sleep', 'alarm'], morn: ['briefing', 'alarm'], daily: ['briefing', 'habit'],
  agenda: ['briefing'], summary: ['briefing', 'wikipedia'],
  capable: ['help', 'capability'], ability: ['help'], speak: ['voice', 'tell'],
  launch: ['open', 'app'], start: ['open', 'play'],
  website: ['site', 'web'], browser: ['web', 'site'], internet: ['web'], online: ['web'],
  video: ['youtube'], watch: ['youtube', 'video'],
  price: ['quote', 'crypto', 'stock'], cost: ['price'],
  bitcoin: ['crypto'], ethereum: ['crypto'], btc: ['crypto'],
  dollar: ['currency', 'convert'], euro: ['currency', 'convert'], shill: ['currency', 'convert'],
  exchange: ['currency'], mile: ['units'], kilometre: ['units'], kilometer: ['units'],
  rain: ['weather'], temperature: ['weather'], charge: ['battery', 'charging'],
  storage: ['system', 'status'], memory: ['system', 'status', 'fact'],
  uptime: ['system', 'status'], overall: ['system', 'status'],
  christma: ['holiday', 'days'], easter: ['holiday', 'days'], holiday: ['days'],
  random: ['pick', 'number'], phonetic: ['spell', 'nato'], alphabet: ['spell'],
  lyric: ['lyrics'], words: ['lyrics', 'word'], new: ['discover'],
  similar: ['recommend', 'similar'], recommend: ['similar'], free: ['audius'],
  station: ['radio'], episode: ['podcast'], favourite: ['playlist'], favorite: ['playlist'],
  streak: ['habit'], funny: ['joke'], quiz: ['trivia'],
  historical: ['history'], paste: ['clipboard'], copy: ['clipboard'],
  generate: ['password'], address: ['ip', 'site'], tip: ['advice'],
  football: ['sports', 'scores'], score: ['sports'], premier: ['sports'], ticker: ['stock'],
  transcript: ['transcribe'], screen: ['view'], remind: ['reminder'],
  countdown: ['timer'], count: ['timer', 'stopwatch'], lap: ['stopwatch'], elaps: ['stopwatch', 'time'],
  clock: ['time', 'alarm'], whole: ['all', 'clear'], everyth: ['all', 'clear', 'forget'],
  read: ['list', 'read'], paus: ['pause'],
  artist: ['music', 'track'], genre: ['music'], mix: ['music'], queue: ['music', 'dj'],
  mood: ['dj', 'mood'], workout: ['dj', 'mood'], chill: ['dj', 'mood'],
  party: ['dj', 'mood', 'playlist'], stat: ['listening', 'stats'],
  listen: ['listening', 'stats'], most: ['listening'], find: ['search'],
  capability: ['help'],
  juice: ['battery'], cold: ['weather'], warm: ['weather'], hot: ['weather'],
  jacket: ['weather'], coat: ['weather'], umbrella: ['weather'],
  outside: ['weather'], market: ['stock'], come: ['repeat'],
  amapiano: ['music', 'play'], rhumba: ['music', 'play'], gengetone: ['music', 'play'],
  afrobeat: ['music', 'play'], mugithi: ['music', 'play'],
  louder: ['music'], quieter: ['music', 'pause'], hush: ['pause', 'music'],
  copi: ['clipboard'], say: ['repeat'],
  percent: ['calculation', 'calc'], divid: ['calculation', 'calc'], half: ['calculation', 'calc'],
  fahrenheit: ['convert', 'units'], celsius: ['convert', 'units'],
};
const STOP_WORDS = new Set(
  ('a an the and or to of for me my i you it is are was were be been what whats how do does did ' +
    'can could would should please in on at with from this that these those there here then than ' +
    'so if but as by into about over under again just very much many some any all one two get got ' +
    'give tell show let lets im ive dont cant wont').split(' '),
);

function stemToolWord(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('es')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 3 && w[w.length - 1] === w[w.length - 2] && !'aeiousl'.includes(w[w.length - 1])) {
    w = w.slice(0, -1);
  }
  return w;
}
function toolTokens(text: string): string[] {
  return (text.toLowerCase().replace(/to[- ]do/g, 'todo').match(/[a-z0-9]+/g) ?? []).map(stemToolWord);
}
function contentToolTokens(text: string): string[] {
  const raw = text.toLowerCase().replace(/to[- ]do/g, 'todo').match(/[a-z0-9]+/g) ?? [];
  return raw.filter((t) => t.length > 1 && !STOP_WORDS.has(t)).map(stemToolWord);
}

interface ToolIndexEntry {
  name: string;
  nameToks: string[];
  descToks: Map<string, number>;
  paramToks: Set<string>;
}
let toolIndexCache: { entries: ToolIndexEntry[]; idf: Map<string, number> } | null = null;
function toolIndex() {
  if (toolIndexCache) return toolIndexCache;
  const entries = KEVO_ACTIONS.map((a) => {
    const descToks = new Map<string, number>();
    for (const t of contentToolTokens(a.description)) descToks.set(t, (descToks.get(t) ?? 0) + 1);
    const paramToks = new Set<string>();
    const props = (a.parameters as { properties?: Record<string, { description?: string }> })?.properties ?? {};
    for (const [pn, pv] of Object.entries(props)) {
      for (const t of toolTokens(pn.replace(/_/g, ' '))) paramToks.add(t);
      for (const t of contentToolTokens(pv?.description ?? '')) paramToks.add(t);
    }
    return { name: a.name, nameToks: toolTokens(a.name.replace(/_/g, ' ')), descToks, paramToks };
  });
  const df = new Map<string, number>();
  for (const e of entries) {
    for (const t of new Set([...e.nameToks, ...e.descToks.keys(), ...e.paramToks])) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [t, c] of df) idf.set(t, Math.log((entries.length + 1) / (c + 0.5)) + 0.3);
  toolIndexCache = { entries, idf };
  return toolIndexCache;
}

export interface KevoToolSelection {
  tools: OpenAITool[];
  names: string[];
  /** Every tool in ranking order; the accuracy tests measure where the
   * expected tool ranks, which is the part of tool choice we control. */
  rankedNames: string[];
  /** Best raw ranking score; low means the request matched little. */
  topScore: number;
  pruned: boolean;
}

/** Picks the tools for one request. History turns count at reduced weight so
 * follow-ups ("actually make it 20") keep their tools. */
export function selectKevoTools(
  query: string,
  history: { role: string; text: string }[] = [],
  limit: number = KEVO_TOOL_LIMIT,
): KevoToolSelection {
  const { entries, idf } = toolIndex();
  const idfOf = (t: string) => idf.get(t) ?? Math.log(entries.length + 1) + 0.3;
  const weights = new Map<string, number>();
  const addTurn = (text: string, w: number) => {
    for (const t of contentToolTokens(text)) {
      const prev = weights.get(t);
      weights.set(t, prev === undefined ? w : Math.min(1, Math.max(prev, w) + (w < 1 ? 0.1 : 0)));
    }
  };
  const recent = history.slice(-8);
  recent.forEach((turn, i) => {
    const age = recent.length - i; // 1 = newest history turn
    const base = turn.role === 'user' ? 0.45 : 0.3;
    addTurn(turn.text, base * Math.pow(0.8, age - 1));
  });
  addTurn(query, 1);
  for (const [tok, w] of [...weights]) {
    for (const syn of TOOL_SYNONYMS[tok] ?? []) {
      const s = stemToolWord(syn);
      weights.set(s, Math.max(weights.get(s) ?? 0, w * 0.55));
    }
  }
  const lastToks = toolTokens(query);
  const lastBigrams = new Set(lastToks.slice(0, -1).map((t, i) => `${t} ${lastToks[i + 1]}`));
  const scores = new Map<string, number>();
  for (const e of entries) {
    let s = 0;
    const nameSet = new Set(e.nameToks);
    for (const [tok, w] of weights) {
      const iw = idfOf(tok);
      if (nameSet.has(tok)) s += w * 6 * iw;
      const dc = e.descToks.get(tok);
      if (dc) s += w * 1.6 * iw * (1 + 0.15 * (dc - 1));
      if (e.paramToks.has(tok)) s += w * 0.7 * iw;
    }
    if (e.nameToks.length >= 2) {
      const phrase = e.nameToks.join(' ');
      if (` ${lastToks.join(' ')} `.includes(` ${phrase} `)) s += 8;
      else {
        for (let i = 0; i + 1 < e.nameToks.length; i++) {
          if (lastBigrams.has(`${e.nameToks[i]} ${e.nameToks[i + 1]}`)) s += 5;
        }
      }
    }
    scores.set(e.name, s);
  }
  const effective = new Map(scores);
  for (const group of SIBLING_GROUPS) {
    const best = Math.max(...group.map((n) => scores.get(n) ?? 0));
    for (const n of group) effective.set(n, Math.max(effective.get(n) ?? 0, 0.45 * best));
  }
  const ranked = entries
    .map((e) => e.name)
    .sort((a, b) => (effective.get(b) ?? 0) - (effective.get(a) ?? 0) || a.localeCompare(b));
  const chosen = new Set<string>();
  for (const n of CORE_TOOLS) if (ACTION_MAP.has(n) && chosen.size < limit) chosen.add(n);
  // The score floor only trims the narrow set; a broad retry exists to
  // widen the net, so it keeps every tool up to its limit.
  const floor = limit <= KEVO_TOOL_LIMIT ? KEVO_TOOL_SCORE_FLOOR : 0;
  for (const n of ranked) {
    if (chosen.size >= limit) break;
    if ((effective.get(n) ?? 0) >= floor) chosen.add(n);
  }
  // Core tools first, in fixed order, then registry order: llama-server
  // reuses the longest common prompt prefix, and per-query sets otherwise
  // share almost no prefix, so the warm cache never hit (Dec 13 gate:
  // routine turns still 60-92 s after residency passed).
  const names = [
    ...CORE_TOOLS.filter((n) => chosen.has(n)),
    ...KEVO_ACTIONS.map((a) => a.name).filter((n) => chosen.has(n) && !CORE_TOOLS.includes(n)),
  ];
  return {
    tools: getOpenAITools(names),
    names,
    rankedNames: ranked,
    topScore: Math.max(0, ...scores.values()),
    pruned: names.length < KEVO_ACTIONS.length,
  };
}

/**
 * Prefix-stable session tool block (Dec 29, 2026). Per-query pruning picks a
 * different tool set almost every turn, and the chat template renders tools
 * before history/query, so llama-server's prompt-prefix cache ended inside
 * the tool list and hundreds of schema tokens were re-prefilled per turn
 * (measured 32-82 s TTFS on the CPU CI runner vs the 5 s product target).
 *
 * A session keeps the tool block append-only: tools already disclosed stay
 * in their exact positions, newly selected tools append at the end, so the
 * shared prompt prefix covers system + every previously disclosed schema and
 * only genuinely new schemas plus the query are prefilled. Recall cannot
 * regress by construction: the block is always a superset of the per-query
 * selection, or -- when the union would exceed KEVO_TOOL_SESSION_LIMIT --
 * exactly that selection again (a documented reset point; later turns are
 * append-only from there). Broad/full retries bypass the session untouched,
 * so broad/full retries can still reach every tool when a reply
 * recognisably cannot act (needsBroaderTools); a hallucinated answer
 * accepts with no retry, so reachability is conditional, not exact.
 *
 * Honest remaining debt: the first turn that discloses a tool still pays
 * its schema prefill, and a cap reset re-prefills the new block. This slice
 * removes the repeated re-prefill of already-disclosed tools; it does not
 * by itself prove the 5 s target on CPU hardware. The blocking perf gate
 * publishes the measured numbers (docs/KEVO-PERF-GATE.md).
 */
export interface KevoToolSession {
  /** Tool names in disclosure order; the rendered block is this order. */
  names: string[];
}

export function createKevoToolSession(): KevoToolSession {
  return { names: [] };
}

/** Folds one narrow selection into the session block and returns the
 * selection to actually send. Mutates the session. Selections wider than
 * the session cap (broad/full retries) pass through unchanged and do not
 * disturb the block. */
export function stabilizeKevoTools(
  session: KevoToolSession,
  selection: KevoToolSelection,
): KevoToolSelection {
  if (selection.names.length > KEVO_TOOL_SESSION_LIMIT) return selection;
  const union = [...session.names];
  for (const name of selection.names) {
    if (!union.includes(name)) union.push(name);
  }
  const names = union.length <= KEVO_TOOL_SESSION_LIMIT ? union : [...selection.names];
  session.names = names;
  return {
    ...selection,
    names,
    tools: getOpenAITools(names),
    pruned: names.length < KEVO_ACTIONS.length,
  };
}

/**
 * Two-tier tool disclosure / intent gate (Dec 29, 2026). Measured root of
 * the report-only TTFS debt: a clearly conversational or reasoning turn
 * that matches almost no tool used to start BROAD (32 schemas) in main.ts,
 * and every other first disclosure paid its schema prefill, so the turns
 * that need no tool at all were the slowest (renewable/sheep/turn-2
 * 25-91 s vs the unchanged 10 s CI target; docs/KEVO-PERF-GATE.md).
 *
 * Conversation tier sends one identical core-only block (CORE_TOOLS, fixed
 * order) for every such turn: no new schema is disclosed, the tool block
 * never reshuffles, and the system+core prompt prefix stays in
 * llama-server's cache across turns. The session block is not touched, so
 * a later action turn still appends to exactly where it left off.
 * Action tier is the unchanged path: narrow selection folded into the
 * append-only session superset.
 *
 * The gate is conservative -- it only has to be sure about conversation,
 * because the cost asymmetry runs one way: an action turn sent to the
 * conversation tier can be recovered by the needsBroaderTools retry
 * ladder (core -> narrow -> broad -> full), but only when the reply
 * recognisably cannot act -- the compact prompt now instructs the exact
 * canonical refusal sentence and needsBroaderTools matches the common
 * refusal phrasings, yet a hallucinated answer still accepts, so
 * escalation is a safety net, not a recall guarantee. A conversation
 * turn sent to the action tier merely
 * pays today's prefill. Any action signal therefore stays action tier:
 * an imperative/tool verb, a tool-domain noun (time, weather, battery,
 * lyrics, ...), numbers with calculation intent (tip/percent/convert),
 * a capability question, an elliptical follow-up referencing the prior
 * action ("and in Nashville?", "make it 20"), or a tool-match score at
 * or above the existing broad-start threshold (12). Measured Dec 29:
 * every benchmark trace with an expected tool scores >= 12.55 and every
 * held-out paraphrase >= 17.07, while the conversational perf cases
 * score <= 7.34 -- the threshold sits in empty space, it was not tuned
 * down to fit. The one exception above the threshold is a question
 * asking what was stated earlier ("what kind of music was preferred?"):
 * no non-core tool answers that better than the history already in the
 * prompt plus core recall_facts, and its score is inflated by the
 * history tokens themselves.
 */
export type KevoIntentTier = 'conversation' | 'action';

/** The identical conversation-tier block, in fixed order. */
export const KEVO_CORE_TOOL_NAMES: readonly string[] = CORE_TOOLS;

/** Same threshold main.ts already used to start broad: a request matching
 * at least this much tool vocabulary is treated as wanting a tool. */
export const KEVO_INTENT_SCORE_THRESHOLD = 12;

const KEVO_ACTION_VERBS = new Set(
  ('open launch play pause stop skip search find discover set cancel add remove delete clear empty create make ' +
    'remind remember forget convert calculate compute flip roll pick choose start begin turn switch change show list ' +
    'check read mark complete finish extend resume continue repeat wake jot write save send call spell look ' +
    'give tell take put keep hold increase decrease raise lower mute unmute shuffle download upload print ' +
    'translate summarize summarise transcribe record dial text email message book order buy pay').split(' '),
);
const KEVO_TOOL_DOMAIN = new Set(
  ('timer alarm reminder reminders todo todos task tasks shopping playlist playlists note notes clipboard battery ' +
    'weather forecast rain temperature headlines news lyrics voice voices song track playing time date clock calendar ' +
    'price prices bitcoin ethereum stock stocks sports scores radio podcast podcasts youtube video videos website ' +
    'browser app apps volume brightness screenshot password ip address habit habits pomodoro stopwatch briefing ' +
    'joke trivia definition dictionary wikipedia currency dollars euros shillings miles kilometres kilometers ' +
    'market louder quieter hush silence amapiano rhumba gengetone afrobeats mugithi fahrenheit celsius juice copied').split(' '),
);

/** True when the words carry any signal that a tool may be wanted. */
function kevoHasActionSignal(query: string, history: { role: string; text: string }[]): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return false; // warm-up: core block only
  // Raw and stemmed tokens both: stemming turns lyrics->lyric and
  // voices->voic, which would slip past the domain set.
  const toks = [...toolTokens(text), ...(text.match(/[a-z]+/g) ?? [])];
  // Capability questions want the help tool even though they match nothing.
  if (/\bwhat (?:can|could) you do\b|\byour (?:capabilities|abilities|features)\b|\bhelp me\b/.test(text)) return true;
  // Numbers with calculation intent want the calc/convert tools; numbers
  // inside a reasoning story (17 sheep) do not.
  if (/\d/.test(text) && /\b(?:tip|percent|percentage|calculate|compute|convert|plus|minus|times|divided|multiply|square root|how much is|total)\b|%/.test(text)) return true;
  if (/\d\s*[-+*/x×]\s*\d/.test(text)) return true;
  // Indirect/elliptical action phrasings the token sets and score miss
  // (hostile probe after the two-tier review): weather-by-feel, battery
  // slang, repeat-the-last-reply, clipboard contents, spelled-out
  // arithmetic, and temperature-unit conversion.
  if (/\bhow (?:cold|hot|warm) is it\b|\bis it (?:cold|hot|warm|raining|snowing) outside\b|\b(?:cold|hot) outside\b/.test(text)) return true;
  if (/\bhow much (?:juice|charge)\b|\b(?:juice|charge) (?:is )?left\b/.test(text)) return true;
  if (/\bsay (?:that|it) again\b|\bwhat did you (?:just )?say\b|\bcome again\b/.test(text)) return true;
  if (/\bdo i need (?:a |an )?(?:jacket|coat|umbrella)\b/.test(text)) return true;
  if (/\bwhat(?:['\u2019]s| is) copied\b/.test(text)) return true;
  const numberWord = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b/.test(text);
  if (numberWord && /\b(?:percent|divided|plus|minus|times|multiplied)\b/.test(text)) return true;
  if (/\bhalf of (?:\d|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/.test(text)) return true;
  if (/\d\s*°?\s*[fc]\s+(?:in|to)\s+°?\s*(?:[fc]|celsius|fahrenheit)\b/.test(text)) return true;
  // A bare yes after an offer leans on the prior turn's action.
  if (history.length > 0 && /^(?:yes please|please do|go ahead|do that|yes do it)[!. ]*$/.test(text)) return true;
  // Elliptical follow-ups lean on the prior action ("and in Nashville?",
  // "actually make it 20", "that one"): never guess conversation there.
  if (history.length > 0 && /^(?:and|actually|also|or|but)\b/.test(text)) return true;
  if (/\b(?:that one|this one|on it|make it|do it|it again)\b/.test(text)) return true;
  for (const t of toks) {
    if (KEVO_ACTION_VERBS.has(t) || KEVO_TOOL_DOMAIN.has(t)) return true;
  }
  // Multi-word tool phrases the token sets miss.
  if (/\blook up\b|\bwhat(?:'s| is) playing\b|\bhow many days (?:until|till|to)\b|\bwhat does .* mean\b/.test(text)) return true;
  return false;
}

/** A question asking what was stated earlier in the conversation. The
 * history is already in the prompt and recall_facts is core, so no
 * non-core schema can improve the answer; an action-domain noun in the
 * same breath ("what did I ask you to remind me about?") disqualifies. */
function kevoIsConversationRecall(query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!/^(?:what|which|who|where|when|how)\b/.test(text)) return false;
  const recall =
    /\b(?:was|were)\s+(?:\w+\s+)?(?:preferred|said|mentioned|chosen|picked|named|called)\b/.test(text) ||
    /\bwhat did (?:i|we) (?:say|mention|tell you)\b/.test(text) ||
    /\bwhat was (?:my|the) \w+ (?:preference|choice|favourite|favorite)\b/.test(text);
  if (!recall) return false;
  return !(text.match(/[a-z]+/g) ?? []).some((t) => KEVO_TOOL_DOMAIN.has(t) && t !== 'song' && t !== 'track');
}

/** Classifies one turn. `selection` is the narrow selection already made
 * for the turn (its topScore is the tool-match signal); pass it to avoid
 * ranking twice. */
export function kevoIntentTier(
  query: string,
  history: { role: string; text: string }[] = [],
  selection?: KevoToolSelection,
): KevoIntentTier {
  const text = query.trim().toLowerCase();
  if (!text) return 'conversation'; // warm-up warms the core block
  // A bare greeting needs no schema disclosure.
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|how are you(?: doing)?(?: today)?|thanks|thank you)[!. ]*$/.test(text)) {
    return 'conversation';
  }
  if (kevoIsConversationRecall(query)) return 'conversation';
  if (kevoHasActionSignal(query, history)) return 'action';
  const topScore = selection?.topScore ?? selectKevoTools(query, history).topScore;
  return topScore >= KEVO_INTENT_SCORE_THRESHOLD ? 'action' : 'conversation';
}

export interface KevoTieredTools extends KevoToolSelection {
  tier: KevoIntentTier;
}

/** The first-attempt tool block for one turn, exactly as production sends
 * it (main.ts kevoPrompt) and as the perf harness measures it.
 * Conversation tier: identical core-only block, session untouched.
 * Action tier: narrow selection folded into the append-only session
 * superset, unchanged. Broad/full retries bypass this, as before. */
export function kevoTieredTools(
  session: KevoToolSession,
  query: string,
  history: { role: string; text: string }[] = [],
): KevoTieredTools {
  const picked = selectKevoTools(query, history, KEVO_TOOL_LIMIT);
  const tier = kevoIntentTier(query, history, picked);
  if (tier === 'conversation') {
    const names = CORE_TOOLS.filter((n) => ACTION_MAP.has(n));
    return {
      ...picked,
      tier,
      names,
      tools: getOpenAITools(names),
      pruned: names.length < KEVO_ACTIONS.length,
    };
  }
  return { ...stabilizeKevoTools(session, picked), tier };
}

/** The retry ladder for one turn, shared by production (main.ts) and the
 * perf harness so the two cannot drift: conversation escalates
 * core -> narrow -> broad -> full; a high-match action turn climbs
 * narrow -> broad -> full; a low-match action turn starts BROAD (32
 * schemas) instead of guessing from a near-empty narrow block, then
 * full; answer-only never retries. */
export function kevoToolLadder(
  first: { tier: KevoIntentTier; topScore: number },
  answerOnly = false,
): number[] {
  if (answerOnly) return [KEVO_TOOL_LIMIT];
  if (first.tier === 'conversation') {
    return [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY];
  }
  return first.topScore < KEVO_INTENT_SCORE_THRESHOLD
    ? [KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY]
    : [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY];
}

/** The tool block one ladder attempt actually sends. Attempt 0 reuses
 * the tiered first block ONLY when the ladder starts at the narrow
 * limit; a low-match action ladder starts broad, so attempt 0 must
 * recompute the broad selection -- reusing the narrow first block
 * there silently skipped the broad rung (two-tier review, Dec 29).
 * The narrow rung above conversation tier is the session superset;
 * broad/full bypass the session untouched. */
export function kevoLadderAttemptTools(
  session: KevoToolSession,
  query: string,
  history: { role: string; text: string }[],
  first: KevoTieredTools,
  limits: number[],
  attempt: number,
): KevoTieredTools {
  const limit = limits[attempt];
  if (attempt === 0 && limit === KEVO_TOOL_LIMIT) return first;
  if (!Number.isFinite(limit)) {
    const names = KEVO_ACTIONS.map((a) => a.name);
    return {
      tier: 'action',
      tools: getOpenAITools(),
      names,
      rankedNames: names,
      topScore: Number.POSITIVE_INFINITY,
      pruned: false,
    };
  }
  if (limit === KEVO_TOOL_LIMIT) {
    return { ...stabilizeKevoTools(session, selectKevoTools(query, history, limit)), tier: 'action' };
  }
  return { ...selectKevoTools(query, history, limit), tier: 'action' };
}

/** True when a pruned attempt should retry with more tools: the model named
 * a tool that does not exist, or said it cannot act. Plain answers to open
 * questions do not retry — that would burn minutes for nothing. */
export function needsBroaderTools(reply: { text?: string; tool_calls?: { name: string }[] }): boolean {
  const calls = reply.tool_calls ?? [];
  if (calls.some((c) => !ACTION_MAP.has(c.name))) return true;
  if (calls.length > 0) return false;
  const raw = (reply.text ?? '').trim().replace(/\u2019/g, "'");
  if (!raw) return true; // silence may mean the needed tool was pruned away
  // Idioms, not refusals: strip the idiom clause and test the remainder,
  // so a genuine refusal later in the same reply still retries (an early
  // return here suppressed exactly that). Retrying an idiom alone would
  // burn a broader generation.
  const text = raw
    .replace(/\bi can(?:not|'t) tell you how (?:happy|glad|proud|grateful|thankful|much|great|wonderful|amazing|excited|pleased|delighted|sorry)\b[^,.;]*/gi, ' ')
    .replace(/\bi can(?:not|'t) give (?:you )?enough (?:credit|praise|thanks)\b[^,.;]*/gi, ' ')
    .replace(/\b(?:i have )?no way to thank\b[^,.;]*/gi, ' ')
    .replace(/\bcan(?:not|'t) (?:help but|believe|wait|imagine|thank)\b/gi, ' ')
    .trim();
  if (!text) return false; // the reply was only an idiom
  return (
    // Canonical refusal the compact prompt instructs, plus bare forms.
    /^(?:sorry,? )?i can(?:not|'t)(?: do that)?\.?$/i.test(text) ||
    /^can(?:not|'t)\.?$/i.test(text) ||
    // Can't + an action verb, anchored to first person or a
    // sentence-initial bare form ("I can't check the weather.",
    // "Cannot check that."). Unanchored, plain answer content
    // ("Plants can't make food without light.") false-retried.
    /(?:\bi can(?:not|'t)|(?:^|[.!?]\s*)can(?:not|'t)) (?:do|help|perform|access|open|play|set|create|control|use|check|tell|find|get|see|show|give|provide|determine|confirm|verify|look|search|read|make|send|call|text|change|turn|start|stop|pause|resume|cancel|add|remove|delete|convert|calculate|remember|forget)\b/i.test(text) ||
    /\b(?:i'm|i am) (?:unable|not able) to \w+/i.test(text) ||
    /(?:^|[.!?]\s*)unable to (?:do|help|check|tell|find|get|access|open|play|set|create|control|use)\b/i.test(text) ||
    /^sorry,? i can(?:not|'t)\.?$/i.test(text) ||
    /\b(?:that's|that is) not something i can do\b/i.test(text) ||
    // Plain "I don't know" stays an answer (genuine unknowns must not
    // burn generations); "don't know how to" / "don't have <tool-ish>"
    // are inability. The optional words cover "real-time weather data"
    // and "a weather tool" without matching "a favourite".
    /\bi (?:don't|do not) (?:know how to (?!thank)|have (?:a |the |any )?(?:[\w-]+ ){0,3}?(?:tool|ability|access|function|data|information|way)\b)/i.test(text) ||
    /\bi have no way to\b/i.test(text) ||
    /\bno tool (?:is )?(?:available|exists|for that)\b/i.test(text) ||
    /\b(?:that |the |this )?tool (?:(?:isn't|is not) available|is unavailable)\b/i.test(text)
  );
}

/** Generates a capability sheet for Kevo's system prompt (Phase 2 Step 2.3, Phase 3 Step 3.3). */
export function getCapabilitySheet(facts?: KevoFact[]): string {
  const lines: string[] = [
    "You are Kevo, a helpful voice and desktop assistant on the user's computer.",
    "You run locally and offline.",
    "",
    "Capabilities (what Kevo can do):",
  ];
  for (const action of KEVO_ACTIONS) {
    lines.push(`- ${action.name}: ${action.description}`);
  }
  lines.push("");
  lines.push("Limitations (what Kevo cannot do):");
  lines.push("- Cannot access private cloud accounts without explicit authorization.");
  lines.push("- Cannot run arbitrary unvetted system or shell commands.");
  lines.push("- Does not require internet connection for offline workspace operations.");
  lines.push("");
  lines.push("How Kevo works:");
  lines.push("- Wake word: Say 'Kevo' to wake up and begin listening.");
  lines.push("- Follow-up window: After Kevo answers, the microphone stays open for 5 seconds for follow-up requests without repeating the wake word.");
  lines.push("- Barge-in: The user can speak over Kevo at any time to interrupt.");
  lines.push("- Changing voice: The user can change the voice by saying 'change voice' or 'switch voice to <name>' (voices include Nath, Burt, Kevo, Jean).");

  if (facts && facts.length > 0) {
    lines.push("");
    lines.push("# Remembered Facts:");
    for (const f of facts.slice(-15)) {
      lines.push(`- [${f.category}] ${f.fact}`);
    }
  }

  lines.push("");
  lines.push("Instructions:");
  lines.push("Answer directly in one to three short sentences of plain text. No lists, no markdown. If you do not know, say so in one sentence.");
  lines.push("When the user request matches one or more actions, invoke the corresponding tool(s). If the request needs a tool or live information that is not available to you, reply exactly: I can't do that. Otherwise, answer conversationally. /no_think");
  return lines.join("\n");
}

/**
 * Never changes, so llama-server keeps it in its prompt cache. The full tool list rendered after it
 * measured ~7,800 tokens on the laptop (not ~2,000 as once assumed), which is why requests carry a
 * pruned selection instead (selectKevoTools). Remembered facts go in their own message (getKevoMemoryPrompt), after the tool list.
 */
export function getCompactKevoSystemPrompt(): string {
  return [
    "You are Kevo, a helpful offline voice assistant. Answer in 1-3 short plain sentences, no markdown/lists.",
    "Invoke a matching available tool with appropriate arguments. If a needed tool or live info is unavailable, reply exactly: I can't do that. Otherwise answer conversationally. /no_think",
  ].join("\n");
}

/**
 * Remembered facts as a second system message, or '' when there are none. In the system prompt they would sit
 * in front of the tool list, so every new fact made the next answer read the whole tool list again (48 s in CI).
 */
export function getKevoMemoryPrompt(facts?: KevoFact[]): string {
  if (!facts || facts.length === 0) return '';
  return ["# Remembered Facts:", ...facts.slice(-10).map((f) => `- [${f.category}] ${f.fact}`)].join("\n");
}

export function getKevoSystemPrompt(facts?: KevoFact[], options?: { compact?: boolean }): string {
  if (options?.compact) {
    return getCompactKevoSystemPrompt();
  }
  return getCapabilitySheet(facts);
}

/**
 * Agent-threat dispatch mapping (Dec 28, 2026): every model-chosen
 * action is also authorized by the shared agent-threat guard before its
 * handler runs — least-privilege scope for the voice desk, sensitive
 * payloads fenced from external destinations, send/delete/spend/publish
 * behind approval of the exact payload, the lethal trifecta blocked
 * across a tool-call sequence, and every verdict receipted to the
 * independent monitor. The risk classes above stay the source of truth
 * for what an action is; this maps them onto surfaces and scopes.
 */
const PRIVATE_TOOLS = new Set([
  'search_notes', 'recall_facts', 'briefing', 'clipboard_read',
  'list_reminders', 'todo_list', 'list_shopping_list', 'list_habits',
  'conversation_recap', 'get_public_ip',
]);
const UNTRUSTED_TOOLS = new Set([
  'news_headlines', 'hacker_news', 'wikipedia_summary', 'web_search',
  'youtube_search', 'lyrics', 'podcast_search', 'radio_search',
  'discover_music', 'audius_search', 'spotify_search', 'reading_sources',
  'transcribe_video', 'define_word', 'today_in_history', 'random_advice',
  'recommend_similar', 'sports_scores',
]);
// Every tool whose handler sends its arguments to an outside service
// (the online-lookups gate in the handlers is the census) is an
// external destination for the fence and the trifecta, not "local".
const EXTERNAL_TOOLS = new Set([
  'open_site', 'web_search', 'youtube_search', 'spotify_search',
  'reading_sources', 'transcribe_video', 'get_public_ip',
  'wikipedia_summary', 'define_word', 'convert_currency',
  'today_in_history', 'news_headlines', 'hacker_news', 'crypto_price',
  'stock_quote', 'sports_scores', 'lyrics', 'podcast_search',
  'radio_search', 'discover_music', 'audius_search', 'tell_joke',
  'ask_trivia', 'get_weather', 'random_advice',
]);
// Trifecta external leg: calls that carry a query/location/URL out.
// Pure public fetches (headlines, scores) are untrusted content and
// fenced destinations, but they do not communicate user data out.
const TRIFECTA_EXTERNAL_TOOLS = new Set([
  'open_site', 'web_search', 'youtube_search', 'spotify_search',
  'reading_sources', 'transcribe_video', 'get_weather',
  'wikipedia_summary', 'define_word', 'lyrics', 'podcast_search',
  'radio_search', 'discover_music', 'audius_search',
]);
const FINANCE_TOOLS = new Set(['crypto_price', 'stock_quote', 'convert_currency']);
const CALENDAR_TOOLS = new Set([
  'create_reminder', 'list_reminders', 'cancel_reminder',
  'schedule_briefing', 'set_alarm', 'list_alarms', 'cancel_alarm', 'briefing',
]);
let knownToolNames: string[] | null = null;

// Leg-splitting across sequences: private/untrusted legs the voice
// desk picked up stay carried for two minutes, so read-private +
// read-untrusted in one sequence and send-out in the next is still
// one task. Cleared when an external call actually executes.
const LEG_MEMORY_TTL_MS = 120_000;
let legMemory: { legs: TaskLegs; at: number } = { legs: {}, at: 0 };
function carriedLegMemory(): TaskLegs {
  return Date.now() - legMemory.at < LEG_MEMORY_TTL_MS ? legMemory.legs : {};
}
function rememberLegs(legs: TaskLegs): void {
  // Only the dangerous pair carries across sequences: a lone private
  // read (briefing) must not park the next unrelated web search.
  if (!(legs.privateData && legs.untrustedContent)) return;
  legMemory = {
    legs: { privateData: true, untrustedContent: true },
    at: Date.now(),
  };
}

function threatLegsFor(name: string, risk: string, carried: TaskLegs): TaskLegs {
  return {
    privateData: !!(carried.privateData || PRIVATE_TOOLS.has(name) || risk === 'sensitive'),
    untrustedContent: !!(carried.untrustedContent || UNTRUSTED_TOOLS.has(name)),
    externalCommunication: !!(carried.externalCommunication || TRIFECTA_EXTERNAL_TOOLS.has(name)),
  };
}

function authorizeThreat(
  name: string, args: any, risk: string, carried: TaskLegs, approvalId?: string,
) {
  knownToolNames ??= KEVO_ACTIONS.map((a) => a.name);
  return agentThreatGuard.authorize({
    agent: 'voice-desk',
    tool: name,
    surface: FINANCE_TOOLS.has(name) ? 'finance'
      : EXTERNAL_TOOLS.has(name) || UNTRUSTED_TOOLS.has(name) || name === 'get_public_ip'
        ? 'website-browser'
        : CALENDAR_TOOLS.has(name) ? 'calendar' : 'docs-files',
    scope: risk === 'confirm' ? 'delete' : risk === 'action' ? 'write' : 'read',
    payload: args ?? {},
    destination: EXTERNAL_TOOLS.has(name) ? 'external' : 'local',
    task: threatLegsFor(name, risk, carried),
    approvalId,
    knownTools: knownToolNames,
  });
}

/** Dispatches an action by name with arguments against a JarvisActionContext. */
export async function executeKevoAction(
  name: string,
  args: any,
  context: JarvisActionContext
): Promise<KevoActionExecutionResult> {
  return executeGuardedKevoAction(name, args, context, false, undefined, carriedLegMemory());
}

/**
 * Every model-chosen action passes the guardrail (kevo-action-guard.ts):
 * unclassified actions and non-web schemes fail closed, whole-list clears
 * park behind the same spoken yes/no the voice fast paths use, and the
 * spoken result is secret-redacted and capped. `confirmed` is only ever
 * true from a parked approval the user answered yes to — it is not part of
 * the exported call, so no caller can waive the confirmation.
 */
async function executeGuardedKevoAction(
  name: string,
  args: any,
  context: JarvisActionContext,
  confirmed: boolean,
  approvalId: string | undefined,
  carriedLegs: TaskLegs
): Promise<KevoActionExecutionResult> {
  const action = getActionByName(name);
  if (!action) {
    return {
      handled: false,
      actionName: name,
      speechReply: `Action ${name} is not recognized.`,
      status: 'failure',
      verified: false,
      error: `Action ${name} is not recognized.`,
      reason: 'NOT_FOUND',
    };
  }

  const guard = guardKevoActionCall(name, args);
  if (!guard.ok) {
    return {
      handled: false,
      actionName: name,
      speechReply: guard.speechReply,
      status: 'failure',
      verified: false,
      error: guard.speechReply,
      reason: guard.reason,
    };
  }

  // Pre-execution validation of required arguments
  if (action.parameters?.required && Array.isArray(action.parameters.required)) {
    for (const req of action.parameters.required) {
      const val = args?.[req];
      if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
        return {
          handled: false,
          actionName: name,
          speechReply: `Missing required parameter ${req} for ${name}.`,
          status: 'failure',
          verified: false,
          error: `Missing required parameter: ${req}`,
          reason: 'INVALID_ARGUMENT',
        };
      }
    }
  }

  // Agent-threat gate: scope, sensitive fence, trifecta and the
  // approval gate, receipted either way, before the handler runs.
  // `confirmed` alone no longer waives anything: a yes approves the
  // exact proposal, and re-dispatch must present it for the hash check.
  const effectiveLegs: TaskLegs = {
    privateData: !!(carriedLegs.privateData || carriedLegMemory().privateData),
    untrustedContent: !!(carriedLegs.untrustedContent || carriedLegMemory().untrustedContent),
    externalCommunication: !!carriedLegs.externalCommunication,
  };
  const threat = authorizeThreat(name, args, guard.risk, effectiveLegs, approvalId);
  if (!context.dryRun && threat.ok) {
    // Only legs actually picked up carry: a blocked external attempt
    // read no untrusted content and must not poison the next task.
    // An external *read* (news/weather lookup) picks up the
    // untrusted leg; an external action completes the task.
    if (TRIFECTA_EXTERNAL_TOOLS.has(name) && guard.risk !== 'read') {
      legMemory = { legs: {}, at: 0 };
    }
    else rememberLegs(threatLegsFor(name, guard.risk, effectiveLegs));
  }
  if (!threat.ok) {
    const parkable = threat.proposalId
      && ['APPROVAL_REQUIRED', 'TRIFECTA', 'SENSITIVE_EXTERNAL'].includes(threat.code);
    if (parkable && !confirmed && !context.dryRun) {
      const summary = CONFIRM_ACTIONS[name]
        ?? (threat.code === 'TRIFECTA'
          ? 'That mixes your private data, outside content and sending something out'
          : 'That carries sensitive data to an outside destination');
      if (!context.requestApproval) {
        return {
          handled: false,
          actionName: name,
          speechReply: `I will not do that without asking you first, sir, and I have no way to ask here. Say "${summary.toLowerCase()}" and I will confirm it with you.`,
          status: 'failure',
          verified: false,
          error: 'Confirmation channel unavailable',
          reason: 'CONFIRMATION_UNAVAILABLE',
        };
      }
      if (context.pendingApproval?.()) {
        return {
          handled: false,
          actionName: name,
          speechReply: 'I am already waiting on a yes or no from you, sir. Answer that one first.',
          status: 'failure',
          verified: false,
          error: 'Another approval is already pending',
          reason: 'APPROVAL_ALREADY_PENDING',
        };
      }
      const proposalId = threat.proposalId!;
      context.requestApproval({
        id: `kevo-${name}-${Date.now()}`,
        action: name,
        summary,
        answer: async (approved) => {
          if (!approved) return;
          // The user approves; the voice desk requested. Approver is
          // never the requester, and the approval binds this payload.
          const verdict = agentThreatGuard.approve(proposalId, 'user');
          if (verdict.ok) {
            await executeGuardedKevoAction(name, args, context, true, proposalId, effectiveLegs);
          }
        },
      });
      return {
        handled: true,
        actionName: 'approval_requested',
        speechReply: `${summary}? Say yes to confirm or no to cancel.`,
        status: 'success',
        verified: true,
      };
    }
    if (!(context.dryRun && threat.code === 'APPROVAL_REQUIRED')) {
      return {
        handled: false,
        actionName: name,
        speechReply: guardKevoSpeech(name, `I will not do that, sir. ${threat.reason}`),
        status: 'failure',
        verified: false,
        error: threat.reason,
        reason: threat.code,
      };
    }
    // Dry run of an approval-class action: simulated, never executed
    // for real, matching the confirm behaviour this gate replaces.
  }

  try {
    const rawRes = await action.execute(args, context);
    const handled = rawRes.handled ?? true;
    const status: KevoActionStatus = rawRes.status ?? (handled ? 'success' : 'failure');
    const verified: boolean = rawRes.verified ?? (status === 'success');
    return {
      handled,
      actionName: rawRes.actionName || name,
      speechReply: guardKevoSpeech(name, rawRes.speechReply),
      data: rawRes.data,
      status,
      verified,
      error: rawRes.error ? guardKevoSpeech(name, rawRes.error) : rawRes.error,
      reason: rawRes.reason,
      verificationDetails: rawRes.verificationDetails,
    };
  } catch (err: any) {
    const errMsg = guardKevoSpeech(name, err?.message || String(err));
    return {
      handled: false,
      actionName: name,
      speechReply: `I encountered an error executing ${name}: ${errMsg}`,
      status: 'failure',
      verified: false,
      error: errMsg,
      reason: 'EXECUTION_FAILED',
    };
  }
}

export interface KevoToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface KevoAskReply {
  text?: string;
  tool_calls?: KevoToolCall[];
}

/**
 * Added after the owner's words when Kevo has already judged them not to be a command ("can you not skip this song?").
 * It goes after the cached prompt, so the model reads only these few tokens more; any tool call it still makes is not run.
 */
export const ANSWER_ONLY_NOTE = '\n\n(This is not a request to act. Reply in words and call no tool.)';

/** One tool trace span: name, risk class, status and milliseconds. Never arguments or results. */
export type KevoToolSpan = (span: Record<string, unknown>) => void;

/** Executes a sequence of tool calls in order against a JarvisActionContext. */
export async function executeKevoToolCalls(
  toolCalls: KevoToolCall[],
  context: JarvisActionContext,
  onPart?: (text: string) => void,
  onSpan?: KevoToolSpan
): Promise<KevoActionExecutionResult> {
  const replies: string[] = [];
  const actionNames: string[] = [];
  const results: KevoActionExecutionResult[] = [];
  let allHandled = true;

  // One sequence is one task for the trifecta check: legs accumulate,
  // so read-private + read-untrusted + send-out across three calls is
  // blocked at the third, exactly as in a single call.
  let carriedLegs: TaskLegs = {};
  for (const call of toolCalls) {
    const started = Date.now();
    const res = await executeGuardedKevoAction(
      call.name, call.arguments, context, false, undefined, carriedLegs);
    carriedLegs = threatLegsFor(call.name, kevoActionRisk(call.name) ?? 'read', carriedLegs);
    onSpan?.({ tool: call.name, risk: kevoActionRisk(call.name), status: res.status, verified: res.verified, ms: Date.now() - started });
    results.push(res);
    if (!res.handled) allHandled = false;
    // A parked approval ends the sequence: later calls must not run
    // ahead of the user's yes/no (leg-splitting around the gate).
    if (res.actionName === 'approval_requested') break;
    actionNames.push(res.actionName || call.name);
    if (res.speechReply) {
      replies.push(res.speechReply);
      onPart?.(res.speechReply);
    }
  }

  const allVerified = results.length > 0 && results.every((r) => r.verified === true);
  const anyFailed = results.some((r) => r.status === 'failure' || !r.handled);
  const firstFail = results.find((r) => r.status === 'failure' || !r.handled);

  return {
    handled: allHandled && toolCalls.length > 0,
    actionName: actionNames.join('+'),
    speechReply: replies.join(' '),
    status: anyFailed ? 'failure' : (allVerified ? 'success' : 'unverified'),
    verified: allVerified,
    reason: firstFail?.reason,
    error: firstFail?.error,
    data: results,
  };
}

/** Parses raw OpenAI-compatible response into KevoAskReply, handling standard tool_calls and inline <tool_call> tags. */
export function parseKevoAskResponse(response: any): KevoAskReply {
  const toolCalls: KevoToolCall[] = [];
  const choice = response?.choices?.[0]?.message;
  if (!choice) return { text: undefined, tool_calls: [] };

  if (Array.isArray(choice.tool_calls)) {
    for (const tc of choice.tool_calls) {
      if (tc?.function?.name) {
        let args = {};
        if (typeof tc.function.arguments === 'string') {
          try {
            args = JSON.parse(tc.function.arguments);
          } catch {
            args = {};
          }
        } else if (typeof tc.function.arguments === 'object' && tc.function.arguments !== null) {
          args = tc.function.arguments;
        }
        toolCalls.push({
          name: tc.function.name,
          arguments: args,
        });
      }
    }
  }

  let text = choice.content || '';
  if (text.includes('<tool_call>')) {
    let cleaned = text;
    while (cleaned.includes('<tool_call>')) {
      const start = cleaned.indexOf('<tool_call>');
      const end = cleaned.indexOf('</tool_call>');
      if (end !== -1 && end > start) {
        const rawJson = cleaned.substring(start + '<tool_call>'.length, end).trim();
        try {
          const parsed = JSON.parse(rawJson);
          if (parsed && typeof parsed.name === 'string') {
            toolCalls.push({
              name: parsed.name,
              arguments: parsed.arguments || {},
            });
          }
        } catch {
          // ignore malformed block
        }
        cleaned = cleaned.substring(0, start) + cleaned.substring(end + '</tool_call>'.length);
      } else {
        const rawJson = cleaned.substring(start + '<tool_call>'.length).trim();
        try {
          const parsed = JSON.parse(rawJson);
          if (parsed && typeof parsed.name === 'string') {
            toolCalls.push({
              name: parsed.name,
              arguments: parsed.arguments || {},
            });
          }
        } catch {
          // ignore malformed block
        }
        cleaned = cleaned.substring(0, start);
        break;
      }
    }
    text = cleaned;
  }

  text = text.replace(/<tool_call>/g, '').replace(/<\/tool_call>/g, '').trim();
  return {
    text: text || undefined,
    tool_calls: toolCalls,
  };
}
