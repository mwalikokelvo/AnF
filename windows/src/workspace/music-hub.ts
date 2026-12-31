import {h,svg} from '../views/dom';
import {loadHiddenSongs,saveHiddenSongs,hideSong,unhideSong,isHidden} from '../../../shared/domain/hidden-songs';
import {createVirtualList,debounce} from './virtual-list';
import {AbLoopEngine} from './ab-loop';
import {SponsorBlockEngine,fetchSponsorBlockSegments,sponsorBlockVideoId} from './media/sponsorblock';
import {audioLibrary,type AudioTrack,type AudioPlaylist} from './audio-library';
import {readAudioMetadata,formatBadge} from './audio-metadata';
import {durationText} from './audio-data';
import {
  nextTrack,
  previousTrack,
  skipTrackIds,
  shuffled,
  reconcileQueue,
  streamRehydrateWanted,
  enqueueTrack,
  playNextTrack,
  playPreviousTrack,
  removeTrack,
  shouldPrefetchNext,
  shouldCrossfadeNext,
  PREFETCHED_URL_MAX_AGE_MS,
  PrefetchGuard,
  type RepeatMode
} from './audio-queue';
import {kindFromFile,kindLabel} from './media-kinds';
import {
  fetchFeed,
  loadFeeds,
  saveFeeds,
  substackFeedUrl,
  updateEpisodePosition,
  markEpisodePlayed,
  downloadPodcastEnclosure,
  removeDownloadedPodcast,
  type PodcastFeed,
  type PodcastEpisode
} from './podcast-feeds';
import {parseLyrics,activeLine,matchLyricsTrack,type Lyrics} from './lyrics';
import {chapterEndAt,chapterSleepStep} from './sleep-timer';
import {fetchOnlineLyrics} from './lyrics-provider';
import {cssUrl,onlineLookupsEnabled,safeHttpsUrl,setOnlineLookups,ONLINE_LOOKUPS_OFF} from './online-lookups';
import {hasSafeFetch,safeFetchImage} from './safe-fetch';

function hasHost(rawUrl: string, domain: string): boolean {
  try {
    const normalized = rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`;
    const host = new URL(normalized).hostname.toLowerCase();
    return host === domain || host.endsWith('.' + domain);
  } catch {
    return false;
  }
}
import {resolveCoverSrc} from './cover-src';
import {matchTracksByQuery,findTrackByQuery,findPlaylistByName,normalizePlaylistName,type PlaylistSummary,type PlaylistVoiceResult} from './jarvis/voice/kevo-playlist';
import {addToQueue,upcomingIds,clearQueue,findQueueTrack,type QueueVoiceResult} from './jarvis/voice/kevo-queue';
import {computeListeningStats,type ListeningStats} from './jarvis/voice/kevo-listening-stats';
import {echoDna} from './echo-music-dna';
import {handOffLockScreen,lockScreenPlan,nativeBridgeId} from './lock-screen';
import {rankMusicFlowCandidates,filterMusicFlowCandidates,audioTrackToFlowItem,type MusicFlowItem} from './music-flow';
import {
  streamService,
  cacheStreamTrack,
  findBrokenStreamEntries,
  pruneIdsFromPlaylistOrders,
  searchMultiSource,
  resolveDirectUrl,
  resolveBatchUrl,
  queueWithArchiveParts,
  describeStreamError,
  unresolvedStreamError,
  verifyAudioUrl,
  StreamResolutionError,
  NOT_AUDIO_MESSAGE,
  isAudioContentType,
  shouldResolveCatalogueTrack,
  parseYouTubeVideoId,
  getCachedStreamTrack,
  registerResolvedStream,
  streamMetadataToAudioTrack,
  type ResolvedAudioStream,
  type StreamTrackMetadata
} from './streaming-provider';
import {
  audioDsp,
  ensurePreservesPitch,
  createEqDialog,
  EQ_PRESETS,
  type EqPresetName
} from './audio-dsp';
import { askConfirm, askText } from './music-dialogs';
import { INVIDIOUS_CONSENT_TEXT, clearUserInvidiousInstance, setUserInvidiousInstance, userInvidiousInstance } from './user-invidious';
import {KENYAN_SHELVES,PICKS_KEY,addPick,fetchYouTubeTitle,sendYouTubeCommand,syncYouTubeVolume,youTubePlayerStateOf,youTubeTrackMetadata,isExtractedYouTubeUrl,isYouTubeEmbedUrl,parsePicks,parseYouTubeLaneId,parseYouTubePlaylistId,removePick,youTubeEmbedUrl,youTubePlaylistEmbedUrl,youTubeVideoIdOf,type YouTubePick} from './youtube-lane';
import {loadSubsonicSettings,saveSubsonicSettings,saveSubsonicPassword,testSubsonic,searchSubsonic,streamSubsonic,subsonicReady,connectDemoSubsonic,clearSubsonicSettings,type SubsonicTrack} from './subsonic';
import {parseM3u,serializeM3u} from './m3u';
import {fetchM3uSource,isHlsStream,searchChannels,M3U_PRESETS,presetCounts,type M3uPresetId,type M3uSource} from './m3u-source';
import {searchRadioStations,getTopRadioStations,getRadioStationsByTag,POPULAR_RADIO_TAGS,type RadioStation} from './radio';
import {fetchOnlineUniversal,streamHitKind,type UniversalHit,type UniversalSearchOptions} from './universal-search';
import {searchAudius,trendingAudius,type AudiusTrack} from './audius';
import {listAvailableMixes,generateSmartMix,exportMixToM3u} from './smart-mix';
import {needsRustFetch,loadRemoteAudio} from './stream-source';
import {startRadioStream,type RadioStreamHandle} from './radio-stream';
import {publishNowPlaying} from '../notch/now-playing';
import {islandExtras} from '../notch/island-extras';
import {currentLyric} from '../notch/notch-core';
import {appendHistoryEvent,coListenedIds,countsAsListen,mostPlayed,parseSmartQuery,restoreNamedQueue,sanitizeHistoryEvents,sanitizeNamedQueues,sanitizeThreshold,trackEndDecision,trackMatchesSmart,upsertNamedQueue,type HistoryEvent,type NamedQueue} from './music-sessions';
import './music-hub.css';
import {listeningStory,moveInOrder,playlistName} from './radar-core';
import {shareCardPng} from './share-card';
import {openSelfieSing} from './selfie-sing';

// Listening data helpers embedded for local offline tracking
export type MediaKind='music'|'podcast'|'audiobook';
export type ListeningState={positions:Record<string,number>;seconds:Record<string,number>;rate:number};

function formatSize(bytes: number): string {
  if (!bytes || bytes < 1024) return bytes + ' B';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(kb < 10 ? 1 : 0) + ' KB';
  const mb = kb / 1024;
  return mb.toFixed(mb < 10 ? 1 : 0) + ' MB';
}

export function listeningState(value:unknown):ListeningState{
 const raw=value&&typeof value==='object'?value as Partial<ListeningState>:{};
 const numbers=(input:unknown,max:number)=>Object.fromEntries(
  input&&typeof input==='object'
   ?Object.entries(input).filter(([key,n])=>key.length<180&&typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max).slice(-10000)
   :[]
 );
 return {positions:numbers(raw.positions,604800),seconds:numbers(raw.seconds,31622400),rate:[.75,1,1.25,1.5,1.75,2].includes(raw.rate!)?raw.rate!:1};
}
/** An All time listening total in hours and minutes (user, Dec 13, 2026): "125 h 30 min", or "45 min" under an hour. Whole minutes, rounded down like "minutes heard". */
export function allTimeDurationText(seconds:number):string{const m=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds/60)):0,hrs=Math.floor(m/60);return hrs?hrs+' h '+(m%60)+' min':m+' min';}
/** The listening recap's All time list: every year's heard seconds added up (keys are `year|trackId`), top songs and artists named only when the library still has the track. Null when nothing was heard. */
export function allTimeRecap(seconds:Record<string,number>,tracks:{id:string;title:string;artist?:string}[],now=new Date()):{since:number;totalSeconds:number;songs:{title:string;seconds:number}[];artists:{artist:string;seconds:number}[]}|null{
 const stats=computeListeningStats(seconds,tracks,now,10);
 if(!stats.hasData)return null;
 const years=Object.entries(seconds).filter(([,n])=>Number.isFinite(n)&&n>0).map(([key])=>Number(key.slice(0,key.indexOf('|')))).filter(Number.isInteger);
 return {since:years.length?Math.min(...years):stats.year,totalSeconds:stats.totalSeconds,songs:stats.mostPlayedTracks.map(t=>({title:t.title,seconds:t.seconds})),artists:stats.mostPlayedArtists.slice(0,5).map(a=>({artist:a.artist,seconds:a.seconds}))};
}
/** Where a relative seek lands: clamped at 0, null when it is not a number or would reach the end of a track of known length. */
export function seekTarget(position: number, seconds: number, length: number): number | null {
  if (!Number.isFinite(seconds) || !Number.isFinite(position)) return null;
  const to = Math.max(0, position + seconds);
  if (length > 0 && to >= length) return null;
  return to;
}
export function heardSeconds(wall:number,media:number,rate:number):number{
 return wall>0&&wall<=3&&media>0&&Math.abs(media-wall*rate)<.5?Math.min(wall,media/rate):0;
}
export function recordListening(state:ListeningState,id:string,seconds:number,date=new Date()):void{
 if(!id||id.length>100||!Number.isFinite(seconds)||seconds<=0||seconds>3)return;
 const key=date.getFullYear()+'|'+id;
 state.seconds[key]=(state.seconds[key]||0)+seconds;
 const keys=Object.keys(state.seconds);if(keys.length>10000)delete state.seconds[keys[0]];
}
export function localMix<T extends {id:string}>(tracks:T[],mode:string,favorites:string[],recent:string[]):T[]{
 if(mode==='liked')return tracks.filter(t=>favorites.includes(t.id));
 if(mode==='fresh')return tracks.filter(t=>!recent.includes(t.id));
 if(mode==='recent')return recent.map(id=>tracks.find(t=>t.id===id)).filter((t):t is T=>!!t);
 return tracks;
}
export type PlaylistRecipe={format:'anf-playlist-1';name:string;tracks:{title:string;artist:string;name:string}[]};
export function playlistRecipe(value:unknown):PlaylistRecipe{
 if(!value||typeof value!=='object')throw Error('Invalid playlist file.');
 const v=value as PlaylistRecipe;
 if(v.format!=='anf-playlist-1'||typeof v.name!=='string'||!v.name.trim()||v.name.length>80||!Array.isArray(v.tracks)||v.tracks.length>10000)throw Error('Unsupported playlist file.');
 const tracks=v.tracks.map(t=>{if(!t||[t.title,t.artist,t.name].some(s=>typeof s!=='string'||s.length>500))throw Error('Invalid playlist item.');return {title:t.title,artist:t.artist,name:t.name};});
 return {format:'anf-playlist-1',name:v.name,tracks};
}
export function matchPlaylist<T extends {id:string;title:string;artist:string;name:string}>(recipe:PlaylistRecipe,tracks:T[]):{order:string[];missing:number}{
 const key=(t:{title:string;artist:string;name:string})=>JSON.stringify([t.title,t.artist,t.name]);
 const index=new Map<string,string|null>();for(const t of tracks){const k=key(t);index.set(k,index.has(k)?null:t.id);}
 const order:string[]=[],seen=new Set<string>();let missing=0;
 for(const item of recipe.tracks){const id=index.get(key(item));if(id){if(!seen.has(id)){order.push(id);seen.add(id);}}else missing++;}
 return {order,missing};
}

export type PlaybackState = 'idle' | 'buffering' | 'ready' | 'playing' | 'paused' | 'ended' | 'error';

/** Average the saturated pixels of cover art into a calm ambience colour. Pure, for tests. */
export function coverAmbience(pixels:ArrayLike<number>):string|null{
 let r=0,g=0,b=0,w=0;
 for(let i=0;i+2<pixels.length;i+=4){
  const R=pixels[i],G=pixels[i+1],B=pixels[i+2],a=pixels.length>i+3?pixels[i+3]:255;
  if(a<200)continue;
  const mx=Math.max(R,G,B),mn=Math.min(R,G,B),sat=mx? (mx-mn)/mx:0;
  if(mx<24||mx>245)continue;
  const weight=.25+sat; r+=R*weight;g+=G*weight;b+=B*weight;w+=weight;
 }
 if(!w)return null;
 const mix=(v:number)=>Math.round((v/w)*.55+18); // deepen toward the dark shell, keep hue
 return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}
/** The island is full-size only on the Music tab; elsewhere it rests as a mini pill. */
export function islandMiniForView(isMusicView:boolean):boolean{return !isMusicView;}

export function trackBadge(t: AudioTrack | StreamTrackMetadata): { label: string; kind: 'youtube' | 'spotify' | 'audiobook' | 'local' | 'custom' | 'audius' | 'subsonic' } {
 const source = (t as StreamTrackMetadata).source;
 const id = t.id || '';
 if ((source as unknown) === 'radio' || id.startsWith('radio:') || (t as AudioTrack).format === 'radio' || (t as AudioTrack).format === 'hls') {
   return { label: 'Live Radio', kind: 'custom' };
  }
  if (source === 'audius' || id.startsWith('audius:') || id.startsWith('stream:audius:')) {
  return { label: 'Audius', kind: 'audius' };
 }
 if (source === 'subsonic' || id.startsWith('subsonic:') || id.startsWith('stream:subsonic:')) {
  return { label: 'Subsonic', kind: 'subsonic' };
 }
 if (source === 'youtube' || id.startsWith('yt:') || id.startsWith('stream:yt:') || (t as AudioTrack).format?.includes('youtube')) {
  return { label: 'YouTube', kind: 'youtube' };
 }
 if (source === 'audiobook' || id.startsWith('ia:') || id.startsWith('stream:ia:') || (t as AudioTrack).kind === 'audiobook') {
  return { label: 'Audiobook', kind: 'audiobook' };
 }
 if (source === 'spotify' || source === 'spotube' || id.startsWith('stream:') || (t as AudioTrack).streamUrl) {
  return { label: 'Spotify', kind: 'spotify' };
 }
 if (source === 'custom' || id.startsWith('custom:')) {
  return { label: 'Direct', kind: 'custom' };
 }
 return { label: 'Local', kind: 'local' };
}

export function createVisualizer(barCount = 12, className = 'music-visualizer'): HTMLElement {
 if (typeof document === 'undefined') {
  return { className, children: new Array(barCount).fill({ className: 'music-vis-bar' }), classList: { toggle: () => {} } } as any;
 }
 const wrapper = h('div', { class: className, 'aria-hidden': 'true' });
 for (let i = 0; i < barCount; i++) {
  wrapper.append(h('span', { class: 'music-vis-bar' }));
 }
 return wrapper;
}

const icons={play:'m8 5 11 7-11 7Z',pause:'M8 5v14M16 5v14',previous:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7L5 19Z',heart:'M12 20 3 11C-2 3 8-1 12 6c4-7 14-3 9 5Z',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 6 6',music:'M9 18V5l12-2v13M9 7l12-2M9 18c0 4-7 4-7 0s7-4 7 0Zm12-2c0 4-7 4-7 0s7-4 7 0Z',queue:'M3 5h18M3 11h18M3 17h12',shuffle:'M3 5h3l12 14h3M18 16l3 3-3 3M3 19h3l4-5M14 9l4-4h3M18 2l3 3-3 3',repeat:'M20 8V5H7a4 4 0 0 0-4 4M4 16v3h13a4 4 0 0 0 4-4M17 5l3 3 3-3M7 19l-3-3-3 3',eq:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',chevronRight:'M9 18l6-6-6-6',chevronLeft:'M15 18l-6-6 6-6',mic:'M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zm-7 9a7 7 0 0 0 14 0h-2a5 5 0 0 1-10 0H5zm6 8v3H9v2h6v-2h-2v-3a7.002 7.002 0 0 0 6-6.9v-.1h-2v.1a5 5 0 0 1-5 5 5 5 0 0 1-5-5v-.1H7v.1c0 3.53 2.61 6.43 6 6.9z',sliders:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',expand:'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',download:'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',radio:'M4 11a8 8 0 0 1 16 0M7 14a5 5 0 0 1 10 0m-6 3a1 1 0 1 1 2 0 1 1 0 0 1-2 0',stop:'M6 6h12v12H6z'};
type Preferences={current?:string;position:number;volume:number;speed:number;fade:number;autoplay?:boolean;recent:string[];favorites:string[];queue:string[];originalQueue:string[];shuffle:boolean;repeat:RepeatMode;sort:'newest'|'oldest'|'title'|'title-desc'|'artist'|'artist-desc'|'longest'|'shortest'|'year'|'year-desc'|'random'|'mostplayed'|'leastplayed'|'album'|'album-desc'|'genre'|'genre-desc'|'recent'|'trackno'|'composer'|'composer-desc'|'discno'|'albumartist'|'albumartist-desc'|'bitrate'|'bitrate-desc'|'size'|'size-desc'|'samplerate'|'samplerate-desc'|'channels'|'channels-desc'|'bpm'|'bpm-desc'|'bitdepth'|'bitdepth-desc'|'format'|'format-desc'|'chapters'|'chapters-desc'|'lyrics'|'lyrics-desc'|'cover'|'cover-desc'|'hasbpm'|'hasbpm-desc'|'hasyear'|'hasyear-desc'|'hasgenre'|'hasgenre-desc'|'hasartist'|'hasartist-desc'|'hasalbum'|'hasalbum-desc'|'hascomposer'|'hascomposer-desc'|'hastrackno'|'hastrackno-desc'|'hasdiscno'|'hasdiscno-desc'|'hasalbumartist'|'hasalbumartist-desc'|'hasbitrate'|'hasbitrate-desc'|'hassamplerate'|'hassamplerate-desc'|'haschannels'|'haschannels-desc'|'hasbitdepth'|'hasbitdepth-desc'|'hasformat'|'hasformat-desc'|'hasduration'|'hasduration-desc'|'hassize'|'hassize-desc'|'haschapters'|'haschapters-desc';showRemaining?:boolean;namedQueues:NamedQueue[];historyEvents:HistoryEvent[];historyMinSeconds:number;historyMinPercent:number;repeatCount:number};

/** Pausing Spotube, Android background playback or Audio Studio is best effort: a failed or slow pause must never stop the user's own song, audiobook or podcast from starting. */
export async function pauseOtherPlayers(beforePlay:()=>void|Promise<void>,waitMs=1500):Promise<void>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{await Promise.race([Promise.resolve().then(beforePlay),new Promise<void>(done=>{timer=setTimeout(done,waitMs);})]);}
 catch(err){console.warn('Could not pause the other player before playing:',err);}
 finally{clearTimeout(timer);}
}

/**
 * True when select() hands this URL straight to the <audio> element: an https
 * URL Rust does not fetch whole first (needsRustFetch) and not an iTunes /
 * googlevideo URL (those go through the Rust fetch too, which refuses
 * non-audio itself). Only on this path is there no content-type check between
 * the server's answer and GStreamer — a dead Audius / Archive.org link
 * answering with an HTML error page used to reach the element and log
 * "Missing decoder: text/html" on Linux.
 */
export function playsDirectInElement(url: string): boolean {
 const safe = safeHttpsUrl(url) || '';
 return !!safe && !needsRustFetch(safe) && !hasHost(safe, 'audio-ssl.itunes.apple.com') && !hasHost(safe, 'googlevideo.com');
}

/**
 * True when a track can only ever be the 30 s catalogue clip: iTunes serves
 * nothing but the preview from this host, so there is no full song behind
 * such a URL. Both select() and searchAndPlay's local branch use it, so a
 * clip-only track (old library row, imported M3U) is refused honestly in
 * both places instead of "Playing…".
 */
export function isClipOnlyTrack(track: { streamUrl?: string }): boolean {
  return !!track.streamUrl && hasHost(track.streamUrl, 'audio-ssl.itunes.apple.com');
}

/**
 * False only when the server provably answers this URL with a page or other
 * non-audio type. Anything inconclusive (network failure, a fetch the CSP
 * blocks, a 5xx with no usable answer) still plays, as before — the player's
 * own error handler decides then, so an unreachable host is never mistaken
 * for a dead link.
 */
export async function isPlayableDirectStream(url: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
 try {
  await verifyAudioUrl(url, fetchImpl);
  return true;
 } catch (err) {
  return !(err instanceof StreamResolutionError && err.code === 'not-audio');
 }
}

const ANDROID_VIDEO_UNAVAILABLE='Video embeds are unavailable in AnF on Android. Choose a supported audio or phone-library track.';
function isAndroidHub(){return typeof window!=='undefined'&&!!(window as unknown as {AnFAndroid?:unknown}).AnFAndroid;}
function androidVideoUnavailable(track:{id?:string;streamUrl?:string;format?:string;source?:string}){
 return isAndroidHub()&&(track.format==='youtube-embed'||!!youTubeVideoIdOf(track)||isExtractedYouTubeUrl(track.streamUrl)||isYouTubeEmbedUrl(track.streamUrl)||!!track.streamUrl?.includes('youtube-nocookie.com/embed')||!!track.streamUrl?.includes('youtube.com/embed'));
}

export function createMusicHub(options:{exportPlaylist?:(text:string)=>void|Promise<void>;notify:(text:string)=>void;beforePlay:()=>void|Promise<void>}){
 const library=audioLibrary(),audio=new Audio();audio.preload='metadata';
 audio.crossOrigin='anonymous';
 /** Crossfade state: true while the next track is already playing on the standby element, fading in under the current track's fade-out; skipNextFadeIn is consumed once by resume() at the handoff so the incoming track does not fade in a second time. */
 let crossfadeArmed=false,skipNextFadeIn=false;
 /** Standby element for next-track prefetch and crossfade: it warms the browser cache for the next stream URL so the track change does not pay full resolution latency in silence, and — when a crossfade starts — it plays the next track while the current one fades out. A failed prefetch is silent — select() resolves again. */
 const prefetchAudio=new Audio();prefetchAudio.preload='auto';prefetchAudio.crossOrigin='anonymous';
 prefetchAudio.addEventListener('error',()=>{/* Prefetch is best effort; select() re-resolves on failure. */ if(crossfadeArmed)abortCrossfade();});
 audioDsp.attachAudioElement(audio);
 ensurePreservesPitch(audio, true);
 let fadeTimer:ReturnType<typeof setInterval>|undefined,fadeOutArmed=false;
 function stopFade(){if(fadeTimer!==undefined){clearInterval(fadeTimer);fadeTimer=undefined;}}
 function fadeVolume(target:number,ms:number,done?:()=>void){
  stopFade();
  if(ms<=0||!Number.isFinite(ms)){audio.volume=target;done?.();return;}
  const from=audio.volume,started=performance.now();
  fadeTimer=setInterval(()=>{
   const k=Math.min(1,(performance.now()-started)/ms);
   audio.volume=Math.max(0,Math.min(1,from+(target-from)*k));
   if(k>=1){stopFade();done?.();}
  },40);
 }
 /** The standby element's own fade ramp: the outgoing fade (fadeVolume, on `audio`) and the incoming fade run at the same time, so they need separate timers. */
 let crossfadeTimer:ReturnType<typeof setInterval>|undefined;
 function stopCrossfadeFade(){if(crossfadeTimer!==undefined){clearInterval(crossfadeTimer);crossfadeTimer=undefined;}}
 function fadeStandbyVolume(target:number,ms:number,done?:()=>void){
  stopCrossfadeFade();
  if(ms<=0||!Number.isFinite(ms)){prefetchAudio.volume=target;done?.();return;}
  const from=prefetchAudio.volume,started=performance.now();
  crossfadeTimer=setInterval(()=>{
   const k=Math.min(1,(performance.now()-started)/ms);
   prefetchAudio.volume=Math.max(0,Math.min(1,from+(target-from)*k));
   if(k>=1){stopCrossfadeFade();done?.();}
  },40);
 }
 /** True while the prefetched next track is still the track that plays next and its URL is still fresh — the only case the standby element can be trusted to play. */
 function isPrefetchFresh():boolean{
  return !!prefetched&&prefetched.id===nextPlayableId(true)&&Date.now()-prefetched.at<PREFETCHED_URL_MAX_AGE_MS;
 }
 /** Stop an armed crossfade and silence the standby element; the outgoing fade-out still completes and advances normally. Used whenever playback is paused, stopped, stepped, or the standby element errors mid-crossfade. The standby element is rewound too, so a later crossfade (or a resume after pausing mid-overlap) never restarts the next track part-way into its intro, and the one-time fade-in skip is dropped with the handoff it belonged to. */
 function abortCrossfade(){
  if(!crossfadeArmed)return;
  crossfadeArmed=false;
  skipNextFadeIn=false;
  stopCrossfadeFade();
  prefetchAudio.pause();
  prefetchAudio.volume=0;
  try{prefetchAudio.currentTime=0;}catch{/* No metadata yet; startCrossfade seeks again before playing. */}
 }
 /** Start the overlap: the next track (already warmed in the standby element) plays from silence up to full volume over the remaining fade window, while the current track fades out. Returns false when there is nothing fresh to start, so the caller keeps the old fade-out-then-start behaviour. */
 function startCrossfade(seconds:number):boolean{
  if(crossfadeArmed||!isPrefetchFresh())return false;
  prefetchAudio.volume=0;
  try{prefetchAudio.currentTime=0;}catch{/* No metadata yet; the element starts from its loaded position. */}
  prefetchAudio.playbackRate=prefs.speed;
  ensurePreservesPitch(prefetchAudio,true);
  crossfadeArmed=true;
  void prefetchAudio.play().then(()=>{if(crossfadeArmed)fadeStandbyVolume(prefs.volume,seconds*1000);}).catch(()=>{abortCrossfade();});
  return true;
 }
 /** Hand the next track over from the standby element to the main element at the position it has already reached, so the overlap becomes a continuous track change instead of a restart. The incoming track starts at full volume — it already faded in on the standby element — so resume() skips its fade-in once. */
 async function completeCrossfade(){
  if(!crossfadeArmed)return;
  // Repeat-N / sleep-by-tracks decide at track end in step(); a crossfade must not bypass them.
  if(sleepTracksRemaining!==null||repeatRemaining>0){abortCrossfade();void step(1,true);return;}
  // The prefetch can vanish mid-overlap (dropped as stale, or cleared by a track change): advance normally instead of stalling silently at the end of the track, since the fade-end and ended handlers route here instead of step() while a crossfade is armed.
  if(!prefetched){abortCrossfade();void step(1,true);return;}
  const id=prefetched.id;
  const next=tracks.find(t=>t.id===id);
  crossfadeArmed=false;
  stopCrossfadeFade();
  const pos=prefetchAudio.currentTime||0;
  prefetchAudio.pause();
  prefetchAudio.volume=0;
  if(!next||nextPlayableId(true)!==id){void step(1,true);return;}
  skipNextFadeIn=true;
  await select(next,true,Math.max(0,pos));
 }
 const root=h('div',{class:'music-hub'}),content=h('div',{class:'music-content'}),notice=h('p',{class:'music-notice',role:'status'});
 const ambient=h('div',{class:'music-hub-ambient','aria-hidden':'true'});
 const search=h('input',{type:'search',placeholder:'Search your local library, or smart rules: genre:jazz mood:focus rating>=4','aria-label':'Search your local music library'});
 const files=h('input',{type:'file',multiple:true,accept:'audio/*,.flac,.mp3,.m4a,.m4b,.ogg,.opus,.wav,.lrc','aria-label':'Import local music',hidden:true});
 const folder=h('input',{type:'file',multiple:true,webkitdirectory:'','aria-label':'Import music folder',hidden:true});
 let currentTrackList:AudioTrack[]=[];
 const virtualTrackGrid=createVirtualList<AudioTrack[]>({
  itemHeight:280,
  overscan:2,
  role:'none',
  className:'music-virtual-grid',
  renderItem:(rowTracks)=>{
   return h('div',{class:'music-grid',style:'margin-bottom:14px;'},...rowTracks.map(t=>card(t,currentTrackList)));
  }
 });
 let tracks:AudioTrack[]=[],playlists:AudioPlaylist[]=[],tab='music',feeds:PodcastFeed[]=loadFeeds(),selectedFeed:PodcastFeed|null=null,current:AudioTrack|undefined,queue:string[]=[],source='',cover='',pending=0,busy=false,lastSave=0,suspended=false,libraryLimit=80;
 /** The next track's resolved stream, warmed in the standby element. Consumed by select() only while fresh; a stale entry is dropped and the track is resolved again. */
 let prefetched:{id:string;streamUrl:string;duration?:number;format?:string;at:number}|undefined;
 /** In-flight prefetch guard: the id currently resolving plus the track-change epoch (see PrefetchGuard). */
 const prefetchGuard=new PrefetchGuard();
 /** SponsorBlock segments for the current YouTube track, if any: fetched when a track starts, cleared on every track change, checked on every timeupdate. Best effort — a failed or empty lookup simply means no skipping. */
 let sponsorBlock:SponsorBlockEngine|null=null;
 /** The live radio stream currently feeding the element through Media Source Extensions, if the current track is a station. Stopped on every track change and on stop(); kept running while paused, like a direct stream URL would keep buffering. */
 let radioStream:RadioStreamHandle|undefined;
 async function stopRadioStream(){if(!radioStream)return;const handle=radioStream;radioStream=undefined;await handle.stop().catch(()=>{});}
 let playbackState:PlaybackState='idle',playbackError:string|null=null;
 let streamingResults:StreamTrackMetadata[]=[],streamingQuery='',streamingBusy=false,streamingServiceTab:'all'|'audius'|'archive'|'youtube'|'spotify'|'audiobook'|'subsonic'|'cached'='all',directUrlInput='';
 /** Why the last voice `searchAndPlay` failed: 'preview-only' when the catalogue hit has no full song — the only thing the catalogue offers is the 30 s clip, which is never played — 'not-found' when nothing resolved. The voice dispatcher reads it so Kevo can say the real reason instead of "Playing…". */
 let lastSearchFailure:string|null=null;
 let archiveResults:StreamTrackMetadata[]=[],archiveQuery='',archiveBusy=false;
 let subsonicResults:SubsonicTrack[]=[],subsonicQuery='',subsonicBusy=false;
 let audiusResults:AudiusTrack[]=[],audiusQuery='',audiusBusy=false,audiusAttempted=false,audiusError='';
 let radioResults:RadioStation[]=[],radioQuery='',radioBusy=false,radioAttempted=false,radioError='',radioTag='lofi';
 let historyFrom='',historyTo='';
 let m3uSource:M3uSource|null=null,m3uQuery='',m3uRestoreTried=false,m3uPreset:M3uPresetId='mine';
 let prefs:Preferences={position:0,volume:.7,speed:1,fade:0,autoplay:true,recent:[],favorites:[],queue:[],originalQueue:[],shuffle:false,repeat:'off',sort:'newest',namedQueues:[],historyEvents:[],historyMinSeconds:30,historyMinPercent:50,repeatCount:0};
 try{const value=JSON.parse(localStorage.getItem('anf-music-player')||'null');if(value){prefs={current:typeof value.current==='string'?value.current:undefined,position:Number.isFinite(value.position)?Math.max(0,value.position):0,volume:Number.isFinite(value.volume)?Math.min(1,Math.max(0,value.volume)):.7,speed:[.75,1,1.25,1.5,1.75,2].includes(value.speed)?value.speed:1,fade:[0,2,4,6,8,12].includes(value.fade)?value.fade:0,autoplay:typeof value.autoplay==='boolean'?value.autoplay:true,recent:Array.isArray(value.recent)?value.recent.filter((s:unknown)=>typeof s==='string').slice(0,40):[],favorites:Array.isArray(value.favorites)?value.favorites.filter((s:unknown)=>typeof s==='string').slice(0,5000):[],queue:Array.isArray(value.queue)?value.queue.filter((s:unknown)=>typeof s==='string').slice(0,10000):[],originalQueue:Array.isArray(value.originalQueue)?value.originalQueue.filter((s:unknown)=>typeof s==='string').slice(0,10000):[],shuffle:value.shuffle===true,repeat:['off','track','all'].includes(value.repeat)?value.repeat:'off',sort:['newest','oldest','title','title-desc','artist','artist-desc','longest','shortest','year','year-desc','random','mostplayed','leastplayed','album','album-desc','genre','genre-desc','recent','trackno','composer','composer-desc','discno','albumartist','albumartist-desc','bitrate','bitrate-desc','size','size-desc','samplerate','samplerate-desc','channels','channels-desc','bpm','bpm-desc','bitdepth','bitdepth-desc','format','format-desc','chapters','chapters-desc','lyrics','lyrics-desc','cover','cover-desc','hasbpm','hasbpm-desc','hasyear','hasyear-desc','hasgenre','hasgenre-desc','hasartist','hasartist-desc','hasalbum','hasalbum-desc','hascomposer','hascomposer-desc','hastrackno','hastrackno-desc','hasdiscno','hasdiscno-desc','hasalbumartist','hasalbumartist-desc','hasbitrate','hasbitrate-desc','hassamplerate','hassamplerate-desc','haschannels','haschannels-desc','hasbitdepth','hasbitdepth-desc','hasformat','hasformat-desc','hasduration','hasduration-desc','hassize','hassize-desc','haschapters','haschapters-desc'].includes(value.sort)?value.sort:'newest',showRemaining:value.showRemaining===true,namedQueues:sanitizeNamedQueues(value.namedQueues),historyEvents:sanitizeHistoryEvents(value.historyEvents),historyMinSeconds:sanitizeThreshold({minSeconds:value.historyMinSeconds}).minSeconds,historyMinPercent:sanitizeThreshold({minPercent:value.historyMinPercent}).minPercent,repeatCount:[0,1,2,3,5,10].includes(value.repeatCount)?value.repeatCount:0};}}catch{/* Start with a valid empty preference record. */}
 let listening=listeningState(null),mix='all',lastWall=0,lastMedia=0;
 try{const raw=localStorage.getItem('anf-listening');if(raw){listening=listeningState(JSON.parse(raw));prefs.speed=listening.rate;}}catch{}
 
 function setPlaybackState(state:PlaybackState,error:string|null=null){
  playbackState=state;
  playbackError=error;
  paint();
 }
 function ytFrameEl(){return drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement|null;}
 /** Paused as the listener hears it: for a YouTube item the audio element always stays paused, so the embed's state (playbackState) decides. */
 function isPaused(){return isYouTubeEmbedUrl(source)?playbackState!=='playing':audio.paused;}
 // Island controls: the hub's own transport, registered with each publish.
 const notchControls={previous:()=>run(()=>step(-1)),next:()=>run(()=>step(1)),toggle:()=>{if(!current)return;if(isPaused())run(resume);else pause();}};

 let sessionHeard=0,sessionMedia=0,sessionCounted=false,repeatRemaining=0,sleepTracksRemaining:number|null=null;
 function sample(){const now=performance.now();if(current&&!audio.paused&&!audio.seeking&&!audio.ended&&lastWall){const heard=heardSeconds((now-lastWall)/1000,audio.currentTime-lastMedia,audio.playbackRate);recordListening(listening,current.id,heard);sessionHeard+=heard;sessionMedia+=heard*audio.playbackRate;if(!sessionCounted&&countsAsListen(sessionHeard,duration(),{minSeconds:prefs.historyMinSeconds,minPercent:prefs.historyMinPercent},sessionMedia)){sessionCounted=true;prefs.historyEvents=appendHistoryEvent(prefs.historyEvents,{trackId:current.id,at:Date.now(),seconds:Math.round(sessionHeard)});prefs.recent=[current.id,...prefs.recent.filter(id=>id!==current!.id)].slice(0,40);save();}}lastWall=now;lastMedia=audio.currentTime;}
 function resetClock(){lastWall=performance.now();lastMedia=audio.currentTime;}
 function saveListening(){if(current&&audio.readyState)listening.positions[current.id]=audio.currentTime;listening.rate=prefs.speed;try{localStorage.setItem('anf-listening',JSON.stringify(listening));}catch{report('Could not save listening history. Check device storage.');}}
 
 audio.volume=prefs.volume;
 audio.playbackRate=prefs.speed;

 let noticeTimer:any;
 function report(text:string){
  notice.textContent=text;
  notice.hidden=!text;
  if(noticeTimer)clearTimeout(noticeTimer);
  if(text){
   noticeTimer=setTimeout(()=>{notice.textContent='';notice.hidden=true;},8000);
  }
 }
 function run(fn:()=>void|Promise<void>){
  if(busy)return;
  try{
   const res=fn();
   if(res&&typeof (res as any).then==='function'){
    busy=true;
    root.setAttribute('aria-busy','true');
    (res as Promise<void>).catch(e=>report(String(e).replace(/^Error: /,''))).finally(()=>{
     busy=false;
     root.removeAttribute('aria-busy');
    });
   }
  }catch(e){
   report(String(e).replace(/^Error: /,''));
  }
 }
 const button=(label:string,fn:()=>void|Promise<void>,icon?:keyof typeof icons)=>{const b=h('button',{type:'button','aria-label':label,title:label,onclick:()=>void run(fn)});b.append(icon?svg(icons[icon],20,{stroke:1.6}):h('span',{text:label}));return b;};
 const tabs=h('div',{class:'music-tabs',role:'tablist','aria-label':'Music views'});

 const importKind=h('select',{'aria-label':'Import content as'},...['auto','music','podcast','audiobook'].map(value=>h('option',{value,text:value==='auto'?'Detect file type':value==='music'?'Music':value==='podcast'?'Podcast':'Audiobook'})));
 const mixes=h('select',{'aria-label':'Listening mix',title:'Filter your library by listening status: All, Liked, Not recently played, Recently played, Completed, or In progress'},...['all','liked','fresh','recent','completed','inprogress'].map(value=>h('option',{value,text:value==='all'?'All items':value==='liked'?'Liked items':value==='fresh'?'Not recently played':value==='recent'?'Recently played':value==='completed'?'Completed':'In progress'})));
 mixes.addEventListener('change',()=>{mix=mixes.value;render();});
 const playlistFile=h('input',{type:'file',accept:'.json,application/json,.m3u,.m3u8,audio/x-mpegurl',hidden:true,'aria-label':'Import playlist file'});root.append(playlistFile);
 playlistFile.addEventListener('change',()=>void run(async()=>{
  try{
   const file=playlistFile.files?.[0];if(!file)return;
   if(file.size>5_000_000)throw Error('Playlist files must be smaller than 5 MB.');
   const text=await file.text();
   if(file.name.endsWith('.m3u')||file.name.endsWith('.m3u8')||text.startsWith('#EXTM3U')){
    const entries=parseM3u(text);
    if(!entries.length)throw Error('No tracks found in this M3U playlist.');
    const playlistName=file.name.replace(/\.(m3u8?|json)$/i,'')||'Imported Playlist';
    const matchedIds:string[]=[];
    for(const entry of entries){
     const matched=tracks.find(t=>(t.title&&t.title.toLowerCase()===entry.title.toLowerCase())||(entry.artist&&t.artist&&t.artist.toLowerCase()===entry.artist.toLowerCase()&&t.title.toLowerCase()===entry.title.toLowerCase()));
     if(matched){
      matchedIds.push(matched.id);
     }else if(entry.isStream){
      const streamId='stream:custom:'+crypto.randomUUID().slice(0,8);
      const newTrack:AudioTrack={
       id:streamId,
       title:entry.title,
       artist:entry.artist||'Stream',
       name:entry.title,
       album:entry.group||'M3U Stream',
       kind:'music',
       blob:new Blob([],{type:'audio/mpeg'}),
       streamUrl:entry.uri,
       coverUrl:entry.logoUrl,
       format:'custom',
       created:Date.now(),
       duration:entry.duration||undefined
      };
      await library.put(newTrack);
      tracks.push(newTrack);
      matchedIds.push(streamId);
     }
    }
    if(!matchedIds.length)throw Error('No playable tracks matched or imported from this M3U file.');
    await library.savePlaylist({id:crypto.randomUUID(),name:playlistName,order:matchedIds});
    await refresh();
    report('Imported M3U playlist "'+playlistName+'" with '+matchedIds.length+' tracks.');
   }else{
    const recipe=playlistRecipe(JSON.parse(text));
    const match=matchPlaylist(recipe,tracks);
    if(!await askConfirm('Import '+recipe.name+' with '+match.order.length+' matched items? '+match.missing+' missing or ambiguous items will be skipped. Audio files are not included.'))return;
    await library.savePlaylist({id:crypto.randomUUID(),name:recipe.name,order:match.order});
    await refresh();
    report('Playlist imported. '+match.missing+' items skipped.');
   }
  }finally{
   playlistFile.value='';
  }
 }));
 async function exportM3u(p:AudioPlaylist){
  const selected=p.order.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t);
  const m3uText=serializeM3u(selected.map(t=>({
   title:t.title,
   artist:t.artist,
   duration:t.duration,
   uri:t.streamUrl||(t.id.startsWith('stream:')?t.id:`anf-track://${t.id}`)
  })));
  const url=URL.createObjectURL(new Blob([m3uText],{type:'audio/x-mpegurl'}));
  const link=h('a',{href:url,download:(p.name.replace(/[^a-zA-Z0-9_-]/g,'_')||'playlist')+'.m3u'});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  report('Exported '+p.name+' as standard M3U.');
 }
 async function exportPlaylist(p:AudioPlaylist){const selected=p.order.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t);const recipe=playlistRecipe({format:'anf-playlist-1',name:p.name,tracks:selected.map(({title,artist,name})=>({title,artist,name}))});const text=JSON.stringify(recipe,null,2);if(new TextEncoder().encode(text).length>200000)throw Error('Playlist export exceeds 200 KB. Split the playlist into smaller collections.');if(options.exportPlaylist){await options.exportPlaylist(text);return;}const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const link=h('a',{href:url,download:'AnF-playlist.json'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 function allTimeSection():HTMLElement[]{const all=allTimeRecap(listening.seconds,tracks);if(!all)return [];return [h('h4',{text:'All time'}),h('p',{text:'Since '+all.since+' · '+Math.floor(all.totalSeconds/60)+' minutes heard'}),...all.songs.map(song=>h('p',{text:song.title+' — '+allTimeDurationText(song.seconds)})),...(all.artists.length?[h('h4',{text:'Top artists, all time'}),...all.artists.map(item=>h('p',{text:item.artist+' — '+allTimeDurationText(item.seconds)}))]:[])];}
 function showRecap(){const el=h('dialog',{class:'music-dialog','aria-label':'Listening recap'}),year=new Date().getFullYear();const entries=tracks.map(track=>({track,seconds:listening.seconds[year+'|'+track.id]||0})).filter(item=>item.seconds>0).sort((a,b)=>b.seconds-a.seconds);el.append(h('h3',{text:'Listening recap'}),h('p',{text:year+' · '+Math.floor(entries.reduce((n,item)=>n+item.seconds,0)/60)+' minutes heard'}),h('p',{text:'Local playback only. Pauses, seeking, and Spotube do not count.'}),...entries.slice(0,10).map(({track,seconds})=>h('p',{text:track.title+' — '+durationText(seconds)})),...allTimeSection(),button('Clear listening totals',()=>{void run(async()=>{if(!await askConfirm('Clear local listening totals? Files and saved positions will remain.'))return;listening.seconds={};saveListening();el.close();el.remove();showRecap();});}),button('Share recap card',()=>{void run(async()=>{const top=entries[0];const how=await shareCardPng({eyebrow:'Listening recap',title:year+' in listening',lines:[Math.floor(entries.reduce((n,item)=>n+item.seconds,0)/60)+' minutes heard',...(top?['Top track: '+top.track.title]:[]),...entries.slice(0,4).map(({track,seconds})=>track.title+' — '+durationText(seconds))],footer:'Made locally in AnF',fileName:'anf-listening-recap-'+year+'.png'});report(how==='shared'?'Recap card shared.':'Recap card downloaded as a PNG.');});}),button('Close recap',()=>{el.close();el.remove();}));el.addEventListener('cancel',()=>el.remove());document.body.append(el);el.showModal();}
 function showListeningPlace(){const el=h('dialog',{class:'music-dialog','aria-label':'Listening Place'});const year=new Date().getFullYear();const heard=tracks.map(track=>({track,seconds:listening.seconds[year+'|'+track.id]||0})).filter(x=>x.seconds>0).sort((a,b)=>b.seconds-a.seconds);const genreSeconds=new Map<string,number>();for(const {track,seconds} of heard){if(track.genre)genreSeconds.set(track.genre,(genreSeconds.get(track.genre)||0)+seconds);}const topGenre=[...genreSeconds.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];const story=listeningStory({totalSeconds:heard.reduce((n,x)=>n+x.seconds,0),topTitle:heard[0]?.track.title,topArtist:allTimeRecap(listening.seconds,tracks)?.artists[0]?.artist,topGenre,distinctTracks:heard.length});const moods=listAvailableMixes(tracks).filter(m=>m.trackCount>0);el.append(h('h3',{text:'Listening Place'}),h('p',{text:'Your listening story, from this device only.'}),...(story.length?story.map(line=>h('p',{text:line})):[h('p',{text:'Play something first — your story grows from real listening, nothing is invented.'})]),h('h4',{text:'Mood shelves for you'}),...(moods.length?moods.map(m=>button(m.title+' · '+m.trackCount+' tracks',()=>{const mix=generateSmartMix(tracks,m.mood,40);if(!mix.tracks.length){report('No tracks fit that mood yet.');return;}queue=mix.tracks.map(t=>t.id);prefs.originalQueue=[...queue];save();el.close();el.remove();void select(mix.tracks[0],true);report('Playing your '+m.title+' shelf.');})):[h('p',{text:'Add music and mood shelves will appear here.'})]),button('Close',()=>{el.close();el.remove();}));el.addEventListener('cancel',()=>el.remove());document.body.append(el);el.showModal();}


 function showShortcuts(){
  const el=h('dialog',{class:'music-dialog','aria-label':'Player keyboard shortcuts'});
  const rows=[
   ['Space','Play / Pause'],
   ['N','Next track'],
   ['P','Previous track'],
   ['Ctrl + → / ←','Next / Previous track'],
   ['R','Cycle repeat mode'],
   ['S','Toggle shuffle'],
   ['L','Like / unlike current'],
   ['T','Toggle remaining time'],
   ['M','Mute / unmute'],
   ['+ / -','Volume up / down'],
   ['?','Show this list']
  ];
  el.append(h('h3',{text:'Player shortcuts'}),...rows.map(([k,v])=>h('p',{text:k+' — '+v})),button('Close',()=>{el.close();el.remove();}));
  el.addEventListener('cancel',()=>el.remove());
  document.body.append(el);
  el.showModal();
 }

 const TAB_LABELS=['Music','Streaming','Radio','Smart Mixes','Audiobooks','Podcasts','Favorites','Playlists','History'];
 function switchTab(label:string){
  const clean=label.toLowerCase();
  if(clean==='audius'){tab='streaming';streamingServiceTab='audius';}
  else if(clean==='subsonic'){tab='streaming';streamingServiceTab='subsonic';}
  else if(clean==='archive'){tab='streaming';streamingServiceTab='archive';}
  else{tab=clean;}
  libraryLimit=80;selectedFeed=null;
  if(tab==='audius'&&!audiusResults.length)audiusAttempted=false;
  render();
 }
 const tabButtons=TAB_LABELS.map(label=>{const b=button(label,()=>switchTab(label));b.setAttribute('role','tab');b.id='music-tab-'+label.toLowerCase().replace(/\s+/g,'-');b.setAttribute('aria-controls','music-content');tabs.append(b);return b;});
 function showPlaylist(p:AudioPlaylist){
  const dialog=h('dialog',{class:'music-dialog','aria-label':'Playlist '+p.name});
  async function paintPlaylist(){
   const latest=(await library.playlists()).find(item=>item.id===p.id);
   if(!latest){dialog.close();report('This playlist no longer exists.');return;}
   const selected=latest.order.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t);
   dialog.replaceChildren(h('h3',{text:latest.name}),button('Rename playlist',async()=>{const name=playlistName(await askText('New playlist name')||'');if(!name){report('Playlist name must be 1–80 characters.');return;}const fresh=(await library.playlists()).find(item=>item.id===p.id);if(!fresh)return;await library.savePlaylist({...fresh,name});await paintPlaylist();await refresh();report('Playlist renamed to '+name+'. Saved on this device; export JSON or M3U to sync it elsewhere.');}),...selected.map(t=>h('div',{class:'music-recent-row'},button(t.title,async()=>{await playTrack(t,selected);}),button('Move '+t.title+' up',async()=>{const fresh=(await library.playlists()).find(item=>item.id===p.id);if(!fresh)return;await library.savePlaylist({...fresh,order:moveInOrder(fresh.order,t.id,-1)});await paintPlaylist();await refresh();}),button('Move '+t.title+' down',async()=>{const fresh=(await library.playlists()).find(item=>item.id===p.id);if(!fresh)return;await library.savePlaylist({...fresh,order:moveInOrder(fresh.order,t.id,1)});await paintPlaylist();await refresh();}),button('Remove '+t.title+' from playlist',async()=>{const fresh=(await library.playlists()).find(item=>item.id===p.id);if(!fresh)return;await library.savePlaylist({...fresh,order:fresh.order.filter(id=>id!==t.id)});await paintPlaylist();await refresh();}))),...(!selected.length?[h('p',{text:'This playlist is empty.'})]:[]),h('div',{class:'row',style:'gap:8px;margin-top:12px'},button('Export M3U',()=>exportM3u(latest)),button('Export JSON',()=>exportPlaylist(latest)),button('Close playlist',()=>dialog.close())));
  }
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();void paintPlaylist().catch(error=>{dialog.close();report(String(error));});
 }
 tabs.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const index=tabButtons.indexOf(document.activeElement as HTMLButtonElement);const next=event.key==='Home'?0:event.key==='End'?tabButtons.length-1:(index+(event.key==='ArrowRight'?1:tabButtons.length-1))%tabButtons.length;tabButtons[next].focus();tabButtons[next].click();});
 content.id='music-content';content.setAttribute('role','tabpanel');
 const subtitle=h('p',{text:'Your music, audiobooks, and podcasts. Everything plays from this computer.'});
 const theme=h('select',{'aria-label':'Music theme'},...[['tonal','Tonal Glass (Default)'],['ink','Emerald Ink'],['bloom','Bloom (Neon)'],['cyberpunk','Cyberpunk Neon'],['velvet','Midnight Velvet'],['oled','OLED Pure Black']].map(([value,text])=>h('option',{value,text}))) as HTMLSelectElement;
 const savedTheme=localStorage.getItem('anf-music-theme')||'tonal';
 const initialTheme=savedTheme==='ember'?'cyberpunk':savedTheme==='violet'?'bloom':savedTheme==='dusk'?'velvet':savedTheme;
 theme.value=['tonal','ink','bloom','cyberpunk','velvet','oled'].includes(initialTheme)?initialTheme:'tonal';
 function applyTheme(){root.dataset.musicTheme=theme.value;try{localStorage.setItem('anf-music-theme',theme.value);}catch{/* The theme still applies for this session. */}}
 theme.addEventListener('change',applyTheme);
 const onlineBox=h('input',{type:'checkbox','aria-label':'Online lookups'}) as HTMLInputElement;
 onlineBox.checked=onlineLookupsEnabled();
 onlineBox.addEventListener('change',()=>{setOnlineLookups(onlineBox.checked);if(!onlineBox.checked)sponsorBlock=null;report(onlineBox.checked?'Online lookups on: lyrics, metadata and streaming sources may be contacted.':'Online lookups off. Nothing is sent to third-party services.');});
 const onlineToggle=h('label',{class:'music-label',title:'Allow lyrics, metadata and streaming lookups on third-party services (on by default)'},onlineBox,' Online lookups');
 const flowBtn=button('Music Flow',()=>openMusicFlow());
 flowBtn.className='nothing-pill';

 function extractDominantColor(t: AudioTrack): string {
  let hash = 0;
  const str = (t.title || '') + (t.artist || '') + (t.album || '');
  for (let i = 0; i < str.length; i++) {
   hash = (hash << 5) - hash + str.charCodeAt(i);
   hash |= 0;
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 80%, 46%)`;
 }

 const searchLabel=h('label',{class:'music-search'},svg(icons.search,20,{stroke:1.5}),search);
 const header=h('header',{class:'music-heading'},h('div',{},h('h2',{text:'Music Hub'}),subtitle),searchLabel,flowBtn,onlineToggle,theme);

 // Center Main Stage
 const mainStage=h('div',{class:'music-main-stage'},header,tabs,notice,content);

 // Right Collapsible Now Playing Canvas Drawer
 const drawer=h('aside',{class:'music-now-playing-drawer','aria-label':'Now playing drawer'});
 const isDrawerCollapsed=localStorage.getItem('anf_music_drawer_collapsed')==='1'||!current;
 const drawerHeader=h('div',{class:'music-drawer-header'},
  h('span',{class:'music-drawer-heading-text',text:'Now Playing'}),
  h('button',{type:'button',class:'music-drawer-toggle','aria-label':'Toggle Now Playing drawer',title:'Toggle Now Playing drawer',onclick:()=>{
   studioLayout.classList.toggle('drawer-collapsed'); if(studioLayout.classList.contains('drawer-collapsed')&&isYouTubeEmbedUrl(source))pause();
   const collapsed=studioLayout.classList.contains('drawer-collapsed');
   try{localStorage.setItem('anf_music_drawer_collapsed',collapsed?'1':'0');}catch{}
  }},svg(icons.chevronRight,16,{stroke:2}))
 );
 const drawerArt=h('div',{class:'music-drawer-art'});
 const drawerArtImg=h('img',{alt:'Cover art',class:'music-drawer-art-img',hidden:true,decoding:'async'});
 const drawerArtFallback=svg(icons.music,48,{stroke:1.2});
 const drawerPlayingBadge=h('span',{class:'music-drawer-status-badge',text:'READY'});
 drawerArt.append(drawerArtFallback,drawerArtImg,drawerPlayingBadge);

 const drawerMeta=h('div',{class:'music-drawer-meta'});
 const drawerTitle=h('strong',{class:'music-drawer-title',text:'No track playing'});
 const drawerArtist=h('span',{class:'music-drawer-artist',text:'Select a song to start listening'});
 const drawerAlbum=h('span',{class:'music-drawer-album'});
 drawerMeta.append(drawerTitle,drawerArtist,drawerAlbum);

 const drawerLyricsHud=h('div',{class:'music-drawer-lyrics-hud','aria-label':'Synced lyrics HUD'});
 const drawerLyricPrev=h('p',{class:'music-drawer-lyric-prev',style:'cursor:pointer',title:'Seek to previous line',onclick:()=>{
  if(lyrics.synced&&lyricIndex>0){audio.currentTime=lyrics.lines[lyricIndex-1].time!;paint();save();}
 }});
 const drawerLyricActive=h('p',{class:'music-drawer-lyric-active',text:'♪',style:'cursor:pointer',title:'Synced lyrics (click to seek or search)',onclick:()=>{
  if(lyrics.synced&&lyricIndex>=0){audio.currentTime=lyrics.lines[lyricIndex].time!;paint();save();}
  else if(!lyrics.synced){void lookupLyrics();}
 }});
 const drawerLyricNext=h('p',{class:'music-drawer-lyric-next',style:'cursor:pointer',title:'Seek to next line',onclick:()=>{
  if(lyrics.synced&&lyricIndex<lyrics.lines.length-1){audio.currentTime=lyrics.lines[lyricIndex+1].time!;paint();save();}
 }});
 drawerLyricsHud.append(drawerLyricPrev,drawerLyricActive,drawerLyricNext);

 const drawerActions=h('div',{class:'music-drawer-actions'});
 const drawerLikeBtn=h('button',{type:'button',class:'music-drawer-btn','aria-label':'Favorite',onclick:()=>{
  stopFade();fadeOutArmed=false;
  if(!current)return;
  prefs.favorites=prefs.favorites.includes(current.id)?prefs.favorites.filter(id=>id!==current!.id):[...prefs.favorites,current.id];
  save();paint();render();
 }},svg(icons.heart,16,{stroke:1.8}));
 const drawerDnaBtn=h('button',{type:'button',class:'music-drawer-btn','aria-label':'Track DNA',onclick:()=>{if(current)showMusicDna(current);}},h('span',{text:'DNA',style:'font-weight:700;font-size:10px;'}));
 const drawerEqBtn=h('button',{type:'button',class:'music-drawer-btn','aria-label':'Equalizer',onclick:()=>openEqModal()},svg(icons.sliders,16,{stroke:1.8}));
 drawerActions.append(drawerLikeBtn,drawerDnaBtn,drawerEqBtn);

 drawer.append(drawerHeader,drawerArt,drawerMeta,drawerLyricsHud,drawerActions);

 const studioLayout=h('div',{class:'music-studio-layout'+(isDrawerCollapsed?' drawer-collapsed':'')});
 studioLayout.append(mainStage,drawer);

 root.append(ambient,studioLayout,files,folder);
 applyTheme();

 const fullPlayer=h('dialog',{class:'music-player music-full-player','aria-label':'Now playing'});
 const dock=h('aside',{class:'music-player',hidden:true,'aria-label':'Music player'}),dockArt=h('div',{class:'music-player-art'}),dockTitle=h('strong'),dockArtist=h('span',{class:'music-now-artist'}),dockLyric=h('span',{class:'music-now-lyric'}),dockBadge=h('span',{class:'music-badge-pill',hidden:true});
 const miniVis=createVisualizer(8,'music-visualizer-mini');
 const fullVis=createVisualizer(24,'music-visualizer-full');
 let visMode:'spectrum'|'waveform'='spectrum';
 try{visMode=(localStorage.getItem('anf-vis-mode') as any)||'spectrum';}catch{}
 function toggleVisMode(){
  visMode=visMode==='spectrum'?'waveform':'spectrum';
  try{localStorage.setItem('anf-vis-mode',visMode);}catch{}
  visModeBtn.textContent='Vis: '+(visMode==='spectrum'?'Spectrum':'Waveform');
  report('Visualizer mode: '+(visMode==='spectrum'?'Frequency Spectrum':'Oscilloscope Waveform')+'.');
 }
 const visModeBtn=button('Vis: '+(visMode==='spectrum'?'Spectrum':'Waveform'),toggleVisMode);
 fullVis.style.cursor='pointer';
 fullVis.title='Click to switch between Spectrum and Oscilloscope Waveform';
 fullVis.addEventListener('click',toggleVisMode);
 const toggle=button('Play',async()=>{if(!current)return;if(isPaused())await resume();else pause();},'play');
 const stopBtn=button('Stop',()=>stop(),'stop');
 const like=button('Like track',()=>{if(!current)return;prefs.favorites=prefs.favorites.includes(current.id)?prefs.favorites.filter(id=>id!==current!.id):[...prefs.favorites,current.id];save();paint();render();},'heart');
 const seek=h('input',{type:'range',min:0,max:1,step:.1,value:0,'aria-label':'Music position','aria-valuemin':'0','aria-valuemax':'1'}),elapsed=h('span',{text:'0:00'}),total=h('span',{text:'0:00',title:'Click or press T to toggle total / remaining time',style:'cursor:pointer',onclick:()=>{prefs.showRemaining=!prefs.showRemaining;save();paint();}}),volume=h('input',{type:'range',min:0,max:1,step:.01,value:prefs.volume,'aria-label':'Music volume','aria-valuemin':'0','aria-valuemax':'100'}),volumeLabel=h('span',{class:'music-volume-label',text:Math.round(prefs.volume*100)+'%','aria-hidden':'true'});
 const mute=button('Mute volume',()=>{audio.muted=!audio.muted;mute.setAttribute('aria-pressed',String(audio.muted));mute.textContent=audio.muted?'Unmute':'Mute';volumeLabel.textContent=audio.muted?'Muted':Math.round(audio.volume*100)+'%';});
 const speed=h('select',{'aria-label':'Playback speed'},...[.75,1,1.25,1.5,1.75,2].map(n=>h('option',{value:String(n),text:n+'×'})));speed.value=String(prefs.speed);
 const sleep=h('select',{'aria-label':'Sleep timer'},...[['0','Off'],['15','15 min'],['30','30 min'],['45','45 min'],['60','60 min'],['tracks:1','After 1 track'],['tracks:2','After 2 tracks'],['tracks:3','After 3 tracks'],['tracks:5','After 5 tracks'],['tracks:10','After 10 tracks'],['end','End of track'],['chapter','End of chapter']].map(([value,text])=>h('option',{value,text})));
 let sleepTimer:ReturnType<typeof setTimeout>|undefined;
 let sleepCountdownInterval:ReturnType<typeof setInterval>|undefined;
 let sleepTargetTime:number|null=null;
 const sleepCountdown=h('span',{class:'music-sleep-countdown',text:''});
 function clearCountdown(){
  if(sleepCountdownInterval){clearInterval(sleepCountdownInterval);sleepCountdownInterval=undefined;}
  sleepTargetTime=null;
  sleepCountdown.textContent='';
 }
 function updateCountdown(){
  if(!sleepTargetTime){clearCountdown();return;}
  const remSec=Math.max(0,Math.round((sleepTargetTime-Date.now())/1000));
  if(remSec<=0){clearCountdown();return;}
  const m=Math.floor(remSec/60),s=remSec%60;
  sleepCountdown.textContent=`⏱ ${m}:${s.toString().padStart(2,'0')}`;
 }
 let chapterStopAt:number|null=null;
 function clearChapterSleep(){chapterStopAt=null;clearCountdown();}
 function armSleepChoice(v:string){
  if(v.startsWith('tracks:')){clearChapterSleep();if(sleepTimer){clearTimeout(sleepTimer);sleepTimer=undefined;}sleepTracksRemaining=Number(v.slice(7))||null;report('Sleep timer will stop after '+sleepTracksRemaining+' track'+(sleepTracksRemaining===1?'':'s')+'.');return;}
  sleepTracksRemaining=null;
  if(v==='chapter'){armChapterSleep();return;}
  if(v==='end'){clearChapterSleep();if(sleepTimer){clearTimeout(sleepTimer);sleepTimer=undefined;}report('Sleep timer will stop at end of track.');return;}
  armSleep(Number(v));
 }
 sleep.addEventListener('change',()=>{armSleepChoice(sleep.value);updateChips();});
 function armSleep(minutes:number){
  clearChapterSleep();
  clearCountdown();
  if(sleepTimer)clearTimeout(sleepTimer);
  sleepTimer=undefined;
  audioDsp.resetFade();
  if(!Number.isFinite(minutes)||minutes<=0){report('');return;}
  const ms=minutes*60*1000;
  sleepTargetTime=Date.now()+ms;
  updateCountdown();
  sleepCountdownInterval=setInterval(updateCountdown,1000);
  const fadeSeconds=Math.min(10,Math.max(2,Math.floor(minutes*2)));
  const fadeStartMs=Math.max(0,ms-fadeSeconds*1000);
  sleepTimer=setTimeout(()=>{
   audioDsp.fade(0,fadeSeconds);
   setTimeout(()=>{
    pause();
    audioDsp.resetFade();
    sleep.value='0';
    clearCountdown();
    updateChips();
    report('Sleep timer gently ended playback.');
   },fadeSeconds*1000);
  },fadeStartMs);
  report('Sleep timer set for '+minutes+' minutes.');
 }
 function armChapterSleep(){
  if(sleepTimer){clearTimeout(sleepTimer);sleepTimer=undefined;}
  const at=chapterEndAt(current?.chapters,audio.currentTime||0,duration());
  if(at===null){clearChapterSleep();sleep.value='end';report('No chapters in this track. Sleep timer will stop at end of track.');updateChips();return;}
  chapterStopAt=at;
  sleep.value='chapter';
  report('Sleep timer will stop at the end of this chapter.');
  updateChips();
 }

 const speedChips=h('div',{class:'music-speed-chips','aria-label':'Playback speed chips'});
 for(const s of [.75,1,1.25,1.5,2]){
  const b=h('button',{type:'button',class:'music-chip'+(prefs.speed===s?' active':''),text:s+'×',onclick:()=>{sample();audio.playbackRate=prefs.speed=s;ensurePreservesPitch(audio, true);speed.value=String(s);resetClock();save();updateChips();}});
  b.dataset.speed=String(s);
  speedChips.append(b);
 }

 const sleepChips=h('div',{class:'music-sleep-chips','aria-label':'Sleep timer chips'});
 for(const [v,label] of [['0','Off'],['15','15m'],['30','30m'],['45','45m'],['60','60m'],['tracks:3','3 tracks'],['end','End'],['chapter','Chapter']]){
  const b=h('button',{type:'button',class:'music-chip'+(sleep.value===v?' active':''),text:label,onclick:()=>{sleep.value=v;armSleepChoice(v);updateChips();}});
  b.dataset.sleep=v;
  sleepChips.append(b);
 }

 const eqChips=h('div',{class:'music-speed-chips music-eq-chips','aria-label':'Equalizer preset chips'});
 const eqPresetsList: [EqPresetName, string][] = [
  ['Flat', 'Flat'],
  ['Bass Boost', 'Bass'],
  ['Vocal Clarity', 'Vocal'],
  ['Acoustic', 'Acoustic'],
  ['Podcast / Audiobook Voice Clarifier', 'Voice Clarifier']
 ];
 for(const [name, label] of eqPresetsList){
  const b=h('button',{
   type:'button',
   class:'music-chip'+(audioDsp.getCurrentPreset()===name?' active':''),
   text:label,
   title:EQ_PRESETS[name].description,
   onclick:()=>{audioDsp.applyPreset(name);updateChips();}
  });
  b.dataset.eq=name;
  eqChips.append(b);
 }

 const crossfadeChips=h('div',{class:'music-sleep-chips','aria-label':'Crossfade transition chips'});
 for(const [sec, label] of [[0,'Off'],[2,'2s'],[4,'4s'],[6,'6s'],[8,'8s'],[12,'12s']] as const){
  const b=h('button',{
   type:'button',
   class:'music-chip'+(audioDsp.getCrossfadeDuration()===sec?' active':''),
   text:label,
   title:sec===0?'Gapless playback without crossfade':`Smooth ${sec}s crossfade between tracks`,
   onclick:()=>{
    audioDsp.setCrossfadeDuration(sec);
    prefs.fade=sec;
    save();
    updateChips();
    report(sec===0?'Crossfade disabled (gapless playback).':`Crossfade set to ${sec} seconds.`);
   }
  });
  b.dataset.crossfade=String(sec);
  crossfadeChips.append(b);
 }

 const abLoop=new AbLoopEngine();
 const loopStatusBtn=button(abLoop.formatStatus(),()=>{
  abLoop.toggle();
  updateLoopChips();
  report(abLoop.getState().enabled?'A-B Loop enabled.':'A-B Loop paused.');
 });
 const loopChips=h('div',{class:'music-sleep-chips music-loop-chips','aria-label':'A-B Loop chips'});
 function updateLoopChips(){
  loopStatusBtn.textContent=abLoop.formatStatus();
  loopStatusBtn.classList.toggle('active',abLoop.getState().enabled);
 }
 loopChips.append(
  button('A',()=>{
   abLoop.setPointA(audio.currentTime);
   report('A set at '+durationText(audio.currentTime)+'.');
   updateLoopChips();
  }),
  button('B',()=>{
   abLoop.setPointB(audio.currentTime);
   report('B set at '+durationText(audio.currentTime)+'.');
   updateLoopChips();
  }),
  loopStatusBtn,
  button('Clear',()=>{
   abLoop.clear();
   report('A-B Loop cleared.');
   updateLoopChips();
  })
 );

 function openEqModal(){
  const dlg=createEqDialog(audioDsp);
  document.body.append(dlg);
  dlg.showModal();
 }

 function updateChips(){
  for(const el of root.querySelectorAll<HTMLElement>('.music-chip[data-speed], .music-player .music-chip[data-speed]'))el.classList.toggle('active',Number(el.dataset.speed)===prefs.speed);
  for(const el of root.querySelectorAll<HTMLElement>('.music-chip[data-sleep], .music-player .music-chip[data-sleep]'))el.classList.toggle('active',el.dataset.sleep===sleep.value);
  const curPreset=audioDsp.getCurrentPreset();
  for(const el of document.querySelectorAll<HTMLElement>('.music-chip[data-eq]'))el.classList.toggle('active',el.dataset.eq===curPreset);
   const curFade=audioDsp.getCrossfadeDuration();
   for(const el of document.querySelectorAll<HTMLElement>('.music-chip[data-crossfade]'))el.classList.toggle('active',Number(el.dataset.crossfade)===curFade);
 }
 audioDsp.subscribe(()=>updateChips());
 const shuffle=button('Shuffle queue',()=>{prefs.shuffle=!prefs.shuffle;if(prefs.shuffle){prefs.originalQueue=[...queue];queue=[...(current?[current.id]:[]),...shuffled(queue.filter(id=>id!==current?.id))];}else queue=reconcileQueue(prefs.originalQueue,tracks.map(t=>t.id),false);save();paint();renderQueue();},'shuffle');
 const repeat=button('Repeat off',()=>{prefs.repeat=({off:'all',all:'track',track:'off'} as const)[prefs.repeat];save();paint();},'repeat');
 const repeatCountSelect=h('select',{'aria-label':'Repeat track N times'},...[0,1,2,3,5,10].map(n=>h('option',{value:String(n),text:n===0?'Off':String(n)})));repeatCountSelect.value=String(prefs.repeatCount);repeatCountSelect.addEventListener('change',()=>{prefs.repeatCount=Number(repeatCountSelect.value)||0;repeatRemaining=prefs.repeatCount;save();report(prefs.repeatCount?'This track will repeat '+prefs.repeatCount+' extra time'+(prefs.repeatCount===1?'':'s')+'.':'Repeat-N off.');});
 const queuePanel=h('div',{class:'music-queue',hidden:true,'aria-label':'Playback queue'});

 // Lyrics show in the full player only. Synced lines highlight as the track plays; clicking one seeks there.
 const lyricsPanel=h('div',{class:'music-lyrics',role:'region','aria-label':'Lyrics'});
 let lyrics:Lyrics={synced:false,lines:[]},lyricRows:HTMLElement[]=[],lyricIndex=-2;
 
 async function lookupLyrics(){
  stopFade();fadeOutArmed=false;
  if(!current)return;
  if(!onlineLookupsEnabled()){report(ONLINE_LOOKUPS_OFF);return;}
  report('Searching LRCLIB for synced lyrics...');
  try{
   const online=await fetchOnlineLyrics({title:current.title,artist:current.artist,album:current.album,duration:current.duration});
   if(online){
    current.lyrics=online;
    if(!current.id.startsWith('m3u:'))await library.put(current);
    renderLyrics();
    paintLyrics();
    report('Synced lyrics loaded from LRCLIB.');
   }else{
    report('No online lyrics found for '+current.title+'.');
   }
  }catch(err){
   report('Lyrics search failed: '+String(err));
  }
 }

 async function showMusicDna(t: AudioTrack) {
  const overlay = h('div', { class: 'music-dna-overlay' });
  const modal = h('div', { class: 'music-dna-modal liquid-glass' });
  modal.replaceChildren(
   h('div', { class: 'music-dna-header' },
    h('div', {},
     h('h3', { text: t.title }),
     h('span', { class: 'music-dna-badge', text: 'Fetching Music DNA...' })
    ),
    button('Close', () => { overlay.remove(); })
   ),
   h('p', { class: 'music-muted', text: 'Connecting to Genius & Wikipedia knowledge archives...' })
  );
  overlay.append(modal);
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  document.body.append(overlay);

  try {
   const dna = await echoDna.fetchMusicDna({ title: t.title, artist: t.artist, album: t.album });
   modal.replaceChildren(
    h('div', { class: 'music-dna-header' },
     h('div', {},
      h('h3', { text: dna.songTitle }),
      h('span', { class: 'music-dna-badge', text: 'DNA Source: ' + dna.source.toUpperCase() })
     ),
     button('Close', () => { overlay.remove(); })
    ),
    h('div', { class: 'music-dna-section' },
     h('h4', { text: 'About This Song & Backstory' }),
     h('p', { text: dna.meaning })
    ),
    h('div', { class: 'music-dna-section' },
     h('h4', { text: 'Artist Context (' + dna.artistName + ')' }),
     h('p', { text: dna.artistBio })
    ),
    ...(dna.albumName ? [h('div', { class: 'music-dna-section' },
     h('h4', { text: 'Album' }),
     h('p', { text: dna.albumName })
    )] : [])
   );
  } catch (err) {
   modal.replaceChildren(
    h('div', { class: 'music-dna-header' },
     h('h3', { text: t.title }),
     button('Close', () => { overlay.remove(); })
    ),
    h('p', { class: 'music-notice', text: 'Could not fetch Music DNA: ' + String(err) })
   );
  }
 }

 function openMusicFlow() {
  if (!tracks.length) {
   report('Add tracks to your library first to enter Music Flow.');
   return;
  }

  const overlay = h('div', { class: 'music-flow-overlay' });
  const viewport = h('div', { class: 'music-flow-viewport' });
  const flowArtUrls: string[] = [];

  const flowCandidates: MusicFlowItem[] = tracks.map(t => audioTrackToFlowItem(t));
  const filtered = filterMusicFlowCandidates(flowCandidates);
  const ranked = rankMusicFlowCandidates(
   filtered,
   [],
   new Set(prefs.favorites),
   new Set()
  );

  const topbar = h('div', { class: 'music-flow-topbar' },
   h('span', { class: 'nothing-pill', text: 'Music Flow · Reel' }),
   button('Close Flow', () => { for (const url of flowArtUrls) URL.revokeObjectURL(url); flowArtUrls.length = 0; overlay.remove(); })
  );

  function renderCard(item: MusicFlowItem) {
   const cardEl = h('div', { class: 'music-flow-card' });
   const backdrop = h('div', {
    class: 'music-flow-backdrop',
    style: 'background: #12181a;'
   });
   const scrim = h('div', { class: 'music-flow-scrim' });

   const artContainer = h('div', { class: 'music-flow-artwork-container' });
   if (safeHttpsUrl(item.coverUrl)) {
    const flowImg = h('img', { alt: item.title });
    artContainer.append(flowImg);
    void resolveHubCover(item.coverUrl).then(src => {
     if (!src) return;
     flowImg.src = src;
     backdrop.style.backgroundImage = cssUrl(src);
     if (src.startsWith('blob:')) flowArtUrls.push(src);
    });
   } else {
    artContainer.append(svg(icons.music, 64, { stroke: 1.2 }));
   }
   const glyph = h('div', { class: 'music-flow-play-glyph' }, svg(icons.play, 28, { stroke: 2 }));
   artContainer.append(glyph);

   const lyricsHud = h('div', { class: 'music-flow-lyrics-hud' });
   const flowTrack = tracks.find(x => x.id === item.id);
   const flowLyrics = flowTrack?.lyrics ? parseLyrics(flowTrack.lyrics) : { synced: false, lines: [] };
   const hasSynced = flowLyrics.synced && flowLyrics.lines.length > 0;
   const currentLine = h('div', { class: 'music-flow-current-line', text: hasSynced ? flowLyrics.lines[0].text : item.title });
   const nextLine = h('div', { class: 'music-flow-next-line', text: hasSynced ? (flowLyrics.lines[1]?.text ?? '') : item.artist });
   if (hasSynced) {
    const paintFlowLyrics = () => {
     if (!overlay.isConnected) return;
     if (current?.id === item.id) {
      const i = Math.max(0, activeLine(flowLyrics, audio.currentTime || 0));
      currentLine.textContent = flowLyrics.lines[i]?.text ?? '';
      nextLine.textContent = flowLyrics.lines[i + 1]?.text ?? '';
     }
    };
    const flowTimer = setInterval(() => {
     if (!overlay.isConnected) { clearInterval(flowTimer); return; }
     paintFlowLyrics();
    }, 500);
    const expandBtn = h('button', { type: 'button', class: 'music-expand-lyrics', text: 'Expand lyrics', title: 'Enlarge current line and show next', 'aria-expanded': 'false', onclick: () => {
     const expanded = lyricsHud.classList.toggle('expanded');
     expandBtn.textContent = expanded ? 'Collapse' : 'Expand lyrics';
     expandBtn.setAttribute('aria-expanded', String(expanded));
    }, onkeydown: (e: Event) => {
     if ((e as KeyboardEvent).key === 'Escape' && lyricsHud.classList.contains('expanded')) {
      lyricsHud.classList.remove('expanded');
      expandBtn.textContent = 'Expand lyrics';
      expandBtn.setAttribute('aria-expanded', 'false');
      expandBtn.focus();
     }
    }});
    lyricsHud.append(expandBtn, currentLine, nextLine);
   } else {
    lyricsHud.append(currentLine, nextLine);
   }

   const meta = h('div', { class: 'music-flow-meta' });
   const title = h('h3', { class: 'music-flow-title', text: item.title });
   const artistRow = h('div', { class: 'music-flow-artist-row' });
   artistRow.append(h('span', { class: 'music-flow-artist', text: item.artist }));
   meta.append(title, artistRow);

   const actionRow = h('div', { class: 'music-flow-action-row' });
   const likeBtn = h('button', {
    type: 'button',
    class: 'music-flow-action-btn',
    'aria-label': 'Like',
    onclick: (e: Event) => {
     e.stopPropagation();
     prefs.favorites = prefs.favorites.includes(item.id)
      ? prefs.favorites.filter(id => id !== item.id)
      : [...prefs.favorites, item.id];
     save();
     likeBtn.style.color = prefs.favorites.includes(item.id) ? 'var(--accent, #79e4b4)' : '#ffffff';
    }
   }, svg(icons.heart, 20, { stroke: 1.8 }));
   if (prefs.favorites.includes(item.id)) likeBtn.style.color = 'var(--accent, #79e4b4)';

   const dnaBtn = h('button', {
    type: 'button',
    class: 'music-flow-action-btn',
    'aria-label': 'Music DNA',
    title: 'Music DNA',
    onclick: (e: Event) => {
     e.stopPropagation();
     const trk = tracks.find(x => x.id === item.id);
     if (trk) showMusicDna(trk);
    }
   }, h('span', { text: 'DNA', style: 'font-size: 10px; font-weight: 800;' }));

   actionRow.append(likeBtn, dnaBtn);

   artContainer.onclick = async () => {
    const trk = tracks.find(x => x.id === item.id);
    if (trk) {
     if (current?.id === trk.id && !audio.paused) {
      pause();
      glyph.style.opacity = '1';
     } else {
      if(await playTrack(trk, tracks)===false)return;
      glyph.style.opacity = '0';
     }
    }
   };

   const contentWrap = h('div', { class: 'music-flow-content' });
   contentWrap.append(lyricsHud, artContainer, meta, actionRow);

   cardEl.append(backdrop, scrim, contentWrap);
   return cardEl;
  }

  for (let i = 0; i < ranked.length; i++) {
   viewport.append(renderCard(ranked[i]));
  }

  overlay.append(topbar, viewport);
  document.body.append(overlay);
 }

 function renderLyrics(){
  lyrics=current?.lyrics?parseLyrics(current.lyrics):{synced:false,lines:[]};
  lyricIndex=-2;
  lyricRows=lyrics.lines.map(line=>lyrics.synced
   ?h('button',{type:'button',class:'music-lyric',text:line.text||'♪',onclick:()=>{audio.currentTime=line.time!;paint();save();}})
   :h('p',{class:'music-lyric',text:line.text})
  );
  lyricsPanel.replaceChildren(
   ...(lyricRows.length
    ?[
      h('div',{class:'music-lyrics-header'},
       h('span',{class:'music-lyrics-badge',text:lyrics.synced?'Synced (MKR / LRCLIB)':'Plain lyrics'}),
       lyrics.synced?h('span',{class:'music-lyrics-hint',text:'Click any line to seek playback'}):null
      ),
      ...lyricRows
     ]
    :[
      h('div',{class:'music-lyrics-empty'},
       h('p',{text:'No lyrics for this track. Import a .lrc file or search online with MKR Music.'}),
       button('Find Synced Lyrics (MKR)',lookupLyrics)
      )
     ]
   )
  );
 }

 function paintLyrics(){
  if(current){const glance=currentLyric({title:current.title,playing:!isPaused(),positionSec:isYouTubeEmbedUrl(source)?Number.NaN:audio.currentTime||0,lyrics});dockLyric.textContent=glance.kind==='line'?'♪ '+glance.text:glance.note;}
  if(!lyrics.synced||!lyrics.lines.length){
   drawerLyricPrev.textContent='';
   drawerLyricActive.innerHTML='<span class="music-no-lyrics-title">♪ No synchronized lyrics</span><span class="music-no-lyrics-sub">Click "Find lyrics" below to search</span>';
   drawerLyricNext.textContent='';
   drawerLyricsHud.classList.add('no-synced-lyrics');
   return;
  }
  drawerLyricsHud.classList.remove('no-synced-lyrics');
  const i=activeLine(lyrics,audio.currentTime||0);
  if(i>=0&&lyrics.lines[i]){
   drawerLyricPrev.textContent=i>0?lyrics.lines[i-1].text:'';
   drawerLyricActive.textContent=lyrics.lines[i].text;
   drawerLyricNext.textContent=i<lyrics.lines.length-1?lyrics.lines[i+1].text:'';
  }else{
   drawerLyricPrev.textContent='';
   drawerLyricActive.innerHTML='<span class="music-no-lyrics-title">♪ No synchronized lyrics</span><span class="music-no-lyrics-sub">Click "Find lyrics" below to search</span>';
   drawerLyricNext.textContent='';
   drawerLyricsHud.classList.add('no-synced-lyrics');
  }
  if(i===lyricIndex)return;
  lyricRows[lyricIndex]?.classList.remove('active');
  lyricRows[lyricIndex]?.removeAttribute('aria-current');
  lyricIndex=i;
  const row=lyricRows[i];
  if(!row)return;
  row.classList.add('active');
  row.setAttribute('aria-current','true');
  if(fullPlayer.open)lyricsPanel.scrollTo({top:row.offsetTop-(lyricsPanel.clientHeight-row.offsetHeight)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }

 dock.append(
  islandExtras(),
  h('div',{class:'music-now'},dockArt,h('button',{class:'music-now-info',type:'button','aria-label':'Open full player',onclick:()=>openFullPlayer()},h('div',{style:'display:flex;align-items:center;min-width:0'},dockTitle,dockBadge),dockArtist,dockLyric),miniVis,like),
  h('div',{class:'music-transport'},h('div',{class:'music-controls'},shuffle,button('Previous track',()=>step(-1),'previous'),toggle,button('Next track',()=>step(1),'next'),repeat,Object.assign(button('Equalizer',()=>openEqModal(),'eq'),{className:'music-eq-dock'}),Object.assign(button('Expand player',()=>openFullPlayer(),'expand'),{className:'music-expand-dock'})),h('div',{class:'music-progress'},elapsed,seek,total)),
  h('div',{class:'music-extras'},stopBtn,button('Back 15s',()=>{audio.currentTime=Math.max(0,audio.currentTime-15);save();paint();}),button('Forward 30s',()=>{audio.currentTime=Math.min(duration(),audio.currentTime+30);save();paint();}),button('Show queue',()=>{queuePanel.hidden=!queuePanel.hidden;renderQueue();},'queue'),button('Clear queue',()=>{queue=current?[current.id]:[];save();renderQueue();report('Queue cleared.');}),button('Radio',()=>{if(current)void run(()=>startRadio(current!));}),button('DNA',()=>{if(current)void showMusicDna(current);}),button('Flow',()=>openMusicFlow()),button('Find lyrics',lookupLyrics),button('EQ',()=>openEqModal(),'eq'),button('Lock screen',()=>void run(playOnLockScreen)),h('label',{class:'music-speed'},'Speed',speed),h('label',{class:'music-sleep'},'Sleep',sleep,sleepCountdown),h('label',{class:'music-sleep'},'Repeat ×',repeatCountSelect),h('label',{class:'music-volume'},'Volume',volume,volumeLabel),mute),
  queuePanel,
  lyricsPanel
 );
 const clearIsland=button('Clear player',()=>{stop();suspended=true;dock.hidden=true;dock.classList.remove('music-island-pinned');document.body.classList.remove('has-music-player');report('Player cleared.');});
 like.classList.add('music-island-like');clearIsland.className='music-island-clear';clearIsland.textContent='×';clearIsland.title='Clear player';
 dock.querySelector('.music-now')?.append(clearIsland);
 dock.addEventListener('click',e=>{if(!dock.classList.contains('music-island-mini'))return;const t=e.target as HTMLElement;if(t.closest('.music-now-info')){e.preventDefault();e.stopPropagation();dock.classList.toggle('music-island-pinned');dock.setAttribute('aria-expanded',String(dock.classList.contains('music-island-pinned')));}else if(!t.closest('button,input,select,a')){dock.classList.toggle('music-island-pinned');dock.setAttribute('aria-expanded',String(dock.classList.contains('music-island-pinned')));}},true);
 const syncIsland=()=>{const mini=islandMiniForView(document.body.classList.contains('music-view'));dock.classList.toggle('music-island-mini',mini);if(!mini)dock.classList.remove('music-island-pinned');dock.setAttribute('aria-label',mini?'Music player, minimized. Hover or click to expand.':'Music player');dock.setAttribute('aria-expanded',String(!mini||dock.classList.contains('music-island-pinned')));};
 document.addEventListener('anf-view-changed',syncIsland);syncIsland();
 document.body.append(dock);dock.classList.add('music-island-idle');dock.hidden=false; // idle greeting pill until a track is selected

 const playerParts=Array.from(dock.children);
 function openFullPlayer(){
  if(!current||fullPlayer.open)return;
  fullPlayer.replaceChildren(
   button('Close player',()=>fullPlayer.close()),
   fullVis,
   ...playerParts,
   h('div',{class:'music-full-chips'},
    h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Playback'}),
     Object.assign(button(prefs.autoplay!==false?'Auto-play: On':'Auto-play: Off',()=>{
      prefs.autoplay=prefs.autoplay===false?true:false;
      save();
      openFullPlayer();
      report(prefs.autoplay?'Auto-play enabled: similar songs will continue playing.':'Auto-play disabled.');
     }),{className:'music-chip'+(prefs.autoplay!==false?' active':''),title:'Spotify-style infinite autoplay of similar music'}),
     Object.assign(button(audioDsp.isVolumeNormalizationEnabled()?'Loudness: Level':'Loudness: Off',()=>{
      const next=!audioDsp.isVolumeNormalizationEnabled();
      audioDsp.setVolumeNormalization(next);
      openFullPlayer();
      report(next?'Volume normalization on (Spotify loudness leveling).':'Volume normalization off.');
     }),{className:'music-chip'+(audioDsp.isVolumeNormalizationEnabled()?' active':''),title:'Spotify-style volume normalization'})
    ),
    h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Speed'}),speedChips),
    h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Sleep'}),sleepChips,sleepCountdown),
    h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Crossfade'}),crossfadeChips),
     h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'A-B Loop'}),loopChips),
     h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'EQ Presets'}),eqChips,button('EQ Sliders',()=>openEqModal(),'eq'),visModeBtn)
   )
  );
  dock.hidden=true;
  fullPlayer.showModal();
  lyricIndex=-2;
  paintLyrics();
 }
 fullPlayer.addEventListener('close',()=>{queuePanel.hidden=true;dock.append(...playerParts);dock.hidden=!current||suspended;});
 document.body.append(fullPlayer);

 function save(){saveListening();prefs.queue=[...queue];prefs.current=current?.id;prefs.position=audio.readyState?audio.currentTime:pending;try{localStorage.setItem('anf-music-player',JSON.stringify(prefs));}catch{report('Could not save your listening position. Check device storage.');}}
 function duration(){return Number.isFinite(audio.duration)?audio.duration:current?.duration||0;}

 let visRaf:number|undefined;
 function startVisLoop(){
  if(visRaf!==undefined||typeof requestAnimationFrame==='undefined')return;
  const tick=()=>{
   if(audio.paused||playbackState!=='playing'){
    miniVis.classList.remove('realtime');
    fullVis.classList.remove('realtime');
    visRaf=undefined;
    return;
   }
   if(visMode==='waveform'){
    const wave=audioDsp.getTimeDomainData();
    if(wave&&wave.length>0){
     let hasEnergy=false;
     const fullBars=fullVis.children;
     if(fullBars&&fullBars.length){
      const step=Math.max(1,Math.floor(wave.length/fullBars.length));
      for(let i=0;i<fullBars.length;i++){
       const idx=Math.min(wave.length-1,i*step);
       const v=wave[idx]||128;
       const dev=Math.abs(v-128);
       if(dev>3)hasEnergy=true;
       const pct=Math.max(10,Math.min(100,Math.round((dev/128)*100)*2));
       (fullBars[i] as HTMLElement).style?.setProperty?.('--bar-h',pct+'%');
      }
     }
     fullVis.classList.toggle('realtime',hasEnergy);
    }
   }else{
   const freq=audioDsp.getFrequencyData();
   if(freq&&freq.length>0){
    let hasEnergy=false;
    const miniBars=miniVis.children;
    if(miniBars&&miniBars.length){
     const step=Math.floor(freq.length/miniBars.length);
     for(let i=0;i<miniBars.length;i++){
      const v=freq[i*step]||0;
      if(v>10)hasEnergy=true;
      const pct=Math.max(12,Math.round((v/255)*100));
      (miniBars[i] as HTMLElement).style?.setProperty?.('--bar-h',pct+'%');
     }
    }
    const fullBars=fullVis.children;
    if(fullBars&&fullBars.length){
     const step=Math.max(1,Math.floor(freq.length/fullBars.length));
     for(let i=0;i<fullBars.length;i++){
      const idx=Math.min(freq.length-1,i*step);
      const v=freq[idx]||0;
      if(v>10)hasEnergy=true;
      const pct=Math.max(10,Math.round((v/255)*100));
      (fullBars[i] as HTMLElement).style?.setProperty?.('--bar-h',pct+'%');
     }
    }
    miniVis.classList.toggle('realtime',hasEnergy);
    fullVis.classList.toggle('realtime',hasEnergy);
   }
   }
   visRaf=requestAnimationFrame(tick);
  };
  visRaf=requestAnimationFrame(tick);
 }
 function stopVisLoop(){
  if(visRaf!==undefined&&typeof cancelAnimationFrame!=='undefined'){
   cancelAnimationFrame(visRaf);
   visRaf=undefined;
  }
  miniVis.classList.remove('realtime');
  fullVis.classList.remove('realtime');
 }
 let paintedPlaying:boolean|undefined;
 function paint(){
  mute.setAttribute('aria-pressed',String(audio.muted));mute.textContent=audio.muted?'Unmute':'Mute';
  shuffle.setAttribute('aria-pressed',String(prefs.shuffle));
  repeat.setAttribute('aria-pressed',String(prefs.repeat!=='off'));
  repeat.setAttribute('aria-label','Repeat '+prefs.repeat);
  repeat.title='Repeat '+prefs.repeat;
  const playing=!isPaused()&&playbackState==='playing';
  dock.classList.toggle('music-island-idle',!current);if(!current&&!suspended&&!fullPlayer.open)dock.hidden=false;
  publishNowPlaying(current?{title:current.title,artist:current.artist,playing,positionSec:isYouTubeEmbedUrl(source)?Number.NaN:audio.currentTime||0,durationSec:duration()||undefined,lyrics}:null,notchControls);
  miniVis.classList.toggle('playing',playing);
  fullVis.classList.toggle('playing',playing);if(playing)startVisLoop();else stopVisLoop();
  updateChips();
  if(paintedPlaying!==playing){
   paintedPlaying=playing;
   toggle.replaceChildren(svg(icons[playing?'pause':'play'],22,{stroke:1.8}));
   toggle.setAttribute('aria-label',playing?'Pause':'Play');
   toggle.title=playing?'Pause':'Play';
   toggle.classList.add('music-play');
  }
  seek.max=String(duration()||1);
  seek.value=String(audio.currentTime||0);
  const pct=duration()>0?Math.round(audio.currentTime/duration()*100):0;
  elapsed.textContent=pct ? durationText(audio.currentTime||0)+' · '+pct+'%' : durationText(audio.currentTime||0);
  const rem=Math.max(0,duration()-(audio.currentTime||0));
  const durText=durationText(duration());
  const remText=rem>0?durationText(rem):'';
  if(prefs.showRemaining&&remText){
   total.textContent='-'+remText;
   total.title='Remaining time (click for total)';
  }else{
   total.textContent=durText+(remText?' (-'+remText+')':'');
   total.title='Total time (click for remaining)';
  }
  seek.setAttribute('aria-valuetext',elapsed.textContent+' of '+total.textContent);
  like.setAttribute('aria-pressed',String(!!current&&prefs.favorites.includes(current.id)));
  dockTitle.textContent=current?.title||'';
  if(current){
   const badge=trackBadge(current);
   dockBadge.textContent=badge.label;
   dockBadge.className='music-badge-pill badge-'+badge.kind;
   dockBadge.hidden=false;
  }else{
   dockBadge.hidden=true;
  }
  const nextId=current?nextTrack(queue,current.id,prefs.repeat,false):undefined;
  const next=nextId?tracks.find(t=>t.id===nextId):undefined;
  const qIndex=current?queue.indexOf(current.id):-1;
  const qPos=qIndex>=0&&queue.length>1?' · '+(qIndex+1)+'/'+queue.length:''; const tracksLeft=qIndex>=0?Math.max(0,queue.length-qIndex-1):0; const leftLabel=tracksLeft>0?' · '+tracksLeft+' track'+(tracksLeft>1?'s':'')+' left':''; const remQueue=qIndex>=0?queue.slice(qIndex+1).reduce((sum,id)=>{const t=tracks.find(tr=>tr.id===id);return sum+(t?.duration||0);},0):0; const totalQueue=queue.reduce((sum,id)=>{const t=tracks.find(tr=>tr.id===id);return sum+(t?.duration||0);},0); const remQueueLabel=remQueue>0?' · '+durationText(remQueue)+' left in queue':''; const totalQueueLabel=totalQueue>0&&queue.length>1?' · total queue '+durationText(totalQueue):''; const playedQueue=Math.max(0,totalQueue - remQueue - rem); const queuePct=totalQueue>0?Math.round((playedQueue/totalQueue)*100):0; const remQueuePct=totalQueue>0?Math.round((remQueue/totalQueue)*100):0; const queuePctLabel=queuePct>0&&queue.length>1?' · queue '+queuePct+'% complete'+(remQueuePct>0?' · '+remQueuePct+'% left in queue':''):'';
  const trackLabel=current?.trackNo?(current.trackOf?current.trackNo+'/'+current.trackOf:'#'+current.trackNo):''; const discLabel=current?.discNo?(current.discOf?current.discNo+'/'+current.discOf:'Disc '+current.discNo):'';
  const stateLabel=playbackState==='buffering'?' [Buffering...]':playbackState==='error'?' [Error]':'';
  const volPct=Math.round((audio.muted?0:audio.volume)*100); const volLabel=audio.muted||volPct!==100?' · '+(audio.muted?'muted':volPct+'% vol'):''; const likedLabel=current&&prefs.favorites.includes(current.id)?' · Liked':''; const year=new Date().getFullYear(); const heardSec=current?listening.seconds[year+'|'+current.id]||0:0; const heardLabel=heardSec>30?' · '+durationText(heardSec)+' heard this year':''; const chapters=current?.chapters||[]; const currentChapter=chapters.slice().reverse().find(c=>(audio.currentTime||0)>=c.start); const chapterLabel=currentChapter?' · Ch. '+currentChapter.title:''; const sampleLabel=current?.sampleRate?' · '+(current.sampleRate/1000).toFixed(1)+'kHz':''; const bitLabel=current?.bitDepth?' · '+current.bitDepth+'-bit':''; const rateLabel=current?.bitrate?' · '+Math.round(current.bitrate/1000)+' kbps':''; const sizeLabel=current?.blob?.size?(' · '+formatSize(current.blob.size)):''; const albumArtistLabel=current?.albumArtist&&current.albumArtist!==current.artist?' · Album: '+current.albumArtist:''; const composerLabel=current?.composer&&current.composer!==current.artist?' · Composer: '+current.composer:''; const channelsLabel=current?.channels?(current.channels===1?' · Mono':current.channels===2?' · Stereo':' · '+current.channels+' ch'):''; const lyricsLabel=current?.lyrics?' · Lyrics':''; const bpmLabel=current?.bpm?' · '+Math.round(current.bpm)+' BPM':''; const sleepLabel=sleep.value!=='0'?' · Sleep: '+(sleep.value==='end'?'end of track':sleep.value==='chapter'?'end of chapter':sleep.value.startsWith('tracks:')?'after '+sleep.value.slice(7)+' tracks':sleep.value+' min'):''; const eqPreset=audioDsp.getCurrentPreset(); const eqLabel=eqPreset&&eqPreset!=='Flat'?' · EQ: '+eqPreset:''; const fadeLabel=prefs.fade>0?' · Fade: '+prefs.fade+'s':''; const shuffleLabel=prefs.shuffle?' · Shuffle':''; const repeatLabel=(prefs.repeat!=='off'?' · Repeat: '+(prefs.repeat==='track'?'track':'all'):'')+(prefs.repeatCount?' · Repeat ×'+prefs.repeatCount:''); const sourceBadge = current ? trackBadge(current).label : ''; const sourceLabel = sourceBadge ? ' · ' + sourceBadge : ''; const artistLine=(current?kindLabel(current.kind||'music')+' · ':'')+(current?.artist||'Unknown artist')+sourceLabel+albumArtistLabel+composerLabel+(current?.album?' · '+current.album:'')+(trackLabel?' · '+trackLabel:'')+(discLabel?' · '+discLabel:'')+(current?.year?' · '+current.year:'')+(current?.genre?' · '+current.genre:'')+(current&&formatBadge(current)?' · '+formatBadge(current):'')+(pct>0?' · '+pct+'% complete · '+(100-pct)+'% left':'')+(rem>0?' · '+durationText(audio.currentTime||0)+' of '+durationText(duration())+' · '+durationText(rem)+' left':'')+(prefs.speed!==1?' · '+prefs.speed+'×':'')+volLabel+likedLabel+heardLabel+chapterLabel+sampleLabel+bitLabel+rateLabel+sizeLabel+channelsLabel+lyricsLabel+bpmLabel+sleepLabel+eqLabel+fadeLabel+shuffleLabel+repeatLabel+qPos+leftLabel+remQueueLabel+totalQueueLabel+queuePctLabel+(next?' · Up next: '+next.title:'')+stateLabel;
  dockArtist.textContent=artistLine;
  dockArtist.title=artistLine;
  if(current){
   drawerPlayingBadge.textContent=(playing?'PLAYING':'PAUSED')+' · '+playbackMark(current);
   drawerLikeBtn.style.color=prefs.favorites.includes(current.id)?'var(--music-accent, #79e4b4)':'var(--music-ink)';
   drawerLikeBtn.setAttribute('aria-pressed',String(prefs.favorites.includes(current.id)));
  }
  paintLyrics();
 }

 function clearMediaSession(){
  if(!('mediaSession' in navigator))return;
  navigator.mediaSession.metadata=null;
  navigator.mediaSession.playbackState='none';
  const actions:MediaSessionAction[]=['play','pause','previoustrack','nexttrack','seekbackward','seekforward','seekto'];
  for(const a of actions){
   try{navigator.mediaSession.setActionHandler(a,null);}catch{}
  }
 }

 function syncPositionState(){
  // Seamless-playback slice: lock-screen/OS position bar. Honest bounds:
  // only when duration is real; position clamped; rate from the element.
  if(!current||!('mediaSession' in navigator)||typeof navigator.mediaSession.setPositionState!=='function')return;
  const dur=duration();
  if(!Number.isFinite(dur)||dur<=0)return;
  try{navigator.mediaSession.setPositionState({duration:dur,playbackRate:audio.playbackRate||1,position:Math.min(dur,Math.max(0,audio.currentTime||0))});}catch{/* Optional OS surface. */}
 }
 function metadata(){
  if(!current||!('mediaSession' in navigator))return;
  navigator.mediaSession.metadata=new MediaMetadata({title:current.title,artist:current.artist,album:current.album,artwork:cover?[{src:cover,type:current.cover?current.cover.type:'image/png'}]:[]});
  syncPositionState();
  for(const [action,fn] of Object.entries({
   play:()=>void run(resume),
   pause,
   previoustrack:()=>void run(()=>step(-1)),
   nexttrack:()=>void run(()=>step(1)),
   seekbackward:()=>{audio.currentTime=Math.max(0,audio.currentTime-15);save();},
   seekforward:()=>{audio.currentTime=Math.min(duration(),audio.currentTime+15);save();},
   seekto:(d:MediaSessionActionDetails)=>{if(d.seekTime!==undefined){audio.currentTime=Math.max(0,Math.min(duration(),d.seekTime));save();}}
  })) {
   try{navigator.mediaSession.setActionHandler(action as MediaSessionAction,fn);}catch{/* Optional device action. */}
  }
 }

 async function resume(){
  stopFade();fadeOutArmed=false;
  const skipFadeIn=skipNextFadeIn;skipNextFadeIn=false;
  if(!current)return;
  fetchMissingLyrics(current);
  suspended=false;
  dock.hidden=false;syncIsland();
  document.body.classList.add('has-music-player');
  await pauseOtherPlayers(options.beforePlay);
  metadata();
  const isEmbed=typeof source==='string'&&(source.includes('youtube-nocookie.com/embed')||source.includes('youtube.com/embed'));
  if(isEmbed){
   if(document.hidden||studioLayout.classList.contains('drawer-collapsed')||!drawerArt.offsetParent){report('YouTube player is hidden — open the Music tab to play.');return;}
   const ytFrame=drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement;
   if(!ytFrame){report('YouTube player is not ready — open the Music tab to play.');return;}
   if(!ytFrame.getAttribute('src')){ytFrame.onload=()=>ytFrame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'anf-yt',channel:'widget'}),'https://www.youtube-nocookie.com');ytFrame.src=source;}
   ytFrame.hidden=false;drawerArtImg.hidden=true;drawerArtFallback.style.display='none';
   sendYouTubeCommand(ytFrame,'playVideo');
   setPlaybackState('playing');
   if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';
   /* History counts only past the listen threshold (see sample()). */
   save();
   markPlaying();
   report('Playing: '+current.title);
   return;
  }
  try{
   fadeOutArmed=false;
   audio.volume=!skipFadeIn&&prefs.fade>0?0:prefs.volume;
   await audio.play();
   if(!skipFadeIn&&prefs.fade>0)fadeVolume(prefs.volume,prefs.fade*1000);
   setPlaybackState('playing');
   if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';
  }catch(err){
   // The retry reloads the element, which would detach a live radio MediaSource; a radio track never retries this way.
   if(audio.crossOrigin&&!radioStream){
    try{
     audio.removeAttribute('crossOrigin');
     audio.load();
     await audio.play();
     setPlaybackState('playing');
     if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';
     /* History counts only past the listen threshold (see sample()). */
     save();
     markPlaying();
     return;
    }catch{}
   }
   if(current.streamUrl&&!source.startsWith('blob:')&&current.format!=='radio'&&current.format!=='hls'){
    try{
     report('Connecting audio stream...');
     const fetchedBlob=await loadRemoteAudio(current.streamUrl,current.format||'audio/mp4');
     source=URL.createObjectURL(fetchedBlob);
     audio.src=source;
     audio.load();
     await audio.play();
     setPlaybackState('playing');
     if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';
     /* History counts only past the listen threshold (see sample()). */
     save();
     markPlaying();
     report('Playing '+current.title);
     return;
    }catch{}
   }
   stopFade();
   audio.volume=prefs.volume;
   setPlaybackState('paused');
   report('Playback failed: '+describeStreamError(err));
   return;
  }
  /* History counts only past the listen threshold (see sample()). */
  save();
  markPlaying();
 }

 document.addEventListener('visibilitychange',()=>{if(document.hidden&&isYouTubeEmbedUrl(source))pause();});
 window.addEventListener('message',e=>{if(e.origin!=='https://www.youtube-nocookie.com'||!isYouTubeEmbedUrl(source))return;try{const d=typeof e.data==='string'?JSON.parse(e.data):e.data;const state=youTubePlayerStateOf(d);if(d?.event==='onReady')syncYouTubeVolume(ytFrameEl(),audio.volume,audio.muted);if(state==='playing'&&playbackState!=='playing')setPlaybackState('playing');else if(state==='paused'&&playbackState==='playing')setPlaybackState('paused');if(d?.event==='onStateChange'&&d?.info===0&&!current?.id.startsWith('stream:ytlist:'))void run(()=>step(1,true));}catch{}});
 new IntersectionObserver(es=>{for(const en of es)if(!en.isIntersecting&&isYouTubeEmbedUrl(source)&&playbackState==='playing')pause();}).observe(drawerArt);
 function pause(){
  sample();
  stopFade();
  abortCrossfade();
  fadeOutArmed=false;
  audio.volume=prefs.volume;
  audio.pause();
  const ytFrame=drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement;
  sendYouTubeCommand(ytFrame,'pauseVideo');
  setPlaybackState('paused');
  if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';
  save();
 }

 function stop(){
  sample();
  abortCrossfade();
  audio.pause();
  audio.currentTime=0;
  pending=0;
  void stopRadioStream();
  const ytFrame=drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement;
  if(ytFrame){ytFrame.src='';ytFrame.remove();} studioLayout.classList.remove('yt-embed-active');
  setPlaybackState('idle');
  clearMediaSession();
  stopVisLoop();
  save();
  paint();
 }

 function playbackMark(track:AudioTrack){return formatBadge(track)||'320kbps';}

 async function ensurePlayable(track:AudioTrack,commit=true):Promise<AudioTrack>{
  const id=track.id.startsWith('stream:')?track.id.slice('stream:'.length):track.id;
  const meta=await streamService.getTrack(id);
  const ytId=youTubeVideoIdOf({id:track.id,source:meta?.source,streamUrl:track.streamUrl});
  if(ytId)return {...track,blob:new Blob(),streamUrl:youTubeEmbedUrl(ytId),format:'youtube-embed'};
  if(!shouldResolveCatalogueTrack({blobSize:track.blob?.size||0,streamUrl:track.streamUrl}))return track;
  if(!meta||(meta.source!=='spotube'&&meta.source!=='spotify'))return track;
  const resolved=await streamService.resolveStream(meta);
  if(!resolved?.streamUrl)return track;
  const next:AudioTrack={...track,streamUrl:resolved.streamUrl,duration:resolved.duration??track.duration,format:resolved.mimeType||track.format};
  // Prefetch resolves on a trial basis only: the resolved URL must not land in tracks[] until select() consumes it while fresh, or a long pause after a prefetch could leave an expired URL in the queue.
  if(commit){
   const at=tracks.findIndex(t=>t.id===track.id);
   if(at>=0)tracks[at]=next;
  }
  return next;
 }

 /** The id step(1) would play next, skipping clip-only tracks — the same rule as the automatic advance, so prefetch warms the track that will actually play. */
 function nextPlayableId(automatic=false){
  if(!current)return undefined;
  const id=nextTrack(queue,current.id,prefs.repeat,automatic);
  const hiddenNow=loadHiddenSongs(localStorage);
  return id?skipTrackIds(queue,id,prefs.repeat,automatic,candidate=>{const t=tracks.find(x=>x.id===candidate);return isClipOnlyTrack(t??{})||androidVideoUnavailable(t??{})||isHidden(hiddenNow,candidate,Date.now());},1):undefined;
 }

 /** Resolve the next track and warm it in the standby element while the current track still plays. Stale results are dropped after the await: the epoch check catches a track change (select() bumps it), and the nextPlayableId(true) re-check catches any other change to what plays next. */
 async function prefetchNext(){
  if(crossfadeArmed||!current||audio.paused)return;
  // A stale entry must not block a fresh prefetch after a long pause.
  if(prefetched&&Date.now()-prefetched.at>=PREFETCHED_URL_MAX_AGE_MS)clearPrefetch();
  const id=nextPlayableId(true);
  if(!id||id===current.id||prefetched?.id===id)return;
  const track=tracks.find(t=>t.id===id);
  if(!track||(track.blob&&track.blob.size>0))return; // Local files play instantly; nothing to warm.
  // Claim after the synchronous checks, so an early return above never leaves a claim behind with no finally to release it.
  if(!prefetchGuard.claim(id))return;
  const token=prefetchGuard.capture();
  try{
   const resolved=await ensurePlayable(track,false);
   if(androidVideoUnavailable(resolved))return;
   if(prefetchGuard.isStale(token)||!current||nextPlayableId(true)!==id)return;
   if(!resolved.streamUrl)return;
   const safe=safeHttpsUrl(resolved.streamUrl)||'';
   // select() plays these through Rust (the whole-file fetch, or the live radio stream), so a standby <audio> element cannot warm them.
   if(!safe||needsRustFetch(safe)||hasHost(safe,'audio-ssl.itunes.apple.com')||hasHost(safe,'googlevideo.com'))return;
   // A page, not audio: do not warm the standby element with it. Feeding it
   // here logged "Missing decoder: text/html" in the background while the
   // current track still played, and select() refuses it honestly instead.
   if(!(await isPlayableDirectStream(safe)))return;
   prefetched={id,streamUrl:resolved.streamUrl,duration:resolved.duration??track.duration,format:resolved.format||track.format,at:Date.now()};
   prefetchAudio.src=safe;
   prefetchAudio.load();
  }finally{
   prefetchGuard.release(id);
  }
 }

 /** Drop a stale prefetch and free the standby element. Called on every track change the prefetch does not belong to. Dropping the prefetch mid-overlap aborts the crossfade too, or the standby element would keep playing a track nothing will hand over; the handoff itself clears crossfadeArmed before select() reaches here, so it is never cut off. */
 function clearPrefetch(){
  abortCrossfade();
  prefetched=undefined;
  prefetchAudio.removeAttribute('src');
  prefetchAudio.load();
 }

 function maybePrefetchNext(){
  // While the overlap plays the standby element is busy; a prefetch tick must not clear or replace it.
  if(crossfadeArmed||!current||audio.paused||playbackState==='ended'||playbackState==='error')return;
  if(shouldPrefetchNext(duration()-audio.currentTime,duration()))void prefetchNext();
 }

 // Online lyrics for a track that has none, looked up once it starts playing, so restoring the last song at launch
 // sends nothing.
 let lyricsAsked='';
 function fetchMissingLyrics(track:AudioTrack){
  if(track.lyrics||!onlineLookupsEnabled()||lyricsAsked===track.id)return;
  lyricsAsked=track.id;
  void fetchOnlineLyrics({title:track.title,artist:track.artist,album:track.album,duration:track.duration}).then(async onlineText=>{
   if(onlineText){
    track.lyrics=onlineText;
    if(current?.id===track.id){
     current.lyrics=onlineText;
     renderLyrics();
     paintLyrics();
    }
    if(!track.id.startsWith('stream:')&&!track.id.startsWith('m3u:'))await library.put(track).catch(()=>{});
   }
  }).catch(()=>{});
 }

 /** Fetches the SponsorBlock segments for a YouTube track and arms the skip engine. Fire-and-forget from select(): playback never waits on it, a lookup for a track that has already changed is discarded, and any failure leaves the engine off. Only runs while "Online lookups" is on. */
 async function loadSponsorBlockFor(track:AudioTrack):Promise<void>{
  sponsorBlock=null;
  const videoId=sponsorBlockVideoId(track);
  if(!videoId||!onlineLookupsEnabled())return;
  try{
   const segments=await fetchSponsorBlockSegments(videoId);
   if(current?.id!==track.id||!onlineLookupsEnabled())return;
   if(segments.length)sponsorBlock=new SponsorBlockEngine(segments);
  }catch{/* SponsorBlock is best effort: no segments, no skipping, playback continues. */}
 }
 async function select(track:AudioTrack,play=true,position?:number){
  if(androidVideoUnavailable(track)){report(ANDROID_VIDEO_UNAVAILABLE);return false;}
  if(isExtractedYouTubeUrl(track.streamUrl)){const ytId=youTubeVideoIdOf({id:track.id,streamUrl:track.streamUrl});if(!ytId){report('That extracted YouTube link cannot play. Paste the YouTube link instead.');return;}track={...track,blob:new Blob(),streamUrl:youTubeEmbedUrl(ytId),format:'youtube-embed'};}
  // A direct track change silences an armed crossfade up front: ensurePlayable() below can take a while, and the standby element must not keep playing the wrong track meanwhile. The crossfade handoff clears crossfadeArmed before calling select(), so this never cuts the handoff off (and never clears its fade-in skip).
  abortCrossfade();
  const token=prefetchGuard.bumpEpoch();
  // A prefetched stream is trusted only while fresh; a stale one is dropped and the track resolves again below.
  if(prefetched&&prefetched.id===track.id&&Date.now()-prefetched.at<PREFETCHED_URL_MAX_AGE_MS){
   track={...track,streamUrl:prefetched.streamUrl,duration:prefetched.duration??track.duration,format:prefetched.format||track.format};
  }
  clearPrefetch();
  track=await ensurePlayable(track);
  if(prefetchGuard.isStale(token)){skipNextFadeIn=false;return;}
  if(androidVideoUnavailable(track)){report(ANDROID_VIDEO_UNAVAILABLE);skipNextFadeIn=false;return false;}
  // A catalogue clip URL must never reach the element, by any path (an old
  // library row, an imported M3U): iTunes serves nothing but the 30 s preview
  // from this host, so there is no full song to fall back to here.
  if(isClipOnlyTrack(track)){
   report('"'+track.title+'" only has a 30-second preview clip, so it was not played.');
   skipNextFadeIn=false;
   return;
  }
  if(track.blob&&track.blob.size>0&&!isAudioContentType(track.blob.type)){
   report('"'+track.title+'" is stored as '+(track.blob.type||'unknown data')+', not audio, so it cannot be played. Remove it from your library.');
   skipNextFadeIn=false;
   return;
  }
  // A remote stream that goes straight to the <audio> element must be audio
  // first: a dead link answering with an HTML error page used to reach the
  // element and log "Missing decoder: text/html" on Linux. Refuse it here,
  // before it becomes the current track, with the same honest message the
  // pasted-link flow already uses. Inconclusive answers still play, as before.
  if(track.format!=='hls'&&track.streamUrl&&!(track.blob&&track.blob.size>0)&&playsDirectInElement(track.streamUrl)&&!(await isPlayableDirectStream(track.streamUrl))){
   report(NOT_AUDIO_MESSAGE);
   skipNextFadeIn=false;
   return;
  }
  pause();
  clearChapterSleep();
  if(sleep.value==='chapter')sleep.value='0';
  lastWall=0;
  await stopRadioStream();
  if(source&&source.startsWith('blob:'))URL.revokeObjectURL(source);
  if(cover&&cover.startsWith('blob:'))URL.revokeObjectURL(cover);
  current=track;sessionHeard=0;sessionMedia=0;sessionCounted=false;repeatRemaining=prefs.repeatCount;
  if(!isYouTubeEmbedUrl(track.streamUrl))void loadSponsorBlockFor(track); else sponsorBlock=null;
  renderLyrics();
  lyricsAsked='';

  let liveRadio=false;
  if(track.blob&&track.blob.size>0){
   source=URL.createObjectURL(track.blob);
  }else if(track.streamUrl){
   let safe=safeHttpsUrl(track.streamUrl)||'';
   if(safe.includes('audius.co')&&safe.includes('/stream')){
    try{const probeRes=await fetch(safe,{method:'HEAD',redirect:'follow',signal:AbortSignal.timeout(6000)});if(probeRes.ok&&probeRes.url&&probeRes.url!==safe){safe=probeRes.url;}}catch{}
   }
   if(safe&&track.format==='radio'){
    // A live station never ends, so the Rust whole-file download below can never play it: stream it chunk by chunk into a MediaSource instead.
    try{
     report('Connecting to live radio…');
     const handle=await startRadioStream(safe,audio,{onError:message=>report(message)});
     radioStream=handle;
     source=handle.objectUrl;
     liveRadio=true;
     report('Playing '+track.title);
    }catch(err){
     report('Could not play this station live: '+describeStreamError(err));
     source='';
    }
   }else if(safe&&track.format!=='hls'&&(needsRustFetch(safe)||hasHost(safe,'audio-ssl.itunes.apple.com')||hasHost(safe,'googlevideo.com'))){
    try{
     report('Loading audio stream...');
     const fetchedBlob=await loadRemoteAudio(safe,track.format||'audio/mp4');
     source=URL.createObjectURL(fetchedBlob);
     report('Playing '+track.title);
    }catch{
     source=safe;
    }
   }else{
    source=safe;
   }
  }else{
   source='';
  }

  if(track.cover){
   cover=URL.createObjectURL(track.cover);
  }else{
   cover=await resolveHubCover(track.coverUrl);
  }
  const domColor = extractDominantColor(track);
  const paintAmbience=(color:string)=>{for(const el of [dock,fullPlayer]){el.style.setProperty('--island-ambience',color);}root.style.setProperty('--ambient-glow-color',color);};
  paintAmbience(domColor);
  if(cover){const img=new Image();img.onload=()=>{if(current!==track)return;try{const c=document.createElement('canvas');c.width=c.height=24;const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)return;ctx.drawImage(img,0,0,24,24);const amb=coverAmbience(ctx.getImageData(0,0,24,24).data);if(amb){paintAmbience(amb);ambient.style.backgroundImage=`radial-gradient(circle 900px at 50% 0%, ${amb}, transparent 70%), ${cssUrl(cover)}`;}}catch{/* Cross-origin cover: keep the calm fallback hue. */}};img.src=cover;}
  root.style.setProperty('--ambient-glow-color', domColor);
  root.style.setProperty('--music-accent-glow', domColor.replace('hsl', 'hsla').replace(')', ', 0.4)'));
  try{document.documentElement.style.setProperty('--ambient-glow-color', domColor);}catch{}
  if(cover){
   ambient.style.backgroundImage=`radial-gradient(circle 900px at 50% 0%, ${domColor}, transparent 70%), ${cssUrl(cover)}`;
   ambient.classList.add('has-cover');
  }else{
   ambient.style.backgroundImage=`radial-gradient(circle 900px at 50% 0%, ${domColor}, transparent 70%)`;
   ambient.classList.remove('has-cover');
  }
  pending=position??((track.kind&&track.kind!=='music')?listening.positions[track.id]||0:0);
  const isEmbed=typeof source==='string'&&(source.includes('youtube-nocookie.com/embed')||source.includes('youtube.com/embed'));
  if(isEmbed){
   audio.pause();
   audio.src='';
   let ytFrame=drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement;
   if(!ytFrame){
    ytFrame=h('iframe',{
     class:'music-drawer-yt',
     style:'width:100%;height:100%;border:0;border-radius:9px;position:absolute;top:0;left:0;z-index:2;',
     allow:'autoplay; encrypted-media',
     allowfullscreen:'true'
    }) as HTMLIFrameElement;
    drawerArt.style.position='relative';
    drawerArt.append(ytFrame);
   }
   studioLayout.classList.add('yt-embed-active'); studioLayout.classList.remove('drawer-collapsed'); const ytRect=drawerArt.getBoundingClientRect(); if(play&&drawerArt.offsetParent&&(ytRect.bottom<0||ytRect.top>window.innerHeight))drawerArt.scrollIntoView({block:'center'}); /* No YouTube load before the play tap: a restored or paused embed stays unloaded (no iframe src, no network to YouTube) until resume() loads it. */ const loadEmbed=play&&!document.hidden&&!!drawerArt.offsetParent; if(loadEmbed){if(ytFrame.getAttribute('src')!==source)ytFrame.src=source;}else{ytFrame.removeAttribute('src');}
   ytFrame.onload=()=>ytFrame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'anf-yt',channel:'widget'}),'https://www.youtube-nocookie.com');
   ytFrame.hidden=!loadEmbed;
   drawerArtImg.hidden=loadEmbed;
   drawerArtFallback.style.display='none';
   studioLayout.classList.remove('drawer-collapsed');
  }else{
   const ytFrame=drawerArt.querySelector('iframe.music-drawer-yt') as HTMLIFrameElement;
   if(ytFrame){ytFrame.src='';ytFrame.remove();} studioLayout.classList.remove('yt-embed-active');
   // The live radio stream already assigned the MediaSource URL itself; re-assigning it would restart the load.
   if(!liveRadio)audio.src=source;
  }
  dockArt.replaceChildren(cover?h('img',{src:cover,alt:''}):svg(icons.music,28,{stroke:1.5}));
  fullPlayer.style.setProperty('--anf-art',cssUrl(cover));

  drawerTitle.textContent=track.title;
  drawerArtist.textContent=track.artist||'Unknown artist';
  drawerAlbum.textContent=track.album||'';
  drawerPlayingBadge.textContent='READY · '+playbackMark(track);
  if(play&&track.id.startsWith('stream:'))report('Playing '+track.title);
  if(!isEmbed){
   if(cover){
    drawerArtImg.src=cover;
    drawerArtImg.hidden=false;
    drawerArtFallback.style.display='none';
   }else{
    drawerArtImg.hidden=true;
    drawerArtFallback.style.display='block';
   }
  }

  if(!isEmbed){
   // A live radio MediaSource is already attached; load() would detach it.
   if(!liveRadio)audio.load();
   audio.playbackRate=prefs.speed;
  }
  suspended=false;
  dock.hidden=false;syncIsland();
  document.body.classList.add('has-music-player');
  if(localStorage.getItem('anf_music_drawer_collapsed')!=='1')studioLayout.classList.remove('drawer-collapsed');
  paint();
  save();
  renderQueue();
  if(play&&!prefetchGuard.isStale(token))await resume();else skipNextFadeIn=false;
  maybePrefetchNext();
  if(isAndroidHub())return !prefetchGuard.isStale(token);
 }

 async function step(direction:number,automatic=false){
  stopFade();abortCrossfade();fadeOutArmed=false;
  if(!current)return;
  if(direction>0&&automatic&&(sleepTracksRemaining!==null||repeatRemaining>0)){
   const decision=trackEndDecision({repeatRemaining,sleepTracksRemaining});
   repeatRemaining=decision.repeatRemaining;sleepTracksRemaining=decision.sleepTracksRemaining;
   if(decision.action==='stop'){sleep.value='0';updateChips();sample();audio.pause();setPlaybackState('paused');save();report('Sleep timer stopped playback after the set number of tracks.');return;}
   if(decision.action==='repeat'){sessionHeard=0;sessionMedia=0;sessionCounted=false;audio.currentTime=0;await resume();report('Repeating track ('+repeatRemaining+' repeat'+(repeatRemaining===1?'':'s')+' left).');return;}
  }
  if(direction<0&&audio.currentTime>3){audio.currentTime=0;paint();save();return;}
  const hiddenStep=loadHiddenSongs(localStorage);const isClipSkipped=(candidate:string)=>{const t=tracks.find(x=>x.id===candidate);return isClipOnlyTrack(t??{})||androidVideoUnavailable(t??{})||isHidden(hiddenStep,candidate,Date.now());};
  // A clip-only track in the queue used to stall autoplay: select() refuses it and step() never advanced past it. Skip clips to the next full track instead.
  const id=direction>0
   ?nextPlayableId(automatic)
   :previousTrack(queue,current.id,prefs.repeat);
  const playableId=id?(direction>0?id:skipTrackIds(queue,id,prefs.repeat,automatic,isClipSkipped,-1)):undefined;
  const track=playableId?tracks.find(t=>t.id===playableId):undefined;
  if(track){
   if(track.id===current.id&&prefs.repeat==='track'){
    sessionHeard=0;sessionMedia=0;sessionCounted=false;
    audio.currentTime=0;
    await resume();
   }else{
    await select(track);
   }
  }else{
   if(direction>0&&automatic){
    if(prefs.autoplay!==false&&current){
     void run(async()=>{
      const seed=current!;
      let nextSeeds:AudioTrack[]=[];
      if(onlineLookupsEnabled()){
       try{
        const q=seed.artist||seed.genre||seed.title||'trending';
        const audiusItems=await searchAudius(q,6);
        for(const item of audiusItems.filter(m=>('audius:'+m.id)!==seed.id&&!androidVideoUnavailable(m)).slice(0,3)){
         nextSeeds.push(toAudiusTrack(item));
        }
       }catch{}
      }
      if(!nextSeeds.length){
       nextSeeds=tracks.filter(t=>t.id!==seed.id&&!androidVideoUnavailable(t)&&(
        (seed.artist&&t.artist&&t.artist.toLowerCase()===seed.artist.toLowerCase())||
        (seed.genre&&t.genre&&t.genre.toLowerCase()===seed.genre.toLowerCase())
       )).slice(0,3);
      }
      if(!nextSeeds.length&&tracks.length>1){
       const randIds=shuffled(tracks.filter(t=>t.id!==seed.id&&!androidVideoUnavailable(t)).map(t=>t.id)).slice(0,3);
       nextSeeds=randIds.map(id=>tracks.find(t=>t.id===id)!).filter(Boolean);
      }
      // Android's final resolution can reveal a video-only source even when
      // its catalogue metadata was incomplete. Do not queue or announce it
      // until select has accepted it. Retain the original desktop order.
      if(nextSeeds.length&&(!isAndroidHub()||await select(nextSeeds[0],true)===true&&current?.id===nextSeeds[0].id)){
       for(const st of nextSeeds){
        if(!tracks.some(t=>t.id===st.id))tracks.push(st);
       }
       queue=[...queue,...nextSeeds.map(t=>t.id)];
       save();
       renderQueue();
       report('Auto-playing similar music: '+nextSeeds[0].title);
       if(!isAndroidHub())await select(nextSeeds[0],true);
       else maybePrefetchNext();
       return;
      }
      sample();
      audio.pause();
      audio.currentTime=0;
      setPlaybackState('ended');
      if('mediaSession' in navigator)navigator.mediaSession.playbackState='none';
      save();
     });
     return;
    }
    sample();
    audio.pause();
    audio.currentTime=0;
    setPlaybackState('ended');
    if('mediaSession' in navigator)navigator.mediaSession.playbackState='none';
    save();
   }else{
    pause();
   }
  }
 }

 function art(track:AudioTrack){
  const el=h('div',{class:'music-cover'});
  if(track.cover){
   const url=URL.createObjectURL(track.cover);
   artUrls.push(url);
   const img=h('img',{src:url,alt:track.title||'',loading:'lazy',decoding:'async'});
   img.onerror=()=>{img.remove();if(!el.querySelector('svg'))el.append(svg(icons.music,40,{stroke:1.2}));};
   el.append(img);
  }else if(safeHttpsUrl(track.coverUrl)){
   el.append(coverImg(track.coverUrl));
  }else{
   el.style.setProperty('--cover-hue',String(Array.from(track.id).reduce((n,c)=>n+c.charCodeAt(0),0)%360));
   el.append(svg(icons.music,40,{stroke:1.2}));
  }
  return el;
 }
 let artUrls:string[]=[];
 const coverFetchEnabled=hasSafeFetch();
 function rememberArtBlob(url:string){if(url.startsWith('blob:'))artUrls.push(url);}
 async function resolveHubCover(url:string|undefined):Promise<string>{
  const direct=safeHttpsUrl(url);
  if(!direct)return '';
  if(!coverFetchEnabled)return direct;
  try{
   const src=await resolveCoverSrc(url,coverFetchEnabled,safeFetchImage);
   return src??direct;
  }catch{
   return direct;
  }
 }
 function coverImg(url:string|undefined){
  const fallback=safeHttpsUrl(url)||'';
  const wrap=h('div',{class:'music-cover-inner',style:'position:relative;width:100%;height:100%;display:grid;place-items:center;overflow:hidden'});
  const fallbackSvg=svg(icons.music,40,{stroke:1.2});
  wrap.append(fallbackSvg);
  if(!fallback)return wrap;
  const img=h('img',{alt:'Cover art',loading:'lazy',decoding:'async',title:'Cover art',style:'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;'});
  img.onload=()=>{
   img.style.display='block';
   fallbackSvg.style.display='none';
  };
  img.onerror=()=>{
   img.remove();
   fallbackSvg.style.display='block';
  };
  img.src=fallback;
  wrap.append(img);
  void resolveHubCover(url).then(src=>{
   const shown=src||fallback;
   if(!shown||shown===img.src)return;
   img.src=shown;
   rememberArtBlob(shown);
  }).catch(()=>{
   if(fallback&&img.src!==fallback)img.src=fallback;
  });
  return wrap;
 }

 function visible():AudioTrack[]{
  const term=search.value.trim().toLocaleLowerCase();
  const smart=parseSmartQuery(search.value.trim());
  let coListened:Set<string>|undefined;const favoriteSet=new Set(prefs.favorites);
  if(smart.withText){const seed=tracks.find(t=>t.title.toLocaleLowerCase().includes(smart.withText!.toLocaleLowerCase()));coListened=seed?coListenedIds(seed.id,prefs.historyEvents,prefs.namedQueues):new Set();}
  const base = localMix<AudioTrack>(tracks,mix === 'completed' || mix === 'inprogress' ? 'all' : mix,prefs.favorites,prefs.recent);
  const hiddenNow=loadHiddenSongs(localStorage);
  return base.filter((t:AudioTrack)=>{
   if(mix==='completed' || mix==='inprogress'){
    const pos=listening.positions[t.id]||0;
    const dur=t.duration||0;
    const pct=dur>0&&pos>0?Math.min(100,Math.round(100*pos/dur)):0;
    if(mix==='completed' && pct!==100)return false;
    if(mix==='inprogress' && (pct<=0 || pct>=100))return false;
   }
   if(isHidden(hiddenNow,t.id,Date.now()))return false;
   const kind=t.kind||'music';
   if(tab==='audiobooks'&&kind!=='audiobook')return false;
   if(tab==='music'&&kind!=='music')return false;
   if(tab==='podcasts'&&kind!=='podcast')return false;
   if(tab==='favorites'&&!prefs.favorites.includes(t.id))return false;
   if(tab==='history'&&!prefs.recent.includes(t.id))return false;
   if(tab==='streaming'&&(!t.id.startsWith('stream:')&&!t.streamUrl))return false;
   if(smart.hasRules)return trackMatchesSmart(t,smart,{favorites:favoriteSet,coListened});
   return !term||[t.title,t.artist,t.album,t.genre,t.format].some(s=>s?.toLocaleLowerCase().includes(term));
  });
 }

 async function playTrack(t:AudioTrack,list:AudioTrack[]=visible()){
  if(androidVideoUnavailable(t)){report(ANDROID_VIDEO_UNAVAILABLE);return false;}
  // On Android the resolver can discover an unsupported video late. Keep
  // the old queue until this exact selection succeeds; a stale result
  // must not overwrite a newer selection's queue.
  if(isAndroidHub()&&(await select(t)!==true||current?.id!==t.id))return false;
  prefs.originalQueue=list.map((item:AudioTrack)=>item.id);
  queue=prefs.shuffle?[t.id,...shuffled(prefs.originalQueue.filter((id:string)=>id!==t.id))]:[...prefs.originalQueue];
  if(!isAndroidHub())return select(t);
  save();renderQueue();maybePrefetchNext();
  return true;
 }

 function markPlaying(){for(const el of root.querySelectorAll<HTMLElement>('.music-card'))el.classList.toggle('music-card-playing',el.dataset.id===current?.id);}
 function enqueue(t:AudioTrack){queue=enqueueTrack(queue,t.id);save();renderQueue();report(t.title+' added to the queue.');}
 function playNext(t:AudioTrack){queue=playNextTrack(queue,current?.id,t.id);save();renderQueue();report(t.title+' will play next.');}
 function playPrevious(t:AudioTrack){queue=playPreviousTrack(queue,current?.id,t.id);save();renderQueue();report(t.title+' will play previous.');}

 function toAudiusTrack(item:AudiusTrack):AudioTrack{
  const track:AudioTrack={
   id:'audius:'+item.id,
   title:item.title,
   artist:item.artist||'Audius',
   name:item.title,
   album:item.genre||'Audius',
   kind:'music',
   blob:new Blob([],{type:'audio/mpeg'}),
   streamUrl:item.streamUrl,
   coverUrl:item.artworkUrl,
   format:'audio/mpeg',
   created:Date.now(),
   duration:item.duration||undefined
  };
  // Remember the Audius stream so a queued or playlisted track survives a reload: the hub rehydrates it from this cache in refresh().
  streamService.registerMetadata({id:track.id,title:track.title,artist:track.artist,album:track.album,duration:track.duration,coverUrl:track.coverUrl,streamUrl:track.streamUrl,source:'audius'});
  const at=tracks.findIndex(t=>t.id===track.id);
  if(at>=0)tracks[at]=track;else tracks.push(track);
  return track;
 }

 async function resolveStreamingTrack(item:StreamTrackMetadata):Promise<AudioTrack>{
  const ytId=youTubeVideoIdOf(item);
  if(ytId){
   if(isAndroidHub())throw Error(ANDROID_VIDEO_UNAVAILABLE);
   const track:AudioTrack={id:'stream:yt:'+ytId,title:item.title,artist:item.artist,name:item.title,album:item.album||'YouTube',kind:'music',blob:new Blob(),streamUrl:youTubeEmbedUrl(ytId),coverUrl:item.coverUrl||item.artworkUrl||`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,duration:item.duration,format:'youtube-embed',created:Date.now()};
   streamService.registerMetadata(youTubeTrackMetadata(track));
   const at=tracks.findIndex(t=>t.id===track.id); if(at>=0)tracks[at]=track; else tracks.push(track);
   return track;
  }
  const resolved=item.streamUrl?{streamUrl:item.streamUrl,duration:item.duration,mimeType:'audio/mpeg'}:await streamService.resolveStream(item);
  if(!resolved?.streamUrl)throw unresolvedStreamError(item);
  const track:AudioTrack={
   id:'stream:'+item.id,
   title:item.title,
   artist:item.artist,
   name:item.title,
   album:item.album||(item.source==='audiobook'?'Audiobook':'Streaming'),
   kind:item.source==='audiobook'?'audiobook':'music',
   blob:new Blob([],{type:resolved.mimeType||'audio/mp4'}),
   streamUrl:resolved.streamUrl,
   coverUrl:item.coverUrl||item.artworkUrl,
   duration:resolved.duration??item.duration,
   format:resolved.mimeType||'audio/mp4',
   created:Date.now(),
   chapters:item.chapters?.map(c=>({title:c.title,start:c.start}))
  };
  // Remember the resolved stream so a queued or playlisted track survives a reload: refresh() rehydrates it from this cache.
  registerResolvedStream(item,resolved);
  const at=tracks.findIndex(t=>t.id===track.id);
  if(at>=0)tracks[at]=track;else tracks.push(track);
  return track;
 }

 async function startRadio(seed:AudioTrack){
  if(androidVideoUnavailable(seed)){report(ANDROID_VIDEO_UNAVAILABLE);return;}
  report('Starting Radio based on '+seed.title+'...');
  let radioTracks:AudioTrack[]=[seed];
  if(onlineLookupsEnabled()){
   try{
    const query=seed.artist||seed.genre||seed.title;
    const audiusMatches=await searchAudius(query,10);
    for(const item of audiusMatches){
     if(('audius:'+item.id)===seed.id)continue;
     radioTracks.push(toAudiusTrack(item));
    }
   }catch{}
  }
  if(radioTracks.length<5){
   const localCandidates=tracks.filter(t=>t.id!==seed.id&&(
    (seed.artist&&t.artist&&t.artist.toLowerCase()===seed.artist.toLowerCase())||
    (seed.genre&&t.genre&&t.genre.toLowerCase()===seed.genre.toLowerCase())
   ));
   radioTracks.push(...localCandidates.slice(0,10));
  }
  if(radioTracks.length<5&&tracks.length>1){
   const randIds=shuffled(tracks.filter(t=>t.id!==seed.id).map(t=>t.id)).slice(0,8);
   radioTracks.push(...randIds.map(id=>tracks.find(t=>t.id===id)!).filter(Boolean));
  }
  for(const rt of radioTracks){
   if(!tracks.some(t=>t.id===rt.id))tracks.push(rt);
  }
  prefs.originalQueue=radioTracks.map(t=>t.id);
  queue=[...prefs.originalQueue];
  save();
  renderQueue();
  report('Radio started for '+seed.title+': '+radioTracks.length+' similar tracks queued.');
  await select(seed,true);
 }

 function playAlbum(t:AudioTrack){if(!t.album)return;const albumTracks=tracks.filter(x=>x.album===t.album&&x.artist===t.artist).sort((a,b)=>(a.trackNo||0)-(b.trackNo||0));if(!albumTracks.length)return;if(androidVideoUnavailable(albumTracks[0])){report(ANDROID_VIDEO_UNAVAILABLE);return;}if(isClipOnlyTrack(albumTracks[0])){report('"'+albumTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}prefs.originalQueue=albumTracks.map(x=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(albumTracks[0]);report('Playing album '+t.album+'.');}
 function playArtist(t:AudioTrack){if(!t.artist)return;const artistTracks=tracks.filter(x=>x.artist===t.artist).sort((a,b)=>(a.album||'').localeCompare(b.album||'')||(a.trackNo||0)-(b.trackNo||0));if(!artistTracks.length)return;if(androidVideoUnavailable(artistTracks[0])){report(ANDROID_VIDEO_UNAVAILABLE);return;}if(isClipOnlyTrack(artistTracks[0])){report('"'+artistTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}prefs.originalQueue=artistTracks.map(x=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(artistTracks[0]);report('Playing artist '+t.artist+'.');}
 function playGenre(t:AudioTrack){if(!t.genre)return;const genreTracks=tracks.filter(x=>x.genre===t.genre).sort((a,b)=>(a.artist||'').localeCompare(b.artist||'')||(a.album||'').localeCompare(b.album||'')||(a.trackNo||0)-(b.trackNo||0));if(!genreTracks.length)return;if(androidVideoUnavailable(genreTracks[0])){report(ANDROID_VIDEO_UNAVAILABLE);return;}if(isClipOnlyTrack(genreTracks[0])){report('"'+genreTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}prefs.originalQueue=genreTracks.map(x=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(genreTracks[0]);report('Playing genre '+t.genre+'.');}
 function playYear(t:AudioTrack){if(!t.year)return;const yearTracks=tracks.filter(x=>x.year===t.year).sort((a,b)=>(a.artist||'').localeCompare(b.artist||'')||(a.album||'').localeCompare(b.album||'')||(a.trackNo||0)-(b.trackNo||0));if(!yearTracks.length)return;if(androidVideoUnavailable(yearTracks[0])){report(ANDROID_VIDEO_UNAVAILABLE);return;}if(isClipOnlyTrack(yearTracks[0])){report('"'+yearTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}prefs.originalQueue=yearTracks.map(x=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(yearTracks[0]);report('Playing year '+t.year+'.');}
 function playDecade(t:AudioTrack){if(!t.year)return;const decade=Math.floor(t.year/10)*10;const decadeTracks=tracks.filter(x=>x.year&&Math.floor(x.year/10)*10===decade).sort((a,b)=>(a.year||0)-(b.year||0)||(a.artist||'').localeCompare(b.artist||'')||(a.album||'').localeCompare(b.album||'')||(a.trackNo||0)-(b.trackNo||0));if(!decadeTracks.length)return;if(androidVideoUnavailable(decadeTracks[0])){report(ANDROID_VIDEO_UNAVAILABLE);return;}if(isClipOnlyTrack(decadeTracks[0])){report('"'+decadeTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}prefs.originalQueue=decadeTracks.map(x=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(decadeTracks[0]);report('Playing '+decade+'s.');}

 function card(t:AudioTrack,list:AudioTrack[]){
  const play=button('Play '+t.title,async()=>{await playTrack(t,list);});
  play.className='music-card-play';
  const trackLabel=t.trackNo?(t.trackOf?t.trackNo+'/'+t.trackOf:'#'+t.trackNo):''; const discLabel=t.discNo?(t.discOf?t.discNo+'/'+t.discOf:'Disc '+t.discNo):'';
  const badge=trackBadge(t); const sizeLabel=t.blob?.size?(' · '+formatSize(t.blob.size)):''; const bpmLabel=t.bpm?(' · '+Math.round(t.bpm)+' BPM'):''; const chaptersLabel=t.chapters?.length?(' · '+t.chapters.length+' ch'):''; const lyricsLabel=t.lyrics?' · Lyrics':''; const coverLabel=t.cover?' · Cover':''; const bitrateLabel=t.bitrate?(' · '+Math.round(t.bitrate/1000)+' kbps'):''; const sampleRateLabel=t.sampleRate?(' · '+Math.round(t.sampleRate/1000)+' kHz'):''; const channelsLabel=t.channels?(t.channels===1?' · Mono':t.channels===2?' · Stereo':' · '+t.channels+' ch'):''; const bitDepthLabel=t.bitDepth?(' · '+t.bitDepth+'-bit'):''; const composerLabel=t.composer&&t.composer!==t.artist?(' · '+t.composer):''; const albumArtistLabel=t.albumArtist&&t.albumArtist!==t.artist?(' · '+t.albumArtist):''; const meta=(t.artist||'Unknown artist')+(t.album?' · '+t.album:'')+(trackLabel?' · '+trackLabel:'')+(discLabel?' · '+discLabel:'')+(t.year?' · '+t.year:'')+(t.genre?' · '+t.genre:'')+(formatBadge(t)?' · '+formatBadge(t):'')+(badge.label?' · '+badge.label:'')+(t.duration?' · '+durationText(t.duration):'')+sizeLabel+bpmLabel+chaptersLabel+lyricsLabel+coverLabel+bitrateLabel+sampleRateLabel+channelsLabel+bitDepthLabel+composerLabel+albumArtistLabel;
  const coverEl=art(t);
  coverEl.append(h('span',{class:`music-card-badge music-badge-${badge.kind}`,text:badge.label}));
  const pos=listening.positions[t.id]||0;
  const dur=t.duration||0;
  const pct=dur>0&&pos>0?Math.min(100,Math.round(100*pos/dur)):0;
  const rem=dur>0&&pos>0?Math.max(0,dur-pos):0; const remNote=rem>0?' · ~'+durationText(rem)+' left':''; const progress=pct>0&&pct<100?h('div',{class:'music-card-progress',title:'Resume at '+durationText(pos)+' ('+pct+'%)'+remNote,'aria-hidden':'true'},h('div',{class:'music-card-progress-bar',style:'width:'+pct+'%'})):null;
  const metaWithRem = meta + (rem>0 ? ' · ~'+durationText(rem)+' left' : '') + (pct===100 ? ' · completed' : (pct>0 ? ' · '+pct+'%' : ''));
  if (pct === 100) {
    coverEl.append(h('span',{class:'music-card-completed',title:'Completed','aria-hidden':'true'}, '✓'));
  }
  play.replaceChildren(coverEl,h('strong',{text:t.title}),h('span',{text:metaWithRem}),...(progress?[progress]:[]));
  const liked=prefs.favorites.includes(t.id);
  const likeBtn=button(liked?'Unlike '+t.title:'Like '+t.title,()=>{prefs.favorites=liked?prefs.favorites.filter(id=>id!==t.id):[...prefs.favorites,t.id];save();render();},'heart');
  likeBtn.setAttribute('aria-pressed',String(liked));
  const card=h('article',{class:'music-card'+(t.id===current?.id?' music-card-playing':''),'data-id':t.id},play,button('Play previous',()=>playPrevious(t)),button('Play next',()=>playNext(t)),button('Track Radio',()=>void run(()=>startRadio(t))),t.album?button('Play album',()=>playAlbum(t)):null,t.artist?button('Play artist',()=>playArtist(t)):null,t.genre?button('Play genre',()=>playGenre(t)):null,t.year?button('Play year',()=>playYear(t)):null,t.year?button('Play decade',()=>playDecade(t)):null,button('Queue '+t.title,()=>enqueue(t)),likeBtn);
  card.append(h('details',{class:'music-item-actions'},h('summary',{text:'Track actions'}),button('Music DNA',()=>showMusicDna(t)),button('Details for '+t.title,()=>showDetails(t)),button('Add '+t.title+' to playlist',()=>choosePlaylist(t))));
  return card;
 }

 function showDetails(track:AudioTrack){
  const dialog=h('dialog',{class:'music-dialog track-details-dialog','aria-label':'Audio details'});
  const titleInput=h('input',{type:'text',value:track.title,'aria-label':'Track title',placeholder:'Title'}) as HTMLInputElement;
  const artistInput=h('input',{type:'text',value:track.artist||'','aria-label':'Artist name',placeholder:'Artist'}) as HTMLInputElement;
  const albumInput=h('input',{type:'text',value:track.album||'','aria-label':'Album name',placeholder:'Album'}) as HTMLInputElement;
  const genreInput=h('input',{type:'text',value:track.genre||'','aria-label':'Genre',placeholder:'Genre'}) as HTMLInputElement;
  const yearInput=h('input',{type:'number',min:1900,max:2100,value:track.year?String(track.year):'','aria-label':'Release year',placeholder:'Year'}) as HTMLInputElement;
  const kind=h('select',{'aria-label':'Item content type'},...['music','audiobook','podcast'].map(value=>h('option',{value,text:kindLabel(value as 'music'|'audiobook'|'podcast')})));
  kind.value=track.kind||'music';
  const close=()=>{dialog.close();dialog.remove();};
  async function update(changes:Partial<AudioTrack>){const latest=await library.get(track.id);if(!latest)throw Error('This audio item was removed.');const updated={...latest,...changes};await library.put(updated);if(current?.id===track.id){current=updated;renderLyrics();paint();}await refresh();close();}
  const lyricsFile=h('input',{type:'file',accept:'.lrc,.txt,text/plain','aria-label':'Import timed lyrics'});
  lyricsFile.addEventListener('change',()=>void run(async()=>{const file=lyricsFile.files?.[0];if(!file)return;if(file.size>200000)throw Error('Lyrics files must be under 200 KB.');const text=await file.text();if(!parseLyrics(text).lines.length)throw Error('Choose a nonempty lyrics file.');await update({lyrics:text});report('Lyrics saved locally.');}));

  const saveMetadataBtn=button('Save metadata',()=>{
   const nextTitle=titleInput.value.trim()||track.name;
   const nextArtist=artistInput.value.trim()||undefined;
   const nextAlbum=albumInput.value.trim()||undefined;
   const nextGenre=genreInput.value.trim()||undefined;
   const nextYear=yearInput.value.trim()?Number(yearInput.value):undefined;
   void run(async()=>{
    await update({
     title:nextTitle,
     artist:nextArtist,
     album:nextAlbum,
     genre:nextGenre,
     year:nextYear&&Number.isFinite(nextYear)?nextYear:undefined,
     kind:kind.value as 'music'|'audiobook'|'podcast',
    });
    report('Updated metadata for “'+nextTitle+'”.');
   });
  });

  dialog.append(
   h('h3',{text:'Edit Track Metadata'}),
   h('p',{class:'hint',text:[track.name,formatBadge(track)].filter(Boolean).join(' · ')}),
   h('label',{},'Title',titleInput),
   h('label',{},'Artist',artistInput),
   h('label',{},'Album',albumInput),
   h('label',{},'Genre',genreInput),
   h('label',{},'Year',yearInput),
   h('label',{},'Content Type',kind),
   h('label',{},'Timed Lyrics (.lrc)',lyricsFile),
   h('div',{class:'row',style:'margin-top:12px;gap:8px;'},saveMetadataBtn,button('Cancel',close))
  );
  dialog.addEventListener('cancel',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
 }

 async function choosePlaylist(t:AudioTrack){
  if(!playlists.length){report('Create a playlist in Playlists first.');return;}
  const choices=h('dialog',{class:'music-dialog'});
  choices.append(h('h3',{text:'Add to playlist'}),...playlists.map(p=>button(p.name,async()=>{await library.savePlaylist({...p,order:[...new Set([...p.order,t.id])]});choices.close();choices.remove();await refresh();report('Added to '+p.name+'.');})),button('Cancel',()=>{choices.close();choices.remove();}));
  choices.addEventListener('cancel',()=>choices.remove());document.body.append(choices);choices.showModal();
 }

 function renderQueue(){
  const chapters=current?.chapters||[];
  function move(id:string,delta:number){const at=queue.indexOf(id),to=at+delta;if(at<0||to<0||to>=queue.length)return;[queue[at],queue[to]]=[queue[to],queue[at]];prefs.originalQueue=[...queue];save();renderQueue();}
  const ci=current?queue.indexOf(current.id):-1;
  const remIds=ci>=0?queue.slice(ci+1):queue.slice();
  const remTime=remIds.map(id=>tracks.find(t=>t.id===id)).reduce((n,t)=>n+(t?.duration||0),0);
  const remCount=remIds.length;
  const total=queue.length;
  const allTime=queue.map(id=>tracks.find(t=>t.id===id)).reduce((n,t)=>n+(t?.duration||0),0);
  const remPct=total>0?Math.round(remCount/total*100):0;
  const timePct=allTime>0?Math.round(remTime/allTime*100):0;
  const remLabel=remCount>0?(remCount+' remaining of '+total+(remPct>0?' · '+remPct+'% tracks left':'')+(remTime>0?' · '+durationText(remTime)+' left'+(timePct>0?' · '+timePct+'% time left':''):'')):(total?'of '+total:'');
  queuePanel.replaceChildren(h('div',{class:'music-queue-header'},h('h3',{text:(chapters.length?'Chapters':'Up next')+(remLabel?' · '+remLabel:'')}),button('Save named queue',()=>{if(!queue.length){report('Queue is empty.');return;}void run(async()=>{const name=await askText('Name for this queue (restores queue, track and position later)');if(!name?.trim())return;prefs.namedQueues=upsertNamedQueue(prefs.namedQueues,{name:name.trim(),queue:[...queue],current:current?.id,position:audio.readyState?audio.currentTime:pending});save();renderQueue();report('Saved named queue “'+name.trim()+'”.');});}),...prefs.namedQueues.flatMap(q=>[button('Restore queue '+q.name,()=>{const restored=restoreNamedQueue(q,tracks.map(t=>t.id));if(!restored.queue.length||!restored.current){report('Named queue “'+q.name+'” has no tracks left in the library.');return;}queue=restored.queue;prefs.originalQueue=[...queue];const track=tracks.find(t=>t.id===restored.current);save();renderQueue();if(track)void select(track,false,restored.position);report('Restored queue “'+q.name+'” — press play to continue where you left off.');}),button('Delete queue '+q.name,()=>{prefs.namedQueues=prefs.namedQueues.filter(x=>x.id!==q.id);save();renderQueue();report('Deleted named queue “'+q.name+'”.');})]),button('Save queue as playlist',()=>{if(!queue.length){report('Queue is empty.');return;}void run(async()=>{const name=await askText('Playlist name for current queue');if(!name?.trim())return;await library.savePlaylist({id:crypto.randomUUID(),name:name.trim(),order:[...queue]});report('Saved queue as playlist “'+name.trim()+'”.');await refresh();});}),button('Shuffle remaining',()=>{if(queue.length<2){report('Not enough tracks to shuffle.');return;}const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to shuffle.');return;}for(let i=tail.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[tail[i],tail[j]]=[tail[j],tail[i]];}queue=[...head,...tail];prefs.originalQueue=[...queue];save();renderQueue();report('Shuffled remaining queue.');}),button('Reverse remaining',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to reverse.');return;}tail.reverse();queue=[...head,...tail];prefs.originalQueue=[...queue];save();renderQueue();report('Reversed remaining queue.');}),button('Sort remaining by title',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a)?.title||'';const tb=tracks.find(t=>t.id===b)?.title||'';return ta.localeCompare(tb);});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by title.');}),button('Sort remaining by artist',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const aa=(ta?.artist||'')+'|'+(ta?.title||'');const bb=(tb?.artist||'')+'|'+(tb?.title||'');return aa.localeCompare(bb);});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by artist.');}),button('Sort remaining by album',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const aa=(ta?.album||'')+'|'+(String(ta?.trackNo||999).padStart(4,'0'))+'|'+(ta?.title||'');const bb=(tb?.album||'')+'|'+(String(tb?.trackNo||999).padStart(4,'0'))+'|'+(tb?.title||'');return aa.localeCompare(bb);});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by album.');}),button('Sort remaining by duration',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);return (tb?.duration||0)-(ta?.duration||0);});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by duration.');}),button('Sort remaining by year',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const ya=ta?.year||0,yb=tb?.year||0;if(yb!==ya)return yb-ya;return (ta?.title||'').localeCompare(tb?.title||'');});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by year.');}),button('Sort remaining by genre',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const ga=(ta?.genre||'')+'|'+(ta?.title||'');const gb=(tb?.genre||'')+'|'+(tb?.title||'');return ga.localeCompare(gb);});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by genre.');}),button('Sort remaining by track number',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const na=ta?.trackNo||9999,nb=tb?.trackNo||9999;if(na!==nb)return na-nb;return (ta?.title||'').localeCompare(tb?.title||'');});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by track number.');}),button('Sort remaining by added date',()=>{const ci=current?queue.indexOf(current.id):-1;const head=ci>=0?queue.slice(0,ci+1):[];const tail=ci>=0?queue.slice(ci+1):[...queue];if(tail.length<2){report('Nothing left to sort.');return;}const sorted=tail.slice().sort((a,b)=>{const ta=tracks.find(t=>t.id===a);const tb=tracks.find(t=>t.id===b);const ca=ta?.created||0,cb=tb?.created||0;if(cb!==ca)return cb-ca;return (ta?.title||'').localeCompare(tb?.title||'');});queue=[...head,...sorted];prefs.originalQueue=[...queue];save();renderQueue();report('Sorted remaining queue by added date.');}),button('Clear remaining',()=>{const ci=current?queue.indexOf(current.id):-1;if(ci<0||ci===queue.length-1){report('Nothing remaining to clear.');return;}queue=queue.slice(0,ci+1);prefs.originalQueue=[...queue];save();renderQueue();report('Cleared remaining queue.');}),button('Clear before current',()=>{const ci=current?queue.indexOf(current.id):-1;if(ci<=0){report('Nothing before current to clear.');return;}queue=queue.slice(ci);prefs.originalQueue=[...queue];save();renderQueue();report('Cleared tracks before current.');}),button('Remove duplicates',()=>{const seen=new Set<string>();const next=queue.filter(id=>{if(seen.has(id))return false;seen.add(id);return true;});if(next.length===queue.length){report('No duplicates in queue.');return;}queue=next;prefs.originalQueue=[...queue];save();renderQueue();report('Removed duplicate tracks from queue.');}),button('Clear all',()=>{if(!queue.length){report('Queue is already empty.');return;}void run(async()=>{if(!await askConfirm('Clear the entire queue? Playback will stop.'))return;queue=[];prefs.originalQueue=[];current=undefined;audio.pause();audio.currentTime=0;save();renderQueue();paint();report('Cleared entire queue.');});})),...(chapters.length?chapters.map(c=>button(c.title,()=>{audio.currentTime=c.start;paint();save();})):queue.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t).map(t=>{
    const row=h('div',{class:'music-queue-row'}),up=button('▲',()=>move(t.id,-1)),down=button('▼',()=>move(t.id,1));
    up.title='Move up '+t.title;up.setAttribute('aria-label','Move up '+t.title);up.disabled=queue.indexOf(t.id)===0;
    down.title='Move down '+t.title;down.setAttribute('aria-label','Move down '+t.title);down.disabled=queue.indexOf(t.id)===queue.length-1;
    const reorder=(icon:string,label:string,msg:string,place:(idx:number)=>number|null)=>{
     const btn=button(icon,()=>{const idx=queue.indexOf(t.id);if(idx<0)return;const item=queue.splice(idx,1)[0];const at=place(idx);if(at===null||at===idx){queue.splice(idx,0,item);return;}queue.splice(at,0,item);prefs.originalQueue=[...queue];save();renderQueue();report(msg);});
     btn.title=label+' '+t.title;btn.setAttribute('aria-label',label+' '+t.title);
     return btn;
    };
    const toTop=reorder('⤒','Move to top','Moved to top of queue.',i=>i<=0?null:0),toBottom=reorder('⤓','Move to bottom','Moved to bottom of queue.',i=>i>=queue.length?null:queue.length),afterCur=reorder('↷','Move after current','Moved after current track.',()=>{if(!current)return null;const c=queue.indexOf(current.id);return c<0?null:c+1;}),beforeCur=reorder('↶','Move before current','Moved before current track.',()=>{if(!current)return null;const c=queue.indexOf(current.id);return c<=0?null:c;});
    const remBtn=button('✕',()=>{queue=removeTrack(queue,t.id);if(prefs.originalQueue)prefs.originalQueue=removeTrack(prefs.originalQueue,t.id);save();renderQueue();report('Removed from queue.');});
    remBtn.title='Remove from queue '+t.title;remBtn.setAttribute('aria-label','Remove from queue '+t.title);
    const mainBtn=button(t.title+(t.id===current?.id?' (playing)':''),async()=>{await select(t);});
    mainBtn.style.flex='1';mainBtn.style.textAlign='left';
    row.append(mainBtn,up,down,toTop,toBottom,afterCur,beforeCur,remBtn);return row;
  })));
  if(!queuePanel.querySelector('button'))queuePanel.append(h('p',{class:'music-muted',text:'Your queue is empty. Add a track to play next.'}));
 }

 function saveEpisode(){
  if(current?.kind!=='podcast'||!audio.readyState)return;
  updateEpisodePosition(current.id,audio.currentTime);
  if(duration()>0&&audio.currentTime>=duration()-15){
   markEpisodePlayed(current.id,true);
  }
 }

 let nativeRequest=0;
 function mediaCall(op:string,data:unknown){
  const native=(window as unknown as {AnFAndroid?:{mediaRequest?:(id:string,op:string,json:string)=>void}}).AnFAndroid;
  if(!native?.mediaRequest)return Promise.reject(Error('Lock-screen controls are on the Android app.'));
  const id=nativeBridgeId(++nativeRequest);
  return new Promise<unknown>((resolve,reject)=>{
   const win=window as unknown as {AnFMediaResult?:(id:string,value:string,error:string)=>void;coucouMediaResult?:(id:string,value:string,error:string)=>void};
   const prevAnF=win.AnFMediaResult,prevCoucou=win.coucouMediaResult;
   const timer=setTimeout(()=>{win.AnFMediaResult=prevAnF;win.coucouMediaResult=prevCoucou;reject(Error('Android player did not respond.'));},20000);
   const handler=(rid:string,value:string,error:string)=>{
    if(rid!==id){prevAnF?.(rid,value,error);prevCoucou?.(rid,value,error);return;}
    clearTimeout(timer);win.AnFMediaResult=prevAnF;win.coucouMediaResult=prevCoucou;
    if(error)reject(Error(error));else{try{resolve(value?JSON.parse(value):{});}catch{reject(Error('Invalid Android player response.'));}}
   };
   win.AnFMediaResult=handler;win.coucouMediaResult=handler;
   native.mediaRequest!(id,op,JSON.stringify(data));
  });
 }
 async function playOnLockScreen(){
  const native=(window as unknown as {AnFAndroid?:{mediaRequest?:(id:string,op:string,json:string)=>void}}).AnFAndroid;
  if(!native?.mediaRequest){report('Lock-screen controls are on the Android app. Here, headset keys control playback.');return;}
  if(!current){report('Play something first.');return;}
  const track=current;
  const blobSize=track.streamUrl?1:track.blob.size;
  const plan=lockScreenPlan({id:track.id,name:track.name,title:track.title,artist:track.artist,album:track.album,kind:track.kind,streamUrl:track.streamUrl,blobSize});
  if(plan.kind==='stay'){report(plan.reason);return;}
  const bytes=plan.kind==='file'?new Uint8Array(await track.blob.arrayBuffer()):undefined;
  const sha256=bytes?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join(''):undefined;
  const message=await handOffLockScreen({id:track.id,name:track.name,title:track.title,artist:track.artist,album:track.album,kind:track.kind,streamUrl:track.streamUrl,blobSize,bytes,sha256},audio.currentTime||0,mediaCall);
  if(message==='Handed to the Android player.')pause();
  report(message);
 }

 function sorted(list:AudioTrack[]){
  const copy=[...list];
  if(prefs.sort==='title')return copy.sort((a,b)=>a.title.localeCompare(b.title));
  if(prefs.sort==='title-desc')return copy.sort((a,b)=>b.title.localeCompare(a.title));
  if(prefs.sort==='artist')return copy.sort((a,b)=>(a.artist||'').localeCompare(b.artist||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='artist-desc')return copy.sort((a,b)=>(b.artist||'').localeCompare(a.artist||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='longest')return copy.sort((a,b)=>(b.duration||0)-(a.duration||0));
  if(prefs.sort==='shortest')return copy.sort((a,b)=>(a.duration||0)-(b.duration||0));
  if(prefs.sort==='year')return copy.sort((a,b)=>(b.year||0)-(a.year||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='year-desc')return copy.sort((a,b)=>(a.year||0)-(b.year||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='oldest')return copy.sort((a,b)=>(a.created||0)-(b.created||0));
  if(prefs.sort==='mostplayed')return copy.sort((a,b)=>(listening.seconds[new Date().getFullYear()+'|'+b.id]||0)-(listening.seconds[new Date().getFullYear()+'|'+a.id]||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='leastplayed')return copy.sort((a,b)=>(listening.seconds[new Date().getFullYear()+'|'+a.id]||0)-(listening.seconds[new Date().getFullYear()+'|'+b.id]||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='album')return copy.sort((a,b)=>(a.album||'').localeCompare(b.album||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='album-desc')return copy.sort((a,b)=>(b.album||'').localeCompare(a.album||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='genre')return copy.sort((a,b)=>(a.genre||'').localeCompare(b.genre||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='genre-desc')return copy.sort((a,b)=>(b.genre||'').localeCompare(a.genre||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='recent'){
    const order = new Map(prefs.recent.map((id, i) => [id, i]));
    return copy.sort((a,b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999) || a.title.localeCompare(b.title));
  }
  if(prefs.sort==='trackno')return copy.sort((a,b)=>(a.trackNo||999)-(b.trackNo||999)||a.title.localeCompare(b.title));
  if(prefs.sort==='composer')return copy.sort((a,b)=>(a.composer||'').localeCompare(b.composer||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='composer-desc')return copy.sort((a,b)=>(b.composer||'').localeCompare(a.composer||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='discno')return copy.sort((a,b)=>(a.discNo||999)-(b.discNo||999)||(a.trackNo||999)-(b.trackNo||999)||a.title.localeCompare(b.title));
  if(prefs.sort==='albumartist')return copy.sort((a,b)=>(a.albumArtist||'').localeCompare(b.albumArtist||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='albumartist-desc')return copy.sort((a,b)=>(b.albumArtist||'').localeCompare(a.albumArtist||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='bitrate')return copy.sort((a,b)=>(b.bitrate||0)-(a.bitrate||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='bitrate-desc')return copy.sort((a,b)=>(a.bitrate||0)-(b.bitrate||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='size')return copy.sort((a,b)=>(b.blob?.size||0)-(a.blob?.size||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='size-desc')return copy.sort((a,b)=>(a.blob?.size||0)-(b.blob?.size||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='samplerate')return copy.sort((a,b)=>(b.sampleRate||0)-(a.sampleRate||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='samplerate-desc')return copy.sort((a,b)=>(a.sampleRate||0)-(b.sampleRate||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='channels')return copy.sort((a,b)=>(b.channels||0)-(a.channels||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='channels-desc')return copy.sort((a,b)=>(a.channels||0)-(b.channels||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='bpm')return copy.sort((a,b)=>(b.bpm||0)-(a.bpm||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='bpm-desc')return copy.sort((a,b)=>(a.bpm||0)-(b.bpm||0)||a.title.localeCompare(b.title));
   if(prefs.sort==='bitdepth')return copy.sort((a,b)=>(b.bitDepth||0)-(a.bitDepth||0)||a.title.localeCompare(b.title));
   if(prefs.sort==='bitdepth-desc')return copy.sort((a,b)=>(a.bitDepth||0)-(b.bitDepth||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='format')return copy.sort((a,b)=>(a.format||'').localeCompare(b.format||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='format-desc')return copy.sort((a,b)=>(b.format||'').localeCompare(a.format||'')||a.title.localeCompare(b.title));
  if(prefs.sort==='chapters')return copy.sort((a,b)=>(b.chapters?.length||0)-(a.chapters?.length||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='chapters-desc')return copy.sort((a,b)=>(a.chapters?.length||0)-(b.chapters?.length||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='lyrics')return copy.sort((a,b)=>(b.lyrics?1:0)-(a.lyrics?1:0)||(b.lyrics?.length||0)-(a.lyrics?.length||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='lyrics-desc')return copy.sort((a,b)=>(a.lyrics?1:0)-(b.lyrics?1:0)||(a.lyrics?.length||0)-(b.lyrics?.length||0)||a.title.localeCompare(b.title));
  if(prefs.sort==='cover')return copy.sort((a,b)=>(b.coverUrl?1:0)-(a.coverUrl?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='cover-desc')return copy.sort((a,b)=>(a.coverUrl?1:0)-(b.coverUrl?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbpm')return copy.sort((a,b)=>(b.bpm?1:0)-(a.bpm?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbpm-desc')return copy.sort((a,b)=>(a.bpm?1:0)-(b.bpm?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasyear')return copy.sort((a,b)=>(b.year?1:0)-(a.year?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasyear-desc')return copy.sort((a,b)=>(a.year?1:0)-(b.year?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasgenre')return copy.sort((a,b)=>(b.genre?1:0)-(a.genre?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasgenre-desc')return copy.sort((a,b)=>(a.genre?1:0)-(b.genre?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasartist')return copy.sort((a,b)=>(b.artist?1:0)-(a.artist?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasartist-desc')return copy.sort((a,b)=>(a.artist?1:0)-(b.artist?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasalbum')return copy.sort((a,b)=>(b.album?1:0)-(a.album?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasalbum-desc')return copy.sort((a,b)=>(a.album?1:0)-(b.album?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hascomposer')return copy.sort((a,b)=>(b.composer?1:0)-(a.composer?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hascomposer-desc')return copy.sort((a,b)=>(a.composer?1:0)-(b.composer?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hastrackno')return copy.sort((a,b)=>(b.trackNo?1:0)-(a.trackNo?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hastrackno-desc')return copy.sort((a,b)=>(a.trackNo?1:0)-(b.trackNo?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasdiscno')return copy.sort((a,b)=>(b.discNo?1:0)-(a.discNo?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasdiscno-desc')return copy.sort((a,b)=>(a.discNo?1:0)-(b.discNo?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasalbumartist')return copy.sort((a,b)=>(b.albumArtist?1:0)-(a.albumArtist?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasalbumartist-desc')return copy.sort((a,b)=>(a.albumArtist?1:0)-(b.albumArtist?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbitrate')return copy.sort((a,b)=>(b.bitrate?1:0)-(a.bitrate?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbitrate-desc')return copy.sort((a,b)=>(a.bitrate?1:0)-(b.bitrate?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hassamplerate')return copy.sort((a,b)=>(b.sampleRate?1:0)-(a.sampleRate?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hassamplerate-desc')return copy.sort((a,b)=>(a.sampleRate?1:0)-(b.sampleRate?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='haschannels')return copy.sort((a,b)=>(b.channels?1:0)-(a.channels?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='haschannels-desc')return copy.sort((a,b)=>(a.channels?1:0)-(b.channels?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbitdepth')return copy.sort((a,b)=>(b.bitDepth?1:0)-(a.bitDepth?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasbitdepth-desc')return copy.sort((a,b)=>(a.bitDepth?1:0)-(b.bitDepth?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasformat')return copy.sort((a,b)=>(b.format?1:0)-(a.format?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasformat-desc')return copy.sort((a,b)=>(a.format?1:0)-(b.format?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasduration')return copy.sort((a,b)=>(b.duration?1:0)-(a.duration?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hasduration-desc')return copy.sort((a,b)=>(a.duration?1:0)-(b.duration?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hassize')return copy.sort((a,b)=>(b.blob?.size?1:0)-(a.blob?.size?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='hassize-desc')return copy.sort((a,b)=>(a.blob?.size?1:0)-(b.blob?.size?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='haschapters')return copy.sort((a,b)=>(b.chapters?.length?1:0)-(a.chapters?.length?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='haschapters-desc')return copy.sort((a,b)=>(a.chapters?.length?1:0)-(b.chapters?.length?1:0)||a.title.localeCompare(b.title));
  if(prefs.sort==='random'){
    for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
    return copy;
  }
  return copy.sort((a,b)=>(b.created||0)-(a.created||0));
 }

 async function playRadio(item:RadioStation){
  // An http:// station can never play in the desktop webview: Rust refuses http and the element is blocked as mixed content. Say so instead of failing silently.
  if(!/^https:\/\//i.test(item.streamUrl)){
   report(item.name+' only offers an insecure (http) stream, which the desktop app cannot play.');
   return;
  }
  try{
   const track:AudioTrack={
    id:item.id,
    title:item.name,
    artist:(item.country?item.country+' • ':'')+(item.tags[0]?item.tags[0].toUpperCase()+' ':'')+(item.bitrate?item.bitrate+'kbps ':'')+'Live',
    name:item.name,
    album:item.tags.slice(0,3).join(', ')||'Live Internet Radio',
    kind:'music',
    blob:new Blob([],{type:'audio/mpeg'}),
    streamUrl:item.streamUrl,
    coverUrl:item.favicon,
    format:'radio',
    created:Date.now()
   };
   playTrack(track,[track]);
   report('Streaming '+item.name+' live.');
  }catch(error){
   report('Could not stream radio station: '+String(error).replace(/^Error:\s*/,''));
  }
 }

 async function startPlaylist(playlist:AudioPlaylist):Promise<PlaylistVoiceResult>{
  const list = playlist.order.map((id) => tracks.find((t) => t.id === id)).filter((t): t is AudioTrack => !!t);
  if (!list.length) return { ok: false, name: playlist.name, reason: 'empty' };
  if (isClipOnlyTrack(list[0])) return { ok: false, name: playlist.name, count: list.length, track: list[0].title, reason: 'preview-only' };
  prefs.originalQueue = list.map((t) => t.id);
  queue = [...prefs.originalQueue];
  save();
  await select(list[0]);
  return { ok: true, name: playlist.name, count: list.length };
 }

 async function playPodcastEpisode(ep:PodcastEpisode,f:PodcastFeed){
  let track=tracks.find(t=>t.id==='podcast:'+ep.id||(ep.localTrackId&&t.id===ep.localTrackId));
  if(!track){
   track={
    id:'podcast:'+ep.id,
    title:ep.title,
    artist:f.title||'Podcast',
    name:ep.title,
    album:f.title||'Podcast',
    kind:'podcast',
    blob:new Blob([],{type:ep.enclosureType||'audio/mpeg'}),
    streamUrl:ep.audioUrl,
    coverUrl:ep.image||f.image,
    duration:ep.duration,
    format:ep.enclosureType||'audio/mpeg',
    created:Date.now()
   };
  }
  await select(track,true,ep.playbackPosition||0);
 }

 function render(){
const optionsOpen=root.querySelector<HTMLDetailsElement>('.music-listening-options')?.open||false;
  for(const url of artUrls)URL.revokeObjectURL(url);
  artUrls=[];
  for(const [,b] of tabButtons.entries()){
   const selected=b.id==='music-tab-'+tab.replace(/\s+/g,'-');
   b.setAttribute('aria-selected',String(selected));
   b.tabIndex=selected?0:-1;
   b.classList.toggle('active',selected);
  }

  // --- TAB: SMART MIXES (Spotify Smart Mixes & Mood Flow) ---
  if(tab==='smart mixes'||tab==='smart-mixes'){
   const summaries=listAvailableMixes(tracks);
   const mixGrid=h('div',{class:'music-grid smart-mix-grid'});
   for(const item of summaries){
    const cardEl=h('article',{class:'music-card smart-mix-card'});
    const playBtn=button('Play mix',()=>{
     const fullMix=generateSmartMix(tracks,item.mood,40);
     if(!fullMix.tracks.length){
      report('No tracks match the '+item.title+' mix yet. Add music to your library.');
      return;
     }
     if(isClipOnlyTrack(fullMix.tracks[0])){report('"'+fullMix.tracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}
     playTrack(fullMix.tracks[0],fullMix.tracks);
     report('Playing '+item.title+' ('+fullMix.tracks.length+' tracks).');
    });
    const exportBtn=button('Export .m3u',()=>{
     const fullMix=generateSmartMix(tracks,item.mood,40);
     const m3u=exportMixToM3u(fullMix);
     const blob=new Blob([m3u],{type:'audio/x-mpegurl;charset=utf-8'});
     const url=URL.createObjectURL(blob);
     const link=h('a',{href:url,download:item.mood+'-mix.m3u'});
     link.click();
     setTimeout(()=>URL.revokeObjectURL(url),30000);
     report('Exported '+item.title+' as standard M3U playlist');
    });
    cardEl.append(
     h('h3',{text:item.title}),
     h('p',{class:'smart-mix-desc',text:item.description}),
     h('p',{class:'hint',text:item.trackCount+' available · '+durationText(item.totalDurationSeconds)}),
     h('div',{class:'row'},playBtn,exportBtn)
    );
    mixGrid.append(cardEl);
   }
   content.replaceChildren(
    h('h2',{text:'Spotify Smart Mixes & Mood Flow'}),
    h('p',{class:'hint',text:'Auto-curated offline smart playlists partitioned by acoustic profile, tempo, and listening history.'}),
    mixGrid
   );
   return;
  }

  // --- TAB: PODCASTS (Two-level navigation) ---
  if(tab==='podcasts'){
   if(selectedFeed===null){
    // Level 1: Subscriptions Grid
    const feedGrid=h('div',{class:'music-feed-grid'});
    for(const f of feeds){
     const unplayed=f.episodes.filter(ep=>!ep.played).length;
     const card=h('article',{class:'music-feed-card'},
      h('div',{class:'music-feed-art'},f.image?coverImg(f.image):svg(icons.music,40,{stroke:1.2})),
      h('div',{class:'music-feed-meta'},h('strong',{text:f.title||f.url}),h('span',{text:(f.episodes.length)+' episodes · '+unplayed+' unplayed'})),
      button('Open podcast',()=>void run(async()=>{selectedFeed=f;render();})),
      button('Refresh feed',()=>void run(()=>refreshFeed(f))),
      button('Remove',()=>void run(()=>removeFeed(f)))
     );
     feedGrid.append(card);
    }

    content.replaceChildren(
     h('div',{class:'music-toolbar'},
      button('Add feed',()=>void run(addFeed)),
      button('Refresh all feeds',()=>void run(refreshFeeds))
     ),
     h('p',{class:'music-count',text:feeds.length+' podcast subscription'+(feeds.length===1?'':'s')}),
     feeds.length?feedGrid:h('p',{class:'music-empty',text:'No podcast subscriptions yet. Click "Add feed" to subscribe to any RSS feed.'})
    );
    return;
   }else{
    // Level 2: Feed Detail & Episodes List
    const f=selectedFeed;
    const header=h('div',{class:'music-feed-header'},
     h('div',{class:'music-feed-header-art'},f.image?coverImg(f.image):svg(icons.music,50,{stroke:1.2})),
     h('div',{class:'music-feed-header-info'},
      h('h3',{text:f.title||f.url}),
      h('p',{text:f.description||'Podcast subscription'}),
      h('div',{class:'music-feed-header-actions'},
       button('Refresh feed',()=>void run(async()=>{await refreshFeed(f);selectedFeed=feeds.find(x=>x.url===f.url)||f;render();})),
       button('Mark all played',()=>void run(async()=>{for(const ep of f.episodes)markEpisodePlayed(ep.id,true);render();report('All episodes marked as played.');})),
       button('Unsubscribe',()=>void run(async()=>{await removeFeed(f);selectedFeed=null;render();}))
      )
     )
    );

    const epList=h('div',{class:'music-episodes-list'});
    for(const ep of f.episodes){
     const isDownloaded=ep.downloadStatus==='downloaded'||tracks.some(t=>t.id==='podcast:'+ep.id);
     const epCard=h('article',{class:'music-episode-card'+(ep.played?' played':'')},
      h('div',{class:'music-episode-top'},
       h('h4',{class:'music-episode-title',text:ep.title}),
       h('span',{class:'music-episode-meta',text:(ep.duration?durationText(ep.duration):'')+(ep.published?' · '+ep.published:'')+(ep.played?' · (Played)':'')})
      ),
      ep.summary?h('p',{class:'music-episode-summary',text:ep.summary}):null,
      h('div',{class:'music-episode-actions'},
       button(ep.playbackPosition>0&&!ep.played?'Resume ('+durationText(ep.playbackPosition)+')':ep.played?'Play again':'Play episode',()=>void run(()=>playPodcastEpisode(ep,f)),'play'),
       button(ep.played?'Mark unplayed':'Mark played',()=>void run(async()=>{markEpisodePlayed(ep.id,!ep.played);ep.played=!ep.played;render();})),
       button(isDownloaded?'Delete download':ep.downloadStatus==='downloading'?'Downloading in AnF...':ep.downloadStatus==='error'?'Retry download':ep.enclosureLength?'Download offline ('+Math.round(ep.enclosureLength/1e6)+' MB)':'Download offline',()=>void run(async()=>{
        if(isDownloaded){
         await removeDownloadedPodcast(library,ep.id);
         ep.downloadStatus='none';
         await refresh();
         report('Deleted downloaded episode.');
        }else{
         report('Downloading episode inside AnF for offline listening...');
         await downloadPodcastEnclosure(library,ep,f.title);
         await refresh();
         report('Episode downloaded for offline listening.');
        }
       })),
       button('Queue',()=>void run(async()=>{
        let track=tracks.find(t=>t.id==='podcast:'+ep.id);
        if(!track){
         track={id:'podcast:'+ep.id,title:ep.title,artist:f.title||'Podcast',name:ep.title,album:f.title||'Podcast',kind:'podcast',blob:new Blob([],{type:ep.enclosureType||'audio/mpeg'}),streamUrl:ep.audioUrl,coverUrl:ep.image||f.image,duration:ep.duration,format:ep.enclosureType||'audio/mpeg',created:Date.now()};
        }
        enqueue(track);
       }))
      )
     );
     epList.append(epCard);
    }

    content.replaceChildren(
     h('div',{class:'music-toolbar'},button('← Back to all feeds',()=>void run(async()=>{selectedFeed=null;render();}))),
     h('div',{class:'music-feed-detail'},header,epList)
    );
    return;
   }
  }

  // --- TAB: AUDIUS (free streaming independent music without accounts or DRM) ---
  if(tab==='audius'){
   const query=h('input',{type:'search','aria-label':'Search Audius music',placeholder:'Search songs, artists, or genres on Audius',value:audiusQuery}) as HTMLInputElement;
   query.addEventListener('keydown',event=>{if(event.key==='Enter')void run(searchStream);});
   async function searchStream(){
    const text=query.value.trim();
    audiusQuery=text;
    audiusError='';
    if(!text){
     audiusBusy=true;render();
     try{
      audiusResults=await trendingAudius(24);
      report('Loaded trending tracks on Audius.');
     }catch(error){
      audiusResults=[];
      audiusError=String(error).replace(/^Error:\s*/,'');
      report('Could not load trending tracks: '+audiusError);
     }finally{
      audiusBusy=false;render();
     }
     return;
    }
    audiusBusy=true;render();
    try{
     audiusResults=await searchAudius(text,24);
     report(audiusResults.length?'Found '+audiusResults.length+' tracks on Audius.':'No tracks matched on Audius.');
    }catch(error){
     audiusResults=[];
     audiusError=String(error).replace(/^Error:\s*/,'');
     report('Audius search failed: '+audiusError);
    }finally{
     audiusBusy=false;render();
    }
   }
   async function playAudius(item:AudiusTrack){
    try{
     const track:AudioTrack={
      id:'audius:'+item.id,
      title:item.title,
      artist:item.artist||'Audius',
      name:item.title,
      album:item.genre||'Audius',
      kind:'music',
      blob:new Blob([],{type:'audio/mpeg'}),
      streamUrl:item.streamUrl,
      coverUrl:item.artworkUrl,
      format:'audio/mpeg',
      created:Date.now(),
      duration:item.duration||undefined
     };
     playTrack(track,[track]);
     report('Streaming '+item.title+' via Audius.');
    }catch(error){
     report('Could not stream track: '+String(error).replace(/^Error:\s*/,''));
    }
   }
   if(!audiusAttempted && !audiusQuery && !audiusResults.length && !audiusBusy){audiusAttempted=true;
    audiusBusy=true;
    trendingAudius(24).then(tracks=>{audiusResults=tracks;audiusBusy=false;audiusError='';render();}).catch(err=>{audiusBusy=false;audiusError=String(err).replace(/^Error:\s*/,'');report('Could not load Audius tracks: '+audiusError);render();});
   }
   const rows=audiusResults.map(item=>{
    const t=toAudiusTrack(item);
    const play=h('button',{type:'button','aria-label':'Play '+item.title,text:'Play',class:'music-archive-play',onclick:()=>void run(()=>playAudius(item))});
    const playNextBtn=button('Play next',()=>playNext(t));
    const queueBtn=button('Queue',()=>enqueue(t));
    const radioBtn=button('Radio',()=>void run(()=>startRadio(t)));
    return h('article',{class:'music-archive-row'},
     h('div',{class:'music-archive-copy'},
      h('strong',{text:item.title}),
      h('span',{class:'music-archive-meta',text:[item.artist,item.genre,item.duration?durationText(item.duration):''].filter(Boolean).join(' · ')})
     ),
     play,
     playNextBtn,
     queueBtn,
     radioBtn);
   });
   content.replaceChildren(
    h('section',{class:'music-archive'},
     h('h3',{text:'Audius · Free Music Streaming'}),
     h('p',{class:'hint',text:'Decentralized, open-access music streaming with full tracks, official API, and no DRM.'}),
     h('div',{class:'row'},query,button('Search',searchStream),button('Trending',()=>void run(()=>{query.value='';audiusAttempted=true;searchStream();}))),
     audiusBusy?h('p',{class:'hint',text:'Loading tracks from Audius…'}):null,
     ...(rows.length?rows:[h('p',{class:'music-empty',text:audiusBusy?'Loading…':audiusError?'Could not reach Audius: '+audiusError:'Search by song, artist, or genre, or tap Trending.'})]),
     ...(audiusError&&!audiusBusy&&!rows.length?[button('Retry Trending',()=>void run(()=>{query.value='';audiusAttempted=true;searchStream();}))]:[])
    )
   );
   return;
  }


  // --- TAB: RADIO (Free Live Internet Radio from Radio-Browser) ---
  if(tab==='radio'){
   const query=h('input',{type:'search','aria-label':'Search live radio stations',placeholder:'Search 40,000+ live stations by name, city, or keyword…',value:radioQuery}) as HTMLInputElement;
   query.addEventListener('keydown',event=>{if(event.key==='Enter')void run(searchRadio);});

   async function searchRadio(){
    const text=query.value.trim();
    radioQuery=text;
    radioError='';
    if(!text){
     radioBusy=true;render();
     try{
      radioResults=radioTag?await getRadioStationsByTag(radioTag,24):await getTopRadioStations(24);
      report('Loaded top '+(radioTag||'voted')+' radio stations.');
     }catch(error){
      radioResults=[];
      radioError=String(error).replace(/^Error:\s*/,'');
      report('Could not load radio stations: '+radioError);
     }finally{
      radioBusy=false;render();
     }
     return;
    }
    radioBusy=true;render();
    try{
     radioResults=await searchRadioStations(text,24);
     report(radioResults.length?'Found '+radioResults.length+' radio stations.':'No radio stations matched.');
    }catch(error){
     radioResults=[];
     radioError=String(error).replace(/^Error:\s*/,'');
     report('Radio search failed: '+radioError);
    }finally{
     radioBusy=false;render();
    }
   }

   if(!radioAttempted && !radioQuery && !radioResults.length && !radioBusy){
    radioAttempted=true;
    radioBusy=true;
    getRadioStationsByTag(radioTag||'lofi',24).then(stations=>{
     radioResults=stations;radioBusy=false;radioError='';render();
    }).catch(err=>{
     radioBusy=false;radioError=String(err).replace(/^Error:\s*/,'');
     report('Could not load radio stations: '+radioError);render();
    });
   }

   const genreChips=POPULAR_RADIO_TAGS.map(t=>{
    const btn=h('button',{
     type:'button',
     class:'music-chip'+(radioTag===t&&!radioQuery?' active':''),
     text:t.charAt(0).toUpperCase()+t.slice(1),
     onclick:()=>void run(()=>{
      radioTag=t;
      radioQuery='';
      query.value='';
      searchRadio();
     })
    });
    return btn;
   });

   const topBtn=h('button',{
    type:'button',
    class:'music-chip'+(!radioTag&&!radioQuery?' active':''),
    text:'Top Voted',
    onclick:()=>void run(()=>{
     radioTag='';
     radioQuery='';
     query.value='';
     searchRadio();
    })
   });

   const rows=radioResults.map(item=>{
    const play=h('button',{type:'button','aria-label':'Play '+item.name,text:'Play Live',class:'music-archive-play',onclick:()=>void run(()=>playRadio(item))});
    const copyBtn=button('Copy link',async()=>{
     try{
      await navigator.clipboard.writeText(item.streamUrl);
      report('Copied stream link for '+item.name);
     }catch{
      report('Stream URL: '+item.streamUrl);
     }
    });
    return h('article',{class:'music-archive-row'},
     h('div',{class:'music-archive-copy'},
      h('strong',{text:item.name}),
      h('span',{class:'music-archive-meta',text:[item.country,item.codec?(item.codec+(item.bitrate?' '+item.bitrate+'k':'')):'',item.tags.slice(0,3).join(', ')].filter(Boolean).join(' · ')})
     ),
     play,
     copyBtn);
   });

   content.replaceChildren(
    h('section',{class:'music-archive'},
     h('h3',{text:'Live Internet Radio'}),
     h('p',{class:'hint',text:'40,000+ free live global radio stations. Zero accounts, zero tracking, direct high-quality streaming.'}),
     h('div',{class:'row',style:'gap:6px;flex-wrap:wrap;margin:12px 0 16px'},topBtn,...genreChips),
     h('div',{class:'row'},query,button('Search stations',searchRadio),button('Refresh',searchRadio)),
     radioBusy?h('p',{class:'hint',text:'Connecting to Radio Browser…'}):null,
     ...(rows.length?rows:[h('p',{class:'music-empty',text:radioBusy?'Connecting…':radioError?'Could not reach Radio Browser: '+radioError:'Search stations or select a genre above.'})]),
     ...(radioError&&!radioBusy&&!rows.length?[button('Retry',()=>void run(searchRadio))]:[])
    )
   );
   return;
  }

  // --- TAB: SUBSONIC (the user's own Navidrome / Subsonic server or public demo) ---
  if(tab==='subsonic'){
   const settings=loadSubsonicSettings();
   const ready=subsonicReady(settings);
   const isDemo=hasHost(settings.server,'demo.navidrome.org');
   const query=h('input',{type:'search','aria-label':'Search Subsonic server',placeholder:'Search your server by song, artist or album',value:subsonicQuery}) as HTMLInputElement;
   query.addEventListener('keydown',event=>{if(event.key==='Enter')void run(searchServer);});
   async function searchServer(){
    const current=loadSubsonicSettings();
    if(!subsonicReady(current)){report('Connect your server below or tap "Use Public Demo".');return;}
    const text=query.value.trim();
    subsonicQuery=text;
    if(!text){report('Type a song, artist or album to search.');return;}
    subsonicBusy=true;render();
    try{
     subsonicResults=await searchSubsonic(current.server,current.username,text);
     report(subsonicResults.length?'Found '+subsonicResults.length+' tracks on server.':'Nothing matched on server.');
    }catch(error){
     subsonicResults=[];
     report('Subsonic search failed: '+String(error).replace(/^Error:\s*/,''));
    }finally{
     subsonicBusy=false;render();
    }
   }
   async function playServer(item:SubsonicTrack){
    const current=loadSubsonicSettings();
    if(!subsonicReady(current)){report('Connect your server first.');return;}
    try{
     const blob=await streamSubsonic(current.server,current.username,item.id);
     const track:AudioTrack={id:'subsonic:'+item.id,title:item.title,artist:item.artist||'Subsonic',name:item.title,album:item.album||'Subsonic',kind:'music',blob,format:item.suffix||'audio/mpeg',created:Date.now(),duration:item.duration||undefined};
     playTrack(track,[track]);
     report('Playing '+item.title+' from '+current.server);
    }catch(error){
     report('Could not play that track: '+String(error).replace(/^Error:\s*/,''));
    }
   }
   const rows=subsonicResults.map(item=>{
    const play=h('button',{type:'button','aria-label':'Play '+item.title,text:'Play',class:'music-archive-play',onclick:()=>void run(()=>playServer(item))});
    return h('article',{class:'music-archive-row'},
     h('div',{class:'music-archive-copy'},h('strong',{text:item.title}),h('span',{class:'music-archive-meta',text:[item.artist,item.album,item.duration?durationText(item.duration):''].filter(Boolean).join(' · ')})),
     play);
   });

   const inServer=h('input',{type:'url','aria-label':'Subsonic server address',placeholder:'https://your-server.com (or tap Public Demo below)'}) as HTMLInputElement;
   const inUser=h('input',{'aria-label':'Subsonic username',placeholder:'Username',maxlength:128}) as HTMLInputElement;
   const inPass=h('input',{type:'password','aria-label':'Subsonic password',placeholder:'Password (stored in secure vault)',maxlength:512}) as HTMLInputElement;
   const connectBtn=button('Connect & Save',()=>void run(async()=>{
    const s=inServer.value.trim(), u=inUser.value.trim(), p=inPass.value;
    if(!s||!u){report('Enter your server address and username, or tap Use Public Demo.');return;}
    saveSubsonicSettings({server:s,username:u});
    await saveSubsonicPassword(p).catch(()=>{});
    report('Connecting to '+s+'…');
    try{
     const testRes=await testSubsonic(s,u);
     report('Connected: '+testRes);
    }catch(e){
     report('Saved credentials. '+String(e).replace(/^Error:\s*/,''));
    }
    render();
   }));
   const demoBtn=button('Use Public Navidrome Demo (Instant Connect)',()=>void run(async()=>{
    report('Connecting to official Navidrome public demo…');
    await connectDemoSubsonic();
    report('Connected to Navidrome public demo! Ready to search.');
    render();
   }));

   const statusBar=ready?h('div',{class:'row',style:'align-items:center;justify-content:space-between;margin-bottom:12px'},
    h('span',{class:'hint',text:(isDemo?'⚡ Public Demo Server: ':'Connected Server: ')+settings.server+' ('+settings.username+')'}),
    button('Disconnect / Change',()=>void run(async()=>{
     clearSubsonicSettings();
     subsonicResults=[];
     report('Subsonic server disconnected.');
     render();
    }))
   ):null;

   content.replaceChildren(
    h('section',{class:'music-archive'},
     h('h3',{text:'Subsonic / Navidrome'}),
     h('p',{class:'hint',text:'Stream music from your personal Subsonic or Navidrome server, or explore instantly with the official public demo server.'}),
     statusBar,
     ...(ready?[
       h('div',{class:'row'},query,button('Search server',searchServer),button('Explore Library',()=>void run(async()=>{query.value='';subsonicQuery='';subsonicBusy=true;render();try{subsonicResults=await searchSubsonic(settings.server,settings.username,'');if(!subsonicResults.length)subsonicResults=await searchSubsonic(settings.server,settings.username,'a');report('Found '+subsonicResults.length+' tracks on server.');}catch(e){report('Could not browse: '+String(e).replace(/^Error:\s*/,''));}finally{subsonicBusy=false;render();}}))),
       subsonicBusy?h('p',{class:'hint',text:'Searching server…'}):null,
       ...(rows.length?rows:[h('p',{class:'music-empty',text:subsonicQuery?'No tracks matched that search.':'Search your server by song, artist or album, or tap Explore Library.'})])
     ]:[
       h('div',{class:'subsonic-setup-card',style:'display:flex;flex-direction:column;gap:8px;max-width:560px;margin:16px 0;padding:16px;background:var(--anf-surface);border:1px solid var(--anf-border);border-radius:12px'},
        h('strong',{text:'Quick Connect or Try Public Demo'}),
        h('p',{class:'hint',text:'Tap "Use Public Navidrome Demo" to explore an open music catalog instantly, or enter your personal server details:'}),
        h('div',{class:'row'},inServer),
        h('div',{class:'row'},inUser,inPass),
        h('div',{class:'row'},connectBtn,demoBtn)
       )
     ])
    )
   );
   return;
  }

  // --- TAB: ARCHIVE (public-domain audiobooks from Internet Archive / LibriVox) ---
  if(tab==='archive'){
   const query=h('input',{type:'search','aria-label':'Search the Internet Archive',placeholder:'Search free audiobooks, e.g. Sherlock Holmes',value:archiveQuery}) as HTMLInputElement;
   query.addEventListener('keydown',event=>{if(event.key==='Enter')void run(searchArchive);});
   async function searchArchive(){
    const text=query.value.trim();
    archiveQuery=text;
    if(!text){report('Type a title or author to search the Internet Archive.');return;}
    if(!onlineLookupsEnabled()){report('Turn on Online lookups to search archive.org.');return;}
    archiveBusy=true;render();
    try{
     const found=await searchMultiSource(text,{service:'audiobook',limit:24});
     archiveResults=found.filter(item=>item.source==='audiobook');
     report(archiveResults.length?'Found '+archiveResults.length+' free audiobooks on the Internet Archive.':'No free audiobooks found for that search.');
    }catch(error){
     archiveResults=[];
     report('Archive search failed: '+describeStreamError(error));
    }finally{
     archiveBusy=false;render();
    }
   }
   async function playArchive(item:StreamTrackMetadata){
    if(!onlineLookupsEnabled()){report('Turn on Online lookups to stream from archive.org.');return;}
    try{
     const resolved=await streamService.resolveStream(item);
     if(!resolved?.streamUrl)throw Error('That audiobook has no playable MP3.');
     const parts=resolved.parts?.length?resolved.parts:[{title:item.title,streamUrl:resolved.streamUrl}];
     const art=safeHttpsUrl(item.coverUrl)||safeHttpsUrl(item.artworkUrl);
     const list:AudioTrack[]=parts.map((part,index)=>({
      id:'stream:'+item.id+(index?':'+index:''),
      title:parts.length>1?item.title+' · Part '+(index+1):item.title,
      artist:item.artist||'LibriVox',
      name:part.title,
      album:'Audiobook',
      kind:'audiobook',
      blob:new Blob(),
      streamUrl:safeHttpsUrl(part.streamUrl)||undefined,
      coverUrl:art,
      format:'audio/mpeg',
      created:Date.now(),
      duration:index===0?item.duration:undefined
     }));
     playTrack(list[0],list);
     report('Streaming '+list[0].title+' from the Internet Archive.');
    }catch(error){
     report('Could not play that audiobook: '+describeStreamError(error));
    }
   }
   const rows=archiveResults.map(item=>{
    const play=h('button',{type:'button','aria-label':'Play '+item.title,text:'Play',class:'music-archive-play',onclick:()=>void run(()=>playArchive(item))});
    return h('article',{class:'music-archive-row'},
     h('div',{class:'music-archive-copy'},h('strong',{text:item.title}),h('span',{class:'music-archive-meta',text:[item.artist,item.year].filter(Boolean).join(' · ')||'Internet Archive'})),
     play);
   });
   content.replaceChildren(
    h('section',{class:'music-archive'},
     h('h3',{text:'Internet Archive · free audiobooks'}),
     h('p',{class:'hint',text:'Public-domain recordings from LibriVox and the Internet Archive. They stream directly from archive.org and are not added to your library.'}),
     h('div',{class:'row'},query,button('Search archive',searchArchive)),
     archiveBusy?h('p',{class:'hint',text:'Searching archive.org…'}):null,
     ...(rows.length?rows:[h('p',{class:'music-empty',text:archiveQuery?'No results yet. Try another title or author.':'Search for a title or author to find a free audiobook.'})])
    )
   );
   return;
  }

  // --- TAB: HISTORY (Listening history) ---
  if(tab==='history'){
   const recentTracks=prefs.recent.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t);
   const grid=h('div',{class:'music-grid'});
   for(const t of recentTracks){
    grid.append(card(t,recentTracks));
   }
   const minSec=h('input',{type:'number',min:0,max:3600,value:String(prefs.historyMinSeconds),'aria-label':'History minimum seconds'}) as HTMLInputElement;
   const minPct=h('input',{type:'number',min:0,max:100,value:String(prefs.historyMinPercent),'aria-label':'History minimum percent'}) as HTMLInputElement;
   const fromDate=h('input',{type:'date','aria-label':'Most played from date',value:historyFrom}) as HTMLInputElement;
   const toDate=h('input',{type:'date','aria-label':'Most played to date',value:historyTo}) as HTMLInputElement;
   const fromMs=historyFrom?new Date(historyFrom+'T00:00:00').getTime():0;
   const toMs=historyTo?new Date(historyTo+'T00:00:00').getTime()+86400000:Date.now()+86400000;
   const top=mostPlayed(prefs.historyEvents,fromMs,toMs,10)
    .map(row=>({row,track:tracks.find(t=>t.id===row.trackId)}))
    .filter((x):x is {row:typeof x.row;track:AudioTrack}=>!!x.track);
   content.replaceChildren(
    h('div',{class:'music-section-header'},
     h('h3',{text:'Listening History ('+recentTracks.length+')'}),
     recentTracks.length||prefs.historyEvents.length?button('Clear history',()=>{
      prefs.recent=[];prefs.historyEvents=[];
      save();
      render();
      report('Listening history cleared.');
     }):null
    ),
    h('p',{class:'hint',text:'A play counts as a listen after '+prefs.historyMinSeconds+' seconds or '+prefs.historyMinPercent+'% of the track — short skips never count. Smart search examples: genre:jazz mood:focus rating>=4 year:1990-1999 with:Title (liked tracks count as rating 5).'}),
    h('div',{class:'row'},
     h('label',{},'Count after seconds ',minSec),
     h('label',{},'or percent ',minPct),
     button('Save listen threshold',()=>{
      const t=sanitizeThreshold({minSeconds:Number(minSec.value),minPercent:Number(minPct.value)});
      prefs.historyMinSeconds=t.minSeconds;prefs.historyMinPercent=t.minPercent;save();render();
      report('Listen threshold saved: '+t.minSeconds+' seconds or '+t.minPercent+'%.');
     })),
    h('h4',{text:'Most played'}),
    h('div',{class:'row'},
     h('label',{},'From ',fromDate),
     h('label',{},'To ',toDate),
     button('Show most played',()=>{historyFrom=fromDate.value;historyTo=toDate.value;render();}),
     button('All time',()=>{historyFrom='';historyTo='';render();})),
    ...(top.length?top.map(({row,track})=>h('p',{text:track.title+' — '+row.plays+' play'+(row.plays===1?'':'s')+' · '+durationText(row.seconds)+' heard'}))
      :[h('p',{class:'music-empty',text:'No counted listens in this range yet. Plays count after the threshold above.'})]),
    recentTracks.length?grid:h('p',{class:'music-empty',text:'No listening history yet. Start playing tracks to see them here.'})
   );
   return;
  }

  // --- TAB: STREAMING (Multi-service Spicetify streaming platform) ---
  if(tab==='streaming'){
   const switcher=h('div',{class:'music-stream-tabs',role:'tablist','aria-label':'Streaming services'});
   const serviceDefs:{id:'all'|'audius'|'archive'|'youtube'|'spotify'|'audiobook'|'subsonic'|'cached';label:string}[]=[
    {id:'all',label:'All Services'},
    {id:'audius',label:'Audius'},
    {id:'archive',label:'Internet Archive'},
    {id:'youtube',label:'YouTube'},
    {id:'spotify',label:'Spotify / Spotube'},
    {id:'subsonic',label:'Subsonic'},
    {id:'audiobook',label:'Audiobooks'},
    {id:'cached',label:'Cached Offline'}
   ];
   for(const s of serviceDefs){
    const pill=h('button',{
     type:'button',
     class:'music-pill'+(streamingServiceTab===s.id?' active':''),
     role:'tab',
     'aria-selected':String(streamingServiceTab===s.id),
     text:s.label,
     onclick:()=>void run(async()=>{
      streamingServiceTab=s.id;
      if(streamingServiceTab!=='cached'&&streamingQuery.trim()){
       streamingBusy=true;
       render();
       try{
        streamingResults=await searchMultiSource(streamingQuery.trim(),{service:streamingServiceTab,limit:30});
       }finally{
        streamingBusy=false;
        render();
       }
      }else{
       render();
      }
     })
    });
    switcher.append(pill);
   }

   const isLink=(val:string)=>/^(https?:\/\/|www\.|youtu\.be|youtube\.com)/i.test(val.trim());

   const urlActionBar=h('div',{
    class:'music-url-action-bar',
    style:isLink(streamingQuery||directUrlInput)?'display:flex':'display:none'
   },
    h('span',{class:'music-url-hint',text:'Stream link detected:'}),
    button('▶ Play Link',()=>void run(playDirect)),
    button('+ Add to Queue',()=>void run(queueAllDirect)),
    button('⬇ Save Offline',()=>void run(downloadAllDirect))
   );

   async function resolveDirectUrlWithFallback(rawInput:string){
    try{return await resolveDirectUrl(rawInput);}
    catch(err:any){
     const vId=parseYouTubeVideoId(rawInput);
     if(vId&&onlineLookupsEnabled()){
      try{
       // Never hangs: the title lookup gives up after 5 s and the link plays with a plain title.
       const oe=await fetchYouTubeTitle(vId);
       {
        const title=oe?.title||'YouTube Audio';
        const artist=oe?.artist||'YouTube';
        const streamUrl=youTubeEmbedUrl(vId);
        const track:StreamTrackMetadata={id:`yt:${vId}`,title,artist,album:'YouTube Audio',artworkUrl:`https://i.ytimg.com/vi/${vId}/hqdefault.jpg`,coverUrl:`https://i.ytimg.com/vi/${vId}/hqdefault.jpg`,streamUrl,source:'youtube'};
        const stream:ResolvedAudioStream={streamUrl,mimeType:'youtube-embed',cached:false};
        return {track,stream};
       }
      }catch{}
     }
     throw err;
    }
   }

   const playDirect=async()=>{
    const raw=directUrlInput.trim();
    if(!raw){report('Please paste a stream URL first.');return;}
    const ytDirect=parseYouTubeLaneId(raw), ytList=parseYouTubePlaylistId(raw);
    if(ytDirect||ytList){
     if(isAndroidHub()){report(ANDROID_VIDEO_UNAVAILABLE);return;}
     if(!onlineLookupsEnabled()){report(ONLINE_LOOKUPS_OFF);return;}
     let title='YouTube',artist='YouTube';
     if(ytDirect){const oe=await fetchYouTubeTitle(ytDirect);if(oe){title=oe.title;artist=oe.artist;}}
     const track:AudioTrack={id:ytDirect?'stream:yt:'+ytDirect:'stream:ytlist:'+ytList,title,artist,name:title,album:'YouTube',kind:'music',blob:new Blob(),streamUrl:ytDirect?youTubeEmbedUrl(ytDirect):youTubePlaylistEmbedUrl(ytList!),coverUrl:ytDirect?`https://i.ytimg.com/vi/${ytDirect}/hqdefault.jpg`:undefined,format:'youtube-embed',created:Date.now()};
     if(!tracks.some(x=>x.id===track.id))tracks.push(track);
     // Remember the pasted link so it is still in the queue after a reload: refresh() rehydrates it from this cache.
     streamService.registerMetadata(youTubeTrackMetadata(track));
     if(ytDirect&&!queue.includes(track.id))queue.push(track.id);
     await select(track,true); report('Playing in AnF: '+title); return;
    }
    report('Resolving stream link...');
    try{
     const batch=await resolveBatchUrl(raw);
     if(batch&&batch.tracks.length>0){
      const audioTracks:AudioTrack[]=batch.tracks.map(t=>({
       id:'stream:'+t.id,
       title:t.title,
       artist:t.artist,
       name:t.title,
       album:t.album||batch.title,
       kind:t.source==='audiobook'?'audiobook':'music',
       blob:new Blob([],{type:'audio/mp4'}),
       streamUrl:t.streamUrl,
       coverUrl:t.coverUrl||t.artworkUrl||batch.artworkUrl,
       duration:t.duration,
       format:'audio/mp4',
       created:Date.now()
      }));
      for(const at of audioTracks){
       if(!tracks.some(x=>x.id===at.id))tracks.push(at);
       if(!queue.includes(at.id))queue.push(at.id);
      }
      if(isClipOnlyTrack(audioTracks[0])){report('"'+audioTracks[0].title+'" only has a 30-second preview clip, so it was not played.');return;}
      if(await select(audioTracks[0],true)===false)return;
      report(`Playing ${batch.title} (${batch.tracks.length} tracks queued)`);
      return;
     }

     const res=await resolveDirectUrlWithFallback(raw);
     if(!res)throw Error('Could not resolve stream URL.');
     if(res.track.source==='custom')await verifyAudioUrl(res.stream.streamUrl);
     const track:AudioTrack={
      id:'stream:'+res.track.id,
      title:res.track.title,
      artist:res.track.artist,
      name:res.track.title,
      album:res.track.album||'Direct Stream',
      kind:res.track.source==='audiobook'?'audiobook':'music',
      blob:new Blob([],{type:res.stream.mimeType||'audio/mp4'}),
      streamUrl:res.stream.streamUrl,
      coverUrl:res.track.coverUrl||res.track.artworkUrl,
      duration:res.track.duration,
      format:res.stream.mimeType||'audio/mp4',
      created:Date.now()
     };
     if(isClipOnlyTrack(track)){report('"'+track.title+'" only has a 30-second preview clip, so it was not played.');return;}
     if(await select(track,true)===false)return;
     report('Playing: '+res.track.title);
    }catch(err){
     report(describeStreamError(err));
    }
   };

   const queueAllDirect=async()=>{
    const raw=directUrlInput.trim();
    if(parseYouTubeLaneId(raw)||parseYouTubePlaylistId(raw)){await playDirect();return;}
    if(!raw){report('Please paste a playlist or stream link first.');return;}
    report('Resolving tracks for queue...');
    try{
     const batch=await resolveBatchUrl(raw);
     if(batch&&batch.tracks.length>0){
      const audioTracks:AudioTrack[]=batch.tracks.map(t=>({
       id:'stream:'+t.id,
       title:t.title,
       artist:t.artist,
       name:t.title,
       album:t.album||batch.title,
       kind:t.source==='audiobook'?'audiobook':'music',
       blob:new Blob([],{type:'audio/mp4'}),
       streamUrl:t.streamUrl,
       coverUrl:t.coverUrl||t.artworkUrl||batch.artworkUrl,
       duration:t.duration,
       format:'audio/mp4',
       created:Date.now()
      }));
      for(const at of audioTracks){
       if(!tracks.some(x=>x.id===at.id))tracks.push(at);
       if(!queue.includes(at.id))queue.push(at.id);
      }
      save();
      renderQueue();
      paint();
      if(!current&&audioTracks.length>0){
       await select(audioTracks[0],true);
      }
      report(`Queued ${batch.tracks.length} tracks from ${batch.title}`);
      return;
     }

     const res=await resolveDirectUrlWithFallback(raw);
     if(!res)throw Error('Could not resolve stream URL.');
     if(res.track.source==='custom')await verifyAudioUrl(res.stream.streamUrl);
     const track:AudioTrack={
      id:'stream:'+res.track.id,
      title:res.track.title,
      artist:res.track.artist,
      name:res.track.title,
      album:res.track.album||'Direct Stream',
      kind:res.track.source==='audiobook'?'audiobook':'music',
      blob:new Blob([],{type:res.stream.mimeType||'audio/mp4'}),
      streamUrl:res.stream.streamUrl,
      coverUrl:res.track.coverUrl||res.track.artworkUrl,
      duration:res.track.duration,
      format:res.stream.mimeType||'audio/mp4',
      created:Date.now()
     };
     registerResolvedStream(res.track,res.stream);
     if(!tracks.some(x=>x.id===track.id))tracks.push(track);
     if(!queue.includes(track.id))queue.push(track.id);
     save();
     renderQueue();
     paint();
     if(!current)await select(track,true);
     report('Queued: '+res.track.title);
    }catch(err){
     report(describeStreamError(err));
    }
   };

   const downloadAllDirect=async()=>{
    const raw=directUrlInput.trim();
    if(parseYouTubeLaneId(raw)||parseYouTubePlaylistId(raw)){report('YouTube plays in AnF only — no downloading. Use Play Link.');return;}
    if(!raw){report('Please paste a playlist or stream link first.');return;}
    report('Resolving batch collection for offline download...');
    try{
     const batch=await resolveBatchUrl(raw);
     if(batch&&batch.tracks.length>0){
      report(`Found ${batch.tracks.length} tracks in ${batch.title}. Caching offline...`);
      let successCount=0;
      for(let i=0;i<batch.tracks.length;i++){
       const trk=batch.tracks[i];
       report(`Caching [${i+1}/${batch.tracks.length}]: ${trk.title}...`);
       try{
        const stream=await streamService.resolveStream(trk);
        if(stream?.streamUrl){
         await cacheStreamTrack(library,trk,stream.streamUrl);
         successCount++;
        }
       }catch{}
      }
      await refresh();
      report(`Downloaded ${successCount}/${batch.tracks.length} tracks from ${batch.title} offline.`);
      return;
     }

     const res=await resolveDirectUrlWithFallback(raw);
     if(!res)throw Error('Could not resolve stream URL.');
     if(res.track.source==='custom')await verifyAudioUrl(res.stream.streamUrl);
     report('Caching stream offline: '+res.track.title);
     await cacheStreamTrack(library,res.track,res.stream.streamUrl);
     await refresh();
     report('Saved to library: '+res.track.title);
    }catch(err){
     report(describeStreamError(err));
    }
   };

   // Direct URL actions are handled inside smartSearchBox and urlActionBar

   const doSearch=async()=>{
    if(!streamingQuery.trim())return;
    if(streamingServiceTab==='cached'){render();return;}
    streamingBusy=true;
    report(`Searching ${streamingServiceTab==='all'?'all providers':streamingServiceTab}...`);
    render();
    try{
     streamingResults=await searchMultiSource(streamingQuery.trim(),{service:streamingServiceTab,limit:30});
     render();
     report(streamingResults.length?`Found ${streamingResults.length} tracks.`:onlineLookupsEnabled()?`No streaming tracks found for "${streamingQuery.trim()}". There is no streaming catalog in this build — add local tracks, connect Spotube, or try the Audius and YouTube tabs.`:ONLINE_LOOKUPS_OFF);
    }catch(err){
     const vId=parseYouTubeVideoId(streamingQuery.trim());
     if(vId&&onlineLookupsEnabled()){
      try{
       const fb=await resolveDirectUrlWithFallback(streamingQuery.trim());
       if(fb){
        streamingResults=[fb.track];
        render();
        report(`Resolved YouTube stream: ${fb.track.title}`);
        return;
       }
      }catch{}
     }
     streamingResults=[];
     report(describeStreamError(err));
    }finally{
     streamingBusy=false;
     render();
    }
   };

   const smartSearchBox=h('div',{class:'music-smart-search-container'},
    h('div',{class:'music-stream-controls-row'},
     switcher,
     button('Search',()=>void run(isLink(streamingQuery)?playDirect:doSearch))
    ),
    urlActionBar
   );

   const hiddenCached=loadHiddenSongs(localStorage);const cachedStreamTracks=tracks.filter(t=>t.id.startsWith('stream:')&&!isHidden(hiddenCached,t.id,Date.now()));
   const resultsGrid=h('div',{class:'music-grid'});

   if(streamingServiceTab==='cached'){
    const term=streamingQuery.trim().toLowerCase();
    const visibleCached=cachedStreamTracks.filter(t=>!term||[t.title,t.artist,t.album].some(s=>s?.toLowerCase().includes(term)));
    for(const t of visibleCached){
     resultsGrid.append(card(t,visibleCached));
    }
   }else{
    const itemsToDisplay=streamingResults;
    for(const item of itemsToDisplay){
     const playBtn=button('Stream '+item.title,async()=>{
      if(androidVideoUnavailable(item)){report(ANDROID_VIDEO_UNAVAILABLE);return;}
      if(youTubeVideoIdOf(item)){const t=await resolveStreamingTrack(item);if(!queue.includes(t.id))queue.push(t.id);await select(t,true);report('Playing in AnF: '+t.title);return;}
      report('Resolving stream for '+item.title+'...');
      const resolved=await streamService.resolveStream(item);
      if(!resolved?.streamUrl)throw unresolvedStreamError(item);
      const track:AudioTrack={
       id:'stream:'+item.id,
       title:item.title,
       artist:item.artist,
       name:item.title,
       album:item.album||(item.source==='audiobook'?'Audiobook':'Streaming'),
       kind:item.source==='audiobook'?'audiobook':'music',
       blob:new Blob([],{type:resolved.mimeType||'audio/mp4'}),
       streamUrl:resolved.streamUrl,
       coverUrl:item.coverUrl||item.artworkUrl,
       duration:resolved.duration??item.duration,
       format:resolved.mimeType||'audio/mp4',
       created:Date.now(),
       chapters:item.chapters?.map(c=>({title:c.title,start:c.start}))
      };
      const follow=(resolved.parts??[]).slice(1).map((part,index):AudioTrack=>({
       id:track.id+':'+(index+2),
       title:part.title,
       artist:item.artist,
       name:part.title,
       album:item.title,
       kind:'audiobook',
       blob:new Blob([],{type:'audio/mpeg'}),
       streamUrl:part.streamUrl,
       coverUrl:item.coverUrl||item.artworkUrl,
       format:'audio/mpeg',
       created:Date.now()
      }));
      for(const part of [track,...follow]){
       const at=tracks.findIndex(t=>t.id===part.id);
       if(at>=0)tracks[at]=part;else tracks.push(part);
      }
      // Remember the resolved stream and its later parts so the queue and saved playlists of them survive a reload.
      registerResolvedStream(item,resolved);
      for(const part of follow){
       streamService.registerMetadata({id:part.id.replace(/^stream:/,''),title:part.title,artist:part.artist,album:part.album,coverUrl:part.coverUrl,streamUrl:part.streamUrl,source:'audiobook'});
      }
      queue=queueWithArchiveParts(queue,track.id,follow.map(part=>part.id));
      save();
      await select(track,true);
     });
     playBtn.className='music-card-play';
     const coverWrap=h('div',{class:'music-cover'});
     coverWrap.append(coverImg(safeHttpsUrl(item.coverUrl)||safeHttpsUrl(item.artworkUrl)));
     const badge=trackBadge(item);
     coverWrap.append(h('span',{class:`music-card-badge music-badge-${badge.kind}`,text:badge.label}));

     playBtn.replaceChildren(
      coverWrap,
      h('strong',{text:item.title}),
      h('span',{text:item.artist+(item.album?' · '+item.album:'')+(item.duration?' · '+durationText(item.duration):'')})
     );

     const ytCardId=youTubeVideoIdOf(item);
     const actionsEl=h('div',{class:'music-card-actions'},
      ...(ytCardId?[button('Add to picks',()=>{const cur=parsePicks(localStorage.getItem(PICKS_KEY));localStorage.setItem(PICKS_KEY,JSON.stringify(addPick(cur,{videoId:ytCardId,title:item.title,artist:item.artist,addedAt:Date.now()})));report('Added to picks: '+item.title);render();},'heart')]:[]),
      button('Play next',()=>void run(async()=>{
       report('Resolving stream for '+item.title+'...');
       const track=await resolveStreamingTrack(item);
       playNext(track);
      }),'next'),
      button('Add to queue',()=>void run(async()=>{
       report('Resolving stream for '+item.title+'...');
       const track=await resolveStreamingTrack(item);
       enqueue(track);
      }),'queue'),
      button('Start radio',()=>void run(async()=>{
       report('Starting Radio for '+item.title+'...');
       const track=await resolveStreamingTrack(item);
       await startRadio(track);
      }),'radio'),
      button('Save offline',()=>void run(async()=>{
       if(youTubeVideoIdOf(item)){report('YouTube plays in AnF only — no downloading.');return;}
       report('Resolving stream for offline caching...');
       const resolved=item.streamUrl?{streamUrl:item.streamUrl}:await streamService.resolveStream(item);
       if(!resolved?.streamUrl){report('No stream URL available to download.');return;}
       report('Saving streaming track offline...');
       await cacheStreamTrack(library,item,resolved.streamUrl);
       await refresh();
       report('Track saved to local library.');
      }),'download')
     );
     const cardEl=h('article',{class:'music-card'},playBtn,actionsEl);
     resultsGrid.append(cardEl);
    }
   }

   const ytPicks:YouTubePick[]=parsePicks(localStorage.getItem(PICKS_KEY));
   const savePicks=(next:YouTubePick[])=>{localStorage.setItem(PICKS_KEY,JSON.stringify(next));render();};
   const playPick=async(pick:YouTubePick)=>{
    if(isAndroidHub()){report(ANDROID_VIDEO_UNAVAILABLE);return;}
    const list=ytPicks.map(p=>({id:'stream:yt:'+p.videoId,title:p.title,artist:p.artist,name:p.title,album:'YouTube picks',kind:'music' as const,blob:new Blob(),streamUrl:youTubeEmbedUrl(p.videoId),coverUrl:`https://i.ytimg.com/vi/${p.videoId}/hqdefault.jpg`,format:'youtube-embed',created:p.addedAt}));
    for(const t of list){const at=tracks.findIndex(x=>x.id===t.id);if(at>=0)tracks[at]=t;else tracks.push(t);streamService.registerMetadata(youTubeTrackMetadata(t));}
    queue=list.map(t=>t.id); prefs.originalQueue=[...queue];
    await select(list.find(t=>t.id==='stream:yt:'+pick.videoId)!,true);
   };
   const invidiousDialog=()=>{
    const current=userInvidiousInstance();
    const dialog=h('dialog',{class:'music-dialog','aria-label':'Your Invidious instance'});
    const input=h('input',{type:'url',placeholder:'https://invidious.example.org','aria-label':'Your Invidious instance address',value:current?.url||''}) as HTMLInputElement;
    const ack=h('input',{type:'checkbox','aria-label':'I acknowledge the Invidious notice'}) as HTMLInputElement;
    dialog.append(
     h('h3',{text:'Your Invidious instance'}),
     h('p',{text:'AnF provides no instance. Paste your own https instance for search and metadata only; playback stays in the official YouTube player, ads intact.'}),
     input,
     h('label',{class:'music-label'},ack,' '+INVIDIOUS_CONSENT_TEXT),
     h('div',{class:'row',style:'gap:8px;margin-top:12px'},
      button('Save my instance',()=>{try{setUserInvidiousInstance(input.value,ack.checked);dialog.close();report('Your Invidious instance is saved. Search and metadata will use it; playback stays official.');render();}catch(err){report(err instanceof Error?err.message:String(err));}}),
      ...(current?[button('Remove my instance',()=>{clearUserInvidiousInstance();dialog.close();report('Your Invidious instance was removed.');render();})]:[]),
      button('Cancel',()=>dialog.close())
     )
    );
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();input.focus();
   };
   const ytLane=h('section',{class:'music-yt-lane'},
    h('h3',{text:'YouTube in AnF'}),
    h('p',{class:'hint',text:'Plays here, visible player, ads intact. Paste a YouTube link above, search, or pick a shelf. No downloading, no background play.'}),
    h('p',{class:'hint',text:userInvidiousInstance()?'Search metadata: your instance '+userInvidiousInstance()!.url:'Search metadata: no instance set. Add your own for YouTube search; pasted links still play officially.'}),
    button(userInvidiousInstance()?'Change my Invidious instance':'Add my Invidious instance',invidiousDialog),
    h('div',{class:'music-yt-shelves'},...KENYAN_SHELVES.map(shelf=>button(shelf.label,()=>void run(async()=>{
      if(!onlineLookupsEnabled()){report(ONLINE_LOOKUPS_OFF);return;} streamingServiceTab='youtube'; streamingQuery=shelf.query; streamingBusy=true; render();
      try{streamingResults=await searchMultiSource(shelf.query,{service:'youtube',limit:30});}finally{streamingBusy=false;render();}
    })))),
    ytPicks.length?h('div',{class:'music-yt-picks'},
      h('h4',{text:'My picks ('+ytPicks.length+')'}),
      ...ytPicks.map(pick=>h('div',{class:'music-yt-pick'},
        button('▶ '+pick.title,()=>void run(()=>playPick(pick))),
        h('span',{class:'music-muted',text:pick.artist}),
        button('Remove',()=>savePicks(removePick(ytPicks,pick.videoId)))
      ))
    ):h('p',{class:'music-empty',text:'No picks yet. Search YouTube, then Add to picks on a result.'})
   );
   const streamPanel=h('div',{class:'music-stream-panel'});
   streamPanel.append(
    smartSearchBox,
    ytLane,
    ...(streamingBusy?[h('p',{class:'music-notice',text:'Searching streaming providers...'})]:[]),
    ...(streamingServiceTab==='cached'
     ?[h('div',{},
       h('h3',{text:'Offline cached streams ('+cachedStreamTracks.length+')'}),
       cachedStreamTracks.length?resultsGrid:h('p',{class:'music-empty',text:'No cached offline streams yet. Click "Save offline" on any track.'})
      )]
     :(streamingResults.length?[h('div',{},h('h3',{text:'Search results ('+streamingResults.length+')'}),resultsGrid)]:[])),
    ...(!streamingResults.length&&streamingServiceTab!=='cached'&&!streamingBusy
     ?[h('p',{class:'music-empty',text:streamingQuery.trim()?`No results for "${streamingQuery.trim()}". There is no streaming catalog in this build — add local tracks, connect Spotube, or search Audius, YouTube and Audiobooks.`:'Search across Audius, YouTube, and Audiobooks, or paste any direct media link above. Local library search is on the Music tab.'})]
     :[])
   );

   content.replaceChildren(streamPanel);
   return;
  }

  // --- TAB: PLAYLISTS ---
  if(tab==='playlists'){
   if(!m3uSource&&!m3uRestoreTried&&onlineLookupsEnabled()){m3uRestoreTried=true;let saved='';try{saved=localStorage.getItem('anf-m3u-source')||'';}catch{}if(saved)void fetchM3uSource(saved).then(source=>{m3uSource=source;if(tab==='playlists')render();}).catch(()=>report('Saved M3U source could not be loaded. Verify it again.'));}
   const m3uInput=h('input',{type:'url',placeholder:'https://iptv-org.github.io/iptv/index.m3u','aria-label':'M3U playlist link',value:m3uSource?.url||''});
   const m3uSearch=h('input',{type:'search',placeholder:'Search channels','aria-label':'Search channels',value:m3uQuery});
   m3uSearch.addEventListener('input',debounce(()=>{m3uQuery=m3uSearch.value;render();const el=content.querySelector<HTMLInputElement>('[aria-label="Search channels"]');el?.focus();el?.setSelectionRange(el.value.length,el.value.length);},150));
   const nativeHls=!!document.createElement('audio').canPlayType('application/vnd.apple.mpegurl');
   const hlsPlayable=(url:string)=>nativeHls&&!needsRustFetch(url);
   const playChannel=(channel:{name:string;group?:string;logoUrl?:string;streamUrl:string})=>{
    if(!onlineLookupsEnabled()){report(ONLINE_LOOKUPS_OFF);return;}
    const hls=isHlsStream(channel.streamUrl);
    if(hls&&!hlsPlayable(channel.streamUrl)){report(channel.name+' is an HLS (.m3u8) channel, which this device cannot play yet. Direct audio channels play normally.');return;}
    const track:AudioTrack={id:'m3u:'+channel.streamUrl,title:channel.name,artist:channel.group||'Live stream',name:channel.name,album:m3uSource?.name||'M3U source',kind:'music',blob:new Blob([],{type:'audio/mpeg'}),streamUrl:channel.streamUrl,coverUrl:channel.logoUrl,format:hls?'hls':'radio',created:Date.now()};
    playTrack(track,[track]);
   };
   const m3uCounts=m3uSource?presetCounts(m3uSource.channels):null;
   const m3uHits=m3uSource?searchChannels(m3uSource.channels,m3uQuery,100,m3uPreset):[];
   const m3uPanel=h('section',{class:'music-m3u-source'},
    h('h3',{text:'Add M3U source'}),
    h('p',{class:'music-muted',text:'Paste a playlist link ending in .m3u or .m3u8. Publicly available streams only; nothing is downloaded.'}),
    m3uInput,
    button('Verify & add source',()=>void run(async()=>{
     if(!onlineLookupsEnabled())throw Error(ONLINE_LOOKUPS_OFF);
     m3uSource=await fetchM3uSource(m3uInput.value);
     m3uQuery='';m3uPreset='mine';
     try{localStorage.setItem('anf-m3u-source',m3uSource.url);}catch{}
     render();
     report('Added '+m3uSource.channels.length.toLocaleString()+' channels from '+m3uSource.name+'.');
    })),
    ...(m3uSource?[
     h('p',{class:'music-muted',text:m3uSource.channels.length.toLocaleString()+' channels · '+m3uSource.name}),
     button('Remove source',()=>{m3uSource=null;m3uQuery='';m3uPreset='mine';m3uRestoreTried=true;try{localStorage.removeItem('anf-m3u-source');}catch{}render();report('M3U source removed.');}),
     h('div',{class:'music-m3u-presets',role:'group','aria-label':'Channel filters'},...M3U_PRESETS.map(preset=>{const chip=button(preset.label+' ('+(m3uCounts?.[preset.id]||0).toLocaleString()+')',()=>{m3uPreset=preset.id;render();});chip.className='music-chip'+(m3uPreset===preset.id?' active':'');chip.setAttribute('aria-pressed',String(m3uPreset===preset.id));chip.title=preset.basis;return chip;})),
     h('p',{class:'music-muted',text:(M3U_PRESETS.find(preset=>preset.id===m3uPreset)?.basis||'')+' Showing '+m3uHits.length.toLocaleString()+(m3uQuery.trim()?' matching search':'')+' — search narrows within this filter.'}),
     m3uSearch,
     h('div',{class:'music-playlists'},...(m3uHits.length?m3uHits.map(channel=>h('article',{class:'music-card'},
      h('strong',{text:channel.name}),
      h('span',{text:(channel.group||'Live stream')+(isHlsStream(channel.streamUrl)?(hlsPlayable(channel.streamUrl)?' · HLS':' · HLS — not playable on this device yet'):'')}),
      button('Play',()=>playChannel(channel))
     )):[h('p',{class:'music-muted',text:'No channels match this filter and search.'})]))
    ]:[])
   );
   content.replaceChildren(
    m3uPanel,
    button('Import playlist file',()=>playlistFile.click()),
    h('p',{class:'music-muted',text:'Playlist files contain track names, not audio. Each device needs its own files.'}),
    h('div',{class:'music-playlists'},
     button('New playlist',()=>void run(async()=>{const name=await askText('Playlist name');if(!name?.trim())return;await library.savePlaylist({id:crypto.randomUUID(),name:name.trim(),order:[]});await refresh();})),button('Import Playlist (.m3u, .json)',()=>playlistFile.click()),
     ...playlists.map(p=>h('article',{class:'music-card'},h('strong',{text:p.name}),h('span',{text:p.order.length+' tracks'}),button('Play playlist',()=>{const list=p.order.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t);if(!list.length){report('Empty playlist.');return;}prefs.originalQueue=list.map((item:AudioTrack)=>item.id);queue=[...prefs.originalQueue];void select(list[0]);}),button('View playlist',()=>showPlaylist(p)),button('Export M3U',()=>exportM3u(p)),button('Export JSON',()=>exportPlaylist(p)),button('Delete playlist',()=>void run(async()=>{if(!await askConfirm('Delete '+p.name+'?'))return;await library.removePlaylist(p.id);await refresh();}))))
    )
   );
   return;
  }

  // --- TABS: MUSIC, AUDIOBOOKS, FAVORITES ---
  const list=sorted(visible()).slice(0,libraryLimit);
  const more=visible().length>libraryLimit;
  const albums=new Map<string,AudioTrack[]>();
  const artists=new Map<string,AudioTrack[]>();
  for(const t of tracks){
   if(t.album)albums.set(t.album,(albums.get(t.album)||[]).concat(t));
   if(t.artist)artists.set(t.artist,(artists.get(t.artist)||[]).concat(t));
  }

  content.replaceChildren(
   ...(tab==='audiobooks'?[
    h('div',{class:'music-audiobook-toolbar'},
     button('Rewind 15s',()=>{audio.currentTime=Math.max(0,audio.currentTime-15);save();paint();}),
     button('Forward 30s',()=>{audio.currentTime=Math.min(duration(),audio.currentTime+30);save();paint();}),
     h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Speed'}),speedChips),
     h('div',{class:'music-toolbar-group'},h('span',{class:'music-label',text:'Sleep'}),sleepChips)
    )
   ]:[]),
   h('div',{class:'music-toolbar'},
    button('Import files',()=>files.click()),
    button('Import folder',()=>folder.click()),
    h('details',{class:'music-listening-options',open:optionsOpen},
     h('summary',{text:'Listening options'}),
     h('label',{},'New files',importKind),
     h('label',{},'Mix',mixes),
     h('label',{},'Fade between tracks',
      h('select',{'aria-label':'Fade between tracks',onchange:(e)=>{prefs.fade=Number((e.target as HTMLSelectElement).value)||0;save();}},
       ...[0,2,4,6,8,12].map(seconds=>h('option',{value:String(seconds),text:seconds?seconds+' s':'Off',selected:prefs.fade===seconds}))
      )
     ),
     h('label',{},h('input',{type:'checkbox',checked:prefs.autoplay!==false,onchange:(e)=>{prefs.autoplay=(e.target as HTMLInputElement).checked;save();report(prefs.autoplay?'Auto-play on: similar tracks continue playing when queue ends.':'Auto-play off.');}}),' Auto-play similar music'),
     h('label',{},h('input',{type:'checkbox',checked:audioDsp.isVolumeNormalizationEnabled(),onchange:(e)=>{audioDsp.setVolumeNormalization((e.target as HTMLInputElement).checked);report(audioDsp.isVolumeNormalizationEnabled()?'Volume normalization on (Spotify-style loudness leveling).':'Volume normalization off.');}}),' Normalize volume'),
     button('Listening recap',showRecap),button('Listening Place',showListeningPlace),button('Selfie Sing',()=>openSelfieSing(current?.title||'',report))
    ),
    h('label',{class:'music-sort'},'Sort',
     h('select',{'aria-label':'Sort library',onchange:(e)=>{prefs.sort=(e.target as HTMLSelectElement).value as Preferences['sort'];save();render();}},
      ...[['newest','Newest'],['oldest','Oldest'],['title','A–Z'],['title-desc','Z–A'],['artist','Artist'],['artist-desc','Artist Z–A'],['longest','Longest'],['shortest','Shortest'],['year','Year'],['year-desc','Year Z–A'],['random','Random'],['mostplayed','Most played'],['leastplayed','Least played'],['album','Album'],['album-desc','Album Z–A'],['genre','Genre'],['genre-desc','Genre Z–A'],['recent','Recently played'],['trackno','Track #'],['composer','Composer'],['composer-desc','Composer Z–A'],['discno','Disc #'],['albumartist','Album Artist'],['albumartist-desc','Album Artist Z–A'],['bitrate','Bitrate'],['bitrate-desc','Bitrate (low)'],['size','File size'],['size-desc','File size (small)'],['samplerate','Sample rate'],['samplerate-desc','Sample rate (low)'],['channels','Channels'],['channels-desc','Channels (mono)'],['bpm','BPM'],['bpm-desc','BPM (low)'],['bitdepth','Bit depth'],['bitdepth-desc','Bit depth (low)'],['format','Format'],['format-desc','Format Z–A'],['chapters','Chapters'],['chapters-desc','Chapters (few)'],['lyrics','Has lyrics'],['lyrics-desc','No lyrics'],['cover','Has cover'],['cover-desc','No cover'],['hasbpm','Has BPM'],['hasbpm-desc','No BPM'],['hasyear','Has year'],['hasyear-desc','No year'],['hasgenre','Has genre'],['hasgenre-desc','No genre'],['hasartist','Has artist'],['hasartist-desc','No artist'],['hasalbum','Has album'],['hasalbum-desc','No album'],['hascomposer','Has composer'],['hascomposer-desc','No composer'],['hastrackno','Has track #'],['hastrackno-desc','No track #'],['hasdiscno','Has disc #'],['hasdiscno-desc','No disc #'],['hasalbumartist','Has album artist'],['hasalbumartist-desc','No album artist'],['hasbitrate','Has bitrate'],['hasbitrate-desc','No bitrate'],['hassamplerate','Has sample rate'],['hassamplerate-desc','No sample rate'],['haschannels','Has channels'],['haschannels-desc','No channels'],['hasbitdepth','Has bit depth'],['hasbitdepth-desc','No bit depth'],['hasformat','Has format'],['hasformat-desc','No format'],['hasduration','Has duration'],['hasduration-desc','No duration'],['hassize','Has size'],['hassize-desc','No size'],['haschapters','Has chapters'],['haschapters-desc','No chapters']].map(([v,t])=>h('option',{value:v,text:t,selected:prefs.sort===v}))
     )
    ),
    tab==='favorites'
     ?button('Play all favorites',()=>{
       const liked=tracks.filter((t:AudioTrack)=>prefs.favorites.includes(t.id));
       if(!liked.length){report('No favorites yet.');return;}
       prefs.originalQueue=liked.map((t:AudioTrack)=>t.id);
       queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];
       void select(liked[0]);
      })
     :null,
    tab==='music'
     ?button('Play all',()=>{
       const vis=visible();
       if(!vis.length){report('Nothing to play.');return;}
       prefs.originalQueue=vis.map((t:AudioTrack)=>t.id);
       queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];
       void select(vis[0]);
      })
     :null,
    tab==='music'
     ?button('Shuffle all',()=>{
       const vis=visible();
       if(!vis.length){report('Nothing to play.');return;}
       prefs.originalQueue=vis.map((t:AudioTrack)=>t.id);
       queue=shuffled(prefs.originalQueue);
       const first=tracks.find(t=>t.id===queue[0]);
       if(first)void select(first);
       report('Shuffled '+vis.length+' tracks.');
      })
     :null
   ),
   h('p',{class:'music-count',text:visible().length+' track'+(visible().length===1?'':'s')+' · '+durationText(visible().reduce((n:number,t:AudioTrack)=>n+(t.duration||0),0))+(tab==='favorites'?' liked':'')+(more?' (showing '+libraryLimit+')':'')})
  );

  if(tab==='music'&&albums.size){
   const row=h('div',{class:'music-row'});
   row.append(h('h3',{text:'Albums'}));
   for(const [name,ts] of albums){
    row.append(button(name+' ('+ts.length+')',()=>{prefs.originalQueue=ts.map((t:AudioTrack)=>t.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(ts[0]);}));
   }
   content.append(row);
  }

  if(artists.size){
   const row=h('div',{class:'music-row'});
   row.append(h('h3',{text:'Artists'}));
   for(const [name,ts] of artists){
    row.append(button(name+' ('+ts.length+')',()=>{prefs.originalQueue=ts.map((t:AudioTrack)=>t.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(ts[0]);}));
   }
   content.append(row);
  }

  const recentTracks=prefs.recent.map(id=>tracks.find(t=>t.id===id)).filter((t):t is AudioTrack=>!!t).slice(0,12);
  if(tab==='music'&&recentTracks.length){
   const row=h('div',{class:'music-row'});
   row.append(h('h3',{text:'Recently played'}));
   for(const t of recentTracks){
    row.append(button(t.title+(t.artist?' · '+t.artist:''),()=>{prefs.originalQueue=visible().map((x:AudioTrack)=>x.id);queue=prefs.shuffle?shuffled(prefs.originalQueue):[...prefs.originalQueue];void select(t);}));
   }
   content.append(row);
  }

  const broken=tab==='music'?findBrokenStreamEntries(tracks):[];
  if(broken.length)content.append(button('Remove broken stream entries ('+broken.length+')',()=>void run(async()=>{
   if(!await askConfirm('Remove '+broken.length+' broken stream '+(broken.length===1?'entry':'entries')+' ("Web Audio Stream" web pages that cannot play)? Nothing else is deleted.'))return;
   const ids=new Set(broken.map(t=>t.id));
   for(const id of ids)await library.remove(id);
   const keep=(list:string[])=>list.filter(id=>!ids.has(id));
   prefs.recent=keep(prefs.recent);prefs.favorites=keep(prefs.favorites);queue=keep(queue);prefs.originalQueue=keep(prefs.originalQueue||[]);
   for(const p of pruneIdsFromPlaylistOrders(playlists,ids))await library.savePlaylist(p);
   if(current&&ids.has(current.id)){current=undefined;audio.pause();}
   save();await refresh();report('Removed '+ids.size+' broken stream '+(ids.size===1?'entry':'entries')+'.');
  })));

  currentTrackList=list;
  const CHUNK_SIZE=6;
  const trackRows:AudioTrack[][]=[];
  for(let i=0;i<list.length;i+=CHUNK_SIZE){
   trackRows.push(list.slice(i,i+CHUNK_SIZE));
  }
  virtualTrackGrid.setItems(trackRows);
  if(trackRows.length){
   content.append(virtualTrackGrid.root);
  }
  if(more)content.append(button('Show more',()=>{libraryLimit+=80;render();}));
  if(!list.length){
   const q=search.value.trim();
   const localSmart=tab==='music'&&parseSmartQuery(q).hasRules;
   content.append(h('p',{class:'music-empty',text:localSmart?'No local tracks match these smart rules.':tab==='favorites'?'No liked tracks yet. Heart a track to add it here.':q?`No local tracks match "${q}". This search is local-only and there is no streaming catalog in this build — add local tracks, connect Spotube, or search online below.`:'No tracks here. Import audio files or add a podcast feed.'}));
   if(tab==='music'&&q&&!localSmart){
    content.append(
     button('Search online for "'+q+'" (Audius, YouTube, Global Catalogue)',()=>{
      tab='streaming';
      streamingQuery=q;
      libraryLimit=80;
      render();
      try{
       streamingBusy=true;render();
       searchMultiSource(q,{service:streamingServiceTab==='cached'?'all':streamingServiceTab,limit:30}).then(res=>{streamingResults=res;streamingBusy=false;render();}).catch(()=>{streamingBusy=false;render();});
      }catch{}
     })
    );
   }
  }
  markPlaying();
 }

 async function importFiles(list:File[]){
  const isLrc=(f:File)=>/\.lrc$/i.test(f.name),added:AudioTrack[]=[];let skipped=0,matched=0;
  for(const file of list.filter(f=>!isLrc(f))){
   let meta;try{meta=await readAudioMetadata(file);}catch{skipped++;continue;}
   const track:AudioTrack={
    id:crypto.randomUUID(),
    title:meta.title||file.name.replace(/\.[^.]+$/,''),
    name:file.name,
    importPath:file.webkitRelativePath||undefined,
    artist:meta.artist||'',
    album:meta.album||'',
    year:meta.year,
    genre:meta.genre,
    format:meta.format,
    trackNo:meta.trackNo,
    trackOf:meta.trackOf,
    duration:meta.duration||0,
    kind:importKind.value==='auto'?kindFromFile(file.name,meta.duration):importKind.value as 'music'|'podcast'|'audiobook',
    cover:meta.cover,
    lyrics:meta.lyrics,
    blob:file,
    created:Date.now()
   };
   await library.put(track);
   added.push(track);
  }
  const lrcs=list.filter(isLrc);
  if(lrcs.length){
   const stored=await library.tracks(),importedIds=new Set(added.map(t=>t.id));
   for(const file of lrcs){
    const t=matchLyricsTrack(file,stored,importedIds);
    if(!t||file.size>1_000_000)continue;
    const text=await file.text();
    if(!parseLyrics(text).lines.length)continue;
    t.lyrics=text;
    await library.put(t);
    matched++;
    if(t.id===current?.id){current.lyrics=text;renderLyrics();}
   }
  }
  await refresh();
  const parts=[added.length?'Imported '+added.length+' track'+(added.length>1?'s':''):'',matched?'added lyrics to '+matched+' track'+(matched>1?'s':''):'',lrcs.length>matched?(lrcs.length-matched)+' lyrics file'+(lrcs.length-matched>1?'s':'')+' had no matching track':'',skipped?'skipped '+(skipped>1?skipped+' files that are':'1 file that is')+' not audio':''].filter(Boolean);
  if(parts.length)report(parts.join('; ').replace(/^./,c=>c.toUpperCase())+'.');
 }

 async function refresh(){
  tracks=await library.tracks();
  playlists=await library.playlists();
  // Streamed tracks live only in memory unless their metadata was registered when they were resolved. Rehydrate every queued, playlisted or current stream id from that cache before reconciling, or the queue and saved playlists of streamed tracks would come back "Empty playlist" after a reload.
  const wanted=new Set<string>(streamRehydrateWanted(queue,prefs.queue,prefs.originalQueue,[...playlists.map(p=>p.order),...prefs.namedQueues.map(q=>q.queue)],prefs.current));
  const known=new Set(tracks.map(t=>t.id));
  for(const id of wanted){
   if(known.has(id))continue;
   const meta=getCachedStreamTrack(id);
   if(!meta)continue;
   const rehydrated=streamMetadataToAudioTrack(meta,id);
   if(rehydrated.id!==id)continue;
   tracks.push(rehydrated);
   known.add(id);
  }
  const trackIds=tracks.map(t=>t.id);
  queue=reconcileQueue(queue,trackIds,false);
  prefs.originalQueue=reconcileQueue(prefs.originalQueue,trackIds,false);
  render();
 }

 async function addFeed(){const url=await askText('Podcast RSS URL');if(!url?.trim())return;const normalized=substackFeedUrl(url.trim())||url.trim();const feed=await fetchFeed(normalized);feeds=[...feeds.filter(f=>f.url!==feed.url),feed];saveFeeds(feeds);await refresh();report('Feed added.');}
 async function refreshFeed(f:PodcastFeed){const updated=await fetchFeed(f.url);feeds=feeds.map(x=>x.url===f.url?updated:x);saveFeeds(feeds);await refresh();report('Feed refreshed.');}
 async function refreshFeeds(){for(const f of feeds){try{await refreshFeed(f);}catch(e){report('Could not refresh '+f.url+': '+String(e));}}}
 async function removeFeed(f:PodcastFeed){if(!await askConfirm('Remove '+(f.title||f.url)+'?'))return;feeds=feeds.filter(x=>x.url!==f.url);saveFeeds(feeds);await refresh();report('Feed removed.');}

 files.addEventListener('change',()=>{const selected=Array.from(files.files||[]);files.value='';if(selected.length)void run(()=>importFiles(selected));});
 search.addEventListener('input',debounce(()=>{
  if(tab==='streaming'){
   streamingQuery=search.value;
   directUrlInput=search.value;
   if(streamingServiceTab==='cached')render();
  }else{
   libraryLimit=80;
   render();
  }
 },150));
 search.addEventListener('keydown',(e:KeyboardEvent)=>{
  if(e.key==='Enter'){
   const q=search.value.trim();
   if(!q)return;
   if(tab==='streaming'){
    streamingQuery=q;
    streamingBusy=true;
    render();
    searchMultiSource(q,{service:streamingServiceTab==='cached'?'all':streamingServiceTab,limit:30}).then(res=>{
     streamingResults=res;
     streamingBusy=false;
     render();
     report(res.length?`Found ${res.length} tracks.`:'No streaming tracks found.');
    }).catch(err=>{
     streamingBusy=false;
     render();
     report(describeStreamError(err));
    });
   }else if(tab==='music'){
    // Smart rules can include local track titles. No match is a local result, not an online query.
    if(parseSmartQuery(q).hasRules){render();return;}
    const localMatches=tracks.filter(t=>t.title.toLowerCase().includes(q.toLowerCase())||t.artist.toLowerCase().includes(q.toLowerCase()));
    if(localMatches.length===0){
     tab='streaming';
     streamingQuery=q;
     libraryLimit=80;
     render();
     try{
      streamingBusy=true;render();
      searchMultiSource(q,{service:streamingServiceTab==='cached'?'all':streamingServiceTab,limit:30}).then(res=>{streamingResults=res;streamingBusy=false;render();}).catch(()=>{streamingBusy=false;render();});
     }catch{}
    }
   }
  }
 });
 folder.addEventListener('change',()=>{const selected=Array.from(folder.files||[]);folder.value='';if(selected.length)void run(()=>importFiles(selected));});
 seek.addEventListener('input',()=>{audio.currentTime=Number(seek.value);paint();});
 seek.addEventListener('keydown',(e)=>{
  if(!audio.duration||!isFinite(audio.duration))return;
  const step=e.shiftKey?30:5;
  let next=audio.currentTime;
  if(e.key==='ArrowLeft'||e.key==='ArrowDown')next=Math.max(0,audio.currentTime-step);
  else if(e.key==='ArrowRight'||e.key==='ArrowUp')next=Math.min(audio.duration,audio.currentTime+step);
  else if(e.key==='Home')next=0;
  else if(e.key==='End')next=audio.duration;
  else return;
  e.preventDefault();
  audio.currentTime=next;
  seek.value=String(next);
  paint();
  save();
 });
 document.addEventListener('keydown',(e)=>{
  if(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)return;
  if(e.key===' '||e.code==='Space'){e.preventDefault();if(isPaused())void resume();else pause();}
  else if(e.key==='+'||e.key==='='||e.key==='ArrowUp'&&e.ctrlKey){e.preventDefault();const v=Math.min(1,prefs.volume+0.05);stopFade();audio.volume=prefs.volume=v;volume.value=String(v);volumeLabel.textContent=Math.round(v*100)+'%';save();}
  else if(e.key==='-'||e.key==='_'||e.key==='ArrowDown'&&e.ctrlKey){e.preventDefault();const v=Math.max(0,prefs.volume-0.05);stopFade();audio.volume=prefs.volume=v;volume.value=String(v);volumeLabel.textContent=Math.round(v*100)+'%';save();}
  else if(e.key==='ArrowRight'&&e.ctrlKey){e.preventDefault();void step(1);}
  else if(e.key==='ArrowLeft'&&e.ctrlKey){e.preventDefault();void step(-1);}
  else if(e.key==='r'||e.key==='R'){e.preventDefault();prefs.repeat=({off:'all',all:'track',track:'off'} as const)[prefs.repeat];save();paint();}
  else if(e.key==='s'||e.key==='S'){e.preventDefault();prefs.shuffle=!prefs.shuffle;if(prefs.shuffle){prefs.originalQueue=[...queue];queue=[...(current?[current.id]:[]),...shuffled(queue.filter(id=>id!==current?.id))];}else queue=reconcileQueue(prefs.originalQueue,tracks.map(t=>t.id),false);save();paint();renderQueue();}
  else if(e.key==='l'||e.key==='L'){if(current){e.preventDefault();const liked=prefs.favorites.includes(current.id);prefs.favorites=liked?prefs.favorites.filter(id=>id!==current!.id):[...prefs.favorites,current.id];save();paint();report(liked?'Removed from favorites: '+current.title:'Added to favorites: '+current.title);}}
  else if(e.key==='t'||e.key==='T'){e.preventDefault();prefs.showRemaining=!prefs.showRemaining;save();paint();report(prefs.showRemaining?'Showing remaining time':'Showing total time');}
  else if(e.key==='m'||e.key==='M'){e.preventDefault();audio.muted=!audio.muted;mute.setAttribute('aria-pressed',String(audio.muted));mute.textContent=audio.muted?'Unmute':'Mute';volumeLabel.textContent=audio.muted?'Muted':Math.round(audio.volume*100)+'%';report(audio.muted?'Muted':'Unmuted');}
  else if(e.key==='n'||e.key==='N'){e.preventDefault();void step(1);}
  else if(e.key==='p'||e.key==='P'){e.preventDefault();void step(-1);}
  else if(e.key==='?'){e.preventDefault();showShortcuts();}
 });
 // The YouTube embed has its own volume: every hub volume or mute change (slider, keys, Mute button, voice) is passed on to it.
 audio.addEventListener('volumechange',()=>{if(isYouTubeEmbedUrl(source))syncYouTubeVolume(ytFrameEl(),audio.volume,audio.muted);});
 volume.addEventListener('input',()=>{stopFade();audio.volume=prefs.volume=Number(volume.value);volumeLabel.textContent=Math.round(prefs.volume*100)+'%';save();});
 speed.addEventListener('change',()=>{sample();audio.playbackRate=prefs.speed=Number(speed.value);ensurePreservesPitch(audio, true);resetClock();save();});
 sleep.addEventListener('change',()=>{if(sleep.value==='chapter'){armChapterSleep();return;}if(sleep.value==='end'){clearChapterSleep();if(sleepTimer){clearTimeout(sleepTimer);sleepTimer=undefined;}report('Sleep timer will stop at end of track.');return;}armSleep(Number(sleep.value));});

 audio.addEventListener('loadstart',()=>setPlaybackState('buffering'));
 audio.addEventListener('waiting',()=>setPlaybackState('buffering'));
 audio.addEventListener('canplay',()=>{
  if(playbackState==='idle')return;
  setPlaybackState(audio.paused?'ready':'playing');
 });
 audio.addEventListener('playing',()=>{
  if(playbackState==='idle'||suspended||audio.paused)return;
  resetClock();
  setPlaybackState('playing');
  if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';
  paint();
 });
 audio.addEventListener('pause',()=>{
  if(playbackState!=='ended'&&playbackState!=='error'&&playbackState!=='idle'){
   setPlaybackState('paused');
  }
  if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';
  paint();
 });
 audio.addEventListener('ended',()=>{
  stopFade();fadeOutArmed=false;audio.volume=prefs.volume;
  setPlaybackState('ended');
  if(sleep.value==='end'){
   armSleep(0);
   sleep.value='0';
   report('Sleep timer ended playback at end of track.');
   pause();
   return;
  }
  if(crossfadeArmed){void completeCrossfade();}else{void step(1,true);}
 });
 audio.addEventListener('error',()=>{
  const err=audio.error;
  let msg='Playback error.';
  if(err){
   if(typeof MediaError!=='undefined'){
    if(err.code===MediaError.MEDIA_ERR_DECODE)msg='Audio decoding failed. The file may be corrupt.';
    else if(err.code===MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED)msg='Audio format not supported on this device.';
    else if(err.code===MediaError.MEDIA_ERR_NETWORK)msg='Network error loading audio stream.';
   }else{
    if(err.code===3)msg='Audio decoding failed. The file may be corrupt.';
    else if(err.code===4)msg='Audio format not supported on this device.';
    else if(err.code===2)msg='Network error loading audio stream.';
   }
  }
  if(current&&current.streamUrl&&!(current.blob&&current.blob.size>0)){
   prefs.recent=prefs.recent.filter(id=>id!==current!.id);
   msg=msg.replace(/\.$/,'')+'. This link did not return playable audio; try again, use a direct audio link, or import files.';
  }
  setPlaybackState('error',msg);
  report(msg);
  save();
 });
 audio.addEventListener('loadedmetadata',()=>{
  audio.defaultPlaybackRate=audio.playbackRate=prefs.speed;
  ensurePreservesPitch(audio, true);
  if(pending>0&&Number.isFinite(audio.duration)&&audio.duration>0){
   audio.currentTime=Math.min(Math.max(0,pending),audio.duration);
   pending=0;
  }
  setPlaybackState(audio.paused?'ready':'playing');
  paint();
 });
 audio.addEventListener('timeupdate',()=>{
  const loopSeek=abLoop.checkLoop(audio.currentTime);
  if(loopSeek!==null){
   audio.currentTime=loopSeek;
   return;
  }
  const sbSeek=abLoop.getState().enabled?undefined:sponsorBlock?.checkTimestamp(audio.currentTime);
  if(sbSeek?.shouldSkip&&sbSeek.jumpToSec!==undefined){
   audio.currentTime=sbSeek.jumpToSec;
   return;
  }
  if(prefs.fade>0&&!fadeOutArmed&&!audio.paused){
   const left=duration()-audio.currentTime;
   if(left>0&&left<=prefs.fade){
    fadeOutArmed=true;
    // Crossfade when the next track is already warmed: it starts on the standby element now, fading in under this fade-out, and the fade's end hands it over instead of starting the next track from silence.
    if(shouldCrossfadeNext(left,prefs.fade,isPrefetchFresh()))startCrossfade(left);
    fadeVolume(0,left*1000,()=>{if(!audio.paused&&fadeOutArmed){fadeOutArmed=false;if(crossfadeArmed){void completeCrossfade();}else{void step(1,true);}}});
   }
  }
  maybePrefetchNext();
  if(chapterStopAt!==null){
   const step=chapterSleepStep(chapterStopAt,current?.chapters,audio.currentTime||0,duration());
   chapterStopAt=step.at;
   if(step.stop){
    clearChapterSleep();
    sleep.value='0';
    pause();
    report('Sleep timer ended playback at the end of the chapter.');
    updateChips();
   }
  }
  syncPositionState();
  sample();
  if(audio.currentTime){
   pending=audio.currentTime;
   if(Date.now()-lastSave>5000){lastSave=Date.now();save();}
  }
  paint();
  saveEpisode();
 });
 audio.addEventListener('seeking',()=>{lastWall=0;});
 audio.addEventListener('seeked',resetClock);

 const ready=refresh().then(async()=>{
  const t=tracks.find(t=>t.id===prefs.current);
  queue=reconcileQueue(prefs.queue,tracks.map(t=>t.id),prefs.queue.length===0);
  prefs.originalQueue=reconcileQueue(prefs.originalQueue.length?prefs.originalQueue:queue,tracks.map(t=>t.id),false);
  if(t)await select(t,false,prefs.position);
 });
 void ready.catch(e=>report('Music library unavailable: '+String(e)));

 return {
  root,
  play:resume,
  resume,
  pause,
  stop,
  suspend:()=>{
   pause();
   if(sleepTimer){clearTimeout(sleepTimer);sleepTimer=undefined;sleep.value='0';clearCountdown();}
   clearChapterSleep();
   suspended=true;
   if(fullPlayer.open)fullPlayer.close();
   dock.hidden=true;
   document.body.classList.remove('has-music-player');
   clearMediaSession();
  stopVisLoop();
  },
  refresh,
  ready,
  /** Kevo's "what was the last song": the track played just before the current one, from the recent list. */
  getPreviousTrack: (): { title: string; artist?: string } | null => {
    const recent = prefs.recent.filter(id => id !== current?.id);
    const prevId = recent[0];
    if (!prevId) return null;
    const t = tracks.find(tr => tr.id === prevId);
    return t ? { title: t.title, artist: t.artist } : null;
  },
  /** Kevo's "play my liked songs": starts the Liked mix (favorites) if there are any, returns the count. */
  playLikedMix: async (): Promise<number> => {
    await refresh();
    const hiddenLiked=loadHiddenSongs(localStorage);const liked = tracks.filter(t => prefs.favorites.includes(t.id) && !isClipOnlyTrack(t) && !isHidden(hiddenLiked,t.id,Date.now()));
    if (liked.length === 0) return 0;
    queue = liked.map(t => t.id);
    prefs.originalQueue = [...queue];
    save();
    if (liked[0]) await select(liked[0], true);
    render();
    return liked.length;
  },
  /** Kevo's "turn it up", "mute", "volume 40": same effect as the slider, Mute button and +/- keys. Returns the level, 0 to 100. */
  changeVolume:(change:{kind:'up'|'down'|'mute'|'unmute'}|{kind:'set';level:number}|{kind:'relative';percent:number}|{kind:'half'}):number=>{
   if(change.kind==='mute'||change.kind==='unmute'){
    audio.muted=change.kind==='mute';
    mute.setAttribute('aria-pressed',String(audio.muted));mute.textContent=audio.muted?'Unmute':'Mute';
    volumeLabel.textContent=audio.muted?'Muted':Math.round(prefs.volume*100)+'%';
    return Math.round(prefs.volume*100);
   }
   let v = prefs.volume;
   if(change.kind==='set') v = change.level/100;
   else if(change.kind==='up') v += 0.1;
   else if(change.kind==='down') v -= 0.1;
   else if(change.kind==='relative') v += change.percent/100;
   else if(change.kind==='half') v = 0.5; // "half volume" is 50%, as Siri and Alexa do (user, Dec 13 2026)
   const level=Math.max(0,Math.min(1,Math.round(v*100)/100));
   stopFade();audio.muted=false;audio.volume=prefs.volume=level;volume.value=String(level);
   mute.setAttribute('aria-pressed','false');mute.textContent='Mute';volumeLabel.textContent=Math.round(level*100)+'%';save();
   return Math.round(level*100);
  },
  getVolume:()=>Math.round(prefs.volume*100),
  isMuted:()=>audio.muted,
  getState:()=>playbackState,
  getError:()=>playbackError,
  step,
  getCurrentTrack: () =>
    current && playbackState !== 'idle' && playbackState !== 'ended' && playbackState !== 'error'
      ? {
          title: current.title, artist: current.artist, album: current.album, genre: current.genre,
          // A YouTube embed's position is not readable from here: omit it
          // rather than report 0, so Kevo says so instead of inventing one.
          ...(isYouTubeEmbedUrl(source) ? {} : { positionSec: audio.currentTime || 0 }),
          ...(duration() > 0 ? { durationSec: duration() } : {}),
          state: playbackState,
          liked: prefs.favorites.includes(current.id),
        }
      : null,
  /** Kevo's "like this song" / "unlike this song": the same favorites list the heart button changes. */
  setCurrentTrackLiked: (liked: boolean): { ok: boolean; liked: boolean; changed: boolean; count: number; title?: string } => {
    const count = () => tracks.filter(t => prefs.favorites.includes(t.id) && !isClipOnlyTrack(t) && !isHidden(loadHiddenSongs(localStorage),t.id,Date.now())).length;
    if (!current) return { ok: false, liked: false, changed: false, count: count() };
    const was = prefs.favorites.includes(current.id);
    if (was !== liked) {
      prefs.favorites = liked ? [...prefs.favorites, current.id] : prefs.favorites.filter(id => id !== current!.id);
      save();
      paint();
      render();
    }
    return { ok: true, liked, changed: was !== liked, count: count(), title: current.title };
  },
  /** Kevo's "how many liked songs do I have": the playable Liked mix count, as playLikedMix counts it. */
  getLikedCount: (): number => tracks.filter(t => prefs.favorites.includes(t.id) && !isClipOnlyTrack(t) && !isHidden(loadHiddenSongs(localStorage),t.id,Date.now())).length,
  /** Kevo's "hide this song for a month": persisted expiry, removed from queue, playback advances. Storage refusal is reported, never faked. */
  setCurrentTrackHidden: (hidden: boolean, days: number): { ok: boolean; changed: boolean; count: number; title?: string; until?: number; saved?: boolean } => {
    const now = Date.now();
    const list = loadHiddenSongs(localStorage, now);
    if (!current) return { ok: false, changed: false, count: list.length };
    const was = isHidden(list, current.id, now);
    if (was === hidden) return { ok: true, changed: false, count: list.length, title: current.title, saved: true };
    const next = hidden ? hideSong(list, current.id, current.title, now, days) : unhideSong(list, current.id);
    const saved = saveHiddenSongs(localStorage, next);
    if (!saved) return { ok: true, changed: false, count: list.length, title: current.title, saved: false };
    if (hidden) {
      const hidId = current.id;
      // Compute the next playable id BEFORE removing the hidden song from
      // the queue, or step() would restart from the queue head.
      const wasPlaying = playbackState === 'playing' || playbackState === 'buffering';
      const nextId = wasPlaying ? nextPlayableId() : undefined;
      const nextTrackObj = nextId && nextId !== hidId ? tracks.find((t) => t.id === nextId) : undefined;
      queue = queue.filter((id) => id !== hidId);
      prefs.originalQueue = prefs.originalQueue.filter((id) => id !== hidId);
      save(); render();
      if (nextTrackObj) void run(async () => { await select(nextTrackObj); });
      else stop(); // paused or nothing playable: unload the hidden song, never leave it resumable
    } else { render(); }
    const entry = next.find((x) => x.id === current!.id);
    return { ok: true, changed: true, count: next.length, title: current.title, until: entry?.until, saved: true };
  },
  getHiddenCount: (): number => loadHiddenSongs(localStorage).length,
  /** Kevo's "skip ahead 30 seconds" / "go back 10 seconds": moves inside the loaded track. False when nothing is loaded or the jump would pass the end. */
  seekRelative: (seconds: number): boolean => {
   const to = seekTarget(audio.currentTime || 0, seconds, duration());
   if (!current || !audio.readyState || to === null) return false;
   audio.currentTime = to; save(); paint();
   return true;
  },
  /** Kevo's "start this song over". False when nothing is loaded. */
  seekToStart: (): boolean => {
   if (!current || !audio.readyState) return false;
   audio.currentTime = 0; save(); paint();
   return true;
  },
  /** Kevo's "go to 1:23": absolute timestamp seek. False when nothing is loaded or past the end. */
  seekTo: (seconds: number): boolean => {
   if (!current || !audio.readyState || !Number.isFinite(seconds) || seconds < 0) return false;
   if (duration() > 0 && seconds >= duration()) return false;
   audio.currentTime = seconds; save(); paint();
   return true;
  },
  /** Kevo's "play something like this": the library as plain track metadata for similar-track recommendations. */
  getLibraryTracks: () => tracks.map((t) => ({ title: t.title, artist: t.artist, album: t.album, genre: t.genre })),
  /**
   * Kevo's "play X on YouTube" / "search YouTube for X" (user approved Dec 13): the top keyless YouTube search hit
   * plays in the hub's own embed, never the browser. No query ("play YouTube", "open YouTube") opens the hub's YouTube lane.
   */
  playYouTube: async (query?: string): Promise<{ ok: boolean; title?: string; reason?: 'offline' | 'not-found' }> => {
   const q = (query || '').trim();
   tab = 'streaming';
   streamingServiceTab = 'youtube';
   if(isAndroidHub()){report(ANDROID_VIDEO_UNAVAILABLE);render();return {ok:false};}
   if (!q) { render(); return { ok: true }; }
   if (!onlineLookupsEnabled()) { report(ONLINE_LOOKUPS_OFF); render(); return { ok: false, reason: 'offline' }; }
   streamingQuery = q;
   search.value = q;
   streamingBusy = true;
   render();
   try { streamingResults = await searchMultiSource(q, { service: 'youtube', limit: 20 }); }
   catch { streamingResults = []; }
   finally { streamingBusy = false; render(); }
   const top = streamingResults.find(r => youTubeVideoIdOf(r));
   if (!top) { report('No YouTube results for "' + q + '".'); return { ok: false, reason: 'not-found' }; }
   const track = await resolveStreamingTrack(top);
   queue = [track.id, ...queue.filter(id => id !== track.id)];
   save();
   await select(track, true);
   report('Playing in AnF: ' + track.title);
   return { ok: true, title: track.title };
  },
  searchAndPlay: async (query: string): Promise<boolean> => {
   const q = query.trim();
   if (!q) return false;
   lastSearchFailure = null;
   const local = tracks.find(t => t.title.toLowerCase().includes(q.toLowerCase()) || t.artist.toLowerCase().includes(q.toLowerCase()));
   if (local) {
    // A clip-only local track (old library row, imported M3U) is refused by
    // select() below, so say so here instead of "Playing…" and return false —
    // the same honest answer the streaming branch gives.
    if (isClipOnlyTrack(local)) {
     lastSearchFailure = 'preview-only';
     report(`"${local.title}" only has a 30-second preview clip, so it was not played.`);
     return false;
    }
    if(androidVideoUnavailable(local)){report(ANDROID_VIDEO_UNAVAILABLE);return false;}
    report(`Playing local track: "${local.title}"`);
    if(await select(local,true)===false)return false;
    return true;
   }
   tab = 'streaming';
   streamingQuery = q;
   search.value = q;
   streamingBusy = true;
   render();
   report(`Searching streaming providers for "${q}"...`);
   try {
    const results = await searchMultiSource(q, { service: 'all', limit: 20 });
    streamingResults = results;
    streamingBusy = false;
    render();
    if (results.length > 0) {
     const top = results[0];
     report(`Streaming top match: "${top.title}" by ${top.artist}`);
     const resolved = await streamService.resolveStream(top);
     if (resolved?.streamUrl) {
      const track: AudioTrack = {
       id: 'stream:' + top.id,
       title: top.title,
       artist: top.artist,
       name: top.title,
       album: top.album || 'Streaming',
       kind: 'music',
       blob: new Blob([], { type: resolved.mimeType || 'audio/mp4' }),
       streamUrl: resolved.streamUrl,
       coverUrl: top.coverUrl || top.artworkUrl,
       duration: resolved.duration ?? top.duration,
       format: resolved.mimeType || 'audio/mp4',
       created: Date.now()
      };
      if(androidVideoUnavailable(track)){report(ANDROID_VIDEO_UNAVAILABLE);return false;}
      registerResolvedStream(top, resolved);
      if (!tracks.some(t => t.id === track.id)) tracks.push(track);
      if (!queue.includes(track.id)) queue.unshift(track.id);
      save();
      if(await select(track,true)===false)return false;
      return true;
     }
     // No full song could be resolved. A catalogue hit only ever offers the
     // 30 s clip iTunes carries, so say that honestly instead of "Playing…".
     if (top.source === 'spotube' || top.source === 'spotify') {
      lastSearchFailure = 'preview-only';
      report(`"${top.title}" only has a 30-second preview clip, so it was not played.`);
      return false;
     }
    }
    lastSearchFailure = 'not-found';
   } catch (err) {
    lastSearchFailure = 'not-found';
    report('Search error: ' + String(err));
   } finally {
    streamingBusy = false;
    render();
   }
   return false;
  },
  /** Why the last voice `searchAndPlay` failed ('preview-only' when the catalogue hit has no full song, 'not-found' otherwise), or null when it succeeded or never ran. */
  getSearchMusicFailure: () => lastSearchFailure,
  /** Kevo's voice playlist builder: named playlists through the same IndexedDB store the Playlists tab uses, so a playlist built by voice comes back with its tracks after a reload (refresh() rehydrates streamed ids from the stream cache first). */
  listPlaylists: (): PlaylistSummary[] => playlists.map((p) => ({ id: p.id, name: p.name, count: p.order.length })),
  createPlaylist: async (name: string, query?: string): Promise<PlaylistVoiceResult> => {
   const clean = normalizePlaylistName(name);
   if (!clean) return { ok: false, name, reason: 'invalid' };
   await refresh();
   if (findPlaylistByName(clean, playlists)) return { ok: false, name: clean, reason: 'exists' };
   const ids = query ? matchTracksByQuery(query, tracks).map((t) => t.id) : [];
   if (query && !ids.length) return { ok: false, name: clean, reason: 'no-matches' };
   await library.savePlaylist({ id: crypto.randomUUID(), name: clean, order: ids });
   await refresh();
   report(ids.length ? `Created playlist "${clean}" with ${ids.length} tracks.` : `Created playlist "${clean}".`);
   return { ok: true, name: clean, count: ids.length };
  },
  addTrackToPlaylist: async (trackQuery: string, playlistName: string): Promise<PlaylistVoiceResult> => {
   const clean = normalizePlaylistName(playlistName);
   if (!clean || !trackQuery.trim()) return { ok: false, name: clean || playlistName, reason: 'invalid' };
   await refresh();
   let track = findTrackByQuery(trackQuery, tracks);
   if (!track) {
    const results = await searchMultiSource(trackQuery, { service: 'all', limit: 5 }).catch(() => []);
    if (results.length) {
     try {
      track = await resolveStreamingTrack(results[0]);
     } catch {
      // No full song could be resolved. A catalogue hit only ever offers the
      // 30 s clip, so report that instead of a plain not-found.
      const first = results[0];
      return { ok: false, name: clean, reason: (first.source === 'spotube' || first.source === 'spotify') ? 'preview-only' : 'not-found' };
     }
    }
   }
   if (!track) return { ok: false, name: clean, reason: 'not-found' };
   let playlist = findPlaylistByName(clean, playlists);
   if (!playlist) playlist = { id: crypto.randomUUID(), name: clean, order: [] };
   if (playlist.order.includes(track.id)) return { ok: false, name: playlist.name, track: track.title, reason: 'already-there' };
   const order = [...playlist.order, track.id];
   await library.savePlaylist({ ...playlist, order });
   await refresh();
   report(`Added "${track.title}" to playlist "${playlist.name}".`);
   return { ok: true, name: playlist.name, track: track.title, count: order.length };
  },
  playPlaylist: async (name: string): Promise<PlaylistVoiceResult> => {
   await refresh();
   const playlist = findPlaylistByName(name, playlists);
   if (!playlist) return { ok: false, name: normalizePlaylistName(name) || name, reason: 'not-found' };
   return startPlaylist(playlist);
  },
  /** Kevo's playback speed by voice: the same change as the hub's Speed select and chips (pitch kept, saved), so voice and UI never disagree. Returns the speed before and after. */
  setPlaybackSpeed: (change: { speed: number } | { step: 1 | -1 }): { before: number; after: number } => {
   const before=prefs.speed;
   const steps=[.75,1,1.25,1.5,1.75,2];
   let next=before;
   if('speed' in change){if(!steps.includes(change.speed))return {before,after:before};next=change.speed;}
   else{const i=steps.indexOf(before);const at=i<0?steps.indexOf(1):i;next=steps[Math.min(steps.length-1,Math.max(0,at+change.step))];}
   if(next!==before){sample();audio.playbackRate=prefs.speed=next;ensurePreservesPitch(audio, true);speed.value=String(next);resetClock();save();updateChips();paint();}
   return {before,after:prefs.speed};
  },
  getPlaybackSpeed: (): number => prefs.speed,
  /** Kevo's voice shuffle / repeat: the same state changes as the hub's Shuffle and Repeat buttons, so voice and UI never disagree. */
  setShuffle: (on?: boolean): boolean => {
   const next = typeof on === 'boolean' ? on : !prefs.shuffle;
   if (next === prefs.shuffle) return prefs.shuffle;
   prefs.shuffle = next;
   if (next) {
    prefs.originalQueue = [...queue];
    queue = [...(current ? [current.id] : []), ...shuffled(queue.filter((id) => id !== current?.id))];
   } else queue = reconcileQueue(prefs.originalQueue, tracks.map((t) => t.id), false);
   save();
   paint();
   renderQueue();
   return prefs.shuffle;
  },
  setRepeat: (mode?: 'off' | 'all' | 'track' | 'cycle'): RepeatMode => {
   prefs.repeat = !mode || mode === 'cycle' ? ({ off: 'all', all: 'track', track: 'off' } as const)[prefs.repeat] : mode;
   save();
   paint();
   return prefs.repeat;
  },
  getPlaybackModes: (): { shuffle: boolean; repeat: RepeatMode } => ({ shuffle: prefs.shuffle, repeat: prefs.repeat }),
  /** Kevo's listening stats: most-played tracks/artists and total listening time from the hub's real heard-seconds record and library metadata — never invented. */
  getListeningStats: (): ListeningStats => computeListeningStats(listening.seconds, tracks),
  /** Kevo's "add Hello to the queue" / "play Hello next": a library track into the same queue the Queue and Play next buttons change. */
  queueTrack: async (query: string, next: boolean): Promise<QueueVoiceResult> => {
   await refresh();
   const track = findQueueTrack(query, tracks);
   if (!track) return { ok: false, reason: 'not-found' };
   if (isClipOnlyTrack(track)) return { ok: false, reason: 'preview-only', track: track.title };
   const res = addToQueue(queue, current?.id, track.id, next);
   queue = res.ids;
   save();
   renderQueue();
   paint();
   return { ok: true, track: track.title, outcome: res.outcome, playing: !!current };
  },
  /** Kevo's "what's next": the tracks still to play after the current one, first `limit` of them, plus how many there are. */
  getUpcoming: (limit = 3): { tracks: { title: string; artist?: string }[]; total: number } => {
   const list = upcomingIds(queue, current?.id).map((id) => tracks.find((t) => t.id === id)).filter((t): t is AudioTrack => !!t && !isClipOnlyTrack(t));
   return { tracks: list.slice(0, Math.max(0, limit)).map((t) => ({ title: t.title, artist: t.artist })), total: list.length };
  },
  /** Kevo's "clear the queue": keeps only the current track (like the Clear queue button); returns how many were removed. */
  clearQueue: (): number => {
   const res = clearQueue(queue, current?.id);
   queue = res.ids;
   prefs.originalQueue = [...res.ids];
   save();
   renderQueue();
   paint();
   return res.removed;
  },
  /** Kevo's DJ / mood queue: plays the given library tracks (matched by title and artist) as one queue, starting with the first. */
  playTracks: async (metas: { title: string; artist?: string }[]): Promise<{ ok: boolean; count: number }> => {
   await refresh();
   const seen = new Set<string>();
   const list = metas
     .map((m) => {
       const title = m.title.trim().toLowerCase();
       const artist = m.artist?.trim().toLowerCase();
       return tracks.find((t) => t.title.toLowerCase() === title && (!artist || t.artist.toLowerCase() === artist))
         ?? tracks.find((t) => t.title.toLowerCase() === title);
     })
     .filter((t): t is AudioTrack => !!t && !seen.has(t.id) && (seen.add(t.id), true));
   if (!list.length) return { ok: false, count: 0 };
   if (isClipOnlyTrack(list[0])) return { ok: false, count: 0 };
   if(await playTrack(list[0],list)===false)return {ok:false,count:0};
   return { ok: true, count: list.length };
  },
  /**
   * Ctrl+K universal search (user approved Dec 14): the library, playlists and subscribed podcasts on this
   * device by default, so typing a note search never sends the query anywhere. Live radio and every streaming
   * source searchMultiSource covers join in only when the caller explicitly passes online and the user has
   * online lookups on. Each hit plays in place; the caller groups and ranks them.
   */
  universalSearch: async (query: string, options?: UniversalSearchOptions): Promise<UniversalHit[]> => {
   const q = query.trim(), needle = q.toLocaleLowerCase();
   if (!q) return [];
   const has = (...parts: (string | undefined)[]) => parts.some((p) => !!p && p.toLocaleLowerCase().includes(needle));
   const playNow = async (t: AudioTrack) => { if(androidVideoUnavailable(t)){report(ANDROID_VIDEO_UNAVAILABLE);return;} queue = [t.id, ...queue.filter((id) => id !== t.id)]; save(); await select(t, true); };
   const hits: UniversalHit[] = [];
   for (const t of tracks) {
    if (hits.length >= 60) break;
    if (t.streamUrl || isClipOnlyTrack(t) || !has(t.title, t.artist, t.album)) continue;
    hits.push({ kind: t.kind === 'audiobook' ? 'audiobook' : t.kind === 'podcast' ? 'podcast' : 'song', title: t.title, subtitle: t.artist, source: 'local', id: t.id, play: () => playNow(t) });
   }
   for (const p of playlists) {
    if (!has(p.name)) continue;
    hits.push({ kind: 'playlist', title: p.name, subtitle: p.order.length + (p.order.length === 1 ? ' track' : ' tracks'), source: 'local', id: p.id, play: async () => {
     const res = await startPlaylist(p);
     if (!res.ok) report('Could not play ' + p.name + (res.reason === 'empty' ? ': the playlist is empty.' : ': it starts with a 30-second preview clip.'));
    } });
   }
   let episodes = 0;
   for (const f of feeds) for (const ep of f.episodes) {
    if (episodes >= 20 || !has(ep.title, f.title)) continue;
    episodes++;
    hits.push({ kind: 'podcast', title: ep.title, subtitle: f.title, source: 'podcast', id: 'podcast:' + ep.id, play: () => playPodcastEpisode(ep, f) });
   }
   const { streams, stations } = await fetchOnlineUniversal(options, onlineLookupsEnabled(),
    () => searchMultiSource(q, { service: 'all', limit: 30 }),
    () => searchRadioStations(q, 8));
   for (const m of streams) {
    hits.push({ kind: streamHitKind(m.source), title: m.title, subtitle: m.artist, source: m.source || 'custom', id: m.id, play: async () => {
     try { await playNow(await resolveStreamingTrack(m)); }
     catch (err) { report(describeStreamError(err)); }
    } });
   }
   for (const r of stations) {
    hits.push({ kind: 'radio', title: r.name, subtitle: [r.country, r.tags[0]].filter(Boolean).join(' · '), source: 'radio', id: r.id, play: () => playRadio(r) });
   }
   return hits;
  }
 };
}



















